/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 2D 介面、繁體中文 GDI 快取字型與黑框電影覆蓋層 (art_ui.h)
 * 包含：主畫面（含六圖即時預覽切換）、戰場 HUD、14招技能列、Roguelite 選牌、
 *       設定／古風音效／圖鑑視窗、戰果結算與終局 CG 畫面
 * ========================================================================== */
#ifndef CHRONO_ART_UI_H
#define CHRONO_ART_UI_H

#include "../../logic/c/game_types.h"
#include "art_scene3d.h"

#define UI_MAX_HIT_BOXES 128
#define UI_MAX_BLOCK_RECTS 32
#define UI_FONT_CACHE_SIZE 160

typedef enum {
    SCREEN_TITLE = 0,
    SCREEN_PLAYING = 1,
    SCREEN_ENDING = 2
} UiScreen;

typedef enum {
    MODAL_NONE = 0,
    MODAL_DRAFT = 1,
    MODAL_SETTINGS = 2,
    MODAL_AUDIO = 3,
    MODAL_CODEX = 4,
    MODAL_SETTLEMENT = 5
} UiModal;

typedef enum {
    UI_ACT_NONE = 0,
    UI_ACT_SELECT_MAP,
    UI_ACT_SET_VS_MODE,
    UI_ACT_SET_BOARD_MODE,
    UI_ACT_SET_DIFFICULTY,
    UI_ACT_START_GAME,
    UI_ACT_OPEN_SETTINGS,
    UI_ACT_OPEN_AUDIO,
    UI_ACT_OPEN_CODEX,
    UI_ACT_CLOSE_MODAL,
    UI_ACT_CAM_PRESET,
    UI_ACT_BACK_TITLE,
    UI_ACT_SWITCH_MAP,
    UI_ACT_UNDO,
    UI_ACT_HINT,
    UI_ACT_RESIGN,
    UI_ACT_SKILL_Q,
    UI_ACT_SKILL_W,
    UI_ACT_SKILL_E,
    UI_ACT_SKILL_R,
    UI_ACT_CANCEL_SKILL,
    UI_ACT_SKIP_ANIM,
    UI_ACT_PICK_DRAFT,
    UI_ACT_SET_PLAYER_FACTION,
    UI_ACT_SET_FP_MODE,
    UI_ACT_TOGGLE_ARCADE,
    UI_ACT_TOGGLE_KILL_FX,
    UI_ACT_TOGGLE_ENV_FX,
    UI_ACT_SLIDER_MASTER,
    UI_ACT_SLIDER_BGM,
    UI_ACT_SLIDER_SFX,
    UI_ACT_TOGGLE_BGM,
    UI_ACT_TOGGLE_SFX,
    UI_ACT_TOGGLE_TENSION,
    UI_ACT_TEST_AUDIO,
    UI_ACT_CODEX_TAB,
    UI_ACT_GOTO_ENDING,
    UI_ACT_PLAY_AGAIN,
    UI_ACT_NEXT_CHAPTER
} UiAction;

typedef struct {
    UiAction action;
    int param;
} UiHitResult;

typedef struct {
    float x, y, w, h;
    UiAction action;
    int param;
    bool is_slider;
} UiHitBox;

typedef struct {
    float x, y, w, h;
} UiRect;

typedef struct {
    bool used;
    unsigned int tex_id;
    unsigned int last_frame;
    uint64_t hash;
    int size;
    bool bold;
    int str_w, str_h;
    int tex_w, tex_h;
    char text[256];
} UiFontEntry;

typedef struct {
    void *mem_dc;
    void *dib_bmp;
    void *dib_bits;
    int dib_w, dib_h;
    unsigned int frame_counter;
    UiFontEntry cache[UI_FONT_CACHE_SIZE];

    int win_w, win_h;
    int mouse_x, mouse_y;
    UiHitBox hit_boxes[UI_MAX_HIT_BOXES];
    int hit_box_count;
    UiRect block_rects[UI_MAX_BLOCK_RECTS];
    int block_rect_count;
} UiContext;

typedef struct {
    UiScreen screen;
    UiModal modal;
    const GameEngine *eng;
    const Scene3D *scene;

    /* 設定與音效數值（由 main.c 注入，避免跨模組循環相依） */
    AiDifficulty ai_diff;
    float master_vol;
    float bgm_vol;
    float sfx_vol;
    bool bgm_enabled;
    bool sfx_enabled;
    bool dynamic_tension;
    int codex_tab;
    int campaign_stage;

    /* 主動技能選目標提示 */
    bool skill_targeting;
    SkillId pending_skill;
    char skill_prompt[160];

    /* 底部即時敘事 */
    char narrator_speaker[64];
    char narrator_text[256];

    /* 連殺／事件橫幅 */
    char toast_title[96];
    char toast_sub[160];
    float toast_timer;
    float toast_rgb[3];

    /* 2.39:1 黑框電影處決文字 */
    char cinema_headline[96];
    char cinema_cut_label[96];
    char cinema_vs_line[128];
    char cinema_quote[192];
    float cinema_rgb[3];

    /* 目前選中棋子的劇本稱號 */
    char selected_piece_title[96];

    /* Roguelite 三選一卡牌 */
    int draft_count;
    BlessingId draft_cards[3];
    Faction draft_faction;

    /* 結算與終局畫面 */
    bool has_settlement;
    SettlementReport settlement;
    char ending_title[96];
    char ending_subtitle[128];
    char ending_body[768];
    char ending_quote[256];
    bool has_next_chapter;

    /* 戰役 6 章摘要供圖鑑顯示 */
    const char *chapter_titles[MAP_COUNT];
    const char *chapter_rivals[MAP_COUNT];
    const char *chapter_intros[MAP_COUNT];
} UiViewState;

void ui_init(UiContext *ui);
void ui_shutdown(UiContext *ui);
void ui_render(UiContext *ui, const UiViewState *vs, int win_w, int win_h, int mouse_x, int mouse_y);
UiHitResult ui_hit_test(const UiContext *ui, int mx, int my);
bool ui_is_pointer_over_ui(const UiContext *ui, const UiViewState *vs, int mx, int my);

#endif /* CHRONO_ART_UI_H */
