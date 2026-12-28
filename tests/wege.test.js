/* Abläufe mit Entscheidung, Bedingung und Fehlerpfad (Harness Schritt 3 C) in der Oberfläche, mit gespielter App.
   Dass App und MCP-Probelauf immer denselben Weg gehen (Tor C), prüft tests/wege_faelle.py. */
const { test, eq, ok, open } = require("./harness");
const { app } = require("./tabschutz.test.js");
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|wenn|Schritt|Lauf|Ablauf|bitte|Antwort|Bedingung|Entscheidung|Feld|Weg)\b/;
const FLOW = { id: "w-angebot", titel: "Angebot annehmen", felder: [{ name: "Betrag", pflicht: true }, { name: "Kunde", pflicht: true }], schritte: [
  { art: "entscheidung", text: "Nehmen wir das Angebot über {{Betrag}} an?", antworten: ["Annehmen", "Ablehnen"], ergebnis: "Freigabe" },
  { art: "aufgabe", titel: "Zweite Prüfung", text: "Prüfen: {{Kunde}}", wenn: [{ feld: "Betrag", art: "mindestens", wert: "5000" }] },
  { art: "kopieren", titel: "Zusage", text: "Zusage an {{Kunde}}", wenn: [{ feld: "Freigabe", art: "ist", wert: "Annehmen" }], bei_fehler: { wiederholen: 1, dann: "weg", name: "Panne" } },
  { art: "aufgabe", titel: "Absage", text: "Absage an {{Kunde}}", wenn: [{ feld: "Freigabe", art: "ist", wert: "Ablehnen" }] },
  { art: "aufgabe", titel: "Von Hand", text: "Von Hand: {{Kunde}}", wenn: [{ feld: "Panne", art: "ist", wert: "ja" }] }] };
const VALS = { Betrag: "7.500,00", Kunde: "Müller Geheim" };

const setup = (p, f) => p.run(f => { state.flows = [normFlow(f)]; state.tasks = []; commit(); }, f || FLOW);
const idle = p => p.waitForFunction(() => window.__ev("!run.busy"));
/* starts the workflow as a person does and waits for its first open step */
async function start(p, vals) { await p.run(v => { openRun("w-angebot", { vals: v }); $("#runGo").click(); }, vals || VALS); await p.waitForFunction(() => window.__ev("run.phase!=='form'&&!run.busy")); await p.waitForTimeout(20); }
async function choose(p, k) { await p.click(`#runBody [data-wahl]:not([disabled]) >> nth=${k}`); await p.click("#runNext"); await idle(p); await p.waitForTimeout(30); }
async function press(p, sel) { await p.click(sel); await p.waitForTimeout(30); await idle(p); }
const rows = p => p.host.spur.zeilen.map(z => JSON.parse(z));
const steps = p => rows(p).filter(z => z.art === "weg" && z.phase !== "start").map(z => [z.daten.ablaufschritt, z.daten.ergebnis]);
const read = (p, text) => p.run(t => { const s = spurLesen([{ datei: "2026-12.jsonl", inhalt: t }]); return { fehler: s.fehler, anker: spurAnkerPruefen(s), laeufe: s.laeufe.map(r => ({ lauf: r.lauf, luecken: r.luecken, titel: spurTitel(r), stand: spurStand(r)[1], verankert: r.verankert || "", saetze: r.schritte.map(x => { const y = spurSatz(x, r); return y.titel + " | " + y.text; }) })) }; }, text === undefined ? p.host.spur.text() : text);
const tasks = p => p.run(() => state.tasks.map(t => t.text));

module.exports = async function () {
  console.log("\nAbläufe mit Entscheidungen (Harness Schritt 3 C)");

  await test("Entscheidung und Bedingungen: der Weg stimmt, jeder Schritt steht einmal in der Spur, Gründe sind lesbar, Entscheidung steht signiert im Protokoll", async () => {
    const p = await app("de", {}); await setup(p); await start(p);
    eq(await p.run(() => $("#runNext").disabled), true, "ohne Antwort geht es nicht weiter"); eq(await p.run(() => $("#runSkip").disabled), true, "eine Entscheidung lässt sich nicht überspringen");
    await choose(p, 0);
    const mid = await p.run(() => $("#runBody").innerText); ok(/Entschieden: Annehmen/.test(mid), mid);
    eq(await tasks(p), ["Prüfen: Müller Geheim"]);
    await press(p, "#runNext"); await p.waitForFunction(() => window.__ev("run.phase==='done'"));
    eq(steps(p), [[1, "ok"], [2, "ok"], [3, "ok"], [4, "entfallen"], [5, "entfallen"]]); eq(await tasks(p), ["Prüfen: Müller Geheim"]);
    const r = await read(p); eq(r.fehler, []); eq(r.anker, []); eq(r.laeufe.length, 1); const l = r.laeufe[0];
    eq([l.luecken, l.titel, l.stand, l.verankert], [[], "Ablauf: Angebot annehmen", "fertig", "ja"]);
    ok(l.saetze[0].includes("Die Person hat entschieden: „Annehmen“ (Antwort 1)"), l.saetze[0]); ok(l.saetze[3].includes("entfallen. Grund: „Freigabe“ ist „Ablehnen“: trifft nicht zu"), l.saetze[3]);
    ok(l.saetze[1].includes("„Betrag“ ist mindestens „5000“: trifft zu"), l.saetze[1]);
    /* numbers only: no value of a field and no wording */
    const t = p.host.spur.text(); ok(!/Müller|7\.500|5000|Annehmen|Ablehnen|Freigabe|Betrag|Zusage/.test(t), "Inhalt in der Spur");
    const log = await p.log(), e = log.find(x => x.art === "entscheidung"); eq([e.daten.schritt, e.daten.antwort, e.daten.lauf], [1, 1, l.lauf]); ok(e.text.includes("„Annehmen“ gewählt"), e.text);
    const done = log.find(x => x.art === "lauf"); ok(/2 entfallen, 1 Entscheidung/.test(done.text), done.text); eq(done.daten.lauf, l.lauf); eq(log.filter(x => x.art === "ablauf-weg").length, 1);
    eq(p.errors, []);
  });

  await test("Fehlerpfad: so oft wiederholen wie erlaubt, danach der andere Weg; mit „anhalten“ läuft nichts mehr", async () => {
    const p = await app("de", {}); await setup(p); await start(p); await choose(p, 0);
    await press(p, "#runFail"); ok(/Versuch 1 von 2/.test(await p.run(() => $("#runBody").innerText))); eq((await tasks(p)).length, 1);
    await press(p, "#runFail"); await p.waitForFunction(() => window.__ev("run.phase==='done'"));
    eq(steps(p), [[1, "ok"], [2, "ok"], [3, "fehler"], [3, "fehler"], [3, "anderer-weg"], [4, "entfallen"], [5, "ok"]]); ok((await tasks(p)).includes("Von Hand: Müller Geheim"));
    eq((await read(p)).laeufe[0].luecken, []); const note = await p.run(() => { proofNote(); return state.notes[state.notes.length - 1].text; }); ok(/\[ \] Zusage \(hat nicht geklappt\)/.test(note) && /entschieden: Annehmen/.test(note) && /entfallen: „Freigabe“ ist „Ablehnen“ trifft nicht zu/.test(note), note);
    await p.run(() => $("#runDlg").close());
    const stop = JSON.parse(JSON.stringify(FLOW)); stop.schritte[2].bei_fehler = { wiederholen: 0, dann: "anhalten" }; stop.schritte.splice(4, 1, { art: "aufgabe", text: "Danach" });
    await setup(p, stop); p.host.spur.zeilen.length = 0; await start(p); await choose(p, 0); await press(p, "#runFail");
    eq(await p.run(() => run.phase), "stopped"); ok(/Lauf angehalten/.test(await p.run(() => $("#runBody").innerText))); ok(!(await tasks(p)).includes("Danach")); eq(steps(p).pop(), [3, "angehalten"]); eq(rows(p).pop().daten.ergebnis, "fehler");
    eq(p.errors, []);
  });

  await test("Laufspur nicht schreibbar: kein Start; mitten im Lauf hält er an, nichts wirkt, und „Noch einmal versuchen“ macht ohne Lücke weiter", async () => {
    const p = await app("de", {}); await setup(p); p.spurKaputt = () => true;
    await p.run(v => { openRun("w-angebot", { vals: v }); $("#runGo").click(); }, VALS); await p.waitForTimeout(200); eq(await p.run(() => run.phase), "form"); ok(/Laufspur/.test(await p.run(() => $("#toast").textContent)));
    p.spurKaputt = null; await p.run(() => $("#runDlg").close()); await start(p);
    p.spurKaputt = () => true; await choose(p, 1); eq(await tasks(p), [], "ohne Zeile keine Wirkung"); ok(/Der Lauf hält an/.test(await p.run(() => $("#runBody").innerText)));
    p.spurKaputt = null; await press(p, "#wegNochmal"); await p.waitForFunction(() => window.__ev("run.phase==='done'"));
    eq(await tasks(p).then(x => x.sort()), ["Absage an Müller Geheim", "Prüfen: Müller Geheim"]); const r = await read(p); eq(r.fehler, []); eq(r.laeufe.map(l => l.luecken), [[]]);
    eq(p.errors, []);
  });

  await test("Fenster mitten im Lauf geschlossen: Der Lauf endet als angehalten, danach passiert nichts mehr", async () => {
    const p = await app("de", {}); await setup(p); await start(p); await p.run(() => $("#runDlg").close()); await p.waitForTimeout(200);
    eq(await tasks(p), []); const r = await read(p); eq([r.laeufe[0].stand, r.anker], ["von der Person angehalten", []]);
    await start(p); await p.run(() => { $("#runBody").querySelector("[data-wahl]").click(); $("#runNext").click(); $("#runDlg").close(); }); await p.waitForTimeout(300);
    eq(await tasks(p), []); eq((await read(p)).laeufe.map(l => l.stand), ["von der Person angehalten", "von der Person angehalten"]); eq(p.errors, []);
  });

  await test("Nachgerechnet: gelöschter Schritt, falscher Weg und ausgetauschte Entscheidung fallen auf, auch mit neu berechneten Prüfsummen", async () => {
    const p = await app("de", {}); await setup(p); await start(p); await choose(p, 1); await p.waitForFunction(() => window.__ev("run.phase==='done'"));
    const crypto = require("crypto");
    const forge = change => { let prev = "", out = ""; change(rows(p)).forEach(z => { delete z.summe; z.vorher = prev; const k = JSON.stringify(z); prev = crypto.createHash("sha256").update(k).digest("hex"); out += k.slice(0, -1) + ',"summe":"' + prev + '"}\n'; }); return out; };
    eq((await read(p, forge(z => z))).laeufe[0].luecken, []);
    const swapped = await read(p, forge(z => { z.find(x => x.daten.antwort === "2").daten.antwort = "1"; return z; })); eq(swapped.fehler, []); ok(swapped.anker.length === 1 && /signierten Wert/.test(swapped.anker[0])); ok(swapped.laeufe[0].luecken.some(x => /passt nicht zur Entscheidung/.test(x)), JSON.stringify(swapped.laeufe[0].luecken));
    const gone = await read(p, forge(z => { const n = z.find(x => x.daten.ablaufschritt === 2).schritt; return z.filter(x => x.schritt !== n); })); ok(gone.laeufe[0].luecken.some(x => /Zu Schritt 2 des Ablaufs steht nichts da/.test(x)));
    const way = await read(p, forge(z => { z.find(x => x.daten.ergebnis === "entfallen").daten.ergebnis = "ok"; return z; })); ok(way.laeufe[0].luecken.some(x => /anders, als seine Bedingungen/.test(x)));
    /* changed flow: the view no longer claims a wording that did not run */
    await p.run(() => { state.flows[0].steps[0].answers = ["Ja", "Nein"]; }); const l = (await read(p)).laeufe[0]; ok(/entschieden: Antwort 2\./.test(l.saetze[0]) && /Bedingung 1: trifft/.test(l.saetze[1]), l.saetze.slice(0, 2).join("\n")); eq(p.errors, []);
  });

  await test("Schalter aus: solche Abläufe starten nirgends, werden als Datei „aus“ gespeichert, andere laufen wie bisher ohne Spur", async () => {
    const p = await app("de", {}); await setup(p); await p.run(() => { const c = $("#pathsOn"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
    const r = await p.run(async v => { const said = openRun("w-angebot", { vals: v }); const cfg = JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/cockpit.json").content);
      openFlowDlg(""); const tile = !!document.querySelector('#flowDlg [data-add-step="entscheidung"],#flowDlg [data-step-add="entscheidung"]'); $("#flowDlg").close(); return { said, open: $("#runDlg").open, cfg: cfg.entscheidungen, back: filesToState(stateToFiles(state)).state.prefs.flowPaths, tile }; }, VALS);
    ok(/ausgeschaltet/.test(r.said), r.said); eq([r.open, r.cfg, r.back, r.tile], [false, "aus", false, false]); ok(/Aus\./.test((await p.log("einstellung"))[0].text));
    const t = await p.tool("ablauf_starten", { ablauf_id: "w-angebot" }, [true]); ok(/ausgeschaltet/.test(JSON.stringify(t.res)), JSON.stringify(t.res)); eq(await p.run(() => $("#runDlg").open), false);
    p.host.spur.zeilen.length = 0;
    eq(await p.run(() => { state.flows.push(normFlow({ id: "alt", titel: "Alt", schritte: [{ art: "aufgabe", text: "wie bisher" }] })); openRun("alt"); return [run.phase, state.tasks.map(x => x.text)]; }), ["done", ["wie bisher"]]); eq(p.host.spur.zeilen, []); eq(p.errors, []);
  });

  await test("Bearbeiten: Entscheidung, Bedingung und Fehlerpfad anlegen; die Datei steckt in einem Umschlag, den ältere Versionen nicht als Ablauf lesen", async () => {
    const p = await app("de", {}); await p.run(() => { state.flows = []; commit(); openFlowDlg(""); });
    await p.fill("#fTitle", "Freigabe klein");
    await p.click('#flowDlg .step-tile:has-text("Person entscheidet")'); await p.click('#flowDlg .step-tile:has-text("Aufgabe")'); await p.click('#flowDlg .step-tile:has-text("Zwischenablage")');
    await p.fill('#fSteps [data-sp="text"][data-si="0"]', "Passt das?"); await p.fill('#fSteps [data-sp="text"][data-si="1"]', "Ablage"); await p.fill('#fSteps [data-sp="text"][data-si="2"]', "Text");
    await p.click('[data-cond-add="1"]'); await p.waitForSelector('[data-cond="value"][data-si="1"]'); await p.selectOption('[data-cond="value"][data-si="1"]', "Ja");
    await p.selectOption('[data-fail="next"][data-si="2"]', "weg"); await p.click("#fSave"); await p.waitForTimeout(100);
    const f = await p.run(() => { const x = state.flows[0]; return x && { file: JSON.parse(flowToJson(x)), again: flowToJson(normFlow(JSON.parse(flowToJson(x)))) === flowToJson(x), issues: flowIssues(state, x), open: $("#flowDlg").open }; });
    ok(f, "gespeichert"); eq([f.again, f.issues, f.open], [true, [], false]); eq([f.file.format, f.file.titel, f.file.schritte], [2, undefined, undefined]);
    eq(f.file.ablauf.schritte.map(s => [s.art, s.wenn || null, s.bei_fehler || null]), [["entscheidung", null, null], ["aufgabe", [{ feld: "Entscheidung 1", art: "ist", wert: "Ja" }], null], ["kopieren", null, { wiederholen: 1, dann: "weg", name: "Fehler in Schritt 3" }]]);
    ok(/Entscheidungen: 1, Schritte mit Bedingung: 1, Fehlerpfade: 1/.test((await p.log("ablauf-freigegeben"))[0].text)); eq(p.errors, []);
  });

  await test("Probelauf: offene Schritte sagen, wovon sie abhängen; Wege lassen sich durchspielen, ohne Spur und ohne Wirkung", async () => {
    const p = await app("de", {}); await setup(p); await p.run(v => { openRun("w-angebot", { dry: true, vals: v }); $("#runGo").click(); }, VALS); await p.waitForTimeout(50);
    const txt = () => p.run(() => $("#runBody").innerText); ok(/Hängt ab von/.test(await txt()));
    await p.click('#runBody [data-wahl="0:0"]'); let ways = await p.run(() => run.actions.map(a => a.weg)); eq(ways, ["ja", "ja", "ja", "nein", "nein"]);
    await p.click("#runBody [data-dry-fail]"); ways = await p.run(() => run.actions.map(a => a.weg)); eq(ways, ["ja", "ja", "ja", "nein", "ja"]); ok(/Wert: 7\.500,00/.test(await txt()));
    eq(p.host.spur.zeilen, []); eq(await tasks(p), []); eq(p.errors, []);
  });

  await test("Ohne Klick: Bedingungen auf Felder gelten auch dort; erst die Spur, dann die Wirkung; ohne Spur wirkt nichts und es läuft nicht doppelt", async () => {
    const p = await app("de", {}); const F = { id: "auto", titel: "Auto", ohne_klick: true, felder: [{ name: "Art" }], schritte: [{ art: "aufgabe", text: "A", wenn: [{ feld: "Art", art: "ist", wert: "a" }] }, { art: "aufgabe", text: "B", wenn: [{ feld: "Art", art: "ist_nicht", wert: "a" }] }] };
    await p.run(f => { state.flows = [normFlow(f)]; state.tasks = []; state.orders = [{ id: "o1", flowId: "auto", vals: { Art: "a" }, auto: true, from: "ki", at: new Date().toISOString() }]; runHeadless(state.flows[0], { art: "a" }, "ki", "o1"); runHeadless(state.flows[0], { art: "b" }, "hand", ""); }, F);
    await p.waitForTimeout(400); eq((await tasks(p)).sort(), ["A", "B"]); eq(await p.run(() => state.orders.length), 0);
    const r = await read(p); eq(r.laeufe.map(l => [l.luecken, l.stand]), [[[], "fertig"], [[], "fertig"]]); eq(r.anker, []);
    p.spurKaputt = () => true; await p.run(() => { state.tasks = []; runHeadless(state.flows[0], { art: "a" }, "hand", ""); }); await p.waitForTimeout(200);
    eq(await tasks(p), []); eq(await p.run(() => [state.runs[0].result, state.runs[0].errors.length]), ["fehler", 1]);
    eq(await p.run(() => headlessBlockers(normFlow({ titel: "x", schritte: [{ art: "entscheidung", text: "?", antworten: ["a", "b"], ergebnis: "E" }] }))), ["Person entscheidet"]); eq(p.errors, []);
  });

  await test("Pflicht-Regeln: Entfällt die Checkliste auf diesem Weg, fragt der letzte Schritt ihre Regeln trotzdem ab", async () => {
    const p = await app("de", {}); await p.run(() => { state.tools[0].rules = normRules([{ text: "Quelle angeben", required: true }]); });
    const id = await p.run(() => state.tools[0].id);
    const F = { id: "w-angebot", titel: "Regeln", felder: [], schritte: [{ art: "entscheidung", text: "?", antworten: ["Ja", "Nein"], ergebnis: "E" }, { art: "pruefen", toolregeln: id, wenn: [{ feld: "E", art: "ist", wert: "Ja" }] }, { art: "text", text: "x" }] };
    await setup(p, F); const go = async k => { await p.run(() => { openRun("w-angebot"); }); await p.waitForFunction(() => window.__ev("run.phase==='run'&&!run.busy")); await p.waitForTimeout(30); await choose(p, k); return p.run(() => [run.actions.length, run.cur]); };
    eq(await go(1), [4, 3], "Nein: Regel-Schritt am Ende"); await p.click("#runBody [data-chk]"); await press(p, "#runNext"); await p.waitForFunction(() => window.__ev("run.phase==='done'"));
    const r = await read(p); eq(r.laeufe[0].luecken, []); ok(r.laeufe[0].saetze.pop().startsWith("Schritt 4 im Ablauf: Pflicht-Regeln bestätigen")); await p.run(() => $("#runDlg").close()); eq(await go(0), [3, 1], "Ja: Checkliste im Ablauf reicht"); eq(p.errors, []);
  });

  await test("KI-Schritt ohne Antwort zählt als Fehlversuch und führt auf den anderen Weg; eine späte Antwort nach dem Schließen bewirkt nichts", async () => {
    const p = await app("de", {}); const F = { id: "w-angebot", titel: "KI", felder: [], schritte: [{ art: "ki", text: "Fasse zusammen", ergebnis: "Kurz", bei_fehler: { wiederholen: 0, dann: "weg", name: "KI aus" } }, { art: "aufgabe", text: "Von Hand", wenn: [{ feld: "KI aus", art: "ist", wert: "ja" }] }, { art: "aufgabe", text: "{{Kurz}}", wenn: [{ feld: "KI aus", art: "ist", wert: "nein" }] }] };
    await setup(p, F); await p.run(() => { state.prefs.ai.on = true; state.prefs.ai.localModel = "m"; }); eq(await p.run(() => flowIssues(state, state.flows[0])), []);
    const go = async () => { await p.run(() => { openRun("w-angebot"); }); await p.waitForFunction(() => window.__ev("run.phase==='run'&&!run.busy")); await p.waitForTimeout(30); await p.click("#runNext"); return p.run(() => [...aiPending.keys()].pop()); };
    await p.evaluate(i => window.__appAi(i, { error: "Keine Verbindung" }), await go()); await p.waitForFunction(() => window.__ev("run.phase==='done'")); eq(await tasks(p), ["Von Hand"]);
    eq(rows(p).filter(z => z.daten.grund).map(z => z.daten.grund), ["keine-antwort"]); await p.run(() => { $("#runDlg").close(); state.tasks = []; });
    await p.evaluate(i => window.__appAi(i, { text: "Kurzfassung", lauf: { lauf: "L20261227-000000-abcdef", schritte: 1, summe: "x" } }), await go()); await p.waitForFunction(() => window.__ev("run.phase==='done'")); eq(await tasks(p), ["Kurzfassung"]); ok(rows(p).some(z => z.daten.ziel === "L20261227-000000-abcdef"));
    await p.run(() => { $("#runDlg").close(); state.tasks = []; }); const late = await go(); await p.run(() => $("#runDlg").close()); await p.evaluate(i => window.__appAi(i, { text: "zu spät" }), late); await p.waitForTimeout(150); eq(await tasks(p), []); eq(p.errors, []);
  });

  await test("Datenschutz: Wege von Abläufen gehen nie in die Team-Sammlung, auch wenn sie für KI-Läufe an ist", async () => {
    const p = await app("de", {}); await setup(p); await p.run(() => { team = () => ({ role: "gestalten" }); state.prefs.teamRuns = true; });
    await start(p); await choose(p, 1); await p.waitForFunction(() => window.__ev("run.phase==='done'")); ok(p.host.spur.zeilen.length > 5);
    eq((await p.posts("audit")).filter(m => /^laeufe_/.test(m.teamDatei || "")), []); eq(p.errors, []);
  });

  await test("Englisch: Ausführen, Bearbeiten, Ansicht und Beanstandungen ohne deutsche Reste", async () => {
    const p = await app("en", {}); const F = { id: "w-angebot", titel: "Accept quote", felder: [{ name: "Amount" }], schritte: [{ art: "entscheidung", text: "Accept {{Amount}}?", antworten: ["Yes", "No"], ergebnis: "Approval" }, { art: "kopieren", titel: "Send", text: "x", wenn: [{ feld: "Approval", art: "ist", wert: "Yes" }], bei_fehler: { wiederholen: 1, dann: "weg", name: "Error" } }, { art: "aufgabe", titel: "By hand", text: "y", wenn: [{ feld: "Error", art: "ist", wert: "ja" }] }, { art: "aufgabe", titel: "Reject", text: "z", wenn: [{ feld: "Approval", art: "ist", wert: "No" }, { feld: "Amount", art: "mindestens", wert: "5" }] }] };
    await setup(p, F); const seen = []; const grab = async sel => { await p.waitForTimeout(40); seen.push(...(await p.run(s => { const r = $(s), out = [r.innerText]; r.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => ["placeholder", "title", "aria-label"].forEach(a => e.getAttribute(a) && out.push(e.getAttribute(a)))); r.querySelectorAll("option").forEach(o => out.push(o.textContent)); return out; }, sel)).flatMap(x => x.split("\n"))); };
    await start(p, { Amount: "7" }); await grab("#runDlg"); await choose(p, 0); await grab("#runDlg"); await press(p, "#runFail"); await grab("#runDlg"); await press(p, "#runFail"); await p.waitForFunction(() => window.__ev("run.phase==='done'")); await grab("#runDlg"); await p.run(() => $("#runDlg").close());
    await p.run(v => { openRun("w-angebot", { dry: true, vals: v }); $("#runGo").click(); }, { Amount: "7" }); await grab("#runDlg"); await p.run(() => $("#runDlg").close());
    await p.run(() => openFlowDlg("w-angebot")); await grab("#flowDlg"); await p.run(() => $("#flowDlg").close());
    await p.run(() => openRuns()); await p.waitForSelector("#laufDlg[open]"); await p.run(() => document.querySelectorAll("#laufDlg details").forEach(d => { d.open = true; })); await grab("#laufDlg"); await p.run(() => $("#laufDlg").close());
    seen.push(...(await p.run(() => [{ schritte: [{ art: "entscheidung", antworten: ["a"] }] }, { schritte: [{ art: "text", text: "{{R}}", wenn: [{ feld: "X", art: "ist" }, { feld: "Y", art: "mindestens", wert: "z" }, { art: "q" }] }] }, { schritte: [{ art: "text", text: "x", bei_fehler: { dann: "weg" } }, { art: "kopieren", text: "x", bei_fehler: { dann: "egal" } }] },
      { schritte: [{ art: "entscheidung", text: "?", antworten: ["a", "b"], ergebnis: "E" }, { art: "text", text: "x", ergebnis: "R", wenn: [{ feld: "E", art: "ist", wert: "a" }] }, { art: "text", text: "{{R}}", wenn: [{ feld: "R", art: "leer" }, { feld: "E", art: "ist", wert: "c" }] }] }].flatMap(f => flowIssues(state, normFlow(Object.assign({ titel: "T" }, f))).map(x => tUI(x.text))))));
    seen.push(...(await p.run(() => { state.prefs.flowPaths = false; return [flowStop(state.flows[0])]; }))); seen.push(...(await p.log()).filter(e => ["entscheidung", "ablauf-weg", "lauf"].includes(e.art)).map(e => e.text));
    eq([...new Set(seen.filter(t => GERMAN.test(t) && !/^Error path: there is no/.test(t)))], []); ok(seen.length > 80, String(seen.length)); eq(p.errors, []);
  });

  await test("Im Browser ohne App: Abläufe mit Entscheidung laufen ohne Laufspur, die Entscheidung bleibt sichtbar", async () => {
    const p = await open({ features: ["tabs", "protokoll"] }); await setup(p); await p.run(v => { openRun("w-angebot", { vals: v }); $("#runGo").click(); }, VALS); await p.waitForTimeout(30); await choose(p, 1);
    await p.waitForFunction(() => window.__ev("run.phase==='done'")); eq((await p.posts("lauf")).length, 0); ok(/Entschieden/.test(await p.run(() => $("#runBody").innerText))); eq(p.errors, []);
  });
};
