/* ==========================================================================
 * 遊戲邏輯分支：純 C 語言 9×10 中國象棋＋元素奧義引擎介面 (game_logic.h)
 * ========================================================================== */
#ifndef CHRONO_GAME_LOGIC_H
#define CHRONO_GAME_LOGIC_H

#include "game_types.h"

/* 靜態設定查詢 */
const MapInfo *logic_get_map_info(MapId map_id);
const SkillInfo *logic_get_skill_info(SkillId skill_id);
const BlessingInfo *logic_get_blessing_info(BlessingId id);
const RelicInfo *logic_get_relic_info(RelicType type);
const PieceTypeInfo *logic_get_piece_type_info(PieceType type);
const char *logic_get_piece_char(PieceType type, Faction faction);
SkillId logic_get_map_ultimate(MapId map_id);

/* 引擎生命週期與模式切換 */
void logic_init(GameEngine *eng, BoardMode mode, MapId map_id, Faction player_faction, VsMode vs_mode, bool arcade);
void logic_reset(GameEngine *eng, BoardMode mode, MapId map_id, Faction player_faction, VsMode vs_mode, bool arcade);
void logic_set_map_theme(GameEngine *eng, MapId map_id);
void logic_set_arcade_rules(GameEngine *eng, bool enabled);

/* 棋盤與狀態查詢 */
bool logic_in_bounds(int x, int y);
bool logic_in_palace(int x, int y, Faction faction);
bool logic_is_home_side(int y, Faction faction);
Faction logic_opponent(Faction f);
int logic_get_piece_at(const GameEngine *eng, int x, int y);
int logic_get_king_id(const GameEngine *eng, Faction f);
int logic_get_relic_at(const GameEngine *eng, int x, int y);
int logic_get_portal_at(const GameEngine *eng, int x, int y);
bool logic_has_blessing(const GameEngine *eng, Faction f, BlessingId id);
int logic_get_skill_cost(const GameEngine *eng, Faction f, SkillId skill_id);
bool logic_are_kings_facing(const GameEngine *eng);
bool logic_is_king_in_check(const GameEngine *eng, Faction f);

/* 合法棋步產生與執行 */
int logic_get_legal_moves_for_piece(GameEngine *eng, int piece_id, Move *out_moves, int max_out);
int logic_get_all_legal_moves(GameEngine *eng, Faction f, Move *out_moves, int max_out);
bool logic_commit_move(GameEngine *eng, const Move *move, CommittedMove *out_committed);
int logic_undo_moves(GameEngine *eng, int steps);
void logic_resign(GameEngine *eng, Faction f);
void logic_format_notation(const GameEngine *eng, const Move *m, bool shield_blocked, char *buf, int buf_size);

/* 14 招動態輪換奧義技能 & [R] 換招 */
SkillId logic_get_slot_skill(const GameEngine *eng, Faction f, int slot); /* slot: 0=Q, 1=W */
bool logic_can_free_reroll(const GameEngine *eng, Faction f);
SkillCastResult logic_reroll_loadout(GameEngine *eng, Faction f);
SkillCastResult logic_cast_slot_skill(GameEngine *eng, Faction f, int slot, int target_id, int tx, int ty);
SkillCastResult logic_cast_map_ultimate(GameEngine *eng, Faction f, int target_id, int piece_b_id, int tx, int ty);

/* Roguelite 三選一元素天賦卡牌 */
bool logic_should_offer_draft(const GameEngine *eng, Faction f);
int logic_generate_draft(const GameEngine *eng, Faction f, BlessingId out_cards[3]);
bool logic_apply_blessing(GameEngine *eng, Faction f, BlessingId card_id, bool mark_turn);

/* 結算報告產生 */
SettlementReport logic_get_settlement_report(const GameEngine *eng, Faction perspective);

/* 供 AI 使用之高速模擬移動 / 還原 */
typedef struct {
    int piece_id;
    int from_x, from_y;
    int captured_id;
    bool broke_shield_only;
} SimRecord;

SimRecord logic_make_sim_move(GameEngine *eng, const Move *m);
void logic_undo_sim_move(GameEngine *eng, const SimRecord *rec);

#endif /* CHRONO_GAME_LOGIC_H */
