// 索引：文件清单每次现扫，正文存在 %LOCALAPPDATA%\Zaina\text.log（只追加，最后一条算数）。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading;

namespace Zaina {

class Store {
    public readonly string Dir;
    readonly string log;
    readonly Dictionary<string, Doc> docs = new Dictionary<string, Doc>(StringComparer.OrdinalIgnoreCase);
    readonly object gate = new object(), pub = new object();
    Dictionary<string, string> texts;        // 折叠过的正文；窗口开着时才在内存里
    public List<Item> All = new List<Item>(), Heads = new List<Item>(), Fixed = new List<Item>();
    public volatile int Todo, Done;          // 正在读第几份
    public event Action Changed;
    public Dictionary<int, int> Df = new Dictionary<int, int>();   // 词条出现在多少份文件里
    public int DfTotal;
    readonly AutoResetEvent wake = new AutoResetEvent(false);
    public volatile bool Quit;

    public Store(string dir) { Dir = dir; Directory.CreateDirectory(dir); log = Path.Combine(dir, "text.log"); }

    public void Load() {
        Lang.Load();
        bool ok = true;
        if (File.Exists(log)) try {
            using (var r = new BinaryReader(new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 16), Encoding.UTF8))
                while (r.BaseStream.Position < r.BaseStream.Length) {
                    var d = Doc.Read(r, true);
                    if (d == null || d.TextAt + d.TextLen + 4 + d.BoxLen > r.BaseStream.Length) { ok = false; break; }
                    docs[d.Path] = d;
                }
        } catch (Exception) { ok = false; }
        if (!ok && docs.Count == 0) try { File.Delete(log); } catch { }
        else if (!ok) Compact();
    }

    public string[] Extra() { try { return File.ReadAllLines(Path.Combine(Dir, "folders.txt")).Where(x => x.Trim() != "").ToArray(); } catch { return new string[0]; } }

    // 扫一遍文件清单（约 0.3 秒），返回还没读过内容的
    public List<Item> Rescan() {
        var all = Files.Scan(Files.Roots(Extra()));
        lock (gate) {
            foreach (var i in all) { Doc d; if (docs.TryGetValue(i.Path, out d) && d.Size == i.Size && d.Ticks == i.Ticks) i.Doc = d; }
        }
        foreach (var i in all) i.Label();
        foreach (var i in Fixed) if (i.FName == null) i.Label();
        lock (pub) Publish(all);
        return all.Where(i => i.Doc == null && !i.Cloud && Kinds.Readable(i.Ext) && i.Size < 400L << 20).OrderByDescending(i => i.Time).ToList();
    }
    void Publish(List<Item> all) {
        var heads = Files.Merge(all);
        var df = new Dictionary<int, int>(); int n = 0;
        foreach (var h in heads) if (h.Doc != null && h.Doc.Words.Count > 0) { n++; foreach (var w in h.Doc.Words) { int c; df.TryGetValue(w.Key, out c); df[w.Key] = c + 1; } }
        All = all; Heads = heads; Df = df; DfTotal = n; Unseen = heads.Count(Picture);
        var ev = Changed; if (ev != null) ev();
    }

    // 后台线程：有活就干
    public void Run() {
        while (!Quit) {
            try { ReadAll(Rescan()); } catch (Exception e) { Note(e); }
            wake.WaitOne(TimeSpan.FromMinutes(20));
        }
    }
    public void Kick() { wake.Set(); }
    public void Note(Exception e) { try { File.AppendAllText(Path.Combine(Dir, "error.txt"), DateTime.Now + " " + e + "\n\n"); } catch { } }

    // 几个子进程一起读；新到的文件排在最前面
    public void ReadAll(List<Item> todo) {
        if (todo.Count == 0) return;
        Todo = todo.Count; Done = 0; int next = -1, last = Environment.TickCount;
        var ts = Enumerable.Range(0, Math.Min(Math.Max(2, Math.Min(6, Environment.ProcessorCount / 3)), todo.Count)).Select(_ => new Thread(() => { try { Reader(todo, ref next, ref last); } catch (Exception e) { Note(e); } }) { IsBackground = true }).ToList();
        foreach (var t in ts) t.Start(); foreach (var t in ts) t.Join();
        Todo = Done = 0; Relabel();
    }
    void Reader(List<Item> todo, ref int next, ref int last) {
        int k = Interlocked.Increment(ref next);
        while (k < todo.Count && !Quit) {
            using (var p = Process.Start(new ProcessStartInfo(Assembly.GetExecutingAssembly().Location, "--read " + Process.GetCurrentProcess().Id) { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, CreateNoWindow = true })) {
                try { p.PriorityClass = ProcessPriorityClass.BelowNormal; } catch { }
                var outp = new BinaryReader(p.StandardOutput.BaseStream, Encoding.UTF8);
                var inp = new StreamWriter(p.StandardInput.BaseStream, new UTF8Encoding(false)) { AutoFlush = true };
                try {
                    while (k < todo.Count && !Quit) {
                        inp.WriteLine(todo[k].Path);
                        var d = Doc.Read(outp, false);
                        if (d == null) throw new IOException();
                        Add(d, todo[k]); lock (gate) Done++;
                        k = Interlocked.Increment(ref next);
                        int now = Environment.TickCount, was = last;
                        if (now - was > 2000 && Interlocked.CompareExchange(ref last, now, was) == was) Relabel();
                    }
                } catch (Exception e) {
                    if (!(e is IOException)) Note(e);
                    // 子进程死在这个文件上：换一个再试一次（也可能只是正在关机），还不行就记下来跳过
                    bool again; lock (died) again = k < todo.Count && died.Add(todo[k].Path);
                    if (!again && k < todo.Count && !Quit) { Add(new Doc { Path = todo[k].Path, Size = todo[k].Size, Ticks = todo[k].Ticks, Status = 2 }, todo[k]); lock (gate) Done++; k = Interlocked.Increment(ref next); }
                    try { p.Kill(); } catch { }
                }
                try { inp.Close(); } catch { }
            }
        }
    }
    readonly HashSet<string> died = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    void Relabel() {
        lock (pub) {
            lock (gate) foreach (var i in All) { Doc d; if (docs.TryGetValue(i.Path, out d) && d.Size == i.Size && d.Ticks == i.Ticks) i.Doc = d; }
            foreach (var i in All) if (i.Doc != null) i.Label();
            Publish(All);
        }
    }

    // ———————————— 认图片里的字 ————————————
    public volatile int Unseen; readonly HashSet<string> taken = new HashSet<string>(); int shown;
    static bool Picture(Item i) {
        if (i.Cloud || i.Target != null) return false;
        if (i.Kind == "图片") return i.Doc == null && i.Ext != ".gif" && i.Size < 60 << 20;
        return i.Doc != null && i.Doc.Status == 1 && !i.Doc.Ocr && (i.Ext == ".pdf" || i.Ext == ".pptx" || i.Ext == ".docx") && i.Size < 400 << 20;
    }
    static string Key(Item i) { return i.Path + "|" + i.Ticks; }
    // 有多少页要认；不知道页数的按大小估
    static int Leaves(Item i) { return i.Kind == "图片" ? 1 : i.Doc.Pages > 0 ? i.Doc.Pages : (int)Math.Min(9999, i.Size >> 18); }
    Item Take(bool books) {   // 图片和薄的先来，新的在前；厚书放最后，只由一条线程慢慢认，另一条随时等着新图片
        lock (taken) {
            var i = Heads.Where(x => Picture(x) && (books || Leaves(x) <= 12) && !taken.Contains(Key(x))).OrderBy(x => Leaves(x) <= 12 ? 0 : Leaves(x)).ThenByDescending(x => x.Time).FirstOrDefault();
            if (i != null) taken.Add(Key(i)); return i;
        }
    }
    // 两条线程各跑一遍；once：没活了就回来（测试用）
    public void Look(bool once, bool books) {
        while (!Quit) {
            var i = Todo == 0 && Extract.Rest() == null ? Take(books) : null;
            if (i == null) { if (once && Extract.Rest() == null) return; Thread.Sleep(3000); continue; }
            using (var p = Process.Start(new ProcessStartInfo(Assembly.GetExecutingAssembly().Location, "--read " + Process.GetCurrentProcess().Id) { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, CreateNoWindow = true })) {
                try { p.PriorityClass = ProcessPriorityClass.Idle; } catch { }
                var outp = new BinaryReader(p.StandardOutput.BaseStream, Encoding.UTF8); var inp = new StreamWriter(p.StandardInput.BaseStream, new UTF8Encoding(false)) { AutoFlush = true };
                try {
                    for (; i != null && !Quit; i = Extract.Rest() == null ? Take(books) : null) {
                        inp.WriteLine("?" + i.Path); var d = Doc.Read(outp, false); if (d == null) throw new IOException();
                        if (d.Status == 2) { d.Status = 1; d.Pages = i.Doc != null ? i.Doc.Pages : 0; }
                        Add(d, i); int now = Environment.TickCount, was = shown; if (now - was > 4000 && Interlocked.CompareExchange(ref shown, now, was) == was) Relabel();
                    }
                } catch (Exception e) {
                    if (!(e is IOException)) Note(e);
                    if (!Quit && i != null) { bool again; lock (died) again = died.Add("?" + i.Path); if (again) lock (taken) taken.Remove(Key(i)); else Add(new Doc { Path = i.Path, Size = i.Size, Ticks = i.Ticks, Status = 1, Ocr = true }, i); }
                    try { p.Kill(); } catch { }
                }
                try { inp.Close(); } catch { }
            }
            Relabel();
        }
    }

    void Add(Doc d, Item it) {
        var text = d.Text;
        lock (gate) {
            using (var f = new FileStream(log, FileMode.Append, FileAccess.Write, FileShare.Read)) {
                var ms = new MemoryStream(); var w = new BinaryWriter(ms, Encoding.UTF8); d.Write(w); w.Flush();
                d.TextLen = Encoding.UTF8.GetByteCount(text); d.TextAt = f.Position + ms.Length - d.TextLen - 4 - d.BoxLen;
                f.Write(ms.GetBuffer(), 0, (int)ms.Length);
            }
            d.Text = ""; d.Boxes = new byte[0]; docs[d.Path] = d;
            if (texts != null) texts[d.Path] = Lang.FoldKeep(text);
        }
        it.Doc = d;
    }

    public byte[] Boxes(Doc d) {
        if (d == null || d.BoxLen == 0) return new byte[0];
        lock (gate) using (var f = new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) { f.Position = d.TextAt + d.TextLen + 4; return new BinaryReader(f).ReadBytes(d.BoxLen); }
    }
    public string Original(Doc d) {   // 从磁盘取原文（显示片段和预览用）
        if (d == null || d.TextLen == 0) return "";
        lock (gate) using (var f = new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            f.Position = d.TextAt; var b = new byte[d.TextLen]; int n = 0, k; while (n < b.Length && (k = f.Read(b, n, b.Length - n)) > 0) n += k;
            return Encoding.UTF8.GetString(b, 0, n);
        }
    }

    public void Warm() {   // 窗口打开时把正文读进内存
        lock (gate) {
            if (texts != null || !File.Exists(log)) return;
            var t = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            using (var f = new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 20)) {
                var b = new byte[1 << 20];
                foreach (var d in docs.Values.Where(x => x.TextLen > 0).OrderBy(x => x.TextAt)) {
                    if (b.Length < d.TextLen) b = new byte[d.TextLen];
                    f.Position = d.TextAt; int n = 0, k; while (n < d.TextLen && (k = f.Read(b, n, d.TextLen - n)) > 0) n += k;
                    t[d.Path] = Lang.FoldKeep(Encoding.UTF8.GetString(b, 0, n));
                }
            }
            texts = t;
        }
    }
    public void Cool() { lock (gate) texts = null; GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect(); }
    public string Text(Doc d) { lock (gate) { string s; return texts != null && d != null && texts.TryGetValue(d.Path, out s) ? s : null; } }

    // 旧记录太多就重写一遍；文件已经不在的不再保留
    public void Compact() {
        lock (gate) {
            try {
                long live = docs.Values.Sum(d => (long)d.TextLen);
                var keep = docs.Values.Where(d => File.Exists(d.Path)).ToList();
                if (File.Exists(log) && new FileInfo(log).Length < live * 1.6 + 5000000 && keep.Count > docs.Count * .8 && docs.Count > 0) return;
                var tmp = log + ".new"; var n = new Dictionary<string, Doc>(StringComparer.OrdinalIgnoreCase);
                using (var w = new BinaryWriter(new FileStream(tmp, FileMode.Create), Encoding.UTF8)) foreach (var d in keep) { d.Text = Original(d); d.Boxes = Boxes(d); d.Write(w); d.Text = ""; d.Boxes = new byte[0]; }
                File.Delete(log); File.Move(tmp, log);
                docs.Clear();
                using (var r = new BinaryReader(new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 16), Encoding.UTF8)) while (r.BaseStream.Position < r.BaseStream.Length) { var d = Doc.Read(r, true); if (d == null) break; docs[d.Path] = d; }
            } catch (Exception e) { Note(e); }
        }
    }

    // “讲的是”：这份文件里特别多、别的文件里不多的词
    static readonly HashSet<string> dull = new HashSet<string>("自己的 自己 什么 什么样 什么样的 完整 任意 如果 这样 这种 所以 然后 处处 一定 必要 部分 比较 相等 更高 较小 最高 四十 九十 第四 第三 第二 第一 两个 两个都 一起 全部 特殊 方便 有用 相反 为什么 那时 平时 找回 答案 文件 向右 向左 简单 可能 初步 名称 按钮 一组 一月 二月 三月 四月 五月 六月 七月 八月 九月 十月 十一月 十二月 结果 问题 方法 特点 优点 必须 必要的 其中 因此 例如 数量 情形 情况 时间 每一个 某个 上下 下标 目标 规定 示例 作业 桌子 女学生 听任 往哪里 因素 自然 处理 装置 变化 结论 课文 句子 一套 检查 意义 形式 作用 使用 工具 资料 材料 主要 基本 相同 不同 给定 已知 说明 描述 提供 内容 一般 通用 计算 元素 数 中心 关系 有关 从哪里 从哪儿".Split(' '));
    public List<string> Topics(Doc d, int take) {
        if (d == null || d.Words.Count == 0) return new List<string>();
        double total = Math.Max(4, DfTotal);
        return d.Words.Select(w => { int c; Df.TryGetValue(w.Key, out c); return new { w, s = Math.Sqrt(w.Value) * Math.Log((total + 1) / (c + .5)) }; })
            .Where(x => x.s > 0 && x.w.Key < Lang.Entries.Count).OrderByDescending(x => x.s).Select(x => Lang.Entries[x.w.Key].Zh).Where(z => z.Length >= 2 && z.Length <= 8 && !dull.Contains(z) && z[0] != '在' && z[0] != '当').Distinct().Take(take).ToList();
    }
}
}
