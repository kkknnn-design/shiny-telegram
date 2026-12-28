using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace Zaina {
static class Program {
    [STAThread]
    static int Main(string[] a) {
        if (a.Contains("--read")) { int boss; int.TryParse(Arg(a, "--read"), out boss); Extract.Serve(boss); return 0; }
        string data = Arg(a, "--data") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Zaina");
        if (a.Contains("--dev")) { Dev(a, data); return 0; }
        return App.Start(a, data);
    }
    public static string Arg(string[] a, string k) { int i = Array.IndexOf(a, k); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }

    // 命令行调试：--dev index | titles | q <查询> | tr <文件>
    static void Dev(string[] a, string data) {
        var sw = new StringBuilder(); Action<string> P = s => sw.AppendLine(s);
        var w = System.Diagnostics.Stopwatch.StartNew(); var st = new Store(data); st.Load(); P("load " + w.ElapsedMilliseconds); w.Restart();
        var cmd = Arg(a, "--dev");
        if (cmd == "tr") foreach (var l in File.ReadAllLines(Arg(a, "--in"))) { P(l + "  ⇒  " + (Lang.Title(Item.BaseOf(l + ".x")) ?? "—")); }
        else if (cmd == "ocr" || cmd == "lines") { Lang.Load(); Ocr.Raw = cmd == "lines"; Ocr.Log = P; foreach (var f in File.ReadAllLines(Arg(a, "--in"))) { w.Restart(); var pg = Ocr.Pages(f, Path.GetExtension(f).ToLowerInvariant(), () => { }); P("#### " + Path.GetFileName(f) + "  " + w.ElapsedMilliseconds + " ms  " + System.Diagnostics.Process.GetCurrentProcess().PrivateMemorySize64 / 1048576 + "/" + GC.GetTotalMemory(false) / 1048576 + " MB  " + pg.Count + " 页"); foreach (var x in pg) { foreach (var l in x) P(string.Format("{0:0.000},{1:0.000},{2:0.000},{3:0.000}\t{4}", l.X, l.Y, l.W, l.H, l.Text)); P("----"); } } }
        else {
            st.Fixed = App.LoadFixed(); var todo = st.Rescan(); P("scan " + w.ElapsedMilliseconds + "  files " + st.All.Count + " heads " + st.Heads.Count + " todo " + todo.Count);
            if (cmd == "index") { w.Restart(); st.ReadAll(todo); P("read " + w.ElapsedMilliseconds + " log " + new FileInfo(Path.Combine(data, "text.log")).Length / 1024 + " KB"); foreach (var g in st.All.GroupBy(i => i.Org.Name + "/" + i.Kind).OrderByDescending(g => g.Count())) P("  " + g.Key + " " + g.Count()); foreach (var i in st.All.Where(i => i.Doc != null && i.Doc.Status == 2)) P("  读不了 " + i.Path); }
            if (cmd == "look") {   // 先读文件，再认图；--sec 最多认多少秒
                w.Restart(); st.ReadAll(todo); P("read " + w.ElapsedMilliseconds + " unseen " + st.Unseen); w.Restart(); int sec; if (!int.TryParse(Arg(a, "--sec"), out sec)) sec = 3600;
                var ts = Enumerable.Range(0, 2).Select(k => { var t = new System.Threading.Thread(() => st.Look(true, k == 0)); t.Start(); return t; }).ToArray(); int last = -1;
                while (ts.Any(t => t.IsAlive)) { System.Threading.Thread.Sleep(1000); if (st.Unseen != last) { last = st.Unseen; File.AppendAllText(Path.Combine(data, "look.txt"), w.ElapsedMilliseconds / 1000 + " s  left " + last + "\n"); } if (w.ElapsedMilliseconds > sec * 1000L) { st.Quit = true; break; } }
                P("look " + w.ElapsedMilliseconds + " left " + st.Unseen); File.WriteAllText(Arg(a, "--out") ?? "dev.txt", sw.ToString(), new UTF8Encoding(false)); Environment.Exit(0);
            }
            if (cmd == "titles") foreach (var i in st.Heads) P(i.Time.ToString("yyyy-MM-dd") + " [" + i.Org.Name + "/" + i.Kind + (i.Same != null ? " ×" + i.Same.Count : "") + "] " + i.Shown + "  ←  " + i.Name + (i.Doc != null && i.Doc.Status != 0 ? "  <状态" + i.Doc.Status + ">" : "") + "  {" + string.Join(" ", st.Topics(i.Doc, 6)) + "}");
            if (cmd == "q") {
                w.Restart(); st.Warm(); P("warm " + w.ElapsedMilliseconds + " mem " + GC.GetTotalMemory(false) / 1048576 + " MB");
                foreach (var s in File.ReadAllLines(Arg(a, "--in"))) {
                    w.Restart(); var q = Query.Parse(s, DateTime.Now); var used = new Dictionary<string, int>(); var n = q.Names(st, used, DateTime.Now); var t1 = w.Elapsed.TotalMilliseconds; w.Restart();
                    var b = q.Bodies(st, new HashSet<Item>(n.Select(x => x.Item)), used, DateTime.Now, () => false);
                    P("\n### " + s + "   词:" + string.Join("|", q.Terms.Select(t => t.S + (t.Zh != null ? "=" + t.Zh : "") + "(" + string.Join(",", t.Ru.Take(5)) + ")")) + " 来源:" + string.Join(",", q.Orgs) + " 类型:" + string.Join(",", q.Kinds) + " 时间:" + q.When + string.Format("  {0:0.0}ms + {1:0.0}ms  {2}+{3}", t1, w.Elapsed.TotalMilliseconds, n.Count, b.Count));
                    foreach (var h in n.Take(5)) P("   " + (int)h.Score + " [" + h.Item.Org.Name + "] " + h.Item.Shown + " ← " + h.Item.Name + "  标:" + string.Join("/", h.Mark.Distinct()));
                    foreach (var h in b.Take(3)) P("   文 " + (int)h.Score + " " + h.Item.Shown + " ← " + h.Item.Name + "  p" + h.Page + " " + h.Snip);
                }
            }
        }
        File.WriteAllText(Arg(a, "--out") ?? "dev.txt", sw.ToString(), new UTF8Encoding(false));
    }
}
}
