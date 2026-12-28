// 主窗口：Alt+空格 出来，说一句话，回车。
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;

namespace Zaina {

class Palette : Window {
    readonly Store st; readonly Dictionary<string, int> used;
    public readonly TextBox Box; readonly TextBlock ghost, status; readonly StackPanel chips, keys; public readonly RowList List; public readonly Preview View; readonly Grid root; readonly TextBlock none;
    readonly DispatcherTimer cool = new DispatcherTimer { Interval = TimeSpan.FromMinutes(3) }, say = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3.2) };
    int ticket; public bool Busy; bool dragging; public bool Sticky; string said;
    Query q = new Query(); List<Hit> names = new List<Hit>();
    public Func<bool?> AutoState; public Action<bool> SetAuto; public string HotName = "Alt+空格";

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);

    public Palette(Store s, Dictionary<string, int> u) {
        st = s; used = u; Title = "在哪"; Width = 980; Height = 640; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; ShowInTaskbar = false; Topmost = true; Background = T.Bg; FontFamily = T.Font; UseLayoutRounding = true; SnapsToDevicePixels = true;
        TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);
        root = new Grid { Background = T.Bg }; Content = root;
        root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(70) }); root.RowDefinitions.Add(new RowDefinition()); root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(42) });

        var top = new Grid { Margin = new Thickness(28, 0, 20, 0) }; top.ColumnDefinitions.Add(new ColumnDefinition()); top.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        ghost = new TextBlock { Text = "找什么？中文、俄语、拼音都行，例如：上周微信的 ppt", FontSize = 21, Foreground = T.Faint, VerticalAlignment = VerticalAlignment.Center, IsHitTestVisible = false, Margin = new Thickness(2, 0, 0, 1) };
        Box = new TextBox { FontSize = 21, Background = Brushes.Transparent, BorderThickness = new Thickness(0), Foreground = T.Text, CaretBrush = T.Text, VerticalAlignment = VerticalAlignment.Center, FontFamily = T.Font, SelectionBrush = T.B(0xFFD84A), Padding = new Thickness(0), FocusVisualStyle = null };
        Box.Template = Bare(); System.Windows.Automation.AutomationProperties.SetName(Box, "找文件");
        chips = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center }; Grid.SetColumn(chips, 1);
        top.Children.Add(ghost); top.Children.Add(Box); top.Children.Add(chips); root.Children.Add(top);
        top.Background = Brushes.Transparent; top.MouseLeftButtonDown += (o, e) => { Sticky = true; try { DragMove(); } catch { } };

        var mid = new Grid(); mid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(486) }); mid.ColumnDefinitions.Add(new ColumnDefinition()); Grid.SetRow(mid, 1); root.Children.Add(mid);
        mid.Children.Add(new Border { BorderBrush = T.Line, BorderThickness = new Thickness(0, 1, 0, 1), IsHitTestVisible = false }); Grid.SetColumnSpan(mid.Children[0], 2);
        List = new RowList { Margin = new Thickness(0, 1, 0, 1) }; mid.Children.Add(List);
        none = new TextBlock { FontSize = 14, Foreground = T.Sub, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(30, 26, 40, 0), LineHeight = 23, Visibility = Visibility.Collapsed }; mid.Children.Add(none);
        View = new Preview(st) { Margin = new Thickness(0, 1, 0, 1), OpenCopy = i => Open(new Hit { Item = i }) }; Grid.SetColumn(View, 1); mid.Children.Add(View);

        var bot = new Grid { Margin = new Thickness(28, 0, 14, 0) }; Grid.SetRow(bot, 2); root.Children.Add(bot);
        status = new TextBlock { FontSize = 12.5, Foreground = T.Faint, VerticalAlignment = VerticalAlignment.Center }; bot.Children.Add(status);
        keys = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center }; bot.Children.Add(keys);
        Key("打开", "回车", () => Open(Cur)); Key("文件夹", "Ctrl+回车", () => Folder(Cur)); Key("复制文件", "Ctrl+C", () => CopyFile(Cur)); Key("贴给 Claude", "Ctrl+Shift+C", () => CopyPath(Cur));

        Box.TextChanged += (o, e) => { ghost.Visibility = Box.Text == "" ? Visibility.Visible : Visibility.Collapsed; Find(false); };
        PreviewKeyDown += OnKey;
        List.Picked += h => View.Show(h); List.Opened += Open; List.Dragged += Drag;
        Deactivated += (o, e) => { if (!dragging && !Sticky) Away(); };
        cool.Tick += (o, e) => { cool.Stop(); if (!IsVisible) { st.Cool(); try { EmptyWorkingSet(Process.GetCurrentProcess().Handle); } catch { } } };
        say.Tick += (o, e) => { say.Stop(); said = null; Status(); };
        SourceInitialized += (o, e) => { var h = new WindowInteropHelper(this).Handle; int round = 2, dark = T.Dark ? 1 : 0; DwmSetWindowAttribute(h, 33, ref round, 4); DwmSetWindowAttribute(h, 20, ref dark, 4); };
        st.Changed += () => Dispatcher.BeginInvoke(new Action(() => { if (IsVisible) { Status(); Find(true); } }), DispatcherPriority.Background);
    }
    [DllImport("psapi.dll")] static extern bool EmptyWorkingSet(IntPtr h);
    static ControlTemplate Bare() { var t = new ControlTemplate(typeof(TextBox)); var f = new FrameworkElementFactory(typeof(ScrollViewer)) { Name = "PART_ContentHost" }; f.SetValue(ScrollViewer.FocusableProperty, false); t.VisualTree = f; return t; }

    void Key(string name, string key, Action a) {
        var t = new TextBlock { FontSize = 12.5, Foreground = T.Text, FontFamily = T.Font }; t.Inlines.Add(name); t.Inlines.Add(new Run("  " + key) { Foreground = T.Faint, FontSize = 11.5 });
        var b = new Border { Child = t, Padding = new Thickness(10, 5, 10, 6), CornerRadius = new CornerRadius(6), Background = Brushes.Transparent, Cursor = Cursors.Hand, Margin = new Thickness(2, 0, 0, 0) };
        b.MouseEnter += (o, e) => b.Background = T.Hover; b.MouseLeave += (o, e) => b.Background = Brushes.Transparent; b.MouseLeftButtonUp += (o, e) => { a(); e.Handled = true; };
        keys.Children.Add(b);
    }
    Hit Cur { get { return List.Selected != null ? List.Selected.L.Hit : null; } }

    // ———————————— 出现、离开 ————————————
    public void Pop() {
        cool.Stop(); Place(); Box.Text = ""; List.Now = DateTime.Now; said = null;
        Show(); Activate(); Box.Focus(); Keyboard.Focus(Box);
        root.BeginAnimation(OpacityProperty, new DoubleAnimation(.0, 1, TimeSpan.FromMilliseconds(90)));
        Find(false); Status(); st.Kick(); Task.Run(() => { try { st.Warm(); } catch (Exception e) { st.Note(e); } });
    }
    void Place() {
        var m = System.Windows.Forms.Screen.FromPoint(System.Windows.Forms.Cursor.Position).WorkingArea; double k = 1;
        try { uint x, y; GetDpiForMonitor(MonitorFromPoint(new P { X = m.X + 10, Y = m.Y + 10 }, 2), 0, out x, out y); k = x / 96.0; } catch { }
        Width = Math.Min(980, m.Width / k - 40); Height = Math.Min(640, m.Height / k - 60);
        Left = m.X / k + (m.Width / k - Width) / 2; Top = m.Y / k + Math.Max(20, (m.Height / k - Height) * .36);
    }
    [StructLayout(LayoutKind.Sequential)] struct P { public int X, Y; }
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(P p, int f);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int t, out uint x, out uint y);
    public void Away() { if (!IsVisible) return; Sticky = false; Hide(); View.Release(); cool.Stop(); cool.Start(); }

    void OnKey(object o, KeyEventArgs e) {
        bool ctrl = (Keyboard.Modifiers & ModifierKeys.Control) != 0, shift = (Keyboard.Modifiers & ModifierKeys.Shift) != 0;
        e.Handled = Press(e.Key == System.Windows.Input.Key.System ? e.SystemKey : e.Key, ctrl, shift);
    }
    public bool Press(Key k, bool ctrl, bool shift) {
        switch (k) {
            case System.Windows.Input.Key.Down: List.Move(1); return true;
            case System.Windows.Input.Key.Up: List.Move(-1); return true;
            case System.Windows.Input.Key.PageDown: View.Flip(1); return true;
            case System.Windows.Input.Key.PageUp: View.Flip(-1); return true;
            case System.Windows.Input.Key.Tab: View.Toggle(); return true;
            case System.Windows.Input.Key.Escape: if (Box.Text != "") Box.Text = ""; else Away(); return true;
            case System.Windows.Input.Key.Enter: if (ctrl) Folder(Cur); else Open(Cur); return true;
            case System.Windows.Input.Key.C: if (ctrl && shift) { CopyPath(Cur); return true; } if (ctrl && Box.SelectionLength == 0) { CopyFile(Cur); return true; } return false;
        }
        return false;
    }

    // ———————————— 找 ————————————
    void Find(bool keep) {
        int my = ++ticket; var now = DateTime.Now; List.Now = now;
        q = Query.Parse(Box.Text, now); names = q.Names(st, used, now); Chips();
        var lines = q.Empty || q.Terms.Count == 0 ? Timeline(names, now) : names.Take(40).Select(h => new Line { Hit = h }).ToList();
        bool body = q.Terms.Any(t => t.S.Length >= 2);
        // 只有一个字、或还没有名字对上时，先不清空，等正文结果出来再说
        none.Visibility = Visibility.Collapsed;
        if ((lines.Count > 0 || !body) && !(keep && body)) { List.Fill(lines, keep); if (lines.Count == 0) Nothing(); }
        if (!body) { Busy = false; return; }
        Busy = true; var have = new HashSet<Item>(names.Take(40).Select(h => h.Item)); var qq = q;
        Task.Run(async () => {
            await Task.Delay(keep ? 0 : 60); if (my != ticket) return;
            List<Hit> b; try { st.Warm(); b = qq.Bodies(st, have, used, now, () => my != ticket); } catch (Exception e) { st.Note(e); b = new List<Hit>(); }
            if (my != ticket) return;
            var _ = Dispatcher.BeginInvoke(new Action(() => {
                if (my != ticket) return; Busy = false;
                if (b.Count > 0) { var all = lines.ToList(); if (lines.Count > 0) all.Add(new Line { Head = "里面提到的" }); all.AddRange(b.Select(h => new Line { Hit = h })); List.Fill(all, keep || lines.Count > 0); }
                else if (keep && lines.Count > 0) List.Fill(lines, true);
                else if (lines.Count == 0) { List.Fill(lines, false); Nothing(); }
            }));
        });
    }
    void Nothing() {
        none.Text = st.All.Count == 0 ? "正在看你的文件夹，几秒就好。" : st.Todo > 0 ? "还没找到。内容还没读完，读完的部分会自动补进来。" : "没找到。少说几个字试试，或者只说大概什么时候、从哪来的，例如「上周 telegram」。"; none.Visibility = Visibility.Visible;
    }
    List<Line> Timeline(List<Hit> l, DateTime now) {
        var r = new List<Line>(); string last = null; int n = 0; var mon = now.Date.AddDays(-(((int)now.DayOfWeek + 6) % 7));
        foreach (var h in l) {
            if (q.Empty && h.Item.Quiet) continue; if (++n > 90) break;
            var t = h.Item.Time; string g = t == DateTime.MinValue ? "程序" : t.Date >= now.Date ? "今天" : t.Date == now.Date.AddDays(-1) ? "昨天" : t >= mon ? "这周" : t >= mon.AddDays(-7) ? "上周" : t.Year == now.Year ? t.Month + "月" : t.Year + "年" + t.Month + "月";
            if (g != last) r.Add(new Line { Head = last = g });
            r.Add(new Line { Hit = h });
        }
        return r;
    }
    void Chips() {
        chips.Children.Clear(); var l = new List<Tuple<string, uint>>();
        foreach (var o in q.Orgs) { var g = new[] { Origin.WeChat, Origin.Telegram, Origin.QQ, Origin.Desktop, Origin.Download, Origin.Claude, Origin.VS }.First(x => x.Id == o); l.Add(Tuple.Create(g.Name, g.Color)); }
        foreach (var k in q.Kinds) l.Add(Tuple.Create(k, 0x8A8B87u)); if (q.When != "") l.Add(Tuple.Create(q.When, 0x8A8B87u));
        foreach (var c in l) { var t = new TextBlock { Foreground = T.Text, FontSize = 12.5 }; t.Inlines.Add(new Run("● ") { Foreground = T.B(c.Item2), FontSize = 9 }); t.Inlines.Add(c.Item1); chips.Children.Add(new Border { Child = t, Background = T.Sel, CornerRadius = new CornerRadius(6), Padding = new Thickness(9, 4, 10, 5), Margin = new Thickness(6, 0, 0, 0) }); }
    }

    // ———————————— 做 ————————————
    void Say(string s) { said = s; Status(); say.Stop(); say.Start(); }
    public void Status() {
        status.Inlines.Clear();
        if (said != null) { status.Inlines.Add(new Run(said) { Foreground = T.Text }); return; }
        if (st.Todo > 0) { status.Text = "正在读内容 " + st.Done + " / " + st.Todo; return; }
        if (AutoState != null && AutoState() == null) {
            status.Inlines.Add(HotName + " 随时叫我。开机后就待在后台？  "); Link("好", () => { SetAuto(true); Say("好，以后开机就在"); }); status.Inlines.Add("    "); Link("不用", () => { SetAuto(false); Status(); }); return;
        }
        if (st.Unseen > 0) { var r = Extract.Rest(); status.Text = r == "电池" ? "还有 " + st.Unseen + " 份图片没认字，插上电源再继续" : "正在认图片里的字，还有 " + st.Unseen + " 份"; return; }
        if (st.All.Count > 0) status.Text = HotName + " 随时叫我";
    }
    void Link(string s, Action a) { var r = new Run(s) { Foreground = T.Text, Cursor = Cursors.Hand, TextDecorations = TextDecorations.Underline }; r.MouseLeftButtonUp += (o, e) => { a(); e.Handled = true; }; status.Inlines.Add(r); }

    void Use(Item i) { int n; used.TryGetValue(i.Path, out n); used[i.Path] = n + 1; try { File.WriteAllLines(Path.Combine(st.Dir, "used.txt"), used.Select(x => x.Value + "\t" + x.Key)); } catch { } }
    bool Gone(Item i) { if (i.Target != null || File.Exists(i.Path)) return false; Say("这个文件已经不在了"); st.Kick(); return true; }
    public void Open(Hit h) {
        if (h == null || Gone(h.Item)) return;
        try { App.Launch(h.Item, h.Body ? h.Page : 1); Use(h.Item); Away(); } catch (Exception e) { Say("打不开：" + e.Message); st.Note(e); }
    }
    void Folder(Hit h) {
        if (h == null || Gone(h.Item) || h.Item.Org == Origin.Site) return;
        var p = h.Item.Path; if (h.Item.Ext == ".lnk") p = App.LinkTarget(p) ?? p;
        Process.Start("explorer.exe", "/select,\"" + p + "\""); Use(h.Item); Away();
    }
    void CopyFile(Hit h) {
        if (h == null || Gone(h.Item) || h.Item.Target != null) return;
        try { var d = new DataObject(); d.SetFileDropList(new StringCollection { h.Item.Path }); Clipboard.SetDataObject(d, true); Use(h.Item); Say("文件已复制，去聊天窗口按 Ctrl+V"); } catch { Say("剪贴板正被别的程序占着，再按一次"); }
    }
    void CopyPath(Hit h) {
        if (h == null || Gone(h.Item) || h.Item.Target != null) return;
        try { Clipboard.SetDataObject(App.ForClaude(h.Item), true); Use(h.Item); Say("路径已复制，到 Claude 里按 Ctrl+V"); } catch { Say("剪贴板正被别的程序占着，再按一次"); }
    }
    void Drag(Hit h, MouseEventArgs e) {
        if (h.Item.Target != null || Gone(h.Item)) return;
        var d = new DataObject(); d.SetFileDropList(new StringCollection { h.Item.Path }); dragging = true;
        try { if (DragDrop.DoDragDrop(this, d, DragDropEffects.Copy) != DragDropEffects.None) { Use(h.Item); Away(); } } catch { } finally { dragging = false; }
    }
}
}
