"""把 index.html 里的着色器抽出来，和 wallpaper.c 一起编译成 恶魔之眼.exe 与 巨龙之眼.exe。

用法：python dragon-eye/build.py [demon|dragon]      （不写就两个都编译；需要 Visual Studio 的 C++ 工具；中间文件都放临时目录）
"""
import pathlib
import re
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
# 外观 -> 名字、着色器里 DEMON 的取值、图标
STYLES = {"demon": ("恶魔之眼", 1, "icon-demon.ico"), "dragon": ("巨龙之眼", 0, "icon.ico")}
VSWHERE = r"C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe"


def shaders_h(html: str, name: str, demon: int) -> str:
    html, n = re.subn(r"#define DEMON \d", f"#define DEMON {demon}", html, count=1)
    assert n == 1, "index.html 里找不到 #define DEMON"
    out = [f'#define APP_NAME L"{name}"']
    for part, body in re.findall(r'<script type="x-shader" id="(\w+)">(.*?)</script>', html, re.S):
        data = (body.strip() + "\n").encode("utf-8") + b"\0"
        out.append(f"static const char src_{part}[] = {{{','.join(str(b if b < 128 else b - 256) for b in data)}}};")
    return "\n".join(out) + "\n"


def build(style: str) -> bool:
    name, demon, icon = STYLES[style]
    exe = HERE / f"{name}.exe"
    vs = subprocess.run([VSWHERE, "-latest", "-products", "*", "-property", "installationPath"], capture_output=True, text=True).stdout.strip()
    vcvars = pathlib.Path(vs) / "VC/Auxiliary/Build/vcvars64.bat"
    with tempfile.TemporaryDirectory() as tmp:
        t = pathlib.Path(tmp)
        (t / "shaders.h").write_text(shaders_h((HERE / "index.html").read_text(encoding="utf-8"), name, demon), encoding="utf-8")
        (t / "wallpaper.c").write_bytes((HERE / "wallpaper.c").read_bytes())
        (t / "icon.ico").write_bytes((HERE / icon).read_bytes())
        (t / "app.manifest").write_bytes((HERE / "app.manifest").read_bytes())
        (t / "app.rc").write_text('1 ICON "icon.ico"\n1 24 "app.manifest"\n', encoding="ascii")
        (t / "b.bat").write_text(
            f'@call "{vcvars}" >nul\n@rc /nologo app.rc\n'
            "@cl /nologo /utf-8 /O2 /W3 /MT /D_CRT_SECURE_NO_WARNINGS wallpaper.c app.res /Fe:app.exe "
            "/link /SUBSYSTEM:WINDOWS opengl32.lib gdi32.lib user32.lib shell32.lib advapi32.lib dwmapi.lib /MANIFEST:NO\n", encoding="mbcs")
        r = subprocess.run(["cmd", "/c", str(t / "b.bat")], cwd=t, capture_output=True, text=True, errors="replace")
        print(r.stdout.strip(), r.stderr.strip())
        if not (t / "app.exe").exists():
            return False
        try:
            exe.write_bytes((t / "app.exe").read_bytes())
        except PermissionError:
            print(f"{exe.name} 正在运行，换不掉。先从托盘图标退出，再编译一次。")
            return False
    print("OK", exe, exe.stat().st_size // 1024, "KB")
    return True


def main() -> int:
    return 0 if all([build(s) for s in (sys.argv[1:] or STYLES)]) else 1


if __name__ == "__main__":
    sys.exit(main())
