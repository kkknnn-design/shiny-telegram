// 手写的字：系统自带的识别会被方格线骗，连行都找不到。这里换三个模型：
// lines 找出每一行（PP-OCRv5），hand 读俄语手写（照用户自己的字迹练的，见 tools/train_hand.py），zh 读中文和英文手写（PP-OCRv4）。
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Windows.AI.MachineLearning;

namespace Zaina {

class Net : IDisposable {   // 编在程序里的一个识别模型：图进去，每一步最可能的字和把握出来
    readonly LearningModelSession s; readonly string chars;
    public Net(string name, string dict) { s = Ocr.Load(name); if (dict != null) using (var r = new StreamReader(System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream(dict), Encoding.UTF8)) chars = r.ReadToEnd(); }
    public void Dispose() { s.Dispose(); }
    [ComImport, Guid("5B0D3235-4DBA-4D44-865E-8F1D0E4FD04D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IBytes { void GetBuffer(out IntPtr p, out uint n); }
    static T[] Copy<T>(ITensor t, Windows.Foundation.IMemoryBufferReference r, int size, Func<IntPtr, int, T[]> f) { IntPtr p; uint n; ((IBytes)r).GetBuffer(out p, out n); return f(p, (int)n / size); }
    IReadOnlyDictionary<string, object> Go(float[] x, params long[] dims) { var b = new LearningModelBinding(s); b.Bind("x", TensorFloat.CreateFromArray(dims, x)); return s.Evaluate(b, "").Outputs; }
    static float[] Floats(object o) { var t = (TensorFloat)o; using (var r = t.CreateReference()) return Copy(t, r, 4, (p, n) => { var a = new float[n]; Marshal.Copy(p, a, 0, n); return a; }); }
    static long[] Longs(object o) { var t = (TensorInt64Bit)o; using (var r = t.CreateReference()) return Copy(t, r, 8, (p, n) => { var a = new long[n]; Marshal.Copy(p, a, 0, n); return a; }); }
    public float[] Map(float[] x, params long[] dims) { return Floats(Go(x, dims)["y"]); }
    // 每个字：是什么、把握、别的可能（空 = 这里其实没有字）、在图上的哪一步；Gap 是两个字之间可能漏掉的
    public class Step { public char C; public double P; public int At; public bool Gap; public List<KeyValuePair<string, double>> Or = new List<KeyValuePair<string, double>>(); }
    public List<Step> Steps(float[] x, params long[] dims) {   // 模型给出每一步最可能的三个字
        var o = Go(x, dims); var ks = Longs(o["k"]); var ps = Floats(o["p"]); int w = ks.Length / (int)((TensorInt64Bit)o["k"]).Shape[0]; w = Math.Max(1, w); var r = new List<Step>(); long last = 0; Func<long, string> ch = k => k == 0 ? "" : chars[(int)k - 1].ToString();
        for (int i = 0; i * w < ks.Length; i++) {
            long k = ks[i * w]; Step s = null;
            if (k != 0 && k != last) r.Add(s = new Step { C = chars[(int)k - 1], P = ps[i * w], At = i });
            else if (k == 0 && w > 1 && ps[i * w + 1] > .04 && ks[i * w + 1] != last) { s = new Step { Gap = true, P = ps[i * w], At = i }; r.Add(s); }
            else if (k == last && k != 0) { s = r.Last(v => !v.Gap); if (ps[i * w] <= s.P) s = null; else { s.P = ps[i * w]; } }
            if (s != null) { s.Or.Clear(); for (int j = 1; j < w; j++) s.Or.Add(new KeyValuePair<string, double>(ch(ks[i * w + j]), ps[i * w + j])); if (s.Gap) s.Or.RemoveAll(v => v.Key == ""); }
            last = k;
        }
        return r;
    }
    public string Text(float[] x, out double sure, params long[] dims) {
        var o = Go(x, dims); var ks = Longs(o["k"]); var ps = Floats(o["p"]); var b = new StringBuilder(); long last = 0; double all = 0; int n = 0;
        for (int i = 0; i < ks.Length; i++) { long k = ks[i]; if (k != 0 && k != last && k <= chars.Length) { b.Append(chars[(int)k - 1]); all += ps[i]; n++; } last = k; }
        sure = n == 0 ? 0 : all / n; return Regex.Replace(b.ToString(), @"\s+", " ").Trim();
    }
}

static class Hand {
    static Net lines, hand, zh; static bool ready;
    public static void Drop() { if (!ready) return; ready = false; foreach (var n in new[] { lines, hand, zh }) if (n != null) n.Dispose(); lines = hand = zh = null; }
    static void Init() { if (ready) return; ready = true; lines = new Net("lines.onnx", null); hand = new Net("hand.onnx", "ru.chars.txt"); zh = new Net("zh.onnx", "zh.chars.txt"); }

    public struct Quad { public double X, Y, W, H, A; }   // 中心、长、高、倾斜（弧度）

    // 按一个斜框取图，缩放到 w×h；缩小时多取几点平均
    static float[] Take(byte[] g, int W, int H, Quad q, int w, int h) {
        var r = new float[w * h]; double sx = q.W / w, sy = q.H / h, c = Math.Cos(q.A), s = Math.Sin(q.A); int mx = Math.Max(1, (int)Math.Round(sx)), my = Math.Max(1, (int)Math.Round(sy));
        System.Threading.Tasks.Parallel.For(0, h, new System.Threading.Tasks.ParallelOptions { MaxDegreeOfParallelism = 4 }, y => {
            for (int x = 0; x < w; x++) {
                double v = 0;
                for (int a = 0; a < my; a++) for (int b = 0; b < mx; b++) {
                    double dx = (x + (b + .5) / mx) * sx - q.W / 2, dy = (y + (a + .5) / my) * sy - q.H / 2, u = q.X + dx * c - dy * s - .5, t = q.Y + dx * s + dy * c - .5;
                    u = Math.Max(0, Math.Min(W - 1.001, u)); t = Math.Max(0, Math.Min(H - 1.001, t)); int i = (int)u, j = (int)t, o = j * W + i; double p = u - i, k = t - j; int e = i + 1 < W ? 1 : 0, d = j + 1 < H ? W : 0;
                    v += (g[o] * (1 - p) + g[o + e] * p) * (1 - k) + (g[o + d] * (1 - p) + g[o + d + e] * p) * k;
                }
                r[y * w + x] = (float)(v / (mx * my));
            }
        });
        return r;
    }

    public static List<Quad> Find(byte[] g, int W, int H) {
        Init(); double k = 960.0 / Math.Max(W, H); int w = Math.Max(32, (int)Math.Round(W * k / 32) * 32), h = Math.Max(32, (int)Math.Round(H * k / 32) * 32), n = w * h;
        var a = Take(g, W, H, new Quad { X = W / 2.0, Y = H / 2.0, W = W, H = H }, w, h); var x = new float[3 * n]; double[] mean = { .485, .456, .406 }, dev = { .229, .224, .225 };
        for (int c = 0; c < 3; c++) for (int i = 0; i < n; i++) x[c * n + i] = (float)((a[i] / 255 - mean[c]) / dev[c]);
        var y = lines.Map(x, 1, 3, h, w); var seen = new bool[n]; var st = new Stack<int>(); var res = new List<Quad>();
        for (int s = 0; s < n; s++) {
            if (seen[s] || y[s] <= .3f) continue;
            var rows = new Dictionary<int, int[]>(); double sum = 0; int cnt = 0; st.Push(s); seen[s] = true;
            while (st.Count > 0) {
                int p = st.Pop(), px = p % w, py = p / w; sum += y[p]; cnt++; int[] e; if (!rows.TryGetValue(py, out e)) rows[py] = new[] { px, px }; else { if (px < e[0]) e[0] = px; if (px > e[1]) e[1] = px; }
                for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) { int qx = px + dx, qy = py + dy, q = qy * w + qx; if (qx >= 0 && qy >= 0 && qx < w && qy < h && !seen[q] && y[q] > .3f) { seen[q] = true; st.Push(q); } }
            }
            if (rows.Count < 4 || cnt < 16 || sum / cnt < .5) continue;
            var b = Tight(rows.SelectMany(r => new[] { new[] { r.Value[0], (double)r.Key }, new[] { r.Value[1], (double)r.Key } }).ToList());
            double d = b.W * b.H * 1.6 / (2 * (b.W + b.H) + 1e-6), fx = W / (double)w, fy = H / (double)h; if (b.W < 3 && b.H < 3) continue;
            res.Add(new Quad { X = b.X * fx, Y = b.Y * fy, W = (b.W + 2 * d) * fx, H = (b.H + 2 * d) * fy, A = b.A });
        }
        return res;
    }
    static Quad Tight(List<double[]> pts) {   // 面积最小的斜框
        pts = pts.OrderBy(p => p[0]).ThenBy(p => p[1]).ToList(); var hull = new List<double[]>(); Func<double[], double[], double[], double> cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        for (int pass = 0; pass < 2; pass++) { int from = hull.Count; foreach (var p in pass == 0 ? pts : Enumerable.Reverse(pts)) { while (hull.Count >= from + 2 && cross(hull[hull.Count - 2], hull[hull.Count - 1], p) <= 0) hull.RemoveAt(hull.Count - 1); hull.Add(p); } hull.RemoveAt(hull.Count - 1); }
        double best = 1e18; var r = new Quad();
        for (int i = 0; i < hull.Count; i++) {
            var a = hull[i]; var b = hull[(i + 1) % hull.Count]; double t = Math.Atan2(b[1] - a[1], b[0] - a[0]); while (t > Math.PI / 4) t -= Math.PI / 2; while (t < -Math.PI / 4) t += Math.PI / 2;
            double c = Math.Cos(t), s = Math.Sin(t), u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; foreach (var p in hull) { double u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; u0 = Math.Min(u0, u); u1 = Math.Max(u1, u); v0 = Math.Min(v0, v); v1 = Math.Max(v1, v); }
            double area = (u1 - u0 + 1) * (v1 - v0 + 1); if (area >= best) continue; best = area; double cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; r = new Quad { X = cu * c - cv * s + .5, Y = cu * s + cv * c + .5, W = u1 - u0 + 1, H = v1 - v0 + 1, A = t };
        }
        return r;
    }

    // 读一行俄语手写 / 一行中英文手写
    static string Ru(byte[] g, int W, int H, Quad q, out double sure) {
        int w = Math.Max(32, Math.Min(4000, (int)Math.Round(q.W * 64 / q.H))); var f = Take(g, W, H, q, w, 64); var o = (float[])f.Clone(); Array.Sort(o); double lo = o[o.Length / 100], hi = o[o.Length - 1 - o.Length / 100], avg = f.Average(); bool dark = avg < (lo + hi) / 2; sure = 0; if (hi - lo < 20) return "";
        if (dark) { var t = lo; lo = 255 - hi; hi = 255 - t; } bool pale = hi - lo <= 110;
        for (int i = 0; i < f.Length; i++) { double v = dark ? 255 - f[i] : f[i]; if (pale) v = Math.Max(0, Math.Min(255, (v - lo) / (hi - lo) * 255)); f[i] = (float)(v / 127.5 - 1); }
        var steps = hand.Steps(f, 1, 1, 64, w); var real = steps.Where(s => !s.Gap).ToList(); sure = real.Count == 0 ? 0 : real.Average(s => s.P); return Words(steps);
    }
    // 不成词的，在模型自己的第二、第三猜测里找能成词的改法；代价小的先试
    static string Words(List<Net.Step> st) {
        var b = new StringBuilder(); int i = 0;
        while (i < st.Count) {
            int j = i; while (j < st.Count && (st[j].Gap ? j > i : Lang.IsRu(st[j].C))) j++;
            while (j > i && st[j - 1].Gap) j--;
            if (j == i) { if (!st[i].Gap) b.Append(st[i].C); i++; continue; }
            b.Append(Word(st.GetRange(i, j - i))); i = j;
        }
        return Regex.Replace(b.ToString(), @"\s+", " ").Trim();
    }
    static string Word(List<Net.Step> s) {
        var now = new string(s.Where(x => !x.Gap).Select(x => x.C).ToArray()); if (now.Length < 3 || Lang.Whole(Lang.FoldKeep(now))) return now;
        var ed = new List<Tuple<int, string, double>>();   // 第几个字、换成什么、代价
        for (int k = 0; k < s.Count; k++) foreach (var o in s[k].Or) if (o.Value > .002 && (o.Key == "" || Lang.IsRu(o.Key[0])) && Lang.FoldKeep(o.Key) != Lang.FoldKeep(s[k].Gap ? "" : s[k].C.ToString())) ed.Add(Tuple.Create(k, o.Key, Math.Log(s[k].P / o.Value) + .3));
        ed = ed.OrderBy(e => e.Item3).Take(14).ToList(); string best = null; double cost = now.Length < 5 ? 2.2 : 5.5;
        Action<int, List<Tuple<int, string, double>>, double> go = null;
        go = (from, used, c) => {
            if (used.Count > 0) { var t = string.Concat(s.Select((x, k) => { var e = used.FirstOrDefault(u => u.Item1 == k); return e != null ? e.Item2 : x.Gap ? "" : x.C.ToString(); })); if (t.Length >= 3 && Lang.Whole(Lang.FoldKeep(t))) { cost = c; best = t; } }
            if (used.Count == 3) return;
            for (int k = from; k < ed.Count; k++) { if (c + ed[k].Item3 >= cost) break; if (used.Any(u => u.Item1 == ed[k].Item1)) continue; used.Add(ed[k]); go(k + 1, used, c + ed[k].Item3); used.RemoveAt(used.Count - 1); }
        };
        go(0, new List<Tuple<int, string, double>>(), 0); return best ?? now;
    }
    static string Zh(byte[] g, int W, int H, Quad q, out double sure) {
        int w = Math.Max(48, Math.Min(3200, (int)Math.Round(q.W * 48 / q.H))), n = w * 48; var f = Take(g, W, H, q, w, 48); var x = new float[3 * n]; for (int i = 0; i < n; i++) x[i] = x[n + i] = x[2 * n + i] = (float)(f[i] / 127.5 - 1);
        return zh.Text(x, out sure, 1, 3, 48, w);
    }

    // have：印刷体那一遍已经认出来的行，不重复读
    public static List<OcrLine> Read(byte[] g, int W, int H, List<OcrLine> have, Action<string> log = null) {
        var r = new List<OcrLine>();
        foreach (var q in Find(g, W, H).Take(200)) {
            double bw = Math.Abs(q.W * Math.Cos(q.A)) + Math.Abs(q.H * Math.Sin(q.A)), bh = Math.Abs(q.H * Math.Cos(q.A)) + Math.Abs(q.W * Math.Sin(q.A)), x0 = q.X - bw / 2, y0 = q.Y - bh / 2;
            double covered = have.Sum(l => Math.Max(0, Math.Min(x0 + bw, (l.X + l.W) * W) - Math.Max(x0, l.X * W)) * Math.Max(0, Math.Min(y0 + bh, (l.Y + l.H) * H) - Math.Max(y0, l.Y * H))); if (covered > .3 * bw * bh) continue;
            double a, b; var t = Ru(g, W, H, q, out a); var z = Zh(g, W, H, q, out b); if (log != null) log(string.Format("{0:0.00} {1}   |   {2:0.00} {3}", a, t, b, z));
            var got = Pick(t, a, z, b); if (log != null) log("      -> " + got); if (got == "") continue;
            r.Add(new OcrLine { Text = got, X = Math.Max(0, x0 / W), Y = Math.Max(0, y0 / H), W = bw / W, H = bh / H });
        }
        // 从上到下，同一排从左到右
        var o = new List<OcrLine>(); foreach (var l in r.OrderBy(l => l.Y + l.H / 2)) { int i = o.Count; while (i > 0 && l.X < o[i - 1].X && Math.Abs(o[i - 1].Y + o[i - 1].H / 2 - l.Y - l.H / 2) < .45 * Math.Min(l.H, o[i - 1].H)) i--; o.Insert(i, l); }
        return o;
    }
    // 同一行两个模型都读一遍，信谁：俄语看有多少是词典里的词，中文看是不是常用字
    static string Pick(string ru, double a, string zh, double b) {
        zh = zh.Replace("□", " ").Trim(); int let = 0, known = 0, run = Regex.Matches(ru, @"[а-яёА-ЯЁ]+").Cast<Match>().Select(m => m.Length).DefaultIfEmpty(0).Max(), han = zh.Count(Lang.IsZh), zl = zh.Count(char.IsLetter);
        foreach (Match m in Regex.Matches(ru, @"[а-яёА-ЯЁ]{3,}")) { let += m.Length; if (Lang.Whole(Lang.FoldKeep(m.Value))) known += m.Length; }
        double r = let == 0 ? 0 : (double)known / let; bool real = han >= 2 && Ocr.Common(zh) >= .8; string got;
        if (real && han * 3 >= zl * 2 && b >= .5 && r < .5) got = zh;
        else if (r >= .3 || a >= .93 && run >= 5 || real && a >= .75 && run >= 3) got = Lang.Mend(ru) + (real && b >= .55 ? " " + string.Concat(zh.Where(Lang.IsZh)) : "");   // 俄语旁边注的中文也留着
        else if (b >= .55 && (real || zl >= 3)) got = zh; else if (a >= .93 && run >= 3) got = ru; else return "";   // 英文手写也会被硬读成俄语字母，没有词典词就不信
        return Ocr.Noise(got) || Ocr.Garbage(got, got.Count(Lang.IsZh)) ? "" : got;
    }
}
}
