// Laufspur der KI (Harness Schritt 3 A), wortgleich im Ergebnis mit linux/rosetta_spur.py (dort steht das Format).
// Prüft tests/spur_faelle.py mit denselben Fällen. Nur Foundation, damit die Prüfung sie auch ohne Mac bauen kann;
// die Prüfsumme (SHA-256) reicht die App herein.
import Foundation

struct SpurFehler: Error {}

/// One run: number of the run, last step, the open tool step and the steps that still wait for their result.
final class SpurLauf {
    let id: String
    var summe = "", n = 0, werkzeug = 0
    var offen: [Int: (art: String, von: String, zu: Int)] = [:]
    init(id: String) { self.id = id }
}

final class Spur {
    static let ordnerName = "laufspur"
    static let monate = [3, 6, 12, 24, 36]
    static let fehler = "Die Laufspur lässt sich gerade nicht schreiben. Ohne Laufspur führt die App keine KI-Schritte aus. Sag das der Person."
    static let felderText = ["werkzeug", "ziel", "tool", "seite", "modell", "anbieter", "ort", "weg", "ablauf", "aktion", "element", "ergebnis",
                             "urteil", "quelle", "stufe", "frage", "antwort", "fassung", "datei", "grund"]
    static let felderZahl = ["zeichen", "zeichen_gesendet", "dauer_ms", "entfernt", "versteckt", "texte", "nachrichten", "regeln", "tab", "schritte", "plan", "planschritt", "abgewiesen", "ablaufschritt", "versuch"]
    static let felderJa = ["freigabe", "pseudonym", "inhalte", "planpflicht", "link", "geaendert"]
    static let felderListe = ["treffer", "werkzeuge", "quellen", "planschritte", "bedingungen"]

    let ordner: URL
    let sha256: (Data) -> String
    let melden: (String) -> Void   // called with every written line, for the live view
    private let sperre = NSLock()
    var jetzt: () -> Date = { Date() }   // both replaced only by tests
    var zufall: () -> String = { (0..<3).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined() }

    init(_ datenordner: URL, sha256: @escaping (Data) -> String, melden: @escaping (String) -> Void = { _ in }) {
        ordner = datenordner.appendingPathComponent(Spur.ordnerName)
        self.sha256 = sha256
        self.melden = melden
    }

    static func zeit(_ format: String, _ d: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(secondsFromGMT: 0)
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = format
        return f.string(from: d)
    }

    /// Texts only as identifiers: every other character becomes "_", at most 80 (counted like Python: one per code point).
    static func kennung(_ v: String) -> String {
        var out = ""
        for u in v.unicodeScalars.prefix(80) {
            let c = u.value
            let ok = (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c == 46 || c == 95 || c == 58 || c == 64 || c == 47 || c == 45
            out.unicodeScalars.append(ok ? u : "_")
        }
        return out
    }

    /// JSON true and 1 arrive as the same class; only the inner type tells them apart.
    static func istJa(_ v: Any) -> Bool {
        if type(of: v) == Bool.self { return true }
        guard let n = v as? NSNumber else { return false }
        let t = String(cString: n.objCType)
        return t == "c" || t == "B"
    }

    /// The fields of a line as JSON: only known fields, in a fixed order. After kennung nothing is left that JSON would escape.
    static func sauber(_ d: [String: Any]) -> String {
        var o: [String] = []
        for k in felderText { if let v = d[k] as? String, !v.isEmpty { o.append("\"\(k)\":\"\(kennung(v))\"") } }
        for k in felderZahl {
            if let v = d[k], !istJa(v), let n = v as? NSNumber, n.doubleValue == Double(n.int64Value), n.int64Value >= 0, n.int64Value < 1_000_000_000_000 { o.append("\"\(k)\":\(n.int64Value)") }
        }
        for k in felderJa { if let v = d[k], istJa(v), let b = v as? Bool { o.append("\"\(k)\":\(b ? "true" : "false")") } }
        for k in felderListe {
            if let v = d[k] as? [Any] { o.append("\"\(k)\":[" + v.prefix(200).compactMap { $0 as? String }.filter { !$0.isEmpty }.map { "\"" + kennung($0) + "\"" }.joined(separator: ",") + "]") }
        }
        return "{" + o.joined(separator: ",") + "}"
    }

    // MARK: files
    static func passt(_ n: String, _ muster: String) -> Bool { n.range(of: muster, options: .regularExpression) == n.startIndex..<n.endIndex }

    func dateien() -> [String] {
        ((try? FileManager.default.contentsOfDirectory(atPath: ordner.path)) ?? []).filter { Spur.passt($0, "[0-9]{4}-[0-9]{2}\\.jsonl") }.sorted()
    }

    /// The checksum in a complete line, or nil.
    static func summeIn(_ z: Substring) -> String? {
        guard z.hasPrefix("{"), z.hasSuffix("\"}"), z.utf8.count > 78 else { return nil }
        let ende = z.suffix(78)   // ,"summe":"<64>"}  is 77 characters after at least one more
        guard let r = ende.range(of: ",\"summe\":\"[0-9a-f]{64}\"\\}$", options: .regularExpression) else { return nil }
        return String(ende[r].dropFirst(10).prefix(64))
    }

    /// Checksum of the last complete line, and whether the newest file ends in the middle of a line.
    func letzte() throws -> (String, Bool) {
        var offen = false
        for (nr, n) in dateien().reversed().enumerated() {
            let h = try FileHandle(forReadingFrom: ordner.appendingPathComponent(n))
            defer { try? h.close() }
            let size = try h.seekToEnd()
            try h.seek(toOffset: size > 65536 ? size - 65536 : 0)
            let b = try h.readToEnd() ?? Data()
            if nr == 0 { offen = !b.isEmpty && b.last != 10 }
            for z in String(decoding: b, as: UTF8.self).split(separator: "\n").reversed() {
                if let s = Spur.summeIn(z) { return (s, offen) }
            }
        }
        return ("", offen)
    }

    private func schreiben(_ lauf: SpurLauf, _ schritt: Int, _ phase: String, _ art: String, _ von: String, _ zu: Int, _ daten: [String: Any]) throws -> String {
        sperre.lock()
        var zeile = "", summe = ""
        do {
            defer { sperre.unlock() }
            let t = jetzt()
            try FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
            let (vorher, offen) = try letzte()
            let kern = "{\"v\":1,\"zeit\":\"\(Spur.zeit("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", t))\",\"lauf\":\"\(lauf.id)\",\"schritt\":\(schritt),\"phase\":\"\(phase)\",\"art\":\"\(art)\",\"von\":\"\(von)\",\"zu\":\(zu),\"daten\":\(Spur.sauber(daten)),\"vorher\":\"\(vorher)\"}"
            summe = sha256(Data(kern.utf8))
            zeile = kern.dropLast() + ",\"summe\":\"\(summe)\"}"
            try Spur.anhaengen(Data(((offen ? "\n" : "") + zeile + "\n").utf8), ordner.appendingPathComponent(Spur.zeit("yyyy-MM", t) + ".jsonl"))
        } catch { throw SpurFehler() }
        melden(zeile)
        return summe
    }

    static func anhaengen(_ data: Data, _ u: URL) throws {
        if !FileManager.default.fileExists(atPath: u.path) { try data.write(to: u); return }
        let h = try FileHandle(forWritingTo: u)
        defer { try? h.close() }
        _ = try h.seekToEnd()
        try h.write(contentsOf: data)
    }

    // MARK: a run
    func beginn(_ daten: [String: Any]) throws -> SpurLauf {
        let lauf = SpurLauf(id: "L" + Spur.zeit("yyyyMMdd-HHmmss-", jetzt()) + zufall())
        lauf.summe = try schreiben(lauf, 0, "start", "lauf", "app", 0, daten)
        return lauf
    }

    /// Notes a step before it happens and returns its number.
    func start(_ lauf: SpurLauf, _ art: String, _ daten: [String: Any], von: String = "app") throws -> Int {
        let nr = lauf.n + 1, zu = art == "werkzeug" ? 0 : lauf.werkzeug
        lauf.summe = try schreiben(lauf, nr, "start", art, von, zu, daten)
        lauf.n = nr
        lauf.offen[nr] = (art: art, von: von, zu: zu)
        if art == "werkzeug" { lauf.werkzeug = nr }
        return nr
    }

    /// The result of a step that was started. Each step ends once.
    func ende(_ lauf: SpurLauf, _ nr: Int, _ daten: [String: Any]) throws {
        guard let o = lauf.offen[nr] else { throw SpurFehler() }
        lauf.summe = try schreiben(lauf, nr, "ende", o.art, o.von, o.zu, daten)
        lauf.offen[nr] = nil
        if lauf.werkzeug == nr { lauf.werkzeug = 0 }
    }

    @discardableResult
    func eintrag(_ lauf: SpurLauf, _ art: String, _ daten: [String: Any], von: String = "app") throws -> Int {
        let nr = lauf.n + 1
        lauf.summe = try schreiben(lauf, nr, "eintrag", art, von, lauf.werkzeug, daten)
        lauf.n = nr
        return nr
    }

    func schluss(_ lauf: SpurLauf, _ daten: [String: Any]) throws -> [String: Any] {
        var d = daten
        d["schritte"] = lauf.n
        lauf.summe = try schreiben(lauf, 0, "ende", "lauf", "app", 0, d)
        return ["lauf": lauf.id, "schritte": lauf.n, "summe": lauf.summe]
    }

    // MARK: retention
    /// Removes whole months after the retention period. The current month and the ones before it within the period stay.
    func aufraeumen(_ wunsch: Int) -> [String] {
        let monate = Spur.monate.contains(wunsch) ? wunsch : 12
        let ym = Spur.zeit("yyyy-MM", jetzt())
        func zahl(_ s: String) -> Int { (Int(s.prefix(4)) ?? 0) * 12 + (Int(s.dropFirst(5).prefix(2)) ?? 0) - 1 }
        var weg: [String] = []
        for n in dateien() where zahl(n) < zahl(ym) - monate {
            if (try? FileManager.default.removeItem(at: ordner.appendingPathComponent(n))) != nil { weg.append(n) }
        }
        return weg
    }
}

/// Contents of the runs, only while the person switched them on. The page encrypts (AES-256-GCM), this keeps the lines on
/// this computer, outside the data folder, and deletes them after 30 days.
final class SpurInhalte {
    static let tage = 30
    let ordner: URL
    var jetzt: () -> Date = { Date() }
    init(_ ordner: URL) { self.ordner = ordner }

    private func dateien() -> [String] {
        ((try? FileManager.default.contentsOfDirectory(atPath: ordner.path)) ?? []).filter { Spur.passt($0, "[0-9]{4}-[0-9]{2}-[0-9]{2}\\.jsonl") }.sorted()
    }

    /// Only encrypted lines: run, step, kind, nonce and ciphertext, nothing else.
    static func erlaubt(_ zeile: String) -> Bool {
        guard zeile.utf8.count <= 2_000_000, zeile.hasSuffix("\"}"),
              let kopf = String(zeile.prefix(200)).range(of: "^\\{\"lauf\":\"L[0-9]{8}-[0-9]{6}-[0-9a-f]{6}\",\"schritt\":[0-9]{1,6},\"was\":\"[a-z]{1,20}\",\"iv\":\"[A-Za-z0-9+/=]{16}\",\"ct\":\"", options: .regularExpression) else { return false }
        let ct = zeile.utf8.dropFirst(String(zeile.prefix(200))[kopf].utf8.count).dropLast(2)
        return !ct.isEmpty && ct.allSatisfy { ($0 >= 97 && $0 <= 122) || ($0 >= 65 && $0 <= 90) || ($0 >= 48 && $0 <= 57) || $0 == 43 || $0 == 47 || $0 == 61 }
    }

    func anhaengen(_ zeile: String) -> Bool {
        guard SpurInhalte.erlaubt(zeile) else { return false }
        aufraeumen(alles: false)
        do {
            try FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            try Spur.anhaengen(Data((zeile + "\n").utf8), ordner.appendingPathComponent(Spur.zeit("yyyy-MM-dd", jetzt()) + ".jsonl"))
            return true
        } catch { return false }
    }

    /// The encrypted lines of one run.
    func lesen(_ lauf: String) -> [String] {
        let marke = "\"lauf\":\"" + lauf + "\""
        return dateien().flatMap { n in ((try? String(contentsOf: ordner.appendingPathComponent(n), encoding: .utf8)) ?? "").split(separator: "\n").filter { $0.contains(marke) }.map(String.init) }
    }

    @discardableResult
    func aufraeumen(alles: Bool) -> Bool {
        let grenze = Spur.zeit("yyyy-MM-dd", jetzt().addingTimeInterval(-Double(SpurInhalte.tage) * 86400))
        var ok = true
        for n in dateien() where alles || String(n.prefix(10)) < grenze {
            if (try? FileManager.default.removeItem(at: ordner.appendingPathComponent(n))) == nil { ok = false }
        }
        return ok
    }
}
