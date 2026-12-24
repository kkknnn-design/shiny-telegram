# 从 Copernicus DEM（30 米一格）里认出绒布冰川的冰塔林，写成 js/towers-data.js。
# 用法：python -I tools/build_towers.py <放 d30.npz 的目录>（d30.npz 由 build_terrain.py 的取数步骤得到）
# 认法：冰塔带在高程里是一片细颗粒的起伏，几十米一个凸起；中间高出来的长脊是碎石带；上游平整的冰面没有凸起。
# 每个凸起 = 一簇冰塔，位置是量出来的；30 米一格会把尖顶抹平，所以塔高是按凸起的高度往回推的估计值。
import sys, os, base64
sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
from scipy import ndimage as nd
LAT, LON = 27.989167, 86.925556
KX, KZ = 111320 * np.cos(np.radians(LAT)), 110820
ST = 10
# 只认这几段冰川：名字, x0, x1, z0, z1, 海拔下限, 上限
ZONES = [('东绒布', -2300, 2750, -11900, -4650, 5640, 6340), ('中绒布', -6350, -3300, -9400, -4700, 5380, 5765), ('东绒布支流', 700, 2700, -11900, -10650, 5800, 6120)]


def main(dem):
    d = np.load(os.path.join(dem, 'd30.npz')); h = d['h'].astype(float); N, R0, C0 = int(d['N']), int(d['R0']), int(d['C0'])
    T, M = [], []
    for zi, (name, x0, x1, z0, z1, a0, a1) in enumerate(ZONES):
        X, Z = np.arange(x0 - 400, x1 + 400, ST), np.arange(z0 - 400, z1 + 400, ST); xx, zz = np.meshgrid(X, Z)
        H = nd.map_coordinates(h, [(29 - (LAT - zz / KZ)) * N - R0, (LON + xx / KX - 86) * N - C0], order=3, mode='nearest')
        G = lambda s: nd.gaussian_filter(H, s / ST)
        big = G(170); gy, gx = np.gradient(big, ST); slope = np.degrees(np.arctan(np.hypot(gx, gy)))
        base = G(70); bump = G(13) - G(42); alt = G(130)
        # 冰川：长条的平地。离山坡近的地方谷坡会混进来，收进去一圈
        ice = nd.binary_opening(slope < 9.5, iterations=int(60 / ST)); lab, n = nd.label(ice); sz = nd.sum(ice, lab, range(1, n + 1)); ice = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s * ST * ST > 8e5]); ice = nd.binary_erosion(ice, iterations=int(40 / ST))
        ok = ice & (alt > a0) & (alt < a1) & (xx > x0) & (xx < x1) & (zz > z0) & (zz < z1)
        rough = np.sqrt(nd.gaussian_filter(bump * bump, 80 / ST))
        ridge = (G(35) - G(150)); mor = ok & (ridge > 4.2)     # 碎石护着下面的冰化得慢，所以高出一道脊
        mor = nd.binary_opening(mor, iterations=1)
        fy, fx = np.gradient(G(240), ST); flow = np.arctan2(-fy, -fx)     # 冰往哪边流；冰帆顺着它排
        pk = (bump == nd.maximum_filter(bump, footprint=np.hypot(*np.mgrid[-3:4, -3:4]) <= 3.2)) & ok & ~mor & (bump > .38) & (rough > .55)
        j, i = np.nonzero(pk); k = 0
        for a, b in zip(j, i):
            if any(abs(t[0] - X[b]) < 24 and abs(t[1] - Z[a]) < 24 for t in T[-400:]): continue
            T.append((X[b], Z[a], bump[a, b], alt[a, b], zi, flow[a, b])); k += 1
        q = np.zeros_like(mor); q[::4, ::4] = True; j2, i2 = np.nonzero(mor & q); M += [(X[b], Z[a]) for a, b in zip(j2, i2)]
        print(f'{name}: 冰面 {ok.sum() * ST * ST / 1e6:.1f} km²，冰塔 {k} 簇，碎石带 {len(j2)} 点，凸起中位 {np.median([t[2] for t in T if t[4] == zi]):.1f} m')
    T = np.array(T); hgt = np.clip(5.5 + 5.2 * T[:, 2], 7, 31)      # 米
    out = np.concatenate([np.stack([T[:, 0], T[:, 1], hgt * 20, T[:, 5] * 1000], 1).round().astype('<i2').ravel(), np.array(M).round().astype('<i2').ravel()])
    b = base64.b64encode(out.tobytes()).decode()
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'js', 'towers-data.js')
    open(here, 'w', encoding='utf8', newline='\n').write('// 由 tools/build_towers.py 从 Copernicus DEM 认出来的冰塔簇（x, z, 高×20, 冰流方向×1000）和碎石带（x, z），不要手改\n(typeof window!=="undefined"?window:globalThis).TOWERS={n:%d,m:%d,data:"%s"};\n' % (len(T), len(M), b))
    print('共', len(T), '簇，塔高', np.percentile(hgt, [5, 50, 95]).round(1), '文件', len(b) // 1024, 'KB')
    np.savez(os.path.join(dem, 'towers.npz'), T=T, M=np.array(M), hgt=hgt)


main(sys.argv[1])
