/* ==========================================================================
 * 遊戲邏輯分支：純 C 語言 Alpha-Beta 搜尋與智慧放招 AI (ai_engine.h)
 * ========================================================================== */
#ifndef CHRONO_AI_ENGINE_H
#define CHRONO_AI_ENGINE_H

#include "game_logic.h"

typedef struct {
    bool should_cast;
    bool is_map_ult;
    int slot; /* 0=Q, 1=W */
    int target_id;
    int tx, ty;
} AiSkillDecision;

bool ai_choose_best_move(GameEngine *eng, Faction faction, AiDifficulty diff, Move *out_move);
bool ai_get_hint(GameEngine *eng, Move *out_move);
AiSkillDecision ai_choose_skill(const GameEngine *eng, Faction faction);

#endif /* CHRONO_AI_ENGINE_H */
