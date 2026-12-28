# 标题字形：从 Noto Serif SC（SIL OFL 1.1，Windows 自带的可变字重版）取轮廓，写进 js/title.js 的 glyphs 标记之间。
# 韩文、天城文这个字体里没有，用 HAND 里的笔画自己画，粗细跟宋体一致。
# 用法：python tools/build_title.py        需要 fonttools
import json, math, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
FONT = 'C:/Windows/Fonts/NotoSerifSC-VF.ttf'
BIG, SMALL = '夜下珠峰のエベレストEVRSTL\'ЭВЕРСТ', 'EVERSTBYNIGHTLAUDCO НОЧЙ'
WB, WL, WS = 300, 200, 420                            # 汉字、字母、小字各自的字重：同样粗细下字母看着更重，小字缩小后要略重才清楚
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'js', 'title.js')

def cut(ch, font):
    gs = font.getGlyphSet(); n = font.getBestCmap()[ord(ch)]
    p = SVGPathPen(gs, ntos=lambda v: str(round(v))); gs[n].draw(TransformPen(p, (1, 0, 0, -1, 0, 0)))
    return [round(gs[n].width), p.getCommands()]

# ---------- 自己画的字：'x,y x,y …|粗细,粗细…'，y 向下，基线 0，字高约 880 ----------
def spl(P, n=9):
    if len(P) == 2: return P
    R = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(1 if i else 0, n + 1):
            t = k / n; R.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return R
def poly(Q):
    if sum(Q[i][0] * Q[(i + 1) % len(Q)][1] - Q[(i + 1) % len(Q)][0] * Q[i][1] for i in range(len(Q))) < 0: Q = Q[::-1]   # 方向一致，叠在一起才不会打洞
    return 'M' + 'L'.join(f'{round(x)} {round(y)}' for x, y in Q) + 'Z'
def stroke(s):
    ps, ws = s.split('|'); R = spl([tuple(map(float, q.split(','))) for q in ps.split()]); W = [float(v) for v in ws.split(',')]; S = [0]
    for i in range(1, len(R)): S.append(S[-1] + math.dist(R[i], R[i - 1]))
    A, B = [], []
    for i, (x, y) in enumerate(R):
        a, b = R[max(0, i - 1)], R[min(len(R) - 1, i + 1)]; l = math.dist(a, b) or 1; nx, ny = (b[1] - a[1]) / l, -(b[0] - a[0]) / l
        u = S[i] / S[-1] * (len(W) - 1); j = min(len(W) - 2, int(u)); w = (W[j] + (W[j + 1] - W[j]) * (u - j)) / 2; A.append((x + nx * w, y + ny * w)); B.append((x - nx * w, y - ny * w))
    return poly(A + B[::-1])
def ring(cx, cy, rx, ry, a, b):                         # a = 左右粗，b = 上下细
    e = lambda p, q, s: 'M' + 'L'.join(f'{round(cx + p * math.cos(s * t / 48 * math.tau))} {round(cy + q * math.sin(s * t / 48 * math.tau))}' for t in range(48)) + 'Z'
    return e(rx, ry, 1) + e(rx - a, ry - b, -1)
V = lambda x, y0, y1, w=50: poly([(x - w / 2 - 34, y0 + 10), (x - w / 2 + 6, y0 - 26), (x + w / 2, y0 + 16), (x + w / 2, y1 - 8), (x - w / 2, y1 + 6), (x - w / 2, y0 + 44)])   # 竖：顶上一个斜的起笔
H = lambda x0, x1, y, w=26: poly([(x0, y - w / 2), (x1 - 20, y - w / 2 - 2), (x1, y + 2), (x1 - 6, y + w / 2 + 4), (x0, y + w / 2)])
HAND = {}
def ae(x=700): return [V(x, -820, 20, 44), V(x + 180, -850, 70, 50)]
HAND['에'] = (960, [ring(280, -400, 208, 232, 46, 28), H(500, 706, -408)] + ae())
HAND['베'] = (960, [V(110, -700, -90, 46), V(430, -700, -90, 46), H(110, 430, -430), H(110, 430, -118), H(440, 706, -430)] + ae())
HAND['레'] = (960, [H(86, 440, -690), V(424, -690, -420, 44), H(92, 440, -424), stroke('110,-424 106,-250 108,-128|44,44,44'), stroke('90,-122 250,-124 390,-150 520,-196|26,28,26,8'), H(500, 706, -430)] + ae())
HAND['스'] = (960, [stroke('492,-800 440,-620 316,-454 110,-330|54,48,34,8'), stroke('456,-640 560,-500 700,-400 862,-338|14,40,54,40'), H(50, 910, -110, 30)])
HAND['트'] = (960, [H(200, 800, -740), H(200, 770, -540), V(212, -740, -330, 48), H(200, 830, -338, 28), H(50, 910, -110, 30)])
HAND['밤'] = (960, [V(170, -800, -430, 46), V(500, -800, -430, 46), H(170, 500, -630), H(170, 500, -448), V(740, -850, -360, 50), H(752, 930, -610), V(250, -290, 40, 46), V(740, -290, 40, 46), H(250, 740, -276), H(250, 740, 14)])
HAND['의'] = (960, [ring(370, -560, 208, 208, 46, 28), H(70, 690, -190, 28), V(830, -850, 70, 50)])
# 天城文：都挂在同一条顶线上，顶线由 title.js 一笔画过
D = lambda x, y1=0: V(x, -640, y1, 50).replace('M', 'M', 1)
HAND['स'] = (660, [D(560), stroke('210,-640 300,-540 262,-420 110,-352|20,46,40,14'), stroke('150,-372 250,-250 360,-10|14,50,34'), H(250, 560, -300)])
HAND['ग'] = (600, [D(480), stroke('205,-640 205,-420 200,-260|48,48,40'), stroke('200,-262 120,-300 92,-226 150,-176 214,-236|16,34,46,32,14')])
HAND['र'] = (470, [stroke('250,-640 352,-520 302,-390 130,-316|20,48,42,12'), stroke('176,-344 280,-210 392,-6|14,52,36')])
HAND['म'] = (680, [D(570), stroke('190,-640 190,-420 186,-210|48,48,40'), stroke('186,-212 104,-258 76,-178 136,-128 200,-190|16,34,46,32,14'), H(186, 570, -306)])
HAND['ा'] = (270, [D(140)])
HAND['थ'] = (680, [D(570), stroke('176,-640 104,-590 92,-520 134,-462 210,-458|30,42,48,40,30'), stroke('200,-458 272,-470 300,-530 268,-588 214,-576|30,38,40,32,16'), stroke('150,-466 100,-380 150,-250 300,-190 570,-300|20,48,52,36,22')])
HAND['त'] = (560, [D(440), stroke('440,-380 270,-390 146,-290 160,-150 300,-6|24,34,50,48,16')])
HAND['क'] = (760, [D(380), stroke('380,-330 250,-420 110,-330 160,-190 380,-300|18,34,50,38,16'), stroke('380,-340 530,-420 650,-300 620,-170 540,-120|18,36,52,40,14')])
HAND['ो'] = (290, [D(140), stroke('150,-640 70,-780 -90,-860 -200,-850|34,40,42,14')])
def build():
    b, l, s = (instantiateVariableFont(TTFont(FONT), {'wght': w}) for w in (WB, WL, WS))
    big = {c: cut(c, l if ord(c) < 0x2000 else b) for c in dict.fromkeys(BIG)}
    for c in 'TТ': w, d = big[c]; q = d.split('Z')[:-1]; assert q[0].startswith('M170 0V'), q[0]; big[c] = [w, 'Z'.join(q[1:]) + 'Z']   # 大字里的 T 不要脚上的衬线：竖要接着往下垂
    small = {c: cut(c, s) for c in dict.fromkeys(SMALL) if c != ' '}
    big.update({c: [w, ''.join(p)] for c, (w, p) in HAND.items()})
    t = open(OUT, encoding='utf8').read(); blob = '/*glyphs:start*/' + 'const BIG = ' + json.dumps(big, ensure_ascii=False, separators=(',', ':')) + ', SMALL = ' + json.dumps(small, ensure_ascii=False, separators=(',', ':')) + ';/*glyphs:end*/'
    t, n = re.subn(r'/\*glyphs:start\*/.*?/\*glyphs:end\*/', lambda m: blob, t, flags=re.S); assert n == 1
    open(OUT, 'w', encoding='utf8', newline='\n').write(t); print(len(big), '个大字', len(small), '个小字', len(blob) // 1024, 'KB')
if __name__ == '__main__': build()
