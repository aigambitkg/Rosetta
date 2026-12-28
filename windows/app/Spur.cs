// Laufspur der KI (Harness Schritt 3 A), wortgleich im Ergebnis mit linux/rosetta_spur.py (dort steht das Format).
// Prüft tests/spur_faelle.py mit denselben Fällen. Keine Abhängigkeit vom Fenster, damit die Prüfung sie allein bauen kann.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Rosetta
{
    class SpurFehler : Exception { public SpurFehler(string m) : base(m) { } }

    /// One run: number of the run, last step, the open tool step and the steps that still wait for their result.
    class SpurLauf
    {
        public string Id = "", Summe = "";
        public int N, Werkzeug;
        public readonly Dictionary<int, Tuple<string, string, int>> Offen = new Dictionary<int, Tuple<string, string, int>>();
    }

    class Spur
    {
        public const string OrdnerName = "laufspur";
        public static readonly int[] Monate = { 3, 6, 12, 24, 36 };
        public const string Fehler = "Die Laufspur lässt sich gerade nicht schreiben. Ohne Laufspur führt die App keine KI-Schritte aus. Sag das der Person.";
        static readonly string[] FelderText = { "werkzeug", "ziel", "tool", "seite", "modell", "anbieter", "ort", "weg", "ablauf", "aktion", "element", "ergebnis",
            "urteil", "quelle", "stufe", "frage", "antwort", "fassung", "datei", "grund" };
        static readonly string[] FelderZahl = { "zeichen", "zeichen_gesendet", "dauer_ms", "entfernt", "versteckt", "texte", "nachrichten", "regeln", "tab", "schritte", "plan", "planschritt", "abgewiesen", "ablaufschritt", "versuch" };
        static readonly string[] FelderJa = { "freigabe", "pseudonym", "inhalte", "planpflicht", "link", "geaendert" };
        static readonly string[] FelderListe = { "treffer", "werkzeuge", "quellen", "planschritte", "bedingungen" };
        static readonly Regex DateiRe = new Regex(@"^[0-9]{4}-[0-9]{2}\.jsonl\z");
        static readonly Regex ZeileRe = new Regex("^(\\{.*),\"summe\":\"([0-9a-f]{64})\"\\}\\z");

        public readonly string Ordner;
        readonly Action<string> melden;   // called with every written line, for the live view
        readonly object sperre = new object();
        public Func<DateTime> Jetzt = () => DateTime.UtcNow;   // replaced only by tests
        public Func<string> Zufall = () => { var b = new byte[3]; using (var r = RandomNumberGenerator.Create()) r.GetBytes(b); return Hex(b); };

        public Spur(string datenordner, Action<string> melden = null) { Ordner = Path.Combine(datenordner, OrdnerName); this.melden = melden; }

        static string Hex(byte[] b) { return string.Concat(b.Select(x => x.ToString("x2", CultureInfo.InvariantCulture))); }

        /// Texts only as identifiers: every other character becomes "_", at most 80 (counted like Python: one per code point).
        public static string Kennung(string v)
        {
            var sb = new StringBuilder();
            for (int i = 0; i < (v ?? "").Length && sb.Length < 80; i++)
            {
                var c = v[i];
                if (char.IsHighSurrogate(c) && i + 1 < v.Length && char.IsLowSurrogate(v[i + 1])) i++;
                sb.Append((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || "._:@/-".IndexOf(c) >= 0 ? c : '_');
            }
            return sb.ToString();
        }

        /// The fields of a line as JSON: only known fields, in a fixed order. After Kennung nothing is left that JSON would escape.
        static string Sauber(Dictionary<string, object> d)
        {
            var o = new List<string>(); object v;
            d = d ?? new Dictionary<string, object>();
            foreach (var k in FelderText) if (d.TryGetValue(k, out v) && v is string && (string)v != "") o.Add("\"" + k + "\":\"" + Kennung((string)v) + "\"");
            foreach (var k in FelderZahl)
                if (d.TryGetValue(k, out v) && (v is int || v is long)) { var n = Convert.ToInt64(v); if (n >= 0 && n < 1000000000000L) o.Add("\"" + k + "\":" + n.ToString(CultureInfo.InvariantCulture)); }
            foreach (var k in FelderJa) if (d.TryGetValue(k, out v) && v is bool) o.Add("\"" + k + "\":" + ((bool)v ? "true" : "false"));
            foreach (var k in FelderListe)
                if (d.TryGetValue(k, out v) && v is IEnumerable && !(v is string) && !(v is IDictionary))
                    o.Add("\"" + k + "\":[" + string.Join(",", ((IEnumerable)v).Cast<object>().Take(200).OfType<string>().Where(x => x != "").Select(x => "\"" + Kennung(x) + "\"")) + "]");
            return "{" + string.Join(",", o) + "}";
        }

        // ----- files -----
        public List<string> Dateien()
        {
            try { return Directory.GetFiles(Ordner).Select(Path.GetFileName).Where(n => DateiRe.IsMatch(n)).OrderBy(n => n, StringComparer.Ordinal).ToList(); }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { return new List<string>(); }
        }

        /// Checksum of the last complete line; offen: the newest file ends in the middle of a line.
        string Letzte(out bool offen)
        {
            offen = false; var erste = true;
            foreach (var n in Enumerable.Reverse(Dateien()))
            {
                byte[] b;
                using (var fs = new FileStream(Path.Combine(Ordner, n), FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                {
                    fs.Seek(Math.Max(0, fs.Length - 65536), SeekOrigin.Begin);
                    using (var ms = new MemoryStream()) { fs.CopyTo(ms); b = ms.ToArray(); }
                }
                if (erste) { offen = b.Length > 0 && b[b.Length - 1] != 10; erste = false; }
                foreach (var z in Enumerable.Reverse(Encoding.UTF8.GetString(b).Split('\n')))
                {
                    var m = ZeileRe.Match(z);
                    if (m.Success) return m.Groups[2].Value;
                }
            }
            return "";
        }

        string Schreiben(SpurLauf lauf, int schritt, string phase, string art, string von, int zu, Dictionary<string, object> daten)
        {
            string zeile, summe;
            lock (sperre)
            {
                try
                {
                    var jetzt = Jetzt();
                    Directory.CreateDirectory(Ordner);
                    bool offen; var vorher = Letzte(out offen);
                    var kern = "{\"v\":1,\"zeit\":\"" + jetzt.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture) + "\",\"lauf\":\"" + lauf.Id + "\",\"schritt\":" + schritt.ToString(CultureInfo.InvariantCulture)
                        + ",\"phase\":\"" + phase + "\",\"art\":\"" + art + "\",\"von\":\"" + von + "\",\"zu\":" + zu.ToString(CultureInfo.InvariantCulture) + ",\"daten\":" + Sauber(daten) + ",\"vorher\":\"" + vorher + "\"}";
                    using (var sha = SHA256.Create()) summe = Hex(sha.ComputeHash(new UTF8Encoding(false).GetBytes(kern)));
                    zeile = kern.Substring(0, kern.Length - 1) + ",\"summe\":\"" + summe + "\"}";
                    File.AppendAllText(Path.Combine(Ordner, jetzt.ToString("yyyy-MM", CultureInfo.InvariantCulture) + ".jsonl"), (offen ? "\n" : "") + zeile + "\n", new UTF8Encoding(false));
                }
                catch (Exception e) when (e is IOException || e is UnauthorizedAccessException || e is NotSupportedException || e is System.Security.SecurityException) { throw new SpurFehler(e.Message); }
            }
            if (melden != null) melden(zeile);
            return summe;
        }

        // ----- a run -----
        public SpurLauf Beginn(Dictionary<string, object> daten)
        {
            var lauf = new SpurLauf { Id = "L" + Jetzt().ToString("yyyyMMdd-HHmmss-", CultureInfo.InvariantCulture) + Zufall() };
            lauf.Summe = Schreiben(lauf, 0, "start", "lauf", "app", 0, daten);
            return lauf;
        }
        /// Notes a step before it happens and returns its number.
        public int Start(SpurLauf lauf, string art, Dictionary<string, object> daten, string von = "app")
        {
            var nr = lauf.N + 1; var zu = art == "werkzeug" ? 0 : lauf.Werkzeug;
            lauf.Summe = Schreiben(lauf, nr, "start", art, von, zu, daten);
            lauf.N = nr;
            lauf.Offen[nr] = Tuple.Create(art, von, zu);
            if (art == "werkzeug") lauf.Werkzeug = nr;
            return nr;
        }
        /// The result of a step that was started. Each step ends once.
        public void Ende(SpurLauf lauf, int nr, Dictionary<string, object> daten)
        {
            Tuple<string, string, int> o;
            if (!lauf.Offen.TryGetValue(nr, out o)) throw new SpurFehler("Schritt " + nr + " ist nicht offen");
            lauf.Summe = Schreiben(lauf, nr, "ende", o.Item1, o.Item2, o.Item3, daten);
            lauf.Offen.Remove(nr);
            if (lauf.Werkzeug == nr) lauf.Werkzeug = 0;
        }
        public int Eintrag(SpurLauf lauf, string art, Dictionary<string, object> daten, string von = "app")
        {
            var nr = lauf.N + 1;
            lauf.Summe = Schreiben(lauf, nr, "eintrag", art, von, lauf.Werkzeug, daten);
            lauf.N = nr;
            return nr;
        }
        public Dictionary<string, object> Schluss(SpurLauf lauf, Dictionary<string, object> daten)
        {
            var d = new Dictionary<string, object>(daten ?? new Dictionary<string, object>()); d["schritte"] = lauf.N;
            lauf.Summe = Schreiben(lauf, 0, "ende", "lauf", "app", 0, d);
            return new Dictionary<string, object> { { "lauf", lauf.Id }, { "schritte", lauf.N }, { "summe", lauf.Summe } };
        }

        // ----- retention -----
        /// Removes whole months after the retention period. The current month and the ones before it within the period stay.
        public List<string> Aufraeumen(int monate)
        {
            if (!Monate.Contains(monate)) monate = 12;
            var j = Jetzt(); var grenze = j.Year * 12 + j.Month - 1 - monate; var weg = new List<string>();
            foreach (var n in Dateien())
                if (int.Parse(n.Substring(0, 4), CultureInfo.InvariantCulture) * 12 + int.Parse(n.Substring(5, 2), CultureInfo.InvariantCulture) - 1 < grenze)
                    try { File.Delete(Path.Combine(Ordner, n)); weg.Add(n); } catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { }
            return weg;
        }
    }

    /// Contents of the runs, only while the person switched them on. The page encrypts (AES-256-GCM), this keeps the lines on
    /// this computer, outside the data folder, and deletes them after 30 days.
    class SpurInhalte
    {
        public const int Tage = 30;
        static readonly Regex DateiRe = new Regex(@"^[0-9]{4}-[0-9]{2}-[0-9]{2}\.jsonl\z");
        static readonly Regex KopfRe = new Regex("^\\{\"lauf\":\"L[0-9]{8}-[0-9]{6}-[0-9a-f]{6}\",\"schritt\":[0-9]{1,6},\"was\":\"[a-z]{1,20}\",\"iv\":\"[A-Za-z0-9+/=]{16}\",\"ct\":\"");
        readonly string ordner;
        public Func<DateTime> Jetzt = () => DateTime.UtcNow;
        public SpurInhalte(string ordner) { this.ordner = ordner; }

        List<string> Dateien()
        {
            try { return Directory.GetFiles(ordner).Select(Path.GetFileName).Where(n => DateiRe.IsMatch(n)).OrderBy(n => n, StringComparer.Ordinal).ToList(); }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { return new List<string>(); }
        }
        /// Only encrypted lines: run, step, kind, nonce and ciphertext, nothing else.
        static bool Erlaubt(string zeile)
        {
            if (zeile == null || zeile.Length > 2000000) return false;
            var m = KopfRe.Match(zeile);
            if (!m.Success || zeile.Length < m.Length + 3 || !zeile.EndsWith("\"}", StringComparison.Ordinal)) return false;
            for (int i = m.Length; i < zeile.Length - 2; i++)
            { var c = zeile[i]; if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '+' || c == '/' || c == '=')) return false; }
            return true;
        }
        public bool Anhaengen(string zeile)
        {
            if (!Erlaubt(zeile)) return false;
            Aufraeumen(false);
            try
            {
                Directory.CreateDirectory(ordner);
                File.AppendAllText(Path.Combine(ordner, Jetzt().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) + ".jsonl"), zeile + "\n", new UTF8Encoding(false));
                return true;
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { return false; }
        }
        /// The encrypted lines of one run.
        public List<string> Lesen(string lauf)
        {
            var o = new List<string>(); var marke = "\"lauf\":\"" + lauf + "\"";
            foreach (var n in Dateien())
                try { o.AddRange(File.ReadLines(Path.Combine(ordner, n), Encoding.UTF8).Where(z => z.Contains(marke))); } catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { }
            return o;
        }
        public bool Aufraeumen(bool alles)
        {
            var grenze = Jetzt().AddDays(-Tage).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); var ok = true;
            foreach (var n in Dateien())
                if (alles || string.CompareOrdinal(n.Substring(0, 10), grenze) < 0)
                    try { File.Delete(Path.Combine(ordner, n)); } catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { ok = false; }
            return ok;
        }
    }
}
