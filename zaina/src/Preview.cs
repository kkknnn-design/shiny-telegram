// 右边：这份文件是什么。不用打开就能看页面、看文字；俄语单词停一下出中文和构词。
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Windows.Data.Pdf;
using Windows.Storage;
using Windows.Storage.Streams;

namespace Zaina {

class Preview : Grid {
    readonly Store st;
    readonly StackPanel head = new StackPanel { Margin = new Thickness(24, 20, 24, 14) };
    readonly ScrollViewer body = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Hidden, Focusable = false };
    readonly Border frame = new Border { Margin = new Thickness(24, 0, 24, 0), CornerRadius = new CornerRadius(6, 6, 0, 0), ClipToBounds = true };
    readonly TextBlock pager = new TextBlock { FontSize = 12, FontFamily = T.Font };
    readonly Border pagerBox, tip = new Border { CornerRadius = new CornerRadius(8), Padding = new Thickness(13, 9, 13, 10), Visibility = Visibility.Collapsed, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, IsHitTestVisible = false, MaxWidth = 380, BorderThickness = new Thickness(1) };
    readonly StackPanel tipBox = new StackPanel();
    TextBlock text; int ticket; Hit hit; int page = 1, pages = 1; bool asText; string full; string[] parts;
    PdfDocument pdf; string pdfPath;
    public Action<Item> OpenCopy; public bool Loading;

    public Preview(Store s) {
        st = s; Background = T.Pane; ClipToBounds = true;
        RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); RowDefinitions.Add(new RowDefinition());
        Children.Add(head); frame.Child = body; SetRow(frame, 1); Children.Add(frame);
        pagerBox = new Border { Child = pager, CornerRadius = new CornerRadius(6), Padding = new Thickness(10, 4, 10, 5), HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 34, 12), Background = T.B(0x1A1B1C, .82), Visibility = Visibility.Collapsed, Cursor = Cursors.Hand };
        pager.Foreground = T.B(0xF2F1ED); SetRow(pagerBox, 1); Children.Add(pagerBox);
        pagerBox.MouseLeftButtonUp += (o, e) => Flip(e.GetPosition(pagerBox).X < pagerBox.ActualWidth / 2 ? -1 : 1);
        tip.Child = tipBox; tip.Background = T.Card; tip.BorderBrush = T.Line; SetRowSpan(tip, 2); Children.Add(tip);
        tip.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 18, ShadowDepth = 3, Opacity = .28 };
        body.PreviewMouseWheel += (o, e) => {
            if (e.Delta < 0 && body.VerticalOffset >= body.ScrollableHeight - 1 && page < pages) { Flip(1); e.Handled = true; }
            else if (e.Delta > 0 && body.VerticalOffset <= 0 && page > 1) { Flip(-1); e.Handled = true; }
            tip.Visibility = Visibility.Collapsed;
        };
        MouseLeave += (o, e) => tip.Visibility = Visibility.Collapsed;
    }

    TextBlock Tb(string s, double size, Brush b, bool bold = false) { return new TextBlock { Text = s, FontSize = size, Foreground = b, FontFamily = T.Font, TextWrapping = TextWrapping.Wrap, FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal }; }

    public void Show(Hit h) {
        // 后台刷新后还是同一份：保持翻到的页和滚动位置
        if (h != null && hit != null && h.Item.Path == hit.Item.Path && h.Item.Doc == hit.Item.Doc && h.Item.Shown == hit.Item.Shown && h.Body == hit.Body && h.Page == hit.Page && h.Snip == hit.Snip && (body.Content != null || Loading)) { hit = h; return; }
        ticket++; hit = h; head.Children.Clear(); body.Content = null; full = null; parts = null; pagerBox.Visibility = tip.Visibility = Visibility.Collapsed; text = null; asText = false; pages = 1; Loading = false;
        frame.Background = Brushes.Transparent;
        if (h == null) return;
        var i = h.Item; var now = DateTime.Now;
        var title = Tb(i.Shown, 21, T.Text, true); title.LineHeight = 29; title.MaxHeight = 87; title.TextTrimming = TextTrimming.CharacterEllipsis; head.Children.Add(title);
        if (i.Org == Origin.Site || i.Org == Origin.App) {
            var t = Tb(i.Org == Origin.Site ? i.Target : "按回车启动。按 Ctrl+回车 打开它装在的文件夹。", 13, T.Sub); t.Margin = new Thickness(0, 8, 0, 0); head.Children.Add(t);
            return;
        }
        if (i.Shown != i.Name) { var n = Tb(i.Name, 12.5, T.Sub); n.Margin = new Thickness(0, 5, 0, 0); n.MaxHeight = 36; n.TextTrimming = TextTrimming.CharacterEllipsis; head.Children.Add(n); }
        page = Math.Max(1, h.Page); pages = i.Doc != null ? Math.Max(1, i.Doc.Pages) : 1;
        var f = Tb("", 12.5, T.Sub); f.Margin = new Thickness(0, 9, 0, 0);
        f.Inlines.Add(new Run("● ") { Foreground = T.B(i.Org.Color), FontSize = 10 });
        f.Inlines.Add(i.Org.Name + "，" + T.Full(i.Time, now) + "，" + (i.Doc != null && i.Doc.Pages > 1 ? i.Doc.Pages + (i.Kind == "PPT" ? " 张" : " 页") + "，" : "") + T.Bytes(i.Size));
        head.Children.Add(f);
        if (i.Doc != null && i.Doc.Status == 1 && (i.Kind == "PDF" || i.Kind == "PPT")) Note(i.Doc.Ocr ? "里面是图片，没认出字，只能按文件名搜到。" : "里面是图片，字还没认完，先按文件名找。");
        if (i.Doc != null && i.Doc.Ocr && i.Doc.Status == 0) Note("字是从图里认出来的，可能有错。按 Tab 换成文字看。");
        if (i.Doc != null && i.Doc.Status == 2) Note("内容读不出来，可能加了密码或已损坏。");
        if (i.Cloud) Note("还在 OneDrive 云端，打开时会先下载。");
        var top = st.Topics(i.Doc, 7);
        if (top.Count >= 3) {
            var k = Tb("", 13, T.Text); k.Margin = new Thickness(0, 9, 0, 0); k.LineHeight = 20; k.Inlines.Add(new Run("讲的是  ") { Foreground = T.Faint });
            k.Inlines.Add(string.Join("、", top)); head.Children.Add(k);
        }
        if (i.Same != null) Copies(i, now);
        Body();
    }
    void Note(string s) { var t = Tb(s, 12.5, T.Faint); t.Margin = new Thickness(0, 6, 0, 0); head.Children.Add(t); }

    void Copies(Item i, DateTime now) {
        var t = Tb("", 12.5, T.Sub); t.Margin = new Thickness(0, 8, 0, 0); t.LineHeight = 19;
        var others = i.Same.Where(x => x != i).ToList();
        t.Inlines.Add(new Run("还有 " + others.Count + " 份  ") { Foreground = T.Faint });
        int n = 0;
        foreach (var o in others.Take(4)) {
            if (n++ > 0) t.Inlines.Add(new Run("，") { Foreground = T.Faint });
            var link = new Run((o.Dir == i.Dir ? o.Name : o.Org.Name + (o.Ext != i.Ext ? " " + o.Ext.Substring(1).ToUpperInvariant() : "")) + " " + T.Ago(o.Time, now)) { Cursor = Cursors.Hand };
            var o2 = o; link.MouseEnter += (s, e) => link.TextDecorations = TextDecorations.Underline; link.MouseLeave += (s, e) => link.TextDecorations = null;
            link.MouseLeftButtonUp += (s, e) => { if (OpenCopy != null) OpenCopy(o2); };
            t.Inlines.Add(link);
            if (o.Ext == i.Ext) t.Inlines.Add(new Run(o.Size == i.Size ? "（一样）" : "（不同版本）") { Foreground = T.Faint });
        }
        if (others.Count > 4) t.Inlines.Add(new Run("……") { Foreground = T.Faint });
        head.Children.Add(t);
    }

    public void Toggle() { if (hit == null || hit.Item.Kind != "PDF" && hit.Item.Kind != "图片" || hit.Item.Doc == null || hit.Item.Doc.Status != 0) return; asText = !asText; Body(); }
    public void Flip(int d) { int p = page + d; if (hit == null || p < 1 || p > pages) return; page = p; Body(); body.ScrollToTop(); }

    async void Body() {
        int my = ++ticket; var i = hit.Item; Loading = true;
        try {
            if (i.Kind == "PDF" && !asText) {
                double w = Math.Max(300, (ActualWidth > 100 ? ActualWidth : 470) - 48), dpi = VisualTreeHelper.GetDpi(this).DpiScaleX; int p = page;
                int n = 0; var bmp = await Task.Run(() => Render(i.Path, p, (int)(w * dpi * 1.15), out n));
                if (my != ticket) return;
                pages = n; Pager(); var m = await Marks(p); if (my != ticket) return;
                frame.Background = T.Paper; Put(bmp, w, m);
            } else if (i.Kind == "图片" && !asText) {
                var bmp = await Task.Run(() => Bitmap(File.ReadAllBytes(i.Path), 1100));
                if (my != ticket) return;
                var m = await Marks(1); if (my != ticket) return;
                Put(bmp, Math.Min(Math.Max(300, (ActualWidth > 100 ? ActualWidth : 470) - 48), bmp.PixelWidth), m);
            } else if (i.Doc != null && i.Doc.TextLen > 0) {
                if (full == null) { var d = i.Doc; var s = await Task.Run(() => st.Original(d)); if (my != ticket) return; full = i.Ext == ".md" ? Plain(s) : s; parts = full.Split('\f'); }
                pages = parts.Length; page = Math.Min(page, pages); Pager();
                Words(parts[page - 1], Kinds.IsCode(i.Ext));
            }
        } catch (Exception e) { if (my == ticket) { pagerBox.Visibility = Visibility.Collapsed; body.Content = Tb("这一份预览不了，按回车直接打开看。", 13, T.Faint); } st.Note(e); }
        finally { if (my == ticket) Loading = false; }
    }
    // Markdown 去掉记号再给人看
    static string Plain(string s) {
        s = Regex.Replace(s, @"(?m)^\s*\|[-:| ]+\|\s*\n", ""); s = Regex.Replace(s, @"(?m)^\|\s*|\s*\|$", ""); s = Regex.Replace(s, @"(?m)^(#{1,6}|>)\s+", "");
        s = Regex.Replace(s, @"\[([^\]\n]+)\]\([^)\n]*\)", "$1"); return Regex.Replace(s, @"\s\|\s", "　").Replace("**", "").Replace("`", "");
    }
    // 搜到的字在图上的位置
    async Task<Rect> Marks(int p) {
        var h = hit; var d = h.Item.Doc; if (d == null || d.BoxLen == 0 || h.Body && p != h.Page) return Rect.Empty;
        return await Task.Run(() => {
            var ps = st.Original(d).Split('\f'); if (p > ps.Length) return Rect.Empty;
            int len, at = Spot(h, ps[p - 1], out len); if (at < 0) return Rect.Empty;
            int line = ps.Take(p - 1).Sum(x => x == "" ? 0 : x.Count(c => c == '\n') + 1) + ps[p - 1].Take(at).Count(c => c == '\n'); var b = st.Boxes(d); if (line * 8 + 8 > b.Length) return Rect.Empty;
            int from = at == 0 ? 0 : ps[p - 1].LastIndexOf('\n', at - 1) + 1, to = ps[p - 1].IndexOf('\n', at); var s = ps[p - 1].Substring(from, (to < 0 ? ps[p - 1].Length : to) - from); len = Math.Min(len, s.Length - (at - from));
            Func<int, double> v = k => BitConverter.ToUInt16(b, line * 8 + k * 2) / 10000.0; Func<string, double> wide = t => t.Sum(c => c >= 0x2E80 ? 2.0 : char.IsUpper(c) || "шщжмюы".IndexOf(c) >= 0 ? 1.35 : " .,;:il1|()'".IndexOf(c) >= 0 ? .55 : 1);
            double all = Math.Max(.1, wide(s)), x0 = wide(s.Substring(0, at - from)) / all, x1 = wide(s.Substring(0, at - from + len)) / all;
            return new Rect(v(0) + v(2) * x0, v(1), Math.Max(.004, v(2) * (x1 - x0)), v(3));
        });
    }
    void Put(BitmapSource bmp, double w, Rect m) {
        double h = w * bmp.PixelHeight / bmp.PixelWidth; var g = new Grid { Width = w, Height = h, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top }; g.Children.Add(new Image { Source = bmp, Stretch = Stretch.Fill });
        if (!m.IsEmpty) g.Children.Add(new Border { Background = T.B(0xFFD024, .34), BorderBrush = T.B(0xD99A00), BorderThickness = new Thickness(1.5), CornerRadius = new CornerRadius(3), HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(Math.Max(0, m.X * w - 3), Math.Max(0, m.Y * h - 2), 0, 0), Width = m.Width * w + 6, Height = m.Height * h + 4 });
        body.Content = g; if (m.IsEmpty) body.ScrollToTop(); else { body.UpdateLayout(); body.ScrollToVerticalOffset(Math.Max(0, m.Y * h - 110)); }
    }
    static int Spot(Hit hit, string s, out int len) {   // 找到的那句话在这一页的哪里
        len = 0;
        if (!hit.Body) foreach (var m in hit.Mark.Where(x => x.Length >= 2).OrderByDescending(x => x.Length)) { int k = Lang.FoldKeep(s).IndexOf(m, StringComparison.Ordinal); if (k >= 0) { len = m.Length; return k; } }
        if (!hit.Body || hit.Snip == "" || hit.SnipLen <= 0) return -1;
        var w = hit.Snip.Substring(hit.SnipAt, hit.SnipLen); var ctx = hit.Snip.Substring(hit.SnipAt, Math.Min(hit.Snip.Length - hit.SnipAt, 60)).TrimEnd('…');
        var flat = s.Replace('\n', ' '); int at = flat.IndexOf(ctx, StringComparison.Ordinal); if (at < 0) at = flat.IndexOf(w, StringComparison.OrdinalIgnoreCase); len = w.Length; return at;
    }
    void Pager() { pagerBox.Visibility = pages > 1 ? Visibility.Visible : Visibility.Collapsed; pager.Text = "‹   " + page + " / " + pages + "   ›"; }

    public static BitmapSource Bitmap(byte[] b, int max) {
        var bi = new BitmapImage(); bi.BeginInit(); bi.CacheOption = BitmapCacheOption.OnLoad; bi.StreamSource = new MemoryStream(b); if (max > 0) bi.DecodePixelWidth = max; bi.EndInit(); bi.Freeze();
        if (max > 0) try {   // 手机拍的照片按记录的方向摆正
            var o = ((BitmapMetadata)BitmapFrame.Create(new MemoryStream(b), BitmapCreateOptions.DelayCreation, BitmapCacheOption.None).Metadata).GetQuery("System.Photo.Orientation"); int a = o == null ? 1 : Convert.ToInt32(o);
            if (a == 3 || a == 6 || a == 8) { var t = new TransformedBitmap(bi, new RotateTransform(a == 3 ? 180 : a == 6 ? 90 : 270)); t.Freeze(); return t; }
        } catch { }
        return bi;
    }
    BitmapSource Render(string path, int p, int width, out int count) {
        lock (head) {
            if (pdfPath != path) {
                pdf = null; pdfPath = null;
                if (new FileInfo(path).Length < 90 << 20) {   // 读进内存，不占着文件（预览时照样能删、能改名）
                    var ras = new InMemoryRandomAccessStream(); byte[] all;
                    using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) { all = new byte[fs.Length]; int n = 0, k; while (n < all.Length && (k = fs.Read(all, n, all.Length - n)) > 0) n += k; }
                    using (var s = ras.AsStreamForWrite()) { s.Write(all, 0, all.Length); s.Flush(); ras.Seek(0); pdf = PdfDocument.LoadFromStreamAsync(ras).AsTask().Result; }
                } else pdf = PdfDocument.LoadFromFileAsync(StorageFile.GetFileFromPathAsync(path).AsTask().Result).AsTask().Result;
                pdfPath = path;
            }
            count = (int)pdf.PageCount;
            using (var pg = pdf.GetPage((uint)Math.Min(p - 1, count - 1))) {
                var ms = new InMemoryRandomAccessStream();
                pg.RenderToStreamAsync(ms, new PdfPageRenderOptions { DestinationWidth = (uint)width }).AsTask().Wait();
                var o = new MemoryStream(); using (var s = ms.AsStreamForRead()) { s.Seek(0, SeekOrigin.Begin); s.CopyTo(o); }
                return Bitmap(o.ToArray(), 0);
            }
        }
    }
    public void Release() { ticket++; lock (head) { pdf = null; pdfPath = null; } body.Content = null; full = null; parts = null; }

    void Words(string s, bool code) {
        int len, at = Spot(hit, s, out len);   // 从找到的那句话附近开始显示
        int from = at > 700 ? Math.Max(0, s.LastIndexOf('\n', at - 200)) : 0; var cut = s.Substring(from, Math.Min(6000, s.Length - from)).TrimStart('\n'); from = at >= 0 ? s.IndexOf(cut, from, StringComparison.Ordinal) : from;
        text = new TextBlock { FontFamily = code ? T.Mono : T.Font, FontSize = code ? 12.5 : 14, Foreground = T.Text, TextWrapping = TextWrapping.Wrap, LineHeight = code ? 18 : 22, Margin = new Thickness(0, 0, 0, 40), Background = Brushes.Transparent };
        Run mark = null;
        if (at >= from && at + len <= from + cut.Length && at >= 0) {
            text.Inlines.Add(new Run(cut.Substring(0, at - from))); mark = new Run(cut.Substring(at - from, len)) { Background = T.Mark }; text.Inlines.Add(mark); text.Inlines.Add(new Run(cut.Substring(at - from + len)));
        } else text.Inlines.Add(new Run(cut));
        if (s.Length > from + cut.Length + 5) text.Inlines.Add(new Run("\n……") { Foreground = T.Faint });
        text.MouseMove += OnWord; text.MouseLeave += (o, e) => tip.Visibility = Visibility.Collapsed;
        frame.Background = Brushes.Transparent; body.Content = text; body.ScrollToTop();
        if (mark != null) { body.UpdateLayout(); var r = mark.ContentStart.GetCharacterRect(LogicalDirection.Forward); if (!r.IsEmpty && r.Top > 90) body.ScrollToVerticalOffset(r.Top - 70); }
    }

    string shown = "";
    void OnWord(object o, MouseEventArgs e) { Gloss(e.GetPosition(text)); }
    public bool Gloss(Point p) {
        if (text == null) return false;
        var q = text.GetPositionFromPoint(p, false); if (q == null) { tip.Visibility = Visibility.Collapsed; return false; }
        string b = q.GetTextInRun(LogicalDirection.Backward), f = q.GetTextInRun(LogicalDirection.Forward);
        int i = b.Length; while (i > 0 && (Lang.IsRu(b[i - 1]) || b[i - 1] == '\u0301' || b[i - 1] == '-')) i--; int j = 0; while (j < f.Length && (Lang.IsRu(f[j]) || f[j] == '\u0301' || f[j] == '-')) j++;
        var w = (b.Substring(i) + f.Substring(0, j)).Trim('-');
        var en = w.Length < 2 ? null : Lang.FindRich(w); var plain = en == null ? null : Lang.Find(w);
        if (en == null || en.Full == "") { tip.Visibility = Visibility.Collapsed; shown = ""; return false; }
        if (shown != w) {
            shown = w; tipBox.Children.Clear();
            var a = Tb("", 13, T.Sub); a.Inlines.Add(new Run(w) { Foreground = T.Text, FontWeight = FontWeights.SemiBold, FontSize = 14.5 }); if (Lang.Fold(en.Lemma) != Lang.Fold(w)) a.Inlines.Add("   " + en.Lemma); tipBox.Children.Add(a);
            // 课件词典的释义有时偏窄，常用义放前面
            var full = plain == null || plain == en || plain.Full == "" ? en.Full : string.Join("；", (plain.Full + "；" + en.Full).Split('；', '，').Select(x => x.Trim()).Where(x => x != "").Distinct().Take(6));
            var z = Tb(full, 14, T.Text); z.Margin = new Thickness(0, 4, 0, 0); tipBox.Children.Add(z);
            var m = Lang.MorphText(en); if (m != "") { var mt = Tb(m, 12, T.Faint); mt.Margin = new Thickness(0, 5, 0, 0); tipBox.Children.Add(mt); }
        }
        tip.Visibility = Visibility.Visible; tip.Measure(new Size(380, 400));
        var at = text.TranslatePoint(p, this); double x = Math.Max(8, Math.Min(ActualWidth - tip.DesiredSize.Width - 8, at.X - 30)), y = at.Y + 20;
        if (y + tip.DesiredSize.Height > ActualHeight - 6) y = at.Y - tip.DesiredSize.Height - 14;
        tip.Margin = new Thickness(x, y, 0, 0); return true;
    }
    public TextBlock TextBlock { get { return text; } }
}
}
