// Plan mit Freigabe im Fenster (Harness Schritt 3 B): Die App hält den Plan, den die Person freigegeben hat, und lässt nur seine
// Schritte zu. Die feste Regel steht in Plan.swift. Vorbild: linux/rosetta_app.py, Abschnitt „Plan mit Freigabe“.
import Foundation

/// What belongs to the plan of the running run. A new run starts with a new one: nothing approved carries over.
struct PlanLauf {
    let plan: Plan
    let seit = ProcessInfo.processInfo.systemUptime
    var offen: [String: Int] = [:]     // request of the page → the step of the plan it took
    var unklar: Set<String> = []       // sent off to a tab: without an answer the step counts as done
    var zweck: [Int: String] = [:]
    var zu = false                     // the person said no at a limit: nothing more in this run, and no second question
    var minuten: Int { Int((ProcessInfo.processInfo.systemUptime - seit) / 60) }
    init(pflicht: Bool) { plan = Plan(pflicht: pflicht) }
}

let planVorher = ["read": "tab_lesen", "scroll": "tab_scrollen", "info": "tab_ansehen", "click": "tab_ansehen"]   // what an action needs before anything is known about its effect
let planFelder: Set<String> = ["plan", "planschritt", "planschritte", "planpflicht", "abgewiesen", "link"]          // only the app writes these into the trace

extension AppDelegate {
    /// The switch "Plan vor Wirkung". On unless the person switched it off.
    func planPflicht(_ cfg: [String: Any]) -> Bool { ((cfg["chat"] as? [String: Any])?["plan"] as? Bool) != false }

    func planStand() -> [String: Any] {
        let p = planLauf.plan
        return ["nummer": p.nummer, "abgleich": p.abgleich(), "abgewiesen": p.abgewiesen, "erfuellt": p.erfuellt()]
    }

    /// The person's tools with a web address: id, name, sites.
    func tabTools() -> [(id: String, name: String, hosts: [String])] {
        let dir = dataDir.appendingPathComponent("tools")
        let names = ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0.hasSuffix(".json") }.sorted().prefix(2000)
        return names.map { n in
            let t = readJSONFile(dir.appendingPathComponent(n))
            let stem = String(n.dropLast(5))
            var hosts = [tabSite((t["adresse"] as? String) ?? "")]
            for u in (t["unterseiten"] as? [[String: Any]]) ?? [] { hosts.append(tabSite((u["adresse"] as? String) ?? "")) }
            let id = (t["id"] as? String) ?? ""
            let name = tabClean(t["name"], 80)
            return (id.isEmpty ? stem : id, name.isEmpty ? stem : name, hosts.filter { !$0.isEmpty })
        }
    }

    /// Where an address belongs: to a tool of the person (allowed for the AI or not) or to a website.
    func planOrt(_ url: String) -> String {
        let site = tabSite(url)
        if site.isEmpty { return "" }
        var tool = (spurOrt(url)["tool"] as? String) ?? ""
        if tool.isEmpty { tool = tabTools().first { tabSiteIn(site, $0.hosts) }?.id ?? "" }
        return tool.isEmpty ? "h:" + site : "t:" + tool
    }

    /// Refused by the rule, never asked. Written down before the AI hears of it.
    func planNein(_ grund: String, _ werkzeug: String, _ ort: String) throws -> [String: Any] {
        if grund == "haltepunkt" || grund == "grenze" { planLauf.plan.nein(grund) }   // decided by the person; the rule itself counts its own
        try spur.eintrag(try laufAktiv(), "plan", ["aktion": "abgewiesen", "werkzeug": werkzeug, "tool": ort.hasPrefix("t:") ? String(ort.dropFirst(2)) : "",
                                                   "seite": ort.hasPrefix("h:") ? String(ort.dropFirst(2)) : "", "grund": grund, "plan": planLauf.plan.nummer])
        return ["error": Plan.grund[grund] ?? "", "gesperrt": true, "plan": grund]
    }

    /// Takes the step of the plan this action belongs to and stops at a breakpoint. nil: go on, otherwise the refusal.
    func planNehmen(_ id: String, _ werkzeug: String, _ ort: String = "") -> [String: Any]? {
        do {
            let (nr, grund) = planLauf.zu ? (0, "grenze") : planLauf.plan.nehmen(werkzeug, ort)
            if !grund.isEmpty { return try planNein(grund, werkzeug, ort) }
            if nr == 0 { return nil }
            planLauf.offen[id] = nr
            if !planLauf.plan.halt(nr) { return nil }
            guard tabConfirm(tr("Haltepunkt: Weiter mit Schritt \(nr) des Plans?", "Breakpoint: continue with step \(nr) of the plan?"),
                             [planLauf.zweck[nr] ?? "", tr("Diesen Halt hast du im Plan gesetzt.", "You set this stop in the plan.")], frage: "haltepunkt", ort: [:]) else {
                var no = try planNein("haltepunkt", werkzeug, ort)
                no["abgelehnt"] = true
                return no
            }
            planLauf.plan.haltWeiter(nr)
            return nil
        } catch { return spurNein() }
    }

    /// The refusal (nil: go on) and the step, for something without an effect.
    func planFrei(_ werkzeug: String, _ ort: String) -> (nein: [String: Any]?, nr: Int) {
        do {
            let (nr, grund) = planLauf.zu ? (0, "grenze") : planLauf.plan.frei(werkzeug, ort)
            return (grund.isEmpty ? nil : try planNein(grund, werkzeug, ort), nr)
        } catch { return (spurNein(), 0) }
    }

    /// For an address the AI wants to open. Free is only what the person stored for a tool; every other address needs its step.
    func planOeffnen(_ id: String, _ url: String) -> (nein: [String: Any]?, nr: Int) {
        let ort = planOrt(url)
        return tabKnown(url) ? planFrei("tab_oeffnen", ort) : (planNehmen(id, "tab_oeffnen", ort), 0)
    }

    /// The action is over. It counts when it worked and also when it was sent off and nobody can say what became of it.
    func planFertig(_ id: String, _ gelungen: Bool) -> Int {
        let nr = planLauf.offen.removeValue(forKey: id) ?? 0
        let unklar = planLauf.unklar.remove(id) != nil
        planLauf.plan.fertig(nr, gelungen || unklar)
        return nr
    }

    /// The step of the plan, for the window in which the person confirms the single action.
    func planZeile(_ id: String) -> [String] {
        guard let nr = planLauf.offen[id] else { return [] }
        let zweck = planLauf.zweck[nr] ?? ""
        return [tr("Plan, Schritt \(nr): ", "Plan, step \(nr): ") + (zweck.isEmpty ? tr("ohne Angabe", "not stated") : zweck)]
    }

    /// At a limit of the run the app asks in its own window. False: the run ends here.
    func planGrenze() -> Bool {
        while !planLauf.zu {
            let minuten = planLauf.minuten
            let art = planLauf.plan.grenze(minuten)
            if art.isEmpty { return true }
            let n = art == "minuten" ? minuten : planLauf.plan.zahl[art] ?? 0
            let was = ["modell": tr("\(n) Anfragen an das Modell", "\(n) requests to the model"), "werkzeug": tr("\(n) Werkzeuge", "\(n) tool calls"),
                       "freigabe": tr("\(n) Freigaben", "\(n) approvals"), "minuten": tr("\(n) Minuten", "\(n) minutes")][art] ?? ""
            if tabConfirm(tr("Diese Aufgabe dauert länger als üblich. Soll die KI weitermachen?", "This task is taking longer than usual. Should the AI go on?"),
                          [tr("Bisher: ", "So far: ") + was + ".", tr("Bei Nein hält sie an. Was schon geschehen ist, bleibt.", "If you say no it stops. What has already happened stays.")], frage: "grenze", ort: [:]) {
                planLauf.plan.verlaengern(art, planLauf.minuten)
            } else { planLauf.zu = true }
        }
        return false
    }

    /// Takes over a plan the person approved in the chat. A new plan replaces the old one, which is settled first.
    func planSetzen(_ l: SpurLauf, _ roh: Any?) throws -> [String: Any] {
        var liste: [Any] = []
        var zweck: [Int: String] = [:]
        for x in (roh as? [Any]) ?? [] {
            var d = (x as? [String: Any]) ?? [:]
            let tool = (d["tool"] as? String) ?? ""
            d["ort"] = tool.isEmpty ? planOrt((d["adresse"] as? String) ?? "") : "t:" + String(tool.prefix(120))
            liste.append(d)
            zweck[liste.count] = tabClean(d["zweck"], 200)
        }
        let plan = planLauf.plan
        if !plan.pflicht { return ["ok": true, "fehler": "Der Schalter „Plan vor Wirkung“ ist aus. Es braucht keinen Plan."] }
        let (schritte, fehler) = plan.lesen(liste)
        if !fehler.isEmpty { return ["ok": true, "fehler": fehler] }
        if plan.nummer > 0 { try planAbgleich(l) }
        try spur.eintrag(l, "plan", ["aktion": "freigegeben", "plan": plan.nummer + 1, "planschritte": Plan.liste(schritte)])
        plan.setzen(schritte)
        planLauf.zweck = zweck
        return ["ok": true, "plan": planStand()]
    }

    /// Planned against done, by counting. Written when a plan is replaced and when the run ends.
    func planAbgleich(_ l: SpurLauf) throws {
        let p = planLauf.plan
        if p.nummer == 0 && p.abgewiesen == 0 { return }
        try spur.eintrag(l, "plan", ["aktion": "abgleich", "plan": p.nummer, "planschritte": p.abgleich(), "abgewiesen": p.abgewiesen, "ergebnis": p.erfuellt() ? "erfuellt" : "offen"])
    }

    /// A tool call of the model, before it runs. Tools that act in the page alone are decided here; for tabs the app decides
    /// again when the action arrives, because only then it knows the address.
    func planWerkzeug(_ l: SpurLauf, _ daten: [String: Any]) throws -> [String: Any] {
        let w = (daten["werkzeug"] as? String) ?? ""
        var d = daten.filter { !planFelder.contains($0.key) }
        var frei = 0
        var nein = ""
        let weiter = planGrenze()
        planLauf.plan.zaehlen("werkzeug")
        let wirkt = Plan.wirkung.contains(w) && !Plan.imTab(w)
        if !weiter { nein = "grenze" } else if Plan.imTab(w) { nein = planLauf.plan.vorab(w) } else if !wirkt && w != "plan_vorlegen" { (frei, nein) = planLauf.plan.frei(w, "") }
        if frei > 0 { d["planschritt"] = frei }
        let nr = try spur.start(l, "werkzeug", d, von: "oberflaeche")
        let id = "werkzeug-\(nr)"
        var res: [String: Any] = ["ok": true, "schritt": nr]
        if !nein.isEmpty { res["nein"] = try planNein(nein, w, "") } else if wirkt, let no = planNehmen(id, w) {
            if (no["spur"] as? Bool) == true { throw SpurFehler() }
            _ = planFertig(id, false)
            res["nein"] = no
        }
        res["planschritt"] = planLauf.offen[id] ?? frei
        return res
    }
}
