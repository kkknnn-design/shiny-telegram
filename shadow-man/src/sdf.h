// 雕刻内核：隐式曲面图元、平滑融合、笔刷、稀疏网格提取。单位 mm，y 向上，z 向前，+x 为角色的左侧。
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <functional>
#include <vector>
#include <omp.h>

struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator/(V a, V b) { return {a.x / b.x, a.y / b.y, a.z / b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return std::sqrt(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-12f ? a * (1.f / l) : V{0, 0, 1}; }
static inline float clampf(float x, float a, float b) { return std::min(std::max(x, a), b); }
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
static inline V mix(V a, V b, float t) { return a + (b - a) * t; }
static inline float sstep(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0.f, 1.f); return t * t * (3 - 2 * t); }
static inline float sq(float x) { return x * x; }
static inline float gauss(float x) { return std::exp(-x * x); }

// 三次平滑并/差/交，k 为融合半径
static inline float smin(float a, float b, float k) {
  float h = std::max(k - std::fabs(a - b), 0.f) / k;
  return std::min(a, b) - h * h * h * k * (1.f / 6.f);
}
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }

struct M { V r[3]; };  // 行向量矩阵，局部 = R * (p - c)
static inline V mul(const M& m, V p) { return {dot(m.r[0], p), dot(m.r[1], p), dot(m.r[2], p)}; }
static inline V tmul(const M& m, V p) { return m.r[0] * p.x + m.r[1] * p.y + m.r[2] * p.z; }
static M rotm(float ax, float ay, float az) {  // 角度，先 x 后 y 后 z；返回 世界->局部
  const float d = 0.01745329252f;
  float cx = cosf(ax * d), sx = sinf(ax * d), cy = cosf(ay * d), sy = sinf(ay * d), cz = cosf(az * d), sz = sinf(az * d);
  M Rx{{{1, 0, 0}, {0, cx, -sx}, {0, sx, cx}}}, Ry{{{cy, 0, sy}, {0, 1, 0}, {-sy, 0, cy}}}, Rz{{{cz, -sz, 0}, {sz, cz, 0}, {0, 0, 1}}};
  auto mm = [](const M& a, const M& b) {
    M o; for (int i = 0; i < 3; i++) o.r[i] = b.r[0] * a.r[i].x + b.r[1] * a.r[i].y + b.r[2] * a.r[i].z; return o; };
  M R = mm(Rz, mm(Ry, Rx));
  M T; T.r[0] = {R.r[0].x, R.r[1].x, R.r[2].x}; T.r[1] = {R.r[0].y, R.r[1].y, R.r[2].y}; T.r[2] = {R.r[0].z, R.r[1].z, R.r[2].z};
  return T;
}
static M frame(V xa, V ya) {  // 由两轴构造正交局部系
  V x = norm(xa), z = norm(cross(x, ya)), y = cross(z, x); return M{{x, y, z}};
}

static inline float sdSphere(V p, V c, float r) { return len(p - c) - r; }
static inline float sdEll(V p, V r) {
  float k0 = len(p / r), k1 = len(p / (r * r));
  return k1 < 1e-9f ? -std::min(r.x, std::min(r.y, r.z)) : k0 * (k0 - 1.f) / k1;
}
static inline float sdEll(V p, V c, V r) { return sdEll(p - c, r); }
static inline float sdEll(V p, V c, V r, const M& m) { return sdEll(mul(m, p - c), r); }
static inline float sdCone(V p, V a, V b, float ra, float rb) {  // 线性变半径胶囊
  V ab = b - a; float t = clampf(dot(p - a, ab) / dot(ab, ab), 0.f, 1.f);
  return len(p - a - ab * t) - mix(ra, rb, t);
}
static inline float sdBox(V p, V h, float r) {
  V q{std::fabs(p.x) - h.x + r, std::fabs(p.y) - h.y + r, std::fabs(p.z) - h.z + r};
  V m{std::max(q.x, 0.f), std::max(q.y, 0.f), std::max(q.z, 0.f)};
  return len(m) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.f) - r;
}

// Catmull-Rom 重采样
struct CP { V p; float a, r; };
static std::vector<CP> spline(const std::vector<CP>& c, int sub) {
  std::vector<CP> o; int n = (int)c.size();
  auto cr = [](float p0, float p1, float p2, float p3, float t) {
    return 0.5f * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t); };
  for (int i = 0; i + 1 < n; i++) {
    CP A = c[std::max(i - 1, 0)], B = c[i], C = c[i + 1], D = c[std::min(i + 2, n - 1)];
    if (i == 0) A.p = B.p * 2.f - C.p;
    if (i + 2 >= n) D.p = C.p * 2.f - B.p;
    for (int s = 0; s < sub; s++) {
      float t = (float)s / sub;
      o.push_back({{cr(A.p.x, B.p.x, C.p.x, D.p.x, t), cr(A.p.y, B.p.y, C.p.y, D.p.y, t), cr(A.p.z, B.p.z, C.p.z, D.p.z, t)},
                   mix(B.a, C.a, t * t * (3 - 2 * t)), mix(B.r, C.r, t * t * (3 - 2 * t))});
    }
  }
  o.push_back(c.back()); return o;
}

struct Curve {  // 带每点半径/强度的空间曲线
  std::vector<CP> c; V bc; float br = 0;
  void build(const std::vector<CP>& cp, int sub = 8) {
    c = spline(cp, sub); V lo = c[0].p, hi = c[0].p;
    for (auto& q : c) { lo = {std::min(lo.x, q.p.x), std::min(lo.y, q.p.y), std::min(lo.z, q.p.z)}; hi = {std::max(hi.x, q.p.x), std::max(hi.y, q.p.y), std::max(hi.z, q.p.z)}; }
    bc = (lo + hi) * 0.5f; br = 0; for (auto& q : c) br = std::max(br, len(q.p - bc) + q.r);
  }
  float tube(V p) const {  // 变半径管
    float far = len(p - bc) - br; if (far > 25.f) return far;
    float d = 1e9f;
    for (size_t i = 0; i + 1 < c.size(); i++) d = std::min(d, sdCone(p, c[i].p, c[i + 1].p, c[i].r, c[i + 1].r));
    return d;
  }
  // 最近点：返回距离，输出强度、半径、切线、最近点
  float nearest(V p, float& a, float& r, V& tan, V& q) const {
    float best = 1e18f; 
    for (size_t i = 0; i + 1 < c.size(); i++) {
      V ab = c[i + 1].p - c[i].p; float t = clampf(dot(p - c[i].p, ab) / std::max(dot(ab, ab), 1e-9f), 0.f, 1.f);
      V n = c[i].p + ab * t; float d2 = dot(p - n, p - n);
      if (d2 < best) { best = d2; a = mix(c[i].a, c[i + 1].a, t); r = mix(c[i].r, c[i + 1].r, t); tan = ab; q = n; }
    }
    tan = norm(tan); return std::sqrt(best);
  }
};

// ---------- 噪声 ----------
static inline uint32_t hsh(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16);
}
static inline float rnd01(int x, int y, int z) { return (hsh(x, y, z) & 0xffffff) * (1.f / 16777215.f); }
static inline float vnoise(V p) {  // 值噪声 [-1,1]
  int ix = (int)std::floor(p.x), iy = (int)std::floor(p.y), iz = (int)std::floor(p.z);
  float fx = p.x - ix, fy = p.y - iy, fz = p.z - iz;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  float v = 0;
  for (int k = 0; k < 2; k++) for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++)
    v += rnd01(ix + i, iy + j, iz + k) * (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * (k ? fz : 1 - fz);
  return v * 2 - 1;
}
static inline float fbm(V p, int oct) { float a = 0.5f, s = 0; for (int i = 0; i < oct; i++) { s += a * vnoise(p); p = p * 2.03f + V{17.1f, 9.2f, 5.7f}; a *= 0.5f; } return s; }

// ---------- 稀疏 Surface Nets ----------
struct Mesh { std::vector<V> v, n; std::vector<int> q; };

template <class F> static V gradf(const F& f, V p, float e) {
  return V{f(V{p.x + e, p.y, p.z}) - f(V{p.x - e, p.y, p.z}), f(V{p.x, p.y + e, p.z}) - f(V{p.x, p.y - e, p.z}), f(V{p.x, p.y, p.z + e}) - f(V{p.x, p.y, p.z - e})} * (0.5f / e);
}

template <class F> static void extractMesh(const F& f, V lo, V hi, float h, int relax, Mesh& out) {
  const int B = 8, C = B + 1; const float bs = h * B;
  int nx = (int)std::ceil((hi.x - lo.x) / bs), ny = (int)std::ceil((hi.y - lo.y) / bs), nz = (int)std::ceil((hi.z - lo.z) / bs);
  const int G = 4;  // 先用 4x4x4 块粗筛
  int gx = (nx + G - 1) / G, gy = (ny + G - 1) / G, gz = (nz + G - 1) / G;
  std::vector<int> bidx((size_t)nx * ny * nz, -1);
  std::vector<uint8_t> act((size_t)nx * ny * nz, 0);
#pragma omp parallel for schedule(dynamic, 8)
  for (int g = 0; g < gx * gy * gz; g++) {
    int i = g % gx, j = (g / gx) % gy, k = g / (gx * gy); float s = bs * G;
    V c{lo.x + (i + .5f) * s, lo.y + (j + .5f) * s, lo.z + (k + .5f) * s};
    if (std::fabs(f(c)) > s * 0.866f * 1.7f + 4.f) continue;
    for (int kk = k * G; kk < std::min((k + 1) * G, nz); kk++) for (int jj = j * G; jj < std::min((j + 1) * G, ny); jj++) for (int ii = i * G; ii < std::min((i + 1) * G, nx); ii++) {
      V b{lo.x + (ii + .5f) * bs, lo.y + (jj + .5f) * bs, lo.z + (kk + .5f) * bs};
      if (std::fabs(f(b)) < bs * 0.866f * 1.8f + 1.2f) act[ii + (size_t)nx * (jj + (size_t)ny * kk)] = 1;
    }
  }
  std::vector<int> blocks; for (size_t i = 0; i < act.size(); i++) if (act[i]) { bidx[i] = (int)blocks.size(); blocks.push_back((int)i); }
  size_t nb = blocks.size();
  std::vector<float> val(nb * C * C * C); std::vector<int> vi(nb * B * B * B, -1); std::vector<std::vector<V>> bv(nb);
#pragma omp parallel for schedule(dynamic, 16)
  for (size_t b = 0; b < nb; b++) {
    int id = blocks[b], bi = id % nx, bj = (id / nx) % ny, bk = id / (nx * ny); float* w = &val[b * C * C * C];
    V o{lo.x + bi * bs, lo.y + bj * bs, lo.z + bk * bs};
    for (int k = 0; k < C; k++) for (int j = 0; j < C; j++) for (int i = 0; i < C; i++) w[i + C * (j + C * k)] = f(V{o.x + i * h, o.y + j * h, o.z + k * h});
    for (int k = 0; k < B; k++) for (int j = 0; j < B; j++) for (int i = 0; i < B; i++) {
      float c[8]; int m = 0;
      for (int t = 0; t < 8; t++) { c[t] = w[(i + (t & 1)) + C * ((j + ((t >> 1) & 1)) + C * (k + (t >> 2)))]; if (c[t] < 0) m |= 1 << t; }
      if (m == 0 || m == 255) continue;
      static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
      V s{0, 0, 0}; int n = 0;
      for (auto& e : E) { float a = c[e[0]], d = c[e[1]]; if ((a < 0) == (d < 0)) continue; float t = a / (a - d);
        V pa{(float)(e[0] & 1), (float)((e[0] >> 1) & 1), (float)(e[0] >> 2)}, pb{(float)(e[1] & 1), (float)((e[1] >> 1) & 1), (float)(e[1] >> 2)};
        s = s + mix(pa, pb, t); n++; }
      s = s * (1.f / n); vi[b * B * B * B + i + B * (j + B * k)] = (int)bv[b].size();
      bv[b].push_back({o.x + (i + s.x) * h, o.y + (j + s.y) * h, o.z + (k + s.z) * h});
    }
  }
  std::vector<int> off(nb + 1, 0); for (size_t b = 0; b < nb; b++) off[b + 1] = off[b] + (int)bv[b].size();
  out.v.resize(off[nb]);
#pragma omp parallel for
  for (size_t b = 0; b < nb; b++) std::copy(bv[b].begin(), bv[b].end(), out.v.begin() + off[b]);
  auto cell = [&](int i, int j, int k) -> int {
    if (i < 0 || j < 0 || k < 0) return -1; int bi = i / B, bj = j / B, bk = k / B; if (bi >= nx || bj >= ny || bk >= nz) return -1;
    int b = bidx[bi + (size_t)nx * (bj + (size_t)ny * bk)]; if (b < 0) return -1;
    int t = vi[(size_t)b * B * B * B + (i % B) + B * ((j % B) + B * (k % B))]; return t < 0 ? -1 : off[b] + t; };
  std::vector<std::vector<int>> tq(omp_get_max_threads());
#pragma omp parallel for schedule(dynamic, 64)
  for (size_t b = 0; b < nb; b++) {
    auto& Q = tq[omp_get_thread_num()]; int id = blocks[b], bi = id % nx, bj = (id / nx) % ny, bk = id / (nx * ny); float* w = &val[b * C * C * C];
    for (int k = 0; k < B; k++) for (int j = 0; j < B; j++) for (int i = 0; i < B; i++) {
      float a = w[i + C * (j + C * k)]; int I = bi * B + i, J = bj * B + j, K = bk * B + k;
      auto emit = [&](float d, int q0, int q1, int q2, int q3) {
        if ((a < 0) == (d < 0) || q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return;
        if (a < 0) { Q.push_back(q0); Q.push_back(q1); Q.push_back(q2); Q.push_back(q3); } else { Q.push_back(q3); Q.push_back(q2); Q.push_back(q1); Q.push_back(q0); } };
      emit(w[i + 1 + C * (j + C * k)], cell(I, J - 1, K - 1), cell(I, J, K - 1), cell(I, J, K), cell(I, J - 1, K));
      emit(w[i + C * (j + 1 + C * k)], cell(I - 1, J, K - 1), cell(I - 1, J, K), cell(I, J, K), cell(I, J, K - 1));
      emit(w[i + C * (j + C * (k + 1))], cell(I - 1, J - 1, K), cell(I, J - 1, K), cell(I, J, K), cell(I - 1, J, K));
    }
  }
  for (auto& t : tq) out.q.insert(out.q.end(), t.begin(), t.end());
  // 切向松弛 + 牛顿投影，让四边形均匀并贴合精确曲面
  size_t nv = out.v.size(); out.n.resize(nv); const float e = h * 0.35f;
  auto project = [&](int steps) {
#pragma omp parallel for schedule(static)
    for (size_t i = 0; i < nv; i++) { V p = out.v[i], g{0, 0, 1};
      for (int s = 0; s < steps; s++) { float d = f(p); g = gradf(f, p, e); float g2 = std::max(dot(g, g), 0.05f); V st = g * (d / g2); float l = len(st); if (l > h) st = st * (h / l); p = p - st; }
      out.v[i] = p; out.n[i] = norm(gradf(f, p, e)); } };
  project(2);
  for (int r = 0; r < relax; r++) {
    std::vector<V> s(nv, V{0, 0, 0}); std::vector<float> c(nv, 0.f);
    for (size_t i = 0; i < out.q.size(); i += 4) for (int t = 0; t < 4; t++) { int a = out.q[i + t], b = out.q[i + ((t + 1) & 3)]; s[a] = s[a] + out.v[b]; s[b] = s[b] + out.v[a]; c[a] += 1; c[b] += 1; }
#pragma omp parallel for
    for (size_t i = 0; i < nv; i++) if (c[i] > 0) { V d = s[i] * (1.f / c[i]) - out.v[i]; d = d - out.n[i] * dot(d, out.n[i]); out.v[i] = out.v[i] + d * 0.6f; }
    project(1);
  }
}

// ---------- 供 Python 调用的公共接口 ----------
#define SCULPT_API(FUNC, INIT)                                                                                  \
  static Mesh G_mesh;                                                                                           \
  extern "C" {                                                                                                  \
  void s_init() { INIT(); }                                                                                     \
  void s_eval(const float* p, long n, float* o) {                                                               \
    _Pragma("omp parallel for schedule(dynamic,1024)") for (long i = 0; i < n; i++) o[i] = FUNC(V{p[3 * i], p[3 * i + 1], p[3 * i + 2]}); } \
  void s_grad(const float* p, long n, float e, float* o) {                                                      \
    _Pragma("omp parallel for schedule(dynamic,1024)") for (long i = 0; i < n; i++) { V g = gradf(FUNC, V{p[3 * i], p[3 * i + 1], p[3 * i + 2]}, e); o[3 * i] = g.x; o[3 * i + 1] = g.y; o[3 * i + 2] = g.z; } } \
  void s_extract(const float* b, float h, int relax, long* nv, long* nq) {                                      \
    G_mesh = Mesh(); extractMesh(FUNC, V{b[0], b[1], b[2]}, V{b[3], b[4], b[5]}, h, relax, G_mesh); *nv = (long)G_mesh.v.size(); *nq = (long)G_mesh.q.size() / 4; } \
  void s_copy(float* v, float* n, int* q) { memcpy(v, G_mesh.v.data(), G_mesh.v.size() * 12); memcpy(n, G_mesh.n.data(), G_mesh.n.size() * 12); memcpy(q, G_mesh.q.data(), G_mesh.q.size() * 4); G_mesh = Mesh(); } \
  }
