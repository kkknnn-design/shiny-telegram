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
  {-40, {{0, 98}, {12, 95.5}, {20, 91.3}, {28, 88}, {36, 84}, {44, 77}, {51, 67.5}, {56.5, 55.5}, {61.5, 40.5}, {65, 23}, {67.5, 6}, {67.5, -8}, {65, -24}, {58, -40}, {42, -56}, {20, -67}, {0, -71}}},
  {-55, {{0, 100.4}, {10, 99.4}, {18, 96.4}, {26, 90.8}, {33.5, 83.5}, {40.5, 73.5}, {46.5, 62}, {52, 48.5}, {57, 33.5}, {60.5, 17}, {63, 3}, {62, -12}, {55.5, -28}, {40, -46}, {18, -57}, {0, -60}}},
  {-69, {{0, 100.6}, {10, 99.5}, {18, 96.2}, {25.5, 90.2}, {32.5, 82}, {39, 71}, {44.8, 58}, {50, 44}, {54.5, 28.8}, {57.6, 13.2}, {58.5, 0}, {55, -16}, {42, -32}, {20, -44}, {0, -48}}},
  {-85, {{0, 97.2}, {9, 96.3}, {17, 92.6}, {24.5, 85.8}, {31.5, 76.8}, {38.5, 64}, {44.4, 49.5}, {49.2, 34.8}, {52.6, 19.2}, {53.4, 7}, {51.5, -6}, {42, -20}, {20, -32}, {0, -36}}},
  {-101, {{0, 103}, {7.5, 101.9}, {14, 97.6}, {20.5, 89.4}, {26.8, 78.6}, {32, 67.8}, {36.6, 57.2}}},
  {-110, {{0, 99.4}, {7.5, 97.6}, {13, 92}, {18.6, 84}, {24, 75}}},
};
static const std::vector<V> EXTRA = {
  {0, 115, -8}, {0, 113, 13}, {0, 113.2, -30}, {18, 113, -8},
  // 下颌缘
  {52, -86.5f, 14}, {48.8f, -92, 28}, {44.8f, -96.5f, 40}, {39.4f, -101.5f, 52}, {33, -106, 64}, {26, -110.5f, 75}, {17.6f, -114.5f, 83.6f}, {9.4f, -116.6f, 87.6f}, {0, -117, 88.6f},
  // 颌下
  {0, -115, 76}, {0, -111.5f, 60}, {0, -107, 46}, {0, -102, 34}, {14, -113, 72}, {28, -107, 62}, {14, -109, 54}, {38, -99, 46}, {26, -102, 44}, {47, -91, 26}, {38, -93, 28}, {20, -98, 28}, {50, -85, 9}, {36, -87, 10}, {16, -92, 12}, {0, -96, 14}};

static const V HC{0, -15, 10};
struct RBF {
  std::vector<V> c; std::vector<float> w; float a[4];
  void build(const std::vector<V>& pts, double lam) {
    int n = (int)pts.size(), N = n + 4; c.resize(n); std::vector<double> A((size_t)N * (N + 1), 0.0);
    for (int i = 0; i < n; i++) { V q = pts[i] - HC; float r = len(q); c[i] = q * (1 / r); A[(size_t)i * (N + 1) + N] = r; }
    auto at = [&](int i, int j) -> double& { return A[(size_t)i * (N + 1) + j]; };
    for (int i = 0; i < n; i++) {
      for (int j = 0; j < n; j++) { double s = len(c[i] - c[j]); at(i, j) = s * s * s; }
      at(i, i) += lam; double P[4] = {1, c[i].x, c[i].y, c[i].z};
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
static const V EYE{33, 0, 75.8f};
static const float ER = 12.0f;
// 眼裂：u 从内眦(-)到外眦(+)
static const float UM = -16.6f, UL = 13.9f, VM = -1.7f, VL = -0.7f;
static inline float lidShape(float s, float a, float b) { float sm = a / (a + b); return std::pow(std::max(s, 1e-4f), a) * std::pow(std::max(1 - s, 1e-4f), b) / (std::pow(sm, a) * std::pow(1 - sm, b)); }
static inline float lidU(float u) { float s = clampf((u - UM) / (UL - UM), 0, 1); return mix(VM, VL, s) + 5.15f * lidShape(s, 0.60f, 0.70f); }
static inline float lidL(float u) { float s = clampf((u - UM) / (UL - UM), 0, 1); return mix(VM, VL, s) - 4.95f * lidShape(s, 0.86f, 0.68f); }

static Curve dorsum, sidewall, columella, helix, antih, antih2, scm, scm2;
static M alaR, nosR, earR;
static V earC;

static float tab(const std::vector<std::pair<float, float>>& T, float x) {  // Catmull-Rom 查表
  int n = (int)T.size(); if (x <= T[0].first) return T[0].second; if (x >= T[n - 1].first) return T[n - 1].second;
  int i = 0; while (i + 2 < n && x > T[i + 1].first) i++;
  float x0 = T[i].first, x1 = T[i + 1].first, h = x1 - x0, t = (x - x0) / h;
  float m0 = i > 0 ? (T[i + 1].second - T[i - 1].second) / (T[i + 1].first - T[i - 1].first) : 0.f, m1 = i + 2 < n ? (T[i + 2].second - T[i].second) / (T[i + 2].first - T[i].first) : (T[i + 1].second - T[i].second) / h;
  float t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[i].second + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * T[i + 1].second + (t3 - t2) * h * m1;
}
static const float MW = 25.4f;
static const std::vector<std::pair<float, float>> T_MY = {{0, -69.9f}, {4, -69.6f}, {9, -69.0f}, {15, -69.2f}, {21, -69.4f}, {25.4f, -69.0f}, {28, -68.6f}};  // 唇缝：唇珠略垂，嘴角微扬
static const std::vector<std::pair<float, float>> T_HU = {{0, 6.5f}, {2.5f, 6.9f}, {5.2f, 7.5f}, {9, 6.7f}, {14, 5.0f}, {19, 3.0f}, {23, 1.2f}, {25.4f, 0.1f}};
static const std::vector<std::pair<float, float>> T_HL = {{0, 9.9f}, {5, 9.9f}, {9, 9.3f}, {14, 7.5f}, {19, 4.8f}, {23, 1.9f}, {25.4f, 0.1f}};
static float mouthY(float x) { return tab(T_MY, std::fabs(x)); }
static float lipHU(float x) { return std::max(tab(T_HU, std::fabs(x)), 0.05f); }
static float lipHL(float x) { return std::max(tab(T_HL, std::fabs(x)), 0.05f); }
static inline float roll(float t, float w) { float q = 1 - std::min(t / w, 1.f); return std::sqrt(std::max(1 - q * q, 0.f)); }  // 从唇缝卷出的圆弧

static float lips(V p) {  // 返回向外的位移
  if (p.z < 70) return 0; float ax = std::fabs(p.x), X = ax / MW; float ym = mouthY(p.x), y = p.y - ym;
  float lat = std::pow(clampf(1 - sq(X / 1.12f), 0, 1), 0.7f); float d = 0;
  if (y >= 0) { float h = std::max(lipHU(p.x), 1.2f), t = y / h;
    float U = t < 1 ? roll(t, 0.62f) * (1 - 0.34f * sstep(0.45f, 1.05f, t)) : 0.66f * std::exp(-sq((y - h) / 10.f));
    d = 2.7f * lat * U; d += 0.32f * lat * gauss((y - h - 0.2f) / 0.8f);
  } else { float h = std::max(lipHL(p.x), 1.2f), t = -y / h;
    float U = t < 1 ? roll(t, 0.55f) * (1 - 0.60f * sstep(0.45f, 1.05f, t)) : 0.40f * std::exp(-sq((-y - h) / 4.5f));
    d = 3.1f * lat * U + 0.3f * gauss((ax - 7.f) / 5.5f) * gauss((t - 0.5f) / 0.4f);
  }
  d -= 1.0f * gauss(y / 0.5f) * sstep(1.10f, 0.90f, X);                              // 唇缝
  d -= 0.7f * gauss(std::hypot(ax - MW - 0.8f, (p.y - mouthY(MW)) * 0.9f) / 2.8f);      // 口角窝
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
  const float ES = 0.93f; V q = mul(earR, p - earC) * (1 / ES);  // q.x 向后, q.y 向上, q.z 向外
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
  float cz = mix(-10, -44, t), rx = 49 + 3 * t + 30 * sq(std::max(t - 0.80f, 0.f)) * 4, rz = 53 - 1 * t;
  V q{p.x / rx, 0, (p.z - cz) / rz}; float k = len(q); float d = (k - 1) * std::min(rx, rz);
  d = std::max(d, p.y + 48);
  d = smin(d, scm.tube(p), 22.f);
  d = smin(d, scm2.tube(p), 26.f);
  d = smin(d, sdEll(p, V{0, -132, 20.5f}, V{9, 15, 13}), 14.f);               // 喉结
  d = smin(d, sdEll(p, V{0, -155, 12}, V{13, 14, 13}), 14.f);                       // 环状软骨
  return d;
}

static float pre(V p) {  // 笔刷之前的形体（x>=0 半侧）
  p.x = std::fabs(p.x);
  float d = base.sdf(p); if (d > 60) return p.y < -30 ? smin(d, neck(p), 10.f) : d;
  // 鼻
  if (p.z > 60 && p.y < 40 && p.y > -80) {
    const V p0 = p; p.x *= 1.09f;
    float n = smin(dorsum.tube(p), sidewall.tube(p), 4.6f);
    n = smin(n, sdSphere(p, V{0, -39.2f, 116.6f}, 5.5f), 5.0f);
    n = smin(n, sdSphere(p, V{2.8f, -39.3f, 116.2f}, 4.6f), 4.0f);
    float al = sdEll(p, V{11.7f, -42.0f, 104.6f}, V{4.3f, 5.7f, 8.8f}, alaR);
    al = smin(al, sdEll(p, V{7.3f, -41.4f, 111.4f}, V{2.9f, 3.9f, 5.0f}, alaR), 4.0f);
    n = smin(n, al, 4.2f);
    n = smin(n, columella.tube(p), 3.0f);
    n *= 0.96f; p = p0; float kz = sstep(-31, -39, p.y) * sstep(8.5f, 12, p.x);                                // 鼻翼沟处融合半径变小
    d = smin(d, n, mix(8.5f, 2.9f, kz));
  }
  d -= lips(p);
  // 眼睑包裹眼球
  if (p.z > 55) d = smin(d, smin(sdSphere(p, EYE, ER + 1.45f), sdSphere(p, EYE + V{0, 0.4f, 5.4f}, 7.8f + 1.35f), 3.0f), 5.0f);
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
  float lu = lidU(u) - 0.42f * std::max(u - UL, 0.f) - 0.25f * std::max(UM - u, 0.f), tc = 1.6f + 2.1f * sstep(-0.02f, 0.40f, s) - 0.3f * sstep(0.7f, 1.1f, s);
  float x = v - lu - tc;
  float B = mix(0.85f, 1.35f, sstep(0.25f, 0.95f, s));
  d -= endU * (B * (x > 0 ? sstep(0, 1.0f, x) * gauss(std::max(x - 1.2f, 0.f) / 5.0f) : 0.f) - 0.65f * gauss(x / 0.55f));
  float t = lidL(u) + 0.30f * std::max(u - UL, 0.f) - v; float endL = sstep(-0.10f, 0.22f, s) * sstep(1.25f, 0.80f, s);
  if (t > -1) d -= endL * (0.62f * gauss((t - 2.7f) / 1.7f) - 0.36f * gauss((t - 5.6f) / 1.1f) + 0.60f * gauss((t - 9.2f) / 3.2f) * sstep(1.15f, 0.6f, s) - 0.55f * gauss((t - 14.0f) / 2.8f) * sstep(1.0f, 0.2f, s));
  return d;
}

// 眼裂切口与内部结膜、泪阜
static float eyeCut(V p, float d) {
  float u = p.x - EYE.x, v = p.y - EYE.y, w = p.z - EYE.z;
  if (w < -8 || std::fabs(u) > 24 || std::fabs(v) > 20) return d;
  float up = v - lidU(u), lo = lidL(u) - v;               // <0 在眼裂内
  float ends = std::max(UM - u, u - UL); float ap = smax(smax(up, lo, 0.5f), ends, 0.8f);
  float fill = sdSphere(p, EYE, ER - 0.12f);
  fill = std::max(fill, std::min(9.4f - std::hypot(u, v), w - 1.f));                       // 眼球正面留空，只在两眦保留软组织
  fill = smin(fill, smin(sdEll(p, EYE + V{-13.3f, -1.8f, 2.0f}, V{4.3f, 4.2f, 3.2f}), sdEll(p, EYE + V{-14.3f, -2.0f, 3.6f}, V{2.0f, 1.3f, 2.1f}), 1.4f), 1.0f);   // 泪阜
  fill = smin(fill, sdEll(p, EYE + V{11.6f, -0.5f, -1.2f}, V{3.0f, 3.0f, 3.0f}), 1.2f);
  d = smax(d, -ap, 0.75f);
  return std::min(d, std::max(fill, -(w + 2)));
}

static V asym(V p) {  // 轻微不对称，真人的脸从不对称
  p.x *= 1 + 0.035f * sstep(30, 62, std::fabs(p.x)) * sstep(-150, -110, p.y);
  p.y -= 3.0f * sstep(-82, -108, p.y);
  float f = sstep(-10, 60, p.z);
  p.x += f * (0.9f * gauss((p.y + 42) / 26.f) * gauss(p.x / 22.f) - 0.7f * gauss((p.y + 100) / 22.f));
  p.y += f * (0.8f * sstep(8, 24, p.y) * std::tanh(p.x / 14.f) * gauss((p.y - 20) / 22.f) - 0.35f * gauss((p.y + 70) / 9.f) * std::tanh(p.x / 14.f));
  return p;
}

static float head(V p) {
  p = asym(p); float sgn = p.x < 0 ? -1.f : 1.f; V q{std::fabs(p.x), p.y, p.z};
  float d = pre(q); if (d > 14 || d < -14) return d;
  d = applyStrokes(q, d, sgn);
  if (q.z > 55 && q.y < -30 && q.y > -64) d = smax(d, -sdEll(q, V{6.0f, -49.2f, 109.0f}, V{2.4f, 5.8f, 5.6f}, nosR), 1.6f);  // 鼻孔
  d = lidFolds(q, d);
  d = eyeCut(q, d);
  return d;
}

static void init() {
  std::vector<V> pts; auto add = [&](V p) { pts.push_back(p); if (p.x > 0.5f) pts.push_back({-p.x, p.y, p.z}); };
  for (auto& r : ROWS) for (auto& q : r.xz) add({q.first, r.y, q.second}); for (auto& e : EXTRA) add(e);
  { RBF f; f.build(pts, 0.004); base.build(f); }
  dorsum.build({{{0, 13, 93.0f}, 1, 5}, {{0, 4, 92.2f}, 1, 4.3f}, {{0, -8, 99.2f}, 1, 3.9f}, {{0, -18, 105.6f}, 1, 3.8f}, {{0, -27, 111.0f}, 1, 3.9f}, {{0, -34, 114.9f}, 1, 4.3f}, {{0, -38.5f, 116.8f}, 1, 4.9f}});
  sidewall.build({{{0, 9, 85.5f}, 1, 7.4f}, {{0, -4, 90}, 1, 7.8f}, {{0, -14, 94.6f}, 1, 8.8f}, {{0, -24, 99}, 1, 10}, {{0, -33, 102.5f}, 1, 11.2f}, {{0, -40, 104}, 1, 11.2f}});
  columella.build({{{0, -41.8f, 115.8f}, 1, 3.0f}, {{0, -45.2f, 110.4f}, 1, 2.6f}, {{0, -48.4f, 101.6f}, 1, 3.8f}});
  alaR = rotm(0, -24, 0); nosR = rotm(0, -24, 0);
  // 耳（局部：x 向后，y 向上，z 向外）
  earC = {71.5f, -1, -7}; { V back = norm(V{0.27f, -0.16f, -0.95f}), up = norm(V{0.10f, 1, -0.20f}); V z = norm(cross(back, up)); if (z.x < 0) z = z * -1.f; V y = norm(up - z * dot(up, z)); V x = norm(back - z * dot(back, z) - y * dot(back, y)); earR = M{{x, y, z}}; }
  helix.build({{{-1, 1, -2.0f}, 1, 2.0f}, {{-7, 6, 1.5f}, 1, 2.3f}, {{-10.5f, 14, 2.4f}, 1, 2.6f}, {{-8, 24, 2.2f}, 1, 2.9f}, {{1, 31, 1.4f}, 1, 3.1f}, {{12, 29.5f, 1.0f}, 1, 3.0f}, {{20, 20, 1.0f}, 1, 2.8f}, {{22, 7, 1.2f}, 1, 2.6f}, {{18.5f, -7, 1.0f}, 1, 2.4f}, {{12, -18, 0.8f}, 1, 2.6f}, {{6, -25, 0.6f}, 1, 2.8f}});
  antih.build({{{3, -14, 1.5f}, 1, 2.8f}, {{10, -8, 1.8f}, 1, 3.0f}, {{12.5f, 2, 2.0f}, 1, 3.2f}, {{10.5f, 12, 1.6f}, 1, 3.0f}, {{8, 21, 0.2f}, 1, 2.6f}});
  antih2.build({{{12, 6, 1.6f}, 1, 3.0f}, {{5, 13.5f, 0.8f}, 1, 2.6f}, {{-5, 14.5f, -0.5f}, 1, 2.0f}});
  scm.build({{{60, -34, -20}, 1, 9}, {{53, -70, -10}, 1, 9}, {{42, -110, 4}, 1, 8.5f}, {{27, -150, 7}, 1, 7.5f}, {{12, -190, 4}, 1, 6}});
  scm2.build({{{24, -44, -74}, 1, 14}, {{27, -90, -72}, 1, 16}, {{34, -140, -76}, 1, 18}, {{60, -185, -78}, 1, 20}, {{100, -205, -72}, 1, 22}});

  // ---- 笔刷：骨点、软组织、皱纹 ----
  stroke(0, 0.7f, {{9, 15, .6f, 6}, {20, 18.5f, 1, 6}, {32, 19.5f, 1, 6}, {44, 15.5f, .9f, 6}, {50, 8, .5f, 5}});            // 眉弓
  stroke(0, 0.6f, {{13, 17, 1, 4}, {14, 22, .6f, 4}});
  stroke(0, -0.36f, {{0, 34.5f, .8f, 1.3f}, {14, 36.5f, 1, 1.3f}, {28, 37, .9f, 1.3f}, {41, 33.5f, 0, 1.3f}});                // 抬头纹
  stroke(0, -0.34f, {{0, 45, 1, 1.3f}, {15, 47, 1, 1.3f}, {30, 47.5f, .8f, 1.3f}, {43, 44, 0, 1.3f}});
  stroke(0, -0.2f, {{0, 56, 1, 1.3f}, {14, 57.5f, .8f, 1.3f}, {28, 57, 0, 1.3f}});
  stroke(1, 0.72f, {{16.5f, -35, 0.0f, 2.2f}, {20.5f, -43, .9f, 2.2f}, {25.5f, -53, 1, 2.6f}, {30.0f, -62, .6f, 3.2f}, {33.0f, -70, 0, 3.6f}}, 0, 9);  // 法令纹
  stroke(0, 1.4f, {{38, -19, .7f, 9}, {48, -19, 1, 9}});                                                                        // 颧骨
  stroke3(0, 0.6f, {{{52, -19, 74}, .6f, 11}, {{62, -14, 50}, 1, 11}, {{69, -9, 24}, .7f, 10}});                              // 颧弓
  stroke(0, -1.7f, {{43, -46, .7f, 16}, {47, -58, 1, 16}, {45, -72, .5f, 14}});                                                                     // 颊凹
  stroke(0, -0.6f, {{17.0f, -8.5f, .8f, 2.6f}, {21.0f, -15.0f, 1, 2.8f}, {27, -20.5f, .8f, 3.2f}, {34, -24, 0, 3.5f}});       // 泪沟
  stroke(0, -0.38f, {{48.5f, 3.5f, 1, .9f}, {53, 5.8f, .8f, .9f}, {58, 9, 0, .9f}});                                         // 鱼尾纹
  stroke(0, -0.40f, {{49.5f, -1.8f, 1, .9f}, {54, -1.2f, .8f, .9f}, {59.5f, -.6f, 0, .9f}});
  stroke(0, -0.36f, {{48.5f, -5.6f, 1, .9f}, {53, -7.5f, .8f, .9f}, {57.5f, -11, 0, .9f}});
  stroke(0, -0.9f, {{0, -52, .9f, 2.3f}, {0, -57, 1, 2.3f}, {0, -61, .7f, 2.4f}});                                            // 人中
  stroke(0, 0.55f, {{4.0f, -52, .7f, 1.8f}, {4.7f, -57, 1, 1.8f}, {5.2f, -61, 1, 1.8f}});
  stroke(0, -0.9f, {{0, -87, 1, 3.6f}, {10, -87.2f, .9f, 3.6f}, {20, -83, .2f, 3.6f}});                                       // 颏唇沟
  stroke(0, 0.8f, {{6, -103, 1, 8}}); stroke(0, -0.6f, {{0, -99, .7f, 2}, {0, -108, 1, 2.4f}});                               // 下巴
  stroke(0, -0.35f, {{26.5f, -72.5f, .8f, 2.4f}, {29, -77.5f, 1, 2.8f}, {30.5f, -86, 0, 3.2f}});                               // 木偶纹
  stroke3(0, 0.9f, {{{56, -58, 30}, .7f, 11}, {{54, -74, 26}, 1, 11}});                                                        // 咬肌
  stroke3(0, 0.8f, {{{53, -80, 10}, .8f, 7}, {{50, -89, 24}, 1, 7}, {{43, -98, 44}, .9f, 7}, {{31, -108, 66}, .6f, 7}, {{20, -115, 80}, .3f, 7}});  // 下颌缘
  stroke3(0, -1.0f, {{{62, 28, 46}, 1, 18}, {{65, 14, 34}, .8f, 16}});                                                         // 颞窝
}
SCULPT_API(head, init)

// 解剖分区，供上色、毛发使用。每点 10 个值
extern "C" void h_attr(const float* P, long n, float* o) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (long i = 0; i < n; i++) {
    V p = asym(V{P[3 * i], P[3 * i + 1], P[3 * i + 2]}); float sg = p.x < 0 ? -1 : 1; float x = p.x; p.x = std::fabs(p.x); float* a = o + 10 * i;
    float ym = mouthY(p.x), hu = lipHU(p.x), hl = lipHL(p.x), y = p.y - ym;
    float lip = (p.z > 80 && p.x < MW + 2) ? (y >= 0 ? sstep(0.45f, -0.45f, y - hu) : sstep(0.6f, -0.6f, -y - hl)) * sstep(MW + 1.2f, MW - 1.0f, p.x) : 0;
    a[0] = lip; a[1] = p.z > 70 ? y : 99;                                    // 唇红、到唇缝的高度
    float u = p.x - EYE.x, v = p.y - EYE.y, w = p.z - EYE.z; bool ez = w > -8 && std::fabs(u) < 30 && std::fabs(v) < 30;
    a[2] = ez ? v - lidU(u) : 99; a[3] = ez ? lidL(u) - v : 99; a[4] = (u - UM) / (UL - UM);
    float ap = std::max(std::max(v - lidU(u), lidL(u) - v), std::max(UM - u, u - UL)); float rr = len(p - EYE);
    a[5] = ez ? sstep(0.5f, -0.2f, ap) * sstep(ER + 1.25f, ER + 0.35f, u < -9.5f ? rr - 2.4f : rr) : 0;  // 结膜/泪阜
    a[6] = p.x > 45 ? sstep(3.f, 0.5f, ear(p)) : 0;
    a[7] = (p.z > 90 && p.y < -36 && p.y > -60) ? sstep(1.2f, -0.6f, sdEll(p, V{6.0f, -49.2f, 109.0f}, V{2.4f, 5.8f, 5.6f}, nosR)) : 0;
    a[8] = x; a[9] = p.y;
  }
}
extern "C" void h_lids(const float* u, long n, float* up, float* lo) { for (long i = 0; i < n; i++) { up[i] = lidU(u[i]); lo[i] = lidL(u[i]); } }
extern "C" void h_unasym(float* P, long n) {  // 对称坐标 -> 实际坐标（asym 的逆，迭代）
  for (long i = 0; i < n; i++) { V t{P[3 * i], P[3 * i + 1], P[3 * i + 2]}, p = t; for (int k = 0; k < 12; k++) { V q = asym(p); p = p + (t - q); } P[3 * i] = p.x; P[3 * i + 1] = p.y; P[3 * i + 2] = p.z; }
}
