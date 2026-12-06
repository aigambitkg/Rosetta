/* DSGVO-Paket und Abdeckungsansicht (05.12.2026): Paket legt Standards mit Verweisen und prüfbaren Regeln sowie Abläufe an,
   die Abdeckung zeigt je Pflicht Regeln, Ablauf und Nachweise. Deutsch und Englisch. */
const { open, test, eq, ok } = require("./harness");

const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const cover = (page, law) => page.run(l => { const c = coverage(state, l || "DSGVO", auditCheck.entries); return { total: c.total, covered: c.covered, withFlow: c.withFlow, withProof: c.withProof, catalog: c.catalog, rows: c.rows.map(r => [r.id, r.state, r.rules, r.checked, r.proofs]) }; }, law);
const showCover = page => page.run(() => { document.querySelector('.tab[data-area=std]').click(); stdView = "list"; renderStandards(); document.querySelector('[data-std-view="cover"]').click(); });
const start = (page, id, vals) => page.run(a => { openRun(a.id, { vals: a.vals }); if (run.phase === "form") document.querySelector("#runGo").click(); return { phase: run.phase, issues: run.issues.map(x => x.text) }; }, { id, vals });
const finish = async page => { let g = 0; while ((await page.run(() => run.phase)) === "run" && g++ < 12) await page.run(() => { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } }); document.querySelector("#runNext").click(); }); return page.run(() => run.phase); };
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Ablauf|Pflicht|Regeln?|Nachweis|bitte)\b|z\. B\./;

module.exports = async function () {
  console.log("\nDSGVO-Paket und Abdeckung");

  await test("Verweise treffen genau: Art. 3 ist nicht Art. 30, Absätze und „Artikel“ zählen, DSGVO und GDPR sind dasselbe Regelwerk", async () => {
    const p = await open();
    eq(await p.run(() => [refHits("Art. 30", "Art. 30"), refHits("Art. 30 Abs. 1", "Art. 30"), refHits("Artikel 30", "Art. 30"), refHits("art.30", "Art. 30"), refHits("Art. 3", "Art. 30"), refHits("Art. 30", "Art. 3"), refHits("", "Art. 30"), refHits("§ 38", "§ 38"), refHits("§ 38a", "§ 38")]),
      [true, true, true, true, false, false, false, true, false]);
    eq(await p.run(() => [lawOf("GDPR").law, lawOf("dsgvo").law, lawOf("Hausregel"), lawOf("")]), ["DSGVO", "DSGVO", null, null]);
    eq(p.errors, []);
  });

  await test("Ohne Paket: 0 von 16 Pflichten, Hinweis „keine Rechtsberatung“, Angebot des Pakets; ein Klick spielt es ein und deckt jede Zeile ab", async () => {
    const p = await open();
    await showCover(p);
    let c = await cover(p);
    eq([c.total, c.covered, c.catalog], [16, 0, true]);
    const txt = await p.run(() => document.querySelector("#stdArea").textContent);
    ok(/0 von 16 Pflichten haben Regeln/.test(txt), txt.slice(0, 200));
    ok(/keine Rechtsberatung und keine Bestätigung/.test(txt) && /nicht vollständig/.test(txt), "Hinweis fehlt");
    eq(await p.run(() => document.querySelectorAll("#stdArea .cov-row.offen").length), 16);
    await p.run(() => document.querySelector('[data-cov-pack="dsgvo"]').click());
    c = await cover(p);
    eq([c.covered, c.withFlow, c.withProof], [16, 12, 0]);
    eq(await p.run(() => [document.querySelectorAll("#stdArea .cov-row.offen").length, !!document.querySelector("[data-cov-pack]"), state.standards.length, state.flows.filter(f => f.id.startsWith("pk-dsgvo-")).length]), [0, false, 10, 7]);
    const e = await lastAudit(p, "ablauf-freigegeben");
    ok(/7 Abläufe und 10 Standards/.test(e.text) && e.daten.paket === "dsgvo", e.text);
    await p.run(() => document.querySelector('[data-cov-pack]') || installPack("dsgvo"));
    eq(await p.run(() => state.standards.length), 10, "zweites Einspielen legt nichts doppelt an");
    eq(p.errors, []);
  });

  await test("Paket ist in sich stimmig: Abläufe ohne Fehler, jede Feld-Prüfung findet ihr Feld, jede Regel hat einen Verweis, standards.json trägt pruefung und verweise", async () => {
    const p = await open();
    const r = await p.run(() => {
      installPack("dsgvo"); commit();
      const flows = state.flows.filter(f => f.id.startsWith("pk-dsgvo-")), stds = state.standards.filter(s => s.id.startsWith("std-pk-dsgvo-"));
      const blind = [];
      stds.forEach(s => { const f = s.flowId && flowById(s.flowId); if (s.flowId && !f) blind.push(s.id + ": Ablauf fehlt");
        s.rules.forEach(x => { if (x.check && RULE_FIELD_KINDS.includes(x.check.kind)) { if (!f) blind.push(s.id + ": Prüfung ohne Ablauf"); else if (ruleEval(x.check, { fields: flowFields(state, f), vals: {} }).state === "mensch") blind.push(s.id + ": Feld " + x.check.field); } }); });
      return { issues: flows.flatMap(f => flowIssues(state, f).map(x => f.id + ": " + (x.text || x))), blind, noRef: stds.filter(s => !s.refs.length).map(s => s.id), noMust: stds.filter(s => !s.rules.some(x => x.required)).map(s => s.id),
        checks: stds.reduce((n, s) => n + s.rules.filter(x => x.check).length, 0), origin: flows.map(f => f.origin + "/" + f.status + "/" + f.ohneKlick + "/" + f.cloudOk) };
    });
    eq([r.issues, r.blind, r.noRef, r.noMust], [[], [], [], []]);
    ok(r.checks >= 14, "prüfbare Regeln: " + r.checks);
    ok(r.origin.every(x => x === "beispiel/aktiv/false/false"), "Abläufe laufen nie ohne Klick und senden nichts an eine Cloud: " + r.origin);
    const json = JSON.parse(await p.run(() => stateToFiles(state).find(x => x.path === "einstellungen/standards.json").content));
    const avv = json.standards.find(s => s.id === "std-pk-dsgvo-avv");
    eq(avv.verweise, [{ regelwerk: "DSGVO", stelle: "Art. 28" }, { regelwerk: "DSGVO", stelle: "Art. 44" }]);
    eq(avv.regeln[0].pruefung, { art: "auswahl", feld: "AV-Vertrag", werte: ["Unterschrieben"] });
    eq(p.errors, []);
  });

  await test("Regel-Stopp und Nachweis: Dienstleister ohne unterschriebenen AV-Vertrag startet nicht; der fertige Lauf steht mit Art. 28 im Protokoll und in der Abdeckung", async () => {
    const p = await open();
    await p.run(() => { installPack("dsgvo"); commit(); });
    const vals = { Dienstleister: "Lohnbüro Muster", "Wofür": "Lohnabrechnung", "Art der Daten": "Name, Bankverbindung", "AV-Vertrag": "In Arbeit", "Ort der Verarbeitung": "Deutschland", "Außerhalb EU/EWR": "Nein" };
    const s = await start(p, "pk-dsgvo-avv", vals);
    eq(s.phase, "form"); ok(s.issues.some(t => /AV-Vertrag/.test(t) && /Unterschrieben/.test(t)), "kein Regel-Stopp: " + s.issues);
    await p.run(() => document.querySelector("#runDlg").close());
    eq((await start(p, "pk-dsgvo-avv", Object.assign({}, vals, { "AV-Vertrag": "Unterschrieben" }))).phase, "run");
    eq(await finish(p), "done");
    const e = await lastAudit(p, "lauf");
    eq(e.daten.verweise, ["DSGVO Art. 28", "DSGVO Art. 44"]);
    ok(e.daten.geprueft >= 2, "Rosetta hat selbst geprüft: " + JSON.stringify(e.daten));
    const c = await cover(p);
    eq(c.rows.filter(r => r[4] > 0).map(r => r[0]), ["dienstleister", "drittland"]);
    eq(c.withProof, 2);
    await p.run(() => document.querySelector("#runDlg").close()); await showCover(p);
    ok(/1 Nachweis im Freigabe-Protokoll, zuletzt am \d/.test(await p.run(() => document.querySelector('[data-cov-row="dienstleister"]').textContent)), "Nachweis fehlt in der Zeile");
    eq(p.errors, []);
  });

  await test("Datenpanne: Lauf legt Notiz und Aufgabe an, Protokoll nennt Art. 33 und Art. 34", async () => {
    const p = await open();
    await p.run(() => { installPack("dsgvo"); commit(); });
    const s = await start(p, "pk-dsgvo-panne", { "Was ist passiert": "Mail an falschen Empfänger", "Bekannt geworden am": "05.12.2026", Uhrzeit: "14:30", "Art der Daten": "Name, E-Mail", "Anzahl Betroffene": "3", Risiko: "Risiko", "Sofortmaßnahmen": "Empfänger um Löschung gebeten", "Zuständig für Datenschutz": "dsb@firma.de" });
    eq([s.phase, s.issues], ["run", []]);
    eq(await finish(p), "done");
    const r = await p.run(() => ({ note: state.notes.some(n => /Mail an falschen Empfänger/.test(n.text) && /14:30 Uhr/.test(n.text)), task: state.tasks.some(t => /Datenpanne vom 05\.12\.2026/.test(t.text)) }));
    eq(r, { note: true, task: true });
    eq((await lastAudit(p, "lauf")).daten.verweise, ["DSGVO Art. 33", "DSGVO Art. 34"]);
    eq(p.errors, []);
  });

  await test("Auswahlwerte mit Komma gelten als ein Wert: Löschanfrage und Datenschutz-Check starten mit „Nein, alles kann gelöscht werden“ und „Ja, Folgenabschätzung liegt vor“", async () => {
    const p = await open();
    await p.run(() => { installPack("dsgvo"); commit(); });
    const s = await start(p, "pk-dsgvo-loeschung", { "Anfragende Person": "Max Muster", "E-Mail": "max@example.org", "Eingegangen am": "05.12.2026", Aufbewahrungspflicht: "Nein, alles kann gelöscht werden", Systeme: "CRM" });
    eq([s.phase, s.issues], ["run", []]);
    await p.run(() => document.querySelector("#runDlg").close());
    const v = await start(p, "pk-dsgvo-vorhaben", { Vorhaben: "Kontaktformular", Zweck: "Anfragen", "Art der Daten": "Name, E-Mail", "Hohes Risiko": "Ja, Folgenabschätzung liegt vor" });
    eq([v.phase, v.issues], ["run", []]);
    await p.run(() => document.querySelector("#runDlg").close());
    eq(await p.run(() => { openRun("pk-dsgvo-vorhaben"); return [...document.querySelectorAll("#runDlg select option")].map(o => o.value).filter(Boolean); }), ["Nein", "Ja, Folgenabschätzung liegt vor", "Ja, Folgenabschätzung fehlt"], "Auswahl im Formular");
    eq(p.errors, []);
  });

  await test("Eigener Standard zählt wie das Paket; ohne Pflicht-Regel bleibt die Zeile offen; „Standard anlegen“ trägt den Verweis ein", async () => {
    const p = await open();
    await p.run(() => { state.standards = normStandards([{ id: "e1", title: "Unser Verzeichnis", rules: [{ text: "Führen.", required: true }], verweise: [{ regelwerk: "GDPR", stelle: "Artikel 30 Abs. 1" }] },
      { id: "e2", title: "Nur Tipp", rules: [{ text: "Wäre gut.", required: false }], verweise: [{ regelwerk: "DSGVO", stelle: "Art. 32" }] }]); commit(); });
    const c = await cover(p);
    eq(c.rows.filter(r => r[1] !== "offen").map(r => [r[0], r[1]]), [["verzeichnis", "regeln"]]);
    await showCover(p);
    await p.run(() => document.querySelector('[data-cov-new="panne"]').click());
    eq(await p.run(() => [document.querySelector("#stdDlg").open, [...document.querySelectorAll("#sRefs .ref-tag span")].map(x => x.textContent)]), [true, ["DSGVO Art. 33", "DSGVO Art. 34"]]);
    eq(p.errors, []);
  });

  await test("Anderes Regelwerk ohne Paket: Zeilen aus dem Katalog, ehrlicher Hinweis, kein Paket-Angebot", async () => {
    const p = await open();
    await showCover(p);
    await p.run(() => { const s = document.querySelector("#covLaw"); s.value = "NIS2"; s.dispatchEvent(new Event("change", { bubbles: true })); });
    const c = await cover(p, "NIS2");
    eq([c.catalog, c.total, c.covered], [false, 3, 0]);
    const txt = await p.run(() => document.querySelector("#stdArea").textContent);
    ok(/noch kein fertiges Paket/.test(txt) && /nicht alle Pflichten/.test(txt), "Hinweis fehlt");
    eq(await p.run(() => !!document.querySelector("[data-cov-pack]")), false);
    eq(p.errors, []);
  });

  await test("Englisch: Paket, Prüfungen und Abdeckung ohne deutsche Resttexte; Verweise heißen GDPR und zählen in der Abdeckung", async () => {
    const p = await open({ lang: "en" });
    await showCover(p);
    ok(/0 of 16 duties have rules/.test(await p.run(() => document.querySelector("#stdArea").textContent)), "Zusammenfassung nicht englisch");
    await p.run(() => document.querySelector('[data-cov-pack="dsgvo"]').click());
    const r = await p.run(() => {
      const flows = state.flows.filter(f => f.id.startsWith("pk-dsgvo-")), stds = state.standards.filter(s => s.id.startsWith("std-pk-dsgvo-")), texts = [], blind = [];
      const walk = v => { if (typeof v === "string") texts.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => { if (!["id", "flowId", "toolId", "kind", "pattern", "week", "noteKind", "origin", "status", "provider", "law", "ref", "keywords"].includes(k)) walk(x); }); };
      walk(flows); walk(stds);
      stds.forEach(s => { const f = s.flowId && flowById(s.flowId); s.rules.forEach(x => { if (x.check && RULE_FIELD_KINDS.includes(x.check.kind) && ruleEval(x.check, { fields: flowFields(state, f), vals: {} }).state === "mensch") blind.push(s.id + ": " + x.check.field); }); });
      return { texts, blind, laws: [...new Set(stds.flatMap(s => s.refs.map(x => x.law)))].sort(), title: flowById("pk-dsgvo-avv").title, view: [...document.querySelectorAll("#stdArea .cov-row, #stdArea .cov-sum")].map(x => x.textContent) };
    });
    eq(r.blind, [], "Prüfung findet ihr übersetztes Feld nicht");
    eq(r.laws, ["BDSG", "GDPR"]);
    eq(r.title, "Approve a service provider (processing agreement)");
    eq(r.texts.filter(t => GERMAN.test(t.replace(/\{\{(Datum|Mein Name)[^}]*\}\}/g, ""))), [], "deutsche Reste im Paket");
    eq(r.view.filter(t => GERMAN.test(t)), [], "deutsche Reste in der Abdeckung");
    const c = await cover(p, "GDPR");
    eq([c.covered, c.withFlow], [16, 12]);
    const s = await start(p, "pk-dsgvo-avv", { "Service provider": "Payroll Ltd", Purpose: "Payroll", "Type of data": "Name", "Processing agreement": "Missing", "Place of processing": "Ireland", "Outside EU/EEA": "No" });
    eq(s.phase, "form"); ok(s.issues.length === 1 && /Signed/.test(s.issues[0]), "Regel-Stopp auf Englisch: " + s.issues);
    eq(p.errors, []);
  });

  await test("Startpakete: Die Compliance-Pakete (DSGVO, EU AI Act) sind markiert und stehen bei der Einrichtung neben dem KI-Paket", async () => {
    const p = await open();
    await p.run(() => { onb().done = true; openPacks(); });
    const cards = await p.run(() => [...document.querySelectorAll("#packBox .onb-pack")].map(c => [c.querySelector("b").textContent, !!c.querySelector(".badge-kind.auto")]));
    eq(cards.filter(c => c[1]).map(c => c[0]), ["Datenschutz (DSGVO)", "KI-Verordnung (EU AI Act)"]);
    eq(await p.run(() => { onbStart(); return [...onbAns.packs]; }), ["ki"], "nichts wird ungefragt vorausgewählt");
    eq(p.errors, []);
  });
};
