// 把“上周微信的ppt”“物理考试”“kaoshi”这样的话变成条件，给文件打分。
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Zaina {

class Term {
    public string S;                 // 折叠过的原词
    public List<string> Ru = new List<string>();
    public string Zh;                // 拼音对应的中文词
    public string Lat;               // 拉丁转写键
    public bool Latin;
}

class Hit {
    public Item Item; public double Score; public bool Body;   // Body：只在正文里找到
    public List<string> Mark = new List<string>();             // 第一行、第二行里要标出来的字
    public string Snip = ""; public int SnipAt, SnipLen; public int Page;
}

class Query {
    public string Raw = "";
    public List<Term> Terms = new List<Term>();
    public HashSet<string> Orgs = new HashSet<string>(), Kinds = new HashSet<string>();
    public DateTime From = DateTime.MinValue, To = DateTime.MaxValue; public string When = "";
    public bool Empty { get { return Terms.Count == 0 && Orgs.Count == 0 && Kinds.Count == 0 && When == ""; } }

    static readonly KeyValuePair<string, string>[] orgs = Map("微信 wx wechat weixin=wx|telegram tg 电报 飞机=tg|qq=qq|桌面=desk|下载=dl|claude 你做的 你写的=claude|vs 工程=vs");
    static readonly KeyValuePair<string, string>[] kinds = Map("pdf=PDF|word docx doc=Word|ppt pptx 幻灯片 演示文稿=PPT|excel xlsx xls=表格|图片 照片 截图=图片|视频=视频|音频 歌=音频|代码 源码=代码|压缩包 zip=压缩包|图纸=图纸|网页=网页|网站=网站|程序 软件 游戏=程序");
    static readonly string[] noise = { "那个", "这个", "文件", "发的", "发来的", "收到的", "发给我的", "在哪里", "在哪", "哪里", "我的", "一下", "关于", "里的", "上的", "找", "的", "里", "老师", "打开" };
    static KeyValuePair<string, string>[] Map(string s) { return s.Split('|').SelectMany(g => { var p = g.Split('='); return p[0].Split(' ').Select(k => new KeyValuePair<string, string>(k, p[1])); }).OrderByDescending(x => x.Key.Length).ToArray(); }

    public static Query Parse(string raw, DateTime now) {
        var q = new Query { Raw = raw };
        foreach (var piece in Regex.Split(Lang.Fold(raw.Trim()), @"[\s,，。、；;“”""«»]+")) if (piece != "") q.Take(piece, now);
        return q;
    }
    void Day(DateTime a, DateTime b, string name) { From = a; To = b; When = name; }

    void Take(string s, DateTime now) {
        // 先从整串里抠出时间、来源、类型
        var d = now.Date; int dow = ((int)d.DayOfWeek + 6) % 7; Match m;
        var times = new[] {
            Tuple.Create("今天", d, d.AddDays(1)), Tuple.Create("昨天", d.AddDays(-1), d), Tuple.Create("前天", d.AddDays(-2), d.AddDays(-1)), Tuple.Create("刚才", now.AddHours(-2), now.AddDays(1)), Tuple.Create("刚刚", now.AddHours(-2), now.AddDays(1)),
            Tuple.Create("上上周", d.AddDays(-dow - 14), d.AddDays(-dow - 7)), Tuple.Create("上周", d.AddDays(-dow - 7), d.AddDays(-dow)), Tuple.Create("这周", d.AddDays(-dow), d.AddDays(7)), Tuple.Create("本周", d.AddDays(-dow), d.AddDays(7)),
            Tuple.Create("上个月", new DateTime(d.Year, d.Month, 1).AddMonths(-1), new DateTime(d.Year, d.Month, 1)), Tuple.Create("上月", new DateTime(d.Year, d.Month, 1).AddMonths(-1), new DateTime(d.Year, d.Month, 1)),
            Tuple.Create("这个月", new DateTime(d.Year, d.Month, 1), d.AddDays(1)), Tuple.Create("本月", new DateTime(d.Year, d.Month, 1), d.AddDays(1)), Tuple.Create("最近", d.AddDays(-7), d.AddDays(1)), Tuple.Create("去年", new DateTime(d.Year - 1, 1, 1), new DateTime(d.Year, 1, 1)), Tuple.Create("今年", new DateTime(d.Year, 1, 1), d.AddDays(1)),
        };
        foreach (var t in times) { int i = s.IndexOf(t.Item1); if (i >= 0) { Day(t.Item2, t.Item3, t.Item1); s = s.Remove(i, t.Item1.Length).Insert(i, " "); break; } }
        if ((m = Regex.Match(s, @"(?<!\d)(\d{1,2})月(?:(\d{1,2})[日号]?)?")).Success) {
            int mo = int.Parse(m.Groups[1].Value), day = m.Groups[2].Success ? int.Parse(m.Groups[2].Value) : 0;
            if (mo >= 1 && mo <= 12 && day <= DateTime.DaysInMonth(d.Year, mo)) {
                var a = new DateTime(d.Year, mo, Math.Max(1, day)); if (a > d) a = a.AddYears(-1);
                Day(a, day > 0 ? a.AddDays(1) : a.AddMonths(1), m.Value); s = s.Remove(m.Index, m.Length).Insert(m.Index, " ");
            }
        }
        foreach (var part0 in s.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) {
            var part = part0;
            bool zh = Lang.HasZh(part);
            foreach (var o in orgs) if (zh && Lang.HasZh(o.Key) || part == o.Key || zh && !Lang.HasZh(o.Key)) if (Cut(ref part, o.Key)) Orgs.Add(o.Value);
            foreach (var k in kinds) if (part == k.Key || zh && (k.Key != "歌" || part.EndsWith("歌"))) if (Cut(ref part, k.Key)) Kinds.Add(k.Value);
            foreach (var p in part.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) Words(p);
        }
    }
    // 拉丁词要按整词抠（“ppt”可以从“上周的ppt”里抠，但不能从“appt”里抠）
    static bool Cut(ref string s, string w) {
        int i = s.IndexOf(w, StringComparison.Ordinal);
        if (i < 0) return false;
        if (w[0] < 128) { if (i > 0 && s[i - 1] < 128 && char.IsLetterOrDigit(s[i - 1])) return false; int e = i + w.Length; if (e < s.Length && s[e] < 128 && char.IsLetterOrDigit(s[e])) return false; }
        s = s.Remove(i, w.Length).Insert(i, " "); return true;
    }

    void Words(string p) {
        if (!Lang.HasZh(p)) { Add(p); return; }
        foreach (Match run in Regex.Matches(p, @"[\u3400-\u9fff]+|[^\u3400-\u9fff]+")) {
            var s = run.Value;
            if (!Lang.IsZh(s[0])) { Add(s); continue; }
            foreach (var n in noise) if (s != n || true) { int i; while ((i = s.IndexOf(n, StringComparison.Ordinal)) >= 0 && !(n.Length == 1 && (i > 0 && Lang.IsWord(s.Substring(i - 1, 2)) || i + 2 <= s.Length && Lang.IsWord(s.Substring(i, 2))))) s = s.Remove(i, n.Length).Insert(i, " "); }
            foreach (var w in s.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) Seg(w);
        }
    }
    // 没有空格的中文：整词认识就整词用，否则从左到右取最长的认识的词，剩下的原样
    void Seg(string w) {
        if (w.Length <= 2 || Lang.IsWord(w)) { Add(w); return; }
        var rest = new StringBuilder(); int i = 0; var outp = new List<string>();
        while (i < w.Length) {
            int n = Math.Min(6, w.Length - i);
            for (; n >= 2; n--) if (Lang.IsWord(w.Substring(i, n))) break;
            if (n >= 2) { if (rest.Length > 0) { outp.Add(rest.ToString()); rest.Clear(); } outp.Add(w.Substring(i, n)); i += n; }
            else rest.Append(w[i++]);
        }
        if (rest.Length > 0) outp.Add(rest.ToString());
        foreach (var x in outp) if (x.Length > 1 || outp.Count == 1 || "与和及或跟是有了给在把被这那".IndexOf(x) < 0) Add(x);
    }
    void Add(string s) {
        if (Terms.Any(t => t.S == s)) return;
        var term = new Term { S = s, Latin = s.All(c => c < 128) && s.Any(char.IsLetter) };
        if (Lang.HasZh(s)) term.Ru = Lang.ToRu(s);
        else if (term.Latin) { term.Lat = s.Length >= 3 ? Lang.LatinKey(s) : null; term.Zh = Lang.FromPinyin(s); if (term.Zh != null) term.Ru = Lang.ToRu(term.Zh); }
        Terms.Add(term);
    }

    // ———————————— 打分 ————————————
    bool Pass(Item i) {
        if (Kinds.Count > 0 && !Kinds.Contains(i.Kind) && !(Kinds.Contains("网站") && i.Org == Origin.Site) && !(Kinds.Contains("程序") && i.Org == Origin.App)) return false;
        var set = i.Same ?? One(i);
        if (Orgs.Count > 0 && !set.Any(x => Orgs.Contains(x.Org.Id))) return false;
        if (When != "" && !set.Any(x => x.Time >= From && x.Time < To)) return false;
        return true;
    }
    static List<Item> One(Item i) { return new List<Item> { i }; }

    double Meta(Term t, Item i, Hit h) {
        double best = 0; int k;
        Action<double, string> hit = (s, mark) => { if (mark != null) h.Mark.Add(mark); if (s > best) best = s; };
        if ((k = i.FName.IndexOf(t.S, StringComparison.Ordinal)) >= 0) hit(k == 0 || !char.IsLetterOrDigit(i.FName[k - 1]) ? 110 : t.S.Length <= 2 && t.Latin ? 25 : 88, t.S);
        if (i.FZh.IndexOf(t.S, StringComparison.Ordinal) >= 0) hit(100, t.S);
        foreach (var r in t.Ru) { int a = Lang.FindStem(i.FName, r, 0); if (a >= 0) hit(90, i.FName.Substring(a, Lang.WordEnd(i.FName, a) - a)); }
        if (t.Latin && t.S.Length >= 2) {
            if (t.Lat != null && i.FLatin != "" && i.FLatin.IndexOf(t.Lat, StringComparison.Ordinal) >= 0) hit(80, null);
            int at, len; int p = Lang.PinyinHit(i.Shown, t.S, out at, out len); if (p == 2 || p == 1 && len >= 2) hit(p == 2 ? 92 : t.S.Length >= 3 ? 66 : 50, Lang.Fold(i.Shown.Substring(at, len)));
        }
        if (best == 0 && t.S.Length >= 2 && i.FDir.IndexOf(t.S, StringComparison.Ordinal) >= 0) hit(38, null);
        return best;
    }

    public List<Hit> Names(Store st, Dictionary<string, int> used, DateTime now) {
        var l = new List<Hit>();
        IEnumerable<Item> pool = st.Heads;
        if (Terms.Count > 0 || Kinds.Contains("程序") || Kinds.Contains("网站")) pool = st.Fixed.Concat(pool);
        foreach (var i in pool) {
            if (!Pass(i)) continue;
            var h = new Hit { Item = i }; double sum = 0; bool ok = true;
            foreach (var t in Terms) { var s = Meta(t, i, h); if (s == 0) { ok = false; break; } sum += s; }
            if (!ok) continue;
            h.Score = (Terms.Count > 0 ? sum / Terms.Count : 0) + Boost(i, used, now);
            l.Add(h);
        }
        return Terms.Count == 0 ? l.OrderByDescending(h => h.Item.Time).ToList() : l.OrderByDescending(h => h.Score).ToList();
    }
    static double Boost(Item i, Dictionary<string, int> used, DateTime now) {
        int u; used.TryGetValue(i.Path, out u);
        double days = i.Time == DateTime.MinValue ? 400 : Math.Max(0, (now - i.Time).TotalDays);
        return 26 * Math.Exp(-days / 45) + Math.Min(18, u * 6) + (i.Org == Origin.Site ? 16 : 0) - (i.Kind == "图片" ? 8 : 0) - (i.Kind == "代码" && i.Org == Origin.Claude ? 25 : 0) - (i.Org == Origin.App ? 6 : 0);
    }

    // 在正文里找（后台线程）。已经靠名字找到的不再重复
    public List<Hit> Bodies(Store st, HashSet<Item> have, Dictionary<string, int> used, DateTime now, Func<bool> stop) {
        var l = new List<Hit>(); if (Terms.Count == 0 || Terms.All(t => t.S.Length < 2)) return l;
        var raw = Lang.Fold(Raw.Trim()); var joined = Terms.Count > 1 && Terms.All(t => t.S.Length > 0 && Lang.IsZh(t.S[0])) ? string.Concat(Terms.Select(t => t.S)) : null;
        var cand = st.Heads.Where(i => i.Doc != null && !have.Contains(i) && Pass(i)).ToArray(); var gate = new object();
        System.Threading.Tasks.Parallel.ForEach(cand, new System.Threading.Tasks.ParallelOptions { MaxDegreeOfParallelism = 4 }, (i, state) => {
            if (stop()) { state.Stop(); return; }
            var text = st.Text(i.Doc); if (text == null) return;
            var h = new Hit { Item = i, Body = true }; double sum = 0; int inBody = 0, bodyAt = -1, bodyLen = 0; var spots = new List<List<int>>();
            foreach (var t in Terms) {
                double m = Meta(t, i, h), b = 0; int at = -1, len = 0, n = 0; var where = new List<int>();
                if (t.S.Length >= 2 || Terms.Count > 1 && t.S.Length > 0 && Lang.IsZh(t.S[0])) {
                    for (int k = text.IndexOf(t.S, StringComparison.Ordinal); k >= 0 && n < 200; k = text.IndexOf(t.S, k + t.S.Length, StringComparison.Ordinal)) {
                        if (t.Latin && k > 0 && text[k - 1] < 128 && char.IsLetter(text[k - 1])) continue;   // 拉丁词要在词首
                        if (at < 0) { at = k; len = t.S.Length; } n++; where.Add(k);
                    }
                    if (n == 0 && t.S.Length >= 3 && Lang.IsZh(t.S[0]) && (at = Wrapped(text, t.S, out len)) >= 0) { n = 1; where.Add(at); }
                    if (n > 0) b = 34 + Math.Min(n, 20);
                    if (n == 0) foreach (var r in t.Ru) {
                        int c = 0, first = -1;
                        for (int k = Lang.FindStem(text, r, 0); k >= 0 && c < 60; k = Lang.FindStem(text, r, k + 2)) { if (first < 0) first = k; c++; where.Add(k); }
                        if (c > 0 && 20 + Math.Min(c, 12) > b) { b = 20 + Math.Min(c, 12); at = first; len = Lang.WordEnd(text, first) - first; }
                    }
                    if (n == 0 && b == 0 && m == 0 && i.Doc.Ocr && text.Length < 60000) foreach (var s in t.Ru.Select(r => r.TrimStart('=')).Concat(new[] { t.S })) {   // 图里认出来的字会差一个字母，排在后面
                        if (s.Length < 5 || s.Contains('+') || !Lang.IsRu(s[0]) || (at = Near(text, s)) < 0) continue;
                        b = 8; len = Lang.WordEnd(text, at) - at; where.Add(at); break;
                    }
                }
                if (m == 0 && b == 0) return;
                if (m == 0) { inBody++; if (bodyAt < 0) { bodyAt = at; bodyLen = len; } }
                if (where.Count > 0) spots.Add(where);
                sum += Math.Max(m * .8, b);
            }
            if (inBody == 0) return;
            if (spots.Count > 1) {   // 几个词挨在一起的地方最像要找的那句
                int whole = text.IndexOf(raw, StringComparison.Ordinal), wl = raw.Length, near = int.MaxValue;
                if (whole < 0 && joined != null) { whole = text.IndexOf(joined, StringComparison.Ordinal); wl = joined.Length; }
                if (whole >= 0) { bodyAt = whole; bodyLen = wl; sum += 40 * Terms.Count; }
                else {
                    foreach (var p in spots[0]) {
                        int far = 0, lo = p; foreach (var o in spots.Skip(1)) { int best = o[0]; foreach (var x in o) if (Math.Abs(x - p) < Math.Abs(best - p)) best = x; far = Math.Max(far, Math.Abs(best - p)); lo = Math.Min(lo, best); }
                        if (far < near) { near = far; if (far < 400) bodyAt = lo; }
                    }
                    if (near < 400) bodyLen = Lang.IsRu(text[bodyAt]) ? Lang.WordEnd(text, bodyAt) - bodyAt : Terms.Where(t => string.CompareOrdinal(text, bodyAt, t.S, 0, t.S.Length) == 0).Select(t => t.S.Length).DefaultIfEmpty(bodyLen).Max();
                    sum += (near < 50 ? 16 : near < 400 ? 7 : 0) * Terms.Count;
                }
            }
            h.Score = sum / Terms.Count + Boost(i, used, now); h.SnipAt = bodyAt; h.SnipLen = bodyLen;
            lock (gate) l.Add(h);
        });
        var top = l.OrderByDescending(h => h.Score).Take(40).ToList();
        foreach (var h in top) { if (stop()) break; Snippet(st, h); }
        return top;
    }
    // 哪个词的开头和 s 只差一个字母（错、漏、多）
    static int Near(string text, string s) {
        Func<int, int, bool> rest = (i, p) => s.Length - i <= text.Length - p && string.CompareOrdinal(text, p, s, i, s.Length - i) == 0;
        for (int p = 0; p < text.Length; p++) {
            if (!Lang.IsRu(text[p]) || p > 0 && Lang.IsRu(text[p - 1])) continue;
            int i = 0; while (i < s.Length && p + i < text.Length && text[p + i] == s[i]) i++;
            if (i == s.Length || p + i >= text.Length) { if (i == s.Length) return p; continue; }
            if (i >= s.Length - 1 && s.Length < 6) continue;   // 短词的词尾不同，多半是别的词
            if (Lang.IsRu(text[p + i]) && rest(i + 1, p + i + 1) || rest(i + 1, p + i) || Lang.IsRu(text[p + i]) && rest(i, p + i + 1)) return p;
        }
        return -1;
    }
    // 中文词刚好断在两行之间
    static int Wrapped(string text, string s, out int len) {
        len = 0;
        for (int k = text.IndexOf(s[0]); k >= 0; k = text.IndexOf(s[0], k + 1)) {
            int p = k + 1, j = 1; bool cut = false;
            for (; j < s.Length && p < text.Length; p++) { if (text[p] == s[j]) j++; else if (text[p] == '\n' && !cut) cut = true; else break; }
            if (j == s.Length) { len = p - k; return k; }
        }
        return -1;
    }
    static void Snippet(Store st, Hit h) {
        var t = st.Original(h.Item.Doc); int a = h.SnipAt; if (a >= t.Length) return;
        h.Page = 1; for (int k = 0; k < a; k++) if (t[k] == '\f') h.Page++;
        int s = Math.Max(0, a - (Lang.IsZh(t[a]) ? 12 : 22)), e = Math.Min(t.Length, a + h.SnipLen + 70);
        while (s > 0 && s < a && char.IsLetterOrDigit(t[s]) && char.IsLetterOrDigit(t[s - 1]) && !Lang.IsZh(t[s])) s++;
        var raw = t.Substring(s, e - s).Replace('\n', ' ').Replace('\f', ' ');
        h.Snip = (s > 0 ? "…" : "") + raw; h.SnipAt = a - s + (s > 0 ? 1 : 0); h.SnipLen = Math.Min(h.SnipLen, h.Snip.Length - h.SnipAt);
    }
}
}
