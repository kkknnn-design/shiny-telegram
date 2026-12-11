"""物理机考题库用的插图：生成内联 SVG（线条、文字都用 currentColor，深色主题下自动变色）。

被 tools/build-quiz-mech-td.py 引用。每个函数返回一段 <svg>…</svg> 字符串。
"""
import math

FONT = 'font-family="Times New Roman,Times,serif" font-size="14"'


def svg(w, h, body):
    return (f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg" fill="none" '
            f'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" {FONT}>{body}</svg>')


def n(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.')


def num(v):
    """坐标轴刻度：俄式小数逗号。"""
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '0') else s.replace('.', ',').replace('-', '−')


def text(x, y, s, anchor='middle', italic=False, size=None, sub=''):
    st = ' font-style="italic"' if italic else ''
    sz = f' font-size="{size}"' if size else ''
    tail = f'<tspan font-size="10" dy="4">{sub}</tspan>' if sub else ''
    return f'<text x="{n(x)}" y="{n(y)}" text-anchor="{anchor}" fill="currentColor" stroke="none"{st}{sz}>{s}{tail}</text>'


def line(x1, y1, x2, y2, extra=''):
    return f'<line x1="{n(x1)}" y1="{n(y1)}" x2="{n(x2)}" y2="{n(y2)}"{extra}/>'


def dashed(x1, y1, x2, y2):
    return line(x1, y1, x2, y2, ' stroke-dasharray="4 3" stroke-width="1"')


def head(x1, y1, x2, y2, size=7):
    """在 (x2, y2) 画指向 (x2, y2) 的实心箭头。"""
    a = math.atan2(y2 - y1, x2 - x1)
    pts = [(x2, y2)]
    for d in (2.6, -2.6):
        pts.append((x2 - size * math.cos(a + d / 6), y2 - size * math.sin(a + d / 6)))
    return '<polygon points="' + ' '.join(f'{n(x)},{n(y)}' for x, y in pts) + '" fill="currentColor" stroke="none"/>'


def arrow(x1, y1, x2, y2, size=7, extra=''):
    return line(x1, y1, x2, y2, extra) + head(x1, y1, x2, y2, size)


def poly(pts, extra=''):
    return '<polyline points="' + ' '.join(f'{n(x)},{n(y)}' for x, y in pts) + f'"{extra}/>'


def dot(x, y, r=2.6):
    return f'<circle cx="{n(x)}" cy="{n(y)}" r="{r}" fill="currentColor" stroke="none"/>'


def axes(ox, oy, right, up, down=0, xl='x', yl=('', ''), zero=True):
    out = arrow(ox, oy + down, ox, oy - up, 6) + arrow(ox, oy, ox + right, oy, 6)
    out += text(ox - 6, oy - up + 4, yl[0], 'end', True, sub=yl[1])
    out += text(ox + right - 2, oy + 16, xl, 'middle', True)
    if zero:
        out += text(ox - 5, oy + 14, '0', 'end', size=12)
    return out


# ---------- 四个小图（选项 1–4），可在上方加一张“已知”图 ----------

CURVES = {
    'c+': lambda x: 0.6,
    'c-': lambda x: -0.6,
    'l+': lambda x: 0.9 * x,
    'l-': lambda x: -0.9 * x,
    'q+': lambda x: x * x,
    'qd': lambda x: -x * x,
    'sq': lambda x: 1 - (1 - x) ** 2,
}


def panel(x0, y0, kind, yl, xl, signed, label=None):
    """一张 140×105 的小坐标图。signed=True 时 x 轴在中间。"""
    ox = x0 + 22
    if signed:
        oy, up, down, amp = y0 + 50, 42, 38, 34
    else:
        oy, up, down, amp = y0 + 82, 74, 4, 64
    out = axes(ox, oy, 105, up, down, xl, yl)
    f = CURVES[kind]
    xs = [i / 40 for i in range(41)]
    if kind in ('c+', 'c-'):
        xs = [0.02 + 0.8 * i / 40 for i in range(41)]
    out += poly([(ox + 2 + 86 * x, oy - amp * f(x)) for x in xs], ' stroke-width="2.4"')
    if label:
        out += text(x0 + 4, y0 + 102, label, 'start', size=13)
    return out


def graphs4(kinds, yl, xl, signed, given=None, given_yl=None, given_signed=None):
    """kinds：四个选项图的曲线类型；given：上方已知图的曲线类型。"""
    w, top = 300, 0
    body = ''
    if given:
        body += panel(80, 0, given, given_yl, xl, given_signed if given_signed is not None else signed)
        top = 115
        body += line(10, top - 4, 290, top - 4, ' stroke-width=".6" opacity=".4"')
    for i, k in enumerate(kinds):
        body += panel(8 + 150 * (i % 2), top + 4 + 112 * (i // 2), k, yl, xl, signed, f'{i + 1})')
    return svg(w, top + 230, body)


# ---------- 圆盘与方向 1–4 ----------

def disk():
    cx, cy, rx, ry, th = 150, 72, 86, 24, 20
    b = line(cx, 8, cx, cy) + text(cx + 10, 18, '3')
    b += f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}"/>'
    b += line(cx - rx, cy, cx - rx, cy + th) + line(cx + rx, cy, cx + rx, cy + th)
    b += f'<path d="M{cx - rx},{cy + th} A{rx},{ry} 0 0 0 {cx + rx},{cy + th}"/>'
    b += dot(cx, cy) + text(cx + 12, cy + 4, 'O', size=12)
    b += line(cx, cy + th + ry, cx, 182) + text(cx + 10, 180, '4')
    t = math.radians(150)
    ax, ay = cx + rx * math.cos(t), cy + ry * math.sin(t)
    dx, dy = -rx * math.sin(t), ry * math.cos(t)
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    b += line(ax + 60 * ux, ay + 60 * uy, ax - 110 * ux, ay - 110 * uy)
    b += text(ax + 60 * ux - 2, ay + 60 * uy - 7, '1') + text(ax - 110 * ux + 6, ay - 110 * uy + 14, '2')
    b += dot(ax, ay) + text(ax + 4, ay - 8, 'A', 'start', True)
    return svg(300, 190, b)


# ---------- T–S 图上的卡诺循环 ----------

def carnot_ts():
    ox, oy = 40, 160
    x1, x2, yt, yb = 85, 185, 52, 118
    b = axes(ox, oy, 195, 150, 0, 'S', ('T', ''), zero=False)
    b += dashed(ox, yt, x1, yt) + dashed(ox, yb, x1, yb) + dashed(x1, yb, x1, oy) + dashed(x2, yb, x2, oy)
    b += f'<rect x="{x1}" y="{yt}" width="{x2 - x1}" height="{yb - yt}" stroke-width="2"/>'
    mx, my = (x1 + x2) / 2, (yt + yb) / 2
    b += head(mx - 10, yt, mx + 6, yt) + head(x2, my - 10, x2, my + 6) + head(mx + 10, yb, mx - 6, yb) + head(x1, my + 10, x1, my - 6)
    b += text(x1 - 4, yt - 6, '1') + text(x2 + 4, yt - 6, '2') + text(x2 + 8, yb + 16, '3') + text(x1 - 8, yb + 16, '4')
    return svg(250, 180, b)


# ---------- 螺线与点 M ----------

def spiral(inward):
    cx, cy, a, k = 110, 92, 5, 7.0
    pts = []
    th = 0.0
    while th <= 3.35 * math.pi:
        r = a + k * th
        pts.append((cx + r * math.cos(th), cy - r * math.sin(th)))
        th += 0.05
    b = poly(pts, ' stroke-width="1.8"')
    tm = 1.5 * math.pi + 2 * math.pi
    r = a + k * tm
    mx, my = cx + r * math.cos(tm), cy - r * math.sin(tm)
    dx = k * math.cos(tm) - r * math.sin(tm)
    dy = -(k * math.sin(tm) + r * math.cos(tm))
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    if inward:
        ux, uy = -ux, -uy
    b += dot(mx, my, 3) + text(mx, my - 9, 'M', italic=True)
    sx, sy = mx - 14 * ux, my + 14
    b += arrow(sx, sy, sx + 34 * ux, sy + 34 * uy, 7)
    return svg(220, 190, b)


# ---------- 带网格的函数图（振动） ----------

def plot(x0, y0, w, h, xr, yr, fn, xt, yt, xl, yl):
    def X(v):
        return x0 + (v - xr[0]) / (xr[1] - xr[0]) * w

    def Y(v):
        return y0 + h - (v - yr[0]) / (yr[1] - yr[0]) * h
    b = ''
    for v in xt:
        b += line(X(v), y0, X(v), y0 + h, ' stroke-width=".6" opacity=".35"')
        b += text(X(v), y0 + h + 14, num(v), size=11)
    for v in yt:
        b += line(x0, Y(v), x0 + w, Y(v), ' stroke-width=".6" opacity=".35"')
        b += text(x0 - 4, Y(v) + 4, num(v), 'end', size=11)
    b += f'<rect x="{n(x0)}" y="{n(y0)}" width="{n(w)}" height="{n(h)}" stroke-width="1"/>'
    if yr[0] < 0 < yr[1]:
        b += line(x0, Y(0), x0 + w, Y(0), ' stroke-width="1"')
    pts = [(X(xr[0] + (xr[1] - xr[0]) * i / 200), Y(fn(xr[0] + (xr[1] - xr[0]) * i / 200))) for i in range(201)]
    b += poly(pts, ' stroke-width="2.2"')
    b += text(x0 + w, y0 + h + 30, xl, 'end', True, 12)
    b += text(x0 + 2, y0 - 6, yl, 'start', True, 12)
    return b


def oscill(panels):
    """panels：[(fn, yr, yticks, 标签)]，共用 t 轴设置 TX=(xr, xticks)。"""
    (xr, xt), rows = panels
    b, y = '', 18
    for fn, yr, yt, yl in rows:
        b += plot(48, y, 230, 110, xr, yr, fn, xt, yt, 't, с', yl)
        y += 165
    return svg(310, y - 8, b)


# ---------- 麦克斯韦分布 ----------

def maxwell_f(v, vp):
    return 4 / math.sqrt(math.pi) * v * v / vp ** 3 * math.exp(-(v / vp) ** 2)


def maxwell(curves, strip=False):
    """curves：[(vp, 标签)]。strip=True 时画 dv 窄条和 v_вер。"""
    ox, oy, sx, sy = 38, 160, 62, 118
    b = axes(ox, oy, 225, 150, 0, 'v', ('f(v)', ''))
    for vp, lab in curves:
        pts = [(ox + sx * v, oy - sy * maxwell_f(v, vp)) for v in [i / 60 for i in range(0, 211)]]
        b += poly(pts, ' stroke-width="2.2"')
        if lab:
            b += text(ox + sx * vp + 8, oy - sy * maxwell_f(vp, vp) - 6, lab, 'start', size=13)
    if strip:
        vp = curves[0][0]
        v1, v2 = 0.62 * vp, 0.70 * vp
        pts = [(ox + sx * v1, oy)] + [(ox + sx * v, oy - sy * maxwell_f(v, vp)) for v in [v1 + (v2 - v1) * i / 8 for i in range(9)]] + [(ox + sx * v2, oy)]
        b += '<polygon points="' + ' '.join(f'{n(x)},{n(y)}' for x, y in pts) + '" fill="currentColor" fill-opacity=".35" stroke-width="1"/>'
        b += text(ox + sx * v1 - 4, oy + 16, 'dv', 'end', True, 12)
        b += dashed(ox + sx * vp, oy, ox + sx * vp, oy - sy * maxwell_f(vp, vp))
        b += text(ox + sx * vp, oy + 16, 'v', italic=True, size=13, sub='вер')
    return svg(280, 182, b)


# ---------- 共振曲线 ----------

def resonance(curves):
    """curves：[(β, 标签, (标签处 ω, A), 引线连到曲线上的 ω)]，固有频率 ω0 = 1。"""
    ox, oy, sx, sy = 38, 170, 110, 22
    b = axes(ox, oy, 245, 160, 0, 'ω', ('A', ''))

    def A(w, beta):
        return 1 / math.sqrt((1 - w * w) ** 2 + 4 * beta * beta * w * w)
    for beta, lab, (lw, la), cw in curves:
        pts = [(ox + sx * w, oy - sy * A(w, beta)) for w in [i / 100 for i in range(0, 211)]]
        b += poly(pts, ' stroke-width="2"')
        px, py, tx, ty = ox + sx * cw, oy - sy * A(cw, beta), ox + sx * lw, oy - sy * la
        b += line(px, py, tx, ty + (-4 if ty > py else 4) * 0, ' stroke-width=".8"')
        b += f'<circle cx="{n(tx)}" cy="{n(ty)}" r="8" fill="var(--card, #fff)" stroke-width=".8"/>' + text(tx, ty + 4.5, lab, size=12)
    b += dashed(ox + sx, oy, ox + sx, oy - 150) + text(ox + sx, oy + 16, 'ω', italic=True, size=13, sub='0')
    return svg(290, 190, b)


# ---------- p–V 图上从同一点出发的四条线 ----------

def pv_four():
    ox, oy = 38, 172
    V0, p0 = 55, 120
    b = axes(ox, oy, 230, 160, 0, 'V', ('p', ''))
    x0, y0 = ox + V0, oy - p0
    b += line(x0, y0, ox + 205, y0, ' stroke-width="2"') + text(ox + 212, y0 + 4, '1', 'start')
    for g, lab in ((1.67, '2'), (1.0, '3')):
        pts = [(ox + V, oy - p0 * (V0 / V) ** g) for V in range(V0, 206, 3)]
        b += poly(pts, ' stroke-width="2"')
        b += text(pts[-1][0] + 7, pts[-1][1] + 5, lab, 'start')
    b += line(x0, y0, x0, oy - 12, ' stroke-width="2"') + text(x0 - 8, oy - 14, '4', 'end')
    b += dot(x0, y0, 3.2)
    return svg(280, 190, b)


# ---------- 圆周上的点 A 与四个方向 ----------

def circle_acc():
    cx, cy, r = 130, 125, 78
    ax, ay = cx, cy - r
    b = f'<circle cx="{cx}" cy="{cy}" r="{r}" stroke-width="1.6"/>' + dot(cx, cy) + text(cx + 10, cy + 14, 'O', size=12)
    b += arrow(ax, ay, ax + 62, ay, 7, ' stroke-dasharray="5 3"') + text(ax + 66, ay - 6, 'v', 'start', True)
    b += arrow(ax, ay, ax - 58, ay, 7, ' stroke-width="2"') + text(ax - 64, ay - 6, '1', 'end')
    b += arrow(ax, ay, ax + 42, ay + 42, 7, ' stroke-width="2"') + text(ax + 48, ay + 52, '2', 'start')
    b += arrow(ax, ay, ax, ay + 58, 7, ' stroke-width="2"') + text(ax + 8, ay + 66, '3', 'start')
    b += arrow(ax, ay, ax - 42, ay + 42, 7, ' stroke-width="2"') + text(ax - 48, ay + 52, '4', 'end')
    b += dot(ax, ay, 3.2) + text(ax + 6, ay - 8, 'A', 'start', True)
    return svg(260, 212, b)
