// Rosetta für Windows: Verbindung mit Claude Desktop (gleiche Regeln wie linux/rosetta_claude.py und app/Claude.swift).
// Rosetta meldet sich nirgends bei Anthropic an und sendet selbst nichts. Claude Desktop startet die Erweiterung
// Rosetta.mcpb auf diesem Rechner; sie liest den Datenordner nur, solange %USERPROFILE%\.rosetta\verbindung.json besteht:
//   verbinden   schreibt die Datei (nur nach Klick und Aufklärung in der Oberfläche) und öffnet die Erweiterung in Claude
//   trennen     löscht sie; der Server prüft sie vor jedem Aufruf, darum wirkt das sofort
//   nachziehen  trägt einen umgezogenen Datenordner ein, legt aber nie selbst eine Verbindung an
// Die Datei liegt nicht unter AppData: Claude Desktop ist auf vielen Rechnern ein Windows-Paket mit eigenem, abgeschirmtem AppData.
// Ob die Verbindung steht, zeigt das Protokoll einstellungen\mcp-protokoll.jsonl (Startzeile der Erweiterung, keine Inhalte).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace Rosetta
{
    // reading and writing without any window, so it can be checked on its own
    static class ClaudeLink
    {
        public const string FileName = "Rosetta.mcpb";
        const int LogTail = 1024 * 1024;

        public static string Pointer(string home) { return Path.Combine(home, ".rosetta", "verbindung.json"); }
        public static string Home() { return Environment.GetFolderPath(Environment.SpecialFolder.UserProfile); }

        public static Dictionary<string, object> Read(string home)
        {
            try
            {
                var d = Json.Obj(Json.Dec(File.ReadAllText(Pointer(home), Encoding.UTF8)));
                return d != null && Json.Str(d, "daten") != "" ? d : null;
            }
            catch { return null; }
        }
        public static void Write(string home, string data, string since)
        {
            var p = Pointer(home);
            Directory.CreateDirectory(Path.GetDirectoryName(p));
            var tmp = p + ".neu";
            File.WriteAllText(tmp, Json.Enc(new Dictionary<string, object> { { "daten", Path.GetFullPath(data) }, { "seit", since } }), new UTF8Encoding(false));
            if (File.Exists(p)) File.Replace(tmp, p, null); else File.Move(tmp, p);
        }
        public static void Connect(string home, string data) { Write(home, data, DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss", System.Globalization.CultureInfo.InvariantCulture)); }
        public static void Disconnect(string home) { if (File.Exists(Pointer(home))) File.Delete(Pointer(home)); }
        public static void Follow(string home, string data)
        {
            var d = Read(home);
            if (d == null || string.Equals(Json.Str(d, "daten"), Path.GetFullPath(data), StringComparison.OrdinalIgnoreCase)) return;
            try { Write(home, data, Json.Str(d, "seit")); } catch { }
        }
        // time of the last line and version of the last start since the connection was switched on; empty if Claude never started it
        public static string[] LastUse(string data, string since)
        {
            string text;
            try
            {
                using (var fs = new FileStream(Path.Combine(data, "einstellungen", "mcp-protokoll.jsonl"), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    fs.Seek(Math.Max(0, fs.Length - LogTail), SeekOrigin.Begin);
                    using (var r = new StreamReader(fs, Encoding.UTF8)) text = r.ReadToEnd();
                }
            }
            catch { return new[] { "", "" }; }
            string last = "", version = "";
            foreach (var line in text.Split('\n'))
            {
                Dictionary<string, object> d = null;
                try { d = Json.Obj(Json.Dec(line)); } catch { }
                var at = d == null ? "" : Json.Str(d, "zeit");
                if (at == "" || string.CompareOrdinal(at, since) < 0) continue;
                last = at;
                if (Json.Str(d, "werkzeug") == "verbunden") version = Json.Str(d, "version");
            }
            if (version.Length > 40) version = version.Substring(0, 40);
            return version != "" ? new[] { last, version } : new[] { "", "" };
        }
        // does any program on this computer open .mcpb files? Only Claude Desktop registers this type.
        public static bool TypeRegistered()
        {
            try
            {
                using (var k = Microsoft.Win32.Registry.ClassesRoot.OpenSubKey(".mcpb"))
                {
                    if (k == null) return false;
                    if ((Convert.ToString(k.GetValue("")) ?? "") != "") return true;
                    using (var o = k.OpenSubKey("OpenWithProgids")) return o != null && o.ValueCount > 0;
                }
            }
            catch { return false; }
        }
    }

    partial class MainForm
    {
        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = true)]
        static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid id, uint flags, IntPtr token, out IntPtr path);

        static string DownloadsDir()
        {
            IntPtr p = IntPtr.Zero;
            try { if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out p) == 0) return Marshal.PtrToStringUni(p); }
            catch { }
            finally { if (p != IntPtr.Zero) Marshal.FreeCoTaskMem(p); }
            return Path.Combine(ClaudeLink.Home(), "Downloads");
        }
        static string ClaudeFile() { return Path.Combine(AppDir, "mcp", ClaudeLink.FileName); }

        Dictionary<string, object> ClaudeState()
        {
            var home = ClaudeLink.Home();
            var d = ClaudeLink.Read(home);
            var since = d == null ? "" : Json.Str(d, "seit");
            var use = d == null ? new[] { "", "" } : ClaudeLink.LastUse(dataDir, since);
            return new Dictionary<string, object> { { "an", d != null }, { "seit", since }, { "zuletzt", use[0] }, { "version", use[1] },
                { "programm", ClaudeLink.TypeRegistered() }, { "datei", File.Exists(ClaudeFile()) } };
        }

        void ClaudeMessage(string kind)
        {
            string way = "", error = "";
            try
            {
                if (kind == "claudeDisconnect") ClaudeLink.Disconnect(ClaudeLink.Home());
                else if (kind != "claudeStatus" && !File.Exists(ClaudeFile())) error = "Die Datei Rosetta.mcpb fehlt in dieser Installation. Bitte installiere Rosetta neu.";
                else if (kind == "claudeConnect")
                {
                    ClaudeLink.Connect(ClaudeLink.Home(), dataDir);
                    way = "fehlt";
                    if (ClaudeLink.TypeRegistered())
                        try { Process.Start(new ProcessStartInfo(ClaudeFile()) { UseShellExecute = true }); way = "geoeffnet"; }
                        catch (System.ComponentModel.Win32Exception) { }
                }
                else if (kind == "claudeFile")
                {
                    var target = Path.Combine(DownloadsDir(), ClaudeLink.FileName);
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    File.Copy(ClaudeFile(), target, true);
                    Process.Start(new ProcessStartInfo("explorer.exe", "/select,\"" + target + "\"") { UseShellExecute = true });
                    way = "datei";
                }
            }
            catch (Exception e) { error = "Speichern fehlgeschlagen: " + e.Message; }
            var s = ClaudeState();
            s["aktion"] = kind; s["weg"] = way; s["fehler"] = error;
            Js("window.__appClaude&&window.__appClaude(" + Json.Enc(s) + ");");
        }
    }
}
