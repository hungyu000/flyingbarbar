/* ==========================================================================
 * 遊戲邏輯分支：純正 9×10 中國象棋 ＋ 14 招動態輪換奧義 ＋ 天賦卡牌 ＋ 空間傳送門引擎
 * ========================================================================== */
#include "game_logic.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#ifdef _WIN32
#include <windows.h>
static uint64_t now_ms(void) { return (uint64_t)GetTickCount64(); }
#else
static uint64_t now_ms(void) { return (uint64_t)time(NULL) * 1000ULL; }
#endif

static const MapInfo g_maps[MAP_COUNT] = {
    { MAP_MAGMA,   "熾焰熔岩煉獄", "熔岩煉獄", "赤炎烈陽軍", "冥火黑曜軍",
      "滾燙火山口與冒泡岩漿楚河，專屬大招【天降隕石】！", { 0.98f, 0.45f, 0.09f } },
    { MAP_ICE,     "極境寒冰聖域", "寒冰聖域", "緋晶霜焰軍", "極夜玄冰軍",
      "極光映照的晶透冰川與浮冰川流，專屬大招【極冰封凍】！", { 0.22f, 0.74f, 0.97f } },
    { MAP_THUNDER, "紫雷天宮星穹", "紫雷天宮", "赤雷金凰軍", "紫霄冥雷軍",
      "電閃雷鳴的浮空天宮與裂弧雷河，專屬大招【雷霆換位】！", { 0.75f, 0.52f, 0.99f } },
    { MAP_FOREST,  "翡翠靈森秘境", "翡翠靈森", "緋櫻靈木軍", "幽翠古森軍",
      "螢火漫舞的古樹秘境與錦鯉靈溪，專屬大招【萬木復甦】！", { 0.20f, 0.83f, 0.60f } },
    { MAP_OCEAN,   "滄溟深海龍宮", "深海龍宮", "赤珊瑚海神軍", "深淵玄鯨軍",
      "魔鬼魚游弋的珊瑚海底龍宮，專屬大招【怒海狂濤】！", { 0.02f, 0.71f, 0.83f } },
    { MAP_COSMOS,  "星辰虛空神殿", "星辰虛空", "曜陽星皇軍", "虛空暗星軍",
      "土星光環與流星雨環繞的銀河神殿，專屬大招【黑洞坍縮】！", { 0.91f, 0.47f, 0.98f } },
};

static const SkillInfo g_skills[SKILL_COUNT] = {
    /* [Q] 4招 */
    { SKILL_OVERDRIVE,  "疾風再動", "落子後連續再動一回合", "強化本回合：走完這一步後立刻免費再行動一次！", 35 },
    { SKILL_BLINK_STEP, "影步閃現", "友軍瞬移至 2 格內空位", "任選己方非主帥英雄無視障礙瞬移至 2 格內空位！", 35 },
    { SKILL_BATTLE_CRY, "戰吼覺醒", "友軍直接升階進化", "令指定己方大將直接進化 Lv.2(斜步) 或 Lv.3(霸主聖盾)！", 40 },
    { SKILL_SHOCK_PUSH, "震盪擊退", "擊退敵將一格並破盾", "將任一敵將向後擊退一格並破盾，背後受阻反暈眩 1 回合！", 30 },
    /* [W] 4招 */
    { SKILL_SHIELD,        "元素聖盾", "擋下致命擊殺並反彈", "為友軍套上 3D 六角護盾球，抵擋一次擊殺並彈回攻擊者！", 35 },
    { SKILL_GRAVITY_BIND,  "禁錮鎖鏈", "鎖定敵將 1 回合無法動", "以金色元素鎖鏈禁錮任一敵方主力 1 回合無法移動！", 35 },
    { SKILL_SUMMON_PORTAL, "裂隙重開", "重開雙向傳送門+10戰意", "於中路重新開啟雙向 3D 空間傳送門並返還 +10 戰意！", 25 },
    { SKILL_RELIC_RAIN,    "神符天降", "降下 2 枚全新元素神符", "立刻於中路降下 2 枚發光元素神符待君搶奪！", 30 },
    /* [E] 6張地圖專屬大招 */
    { SKILL_MAGMA_METEOR,       "天降隕石", "直接轟殺敵方非主帥大將", "【熔岩大招】召喚巨型火隕石從天而降直接轟殺敵將！", 60 },
    { SKILL_ICE_FREEZE,         "極冰封凍", "將敵軍冰封 2 回合", "【寒冰大招】將敵方非主帥大將封進冰塊 2 回合無法移動！", 55 },
    { SKILL_THUNDER_SWAP,       "雷霆換位", "己方兩將瞬間互換位置", "【紫雷大招】天雷雙降，己方兩名非主帥英雄瞬間互換陣位！", 50 },
    { SKILL_FOREST_REVIVE,      "萬木復甦", "復活最強陣亡大將披盾重生", "【靈森大招】復活最強陣亡友軍並附贈聖盾降臨己方半場空位！", 60 },
    { SKILL_OCEAN_TSUNAMI,      "怒海狂濤", "整列敵軍擊退並冰封領頭", "【深海大招】巨浪橫掃指定縱列，全列敵軍擊退破盾並凍領頭！", 55 },
    { SKILL_COSMOS_SINGULARITY, "黑洞坍縮", "黑洞凍結周圍並吸戰意", "【星辰大招】召喚旋轉黑洞凍結目標及相鄰敵軍並吸 20 戰意！", 60 },
    { SKILL_REROLL,             "變換奧義", "每回合免費換招 1 次", "同時將 [Q] 與 [W] 切換為全新戰術技能！", 0 },
};

static const BlessingInfo g_blessings[BLESS_COUNT] = {
    { BLESS_PHANTOM_HORSE,    "神馬破陣", "騎兵流派", "己方所有【騎士飛馬】完全無視蹩馬腿，自由飛越障礙！", 2, false },
    { BLESS_VANGUARD_DASH,    "先鋒疾行", "步兵突擊", "己方所有【先鋒步兵】解鎖前衝兩格與斜前突刺！", 1, false },
    { BLESS_BLOODLUST_ASCEND, "嗜血狂戰", "霸主養成", "己方首殺進化即贈【3D聖盾】，每次殺敵額外 +15 戰意！", 2, false },
    { BLESS_SPLASH_FROST,     "震盪冰裂", "控場冰封", "每次殺敵時，衝擊波額外冰封 1 名鄰近敵將 1 回合！", 1, false },
    { BLESS_FORTRESS_AEGIS,   "神域庇護", "防禦反打", "立即為場上 2 名未持盾的己方主力英雄套上【3D聖盾】！", 0, true },
    { BLESS_FURY_SURGE,       "戰意狂湧", "奧義連發", "立刻獲得 +55 戰意，且本局所有技能消耗永久減少 15 點！", 1, false },
    { BLESS_PORTAL_MASTER,    "空間主宰", "傳送奇襲", "重開 3D 空間傳送門；己方踩門瞬移額外 +25 戰意與聖盾！", 2, true },
    { BLESS_DRAGON_OVERDRIVE, "龍息狂潮", "巨龍砲陣", "己方【活體巨龍(炮)】解鎖四向斜步，吃子額外 +25 戰意！", 1, false },
};

static const RelicInfo g_relics[RELIC_TYPE_COUNT] = {
    { RELIC_FURY,   "狂暴戰印", "立即獲得 +45 元素戰意！",           { 0.98f, 0.45f, 0.09f } },
    { RELIC_SHIELD, "聖盾靈珠", "立即獲得 3D 元素聖盾護體！",        { 0.22f, 0.74f, 0.97f } },
    { RELIC_SWIFT,  "疾風神靴", "立刻獲得額外連續再動一回合！",      { 0.99f, 0.88f, 0.28f } },
    { RELIC_ASCEND, "覺醒神印", "英雄覺醒升階，解鎖四向斜步突襲！",  { 0.75f, 0.52f, 0.99f } },
};

static const PieceTypeInfo g_piece_types[PIECE_TYPE_COUNT] = {
    { PIECE_K, "帥", "將", 10000, "展翼御龍神皇", "於九宮內直橫走一格；紅帥黑將不可無阻擋直視（王不見王）。" },
    { PIECE_A, "仕", "士", 220,   "凌空雙刀影舞", "於己方九宮內沿斜線走一格，貼身護衛主帥。" },
    { PIECE_B, "相", "象", 240,   "遠古馴獸巨象", "走「田」字對角，不可過河；中心象眼有子受阻。" },
    { PIECE_N, "傌", "馬", 460,   "重甲飛翼騎士", "走「日」字跳躍；緊鄰格有子則蹩馬腿（神馬破陣可無視）。" },
    { PIECE_R, "俥", "車", 960,   "重裝關刀戰車", "橫豎直線任意格高速衝鋒，無阻擋即可正面撞碎敵人。" },
    { PIECE_C, "炮", "砲", 520,   "活體元素巨龍", "不吃子時直行；吃子時須與目標隔恰好一子翻山吐息轟殺。" },
    { PIECE_P, "兵", "卒", 130,   "突擊先鋒步兵", "過河前向前一格；過河後可向前左右橫移，永不後退。" },
};

static const char *CN_COL_RED[9] = { "九","八","七","六","五","四","三","二","一" };
static const char *CN_COL_BLK[9] = { "1","2","3","4","5","6","7","8","9" };
static const char *CN_STEP[10]   = { "零","一","二","三","四","五","六","七","八","九" };

const MapInfo *logic_get_map_info(MapId map_id) {
    if ((int)map_id < 0 || map_id >= MAP_COUNT) map_id = MAP_MAGMA;
    return &g_maps[map_id];
}
const SkillInfo *logic_get_skill_info(SkillId skill_id) {
    if ((int)skill_id < 0 || skill_id >= SKILL_COUNT) skill_id = SKILL_OVERDRIVE;
    return &g_skills[skill_id];
}
const BlessingInfo *logic_get_blessing_info(BlessingId id) {
    if ((int)id < 0 || id >= BLESS_COUNT) id = BLESS_PHANTOM_HORSE;
    return &g_blessings[id];
}
const RelicInfo *logic_get_relic_info(RelicType type) {
    if ((int)type < 0 || type >= RELIC_TYPE_COUNT) type = RELIC_FURY;
    return &g_relics[type];
}
const PieceTypeInfo *logic_get_piece_type_info(PieceType type) {
    if ((int)type < 0 || type >= PIECE_TYPE_COUNT) type = PIECE_P;
    return &g_piece_types[type];
}
const char *logic_get_piece_char(PieceType type, Faction faction) {
    const PieceTypeInfo *info = logic_get_piece_type_info(type);
    return faction == FACTION_RED ? info->red_char : info->black_char;
}
SkillId logic_get_map_ultimate(MapId map_id) {
    switch (map_id) {
        case MAP_ICE:     return SKILL_ICE_FREEZE;
        case MAP_THUNDER: return SKILL_THUNDER_SWAP;
        case MAP_FOREST:  return SKILL_FOREST_REVIVE;
        case MAP_OCEAN:   return SKILL_OCEAN_TSUNAMI;
        case MAP_COSMOS:  return SKILL_COSMOS_SINGULARITY;
        default:          return SKILL_MAGMA_METEOR;
    }
}

bool logic_in_bounds(int x, int y) { return x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS; }
bool logic_in_palace(int x, int y, Faction f) {
    if (x < 3 || x > 5) return false;
    return f == FACTION_RED ? (y >= 7 && y <= 9) : (y >= 0 && y <= 2);
}
bool logic_is_home_side(int y, Faction f) { return f == FACTION_RED ? (y >= 5) : (y <= 4); }
Faction logic_opponent(Faction f) { return f == FACTION_RED ? FACTION_BLACK : FACTION_RED; }

int logic_get_piece_at(const GameEngine *eng, int x, int y) {
    if (!logic_in_bounds(x, y)) return -1;
    return eng->grid[y][x];
}

int logic_get_king_id(const GameEngine *eng, Faction f) {
    for (int i = 0; i < eng->piece_count; i++) {
        if (eng->pieces[i].alive && eng->pieces[i].faction == f && eng->pieces[i].type == PIECE_K) return i;
    }
    return -1;
}

int logic_get_relic_at(const GameEngine *eng, int x, int y) {
    for (int i = 0; i < MAX_RELICS; i++) {
        if (eng->relics[i].active && eng->relics[i].x == x && eng->relics[i].y == y) return i;
    }
    return -1;
}

int logic_get_portal_at(const GameEngine *eng, int x, int y) {
    for (int i = 0; i < MAX_PORTALS; i++) {
        if (eng->portals[i].active && eng->portals[i].x == x && eng->portals[i].y == y) return i;
    }
    return -1;
}

bool logic_has_blessing(const GameEngine *eng, Faction f, BlessingId id) {
    if (!eng->enable_arcade_rules || f == FACTION_NONE) return false;
    return (eng->blessing_mask[f] & (1u << (unsigned)id)) != 0;
}

int logic_get_skill_cost(const GameEngine *eng, Faction f, SkillId skill_id) {
    int base = logic_get_skill_info(skill_id)->base_cost;
    if (base == 0) return 0;
    if (logic_has_blessing(eng, f, BLESS_FURY_SURGE)) {
        base -= 15;
        if (base < 15) base = 15;
    }
    return base;
}

static void add_fury(GameEngine *eng, Faction f, int delta) {
    if (!eng->enable_arcade_rules || f == FACTION_NONE) return;
    eng->fury[f] += delta;
    if (eng->fury[f] < 0) eng->fury[f] = 0;
    if (eng->fury[f] > 100) eng->fury[f] = 100;
}

static void rebuild_grid(GameEngine *eng) {
    for (int y = 0; y < BOARD_ROWS; y++)
        for (int x = 0; x < BOARD_COLS; x++)
            eng->grid[y][x] = -1;
    for (int i = 0; i < eng->piece_count; i++) {
        if (eng->pieces[i].alive) {
            eng->grid[eng->pieces[i].y][eng->pieces[i].x] = i;
        }
    }
}

static int count_active_relics(const GameEngine *eng) {
    int c = 0;
    for (int i = 0; i < MAX_RELICS; i++) if (eng->relics[i].active) c++;
    return c;
}

static int spawn_relics(GameEngine *eng, int target_count) {
    if (!eng->enable_arcade_rules) return 0;
    if (target_count > MAX_RELICS) target_count = MAX_RELICS;
    int cand_x[36], cand_y[36], cand_n = 0;
    for (int y = 3; y <= 6; y++) {
        for (int x = 0; x < BOARD_COLS; x++) {
            if (eng->grid[y][x] == -1 && logic_get_relic_at(eng, x, y) == -1 && logic_get_portal_at(eng, x, y) == -1) {
                cand_x[cand_n] = x;
                cand_y[cand_n] = y;
                cand_n++;
            }
        }
    }
    int spawned = 0;
    while (count_active_relics(eng) < target_count && cand_n > 0) {
        int slot = -1;
        for (int i = 0; i < MAX_RELICS; i++) if (!eng->relics[i].active) { slot = i; break; }
        if (slot < 0) break;
        int pick = rand() % cand_n;
        eng->relics[slot].active = true;
        eng->relics[slot].x = cand_x[pick];
        eng->relics[slot].y = cand_y[pick];
        eng->relics[slot].type = (RelicType)(rand() % RELIC_TYPE_COUNT);
        cand_x[pick] = cand_x[cand_n - 1];
        cand_y[pick] = cand_y[cand_n - 1];
        cand_n--;
        spawned++;
    }
    return spawned;
}

static void spawn_portals(GameEngine *eng) {
    eng->portals[0].active = false;
    eng->portals[1].active = false;
    if (!eng->enable_arcade_rules) return;
    int lx[20], ly[20], ln = 0;
    int rx[20], ry[20], rn = 0;
    for (int y = 3; y <= 6; y++) {
        for (int x = 0; x <= 3; x++) {
            if (eng->grid[y][x] == -1 && logic_get_relic_at(eng, x, y) == -1) { lx[ln] = x; ly[ln] = y; ln++; }
        }
        for (int x = 5; x <= 8; x++) {
            if (eng->grid[y][x] == -1 && logic_get_relic_at(eng, x, y) == -1) { rx[rn] = x; ry[rn] = y; rn++; }
        }
    }
    if (ln == 0 || rn == 0) return;
    int a = rand() % ln;
    int b = rand() % rn;
    eng->portals[0] = (Portal){ true, 0, lx[a], ly[a] };
    eng->portals[1] = (Portal){ true, 1, rx[b], ry[b] };
}

static void add_piece(GameEngine *eng, Faction f, PieceType type, int x, int y) {
    if (eng->piece_count >= MAX_PIECES) return;
    int id = eng->piece_count++;
    Piece *p = &eng->pieces[id];
    memset(p, 0, sizeof(*p));
    p->id = id;
    p->type = type;
    p->faction = f;
    p->x = x;
    p->y = y;
    p->alive = true;
    p->level = 1;
}

static void update_check_state(GameEngine *eng) {
    if (logic_is_king_in_check(eng, FACTION_RED)) eng->in_check_faction = FACTION_RED;
    else if (logic_is_king_in_check(eng, FACTION_BLACK)) eng->in_check_faction = FACTION_BLACK;
    else eng->in_check_faction = FACTION_NONE;
}

void logic_reset(GameEngine *eng, BoardMode mode, MapId map_id, Faction player_faction, VsMode vs_mode, bool arcade) {
    memset(eng, 0, sizeof(*eng));
    eng->board_mode = mode;
    eng->map_id = map_id;
    eng->player_faction = player_faction;
    eng->vs_mode = vs_mode;
    eng->enable_arcade_rules = arcade;
    eng->current_turn = FACTION_RED;
    eng->turn_number = 1;
    eng->status = STATUS_PLAYING;
    eng->winner = FACTION_NONE;
    eng->in_check_faction = FACTION_NONE;
    eng->started_ms = now_ms();
    eng->fury[0] = eng->fury[1] = 35;
    eng->active_q[0] = eng->active_q[1] = SKILL_OVERDRIVE;
    eng->active_w[0] = eng->active_w[1] = SKILL_SHIELD;
    eng->reroll_used_turn[0] = eng->reroll_used_turn[1] = -1;
    eng->streak_last_ply[0] = eng->streak_last_ply[1] = -99;

    if (mode == BOARD_CLASSIC_ENDGAME) {
        add_piece(eng, FACTION_BLACK, PIECE_K, 4, 0);
        add_piece(eng, FACTION_BLACK, PIECE_A, 3, 0); add_piece(eng, FACTION_BLACK, PIECE_A, 5, 0);
        add_piece(eng, FACTION_BLACK, PIECE_B, 2, 0);
        add_piece(eng, FACTION_BLACK, PIECE_R, 0, 1); add_piece(eng, FACTION_BLACK, PIECE_R, 8, 2);
        add_piece(eng, FACTION_BLACK, PIECE_N, 6, 2); add_piece(eng, FACTION_BLACK, PIECE_C, 2, 2);
        add_piece(eng, FACTION_BLACK, PIECE_P, 2, 4); add_piece(eng, FACTION_BLACK, PIECE_P, 4, 4); add_piece(eng, FACTION_BLACK, PIECE_P, 6, 4);

        add_piece(eng, FACTION_RED, PIECE_K, 4, 9);
        add_piece(eng, FACTION_RED, PIECE_A, 3, 9); add_piece(eng, FACTION_RED, PIECE_A, 5, 9);
        add_piece(eng, FACTION_RED, PIECE_B, 6, 9);
        add_piece(eng, FACTION_RED, PIECE_R, 1, 7); add_piece(eng, FACTION_RED, PIECE_R, 8, 8);
        add_piece(eng, FACTION_RED, PIECE_N, 2, 7); add_piece(eng, FACTION_RED, PIECE_C, 4, 7);
        add_piece(eng, FACTION_RED, PIECE_P, 2, 5); add_piece(eng, FACTION_RED, PIECE_P, 4, 5); add_piece(eng, FACTION_RED, PIECE_P, 6, 5);
    } else if (mode == BOARD_RAPID_CLASH) {
        add_piece(eng, FACTION_BLACK, PIECE_K, 4, 0);
        add_piece(eng, FACTION_BLACK, PIECE_A, 3, 0); add_piece(eng, FACTION_BLACK, PIECE_A, 5, 0);
        add_piece(eng, FACTION_BLACK, PIECE_B, 2, 0); add_piece(eng, FACTION_BLACK, PIECE_B, 6, 0);
        add_piece(eng, FACTION_BLACK, PIECE_R, 0, 0); add_piece(eng, FACTION_BLACK, PIECE_R, 8, 1);
        add_piece(eng, FACTION_BLACK, PIECE_N, 2, 2); add_piece(eng, FACTION_BLACK, PIECE_N, 6, 2);
        add_piece(eng, FACTION_BLACK, PIECE_C, 1, 2); add_piece(eng, FACTION_BLACK, PIECE_C, 7, 2);
        add_piece(eng, FACTION_BLACK, PIECE_P, 0, 3); add_piece(eng, FACTION_BLACK, PIECE_P, 2, 4);
        add_piece(eng, FACTION_BLACK, PIECE_P, 4, 3); add_piece(eng, FACTION_BLACK, PIECE_P, 6, 4); add_piece(eng, FACTION_BLACK, PIECE_P, 8, 3);

        add_piece(eng, FACTION_RED, PIECE_K, 4, 9);
        add_piece(eng, FACTION_RED, PIECE_A, 3, 9); add_piece(eng, FACTION_RED, PIECE_A, 5, 9);
        add_piece(eng, FACTION_RED, PIECE_B, 2, 9); add_piece(eng, FACTION_RED, PIECE_B, 6, 9);
        add_piece(eng, FACTION_RED, PIECE_R, 0, 9); add_piece(eng, FACTION_RED, PIECE_R, 7, 8);
        add_piece(eng, FACTION_RED, PIECE_N, 2, 7); add_piece(eng, FACTION_RED, PIECE_N, 6, 7);
        add_piece(eng, FACTION_RED, PIECE_C, 4, 7); add_piece(eng, FACTION_RED, PIECE_C, 1, 7);
        add_piece(eng, FACTION_RED, PIECE_P, 0, 6); add_piece(eng, FACTION_RED, PIECE_P, 2, 5);
        add_piece(eng, FACTION_RED, PIECE_P, 4, 6); add_piece(eng, FACTION_RED, PIECE_P, 6, 5); add_piece(eng, FACTION_RED, PIECE_P, 8, 6);
    } else {
        const PieceType back[9] = { PIECE_R, PIECE_N, PIECE_B, PIECE_A, PIECE_K, PIECE_A, PIECE_B, PIECE_N, PIECE_R };
        for (int x = 0; x < 9; x++) {
            add_piece(eng, FACTION_BLACK, back[x], x, 0);
            add_piece(eng, FACTION_RED, back[x], x, 9);
        }
        add_piece(eng, FACTION_BLACK, PIECE_C, 1, 2); add_piece(eng, FACTION_BLACK, PIECE_C, 7, 2);
        add_piece(eng, FACTION_RED, PIECE_C, 1, 7);   add_piece(eng, FACTION_RED, PIECE_C, 7, 7);
        for (int x = 0; x <= 8; x += 2) {
            add_piece(eng, FACTION_BLACK, PIECE_P, x, 3);
            add_piece(eng, FACTION_RED, PIECE_P, x, 6);
        }
    }

    rebuild_grid(eng);
    if (eng->enable_arcade_rules) {
        spawn_relics(eng, 2);
        spawn_portals(eng);
    }
    update_check_state(eng);
}

void logic_init(GameEngine *eng, BoardMode mode, MapId map_id, Faction player_faction, VsMode vs_mode, bool arcade) {
    srand((unsigned int)time(NULL));
    logic_reset(eng, mode, map_id, player_faction, vs_mode, arcade);
}

void logic_set_map_theme(GameEngine *eng, MapId map_id) {
    if ((int)map_id >= 0 && map_id < MAP_COUNT) eng->map_id = map_id;
}

void logic_set_arcade_rules(GameEngine *eng, bool enabled) {
    eng->enable_arcade_rules = enabled;
    if (!enabled) {
        for (int i = 0; i < MAX_RELICS; i++) eng->relics[i].active = false;
        for (int i = 0; i < MAX_PORTALS; i++) eng->portals[i].active = false;
        eng->blessing_mask[0] = eng->blessing_mask[1] = 0;
        eng->overdrive_armed = false;
        for (int i = 0; i < eng->piece_count; i++) {
            eng->pieces[i].level = 1;
            eng->pieces[i].shielded = false;
            eng->pieces[i].frozen_turns = 0;
            eng->pieces[i].awakened = false;
        }
    } else {
        if (count_active_relics(eng) == 0) spawn_relics(eng, 2);
        if (!eng->portals[0].active) spawn_portals(eng);
    }
}

bool logic_are_kings_facing(const GameEngine *eng) {
    int rk = logic_get_king_id(eng, FACTION_RED);
    int bk = logic_get_king_id(eng, FACTION_BLACK);
    if (rk < 0 || bk < 0) return false;
    if (eng->pieces[rk].x != eng->pieces[bk].x) return false;
    int x = eng->pieces[rk].x;
    int min_y = eng->pieces[bk].y < eng->pieces[rk].y ? eng->pieces[bk].y + 1 : eng->pieces[rk].y + 1;
    int max_y = eng->pieces[bk].y > eng->pieces[rk].y ? eng->pieces[bk].y : eng->pieces[rk].y;
    for (int y = min_y; y < max_y; y++) {
        if (eng->grid[y][x] != -1) return false;
    }
    return true;
}

static int count_between(const GameEngine *eng, int x1, int y1, int x2, int y2) {
    int sx = (x2 > x1) - (x2 < x1);
    int sy = (y2 > y1) - (y2 < y1);
    int cx = x1 + sx, cy = y1 + sy, c = 0;
    while (cx != x2 || cy != y2) {
        if (eng->grid[cy][cx] != -1) c++;
        cx += sx;
        cy += sy;
    }
    return c;
}

static bool can_piece_attack(const GameEngine *eng, const Piece *p, int tx, int ty) {
    int dx = tx - p->x, dy = ty - p->y;
    int adx = abs(dx), ady = abs(dy);
    if (eng->enable_arcade_rules && p->awakened && p->type != PIECE_K) {
        if (adx == 1 && ady == 1) return true;
    }
    switch (p->type) {
        case PIECE_R:
            return (dx == 0 || dy == 0) && count_between(eng, p->x, p->y, tx, ty) == 0;
        case PIECE_C:
            if ((dx == 0 || dy == 0) && count_between(eng, p->x, p->y, tx, ty) == 1) return true;
            if (logic_has_blessing(eng, p->faction, BLESS_DRAGON_OVERDRIVE) && adx == 1 && ady == 1) return true;
            return false;
        case PIECE_N:
            if ((adx == 1 && ady == 2) || (adx == 2 && ady == 1)) {
                if (logic_has_blessing(eng, p->faction, BLESS_PHANTOM_HORSE)) return true;
                int lx = (adx == 2) ? p->x + (dx > 0 ? 1 : -1) : p->x;
                int ly = (ady == 2) ? p->y + (dy > 0 ? 1 : -1) : p->y;
                return eng->grid[ly][lx] == -1;
            }
            return false;
        case PIECE_P: {
            int fwd = (p->faction == FACTION_RED) ? -1 : 1;
            if (dx == 0 && dy == fwd) return true;
            if (!logic_is_home_side(p->y, p->faction) && dy == 0 && adx == 1) return true;
            if (logic_has_blessing(eng, p->faction, BLESS_VANGUARD_DASH) && dy == fwd && adx == 1) return true;
            return false;
        }
        case PIECE_K:
            return logic_in_palace(tx, ty, p->faction) && (adx + ady == 1);
        case PIECE_A:
            return logic_in_palace(tx, ty, p->faction) && (adx == 1 && ady == 1);
        case PIECE_B:
            if (!logic_is_home_side(ty, p->faction)) return false;
            return adx == 2 && ady == 2 && eng->grid[p->y + dy / 2][p->x + dx / 2] == -1;
        default:
            return false;
    }
}

bool logic_is_king_in_check(const GameEngine *eng, Faction f) {
    int kid = logic_get_king_id(eng, f);
    if (kid < 0) return true;
    if (logic_are_kings_facing(eng)) return true;
    int kx = eng->pieces[kid].x, ky = eng->pieces[kid].y;
    Faction enemy = logic_opponent(f);
    for (int i = 0; i < eng->piece_count; i++) {
        const Piece *p = &eng->pieces[i];
        if (!p->alive || p->faction != enemy) continue;
        if (eng->enable_arcade_rules && p->frozen_turns > 0) continue;
        if (can_piece_attack(eng, p, kx, ky)) return true;
    }
    return false;
}

SimRecord logic_make_sim_move(GameEngine *eng, const Move *m) {
    Piece *p = &eng->pieces[m->piece_id];
    Piece *cap = (m->captured_id >= 0) ? &eng->pieces[m->captured_id] : NULL;
    SimRecord rec = { m->piece_id, p->x, p->y, m->captured_id, false };
    if (eng->enable_arcade_rules && cap && cap->shielded) {
        cap->shielded = false;
        rec.broke_shield_only = true;
        return rec;
    }
    eng->grid[p->y][p->x] = -1;
    if (cap) cap->alive = false;
    p->x = m->to_x;
    p->y = m->to_y;
    eng->grid[p->y][p->x] = p->id;
    return rec;
}

void logic_undo_sim_move(GameEngine *eng, const SimRecord *rec) {
    Piece *p = &eng->pieces[rec->piece_id];
    Piece *cap = (rec->captured_id >= 0) ? &eng->pieces[rec->captured_id] : NULL;
    if (rec->broke_shield_only) {
        if (cap) cap->shielded = true;
        return;
    }
    eng->grid[p->y][p->x] = -1;
    if (cap) {
        cap->alive = true;
        eng->grid[cap->y][cap->x] = cap->id;
    }
    p->x = rec->from_x;
    p->y = rec->from_y;
    eng->grid[p->y][p->x] = p->id;
}

static void push_move_if_valid(const GameEngine *eng, const Piece *p, int tx, int ty, bool is_leap,
                               bool seen[BOARD_ROWS][BOARD_COLS], Move *out, int *cnt, int max_out) {
    if (!logic_in_bounds(tx, ty) || *cnt >= max_out) return;
    if (seen[ty][tx]) return;
    int occ = eng->grid[ty][tx];
    if (occ >= 0 && eng->pieces[occ].faction == p->faction) return;
    seen[ty][tx] = true;
    Move *m = &out[(*cnt)++];
    m->piece_id = p->id;
    m->piece_type = p->type;
    m->faction = p->faction;
    m->from_x = p->x;
    m->from_y = p->y;
    m->to_x = tx;
    m->to_y = ty;
    m->captured_id = occ;
    m->captured_type = (occ >= 0) ? eng->pieces[occ].type : PIECE_P;
    m->is_cannon_leap = is_leap;
    m->relic_index = eng->enable_arcade_rules ? logic_get_relic_at(eng, tx, ty) : -1;
}

int logic_get_legal_moves_for_piece(GameEngine *eng, int piece_id, Move *out_moves, int max_out) {
    if (piece_id < 0 || piece_id >= eng->piece_count) return 0;
    const Piece *p = &eng->pieces[piece_id];
    if (!p->alive) return 0;
    if (eng->enable_arcade_rules && p->frozen_turns > 0) return 0;

    Move pseudo[64];
    int pcnt = 0;
    bool seen[BOARD_ROWS][BOARD_COLS];
    memset(seen, 0, sizeof(seen));
    int x = p->x, y = p->y;

    if (p->type == PIECE_K) {
        const int d[4][2] = {{1,0},{-1,0},{0,1},{0,-1}};
        for (int i = 0; i < 4; i++) {
            int nx = x + d[i][0], ny = y + d[i][1];
            if (logic_in_palace(nx, ny, p->faction)) push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
        }
    } else if (p->type == PIECE_A) {
        const int d[4][2] = {{1,1},{1,-1},{-1,1},{-1,-1}};
        for (int i = 0; i < 4; i++) {
            int nx = x + d[i][0], ny = y + d[i][1];
            if (logic_in_palace(nx, ny, p->faction)) push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
        }
    } else if (p->type == PIECE_B) {
        const int d[4][4] = {{2,2,1,1},{2,-2,1,-1},{-2,2,-1,1},{-2,-2,-1,-1}};
        for (int i = 0; i < 4; i++) {
            int nx = x + d[i][0], ny = y + d[i][1];
            if (logic_in_bounds(nx, ny) && logic_is_home_side(ny, p->faction) && eng->grid[y + d[i][3]][x + d[i][2]] == -1) {
                push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
            }
        }
    } else if (p->type == PIECE_N) {
        bool no_block = logic_has_blessing(eng, p->faction, BLESS_PHANTOM_HORSE);
        const int km[8][4] = {
            {1,2,0,1},{-1,2,0,1},{1,-2,0,-1},{-1,-2,0,-1},
            {2,1,1,0},{2,-1,1,0},{-2,1,-1,0},{-2,-1,-1,0}
        };
        for (int i = 0; i < 8; i++) {
            int nx = x + km[i][0], ny = y + km[i][1];
            if (logic_in_bounds(nx, ny) && (no_block || eng->grid[y + km[i][3]][x + km[i][2]] == -1)) {
                push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
            }
        }
    } else if (p->type == PIECE_R) {
        const int d[4][2] = {{1,0},{-1,0},{0,1},{0,-1}};
        for (int i = 0; i < 4; i++) {
            int nx = x + d[i][0], ny = y + d[i][1];
            while (logic_in_bounds(nx, ny)) {
                int occ = eng->grid[ny][nx];
                if (occ == -1) push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
                else {
                    if (eng->pieces[occ].faction != p->faction) push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
                    break;
                }
                nx += d[i][0]; ny += d[i][1];
            }
        }
    } else if (p->type == PIECE_C) {
        const int d[4][2] = {{1,0},{-1,0},{0,1},{0,-1}};
        for (int i = 0; i < 4; i++) {
            int nx = x + d[i][0], ny = y + d[i][1];
            bool has_screen = false;
            while (logic_in_bounds(nx, ny)) {
                int occ = eng->grid[ny][nx];
                if (!has_screen) {
                    if (occ == -1) push_move_if_valid(eng, p, nx, ny, false, seen, pseudo, &pcnt, 64);
                    else has_screen = true;
                } else if (occ != -1) {
                    if (eng->pieces[occ].faction != p->faction) push_move_if_valid(eng, p, nx, ny, true, seen, pseudo, &pcnt, 64);
                    break;
                }
                nx += d[i][0]; ny += d[i][1];
            }
        }
        if (logic_has_blessing(eng, p->faction, BLESS_DRAGON_OVERDRIVE)) {
            const int dg[4][2] = {{1,1},{1,-1},{-1,1},{-1,-1}};
            for (int i = 0; i < 4; i++) push_move_if_valid(eng, p, x + dg[i][0], y + dg[i][1], false, seen, pseudo, &pcnt, 64);
        }
    } else if (p->type == PIECE_P) {
        int fwd = (p->faction == FACTION_RED) ? -1 : 1;
        push_move_if_valid(eng, p, x, y + fwd, false, seen, pseudo, &pcnt, 64);
        if (!logic_is_home_side(y, p->faction)) {
            push_move_if_valid(eng, p, x - 1, y, false, seen, pseudo, &pcnt, 64);
            push_move_if_valid(eng, p, x + 1, y, false, seen, pseudo, &pcnt, 64);
        }
        if (logic_has_blessing(eng, p->faction, BLESS_VANGUARD_DASH)) {
            if (logic_in_bounds(x, y + fwd) && eng->grid[y + fwd][x] == -1 &&
                logic_in_bounds(x, y + fwd * 2) && eng->grid[y + fwd * 2][x] == -1) {
                push_move_if_valid(eng, p, x, y + fwd * 2, false, seen, pseudo, &pcnt, 64);
            }
            push_move_if_valid(eng, p, x - 1, y + fwd, false, seen, pseudo, &pcnt, 64);
            push_move_if_valid(eng, p, x + 1, y + fwd, false, seen, pseudo, &pcnt, 64);
        }
    }

    if (eng->enable_arcade_rules && p->awakened && p->type != PIECE_K) {
        const int dg[4][2] = {{1,1},{1,-1},{-1,1},{-1,-1}};
        for (int i = 0; i < 4; i++) push_move_if_valid(eng, p, x + dg[i][0], y + dg[i][1], false, seen, pseudo, &pcnt, 64);
    }

    int legal_cnt = 0;
    for (int i = 0; i < pcnt && legal_cnt < max_out; i++) {
        SimRecord rec = logic_make_sim_move(eng, &pseudo[i]);
        bool safe = !logic_is_king_in_check(eng, p->faction);
        logic_undo_sim_move(eng, &rec);
        if (safe) out_moves[legal_cnt++] = pseudo[i];
    }
    return legal_cnt;
}

int logic_get_all_legal_moves(GameEngine *eng, Faction f, Move *out_moves, int max_out) {
    int total = 0;
    for (int i = 0; i < eng->piece_count && total < max_out; i++) {
        if (!eng->pieces[i].alive || eng->pieces[i].faction != f) continue;
        total += logic_get_legal_moves_for_piece(eng, i, out_moves + total, max_out - total);
    }
    return total;
}

static void push_snapshot(GameEngine *eng) {
    if (eng->snapshot_count >= MAX_SNAPSHOTS) {
        memmove(&eng->snapshots[0], &eng->snapshots[1], sizeof(GameSnapshot) * (MAX_SNAPSHOTS - 1));
        eng->snapshot_count = MAX_SNAPSHOTS - 1;
    }
    GameSnapshot *s = &eng->snapshots[eng->snapshot_count++];
    memcpy(s->pieces, eng->pieces, sizeof(eng->pieces));
    s->piece_count = eng->piece_count;
    s->current_turn = eng->current_turn;
    s->turn_number = eng->turn_number;
    s->ply_count = eng->ply_count;
    s->plies_without_capture = eng->plies_without_capture;
    s->status = eng->status;
    s->winner = eng->winner;
    s->is_draw = eng->is_draw;
    s->in_check_faction = eng->in_check_faction;
    s->fury[0] = eng->fury[0]; s->fury[1] = eng->fury[1];
    s->overdrive_armed = eng->overdrive_armed;
    memcpy(s->relics, eng->relics, sizeof(eng->relics));
    memcpy(s->portals, eng->portals, sizeof(eng->portals));
    s->blessing_mask[0] = eng->blessing_mask[0]; s->blessing_mask[1] = eng->blessing_mask[1];
    s->drafted_turn_mask[0] = eng->drafted_turn_mask[0]; s->drafted_turn_mask[1] = eng->drafted_turn_mask[1];
    s->active_q[0] = eng->active_q[0]; s->active_q[1] = eng->active_q[1];
    s->active_w[0] = eng->active_w[0]; s->active_w[1] = eng->active_w[1];
    s->reroll_used_turn[0] = eng->reroll_used_turn[0]; s->reroll_used_turn[1] = eng->reroll_used_turn[1];
    s->streak_count[0] = eng->streak_count[0]; s->streak_count[1] = eng->streak_count[1];
    s->streak_last_ply[0] = eng->streak_last_ply[0]; s->streak_last_ply[1] = eng->streak_last_ply[1];
    s->stats[0] = eng->stats[0]; s->stats[1] = eng->stats[1];
    s->has_last_move = eng->has_last_move;
    s->last_move = eng->last_move;
}

int logic_undo_moves(GameEngine *eng, int steps) {
    int undone = 0;
    while (steps > 0 && eng->snapshot_count > 0) {
        GameSnapshot *s = &eng->snapshots[--eng->snapshot_count];
        if (eng->history_count > 0 && s->ply_count < eng->ply_count) eng->history_count--;
        memcpy(eng->pieces, s->pieces, sizeof(eng->pieces));
        eng->piece_count = s->piece_count;
        rebuild_grid(eng);
        eng->current_turn = s->current_turn;
        eng->turn_number = s->turn_number;
        eng->ply_count = s->ply_count;
        eng->plies_without_capture = s->plies_without_capture;
        eng->status = s->status;
        eng->winner = s->winner;
        eng->is_draw = s->is_draw;
        eng->in_check_faction = s->in_check_faction;
        eng->fury[0] = s->fury[0]; eng->fury[1] = s->fury[1];
        eng->overdrive_armed = s->overdrive_armed;
        memcpy(eng->relics, s->relics, sizeof(eng->relics));
        memcpy(eng->portals, s->portals, sizeof(eng->portals));
        eng->blessing_mask[0] = s->blessing_mask[0]; eng->blessing_mask[1] = s->blessing_mask[1];
        eng->drafted_turn_mask[0] = s->drafted_turn_mask[0]; eng->drafted_turn_mask[1] = s->drafted_turn_mask[1];
        eng->active_q[0] = s->active_q[0]; eng->active_q[1] = s->active_q[1];
        eng->active_w[0] = s->active_w[0]; eng->active_w[1] = s->active_w[1];
        eng->reroll_used_turn[0] = s->reroll_used_turn[0]; eng->reroll_used_turn[1] = s->reroll_used_turn[1];
        eng->streak_count[0] = s->streak_count[0]; eng->streak_count[1] = s->streak_count[1];
        eng->streak_last_ply[0] = s->streak_last_ply[0]; eng->streak_last_ply[1] = s->streak_last_ply[1];
        eng->stats[0] = s->stats[0]; eng->stats[1] = s->stats[1];
        eng->has_last_move = s->has_last_move;
        eng->last_move = s->last_move;
        eng->ended_ms = 0;
        steps--;
        undone++;
    }
    return undone;
}

void logic_format_notation(const GameEngine *eng, const Move *m, bool shield_blocked, char *buf, int buf_size) {
    const Piece *p = &eng->pieces[m->piece_id];
    const char *pname = logic_get_piece_char(p->type, p->faction);
    const char **cols = (p->faction == FACTION_RED) ? CN_COL_RED : CN_COL_BLK;
    const char *fc = cols[m->from_x];
    const char *tc = cols[m->to_x];
    char act[24];
    if (m->from_y == m->to_y) {
        snprintf(act, sizeof(act), "平%s", tc);
    } else {
        bool fwd = (p->faction == FACTION_RED) ? (m->to_y < m->from_y) : (m->to_y > m->from_y);
        int dy = abs(m->to_y - m->from_y);
        const char *dw = fwd ? "進" : "退";
        if ((p->type == PIECE_R || p->type == PIECE_C || p->type == PIECE_P || p->type == PIECE_K) && m->from_x == m->to_x) {
            snprintf(act, sizeof(act), "%s%s", dw, (dy >= 0 && dy <= 9) ? CN_STEP[dy] : "一");
        } else {
            snprintf(act, sizeof(act), "%s%s", dw, tc);
        }
    }
    if (shield_blocked && m->captured_id >= 0) {
        const Piece *c = &eng->pieces[m->captured_id];
        snprintf(buf, buf_size, "%s%s%s(破%s盾)", pname, fc, act, logic_get_piece_char(c->type, c->faction));
    } else if (m->captured_id >= 0) {
        const Piece *c = &eng->pieces[m->captured_id];
        snprintf(buf, buf_size, "%s%s%s ×%s", pname, fc, act, logic_get_piece_char(c->type, c->faction));
    } else {
        snprintf(buf, buf_size, "%s%s%s", pname, fc, act);
    }
}

static void tick_frozen(GameEngine *eng, Faction f) {
    for (int i = 0; i < eng->piece_count; i++) {
        if (eng->pieces[i].alive && eng->pieces[i].faction == f && eng->pieces[i].frozen_turns > 0) {
            eng->pieces[i].frozen_turns--;
        }
    }
}

bool logic_commit_move(GameEngine *eng, const Move *move, CommittedMove *out_committed) {
    if (eng->status != STATUS_PLAYING) return false;
    if (move->piece_id < 0 || move->piece_id >= eng->piece_count) return false;
    Piece *p = &eng->pieces[move->piece_id];
    if (!p->alive || p->faction != eng->current_turn) return false;

    push_snapshot(eng);
    Piece *cap = (move->captured_id >= 0) ? &eng->pieces[move->captured_id] : NULL;
    Faction f = p->faction;
    Faction opp = logic_opponent(f);
    GameStats *st = &eng->stats[f];

    CommittedMove cm;
    memset(&cm, 0, sizeof(cm));
    cm.move = *move;
    cm.shield_broken_target_id = -1;
    cm.telefrag_id = -1;
    cm.splash_frozen_id = -1;

    /* 1. 聖盾擋殺反彈 */
    if (eng->enable_arcade_rules && cap && cap->shielded) {
        cap->shielded = false;
        st->moves++;
        add_fury(eng, f, 16);
        add_fury(eng, opp, 14);
        eng->ply_count++;
        logic_format_notation(eng, move, true, cm.notation, sizeof(cm.notation));
        bool extra = eng->overdrive_armed;
        eng->overdrive_armed = false;
        tick_frozen(eng, f);
        Faction next_f = extra ? f : opp;
        if (next_f == FACTION_RED && !extra) eng->turn_number++;
        eng->current_turn = next_f;

        cm.move.captured_id = -1;
        cm.blocked_by_shield = true;
        cm.shield_broken_target_id = cap->id;
        cm.extra_turn_granted = extra;
        cm.turn_number = eng->turn_number;
        cm.ply = eng->ply_count;

        eng->has_last_move = true;
        eng->last_move = cm;
        if (eng->history_count < MAX_HISTORY) eng->history[eng->history_count++] = cm;
        update_check_state(eng);
        if (out_committed) *out_committed = cm;
        return true;
    }

    /* 2. 正常移動與擊殺 */
    logic_format_notation(eng, move, false, cm.notation, sizeof(cm.notation));
    eng->grid[p->y][p->x] = -1;
    if (cap) {
        cap->alive = false;
        cap->frozen_turns = 0;
    }
    p->x = move->to_x;
    p->y = move->to_y;
    p->move_count++;
    if (cap) p->captures++;
    eng->grid[p->y][p->x] = p->id;
    st->moves++;
    if (move->is_cannon_leap) st->cannon_leaps++;

    if (cap) {
        st->captures++;
        if (cap->type == PIECE_R || cap->type == PIECE_C || cap->type == PIECE_N) st->major_captures++;
        eng->plies_without_capture = 0;
        add_fury(eng, f, 25);
        add_fury(eng, opp, 18);
        if (logic_has_blessing(eng, f, BLESS_BLOODLUST_ASCEND)) add_fury(eng, f, 15);
        if (p->type == PIECE_C && logic_has_blessing(eng, f, BLESS_DRAGON_OVERDRIVE)) add_fury(eng, f, 25);

        /* 英雄擊殺升級進化 (Lv.1 → Lv.2 覺醒 → Lv.3 無雙霸主) */
        if (eng->enable_arcade_rules && p->type != PIECE_K) {
            if (p->captures == 1 && p->level < 2) {
                p->level = 2;
                p->awakened = true;
                if (logic_has_blessing(eng, f, BLESS_BLOODLUST_ASCEND)) p->shielded = true;
                cm.evolved_to_level = 2;
            } else if (p->captures >= 2 && p->level < 3) {
                p->level = 3;
                p->awakened = true;
                p->shielded = true;
                cm.evolved_to_level = 3;
            }
        }

        /* 震盪冰裂天賦：隨機冰封鄰近 1 敵 */
        if (logic_has_blessing(eng, f, BLESS_SPLASH_FROST)) {
            int adj[8], an = 0;
            for (int i = 0; i < eng->piece_count; i++) {
                Piece *e = &eng->pieces[i];
                if (e->alive && e->faction == opp && e->type != PIECE_K && e->frozen_turns == 0 &&
                    abs(e->x - p->x) <= 1 && abs(e->y - p->y) <= 1) {
                    adj[an++] = i;
                }
            }
            if (an > 0) {
                int vid = adj[rand() % an];
                eng->pieces[vid].frozen_turns = 1;
                cm.splash_frozen_id = vid;
            }
        }

        /* 連殺判定 */
        if (eng->ply_count - eng->streak_last_ply[f] <= 4) eng->streak_count[f]++;
        else eng->streak_count[f] = 1;
        eng->streak_last_ply[f] = eng->ply_count;
        cm.streak_count = eng->streak_count[f];
        if (cm.streak_count > st->max_streak) st->max_streak = cm.streak_count;
        if (cm.streak_count >= 2) add_fury(eng, f, 15);
    } else {
        eng->plies_without_capture++;
        add_fury(eng, f, 12);
    }

    /* 3. 3D 雙向空間傳送門瞬移 (含 Telefrag!) */
    if (eng->enable_arcade_rules && (!cap || cap->type != PIECE_K)) {
        int ep_idx = logic_get_portal_at(eng, p->x, p->y);
        if (ep_idx >= 0) {
            int out_idx = 1 - ep_idx;
            if (eng->portals[out_idx].active) {
                int ex = eng->portals[out_idx].x, ey = eng->portals[out_idx].y;
                int occ_id = eng->grid[ey][ex];
                bool can_tf = (occ_id >= 0 && eng->pieces[occ_id].faction != f &&
                               eng->pieces[occ_id].type != PIECE_K && !eng->pieces[occ_id].shielded);
                if (occ_id == -1 || can_tf) {
                    int px = p->x, py = p->y;
                    eng->grid[py][px] = -1;
                    if (can_tf) eng->pieces[occ_id].alive = false;
                    p->x = ex; p->y = ey;
                    eng->grid[ey][ex] = p->id;
                    if (logic_is_king_in_check(eng, f)) {
                        eng->grid[ey][ex] = can_tf ? occ_id : -1;
                        if (can_tf) eng->pieces[occ_id].alive = true;
                        p->x = px; p->y = py;
                        eng->grid[py][px] = p->id;
                    } else {
                        st->portals_used++;
                        if (can_tf) {
                            st->captures++;
                            add_fury(eng, f, 20);
                        }
                        if (logic_has_blessing(eng, f, BLESS_PORTAL_MASTER)) {
                            add_fury(eng, f, 25);
                            p->shielded = true;
                        }
                        cm.portal_warped = true;
                        cm.warp_from_x = px; cm.warp_from_y = py;
                        cm.warp_to_x = ex; cm.warp_to_y = ey;
                        cm.telefrag_id = can_tf ? occ_id : -1;
                    }
                }
            }
        }
    }

    /* 4. 搶奪中路元素神符 */
    bool relic_extra = false;
    if (eng->enable_arcade_rules) {
        int r_idx = logic_get_relic_at(eng, p->x, p->y);
        if (r_idx >= 0) {
            RelicType rt = eng->relics[r_idx].type;
            eng->relics[r_idx].active = false;
            st->relics_picked++;
            cm.picked_relic = true;
            cm.picked_relic_type = rt;
            if (rt == RELIC_FURY) add_fury(eng, f, 45);
            else if (rt == RELIC_SHIELD) p->shielded = true;
            else if (rt == RELIC_SWIFT) relic_extra = true;
            else if (rt == RELIC_ASCEND) { p->awakened = true; if (p->level < 2) p->level = 2; }
        }
    }

    eng->ply_count++;
    bool was_od = eng->overdrive_armed;
    bool granted_extra = was_od || relic_extra;
    eng->overdrive_armed = false;

    if (eng->enable_arcade_rules && eng->ply_count % 3 == 0 && count_active_relics(eng) < 2) {
        spawn_relics(eng, 2);
    }

    /* 5. 勝負判定 */
    if (cap && cap->type == PIECE_K) {
        eng->status = STATUS_KING_CAPTURED;
        eng->winner = f;
        snprintf(eng->win_reason, sizeof(eng->win_reason), "長驅直入，斬將奪帥！");
        eng->ended_ms = now_ms();
        eng->in_check_faction = FACTION_NONE;
    } else {
        bool opp_check = logic_is_king_in_check(eng, opp);
        cm.delivered_check = opp_check;
        if (opp_check) {
            st->checks++;
            add_fury(eng, f, 15);
            eng->in_check_faction = opp;
        } else {
            eng->in_check_faction = FACTION_NONE;
        }

        if (granted_extra && !opp_check) {
            cm.extra_turn_granted = true;
            eng->current_turn = f;
        } else {
            if (was_od && opp_check) add_fury(eng, f, logic_get_skill_cost(eng, f, SKILL_OVERDRIVE));
            tick_frozen(eng, f);
            eng->current_turn = opp;
            if (opp == FACTION_RED) eng->turn_number++;

            Move opp_moves[8];
            int om = logic_get_all_legal_moves(eng, opp, opp_moves, 8);
            if (om == 0) {
                eng->status = opp_check ? STATUS_CHECKMATE : STATUS_STALEMATE;
                eng->winner = f;
                snprintf(eng->win_reason, sizeof(eng->win_reason), "%s",
                         opp_check ? "神機絕殺・無路可逃！" : "重圍困斃・大獲全勝！");
                eng->ended_ms = now_ms();
            } else if (eng->plies_without_capture >= 120) {
                eng->status = STATUS_DRAW;
                eng->winner = FACTION_NONE;
                eng->is_draw = true;
                snprintf(eng->win_reason, sizeof(eng->win_reason), "六十回合未見勝負，雙方休戰和局");
                eng->ended_ms = now_ms();
            }
        }
    }

    cm.turn_number = eng->turn_number;
    cm.ply = eng->ply_count;
    eng->has_last_move = true;
    eng->last_move = cm;
    if (eng->history_count < MAX_HISTORY) eng->history[eng->history_count++] = cm;
    if (out_committed) *out_committed = cm;
    return true;
}

void logic_resign(GameEngine *eng, Faction f) {
    if (eng->status != STATUS_PLAYING) return;
    eng->status = STATUS_RESIGNED;
    eng->winner = logic_opponent(f);
    snprintf(eng->win_reason, sizeof(eng->win_reason), "%s",
             f == FACTION_RED ? "紅方主動鳴金認輸" : "黑方主動鳴金認輸");
    eng->ended_ms = now_ms();
}

/* ================= 14 招動態輪換奧義技能實作 ================= */

SkillId logic_get_slot_skill(const GameEngine *eng, Faction f, int slot) {
    if (f == FACTION_NONE) f = FACTION_RED;
    return slot == 0 ? eng->active_q[f] : eng->active_w[f];
}

static void rotate_slot(GameEngine *eng, Faction f, int slot) {
    const SkillId q_pool[4] = { SKILL_OVERDRIVE, SKILL_BLINK_STEP, SKILL_BATTLE_CRY, SKILL_SHOCK_PUSH };
    const SkillId w_pool[4] = { SKILL_SHIELD, SKILL_GRAVITY_BIND, SKILL_SUMMON_PORTAL, SKILL_RELIC_RAIN };
    const SkillId *pool = (slot == 0) ? q_pool : w_pool;
    SkillId cur = (slot == 0) ? eng->active_q[f] : eng->active_w[f];
    SkillId others[3];
    int on = 0;
    for (int i = 0; i < 4; i++) if (pool[i] != cur) others[on++] = pool[i];
    SkillId next = others[rand() % on];
    if (slot == 0) eng->active_q[f] = next;
    else eng->active_w[f] = next;
}

bool logic_can_free_reroll(const GameEngine *eng, Faction f) {
    if (f == FACTION_NONE) return false;
    return eng->reroll_used_turn[f] != eng->turn_number;
}

SkillCastResult logic_reroll_loadout(GameEngine *eng, Faction f) {
    SkillCastResult r;
    memset(&r, 0, sizeof(r));
    r.skill = SKILL_REROLL;
    r.faction = f;
    if (!eng->enable_arcade_rules || eng->status != STATUS_PLAYING || f != eng->current_turn) return r;
    bool is_free = logic_can_free_reroll(eng, f);
    int cost = is_free ? 0 : 10;
    if (eng->fury[f] < cost) {
        snprintf(r.reason, sizeof(r.reason), "戰意不足 10 點，下回合可免費換招！");
        return r;
    }
    eng->fury[f] -= cost;
    eng->reroll_used_turn[f] = eng->turn_number;
    rotate_slot(eng, f, 0);
    rotate_slot(eng, f, 1);
    r.ok = true;
    return r;
}

SkillCastResult logic_cast_slot_skill(GameEngine *eng, Faction f, int slot, int target_id, int tx, int ty) {
    SkillCastResult r;
    memset(&r, 0, sizeof(r));
    r.faction = f;
    r.target_id = target_id;
    if (!eng->enable_arcade_rules || eng->status != STATUS_PLAYING || f != eng->current_turn) return r;

    SkillId sid = logic_get_slot_skill(eng, f, slot);
    r.skill = sid;
    int cost = logic_get_skill_cost(eng, f, sid);
    if (eng->fury[f] < cost) return r;

    if (sid == SKILL_OVERDRIVE) {
        if (eng->overdrive_armed) return r;
        push_snapshot(eng);
        eng->fury[f] -= cost;
        eng->overdrive_armed = true;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_SHIELD) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction != f || t->shielded) return r;
        push_snapshot(eng);
        eng->fury[f] -= cost;
        t->shielded = true;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_BLINK_STEP) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *p = &eng->pieces[target_id];
        if (!p->alive || p->faction != f || p->type == PIECE_K) return r;
        if (!logic_in_bounds(tx, ty) || eng->grid[ty][tx] != -1) return r;
        if (abs(tx - p->x) > 2 || abs(ty - p->y) > 2) return r;
        push_snapshot(eng);
        r.from_x = p->x; r.from_y = p->y;
        r.to_x = tx; r.to_y = ty;
        eng->grid[p->y][p->x] = -1;
        p->x = tx; p->y = ty;
        eng->grid[ty][tx] = p->id;
        if (logic_is_king_in_check(eng, f)) {
            logic_undo_moves(eng, 1);
            snprintf(r.reason, sizeof(r.reason), "閃現後會使己方主帥陷入將軍風險！");
            return r;
        }
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_BATTLE_CRY) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction != f || t->type == PIECE_K) return r;
        if (t->level >= 3 && t->shielded) {
            snprintf(r.reason, sizeof(r.reason), "該英雄已達 Lv.3 無雙霸主顛峰！");
            return r;
        }
        push_snapshot(eng);
        eng->fury[f] -= cost;
        if (t->level < 3) t->level++;
        t->awakened = true;
        if (t->level >= 3) t->shielded = true;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        r.new_level = t->level;
        r.ok = true;
        return r;
    }
    if (sid == SKILL_SHOCK_PUSH) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction == f || t->type == PIECE_K) return r;
        int push_dy = (f == FACTION_RED) ? -1 : 1;
        int nx = t->x, ny = t->y + push_dy;
        bool was_check = logic_is_king_in_check(eng, f);
        push_snapshot(eng);
        r.from_x = t->x; r.from_y = t->y;
        r.broke_shield = t->shielded;
        t->shielded = false;
        if (logic_in_bounds(nx, ny) && eng->grid[ny][nx] == -1) {
            eng->grid[t->y][t->x] = -1;
            t->y = ny;
            eng->grid[ny][nx] = t->id;
            if ((!was_check && logic_is_king_in_check(eng, f)) || logic_are_kings_facing(eng)) {
                logic_undo_moves(eng, 1);
                snprintf(r.reason, sizeof(r.reason), "擊退該敵將將觸發「王不見王」或將軍禁手！");
                return r;
            }
        } else {
            if (t->frozen_turns < 1) t->frozen_turns = 1;
            r.stunned = true;
        }
        r.to_x = t->x; r.to_y = t->y;
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_GRAVITY_BIND) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction == f || t->type == PIECE_K) return r;
        push_snapshot(eng);
        eng->fury[f] -= cost;
        if (t->frozen_turns < 1) t->frozen_turns = 1;
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_SUMMON_PORTAL) {
        push_snapshot(eng);
        eng->fury[f] -= cost;
        spawn_portals(eng);
        add_fury(eng, f, 10);
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        r.ok = true;
        return r;
    }
    if (sid == SKILL_RELIC_RAIN) {
        push_snapshot(eng);
        eng->fury[f] -= cost;
        spawn_relics(eng, count_active_relics(eng) + 2);
        eng->stats[f].skills_used++;
        rotate_slot(eng, f, slot);
        r.ok = true;
        return r;
    }
    return r;
}

SkillCastResult logic_cast_map_ultimate(GameEngine *eng, Faction f, int target_id, int piece_b_id, int tx, int ty) {
    SkillCastResult r;
    memset(&r, 0, sizeof(r));
    r.faction = f;
    r.target_id = target_id;
    r.piece_a_id = target_id;
    r.piece_b_id = piece_b_id;
    if (!eng->enable_arcade_rules || eng->status != STATUS_PLAYING || f != eng->current_turn) return r;

    SkillId ult = logic_get_map_ultimate(eng->map_id);
    r.skill = ult;
    int cost = logic_get_skill_cost(eng, f, ult);
    if (eng->fury[f] < cost) return r;
    Faction opp = logic_opponent(f);

    if (ult == SKILL_MAGMA_METEOR) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction == f || t->type == PIECE_K) return r;
        bool was_chk = logic_is_king_in_check(eng, f);
        push_snapshot(eng);
        if (t->shielded) {
            t->shielded = false;
            r.broke_shield = true;
        } else {
            t->alive = false;
            eng->grid[t->y][t->x] = -1;
            if ((!was_chk && logic_is_king_in_check(eng, f)) || logic_are_kings_facing(eng)) {
                logic_undo_moves(eng, 1);
                snprintf(r.reason, sizeof(r.reason), "轟毀該單位將觸發「王不見王」或將軍禁手！");
                return r;
            }
            eng->stats[f].captures++;
            add_fury(eng, opp, 18);
        }
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (ult == SKILL_ICE_FREEZE) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction == f || t->type == PIECE_K) return r;
        push_snapshot(eng);
        eng->fury[f] -= cost;
        t->frozen_turns = 2;
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (ult == SKILL_THUNDER_SWAP) {
        if (target_id < 0 || piece_b_id < 0 || target_id == piece_b_id) return r;
        Piece *a = &eng->pieces[target_id], *b = &eng->pieces[piece_b_id];
        if (!a->alive || !b->alive || a->faction != f || b->faction != f || a->type == PIECE_K || b->type == PIECE_K) return r;
        push_snapshot(eng);
        int ax = a->x, ay = a->y, bx = b->x, by = b->y;
        eng->grid[ay][ax] = b->id; eng->grid[by][bx] = a->id;
        a->x = bx; a->y = by; b->x = ax; b->y = ay;
        if (logic_is_king_in_check(eng, f)) {
            logic_undo_moves(eng, 1);
            snprintf(r.reason, sizeof(r.reason), "換位後會使己方主帥暴露於將軍風險！");
            return r;
        }
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (ult == SKILL_FOREST_REVIVE) {
        if (!logic_in_bounds(tx, ty) || !logic_is_home_side(ty, f) || eng->grid[ty][tx] != -1) return r;
        int best_id = -1, best_val = -1;
        for (int i = 0; i < eng->piece_count; i++) {
            Piece *p = &eng->pieces[i];
            if (!p->alive && p->faction == f && p->type != PIECE_K) {
                int v = logic_get_piece_type_info(p->type)->value;
                if (v > best_val) { best_val = v; best_id = i; }
            }
        }
        if (best_id < 0) {
            snprintf(r.reason, sizeof(r.reason), "目前尚無陣亡友軍可供復活！");
            return r;
        }
        bool was_chk = logic_is_king_in_check(eng, f);
        push_snapshot(eng);
        Piece *rev = &eng->pieces[best_id];
        rev->alive = true; rev->x = tx; rev->y = ty;
        rev->shielded = true; rev->frozen_turns = 0;
        eng->grid[ty][tx] = rev->id;
        if (!was_chk && logic_is_king_in_check(eng, f)) {
            logic_undo_moves(eng, 1);
            snprintf(r.reason, sizeof(r.reason), "於此格復甦會為敵方炮架橋造成將軍！");
            return r;
        }
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.target_id = best_id;
        r.to_x = tx; r.to_y = ty;
        r.ok = true;
        return r;
    }
    if (ult == SKILL_OCEAN_TSUNAMI) {
        int col = (target_id >= 0 && target_id < eng->piece_count) ? eng->pieces[target_id].x : tx;
        if (col < 0 || col >= BOARD_COLS) return r;
        int ids[BOARD_ROWS], cnt = 0;
        for (int i = 0; i < eng->piece_count; i++) {
            Piece *e = &eng->pieces[i];
            if (e->alive && e->faction == opp && e->type != PIECE_K && e->x == col) ids[cnt++] = i;
        }
        if (cnt == 0) {
            snprintf(r.reason, sizeof(r.reason), "該縱列沒有敵方非主帥目標！");
            return r;
        }
        int push_dy = (f == FACTION_RED) ? -1 : 1;
        /* 依推向底線順序排序，避免互撞 */
        for (int i = 0; i < cnt - 1; i++) {
            for (int j = i + 1; j < cnt; j++) {
                bool swap = (push_dy < 0) ? (eng->pieces[ids[j]].y < eng->pieces[ids[i]].y)
                                          : (eng->pieces[ids[j]].y > eng->pieces[ids[i]].y);
                if (swap) { int tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp; }
            }
        }
        bool was_chk = logic_is_king_in_check(eng, f);
        push_snapshot(eng);
        r.col_x = col;
        r.affected_count = cnt;
        for (int i = 0; i < cnt; i++) {
            Piece *e = &eng->pieces[ids[i]];
            r.affected_ids[i] = e->id;
            r.affected_from_y[i] = e->y;
            e->shielded = false;
            int ny = e->y + push_dy;
            if (logic_in_bounds(col, ny) && eng->grid[ny][col] == -1) {
                eng->grid[e->y][col] = -1;
                e->y = ny;
                eng->grid[ny][col] = e->id;
            }
            r.affected_to_y[i] = e->y;
        }
        Piece *lead = &eng->pieces[ids[cnt - 1]];
        if (lead->frozen_turns < 1) lead->frozen_turns = 1;
        r.target_id = lead->id;

        if ((!was_chk && logic_is_king_in_check(eng, f)) || logic_are_kings_facing(eng)) {
            logic_undo_moves(eng, 1);
            snprintf(r.reason, sizeof(r.reason), "海嘯擊退將觸發「王不見王」或將軍禁手！");
            return r;
        }
        eng->fury[f] -= cost;
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.ok = true;
        return r;
    }
    if (ult == SKILL_COSMOS_SINGULARITY) {
        if (target_id < 0 || target_id >= eng->piece_count) return r;
        Piece *t = &eng->pieces[target_id];
        if (!t->alive || t->faction == f || t->type == PIECE_K) return r;
        push_snapshot(eng);
        int cnt = 0;
        for (int i = 0; i < eng->piece_count; i++) {
            Piece *e = &eng->pieces[i];
            if (e->alive && e->faction == opp && e->type != PIECE_K &&
                abs(e->x - t->x) <= 1 && abs(e->y - t->y) <= 1) {
                e->shielded = false;
                if (e->frozen_turns < 1) e->frozen_turns = 1;
                if (cnt < BOARD_ROWS) r.affected_ids[cnt] = e->id;
                cnt++;
            }
        }
        eng->fury[f] -= cost;
        add_fury(eng, opp, -20);
        add_fury(eng, f, 15);
        eng->stats[f].skills_used++;
        update_check_state(eng);
        r.affected_count = cnt;
        r.to_x = t->x; r.to_y = t->y;
        r.ok = true;
        return r;
    }
    return r;
}

/* ================= Roguelite 三選一天賦卡牌 ================= */

bool logic_should_offer_draft(const GameEngine *eng, Faction f) {
    if (!eng->enable_arcade_rules || eng->status != STATUS_PLAYING || f == FACTION_NONE) return false;
    int t = eng->turn_number;
    bool hit = (eng->board_mode == BOARD_STANDARD) ? (t == 2 || t == 6 || t == 10) : (t == 1 || t == 5 || t == 9);
    if (!hit || t >= 31) return false;
    return (eng->drafted_turn_mask[f] & (1u << (unsigned)t)) == 0;
}

int logic_generate_draft(const GameEngine *eng, Faction f, BlessingId out_cards[3]) {
    BlessingId pool[BLESS_COUNT];
    int pn = 0;
    for (int i = 0; i < BLESS_COUNT; i++) {
        if (g_blessings[i].repeatable || !logic_has_blessing(eng, f, (BlessingId)i)) {
            pool[pn++] = (BlessingId)i;
        }
    }
    for (int i = pn - 1; i > 0; i--) {
        int j = rand() % (i + 1);
        BlessingId tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    int n = pn < 3 ? pn : 3;
    for (int i = 0; i < n; i++) out_cards[i] = pool[i];
    return n;
}

bool logic_apply_blessing(GameEngine *eng, Faction f, BlessingId card_id, bool mark_turn) {
    if (!eng->enable_arcade_rules || (int)card_id < 0 || card_id >= BLESS_COUNT) return false;
    if (mark_turn && eng->turn_number < 31) {
        eng->drafted_turn_mask[f] |= (1u << (unsigned)eng->turn_number);
    }
    eng->blessing_mask[f] |= (1u << (unsigned)card_id);

    if (card_id == BLESS_FORTRESS_AEGIS) {
        int granted = 0;
        for (int pass = 0; pass < 2 && granted < 2; pass++) {
            int best = -1, bv = -1;
            for (int i = 0; i < eng->piece_count; i++) {
                Piece *p = &eng->pieces[i];
                if (p->alive && p->faction == f && !p->shielded) {
                    int v = logic_get_piece_type_info(p->type)->value;
                    if (v > bv) { bv = v; best = i; }
                }
            }
            if (best >= 0) { eng->pieces[best].shielded = true; granted++; }
        }
    } else if (card_id == BLESS_FURY_SURGE) {
        add_fury(eng, f, 55);
    } else if (card_id == BLESS_PORTAL_MASTER) {
        spawn_portals(eng);
        add_fury(eng, f, 15);
    }
    update_check_state(eng);
    return true;
}

SettlementReport logic_get_settlement_report(const GameEngine *eng, Faction perspective) {
    SettlementReport r;
    memset(&r, 0, sizeof(r));
    uint64_t end_ms = eng->ended_ms ? eng->ended_ms : now_ms();
    int dur = (int)((end_ms - eng->started_ms) / 1000ULL);
    if (dur < 1) dur = 1;

    r.winner = eng->winner;
    r.perspective = perspective;
    r.is_draw = eng->is_draw || (eng->status == STATUS_DRAW);
    r.player_won = !r.is_draw && (eng->winner == perspective);
    r.status = eng->status;
    snprintf(r.win_reason, sizeof(r.win_reason), "%s", eng->win_reason[0] ? eng->win_reason : "對局結束");
    r.map_id = eng->map_id;
    r.turn_number = eng->turn_number;
    r.duration_sec = dur;
    r.my_stats = eng->stats[perspective];

    int mvp = -1, best_sc = -1;
    int material = 0;
    for (int i = 0; i < eng->piece_count; i++) {
        const Piece *p = &eng->pieces[i];
        if (p->faction != perspective) continue;
        if (p->alive && p->type != PIECE_K) material += logic_get_piece_type_info(p->type)->value;
        int sc = p->captures * 55 + p->move_count * 4 + (p->awakened ? 40 : 0) + (p->alive ? 12 : 0);
        if (sc > best_sc) { best_sc = sc; mvp = i; }
    }
    r.mvp_piece_id = mvp;

    GameStats st = r.my_stats;
    int score = r.player_won ? 1200 : r.is_draw ? 550 : 200;
    score += st.captures * 130 + st.major_captures * 140 + st.cannon_leaps * 120 + st.checks * 90;
    score += st.skills_used * 110 + st.relics_picked * 100 + st.max_streak * 150 + (int)(material * 0.16f);
    r.score = score;
    r.rank = (r.player_won && score >= 2500) ? 'S' : (r.player_won && score >= 1800) ? 'A' : (r.player_won || score >= 1100) ? 'B' : 'C';

    int bc = 0;
    if (r.player_won && r.rank == 'S') { r.badge_titles[bc] = "萬象棋聖"; r.badge_descs[bc++] = "以 S 級傳奇戰績稱霸元素神域"; }
    if (st.max_streak >= 2)            { r.badge_titles[bc] = "連斬無雙"; r.badge_descs[bc++] = "單局創下連續擊殺賞金紀錄"; }
    if (st.skills_used >= 2)           { r.badge_titles[bc] = "奧義大師"; r.badge_descs[bc++] = "靈活施展動態輪換元素大招"; }
    if (st.relics_picked >= 2)         { r.badge_titles[bc] = "神符獵手"; r.badge_descs[bc++] = "成功搶奪多枚戰場元素神符"; }
    if (st.portals_used >= 1)          { r.badge_titles[bc] = "空間奇兵"; r.badge_descs[bc++] = "善用 3D 空間傳送門發動奇襲"; }
    if (bc == 0)                       { r.badge_titles[bc] = "初戰神域"; r.badge_descs[bc++] = "完成一場純 C 4D 元素象棋對局"; }
    r.badge_count = bc;

    if (r.is_draw) r.ending_key = 3;
    else if (r.player_won) r.ending_key = (r.rank == 'S') ? 0 : (perspective == FACTION_RED ? 1 : 2);
    else r.ending_key = 4;
    return r;
}
