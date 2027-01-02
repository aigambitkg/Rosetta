// Rosetta für Windows: Wissensbasis (Harness Phase 4, Schritt A). Vorbild: linux/rosetta_wissen.py, gleich in app/Wissen.swift.
// Ein Eintrag ist eine Textdatei <kennung>.md im Ordner „wissen“ des Datenordners. Die Oberfläche liest die Einträge erst,
// wenn die Person den Bereich „Wissen“ öffnet, und schreibt jeden einzeln. Nichts hiervon sendet etwas.
// Eine Datei, die die Person aufnimmt, wird nur gelesen und als Bytes an die Oberfläche gegeben; den Text gewinnt die
// Oberfläche selbst (web/quellen/lesen.js), auch aus PDF. Fehler kommen als Kennung zurück, den Wortlaut zeigt die Oberfläche.
// Ohne Fenster, damit tests/wissen_faelle.py dieselben Fälle gegen Python, C# und Swift laufen lassen kann. Anbindung: WissenFenster.cs.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;

namespace Rosetta
{
    // reading and writing without any window, so it can be checked on its own
    static class Wissen
    {
        public const string Ordner = "wissen";
        public const long MaxEintrag = 6L * 1024 * 1024, MaxGesamt = 200L * 1024 * 1024, MaxDatei = 25L * 1024 * 1024;
        public const int MaxAnzahl = 5000;
        public static readonly string[] Arten = { "pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "md", "markdown", "csv", "tsv", "json", "xml", "html", "htm", "log", "yaml", "yml", "ini", "rst", "tex" };

        // <kennung>.md: lower-case letters, digits and hyphens, at most 63 characters before the ending
        public static bool NameOk(string n)
        {
            if (n == null || n.Length < 4 || n.Length > 66 || !n.EndsWith(".md", StringComparison.Ordinal)) return false;
            for (var i = 0; i < n.Length - 3; i++)
            {
                var c = n[i];
                var low = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
                if (!low && !(c == '-' && i > 0)) return false;
            }
            return true;
        }
        static Dictionary<string, object> Fehler(string code) { return new Dictionary<string, object> { { "ok", false }, { "fehler", code } }; }
        static bool Link(string p) { try { return (File.GetAttributes(p) & FileAttributes.ReparsePoint) != 0; } catch { return true; } }

        public static Dictionary<string, object> Lesen(string dataDir)
        {
            var d = Path.Combine(dataDir, Ordner);
            var list = new List<Dictionary<string, object>>(); long gesamt = 0; int uebersprungen = 0; bool zuviel = false;
            string[] names;
            try { names = Directory.GetFileSystemEntries(d).Select(Path.GetFileName).OrderBy(x => x, StringComparer.Ordinal).ToArray(); } catch { names = new string[0]; }
            foreach (var n in names)
            {
                if (n.StartsWith(".", StringComparison.Ordinal) || n.EndsWith(".tmp-rosetta", StringComparison.Ordinal)) continue;
                var p = Path.Combine(d, n);
                if (!NameOk(n) || Link(p) || !File.Exists(p)) { uebersprungen++; continue; }
                try
                {
                    var size = new FileInfo(p).Length;
                    if (size > MaxEintrag) { uebersprungen++; continue; }
                    if (list.Count >= MaxAnzahl || gesamt + size > MaxGesamt) { zuviel = true; break; }
                    list.Add(new Dictionary<string, object> { { "name", n }, { "content", new UTF8Encoding(false, false).GetString(File.ReadAllBytes(p)) } });
                    gesamt += size;
                }
                catch { uebersprungen++; }
            }
            return new Dictionary<string, object> { { "ok", true }, { "eintraege", list }, { "zuviel", zuviel }, { "uebersprungen", uebersprungen } };
        }

        public static Dictionary<string, object> Speichern(string dataDir, string name, string content)
        {
            if (!NameOk(name) || content == null) return Fehler("name");
            var data = new UTF8Encoding(false, false).GetBytes(content);
            if (data.LongLength > MaxEintrag) return Fehler("zu-gross");
            var d = Path.Combine(dataDir, Ordner); var p = Path.Combine(d, name);
            try
            {
                Directory.CreateDirectory(d);
                if ((File.Exists(p) && Link(p)) || Directory.Exists(p)) return Fehler("name");
                if (!File.Exists(p) && Directory.GetFiles(d).Count(x => NameOk(Path.GetFileName(x))) >= MaxAnzahl) return Fehler("voll");
                var tmp = p + ".tmp-rosetta";
                try
                {
                    File.WriteAllBytes(tmp, data);
                    if (File.Exists(p)) File.Replace(tmp, p, null); else File.Move(tmp, p);
                }
                catch { try { File.Delete(tmp); } catch { } throw; }   // never leave half a file behind
            }
            catch { return Fehler("schreiben"); }
            return new Dictionary<string, object> { { "ok", true }, { "name", name } };
        }

        public static Dictionary<string, object> Loeschen(string dataDir, string name)
        {
            if (!NameOk(name)) return Fehler("name");
            var p = Path.Combine(dataDir, Ordner, name);
            if ((File.Exists(p) && Link(p)) || Directory.Exists(p)) return Fehler("name");   // a link or a folder in the folder is never read, written or removed
            try { File.Delete(p); } catch { return Fehler("schreiben"); }
            return new Dictionary<string, object> { { "ok", true }, { "name", name } };
        }

        // the bytes of a file the person picked in the dialog of the system, for the reader of the page
        public static Dictionary<string, object> Datei(string path)
        {
            var shown = Path.GetFileName(path); if (shown.Length > 120) shown = shown.Substring(0, 120);
            Func<string, Dictionary<string, object>> fail = code => new Dictionary<string, object> { { "ok", false }, { "fehler", code }, { "name", shown } };
            try
            {
                var ext = Path.GetExtension(path).TrimStart('.').ToLowerInvariant();
                if (!Arten.Contains(ext)) return fail("unbekannt");
                if (new FileInfo(path).Length > MaxDatei) return fail("zu-gross");
                var data = File.ReadAllBytes(path);
                return new Dictionary<string, object> { { "ok", true }, { "name", shown }, { "groesse", data.Length }, { "base64", Convert.ToBase64String(data) } };
            }
            catch { return fail("lesen"); }
        }
    }
}
