// Rosetta für macOS: Wissensbasis (Harness Phase 4, Schritt A). Vorbild: linux/rosetta_wissen.py, gleich in windows/app/Wissen.cs.
// Ein Eintrag ist eine Textdatei <kennung>.md im Ordner „wissen“ des Datenordners. Die Oberfläche liest die Einträge erst,
// wenn die Person den Bereich „Wissen“ öffnet, und schreibt jeden einzeln. Nichts hiervon sendet etwas.
// Eine Datei, die die Person aufnimmt, wird nur gelesen und als Bytes an die Oberfläche gegeben; den Text gewinnt die
// Oberfläche selbst (web/quellen/lesen.js). Fehler kommen als Kennung zurück, den Wortlaut zeigt die Oberfläche.
// Ohne Fenster, damit tests/wissen_faelle.py dieselben Fälle gegen Python, C# und Swift laufen lassen kann. Anbindung: WissenFenster.swift.
import Foundation

/// Reading and writing without any window, so it can be checked on its own.
enum Wissen {
    static let ordner = "wissen"
    static let maxEintrag = 6 * 1024 * 1024, maxAnzahl = 5000, maxGesamt = 200 * 1024 * 1024, maxDatei = 25 * 1024 * 1024, maxText = 4_000_000
    static let arten = ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "md", "markdown", "csv", "tsv", "json", "xml", "html", "htm", "log", "yaml", "yml", "ini", "rst", "tex"]

    /// <kennung>.md: lower-case letters, digits and hyphens, at most 63 characters before the ending.
    static func nameOk(_ name: String?) -> Bool {
        guard let name = name else { return false }
        let u = Array(name.unicodeScalars)
        guard u.count >= 4, u.count <= 66, name.hasSuffix(".md") else { return false }
        for (i, c) in u.dropLast(3).enumerated() {
            let low = (c.value >= 97 && c.value <= 122) || (c.value >= 48 && c.value <= 57)
            if !low && !(c.value == 45 && i > 0) { return false }
        }
        return true
    }

    static func fehler(_ code: String) -> [String: Any] { ["ok": false, "fehler": code] }

    static func istLink(_ u: URL) -> Bool { ((try? u.resourceValues(forKeys: [.isSymbolicLinkKey]))?.isSymbolicLink) == true }

    static func lesen(_ dataDir: URL) -> [String: Any] {
        let d = dataDir.appendingPathComponent(ordner)
        let names = ((try? FileManager.default.contentsOfDirectory(atPath: d.path)) ?? []).sorted { $0.unicodeScalars.lexicographicallyPrecedes($1.unicodeScalars) }
        var out: [[String: Any]] = []
        var gesamt = 0, uebersprungen = 0, zuviel = false
        for n in names {
            if n.hasPrefix(".") || n.hasSuffix(".tmp-rosetta") { continue }
            let u = d.appendingPathComponent(n)
            let v = try? u.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
            if !nameOk(n) || v?.isRegularFile != true || v?.isSymbolicLink == true { uebersprungen += 1; continue }
            let size = v?.fileSize ?? 0
            if size > maxEintrag { uebersprungen += 1; continue }
            if out.count >= maxAnzahl || gesamt + size > maxGesamt { zuviel = true; break }
            guard let data = try? Data(contentsOf: u) else { uebersprungen += 1; continue }
            out.append(["name": n, "content": String(decoding: data, as: UTF8.self)])
            gesamt += size
        }
        return ["ok": true, "eintraege": out, "zuviel": zuviel, "uebersprungen": uebersprungen]
    }

    static func speichern(_ dataDir: URL, _ name: String?, _ content: String?) -> [String: Any] {
        guard nameOk(name), let name = name, let content = content else { return fehler("name") }
        let data = Data(content.utf8)
        if data.count > maxEintrag { return fehler("zu-gross") }
        let d = dataDir.appendingPathComponent(ordner), u = d.appendingPathComponent(name), fm = FileManager.default
        do {
            try fm.createDirectory(at: d, withIntermediateDirectories: true)
            var istOrdner: ObjCBool = false
            if istLink(u) || (fm.fileExists(atPath: u.path, isDirectory: &istOrdner) && istOrdner.boolValue) { return fehler("name") }
            if !fm.fileExists(atPath: u.path) && ((try? fm.contentsOfDirectory(atPath: d.path)) ?? []).filter({ nameOk($0) }).count >= maxAnzahl { return fehler("voll") }
            try data.write(to: u, options: .atomic)
        } catch { return fehler("schreiben") }
        return ["ok": true, "name": name]
    }

    static func loeschen(_ dataDir: URL, _ name: String?) -> [String: Any] {
        guard nameOk(name), let name = name else { return fehler("name") }
        let u = dataDir.appendingPathComponent(ordner).appendingPathComponent(name)
        var istOrdner: ObjCBool = false
        let da = FileManager.default.fileExists(atPath: u.path, isDirectory: &istOrdner)
        if istLink(u) || (da && istOrdner.boolValue) { return fehler("name") }   // a link or a folder in the folder is never read, written or removed
        if da {
            do { try FileManager.default.removeItem(at: u) } catch { return fehler("schreiben") }
        }
        return ["ok": true, "name": name]
    }

    /// The bytes of a file the person picked in the dialog of the system, for the reader of the page.
    static func datei(_ u: URL) -> [String: Any] {
        let shown = String(u.lastPathComponent.prefix(120))
        func fail(_ code: String) -> [String: Any] { ["ok": false, "fehler": code, "name": shown] }
        if !arten.contains(u.pathExtension.lowercased()) { return fail("unbekannt") }
        let size = (try? u.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
        if size > maxDatei { return fail("zu-gross") }
        guard let data = try? Data(contentsOf: u) else { return fail("lesen") }
        return ["ok": true, "name": shown, "groesse": data.count, "base64": data.base64EncodedString()]
    }
}
