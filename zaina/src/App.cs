// 启动、托盘、快捷键、盯着新文件。
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;
using WF = System.Windows.Forms;

namespace Zaina {
static class App {
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
    static string Exe { get { return Assembly.GetExecutingAssembly().Location; } }

    static Store st; static Palette win; static WF.NotifyIcon tray; static Dispatcher ui; static Application app;
    static readonly Dictionary<string, string> set = new Dictionary<string, string>(); static readonly Dictionary<string, int> used = new Dictionary<string, int>();
    static readonly ConcurrentDictionary<string, long> coming = new ConcurrentDictionary<string, long>(StringComparer.OrdinalIgnoreCase);
    static readonly List<FileSystemWatcher> eyes = new List<FileSystemWatcher>();

    public static int Start(string[] a, string data) {
        bool shot = a.Contains("--shot");
        var id = "Zaina" + (uint)data.ToLowerInvariant().GetHashCode(); bool first = true; EventWaitHandle call = null; Mutex one = null;
        if (!shot) {
            one = new Mutex(true, id + ".one", out first); call = new EventWaitHandle(false, EventResetMode.AutoReset, id + ".show");
            if (!first) { AllowSetForegroundWindow(-1); call.Set(); return 0; }   // 已经在后台：让它出来
        }
        st = new Store(data); LoadSettings(); T.Pick(a.Contains("--dark") ? true : a.Contains("--light") ? false : (bool?)null);
        app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown }; ui = app.Dispatcher; SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(ui));
        app.DispatcherUnhandledException += (o, e) => { st.Note(e.Exception); e.Handled = !shot; };
        st.Fixed = LoadFixed();
        win = NewWindow();
        if (shot) { Shot.Run(app, st, win, used, a); return 0; }

        var worker = new Thread(() => { try { st.Load(); st.Compact(); st.Run(); } catch (Exception e) { st.Note(e); } }) { IsBackground = true, Name = "index" }; worker.Start();
        foreach (var books in new[] { true, false }) new Thread(() => { try { st.Look(false, books); } catch (Exception e) { st.Note(e); } }) { IsBackground = true, Name = "look" }.Start();
        st.Changed += Arrived;
        new Thread(() => { while (true) { call.WaitOne(); ui.BeginInvoke(new Action(Pop)); } }) { IsBackground = true }.Start();
        var hot = Hotkey(); win.HotName = hot; Tray(hot); Watch();
        SystemEvents.UserPreferenceChanged += (o, e) => { if (e.Category == UserPreferenceCategory.General) ui.BeginInvoke(new Action(() => { bool was = T.Dark; T.Pick(null); if (T.Dark != was) { bool v = win.IsVisible; win.Close(); win = NewWindow(); win.HotName = hot; if (v) win.Pop(); } })); };
        if (!a.Contains("--quiet")) { win.Sticky = true; win.Pop(); }
        app.Run();
        tray.Visible = false; tray.Dispose(); GC.KeepAlive(one);
        return 0;
    }
    static Palette NewWindow() { return new Palette(st, used) { AutoState = () => { string v; return set.TryGetValue("auto", out v) ? v == "1" : (bool?)null; }, SetAuto = SetAuto }; }
    static void Pop() { if (win.IsVisible && win.IsActive) win.Away(); else win.Pop(); }

    // ———————————— 设置 ————————————
    static void LoadSettings() {
        try { foreach (var l in File.ReadAllLines(Path.Combine(st.Dir, "settings.txt"))) { int i = l.IndexOf('='); if (i > 0) set[l.Substring(0, i)] = l.Substring(i + 1); } } catch { }
        try { foreach (var l in File.ReadAllLines(Path.Combine(st.Dir, "used.txt"))) { int i = l.IndexOf('\t'), n; if (i > 0 && int.TryParse(l.Substring(0, i), out n)) used[l.Substring(i + 1)] = n; } } catch { }
    }
    static void Save(string k, string v) { set[k] = v; try { File.WriteAllLines(Path.Combine(st.Dir, "settings.txt"), set.Select(x => x.Key + "=" + x.Value)); } catch (Exception e) { st.Note(e); } }
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static void SetAuto(bool on) {
        try { using (var k = Registry.CurrentUser.CreateSubKey(RunKey)) if (on) k.SetValue("Zaina", "\"" + Exe + "\" --quiet"); else k.DeleteValue("Zaina", false); } catch (Exception e) { st.Note(e); }
        Save("auto", on ? "1" : "0");
    }
    static bool Auto { get { try { using (var k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("Zaina") != null; } catch { return false; } } }
    static bool Tell { get { string v; return !set.TryGetValue("tell", out v) || v == "1"; } }

    // ———————————— 快捷键 ————————————
    static string Hotkey() {
        var src = new HwndSource(new HwndSourceParameters("ZainaKeys") { Width = 0, Height = 0, WindowStyle = 0, ParentWindow = new IntPtr(-3) });
        src.AddHook((IntPtr h, int m, IntPtr w, IntPtr l, ref bool ok) => { if (m == 0x312) { ok = true; int s; if (SHQueryUserNotificationState(out s) == 0 && s == 3) return IntPtr.Zero; Pop(); } return IntPtr.Zero; });
        // 被别的程序占了就换下一个
        var tries = new[] { Tuple.Create("Alt+空格", 1u, 0x20u), Tuple.Create("Alt+Q", 1u, 0x51u), Tuple.Create("Ctrl+Alt+F", 3u, 0x46u) };
        foreach (var t in tries) if (RegisterHotKey(src.Handle, 1, t.Item2 | 0x4000, t.Item3)) return t.Item1;
        return "点托盘图标";
    }

    // ———————————— 托盘 ————————————
    static void Tray(string hot) {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icon.ico")) tray = new WF.NotifyIcon { Icon = new System.Drawing.Icon(s, WF.SystemInformation.SmallIconSize), Text = "在哪（" + hot + "）", Visible = true };
        tray.MouseClick += (o, e) => { if (e.Button == WF.MouseButtons.Left) win.Pop(); };
        var m = new WF.ContextMenuStrip(); tray.ContextMenuStrip = m;
        var tell = new WF.ToolStripMenuItem("新文件到了告诉我") { CheckOnClick = true }; tell.Click += (o, e) => Save("tell", tell.Checked ? "1" : "0");
        var auto = new WF.ToolStripMenuItem("开机自动启动") { CheckOnClick = true }; auto.Click += (o, e) => SetAuto(auto.Checked);
        m.Opening += (o, e) => { tell.Checked = Tell; auto.Checked = Auto; };
        m.Items.Add("打开    " + hot, null, (o, e) => win.Pop()); m.Items.Add(new WF.ToolStripSeparator()); m.Items.Add(tell); m.Items.Add(auto);
        m.Items.Add("再加一个文件夹…", null, (o, e) => { using (var d = new WF.FolderBrowserDialog { Description = "选一个也要能搜到的文件夹" }) if (d.ShowDialog() == WF.DialogResult.OK) { File.AppendAllText(Path.Combine(st.Dir, "folders.txt"), d.SelectedPath + "\r\n"); Watch(); st.Kick(); } });
        m.Items.Add(new WF.ToolStripSeparator()); m.Items.Add("退出", null, (o, e) => { st.Quit = true; st.Kick(); app.Shutdown(); });
    }

    // ———————————— 新文件 ————————————
    static void Watch() {
        foreach (var e in eyes) e.Dispose(); eyes.Clear();
        // 聊天软件的文件夹：到了弹卡片。桌面、下载、图片（截图）：只悄悄收进来
        var rs = Files.Roots(st.Extra()); loud = rs.Where(r => r.Live).Select(r => r.Dir.TrimEnd('\\') + "\\").ToArray();
        foreach (var r in rs.Where(r => r.Live || r.Org == Origin.Desktop || r.Org == Origin.Download || r.Org == Origin.Pics)) try {
            var w = new FileSystemWatcher(r.Dir) { IncludeSubdirectories = r.Live || r.Org == Origin.Pics, InternalBufferSize = 32768, NotifyFilter = NotifyFilters.FileName | NotifyFilters.Size };
            FileSystemEventHandler h = (o, e) => Seen(e.FullPath, e.ChangeType == WatcherChangeTypes.Created); w.Created += h; w.Changed += h; w.Renamed += (o, e) => Seen(e.FullPath, true);
            w.EnableRaisingEvents = true; eyes.Add(w);
        } catch (Exception e) { st.Note(e); }
        if (beat == null) { beat = new System.Threading.Timer(_ => Settle(), null, 1000, 1000); }
    }
    static System.Threading.Timer beat; static readonly ConcurrentDictionary<string, bool> landed = new ConcurrentDictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
    static string[] loud = new string[0];
    static void Seen(string p, bool born) {
        var k = Kinds.Get(Path.GetExtension(p).ToLowerInvariant()); if (k == "其他" || Path.GetFileName(p).StartsWith("~$")) return;
        if (born || coming.ContainsKey(p)) coming[p] = -1;
    }
    static void Settle() {   // 大小两秒没变、能打开，才算下载完
        foreach (var kv in coming.ToArray()) try {
            long d; var f = new FileInfo(kv.Key); if (!f.Exists) { coming.TryRemove(kv.Key, out d); continue; }
            if (f.Length == 0 || f.Length != kv.Value) { coming[kv.Key] = f.Length; continue; }
            using (new FileStream(kv.Key, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) { }
            coming.TryRemove(kv.Key, out d); if (loud.Any(x => kv.Key.StartsWith(x, StringComparison.OrdinalIgnoreCase))) landed[kv.Key] = true; st.Kick();
        } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }
    static void Arrived() {
        if (landed.IsEmpty) return;
        var got = new List<Item>(); bool b;
        foreach (var i in st.All.Where(i => landed.ContainsKey(i.Path)).ToList()) {
            if (Kinds.Readable(i.Ext) && i.Doc == null && !i.Cloud) continue;   // 等内容读完再说
            landed.TryRemove(i.Path, out b);
            if (i.Kind == "图片" || i.Kind == "视频" || i.Kind == "音频") continue;
            // 自己发出去的文件微信也会存一份：别处早就有一样的，就不算“新到”
            if (st.All.Any(o => o != i && o.Size == i.Size && o.Time < i.Time.AddMinutes(-1) && string.Equals(o.Base, i.Base, StringComparison.OrdinalIgnoreCase))) continue;
            got.Add(i);
        }
        if (got.Count == 0 || !Tell) return;
        ui.BeginInvoke(new Action(() => {
            int s; if (win.IsVisible || SHQueryUserNotificationState(out s) == 0 && (s == 2 || s == 3 || s == 4)) return;
            var i = got.OrderByDescending(x => x.Time).First();
            new Toast(i, got.Count - 1, st.Topics(i.Doc, 5), x => { try { Launch(x, 1); } catch (Exception e) { st.Note(e); } }, x => { try { Clipboard.SetDataObject(ForClaude(x), true); } catch { } }, () => win.Pop()).Pop();
        }));
    }

    // ———————————— 打开 ————————————
    public static string ForClaude(Item i) { return "@\"" + i.Path + "\" "; }
    public static void Launch(Item i, int page) {
        var p = i.Target ?? i.Path;
        if (i.Org == Origin.Site && !p.Contains("://")) p = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Exe), p));
        if (i.Kind == "PDF" && page > 1 && EdgePdf()) { Process.Start("msedge.exe", "\"" + new Uri(p).AbsoluteUri + "#page=" + page + "\""); return; }
        Process.Start(new ProcessStartInfo(p) { UseShellExecute = true, WorkingDirectory = i.Target != null || i.Kind != "程序" ? "" : i.Dir });
    }
    static bool EdgePdf() { try { return ((Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.pdf\UserChoice", "ProgId", "") as string) ?? "").StartsWith("MSEdge"); } catch { return false; } }
    public static string LinkTarget(string lnk) {
        try { var t = Type.GetTypeFromProgID("WScript.Shell"); var sh = Activator.CreateInstance(t); var s = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { lnk }); var p = s.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, s, null) as string; return File.Exists(p) ? p : null; } catch { return null; }
    }

    // 网站（sites.txt）和开始菜单里的程序
    public static List<Item> LoadFixed() {
        var l = new List<Item>();
        try {
            foreach (var line in File.ReadAllLines(Path.Combine(Path.GetDirectoryName(Exe), "sites.txt"), Encoding.UTF8)) {
                var f = line.Split('|').Select(x => x.Trim()).ToArray(); if (f.Length < 3 || line.StartsWith("#")) continue;
                l.Add(new Item { Path = "site:" + f[2], Target = f[2], Name = f[0], Base = f[0], More = f[1], Ext = "", Dir = "", Kind = "网站", Org = Origin.Site, Time = DateTime.MinValue });
            }
        } catch { }
        try { l.AddRange(Files.Apps()); } catch { }
        foreach (var i in l) i.Label();
        return l;
    }
}

// 不打扰桌面地把界面画成图片，检查用：--shot 图.png [--q 查询] [--keys Down,Tab,^C,^+C]（^ 是 Ctrl，+ 是 Shift） [--gloss x,y] [--again] [--toast 文件名片段]
static class Shot {
    static void Pump(Func<bool> until, int ms) { var w = Stopwatch.StartNew(); while (w.ElapsedMilliseconds < ms && !until()) { var f = new DispatcherFrame(); Dispatcher.CurrentDispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() => f.Continue = false)); Dispatcher.PushFrame(f); Thread.Sleep(5); } }
    static void Png(FrameworkElement v, string path) { var b = new RenderTargetBitmap((int)(v.ActualWidth * 1.5), (int)(v.ActualHeight * 1.5), 144, 144, PixelFormats.Pbgra32); b.Render(v); var e = new PngBitmapEncoder(); e.Frames.Add(BitmapFrame.Create(b)); using (var f = File.Create(path)) e.Save(f); }
    public static void Run(Application app, Store st, Palette win, Dictionary<string, int> used, string[] a) {
        var outp = Program.Arg(a, "--shot"); st.Load(); st.Rescan(); win.ShowActivated = false; win.Sticky = true; win.Left = -6000; win.Top = -6000; win.WindowStartupLocation = WindowStartupLocation.Manual;
        var tq = Program.Arg(a, "--toast");
        if (tq != null) { var i = st.Heads.First(x => x.Name.Contains(tq)); var t = new Toast(i, 0, st.Topics(i.Doc, 5), x => { }, x => { }, () => { }); t.Show(); Pump(() => false, 400); t.Left = -6000; Png((FrameworkElement)t.Content, outp); return; }
        win.Show(); win.Left = -6000; st.Warm();
        int n = 0;
        foreach (var q in (Program.Arg(a, "--q") ?? "").Split('|')) {
            win.Box.Text = q == "" ? " " : q; if (q == "") win.Box.Text = ""; var w = Stopwatch.StartNew();
            Pump(() => !win.Busy, 6000); long t1 = w.ElapsedMilliseconds;
            foreach (var k in (Program.Arg(a, "--keys") ?? "").Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries)) { win.Press((System.Windows.Input.Key)Enum.Parse(typeof(System.Windows.Input.Key), k.TrimStart('^', '+')), k.StartsWith("^"), k.StartsWith("^+")); Pump(() => !win.View.Loading, 6000); }
            if (a.Contains("--again")) { st.Rescan(); Pump(() => false, 300); Pump(() => !win.Busy, 6000); }   // 模拟后台刷新
            Pump(() => !win.View.Loading, 8000); Pump(() => false, 120);
            var g = Program.Arg(a, "--gloss"); if (g != null) { var c = g.Split(','); win.View.Gloss(new Point(double.Parse(c[0]), double.Parse(c[1]))); Pump(() => false, 60); }
            Png((FrameworkElement)win.Content, n == 0 ? outp : outp.Replace(".png", n + ".png")); n++;
            File.AppendAllText(outp + ".txt", q + "  " + t1 + " ms\n");
        }
    }
}
}
