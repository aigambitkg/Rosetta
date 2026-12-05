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
        const string Target = "Rosetta: Anthropic-Schlüssel";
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

        public static string Get()
        {
            IntPtr p;
            if (!CredReadW(Target, 1, 0, out p)) return "";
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
        public static bool Set(string key)
        {
            if (string.IsNullOrEmpty(key)) { CredDeleteW(Target, 1, 0); return true; }
            var bytes = Encoding.Unicode.GetBytes(key);
            var blob = Marshal.AllocHGlobal(bytes.Length);
            try
            {
                Marshal.Copy(bytes, 0, blob, bytes.Length);
                var c = new CREDENTIAL { Type = 1, TargetName = Target, CredentialBlobSize = bytes.Length, CredentialBlob = blob, Persist = 2, UserName = "rosetta" };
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
        static readonly string[] AllFolders = Managed.Concat(new[] { "anhaenge", "archiv", "export" }).ToArray();
        const long AttachLimit = 50L * 1024 * 1024;
        // Team-Standard: a folder the company already shares. Rosetta reads it; only "Gestalten" writes.
        static readonly string[] TeamSub = { "tools", "schnellzugriffe", "ablaeufe", "vorlagen", "prompts", "einstellungen" };
        static readonly HashSet<string> TeamSettings = new HashSet<string> { "standards.json", "erste-woche.json", "team-vorgaben.json" };
        // Freigabe-Protokoll: one line per approval, chained by SHA-256 in the page; the app only ever appends
        const string AuditDir = "freigaben";
        const int AuditLineLimit = 8000;
        const long AuditFileLimit = 8L * 1024 * 1024;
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
            if (bootScriptId != null) { cw.RemoveScriptToExecuteOnDocumentCreated(bootScriptId); bootScriptId = null; }
            lastSent = Now();
            var boot = new Dictionary<string, object> {
                { "dataDir", dataDir }, { "files", ReadFiles() }, { "folders", Managed }, { "platform", "windows" },
                { "features", UpdateKey != "" ? new[] { "tabs", "anhaenge", "ki", "chat", "team", "protokoll", "sso", "updates" } : new[] { "tabs", "anhaenge", "ki", "chat", "team", "protokoll", "sso" } },
                { "team", ReadTeam() }, { "update", UpdateState() }, { "sso", SsoState() },
                { "konto", Account() }, { "protokoll", AuditFiles(Path.Combine(dataDir, AuditDir)) }, { "datenordner", DataDirInfo() } };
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
                case "audit": AuditAppend(body); break;
                case "auditPurge": AuditPurge(body); break;
                case "ai": _ = AiRequest(body); break;
                case "chat": _ = ChatRequest(body); break;
                case "tabs":
                    TabReply(Json.Str(body, "id"), new Dictionary<string, object> { { "tabs", tabs.Select(t => (object)new Dictionary<string, object> {
                        { "tab", t.Id }, { "titel", TabTitle(t) }, { "adresse", t.View.CoreWebView2 != null ? t.View.CoreWebView2.Source : "" } }).ToList() } });
                    break;
                case "tabOpen": ChatTabOpen(body); break;
                case "tabRun": _ = TabRun(body); break;
                case "focus": ShowHome(); Activate(); break;
                case "teamPick": TeamPick(body); break;
                case "teamLeave": TeamLeave(); break;
                case "teamPublish": TeamPublish(body); break;
                case "teamImport": TeamImport(); break;
                case "secretSet": SecretSet(Json.Str(body, "provider"), Json.Str(body, "key")); break;
                case "secretStatus": SecretStatus(); break;
                case "updateSet": case "updateAsked": case "updateCheck": case "updateDownload": case "updateApply": UpdateMessage(kind, body); break;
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
            Js("window.__appTab&&window.__appTab(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        async void ChatTabOpen(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var url = Json.Str(body, "url");
            var sc = SchemeOf(url);
            if (sc != "http" && sc != "https") { TabReply(rid, new Dictionary<string, object> { { "error", "Nur http- und https-Adressen." } }); return; }
            var h = HostOf(url);
            var same = tabs.FirstOrDefault(t => t.Site == h);
            if (same != null) { if (same.View.CoreWebView2 != null) same.View.CoreWebView2.Navigate(url); TabReply(rid, new Dictionary<string, object> { { "tab", same.Id } }); return; }
            var nt = await AddTab(url, h, false);   // Rosetta (and the chat) stays in front
            TabReply(rid, new Dictionary<string, object> { { "tab", nt.Id } });
        }
        async Task TabRun(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var code = Json.Str(body, "code");
            int id; int.TryParse(Json.Str(body, "tab"), out id);
            var t = tabs.FirstOrDefault(x => x.Id == id);
            if (t == null || t.View.CoreWebView2 == null) { TabReply(rid, new Dictionary<string, object> { { "error", "Diesen Tab gibt es nicht (mehr). tabs_auflisten zeigt die offenen Tabs." } }); return; }
            if (code.Length > 200000) { TabReply(rid, new Dictionary<string, object> { { "error", "Zu lang." } }); return; }
            try
            {
                var raw = await t.View.CoreWebView2.ExecuteScriptAsync(code);
                // WebView2 hands back JSON; the page expects the plain value as text (like WebKit's to_string)
                object v = null; try { v = Json.Dec(raw); } catch { }
                var text = v is string ? (string)v : (v == null ? (raw == "null" ? "null" : raw) : raw);
                TabReply(rid, new Dictionary<string, object> { { "result", text } });
            }
            catch (Exception ex)
            {
                TabReply(rid, new Dictionary<string, object> { { "error", "Die Seite hat die Aktion nicht zugelassen (" + Cut(ex.Message, 120) + ")." } });
            }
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
            Js("window.__appAi&&window.__appAi(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        // ---------- Freigabe-Protokoll ----------
        static string Account()
        {
            try { var a = Environment.UserName + "@" + Environment.MachineName; return a.Length > 120 ? a.Substring(0, 120) : a; } catch { return ""; }
        }
        static List<Dictionary<string, object>> AuditFiles(string folder)
        {
            var list = new List<Dictionary<string, object>>();
            try
            {
                if (!Directory.Exists(folder)) return list;
                foreach (var path in Directory.GetFiles(folder, "*.jsonl").OrderBy(x => x, StringComparer.Ordinal))
                {
                    var n = Path.GetFileName(path);
                    if (n.StartsWith(".")) continue;
                    try { if (new FileInfo(path).Length <= AuditFileLimit) list.Add(new Dictionary<string, object> { { "datei", n }, { "inhalt", ReadText(path) } }); } catch { }
                }
            }
            catch { }
            return list;
        }
        static bool AuditName(string n) { return Regex.IsMatch(n, @"^[A-Za-z0-9._@-]{1,120}\.jsonl$") && !n.Contains(".."); }
        void AuditAppend(Dictionary<string, object> body)
        {
            // appends one line; never rewrites or shortens a file
            var line = Json.Str(body, "zeile"); var name = Json.Str(body, "datei");
            if (line == "" || line.Contains("\n") || line.Contains("\r") || line.Length > AuditLineLimit) return;
            try { if (Json.Obj(Json.Dec(line)) == null) return; } catch { return; }
            var targets = new List<Tuple<string, string, bool>>();
            object only; body.TryGetValue("nurTeam", out only);
            if (!(only is bool && (bool)only))
            {
                if (!Regex.IsMatch(name, @"^\d{4}\.jsonl$")) return;
                targets.Add(Tuple.Create(Path.Combine(dataDir, AuditDir), name, true));
            }
            var team = Json.Str(body, "teamDatei"); var td = TeamDir();
            if (team != "" && AuditName(team) && td != "") targets.Add(Tuple.Create(Path.Combine(td, AuditDir), team, false));
            foreach (var t in targets)
            {
                try { Directory.CreateDirectory(t.Item1); File.AppendAllText(Path.Combine(t.Item1, t.Item2), line + "\n", new UTF8Encoding(false)); }
                catch (Exception err) { if (t.Item3) Toast("Freigabe-Protokoll konnte nicht geschrieben werden: " + err.Message); }
            }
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
            if (prompt.Trim() == "" || prompt.Length > AiPromptLimit) { AiReply(rid, null, "Der Text für die KI ist leer oder zu lang.", ""); return; }
            if (provider != "anthropic" && provider != "lokal") { AiReply(rid, null, "Unbekannter Anbieter.", ""); return; }
            if (provider == "anthropic" && !FlowCloudOk(flowId)) { AiReply(rid, null, "Für diesen Ablauf ist Senden an Anthropic nicht freigegeben.", ""); return; }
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
            AiLog(new Dictionary<string, object> { { "zeit", Iso() }, { "anbieter", provider }, { "modell", model }, { "ablauf_id", flowId },
                { "zeichen_gesendet", prompt.Length }, { "datei", ftype }, { "zeichen_erhalten", (text ?? "").Length },
                { "ergebnis", !string.IsNullOrEmpty(text) ? "ok" : "fehler" }, { "dauer_s", Math.Round(Now() - started, 1) } });
            AiReply(rid, text, err, via);
        }

        void ChatReply(string rid, object data, string error)
        {
            var res = data != null ? new Dictionary<string, object> { { "data", data } } : new Dictionary<string, object> { { "error", error } };
            Js("window.__appChat&&window.__appChat(" + Json.Enc(rid) + "," + Json.Enc(res) + ");");
        }
        async Task ChatRequest(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var provider = Json.Str(body, "provider"); var inner = Json.Sub(body, "body");
            var cfg = ReadJson("einstellungen", "ki-modelle.json");
            if (!Json.True(cfg, "an")) { ChatReply(rid, null, "KI ist in den Einstellungen ausgeschaltet."); return; }
            if (inner == null || !(inner.ContainsKey("messages") && inner["messages"] is IList)) { ChatReply(rid, null, "Ungültige Anfrage."); return; }
            var size = Json.Enc(inner).Length;
            if (size > 3 * AiPromptLimit) { ChatReply(rid, null, "Das Gespräch ist zu lang. Bitte mit „Neu“ beginnen."); return; }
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
            AiLog(new Dictionary<string, object> { { "zeit", Iso() }, { "art", "chat" }, { "anbieter", provider }, { "modell", model },
                { "zeichen_gesendet", size }, { "zeichen_erhalten", data != null ? Json.Enc(data).Length : 0 },
                { "ergebnis", data != null ? "ok" : "fehler" }, { "dauer_s", Math.Round(Now() - started, 1) } });
            ChatReply(rid, data, err);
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
