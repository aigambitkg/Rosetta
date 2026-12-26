// Plan mit Freigabe (Harness Schritt 3 B), wortgleich im Ergebnis mit linux/rosetta_plan.py (dort stehen die Regeln).
// Prüft tests/plan_faelle.py mit denselben Fällen. Keine Abhängigkeit vom Fenster, damit die Prüfung die Datei allein bauen kann.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;

namespace Rosetta
{
    class PlanSchritt
    {
        public int Nr, Hoechstens = 1, Getan, Frei, Offen;
        public string Werkzeug = "", Ort = "";
        public bool Halt;
        public bool Passt(string werkzeug, string ort) { return Werkzeug == werkzeug && Ort == ort; }
    }

    /// The plan of one run. Without "pflicht" (switch off) it only counts for the limits.
    class Plan
    {
        static readonly string[] Wirkung = { "aufgabe_anlegen", "notiz_anlegen", "tool_erstellen", "vorlage_erstellen", "ablauf_erstellen", "standard_erstellen",
            "tab_oeffnen", "tab_klicken", "tab_tippen", "tab_absenden", "tab_auswaehlen" };
        static readonly string[] Lesend = { "ablauf_lesen", "ablauf_starten", "vorlage_ausfuellen", "aufgaben_lesen", "text_kopieren", "tabs_auflisten", "tab_lesen", "tab_scrollen" };
        const int MaxSchritte = 30, MaxMal = 20;
        static readonly string[] Zaehler = { "modell", "werkzeug", "freigabe" };
        static readonly Dictionary<string, int> GrenzenWerk = new Dictionary<string, int> { { "modell", 40 }, { "werkzeug", 80 }, { "freigabe", 30 }, { "minuten", 30 } };
        public static readonly Dictionary<string, string> Grund = new Dictionary<string, string>
        {
            { "kein-plan", "Dafür braucht es einen freigegebenen Plan. Nichts ausgeführt. Lege ihn mit plan_vorlegen vor." },
            { "nicht-im-plan", "Das steht nicht im freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person." },
            { "anderer-ort", "Diese Seite gehört nicht zum freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person." },
            { "reihenfolge", "Dieser Schritt ist im freigegebenen Plan nicht an der Reihe. Nichts ausgeführt. Halte die Reihenfolge ein oder lege mit plan_vorlegen einen geänderten Plan vor." },
            { "aufgebraucht", "Dieser Schritt ist schon so oft gelaufen wie freigegeben. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor." },
            { "haltepunkt", "Die Person hat am Haltepunkt angehalten. Nichts ausgeführt. Mach nichts weiter und frag, wie es weitergehen soll." },
            { "grenze", "Dieser Lauf hat seine Grenze erreicht und die Person hat nicht verlängert. Mach nichts weiter und fasse zusammen, was offen ist." },
        };
        public static bool Wirkt(string werkzeug) { return Wirkung.Contains(werkzeug); }
        public static bool ImTab(string werkzeug) { return werkzeug.StartsWith("tab_", StringComparison.Ordinal); }

        public readonly bool Pflicht;
        public int Nummer, Abgewiesen;   // Nummer 0: no plan approved yet
        public List<PlanSchritt> Schritte = new List<PlanSchritt>();
        int pos;   // index among the steps with an effect
        readonly Dictionary<string, int> zahl = Zaehler.ToDictionary(k => k, k => 0);
        readonly Dictionary<string, int> grenzen = new Dictionary<string, int>(GrenzenWerk);
        public Plan(bool pflicht) { Pflicht = pflicht; }

        // ----- the plan -----
        /// Only known tools, a place for everything in a tab, and numbers within the limits. Returns the error or "".
        public string Lesen(object roh, out List<PlanSchritt> schritte)
        {
            schritte = new List<PlanSchritt>();
            if (Schritte.Any(s => s.Offen > 0)) return "Ein Schritt des alten Plans läuft noch.";
            var liste = roh as IList;
            if (liste == null || liste.Count < 1 || liste.Count > MaxSchritte) return "Ein Plan hat 1 bis " + MaxSchritte + " Schritte.";
            var o = new List<PlanSchritt>();
            foreach (var x in liste)
            {
                var d = x as Dictionary<string, object> ?? new Dictionary<string, object>(); object w, ort, mal, halt; var nr = o.Count + 1;
                d.TryGetValue("werkzeug", out w); d.TryGetValue("ort", out ort); d.TryGetValue("hoechstens", out mal); d.TryGetValue("halt", out halt);
                var s = new PlanSchritt { Nr = nr, Werkzeug = w as string ?? "", Halt = halt is bool && (bool)halt };
                if (!Wirkung.Contains(s.Werkzeug) && !Lesend.Contains(s.Werkzeug)) return "Schritt " + nr + " nennt kein bekanntes Werkzeug.";
                if (ImTab(s.Werkzeug))
                {
                    s.Ort = ort as string ?? "";
                    if (s.Ort.Length < 3 || (!s.Ort.StartsWith("t:", StringComparison.Ordinal) && !s.Ort.StartsWith("h:", StringComparison.Ordinal))) return "Schritt " + nr + " nennt kein Tool und keine Adresse.";
                }
                if (mal is int && (int)mal >= 1 && (int)mal <= MaxMal) s.Hoechstens = (int)mal;
                o.Add(s);
            }
            schritte = o;
            return "";
        }
        public void Setzen(List<PlanSchritt> schritte) { Schritte = schritte; pos = 0; Nummer++; }
        /// The approved steps as identifiers, for the trace.
        public static string[] Liste(List<PlanSchritt> schritte) { return schritte.Select(s => s.Nr + ":" + s.Werkzeug + ":" + s.Hoechstens + (s.Halt ? ":halt" : "") + ":" + (s.Ort == "" ? "-" : s.Ort)).ToArray(); }
        /// Planned against done, by counting: step, done, at most, free.
        public string[] Abgleich() { return Schritte.Select(s => s.Nr + ":" + s.Getan + ":" + s.Hoechstens + ":" + s.Frei).ToArray(); }
        public bool Erfuellt() { return Wirkend().All(s => s.Getan + s.Frei > 0); }

        // ----- the rule -----
        List<PlanSchritt> Wirkend() { return Schritte.Where(s => Wirkung.Contains(s.Werkzeug)).ToList(); }
        /// Index of the step this action belongs to: the current one, or the next one once the current one has happened. -1: none.
        int Wahl(List<PlanSchritt> e, string werkzeug, string ort)
        {
            if (pos >= e.Count) return -1;
            var jetzt = e[pos];
            if (jetzt.Passt(werkzeug, ort) && jetzt.Getan + jetzt.Offen < jetzt.Hoechstens) return pos;
            if (pos + 1 < e.Count && jetzt.Getan + jetzt.Frei > 0 && jetzt.Offen == 0 && e[pos + 1].Passt(werkzeug, ort)) return pos + 1;
            return -1;
        }
        public string Nein(string grund) { Abgewiesen++; return grund; }

        /// What is certain before the place is known: input and choices in a tab always need a step of the plan.
        public string Vorab(string werkzeug)
        {
            if (!Pflicht || (werkzeug != "tab_tippen" && werkzeug != "tab_auswaehlen")) return "";
            if (Nummer == 0) return Nein("kein-plan");
            return Schritte.Any(s => s.Werkzeug == werkzeug || (werkzeug == "tab_tippen" && s.Werkzeug == "tab_absenden")) ? "" : Nein("nicht-im-plan");
        }
        /// An action with an effect. The step is taken before anything happens; with a reason nothing happens.
        public string Nehmen(string werkzeug, string ort, out int nr)
        {
            nr = 0;
            if (!Pflicht) return "";
            if (Nummer == 0) return Nein("kein-plan");
            var e = Wirkend(); var i = Wahl(e, werkzeug, ort);
            if (i >= 0) { pos = i; e[i].Offen++; nr = e[i].Nr; return ""; }
            var passt = e.Where(s => s.Passt(werkzeug, ort)).ToList();
            return Nein(passt.Count == 0 ? "nicht-im-plan" : passt.All(s => s.Getan + s.Offen >= s.Hoechstens) ? "aufgebraucht" : "reihenfolge");
        }
        /// Something the app itself found to be without an effect. While a plan holds, only its tools and places.
        public string FreiNutzen(string werkzeug, string ort, out int nr)
        {
            nr = 0;
            if (!Pflicht || Nummer == 0) return "";
            if (ImTab(werkzeug)) { if (!Schritte.Any(s => s.Ort == ort)) return Nein("anderer-ort"); }
            else if (!Schritte.Any(s => s.Werkzeug == werkzeug) && !(werkzeug == "tabs_auflisten" && Schritte.Any(s => ImTab(s.Werkzeug)))) return Nein("nicht-im-plan");
            PlanSchritt x;
            if (Wirkung.Contains(werkzeug))   // a plain link, a stored address: the step counts as happened, its number stays available
            {
                var e = Wirkend(); var i = Wahl(e, werkzeug, ort);
                if (i < 0) return "";
                pos = i; x = e[i];
            }
            else x = Schritte.FirstOrDefault(s => s.Passt(werkzeug, ort));
            if (x != null) { x.Frei++; nr = x.Nr; }
            return "";
        }
        /// The action of a taken step is over. Counted when it happened or when nobody can say.
        public void Fertig(int nr, bool gezaehlt)
        {
            foreach (var s in Schritte.Where(s => s.Nr == nr && s.Offen > 0)) { s.Offen--; if (gezaehlt) s.Getan++; }
        }
        /// Does the person want to be asked before this step? Once per step.
        public bool Halt(int nr) { return Schritte.Any(s => s.Nr == nr && s.Halt); }
        public void HaltWeiter(int nr) { foreach (var s in Schritte.Where(s => s.Nr == nr)) s.Halt = false; }

        // ----- limits of a run -----
        public int Zahl(string art) { return zahl[art]; }
        public void Zaehlen(string art) { zahl[art]++; }
        /// Name of the limit that is reached, or "".
        public string Grenze(int minuten)
        {
            foreach (var art in Zaehler) if (zahl[art] >= grenzen[art]) return art;
            return minuten >= grenzen["minuten"] ? "minuten" : "";
        }
        public void Verlaengern(string art, int minuten) { grenzen[art] = (art == "minuten" ? minuten : zahl[art]) + GrenzenWerk[art]; }
    }
}
