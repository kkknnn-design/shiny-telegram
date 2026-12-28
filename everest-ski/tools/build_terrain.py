"""把哥白尼 GLO-30 / GLO-90 高程做成游戏用的三张高度图 -> ../js/terrain-data.js

用法: python build_terrain.py <缓存目录>
  缓存目录里没有 d30.npz / d90.npz 时，会从 AWS 公开数据桶按数据块读取（约 40 MB）。
坐标: 原点 = 珠峰顶, x 向东, z 向南, 单位米。
近处: 25 m 网格 16 km 见方; 远处: 120 m 网格 96 km 见方; 最外圈: 480 m 网格 192 km 见方。
网格越粗, 山脊越圆, 所以外面两圈抽稀时偏向局部最高点, 再把脊和沟锐化一点。
30 m 网格会把尖峰削低几十到一百多米, 所以用公布的海拔对各主峰做局部校正。
"""
import base64, os, struct, sys, urllib.request, zlib
import numpy as np
from scipy import ndimage as nd

sys.stdout.reconfigure(encoding="utf-8")
CACHE = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'js', 'terrain-data.js')


# ---------- 读取 COG ----------
def rng(url, a, b):
    for _ in range(4):
        try:
            r = urllib.request.Request(url, headers={'Range': f'bytes={a}-{b}'})
            return urllib.request.urlopen(r, timeout=60).read()
        except OSError as e:
            err = e
    raise err


class Cog:
    SIZE = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 11: 4, 16: 8}
    FMT = {1: 'B', 3: 'H', 4: 'I', 5: 'II', 12: 'd', 16: 'Q', 11: 'f'}

    def __init__(s, url):
        s.url, s.head = url, rng(url, 0, 262143)
        o = struct.unpack('<I', s.head[4:8])[0]
        n = struct.unpack('<H', s.at(o, 2))[0]
        raw, s.tag = s.at(o + 2, n * 12), {}
        for i in range(n):
            t, ty, c = struct.unpack('<HHI', raw[i * 12:i * 12 + 8])
            size = s.SIZE[ty] * c
            val = raw[i * 12 + 8:i * 12 + 12]
            b = val if size <= 4 else s.at(struct.unpack('<I', val)[0], size)
            if ty != 2:
                s.tag[t] = struct.unpack('<' + s.FMT[ty] * c, b[:size])

    def at(s, o, n):
        return s.head[o:o + n] if o + n <= len(s.head) else rng(s.url, o, o + n - 1)

    def tile(s, tx, ty):
        d = s.tag
        w, tw, th = d[256][0], d[322][0], d[323][0]
        i = ty * ((w + tw - 1) // tw) + tx
        raw = zlib.decompress(rng(s.url, d[324][i], d[324][i] + d[325][i] - 1))
        a = np.frombuffer(raw, np.uint8).reshape(th, -1)
        if d.get(317, (1,))[0] == 3:                      # 浮点预测: 按字节平面差分
            a = np.cumsum(a, axis=1, dtype=np.uint8).reshape(th, 4, tw).astype(np.uint32)
            return ((a[:, 0] << 24) | (a[:, 1] << 16) | (a[:, 2] << 8) | a[:, 3]).view(np.float32)
        return a.view('<f4')

    def window(s, x0, y0, x1, y1):
        tw, th = s.tag[322][0], s.tag[323][0]
        out = np.zeros((y1 - y0, x1 - x0), np.float32)
        for ty in range(y0 // th, (y1 - 1) // th + 1):
            for tx in range(x0 // tw, (x1 - 1) // tw + 1):
                t, ax, ay = s.tile(tx, ty), tx * tw, ty * th
                xa, xb, ya, yb = max(x0, ax), min(x1, ax + tw), max(y0, ay), min(y1, ay + th)
                out[ya - y0:yb - y0, xa - x0:xb - x0] = t[ya - ay:yb - ay, xa - ax:xb - ax]
        return out


def load(res):
    f = os.path.join(CACHE, f'd{res}.npz')
    if not os.path.exists(f):
        n = {90: 1200, 30: 3600}[res]
        la0, la1, lo0, lo1 = (27, 29, 86, 88) if res == 90 else (27.86, 28.12, 86.76, 87.08)
        r0, r1, c0, c1 = (round(v * n) for v in (29 - la1, 29 - la0, lo0 - 86, lo1 - 86))
        big = np.zeros((r1 - r0, c1 - c0), np.float32)
        for i, lat in enumerate((28, 27)):
            for j, lon in enumerate((86, 87)):
                a, b, c, d = max(r0, i * n), min(r1, i * n + n), max(c0, j * n), min(c1, j * n + n)
                if a >= b or c >= d:
                    continue
                name = f'Copernicus_DSM_COG_{ {30: 10, 90: 30}[res] }_N{lat}_00_E0{lon}_00_DEM'
                g = Cog(f'https://copernicus-dem-{res}m.s3.amazonaws.com/{name}/{name}.tif')
                big[a - r0:b - r0, c - c0:d - c0] = g.window(c - j * n, a - i * n, d - j * n, b - i * n)
        np.savez(f, h=big, R0=r0, C0=c0, N=n)
    a = np.load(f)
    return a['h'], int(a['R0']), int(a['C0']), int(a['N'])


# ---------- 局部坐标 ----------
h30, h90 = load(30), load(90)
i, j = np.unravel_index(h30[0].argmax(), h30[0].shape)
LAT, LON = 29 - (h30[1] + i) / h30[3], 86 + (h30[2] + j) / h30[3]
KX, KZ = 111320 * np.cos(np.radians(LAT)), 110820


def sample(src, x, z):
    h, r0, c0, n = src
    return nd.map_coordinates(h, [(29 - (LAT - z / KZ)) * n - r0, (LON + x / KX - 86) * n - c0], order=3, mode='nearest')


# 名称, 纬度, 经度, 公布海拔, 校正半径
PEAKS = [
    ('珠峰', None, None, 8848.86, 170), ('南峰', 27.98615, 86.92520, 8749, 130),
    ('洛子峰', 27.96167, 86.93306, 8516, 190), ('洛子夏尔', 27.95833, 86.94361, 8383, 170),
    ('努子峰', 27.96722, 86.88667, 7861, 190), ('章子峰', 28.02472, 86.91417, 7543, 200),
    ('普莫里', 28.01528, 86.82806, 7161, 220), ('马卡鲁', 27.88917, 87.08861, 8485, 420),
    ('卓奥友', 28.09417, 86.66083, 8188, 420), ('格重康', 28.09750, 86.74417, 7952, 380),
    ('阿玛达布拉姆', 27.86139, 86.86111, 6812, 330), ('珠穆隆索', 27.93000, 87.10800, 7804, 380),
    ('巴伦策', 27.87194, 86.97917, 7129, 380), ('卓拉策', 27.91800, 86.76700, 6440, 300),
    ('梅拉峰', 27.70889, 86.86889, 6476, 380), ('岛峰', 27.92250, 86.93560, 6189, 260),
]


def grid(src, x0, z0, step, n, peaks):
    ax = x0 + np.arange(n) * step
    az = z0 + np.arange(n) * step
    X, Z = np.meshgrid(ax, az)
    H = sample(src, X, Z).astype(np.float64)
    for name, la, lo, alt, rad in peaks:
        px, pz = (0.0, 0.0) if la is None else ((lo - LON) * KX, (LAT - la) * KZ)
        if not (ax[0] + 500 < px < ax[-1] - 500 and az[0] + 500 < pz < az[-1] - 500):
            continue
        near = np.hypot(X - px, Z - pz) < (60 if name in ('珠峰', '南峰') else max(350, step * 3))
        k = np.where(near, H, -1).argmax()
        a, b = np.unravel_index(k, H.shape)
        d = min(alt - H[a, b], 130 if step < 100 else 260)      # 差太多说明网格上没有这座峰, 不硬拔
        r = np.hypot(X - ax[b], Z - az[a])
        H += d * np.exp(-r / rad) * np.exp(-(r / (rad * 3)) ** 2)
        print(f'  {name:8s} x={ax[b]:8.0f} z={az[a]:8.0f}  校正 {d:+6.1f} m -> {H[a, b]:.1f}')
    return H


def pack(H, x0, z0, step, scale):
    lo = float(np.floor(H.min()))
    q = np.round((H - lo) / scale).astype(np.int64)
    assert q.max() < 65536
    p = q.copy()                                           # 平面预测 a+b-c, 残差很小
    p[1:, 1:] = q[1:, 1:] - (q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1])
    p[0, 1:] = q[0, 1:] - q[0, :-1]
    p[1:, 0] = q[1:, 0] - q[:-1, 0]
    u = (p & 0xffff).astype(np.uint16).ravel()
    u = ((u << 1) ^ np.where(u & 0x8000, 0xffff, 0).astype(np.uint16)).astype(np.uint16)
    raw = (u & 255).astype(np.uint8).tobytes() + (u >> 8).astype(np.uint8).tobytes()
    b = base64.b64encode(zlib.compress(raw, 9)).decode()
    return f'{{x0:{x0},z0:{z0},step:{step},n:{H.shape[0]},min:{lo},scale:{scale},data:"{b}"}}'


def coarse(src, x0, z0, step, n, peaks, keep, sharp):
    """先按 1/k 的细网格取样, 抽稀时混入局部最高点, 山脊的天际线才不会被抹平"""
    k = max(1, round(step / 90))
    if k > 1:
        H = grid(src, x0 - step / 2 + step / k / 2, z0 - step / 2 + step / k / 2, step / k, n * k, peaks)
        B = H.reshape(n, k, n, k).swapaxes(1, 2).reshape(n, n, -1)
        H = B.mean(2) * (1 - keep) + B.max(2) * keep
    else:
        H = grid(src, x0, z0, step, n, peaks)
    d = H - nd.gaussian_filter(H, 1.6)
    land = np.clip((H - 3000) / 1500, 0, 1)
    return H + d * np.where(d > 0, sharp, sharp * .7) * land


print('近处'); near = grid(h30, -10000, -9500, 25, 721, PEAKS)
print('远处'); far = coarse(h90, -48000, -48000, 120, 801, PEAKS, 0, .55)
print('最外圈'); wide = coarse(h90, -90000, -96000, 480, 401, [], .55, .35)
near_js, far_js, wide_js = pack(near, -10000, -9500, 25, 0.1), pack(far, -48000, -48000, 120, 0.5), pack(wide, -90000, -96000, 480, 1)
print('大小 KB', len(near_js) // 1024, len(far_js) // 1024, len(wide_js) // 1024)
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// 由 tools/build_terrain.py 生成, 不要手改。\n'
            '// 高程来源: Copernicus DEM GLO-30/GLO-90 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018,\n'
            '// provided under COPERNICUS by the European Union and ESA; all rights reserved.\n'
            f'(typeof window!=="undefined"?window:globalThis).TERRAIN={{lat:{LAT:.6f},lon:{LON:.6f},near:{near_js},far:{far_js},wide:{wide_js}}};\n')
print('写出', os.path.getsize(OUT) // 1024, 'KB')
