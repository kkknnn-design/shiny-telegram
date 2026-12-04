"""生成 outputs/各学科教材_分册与源文件.zip：各册 PDF、离线 HTML、Markdown、插图和说明文件。

不放“各学科教材合集.pdf”：它由各册合并而成，约 50 MB，放进来会让压缩包超过 GitHub 单文件 100 MB 的上限，
导致整个仓库推不上去。合集单独提供；包内总目录里指向合集的链接改成线上地址。
combine_books.py 与 finalize_pdf_exports.py 都调用这里；也可单独运行：python work/pack_zip.py
"""
import json
import zipfile
from pathlib import Path
from urllib.parse import quote

OUT = Path(__file__).resolve().parents[1] / 'outputs'
COMBINED = '各学科教材合集.pdf'
ONLINE = 'https://kkknnn-design.github.io/shiny-telegram/textbooks/outputs/' + quote(COMBINED)
DOCS = ('教材总目录.md', '教材总目录.html', '来源覆盖与编写说明.md', '更新日志.md', '教材清单.json', '内容增补核对记录.md')


def pack():
    books = json.loads((OUT / '教材清单.json').read_text(encoding='utf-8'))['books']
    src, zpath = OUT / '教材', OUT / '各学科教材_分册与源文件.zip'
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for b in books:
            for n in (b['html'], b['source'], b['file']):
                z.write(src / n, '教材/' + n)
        for fig in sorted((src / 'figures').glob('*.png')):
            z.write(fig, '教材/figures/' + fig.name)
        for n in DOCS:
            text = (OUT / n).read_bytes().decode('utf-8')
            if n.startswith('教材总目录'):
                text = text.replace(f'({COMBINED})', f'({ONLINE})').replace(f'href="{COMBINED}"', f'href="{ONLINE}"')
            z.writestr(n, text)
    return zpath


if __name__ == '__main__':
    p = pack()
    print(p.name, f'{p.stat().st_size / 2**20:.1f} MiB')
