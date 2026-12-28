"""Laufspur der KI (Harness Schritt 3 A): jeder Schritt eines KI-Laufs wird eine Zeile in laufspur/<Jahr>-<Monat>.jsonl.
Die App schreibt die Spur, nicht die Oberfläche. Vorbild für app/Spur.swift und windows/app/Spur.cs; alle drei prüft
tests/spur_faelle.py mit denselben Fällen.

Eine Zeile:
  {"v":1,"zeit":…,"lauf":"L20261224-120501-3fa9","schritt":3,"phase":"start|ende|eintrag","art":"lauf|modell|pruefung|werkzeug|tab|freigabe|plan|weg",
   "von":"app|oberflaeche","zu":2,"daten":{…},"vorher":"<summe der vorigen Zeile>","summe":"<SHA-256 der Zeile ohne dieses Feld>"}
- Jeder Schritt steht zweimal da: vor dem Start und mit dem Ergebnis. Ohne "ende" ist er abgebrochen. Prüfungen sind sofort
  fertig und haben nur eine Zeile ("eintrag").
- "zu" nennt den Werkzeug-Schritt, zu dem eine Aktion der App gehört (0: zu keinem).
- "weg" ist ein Schritt eines Ablaufs mit mehreren Wegen (Harness Schritt 3 C); so ein Ablauf ist ein eigener Lauf.
- "daten" trägt nur Felder aus FELDER_*, Texte werden auf Kennungen gekürzt. Inhalte stehen nie in der Spur.
- Lässt sich eine Zeile nicht schreiben, gibt es SpurFehler; wer schreibt, hält dann an."""
import hashlib
import json
import os
import re
import threading
from datetime import datetime, timedelta, timezone

ORDNER = "laufspur"
MONATE = (3, 6, 12, 24, 36)
TAGE_INHALTE = 30
DATEI_RE = re.compile(r"^[0-9]{4}-[0-9]{2}\.jsonl\Z")
INHALT_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}\.jsonl\Z")
INHALT_ZEILE_RE = re.compile(r'\{"lauf":"L[0-9]{8}-[0-9]{6}-[0-9a-f]{6}","schritt":[0-9]{1,6},"was":"[a-z]{1,20}","iv":"[A-Za-z0-9+/=]{16}","ct":"[A-Za-z0-9+/=]+"\}')
ZEILE_RE = re.compile(r'^(\{.*),"summe":"([0-9a-f]{64})"\}$')
FELDER_TEXT = ("werkzeug", "ziel", "tool", "seite", "modell", "anbieter", "ort", "weg", "ablauf", "aktion", "element", "ergebnis",
               "urteil", "quelle", "stufe", "frage", "antwort", "fassung", "datei", "grund")
FELDER_ZAHL = ("zeichen", "zeichen_gesendet", "dauer_ms", "entfernt", "versteckt", "texte", "nachrichten", "regeln", "tab", "schritte", "plan", "planschritt", "abgewiesen", "ablaufschritt", "versuch")
FELDER_JA = ("freigabe", "pseudonym", "inhalte", "planpflicht", "link", "geaendert")
FELDER_LISTE = ("treffer", "werkzeuge", "quellen", "planschritte", "bedingungen")
FEHLER = "Die Laufspur lässt sich gerade nicht schreiben. Ohne Laufspur führt die App keine KI-Schritte aus. Sag das der Person."


class SpurFehler(Exception):
    pass


def kennung(v):
    return re.sub(r"[^A-Za-z0-9._:@/-]", "_", v)[:80]


def sauber(daten):
    """Only known fields, and texts only as identifiers: nothing a page or a model wrote can end up in the trace as content."""
    out, daten = {}, daten or {}
    for k in FELDER_TEXT + FELDER_ZAHL + FELDER_JA + FELDER_LISTE:   # fixed order: all three programs write the same bytes
        v = daten.get(k)
        if k in FELDER_TEXT and isinstance(v, str) and v:
            out[k] = kennung(v)
        elif k in FELDER_ZAHL and isinstance(v, int) and not isinstance(v, bool) and 0 <= v < 10 ** 12:
            out[k] = v
        elif k in FELDER_JA and isinstance(v, bool):
            out[k] = v
        elif k in FELDER_LISTE and isinstance(v, list):
            out[k] = [kennung(x) for x in v[:200] if isinstance(x, str) and x]
    return out


class Spur:
    def __init__(self, datenordner, melden=None):
        self.ordner = os.path.join(datenordner, ORDNER)
        self.melden = melden   # called with every written line, for the live view
        self.sperre = threading.Lock()
        self.jetzt = lambda: datetime.now(timezone.utc)   # both replaced only by tests
        self.zufall = lambda: os.urandom(3).hex()

    # ----- files -----
    def dateien(self):
        try:
            return sorted(n for n in os.listdir(self.ordner) if DATEI_RE.match(n))
        except OSError:
            return []

    def letzte(self):
        """(checksum of the last complete line, does the newest file end in the middle of a line?)"""
        offen = False
        for nr, n in enumerate(reversed(self.dateien())):
            with open(os.path.join(self.ordner, n), "rb") as fh:
                fh.seek(0, os.SEEK_END)
                size = fh.tell()
                fh.seek(max(0, size - 65536))
                ende = fh.read()
            if nr == 0:
                offen = bool(ende) and not ende.endswith(b"\n")
            for z in reversed(ende.decode("utf-8", "replace").split("\n")):
                m = ZEILE_RE.match(z)
                if m:
                    return m.group(2), offen
        return "", offen

    def schreiben(self, lauf, schritt, phase, art, von, zu, daten):
        jetzt = self.jetzt()
        with self.sperre:
            try:
                os.makedirs(self.ordner, exist_ok=True)
                vorher, offen = self.letzte()
                kern = json.dumps({"v": 1, "zeit": jetzt.strftime("%Y-%m-%dT%H:%M:%S.") + "%03dZ" % (jetzt.microsecond // 1000), "lauf": lauf["id"],
                                   "schritt": schritt, "phase": phase, "art": art, "von": von, "zu": zu, "daten": sauber(daten), "vorher": vorher},
                                  ensure_ascii=False, separators=(",", ":"))
                summe = hashlib.sha256(kern.encode("utf-8")).hexdigest()
                zeile = kern[:-1] + ',"summe":"' + summe + '"}'
                with open(os.path.join(self.ordner, jetzt.strftime("%Y-%m") + ".jsonl"), "a", encoding="utf-8", newline="\n") as fh:
                    fh.write(("\n" if offen else "") + zeile + "\n")
            except (OSError, ValueError) as e:
                raise SpurFehler(str(e)[:120]) from e
        if self.melden:
            self.melden(zeile)
        return summe

    # ----- a run -----
    def beginn(self, daten):
        lauf = {"id": "L" + self.jetzt().strftime("%Y%m%d-%H%M%S-") + self.zufall(), "n": 0, "werkzeug": 0, "offen": {}, "summe": ""}
        lauf["summe"] = self.schreiben(lauf, 0, "start", "lauf", "app", 0, daten)
        return lauf

    def start(self, lauf, art, daten, von="app"):
        """Notes a step before it happens and returns its number."""
        nr = lauf["n"] + 1
        zu = 0 if art == "werkzeug" else lauf["werkzeug"]
        lauf["summe"] = self.schreiben(lauf, nr, "start", art, von, zu, daten)
        lauf["n"] = nr
        lauf["offen"][nr] = (art, von, zu)
        if art == "werkzeug":
            lauf["werkzeug"] = nr
        return nr

    def ende(self, lauf, nr, daten):
        """The result of a step that was started. Each step ends once."""
        if nr not in lauf["offen"]:
            raise SpurFehler("Schritt %s ist nicht offen" % nr)
        art, von, zu = lauf["offen"][nr]
        lauf["summe"] = self.schreiben(lauf, nr, "ende", art, von, zu, daten)
        del lauf["offen"][nr]
        if lauf["werkzeug"] == nr:
            lauf["werkzeug"] = 0

    def eintrag(self, lauf, art, daten, von="app"):
        nr = lauf["n"] + 1
        lauf["summe"] = self.schreiben(lauf, nr, "eintrag", art, von, lauf["werkzeug"], daten)
        lauf["n"] = nr
        return nr

    def schluss(self, lauf, daten):
        lauf["summe"] = self.schreiben(lauf, 0, "ende", "lauf", "app", 0, dict(daten or {}, schritte=lauf["n"]))
        return {"lauf": lauf["id"], "schritte": lauf["n"], "summe": lauf["summe"]}

    # ----- retention -----
    def aufraeumen(self, monate):
        """Removes whole months after the retention period. The current month and the ones before it within the period stay."""
        monate = monate if monate in MONATE else 12
        jetzt = self.jetzt()
        grenze = jetzt.year * 12 + jetzt.month - 1 - monate
        weg = []
        for n in self.dateien():
            if int(n[:4]) * 12 + int(n[5:7]) - 1 < grenze:
                try:
                    os.remove(os.path.join(self.ordner, n))
                    weg.append(n)
                except OSError:
                    pass
        return weg


class Inhalte:
    """Contents of the runs, only while the person switched them on. The page encrypts (AES-256-GCM), this keeps the lines on
    this computer, outside the data folder, and deletes them after 30 days."""

    def __init__(self, ordner):
        self.ordner = ordner
        self.jetzt = lambda: datetime.now(timezone.utc)

    def dateien(self):
        try:
            return sorted(n for n in os.listdir(self.ordner) if INHALT_RE.match(n))
        except OSError:
            return []

    def anhaengen(self, zeile):
        """Takes only encrypted lines: run, step, kind, nonce and ciphertext."""
        if len(zeile) > 2000000 or not INHALT_ZEILE_RE.fullmatch(zeile):
            return False
        self.aufraeumen()
        try:
            os.makedirs(self.ordner, mode=0o700, exist_ok=True)
            p = os.path.join(self.ordner, self.jetzt().strftime("%Y-%m-%d") + ".jsonl")
            with os.fdopen(os.open(p, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), "a", encoding="utf-8", newline="\n") as fh:
                fh.write(zeile + "\n")
            return True
        except OSError:
            return False

    def lesen(self, lauf):
        """The encrypted lines of one run."""
        out, marke = [], '"lauf":"' + lauf + '"'
        for n in self.dateien():
            try:
                with open(os.path.join(self.ordner, n), encoding="utf-8") as fh:
                    out += [z.rstrip("\n") for z in fh if marke in z]
            except OSError:
                pass
        return out

    def aufraeumen(self, alles=False):
        grenze = (self.jetzt() - timedelta(days=TAGE_INHALTE)).strftime("%Y-%m-%d")
        ok = True
        for n in self.dateien():
            if alles or n[:10] < grenze:
                try:
                    os.remove(os.path.join(self.ordner, n))
                except OSError:
                    ok = False
        return ok
