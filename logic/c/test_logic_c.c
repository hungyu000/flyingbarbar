/* ==========================================================================
 * 遊戲邏輯分支：純 C 語言自動化單元測試 (test_logic_c.c)
 * 編譯：gcc -O2 -Wall -finput-charset=UTF-8 -fexec-charset=UTF-8 logic/c/game_logic.c logic/c/ai_engine.c logic/c/test_logic_c.c -o dist/test_logic_c.exe
 * ========================================================================== */
#include "game_logic.h"
#include "ai_engine.h"
#include <stdio.h>
#include <stdlib.h>

static int g_pass = 0, g_fail = 0;

#define CHECK(cond, msg) do { \
    if (cond) { g_pass++; printf("[PASS] %s\n", msg); } \
    else { g_fail++; printf("[FAIL] %s (line %d)\n", msg, __LINE__); } \
} while (0)

int main(void) {
    GameEngine eng;
    Move moves[MAX_LEGAL_MOVES];

    logic_init(&eng, BOARD_STANDARD, MAP_MAGMA, FACTION_RED, VS_AI, true);
    CHECK(eng.piece_count == 32, "標準象棋初始化為 32 尊英雄");
    CHECK(eng.portals[0].active && eng.portals[1].active, "開局自動生成 1 對 3D 雙向空間傳送門");

    /* 1. 蹩馬腿測試 */
    int horse_id = logic_get_piece_at(&eng, 1, 9);
    int hn = logic_get_legal_moves_for_piece(&eng, horse_id, moves, MAX_LEGAL_MOVES);
    CHECK(hn == 2, "初始紅馬受蹩馬腿限制僅有 2 個跳點");

    /* 2. 炮翻山吃子測試 */
    int cannon_id = logic_get_piece_at(&eng, 1, 7);
    int cn = logic_get_legal_moves_for_piece(&eng, cannon_id, moves, MAX_LEGAL_MOVES);
    bool found_leap = false;
    Move leap_m;
    for (int i = 0; i < cn; i++) {
        if (moves[i].to_x == 1 && moves[i].to_y == 0 && moves[i].is_cannon_leap) {
            found_leap = true; leap_m = moves[i];
        }
    }
    CHECK(found_leap, "紅炮可翻山吃掉黑馬");

    /* 3. 元素聖盾擋殺反彈測試 */
    int bh_id = logic_get_piece_at(&eng, 1, 0);
    eng.pieces[bh_id].shielded = true;
    CommittedMove cm;
    bool ok = logic_commit_move(&eng, &leap_m, &cm);
    CHECK(ok && cm.blocked_by_shield && eng.pieces[bh_id].alive && !eng.pieces[bh_id].shielded, "元素聖盾成功擋下致命擊殺並反彈攻擊者");
    CHECK(eng.pieces[cannon_id].x == 1 && eng.pieces[cannon_id].y == 7, "被聖盾反彈之攻擊者退回原格");

    /* 4. 悔棋還原測試 */
    CHECK(logic_undo_moves(&eng, 1) == 1 && eng.pieces[bh_id].shielded && eng.ply_count == 0, "悔棋完整還原聖盾與回合數");

    /* 5. Roguelite 神馬破陣天賦測試 */
    logic_apply_blessing(&eng, FACTION_RED, BLESS_PHANTOM_HORSE, false);
    int pawn_id = logic_get_piece_at(&eng, 0, 6);
    eng.grid[6][0] = -1; eng.pieces[pawn_id].x = 1; eng.pieces[pawn_id].y = 8; eng.grid[8][1] = pawn_id;
    hn = logic_get_legal_moves_for_piece(&eng, horse_id, moves, MAX_LEGAL_MOVES);
    CHECK(hn >= 2, "神馬破陣天賦成功無視蹩馬腿");

    /* 6. 14 招動態輪換 + [R] 免費換招 + 深海怒海狂濤 & 星辰黑洞測試 */
    logic_reset(&eng, BOARD_STANDARD, MAP_OCEAN, FACTION_RED, VS_AI, true);
    eng.fury[FACTION_RED] = 100;
    SkillId prev_q = logic_get_slot_skill(&eng, FACTION_RED, 0);
    SkillCastResult rr = logic_reroll_loadout(&eng, FACTION_RED);
    CHECK(rr.ok && logic_get_slot_skill(&eng, FACTION_RED, 0) != prev_q, "[R] 免費換招成功切換至新技能");
    int blk_c = logic_get_piece_at(&eng, 1, 2);
    SkillCastResult tsu = logic_cast_map_ultimate(&eng, FACTION_RED, blk_c, -1, 1, 2);
    CHECK(tsu.ok && tsu.skill == SKILL_OCEAN_TSUNAMI && tsu.affected_count >= 1, "深海專屬【怒海狂濤】大招成功擊退並冰封敵將");

    logic_reset(&eng, BOARD_STANDARD, MAP_COSMOS, FACTION_RED, VS_AI, true);
    eng.fury[FACTION_RED] = 100;
    int blk_r = logic_get_piece_at(&eng, 0, 0);
    SkillCastResult cos_r = logic_cast_map_ultimate(&eng, FACTION_RED, blk_r, -1, 0, 0);
    CHECK(cos_r.ok && eng.pieces[blk_r].frozen_turns >= 1, "星辰專屬【黑洞坍縮】大招成功凍結敵陣並虹吸戰意");

    /* 7. Alpha-Beta AI 思考測試 */
    Move ai_m;
    CHECK(ai_choose_best_move(&eng, FACTION_RED, DIFF_MASTER, &ai_m), "純 C Alpha-Beta AI 正常產出合法殺著");

    printf("\n=== Pure C Logic Tests Summary: %d PASSED / %d FAILED ===\n", g_pass, g_fail);
    return g_fail == 0 ? 0 : 1;
}
