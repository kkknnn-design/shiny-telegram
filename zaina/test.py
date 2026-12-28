"""回归检查：标题翻译、认图片里的字。python -X utf8 zaina/test.py [exe]（先跑过 build.py；认图要 Pillow，图是现画的）"""
import difflib, pathlib, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = pathlib.Path(__file__).parent
CASES = """
Расписание_экзаменов_зимней_сессии = 考试课表 · 冬季期末考试
Допуск к экзамену по физике = 物理考试准考
Консультация перед экзаменом 11.01.2027 = 考试前的答疑（2027年1月11日）
Договор 27.03.04 = 合同 27.03.04
Безопасность жизнедеятельности лекция 3 = 生命安全课 · 讲座 3
Допуски и посадки = 公差与配合
Требования к отчёту по лабораторной работе = 实验报告要求
Экзаменационные_вопросы_1_семестра_26_27_уч_г = 第1学期的考题（26–27学年）
Информация по тестированию = 测试信息
Практическое_занятие_Ценности_и_традиции = 实践课 · 价值观和传统
Шаблон данных о студентах = 学生数据模板
ПЗ_5 для студентов = 实践课 5（给学生）
Кабинет иностранного студента = 外国学生办公室
instruktsiya_diagnostika_2026 = 说明 · 诊断 2026
piston-2 = —
Copy of passport = —
"""
# 画成图再认：字体、字号、处理方式、文字，最少要对几成
PICS = [
    ("msyh.ttc", 30, "", .97, ["明天下午三点在主楼集合，带上护照", "矩阵的秩等于非零子式的最高阶数", "Meeting at 15:30, room 204"]),
    ("times.ttf", 34, "", .97, ["Расписание консультаций перед экзаменом", "Цепочка массы 0,80 кг лежит на шероховатом столе", "Лабораторная работа по физике, вариант 7"]),
    ("arial.ttf", 30, "dark", .95, ["Обучающийся обязан соблюдать правила", "проживания в общежитии университета", "Сдать отчёт до 15 декабря"]),
    ("times.ttf", 30, "blur tilt", .90, ["Изменения Договора оформляются", "Соглашениями к Договору", "в письменной форме и подписываются", "уполномоченными представителями Сторон"]),
    ("msyh.ttc", 28, "mixed", .95, ["Преподаватель сказал: завтра контрольная", "老师说：明天有小测，考前两章", "Повторите задачи по кинематике"]),
]
def draw(font, size, how, lines, to):
    f = ImageFont.truetype(font, size); im = Image.new("RGB", (1000, 60 + len(lines) * size * 2), "#1c1d1f" if "dark" in how else "white"); d = ImageDraw.Draw(im)
    for k, l in enumerate(lines): d.text((40, 30 + k * size * 2), l, font=f, fill="#e8e6e0" if "dark" in how else "#202020")
    if "tilt" in how: im = im.rotate(2.5, expand=True, fillcolor="white", resample=Image.BICUBIC)
    if "blur" in how: im = im.filter(ImageFilter.GaussianBlur(1.1))
    im.save(to)
# 真的手写：字迹库里的一页，要认出这些词里的大多数（现在的模型没学过这页；不加 --hold 重练后就学过了，那时这项只能防改坏，不代表认得有多准）
HAND = HERE.parent / "handwriting/assets/natural/z12.jpg"
WORDS = "захотел столовую решили посмотреть балет озеро поехали большой театр вчера фильм кино такси вокзал рецепт аптеку студенты экзамены практику город подарок рождения".split()
flat = lambda t: "".join(t.lower().replace("ё", "е").split())
def look(exe, d):
    ok = 0
    for k, (font, size, how, _, lines) in enumerate(PICS): draw(font, size, how, lines, d / f"{k}.png")
    (d / "pics.txt").write_text("\n".join([str(d / f"{k}.png") for k in range(len(PICS))] + [str(HAND)]), "utf8")
    subprocess.run([exe, "--dev", "ocr", "--data", str(d), "--in", str(d / "pics.txt"), "--out", str(d / "seen.txt")], check=True, timeout=60, stderr=subprocess.DEVNULL)
    pages = (d / "seen.txt").read_text("utf8").split("#### ")[1:]
    for (font, _, how, need, lines), pg in zip(PICS, pages):
        want, got = flat("".join(lines)), flat("".join(l.split("\t")[1] for l in pg.splitlines() if "\t" in l))
        r = difflib.SequenceMatcher(None, want, got, autojunk=False).ratio(); ok += r >= need
        print(f"{'✓' if r >= need else '✗'} 认图 {font} {how or '清楚'}：{r:.1%}" + ("" if r >= need else f"\n    {got}"))
    got = pages[-1].lower().replace("ё", "е"); hit = [w for w in WORDS if w in got]; good = len(hit) >= len(WORDS) * .7; ok += good
    print(f"{'✓' if good else '✗'} 认手写：{len(hit)} / {len(WORDS)} 个词" + ("" if good else f"，没认出 {set(WORDS) - set(hit)}")); return ok

cases = [tuple(x.strip() for x in l.split(" = ")) for l in CASES.strip().splitlines()]
exe = str(pathlib.Path(sys.argv[1]).resolve()) if len(sys.argv) > 1 else str(HERE / "在哪.exe")
with tempfile.TemporaryDirectory() as d:
    d = pathlib.Path(d); (d / "in.txt").write_text("\n".join(c[0] for c in cases), "utf8")
    subprocess.run([exe, "--dev", "tr", "--data", str(d), "--in", str(d / "in.txt"), "--out", str(d / "out.txt")], check=True, timeout=30)
    got = [l.split("  ⇒  ")[1] for l in (d / "out.txt").read_text("utf8").splitlines() if "  ⇒  " in l]
    seen = look(exe, d)
bad = [(n, w, g) for (n, w), g in zip(cases, got) if w != g]
for n, w, g in bad: print(f"✗ {n}\n    应为 {w}\n    得到 {g}")
print(f"标题 {len(cases) - len(bad)} / {len(cases)}，认图 {seen} / {len(PICS) + 1} 通过"); sys.exit(bool(bad) or len(got) != len(cases) or seen != len(PICS) + 1)
