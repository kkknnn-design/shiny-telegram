// 身体与服装基底：站姿微颓、重心在左腿、左手插袋、右臂垂下。单位 mm，原点同头部（瞳孔高度），地面 y=GY。
// PART: 0 碰撞体（身体+靴）  1 上衣基底  2 裤子基底  3 靴子细模
#include "sdf.h"
#ifndef PART
#define PART 0
#endif
static const float GY = -1668;
// ---- 骨架 ----
static const V SL{168, -234, -54}, EL{240, -522, -112}, WL{182, -742, 6}, HL{152, -806, 34};
static const V SR{-172, -242, -50}, ER{-266, -522, -82}, WR{-318, -746, 46};
static const V LH{92, -748, -50}, LK{101, -1166, -32}, LA{97, -1574, -66};
static const V RH{-82, -754, -44}, RK{-134, -1166, 14}, RA{-176, -1570, -42};

static float tab(const float (*T)[6], int n, float y, int k) {  // y 递减表，平滑插值
  if (y >= T[0][0]) return T[0][k]; if (y <= T[n - 1][0]) return T[n - 1][k]; int i = 0; while (y < T[i + 1][0]) i++;
  float h = T[i + 1][0] - T[i][0], t = (y - T[i][0]) / h; auto m = [&](int j) { return j <= 0 || j >= n - 1 ? 0.f : (T[j + 1][k] - T[j - 1][k]) / (T[j + 1][0] - T[j - 1][0]); };
  float t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[i][k] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * T[i + 1][k] + (t3 - t2) * h * m(i + 1);
}
//                                 y     半宽  中心z  前深  后深  中心x
static const float TR[][6] = {{-140, 58, -38, 46, 46, 0}, {-180, 92, -42, 56, 60, 0}, {-210, 128, -46, 70, 68, 0}, {-245, 148, -48, 88, 76, 0}, {-295, 156, -49, 101, 82, 0}, {-345, 155, -48, 102, 82, 1}, {-395, 148, -47, 95, 77, 2},
  {-455, 137, -46, 86, 70, 4}, {-515, 128, -45, 80, 65, 6}, {-560, 126, -45, 79, 65, 7}, {-610, 130, -46, 79, 72, 9}, {-660, 138, -48, 80, 82, 9}, {-710, 145, -50, 79, 92, 8}, {-760, 149, -52, 75, 97, 7}, {-820, 150, -52, 66, 90, 6}};
static float torso(V p) {
  const int n = 15; float y = p.y, a = tab(TR, n, y, 1), c = tab(TR, n, y, 2), bf = tab(TR, n, y, 3), bb = tab(TR, n, y, 4), cx = tab(TR, n, y, 5);
  float z = p.z - c, b = z > 0 ? bf : bb, x = std::fabs(p.x - cx), u = x / a, v = std::fabs(z) / b, e = 2.35f; float k = std::pow(std::pow(u, e) + std::pow(v, e), 1 / e);
  V g{std::pow(u, e - 1) / a, 0, std::pow(v, e - 1) / b}; float gl = len(g) * std::pow(std::max(k, 0.05f), 1 - e); float d = (k - 1) / std::max(gl, 1.f / 170);  // 近似真距离
  d = std::max(d, -std::min(a, b)); float cap = std::max(y + 150, -830 - y); d = smax(d, cap, 40.f);
  float X = std::fabs(p.x);
  V q{X, p.y, p.z};
  d = smin(d, sdEll(q, V{68, -306, 34}, V{80, 60, 22}), 40.f);                       // 胸大肌
  d = smin(d, sdCone(q, V{28, -128, -58}, V{150, -212, -56}, 30, 30), 34.f);        // 斜方肌
  d = smin(d, sdEll(q, V{114, -366, -78}, V{42, 122, 50}), 44.f);                    // 背阔肌
  d = smin(d, sdEll(q, V{66, -282, -112}, V{62, 78, 22}), 44.f);                     // 肩胛
  d += 6.f * gauss(p.x / 26.f) * sstep(-180, -260, y) * sstep(-640, -480, y) * sstep(-60, -100, p.z);   // 脊柱沟
  d = smin(d, sdEll(q, V{66, -768, -100}, V{70, 80, 54}), 46.f);                     // 臀
  return d;
}
static float limb(V p, V a, V b, float r0, float r1, float r2, float tm, V bulge) {  // 三段半径、带肌腹偏移的肢段
  V ab = b - a; float L2 = dot(ab, ab), t = clampf(dot(p - a, ab) / L2, 0.f, 1.f); float s = t < tm ? t / tm : (t - tm) / (1 - tm); s = s * s * (3 - 2 * s);
  float r = t < tm ? mix(r0, r1, s) : mix(r1, r2, s); V c = a + ab * t + bulge * (gauss((t - tm) / 0.28f)); return len(p - c) - r;
}
static float arm(V p, V s, V e, V w, float sg) {
  float d = sdEll(p, s + V{sg * 10, -12, 2}, V{54, 66, 58});                          // 三角肌
  d = smin(d, limb(p, s, e, 47, 46, 35, 0.42f, V{0, 0, 4}), 26.f);
  V ax = norm(w - e); d = smin(d, limb(p, e, w, 36, 41, 27, 0.26f, V{sg * 5, 0, 3}), 18.f); (void)ax; return d;
}
static float leg(V p, V h, V k, V a, float sg) {
  float d = limb(p, h, k, 82, 78, 53, 0.34f, V{sg * 5, 0, 12});
  d = smin(d, sdEll(p, k + V{0, 6, 22}, V{40, 48, 34}), 24.f);                       // 髌骨
  return smin(d, limb(p, k, a, 51, 55, 37, 0.30f, V{sg * 3, 0, -14}), 22.f);
}
static float bodyTop(V p) { float d = torso(p); d = smin(d, arm(p, SL, EL, WL, 1), 30.f); return smin(d, arm(p, SR, ER, WR, -1), 30.f); }
static float bodyLow(V p) { float l = leg(p, LH, LK, LA, 1), r = leg(p, RH, RK, RA, -1); float d = smin(l, r, 14.f); return smin(d, torso(p), 34.f); }

// ---- 靴 ----  局部系：y 上、z 朝脚尖、x 向外侧；原点在踝关节在地面的投影
struct Boot { V o; M r; V shin; float sg; } BL, BR;
static float footprint(V q, float g) {  // 鞋底轮廓的二维距离
  V a{0, 0, -34}, b{3, 0, 60}, c{5, 0, 118}, e{-3, 0, 168}; V u{q.x, 0, q.z}; float d = smin(sdCone(u, a, b, 39, 37), sdCone(u, b, c, 37, 50), 20.f); return smin(d, sdCone(u, c, e, 49, 36), 14.f) - g;
}
static float boot(V p, const Boot& B, bool fine) {
  V q = mul(B.r, p - B.o); q.x *= B.sg; V sh = mul(B.r, B.shin); sh.x *= B.sg; V A{0, 96, 0};
  float top = 226, h = q.y - 96; V ax = A + sh * std::max(h, 0.f); float t = clampf(h / top, 0.f, 1.f);
  float sx = 47 + 8 * t + 4 * t * t, sz = 56 + 6 * t + 4 * t * t; V e{(q.x - ax.x) / sx, 0, (q.z - ax.z + 4) / sz}; float shaft = (len(e) - 1) * sx; shaft = std::max(shaft, std::max(-h - 30, h - top));
  float foot = smin(sdCone(q, V{0, 88, 4}, V{2, 54, 104}, 45, 34), sdEll(q, V{4, 46, 132}, V{47, 30, 56}), 20.f);
  foot = smin(foot, sdEll(q, V{0, 58, -26}, V{38, 50, 40}), 22.f);
  foot = smin(foot, sdCone(q, V{0, 40, -20}, V{3, 34, 120}, 33, 36), 18.f);                                       // 足底到鞋底之间填实
  float up = smin(shaft, foot, 26.f); up = std::max(up, 22 - q.y);
  if (fine && up < 14) {  // 皮面细节：踝部横褶、鞋头缝线、后跟片、筒口包边
    float fr = sstep(-10, 30, q.z);
    up -= 1.9f * fr * gauss((h - 6) / 34) * (std::sin(h / 5.2f + 1.3f * vnoise(q * (1 / 26.f))) + 0.6f * vnoise(q * (1 / 11.f)));
    up -= 1.5f * sstep(60, 90, q.z) * sstep(128, 104, q.z) * std::sin(q.z / 4.8f + 0.9f * vnoise(q * (1 / 19.f))) * sstep(40, 62, q.y);
    up -= 1.7f * fbm(q * (1 / 34.f), 3) + 0.5f * fbm(q * (1 / 9.f), 3);
    float cap = q.z - 128 - 9 * std::cos(q.x / 26.f); up -= 1.5f * sstep(-0.8f, 0.8f, cap); up += 0.7f * gauss((cap + 3.2f) / 0.7f);
    float hc = -q.z - 8 + 0.25f * h; up -= 1.4f * sstep(-0.7f, 0.7f, hc) * sstep(34, 24, h); up -= 2.2f * sstep(top - 17, top - 15, h);
    float pl = std::fabs(q.x) - 15 - 3 * t; float fz = sstep(10, 26, q.z - ax.z); up -= 1.5f * fz * sstep(0.8f, -0.8f, -pl) * sstep(-20, 0, h) * sstep(28, 22, pl) * sstep(top - 12, top - 20, h);   // 鞋带两侧的襟片
  }
  float g = 4.5f, sole = std::max(footprint(q, g), std::max(-q.y, q.y - 27)); sole = sdBox(V{0, q.y - 13.5f, footprint(q, g)}, V{1e3f, 13.5f, 1e3f}, 0) > 1e8f ? sole : sole;
  if (fine) {
    float w = footprint(q, g); sole = smax(w, std::fabs(q.y - 14) - 14, 2.5f); sole += 1.3f * gauss((q.y - 21.5f) / 1.0f) + 0.5f * gauss((q.y - 11) / 0.7f);
    float arch = sstep(-12, -4, q.z) * sstep(52, 40, q.z); sole = smax(sole, 9 * arch - q.y, 2.f);                                   // 跟与掌之间断开
    float lug = std::max(std::fabs(std::fmod(std::fabs(q.z + 400), 15.f) - 7.5f) - 1.8f, q.y - 7); sole = std::max(sole, -std::max(lug, -w - 14)); }
  return smin(up, sole, fine ? 0.8f : 6.f);
}
static float body(V p) {
  if (p.y > -1330 + 60) { float d = p.y > -560 ? bodyTop(p) : bodyLow(p); if (p.y <= -560 && p.y > -860) d = smin(d, bodyTop(p), 8.f); return p.y > -1330 ? d : std::min(d, std::min(boot(p, BL, false), boot(p, BR, false))); }
  return smin(bodyLow(p), std::min(boot(p, BL, false), boot(p, BR, false)), 6.f);
}
static float f(V p) {
#if PART == 0
  return body(p);
#elif PART == 1
  return bodyTop(p) - 9.f;
#elif PART == 2
  return bodyLow(p) - 13.f;
#else
  return std::min(boot(p, BL, true), boot(p, BR, true));
#endif
}
static void init() {
  auto mk = [](V k, V a, float yaw, float sg) { Boot b; b.o = V{a.x, GY, a.z}; b.r = rotm(0, yaw, 0); V s = norm(k - a); b.shin = s * (1.f / s.y); b.sg = sg; return b; };
  BL = mk(LK, LA, 13, 1); BR = mk(RK, RA, -30, -1);
}
SCULPT_API(f, init)
