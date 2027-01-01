#!/usr/bin/env python3
"""Rosetta-Updates: prüft die signierte Update-Datei rosetta-update.json (nur Python-Standardbibliothek).

Ablauf (gleich in der Mac-, Windows- und Linux-App):
1. Nur wenn die Person "Neue Versionen anzeigen" eingeschaltet hat, holt die App
   https://github.com/aigambitkg/Rosetta/releases/latest/download/rosetta-update.json
   (ohne Cookies, ohne Version, ohne Kennung; GitHub sieht IP-Adresse und Uhrzeit).
2. Die Datei enthält "manifest" (JSON als Text) und "signatur" (ECDSA P-256 mit SHA-256, r||s, Base64).
   Geprüft wird gegen den öffentlichen Schlüssel, der in der App eingebaut ist (UPDATE_KEY). Ohne Schlüssel
   oder mit falscher Signatur passiert nichts.
3. Angenommen wird nur eine höhere Version als die installierte (kein Zurückdrehen), nur Dateinamen ohne Pfad,
   nur SHA-256 mit 64 Hex-Zeichen. Geladen wird ausschließlich von
   https://github.com/aigambitkg/Rosetta/releases/download/v<version>/<datei>; vor dem Start wird die Prüfsumme
   verglichen.

Das Modul dient auch dem Release-Werkzeug pakete/update_signieren.py (Schlüssel erzeugen, signieren)."""
import base64
import os
import hashlib
import hmac
import json
import re
import secrets
import urllib.error
import urllib.request

# Öffentlicher Rosetta-Update-Schlüssel (X9.63, unkomprimierter Punkt, Base64). Leer = Updates abgeschaltet.
# Muss mit pakete/update-schluessel.pub, app/Update.swift und windows/app/Update.cs übereinstimmen (tests/update_test.py).
UPDATE_KEY = "BFssV9KJnOKqTsvyTCk45CapNJbohtWKn9mi06FzZ2jKdf4Xzt/h7ucAk28wQxszlR9LRA2JAibxjrFLRKFJ60Y="
REPO_URL = "https://github.com/aigambitkg/Rosetta"
MANIFEST_URL = REPO_URL + "/releases/latest/download/rosetta-update.json"
DOWNLOAD_PREFIX = REPO_URL + "/releases/download/"
# Weiterleitungen nur zu diesen Hosts (GitHub legt Release-Dateien auf eigenen Download-Servern ab)
ALLOWED_HOSTS = ("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
MANIFEST_LIMIT = 64 * 1024
FILE_LIMIT = 400 * 1024 * 1024
PLATFORMS = ("windows", "mac", "linux")
# Zwei Schreibweisen: bisher JJJJ.MM.TT.N (Datum), neu JJJJVx.y (z. B. 2027V0.36). Die neue gilt immer als höher.
VERSION_RE = re.compile(r"^(?:\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,3}|\d{4}V\d{1,3}\.\d{1,3})\Z")
V_RE = re.compile(r"^v?(\d{4})V(\d{1,3})\.(\d{1,3})\Z")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
NOTE_LIMIT = 2000


class UpdateFehler(Exception):
    """Die Update-Datei ist nicht vertrauenswürdig oder passt nicht. Die Nachricht ist für Menschen (Deutsch)."""


# ---------- ECDSA P-256 (FIPS 186-4), nur ganze Zahlen ----------
P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
A = P - 3
B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _on_curve(pt):
    x, y = pt
    return 0 <= x < P and 0 <= y < P and (y * y - (x * x * x + A * x + B)) % P == 0


def _jdouble(pt):
    x, y, z = pt
    if y == 0 or z == 0:
        return (0, 1, 0)
    ysq = y * y % P
    s = 4 * x * ysq % P
    zsq = z * z % P
    m = (3 * (x - zsq) * (x + zsq)) % P  # a = -3
    nx = (m * m - 2 * s) % P
    ny = (m * (s - nx) - 8 * ysq * ysq) % P
    nz = 2 * y * z % P
    return (nx, ny, nz)


def _jadd(p1, p2):
    if p1[2] == 0:
        return p2
    if p2[2] == 0:
        return p1
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    z1s, z2s = z1 * z1 % P, z2 * z2 % P
    u1, u2 = x1 * z2s % P, x2 * z1s % P
    s1, s2 = y1 * z2s * z2 % P, y2 * z1s * z1 % P
    if u1 == u2:
        return _jdouble(p1) if s1 == s2 else (0, 1, 0)
    h, r = (u2 - u1) % P, (s2 - s1) % P
    h2 = h * h % P
    h3 = h * h2 % P
    u1h2 = u1 * h2 % P
    nx = (r * r - h3 - 2 * u1h2) % P
    ny = (r * (u1h2 - nx) - s1 * h3) % P
    nz = h * z1 * z2 % P
    return (nx, ny, nz)


def _affine(pt):
    if pt[2] == 0:
        return None
    zi = pow(pt[2], P - 2, P)
    zi2 = zi * zi % P
    return (pt[0] * zi2 % P, pt[1] * zi2 * zi % P)


def _mul(k, pt):
    acc, add = (0, 1, 0), (pt[0], pt[1], 1)
    while k:
        if k & 1:
            acc = _jadd(acc, add)
        add = _jdouble(add)
        k >>= 1
    return acc


def _int(b):
    return int.from_bytes(b, "big")


def _b32(i):
    return i.to_bytes(32, "big")


def public_from_b64(text):
    """Öffentlicher Schlüssel aus Base64 (65 Byte, 0x04 || x || y). Ungültig -> UpdateFehler."""
    try:
        raw = base64.b64decode(text.strip(), validate=True)
    except (ValueError, AttributeError):
        raise UpdateFehler("Der eingebaute Update-Schlüssel ist ungültig.")
    if len(raw) != 65 or raw[0] != 4:
        raise UpdateFehler("Der eingebaute Update-Schlüssel ist ungültig.")
    pt = (_int(raw[1:33]), _int(raw[33:]))
    if not _on_curve(pt):
        raise UpdateFehler("Der eingebaute Update-Schlüssel ist ungültig.")
    return pt


def public_to_b64(pt):
    return base64.b64encode(b"\x04" + _b32(pt[0]) + _b32(pt[1])).decode()


def verify(pub, message, sig_raw):
    """True, wenn sig_raw (64 Byte r||s) eine gültige ECDSA-P-256/SHA-256-Signatur von message ist."""
    if len(sig_raw) != 64 or not _on_curve(pub):
        return False
    r, s = _int(sig_raw[:32]), _int(sig_raw[32:])
    if not (1 <= r < N and 1 <= s < N):
        return False
    e = _int(hashlib.sha256(message).digest())
    w = pow(s, N - 2, N)
    pt = _affine(_jadd(_mul(e * w % N, G), _mul(r * w % N, pub)))
    return pt is not None and pt[0] % N == r


def new_private():
    """Neuer privater Schlüssel (Zahl d) aus dem Zufallsgenerator des Betriebssystems."""
    return secrets.randbelow(N - 1) + 1


def public_of(d):
    return _affine(_mul(d, G))


def _rfc6979_k(d, h1):
    """Deterministisches k nach RFC 6979 (HMAC-SHA256): keine Abhängigkeit von gutem Zufall beim Signieren."""
    x, h = _b32(d), _b32(_int(h1) % N)
    v, k = b"\x01" * 32, b"\x00" * 32
    k = hmac.new(k, v + b"\x00" + x + h, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    k = hmac.new(k, v + b"\x01" + x + h, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    while True:
        v = hmac.new(k, v, hashlib.sha256).digest()
        cand = _int(v)
        if 1 <= cand < N:
            return cand
        k = hmac.new(k, v + b"\x00", hashlib.sha256).digest()
        v = hmac.new(k, v, hashlib.sha256).digest()


def sign(d, message):
    """Signatur (64 Byte r||s) von message mit dem privaten Schlüssel d."""
    h1 = hashlib.sha256(message).digest()
    e = _int(h1)
    while True:
        k = _rfc6979_k(d, h1)
        pt = _affine(_mul(k, G))
        r = pt[0] % N
        s = pow(k, N - 2, N) * (e + r * d) % N
        if r and s:
            return _b32(r) + _b32(s)
        h1 = hashlib.sha256(h1).digest()  # praktisch unerreichbar


# ---------- Versionen ----------
def version_tuple(text):
    """'2026-12-05.1' oder '2026.12.05.1' oder 'v2026.12.05.1' -> (2026, 12, 5, 1)."""
    nums = [int(x) for x in re.findall(r"\d+", str(text or ""))][:4]
    return tuple(nums + [0] * (4 - len(nums)))


def version_key(text):
    """Vergleichswert für beide Schreibweisen. 'JJJJVx.y' steht über jeder Datumsversion:
    '2027V0.36' -> (1, 2027, 0, 36, 0); '2027.01.01.1' -> (0, 2027, 1, 1, 1)."""
    m = V_RE.match(str(text or "").strip())
    if m:
        return (1, int(m.group(1)), int(m.group(2)), int(m.group(3)), 0)
    return (0,) + version_tuple(text)


def newer(candidate, current):
    return version_key(candidate) > version_key(current)


def version_from_html(path):
    """Version der eingebauten Oberfläche (COCKPIT_VERSION in rosetta.html)."""
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            m = re.search(r'const COCKPIT_VERSION="([^"]+)"', fh.read())
        return m.group(1) if m else ""
    except OSError:
        return ""


# ---------- Update-Datei ----------
def check_manifest(raw, key_b64, current, platform):
    """Prüft die geladene rosetta-update.json. Rückgabe: dict mit version, datei, sha256, groesse, url, notizen
    (de/en) und hinweis (de/en, optional) – oder None, wenn die Version nicht neuer ist. Fehler -> UpdateFehler."""
    if not key_b64:
        raise UpdateFehler("Updates sind in dieser Version noch nicht eingerichtet.")
    pub = public_from_b64(key_b64)
    if not isinstance(raw, (bytes, bytearray)) or len(raw) > MANIFEST_LIMIT:
        raise UpdateFehler("Die Update-Datei ist zu groß oder leer.")
    try:
        outer = json.loads(raw.decode("utf-8"))
        text, sig = outer["manifest"], base64.b64decode(outer["signatur"], validate=True)
        if not isinstance(text, str):
            raise TypeError
    except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError):
        raise UpdateFehler("Die Update-Datei ist beschädigt.")
    if not verify(pub, text.encode("utf-8"), sig):
        raise UpdateFehler("Die Update-Datei ist nicht von Rosetta signiert. Es wird nichts installiert.")
    try:
        m = json.loads(text)
    except ValueError:
        raise UpdateFehler("Die Update-Datei ist beschädigt.")
    if not isinstance(m, dict) or m.get("produkt") != "rosetta" or m.get("format") != 1:
        raise UpdateFehler("Die Update-Datei passt nicht zu Rosetta.")
    ver = str(m.get("version") or "")
    if not VERSION_RE.match(ver):
        raise UpdateFehler("Die Update-Datei nennt keine gültige Version.")
    if platform not in PLATFORMS:
        raise UpdateFehler("Unbekanntes System.")
    if not newer(ver, current):
        return None
    f = (m.get("dateien") or {}).get(platform)
    if not isinstance(f, dict):
        raise UpdateFehler("Für dieses System gibt es in der neuen Version keine Datei.")
    name, sha, size = str(f.get("name") or ""), str(f.get("sha256") or ""), f.get("groesse")
    if not NAME_RE.match(name) or ".." in name or not SHA_RE.match(sha) or not isinstance(size, int) or not 0 < size <= FILE_LIMIT:
        raise UpdateFehler("Die Angaben zur Datei in der Update-Datei sind ungültig.")

    def texts(o):
        o = o if isinstance(o, dict) else {}
        return {k: str(o.get(k) or "")[:NOTE_LIMIT] for k in ("de", "en")}
    return {"version": ver, "datei": name, "sha256": sha, "groesse": size,
            "url": f"{DOWNLOAD_PREFIX}v{ver}/{name}", "notizen": texts(m.get("notizen")),
            "hinweis": texts(m.get("hinweis")), "datum": str(m.get("datum") or "")[:10]}


def allowed_url(url):
    """Nur https zu GitHub (auch nach Weiterleitungen)."""
    m = re.match(r"^https://([^/:@?#]+)(/|$)", str(url or ""))
    return bool(m) and m.group(1).lower() in ALLOWED_HOSTS


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def make_manifest(d, version, dateien, notizen=None, hinweis=None, datum=""):
    """Für das Release-Werkzeug: baut und signiert die Update-Datei (Text)."""
    m = {"produkt": "rosetta", "format": 1, "version": version, "datum": datum, "dateien": dateien}
    if notizen:
        m["notizen"] = notizen
    if hinweis:
        m["hinweis"] = hinweis
    text = json.dumps(m, ensure_ascii=False, indent=1, sort_keys=True)
    sig = base64.b64encode(sign(d, text.encode("utf-8"))).decode()
    return json.dumps({"manifest": text, "signatur": sig}, ensure_ascii=False, indent=1) + "\n"


# ---------- Netz (nur Linux-App; Mac und Windows haben dasselbe in Swift und C#) ----------
class _OnlyGitHub(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed_url(newurl):
            raise UpdateFehler("Die Update-Adresse leitet an eine fremde Stelle weiter. Abgebrochen.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _open(url, timeout):
    if not allowed_url(url):
        raise UpdateFehler("Updates kommen nur von GitHub.")
    # keine Cookies, keine Version, keine Kennung: nur die Anfrage selbst
    req = urllib.request.Request(url, headers={"User-Agent": "Rosetta", "Accept": "*/*"})
    return urllib.request.build_opener(_OnlyGitHub()).open(req, timeout=timeout)


def fetch_manifest(url=MANIFEST_URL, timeout=20):
    try:
        with _open(url, timeout) as r:
            raw = r.read(MANIFEST_LIMIT + 1)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise UpdateFehler("Für die neueste Version gibt es noch keine Update-Datei.")
        raise UpdateFehler(f"GitHub antwortet mit Fehler {e.code}.")
    except (urllib.error.URLError, OSError) as e:
        raise UpdateFehler(f"Keine Verbindung zu GitHub ({str(e)[:100]}).")
    return raw


def download(offer, target, progress=None, timeout=60):
    """Lädt offer['url'] nach target und prüft Größe und SHA-256. Bei Abweichung wird die Datei gelöscht."""
    h, done, last = hashlib.sha256(), 0, -1
    try:
        with _open(offer["url"], timeout) as r, open(target, "wb") as fh:
            while True:
                block = r.read(1 << 16)
                if not block:
                    break
                done += len(block)
                if done > offer["groesse"]:
                    raise UpdateFehler("Die Datei ist größer als angekündigt. Abgebrochen.")
                h.update(block)
                fh.write(block)
                pct = done * 100 // offer["groesse"]
                if progress and pct // 5 != last:
                    last = pct // 5
                    progress(pct)
    except urllib.error.HTTPError as e:
        _drop(target)
        raise UpdateFehler(f"GitHub antwortet beim Laden mit Fehler {e.code}.")
    except (urllib.error.URLError, OSError) as e:
        _drop(target)
        raise UpdateFehler(f"Laden abgebrochen ({str(e)[:100]}).")
    except UpdateFehler:
        _drop(target)
        raise
    if done != offer["groesse"] or not hmac.compare_digest(h.hexdigest(), offer["sha256"]):
        _drop(target)
        raise UpdateFehler("Die Prüfsumme stimmt nicht. Die Datei wurde gelöscht, nichts installiert.")
    os.chmod(target, 0o644)
    return target


def _drop(path):
    try:
        os.remove(path)
    except OSError:
        pass
