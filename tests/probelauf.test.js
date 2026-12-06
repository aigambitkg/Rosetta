/* Probeläufe im Onboarding (05.12.2026): "Angebot über 6.000 €" und "Datenschutz-Auskunft" laufen im echten Ablauf-Fenster
   mit echten Regeln, halten sichtbar an und zeigen am Ende den Nachweis. Nichts wird gespeichert, angelegt, geöffnet oder gesendet. */
const { open, test, eq, ok } = require("./harness");

const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Ablauf|Pflicht|Regeln?|Nachweis|bitte|Probelauf)\b|z\. B\./;
const snapshot = page => page.run(async () => { await auditFlush(); return { tasks: state.tasks.length, notes: state.notes.length, flows: state.flows.length, log: auditVerify(auditFiles, false).entries.length,
  sent: window.__posts.filter(p => p.type === "open" || p.type === "ai" || p.type === "copy").length }; });
const go = page => page.run(() => { document.querySelector("#runGo").click(); return { phase: run.phase, issues: run.issues.map(x => [x.text, x.rule || ""]), note: (document.querySelector("#runBody .probe-note") || {}).textContent || "" }; });
const finish = async page => { let g = 0; while ((await page.run(() => run.phase)) === "run" && g++ < 12) await page.run(() => { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } }); document.querySelector("#runNext").click(); }); return page.run(() => run.phase); };

module.exports = async function () {
  console.log("\nProbeläufe im Onboarding");

  await test("Vertrauensseite bietet beide Probeläufe an; ein Probelauf ändert nichts an der Einrichtung", async () => {
    const p = await open();
    const cards = await p.run(() => [...document.querySelectorAll("#startArea [data-probe]")].map(b => b.dataset.probe));
    eq(cards, ["angebot", "auskunft"]);
    await p.run(() => document.querySelector('#startArea [data-probe="angebot"]').click());
    eq(await p.run(() => [$("#runDlg").open, $("#runH").textContent, onb().done]), [true, "Probelauf: Angebot erstellen und versenden", false]);
    await p.run(() => $("#runDlg").close());
    eq(await p.run(() => !!document.querySelector("#startArea .trust-list")), true, "Vertrauensseite bleibt");
    eq(p.errors, []);
  });

  await test("Angebot über 6.000 €: Regel-Stopp am Rabatt, Korrektur mit einem Klick, Vier-Augen-Regel vor der E-Mail, Nachweis am Ende, nichts gespeichert oder gesendet", async () => {
    const p = await open();
    await p.run(() => { onb().done = true; render(); });
    const before = await snapshot(p);
    await p.run(() => probeRun("angebot"));
    let r = await go(p);
    eq(r.phase, "form", "Rosetta hält an");
    ok(/höchstens 10/.test(r.issues[0][0]) && /Rabatte über 10 %/.test(r.issues[0][1]), JSON.stringify(r.issues));
    ok(/hat angehalten/.test(r.note), r.note);
    ok(await p.run(() => /Regel: Rabatte über 10 %/.test(document.querySelector("#runBody .f.bad").textContent)), "Regel steht am Feld");
    await p.run(() => document.querySelector("[data-probe-fix]").click());
    eq(await p.run(() => run.vals[normKey("Rabatt in %")]), "10");
    r = await go(p);
    eq(r.phase, "run");
    eq(await p.run(() => run.actions.map(a => a.kind)), ["text", "pruefen", "mail", "aufgabe"], "Pflicht-Regeln vor der E-Mail");
    eq(await p.run(() => run.actions[1].items.map(it => itemEval(it).state)), ["ok", "ok", "mensch"]);
    eq(await p.run(() => document.querySelector("#runNext").disabled), true, "ohne Haken der Vier-Augen-Regel geht es nicht weiter");
    eq(await finish(p), "done");
    const proof = await p.run(() => ({ text: run.proof.text, daten: run.proof.daten, html: document.querySelector("#runBody").textContent }));
    ok(/3 von 4 Schritten erledigt|4 von 4 Schritten erledigt/.test(proof.text) && /1 Pflicht-Regeln bestätigt/.test(proof.text) && /2 Pflicht-Regeln von Rosetta geprüft/.test(proof.text) && /Regelstand [0-9a-f]{12}/.test(proof.text), proof.text);
    ok(/Der Nachweis/.test(proof.html) && /Ablauf durchgeführt/.test(proof.html) && /Anna Test/.test(proof.html), proof.html.slice(0, 300));
    ok(/E-Mail an erika\.muster@example\.com nicht geöffnet/.test(proof.html) && /Aufgabe nicht angelegt/.test(proof.html), "Liste: was nicht passiert ist");
    eq(await snapshot(p), before, "nichts gespeichert, angelegt, geöffnet oder protokolliert");
    eq(await p.run(() => state.flows.some(f => f.id.startsWith("probe-"))), false);
    eq(p.errors, []);
  });

  await test("Echter Lauf schreibt denselben Eintrag wie zuvor (Nachweis-Text unverändert)", async () => {
    const p = await open();
    await p.run(() => { onb().done = true; installPack("vertrieb"); commit(); openRun("pk-vt-gespraech", { vals: { Kunde: "Muster GmbH", Ergebnis: "Interesse", "Nächster Schritt": "Angebot" } }); document.querySelector("#runGo").click(); });
    eq(await finish(p), "done");
    const e = await p.run(async () => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(x => x.art === "lauf").pop(); });
    ok(e && /3 von 3 Schritten erledigt, 1 Punkte abgehakt\./.test(e.text) && e.daten.ablauf === "pk-vt-gespraech", e && e.text);
    eq(p.errors, []);
  });

  await test("Datenschutz-Auskunft auf Englisch: Stopp am Eingangsdatum, Nachweis nennt GDPR Art. 12 und 15, keine deutschen Texte", async () => {
    const p = await open({ lang: "en" });
    await p.run(() => { onb().done = true; render(); });
    const before = await snapshot(p);
    await p.run(() => probeRun("auskunft"));
    eq(await p.run(() => $("#runH").textContent), "Test run: Answer an access request");
    let r = await go(p);
    eq(r.phase, "form");
    ok(/Received on/.test(r.issues[0][0]) && /receipt of the access request/.test(r.issues[0][1]), JSON.stringify(r.issues));
    let txt = await p.run(() => document.querySelector("#runBody .probe-note").textContent + " " + document.querySelector("#runBody .f.bad").textContent);
    ok(!GERMAN.test(txt), "Deutsch im Stopp: " + txt);
    await p.run(() => document.querySelector("[data-probe-fix]").click());
    r = await go(p);
    eq(r.phase, "run");
    eq(await finish(p), "done");
    const proof = await p.run(() => ({ daten: run.proof.daten, body: document.querySelector("#runBody").textContent, foot: document.querySelector("#runFoot").textContent }));
    eq(proof.daten.verweise, ["GDPR Art. 12", "GDPR Art. 15"]);
    ok(/The proof/.test(proof.body) && /Workflow run/.test(proof.body) && /Serves/.test(proof.body), proof.body.slice(0, 300));
    ok(!GERMAN.test(proof.body + " " + proof.foot), "Deutsch im Nachweis: " + (proof.body + proof.foot).match(GERMAN));
    ok(/Test run: Quote over €6,000/.test(proof.foot), proof.foot);
    eq(await snapshot(p), before);
    eq(p.errors, []);
  });

  await test("Startseite (Kachel) und Suche bieten den Probelauf an", async () => {
    const p = await open();
    await p.run(() => { onb().done = true; render(); });
    ok(await p.run(() => !!document.querySelector('#startBody [data-start-act="probe"]')), "Kachel fehlt");
    await p.run(() => document.querySelector('#startBody [data-start-act="probe"]').click());
    eq(await p.run(() => document.querySelectorAll("#probeBox [data-probe]").length), 2);
    ok(await p.run(() => buildPalette("probelauf").some(it => it.label === "Probelauf")), "Suche findet den Probelauf");
    eq(p.errors, []);
  });
};
