/* ==========================================================================
 * 遊戲邏輯分支：純 C 語言共用核心資料結構 (game_types.h)
 * 供四大分支 (logic/c, art/c, audio/c, story/c) 與 main.c 共同引用
 * ========================================================================== */
#ifndef CHRONO_GAME_TYPES_H
#define CHRONO_GAME_TYPES_H

#include <stdbool.h>
#include <stdint.h>

#define BOARD_COLS 9
#define BOARD_ROWS 10
#define MAX_PIECES 32
#define MAX_LEGAL_MOVES 160
#define MAX_HISTORY 256
#define MAX_SNAPSHOTS 64
#define MAX_RELICS 4
#define MAX_PORTALS 2
#define MAX_BLESSINGS 8

typedef enum {
    FACTION_RED = 0,
    FACTION_BLACK = 1,
    FACTION_NONE = 2
} Faction;

typedef enum {
    PIECE_K = 0, /* 帥 / 將 */
    PIECE_A = 1, /* 仕 / 士 */
    PIECE_B = 2, /* 相 / 象 */
    PIECE_N = 3, /* 傌 / 馬 */
    PIECE_R = 4, /* 俥 / 車 */
    PIECE_C = 5, /* 炮 / 砲 */
    PIECE_P = 6, /* 兵 / 卒 */
    PIECE_TYPE_COUNT = 7
} PieceType;

typedef enum {
    MAP_MAGMA = 0,   /* 🔥 熾焰熔岩煉獄 */
    MAP_ICE = 1,     /* ❄️ 極境寒冰聖域 */
    MAP_THUNDER = 2, /* ⚡ 紫雷天宮星穹 */
    MAP_FOREST = 3,  /* 🌿 翡翠靈森秘境 */
    MAP_OCEAN = 4,   /* 🌊 滄溟深海龍宮 */
    MAP_COSMOS = 5,  /* 🌌 星辰虛空神殿 */
    MAP_COUNT = 6
} MapId;

typedef enum {
    BOARD_STANDARD = 0,
    BOARD_RAPID_CLASH = 1,
    BOARD_CLASSIC_ENDGAME = 2,
    BOARD_MODE_COUNT = 3
} BoardMode;

typedef enum {
    VS_AI = 0,
    VS_LOCAL = 1,
    VS_CAMPAIGN = 2
} VsMode;

typedef enum {
    DIFF_NOVICE = 0,
    DIFF_MASTER = 1,
    DIFF_GRANDMASTER = 2
} AiDifficulty;

typedef enum {
    FP_FULL = 0,
    FP_FAST = 1,
    FP_CAPTURE_ONLY = 2,
    FP_OFF = 3
} FpCamMode;

typedef enum {
    STATUS_PLAYING = 0,
    STATUS_KING_CAPTURED = 1,
    STATUS_CHECKMATE = 2,
    STATUS_STALEMATE = 3,
    STATUS_DRAW = 4,
    STATUS_RESIGNED = 5
} GameStatus;

typedef enum {
    RELIC_FURY = 0,   /* 🔥 狂暴戰印 +45戰意 */
    RELIC_SHIELD = 1, /* 🛡️ 聖盾靈珠 護盾 */
    RELIC_SWIFT = 2,  /* ⚡ 疾風神靴 再動 */
    RELIC_ASCEND = 3, /* 👑 覺醒神印 斜步 */
    RELIC_TYPE_COUNT = 4
} RelicType;

/* 14 招主動動態輪換奧義技能 */
typedef enum {
    /* [Q] 突襲／機動輪換池 (4招) */
    SKILL_OVERDRIVE = 0,
    SKILL_BLINK_STEP = 1,
    SKILL_BATTLE_CRY = 2,
    SKILL_SHOCK_PUSH = 3,
    /* [W] 防禦／控場輪換池 (4招) */
    SKILL_SHIELD = 4,
    SKILL_GRAVITY_BIND = 5,
    SKILL_SUMMON_PORTAL = 6,
    SKILL_RELIC_RAIN = 7,
    /* [E] 六大神域專屬終極大招 (6招) */
    SKILL_MAGMA_METEOR = 8,
    SKILL_ICE_FREEZE = 9,
    SKILL_THUNDER_SWAP = 10,
    SKILL_FOREST_REVIVE = 11,
    SKILL_OCEAN_TSUNAMI = 12,
    SKILL_COSMOS_SINGULARITY = 13,
    SKILL_REROLL = 14,
    SKILL_COUNT = 15
} SkillId;

/* 8 張 Roguelite 三選一元素天賦卡牌 */
typedef enum {
    BLESS_PHANTOM_HORSE = 0,   /* 🐎 神馬破陣：無視蹩馬腿 */
    BLESS_VANGUARD_DASH = 1,   /* ⚔️ 先鋒疾行：兵卒前衝兩格與斜前突刺 */
    BLESS_BLOODLUST_ASCEND = 2,/* 👑 嗜血狂戰：首殺贈聖盾且殺敵+15戰意 */
    BLESS_SPLASH_FROST = 3,    /* ❄️ 震盪冰裂：殺敵冰封鄰近敵軍1回合 */
    BLESS_FORTRESS_AEGIS = 4,  /* 🛡️ 神域庇護：立刻贈予2名友軍聖盾 */
    BLESS_FURY_SURGE = 5,      /* 🔥 戰意狂湧：+55戰意且全技能減15費 */
    BLESS_PORTAL_MASTER = 6,   /* 🌀 空間主宰：重開傳送門且傳送+25戰意與聖盾 */
    BLESS_DRAGON_OVERDRIVE = 7,/* 🐉 龍息狂潮：巨龍(炮)解鎖斜走與吃子+25戰意 */
    BLESS_COUNT = 8
} BlessingId;

typedef struct {
    int id; /* 0..31 */
    PieceType type;
    Faction faction;
    int x;
    int y;
    bool alive;
    int level;         /* 1 = 初始, 2 = 覺醒英靈, 3 = 無雙霸主 */
    bool shielded;     /* 3D 元素聖盾 */
    int frozen_turns;  /* 極冰封凍 / 鎖鏈禁錮剩餘回合 */
    bool awakened;     /* 解鎖四方向斜步突襲 */
    int move_count;
    int captures;
} Piece;

typedef struct {
    int piece_id;
    PieceType piece_type;
    Faction faction;
    int from_x, from_y;
    int to_x, to_y;
    int captured_id;       /* -1 if none */
    PieceType captured_type;
    bool is_cannon_leap;
    int relic_index;       /* -1 if none */
} Move;

typedef struct {
    bool active;
    RelicType type;
    int x, y;
} Relic;

typedef struct {
    bool active;
    int id; /* 0 = A, 1 = B */
    int x, y;
} Portal;

typedef struct {
    Move move;
    bool blocked_by_shield;
    int shield_broken_target_id;
    bool picked_relic;
    RelicType picked_relic_type;
    bool portal_warped;
    int warp_from_x, warp_from_y;
    int warp_to_x, warp_to_y;
    int telefrag_id;       /* -1 if none */
    int evolved_to_level;  /* 0, 2, or 3 */
    int splash_frozen_id;  /* -1 if none */
    int streak_count;
    bool extra_turn_granted;
    bool delivered_check;
    int turn_number;
    int ply;
    char notation[64];
} CommittedMove;

typedef struct {
    int moves;
    int captures;
    int cannon_leaps;
    int checks;
    int major_captures;
    int skills_used;
    int relics_picked;
    int max_streak;
    int portals_used;
} GameStats;

typedef struct {
    bool ok;
    SkillId skill;
    Faction faction;
    int target_id;
    int piece_a_id;
    int piece_b_id;
    int from_x, from_y;
    int to_x, to_y;
    int col_x;
    bool broke_shield;
    bool stunned;
    int new_level;
    int affected_count;
    int affected_ids[BOARD_ROWS];
    int affected_from_y[BOARD_ROWS];
    int affected_to_y[BOARD_ROWS];
    char reason[128];
} SkillCastResult;

typedef struct {
    Piece pieces[MAX_PIECES];
    int piece_count;
    Faction current_turn;
    int turn_number;
    int ply_count;
    int plies_without_capture;
    GameStatus status;
    Faction winner;
    bool is_draw;
    Faction in_check_faction;
    int fury[2];
    bool overdrive_armed;
    Relic relics[MAX_RELICS];
    Portal portals[MAX_PORTALS];
    uint32_t blessing_mask[2];
    uint32_t drafted_turn_mask[2];
    SkillId active_q[2];
    SkillId active_w[2];
    int reroll_used_turn[2];
    int streak_count[2];
    int streak_last_ply[2];
    GameStats stats[2];
    bool has_last_move;
    CommittedMove last_move;
} GameSnapshot;

typedef struct {
    BoardMode board_mode;
    MapId map_id;
    Faction player_faction;
    VsMode vs_mode;
    bool enable_arcade_rules;

    Piece pieces[MAX_PIECES];
    int piece_count;
    int grid[BOARD_ROWS][BOARD_COLS]; /* piece_id or -1 */

    Faction current_turn;
    int turn_number;
    int ply_count;
    int plies_without_capture;
    GameStatus status;
    Faction winner;
    bool is_draw;
    char win_reason[128];
    Faction in_check_faction;

    uint64_t started_ms;
    uint64_t ended_ms;

    int fury[2];
    bool overdrive_armed;
    Relic relics[MAX_RELICS];
    Portal portals[MAX_PORTALS];
    uint32_t blessing_mask[2];
    uint32_t drafted_turn_mask[2];
    SkillId active_q[2];
    SkillId active_w[2];
    int reroll_used_turn[2];
    int streak_count[2];
    int streak_last_ply[2];
    GameStats stats[2];

    CommittedMove history[MAX_HISTORY];
    int history_count;
    bool has_last_move;
    CommittedMove last_move;

    GameSnapshot snapshots[MAX_SNAPSHOTS];
    int snapshot_count;
} GameEngine;

typedef struct {
    Faction winner;
    Faction perspective;
    bool player_won;
    bool is_draw;
    GameStatus status;
    char win_reason[128];
    MapId map_id;
    int turn_number;
    int duration_sec;
    int score;
    char rank; /* 'S', 'A', 'B', 'C' */
    GameStats my_stats;
    int mvp_piece_id;
    int badge_count;
    const char *badge_titles[6];
    const char *badge_descs[6];
    int ending_key; /* 0=true_sovereign, 1=red_victory, 2=black_victory, 3=draw_balance, 4=defeat */
} SettlementReport;

typedef struct {
    MapId id;
    const char *name;
    const char *short_name;
    const char *red_faction_name;
    const char *black_faction_name;
    const char *desc;
    float accent_rgb[3];
} MapInfo;

typedef struct {
    SkillId id;
    const char *name;
    const char *sub;
    const char *desc;
    int base_cost;
} SkillInfo;

typedef struct {
    BlessingId id;
    const char *name;
    const char *tag;
    const char *desc;
    int rarity; /* 0=rare, 1=epic, 2=legendary */
    bool repeatable;
} BlessingInfo;

typedef struct {
    RelicType type;
    const char *name;
    const char *desc;
    float rgb[3];
} RelicInfo;

typedef struct {
    PieceType type;
    const char *red_char;
    const char *black_char;
    int value;
    const char *role;
    const char *rule;
} PieceTypeInfo;

#endif /* CHRONO_GAME_TYPES_H */
