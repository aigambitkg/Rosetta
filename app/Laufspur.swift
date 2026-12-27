// Laufspur im Fenster (Harness Schritt 3 A): Die App schreibt jeden Schritt eines KI-Laufs selbst auf, bevor er beginnt und mit
// dem Ergebnis. Schreiben und Prüfsummen: Spur.swift. Vorbild: linux/rosetta_app.py, Abschnitt „Laufspur“.
import Cocoa
import CryptoKit
import Security
import WebKit

/// A step that belongs to a request of the page and waits for its result.
struct SpurOffen {
    let lauf: SpurLauf
    let nr: Int
    let art: String
    let seit = ProcessInfo.processInfo.systemUptime
    var gesendet = -1
    var datei = ""
    var gestoppt = false
}

let spurAktion = ["read": "lesen", "scroll": "scrollen", "info": "ansehen", "click": "klick", "type": "eingabe", "select": "auswahl"]

extension AppDelegate {
    /// contents of AI runs: only with the switch on, encrypted, never in the data folder
    var inhalteDir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("Rosetta/laufinhalte")
    }

    /// A freshly loaded page: a run that was open stays without an end and shows as broken off.
    func spurNeu() {
        lauf = nil
        wege = []
        spurOffen = [:]
        planLauf = PlanLauf(pflicht: false)
        spur = Spur(dataDir, sha256: { SHA256.hash(data: $0).map { String(format: "%02x", $0) }.joined() }, melden: { [weak self] zeile in
            guard let self = self else { return }
            self.web.evaluateJavaScript("window.__appSpur&&window.__appSpur(\(self.json(zeile)));", completionHandler: nil)
        })
        inhalte.aufraeumen(alles: false)
        let prefs = readJSONFile(dataDir.appendingPathComponent("einstellungen/cockpit.json"))
        spurWeg = spur.aufraeumen((prefs["laufspur_monate"] as? NSNumber)?.intValue ?? 12)
    }

    func spurNein() -> [String: Any] { ["error": Spur.fehler, "spur": true] }

    /// Which model a request goes to and where it runs, from the settings and not from what the page says.
    func spurModell(_ cfg: [String: Any], _ provider: String) -> [String: Any] {
        let m = ((cfg[provider] as? [String: Any])?["modell"] as? String) ?? ""
        if provider == "lokal" { return ["anbieter": "lokal", "ort": "geraet", "modell": m.trimmingCharacters(in: .whitespaces)] }
        if provider == "anthropic" { return ["anbieter": "anthropic", "ort": "cloud", "modell": aiModels.contains(m) ? m : aiModels[0]] }
        return ["anbieter": "unbekannt"]
    }

    /// The running run. Whoever acts without having started one gets a run of its own, so nothing stays without a trace.
    func laufAktiv() throws -> SpurLauf {
        if let l = lauf { return l }
        planLauf = PlanLauf(pflicht: planPflicht(readJSONFile(dataDir.appendingPathComponent("einstellungen/ki-modelle.json"))))
        let l = try spur.beginn(["weg": "chat", "quelle": "ohne-anmeldung", "fassung": PruefRegeln.fassung, "planpflicht": planLauf.plan.pflicht])
        lauf = l
        return l
    }

    /// Notes the step before it happens. False: not written, the caller does nothing.
    func spurAuf(_ id: String, _ art: String, _ daten: [String: Any], _ in_: SpurLauf? = nil) -> Bool {
        do {
            let l = try in_ ?? laufAktiv()
            spurOffen[id] = SpurOffen(lauf: l, nr: try spur.start(l, art, daten), art: art)
            return true
        } catch { return false }
    }

    /// Notes the result of the step that belongs to this request. False: not written, the run must stop.
    func spurZu(_ id: String, _ ergebnis: String, _ daten: [String: Any]) -> Bool {
        guard let o = spurOffen.removeValue(forKey: id) else { return true }
        var d = daten
        var erg = ergebnis
        d["dauer_ms"] = Int((ProcessInfo.processInfo.systemUptime - o.seit) * 1000)
        if o.art == "modell" {
            if o.gesendet >= 0 {
                d["zeichen_gesendet"] = o.gesendet
                d["datei"] = o.datei
            } else if erg != "ok" { erg = o.gestoppt ? "gestoppt" : "nicht-gesendet" }
        }
        d["ergebnis"] = erg
        do { try spur.ende(o.lauf, o.nr, d); return true } catch { return false }
    }

    /// The verdict of the input check, also when nothing was found: with it the trace shows that the check ran.
    func spurCheck(_ l: SpurLauf, _ quelle: String, _ c: PruefSumme, _ texte: Int) -> Bool {
        spurCheckDict(l, quelle, c.dict, texte)
    }

    private func spurCheckDict(_ l: SpurLauf, _ quelle: String, _ c: [String: Any], _ texte: Int) -> Bool {
        var d = c
        d["quelle"] = quelle
        d["texte"] = texte
        d["fassung"] = PruefRegeln.fassung
        d["stufe"] = chatStufe
        do { try spur.eintrag(l, "pruefung", d); return true } catch { return false }
    }

    /// Site (without path) and tool of an address, for the trace.
    func spurOrt(_ url: String) -> [String: Any] {
        let site = tabSite(url)
        let grants = tabGrants()
        let tool = site.isEmpty ? nil : grants.keys.sorted().first { tabSiteIn(site, (grants[$0]?["hosts"] as? [String]) ?? []) }
        return ["seite": site, "tool": tool ?? ""]
    }

    func spurTabZu(_ id: String, _ res0: [String: Any]) -> [String: Any] {
        guard let o = spurOffen[id] else { return res0 }
        var res = res0
        let frei = (res.removeValue(forKey: "plan_frei") as? Int) ?? 0
        var ok = true
        if let p = res["pruefung"] as? [String: Any] { ok = spurCheckDict(o.lauf, "tab", p, 1) }
        var erg = (res["abgelehnt"] as? Bool) == true ? "abgelehnt" : (res["gesperrt"] as? Bool) == true ? "gesperrt" : res["error"] != nil ? "fehler" : "ok"
        var d: [String: Any] = ["freigabe": (res["freigabe"] as? Bool) == true, "element": (res["element"] as? String) ?? ""]
        if planLauf.plan.pflicht && planLauf.offen[id] == nil && ((res["navigiert"] as? Bool) == true || res["tab"] != nil) { d["link"] = true }   // a plain link or an address the person stored: free, used up no step of the plan
        if let t = res["tab"] as? Int { d["tab"] = t }
        if let r = res["result"] as? String {
            d["zeichen"] = r.unicodeScalars.count
            let inner = tabParse(r)
            if (inner["gestoppt"] as? Bool) == true { erg = "gestoppt" } else if inner.isEmpty || !((inner["fehler"] as? String) ?? "").isEmpty { erg = "fehler" }
        }
        let genommen = planFertig(id, erg == "ok")
        let nr = genommen > 0 ? genommen : frei
        if nr > 0 { d["planschritt"] = nr }
        if spurZu(id, erg, d) && ok { return res }
        var no = spurNein()
        no["stufe"] = chatStufe
        return no
    }

    /// The tools the model asked for in its answer, in order. The trace compares them with what was carried out.
    func chatCalls(_ data: Any?) -> [String] {
        guard let d = data as? [String: Any] else { return [] }
        func name(_ x: [String: Any]?) -> String {
            let n = (x?["name"] as? String) ?? ""
            return n.isEmpty ? "ohne-namen" : n
        }
        if let c = d["content"] as? [Any] { return c.compactMap { $0 as? [String: Any] }.filter { ($0["type"] as? String) == "tool_use" }.map(name) }
        let calls = ((d["message"] as? [String: Any])?["tool_calls"] as? [Any]) ?? []
        return calls.map { name(($0 as? [String: Any])?["function"] as? [String: Any]) }
    }

    /// Kinds of stored contents that go along: the names of the data blocks in the system text.
    func chatSources(_ inner: [String: Any]) -> [String] {
        let msgs = ((inner["messages"] as? [Any]) ?? []).compactMap { $0 as? [String: Any] }
        let text = (inner["system"] as? String) ?? msgs.filter { ($0["role"] as? String) == "system" }.compactMap { $0["content"] as? String }.joined(separator: "\n")
        guard let re = try? NSRegularExpression(pattern: "^DATEN-ANFANG [a-z0-9]{12,40} quelle=([a-z-]{1,40})", options: [.anchorsMatchLines]) else { return [] }
        let ns = text as NSString
        return Array(Set(re.matches(in: text, options: [], range: NSRange(location: 0, length: ns.length)).map { ns.substring(with: $0.range(at: 1)) })).sorted()
    }

    /// What only the page knows (tools, cards in the chat, its own early check) is reported here and marked as such.
    func laufMessage(_ body: [String: Any]) {
        let id = (body["id"] as? String) ?? ""
        let was = (body["aktion"] as? String) ?? ""
        let art = (body["art"] as? String) ?? ""
        let daten = (body["daten"] as? [String: Any]) ?? [:]
        let an = UserDefaults.standard.bool(forKey: "laufinhalte")
        func reply(_ r: [String: Any]) {
            web.evaluateJavaScript("window.__appLauf&&window.__appLauf(\(json(id)),\(json(r)));", completionHandler: nil)
        }
        func no(_ msg: String) { reply(["ok": false, "error": msg]) }
        switch was {
        case "lesen": reply(["ok": true, "dateien": auditFiles(spur.ordner, limit: spurFileLimit), "mcp": mcpLogTail(), "inhalte": inhalteState()]); return
        case "schalter": reply(inhalteSwitch((body["an"] as? Bool) == true)); return
        case "schluessel": reply(an ? ["ok": true, "schluessel": inhalteKey(create: false)] : ["ok": false]); return
        case "inhalt": reply(["ok": an && inhalte.anhaengen((body["zeile"] as? String) ?? "")]); return
        case "inhaltLesen": reply(["ok": true, "zeilen": inhalte.lesen(Spur.kennung((body["lauf"] as? String) ?? ""))]); return
        default: break
        }
        do {
            if ["wegStart", "weg", "wegEnde"].contains(was) { reply(try wegMessage(was, body, daten)); return }
            if was == "start" {
                let cfg = readJSONFile(dataDir.appendingPathComponent("einstellungen/ki-modelle.json"))
                guard (cfg["an"] as? Bool) == true else { no("KI ist in den Einstellungen ausgeschaltet."); return }
                lauf = nil
                planLauf = PlanLauf(pflicht: planPflicht(cfg))
                let l = try spur.beginn(spurModell(cfg, (body["provider"] as? String) ?? "").merging(
                    ["weg": "chat", "fassung": PruefRegeln.fassung, "stufe": chatStufe, "pseudonym": (daten["pseudonym"] as? Bool) == true, "inhalte": an, "planpflicht": planLauf.plan.pflicht]) { _, b in b })
                lauf = l
                reply(["ok": true, "lauf": l.id, "planpflicht": planLauf.plan.pflicht])
                return
            }
            guard let l = lauf, (body["lauf"] as? String) == l.id else { no("Diesen Lauf gibt es nicht (mehr)."); return }
            if was == "ende" {
                let stand = planStand()
                try planAbgleich(l)
                lauf = nil
                var r = try spur.schluss(l, daten)
                r["ok"] = true
                r["plan"] = stand
                reply(r)
                return
            }
            if was == "plan" { reply(try planSetzen(l, daten["schritte"])); return }
            if was == "schritt" && art == "werkzeug" { reply(try planWerkzeug(l, daten)); return }
            if was == "schritt" && art == "freigabe" {
                planLauf.plan.zaehlen("freigabe")
                reply(["ok": true, "schritt": try spur.start(l, art, daten, von: "oberflaeche")])
                return
            }
            if was == "schrittEnde" {
                guard let nr = (body["schritt"] as? NSNumber)?.intValue, l.offen[nr]?.von == "oberflaeche" else { no("Diesen Schritt hat die Oberfläche nicht gemeldet."); return }
                var d = daten.filter { !planFelder.contains($0.key) }
                let p = planFertig("werkzeug-\(nr)", (daten["ergebnis"] as? String) == "ok")
                if p > 0 { d["planschritt"] = p }
                try spur.ende(l, nr, d)
                reply(["ok": true, "plan": planStand()])
                return
            }
            if was == "eintrag" && art == "pruefung" { reply(["ok": true, "schritt": try spur.eintrag(l, "pruefung", daten, von: "oberflaeche")]); return }
        } catch {
            var r = spurNein()
            r["ok"] = false
            reply(r)
            return
        }
        no("Diese Meldung kennt die App nicht.")
    }

    /// A workflow with several ways is a run of its own, also without AI and beside a run of the chat.
    func wegMessage(_ was: String, _ body: [String: Any], _ daten: [String: Any]) throws -> [String: Any] {
        if was == "wegStart" {
            var d: [String: Any] = ["weg": "ablauf-weg"]
            for k in ["ablauf", "fassung", "schritte"] { if let v = daten[k] { d[k] = v } }
            let neu = try spur.beginn(d)
            if wege.count >= 20 { wege.removeFirst() }   // the oldest stays without an end and shows as broken off
            wege.append(neu)
            return ["ok": true, "lauf": neu.id]
        }
        let id = (body["lauf"] as? String) ?? ""
        guard let l = wege.first(where: { $0.id == id }) else { return ["ok": false, "error": "Diesen Lauf gibt es nicht (mehr)."] }
        if was == "wegEnde" {
            var r = try spur.schluss(l, daten)
            wege.removeAll { $0.id == id }
            r["ok"] = true
            return r
        }
        let phase = (body["phase"] as? String) ?? ""
        if phase == "start" { return ["ok": true, "schritt": try spur.start(l, "weg", daten, von: "oberflaeche")] }
        if phase == "eintrag" { return ["ok": true, "schritt": try spur.eintrag(l, "weg", daten, von: "oberflaeche")] }
        if phase == "ende", let nr = (body["schritt"] as? NSNumber)?.intValue, l.offen[nr] != nil {
            try spur.ende(l, nr, daten)
            return ["ok": true]
        }
        return ["ok": false, "error": "Diesen Schritt hat die Oberfläche nicht gemeldet."]
    }

    /// The last lines of the log of Claude Desktop (tools only, no contents), for the view "KI-Läufe".
    func mcpLogTail() -> String {
        let limit: UInt64 = 400000
        guard let h = try? FileHandle(forReadingFrom: dataDir.appendingPathComponent("einstellungen/mcp-protokoll.jsonl")) else { return "" }
        defer { try? h.close() }
        guard let size = try? h.seekToEnd(), (try? h.seek(toOffset: size > limit ? size - limit : 0)) != nil, let d = try? h.readToEnd() else { return "" }
        let text = String(decoding: d, as: UTF8.self)
        guard size > limit, let cut = text.firstIndex(of: "\n") else { return text }
        return String(text[text.index(after: cut)...])
    }

    // MARK: contents of the runs: off by default, this computer only, key in the keychain
    func inhalteState() -> [String: Any] { ["an": UserDefaults.standard.bool(forKey: "laufinhalte"), "moeglich": true, "tage": SpurInhalte.tage] }

    func inhalteKey(create: Bool) -> String {
        var q = keychainQuery("laufinhalte")
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        if SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data, let s = String(data: d, encoding: .utf8), !s.isEmpty { return s }
        guard create else { return "" }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return "" }
        let key = Data(bytes).base64EncodedString()
        var a = keychainQuery("laufinhalte")
        a[kSecValueData as String] = Data(key.utf8)
        a[kSecAttrLabel as String] = "Rosetta: Schlüssel für Inhalte der KI-Läufe"
        return SecItemAdd(a as CFDictionary, nil) == errSecSuccess ? key : ""
    }

    func inhalteSwitch(_ an: Bool) -> [String: Any] {
        if an {
            guard !inhalteKey(create: true).isEmpty else {
                return ["ok": false, "error": "Der Schlüsselbund steht nicht zur Verfügung. Ohne ihn speichert Rosetta keine Inhalte."]
            }
            UserDefaults.standard.set(true, forKey: "laufinhalte")
            return ["ok": true, "inhalte": inhalteState()]
        }
        UserDefaults.standard.removeObject(forKey: "laufinhalte")
        let weg = inhalte.aufraeumen(alles: true)
        SecItemDelete(keychainQuery("laufinhalte") as CFDictionary)
        return ["ok": weg, "inhalte": inhalteState()]
    }
}
