// Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
// Dieselbe Logik liegt in harness/pruefung.js, pruefung.py und pruefung.swift; alle nutzen harness/regeln.json
// (hier als PruefRegeln von harness/einbauen.py erzeugt) und müssen bei tests/harness/faelle.json dasselbe liefern.
using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;

namespace Rosetta
{
    public sealed class PruefMuster
    {
        public readonly string Id, Art, Sicht, Person, Fremd, PersonCloud, FremdCloud;
        public readonly Regex Re;
        public PruefMuster(string id, string art, string sicht, string re, bool ignoreCase, string person, string fremd, string personCloud, string fremdCloud)
        {
            Id = id; Art = art; Sicht = sicht; Person = person; Fremd = fremd; PersonCloud = personCloud; FremdCloud = fremdCloud;
            Re = new Regex(re, RegexOptions.CultureInvariant | (ignoreCase ? RegexOptions.IgnoreCase : RegexOptions.None), TimeSpan.FromSeconds(3));
        }
    }

    public sealed class PruefErgebnis
    {
        public string Urteil = "frei";
        public string Text = "";
        public int Entfernt, Versteckt;
        public readonly List<string[]> Treffer = new List<string[]>();   // { id, art }
        public bool Hat(string id) { foreach (var t in Treffer) if (t[0] == id) return true; return false; }
    }

    public static class Pruefung
    {
        static readonly Dictionary<int, string> cache = new Dictionary<int, string>();
        static readonly object gate = new object();

        static int Rang(string u) { return u == "gestoppt" ? 2 : u == "markiert" ? 1 : 0; }

        static bool In(int cp, int[][] ranges)
        {
            for (int i = 0; i < ranges.Length; i++) if (cp >= ranges[i][0] && cp <= ranges[i][1]) return true;
            return false;
        }

        static string Fold(int cp)
        {
            if (cp < 128)
            {
                if (cp >= 65 && cp <= 90) return ((char)(cp + 32)).ToString();
                if ((cp >= 97 && cp <= 122) || (cp >= 48 && cp <= 57)) return ((char)cp).ToString();
                return " ";
            }
            string v;
            lock (gate) { if (cache.TryGetValue(cp, out v)) return v; }
            string ch = char.ConvertFromUtf32(cp);
            if (!PruefRegeln.Gleich.TryGetValue(ch, out v))
            {
                var sb = new StringBuilder();
                string d;
                try { d = ch.Normalize(NormalizationForm.FormKD); } catch (ArgumentException) { d = ch; }
                for (int i = 0; i < d.Length;)
                {
                    int p, len = 1;
                    if (char.IsHighSurrogate(d[i]) && i + 1 < d.Length && char.IsLowSurrogate(d[i + 1])) { p = char.ConvertToUtf32(d[i], d[i + 1]); len = 2; }
                    else p = d[i];
                    string c = d.Substring(i, len), same;
                    i += len;
                    if (In(p, PruefRegeln.Akzente)) continue;
                    if (p < 128) sb.Append(Fold(p));
                    else if (PruefRegeln.Gleich.TryGetValue(c, out same)) sb.Append(same);
                    else sb.Append(' ');
                }
                v = sb.ToString();
            }
            lock (gate) { cache[cp] = v; }
            return v;
        }

        // one code point at position i of s: value and length in UTF-16 units; a lone surrogate gives -1
        static int Cp(string s, int i, out int len)
        {
            char c = s[i];
            if (char.IsHighSurrogate(c) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1])) { len = 2; return char.ConvertToUtf32(c, s[i + 1]); }
            len = 1;
            return char.IsSurrogate(c) ? -1 : c;
        }

        static string Clean(string s, out int n, out int tags)
        {
            var sb = new StringBuilder(s.Length);
            n = 0; tags = 0;
            bool inTag = false;
            for (int i = 0; i < s.Length;)
            {
                int len, cp = Cp(s, i, out len);
                if (cp >= 0 && In(cp, PruefRegeln.MarkenZeichen)) { tags++; if (!inTag) { sb.Append(PruefRegeln.MarkeVersteckt); inTag = true; } }
                else
                {
                    inTag = false;
                    if (cp < 0 || In(cp, PruefRegeln.Still)) { }
                    else if (In(cp, PruefRegeln.Unsichtbar) || In(cp, PruefRegeln.ZusatzZeichen)) n++;
                    else sb.Append(s, i, len);
                }
                i += len;
            }
            return sb.ToString();
        }

        sealed class View { public string T; public List<int> S = new List<int>(), E = new List<int>(); }

        static void Views(string s, out View normal, out View kompakt)
        {
            normal = new View(); kompakt = new View();
            var a = new StringBuilder(s.Length); var b = new StringBuilder(s.Length);
            for (int i = 0; i < s.Length;)
            {
                int len, cp = Cp(s, i, out len);
                string f = cp < 0 ? " " : Fold(cp);
                for (int k = 0; k < f.Length; k++)
                {
                    char c = f[k];
                    if (c == ' ' && (a.Length == 0 || a[a.Length - 1] == ' ')) continue;
                    a.Append(c); normal.S.Add(i); normal.E.Add(i + len);
                }
                i += len;
            }
            for (int k = 0; k < a.Length; k++)
            {
                char c = a[k], z;
                if (c == ' ') continue;
                b.Append(PruefRegeln.Ziffern.TryGetValue(c, out z) ? z : c); kompakt.S.Add(normal.S[k]); kompakt.E.Add(normal.E[k]);
            }
            normal.T = a.ToString(); kompakt.T = b.ToString();
        }

        public static string Falten(string s) { int n, t; View a, b; Views(Clean(s ?? "", out n, out t), out a, out b); return a.T; }

        static void Hit(PruefErgebnis res, string id, string art, string u)
        {
            if (!res.Hat(id)) res.Treffer.Add(new[] { id, art });
            if (Rang(u) > Rang(res.Urteil)) res.Urteil = u;
        }

        /// <summary>quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte).</summary>
        public static PruefErgebnis Pruefen(string text, string quelle, bool cloud)
        {
            text = text ?? "";
            bool fremd = quelle != "person";
            var res = new PruefErgebnis { Text = text };
            int limit = fremd ? PruefRegeln.FremdZeichen : PruefRegeln.PersonZeichen;
            if (!fremd && text.Length > limit) { Hit(res, "zu-lang", "groesse", "gestoppt"); return res; }
            int n, tags;
            string s = Clean(text, out n, out tags);
            res.Versteckt = n + tags;
            if (tags > 0) Hit(res, "versteckt-marken", "versteckt", "markiert");
            if (n >= PruefRegeln.VerstecktAb) Hit(res, "versteckt", "versteckt", "markiert");
            if (fremd && s.Length > limit) { s = s.Substring(0, limit) + "\n" + PruefRegeln.MarkeGekuerzt; Hit(res, "gekuerzt", "groesse", "frei"); }
            View normal, kompakt;
            Views(s, out normal, out kompakt);
            var spans = new List<int[]>();   // start, end, 1 = injektion, 0 = geheimnis
            int count = 0;
            foreach (var m in PruefRegeln.Muster)
            {
                string u = fremd ? ((cloud ? m.FremdCloud : null) ?? m.Fremd) : ((cloud ? m.PersonCloud : null) ?? m.Person);
                if (u == null || u == "frei") continue;
                View view = m.Sicht == "roh" ? null : m.Sicht == "kompakt" ? kompakt : normal;
                string t = view != null ? view.T : s;
                try
                {
                    for (Match x = m.Re.Match(t); x.Success && count < PruefRegeln.TrefferHoechstens; x = x.NextMatch())
                    {
                        if (x.Length == 0) continue;
                        count++;
                        Hit(res, m.Id, m.Art, u);
                        int a = view != null ? view.S[x.Index] : x.Index, b = view != null ? view.E[x.Index + x.Length - 1] : x.Index + x.Length;
                        if (m.Art == "injektion" || m.Art == "geheimnis") spans.Add(new[] { a, b, m.Art == "injektion" ? 1 : 0 });
                    }
                }
                catch (RegexMatchTimeoutException) { Hit(res, "pruefung-zeit", "groesse", fremd ? "gestoppt" : "markiert"); }
            }
            if (fremd && spans.Count > 0)
            {
                var wide = new List<int[]>();
                foreach (var sp in spans)
                {
                    int i = sp[0], j = sp[1];
                    if (sp[2] == 1)
                    {
                        while (i > 0 && sp[0] - i < PruefRegeln.Rand && s[i - 1] != '\n') i--;
                        while (j < s.Length && j - sp[1] < PruefRegeln.Rand && s[j] != '\n') j++;
                    }
                    wide.Add(new[] { i, j, sp[2] });
                }
                wide.Sort((p, q) => p[0] != q[0] ? p[0].CompareTo(q[0]) : q[1].CompareTo(p[1]));
                var merged = new List<int[]>();
                foreach (var w in wide)
                {
                    var l = merged.Count > 0 ? merged[merged.Count - 1] : null;
                    if (l != null && w[0] <= l[1]) { if (w[1] > l[1]) l[1] = w[1]; if (w[2] == 1) l[2] = 1; }
                    else merged.Add(new[] { w[0], w[1], w[2] });
                }
                var sb = new StringBuilder(s.Length);
                int pos = 0;
                foreach (var w in merged) { sb.Append(s, pos, w[0] - pos); sb.Append(w[2] == 1 ? PruefRegeln.MarkeInjektion : PruefRegeln.MarkeGeheimnis); pos = w[1]; }
                sb.Append(s, pos, s.Length - pos);
                s = sb.ToString();
                res.Entfernt = merged.Count;
            }
            res.Text = fremd ? s : text;
            return res;
        }
    }
}
