// 读文件正文。单独的子进程里跑（在哪.exe --read）：某个文件把解析器弄崩了，也不影响主程序。
// 标准输入一行一个路径；标准输出是二进制记录，见 Doc.Write。
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Xml;

namespace Zaina {

class Doc {
    public string Path; public long Size, Ticks;
    public byte Status;      // 0 读到了  1 没有文字（扫描件、纯图）  2 读不了
    public int Pages;
    public string Title = "", TitleZh = "";
    public List<KeyValuePair<int, int>> Words = new List<KeyValuePair<int, int>>();
    public string Text = ""; // 页与页之间用 \f 隔开
    public long TextAt = -1; // 正文在 text.log 里的位置
    public int TextLen;
    public bool Ocr;         // 字是从图里认出来的（或者认过、没有字）
    public byte[] Boxes = new byte[0]; public int BoxLen;   // 认出来的每一行在页面上的位置：x y w h 各两字节，按万分之几

    public const int Magic = 0x5a4e4138;   // 词典或格式变了就换一个号，旧索引作废重建
    public void Write(BinaryWriter w) {
        w.Write(Magic); w.Write(Path); w.Write(Size); w.Write(Ticks); w.Write(Status); w.Write(Pages); w.Write(Title); w.Write(TitleZh); w.Write(Ocr);
        w.Write((byte)Words.Count); foreach (var x in Words) { w.Write((short)x.Key); w.Write((short)Math.Min(30000, x.Value)); }
        var b = Encoding.UTF8.GetBytes(Text); w.Write(b.Length); w.Write(b); w.Write(Boxes.Length); w.Write(Boxes);
    }
    // skipText：只记住正文在文件里的位置，用到时再读
    public static Doc Read(BinaryReader r, bool skipText) {
        if (r.ReadInt32() != Magic) return null;
        var d = new Doc { Path = r.ReadString(), Size = r.ReadInt64(), Ticks = r.ReadInt64(), Status = r.ReadByte(), Pages = r.ReadInt32(), Title = r.ReadString(), TitleZh = r.ReadString(), Ocr = r.ReadBoolean() };
        int n = r.ReadByte(); for (int i = 0; i < n; i++) d.Words.Add(new KeyValuePair<int, int>(r.ReadInt16(), r.ReadInt16()));
        d.TextLen = r.ReadInt32();
        if (skipText) { d.TextAt = r.BaseStream.Position; r.BaseStream.Seek(d.TextLen, SeekOrigin.Current); d.BoxLen = r.ReadInt32(); r.BaseStream.Seek(d.BoxLen, SeekOrigin.Current); }
        else { d.Text = Encoding.UTF8.GetString(r.ReadBytes(d.TextLen)); d.BoxLen = r.ReadInt32(); d.Boxes = r.ReadBytes(d.BoxLen); }
        return d;
    }
}

static class Extract {
    const int MaxChars = 900000;

    [StructLayout(LayoutKind.Sequential)] struct Chunk { public int id, brk, flags, locale; public Guid g; public int kind; public IntPtr p; public int src, start, len; }
    [ComImport, Guid("89BCB740-6119-101A-BCB7-00DD010655AF"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFilter {
        [PreserveSig] int Init(int f, int c, IntPtr a, out int fl);
        [PreserveSig] int GetChunk(out Chunk s);
        [PreserveSig] int GetText(ref int n, [Out, MarshalAs(UnmanagedType.LPArray)] char[] b);
        [PreserveSig] int GetValue(out IntPtr v);
        [PreserveSig] int BindRegion(IntPtr a, ref Guid r, out IntPtr o);
    }
    [ComImport, Guid("b824b49d-22ac-4161-ac8a-9916e8fa3f7f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IInitStream { [PreserveSig] int Initialize(IStream s, int mode); }
    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern int SHCreateStreamOnFileEx(string f, int m, int a, bool c, IntPtr t, out IStream s);
    [DllImport("query.dll", CharSet = CharSet.Unicode)] static extern int LoadIFilter(string p, IntPtr o, [MarshalAs(UnmanagedType.IUnknown)] out object f);

    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
    [StructLayout(LayoutKind.Sequential)] struct Power { public byte AC, Flag, Percent, Saver; public int Life, Full; }
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out Power p);
    // 认图很费电脑：玩游戏、看全屏、没插电的时候停下
    public static string Rest() { int s; Power p; return SHQueryUserNotificationState(out s) == 0 && (s == 2 || s == 3 || s == 4) ? "全屏" : GetSystemPowerStatus(out p) && p.AC == 0 ? "电池" : null; }

    static long begun; static bool busy; static int limit = 25000;
    // 厚书每认完一页歇一会儿（歇的时间是认的一半），认上半小时电脑也不发烫
    static int lap, laps;
    static void Tick() {
        if (++laps > 13) Thread.Sleep(Math.Min(2500, Math.Max(0, Environment.TickCount - lap) / 2));
        Beat(); lap = Environment.TickCount;
    }
    static void Beat() { do { Interlocked.Exchange(ref begun, Environment.TickCount); if (Rest() == null) return; Thread.Sleep(3000); } while (true); }

    // 一行一个路径；前面带 ? 的是要认图
    public static void Serve(int parent) {
        var inp = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        var outp = new BinaryWriter(new BufferedStream(Console.OpenStandardOutput(), 1 << 16));
        Lang.Load();
        string path; System.Diagnostics.Process boss = null; try { boss = System.Diagnostics.Process.GetProcessById(parent); } catch { }
        // 一个文件（认图时是一页）卡太久就自杀，主程序会记下它并继续后面的；主程序没了也退出
        var dog = new Thread(() => { while (true) { Thread.Sleep(1000); if (boss != null && boss.HasExited || busy && Environment.TickCount - Interlocked.Read(ref begun) > limit) System.Diagnostics.Process.GetCurrentProcess().Kill(); } }) { IsBackground = true };
        dog.Start();
        while ((path = inp.ReadLine()) != null) {
            Interlocked.Exchange(ref begun, Environment.TickCount); busy = true;
            bool look = path[0] == '?'; limit = look ? 90000 : 25000; laps = 0;
            var d = One(look ? path.Substring(1) : path, look);
            busy = false;
            d.Write(outp); outp.Flush();
        }
    }

    public static Doc One(string path, bool look = false) {
        var d = new Doc { Path = path, Ocr = look };
        try {
            var fi = new FileInfo(path); d.Size = fi.Length; d.Ticks = fi.LastWriteTimeUtc.Ticks;
            var ext = fi.Extension.ToLowerInvariant();
            string title = null;
            List<string> pages;
            if (look) {
                var box = new MemoryStream(); var w = new BinaryWriter(box); Func<double, ushort> u = v => (ushort)Math.Max(0, Math.Min(10000, v * 10000)); pages = new List<string>();
                foreach (var pg in Zaina.Ocr.Pages(path, ext, Tick)) {
                    var b = new StringBuilder();
                    foreach (var l in pg) { var t = Clean(l.Text).Replace('\n', ' '); if (t == "") continue; if (b.Length > 0) b.Append('\n'); b.Append(t); w.Write(u(l.X)); w.Write(u(l.Y)); w.Write(u(l.W)); w.Write(u(l.H)); }
                    pages.Add(b.ToString());
                }
                d.Boxes = box.ToArray(); d.BoxLen = d.Boxes.Length;
            } else pages = Pages(path, ext, ref title);
            d.Pages = pages.Count;
            var sb = new StringBuilder();
            for (int k = 0; k < pages.Count; k++) {
                if (k > 0) sb.Append('\f');
                sb.Append(look ? pages[k] : Clean(pages[k]));
                if (sb.Length > MaxChars) { sb.Length = MaxChars; break; }
            }
            d.Text = sb.ToString();
            int letters = 0; foreach (var c in d.Text) if (char.IsLetter(c) && ++letters > 40) break;
            d.Status = letters <= (look ? 3 : 12) ? (byte)1 : (byte)0;
            bool code = Kinds.IsCode(ext);
            d.Title = title != null ? Clean(title) : code || ext == ".xlsx" || ext == ".csv" ? "" : GuessTitle(d.Text);
            if (look && d.Title != "") { int n, zh = d.Title.Count(Lang.IsZh); if (zh > 0 ? zh < 6 || Zaina.Ocr.Common(d.Title) < .95 || zh * 2 < d.Title.Length : Lang.Known(d.Title, out n) < .99 || n < 2 || d.Title.Count(char.IsLetter) < 12 || d.Title.Any(c => "0123456789{}[]|_=".IndexOf(c) >= 0)) d.Title = ""; }   // 认得不像话的不当标题
            if (d.Title != "") { int ru; d.TitleZh = Lang.HasZh(d.Title) || Lang.Known(d.Title, out ru) < .72 ? "" : Lang.Title(d.Title) ?? ""; if (muddle.IsMatch(d.TitleZh)) d.TitleZh = ""; }
            if (!code && Lang.HasRu(d.Text)) d.Words = Lang.Count(d.Text.Length > 200000 ? d.Text.Substring(0, 200000) : d.Text);
        } catch (Exception e) { d.Status = 2; if (Environment.GetEnvironmentVariable("ZAINA_DEBUG") != null) d.Title = e.ToString(); }
        return d;
    }

    // 正文第一行硬译出来不成话的，宁可用原文
    static readonly Regex muddle = new Regex(@"什么|如果|任意|这样|( · .*){4}|[а-яё]{2,}[^а-яё]+[а-яё]{3,}", RegexOptions.Compiled);
    static string Clean(string s) {
        s = Lang.Norm(s);
        var b = new StringBuilder(s.Length); bool sp = true; int nl = 0;
        foreach (var ch in s) {
            if (ch == '\n') { if (nl < 1 && b.Length > 0) { if (sp && b.Length > 0 && b[b.Length - 1] == ' ') b.Length--; b.Append('\n'); } nl++; sp = true; continue; }
            if (char.IsWhiteSpace(ch) || ch == '\0' || char.IsControl(ch)) { if (!sp) { b.Append(' '); sp = true; } continue; }
            if (ch == '\u00ad' || ch == '\ufffd') continue;
            b.Append(ch); sp = false; nl = 0;
        }
        return b.ToString().TrimEnd();
    }

    static List<string> Pages(string path, string ext, ref string title) {
        switch (ext) {
            case ".pdf": return FromFilter(path, true);
            case ".doc": case ".ppt": case ".xls": case ".rtf": return FromFilter(path, false);
            case ".docx": case ".dotx": return Docx(path);
            case ".pptx": return Pptx(path);
            case ".xlsx": return Xlsx(path);
            case ".html": case ".htm": return Html(path, ref title);
            default: return new List<string> { ReadText(path) };
        }
    }

    static List<string> FromFilter(string path, bool pdf) {
        object o; int fl;
        if (pdf) {
            o = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("6C337B26-3E38-4F98-813B-FBA18BAB64F5")));
            IStream st; Marshal.ThrowExceptionForHR(SHCreateStreamOnFileEx(path, 0x40, 0, false, IntPtr.Zero, out st));
            Marshal.ThrowExceptionForHR(((IInitStream)o).Initialize(st, 0));
        } else Marshal.ThrowExceptionForHR(LoadIFilter(path, IntPtr.Zero, out o));
        var f = (IFilter)o;
        Marshal.ThrowExceptionForHR(f.Init(pdf ? 0 : 0x3f, 0, IntPtr.Zero, out fl));
        var pages = new List<string>(); var buf = new char[8192]; Chunk c; int total = 0, bad = 0;
        while (total < MaxChars) {
            int hr = f.GetChunk(out c);
            if (hr != 0) { if (hr == unchecked((int)0x80041700) || ++bad > 50) break; continue; }
            if ((c.flags & 1) == 0) continue;
            var sb = new StringBuilder();
            while (true) { int n = buf.Length; int r = f.GetText(ref n, buf); if (r != 0 && r != 0x41709) break; sb.Append(buf, 0, Math.Min(n, buf.Length)); if (r == 0x41709) break; }
            total += sb.Length;
            var t = sb.ToString();
            if (pdf) t = Regex.Replace(t, @" {3,}", "\n");
            if (pdf) pages.Add(t); else if (pages.Count == 0) pages.Add(t); else pages[0] += "\n" + t;
        }
        Marshal.FinalReleaseComObject(o);
        return pages;
    }

    static ZipArchive Zip(string path) { return new ZipArchive(new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete), ZipArchiveMode.Read); }
    static string XmlText(Stream s, string para, string text) {
        var sb = new StringBuilder();
        using (var r = XmlReader.Create(s, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit })) {
            bool more = r.Read();
            while (more) {
                if (r.NodeType == XmlNodeType.Element) {
                    var n = r.LocalName;
                    if (n == text && !r.IsEmptyElement) { sb.Append(r.ReadElementContentAsString()); if (sb.Length > MaxChars) break; more = !r.EOF; continue; }
                    if (n == "tab") sb.Append(' ');
                    if (n == "br") sb.Append('\n');
                    if (n == "Fallback" || n == "instrText") { r.Skip(); more = !r.EOF; continue; }
                } else if (r.NodeType == XmlNodeType.EndElement) {
                    if (r.LocalName == para) sb.Append('\n'); else if (r.LocalName == "tc") sb.Append("  ");
                }
                more = r.Read();
            }
        }
        return sb.ToString();
    }
    static List<string> Docx(string path) {
        using (var z = Zip(path)) {
            var e = z.GetEntry("word/document.xml");
            using (var s = e.Open()) return new List<string> { XmlText(s, "p", "t") };
        }
    }
    static List<string> Pptx(string path) {
        using (var z = Zip(path)) {
            var l = new List<string>();
            foreach (var e in z.Entries.Where(x => Regex.IsMatch(x.FullName, @"^ppt/slides/slide\d+\.xml$")).OrderBy(x => int.Parse(Regex.Match(x.Name, @"\d+").Value)))
                using (var s = e.Open()) l.Add(XmlText(s, "p", "t"));
            return l;
        }
    }
    static List<string> Xlsx(string path) {
        using (var z = Zip(path)) {
            var sb = new StringBuilder();
            var wb = z.GetEntry("xl/workbook.xml");
            if (wb != null) using (var r = new StreamReader(wb.Open())) foreach (Match m in Regex.Matches(r.ReadToEnd(), "<sheet [^>]*?name=\"([^\"]*)\"")) sb.Append(System.Net.WebUtility.HtmlDecode(m.Groups[1].Value)).Append("  ");
            sb.Append('\n');
            var e = z.GetEntry("xl/sharedStrings.xml");
            if (e != null) using (var s = e.Open()) sb.Append(XmlText(s, "si", "t"));
            return new List<string> { sb.ToString() };
        }
    }
    static List<string> Html(string path, ref string title) {
        var fi = new FileInfo(path);
        if (fi.Length > 24000000) return new List<string> { "" };
        var s = ReadText(path, 24000000);   // 教材网页带公式排版，一本能到 10 MB
        var m = Regex.Match(s, @"<title[^>]*>(.*?)</title>", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        if (m.Success) title = System.Net.WebUtility.HtmlDecode(m.Groups[1].Value);
        s = Regex.Replace(s, @"<(script|style|svg|head|math)\b.*?</\1>", " ", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        s = Regex.Replace(s, @"</(p|div|h\d|li|tr|section)>|<br\s*/?>", "\n", RegexOptions.IgnoreCase);
        return new List<string> { System.Net.WebUtility.HtmlDecode(Regex.Replace(s, "<[^>]*>", "")) };
    }
    public static string ReadText(string path, int max = 3000000) {
        byte[] b;
        using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) { b = new byte[Math.Min(f.Length, max)]; int n = 0, k; while (n < b.Length && (k = f.Read(b, n, b.Length - n)) > 0) n += k; }
        if (b.Length > 2 && b[0] == 0xff && b[1] == 0xfe) return Encoding.Unicode.GetString(b, 2, b.Length - 2);
        if (b.Length > 2 && b[0] == 0xfe && b[1] == 0xff) return Encoding.BigEndianUnicode.GetString(b, 2, b.Length - 2);
        for (int i = 0; i < Math.Min(b.Length, 4000); i++) if (b[i] == 0) return "";   // 二进制
        try { return new UTF8Encoding(false, true).GetString(b, 0, SafeEnd(b)).TrimStart('\ufeff'); } catch (ArgumentException) { }
        // 不是 UTF-8：在 GBK 和 1251 之间挑一个更像人话的
        var g = Encoding.GetEncoding(936).GetString(b); var w = Encoding.GetEncoding(1251).GetString(b);
        int zh = g.Count(c => c >= 0x4e00 && c <= 0x9fa5), odd = g.Count(c => c == '\ufffd'), low = w.Count(c => c >= 'а' && c <= 'я');
        return low > zh * 2.2 && odd * 20 > zh || odd > zh / 5 + 2 ? w : g;
    }
    static int SafeEnd(byte[] b) { if (b.Length < 3000000) return b.Length; int n = b.Length; while (n > 0 && (b[n - 1] & 0xc0) == 0x80) n--; return Math.Max(0, n - 1); }

    static readonly Regex boiler = new Regex(@"министерство|федеральн|образовательн\w+ учрежден|санкт-петербургск|политехническ\w+ университет|университет|институт|высшая школа|кафедра|преподавател|выполнил|проверил|студент|электронная почта|@|https?:|^\W*\d*\W*$|sheet|^содержание$|^оглавление$|^удк|^ббк|isbn|доцент|профессор", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    static readonly Regex generic = new Regex(@"^(учебное пособие|учебник|презентация|лекция|конспект лекций|введение|методические указания|цель работы|задание|отчет|отчёт)\W*\d*$", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    // 从正文开头找一行像标题的
    public static string GuessTitle(string text) {
        var head = text.Substring(0, Math.Min(text.Length, 2500)).Split('\n', '\f');
        string best = ""; double top = 0; int k = 0;
        foreach (var l0 in head) {
            var l = Regex.Replace(l0, @"^[\s\d.,)_\-–•*#№]+", "").Trim(); if (l.Length < 4) continue;
            // 作者名（Иванов И.И.,）去掉
            l = Regex.Replace(l, @"^((?:[А-ЯЁ][А-ЯЁа-яё]+\s+[А-ЯЁ]\.\s*[А-ЯЁ]?\.?[,;]?\s*)+)", "").Trim();
            if (l.Length < 4) continue;
            if (++k > 14) break;
            if (l.Length > 110) l = Cut(l, 110);
            if (boiler.IsMatch(l)) continue;
            int ru; double known = Lang.Known(l, out ru);
            int zh = l.Count(Lang.IsZh), let = l.Count(char.IsLetter);
            if (let < 4) continue;
            double s = (zh >= 3 ? 1.0 : ru >= 2 ? 0.35 + known * .65 : ru == 1 ? 0.3 + known * .3 : l.Count(c => c == ' ') >= 1 ? .5 : .2) * Math.Exp(-k * .13) * (l.Length > 90 ? .85 : 1) * (ru == 2 && zh == 0 && l.Length < 26 || generic.IsMatch(l) ? .45 : 1) * ((double)let / l.Length > .6 ? 1 : .5);
            if (l.EndsWith(":") || l.EndsWith("?") || l.EndsWith("；")) s *= .7;
            if (s > top) { top = s; best = l; }
        }
        if (top <= .18) return "";
        if (best.Count(Lang.IsZh) > 4) {   // 中文论文首页常把标题、作者、摘要连成一行
            best = Regex.Replace(Regex.Replace(best, @"\s*(摘\s*要|【|〔|关键词|内容提要|作者|姓名).*$", ""), @"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff] )", "");
            if (best.Length > 40) { int i = best.IndexOf(' ', 10); best = best.Substring(0, i > 0 && i < 48 ? i : 40); }
        }
        return best.Trim();
    }
    static string Cut(string s, int n) { int i = s.LastIndexOfAny(new[] { ' ', '.', '，', '。' }, n); return s.Substring(0, i > n / 2 ? i : n); }
}
}
