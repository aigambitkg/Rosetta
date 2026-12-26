// Plan mit Freigabe im Fenster (Harness Schritt 3 B): Die App hält den Plan, den die Person freigegeben hat, und lässt nur seine
// Schritte zu. Die feste Regel steht in Plan.cs. Vorbild: linux/rosetta_app.py, Abschnitt „Plan mit Freigabe“.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;

namespace Rosetta
{
    partial class MainForm
    {
        static readonly Dictionary<string, string> PlanVorher = new Dictionary<string, string> { { "read", "tab_lesen" }, { "scroll", "tab_scrollen" }, { "info", "tab_ansehen" }, { "click", "tab_ansehen" } };   // what an action needs before anything is known about its effect
        static readonly string[] PlanFelder = { "plan", "planschritt", "planschritte", "planpflicht", "abgewiesen", "link" };   // only the app writes these into the trace
        Plan plan = new Plan(false);
        readonly Dictionary<string, int> planOffen = new Dictionary<string, int>();   // request of the page → the step of the plan it took
        readonly HashSet<string> planUnklar = new HashSet<string>();   // sent off to a tab: without an answer the step counts as done
        Dictionary<int, string> planZweck = new Dictionary<int, string>();
        Stopwatch planSeit = Stopwatch.StartNew();
        bool planZu;   // the person said no at a limit: nothing more in this run, and no second question

        /// A run begins without a plan: what was approved for one task never carries over to the next.
        void PlanNeu(bool pflicht)
        {
            plan = new Plan(pflicht); planOffen.Clear(); planUnklar.Clear(); planZweck = new Dictionary<int, string>(); planSeit = Stopwatch.StartNew(); planZu = false;
        }
        /// The switch "Plan vor Wirkung". On unless the person switched it off.
        static bool PlanPflicht(Dictionary<string, object> cfg)
        {
            object v; var c = Json.Sub(cfg, "chat");
            return !(c != null && c.TryGetValue("plan", out v) && v is bool && !(bool)v);
        }
        Dictionary<string, object> PlanStand()
        {
            return new Dictionary<string, object> { { "nummer", plan.Nummer }, { "abgleich", plan.Abgleich() }, { "abgewiesen", plan.Abgewiesen }, { "erfuellt", plan.Erfuellt() } };
        }
        /// The person's tools with a web address: id, name, sites.
        IEnumerable<Tuple<string, string, List<string>>> TabTools()
        {
            string[] names;
            try { names = Directory.GetFiles(Path.Combine(dataDir, "tools"), "*.json").Select(Path.GetFileName).OrderBy(n => n, StringComparer.Ordinal).Take(2000).ToArray(); }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { yield break; }
            foreach (var n in names)
            {
                var t = ReadJson("tools", n); var stem = Path.GetFileNameWithoutExtension(n);
                var hosts = new List<string> { TabSite(Json.Str(t, "adresse")) };
                object pages;
                if (t.TryGetValue("unterseiten", out pages) && pages is IList) foreach (var u in (IList)pages) hosts.Add(TabSite(Json.Str(Json.Obj(u), "adresse")));
                var id = Json.Str(t, "id"); var name = TabClean(Json.Str(t, "name"), 80);
                yield return Tuple.Create(id == "" ? stem : id, name == "" ? stem : name, hosts.Where(h => h != "").ToList());
            }
        }
        /// Where an address belongs: to a tool of the person (allowed for the AI or not) or to a website.
        string PlanOrt(string url)
        {
            var site = TabSite(url); if (site == "") return "";
            var tool = Json.Str(SpurOrt(url), "tool");
            if (tool == "") { var t = TabTools().FirstOrDefault(x => TabSiteIn(site, x.Item3)); if (t != null) tool = t.Item1; }
            return tool != "" ? "t:" + tool : "h:" + site;
        }
        /// Refused by the rule, never asked. Written down before the AI hears of it.
        Dictionary<string, object> PlanNein(string grund, string werkzeug, string ort)
        {
            if (grund == "haltepunkt" || grund == "grenze") plan.Nein(grund);   // decided by the person; the rule itself counts its own
            Func<string, string> teil = p => ort.StartsWith(p, StringComparison.Ordinal) ? ort.Substring(2) : "";
            spur.Eintrag(LaufAktiv(), "plan", new Dictionary<string, object> { { "aktion", "abgewiesen" }, { "werkzeug", werkzeug }, { "tool", teil("t:") }, { "seite", teil("h:") }, { "grund", grund }, { "plan", plan.Nummer } });
            return new Dictionary<string, object> { { "error", Plan.Grund[grund] }, { "gesperrt", true }, { "plan", grund } };
        }
        /// Takes the step of the plan this action belongs to and stops at a breakpoint. null: go on, otherwise the refusal.
        Dictionary<string, object> PlanNehmen(string rid, string werkzeug, string ort = "")
        {
            try
            {
                var nr = 0; var grund = planZu ? "grenze" : plan.Nehmen(werkzeug, ort, out nr);
                if (grund != "") return PlanNein(grund, werkzeug, ort);
                if (nr == 0) return null;
                planOffen[rid] = nr;
                if (!plan.Halt(nr)) return null;
                string zweck; planZweck.TryGetValue(nr, out zweck);
                if (!TabConfirm(Tr("Haltepunkt: Weiter mit Schritt " + nr + " des Plans?", "Breakpoint: continue with step " + nr + " of the plan?"),
                        new[] { zweck ?? "", Tr("Diesen Halt hast du im Plan gesetzt.", "You set this stop in the plan.") }, null, "", "haltepunkt", new Dictionary<string, object>()))
                { var no = PlanNein("haltepunkt", werkzeug, ort); no["abgelehnt"] = true; return no; }
                plan.HaltWeiter(nr);
                return null;
            }
            catch (SpurFehler) { return SpurNein(); }
        }
        /// The refusal, or null and the step, for something without an effect.
        Dictionary<string, object> PlanFrei(string werkzeug, string ort, out int nr)
        {
            nr = 0;
            try { var grund = planZu ? "grenze" : plan.FreiNutzen(werkzeug, ort, out nr); return grund != "" ? PlanNein(grund, werkzeug, ort) : null; }
            catch (SpurFehler) { return SpurNein(); }
        }
        /// For an address the AI wants to open. Free is only what the person stored for a tool; every other address needs its step.
        Dictionary<string, object> PlanOeffnen(string rid, string url, out int frei)
        {
            frei = 0; var ort = PlanOrt(url);
            return TabKnown(url) ? PlanFrei("tab_oeffnen", ort, out frei) : PlanNehmen(rid, "tab_oeffnen", ort);
        }
        /// The action is over. It counts when it worked and also when it was sent off and nobody can say what became of it.
        int PlanFertig(string rid, bool gelungen)
        {
            int nr; if (!planOffen.TryGetValue(rid, out nr)) nr = 0;
            planOffen.Remove(rid);
            var gezaehlt = planUnklar.Remove(rid) || gelungen;
            plan.Fertig(nr, gezaehlt);
            return nr;
        }
        /// The step of the plan, for the window in which the person confirms the single action.
        List<string> PlanZeile(string rid)
        {
            int nr; string zweck; var o = new List<string>();
            if (!planOffen.TryGetValue(rid, out nr)) return o;
            planZweck.TryGetValue(nr, out zweck);
            o.Add(Tr("Plan, Schritt " + nr + ": ", "Plan, step " + nr + ": ") + (string.IsNullOrEmpty(zweck) ? Tr("ohne Angabe", "not stated") : zweck));
            return o;
        }
        /// At a limit of the run the app asks in its own window. False: the run ends here.
        bool PlanGrenze()
        {
            while (!planZu)
            {
                Func<int> minuten = () => (int)planSeit.Elapsed.TotalMinutes;
                var m = minuten(); var art = plan.Grenze(m);
                if (art == "") return true;
                var was = art == "modell" ? Tr(plan.Zahl(art) + " Anfragen an das Modell", plan.Zahl(art) + " requests to the model") : art == "werkzeug" ? Tr(plan.Zahl(art) + " Werkzeuge", plan.Zahl(art) + " tool calls")
                    : art == "freigabe" ? Tr(plan.Zahl(art) + " Freigaben", plan.Zahl(art) + " approvals") : Tr(m + " Minuten", m + " minutes");
                if (TabConfirm(Tr("Diese Aufgabe dauert länger als üblich. Soll die KI weitermachen?", "This task is taking longer than usual. Should the AI go on?"),
                        new[] { Tr("Bisher: ", "So far: ") + was + ".", Tr("Bei Nein hält sie an. Was schon geschehen ist, bleibt.", "If you say no it stops. What has already happened stays.") }, null, "", "grenze", new Dictionary<string, object>()))
                    plan.Verlaengern(art, minuten());
                else planZu = true;
            }
            return false;
        }
        /// Takes over a plan the person approved in the chat. A new plan replaces the old one, which is settled first.
        Dictionary<string, object> PlanSetzen(object roh)
        {
            Func<string, Dictionary<string, object>> fehler = t => new Dictionary<string, object> { { "ok", true }, { "fehler", t } };
            var liste = new List<object>(); var zweck = new Dictionary<int, string>();
            if (roh is IList)
                foreach (var x in (IList)roh)
                {
                    var d = new Dictionary<string, object>(Json.Obj(x) ?? new Dictionary<string, object>());
                    var tool = Json.Str(d, "tool");
                    d["ort"] = tool != "" ? "t:" + Cut(tool, 120) : PlanOrt(Json.Str(d, "adresse"));
                    liste.Add(d); zweck[liste.Count] = TabClean(Json.Str(d, "zweck"), 200);
                }
            if (!plan.Pflicht) return fehler("Der Schalter „Plan vor Wirkung“ ist aus. Es braucht keinen Plan.");
            List<PlanSchritt> schritte; var f = plan.Lesen(liste, out schritte);
            if (f != "") return fehler(f);
            if (plan.Nummer > 0) PlanAbgleich();
            spur.Eintrag(lauf, "plan", new Dictionary<string, object> { { "aktion", "freigegeben" }, { "plan", plan.Nummer + 1 }, { "planschritte", Plan.Liste(schritte) } });
            plan.Setzen(schritte); planZweck = zweck;
            return new Dictionary<string, object> { { "ok", true }, { "plan", PlanStand() } };
        }
        /// Planned against done, by counting. Written when a plan is replaced and when the run ends.
        void PlanAbgleich()
        {
            if (plan.Nummer == 0 && plan.Abgewiesen == 0) return;
            spur.Eintrag(lauf, "plan", new Dictionary<string, object> { { "aktion", "abgleich" }, { "plan", plan.Nummer }, { "planschritte", plan.Abgleich() }, { "abgewiesen", plan.Abgewiesen }, { "ergebnis", plan.Erfuellt() ? "erfuellt" : "offen" } });
        }
        static Dictionary<string, object> PlanOhne(Dictionary<string, object> daten) { return daten.Where(k => !PlanFelder.Contains(k.Key)).ToDictionary(k => k.Key, k => k.Value); }
        /// A tool call of the model, before it runs. Tools that act in the page alone are decided here; for tabs the app decides
        /// again when the action arrives, because only then it knows the address.
        Dictionary<string, object> PlanWerkzeug(Dictionary<string, object> daten)
        {
            var w = Json.Str(daten, "werkzeug"); var frei = 0; var nein = ""; var d = PlanOhne(daten);
            var weiter = PlanGrenze();
            plan.Zaehlen("werkzeug");
            var wirkt = Plan.Wirkt(w) && !Plan.ImTab(w);
            if (!weiter) nein = "grenze";
            else if (Plan.ImTab(w)) nein = plan.Vorab(w);
            else if (!wirkt && w != "plan_vorlegen") nein = plan.FreiNutzen(w, "", out frei);
            if (frei > 0) d["planschritt"] = frei;
            var nr = spur.Start(lauf, "werkzeug", d, "oberflaeche"); var rid = "werkzeug-" + nr;
            var res = new Dictionary<string, object> { { "ok", true }, { "schritt", nr } };
            if (nein != "") res["nein"] = PlanNein(nein, w, "");
            else if (wirkt)
            {
                var no = PlanNehmen(rid, w);
                if (no != null && Json.True(no, "spur")) throw new SpurFehler("plan");
                if (no != null) { PlanFertig(rid, false); res["nein"] = no; }
            }
            int p; res["planschritt"] = planOffen.TryGetValue(rid, out p) ? p : frei;
            return res;
        }
    }
}
