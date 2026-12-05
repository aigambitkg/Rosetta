// Rosetta für Windows: Firmenkonto (SSO), Identitätsnachweis über OpenID Connect (gleiche Regeln wie linux/rosetta_sso.py
// und app/Sso.swift). Nur nach Klick der Person: Adressen des Anmeldedienstes holen, den normalen Browser öffnen
// (Authorization Code mit PKCE, RFC 8252), den Einmal-Code auf 127.0.0.1 bzw. localhost annehmen, gegen die signierte
// Bestätigung (ID-Token) tauschen und den passenden öffentlichen Schlüssel des Anmeldedienstes holen. Geprüft wird die
// Bestätigung in der Oberfläche (web/quellen/sso.js). Angefragt wird nur "openid profile email"; Zugriffs-Token werden
// verworfen, nichts wird gespeichert. Verbunden wird ausschließlich mit dem hinterlegten Anmeldedienst, ohne
// Weiterleitungen und ohne Cookies.
// Richtlinien der IT (Registry HKLM bzw. HKCU\Software\Policies\Rosetta oder Umgebungsvariable): Sso = aus schaltet ab,
// SsoAussteller + SsoClientId (+ SsoDomain, SsoClientGeheimnis, SsoPort) legen den Anmeldedienst für alle fest.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Rosetta
{
    partial class MainForm
    {
        const string SsoScope = "openid profile email";
        const string SsoGoogle = "https://accounts.google.com";
        const int SsoDocLimit = 256 * 1024, SsoTokenLimit = 64 * 1024, SsoIdTokenLimit = 16 * 1024, SsoWaitSeconds = 300;
        static readonly HttpClient SsoHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = TimeSpan.FromSeconds(20) };
        static readonly Regex SsoJwtRe = new Regex(@"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$");
        static readonly Regex SsoDomainRe = new Regex(@"^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$");
        static readonly Regex SsoClientRe = new Regex(@"^[\x21-\x7e]{1,200}$");
        static readonly Regex SsoNonceRe = new Regex(@"^[A-Za-z0-9._-]{16,128}$");
        static readonly Regex SsoModRe = new Regex(@"^[A-Za-z0-9_-]{300,1400}$");
        static readonly Regex SsoExpRe = new Regex(@"^[A-Za-z0-9_-]{1,16}$");
        static readonly Dictionary<string, string> SsoEnv = new Dictionary<string, string> {
            { "Sso", "ROSETTA_SSO" }, { "SsoAussteller", "ROSETTA_SSO_AUSSTELLER" }, { "SsoClientId", "ROSETTA_SSO_CLIENT_ID" },
            { "SsoDomain", "ROSETTA_SSO_DOMAIN" }, { "SsoClientGeheimnis", "ROSETTA_SSO_CLIENT_GEHEIMNIS" }, { "SsoPort", "ROSETTA_SSO_PORT" } };
        CancellationTokenSource ssoRun;

        class SsoFehler : Exception { public SsoFehler(string m) : base(m) { } }

        // ---------- Richtlinien ----------
        static bool SsoOff(string value)
        {
            var v = (value ?? "").Trim().ToLowerInvariant();
            return v == "aus" || v == "off" || v == "0" || v == "nein" || v == "no" || v == "false";
        }
        // Gruppenrichtlinie für den Rechner vor der für die Person vor der Umgebungsvariablen
        static string SsoPolicy(string name)
        {
            foreach (var hive in new[] { @"HKEY_LOCAL_MACHINE\Software\Policies\Rosetta", @"HKEY_CURRENT_USER\Software\Policies\Rosetta" })
            {
                try
                {
                    var v = (Convert.ToString(Microsoft.Win32.Registry.GetValue(hive, name, ""), System.Globalization.CultureInfo.InvariantCulture) ?? "").Trim();
                    if (v != "") return v;
                }
                catch { }
            }
            string env;
            return SsoEnv.TryGetValue(name, out env) ? (Environment.GetEnvironmentVariable(env) ?? "").Trim() : "";
        }
        Dictionary<string, object> SsoState()
        {
            object fixedCfg = null;
            if (SsoPolicy("SsoAussteller") != "" && SsoPolicy("SsoClientId") != "")
                fixedCfg = D("aussteller", SsoPolicy("SsoAussteller"), "clientId", SsoPolicy("SsoClientId"), "domain", SsoPolicy("SsoDomain"));
            return D("gesperrt", SsoOff(SsoPolicy("Sso")) ? "verwaltung" : "", "richtlinie", fixedCfg);
        }

        // ---------- Einstellung prüfen ----------
        static bool SsoHttps(string url)
        {
            Uri u;
            if (string.IsNullOrEmpty(url) || url.Length > 600 || !Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
            return u.Scheme == "https" && string.IsNullOrEmpty(u.UserInfo) && string.IsNullOrEmpty(u.Fragment) && !string.IsNullOrEmpty(u.Host);
        }
        // Richtlinie der IT vor dem, was die Oberfläche nennt (Team-Standard oder eigene Angabe)
        static Dictionary<string, string> SsoSetting(Dictionary<string, object> wish)
        {
            if (SsoOff(SsoPolicy("Sso"))) throw new SsoFehler("Die Anmeldung mit dem Firmenkonto ist von der Verwaltung abgeschaltet.");
            string aus, cid, dom, geh, portText;
            if (SsoPolicy("SsoAussteller") != "" && SsoPolicy("SsoClientId") != "")
            {
                aus = SsoPolicy("SsoAussteller"); cid = SsoPolicy("SsoClientId"); dom = SsoPolicy("SsoDomain"); geh = SsoPolicy("SsoClientGeheimnis"); portText = SsoPolicy("SsoPort");
            }
            else
            {
                aus = Json.Str(wish, "aussteller").Trim(); cid = Json.Str(wish, "clientId").Trim(); dom = Json.Str(wish, "domain").Trim();
                geh = Json.Str(wish, "geheimnis").Trim(); portText = Json.Str(wish, "port").Trim();
            }
            dom = dom.ToLowerInvariant().TrimStart('@');
            int port = 0;
            if (portText != "" && portText != "0" && !int.TryParse(portText, out port)) port = -1;
            if (aus == "" || cid == "") throw new SsoFehler("Für die Anmeldung mit dem Firmenkonto fehlen die Adresse des Anmeldedienstes und die Client-ID.");
            if (!SsoHttps(aus) || !string.IsNullOrEmpty(new Uri(aus).Query)) throw new SsoFehler("Die Adresse des Anmeldedienstes muss mit https:// beginnen und darf keine Zusätze enthalten.");
            if (!SsoClientRe.IsMatch(cid)) throw new SsoFehler("Die Client-ID ist ungültig.");
            if (dom != "" && !SsoDomainRe.IsMatch(dom)) throw new SsoFehler("Die Firmen-Domain ist ungültig (Beispiel: firma.de).");
            if (geh != "" && !SsoClientRe.IsMatch(geh)) throw new SsoFehler("Das Client-Geheimnis ist ungültig.");
            if (port != 0 && (port < 1024 || port > 65535)) throw new SsoFehler("Der Port für die Rückgabe muss zwischen 1024 und 65535 liegen.");
            if (aus.TrimEnd('/') == SsoGoogle && dom == "") throw new SsoFehler("Für Google Workspace ist die Firmen-Domain Pflicht, sonst könnte jedes Google-Konto bestätigen.");
            return new Dictionary<string, string> { { "aussteller", aus }, { "clientId", cid }, { "domain", dom }, { "geheimnis", geh }, { "port", port.ToString() } };
        }

        // ---------- Netz: nur zum Anmeldedienst, keine Weiterleitungen, keine Cookies ----------
        static async Task<Dictionary<string, object>> SsoRequest(string url, Dictionary<string, string> form, int limit)
        {
            if (!SsoHttps(url)) throw new SsoFehler("Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.");
            var uri = new Uri(url);
            byte[] raw; int code;
            try
            {
                var req = new HttpRequestMessage(form == null ? HttpMethod.Get : HttpMethod.Post, uri);
                req.Headers.TryAddWithoutValidation("User-Agent", "Rosetta");
                req.Headers.TryAddWithoutValidation("Accept", "application/json");
                if (form != null) req.Content = new FormUrlEncodedContent(form);
                using (var res = await SsoHttp.SendAsync(req, HttpCompletionOption.ResponseHeadersRead))
                using (var s = await res.Content.ReadAsStreamAsync())
                using (var ms = new MemoryStream())
                {
                    code = (int)res.StatusCode;
                    var buf = new byte[16384]; int n;
                    while ((n = await s.ReadAsync(buf, 0, buf.Length)) > 0) { ms.Write(buf, 0, n); if (ms.Length > limit) break; }
                    raw = ms.ToArray();
                }
            }
            catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException || e is IOException)
            {
                throw new SsoFehler("Keine Verbindung zum Anmeldedienst (" + uri.Host + ").");
            }
            if (code >= 300 && code < 400) throw new SsoFehler("Der Anmeldedienst leitet an eine andere Adresse weiter. Abgebrochen.");
            if (raw.Length > limit) throw new SsoFehler("Die Antwort des Anmeldedienstes ist zu groß.");
            Dictionary<string, object> doc = null;
            try { doc = Json.Obj(Json.Dec(new UTF8Encoding(false, true).GetString(raw))); } catch (Exception) { }
            if (code != 200)
            {
                var detail = Json.Str(doc, "error_description"); if (detail == "") detail = Json.Str(doc, "error");
                if (detail.Length > 200) detail = detail.Substring(0, 200);
                throw new SsoFehler("Der Anmeldedienst (" + uri.Host + ") antwortet mit Fehler " + code + "." + (detail != "" ? " " + detail : ""));
            }
            if (doc == null) throw new SsoFehler("Die Antwort des Anmeldedienstes ist nicht lesbar.");
            return doc;
        }
        static async Task<Dictionary<string, string>> SsoDiscover(Dictionary<string, string> cfg)
        {
            var b = cfg["aussteller"].TrimEnd('/');
            var doc = await SsoRequest(b + "/.well-known/openid-configuration", null, SsoDocLimit);
            var iss = Json.Str(doc, "issuer");
            if (iss.TrimEnd('/') != b)
            {
                if (iss.Contains("{tenantid}")) throw new SsoFehler("Bitte die Adresse mit der Verzeichnis-ID der Firma angeben, nicht „common“ oder „organizations“ (Beispiel: https://login.microsoftonline.com/<Verzeichnis-ID>/v2.0).");
                throw new SsoFehler("Der Anmeldedienst nennt einen anderen Aussteller als hinterlegt. Abgebrochen.");
            }
            var res = new Dictionary<string, string> { { "issuer", iss } };
            foreach (var key in new[] { "authorization_endpoint", "token_endpoint", "jwks_uri" })
            {
                var v = Json.Str(doc, key);
                if (!SsoHttps(v)) throw new SsoFehler("Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.");
                res[key] = v;
            }
            return res;
        }
        static List<Dictionary<string, object>> SsoRsaKeys(Dictionary<string, object> doc)
        {
            var list = new List<Dictionary<string, object>>();
            object keys;
            if (doc == null || !doc.TryGetValue("keys", out keys) || !(keys is object[])) return list;
            foreach (var item in (object[])keys)
            {
                var k = Json.Obj(item);
                var use = Json.Str(k, "use");
                if (k == null || Json.Str(k, "kty") != "RSA" || (use != "" && use != "sig")) continue;
                var n = Json.Str(k, "n"); var e = Json.Str(k, "e"); var kid = Json.Str(k, "kid");
                if (!SsoModRe.IsMatch(n) || !SsoExpRe.IsMatch(e)) continue;
                list.Add(D("kty", "RSA", "n", n, "e", e, "kid", kid.Length > 200 ? kid.Substring(0, 200) : kid, "alg", "RS256"));
                if (list.Count >= 50) break;
            }
            return list;
        }
        static string SsoB64Url(byte[] raw)
        {
            return Convert.ToBase64String(raw).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        }
        static Dictionary<string, object> SsoTokenHead(string token)
        {
            try
            {
                var part = token.Split('.')[0].Replace('-', '+').Replace('_', '/');
                part += new string('=', (4 - part.Length % 4) % 4);
                return Json.Obj(Json.Dec(Encoding.UTF8.GetString(Convert.FromBase64String(part)))) ?? new Dictionary<string, object>();
            }
            catch (Exception) { return new Dictionary<string, object>(); }
        }
        static bool SsoSame(string a, string b)
        {
            var x = Encoding.UTF8.GetBytes(a ?? ""); var y = Encoding.UTF8.GetBytes(b ?? "");
            if (x.Length != y.Length) return false;
            int diff = 0;
            for (int i = 0; i < x.Length; i++) diff |= x[i] ^ y[i];
            return diff == 0;
        }

        // ---------- lokale Rückgabe-Adresse ----------
        static readonly Dictionary<string, string[]> SsoPages = new Dictionary<string, string[]> {
            { "de.ok", new[] { "Anmeldung abgeschlossen", "Du kannst dieses Fenster schließen und zu Rosetta zurückkehren. Rosetta prüft die Bestätigung jetzt auf deinem Rechner." } },
            { "de.fehler", new[] { "Anmeldung nicht abgeschlossen", "Der Anmeldedienst hat die Anmeldung abgelehnt oder sie wurde abgebrochen. Du kannst dieses Fenster schließen und es in Rosetta noch einmal versuchen." } },
            { "de.fremd", new[] { "Diese Seite gehört zu Rosetta", "Die Anfrage passt zu keiner laufenden Anmeldung." } },
            { "en.ok", new[] { "Sign-in complete", "You can close this window and return to Rosetta. Rosetta now checks the confirmation on your computer." } },
            { "en.fehler", new[] { "Sign-in not completed", "The sign-in service declined the sign-in or it was cancelled. You can close this window and try again in Rosetta." } },
            { "en.fremd", new[] { "This page belongs to Rosetta", "The request does not match a running sign-in." } } };
        static void SsoPage(NetworkStream stream, string status, string lang, string kind)
        {
            var t = SsoPages[lang + "." + kind];
            var body = Encoding.UTF8.GetBytes("<!doctype html><html lang=\"" + lang + "\"><meta charset=\"utf-8\"><title>Rosetta</title>"
                + "<body style=\"font-family:system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.5rem;color:#1b1b1f\">"
                + "<h1 style=\"font-size:1.4rem\">" + t[0] + "</h1><p>" + t[1] + "</p></body></html>");
            var head = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " + body.Length
                + "\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nReferrer-Policy: no-referrer\r\n"
                + "X-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
            stream.Write(head, 0, head.Length); stream.Write(body, 0, body.Length); stream.Flush();
        }
        static Dictionary<string, string> SsoQuery(string query)
        {
            var q = new Dictionary<string, string>();
            foreach (var pair in query.Split(new[] { '&' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var i = pair.IndexOf('=');
                var k = Uri.UnescapeDataString((i < 0 ? pair : pair.Substring(0, i)).Replace('+', ' '));
                if (!q.ContainsKey(k)) q[k] = i < 0 ? "" : Uri.UnescapeDataString(pair.Substring(i + 1).Replace('+', ' '));
            }
            return q;
        }
        // waits for the browser to come back; returns the one-time code. Runs on a worker thread.
        static string SsoWait(TcpListener listener, int port, string state, string lang, CancellationToken cancel)
        {
            var end = DateTime.UtcNow.AddSeconds(SsoWaitSeconds);
            while (DateTime.UtcNow < end)
            {
                if (cancel.IsCancellationRequested) throw new SsoFehler("Anmeldung abgebrochen.");
                if (!listener.Pending()) { Thread.Sleep(100); continue; }
                try
                {
                    using (var client = listener.AcceptTcpClient())
                    {
                        client.ReceiveTimeout = 5000; client.SendTimeout = 5000;
                        var stream = client.GetStream();
                        var buf = new byte[8192]; int len = 0;
                        while (len < buf.Length)
                        {
                            var n = stream.Read(buf, len, buf.Length - len);
                            if (n <= 0) break;
                            len += n;
                            if (Encoding.ASCII.GetString(buf, 0, len).Contains("\r\n\r\n")) break;
                        }
                        var lines = Encoding.ASCII.GetString(buf, 0, len).Split(new[] { "\r\n" }, StringSplitOptions.None);
                        var first = lines[0].Split(' ');
                        var host = lines.Skip(1).Where(l => l.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)).Select(l => l.Substring(5).Trim().ToLowerInvariant()).FirstOrDefault() ?? "";
                        var target = first.Length >= 2 ? first[1] : "";
                        var cut = target.IndexOf('?');
                        var path = cut < 0 ? target : target.Substring(0, cut);
                        // nur Anfragen an genau diese lokale Adresse
                        if (first.Length < 3 || first[0] != "GET" || (host != "127.0.0.1:" + port && host != "localhost:" + port) || (path != "" && path != "/"))
                        { SsoPage(stream, "404 Not Found", lang, "fremd"); continue; }
                        var q = SsoQuery(cut < 0 ? "" : target.Substring(cut + 1));
                        string got, code, err, desc;
                        q.TryGetValue("state", out got); q.TryGetValue("code", out code); q.TryGetValue("error", out err); q.TryGetValue("error_description", out desc);
                        if (!SsoSame(got, state)) { SsoPage(stream, "400 Bad Request", lang, "fremd"); continue; }
                        if (!string.IsNullOrEmpty(err) || string.IsNullOrEmpty(code) || code.Length > 4096)
                        {
                            SsoPage(stream, "200 OK", lang, "fehler");
                            var why = !string.IsNullOrEmpty(desc) ? desc : err ?? "";
                            if (why.Length > 200) why = why.Substring(0, 200);
                            throw new SsoFehler("Der Anmeldedienst hat die Anmeldung nicht abgeschlossen" + (why != "" ? " (" + why + ")." : "."));
                        }
                        SsoPage(stream, "200 OK", lang, "ok");
                        return code;
                    }
                }
                catch (IOException) { }
                catch (SocketException) { }
            }
            throw new SsoFehler("Die Anmeldung wurde nicht innerhalb von fünf Minuten abgeschlossen.");
        }

        // ---------- Nachrichten der Oberfläche ----------
        void SsoReply(string art, Dictionary<string, object> data)
        {
            data["art"] = art;
            Js("window.__appSso&&window.__appSso(" + Json.Enc(data) + ");");
        }
        void SsoMessage(string kind, Dictionary<string, object> body)
        {
            switch (kind)
            {
                case "ssoStart": _ = SsoStart(body); break;
                case "ssoCancel": if (ssoRun != null) { ssoRun.Cancel(); ssoRun = null; } break;
                case "ssoKeys": _ = SsoKeys(body); break;
            }
        }
        async Task SsoStart(Dictionary<string, object> body)
        {
            if (ssoRun != null) ssoRun.Cancel();
            var run = new CancellationTokenSource(); ssoRun = run;
            TcpListener listener = null;
            try
            {
                var cfg = SsoSetting(Json.Sub(body, "einstellung"));
                var nonce = Json.Str(body, "nonce");
                if (!SsoNonceRe.IsMatch(nonce)) throw new SsoFehler("Der persönliche Schlüssel fehlt. Ohne ihn ist keine Bestätigung möglich.");
                var lang = Json.Str(body, "sprache") == "en" ? "en" : "de";
                var doc = await SsoDiscover(cfg);
                if (ssoRun != run) return;
                var rnd = new byte[72];
                using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(rnd);
                var verifier = SsoB64Url(rnd.Take(48).ToArray()); var state = SsoB64Url(rnd.Skip(48).ToArray());
                string challenge;
                using (var sha = SHA256.Create()) challenge = SsoB64Url(sha.ComputeHash(Encoding.ASCII.GetBytes(verifier)));
                try { listener = new TcpListener(IPAddress.Loopback, int.Parse(cfg["port"])); listener.Start(); }
                catch (SocketException) { throw new SsoFehler("Die lokale Rückgabe-Adresse ist belegt. Bitte einen Moment warten und noch einmal versuchen."); }
                var port = ((IPEndPoint)listener.LocalEndpoint).Port;
                // Microsoft erlaubt für Desktop-Apps http://localhost mit beliebigem Port, Google und RFC 8252 http://127.0.0.1
                var redirect = "http://" + (new Uri(doc["issuer"]).Host.Contains("microsoftonline") ? "localhost" : "127.0.0.1") + ":" + port;
                var p = new List<KeyValuePair<string, string>> {
                    new KeyValuePair<string, string>("response_type", "code"), new KeyValuePair<string, string>("client_id", cfg["clientId"]),
                    new KeyValuePair<string, string>("redirect_uri", redirect), new KeyValuePair<string, string>("scope", SsoScope),
                    new KeyValuePair<string, string>("state", state), new KeyValuePair<string, string>("nonce", nonce),
                    new KeyValuePair<string, string>("code_challenge", challenge), new KeyValuePair<string, string>("code_challenge_method", "S256"),
                    new KeyValuePair<string, string>("prompt", "select_account") };
                if (cfg["domain"] != "" && doc["issuer"].TrimEnd('/') == SsoGoogle) p.Add(new KeyValuePair<string, string>("hd", cfg["domain"]));
                var auth = doc["authorization_endpoint"];
                var url = auth + (string.IsNullOrEmpty(new Uri(auth).Query) ? "?" : "&") + string.Join("&", p.Select(kv => Uri.EscapeDataString(kv.Key) + "=" + Uri.EscapeDataString(kv.Value)));
                try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
                catch (Exception) { throw new SsoFehler("Der Browser ließ sich nicht öffnen."); }
                SsoReply("anmeldung", D("status", "offen"));
                var active = listener;
                var code = await Task.Run(() => SsoWait(active, port, state, lang, run.Token));
                listener.Stop(); listener = null;
                if (ssoRun != run) return;
                var form = new Dictionary<string, string> { { "grant_type", "authorization_code" }, { "code", code }, { "redirect_uri", redirect },
                    { "client_id", cfg["clientId"] }, { "code_verifier", verifier } };
                if (cfg["geheimnis"] != "") form["client_secret"] = cfg["geheimnis"];
                // Zugriffs-Token und alles andere in der Antwort wird nicht gebraucht und nicht weitergegeben
                var token = Json.Str(await SsoRequest(doc["token_endpoint"], form, SsoTokenLimit), "id_token");
                if (token == "" || token.Length > SsoIdTokenLimit || !SsoJwtRe.IsMatch(token)) throw new SsoFehler("Der Anmeldedienst hat keine Bestätigung (ID-Token) geliefert.");
                var head = SsoTokenHead(token);
                if (Json.Str(head, "alg") != "RS256") throw new SsoFehler("Die Bestätigung nutzt ein Signaturverfahren, das Rosetta nicht annimmt (erwartet RS256).");
                var keys = SsoRsaKeys(await SsoRequest(doc["jwks_uri"], null, SsoDocLimit));
                var kid = Json.Str(head, "kid");
                var match = kid != "" ? keys.FirstOrDefault(k => Json.Str(k, "kid") == kid) : (keys.Count == 1 ? keys[0] : null);
                if (match == null) throw new SsoFehler("Der Anmeldedienst nennt keinen Schlüssel, der zur Bestätigung passt.");
                if (ssoRun != run) return;
                ssoRun = null;
                SsoReply("anmeldung", D("status", "ok", "token", token, "jwk", match, "aussteller", doc["issuer"], "clientId", cfg["clientId"], "domain", cfg["domain"]));
            }
            catch (SsoFehler e)
            {
                // a cancelled or replaced sign-in never reaches the page
                if (ssoRun == run) { ssoRun = null; SsoReply("anmeldung", D("status", "fehler", "fehler", e.Message)); }
            }
            catch (Exception)
            {
                if (ssoRun == run) { ssoRun = null; SsoReply("anmeldung", D("status", "fehler", "fehler", "Die Anmeldung ist fehlgeschlagen.")); }
            }
            finally
            {
                if (listener != null) try { listener.Stop(); } catch { }
            }
        }
        async Task SsoKeys(Dictionary<string, object> body)
        {
            try
            {
                var cfg = SsoSetting(Json.Sub(body, "einstellung"));
                var doc = await SsoDiscover(cfg);
                var keys = SsoRsaKeys(await SsoRequest(doc["jwks_uri"], null, SsoDocLimit));
                if (keys.Count == 0) throw new SsoFehler("Der Anmeldedienst nennt keine nutzbaren Schlüssel.");
                SsoReply("schluessel", D("status", "ok", "aussteller", doc["issuer"], "schluessel", keys));
            }
            catch (SsoFehler e) { SsoReply("schluessel", D("status", "fehler", "fehler", e.Message)); }
            catch (Exception) { SsoReply("schluessel", D("status", "fehler", "fehler", "Die Abfrage ist fehlgeschlagen.")); }
        }
    }
}
