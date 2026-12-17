/* ==========================================================================
 * 遊戲美術分支：純 C OpenGL 多材質活靈 3D 英雄、重甲騎士飛馬與活體巨龍建模 (art_models.c)
 * 徹底去除圓盤棋子底座與單色塑像感！支援 6 大元素地圖變體與 Lv.1~Lv.3 進化特效！
 * ========================================================================== */
#include "art_models.h"
#include <windows.h>
#include <GL/gl.h>
#include <GL/glu.h>
#include <math.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

static GLUquadric *g_quad = NULL;

void art_models_init(void) {
    if (!g_quad) {
        g_quad = gluNewQuadric();
        gluQuadricNormals(g_quad, GLU_SMOOTH);
    }
}

void art_models_shutdown(void) {
    if (g_quad) {
        gluDeleteQuadric(g_quad);
        g_quad = NULL;
    }
}

static void set_mat(float r, float g, float b, float em_r, float em_g, float em_b, float shininess, float alpha) {
    float diff[4] = { r, g, b, alpha };
    float amb[4]  = { r * 0.36f, g * 0.36f, b * 0.36f, alpha };
    float spec[4] = { 0.65f, 0.65f, 0.65f, alpha };
    float emis[4] = { em_r, em_g, em_b, 1.0f };
    glMaterialfv(GL_FRONT_AND_BACK, GL_DIFFUSE, diff);
    glMaterialfv(GL_FRONT_AND_BACK, GL_AMBIENT, amb);
    glMaterialfv(GL_FRONT_AND_BACK, GL_SPECULAR, spec);
    glMaterialfv(GL_FRONT_AND_BACK, GL_EMISSION, emis);
    glMaterialf(GL_FRONT_AND_BACK, GL_SHININESS, shininess);
    glColor4f(r, g, b, alpha);
}

typedef struct {
    float beast[3];
    float armor[3];
    float energy[3];
    float cloth[3];
} FactionPalette;

static FactionPalette get_palette(MapId map_id, Faction f) {
    FactionPalette p;
    bool red = (f == FACTION_RED);
    p.cloth[0] = red ? 0.86f : 0.12f;
    p.cloth[1] = red ? 0.14f : 0.32f;
    p.cloth[2] = red ? 0.16f : 0.88f;

    switch (map_id) {
        case MAP_ICE:
            if (red) { p.beast[0]=0.86f;p.beast[1]=0.82f;p.beast[2]=0.90f; p.armor[0]=0.90f;p.armor[1]=0.32f;p.armor[2]=0.42f; p.energy[0]=1.0f;p.energy[1]=0.55f;p.energy[2]=0.68f; }
            else     { p.beast[0]=0.18f;p.beast[1]=0.45f;p.beast[2]=0.65f; p.armor[0]=0.80f;p.armor[1]=0.92f;p.armor[2]=1.0f;  p.energy[0]=0.25f;p.energy[1]=0.82f;p.energy[2]=1.0f; }
            break;
        case MAP_THUNDER:
            if (red) { p.beast[0]=0.55f;p.beast[1]=0.18f;p.beast[2]=0.16f; p.armor[0]=0.96f;p.armor[1]=0.76f;p.armor[2]=0.15f; p.energy[0]=1.0f;p.energy[1]=0.92f;p.energy[2]=0.25f; }
            else     { p.beast[0]=0.18f;p.beast[1]=0.10f;p.beast[2]=0.34f; p.armor[0]=0.62f;p.armor[1]=0.68f;p.armor[2]=0.82f; p.energy[0]=0.78f;p.energy[1]=0.45f;p.energy[2]=1.0f; }
            break;
        case MAP_FOREST:
            if (red) { p.beast[0]=0.56f;p.beast[1]=0.36f;p.beast[2]=0.28f; p.armor[0]=0.84f;p.armor[1]=0.32f;p.armor[2]=0.42f; p.energy[0]=1.0f;p.energy[1]=0.56f;p.energy[2]=0.78f; }
            else     { p.beast[0]=0.14f;p.beast[1]=0.34f;p.beast[2]=0.24f; p.armor[0]=0.30f;p.armor[1]=0.80f;p.armor[2]=0.64f; p.energy[0]=0.25f;p.energy[1]=0.96f;p.energy[2]=0.65f; }
            break;
        case MAP_OCEAN:
            if (red) { p.beast[0]=0.72f;p.beast[1]=0.25f;p.beast[2]=0.34f; p.armor[0]=0.95f;p.armor[1]=0.74f;p.armor[2]=0.22f; p.energy[0]=1.0f;p.energy[1]=0.62f;p.energy[2]=0.56f; }
            else     { p.beast[0]=0.08f;p.beast[1]=0.36f;p.beast[2]=0.48f; p.armor[0]=0.32f;p.armor[1]=0.84f;p.armor[2]=0.92f; p.energy[0]=0.15f;p.energy[1]=0.95f;p.energy[2]=1.0f; }
            break;
        case MAP_COSMOS:
            if (red) { p.beast[0]=0.45f;p.beast[1]=0.14f;p.beast[2]=0.34f; p.armor[0]=0.98f;p.armor[1]=0.80f;p.armor[2]=0.20f; p.energy[0]=1.0f;p.energy[1]=0.86f;p.energy[2]=0.35f; }
            else     { p.beast[0]=0.16f;p.beast[1]=0.08f;p.beast[2]=0.32f; p.armor[0]=0.82f;p.armor[1]=0.64f;p.armor[2]=0.98f; p.energy[0]=0.92f;p.energy[1]=0.48f;p.energy[2]=1.0f; }
            break;
        default: /* MAGMA */
            if (red) { p.beast[0]=0.46f;p.beast[1]=0.16f;p.beast[2]=0.10f; p.armor[0]=0.95f;p.armor[1]=0.62f;p.armor[2]=0.12f; p.energy[0]=1.0f;p.energy[1]=0.55f;p.energy[2]=0.10f; }
            else     { p.beast[0]=0.16f;p.beast[1]=0.15f;p.beast[2]=0.22f; p.armor[0]=0.45f;p.armor[1]=0.52f;p.armor[2]=0.62f; p.energy[0]=0.30f;p.energy[1]=0.65f;p.energy[2]=1.0f; }
            break;
    }
    return p;
}

static void mat_steel(void) { set_mat(0.88f, 0.92f, 0.96f, 0.06f, 0.08f, 0.10f, 96.0f, 1.0f); }
static void mat_gold(void)  { set_mat(0.98f, 0.78f, 0.18f, 0.15f, 0.10f, 0.02f, 84.0f, 1.0f); }
static void mat_iron(void)  { set_mat(0.18f, 0.20f, 0.25f, 0.02f, 0.02f, 0.03f, 45.0f, 1.0f); }
static void mat_wood(void)  { set_mat(0.42f, 0.26f, 0.14f, 0.02f, 0.01f, 0.00f, 14.0f, 1.0f); }
static void mat_ivory(void) { set_mat(0.95f, 0.91f, 0.80f, 0.05f, 0.04f, 0.02f, 36.0f, 1.0f); }
static void mat_skin(void)  { set_mat(0.92f, 0.74f, 0.60f, 0.04f, 0.02f, 0.02f, 12.0f, 1.0f); }
static void mat_cloth(const FactionPalette *p)  { set_mat(p->cloth[0], p->cloth[1], p->cloth[2], p->cloth[0]*0.22f, p->cloth[1]*0.22f, p->cloth[2]*0.22f, 18.0f, 1.0f); }
static void mat_beast(const FactionPalette *p)  { set_mat(p->beast[0], p->beast[1], p->beast[2], p->beast[0]*0.15f, p->beast[1]*0.15f, p->beast[2]*0.15f, 28.0f, 1.0f); }
static void mat_armor(const FactionPalette *p)  { set_mat(p->armor[0], p->armor[1], p->armor[2], p->armor[0]*0.16f, p->armor[1]*0.16f, p->armor[2]*0.16f, 72.0f, 1.0f); }
static void mat_energy(const FactionPalette *p) { set_mat(p->energy[0], p->energy[1], p->energy[2], p->energy[0]*0.85f, p->energy[1]*0.85f, p->energy[2]*0.85f, 90.0f, 1.0f); }

/* ================= 基本 3D 幾何繪製函式 ================= */

void art_draw_box(float sx, float sy, float sz) {
    float x = sx * 0.5f, y = sy * 0.5f, z = sz * 0.5f;
    glBegin(GL_QUADS);
    glNormal3f(0, 0, 1);  glVertex3f(-x,-y,z); glVertex3f(x,-y,z); glVertex3f(x,y,z); glVertex3f(-x,y,z);
    glNormal3f(0, 0,-1);  glVertex3f(x,-y,-z); glVertex3f(-x,-y,-z); glVertex3f(-x,y,-z); glVertex3f(x,y,-z);
    glNormal3f(0, 1, 0);  glVertex3f(-x,y,z); glVertex3f(x,y,z); glVertex3f(x,y,-z); glVertex3f(-x,y,-z);
    glNormal3f(0,-1, 0);  glVertex3f(-x,-y,-z); glVertex3f(x,-y,-z); glVertex3f(x,-y,z); glVertex3f(-x,-y,z);
    glNormal3f(1, 0, 0);  glVertex3f(x,-y,z); glVertex3f(x,-y,-z); glVertex3f(x,y,-z); glVertex3f(x,y,z);
    glNormal3f(-1,0, 0);  glVertex3f(-x,-y,-z); glVertex3f(-x,-y,z); glVertex3f(-x,y,z); glVertex3f(-x,y,-z);
    glEnd();
}

void art_draw_cylinder(float r_bot, float r_top, float h, int slices) {
    if (!g_quad) art_models_init();
    glPushMatrix();
    glRotatef(-90.0f, 1, 0, 0);
    glTranslatef(0, 0, -h * 0.5f);
    gluCylinder(g_quad, r_bot, r_top, h, slices, 1);
    if (r_bot > 0.001f) { glRotatef(180, 1, 0, 0); gluDisk(g_quad, 0, r_bot, slices, 1); glRotatef(180, 1, 0, 0); }
    if (r_top > 0.001f) { glTranslatef(0, 0, h); gluDisk(g_quad, 0, r_top, slices, 1); }
    glPopMatrix();
}

void art_draw_sphere(float r, int slices, int stacks) {
    if (!g_quad) art_models_init();
    gluSphere(g_quad, r, slices, stacks);
}

void art_draw_torus(float R, float r, int sides, int rings) {
    for (int i = 0; i < rings; i++) {
        float t0 = (float)i / rings * 2.0f * (float)M_PI;
        float t1 = (float)(i + 1) / rings * 2.0f * (float)M_PI;
        glBegin(GL_QUAD_STRIP);
        for (int j = 0; j <= sides; j++) {
            float p = (float)j / sides * 2.0f * (float)M_PI;
            float cp = cosf(p), sp = sinf(p);
            for (int k = 0; k < 2; k++) {
                float t = (k == 0) ? t0 : t1;
                float ct = cosf(t), st = sinf(t);
                glNormal3f(ct * cp, st * cp, sp);
                glVertex3f((R + r * cp) * ct, (R + r * cp) * st, r * sp);
            }
        }
        glEnd();
    }
}

void art_draw_octahedron(float r) {
    const float v[6][3] = {{0,r,0},{r,0,0},{0,0,r},{-r,0,0},{0,0,-r},{0,-r,0}};
    const int f[8][3] = {{0,2,1},{0,3,2},{0,4,3},{0,1,4},{5,1,2},{5,2,3},{5,3,4},{5,4,1}};
    glBegin(GL_TRIANGLES);
    for (int i = 0; i < 8; i++) {
        const float *a = v[f[i][0]], *b = v[f[i][1]], *c = v[f[i][2]];
        float nx = a[0] + b[0] + c[0], ny = a[1] + b[1] + c[1], nz = a[2] + b[2] + c[2];
        float len = sqrtf(nx*nx + ny*ny + nz*nz) + 1e-5f;
        glNormal3f(nx/len, ny/len, nz/len);
        glVertex3fv(a); glVertex3fv(b); glVertex3fv(c);
    }
    glEnd();
}

/* 飄揚三段絲綢披風 / 戰旗 */
static void draw_flutter_cape(const FactionPalette *pal, float width, float seg_len, float t, float boost) {
    mat_cloth(pal);
    glPushMatrix();
    for (int i = 0; i < 3; i++) {
        float ang = 10.0f + sinf(t * 5.2f * boost - i * 0.9f) * (10.0f + i * 5.0f);
        glRotatef(ang, 1, 0, 0);
        glTranslatef(0, -seg_len * 0.5f, 0);
        art_draw_box(width * (1.0f + i * 0.14f), seg_len * 1.05f, 0.045f);
        glTranslatef(0, -seg_len * 0.5f, 0);
    }
    glPopMatrix();
}

/* 動態拍動奇幻元素巨翼（四羽分層！） */
static void draw_wings(const FactionPalette *pal, float scale, float flap_deg) {
    for (int side = -1; side <= 1; side += 2) {
        glPushMatrix();
        glTranslatef(side * 0.26f, 0, 0);
        glRotatef(side * flap_deg, 0, 0, 1);
        mat_gold();
        glPushMatrix();
        glTranslatef(side * 0.25f * scale, 0.20f * scale, -0.05f);
        glRotatef(-side * 65.0f, 0, 0, 1);
        art_draw_cylinder(0.035f * scale, 0.025f * scale, 0.65f * scale, 6);
        glPopMatrix();
        for (int f = 0; f < 4; f++) {
            if (f == 0) mat_armor(pal); else mat_energy(pal);
            glPushMatrix();
            glTranslatef(side * (0.36f + f * 0.12f) * scale, (0.30f - f * 0.16f) * scale, (-0.08f - f * 0.14f) * scale);
            glRotatef(-28.0f - f * 10.0f, 1, 0, 0);
            glRotatef(-side * (56.0f - f * 5.0f), 0, 0, 1);
            art_draw_cylinder(0.09f * scale, 0.005f, (0.92f - f * 0.14f) * scale, 5);
            glPopMatrix();
        }
        glPopMatrix();
    }
}

/* 雙關節多材質人形腿 */
static void draw_leg(float thigh_deg, float shin_deg, float splay_deg) {
    glPushMatrix();
    glRotatef(thigh_deg, 1, 0, 0);
    glRotatef(splay_deg, 0, 0, 1);
    mat_iron();
    glTranslatef(0, -0.15f, 0);
    art_draw_cylinder(0.08f, 0.092f, 0.30f, 7);
    glTranslatef(0, -0.15f, 0);
    mat_gold();
    glPushMatrix(); glTranslatef(0, 0, 0.055f); art_draw_octahedron(0.08f); glPopMatrix();
    glRotatef(shin_deg, 1, 0, 0);
    mat_iron();
    glTranslatef(0, -0.16f, 0);
    art_draw_cylinder(0.072f, 0.08f, 0.32f, 7);
    glTranslatef(0, -0.16f, 0.06f);
    art_draw_box(0.14f, 0.08f, 0.24f);
    glPopMatrix();
}

/* ================= 七大兵種活靈 3D 建模 ================= */

static void draw_king(const FactionPalette *pal, MapId map_id, float t, float boost) {
    /* 1. 腳下盤繞升騰的 3D 元素靈龍！ */
    glPushMatrix();
    glRotatef(t * 75.0f, 0, 1, 0);
    mat_energy(pal);
    for (int i = 0; i < 16; i++) {
        float a = (float)i / 16.0f * 2.15f * (float)M_PI;
        float r = 0.66f - i * 0.012f;
        glPushMatrix();
        glTranslatef(cosf(a) * r, 0.18f + i * 0.075f, sinf(a) * r);
        art_draw_sphere(i == 15 ? 0.12f : 0.068f, 7, 6);
        glPopMatrix();
    }
    glPopMatrix();

    /* 2. 凌空懸浮神皇本體 */
    glPushMatrix();
    glTranslatef(0, 0.30f + sinf(t * 2.4f) * 0.12f, 0);

    glPushMatrix(); glTranslatef(-0.16f, 0.60f, 0.04f); draw_leg(-28.0f, 46.0f, 7.0f); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.16f, 0.60f,-0.02f); draw_leg( 10.0f, 14.0f,-6.0f); glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.64f, 0);
    glRotatef(-8.0f, 0, 1, 0);
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.14f, 0); art_draw_cylinder(0.28f, 0.21f, 0.36f, 8); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.08f, 0); glRotatef(90,1,0,0); art_draw_torus(0.24f, 0.045f, 6, 14); glPopMatrix();
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.50f, 0); art_draw_cylinder(0.22f, 0.35f, 0.50f, 8); glPopMatrix();
    mat_energy(pal);glPushMatrix(); glTranslatef(0, 0.54f, 0.31f); art_draw_octahedron(0.13f); glPopMatrix();

    /* 雙肩黃金龍鱗肩甲 */
    mat_gold();
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix();
        glTranslatef(s * 0.44f, 0.74f, 0);
        glRotatef(-s * 42.0f, 0, 0, 1);
        art_draw_cylinder(0.22f, 0.02f, 0.38f, 5);
        glPopMatrix();
    }

    /* 寬大動態神皇巨翼 */
    glPushMatrix();
    glTranslatef(0, 0.70f, -0.20f);
    draw_wings(pal, 1.28f, sinf(t * 4.2f * boost) * (boost > 1.8f ? 32.0f : 18.0f));
    glPopMatrix();

    /* 三段紅藍帝王披風 */
    glPushMatrix();
    glTranslatef(0, 0.72f, -0.26f);
    glRotatef(14.0f, 1, 0, 0);
    draw_flutter_cape(pal, 0.66f, 0.36f, t, boost);
    glPopMatrix();

    /* 寫實臉龐、轉頭張望與 6 大地圖專屬冠冕！ */
    glPushMatrix();
    glTranslatef(0, 0.94f, 0.02f);
    glRotatef(sinf(t * 1.4f) * 14.0f, 0, 1, 0);
    mat_skin();  art_draw_sphere(0.175f, 10, 8);
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.07f, -0.01f); art_draw_sphere(0.185f, 10, 6); glPopMatrix();
    mat_energy(pal);
    glPushMatrix(); glTranslatef(-0.07f, 0.01f, 0.16f); art_draw_sphere(0.032f, 6, 6); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.07f, 0.01f, 0.16f); art_draw_sphere(0.032f, 6, 6); glPopMatrix();

    if (map_id == MAP_MAGMA) {
        for (int s = -1; s <= 1; s += 2) {
            glPushMatrix(); glTranslatef(s * 0.22f, 0.28f, 0.02f); glRotatef(-s * 28.0f, 0, 0, 1);
            art_draw_cylinder(0.06f, 0.01f, 0.44f, 5); glPopMatrix();
        }
    } else if (map_id == MAP_ICE) {
        for (int i = -2; i <= 2; i++) {
            float h = 0.44f - fabsf((float)i) * 0.08f;
            glPushMatrix(); glTranslatef(i * 0.09f, 0.26f, 0.04f); glRotatef(-i * 10.0f, 0, 0, 1);
            art_draw_cylinder(0.05f, 0.005f, h, 4); glPopMatrix();
        }
    } else if (map_id == MAP_OCEAN) {
        mat_gold();
        for (int i = -1; i <= 1; i++) {
            glPushMatrix(); glTranslatef(i * 0.13f, 0.30f, 0.04f);
            art_draw_cylinder(0.045f, 0.005f, i == 0 ? 0.46f : 0.34f, 4); glPopMatrix();
        }
    } else if (map_id == MAP_COSMOS) {
        glPushMatrix(); glTranslatef(0, 0.36f, 0); art_draw_octahedron(0.16f); glPopMatrix();
        mat_gold();
        glPushMatrix(); glTranslatef(0, -0.10f, -0.34f); glRotatef(25.0f, 1, 0, 0); glRotatef(t * 40.0f, 0, 0, 1);
        art_draw_torus(0.80f, 0.038f, 6, 22); glPopMatrix();
    } else {
        mat_gold();
        glPushMatrix(); glTranslatef(0, 0.24f, 0); art_draw_cylinder(0.18f, 0.22f, 0.20f, 6); glPopMatrix();
        mat_energy(pal);
        glPushMatrix(); glTranslatef(0, 0.44f, 0.05f); art_draw_octahedron(0.12f); glPopMatrix();
    }
    glPopMatrix();

    /* 左手凝聚懸浮法球 */
    glPushMatrix();
    glTranslatef(-0.42f, 0.66f, 0.08f);
    glRotatef(-48.0f + sinf(t * 3.0f) * 8.0f, 1, 0, 0);
    mat_armor(pal); glPushMatrix(); glTranslatef(0, -0.16f, 0); art_draw_cylinder(0.068f, 0.075f, 0.34f, 7); glPopMatrix();
    mat_energy(pal); glPushMatrix(); glTranslatef(0, -0.38f, 0.36f); glRotatef(t * 110.0f, 0, 1, 0); art_draw_octahedron(0.16f); glPopMatrix();
    glPopMatrix();

    /* 右手斜持鍛鋼巨劍（深海版為黃金三叉戟！） */
    glPushMatrix();
    glTranslatef(0.42f, 0.66f, 0.08f);
    glRotatef(-20.0f + sinf(t * 3.0f) * 9.0f, 1, 0, 0);
    mat_armor(pal); glPushMatrix(); glTranslatef(0, -0.17f, 0); art_draw_cylinder(0.07f, 0.078f, 0.36f, 7); glPopMatrix();
    glTranslatef(0, -0.40f, 0.20f);
    glRotatef(56.0f, 1, 0, 0);
    if (map_id == MAP_OCEAN) {
        mat_gold();
        glPushMatrix(); glTranslatef(0, 0.72f, 0); art_draw_cylinder(0.038f, 0.036f, 1.50f, 6); glPopMatrix();
        glPushMatrix(); glTranslatef(0, 1.38f, 0); art_draw_box(0.44f, 0.08f, 0.08f); glPopMatrix();
        mat_energy(pal);
        for (int i = -1; i <= 1; i++) {
            glPushMatrix(); glTranslatef(i * 0.17f, i == 0 ? 1.66f : 1.56f, 0);
            art_draw_cylinder(0.055f, 0.005f, i == 0 ? 0.52f : 0.38f, 4); glPopMatrix();
        }
    } else {
        mat_steel();  glPushMatrix(); glTranslatef(0, 0.88f, 0); art_draw_box(0.10f, 1.48f, 0.052f); glPopMatrix();
        mat_energy(pal); glPushMatrix(); glTranslatef(0, 0.88f, 0); art_draw_box(0.17f, 1.40f, 0.025f); glPopMatrix();
        mat_gold();   glPushMatrix(); glTranslatef(0, 0.18f, 0); art_draw_box(0.50f, 0.09f, 0.13f); glPopMatrix();
        mat_iron();   glPushMatrix(); glTranslatef(0, 0.01f, 0); art_draw_cylinder(0.04f, 0.038f, 0.30f, 6); glPopMatrix();
    }
    glPopMatrix();

    glPopMatrix();
    glPopMatrix();
}

static void draw_assassin(const FactionPalette *pal, float t, float boost) {
    /* 腳下旋轉疾風氣流 */
    mat_energy(pal);
    glPushMatrix();
    glTranslatef(0, 0.16f, 0);
    glRotatef(80.0f, 1, 0, 0);
    glRotatef(t * 140.0f, 0, 0, 1);
    art_draw_torus(0.44f, 0.032f, 6, 18);
    glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.22f + sinf(t * 3.4f * boost) * 0.09f, 0);
    glPushMatrix(); glTranslatef(-0.18f, 0.56f, 0.14f); draw_leg(-56.0f, 76.0f, 8.0f); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.20f, 0.56f,-0.18f); draw_leg( 40.0f, 26.0f,-10.0f); glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.58f, 0.02f);
    glRotatef(20.0f, 1, 0, 0);
    glRotatef(18.0f, 0, 1, 0);
    mat_iron();  glPushMatrix(); glTranslatef(0, 0.25f, 0); art_draw_cylinder(0.18f, 0.25f, 0.50f, 6); glPopMatrix();
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.34f, 0); art_draw_box(0.42f, 0.28f, 0.30f); glPopMatrix();
    mat_gold();  glPushMatrix(); glTranslatef(0, 0.08f, 0); glRotatef(90,1,0,0); art_draw_torus(0.22f, 0.045f, 6, 12); glPopMatrix();

    /* 飄逸雙絲帶 */
    glPushMatrix(); glTranslatef(-0.10f, 0.54f, -0.18f); glRotatef(52.0f, 1, 0, 0); draw_flutter_cape(pal, 0.16f, 0.28f, t, boost); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.10f, 0.54f, -0.18f); glRotatef(56.0f, 1, 0, 0); draw_flutter_cape(pal, 0.14f, 0.26f, t + 1.0f, boost); glPopMatrix();

    /* 兜帽面甲頭顱 */
    glPushMatrix();
    glTranslatef(0, 0.68f, 0.04f);
    glRotatef(-16.0f, 1, 0, 0);
    mat_iron(); art_draw_sphere(0.18f, 9, 8);
    mat_energy(pal); glPushMatrix(); glTranslatef(0, 0.02f, 0.12f); art_draw_box(0.24f, 0.052f, 0.14f); glPopMatrix();
    glPopMatrix();

    /* 雙手鍛鋼弧光太刀 */
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix();
        glTranslatef(s * 0.33f, 0.45f, s < 0 ? 0.14f : -0.04f);
        glRotatef((s < 0 ? -34.0f : 26.0f) + sinf(t * 3.8f * boost + s) * 14.0f, 1, 0, 0);
        glRotatef(-s * 34.0f, 0, 0, 1);
        mat_armor(pal); glPushMatrix(); glTranslatef(0, -0.16f, 0); art_draw_cylinder(0.058f, 0.068f, 0.34f, 6); glPopMatrix();
        glTranslatef(0, -0.34f, 0.06f);
        glRotatef(s < 0 ? 64.0f : -72.0f, 1, 0, 0);
        mat_steel();    glPushMatrix(); glTranslatef(0, 0.48f, 0); art_draw_box(0.058f, 1.02f, 0.032f); glPopMatrix();
        mat_energy(pal);glPushMatrix(); glTranslatef(0.015f, 0.48f, 0); art_draw_box(0.09f, 0.94f, 0.018f); glPopMatrix();
        mat_gold();     art_draw_box(0.22f, 0.055f, 0.075f);
        glPopMatrix();
    }
    glPopMatrix();
    glPopMatrix();
}

static void draw_elephant(const FactionPalette *pal, MapId map_id, float t, float boost) {
    const float legs[4][3] = {{-0.30f,0.28f,0.34f},{0.30f,0.28f,0.22f},{-0.29f,0.28f,-0.34f},{0.29f,0.28f,-0.44f}};
    for (int i = 0; i < 4; i++) {
        glPushMatrix();
        glTranslatef(legs[i][0], legs[i][1], legs[i][2]);
        mat_beast(pal); art_draw_cylinder(0.175f, 0.15f, 0.56f, 8);
        mat_gold(); glTranslatef(0, -0.14f, 0); glRotatef(90,1,0,0); art_draw_torus(0.17f, 0.032f, 6, 12);
        glPopMatrix();
    }

    glPushMatrix();
    glTranslatef(0, sinf(t * 2.2f * boost) * 0.04f, 0);
    glRotatef(sinf(t * 1.9f * boost) * 4.0f, 0, 0, 1);

    /* 巨獸軀幹＋繡金紅藍戰鞍 */
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.78f, -0.04f); glScalef(1.0f, 0.88f, 1.38f); art_draw_sphere(0.52f, 12, 10); glPopMatrix();
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.94f, -0.06f); art_draw_box(0.98f, 0.40f, 0.82f); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.74f, -0.06f); art_draw_box(1.02f, 0.08f, 0.86f); glPopMatrix();

    /* 頸上馴獸騎手 */
    glPushMatrix();
    glTranslatef(0, 1.18f, 0.36f);
    mat_cloth(pal); art_draw_cylinder(0.14f, 0.11f, 0.30f, 7);
    mat_skin();     glPushMatrix(); glTranslatef(0, 0.22f, 0); art_draw_sphere(0.11f, 8, 8); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.32f, 0); art_draw_cylinder(0.13f, 0.01f, 0.18f, 5); glPopMatrix();
    glPushMatrix();
    glTranslatef(0.16f, 0.08f, 0.04f);
    glRotatef(20.0f + sinf(t * 3.0f) * 12.0f, 1, 0, 0);
    mat_wood();     glPushMatrix(); glTranslatef(0, 0.32f, 0); art_draw_cylinder(0.022f, 0.02f, 0.76f, 6); glPopMatrix();
    mat_energy(pal);glPushMatrix(); glTranslatef(0, 0.72f, 0); art_draw_octahedron(0.08f); glPopMatrix();
    glPopMatrix();
    glPopMatrix();

    /* 象頭、大耳、搖擺象鼻與暖白長象牙 */
    glPushMatrix();
    glTranslatef(0, 0.98f, 0.58f);
    glRotatef(sinf(t * 1.4f) * 10.0f, 0, 1, 0);
    mat_beast(pal); art_draw_sphere(0.35f, 10, 9);
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.14f, 0.24f); glRotatef(30,1,0,0); art_draw_cylinder(0.22f, 0.02f, 0.34f, 5); glPopMatrix();
    mat_energy(pal);
    glPushMatrix(); glTranslatef(-0.19f, 0.06f, 0.26f); art_draw_sphere(0.05f, 6, 6); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.19f, 0.06f, 0.26f); art_draw_sphere(0.05f, 6, 6); glPopMatrix();

    /* 拍動巨耳 */
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix();
        glTranslatef(s * 0.31f, 0.04f, -0.08f);
        glRotatef(s * (24.0f + sinf(t * 2.6f) * 14.0f), 0, 1, 0);
        mat_beast(pal); glTranslatef(s * 0.17f, 0, -0.05f); art_draw_box(0.07f, 0.48f, 0.38f);
        glPopMatrix();
    }

    /* 揚起擺動象鼻 */
    glPushMatrix();
    glTranslatef(0, -0.06f, 0.28f);
    glRotatef(sinf(t * 2.6f * boost) * 16.0f, 1, 0, 0);
    mat_beast(pal);
    glPushMatrix(); glTranslatef(0, -0.14f, 0.14f); glRotatef(42,1,0,0); art_draw_cylinder(0.09f, 0.075f, 0.36f, 7); glPopMatrix();
    glPushMatrix(); glTranslatef(0, -0.12f, 0.40f); glRotatef(-58,1,0,0); art_draw_cylinder(0.075f, 0.05f, 0.36f, 7); glPopMatrix();
    glPopMatrix();

    /* 雙象牙 */
    if (map_id == MAP_ICE) mat_energy(pal); else mat_ivory();
    float tlen = (map_id == MAP_ICE) ? 0.78f : 0.56f;
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix();
        glTranslatef(s * 0.22f, -0.14f, 0.34f);
        glRotatef(68.0f, 1, 0, 0);
        glRotatef(-s * 14.0f, 0, 0, 1);
        art_draw_cylinder(0.055f, 0.01f, tlen, 6);
        glPopMatrix();
    }
    glPopMatrix();

    /* 6 大地圖專屬背甲奇觀 */
    glPushMatrix();
    glTranslatef(0, 1.38f, -0.18f);
    if (map_id == MAP_MAGMA) {
        mat_iron(); art_draw_cylinder(0.40f, 0.20f, 0.44f, 8);
        mat_energy(pal); glTranslatef(0, 0.26f, 0); art_draw_sphere(0.22f, 8, 7);
        glTranslatef(0, 0.24f, 0); art_draw_cylinder(0.14f, 0.01f, 0.42f, 6);
    } else if (map_id == MAP_ICE) {
        mat_energy(pal);
        glPushMatrix(); glTranslatef(0, 0.14f, 0); art_draw_cylinder(0.14f, 0.01f, 0.78f, 5); glPopMatrix();
        glPushMatrix(); glTranslatef(-0.22f, 0, -0.10f); glRotatef(18,0,0,1); art_draw_cylinder(0.11f, 0.01f, 0.54f, 5); glPopMatrix();
        glPushMatrix(); glTranslatef( 0.22f, 0, -0.10f); glRotatef(-18,0,0,1); art_draw_cylinder(0.11f, 0.01f, 0.54f, 5); glPopMatrix();
    } else if (map_id == MAP_OCEAN) {
        mat_armor(pal); art_draw_cylinder(0.18f, 0.04f, 0.52f, 6);
        mat_energy(pal); glTranslatef(0, 0.44f, 0); art_draw_sphere(0.24f, 10, 8);
    } else if (map_id == MAP_COSMOS) {
        mat_energy(pal); glTranslatef(0, 0.30f, 0); art_draw_sphere(0.22f, 10, 8);
        mat_gold(); glRotatef(t * 70.0f, 0, 1, 0); glRotatef(45, 1, 0, 0); art_draw_torus(0.42f, 0.032f, 6, 18);
    } else {
        mat_wood(); art_draw_cylinder(0.13f, 0.07f, 0.50f, 7);
        mat_energy(pal); glTranslatef(0, 0.36f, 0); glScalef(1.3f, 0.65f, 1.15f); art_draw_sphere(0.34f, 10, 8);
    }
    glPopMatrix();

    glPopMatrix();
}

static void draw_mounted_knight(const FactionPalette *pal, MapId map_id, float t, float boost) {
    /* 雙後腿踏地 */
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix(); glTranslatef(s * 0.17f, 0.66f, -0.34f); draw_leg(14.0f, -16.0f, s * 4.0f); glPopMatrix();
    }

    glPushMatrix();
    glTranslatef(0, 0.06f + sinf(t * 3.3f * boost) * 0.06f, 0);

    /* 馬軀＋紅藍馬鞍＋黃金馬鎧 */
    mat_beast(pal);
    glPushMatrix(); glTranslatef(0, 0.86f, 0.24f); art_draw_sphere(0.28f, 10, 8); glPopMatrix();
    glPushMatrix(); glTranslatef(0, 0.78f, -0.04f); glRotatef(78.0f, 1, 0, 0); art_draw_cylinder(0.26f, 0.24f, 0.74f, 10); glPopMatrix();
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.94f, 0); art_draw_box(0.50f, 0.22f, 0.44f); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.85f, 0.02f); art_draw_box(0.52f, 0.12f, 0.48f); glPopMatrix();

    /* 凌空交替踏蹄雙前腿 */
    for (int s = -1; s <= 1; s += 2) {
        float base = (s > 0) ? -66.0f : -36.0f;
        float swing = sinf(t * 4.4f * boost + (s > 0 ? 0.0f : (float)M_PI)) * (boost > 1.8f ? 32.0f : 18.0f);
        glPushMatrix();
        glTranslatef(s * 0.17f, 0.84f, 0.34f);
        draw_leg(base + swing, s > 0 ? 70.0f : 42.0f, 0);
        glPopMatrix();
    }

    /* ===== 馬背上的重甲長槍衝鋒騎士！ ===== */
    glPushMatrix();
    glTranslatef(0, 1.02f, -0.02f);
    glRotatef(10.0f, 1, 0, 0);
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.22f, 0); art_draw_cylinder(0.14f, 0.18f, 0.44f, 7); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.28f, 0); art_draw_box(0.32f, 0.26f, 0.24f); glPopMatrix();
    glPushMatrix();
    glTranslatef(0, 0.56f, 0);
    mat_steel();    art_draw_sphere(0.145f, 9, 8);
    mat_energy(pal);glPushMatrix(); glTranslatef(0, 0, 0.10f); art_draw_box(0.20f, 0.045f, 0.14f); glPopMatrix();
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.18f, -0.06f); glRotatef(-28,1,0,0); art_draw_cylinder(0.06f, 0.005f, 0.26f, 5); glPopMatrix();
    glPopMatrix();

    /* 騎士披風 */
    glPushMatrix(); glTranslatef(0, 0.44f, -0.16f); glRotatef(44.0f, 1, 0, 0); draw_flutter_cape(pal, 0.38f, 0.25f, t, boost); glPopMatrix();

    /* 1.75m 鍛鋼衝鋒騎槍＋小戰旗 */
    glPushMatrix();
    glTranslatef(0.26f, 0.34f, 0.06f);
    glRotatef(68.0f + sinf(t * 3.2f) * 6.0f, 1, 0, 0);
    mat_wood();     glPushMatrix(); glTranslatef(0, 0.45f, 0); art_draw_cylinder(0.036f, 0.024f, 1.65f, 6); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.06f, 0); art_draw_cylinder(0.11f, 0.02f, 0.22f, 8); glPopMatrix();
    mat_steel();    glPushMatrix(); glTranslatef(0, 1.44f, 0); art_draw_cylinder(0.08f, 0.005f, 0.46f, 4); glPopMatrix();
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 1.08f, -0.12f); art_draw_box(0.03f, 0.36f, 0.22f); glPopMatrix();
    glPopMatrix();
    glPopMatrix();

    /* 駿馬脖頸、立體馬首與獨角／神角 */
    glPushMatrix();
    glTranslatef(0, 0.96f, 0.32f);
    glRotatef(sinf(t * 2.2f * boost) * 9.0f, 1, 0, 0);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.26f, 0.08f); glRotatef(18,1,0,0); art_draw_cylinder(0.20f, 0.125f, 0.62f, 8); glPopMatrix();
    glPushMatrix();
    glTranslatef(0, 0.56f, 0.22f);
    glRotatef(22.0f, 1, 0, 0);
    mat_gold();  art_draw_box(0.24f, 0.22f, 0.30f);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, -0.03f, 0.26f); glRotatef(90,1,0,0); art_draw_cylinder(0.13f, 0.08f, 0.32f, 6); glPopMatrix();
    mat_energy(pal);
    glPushMatrix(); glTranslatef(-0.12f, 0.04f, 0.08f); art_draw_sphere(0.04f, 6, 6); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.12f, 0.04f, 0.08f); art_draw_sphere(0.04f, 6, 6); glPopMatrix();
    if (map_id == MAP_ICE || map_id == MAP_COSMOS) {
        glPushMatrix(); glTranslatef(0, 0.24f, 0.24f); glRotatef(38,1,0,0); art_draw_cylinder(0.048f, 0.005f, 0.54f, 6); glPopMatrix();
    } else {
        for (int s = -1; s <= 1; s += 2) {
            glPushMatrix(); glTranslatef(s * 0.14f, 0.24f, 0.02f); glRotatef(-s * 24,0,0,1); art_draw_cylinder(0.04f, 0.005f, 0.42f, 5); glPopMatrix();
        }
    }
    glPopMatrix();
    glPopMatrix();

    /* 駿馬飛翼與長馬尾 */
    glPushMatrix(); glTranslatef(0, 0.96f, 0.08f); draw_wings(pal, 1.05f, sinf(t * 4.4f * boost) * (boost > 1.8f ? 34.0f : 20.0f)); glPopMatrix();
    mat_energy(pal);
    glPushMatrix();
    glTranslatef(0, 0.78f, -0.44f);
    glRotatef(sinf(t * 4.5f * boost) * 18.0f, 0, 1, 0);
    glRotatef(-42.0f, 1, 0, 0);
    glTranslatef(0, -0.26f, 0);
    art_draw_cylinder(0.02f, 0.075f, 0.56f, 6);
    glPopMatrix();

    glPopMatrix();
}

static void draw_chariot(const FactionPalette *pal, float t, float boost) {
    /* 兩側超大旋轉戰車輪 */
    for (int s = -1; s <= 1; s += 2) {
        glPushMatrix();
        glTranslatef(s * 0.54f, 0.48f, 0);
        glRotatef(t * (boost > 1.8f ? 520.0f : 55.0f), 1, 0, 0);
        glRotatef(90.0f, 0, 1, 0);
        mat_iron(); art_draw_torus(0.47f, 0.07f, 7, 18);
        mat_gold(); art_draw_torus(0.41f, 0.03f, 6, 14);
        mat_energy(pal); art_draw_cylinder(0.11f, 0.11f, 0.24f, 6);
        mat_wood();
        for (int k = 0; k < 4; k++) {
            glPushMatrix(); glRotatef(k * 45.0f, 0, 0, 1); art_draw_box(0.06f, 0.88f, 0.055f); glPopMatrix();
        }
        glPopMatrix();
    }

    glPushMatrix();
    glTranslatef(0, sinf(t * 7.0f) * 0.032f, 0);
    mat_wood();  glPushMatrix(); glTranslatef(0, 0.50f, 0); art_draw_box(0.82f, 0.42f, 1.14f); glPopMatrix();
    mat_iron();  glPushMatrix(); glTranslatef(0, 0.68f, 0); art_draw_box(0.86f, 0.12f, 1.18f); glPopMatrix();
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.86f, 0.48f); glRotatef(14,1,0,0); art_draw_box(0.78f, 0.46f, 0.14f); glPopMatrix();

    /* 車首衝角＋尾部雙噴射尾焰 */
    mat_energy(pal);
    glPushMatrix(); glTranslatef(0, 0.50f, 0.84f); glRotatef(90,1,0,0); art_draw_cylinder(0.32f, 0.01f, 0.78f, 4); glPopMatrix();
    for (int s = -1; s <= 1; s += 2) {
        mat_iron(); glPushMatrix(); glTranslatef(s * 0.24f, 0.46f, -0.62f); glRotatef(90,1,0,0); art_draw_cylinder(0.11f, 0.10f, 0.26f, 7); glPopMatrix();
        mat_energy(pal);
        float fl = 0.54f + sinf(t * 14.0f + s) * 0.12f;
        glPushMatrix(); glTranslatef(s * 0.24f, 0.46f, -0.92f); glRotatef(-90,1,0,0); art_draw_cylinder(0.10f, 0.005f, fl, 6); glPopMatrix();
    }

    /* 車內揮舞關刀大將 */
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.96f, 0.04f); art_draw_cylinder(0.20f, 0.17f, 0.46f, 8); glPopMatrix();
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 1.02f, 0.04f); art_draw_box(0.36f, 0.28f, 0.24f); glPopMatrix();
    glPushMatrix(); glTranslatef(0, 1.32f, 0.04f);
    mat_skin(); art_draw_sphere(0.135f, 8, 8);
    mat_gold(); glTranslatef(0, 0.16f, 0); art_draw_cylinder(0.16f, 0.01f, 0.24f, 5);
    glPopMatrix();

    glPushMatrix();
    glTranslatef(0.26f, 1.08f, 0.12f);
    glRotatef(-30.0f + sinf(t * 3.4f * boost) * 18.0f, 1, 0, 0);
    mat_wood();     glPushMatrix(); glTranslatef(0, 0.58f, 0); art_draw_cylinder(0.03f, 0.028f, 1.44f, 6); glPopMatrix();
    mat_steel();    glPushMatrix(); glTranslatef(0.04f, 1.38f, 0); art_draw_box(0.14f, 0.48f, 0.03f); glPopMatrix();
    mat_energy(pal);glPushMatrix(); glTranslatef(0.10f, 1.38f, 0); art_draw_box(0.06f, 0.46f, 0.04f); glPopMatrix();
    glPopMatrix();

    /* 車尾高聳飄揚紅藍大戰旗 */
    mat_gold(); glPushMatrix(); glTranslatef(-0.34f, 1.42f, -0.44f); art_draw_cylinder(0.03f, 0.025f, 1.60f, 6); glPopMatrix();
    glPushMatrix(); glTranslatef(-0.34f, 2.16f, -0.46f); glRotatef(66.0f, 1, 0, 0); draw_flutter_cape(pal, 0.42f, 0.26f, t, boost); glPopMatrix();

    glPopMatrix();
}

static void draw_dragon_cannon(const FactionPalette *pal, MapId map_id, float t, float boost) {
    /* 底部鋸齒元素岩盤 */
    mat_iron();
    glPushMatrix(); glTranslatef(0, 0.18f, -0.06f); glScalef(1.25f, 0.48f, 1.35f); art_draw_octahedron(0.46f); glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.22f + sinf(t * 2.6f * boost) * 0.055f, 0);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.44f, -0.06f); glScalef(0.95f, 0.85f, 1.45f); art_draw_sphere(0.36f, 10, 9); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.42f, 0.22f); glRotatef(22,1,0,0); art_draw_cylinder(0.30f, 0.24f, 0.44f, 7); glPopMatrix();

    /* 搖擺長龍尾 */
    glPushMatrix();
    glTranslatef(0, 0.44f, -0.52f);
    glRotatef(sinf(t * 4.2f * boost) * 20.0f, 0, 1, 0);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.06f, -0.32f); glRotatef(75,1,0,0); art_draw_cylinder(0.09f, 0.05f, 0.68f, 6); glPopMatrix();
    mat_energy(pal); glPushMatrix(); glTranslatef(0, 0.20f, -0.68f); art_draw_octahedron(0.14f); glPopMatrix();
    glPopMatrix();

    /* 寬大有力拍動的雙龍翼 */
    glPushMatrix(); glTranslatef(0, 0.66f, -0.02f); draw_wings(pal, 1.18f, sinf(t * 4.4f * boost) * (boost > 1.8f ? 36.0f : 22.0f)); glPopMatrix();

    /* S 形昂揚龍頸＋兇猛龍首＋可動開合龍下顎＋吐息能量球！ */
    glPushMatrix();
    glTranslatef(0, 0.66f, 0.22f);
    glRotatef(sinf(t * 2.2f * boost) * 8.0f, 1, 0, 0);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.28f, 0.14f); glRotatef(26,1,0,0); art_draw_cylinder(0.16f, 0.13f, 0.64f, 8); glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.58f, 0.34f);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, 0.10f, 0.12f); art_draw_box(0.38f, 0.22f, 0.48f); glPopMatrix();
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.10f, 0.46f); glRotatef(90,1,0,0); art_draw_cylinder(0.20f, 0.02f, 0.34f, 4); glPopMatrix();
    for (int s = -1; s <= 1; s += 2) {
        mat_energy(pal); glPushMatrix(); glTranslatef(s * 0.19f, 0.16f, 0.18f); art_draw_octahedron(0.06f); glPopMatrix();
        mat_ivory();     glPushMatrix(); glTranslatef(s * 0.18f, 0.32f, -0.14f); glRotatef(-55,1,0,0); glRotatef(-s*18,0,0,1); art_draw_cylinder(0.06f, 0.008f, 0.52f, 5); glPopMatrix();
    }
    /* 可開合呼吸下顎 */
    glPushMatrix();
    glTranslatef(0, -0.02f, 0.04f);
    glRotatef(boost > 1.8f ? 28.0f : 8.0f + (sinf(t * 3.1f) * 0.5f + 0.5f) * 18.0f, 1, 0, 0);
    mat_beast(pal); glPushMatrix(); glTranslatef(0, -0.07f, 0.24f); art_draw_box(0.30f, 0.11f, 0.48f); glPopMatrix();
    glPopMatrix();

    /* 龍口蓄力吐息元素砲彈球（星辰版加黑洞吸積環！） */
    mat_energy(pal);
    glPushMatrix();
    glTranslatef(0, -0.02f, 0.52f);
    glRotatef(t * 140.0f, 0, 1, 0);
    float s_orb = 1.0f + sinf(t * 5.0f) * 0.14f;
    glScalef(s_orb, s_orb, s_orb);
    art_draw_sphere(0.22f, 10, 8);
    if (map_id == MAP_COSMOS) {
        mat_gold();
        glRotatef(70.0f, 1, 0, 0);
        art_draw_torus(0.32f, 0.03f, 6, 16);
    }
    glPopMatrix();

    glPopMatrix();
    glPopMatrix();
    glPopMatrix();
}

static void draw_soldier(const FactionPalette *pal, float t, float boost) {
    glPushMatrix(); glTranslatef(-0.18f, 0.54f, 0.14f); draw_leg(-30.0f, 34.0f, 5.0f); glPopMatrix();
    glPushMatrix(); glTranslatef( 0.18f, 0.54f,-0.16f); draw_leg( 26.0f, 10.0f,-6.0f); glPopMatrix();

    glPushMatrix();
    glTranslatef(0, 0.56f + sinf(t * 3.1f * boost) * 0.04f, 0);
    glRotatef(14.0f, 1, 0, 0);
    glRotatef(-15.0f, 0, 1, 0);
    mat_cloth(pal); glPushMatrix(); glTranslatef(0, 0.25f, 0); art_draw_cylinder(0.20f, 0.24f, 0.50f, 6); glPopMatrix();
    mat_armor(pal); glPushMatrix(); glTranslatef(0, 0.34f, 0); art_draw_box(0.40f, 0.30f, 0.30f); glPopMatrix();
    mat_gold();     glPushMatrix(); glTranslatef(0, 0.10f, 0); glRotatef(90,1,0,0); art_draw_torus(0.22f, 0.04f, 6, 12); glPopMatrix();

    /* 頭盔與飄揚翎羽 */
    glPushMatrix();
    glTranslatef(0, 0.64f, 0.02f);
    glRotatef(sinf(t * 1.5f) * 14.0f, 0, 1, 0);
    mat_skin();  art_draw_sphere(0.155f, 9, 8);
    mat_steel(); glPushMatrix(); glTranslatef(0, 0.05f, -0.01f); art_draw_sphere(0.17f, 9, 6); glPopMatrix();
    mat_energy(pal); glPushMatrix(); glTranslatef(0, 0.02f, 0.11f); art_draw_box(0.22f, 0.048f, 0.14f); glPopMatrix();
    glPushMatrix(); glTranslatef(0, 0.18f, -0.12f); glRotatef(62.0f, 1, 0, 0); draw_flutter_cape(pal, 0.14f, 0.22f, t, boost); glPopMatrix();
    glPopMatrix();

    /* 左臂鋼邊紋章戰盾 */
    glPushMatrix();
    glTranslatef(-0.34f, 0.44f, 0.18f);
    glRotatef(sinf(t * 3.2f) * 8.0f, 1, 0, 0);
    mat_cloth(pal); glPushMatrix(); glRotatef(90,1,0,0); art_draw_cylinder(0.26f, 0.28f, 0.075f, 6); glPopMatrix();
    mat_steel();    art_draw_torus(0.28f, 0.042f, 6, 6);
    mat_energy(pal);glPushMatrix(); glTranslatef(0, 0, 0.06f); art_draw_octahedron(0.095f); glPopMatrix();
    glPopMatrix();

    /* 右臂 42° 前指鍛鋼長槍 */
    glPushMatrix();
    glTranslatef(0.32f, 0.42f, 0.06f);
    glRotatef(48.0f + sinf(t * 3.4f * boost) * 10.0f, 1, 0, 0);
    mat_wood();     glPushMatrix(); glTranslatef(0, 0.24f, 0); art_draw_cylinder(0.032f, 0.028f, 1.54f, 6); glPopMatrix();
    mat_steel();    glPushMatrix(); glTranslatef(0, 1.16f, 0); art_draw_cylinder(0.095f, 0.005f, 0.44f, 4); glPopMatrix();
    mat_energy(pal);glPushMatrix(); glTranslatef(0, 1.00f, 0); art_draw_octahedron(0.095f); glPopMatrix();
    glPopMatrix();

    glPopMatrix();
}

void art_models_draw_piece(const Piece *p, MapId map_id, float elapsed, bool is_selected, bool is_moving) {
    if (!p || !p->alive) return;
    FactionPalette pal = get_palette(map_id, p->faction);
    float ph = (float)p->id * 1.17f;
    float t = (p->frozen_turns > 0) ? ph : (elapsed + ph);
    float boost = is_moving ? 2.6f : (is_selected ? 1.45f : 1.0f);
    float lv_scale = (p->level >= 3) ? 1.24f : (p->level == 2 ? 1.14f : 1.06f);
    bool is_red = (p->faction == FACTION_RED);

    glPushMatrix();

    /* 極簡陣營方向光箭（徹底去除圓盤棋子底座！） */
    set_mat(is_red ? 1.0f : 0.22f, is_red ? 0.30f : 0.74f, is_red ? 0.30f : 0.98f,
            is_red ? 0.9f : 0.2f,  is_red ? 0.25f : 0.7f,  is_red ? 0.25f : 0.95f, 32.0f, 0.9f);
    glPushMatrix();
    glTranslatef(0, 0.05f, is_red ? -0.82f : 0.82f);
    glRotatef(is_red ? -90.0f : 90.0f, 1, 0, 0);
    art_draw_cylinder(0.14f, 0.005f, 0.28f, 3);
    glPopMatrix();

    /* 選中時腳下展開旋轉菱形戰術選框 */
    if (is_selected) {
        set_mat(1.0f, 0.94f, 0.42f, 1.0f, 0.90f, 0.35f, 10.0f, 0.95f);
        glPushMatrix();
        glTranslatef(0, 0.06f, 0);
        glRotatef(90.0f, 1, 0, 0);
        glRotatef(elapsed * 90.0f, 0, 0, 1);
        art_draw_torus(0.92f, 0.055f, 6, 4);
        glPopMatrix();
    }

    /* 主英雄 3D 建模本體 */
    glPushMatrix();
    if (is_selected && !is_moving && p->frozen_turns == 0) glTranslatef(0, 0.16f, 0);
    glRotatef(is_red ? 180.0f : 0.0f, 0, 1, 0);
    glScalef(lv_scale, lv_scale, lv_scale);

    switch (p->type) {
        case PIECE_K: draw_king(&pal, map_id, t, boost); break;
        case PIECE_A: draw_assassin(&pal, t, boost); break;
        case PIECE_B: draw_elephant(&pal, map_id, t, boost); break;
        case PIECE_N: draw_mounted_knight(&pal, map_id, t, boost); break;
        case PIECE_R: draw_chariot(&pal, t, boost); break;
        case PIECE_C: draw_dragon_cannon(&pal, map_id, t, boost); break;
        default:      draw_soldier(&pal, t, boost); break;
    }
    glPopMatrix();

    /* 活靈英雄環繞升騰的元素靈光微粒！ */
    if (p->frozen_turns == 0) {
        mat_energy(&pal);
        int motes = (p->type == PIECE_K || p->type == PIECE_C) ? 4 : 2;
        for (int i = 0; i < motes; i++) {
            float a = elapsed * (1.8f + i * 0.4f) + ph + i * 1.57f;
            float r = 0.56f + (i % 2) * 0.22f;
            float y = fmodf(elapsed * 0.55f + i * 0.45f + ph, 1.6f) + 0.25f;
            glPushMatrix();
            glTranslatef(cosf(a) * r, y, sinf(a) * r);
            glRotatef(elapsed * 180.0f, 0, 1, 0);
            art_draw_octahedron(0.052f);
            glPopMatrix();
        }
    }

    /* Lv.2 覺醒王冠 & Lv.3 無雙霸主烈焰光環 */
    if (p->awakened || p->level >= 2) {
        mat_gold();
        glPushMatrix();
        glTranslatef(0, 2.45f + sinf(elapsed * 3.5f + ph) * 0.08f, 0);
        glRotatef(elapsed * 130.0f, 0, 1, 0);
        glRotatef(90.0f, 1, 0, 0);
        art_draw_torus(0.54f, 0.045f, 6, 18);
        glPopMatrix();
    }
    if (p->level >= 3) {
        set_mat(1.0f, 0.48f, 0.08f, 0.95f, 0.45f, 0.05f, 40.0f, 0.9f);
        glPushMatrix();
        glTranslatef(0, 1.05f, 0);
        glRotatef(-elapsed * 160.0f, 0, 1, 0);
        glRotatef(75.0f, 1, 0, 0);
        art_draw_torus(0.96f, 0.048f, 6, 22);
        glPopMatrix();
    }

    /* 透明 3D 狀態光罩：元素聖盾 / 極冰封凍塊 */
    if (p->shielded || p->frozen_turns > 0) {
        glEnable(GL_BLEND);
        glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
        glDepthMask(GL_FALSE);
        if (p->shielded) {
            set_mat(0.24f, 0.78f, 1.0f, 0.25f, 0.75f, 1.0f, 64.0f, 0.22f);
            glPushMatrix();
            glTranslatef(0, 1.10f, 0);
            art_draw_sphere(1.12f, 14, 10);
            set_mat(1.0f, 0.92f, 0.32f, 0.95f, 0.85f, 0.25f, 40.0f, 0.88f);
            glRotatef(elapsed * 90.0f, 0, 1, 0);
            glRotatef(90.0f, 1, 0, 0);
            art_draw_torus(1.18f, 0.045f, 6, 22);
            glPopMatrix();
        }
        if (p->frozen_turns > 0) {
            set_mat(0.68f, 0.90f, 1.0f, 0.15f, 0.48f, 0.78f, 96.0f, 0.52f);
            glPushMatrix();
            glTranslatef(0, 1.12f, 0);
            glRotatef(16.0f, 0, 1, 0);
            art_draw_box(1.52f, 2.20f, 1.52f);
            glPopMatrix();
        }
        glDepthMask(GL_TRUE);
        glDisable(GL_BLEND);
    }

    glPopMatrix();
}
