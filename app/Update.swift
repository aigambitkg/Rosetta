// Rosetta für macOS: automatische Updates (gleiche Regeln wie linux/rosetta_update.py und windows/app/Update.cs).
// Nur in der verteilten App (Rosetta.dmg) und nur, wenn die Person "Neue Versionen anzeigen" eingeschaltet hat:
// rosetta-update.json aus dem neuesten GitHub-Release holen (ohne Cookies, ohne Version, ohne Kennung), Signatur
// (ECDSA P-256) mit dem eingebauten Schlüssel prüfen, nur höhere Versionen annehmen, die dmg nur von
// github.com/aigambitkg/Rosetta laden, Größe und SHA-256 prüfen, erst nach Klick installieren: Rosetta.app wird
// ersetzt und neu gestartet. Abschaltbar für die IT: Umgebungsvariable ROSETTA_UPDATES=aus oder
// `defaults write local.rosetta.app Updates aus` (auch per MDM-Profil).

import Cocoa
import CryptoKit

/// Öffentlicher Rosetta-Update-Schlüssel (Base64, 65 Byte). Leer = Updates abgeschaltet. Setzt pakete/update_signieren.py.
let updateKey = "BFssV9KJnOKqTsvyTCk45CapNJbohtWKn9mi06FzZ2jKdf4Xzt/h7ucAk28wQxszlR9LRA2JAibxjrFLRKFJ60Y="
let updateRepo = "https://github.com/aigambitkg/Rosetta"
let updateManifestURL = updateRepo + "/releases/latest/download/rosetta-update.json"
let updateHosts: Set<String> = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"]
let updateManifestLimit = 64 * 1024
let updateFileLimit = 400 * 1024 * 1024

struct UpdateFehler: Error { let text: String }

private var updOffer: [String: Any]?
private var updReady: (version: String, file: URL)?
private var updDownloader: UpdateDownloader?

/// Network for updates: no cookies, no cache, every redirect checked (only GitHub).
final class UpdateDownloader: NSObject, URLSessionDataDelegate {
    var session: URLSession!
    var data = Data()
    var file: FileHandle?
    var hasher = SHA256()
    var expected = 0
    var received = 0
    var lastStep = -1
    var limit = updateManifestLimit
    var progress: ((Int) -> Void)?
    var done: ((Result<Data, UpdateFehler>) -> Void)?
    var failure: UpdateFehler?

    override init() {
        super.init()
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieStorage = nil
        cfg.httpShouldSetCookies = false
        cfg.urlCache = nil
        cfg.httpAdditionalHeaders = ["User-Agent": "Rosetta"]
        cfg.timeoutIntervalForRequest = 60
        session = URLSession(configuration: cfg, delegate: self, delegateQueue: .main)
    }

    static func allowed(_ u: URL?) -> Bool {
        guard let u = u, u.scheme == "https", u.port == nil, u.user == nil, let h = u.host?.lowercased() else { return false }
        return updateHosts.contains(h)
    }

    func start(_ url: URL, to target: URL? = nil, size: Int = 0) {
        guard UpdateDownloader.allowed(url) else { finish(.failure(UpdateFehler(text: "Updates kommen nur von GitHub."))); return }
        if let t = target {
            FileManager.default.createFile(atPath: t.path, contents: nil, attributes: [.posixPermissions: 0o600])
            file = try? FileHandle(forWritingTo: t)
            expected = size
            limit = size
        }
        session.dataTask(with: url).resume()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        if UpdateDownloader.allowed(request.url) { completionHandler(request) } else {
            failure = UpdateFehler(text: "Die Update-Adresse leitet an eine fremde Stelle weiter. Abgebrochen.")
            completionHandler(nil)
        }
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code == 200 { completionHandler(.allow); return }
        failure = UpdateFehler(text: code == 404 ? "Für die neueste Version gibt es noch keine Update-Datei." : "GitHub antwortet mit Fehler \(code).")
        completionHandler(.cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive chunk: Data) {
        received += chunk.count
        if received > limit {
            failure = UpdateFehler(text: file == nil ? "Die Update-Datei ist zu groß." : "Die Datei ist größer als angekündigt. Abgebrochen.")
            dataTask.cancel()
            return
        }
        if let f = file {
            hasher.update(data: chunk)
            f.write(chunk)
            let step = received * 100 / max(expected, 1) / 5
            if step != lastStep { lastStep = step; progress?(step * 5) }
        } else {
            data.append(chunk)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        try? file?.close()
        if let f = failure { finish(.failure(f)); return }
        if let e = error { finish(.failure(UpdateFehler(text: "Keine Verbindung zu GitHub (\(String(e.localizedDescription.prefix(100)))).")));
            return }
        if file != nil {
            let hex = hasher.finalize().map { String(format: "%02x", $0) }.joined()
            finish(.success(Data(hex.utf8)))
        } else {
            finish(.success(data))
        }
    }

    func finish(_ r: Result<Data, UpdateFehler>) {
        session.finishTasksAndInvalidate()
        let cb = done
        done = nil
        cb?(r)
    }
}

extension AppDelegate {
    var updatesOn: Bool { !updateKey.isEmpty && standalone }

    func updateLocked() -> String {
        let env = (ProcessInfo.processInfo.environment["ROSETTA_UPDATES"] ?? "").lowercased()
        let pol = (UserDefaults.standard.string(forKey: "Updates") ?? "").lowercased()
        return ["aus", "off", "0", "nein", "no"].contains(env) || ["aus", "off", "0", "nein", "no"].contains(pol) ? "verwaltung" : ""
    }

    func updateState(_ extra: [String: Any] = [:]) -> [String: Any] {
        let d = UserDefaults.standard, locked = updateLocked()
        var st: [String: Any] = ["an": d.bool(forKey: "updatesAn") && locked.isEmpty, "gefragt": d.bool(forKey: "updatesGefragt"),
                                 "gesperrt": locked, "letzte": d.string(forKey: "updatesLetzte") ?? ""]
        for (k, v) in extra { st[k] = v }
        return st
    }

    func updateReply(_ extra: [String: Any] = [:]) {
        web.evaluateJavaScript("window.__appUpdate&&window.__appUpdate(\(json(updateState(extra))));", completionHandler: nil)
    }

    func updateMessage(_ type: String, _ body: [String: Any]) {
        guard updatesOn else { return }
        switch type {
        case "updateSet":
            if !updateLocked().isEmpty { updateReply(); return }
            let on = (body["an"] as? Bool) == true
            UserDefaults.standard.set(on, forKey: "updatesAn")
            UserDefaults.standard.set(true, forKey: "updatesGefragt")
            if !on { updOffer = nil; updateReply(["status": "", "angebot": NSNull()]) } else { updateReply() }
        case "updateAsked":
            UserDefaults.standard.set(true, forKey: "updatesGefragt")
        case "updateCheck":
            updateCheck()
        case "updateDownload":
            updateDownload((body["version"] as? String) ?? "")
        case "updateApply":
            updateApply((body["version"] as? String) ?? "")
        default:
            break
        }
    }

    // MARK: checks

    static func versionParts(_ s: String) -> [Int] {
        var nums: [Int] = []
        var cur = ""
        for ch in s + " " {
            if ch.isASCII && ch.isNumber { cur.append(ch) } else if !cur.isEmpty { nums.append(Int(cur) ?? 0); cur = "" }
        }
        nums = Array(nums.prefix(4))
        while nums.count < 4 { nums.append(0) }
        return nums
    }

    /// two spellings: YYYY.MM.DD.N (date, until now) and YYYYVx.y (new, e.g. 2027V0.36); the new one always ranks higher
    static let versionPattern = #"^(?:[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,3}|[0-9]{4}V[0-9]{1,3}\.[0-9]{1,3})\z"#

    static func versionKey(_ s: String) -> [Int] {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if matches(t, #"^v?[0-9]{4}V[0-9]{1,3}\.[0-9]{1,3}\z"#) {
            let p = versionParts(t)
            return [1, p[0], p[1], p[2], 0]
        }
        return [0] + versionParts(s)
    }

    static func newer(_ a: String, than b: String) -> Bool {
        let x = versionKey(a), y = versionKey(b)
        for i in 0..<5 where x[i] != y[i] { return x[i] > y[i] }
        return false
    }

    func installedVersion() -> String {
        guard let page = Bundle.main.url(forResource: "rosetta", withExtension: "html"),
              let text = try? String(contentsOf: page, encoding: .utf8),
              let r = text.range(of: #"const COCKPIT_VERSION="[^"]+""#, options: .regularExpression) else { return "" }
        return String(text[r].dropFirst("const COCKPIT_VERSION=\"".count).dropLast())
    }

    static func matches(_ s: String, _ pattern: String) -> Bool { s.range(of: pattern, options: .regularExpression) != nil }

    /// the offer, or nil when the version is not newer
    func checkManifest(_ raw: Data) throws -> [String: Any]? {
        if updateKey.isEmpty { throw UpdateFehler(text: "Updates sind in dieser Version noch nicht eingerichtet.") }
        guard raw.count > 0, raw.count <= updateManifestLimit else { throw UpdateFehler(text: "Die Update-Datei ist zu groß oder leer.") }
        guard let outer = (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any], let text = outer["manifest"] as? String,
              let sigB64 = outer["signatur"] as? String, let sigData = Data(base64Encoded: sigB64) else {
            throw UpdateFehler(text: "Die Update-Datei ist beschädigt.")
        }
        guard let keyData = Data(base64Encoded: updateKey), let key = try? P256.Signing.PublicKey(x963Representation: keyData),
              let sig = try? P256.Signing.ECDSASignature(rawRepresentation: sigData),
              key.isValidSignature(sig, for: Data(text.utf8)) else {
            throw UpdateFehler(text: "Die Update-Datei ist nicht von Rosetta signiert. Es wird nichts installiert.")
        }
        guard let m = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] else {
            throw UpdateFehler(text: "Die Update-Datei ist beschädigt.")
        }
        guard (m["produkt"] as? String) == "rosetta", (m["format"] as? Int) == 1 else { throw UpdateFehler(text: "Die Update-Datei passt nicht zu Rosetta.") }
        let ver = (m["version"] as? String) ?? ""
        guard AppDelegate.matches(ver, AppDelegate.versionPattern) else { throw UpdateFehler(text: "Die Update-Datei nennt keine gültige Version.") }
        if !AppDelegate.newer(ver, than: installedVersion()) { return nil }
        guard let f = (m["dateien"] as? [String: Any])?["mac"] as? [String: Any] else {
            throw UpdateFehler(text: "Für dieses System gibt es in der neuen Version keine Datei.")
        }
        let name = (f["name"] as? String) ?? "", sha = (f["sha256"] as? String) ?? "", size = (f["groesse"] as? Int) ?? 0
        guard AppDelegate.matches(name, #"^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$"#), !name.contains(".."),
              AppDelegate.matches(sha, #"^[0-9a-f]{64}$"#), size > 0, size <= updateFileLimit else {
            throw UpdateFehler(text: "Die Angaben zur Datei in der Update-Datei sind ungültig.")
        }
        func texts(_ o: Any?) -> [String: String] {
            let d = o as? [String: Any] ?? [:]
            return ["de": String(((d["de"] as? String) ?? "").prefix(2000)), "en": String(((d["en"] as? String) ?? "").prefix(2000))]
        }
        return ["version": ver, "datei": name, "sha256": sha, "groesse": size, "url": "\(updateRepo)/releases/download/v\(ver)/\(name)",
                "notizen": texts(m["notizen"]), "hinweis": texts(m["hinweis"]), "datum": String(((m["datum"] as? String) ?? "").prefix(10))]
    }

    func updateCheck() {
        guard updatesOn, (updateState()["an"] as? Bool) == true else { updateReply(["status": "", "angebot": NSNull()]); return }
        let dl = UpdateDownloader()
        updDownloader = dl
        dl.done = { [weak self] r in
            guard let self = self else { return }
            UserDefaults.standard.set(ISO8601DateFormatter().string(from: Date()), forKey: "updatesLetzte")
            do {
                let offer = try self.checkManifest(try r.get())
                updOffer = offer
                self.updateReply(["status": offer == nil ? "aktuell" : "neu", "fehler": "", "angebot": offer ?? NSNull()])
            } catch let e as UpdateFehler {
                updOffer = nil
                self.updateReply(["status": "fehler", "fehler": e.text, "angebot": NSNull()])
            } catch {
                self.updateReply(["status": "fehler", "fehler": "Prüfung nicht möglich.", "angebot": NSNull()])
            }
        }
        dl.start(URL(string: updateManifestURL)!)
    }

    func updateFolder() -> URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Rosetta/update", isDirectory: true)
    }

    func updateDownload(_ version: String) {
        guard let offer = updOffer, (offer["version"] as? String) == version, (updateState()["an"] as? Bool) == true,
              let name = offer["datei"] as? String, let urlText = offer["url"] as? String, let url = URL(string: urlText),
              let size = offer["groesse"] as? Int, let sha = offer["sha256"] as? String else {
            updateReply(["status": "fehler", "fehler": "Bitte erst nach Updates suchen."]); return
        }
        let fm = FileManager.default, folder = updateFolder()
        try? fm.removeItem(at: folder)
        try? fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let target = folder.appendingPathComponent(name)
        let dl = UpdateDownloader()
        updDownloader = dl
        dl.progress = { [weak self] p in self?.updateReply(["status": "laedt", "fortschritt": p]) }
        dl.done = { [weak self] r in
            guard let self = self else { return }
            switch r {
            case .success(let hex) where String(decoding: hex, as: UTF8.self) == sha && dl.received == size:
                updReady = (version, target)
                self.updateReply(["status": "geladen", "version": version, "datei": name, "sha256": sha])
            case .success:
                try? fm.removeItem(at: target)
                self.updateReply(["status": "fehler", "fehler": "Die Prüfsumme stimmt nicht. Die Datei wurde gelöscht, nichts installiert."])
            case .failure(let e):
                try? fm.removeItem(at: target)
                self.updateReply(["status": "fehler", "fehler": e.text])
            }
        }
        dl.start(url, to: target, size: size)
    }

    func sha256File(_ url: URL) -> String {
        guard let h = try? FileHandle(forReadingFrom: url) else { return "" }
        defer { try? h.close() }
        var hasher = SHA256()
        while true {
            let chunk = h.readData(ofLength: 1 << 20)
            if chunk.isEmpty { break }
            hasher.update(data: chunk)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    @discardableResult
    func run(_ tool: String, _ args: [String]) -> Int32 {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: tool)
        p.arguments = args
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return -1 }
        p.waitUntilExit()
        return p.terminationStatus
    }

    func updateApply(_ version: String) {
        guard let ready = updReady, ready.version == version, let offer = updOffer,
              FileManager.default.fileExists(atPath: ready.file.path) else {
            updateReply(["status": "fehler", "fehler": "Die geprüfte Datei fehlt. Bitte noch einmal installieren."]); return
        }
        // checked once more right before it is used
        guard sha256File(ready.file) == (offer["sha256"] as? String) else {
            updateReply(["status": "fehler", "fehler": "Die Prüfsumme stimmt nicht mehr. Nichts installiert."]); return
        }
        let fm = FileManager.default, folder = updateFolder()
        let mount = folder.appendingPathComponent("volume"), fresh = folder.appendingPathComponent("neu")
        try? fm.createDirectory(at: mount, withIntermediateDirectories: true)
        try? fm.removeItem(at: fresh)
        try? fm.createDirectory(at: fresh, withIntermediateDirectories: true)
        let current = Bundle.main.bundleURL
        func manual(_ why: String) {
            NSWorkspace.shared.open(ready.file)
            updateReply(["status": "manuell", "fehler": why + " Die geprüfte Datei ist geöffnet: Rosetta in den Programme-Ordner ziehen und ersetzen."])
        }
        guard fm.isWritableFile(atPath: current.deletingLastPathComponent().path) else {
            manual("Rosetta darf sich in diesem Ordner nicht selbst ersetzen."); return
        }
        guard run("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount.path, ready.file.path]) == 0 else {
            manual("Die Datei ließ sich nicht öffnen."); return
        }
        let apps = ((try? fm.contentsOfDirectory(atPath: mount.path)) ?? []).filter { $0.hasSuffix(".app") }
        let copied = apps.count == 1 && run("/usr/bin/ditto", [mount.appendingPathComponent(apps[0]).path, fresh.appendingPathComponent("Rosetta.app").path]) == 0
        run("/usr/bin/hdiutil", ["detach", mount.path, "-force"])
        guard copied else { manual("In der Datei fehlt Rosetta.app."); return }
        // a small helper waits until Rosetta has quit, swaps the app (keeps the old one if anything fails) and starts it again
        let script = folder.appendingPathComponent("tauschen.sh")
        let sh = """
        #!/bin/sh
        while kill -0 "$1" 2>/dev/null; do sleep 0.2; done
        if mv "$2" "$2.vor-update" && mv "$3" "$2"; then rm -rf "$2.vor-update"; else [ -d "$2" ] || mv "$2.vor-update" "$2"; fi
        open "$2"

        """
        guard (try? sh.write(to: script, atomically: true, encoding: .utf8)) != nil else { manual("Austausch nicht möglich."); return }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = [script.path, String(ProcessInfo.processInfo.processIdentifier), current.path, fresh.appendingPathComponent("Rosetta.app").path]
        do { try p.run() } catch { manual("Austausch nicht möglich."); return }
        NSApp.terminate(nil)
    }
}
