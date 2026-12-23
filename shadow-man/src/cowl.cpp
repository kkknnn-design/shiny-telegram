// 披风围领与肩部：几圈松垮的布绕着脖子堆叠，下接披在肩上的斗篷。单位 mm，与头部同一坐标系。
#include "sdf.h"

static std::vector<Curve> loops;
static float cwn(float a, float k, float s) { return vnoise(V{std::cos(a) * k + s, std::sin(a) * k - s, s * 1.7f}); }

static float mantle(V p) {  // 斗篷主体：上窄下宽的椭圆筒，带放射状垂褶
  float t = clampf((-p.y - 130) / 150.f, 0.f, 1.2f), s = std::sqrt(t);
  float rx = mix(64, 232, std::pow(t, 0.62f)), rz = mix(62, 128, std::pow(t, 0.75f)), cz = mix(-12, -38, t);
  float a = std::atan2(p.x / rx, (p.z - cz) / rz);
  float w = a + 0.35f * cwn(a, 1.3f, 4.1f) + 0.12f * std::sin(p.y / 60.f);
  float fold = s * (4.6f * std::sin(w * 9 + 0.7f) + 3.0f * std::sin(w * 17 + 2.1f) + 5.0f * cwn(a, 3.1f, 9.3f + p.y / 170.f));
  V q{p.x / rx, 0, (p.z - cz) / rz}; float k = len(q); float d = (k - 1) * std::min(rx, rz) * mix(1.f, 0.72f, t) - fold * 0.8f;
  d *= 0.62f; return smax(d, p.y + 134, 16.f);
}
static float cowl(V p) {
  float d = mantle(p);
  if (p.y > -100 || p.y < -330) return std::max(d, 20.f * (p.y > -100));
  for (auto& c : loops) d = smin(d, c.tube(p), 5.0f);
  // 布纹走向的细褶
  float a = std::atan2(p.x, p.z + 15);
  d -= 1.1f * fbm(V{std::cos(a) * 3.2f, p.y / 9.f, std::sin(a) * 3.2f}, 3) + 0.35f * fbm(V{std::cos(a) * 9.f, p.y / 3.6f, std::sin(a) * 9.f}, 2);
  // 里面留出脖子
  float t = clampf((-p.y - 60) / 160.f, 0, 1.4f); V n{p.x / (60 + 3 * t), 0, (p.z - mix(-10, -44, t)) / 61.f}; float in = (len(n) - 1) * 58;
  return smax(d, -in, 3.f);
}
static void init() {
  struct R { float rx, rz, cz, y, sag, tilt, r, seed; };
  for (R q : {R{70, 66, -12, -121, 30, 5, 8.0f, 1.3f}, R{79, 74, -12, -133, 33, -7, 10.5f, 5.7f}, R{92, 84, -14, -146, 36, 6, 12.5f, 8.9f}, R{107, 95, -17, -161, 36, -8, 14.0f, 12.4f}, R{124, 104, -22, -178, 34, 4, 14.5f, 17.8f}}) {
    std::vector<CP> c; const int N = 26;
    for (int i = 0; i <= N; i++) { float a = 6.2831853f * (i % N) / N, fr = 0.5f + 0.5f * std::cos(a);
      float k = 1 + 0.055f * cwn(a, 1.6f, q.seed); float y = q.y - q.sag * fr * fr + q.tilt * std::sin(a) + 5.5f * cwn(a, 1.9f, q.seed + 3);
      c.push_back({{q.rx * k * std::sin(a), y, q.cz + (q.rz * k + 7 * fr * fr) * std::cos(a)}, 1, q.r * (1 + 0.30f * cwn(a, 2.4f, q.seed + 7))}); }
    Curve cv; cv.build(c, 5); loops.push_back(cv);
  }
}
SCULPT_API(cowl, init)
