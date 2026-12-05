// Rosetta für macOS: Firmenkonto (SSO), Identitätsnachweis über OpenID Connect (gleiche Regeln wie linux/rosetta_sso.py
// und windows/app/Sso.cs). Nur nach Klick der Person: Adressen des Anmeldedienstes holen, den normalen Browser öffnen
// (Authorization Code mit PKCE, RFC 8252), den Einmal-Code auf 127.0.0.1 bzw. localhost annehmen, gegen die signierte
// Bestätigung (ID-Token) tauschen und den passenden öffentlichen Schlüssel des Anmeldedienstes holen. Geprüft wird die
// Bestätigung in der Oberfläche (web/quellen/sso.js). Angefragt wird nur "openid profile email"; Zugriffs-Token werden
// verworfen, nichts wird gespeichert. Verbunden wird ausschließlich mit dem hinterlegten Anmeldedienst, ohne
// Weiterleitungen und ohne Cookies.
// Richtlinien der IT (Konfigurationsprofil für local.rosetta.app, `defaults write local.rosetta.app …` oder
// Umgebungsvariable): Sso = aus schaltet ab, SsoAussteller + SsoClientId (+ SsoDomain, SsoClientGeheimnis, SsoPort)
// legen den Anmeldedienst für alle fest.

import Cocoa
import CryptoKit
import Network

struct SsoFehler: Error { let text: String }

let ssoScope = "openid profile email"
let ssoGoogle = "https://accounts.google.com"
let ssoDocLimit = 256 * 1024
let ssoTokenLimit = 64 * 1024
let ssoIdTokenLimit = 16 * 1024
let ssoWaitSeconds = 300.0
let ssoEnv = ["Sso": "ROSETTA_SSO", "SsoAussteller": "ROSETTA_SSO_AUSSTELLER", "SsoClientId": "ROSETTA_SSO_CLIENT_ID",
              "SsoDomain": "ROSETTA_SSO_DOMAIN", "SsoClientGeheimnis": "ROSETTA_SSO_CLIENT_GEHEIMNIS", "SsoPort": "ROSETTA_SSO_PORT"]
let ssoPages: [String: (String, String)] = [
    "de.ok": ("Anmeldung abgeschlossen", "Du kannst dieses Fenster schließen und zu Rosetta zurückkehren. Rosetta prüft die Bestätigung jetzt auf deinem Rechner."),
    "de.fehler": ("Anmeldung nicht abgeschlossen", "Der Anmeldedienst hat die Anmeldung abgelehnt oder sie wurde abgebrochen. Du kannst dieses Fenster schließen und es in Rosetta noch einmal versuchen."),
    "de.fremd": ("Diese Seite gehört zu Rosetta", "Die Anfrage passt zu keiner laufenden Anmeldung."),
    "en.ok": ("Sign-in complete", "You can close this window and return to Rosetta. Rosetta now checks the confirmation on your computer."),
    "en.fehler": ("Sign-in not completed", "The sign-in service declined the sign-in or it was cancelled. You can close this window and try again in Rosetta."),
    "en.fremd": ("This page belongs to Rosetta", "The request does not match a running sign-in.")]

private var ssoRun = 0                 // number of the running sign-in; a cancelled or replaced one never reaches the page
private var ssoListener: NWListener?

func ssoMatches(_ text: String, _ pattern: String) -> Bool {
    return text.range(of: pattern, options: .regularExpression) != nil
}

func ssoB64Url(_ data: Data) -> String {
    return data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}

func ssoEncode(_ text: String) -> String {
    var ok = CharacterSet.alphanumerics
    ok.insert(charactersIn: "-._~")
    return text.addingPercentEncoding(withAllowedCharacters: ok) ?? ""
}

func ssoTrimSlash(_ text: String) -> String {
    var t = text
    while t.hasSuffix("/") { t.removeLast() }
    return t
}

func ssoHttps(_ text: String) -> Bool {
    guard !text.isEmpty, text.count <= 600, let u = URLComponents(string: text) else { return false }
    return u.scheme == "https" && u.user == nil && u.password == nil && u.fragment == nil && !(u.host ?? "").isEmpty
}

/// Network for the sign-in: no cookies, no cache, redirects are not followed.
final class SsoHTTP: NSObject, URLSessionTaskDelegate {
    static let shared = SsoHTTP()
    private var session: URLSession!

    override init() {
        super.init()
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieStorage = nil
        cfg.httpShouldSetCookies = false
        cfg.urlCache = nil
        cfg.httpAdditionalHeaders = ["User-Agent": "Rosetta", "Accept": "application/json"]
        cfg.timeoutIntervalForRequest = 20
        session = URLSession(configuration: cfg, delegate: self, delegateQueue: .main)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func request(_ address: String, form: [String: String]?, limit: Int, done: @escaping (Result<[String: Any], SsoFehler>) -> Void) {
        guard ssoHttps(address), let url = URL(string: address) else {
            done(.failure(SsoFehler(text: "Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.")))
            return
        }
        let host = url.host ?? ""
        var req = URLRequest(url: url)
        if let form = form {
            req.httpMethod = "POST"
            req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
            req.httpBody = form.map { ssoEncode($0.key) + "=" + ssoEncode($0.value) }.joined(separator: "&").data(using: .utf8)
        }
        session.dataTask(with: req) { data, response, error in
            guard error == nil, let http = response as? HTTPURLResponse, let data = data else {
                done(.failure(SsoFehler(text: "Keine Verbindung zum Anmeldedienst (\(host)).")))
                return
            }
            if (300..<400).contains(http.statusCode) {
                done(.failure(SsoFehler(text: "Der Anmeldedienst leitet an eine andere Adresse weiter. Abgebrochen.")))
                return
            }
            if data.count > limit {
                done(.failure(SsoFehler(text: "Die Antwort des Anmeldedienstes ist zu groß.")))
                return
            }
            let doc = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            if http.statusCode != 200 {
                let detail = String(((doc?["error_description"] as? String) ?? (doc?["error"] as? String) ?? "").prefix(200))
                done(.failure(SsoFehler(text: "Der Anmeldedienst (\(host)) antwortet mit Fehler \(http.statusCode)." + (detail.isEmpty ? "" : " " + detail))))
                return
            }
            guard let out = doc else {
                done(.failure(SsoFehler(text: "Die Antwort des Anmeldedienstes ist nicht lesbar.")))
                return
            }
            done(.success(out))
        }.resume()
    }
}

extension AppDelegate {
    // MARK: Richtlinien

    static func ssoOff(_ value: String) -> Bool {
        return ["aus", "off", "0", "nein", "no", "false"].contains(value.trimmingCharacters(in: .whitespaces).lowercased())
    }

    /// Konfigurationsprofil oder defaults (local.rosetta.app) vor der Umgebungsvariablen
    static func ssoPolicy(_ name: String) -> String {
        if let v = UserDefaults.standard.object(forKey: name) {
            let text: String
            if let b = v as? Bool, name == "Sso" { text = b ? "an" : "aus" } else { text = "\(v)" }
            let t = text.trimmingCharacters(in: .whitespaces)
            if !t.isEmpty { return t }
        }
        guard let env = ssoEnv[name] else { return "" }
        return (ProcessInfo.processInfo.environment[env] ?? "").trimmingCharacters(in: .whitespaces)
    }

    func ssoState() -> [String: Any] {
        var fixed: Any = NSNull()
        if !AppDelegate.ssoPolicy("SsoAussteller").isEmpty && !AppDelegate.ssoPolicy("SsoClientId").isEmpty {
            fixed = ["aussteller": AppDelegate.ssoPolicy("SsoAussteller"), "clientId": AppDelegate.ssoPolicy("SsoClientId"),
                     "domain": AppDelegate.ssoPolicy("SsoDomain")]
        }
        return ["gesperrt": AppDelegate.ssoOff(AppDelegate.ssoPolicy("Sso")) ? "verwaltung" : "", "richtlinie": fixed]
    }

    // MARK: Einstellung prüfen

    /// Richtlinie der IT vor dem, was die Oberfläche nennt (Team-Standard oder eigene Angabe)
    static func ssoSetting(_ wish: [String: Any]) throws -> [String: String] {
        if ssoOff(ssoPolicy("Sso")) { throw SsoFehler(text: "Die Anmeldung mit dem Firmenkonto ist von der Verwaltung abgeschaltet.") }
        func w(_ key: String) -> String {
            guard let v = wish[key], !(v is NSNull) else { return "" }
            return "\(v)".trimmingCharacters(in: .whitespaces)
        }
        var aus = w("aussteller"), cid = w("clientId"), dom = w("domain"), geh = w("geheimnis"), portText = w("port")
        if !ssoPolicy("SsoAussteller").isEmpty && !ssoPolicy("SsoClientId").isEmpty {
            aus = ssoPolicy("SsoAussteller"); cid = ssoPolicy("SsoClientId"); dom = ssoPolicy("SsoDomain")
            geh = ssoPolicy("SsoClientGeheimnis"); portText = ssoPolicy("SsoPort")
        }
        dom = dom.lowercased()
        while dom.hasPrefix("@") { dom.removeFirst() }
        var port = 0
        if !portText.isEmpty && portText != "0" { port = Int(portText) ?? -1 }
        if aus.isEmpty || cid.isEmpty { throw SsoFehler(text: "Für die Anmeldung mit dem Firmenkonto fehlen die Adresse des Anmeldedienstes und die Client-ID.") }
        if !ssoHttps(aus) || URLComponents(string: aus)?.query != nil {
            throw SsoFehler(text: "Die Adresse des Anmeldedienstes muss mit https:// beginnen und darf keine Zusätze enthalten.")
        }
        if !ssoMatches(cid, "^[\\x21-\\x7e]{1,200}$") { throw SsoFehler(text: "Die Client-ID ist ungültig.") }
        if !dom.isEmpty && (dom.count > 253 || !ssoMatches(dom, "^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$")) {
            throw SsoFehler(text: "Die Firmen-Domain ist ungültig (Beispiel: firma.de).")
        }
        if !geh.isEmpty && !ssoMatches(geh, "^[\\x21-\\x7e]{1,200}$") { throw SsoFehler(text: "Das Client-Geheimnis ist ungültig.") }
        if port != 0 && !(1024...65535).contains(port) { throw SsoFehler(text: "Der Port für die Rückgabe muss zwischen 1024 und 65535 liegen.") }
        if ssoTrimSlash(aus) == ssoGoogle && dom.isEmpty {
            throw SsoFehler(text: "Für Google Workspace ist die Firmen-Domain Pflicht, sonst könnte jedes Google-Konto bestätigen.")
        }
        return ["aussteller": aus, "clientId": cid, "domain": dom, "geheimnis": geh, "port": String(port)]
    }

    // MARK: Anmeldedienst

    static func ssoDiscover(_ cfg: [String: String], done: @escaping (Result<[String: String], SsoFehler>) -> Void) {
        let base = ssoTrimSlash(cfg["aussteller"] ?? "")
        SsoHTTP.shared.request(base + "/.well-known/openid-configuration", form: nil, limit: ssoDocLimit) { r in
            switch r {
            case .failure(let e):
                done(.failure(e))
            case .success(let doc):
                let iss = (doc["issuer"] as? String) ?? ""
                if ssoTrimSlash(iss) != base {
                    done(.failure(SsoFehler(text: iss.contains("{tenantid}")
                        ? "Bitte die Adresse mit der Verzeichnis-ID der Firma angeben, nicht „common“ oder „organizations“ (Beispiel: https://login.microsoftonline.com/<Verzeichnis-ID>/v2.0)."
                        : "Der Anmeldedienst nennt einen anderen Aussteller als hinterlegt. Abgebrochen.")))
                    return
                }
                var out = ["issuer": iss]
                for key in ["authorization_endpoint", "token_endpoint", "jwks_uri"] {
                    let v = (doc[key] as? String) ?? ""
                    if !ssoHttps(v) {
                        done(.failure(SsoFehler(text: "Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.")))
                        return
                    }
                    out[key] = v
                }
                done(.success(out))
            }
        }
    }

    static func ssoRsaKeys(_ doc: [String: Any]) -> [[String: Any]] {
        var list: [[String: Any]] = []
        for item in (doc["keys"] as? [Any]) ?? [] {
            guard let k = item as? [String: Any], (k["kty"] as? String) == "RSA" else { continue }
            let use = (k["use"] as? String) ?? ""
            let n = (k["n"] as? String) ?? "", e = (k["e"] as? String) ?? ""
            if !(use.isEmpty || use == "sig") || !ssoMatches(n, "^[A-Za-z0-9_-]{300,1400}$") || !ssoMatches(e, "^[A-Za-z0-9_-]{1,16}$") { continue }
            list.append(["kty": "RSA", "n": n, "e": e, "kid": String(((k["kid"] as? String) ?? "").prefix(200)), "alg": "RS256"])
            if list.count >= 50 { break }
        }
        return list
    }

    static func ssoTokenHead(_ token: String) -> [String: Any] {
        var part = String(token.split(separator: ".", omittingEmptySubsequences: false).first ?? "")
        part = part.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        part += String(repeating: "=", count: (4 - part.count % 4) % 4)
        guard let data = Data(base64Encoded: part), let head = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return [:] }
        return head
    }

    static func ssoSame(_ a: String, _ b: String) -> Bool {
        let x = Array(a.utf8), y = Array(b.utf8)
        if x.count != y.count { return false }
        var diff: UInt8 = 0
        for i in 0..<x.count { diff |= x[i] ^ y[i] }
        return diff == 0
    }

    // MARK: lokale Rückgabe-Adresse

    static func ssoPage(_ conn: NWConnection, status: String, lang: String, kind: String) {
        let t = ssoPages[lang + "." + kind] ?? ("Rosetta", "")
        let body = Data(("<!doctype html><html lang=\"\(lang)\"><meta charset=\"utf-8\"><title>Rosetta</title>"
            + "<body style=\"font-family:system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.5rem;color:#1b1b1f\">"
            + "<h1 style=\"font-size:1.4rem\">\(t.0)</h1><p>\(t.1)</p></body></html>").utf8)
        var out = Data(("HTTP/1.1 \(status)\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\n"
            + "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nReferrer-Policy: no-referrer\r\n"
            + "X-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n").utf8)
        out.append(body)
        conn.send(content: out, completion: .contentProcessed { _ in conn.cancel() })
    }

    /// Reads one request (up to 8 KB, until the end of the headers) and hands it over as text.
    static func ssoRead(_ conn: NWConnection, _ sofar: Data, done: @escaping (String) -> Void) {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 8192) { data, _, complete, error in
            var all = sofar
            if let d = data { all.append(d) }
            let text = String(decoding: all, as: UTF8.self)
            if text.contains("\r\n\r\n") || all.count >= 8192 || complete || error != nil || data == nil {
                done(text)
            } else {
                ssoRead(conn, all, done: done)
            }
        }
    }

    /// Opens the local return address. ready(port) once it listens; done(code or error) exactly once.
    func ssoListen(port: Int, state: String, lang: String, run: Int, ready: @escaping (Int) -> Void, done: @escaping (Result<String, SsoFehler>) -> Void) {
        let busy = SsoFehler(text: "Die lokale Rückgabe-Adresse ist belegt. Bitte einen Moment warten und noch einmal versuchen.")
        let params = NWParameters.tcp
        params.acceptLocalOnly = true
        params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: port == 0 ? .any : (NWEndpoint.Port(rawValue: UInt16(port)) ?? .any))
        guard let listener = try? NWListener(using: params) else { done(.failure(busy)); return }
        ssoListener = listener
        var finished = false
        var bound = 0
        func finish(_ r: Result<String, SsoFehler>) {
            if finished { return }
            finished = true
            listener.cancel()
            if ssoListener === listener { ssoListener = nil }
            done(r)
        }
        listener.stateUpdateHandler = { st in
            switch st {
            case .ready:
                bound = Int(listener.port?.rawValue ?? 0)
                if bound == 0 { finish(.failure(busy)) } else { ready(bound) }
            case .failed:
                finish(.failure(busy))
            case .cancelled:
                // cancelled from outside (the person cancelled or started again)
                if !finished { finished = true; done(.failure(SsoFehler(text: "Anmeldung abgebrochen."))) }
            default:
                break
            }
        }
        listener.newConnectionHandler = { conn in
            conn.start(queue: .main)
            AppDelegate.ssoRead(conn, Data()) { text in
                let lines = text.components(separatedBy: "\r\n")
                let first = (lines.first ?? "").split(separator: " ").map(String.init)
                let host = lines.dropFirst().first { $0.lowercased().hasPrefix("host:") }.map { String($0.dropFirst(5)).trimmingCharacters(in: .whitespaces).lowercased() } ?? ""
                let target = first.count >= 2 ? first[1] : ""
                let parts = target.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
                let path = parts.first ?? ""
                // nur Anfragen an genau diese lokale Adresse
                if finished || first.count < 3 || first[0] != "GET" || !(host == "127.0.0.1:\(bound)" || host == "localhost:\(bound)") || !(path.isEmpty || path == "/") {
                    AppDelegate.ssoPage(conn, status: "404 Not Found", lang: lang, kind: "fremd")
                    return
                }
                var q: [String: String] = [:]
                let query = (parts.count > 1 ? parts[1] : "").replacingOccurrences(of: "+", with: "%20")
                for item in URLComponents(string: "http://x/?" + query)?.queryItems ?? [] where q[item.name] == nil { q[item.name] = item.value ?? "" }
                if !AppDelegate.ssoSame(q["state"] ?? "", state) {
                    AppDelegate.ssoPage(conn, status: "400 Bad Request", lang: lang, kind: "fremd")
                    return
                }
                let code = q["code"] ?? "", err = q["error"] ?? ""
                if !err.isEmpty || code.isEmpty || code.count > 4096 {
                    AppDelegate.ssoPage(conn, status: "200 OK", lang: lang, kind: "fehler")
                    let why = String((q["error_description"].flatMap { $0.isEmpty ? nil : $0 } ?? err).prefix(200))
                    finish(.failure(SsoFehler(text: "Der Anmeldedienst hat die Anmeldung nicht abgeschlossen" + (why.isEmpty ? "." : " (\(why))."))))
                    return
                }
                AppDelegate.ssoPage(conn, status: "200 OK", lang: lang, kind: "ok")
                finish(.success(code))
            }
        }
        listener.start(queue: .main)
        DispatchQueue.main.asyncAfter(deadline: .now() + ssoWaitSeconds) {
            finish(.failure(SsoFehler(text: "Die Anmeldung wurde nicht innerhalb von fünf Minuten abgeschlossen.")))
        }
    }

    // MARK: Nachrichten der Oberfläche

    func ssoReply(_ art: String, _ data: [String: Any]) {
        var d = data
        d["art"] = art
        web.evaluateJavaScript("window.__appSso&&window.__appSso(\(json(d)));", completionHandler: nil)
    }

    func ssoMessage(_ type: String, _ body: [String: Any]) {
        switch type {
        case "ssoStart":
            ssoStart(body)
        case "ssoCancel":
            ssoCancel()
        case "ssoKeys":
            ssoKeys(body)
        default:
            break
        }
    }

    func ssoCancel() {
        ssoRun += 1
        ssoListener?.cancel()
        ssoListener = nil
    }

    func ssoStart(_ body: [String: Any]) {
        ssoCancel()
        let run = ssoRun
        func fail(_ e: SsoFehler) {
            // a cancelled or replaced sign-in never reaches the page
            if ssoRun == run { ssoRun += 1; ssoReply("anmeldung", ["status": "fehler", "fehler": e.text]) }
        }
        let cfg: [String: String]
        do { cfg = try AppDelegate.ssoSetting((body["einstellung"] as? [String: Any]) ?? [:]) } catch let e as SsoFehler { fail(e); return } catch { return }
        let nonce = (body["nonce"] as? String) ?? ""
        if !ssoMatches(nonce, "^[A-Za-z0-9._-]{16,128}$") {
            fail(SsoFehler(text: "Der persönliche Schlüssel fehlt. Ohne ihn ist keine Bestätigung möglich."))
            return
        }
        let lang = (body["sprache"] as? String) == "en" ? "en" : "de"
        AppDelegate.ssoDiscover(cfg) { r in
            guard ssoRun == run else { return }
            guard case .success(let doc) = r else { if case .failure(let e) = r { fail(e) }; return }
            let verifier = ssoB64Url(Data((0..<48).map { _ in UInt8.random(in: 0...255) }))
            let state = ssoB64Url(Data((0..<24).map { _ in UInt8.random(in: 0...255) }))
            let challenge = ssoB64Url(Data(SHA256.hash(data: Data(verifier.utf8))))
            let issuer = doc["issuer"] ?? ""
            var redirect = ""
            self.ssoListen(port: Int(cfg["port"] ?? "0") ?? 0, state: state, lang: lang, run: run, ready: { port in
                guard ssoRun == run else { return }
                // Microsoft erlaubt für Desktop-Apps http://localhost mit beliebigem Port, Google und RFC 8252 http://127.0.0.1
                let host = (URLComponents(string: issuer)?.host ?? "").contains("microsoftonline") ? "localhost" : "127.0.0.1"
                redirect = "http://\(host):\(port)"
                var p: [(String, String)] = [("response_type", "code"), ("client_id", cfg["clientId"] ?? ""), ("redirect_uri", redirect),
                                             ("scope", ssoScope), ("state", state), ("nonce", nonce), ("code_challenge", challenge),
                                             ("code_challenge_method", "S256"), ("prompt", "select_account")]
                if !(cfg["domain"] ?? "").isEmpty && ssoTrimSlash(issuer) == ssoGoogle { p.append(("hd", cfg["domain"] ?? "")) }
                let auth = doc["authorization_endpoint"] ?? ""
                let address = auth + (URLComponents(string: auth)?.query == nil ? "?" : "&") + p.map { ssoEncode($0.0) + "=" + ssoEncode($0.1) }.joined(separator: "&")
                guard let url = URL(string: address), NSWorkspace.shared.open(url) else {
                    self.ssoListenerStop()
                    fail(SsoFehler(text: "Der Browser ließ sich nicht öffnen."))
                    return
                }
                self.ssoReply("anmeldung", ["status": "offen"])
            }, done: { result in
                guard ssoRun == run else { return }
                guard case .success(let code) = result else { if case .failure(let e) = result { fail(e) }; return }
                var form = ["grant_type": "authorization_code", "code": code, "redirect_uri": redirect,
                            "client_id": cfg["clientId"] ?? "", "code_verifier": verifier]
                if !(cfg["geheimnis"] ?? "").isEmpty { form["client_secret"] = cfg["geheimnis"] ?? "" }
                SsoHTTP.shared.request(doc["token_endpoint"] ?? "", form: form, limit: ssoTokenLimit) { tr in
                    guard ssoRun == run else { return }
                    guard case .success(let answer) = tr else { if case .failure(let e) = tr { fail(e) }; return }
                    // Zugriffs-Token und alles andere in der Antwort wird nicht gebraucht und nicht weitergegeben
                    let token = (answer["id_token"] as? String) ?? ""
                    if token.isEmpty || token.count > ssoIdTokenLimit || !ssoMatches(token, "^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$") {
                        fail(SsoFehler(text: "Der Anmeldedienst hat keine Bestätigung (ID-Token) geliefert."))
                        return
                    }
                    let head = AppDelegate.ssoTokenHead(token)
                    if (head["alg"] as? String) != "RS256" {
                        fail(SsoFehler(text: "Die Bestätigung nutzt ein Signaturverfahren, das Rosetta nicht annimmt (erwartet RS256)."))
                        return
                    }
                    SsoHTTP.shared.request(doc["jwks_uri"] ?? "", form: nil, limit: ssoDocLimit) { kr in
                        guard ssoRun == run else { return }
                        guard case .success(let jwks) = kr else { if case .failure(let e) = kr { fail(e) }; return }
                        let keys = AppDelegate.ssoRsaKeys(jwks)
                        let kid = (head["kid"] as? String) ?? ""
                        let match = kid.isEmpty ? (keys.count == 1 ? keys.first : nil) : keys.first { ($0["kid"] as? String) == kid }
                        guard let jwk = match else {
                            fail(SsoFehler(text: "Der Anmeldedienst nennt keinen Schlüssel, der zur Bestätigung passt."))
                            return
                        }
                        ssoRun += 1
                        self.ssoReply("anmeldung", ["status": "ok", "token": token, "jwk": jwk, "aussteller": issuer,
                                                    "clientId": cfg["clientId"] ?? "", "domain": cfg["domain"] ?? ""])
                    }
                }
            })
        }
    }

    func ssoListenerStop() {
        ssoListener?.cancel()
        ssoListener = nil
    }

    func ssoKeys(_ body: [String: Any]) {
        func fail(_ e: SsoFehler) { ssoReply("schluessel", ["status": "fehler", "fehler": e.text]) }
        let cfg: [String: String]
        do { cfg = try AppDelegate.ssoSetting((body["einstellung"] as? [String: Any]) ?? [:]) } catch let e as SsoFehler { fail(e); return } catch { return }
        AppDelegate.ssoDiscover(cfg) { r in
            guard case .success(let doc) = r else { if case .failure(let e) = r { fail(e) }; return }
            SsoHTTP.shared.request(doc["jwks_uri"] ?? "", form: nil, limit: ssoDocLimit) { kr in
                guard case .success(let jwks) = kr else { if case .failure(let e) = kr { fail(e) }; return }
                let keys = AppDelegate.ssoRsaKeys(jwks)
                if keys.isEmpty { fail(SsoFehler(text: "Der Anmeldedienst nennt keine nutzbaren Schlüssel.")); return }
                self.ssoReply("schluessel", ["status": "ok", "aussteller": doc["issuer"] ?? "", "schluessel": keys])
            }
        }
    }
}
