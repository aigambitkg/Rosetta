/* Seite von tests/wege_faelle.py: rechnet jeden Fall mit dem Kern der Oberfläche und führt gültige Abläufe wirklich aus
   (Klick für Klick, mit Laufspur der gespielten App). Eingabe und Ausgabe als JSON-Datei. */
const fs = require("fs");
const { close } = require("./harness");
const { app } = require("./tabschutz.test.js");
(async () => {
  const t0 = Date.now(), cases = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), p = await app("de", {});
  const out = await p.run(async cases => {
    const wait = async (f, n) => { for (let i = 0; i < (n || 500); i++) { if (f()) return true; await new Promise(r => setTimeout(r, 1)); } return false; };
    const res = [];
    for (const [nr, c] of cases.entries()) {
      const f = normFlow(Object.assign({ id: "w" + nr }, c.ablauf)), vals = {}, choices = {}, fails = {};
      Object.entries(c.werte).forEach(([k, v]) => { vals[normKey(k)] = v; });
      Object.entries(c.entscheidungen).forEach(([k, v]) => { choices[normKey(k)] = v; });
      c.fehler.forEach(k => { fails[normKey(k)] = true; });
      const issues = flowIssues(state, f).map(x => (x.step >= 0 ? `Schritt ${x.step + 1}: ` : "") + x.text);
      const r = { issues, rund: flowToJson(normFlow(JSON.parse(flowToJson(f)))) === flowToJson(f), schritte: resolveFlow(state, f, vals, new Date(2026, 11, 27), null, { choices, fails }).map(a => ({ weg: a.weg, tests: a.tests, wahl: a.choice || "", fehl: !!a.failed, text: a.kind === "oeffnen" ? a.url : a.text })) };
      if (c.lauf && !issues.length) {
        state.flows = [f]; toast = () => {};
        const said = openRun(f, { vals: c.werte }); r.start = said;
        if (!said) {
          if (run.phase === "form") $("#runGo").click();
          await wait(() => run.phase !== "form"); const lauf = run.spur && run.spur.lauf, zeigt = [];
          for (let guard = 0; guard < 200 && run.phase === "run" && run.cur < run.actions.length; guard++) {
            if (!(await wait(() => run.phase !== "run" || !run.busy && $("#runNext") && run.actions[run.cur] && run.actions[run.cur].weg === "ja"))) break;
            if (run.phase !== "run") break;
            const at = run.cur, a = run.actions[at], tries = run.tries[a.id] || 0;
            if (!zeigt.includes(at)) zeigt.push(at);
            if (a.kind === "entscheidung") { const el = $("#runBody").querySelector(`[data-wahl="${at}:${a.answers.indexOf(c.entscheidungen[a.result])}"]`); el.click(); $("#runNext").click(); }
            else if (a.onFail && fails[normKey(a.onFail.name)]) $("#runFail").click();
            else { $("#runBody").querySelectorAll("[data-chk]").forEach(x => { if (!x.checked && !x.disabled) x.click(); }); $("#runNext").click(); }
            if (!(await wait(() => run.phase !== "run" || run.cur !== at || (run.tries[a.id] || 0) !== tries))) break;
          }
          await wait(() => run.phase === "done" && (!run.spur || run.spur.fest));
          r.lauf = { ende: run.phase, weg: run.actions.map((a, i) => run.done.has(i) || run.failed.has(a.id) ? i + 1 : 0).filter(Boolean), nummer: lauf };
          $("#runDlg").close(); await wait(() => !$("#runDlg").open);
        }
      }
      res.push(r);
    }
    return res;
  }, cases);
  if (process.env.ZEIT) console.log("Ausgeführt nach", Date.now() - t0, "ms");
  const sp = await p.run(t => { const s = spurLesen([{ datei: "2026-12.jsonl", inhalt: t }]); return { fehler: s.fehler, laeufe: s.laeufe.map(r => ({ lauf: r.lauf, art: r.start.daten.weg, luecken: r.luecken, ende: r.ende && r.ende.daten.ergebnis, weg: r.schritte.map(spurD).filter(d => ["ok", "anderer-weg"].includes(d.ergebnis)).map(d => d.ablaufschritt) })) }; }, p.host.spur.text());
  fs.writeFileSync(process.argv[3], JSON.stringify({ faelle: out, spur: sp, errors: p.errors }));
  await close();
})().catch(e => { console.error(e); process.exit(2); });
