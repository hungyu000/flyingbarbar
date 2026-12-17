/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 2D 介面、繁體中文 GDI 快取字型與黑框電影覆蓋層 (art_ui.c)
 * 零外部函式庫：僅使用 Win32 GDI (Microsoft JhengHei) + OpenGL 1.1 材質快取
 * ========================================================================== */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <GL/gl.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "art_ui.h"
#include "../../logic/c/game_logic.h"

#define UI_DIB_W 768
#define UI_DIB_H 96
#define UI_TEX_BUF_W 1024
#define UI_TEX_BUF_H 128

static unsigned char g_rgba_scratch[UI_TEX_BUF_W * UI_TEX_BUF_H * 4];

static int next_pow2(int v) {
    int p = 1;
    while (p < v && p < UI_TEX_BUF_W) p <<= 1;
    return p;
}

static uint64_t fnv1a_text(int size, bool bold, const char *s) {
    uint64_t h = 1469598103934665603ULL;
    h ^= (uint64_t)(unsigned int)size; h *= 1099511628211ULL;
    h ^= (uint64_t)(bold ? 1 : 0);     h *= 1099511628211ULL;
    for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
        h ^= (uint64_t)(*p);
        h *= 1099511628211ULL;
    }
    return h;
}

/* 將 UTF-8 轉為 UTF-16，並過濾 GDI 不支援的 4-byte 彩色 Emoji 避免出現方塊亂碼 */
static int utf8_to_clean_wide(const char *utf8, wchar_t *out, int max_out) {
    if (!utf8 || !out || max_out <= 1) return 0;
    char clean[512];
    int ci = 0;
    const unsigned char *p = (const unsigned char *)utf8;
    while (*p && ci < (int)sizeof(clean) - 4) {
        if (*p < 0x80) {
            clean[ci++] = (char)(*p++);
        } else if ((*p & 0xE0) == 0xC0 && p[1]) {
            clean[ci++] = (char)(*p++);
            clean[ci++] = (char)(*p++);
        } else if ((*p & 0xF0) == 0xE0 && p[1] && p[2]) {
            unsigned int cp = ((unsigned int)(p[0] & 0x0F) << 12) |
                              ((unsigned int)(p[1] & 0x3F) << 6) |
                              (unsigned int)(p[2] & 0x3F);
            /* 濾除部分 GDI 缺字之變體選擇器與特殊符號 (U+FE0F, U+2600..U+27BF) */
            if (cp == 0xFE0F || cp == 0x200D || (cp >= 0x2600 && cp <= 0x27BF)) {
                p += 3;
                if (*p == ' ' && (ci == 0 || clean[ci - 1] == ' ')) p++;
            } else {
                clean[ci++] = (char)(*p++);
                clean[ci++] = (char)(*p++);
                clean[ci++] = (char)(*p++);
            }
        } else if ((*p & 0xF8) == 0xF0 && p[1] && p[2] && p[3]) {
            /* 跳過 4-byte Emoji (U+10000 以上) 與其後單一空白 */
            p += 4;
            if (*p == ' ' && (ci == 0 || clean[ci - 1] == ' ')) p++;
        } else {
            p++;
        }
    }
    clean[ci] = '\0';
    int n = MultiByteToWideChar(CP_UTF8, 0, clean, -1, out, max_out);
    return (n > 0) ? (n - 1) : 0;
}

void ui_init(UiContext *ui) {
    memset(ui, 0, sizeof(*ui));
    ui->dib_w = UI_DIB_W;
    ui->dib_h = UI_DIB_H;

    HDC hdc = CreateCompatibleDC(NULL);
    BITMAPINFO bmi;
    memset(&bmi, 0, sizeof(bmi));
    bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bmi.bmiHeader.biWidth = ui->dib_w;
    bmi.bmiHeader.biHeight = -ui->dib_h; /* top-down */
    bmi.bmiHeader.biPlanes = 1;
    bmi.bmiHeader.biBitCount = 32;
    bmi.bmiHeader.biCompression = BI_RGB;

    void *bits = NULL;
    HBITMAP bmp = CreateDIBSection(hdc, &bmi, DIB_RGB_COLORS, &bits, NULL, 0);
    SelectObject(hdc, bmp);
    SetBkMode(hdc, TRANSPARENT);
    SetTextColor(hdc, RGB(255, 255, 255));

    ui->mem_dc = (void *)hdc;
    ui->dib_bmp = (void *)bmp;
    ui->dib_bits = bits;
}

void ui_shutdown(UiContext *ui) {
    for (int i = 0; i < UI_FONT_CACHE_SIZE; i++) {
        if (ui->cache[i].used && ui->cache[i].tex_id) {
            GLuint tid = (GLuint)ui->cache[i].tex_id;
            glDeleteTextures(1, &tid);
            ui->cache[i].used = false;
            ui->cache[i].tex_id = 0;
        }
    }
    if (ui->dib_bmp) {
        DeleteObject((HBITMAP)ui->dib_bmp);
        ui->dib_bmp = NULL;
    }
    if (ui->mem_dc) {
        DeleteDC((HDC)ui->mem_dc);
        ui->mem_dc = NULL;
    }
}

static UiFontEntry *ui_get_text_entry(UiContext *ui, const char *utf8, int size, bool bold) {
    if (!utf8 || !utf8[0] || !ui->mem_dc || !ui->dib_bits) return NULL;
    uint64_t h = fnv1a_text(size, bold, utf8);

    int oldest_idx = 0;
    unsigned int oldest_frame = 0xFFFFFFFFu;
    int free_idx = -1;

    for (int i = 0; i < UI_FONT_CACHE_SIZE; i++) {
        UiFontEntry *e = &ui->cache[i];
        if (e->used) {
            if (e->hash == h && e->size == size && e->bold == bold && strcmp(e->text, utf8) == 0) {
                e->last_frame = ui->frame_counter;
                return e;
            }
            if (e->last_frame < oldest_frame) {
                oldest_frame = e->last_frame;
                oldest_idx = i;
            }
        } else if (free_idx < 0) {
            free_idx = i;
        }
    }

    int slot = (free_idx >= 0) ? free_idx : oldest_idx;
    UiFontEntry *e = &ui->cache[slot];
    if (e->used && e->tex_id) {
        GLuint old_tid = (GLuint)e->tex_id;
        glDeleteTextures(1, &old_tid);
        e->tex_id = 0;
    }

    wchar_t wbuf[256];
    int wlen = utf8_to_clean_wide(utf8, wbuf, 256);
    if (wlen <= 0) return NULL;

    HDC dc = (HDC)ui->mem_dc;
    HFONT font = CreateFontW(
        -size, 0, 0, 0,
        bold ? FW_BOLD : FW_MEDIUM,
        FALSE, FALSE, FALSE,
        DEFAULT_CHARSET,
        OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
        ANTIALIASED_QUALITY,
        DEFAULT_PITCH | FF_SWISS,
        L"Microsoft JhengHei"
    );
    HFONT old_font = (HFONT)SelectObject(dc, font);

    SIZE sz;
    GetTextExtentPoint32W(dc, wbuf, wlen, &sz);
    int sw = (int)sz.cx + 4;
    int sh = (int)sz.cy + 4;
    if (sw > ui->dib_w) sw = ui->dib_w;
    if (sh > ui->dib_h) sh = ui->dib_h;
    if (sw < 2) sw = 2;
    if (sh < 2) sh = 2;

    memset(ui->dib_bits, 0, (size_t)(ui->dib_w * sh * 4));
    RECT rc = { 2, 1, sw, sh };
    DrawTextW(dc, wbuf, wlen, &rc, DT_LEFT | DT_TOP | DT_NOPREFIX | DT_SINGLELINE);

    SelectObject(dc, old_font);
    DeleteObject(font);

    int tw = next_pow2(sw);
    int th = next_pow2(sh);
    if (tw > UI_TEX_BUF_W) tw = UI_TEX_BUF_W;
    if (th > UI_TEX_BUF_H) th = UI_TEX_BUF_H;

    memset(g_rgba_scratch, 0, (size_t)(tw * th * 4));
    const unsigned char *src = (const unsigned char *)ui->dib_bits;
    for (int y = 0; y < sh && y < th; y++) {
        const unsigned char *srow = src + y * ui->dib_w * 4;
        unsigned char *drow = g_rgba_scratch + y * tw * 4;
        for (int x = 0; x < sw && x < tw; x++) {
            int lum = (int)srow[x * 4 + 1]; /* G channel */
            int alpha = (lum * 285) / 255;
            if (alpha > 255) alpha = 255;
            drow[x * 4 + 0] = 255;
            drow[x * 4 + 1] = 255;
            drow[x * 4 + 2] = 255;
            drow[x * 4 + 3] = (unsigned char)alpha;
        }
    }

    GLuint tid = 0;
    glGenTextures(1, &tid);
    glBindTexture(GL_TEXTURE_2D, tid);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, tw, th, 0, GL_RGBA, GL_UNSIGNED_BYTE, g_rgba_scratch);

    e->used = true;
    e->tex_id = (unsigned int)tid;
    e->last_frame = ui->frame_counter;
    e->hash = h;
    e->size = size;
    e->bold = bold;
    e->str_w = sw;
    e->str_h = sh;
    e->tex_w = tw;
    e->tex_h = th;
    strncpy(e->text, utf8, sizeof(e->text) - 1);
    e->text[sizeof(e->text) - 1] = '\0';
    return e;
}

/* align: 0=left, 1=center, 2=right */
static void ui_draw_text(UiContext *ui, float x, float y, int size, bool bold,
                         float r, float g, float b, float a, int align, const char *utf8) {
    UiFontEntry *e = ui_get_text_entry(ui, utf8, size, bold);
    if (!e) return;

    float dx = x;
    if (align == 1) dx -= (float)e->str_w * 0.5f;
    else if (align == 2) dx -= (float)e->str_w;
    dx = floorf(dx);
    float dy = floorf(y);

    float u1 = (float)e->str_w / (float)e->tex_w;
    float v1 = (float)e->str_h / (float)e->tex_h;

    glEnable(GL_TEXTURE_2D);
    glBindTexture(GL_TEXTURE_2D, (GLuint)e->tex_id);

    /* 微弱深色投影提高 3D 場景上之清晰度 */
    glColor4f(0.02f, 0.02f, 0.04f, a * 0.72f);
    glBegin(GL_QUADS);
    glTexCoord2f(0.0f, 0.0f); glVertex2f(dx + 1.0f, dy + 1.0f);
    glTexCoord2f(u1,   0.0f); glVertex2f(dx + 1.0f + (float)e->str_w, dy + 1.0f);
    glTexCoord2f(u1,   v1);   glVertex2f(dx + 1.0f + (float)e->str_w, dy + 1.0f + (float)e->str_h);
    glTexCoord2f(0.0f, v1);   glVertex2f(dx + 1.0f, dy + 1.0f + (float)e->str_h);
    glEnd();

    glColor4f(r, g, b, a);
    glBegin(GL_QUADS);
    glTexCoord2f(0.0f, 0.0f); glVertex2f(dx, dy);
    glTexCoord2f(u1,   0.0f); glVertex2f(dx + (float)e->str_w, dy);
    glTexCoord2f(u1,   v1);   glVertex2f(dx + (float)e->str_w, dy + (float)e->str_h);
    glTexCoord2f(0.0f, v1);   glVertex2f(dx, dy + (float)e->str_h);
    glEnd();
    glDisable(GL_TEXTURE_2D);
}

static int ui_draw_text_wrapped(UiContext *ui, float x, float y, float max_w, float line_h,
                                int size, bool bold, float r, float g, float b, float a,
                                const char *text) {
    if (!text || !text[0]) return 0;
    const unsigned char *p = (const unsigned char *)text;
    char line[256];
    int li = 0;
    float cur_w = 0.0f;
    int lines = 0;

    while (*p) {
        if (*p == '\n') {
            line[li] = '\0';
            if (li > 0) ui_draw_text(ui, x, y + lines * line_h, size, bold, r, g, b, a, 0, line);
            lines++;
            li = 0;
            cur_w = 0.0f;
            p++;
            continue;
        }
        int clen = 1;
        float cw = (float)size * 0.56f;
        if ((*p & 0xE0) == 0xC0) { clen = 2; cw = (float)size * 0.7f; }
        else if ((*p & 0xF0) == 0xE0) { clen = 3; cw = (float)size * 1.02f; }
        else if ((*p & 0xF8) == 0xF0) { clen = 4; cw = 0.0f; } /* emoji stripped */

        if (cur_w + cw > max_w && li > 0) {
            line[li] = '\0';
            ui_draw_text(ui, x, y + lines * line_h, size, bold, r, g, b, a, 0, line);
            lines++;
            li = 0;
            cur_w = 0.0f;
        }
        if (li + clen < (int)sizeof(line) - 1) {
            for (int k = 0; k < clen && *p; k++) line[li++] = (char)(*p++);
            cur_w += cw;
        } else {
            p += clen;
        }
    }
    if (li > 0) {
        line[li] = '\0';
        ui_draw_text(ui, x, y + lines * line_h, size, bold, r, g, b, a, 0, line);
        lines++;
    }
    return lines;
}

/* ---------- 基礎 2D 繪圖與按鈕元件 ---------- */
static void ui_fill_rect(float x, float y, float w, float h, float r, float g, float b, float a) {
    glColor4f(r, g, b, a);
    glBegin(GL_QUADS);
    glVertex2f(x, y);
    glVertex2f(x + w, y);
    glVertex2f(x + w, y + h);
    glVertex2f(x, y + h);
    glEnd();
}

static void ui_fill_grad_v(float x, float y, float w, float h,
                           float r1, float g1, float b1, float a1,
                           float r2, float g2, float b2, float a2) {
    glBegin(GL_QUADS);
    glColor4f(r1, g1, b1, a1);
    glVertex2f(x, y);
    glVertex2f(x + w, y);
    glColor4f(r2, g2, b2, a2);
    glVertex2f(x + w, y + h);
    glVertex2f(x, y + h);
    glEnd();
}

static void ui_stroke_rect(float x, float y, float w, float h, float lw, float r, float g, float b, float a) {
    glLineWidth(lw);
    glColor4f(r, g, b, a);
    glBegin(GL_LINE_LOOP);
    glVertex2f(x + 0.5f, y + 0.5f);
    glVertex2f(x + w - 0.5f, y + 0.5f);
    glVertex2f(x + w - 0.5f, y + h - 0.5f);
    glVertex2f(x + 0.5f, y + h - 0.5f);
    glEnd();
    glLineWidth(1.0f);
}

static void ui_add_block_rect(UiContext *ui, float x, float y, float w, float h) {
    if (ui->block_rect_count < UI_MAX_BLOCK_RECTS) {
        ui->block_rects[ui->block_rect_count++] = (UiRect){ x, y, w, h };
    }
}

static bool ui_is_hovered(const UiContext *ui, float x, float y, float w, float h) {
    return (ui->mouse_x >= x && ui->mouse_x <= x + w &&
            ui->mouse_y >= y && ui->mouse_y <= y + h);
}

static void ui_register_hit(UiContext *ui, float x, float y, float w, float h,
                            UiAction action, int param, bool is_slider) {
    if (ui->hit_box_count < UI_MAX_HIT_BOXES && action != UI_ACT_NONE) {
        ui->hit_boxes[ui->hit_box_count++] = (UiHitBox){ x, y, w, h, action, param, is_slider };
    }
}

static void ui_draw_panel(UiContext *ui, float x, float y, float w, float h,
                          float br, float bg, float bb, float alpha) {
    ui_add_block_rect(ui, x, y, w, h);
    ui_fill_grad_v(x, y, w, h,
                   0.055f, 0.068f, 0.115f, alpha,
                   0.032f, 0.040f, 0.075f, alpha);
    ui_stroke_rect(x, y, w, h, 1.4f, br, bg, bb, 0.62f);
}

static void ui_draw_button(UiContext *ui, float x, float y, float w, float h,
                           const char *label, int font_sz, bool active, bool primary, bool disabled,
                           float acc_r, float acc_g, float acc_b,
                           UiAction action, int param) {
    bool hov = !disabled && ui_is_hovered(ui, x, y, w, h);
    if (!disabled) ui_register_hit(ui, x, y, w, h, action, param, false);

    if (disabled) {
        ui_fill_rect(x, y, w, h, 0.08f, 0.09f, 0.12f, 0.55f);
        ui_stroke_rect(x, y, w, h, 1.0f, 0.30f, 0.32f, 0.38f, 0.35f);
        ui_draw_text(ui, x + w * 0.5f, y + (h - font_sz) * 0.5f - 1.0f, font_sz, false,
                     0.46f, 0.48f, 0.54f, 0.85f, 1, label);
        return;
    }

    if (primary) {
        float boost = hov ? 0.12f : 0.0f;
        ui_fill_grad_v(x, y, w, h,
                       acc_r * 0.85f + boost, acc_g * 0.68f + boost, acc_b * 0.38f + boost, 0.96f,
                       acc_r * 0.55f + boost, acc_g * 0.35f + boost, acc_b * 0.18f + boost, 0.96f);
        ui_stroke_rect(x, y, w, h, hov ? 2.0f : 1.4f, 1.0f, 0.92f, 0.68f, hov ? 1.0f : 0.78f);
        ui_draw_text(ui, x + w * 0.5f, y + (h - font_sz) * 0.5f - 1.0f, font_sz, true,
                     1.0f, 0.98f, 0.92f, 1.0f, 1, label);
    } else if (active) {
        ui_fill_grad_v(x, y, w, h,
                       acc_r * 0.36f + (hov ? 0.08f : 0.0f),
                       acc_g * 0.36f + (hov ? 0.08f : 0.0f),
                       acc_b * 0.36f + (hov ? 0.08f : 0.0f), 0.92f,
                       acc_r * 0.20f, acc_g * 0.20f, acc_b * 0.20f, 0.92f);
        ui_stroke_rect(x, y, w, h, 1.8f, acc_r, acc_g, acc_b, 0.95f);
        ui_draw_text(ui, x + w * 0.5f, y + (h - font_sz) * 0.5f - 1.0f, font_sz, true,
                     1.0f, 0.96f, 0.86f, 1.0f, 1, label);
    } else {
        float bg = hov ? 0.14f : 0.08f;
        ui_fill_rect(x, y, w, h, bg, bg + 0.015f, bg + 0.045f, 0.84f);
        ui_stroke_rect(x, y, w, h, 1.2f,
                       hov ? acc_r : 0.45f, hov ? acc_g : 0.48f, hov ? acc_b : 0.58f,
                       hov ? 0.90f : 0.42f);
        ui_draw_text(ui, x + w * 0.5f, y + (h - font_sz) * 0.5f - 1.0f, font_sz, false,
                     0.92f, 0.93f, 0.96f, 0.96f, 1, label);
    }
}

static void ui_draw_slider(UiContext *ui, float x, float y, float w, float h,
                           const char *label, float value01,
                           float acc_r, float acc_g, float acc_b, UiAction action) {
    char pct[16];
    snprintf(pct, sizeof(pct), "%d%%", (int)(value01 * 100.0f + 0.5f));
    ui_draw_text(ui, x, y - 22.0f, 15, false, 0.88f, 0.90f, 0.95f, 1.0f, 0, label);
    ui_draw_text(ui, x + w, y - 22.0f, 15, true, acc_r, acc_g, acc_b, 1.0f, 2, pct);

    ui_register_hit(ui, x, y - 4.0f, w, h + 8.0f, action, 0, true);
    ui_fill_rect(x, y, w, h, 0.10f, 0.12f, 0.18f, 0.92f);
    ui_fill_rect(x, y, w * value01, h, acc_r, acc_g, acc_b, 0.90f);
    ui_stroke_rect(x, y, w, h, 1.2f, 0.65f, 0.70f, 0.80f, 0.45f);
    /* 滑塊圓角把手 */
    float kx = x + w * value01 - 5.0f;
    ui_fill_rect(kx, y - 3.0f, 10.0f, h + 6.0f, 1.0f, 0.95f, 0.82f, 1.0f);
}

static const char *map_short_tag(MapId m) {
    static const char *tags[MAP_COUNT] = { "熔岩煉獄", "寒冰聖域", "紫雷天宮", "翡翠靈森", "深海龍宮", "星辰虛空" };
    return (m >= 0 && m < MAP_COUNT) ? tags[m] : "神域";
}

/* ==========================================================================
 * 1. 主畫面 (SCREEN_TITLE)：背景為即時旋轉 3D 世界，左側懸浮主控面板
 * ========================================================================== */
static void render_title_screen(UiContext *ui, const UiViewState *vs) {
    int W = ui->win_w, H = ui->win_h;
    const MapInfo *mi = logic_get_map_info(vs->eng->map_id);
    float ar = mi->accent_rgb[0], ag = mi->accent_rgb[1], ab = mi->accent_rgb[2];

    /* 左側漸層暗幕，讓右側完整透出活生生 3D 六大神域與英雄模型 */
    ui_fill_grad_v(0, 0, W * 0.56f, (float)H,
                   0.02f, 0.03f, 0.06f, 0.84f,
                   0.03f, 0.02f, 0.05f, 0.76f);

    float px = 36.0f, py = 28.0f;
    float pw = (W > 1180) ? 540.0f : 480.0f;
    float ph = (float)H - 56.0f;
    ui_draw_panel(ui, px, py, pw, ph, ar, ag, ab, 0.88f);

    float x = px + 24.0f;
    float y = py + 20.0f;
    float iw = pw - 48.0f;

    ui_draw_text(ui, x, y, 13, true, ar, ag, ab, 0.95f, 0, "PURE C + OPENGL 3D NATIVE EDITION  |  FOUR-BRANCH PROJECT");
    y += 22.0f;
    ui_draw_text(ui, x, y, 30, true, 1.0f, 0.95f, 0.82f, 1.0f, 0, "萬象神域：4D 元素象棋");
    y += 38.0f;
    ui_draw_text(ui, x, y, 14, false, 0.78f, 0.82f, 0.90f, 0.95f, 0,
                 "第一人稱衝鋒突襲  ×  七兵種黑框電影處決  ×  14 招動態奧義  ×  古風原聲");
    y += 30.0f;

    /* 6 大元素神域即時切換 */
    ui_draw_text(ui, x, y, 15, true, 0.96f, 0.86f, 0.58f, 1.0f, 0, "選擇 3D 元素神域地圖（點擊即時切換實景建模）");
    y += 24.0f;
    float cw = (iw - 16.0f) / 3.0f;
    float ch = 46.0f;
    for (int i = 0; i < MAP_COUNT; i++) {
        const MapInfo *m = logic_get_map_info((MapId)i);
        int col = i % 3, row = i / 3;
        float bx = x + col * (cw + 8.0f);
        float by = y + row * (ch + 8.0f);
        ui_draw_button(ui, bx, by, cw, ch, map_short_tag((MapId)i), 15,
                       vs->eng->map_id == (MapId)i, false, false,
                       m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2],
                       UI_ACT_SELECT_MAP, i);
    }
    y += 2 * (ch + 8.0f) + 6.0f;

    /* 當前地圖與陣營介紹卡 */
    ui_fill_rect(x, y, iw, 58.0f, 0.08f, 0.10f, 0.16f, 0.78f);
    ui_stroke_rect(x, y, iw, 58.0f, 1.0f, ar, ag, ab, 0.45f);
    char fmap[160];
    snprintf(fmap, sizeof(fmap), "【%s】 %s  VS  %s", mi->name, mi->red_faction_name, mi->black_faction_name);
    ui_draw_text(ui, x + 10.0f, y + 7.0f, 14, true, ar, ag, ab, 1.0f, 0, fmap);
    ui_draw_text_wrapped(ui, x + 10.0f, y + 29.0f, iw - 20.0f, 16.0f, 13, false,
                         0.82f, 0.85f, 0.92f, 0.95f, mi->desc);
    y += 70.0f;

    /* 對戰模式 */
    ui_draw_text(ui, x, y, 14, true, 0.85f, 0.88f, 0.95f, 0.95f, 0, "對戰模式");
    y += 22.0f;
    const char *vs_labels[3] = { "單人對弈 AI", "雙人同屏對決", "六域戰役劇情" };
    float bw3 = (iw - 16.0f) / 3.0f;
    for (int i = 0; i < 3; i++) {
        ui_draw_button(ui, x + i * (bw3 + 8.0f), y, bw3, 34.0f, vs_labels[i], 14,
                       (int)vs->eng->vs_mode == i, false, false, ar, ag, ab,
                       UI_ACT_SET_VS_MODE, i);
    }
    y += 44.0f;

    /* 棋局模式 */
    ui_draw_text(ui, x, y, 14, true, 0.85f, 0.88f, 0.95f, 0.95f, 0, "開局棋陣");
    y += 22.0f;
    const char *bm_labels[3] = { "標準對局", "急戰開局", "名局殘局" };
    for (int i = 0; i < 3; i++) {
        ui_draw_button(ui, x + i * (bw3 + 8.0f), y, bw3, 34.0f, bm_labels[i], 14,
                       (int)vs->eng->board_mode == i, false, false, ar, ag, ab,
                       UI_ACT_SET_BOARD_MODE, i);
    }
    y += 44.0f;

    /* AI 難度 */
    ui_draw_text(ui, x, y, 14, true, 0.85f, 0.88f, 0.95f, 0.95f, 0, "AI 棋力難度");
    y += 22.0f;
    const char *df_labels[3] = { "見習棋士", "神域宗師", "無雙棋聖" };
    for (int i = 0; i < 3; i++) {
        ui_draw_button(ui, x + i * (bw3 + 8.0f), y, bw3, 34.0f, df_labels[i], 14,
                       (int)vs->ai_diff == i, false, false, ar, ag, ab,
                       UI_ACT_SET_DIFFICULTY, i);
    }
    y += 50.0f;

    /* 開始鍵 + 功能鍵 */
    float start_y = py + ph - 118.0f;
    if (start_y < y) start_y = y;
    ui_draw_button(ui, x, start_y, iw, 50.0f, "開始元素對弈  (進入 3D 戰場)", 19,
                   false, true, false, ar, ag, ab, UI_ACT_START_GAME, 0);

    float sub_y = start_y + 58.0f;
    ui_draw_button(ui, x, sub_y, bw3, 38.0f, "遊戲設定", 15, false, false, false, ar, ag, ab, UI_ACT_OPEN_SETTINGS, 0);
    ui_draw_button(ui, x + bw3 + 8.0f, sub_y, bw3, 38.0f, "古風音效", 15, false, false, false, ar, ag, ab, UI_ACT_OPEN_AUDIO, 0);
    ui_draw_button(ui, x + 2 * (bw3 + 8.0f), sub_y, bw3, 38.0f, "神域圖鑑", 15, false, false, false, ar, ag, ab, UI_ACT_OPEN_CODEX, 0);

    /* 右下浮動視角提示 */
    ui_draw_text(ui, (float)W - 24.0f, (float)H - 32.0f, 13, false, 0.88f, 0.90f, 0.95f, 0.78f, 2,
                 "右側即時呈現 100% 純 C OpenGL 活靈 3D 棋子與六大神域動態場景");
}

/* ==========================================================================
 * 2. 戰場 HUD + 第一人稱遮罩 + 2.39:1 黑框處決覆蓋層 (SCREEN_PLAYING)
 * ========================================================================== */
static void render_cinema_and_fp_overlay(UiContext *ui, const UiViewState *vs) {
    int W = ui->win_w, H = ui->win_h;
    const Scene3D *s = vs->scene;

    /* 切鏡閃白 */
    if (s->cut_flash_alpha > 0.01f) {
        ui_fill_rect(0, 0, (float)W, (float)H, 1.0f, 0.96f, 0.88f, s->cut_flash_alpha * 0.75f);
    }

    /* 第一人稱突擊 HUD（非處決階段） */
    if (s->anim_stage == ANIM_DIVE_IN || s->anim_stage == ANIM_FP_TRAVEL || s->anim_stage == ANIM_LAND_HOLD) {
        ui_stroke_rect(14, 14, (float)W - 28, (float)H - 28, 2.0f, 1.0f, 0.82f, 0.35f, 0.45f);
        ui_fill_rect((float)W * 0.5f - 210.0f, 22.0f, 420.0f, 36.0f, 0.05f, 0.06f, 0.10f, 0.78f);
        ui_stroke_rect((float)W * 0.5f - 210.0f, 22.0f, 420.0f, 36.0f, 1.2f, 1.0f, 0.82f, 0.36f, 0.75f);
        ui_draw_text(ui, (float)W * 0.5f, 30.0f, 15, true, 1.0f, 0.92f, 0.68f, 1.0f, 1,
                     "第一人稱棋子視角衝鋒中  |  [Space] 跳過鏡頭");
    }

    /* 2.39:1 黑框收束電影級擊殺處決動畫 */
    if (s->cinema_bar_alpha > 0.02f) {
        float bar_h = (float)H * 0.135f * s->cinema_bar_alpha;
        float r = vs->cinema_rgb[0], g = vs->cinema_rgb[1], b = vs->cinema_rgb[2];

        ui_fill_rect(0, 0, (float)W, bar_h, 0.01f, 0.01f, 0.02f, 0.96f);
        ui_fill_rect(0, (float)H - bar_h, (float)W, bar_h, 0.01f, 0.01f, 0.02f, 0.96f);
        ui_fill_rect(0, bar_h - 2.0f, (float)W, 2.5f, r, g, b, 0.90f * s->cinema_bar_alpha);
        ui_fill_rect(0, (float)H - bar_h, (float)W, 2.5f, r, g, b, 0.90f * s->cinema_bar_alpha);

        if (s->cinema_bar_alpha > 0.55f) {
            float ta = (s->cinema_bar_alpha - 0.55f) / 0.45f;
            if (ta > 1.0f) ta = 1.0f;
            /* 上黑框：切鏡標籤與奧義標題 */
            ui_draw_text(ui, (float)W * 0.5f, bar_h * 0.14f, 14, true, r, g, b, ta, 1, vs->cinema_cut_label);
            ui_draw_text(ui, (float)W * 0.5f, bar_h * 0.44f, 26, true, 1.0f, 0.97f, 0.88f, ta, 1, vs->cinema_headline);

            /* 下黑框：對決者與戰吼台詞 */
            ui_draw_text(ui, (float)W * 0.5f, (float)H - bar_h + 10.0f, 16, true, r, g, b, ta, 1, vs->cinema_vs_line);
            ui_draw_text(ui, (float)W * 0.5f, (float)H - bar_h + 36.0f, 15, false, 0.94f, 0.95f, 0.98f, ta, 1, vs->cinema_quote);

            /* 右下跳過鈕 */
            ui_draw_button(ui, (float)W - 134.0f, (float)H - bar_h + 22.0f, 114.0f, 32.0f,
                           "跳過 [Space]", 13, false, false, false, r, g, b, UI_ACT_SKIP_ANIM, 0);
        }
    }
}

static void render_playing_hud(UiContext *ui, const UiViewState *vs) {
    int W = ui->win_w, H = ui->win_h;
    const GameEngine *eng = vs->eng;
    const Scene3D *scene = vs->scene;
    const MapInfo *mi = logic_get_map_info(eng->map_id);
    float ar = mi->accent_rgb[0], ag = mi->accent_rgb[1], ab = mi->accent_rgb[2];

    /* 電影處決演出時隱藏所有常規 HUD，呈現純粹 2.39:1 電影畫面！ */
    if (scene->anim_stage == ANIM_EXEC_SEQ || scene->cinema_bar_alpha > 0.35f) {
        render_cinema_and_fp_overlay(ui, vs);
        return;
    }

    /* ---- 頂部資訊與工具列 ---- */
    ui_draw_panel(ui, 12.0f, 10.0f, (float)W - 24.0f, 46.0f, ar, ag, ab, 0.84f);

    bool red_turn = (eng->current_turn == FACTION_RED);
    const char *turn_name = red_turn ? mi->red_faction_name : mi->black_faction_name;
    char turn_buf[96];
    snprintf(turn_buf, sizeof(turn_buf), "◆ %s 回合  |  第 %d 回合  |  %s",
             turn_name, eng->turn_number, mi->name);
    ui_draw_text(ui, 26.0f, 22.0f, 16, true,
                 red_turn ? 1.0f : 0.72f, red_turn ? 0.70f : 0.86f, red_turn ? 0.48f : 1.0f,
                 1.0f, 0, turn_buf);

    /* 右上鏡頭預設與選單按鈕 */
    float rx = (float)W - 24.0f;
    float bw = 72.0f, bh = 30.0f, by = 18.0f;
    rx -= bw; ui_draw_button(ui, rx, by, bw, bh, "主畫面", 13, false, false, false, ar, ag, ab, UI_ACT_BACK_TITLE, 0);
    rx -= (bw + 6); ui_draw_button(ui, rx, by, bw, bh, "設定", 13, false, false, false, ar, ag, ab, UI_ACT_OPEN_SETTINGS, 0);
    rx -= (bw + 6); ui_draw_button(ui, rx, by, bw, bh, "音效", 13, false, false, false, ar, ag, ab, UI_ACT_OPEN_AUDIO, 0);
    rx -= (bw + 14); ui_draw_button(ui, rx, by, bw, bh, "近賞視角", 13, false, false, false, ar, ag, ab, UI_ACT_CAM_PRESET, 2);
    rx -= (bw + 6); ui_draw_button(ui, rx, by, bw, bh, "俯瞰全局", 13, false, false, false, ar, ag, ab, UI_ACT_CAM_PRESET, 1);
    rx -= (bw + 6); ui_draw_button(ui, rx, by, bw, bh, "第三人稱", 13, false, false, false, ar, ag, ab, UI_ACT_CAM_PRESET, 0);

    /* ---- 中上：將軍警告 / 技能目標提示 / 連殺橫幅 ---- */
    float banner_y = 64.0f;
    if (eng->in_check_faction != FACTION_NONE && eng->status == STATUS_PLAYING) {
        ui_fill_rect((float)W * 0.5f - 150.0f, banner_y, 300.0f, 34.0f, 0.55f, 0.08f, 0.06f, 0.90f);
        ui_stroke_rect((float)W * 0.5f - 150.0f, banner_y, 300.0f, 34.0f, 1.8f, 1.0f, 0.35f, 0.25f, 1.0f);
        ui_draw_text(ui, (float)W * 0.5f, banner_y + 7.0f, 17, true, 1.0f, 0.92f, 0.72f, 1.0f, 1,
                     eng->in_check_faction == FACTION_RED ? "警告：紅方統帥正遭將軍！" : "警告：黑方統帥正遭將軍！");
        banner_y += 40.0f;
    }
    if (vs->skill_targeting) {
        ui_fill_rect((float)W * 0.5f - 280.0f, banner_y, 560.0f, 38.0f, 0.08f, 0.12f, 0.22f, 0.92f);
        ui_stroke_rect((float)W * 0.5f - 280.0f, banner_y, 560.0f, 38.0f, 1.8f, ar, ag, ab, 1.0f);
        ui_draw_text(ui, (float)W * 0.5f - 266.0f, banner_y + 9.0f, 15, true, 1.0f, 0.95f, 0.72f, 1.0f, 0, vs->skill_prompt);
        ui_draw_button(ui, (float)W * 0.5f + 190.0f, banner_y + 5.0f, 82.0f, 28.0f,
                       "取消 [Esc]", 12, false, false, false, 1.0f, 0.4f, 0.35f, UI_ACT_CANCEL_SKILL, 0);
        banner_y += 44.0f;
    }
    if (vs->toast_timer > 0.01f) {
        float ta = (vs->toast_timer > 0.5f) ? 1.0f : (vs->toast_timer / 0.5f);
        ui_fill_rect((float)W * 0.5f - 230.0f, banner_y, 460.0f, 52.0f, 0.06f, 0.07f, 0.12f, 0.90f * ta);
        ui_stroke_rect((float)W * 0.5f - 230.0f, banner_y, 460.0f, 52.0f, 2.0f,
                       vs->toast_rgb[0], vs->toast_rgb[1], vs->toast_rgb[2], ta);
        ui_draw_text(ui, (float)W * 0.5f, banner_y + 6.0f, 17, true,
                     vs->toast_rgb[0], vs->toast_rgb[1], vs->toast_rgb[2], ta, 1, vs->toast_title);
        ui_draw_text(ui, (float)W * 0.5f, banner_y + 29.0f, 13, false, 0.92f, 0.94f, 0.98f, ta, 1, vs->toast_sub);
    }

    /* ---- 左側 Dock：即時 6 地圖切換 + 天賦卡牌列表 + 操作指引 ---- */
    float lx = 12.0f, ly = 66.0f, lw = 216.0f;
    float lh = (float)H - 196.0f;
    if (lh > 480.0f) lh = 480.0f;
    ui_draw_panel(ui, lx, ly, lw, lh, ar, ag, ab, 0.80f);

    float cx = lx + 12.0f, cy = ly + 12.0f;
    ui_draw_text(ui, cx, cy, 14, true, 0.96f, 0.86f, 0.56f, 1.0f, 0, "即時切換神域場景");
    cy += 22.0f;
    float mbw = (lw - 30.0f) * 0.5f;
    for (int i = 0; i < MAP_COUNT; i++) {
        const MapInfo *m = logic_get_map_info((MapId)i);
        int c = i % 2, r = i / 2;
        ui_draw_button(ui, cx + c * (mbw + 6.0f), cy + r * 32.0f, mbw, 27.0f, map_short_tag((MapId)i), 12,
                       eng->map_id == (MapId)i, false, false,
                       m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2],
                       UI_ACT_SWITCH_MAP, i);
    }
    cy += 3 * 32.0f + 10.0f;

    /* 已獲得 Roguelite 元素天賦 */
    ui_draw_text(ui, cx, cy, 14, true, 0.96f, 0.86f, 0.56f, 1.0f, 0, "目前元素天賦");
    cy += 22.0f;
    Faction view_f = (eng->vs_mode == VS_LOCAL) ? eng->current_turn : eng->player_faction;
    int shown_b = 0;
    for (int i = 0; i < BLESS_COUNT && cy < ly + lh - 96.0f; i++) {
        if (logic_has_blessing(eng, view_f, (BlessingId)i)) {
            const BlessingInfo *bi = logic_get_blessing_info((BlessingId)i);
            ui_fill_rect(cx, cy, lw - 24.0f, 22.0f, ar * 0.22f, ag * 0.22f, ab * 0.22f, 0.85f);
            ui_stroke_rect(cx, cy, lw - 24.0f, 22.0f, 1.0f, ar, ag, ab, 0.55f);
            ui_draw_text(ui, cx + 6.0f, cy + 3.0f, 12, true, 1.0f, 0.95f, 0.80f, 1.0f, 0, bi->name);
            cy += 26.0f;
            shown_b++;
        }
    }
    if (shown_b == 0) {
        ui_draw_text(ui, cx, cy, 12, false, 0.65f, 0.70f, 0.78f, 0.9f, 0, "第 2/5/9 回合開啟三選一");
        cy += 24.0f;
    }

    /* 簡潔操作說明 */
    float guide_y = ly + lh - 92.0f;
    ui_fill_rect(cx, guide_y, lw - 24.0f, 1.0f, 1.0f, 1.0f, 1.0f, 0.14f);
    ui_draw_text(ui, cx, guide_y + 8.0f, 13, true, 0.92f, 0.86f, 0.62f, 1.0f, 0, "快捷操作");
    ui_draw_text(ui, cx, guide_y + 28.0f, 12, false, 0.78f, 0.82f, 0.90f, 0.92f, 0, "左鍵點擊：選棋／落子／放招");
    ui_draw_text(ui, cx, guide_y + 46.0f, 12, false, 0.78f, 0.82f, 0.90f, 0.92f, 0, "左鍵拖曳：旋轉 3D 戰場鏡頭");
    ui_draw_text(ui, cx, guide_y + 64.0f, 12, false, 0.78f, 0.82f, 0.90f, 0.92f, 0, "滾輪縮放 | [Q/W/E/R] 奧義");

    /* ---- 右側 Dock：選中英雄檢視器 + 戰術指令 + 戰報紀錄 ---- */
    float rw = 232.0f;
    float rpx = (float)W - rw - 12.0f;
    float rph = (float)H - 196.0f;
    if (rph > 510.0f) rph = 510.0f;
    ui_draw_panel(ui, rpx, ly, rw, rph, ar, ag, ab, 0.80f);

    float ix = rpx + 12.0f, iy = ly + 12.0f;
    ui_draw_text(ui, ix, iy, 14, true, 0.96f, 0.86f, 0.56f, 1.0f, 0, "戰場英雄檢視");
    iy += 22.0f;
    if (scene->selected_piece_id >= 0 && scene->selected_piece_id < eng->piece_count &&
        eng->pieces[scene->selected_piece_id].alive) {
        const Piece *sp = &eng->pieces[scene->selected_piece_id];
        const PieceTypeInfo *pti = logic_get_piece_type_info(sp->type);
        char hdr[128];
        snprintf(hdr, sizeof(hdr), "%s  Lv.%d  (擊殺 %d)",
                 vs->selected_piece_title[0] ? vs->selected_piece_title : pti->role,
                 sp->level, sp->captures);
        ui_draw_text(ui, ix, iy, 14, true, 1.0f, 0.94f, 0.76f, 1.0f, 0, hdr);
        iy += 22.0f;

        char tags[128] = "";
        if (sp->shielded) strcat(tags, "[聖盾] ");
        if (sp->frozen_turns > 0) strcat(tags, "[冰封] ");
        if (sp->awakened) strcat(tags, "[斜步覺醒] ");
        if (sp->level >= 3) strcat(tags, "[無雙霸主]");
        else if (sp->level == 2) strcat(tags, "[覺醒英靈]");
        if (tags[0]) {
            ui_draw_text(ui, ix, iy, 12, true, ar, ag, ab, 1.0f, 0, tags);
            iy += 18.0f;
        }
        char mvinfo[64];
        snprintf(mvinfo, sizeof(mvinfo), "座標 (%d,%d)  |  可落點：%d 處", sp->x, sp->y, scene->legal_move_count);
        ui_draw_text(ui, ix, iy, 12, false, 0.80f, 0.84f, 0.92f, 0.95f, 0, mvinfo);
        iy += 20.0f;
        iy += ui_draw_text_wrapped(ui, ix, iy, rw - 24.0f, 16.0f, 12, false, 0.72f, 0.77f, 0.86f, 0.92f, pti->rule) * 16.0f + 6.0f;
    } else {
        ui_draw_text(ui, ix, iy, 13, false, 0.68f, 0.72f, 0.80f, 0.92f, 0, "點擊己方活靈英雄以檢視走法");
        iy += 48.0f;
    }

    /* 戰術指令 2x2 */
    float cmd_y = ly + 136.0f;
    if (cmd_y < iy) cmd_y = iy;
    float cbw = (rw - 30.0f) * 0.5f;
    ui_draw_button(ui, ix, cmd_y, cbw, 30.0f, "悔棋", 13, false, false, eng->snapshot_count == 0, ar, ag, ab, UI_ACT_UNDO, 0);
    ui_draw_button(ui, ix + cbw + 6.0f, cmd_y, cbw, 30.0f, "軍師指路", 13, false, false, false, ar, ag, ab, UI_ACT_HINT, 0);
    ui_draw_button(ui, ix, cmd_y + 36.0f, cbw, 30.0f, "神域圖鑑", 13, false, false, false, ar, ag, ab, UI_ACT_OPEN_CODEX, 0);
    ui_draw_button(ui, ix + cbw + 6.0f, cmd_y + 36.0f, cbw, 30.0f, "認輸結算", 13, false, false, eng->status != STATUS_PLAYING, 0.95f, 0.35f, 0.30f, UI_ACT_RESIGN, 0);

    /* 近期對弈戰報 */
    float hy = cmd_y + 78.0f;
    ui_fill_rect(ix, hy - 6.0f, rw - 24.0f, 1.0f, 1.0f, 1.0f, 1.0f, 0.14f);
    ui_draw_text(ui, ix, hy, 13, true, 0.96f, 0.86f, 0.56f, 1.0f, 0, "戰場推演戰報");
    hy += 22.0f;
    int max_hist = (int)((ly + rph - hy - 10.0f) / 20.0f);
    if (max_hist < 1) max_hist = 1;
    int start_h = eng->history_count - max_hist;
    if (start_h < 0) start_h = 0;
    for (int i = eng->history_count - 1; i >= start_h; i--) {
        const CommittedMove *cm = &eng->history[i];
        char line[96];
        snprintf(line, sizeof(line), "#%d %s", cm->turn_number, cm->notation);
        bool is_red = (cm->move.faction == FACTION_RED);
        ui_draw_text(ui, ix, hy, 12, false,
                     is_red ? 1.0f : 0.76f, is_red ? 0.78f : 0.86f, is_red ? 0.65f : 1.0f,
                     0.92f, 0, line);
        hy += 20.0f;
    }

    /* ---- 底部中央：元素戰意能量條 + 動態 14 招技能 [Q][W][E][R] + 敘事欄 ---- */
    float bw_dock = (W > 1160) ? 840.0f : ((float)W - 40.0f);
    float bx_dock = ((float)W - bw_dock) * 0.5f;
    float bh_dock = 114.0f;
    float by_dock = (float)H - bh_dock - 10.0f;
    ui_draw_panel(ui, bx_dock, by_dock, bw_dock, bh_dock, ar, ag, ab, 0.86f);

    Faction af = eng->current_turn;
    int fury = eng->fury[af];
    bool locked_turn = (eng->status != STATUS_PLAYING) ||
                       (eng->vs_mode != VS_LOCAL && eng->current_turn != eng->player_faction) ||
                       (scene->anim_stage != ANIM_IDLE);

    /* 戰意能量條 */
    float fx = bx_dock + 14.0f, fy = by_dock + 10.0f;
    float fw = bw_dock - 28.0f;
    char fury_lbl[64];
    snprintf(fury_lbl, sizeof(fury_lbl), "元素戰意  %d / 100", fury);
    ui_draw_text(ui, fx, fy, 13, true, 1.0f, 0.88f, 0.52f, 1.0f, 0, fury_lbl);
    ui_fill_rect(fx + 145.0f, fy + 4.0f, fw - 145.0f, 10.0f, 0.10f, 0.12f, 0.18f, 0.95f);
    ui_fill_rect(fx + 145.0f, fy + 4.0f, (fw - 145.0f) * ((float)fury / 100.0f), 10.0f, ar, ag, ab, 0.95f);
    ui_stroke_rect(fx + 145.0f, fy + 4.0f, fw - 145.0f, 10.0f, 1.0f, 1.0f, 0.90f, 0.65f, 0.45f);

    /* [Q] [W] [E] [R] 四張技能卡 */
    SkillId sq = logic_get_slot_skill(eng, af, 0);
    SkillId sw = logic_get_slot_skill(eng, af, 1);
    SkillId se = logic_get_map_ultimate(eng->map_id);
    const SkillInfo *iq = logic_get_skill_info(sq);
    const SkillInfo *iw_sk = logic_get_skill_info(sw);
    const SkillInfo *ie = logic_get_skill_info(se);
    int cq = logic_get_skill_cost(eng, af, sq);
    int cw_sk = logic_get_skill_cost(eng, af, sw);
    int ce = logic_get_skill_cost(eng, af, se);
    int cr = logic_can_free_reroll(eng, af) ? 0 : 10;

    float sy = by_dock + 30.0f;
    float sh = 46.0f;
    float r_w = 108.0f;
    float s_w = (fw - r_w - 24.0f) / 3.0f;

    char lq[96], lw_s[96], le[96], lr[64];
    snprintf(lq, sizeof(lq), "[Q] %s (%d)", iq->name, cq);
    snprintf(lw_s, sizeof(lw_s), "[W] %s (%d)", iw_sk->name, cw_sk);
    snprintf(le, sizeof(le), "[E] %s (%d)", ie->name, ce);
    snprintf(lr, sizeof(lr), cr == 0 ? "[R] 免費換招" : "[R] 換招(10)");

    bool dis_q = locked_turn || !eng->enable_arcade_rules || fury < cq;
    bool dis_w = locked_turn || !eng->enable_arcade_rules || fury < cw_sk;
    bool dis_e = locked_turn || !eng->enable_arcade_rules || fury < ce;
    bool dis_r = locked_turn || !eng->enable_arcade_rules || fury < cr;

    ui_draw_button(ui, fx, sy, s_w, sh, lq, 14,
                   vs->skill_targeting && vs->pending_skill == sq, false, dis_q,
                   1.0f, 0.62f, 0.25f, UI_ACT_SKILL_Q, 0);
    ui_draw_button(ui, fx + s_w + 8.0f, sy, s_w, sh, lw_s, 14,
                   vs->skill_targeting && vs->pending_skill == sw, false, dis_w,
                   0.35f, 0.80f, 1.0f, UI_ACT_SKILL_W, 0);
    ui_draw_button(ui, fx + 2 * (s_w + 8.0f), sy, s_w, sh, le, 14,
                   vs->skill_targeting && vs->pending_skill == se, !dis_e, dis_e,
                   ar, ag, ab, UI_ACT_SKILL_E, 0);
    ui_draw_button(ui, fx + 3 * (s_w + 8.0f), sy, r_w, sh, lr, 13,
                   false, false, dis_r, 0.85f, 0.72f, 1.0f, UI_ACT_SKILL_R, 0);

    /* 底部即時敘事 */
    float ny = by_dock + 84.0f;
    char nbuf[384];
    snprintf(nbuf, sizeof(nbuf), "【%s】 %s",
             vs->narrator_speaker[0] ? vs->narrator_speaker : "萬象編年史",
             vs->narrator_text);
    ui_draw_text(ui, fx, ny, 14, false, 0.92f, 0.94f, 0.98f, 0.96f, 0, nbuf);

    /* 第一人稱遮罩（若處於衝鋒階段） */
    render_cinema_and_fp_overlay(ui, vs);
}

/* ==========================================================================
 * 3. 各類彈窗 (Modal)：選牌 / 設定 / 音效 / 圖鑑 / 戰果結算
 * ========================================================================== */
static void render_modal(UiContext *ui, const UiViewState *vs) {
    int W = ui->win_w, H = ui->win_h;
    const MapInfo *mi = logic_get_map_info(vs->eng->map_id);
    float ar = mi->accent_rgb[0], ag = mi->accent_rgb[1], ab = mi->accent_rgb[2];

    /* 全螢幕半透明遮罩 */
    ui_fill_rect(0, 0, (float)W, (float)H, 0.01f, 0.015f, 0.03f, 0.74f);
    ui_add_block_rect(ui, 0, 0, (float)W, (float)H);

    if (vs->modal == MODAL_DRAFT) {
        float mw = 860.0f, mh = 430.0f;
        if (mw > W - 40.0f) mw = (float)W - 40.0f;
        float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
        ui_draw_panel(ui, mx, my, mw, mh, 1.0f, 0.82f, 0.36f, 0.95f);

        ui_draw_text(ui, mx + mw * 0.5f, my + 20.0f, 13, true, ar, ag, ab, 1.0f, 1, "ROGUELITE ELEMENTAL BLESSING");
        ui_draw_text(ui, mx + mw * 0.5f, my + 40.0f, 26, true, 1.0f, 0.95f, 0.78f, 1.0f, 1, "神域天賦三選一：抉擇你的流派神通");

        float gap = 16.0f;
        float cw = (mw - 48.0f - gap * 2.0f) / 3.0f;
        float ch = 290.0f;
        float cy = my + 98.0f;

        for (int i = 0; i < vs->draft_count && i < 3; i++) {
            const BlessingInfo *bi = logic_get_blessing_info(vs->draft_cards[i]);
            float cx = mx + 24.0f + i * (cw + gap);
            float rr = (bi->rarity == 2) ? 1.0f : (bi->rarity == 1 ? 0.82f : 0.42f);
            float rg = (bi->rarity == 2) ? 0.78f : (bi->rarity == 1 ? 0.46f : 0.78f);
            float rb = (bi->rarity == 2) ? 0.25f : (bi->rarity == 1 ? 1.0f  : 1.0f);
            bool hov = ui_is_hovered(ui, cx, cy, cw, ch);

            ui_register_hit(ui, cx, cy, cw, ch, UI_ACT_PICK_DRAFT, i, false);
            ui_fill_grad_v(cx, cy, cw, ch,
                           hov ? 0.16f : 0.09f, hov ? 0.18f : 0.11f, hov ? 0.26f : 0.17f, 0.96f,
                           0.05f, 0.06f, 0.10f, 0.96f);
            ui_stroke_rect(cx, cy, cw, ch, hov ? 2.5f : 1.5f, rr, rg, rb, hov ? 1.0f : 0.75f);

            const char *rar = (bi->rarity == 2) ? "【傳說神通】" : (bi->rarity == 1 ? "【史詩奧義】" : "【稀有祝福】");
            ui_draw_text(ui, cx + cw * 0.5f, cy + 18.0f, 13, true, rr, rg, rb, 1.0f, 1, rar);
            ui_draw_text(ui, cx + cw * 0.5f, cy + 44.0f, 20, true, 1.0f, 0.96f, 0.86f, 1.0f, 1, bi->name);
            ui_draw_text(ui, cx + cw * 0.5f, cy + 74.0f, 14, true, ar, ag, ab, 0.95f, 1, bi->tag);
            ui_fill_rect(cx + 18.0f, cy + 102.0f, cw - 36.0f, 1.0f, rr, rg, rb, 0.4f);
            ui_draw_text_wrapped(ui, cx + 16.0f, cy + 116.0f, cw - 32.0f, 22.0f, 15, false,
                                 0.90f, 0.92f, 0.96f, 0.96f, bi->desc);

            ui_fill_rect(cx + 20.0f, cy + ch - 48.0f, cw - 40.0f, 34.0f, rr * 0.35f, rg * 0.35f, rb * 0.35f, 0.90f);
            ui_stroke_rect(cx + 20.0f, cy + ch - 48.0f, cw - 40.0f, 34.0f, 1.2f, rr, rg, rb, 0.9f);
            ui_draw_text(ui, cx + cw * 0.5f, cy + ch - 40.0f, 14, true, 1.0f, 0.98f, 0.92f, 1.0f, 1, "點擊締結此天賦");
        }
        return;
    }

    if (vs->modal == MODAL_SETTINGS) {
        float mw = 620.0f, mh = 510.0f;
        float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
        ui_draw_panel(ui, mx, my, mw, mh, ar, ag, ab, 0.95f);

        ui_draw_text(ui, mx + 24.0f, my + 20.0f, 22, true, 1.0f, 0.95f, 0.82f, 1.0f, 0, "遊戲設定");
        ui_draw_button(ui, mx + mw - 86.0f, my + 16.0f, 64.0f, 32.0f, "關閉", 14, false, false, false, ar, ag, ab, UI_ACT_CLOSE_MODAL, 0);

        float x = mx + 24.0f, y = my + 68.0f, iw = mw - 48.0f;

        /* 玩家陣營 */
        ui_draw_text(ui, x, y, 15, true, 0.90f, 0.92f, 0.96f, 1.0f, 0, "玩家執棋陣營");
        y += 24.0f;
        float hw = (iw - 10.0f) * 0.5f;
        ui_draw_button(ui, x, y, hw, 34.0f, "紅方（先手）", 14, vs->eng->player_faction == FACTION_RED, false, false, 1.0f, 0.45f, 0.25f, UI_ACT_SET_PLAYER_FACTION, 0);
        ui_draw_button(ui, x + hw + 10.0f, y, hw, 34.0f, "黑方（後手）", 14, vs->eng->player_faction == FACTION_BLACK, false, false, 0.45f, 0.72f, 1.0f, UI_ACT_SET_PLAYER_FACTION, 1);
        y += 48.0f;

        /* 第一人稱運鏡模式 */
        ui_draw_text(ui, x, y, 15, true, 0.90f, 0.92f, 0.96f, 1.0f, 0, "第一人稱棋子移動運鏡");
        y += 24.0f;
        const char *fp_lbl[4] = { "完整沉浸", "疾速節奏", "僅吃子觸發", "關閉第一人稱" };
        float qw = (iw - 18.0f) / 4.0f;
        for (int i = 0; i < 4; i++) {
            ui_draw_button(ui, x + i * (qw + 6.0f), y, qw, 34.0f, fp_lbl[i], 13,
                           (int)vs->scene->fp_mode == i, false, false, ar, ag, ab, UI_ACT_SET_FP_MODE, i);
        }
        y += 48.0f;

        /* AI 難度 */
        ui_draw_text(ui, x, y, 15, true, 0.90f, 0.92f, 0.96f, 1.0f, 0, "AI 難度");
        y += 24.0f;
        const char *df_lbl[3] = { "見習棋士", "神域宗師", "無雙棋聖" };
        float tw = (iw - 16.0f) / 3.0f;
        for (int i = 0; i < 3; i++) {
            ui_draw_button(ui, x + i * (tw + 8.0f), y, tw, 34.0f, df_lbl[i], 14,
                           (int)vs->ai_diff == i, false, false, ar, ag, ab, UI_ACT_SET_DIFFICULTY, i);
        }
        y += 52.0f;

        /* 三項視覺／玩法開關 */
        ui_draw_button(ui, x, y, iw, 38.0f,
                       vs->eng->enable_arcade_rules ? "神域進化玩法（14招技能／卡牌／傳送門／聖物）：已開啟" : "神域進化玩法（純經典中國象棋規則）：已關閉",
                       14, vs->eng->enable_arcade_rules, false, false, ar, ag, ab, UI_ACT_TOGGLE_ARCADE, 0);
        y += 46.0f;
        ui_draw_button(ui, x, y, iw, 38.0f,
                       vs->scene->enable_kill_fx ? "七兵種 2.39:1 黑框電影擊殺處決動畫：已開啟" : "七兵種 2.39:1 黑框電影擊殺處決動畫：已關閉",
                       14, vs->scene->enable_kill_fx, false, false, ar, ag, ab, UI_ACT_TOGGLE_KILL_FX, 0);
        y += 46.0f;
        ui_draw_button(ui, x, y, iw, 38.0f,
                       vs->scene->show_env_fx ? "六大動態 3D 世界環境特效（魔鬼魚／土星環／天雷）：已開啟" : "六大動態 3D 世界環境特效：精簡模式",
                       14, vs->scene->show_env_fx, false, false, ar, ag, ab, UI_ACT_TOGGLE_ENV_FX, 0);
        return;
    }

    if (vs->modal == MODAL_AUDIO) {
        float mw = 560.0f, mh = 430.0f;
        float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
        ui_draw_panel(ui, mx, my, mw, mh, ar, ag, ab, 0.95f);

        ui_draw_text(ui, mx + 24.0f, my + 20.0f, 22, true, 1.0f, 0.95f, 0.82f, 1.0f, 0, "古風原聲音樂與音效");
        ui_draw_button(ui, mx + mw - 86.0f, my + 16.0f, 64.0f, 32.0f, "關閉", 14, false, false, false, ar, ag, ab, UI_ACT_CLOSE_MODAL, 0);

        float x = mx + 26.0f, y = my + 84.0f, iw = mw - 52.0f;
        ui_draw_slider(ui, x, y, iw, 16.0f, "總音量 (Master)", vs->master_vol, ar, ag, ab, UI_ACT_SLIDER_MASTER);
        y += 58.0f;
        ui_draw_slider(ui, x, y, iw, 16.0f, "古風配樂音量 (古箏／琵琶／竹簫／堂鼓)", vs->bgm_vol, 0.95f, 0.76f, 0.35f, UI_ACT_SLIDER_BGM);
        y += 58.0f;
        ui_draw_slider(ui, x, y, iw, 16.0f, "戰場音效音量 (棋落／編鐘／處決斬擊)", vs->sfx_vol, 0.45f, 0.85f, 1.0f, UI_ACT_SLIDER_SFX);
        y += 46.0f;

        float tw = (iw - 16.0f) / 3.0f;
        ui_draw_button(ui, x, y, tw, 36.0f, vs->bgm_enabled ? "古風配樂：開" : "古風配樂：關", 14, vs->bgm_enabled, false, false, ar, ag, ab, UI_ACT_TOGGLE_BGM, 0);
        ui_draw_button(ui, x + tw + 8.0f, y, tw, 36.0f, vs->sfx_enabled ? "戰場音效：開" : "戰場音效：關", 14, vs->sfx_enabled, false, false, ar, ag, ab, UI_ACT_TOGGLE_SFX, 0);
        ui_draw_button(ui, x + 2 * (tw + 8.0f), y, tw, 36.0f, vs->dynamic_tension ? "將軍變奏：開" : "將軍變奏：關", 14, vs->dynamic_tension, false, false, ar, ag, ab, UI_ACT_TOGGLE_TENSION, 0);
        y += 54.0f;

        ui_draw_button(ui, x, y, iw, 42.0f, "試聽古箏琶音與青銅編鐘原聲 (Karplus-Strong 物理合成)", 15, false, true, false, ar, ag, ab, UI_ACT_TEST_AUDIO, 0);
        return;
    }

    if (vs->modal == MODAL_CODEX) {
        float mw = 840.0f, mh = 560.0f;
        if (mw > W - 40.0f) mw = (float)W - 40.0f;
        if (mh > H - 40.0f) mh = (float)H - 40.0f;
        float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
        ui_draw_panel(ui, mx, my, mw, mh, ar, ag, ab, 0.96f);

        ui_draw_text(ui, mx + 24.0f, my + 20.0f, 22, true, 1.0f, 0.95f, 0.82f, 1.0f, 0, "萬象神域圖鑑典籍");
        ui_draw_button(ui, mx + mw - 86.0f, my + 16.0f, 64.0f, 32.0f, "關閉", 14, false, false, false, ar, ag, ab, UI_ACT_CLOSE_MODAL, 0);

        float x = mx + 24.0f, y = my + 64.0f, iw = mw - 48.0f;
        float tw = (iw - 16.0f) / 3.0f;
        ui_draw_button(ui, x, y, tw, 34.0f, "六大元素神域", 14, vs->codex_tab == 0, false, false, ar, ag, ab, UI_ACT_CODEX_TAB, 0);
        ui_draw_button(ui, x + tw + 8.0f, y, tw, 34.0f, "七大活靈英雄兵種", 14, vs->codex_tab == 1, false, false, ar, ag, ab, UI_ACT_CODEX_TAB, 1);
        ui_draw_button(ui, x + 2 * (tw + 8.0f), y, tw, 34.0f, "六域戰役劇本", 14, vs->codex_tab == 2, false, false, ar, ag, ab, UI_ACT_CODEX_TAB, 2);
        y += 48.0f;

        if (vs->codex_tab == 0) {
            float cw = (iw - 14.0f) * 0.5f, ch = 128.0f;
            for (int i = 0; i < MAP_COUNT; i++) {
                const MapInfo *m = logic_get_map_info((MapId)i);
                const SkillInfo *ult = logic_get_skill_info(logic_get_map_ultimate((MapId)i));
                int c = i % 2, r = i / 2;
                float bx = x + c * (cw + 14.0f), by = y + r * (ch + 10.0f);
                ui_fill_rect(bx, by, cw, ch, 0.08f, 0.10f, 0.16f, 0.88f);
                ui_stroke_rect(bx, by, cw, ch, 1.2f, m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2], 0.65f);
                ui_draw_text(ui, bx + 10.0f, by + 8.0f, 16, true, m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2], 1.0f, 0, m->name);
                char uline[128];
                snprintf(uline, sizeof(uline), "專屬大招 [E]：%s (%d 戰意)", ult->name, ult->base_cost);
                ui_draw_text(ui, bx + 10.0f, by + 32.0f, 13, true, 1.0f, 0.92f, 0.68f, 1.0f, 0, uline);
                ui_draw_text_wrapped(ui, bx + 10.0f, by + 54.0f, cw - 20.0f, 18.0f, 13, false, 0.84f, 0.88f, 0.94f, 0.95f, m->desc);
            }
        } else if (vs->codex_tab == 1) {
            float rh = 58.0f;
            for (int i = 0; i < PIECE_TYPE_COUNT; i++) {
                const PieceTypeInfo *pi = logic_get_piece_type_info((PieceType)i);
                float by = y + i * (rh + 5.0f);
                ui_fill_rect(x, by, iw, rh, 0.08f, 0.10f, 0.16f, 0.86f);
                ui_stroke_rect(x, by, iw, rh, 1.0f, ar, ag, ab, 0.45f);
                char ttl[128];
                snprintf(ttl, sizeof(ttl), "【%s / %s】  %s", pi->red_char, pi->black_char, pi->role);
                ui_draw_text(ui, x + 12.0f, by + 8.0f, 15, true, 1.0f, 0.94f, 0.72f, 1.0f, 0, ttl);
                ui_draw_text(ui, x + 12.0f, by + 32.0f, 13, false, 0.84f, 0.88f, 0.94f, 0.95f, 0, pi->rule);
            }
        } else {
            float rh = 68.0f;
            for (int i = 0; i < MAP_COUNT; i++) {
                const MapInfo *m = logic_get_map_info((MapId)i);
                float by = y + i * (rh + 6.0f);
                ui_fill_rect(x, by, iw, rh, 0.08f, 0.10f, 0.16f, 0.86f);
                ui_stroke_rect(x, by, iw, rh, 1.0f, m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2], 0.55f);
                char hdr[160];
                snprintf(hdr, sizeof(hdr), "%s   |   對手：%s",
                         vs->chapter_titles[i] ? vs->chapter_titles[i] : m->name,
                         vs->chapter_rivals[i] ? vs->chapter_rivals[i] : m->black_faction_name);
                ui_draw_text(ui, x + 12.0f, by + 8.0f, 15, true, m->accent_rgb[0], m->accent_rgb[1], m->accent_rgb[2], 1.0f, 0, hdr);
                ui_draw_text_wrapped(ui, x + 12.0f, by + 32.0f, iw - 24.0f, 17.0f, 13, false,
                                     0.86f, 0.89f, 0.95f, 0.95f,
                                     vs->chapter_intros[i] ? vs->chapter_intros[i] : m->desc);
            }
        }
        return;
    }

    if (vs->modal == MODAL_SETTLEMENT && vs->has_settlement) {
        const SettlementReport *rep = &vs->settlement;
        float mw = 700.0f, mh = 520.0f;
        float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
        ui_draw_panel(ui, mx, my, mw, mh, ar, ag, ab, 0.96f);

        /* 頂部評級與標題 */
        char rank_s[4] = { rep->rank, '\0', '\0', '\0' };
        ui_fill_rect(mx + 26.0f, my + 24.0f, 76.0f, 76.0f, ar * 0.35f, ag * 0.28f, ab * 0.18f, 0.95f);
        ui_stroke_rect(mx + 26.0f, my + 24.0f, 76.0f, 76.0f, 2.2f, 1.0f, 0.88f, 0.45f, 1.0f);
        ui_draw_text(ui, mx + 64.0f, my + 38.0f, 42, true, 1.0f, 0.94f, 0.65f, 1.0f, 1, rank_s);

        const char *outcome = rep->is_draw ? "萬象平衡・和局" : (rep->player_won ? "神域凱旋・大勝！" : "神域隕落・敗北");
        ui_draw_text(ui, mx + 120.0f, my + 24.0f, 28, true,
                     rep->player_won ? 1.0f : 0.95f, rep->player_won ? 0.92f : 0.55f, rep->player_won ? 0.55f : 0.50f,
                     1.0f, 0, outcome);
        ui_draw_text(ui, mx + 120.0f, my + 60.0f, 15, false, 0.86f, 0.90f, 0.96f, 0.96f, 0, rep->win_reason);
        char score_s[64];
        snprintf(score_s, sizeof(score_s), "綜合戰績積分：%d 分", rep->score);
        ui_draw_text(ui, mx + 120.0f, my + 84.0f, 15, true, ar, ag, ab, 1.0f, 0, score_s);

        /* 六項戰績卡片 */
        float x = mx + 26.0f, y = my + 122.0f, iw = mw - 52.0f;
        float sw = (iw - 16.0f) / 3.0f, sh = 64.0f;
        const char *k_lbl[6] = { "總回合數", "對局耗時", "累計殲敵", "奧義釋放", "最高連殺", "傳送門突襲" };
        char v_str[6][32];
        snprintf(v_str[0], 32, "%d 回合", rep->turn_number);
        snprintf(v_str[1], 32, "%02d:%02d", rep->duration_sec / 60, rep->duration_sec % 60);
        snprintf(v_str[2], 32, "%d 尊", rep->my_stats.captures);
        snprintf(v_str[3], 32, "%d 次", rep->my_stats.skills_used);
        snprintf(v_str[4], 32, "%d 連殺", rep->my_stats.max_streak);
        snprintf(v_str[5], 32, "%d 次", rep->my_stats.portals_used);

        for (int i = 0; i < 6; i++) {
            int c = i % 3, r = i / 3;
            float bx = x + c * (sw + 8.0f), by = y + r * (sh + 8.0f);
            ui_fill_rect(bx, by, sw, sh, 0.08f, 0.10f, 0.16f, 0.90f);
            ui_stroke_rect(bx, by, sw, sh, 1.0f, ar, ag, ab, 0.45f);
            ui_draw_text(ui, bx + 12.0f, by + 10.0f, 13, false, 0.72f, 0.78f, 0.88f, 0.95f, 0, k_lbl[i]);
            ui_draw_text(ui, bx + 12.0f, by + 32.0f, 20, true, 1.0f, 0.96f, 0.84f, 1.0f, 0, v_str[i]);
        }

        /* 榮譽勳章 */
        y += 2 * (sh + 8.0f) + 14.0f;
        ui_draw_text(ui, x, y, 15, true, 1.0f, 0.88f, 0.55f, 1.0f, 0, "本局獲得榮譽勳章");
        y += 26.0f;
        for (int i = 0; i < rep->badge_count && i < 4; i++) {
            char b_line[160];
            snprintf(b_line, sizeof(b_line), "◆ %s  —  %s", rep->badge_titles[i], rep->badge_descs[i]);
            ui_draw_text(ui, x + 6.0f, y, 14, false, 0.90f, 0.93f, 0.98f, 0.96f, 0, b_line);
            y += 24.0f;
        }

        /* 底部按鈕 */
        float btn_y = my + mh - 62.0f;
        float bw2 = (iw - 14.0f) * 0.5f;
        ui_draw_button(ui, x, btn_y, bw2, 42.0f, "進入終局劇情畫面", 16, false, true, false, ar, ag, ab, UI_ACT_GOTO_ENDING, 0);
        ui_draw_button(ui, x + bw2 + 14.0f, btn_y, bw2, 42.0f, "立即再戰一局", 16, false, false, false, ar, ag, ab, UI_ACT_PLAY_AGAIN, 0);
    }
}

/* ==========================================================================
 * 4. 遊戲結束終局畫面 (SCREEN_ENDING)：動態繪製光芒紋章 CG + 終局劇本
 * ========================================================================== */
static void render_ending_screen(UiContext *ui, const UiViewState *vs) {
    int W = ui->win_w, H = ui->win_h;
    const MapInfo *mi = logic_get_map_info(vs->eng->map_id);
    float ar = mi->accent_rgb[0], ag = mi->accent_rgb[1], ab = mi->accent_rgb[2];
    float t = vs->scene->elapsed;

    /* 漸層暗幕 */
    ui_fill_grad_v(0, 0, (float)W, (float)H,
                   0.02f, 0.025f, 0.055f, 0.82f,
                   0.04f, 0.02f, 0.045f, 0.88f);

    float mw = 820.0f, mh = 560.0f;
    if (mw > W - 40.0f) mw = (float)W - 40.0f;
    if (mh > H - 40.0f) mh = (float)H - 40.0f;
    float mx = ((float)W - mw) * 0.5f, my = ((float)H - mh) * 0.5f;
    ui_draw_panel(ui, mx, my, mw, mh, ar, ag, ab, 0.94f);

    /* 上半部動態 OpenGL 終局紋章 CG 框 */
    float cx = mx + 24.0f, cy = my + 22.0f, cw = mw - 48.0f, ch = 200.0f;
    ui_fill_grad_v(cx, cy, cw, ch,
                   ar * 0.24f, ag * 0.20f, ab * 0.24f, 0.95f,
                   0.04f, 0.05f, 0.09f, 0.95f);
    ui_stroke_rect(cx, cy, cw, ch, 1.6f, ar, ag, ab, 0.80f);

    /* 旋轉神域光芒射線與雙重符文圓環 */
    float ox = cx + cw * 0.5f, oy = cy + ch * 0.5f;
    glBegin(GL_TRIANGLES);
    for (int i = 0; i < 16; i++) {
        float a1 = t * 0.25f + (float)i * (6.283185f / 16.0f);
        float a2 = a1 + 0.14f;
        glColor4f(ar, ag, ab, 0.26f);
        glVertex2f(ox, oy);
        glColor4f(ar, ag, ab, 0.0f);
        glVertex2f(ox + cosf(a1) * 180.0f, oy + sinf(a1) * 90.0f);
        glVertex2f(ox + cosf(a2) * 180.0f, oy + sinf(a2) * 90.0f);
    }
    glEnd();

    glLineWidth(2.0f);
    glColor4f(1.0f, 0.90f, 0.58f, 0.85f);
    glBegin(GL_LINE_LOOP);
    for (int i = 0; i < 48; i++) {
        float a = (float)i * 6.283185f / 48.0f;
        glVertex2f(ox + cosf(a) * 68.0f, oy + sinf(a) * 68.0f);
    }
    glEnd();
    glLineWidth(1.0f);

    ui_draw_text(ui, ox, oy - 30.0f, 14, true, ar, ag, ab, 1.0f, 1, vs->ending_subtitle);
    ui_draw_text(ui, ox, oy - 4.0f, 32, true, 1.0f, 0.96f, 0.84f, 1.0f, 1, vs->ending_title);

    /* 終局故事段落與宿敵遺言 */
    float ty = cy + ch + 20.0f;
    ty += ui_draw_text_wrapped(ui, cx + 8.0f, ty, cw - 16.0f, 24.0f, 16, false,
                               0.90f, 0.92f, 0.96f, 0.96f, vs->ending_body) * 24.0f + 16.0f;
    if (vs->ending_quote[0]) {
        ui_fill_rect(cx, ty, cw, 58.0f, ar * 0.14f, ag * 0.14f, ab * 0.14f, 0.85f);
        ui_stroke_rect(cx, ty, cw, 58.0f, 1.0f, ar, ag, ab, 0.50f);
        ui_draw_text_wrapped(ui, cx + 14.0f, ty + 12.0f, cw - 28.0f, 20.0f, 14, true,
                             1.0f, 0.92f, 0.72f, 0.98f, vs->ending_quote);
    }

    /* 底部操作鍵 */
    float btn_y = my + mh - 64.0f;
    if (vs->has_next_chapter) {
        float bw3 = (cw - 24.0f) / 3.0f;
        ui_draw_button(ui, cx, btn_y, bw3, 44.0f, "挑戰下一神域章節", 15, false, true, false, ar, ag, ab, UI_ACT_NEXT_CHAPTER, 0);
        ui_draw_button(ui, cx + bw3 + 12.0f, btn_y, bw3, 44.0f, "重戰本章", 15, false, false, false, ar, ag, ab, UI_ACT_PLAY_AGAIN, 0);
        ui_draw_button(ui, cx + 2 * (bw3 + 12.0f), btn_y, bw3, 44.0f, "返回主畫面", 15, false, false, false, ar, ag, ab, UI_ACT_BACK_TITLE, 0);
    } else {
        float bw2 = (cw - 16.0f) * 0.5f;
        ui_draw_button(ui, cx, btn_y, bw2, 44.0f, "再戰一局", 16, false, true, false, ar, ag, ab, UI_ACT_PLAY_AGAIN, 0);
        ui_draw_button(ui, cx + bw2 + 16.0f, btn_y, bw2, 44.0f, "返回主畫面", 16, false, false, false, ar, ag, ab, UI_ACT_BACK_TITLE, 0);
    }
}

/* ==========================================================================
 * 5. UI 總渲染入口與滑鼠命中查詢
 * ========================================================================== */
void ui_render(UiContext *ui, const UiViewState *vs, int win_w, int win_h, int mouse_x, int mouse_y) {
    ui->win_w = win_w;
    ui->win_h = win_h;
    ui->mouse_x = mouse_x;
    ui->mouse_y = mouse_y;
    ui->hit_box_count = 0;
    ui->block_rect_count = 0;
    ui->frame_counter++;

    glMatrixMode(GL_PROJECTION);
    glPushMatrix();
    glLoadIdentity();
    glOrtho(0.0, (double)win_w, (double)win_h, 0.0, -1.0, 1.0);

    glMatrixMode(GL_MODELVIEW);
    glPushMatrix();
    glLoadIdentity();

    glPushAttrib(GL_ENABLE_BIT | GL_COLOR_BUFFER_BIT | GL_LINE_BIT);
    glDisable(GL_DEPTH_TEST);
    glDisable(GL_LIGHTING);
    glDisable(GL_CULL_FACE);
    glDisable(GL_FOG);
    glEnable(GL_BLEND);
    glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);

    if (vs->screen == SCREEN_TITLE) {
        render_title_screen(ui, vs);
    } else if (vs->screen == SCREEN_PLAYING) {
        render_playing_hud(ui, vs);
    } else if (vs->screen == SCREEN_ENDING) {
        render_ending_screen(ui, vs);
    }

    if (vs->modal != MODAL_NONE) {
        /* 彈窗開啟時清空底層按鈕命中表，確保只點擊彈窗內控制項 */
        ui->hit_box_count = 0;
        render_modal(ui, vs);
    }

    glPopAttrib();
    glMatrixMode(GL_MODELVIEW);
    glPopMatrix();
    glMatrixMode(GL_PROJECTION);
    glPopMatrix();
}

UiHitResult ui_hit_test(const UiContext *ui, int mx, int my) {
    UiHitResult res = { UI_ACT_NONE, 0 };
    for (int i = ui->hit_box_count - 1; i >= 0; i--) {
        const UiHitBox *b = &ui->hit_boxes[i];
        if (mx >= b->x && mx <= b->x + b->w && my >= b->y && my <= b->y + b->h) {
            res.action = b->action;
            if (b->is_slider) {
                float t = ((float)mx - b->x) / (b->w > 1.0f ? b->w : 1.0f);
                if (t < 0.0f) t = 0.0f;
                if (t > 1.0f) t = 1.0f;
                res.param = (int)(t * 100.0f + 0.5f);
            } else {
                res.param = b->param;
            }
            return res;
        }
    }
    return res;
}

bool ui_is_pointer_over_ui(const UiContext *ui, const UiViewState *vs, int mx, int my) {
    if (vs->screen != SCREEN_PLAYING || vs->modal != MODAL_NONE) return true;
    for (int i = 0; i < ui->block_rect_count; i++) {
        const UiRect *r = &ui->block_rects[i];
        if (mx >= r->x && mx <= r->x + r->w && my >= r->y && my <= r->y + r->h) return true;
    }
    return false;
}
