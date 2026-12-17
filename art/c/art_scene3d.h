/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 六大動態 3D 世界、第一人稱運鏡與電影處決場景 (art_scene3d.h)
 * ========================================================================== */
#ifndef CHRONO_ART_SCENE3D_H
#define CHRONO_ART_SCENE3D_H

#include "../../logic/c/game_types.h"

#define MAX_SHARDS 160
#define MAX_WAVES 20
#define MAX_SKILL_TARGETS 90

typedef enum {
    ANIM_IDLE = 0,
    ANIM_DIVE_IN,
    ANIM_FP_TRAVEL,
    ANIM_EXEC_SEQ,
    ANIM_SHIELD_CLASH,
    ANIM_LAND_HOLD,
    ANIM_RETURN_TP,
    ANIM_TP_GLIDE
} MoveAnimStage;

typedef enum {
    PICK_NONE = 0,
    PICK_SKILL_TARGET,
    PICK_MOVE,
    PICK_PIECE,
    PICK_TILE
} PickKind;

typedef struct {
    PickKind kind;
    int index; /* target index, move index, or piece_id */
    int x, y;
} PickResult;

typedef struct {
    int piece_id; /* -1 if tile target */
    int x, y;
} SkillTargetMark;

typedef struct {
    bool active;
    float x, y, z;
    float vx, vy, vz;
    float r, g, b;
    float life, max_life;
} FxShard;

typedef struct {
    bool active;
    float x, z;
    float r, g, b;
    float max_radius;
    float life, max_life;
} FxWave;

typedef struct {
    bool active;
    SkillId skill;
    SkillCastResult res;
    float life, duration;
} SkillVfxAnim;

typedef struct {
    float orbit_yaw, orbit_pitch, orbit_dist;
    float target_yaw, target_pitch, target_dist;
    bool is_title_mode;
    bool show_env_fx;
    bool enable_kill_fx;
    FpCamMode fp_mode;
    float elapsed;

    /* 選中與高亮 */
    int selected_piece_id;
    Move legal_moves[MAX_LEGAL_MOVES];
    int legal_move_count;
    bool has_hint;
    Move hint_move;

    SkillTargetMark skill_targets[MAX_SKILL_TARGETS];
    int skill_target_count;
    float skill_target_rgb[3];

    /* 移動／第一人稱／7 兵種黑框處決動畫狀態 */
    MoveAnimStage anim_stage;
    CommittedMove anim_move;
    Piece ghost_victim; /* 擊殺瞬間保留原目標渲染，直到命中幀爆裂！ */
    bool has_ghost_victim;
    bool is_final_kill;
    bool impact_fired;
    int last_exec_cut;
    float stage_time;
    float stage_dur;
    float hit_stop;
    float cinema_bar_alpha; /* 0..1 黑框收束進度 */
    float cut_flash_alpha;  /* 切鏡閃白 */
    float saved_cam[3];
    float return_start_cam[3];
    float return_start_look[3];
    float cur_cam_pos[3];
    float cur_cam_look[3];
    float cur_fov;
    float shake_time;
    float shake_mag;

    /* 進行中的 3D 技能大招特效 */
    SkillVfxAnim skill_vfx;

    /* 粒子與衝擊波 */
    FxShard shards[MAX_SHARDS];
    FxWave waves[MAX_WAVES];

    /* 最新渲染矩陣（供滑鼠 3D Raycast 點擊使用） */
    double mv_matrix[16];
    double proj_matrix[16];
    int viewport[4];
} Scene3D;

void scene3d_init(Scene3D *s);
void scene3d_reset_camera(Scene3D *s, Faction f);
void scene3d_set_preset(Scene3D *s, int preset, Faction f); /* 0=commander, 1=top, 2=close */
void scene3d_grid_to_world(int gx, int gy, float *wx, float *wz);

void scene3d_start_move_anim(Scene3D *s, const GameEngine *eng, const CommittedMove *cm, const Piece *victim_before, bool is_final_kill);
void scene3d_skip_anim(Scene3D *s);
void scene3d_start_skill_vfx(Scene3D *s, const SkillCastResult *res);
void scene3d_spawn_shatter(Scene3D *s, float wx, float wz, float r, float g, float b, int count);
void scene3d_spawn_wave(Scene3D *s, float wx, float wz, float r, float g, float b, float max_rad);

/* 每幀更新（回傳事件位元旗標給 main.c 觸發音效與敘事） */
#define SCENE_EV_CUT1        (1u << 0)
#define SCENE_EV_CUT2        (1u << 1)
#define SCENE_EV_CUT3        (1u << 2)
#define SCENE_EV_IMPACT      (1u << 3)
#define SCENE_EV_SHIELD_BLK  (1u << 4)
#define SCENE_EV_ANIM_DONE   (1u << 5)
#define SCENE_EV_SKILL_DONE  (1u << 6)

unsigned int scene3d_update(Scene3D *s, const GameEngine *eng, float dt);
void scene3d_render(Scene3D *s, const GameEngine *eng, int win_w, int win_h);
PickResult scene3d_pick(const Scene3D *s, const GameEngine *eng, int mx, int my);

#endif /* CHRONO_ART_SCENE3D_H */
