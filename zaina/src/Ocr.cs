// 认图片里的字，全在本机：Windows 自带的识别找出每一行、读中文和英文；俄语它不会，俄语行交给 ru.onnx（见 tools/make_ru_model.py）。
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using Windows.AI.MachineLearning;
using Windows.Data.Pdf;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

namespace Zaina {

class OcrLine { public string Text; public double X, Y, W, H; }   // 位置按整张图的比例，0..1

static class Ocr {
    static OcrEngine eye, abc; static LearningModelSession ru; static string chars;
    static bool ready;
    public static bool Raw; public static Action<string> Log;   // 调试：只走手写这条路，把两个模型读出来的都记下
    [ComImport, Guid("c71e953f-37b4-4564-8658-d8396866db0d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IThreads { void SetIntraOpNumThreadsOverride(uint n); }
    static LearningModelSessionOptions Few() {   // 默认会占满所有核，这里只用几个
        var o = new LearningModelSessionOptions(); uint n; if (!uint.TryParse(Environment.GetEnvironmentVariable("ZAINA_THREADS"), out n)) n = 4;
        o.CloseModelOnSessionCreation = true; try { ((IThreads)(object)o).SetIntraOpNumThreadsOverride(n); } catch (Exception) { if (Environment.GetEnvironmentVariable("ZAINA_DEBUG") != null) throw; }
        return o;
    }
    static void Init() {
        if (ready) return; ready = true;
        foreach (var t in new[] { "zh-Hans-CN", "zh-Hans", "zh-Hant" }) if (eye == null) try { eye = OcrEngine.TryCreateFromLanguage(new Language(t)); } catch { }
        if (eye == null) eye = OcrEngine.TryCreateFromUserProfileLanguages();
        try { abc = OcrEngine.TryCreateFromLanguage(new Language("en-US")); } catch { }
        var a = System.Reflection.Assembly.GetExecutingAssembly();
        using (var r = new StreamReader(a.GetManifestResourceStream("ru.chars.txt"), Encoding.UTF8)) chars = r.ReadToEnd();
        try { ru = Load("ru.onnx"); } catch (Exception) { if (Environment.GetEnvironmentVariable("ZAINA_DEBUG") != null) throw; }
    }
    public static LearningModelSession Load(string name) {
        var ms = new InMemoryRandomAccessStream(); using (var s = System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) using (var o = ms.AsStreamForWrite()) { s.CopyTo(o); o.Flush(); ms.Seek(0); return new LearningModelSession(LearningModel.LoadFromStream(RandomAccessStreamReference.CreateFromStream(ms)), new LearningModelDevice(LearningModelDeviceKind.Cpu), Few()); }
    }

    // 一个文件的每一页 / 每张图；tick 在每页之前叫一次（让出电脑、重置看门狗）
    public static List<List<OcrLine>> Pages(string path, string ext, Action tick) {
        Init(); var r = new List<List<OcrLine>>(); if (eye == null) return r;
        if (ext == ".pdf") {
            var ras = Mem(File.ReadAllBytes(path)); var pdf = PdfDocument.LoadFromStreamAsync(ras).AsTask().Result;
            for (uint i = 0; i < pdf.PageCount && i < 900; i++) {
                tick();
                try { using (var pg = pdf.GetPage(i)) {
                    double k = 2300 / Math.Max(pg.Size.Width, pg.Size.Height); var ms = new InMemoryRandomAccessStream();
                    pg.RenderToStreamAsync(ms, new PdfPageRenderOptions { DestinationWidth = (uint)(pg.Size.Width * k), DestinationHeight = (uint)(pg.Size.Height * k), BitmapEncoderId = BitmapEncoder.BmpEncoderId }).AsTask().Wait();
                    ms.Seek(0); r.Add(Picture(ms)); ms.Dispose();
                } } catch { r.Add(new List<OcrLine>()); }   // 坏掉一页不连累整本
            }
        } else if (ext == ".pptx" || ext == ".docx") {
            using (var z = new ZipArchive(new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))) {
                var docs = ext == ".docx" ? new[] { "word/document" } : z.Entries.Select(e => Regex.Match(e.FullName, @"^ppt/slides/slide(\d+)\.xml$")).Where(m => m.Success).OrderBy(m => int.Parse(m.Groups[1].Value)).Select(m => "ppt/slides/slide" + m.Groups[1].Value).ToArray();
                foreach (var d in docs) {
                    var page = new List<OcrLine>(); var rel = z.GetEntry(d.Insert(d.LastIndexOf('/') + 1, "_rels/") + ".xml.rels");
                    if (rel != null) using (var s = new StreamReader(rel.Open())) foreach (var m in Regex.Matches(s.ReadToEnd(), @"media/([^""]+\.(?:png|jpe?g|bmp|gif|webp))", RegexOptions.IgnoreCase).Cast<Match>().Select(m => m.Groups[1].Value).Distinct()) {
                        var e = z.GetEntry(d.Substring(0, d.IndexOf('/')) + "/media/" + m); if (e == null || e.Length < 3000) continue;
                        tick(); var b = new MemoryStream(); using (var es = e.Open()) es.CopyTo(b); try { page.AddRange(Picture(Mem(b.ToArray()))); } catch { }
                    }
                    r.Add(page);
                }
            }
        } else { tick(); r.Add(Picture(Mem(File.ReadAllBytes(path)))); }
        return r;
    }
    static InMemoryRandomAccessStream Mem(byte[] b) { var s = new InMemoryRandomAccessStream(); s.WriteAsync(b.AsBuffer()).AsTask().Wait(); s.Seek(0); return s; }

    class Seg { public string T; public double X0, Y0, X1, Y1; public int Han, Let; public double H { get { return Y1 - Y0; } } }

    // 识别引擎按见过的最大的图留着内存，越用越多；多了就放掉模型，下一页再装（约 0.1 秒）
    static void Trim() {
        using (var p = System.Diagnostics.Process.GetCurrentProcess()) if (p.PrivateMemorySize64 < 480L << 20) return;
        Hand.Drop(); if (ru != null) ru.Dispose(); ru = null; GC.Collect(); GC.WaitForPendingFinalizers(); try { ru = Load("ru.onnx"); } catch (Exception) { }
    }
    static List<OcrLine> Picture(IRandomAccessStream s) { try { return See(s); } finally { Trim(); } }
    static List<OcrLine> See(IRandomAccessStream s) {
        var res = new List<OcrLine>(); var dec = BitmapDecoder.CreateAsync(s).AsTask().Result;
        double w0 = dec.OrientedPixelWidth, h0 = dec.OrientedPixelHeight; if (w0 < 40 || h0 < 20) return res;
        // 小图放大一些再认，大图缩到够用
        double big = Math.Max(w0, h0), k = big > 2600 ? 2600 / big : big < 1300 ? Math.Min(2, 2000 / big) : 1;
        var tf = new BitmapTransform { ScaledWidth = (uint)Math.Round(dec.PixelWidth * k), ScaledHeight = (uint)Math.Round(dec.PixelHeight * k), InterpolationMode = BitmapInterpolationMode.Fant };
        var px = dec.GetPixelDataAsync(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied, tf, ExifOrientationMode.RespectExifOrientation, ColorManagementMode.DoNotColorManage).AsTask().Result.DetachPixelData();
        int W = (int)Math.Round(w0 * k), H = (int)Math.Round(h0 * k); if (W * H * 4 != px.Length) { W = (int)(dec.OrientedPixelWidth == dec.PixelWidth ? tf.ScaledWidth : tf.ScaledHeight); H = px.Length / 4 / W; }
        // 透明底当白底，转成灰度
        var g = new byte[W * H]; for (int i = 0, j = 0; i < g.Length; i++, j += 4) { int a = 255 - px[j + 3]; g[i] = (byte)((px[j] * 29 + px[j + 1] * 150 + px[j + 2] * 77 >> 8) + a); }
        double ang; var segs = Look(eye, g, W, H, out ang); double back = 0; byte[] use = g;
        if (Math.Abs(ang) > .6 && Math.Abs(ang) < 25 && segs.Count > 2) { use = Turn(g, W, H, ang); double x; var s2 = Look(eye, use, W, H, out x); if (s2.Sum(v => v.Let) >= segs.Sum(v => v.Let) * .8) { segs = s2; back = ang * Math.PI / 180; } else use = g; }
        List<Seg> en = null; int good = 0, junk = 0;
        if (Raw) return Hand.Read(g, W, H, res, Log);
        foreach (var l in Join(segs)) {
            var t = Read(l, use, W, H); if (Noise(t)) continue;
            int han = t.Count(Lang.IsZh), let = t.Count(char.IsLetter);
            if (Garbage(t, han)) { junk += let; continue; }
            if (han == 0 && abc != null && let >= 5 && t.Count(Lang.IsRu) == 0) {   // 英文行换英文引擎读，l 和 I、o 和 0 分得清
                double x; if (en == null) en = Join(Look(abc, use, W, H, out x));
                var e = en.FirstOrDefault(v => Math.Min(v.Y1, l.Y1) - Math.Max(v.Y0, l.Y0) > .6 * Math.Max(v.H, l.H) && Math.Min(v.X1, l.X1) - Math.Max(v.X0, l.X0) > .85 * Math.Max(v.X1 - v.X0, l.X1 - l.X0));
                if (e != null && e.T.Count(char.IsLetter) >= let * .8) t = e.T;
            }
            t = Latin(t); good += let;
            double cx = (l.X0 + l.X1) / 2 - W / 2.0, cy = (l.Y0 + l.Y1) / 2 - H / 2.0, rx = cx * Math.Cos(back) - cy * Math.Sin(back) + W / 2.0, ry = cx * Math.Sin(back) + cy * Math.Cos(back) + H / 2.0;
            res.Add(new OcrLine { Text = t, X = (rx - (l.X1 - l.X0) / 2) / W, Y = (ry - l.H / 2) / H, W = (l.X1 - l.X0) / W, H = l.H / H });
        }
        bool poor = junk * 2 > good; if (poor) res.Clear();   // 大半认不出，剩下的也不可信
        if (poor || junk * 8 > good || good < 200) try { res.AddRange(Hand.Read(g, W, H, res)); } catch (Exception) { if (Environment.GetEnvironmentVariable("ZAINA_DEBUG") != null) throw; }   // 手写的、花的
        return res;
    }
    static byte[] Turn(byte[] g, int W, int H, double deg) {   // 拍歪了的转正
        var r = new byte[g.Length]; double a = deg * Math.PI / 180, c = Math.Cos(a), s = Math.Sin(a);
        System.Threading.Tasks.Parallel.For(0, H, y => { for (int x = 0; x < W; x++) { double dx = x - W / 2.0, dy = y - H / 2.0, u = dx * c - dy * s + W / 2.0, v = dx * s + dy * c + H / 2.0; int i = (int)u, j = (int)v; if (u < 0 || v < 0 || i >= W - 1 || j >= H - 1) { r[y * W + x] = 255; continue; } double fx = u - i, fy = v - j; int p = j * W + i; r[y * W + x] = (byte)((g[p] * (1 - fx) + g[p + 1] * fx) * (1 - fy) + (g[p + W] * (1 - fx) + g[p + W + 1] * fx) * fy); } });
        return r;
    }
    static List<Seg> Look(OcrEngine eye, byte[] g, int W, int H, out double angle) {
        using (var b = new SoftwareBitmap(BitmapPixelFormat.Gray8, W, H, BitmapAlphaMode.Ignore)) {
            b.CopyFromBuffer(g.AsBuffer()); var r = eye.RecognizeAsync(b).AsTask().Result; angle = r.TextAngle ?? 0; var l = new List<Seg>();
            foreach (var x in r.Lines) {
                var q = new Seg { T = Tidy(x.Words.Select(w => w.Text)), X0 = 1e9, Y0 = 1e9 };
                foreach (var w in x.Words) { var o = w.BoundingRect; q.X0 = Math.Min(q.X0, o.X); q.Y0 = Math.Min(q.Y0, o.Y); q.X1 = Math.Max(q.X1, o.Right); q.Y1 = Math.Max(q.Y1, o.Bottom); }
                q.Han = q.T.Count(Lang.IsZh); q.Let = q.T.Count(char.IsLetter); l.Add(q);
            }
            return l;
        }
    }
    static string Tidy(IEnumerable<string> words) {   // 汉字之间不留空格
        var b = new StringBuilder();
        foreach (var w in words) { if (b.Length > 0 && !(Wide(b[b.Length - 1]) || Wide(w[0]))) b.Append(' '); b.Append(w); }
        // 数字、字母中间的全角标点换成半角：15：30 → 15:30
        return Regex.Replace(b.ToString(), @"(?<=[0-9A-Za-z])[：，．；／－](?=[0-9A-Za-z])", m => ":,.;/-"["：，．；／－".IndexOf(m.Value[0])].ToString() + (m.Value == "，" || m.Value == "；" ? " " : ""));
    }
    static bool Wide(char c) { return c >= 0x2E80 || c == '“' || c == '”' || c == '·' || c == '…'; }

    // 同一行被切成几段的接回去
    static List<Seg> Join(List<Seg> l) {
        var r = new List<Seg>();
        foreach (var s in l) {
            var o = r.LastOrDefault(x => Math.Min(x.Y1, s.Y1) - Math.Max(x.Y0, s.Y0) > .55 * Math.Min(x.H, s.H) && x.H < s.H * 1.9 && s.H < x.H * 1.9 && (s.X0 >= x.X1 - 4 ? s.X0 - x.X1 : x.X0 - s.X1) < 1.3 * Math.Max(x.H, s.H) && (s.X0 >= x.X1 - 4 || x.X0 >= s.X1 - 4));
            if (o == null) { r.Add(s); continue; }
            o.T = s.X0 >= o.X1 - 4 ? o.T + " " + s.T : s.T + " " + o.T; o.X0 = Math.Min(o.X0, s.X0); o.Y0 = Math.Min(o.Y0, s.Y0); o.X1 = Math.Max(o.X1, s.X1); o.Y1 = Math.Max(o.Y1, s.Y1); o.Han += s.Han; o.Let += s.Let;
        }
        return r;
    }
    static string Read(Seg l, byte[] g, int W, int H) {
        if (ru == null || l.Let < 2 || l.Han >= 4 && l.Han > l.Let * .75) return l.T;
        double sure; var t = Russian(g, W, H, l, out sure);
        int cyr = t.Count(Lang.IsRu), let = t.Count(char.IsLetter);
        if (cyr >= 2 && cyr * 2 >= let && sure >= (l.Han >= 3 ? .72 : .45)) return Lang.Mend(t);
        return l.T;
    }
    static void Cubic(double u, int n, int[] ix, double[] w) {
        int i = (int)Math.Floor(u); double t = u - i; const double a = -.75;
        for (int k = 0; k < 4; k++) { ix[k] = Math.Max(0, Math.Min(n - 1, i - 1 + k)); double d = Math.Abs(t - (k - 1)); w[k] = d <= 1 ? (a + 2) * d * d * d - (a + 3) * d * d + 1 : d < 2 ? a * d * d * d - 5 * a * d * d + 8 * a * d - 4 * a : 0; }
    }
    // 常用字：国标一级字，或繁体的常用字
    static readonly Encoding gb = Encoding.GetEncoding(936), b5 = Encoding.GetEncoding(950);
    public static double Common(string t) {
        int n = 0, a = 0, c = 0; foreach (var ch in t) if (Lang.IsZh(ch)) { n++; var x = gb.GetBytes(new[] { ch }); if (x.Length == 2 && x[0] >= 0xB0 && x[0] <= 0xD7 && x[1] >= 0xA1) a++; x = b5.GetBytes(new[] { ch }); if (x.Length == 2 && x[0] >= 0xA4 && x[0] <= 0xC6) c++; }
        return n == 0 ? 1 : Math.Max(a, c) / (double)n;
    }
    public static bool Garbage(string t, int han) {
        if (han >= 2 && Common(t) < .8 || t.Any(c => "犭纟彡丿亻讠扌氵钅刂宀灬冖艹冫阝疒礻衤饣罒".IndexOf(c) >= 0)) return true;
        int n; return han == 0 && t.Count(Lang.IsRu) > 6 && Lang.Known(t, out n) < .2 && Regex.Matches(t, @"[а-яё][А-ЯЁA-Z0-9%]").Count * 4 >= Math.Max(1, n);
    }
    static string Latin(string t) {
        t = Regex.Replace(t, @"(?<=[a-z])I(?=[a-z]|\b)", "l"); t = Regex.Replace(t, @"(?<=[a-z]{2})0\b|(?<=\b[A-Za-z])0(?=[a-z]{1,}\b)|(?<=[a-z])0(?=[a-z])", "o");
        t = Regex.Replace(t, @"\bl(?=[nm][a-z]{3,})", "I"); t = Regex.Replace(t, @"℃ ?(?=[a-z])", "c"); return Regex.Replace(t, @"(?<=\d)·(?=\d)", ".");
    }
    // 坐标格、花纹会被认成一串重复的字
    public static bool Noise(string t) { int n = t.Count(char.IsLetterOrDigit); return n < 2 || n * 5 < t.Count(c => c != ' ') * 2 || t.Length >= 5 && t.Where(c => c != ' ').Distinct().Count() <= 3; }
    static string Russian(byte[] g, int W, int H, Seg l, out double sure) {
        double pad = l.H * .14 + 1; int x0 = (int)Math.Max(0, l.X0 - pad), x1 = (int)Math.Min(W, l.X1 + pad), y0 = (int)Math.Max(0, l.Y0 - pad), y1 = (int)Math.Min(H, l.Y1 + pad), w = x1 - x0, h = y1 - y0; sure = 0;
        if (w < 8 || h < 6) return "";
        const int N = 64; int n = Math.Max(32, Math.Min(6000, (int)Math.Round(w * (double)N / h))); var f = new float[N * n];
        // 黑底白字反过来；太淡的拉开一点（正常的不动，拉了反而认得差）
        var hist = new int[256]; for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) hist[g[y * W + x]]++;
        int tot = w * h, lo = 0, hi = 255, c = 0; while (lo < 255 && (c += hist[lo]) < tot * .01) lo++; c = 0; while (hi > 0 && (c += hist[hi]) < tot * .01) hi--; if (hi - lo < 25) return "";
        long sum = 0; for (int i = 0; i < 256; i++) sum += (long)i * hist[i]; bool dark = sum / (double)tot < (lo + hi) / 2.0; if (hi - lo > 110) { lo = 0; hi = 255; }
        // 三次插值；缩小时先按格子取平均
        double sx = w / (double)n, sy = h / (double)N; int mx = Math.Max(1, (int)Math.Round(sx)), my = Math.Max(1, (int)Math.Round(sy));
        var rows = new float[h * n]; var ix = new int[4]; var wx = new double[4];
        for (int x = 0; x < n; x++) for (int m = 0; m < mx; m++) { Cubic((x + (m + .5) / mx) * sx - .5, w, ix, wx); for (int y = 0; y < h; y++) { int o = (y0 + y) * W + x0; rows[y * n + x] += (float)((g[o + ix[0]] * wx[0] + g[o + ix[1]] * wx[1] + g[o + ix[2]] * wx[2] + g[o + ix[3]] * wx[3]) / mx); } }
        for (int y = 0; y < N; y++) for (int m = 0; m < my; m++) { Cubic((y + (m + .5) / my) * sy - .5, h, ix, wx); for (int x = 0; x < n; x++) f[y * n + x] += (float)((rows[ix[0] * n + x] * wx[0] + rows[ix[1] * n + x] * wx[1] + rows[ix[2] * n + x] * wx[2] + rows[ix[3] * n + x] * wx[3]) / my); }
        for (int i = 0; i < f.Length; i++) { double v = Math.Max(0, Math.Min(1, (f[i] - lo) / (hi - lo))); f[i] = (float)((dark ? 1 - v : v) * 2 - 1); }
        var bind = new LearningModelBinding(ru); bind.Bind("x", TensorFloat.CreateFromArray(new long[] { 1, 1, N, n }, f));
        var got = ru.Evaluate(bind, "").Outputs; var ks = ((TensorInt64Bit)got["k"]).GetAsVectorView(); var ps = ((TensorFloat)got["p"]).GetAsVectorView();
        var s = new StringBuilder(); long last = 0; double all = 0; int cnt = 0, T = ks.Count;
        for (int i = 0; i < T; i++) { long k = ks[i]; if (k != 0 && k != last) { s.Append(chars[(int)k - 1]); all += ps[i]; cnt++; } last = k; }
        sure = cnt == 0 ? 0 : all / cnt; return Regex.Replace(s.ToString(), @"\s+", " ").Trim();
    }
}
}
