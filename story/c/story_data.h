/* ==========================================================================
 * 遊戲劇本分支：純 C 六大神域戰役劇本、角色稱號、七兵種處決與多重結局模組 (story_data.h)
 * ========================================================================== */
#ifndef CHRONO_STORY_DATA_H
#define CHRONO_STORY_DATA_H

#include "../../logic/c/game_types.h"

typedef struct {
    const char *headline;
    const char *cut1_label;
    const char *cut2_label;
    const char *cut3_label;
    const char *quote;
    float rgb[3];
} FinisherInfo;

typedef struct {
    int chapter_index;
    MapId map_id;
    AiDifficulty difficulty;
    const char *title;
    const char *rival_name;
    const char *intro;
    const char *victory_quote;
    const char *defeat_quote;
} CampaignChapter;

typedef struct {
    int ending_key;
    const char *title;
    const char *subtitle;
    const char *body;
    const char *quote;
} EndingScript;

const char *story_get_piece_title(PieceType type, Faction faction, MapId map_id);
const char *story_get_battle_cry(PieceType type, Faction faction, bool is_leap);
FinisherInfo story_get_finisher_info(MapId map_id, PieceType attacker_type, bool is_final);
const CampaignChapter *story_get_campaign_chapter(int idx);
const EndingScript *story_get_ending(int ending_key);
void story_get_streak_text(int streak, char *out_title, int tsz, char *out_sub, int ssz);
void story_format_skill_narration(SkillId skill, Faction f, MapId map_id,
                                  char *out_speaker, int ssz, char *out_text, int tsz);

#endif /* CHRONO_STORY_DATA_H */
