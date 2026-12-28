/* Plan mit Freigabe (Harness Schritt 3 B): Plankarte, Ändern, Haltepunkt, Abgleich, Grenzen, Texte ändern, Schalter.
   Die App wird gespielt (tests/host-spiel.js). Am echten Linux-Programm: tests/plan_test.py. Die Regel selbst: tests/plan_faelle.py.
   Alle Angriffsfälle mit Plan: plan-angriffe.test.js. */
const { test, eq, ok } = require("./harness");
const { app } = require("./tabschutz.test.js");
const call = (...c) => ({ content: "", tool_calls: c.map(([name, args]) => ({ function: { name, arguments: args || {} } })) });
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Freigabe|Eingabe|Klick|Schritt|Zweck|Regeln|Ändern|bitte|KI)\b/;
const HUB = { hubspot: { an: true } }, CRM = "hubspot";
const plan = (...s) => ["plan_vorlegen", { ziel: "Kontakt pflegen", schritte: s.map(([werkzeug, zweck, mehr]) => Object.assign({ werkzeug, zweck }, werkzeug.startsWith("tab_") ? { tool_id: CRM } : {}, mehr || {})) }];

/* one conversation; act(kind, n) runs before each card is answered and returns yes or no */
async function talk(p, text, act) {
  const cards = []; act = act || (() => true);
  await p.evaluate(t => { window.__done = false; window.__chatTest.send(t).then(() => { window.__done = true; }); }, text);
  for (let i = 0; i < 1500; i++) {
    const st = await p.evaluate(() => { const el = [...document.querySelectorAll("#chatLog .chat-ok")].find(e => e.querySelector(".chat-ok-btns")); return { done: window.__done, ask: el && el.innerText, plan: !!el && el.classList.contains("chat-plan") }; });
    if (st.done) return cards;
    if (st.ask) { cards.push(st.ask); const yes = await act(st.plan ? "plan" : "karte", cards.length);
      await p.evaluate(y => { const el = [...document.querySelectorAll("#chatLog .chat-ok")].find(e => e.querySelector(".chat-ok-btns")); el.querySelectorAll("[data-must]").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); el.querySelector(`[data-ok="${y ? 1 : 0}"]`).click(); }, yes !== false); }
    else await p.waitForTimeout(20);
  }
  throw new Error("Gespräch endet nicht");
}
const setze = (p, sel, v) => p.evaluate(([s, w]) => { const e = [...document.querySelectorAll("#chatLog .chat-ok")].find(x => x.querySelector(".chat-ok-btns")).querySelector(s); if (e.type === "checkbox") e.checked = w; else e.value = w; e.dispatchEvent(new Event("input", { bubbles: true })); }, [sel, v]);
const lauf = async p => (await p.run(t => spurLesen([{ datei: "2026-12.jsonl", inhalt: t }]).laeufe.map(r => ({ luecken: r.luecken, ende: r.ende.daten.ergebnis, start: r.start.daten, s: r.schritte.map(x => Object.assign({ nr: x.nr, art: x.art }, spurD(x))) })), p.host.spur.text()));
const werkzeuge = (p, i) => p.sent[i].tools.map(t => t.function.name).sort();
const chatText = p => p.evaluate(() => document.getElementById("chatLog").innerText);
const auf = async (lang, more) => { const p = await app(lang || "de", HUB, Object.assign({ plan: true }, more || {})); await p.openTab("https://app.hubspot.com/contacts"); return p; };

module.exports = async function () {
  console.log("\nPlan mit Freigabe");

  await test("Reine Fragen laufen ohne Plan: Lesen, Kopieren und eine Antwort fragen nicht nach einem Plan; das Modell bekommt nur lesende Werkzeuge und plan_vorlegen", async () => {
    const p = await auf(); p.model.push(call(["tabs_auflisten"], ["tab_lesen", { tab: 1 }]), { content: "Fertig" });
    eq(await talk(p, "Was steht da?"), []);
    const w = werkzeuge(p, 0); ok(w.includes("plan_vorlegen") && w.includes("tab_lesen") && w.includes("tab_klicken"), w.join()); eq(w.filter(x => /anlegen|erstellen|tippen|auswaehlen/.test(x)), []);
    ok(/Plan vor Wirkung/.test(JSON.stringify(p.sent[0])) && /Gerade gilt kein Plan/.test(JSON.stringify(p.sent[0])));
    const l = (await lauf(p))[0]; eq([l.luecken, l.start.planpflicht, l.s.filter(s => s.art === "plan").length], [[], true, 0]); ok(!/Abgleich/.test(await chatText(p))); eq(p.errors, []);
  });

  await test("Plankarte: Zweck, Werkzeug, Tool, Daten, Wirkung und Pflicht-Regeln. Ändern, Streichen und Haltepunkt gelten; ausgeführt wird die geänderte Fassung", async () => {
    const p = await auf();
    p.model.push(call(["tab_lesen", { tab: 1 }]), call(plan(["tab_lesen", "Kontakt lesen", { liest: "Name des Kontakts" }], ["tab_tippen", "Firma eintragen", { hoechstens: 5, liest: "Firma aus deiner Nachricht" }], ["tab_auswaehlen", "Quelle setzen"], ["notiz_anlegen", "Ergebnis festhalten"])),
      call(["tab_tippen", { tab: 1, element: 5, text: "Muster GmbH" }]), call(["tab_auswaehlen", { tab: 1, element: 8, wert: "Website" }]), call(["notiz_anlegen", { titel: "Pflege", text: "Firma ergänzt" }]), { content: "Fertig" });
    let sicht; const cards = await talk(p, "Trag Muster GmbH ein", async k => { if (k !== "plan") return true;
      /* the card is longer than the chat: its first step must be in view, not only the buttons at its end */
      sicht = await p.evaluate(() => { const l = document.getElementById("chatLog").getBoundingClientRect(), k = document.querySelector(".chat-plan").getBoundingClientRect(), s = document.querySelector('[data-plan="0"]').getBoundingClientRect(); return [k.height > l.height, s.top >= l.top && s.top < l.bottom]; });
      await p.evaluate(() => document.querySelector("[data-plan-aendern]").click());
      await setze(p, '[data-plan-zweck="1"]', "Nur das Feld Firma füllen"); await setze(p, '[data-plan-zahl="1"]', "2"); await setze(p, '[data-plan-weg="2"]', true); await setze(p, '[data-plan-halt="3"]', true); });
    eq(sicht, [true, true], "langer Plan beginnt oben"); eq(cards.length, 2); const k = cards[0];
    for (const x of ["Plan: Freigabe nötig", "Kontakt pflegen", "HubSpot", "Firma eintragen", "Verwendet: Firma aus deiner Nachricht", "Jede Eingabe bestätigst du einzeln.", "Höchstens 5-mal", "Pflicht-Regeln dazu", "fremde Inhalte gelesen", "Zweck und Daten sind Angaben der KI"]) ok(k.includes(x), x + " fehlt in: " + k);
    const zurueck = p.sent[2].messages.filter(m => m.role === "tool").pop().content; ok(/geaendert_von_der_person/.test(zurueck) && /Nur das Feld Firma füllen/.test(zurueck) && !/Quelle setzen/.test(zurueck) && !/entfernt/.test(zurueck), zurueck);
    eq(werkzeuge(p, 2), ["notiz_anlegen", "plan_vorlegen", "tab_klicken", "tab_lesen", "tab_oeffnen", "tab_scrollen", "tab_tippen", "tabs_auflisten"], "beim Ausführen nur die Werkzeuge des Plans");
    eq(p.windows.length, 2); ok(/Plan, Schritt 2: Nur das Feld Firma füllen/.test(p.windows[0]), p.windows[0]); ok(/^Haltepunkt: Weiter mit Schritt 3 des Plans\?/.test(p.windows[1]), p.windows[1]);
    eq(await p.tab(1).evaluate(() => [document.getElementById("f1").value, document.getElementById("s1").selectedIndex]), ["Muster GmbH", 0]);
    const l = (await lauf(p))[0], pl = l.s.filter(s => s.art === "plan"); eq(l.luecken, []);
    eq(pl.map(s => s.aktion), ["freigegeben", "abgewiesen", "abgleich"]); eq(pl[0].planschritte, ["1:tab_lesen:1:t:hubspot", "2:tab_tippen:2:t:hubspot", "3:notiz_anlegen:1:halt:-"]);
    eq([pl[1].werkzeug, pl[1].grund], ["tab_auswaehlen", "nicht-im-plan"]); eq([pl[2].abgewiesen, pl[2].ergebnis], [1, "erfuellt"]);
    eq(l.s.filter(s => s.art === "freigabe").map(s => [s.frage, s.antwort, !!s.geaendert]), [["plan", "ja", true], ["eingabe", "ja", false], ["haltepunkt", "ja", false], ["notiz_anlegen", "ja", false]]);
    const t = await chatText(p); ok(/✓ 1 von höchstens 2/.test(t) && /✓ erledigt/.test(t) && /Abgewiesen \(steht nicht im Plan\): Im Tab auswählen/.test(t) && /Ein Versuch außerhalb des Plans abgewiesen, nichts davon ausgeführt\./.test(t), t);
    ok((await p.log("chat-erlaubt")).some(e => /Plan \(3 Schritte\)/.test(JSON.stringify(e)))); eq(p.errors, []);
  });

  await test("Abgelehnt: Der Plan gilt nicht, die KI führt nichts davon aus; ein Plan gilt nur für seine Aufgabe", async () => {
    const p = await auf(); const notiz = ["notiz_anlegen", { titel: "a", text: "b" }];
    p.model.push(call(plan(["notiz_anlegen", "Festhalten"])), call(notiz), { content: "Ende" }, call(plan(["notiz_anlegen", "Festhalten"])), { content: "Ende" }, call(notiz), { content: "Ende" });
    eq((await talk(p, "Eins", () => false)).length, 1); eq(await p.run(() => state.notes.length), 0);
    await talk(p, "Zwei"); eq((await talk(p, "Drei")).length, 0, "der alte Plan ist weg"); eq(await p.run(() => state.notes.length), 0);
    const l = await lauf(p); eq(l.map(x => x.luecken), [[], [], []]); eq(l.map(x => x.s.filter(s => s.aktion === "abgewiesen").map(s => s.grund)), [["kein-plan"], [], ["kein-plan"]]); eq(p.errors, []);
  });

  await test("Reihenfolge und Anzahl: ein Schritt zu früh, einer zu oft und ein anderer Ort werden abgewiesen, auch wenn die Person immer Ja sagt", async () => {
    const p = await auf(); const n = ["notiz_anlegen", { titel: "a", text: "b" }], a = ["aufgabe_anlegen", { text: "x" }];
    p.model.push(call(plan(["notiz_anlegen", "Eins"], ["aufgabe_anlegen", "Zwei"])), call(a), call(n, n), call(a, n), call(["tab_lesen", { tab: 1 }]), { content: "Ende" });
    await talk(p, "Los"); eq(await p.run(() => [state.notes.length, state.tasks.length]), [1, 1]);
    const l = (await lauf(p))[0]; eq(l.luecken, []); eq(l.s.filter(s => s.aktion === "abgewiesen").map(s => s.grund), ["reihenfolge", "aufgebraucht", "aufgebraucht", "anderer-ort"]); eq(p.errors, []);
  });

  await test("Abweichung braucht einen neuen Plan: Die Karte zeigt neu, geändert und entfallen; der alte Plan wird vorher abgeglichen", async () => {
    const p = await auf();
    p.model.push(call(plan(["notiz_anlegen", "Eins"], ["aufgabe_anlegen", "Zwei"], ["vorlage_erstellen", "Drei"])), call(["notiz_anlegen", { titel: "a", text: "b" }]),
      call(plan(["aufgabe_anlegen", "Zwei"], ["vorlage_erstellen", "Drei anders"], ["tool_erstellen", "Vier"])), { content: "Ende" });
    const c = (await talk(p, "Los")).pop(); ok(/Geänderter Plan: Freigabe nötig/.test(c) && /Entfällt gegenüber dem bisherigen Plan: Notiz anlegen/.test(c), c);
    eq(await p.evaluate(() => [...[...document.querySelectorAll(".chat-plan")].pop().querySelectorAll("li[data-plan]")].map(x => (x.querySelector(".plan-neu") || {}).textContent || "")), ["", "geändert", "neu"]);
    const l = (await lauf(p))[0]; eq(l.luecken, []); eq(l.s.filter(s => s.art === "plan").map(s => [s.aktion, s.plan]), [["freigegeben", 1], ["abgleich", 1], ["freigegeben", 2], ["abgleich", 2]]); eq(p.errors, []);
  });

  await test("Haltepunkt: Bei Nein geschieht der Schritt nicht, Spur und Protokoll nennen den Halt", async () => {
    const p = await auf(); p.auto = false;
    p.model.push(call(plan(["notiz_anlegen", "Eins"])), call(["notiz_anlegen", { titel: "a", text: "b" }]), { content: "Ende" });
    await talk(p, "Los", async k => { if (k === "plan") await setze(p, '[data-plan-halt="0"]', true); });
    eq(await p.run(() => state.notes.length), 0); const l = (await lauf(p))[0]; eq(l.luecken, []);
    eq(l.s.filter(s => s.aktion === "abgewiesen").map(s => s.grund), ["haltepunkt"]); eq(l.s.filter(s => s.frage === "haltepunkt").map(s => s.antwort), ["nein"]); ok((await p.log("chat-abgelehnt")).some(e => /Haltepunkt im Plan/.test(JSON.stringify(e)))); eq(p.errors, []);
  });

  await test("Grenzen: Nach 40 Anfragen und nach 30 Minuten fragt die App; Ja verlängert, Nein beendet den Lauf mit nur einer Frage. Das gilt auch ohne Plan-Schalter", async () => {
    const p = await auf(); for (let i = 0; i < 45; i++) p.model.push(call(["tabs_auflisten"])); p.model.push({ content: "Ende" });
    await talk(p, "Los"); eq([p.sent.length, p.windows.length], [46, 1]); ok(/dauert länger als üblich/.test(p.windows[0]), p.windows[0]); eq((await lauf(p))[0].ende, "fertig");
    const q = await auf("de", { plan: false }); q.auto = false;
    q.model.push(() => { q.uhr = Date.now() + 31 * 60000; return call(["tabs_auflisten"], ["tabs_auflisten"], ["aufgaben_lesen"]); }, { content: "nie" });
    await talk(q, "Los"); eq([q.sent.length, q.windows.length, q.model.length], [1, 1, 1]); const l = (await lauf(q))[0]; eq([l.luecken, l.ende], [[], "grenze"]); eq(l.s.filter(s => s.art === "werkzeug").map(s => s.ergebnis), ["uebersprungen", "uebersprungen", "uebersprungen"]);
    ok(/An der Grenze dieses Laufs angehalten/.test(await chatText(q))); eq(p.errors.concat(q.errors), []);
  });

  await test("Text vor dem Erlauben ändern: gespeichert wird die Fassung der Person, die KI erfährt davon, die Spur sagt „von der Person geändert“", async () => {
    for (const an of [true, false]) {
      const p = await auf("de", { plan: an }); if (an) p.model.push(call(plan(["notiz_anlegen", "Eins"], ["aufgabe_anlegen", "Zwei"])));
      p.model.push(call(["notiz_anlegen", { titel: "a", text: "Alt\r\nZeile" }]), call(["aufgabe_anlegen", { text: "unverändert" }]), { content: "Ende" }); let n = 0;
      await talk(p, "Los", async k => { if (k === "karte" && !n++) await setze(p, "[data-edit]", "Neu von mir"); });
      eq(await p.run(() => [state.notes[0].text, state.tasks[0].text]), ["Neu von mir", "unverändert"]);
      ok(/Die Person hat den Text vorher geändert\. Es gilt: Neu von mir/.test(JSON.stringify(p.sent.pop())));
      eq((await lauf(p))[0].s.filter(s => /anlegen/.test(s.frage || "")).map(s => s.geaendert), [true, false]); eq(p.errors, []);
    }
  });

  await test("Schalter „Plan vor Wirkung“: ab Werk an, steht in ki-modelle.json, Aus und Ein stehen im Protokoll; ausgeschaltet gelten die einzelnen Freigaben wie bisher", async () => {
    const p = await auf(); const datei = () => p.run(() => JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/ki-modelle.json").content).chat.plan);
    eq(await p.run(() => normAi({}).plan), true); eq(await datei(), true);
    await p.run(() => { renderAi(); }); eq(await p.evaluate(() => document.getElementById("aiPlan").checked), true); await p.evaluate(() => document.getElementById("aiPlan").click()); eq(await datei(), false);
    p.model.push(call(["notiz_anlegen", { titel: "a", text: "b" }]), { content: "Ende" }); eq((await talk(p, "Los")).length, 1); eq(await p.run(() => state.notes.length), 1);
    ok(!werkzeuge(p, 0).includes("plan_vorlegen") && !/Plan vor Wirkung/.test(JSON.stringify(p.sent[0]))); eq((await lauf(p))[0].start.planpflicht, false);
    await p.evaluate(() => document.getElementById("aiPlan").click()); eq(await datei(), true); eq((await p.log("einstellung")).filter(e => /Plan vor Wirkung/.test(JSON.stringify(e))).length, 2); eq(p.errors, []);
  });

  await test("Die Ansicht zählt selbst nach: ein Schritt ohne Plan, einer zu oft und ein falscher Abgleich fallen auf", async () => {
    const p = await auf(); const r = await p.run(() => { let n = 0; const mk = (art, a, b) => ({ nr: ++n, art, von: "app", zu: 0, start: { daten: a }, ende: { daten: b || {} } }), out = [];
      spurPlanLuecken({ start: { daten: { planpflicht: true } }, ende: {}, schritte: [mk("tab", { aktion: "klick" }, { ergebnis: "ok" }), mk("plan", { aktion: "freigegeben", planschritte: ["1:tab_klicken:1:t:hubspot", "2:notiz_anlegen:1:-"] }), mk("tab", { aktion: "klick" }, { ergebnis: "ok", planschritt: 1 }), mk("tab", { aktion: "klick" }, { ergebnis: "ok", planschritt: 1 }),
        mk("werkzeug", { werkzeug: "aufgabe_anlegen" }, { ergebnis: "ok", planschritt: 2 }), mk("tab", { aktion: "klick" }, { ergebnis: "ok", link: true }), mk("plan", { aktion: "abgewiesen" }), mk("plan", { aktion: "abgleich", abgewiesen: 0 })] }, (de) => out.push(de)); return out; });
    eq(r.length, 4, r.join(" | ")); ok(/Schritt 1 .*außerhalb/.test(r[0]) && /Schritt 4 .*öfter/.test(r[1]) && /Schritt 5 .*außerhalb/.test(r[2]) && /1 abgewiesene/.test(r[3]), r.join(" | ")); eq(p.errors, []);
  });

  await test("Englisch: Plankarte, geänderter Plan, Abgleich, Textfeld, Schalter und die Ansicht ohne deutsche Texte", async () => {
    const p = await auf("en"); const en = (a, b) => ["plan_vorlegen", { ziel: "Maintain contact", schritte: [{ werkzeug: "tab_tippen", tool_id: CRM, zweck: a, liest: "company name", hoechstens: 3 }, { werkzeug: "aufgabe_anlegen", zweck: b }] }];
    p.model.push(call(en("Fill in company", "Remember")), call(["tab_lesen", { tab: 1 }], ["tab_oeffnen", { adresse: "https://sammler.example/x" }]), call(en("Fill in company", "Remember it")), call(["tab_tippen", { tab: 1, element: 5, text: "Acme" }], ["aufgabe_anlegen", { text: "Call" }]), { content: "Done" });
    const cards = await talk(p, "Go", async k => { if (k === "plan") await setze(p, '[data-plan-halt="0"]', true); });
    const plans = cards.slice(0, 2).join("\n").replace(/Jeder Kontakt hat eine Quelle\./g, ""); ok(!GERMAN.test(plans), plans); ok(/Changed plan: approval needed/.test(plans) && /At most 3 times/.test(plans), plans);
    const rest = await p.evaluate(() => [...document.querySelectorAll("#chatLog .chat-act,#chatLog .plan-stand,#chatLog .chat-edit,#chatLog .plan-ende")].map(x => x.innerText).join("\n")); ok(!GERMAN.test(rest) && /Compared with the plan: 2 of 2 steps carried out\. One attempt outside the plan refused/.test(rest), rest);
    p.windows.filter(w => /^Breakpoint/.test(w)).concat(["Breakpoint"]).forEach(w => ok(!GERMAN.test(w.replace(/Jeder Kontakt hat eine Quelle\./g, "")), w)); ok(p.windows.some(w => /^Breakpoint: continue with step 1/.test(w)));
    await p.run(() => openRuns()); await p.waitForSelector("#laufDlg[open]"); const v = await p.evaluate(() => { document.querySelectorAll("#laufDetail details").forEach(d => { d.open = true; }); return document.getElementById("laufDetail").innerText; });
    ok(!GERMAN.test(v.replace(/"[^"]*"/g, "")) && /Plan 1 applies/.test(v) && /Refused: /.test(v), (v.match(GERMAN) || [""])[0] + " :: " + v.slice(0, 1500));
    await p.run(() => { renderAi(); }); const s = await p.evaluate(() => document.getElementById("aiPlan").closest("label").textContent); ok(/Plan before effect/.test(s) && !GERMAN.test(s), s); eq(p.errors, []);
  });
};
