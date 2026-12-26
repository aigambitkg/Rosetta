// Plan mit Freigabe (Harness Schritt 3 B), wortgleich im Ergebnis mit linux/rosetta_plan.py (dort stehen die Regeln).
// Prüft tests/plan_faelle.py mit denselben Fällen. Keine Abhängigkeit vom Fenster, damit die Prüfung die Datei allein bauen kann.
import Foundation

struct PlanSchritt {
    let nr: Int
    let werkzeug: String
    let ort: String
    let hoechstens: Int
    var halt: Bool
    var getan = 0
    var frei = 0
    var offen = 0
    func passt(_ w: String, _ o: String) -> Bool { werkzeug == w && ort == o }
    var wirkt: Bool { Plan.wirkung.contains(werkzeug) }
}

/// The plan of one run. Without "pflicht" (switch off) it only counts for the limits.
final class Plan {
    static let wirkung = ["aufgabe_anlegen", "notiz_anlegen", "tool_erstellen", "vorlage_erstellen", "ablauf_erstellen", "standard_erstellen",
                          "tab_oeffnen", "tab_klicken", "tab_tippen", "tab_absenden", "tab_auswaehlen"]
    static let lesend = ["ablauf_lesen", "ablauf_starten", "vorlage_ausfuellen", "aufgaben_lesen", "text_kopieren", "tabs_auflisten", "tab_lesen", "tab_scrollen"]
    static let maxSchritte = 30, maxMal = 20
    static let zaehler = ["modell", "werkzeug", "freigabe"]
    static let grenzenWerk = ["modell": 40, "werkzeug": 80, "freigabe": 30, "minuten": 30]
    static let grund = [
        "kein-plan": "Dafür braucht es einen freigegebenen Plan. Nichts ausgeführt. Lege ihn mit plan_vorlegen vor.",
        "nicht-im-plan": "Das steht nicht im freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person.",
        "anderer-ort": "Diese Seite gehört nicht zum freigegebenen Plan. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor oder frag die Person.",
        "reihenfolge": "Dieser Schritt ist im freigegebenen Plan nicht an der Reihe. Nichts ausgeführt. Halte die Reihenfolge ein oder lege mit plan_vorlegen einen geänderten Plan vor.",
        "aufgebraucht": "Dieser Schritt ist schon so oft gelaufen wie freigegeben. Nichts ausgeführt. Lege mit plan_vorlegen einen geänderten Plan vor.",
        "haltepunkt": "Die Person hat am Haltepunkt angehalten. Nichts ausgeführt. Mach nichts weiter und frag, wie es weitergehen soll.",
        "grenze": "Dieser Lauf hat seine Grenze erreicht und die Person hat nicht verlängert. Mach nichts weiter und fasse zusammen, was offen ist."
    ]
    static func imTab(_ werkzeug: String) -> Bool { werkzeug.hasPrefix("tab_") }

    let pflicht: Bool
    private(set) var nummer = 0   // 0: no plan approved yet
    private(set) var schritte: [PlanSchritt] = []
    private(set) var abgewiesen = 0
    private var pos = 0           // index among the steps with an effect
    private(set) var zahl = ["modell": 0, "werkzeug": 0, "freigabe": 0]
    private var grenzen = Plan.grenzenWerk
    init(pflicht: Bool) { self.pflicht = pflicht }

    // MARK: the plan
    /// Only known tools, a place for everything in a tab, and numbers within the limits.
    func lesen(_ roh: Any?) -> (schritte: [PlanSchritt], fehler: String) {
        if schritte.contains(where: { $0.offen > 0 }) { return ([], "Ein Schritt des alten Plans läuft noch.") }
        guard let liste = roh as? [Any], liste.count >= 1, liste.count <= Plan.maxSchritte else { return ([], "Ein Plan hat 1 bis \(Plan.maxSchritte) Schritte.") }
        var out: [PlanSchritt] = []
        for (i, x) in liste.enumerated() {
            let d = (x as? [String: Any]) ?? [:]
            let w = (d["werkzeug"] as? String) ?? ""
            guard Plan.wirkung.contains(w) || Plan.lesend.contains(w) else { return ([], "Schritt \(i + 1) nennt kein bekanntes Werkzeug.") }
            var ort = ""
            if Plan.imTab(w) {
                ort = (d["ort"] as? String) ?? ""
                guard ort.count >= 3, ort.hasPrefix("t:") || ort.hasPrefix("h:") else { return ([], "Schritt \(i + 1) nennt kein Tool und keine Adresse.") }
            }
            var mal = 1
            if let n = Plan.ganzzahl(d["hoechstens"]), n >= 1, n <= Plan.maxMal { mal = n }
            out.append(PlanSchritt(nr: i + 1, werkzeug: w, ort: ort, hoechstens: mal, halt: Plan.ja(d["halt"])))
        }
        return (out, "")
    }

    /// JSON numbers and booleans arrive as the same class on the Mac: only a real whole number counts, only a real "true".
    private static func ganzzahl(_ v: Any?) -> Int? {
        guard let n = v as? NSNumber, !istBool(n), n.doubleValue == n.doubleValue.rounded() else { return nil }
        return n.intValue
    }
    private static func ja(_ v: Any?) -> Bool { (v as? NSNumber).map { istBool($0) && $0.boolValue } ?? ((v as? Bool) == true) }
    private static func istBool(_ n: NSNumber) -> Bool { String(cString: n.objCType) == "c" }

    func setzen(_ s: [PlanSchritt]) {
        schritte = s
        pos = 0
        nummer += 1
    }

    /// The approved steps as identifiers, for the trace.
    static func liste(_ s: [PlanSchritt]) -> [String] { s.map { "\($0.nr):\($0.werkzeug):\($0.hoechstens)\($0.halt ? ":halt" : ""):\($0.ort.isEmpty ? "-" : $0.ort)" } }
    /// Planned against done, by counting: step, done, at most, free.
    func abgleich() -> [String] { schritte.map { "\($0.nr):\($0.getan):\($0.hoechstens):\($0.frei)" } }
    func erfuellt() -> Bool { schritte.filter { $0.wirkt }.allSatisfy { $0.getan + $0.frei > 0 } }

    // MARK: the rule
    /// Positions (in schritte) of the steps with an effect.
    private var wirkend: [Int] { schritte.indices.filter { schritte[$0].wirkt } }

    /// Index of the step this action belongs to: the current one, or the next one once the current one has happened.
    private func wahl(_ e: [Int], _ werkzeug: String, _ ort: String) -> Int? {
        guard pos < e.count else { return nil }
        let jetzt = schritte[e[pos]]
        if jetzt.passt(werkzeug, ort) && jetzt.getan + jetzt.offen < jetzt.hoechstens { return pos }
        if pos + 1 < e.count && jetzt.getan + jetzt.frei > 0 && jetzt.offen == 0 && schritte[e[pos + 1]].passt(werkzeug, ort) { return pos + 1 }
        return nil
    }

    @discardableResult func nein(_ grund: String) -> String {
        abgewiesen += 1
        return grund
    }

    /// What is certain before the place is known: input and choices in a tab always need a step of the plan.
    func vorab(_ werkzeug: String) -> String {
        guard pflicht, werkzeug == "tab_tippen" || werkzeug == "tab_auswaehlen" else { return "" }
        if nummer == 0 { return nein("kein-plan") }
        return schritte.contains { $0.werkzeug == werkzeug || (werkzeug == "tab_tippen" && $0.werkzeug == "tab_absenden") } ? "" : nein("nicht-im-plan")
    }

    /// An action with an effect. The step is taken before anything happens; with a reason nothing happens.
    func nehmen(_ werkzeug: String, _ ort: String) -> (nr: Int, grund: String) {
        if !pflicht { return (0, "") }
        if nummer == 0 { return (0, nein("kein-plan")) }
        let e = wirkend
        if let i = wahl(e, werkzeug, ort) {
            pos = i
            schritte[e[i]].offen += 1
            return (schritte[e[i]].nr, "")
        }
        let passt = e.map { schritte[$0] }.filter { $0.passt(werkzeug, ort) }
        return (0, nein(passt.isEmpty ? "nicht-im-plan" : passt.allSatisfy { $0.getan + $0.offen >= $0.hoechstens } ? "aufgebraucht" : "reihenfolge"))
    }

    /// Something the app itself found to be without an effect. While a plan holds, only its tools and places.
    func frei(_ werkzeug: String, _ ort: String) -> (nr: Int, grund: String) {
        if !pflicht || nummer == 0 { return (0, "") }
        if Plan.imTab(werkzeug) {
            if !schritte.contains(where: { $0.ort == ort }) { return (0, nein("anderer-ort")) }
        } else if !schritte.contains(where: { $0.werkzeug == werkzeug }) && !(werkzeug == "tabs_auflisten" && schritte.contains { Plan.imTab($0.werkzeug) }) {
            return (0, nein("nicht-im-plan"))
        }
        var x: Int?
        if Plan.wirkung.contains(werkzeug) {   // a plain link, a stored address: the step counts as happened, its number stays available
            let e = wirkend
            if let i = wahl(e, werkzeug, ort) {
                pos = i
                x = e[i]
            }
        } else { x = schritte.firstIndex { $0.passt(werkzeug, ort) } }
        guard let i = x else { return (0, "") }
        schritte[i].frei += 1
        return (schritte[i].nr, "")
    }

    /// The action of a taken step is over. Counted when it happened or when nobody can say.
    func fertig(_ nr: Int, _ gezaehlt: Bool) {
        for i in schritte.indices where schritte[i].nr == nr && schritte[i].offen > 0 {
            schritte[i].offen -= 1
            if gezaehlt { schritte[i].getan += 1 }
        }
    }

    /// Does the person want to be asked before this step? Once per step.
    func halt(_ nr: Int) -> Bool { schritte.contains { $0.nr == nr && $0.halt } }
    func haltWeiter(_ nr: Int) { for i in schritte.indices where schritte[i].nr == nr { schritte[i].halt = false } }

    // MARK: limits of a run
    func zaehlen(_ art: String) { zahl[art, default: 0] += 1 }
    /// Name of the limit that is reached, or "".
    func grenze(_ minuten: Int) -> String {
        for art in Plan.zaehler where zahl[art, default: 0] >= grenzen[art, default: 0] { return art }
        return minuten >= grenzen["minuten", default: 0] ? "minuten" : ""
    }
    func verlaengern(_ art: String, _ minuten: Int) { grenzen[art] = (art == "minuten" ? minuten : zahl[art, default: 0]) + Plan.grenzenWerk[art, default: 0] }
}
