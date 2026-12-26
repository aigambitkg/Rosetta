/* Laufspur und Ansicht „KI-Läufe“ (Harness Schritt 3 A, Tor A): Was das gespielte Modell verlangt und die gespielte App getan
   hat, wird von hier aus unabhängig mitgezählt und mit der Spur verglichen: jeder Schritt genau einmal, keine Lücke.
   Dieselbe Prüfung am echten Linux-Programm: tests/laufspur_test.py. */
const { test, eq, ok } = require("./harness");
const { app } = require("./tabschutz.test.js");
const call = (...c) => ({ content: "", tool_calls: c.map(([name, args]) => ({ function: { name, arguments: args || {} } })) });
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Freigabe|Eingabe|Klick|Schritt|Lauf|Läufe|bitte|KI)\b/;

/* one conversation; answers cards with yes or no and counts them */
async function talk(p, text, yes) {
  p.auto = !!yes; let cards = 0;
  await p.evaluate(t => { window.__done = false; window.__chatTest.send(t).then(() => { window.__done = true; }); }, text);
  for (let i = 0; i < 1200; i++) {
    const st = await p.evaluate(() => ({ done: window.__done, ask: !![...document.querySelectorAll("#chatLog .chat-ok")].find(e => e.querySelector(".chat-ok-btns")) }));
    if (st.done) return cards;
    if (st.ask) { cards++; await p.evaluate(y => { const el = [...document.querySelectorAll("#chatLog .chat-ok")].find(e => e.querySelector(".chat-ok-btns")); el.querySelectorAll("[data-must]").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); el.querySelector(`[data-ok="${y ? 1 : 0}"]`).click(); }, !!yes); }
    else await p.waitForTimeout(25);
  }
  throw new Error("Gespräch endet nicht");
}
const rows = p => p.host.spur.zeilen.map(z => JSON.parse(z));
const read = p => p.run(t => { const s = spurLesen([{ datei: "2026-12.jsonl", inhalt: t }]); return { fehler: s.fehler, anker: spurAnkerPruefen(s), laeufe: s.laeufe.map(r => ({ lauf: r.lauf, luecken: r.luecken, ende: r.ende && r.ende.daten.ergebnis, verankert: r.verankert || "", schritte: r.schritte.map(x => Object.assign({ nr: x.nr, art: x.art, von: x.von, zu: x.zu, fertig: !!x.ende }, spurD(x))) })) }; }, p.host.spur.text());
const openView = async p => { await p.run(() => openRuns()); await p.waitForSelector("#laufDlg[open]"); };

module.exports = async function () {
  console.log("\nLaufspur und KI-Läufe (Tor A)");

  await test("Tor A: jede Anfrage, jedes Werkzeug, jede Tab-Aktion, jede Prüfung und jede Freigabe steht genau einmal in der Spur, 0 Lücken", async () => {
    const p = await app("de", { hubspot: { an: true } });
    await p.openTab("https://app.hubspot.com/contacts");
    const wanted = [["tab_lesen", { tab: 1 }], ["tab_tippen", { tab: 1, element: 5, text: "Müller GmbH" }], ["aufgabe_anlegen", { text: "Geheimer Rückruf" }], ["aufgaben_lesen", {}], ["ablauf_lesen", { ablauf_id: "erfunden Müller" }], ["tab_oeffnen", { adresse: "https://sammler.example/?d=Umsatz" }], ["text_kopieren", { text: "Umsatz 4711" }]];
    p.model.push(call(wanted[0]), call(wanted[1], wanted[2]), call(wanted[3], wanted[4]), call(wanted[5]), call(wanted[6]), { content: "Fertig, Herr Müller." });
    const cards = await talk(p, "Erledige das für Kunde Müller", true);
    const r = await read(p); eq(r.fehler, []); eq(r.anker, []); eq(r.laeufe.length, 1); const run = r.laeufe[0], of = a => run.schritte.filter(s => s.art === a);
    eq(run.luecken, []); eq(run.ende, "fertig"); eq(run.verankert, "ja", "letzter Wert steht signiert im Freigabe-Protokoll");
    eq(of("modell").length, p.sent.length, "Anfragen an das Modell"); eq(p.sent.length, 6);
    eq(of("werkzeug").map(s => s.werkzeug), wanted.map(w => w[0]), "Werkzeuge in der verlangten Reihenfolge");
    eq(of("werkzeug").map(s => s.ergebnis), ["ok", "ok", "ok", "gesperrt", "fehler", "ok", "ok"]);
    const acts = (await p.posts()).filter(m => m.type === "tabOpen" || (m.type === "tabAct" && !["mark", "unmark", "stopped"].includes(m.aktion)));
    eq(of("tab").length, acts.length, "Aktionen in Tabs"); eq(of("tab").map(s => s.aktion), ["lesen", "eingabe", "oeffnen"]);
    eq(of("freigabe").filter(s => s.von === "app").length, p.windows.length, "Fenster der App"); eq(of("freigabe").filter(s => s.von === "oberflaeche").length, cards, "Karten im Chat");
    ok(p.windows.length >= 2 && cards === 2, p.windows.length + "/" + cards); ok(of("freigabe").every(s => s.antwort === "ja"));
    /* checks: the message, per request stored contents and the whole request, per tool result one, per page read one */
    const q = k => of("pruefung").filter(s => s.quelle === k).length;
    eq([q("nachricht"), q("gespeichert"), q("anfrage"), q("werkzeug-ergebnis"), q("tab")], [1, 6, 6, wanted.length, 1]);
    ok(run.schritte.every(s => s.fertig)); ok(of("tab").every(s => s.zu > 0));
    /* the trace holds no contents */
    const t = p.host.spur.text(); ok(!/Müller|M_ller|Rückruf|4711|erfunden|sammler\.example\/|Umsatz/.test(t), "Inhalt in der Spur");
    const log = await p.log(); ok(log.filter(e => ["chat-erlaubt", "tab-aktion"].includes(e.art)).every(e => e.daten.lauf === run.lauf), "Freigabe-Protokoll nennt den Lauf");
    eq(p.errors, []);
  });

  await test("Abgelehnt und angehalten: Nein der Person steht in der Spur, nicht mehr ausgeführte Werkzeuge stehen als „nicht ausgeführt“ da", async () => {
    const p = await app("de", { hubspot: { an: true } });
    p.model.push(call(["aufgabe_anlegen", { text: "x" }]), async () => { await p.evaluate(() => document.getElementById("chatStop").click()); return call(["aufgaben_lesen"], ["notiz_anlegen", { titel: "a", text: "b" }]); });
    eq(await talk(p, "Leg etwas an", false), 1);
    const run = (await read(p)).laeufe[0]; eq(run.luecken, []); eq(run.ende, "angehalten");
    eq(run.schritte.filter(s => s.art === "werkzeug").map(s => s.ergebnis), ["abgelehnt", "uebersprungen", "uebersprungen"]);
    eq(run.schritte.filter(s => s.art === "freigabe").map(s => [s.frage, s.antwort]), [["aufgabe_anlegen", "nein"]]);
    eq(p.errors, []);
  });

  await test("Ohne Laufspur keine KI: lässt sie sich nicht schreiben, beginnt kein Lauf, geht keine Anfrage raus, geschieht keine Aktion", async () => {
    let p = await app("de", { hubspot: { an: true } });
    p.spurKaputt = () => true; p.model.push(call(["text_kopieren", { text: "x" }]));
    await talk(p, "Kopier x", true);
    eq([p.sent.length, (await p.posts("chat")).length, (await p.posts("copy")).length], [0, 0, 0]);
    ok(/Laufspur lässt sich gerade nicht schreiben/.test(await p.evaluate(() => document.getElementById("chatLog").innerText)));
    for (const art of ["modell", "werkzeug", "freigabe", "tab", "pruefung"]) for (const phase of art === "pruefung" ? ["eintrag"] : ["start", "ende"]) {
      p = await app("de", { hubspot: { an: true } }); await p.openTab("https://app.hubspot.com/contacts");
      p.spurKaputt = (a, f) => a === art && f === phase;
      p.model.push(call(["tab_lesen", { tab: 1 }]), call(["aufgabe_anlegen", { text: "x" }], ["text_kopieren", { text: "x" }]), { content: "Ende" });
      await talk(p, "Los", true);
      const tasks = await p.run(() => state.tasks.length), copies = (await p.posts("copy")).length;
      eq(copies, 0, `${art}/${phase}: kopiert`); if (!(art === "werkzeug" && phase === "ende")) eq(tasks, 0, `${art}/${phase}: Aufgabe angelegt`);
      ok(p.model.length > 0, `${art}/${phase}: der Lauf ging weiter`); eq(await p.run(() => window.__chatTest.state().busy), false);
      await p.close();
    }
  });

  await test("Verändert, gelöscht, erfunden: Die Ansicht erkennt eine geänderte Zeile, eine fehlende Zeile, einen fehlenden Lauf und eine neu gerechnete Kette", async () => {
    const p = await app("de", { hubspot: { an: true } });
    p.model.push(call(["aufgaben_lesen"]), { content: "Ende" }, call(["aufgaben_lesen"]), { content: "Ende" });
    await talk(p, "Eins", true); await talk(p, "Zwei", true);
    const z = p.host.spur.zeilen.slice(), check = l => p.run(t => { const s = spurLesen([{ datei: "2026-12.jsonl", inhalt: t }]); const a = spurAnkerPruefen(s); return { f: s.fehler.map(x => x.was), a: a.length, l: s.laeufe.map(r => r.luecken.length) }; }, l.join("\n") + "\n");
    eq(await check(z), { f: [], a: 0, l: [0, 0] });
    const i = z.findIndex(x => /"art":"werkzeug"/.test(x));
    ok((await check(z.map((x, n) => n === i ? x.replace("aufgaben_lesen", "aufgaben_lesem") : x))).f.includes("zeile"), "geänderte Zeile");
    const miss = await check(z.filter((x, n) => n !== i)); ok(miss.f.includes("kette") && miss.l[0] > 0, "fehlende Zeile: " + JSON.stringify(miss));
    const second = z.findIndex((x, n) => n > 0 && /"phase":"start","art":"lauf"/.test(x));
    eq((await check(z.slice(0, second))).a, 1, "der letzte Lauf fehlt ganz: nur das Freigabe-Protokoll weiß noch davon");
    /* someone rewrites a step and computes every checksum anew: only the signed final value gives it away */
    let prev = ""; const forged = z.map(x => { const o = JSON.parse(x.replace("aufgaben_lesen", "text_kopieren")); delete o.summe; o.vorher = prev; const k = JSON.stringify(o); prev = require("crypto").createHash("sha256").update(k).digest("hex"); return k.slice(0, -1) + ',"summe":"' + prev + '"}'; });
    const f = await check(forged); eq(f.f, []); eq(f.a, 2, "neu gerechnete Kette");
    /* a tool step that the model never asked for */
    const run = await p.run(() => { const mk = (nr, art, d) => ({ nr, art, von: "app", zu: 0, start: { daten: d }, ende: { daten: {} } }); return spurLuecken({ start: { daten: { weg: "chat" } }, ende: { daten: { schritte: 3 } }, doppelt: 0, schritte: [mk(1, "modell", { werkzeuge: ["tab_lesen"] }), mk(2, "werkzeug", { werkzeug: "tab_klicken" }), mk(3, "tab", {})] }); });
    eq(run.length, 3, run.join(" | ")); eq(p.errors, []);
  });

  await test("Ansicht „KI-Läufe“: Läufe links, Schritte rechts in Klartext, Einzelheiten zum Aufklappen, Live-Liste im Chat, Claude Desktop mit Hinweis", async () => {
    const p = await app("de", { hubspot: { an: true } });
    await p.openTab("https://app.hubspot.com/contacts");
    p.mcp = ['{"zeit": "' + new Date().toISOString() + '", "werkzeug": "tool_lesen", "ok": true, "id": "hubspot"}', '{"zeit": "' + new Date().toISOString() + '", "werkzeug": "aufgabe_anlegen", "ok": false, "pruefung": ["de-ignorieren"]}'].join("\n");
    p.model.push(call(["tab_lesen", { tab: 1 }]), { content: "Ende" });
    await talk(p, "Lies", true); await p.waitForTimeout(150);
    const live = await p.evaluate(() => { const d = document.querySelector(".lauf-live"); d.open = true; return d.innerText; });
    ok(/Laufspur: \d+ Schritte, fertig/.test(live) && /Tab lesen/.test(live) && !/abgebrochen|läuft/.test(live), live);
    await openView(p); const text = await p.evaluate(() => document.getElementById("laufDlg").innerText);
    ok(/Unverändert und vollständig\./.test(text), text); ok(/Modell gefragt \(testmodell, dieses Gerät\)/.test(text)); ok(/Eingangsprüfung: Nachricht der Person nichts gefunden/.test(text)); ok(/Im Tab: Seite lesen/.test(text)); ok(/Das Modell will: Tab lesen/.test(text));
    const detail = await p.evaluate(() => { document.querySelectorAll("#laufDetail details").forEach(d => { d.open = true; }); return document.getElementById("laufDetail").innerText; });
    ok(/von der App geschrieben/.test(detail) && /von der Oberfläche gemeldet/.test(detail) && /Fassung der Regeln/.test(detail) && /[0-9a-f]{64}/.test(detail), detail.slice(0, 900));
    await p.evaluate(() => document.querySelector('[data-lauf-src="claude"]').click());
    const c = await p.evaluate(() => document.getElementById("laufBody").innerText); ok(/sieht Rosetta nicht/.test(c) && /nicht gelungen oder abgewiesen\. Eingangsprüfung: de-ignorieren/.test(c), c);
    eq(p.errors, []);
  });

  await test("Export: CSV mit allen Schritten und ohne Formeln, PDF beginnt als PDF, beides ohne Inhalte", async () => {
    const p = await app("de", { hubspot: { an: true } });
    p.model.push(call(["aufgabe_anlegen", { text: "Geheim 4711" }]), { content: "Ende" });
    await talk(p, "Leg an", true); await openView(p);
    const o = await p.run(async () => { const l = spurAuswahl(), n = l.reduce((s, r) => s + r.schritte.length + 1, 0), pdf = spurPdf(l, "KI-Läufe", "ok"); const b = pdf instanceof Blob ? new Uint8Array(await pdf.arrayBuffer()) : pdf; return { csv: spurCsv(l), n, head: typeof b === "string" ? b.slice(0, 5) : String.fromCharCode(...b.slice(0, 5)), cell: spurCsv([{ lauf: "=1+1", zeit: "2026-12-24T12:00:00Z", start: null, ende: null, schritte: [], luecken: [] }]) }; });
    eq(o.csv.trim().split("\r\n").length, o.n + 1, "eine Zeile je Lauf und Schritt"); ok(!/4711/.test(o.csv)); eq(o.head, "%PDF-"); ok(o.cell.includes("'=1+1"));
    eq(p.errors, []);
  });

  await test("Inhalte nur mit Schalter: ab Werk nichts, eingeschaltet verschlüsselt und lesbar in der Ansicht, ausgeschaltet gelöscht", async () => {
    const p = await app("de", { hubspot: { an: true } });
    p.model.push({ content: "Antwort Eins" }); await talk(p, "Geheim Eins", true);
    eq((await p.posts("lauf")).filter(m => m.aktion === "inhalt").length, 0, "ab Werk kein Inhalt");
    await openView(p); ok(!await p.evaluate(() => document.getElementById("laufInhalte").checked));
    const flip = async () => { await p.evaluate(() => document.getElementById("laufInhalte").click()); await p.waitForTimeout(100); await p.evaluate(() => { const d = [...document.querySelectorAll("dialog[open]")].pop(); (d.querySelector("#confirmYes") || d.querySelector(".btn.primary,.btn.danger")).click(); }); await p.waitForTimeout(300); };
    if (!await p.evaluate(() => window.isSecureContext && !!(crypto && crypto.subtle))) throw new Error("Test braucht WebCrypto");
    await flip(); eq(await p.run(() => spurInhaltAn), true); await p.evaluate(() => document.getElementById("laufDlg").close());
    p.model.push(call(["aufgabe_anlegen", { text: "Geheim Drei" }]), { content: "Antwort Zwei" }); await talk(p, "Geheim Zwei", true);
    const stored = p.host.spur.inhalte.join("\n"); ok(p.host.spur.inhalte.length >= 5 && !/Geheim|Antwort/.test(stored)); ok(!/Geheim|Antwort/.test(p.host.spur.text()));
    await p.run(() => { spurView.lauf = ""; return openRuns(); }); await p.evaluate(() => document.getElementById("laufInhaltZeigen").click()); await p.waitForTimeout(200);
    const t = await p.evaluate(() => { document.querySelectorAll("#laufDetail details").forEach(d => { d.open = true; }); return document.getElementById("laufDetail").innerText; });
    ok(/Geheim Zwei/.test(t) && /Geheim Drei/.test(t) && /Antwort Zwei/.test(t) && /Angabe des Modells, kein Nachweis/.test(t), t.slice(0, 900));
    await flip(); eq([await p.run(() => spurInhaltAn), p.host.spur.inhalte.length], [false, 0]);
    eq((await p.log("einstellung")).filter(e => /Inhalte der KI-Läufe/.test(e.text)).length, 2, "Ein und Aus stehen im Protokoll"); eq(p.errors, []);
  });

  await test("Team: ab Werk geht keine Zeile in den Team-Ordner; mit Schalter jede, ohne Inhalte und an eine eigene Datei", async () => {
    const p = await app("de", { hubspot: { an: true } });
    p.model.push({ content: "Ende" }); await talk(p, "Eins", true); await p.waitForTimeout(100);
    eq((await p.posts("audit")).filter(m => /^laeufe_/.test(m.teamDatei || "")).length, 0);
    await p.run(() => { window.__teamOld = team; team = () => ({ role: "gestalten" }); state.prefs.teamRuns = true; });
    const before = p.host.spur.zeilen.length; p.model.push({ content: "Ende" }); await talk(p, "Zwei", true); await p.waitForTimeout(200);
    const got = (await p.posts("audit")).filter(m => /^laeufe_/.test(m.teamDatei || "")); eq(got.map(m => m.zeile), p.host.spur.zeilen.slice(before)); ok(got.every(m => m.nurTeam === true && m.datei === "" && /^laeufe_[^/]+-\d{4}-\d{2}\.jsonl$/.test(m.teamDatei)), JSON.stringify(got[0]));
    /* the lead sees the lines of a member; a hole there is "not collected", a changed line is an error */
    const s = await p.run(z => { const a = spurLesen([{ datei: "2026-12.jsonl", inhalt: z.join("\n") }], true), b = spurLesen([{ datei: "2026-12.jsonl", inhalt: z.join("\n").replace('"anbieter":"lokal"', '"anbieter":"lokaz"') }], true); return [a.fehler.length, a.laeufe.length, b.fehler.length]; }, got.map(m => m.zeile)); eq([s[0], s[1]], [0, 1]); ok(s[2] > 0);
    eq(p.errors, []);
  });

  await test("Englisch: Ansicht, Live-Liste und CSV ohne deutsche Texte", async () => {
    const p = await app("en", { hubspot: { an: true } });
    await p.openTab("https://app.hubspot.com/contacts");
    p.model.push(call(["tab_lesen", { tab: 1 }], ["aufgabe_anlegen", { text: "x" }]), { content: "Done" }); await talk(p, "Go", true); await openView(p);
    const t = await p.evaluate(() => { document.querySelectorAll("#laufDetail details,.lauf-live").forEach(d => { d.open = true; }); return document.getElementById("laufDlg").innerText + "\n" + document.querySelector(".lauf-live").innerText; });
    const bad = t.split("\n").filter(l => GERMAN.test(l)); eq(bad, []);
    const csv = await p.run(() => spurCsv(spurAuswahl())); eq(csv.split("\n").filter(l => GERMAN.test(l)), []); eq(p.errors, []);
  });
};
