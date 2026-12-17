/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 多材質活靈 3D 英雄／騎士／巨獸／展翼巨龍建模 (art_models.h)
 * ========================================================================== */
#ifndef CHRONO_ART_MODELS_H
#define CHRONO_ART_MODELS_H

#include "../../logic/c/game_types.h"

void art_models_init(void);
void art_models_shutdown(void);

/* 繪製單尊完整活靈 3D 英雄（含 6 地圖專屬造型、環繞微粒、聖盾／冰封／Lv2覺醒／Lv3霸主特效） */
void art_models_draw_piece(const Piece *p, MapId map_id, float elapsed, bool is_selected, bool is_moving);

/* 繪製輔助基本幾何（供 scene3d 共用） */
void art_draw_box(float sx, float sy, float sz);
void art_draw_cylinder(float r_bot, float r_top, float h, int slices);
void art_draw_sphere(float r, int slices, int stacks);
void art_draw_torus(float R, float r, int sides, int rings);
void art_draw_octahedron(float r);

#endif /* CHRONO_ART_MODELS_H */
