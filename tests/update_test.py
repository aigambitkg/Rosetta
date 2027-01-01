"""Automatische Updates: Signatur, Prüfung der Update-Datei, Laden mit Prüfsumme, eingebauter Schlüssel.
Prüft linux/rosetta_update.py (gleiche Regeln wie app/Update.swift und windows/app/Update.cs) ohne Netz.
Aufruf: python3 -I tests/update_test.py"""
import base64, hashlib, io, json, os, re, shutil, subprocess, sys, tempfile

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(REPO, "linux"))
import rosetta_update as ru  # noqa: E402

n = 0


def check(cond, msg):
    global n
    if not cond:
        raise SystemExit("FEHLER: " + msg)
    n += 1


def refused(fn, part):
    try:
        fn()
    except ru.UpdateFehler as e:
        check(part in str(e), f"erwartet „{part}“, bekommen „{e}“")
        return
    raise SystemExit("FEHLER: nicht abgelehnt, erwartet: " + part)


# 1. ECDSA P-256: Testvektor aus RFC 6979 (A.2.5, SHA-256, "sample") und Gegenprobe
d = 0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721
sig = ru.sign(d, b"sample")
check(sig.hex().upper() == "EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716"
      "F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8", "RFC-6979-Testvektor")
pub = ru.public_of(d)
check(ru.verify(pub, b"sample", sig), "eigene Signatur gilt")
check(not ru.verify(pub, b"samplE", sig), "geänderter Text gilt nicht")
check(not ru.verify(pub, b"sample", sig[:32] + bytes(32)), "s = 0 gilt nicht")
check(not ru.verify(ru.public_of(d + 1), b"sample", sig), "fremder Schlüssel gilt nicht")

# 2. Gegenprobe mit OpenSSL (wenn vorhanden): OpenSSL-Signatur wird von Rosetta angenommen
if shutil.which("openssl"):
    t = tempfile.mkdtemp()
    try:
        key, msg = os.path.join(t, "k.pem"), os.path.join(t, "m")
        subprocess.run(["openssl", "ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", key], check=True, capture_output=True)
        open(msg, "wb").write(b"rosetta")
        der = subprocess.run(["openssl", "dgst", "-sha256", "-sign", key, msg], check=True, capture_output=True).stdout
        pubder = subprocess.run(["openssl", "ec", "-in", key, "-pubout", "-outform", "DER"], check=True, capture_output=True).stdout
        q = pubder[-64:]
        i = 2 + (1 if der[1] & 0x80 else 0)
        rl = der[i + 1]; r = int.from_bytes(der[i + 2:i + 2 + rl], "big"); j = i + 2 + rl
        s = int.from_bytes(der[j + 2:j + 2 + der[j + 1]], "big")
        check(ru.verify((int.from_bytes(q[:32], "big"), int.from_bytes(q[32:], "big")), b"rosetta", r.to_bytes(32, "big") + s.to_bytes(32, "big")),
              "OpenSSL-Signatur wird erkannt")
    finally:
        shutil.rmtree(t)

# 3. Update-Datei: gültig, ältere Version, falsche Signatur, fremder Schlüssel, kaputte Angaben
KEY = ru.public_to_b64(pub)
files = {"windows": {"name": "Rosetta-Setup.exe", "sha256": "a" * 64, "groesse": 1234},
         "mac": {"name": "Rosetta.dmg", "sha256": "b" * 64, "groesse": 5678},
         "linux": {"name": "rosetta_2026.12.06.1_all.deb", "sha256": "c" * 64, "groesse": 999}}
good = ru.make_manifest(d, "2026.12.06.1", files, {"de": "Neu", "en": "New"}, None, "2026-12-06").encode()
o = ru.check_manifest(good, KEY, "2026-12-05.1", "linux")
check(o["version"] == "2026.12.06.1" and o["sha256"] == "c" * 64 and o["groesse"] == 999, "gültige Datei wird gelesen")
check(o["url"] == "https://github.com/aigambitkg/Rosetta/releases/download/v2026.12.06.1/rosetta_2026.12.06.1_all.deb", "Download nur aus dem Release")
check(o["notizen"] == {"de": "Neu", "en": "New"}, "Notizen DE und EN")
check(ru.check_manifest(good, KEY, "2026.12.06.1", "mac") is None, "gleiche Version: kein Angebot")
check(ru.check_manifest(good, KEY, "2026.12.10.1", "windows") is None, "neuere installiert: kein Zurückdrehen")
refused(lambda: ru.check_manifest(good, "", "2026.12.05.1", "linux"), "noch nicht eingerichtet")
refused(lambda: ru.check_manifest(good, ru.public_to_b64(ru.public_of(5)), "2026.12.05.1", "linux"), "nicht von Rosetta signiert")
outer = json.loads(good)
tampered = dict(outer, manifest=outer["manifest"].replace("c" * 64, "d" * 64))
refused(lambda: ru.check_manifest(json.dumps(tampered).encode(), KEY, "2026.12.05.1", "linux"), "nicht von Rosetta signiert")
refused(lambda: ru.check_manifest(b"{}", KEY, "2026.12.05.1", "linux"), "beschädigt")
refused(lambda: ru.check_manifest(b"x" * (ru.MANIFEST_LIMIT + 1), KEY, "2026.12.05.1", "linux"), "zu groß")
for bad, part in ((dict(files, linux={"name": "../evil.deb", "sha256": "c" * 64, "groesse": 1}), "ungültig"),
                  (dict(files, linux={"name": "a.deb", "sha256": "C" * 64, "groesse": 1}), "ungültig"),
                  (dict(files, linux={"name": "a.deb", "sha256": "c" * 64, "groesse": ru.FILE_LIMIT + 1}), "ungültig"),
                  ({"mac": files["mac"]}, "keine Datei")):
    m = ru.make_manifest(d, "2026.12.06.1", bad).encode()
    refused(lambda: ru.check_manifest(m, KEY, "2026.12.05.1", "linux"), part)
refused(lambda: ru.check_manifest(ru.make_manifest(d, "2026.12.06", files).encode(), KEY, "2026.12.05.1", "linux"), "keine gültige Version")
other = json.loads(json.loads(good)["manifest"]); other["produkt"] = "anderes"
text = json.dumps(other)
refused(lambda: ru.check_manifest(json.dumps({"manifest": text, "signatur": base64.b64encode(ru.sign(d, text.encode())).decode()}).encode(),
                                  KEY, "2026.12.05.1", "linux"), "passt nicht zu Rosetta")

# 4. Versionen und Adressen
check(ru.version_tuple("2026-12-05.1") == (2026, 12, 5, 1) and ru.newer("2026.12.10.1", "2026-12-05.2"), "Versionen vergleichen")
# 4a. Zwei Schreibweisen: Datum (JJJJ.MM.TT.N) und Name (JJJJVx.y). Der Name steht über jeder Datumsversion.
VFILES = dict(files, linux={"name": "rosetta_2027V0.36_all.deb", "sha256": "c" * 64, "groesse": 999})
vgood = ru.make_manifest(d, "2027V0.36", VFILES, {"de": "Neu", "en": "New"}, None, "2027-02-01").encode()
for installed in ("2027-01-01.1", "2027.01.01.1", "2026-12-20.1", "2099.12.31.999", "2027V0.35", "2026V9.9"):
    o = ru.check_manifest(vgood, KEY, installed, "linux")
    check(o and o["version"] == "2027V0.36", "Name-Version wird angeboten, installiert ist " + installed)
check(o["url"] == "https://github.com/aigambitkg/Rosetta/releases/download/v2027V0.36/rosetta_2027V0.36_all.deb", "Download aus dem Release mit Name-Tag")
for installed in ("2027V0.36", "2027V0.37", "2027V1.0", "2028V0.1"):
    check(ru.check_manifest(vgood, KEY, installed, "mac") is None, "kein Zurückdrehen von " + installed)
check(ru.check_manifest(good, KEY, "2026V0.1", "linux") is None, "Datumsversion ersetzt nie eine Name-Version")
bridge = ru.make_manifest(d, "2027.01.01.1", files).encode()
check(ru.check_manifest(bridge, KEY, "2026-12-20.1", "windows")["version"] == "2027.01.01.1", "Brücke: 2026.12.20.1 bekommt 2027.01.01.1")
for a, b in (("2027V0.36", "2027V0.35"), ("2027V0.100", "2027V0.99"), ("2027V1.0", "2027V0.999"), ("2028V0.1", "2027V9.9"),
             ("2027V0.1", "2099.12.31.999"), ("v2027V0.36", "2027V0.35"), ("2027.01.01.1", "2026-12-20.1"), ("2027.01.01.2", "2027-01-01.1")):
    check(ru.newer(a, b) and not ru.newer(b, a), f"{a} ist neuer als {b}")
check(not ru.newer("2027V0.35", "2027V0.35") and not ru.newer("", "2026-12-20.1"), "gleich oder leer ist nicht neuer")
for bad in ("2027V0", "2027v0.36", "27V0.36", "2027V0.36.1", "2027V0.3666", "2027V-1.2", "2027V0.36 ", "V0.36", "2027.V0.36", "2027V0.36\n", "2027.01.01.1\n"):
    refused(lambda: ru.check_manifest(ru.make_manifest(d, bad, VFILES).encode(), KEY, "2026.12.05.1", "linux"), "keine gültige Version")
# dieselben zwei Schreibweisen stehen in der Windows- und der Mac-App
PAT = r"^(?:[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,3}|[0-9]{4}V[0-9]{1,3}\.[0-9]{1,3})"   # in den Apps folgt \z: kein Zeilenende am Schluss
for rel in ("windows/app/Update.cs", "app/Update.swift"):
    with open(os.path.join(REPO, rel), encoding="utf-8") as fh:
        check(PAT + "\\z" in fh.read(), "Versionsmuster fehlt in " + rel)
for v in ("2027.01.01.1", "2026.12.6.1", "2027V0.36", "2027V12.345"):
    check(bool(re.fullmatch(PAT, v)) and bool(ru.VERSION_RE.match(v)), "beide Muster nehmen an: " + v)
check(ru.allowed_url("https://github.com/x") and ru.allowed_url("https://objects.githubusercontent.com/y"), "GitHub erlaubt")
for u in ("http://github.com/x", "https://github.com.evil.de/x", "https://evil.de/github.com", "https://user@github.com/x", "https://github.com:8443/x"):
    check(not ru.allowed_url(u), "abgelehnt: " + u)
refused(lambda: ru.fetch_manifest("https://example.com/rosetta-update.json"), "nur von GitHub")

# 5. Laden: Prüfsumme und Größe, bei Abweichung wird die Datei gelöscht
payload = b"rosetta-setup" * 1000


class Fake(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


orig = ru._open
ru._open = lambda url, timeout: Fake(payload)
t = tempfile.mkdtemp()
try:
    target = os.path.join(t, "Rosetta-Setup.exe")
    offer = {"url": "https://github.com/aigambitkg/Rosetta/releases/download/v1/x", "groesse": len(payload),
             "sha256": hashlib.sha256(payload).hexdigest()}
    seen = []
    ru.download(offer, target, seen.append)
    check(open(target, "rb").read() == payload and seen and seen[-1] == 100, "Laden mit Fortschritt und richtiger Prüfsumme")
    refused(lambda: ru.download(dict(offer, sha256="0" * 64), target), "Prüfsumme stimmt nicht")
    check(not os.path.exists(target), "falsche Datei wird gelöscht")
    refused(lambda: ru.download(dict(offer, groesse=len(payload) - 1), target), "größer als angekündigt")
    check(not os.path.exists(target), "zu große Datei wird gelöscht")
finally:
    ru._open = orig
    shutil.rmtree(t)

# 6. Eingebauter Schlüssel: Linux, Mac und Windows tragen denselben (oder alle keinen)
def embedded(rel, pattern):
    m = re.search(pattern, open(os.path.join(REPO, rel), encoding="utf-8").read(), re.M)
    check(m is not None, "Schlüsselzeile fehlt in " + rel)
    return m.group(1)


keys = {embedded("linux/rosetta_update.py", r'^UPDATE_KEY = "([^"]*)"$'), embedded("app/Update.swift", r'^let updateKey = "([^"]*)"$'),
        embedded("windows/app/Update.cs", r'^\s*static readonly string UpdateKey = "([^"]*)";$')}
pubfile = os.path.join(REPO, "pakete", "update-schluessel.pub")
if os.path.exists(pubfile):
    keys.add(open(pubfile).read().strip())
check(len(keys) == 1, f"eingebaute Update-Schlüssel unterscheiden sich: {keys}")
if ru.UPDATE_KEY:
    ru.public_from_b64(ru.UPDATE_KEY)

print(f"{n} Update-Prüfungen bestanden.")
