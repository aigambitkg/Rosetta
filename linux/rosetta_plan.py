"""Plan mit Freigabe (Harness Schritt 3 B): Die App hält den Plan eines KI-Laufs und gleicht jede Aktion nach festen Regeln ab.
Vorbild für app/Plan.swift und windows/app/Plan.cs; alle drei prüft tests/plan_faelle.py mit denselben Fällen.

Regeln:
- Etwas anlegen oder in einem Tab auslösen (WIRKUNG) geht nur mit freigegebenem Plan. Lesen, Scrollen, einfache Links im selben
  Tool und gespeicherte Adressen bleiben ohne Plan frei. Entscheidet die App, dass etwas frei ist, ruft sie "frei", sonst "nehmen".
- Gilt ein Plan, dürfen nur noch seine Werkzeuge laufen, in Tabs nur an seinen Orten ("t:<Tool-Kennung>" oder "h:<Website>").
- Schritte mit Wirkung laufen in der Reihenfolge des Plans, jeder höchstens so oft wie geplant. Keiner wird übersprungen.
- "nehmen" belegt den Schritt, bevor etwas geschieht; "fertig" zählt ihn oder gibt ihn wieder frei.
- Mit Enter abschicken ist mehr als schreiben: Dafür braucht der Plan einen eigenen Schritt ("tab_absenden").
- Grenzen je Lauf: Anfragen an das Modell, Werkzeuge, Freigaben und Minuten. Danach fragt die App.
Diese Datei fragt kein Modell und kennt keine Texte."""

WIRKUNG = ("aufgabe_anlegen", "notiz_anlegen", "tool_erstellen", "vorlage_erstellen", "ablauf_erstellen", "standard_erstellen",
           "tab_oeffnen", "tab_klicken", "tab_tippen", "tab_absenden", "tab_auswaehlen")
LESEND = ("ablauf_lesen", "ablauf_starten", "vorlage_ausfuellen", "aufgaben_lesen", "text_kopieren", "tabs_auflisten", "tab_lesen", "tab_scrollen")
MAX_SCHRITTE, MAX_MAL = 30, 20
GRENZEN = {"modell": 40, "werkzeug": 80, "freigabe": 30, "minuten": 30}
GRUND = {
    "kein-plan": "Dafür braucht es einen freigegebenen Plan. Nichts ausgeführt. Lege ihn mit plan_vorlegen vor.",
    "nicht-im-plan": "Das steht nicht im freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person.",
    "anderer-ort": "Diese Seite gehört nicht zum freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person.",
    "reihenfolge": "Dieser Schritt ist im freigegebenen Plan nicht an der Reihe. Nichts ausgeführt. Halte die Reihenfolge ein oder lege mit plan_vorlegen einen geänderten Plan vor.",
    "aufgebraucht": "Dieser Schritt ist schon so oft gelaufen wie freigegeben. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor.",
    "haltepunkt": "Die Person hat am Haltepunkt angehalten. Nichts ausgeführt. Mach nichts weiter und frag, wie es weitergehen soll.",
    "grenze": "Dieser Lauf hat seine Grenze erreicht und die Person hat nicht verlängert. Mach nichts weiter und fasse zusammen, was offen ist.",
}


def im_tab(werkzeug):
    return werkzeug.startswith("tab_")


class Plan:
    """The plan of one run. Without "pflicht" (switch off) it only counts for the limits."""

    def __init__(self, pflicht):
        self.pflicht = pflicht
        self.nummer = 0          # 0: no plan approved yet
        self.schritte = []
        self.pos = 0             # index among the steps with an effect
        self.abgewiesen = 0
        self.zahl = {"modell": 0, "werkzeug": 0, "freigabe": 0}
        self.grenzen = dict(GRENZEN)

    # ----- the plan -----
    def lesen(self, liste):
        """(steps, error). Only known tools, a place for everything in a tab, and numbers within the limits."""
        if any(s["offen"] for s in self.schritte):
            return [], "Ein Schritt des alten Plans läuft noch."
        if not isinstance(liste, list) or not 1 <= len(liste) <= MAX_SCHRITTE:
            return [], "Ein Plan hat 1 bis %d Schritte." % MAX_SCHRITTE
        out = []
        for nr, s in enumerate(liste, 1):
            s = s if isinstance(s, dict) else {}
            werkzeug, ort, mal = s.get("werkzeug"), s.get("ort"), s.get("hoechstens")
            if werkzeug not in WIRKUNG + LESEND:
                return [], "Schritt %d nennt kein bekanntes Werkzeug." % nr
            if im_tab(werkzeug):
                if not isinstance(ort, str) or len(ort) < 3 or ort[:2] not in ("t:", "h:"):
                    return [], "Schritt %d nennt kein Tool und keine Adresse." % nr
            else:
                ort = ""
            if not isinstance(mal, int) or isinstance(mal, bool) or not 1 <= mal <= MAX_MAL:
                mal = 1
            out.append({"nr": nr, "werkzeug": werkzeug, "ort": ort, "hoechstens": mal, "halt": s.get("halt") is True, "getan": 0, "frei": 0, "offen": 0})
        return out, ""

    def setzen(self, schritte):
        self.schritte, self.pos = schritte, 0
        self.nummer += 1

    def liste(self):
        """The approved steps as identifiers, for the trace."""
        return ["%d:%s:%d%s:%s" % (s["nr"], s["werkzeug"], s["hoechstens"], ":halt" if s["halt"] else "", s["ort"] or "-") for s in self.schritte]

    def abgleich(self):
        """Planned against done, by counting: "<step>:<done>:<at most>:<free>"."""
        return ["%d:%d:%d:%d" % (s["nr"], s["getan"], s["hoechstens"], s["frei"]) for s in self.schritte]

    def erfuellt(self):
        return all(s["getan"] + s["frei"] > 0 for s in self.wirkend())

    # ----- the rule -----
    def wirkend(self):
        return [s for s in self.schritte if s["werkzeug"] in WIRKUNG]

    def wahl(self, werkzeug, ort):
        """Index of the step this action belongs to: the current one, or the next one once the current one has happened. -1: none."""
        e = self.wirkend()
        if self.pos >= len(e):
            return -1
        jetzt = e[self.pos]
        if (jetzt["werkzeug"], jetzt["ort"]) == (werkzeug, ort) and jetzt["getan"] + jetzt["offen"] < jetzt["hoechstens"]:
            return self.pos
        if self.pos + 1 < len(e) and jetzt["getan"] + jetzt["frei"] > 0 and not jetzt["offen"] and (e[self.pos + 1]["werkzeug"], e[self.pos + 1]["ort"]) == (werkzeug, ort):
            return self.pos + 1
        return -1

    def nein(self, grund):
        self.abgewiesen += 1
        return 0, grund

    def vorab(self, werkzeug):
        """What is certain before the place is known: input and choices in a tab always need a step of the plan."""
        if self.pflicht and werkzeug in ("tab_tippen", "tab_auswaehlen"):
            if not self.nummer:
                return self.nein("kein-plan")[1]
            if not any(s["werkzeug"] == werkzeug or (werkzeug, s["werkzeug"]) == ("tab_tippen", "tab_absenden") for s in self.schritte):
                return self.nein("nicht-im-plan")[1]
        return ""

    def nehmen(self, werkzeug, ort=""):
        """(step, reason): an action with an effect. The step is taken before anything happens; without a step nothing happens."""
        if not self.pflicht:
            return 0, ""
        if not self.nummer:
            return self.nein("kein-plan")
        i = self.wahl(werkzeug, ort)
        if i >= 0:
            self.pos = i
            s = self.wirkend()[i]
            s["offen"] += 1
            return s["nr"], ""
        passt = [s for s in self.wirkend() if (s["werkzeug"], s["ort"]) == (werkzeug, ort)]
        if not passt:
            return self.nein("nicht-im-plan")
        return self.nein("aufgebraucht" if all(s["getan"] + s["offen"] >= s["hoechstens"] for s in passt) else "reihenfolge")

    def frei(self, werkzeug, ort=""):
        """(step, reason): something the app itself found to be without an effect. While a plan holds, only its tools and places."""
        if not self.pflicht or not self.nummer:
            return 0, ""
        if im_tab(werkzeug):
            if not any(s["ort"] == ort for s in self.schritte):
                return self.nein("anderer-ort")
        elif not any(s["werkzeug"] == werkzeug for s in self.schritte) and not (werkzeug == "tabs_auflisten" and any(im_tab(s["werkzeug"]) for s in self.schritte)):
            return self.nein("nicht-im-plan")
        if werkzeug in WIRKUNG:   # a plain link, a stored address: the step counts as happened, its number stays available
            i = self.wahl(werkzeug, ort)
            if i < 0:
                return 0, ""
            self.pos = i
            s = self.wirkend()[i]
        else:
            s = next((s for s in self.schritte if (s["werkzeug"], s["ort"]) == (werkzeug, ort)), None)
            if s is None:
                return 0, ""
        s["frei"] += 1
        return s["nr"], ""

    def fertig(self, nr, gezaehlt):
        """The action of a taken step is over. Counted when it happened or when nobody can say."""
        for s in self.schritte:
            if s["nr"] == nr and s["offen"]:
                s["offen"] -= 1
                s["getan"] += 1 if gezaehlt else 0

    def halt(self, nr):
        """Does the person want to be asked before this step? Once per step."""
        return any(s["nr"] == nr and s["halt"] for s in self.schritte)

    def halt_weiter(self, nr):
        for s in self.schritte:
            if s["nr"] == nr:
                s["halt"] = False

    # ----- limits of a run -----
    def zaehlen(self, art):
        self.zahl[art] += 1

    def grenze(self, minuten):
        """Name of the limit that is reached, or ""."""
        for art in ("modell", "werkzeug", "freigabe"):
            if self.zahl[art] >= self.grenzen[art]:
                return art
        return "minuten" if minuten >= self.grenzen["minuten"] else ""

    def verlaengern(self, art, minuten):
        self.grenzen[art] = (minuten if art == "minuten" else self.zahl[art]) + GRENZEN[art]
