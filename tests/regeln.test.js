/* Regeln: Pflicht-Regeln gelten in jedem Lauf, Rosetta prüft selbst, was sich prüfen lässt, Änderungen stehen im Protokoll. */
const { open, test, eq, ok } = require("./harness");

/* a small company setup: one tool with rules, flows that use it, a standard for offers */
const setup = page => page.run(() => {
  state.tools.push({ id: "crm", name: "CRM", color: "#888888", web: "https://crm.example.com/", app: "", note: "", pages: [], purpose: "Kunden", owner: "", keywords: [],
    rules: normRules([{ text: "Jeder Kontakt bekommt eine Quelle.", required: true }, { text: "Notiz kurz halten.", required: false }]) });
  const add = f => { const x = normFlow(f); state.flows.push(x); return x.id; };
  add({ id: "f-ohne", title: "Kontakt anlegen", fields: [{ name: "Firma", required: true }], steps: [{ kind: "oeffnen", toolId: "crm" }] });
  add({ id: "f-angebot", title: "Angebot senden", fields: [{ name: "Kunde", required: true }, { name: "Betrag" }, { name: "E-Mail" }],
    steps: [{ kind: "text", text: "Angebot für {{Kunde}} über {{Betrag}} €", result: "Angebot" }, { kind: "mail", title: "Angebot schicken", to: "{{E-Mail}}", subject: "Ihr Angebot", text: "{{Angebot}}\n{{Zusatz}}" }] });
  add({ id: "f-still", title: "Notiz ohne Klick", ohneKlick: true, fields: [{ name: "Betrag" }], steps: [{ kind: "aufgabe", text: "Angebot {{Betrag}} prüfen" }] });
  state.standards = normStandards([{ id: "s-angebot", kind: "prozess", title: "Angebote", flowId: "f-angebot", rules: [
    { text: "Angebote über 5.000 € gehen nur über die Teamleitung.", required: true, check: { kind: "zahl", field: "Betrag", max: 5000 } },
    { text: "Keine Rabatte zusagen.", required: true, check: { kind: "ohne", words: ["Rabatt", "Skonto"] } },
    { text: "Jede E-Mail trägt den Hinweis auf die AGB.", required: true, check: { kind: "mit", words: ["AGB"] } },
    { text: "Kunde ist kreditgeprüft.", required: true }] }]);
  commit();
});
const start = (page, id, vals) => page.run(a => { openRun(a.id, { vals: a.vals }); if (run.phase === "form") document.querySelector("#runGo").click(); return { phase: run.phase, issues: run.issues.map(x => x.text), titles: run.actions.map(x => x.title) }; }, { id, vals: vals || {} });
const view = page => page.run(() => ({ phase: run.phase, cur: run.cur, next: document.querySelector("#runNext") ? document.querySelector("#runNext").disabled : null, stop: (document.querySelector(".rule-stop") || {}).textContent || "", checks: [...document.querySelectorAll(".rs.cur .run-checks label")].map(l => [l.className.replace("inline-check", "").trim(), l.querySelector("input").checked, l.textContent.trim()]) }));
const click = (page, sel) => page.run(s => { const el = document.querySelector(s); if (!el) throw new Error("fehlt: " + s); el.click(); }, sel);
const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);

module.exports = async function () {
  console.log("\nRegeln");

  await test("Ablauf öffnet ein Tool mit Pflicht-Regel, hat aber keine Checkliste: Rosetta hängt sie an (bisher fiel die Regel weg)", async () => {
    const p = await open(); await setup(p);
    const s = await start(p, "f-ohne", { Firma: "Muster GmbH" });
    eq(s.titles, ["CRM öffnen", "Pflicht-Regeln bestätigen"]);
    await click(p, "#runNext");
    let v = await view(p);
    eq([v.cur, v.next, v.checks.length], [1, true, 1], "ohne Haken geht es nicht weiter");
    ok(/Jeder Kontakt bekommt eine Quelle/.test(v.checks[0][2]) && !/Notiz kurz halten/.test(v.checks[0][2]), "nur Pflicht-Regeln, keine Empfehlungen");
    eq(await p.run(() => document.querySelector("#runSkip").disabled), true, "Checklisten lassen sich nicht überspringen");
    await p.run(() => { const c = document.querySelector(".rs.cur [data-chk]"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
    await click(p, "#runNext");
    eq((await view(p)).phase, "done");
    const e = await lastAudit(p, "lauf");
    eq([e.daten.regeln, e.daten.geprueft, /^[0-9a-f]{12}$/.test(e.daten.regelstand)], [1, undefined, true]);
  });

  await test("Ablauf mit eigener Checkliste: dieselbe Regel wird nicht doppelt gefragt", async () => {
    const p = await open(); await setup(p);
    const s = await start(p, "abl-lead", { Firma: "A", Name: "B", "E-Mail": "b@a.de", Quelle: "Messe", Thema: "C" });
    eq(s.titles.filter(t => t === "Pflicht-Regeln bestätigen").length, 0);
    eq(s.phase, "run");
  });

  await test("Zahl-Regel: 6.000 € wird vor dem Start aufgehalten, mit Klartext am Feld", async () => {
    const p = await open(); await setup(p);
    const s = await start(p, "f-angebot", { Kunde: "Muster", Betrag: "6.000", "E-Mail": "a@b.de", Zusatz: "Es gelten unsere AGB." });
    eq(s.phase, "form");
    eq(s.issues, ["„Betrag“ darf höchstens 5000 sein."]);
    ok(await p.run(() => /darf höchstens 5000/.test(document.querySelector("#runBody .err").textContent)), "die Meldung steht nicht am Feld");
  });

  await test("Regel passt: Rosetta hakt selbst ab, die Person nur noch, was ein Mensch prüfen muss", async () => {
    const p = await open(); await setup(p);
    const s = await start(p, "f-angebot", { Kunde: "Muster", Betrag: "4.800,50", "E-Mail": "a@b.de", Zusatz: "Es gelten unsere AGB." });
    eq(s.titles, ["Text vorbereiten", "Angebot schicken", "Pflicht-Regeln bestätigen"]);
    let v = await view(p);
    eq([v.cur, v.next, v.stop], [1, false, ""]);
    await click(p, "#runNext");
    v = await view(p);
    eq(v.checks.map(c => [c[0], c[1]]), [["rule auto", true], ["rule auto", true], ["rule auto", true], ["rule", false]]);
    eq(v.next, true, "die Regel für den Menschen ist noch offen");
    await p.run(() => { const c = document.querySelector(".rs.cur [data-chk]"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
    eq((await view(p)).next, false);
    await click(p, "#runNext");
    const e = await lastAudit(p, "lauf");
    eq([e.daten.regeln, e.daten.geprueft], [1, 3]);
    ok(/3 Pflicht-Regeln von Rosetta geprüft/.test(e.text), e.text);
  });

  await test("Wort-Regel: E-Mail mit „Rabatt“ geht nicht raus, Überspringen bleibt möglich", async () => {
    const p = await open(); await setup(p);
    await start(p, "f-angebot", { Kunde: "Muster", Betrag: "100", "E-Mail": "a@b.de", Zusatz: "Mit 10 % Rabatt, es gelten unsere AGB." });
    const v = await view(p);
    eq([v.cur, v.next], [1, true]);
    ok(/Geht so nicht raus/.test(v.stop) && /enthält „Rabatt“/.test(v.stop), v.stop);
    eq((await p.posts("open")).length, 0, "die E-Mail darf nicht geöffnet worden sein");
    await p.run(() => doAction());
    eq((await p.posts("open")).length, 0, "auch nicht am Knopf vorbei");
    await click(p, "#runSkip");
    eq((await view(p)).cur, 2);
  });

  await test("Wort-Regel: E-Mail ohne den Pflicht-Hinweis geht nicht raus", async () => {
    const p = await open(); await setup(p);
    await start(p, "f-angebot", { Kunde: "Muster", Betrag: "100", "E-Mail": "a@b.de", Zusatz: "Viele Grüße" });
    const v = await view(p);
    ok(v.next && /enthält nicht „AGB“/.test(v.stop), v.stop);
  });

  await test("Kann Rosetta eine Regel hier nicht prüfen (Feld fehlt im Ablauf), hakt eine Person ab", async () => {
    const p = await open(); await setup(p);
    await p.run(() => { state.standards.push(normStandards([{ id: "s2", title: "Kontakte", flowId: "f-ohne", rules: [{ text: "Quelle ist gesetzt.", required: true, check: { kind: "feld", field: "Quelle" } }] }])[0]); });
    await start(p, "f-ohne", { Firma: "Muster" });
    await click(p, "#runNext");
    const v = await view(p);
    eq(v.checks.map(c => [c[0], c[1]]), [["rule", false], ["rule", false]]);
  });

  await test("Ohne Klick: läuft nur, wenn Rosetta alle Pflicht-Regeln selbst prüfen kann und sie passen", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(async () => {
      const f = flowById("f-still"), out = {};
      out.ohneRegel = runHeadless(f, { Betrag: "100" }, "hand", "");
      state.standards.push(normStandards([{ id: "s3", title: "Still", flowId: "f-still", rules: [{ text: "Höchstens 5.000 €.", required: true, check: { kind: "zahl", field: "Betrag", max: 5000 } }] }])[0]);
      out.passt = runHeadless(f, { Betrag: "100" }, "hand", "");
      out.zuHoch = runHeadless(f, { Betrag: "9000" }, "hand", "");
      out.fehler = state.runs[0].errors[0];
      state.standards.push(normStandards([{ id: "s4", title: "Still 2", flowId: "f-still", rules: [{ text: "Teamleitung hat zugestimmt.", required: true }] }])[0]);
      out.mensch = runHeadless(f, { Betrag: "100" }, "hand", "");
      out.fehler2 = state.runs[0].errors[0];
      out.aufgaben = state.tasks.filter(t => t.flowId === "f-still").length;
      await auditFlush(); out.geprueft = auditVerify(auditFiles, false).entries.filter(e => e.art === "lauf-ohne-klick").map(e => e.daten.geprueft || 0);
      return out;
    });
    eq([r.ohneRegel, r.passt, r.zuHoch, r.mensch], [true, true, false, false]);
    ok(/darf höchstens 5000/.test(r.fehler), r.fehler);
    ok(/braucht eine Person/.test(r.fehler2), r.fehler2);
    eq(r.aufgaben, 2, "abgelehnte Läufe dürfen nichts anlegen");
    eq(r.geprueft, [0, 1]);
  });

  await test("Probelauf zeigt den Pflicht-Schritt wie der echte Lauf, leere Felder halten ihn nicht auf, nichts wird angelegt", async () => {
    const p = await open(); await setup(p);
    const t = await p.run(() => { openRun("f-ohne", { dry: true }); document.querySelector("#runGo").click(); return { titles: run.actions.map(a => a.title), phase: run.phase, text: document.querySelector("#runBody").textContent }; });
    eq(t.titles, ["CRM öffnen", "Pflicht-Regeln bestätigen"]);
    ok(/Jeder Kontakt bekommt eine Quelle/.test(t.text), "Regel steht im Probelauf");
    const r = await p.run(() => { const n = state.tasks.length; openRun("f-angebot", { dry: true }); document.querySelector("#runGo").click();
      return { issues: run.issues.length, titles: run.actions.map(a => a.title), tasks: state.tasks.length - n, stop: !!document.querySelector(".run-checks .rule.fail") }; });
    eq([r.issues, r.titles.slice(-1)[0], r.tasks], [0, "Pflicht-Regeln bestätigen", 0], "leere Felder blockieren den Probelauf nicht");
  });

  await test("Dateien: Prüfungen überstehen Speichern und Laden, alte Dateien ohne Prüfung laden wie bisher", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(() => {
      state.tools.find(t => t.id === "crm").rules[0].check = normCheck({ kind: "auswahl", field: "Quelle", values: ["Messe", "Website"] });
      const files = stateToFiles(state), back = filesToState(files).state;
      const tool = JSON.parse(files.find(f => f.path === "tools/crm.json").content), std = JSON.parse(files.find(f => f.path === "einstellungen/standards.json").content);
      const old = filesToState(files.map(f => f.path === "einstellungen/standards.json" ? { path: f.path, content: JSON.stringify({ standards: [{ id: "alt", titel: "Alt", regeln: [{ text: "Nur Text", pflicht: true }, "Kurzform"] }] }) } : f)).state;
      return { tool: tool.regeln.map(x => x.pruefung || null), std: std.standards[0].regeln.map(x => x.pruefung || null),
        back: [back.tools.find(t => t.id === "crm").rules[0].check, back.standards[0].rules.map(x => x.check && x.check.kind)], old: old.standards[0].rules.map(x => [x.text, x.required, x.check]) };
    });
    eq(r.tool, [{ art: "auswahl", feld: "Quelle", werte: ["Messe", "Website"] }, null]);
    eq(r.std, [{ art: "zahl", feld: "Betrag", max: 5000 }, { art: "ohne", worte: ["Rabatt", "Skonto"] }, { art: "mit", worte: ["AGB"] }, null]);
    eq(r.back, [{ kind: "auswahl", field: "Quelle", values: ["Messe", "Website"] }, ["zahl", "ohne", "mit", null]]);
    eq(r.old, [["Nur Text", true, null], ["Kurzform", true, null]]);
  });

  await test("Editor Standard: Regel mit Prüfung anlegen, unvollständige Prüfung wird nicht gespeichert, Änderung steht im Protokoll", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(async () => {
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); };
      openStdDlg(); $("#sTitle").value = "Rechnungen";
      const row = document.querySelector("#sRules .rule-row"); row.querySelector("[data-rt]").value = "Rechnungen haben eine Nummer.";
      set(row.querySelector("[data-rc]"), "feld"); $("#sSave").click();
      const blocked = $("#stdDlg").open && !state.standards.some(s => s.title === "Rechnungen");
      row.querySelector("[data-rcf]").value = "Rechnungsnummer"; $("#sSave").click();
      const s = state.standards.find(x => x.title === "Rechnungen");
      await auditFlush(); const e = auditVerify(auditFiles, false).entries.filter(x => x.art === "standard-geaendert").pop();
      openStdDlg(s.id); const shown = document.querySelector("#sRules [data-rc]").value + ":" + document.querySelector("#sRules [data-rcf]").value; $("#sCancel").click();
      return { blocked, check: s && s.rules[0].check, text: e && e.text, stand: e && e.daten.regelstand === ruleStamp(s.rules), shown, leak: e && /Nummer/.test(e.text) };
    });
    eq(r.blocked, true, "unvollständige Prüfung darf nicht als Freitext-Regel durchrutschen");
    eq(r.check, { kind: "feld", field: "Rechnungsnummer" });
    ok(/Neu angelegt\. 1 Pflicht-Regeln, 0 Empfehlungen, 1 davon prüft Rosetta selbst/.test(r.text), r.text);
    eq([r.stand, r.shown, r.leak], [true, "feld:Rechnungsnummer", false]);
  });

  await test("Editor Tool: Regeln ändern steht im Protokoll, unveränderte Regeln erzeugen keinen Eintrag", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(async () => {
      const n = () => auditVerify(auditFiles, false).entries.filter(x => x.art === "regeln-geaendert").length;
      openToolDlg("crm"); $("#oSave").click(); const same = n();
      openToolDlg("crm"); $("#oRuleAdd").click(); const row = document.querySelector("#oRules .rule-row:last-child"); row.querySelector("[data-rt]").value = "Keine privaten Notizen.";
      const sel = row.querySelector("[data-rc]"); sel.value = "ohne"; sel.dispatchEvent(new Event("change", { bubbles: true })); row.querySelector("[data-rcw]").value = "privat, geheim"; $("#oSave").click();
      await auditFlush();
      return { same, after: n(), rules: toolById("crm").rules.map(x => x.check && x.check.words) };
    });
    eq([r.same, r.after], [0, 1]);
    eq(r.rules, [null, null, ["privat", "geheim"]]);
  });

  await test("Team: Prüfungen gehen mit dem signierten Team-Standard an alle", async () => {
    const lead = await open(); await setup(lead);
    const pub = await lead.run(async () => { const t = team(); t.role = "gestalten"; t.name = "Vertrieb"; const jwk = await teamKeys(); t.fp = await fingerprint(jwk); const b = await teamBuild(); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); });
    const anna = await open({ team: { dir: "/team", files: pub, protokolle: [] } });
    const r = await anna.run(async () => { await new Promise(r => setTimeout(r, 300)); await teamTrust(); const s = state.standards.find(x => x.id === "s-angebot"); return { team: s && s.team, kinds: s && s.rules.map(x => x.check && x.check.kind), rules: flowRules(state, flowById("f-angebot"), true).length }; });
    eq(r, { team: true, kinds: ["zahl", "ohne", "mit", null], rules: 4 });
  });

  await test("Englisch: Regel-Editor, Lauf und Meldungen sind übersetzt", async () => {
    const p = await open({ lang: "en" }); await setup(p);
    const s = await start(p, "f-angebot", { Kunde: "Muster", Betrag: "6.000", "E-Mail": "a@b.de", Zusatz: "AGB" });
    const err = await p.run(async () => { await new Promise(r => setTimeout(r, 100)); return document.querySelector("#runBody .err").textContent; });
    ok(/must not be more than 5000/.test(err) && /Rule:/.test(err) && !/darf höchstens|Regel:/.test(err), err);
    const ed = await p.run(async () => { $("#runDlg").close(); openStdDlg("s-angebot"); await new Promise(r => setTimeout(r, 100)); return document.querySelector("#stdDlg").innerText; });
    ok(/Rosetta checks this itself/.test(ed) && /No, a person ticks it off/.test(ed) && /A number is within a range/.test(ed), ed.slice(0, 600));
    ok(!/Rosetta prüft selbst|Pflicht-Regeln|hakt ab|Regel hinzufügen/.test(ed), "deutsche Reste im Editor: " + ed.slice(0, 900));
    await p.run(() => { $("#sCancel").click(); });
    await start(p, "f-angebot", { Kunde: "Muster", Betrag: "100", "E-Mail": "a@b.de", Zusatz: "discount Rabatt AGB" });
    const stop = await p.run(async () => { await new Promise(r => setTimeout(r, 100)); return document.querySelector(".rule-stop").textContent; });
    ok(/This must not go out like this/.test(stop) && /contains “Rabatt”/.test(stop), stop);
    await click(p, "#runSkip");
    const list = await p.run(async () => { await new Promise(r => setTimeout(r, 100)); return document.querySelector(".rs.cur").innerText; });
    ok(/Confirm mandatory rules/.test(list) && /Checked by Rosetta/.test(list) && !/Von Rosetta geprüft|bestätigen/.test(list), list);
  });
};
