/* Laufspur der gespielten App: dieselbe Abmachung wie linux/rosetta_spur.py und lauf_message in linux/rosetta_app.py,
   nur im Speicher statt in Dateien. Ob die drei Programme dasselbe schreiben, prüft tests/spur_faelle.py. */
const crypto = require("crypto");
const FEHLER = "Die Laufspur lässt sich gerade nicht schreiben. Ohne Laufspur führt die App keine KI-Schritte aus. Sag das der Person.";
const TEXT = ["werkzeug", "ziel", "tool", "seite", "modell", "anbieter", "ort", "weg", "ablauf", "aktion", "element", "ergebnis", "urteil", "quelle", "stufe", "frage", "antwort", "fassung", "datei", "grund"];
const ZAHL = ["zeichen", "zeichen_gesendet", "dauer_ms", "entfernt", "versteckt", "texte", "nachrichten", "regeln", "tab", "schritte", "plan", "planschritt", "abgewiesen", "ablaufschritt", "versuch"], JA = ["freigabe", "pseudonym", "inhalte", "planpflicht", "link", "geaendert"], LISTE = ["treffer", "werkzeuge", "quellen", "planschritte", "bedingungen"];
const kennung = v => [...v].map(c => /[A-Za-z0-9._:@/-]/.test(c) ? c : "_").slice(0, 80).join("");
function sauber(d) {
  const out = {};
  Object.entries(d || {}).forEach(([k, v]) => {
    if (TEXT.includes(k) && typeof v === "string" && v) out[k] = kennung(v);
    else if (ZAHL.includes(k) && Number.isInteger(v) && v >= 0 && v < 1e12) out[k] = v;
    else if (JA.includes(k) && typeof v === "boolean") out[k] = v;
    else if (LISTE.includes(k) && Array.isArray(v)) out[k] = v.slice(0, 200).filter(x => typeof x === "string" && x).map(kennung);
  });
  return out;
}
/* o: { melden(line), kaputt() → true while writing fails, stufe() } */
function makeSpur(o) {
  const zeilen = [], inhalte = []; const wege = new Map(); let vorher = "", lauf = null, an = false; const key = crypto.randomBytes(32).toString("base64");
  const schreiben = (l, schritt, phase, art, von, zu, daten) => {
    if (o.kaputt && o.kaputt(art, phase)) throw new Error("spur");
    const kern = JSON.stringify({ v: 1, zeit: new Date().toISOString(), lauf: l.id, schritt, phase, art, von, zu, daten: sauber(daten), vorher });
    vorher = crypto.createHash("sha256").update(kern).digest("hex");
    const z = kern.slice(0, -1) + ',"summe":"' + vorher + '"}'; zeilen.push(z); l.summe = vorher; if (o.melden) o.melden(z);
  };
  const S = {
    FEHLER, zeilen, inhalte, plan: p => { o.plan = p; }, text: () => zeilen.map(z => z + "\n").join(""),
    beginn(d) { const l = { id: "L" + new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15) + "-" + crypto.randomBytes(3).toString("hex"), n: 0, werkzeug: 0, offen: new Map() }; schreiben(l, 0, "start", "lauf", "app", 0, d); return l; },
    aktiv() { return lauf || (lauf = S.beginn({ weg: "chat", quelle: "ohne-anmeldung", planpflicht: o.plan ? o.plan.neu() : false })); },
    offen: () => lauf,
    start(art, d, von) { const l = S.aktiv(), nr = l.n + 1, zu = art === "werkzeug" ? 0 : l.werkzeug; schreiben(l, nr, "start", art, von || "app", zu, d); l.n = nr; l.offen.set(nr, [art, von || "app", zu]); if (art === "werkzeug") l.werkzeug = nr; return nr; },
    ende(nr, d) { const x = lauf.offen.get(nr); if (!x) throw new Error("nicht offen"); schreiben(lauf, nr, "ende", x[0], x[1], x[2], d); lauf.offen.delete(nr); if (lauf.werkzeug === nr) lauf.werkzeug = 0; },
    eintrag(art, d, von) { const l = S.aktiv(), nr = l.n + 1; schreiben(l, nr, "eintrag", art, von || "app", l.werkzeug, d); l.n = nr; return nr; },
    /* the message "lauf" of the page; o.plan (tests/host-spiel.js) holds the plan of the run */
    async nachricht(m) {
      const d = m.daten || {}, w = m.aktion;
      if (w === "lesen") return { ok: true, dateien: zeilen.length ? [{ datei: new Date().toISOString().slice(0, 7) + ".jsonl", inhalt: S.text() }] : [], mcp: o.mcp ? o.mcp() : "", inhalte: { an, moeglich: true, tage: 30 } };
      if (w === "schalter") { an = m.an === true; if (!an) inhalte.length = 0; return { ok: true, inhalte: { an, moeglich: true, tage: 30 } }; }
      if (w === "schluessel") return an ? { ok: true, schluessel: key } : { ok: false };
      if (w === "inhalt") { if (an) inhalte.push(m.zeile); return { ok: an }; }
      if (w === "inhaltLesen") return { ok: true, zeilen: inhalte.filter(z => z.includes(`"lauf":"${m.lauf}"`)) };
      const plan = o.plan;
      try {
        if (w === "wegStart") { const l = S.beginn({ weg: "ablauf-weg", ablauf: d.ablauf, fassung: d.fassung, schritte: d.schritte }); wege.set(l.id, l); return { ok: true, lauf: l.id }; }
        if (w === "weg" || w === "wegEnde") {
          const l = wege.get(m.lauf); if (!l) return { ok: false, error: "Diesen Lauf gibt es nicht (mehr)." };
          if (w === "wegEnde") { schreiben(l, 0, "ende", "lauf", "app", 0, Object.assign({}, d, { schritte: l.n })); wege.delete(l.id); return { ok: true, lauf: l.id, schritte: l.n, summe: l.summe }; }
          if (m.phase === "ende" && l.offen.has(m.schritt)) { schreiben(l, m.schritt, "ende", "weg", "oberflaeche", 0, d); l.offen.delete(m.schritt); return { ok: true }; }
          if (m.phase === "start" || m.phase === "eintrag") { const nr = l.n + 1; schreiben(l, nr, m.phase, "weg", "oberflaeche", 0, d); l.n = nr; if (m.phase === "start") l.offen.set(nr, 1); return { ok: true, schritt: nr }; }
          return { ok: false, error: "Diesen Schritt hat die Oberfläche nicht gemeldet." };
        }
        if (w === "start") { lauf = null; const pflicht = await plan.schalter(); plan.neu(pflicht); lauf = S.beginn({ anbieter: m.provider, ort: m.provider === "lokal" ? "geraet" : "cloud", modell: "testmodell", weg: "chat", stufe: o.stufe(), pseudonym: d.pseudonym === true, inhalte: an, planpflicht: pflicht }); return { ok: true, lauf: lauf.id, planpflicht: pflicht }; }
        if (!lauf || m.lauf !== lauf.id) return { ok: false, error: "Diesen Lauf gibt es nicht (mehr)." };
        if (w === "ende") { const l = lauf, stand = plan.stand(); plan.abgleich(); lauf = null; schreiben(l, 0, "ende", "lauf", "app", 0, Object.assign({}, d, { schritte: l.n })); return { ok: true, lauf: l.id, schritte: l.n, summe: l.summe, plan: stand }; }
        if (w === "schritt" && m.art === "werkzeug") return await plan.werkzeug(d);
        if (w === "plan") return await plan.setzen(d.schritte);
        if (w === "schritt" && m.art === "freigabe") { plan.freigabe(); return { ok: true, schritt: S.start(m.art, d, "oberflaeche") }; }
        if (w === "schrittEnde") { if ((lauf.offen.get(m.schritt) || [])[1] !== "oberflaeche") return { ok: false, error: "Diesen Schritt hat die Oberfläche nicht gemeldet." }; S.ende(m.schritt, Object.assign({}, d, plan.fertig(m.schritt, d.ergebnis === "ok"))); return { ok: true, plan: plan.stand() }; }
        if (w === "eintrag" && m.art === "pruefung") return { ok: true, schritt: S.eintrag("pruefung", d, "oberflaeche") };
      } catch (e) { return { ok: false, error: FEHLER, spur: true }; }
      return { ok: false, error: "Diese Meldung kennt die App nicht." };
    }
  };
  return S;
}
module.exports = { makeSpur, FEHLER };
