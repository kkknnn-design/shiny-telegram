"""把 tools/lang/*.txt 编成 js/lang/<语言>.js。

zh.txt 是中文原句，一行一句，#数字 是段标；其他语言逐行对应。#spec 之后是装备参数的词表（# 代表数字）。
检查：每段行数一致、{占位符} 一致、源码里每一句中文都有译文。改了文案先改 zh.txt 和各语言，再运行：
    python everest-ski/tools/build_lang.py
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC, JS = HERE / 'lang', HERE.parent / 'js'
HAN = re.compile('[\u4e00-\u9fff]')
NUM = re.compile(r'\d+(?:[.,–×−-]\d+)*')
LANGS = ['en', 'ru', 'ja', 'ko', 'fr', 'de', 'es', 'ne']


def read(p):
    sec, cur = {}, None
    for line in p.read_text(encoding='utf8').rstrip('\n').split('\n'):
        if re.fullmatch(r'#(\d+|spec)', line):
            cur = sec.setdefault(line, [])
        else:
            cur.append(line)
    return sec


def main():
    zh = read(SRC / 'zh.txt')
    data = (JS / 'data.js').read_text(encoding='utf8')
    specs = sorted(set(re.findall(r"\['[^']*', '([^']*)', '[^']*'\]", data[data.index("id: 'ski'"):])))
    bad = 0
    (JS / 'lang').mkdir(exist_ok=True)
    for lang in LANGS:
        p = SRC / f'{lang}.txt'
        if not p.exists():
            print(lang, '还没有'); bad += 1; continue
        tr, out = read(p), {} if lang == 'ja' else {'、': ', '}   # 列举时的顿号
        for k, a in zh.items():
            b = tr.get(k, [])
            if len(a) != len(b):
                print(f'{lang} {k}: 应有 {len(a)} 行，实有 {len(b)} 行'); bad += 1; continue
            for x, y in zip(a, b):
                if set(re.findall(r'\{\w\}', x)) != set(re.findall(r'\{\w\}', y)):
                    print(lang, '占位符不一致：', x, '|', y); bad += 1
                if not y.strip():
                    print(lang, '空行：', x); bad += 1
                nx = [n for n in re.findall(r'\d+', x) if len(n) > 2]
                sq = re.sub(r'[\s,.\u00a0\u202f’]', '', y)
                if k != '#spec' and [n for n in nx if n not in sq]:
                    print(lang, '数字对不上：', x, '|', y); bad += 1
                if lang not in ('ja',) and HAN.search(y):
                    print(lang, '残留中文：', y); bad += 1
                if k != '#spec':
                    out[x] = y
        terms = dict(zip(zh['#spec'], tr.get('#spec', [])))
        for s in specs:
            r = []
            for q in s.split(' · '):
                n, t = NUM.findall(q), NUM.sub('#', q)
                v = terms.get(t, q) if HAN.search(t) else q
                for m in (n if v is not q else []):
                    v = v.replace('#', m, 1)
                if HAN.search(v) and lang != 'ja':
                    print(lang, '参数没译：', q); bad += 1
                r.append(v)
            out[s] = ' · '.join(r)
        (JS / 'lang' / f'{lang}.js').write_text(f"(function (g) {{ const S = g.SKI; (S.DICTS = S.DICTS || {{}}).{lang} = " + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + "; })(typeof window !== 'undefined' ? window : globalThis);\n", encoding='utf8', newline='\n')
        print(lang, len(out), '句')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
