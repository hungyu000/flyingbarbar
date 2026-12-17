/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 6 大動態神域、立體棋盤、第一人稱與 7 兵種黑框處決 (art_scene3d.c)
 * ========================================================================== */
#include "art_scene3d.h"
#include "art_models.h"
#include "../../logic/c/game_logic.h"
#include <windows.h>
#include <GL/gl.h>
#include <GL/glu.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

#define CELL_SIZE 2.08f
#define GRID_W (8.0f * CELL_SIZE)
#define GRID_H (9.0f * CELL_SIZE)
#define DECK_W (GRID_W / 0.83f)
#define DECK_H (GRID_H / 0.85f)

static float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }
static float lerpf(float a, float b, float t) { return a + (b - a) * t; }
static float ease_out(float t) { float u = 1.0f - t; return 1.0f - u * u * u; }
static float ease_inout(float t) { return t < 0.5f ? 4.0f*t*t*t : 1.0f - powf(-2.0f*t + 2.0f, 3.0f) * 0.5f; }
static float randf01(void) { return (float)rand() / (float)RAND_MAX; }

static void set_unlit(float r, float g, float b, float a) {
    glDisable(GL_LIGHTING);
    glColor4f(r, g, b, a);
}

static void set_lit(float r, float g, float b, float er, float eg, float eb, float a) {
    glEnable(GL_LIGHTING);
    float d[4] = { r, g, b, a };
    float am[4] = { r*0.35f, g*0.35f, b*0.35f, a };
    float em[4] = { er, eg, eb, 1.0f };
    glMaterialfv(GL_FRONT_AND_BACK, GL_DIFFUSE, d);
    glMaterialfv(GL_FRONT_AND_BACK, GL_AMBIENT, am);
    glMaterialfv(GL_FRONT_AND_BACK, GL_EMISSION, em);
    glMaterialf(GL_FRONT_AND_BACK, GL_SHININESS, 48.0f);
    glColor4f(r, g, b, a);
}

void scene3d_grid_to_world(int gx, int gy, float *wx, float *wz) {
    *wx = ((float)gx - 4.0f) * CELL_SIZE;
    *wz = ((float)gy - 4.5f) * CELL_SIZE;
}

void scene3d_init(Scene3D *s) {
    memset(s, 0, sizeof(*s));
    s->orbit_yaw = s->target_yaw = 0.0f;
    s->orbit_pitch = s->target_pitch = 0.74f;
    s->orbit_dist = s->target_dist = 25.5f;
    s->is_title_mode = true;
    s->show_env_fx = true;
    s->enable_kill_fx = true;
    s->fp_mode = FP_FULL;
    s->selected_piece_id = -1;
    s->cur_fov = 50.0f;
}

void scene3d_reset_camera(Scene3D *s, Faction f) {
    s->target_yaw = (f == FACTION_BLACK) ? (float)M_PI : 0.0f;
    s->target_pitch = 0.74f;
    s->target_dist = 25.5f;
}

void scene3d_set_preset(Scene3D *s, int preset, Faction f) {
    float by = (f == FACTION_BLACK) ? (float)M_PI : 0.0f;
    if (preset == 0) { s->target_yaw = by; s->target_pitch = 0.74f; s->target_dist = 25.5f; }
    else if (preset == 1) { s->target_yaw = by; s->target_pitch = 1.40f; s->target_dist = 26.5f; }
    else { s->target_yaw = by + 0.55f; s->target_pitch = 0.34f; s->target_dist = 19.0f; }
}

void scene3d_spawn_shatter(Scene3D *s, float wx, float wz, float r, float g, float b, int count) {
    int spawned = 0;
    for (int i = 0; i < MAX_SHARDS && spawned < count; i++) {
        if (!s->shards[i].active) {
            FxShard *sh = &s->shards[i];
            sh->active = true;
            sh->x = wx + (randf01() - 0.5f) * 0.7f;
            sh->y = 0.6f + randf01() * 1.1f;
            sh->z = wz + (randf01() - 0.5f) * 0.7f;
            float ang = randf01() * 2.0f * (float)M_PI;
            float spd = 3.2f + randf01() * 6.4f;
            sh->vx = cosf(ang) * spd;
            sh->vy = 3.0f + randf01() * 5.2f;
            sh->vz = sinf(ang) * spd;
            sh->r = r; sh->g = g; sh->b = b;
            sh->life = 0.0f;
            sh->max_life = 0.85f + randf01() * 0.45f;
            spawned++;
        }
    }
}

void scene3d_spawn_wave(Scene3D *s, float wx, float wz, float r, float g, float b, float max_rad) {
    for (int i = 0; i < MAX_WAVES; i++) {
        if (!s->waves[i].active) {
            s->waves[i] = (FxWave){ true, wx, wz, r, g, b, max_rad, 0.0f, 0.65f };
            return;
        }
    }
}

static void compute_tp_cam(const Scene3D *s, float out[3]) {
    float cp = cosf(s->orbit_pitch), sp = sinf(s->orbit_pitch);
    out[0] = sinf(s->orbit_yaw) * cp * s->orbit_dist;
    out[1] = sp * s->orbit_dist;
    out[2] = cosf(s->orbit_yaw) * cp * s->orbit_dist;
}

void scene3d_start_move_anim(Scene3D *s, const GameEngine *eng, const CommittedMove *cm, const Piece *victim_before, bool is_final_kill) {
    (void)eng;
    s->anim_move = *cm;
    s->has_ghost_victim = (victim_before != NULL && cm->move.captured_id >= 0 && !cm->blocked_by_shield);
    if (s->has_ghost_victim) s->ghost_victim = *victim_before;
    s->is_final_kill = is_final_kill && !cm->blocked_by_shield;
    s->impact_fired = false;
    s->last_exec_cut = 0;
    s->stage_time = 0.0f;
    s->hit_stop = 0.0f;
    s->selected_piece_id = -1;
    s->legal_move_count = 0;
    compute_tp_cam(s, s->saved_cam);

    bool is_cap = s->has_ghost_victim;
    bool use_fp = (s->fp_mode == FP_FULL || s->fp_mode == FP_FAST || (s->fp_mode == FP_CAPTURE_ONLY && is_cap));
    float spd = (s->fp_mode == FP_FAST) ? 0.65f : 1.0f;

    if (cm->blocked_by_shield) {
        s->anim_stage = ANIM_SHIELD_CLASH;
        s->stage_dur = 0.92f * spd;
    } else if (use_fp) {
        s->anim_stage = ANIM_DIVE_IN;
        s->stage_dur = (is_cap && s->enable_kill_fx ? 0.24f : 0.34f) * spd;
    } else if (is_cap && s->enable_kill_fx) {
        s->anim_stage = ANIM_EXEC_SEQ;
        s->stage_dur = (2.15f + (is_final_kill ? 0.4f : 0.0f)) * spd;
    } else {
        s->anim_stage = ANIM_TP_GLIDE;
        s->stage_dur = 0.42f;
    }
}

void scene3d_skip_anim(Scene3D *s) {
    if (s->anim_stage == ANIM_IDLE) return;
    s->anim_stage = ANIM_IDLE;
    s->has_ghost_victim = false;
    s->cinema_bar_alpha = 0.0f;
    s->cur_fov = 50.0f;
}

void scene3d_start_skill_vfx(Scene3D *s, const SkillCastResult *res) {
    if (!res || !res->ok) return;
    s->skill_vfx.active = true;
    s->skill_vfx.skill = res->skill;
    s->skill_vfx.res = *res;
    s->skill_vfx.life = 0.0f;
    s->skill_vfx.duration = (res->skill == SKILL_MAGMA_METEOR || res->skill == SKILL_OCEAN_TSUNAMI || res->skill == SKILL_COSMOS_SINGULARITY) ? 0.80f : 0.46f;
    s->shake_mag = 0.55f;
    s->shake_time = 0.32f;
}

unsigned int scene3d_update(Scene3D *s, const GameEngine *eng, float dt) {
    unsigned int ev = 0;
    s->elapsed += dt;
    if (s->cut_flash_alpha > 0.0f) s->cut_flash_alpha = clampf(s->cut_flash_alpha - dt * 2.4f, 0.0f, 1.0f);
    if (s->shake_time > 0.0f) s->shake_time -= dt;

    /* 粒子與震盪波更新 */
    for (int i = 0; i < MAX_SHARDS; i++) {
        if (!s->shards[i].active) continue;
        s->shards[i].life += dt;
        if (s->shards[i].life >= s->shards[i].max_life) { s->shards[i].active = false; continue; }
        s->shards[i].vy -= 14.0f * dt;
        s->shards[i].x += s->shards[i].vx * dt;
        s->shards[i].y += s->shards[i].vy * dt;
        s->shards[i].z += s->shards[i].vz * dt;
        if (s->shards[i].y < 0.05f) { s->shards[i].y = 0.05f; s->shards[i].vy *= -0.35f; }
    }
    for (int i = 0; i < MAX_WAVES; i++) {
        if (!s->waves[i].active) continue;
        s->waves[i].life += dt;
        if (s->waves[i].life >= s->waves[i].max_life) s->waves[i].active = false;
    }

    /* 3D 技能大招動畫更新 */
    if (s->skill_vfx.active) {
        s->skill_vfx.life += dt;
        if (s->skill_vfx.life >= s->skill_vfx.duration) {
            float wx, wz;
            const SkillCastResult *r = &s->skill_vfx.res;
            if (r->skill == SKILL_MAGMA_METEOR && r->target_id >= 0) {
                scene3d_grid_to_world(eng->pieces[r->target_id].x, eng->pieces[r->target_id].y, &wx, &wz);
                scene3d_spawn_shatter(s, wx, wz, 1.0f, 0.45f, 0.08f, 52);
                scene3d_spawn_wave(s, wx, wz, 1.0f, 0.6f, 0.1f, 5.5f);
            } else if (r->skill == SKILL_COSMOS_SINGULARITY) {
                scene3d_grid_to_world(r->to_x, r->to_y, &wx, &wz);
                scene3d_spawn_shatter(s, wx, wz, 0.9f, 0.45f, 1.0f, 44);
                scene3d_spawn_wave(s, wx, wz, 0.9f, 0.45f, 1.0f, 6.2f);
            } else if (r->skill == SKILL_OCEAN_TSUNAMI) {
                scene3d_grid_to_world(r->col_x, 4, &wx, &wz);
                scene3d_spawn_shatter(s, wx, wz, 0.15f, 0.85f, 1.0f, 48);
                scene3d_spawn_wave(s, wx, wz, 0.15f, 0.85f, 1.0f, 5.6f);
            } else if (r->target_id >= 0 && r->target_id < eng->piece_count) {
                scene3d_grid_to_world(eng->pieces[r->target_id].x, eng->pieces[r->target_id].y, &wx, &wz);
                scene3d_spawn_wave(s, wx, wz, 0.3f, 0.85f, 1.0f, 4.5f);
            }
            s->skill_vfx.active = false;
            ev |= SCENE_EV_SKILL_DONE;
        }
    }

    /* 電影黑框平滑收束 / 展開 */
    float target_bar = (s->anim_stage == ANIM_EXEC_SEQ) ? 1.0f : 0.0f;
    s->cinema_bar_alpha += (target_bar - s->cinema_bar_alpha) * clampf(dt * 8.0f, 0.0f, 1.0f);

    /* 若無移動動畫：更新第三人稱軌道攝影機 */
    if (s->anim_stage == ANIM_IDLE) {
        if (s->is_title_mode) {
            float ang = s->elapsed * 0.18f;
            s->cur_cam_pos[0] = sinf(ang) * 26.0f;
            s->cur_cam_pos[1] = 11.2f + sinf(s->elapsed * 0.35f) * 2.0f;
            s->cur_cam_pos[2] = cosf(ang) * 26.0f;
            s->cur_cam_look[0] = 0; s->cur_cam_look[1] = 0.8f; s->cur_cam_look[2] = 0;
            s->cur_fov = 50.0f;
        } else {
            float damp = 1.0f - expf(-dt * 8.5f);
            s->orbit_yaw   += (s->target_yaw - s->orbit_yaw) * damp;
            s->orbit_pitch += (s->target_pitch - s->orbit_pitch) * damp;
            s->orbit_dist  += (s->target_dist - s->orbit_dist) * damp;
            compute_tp_cam(s, s->cur_cam_pos);
            if (s->shake_time > 0.0f) {
                float mag = s->shake_mag * (s->shake_time / 0.32f);
                s->cur_cam_pos[0] += (randf01() - 0.5f) * mag;
                s->cur_cam_pos[1] += (randf01() - 0.5f) * mag;
            }
            s->cur_cam_look[0] = 0; s->cur_cam_look[1] = 0; s->cur_cam_look[2] = 0;
            s->cur_fov = lerpf(s->cur_fov, 50.0f, damp);
        }
        return ev;
    }

    if (s->hit_stop > 0.0f) { s->hit_stop -= dt; return ev; }

    float fx, fz, tx, tz;
    scene3d_grid_to_world(s->anim_move.move.from_x, s->anim_move.move.from_y, &fx, &fz);
    scene3d_grid_to_world(s->anim_move.move.to_x, s->anim_move.move.to_y, &tx, &tz);
    float dx = tx - fx, dz = tz - fz;
    float dlen = sqrtf(dx*dx + dz*dz);
    if (dlen < 0.01f) { dx = 0; dz = (s->anim_move.move.faction == FACTION_RED ? -1.0f : 1.0f); dlen = 1.0f; }
    dx /= dlen; dz /= dlen;
    float rx = -dz, rz = dx;
    float spd = (s->fp_mode == FP_FAST) ? 0.65f : 1.0f;

    s->stage_time += dt;
    float t = clampf(s->stage_time / (s->stage_dur + 1e-4f), 0.0f, 1.0f);

    if (s->anim_stage == ANIM_TP_GLIDE) {
        compute_tp_cam(s, s->cur_cam_pos);
        s->cur_cam_look[0] = 0; s->cur_cam_look[1] = 0; s->cur_cam_look[2] = 0;
        if (t >= 0.85f && s->has_ghost_victim && !s->impact_fired) {
            s->impact_fired = true;
            s->has_ghost_victim = false;
            const MapInfo *mi = logic_get_map_info(eng->map_id);
            scene3d_spawn_shatter(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 36);
            scene3d_spawn_wave(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 4.2f);
            ev |= SCENE_EV_IMPACT;
        }
        if (t >= 1.0f) { s->anim_stage = ANIM_IDLE; ev |= SCENE_EV_ANIM_DONE; }
    } else if (s->anim_stage == ANIM_SHIELD_CLASH) {
        s->cur_cam_pos[0] = lerpf(s->saved_cam[0], tx + rx * 5.4f - dx * 2.5f, ease_out(t));
        s->cur_cam_pos[1] = lerpf(s->saved_cam[1], 3.4f, ease_out(t));
        s->cur_cam_pos[2] = lerpf(s->saved_cam[2], tz + rz * 5.4f - dz * 2.5f, ease_out(t));
        s->cur_cam_look[0] = tx; s->cur_cam_look[1] = 1.1f; s->cur_cam_look[2] = tz;
        if (t >= 0.45f && !s->impact_fired) {
            s->impact_fired = true;
            scene3d_spawn_shatter(s, tx, tz, 0.25f, 0.82f, 1.0f, 40);
            scene3d_spawn_wave(s, tx, tz, 0.25f, 0.82f, 1.0f, 5.2f);
            s->shake_mag = 0.55f; s->shake_time = 0.30f;
            ev |= SCENE_EV_SHIELD_BLK;
        }
        if (t >= 1.0f) {
            memcpy(s->return_start_cam, s->cur_cam_pos, sizeof(s->return_start_cam));
            memcpy(s->return_start_look, s->cur_cam_look, sizeof(s->return_start_look));
            s->anim_stage = ANIM_RETURN_TP; s->stage_time = 0; s->stage_dur = 0.50f * spd;
        }
    } else if (s->anim_stage == ANIM_DIVE_IN) {
        float e = ease_inout(t);
        s->cur_cam_pos[0] = lerpf(s->saved_cam[0], fx, e);
        s->cur_cam_pos[1] = lerpf(s->saved_cam[1], 1.65f, e);
        s->cur_cam_pos[2] = lerpf(s->saved_cam[2], fz, e);
        s->cur_cam_look[0] = lerpf(0, tx, ease_out(t));
        s->cur_cam_look[1] = lerpf(0, 1.4f, ease_out(t));
        s->cur_cam_look[2] = lerpf(0, tz, ease_out(t));
        if (t >= 1.0f) {
            s->anim_stage = ANIM_FP_TRAVEL;
            s->stage_time = 0.0f;
            bool cap_fx = s->has_ghost_victim && s->enable_kill_fx;
            s->stage_dur = (cap_fx ? 0.36f : (s->anim_move.move.is_cannon_leap ? 0.96f : 0.82f)) * spd;
        }
    } else if (s->anim_stage == ANIM_FP_TRAVEL) {
        bool cap_fx = s->has_ghost_victim && s->enable_kill_fx;
        float e = ease_inout(t);
        float ex = cap_fx ? lerpf(fx, tx, 0.45f) : tx;
        float ez = cap_fx ? lerpf(fz, tz, 0.45f) : tz;
        float cx = lerpf(fx, ex, e), cz = lerpf(fz, ez, e);
        float extra_y = 0.35f * sinf(t * (float)M_PI);
        if (s->anim_move.move.piece_type == PIECE_N) extra_y = sinf(t * (float)M_PI) * 3.8f;
        else if (s->anim_move.move.is_cannon_leap && !cap_fx) extra_y = sinf(t * (float)M_PI) * 4.8f;

        s->cur_cam_pos[0] = cx; s->cur_cam_pos[1] = 1.65f + extra_y; s->cur_cam_pos[2] = cz;
        s->cur_cam_look[0] = tx + dx * 2.0f; s->cur_cam_look[1] = 1.3f; s->cur_cam_look[2] = tz + dz * 2.0f;
        s->cur_fov = 55.0f + sinf(t * (float)M_PI) * 16.0f;

        if (!cap_fx && t >= 0.86f && s->has_ghost_victim && !s->impact_fired) {
            s->impact_fired = true; s->has_ghost_victim = false;
            const MapInfo *mi = logic_get_map_info(eng->map_id);
            scene3d_spawn_shatter(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 42);
            scene3d_spawn_wave(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 4.5f);
            ev |= SCENE_EV_IMPACT;
        }
        if (t >= 1.0f) {
            if (cap_fx) {
                s->anim_stage = ANIM_EXEC_SEQ;
                s->stage_time = 0.0f;
                s->stage_dur = (2.15f + (s->is_final_kill ? 0.4f : 0.0f)) * spd;
            } else {
                const MapInfo *mi = logic_get_map_info(eng->map_id);
                scene3d_spawn_wave(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 2.5f);
                s->anim_stage = ANIM_LAND_HOLD;
                s->stage_time = 0.0f; s->stage_dur = 0.22f * spd;
            }
        }
    } else if (s->anim_stage == ANIM_EXEC_SEQ) {
        /* 7 大兵種三鏡位電影處決分鏡！ */
        int cur_cut = (t < 0.34f) ? 1 : (t < 0.66f ? 2 : 3);
        if (cur_cut != s->last_exec_cut) {
            s->last_exec_cut = cur_cut;
            s->cut_flash_alpha = (cur_cut == 2) ? 0.55f : 0.32f;
            ev |= (cur_cut == 1 ? SCENE_EV_CUT1 : (cur_cut == 2 ? SCENE_EV_CUT2 : SCENE_EV_CUT3));
        }

        PieceType pt = s->anim_move.move.piece_type;
        if (cur_cut == 1) {
            /* 鏡位 1：依兵種低角度蓄勢特寫 */
            s->cur_cam_pos[0] = tx + rx * 3.8f + dx * 2.2f;
            s->cur_cam_pos[1] = (pt == PIECE_B) ? 0.7f : (pt == PIECE_N ? 3.5f : 1.4f);
            s->cur_cam_pos[2] = tz + rz * 3.8f + dz * 2.2f;
            s->cur_cam_look[0] = tx - dx * 0.8f; s->cur_cam_look[1] = 1.2f; s->cur_cam_look[2] = tz - dz * 0.8f;
            s->cur_fov = (pt == PIECE_R) ? 68.0f : 48.0f;
        } else if (cur_cut == 2) {
            /* 鏡位 2：奧義命中爆發正側／高位俯衝視角 */
            float p2 = (t - 0.34f) / 0.32f;
            s->cur_cam_pos[0] = tx + rx * (pt == PIECE_R ? 0.8f : 5.2f) + dx * (pt == PIECE_R ? 4.4f : -1.8f);
            s->cur_cam_pos[1] = (pt == PIECE_K) ? (5.8f - p2 * 2.2f) : (pt == PIECE_C ? 4.6f : 1.6f);
            s->cur_cam_pos[2] = tz + rz * (pt == PIECE_R ? 0.8f : 5.2f) + dz * (pt == PIECE_R ? 4.4f : -1.8f);
            s->cur_cam_look[0] = tx; s->cur_cam_look[1] = 1.15f; s->cur_cam_look[2] = tz;
            s->cur_fov = 58.0f;
        } else {
            /* 鏡位 3：英雄處決定格低角度環繞 */
            float p3 = (t - 0.66f) / 0.34f;
            float ang = atan2f(dx, dz) + 0.4f + p3 * 1.5f;
            s->cur_cam_pos[0] = tx + sinf(ang) * 5.0f;
            s->cur_cam_pos[1] = 1.8f + p3 * 0.6f;
            s->cur_cam_pos[2] = tz + cosf(ang) * 5.0f;
            s->cur_cam_look[0] = tx; s->cur_cam_look[1] = 1.2f; s->cur_cam_look[2] = tz;
            s->cur_fov = 46.0f;
        }

        if (t >= 0.58f && !s->impact_fired) {
            s->impact_fired = true;
            s->has_ghost_victim = false;
            const MapInfo *mi = logic_get_map_info(eng->map_id);
            scene3d_spawn_shatter(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], s->is_final_kill ? 85 : 54);
            scene3d_spawn_wave(s, tx, tz, mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], s->is_final_kill ? 6.5f : 4.6f);
            scene3d_spawn_wave(s, tx, tz, 1.0f, 0.94f, 0.55f, 3.6f);
            s->shake_mag = s->is_final_kill ? 0.85f : 0.55f;
            s->shake_time = 0.36f;
            s->hit_stop = s->is_final_kill ? 0.14f : 0.09f;
            s->cut_flash_alpha = 0.68f;
            ev |= SCENE_EV_IMPACT;
        }
        if (t >= 1.0f) {
            memcpy(s->return_start_cam, s->cur_cam_pos, sizeof(s->return_start_cam));
            memcpy(s->return_start_look, s->cur_cam_look, sizeof(s->return_start_look));
            s->anim_stage = ANIM_RETURN_TP; s->stage_time = 0.0f; s->stage_dur = 0.55f * spd;
        }
    } else if (s->anim_stage == ANIM_LAND_HOLD) {
        s->cur_cam_pos[0] = tx; s->cur_cam_pos[1] = 1.65f; s->cur_cam_pos[2] = tz;
        float ez = (s->anim_move.move.faction == FACTION_RED) ? -1.0f : 1.0f;
        s->cur_cam_look[0] = tx + lerpf(dx, 0.0f, ease_out(t)) * 7.0f;
        s->cur_cam_look[1] = 1.3f;
        s->cur_cam_look[2] = tz + lerpf(dz, ez, ease_out(t)) * 7.0f;
        s->cur_fov = lerpf(s->cur_fov, 50.0f, 0.25f);
        if (t >= 1.0f) {
            memcpy(s->return_start_cam, s->cur_cam_pos, sizeof(s->return_start_cam));
            memcpy(s->return_start_look, s->cur_cam_look, sizeof(s->return_start_look));
            s->anim_stage = ANIM_RETURN_TP; s->stage_time = 0.0f; s->stage_dur = 0.52f * spd;
        }
    } else if (s->anim_stage == ANIM_RETURN_TP) {
        float tp[3]; compute_tp_cam(s, tp);
        float e = ease_inout(t);
        s->cur_cam_pos[0] = lerpf(s->return_start_cam[0], tp[0], e);
        s->cur_cam_pos[1] = lerpf(s->return_start_cam[1], tp[1], e) + sinf(t * (float)M_PI) * 2.8f;
        s->cur_cam_pos[2] = lerpf(s->return_start_cam[2], tp[2], e);
        s->cur_cam_look[0] = lerpf(s->return_start_look[0], 0, e);
        s->cur_cam_look[1] = lerpf(s->return_start_look[1], 0, e);
        s->cur_cam_look[2] = lerpf(s->return_start_look[2], 0, e);
        s->cur_fov = lerpf(s->cur_fov, 50.0f, 0.25f);
        if (t >= 1.0f) {
            s->anim_stage = ANIM_IDLE;
            s->cur_fov = 50.0f;
            ev |= SCENE_EV_ANIM_DONE;
        }
    }
    return ev;
}

/* ================= 繪製 6 大動態 3D 元素世界與活靈立體棋盤 ================= */

static void draw_world_env(const Scene3D *s, MapId map_id) {
    float t = s->elapsed;
    if (map_id == MAP_MAGMA) {
        set_unlit(0.58f, 0.12f, 0.04f, 1.0f);
        glBegin(GL_QUADS); glVertex3f(-95,-6.5f,-95); glVertex3f(95,-6.5f,-95); glVertex3f(95,-6.5f,95); glVertex3f(-95,-6.5f,95); glEnd();
        for (int i = 0; i < 14; i++) {
            float a = (float)i / 14.0f * 2.0f * (float)M_PI;
            float r = 42.0f + (i % 3) * 14.0f, h = 20.0f + (i % 4) * 9.0f;
            set_lit(0.14f, 0.06f, 0.05f, 0.04f, 0.01f, 0.01f, 1.0f);
            glPushMatrix(); glTranslatef(cosf(a)*r, -6.5f + h*0.42f, sinf(a)*r); art_draw_cylinder(10.0f, 1.8f, h, 6); glPopMatrix();
            if (i % 2 == 0) {
                set_unlit(1.0f, 0.48f, 0.08f, 1.0f);
                glPushMatrix(); glTranslatef(cosf(a)*r, -6.5f + h*0.86f, sinf(a)*r); art_draw_sphere(2.2f + sinf(t*3+i)*0.3f, 8, 6); glPopMatrix();
            }
        }
    } else if (map_id == MAP_ICE) {
        set_lit(0.05f, 0.18f, 0.30f, 0.02f, 0.08f, 0.16f, 1.0f);
        glBegin(GL_QUADS); glVertex3f(-95,-6.5f,-95); glVertex3f(95,-6.5f,-95); glVertex3f(95,-6.5f,95); glVertex3f(-95,-6.5f,95); glEnd();
        for (int i = 0; i < 16; i++) {
            float a = (float)i / 16.0f * 2.0f * (float)M_PI;
            float r = 34.0f + (i % 3) * 12.0f, h = 16.0f + (i % 5) * 7.0f;
            set_lit(0.24f, 0.72f, 0.96f, 0.06f, 0.25f, 0.42f, 1.0f);
            glPushMatrix(); glTranslatef(cosf(a)*r, -6.0f + h*0.45f, sinf(a)*r); art_draw_cylinder(4.2f, 0.1f, h, 5); glPopMatrix();
        }
        /* 極光帷幕 */
        glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDepthMask(GL_FALSE);
        for (int k = 0; k < 3; k++) {
            set_unlit(k==2?0.65f:0.20f, k==1?0.90f:0.70f, 0.95f, 0.22f + sinf(t + k)*0.07f);
            glPushMatrix(); glTranslatef((k-1)*18.0f, 22.0f + sinf(t*0.7f+k)*2.0f, -52.0f - k*6.0f);
            art_draw_box(75.0f, 12.0f, 0.3f); glPopMatrix();
        }
        glDepthMask(GL_TRUE); glDisable(GL_BLEND);
    } else if (map_id == MAP_THUNDER) {
        float tips[8][3];
        for (int i = 0; i < 8; i++) {
            float a = (float)i / 8.0f * 2.0f * (float)M_PI + 0.39f;
            float y = 1.0f + (i % 2) * 3.0f + sinf(t + i) * 0.8f;
            tips[i][0] = cosf(a) * 30.0f; tips[i][1] = y + 10.5f; tips[i][2] = sinf(a) * 30.0f;
            set_lit(0.10f, 0.06f, 0.20f, 0.04f, 0.02f, 0.10f, 1.0f);
            glPushMatrix(); glTranslatef(tips[i][0], y, tips[i][2]); art_draw_cylinder(1.8f, 1.4f, 17.0f, 6);
            set_unlit(i%2==0?1.0f:0.78f, i%2==0?0.90f:0.50f, i%2==0?0.28f:1.0f, 1.0f);
            glTranslatef(0, 10.5f, 0); glRotatef(t*80, 0,1,0); art_draw_octahedron(1.5f);
            glPopMatrix();
        }
        /* 即時 3D 鋸齒天雷裂弧！ */
        set_unlit(1.0f, 0.95f, 0.45f, 0.9f);
        glLineWidth(2.4f);
        for (int b = 0; b < 4; b++) {
            const float *p0 = tips[b*2], *p1 = tips[(b*2+1)%8];
            glBegin(GL_LINE_STRIP);
            for (int k = 0; k <= 10; k++) {
                float u = (float)k / 10.0f;
                float jx = (k>0 && k<10) ? sinf(t*32.0f + k*5.1f + b)*2.2f : 0;
                float jy = (k>0 && k<10) ? cosf(t*29.0f + k*3.7f + b)*2.2f : 0;
                glVertex3f(lerpf(p0[0],p1[0],u)+jx, lerpf(p0[1],p1[1],u)+jy, lerpf(p0[2],p1[2],u));
            }
            glEnd();
        }
    } else if (map_id == MAP_FOREST) {
        set_lit(0.03f, 0.18f, 0.12f, 0.01f, 0.06f, 0.04f, 1.0f);
        glBegin(GL_QUADS); glVertex3f(-95,-6.2f,-95); glVertex3f(95,-6.2f,-95); glVertex3f(95,-6.2f,95); glVertex3f(-95,-6.2f,95); glEnd();
        for (int i = 0; i < 8; i++) {
            float a = (float)i / 8.0f * 2.0f * (float)M_PI + 0.3f;
            float r = 32.0f + (i % 2) * 8.0f;
            glPushMatrix(); glTranslatef(cosf(a)*r, -6.0f, sinf(a)*r);
            set_lit(0.24f, 0.15f, 0.10f, 0,0,0, 1.0f);
            glPushMatrix(); glTranslatef(0, 6.0f, 0); art_draw_cylinder(2.0f, 1.0f, 15.0f, 7); glPopMatrix();
            if (i % 2 == 0) set_lit(0.10f, 0.72f, 0.48f, 0.05f, 0.30f, 0.18f, 1.0f);
            else            set_lit(0.96f, 0.45f, 0.72f, 0.35f, 0.10f, 0.24f, 1.0f);
            glPushMatrix(); glTranslatef(0, 14.5f, 0); glScalef(1.3f, 0.65f, 1.3f); art_draw_sphere(5.5f, 10, 8); glPopMatrix();
            glPopMatrix();
        }
    } else if (map_id == MAP_OCEAN) {
        /* 🌊 滄溟深海龍宮：搖曳海藻柱 ＋ 6 隻環繞游動拍翼 3D 發光魔鬼魚！ */
        set_lit(0.02f, 0.14f, 0.22f, 0.01f, 0.06f, 0.12f, 1.0f);
        glBegin(GL_QUADS); glVertex3f(-95,-6.8f,-95); glVertex3f(95,-6.8f,-95); glVertex3f(95,-6.8f,95); glVertex3f(-95,-6.8f,95); glEnd();
        for (int i = 0; i < 10; i++) {
            float a = (float)i / 10.0f * 2.0f * (float)M_PI;
            float r = 30.0f + (i % 3) * 8.0f, h = 15.0f + (i % 4) * 5.0f;
            glPushMatrix(); glTranslatef(cosf(a)*r, -6.8f, sinf(a)*r);
            glRotatef(sinf(t * 1.1f + i) * 5.0f, 0, 0, 1);
            set_lit(0.06f, 0.65f, 0.62f, 0.03f, 0.25f, 0.28f, 1.0f);
            glPushMatrix(); glTranslatef(0, h*0.45f, 0); art_draw_cylinder(1.3f, 0.45f, h, 7); glPopMatrix();
            set_lit(i%2==0?0.90f:0.06f, i%2==0?0.20f:0.75f, i%2==0?0.36f:0.86f, 0.25f, 0.15f, 0.22f, 1.0f);
            glPushMatrix(); glTranslatef(0, h*0.90f, 0); art_draw_octahedron(2.1f); glPopMatrix();
            glPopMatrix();
        }
        /* 6 隻環繞龍宮優雅拍翼游動的發光 3D 魔鬼魚！ */
        for (int i = 0; i < 6; i++) {
            float ang = t * (0.24f + (i % 3) * 0.08f) + i * 1.05f;
            float rad = 22.0f + (i % 3) * 6.5f;
            float y = 2.8f + (i % 3) * 4.2f + sinf(t * 1.2f + i) * 1.3f;
            glPushMatrix();
            glTranslatef(cosf(ang) * rad, y, sinf(ang) * rad);
            glRotatef(-ang * 57.2958f, 0, 1, 0);
            if (i % 2 == 0) set_unlit(0.35f, 0.92f, 1.0f, 0.9f);
            else            set_unlit(1.0f, 0.90f, 0.32f, 0.9f);
            glPushMatrix(); glScalef(1.5f, 0.25f, 1.8f); art_draw_octahedron(1.1f); glPopMatrix();
            float fl = sinf(t * 4.2f + i) * 24.0f;
            for (int ws = -1; ws <= 1; ws += 2) {
                glPushMatrix(); glRotatef(ws * fl, 0, 0, 1); glTranslatef(ws * 1.4f, 0, 0);
                glScalef(1.5f, 0.12f, 1.1f); art_draw_box(1.1f, 0.6f, 1.0f); glPopMatrix();
            }
            glPopMatrix();
        }
    } else {
        /* 🌌 星辰虛空神殿：巨型傾斜光環土星 ＋ 3 層旋轉星象儀巨環 ＋ 劃空流星雨！ */
        glPushMatrix();
        glTranslatef(-20.0f, 17.0f, -48.0f);
        glRotatef(t * 10.0f, 0, 1, 0);
        set_lit(0.36f, 0.12f, 0.56f, 0.24f, 0.08f, 0.42f, 1.0f);
        art_draw_sphere(10.5f, 20, 16);
        set_unlit(1.0f, 0.88f, 0.30f, 0.85f);
        glRotatef(70.0f, 1, 0, 0); art_draw_torus(17.5f, 1.1f, 6, 36);
        set_unlit(0.90f, 0.48f, 0.98f, 0.75f);
        art_draw_torus(21.2f, 0.48f, 6, 36);
        glPopMatrix();

        /* 3 層旋轉黃金星象儀巨環 */
        const float rc[3][3] = {{0.98f,0.80f,0.12f},{0.91f,0.47f,0.98f},{0.22f,0.74f,0.97f}};
        for (int i = 0; i < 3; i++) {
            set_unlit(rc[i][0], rc[i][1], rc[i][2], 0.52f);
            glPushMatrix(); glTranslatef(0, 4.0f + i * 2.0f, 0);
            glRotatef(80.0f + (i - 1) * 14.0f, 1, 0, 0);
            glRotatef(t * (12.0f + i * 6.0f) * (i % 2 ? -1 : 1), 0, 0, 1);
            art_draw_torus(30.0f + i * 7.5f, 0.22f, 6, 48);
            glPopMatrix();
        }
        /* 劃破星空的 3D 流星雨 */
        set_unlit(1.0f, 0.96f, 0.65f, 0.95f);
        for (int i = 0; i < 5; i++) {
            float u = fmodf(t * (0.35f + i * 0.08f) + i * 0.47f, 1.0f);
            glPushMatrix();
            glTranslatef(-52.0f + u * 104.0f, 28.0f - u * 16.0f, -34.0f + i * 8.0f);
            glRotatef(72.0f, 0, 0, 1);
            art_draw_cylinder(0.16f, 0.01f, 4.4f, 5);
            glPopMatrix();
        }
    }

    /* 氣象環境粒子（火星 / 雪花 / 電漿 / 螢火 / 海泡 / 星塵） */
    if (s->show_env_fx) {
        const MapInfo *mi = logic_get_map_info(map_id);
        set_unlit(mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 0.85f);
        glPointSize(3.6f);
        glBegin(GL_POINTS);
        for (int i = 0; i < 120; i++) {
            float sx = sinf(i * 12.9898f) * 24.0f;
            float sz = cosf(i * 78.233f) * 24.0f;
            float sy;
            if (map_id == MAP_ICE) sy = 22.0f - fmodf(t * (1.8f + (i % 4) * 0.5f) + i * 1.7f, 24.0f);
            else sy = -3.0f + fmodf(t * (1.5f + (i % 4) * 0.6f) + i * 1.9f, 25.0f);
            glVertex3f(sx + sinf(t + i) * 1.2f, sy, sz + cosf(t + i) * 1.2f);
        }
        glEnd();
    }
}

static void draw_living_board(const Scene3D *s, const GameEngine *eng) {
    MapId map_id = eng->map_id;
    const MapInfo *mi = logic_get_map_info(map_id);
    float ar = mi->accent_rgb[0], ag = mi->accent_rgb[1], ab = mi->accent_rgb[2];
    float t = s->elapsed;

    /* 棋盤浮島厚實基座 */
    set_lit(ar * 0.14f + 0.05f, ag * 0.14f + 0.05f, ab * 0.14f + 0.07f, 0.02f, 0.02f, 0.03f, 1.0f);
    glPushMatrix(); glTranslatef(0, -0.52f, 0); art_draw_box(DECK_W + 1.8f, 0.92f, DECK_H + 1.8f); glPopMatrix();
    glPushMatrix(); glTranslatef(0, -3.0f, 0); art_draw_cylinder(9.0f, 15.5f, 4.0f, 8); glPopMatrix();

    /* 發光外框邊條 */
    set_lit(ar, ag, ab, ar*0.5f, ag*0.5f, ab*0.5f, 1.0f);
    glPushMatrix(); glTranslatef(0, -0.02f, -(DECK_H*0.5f + 0.9f)); art_draw_box(DECK_W + 2.0f, 0.18f, 0.24f); glPopMatrix();
    glPushMatrix(); glTranslatef(0, -0.02f,  (DECK_H*0.5f + 0.9f)); art_draw_box(DECK_W + 2.0f, 0.18f, 0.24f); glPopMatrix();
    glPushMatrix(); glTranslatef(-(DECK_W*0.5f + 0.9f), -0.02f, 0); art_draw_box(0.24f, 0.18f, DECK_H + 2.0f); glPopMatrix();
    glPushMatrix(); glTranslatef( (DECK_W*0.5f + 0.9f), -0.02f, 0); art_draw_box(0.24f, 0.18f, DECK_H + 2.0f); glPopMatrix();

    /* 四角主題元素柱＋旋轉光晶 */
    const float corners[4][2] = {
        {-DECK_W*0.5f-1.0f,-DECK_H*0.5f-1.0f},{ DECK_W*0.5f+1.0f,-DECK_H*0.5f-1.0f},
        {-DECK_W*0.5f-1.0f, DECK_H*0.5f+1.0f},{ DECK_W*0.5f+1.0f, DECK_H*0.5f+1.0f}
    };
    for (int i = 0; i < 4; i++) {
        glPushMatrix(); glTranslatef(corners[i][0], 0, corners[i][1]);
        set_lit(0.14f, 0.14f, 0.20f, 0.02f,0.02f,0.04f, 1.0f);
        glPushMatrix(); glTranslatef(0, 0.95f, 0); art_draw_cylinder(0.55f, 0.30f, 2.0f, 6); glPopMatrix();
        set_unlit(ar, ag, ab, 1.0f);
        glPushMatrix(); glTranslatef(0, 2.25f, 0); glRotatef(t*75.0f + i*45, 0,1,0); art_draw_octahedron(0.42f); glPopMatrix();
        glPopMatrix();
    }

    /* 主棋盤表面與元素楚河發光帶 */
    set_lit(ar * 0.12f + 0.05f, ag * 0.12f + 0.06f, ab * 0.12f + 0.08f, ar*0.03f, ag*0.03f, ab*0.03f, 1.0f);
    glBegin(GL_QUADS);
    glNormal3f(0, 1, 0);
    glVertex3f(-DECK_W*0.5f, 0.01f, -DECK_H*0.5f); glVertex3f( DECK_W*0.5f, 0.01f, -DECK_H*0.5f);
    glVertex3f( DECK_W*0.5f, 0.01f,  DECK_H*0.5f); glVertex3f(-DECK_W*0.5f, 0.01f,  DECK_H*0.5f);
    glEnd();

    glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE);
    set_unlit(ar, ag, ab, 0.24f + sinf(t * 2.5f) * 0.07f);
    glBegin(GL_QUADS);
    glVertex3f(-GRID_W*0.5f, 0.025f, -CELL_SIZE*0.48f); glVertex3f( GRID_W*0.5f, 0.025f, -CELL_SIZE*0.48f);
    glVertex3f( GRID_W*0.5f, 0.025f,  CELL_SIZE*0.48f); glVertex3f(-GRID_W*0.5f, 0.025f,  CELL_SIZE*0.48f);
    glEnd();
    glDisable(GL_BLEND);

    /* 9×10 發光中國象棋格線＋九宮斜線 */
    set_unlit(ar * 0.7f + 0.3f, ag * 0.7f + 0.3f, ab * 0.7f + 0.3f, 0.9f);
    glLineWidth(2.0f);
    glBegin(GL_LINES);
    for (int y = 0; y < 10; y++) {
        float x0, z0, x1, z1;
        scene3d_grid_to_world(0, y, &x0, &z0); scene3d_grid_to_world(8, y, &x1, &z1);
        glVertex3f(x0, 0.03f, z0); glVertex3f(x1, 0.03f, z1);
    }
    for (int x = 0; x < 9; x++) {
        float x0, z0, x1, z1;
        if (x == 0 || x == 8) {
            scene3d_grid_to_world(x, 0, &x0, &z0); scene3d_grid_to_world(x, 9, &x1, &z1);
            glVertex3f(x0, 0.03f, z0); glVertex3f(x1, 0.03f, z1);
        } else {
            scene3d_grid_to_world(x, 0, &x0, &z0); scene3d_grid_to_world(x, 4, &x1, &z1);
            glVertex3f(x0, 0.03f, z0); glVertex3f(x1, 0.03f, z1);
            scene3d_grid_to_world(x, 5, &x0, &z0); scene3d_grid_to_world(x, 9, &x1, &z1);
            glVertex3f(x0, 0.03f, z0); glVertex3f(x1, 0.03f, z1);
        }
    }
    /* 九宮斜線 */
    const int pal_l[4][4] = {{3,0,5,2},{5,0,3,2},{3,7,5,9},{5,7,3,9}};
    for (int i = 0; i < 4; i++) {
        float x0, z0, x1, z1;
        scene3d_grid_to_world(pal_l[i][0], pal_l[i][1], &x0, &z0);
        scene3d_grid_to_world(pal_l[i][2], pal_l[i][3], &x1, &z1);
        glVertex3f(x0, 0.032f, z0); glVertex3f(x1, 0.032f, z1);
    }
    glEnd();

    /* 3 座橫跨楚河的立體元素拱橋！ */
    const int bcols[3] = { 1, 4, 7 };
    for (int i = 0; i < 3; i++) {
        float bx, bz; scene3d_grid_to_world(bcols[i], 4, &bx, &bz);
        set_lit(0.16f, 0.16f, 0.22f, 0.02f,0.02f,0.03f, 1.0f);
        glPushMatrix(); glTranslatef(bx, 0.045f, 0); art_draw_box(CELL_SIZE * 0.70f, 0.08f, CELL_SIZE * 1.04f); glPopMatrix();
        set_unlit(ar, ag, ab, 0.9f);
        for (int rs = -1; rs <= 1; rs += 2) {
            glPushMatrix(); glTranslatef(bx + rs * CELL_SIZE * 0.34f, 0.15f, 0); art_draw_box(0.08f, 0.22f, CELL_SIZE * 0.96f); glPopMatrix();
        }
    }

    /* 兩座九宮旋轉王座神紋環 ＋ 紅黑陣營聖火柱 */
    for (int i = 0; i < 2; i++) {
        float px, pz; scene3d_grid_to_world(4, i == 0 ? 1 : 8, &px, &pz);
        set_unlit(ar, ag, ab, 0.65f);
        glPushMatrix(); glTranslatef(px, 0.04f, pz); glRotatef(90,1,0,0); glRotatef(t*32*(i?1:-1), 0,0,1);
        art_draw_torus(1.55f, 0.045f, 6, 6); glPopMatrix();
    }
    const float br[4][3] = {{-3.2f,-(DECK_H*0.5f+0.7f),0},{3.2f,-(DECK_H*0.5f+0.7f),0},{-3.2f,(DECK_H*0.5f+0.7f),1},{3.2f,(DECK_H*0.5f+0.7f),1}};
    for (int i = 0; i < 4; i++) {
        glPushMatrix(); glTranslatef(br[i][0], 0, br[i][1]);
        set_lit(0.16f, 0.14f, 0.20f, 0,0,0, 1.0f);
        glPushMatrix(); glTranslatef(0, 0.55f, 0); art_draw_cylinder(0.32f, 0.22f, 1.2f, 6); glPopMatrix();
        if (br[i][2] > 0.5f) set_unlit(1.0f, 0.45f, 0.12f, 1.0f); else set_unlit(0.22f, 0.78f, 1.0f, 1.0f);
        glPushMatrix(); glTranslatef(0, 1.4f, 0); glRotatef(t*110, 0,1,0); art_draw_octahedron(0.28f); glPopMatrix();
        glPopMatrix();
    }

    /* 14 個活生生的 3D 楚河川流漂浮物（冒泡岩漿／漂浮冰塊／游魚蓮花／水母／星團！） */
    for (int i = 0; i < 14; i++) {
        float x = -GRID_W * 0.5f + fmodf((float)i * (GRID_W / 14.0f) + t * (1.2f + (i % 3) * 0.4f), GRID_W);
        float z = sinf(t * 2.2f + i * 1.1f) * (CELL_SIZE * 0.30f);
        float y = 0.10f + sinf(t * 3.4f + i) * 0.04f;
        set_unlit(i % 2 == 0 ? 1.0f : ar, i % 2 == 0 ? 0.90f : ag, i % 2 == 0 ? 0.50f : ab, 0.9f);
        glPushMatrix(); glTranslatef(x, y, z); glRotatef(t * 90.0f + i * 30, 0, 1, 0);
        if (map_id == MAP_MAGMA) art_draw_sphere(0.14f, 6, 5);
        else if (map_id == MAP_ICE) art_draw_box(0.34f, 0.06f, 0.28f);
        else art_draw_octahedron(0.15f);
        glPopMatrix();
    }
}

static void draw_relics_and_portals(const Scene3D *s, const GameEngine *eng) {
    float t = s->elapsed;
    /* 1. 戰場中路懸浮元素神符 */
    for (int i = 0; i < MAX_RELICS; i++) {
        if (!eng->relics[i].active) continue;
        float wx, wz; scene3d_grid_to_world(eng->relics[i].x, eng->relics[i].y, &wx, &wz);
        const RelicInfo *ri = logic_get_relic_info(eng->relics[i].type);
        glPushMatrix(); glTranslatef(wx, 0, wz);
        set_unlit(ri->rgb[0], ri->rgb[1], ri->rgb[2], 0.9f);
        glPushMatrix(); glTranslatef(0, 0.06f, 0); glRotatef(90,1,0,0); art_draw_torus(0.58f + sinf(t*4+i)*0.06f, 0.05f, 6, 18); glPopMatrix();
        glPushMatrix(); glTranslatef(0, 1.15f + sinf(t*3.2f+i)*0.18f, 0); glRotatef(t*130.0f, 0,1,0);
        art_draw_octahedron(0.36f);
        glRotatef(55, 1,0,0); art_draw_torus(0.52f, 0.038f, 6, 16);
        glPopMatrix();
        glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDepthMask(GL_FALSE);
        set_unlit(ri->rgb[0], ri->rgb[1], ri->rgb[2], 0.22f);
        glPushMatrix(); glTranslatef(0, 2.1f, 0); art_draw_cylinder(0.34f, 0.10f, 4.2f, 10); glPopMatrix();
        glDepthMask(GL_TRUE); glDisable(GL_BLEND);
        glPopMatrix();
    }

    /* 2. 3D 雙向空間傳送門 (A 青藍 ⇄ B 紫紅 垂直旋轉異次元法門！) */
    for (int i = 0; i < MAX_PORTALS; i++) {
        if (!eng->portals[i].active) continue;
        float wx, wz; scene3d_grid_to_world(eng->portals[i].x, eng->portals[i].y, &wx, &wz);
        bool is_a = (i == 0);
        float pr = is_a ? 0.22f : 0.78f, pg = is_a ? 0.78f : 0.45f, pb = 1.0f;
        glPushMatrix(); glTranslatef(wx, 0, wz);
        set_unlit(pr, pg, pb, 0.92f);
        glPushMatrix(); glTranslatef(0, 0.06f, 0); glRotatef(90,1,0,0); art_draw_torus(0.72f, 0.06f, 6, 22); glPopMatrix();
        glPushMatrix(); glTranslatef(0, 1.12f + sinf(t*2.8f + i*3.1f)*0.14f, 0); glRotatef(t*85.0f, 0,1,0);
        art_draw_torus(0.72f, 0.075f, 8, 24);
        set_unlit(1.0f, 0.92f, 0.98f, 0.9f);
        glRotatef(-t*200.0f, 0,0,1); art_draw_torus(0.52f, 0.038f, 6, 16);
        glPopMatrix();
        glPopMatrix();
    }
}

static void draw_markers_and_fx(const Scene3D *s, const GameEngine *eng) {
    float t = s->elapsed;
    /* 1. 合法棋步金色／紅色吃子鎖定環 */
    for (int i = 0; i < s->legal_move_count; i++) {
        const Move *m = &s->legal_moves[i];
        float wx, wz; scene3d_grid_to_world(m->to_x, m->to_y, &wx, &wz);
        bool cap = (m->captured_id >= 0);
        set_unlit(cap ? 0.96f : 1.0f, cap ? 0.24f : 0.88f, cap ? 0.28f : 0.24f, 0.95f);
        glPushMatrix(); glTranslatef(wx, 0.07f, wz); glRotatef(90,1,0,0);
        art_draw_torus(0.62f, 0.08f, 6, 20);
        glPopMatrix();
        if (cap) {
            glPushMatrix(); glTranslatef(wx, 1.55f, wz); glRotatef(90,1,0,0);
            float sc = 1.0f + sinf(t * 6.0f) * 0.09f; glScalef(sc, sc, 1);
            art_draw_torus(0.86f, 0.055f, 6, 22);
            glPopMatrix();
        }
    }

    /* 2. 技能目標選取發光光柱 */
    for (int i = 0; i < s->skill_target_count; i++) {
        float wx, wz; scene3d_grid_to_world(s->skill_targets[i].x, s->skill_targets[i].y, &wx, &wz);
        set_unlit(s->skill_target_rgb[0], s->skill_target_rgb[1], s->skill_target_rgb[2], 0.95f);
        glPushMatrix(); glTranslatef(wx, 0.08f, wz); glRotatef(90,1,0,0);
        art_draw_torus(0.76f + sinf(t*7.0f)*0.08f, 0.08f, 6, 20);
        glPopMatrix();
        glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDepthMask(GL_FALSE);
        set_unlit(s->skill_target_rgb[0], s->skill_target_rgb[1], s->skill_target_rgb[2], 0.30f);
        glPushMatrix(); glTranslatef(wx, 1.15f, wz); art_draw_cylinder(0.50f, 0.32f, 2.3f, 10); glPopMatrix();
        glDepthMask(GL_TRUE); glDisable(GL_BLEND);
    }

    /* 3. 棋聖指路金色拋物光軌 */
    if (s->has_hint) {
        float fx, fz, tx, tz;
        scene3d_grid_to_world(s->hint_move.from_x, s->hint_move.from_y, &fx, &fz);
        scene3d_grid_to_world(s->hint_move.to_x, s->hint_move.to_y, &tx, &tz);
        set_unlit(1.0f, 0.92f, 0.25f, 0.95f);
        glLineWidth(4.5f);
        glBegin(GL_LINE_STRIP);
        for (int k = 0; k <= 20; k++) {
            float u = (float)k / 20.0f;
            glVertex3f(lerpf(fx, tx, u), 0.8f + sinf(u * (float)M_PI) * 3.0f, lerpf(fz, tz, u));
        }
        glEnd();
    }

    /* 4. 進行中的 3D 技能終極大招動畫（隕石墜落 / 怒海巨型浪牆 / 黑洞坍縮！） */
    if (s->skill_vfx.active) {
        float r = clampf(s->skill_vfx.life / (s->skill_vfx.duration + 1e-4f), 0.0f, 1.0f);
        const SkillCastResult *sr = &s->skill_vfx.res;
        if (sr->skill == SKILL_MAGMA_METEOR && sr->target_id >= 0) {
            float wx, wz; scene3d_grid_to_world(eng->pieces[sr->target_id].x, eng->pieces[sr->target_id].y, &wx, &wz);
            glPushMatrix(); glTranslatef(wx, 24.0f * (1.0f - r*r) + 0.8f, wz); glRotatef(t*420, 0,1,0);
            set_unlit(1.0f, 0.45f, 0.08f, 1.0f); art_draw_octahedron(1.25f);
            set_unlit(1.0f, 0.92f, 0.30f, 0.9f); glTranslatef(0, 2.5f, 0); art_draw_cylinder(1.3f, 0.1f, 5.0f, 10);
            glPopMatrix();
        } else if (sr->skill == SKILL_OCEAN_TSUNAMI) {
            float wx = ((float)sr->col_x - 4.0f) * CELL_SIZE;
            float sz = (sr->faction == FACTION_RED) ? 9.5f : -9.5f;
            float ez = -sz;
            glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
            set_unlit(0.06f, 0.78f, 0.96f, 0.72f);
            glPushMatrix(); glTranslatef(wx, 1.8f, lerpf(sz, ez, ease_inout(r)));
            art_draw_box(CELL_SIZE * 1.45f, 3.6f, 1.4f);
            set_unlit(0.88f, 0.98f, 1.0f, 0.9f); glTranslatef(0, 1.75f, 0); art_draw_box(CELL_SIZE * 1.5f, 0.65f, 1.5f);
            glPopMatrix();
            glDisable(GL_BLEND);
        } else if (sr->skill == SKILL_COSMOS_SINGULARITY) {
            float wx, wz; scene3d_grid_to_world(sr->to_x, sr->to_y, &wx, &wz);
            float sc = r < 0.7f ? 0.3f + ease_out(r / 0.7f) * 1.3f : 1.6f * (1.0f - (r - 0.7f) / 0.3f);
            glPushMatrix(); glTranslatef(wx, 2.2f, wz); glScalef(sc, sc, sc); glRotatef(t * 420.0f, 0, 1, 0);
            set_unlit(0.03f, 0.01f, 0.08f, 1.0f); art_draw_sphere(0.9f, 14, 12);
            set_unlit(0.91f, 0.47f, 0.98f, 0.95f); glRotatef(70,1,0,0); art_draw_torus(2.0f, 0.16f, 8, 28);
            set_unlit(1.0f, 0.92f, 0.32f, 0.95f); glRotatef(60,0,1,0); art_draw_torus(1.5f, 0.10f, 6, 24);
            glPopMatrix();
        }
    }

    /* 5. 處決命中瞬間的 3D 貫穿光柱與兵種處決道具！ */
    if (s->anim_stage == ANIM_EXEC_SEQ && s->impact_fired) {
        float tx, tz; scene3d_grid_to_world(s->anim_move.move.to_x, s->anim_move.move.to_y, &tx, &tz);
        const MapInfo *mi = logic_get_map_info(eng->map_id);
        glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDepthMask(GL_FALSE);
        set_unlit(mi->accent_rgb[0], mi->accent_rgb[1], mi->accent_rgb[2], 0.72f);
        glPushMatrix(); glTranslatef(tx, 14.0f, tz); glRotatef(t*260, 0,1,0);
        art_draw_cylinder(s->is_final_kill ? 1.35f : 0.85f, 0.4f, 28.0f, 12);
        glPopMatrix();
        glDepthMask(GL_TRUE); glDisable(GL_BLEND);
    }

    /* 6. 碎裂粒子與地面擴散衝擊波 */
    for (int i = 0; i < MAX_SHARDS; i++) {
        if (!s->shards[i].active) continue;
        float a = 1.0f - s->shards[i].life / s->shards[i].max_life;
        set_unlit(s->shards[i].r, s->shards[i].g, s->shards[i].b, a);
        glPushMatrix(); glTranslatef(s->shards[i].x, s->shards[i].y, s->shards[i].z);
        glRotatef(s->shards[i].life * 420.0f, 1, 1, 0);
        art_draw_octahedron(0.18f);
        glPopMatrix();
    }
    glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDepthMask(GL_FALSE);
    for (int i = 0; i < MAX_WAVES; i++) {
        if (!s->waves[i].active) continue;
        float ratio = s->waves[i].life / s->waves[i].max_life;
        set_unlit(s->waves[i].r, s->waves[i].g, s->waves[i].b, (1.0f - ratio) * 0.9f);
        glPushMatrix(); glTranslatef(s->waves[i].x, 0.14f, s->waves[i].z);
        glRotatef(90,1,0,0);
        art_draw_torus(0.4f + ease_out(ratio) * s->waves[i].max_radius, 0.12f, 6, 24);
        glPopMatrix();
    }
    glDepthMask(GL_TRUE); glDisable(GL_BLEND);
}

void scene3d_render(Scene3D *s, const GameEngine *eng, int win_w, int win_h) {
    if (win_h <= 0) win_h = 1;
    const float bg_cols[MAP_COUNT][3] = {
        {0.08f,0.03f,0.02f}, {0.03f,0.09f,0.16f}, {0.04f,0.02f,0.10f},
        {0.02f,0.09f,0.06f}, {0.01f,0.09f,0.16f}, {0.03f,0.01f,0.08f}
    };
    const float *bg = bg_cols[eng->map_id];
    glViewport(0, 0, win_w, win_h);
    glClearColor(bg[0], bg[1], bg[2], 1.0f);
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

    glEnable(GL_DEPTH_TEST);
    glEnable(GL_NORMALIZE);
    glEnable(GL_FOG);
    float fog_c[4] = { bg[0]*1.3f, bg[1]*1.3f, bg[2]*1.3f, 1.0f };
    glFogfv(GL_FOG_COLOR, fog_c);
    glFogi(GL_FOG_MODE, GL_EXP2);
    glFogf(GL_FOG_DENSITY, 0.0075f);

    glMatrixMode(GL_PROJECTION);
    glLoadIdentity();
    gluPerspective(s->cur_fov, (double)win_w / (double)win_h, 0.15, 260.0);

    glMatrixMode(GL_MODELVIEW);
    glLoadIdentity();
    gluLookAt(s->cur_cam_pos[0], s->cur_cam_pos[1], s->cur_cam_pos[2],
              s->cur_cam_look[0], s->cur_cam_look[1], s->cur_cam_look[2], 0, 1, 0);

    /* 保存矩陣供滑鼠 3D Raycasting 點擊 */
    glGetDoublev(GL_MODELVIEW_MATRIX, s->mv_matrix);
    glGetDoublev(GL_PROJECTION_MATRIX, s->proj_matrix);
    glGetIntegerv(GL_VIEWPORT, s->viewport);

    /* 3D 雙向元素打光 */
    glEnable(GL_LIGHTING);
    glEnable(GL_LIGHT0);
    glEnable(GL_LIGHT1);
    const MapInfo *mi = logic_get_map_info(eng->map_id);
    float l0_pos[4] = { 16.0f, 34.0f, 22.0f, 0.0f };
    float l0_dif[4] = { 1.0f, 0.96f, 0.90f, 1.0f };
    float l0_amb[4] = { 0.34f, 0.34f, 0.38f, 1.0f };
    glLightfv(GL_LIGHT0, GL_POSITION, l0_pos);
    glLightfv(GL_LIGHT0, GL_DIFFUSE, l0_dif);
    glLightfv(GL_LIGHT0, GL_AMBIENT, l0_amb);

    float l1_pos[4] = { -20.0f, 14.0f, -20.0f, 0.0f };
    float l1_dif[4] = { mi->accent_rgb[0]*0.85f, mi->accent_rgb[1]*0.85f, mi->accent_rgb[2]*0.85f, 1.0f };
    glLightfv(GL_LIGHT1, GL_POSITION, l1_pos);
    glLightfv(GL_LIGHT1, GL_DIFFUSE, l1_dif);

    draw_world_env(s, eng->map_id);
    draw_living_board(s, eng);
    draw_relics_and_portals(s, eng);

    /* 繪製全場 32 尊多材質活靈 3D 英雄（含移動插值位置與處決中受害者！） */
    glEnable(GL_LIGHTING);
    for (int i = 0; i < eng->piece_count; i++) {
        const Piece *p = &eng->pieces[i];
        if (!p->alive) continue;
        bool is_mover = (s->anim_stage != ANIM_IDLE && s->anim_move.move.piece_id == p->id);
        /* 第一人稱俯衝飛行時隱藏自己身體避免穿模 */
        if (is_mover && (s->anim_stage == ANIM_FP_TRAVEL || s->anim_stage == ANIM_LAND_HOLD)) continue;

        float wx, wz, wy = 0.02f;
        scene3d_grid_to_world(p->x, p->y, &wx, &wz);
        if (is_mover) {
            float fx, fz, tx, tz;
            scene3d_grid_to_world(s->anim_move.move.from_x, s->anim_move.move.from_y, &fx, &fz);
            scene3d_grid_to_world(s->anim_move.move.to_x, s->anim_move.move.to_y, &tx, &tz);
            float t = clampf(s->stage_time / (s->stage_dur + 1e-4f), 0.0f, 1.0f);
            if (s->anim_stage == ANIM_DIVE_IN) { wx = fx; wz = fz; }
            else if (s->anim_stage == ANIM_TP_GLIDE) {
                wx = lerpf(fx, tx, ease_inout(t)); wz = lerpf(fz, tz, ease_inout(t));
                if (p->type == PIECE_N || s->anim_move.move.is_cannon_leap) wy += sinf(t * (float)M_PI) * 3.2f;
            } else if (s->anim_stage == ANIM_SHIELD_CLASH) {
                float u = (t < 0.45f) ? ease_out(t / 0.45f) : (1.0f - ease_inout((t - 0.45f) / 0.55f));
                wx = lerpf(fx, tx, u * 0.72f); wz = lerpf(fz, tz, u * 0.72f);
                if (t >= 0.45f) wy += sinf(((t - 0.45f) / 0.55f) * (float)M_PI) * 1.1f;
            } else if (s->anim_stage == ANIM_EXEC_SEQ) {
                float u = clampf(t / 0.58f, 0.0f, 1.0f);
                wx = lerpf(lerpf(fx, tx, 0.45f), tx, ease_out(u));
                wz = lerpf(lerpf(fz, tz, 0.45f), tz, ease_out(u));
                if (p->type == PIECE_K || p->type == PIECE_N) wy += sinf(u * (float)M_PI) * 3.2f;
            }
        }
        glPushMatrix();
        glTranslatef(wx, wy, wz);
        art_models_draw_piece(p, eng->map_id, s->elapsed, p->id == s->selected_piece_id, is_mover);
        glPopMatrix();
    }

    if (s->has_ghost_victim) {
        float vx, vz; scene3d_grid_to_world(s->ghost_victim.x, s->ghost_victim.y, &vx, &vz);
        glPushMatrix(); glTranslatef(vx, 0.02f, vz);
        art_models_draw_piece(&s->ghost_victim, eng->map_id, s->elapsed, false, false);
        glPopMatrix();
    }

    draw_markers_and_fx(s, eng);
    glDisable(GL_FOG);
}

/* ================= 滑鼠 3D Raycast 精準點擊拾取 ================= */

static bool ray_sphere_hit(const double ro[3], const double rd[3], double cx, double cy, double cz, double rad, double *out_t) {
    double ox = ro[0] - cx, oy = ro[1] - cy, oz = ro[2] - cz;
    double b = ox*rd[0] + oy*rd[1] + oz*rd[2];
    double c = ox*ox + oy*oy + oz*oz - rad*rad;
    double disc = b*b - c;
    if (disc < 0.0) return false;
    double t = -b - sqrt(disc);
    if (t < 0.0) t = -b + sqrt(disc);
    if (t < 0.0) return false;
    *out_t = t;
    return true;
}

PickResult scene3d_pick(const Scene3D *s, const GameEngine *eng, int mx, int my) {
    PickResult res = { PICK_NONE, -1, 0, 0 };
    if (s->is_title_mode || s->anim_stage != ANIM_IDLE || s->skill_vfx.active) return res;

    double win_x = (double)mx;
    double win_y = (double)(s->viewport[3] - my);
    double p0[3], p1[3];
    if (!gluUnProject(win_x, win_y, 0.0, s->mv_matrix, s->proj_matrix, s->viewport, &p0[0], &p0[1], &p0[2])) return res;
    if (!gluUnProject(win_x, win_y, 1.0, s->mv_matrix, s->proj_matrix, s->viewport, &p1[0], &p1[1], &p1[2])) return res;

    double rd[3] = { p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2] };
    double len = sqrt(rd[0]*rd[0] + rd[1]*rd[1] + rd[2]*rd[2]) + 1e-9;
    rd[0] /= len; rd[1] /= len; rd[2] /= len;

    /* 1. 優先命中技能目標選取光柱 */
    if (s->skill_target_count > 0) {
        double best_t = 1e9; int best_i = -1;
        for (int i = 0; i < s->skill_target_count; i++) {
            float wx, wz; scene3d_grid_to_world(s->skill_targets[i].x, s->skill_targets[i].y, &wx, &wz);
            double t;
            if (ray_sphere_hit(p0, rd, wx, 1.0, wz, 1.05, &t) && t < best_t) { best_t = t; best_i = i; }
        }
        if (best_i >= 0) {
            res.kind = PICK_SKILL_TARGET; res.index = best_i;
            res.x = s->skill_targets[best_i].x; res.y = s->skill_targets[best_i].y;
            return res;
        }
    }

    /* 2. 命中合法棋步圓環 */
    if (s->legal_move_count > 0) {
        double best_t = 1e9; int best_i = -1;
        for (int i = 0; i < s->legal_move_count; i++) {
            float wx, wz; scene3d_grid_to_world(s->legal_moves[i].to_x, s->legal_moves[i].to_y, &wx, &wz);
            double t;
            if (ray_sphere_hit(p0, rd, wx, 0.55, wz, 0.95, &t) && t < best_t) { best_t = t; best_i = i; }
        }
        if (best_i >= 0) {
            res.kind = PICK_MOVE; res.index = best_i;
            res.x = s->legal_moves[best_i].to_x; res.y = s->legal_moves[best_i].to_y;
            return res;
        }
    }

    /* 3. 命中 3D 英雄包圍球 */
    double best_t = 1e9; int best_pid = -1;
    for (int i = 0; i < eng->piece_count; i++) {
        if (!eng->pieces[i].alive) continue;
        float wx, wz; scene3d_grid_to_world(eng->pieces[i].x, eng->pieces[i].y, &wx, &wz);
        double t;
        if (ray_sphere_hit(p0, rd, wx, 1.15, wz, 0.98, &t) && t < best_t) { best_t = t; best_pid = i; }
    }
    if (best_pid >= 0) {
        res.kind = PICK_PIECE; res.index = best_pid;
        res.x = eng->pieces[best_pid].x; res.y = eng->pieces[best_pid].y;
        return res;
    }

    /* 4. 命中棋盤平面格點 */
    if (fabs(rd[1]) > 1e-5) {
        double t = (0.02 - p0[1]) / rd[1];
        if (t > 0.0) {
            double hx = p0[0] + rd[0] * t;
            double hz = p0[2] + rd[2] * t;
            int gx = (int)floor(hx / CELL_SIZE + 4.5);
            int gy = (int)floor(hz / CELL_SIZE + 5.0);
            if (gx >= 0 && gx < BOARD_COLS && gy >= 0 && gy < BOARD_ROWS) {
                res.kind = PICK_TILE; res.x = gx; res.y = gy;
            }
        }
    }
    return res;
}
