// 新文件到了：右下角一张小卡片，直接说这是什么。不抢焦点，8 秒自己走；全屏游戏时不出现。
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;

namespace Zaina {
class Toast : Window {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
    static Toast now; readonly DispatcherTimer life = new DispatcherTimer { Interval = TimeSpan.FromSeconds(8) };

    public Toast(Item i, int more, List<string> topics, Action<Item> open, Action<Item> copy, Action find) {
        Width = 372; SizeToContent = SizeToContent.Height; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; ShowInTaskbar = false; ShowActivated = false; Topmost = true; Background = T.Bg; FontFamily = T.Font; Focusable = false; UseLayoutRounding = true;
        var s = new StackPanel { Margin = new Thickness(18, 14, 12, 10) };
        var a = new TextBlock { FontSize = 12, Foreground = T.Sub }; a.Inlines.Add(new Run("● ") { Foreground = T.B(i.Org.Color), FontSize = 9 }); a.Inlines.Add(i.Org.Name + " 刚到" + (more > 0 ? "，另外还有 " + more + " 个" : "")); s.Children.Add(a);
        var x = new TextBlock { Text = "✕", FontSize = 11, Foreground = T.Faint, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Padding = new Thickness(12, 11, 14, 10), Cursor = Cursors.Hand, Background = Brushes.Transparent }; x.MouseLeftButtonUp += (o, e) => Close();
        s.Children.Add(new TextBlock { Text = i.Shown, FontSize = 16.5, FontWeight = FontWeights.SemiBold, Foreground = T.Text, TextWrapping = TextWrapping.Wrap, MaxHeight = 48, TextTrimming = TextTrimming.CharacterEllipsis, Margin = new Thickness(0, 5, 14, 0) });
        if (i.Shown != i.Name) s.Children.Add(new TextBlock { Text = i.Name, FontSize = 12, Foreground = T.Sub, TextTrimming = TextTrimming.CharacterEllipsis, Margin = new Thickness(0, 3, 14, 0) });
        if (topics.Count >= 3) s.Children.Add(new TextBlock { Text = "讲的是 " + string.Join("、", topics), FontSize = 12.5, Foreground = T.Sub, TextTrimming = TextTrimming.CharacterEllipsis, Margin = new Thickness(0, 5, 14, 0) });
        var row = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(-10, 8, 0, 0) }; s.Children.Add(row);
        Action<string, Action> add = (n, f) => { var b = new Border { Child = new TextBlock { Text = n, FontSize = 13, Foreground = T.Text }, Padding = new Thickness(10, 5, 10, 6), CornerRadius = new CornerRadius(6), Background = Brushes.Transparent, Cursor = Cursors.Hand }; b.MouseEnter += (o, e) => b.Background = T.Hover; b.MouseLeave += (o, e) => b.Background = Brushes.Transparent; b.MouseLeftButtonUp += (o, e) => { f(); Close(); }; row.Children.Add(b); };
        add("打开", () => open(i)); add("贴给 Claude", () => copy(i)); add(more > 0 ? "看全部" : "看看里面", find);
        var g = new Grid { Background = T.Bg }; g.Children.Add(s); g.Children.Add(x); Content = g;
        SourceInitialized += (o, e) => { var h = new WindowInteropHelper(this).Handle; SetWindowLong(h, -20, GetWindowLong(h, -20) | 0x08000000 | 0x80); int r = 2, d = T.Dark ? 1 : 0; DwmSetWindowAttribute(h, 33, ref r, 4); DwmSetWindowAttribute(h, 20, ref d, 4); };
        Loaded += (o, e) => { var w = SystemParameters.WorkArea; Left = w.Right - ActualWidth - 14; Top = w.Bottom - ActualHeight - 14; g.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(160))); life.Start(); };
        MouseEnter += (o, e) => life.Stop(); MouseLeave += (o, e) => life.Start(); life.Tick += (o, e) => Close();
        Closed += (o, e) => { life.Stop(); if (now == this) now = null; };
    }
    public void Pop() { if (now != null) now.Close(); now = this; Show(); }
}
}
