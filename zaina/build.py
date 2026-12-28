"""把 src/*.cs 编译成 zaina/在哪.exe（WPF，.NET Framework 4.8，Windows 11 自带，不用装别的东西）。
用法：python zaina/build.py            需要 Visual Studio 的 csc.exe（只在编译时用）
程序开着时 exe 换不掉：先在托盘里退出。"""
import glob, os, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ORAL = HERE.parent / 'tools/library/oral'
FW = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework64/v4.0.30319'
csc = sorted(glob.glob(r'C:\Program Files\Microsoft Visual Studio\*\*\MSBuild\Current\Bin\Roslyn\csc.exe'))
winmd = sorted(glob.glob(r'C:\Program Files (x86)\Windows Kits\10\UnionMetadata\10.*\Windows.winmd'))
if not csc or not winmd:
    sys.exit('找不到 csc.exe 或 Windows.winmd（要装 Visual Studio 和 Windows SDK）')
facades = Path(r'C:\Program Files (x86)\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8\Facades')
gac = Path(os.environ['WINDIR']) / 'Microsoft.NET/assembly/GAC_MSIL'

out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / '在哪.exe'
with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    oral = '\n'.join(p.read_text('utf8') for p in sorted(ORAL.glob('dict-*.txt')))
    res = {'words.txt': (HERE / 'data/words.txt').read_text('utf8'), 'pinyin.txt': (HERE / 'data/pinyin.txt').read_text('utf8'),
           'morph.txt': (ORAL / 'morph.txt').read_text('utf8'), 'oral.txt': oral}
    args = ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/langversion:latest', '/nowarn:1701,1702,8632', '/utf8output',
            f'/lib:{FW},{FW / "WPF"}', f'/out:{out}', f'/win32icon:{HERE / "icon.ico"}', f'/win32manifest:{HERE / "app.manifest"}']
    for name, text in res.items():
        (t / name).write_text(text, 'utf8'); args.append(f'/resource:{t / name},{name}')
    for name in ('icon.ico', 'data/ru.onnx', 'data/ru.chars.txt', 'data/lines.onnx', 'data/hand.onnx', 'data/zh.onnx', 'data/zh.chars.txt'): args.append(f'/resource:{HERE / name},{Path(name).name}')
    refs = 'System.dll System.Core.dll System.Xml.dll System.Xaml.dll System.IO.Compression.dll System.IO.Compression.FileSystem.dll WindowsBase.dll PresentationCore.dll PresentationFramework.dll System.Windows.Forms.dll System.Drawing.dll System.Runtime.WindowsRuntime.dll'.split()
    args += [f'/reference:{r}' for r in refs] + [f'/reference:{winmd[-1]}']
    for f in ('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime', 'System.Threading.Tasks', 'System.IO'):
        c = facades / f'{f}.dll'
        c = c if c.exists() else next(iter(gac.glob(f'{f}/*/{f}.dll')), None)
        if c: args.append(f'/reference:{c}')
    args += [str(p) for p in sorted((HERE / 'src').glob('*.cs'))]
    rsp = t / 'a.rsp'; rsp.write_text('\n'.join('"%s"' % a for a in args), 'utf8')
    r = subprocess.run([csc[-1], '/noconfig', f'@{rsp}'], capture_output=True)
    print(r.stdout.decode('utf8', 'replace'))
    if r.returncode: sys.exit(1)
print(out, out.stat().st_size // 1024, 'KB')
