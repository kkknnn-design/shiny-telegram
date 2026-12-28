// 颜色、字体和几个小工具。跟随系统的深色 / 浅色。
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Windows;
using System.Windows.Media;
using Microsoft.Win32;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]
[assembly: System.Reflection.AssemblyTitle("在哪")]
[assembly: System.Reflection.AssemblyProduct("在哪")]
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]
[assembly: System.Windows.ThemeInfo(System.Windows.ResourceDictionaryLocation.None, System.Windows.ResourceDictionaryLocation.None)]

namespace Zaina {
static class T {
    public static bool Dark = true;
    public static Brush Bg, Pane, Sel, Hover, Line, Text, Sub, Faint, Mark, MarkText, Card, Paper;
    public static readonly FontFamily Font = new FontFamily("Segoe UI, Microsoft YaHei UI");
    public static readonly FontFamily Mono = new FontFamily("Cascadia Mono, Consolas, Microsoft YaHei UI");
    static readonly Typeface plain = new Typeface(Font, FontStyles.Normal, FontWeights.Normal, FontStretches.Normal), semi = new Typeface(Font, FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);

    public static Brush B(uint rgb, double a = 1) { var b = new SolidColorBrush(Color.FromArgb((byte)(a * 255), (byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb)); b.Freeze(); return b; }
    public static void Pick(bool? force) {
        bool light = false;
        try { light = Convert.ToInt32(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1)) != 0; } catch { }
        Dark = force ?? !light;
        if (Dark) { Bg = B(0x1A1B1C); Pane = B(0x212223); Sel = B(0x323436); Hover = B(0x282A2B); Line = B(0x343638); Text = B(0xEFEEEA); Sub = B(0xA5A49F); Faint = B(0x787873); Mark = B(0xFFD84A, .26); MarkText = B(0xFFE27A); Card = B(0x2B2D2F); Paper = B(0xFFFFFF); }
        else { Bg = B(0xFCFCFB); Pane = B(0xF3F3F1); Sel = B(0xE4E5E3); Hover = B(0xEEEFED); Line = B(0xDEDEDA); Text = B(0x1B1C1C); Sub = B(0x5F605D); Faint = B(0x8A8B87); Mark = B(0xFFD53D, .55); MarkText = B(0x1B1C1C); Card = B(0xFFFFFF); Paper = B(0xFFFFFF); }
    }
    public static FormattedText Ft(string s, double size, Brush b, double width, bool bold, double dpi) {
        var f = new FormattedText(s ?? "", CultureInfo.GetCultureInfo("zh-CN"), FlowDirection.LeftToRight, bold ? semi : plain, size, b, null, TextFormattingMode.Ideal, dpi) { MaxLineCount = 1, Trimming = TextTrimming.CharacterEllipsis };
        if (width > 0) f.MaxTextWidth = width;
        return f;
    }
    public static string Ago(DateTime t, DateTime now) {
        if (t == DateTime.MinValue) return "";
        var d = now - t; int days = (now.Date - t.Date).Days;
        if (d.TotalMinutes < 1) return "刚刚"; if (d.TotalMinutes < 60) return (int)d.TotalMinutes + " 分钟前";
        if (days == 0) return t.ToString("H:mm"); if (days == 1) return "昨天 " + t.ToString("H:mm"); if (days < 7) return Week(t);
        return t.Year == now.Year ? t.Month + "月" + t.Day + "日" : t.Year + "年" + t.Month + "月";
    }
    public static string Week(DateTime t) { return "周" + "日一二三四五六"[(int)t.DayOfWeek]; }
    public static string Full(DateTime t, DateTime now) { return (t.Year == now.Year ? "" : t.Year + "年") + t.Month + "月" + t.Day + "日 " + Week(t) + " " + t.ToString("H:mm"); }
    public static string Bytes(long n) { return n < 1024 * 900 ? Math.Max(1, n / 1024) + " KB" : (n / 1048576.0).ToString("0.#") + " MB"; }
}
}
