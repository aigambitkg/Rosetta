#!/usr/bin/env python3
"""Rosetta-SSO: Identitätsnachweis über das Firmenkonto (OpenID Connect), nur Python-Standardbibliothek.

Wozu: Der Name im Freigabe-Protokoll ist sonst selbst eingetragen. Mit SSO bestätigt der Anmeldedienst der Firma
(Entra ID, Google Workspace oder ein anderer OpenID-Connect-Dienst) einmal, welches Firmenkonto zum persönlichen
Protokoll-Schlüssel gehört. Rosetta bekommt dafür keinen Server und kein eigenes Konto.

Ablauf (gleich in der Mac-, Windows- und Linux-App), nur nach Klick der Person:
1. Die App holt <Aussteller>/.well-known/openid-configuration (Adressen des Anmeldedienstes).
2. Sie öffnet den normalen Browser beim Anmeldedienst (Authorization Code mit PKCE, RFC 8252). Gesendet werden
   Client-ID, Zufallswerte und "nonce": die Prüfsumme des öffentlichen Protokoll-Schlüssels. Keine Inhalte.
   Das Passwort gibt die Person im Browser ein, Rosetta sieht es nie.
3. Der Browser gibt einen Einmal-Code an eine Adresse auf diesem Rechner zurück (127.0.0.1 bzw. localhost,
   zufälliger Port). Die App tauscht ihn beim Anmeldedienst gegen die signierte Bestätigung (ID-Token).
4. Sie holt die öffentlichen Schlüssel des Anmeldedienstes (JWKS) und gibt Bestätigung und passenden Schlüssel an
   die Oberfläche. Die Oberfläche prüft Signatur, Aussteller, Client-ID, Ablauf und die Bindung an den Schlüssel.
Angefragt wird nur "openid profile email": kein Zugriff auf Postfach, Dateien oder Verzeichnis. Zugriffs-Token
werden verworfen, ein Auffrisch-Token wird nicht angefragt. Nichts davon wird gespeichert.

Abschaltbar: Richtlinie "Sso" = "aus" (Datei /etc/rosetta/richtlinien.json oder ROSETTA_SSO=aus). Ohne Aussteller
und Client-ID gibt es die Funktion nicht."""
import base64
import hashlib
import hmac
import http.server
import json
import os
import re
import secrets
import socket
import time
import urllib.error
import urllib.parse
import urllib.request

POLICY_FILE = "/etc/rosetta/richtlinien.json"
# Namen der Richtlinien, gleich auf allen Systemen (Windows: Registry-Werte, Mac: Schlüssel im Profil)
POLICY_KEYS = ("Updates", "Sso", "SsoAussteller", "SsoClientId", "SsoDomain", "SsoClientGeheimnis", "SsoPort")
POLICY_ENV = {"Updates": "ROSETTA_UPDATES", "Sso": "ROSETTA_SSO", "SsoAussteller": "ROSETTA_SSO_AUSSTELLER",
              "SsoClientId": "ROSETTA_SSO_CLIENT_ID", "SsoDomain": "ROSETTA_SSO_DOMAIN",
              "SsoClientGeheimnis": "ROSETTA_SSO_CLIENT_GEHEIMNIS", "SsoPort": "ROSETTA_SSO_PORT"}
OFF_WORDS = ("aus", "off", "0", "nein", "no", "false")
SCOPE = "openid profile email"
DOC_LIMIT = 256 * 1024
TOKEN_LIMIT = 64 * 1024
ID_TOKEN_LIMIT = 16 * 1024
WAIT_SECONDS = 300
JWT_RE = re.compile(r"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$")
DOMAIN_RE = re.compile(r"^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")
CLIENT_RE = re.compile(r"^[\x21-\x7e]{1,200}$")
NONCE_RE = re.compile(r"^[A-Za-z0-9._-]{16,128}$")
GOOGLE = "https://accounts.google.com"


class SsoFehler(Exception):
    """Die Anmeldung ist nicht möglich oder nicht vertrauenswürdig. Die Nachricht ist für Menschen (Deutsch)."""


# ---------- Richtlinien der IT ----------
def ist_aus(value):
    return str(value or "").strip().lower() in OFF_WORDS


def richtlinien(path=POLICY_FILE, env=None):
    """Richtlinien der Verwaltung: {Name: Text}. Die Datei (gehört root) gilt vor den Umgebungsvariablen.
    Unlesbare oder fehlende Datei = keine Richtlinie aus der Datei."""
    env = os.environ if env is None else env
    out = {}
    for name, var in POLICY_ENV.items():
        v = str(env.get(var) or "").strip()
        if v:
            out[name] = v
    try:
        with open(path, encoding="utf-8") as fh:
            raw = fh.read(DOC_LIMIT)
        data = json.loads(raw)
        if isinstance(data, dict):
            low = {str(k).lower(): v for k, v in data.items()}
            for name in POLICY_KEYS:
                v = low.get(name.lower())
                if isinstance(v, bool):
                    v = "an" if v else "aus"
                if isinstance(v, (str, int)) and str(v).strip():
                    out[name] = str(v).strip()
    except (OSError, ValueError):
        pass
    return out


# ---------- Einstellung prüfen ----------
def _https(url, erlaube_http=False):
    """True, wenn url eine https-Adresse ohne Benutzerangaben und ohne Fragment ist (Tests: auch http zu 127.0.0.1)."""
    try:
        u = urllib.parse.urlsplit(str(url or ""))
    except ValueError:
        return False
    if u.username or u.password or u.fragment or not u.hostname or len(str(url)) > 600:
        return False
    if u.scheme == "https":
        return True
    return bool(erlaube_http) and u.scheme == "http" and u.hostname == "127.0.0.1"


def einstellung(policy, wunsch=None, erlaube_http=False):
    """Welche SSO-Einstellung gilt: Richtlinie der IT vor dem, was die Oberfläche nennt (Team-Standard oder eigene Angabe).
    Rückgabe: {"aussteller","clientId","domain","geheimnis","port","quelle"}. Abgeschaltet oder ungültig -> SsoFehler."""
    policy = policy or {}
    if ist_aus(policy.get("Sso")):
        raise SsoFehler("Die Anmeldung mit dem Firmenkonto ist von der Verwaltung abgeschaltet.")
    if policy.get("SsoAussteller") and policy.get("SsoClientId"):
        src = {"aussteller": policy.get("SsoAussteller"), "clientId": policy.get("SsoClientId"), "domain": policy.get("SsoDomain"),
               "geheimnis": policy.get("SsoClientGeheimnis"), "port": policy.get("SsoPort")}
        quelle = "verwaltung"
    else:
        w = wunsch if isinstance(wunsch, dict) else {}
        src = {k: w.get(k) for k in ("aussteller", "clientId", "domain", "geheimnis", "port")}
        quelle = "eigene"
    aus = str(src.get("aussteller") or "").strip()
    cid = str(src.get("clientId") or "").strip()
    dom = str(src.get("domain") or "").strip().lower().lstrip("@")
    geh = str(src.get("geheimnis") or "").strip()
    try:
        port = int(str(src.get("port") or "0").strip() or 0)
    except ValueError:
        port = -1
    if not aus or not cid:
        raise SsoFehler("Für die Anmeldung mit dem Firmenkonto fehlen die Adresse des Anmeldedienstes und die Client-ID.")
    if not _https(aus, erlaube_http) or urllib.parse.urlsplit(aus).query:
        raise SsoFehler("Die Adresse des Anmeldedienstes muss mit https:// beginnen und darf keine Zusätze enthalten.")
    if not CLIENT_RE.match(cid):
        raise SsoFehler("Die Client-ID ist ungültig.")
    if dom and not DOMAIN_RE.match(dom):
        raise SsoFehler("Die Firmen-Domain ist ungültig (Beispiel: firma.de).")
    if geh and not CLIENT_RE.match(geh):
        raise SsoFehler("Das Client-Geheimnis ist ungültig.")
    if port and not 1024 <= port <= 65535:
        raise SsoFehler("Der Port für die Rückgabe muss zwischen 1024 und 65535 liegen.")
    if aus.rstrip("/") == GOOGLE and not dom:
        raise SsoFehler("Für Google Workspace ist die Firmen-Domain Pflicht, sonst könnte jedes Google-Konto bestätigen.")
    return {"aussteller": aus, "clientId": cid, "domain": dom, "geheimnis": geh, "port": port, "quelle": quelle}


# ---------- Netz: nur zum Anmeldedienst, keine Weiterleitungen, keine Cookies ----------
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise SsoFehler("Der Anmeldedienst leitet an eine andere Adresse weiter. Abgebrochen.")


def _request(url, data=None, limit=DOC_LIMIT, timeout=20, erlaube_http=False):
    if not _https(url, erlaube_http):
        raise SsoFehler("Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.")
    headers = {"User-Agent": "Rosetta", "Accept": "application/json"}
    body = None
    if data is not None:
        body = urllib.parse.urlencode(data).encode("ascii")
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    req = urllib.request.Request(url, data=body, headers=headers)
    host = urllib.parse.urlsplit(url).hostname
    try:
        with urllib.request.build_opener(_NoRedirect()).open(req, timeout=timeout) as r:
            raw = r.read(limit + 1)
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            o = json.loads(e.read(TOKEN_LIMIT).decode("utf-8", "replace"))
            detail = str(o.get("error_description") or o.get("error") or "")[:200] if isinstance(o, dict) else ""
        except (ValueError, OSError):
            pass
        raise SsoFehler(f"Der Anmeldedienst ({host}) antwortet mit Fehler {e.code}." + (f" {detail}" if detail else ""))
    except (urllib.error.URLError, OSError) as e:
        raise SsoFehler(f"Keine Verbindung zum Anmeldedienst ({host}): {str(e)[:100]}")
    if len(raw) > limit:
        raise SsoFehler("Die Antwort des Anmeldedienstes ist zu groß.")
    try:
        out = json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise SsoFehler("Die Antwort des Anmeldedienstes ist nicht lesbar.")
    if not isinstance(out, dict):
        raise SsoFehler("Die Antwort des Anmeldedienstes ist nicht lesbar.")
    return out


def entdecken(cfg, erlaube_http=False):
    """Holt die Adressen des Anmeldedienstes. Der genannte Aussteller muss genau der hinterlegte sein."""
    base = cfg["aussteller"].rstrip("/")
    doc = _request(base + "/.well-known/openid-configuration", erlaube_http=erlaube_http)
    iss = str(doc.get("issuer") or "")
    if iss.rstrip("/") != base:
        if "{tenantid}" in iss:
            raise SsoFehler("Bitte die Adresse mit der Verzeichnis-ID der Firma angeben, nicht „common“ oder „organizations“ "
                            "(Beispiel: https://login.microsoftonline.com/<Verzeichnis-ID>/v2.0).")
        raise SsoFehler("Der Anmeldedienst nennt einen anderen Aussteller als hinterlegt. Abgebrochen.")
    out = {"issuer": iss}
    for key in ("authorization_endpoint", "token_endpoint", "jwks_uri"):
        v = str(doc.get(key) or "")
        if not _https(v, erlaube_http):
            raise SsoFehler("Der Anmeldedienst nennt eine Adresse ohne https. Abgebrochen.")
        out[key] = v
    return out


def _rsa_keys(doc):
    keys = []
    for k in doc.get("keys") if isinstance(doc.get("keys"), list) else []:
        if not isinstance(k, dict) or k.get("kty") != "RSA" or k.get("use") not in (None, "sig"):
            continue
        n, e = str(k.get("n") or ""), str(k.get("e") or "")
        if not re.match(r"^[A-Za-z0-9_-]{300,1400}$", n) or not re.match(r"^[A-Za-z0-9_-]{1,16}$", e):
            continue
        keys.append({"kty": "RSA", "n": n, "e": e, "kid": str(k.get("kid") or "")[:200], "alg": "RS256"})
    return keys[:50]


def schluessel(cfg, erlaube_http=False):
    """Die aktuellen öffentlichen Schlüssel des Anmeldedienstes (für die Prüfung fremder Bestätigungen im Team)."""
    doc = entdecken(cfg, erlaube_http)
    keys = _rsa_keys(_request(doc["jwks_uri"], erlaube_http=erlaube_http))
    if not keys:
        raise SsoFehler("Der Anmeldedienst nennt keine nutzbaren Schlüssel.")
    return {"aussteller": doc["issuer"], "schluessel": keys}


def _b64url(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def token_kopf(token):
    """Kopf der Bestätigung (ohne Prüfung): {"alg","kid"}."""
    try:
        part = token.split(".")[0]
        head = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
        return head if isinstance(head, dict) else {}
    except (ValueError, IndexError, AttributeError):
        return {}


DONE_PAGE = """<!doctype html><html lang="{lang}"><meta charset="utf-8"><title>Rosetta</title>
<body style="font-family:system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.5rem;color:#1b1b1f">
<h1 style="font-size:1.4rem">{head}</h1><p>{text}</p></body></html>"""
PAGE_TEXT = {
    "de": {"ok": ("Anmeldung abgeschlossen", "Du kannst dieses Fenster schließen und zu Rosetta zurückkehren. Rosetta prüft die Bestätigung jetzt auf deinem Rechner."),
           "fehler": ("Anmeldung nicht abgeschlossen", "Der Anmeldedienst hat die Anmeldung abgelehnt oder sie wurde abgebrochen. Du kannst dieses Fenster schließen und es in Rosetta noch einmal versuchen."),
           "fremd": ("Diese Seite gehört zu Rosetta", "Die Anfrage passt zu keiner laufenden Anmeldung.")},
    "en": {"ok": ("Sign-in complete", "You can close this window and return to Rosetta. Rosetta now checks the confirmation on your computer."),
           "fehler": ("Sign-in not completed", "The sign-in service declined the sign-in or it was cancelled. You can close this window and try again in Rosetta."),
           "fremd": ("This page belongs to Rosetta", "The request does not match a running sign-in.")}}


class Anmeldung:
    """Eine Anmeldung: vorbereiten() liefert die Adresse für den Browser, warten() das Ergebnis. Einmal verwendbar."""

    def __init__(self, cfg, nonce, sprache="de", erlaube_http=False):
        if not NONCE_RE.match(str(nonce or "")):
            raise SsoFehler("Der persönliche Schlüssel fehlt. Ohne ihn ist keine Bestätigung möglich.")
        self.cfg, self.nonce, self.http_ok = cfg, nonce, erlaube_http
        self.lang = "en" if sprache == "en" else "de"
        self.verifier = _b64url(secrets.token_bytes(48))
        self.state = _b64url(secrets.token_bytes(24))
        self.server = self.doc = self.redirect = None
        self.code = self.error = None
        self.stop = False

    def vorbereiten(self):
        self.doc = entdecken(self.cfg, self.http_ok)
        owner = self

        class Handler(http.server.BaseHTTPRequestHandler):
            server_version, sys_version = "Rosetta", ""
            timeout = 5  # eine hängende Verbindung blockiert die Anmeldung nicht

            def log_message(self, *a):
                pass

            def _page(self, status, kind):
                head, text = PAGE_TEXT[owner.lang][kind]
                body = DONE_PAGE.format(lang=owner.lang, head=head, text=text).encode("utf-8")
                self.send_response(status)
                for k, v in (("Content-Type", "text/html; charset=utf-8"), ("Content-Length", str(len(body))), ("Cache-Control", "no-store"),
                             ("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'"), ("Referrer-Policy", "no-referrer"),
                             ("X-Content-Type-Options", "nosniff"), ("Connection", "close")):
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                u = urllib.parse.urlsplit(self.path)
                port = self.server.server_address[1]
                # nur Anfragen an genau diese lokale Adresse (schützt vor Seiten, die einen fremden Namen auf 127.0.0.1 zeigen lassen)
                if self.headers.get("Host", "").lower() not in (f"127.0.0.1:{port}", f"localhost:{port}") or u.path not in ("", "/") or len(self.path) > 8192:
                    return self._page(404, "fremd")
                q = urllib.parse.parse_qs(u.query, keep_blank_values=True)
                state = (q.get("state") or [""])[0]
                if not hmac.compare_digest(state.encode("utf-8", "replace"), owner.state.encode()):
                    return self._page(400, "fremd")
                code, err = (q.get("code") or [""])[0], (q.get("error") or [""])[0]
                if err or not code or len(code) > 4096:
                    desc = (q.get("error_description") or [""])[0]
                    owner.error = "Der Anmeldedienst hat die Anmeldung nicht abgeschlossen" + (f" ({(desc or err)[:200]})." if (desc or err) else ".")
                    return self._page(200, "fehler")
                owner.code = code
                self._page(200, "ok")

            def do_POST(self):
                self._page(404, "fremd")
            do_PUT = do_DELETE = do_HEAD = do_OPTIONS = do_POST

        try:
            self.server = http.server.HTTPServer(("127.0.0.1", self.cfg.get("port") or 0), Handler)
        except OSError:
            raise SsoFehler("Die lokale Rückgabe-Adresse ist belegt. Bitte einen Moment warten und noch einmal versuchen.")
        self.server.timeout = 0.5
        port = self.server.server_address[1]
        # Microsoft erlaubt für Desktop-Apps http://localhost mit beliebigem Port, Google und RFC 8252 http://127.0.0.1
        host = "localhost" if "microsoftonline" in (urllib.parse.urlsplit(self.doc["issuer"]).hostname or "") else "127.0.0.1"
        self.redirect = f"http://{host}:{port}"
        challenge = _b64url(hashlib.sha256(self.verifier.encode()).digest())
        params = {"response_type": "code", "client_id": self.cfg["clientId"], "redirect_uri": self.redirect, "scope": SCOPE,
                  "state": self.state, "nonce": self.nonce, "code_challenge": challenge, "code_challenge_method": "S256",
                  "prompt": "select_account"}
        if self.cfg.get("domain") and self.doc["issuer"].rstrip("/") == GOOGLE:
            params["hd"] = self.cfg["domain"]
        sep = "&" if urllib.parse.urlsplit(self.doc["authorization_endpoint"]).query else "?"
        return self.doc["authorization_endpoint"] + sep + urllib.parse.urlencode(params)

    def abbrechen(self):
        self.stop = True

    def _close(self):
        if self.server:
            try:
                self.server.server_close()
            except OSError:
                pass
            self.server = None

    def warten(self, timeout=WAIT_SECONDS):
        """Wartet auf die Rückgabe aus dem Browser und holt die Bestätigung.
        Rückgabe: {"token","jwk","aussteller","clientId","domain"}."""
        if not self.server:
            raise SsoFehler("Die Anmeldung wurde nicht vorbereitet.")
        end = time.monotonic() + timeout
        try:
            while not (self.code or self.error or self.stop) and time.monotonic() < end:
                self.server.handle_request()
        except (OSError, socket.error):
            pass
        finally:
            self._close()
        if self.stop:
            raise SsoFehler("Anmeldung abgebrochen.")
        if self.error:
            raise SsoFehler(self.error)
        if not self.code:
            raise SsoFehler("Die Anmeldung wurde nicht innerhalb von fünf Minuten abgeschlossen.")
        form = {"grant_type": "authorization_code", "code": self.code, "redirect_uri": self.redirect,
                "client_id": self.cfg["clientId"], "code_verifier": self.verifier}
        if self.cfg.get("geheimnis"):
            form["client_secret"] = self.cfg["geheimnis"]
        self.code = None
        answer = _request(self.doc["token_endpoint"], data=form, limit=TOKEN_LIMIT, erlaube_http=self.http_ok)
        token = answer.get("id_token")
        del answer  # Zugriffs-Token und alles andere wird nicht gebraucht und nicht weitergegeben
        if not isinstance(token, str) or len(token) > ID_TOKEN_LIMIT or not JWT_RE.match(token):
            raise SsoFehler("Der Anmeldedienst hat keine Bestätigung (ID-Token) geliefert.")
        head = token_kopf(token)
        if head.get("alg") != "RS256":
            raise SsoFehler("Die Bestätigung nutzt ein Signaturverfahren, das Rosetta nicht annimmt (erwartet RS256).")
        keys = _rsa_keys(_request(self.doc["jwks_uri"], erlaube_http=self.http_ok))
        kid = str(head.get("kid") or "")
        match = [k for k in keys if k["kid"] == kid] if kid else (keys if len(keys) == 1 else [])
        if not match:
            raise SsoFehler("Der Anmeldedienst nennt keinen Schlüssel, der zur Bestätigung passt.")
        return {"token": token, "jwk": match[0], "aussteller": self.doc["issuer"], "clientId": self.cfg["clientId"],
                "domain": self.cfg.get("domain") or ""}
