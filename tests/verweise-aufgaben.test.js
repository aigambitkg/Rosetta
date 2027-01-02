/* Compliance-Verweise an Standards und das Feld "Meine Aufgaben" über den Tools (Wunsch nach dem Windows-Test, 05.12.2026). */
const { open, test, eq, ok } = require("./harness");

const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const fileOf = (page, path) => page.run(p => { const f = stateToFiles(state).find(x => x.path === p); return f ? f.content : null; }, path);

module.exports = async function () {
  console.log("\nCompliance-Verweise und Meine Aufgaben");

  await test("Verweis per Klick und per Freitext: steht am Standard, in standards.json und im Protokoll", async () => {
    const p = await open();
    await p.run(() => { document.querySelector('.tab[data-area=std]').click(); openStdDlg(null); });
    await p.run(() => { document.querySelector("#sTitle").value = "Kundendaten"; document.querySelector("#sRules [data-rt]").value = "Nur im CRM speichern."; });
    ok(!(await p.run(() => document.querySelector("#sRefBox").open)), "Verweise sind optional und zuerst zugeklappt");
    await p.run(() => { const s = document.querySelector("#sRefLaw"); s.value = "DSGVO"; s.dispatchEvent(new Event("change")); document.querySelector('[data-ref-pick="Art. 30"]').click(); });
    await p.run(() => { const s = document.querySelector("#sRefLaw"); s.value = "__eigenes"; s.dispatchEvent(new Event("change")); document.querySelector("#sRefLawOwn").value = "Hausregel IT"; document.querySelector("#sRefArt").value = "Kap. 2"; document.querySelector("#sRefAdd").click(); });
    await p.run(() => { document.querySelector("#sRefArt").value = "kap. 2"; document.querySelector("#sRefAdd").click(); });
    eq(await p.run(() => [...document.querySelectorAll("#sRefs .ref-tag span")].map(x => x.textContent)), ["DSGVO Art. 30", "Hausregel IT Kap. 2"], "doppelter Verweis wird nicht doppelt angelegt");
    await p.run(() => document.querySelector("#sSave").click());
    const json = JSON.parse(await fileOf(p, "einstellungen/standards.json"));
    eq(json.standards.find(s => s.titel === "Kundendaten").verweise, [{ regelwerk: "DSGVO", stelle: "Art. 30" }, { regelwerk: "Hausregel IT", stelle: "Kap. 2" }]);
    ok(/DSGVO Art\. 30/.test(await p.run(() => document.querySelector("#stdArea").textContent)), "Verweis fehlt an der Karte");
    const e = await lastAudit(p, "standard-geaendert");
    ok(/Dient: DSGVO Art\. 30; Hausregel IT Kap\. 2\./.test(e.text), "Protokolltext ohne Verweise: " + e.text);
    eq(e.daten.verweise, ["DSGVO Art. 30", "Hausregel IT Kap. 2"]);
    eq(p.errors, []);
  });

  await test("Nur Verweise geändert: trotzdem ein Protokolleintrag; Filter nach Regelwerk zeigt nur passende Standards", async () => {
    const p = await open();
    await p.run(() => { state.standards = normStandards([{ id: "s1", kind: "prozess", title: "Eins", rules: [{ text: "A", required: true }] }, { id: "s2", kind: "prozess", title: "Zwei", rules: [{ text: "B", required: true }], verweise: [{ regelwerk: "EU AI Act", stelle: "Art. 4" }] }]); commit(); document.querySelector('.tab[data-area=std]').click(); openStdDlg("s1"); });
    await p.run(() => { const s = document.querySelector("#sRefLaw"); s.value = "NIS2"; s.dispatchEvent(new Event("change")); document.querySelector('[data-ref-pick="Art. 21"]').click(); document.querySelector("#sSave").click(); });
    const e = await lastAudit(p, "standard-geaendert");
    eq([e.objekt, e.daten.verweise], ["Eins", ["NIS2 Art. 21"]]);
    await p.run(() => { const s = document.querySelector("#stdLaw"); s.value = "EU AI Act"; s.dispatchEvent(new Event("change", { bubbles: true })); });
    eq(await p.run(() => [...document.querySelectorAll("#stdArea .std-top > b")].map(b => b.textContent)), ["Zwei"]);
  });

  await test("Lauf mit Regeln eines Standards: Nachweis nennt die Verweise (Text, Daten, CSV-Export)", async () => {
    const p = await open();
    await p.run(() => {
      state.flows.push(normFlow({ id: "f1", title: "Daten melden", fields: [{ name: "Fall" }], steps: [{ kind: "aufgabe", text: "{{Fall}} prüfen" }] }));
      state.standards = normStandards([{ id: "s1", kind: "prozess", title: "Meldung", flowId: "f1", rules: [{ text: "Innerhalb von 72 h melden.", required: true }], verweise: [{ regelwerk: "DSGVO", stelle: "Art. 33" }] }]);
      commit(); openRun("f1", { vals: { Fall: "X" } }); if (run.phase === "form") document.querySelector("#runGo").click();
    });
    let g = 0; while ((await p.run(() => run.phase)) === "run" && g++ < 6) await p.run(() => { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); document.querySelector("#runNext").click(); });
    const e = await lastAudit(p, "lauf");
    ok(/Dient: DSGVO Art\. 33\./.test(e.text), e.text);
    eq(e.daten.verweise, ["DSGVO Art. 33"]);
    ok((await p.run(async () => { await auditFlush(); return auditCsv(auditVerify(auditFiles, false).entries); })).includes("DSGVO Art. 33"), "CSV-Export ohne Verweis");
  });

  await test("Alte standards.json ohne Verweise bleibt unverändert lesbar und schreibt kein leeres Feld", async () => {
    const p = await open({ extraFiles: [{ path: "einstellungen/standards.json", content: JSON.stringify({ standards: [{ id: "a", art: "prozess", titel: "Alt", regeln: [{ text: "R", pflicht: true }] }] }) }] });
    const json = JSON.parse(await fileOf(p, "einstellungen/standards.json"));
    eq(json.standards[0].verweise, undefined);
    eq(await p.run(() => state.standards[0].refs), []);
  });

  await test("Hauptfeld: Vorlagen statt Aufgaben, Aufgaben unter Mehr", async () => {
    const p = await open();
    const r = await p.run(() => ({ main: [...document.querySelectorAll(".main-tabs > .tab[data-area]")].map(b => b.dataset.area), more: [...document.querySelectorAll("#moreMenu [data-area]")].map(b => b.dataset.area) }));
    eq(r.main, ["start", "flow", "tpl", "std"]);
    eq(r.more, ["todo", "prompt", "notes", "inv", "wis"]);   // "wis" (Wissen) is only shown in an app that knows the folder
    await p.run(() => document.querySelector('#moreMenu [data-area=todo]').click());
    eq(await p.run(() => [area, document.querySelector("#todoArea").hidden, document.querySelector("#moreBtn").textContent.trim()]), ["todo", false, "Aufgaben ▾"]);
  });

  await test("Meine Aufgaben: offene Aufgaben dieser und früherer Wochen, abhaken, neu anlegen, Zuklappen bleibt gespeichert", async () => {
    const p = await open();
    await p.run(() => { const c = todayKey(); state.tasks = normTasks([{ id: "t1", text: "Diese Woche", week: c }, { id: "t2", text: "Liegen geblieben", week: shiftWeek(c, -2) }, { id: "t3", text: "Nächste Woche", week: shiftWeek(c, 1) }, { id: "t4", text: "Schon fertig", week: c, done: true }]); commit(); });
    const items = () => p.run(() => [...document.querySelectorAll("#myTasksList .mt-item label span")].map(s => s.textContent));
    eq(await items(), ["Liegen geblieben", "Diese Woche"]);
    eq(await p.run(() => document.querySelector("#myTasksCnt").textContent), "2");
    await p.run(() => { const c = document.querySelector('[data-mytask="t1"] [data-mydone]'); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
    await p.waitForTimeout(400);
    eq(await p.run(() => state.tasks.find(t => t.id === "t1").done), true);
    await p.run(() => { const i = document.querySelector("#myTaskInput"); i.value = "Neu aus dem Feld"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    eq(await p.run(() => { const t = state.tasks.find(x => x.text === "Neu aus dem Feld"); return t && t.week === todayKey(); }), true);
    await p.run(() => { const d = document.querySelector("#myTasks"); d.open = false; d.dispatchEvent(new Event("toggle")); });
    ok(JSON.parse(await fileOf(p, "einstellungen/cockpit.json")).aufgabenfeld === "zu", "Zuklappen nicht gespeichert");
    eq(p.errors, []);
  });

  await test("Englisch: Aufgabenfeld und Verweise sind übersetzt", async () => {
    const p = await open({ lang: "en" });
    await p.run(() => { document.querySelector('.tab[data-area=std]').click(); openStdDlg(null); document.querySelector("#sRefBox").open = true; });
    const t = await p.run(() => document.querySelector("#myTasks").textContent + " " + document.querySelector("#sRefBox").textContent);
    ok(t.includes("My tasks") && t.includes("Compliance references") && t.includes("Add reference"), "Übersetzung fehlt");
    for (const w of ["Meine Aufgaben", "Verweis", "Regelwerk", "Häufig", "Alle Aufgaben"]) ok(!t.includes(w), "Deutsch übrig: " + w);
    ok(await p.run(() => document.querySelector("#sRefLaw").value === "GDPR"), "auf Englisch heißt die DSGVO GDPR");
    eq(p.errors, []);
  });
};
