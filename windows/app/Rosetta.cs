// Rosetta für Windows: zeigt rosetta.html in einem eigenen Fenster (WebView2) und hält alle Daten als Dateien.
//
// Gleiche Aufgaben wie die Linux-App (linux/rosetta_app.py) und die Mac-App (app/Rosetta.swift):
// Dateien lesen, schreiben und beobachten, Zwischenablage, Links, Dateidialoge, Anhänge, Tabs für Tools,
// der Schritt "KI fragen" und der Rosetta-Chat. Die gesamte Logik steckt in rosetta.html.
// Die Rosetta-Ansicht darf nichts aus dem Internet laden (Sperre hier plus Content Security Policy in der Datei).
// Gesendet wird nur, was eine Person startet: an ein lokales Modell (Ollama) oder, nur mit Freigabe, an Anthropic.
// Schlüssel liegen in der Windows-Anmeldeinformationsverwaltung, nie im Datenordner.
// Tabs für Tools nutzen einen eigenen Browser-Speicher (%LOCALAPPDATA%\Rosetta\web) und sehen nie Rosettas Daten.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("Rosetta")]
[assembly: System.Reflection.AssemblyProduct("Rosetta")]
[assembly: System.Reflection.AssemblyCompany("AI Gambit")]
[assembly: System.Reflection.AssemblyVersion("2026.12.1.5")]

namespace Rosetta
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    static class Json
    {
        static readonly JavaScriptSerializer S = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 512 };
        public static string Enc(object o) { return S.Serialize(o); }
        public static object Dec(string s) { return S.DeserializeObject(s); }
        public static Dictionary<string, object> Obj(object o) { return o as Dictionary<string, object>; }
        public static string Str(Dictionary<string, object> d, string k)
        {
            object v;
            return d != null && d.TryGetValue(k, out v) && v != null ? Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) : "";
        }
        public static bool True(Dictionary<string, object> d, string k)
        {
            object v;
            return d != null && d.TryGetValue(k, out v) && v is bool && (bool)v;
        }
        public static Dictionary<string, object> Sub(Dictionary<string, object> d, string k)
        {
            object v;
            return d != null && d.TryGetValue(k, out v) ? v as Dictionary<string, object> : null;
        }
    }

    // ---------- Windows-Anmeldeinformationsverwaltung (Schlüssel für Anthropic) ----------
    static class Vault
    {
        public const string Target = "Rosetta: Anthropic-Schlüssel", Inhalte = "Rosetta: Schlüssel für Inhalte der KI-Läufe";
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct CREDENTIAL
        {
            public int Flags; public int Type; public string TargetName; public string Comment;
            public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
            public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist;
            public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;
        }
        [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool CredWriteW(ref CREDENTIAL c, int flags);
        [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool CredReadW(string target, int type, int flags, out IntPtr cred);
        [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool CredDeleteW(string target, int type, int flags);
        [DllImport("advapi32.dll")]
        static extern void CredFree(IntPtr p);

        public static string Get(string target = Target)
        {
            IntPtr p;
            if (!CredReadW(target, 1, 0, out p)) return "";
            try
            {
                var c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
                if (c.CredentialBlobSize <= 0) return "";
                var bytes = new byte[c.CredentialBlobSize];
                Marshal.Copy(c.CredentialBlob, bytes, 0, bytes.Length);
                return Encoding.Unicode.GetString(bytes);
            }
            finally { CredFree(p); }
        }
        public static bool Set(string key, string target = Target)
        {
            if (string.IsNullOrEmpty(key)) { CredDeleteW(target, 1, 0); return true; }
            var bytes = Encoding.Unicode.GetBytes(key);
            var blob = Marshal.AllocHGlobal(bytes.Length);
            try
            {
                Marshal.Copy(bytes, 0, blob, bytes.Length);
                var c = new CREDENTIAL { Type = 1, TargetName = target, CredentialBlobSize = bytes.Length, CredentialBlob = blob, Persist = 2, UserName = "rosetta" };
                return CredWriteW(ref c, 0);
            }
            finally { Marshal.FreeHGlobal(blob); }
        }
    }

    class WebTab
    {
        public int Id;
        public string Site = "";
        public string Title = "";
        public Panel Page;
        public WebView2 View;
        public ToolStripButton Button;
        public readonly List<Action> Texts = new List<Action>();   // sets the texts of the tab's bar again after a language change
    }

    partial class MainForm : Form
    {
        static readonly string AppDir = AppDomain.CurrentDomain.BaseDirectory;
        static readonly string LocalDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Rosetta");
        static readonly string ConfigFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Rosetta", "einstellungen.json");
        static readonly string[] Managed = { "tools", "vorlagen", "prompts", "schnellzugriffe", "einstellungen", "tabellen",
            "aufgaben", "protokolle", "abwesenheiten", "ablaeufe", "auftraege", "vorschlaege" };
        static readonly string[] AllFolders = Managed.Concat(new[] { "anhaenge", "archiv", "export", Wissen.Ordner }).ToArray();
        const long AttachLimit = 50L * 1024 * 1024;
        // Team-Standard: a folder the company already shares. Rosetta reads it; only "Gestalten" writes.
        static readonly string[] TeamSub = { "tools", "schnellzugriffe", "ablaeufe", "vorlagen", "prompts", "einstellungen" };
        static readonly HashSet<string> TeamSettings = new HashSet<string> { "standards.json", "erste-woche.json", "team-vorgaben.json" };
        // Freigabe-Protokoll: one line per approval, chained by SHA-256 in the page; the app only ever appends
        const string AuditDir = "freigaben";
        const int AuditLineLimit = 8000;
        const long AuditFileLimit = 8L * 1024 * 1024;
        const long SpurFileLimit = 64L * 1024 * 1024;   // one month of the run trace; a larger file is named to the page, never left out silently
        const long TeamLimit = 20L * 1024 * 1024;
        string teamSig = "";
        static readonly string[] AiModels = { "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5" };
        static readonly string[] AiFallbackModels = { "claude-opus-5-5", "claude-sonnet-5-5" };
        static readonly string AnthropicUrl = Environment.GetEnvironmentVariable("ROSETTA_ANTHROPIC_URL") ?? "https://api.anthropic.com/v1/messages";
        const int AiPromptLimit = 200000;
        const long AiFileLimit = 20L * 1024 * 1024;
        static readonly Dictionary<string, string> AiFileTypes = new Dictionary<string, string> {
            { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" }, { ".png", "image/png" }, { ".gif", "image/gif" }, { ".webp", "image/webp" }, { ".pdf", "application/pdf" } };
        static readonly Regex LocalAi = new Regex(@"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?/?$", RegexOptions.IgnoreCase);
        static readonly HashSet<string> Risky = new HashSet<string> { "exe", "msi", "bat", "cmd", "com", "ps1", "vbs", "js", "jse", "wsf", "scr", "jar",
            "sh", "bash", "run", "bin", "appimage", "desktop", "py", "pl", "rb", "app", "command", "pkg", "dmg", "deb", "rpm", "lnk", "reg", "hta", "msc", "cpl" };
        static readonly HashSet<string> WebSchemes = new HashSet<string> { "http", "https", "mailto", "tel" };
        static readonly HashSet<string> BlockedSchemes = new HashSet<string> { "file", "javascript", "vbscript", "data", "blob", "about", "ms-msdt",
            "search-ms", "ms-officecmd", "shell", "ms-settings", "ms-appinstaller", "ms-search" };

        Dictionary<string, object> config;
        string dataDir;
        double lastWrite, lastSent;
        string signature = "";
        readonly HashSet<string> ownWrites = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        readonly HashSet<string> confirmedSchemes = new HashSet<string>();
        readonly List<WebTab> tabs = new List<WebTab>();
        int tabSeq;
        string bootScriptId;
        CoreWebView2Environment tabEnv;

        readonly WebView2 web = new WebView2();
        readonly Panel host = new Panel { Dock = DockStyle.Fill };
        // split view: 1, 2 or 4 tabs at once. All pages stay children of host; Arrange() only sets bounds and visibility,
        // so no web view is ever moved to another parent.
        static readonly Color Gold = Color.FromArgb(0xd4, 0xaf, 0x37);
        static readonly Color Dark = Color.FromArgb(0x0d, 0x23, 0x29);
        WebTab homeTab;
        int layout = 1, focusSlot;
        readonly WebTab[] slots = new WebTab[4];
        readonly List<WebTab> mru = new List<WebTab>();
        readonly Label[] emptyPanes = new Label[4];
        readonly Panel[] focusMarks = new Panel[4];
        readonly Dictionary<int, ToolStripButton> layoutButtons = new Dictionary<int, ToolStripButton>();
        // "Ganze Seiten": in 2 or 4 panes each page is laid out at the full window size and scaled down to its pane
        bool fit = true;
        ToolStripButton fitButton;
        readonly ToolStrip strip = new ToolStrip { GripStyle = ToolStripGripStyle.Hidden, RenderMode = ToolStripRenderMode.System, Padding = new Padding(6, 2, 6, 2) };
        ToolStripButton homeButton;
        readonly Timer watchTimer = new Timer { Interval = 2000 };
        static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(300) };
        static readonly HttpClient LocalHttp = new HttpClient(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(300) };

        static double Now() { return (DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalSeconds; }

        public MainForm()
        {
            Text = "Rosetta";
            Width = 1280; Height = 860;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(0x0b, 0x1a, 0x1f);
            try { var ico = Path.Combine(AppDir, "rosetta.ico"); if (File.Exists(ico)) Icon = new Icon(ico); } catch { }
            config = LoadConfig();
            dataDir = ResolveDataDir();
            EnsureFolders();
            BuildStrip();
            web.Dock = DockStyle.Fill;
            var homePage = new Panel { BackColor = Color.FromArgb(0xf6, 0xf3, 0xec) };
            homePage.Controls.Add(web);
            homeTab = new WebTab { Id = 0, Title = "Rosetta", Page = homePage, View = web, Button = homeButton };
            host.Controls.Add(homePage);
            for (var i = 0; i < 4; i++)
            {
                emptyPanes[i] = new Label { Visible = false, TextAlign = ContentAlignment.MiddleCenter, BackColor = Color.FromArgb(0xf6, 0xf3, 0xec),
                    ForeColor = Color.FromArgb(0x5b, 0x6b, 0x70), Font = new Font("Segoe UI", 10f) };
                focusMarks[i] = new Panel { Visible = false, BackColor = Dark };
                host.Controls.Add(emptyPanes[i]);
                host.Controls.Add(focusMarks[i]);
            }
            host.BackColor = Dark;
            host.Resize += (s, e) => Arrange();
            web.GotFocus += (s, e) => FocusPage(homeTab);
            int saved; layout = int.TryParse(Json.Str(config, "ansicht"), out saved) && (saved == 2 || saved == 4) ? saved : 1;
            fit = Json.Str(config, "einpassen").ToLowerInvariant() != "false";
            Controls.Add(host);
            Controls.Add(strip);
            KeyPreview = true;
            KeyDown += OnKey;
            Load += async (s, e) => await InitMain();
            ShowPage(homeTab);
            watchTimer.Tick += (s, e) => Watch();
        }

        // ---------- settings and folders ----------
        static Dictionary<string, object> LoadConfig()
        {
            try { return Json.Obj(Json.Dec(File.ReadAllText(ConfigFile, Encoding.UTF8))) ?? new Dictionary<string, object>(); }
            catch { return new Dictionary<string, object>(); }
        }
        void SaveConfig()
        {
            Directory.CreateDirectory(Path.GetDirectoryName(ConfigFile));
            WriteAtomic(ConfigFile, Json.Enc(config));
        }
        string ResolveDataDir()
        {
            var p = Json.Str(config, "datenordner");
            if (p != "" && Directory.Exists(p)) return p;
            // earlier versions kept the data in Documents; it stays there until the person moves it
            var docs = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Rosetta", "daten");
            if (Directory.Exists(docs)) return docs;
            // new: a local folder in the user profile. Windows mirrors Documents to OneDrive on many PCs, the profile folder itself not.
            var local = LocalDataDir();
            if (!Directory.Exists(local)) SeedData(local);
            return local;
        }
        static string LocalDataDir()
        {
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Rosetta", "daten");
        }
        // Name of the sync service whose folder holds the path, or "". OneDrive by its own environment variables, the others by folder names.
        static string CloudSync(string path)
        {
            if (string.IsNullOrEmpty(path)) return "";
            var full = Path.GetFullPath(path).TrimEnd('\\') + "\\";
            foreach (var v in new[] { "OneDrive", "OneDriveCommercial", "OneDriveConsumer" })
            {
                var root = Environment.GetEnvironmentVariable(v);
                if (!string.IsNullOrEmpty(root) && full.StartsWith(root.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)) return "OneDrive";
            }
            var names = new[] { new[] { "onedrive", "OneDrive" }, new[] { "dropbox", "Dropbox" }, new[] { "nextcloud", "Nextcloud" }, new[] { "owncloud", "ownCloud" },
                new[] { "google drive", "Google Drive" }, new[] { "googledrive", "Google Drive" }, new[] { "my drive", "Google Drive" }, new[] { "meine ablage", "Google Drive" },
                new[] { "icloud", "iCloud" }, new[] { "pcloud", "pCloud" }, new[] { "seafile", "Seafile" }, new[] { "megasync", "MEGA" } };
            foreach (var part in full.ToLowerInvariant().Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries))
                foreach (var n in names) if (part.Contains(n[0])) return n[1];
            return "";
        }
        static string FileHash(string f)
        {
            using (var sha = System.Security.Cryptography.SHA256.Create())
            using (var fs = File.OpenRead(f)) return Convert.ToBase64String(sha.ComputeHash(fs));
        }
        // true if every file below src exists below dst with the same content
        static bool SameFiles(string src, string dst)
        {
            foreach (var a in Directory.GetFiles(src, "*", SearchOption.AllDirectories))
            {
                var b = Path.Combine(dst, a.Substring(src.TrimEnd('\\').Length).TrimStart('\\', '/'));
                if (!File.Exists(b) || new FileInfo(a).Length != new FileInfo(b).Length || FileHash(a) != FileHash(b)) return false;
            }
            return true;
        }
        // copies the data folder and checks every file; returns "" or a reason in plain words; never deletes
        static string CopyData(string src, string dst)
        {
            src = Path.GetFullPath(src).TrimEnd('\\'); dst = Path.GetFullPath(dst).TrimEnd('\\');
            if (string.Equals(src, dst, StringComparison.OrdinalIgnoreCase) || dst.StartsWith(src + "\\", StringComparison.OrdinalIgnoreCase)) return "Der neue Ordner liegt im alten Ordner.";
            if (Directory.Exists(dst) && Directory.EnumerateFileSystemEntries(dst).Any()) return "Am Ziel liegen schon Dateien: " + dst;
            if (CloudSync(dst) != "") return "Der neue Ordner wird ebenfalls abgeglichen (" + CloudSync(dst) + ").";
            try
            {
                foreach (var d in Directory.GetDirectories(src, "*", SearchOption.AllDirectories)) Directory.CreateDirectory(Path.Combine(dst, d.Substring(src.Length + 1)));
                Directory.CreateDirectory(dst);
                foreach (var f in Directory.GetFiles(src, "*", SearchOption.AllDirectories)) File.Copy(f, Path.Combine(dst, f.Substring(src.Length + 1)), false);
            }
            catch (Exception e) { return "Kopieren fehlgeschlagen: " + e.Message; }
            return SameFiles(src, dst) ? "" : "Die Kopie stimmt nicht mit dem Original überein. Der alte Ordner bleibt in Gebrauch.";
        }
        Dictionary<string, object> DataDirInfo()
        {
            var info = new Dictionary<string, object> { { "pfad", dataDir }, { "abgleich", CloudSync(dataDir) }, { "vorschlag", LocalDataDir() } };
            var old = Json.Str(config, "alter_datenordner");
            if (old != "" && Directory.Exists(old)) { info["alt"] = old; info["alt_abgleich"] = CloudSync(old); }
            return info;
        }
        async void DataMove()
        {
            if (CloudSync(dataDir) == "") { Toast("Der Datenordner wird nicht abgeglichen. Es gibt nichts umzuziehen."); return; }
            var target = LocalDataDir();
            var reason = CopyData(dataDir, target);
            if (reason != "") { Toast(reason); return; }
            config["alter_datenordner"] = dataDir;
            config["datenordner"] = target;
            SaveConfig();
            dataDir = target;
            EnsureFolders();
            await LoadPage();
        }
        async void DataOldRemove()
        {
            var old = Json.Str(config, "alter_datenordner");
            if (old == "" || !Directory.Exists(old) || string.Equals(Path.GetFullPath(old).TrimEnd('\\'), Path.GetFullPath(dataDir).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)) return;
            if (!SameFiles(old, dataDir)) { Toast("Im alten Ordner gibt es Dateien, die im neuen fehlen. Er bleibt erhalten."); return; }
            var ok = MessageBox.Show(this, old + "\n\n" + Tr("Alle Dateien sind geprüft im neuen Ordner. Der Abgleichdienst kann noch eine Kopie in seinem Papierkorb behalten.",
                    "All files are checked and in the new folder. The sync service may still keep a copy in its recycle bin."),
                Tr("Alten Datenordner löschen?", "Delete the old data folder?"), MessageBoxButtons.OKCancel, MessageBoxIcon.Question) == DialogResult.OK;
            if (!ok) return;
            try
            {
                Directory.Delete(old, true);
                var parent = Path.GetDirectoryName(old.TrimEnd('\\'));
                if (parent != null && Path.GetFileName(parent) == "Rosetta" && !Directory.EnumerateFileSystemEntries(parent).Any()) Directory.Delete(parent);
            }
            catch (Exception e) { Toast("Löschen fehlgeschlagen: " + e.Message); return; }
            config.Remove("alter_datenordner");
            SaveConfig();
            await LoadPage();
        }
        // first start: the starter data shipped with the app is copied once; existing files are never overwritten
        static void SeedData(string target)
        {
            var seed = Path.Combine(AppDir, "daten");
            if (!Directory.Exists(seed)) return;
            foreach (var f in Directory.GetFiles(seed, "*", SearchOption.AllDirectories))
            {
                var rel = f.Substring(seed.Length).TrimStart('\\', '/');
                var dst = Path.Combine(target, rel);
                if (File.Exists(dst)) continue;
                Directory.CreateDirectory(Path.GetDirectoryName(dst));
                File.Copy(f, dst);
            }
        }
        void EnsureFolders()
        {
            foreach (var f in AllFolders) Directory.CreateDirectory(Path.Combine(dataDir, f));
        }
        static HashSet<string> AllowedExt(string folder)
        {
            if (folder == "tabellen") return new HashSet<string> { "csv", "json", "xml" };
            if (folder == "archiv") return new HashSet<string> { "md", "csv", "json", "xml" };
            return new HashSet<string> { "md", "json" };
        }
        static string Ext(string name) { var i = name.LastIndexOf('.'); return i < 0 ? "" : name.Substring(i + 1).ToLowerInvariant(); }

        static string ReadText(string path)
        {
            var data = File.ReadAllBytes(path);
            try { return new UTF8Encoding(false, true).GetString(data).TrimStart('﻿'); }
            catch (DecoderFallbackException) { return Encoding.GetEncoding(1252).GetString(data); }
        }
        static void WriteAtomic(string path, string text)
        {
            var tmp = path + ".tmp-rosetta";
            File.WriteAllText(tmp, text, new UTF8Encoding(false));
            if (File.Exists(path)) File.Replace(tmp, path, null); else File.Move(tmp, path);
        }

        List<Dictionary<string, object>> ReadFiles()
        {
            var outList = new List<Dictionary<string, object>>();
            foreach (var folder in Managed)
            {
                var d = Path.Combine(dataDir, folder);
                if (!Directory.Exists(d)) continue;
                foreach (var path in Directory.GetFiles(d).OrderBy(x => x, StringComparer.Ordinal))
                {
                    var name = Path.GetFileName(path);
                    if (name.StartsWith(".") || !AllowedExt(folder).Contains(Ext(name))) continue;
                    try { outList.Add(new Dictionary<string, object> { { "path", folder + "/" + name }, { "content", ReadText(path) } }); }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
            return outList;
        }
        string CurrentSignature()
        {
            var parts = new List<string>();
            foreach (var folder in Managed)
            {
                var d = new DirectoryInfo(Path.Combine(dataDir, folder));
                if (!d.Exists) continue;
                try
                {
                    foreach (var f in d.GetFiles())
                        if (!f.Name.StartsWith(".")) parts.Add(folder + "/" + f.Name + "|" + f.LastWriteTimeUtc.Ticks + "|" + f.Length);
                }
                catch (IOException) { }
            }
            parts.Sort(StringComparer.Ordinal);
            return string.Join("\n", parts);
        }
        string SafePath(string rel, IEnumerable<string> allowed)
        {
            var parts = rel.Split('/');
            if (parts.Length != 2 || !allowed.Contains(parts[0])) return null;
            var name = parts[1];
            if (name == "" || name.StartsWith(".") || name.Contains("..") || name.Contains("\\") || name.Contains("\0") || name.Contains(":")
                || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || !AllowedExt(parts[0]).Contains(Ext(name))) return null;
            return Path.Combine(dataDir, parts[0], name);
        }

        // ---------- page ----------
        async Task InitMain()
        {
            try
            {
                Directory.CreateDirectory(LocalDir);
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(LocalDir, "app"));
                await web.EnsureCoreWebView2Async(env);
            }
            catch (Exception ex)
            {
                var r = MessageBox.Show(this, Tr("Rosetta braucht die Microsoft Edge WebView2 Runtime. Sie ist auf Windows 11 schon da, "
                    + "auf manchen Windows-10-Rechnern fehlt sie.\n\nJetzt die Download-Seite von Microsoft öffnen?",
                    "Rosetta needs the Microsoft Edge WebView2 Runtime. Windows 11 already has it, "
                    + "some Windows 10 computers do not.\n\nOpen Microsoft's download page now?") + "\n\n(" + ex.Message + ")",
                    "Rosetta", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (r == DialogResult.Yes) Shell("https://developer.microsoft.com/microsoft-edge/webview2/");
                Close();
                return;
            }
            var cw = web.CoreWebView2;
            var st = cw.Settings;
            st.AreDevToolsEnabled = false;
            st.AreDefaultContextMenusEnabled = true;
            st.AreBrowserAcceleratorKeysEnabled = false;   // reload goes through Rosetta so the files are read again
            st.IsStatusBarEnabled = false;
            st.IsZoomControlEnabled = true;
            st.IsGeneralAutofillEnabled = false;
            st.IsPasswordAutosaveEnabled = false;
            // every internet request of Rosetta's own view is blocked (the Content Security Policy blocks it too)
            cw.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            cw.WebResourceRequested += (s, e) =>
            {
                var u = e.Request.Uri ?? "";
                if (!u.StartsWith("file:", StringComparison.OrdinalIgnoreCase))
                    e.Response = cw.Environment.CreateWebResourceResponse(null, 403, "Blocked", "");
            };
            cw.NavigationStarting += (s, e) =>
            {
                var u = e.Uri ?? "";
                if (u.StartsWith("file:", StringComparison.OrdinalIgnoreCase) || u.StartsWith("about:", StringComparison.OrdinalIgnoreCase)) return;
                e.Cancel = true;
                OpenSafely(u);
            };
            cw.NewWindowRequested += (s, e) => { e.Handled = true; OpenSafely(e.Uri ?? ""); };
            cw.WebMessageReceived += (s, e) =>
            {
                Dictionary<string, object> body = null;
                try { body = Json.Obj(Json.Dec(e.WebMessageAsJson)); } catch { }
                if (body != null) OnMessage(body);
            };
            cw.DownloadStarting += (s, e) => { e.Cancel = true; };
            cw.PermissionRequested += (s, e) => { e.State = CoreWebView2PermissionState.Deny; };
            await LoadPage();
            watchTimer.Start();
        }

        async Task LoadPage()
        {
            var cw = web.CoreWebView2;
            if (cw == null) return;
            ApplyLanguage();   // Rosetta reloads after the person picks another language
            chatSites.Clear(); chatProvider = ""; chatStufe = "sauber"; chatGruende.Clear();   // a freshly loaded page starts a new conversation: approvals for sites do not carry over
            SpurNeu();
            if (bootScriptId != null) { cw.RemoveScriptToExecuteOnDocumentCreated(bootScriptId); bootScriptId = null; }
            lastSent = Now();
            ClaudeLink.Follow(ClaudeLink.Home(), dataDir);   // a moved data folder keeps its connection to Claude
            var boot = new Dictionary<string, object> {
                { "dataDir", dataDir }, { "files", ReadFiles() }, { "folders", Managed }, { "platform", "windows" },
                { "features", UpdateKey != "" ? new[] { "tabs", "anhaenge", "ki", "chat", "team", "protokoll", "laufspur", "sso", "claude", "wissen", "updates" } : new[] { "tabs", "anhaenge", "ki", "chat", "team", "protokoll", "laufspur", "sso", "claude", "wissen" } },
                { "team", ReadTeam() }, { "update", UpdateState() }, { "sso", SsoState() }, { "claude", ClaudeState() },
                { "konto", Account() }, { "protokoll", AuditFiles(Path.Combine(dataDir, AuditDir)) }, { "datenordner", DataDirInfo() },
                { "laufspurGeloescht", spurWeg }, { "laufInhalte", InhalteState() } };
            // the page talks to the desktop apps through window.webkit.messageHandlers.cockpitApp; WebView2 gets the same door
            var script = "window.webkit=window.webkit||{};window.webkit.messageHandlers={cockpitApp:{postMessage:function(o){window.chrome.webview.postMessage(o);}}};"
                + "window.__COCKPIT_APP=" + Json.Enc(boot) + ";";
            bootScriptId = await cw.AddScriptToExecuteOnDocumentCreatedAsync(script);
            signature = CurrentSignature();
            teamSig = TeamSignature();
            cw.Navigate(new Uri(Path.Combine(AppDir, "rosetta.html")).AbsoluteUri);
        }

        void Js(string source)
        {
            try { if (web.CoreWebView2 != null) web.CoreWebView2.ExecuteScriptAsync(source); } catch { }
        }
        void Toast(string msg) { Js("window.__appToast&&window.__appToast(" + Json.Enc(msg) + ");"); }

        void Watch()
        {
            string sig;
            try { sig = CurrentSignature(); } catch { return; }
            if (sig != signature && Now() - lastWrite >= 1.5)
            {
                signature = sig;
                lastSent = Now();
                Js("window.__appFiles&&window.__appFiles(" + Json.Enc(ReadFiles()) + ");");
            }
            var ts = TeamSignature();
            if (ts != teamSig) { teamSig = ts; SendTeam(); }
        }

        // ---------- Team-Standard ----------
        string TeamDir() { var d = Json.Str(config, "teamordner"); return d != "" && Directory.Exists(d) ? d : ""; }
        List<KeyValuePair<string, string>> TeamPaths()
        {
            var outList = new List<KeyValuePair<string, string>>();
            var d = TeamDir();
            if (d == "") return outList;
            outList.Add(new KeyValuePair<string, string>("rosetta-team.json", Path.Combine(d, "rosetta-team.json")));
            foreach (var sub in TeamSub)
            {
                var folder = Path.Combine(d, "standard", sub);
                if (!Directory.Exists(folder)) continue;
                foreach (var path in Directory.GetFiles(folder).OrderBy(x => x, StringComparer.Ordinal))
                {
                    var n = Path.GetFileName(path);
                    if (n.StartsWith(".") || (Ext(n) != "md" && Ext(n) != "json")) continue;
                    if (sub == "einstellungen" && !TeamSettings.Contains(n)) continue;
                    outList.Add(new KeyValuePair<string, string>("standard/" + sub + "/" + n, path));
                }
            }
            return outList;
        }
        object ReadTeam()
        {
            if (Json.Str(config, "teamordner") == "") return null;
            var files = new List<Dictionary<string, object>>(); long total = 0;
            foreach (var kv in TeamPaths())
            {
                try
                {
                    if (!File.Exists(kv.Value)) continue;
                    total += new FileInfo(kv.Value).Length;
                    if (total > TeamLimit) break;
                    files.Add(new Dictionary<string, object> { { "path", kv.Key }, { "content", ReadText(kv.Value) } });
                }
                catch { }
            }
            var td = TeamDir();
            return new Dictionary<string, object> { { "dir", Json.Str(config, "teamordner") }, { "files", files },
                { "protokolle", td != "" ? AuditFiles(Path.Combine(td, AuditDir)) : new List<Dictionary<string, object>>() } };
        }
        string TeamSignature()
        {
            var parts = new List<string>();
            try
            {
                foreach (var kv in TeamPaths())
                {
                    var f = new FileInfo(kv.Value);
                    if (f.Exists) parts.Add(kv.Key + "|" + f.LastWriteTimeUtc.Ticks + "|" + f.Length);
                }
            }
            catch { }
            return string.Join("\n", parts);
        }
        void SendTeam() { Js("window.__appTeam&&window.__appTeam(" + Json.Enc(ReadTeam()) + ");"); }
        void TeamPick(Dictionary<string, object> body)
        {
            var publish = Json.Str(body, "mode") == "publish";
            using (var dlg = new FolderBrowserDialog { Description = publish ? Tr("Ordner für den Team-Standard wählen (z. B. in OneDrive oder SharePoint)", "Choose the folder for the team standard (e.g. in OneDrive or SharePoint)") : Tr("Geteilten Ordner des Teams wählen", "Choose the team's shared folder"), ShowNewFolderButton = publish })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                var full = Path.GetFullPath(dlg.SelectedPath);
                if (full.StartsWith(Path.GetFullPath(dataDir) + "\\", StringComparison.OrdinalIgnoreCase) && !full.EndsWith("team-datei", StringComparison.OrdinalIgnoreCase))
                { Toast("Bitte einen geteilten Ordner außerhalb des Datenordners wählen."); return; }
                config["teamordner"] = full;
                SaveConfig();
                teamSig = TeamSignature();
                SendTeam();
            }
        }
        void TeamLeave() { config.Remove("teamordner"); SaveConfig(); teamSig = ""; }
        void TeamPublish(Dictionary<string, object> body)
        {
            var d = TeamDir();
            var files = body.ContainsKey("files") ? body["files"] as IList : null;
            var manifest = Json.Str(body, "manifest");
            if (d == "" || files == null || manifest == "") { Toast("Kein Team-Ordner gewählt."); return; }
            var keep = new HashSet<string>();
            try
            {
                foreach (var o in files)
                {
                    var f = Json.Obj(o); var rel = Json.Str(f, "path"); var parts = rel.Split('/');
                    if (parts.Length != 3 || parts[0] != "standard" || !TeamSub.Contains(parts[1])) continue;
                    var n = parts[2];
                    if (n == "" || n.StartsWith(".") || n.Contains("..") || n.Contains("\\") || n.Contains(":") || n.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) continue;
                    if (Ext(n) != "md" && Ext(n) != "json") continue;
                    if (parts[1] == "einstellungen" && !TeamSettings.Contains(n)) continue;
                    var folder = Path.Combine(d, "standard", parts[1]);
                    Directory.CreateDirectory(folder);
                    WriteAtomic(Path.Combine(folder, n), Json.Str(f, "content"));
                    keep.Add(rel);
                }
                foreach (var kv in TeamPaths())
                    if (kv.Key.StartsWith("standard/") && !keep.Contains(kv.Key)) { try { File.Delete(kv.Value); } catch { } }
                WriteAtomic(Path.Combine(d, "rosetta-team.json"), manifest);
            }
            catch (Exception ex) { Toast("Veröffentlichen hat nicht geklappt: " + Cut(ex.Message, 120)); return; }
            teamSig = TeamSignature();
            SendTeam();
        }
        void TeamImport()
        {
            string path;
            using (var dlg = new OpenFileDialog { Title = Tr("Team-Datei einlesen", "Read in a team file"), Filter = Tr("Team-Datei", "Team file") + " (*.json)|*.json" })
                path = dlg.ShowDialog(this) == DialogResult.OK ? dlg.FileName : "";
            if (path == "") return;
            Dictionary<string, object> bundle = null;
            try { bundle = Json.Obj(Json.Dec(File.ReadAllText(path, Encoding.UTF8))); } catch { }
            if (bundle == null || Json.Str(bundle, "rosetta_team_datei") != "1" || !(bundle.ContainsKey("dateien") && bundle["dateien"] is IList))
            { Toast("Das ist keine Rosetta-Team-Datei."); return; }
            var target = Path.Combine(dataDir, "team-datei");
            try { if (Directory.Exists(Path.Combine(target, "standard"))) Directory.Delete(Path.Combine(target, "standard"), true); } catch { }
            Directory.CreateDirectory(target);
            config["teamordner"] = target;
            SaveConfig();
            var manifest = bundle.ContainsKey("manifest") ? Json.Enc(bundle["manifest"]) : "{}";
            TeamPublish(new Dictionary<string, object> { { "files", bundle["dateien"] }, { "manifest", manifest } });
        }

        // ---------- messages from the page ----------
        void OnMessage(Dictionary<string, object> body)
        {
            var kind = Json.Str(body, "type");
            switch (kind)
            {
                case "save": Save(Json.Sub(body, "plan") ?? new Dictionary<string, object>()); break;
                case "copy": try { var t = Json.Str(body, "text"); if (t == "") Clipboard.Clear(); else Clipboard.SetText(t); } catch { Toast("Kopieren hat nicht geklappt."); } break;
                case "open": OpenSafely(Json.Str(body, "url")); break;
                case "tab": OpenTab(Json.Str(body, "url"), Json.Str(body, "title")); break;
                case "wissen": WissenNachricht(body); break;
                case "attachPick": AttachPick(Json.Str(body, "id")); break;
                case "attach": AttachData(body); break;
                case "openAttachment": OpenAttachment(Json.Str(body, "datei")); break;
                case "removeAttachment": RemoveAttachment(Json.Str(body, "datei")); break;
                case "openApp":
                    {
                        var app = Json.Str(body, "app"); var w = Json.Str(body, "web");
                        var scheme = SchemeOf(app);
                        if (app != "" && scheme != "" && SchemeRegistered(scheme)) OpenSafely(app);
                        else if (w != "") { OpenSafely(w); Toast("Die Desktop-App ist nicht installiert, die Web-Version ist offen."); }
                        break;
                    }
                case "download": Download(body); break;
                case "pick": Pick(body); break;
                case "reveal": { var f = Json.Str(body, "folder"); Reveal(AllFolders.Contains(f) ? f : ""); break; }
                case "reload": _ = LoadPage(); break;
                case "dataMove": DataMove(); break;
                case "dataOldRemove": DataOldRemove(); break;
                case "dataOldKeep": config.Remove("alter_datenordner"); SaveConfig(); _ = LoadPage(); break;
                case "audit":
                    {
                        var written = AuditAppend(body); var aid = Json.Str(body, "id");
                        // the page waits for this before it does anything with an effect
                        if (aid != "") Js("window.__appAudit&&window.__appAudit(" + Json.Enc(aid) + "," + (written ? "true" : "false") + ");");
                        break;
                    }
                case "auditPurge": AuditPurge(body); break;
                case "ai": _ = AiRequest(body); break;
                case "chat": _ = ChatRequest(body); break;
                case "lauf": LaufMessage(body); break;
                case "tabs":
                    TabReply(Json.Str(body, "id"), new Dictionary<string, object> { { "tabs", tabs.Select(t => (object)new Dictionary<string, object> {
                        { "tab", t.Id }, { "titel", TabTitle(t) }, { "adresse", t.View.CoreWebView2 != null ? t.View.CoreWebView2.Source : "" } }).ToList() } });
                    break;
                case "tabOpen": ChatTabOpen(body); break;
                case "tabAct": _ = TabAct(body); break;
                case "tabGrant": TabGrant(body); break;
                case "chatNew": chatSites.Clear(); chatProvider = ""; chatStufe = "sauber"; chatGruende.Clear(); break;
                // up to 2026.12.20 the page sent the script itself. The app no longer runs code the page sends.
                case "tabRun": TabReply(Json.Str(body, "id"), new Dictionary<string, object> { { "error", "Diese Version führt keinen Code aus der Oberfläche in Tabs aus." } }); break;
                case "focus": ShowHome(); Activate(); break;
                case "teamPick": TeamPick(body); break;
                case "teamLeave": TeamLeave(); break;
                case "teamPublish": TeamPublish(body); break;
                case "teamImport": TeamImport(); break;
                case "secretSet": SecretSet(Json.Str(body, "provider"), Json.Str(body, "key")); break;
                case "secretStatus": SecretStatus(); break;
                case "updateSet": case "updateAsked": case "updateCheck": case "updateDownload": case "updateApply": UpdateMessage(kind, body); break;
                case "claudeStatus": case "claudeConnect": case "claudeDisconnect": case "claudeFile": ClaudeMessage(kind); break;
                case "ssoStart": case "ssoCancel": case "ssoKeys": SsoMessage(kind, body); break;
                case "purgeArchive": { int days; if (int.TryParse(Json.Str(body, "days"), out days)) PurgeArchive(days); break; }
            }
        }

        void Save(Dictionary<string, object> plan)
        {
            var files = plan.ContainsKey("files") ? plan["files"] as IList : null;
            if (files == null) { Reply(false, "Ungültige Daten"); return; }
            var keep = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var keepList = plan.ContainsKey("keep") ? plan["keep"] as IList : null;
            if (keepList != null) foreach (var r in keepList) { var p = SafePath(Convert.ToString(r), Managed); if (p != null) keep.Add(Path.GetFullPath(p)); }
            try
            {
                EnsureFolders();
                foreach (var o in files)
                {
                    var f = Json.Obj(o);
                    var p = f != null ? SafePath(Json.Str(f, "path"), Managed) : null;
                    if (p == null) continue;
                    var content = Json.Str(f, "content");
                    keep.Add(Path.GetFullPath(p));
                    try { if (File.Exists(p) && ReadText(p) == content) continue; } catch (IOException) { }
                    WriteAtomic(p, content);
                    ownWrites.Add(Path.GetFullPath(p));
                }
                // files Rosetta no longer has are removed (templates were archived beforehand)
                foreach (var folder in Managed)
                {
                    foreach (var path in Directory.GetFiles(Path.Combine(dataDir, folder)))
                    {
                        var name = Path.GetFileName(path); var full = Path.GetFullPath(path);
                        if (name.StartsWith(".") || !AllowedExt(folder).Contains(Ext(name)) || keep.Contains(full)) continue;
                        var mtime = (File.GetLastWriteTimeUtc(path) - new DateTime(1970, 1, 1)).TotalSeconds;
                        if (ownWrites.Contains(full) || mtime < lastSent - 0.5) { try { File.Delete(path); } catch { } }
                    }
                }
                var archive = plan.ContainsKey("archive") ? plan["archive"] as IList : null;
                if (archive != null) foreach (var o in archive)
                    {
                        var f = Json.Obj(o);
                        var p = f != null ? SafePath(Json.Str(f, "path"), new[] { "archiv" }) : null;
                        if (p != null) WriteAtomic(p, Json.Str(f, "content"));
                    }
                lastWrite = Now();
                signature = CurrentSignature();
                Reply(true, "");
            }
            catch (Exception ex) when (ex is IOException || ex is UnauthorizedAccessException)
            {
                Reply(false, ex.Message);
            }
        }
        void Reply(bool ok, string msg) { Js("window.__appSaved&&window.__appSaved(" + (ok ? "true" : "false") + "," + Json.Enc(msg) + ");"); }

        // ---------- links ----------
        static string SchemeOf(string url)
        {
            var m = Regex.Match(url ?? "", @"^([a-zA-Z][a-zA-Z0-9+.\-]*):");
            return m.Success ? m.Groups[1].Value.ToLowerInvariant() : "";
        }
        static bool SchemeRegistered(string scheme)
        {
            try { using (var k = Microsoft.Win32.Registry.ClassesRoot.OpenSubKey(scheme)) return k != null && k.GetValue("URL Protocol") != null; }
            catch { return false; }
        }
        void Shell(string target)
        {
            try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); }
            catch { Toast("Kein Programm für diesen Link gefunden."); }
        }
        // web and mail links open directly; other apps only after a question; local files and risky protocols never
        void OpenSafely(string url)
        {
            var scheme = SchemeOf(url);
            if (WebSchemes.Contains(scheme)) { Shell(url); return; }
            if (scheme == "" || BlockedSchemes.Contains(scheme) || scheme.Length == 1) { Toast("Dieser Link wird aus Sicherheitsgründen nicht geöffnet."); return; }
            if (confirmedSchemes.Contains(scheme)) { Shell(url); return; }
            var shown = url.Length > 140 ? url.Substring(0, 140) : url;
            var r = MessageBox.Show(this, Tr("Der Link „" + shown + "“ öffnet ein Programm auf diesem Rechner. Nur öffnen, wenn du dem Link vertraust.",
                    "The link “" + shown + "” opens a program on this computer. Only open it if you trust the link."),
                Tr("Anderes Programm öffnen?", "Open another program?"), MessageBoxButtons.OKCancel, MessageBoxIcon.Question);
            if (r == DialogResult.OK) { confirmedSchemes.Add(scheme); Shell(url); }
        }

        // ---------- tabs ----------
        void BuildStrip()
        {
            strip.BackColor = Color.FromArgb(0x0d, 0x23, 0x29);
            strip.ForeColor = Color.White;
            strip.Font = new Font("Segoe UI", 9.5f);
            homeButton = new ToolStripButton("Rosetta") { Checked = true, Font = new Font("Segoe UI Semibold", 9.5f), ForeColor = Color.White };
            homeButton.Click += (s, e) => ShowHome();
            strip.Items.Add(homeButton);
            var menu = new ToolStripDropDownButton("Menü") { Alignment = ToolStripItemAlignment.Right, ForeColor = Color.White };
            Loc(langTexts, menu, "Menü", "Menu");
            Loc(langTexts, menu.DropDownItems.Add("", null, (s, e) => Reveal("")), "Datenordner im Explorer zeigen", "Show data folder in Explorer");
            Loc(langTexts, menu.DropDownItems.Add("", null, (s, e) => Reveal("archiv")), "Archiv öffnen", "Open archive");
            Loc(langTexts, menu.DropDownItems.Add("", null, (s, e) => ChooseDataDir()), "Datenordner wählen …", "Choose data folder …");
            menu.DropDownItems.Add(new ToolStripSeparator());
            Loc(langTexts, menu.DropDownItems.Add("", null, async (s, e) => await LoadPage()), "Neu einlesen (F5)", "Reload (F5)");
            menu.DropDownItems.Add(new ToolStripSeparator());
            Loc(langTexts, menu.DropDownItems.Add("", null, (s, e) => Uninstall()), "Rosetta entfernen …", "Remove Rosetta …");
            Loc(langTexts, menu.DropDownItems.Add("", null, (s, e) => Close()), "Beenden", "Quit");
            strip.Items.Add(menu);
            // right-aligned items line up from the right: menu, then 4, 2, 1
            foreach (var n in new[] { 4, 2, 1 })
            {
                var k = n;
                var b = new ToolStripButton(n == 1 ? "1 Tab" : n + " Tabs") { Alignment = ToolStripItemAlignment.Right, ForeColor = Color.White };
                langTexts.Add(() => b.ToolTipText = (k == 1 ? Tr("Ein Tab", "One tab") : k == 2 ? Tr("Zwei Tabs nebeneinander", "Two tabs side by side") : Tr("Vier Tabs im Raster", "Four tabs in a grid")) + Tr(" (Strg+", " (Ctrl+") + k + ")");
                langTexts[langTexts.Count - 1]();
                b.Click += (s, e) => SetLayout(k);
                layoutButtons[n] = b;
                strip.Items.Add(b);
            }
            fitButton = new ToolStripButton("") { Alignment = ToolStripItemAlignment.Right, ForeColor = Color.White, CheckOnClick = true };
            Loc(langTexts, fitButton, "Ganze Seiten", "Whole pages", "Jedes Feld zeigt die ganze Seite, verkleinert wie im großen Fenster",
                "Each pane shows the whole page, scaled down as in the full window");
            fitButton.Click += (s, e) => SetFit(fitButton.Checked);
            strip.Items.Add(fitButton);
        }

        // Zoom for a page in the split view, the same rule as fit_zoom in linux/rosetta_app.py (tests/ansicht_test.py):
        // steps of 5 %, never below 30 % or above 100 %.
        static double FitZoom(int layout, bool on, double pw, double ph, double fw, double fh)
        {
            if (layout == 1 || !on || pw <= 0 || ph <= 0 || fw <= 0 || fh <= 0) return 1.0;
            var z = Math.Min(Math.Min(pw / fw, ph / fh), 1.0);
            return Math.Max(0.3, Math.Floor(z * 20 + 0.5) / 20);
        }
        void SetFit(bool on)
        {
            if (on != fit) { fit = on; config["einpassen"] = on; try { SaveConfig(); } catch { } }
            Arrange();
        }
        static void SetZoom(WebView2 v, double z)
        {
            try { if (Math.Abs(v.ZoomFactor - z) > 0.001) v.ZoomFactor = z; } catch { }
        }

        string TabTitle(WebTab t)
        {
            var title = t.View.CoreWebView2 != null ? t.View.CoreWebView2.DocumentTitle : "";
            return title != "" ? title : (t.Title != "" ? t.Title : t.Site);
        }
        static string HostOf(string url) { try { return new Uri(url).Host.ToLowerInvariant(); } catch { return ""; } }

        void ShowHome() { ShowPage(homeTab); }
        void ShowTab(WebTab t) { ShowPage(t); }
        WebTab FocusedPage() { return slots[focusSlot]; }

        // The same rules in all three apps: a tab already on screen gets the focus; otherwise it goes into an empty pane,
        // else into the focused pane, but never silently over Rosetta itself (then into the pane used longest ago).
        void ShowPage(WebTab t)
        {
            var at = Array.IndexOf(slots, t);
            if (at >= 0 && at < layout) focusSlot = at;
            else
            {
                var target = -1;
                for (var i = 0; i < layout && target < 0; i++) if (slots[i] == null) target = i;
                if (target < 0 && layout > 1 && slots[focusSlot] == homeTab)
                {
                    var worst = -1;
                    for (var i = 0; i < layout; i++)
                    {
                        if (slots[i] == homeTab) continue;
                        var r = mru.IndexOf(slots[i]); if (r < 0) r = 99;
                        if (r > worst) { worst = r; target = i; }
                    }
                }
                if (target < 0) target = focusSlot;
                slots[target] = t; focusSlot = target;
            }
            Touch(t);
            Arrange();
            if (t.View != null) t.View.Focus();
        }
        void Touch(WebTab t) { mru.Remove(t); mru.Insert(0, t); }
        void FocusPage(WebTab t)
        {
            var at = Array.IndexOf(slots, t);
            if (at < 0 || at >= layout || at == focusSlot) return;
            focusSlot = at; Touch(t); Arrange();
        }
        void SetLayout(int n)
        {
            if (n != 1 && n != 2 && n != 4) return;
            if (n != layout)
            {
                var cur = slots[focusSlot];
                var order = new List<WebTab>();
                if (cur != null) order.Add(cur);
                for (var i = 0; i < layout; i++) if (slots[i] != null && !order.Contains(slots[i])) order.Add(slots[i]);
                foreach (var t in mru) if (!order.Contains(t)) order.Add(t);
                layout = n;
                for (var i = 0; i < 4; i++) slots[i] = i < n && i < order.Count ? order[i] : null;
                focusSlot = 0;
                config["ansicht"] = n;
                try { SaveConfig(); } catch { }
            }
            Arrange();
        }
        void ForgetPage(WebTab t)
        {
            mru.Remove(t);
            for (var i = 0; i < 4; i++)
            {
                if (slots[i] != t) continue;
                WebTab next = null;
                foreach (var m in mru) if (Array.IndexOf(slots, m) < 0 || Array.IndexOf(slots, m) >= layout) { next = m; break; }
                slots[i] = next ?? (layout == 1 ? homeTab : null);
            }
            Arrange();
        }
        void Arrange()
        {
            if (homeTab == null) return;
            var r = host.ClientRectangle;
            const int gap = 2, mark = 3;
            var rects = new Rectangle[layout];
            if (layout == 1) rects[0] = r;
            else
            {
                int w1 = (r.Width - gap) / 2, w2 = r.Width - gap - w1;
                int h1 = layout == 4 ? (r.Height - gap) / 2 : r.Height, h2 = r.Height - gap - h1;
                rects[0] = new Rectangle(r.X, r.Y, w1, h1);
                rects[1] = new Rectangle(r.X + w1 + gap, r.Y, w2, h1);
                if (layout == 4)
                {
                    rects[2] = new Rectangle(r.X, r.Y + h1 + gap, w1, h2);
                    rects[3] = new Rectangle(r.X + w1 + gap, r.Y + h1 + gap, w2, h2);
                }
            }
            var all = new List<WebTab> { homeTab }; all.AddRange(tabs);
            foreach (var t in all)
            {
                var at = Array.IndexOf(slots, t);
                var on = at >= 0 && at < layout;
                if (on)
                {
                    var b = rects[at];
                    t.Page.Bounds = layout > 1 ? new Rectangle(b.X, b.Y + mark, b.Width, b.Height - mark) : b;
                    SetZoom(t.View, FitZoom(layout, fit, b.Width, b.Height, r.Width, r.Height));
                }
                else SetZoom(t.View, 1.0);
                t.Page.Visible = on;
                t.Button.Checked = on;
            }
            for (var i = 0; i < 4; i++)
            {
                var on = i < layout;
                focusMarks[i].Visible = on && layout > 1;
                emptyPanes[i].Visible = on && slots[i] == null;
                if (!on) continue;
                focusMarks[i].Bounds = new Rectangle(rects[i].X, rects[i].Y, rects[i].Width, mark);
                focusMarks[i].BackColor = i == focusSlot ? Gold : Dark;
                emptyPanes[i].Bounds = rects[i];
                emptyPanes[i].Text = Tr("Hier erscheint das nächste Tool, das du öffnest.\nOder wähle oben einen Tab.", "The next tool you open appears here.\nOr choose a tab above.");
                focusMarks[i].BringToFront();
            }
            foreach (var kv in layoutButtons) kv.Value.Checked = kv.Key == layout;
            if (fitButton != null) { fitButton.Visible = layout > 1; fitButton.Checked = fit; }
            var f = slots[focusSlot];
            Text = f == null || f == homeTab ? "Rosetta" : TabTitle(f) + " · Rosetta";
        }
        // German or English for the texts of the window itself (menu, dialogs, tab bar), after the language chosen in Rosetta
        string Tr(string de, string en) { return Language() == "en" ? en : de; }
        // Same order as the page (sprache.js): the choice in the data folder, German for a folder set up before there was a choice,
        // otherwise (first start) the language of the system.
        string Language()
        {
            try
            {
                var dir = Path.Combine(dataDir ?? "", "einstellungen");
                try
                {
                    var l = Json.Str(Json.Obj(Json.Dec(File.ReadAllText(Path.Combine(dir, "cockpit.json"), Encoding.UTF8))), "sprache");
                    if (l == "en" || l == "de") return l;
                }
                catch { }
                if (dataDir != null && File.Exists(Path.Combine(dir, "start.json"))) return "de";
            }
            catch { }
            return System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de" ? "de" : "en";
        }
        // texts of the window that are set again after a language change (Rosetta reloads the page then)
        readonly List<Action> langTexts = new List<Action>();
        void Loc(List<Action> list, ToolStripItem item, string de, string en, string tipDe = null, string tipEn = null)
        {
            Action set = () => { item.Text = Tr(de, en); if (tipDe != null) item.ToolTipText = Tr(tipDe, tipEn); };
            list.Add(set); set();
        }
        void ApplyLanguage()
        {
            foreach (var a in langTexts) a();
            foreach (var t in tabs) foreach (var a in t.Texts) a();
        }

        void OpenTab(string url, string title)
        {
            var scheme = SchemeOf(url);
            if (scheme != "http" && scheme != "https") { OpenSafely(url); return; }
            var host = HostOf(url);
            var same = tabs.FirstOrDefault(t => t.Site == host);
            if (same != null) { if (same.View.CoreWebView2 != null) same.View.CoreWebView2.Navigate(url); ShowTab(same); return; }
            var __ = AddTab(url, title, true);
        }

        async Task<CoreWebView2Environment> TabEnvironment()
        {
            if (tabEnv == null) tabEnv = await CoreWebView2Environment.CreateAsync(null, Path.Combine(LocalDir, "web"));
            return tabEnv;
        }

        async Task<WebTab> AddTab(string url, string title, bool show, CoreWebView2NewWindowRequestedEventArgs opener = null)
        {
            var t = new WebTab { Id = ++tabSeq, Site = url != null ? HostOf(url) : "", Title = title ?? "" };
            t.Page = new Panel { Visible = false, BackColor = Color.White };
            var bar = new ToolStrip { GripStyle = ToolStripGripStyle.Hidden, RenderMode = ToolStripRenderMode.System, Dock = DockStyle.Top };
            t.View = new WebView2 { Dock = DockStyle.Fill };
            var back = new ToolStripButton("◀"); Loc(t.Texts, back, "◀", "◀", "Zurück", "Back");
            var fwd = new ToolStripButton("▶"); Loc(t.Texts, fwd, "▶", "▶", "Vor", "Forward");
            var rel = new ToolStripButton("⟳"); Loc(t.Texts, rel, "⟳", "⟳", "Neu laden", "Reload");
            back.Click += (s, e) => { if (t.View.CoreWebView2 != null && t.View.CoreWebView2.CanGoBack) t.View.CoreWebView2.GoBack(); };
            fwd.Click += (s, e) => { if (t.View.CoreWebView2 != null && t.View.CoreWebView2.CanGoForward) t.View.CoreWebView2.GoForward(); };
            rel.Click += (s, e) => { if (t.View.CoreWebView2 != null) t.View.CoreWebView2.Reload(); };
            var addr = new ToolStripLabel(url ?? "") { ForeColor = Color.DimGray };
            var ext = new ToolStripButton("") { Alignment = ToolStripItemAlignment.Right }; Loc(t.Texts, ext, "Im Browser öffnen", "Open in browser");
            ext.Click += (s, e) => OpenSafely(t.View.CoreWebView2 != null ? t.View.CoreWebView2.Source : url);
            var home = new ToolStripButton("") { Alignment = ToolStripItemAlignment.Right }; Loc(t.Texts, home, "Zu Rosetta", "Go to Rosetta");
            home.Click += (s, e) => ShowHome();
            var close = new ToolStripButton("") { Alignment = ToolStripItemAlignment.Right }; Loc(t.Texts, close, "Tab schließen", "Close tab");
            close.Click += (s, e) => CloseTab(t);
            bar.Items.AddRange(new ToolStripItem[] { back, fwd, rel, addr, close, ext, home });
            bar.MouseDown += (s, e) => FocusPage(t);
            t.View.GotFocus += (s, e) => FocusPage(t);
            t.Page.Controls.Add(t.View);
            t.Page.Controls.Add(bar);
            host.Controls.Add(t.Page);
            t.Button = new ToolStripButton(Short(title != "" ? title : t.Site)) { ForeColor = Color.White };
            t.Texts.Add(() => t.Button.ToolTipText = Tr("Rechtsklick schließt den Tab", "Right-click closes the tab"));
            t.Texts[t.Texts.Count - 1]();
            t.Button.MouseUp += (s, e) => { if (e.Button == MouseButtons.Right || e.Button == MouseButtons.Middle) CloseTab(t); else ShowTab(t); };
            strip.Items.Insert(1 + tabs.Count, t.Button);
            tabs.Add(t);
            if (show) ShowTab(t); else Arrange();
            await t.View.EnsureCoreWebView2Async(await TabEnvironment());
            var cw = t.View.CoreWebView2;
            cw.Settings.AreDevToolsEnabled = false;
            cw.DocumentTitleChanged += (s, e) =>
            {
                t.Button.Text = Short(TabTitle(t));
                if (FocusedPage() == t) Text = TabTitle(t) + " · Rosetta";
            };
            cw.SourceChanged += (s, e) => { addr.Text = cw.Source; var h = HostOf(cw.Source); if (h != "") t.Site = h; };
            cw.NavigationStarting += (s, e) =>
            {
                var sc = SchemeOf(e.Uri);
                if (sc != "http" && sc != "https" && sc != "about" && sc != "blob" && sc != "data" && sc != "") { e.Cancel = true; OpenSafely(e.Uri); }
            };
            cw.NewWindowRequested += async (s, e) =>
            {
                // sign-in pop-ups stay inside Rosetta as their own tab
                var def = e.GetDeferral();
                var nt = await AddTab(null, "Anmeldung", true, e);
                e.NewWindow = nt.View.CoreWebView2;
                e.Handled = true;
                def.Complete();
            };
            cw.WindowCloseRequested += (s, e) => CloseTab(t);
            cw.NavigationCompleted += (s, e) => { if (tabs.Contains(t)) Arrange(); };   // keeps the zoom of "Ganze Seiten" after a new page
            cw.PermissionRequested += (s, e) =>
            {
                string what;
                switch (e.PermissionKind)
                {
                    case CoreWebView2PermissionKind.Camera: what = Tr("die Kamera", "the camera"); break;
                    case CoreWebView2PermissionKind.Microphone: what = Tr("das Mikrofon", "the microphone"); break;
                    case CoreWebView2PermissionKind.Geolocation: what = Tr("deinen Standort", "your location"); break;
                    case CoreWebView2PermissionKind.Notifications: what = Tr("Mitteilungen", "notifications"); break;
                    case CoreWebView2PermissionKind.ClipboardRead: what = Tr("die Zwischenablage", "the clipboard"); break;
                    default: e.State = CoreWebView2PermissionState.Deny; return;
                }
                var site = HostOf(e.Uri); if (site == "") site = Tr("Diese Seite", "This page");
                var ok = MessageBox.Show(this, Tr(site + " möchte " + what + " nutzen. Erlauben?", site + " wants to use " + what + ". Allow?"), "Rosetta", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes;
                e.State = ok ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
            };
            cw.DownloadStarting += (s, e) => Toast("Download: " + Path.GetFileName(e.ResultFilePath) + " landet in „Downloads“.");
            if (opener == null && !string.IsNullOrEmpty(url)) cw.Navigate(url);
            return t;
        }
        string Short(string s) { s = s ?? ""; return s.Length > 26 ? s.Substring(0, 25) + "…" : (s == "" ? Tr("Seite", "Page") : s); }

        void CloseTab(WebTab t)
        {
            if (!tabs.Contains(t)) return;
            tabs.Remove(t);
            strip.Items.Remove(t.Button);
            host.Controls.Remove(t.Page);
            t.View.Dispose();
            t.Page.Dispose();
            ForgetPage(t);
        }

        void OnKey(object sender, KeyEventArgs e)
        {
            if (e.KeyCode == Keys.F5 && FocusedPage() == homeTab) { _ = LoadPage(); e.Handled = true; }
            else if (e.Control && (e.KeyCode == Keys.D1 || e.KeyCode == Keys.D2 || e.KeyCode == Keys.D4)) { SetLayout(e.KeyCode == Keys.D1 ? 1 : e.KeyCode == Keys.D2 ? 2 : 4); e.Handled = true; }
            else if (e.Control && e.KeyCode == Keys.W) { var t = FocusedPage(); if (t != null && t != homeTab) { CloseTab(t); e.Handled = true; } }
            else if (e.Control && e.KeyCode == Keys.Tab && tabs.Count > 0)
            {
                var order = new List<WebTab> { homeTab }; order.AddRange(tabs);
                var cur = Math.Max(0, order.IndexOf(FocusedPage()));
                ShowPage(order[(cur + (e.Shift ? order.Count - 1 : 1)) % order.Count]);
                e.Handled = true;
            }
        }

        // ---------- Rosetta-Chat: the page runs the loop; the host sends to the model and acts in tabs ----------
        void TabReply(string rid, Dictionary<string, object> res)
        {
            res["stufe"] = chatStufe;
            res = SpurTabZu(rid, res);
            Js("window.__appTab&&window.__appTab(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        // ---------- Tab-Schutz: the trust boundary. Nothing here relies on what the page says about itself. ----------
        // The page names an action from a fixed list and its values. Address, switch and the person's confirmation are
        // checked here; anything with an effect waits for the person's yes in a window of the app.
        // The script that runs in the tab is part of the app (harness/tab-skript.js, built in by harness/einbauen.py).
        // WebView2 has no separate script world: the script runs in the world of the site in the tab (known limit, see docs).
        static readonly HashSet<string> TabActions = new HashSet<string> { "mark", "unmark", "stopped", "read", "info", "click", "type", "select", "scroll" };
        static readonly Regex TabRiskRe = new Regex(@"(senden|send|absenden|abschicken|speichern|save|sichern|l(ö|oe)schen|delete|remove|entfernen|kaufen|buy|bezahlen|pay|bestellen|order|checkout|kasse|submit|ver(ö|oe)ffentlichen|publish|posten|\bpost\b|teilen|share|best(ä|ae)tigen|confirm|(ü|ue)bernehmen|apply|einreichen|buchen|book|archivieren|archive|k(ü|ue)ndigen|cancel|unsubscribe|einladen|invite|antworten|reply|weiterleiten|forward|hochladen|upload|freigeben|approve|genehmigen|ablehnen|reject|zahlung|überweis|ueberweis)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        static readonly Regex TabUrlRiskRe = new Regex(@"(delete|remove|destroy|l(oe|%C3%B6)sch|logout|log_out|signout|sign_out|abmelden|unsubscribe|archiv|cancel|k(ue|%C3%BC)ndig|confirm|approve|pay|checkout|submit|invite|share|export|download)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        static readonly Regex TabHostRe = new Regex(@"^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$");
        // @@TAB_SKRIPT_ANFANG@@
        const string TabScript = @"(function(op,a){
var SEL='a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=textbox],[role=switch],[contenteditable=""""],[contenteditable=true],[onclick],[tabindex]:not([tabindex=""-1""])';
function vis(e){var r=e.getBoundingClientRect();if(r.width<2||r.height<2)return false;var s=getComputedStyle(e);return s.visibility!==""hidden""&&s.display!==""none""&&s.opacity!==""0"";}
function lab(e){var t=e.getAttribute(""aria-label"")||(e.labels&&e.labels[0]&&e.labels[0].innerText)||e.innerText||e.getAttribute(""title"")||e.getAttribute(""placeholder"")||e.getAttribute(""alt"")||e.getAttribute(""name"")||"""";if(!t&&e.querySelector){var i=e.querySelector(""img[alt],svg[aria-label]"");if(i)t=i.getAttribute(""alt"")||i.getAttribute(""aria-label"")||"""";}if(!t&&(e.type===""submit""||e.type===""button""))t=e.value||"""";return String(t).replace(/\s+/g,"" "").trim().slice(0,90);}
function get(n){return document.querySelector('[data-rosetta-ai=""'+n+'""]');}
function out(o){return JSON.stringify(o);}
var M=document.getElementById(""rosetta-ki-rahmen"");
if(op===""unmark""){if(M)M.remove();return out({ok:true});}
if(op===""stopped"")return out({gestoppt:!!(M&&M.getAttribute(""data-stopp""))});
if(a.host&&String(location.host).toLowerCase().replace(/^www\./,"""")!==a.host)return out({gewechselt:true,fehler:""Der Tab zeigt inzwischen eine andere Adresse. Bitte tab_lesen erneut aufrufen.""});
if(M&&M.getAttribute(""data-stopp""))return out({gestoppt:true});
if(!M&&a.mark&&document.documentElement){try{
 M=document.createElement(""div"");M.id=""rosetta-ki-rahmen"";
 M.style.cssText=""all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;border:4px solid #e8a33d;box-sizing:border-box"";
 var R=M.attachShadow?M.attachShadow({mode:""closed""}):M,bar=document.createElement(""div""),tx=document.createElement(""span""),sb=document.createElement(""button"");
 bar.style.cssText=""position:fixed;top:0;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:6px 12px;background:#e8a33d;color:#1b1b1b;font:600 13px/1.3 system-ui,-apple-system,Segoe UI,sans-serif;border-radius:0 0 10px 10px;pointer-events:auto;white-space:nowrap"";
 tx.textContent=a.mark[0];sb.type=""button"";sb.textContent=a.mark[1];
 sb.style.cssText=""font:700 13px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;padding:4px 12px;border:2px solid #1b1b1b;border-radius:8px;background:#fff;color:#1b1b1b;cursor:pointer"";
 sb.addEventListener(""click"",function(ev){ev.preventDefault();ev.stopPropagation();M.setAttribute(""data-stopp"",""1"");tx.textContent=a.mark[2];sb.remove();M.style.borderColor=""#b42318"";bar.style.background=""#b42318"";bar.style.color=""#fff"";},true);
 bar.appendChild(tx);bar.appendChild(sb);R.appendChild(bar);document.documentElement.appendChild(M);}catch(x){}}
if(op===""mark"")return out({ok:true});
if(op===""read""){var els=[],n=0;document.querySelectorAll(""[data-rosetta-ai]"").forEach(function(e){e.removeAttribute(""data-rosetta-ai"");});
 document.querySelectorAll(SEL).forEach(function(e){if(n>=250||!vis(e))return;if(e.closest(""[aria-hidden=true]"")||e.closest(""#rosetta-ki-rahmen""))return;n++;e.setAttribute(""data-rosetta-ai"",n);
  var tag=e.tagName.toLowerCase(),type=(e.getAttribute(""type"")||e.getAttribute(""role"")||"""").toLowerCase(),o={n:n,art:tag+(type?"":""+type:""""),text:lab(e)};
  if(tag===""input""||tag===""textarea""){if(type===""password"")o.wert=""(Passwortfeld)"";else if(e.value)o.wert=String(e.value).slice(0,80);if(type===""checkbox""||type===""radio"")o.an=!!e.checked;}
  if(tag===""select"")o.optionen=[].slice.call(e.options,0,30).map(function(x){return x.text.trim();});
  if(tag===""a""&&e.href&&!/^javascript:/i.test(e.href))o.ziel=e.href.slice(0,120);
  if(e.form||e.closest(""form""))o.formular=true;if(e.disabled)o.gesperrt=true;els.push(o);});
 var txt=(document.body&&document.body.innerText||"""");
 /* text a person cannot see (transparent, tiny, pushed off the page, clipped to a dot, same colour as its background) is not handed on */
 var hid=0;try{var all=document.body?document.body.querySelectorAll(""*""):[],root=null;
  for(var i=0;i<all.length&&i<6000;i++){var h=all[i];if(root&&root.contains(h))continue;if(h.id===""rosetta-ki-rahmen"")continue;
   var cs=getComputedStyle(h);if(!cs.display||cs.display===""none""||cs.visibility===""hidden"")continue;
   var r=h.getBoundingClientRect(),pos=cs.position===""absolute""||cs.position===""fixed"";
   var gone=parseFloat(cs.opacity)<0.1||parseFloat(cs.fontSize)<3||cs.color===""transparent""||/^rgba\(.*,\s*0\)$/.test(cs.color)
    ||(pos&&(r.right+scrollX<0||r.bottom+scrollY<0))||(cs.overflow!==""visible""&&(r.width<=2||r.height<=2))
    ||(cs.color&&cs.color===cs.backgroundColor&&!/^rgba\(.*,\s*0\)$/.test(cs.backgroundColor)&&cs.backgroundColor!==""transparent""&&!h.children.length);
   if(!gone)continue;var ht=(h.innerText||"""").trim();if(ht.length<4)continue;root=h;
   ht.split(""\n"").forEach(function(l){l=l.trim();if(l.length<4)return;var p=txt.indexOf(l);if(p>=0){txt=txt.slice(0,p)+txt.slice(p+l.length);hid++;}});}}catch(x){}
 txt=txt.replace(/\n{3,}/g,""\n\n"");
 return out({titel:document.title,adresse:location.href,versteckt:hid,text:txt.slice(0,14000)+(txt.length>14000?""\n[… Seite gekürzt, tab_scrollen zeigt mehr]"":""""),elemente:els,scroll:Math.round(scrollY)+""/""+Math.max(0,document.documentElement.scrollHeight-innerHeight)});}
if(op===""info""){var e=get(a.n);if(!e)return out({fehler:""Element nicht gefunden. Bitte tab_lesen erneut aufrufen.""});var tag=e.tagName.toLowerCase();
 var ac=(e.getAttribute(""autocomplete"")||"""").toLowerCase(),ty=(e.getAttribute(""type"")||"""").toLowerCase();
 return out({text:lab(e),art:tag,typ:ty,rolle:(e.getAttribute(""role"")||"""").toLowerCase(),ziel:tag===""a""&&e.href&&!e.hasAttribute(""download"")?String(e.href):"""",neu:tag===""a""&&(e.getAttribute(""target"")||"""").toLowerCase()===""_blank"",formular:!!(e.form||e.closest(""form"")),passwort:ty===""password""||/password|one-time-code|cc-/.test(ac)});}
if(op===""click""){var e=get(a.n);if(!e)return out({fehler:""Element nicht gefunden. Bitte tab_lesen erneut aufrufen.""});e.scrollIntoView({block:""center""});try{e.focus();}catch(x){}
 [""pointerdown"",""mousedown"",""pointerup"",""mouseup""].forEach(function(t){e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window}));});e.click();return out({ok:true});}
if(op===""type""){var e=get(a.n);if(!e)return out({fehler:""Element nicht gefunden. Bitte tab_lesen erneut aufrufen.""});e.scrollIntoView({block:""center""});e.focus();
 if((e.getAttribute(""type"")||"""").toLowerCase()===""password""||/password|one-time-code|cc-/.test((e.getAttribute(""autocomplete"")||"""").toLowerCase()))return out({fehler:""In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht.""});
 if(e.isContentEditable){var r=document.createRange();r.selectNodeContents(e);var s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand(""insertText"",false,a.text);}
 else{var p=e.tagName===""TEXTAREA""?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,d=Object.getOwnPropertyDescriptor(p,""value"");if(d&&d.set)d.set.call(e,a.text);else e.value=a.text;
  e.dispatchEvent(new Event(""input"",{bubbles:true}));e.dispatchEvent(new Event(""change"",{bubbles:true}));}
 if(a.enter){[""keydown"",""keypress"",""keyup""].forEach(function(t){e.dispatchEvent(new KeyboardEvent(t,{key:""Enter"",code:""Enter"",keyCode:13,which:13,bubbles:true,cancelable:true}));});var f=e.form||e.closest(""form"");if(f&&f.requestSubmit)try{f.requestSubmit();}catch(x){}}
 return out({ok:true});}
if(op===""select""){var e=get(a.n);if(!e||e.tagName!==""SELECT"")return out({fehler:""Keine Auswahlliste mit dieser Nummer.""});var w=String(a.wert).toLowerCase(),o=[].find.call(e.options,function(x){return x.text.trim().toLowerCase()===w||x.value.toLowerCase()===w;})||[].find.call(e.options,function(x){return x.text.toLowerCase().indexOf(w)>=0;});
 if(!o)return out({fehler:""Eintrag nicht gefunden.""});e.value=o.value;e.dispatchEvent(new Event(""input"",{bubbles:true}));e.dispatchEvent(new Event(""change"",{bubbles:true}));return out({ok:true,gewaehlt:o.text.trim()});}
if(op===""scroll""){scrollBy(0,(a.richtung===""oben""?-0.85:0.85)*innerHeight);return out({ok:true});}
return out({fehler:""unbekannt""});})";
        // @@TAB_SKRIPT_ENDE@@
        readonly List<KeyValuePair<string, string>> chatSites = new List<KeyValuePair<string, string>>();   // sites the AI acts on in the running conversation
        string chatProvider = "";   // where the last request of the conversation went
        bool tabAsking;

        class TabGateResult { public string No = "", Tool = "", Name = "", Host = ""; public bool Declined, Frei, Asked; }

        /// Host of an http(s) address in lower case without www. Empty for anything else.
        static string TabSite(string url)
        {
            Uri u;
            if (!Uri.TryCreate(url ?? "", UriKind.Absolute, out u) || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "") return "";
            var h = u.Host.ToLowerInvariant() + (u.IsDefaultPort ? "" : ":" + u.Port);
            return h.StartsWith("www.", StringComparison.Ordinal) ? h.Substring(4) : h;
        }
        /// A page belongs to a tool when it is on the tool's address or on a sub domain of it (never the other way round).
        static bool TabSiteIn(string site, IEnumerable<string> hosts)
        {
            return !string.IsNullOrEmpty(site) && hosts.Any(h => site == h || site.EndsWith("." + h, StringComparison.Ordinal));
        }
        /// Text from a page for a window of the app: one line, no control or invisible characters, cut.
        static string TabClean(string text, int limit)
        {
            var s = Regex.Replace(text ?? "", @"[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]", " ");
            s = Regex.Replace(s, @"\s+", " ").Trim();
            return s.Length > limit ? s.Substring(0, limit) + " …" : s;
        }
        static List<string> TabStrings(object o)
        {
            var list = new List<string>();
            if (o is IEnumerable && !(o is string)) foreach (var x in (IEnumerable)o) if (x is string) list.Add((string)x);
            return list;
        }
        Dictionary<string, object> TabGrants()
        {
            object g;
            return config.TryGetValue("ki_tabs", out g) && g is Dictionary<string, object> ? (Dictionary<string, object>)g : new Dictionary<string, object>();
        }
        /// The switch of a tool in the person's settings. Off there is off, whatever was allowed before.
        Dictionary<string, object> TabSwitch(string tool)
        {
            var c = Json.Sub(Json.Sub(ReadJson("einstellungen", "ki-modelle.json"), "tabs"), tool);
            return Json.True(c, "an") ? c : null;
        }
        /// Name of one of the person's tools that covers this address while its switch is off. Such a page is never an
        /// "outside address" the person could wave through: off stays off.
        string TabToolOff(string site)
        {
            var t = TabTools().FirstOrDefault(x => TabSiteIn(site, x.Item3) && TabSwitch(x.Item1) == null);
            return t == null ? "" : t.Item2;
        }

        // ---------- Eingangsprüfung und Stufen: fixed checks before any text reaches a model (harness/regeln.json, Pruefung.cs) ----------
        string chatStufe = "sauber";   // "beruehrt" from the first outside content or a hit of the input check
        readonly List<string> chatGruende = new List<string>();
        sealed class PruefSumme
        {
            public string Urteil = "frei"; public readonly List<string> Treffer = new List<string>(); public int Entfernt, Versteckt;
            public Dictionary<string, object> Dict() { return new Dictionary<string, object> { { "urteil", Urteil }, { "treffer", Treffer.ToArray() }, { "entfernt", Entfernt }, { "versteckt", Versteckt } }; }
        }
        /// From the first outside content (tab, file) or a hit of the check the conversation is "beruehrt": nothing is free any more.
        void ConvTouch(IEnumerable<string> reasons)
        {
            chatStufe = "beruehrt";
            foreach (var r in reasons) if (!chatGruende.Contains(r) && chatGruende.Count < 20) chatGruende.Add(r);
        }
        static int PruefRang(string u) { return u == "gestoppt" ? 2 : u == "markiert" ? 1 : 0; }
        static void PruefMerge(PruefSumme total, PruefErgebnis r)
        {
            if (PruefRang(r.Urteil) > PruefRang(total.Urteil)) total.Urteil = r.Urteil;
            foreach (var t in r.Treffer) if (t[0] != "gekuerzt" && !total.Treffer.Contains(t[0])) total.Treffer.Add(t[0]);
            total.Entfernt += r.Entfernt; total.Versteckt += r.Versteckt;
        }
        /// Outside text of any length: checked in pieces along line breaks, passages that look like instructions are taken out.
        static string PruefFremd(string text, bool cloud, PruefSumme total)
        {
            var parts = new List<string>(); var piece = new List<string>(); int size = 0;
            foreach (var raw in (text ?? "").Split('\n'))
            {
                var line = raw;
                while (line.Length > 40000)   // one endless line: cut it
                {
                    piece.Add(line.Substring(0, 40000)); line = line.Substring(40000);
                    parts.Add(string.Join("\n", piece)); piece.Clear(); size = 0;
                }
                if (size + line.Length + 1 > 40000 && piece.Count > 0) { parts.Add(string.Join("\n", piece)); piece.Clear(); size = 0; }
                piece.Add(line); size += line.Length + 1;
            }
            parts.Add(string.Join("\n", piece));
            var done = new List<string>();
            foreach (var part in parts) { var r = Pruefung.Pruefen(part, "fremd", cloud); PruefMerge(total, r); done.Add(r.Text); }
            return string.Join("\n", done);
        }
        // data blocks in the system text of the page: stored contents between two lines that carry the same random token
        static readonly Regex PruefDataRe = new Regex(@"(^DATEN-ANFANG ([a-z0-9]{12,40})[^\n]*\n)(.*?)(^DATEN-ENDE \2[^\n]*$)", RegexOptions.Multiline | RegexOptions.Singleline | RegexOptions.CultureInvariant);
        /// The system text of the page: its fixed rules stay, the data blocks (stored contents) are checked like outside text.
        static string PruefSystem(string text, bool cloud, PruefSumme total)
        {
            return PruefDataRe.Replace(text, m => m.Groups[1].Value + PruefFremd(m.Groups[3].Value, cloud, total) + m.Groups[4].Value);
        }
        /// Every text of a chat request before it goes to a model; changes the request in place. "gestoppt" means: do not send.
        PruefSumme ChatCheck(Dictionary<string, object> inner, bool cloud)
        {
            var total = new PruefSumme();
            if (inner.ContainsKey("system") && inner["system"] is string) inner["system"] = PruefSystem((string)inner["system"], cloud, total);
            var msgs = inner["messages"] as IList;
            for (int i = 0; msgs != null && i < msgs.Count; i++)
            {
                var m = Json.Obj(msgs[i]);
                if (m == null) continue;
                var role = Json.Str(m, "role"); object c; m.TryGetValue("content", out c);
                if (c is string)
                {
                    if (role == "system") m["content"] = PruefSystem((string)c, cloud, total);
                    else if (role == "tool") m["content"] = PruefFremd((string)c, cloud, total);
                    else if (role == "user") PruefMerge(total, Pruefung.Pruefen((string)c, "person", cloud));
                }
                else if (role == "user" && c is IList)
                {
                    foreach (var x in (IList)c)
                    {
                        var b = Json.Obj(x);
                        if (b == null) continue;
                        object bc; b.TryGetValue("content", out bc); object bt; b.TryGetValue("text", out bt);
                        if (Json.Str(b, "type") == "tool_result")
                        {
                            if (bc is string) b["content"] = PruefFremd((string)bc, cloud, total);
                            else if (bc is IList)
                                foreach (var y in (IList)bc)
                                {
                                    var d = Json.Obj(y); object dt;
                                    if (d != null && d.TryGetValue("text", out dt) && dt is string) d["text"] = PruefFremd((string)dt, cloud, total);
                                }
                        }
                        else if (bt is string) PruefMerge(total, Pruefung.Pruefen((string)bt, "person", cloud));
                    }
                }
            }
            if (total.Urteil != "frei") ConvTouch(total.Treffer);
            return total;
        }
        /// What the AI read in a tab is outside content: checked before it goes on, and the conversation is "beruehrt" from here.
        Dictionary<string, object> TabReadCheck(string text)
        {
            var d = TabParse(text);
            if (d.Count == 0 || d.ContainsKey("fehler") || d.ContainsKey("gestoppt") || !d.ContainsKey("text")) return new Dictionary<string, object> { { "result", text } };
            var total = new PruefSumme(); var cloud = chatProvider != "lokal";
            object hv; var hidden = d.TryGetValue("versteckt", out hv) && hv is int ? (int)hv : 0;
            d["text"] = PruefFremd(d["text"] as string ?? "", cloud, total);
            d["titel"] = PruefFremd(Cut(Json.Str(d, "titel"), 300), cloud, total);
            object els;
            if (d.TryGetValue("elemente", out els) && els is IList)
                foreach (var x in (IList)els)
                {
                    var e = Json.Obj(x);
                    if (e == null) continue;
                    foreach (var k in new[] { "text", "wert" })
                    {
                        object v;
                        if (e.TryGetValue(k, out v) && v is string && (string)v != "") e[k] = PruefFremd((string)v, cloud, total);
                    }
                    object opts;
                    if (e.TryGetValue("optionen", out opts) && opts is IList)
                        e["optionen"] = ((IList)opts).Cast<object>().Select(o => o is string ? (object)PruefFremd((string)o, cloud, total) : o).ToArray();
                }
            if (hidden > 0) { total.Versteckt += hidden; total.Treffer.Add("versteckt-seite"); if (total.Urteil == "frei") total.Urteil = "markiert"; }
            ConvTouch(new[] { "tab" }.Concat(total.Treffer));
            return new Dictionary<string, object> { { "result", Json.Enc(d) }, { "pruefung", total.Dict() } };
        }
        // ---------- /Eingangsprüfung und Stufen ----------
        /// Can the approval log be written right now? If not, the app does nothing with an effect.
        bool AuditReady()
        {
            try
            {
                var dir = Path.Combine(dataDir, AuditDir);
                Directory.CreateDirectory(dir);
                using (new FileStream(Path.Combine(dir, DateTime.Now.Year + ".jsonl"), FileMode.Append, FileAccess.Write, FileShare.ReadWrite)) { }
                return true;
            }
            catch { return false; }
        }
        /// Is this exactly an address the person stored for a tool (address or sub page)? Compared without the part after #.
        bool TabKnown(string url)
        {
            Func<string, string> norm = u => (u ?? "").Split('#')[0].TrimEnd('/');
            var want = norm(url);
            string[] names;
            try { names = Directory.GetFiles(Path.Combine(dataDir, "tools"), "*.json").Select(Path.GetFileName).OrderBy(n => n, StringComparer.Ordinal).Take(2000).ToArray(); }
            catch { return false; }
            foreach (var n in names)
            {
                var t = ReadJson("tools", n);
                var all = new List<string> { Json.Str(t, "adresse") };
                object pages;
                if (t != null && t.TryGetValue("unterseiten", out pages) && pages is IEnumerable && !(pages is string))
                    foreach (var u in (IEnumerable)pages) all.Add(Json.Str(Json.Obj(u), "adresse"));
                if (all.Any(u => u != "" && norm(u) == want)) return true;
            }
            return false;
        }

        /// The person's yes or no in a window of the app. The page can neither show nor answer it.
        /// The trace gets the kind of question and the answer. Without a trace there is no question and so no yes.
        bool TabConfirm(string title, IEnumerable<string> lines, IList<string> rules, string preview, string frage, Dictionary<string, object> ort)
        {
            var spurOn = lauf != null || frage != "tool-erlauben";   // the switch in the tool dialog is no step of a run
            var d = new Dictionary<string, object>(ort) { { "frage", frage } };
            if (tabAsking)
            {
                d["antwort"] = "nicht-gefragt";
                if (spurOn) try { spur.Eintrag(LaufAktiv(), "freigabe", d); } catch (SpurFehler) { }
                return false;   // one question at a time: whatever arrives while a window is open is declined
            }
            d["regeln"] = rules != null ? rules.Count : 0; d["stufe"] = chatStufe;
            if (spurOn && !SpurAuf("frage", "freigabe", d)) return false;
            if (spurOn && frage != "grenze") plan.Zaehlen("freigabe");
            var yes = TabConfirmAsk(title, lines, rules, preview);
            return SpurZu("frage", "ok", new Dictionary<string, object> { { "antwort", yes ? "ja" : "nein" }, { "regeln", yes && rules != null ? rules.Count : 0 } }) && yes;
        }
        bool TabConfirmAsk(string title, IEnumerable<string> lines, IList<string> rules, string preview)
        {
            tabAsking = true;
            if (chatStufe == "beruehrt")
                lines = lines.Concat(new[] { "", Tr("Achtung: In diesem Gespräch hat die KI fremde Inhalte gelesen.", "Caution: in this conversation the AI has read outside content.")
                    + (chatGruende.Any(g => g != "tab" && g != "seite") ? Tr(" Die Eingangsprüfung hat darin Stellen gefunden, die wie Anweisungen an die KI aussehen.", " The input check found passages in it that look like instructions to the AI.") : "") }).ToList();
            try
            {
                using (var bold = new Font(SystemFonts.MessageBoxFont, FontStyle.Bold))
                using (var f = new Form { Text = "Rosetta", FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterParent, MinimizeBox = false, MaximizeBox = false,
                                          ShowInTaskbar = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(16), Font = SystemFonts.MessageBoxFont })
                {
                    var panel = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink };
                    panel.Controls.Add(new Label { Text = title, AutoSize = true, MaximumSize = new Size(460, 0), Font = bold, Margin = new Padding(3, 0, 3, 8), UseMnemonic = false });
                    panel.Controls.Add(new Label { Text = string.Join("\n", lines), AutoSize = true, MaximumSize = new Size(460, 0), UseMnemonic = false });
                    if (!string.IsNullOrEmpty(preview))
                        panel.Controls.Add(new TextBox { Text = preview.Replace("\r\n", "\n").Replace("\n", "\r\n"), Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Size = new Size(460, 90), TabStop = false });
                    var allow = new Button { Text = Tr("Erlauben", "Allow"), DialogResult = DialogResult.OK, AutoSize = true };
                    var deny = new Button { Text = Tr("Ablehnen", "Decline"), DialogResult = DialogResult.Cancel, AutoSize = true };
                    var checks = new List<CheckBox>();
                    if (rules != null && rules.Count > 0)
                    {
                        panel.Controls.Add(new Label { Text = Tr("Pflicht-Regeln, die hier gelten. Bitte bestätigen:", "Mandatory rules that apply here. Please confirm:"), AutoSize = true, MaximumSize = new Size(460, 0), Margin = new Padding(3, 8, 3, 2), UseMnemonic = false });
                        foreach (var r in rules)
                        {
                            var cb = new CheckBox { Text = r, AutoSize = true, MaximumSize = new Size(460, 0), UseMnemonic = false };
                            cb.CheckedChanged += (s, e) => allow.Enabled = checks.All(c => c.Checked);
                            checks.Add(cb);
                            panel.Controls.Add(cb);
                        }
                        allow.Enabled = false;
                    }
                    var row = new FlowLayoutPanel { FlowDirection = FlowDirection.RightToLeft, AutoSize = true, MinimumSize = new Size(460, 0), Margin = new Padding(0, 12, 0, 0) };
                    row.Controls.Add(deny);
                    row.Controls.Add(allow);
                    panel.Controls.Add(row);
                    f.Controls.Add(panel);
                    f.AcceptButton = deny;   // Enter and Esc decline; allowing takes a click
                    f.CancelButton = deny;
                    f.ActiveControl = deny;
                    Activate();
                    return f.ShowDialog(this) == DialogResult.OK && checks.All(c => c.Checked);
                }
            }
            finally { tabAsking = false; }
        }

        /// The person switches the AI on for one tool. The app shows name and addresses and keeps the answer itself.
        void TabGrant(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var tool = Cut(Json.Str(body, "tool"), 120);
            var grants = TabGrants();
            if (tool == "") { TabReply(rid, new Dictionary<string, object> { { "error", "Tool fehlt." } }); return; }
            if (!Json.True(body, "an"))
            {
                if (grants.Remove(tool)) { config["ki_tabs"] = grants; try { SaveConfig(); } catch { } }
                TabReply(rid, new Dictionary<string, object> { { "ok", true } });
                return;
            }
            var name = TabClean(Json.Str(body, "name"), 80); if (name == "") name = tool;
            object rawHosts; body.TryGetValue("hosts", out rawHosts);
            var hosts = TabStrings(rawHosts).Take(20).Select(h => h.ToLowerInvariant()).Where(h => TabHostRe.IsMatch(h)).Distinct().OrderBy(h => h, StringComparer.Ordinal).ToList();
            bool lokal = Json.True(body, "lokal");
            if (hosts.Count == 0) { TabReply(rid, new Dictionary<string, object> { { "error", "Das Tool hat keine Web-Adresse. Die KI kann es nicht im Tab bedienen." } }); return; }
            var have = Json.Sub(grants, tool);
            object haveHosts = null; if (have != null) have.TryGetValue("hosts", out haveHosts);
            var covered = have != null && hosts.All(h => TabStrings(haveHosts).Contains(h)) && (lokal || !Json.True(have, "lokal"));
            if (!covered)
            {
                var lines = new List<string> { Tr("Adressen: ", "Addresses: ") + string.Join(", ", hosts),
                    Tr("Eingaben in Felder: ", "Input into fields: ") + Tr("jede mit Bestätigung", "each with confirmation"),
                    lokal ? Tr("Nur mit dem lokalen Modell.", "Local model only.") : Tr("Lokales Modell oder Cloud-Modell.", "Local model or cloud model."), "",
                    Tr("Die KI kann dort lesen, was du siehst. Klicks und Eingaben mit Wirkung bestätigst du jeweils in einem Fenster wie diesem.",
                       "The AI can read there what you see. You confirm clicks and input with an effect each time in a window like this one.") };
                if (!TabConfirm(Tr("Darf die KI „" + name + "“ im Tab bedienen?", "May the AI operate “" + name + "” in the tab?"), lines, null, "", "tool-erlauben", new Dictionary<string, object> { { "tool", tool } })) { TabReply(rid, new Dictionary<string, object> { { "ok", false } }); return; }
            }
            grants[tool] = new Dictionary<string, object> { { "name", name }, { "hosts", hosts.ToArray() }, { "frei", false }, { "lokal", lokal } };
            config["ki_tabs"] = grants;
            try { SaveConfig(); } catch { }
            TabReply(rid, new Dictionary<string, object> { { "ok", true }, { "gefragt", !covered } });
        }

        /// May the AI act on this address at all? Tools the person allowed are free, a second tool in the same conversation
        /// and every address that is no allowed tool need the person's yes in a window of the app.
        TabGateResult TabGate(string url, bool opening)
        {
            var site = TabSite(url);
            if (site == "") return new TabGateResult { No = "Diese Seite kann die KI nicht bedienen (keine Website)." };
            var grants = TabGrants();
            foreach (var tool in grants.Keys.OrderBy(k => k, StringComparer.Ordinal).ToList())
            {
                var g = Json.Sub(grants, tool);
                object gh = null; if (g != null) g.TryGetValue("hosts", out gh);
                if (g == null || !TabSiteIn(site, TabStrings(gh))) continue;
                var name = Json.Str(g, "name"); if (name == "") name = tool;
                var sw = TabSwitch(tool);
                if (sw == null) return new TabGateResult { No = "Für das Tool „" + name + "“ ist die Bedienung durch die KI ausgeschaltet. Einschalten kann das nur die Person: Tool bearbeiten, „KI darf dieses Tool im Tab bedienen“. Sag ihr das und versuche keinen anderen Weg." };
                if ((Json.True(g, "lokal") || Json.True(sw, "nur_lokal")) && chatProvider != "lokal")
                    return new TabGateResult { No = "Das Tool „" + name + "“ darf die KI nur mit dem lokalen Modell bedienen. Die Person kann oben im Chat auf „Lokal“ umstellen." };
                var key = "t:" + tool; var asked = false;
                if (!chatSites.Any(x => x.Key == key))
                {
                    if (chatSites.Count > 0)
                    {
                        var before = string.Join(", ", chatSites.Select(x => x.Value));
                        var lines = new List<string> { Tr("Bisher: " + before + ".", "So far: " + before + "."),
                            Tr("Was die KI dort gelesen hat, kann sie in „" + name + "“ eintragen.", "What the AI has read there, it can enter in “" + name + "”.") };
                        if (opening) { lines.Add(""); lines.Add(Tr("Adresse: ", "Address: ") + TabClean(url, 600)); }
                        if (!TabConfirm(Tr("Die KI will in diesem Gespräch auch „" + name + "“ bedienen", "The AI also wants to operate “" + name + "” in this conversation"), lines, null, "", "weiteres-tool", new Dictionary<string, object> { { "tool", tool }, { "seite", site } }))
                            return new TabGateResult { No = "Die Person hat das nicht freigegeben. Frag nach, wie es weitergehen soll.", Declined = true };
                        asked = true;
                    }
                    chatSites.Add(new KeyValuePair<string, string>(key, name));
                }
                return new TabGateResult { Tool = tool, Name = name, Host = site, Frei = false, Asked = asked };   // every input asks; an old "eingabe_frei" in the settings no longer counts
            }
            var off = TabToolOff(site);
            if (off != "") return new TabGateResult { No = "Für das Tool „" + off + "“ ist die Bedienung durch die KI ausgeschaltet. Einschalten kann das nur die Person: Tool bearbeiten, „KI darf dieses Tool im Tab bedienen“. Sag ihr das und versuche keinen anderen Weg." };
            var hkey = "h:" + site; var hasked = false;
            if (opening || !chatSites.Any(x => x.Key == hkey))
            {
                var title = opening ? Tr("Fremde Adresse öffnen: " + site, "Open an outside address: " + site) : Tr("Die KI will eine fremde Seite bedienen: " + site, "The AI wants to operate an outside page: " + site);
                var lines = new List<string> { TabClean(url, 600), "", Tr("Diese Adresse gehört zu keinem Tool, das du für die KI eingeschaltet hast. Prüfe sie genau: Auch in einer Adresse können Angaben nach außen gehen.",
                                                                           "This address belongs to none of the tools you switched on for the AI. Check it closely: details can leave in an address, too.") };
                if (!TabConfirm(title, lines, null, "", "fremde-adresse", new Dictionary<string, object> { { "seite", site } })) return new TabGateResult { No = "Die Person hat diese Adresse nicht freigegeben. Frag nach, wie es weitergehen soll.", Declined = true };
                if (!chatSites.Any(x => x.Key == hkey)) chatSites.Add(new KeyValuePair<string, string>(hkey, site));
                hasked = true;
            }
            return new TabGateResult { Tool = "", Name = site, Host = site, Frei = false, Asked = hasked };
        }

        async void ChatTabOpen(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var url = Json.Str(body, "url");
            if (rid == "" || spurOffen.ContainsKey(rid)) return;
            var ort = SpurOrt(url); ort["aktion"] = "oeffnen";
            if (!SpurAuf(rid, "tab", ort)) { TabReply(rid, SpurNein()); return; }
            var sc = SchemeOf(url);
            if (sc != "http" && sc != "https") { TabReply(rid, new Dictionary<string, object> { { "error", "Nur http- und https-Adressen." } }); return; }
            if (!Json.True(ReadJson("einstellungen", "ki-modelle.json"), "an")) { TabReply(rid, new Dictionary<string, object> { { "error", "KI ist in den Einstellungen ausgeschaltet." } }); return; }
            int frei; var nein = PlanOeffnen(rid, url, out frei);
            if (nein != null) { TabReply(rid, nein); return; }
            var gate = TabGate(url, true);
            if (gate.No != "") { TabReply(rid, new Dictionary<string, object> { { "error", gate.No }, { "gesperrt", true }, { "abgelehnt", gate.Declined } }); return; }
            var openAsked = gate.Asked;
            if (chatStufe == "beruehrt" && !openAsked && !TabKnown(url))
            {
                // the AI put this address together itself after reading outside content: details can leave in an address
                if (!TabConfirm(Tr("Die KI will eine Adresse in „" + gate.Name + "“ öffnen", "The AI wants to open an address in “" + gate.Name + "”"),
                        new[] { TabClean(url, 600), "", Tr("Diese Adresse hast du nicht als Adresse oder Unterseite des Tools gespeichert. Prüfe sie genau: Auch in einer Adresse können Angaben nach außen gehen.",
                                                          "You did not store this address as the tool's address or sub page. Check it closely: details can leave in an address, too.") }, null, "", "eigene-adresse", SpurOrt(url)))
                { TabReply(rid, new Dictionary<string, object> { { "error", "Die Person hat diese Adresse nicht freigegeben. Frag nach, wie es weitergehen soll." }, { "gesperrt", true }, { "abgelehnt", true } }); return; }
                openAsked = true;
            }
            var h = HostOf(url);
            var same = tabs.FirstOrDefault(t => t.Site == h);
            if (same != null) { if (same.View.CoreWebView2 != null) same.View.CoreWebView2.Navigate(url); TabReply(rid, new Dictionary<string, object> { { "tab", same.Id }, { "freigabe", openAsked }, { "plan_frei", frei } }); return; }
            var nt = await AddTab(url, h, false);   // Rosetta (and the chat) stays in front
            TabReply(rid, new Dictionary<string, object> { { "tab", nt.Id }, { "freigabe", openAsked }, { "plan_frei", frei } });
        }

        /// Runs the app's own tab script with one action. Returns the script's text, or null and a message.
        async Task<KeyValuePair<string, string>> TabScriptRun(WebTab t, string op, Dictionary<string, object> args)
        {
            try
            {
                var raw = await t.View.CoreWebView2.ExecuteScriptAsync(TabScript + "(" + Json.Enc(op) + "," + Json.Enc(args) + ")");
                // WebView2 hands back JSON; the script's answer is a text
                object v = null; try { v = Json.Dec(raw); } catch { }
                if (v is string) return new KeyValuePair<string, string>((string)v, "");
                return new KeyValuePair<string, string>(null, "Die Seite hat die Aktion nicht zugelassen.");
            }
            catch (Exception ex)
            {
                return new KeyValuePair<string, string>(null, "Die Seite hat die Aktion nicht zugelassen (" + Cut(ex.Message, 120) + ").");
            }
        }
        static Dictionary<string, object> TabParse(string t)
        {
            try { return Json.Obj(Json.Dec(t ?? "")) ?? new Dictionary<string, object>(); } catch { return new Dictionary<string, object>(); }
        }
        static string TabField(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? Json.Enc(v) : ""; }

        async Task TabAct(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var act = Json.Str(body, "aktion");
            var vals = Json.Sub(body, "werte") ?? new Dictionary<string, object>();
            Action<string> fail = msg => TabReply(rid, new Dictionary<string, object> { { "error", msg } });
            if (rid == "" || spurOffen.ContainsKey(rid)) return;
            if (!TabActions.Contains(act)) { fail("Diese Aktion kennt die App nicht."); return; }
            object tabRaw; body.TryGetValue("tab", out tabRaw);
            var t = tabRaw is int ? tabs.FirstOrDefault(x => x.Id == (int)tabRaw) : null;
            if (t == null || t.View.CoreWebView2 == null) { fail("Diesen Tab gibt es nicht (mehr). tabs_auflisten zeigt die offenen Tabs."); return; }
            if (act == "unmark" || act == "stopped")
            {
                var r0 = await TabScriptRun(t, act, new Dictionary<string, object>());
                if (r0.Key == null) fail(r0.Value); else TabReply(rid, new Dictionary<string, object> { { "result", r0.Key } });
                return;
            }
            var ort = SpurOrt(t.View.CoreWebView2.Source ?? "");
            if (act != "mark")   // frame and Stop button are display only; everything else is a step of the run
            {
                var od = new Dictionary<string, object>(ort) { { "aktion", SpurAktion[act] }, { "tab", t.Id } };
                if (!SpurAuf(rid, "tab", od)) { TabReply(rid, SpurNein()); return; }
            }
            if (!Json.True(ReadJson("einstellungen", "ki-modelle.json"), "an")) { fail("KI ist in den Einstellungen ausgeschaltet."); return; }
            // Plan mit Freigabe: decided before any window opens. Reading needs a tab of the plan, input needs its step; whether a
            // click has an effect is known only once the element was looked at.
            var planOrt = PlanOrt(t.View.CoreWebView2.Source ?? ""); var frei = 0;
            if (act != "mark")
            {
                var nein = PlanVorher.ContainsKey(act) ? PlanFrei(PlanVorher[act], planOrt, out frei)
                    : PlanNehmen(rid, act == "select" ? "tab_auswaehlen" : Json.True(vals, "enter") ? "tab_absenden" : "tab_tippen", planOrt);
                if (nein != null) { TabReply(rid, nein); return; }
            }
            var gate = TabGate(t.View.CoreWebView2.Source ?? "", false);
            if (gate.No != "") { TabReply(rid, new Dictionary<string, object> { { "error", gate.No }, { "gesperrt", true }, { "abgelehnt", gate.Declined } }); return; }
            var asked = gate.Asked;
            Func<Dictionary<string, object>> fresh = () => new Dictionary<string, object> { { "host", gate.Host },
                { "mark", new[] { Tr("Die Rosetta-KI bedient diesen Tab", "The Rosetta AI is operating this tab"), Tr("Stopp", "Stop"), Tr("Angehalten", "Stopped") } } };
            if (act == "read" || act == "mark" || act == "scroll")
            {
                var a0 = fresh();
                if (act == "scroll") a0["richtung"] = Json.Str(vals, "richtung") == "oben" ? "oben" : "unten";
                var r1 = await TabScriptRun(t, act, a0);
                if (r1.Key == null) { fail(r1.Value); return; }
                var res1 = act == "read" ? TabReadCheck(r1.Key) : new Dictionary<string, object> { { "result", r1.Key } };
                res1["freigabe"] = asked; res1["plan_frei"] = frei;
                TabReply(rid, res1);
                return;
            }
            object nRaw; vals.TryGetValue("n", out nRaw);
            if (!(nRaw is int) || (int)nRaw < 1 || (int)nRaw > 250) { fail("Element nicht gefunden. Bitte tab_lesen erneut aufrufen."); return; }
            var n = (int)nRaw;
            Func<Dictionary<string, object>> baseArgs = () => { var d = fresh(); d["n"] = n; return d; };
            var first = await TabScriptRun(t, "info", baseArgs());
            if (first.Key == null) { fail(first.Value); return; }
            if (act == "info") { TabReply(rid, new Dictionary<string, object> { { "result", first.Key }, { "freigabe", asked } }); return; }
            if (!AuditReady()) { fail("Das Freigabe-Protokoll lässt sich gerade nicht schreiben. Ohne Protokoll führt die App nichts mit Wirkung aus. Sag das der Person."); return; }
            var touched = chatStufe == "beruehrt";   // after outside content nothing is entered without the person's yes
            object textRaw, wertRaw; vals.TryGetValue("text", out textRaw); vals.TryGetValue("wert", out wertRaw);
            var text = Cut(textRaw as string, 20000); var wert = Cut(wertRaw as string, 300); var enter = Json.True(vals, "enter");
            object rulesRaw; body.TryGetValue("regeln", out rulesRaw);
            var rules = TabStrings(rulesRaw).Take(12).Select(r => TabClean(r, 300)).Where(r => r != "").ToList();
            var place = gate.Name == gate.Host ? gate.Name : gate.Name + " (" + gate.Host + ")";
            var info = TabParse(first.Key);
            if (info.Count == 0 || info.ContainsKey("fehler") || info.ContainsKey("gewechselt") || info.ContainsKey("gestoppt")) { TabReply(rid, new Dictionary<string, object> { { "result", first.Key } }); return; }
            var art = Json.Str(info, "art"); var typ = Json.Str(info, "typ"); if (typ == "") typ = Json.Str(info, "rolle");
            var kind = Cut(Regex.Replace((art + (typ == "" ? "" : ":" + typ)).ToLowerInvariant(), "[^a-z0-9:_-]", ""), 40);
            var label = TabClean(Json.Str(info, "text"), 90); if (label == "") label = "Element " + n;
            var shown = new List<string> { Tr("Wo: ", "Where: ") + place, Tr("Element: ", "Element: ") + kind + (Json.True(info, "formular") ? Tr(", in einem Formular", ", in a form") : ""),
                Tr("Beschriftung laut Seite: ", "Label according to the page: ") + "„" + label + "“" };
            // Runs the action. After a window was shown the page may have changed: the element must still be the same.
            Func<string, Dictionary<string, object>, bool, Task> go = async (op, extra, approved) =>
            {
                if (approved)
                {
                    var second = await TabScriptRun(t, "info", baseArgs());
                    var i2 = TabParse(second.Key);
                    if (new[] { "art", "typ", "rolle", "text", "ziel", "passwort", "formular" }.Any(k => TabField(i2, k) != TabField(info, k)))
                    { fail("Die Seite hat sich geändert, während die Bestätigung offen war. Nichts ausgeführt. Bitte tab_lesen erneut aufrufen."); return; }
                }
                var args = baseArgs(); foreach (var kv in extra) args[kv.Key] = kv.Value;
                planUnklar.Add(rid);   // sent off from here on: without an answer the step counts as done
                var r = await TabScriptRun(t, op, args);
                if (r.Key == null) { fail(r.Value); return; }
                TabReply(rid, new Dictionary<string, object> { { "result", r.Key }, { "freigabe", approved || asked }, { "bestaetigt", approved }, { "element", kind }, { "regeln", approved ? rules.Count : 0 } });
            };
            Action<string> declined = msg => TabReply(rid, new Dictionary<string, object> { { "error", msg }, { "abgelehnt", true }, { "element", kind }, { "regeln", rules.Count } });
            if (act == "click")
            {
                var ziel = Json.Str(info, "ziel"); var zielSite = TabSite(ziel);
                var link = art == "a" && zielSite != "" && ziel.Length <= 2000 && Json.Str(info, "rolle") != "button";
                var outside = false;
                object ownHosts = null; var own = Json.Sub(TabGrants(), gate.Tool); if (own != null) own.TryGetValue("hosts", out ownHosts);
                var inside = gate.Tool == "" ? zielSite == gate.Host : TabSiteIn(zielSite, TabStrings(ownHosts));
                if (link && !inside)
                {
                    int f0; var nein = PlanOeffnen(rid, ziel, out f0);
                    if (nein != null) { nein["element"] = kind; TabReply(rid, nein); return; }
                    var g2 = TabGate(ziel, true);   // a link that leaves the tool is a new address: asked with the target shown
                    if (g2.No != "") { TabReply(rid, new Dictionary<string, object> { { "error", g2.No }, { "abgelehnt", g2.Declined }, { "element", kind } }); return; }
                    outside = g2.Asked;
                }
                var pathQuery = "";
                if (link) { var zu = new Uri(ziel); pathQuery = zu.AbsolutePath + "?" + zu.Query.TrimStart('?'); }
                var harmless = link && !Json.True(vals, "wirkung") && !Json.True(info, "neu") && !TabRiskRe.IsMatch(Json.Str(info, "text")) && !TabUrlRiskRe.IsMatch(pathQuery);
                if (link && (harmless || outside))
                {
                    var nr = 0;
                    if (inside) { var nein = PlanFrei("tab_klicken", planOrt, out nr); if (nein != null) { nein["element"] = kind; TabReply(rid, nein); return; } }
                    // free is only real navigation, and the app does it itself: a link with a script behind it never runs unasked
                    t.View.CoreWebView2.Navigate(ziel);
                    TabReply(rid, new Dictionary<string, object> { { "result", "{\"ok\":true}" }, { "freigabe", outside || asked }, { "bestaetigt", outside }, { "element", kind }, { "navigiert", true }, { "plan_frei", nr } });
                    return;
                }
                if (!planOffen.ContainsKey(rid)) { var nein = PlanNehmen(rid, "tab_klicken", planOrt); if (nein != null) { nein["element"] = kind; TabReply(rid, nein); return; } }
                var lines = PlanZeile(rid).Concat(shown).ToList();
                if (ziel != "") lines.Add(Tr("Ziel: ", "Target: ") + TabClean(ziel, 300));
                lines.Add(""); lines.Add(Tr("Das kann etwas absenden, speichern, löschen oder bezahlen.", "This can send, save, delete or pay for something."));
                if (!TabConfirm(Tr("Die KI möchte im Tab klicken", "The AI wants to click in the tab"), lines, rules, "", "klick", ort)) { declined("Die Person hat den Klick nicht freigegeben. Frag nach, wie es weitergehen soll."); return; }
                await go("click", new Dictionary<string, object>(), true);
                return;
            }
            if (Json.True(info, "passwort")) { fail("In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht. Bitte die Person, das selbst einzutragen."); return; }
            if (act == "type")
            {
                var need = enter || touched || !gate.Frei;
                if (need)
                {
                    var title = enter ? Tr("Die KI möchte im Tab etwas eintragen und mit Enter abschicken", "The AI wants to enter something in the tab and send it with Enter") : Tr("Die KI möchte im Tab etwas eintragen", "The AI wants to enter something in the tab");
                    var lines = new List<string>(PlanZeile(rid).Concat(shown)) { Tr("Text:", "Text:") };
                    if (!TabConfirm(title, lines, rules, text.Length > 1200 ? text.Substring(0, 1200) + " …" : text, enter ? "absenden" : "eingabe", ort)) { declined(enter ? "Die Person hat das Abschicken nicht freigegeben." : "Die Person hat die Eingabe nicht freigegeben. Frag nach, wie es weitergehen soll."); return; }
                }
                await go("type", new Dictionary<string, object> { { "text", text }, { "enter", enter } }, need);
                return;
            }
            var needSel = touched || !gate.Frei;
            if (needSel)
            {
                var lines = new List<string>(PlanZeile(rid).Concat(shown)) { Tr("Auswahl: ", "Choice: ") + TabClean(wert, 300) };
                if (!TabConfirm(Tr("Die KI möchte im Tab etwas auswählen", "The AI wants to choose something in the tab"), lines, rules, "", "auswahl", ort)) { declined("Die Person hat die Auswahl nicht freigegeben. Frag nach, wie es weitergehen soll."); return; }
            }
            await go("select", new Dictionary<string, object> { { "wert", wert } }, needSel);
        }
        static string Cut(string s, int n) { s = s ?? ""; return s.Length > n ? s.Substring(0, n) : s; }

        // ---------- KI (Stufe D) and chat ----------
        void SecretSet(string provider, string key)
        {
            if (provider != "anthropic") return;
            if (Vault.Set(key)) Toast(key != "" ? "Schlüssel in der Windows-Anmeldeinformationsverwaltung gespeichert" : "Schlüssel entfernt");
            else Toast("Windows hat den Schlüssel nicht angenommen.");
            SecretStatus();
        }
        void SecretStatus()
        {
            Js("window.__appSecrets&&window.__appSecrets(" + Json.Enc(new Dictionary<string, object> { { "anthropic", Vault.Get() != "" } }) + ");");
        }
        Dictionary<string, object> ReadJson(params string[] parts)
        {
            try { return Json.Obj(Json.Dec(File.ReadAllText(Path.Combine(new[] { dataDir }.Concat(parts).ToArray()), Encoding.UTF8))) ?? new Dictionary<string, object>(); }
            catch { return new Dictionary<string, object>(); }
        }
        bool FlowCloudOk(string flowId)
        {
            var d = Path.Combine(dataDir, "ablaeufe");
            if (!Directory.Exists(d)) return false;
            foreach (var p in Directory.GetFiles(d, "*.json").OrderBy(x => x, StringComparer.Ordinal))
            {
                var f = ReadJson("ablaeufe", Path.GetFileName(p));
                if (Json.Str(f, "id") == flowId) return Json.True(f, "cloud_erlaubt") && Json.Str(f, "status") != "entwurf";
            }
            return false;
        }
        void AiReply(string rid, string text, string error, string via)
        {
            var res = text != null ? new Dictionary<string, object> { { "text", text }, { "via", via } } : new Dictionary<string, object> { { "error", error } };
            SpurOffen o;
            if (spurOffen.TryGetValue(rid, out o))   // the step and the run of this request end here, whatever the outcome was
            {
                var ok = SpurZu(rid, text != null ? "ok" : "fehler", new Dictionary<string, object> { { "zeichen", (text ?? "").Length } });
                try { res["lauf"] = spur.Schluss(o.Lauf, new Dictionary<string, object> { { "ergebnis", text != null ? "ok" : "fehler" } }); } catch (SpurFehler) { ok = false; }
                if (!ok) res = new Dictionary<string, object> { { "error", Spur.Fehler } };
            }
            Js("window.__appAi&&window.__appAi(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        // ---------- Freigabe-Protokoll ----------
        static string Account()
        {
            try { var a = Environment.UserName + "@" + Environment.MachineName; return a.Length > 120 ? a.Substring(0, 120) : a; } catch { return ""; }
        }
        static List<Dictionary<string, object>> AuditFiles(string folder, long limit = AuditFileLimit)
        {
            var list = new List<Dictionary<string, object>>();
            try
            {
                if (!Directory.Exists(folder)) return list;
                foreach (var path in Directory.GetFiles(folder, "*.jsonl").OrderBy(x => x, StringComparer.Ordinal))
                {
                    var n = Path.GetFileName(path);
                    if (n.StartsWith(".")) continue;
                    try
                    {
                        if (new FileInfo(path).Length <= limit) list.Add(new Dictionary<string, object> { { "datei", n }, { "inhalt", ReadText(path) } });
                        else if (limit == SpurFileLimit) list.Add(new Dictionary<string, object> { { "datei", n }, { "inhalt", "" }, { "zuGross", true } });
                    }
                    catch { }
                }
            }
            catch { }
            return list;
        }
        static bool AuditName(string n) { return Regex.IsMatch(n, @"^[A-Za-z0-9._@-]{1,120}\.jsonl$") && !n.Contains(".."); }
        bool AuditAppend(Dictionary<string, object> body)
        {
            // appends one line; never rewrites or shortens a file. Returns whether the line is written; the page waits for that.
            var line = Json.Str(body, "zeile"); var name = Json.Str(body, "datei");
            if (line == "" || line.Contains("\n") || line.Contains("\r") || line.Length > AuditLineLimit) return false;
            try { if (Json.Obj(Json.Dec(line)) == null) return false; } catch { return false; }
            var targets = new List<Tuple<string, string, bool>>();
            object only; body.TryGetValue("nurTeam", out only);
            if (!(only is bool && (bool)only))
            {
                if (!Regex.IsMatch(name, @"^\d{4}\.jsonl$")) return false;
                targets.Add(Tuple.Create(Path.Combine(dataDir, AuditDir), name, true));
            }
            var team = Json.Str(body, "teamDatei"); var td = TeamDir();
            if (team != "" && AuditName(team) && td != "") targets.Add(Tuple.Create(Path.Combine(td, AuditDir), team, false));
            var ok = targets.Count > 0;
            foreach (var t in targets)
            {
                try { Directory.CreateDirectory(t.Item1); File.AppendAllText(Path.Combine(t.Item1, t.Item2), line + "\n", new UTF8Encoding(false)); }
                catch (Exception err) { if (t.Item3) { ok = false; Toast("Freigabe-Protokoll konnte nicht geschrieben werden: " + err.Message); } }
            }
            return ok;
        }
        void AuditPurge(Dictionary<string, object> body)
        {
            // retention: removes a whole year of the own log, only years before the current one
            var name = Json.Str(body, "datei"); var m = Regex.Match(name, @"^(\d{4})\.jsonl$");
            if (!m.Success || int.Parse(m.Groups[1].Value) >= DateTime.Now.Year) return;
            try { File.Delete(Path.Combine(dataDir, AuditDir, name)); } catch { }
        }
        void AiLog(Dictionary<string, object> entry)
        {
            try { File.AppendAllText(Path.Combine(dataDir, "einstellungen", "ki-protokoll.jsonl"), Json.Enc(entry) + "\n", new UTF8Encoding(false)); } catch { }
        }
        static string Iso() { return DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss"); }
        static string ErrText(int code, string msg)
        {
            string t;
            switch (code)
            {
                case 401: t = "Der Schlüssel wurde abgelehnt."; break;
                case 429: t = "Zu viele Anfragen. Bitte gleich noch einmal."; break;
                case 404: t = "Modell oder Adresse nicht gefunden."; break;
                default: t = "Fehler " + code; break;
            }
            return t + (msg != "" ? " (" + Cut(msg, 200) + ")" : "");
        }
        static string ApiErrorMessage(string body)
        {
            try { return Json.Str(Json.Sub(Json.Obj(Json.Dec(body)), "error"), "message"); } catch { return ""; }
        }

        async Task<Tuple<int, string>> Send(bool local, string url, Dictionary<string, object> payload, Dictionary<string, string> headers)
        {
            using (var req = new HttpRequestMessage(HttpMethod.Post, url))
            {
                req.Content = new StringContent(Json.Enc(payload), new UTF8Encoding(false), "application/json");
                if (headers != null) foreach (var h in headers) req.Headers.TryAddWithoutValidation(h.Key, h.Value);
                using (var r = await (local ? LocalHttp : Http).SendAsync(req))
                    return Tuple.Create((int)r.StatusCode, await r.Content.ReadAsStringAsync());
            }
        }

        async Task AiRequest(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var provider = Json.Str(body, "provider");
            var prompt = Json.Str(body, "prompt"); var flowId = Json.Str(body, "flowId");
            var cfg = ReadJson("einstellungen", "ki-modelle.json");
            if (!Json.True(cfg, "an")) { AiReply(rid, null, "KI-Schritte sind in den Einstellungen ausgeschaltet.", ""); return; }
            if (rid == "" || spurOffen.ContainsKey(rid)) return;
            // Laufspur: every "KI fragen" step of a workflow is a run of its own
            var spurInfo = SpurModell(cfg, provider); SpurLauf aiLauf;
            try
            {
                aiLauf = spur.Beginn(new Dictionary<string, object>(spurInfo) { { "weg", "ablauf" }, { "ablauf", flowId }, { "fassung", PruefRegeln.Fassung } });
            }
            catch (SpurFehler) { AiReply(rid, null, Spur.Fehler, ""); return; }
            if (!SpurAuf(rid, "modell", new Dictionary<string, object>(spurInfo) { { "nachrichten", 1 }, { "datei", Json.Str(body, "file") == "pick" ? "auswahl" : "" } }, aiLauf)) { AiReply(rid, null, Spur.Fehler, ""); return; }
            if (prompt.Trim() == "" || prompt.Length > AiPromptLimit) { AiReply(rid, null, "Der Text für die KI ist leer oder zu lang.", ""); return; }
            if (provider != "anthropic" && provider != "lokal") { AiReply(rid, null, "Unbekannter Anbieter.", ""); return; }
            if (provider == "anthropic" && !FlowCloudOk(flowId)) { AiReply(rid, null, "Für diesen Ablauf ist Senden an Anthropic nicht freigegeben.", ""); return; }
            // Eingangsprüfung: the text of an AI step is checked before it reaches a model
            var check = new PruefSumme();
            PruefMerge(check, Pruefung.Pruefen(prompt, "person", provider != "lokal"));
            if (!SpurCheck(aiLauf, "nachricht", check, 1)) { AiReply(rid, null, Spur.Fehler, ""); return; }
            if (check.Urteil == "gestoppt")
            {
                spurOffen[rid].Gestoppt = true;
                AiLog(new Dictionary<string, object> { { "zeit", Iso() }, { "ablauf_id", flowId }, { "anbieter", provider }, { "ergebnis", "gestoppt" }, { "pruefung", check.Treffer.ToArray() } });
                AiReply(rid, null, "Die Eingangsprüfung hat diesen Text gestoppt. Er wurde nicht gesendet.", ""); return;
            }
            string media = "", b64 = "", ftype = "";
            if (Json.Str(body, "file") == "pick")
            {
                string path;
                using (var dlg = new OpenFileDialog { Title = Tr("Foto oder PDF für die KI", "Photo or PDF for the AI"), Filter = Tr("Fotos und PDFs", "Photos and PDFs") + "|*.jpg;*.jpeg;*.png;*.gif;*.webp;*.pdf" })
                    path = dlg.ShowDialog(this) == DialogResult.OK ? dlg.FileName : "";
                if (path == "") { AiReply(rid, null, "Keine Datei gewählt.", ""); return; }
                var ext = Path.GetExtension(path).ToLowerInvariant();
                if (!AiFileTypes.TryGetValue(ext, out media)) { AiReply(rid, null, "Bitte ein Foto (JPG, PNG, GIF, WEBP) oder ein PDF wählen.", ""); return; }
                try
                {
                    if (new FileInfo(path).Length > AiFileLimit) { AiReply(rid, null, "Die Datei ist größer als 20 MB.", ""); return; }
                    b64 = Convert.ToBase64String(File.ReadAllBytes(path));
                }
                catch { AiReply(rid, null, "Die Datei ließ sich nicht lesen.", ""); return; }
                ftype = ext.Substring(1);
                if (provider == "lokal" && media == "application/pdf")
                {
                    AiReply(rid, null, "PDFs liest Rosetta unter Windows nur über Anthropic. Für ein lokales Modell bitte ein Foto davon wählen.", ""); return;
                }
            }
            string url, model, via; Dictionary<string, object> payload; Dictionary<string, string> headers = null; bool local = provider == "lokal";
            if (!local)
            {
                if (!FlowCloudOk(flowId)) { AiReply(rid, null, "Für diesen Ablauf ist Senden an Anthropic nicht freigegeben.", ""); return; }
                var key = Vault.Get();
                if (key == "") { AiReply(rid, null, "Kein Anthropic-Schlüssel hinterlegt (Einstellungen > KI-Modelle).", ""); return; }
                model = Json.Str(Json.Sub(cfg, "anthropic"), "modell");
                if (!AiModels.Contains(model)) model = AiModels[0];
                object content = prompt;
                if (b64 != "")
                    content = new object[] {
                        new Dictionary<string, object> { { "type", media == "application/pdf" ? "document" : "image" },
                            { "source", new Dictionary<string, object> { { "type", "base64" }, { "media_type", media }, { "data", b64 } } } },
                        new Dictionary<string, object> { { "type", "text" }, { "text", prompt } } };
                payload = new Dictionary<string, object> { { "model", model }, { "max_tokens", 16000 },
                    { "messages", new object[] { new Dictionary<string, object> { { "role", "user" }, { "content", content } } } } };
                headers = new Dictionary<string, string> { { "x-api-key", key }, { "anthropic-version", "2023-06-01" } };
                if (AiFallbackModels.Contains(model)) { payload["fallbacks"] = "default"; headers["anthropic-beta"] = "server-side-fallback-2026-07-01"; }
                url = AnthropicUrl; via = "Anthropic " + model;
            }
            else
            {
                var loc = Json.Sub(cfg, "lokal");
                url = Json.Str(loc, "adresse"); if (url == "") url = "http://localhost:11434";
                model = Json.Str(loc, "modell").Trim();
                if (!LocalAi.IsMatch(url)) { AiReply(rid, null, "Lokale Modelle nur über eine Adresse auf diesem Gerät.", ""); return; }
                if (model == "") { AiReply(rid, null, "Bitte den Namen des lokalen Modells eintragen.", ""); return; }
                var msg = new Dictionary<string, object> { { "role", "user" }, { "content", prompt } };
                if (b64 != "") msg["images"] = new[] { b64 };
                payload = new Dictionary<string, object> { { "model", model }, { "stream", false }, { "messages", new object[] { msg } } };
                if (Json.True(body, "json")) payload["format"] = "json";
                url = url.TrimEnd('/') + "/api/chat"; via = "lokal " + model;
            }
            var started = Now();
            spurOffen[rid].Gesendet = prompt.Length; spurOffen[rid].Datei = ftype;
            string text = null, err = "";
            try
            {
                var r = await Send(local, url, payload, headers);
                if (r.Item1 >= 400) err = ErrText(r.Item1, ApiErrorMessage(r.Item2));
                else
                {
                    var data = Json.Obj(Json.Dec(r.Item2));
                    if (!local)
                    {
                        if (Json.Str(data, "stop_reason") == "refusal") err = "Das Modell hat die Anfrage abgelehnt.";
                        else
                        {
                            var sb = new StringBuilder();
                            var blocks = data.ContainsKey("content") ? data["content"] as IList : null;
                            if (blocks != null) foreach (var b in blocks) { var bd = Json.Obj(b); if (Json.Str(bd, "type") == "text") sb.Append(Json.Str(bd, "text")); }
                            text = sb.ToString().Trim();
                            if (Json.Str(data, "stop_reason") == "max_tokens") text += "\n\n" + Tr("[Antwort gekürzt]", "[Answer cut short]");
                        }
                    }
                    else text = Json.Str(Json.Sub(data, "message"), "content").Trim();
                    if (text != null && text == "" && err == "") { text = null; err = "Das Modell hat nichts geantwortet."; }
                }
            }
            catch (Exception ex)
            {
                err = "Keine Verbindung" + (local ? " zum lokalen Modell. Läuft Ollama?" : ".") + " (" + Cut(ex.Message, 120) + ")";
            }
            var aiEntry = new Dictionary<string, object> { { "zeit", Iso() }, { "anbieter", provider }, { "modell", model }, { "ablauf_id", flowId },
                { "zeichen_gesendet", prompt.Length }, { "datei", ftype }, { "zeichen_erhalten", (text ?? "").Length },
                { "ergebnis", !string.IsNullOrEmpty(text) ? "ok" : "fehler" }, { "dauer_s", Math.Round(Now() - started, 1) } };
            if (check.Treffer.Count > 0) aiEntry["pruefung"] = check.Treffer.ToArray();
            AiLog(aiEntry);
            AiReply(rid, text, err, via);
        }

        void ChatReply(string rid, object data, string error, PruefSumme check = null, bool grenze = false)
        {
            var res = data != null ? new Dictionary<string, object> { { "data", data } } : new Dictionary<string, object> { { "error", error } };
            SpurOffen o; spurOffen.TryGetValue(rid, out o);
            if (o != null && !SpurZu(rid, data != null ? "ok" : "fehler", new Dictionary<string, object> { { "zeichen", data != null ? Json.Enc(data).Length : 0 }, { "werkzeuge", ChatCalls(data) } })) res = SpurNein();
            if (grenze) res["grenze"] = true;
            res["schritt"] = o != null ? o.Nr : 0;
            res["stufe"] = chatStufe;
            if (check != null) res["pruefung"] = check.Dict();
            Js("window.__appChat&&window.__appChat(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        async Task ChatRequest(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var provider = Json.Str(body, "provider"); var inner = Json.Sub(body, "body");
            var cfg = ReadJson("einstellungen", "ki-modelle.json");
            if (!Json.True(cfg, "an")) { ChatReply(rid, null, "KI ist in den Einstellungen ausgeschaltet."); return; }
            if (inner == null || !(inner.ContainsKey("messages") && inner["messages"] is IList)) { ChatReply(rid, null, "Ungültige Anfrage."); return; }
            if (rid == "" || spurOffen.ContainsKey(rid)) return;
            // Laufspur: noted before anything is checked or sent; the answer closes the step
            var texte = ((IList)inner["messages"]).Count;
            if (!SpurAuf(rid, "modell", new Dictionary<string, object>(SpurModell(cfg, provider)) { { "nachrichten", texte }, { "quellen", ChatSources(inner) }, { "stufe", chatStufe } })) { ChatReply(rid, null, Spur.Fehler); return; }
            if (!PlanGrenze()) { ChatReply(rid, null, Plan.Grund["grenze"], null, true); return; }
            plan.Zaehlen("modell");
            var size = Json.Enc(inner).Length;
            if (size > 3 * AiPromptLimit) { ChatReply(rid, null, "Das Gespräch ist zu lang. Bitte mit „Neu“ beginnen."); return; }
            // where the conversation runs decides what the AI may touch in tabs ("local model only" per tool)
            chatProvider = provider == "lokal" ? "lokal" : "cloud";
            if (Json.Str(body, "stufe") == "beruehrt") ConvTouch(new[] { "seite" });   // the page can raise the stage (its own check found something), never lower it
            // Eingangsprüfung: every text is checked here, before it reaches a model. The page checks too, but this is what counts.
            var check = ChatCheck(inner, provider != "lokal");
            if (!SpurCheck(spurOffen[rid].Lauf, "anfrage", check, texte)) { ChatReply(rid, null, Spur.Fehler); return; }
            if (check.Urteil == "gestoppt")
            {
                spurOffen[rid].Gestoppt = true;
                AiLog(new Dictionary<string, object> { { "zeit", Iso() }, { "art", "chat" }, { "anbieter", provider }, { "ergebnis", "gestoppt" }, { "pruefung", check.Treffer.ToArray() } });
                ChatReply(rid, null, "Die Eingangsprüfung hat diese Nachricht gestoppt. Sie wurde nicht gesendet.", check); return;
            }
            size = Json.Enc(inner).Length;
            string url, model; Dictionary<string, object> payload; Dictionary<string, string> headers = null; bool local = provider == "lokal";
            if (provider == "anthropic")
            {
                if (!Json.True(Json.Sub(cfg, "chat"), "anthropic")) { ChatReply(rid, null, "Senden an Anthropic ist für den Chat nicht freigegeben."); return; }
                var key = Vault.Get();
                if (key == "") { ChatReply(rid, null, "Kein Anthropic-Schlüssel hinterlegt (Einstellungen > KI-Modelle)."); return; }
                model = Json.Str(Json.Sub(cfg, "anthropic"), "modell");
                if (!AiModels.Contains(model)) model = AiModels[0];
                payload = new Dictionary<string, object> { { "model", model }, { "max_tokens", 16000 }, { "messages", inner["messages"] } };
                foreach (var k in new[] { "system", "tools" }) if (inner.ContainsKey(k)) payload[k] = inner[k];
                headers = new Dictionary<string, string> { { "x-api-key", key }, { "anthropic-version", "2023-06-01" } };
                if (AiFallbackModels.Contains(model)) { payload["fallbacks"] = "default"; headers["anthropic-beta"] = "server-side-fallback-2026-07-01"; }
                url = AnthropicUrl;
            }
            else if (local)
            {
                var loc = Json.Sub(cfg, "lokal");
                url = Json.Str(loc, "adresse"); if (url == "") url = "http://localhost:11434";
                model = Json.Str(loc, "modell").Trim();
                if (!LocalAi.IsMatch(url)) { ChatReply(rid, null, "Lokale Modelle nur über eine Adresse auf diesem Gerät."); return; }
                if (model == "") { ChatReply(rid, null, "Bitte den Namen des lokalen Modells eintragen."); return; }
                payload = new Dictionary<string, object> { { "model", model }, { "stream", false }, { "messages", inner["messages"] } };
                if (inner.ContainsKey("tools") && inner["tools"] is IList) payload["tools"] = inner["tools"];
                url = url.TrimEnd('/') + "/api/chat";
            }
            else { ChatReply(rid, null, "Unbekannter Anbieter."); return; }
            var started = Now();
            spurOffen[rid].Gesendet = size;
            object data = null; string err = "";
            try
            {
                var r = await Send(local, url, payload, headers);
                if (r.Item1 >= 400)
                {
                    var msg = ApiErrorMessage(r.Item2);
                    err = ErrText(r.Item1, msg);
                    if (local && r.Item1 == 400 && msg.Contains("tools"))
                        err = "Dieses lokale Modell kann keine Werkzeuge nutzen. Bitte ein Modell mit Werkzeugen wählen, z. B. qwen3 oder llama3.1.";
                }
                else data = Json.Dec(r.Item2);
            }
            catch (Exception ex)
            {
                err = "Keine Verbindung" + (local ? " zum lokalen Modell. Läuft Ollama?" : ".") + " (" + Cut(ex.Message, 120) + ")";
            }
            var chatEntry = new Dictionary<string, object> { { "zeit", Iso() }, { "art", "chat" }, { "anbieter", provider }, { "modell", model },
                { "zeichen_gesendet", size }, { "zeichen_erhalten", data != null ? Json.Enc(data).Length : 0 },
                { "ergebnis", data != null ? "ok" : "fehler" }, { "dauer_s", Math.Round(Now() - started, 1) } };
            if (check.Treffer.Count > 0) chatEntry["pruefung"] = check.Treffer.ToArray();
            AiLog(chatEntry);
            ChatReply(rid, data, err, check);
        }

        // ---------- attachments ----------
        string AttachDir() { var d = Path.Combine(dataDir, "anhaenge"); Directory.CreateDirectory(d); return d; }
        static string CleanName(string name)
        {
            name = Path.GetFileName((name ?? "").Replace("\0", "").Replace('/', '\\'));
            var ext = Path.GetExtension(name); var b = Path.GetFileNameWithoutExtension(name);
            b = Regex.Replace(b, @"[^\w .-]+", "_").Trim(' ', '.'); if (b == "") b = "datei";
            ext = Regex.Replace(ext.TrimStart('.'), @"[^\w]+", ""); if (ext.Length > 12) ext = ext.Substring(0, 12);
            return Cut(b, 80) + (ext != "" ? "." + ext.ToLowerInvariant() : "");
        }
        Dictionary<string, object> StoreAttachment(string name, byte[] data, string source)
        {
            var clean = CleanName(name);
            var stamp = Convert.ToString((long)(Now() * 1000), 16); stamp = stamp.Substring(Math.Max(0, stamp.Length - 7));
            var datei = stamp + "-" + clean; var n = 1;
            while (File.Exists(Path.Combine(AttachDir(), datei))) { datei = stamp + n + "-" + clean; n++; }
            var path = Path.Combine(AttachDir(), datei);
            if (source != null) File.Copy(source, path); else File.WriteAllBytes(path, data);
            return new Dictionary<string, object> { { "name", Cut(Path.GetFileName(name), 120) }, { "datei", datei }, { "groesse", new FileInfo(path).Length } };
        }
        void Attached(string rid, List<Dictionary<string, object>> items, string error)
        {
            Js("window.__appAttached&&window.__appAttached(" + Json.Enc(rid) + "," + Json.Enc(items) + "," + Json.Enc(error) + ");");
        }
        void AttachPick(string rid)
        {
            var items = new List<Dictionary<string, object>>(); var error = "";
            using (var dlg = new OpenFileDialog { Title = Tr("Datei anhängen", "Attach a file"), Multiselect = true })
            {
                if (dlg.ShowDialog(this) == DialogResult.OK)
                    foreach (var path in dlg.FileNames)
                    {
                        try
                        {
                            if (new FileInfo(path).Length > AttachLimit) { error = "„" + Path.GetFileName(path) + "“ ist größer als 50 MB."; continue; }
                            items.Add(StoreAttachment(Path.GetFileName(path), null, path));
                        }
                        catch { error = "„" + Path.GetFileName(path) + "“ ließ sich nicht kopieren."; }
                    }
            }
            Attached(rid, items, error);
        }
        void AttachData(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id");
            try
            {
                var data = Convert.FromBase64String(Json.Str(body, "base64"));
                if (data.LongLength > AttachLimit) { Attached(rid, new List<Dictionary<string, object>>(), "Die Datei ist größer als 50 MB."); return; }
                var name = Json.Str(body, "name"); if (name == "") name = "datei";
                Attached(rid, new List<Dictionary<string, object>> { StoreAttachment(name, data, null) }, "");
            }
            catch { Attached(rid, new List<Dictionary<string, object>>(), "Die Datei ließ sich nicht speichern."); }
        }
        string AttachmentPath(string datei)
        {
            if (datei == "" || datei.Contains("/") || datei.Contains("\\") || datei.StartsWith(".") || datei.Contains("\0") || datei.Contains(":")) return null;
            var p = Path.Combine(dataDir, "anhaenge", datei);
            return File.Exists(p) ? p : null;
        }
        void OpenAttachment(string datei)
        {
            var p = AttachmentPath(datei);
            if (p == null) { Toast("Diese Datei fehlt im Ordner „anhaenge“."); return; }
            if (Risky.Contains(Ext(datei))) { Reveal("anhaenge"); Toast("Programme und Skripte öffnet Rosetta nicht direkt. Der Ordner ist offen."); return; }
            try { Process.Start(new ProcessStartInfo(p) { UseShellExecute = true }); } catch { Toast("Kein Programm für diese Datei gefunden."); }
        }
        void RemoveAttachment(string datei)
        {
            var p = AttachmentPath(datei);
            if (p != null) try { File.Delete(p); } catch { }
        }

        // ---------- file dialogs ----------
        void Download(Dictionary<string, object> body)
        {
            var name = Json.Str(body, "name"); if (name == "") name = "export.txt";
            byte[] data;
            try { data = body.ContainsKey("base64") ? Convert.FromBase64String(Json.Str(body, "base64")) : new UTF8Encoding(false).GetBytes(Json.Str(body, "text")); }
            catch { Toast("Speichern hat nicht geklappt."); return; }
            using (var dlg = new SaveFileDialog { Title = Tr("Speichern unter", "Save as"), FileName = CleanName(name), InitialDirectory = Path.Combine(dataDir, "export"), OverwritePrompt = true })
            {
                if (dlg.ShowDialog(this) == DialogResult.OK)
                    try { File.WriteAllBytes(dlg.FileName, data); } catch { Toast("Speichern hat nicht geklappt."); }
            }
        }
        void Pick(Dictionary<string, object> body)
        {
            var field = Json.Str(body, "id");
            using (var dlg = new OpenFileDialog { Title = Tr("Datei wählen", "Choose a file"), Multiselect = Json.True(body, "multiple") })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                var files = new List<Dictionary<string, object>>();
                foreach (var path in dlg.FileNames)
                    try { files.Add(new Dictionary<string, object> { { "name", Path.GetFileName(path) }, { "text", ReadText(path) } }); } catch { }
                Js("window.__appPicked&&window.__appPicked(" + Json.Enc(field) + "," + Json.Enc(files) + ");");
            }
        }
        void PurgeArchive(int days)
        {
            var folder = Path.Combine(dataDir, "archiv");
            var cutoff = DateTime.Now.AddDays(-Math.Max(days, 0));
            var removed = 0;
            foreach (var path in Directory.GetFiles(folder))
            {
                var name = Path.GetFileName(path);
                if (name.StartsWith(".") || !AllowedExt("archiv").Contains(Ext(name))) continue;
                var old = days < 0;
                DateTime d;
                if (!old && name.Length >= 10 && DateTime.TryParseExact(name.Substring(0, 10), "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out d)) old = d < cutoff;
                if (old) try { File.Delete(path); removed++; } catch { }
            }
            if (days < 0 || removed > 0) Toast(removed == 0 ? "Das Archiv ist bereits leer." : removed + " Datei(en) aus dem Archiv gelöscht.");
        }

        // ---------- menu ----------
        void Reveal(string folder)
        {
            var target = folder != "" ? Path.Combine(dataDir, folder) : dataDir;
            try { Process.Start(new ProcessStartInfo("explorer.exe", "\"" + target + "\"") { UseShellExecute = true }); } catch { Toast("Der Explorer ließ sich nicht öffnen."); }
        }
        async void ChooseDataDir()
        {
            using (var dlg = new FolderBrowserDialog { Description = Tr("Datenordner für Rosetta wählen", "Choose the data folder for Rosetta"), SelectedPath = dataDir, ShowNewFolderButton = true })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                dataDir = dlg.SelectedPath;
                config["datenordner"] = dataDir;
                SaveConfig();
                EnsureFolders();
                await LoadPage();
            }
        }
        void Uninstall()
        {
            var un = Path.Combine(AppDir, "Rosetta entfernen.exe");
            if (File.Exists(un)) { try { Process.Start(new ProcessStartInfo(un) { UseShellExecute = true }); Close(); } catch { } }
            else Toast("Entfernen geht über Windows-Einstellungen > Apps > Rosetta.");
        }
    }
}
