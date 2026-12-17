/* ==========================================================================
 * 遊戲音效分支：純 C 即時古風原聲物理合成引擎 (audio_engine.c)
 * 純物理建模合成（零電子鋸齒／方波感）：
 *  - Karplus-Strong 絲弦物理撥弦（古箏、琵琶、古琴）
 *  - 氣聲竹簫（溫暖泛音＋呼吸氣流＋自然抖音）
 *  - 堂鼓戰鼓（鼓皮降頻共振＋木槌擊皮）
 *  - 青銅編鐘（五組古鐘非諧波泛音）
 *  - 檀木棋子落盤聲＋四抽頭古殿空間殘響
 * ========================================================================== */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <mmsystem.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

#include "audio_engine.h"

#define AUDIO_SR        44100
#define AUDIO_BUF_FRAMES 1024
#define AUDIO_NUM_BUFS  4
#define AUDIO_PI        3.14159265358979323846f
#define AUDIO_TWO_PI    6.28318530717958647692f

#define MAX_PLUCK_VOICES  28
#define MAX_XIAO_VOICES   6
#define MAX_DRUM_VOICES   8
#define MAX_BELL_VOICES   10
#define MAX_WOOD_VOICES   8
#define MAX_WHOOSH_VOICES 8
#define MAX_DELAY_NOTES   48

#define KS_MAX_LEN 768
#define REV_LEN    8192

typedef struct {
    bool active;
    bool is_bgm;
    float buf[KS_MAX_LEN];
    int len;
    int idx;
    float damping;
    float lp_prev;
    float brightness; /* 0..1 */
    float gain;
    float pan_l, pan_r;
    float env;
    int samples_left;
} PluckVoice;

typedef struct {
    bool active;
    bool is_bgm;
    float freq;
    float phase;
    float vib_phase;
    float time;
    float dur;
    float gain;
    float pan_l, pan_r;
    float breath_lp;
} XiaoVoice;

typedef struct {
    bool active;
    bool is_bgm;
    float f_start, f_end;
    float phase;
    float time;
    float dur;
    float gain;
    float pan_l, pan_r;
    float slap_lp;
} DrumVoice;

typedef struct {
    bool active;
    bool is_bgm;
    float base_freq;
    float phases[5];
    float time;
    float dur;
    float gain;
    float pan_l, pan_r;
} BellVoice;

typedef struct {
    bool active;
    bool is_bgm;
    float f1, f2;
    float p1, p2;
    float time;
    float dur;
    float gain;
    float pan_l, pan_r;
} WoodVoice;

typedef struct {
    bool active;
    bool is_bgm;
    float f_start, f_end;
    float lp1, lp2;
    float time;
    float dur;
    float gain;
    float pan_l, pan_r;
} WhooshVoice;

/* 排程延遲音符（用於古箏琶音、編鐘連敲、處決多段音效） */
typedef enum {
    SCHED_PLUCK = 0,
    SCHED_XIAO,
    SCHED_DRUM,
    SCHED_BELL,
    SCHED_WOOD,
    SCHED_WHOOSH
} SchedKind;

typedef struct {
    bool active;
    bool is_bgm;
    SchedKind kind;
    int delay_samples;
    float p1, p2, p3, p4, pan; /* 參數依樂器而定 */
} ScheduledNote;

struct AudioEngine {
    AudioSettings cfg;
    BgmTrack bgm_track;

    /* 執行緒與 WinMM 裝置 */
    HWAVEOUT hwo;
    bool device_ok;
    volatile bool running;
    HANDLE thread_handle;
    HANDLE event_handle;
    CRITICAL_SECTION lock;
    WAVEHDR headers[AUDIO_NUM_BUFS];
    int16_t pcm_bufs[AUDIO_NUM_BUFS][AUDIO_BUF_FRAMES * 2];

    /* 語音池 */
    PluckVoice plucks[MAX_PLUCK_VOICES];
    XiaoVoice xiaos[MAX_XIAO_VOICES];
    DrumVoice drums[MAX_DRUM_VOICES];
    BellVoice bells[MAX_BELL_VOICES];
    WoodVoice woods[MAX_WOOD_VOICES];
    WhooshVoice whooshes[MAX_WHOOSH_VOICES];
    ScheduledNote sched[MAX_DELAY_NOTES];

    /* 古殿立體聲空間殘響緩衝區 */
    float rev_l[REV_LEN];
    float rev_r[REV_LEN];
    int rev_idx;
    float rev_lp_l, rev_lp_r;

    /* BGM 五聲音階編曲節拍器 */
    int bgm_step;
    int bgm_samples_until_next;

    /* 快速雜訊亂數種子 */
    uint32_t rng;
};

static float fast_randf(AudioEngine *ae) {
    ae->rng = ae->rng * 1664525u + 1013904223u;
    return ((float)(ae->rng >> 8) / 8388608.0f) - 1.0f;
}

static void calc_pan(float pan, float *pl, float *pr) {
    if (pan < -1.0f) pan = -1.0f;
    if (pan > 1.0f) pan = 1.0f;
    float a = (pan + 1.0f) * 0.25f * AUDIO_PI;
    *pl = cosf(a);
    *pr = sinf(a);
}

/* ==========================================================================
 * 樂器即時觸發（必須在持有 ae->lock 時呼叫）
 * ========================================================================== */
/* style: 0=古箏, 1=琵琶, 2=古琴 */
static void trigger_pluck_locked(AudioEngine *ae, bool is_bgm, float freq, float gain,
                                 float dur, int style, float pan) {
    if (freq < 65.0f) freq = 65.0f;
    if (freq > 1350.0f) freq = 1350.0f;

    PluckVoice *v = &ae->plucks[0];
    int min_left = 0x7FFFFFFF;
    for (int i = 0; i < MAX_PLUCK_VOICES; i++) {
        if (!ae->plucks[i].active) { v = &ae->plucks[i]; break; }
        if (ae->plucks[i].samples_left < min_left) {
            min_left = ae->plucks[i].samples_left;
            v = &ae->plucks[i];
        }
    }

    int n = (int)((float)AUDIO_SR / freq + 0.5f);
    if (n < 32) n = 32;
    if (n >= KS_MAX_LEN) n = KS_MAX_LEN - 1;

    /* 用柔化白雜訊＋微低頻正弦激發絲弦，徹底消除尖銳電子感 */
    float prev = 0.0f;
    float alpha = (style == 1) ? 0.58f : (style == 2 ? 0.22f : 0.38f);
    for (int i = 0; i < n; i++) {
        float win = sinf(AUDIO_PI * (float)i / (float)n);
        float noise = fast_randf(ae);
        prev = prev + alpha * (noise - prev);
        float body = sinf(AUDIO_TWO_PI * (float)i / (float)n) * 0.32f;
        v->buf[i] = (prev * 0.78f + body) * (0.45f + 0.55f * win);
    }

    v->active = true;
    v->is_bgm = is_bgm;
    v->len = n;
    v->idx = 0;
    v->lp_prev = 0.0f;
    v->damping = (style == 1) ? 0.9915f : (style == 2 ? 0.9978f : 0.9962f);
    v->brightness = (style == 1) ? 0.62f : (style == 2 ? 0.34f : 0.48f);
    v->gain = gain;
    v->env = 1.0f;
    v->samples_left = (int)(dur * (float)AUDIO_SR);
    if (v->samples_left < 2000) v->samples_left = 2000;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void trigger_xiao_locked(AudioEngine *ae, bool is_bgm, float freq, float gain,
                                float dur, float pan) {
    XiaoVoice *v = &ae->xiaos[0];
    for (int i = 0; i < MAX_XIAO_VOICES; i++) {
        if (!ae->xiaos[i].active) { v = &ae->xiaos[i]; break; }
    }
    v->active = true;
    v->is_bgm = is_bgm;
    v->freq = freq;
    v->phase = 0.0f;
    v->vib_phase = 0.0f;
    v->time = 0.0f;
    v->dur = dur;
    v->gain = gain;
    v->breath_lp = 0.0f;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void trigger_drum_locked(AudioEngine *ae, bool is_bgm, float f_start, float f_end,
                                float gain, float dur, float pan) {
    DrumVoice *v = &ae->drums[0];
    for (int i = 0; i < MAX_DRUM_VOICES; i++) {
        if (!ae->drums[i].active) { v = &ae->drums[i]; break; }
    }
    v->active = true;
    v->is_bgm = is_bgm;
    v->f_start = f_start;
    v->f_end = f_end;
    v->phase = 0.0f;
    v->time = 0.0f;
    v->dur = dur;
    v->gain = gain;
    v->slap_lp = 0.0f;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void trigger_bell_locked(AudioEngine *ae, bool is_bgm, float base_freq, float gain,
                                float dur, float pan) {
    BellVoice *v = &ae->bells[0];
    for (int i = 0; i < MAX_BELL_VOICES; i++) {
        if (!ae->bells[i].active) { v = &ae->bells[i]; break; }
    }
    v->active = true;
    v->is_bgm = is_bgm;
    v->base_freq = base_freq;
    memset(v->phases, 0, sizeof(v->phases));
    v->time = 0.0f;
    v->dur = dur;
    v->gain = gain;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void trigger_wood_locked(AudioEngine *ae, bool is_bgm, float f1, float f2,
                                float gain, float dur, float pan) {
    WoodVoice *v = &ae->woods[0];
    for (int i = 0; i < MAX_WOOD_VOICES; i++) {
        if (!ae->woods[i].active) { v = &ae->woods[i]; break; }
    }
    v->active = true;
    v->is_bgm = is_bgm;
    v->f1 = f1;
    v->f2 = f2;
    v->p1 = 0.0f;
    v->p2 = 0.0f;
    v->time = 0.0f;
    v->dur = dur;
    v->gain = gain;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void trigger_whoosh_locked(AudioEngine *ae, bool is_bgm, float f_start, float f_end,
                                  float gain, float dur, float pan) {
    WhooshVoice *v = &ae->whooshes[0];
    for (int i = 0; i < MAX_WHOOSH_VOICES; i++) {
        if (!ae->whooshes[i].active) { v = &ae->whooshes[i]; break; }
    }
    v->active = true;
    v->is_bgm = is_bgm;
    v->f_start = f_start;
    v->f_end = f_end;
    v->lp1 = 0.0f;
    v->lp2 = 0.0f;
    v->time = 0.0f;
    v->dur = dur;
    v->gain = gain;
    calc_pan(pan, &v->pan_l, &v->pan_r);
}

static void schedule_note_locked(AudioEngine *ae, bool is_bgm, SchedKind kind,
                                 float delay_sec, float p1, float p2, float p3, float p4, float pan) {
    if (delay_sec <= 0.001f) {
        if (kind == SCHED_PLUCK) trigger_pluck_locked(ae, is_bgm, p1, p2, p3, (int)p4, pan);
        else if (kind == SCHED_XIAO) trigger_xiao_locked(ae, is_bgm, p1, p2, p3, pan);
        else if (kind == SCHED_DRUM) trigger_drum_locked(ae, is_bgm, p1, p2, p3, p4, pan);
        else if (kind == SCHED_BELL) trigger_bell_locked(ae, is_bgm, p1, p2, p3, pan);
        else if (kind == SCHED_WOOD) trigger_wood_locked(ae, is_bgm, p1, p2, p3, p4, pan);
        else if (kind == SCHED_WHOOSH) trigger_whoosh_locked(ae, is_bgm, p1, p2, p3, p4, pan);
        return;
    }
    for (int i = 0; i < MAX_DELAY_NOTES; i++) {
        if (!ae->sched[i].active) {
            ae->sched[i].active = true;
            ae->sched[i].is_bgm = is_bgm;
            ae->sched[i].kind = kind;
            ae->sched[i].delay_samples = (int)(delay_sec * (float)AUDIO_SR);
            ae->sched[i].p1 = p1;
            ae->sched[i].p2 = p2;
            ae->sched[i].p3 = p3;
            ae->sched[i].p4 = p4;
            ae->sched[i].pan = pan;
            return;
        }
    }
}

/* ==========================================================================
 * 五聲音階古風背景樂即時編曲機（主畫面／對戰／將軍急奏／凱旋／挽歌）
 * ========================================================================== */
/* D 宮調大五聲音階：D3, E3, F#3, A3, B3, D4, E4, F#4, A4, B4, D5, E5, F#5 */
static const float PENT_MAJ[] = {
    146.83f, 164.81f, 185.00f, 220.00f, 246.94f,
    293.66f, 329.63f, 369.99f, 440.00f, 493.88f,
    587.33f, 659.25f, 739.99f
};
/* D 羽調古風征戰五聲：D3, F3, G3, A3, C4, D4, F4, G4, A4, C5, D5, F5 */
static const float PENT_YU[] = {
    146.83f, 174.61f, 196.00f, 220.00f, 261.63f,
    293.66f, 349.23f, 392.00f, 440.00f, 523.25f,
    587.33f, 698.46f
};

static void bgm_advance_step_locked(AudioEngine *ae) {
    if (!ae->cfg.bgm_enabled || ae->bgm_track == BGM_NONE) {
        ae->bgm_samples_until_next = AUDIO_SR / 4;
        return;
    }

    int s = ae->bgm_step++;
    if (ae->bgm_track == BGM_TITLE) {
        /* 悠遠古風主畫面：古箏流水琶音＋洞簫悠揚長音＋遠方青銅古鐘 */
        static const int gz_pat[16] = { 5, 8, 9, 10, 8, 7, 5, 3, 5, 7, 8, 10, 11, 10, 8, 7 };
        static const int xiao_pat[16] = { 10, -1, -1, -1, 8, -1, 7, -1, 5, -1, -1, -1, 8, -1, 9, -1 };
        int idx = s % 16;
        float pan = -0.35f + 0.70f * ((float)(idx % 5) / 4.0f);
        trigger_pluck_locked(ae, true, PENT_MAJ[gz_pat[idx]], 0.24f, 1.9f, 0, pan);
        if (idx % 4 == 0) {
            trigger_pluck_locked(ae, true, PENT_MAJ[idx == 8 ? 3 : 0], 0.26f, 2.8f, 2, -0.25f);
        }
        if (xiao_pat[idx] >= 0) {
            trigger_xiao_locked(ae, true, PENT_MAJ[xiao_pat[idx]], 0.14f, 1.45f, 0.18f);
        }
        if (idx == 0) {
            trigger_bell_locked(ae, true, PENT_MAJ[5], 0.11f, 3.2f, 0.0f);
        }
        ae->bgm_samples_until_next = (int)(0.46f * (float)AUDIO_SR);
    } else if (ae->bgm_track == BGM_BATTLE) {
        /* 沙場點兵古風征戰：琵琶掃弦＋古箏主調＋堂鼓戰陣節奏＋竹簫點綴 */
        static const int mel[16] = { 5, 7, 8, 10, 8, 7, 6, 5, 3, 5, 7, 8, 9, 8, 7, 5 };
        static const int bass[4] = { 0, 2, 3, 0 };
        int idx = s % 16;
        trigger_pluck_locked(ae, true, PENT_YU[mel[idx]], 0.22f, 1.25f, (idx % 2 == 0) ? 0 : 1,
                             (idx % 2 == 0) ? -0.30f : 0.30f);
        if (idx % 4 == 0) {
            trigger_drum_locked(ae, true, 150.0f, 56.0f, 0.28f, 0.36f, -0.1f);
            trigger_pluck_locked(ae, true, PENT_YU[bass[(idx / 4) % 4]], 0.24f, 1.8f, 2, 0.15f);
        } else if (idx % 4 == 2) {
            trigger_drum_locked(ae, true, 190.0f, 88.0f, 0.16f, 0.22f, 0.2f);
            trigger_wood_locked(ae, true, 780.0f, 1480.0f, 0.08f, 0.05f, 0.35f);
        }
        if (idx == 0 || idx == 8) {
            trigger_xiao_locked(ae, true, PENT_YU[idx == 0 ? 10 : 8], 0.13f, 1.15f, -0.15f);
        }
        ae->bgm_samples_until_next = (int)(0.34f * (float)AUDIO_SR);
    } else if (ae->bgm_track == BGM_TENSION) {
        /* 將軍十面埋伏：急促琵琶輪指＋雙連堂鼓＋高昂五聲警鐘 */
        static const int urg[16] = { 8, 10, 9, 8, 7, 8, 10, 11, 10, 9, 8, 7, 6, 7, 8, 10 };
        int idx = s % 16;
        trigger_pluck_locked(ae, true, PENT_YU[urg[idx]], 0.24f, 0.72f, 1, (idx % 2) ? 0.35f : -0.35f);
        if (idx % 2 == 0) {
            trigger_drum_locked(ae, true, 175.0f, 62.0f, 0.30f, 0.26f, 0.0f);
        }
        if (idx % 8 == 0) {
            trigger_bell_locked(ae, true, PENT_YU[5], 0.14f, 1.6f, 0.0f);
        }
        ae->bgm_samples_until_next = (int)(0.22f * (float)AUDIO_SR);
    } else if (ae->bgm_track == BGM_VICTORY) {
        /* 凱旋朝賀：璀璨古箏上行刮奏＋喜慶編鐘＋昂揚洞簫 */
        static const int vic[8] = { 5, 7, 8, 10, 11, 10, 8, 10 };
        int idx = s % 8;
        trigger_pluck_locked(ae, true, PENT_MAJ[vic[idx]], 0.26f, 2.0f, 0, -0.4f + 0.11f * idx);
        if (idx % 2 == 0) {
            trigger_bell_locked(ae, true, PENT_MAJ[vic[idx]], 0.13f, 2.2f, 0.2f);
        }
        if (idx == 0 || idx == 4) {
            trigger_xiao_locked(ae, true, PENT_MAJ[idx == 0 ? 10 : 12], 0.16f, 1.4f, 0.0f);
            trigger_drum_locked(ae, true, 140.0f, 54.0f, 0.26f, 0.4f, 0.0f);
        }
        ae->bgm_samples_until_next = (int)(0.38f * (float)AUDIO_SR);
    } else {
        /* 敗北蒼涼挽歌：低沉古琴獨奏＋悠長哀簫 */
        static const int def[8] = { 5, 3, 2, 0, 3, 2, 1, 0 };
        int idx = s % 8;
        trigger_pluck_locked(ae, true, PENT_YU[def[idx]], 0.24f, 2.6f, 2, -0.2f);
        if (idx == 0 || idx == 4) {
            trigger_xiao_locked(ae, true, PENT_YU[def[idx] + 5], 0.15f, 2.2f, 0.2f);
        }
        ae->bgm_samples_until_next = (int)(0.72f * (float)AUDIO_SR);
    }
}

/* ==========================================================================
 * 即時立體聲混音引擎（每幀輸出 AUDIO_BUF_FRAMES 立體聲取樣）
 * ========================================================================== */
static void render_mix_block(AudioEngine *ae, int16_t *out_stereo, int num_frames) {
    EnterCriticalSection(&ae->lock);

    const float dt = 1.0f / (float)AUDIO_SR;
    const float master = ae->cfg.master_vol;
    const float bgm_g = ae->cfg.bgm_enabled ? ae->cfg.bgm_vol : 0.0f;
    const float sfx_g = ae->cfg.sfx_enabled ? ae->cfg.sfx_vol : 0.0f;

    static const float bell_ratios[5] = { 1.0f, 2.02f, 2.76f, 3.98f, 5.24f };
    static const float bell_amps[5]   = { 0.48f, 0.26f, 0.14f, 0.08f, 0.04f };
    static const float bell_decays[5] = { 1.0f, 1.6f, 2.4f, 3.4f, 4.6f };

    for (int f = 0; f < num_frames; f++) {
        /* 1. BGM 編曲步進 */
        if (ae->bgm_samples_until_next <= 0) {
            bgm_advance_step_locked(ae);
        }
        ae->bgm_samples_until_next--;

        /* 2. 延遲排程音符檢查 */
        for (int i = 0; i < MAX_DELAY_NOTES; i++) {
            ScheduledNote *sn = &ae->sched[i];
            if (!sn->active) continue;
            if (--sn->delay_samples <= 0) {
                sn->active = false;
                if (sn->kind == SCHED_PLUCK) trigger_pluck_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, (int)sn->p4, sn->pan);
                else if (sn->kind == SCHED_XIAO) trigger_xiao_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, sn->pan);
                else if (sn->kind == SCHED_DRUM) trigger_drum_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, sn->p4, sn->pan);
                else if (sn->kind == SCHED_BELL) trigger_bell_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, sn->pan);
                else if (sn->kind == SCHED_WOOD) trigger_wood_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, sn->p4, sn->pan);
                else if (sn->kind == SCHED_WHOOSH) trigger_whoosh_locked(ae, sn->is_bgm, sn->p1, sn->p2, sn->p3, sn->p4, sn->pan);
            }
        }

        float mix_l = 0.0f, mix_r = 0.0f;

        /* 3. Karplus-Strong 古箏／琵琶／古琴 */
        for (int i = 0; i < MAX_PLUCK_VOICES; i++) {
            PluckVoice *v = &ae->plucks[i];
            if (!v->active) continue;
            int next_i = v->idx + 1;
            if (next_i >= v->len) next_i = 0;
            float s0 = v->buf[v->idx];
            float s1 = v->buf[next_i];
            float avg = (s0 * v->brightness + s1 * (1.0f - v->brightness));
            float filt = (avg * 0.72f + v->lp_prev * 0.28f) * v->damping;
            v->lp_prev = filt;
            v->buf[v->idx] = filt;
            v->idx = next_i;

            if (v->samples_left < 2200) {
                v->env = (float)v->samples_left / 2200.0f;
            }
            float g = v->gain * v->env * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += s0 * g * v->pan_l;
            mix_r += s0 * g * v->pan_r;
            if (--v->samples_left <= 0) v->active = false;
        }

        /* 4. 氣聲竹簫 */
        for (int i = 0; i < MAX_XIAO_VOICES; i++) {
            XiaoVoice *v = &ae->xiaos[i];
            if (!v->active) continue;
            v->time += dt;
            if (v->time >= v->dur) { v->active = false; continue; }
            float env = 1.0f;
            if (v->time < 0.20f) env = v->time / 0.20f;
            else if (v->time > v->dur - 0.35f) env = (v->dur - v->time) / 0.35f;
            if (env < 0.0f) env = 0.0f;

            v->vib_phase += AUDIO_TWO_PI * 4.8f * dt;
            float vib = 1.0f + 0.0085f * sinf(v->vib_phase) * (v->time > 0.25f ? 1.0f : (v->time / 0.25f));
            v->phase += AUDIO_TWO_PI * v->freq * vib * dt;
            if (v->phase > AUDIO_TWO_PI) v->phase -= AUDIO_TWO_PI;

            float tone = sinf(v->phase) * 0.76f + sinf(v->phase * 2.0f) * 0.18f + sinf(v->phase * 3.0f) * 0.06f;
            float air = fast_randf(ae);
            v->breath_lp = v->breath_lp + 0.14f * (air - v->breath_lp);
            float sample = (tone + v->breath_lp * 0.14f) * env;
            float g = v->gain * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += sample * g * v->pan_l;
            mix_r += sample * g * v->pan_r;
        }

        /* 5. 堂鼓戰鼓 */
        for (int i = 0; i < MAX_DRUM_VOICES; i++) {
            DrumVoice *v = &ae->drums[i];
            if (!v->active) continue;
            v->time += dt;
            if (v->time >= v->dur) { v->active = false; continue; }
            float pitch_env = expf(-v->time * 28.0f);
            float freq = v->f_end + (v->f_start - v->f_end) * pitch_env;
            v->phase += AUDIO_TWO_PI * freq * dt;
            float amp = expf(-v->time * (5.2f / (v->dur > 0.1f ? v->dur : 0.1f)));
            float slap_env = expf(-v->time * 95.0f);
            float n = fast_randf(ae);
            v->slap_lp = v->slap_lp + 0.28f * (n - v->slap_lp);
            float sample = sinf(v->phase) * amp + v->slap_lp * slap_env * 0.45f;
            float g = v->gain * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += sample * g * v->pan_l;
            mix_r += sample * g * v->pan_r;
        }

        /* 6. 青銅編鐘 */
        for (int i = 0; i < MAX_BELL_VOICES; i++) {
            BellVoice *v = &ae->bells[i];
            if (!v->active) continue;
            v->time += dt;
            if (v->time >= v->dur) { v->active = false; continue; }
            float att = (v->time < 0.008f) ? (v->time / 0.008f) : 1.0f;
            float s = 0.0f;
            for (int k = 0; k < 5; k++) {
                v->phases[k] += AUDIO_TWO_PI * (v->base_freq * bell_ratios[k]) * dt;
                if (v->phases[k] > AUDIO_TWO_PI) v->phases[k] -= AUDIO_TWO_PI;
                float dec = expf(-v->time * (2.6f * bell_decays[k] / (v->dur > 0.2f ? v->dur : 0.2f)));
                s += sinf(v->phases[k]) * bell_amps[k] * dec;
            }
            float g = v->gain * att * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += s * g * v->pan_l;
            mix_r += s * g * v->pan_r;
        }

        /* 7. 檀木落子／梆子 */
        for (int i = 0; i < MAX_WOOD_VOICES; i++) {
            WoodVoice *v = &ae->woods[i];
            if (!v->active) continue;
            v->time += dt;
            if (v->time >= v->dur) { v->active = false; continue; }
            v->p1 += AUDIO_TWO_PI * v->f1 * dt;
            v->p2 += AUDIO_TWO_PI * v->f2 * dt;
            float env = expf(-v->time * (6.0f / (v->dur > 0.02f ? v->dur : 0.02f)));
            float click = (v->time < 0.003f) ? (fast_randf(ae) * 0.45f) : 0.0f;
            float sample = (sinf(v->p1) * 0.65f + sinf(v->p2) * 0.35f) * env + click;
            float g = v->gain * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += sample * g * v->pan_l;
            mix_r += sample * g * v->pan_r;
        }

        /* 8. 過濾氣流／劍氣／海嘯／星辰波動 */
        for (int i = 0; i < MAX_WHOOSH_VOICES; i++) {
            WhooshVoice *v = &ae->whooshes[i];
            if (!v->active) continue;
            v->time += dt;
            if (v->time >= v->dur) { v->active = false; continue; }
            float t = v->time / v->dur;
            float env = sinf(AUDIO_PI * t);
            float fc = v->f_start + (v->f_end - v->f_start) * t;
            float c = fc / (fc + 1600.0f);
            if (c < 0.02f) c = 0.02f;
            if (c > 0.85f) c = 0.85f;
            float n = fast_randf(ae);
            v->lp1 += c * (n - v->lp1);
            v->lp2 += c * (v->lp1 - v->lp2);
            float sample = v->lp2 * env;
            float g = v->gain * (v->is_bgm ? bgm_g : sfx_g);
            mix_l += sample * g * v->pan_l;
            mix_r += sample * g * v->pan_r;
        }

        /* 9. 四抽頭古殿空間殘響 */
        int ri = ae->rev_idx;
        float tap_l = ae->rev_l[(ri - 1237) & (REV_LEN - 1)] * 0.42f
                    + ae->rev_r[(ri - 2089) & (REV_LEN - 1)] * 0.32f
                    + ae->rev_l[(ri - 3217) & (REV_LEN - 1)] * 0.20f;
        float tap_r = ae->rev_r[(ri - 1423) & (REV_LEN - 1)] * 0.42f
                    + ae->rev_l[(ri - 2411) & (REV_LEN - 1)] * 0.32f
                    + ae->rev_r[(ri - 3557) & (REV_LEN - 1)] * 0.20f;
        ae->rev_lp_l += 0.30f * (tap_l - ae->rev_lp_l);
        ae->rev_lp_r += 0.30f * (tap_r - ae->rev_lp_r);
        ae->rev_l[ri] = mix_l + ae->rev_lp_l * 0.36f;
        ae->rev_r[ri] = mix_r + ae->rev_lp_r * 0.36f;
        ae->rev_idx = (ri + 1) & (REV_LEN - 1);

        float out_l = (mix_l + ae->rev_lp_l * 0.22f) * master;
        float out_r = (mix_r + ae->rev_lp_r * 0.22f) * master;

        /* 柔和類比軟限幅器（防止多重音爆音） */
        out_l = tanhf(out_l * 1.15f);
        out_r = tanhf(out_r * 1.15f);

        out_stereo[f * 2 + 0] = (int16_t)(out_l * 31000.0f);
        out_stereo[f * 2 + 1] = (int16_t)(out_r * 31000.0f);
    }

    LeaveCriticalSection(&ae->lock);
}

static DWORD WINAPI audio_thread_proc(LPVOID param) {
    AudioEngine *ae = (AudioEngine *)param;
    while (ae->running) {
        bool queued_any = false;
        for (int i = 0; i < AUDIO_NUM_BUFS; i++) {
            if (ae->headers[i].dwFlags & WHDR_DONE) {
                render_mix_block(ae, ae->pcm_bufs[i], AUDIO_BUF_FRAMES);
                ae->headers[i].dwFlags &= ~WHDR_DONE;
                waveOutWrite(ae->hwo, &ae->headers[i], sizeof(WAVEHDR));
                queued_any = true;
            }
        }
        if (!queued_any) {
            WaitForSingleObject(ae->event_handle, 25);
        }
    }
    return 0;
}

/* ==========================================================================
 * 生命週期與設定 API
 * ========================================================================== */
AudioEngine *audio_create(void) {
    AudioEngine *ae = (AudioEngine *)calloc(1, sizeof(AudioEngine));
    if (!ae) return NULL;

    ae->cfg.master_vol = 0.78f;
    ae->cfg.bgm_vol = 0.62f;
    ae->cfg.sfx_vol = 0.88f;
    ae->cfg.bgm_enabled = true;
    ae->cfg.sfx_enabled = true;
    ae->cfg.dynamic_tension = true;
    ae->bgm_track = BGM_NONE;
    ae->rng = 0x5A17C3E9u;
    InitializeCriticalSection(&ae->lock);

    ae->event_handle = CreateEventW(NULL, FALSE, FALSE, NULL);
    WAVEFORMATEX wf;
    memset(&wf, 0, sizeof(wf));
    wf.wFormatTag = WAVE_FORMAT_PCM;
    wf.nChannels = 2;
    wf.nSamplesPerSec = AUDIO_SR;
    wf.wBitsPerSample = 16;
    wf.nBlockAlign = 4;
    wf.nAvgBytesPerSec = AUDIO_SR * 4;

    if (waveOutOpen(&ae->hwo, WAVE_MAPPER, &wf, (DWORD_PTR)ae->event_handle, 0, CALLBACK_EVENT) == MMSYSERR_NOERROR) {
        ae->device_ok = true;
        ae->running = true;
        for (int i = 0; i < AUDIO_NUM_BUFS; i++) {
            memset(&ae->headers[i], 0, sizeof(WAVEHDR));
            ae->headers[i].lpData = (LPSTR)ae->pcm_bufs[i];
            ae->headers[i].dwBufferLength = (DWORD)(AUDIO_BUF_FRAMES * 2 * sizeof(int16_t));
            waveOutPrepareHeader(ae->hwo, &ae->headers[i], sizeof(WAVEHDR));
            render_mix_block(ae, ae->pcm_bufs[i], AUDIO_BUF_FRAMES);
            waveOutWrite(ae->hwo, &ae->headers[i], sizeof(WAVEHDR));
        }
        ae->thread_handle = CreateThread(NULL, 0, audio_thread_proc, ae, 0, NULL);
    } else {
        ae->device_ok = false;
    }
    return ae;
}

void audio_destroy(AudioEngine *ae) {
    if (!ae) return;
    if (ae->device_ok) {
        ae->running = false;
        if (ae->event_handle) SetEvent(ae->event_handle);
        if (ae->thread_handle) {
            WaitForSingleObject(ae->thread_handle, 1200);
            CloseHandle(ae->thread_handle);
        }
        waveOutReset(ae->hwo);
        for (int i = 0; i < AUDIO_NUM_BUFS; i++) {
            waveOutUnprepareHeader(ae->hwo, &ae->headers[i], sizeof(WAVEHDR));
        }
        waveOutClose(ae->hwo);
    }
    if (ae->event_handle) CloseHandle(ae->event_handle);
    DeleteCriticalSection(&ae->lock);
    free(ae);
}

void audio_set_settings(AudioEngine *ae, const AudioSettings *cfg) {
    if (!ae || !cfg) return;
    EnterCriticalSection(&ae->lock);
    ae->cfg = *cfg;
    LeaveCriticalSection(&ae->lock);
}

AudioSettings audio_get_settings(const AudioEngine *ae) {
    AudioSettings out = { 0.78f, 0.62f, 0.88f, true, true, true };
    if (!ae) return out;
    out = ae->cfg;
    return out;
}

void audio_set_bgm(AudioEngine *ae, BgmTrack track) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    if (ae->bgm_track != track) {
        ae->bgm_track = track;
        ae->bgm_step = 0;
        ae->bgm_samples_until_next = AUDIO_SR / 20;
    }
    LeaveCriticalSection(&ae->lock);
}

BgmTrack audio_get_bgm(const AudioEngine *ae) {
    return ae ? ae->bgm_track : BGM_NONE;
}

/* ==========================================================================
 * 戰場古風原聲 SFX API
 * ========================================================================== */
void audio_play_click(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_wood_locked(ae, false, 840.0f, 1620.0f, 0.28f, 0.045f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_select(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_pluck_locked(ae, false, 587.33f, 0.34f, 0.65f, 0, -0.1f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.055f, 739.99f, 0.26f, 0.65f, 0.0f, 0.15f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_piece_move(AudioEngine *ae, PieceType type) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    if (type == PIECE_K || type == PIECE_R) {
        trigger_drum_locked(ae, false, 165.0f, 58.0f, 0.45f, 0.32f, 0.0f);
        trigger_wood_locked(ae, false, 520.0f, 1080.0f, 0.38f, 0.09f, 0.0f);
    } else if (type == PIECE_N) {
        trigger_wood_locked(ae, false, 720.0f, 1340.0f, 0.34f, 0.06f, -0.2f);
        schedule_note_locked(ae, false, SCHED_WOOD, 0.07f, 840.0f, 1520.0f, 0.30f, 0.06f, 0.2f);
    } else if (type == PIECE_C) {
        trigger_whoosh_locked(ae, false, 180.0f, 1100.0f, 0.36f, 0.28f, 0.0f);
        trigger_wood_locked(ae, false, 640.0f, 1280.0f, 0.32f, 0.07f, 0.0f);
    } else {
        trigger_wood_locked(ae, false, 660.0f, 1390.0f, 0.36f, 0.075f, 0.0f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_cannon(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_drum_locked(ae, false, 240.0f, 44.0f, 0.58f, 0.45f, 0.0f);
    trigger_whoosh_locked(ae, false, 1400.0f, 180.0f, 0.48f, 0.42f, 0.0f);
    schedule_note_locked(ae, false, SCHED_BELL, 0.06f, 220.0f, 0.24f, 1.1f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_kill_cutin(AudioEngine *ae, MapId map_id) {
    if (!ae) return;
    static const float map_root[MAP_COUNT] = { 293.66f, 440.00f, 369.99f, 329.63f, 261.63f, 392.00f };
    float r = (map_id >= 0 && map_id < MAP_COUNT) ? map_root[map_id] : 293.66f;
    EnterCriticalSection(&ae->lock);
    trigger_drum_locked(ae, false, 180.0f, 48.0f, 0.62f, 0.55f, 0.0f);
    trigger_bell_locked(ae, false, r, 0.32f, 2.2f, 0.0f);
    /* 古箏激昂五聲上行刮奏 */
    static const float mult[5] = { 1.0f, 1.125f, 1.25f, 1.5f, 2.0f };
    for (int i = 0; i < 5; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.045f, r * mult[i], 0.30f, 1.2f, 0.0f, -0.4f + i * 0.2f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_finisher_cut(AudioEngine *ae, PieceType attacker_type, int cut_index) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    if (cut_index == 1) {
        trigger_drum_locked(ae, false, 190.0f, 52.0f, 0.55f, 0.40f, 0.0f);
        trigger_whoosh_locked(ae, false, 260.0f, 1600.0f, 0.38f, 0.32f, -0.2f);
        if (attacker_type == PIECE_K) trigger_bell_locked(ae, false, 293.66f, 0.34f, 1.8f, 0.0f);
        else if (attacker_type == PIECE_A) trigger_pluck_locked(ae, false, 880.0f, 0.38f, 0.7f, 1, 0.3f);
    } else if (cut_index == 2) {
        trigger_whoosh_locked(ae, false, 1800.0f, 300.0f, 0.45f, 0.30f, 0.25f);
        trigger_pluck_locked(ae, false, 659.25f, 0.36f, 0.8f, 1, -0.25f);
        schedule_note_locked(ae, false, SCHED_PLUCK, 0.07f, 880.0f, 0.36f, 0.8f, 1.0f, 0.25f);
    } else {
        /* 第三鏡處決命中！重鼓＋青銅鐘＋破空裂響 */
        trigger_drum_locked(ae, false, 260.0f, 38.0f, 0.75f, 0.65f, 0.0f);
        trigger_bell_locked(ae, false, 185.00f, 0.38f, 2.5f, 0.0f);
        trigger_whoosh_locked(ae, false, 2200.0f, 140.0f, 0.55f, 0.45f, 0.0f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_shatter(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_drum_locked(ae, false, 210.0f, 42.0f, 0.65f, 0.50f, 0.0f);
    trigger_whoosh_locked(ae, false, 2400.0f, 260.0f, 0.52f, 0.42f, 0.0f);
    schedule_note_locked(ae, false, SCHED_WOOD, 0.03f, 1180.0f, 2240.0f, 0.32f, 0.06f, -0.35f);
    schedule_note_locked(ae, false, SCHED_WOOD, 0.08f, 940.0f, 1860.0f, 0.28f, 0.06f, 0.35f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_map_switch(AudioEngine *ae, MapId map_id) {
    if (!ae) return;
    static const float tones[MAP_COUNT] = { 293.66f, 587.33f, 440.00f, 369.99f, 329.63f, 493.88f };
    float f = (map_id >= 0 && map_id < MAP_COUNT) ? tones[map_id] : 293.66f;
    EnterCriticalSection(&ae->lock);
    trigger_bell_locked(ae, false, f * 0.5f, 0.26f, 1.9f, 0.0f);
    for (int i = 0; i < 4; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.055f, PENT_MAJ[5 + i * 2], 0.28f, 1.4f, 0.0f, -0.45f + i * 0.3f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_check_gong(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_bell_locked(ae, false, 196.00f, 0.48f, 2.8f, 0.0f);
    trigger_drum_locked(ae, false, 170.0f, 52.0f, 0.55f, 0.50f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_undo(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_pluck_locked(ae, false, 587.33f, 0.30f, 0.7f, 0, 0.2f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.08f, 440.0f, 0.30f, 0.8f, 0.0f, -0.2f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_hint(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_xiao_locked(ae, false, 587.33f, 0.24f, 0.65f, 0.0f);
    trigger_pluck_locked(ae, false, 739.99f, 0.28f, 1.0f, 0, 0.1f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_relic(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    for (int i = 0; i < 4; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.06f, PENT_MAJ[7 + i], 0.32f, 1.3f, 0.0f, -0.3f + i * 0.2f);
    }
    schedule_note_locked(ae, false, SCHED_BELL, 0.16f, 587.33f, 0.24f, 1.8f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_shield_cast(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_bell_locked(ae, false, 440.00f, 0.30f, 1.7f, 0.0f);
    trigger_pluck_locked(ae, false, 659.25f, 0.30f, 1.2f, 0, -0.25f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.07f, 880.00f, 0.28f, 1.2f, 0.0f, 0.25f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_shield_break(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_bell_locked(ae, false, 329.63f, 0.38f, 1.4f, 0.0f);
    trigger_whoosh_locked(ae, false, 2100.0f, 420.0f, 0.45f, 0.32f, 0.0f);
    trigger_drum_locked(ae, false, 195.0f, 68.0f, 0.45f, 0.30f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_skill(AudioEngine *ae, SkillId skill) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    if (skill == SKILL_MAGMA_METEOR || skill == SKILL_OCEAN_TSUNAMI || skill == SKILL_COSMOS_SINGULARITY) {
        trigger_drum_locked(ae, false, 240.0f, 36.0f, 0.72f, 0.70f, 0.0f);
        trigger_whoosh_locked(ae, false, 1800.0f, 120.0f, 0.56f, 0.75f, 0.0f);
        trigger_bell_locked(ae, false, 220.0f, 0.36f, 2.5f, 0.0f);
    } else if (skill == SKILL_ICE_FREEZE || skill == SKILL_GRAVITY_BIND) {
        trigger_bell_locked(ae, false, 587.33f, 0.30f, 2.0f, -0.2f);
        schedule_note_locked(ae, false, SCHED_BELL, 0.08f, 739.99f, 0.26f, 1.8f, 0.0f, 0.2f);
        trigger_whoosh_locked(ae, false, 2400.0f, 800.0f, 0.32f, 0.45f, 0.0f);
    } else if (skill == SKILL_REROLL) {
        for (int i = 0; i < 4; i++) {
            schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.04f, PENT_MAJ[6 + i], 0.28f, 0.8f, 1.0f, -0.3f + i * 0.2f);
        }
    } else {
        trigger_drum_locked(ae, false, 185.0f, 60.0f, 0.48f, 0.38f, 0.0f);
        for (int i = 0; i < 4; i++) {
            schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.05f, PENT_YU[5 + i * 2], 0.32f, 1.1f, 0.0f, -0.35f + i * 0.22f);
        }
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_portal_warp(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_whoosh_locked(ae, false, 220.0f, 2200.0f, 0.44f, 0.40f, -0.3f);
    schedule_note_locked(ae, false, SCHED_BELL, 0.09f, 659.25f, 0.28f, 1.6f, 0.0f, 0.3f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.04f, 880.00f, 0.30f, 1.1f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_card_draft(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    for (int i = 0; i < 6; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.055f, PENT_MAJ[5 + i], 0.30f, 1.6f, 0.0f, -0.5f + i * 0.2f);
    }
    schedule_note_locked(ae, false, SCHED_BELL, 0.24f, 440.00f, 0.28f, 2.2f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_hero_levelup(AudioEngine *ae, int new_level) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    float base = (new_level >= 3) ? 440.0f : 369.99f;
    trigger_bell_locked(ae, false, base, 0.34f, 2.2f, 0.0f);
    for (int i = 0; i < 5; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.05f, PENT_MAJ[6 + i], 0.34f, 1.5f, 0.0f, -0.4f + i * 0.2f);
    }
    if (new_level >= 3) {
        schedule_note_locked(ae, false, SCHED_DRUM, 0.12f, 165.0f, 48.0f, 0.55f, 0.45f, 0.0f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_streak(AudioEngine *ae, int count) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    int n = (count > 5) ? 5 : count;
    for (int i = 0; i < n; i++) {
        schedule_note_locked(ae, false, SCHED_DRUM, i * 0.09f, 175.0f + i * 15.0f, 55.0f, 0.46f, 0.28f, (i % 2) ? 0.25f : -0.25f);
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.09f, PENT_MAJ[7 + i], 0.32f, 1.0f, 1.0f, 0.0f);
    }
    LeaveCriticalSection(&ae->lock);
}

void audio_play_victory(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_drum_locked(ae, false, 150.0f, 48.0f, 0.60f, 0.55f, 0.0f);
    for (int i = 0; i < 7; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.07f, PENT_MAJ[5 + i], 0.36f, 2.2f, 0.0f, -0.6f + i * 0.2f);
    }
    schedule_note_locked(ae, false, SCHED_BELL, 0.28f, 587.33f, 0.34f, 3.0f, 0.0f, 0.0f);
    schedule_note_locked(ae, false, SCHED_XIAO, 0.42f, 587.33f, 0.26f, 1.8f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_defeat(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    trigger_bell_locked(ae, false, 146.83f, 0.36f, 3.0f, 0.0f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.12f, 293.66f, 0.32f, 2.2f, 2.0f, -0.2f);
    schedule_note_locked(ae, false, SCHED_PLUCK, 0.45f, 220.00f, 0.32f, 2.5f, 2.0f, 0.2f);
    schedule_note_locked(ae, false, SCHED_XIAO, 0.65f, 293.66f, 0.22f, 2.0f, 0.0f, 0.0f);
    LeaveCriticalSection(&ae->lock);
}

void audio_play_test(AudioEngine *ae) {
    if (!ae) return;
    EnterCriticalSection(&ae->lock);
    for (int i = 0; i < 6; i++) {
        schedule_note_locked(ae, false, SCHED_PLUCK, i * 0.08f, PENT_MAJ[5 + i], 0.36f, 1.8f, 0.0f, -0.5f + i * 0.2f);
    }
    schedule_note_locked(ae, false, SCHED_BELL, 0.42f, 440.00f, 0.30f, 2.2f, 0.0f, 0.0f);
    schedule_note_locked(ae, false, SCHED_XIAO, 0.55f, 587.33f, 0.24f, 1.3f, 0.0f, 0.1f);
    LeaveCriticalSection(&ae->lock);
}
