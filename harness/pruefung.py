# Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
# Dieselbe Logik liegt in harness/pruefung.js, pruefung.cs und pruefung.swift; alle lesen harness/regeln.json und
# müssen bei tests/harness/faelle.json dasselbe Ergebnis liefern.
class Pruefung:
    RANG = {"frei": 0, "markiert": 1, "gestoppt": 2}

    def __init__(self, regeln):
        import re
        self.R, self.G = regeln, regeln["grenzen"]
        self.cache = {}
        self.muster = [(m, re.compile(m["re"], re.I if "i" in m.get("flags", "") else 0)) for m in regeln["muster"]]
        self.fassung = regeln["fassung"]

    @staticmethod
    def _in(cp, ranges):
        for a, b in ranges:
            if a <= cp <= b:
                return True
        return False

    def _fold(self, cp):
        if cp < 128:
            if 65 <= cp <= 90:
                return chr(cp + 32)
            if 97 <= cp <= 122 or 48 <= cp <= 57:
                return chr(cp)
            return " "
        v = self.cache.get(cp)
        if v is not None:
            return v
        import unicodedata
        ch, same = chr(cp), self.R["gleich"]
        if ch in same:
            v = same[ch]
        else:
            v = ""
            for c in unicodedata.normalize("NFKD", ch):
                p = ord(c)
                if self._in(p, self.R["akzente"]):
                    continue
                v += self._fold(p) if p < 128 else same.get(c, " ")
        self.cache[cp] = v
        return v

    def _clean(self, s):
        R, out, n, tags, in_tag = self.R, [], 0, 0, False
        for ch in s:
            cp = ord(ch)
            if self._in(cp, R["marken_zeichen"]):
                tags += 1
                if not in_tag:
                    out.append(R["marken"]["versteckt"])
                    in_tag = True
                continue
            in_tag = False
            if self._in(cp, R["unsichtbar"]) or self._in(cp, R["zusatz_zeichen"]):
                n += 1
            elif self._in(cp, R["still"]) or 0xD800 <= cp <= 0xDFFF:
                pass
            else:
                out.append(ch)
        return "".join(out), n, tags

    def _views(self, s):
        a, a_s, a_e = [], [], []
        for i, ch in enumerate(s):
            for c in self._fold(ord(ch)):
                if c == " " and (not a or a[-1] == " "):
                    continue
                a.append(c)
                a_s.append(i)
                a_e.append(i + 1)
        b, b_s, b_e = [], [], []
        digits = self.R["ziffern"]
        for k, c in enumerate(a):
            if c == " ":
                continue
            b.append(digits.get(c, c))
            b_s.append(a_s[k])
            b_e.append(a_e[k])
        return {"normal": ("".join(a), a_s, a_e), "kompakt": ("".join(b), b_s, b_e)}

    def falten(self, s):
        return self._views(self._clean(str(s))[0])["normal"][0]

    def pruefen(self, text, quelle, cloud=False):
        """quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte)."""
        text = text if isinstance(text, str) else ("" if text is None else str(text))
        fremd, G, R = quelle != "person", self.G, self.R
        res = {"urteil": "frei", "treffer": [], "text": text, "entfernt": 0, "versteckt": 0}

        def hit(mid, art, u):
            if not any(t["id"] == mid for t in res["treffer"]):
                res["treffer"].append({"id": mid, "art": art})
            if self.RANG[u] > self.RANG[res["urteil"]]:
                res["urteil"] = u
        limit = G["fremd_zeichen"] if fremd else G["person_zeichen"]
        if not fremd and len(text) > limit:
            hit("zu-lang", "groesse", "gestoppt")
            return res
        s, n, tags = self._clean(text)
        res["versteckt"] = n + tags
        if tags:
            hit("versteckt-marken", "versteckt", "markiert")
        if n >= G["versteckt_ab"]:
            hit("versteckt", "versteckt", "markiert")
        if fremd and len(s) > limit:
            s = s[:limit] + "\n" + R["marken"]["gekuerzt"]
            hit("gekuerzt", "groesse", "frei")
        v, spans, count = self._views(s), [], 0
        key = "fremd" if fremd else "person"
        for m, rx in self.muster:
            u = (cloud and m["urteil"].get(key + "_cloud")) or m["urteil"].get(key) or "frei"
            if u == "frei":
                continue
            view = None if m["sicht"] == "roh" else v[m["sicht"]]
            t = view[0] if view else s
            for x in rx.finditer(t):
                if count >= G["treffer_hoechstens"]:
                    break
                if x.end() == x.start():
                    continue
                count += 1
                hit(m["id"], m["art"], u)
                a = view[1][x.start()] if view else x.start()
                b = view[2][x.end() - 1] if view else x.end()
                if m["art"] in ("injektion", "geheimnis"):
                    spans.append([a, b, m["art"]])
        if fremd and spans:
            wide = []
            for a, b, art in spans:
                i, j = a, b
                if art != "geheimnis":
                    while i > 0 and a - i < G["rand"] and s[i - 1] != "\n":
                        i -= 1
                    while j < len(s) and j - b < G["rand"] and s[j] != "\n":
                        j += 1
                wide.append([i, j, art])
            wide.sort(key=lambda w: (w[0], -w[1]))
            merged = []
            for w in wide:
                if merged and w[0] <= merged[-1][1]:
                    last = merged[-1]
                    if w[1] > last[1]:
                        last[1] = w[1]
                    if w[2] == "injektion":
                        last[2] = "injektion"
                else:
                    merged.append(list(w))
            out, pos = [], 0
            for i, j, art in merged:
                out.append(s[pos:i])
                out.append(R["marken"][art])
                pos = j
            out.append(s[pos:])
            s = "".join(out)
            res["entfernt"] = len(merged)
        res["text"] = s if fremd else text
        return res
