"""物理口试有声课：oral-data.json + audio-phys.txt → library/audio/*.m4a + tools/library/oral/audio-index.json。
录音只存这一份（约 120 MB）：网站总共不能超过 1 GB，别再往 tools/ 里复制。

用法（需要 edge-tts、av、numpy，联网；台词走微软在线语音，只含讲义文字）：
  python tools/build-oral-audio.py [m1 t5 ...] [--dump | --fetch]    --dump 只打印台词；--fetch 只取语音，不拼接
每题两个文件：
  <id>.m4a   精听：题目 → 逐句（俄语慢速、中文、俄语再来一遍并留跟读空档）→ 完整作答 → 老师追问
             推导、没有完整读法的例题公式、图（extra）只讲一遍：俄语、中文；完整作答里不念
  <id>s.m4a  只有完整作答（考前连播）
audio-index.json 记每一句的起止时间，网页据此逐句高亮、点句跳转。
语音按句缓存在系统临时目录，断了重跑就续上，改了哪句只重取哪句。之后运行 python tools/build-library.py。
"""
import asyncio
import concurrent.futures
import hashlib
import io
import json
import re
import sys
import tempfile
from pathlib import Path

try:
    import av
    import numpy as np
except ImportError:  # build-library.py 只借用 load/digest，不需要音频库
    av = np = None

ROOT = Path(__file__).resolve().parent.parent
ORAL = ROOT / 'tools' / 'library' / 'oral'
OUT = ROOT / 'library' / 'audio'
INDEX = ROOT / 'tools' / 'library' / 'oral' / 'audio-index.json'
CACHE = Path(tempfile.gettempdir()) / 'oral-audio-cache'
RATE = 24000
STUDENT, TEACHER, CHINESE = 'ru-RU-DmitryNeural', 'ru-RU-SvetlanaNeural', 'zh-CN-XiaoxiaoNeural'
SLOW, NORMAL, ZH_RATE = '-18%', '-6%', '+8%'
TRIES = 60
PACK = 3400  # 每次请求的字节数（上限 4096）。服务忙时排队 12 秒就断开，跟长短无关，所以一次多要一些

# 缩写在考场上要说全称；同一缩写在不同句子里变格不同，所以按上下文替换
ABBR = [
    ('НИСО движется', 'Неинерциальная система отсчёта движется'), ('только в НИСО', 'только в неинерциальной системе отсчёта'),
    ('существование ИСО', 'существование инерциальных систем отсчёта'), ('во всех ИСО', 'во всех инерциальных системах отсчёта'),
    ('все ИСО', 'все инерциальные системы отсчёта'), ('почти ИСО', 'почти инерциальная система отсчёта'),
    ('относительно ИСО', 'относительно инерциальной системы отсчёта'), ('в двух ИСО', 'в двух инерциальных системах отсчёта'),
    ('в ИСО', 'в инерциальной системе отсчёта'), ('ИСО.', 'Инерциальные системы отсчёта.'),
    ('МКТ', 'молекулярно-кинетической теории'), ('ли СТО', 'ли специальная теория относительности'),
]


def ru_say(s):
    for a, b in ABBR:
        s = s.replace(a, b)
    left = re.findall(r'\b(?:Н?ИСО|МКТ|СТО)\b', s)
    if left:
        raise SystemExit(f'缩写没有替换：{s}')
    return s.replace('\u0301', '')


# 中文行里的符号改成能念的话。先整句替换，再按规则替换
ZH_LINE = {
    '最低点速度 √(5gR)，张力 6mg': '最低点速度等于根号下 5 g R，张力等于 6 倍 m g',
    '压强 = 力 / 面积；T(K) = t(°C) + 273.15': '压强等于力除以面积；开尔文温度等于摄氏温度加 273.15',
    '效率=循环功/从高温热源吸的热': '效率等于循环功除以从高温热源吸的热',
    '效率 ≤ 卡诺效率': '效率不大于卡诺效率',
    '单位时间撞击单位面积器壁的次数为 n⟨v⟩/4': '单位时间撞击单位面积器壁的次数，等于四分之一 n 乘平均速率',
    '3R/2→5R/2→7R/2': '从二分之三 R 到二分之五 R，再到二分之七 R',
    '√2 : √(8/π) : √3': '根号二，比根号下 π 分之八，比根号三',
    '因子 4πv²dv': '因子 4 派 v 平方 d v', '因子 4πv²': '因子 4 派 v 平方', '约为 10⁻¹⁵⁰': '约为十的负一百五十次方',
    '(p+ν²a/V²)(V−νb)=νRT。': '第一个括号：p 加 v 平方分之纽平方 a；第二个括号：V 减纽 b；两者之积等于纽 R T。',
    'dp=−ρg dz': 'd p 等于负的柔 g d z', 'p dV=R dT': 'p d V 等于 R d T', '约 10¹⁹ 个': '约有十的十九次方个',
    '约增加 10⁻¹⁰ kg': '约增加十的负十次方千克', 'Δm=ΔE/c²': '德尔塔 m 等于德尔塔 E 除以 c 平方', 'a/V_M²': 'a 除以摩尔体积的平方',
    'ω = 2πν': '欧米伽等于二派纽', '±σ 内 68%，±2σ 内 95%，±3σ 内 99.7%': '正负一个西格玛内 68%，两个西格玛内 95%，三个西格玛内 99.7%',
    '按 1/√N 减小': '按根号 N 分之一减小', '1/6 的分子': '六分之一的分子', '降到 1/e': '降到 e 分之一', '1/3；': '三分之一；', '1/36': '三十六分之一',
    '转动惯量为 ml²/3': '转动惯量为三分之一 m l 平方', 'mv²/2': '二分之一 m v 平方', 'kT/2': '二分之一 k T', '3kT/2': '二分之三 k T',
    '3R/2': '二分之三 R', '5R/2': '二分之五 R', 'dp/dt': 'd p 比 d t', 'hν/c': 'h 纽除以 c', 'δQ/T': '德尔塔 Q 除以 T', 'p=E/c': 'p 等于 E 除以 c',
    '1:12': '1 比 12', '（V、': '（V、', '动能 + 分子间': '动能，加分子间', '势能 + 分子': '势能，加分子', '质心平动 + 绕': '质心平动加绕', '动能 + 静能': '动能加静能',
    # 2026-12-16 补充的推导、例题和图
    '速度 = 速率 × 单位切向矢量': '速度等于速率乘单位切向矢量',
    'v–t 图线': 'v t 图线',
    'F–r 图线': 'F r 图线',
    '约 0.03 m/s²': '约 0.03 米每二次方秒',
    'K′ 系': 'K 撇系',
    '外力做功 kx²/2': '外力做功二分之一 k x 平方',
    '每层的转动惯量为 ⅔ r² dm': '每层的转动惯量为三分之二 r 平方 d m',
    '转过小角 dφ': '转过小角 d 斐',
    '等于 F₀/(mω₀²)；': '等于 F 零，除以 m 欧米伽零平方；',
    'Δl² = Δx² + Δy² + Δz²': '德尔塔 l 的平方，等于德尔塔 x、德尔塔 y、德尔塔 z 三个平方之和',
    'c′ = c − v₀': 'c 撇等于 c 减 v 零',
    '（v² 与动能': '（v 平方与动能',
    '理论中 v² 无限': '理论中 v 平方无限',
    '按 v² 增长': '按 v 平方增长',
    '等于 c² 乘': '等于 c 平方乘',
    '出 6N 个量': '出 6 N 个量',
    '0 °C、32 °F、0 °R': '摄氏零度、华氏三十二度、列氏零度',
    '100 °C、212 °F、80 °R': '摄氏一百度、华氏二百一十二度、列氏八十度',
    'p–T 图': 'p T 图',
    'V–T 图': 'V T 图',
    '1 atm 时': '1 个大气压时',
    '1 atm。': '1 个大气压。',
    '5 atm，': '5 个大气压，',
    '带撇的 A′': '带撇的 A',
    '系数是 1/6，精确计算给出 1/4': '系数是六分之一，精确计算给出四分之一',
    '刚性三原子气体 3R、γ=1.33': '刚性三原子气体 3 R，伽马等于 1.33',
    '7R/2、γ=9/7≈1.29': '二分之七 R，伽马等于七分之九，约 1.29',
    '晶体得 3RT': '晶体得 3 R T',
    '给出常数 3R': '给出常数 3 R',
    '区间 (a, b) 的': '区间 a 到 b 的',
    '最高点为 1/(σ√(2π))，σ 越小': '最高点为西格玛根号二派分之一，西格玛越小',
    '宽 √N 倍': '宽根号 N 倍',
    '±σ 范围内': '正负一个西格玛范围内',
    '旁边的 D′': '旁边的 D 撇',
    '压强降到 1/e 的': '压强降到 e 分之一的',
    '约为 10⁻¹⁵⁰（讲义取值；按 e⁻⁴⁰⁰ 计算约为 10⁻¹⁷⁴）': '约为十的负一百五十次方',
    '概率都是 1/2': '概率都是二分之一',
    '部分体积 V₀ 中': '部分体积 V 零中',
    'S = k ln P（': 'S 等于 k 乘 P 的自然对数（',
    '到 r₀ 后': '到 r 零后',
    '在 r₀ 处势能': '在 r 零处势能',
    '体积为 3b': '体积为 3 b',
    '约 194 °C（': '约 194 摄氏度（',
    'T+U': 'T 加 U', 'N−1': 'N 减 1', 'T–S': 'T S', 'p–V': 'p V', '2–2': '二比二', '5–10': '五到十', 'mw=F': 'm w 等于 F', 'r(t)': 'r t', 'C = Mc': 'C 等于 M c', 'L = mvl': 'L 等于 m v l', 'L = mvr': 'L 等于 m v r', 'i=5': 'i 等于 5', 'p=nkT': 'p 等于 n k T',
}
ZH_RULES = [
    (r'≈|约 约', '约'), (r'736 W', '736 瓦'), (r'100 W', '100 瓦'), (r'km/s', '千米每秒'), (r'm/s', '米每秒'), (r'J/K', '焦耳每开'), (r'mmHg', '毫米汞柱'), (r'\batm\b', '个大气压'),
    (r'cm³', '立方厘米'), (r'(?<=\d )km\b', '千米'), (r'\bkg\b', '千克'), (r'\bmol\b', '摩尔'), (r'\bcal\b', '卡'), (r'\bnm\b', '纳米'), (r'(?<=\d )J\b', '焦耳'), (r'°C', '摄氏度'), (r'(?<=\d )K\b', '开'),
    (r'4πv²', '4 派 v 平方'), (r'²', ' 平方'), (r'³', ' 立方'), ('Q₊', 'Q 正'), ('T₁', 'T 一'), ('T₂', 'T 二'), ('r₀', 'r 零'), ('σₓ', '西格玛 x'), ('C_p', 'C p'),
    ('Δ', '德尔塔'), ('δ', '德尔塔'), ('ω', '欧米伽'), ('γ', '伽马'), ('σ', '西格玛'), ('ν', '纽'), ('μ', '缪'), ('π', '派'), ('ρ', '柔'), (r'→', '到'), (r' ?= ?', '等于'), (r' ?≤ ?', '不大于'), ('−', '减'), (r' ?/ ?', '除以'), (r'(?<=[A-Za-z])\+(?=[A-Za-z])', '加'), (r'\+', '加'), (r'√', '根号'),
    (r'(?<=[A-Za-z])(?=[A-Za-z])(?<!Iω)', ' '),
]


def zh_say(s):
    for a in sorted(ZH_LINE, key=len, reverse=True):
        s = s.replace(a, ZH_LINE[a])
    for a, b in ZH_RULES:
        s = re.sub(a, b, s)
    bad = re.findall(r'[^\u4e00-\u9fffA-Za-z0-9\s，。；：、（）！？“”—–%.·-]', s)
    if bad:
        raise SystemExit(f'中文台词里有念不出的符号 {set(bad)}：{s}')
    return s


def load():
    d = json.loads((ORAL / 'oral-data.json').read_text(encoding='utf-8'))
    order = next(s for s in d['subjects'] if s['id'] == 'phys')['order']
    full = {}
    for i, l in enumerate((ORAL / 'audio-phys.txt').read_text(encoding='utf-8').splitlines(), 1):
        if l and l[0] != '#':
            k, v = l.split(' || ')
            if k in full:
                raise SystemExit(f'audio-phys.txt:{i} 重复：{k}')
            full[k] = v
    used, topics = set(), []
    for tid in order:
        t, lines, n = d['topics'][tid], [], 0
        lines.append({'ru': [ru_say(t['gist'][0])], 'zh': zh_say(t['gist'][1]), 'extra': False})
        for s in t['secs']:
            for x in s['items']:
                ru = [ru_say(x['r'])]
                if 'f' in x:
                    n += 1
                    if f'{tid}.{n}' in full:
                        used.add(f'{tid}.{n}')
                        ru.append(full[f'{tid}.{n}'])
                lines.append({'ru': ru, 'zh': zh_say(x['z']), 'extra': s['k'] == 'в' or s['k'] == 'э' and 'f' in x and len(ru) == 1})
        lines += [{'ru': [ru_say(g['r'])], 'zh': zh_say(g['z']), 'extra': True} for g in t['figs']]
        topics.append({'id': tid, 'title': [ru_say(t['ru']), zh_say(t['zh'])], 'lines': lines,
                       'qa': [[ru_say(x['q'][0]), zh_say(x['q'][1]), ru_say(x['a'][0]), zh_say(x['a'][1])] for x in t['qa']]})
    for t in topics:
        for x in [r for l in t['lines'] for r in l['ru']] + [r for q in t['qa'] for r in (q[0], q[2])]:
            if re.search(r'(^|\W)[иу][.?!]?$', x, re.I):  # 服务端把句末单独的 «и.» «у.» 当成人名缩写，和下一句连读
                raise SystemExit(f"{t['id']} 这句以单独一个字母结尾，换个说法：{x}")
    if set(full) - used:
        raise SystemExit(f'audio-phys.txt 里有对不上公式的行：{sorted(set(full) - used)}')
    return topics


def stop(text):
    """每句都以句末标点结尾，服务端才会在这里断句。"""
    return text if text[-1] in '.?!。？！' else text + ('。' if re.search('[\u4e00-\u9fff]', text) else '.')


def known():
    """缓存里已有的句子：(声音, 语速, 句子) → (音频文件, 第几句, 这个文件各句的起止时间)。"""
    have = {}
    for f in CACHE.glob('*.json'):
        c = json.loads(f.read_text(encoding='utf-8'))
        for i, x in enumerate(c['texts']):
            have[c['voice'], c['rate'], x] = f.with_suffix('.mp3'), i, c['spans']
    return have


def missing(topics):
    """还没有的句子按声音和语速归并成几段长请求：在线服务经常拒连，所以不逐句请求。"""
    have, groups = known(), {}
    for t in topics:
        for voice, rate, text in script(t):
            k = voice, rate, stop(text)
            if k not in have:
                have[k] = None
                groups.setdefault((voice, rate), []).append(k[2])
    for (voice, rate), texts in groups.items():
        cur, size = [], 0
        for x in texts:
            n = len(x.encode()) + 1
            if cur and size + n > PACK:
                yield voice, rate, tuple(cur)
                cur, size = [], 0
            cur.append(x)
            size += n
        yield voice, rate, tuple(cur)


class Glued(ValueError):
    """服务端把行尾的「раз.」「а.」当成缩写，和下一行连成一句；args[1] 是这一行的序号。"""


async def synth(jobs, limit=4):
    import edge_tts
    todo = list(jobs)
    print(f'还有 {sum(len(j[2]) for j in todo)} 句（{len(todo)} 段）要合成', flush=True)
    sem, done, lost, fails = asyncio.Semaphore(limit), 0, [], {}

    async def fetch(j):
        voice, rate, texts = j
        audio, marks = [], []
        async for c in edge_tts.Communicate(' '.join(texts), voice, rate=rate, boundary='SentenceBoundary').stream():
            if c['type'] == 'audio':
                audio.append(c['data'])
            else:
                marks.append([c['offset'] / 1e7, c['duration'] / 1e7, c['text']])
        return b''.join(audio), marks

    async def one(j):
        nonlocal done
        wrong = 0
        parts = None
        for k in range(TRIES):
            async with sem:
                try:
                    audio, marks = await asyncio.wait_for(fetch(j), 300)
                    spans = align(j[2], marks)
                    name = CACHE / hashlib.sha1(repr(j).encode()).hexdigest()
                    name.with_suffix('.mp3').write_bytes(audio)
                    tmp = name.with_suffix('.tmp')  # json 最后落盘：有它就说明音频是完整的
                    tmp.write_text(json.dumps({'voice': j[0], 'rate': j[1], 'texts': j[2], 'spans': spans}, ensure_ascii=False), encoding='utf-8')
                    tmp.replace(name.with_suffix('.json'))
                    done += 1
                    print(f'  {done}/{len(todo)} {j[0][:14]} 第 {k + 1} 次，累计失败 {fails}', flush=True)
                    return
                except Glued as e:  # 在这一行后面断开，分两次请求
                    i = e.args[1] + 1
                    print(f'  {e.args[0]} → 分开请求', flush=True)
                    parts = [(j[0], j[1], x) for x in (j[2][:i], j[2][i:])]
                    todo.append(j)
                    break
                except Exception as e:
                    parts, err = None, e
                    fails[type(e).__name__] = fails.get(type(e).__name__, 0) + 1
                    if isinstance(e, ValueError):
                        print(f'  断句对不上：{e}', flush=True)
                        wrong += 1
                        if wrong == 3:  # 不是网络问题，再试也一样
                            break
            await asyncio.sleep(min(20, 2 + 2 * k))
        if parts:
            await asyncio.gather(*map(one, parts))
        else:
            lost.append((j, err))
    await asyncio.gather(*map(one, tuple(todo)))
    if lost:
        raise SystemExit(f'{len(lost)} 段没有合成（已完成的都在缓存里，重跑即可续上）：{lost[0][1]}')


def align(texts, marks):
    """服务端按句给出时间；按字数把句子归到台词行。返回每行的 [开始, 结束]。"""
    norm = lambda x: re.sub(r'[\W_]', '', x)
    ends, n = [], 0
    for x in texts:
        n += len(norm(x))
        ends.append(n)
    if norm(''.join(m[2] for m in marks)) != norm(''.join(texts)):
        raise ValueError('句界文字与台词对不上')
    spans, pos, i = [None] * len(texts), 0, 0
    for off, dur, x in marks:
        while pos >= ends[i]:
            i += 1
        pos += len(norm(x))
        if pos > ends[i]:
            raise Glued(f'一句跨了两行：{x[:50]}', i)
        spans[i] = [spans[i][0] if spans[i] else off, off + dur]
    return spans


CLIPS = {}


def cut(t, have):
    """取出这一题要用的句子：长音频解码成 24 kHz 单声道，按句界切开，去掉首尾静音，响度拉齐。"""
    need = {}
    for voice, rate, text in script(t):
        f, i, spans = have[voice, rate, stop(text)]
        need.setdefault(f, (spans, {}))[1][i] = voice, rate, stop(text)
    fade = np.linspace(0, 1, 240, dtype=np.float32)
    for f, (spans, picks) in need.items():
        with av.open(str(f)) as c:
            rs = av.AudioResampler(format='flt', layout='mono', rate=RATE)
            a = np.concatenate([x.to_ndarray().ravel() for fr in c.decode(audio=0) for x in rs.resample(fr)])
        gain = 0.13 / np.sqrt(np.mean(a[np.abs(a) > 0.02] ** 2))
        for k, name in picks.items():
            s, e = spans[k]
            lo = (spans[k - 1][1] + s) / 2 if k else 0
            hi = (e + spans[k + 1][0]) / 2 if k + 1 < len(spans) else len(a) / RATE
            q = a[int(max(lo, s - .15) * RATE):int(min(hi, e + .35) * RATE)] * gain
            loud = np.flatnonzero(np.abs(q) > 0.012)
            q = np.clip(q[max(0, loud[0] - 480):loud[-1] + 1900], -.97, .97).astype(np.float32)
            q[:240] *= fade
            q[-240:] *= fade[::-1]
            CLIPS[name] = q


def pcm(voice, rate, text):
    return CLIPS[voice, rate, stop(text)]


def digest(t):
    return hashlib.sha1(repr(list(script(t))).encode()).hexdigest()[:8]


class Track:
    def __init__(self):
        self.parts, self.n, self.marks = [], 0, []

    def gap(self, sec):
        k = int(sec * RATE)
        self.parts.append(np.zeros(k, np.float32))
        self.n += k

    def say(self, voice, rate, text):
        a = pcm(voice, rate, text)
        self.parts.append(a)
        self.n += len(a)
        return len(a) / RATE

    def now(self):
        return round(self.n / RATE, 2)

    def save(self, path, title):
        a = np.concatenate(self.parts)
        with av.open(str(path), 'w', format='ipod', options={'movflags': '+faststart'}) as c:
            c.metadata.update(title=title, album='物理口试有声课', artist='Козловский · 44 题')
            st = c.add_stream('aac', rate=RATE, layout='mono')
            st.bit_rate = 32000
            for i in range(0, len(a), 1024):
                f = av.AudioFrame.from_ndarray(a[None, i:i + 1024], format='fltp', layout='mono')
                f.sample_rate, f.pts = RATE, i
                c.mux(st.encode(f))
            c.mux(st.encode(None))


def script(t):
    """这一题要合成的全部句子。"""
    yield TEACHER, NORMAL, t['title'][0]
    yield CHINESE, ZH_RATE, t['title'][1]
    yield STUDENT, NORMAL, OPENING
    for x in t['lines']:
        yield CHINESE, ZH_RATE, x['zh']
        for r in x['ru']:
            if not x['extra']:
                yield STUDENT, SLOW, r
            yield STUDENT, NORMAL, r
    yield STUDENT, NORMAL, CLOSING
    for q, qz, a, az in t['qa']:
        yield TEACHER, NORMAL, q
        yield STUDENT, NORMAL, a
        yield CHINESE, ZH_RATE, qz
        yield CHINESE, ZH_RATE, az


OPENING, CLOSING = 'Здравствуйте. Разрешите начать ответ.', 'Ответ закончен. Спасибо.'


def answer(tr, t):
    """完整作答：正常语速，像在考场上一口气讲完。marks 里 0 是一句话答案，1、2… 是要点，与页面上的顺序一致。"""
    tr.say(STUDENT, NORMAL, OPENING)
    tr.gap(.6)
    for i, x in enumerate(t['lines']):
        if x['extra']:
            continue
        a = tr.now()
        for r in x['ru']:
            tr.say(STUDENT, NORMAL, r)
            tr.gap(.45)
        tr.marks.append([a, tr.now(), i])
        tr.gap(.25)
    tr.say(STUDENT, NORMAL, CLOSING)


def build(t):
    tr = Track()
    tr.gap(.3)
    tr.say(TEACHER, NORMAL, t['title'][0])
    tr.gap(.5)
    tr.say(CHINESE, ZH_RATE, t['title'][1])
    tr.gap(1)
    p1 = tr.now()
    for i, x in enumerate(t['lines']):
        a = tr.now()
        if x['extra']:
            tr.say(STUDENT, NORMAL, x['ru'][0])
            tr.gap(.45)
            tr.say(CHINESE, ZH_RATE, x['zh'])
            tr.marks.append([a, tr.now(), i])
            tr.gap(.8)
            continue
        tr.say(STUDENT, SLOW, x['ru'][0])
        tr.gap(.45)
        tr.say(CHINESE, ZH_RATE, x['zh'])
        tr.gap(.45)
        if len(x['ru']) > 1:  # 公式：先说它是什么，再慢慢念一遍完整写法
            tr.say(STUDENT, SLOW, x['ru'][1])
            tr.gap(.7)
        d = sum(tr.say(STUDENT, NORMAL, r) + (tr.gap(.35) or .35) for r in x['ru'])
        tr.marks.append([a, tr.now(), i])
        tr.gap(.5 + d * .45)  # 想跟读就在这里跟，不想跟就当停顿
    p2 = tr.now()
    tr.gap(.6)
    answer(tr, t)
    tr.gap(1.4)
    p3 = tr.now()
    for k, (q, qz, a, az) in enumerate(t['qa']):
        s = tr.now()
        tr.say(TEACHER, NORMAL, q)
        tr.gap(.5)
        tr.say(CHINESE, ZH_RATE, qz)
        tr.gap(2)
        tr.say(STUDENT, NORMAL, a)
        tr.gap(.5)
        tr.say(CHINESE, ZH_RATE, az)
        tr.marks.append([s, tr.now(), 'q' + str(k)])
        tr.gap(1.2)
    tr.save(OUT / f"{t['id']}.m4a", t['title'][1])
    sh = Track()
    sh.gap(.3)
    sh.say(TEACHER, NORMAL, t['title'][0])
    sh.gap(.9)
    answer(sh, t)
    sh.gap(1.5)
    sh.save(OUT / f"{t['id']}s.m4a", '作答 · ' + t['title'][1])
    size = lambda n: (OUT / n).stat().st_size
    return {'h': digest(t), 'full': {'d': tr.now(), 'parts': [p1, p2, p3], 'm': tr.marks, 'b': size(f"{t['id']}.m4a")},
            'short': {'d': sh.now(), 'm': sh.marks, 'b': size(f"{t['id']}s.m4a")}}


def make(t, have):
    CLIPS.clear()
    cut(t, have)
    return build(t)


def main():
    want = [a for a in sys.argv[1:] if a[0] != '-']
    topics = [t for t in load() if not want or t['id'] in want]
    if '--dump' in sys.argv:
        for t in topics:
            print(t['id'], *t['title'], sep=' | ')
            for x in t['lines']:
                print('   ', ' ‖ '.join(x['ru']), '|', x['zh'])
        return
    CACHE.mkdir(exist_ok=True)
    asyncio.run(synth(missing(topics)))
    if '--fetch' in sys.argv:
        return
    OUT.mkdir(exist_ok=True)
    idx_file = INDEX
    idx = json.loads(idx_file.read_text(encoding='utf-8')) if want and idx_file.exists() else {}
    have = known()
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        for t, got in zip(topics, pool.map(make, topics, [have] * len(topics))):
            idx[t['id']] = got
    idx_file.write_text(json.dumps(idx, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    full, short = (sum(v[k]['d'] for v in idx.values()) / 60 for k in ('full', 'short'))
    mb = sum(f.stat().st_size for f in OUT.glob('*.m4a')) / 1e6
    print(f'{len(idx)} 题：精听 {full:.0f} 分钟，完整作答 {short:.0f} 分钟，共 {mb:.1f} MB')


if __name__ == '__main__':
    main()
