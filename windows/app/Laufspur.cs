// Laufspur im Fenster (Harness Schritt 3 A): Die App schreibt jeden Schritt eines KI-Laufs selbst auf, bevor er beginnt und mit
// dem Ergebnis. Schreiben und Prüfsummen: Spur.cs. Vorbild: linux/rosetta_app.py, Abschnitt „Laufspur“.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Rosetta
{
    partial class MainForm
    {
        /// A step that belongs to a request of the page and waits for its result.
        sealed class SpurOffen { public SpurLauf Lauf; public int Nr; public string Art = "", Datei; public int Gesendet = -1; public bool Gestoppt; public Stopwatch Seit = Stopwatch.StartNew(); }
        static readonly string InhalteDir = Path.Combine(LocalDir, "laufinhalte");   // contents of AI runs: only with the switch on, encrypted, never in the data folder
        static readonly Dictionary<string, string> SpurAktion = new Dictionary<string, string> { { "read", "lesen" }, { "scroll", "scrollen" }, { "info", "ansehen" }, { "click", "klick" }, { "type", "eingabe" }, { "select", "auswahl" } };
        const int WegeMax = 20;
        readonly List<SpurLauf> wege = new List<SpurLauf>();   // open runs of workflows with several ways
        Spur spur; SpurLauf lauf;
        readonly SpurInhalte inhalte = new SpurInhalte(InhalteDir);
        readonly Dictionary<string, SpurOffen> spurOffen = new Dictionary<string, SpurOffen>();
        List<string> spurWeg = new List<string>();

        /// A freshly loaded page: a run that was open stays without an end and shows as broken off.
        void SpurNeu()
        {
            lauf = null; wege.Clear(); spurOffen.Clear(); PlanNeu(false);
            spur = new Spur(dataDir, z => Js("window.__appSpur&&window.__appSpur(" + Json.Enc(z) + ");"));
            inhalte.Aufraeumen(false);
            object m; ReadJson("einstellungen", "cockpit.json").TryGetValue("laufspur_monate", out m);
            spurWeg = spur.Aufraeumen(m is int ? (int)m : 12);
        }
        static Dictionary<string, object> SpurNein() { return new Dictionary<string, object> { { "error", Spur.Fehler }, { "spur", true } }; }

        /// Which model a request goes to and where it runs, from the settings and not from what the page says.
        static Dictionary<string, object> SpurModell(Dictionary<string, object> cfg, string provider)
        {
            if (provider == "lokal") return new Dictionary<string, object> { { "anbieter", "lokal" }, { "ort", "geraet" }, { "modell", Json.Str(Json.Sub(cfg, "lokal"), "modell").Trim() } };
            if (provider != "anthropic") return new Dictionary<string, object> { { "anbieter", "unbekannt" } };
            var model = Json.Str(Json.Sub(cfg, "anthropic"), "modell");
            return new Dictionary<string, object> { { "anbieter", "anthropic" }, { "ort", "cloud" }, { "modell", AiModels.Contains(model) ? model : AiModels[0] } };
        }
        /// The running run. Whoever acts without having started one gets a run of its own, so nothing stays without a trace.
        SpurLauf LaufAktiv()
        {
            if (lauf == null)
            {
                PlanNeu(PlanPflicht(ReadJson("einstellungen", "ki-modelle.json")));
                lauf = spur.Beginn(new Dictionary<string, object> { { "weg", "chat" }, { "quelle", "ohne-anmeldung" }, { "fassung", PruefRegeln.Fassung }, { "planpflicht", plan.Pflicht } });
            }
            return lauf;
        }
        /// Notes the step before it happens. False: not written, the caller does nothing.
        bool SpurAuf(string rid, string art, Dictionary<string, object> daten, SpurLauf in_ = null)
        {
            try { var l = in_ ?? LaufAktiv(); spurOffen[rid] = new SpurOffen { Lauf = l, Nr = spur.Start(l, art, daten), Art = art }; return true; }
            catch (SpurFehler) { return false; }
        }
        /// Notes the result of the step that belongs to this request. False: not written, the run must stop.
        bool SpurZu(string rid, string ergebnis, Dictionary<string, object> daten)
        {
            SpurOffen o;
            if (!spurOffen.TryGetValue(rid, out o)) return true;
            spurOffen.Remove(rid);
            var d = new Dictionary<string, object>(daten); d["dauer_ms"] = o.Seit.ElapsedMilliseconds;
            if (o.Art == "modell")
            {
                if (o.Gesendet >= 0) { d["zeichen_gesendet"] = o.Gesendet; d["datei"] = o.Datei ?? ""; }
                else if (ergebnis != "ok") ergebnis = o.Gestoppt ? "gestoppt" : "nicht-gesendet";
            }
            d["ergebnis"] = ergebnis;
            try { spur.Ende(o.Lauf, o.Nr, d); return true; } catch (SpurFehler) { return false; }
        }
        /// The verdict of the input check, also when nothing was found: with it the trace shows that the check ran.
        bool SpurCheck(SpurLauf l, string quelle, PruefSumme c, int texte)
        {
            var d = c.Dict(); d["quelle"] = quelle; d["texte"] = texte; d["fassung"] = PruefRegeln.Fassung; d["stufe"] = chatStufe;
            try { spur.Eintrag(l, "pruefung", d); return true; } catch (SpurFehler) { return false; }
        }
        /// Site (without path) and tool of an address, for the trace.
        Dictionary<string, object> SpurOrt(string url)
        {
            var site = TabSite(url); var tool = ""; var grants = TabGrants();
            if (site != "")
                foreach (var k in grants.Keys.OrderBy(x => x, StringComparer.Ordinal))
                {
                    object gh = null; var g = Json.Sub(grants, k); if (g != null) g.TryGetValue("hosts", out gh);
                    if (g != null && TabSiteIn(site, TabStrings(gh))) { tool = k; break; }
                }
            return new Dictionary<string, object> { { "seite", site }, { "tool", tool } };
        }
        Dictionary<string, object> SpurTabZu(string rid, Dictionary<string, object> res)
        {
            SpurOffen o;
            if (!spurOffen.TryGetValue(rid, out o)) return res;
            var ok = true; var p = Json.Sub(res, "pruefung");
            if (p != null)
            {
                var pd = new Dictionary<string, object>(p) { { "quelle", "tab" }, { "texte", 1 }, { "fassung", PruefRegeln.Fassung }, { "stufe", chatStufe } };
                try { spur.Eintrag(o.Lauf, "pruefung", pd); } catch (SpurFehler) { ok = false; }
            }
            var erg = Json.True(res, "abgelehnt") ? "abgelehnt" : Json.True(res, "gesperrt") ? "gesperrt" : res.ContainsKey("error") ? "fehler" : "ok";
            var d = new Dictionary<string, object> { { "freigabe", Json.True(res, "freigabe") }, { "element", Json.Str(res, "element") } };
            object v; var frei = 0;
            if (res.TryGetValue("plan_frei", out v)) { frei = (int)v; res.Remove("plan_frei"); }
            if (plan.Pflicht && !planOffen.ContainsKey(rid) && (Json.True(res, "navigiert") || res.ContainsKey("tab"))) d["link"] = true;   // a plain link or an address the person stored: free, used up no step of the plan
            if (res.TryGetValue("tab", out v) && v is int) d["tab"] = v;
            if (res.TryGetValue("result", out v) && v is string)
            {
                d["zeichen"] = ((string)v).Length;
                var inner = TabParse((string)v);
                if (Json.True(inner, "gestoppt")) erg = "gestoppt";
                else if (inner.Count == 0 || Json.Str(inner, "fehler") != "") erg = "fehler";
            }
            var nr = PlanFertig(rid, erg == "ok"); if (nr == 0) nr = frei;
            if (nr > 0) d["planschritt"] = nr;
            if (SpurZu(rid, erg, d) && ok) return res;
            var no = SpurNein(); no["stufe"] = chatStufe; return no;
        }
        /// The tools the model asked for in its answer, in order. The trace compares them with what was carried out.
        static string[] ChatCalls(object data)
        {
            var d = Json.Obj(data); var o = new List<string>(); object v;
            Func<Dictionary<string, object>, string> name = x => { var n = Json.Str(x, "name"); return n == "" ? "ohne-namen" : n; };
            if (d == null) return new string[0];
            if (d.TryGetValue("content", out v) && v is IList) { foreach (var b in (IList)v) if (Json.Str(Json.Obj(b), "type") == "tool_use") o.Add(name(Json.Obj(b))); return o.ToArray(); }
            var m = Json.Sub(d, "message");
            if (m != null && m.TryGetValue("tool_calls", out v) && v is IList) foreach (var c in (IList)v) { var f = Json.Sub(Json.Obj(c), "function"); if (f != null) o.Add(name(f)); }
            return o.ToArray();
        }
        /// Kinds of stored contents that go along: the names of the data blocks in the system text.
        static string[] ChatSources(Dictionary<string, object> inner)
        {
            object v; var text = "";
            if (inner.TryGetValue("system", out v) && v is string) text = (string)v;
            else text = string.Join("\n", ((IList)inner["messages"]).Cast<object>().Select(Json.Obj).Where(m => Json.Str(m, "role") == "system").Select(m => Json.Str(m, "content")));
            return Regex.Matches(text, "^DATEN-ANFANG [a-z0-9]{12,40} quelle=([a-z-]{1,40})", RegexOptions.Multiline | RegexOptions.CultureInvariant).Cast<Match>().Select(m => m.Groups[1].Value).Distinct().OrderBy(x => x, StringComparer.Ordinal).ToArray();
        }

        /// What only the page knows (tools, cards in the chat, its own early check) is reported here and marked as such.
        void LaufMessage(Dictionary<string, object> body)
        {
            var rid = Json.Str(body, "id"); var was = Json.Str(body, "aktion"); var art = Json.Str(body, "art");
            var daten = Json.Sub(body, "daten") ?? new Dictionary<string, object>();
            Action<Dictionary<string, object>> reply = r => Js("window.__appLauf&&window.__appLauf(" + Json.Enc(rid) + "," + Json.Enc(r) + ");");
            Func<bool, Dictionary<string, object>> ok = b => new Dictionary<string, object> { { "ok", b } };
            Action<string> no = msg => reply(new Dictionary<string, object> { { "ok", false }, { "error", msg } });
            var an = Json.True(config, "laufinhalte");
            switch (was)
            {
                case "lesen": reply(new Dictionary<string, object> { { "ok", true }, { "dateien", AuditFiles(spur.Ordner, SpurFileLimit) }, { "mcp", McpLogTail() }, { "inhalte", InhalteState() } }); return;
                case "schalter": reply(InhalteSwitch(Json.True(body, "an"))); return;
                case "schluessel": if (an) reply(new Dictionary<string, object> { { "ok", true }, { "schluessel", Vault.Get(Vault.Inhalte) } }); else reply(ok(false)); return;
                case "inhalt": reply(ok(an && inhalte.Anhaengen(Json.Str(body, "zeile")))); return;
                case "inhaltLesen": reply(new Dictionary<string, object> { { "ok", true }, { "zeilen", inhalte.Lesen(Spur.Kennung(Json.Str(body, "lauf"))) } }); return;
            }
            try
            {
                if (was == "wegStart" || was == "weg" || was == "wegEnde") { reply(WegMessage(was, body, daten)); return; }
                if (was == "start")
                {
                    var cfg = ReadJson("einstellungen", "ki-modelle.json");
                    if (!Json.True(cfg, "an")) { no("KI ist in den Einstellungen ausgeschaltet."); return; }
                    lauf = null; PlanNeu(PlanPflicht(cfg));
                    lauf = spur.Beginn(new Dictionary<string, object>(SpurModell(cfg, Json.Str(body, "provider"))) { { "weg", "chat" }, { "fassung", PruefRegeln.Fassung }, { "stufe", chatStufe },
                        { "pseudonym", Json.True(daten, "pseudonym") }, { "inhalte", an }, { "planpflicht", plan.Pflicht } });
                    reply(new Dictionary<string, object> { { "ok", true }, { "lauf", lauf.Id }, { "planpflicht", plan.Pflicht } });
                    return;
                }
                if (lauf == null || Json.Str(body, "lauf") != lauf.Id) { no("Diesen Lauf gibt es nicht (mehr)."); return; }
                if (was == "ende") { var stand = PlanStand(); PlanAbgleich(); var l = lauf; lauf = null; var r = spur.Schluss(l, daten); r["ok"] = true; r["plan"] = stand; reply(r); return; }
                if (was == "plan") { object roh; daten.TryGetValue("schritte", out roh); reply(PlanSetzen(roh)); return; }
                if (was == "schritt" && art == "werkzeug") { reply(PlanWerkzeug(daten)); return; }
                if (was == "schritt" && art == "freigabe") { plan.Zaehlen("freigabe"); reply(new Dictionary<string, object> { { "ok", true }, { "schritt", spur.Start(lauf, art, daten, "oberflaeche") } }); return; }
                if (was == "schrittEnde")
                {
                    object nr; Tuple<string, string, int> o = null; body.TryGetValue("schritt", out nr);
                    if (!(nr is int) || !lauf.Offen.TryGetValue((int)nr, out o) || o.Item2 != "oberflaeche") { no("Diesen Schritt hat die Oberfläche nicht gemeldet."); return; }
                    var d = PlanOhne(daten); var p = PlanFertig("werkzeug-" + nr, Json.Str(daten, "ergebnis") == "ok");
                    if (p > 0) d["planschritt"] = p;
                    spur.Ende(lauf, (int)nr, d); reply(new Dictionary<string, object> { { "ok", true }, { "plan", PlanStand() } }); return;
                }
                if (was == "eintrag" && art == "pruefung") { reply(new Dictionary<string, object> { { "ok", true }, { "schritt", spur.Eintrag(lauf, "pruefung", daten, "oberflaeche") } }); return; }
            }
            catch (SpurFehler) { var r = SpurNein(); r["ok"] = false; reply(r); return; }
            no("Diese Meldung kennt die App nicht.");
        }

        /// A workflow with several ways is a run of its own, also without AI and beside a run of the chat.
        Dictionary<string, object> WegMessage(string was, Dictionary<string, object> body, Dictionary<string, object> daten)
        {
            Func<int, Dictionary<string, object>> ok = nr => { var r = new Dictionary<string, object> { { "ok", true } }; if (nr > 0) r["schritt"] = nr; return r; };
            Func<string, Dictionary<string, object>> no = msg => new Dictionary<string, object> { { "ok", false }, { "error", msg } };
            if (was == "wegStart")
            {
                var d = new Dictionary<string, object> { { "weg", "ablauf-weg" } }; object v;
                foreach (var k in new[] { "ablauf", "fassung", "schritte" }) if (daten.TryGetValue(k, out v)) d[k] = v;
                var neu = spur.Beginn(d);
                if (wege.Count >= WegeMax) wege.RemoveAt(0);   // the oldest stays without an end and shows as broken off
                wege.Add(neu);
                return new Dictionary<string, object> { { "ok", true }, { "lauf", neu.Id } };
            }
            var id = Json.Str(body, "lauf"); var l = wege.FirstOrDefault(x => x.Id == id);
            if (l == null) return no("Diesen Lauf gibt es nicht (mehr).");
            if (was == "wegEnde") { var r = spur.Schluss(l, daten); wege.Remove(l); r["ok"] = true; return r; }
            var phase = Json.Str(body, "phase"); object n;
            if (phase == "start") return ok(spur.Start(l, "weg", daten, "oberflaeche"));
            if (phase == "eintrag") return ok(spur.Eintrag(l, "weg", daten, "oberflaeche"));
            if (phase == "ende" && body.TryGetValue("schritt", out n) && n is int && l.Offen.ContainsKey((int)n)) { spur.Ende(l, (int)n, daten); return ok(0); }
            return no("Diesen Schritt hat die Oberfläche nicht gemeldet.");
        }

        /// The last lines of the log of Claude Desktop (tools only, no contents), for the view "KI-Läufe".
        string McpLogTail()
        {
            const int max = 400000;
            try
            {
                using (var fs = new FileStream(Path.Combine(dataDir, "einstellungen", "mcp-protokoll.jsonl"), FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                using (var ms = new MemoryStream())
                {
                    var cut = fs.Length > max; if (cut) fs.Seek(-max, SeekOrigin.End);
                    fs.CopyTo(ms); var text = Encoding.UTF8.GetString(ms.ToArray());
                    return cut ? text.Substring(text.IndexOf('\n') + 1) : text;
                }
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { return ""; }
        }

        // ----- contents of the runs: off by default, this computer only, key in the Windows credential manager -----
        Dictionary<string, object> InhalteState() { return new Dictionary<string, object> { { "an", Json.True(config, "laufinhalte") }, { "moeglich", true }, { "tage", SpurInhalte.Tage } }; }
        Dictionary<string, object> InhalteSwitch(bool an)
        {
            if (an)
            {
                if (Vault.Get(Vault.Inhalte) == "")
                {
                    var b = new byte[32]; using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
                    Vault.Set(Convert.ToBase64String(b), Vault.Inhalte);
                }
                if (Vault.Get(Vault.Inhalte) == "") return new Dictionary<string, object> { { "ok", false }, { "error", "Der Schlüsselbund steht nicht zur Verfügung. Ohne ihn speichert Rosetta keine Inhalte." } };
                config["laufinhalte"] = true; SaveConfig();
                return new Dictionary<string, object> { { "ok", true }, { "inhalte", InhalteState() } };
            }
            config.Remove("laufinhalte"); SaveConfig();
            var weg = inhalte.Aufraeumen(true);
            Vault.Set("", Vault.Inhalte);
            return new Dictionary<string, object> { { "ok", weg }, { "inhalte", InhalteState() } };
        }
    }
}
