/* Plan mit Freigabe für die gespielte App (tests/host-spiel.js), gleich im Ergebnis mit linux/rosetta_plan.py.
   Texte und Listen kommen aus der Python-Datei; dass die Regeln gleich sind, prüft tests/plan_faelle.py. */
const fs = require("fs");
const path = require("path");
const PY = fs.readFileSync(path.join(__dirname, "..", "linux", "rosetta_plan.py"), "utf8");
const tupel = n => [...new RegExp("^" + n + " = \\(([^)]*)\\)", "m").exec(PY)[1].matchAll(/"([a-z_]+)"/g)].map(m => m[1]);
const WIRKUNG = tupel("WIRKUNG"), LESEND = tupel("LESEND");
const GRUND = Object.fromEntries([.../^GRUND = \{([^]*?)^\}/m.exec(PY)[1].matchAll(/^ {4}"([a-z-]+)": "(.*)",$/gm)].map(m => [m[1], m[2]]));
const GRENZEN = Object.fromEntries([.../^GRENZEN = \{(.*)\}$/m.exec(PY)[1].matchAll(/"([a-z]+)": (\d+)/g)].map(m => [m[1], Number(m[2])]));
const imTab = w => w.startsWith("tab_");

function makePlan(pflicht) {
  const zahl = { modell: 0, werkzeug: 0, freigabe: 0 }, grenzen = Object.assign({}, GRENZEN); let pos = 0;
  const passt = (s, w, o) => s.werkzeug === w && s.ort === o;
  const wirkend = () => P.schritte.filter(s => WIRKUNG.includes(s.werkzeug));
  const wahl = (w, o) => { const e = wirkend(), j = e[pos]; if (!j) return -1;
    if (passt(j, w, o) && j.getan + j.offen < j.hoechstens) return pos;
    return e[pos + 1] && j.getan + j.frei > 0 && !j.offen && passt(e[pos + 1], w, o) ? pos + 1 : -1; };
  const nein = g => { P.abgewiesen++; return [0, g]; };
  const P = {
    pflicht, zahl, nein, nummer: 0, schritte: [], abgewiesen: 0,
    lesen(l) {
      if (P.schritte.some(s => s.offen)) return [[], "Ein Schritt des alten Plans läuft noch."];
      if (!Array.isArray(l) || l.length < 1 || l.length > 30) return [[], "Ein Plan hat 1 bis 30 Schritte."];
      const out = [];
      for (const [i, x] of l.entries()) { const s = x && typeof x === "object" ? x : {};
        if (!WIRKUNG.concat(LESEND).includes(s.werkzeug)) return [[], `Schritt ${i + 1} nennt kein bekanntes Werkzeug.`];
        if (imTab(s.werkzeug) && !(typeof s.ort === "string" && s.ort.length >= 3 && /^[th]:/.test(s.ort))) return [[], `Schritt ${i + 1} nennt kein Tool und keine Adresse.`];
        out.push({ nr: i + 1, werkzeug: s.werkzeug, ort: imTab(s.werkzeug) ? s.ort : "", hoechstens: Number.isInteger(s.hoechstens) && s.hoechstens >= 1 && s.hoechstens <= 20 ? s.hoechstens : 1, halt: s.halt === true, getan: 0, frei: 0, offen: 0 }); }
      return [out, ""];
    },
    setzen(s) { P.schritte = s; pos = 0; P.nummer++; },
    liste: () => P.schritte.map(s => `${s.nr}:${s.werkzeug}:${s.hoechstens}${s.halt ? ":halt" : ""}:${s.ort || "-"}`),
    abgleich: () => P.schritte.map(s => `${s.nr}:${s.getan}:${s.hoechstens}:${s.frei}`),
    erfuellt: () => wirkend().every(s => s.getan + s.frei > 0),
    vorab(w) { if (!pflicht || !["tab_tippen", "tab_auswaehlen"].includes(w)) return ""; if (!P.nummer) return nein("kein-plan")[1]; return P.schritte.some(s => s.werkzeug === w || (w === "tab_tippen" && s.werkzeug === "tab_absenden")) ? "" : nein("nicht-im-plan")[1]; },
    nehmen(w, o) {
      if (!pflicht) return [0, ""]; if (!P.nummer) return nein("kein-plan");
      const i = wahl(w, o); if (i >= 0) { pos = i; const s = wirkend()[i]; s.offen++; return [s.nr, ""]; }
      const p = wirkend().filter(s => passt(s, w, o)); return nein(!p.length ? "nicht-im-plan" : p.every(s => s.getan + s.offen >= s.hoechstens) ? "aufgebraucht" : "reihenfolge");
    },
    frei(w, o) {
      if (!pflicht || !P.nummer) return [0, ""];
      if (imTab(w)) { if (!P.schritte.some(s => s.ort === o)) return nein("anderer-ort"); }
      else if (!P.schritte.some(s => s.werkzeug === w) && !(w === "tabs_auflisten" && P.schritte.some(s => imTab(s.werkzeug)))) return nein("nicht-im-plan");
      let s; if (WIRKUNG.includes(w)) { const i = wahl(w, o); if (i < 0) return [0, ""]; pos = i; s = wirkend()[i]; } else s = P.schritte.find(x => passt(x, w, o));
      if (!s) return [0, ""]; s.frei++; return [s.nr, ""];
    },
    fertig(nr, ok) { P.schritte.forEach(s => { if (s.nr === nr && s.offen) { s.offen--; if (ok) s.getan++; } }); },
    halt: nr => P.schritte.some(s => s.nr === nr && s.halt),
    haltWeiter(nr) { P.schritte.forEach(s => { if (s.nr === nr) s.halt = false; }); },
    zaehlen(a) { zahl[a]++; },
    grenze: min => ["modell", "werkzeug", "freigabe"].find(a => zahl[a] >= grenzen[a]) || (min >= grenzen.minuten ? "minuten" : ""),
    verlaengern(a, min) { grenzen[a] = (a === "minuten" ? min : zahl[a]) + GRENZEN[a]; }
  };
  return P;
}
module.exports = { makePlan, GRUND, WIRKUNG, LESEND, GRENZEN };

/* only for tests/plan_faelle.py: node plan-spiel.js <cases> <results> */
if (require.main === module) {
  const out = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map(fall => { const p = makePlan(fall.pflicht); return fall.ops.map(([op, a, b]) => {
    switch (op) {
      case "plan": { const [s, e] = p.lesen(a); if (e) return e; p.setzen(s); return p.liste().join(" "); }
      case "vorab": return p.vorab(a);
      case "nehmen": return p.nehmen(a, b).join("|");
      case "frei": return p.frei(a, b).join("|");
      case "fertig": p.fertig(a, b); return "";
      case "halt": return p.halt(a) ? "ja" : "nein";
      case "weiter": p.haltWeiter(a); return "";
      case "zaehlen": for (let i = 0; i < b; i++) p.zaehlen(a); return "";
      case "grenze": return p.grenze(a);
      case "verlaengern": p.verlaengern(a, b); return "";
      default: return `${p.nummer} ${p.abgewiesen} ${p.erfuellt() ? "erfuellt" : "offen"} ${p.abgleich().join(" ")}`;
    } }); });
  fs.writeFileSync(process.argv[3], JSON.stringify({ aus: out, grund: GRUND }));
}
