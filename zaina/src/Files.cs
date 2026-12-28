// 哪些文件值得找、从哪来的、哪些是同一份。
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Zaina {

class Origin {
    public string Id, Name; public uint Color;   // 0xRRGGBB
    public static readonly Origin Telegram = new Origin { Id = "tg", Name = "Telegram", Color = 0x2AABEE };
    public static readonly Origin WeChat = new Origin { Id = "wx", Name = "微信", Color = 0x07C160 };
    public static readonly Origin QQ = new Origin { Id = "qq", Name = "QQ", Color = 0x4C9BFF };
    public static readonly Origin Claude = new Origin { Id = "claude", Name = "Claude 做的", Color = 0xD97757 };
    public static readonly Origin VS = new Origin { Id = "vs", Name = "VS 工程", Color = 0x9B6BDF };
    public static readonly Origin Download = new Origin { Id = "dl", Name = "下载", Color = 0xE0A526 };
    public static readonly Origin Desktop = new Origin { Id = "desk", Name = "桌面", Color = 0x8C9AA8 };
    public static readonly Origin Docs = new Origin { Id = "docs", Name = "文档", Color = 0x5FA8A0 };
    public static readonly Origin Pics = new Origin { Id = "pics", Name = "图片", Color = 0x4FA3C7 };
    public static readonly Origin Mine = new Origin { Id = "mine", Name = "另加的文件夹", Color = 0xC77DA0 };
    public static readonly Origin Site = new Origin { Id = "site", Name = "我的网站", Color = 0xE4572E };
    public static readonly Origin App = new Origin { Id = "app", Name = "程序", Color = 0x7A7F87 };
}

static class Kinds {
    public static readonly Dictionary<string, string> Of = new Dictionary<string, string>();
    static Kinds() {
        Action<string, string> add = (k, exts) => { foreach (var e in exts.Split(' ')) Of["." + e] = k; };
        add("PDF", "pdf"); add("Word", "doc docx rtf dotx wps"); add("PPT", "ppt pptx dps"); add("表格", "xls xlsx csv et");
        add("文本", "txt md"); add("网页", "html htm"); add("代码", "c cpp h hpp cs py m ipynb java"); add("工程", "sln slnx slx vcxproj");
        add("图片", "png jpg jpeg webp gif bmp heic"); add("视频", "mp4 mov mkv avi"); add("音频", "mp3 wav m4a flac ogg");
        add("压缩包", "zip rar 7z"); add("图纸", "ipt iam idw dwg dxf step stp stl ipn sldprt sldasm"); add("程序", "exe msi lnk url"); add("电子书", "epub mobi djvu");
    }
    public static string Get(string ext) { string k; return Of.TryGetValue(ext, out k) ? k : "其他"; }
    static readonly HashSet<string> readable = new HashSet<string>(".pdf .doc .docx .dotx .rtf .ppt .pptx .xls .xlsx .csv .txt .md .html .htm .c .cpp .h .hpp .cs .py .m .java".Split(' '));
    public static bool Readable(string ext) { return readable.Contains(ext); }
    public static bool IsCode(string ext) { return Get(ext) == "代码"; }
}

class Item {
    public string Path, Name, Ext, Dir, Kind; public long Size, Ticks; public DateTime Time; public Origin Org;
    public string Base;         // 去掉扩展名和 “(1)” 的文件名
    public string Zh = "";      // 显示的中文标题
    public string Shown = "";   // 第一行：中文标题，没有就用能看懂的原标题
    public bool Cloud;          // 只在云端，不去读内容
    public Doc Doc;
    public string FName, FZh, FLatin, FDir;   // 折叠过的，用来搜
    public List<Item> Same;     // 同一份的其他副本（只有代表项有）
    public Item Head;           // 自己是副本时，指向代表项
    public bool Quiet; public string More = "";
    public string Target;       // 网站 / 程序打开的目标

    public void Label() {
        string z = null, title = Doc != null ? Doc.Title : "";
        bool junk = Junk(Base);
        if (Org == Origin.Site || Org == Origin.App) { Shown = Base; Zh = ""; }
        else {
            if (Kind == "图片" && junk && Doc != null && title != "") { Shown = Doc.TitleZh != "" ? Doc.TitleZh : title; Zh = Doc.TitleZh; }
            else if (Lang.HasZh(Base) && Base.Count(Lang.IsZh) >= 2) { z = Lang.HasRu(Base) ? Lang.Title(Base) : null; Zh = z ?? ""; Shown = z ?? Base.Replace('_', ' '); }
            else {
                if (!junk) z = Lang.Title(Base);
                if (z == null && Doc != null && Kind != "代码" && Kind != "图纸") {
                    if (Doc.TitleZh != "") z = Doc.TitleZh;
                    else if (junk && title != "") Shown = title;
                    else if (Lang.HasZh(title) && (junk || Kind == "网页")) Shown = title;
                }
                if (z == null && junk && title == "" && Kind == "PDF" && Doc != null) Shown = (Doc.Status == 1 ? "扫描件 " : "PDF ") + (Base.Length > 6 ? "…" + Base.Substring(Base.Length - 4) : Base);
                if (Kind == "代码" || Kind == "工程") { var p = System.IO.Path.GetFileName(Dir); if (Org == Origin.VS && !Name.StartsWith(p + ".", StringComparison.OrdinalIgnoreCase)) Shown = p + " / " + Name; }
                Zh = z ?? "";
                if (z != null) Shown = z;
            }
            if (Shown == "") Shown = Kind == "代码" || Kind == "工程" ? Base : Base.Replace('_', ' ').Trim();
        }
        FName = Lang.Fold(Name); FZh = Lang.Fold(Shown + " " + More + " " + (Doc != null && Lang.HasZh(Doc.Title) ? Doc.Title : ""));
        FLatin = Lang.HasRu(FName) ? Lang.LatinKey(Lang.Translit(FName)) : "";
        FDir = Lang.Fold(System.IO.Path.GetFileName(Dir) ?? "");
    }
    static readonly Regex junkRe = new Regex(@"^([\d_\-\s().,]+|[0-9a-f\-_]{16,}|img[_-]?\d+|doc\d*|document\d*|output\d*|scan[\d_ ]*|new|untitled|\d{8,}.*|[a-z0-9]{16}|webwxgetmsgimg.*|_cgi-bin.*|文档\d*|新建.*|未命名.*|微信图片.*|屏幕截图.*|截图.*|screenshot.*|mmexport\d+.*|photo_\d.*|[0-9a-f]{24,}\..*)$", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    public static bool Junk(string b) { return junkRe.IsMatch(b.Trim()); }
    public static string BaseOf(string name) {
        var b = Lang.Norm(System.IO.Path.GetFileNameWithoutExtension(name));
        b = Regex.Replace(b, @"[_ ]\d{6,8}[_ ]\d{6}$", "");   // 扫描软件加的时间
        for (;;) { var n = Regex.Replace(b, @"(\s*[(（]\d{1,2}[)）]|\s+-\s+副本|\s*-\s*Copy)$", ""); if (n == b || n.Trim() == "") return b.Trim(); b = n; }
    }
}

class Root { public string Dir; public Origin Org; public int Depth; public bool Media; public bool Live; }

static class Files {
    static string Home { get { return Environment.GetFolderPath(Environment.SpecialFolder.UserProfile); } }
    static readonly HashSet<string> skip = new HashSet<string>("node_modules __pycache__ .git .vs x64 debug release dist fonts img images covers work backups bin obj site-packages venv env cache temp tmp library oldversions tests zaina".Split(' '));

    public static List<Root> Roots(IEnumerable<string> extra) {
        var l = new List<Root>(); var dl = System.IO.Path.Combine(Home, "Downloads");
        Action<string, Origin, int, bool, bool> add = (d, o, n, m, live) => { try { if (Directory.Exists(d)) l.Add(new Root { Dir = d, Org = o, Depth = n, Media = m, Live = live }); } catch { } };
        var only = Environment.GetEnvironmentVariable("ZAINA_ONLY"); if (only != null) { add(only, Origin.Desktop, 3, true, false); return l; }   // 调试：只看这一个文件夹
        add(System.IO.Path.Combine(dl, "Telegram Desktop"), Origin.Telegram, 2, true, true);
        // 微信：只看这台电脑上最近在用的那个账号
        try {
            var acc = new List<string>();
            foreach (var home in new[] { System.IO.Path.Combine(Home, "xwechat_files"), System.IO.Path.Combine(Home, "Documents", "xwechat_files") })
                if (Directory.Exists(home)) acc.AddRange(Directory.GetDirectories(home).Select(d => System.IO.Path.Combine(d, "msg", "file")).Where(Directory.Exists));
            var old = System.IO.Path.Combine(Home, "Documents", "WeChat Files");
            if (Directory.Exists(old)) acc.AddRange(Directory.GetDirectories(old).Select(d => System.IO.Path.Combine(d, "FileStorage", "File")).Where(Directory.Exists));
            var best = acc.OrderByDescending(d => Directory.GetDirectories(d).Select(x => Directory.GetLastWriteTimeUtc(x)).DefaultIfEmpty(DateTime.MinValue).Max()).FirstOrDefault();
            if (best != null) add(best, Origin.WeChat, 3, true, true);
        } catch { }
        try {
            var qq = System.IO.Path.Combine(Home, "Documents", "Tencent Files");
            if (Directory.Exists(qq)) foreach (var d in Directory.GetDirectories(qq)) { add(System.IO.Path.Combine(d, "FileRecv"), Origin.QQ, 1, false, true); }
        } catch { }
        var desk = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        add(desk, Origin.Desktop, 3, true, false);
        add(dl, Origin.Download, 2, true, false);
        add(System.IO.Path.Combine(Home, "source", "repos"), Origin.VS, 3, false, false);
        // 有 CLAUDE.md 的文件夹：里面多半是 Claude 做的东西
        var one = Environment.GetEnvironmentVariable("OneDrive") ?? System.IO.Path.Combine(Home, "OneDrive");
        foreach (var top in new[] { Home, one }) try { foreach (var d in Directory.GetDirectories(top)) if (!System.IO.Path.GetFileName(d).StartsWith(".") && File.Exists(System.IO.Path.Combine(d, "CLAUDE.md"))) add(d, Origin.Claude, 4, true, false); } catch { }
        add(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), Origin.Pics, 2, true, false);
        add(one, Origin.Docs, 3, false, false);
        add(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), Origin.Docs, 4, false, false);
        foreach (var e in extra) add(e, Origin.Mine, 5, true, true);
        return l.GroupBy(r => r.Dir.ToLowerInvariant()).Select(g => g.First()).ToList();
    }

    public static List<Item> Scan(List<Root> roots) {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase); var l = new List<Item>();
        var tops = new HashSet<string>(roots.Select(r => r.Dir), StringComparer.OrdinalIgnoreCase);
        foreach (var r in roots) Walk(new DirectoryInfo(r.Dir), r, 0, tops, seen, l);
        return l;
    }
    static void Walk(DirectoryInfo d, Root r, int depth, HashSet<string> tops, HashSet<string> seen, List<Item> l) {
        FileSystemInfo[] all;
        try { all = d.GetFileSystemInfos(); } catch { return; }
        bool site = all.Any(x => x.Name.Equals("index.html", StringComparison.OrdinalIgnoreCase)) && depth > 0;
        // 一个文件夹里几百张图：是素材，不是用户要找的文件
        bool pile = all.Length > 150 && all.Count(x => Kinds.Get(x.Extension.ToLowerInvariant()) == "图片") > 100 && r.Org != Origin.WeChat && r.Org != Origin.Pics;
        // 同一类小文件一大堆的文件夹（逐卷圣经、脚本输出）同理
        var many = new HashSet<string>(all.Where(x => x is FileInfo).GroupBy(x => Kinds.Get(x.Extension.ToLowerInvariant())).Where(g => (g.Key == "文本" || g.Key == "代码") && g.Count() > 25).Select(g => g.Key));
        foreach (var x in all) {
            var name = x.Name;
            if (name.StartsWith(".") || name.StartsWith("~$") || name.StartsWith("$")) continue;
            if ((x.Attributes & (FileAttributes.Hidden | FileAttributes.System)) != 0) continue;
            var sub = x as DirectoryInfo;
            if (sub != null) {
                if (depth + 1 > r.Depth || site || skip.Contains(name.ToLowerInvariant()) || tops.Contains(sub.FullName) || (x.Attributes & FileAttributes.ReparsePoint) != 0 && r.Org != Origin.Docs && r.Org != Origin.Claude && r.Org != Origin.Desktop) continue;
                if (r.Org == Origin.Docs && (name == "Tencent Files" || name == "xwechat_files" || name == "WeChat Files" || name == "My Games" || name == "Rockstar Games")) continue;
                Walk(sub, r, depth + 1, tops, seen, l);
                continue;
            }
            var f = (FileInfo)x; var ext = f.Extension.ToLowerInvariant(); var kind = Kinds.Get(ext);
            if (many.Contains(kind) || Regex.IsMatch(name, @"\.\d{4}\.(ipt|iam|idw)$", RegexOptions.IgnoreCase)) continue;
            if (kind == "其他" || ext == ".url" || ext == ".lnk") continue;
            if (name.Equals("CLAUDE.md", StringComparison.OrdinalIgnoreCase) || name.Equals("AGENTS.md", StringComparison.OrdinalIgnoreCase)) continue;
            bool media = kind == "图片" || kind == "视频" || kind == "音频" || kind == "压缩包" || kind == "程序";
            if (media && (!r.Media || pile || kind == "图片" && depth > 1 && r.Org != Origin.WeChat || r.Org == Origin.Download && depth > 0)) continue;
            if (site && kind != "PDF" && kind != "程序" && !name.Equals("index.html", StringComparison.OrdinalIgnoreCase)) continue;
            if (r.Org == Origin.Download && depth > 0 && kind == "文本") continue;
            if (ext == ".h" && r.Org != Origin.VS) continue;
            if (f.Length == 0 || !seen.Add(f.FullName)) continue;
            // 收到的文件看“什么时候到的”，自己改的文件看“什么时候改的”
            bool got = r.Org == Origin.WeChat || r.Org == Origin.Telegram || r.Org == Origin.QQ || r.Org == Origin.Download;
            var time = got && f.CreationTime < DateTime.Now.AddMinutes(5) ? f.CreationTime : f.LastWriteTime;
            var it = new Item {
                Path = f.FullName, Name = name, Ext = ext, Dir = d.FullName, Kind = kind, Size = f.Length, Ticks = f.LastWriteTimeUtc.Ticks, Time = time, Org = r.Org,
                Base = Item.BaseOf(name), Cloud = ((int)f.Attributes & (0x400000 | 0x1000)) != 0,
            };
            // 能搜到，但不占“最近”列表的位置
            it.Quiet = r.Org == Origin.Claude && (kind == "代码" || kind == "图片" && depth > 0 || kind == "文本" && !Lang.HasZh(name)) || kind == "程序" || r.Org == Origin.VS && (kind == "工程" || kind == "文本") || name.StartsWith("session-export");
            if (r.Org == Origin.Pics) it.Quiet = time < DateTime.Now.AddDays(-2);
            if (site && name.Equals("index.html", StringComparison.OrdinalIgnoreCase)) it.Base = d.Name;
            l.Add(it);
        }
    }

    // 副本合并：同一文件夹里的 a、a(1)、a(2)；大小和名字都一样的；名字够长的同名文档
    public static List<Item> Merge(List<Item> all) {
        var parent = new Dictionary<Item, Item>(); foreach (var i in all) { parent[i] = i; i.Same = null; i.Head = null; }
        Func<Item, Item> find = null; find = x => { while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
        var first = new Dictionary<string, Item>();
        Action<string, Item> key = (k, i) => { Item o; if (first.TryGetValue(k, out o)) parent[find(i)] = find(o); else first[k] = i; };
        foreach (var i in all) {
            if (i.Org == Origin.Site || i.Org == Origin.App) continue;
            var b = Lang.Fold(i.Base).Replace('_', ' ') + i.Ext;
            key("d|" + i.Dir.ToLowerInvariant() + "|" + b, i);
            key("s|" + i.Size + "|" + b, i);
            if ((i.Kind == "PDF" || i.Kind == "Word" || i.Kind == "PPT" || i.Kind == "表格") && i.Base.Length >= 8) key("n|" + b, i);
            // 同一文件夹里同名不同格式（讲义.pdf / .html / .md）
            if (i.Base.Length >= 4 && Rank(i) < 9 && !i.Name.Equals("index.html", StringComparison.OrdinalIgnoreCase)) key("x|" + i.Dir.ToLowerInvariant() + "|" + Lang.Fold(i.Base), i);
            if (i.Size > 20000 && i.Doc != null && i.Doc.TextLen > 400) key("t|" + i.Size + "|" + i.Ext + "|" + i.Doc.TextLen + "|" + i.Doc.Title, i);   // 改了名字的同一份
        }
        var heads = new List<Item>();
        foreach (var g in all.GroupBy(find)) {
            var s = g.OrderByDescending(x => x.Time).ToList();
            var h = s[0]; if (s.Any(x => x.Ext != h.Ext)) h = s.Where(x => (h.Time - x.Time).TotalDays < 2).OrderBy(Rank).ThenByDescending(x => x.Time).First();
            if (h != s[0]) { s.Remove(h); s.Insert(0, h); }
            if (s.Count > 1) { h.Same = s; foreach (var x in s) if (x != h) x.Head = h; }
            heads.Add(h);
        }
        return heads.OrderByDescending(x => x.Time).ToList();
    }

    static int Rank(Item i) { return i.Kind == "PDF" ? 0 : i.Kind == "Word" ? 1 : i.Kind == "PPT" ? 2 : i.Kind == "网页" ? 3 : i.Kind == "文本" ? 4 : 9; }

    // 开始菜单和桌面上的程序
    public static List<Item> Apps() {
        var l = new List<Item>(); var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var top in new[] { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), Environment.GetFolderPath(Environment.SpecialFolder.Programs), Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms) }) {
            string[] fs;
            try { fs = Directory.GetFiles(top, "*.*", top.IndexOf("Desktop", StringComparison.OrdinalIgnoreCase) >= 0 || top.IndexOf("桌面") >= 0 ? SearchOption.TopDirectoryOnly : SearchOption.AllDirectories); } catch { continue; }
            foreach (var f in fs) {
                var e = System.IO.Path.GetExtension(f).ToLowerInvariant(); var b = System.IO.Path.GetFileNameWithoutExtension(f);
                if (e != ".lnk" && e != ".url" || Regex.IsMatch(b, "uninstall|卸载|readme|release notes|help$|帮助", RegexOptions.IgnoreCase) || !seen.Add(b)) continue;
                l.Add(new Item { Path = f, Target = f, Name = b, Base = b, Ext = e, Dir = System.IO.Path.GetDirectoryName(f), Kind = "程序", Org = Origin.App, Time = DateTime.MinValue });
            }
        }
        return l;
    }
}
}
