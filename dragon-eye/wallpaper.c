// 恶魔之眼 / 巨龙之眼：把 index.html 里的着色器铺到桌面图标下面，视线跟随全局鼠标。
// 用 build.py 编译（它会从 index.html 抽出着色器生成 shaders.h，每种外观一个 exe，APP_NAME 是名字）。
#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shellapi.h>
#include <dwmapi.h>
#include <math.h>
#include <stdio.h>
#include <GL/gl.h>
#include "shaders.h"

// ---------------- OpenGL 函数 ----------------
#define GLFUNCS \
  F(GLuint, CreateShader, (GLenum)) F(void, ShaderSource, (GLuint, GLsizei, const char **, const GLint *)) \
  F(void, CompileShader, (GLuint)) F(void, GetShaderiv, (GLuint, GLenum, GLint *)) \
  F(void, GetShaderInfoLog, (GLuint, GLsizei, GLsizei *, char *)) F(GLuint, CreateProgram, (void)) \
  F(void, AttachShader, (GLuint, GLuint)) F(void, LinkProgram, (GLuint)) F(void, GetProgramiv, (GLuint, GLenum, GLint *)) \
  F(void, GetProgramInfoLog, (GLuint, GLsizei, GLsizei *, char *)) F(void, UseProgram, (GLuint)) \
  F(GLint, GetUniformLocation, (GLuint, const char *)) F(void, Uniform1i, (GLint, GLint)) F(void, Uniform1f, (GLint, float)) \
  F(void, Uniform2f, (GLint, float, float)) F(void, GenFramebuffers, (GLsizei, GLuint *)) F(void, BindFramebuffer, (GLenum, GLuint)) \
  F(void, DeleteFramebuffers, (GLsizei, const GLuint *)) F(GLenum, CheckFramebufferStatus, (GLenum)) \
  F(void, FramebufferTexture2D, (GLenum, GLenum, GLenum, GLuint, GLint)) F(void, DrawBuffers, (GLsizei, const GLenum *)) \
  F(void, TexStorage2D, (GLenum, GLsizei, GLenum, GLsizei, GLsizei)) F(void, GenerateMipmap, (GLenum)) F(void, ActiveTexture, (GLenum)) \
  F(void, GenVertexArrays, (GLsizei, GLuint *)) F(void, BindVertexArray, (GLuint)) \
  F(void, GenQueries, (GLsizei, GLuint *)) F(void, BeginQuery, (GLenum, GLuint)) F(void, EndQuery, (GLenum)) \
  F(void, GetQueryObjectuiv, (GLuint, GLenum, GLuint *))
#define F(r, n, a) typedef r(APIENTRY *PFN_##n) a; static PFN_##n gl##n;
GLFUNCS
#undef F
typedef HGLRC(WINAPI *PFN_CCA)(HDC, HGLRC, const int *);
typedef BOOL(WINAPI *PFN_SI)(int);

enum { FRAG = 0x8B30, VERT = 0x8B31, COMPILE = 0x8B81, LINK = 0x8B82, FBO = 0x8D40, ATT0 = 0x8CE0, TEX0 = 0x84C0,
       RGBA32F_ = 0x8814, RGBA16F_ = 0x881A, CLAMP = 0x812F, ELAPSED = 0x88BF, QRES = 0x8866, COMPLETE = 0x8CD5 };
enum { P_skinH, P_skinL, P_skinD, P_iris, P_sclera, P_state, P_scene, P_post, NPROG };

typedef struct { GLuint f, tex[2]; int n, w, h; } Target;
static GLuint prog[NPROG];
static HWND wall, ctl;
static HDC dc;
static int W, H;
static RECT mon;
static FILE *logf_;
static volatile BOOL paused, stopping;
static HANDLE renderer;
static const wchar_t *NAME = APP_NAME, *RUNKEY = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
#define WM_TRAY (WM_APP + 1)
#define WM_READY (WM_APP + 2)

static void die(const wchar_t *what, const char *detail) {
  wchar_t b[3000]; swprintf(b, 3000, L"%ls\n\n%hs", what, detail ? detail : "");
  if (logf_) { fprintf(logf_, "FAIL %s\n", detail ? detail : ""); fflush(logf_); }
  MessageBoxW(NULL, b, NAME, MB_ICONERROR); ExitProcess(1);
}

// ---------------- 着色器与渲染目标 ----------------
static GLuint shader(GLenum type, const char *a, const char *b, const wchar_t *name) {
  const char *src[2] = { a, b ? b : "" }; GLint ok; char log[2000] = "";
  GLuint s = glCreateShader(type); glShaderSource(s, 2, src, NULL); glCompileShader(s); glGetShaderiv(s, COMPILE, &ok);
  if (!ok) { glGetShaderInfoLog(s, 2000, NULL, log); die(name, log); }
  return s;
}
static Target target(int w, int h, int n, GLenum fmt0, GLenum fmt1, GLint filter, BOOL mips, GLint wrap) {
  Target t = { 0 }; GLenum bufs[2] = { ATT0, ATT0 + 1 }; int lv = 1;
  if (mips) for (int m = max(w, h); m > 1; m >>= 1) lv++;
  t.n = n; t.w = w; t.h = h;
  glGenFramebuffers(1, &t.f); glBindFramebuffer(FBO, t.f); glGenTextures(n, t.tex);
  for (int i = 0; i < n; i++) {
    glBindTexture(GL_TEXTURE_2D, t.tex[i]); glTexStorage2D(GL_TEXTURE_2D, lv, i ? fmt1 : fmt0, w, h);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, mips ? GL_LINEAR_MIPMAP_LINEAR : filter);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, filter);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, wrap); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, CLAMP);
    glFramebufferTexture2D(FBO, ATT0 + i, GL_TEXTURE_2D, t.tex[i], 0);
  }
  glDrawBuffers(n, bufs);
  if (glCheckFramebufferStatus(FBO) != COMPLETE) die(L"显卡不支持所需的浮点渲染目标。", NULL);
  return t;
}
static void freeT(Target *t) { glDeleteTextures(t->n, t->tex); glDeleteFramebuffers(1, &t->f); }
static void mip(Target *t) { glActiveTexture(TEX0); for (int i = 0; i < t->n; i++) { glBindTexture(GL_TEXTURE_2D, t->tex[i]); glGenerateMipmap(GL_TEXTURE_2D); } }
static void set1(int p, const char *n, float v) { glUniform1f(glGetUniformLocation(prog[p], n), v); }
static void begin(int p, Target *t, const GLuint *tex, int nt) {
  int w = t ? t->w : W, h = t ? t->h : H; char n[4] = "uT0";
  glUseProgram(prog[p]); glBindFramebuffer(FBO, t ? t->f : 0); glViewport(0, 0, w, h);
  glUniform2f(glGetUniformLocation(prog[p], "uRes"), (float)w, (float)h);
  for (int i = 0; i < nt; i++) { glActiveTexture(TEX0 + i); glBindTexture(GL_TEXTURE_2D, tex[i]); n[2] = (char)('0' + i); glUniform1i(glGetUniformLocation(prog[p], n), i); }
}
static void tri(void) { glDrawArrays(GL_TRIANGLES, 0, 3); }

// ---------------- 桌面 ----------------
static BOOL CALLBACK findWorker(HWND h, LPARAM lp) {        // 旧式桌面：图标层所在窗口后面的那个 WorkerW
  if (FindWindowExW(h, NULL, L"SHELLDLL_DefView", NULL)) *(HWND *)lp = FindWindowExW(NULL, h, L"WorkerW", NULL);
  return TRUE;
}
static LRESULT CALLBACK wallProc(HWND h, UINT m, WPARAM w, LPARAM l) {
  if (m == WM_NCHITTEST) return HTTRANSPARENT;
  if (m == WM_ERASEBKGND) return 1;
  if (m == WM_PAINT) { ValidateRect(h, NULL); return 0; }
  return DefWindowProcW(h, m, w, l);
}
static void attach(HINSTANCE inst) {
  HWND pm = FindWindowW(L"Progman", NULL), parent = NULL, view; DWORD_PTR r;
  for (int i = 0; !pm && i < 60; i++) { Sleep(500); pm = FindWindowW(L"Progman", NULL); }
  if (!pm) die(L"找不到桌面窗口。", NULL);
  SendMessageTimeoutW(pm, 0x052C, 0xD, 0, SMTO_NORMAL, 1000, &r);
  SendMessageTimeoutW(pm, 0x052C, 0xD, 1, SMTO_NORMAL, 1000, &r);
  view = FindWindowExW(pm, NULL, L"SHELLDLL_DefView", NULL);
  BOOL raised = view && (GetWindowLongPtrW(pm, GWL_EXSTYLE) & WS_EX_NOREDIRECTIONBITMAP);   // Windows 11 24H2 起的新桌面结构
  if (raised) parent = pm; else { EnumWindows(findWorker, (LPARAM)&parent); if (!parent) parent = pm; }
  WNDCLASSW wc = { 0 }; wc.style = CS_OWNDC; wc.lpfnWndProc = wallProc; wc.hInstance = inst; wc.lpszClassName = L"DragonEyeWall"; RegisterClassW(&wc);
  POINT o = { mon.left, mon.top }; MapWindowPoints(NULL, parent, &o, 1);
  wall = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | (raised ? WS_EX_LAYERED : 0), wc.lpszClassName, NAME, WS_CHILD | WS_CLIPSIBLINGS, o.x, o.y, W, H, parent, NULL, inst, NULL);
  if (!wall) { char e[40]; sprintf(e, "CreateWindow error %lu", GetLastError()); die(L"无法把窗口放到桌面上。", e); }
  if (raised) { SetLayeredWindowAttributes(wall, 0, 255, LWA_ALPHA); SetWindowPos(wall, view, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
  if (logf_) fprintf(logf_, "desktop raised=%d parent=%p view=%p size=%dx%d\n", raised, (void *)parent, (void *)view, W, H);
}
// 有窗口把整个屏幕盖住时就不必画了
static BOOL CALLBACK covers(HWND h, LPARAM lp) {
  RECT r, x; int ck = 0; wchar_t c[64];
  if (!IsWindowVisible(h) || IsIconic(h) || (GetWindowLongPtrW(h, GWL_EXSTYLE) & WS_EX_TRANSPARENT)) return TRUE;
  DwmGetWindowAttribute(h, DWMWA_CLOAKED, &ck, sizeof ck); if (ck) return TRUE;
  GetClassNameW(h, c, 64); if (!wcscmp(c, L"Progman") || !wcscmp(c, L"WorkerW")) return TRUE;
  if (GetWindowLongPtrW(h, GWL_EXSTYLE) & WS_EX_LAYERED) { BYTE a = 255; DWORD f = 0; if (!GetLayeredWindowAttributes(h, NULL, &a, &f) || ((f & LWA_ALPHA) && a < 255) || (f & LWA_COLORKEY)) return TRUE; }
  if (FAILED(DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, &r, sizeof r)) || !IntersectRect(&x, &r, &mon)) return TRUE;
  int slack = IsZoomed(h) ? H / 12 : 0;                      // 最大化的窗口会给任务栏留位置
  if (x.right - x.left >= W - 2 && x.bottom - x.top >= H - 2 - slack) { *(BOOL *)lp = TRUE; return FALSE; }
  return TRUE;
}

// ---------------- 托盘 ----------------
static void tray(DWORD msg) {
  NOTIFYICONDATAW n = { sizeof n }; n.hWnd = ctl; n.uID = 1; n.uFlags = NIF_ICON | NIF_TIP | NIF_MESSAGE; n.uCallbackMessage = WM_TRAY;
  n.hIcon = LoadIconW(GetModuleHandleW(NULL), MAKEINTRESOURCEW(1)); wcscpy_s(n.szTip, 128, NAME); Shell_NotifyIconW(msg, &n);
}
static BOOL autorun(int set) {                               // -1 查询，0 关，1 开
  HKEY k; wchar_t p[MAX_PATH + 2] = L"\"", v[MAX_PATH + 2]; DWORD n = sizeof v; LSTATUS e;
  GetModuleFileNameW(NULL, p + 1, MAX_PATH); wcscat_s(p, MAX_PATH + 2, L"\"");
  if (set < 0) return RegGetValueW(HKEY_CURRENT_USER, RUNKEY, L"DragonEye", RRF_RT_REG_SZ, NULL, v, &n) == 0 && !_wcsicmp(v, p);   // 两种外观共用一项，只会自动启动一个
  if (RegOpenKeyExW(HKEY_CURRENT_USER, RUNKEY, 0, KEY_SET_VALUE, &k)) return FALSE;
  if (set) e = RegSetValueExW(k, L"DragonEye", 0, REG_SZ, (BYTE *)p, (DWORD)(wcslen(p) + 1) * 2);
  else e = RegDeleteValueW(k, L"DragonEye");
  RegCloseKey(k); return e == 0;
}
static void quit(void) { stopping = TRUE; if (renderer) WaitForSingleObject(renderer, 1500); tray(NIM_DELETE); ShowWindow(wall, SW_HIDE); DestroyWindow(wall); ExitProcess(0); }
static void relaunch(void) {                                 // 换分辨率或资源管理器重启后，重来一遍最稳妥
  wchar_t p[MAX_PATH], c[MAX_PATH + 16]; STARTUPINFOW si = { sizeof si }; PROCESS_INFORMATION pi;
  GetModuleFileNameW(NULL, p, MAX_PATH); swprintf(c, MAX_PATH + 16, L"\"%ls\" -wait", p);
  CreateProcessW(p, c, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi); quit();
}
static LRESULT CALLBACK ctlProc(HWND h, UINT m, WPARAM w, LPARAM l) {
  static UINT born; if (!born) born = RegisterWindowMessageW(L"TaskbarCreated");
  if (m == born && wall) { relaunch(); return 0; }
  if (m == WM_READY) { ShowWindow(wall, SW_SHOWNA); return 0; }
  if (m == WM_DISPLAYCHANGE) { SetTimer(h, 1, 1500, NULL); return 0; }
  if (m == WM_TIMER) {
    KillTimer(h, 1); MONITORINFO mi = { sizeof mi }; POINT z = { 0, 0 }; GetMonitorInfoW(MonitorFromPoint(z, MONITOR_DEFAULTTOPRIMARY), &mi);
    if (!EqualRect(&mi.rcMonitor, &mon)) relaunch(); return 0;
  }
  if (m == WM_CLOSE || (m == WM_ENDSESSION && w)) { quit(); return 0; }
  if (m == WM_TRAY && (LOWORD(l) == WM_RBUTTONUP || LOWORD(l) == WM_LBUTTONUP)) {
    POINT p; GetCursorPos(&p); HMENU k = CreatePopupMenu();
    AppendMenuW(k, MF_STRING, 1, paused ? L"继续" : L"暂停"); AppendMenuW(k, MF_STRING | (autorun(-1) ? MF_CHECKED : 0), 2, L"开机自动启动");
    AppendMenuW(k, MF_SEPARATOR, 0, NULL); AppendMenuW(k, MF_STRING, 3, L"退出，换回原来的壁纸");
    SetForegroundWindow(h); int c = TrackPopupMenu(k, TPM_RETURNCMD | TPM_NONOTIFY, p.x, p.y, 0, h, NULL); DestroyMenu(k);
    if (c == 1) paused = !paused; else if (c == 2) { if (!autorun(!autorun(-1))) MessageBoxW(NULL, L"没能修改开机启动项。", NAME, MB_ICONWARNING); } else if (c == 3) quit();
    return 0;
  }
  return DefWindowProcW(h, m, w, l);
}
static double now(void) { static LARGE_INTEGER f; LARGE_INTEGER t; if (!f.QuadPart) QueryPerformanceFrequency(&f); QueryPerformanceCounter(&t); return (double)t.QuadPart / (double)f.QuadPart; }

static void initGL(void) {
  PIXELFORMATDESCRIPTOR pf = { sizeof pf, 1, PFD_DRAW_TO_WINDOW | PFD_SUPPORT_OPENGL | PFD_DOUBLEBUFFER, PFD_TYPE_RGBA, 24 };
  dc = GetDC(wall); SetPixelFormat(dc, ChoosePixelFormat(dc, &pf), &pf);
  HGLRC a = wglCreateContext(dc); wglMakeCurrent(dc, a);
  PFN_CCA cca = (PFN_CCA)wglGetProcAddress("wglCreateContextAttribsARB"); const int at[] = { 0x2091, 4, 0x2092, 3, 0x9126, 1, 0 };
  HGLRC c = cca ? cca(dc, NULL, at) : NULL; if (!c) die(L"显卡驱动不支持 OpenGL 4.3。", NULL);
  wglMakeCurrent(dc, c); wglDeleteContext(a);
#define F(r, n, a) if (!(gl##n = (PFN_##n)wglGetProcAddress("gl" #n))) die(L"显卡驱动缺少 OpenGL 函数。", "gl" #n);
  GLFUNCS
#undef F
  PFN_SI si = (PFN_SI)wglGetProcAddress("wglSwapIntervalEXT"); if (si) si(0);
  if (logf_) { fprintf(logf_, "gpu %s | %s\n", glGetString(GL_RENDERER), glGetString(GL_VERSION)); fflush(logf_); }
  GLuint vao, vs = shader(VERT, src_vert, NULL, L"vert"); glGenVertexArrays(1, &vao); glBindVertexArray(vao);
  const char *fs[NPROG] = { src_skinH, src_skinL, src_skinD, src_iris, src_sclera, src_state, src_scene, src_post };
  const wchar_t *nm[NPROG] = { L"skinH", L"skinL", L"skinD", L"iris", L"sclera", L"state", L"scene", L"post" };
  for (int i = 0; i < NPROG; i++) {
    GLint ok; char log[2000] = ""; prog[i] = glCreateProgram(); glAttachShader(prog[i], vs); glAttachShader(prog[i], shader(FRAG, src_common, fs[i], nm[i]));
    glLinkProgram(prog[i]); glGetProgramiv(prog[i], LINK, &ok); if (!ok) { glGetProgramInfoLog(prog[i], 2000, NULL, log); die(nm[i], log); }
  }
}

static void step(const char *n, double t0) { if (logf_) { glFinish(); fprintf(logf_, "  %s done at %.2fs\n", n, now() - t0); fflush(logf_); } }

// 绘制单独一个线程：显卡驱动等待时会用到窗口消息，和消息循环放一起会互相等死
static DWORD WINAPI render(LPVOID arg) {
  (void)arg; initGL();
  // 只算一次的贴图：虹膜、眼白、睁眼与闭眼的皮肤
  double t0 = now(); GLint N = GL_NEAREST, L = GL_LINEAR;
  Target iris = target(8192, 1024, 2, RGBA16F_, RGBA16F_, L, TRUE, GL_REPEAT); begin(P_iris, &iris, NULL, 0); tri(); mip(&iris); step("iris", t0);
  Target scl = target(2560, 2560, 1, RGBA16F_, 0, L, FALSE, CLAMP); begin(P_sclera, &scl, NULL, 0); tri(); step("sclera", t0);
  Target Ht = target(W, H, 2, RGBA32F_, RGBA16F_, N, FALSE, CLAMP), Lt = target(W, H, 2, RGBA16F_, RGBA16F_, N, FALSE, CLAMP), S[2];
  Target scene = target(W, H, 1, RGBA16F_, 0, L, TRUE, CLAMP), st[2];
  for (int i = 0; i < 2; i++) { S[i] = target(W, H, 2, RGBA16F_, RGBA16F_, L, FALSE, CLAMP); st[i] = target(4, 1, 1, RGBA32F_, 0, N, FALSE, CLAMP); }
  glEnable(GL_SCISSOR_TEST);
  for (int c = 0; c < 2; c++) for (int p = P_skinH; p <= P_skinD; p++) {
    GLuint tx[3] = { p == P_skinL ? Ht.tex[0] : Lt.tex[0], p == P_skinL ? Ht.tex[1] : Lt.tex[1], Ht.tex[0] };
    begin(p, p == P_skinH ? &Ht : p == P_skinL ? &Lt : &S[c], tx, p == P_skinH ? 0 : p == P_skinL ? 2 : 3); set1(p, "uClose", (float)c);
    for (int y = 0; y < H; y += 256) for (int x = 0; x < W; x += 256) { glScissor(x, y, 256, 256); if (stopping) return 0; tri(); glFinish(); }   // 分小块，不卡住系统
    step(p == P_skinH ? "skinH" : p == P_skinL ? "skinL" : "skinD", t0);
  }
  glDisable(GL_SCISSOR_TEST); freeT(&Ht); freeT(&Lt);
  if (logf_) { fprintf(logf_, "bake %.2fs glerr=%x\n", now() - t0, glGetError()); fflush(logf_); }

  HANDLE tm = CreateWaitableTimerExW(NULL, NULL, 2 /* 高精度 */, TIMER_ALL_ACCESS); if (!tm) tm = CreateWaitableTimerW(NULL, FALSE, NULL);
  GLuint q[3]; glGenQueries(3, q); BOOL shown = FALSE, hidden = FALSE; int frame = 0, cnt = 0, lastBat = 0; float time = 0, fade = 0; double last = now(), chk = 0, stat = last, gpu = 0, still = last; POINT pm = { 0, 0 };
  for (;;) {
    if (stopping) return 0;
    double t = now();
    if (t - chk > 0.4) {
      chk = t; hidden = FALSE; EnumWindows(covers, (LPARAM)&hidden);
      HDESK d = OpenInputDesktop(0, FALSE, DESKTOP_READOBJECTS); if (d) CloseDesktop(d); else hidden = TRUE;         // 锁屏
      SYSTEM_POWER_STATUS ps; lastBat = GetSystemPowerStatus(&ps) && ps.ACLineStatus == 0;
    }
    if (fade >= 1 && (hidden || paused)) { if (logf_ && t - stat > 2) { fprintf(logf_, "paused hidden=%d\n", hidden); fflush(logf_); stat = t; cnt = 0; } Sleep(60); last = now(); continue; }
    POINT c; if (!GetCursorPos(&c)) c = pm; if (c.x != pm.x || c.y != pm.y) { still = t; pm = c; }
    float dt = (float)min(t - last, 0.1), s = (float)max(2.0 / H, 2.7 / W); last = t; time = fmodf(time + dt, 4096.0f);
    float mx_ = (c.x - mon.left - W * 0.5f) * s, my = -(c.y - mon.top - H * 0.5f) * s;
    if (logf_) glBeginQuery(ELAPSED, q[frame % 3]);
    begin(P_state, &st[1], st[0].tex, 1); glUniform2f(glGetUniformLocation(prog[P_state], "uMouse"), mx_, my);
    set1(P_state, "uDt", dt); set1(P_state, "uTime", time); set1(P_state, "uFrame", (float)frame); tri();
    Target sw = st[0]; st[0] = st[1]; st[1] = sw;
    GLuint tx[8] = { S[0].tex[0], S[0].tex[1], iris.tex[0], st[0].tex[0], iris.tex[1], scl.tex[0], S[1].tex[0], S[1].tex[1] };
    begin(P_scene, &scene, tx, 8); set1(P_scene, "uTime", time); tri(); mip(&scene);
    fade = min(1.0f, fade + dt / 1.4f); begin(P_post, NULL, scene.tex, 1); set1(P_post, "uTime", time); set1(P_post, "uFade", fade * fade * (3 - 2 * fade)); tri();
    if (logf_) glEndQuery(ELAPSED);
    SwapBuffers(dc); frame++; cnt++;
    if (!shown) { PostMessageW(ctl, WM_READY, 0, 0); shown = TRUE; }
    if (logf_ && frame > 3) {
      GLuint ns; glGetQueryObjectuiv(q[(frame) % 3], QRES, &ns); gpu += ns * 1e-6;
      if (t - stat > 1) {
        float a[16]; glBindFramebuffer(FBO, st[0].f); glReadPixels(0, 0, 4, 1, GL_RGBA, GL_FLOAT, a);
        fprintf(logf_, "fps %.1f gpu %.2fms cursor %ld,%ld gaze %.3f,%.3f pupil %.2f blink %.2f lid %.2f\n", cnt / (t - stat), gpu / cnt, c.x, c.y, a[0], a[1], a[10], a[8], a[11]); fflush(logf_); stat = t; cnt = 0; gpu = 0;
      }
    }
    double fps = (lastBat || t - still > 3) ? 30 : 60, wait = 1 / fps - (now() - t);                                 // 用电池或久不动鼠标时减半
    if (wait > 0.0005) { LARGE_INTEGER d; d.QuadPart = -(LONGLONG)(wait * 1e7); SetWaitableTimer(tm, &d, 0, NULL, NULL, FALSE); WaitForSingleObject(tm, 100); }
  }
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE p0, LPWSTR cmd, int show) {
  (void)p0; (void)show;
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  HANDLE mx = CreateMutexW(NULL, FALSE, L"DragonEyeWallpaper");
  if (WaitForSingleObject(mx, wcsstr(cmd, L"-wait") ? 15000 : 0) == WAIT_TIMEOUT) {              // 已经有一个在运行
    wchar_t t[32] = L""; HWND old = FindWindowW(L"DragonEyeCtl", NULL); if (old) GetWindowTextW(old, t, 32);
    if (!old || !wcscmp(t, NAME)) return 0;
    PostMessageW(old, WM_CLOSE, 0, 0);                                                          // 是另一种外观：请它退出，换自己上
    if (WaitForSingleObject(mx, 8000) == WAIT_TIMEOUT) return 0;
  }
  if (wcsstr(cmd, L"-log ")) logf_ = _wfopen(wcsstr(cmd, L"-log ") + 5, L"w");                    // 排查问题用：帧率、注视角写进文件
  MONITORINFO mi = { sizeof mi }; POINT z = { 0, 0 }; GetMonitorInfoW(MonitorFromPoint(z, MONITOR_DEFAULTTOPRIMARY), &mi);
  mon = mi.rcMonitor; W = mon.right - mon.left; H = mon.bottom - mon.top;
  WNDCLASSW wc = { 0 }; wc.lpfnWndProc = ctlProc; wc.hInstance = inst; wc.lpszClassName = L"DragonEyeCtl"; RegisterClassW(&wc);
  ctl = CreateWindowExW(WS_EX_TOOLWINDOW, wc.lpszClassName, NAME, WS_POPUP, 0, 0, 0, 0, NULL, NULL, inst, NULL);
  tray(NIM_ADD); attach(inst);
  renderer = CreateThread(NULL, 0, render, NULL, 0, NULL);
  MSG m; while (GetMessageW(&m, NULL, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  return 0;
}
