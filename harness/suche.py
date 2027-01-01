"""Wissenssuche: fester Suchkern ohne Modell. Gleich in harness/suche.js; tests/suche_faelle.py prüft, dass beide Fassungen
für dieselben Einträge und Anfragen dasselbe liefern. Regeln für Buchstaben und Grenzen stehen in harness/suche.json.
Nur ganze Zahlen, keine Funktionen der Sprache, die sich je Plattform unterscheiden könnten (lower, strip, Unicode-Tabellen).

EN: the fixed search core of the knowledge base, the same as harness/suche.js. No model, integers only."""


class Suche:
    def __init__(self, regeln):
        self.R = regeln
        self.G = regeln["grenzen"]
        self.falt = regeln["falten"]
        self.stop = set(regeln["stoppworte"])
        self.tr = regeln["trenner"]
        self.fassung = regeln["fassung"]

    def trenner(self, cp):
        for a, b in self.tr:
            if a <= cp <= b:
                return True
        return False

    def worte(self, text):
        """Words of a text as [word, from, to]; positions count code points."""
        G, out, cur, von, i = self.G, [], "", 0, 0
        for ch in str(text):
            cp = ord(ch)
            if 0x300 <= cp <= 0x36F:
                if cp == 0x308 and cur and cur[-1] in "aou":
                    cur += "e"
                i += 1
                continue
            if ch in self.falt:
                add = self.falt[ch]
            elif 65 <= cp <= 90:
                add = chr(cp + 32)
            elif 48 <= cp <= 57 or 97 <= cp <= 122:
                add = ch
            elif cp < 0xC0 or self.trenner(cp):
                add = ""
            elif (0x391 <= cp <= 0x3A9 and cp != 0x3A2) or 0x410 <= cp <= 0x42F:
                add = chr(cp + 32)
            elif 0x400 <= cp <= 0x40F:
                add = chr(cp + 80)
            else:
                add = ch
            if add == "":
                if cur:
                    if len(cur) >= G["wort_mindestens"]:
                        out.append([cur[:G["wort_zeichen"]], von, i])
                    cur = ""
            else:
                if not cur:
                    von = i
                cur += add
            i += 1
        if cur and len(cur) >= G["wort_mindestens"]:
            out.append([cur[:G["wort_zeichen"]], von, i])
        return out

    @staticmethod
    def stutzen(s):
        a, b = 0, len(s)
        while a < b and s[a] in " \t\n\r":
            a += 1
        while b > a and s[b - 1] in " \t\n\r":
            b -= 1
        return s[a:b]

    def abschnitte(self, text):
        """Sections of a text: a line "# …" to "###### …" starts one with that title; long ones are cut at blank lines or by length."""
        MAX, out = self.G["abschnitt_zeichen"], []
        state = {"titel": "", "cur": [], "len": 0}

        def flush():
            t = self.stutzen("\n".join(state["cur"]))
            if t:
                out.append({"nr": len(out) + 1, "titel": state["titel"], "text": t})
            state["cur"], state["len"] = [], 0

        for line in str(text).replace("\r\n", "\n").replace("\r", "\n").split("\n"):
            h = 0
            while h < len(line) and h < 7 and line[h] == "#":
                h += 1
            if 1 <= h <= 6 and h < len(line) and line[h] in " \t" and self.stutzen(line[h:]) != "":
                flush()
                state["titel"] = self.stutzen(line[h:])
                continue
            if self.stutzen(line) == "":
                if state["len"] * 5 >= MAX * 3:
                    flush()
                elif state["len"] > 0:
                    state["cur"].append("")
                    state["len"] += 1
                continue
            parts = [line] if len(line) <= MAX else [line[i:i + MAX] for i in range(0, len(line), MAX)]
            for p in parts:
                if state["len"] > 0 and state["len"] + len(p) + 1 > MAX:
                    flush()
                state["cur"].append(p)
                state["len"] += len(p) + 1
        flush()
        return out

    def vorbereiten(self, e):
        """One entry {id, titel, text} made ready for searching."""
        ab = []
        for a in self.abschnitte(e.get("text") or ""):
            w = self.worte(a["text"])
            z = {}
            for x in w:
                z[x[0]] = z.get(x[0], 0) + 1
            ab.append({"nr": a["nr"], "titel": a["titel"], "text": a["text"], "w": w, "n": len(w), "z": z, "tw": [x[0] for x in self.worte(a["titel"])]})
        return {"id": str(e["id"]), "titel": str(e.get("titel") or ""), "tt": [x[0] for x in self.worte(e.get("titel") or "")], "ab": ab}

    def anfrage(self, text):
        alle = []
        for w in self.worte(text):
            if w[0] not in alle:
                alle.append(w[0])
        q = [w for w in alle if w not in self.stop] or alle
        return q[:self.G["anfrage_worte"]]

    def trifft(self, wort, q):
        if wort == q:
            return 2
        return 1 if len(q) >= self.G["teil_ab"] and len(wort) > len(q) and q in wort else 0

    def suchen(self, liste, text, limit=0):
        G, q = self.G, self.anfrage(text)
        res = {"fassung": self.fassung, "worte": q, "abschnitte": 0, "treffer": []}
        N = sum(len(e["ab"]) for e in liste)
        total = sum(a["n"] for e in liste for a in e["ab"])
        res["abschnitte"] = N
        if not q or not N:
            return res
        avg, df, rows = max(1, total // N), [0] * len(q), []
        for e in liste:
            for a in e["ab"]:
                tf, ti, found = [], [], False
                for k, qk in enumerate(q):
                    t2 = 0
                    for w, c in a["z"].items():
                        t2 += self.trifft(w, qk) * c
                    tk, te = 0, 0
                    for w in a["tw"]:
                        tk = max(tk, self.trifft(w, qk))
                    for w in e["tt"]:
                        te = max(te, self.trifft(w, qk))
                    if t2 or tk or (te and a["nr"] == 1):
                        found = True
                    tf.append(t2)
                    ti.append(max(te, tk))
                # the title of the entry alone makes only its first section a hit
                if found:
                    for k in range(len(q)):
                        if tf[k] or ti[k]:
                            df[k] += 1
                    rows.append({"e": e, "a": a, "tf": tf, "ti": ti})
        idf = [max(1, (((N + 1) * 16) // (d + 1)).bit_length() - 4) for d in df]
        for r in rows:
            p, m, ws = 0, 0, []
            for k, qk in enumerate(q):
                t2, tk = r["tf"][k], r["ti"][k]
                if not t2 and not tk:
                    continue
                m += 1
                part = (1000 * t2 * 22 * avg) // (t2 * 10 * avg + 6 * avg + 18 * r["a"]["n"]) if t2 else 0
                p += idf[k] * (part + (G["titel_genau"] if tk == 2 else G["titel_teil"] if tk == 1 else 0))
                ws.append([qk, "genau" if tk == 2 or qk in r["a"]["z"] else "teil"])
            r["p"], r["m"], r["ws"] = p, m, ws
        rows.sort(key=lambda r: (-r["m"], -r["p"], r["e"]["id"], r["a"]["nr"]))
        for r in rows[:limit if limit > 0 else G["treffer"]]:
            a = r["a"]
            hit = lambda w: any(self.trifft(w, x) for x in q)
            first = next((w[1] for w in a["w"] if hit(w[0])), -1)
            text_a = a["text"]
            start = 0 if first < 0 else max(0, first - G["ausschnitt_vorlauf"])
            end = min(len(text_a), start + G["ausschnitt"])
            off = 1 if start > 0 else 0
            mid = "".join(" " if c in "\n\r\t" else c for c in text_a[start:end])
            marken = [[w[1] - start + off, w[2] - start + off] for w in a["w"] if w[1] >= start and w[2] <= end and hit(w[0])]
            res["treffer"].append({"id": r["e"]["id"], "nr": a["nr"], "titel": a["titel"], "punkte": r["p"], "alle": r["m"] == len(q), "worte": r["ws"],
                                   "ausschnitt": ("\u2026" if start > 0 else "") + mid + ("\u2026" if end < len(text_a) else ""), "marken": marken})
        return res
