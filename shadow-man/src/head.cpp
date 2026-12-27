// 头部雕刻：原点在两眼瞳孔连线中点正下的矢状面，z=0 为耳道所在冠状面。单位 mm。
#include "sdf.h"

// ============ 1. 颅面基底：手工给定的水平剖面（半脸），径向 RBF 光顺插值 ============
struct Row { float y; std::vector<std::pair<float, float>> xz; };
static const std::vector<Row> ROWS = {
  {108, {{0, 32}, {20, 28}, {34, 12}, {38, -10}, {34, -32}, {20, -48}, {0, -52}}},
  {95, {{0, 60}, {20, 56.5}, {36, 46}, {48, 28}, {55, 5}, {56, -20}, {50, -45}, {36, -62}, {18, -71}, {0, -74}}},
  {80, {{0, 76.5}, {18, 74}, {34, 66}, {48, 50}, {58, 28}, {65, 2}, {67, -22}, {60, -47}, {44, -67}, {22, -79}, {0, -82.5}}},
  {65, {{0, 88}, {18, 86.5}, {34, 81}, {47, 70}, {57, 53}, {65, 32}, {71, 5}, {73, -20}, {67, -46}, {50, -68}, {26, -82.5}, {0, -87.5}}},
  {45, {{0, 95.5}, {15, 95}, {30, 91}, {42, 82.5}, {52, 69}, {60, 51}, {67, 30}, {73, 3}, {76, -20}, {72, -46}, {57, -69}, {30, -86.5}, {0, -92}}},
  {28, {{0, 97.6}, {14, 97}, {27, 94.5}, {38, 89}, {48, 78.5}, {55, 65}, {61, 48}, {67.5, 26}, {73.5, 0}, {76, -22}, {72.5, -46}, {57, -69}, {30, -87}, {0, -92.5}}},
  {17, {{0, 99.6}, {10, 99.6}, {20, 98.8}, {30, 97}, {40, 92}, {48, 83.2}, {54, 71.5}, {59, 57}, {65, 36}, {71, 12}, {74, -5}, {75.5, -24}, {72, -46}, {56, -68.5}, {30, -86}, {0, -91.5}}},
  {5, {{0, 95}, {6, 91.5}, {12, 84.2}, {18, 79.4}, {25, 79.6}, {32, 80.8}, {40, 80}, {47, 76.5}, {53, 69.5}, {59, 56.5}, {65, 37}, {70, 15}, {73.5, -5}, {74.5, -24}, {71, -45}, {55, -67}, {29, -84.5}, {0, -90}}},
  {-12, {{0, 93}, {8, 90}, {14, 85.5}, {20, 83}, {28, 83.5}, {36, 83.5}, {44, 82}, {51, 76.8}, {57, 67.5}, {62.5, 52}, {67.5, 31}, {71, 8}, {72.5, -8}, {73, -24}, {69.5, -43}, {53, -64}, {28, -80}, {0, -85}}},
  {-25, {{0, 95}, {10, 92}, {16, 88.8}, {22, 87.5}, {30, 87.5}, {38, 87.6}, {46, 84.4}, {53, 77}, {59, 65.5}, {64, 49.5}, {68, 31}, {70.5, 10}, {71, -6}, {70.5, -22}, {66, -40}, {50, -60}, {26, -74}, {0, -79}}},
  {-40, {{0, 98}, {11.6f, 95.5f}, {19.4f, 91.5f}, {27.2f, 88.6f}, {35, 85}, {42.6f, 78.4f}, {49.4f, 69}, {54.8f, 56.5f}, {59.4f, 41}, {62.4f, 23.5f}, {63.8f, 6}, {63.6f, -8}, {61.5f, -24}, {55.5f, -40}, {41, -56}, {19.5f, -67}, {0, -71}}},
  {-55, {{0, 97.3f}, {9.8f, 96.2f}, {17.6f, 93.5f}, {25.4f, 89.2f}, {32.8f, 83.2f}, {39.6f, 74.9f}, {45.4f, 64}, {50.2f, 50.5f}, {54.2f, 35.5f}, {56.8f, 18.5f}, {58.2f, 3.5f}, {57.6f, -11}, {52.5f, -27}, {38.5f, -45}, {17.5f, -57}, {0, -60}}},
  {-69, {{0, 98.0f}, {9.7f, 96.3f}, {17.4f, 92.2f}, {24.6f, 87.0f}, {31.4f, 80.8f}, {37.8f, 71.8f}, {43.2f, 60}, {47.4f, 46}, {50.4f, 31}, {52.2f, 15}, {52.6f, 1}, {50.5f, -14}, {40, -31}, {19.5f, -44}, {0, -48}}},
  {-84, {{0, 93.6f}, {8.8f, 92.8f}, {16.2f, 89.6f}, {22.8f, 83.8f}, {28.8f, 75.4f}, {34.6f, 64.2f}, {39.6f, 52.0f}}},
  {-99, {{0, 96.8f}, {7.2f, 95.8f}, {13.4f, 91.6f}, {18.6f, 85.2f}, {23.4f, 76.6f}}},
  {-109, {{0, 92.0f}, {6.6f, 90.4f}, {11.6f, 86.0f}}},
};
static const std::vector<V> EXTRA = {
  {0, 115, -8}, {0, 113, 13}, {0, 113.2f, -30}, {18, 113, -8},
  // 下颌缘：从下颌角一路收到下巴
  {52.4f, -73, 6}, {50.4f, -78, 20}, {46.4f, -83.0f, 33.5f}, {40.6f, -88.8f, 47}, {31.8f, -94.6f, 60}, {23.2f, -101.0f, 71}, {15.0f, -107.2f, 78.4f}, {8.4f, -112.0f, 82.0f}, {0, -113.2f, 83.4f},
  // 颌下
  {0, -111.4f, 73}, {0, -107.2f, 60}, {0, -102.0f, 46}, {0, -97.2f, 34}, {12, -109.8f, 70}, {24, -102.8f, 59}, {13, -105.6f, 54}, {33, -93.8f, 46}, {22, -99.2f, 44}, {42, -84.0f, 26}, {33, -91.5f, 28}, {18, -97, 28}, {46, -78, 6}, {32, -85.5f, 10}, {14, -92, 12}, {0, -96, 14}};

// 脸型：各高度的横向收放（1 = 剖面表原值）。修长、下颌收、颧弓不外扩
static float slim(float y) {  // 眉眼以上按表收放；下半脸的剖面表已是最终值
  static const float Y[] = {-200, -116, -101, -85, -69, -55, -40, -25, -12, 5, 20, 200}, K[] = {0.80f, 0.80f, 0.83f, 0.875f, 0.915f, 0.945f, 0.965f, 0.968f, 0.970f, 0.975f, 0.985f, 0.985f};
  int i = 0; while (i < 10 && y > Y[i + 1]) i++; return mix(K[i], K[i + 1], sstep(0, 1, clampf((y - Y[i]) / (Y[i + 1] - Y[i]), 0, 1)));
}
// 哪些控制点只作参考、让曲面圆过去：下颌缘、下巴、脸颊到颌角（1 = 最圆）
static float softness(V p) { float ax = std::fabs(p.x); return sstep(-18, -44, p.y) * sstep(12, 30, ax) * sstep(-30, 0, p.z) + 0.55f * sstep(-92, -106, p.y) * sstep(4, 14, ax); }
static const V HC{0, -15, 10};
struct RBF {
  std::vector<V> c; std::vector<float> w; float a[4];
  void build(const std::vector<V>& pts, double lam) {
    int n = (int)pts.size(), N = n + 4; c.resize(n); std::vector<double> A((size_t)N * (N + 1), 0.0);
    for (int i = 0; i < n; i++) { V q = pts[i] - HC; float r = len(q); c[i] = q * (1 / r); A[(size_t)i * (N + 1) + N] = r; }
    auto at = [&](int i, int j) -> double& { return A[(size_t)i * (N + 1) + j]; };
    for (int i = 0; i < n; i++) {
      for (int j = 0; j < n; j++) { double s = len(c[i] - c[j]); at(i, j) = s * s * s; }
      at(i, i) += lam + 0.055 * softness(pts[i]); double P[4] = {1, c[i].x, c[i].y, c[i].z};
      for (int k = 0; k < 4; k++) { at(i, n + k) = P[k]; at(n + k, i) = P[k]; }
    }
    for (int i = 0; i < N; i++) {
      int pv = i; for (int r = i + 1; r < N; r++) if (std::fabs(at(r, i)) > std::fabs(at(pv, i))) pv = r;
      if (pv != i) for (int k = 0; k <= N; k++) std::swap(at(i, k), at(pv, k));
      double iv = 1.0 / at(i, i);
      for (int r = i + 1; r < N; r++) { double m = at(r, i) * iv; if (m == 0) continue; for (int k = i; k <= N; k++) at(r, k) -= m * at(i, k); }
    }
    std::vector<double> x(N);
    for (int i = N - 1; i >= 0; i--) { double s = at(i, N); for (int k = i + 1; k < N; k++) s -= at(i, k) * x[k]; x[i] = s / at(i, i); }
    w.resize(n); for (int i = 0; i < n; i++) w[i] = (float)x[i]; for (int k = 0; k < 4; k++) a[k] = (float)x[n + k];
  }
  float radius(V d, float& sl2) const {
    float r = a[0] + a[1] * d.x + a[2] * d.y + a[3] * d.z; float gx = a[1], gy = a[2], gz = a[3];
    const V* C = c.data(); const float* W = w.data(); int n = (int)c.size();
#pragma omp simd reduction(+ : r, gx, gy, gz)
    for (int i = 0; i < n; i++) {
      float ex = d.x - C[i].x, ey = d.y - C[i].y, ez = d.z - C[i].z, s2 = ex * ex + ey * ey + ez * ez, s = std::sqrt(s2);
      r += W[i] * s2 * s; float k = 3 * W[i] * s; gx += k * ex; gy += k * ey; gz += k * ez;
    }
    float gd = gx * d.x + gy * d.y + gz * d.z; gx -= gd * d.x; gy -= gd * d.y; gz -= gd * d.z;
    sl2 = gx * gx + gy * gy + gz * gz; return r;
  }
};
struct CubeR {  // 径向基底的立方体贴图缓存
  static const int N = 384, P = N + 6; std::vector<float> r, g;
  void build(const RBF& b) {
    r.resize((size_t)6 * P * P); g.resize(r.size());
#pragma omp parallel for collapse(2) schedule(dynamic, 8)
    for (int f = 0; f < 6; f++) for (int j = 0; j < P; j++) for (int i = 0; i < P; i++) {
      float a = 2.f * (i - 3 + .5f) / N - 1, c = 2.f * (j - 3 + .5f) / N - 1; V d = f == 0 ? V{1, a, c} : f == 1 ? V{-1, a, c} : f == 2 ? V{a, 1, c} : f == 3 ? V{a, -1, c} : f == 4 ? V{a, c, 1} : V{a, c, -1};
      float sl; size_t k = ((size_t)f * P + j) * P + i; r[k] = b.radius(norm(d), sl); g[k] = sl; }
  }
  float sdf(V p) const {
    V q = p - HC; float ax = std::fabs(q.x), ay = std::fabs(q.y), az = std::fabs(q.z), R = len(q); if (R < 1e-2f) return -70; int f; float a, c;
    if (ax >= ay && ax >= az) { f = q.x > 0 ? 0 : 1; a = q.y / ax; c = q.z / ax; } else if (ay >= az) { f = q.y > 0 ? 2 : 3; a = q.x / ay; c = q.z / ay; } else { f = q.z > 0 ? 4 : 5; a = q.x / az; c = q.y / az; }
    float u = (a + 1) * .5f * N - .5f + 3, v = (c + 1) * .5f * N - .5f + 3; int i = clampf(std::floor(u), 1, P - 3), j = clampf(std::floor(v), 1, P - 3); u -= i; v -= j;
    auto w = [](float t, float* o) { o[0] = ((-t + 2) * t - 1) * t * .5f; o[1] = ((3 * t - 5) * t * t + 2) * .5f; o[2] = ((-3 * t + 4) * t + 1) * t * .5f; o[3] = (t - 1) * t * t * .5f; };
    float wu[4], wv[4]; w(u, wu); w(v, wv); const float* b = &r[((size_t)f * P + j - 1) * P + i - 1]; float s = 0;
    for (int y = 0; y < 4; y++, b += P) s += wv[y] * (wu[0] * b[0] + wu[1] * b[1] + wu[2] * b[2] + wu[3] * b[3]);
    const float* e = &g[((size_t)f * P + j) * P + i]; float sl = mix(mix(e[0], e[1], u), mix(e[P], e[P + 1], u), v);
    return (R - s) / std::sqrt(1 + std::min(sl / (R * R), 9.f));
  }
};
static CubeR base;

// ============ 2. 五官参数 ============
static const V EYE{30.3f, 0, 73.6f};
static const float EK = 1.05f, ER = 12.0f * EK;  // 眼球整体放大
// 眼裂：u 从内眦(-)到外眦(+)
static const float UM = -17.0f, UL = 16.4f, VM = -2.8f, VL = 1.5f;
static inline float lidShape(float s, float a, float b) { float sm = a / (a + b); return std::pow(std::max(s, 1e-4f), a) * std::pow(std::max(1 - s, 1e-4f), b) / (std::pow(sm, a) * std::pow(1 - sm, b)); }
static inline float lidU(float u) { float s = clampf((u - UM) / (UL - UM), 0, 1); return mix(VM, VL, s) + 3.60f * lidShape(s, 0.38f, 0.52f); }
static inline float lidL(float u) { float s = clampf((u - UM) / (UL - UM), 0, 1); return mix(VM, VL, s) - 4.85f * lidShape(s, 0.86f, 0.62f); }

static Curve columella, helix, antih, antih2, scm, scm2, scm3;
static M alaR, nosR, earR;
static const V NOS{6.3f, -52.0f, 102.4f}, NOSr{2.3f, 4.6f, 5.2f};   // 鼻孔
static V earC;

static float tab(const std::vector<std::pair<float, float>>& T, float x) {  // Catmull-Rom 查表
  int n = (int)T.size(); if (x <= T[0].first) return T[0].second; if (x >= T[n - 1].first) return T[n - 1].second;
  int i = 0; while (i + 2 < n && x > T[i + 1].first) i++;
  float x0 = T[i].first, x1 = T[i + 1].first, h = x1 - x0, t = (x - x0) / h;
  float m0 = i > 0 ? (T[i + 1].second - T[i - 1].second) / (T[i + 1].first - T[i - 1].first) : 0.f, m1 = i + 2 < n ? (T[i + 2].second - T[i].second) / (T[i + 2].first - T[i].first) : (T[i + 1].second - T[i].second) / h;
  float t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[i].second + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * T[i + 1].second + (t3 - t2) * h * m1;
}
static const float MW = 22.4f, MK = 24.2f / 22.4f;
static const std::vector<std::pair<float, float>> T_MY = {{0, -70.9f}, {3, -70.5f}, {7.0f, -69.5f}, {11, -69.3f}, {16, -69.5f}, {20, -69.3f}, {24.2f, -68.5f}, {28, -67.8f}};  // 唇缝：唇珠处压下、两侧微拱，嘴角收平（低头时才不会显得往下掉）
static const std::vector<std::pair<float, float>> T_HU = {{0, 5.6f}, {2.4f, 5.7f}, {5.4f, 6.2f}, {9, 5.8f}, {13, 4.8f}, {17, 3.4f}, {21, 1.6f}, {24.2f, 0.3f}};
static const std::vector<std::pair<float, float>> T_HL = {{0, 9.0f}, {4, 9.1f}, {8, 8.7f}, {12, 7.5f}, {16, 5.5f}, {20, 2.8f}, {22.5f, 1.2f}, {24.2f, 0.2f}};
static float mouthY(float x) { return tab(T_MY, std::fabs(x) * MK); }
static float lipHU(float x) { return std::max(tab(T_HU, std::fabs(x) * MK), 0.05f); }
static float lipHL(float x) { return std::max(tab(T_HL, std::fabs(x) * MK), 0.05f); }
static inline float roll(float t, float w) { float q = 1 - std::min(t / w, 1.f); return std::sqrt(std::max(1 - q * q, 0.f)); }  // 从唇缝卷出的圆弧

// 上下唇的侧面曲线（离唇缝的毫米数 → 向外几毫米）：上唇从人中挑出、到唇峰最前再卷进唇缝；下唇饱满、略靠后，下面顺进颏唇沟
static const std::vector<std::pair<float, float>> T_PU = {{0, 0.1f}, {0.35f, 1.15f}, {0.9f, 2.05f}, {1.8f, 2.85f}, {3.0f, 3.25f}, {4.2f, 3.20f}, {5.4f, 2.80f}, {7.0f, 1.95f}, {9.5f, 1.00f}, {13, 0.30f}, {17, 0.0f}};
static const std::vector<std::pair<float, float>> T_PL = {{0, 0.1f}, {0.4f, 1.05f}, {1.1f, 2.10f}, {2.3f, 2.95f}, {3.8f, 3.25f}, {5.4f, 2.95f}, {7.2f, 2.05f}, {9.2f, 1.05f}, {11.5f, 0.35f}, {14, 0.0f}};
static float lips(V p) {  // 返回向外的位移
  if (p.z < 60) return 0; float ax = std::fabs(p.x), X = ax / MW; float y = p.y - mouthY(p.x);
  float lat = std::pow(clampf(1 - sq(X / 1.05f), 0, 1), 0.80f), d = 0;
  if (y >= 0) { float h = std::max(lipHU(p.x), 1.0f), k = std::min(mix(1.f, 5.4f / h, 0.75f), 1.9f);                     // 往嘴角走，曲线跟着唇厚缩短
    d = 0.86f * lat * tab(T_PU, y * k) + 0.40f * gauss(ax / 3.2f) * gauss((y - 1.9f) / 1.5f)                     // 唇珠
      + 0.10f * lat * gauss((y - h - 0.1f) / 1.0f);                                                      // 唇弓白线
    d -= 0.24f * gauss(ax / 3.0f) * sstep(h + 0.6f, h + 4.f, y) * sstep(17.f, 9.f, y);                   // 人中沟
  } else { float h = std::max(lipHL(p.x), 1.0f), s = -y, k = std::min(mix(1.f, 8.1f / h, 0.70f), 2.0f);
    d = 0.95f * lat * tab(T_PL, s * k) + 0.30f * gauss((ax - 6.4f) / 4.6f) * gauss((s - 3.6f) / 2.4f);           // 下唇两团软肉
  }
  d -= 0.55f * gauss(y / 0.40f) * sstep(1.04f, 0.70f, X);                                                // 唇缝：越往嘴角越浅
  d -= 0.85f * gauss(std::hypot((ax - MW - 0.6f) * 0.9f, (p.y - mouthY(MW)) * 0.75f) / 2.8f);            // 口角窝
  return d;
}

// ============ 3. 笔刷 ============
struct Stroke { Curve c; int type; float amp; int side; float w2; };  // side: 0 双侧, +1 仅左(+x), -1 仅右
static std::vector<Stroke> strokes;
static float pre(V p);
static float zproj(float x, float y) { float z = 150; for (int i = 0; i < 400; i++) { float d = pre(V{x, y, z}); if (d < 0.02f) break; z -= std::max(d * 0.6f, 0.02f); if (z < 0) break; } return z; }
static void stroke(int type, float amp, std::vector<std::array<float, 4>> pts, int side = 0, float w2 = 6) {  // {x,y,强度,半径}
  std::vector<CP> c; for (auto& q : pts) c.push_back({{q[0], q[1], zproj(q[0], q[1])}, q[2], q[3]});
  if (c.size() == 1) { c.push_back(c[0]); c[1].p.x += 0.01f; }
  Stroke s; s.type = type; s.amp = amp; s.side = side; s.w2 = w2; s.c.build(c, 6); strokes.push_back(s);
}
static void stroke3(int type, float amp, std::vector<CP> c, int side = 0, float w2 = 6) {
  if (c.size() == 1) { c.push_back(c[0]); c[1].p.x += 0.01f; }
  Stroke s; s.type = type; s.amp = amp; s.side = side; s.w2 = w2; s.c.build(c, 6); strokes.push_back(s); }

static float ear(V p) {
  const float ES = 0.85f; V q = mul(earR, p - earC) * (1 / ES);  // q.x 向后, q.y 向上, q.z 向外
  if (len(V{q.x - 4, q.y, q.z}) > 60) return (len(V{q.x - 4, q.y, q.z}) - 45) * ES;
  float pl = 0.30f * (q.x + 8) - 0.012f * sq(std::max(q.x - 12, 0.f)) * 2;  // 耳廓面随后倾而外张
  V s{q.x, q.y, q.z - pl};
  float d = sdEll(s, V{5, 2, -1.5f}, V{17.5f, 30, 3.2f});
  d = smax(d, -sdEll(s, V{3.0f, 1.5f, 6.5f}, V{13.5f, 24, 7.0f}), 3.0f);            // 耳舟与耳甲总凹
  d = smin(d, helix.tube(s), 2.0f);
  d = smin(d, std::min(antih.tube(s), antih2.tube(s)), 3.0f);
  d = smin(d, sdEll(s, V{0.5f, -25.5f, 0.6f}, V{8.0f, 8.0f, 3.2f}), 4.0f);        // 耳垂
  d = smin(d, sdEll(s, V{-9.0f, -4.5f, 2.6f}, V{4.6f, 6.8f, 2.8f}), 2.5f);        // 耳屏
  d = smin(d, sdEll(s, V{1.0f, -15.0f, 2.0f}, V{5.0f, 3.6f, 3.0f}), 2.5f);        // 对耳屏
  d = smax(d, -sdEll(s, V{-1.0f, -3.5f, 2.0f}, V{6.8f, 8.8f, 8.5f}), 2.0f);       // 耳甲腔
  return d * ES;
}

static float neck(V p) {
  float t = clampf((-p.y - 60) / 160.f, 0, 1.4f);
  float cz = mix(-10, -44, t), rx = 48.5f + 6 * t + 30 * sq(std::max(t - 0.80f, 0.f)) * 4, rz = 53 - 1 * t;
  V q{p.x / rx, 0, (p.z - cz) / rz}; float k = len(q); float d = (k - 1) * std::min(rx, rz);
  d = std::max(d, p.y + 48);
  d = smin(d, scm.tube(p), 13.f);
  d = smin(d, scm2.tube(p), 26.f);
  d = smin(d, scm3.tube(p), 18.f);                                                  // 胸锁乳突肌的锁骨头：宽而浅，和前面的胸骨头之间留一道小三角
  d = smin(d, sdEll(p, V{0, -131, 19.6f}, V{7.2f, 14.5f, 12.0f}), 17.f);               // 喉结
  d = smin(d, sdEll(p, V{0, -155, 12}, V{13, 14, 13}), 14.f);                       // 环状软骨
  return d;
}

// ---- 鼻：高直鼻背；中间鼻头是最低最圆的水滴，两侧各一片独立的鼻翼，鼻孔夹在中间只露一弯 ----
static const std::vector<std::pair<float, float>> N_Z = {{-40, 115.6f}, {-36, 114.6f}, {-31, 112.7f}, {-26, 110.4f}, {-20, 107.8f}, {-14, 105.5f}, {-8, 102.4f}, {-3, 99.7f}, {1, 97.8f}, {5, 96.6f}, {9, 96.6f}, {14, 98.1f}, {20, 98.7f}};  // 鼻背中线 z
static const std::vector<std::pair<float, float>> N_A = {{-40, 4.0f}, {-34, 2.8f}, {-27, 1.8f}, {-18, 1.3f}, {-8, 1.2f}, {-1, 1.6f}, {5, 2.8f}, {10, 5.2f}, {15, 8.8f}, {20, 13}};                                    // 鼻背平台半宽
static const std::vector<std::pair<float, float>> N_S = {{-40, 1.6f}, {-33, 1.75f}, {-24, 1.95f}, {-14, 1.95f}, {-5, 1.75f}, {2, 1.35f}, {8, 1.05f}, {14, 0.7f}, {20, 0.5f}};                                             // 鼻侧坡度
static float bridgeZ(float x, float y) { float t = std::max(x - tab(N_A, y), 0.f), r = 5.0f; return tab(N_Z, y) - 0.93f * tab(N_S, y) * (std::sqrt(t * t + r * r) - r); }
static inline V nq(V p) { return V{p.x / 0.88f, -12 + (p.y + 12) / 0.93f, 91 + (p.z - 91) / 0.96f}; }   // 小而挺：整只鼻子缩一号
static float nose(V p) {
  p = nq(p);
  float yy = clampf(p.y, -40, 20), z0 = bridgeZ(p.x, yy), zx = (bridgeZ(p.x + 0.4f, yy) - bridgeZ(std::max(p.x - 0.4f, 0.f), yy)) / 0.8f, zy = (bridgeZ(p.x, yy + 0.4f) - bridgeZ(p.x, yy - 0.4f)) / 0.8f;
  float br = (p.z - z0) / std::sqrt(1 + zx * zx + zy * zy);                                                       // 鼻背与鼻侧
  br = smax(br, -(p.y + 40.f) * 0.9f, 6.f);
  br = smax(smax(br, p.y - 21, 6.f), p.x - 19, 6.f);
  float tip = sdEll(p, V{0, -42.0f, 109.2f}, V{5.9f, 6.3f, 7.3f});                                                // 鼻头
  tip = smin(tip, sdEll(p, V{0, -46.3f, 107.4f}, V{4.4f, 3.5f, 6.0f}), 4.0f);                                     // 尖下小叶：全鼻最低
  float al = sdEll(p, V{10.6f, -42.4f, 100.2f}, V{4.6f, 6.4f, 8.6f}, alaR);                                       // 鼻翼：贴着鼻锥的一片，不外鼓
  al = smin(al, sdEll(p, V{7.0f, -43.2f, 105.0f}, V{3.6f, 4.6f, 5.0f}, alaR), 3.0f);                              // 鼻头与鼻翼之间填平，边缘连成一条顺线
  float n = smin(smin(br, tip, 7.0f), al, 5.6f);                                                                   // 先融成一整个鼻锥
  return smin(n, columella.tube(p), 2.4f);
}
static float pre(V p) {  // 笔刷之前的形体（x>=0 半侧）
  p.x = std::fabs(p.x);
  float d = base.sdf(p); if (d > 60) return p.y < -30 ? smin(d, neck(p), 10.f) : d;
  // 鼻
  if (p.z > 60 && p.y < 40 && p.y > -80) {
    float n = nose(p) * 0.94f, kz = sstep(-29.0f, -35.0f, p.y) * sstep(8.0f, 13, p.x);                                // 鼻翼沟处融合半径变小
    d = smin(d, n, mix(10.0f, 5.0f, kz));
  }
  d -= lips(p);
  // 眼睑包裹眼球
  if (p.z > 55) d = smin(d, smin(sdSphere(p, EYE, ER + 1.45f), sdSphere(p, EYE + V{0, 0.4f, 5.4f * EK}, 7.8f * EK + 1.35f), 3.0f), 5.0f);
  d = smin(d, neck(p), 10.f);
  if (p.x > 45) d = smin(d, ear(p), 3.0f);
  return d;
}

static float applyStrokes(V p, float d, float sgn) {
  for (auto& s : strokes) {
    if (s.side && s.side * sgn < 0) continue;
    float far = len(p - s.c.bc) - s.c.br; if (far > s.c.c[0].r * 2.6f + (s.type == 1 ? s.w2 * 2.4f : 0) + 6) continue;
    float a, r; V t, q; float D = s.c.nearest(p, a, r, t, q); if (a == 0) continue;
    if (s.type == 0) { d -= s.amp * a * gauss(D / r); }
    else {  // 褶：一侧鼓起、中间陷入
      V nrm = norm(q - V{0, -20, 15}); V sd = norm(cross(t, nrm)); float u = dot(p - q, sd);
      float along = std::sqrt(std::max(D * D - u * u, 0.f)); float fade = gauss(along / (r * 3));
      float cre = 0.75f * gauss(u / r), bul = u > 0 ? sstep(0, r * 1.2f, u) * gauss((u - r) / s.w2) : 0.f;
      d -= s.amp * a * fade * (bul - cre);
    }
  }
  return d;
}

// 上睑褶（内侧收窄，略带内双意味）、下睑卧蚕、眼袋、泪沟
static float lidFolds(V p, float d) {
  float u = p.x - EYE.x, v = p.y - EYE.y, w = p.z - EYE.z; if (w < -6 || u < -24 || u > 27 || v < -26 || v > 22) return d;
  float s = (u - UM) / (UL - UM); float endU = sstep(-0.16f, 0.12f, s) * sstep(1.38f, 0.92f, s);
  float lu = lidU(u) - 0.42f * std::max(u - UL, 0.f) - 0.25f * std::max(UM - u, 0.f), tc = 1.2f + 1.7f * sstep(-0.02f, 0.40f, s) - 0.2f * sstep(0.7f, 1.1f, s);
  float x = v - lu - tc;
  float B = mix(1.0f, 1.75f, sstep(0.20f, 0.90f, s));
  d -= endU * (B * (x > 0 ? sstep(0, 1.0f, x) * gauss(std::max(x - 1.2f, 0.f) / 5.0f) : 0.f) - 0.65f * gauss(x / 0.55f));
  float t = lidL(u) + 0.30f * std::max(u - UL, 0.f) - v; float endL = sstep(-0.10f, 0.22f, s) * sstep(1.25f, 0.80f, s);
  if (t > -1) d -= endL * (0.80f * gauss((t - 2.7f) / 1.7f) - 0.16f * gauss((t - 5.6f) / 1.4f));
  return d;
}

// 眼裂切口与内部结膜、泪阜
static float eyeCut(V p, float d) {
  float u = p.x - EYE.x, v = p.y - EYE.y, w = p.z - EYE.z;
  if (w < -8 || std::fabs(u) > 24 || std::fabs(v) > 20) return d;
  float up = v - lidU(u), lo = lidL(u) - v;               // <0 在眼裂内
  float ends = std::max(UM - u, u - UL); float ap = smax(smax(up, lo, 0.5f), ends, 0.8f);
  float fill = sdSphere(p, EYE, ER - 0.12f);
  fill = std::max(fill, std::min(9.8f - std::hypot(u, v), w - 1.f));                       // 眼球正面留空，只在两眦保留软组织
  fill = smin(fill, smin(sdEll(p, EYE + V{-13.7f, -1.9f, 2.4f}, V{4.3f, 4.2f, 3.2f}), sdEll(p, EYE + V{-14.7f, -2.1f, 4.0f}, V{2.0f, 1.3f, 2.1f}), 1.4f), 1.0f);   // 泪阜
  fill = smin(fill, sdEll(p, EYE + V{13.6f, 0.9f, -1.6f}, V{3.2f, 3.0f, 3.2f}), 1.2f);
  d = smax(d, -ap, 0.75f);
  return std::min(d, std::max(fill, -(w + 2)));
}

static V asym(V p) {
  { // 颧骨收窄：从太阳穴到脸颊一路往里收，嘴角以下不动；五官不动，眼角外侧才开始
    float ax = std::fabs(p.x), x0 = mix(22.f, 46.f, sstep(-34, -8, p.y));
    float g = 3.4f * sstep(50, 4, p.y) * (1 - sstep(-26, -66, p.y)) * sstep(x0, x0 + 22.f, ax) * sstep(-70, -15, p.z); p.x += p.x < 0 ? -g : g; }  // 轻微不对称，真人的脸从不对称
  p.y -= (1.0f * sstep(-6, -40, p.y) + 0.6f * sstep(-42, -62, p.y) + 1.8f * sstep(-62, -100, p.y)) * sstep(-5, 45, p.z) * (1 - sstep(-118, -168, p.y));                          // 下唇以下整体收短
  float f = sstep(-10, 60, p.z);
  p.x += f * (0.9f * gauss((p.y + 42) / 26.f) * gauss(p.x / 22.f) - 0.7f * gauss((p.y + 100) / 22.f));
  p.y += f * (0.8f * sstep(8, 24, p.y) * std::tanh(p.x / 14.f) * gauss((p.y - 20) / 22.f) - gauss((p.y + 70) / 11.f) * (p.x > 0 ? 0.30f * sstep(5, 23, p.x) * sstep(44, 27, p.x) : 0.f));
  return p;
}

static float parted(V p) {  // 微微张开的唇缝（负值在缝内）
  float g = 0.24f * std::max(1 - sq(p.x / 11.f), 0.f), y = p.y - mouthY(p.x) + 0.35f; return smax(std::fabs(y) - g, 88.f - p.z, 1.f);
}
// ---- 领口里的胸口：颈窝、锁骨、胸骨沟、左右胸大肌；和脸、脖子是同一张皮，只做敞领看得到的前面一块 ----
static Curve clav;
static float chest(V p) {
  static const float T[][4] = {{-150, 74, -40, 48}, {-180, 92, -42, 51}, {-210, 122, -46, 58}, {-245, 142, -48, 76}, {-280, 148, -49, 92}, {-315, 150, -49, 100}, {-350, 150, -49, 102}};   // y 半宽 中心z 前深
  int i = 0; while (i < 5 && p.y < T[i + 1][0]) i++;
  float h = T[i][0] - T[i + 1][0], t = clampf((T[i][0] - p.y) / h, 0, 1), t2 = t * t, t3 = t2 * t;                                       // 平滑插值，不留横向折痕
  auto M = [&](int j, int w) { return j <= 0 || j >= 6 ? 0.f : (T[j + 1][w] - T[j - 1][w]) / (T[j - 1][0] - T[j + 1][0]); };
  auto H = [&](int w) { return (2 * t3 - 3 * t2 + 1) * T[i][w] + (t3 - 2 * t2 + t) * h * M(i, w) + (3 * t2 - 2 * t3) * T[i + 1][w] + (t3 - t2) * h * M(i + 1, w); };
  float a = H(1), c = H(2), b = H(3);
  float X = std::sqrt(p.x * p.x + 4), u = X / a, v = std::max(p.z - c, 0.f) / b, k = std::pow(std::pow(u, 2.35f) + std::pow(v, 2.35f), 1 / 2.35f);
  V g{std::pow(u, 1.35f) / a, 0, std::pow(v, 1.35f) / b}; float d = (k - 1) / std::max(len(g) * std::pow(std::max(k, 0.05f), -1.35f), 1.f / 170);
  V q{X, p.y, p.z};
  // 胸大肌：上束从锁骨下缘斜着铺开，下面是厚的主体；内缘停在胸骨两侧
  d = smin(d, sdCone(q, V{36, -240, 4.0f}, V{86, -262, 4}, 17, 28), 24.f);
  d = smin(d, sdEll(q, V{53, -291, 18}, V{46, 56, 47}), 14.f);
  d += 5.2f * gauss(X / 11.f) * sstep(-218, -254, p.y);                                            // 胸骨沟
  d += 1.5f * gauss((X - 60) / 16.f) * gauss((p.y + 214) / 9.f);                                   // 锁骨下窝（三角肌、胸大肌之间）
  float yc = -205.5f + 0.20f * std::max(X - 14, 0.f);                                              // 锁骨：上缘清楚、下缘化进胸肌；内端是略大的圆头，往外变细、微微上斜
  d += 3.6f * gauss((X - 52) / 19.f) * gauss((p.y - yc - 15) / 8.f);                               // 锁骨上窝
  d = smin(d, clav.tube(q), mix(15.f, 5.f, sstep(-5, 5, p.y - yc)));
  d += 7.5f * gauss(p.x / 9.0f) * gauss((p.y + 198) / 9.5f);                                       // 颈窝
  d = smax(d, (p.y + 170) * 0.75f, 26.f);
  return smax(smax(d, X - 78, 8.f), -22 - p.z, 8.f);
}
// 脖子缩短：下颌以下逐渐往上提，锁骨和胸口整体上移 ND；装到身体上时整颗头再下沉同样的距离，胸口正好回到原位
static const float ND = 22.f;
static V nw(V p) { p.y -= ND * sstep(-112, -172, p.y); return p; }
static float head0(V p) {
  V w = p; p = asym(p); float sgn = p.x < 0 ? -1.f : 1.f; V q{std::fabs(p.x), p.y, p.z};
  float d = pre(q); if (w.y < -140) d = smin(d, chest(w), 15.f); if (d > 14 || d < -14) return d;
  d = applyStrokes(q, d, sgn);
  if (q.z > 55 && q.y < -30 && q.y > -64) d = smax(d, -sdEll(nq(q), NOS, NOSr, nosR), 1.6f);  // 鼻孔
  if (q.z > 80 && q.x < 17 && std::fabs(q.y + 70) < 6) d = smax(d, -parted(q), 0.9f);
  if (d < 3 && d > -3) d -= 0.060f * vnoise(p * 0.17f + V{3, 7, 1}) + 0.022f * vnoise(p * 0.45f) + 0.008f * vnoise(p * 1.1f);   // 真皮的细微起伏
  d = lidFolds(q, d);
  d = eyeCut(q, d);
  return d;
}
static float head(V p) { float k = 1 + .55f * sstep(-108, -118, p.y) * sstep(-178, -166, p.y); return head0(nw(p)) / k; }

static void init() {
  std::vector<V> pts; auto add = [&](V p) { pts.push_back(p); if (p.x > 0.5f) pts.push_back({-p.x, p.y, p.z}); };
  for (auto& r : ROWS) for (auto& q : r.xz) add({q.first * slim(r.y), r.y, q.second}); for (auto& e : EXTRA) add({e.x * slim(e.y), e.y, e.z});
  { RBF f; f.build(pts, 0.004); base.build(f); }
  columella.build({{{0, -47.0f, 107.0f}, 1, 2.8f}, {{0, -47.9f, 103.6f}, 1, 2.6f}, {{0, -48.2f, 100.0f}, 1, 3.4f}});
  alaR = rotm(0, -27, 0); nosR = rotm(0, -25, 0);
  // 耳（局部：x 向后，y 向上，z 向外）
  earC = {70.2f, -5, -8}; { V back = norm(V{0.13f, -0.16f, -0.97f}), up = norm(V{0.10f, 1, -0.20f}); V z = norm(cross(back, up)); if (z.x < 0) z = z * -1.f; V y = norm(up - z * dot(up, z)); V x = norm(back - z * dot(back, z) - y * dot(back, y)); earR = M{{x, y, z}}; }
  helix.build({{{-1, 1, -2.0f}, 1, 2.0f}, {{-7, 6, 1.5f}, 1, 2.3f}, {{-10.5f, 14, 2.4f}, 1, 2.6f}, {{-8, 24, 2.2f}, 1, 2.9f}, {{1, 31, 1.4f}, 1, 3.1f}, {{12, 29.5f, 1.0f}, 1, 3.0f}, {{20, 20, 1.0f}, 1, 2.8f}, {{22, 7, 1.2f}, 1, 2.6f}, {{18.5f, -7, 1.0f}, 1, 2.4f}, {{12, -18, 0.8f}, 1, 2.6f}, {{6, -25, 0.6f}, 1, 2.8f}});
  antih.build({{{3, -14, 1.5f}, 1, 2.8f}, {{10, -8, 1.8f}, 1, 3.0f}, {{12.5f, 2, 2.0f}, 1, 3.2f}, {{10.5f, 12, 1.6f}, 1, 3.0f}, {{8, 21, 0.2f}, 1, 2.6f}});
  antih2.build({{{12, 6, 1.6f}, 1, 3.0f}, {{5, 13.5f, 0.8f}, 1, 2.6f}, {{-5, 14.5f, -0.5f}, 1, 2.0f}});
  scm.build({{{57, -34, -22}, 1, 8}, {{48.5f, -70, -15}, 1, 8.5f}, {{39.5f, -110, 2}, 1, 8.5f}, {{27, -150, 7}, 1, 7.5f}, {{16.5f, -184, 9.5f}, 1, 4.6f}, {{12.5f, -204, 11.0f}, 1, 3.4f}});
  clav.build({{{17.5f, -207, 7.6f}, 1, 6.2f}, {{23, -205.2f, 9.2f}, 1, 6.3f}, {{33, -202.6f, 9.0f}, 1, 5.0f}, {{47, -199.0f, 6.6f}, 1, 4.4f}, {{62, -195.2f, 2.6f}, 1, 4.4f}, {{84, -190.0f, -5}, 1, 5}});
  scm3.build({{{45, -96, -20}, 1, 5}, {{38, -140, -8}, 1, 7}, {{33, -176, 0.5f}, 1, 7.5f}, {{31, -202, 4}, 1, 6}});
  scm2.build({{{24, -44, -74}, 1, 14}, {{27, -90, -72}, 1, 16}, {{34, -140, -76}, 1, 18}, {{60, -185, -78}, 1, 20}, {{100, -205, -72}, 1, 22}});

  // ---- 笔刷：年轻的脸，只有骨点和饱满的软组织，没有一条皱纹 ----
  stroke(0, -0.45f, {{14.4f, -42, .4f, 2.0f}, {14.2f, -38.4f, 1, 2.2f}, {12.8f, -35.0f, .9f, 2.6f}, {10.6f, -33.6f, .5f, 3.0f}, {8.6f, -34.8f, 0, 3.0f}});   // 鼻翼沟
  stroke(0, 0.95f, {{10, 10.6f, .8f, 6}, {20, 11.8f, 1, 6}, {32, 13.0f, 1, 6}, {43, 13.4f, .8f, 6}, {50, 10, .4f, 5}});            // 眉弓：低平，压着眼
  stroke(0, -0.9f, {{13.5f, 7.2f, .9f, 4.6f}, {19, 9.6f, 1, 4.4f}, {26, 11.4f, .4f, 4.0f}});                                             // 眶内上方深影
  stroke(0, 0.4f, {{25, -28, .6f, 11}, {33, -31, 1, 12}, {41, -32, .7f, 11}});                                                       // 苹果肌：饱满，但不鼓
  stroke3(0, 0.55f, {{{50, -19, 74}, .7f, 9}, {{59, -14, 50}, 1, 9}, {{65, -9, 24}, .7f, 9}});                                        // 颧弓：窄脸上一道顺的高光
  stroke3(0, 2.6f, {{{53, -37, 58}, .8f, 15}, {{46, -47, 66}, 1, 16}, {{38, -60, 73}, .75f, 14}});  stroke3(0, 1.4f, {{{58, -46, 28}, .8f, 16}, {{52, -58, 36}, 1, 16}});  stroke3(0, 1.5f, {{{31, -66, 80}, .8f, 13}, {{36, -76, 66}, 1, 14}});                                     // 颊部软组织
  stroke(0, -0.25f, {{18, -10, .8f, 3.0f}, {23, -16, .6f, 3.4f}, {29, -20, 0, 3.6f}});                                                 // 眼颊之间极浅的过渡
  stroke(0, -0.38f, {{0, -50, .6f, 2.8f}, {0, -56, 1, 2.9f}, {0, -61, .8f, 3.0f}});                                                   // 人中
  stroke(0, 0.10f, {{3.8f, -50, .6f, 1.7f}, {4.4f, -56, 1, 1.7f}, {4.8f, -61, 1, 1.7f}});
  stroke(0, -0.9f, {{0, -87.0f, 1, 3.8f}, {9, -86.6f, .8f, 3.8f}, {17, -83, .1f, 3.8f}});                                              // 颏唇沟
  stroke(0, 0.7f, {{0, -101, 1, 10.0f}});                                                                                                  // 小而圆的下巴尖
}
SCULPT_API(head, init)

// 解剖分区，供上色、毛发使用。每点 11 个值
extern "C" void h_attr(const float* P, long n, float* o) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (long i = 0; i < n; i++) {
    V p = asym(V{P[3 * i], P[3 * i + 1], P[3 * i + 2]}); float sg = p.x < 0 ? -1 : 1; float x = p.x; p.x = std::fabs(p.x); float* a = o + 11 * i;
    float ym = mouthY(p.x), hu = lipHU(p.x), hl = lipHL(p.x), y = p.y - ym;
    float lip = (p.z > 80 && p.x < MW + 2) ? (y >= 0 ? sstep(1.0f, -1.0f, y - hu) : sstep(1.9f, -1.7f, -y - hl)) * sstep(MW - 0.2f, MW - 5.5f, p.x) : 0;
    a[0] = lip; a[1] = p.z > 70 ? y : 99;                                    // 唇红、到唇缝的高度
    float u = p.x - EYE.x, v = p.y - EYE.y, w = p.z - EYE.z; bool ez = w > -8 && std::fabs(u) < 30 && std::fabs(v) < 30;
    a[2] = ez ? v - lidU(u) : 99; a[3] = ez ? lidL(u) - v : 99; a[4] = (u - UM) / (UL - UM);
    float ap = std::max(std::max(v - lidU(u), lidL(u) - v), std::max(UM - u, u - UL)); float rr = len(p - EYE);
    a[5] = ez ? sstep(0.5f, -0.2f, ap) * sstep(ER + 1.25f, ER + 0.35f, u < -9.8f ? rr - 2.4f : rr) : 0;  // 结膜/泪阜
    a[6] = p.x > 45 ? sstep(3.f, 0.5f, ear(p)) : 0;
    a[7] = (p.z > 90 && p.y < -36 && p.y > -60) ? sstep(1.2f, -0.6f, sdEll(nq(p), NOS, NOSr, nosR)) : 0;
    if (p.z > 80 && p.x < 16 && std::fabs(p.y + 70) < 5) a[7] = std::max(a[7], sstep(0.15f, -0.55f, parted(p)));
    a[8] = x; a[9] = p.y; a[10] = p.z > 60 && p.y < 25 && p.y > -70 ? clampf(nose(p), -5.f, 40.f) : 40;   // 到鼻子表面的距离
  }
}
extern "C" void h_lids(const float* u, long n, float* up, float* lo) { for (long i = 0; i < n; i++) { up[i] = lidU(u[i]); lo[i] = lidL(u[i]); } }
extern "C" void h_unasym(float* P, long n) {  // 对称坐标 -> 实际坐标（asym 的逆，迭代）
  for (long i = 0; i < n; i++) { V t{P[3 * i], P[3 * i + 1], P[3 * i + 2]}, p = t; for (int k = 0; k < 12; k++) { V q = asym(p); p = p + (t - q); } P[3 * i] = p.x; P[3 * i + 1] = p.y; P[3 * i + 2] = p.z; }
}

static float proxy(V p) {
  V q = asym(nw(p)); q.x = std::fabs(q.x); float w = sstep(22, 46, p.z) * sstep(66, 52, q.x); if (w >= 1) return head(p);
  float d = smin(base.sdf(q), neck(q), 12.f); d = smin(d, sdEll(q, earC + V{3.0f, 2.5f, -7.0f}, V{12.5f, 31, 21}), 18.f);
  return w > 0 ? mix(d, head(p), w) : d;
}
extern "C" void h_peval(const float* p, long n, float* o) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (long i = 0; i < n; i++) o[i] = proxy(V{p[3 * i], p[3 * i + 1], p[3 * i + 2]}); }
extern "C" void h_pgrad(const float* p, long n, float e, float* o) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (long i = 0; i < n; i++) { V g = gradf(proxy, V{p[3 * i], p[3 * i + 1], p[3 * i + 2]}, e); o[3 * i] = g.x; o[3 * i + 1] = g.y; o[3 * i + 2] = g.z; } }
