// Rosetta für macOS: Verbindung mit Claude Desktop (gleiche Regeln wie linux/rosetta_claude.py und windows/app/Claude.cs).
// Rosetta meldet sich nirgends bei Anthropic an und sendet selbst nichts. Claude Desktop startet die Erweiterung
// Rosetta.mcpb auf diesem Rechner; sie liest den Datenordner nur, solange ~/.rosetta/verbindung.json besteht:
//   verbinden   schreibt die Datei (nur nach Klick und Aufklärung in der Oberfläche) und öffnet die Erweiterung in Claude
//   trennen     löscht sie; der Server prüft sie vor jedem Aufruf, darum wirkt das sofort
//   nachziehen  trägt einen umgezogenen Datenordner ein, legt aber nie selbst eine Verbindung an
// Ob die Verbindung steht, zeigt das Protokoll einstellungen/mcp-protokoll.jsonl (Startzeile der Erweiterung, keine Inhalte).

import Cocoa

/// Reading and writing without any window.
struct ClaudeLink {
    static let fileName = "Rosetta.mcpb"
    static let logTail: UInt64 = 1024 * 1024
    var home: URL

    var pointer: URL { return home.appendingPathComponent(".rosetta").appendingPathComponent("verbindung.json") }

    func read() -> [String: Any]? {
        guard let data = try? Data(contentsOf: pointer), let d = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              d["daten"] is String else { return nil }
        return d
    }

    func write(_ data: URL, _ since: String) throws {
        try FileManager.default.createDirectory(at: pointer.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let d = try JSONSerialization.data(withJSONObject: ["daten": data.standardizedFileURL.path, "seit": since])
        try d.write(to: pointer, options: .atomic)
    }

    func connect(_ data: URL) throws {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
        try write(data, f.string(from: Date()))
    }

    func disconnect() throws {
        if FileManager.default.fileExists(atPath: pointer.path) { try FileManager.default.removeItem(at: pointer) }
    }

    func follow(_ data: URL) {
        guard let d = read(), (d["daten"] as? String) != data.standardizedFileURL.path else { return }
        try? write(data, (d["seit"] as? String) ?? "")
    }

    /// Time of the last line and version of the last start since the connection was switched on; empty if Claude never started it.
    func lastUse(_ data: URL, _ since: String) -> (String, String) {
        let log = data.appendingPathComponent("einstellungen").appendingPathComponent("mcp-protokoll.jsonl")
        guard let fh = try? FileHandle(forReadingFrom: log) else { return ("", "") }
        defer { try? fh.close() }
        let size = (try? fh.seekToEnd()) ?? 0
        try? fh.seek(toOffset: size > ClaudeLink.logTail ? size - ClaudeLink.logTail : 0)
        guard let raw = try? fh.readToEnd() else { return ("", "") }
        var last = "", version = ""
        for line in raw.split(separator: 10) {
            guard let d = (try? JSONSerialization.jsonObject(with: Data(line))) as? [String: Any], let at = d["zeit"] as? String, at >= since else { continue }
            last = at
            if (d["werkzeug"] as? String) == "verbunden" { version = String(((d["version"] as? String) ?? "").prefix(40)) }
        }
        return version.isEmpty ? ("", "") : (last, version)
    }
}

extension AppDelegate {
    var claudeLink: ClaudeLink { return ClaudeLink(home: FileManager.default.homeDirectoryForCurrentUser) }

    /// Claude Desktop by its own identifier. The file type is not asked: archive programs may claim every zip.
    var claudeApp: URL? { return NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.anthropic.claudefordesktop") }

    var claudeFile: URL? {
        let places = [Bundle.main.resourceURL, repoDir].compactMap { $0?.appendingPathComponent("mcp").appendingPathComponent(ClaudeLink.fileName) }
        return places.first { FileManager.default.fileExists(atPath: $0.path) }
    }

    func claudeState() -> [String: Any] {
        let d = claudeLink.read()
        let since = (d?["seit"] as? String) ?? ""
        let use = d == nil ? ("", "") : claudeLink.lastUse(dataDir, since)
        return ["an": d != nil, "seit": since, "zuletzt": use.0, "version": use.1, "programm": claudeApp != nil, "datei": claudeFile != nil]
    }

    func claudeReply(_ kind: String, way: String = "", error: String = "") {
        var s = claudeState()
        s["aktion"] = kind
        s["weg"] = way
        s["fehler"] = error
        web.evaluateJavaScript("window.__appClaude&&window.__appClaude(\(json(s)));", completionHandler: nil)
    }

    func claudeMessage(_ kind: String) {
        if kind == "claudeStatus" { claudeReply(kind); return }
        do {
            if kind == "claudeDisconnect" {
                try claudeLink.disconnect()
                claudeReply(kind)
                return
            }
            guard let file = claudeFile else {
                claudeReply(kind, error: "Die Datei Rosetta.mcpb fehlt in dieser Installation. Bitte installiere Rosetta neu.")
                return
            }
            if kind == "claudeConnect" {
                try claudeLink.connect(dataDir)
                guard let app = claudeApp else { claudeReply(kind, way: "fehlt"); return }
                NSWorkspace.shared.open([file], withApplicationAt: app, configuration: NSWorkspace.OpenConfiguration()) { _, err in
                    DispatchQueue.main.async { self.claudeReply(kind, way: err == nil ? "geoeffnet" : "fehlt") }
                }
            } else if kind == "claudeFile" {
                let fm = FileManager.default
                let folder = fm.urls(for: .downloadsDirectory, in: .userDomainMask).first ?? fm.homeDirectoryForCurrentUser
                let target = folder.appendingPathComponent(ClaudeLink.fileName)
                try Data(contentsOf: file).write(to: target, options: .atomic)
                NSWorkspace.shared.activateFileViewerSelecting([target])
                claudeReply(kind, way: "datei")
            }
        } catch {
            claudeReply(kind, error: "Speichern fehlgeschlagen: " + error.localizedDescription)
        }
    }
}
