/* ==========================================================================
 * 遊戲邏輯分支：純 C 語言三段難度 Alpha-Beta AI（含神符搶點與智慧放招）
 * ========================================================================== */
#include "ai_engine.h"
#include <stdlib.h>

static int eval_board(const GameEngine *eng, Faction perspective) {
    int score = 0;
    for (int i = 0; i < eng->piece_count; i++) {
        const Piece *p = &eng->pieces[i];
        if (!p->alive) continue;
        int val = logic_get_piece_type_info(p->type)->value;
        /* 中路與推進位置加分 */
        int adv = (p->faction == FACTION_RED) ? (9 - p->y) : p->y;
        int center_bonus = 4 - abs(p->x - 4);
        if (p->type == PIECE_P) val += (adv >= 5 ? 75 + center_bonus * 12 : adv * 8);
        else if (p->type == PIECE_N || p->type == PIECE_R || p->type == PIECE_C) val += center_bonus * 14 + adv * 6;
        if (eng->enable_arcade_rules) {
            if (p->shielded) val += 140;
            if (p->awakened) val += 110;
            if (p->frozen_turns > 0) val -= 160;
        }
        score += (p->faction == perspective) ? val : -val;
    }
    return score;
}

static int move_heuristic(const GameEngine *eng, const Move *m) {
    int s = 0;
    if (m->captured_id >= 0) {
        s += logic_get_piece_type_info(m->captured_type)->value * 10 - logic_get_piece_type_info(m->piece_type)->value;
    }
    if (m->is_cannon_leap) s += 160;
    if (m->relic_index >= 0) s += 260;
    if (eng->enable_arcade_rules && logic_get_portal_at(eng, m->to_x, m->to_y) >= 0) s += 120;
    return s;
}

static void sort_moves(const GameEngine *eng, Move *moves, int n) {
    for (int i = 1; i < n; i++) {
        Move key = moves[i];
        int kv = move_heuristic(eng, &key);
        int j = i - 1;
        while (j >= 0 && move_heuristic(eng, &moves[j]) < kv) {
            moves[j + 1] = moves[j];
            j--;
        }
        moves[j + 1] = key;
    }
}

static int alphabeta(GameEngine *eng, int depth, int alpha, int beta, Faction turn, Faction root_faction) {
    if (depth <= 0) return eval_board(eng, root_faction);
    Move moves[MAX_LEGAL_MOVES];
    int n = logic_get_all_legal_moves(eng, turn, moves, MAX_LEGAL_MOVES);
    if (n == 0) {
        bool in_chk = logic_is_king_in_check(eng, turn);
        int mate_score = in_chk ? -90000 - depth * 100 : -40000;
        return (turn == root_faction) ? mate_score : -mate_score;
    }
    sort_moves(eng, moves, n);
    int limit = (n > 28) ? 28 : n;
    Faction next = logic_opponent(turn);

    if (turn == root_faction) {
        int best = -1000000;
        for (int i = 0; i < limit; i++) {
            SimRecord rec = logic_make_sim_move(eng, &moves[i]);
            int val = alphabeta(eng, depth - 1, alpha, beta, next, root_faction);
            logic_undo_sim_move(eng, &rec);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (beta <= alpha) break;
        }
        return best;
    } else {
        int best = 1000000;
        for (int i = 0; i < limit; i++) {
            SimRecord rec = logic_make_sim_move(eng, &moves[i]);
            int val = alphabeta(eng, depth - 1, alpha, beta, next, root_faction);
            logic_undo_sim_move(eng, &rec);
            if (val < best) best = val;
            if (best < beta) beta = best;
            if (beta <= alpha) break;
        }
        return best;
    }
}

bool ai_choose_best_move(GameEngine *eng, Faction faction, AiDifficulty diff, Move *out_move) {
    Move moves[MAX_LEGAL_MOVES];
    int n = logic_get_all_legal_moves(eng, faction, moves, MAX_LEGAL_MOVES);
    if (n == 0) return false;
    sort_moves(eng, moves, n);

    int depth = (diff == DIFF_NOVICE) ? 1 : (diff == DIFF_MASTER) ? 2 : 3;
    int noise = (diff == DIFF_NOVICE) ? 85 : (diff == DIFF_MASTER) ? 18 : 4;
    int best_idx = 0;
    int best_score = -2000000;
    Faction opp = logic_opponent(faction);
    int limit = (n > 36) ? 36 : n;

    for (int i = 0; i < limit; i++) {
        SimRecord rec = logic_make_sim_move(eng, &moves[i]);
        int val = alphabeta(eng, depth - 1, -1000000, 1000000, opp, faction);
        logic_undo_sim_move(eng, &rec);
        val += (moves[i].relic_index >= 0 ? 180 : 0);
        if (noise > 0) val += (rand() % (noise * 2 + 1)) - noise;
        if (val > best_score) {
            best_score = val;
            best_idx = i;
        }
    }
    *out_move = moves[best_idx];
    return true;
}

bool ai_get_hint(GameEngine *eng, Move *out_move) {
    return ai_choose_best_move(eng, eng->current_turn, DIFF_MASTER, out_move);
}

AiSkillDecision ai_choose_skill(const GameEngine *eng, Faction faction) {
    AiSkillDecision d = { false, false, 0, -1, 0, 0 };
    if (!eng->enable_arcade_rules || eng->status != STATUS_PLAYING) return d;
    int fury = eng->fury[faction];
    Faction opp = logic_opponent(faction);

    SkillId ult = logic_get_map_ultimate(eng->map_id);
    int ult_cost = logic_get_skill_cost(eng, faction, ult);
    if (fury >= ult_cost && (rand() % 100) < 55) {
        int best_enemy = -1, best_val = -1;
        for (int i = 0; i < eng->piece_count; i++) {
            const Piece *e = &eng->pieces[i];
            if (e->alive && e->faction == opp && e->type != PIECE_K) {
                int v = logic_get_piece_type_info(e->type)->value;
                if (v > best_val) { best_val = v; best_enemy = i; }
            }
        }
        if ((ult == SKILL_MAGMA_METEOR && best_enemy >= 0 && best_val >= 460) ||
            (ult == SKILL_ICE_FREEZE && best_enemy >= 0 && eng->pieces[best_enemy].frozen_turns == 0) ||
            ((ult == SKILL_OCEAN_TSUNAMI || ult == SKILL_COSMOS_SINGULARITY) && best_enemy >= 0)) {
            d.should_cast = true;
            d.is_map_ult = true;
            d.target_id = best_enemy;
            return d;
        }
        if (ult == SKILL_FOREST_REVIVE) {
            bool has_dead = false;
            for (int i = 0; i < eng->piece_count; i++)
                if (!eng->pieces[i].alive && eng->pieces[i].faction == faction && eng->pieces[i].type != PIECE_K) has_dead = true;
            if (has_dead) {
                int hy = (faction == FACTION_RED) ? 7 : 2;
                for (int x = 2; x <= 6; x++) {
                    if (eng->grid[hy][x] == -1) {
                        d.should_cast = true; d.is_map_ult = true; d.tx = x; d.ty = hy;
                        return d;
                    }
                }
            }
        }
    }

    SkillId w_skill = logic_get_slot_skill(eng, faction, 1);
    int w_cost = logic_get_skill_cost(eng, faction, w_skill);
    if (w_skill == SKILL_SHIELD && fury >= w_cost && (rand() % 100) < 35) {
        for (int i = 0; i < eng->piece_count; i++) {
            const Piece *p = &eng->pieces[i];
            if (p->alive && p->faction == faction && !p->shielded &&
                (p->type == PIECE_R || p->type == PIECE_C || p->type == PIECE_N)) {
                d.should_cast = true; d.is_map_ult = false; d.slot = 1; d.target_id = i;
                return d;
            }
        }
    }
    return d;
}
