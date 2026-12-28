// 左边的列表：自己画，一行两句——第一句中文标题，第二句原文件名或正文里找到的那句话。
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace Zaina {

class Line { public string Head; public Hit Hit; }

class RowView : FrameworkElement {
    public readonly Line L; readonly RowList owner; bool hover;
    public RowView(Line l, RowList o) { L = l; owner = o; Height = l.Head != null ? 34 : 60; Cursor = l.Head != null ? Cursors.Arrow : Cursors.Hand; }
    protected override void OnMouseEnter(MouseEventArgs e) { hover = true; InvalidateVisual(); }
    protected override void OnMouseLeave(MouseEventArgs e) { hover = false; InvalidateVisual(); }

    protected override void OnRender(DrawingContext g) {
        double w = ActualWidth, dpi = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        g.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, w, ActualHeight));
        if (L.Head != null) { g.DrawText(T.Ft(L.Head, 12, T.Faint, w - 40, false, dpi), new Point(20, 12)); return; }
        var h = L.Hit; var i = h.Item; bool sel = owner.Selected == this;
        if (sel || hover) g.DrawRoundedRectangle(sel ? T.Sel : T.Hover, null, new Rect(8, 1, w - 16, ActualHeight - 2), 7, 7);
        g.DrawRoundedRectangle(T.B(i.Org.Color), null, new Rect(17, 13, 3, 34), 1.5, 1.5);
        var when = T.Ft(i.Org == Origin.Site || i.Org == Origin.App ? i.Org.Name : T.Ago(i.Time, owner.Now), 12, T.Sub, 0, false, dpi);
        var from = T.Ft(i.Org == Origin.Site || i.Org == Origin.App ? "" : i.Org.Name + (i.Same != null ? "  " + i.Same.Count + " 份" : ""), 11.5, T.Faint, 0, false, dpi);
        double right = Math.Max(when.WidthIncludingTrailingWhitespace, from.WidthIncludingTrailingWhitespace), tw = w - 30 - right - 34;
        g.DrawText(when, new Point(w - 20 - when.Width, 12)); g.DrawText(from, new Point(w - 20 - from.Width, 32));
        Marked(g, i.Shown, 14.5, T.Text, true, h.Mark, new Point(30, 9.5), tw, dpi);
        if (h.Body && h.Snip != "") {
            string pre = i.Doc != null && i.Doc.Pages > 1 ? "第 " + h.Page + (i.Kind == "PPT" ? " 张  " : " 页  ") : "";
            var s = pre + h.Snip; var f = T.Ft(s, 12, T.Sub, tw, false, dpi);
            Highlight(g, f, s, pre.Length + h.SnipAt, h.SnipLen, new Point(30, 32.5));
            g.DrawText(f, new Point(30, 32.5));
        } else Marked(g, i.Org == Origin.Site ? i.More : i.Org == Origin.App ? "" : i.Name, 12, T.Faint, false, h.Mark, new Point(30, 32.5), tw, dpi);
    }
    static void Marked(DrawingContext g, string s, double size, Brush b, bool bold, List<string> marks, Point p, double w, double dpi) {
        if (string.IsNullOrEmpty(s) || w < 20) return;
        var f = T.Ft(s, size, b, w, bold, dpi); var low = Lang.FoldKeep(Lang.Norm(s));
        if (low.Length == s.Length) foreach (var m in marks.Distinct()) { int k = m.Length > 0 ? low.IndexOf(m, StringComparison.Ordinal) : -1; if (k >= 0) Highlight(g, f, s, k, m.Length, p); }
        g.DrawText(f, p);
    }
    static void Highlight(DrawingContext g, FormattedText f, string s, int at, int len, Point p) {
        if (at < 0 || len <= 0 || at + len > s.Length) return;
        var geo = f.BuildHighlightGeometry(p, at, len);
        if (geo != null && !geo.Bounds.IsEmpty) { var r = geo.Bounds; r.Inflate(1.5, -.5); g.DrawRoundedRectangle(T.Mark, null, r, 3, 3); }
    }
}

class RowList : ScrollViewer {
    readonly StackPanel box = new StackPanel { Margin = new Thickness(0, 4, 0, 10) };
    public RowView Selected; public DateTime Now = DateTime.Now;
    public event Action<Hit> Picked, Opened; public event Action<Hit, MouseEventArgs> Dragged;
    Point down; bool pressed; bool byHand;
    public RowList() { Content = box; VerticalScrollBarVisibility = ScrollBarVisibility.Hidden; Focusable = false; PanningMode = PanningMode.VerticalOnly; }
    public bool TouchedByUser { get { return byHand; } }

    // keep：保留原来的选中项（正文结果追加进来时）
    public void Fill(List<Line> lines, bool keep) {
        var old = keep && Selected != null ? Selected.L.Hit.Item : null; double off = VerticalOffset;
        box.Children.Clear(); Selected = null;
        foreach (var l in lines) {
            var r = new RowView(l, this); box.Children.Add(r);
            if (l.Head != null) continue;
            r.MouseLeftButtonDown += (s, e) => { Pick(r, false); byHand = true; down = e.GetPosition(this); pressed = true; if (e.ClickCount == 2 && Opened != null) { pressed = false; Opened(r.L.Hit); } };
            r.MouseMove += (s, e) => { if (pressed && e.LeftButton == MouseButtonState.Pressed && (e.GetPosition(this) - down).Length > 8) { pressed = false; if (Dragged != null) Dragged(r.L.Hit, e); } };
            r.MouseLeftButtonUp += (s, e) => pressed = false;
        }
        var rows = Rows().ToList();
        var pick = old == null ? null : rows.FirstOrDefault(r => r.L.Hit.Item == old || r.L.Hit.Item.Path == old.Path);
        if (!keep) { byHand = false; ScrollToTop(); } else ScrollToVerticalOffset(off);
        if (pick != null) Pick(pick, false); else if (rows.Count > 0) Pick(rows[0], false); else if (Picked != null) Picked(null);
    }
    IEnumerable<RowView> Rows() { return box.Children.Cast<RowView>().Where(r => r.L.Head == null); }
    void Pick(RowView r, bool scroll) {
        if (Selected != null) Selected.InvalidateVisual();
        Selected = r; r.InvalidateVisual();
        if (scroll) { UpdateLayout(); double y = r.TranslatePoint(new Point(0, 0), box).Y + 4; if (y < VerticalOffset + 34) ScrollToVerticalOffset(y - 38); else if (y + r.Height > VerticalOffset + ViewportHeight - 8) ScrollToVerticalOffset(y + r.Height - ViewportHeight + 14); }
        if (Picked != null) Picked(r.L.Hit);
    }
    public void Move(int d) { var l = Rows().ToList(); if (l.Count == 0) return; byHand = true; int i = Math.Max(0, Math.Min(l.Count - 1, l.IndexOf(Selected) + d)); if (l[i] != Selected) Pick(l[i], true); if (i == 0) ScrollToTop(); }
}
}
