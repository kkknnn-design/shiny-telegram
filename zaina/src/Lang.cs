// 语言：俄语词典、俄语文件名 → 中文、中文查询 → 俄语词干、拼音、拉丁转写。全部离线。
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;

namespace Zaina {

class Entry {
    public int Id;
    public string Lemma;      // 原形（带重音，给人看）
    public string Plain;      // 原形（小写、ё→е、无重音，用来比较）
    public char Pos;          // n 名词  a 形容词  v 动词  o 其他
    public string Zh;         // 显示用的短释义
    public string[] Alt;      // 所有中文说法
    public string Full;       // 完整释义（点词用）
    public string Morph;      // 构词
}

static class Lang {
    static readonly Dictionary<string, Entry> exact = new Dictionary<string, Entry>();
    static readonly Dictionary<string, Entry> stems = new Dictionary<string, Entry>();   // 自带词表：词尾要合规
    static readonly Dictionary<string, Entry> loose = new Dictionary<string, Entry>();   // 口述词典：词干 + ≤5 个字母
    static readonly List<KeyValuePair<string[], Entry>> phrases = new List<KeyValuePair<string[], Entry>>();
    static readonly Dictionary<string, string> latin = new Dictionary<string, string>(); // 拉丁转写的词干 → 俄语词干
    static readonly Dictionary<string, List<string>> zhToRu = new Dictionary<string, List<string>>();
    static readonly Dictionary<string, string> pyToZh = new Dictionary<string, string>();
    static readonly Dictionary<char, string[]> pinyin = new Dictionary<char, string[]>();
    static readonly Dictionary<string, string> morphMeaning = new Dictionary<string, string>();
    public static readonly List<Entry> Entries = new List<Entry>();

    static readonly HashSet<string> endings = new HashSet<string>((
        " а я о е ы и у ю ь й ой ей ою ею ом ем ам ям ами ями ах ях ов ев ий ию ие ия ии ью " +
        "ый ая яя ое ее ые ого его ому ему ым им ую юю ых их ыми ими " +
        "ть ти ться тся ет ит ют ят ут ат ешь ишь ете ите ал ала ало али ил ила ило или л ла ло ли ся").Split(' '));

    // 介词、连词等：翻译时按结构处理，不查词典
    static readonly HashSet<string> preps = new HashSet<string>("перед после по для с со в во на о об обо к ко из от до за при между под над без и или а".Split(' '));

    static string Res(string name) {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var r = new StreamReader(s, Encoding.UTF8)) return r.ReadToEnd();
    }

    public static string Norm(string s) { try { return s.IsNormalized() ? s : s.Normalize(); } catch (ArgumentException) { return s; } }   // 有的文件名里 й 是 “и + 组合符”
    public static string Fold(string s) {
        s = Norm(s);
        var b = new StringBuilder(s.Length);
        foreach (var ch in s) {
            if (ch == '\u0301') continue;
            var c = char.ToLowerInvariant(ch);
            b.Append(c == 'ё' ? 'е' : c);
        }
        return b.ToString();
    }

    // 长度不变的折叠（全文检索用，位置要能对回原文）
    public static string FoldKeep(string s) {
        var a = s.ToCharArray();
        for (int i = 0; i < a.Length; i++) {
            var c = a[i];
            if (c < 128) { if (c >= 'A' && c <= 'Z') a[i] = (char)(c + 32); }
            else if (c >= 0x410 && c <= 0x42f) a[i] = (char)(c + 32);
            else if (c == 'ё' || c == 'Ё') a[i] = 'е';
            else if (c < 0x3000) a[i] = char.ToLowerInvariant(c);
        }
        return new string(a);
    }

    public static bool IsRu(char c) { return c >= 0x400 && c <= 0x4ff; }
    public static bool IsZh(char c) { return c >= 0x3400 && c <= 0x9fff; }
    public static bool HasZh(string s) { return s.Any(IsZh); }
    public static bool HasRu(string s) { return s.Any(IsRu); }

    static readonly string[] tr = "a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh shch  y  e yu ya".Split(' ');
    public static string Translit(string folded) {
        var b = new StringBuilder();
        foreach (var c in folded) {
            if (c >= 'а' && c <= 'я') b.Append(tr[c - 'а']); else b.Append(c);
        }
        return b.ToString();
    }
    // 不同转写习惯归一：x/h→kh，j→y，iy/ij→y…… 两边都过一遍再比
    public static string LatinKey(string s) {
        return s.Replace("shch", "sh").Replace("sch", "sh").Replace("kh", "h").Replace("x", "ks").Replace("ts", "c").Replace("tz", "c")
             .Replace('j', 'i').Replace('y', 'i').Replace("ii", "i").Replace("ie", "e").Replace("'", "");
    }

    public static void Load() {
        if (Entries.Count > 0) return;
        foreach (var line in Res("pinyin.txt").Split('\n')) {
            int k = 0; while (k < line.Length && line[k] < 128) k++;
            var p = line.Substring(0, k);
            for (; k < line.Length; k++) {
                string[] old;
                if (line[k] < 0x3000) continue;
                pinyin[line[k]] = pinyin.TryGetValue(line[k], out old) ? old.Contains(p) ? old : old.Concat(new[] { p }).ToArray() : new[] { p };
            }
        }
        foreach (var line in Res("words.txt").Split('\n')) {
            if (line.StartsWith("#")) continue;
            foreach (var item in line.Trim().Split('|')) AddWord(item.Trim());
        }
        foreach (var line in Res("morph.txt").Split('\n')) {
            var m = line.Trim().Split(new[] { " || " }, StringSplitOptions.None);
            if (m.Length > 1) foreach (var x in m[0].Split(',')) morphMeaning[x.Trim()] = m[1].Trim();
        }
        foreach (var line in Res("oral.txt").Split('\n')) AddOral(line.Trim());
        foreach (var e in Entries) {
            foreach (var z in e.Alt) {
                List<string> l;
                if (z.Length == 0) continue;
                if (!zhToRu.TryGetValue(z, out l)) zhToRu[z] = l = new List<string>();
                if (!pyToZh.ContainsKey(Pinyin(z))) pyToZh[Pinyin(z)] = z;
            }
        }
        foreach (var kv in stems.Concat(loose).Where(k => k.Key.Length >= 4)) {
            var k = LatinKey(Translit(kv.Key));
            if (!latin.ContainsKey(k)) latin[k] = kv.Key;
        }
        foreach (var kv in stems.Concat(loose)) foreach (var z in kv.Value.Alt) AddRu(z, kv.Key);
        foreach (var kv in exact) foreach (var z in kv.Value.Alt) AddRu(z, "=" + kv.Key);
        foreach (var p in phrases) foreach (var z in p.Value.Alt) AddRu(z, string.Join("+", p.Key));
    }
    static void AddRu(string zh, string ru) { List<string> l; if (zhToRu.TryGetValue(zh, out l) && !l.Contains(ru)) l.Add(ru); }

    static Entry New(string lemma, char pos, string gloss) {
        var alt = gloss.Split(';').Select(x => x.Trim()).Where(x => x.Length > 0).ToArray();
        var e = new Entry { Id = Entries.Count, Lemma = lemma, Plain = Fold(lemma), Pos = pos, Zh = alt.Length > 0 ? alt[0] : "", Alt = alt, Full = string.Join("；", alt) };
        Entries.Add(e);
        return e;
    }
    static string Stem(string w, out char pos) {
        bool noun = w.EndsWith("!"); w = w.TrimEnd('!');
        pos = 'n';
        if (!noun && w.Length > 4 && (w.EndsWith("ый") || w.EndsWith("ий") || w.EndsWith("ой"))) { pos = 'a'; return w.Substring(0, w.Length - 2); }
        if (!noun && w.EndsWith("ться")) { pos = 'v'; return w.Substring(0, w.Length - 4); }
        if (noun && (w.EndsWith("ый") || w.EndsWith("ий"))) return w.Substring(0, w.Length - 2);
        if (w.Length > 3 && "аяоейыи".IndexOf(w[w.Length - 1]) >= 0) return w.Substring(0, w.Length - 1);
        return w;
    }
    static void AddWord(string item) {
        int sp = item.IndexOf(' ');
        if (sp < 0) return;
        string left = item.Substring(0, sp), gloss = item.Substring(sp + 1);
        char pos;
        if (left.StartsWith("=")) { exact[left.Substring(1)] = New(left.Substring(1).ToUpperInvariant(), 'n', gloss); return; }
        if (left.Contains("+")) {
            var parts = left.Split('+').Select(x => { char p; var s = Stem(Fold(x.Split('/')[0]), out p); return x.Contains("/") ? x.Split('/')[1] : s.TrimEnd('ь'); }).ToArray();
            phrases.Add(new KeyValuePair<string[], Entry>(parts, New(left.Replace("+", " "), 'n', gloss)));
            return;
        }
        var f = left.Split('/');
        var st = Stem(Fold(f[0]), out pos);
        var e = New(f[0].TrimEnd('!'), pos, gloss);
        if (!stems.ContainsKey(st)) stems[st] = e;
        exact[Fold(f[0].TrimEnd('!'))] = e;
        for (int i = 1; i < f.Length; i++) if (!stems.ContainsKey(f[i])) stems[f[i]] = e;
    }
    static void AddOral(string line) {
        if (line.Length == 0 || line[0] == '#') return;
        var f = line.Split(new[] { " || " }, StringSplitOptions.None);
        if (f.Length < 3) return;
        var lemma = f[1].Trim(); var first = Fold(lemma.Split('/', ' ')[0].Trim());
        char pos = first.EndsWith("ый") || first.EndsWith("ий") || first.EndsWith("ой") && first.Length > 4 ? 'a' : first.EndsWith("ть") || first.EndsWith("ться") || first.EndsWith("ти") ? 'v' : 'n';
        var full = f[2].Trim();
        var g = Regex.Replace(Regex.Replace(full, "（[^）]*）", ""), "[а-яёА-ЯЁa-zA-Ź -]+", " ").Split('；', '，', ';', ',', '、');
        var alt = g.Select(x => x.Trim()).Where(x => x.Length > 0 && !x.Contains(" ")).Select(x => pos == 'a' && x.EndsWith("的") && x.Length > 1 ? x.Substring(0, x.Length - 1) : x).ToArray();
        var e = New(lemma, pos, string.Join(";", alt));
        e.Plain = first; e.Full = full; e.Morph = f.Length > 3 ? f[3].Trim() : "";
        foreach (var s0 in f[0].Split(',')) {
            var s = Fold(s0.Trim());
            if (s.StartsWith("=")) { if (!exact.ContainsKey(s.Substring(1))) exact[s.Substring(1)] = e; }
            else if (s.Length > 0 && !loose.ContainsKey(s)) loose[s] = e;
        }
    }

    // 查一个词形
    public static Entry Find(string form) {
        form = Fold(form); Entry e;
        if (exact.TryGetValue(form, out e)) return e;
        for (int n = form.Length; n >= 2; n--) {
            var s = form.Substring(0, n);
            if (stems.TryGetValue(s, out e) && endings.Contains(form.Substring(n))) return e;
            if (form.Length - n <= 5 && n >= 3 && loose.TryGetValue(s, out e) && (form.Length - n <= 3 || endings.Contains(form.Substring(n)) || n >= 5)) return e;
        }
        return null;
    }
    // 修认图认错的俄语：混进来的拉丁字母换回来；词典里没有、但换掉几个长得像的字母（е/с、д/л、н/и/п…）就有的，按词典改
    static Dictionary<string, string>[] alike;
    const string lat = "aeocpxyABCEHKMOPTXkmunr", cyr = "аеосрхуАВСЕНКМОРТХкмипг", odd = "єЄіїІЇҷҶӣӢғҒқҚҳҲүӯҮӮөӨ", even = "еЕииИИчЧиИгГкКхХууУУоО";
    static char Look(char c, int loose) {
        switch (c) {
            case 'с': case 'э': return 'е'; case 'и': case 'п': case 'й': case 'к': return 'н'; case 'д': return 'л'; case 'щ': return 'ш'; case 'г': return 'т'; case 'ъ': case 'ы': return 'ь'; case 'я': return 'а';
            case 'о': return loose > 0 ? 'а' : c; default: return c;
        }
    }
    static string Look(string s, int loose) { var b = new StringBuilder(s.Length); foreach (var c in s) b.Append(Look(c, loose)); return b.ToString(); }
    public static bool Whole(string f) { Entry e; for (int n = f.Length; n >= 2 && f.Length - n <= 5; n--) { var s = f.Substring(0, n); if ((stems.TryGetValue(s, out e) || n >= 3 && loose.TryGetValue(s, out e)) && endings.Contains(f.Substring(n))) return true; } return exact.ContainsKey(f); }
    public static string Mend(string line) {
        if (alike == null) alike = new[] { 0, 1 }.Select(v => {
            var d = new Dictionary<string, string>();
            foreach (var k in stems.Keys.Concat(loose.Keys).Where(k => k.Length >= 4).Distinct()) { var q = Look(k, v); d[q] = d.ContainsKey(q) ? null : k; }   // 两个词一样像，就不改
            return d;
        }).ToArray();
        line = Regex.Replace(line, @"[A-Za-z\u0400-\u04ff]+", m => {
            var w = new string(m.Value.Select(x => { int i = odd.IndexOf(x); return i >= 0 ? even[i] : x; }).ToArray());
            if (w.Count(IsRu) == 0 && w.Length > 2 || w.Any(x => !IsRu(x) && lat.IndexOf(x) < 0)) return w;
            return new string(w.Select(x => { int i = lat.IndexOf(x); return i >= 0 ? cyr[i] : x; }).ToArray());
        });
        line = Regex.Replace(line, @"(?<=[а-яё,;:.] )₽(?= )", "в"); line = Regex.Replace(line, @"(?<=(?:^|[а-яё]) )0(?= [а-яё])", "о", RegexOptions.IgnoreCase);
        return Regex.Replace(line, @"[\u0400-\u04ff]{4,}", m => {
            var w = m.Value; var f = FoldKeep(w); if (Whole(f)) return w;
            for (int v = 0; v < 2; v++) {
                var q = Look(f, v);
                for (int n = q.Length; n >= 4 && q.Length - n <= 4; n--) {
                    string s, end = f.Substring(n); if (!alike[v].TryGetValue(q.Substring(0, n), out s) || s == null) continue;
                    if (!endings.Contains(end)) { end = endings.Where(e => e.Length == q.Length - n && Look(e, v) == q.Substring(n)).OrderBy(e => e.Where((x, i) => x != f[n + i]).Count()).FirstOrDefault(); if (end == null) continue; }
                    var full = s + end; int diff = 0; for (int i = 0; i < full.Length; i++) if (full[i] != f[i]) diff++;
                    if (diff == 0 || diff > Math.Max(1, w.Length / 3) || n == 4 && diff > 1) continue;
                    var r = new StringBuilder(); for (int i = 0; i < w.Length; i++) r.Append(full[i] == f[i] ? w[i] : char.IsUpper(w[i]) ? char.ToUpperInvariant(full[i]) : full[i]);
                    return r.ToString();
                }
            }
            return w;
        });
    }
    // 点词用：优先给有构词分析的词条
    public static Entry FindRich(string form) {
        form = Fold(form); Entry e;
        if (exact.TryGetValue(form, out e) && !string.IsNullOrEmpty(e.Morph)) return e;
        for (int n = form.Length; n >= 3 && form.Length - n <= 5; n--)
            if (loose.TryGetValue(form.Substring(0, n), out e)) return e;
        return Find(form);
    }
    public static string MorphText(Entry e) {
        if (string.IsNullOrEmpty(e.Morph)) return "";
        var parts = e.Morph.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).Select(p => {
            int c = p.IndexOf(':'); string name = c < 0 ? p : p.Substring(0, c), g = c < 0 ? "" : p.Substring(c + 1);
            if (name.StartsWith("+")) return null;
            if (g == "" && !morphMeaning.TryGetValue(name, out g)) g = "";
            return g == "" ? name : name + " " + g;
        });
        return string.Join("  ·  ", parts.Where(x => x != null));
    }

    static readonly HashSet<string> latinEnd = new HashSet<string>(endings.Select(x => LatinKey(Translit(x))));
    static readonly Dictionary<string, string> latinPrep = new Dictionary<string, string> { { "po", "по" }, { "dlya", "для" }, { "na", "на" }, { "ob", "об" }, { "iz", "из" }, { "ot", "от" }, { "i", "и" }, { "k", "к" }, { "s", "с" }, { "v", "в" }, { "o", "о" } };
    static string LatinToRu(string w) {   // instruktsiya → инструкц（词干），找不到返回 null
        if (w.Length < 5) return null;
        var k = LatinKey(w.ToLowerInvariant()); string s;
        for (int n = k.Length; n >= 4 && k.Length - n <= 4; n--) if (latin.TryGetValue(k.Substring(0, n), out s) && latinEnd.Contains(k.Substring(n))) return s;
        return null;
    }

    // ———————————— 俄语短语 → 中文 ————————————
    class Tok { public string S; public char T; public Entry E; public bool Nom; }   // T: n a v p(介词) d(数字) x(原样) ,(标点)

    static readonly Regex tokRe = new Regex(@"[\u0400-\u04ff][\u0400-\u04ff\u0301]*(?:-[\u0400-\u04ff]+)*|\d+(?:[.,]\d+)*|[A-Za-z][A-Za-z']*|[\u3400-\u9fff]+|[^\s]", RegexOptions.Compiled);
    static readonly Regex yearRe = new Regex(@"(20)?(\d\d)\s*[-–/_ ]\s*(20)?(\d\d)\s*(уч\.?\s*г(ода?|\.)?|учебн\w+\s+год\w*)", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    static readonly Dictionary<string, string> nums = new Dictionary<string, string> { { "один", "一" }, { "одна", "一" }, { "два", "两" }, { "две", "两" }, { "три", "三" }, { "четыре", "四" }, { "пять", "五" }, { "шесть", "六" }, { "семь", "七" }, { "восемь", "八" }, { "девять", "九" }, { "десять", "十" } };
    // 这些词后面跟着的多半是标题，不是它的定语
    static readonly HashSet<string> types = new HashSet<string>("实践课 实验 讲座 研讨课 课 作业 实践作业 自主作业 家庭作业 报告 笔记 演示文稿 测验 综述论文 短文 计算作业 课程论文 课程设计 考试 章 部分 卷 主题".Split(' '));

    static int MatchPhrase(List<string> w, int i, out Entry e) {
        e = null; int best = 0;
        foreach (var p in phrases) {
            if (p.Key.Length <= best || i + p.Key.Length > w.Count) continue;
            int k = 0;
            for (; k < p.Key.Length; k++) {
                var f = Fold(w[i + k]).TrimEnd('.');
                if (!f.StartsWith(p.Key[k], StringComparison.Ordinal) || !(endings.Contains(f.Substring(p.Key[k].Length)))) break;
            }
            if (k == p.Key.Length) { best = k; e = p.Value; }
        }
        return best;
    }

    static List<Tok> Tokens(string s, out int known, out int ru) {
        var words = new List<string>(); var pos = new List<bool>();
        int last = 0; known = ru = 0; int lat = 0, latOk = 0;
        foreach (Match m in tokRe.Matches(s)) if (m.Value[0] < 128 && char.IsLetter(m.Value[0]) && m.Length > 2) { lat++; if (LatinToRu(m.Value) != null) latOk++; }
        bool isLat = latOk > 0 && latOk * 2 >= lat;   // 拉丁字母拼写的俄语文件名
        foreach (Match m in tokRe.Matches(s)) {
            words.Add(m.Value); pos.Add(m.Index > last && s.Substring(last, m.Index - last).Contains("\n")); last = m.Index + m.Length;
        }
        var list = new List<Tok>();
        for (int i = 0; i < words.Count; i++) {
            Entry e; int n = MatchPhrase(words, i, out e);
            if (n > 0) {
                var head = Fold(words[i + n - 1]);
                list.Add(new Tok { S = words[i], T = 'n', E = e, Nom = IsNom(words[i], true) });
                known += n; ru += n; i += n - 1; continue;
            }
            var w = words[i]; char c = w[0];
            if (char.IsDigit(c)) { list.Add(new Tok { S = w, T = 'd' }); continue; }
            if (IsZh(c)) { list.Add(new Tok { S = w, T = 'x' }); continue; }
            if (IsRu(c)) {
                var f = Fold(w);
                ru++;
                string nz; if (nums.TryGetValue(f, out nz)) { list.Add(new Tok { S = nz, T = 'd' }); known++; continue; }
                if (preps.Contains(f) && !(w.Length == 1 && char.IsUpper(w[0]))) { list.Add(new Tok { S = f, T = 'p' }); known++; continue; }
                e = Find(f);
                if (e != null && w.Length > 1 && w.Length <= 5 && w.All(char.IsUpper) && e.Lemma == w) { known++; list.Add(new Tok { S = w, T = 'g', E = e, Nom = true }); continue; }
                if (e == null && f.Contains("-")) e = Find(f.Split('-').Last());
                if (e == null || e.Zh == "" || e.Zh.Contains("…")) { list.Add(new Tok { S = w, T = 'x', Nom = true }); continue; }
                known++;
                list.Add(new Tok { S = w, T = e.Pos == 'a' ? 'a' : e.Pos == 'v' ? 'n' : 'n', E = e, Nom = e.Pos == 'a' ? IsNom(f, true) : f == e.Plain });
                continue;
            }
            if (c < 128 && char.IsLetter(c)) {
                string lp; if (isLat && latinPrep.TryGetValue(w.ToLowerInvariant(), out lp)) { list.Add(new Tok { S = lp, T = 'p' }); continue; }
                var r = isLat ? LatinToRu(w) : null;
                if (r != null) {
                    ru++; known++; e = Find(r) ?? (loose.ContainsKey(r) ? loose[r] : stems[r]);
                    if (e.Zh != "" && !e.Zh.Contains("…")) { list.Add(new Tok { S = w, T = e.Pos == 'a' ? 'a' : 'n', E = e, Nom = LatinKey(Translit(e.Plain)) == LatinKey(w.ToLowerInvariant()) }); continue; }
                }
                list.Add(new Tok { S = w, T = 'x', Nom = true }); continue;
            }
            if (w == "_" ) continue;
            list.Add(new Tok { S = w, T = ',' });
        }
        return list;
    }
    static bool IsNom(string f, bool adj) {
        f = Fold(f);
        return f.EndsWith("ый") || f.EndsWith("ий") || f.EndsWith("ая") || f.EndsWith("яя") || f.EndsWith("ое") || f.EndsWith("ее") || f.EndsWith("ые") || f.EndsWith("ие") || (!f.EndsWith("ой") && !f.EndsWith("ей") && !f.EndsWith("ого") && !f.EndsWith("его") && !f.EndsWith("ых") && !f.EndsWith("их") && !f.EndsWith("ым") && !f.EndsWith("им") && !f.EndsWith("ому") && !f.EndsWith("ую") && !f.EndsWith("ыми") && !f.EndsWith("ими") && !f.EndsWith("ия") && !f.EndsWith("ы") && !f.EndsWith("и") && !f.EndsWith("ов") && !f.EndsWith("а") && !f.EndsWith("я"));
    }

    class Np { public string Text; public bool Simple; }   // Simple：单个词，做定语时可以不加“的”

    static Np ParseNp(List<Tok> t, ref int i) {
        var adj = new List<string>(); string num = null, head = null, after = null; bool raw = false;
        while (i < t.Count && (t[i].T == 'a' || t[i].T == 'd')) {
            if (t[i].T == 'd') { if (num != null || adj.Count > 0 && i + 1 >= t.Count) break; num = t[i].S; } else adj.Add(t[i].E.Zh);
            i++;
        }
        if (i < t.Count && (t[i].T == 'n' || t[i].T == 'x' || t[i].T == 'g')) { head = t[i].T == 'x' ? t[i].S : t[i].E.Zh; raw = t[i].T == 'x'; i++; }
        if (head == null) {
            var s = string.Concat(adj) + (num != null && adj.Count > 0 ? " " : "") + num;
            return s == "" ? null : new Np { Text = s, Simple = false };
        }
        if (raw) {   // 连着的原样词放在一起
            while (i < t.Count && t[i].T == 'x') { head += (IsZh(t[i].S[0]) || IsZh(head[head.Length - 1]) ? "" : " ") + t[i].S; i++; }
            return new Np { Text = (num != null ? num + " " : "") + string.Concat(adj) + (adj.Count > 0 && !IsZh(head[0]) ? " " : "") + head, Simple = false };
        }
        if (i < t.Count && t[i].T == 'd' && !(i + 1 < t.Count && t[i + 1].T == 'n' && (t[i + 1].E.Zh == "学期" || t[i + 1].E.Zh == "年级" || t[i + 1].E.Zh == "课程"))) { after = t[i].S; i++; }
        string text = num != null && !IsKindWord(head) ? OrdinalZh(num, head) : head;
        Np gen = null;
        if (after == null && !types.Contains(head) && i < t.Count && (t[i].T == 'n' && !t[i].Nom || t[i].T == 'a' && !t[i].Nom || t[i].T == 'd' && i + 1 < t.Count && t[i + 1].T == 'n')) {
            gen = ParseNp(t, ref i);
            while (gen != null && i + 1 < t.Count && t[i].T == 'p' && t[i].S == "и" && (t[i + 1].T == 'n' || t[i + 1].T == 'a') && !t[i + 1].Nom) {
                i++; var g2 = ParseNp(t, ref i); if (g2 == null) break;
                gen = new Np { Text = gen.Text + "和" + g2.Text, Simple = false };
            }
        }
        var a = string.Concat(adj);
        if (gen != null && num != null && IsKindWord(head)) text = num + "种" + gen.Text;
        else if (gen != null) text = gen.Simple && (gen.Text.Length < 3 || text.Length > 2) ? a + gen.Text + text : gen.Text + (gen.Text.Length <= 4 && a == "" && text.Length > 2 ? "" : "的") + a + text;
        else text = a + text;
        if (after != null) text += " " + after;
        return new Np { Text = text, Simple = gen == null && adj.Count == 0 && num == null && after == null };
    }
    static bool IsKindWord(string z) { return z == "种类" || z == "类型" || z == "形式"; }
    static string OrdinalZh(string n, string head) {
        if (n.Length <= 2 && (head == "学期" || head == "部分" || head == "周" || head == "课" || head == "章" || head == "卷" || head == "模块" || head == "课程")) return "第" + n + head;
        return n + " " + head;
    }

    // 翻译一个标题；认识的词不到一半就返回 null
    public static string Title(string s) {
        s = Norm(s).Replace('_', ' ');
        s = Regex.Replace(s, @"(?<![А-ЯЁа-яё])[А-ЯЁ]\.\s?(?:[А-ЯЁ]\.)?", " ");              // 人名缩写 И.И.
        s = Regex.Replace(s, @"([а-яё]{2,})\.(?=\s?[а-яё])", "$1 ", RegexOptions.IgnoreCase);  // Дом.задание
        s = yearRe.Replace(s, m => " " + m.Groups[2].Value + "\u2013" + m.Groups[4].Value + "学年 ");
        var years = new List<string>();
        s = Regex.Replace(s, @"\d\d\u2013\d\d学年", m => { years.Add(m.Value); return " , "; });
        string day = "";
        s = Regex.Replace(s, @"(?<!\d)(\d{1,2})[.](\d{1,2})[.](?:20)?([23]\d)(?!\d)(\s?г\b\.?)?", m => { int d = int.Parse(m.Groups[1].Value), n = int.Parse(m.Groups[2].Value); if (day != "" || d < 1 || d > 31 || n < 1 || n > 12) return m.Value; day = "20" + m.Groups[3].Value + "年" + n + "月" + d + "日"; return " , "; });
        s = Regex.Replace(s, @"(^|\s)№\s*", " ");
        int known, ru; var t = Tokens(s, out known, out ru);
        if (ru == 0 || known * 2 < ru || known == 0) return null;
        var outp = new StringBuilder(); int i = 0, raws = 0; bool gap = false;
        while (i < t.Count) {
            var k = t[i];
            if (k.T == ',') {
                if (k.S == ":" ) outp.Append("："); else if (k.S == "." || k.S == "," || k.S == "-" || k.S == "–" || k.S == "—" || k.S == ";" || k.S == "|") gap = outp.Length > 0;
                i++; continue;
            }
            if (k.T == 'p') {
                i++;
                if (k.S == "на" && i < t.Count && t[i].E != null && t[i].E.Plain == "тема") { i++; outp.Append("："); gap = false; continue; }
                var save = i; var np = ParseNp(t, ref i);
                if (np == null) { i = Math.Max(save, i); continue; }
                while (i + 1 < t.Count && t[i].T == 'p' && t[i].S == "и" && (t[i + 1].T == 'n' || t[i + 1].T == 'a' || t[i + 1].T == 'x' || t[i + 1].T == 'g')) { i++; var g = ParseNp(t, ref i); if (g == null) break; np = new Np { Text = np.Text + "和" + g.Text }; }
                switch (k.S) {
                    case "по": case "о": case "об":
                        // “测验 по 力学” → “力学测验”：插到最后一段前面
                        int cut = LastBreak(outp); outp.Insert(cut, np.Text + (np.Simple || np.Text.Length <= 6 ? "" : "的")); break;
                    case "к": case "ко": outp.Insert(LastBreak(outp), np.Text + (np.Simple && np.Text.Length <= 3 ? "" : "的")); break;
                    case "перед": outp.Insert(LastBreak(outp), np.Text + (outp.Length > 0 ? "前的" : "前")); break;
                    case "после": outp.Insert(LastBreak(outp), np.Text + (outp.Length > 0 ? "后的" : "后")); break;
                    case "для": outp.Append("（给" + np.Text + "）"); break;
                    case "с": case "со": outp.Append("（带" + np.Text + "）"); break;
                    case "и": outp.Append("和" + np.Text); break;
                    case "или": outp.Append("或" + np.Text); break;
                    case "в": case "во": case "на": case "при": outp.Append("（" + np.Text + "）"); break;
                    case "из": case "от": outp.Append("（来自" + np.Text + "）"); break;
                    case "без": outp.Append("（无" + np.Text + "）"); break;
                    default: outp.Append(" " + np.Text); break;
                }
                gap = false; continue;
            }
            if (k.T == 'g') { if (outp.Length > 0 && outp[outp.Length - 1] != '：') outp.Append(" · "); outp.Append(k.E.Zh); i++; if (i < t.Count && t[i].T == 'd') outp.Append(" " + t[i++].S); continue; }
            if (k.T == 'x' && IsRu(k.S[0])) raws++;
            int before = i; var n = ParseNp(t, ref i);
            if (n == null) { i = Math.Max(before + 1, i); continue; }
            if (outp.Length > 0 && outp[outp.Length - 1] != '：') outp.Append(" · ");
            outp.Append(n.Text); gap = false;
        }
        var r = Regex.Replace(outp.ToString(), @"\s+", " ").Trim(' ', '·');
        if (years.Count > 0) r += "（" + string.Join("、", years.Distinct()) + "）";
        if (day != "") r += "（" + day + "）";
        return r.Length == 0 || !HasZh(r) || raws >= 2 && raws * 3 > ru ? null : r;
    }
    static int LastBreak(StringBuilder b) {
        var s = b.ToString(); int a = s.LastIndexOf(" · "), c = s.LastIndexOf('：');
        return Math.Max(a < 0 ? 0 : a + 3, c + 1);
    }

    // 一句话里认识的词占多少（挑标题用）
    public static double Known(string s, out int ruWords) { int k, r; Tokens(s, out k, out r); ruWords = r; return r == 0 ? 0 : (double)k / r; }

    // ———————————— 拼音 ————————————
    public static string Pinyin(string s) {
        var b = new StringBuilder();
        foreach (var c in s) { string[] p; if (pinyin.TryGetValue(c, out p)) b.Append(p[0]); else if (c < 128) b.Append(char.ToLowerInvariant(c)); }
        return b.ToString();
    }
    // q 是否能从 s 的某个位置开始按“全拼 / 首字母 / 混合”读出来；返回 0 不行，2 全拼，1 含首字母
    public static int PinyinHit(string s, string q, out int at, out int len) {
        for (int i = 0; i < s.Length; i++) {
            if (!pinyin.ContainsKey(s[i])) continue;
            int end; bool abbr;
            if (Walk(s, i, q, 0, out end, out abbr, 0)) { at = i; len = end - i; return abbr ? 1 : 2; }
        }
        at = len = 0; return 0;
    }
    static bool Walk(string s, int i, string q, int k, out int end, out bool abbr, int used) {
        end = i; abbr = false;
        if (k == q.Length) return used >= 2 || q.Length >= 3;
        if (i >= s.Length) return false;
        string[] ps;
        if (!pinyin.TryGetValue(s[i], out ps)) return s[i] == ' ' && Walk(s, i + 1, q, k, out end, out abbr, used);
        foreach (var p in ps) {
            if (string.CompareOrdinal(q, k, p, 0, p.Length) == 0 && Walk(s, i + 1, q, k + p.Length, out end, out abbr, used + 1)) return true;
        }
        foreach (var p in ps) {
            if (k + p.Length > q.Length && used >= 1 && string.CompareOrdinal(p, 0, q, k, q.Length - k) == 0) { end = i + 1; return true; }   // 最后一个音节还没打完
            if (q[k] == p[0] && Walk(s, i + 1, q, k + 1, out end, out abbr, used + 1)) { abbr = true; return true; }
        }
        return false;
    }
    public static string FromPinyin(string q) { string z; return q.Length >= 4 && pyToZh.TryGetValue(q, out z) ? z : null; }

    // ———————————— 中文查询 → 俄语 ————————————
    static readonly string[][] same = {
        new[] { "考试", "考题", "期末", "测验", "小测", "口试", "考签" }, new[] { "作业", "家庭作业", "习题", "任务" }, new[] { "学费", "缴费", "付款" },
        new[] { "说明", "说明书", "教程", "操作指南", "手册" }, new[] { "教材", "课本", "参考书" }, new[] { "通知", "公告", "消息" }, new[] { "讲稿", "报告", "演讲" }, new[] { "签证", "移民", "落地签" },
    };
    public static List<string> ToRu(string zh) {
        var r = new List<string>(); List<string> l;
        if (zhToRu.TryGetValue(zh, out l)) r.AddRange(l);
        foreach (var g in same) if (g[0] == zh) foreach (var x in g.Skip(1)) if (zhToRu.TryGetValue(x, out l)) r.AddRange(l);
        return r.Distinct().Take(40).ToList();
    }
    public static bool IsWord(string zh) { return zhToRu.ContainsKey(zh); }

    // 在折叠过的文本里找俄语词干（要在词首；短词干还要检查词尾）；a+b 表示相邻两词
    public static int FindStem(string text, string stem, int from) {
        bool whole = stem[0] == '=';
        var parts = (whole ? stem.Substring(1) : stem).Split('+');
        for (int i = from; ;) {
            i = text.IndexOf(parts[0], i, StringComparison.Ordinal);
            if (i < 0) return -1;
            if ((i == 0 || !IsRu(text[i - 1])) && Tail(text, i, parts, whole)) return i;
            i++;
        }
    }
    static bool Tail(string t, int i, string[] parts, bool whole) {
        for (int k = 0; k < parts.Length; k++) {
            if (string.CompareOrdinal(t, i, parts[k], 0, parts[k].Length) != 0) return false;
            int e = i + parts[k].Length, b = e;
            while (e < t.Length && (IsRu(t[e]) || t[e] == '\u0301')) e++;
            if (whole ? e != b : e - b > (parts[k].Length >= 5 ? 5 : 3)) return false;
            if (!whole && parts[k].Length <= 4 && !endings.Contains(t.Substring(b, e - b))) return false;
            if (k + 1 < parts.Length) { while (e < t.Length && !char.IsLetterOrDigit(t[e]) && e - b < 12) e++; i = e; }
        }
        return true;
    }
    public static int WordEnd(string t, int i) { while (i < t.Length && (char.IsLetterOrDigit(t[i]) || t[i] == '\u0301')) i++; return i; }

    // 一篇俄语里出现最多的词（词条号 → 次数）
    public static List<KeyValuePair<int, int>> Count(string text) {
        var forms = new Dictionary<string, int>(); int n = 0;
        foreach (Match m in Regex.Matches(text, @"[\u0400-\u04ff]{4,}")) { int c; var f = Fold(m.Value); forms.TryGetValue(f, out c); forms[f] = c + 1; if (++n > 40000) break; }
        var by = new Dictionary<int, int>();
        foreach (var f in forms) { var e = Find(f.Key); if (e == null || e.Zh.Length < 2 || e.Pos == 'v') continue; int c; by.TryGetValue(e.Id, out c); by[e.Id] = c + f.Value; }
        return by.Where(x => x.Value >= 2 || n < 200).OrderByDescending(x => x.Value).Take(40).ToList();
    }
}
}
