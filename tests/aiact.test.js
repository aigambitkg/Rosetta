/* EU-AI-Act-Paket mit KI-Register (05.12.2026): Paket legt Standards mit Verweisen und prüfbaren Regeln sowie Abläufe an,
   das KI-Register zeigt den jüngsten Eintrag je KI-System, die Abdeckung je Pflicht Regeln, Ablauf und Nachweise. Deutsch und Englisch. */
const { open, test, eq, ok } = require("./harness");

const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const cover = (page, law) => page.run(l => { const c = coverage(state, l || "EU AI Act", auditCheck.entries); return { total: c.total, covered: c.covered, withFlow: c.withFlow, withProof: c.withProof, catalog: c.catalog, pack: c.pack, rows: c.rows.map(r => [r.id, r.state, r.rules, r.checked, r.proofs]) }; }, law);
const showCover = page => page.run(() => { document.querySelector('.tab[data-area=std]').click(); stdView = "list"; covLaw = "EU AI Act"; renderStandards(); document.querySelector('[data-std-view="cover"]').click(); });
const showRegister = page => page.run(() => { document.querySelector('.tab[data-area=std]').click(); stdView = "register"; renderStandards(); });
const start = (page, id, vals) => page.run(a => { openRun(a.id, { vals: a.vals }); if (run.phase === "form") document.querySelector("#runGo").click(); return { phase: run.phase, issues: run.issues.map(x => x.text) }; }, { id, vals });
const finish = async page => { let g = 0; while ((await page.run(() => run.phase)) === "run" && g++ < 12) await page.run(() => { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } }); document.querySelector("#runNext").click(); }); return page.run(() => run.phase); };
const closeRun = page => page.run(() => document.querySelector("#runDlg").close());
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Ablauf|Pflicht|Regeln?|Nachweis|bitte|KI)\b|z\. B\./;
const REG = { "KI-System": "ChatGPT Team", Anbieter: "OpenAI", "Wofür": "Texte entwerfen", "Wer nutzt es": "Vertrieb", Einsatzbereich: "Allgemein (Texte und Recherche)",
  "Art der Daten": "Intern", Risikoklasse: "Minimales Risiko", "Verbotene Praktik": "Geprüft: ausgeschlossen", Status: "Geplant", Verantwortlich: "Kim Weber" };
const register = async (page, vals) => { const s = await start(page, "pk-aiact-register", Object.assign({}, REG, vals)); if (s.phase !== "run") return s.phase + ": " + s.issues.join(" | "); const r = await finish(page); await closeRun(page); return r; };

module.exports = async function () {
  console.log("\nEU-AI-Act-Paket und KI-Register");

  await test("Ohne Paket: 0 von 8 Pflichten, Angebot des Pakets; ein Klick spielt 7 Standards und 5 Abläufe ein, jede Zeile hat Regeln und Ablauf", async () => {
    const p = await open();
    await showCover(p);
    let c = await cover(p);
    eq([c.total, c.covered, c.catalog, c.pack], [8, 0, true, "aiact"]);
    const txt = await p.run(() => document.querySelector("#stdArea").textContent);
    ok(/0 von 8 Pflichten haben Regeln/.test(txt) && /keine Rechtsberatung und keine Bestätigung/.test(txt), txt.slice(0, 200));
    ok(/ab 2\. Dezember 2027/.test(txt), "Frist für Hochrisiko fehlt");
    eq(await p.run(() => !!document.querySelector("#stdArea [data-std-view=register]")), false, "ohne Paket kein Register-Knopf");
    await p.run(() => document.querySelector('[data-cov-pack="aiact"]').click());
    c = await cover(p);
    eq([c.covered, c.withFlow, c.withProof], [8, 8, 0]);
    eq(await p.run(() => [state.standards.filter(s => s.id.startsWith("std-pk-aiact-")).length, state.flows.filter(f => f.id.startsWith("pk-aiact-")).length, !!document.querySelector("#stdArea [data-std-view=register]")]), [7, 5, true]);
    const e = await lastAudit(p, "ablauf-freigegeben");
    ok(/5 Abläufe und 7 Standards/.test(e.text) && e.daten.paket === "aiact", e.text);
    await p.run(() => installPack("aiact"));
    eq(await p.run(() => state.standards.length), 7, "zweites Einspielen legt nichts doppelt an");
    eq(p.errors, []);
  });

  await test("Paket ist in sich stimmig: Abläufe ohne Fehler, jede Feld-Prüfung findet ihr Feld, jede Regel hat einen Verweis, nichts läuft ohne Klick oder in die Cloud", async () => {
    const p = await open();
    const r = await p.run(() => {
      installPack("aiact"); commit();
      const flows = state.flows.filter(f => f.id.startsWith("pk-aiact-")), stds = state.standards.filter(s => s.id.startsWith("std-pk-aiact-"));
      const blind = [];
      stds.forEach(s => { const f = s.flowId && flowById(s.flowId); if (s.flowId && !f) blind.push(s.id + ": Ablauf fehlt");
        s.rules.forEach(x => { if (x.check && RULE_FIELD_KINDS.includes(x.check.kind)) { if (!f) blind.push(s.id + ": Prüfung ohne Ablauf"); else if (ruleEval(x.check, { fields: flowFields(state, f), vals: {} }).state === "mensch") blind.push(s.id + ": Feld " + x.check.field); } }); });
      return { issues: flows.flatMap(f => flowIssues(state, f).map(x => f.id + ": " + (x.text || x))), blind, noRef: stds.filter(s => !s.refs.length).map(s => s.id), noMust: stds.filter(s => !s.rules.some(x => x.required)).map(s => s.id),
        laws: [...new Set(stds.flatMap(s => s.refs.map(x => x.law)))], checks: stds.reduce((n, s) => n + s.rules.filter(x => x.check).length, 0), origin: flows.map(f => f.origin + "/" + f.status + "/" + f.ohneKlick + "/" + f.cloudOk) };
    });
    eq([r.issues, r.blind, r.noRef, r.noMust, r.laws], [[], [], [], [], ["EU AI Act"]]);
    ok(r.checks >= 11, "prüfbare Regeln: " + r.checks);
    ok(r.origin.every(x => x === "beispiel/aktiv/false/false"), r.origin.join(", "));
    const json = JSON.parse(await p.run(() => stateToFiles(state).find(x => x.path === "einstellungen/standards.json").content));
    const hr = json.standards.find(s => s.id === "std-pk-aiact-hochrisiko");
    eq(hr.verweise.map(v => v.stelle), ["Art. 13", "Art. 14", "Art. 26", "Art. 27"]);
    eq(hr.regeln[0].pruefung, { art: "auswahl", feld: "Gebrauchsanweisung", werte: ["Liegt vor und ist gelesen"] });
    eq(p.errors, []);
  });

  await test("Regel-Stopps: ohne Prüfung auf verbotene Praktiken kein Register-Eintrag, ohne Entscheidung zur Kennzeichnung keine Veröffentlichung, Hochrisiko ohne Gebrauchsanweisung und Folgenabschätzung startet nicht", async () => {
    const p = await open();
    await p.run(() => { installPack("aiact"); commit(); });
    let s = await start(p, "pk-aiact-register", Object.assign({}, REG, { "Verbotene Praktik": "Unklar" }));
    eq(s.phase, "form"); ok(s.issues.length === 1 && /Verbotene Praktik/.test(s.issues[0]) && /Geprüft: ausgeschlossen/.test(s.issues[0]), s.issues.join(" | "));
    await closeRun(p);
    s = await start(p, "pk-aiact-kennzeichnung", { Inhalt: "Blogartikel", "Art des Inhalts": "Text", Kanal: "Website", "Wirkt echt": "Nein", Kennzeichnung: "Noch offen", "Geprüft von": "Kim" });
    eq(s.phase, "form"); ok(s.issues.length === 1 && /Kennzeichnung/.test(s.issues[0]), s.issues.join(" | "));
    await closeRun(p);
    s = await start(p, "pk-aiact-hochrisiko", { "KI-System": "Bewerber-Tool", "Wofür": "Bewerbungen vorsortieren", "Aufsicht durch": "Kim", Gebrauchsanweisung: "Fehlt",
      "Beschäftigte informiert": "Noch nicht", "Grundrechte-Folgenabschätzung": "Fehlt", "Kontakt des Anbieters": "support@anbieter.de" });
    eq([s.phase, s.issues.length], ["form", 3], s.issues.join(" | "));
    await closeRun(p);
    s = await start(p, "pk-aiact-kennzeichnung", { Inhalt: "Produktvideo", "Art des Inhalts": "Video", Kanal: "LinkedIn", "Wirkt echt": "Ja", Kennzeichnung: "Als KI-erzeugt gekennzeichnet", "Geprüft von": "Kim" });
    eq([s.phase, s.issues], ["run", []]);
    eq(await finish(p), "done");
    const e = await lastAudit(p, "lauf");
    eq(e.daten.verweise, ["EU AI Act Art. 50"]);
    ok(e.daten.geprueft >= 1, JSON.stringify(e.daten));
    eq((await cover(p)).rows.filter(r => r[4] > 0).map(r => r[0]), ["kennzeichnung"]);
    eq(p.errors, []);
  });

  await test("KI-Register: jüngster Eintrag je KI-System, Hochrisiko markiert, abgeschaltete grau; Tabelle als CSV; Name öffnet die Notiz; Nachweise für Art. 5 und 6", async () => {
    const p = await open();
    await p.run(() => { installPack("aiact"); commit(); });
    await showRegister(p);
    ok(/0 KI-Systeme im KI-Register/.test(await p.run(() => document.querySelector("#stdArea").textContent)), "leeres Register");
    eq(await register(p, {}), "done");
    eq(await register(p, { Status: "In Nutzung" }), "done");
    eq(await register(p, { "KI-System": "Bewerber-Tool", Anbieter: "HR Soft", "Wofür": "Bewerbungen vorsortieren", Einsatzbereich: "Personalentscheidungen", "Art der Daten": "Personenbezogen", Risikoklasse: "Hochrisiko" }), "done");
    eq(await register(p, { "KI-System": "Alter Bot", Risikoklasse: "Unklar: Fachperson fragen", Status: "Nicht mehr in Nutzung" }), "done");
    const rows = await p.run(() => aiRegister(state).map(r => [r.name, r.provider, r.risk, r.status, r.owner, aiRegisterAttention(r)]));
    eq(rows, [["Alter Bot", "OpenAI", "Unklar: Fachperson fragen", "Nicht mehr in Nutzung", "Kim Weber", false], ["Bewerber-Tool", "HR Soft", "Hochrisiko", "Geplant", "Kim Weber", true], ["ChatGPT Team", "OpenAI", "Minimales Risiko", "In Nutzung", "Kim Weber", false]]);
    await showRegister(p);
    const v = await p.run(() => ({ txt: document.querySelector("#stdArea").textContent, att: document.querySelectorAll("#stdArea tr.reg-att").length, gone: document.querySelectorAll("#stdArea tr.reg-gone").length }));
    ok(/3 KI-Systeme im KI-Register/.test(v.txt) && /2 in Nutzung oder geplant · 1 mit Hochrisiko oder unklar/.test(v.txt), v.txt.slice(0, 300));
    ok(/Rosetta stuft nicht ein und ersetzt keine Rechtsberatung/.test(v.txt), "Hinweis fehlt");
    eq([v.att, v.gone], [1, 1]);
    const csv = await p.run(() => registerCsv(aiRegister(state)));
    const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
    eq(lines.length, 4); eq(lines[0], "KI-System;Anbieter;Wofür;Genutzt von;Einsatzbereich;Art der Daten;Risikoklasse;Verbotene Praktik;Status;Verantwortlich;Stand");
    ok(lines[2].startsWith("Bewerber-Tool;HR Soft;Bewerbungen vorsortieren;Vertrieb;Personalentscheidungen;Personenbezogen;Hochrisiko;"), lines[2]);
    await p.run(() => document.querySelector('[data-reg-row="Bewerber-Tool"] [data-reg-note]').click());
    eq(await p.run(() => [document.querySelector("#noteDlg").open, /Bewerber-Tool/.test(document.querySelector("#noteDlg").textContent + document.querySelector("#noteDlg textarea").value)]), [true, true]);
    const e = await lastAudit(p, "lauf");
    eq(e.daten.verweise.slice().sort(), ["EU AI Act Art. 5", "EU AI Act Art. 6"]);
    eq((await cover(p)).rows.filter(r => r[4] > 0).map(r => [r[0], r[4]]), [["verbote", 4], ["register", 4]]);
    eq(p.errors, []);
  });

  await test("KI-Vorfall: Lauf legt Notiz und Aufgabe an, Protokoll nennt Art. 73; Abdeckung zeigt den Weg zum KI-Register", async () => {
    const p = await open();
    await p.run(() => { installPack("aiact"); commit(); });
    const s = await start(p, "pk-aiact-vorfall", { "KI-System": "Chatbot", "Was ist passiert": "Falsche Preise genannt", "Bemerkt am": "05.12.2026", Schwere: "Schaden möglich oder eingetreten", "Sofortmaßnahmen": "Chatbot abgeschaltet", "Zuständig für KI": "ki@firma.de" });
    eq([s.phase, s.issues], ["run", []]);
    eq(await finish(p), "done");
    eq(await p.run(() => ({ note: state.notes.some(n => n.flowId === "pk-aiact-vorfall" && /Falsche Preise genannt/.test(n.text)), task: state.tasks.some(t => /KI-Vorfall Chatbot vom 05\.12\.2026/.test(t.text)) })), { note: true, task: true });
    eq((await lastAudit(p, "lauf")).daten.verweise, ["EU AI Act Art. 73"]);
    await closeRun(p); await showCover(p);
    ok(/KI-Register öffnen \(0\)/.test(await p.run(() => document.querySelector("#stdArea").textContent)), "Weg zum Register fehlt");
    eq(p.errors, []);
  });

  await test("Englisch: Paket, Prüfungen, Abdeckung und KI-Register ohne deutsche Resttexte; Register liest die englischen Einträge", async () => {
    const p = await open({ lang: "en" });
    await showCover(p);
    ok(/0 of 8 duties have rules/.test(await p.run(() => document.querySelector("#stdArea").textContent)), "Zusammenfassung nicht englisch");
    await p.run(() => document.querySelector('[data-cov-pack="aiact"]').click());
    const r = await p.run(() => {
      const flows = state.flows.filter(f => f.id.startsWith("pk-aiact-")), stds = state.standards.filter(s => s.id.startsWith("std-pk-aiact-")), texts = [], blind = [];
      const walk = v => { if (typeof v === "string") texts.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => { if (!["id", "flowId", "toolId", "kind", "pattern", "week", "noteKind", "origin", "status", "provider", "law", "ref", "keywords"].includes(k)) walk(x); }); };
      walk(flows); walk(stds);
      stds.forEach(s => { const f = s.flowId && flowById(s.flowId); s.rules.forEach(x => { if (x.check && RULE_FIELD_KINDS.includes(x.check.kind) && ruleEval(x.check, { fields: flowFields(state, f), vals: {} }).state === "mensch") blind.push(s.id + ": " + x.check.field); }); });
      return { texts, blind, title: flowById("pk-aiact-register").title, view: [...document.querySelectorAll("#stdArea .cov-row, #stdArea .cov-sum, #stdArea .std-chips")].map(x => x.textContent) };
    });
    eq(r.blind, [], "Prüfung findet ihr übersetztes Feld nicht");
    eq(r.title, "Add an AI system to the AI register");
    eq(r.texts.filter(t => GERMAN.test(t.replace(/\{\{(Datum|Mein Name)[^}]*\}\}/g, ""))), [], "deutsche Reste im Paket");
    eq(r.view.filter(t => GERMAN.test(t)), [], "deutsche Reste in der Abdeckung");
    eq([(await cover(p)).covered, (await cover(p)).withFlow], [8, 8]);
    const en = { "AI system": "Copilot", Provider: "Microsoft", Purpose: "Summaries", "Who uses it": "Everyone", "Area of use": "General (texts and research)", "Type of data": "Internal",
      "Risk class": "High-risk", "Prohibited practice": "Unclear", Status: "In use", Responsible: "Sam" };
    let s = await start(p, "pk-aiact-register", en);
    eq(s.phase, "form"); ok(s.issues.length === 1 && /Checked: ruled out/.test(s.issues[0]), "Regel-Stopp auf Englisch: " + s.issues);
    await closeRun(p);
    s = await start(p, "pk-aiact-register", Object.assign({}, en, { "Prohibited practice": "Checked: ruled out" }));
    eq(s.phase, "run"); eq(await finish(p), "done"); await closeRun(p);
    eq(await p.run(() => aiRegister(state).map(x => [x.name, x.risk, x.owner, aiRegisterAttention(x)])), [["Copilot", "High-risk", "Sam", true]]);
    await showRegister(p);
    const v = await p.run(() => document.querySelector("#stdArea").textContent);
    ok(/1 AI system in the AI register/.test(v) && /1 high-risk or unclear/.test(v), v.slice(0, 300));
    eq(GERMAN.test(v.replace(/Copilot|Microsoft|Summaries|Sam/g, "")), false, "deutsche Reste im Register: " + v.slice(0, 400));
    ok((await p.run(() => registerCsv(aiRegister(state)))).includes("AI system;Provider;Purpose;Used by;"), "CSV-Kopf nicht englisch");
    eq(p.errors, []);
  });
};
