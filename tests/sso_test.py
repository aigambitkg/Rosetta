"""Anmeldung mit dem Firmenkonto (SSO): Richtlinien, Einstellung, kompletter Ablauf gegen einen Test-Anmeldedienst
auf diesem Rechner (127.0.0.1), Ablehnung von Weiterleitungen, fremdem Aussteller, falschem Zustand, Abbruch.
Prüft linux/rosetta_sso.py (gleiche Regeln wie app/Sso.swift und windows/app/Sso.cs). Kein Netz nach außen.
Aufruf: python3 -I tests/sso_test.py"""
import base64, hashlib, http.server, json, os, secrets, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(REPO, "linux"))
import rosetta_sso as rs  # noqa: E402

n = 0


def check(cond, msg):
    global n
    if not cond:
        raise SystemExit("FEHLER: " + msg)
    n += 1


def refused(fn, part):
    try:
        fn()
    except rs.SsoFehler as e:
        check(part in str(e), f"erwartet „{part}“, bekommen „{e}“")
        return
    raise SystemExit("FEHLER: nicht abgelehnt, erwartet: " + part)


def b64u(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def unb64u(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# ---------- RSA nur für den Test-Anmeldedienst (Schlüssel erzeugen, RS256 signieren und prüfen) ----------
def prime(bits):
    while True:
        c = secrets.randbits(bits) | (1 << (bits - 1)) | (1 << (bits - 2)) | 1
        if all(c % p for p in (3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)) and all(pow(a, c - 1, c) == 1 for a in (2, 3, 5, 7)):
            d, r = c - 1, 0
            while d % 2 == 0:
                d //= 2
                r += 1
            ok = True
            for a in (2, 325, 9375, 28178, 450775, 9780504, 1795265022):
                x = pow(a % c, d, c)
                if x in (0, 1, c - 1):
                    continue
                for _ in range(r - 1):
                    x = x * x % c
                    if x == c - 1:
                        break
                else:
                    ok = False
                    break
            if ok:
                return c


PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")


def rsa_key():
    p, q = prime(1024), prime(1024)
    nn, e = p * q, 65537
    return nn, e, pow(e, -1, (p - 1) * (q - 1))


def em(msg, size):
    h = hashlib.sha256(msg).digest()
    return int.from_bytes(b"\x00\x01" + b"\xff" * (size - len(PREFIX) - len(h) - 3) + b"\x00" + PREFIX + h, "big")


def jwt(payload, key, kid="k1", alg="RS256"):
    nn, _, d = key
    head = b64u(json.dumps({"alg": alg, "typ": "JWT", "kid": kid}).encode())
    body = b64u(json.dumps(payload).encode())
    size = (nn.bit_length() + 7) // 8
    return f"{head}.{body}." + b64u(pow(em(f"{head}.{body}".encode(), size), d, nn).to_bytes(size, "big"))


def rs256_ok(token, jwk):
    head, body, sig = token.split(".")
    nn, e = int.from_bytes(unb64u(jwk["n"]), "big"), int.from_bytes(unb64u(jwk["e"]), "big")
    return pow(int.from_bytes(unb64u(sig), "big"), e, nn) == em(f"{head}.{body}".encode(), (nn.bit_length() + 7) // 8)


KEY = rsa_key()
JWK = {"kty": "RSA", "use": "sig", "kid": "k1", "alg": "RS256", "n": b64u(KEY[0].to_bytes(256, "big")), "e": b64u(KEY[1].to_bytes(3, "big"))}


# ---------- Test-Anmeldedienst ----------
class Idp:
    """Kleiner OpenID-Connect-Dienst auf 127.0.0.1. mode steuert Fehlerfälle."""

    def __init__(self, mode=""):
        self.mode, self.codes, self.seen = mode, {}, []
        idp = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def out(self, code, obj, headers=None):
                raw = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
                self.send_response(code)
                for k, v in (headers or {}).items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def do_GET(self):
                u = urllib.parse.urlsplit(self.path)
                q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
                idp.seen.append(("GET", u.path, q, dict(self.headers)))
                base = idp.base
                if u.path == "/.well-known/openid-configuration":
                    if idp.mode == "weiter":
                        return self.out(302, b"", {"Location": base + "/woanders"})
                    iss = base + "/anderer" if idp.mode == "fremd" else base
                    return self.out(200, {"issuer": iss, "authorization_endpoint": base + "/auth", "token_endpoint": base + "/token",
                                          "jwks_uri": "http://example.com/keys" if idp.mode == "jwks-fremd" else base + "/keys"})
                if u.path == "/auth":
                    if idp.mode == "abgelehnt":
                        return self.out(302, b"", {"Location": q["redirect_uri"] + "?" + urllib.parse.urlencode({"error": "access_denied", "error_description": "Zugriff verweigert", "state": q["state"]})})
                    code = b64u(secrets.token_bytes(12))
                    idp.codes[code] = q
                    state = "falsch" if idp.mode == "state" else q["state"]
                    return self.out(302, b"", {"Location": q["redirect_uri"] + "?" + urllib.parse.urlencode({"code": code, "state": state})})
                if u.path == "/keys":
                    return self.out(200, {"keys": [] if idp.mode == "ohne-schluessel" else [JWK, {"kty": "EC", "kid": "ec"}]})
                self.out(404, {})

            def do_POST(self):
                form = {k: v[0] for k, v in urllib.parse.parse_qs(self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()).items()}
                idp.seen.append(("POST", self.path, form, dict(self.headers)))
                q = idp.codes.pop(form.get("code"), None)
                if self.path != "/token" or not q:
                    return self.out(400, {"error": "invalid_grant", "error_description": "Code unbekannt"})
                if b64u(hashlib.sha256(form.get("code_verifier", "").encode()).digest()) != q["code_challenge"] or form.get("redirect_uri") != q["redirect_uri"] or form.get("client_id") != q["client_id"]:
                    return self.out(400, {"error": "invalid_grant", "error_description": "PKCE passt nicht"})
                if idp.mode == "ohne-token":
                    return self.out(200, {"access_token": "geheim"})
                claims = {"iss": idp.base, "aud": q["client_id"], "sub": "u-123", "nonce": q["nonce"], "iat": int(time.time()) - 5, "exp": int(time.time()) + 3600,
                          "name": "Anna Test", "email": "anna@firma.de", "email_verified": True}
                alg = "HS256" if idp.mode == "alg" else "RS256"
                self.out(200, {"access_token": "geheim", "refresh_token": "auch-geheim", "id_token": jwt(claims, KEY, alg=alg)})

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def browser(url):
    """Spielt den Browser: ruft die Anmeldeseite auf und folgt der Weiterleitung zurück zu Rosetta."""
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            return r.status, r.read().decode("utf-8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), dict(e.headers)


NONCE = "rosetta-sso-1." + "ab" * 32


def login(mode="", cfg_extra=None, nonce=NONCE, sprache="de", act=None):
    idp = Idp(mode)
    try:
        cfg = rs.einstellung({}, dict({"aussteller": idp.base, "clientId": "rosetta-client"}, **(cfg_extra or {})), erlaube_http=True)
        a = rs.Anmeldung(cfg, nonce, sprache, erlaube_http=True)
        url = a.vorbereiten()
        box = {}
        t = threading.Thread(target=lambda: box.update(seite=(act or browser)(url)), daemon=True)
        t.start()
        try:
            res = a.warten(timeout=8)
        finally:
            t.join(10)
        return res, idp, url, box.get("seite"), a
    finally:
        idp.close()


# 1. Richtlinien: Datei vor Umgebung, Groß-/Kleinschreibung egal, unlesbare Datei = keine Richtlinie
tmp = tempfile.mkdtemp()
pol = os.path.join(tmp, "richtlinien.json")
check(rs.richtlinien(pol, {}) == {}, "ohne Datei und Umgebung keine Richtlinie")
check(rs.richtlinien(pol, {"ROSETTA_UPDATES": "aus", "ROSETTA_SSO_CLIENT_ID": "abc"}) == {"Updates": "aus", "SsoClientId": "abc"}, "Umgebungsvariablen")
open(pol, "w", encoding="utf-8").write(json.dumps({"updates": "an", "SSO": False, "ssoAussteller": "https://login.firma.de", "Unbekannt": 1}))
p = rs.richtlinien(pol, {"ROSETTA_UPDATES": "aus"})
check(p == {"Updates": "an", "Sso": "aus", "SsoAussteller": "https://login.firma.de"}, f"Datei gilt vor Umgebung: {p}")
open(pol, "w", encoding="utf-8").write("{kaputt")
check(rs.richtlinien(pol, {}) == {}, "kaputte Datei = keine Richtlinie")
check(rs.ist_aus("AUS") and rs.ist_aus(" off ") and not rs.ist_aus("an") and not rs.ist_aus(""), "aus-Wörter")

# 2. Einstellung: Richtlinie vor eigener Angabe, abgeschaltet, ungültige Werte, Google nur mit Domain
ENTRA = "https://login.microsoftonline.com/11111111-2222-3333-4444-555555555555/v2.0"
c = rs.einstellung({"SsoAussteller": ENTRA, "SsoClientId": "cid", "SsoDomain": "@Firma.de"}, {"aussteller": "https://boese.example", "clientId": "x"})
check(c["aussteller"] == ENTRA and c["clientId"] == "cid" and c["domain"] == "firma.de" and c["quelle"] == "verwaltung", "Richtlinie gilt vor eigener Angabe")
c = rs.einstellung({}, {"aussteller": ENTRA, "clientId": "cid"})
check(c["quelle"] == "eigene" and c["port"] == 0 and c["geheimnis"] == "", "eigene Angabe")
refused(lambda: rs.einstellung({"Sso": "aus", "SsoAussteller": ENTRA, "SsoClientId": "cid"}), "abgeschaltet")
refused(lambda: rs.einstellung({"Sso": "Aus"}, {"aussteller": ENTRA, "clientId": "cid"}), "abgeschaltet")
refused(lambda: rs.einstellung({}, {}), "fehlen")
refused(lambda: rs.einstellung({}, {"aussteller": "http://login.firma.de", "clientId": "cid"}), "https://")
refused(lambda: rs.einstellung({}, {"aussteller": "https://nutzer:pw@login.firma.de", "clientId": "cid"}), "https://")
refused(lambda: rs.einstellung({}, {"aussteller": "https://login.firma.de/?x=1", "clientId": "cid"}), "https://")
refused(lambda: rs.einstellung({}, {"aussteller": "http://127.0.0.1:9", "clientId": "cid"}), "https://")
refused(lambda: rs.einstellung({}, {"aussteller": ENTRA, "clientId": "mit leer"}), "Client-ID")
refused(lambda: rs.einstellung({}, {"aussteller": ENTRA, "clientId": "cid", "domain": "keine domain"}), "Domain")
refused(lambda: rs.einstellung({}, {"aussteller": ENTRA, "clientId": "cid", "port": "80"}), "Port")
refused(lambda: rs.einstellung({}, {"aussteller": "https://accounts.google.com", "clientId": "cid"}), "Google")
check(rs.einstellung({}, {"aussteller": "https://accounts.google.com/", "clientId": "cid", "domain": "firma.de"})["domain"] == "firma.de", "Google mit Domain")

# 3. Kompletter Ablauf: Browser, Rückgabe, Tausch mit PKCE, Schlüssel; nichts außer der Bestätigung kommt zurück
res, idp, url, seite, a = login()
q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).items()}
check(q["response_type"] == "code" and q["scope"] == "openid profile email" and q["code_challenge_method"] == "S256", "Anfrage: Code mit PKCE, nur openid profile email")
check(q["nonce"] == NONCE and q["client_id"] == "rosetta-client" and "hd" not in q, "Anfrage nennt Schlüssel-Prüfsumme und Client-ID")
check(q["redirect_uri"].startswith("http://127.0.0.1:") and q["redirect_uri"].count("/") == 2, f"Rückgabe-Adresse lokal: {q['redirect_uri']}")
check(len(q["state"]) >= 32 and len(q["code_challenge"]) == 43, "Zufallswerte lang genug")
check(sorted(res) == ["aussteller", "clientId", "domain", "jwk", "token"], f"Ergebnis enthält nur Bestätigung und Schlüssel: {sorted(res)}")
check("geheim" not in json.dumps(res), "Zugriffs- und Auffrisch-Token werden nicht weitergegeben")
check(res["jwk"] == {"kty": "RSA", "n": JWK["n"], "e": JWK["e"], "kid": "k1", "alg": "RS256"}, "passender Schlüssel des Anmeldedienstes")
check(rs256_ok(res["token"], res["jwk"]), "Bestätigung ist mit diesem Schlüssel signiert")
claims = json.loads(unb64u(res["token"].split(".")[1]))
check(claims["nonce"] == NONCE and claims["aud"] == "rosetta-client" and res["aussteller"] == idp.base, "Bestätigung gehört zu dieser Anfrage")
check(seite[0] == 200 and "Anmeldung abgeschlossen" in seite[1] and "no-store" in seite[2].get("Cache-Control", ""), "Seite im Browser: abgeschlossen")
post = [s for s in idp.seen if s[0] == "POST"][0]
check("client_secret" not in post[2] and post[2]["grant_type"] == "authorization_code", "Tausch ohne Geheimnis")
check(all("Cookie" not in s[3] and s[3].get("User-Agent") == "Rosetta" for s in idp.seen if s[1] != "/auth"), "keine Cookies, keine Kennung")
check(a.server is None, "lokale Adresse wieder geschlossen")
refused(lambda: a.warten(1), "nicht vorbereitet")

# 4. Client-Geheimnis (falls der Dienst eines verlangt), fester Port, englische Seite
res, idp, url, seite, a = login(cfg_extra={"geheimnis": "s3cret"}, sprache="en")
check([s for s in idp.seen if s[0] == "POST"][0][2].get("client_secret") == "s3cret", "Geheimnis wird nur beim Tausch gesendet")
check("s3cret" not in url and "Sign-in complete" in seite[1], "Geheimnis nicht in der Browser-Adresse, Seite englisch")
free = http.server.HTTPServer(("127.0.0.1", 0), http.server.BaseHTTPRequestHandler)
port = free.server_address[1]
free.server_close()
res, idp, url, seite, a = login(cfg_extra={"port": port})
check(f"127.0.0.1%3A{port}" in url, "fester Port wird benutzt")

# 5. Fehlerfälle: Weiterleitung, fremder Aussteller, fremde Adresse, abgelehnt, kein Token, anderes Verfahren, kein Schlüssel
for mode, part in (("weiter", "leitet"), ("fremd", "anderen Aussteller"), ("jwks-fremd", "ohne https")):
    refused(lambda m=mode: login(m), part)
refused(lambda: login("abgelehnt"), "Zugriff verweigert")
refused(lambda: login("ohne-token"), "keine Bestätigung")
refused(lambda: login("alg"), "RS256")
refused(lambda: login("ohne-schluessel"), "keinen Schlüssel")

# 6. Falscher Zustand (fremde Seite ruft die lokale Adresse auf) wird nicht angenommen; falscher Host auch nicht
refused(lambda: login("state"), "fünf Minuten")


def fremder_host(url):
    idp_q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).items()}
    req = urllib.request.Request(idp_q["redirect_uri"] + "/?" + urllib.parse.urlencode({"code": "x", "state": idp_q["state"]}), headers={"Host": "boese.example"})
    try:
        urllib.request.urlopen(req, timeout=5)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), {}
    return 200, "", {}


try:
    login(act=fremder_host)
    raise SystemExit("FEHLER: fremder Host angenommen")
except rs.SsoFehler as e:
    check("fünf Minuten" in str(e), "Anfrage mit fremdem Host-Namen wird nicht angenommen")

# 7. Abbruch durch die Person, fehlender Schlüssel, Entra „common“
idp = Idp()
a = rs.Anmeldung(rs.einstellung({}, {"aussteller": idp.base, "clientId": "c"}, erlaube_http=True), NONCE, erlaube_http=True)
a.vorbereiten()
threading.Timer(0.3, a.abbrechen).start()
refused(lambda: a.warten(10), "abgebrochen")
check(a.server is None, "nach Abbruch geschlossen")
refused(lambda: rs.Anmeldung({}, ""), "persönliche Schlüssel")
refused(lambda: rs.Anmeldung({}, "kurz"), "persönliche Schlüssel")
k = rs.schluessel(rs.einstellung({}, {"aussteller": idp.base, "clientId": "c"}, erlaube_http=True), erlaube_http=True)
check(k["aussteller"] == idp.base and [x["kid"] for x in k["schluessel"]] == ["k1"], "Schlüssel des Anmeldedienstes für die Prüfung im Team")
idp.close()
check(rs.token_kopf("x.y.z") == {} and rs.token_kopf(res["token"])["kid"] == "k1", "Kopf der Bestätigung")

# 8. Ohne den Test-Schalter geht nur https: die Module der Apps rufen nie http auf
refused(lambda: rs.entdecken({"aussteller": "http://127.0.0.1:1"}), "ohne https")

# 9. Vorlagen für die zentrale Verteilung: gleiche Namen wie in den Apps, Dateien lesbar
import plistlib, re, xml.etree.ElementTree as ET
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NS = "{http://schemas.microsoft.com/GroupPolicy/2006/07/PolicyDefinitions}"
admx = ET.parse(os.path.join(ROOT, "verteilung/windows/Rosetta.admx")).getroot()
names = {e.get("valueName") for e in admx.iter() if e.get("valueName")}
check(names == set(rs.POLICY_KEYS), "ADMX kennt genau die Richtlinien der Apps")
check({e.get("key") for e in admx.iter(NS + "policy")} == {"Software\\Policies\\Rosetta"}, "ADMX schreibt nach Software\\Policies\\Rosetta")
refs = set(re.findall(r"\$\((?:string|presentation)\.([A-Za-z_]+)\)", open(os.path.join(ROOT, "verteilung/windows/Rosetta.admx"), encoding="utf-8").read()))
for lang in ("de-DE", "en-US"):
    adml = ET.parse(os.path.join(ROOT, "verteilung/windows", lang, "Rosetta.adml")).getroot()
    ids = {e.get("id") for e in adml.iter() if e.get("id")}
    check(refs <= ids, "ADML " + lang + " hat alle Texte")
    check({e.get("refId") for e in adml.iter(NS + "textBox")} == {e.get("id") for e in admx.iter(NS + "text")}, "ADML " + lang + " hat alle Felder")
with open(os.path.join(ROOT, "verteilung/mac/rosetta-richtlinien.mobileconfig"), "rb") as f:
    profil = plistlib.load(f)["PayloadContent"][0]
check(profil["PayloadType"] == "local.rosetta.app", "Mac-Profil gilt für local.rosetta.app")
check({k for k in profil if not k.startswith("Payload")} <= set(rs.POLICY_KEYS), "Mac-Profil nutzt nur bekannte Richtlinien")
with open(os.path.join(ROOT, "verteilung/linux/richtlinien.json"), encoding="utf-8") as f:
    datei = json.load(f)
check(set(datei) - {"hinweis"} <= set(rs.POLICY_KEYS), "Linux-Beispiel nutzt nur bekannte Richtlinien")
pol = rs.richtlinien(os.path.join(ROOT, "verteilung/linux/richtlinien.json"), {})
check(pol.get("Updates") == "aus" and pol.get("SsoDomain") == "firma.de", "Linux-Beispiel wird gelesen")
for quelle in ("windows/app/Sso.cs", "app/Sso.swift"):
    text = open(os.path.join(ROOT, quelle), encoding="utf-8").read()
    check(all('"' + k + '"' in text for k in rs.POLICY_KEYS if k != "Updates"), quelle + " liest dieselben Richtlinien")

print(f"SSO: {n} Prüfungen bestanden.")
