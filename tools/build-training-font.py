"""Subset the serif fonts of 三练 into training/fonts/ (needs: pip install fonttools brotli).

    npm i --prefix <tmp> @expo-google-fonts/noto-serif-sc @fontsource-variable/source-serif-4
    python tools/build-training-font.py <tmp>/node_modules

Latin and digits: Source Serif 4 (variable). Chinese: Noto Serif SC in two weights, each split in two files:
  a = the characters the app itself uses + the 3755 commonest (GB2312 level 1), precached for offline use
  b = GB2312 level 2, fetched only when a note or a review uses such a character
The @font-face rules are in training/index.html. Both fonts: SIL Open Font License 1.1. Run again after adding interface text; tests/training-font.test.mjs says when.
"""
import pathlib, shutil, sys
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
mods, out = pathlib.Path(sys.argv[1]), root / 'training' / 'fonts'
out.mkdir(exist_ok=True)

def gb(rows):
    return {bytes([r, c]).decode('gb2312', 'ignore') for r in rows for c in range(0xA1, 0xFF)} - {''}

ui = {c for c in (root / 'training' / 'index.html').read_text(encoding='utf-8') if ord(c) > 0x7F}
punct = set('　、。〈〉《》「」『』【】（）！，：；？～￥…—·“”‘’＋－＝％／')
a = gb(range(0xB0, 0xD8)) | ui | punct
b = gb(range(0xD8, 0xF8)) - a

shutil.copy(mods / '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2', out / 'source-serif.woff2')
for src, name in (('500Medium/NotoSerifSC_500Medium.ttf', 'text'), ('700Bold/NotoSerifSC_700Bold.ttf', 'bold')):
    for part, chars in (('a', a), ('b', b)):
        o = subset.Options(flavor='woff2', layout_features=['kern', 'locl'], hinting=False, notdef_outline=True)
        f = subset.load_font(str(mods / '@expo-google-fonts/noto-serif-sc' / src), o)
        s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f)
        have = {chr(c) for c in f.getBestCmap()} & chars
        subset.save_font(f, str(out / f'noto-serif-sc-{name}-{part}.woff2'), o)
        if part == 'a' and ui - have: print('not in the font (the system font shows them):', ''.join(sorted(ui - have)))
(out / 'chars.txt').write_text(''.join(sorted(a)), encoding='utf-8')
(out / 'LICENSE.txt').write_text('\n\n'.join(name + ' (subset)\n\n' + (mods / f).read_text(encoding='utf-8') for name, f in (
    ('Source Serif 4', '@fontsource-variable/source-serif-4/LICENSE'), ('Noto Serif SC', '@expo-google-fonts/noto-serif-sc/LICENSE_FONT'))), encoding='utf-8')
for p in sorted(out.iterdir()): print(p.name, p.stat().st_size // 1024, 'KB')
