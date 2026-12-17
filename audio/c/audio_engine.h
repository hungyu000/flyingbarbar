/* ==========================================================================
 * 遊戲音效分支：純 C 即時古風原聲物理合成引擎 (audio_engine.h)
 * 零外部函式庫：僅使用 Windows WinMM (waveOutOpen) + 44.1kHz 立體聲即時混音
 * 物理樂器：Karplus-Strong 古箏／琵琶／古琴、氣聲竹簫、堂鼓戰鼓、青銅編鐘、檀木落子
 * ========================================================================== */
#ifndef CHRONO_AUDIO_ENGINE_H
#define CHRONO_AUDIO_ENGINE_H

#include <stdbool.h>
#include "../../logic/c/game_types.h"

typedef enum {
    BGM_NONE = 0,
    BGM_TITLE = 1,
    BGM_BATTLE = 2,
    BGM_TENSION = 3,
    BGM_VICTORY = 4,
    BGM_DEFEAT = 5
} BgmTrack;

typedef struct {
    float master_vol;     /* 0.0 .. 1.0 */
    float bgm_vol;        /* 0.0 .. 1.0 */
    float sfx_vol;        /* 0.0 .. 1.0 */
    bool bgm_enabled;
    bool sfx_enabled;
    bool dynamic_tension;
} AudioSettings;

typedef struct AudioEngine AudioEngine;

AudioEngine *audio_create(void);
void audio_destroy(AudioEngine *ae);

void audio_set_settings(AudioEngine *ae, const AudioSettings *cfg);
AudioSettings audio_get_settings(const AudioEngine *ae);
void audio_set_bgm(AudioEngine *ae, BgmTrack track);
BgmTrack audio_get_bgm(const AudioEngine *ae);

/* ---- 全場景古風原聲戰場音效 API ---- */
void audio_play_click(AudioEngine *ae);
void audio_play_select(AudioEngine *ae);
void audio_play_piece_move(AudioEngine *ae, PieceType type);
void audio_play_cannon(AudioEngine *ae);
void audio_play_kill_cutin(AudioEngine *ae, MapId map_id);
void audio_play_finisher_cut(AudioEngine *ae, PieceType attacker_type, int cut_index);
void audio_play_shatter(AudioEngine *ae);
void audio_play_map_switch(AudioEngine *ae, MapId map_id);
void audio_play_check_gong(AudioEngine *ae);
void audio_play_undo(AudioEngine *ae);
void audio_play_hint(AudioEngine *ae);
void audio_play_relic(AudioEngine *ae);
void audio_play_shield_cast(AudioEngine *ae);
void audio_play_shield_break(AudioEngine *ae);
void audio_play_skill(AudioEngine *ae, SkillId skill);
void audio_play_portal_warp(AudioEngine *ae);
void audio_play_card_draft(AudioEngine *ae);
void audio_play_hero_levelup(AudioEngine *ae, int new_level);
void audio_play_streak(AudioEngine *ae, int count);
void audio_play_victory(AudioEngine *ae);
void audio_play_defeat(AudioEngine *ae);
void audio_play_test(AudioEngine *ae);

#endif /* CHRONO_AUDIO_ENGINE_H */
