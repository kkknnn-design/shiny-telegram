"""复习资料（textbooks/outputs/复习资料/）的插图，输出到 复习资料/图/。

运行：py work/figures_review.py（在 textbooks 目录）。
build-review.mjs 会把 Markdown 里引用的图片内嵌进 HTML。
"""
import numpy as np
import matplotlib.pyplot as plt
from figlib import ROOT, style, canvas, box, arrow, stix_ticks, BLUE, ORANGE, GREEN, RED, GRAY, LIGHT, INK

OUT = ROOT / 'outputs/复习资料/图'
OUT.mkdir(parents=True, exist_ok=True)


def save(fig, name):
    fig.savefig(OUT / name, bbox_inches='tight', pad_inches=0.05, facecolor='white')
    plt.close(fig)
    print('  图', name)


def carnot_pv():
    """卡诺循环 p–V 图：1→2 等温膨胀（T1 吸热），2→3 绝热膨胀，3→4 等温压缩（T2 放热），4→1 绝热压缩。"""
    g, T1, T2 = 2.0, 2.0, 1.0   # 示意图：放大绝热线的陡度，四段才看得清
    V1, V2 = 1.0, 1.8
    V3 = V2 * (T1 / T2) ** (1 / (g - 1))
    V4 = V1 * (T1 / T2) ** (1 / (g - 1))
    iso = lambda T, V: T / V
    adi = lambda V0, T0, V: (T0 / V0) * (V0 / V) ** g
    a = np.linspace(V1, V2, 80); b = np.linspace(V2, V3, 80)
    c = np.linspace(V3, V4, 80); d = np.linspace(V4, V1, 80)
    fig, ax = plt.subplots(figsize=(5.4, 3.6))
    ax.fill(np.r_[a, b, c, d], np.r_[iso(T1, a), adi(V2, T1, b), iso(T2, c), iso(T1, V1) * (V1 / d) ** g],
            color=LIGHT['green'], zorder=0)
    ax.plot(a, iso(T1, a), color=RED, lw=2.2)
    ax.plot(b, adi(V2, T1, b), color=GRAY, lw=1.8, ls='--')
    ax.plot(c, iso(T2, c), color=BLUE, lw=2.2)
    ax.plot(d, iso(T1, V1) * (V1 / d) ** g, color=GRAY, lw=1.8, ls='--')
    pts = [(V1, iso(T1, V1)), (V2, iso(T1, V2)), (V3, iso(T2, V3)), (V4, iso(T2, V4))]
    for i, (x, y) in enumerate(pts, 1):
        ax.plot(x, y, 'o', color=INK, ms=4.5, zorder=5)
        off = {1: (-.14, .02), 2: (.06, .04), 3: (.06, .03), 4: (-.14, -.12)}[i]
        ax.text(x + off[0], y + off[1], f'${i}$', fontsize=12)
    ax.annotate('', xy=(1.45, iso(T1, 1.45)), xytext=(1.35, iso(T1, 1.35)),
                arrowprops=dict(arrowstyle='-|>', color=RED, lw=1.5))
    ax.annotate('', xy=(2.7, iso(T2, 2.7)), xytext=(2.9, iso(T2, 2.9)),
                arrowprops=dict(arrowstyle='-|>', color=BLUE, lw=1.5))
    ax.text(1.5, 1.5, '1→2 等温膨胀（温度 $T_1$）\n从高温热源吸热 $Q_1$', color=RED, fontsize=10)
    ax.text(2.0, .03, '3→4 等温压缩（温度 $T_2$）\n向低温热源放热 $Q_2\'$', color=BLUE, fontsize=10)
    ax.text(2.75, .72, '2→3 绝热膨胀\n$T_1$ 降到 $T_2$', color=GRAY, fontsize=9.5)
    ax.text(.32, .55, '4→1 绝热压缩\n$T_2$ 升回 $T_1$', color=GRAY, fontsize=9.5)
    ax.text(1.86, .78, '净功\n$A$', color=GREEN, fontsize=10.5, ha='center', va='center')
    ax.set_xlabel('$V$'); ax.set_ylabel('$p$')
    ax.set_xticks([]); ax.set_yticks([])
    ax.set_xlim(.3, 4.3); ax.set_ylim(0, 2.25)
    save(fig, 'carnot_pv.png')


def carnot_flow():
    """热机与制冷机的能量流向。"""
    fig, ax = canvas(7.0, 3.3, (0, 14.6), (-.8, 6.8))
    for x0, title, rev in [(0, '热机（正循环）', False), (8.0, '制冷机（逆循环）', True)]:
        box(ax, x0 + .3, 5.0, 5.0, 1.0, '高温热源 $T_1$', fc=LIGHT['red'], ec=RED)
        box(ax, x0 + .3, 0.2, 5.0, 1.0, '低温热源 $T_2$', fc=LIGHT['blue'], ec=BLUE)
        box(ax, x0 + 1.5, 2.6, 2.6, 1.2, '工作物质', fc='white', ec=INK)
        ax.text(x0 + 2.8, 6.3, title, ha='center', fontsize=11, color=INK)
        if not rev:
            arrow(ax, (x0 + 2.8, 5.0), (x0 + 2.8, 3.8), color=RED, lw=2, text='吸热 $Q_1$', toff=(.95, 0))
            arrow(ax, (x0 + 2.8, 2.6), (x0 + 2.8, 1.2), color=BLUE, lw=2, text="放热 $Q_2'$", toff=(.95, 0))
            arrow(ax, (x0 + 4.1, 3.2), (x0 + 6.3, 3.2), color=GREEN, lw=2, text='对外做功 $A$', toff=(.35, .45))
        else:
            arrow(ax, (x0 + 2.8, 1.2), (x0 + 2.8, 2.6), color=BLUE, lw=2, text='取走 $Q_2$', toff=(.95, 0))
            arrow(ax, (x0 + 2.8, 3.8), (x0 + 2.8, 5.0), color=RED, lw=2, text='放出 $Q_1$', toff=(.95, 0))
            arrow(ax, (x0 + 6.3, 3.2), (x0 + 4.1, 3.2), color=GREEN, lw=2, text="外界做功 $A'$", toff=(.5, .45))
    ax.text(2.8, -.45, "$Q_1=A+Q_2'$", ha='center', fontsize=11)
    ax.text(10.8, -.45, "$Q_1=Q_2+A'$", ha='center', fontsize=11)
    save(fig, 'carnot_flow.png')


if __name__ == '__main__':
    style()
    carnot_pv()
    carnot_flow()
