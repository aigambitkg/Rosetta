/* Lebende Regeln: Steckbrief je Standard, Regel-Monitor, Frische-Siegel des Team-Standards mit Ampel, Notfall-Weiter,
   Kenntnisnahme bei wesentlichen Änderungen, Regel-Version im Freigabe-Protokoll. */
const { open, test, eq, ok } = require("./harness");

const DAY = 864e5;
const setup = page => page.run(() => {
  onb().done = true;
  const add = f => { const x = normFlow(f); state.flows.push(x); return x.id; };
  add({ id: "f-angebot", title: "Angebot senden", fields: [{ name: "Kunde", required: true }], steps: [{ kind: "text", text: "Angebot für {{Kunde}}", result: "Angebot" }, { kind: "kopieren", title: "Text kopieren", text: "{{Angebot}}" }] });
  add({ id: "f-frei", title: "Notiz", fields: [{ name: "Thema" }], steps: [{ kind: "text", text: "{{Thema}}", result: "Notiz" }, { kind: "kopieren", title: "Notiz kopieren", text: "{{Notiz}}" }] });
  state.standards = normStandards([{ id: "s-angebot", kind: "prozess", title: "Angebote", flowId: "f-angebot", owner: "Lea Leitung", review: "2099-01-01", rules: [{ text: "Kunde ist kreditgeprüft.", required: true }] }]);
  commit();
});
const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const publish = (lead, essential) => lead.run(async ess => { const t = team(); t.role = "gestalten"; t.name = "Vertrieb"; const jwk = await teamKeys(); t.fp = await fingerprint(jwk); const b = await teamBuild(ess || undefined); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); }, essential || null);
const join = async (pub, opts) => { const p = await open(Object.assign({ name: "Anna Test", konto: "anna@pc", team: { dir: "/team", files: pub, protokolle: [] } }, opts || {})); await p.run(async () => { onb().done = true; await new Promise(r => setTimeout(r, 300)); await teamTrust(); await auditFlush(); }); return p; };
const receive = (page, pub, protokolle) => page.run(async a => { await teamReceive({ dir: "/team", files: a.pub, protokolle: a.protokolle || [] }); await new Promise(r => setTimeout(r, 250)); await auditFlush(); }, { pub, protokolle });
/* the seal of the cached copy ran out: as if the folder had stopped syncing some days ago */
const expire = (page, days) => page.run(d => { const now = Date.now(); teamCache.siegel = { until: new Date(now - 864e5).toISOString(), renewed: new Date(now - d * 864e5).toISOString(), days: 14 }; render(); }, days || 17);
const startRun = (page, id, vals) => page.run(a => { openRun(a.id, { vals: a.vals }); if (run.phase === "form") document.querySelector("#runGo").click(); return { phase: run.phase, stop: !!document.querySelector(".seal-stop"), titles: run.actions.map(x => x.title) }; }, { id, vals: vals || {} });
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|bitte|Regeln?|Prüfung)\b/;

module.exports = async function () {
  console.log("\nLebende Regeln");

  await test("Steckbrief: neue Regeln zählen die Version hoch, Status und Verantwortung stehen in der Datei und im Protokoll", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(async () => {
      openStdDlg("s-angebot");
      const fields = [!!document.querySelector("#sOwner"), document.querySelector("#sOwner").value, document.querySelector("#sReview").value, document.querySelector("#sStatus").value];
      document.querySelector("#sRules [data-rt]").value = "Kunde ist kreditgeprüft und bestätigt.";
      document.querySelector("#sSave").click();
      const s = state.standards.find(x => x.id === "s-angebot");
      const file = JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/standards.json").content).standards[0];
      const back = filesToState(stateToFiles(state)).state.standards[0];
      return { fields, version: s.version, from: s.validFrom, today: iso(new Date()), file: [file.verantwortlich, file.version, file.naechste_pruefung, file.status], back: [back.owner, back.version, back.review, back.status] };
    });
    eq(r.fields, [true, "Lea Leitung", "2099-01-01", "gueltig"]);
    eq([r.version, r.from], [2, r.today], "geänderte Regel: Version 2, gültig ab heute");
    eq(r.file, ["Lea Leitung", 2, "2099-01-01", undefined], "gültig ist der Normalfall und steht nicht eigens in der Datei");
    eq(r.back, ["Lea Leitung", 2, "2099-01-01", "gueltig"]);
    const e = await lastAudit(p, "standard-geaendert");
    eq([e.daten.version, e.daten.status], [2, "gueltig"]);
    ok(/Version 2/.test(e.text) && !/Lea Leitung/.test(e.text), "Protokoll nennt die Version, aber keinen Namen der verantwortlichen Person: " + e.text);
  });

  await test("Status: Ein Entwurf oder ausgelaufener Standard greift in keinem Lauf und geht nicht an die KI", async () => {
    const p = await open(); await setup(p);
    eq((await startRun(p, "f-angebot", { Kunde: "Muster" })).titles.includes("Pflicht-Regeln bestätigen"), true);
    for (const st of ["entwurf", "ausgelaufen"]) {
      const r = await p.run(st => { document.querySelector("#runDlg").close(); state.standards[0].status = st; commit(); renderStandards();
        return { rules: flowRules(state, flowById("f-angebot"), true).length, ai: standardsText(state), ctx: standardsFor(state, { flowId: "f-angebot" }).length }; }, st);
      eq([r.rules, r.ctx, /Kunde ist kreditgeprüft/.test(r.ai)], [0, 0, false], st);
    }
    const card = await p.run(() => { area = "std"; render(); return document.querySelector(".std-card .std-state").textContent; });
    eq(card, "Ausgelaufen");
  });

  await test("Regel-Monitor: fällige Prüfung, fehlende Verantwortung und Sammel-Eintrag; „Geprüft“ steht im Protokoll", async () => {
    const p = await open(); await setup(p);
    const r = await p.run(() => {
      state.standards = normStandards([
        { id: "s-faellig", title: "Fällig", owner: "Lea", review: "2026-01-01", rules: [{ text: "Regel A", required: true }] },
        { id: "s-ohne1", title: "Ohne eins", rules: [{ text: "Regel B", required: true }] },
        { id: "s-ohne2", title: "Ohne zwei", review: "2099-01-01", rules: [{ text: "Regel C", required: true }] },
        { id: "s-gut", title: "Gepflegt", owner: "Lea", review: "2099-01-01", rules: [{ text: "Regel D", required: true }] },
        { id: "s-weg", title: "Ausgelaufen", status: "ausgelaufen", rules: [{ text: "Regel E", required: true }] }]);
      const m = ruleMonitor(state);
      area = "std"; stdView = "list"; render();
      const badge = document.querySelector(".mon-open .cnt").textContent;
      document.querySelector("[data-std-view=monitor]").click();
      const rows = [...document.querySelectorAll("[data-mon-row]")].map(x => x.dataset.monRow);
      document.querySelector("[data-mon-ok=s-faellig]").click();
      document.querySelector("#monOwner").value = "Anna Test"; document.querySelector("[data-mon-bulk]").click();
      const s = id => state.standards.find(x => x.id === id);
      return { count: m.count, due: m.due.map(x => x.id), open: m.open.map(x => x.id), badge, rows, after: ruleMonitor(state).count, review: s("s-faellig").review > iso(new Date()), o1: [s("s-ohne1").owner, !!s("s-ohne1").review], o2: [s("s-ohne2").owner, s("s-ohne2").review], nothing: document.querySelector(".cov-sum-top b").textContent };
    });
    eq([r.count, r.due, r.open, r.badge], [3, ["s-faellig"], ["s-ohne1", "s-ohne2"], "3"]);
    eq(r.rows, ["s-faellig", "s-ohne1", "s-ohne2"]);
    eq([r.after, r.review, r.o1, r.o2], [0, true, ["Anna Test", true], ["Anna Test", "2099-01-01"]]);
    ok(/Nichts fällig/.test(r.nothing), r.nothing);
    const e = await lastAudit(p, "regel-geprueft");
    eq([e.objekt, e.daten.standard, e.daten.version], ["Fällig", "s-faellig", 1]);
  });

  await test("Regel-Monitor: Paket-Standard weicht ab; Paket-Fassung übernehmen zählt die Version hoch, Sprachwechsel ist kein Fehlalarm", async () => {
    const p = await open();
    const r = await p.run(() => {
      onb().done = true; installPack("dsgvo"); commit();
      const s = state.standards.find(x => x.id.startsWith("std-pk-dsgvo"));
      const fresh = { pack: ruleMonitor(state).pack.length, stamp: s.packStamp === ruleStamp(s.rules), review: s.review > iso(new Date()) };
      /* English wording of the same pack version must not count as a difference */
      const en = packStdNow(s.id).en.rules; const keep = s.rules; s.rules = en; const lang = ruleMonitor(state).pack.length; s.rules = keep;
      /* an older pack version: other rules, and the stamp of that older version */
      s.rules = normRules([{ text: "Alte Frist: 2 Monate.", required: true }]).map(x => ({ text: x.text, required: true, check: null })); s.packStamp = ruleStamp(s.rules);
      const m = ruleMonitor(state).pack;
      area = "std"; stdView = "monitor"; render();
      const text = document.querySelector(`[data-mon-pack="${s.id}"]`).closest("[data-mon-row]").querySelector(".hint").textContent;
      document.querySelector(`[data-mon-pack="${s.id}"]`).click();
      return { fresh, lang, m: m.map(x => [x.id === s.id, x.newer]), text, version: s.version, same: ruleStamp(s.rules) === packStdNow(s.id).stamps[0], after: ruleMonitor(state).pack.length };
    });
    eq(r.fresh, { pack: 0, stamp: true, review: true });
    eq([r.lang, r.m], [0, [[true, true]]]);
    ok(/neuere Fassung/.test(r.text), r.text);
    eq([r.version, r.same, r.after], [2, true, 0]);
    eq((await lastAudit(p, "standard-geaendert")).daten.paket, "dsgvo");
  });

  await test("Frische-Siegel: steht signiert im Team-Standard, ältere Rosetta-Versionen lesen ihn unverändert, ein gefälschtes Datum gilt nicht", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const pub = await publish(lead);
    const r = await lead.run(async pub => {
      const m = JSON.parse(pub[0].content), v = await verifyTeam(pub);
      const days = Math.round((new Date(m.siegel.gueltig_bis) - new Date(m.siegel.erneuert)) / 864e5);
      const old = JSON.parse(pub[0].content); delete old.siegel; const vOld = await verifyTeam([{ path: "rosetta-team.json", content: JSON.stringify(old) }].concat(pub.slice(1)));
      const fake = JSON.parse(pub[0].content); fake.siegel.gueltig_bis = new Date(Date.now() + 400 * 864e5).toISOString(); const vFake = await verifyTeam([{ path: "rosetta-team.json", content: JSON.stringify(fake) }].concat(pub.slice(1)));
      const bundle = await (async () => { let got = null; const dl = downloadFile; downloadFile = (n, c) => { got = JSON.parse(c); return true; }; await teamExport(); downloadFile = dl; return got; })();
      return { days, ok: v.ok, seal: !!v.seal, oldOk: vOld.ok, oldSeal: vOld.seal, fakeOk: vFake.ok, fakeSeal: vFake.seal, file: "siegel" in bundle.manifest };
    }, pub);
    eq([r.days, r.ok, r.seal], [14, true, true]);
    eq([r.oldOk, r.oldSeal], [true, null], "ohne Siegel bleibt der Standard gültig (Stand vor dieser Funktion)");
    eq([r.fakeOk, r.fakeSeal], [true, null], "verlängertes Datum ohne Team-Schlüssel zählt nicht als Siegel");
    eq(r.file, false, "eine Team-Datei per Mail trägt kein Siegel, weil niemand es erneuern kann");
  });

  await test("Ampel: Grün bei frischer Kopie, Gelb mit Klartext nach Ablauf; ohne Siegel gibt es keinen Fehlalarm", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const pub = await publish(lead);
    const anna = await join(pub);
    const green = await anna.run(() => { area = "start"; render(); return { st: teamFresh().state, line: (document.querySelector("[data-fresh=gruen]") || {}).textContent || "", future: teamFresh(Date.now() + 15 * 864e5).state, saved: !!JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/team-stand.json").content).stand.siegel }; });
    eq([green.st, green.future, green.saved], ["gruen", "gelb", true]);
    ok(/Team-Standard ist aktuell/.test(green.line), green.line);
    await expire(anna, 17);
    const yellow = await anna.run(() => { area = "start"; render(); const c = document.querySelector("[data-fresh=gelb]"); return c ? c.textContent : ""; });
    ok(/seit 17 Tagen nicht aktualisiert/.test(yellow) && /synchronisiert/.test(yellow), yellow);
    const none = await anna.run(() => { teamCache.siegel = null; render(); return [teamFresh().state, !!document.querySelector("[data-fresh]")]; });
    eq(none, ["ohne", false]);
  });

  await test("Rot: Ablauf mit Pflicht-Regel aus dem Team startet nach Ablauf nur per Notfall-Weiter mit Grund; alles andere läuft weiter", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const anna = await join(await publish(lead));
    eq((await startRun(anna, "f-angebot", { Kunde: "Muster" })).phase, "run", "frische Kopie: kein Halt");
    await anna.run(() => document.querySelector("#runDlg").close());
    await expire(anna, 17);
    const free = await startRun(anna, "f-frei", { Thema: "x" });
    eq([free.phase, free.stop], ["run", false], "Ablauf ohne Pflicht-Regeln des Teams: nur Warnung auf dem Start, kein Halt");
    await anna.run(() => document.querySelector("#runDlg").close());
    const s = await startRun(anna, "f-angebot", { Kunde: "Muster" });
    eq([s.phase, s.stop], ["form", true]);
    const noReason = await anna.run(() => { document.querySelector("#sealGo").click(); return run.phase; });
    eq(noReason, "form", "ohne Grund geht es nicht weiter");
    const go = await anna.run(() => { document.querySelector("#sealWhy").value = "frist"; document.querySelector("#sealGo").click(); return { phase: run.phase, free: !!document.querySelector("#sealWhy") }; });
    eq(go, { phase: "run", free: false });
    const e = await lastAudit(anna, "notfall-weiter");
    eq([e.objekt, e.daten.grund, e.daten.tage, e.daten.teamversion], ["Angebot senden", "frist", 17, 1]);
    ok(/Grund: Eine Frist läuft/.test(e.text), e.text);
    await anna.run(async () => { for (let i = 0; i < 6 && run.phase === "run"; i++) { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); document.querySelector("#runNext").click(); await new Promise(r => setTimeout(r, 30)); } });
    const l = await lastAudit(anna, "lauf");
    eq([l.daten.notfall, l.daten.teamversion, l.daten.fassungen, /^[0-9a-f]{12}$/.test(l.daten.regelstand)], ["frist", 1, ["s-angebot@1"], true]);
    ok(/Notfall-Weiter/.test(l.text) && /Team-Standard Version 1/.test(l.text), l.text);
    const head = await anna.run(a => { const f = normFlow({ id: "f-still", title: "Still", ohneKlick: true, fields: [{ name: "Betrag" }], steps: [{ kind: "aufgabe", text: "Prüfen {{Betrag}}" }] }); state.flows.push(f);
      teamCache.files = teamCache.files.slice(); const x = teamParse(teamCache.files); return runHeadless(Object.assign(f, {}), { Betrag: "1" }, "hand"); });
    eq(head, true, "ohne Klick ohne Team-Regeln läuft weiter");
  });

  await test("Erneuern: Die App der gestaltenden Person erneuert das Siegel still, veröffentlicht dabei nichts Neues; die Kopie der anderen wird wieder grün", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const pub = await publish(lead);
    const anna = await join(pub);
    /* two days later: the folder still holds version 1 with the seal of the day of publishing */
    const aged = await lead.run(async pub => { const m = JSON.parse(pub[0].content), jwk = await teamKeys(); const real = Date.now; Date.now = () => real() - 2 * 864e5; const RD = Date;
      const s = { gueltig_bis: new Date(real() + 12 * 864e5).toISOString(), erneuert: new Date(real() - 2 * 864e5).toISOString(), tage: 14 };
      const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      s.signatur = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(sealText(m, s)))); m.siegel = s; Date.now = real;
      return [{ path: "rosetta-team.json", content: JSON.stringify(m, null, 2) + "\n" }].concat(pub.slice(1)); }, pub);
    /* unpublished local change of the designing person: must not leak through a renewal */
    const posts = await lead.run(async aged => { state.standards[0].rules[0].text = "GEHEIM noch nicht veröffentlicht"; sealTried = 0; window.__posts.length = 0;
      await teamReceive({ dir: "/team", files: aged, protokolle: [] }); await new Promise(r => setTimeout(r, 200)); await auditFlush();
      return window.__posts.filter(p => p.type === "teamPublish"); }, aged);
    eq(posts.length, 1, "genau eine stille Erneuerung");
    const m2 = JSON.parse(posts[0].manifest), m1 = JSON.parse(aged[0].content);
    eq([m2.version, m2.signatur === m1.signatur, m2.siegel.gueltig_bis > m1.siegel.gueltig_bis], [1, true, true]);
    ok(!JSON.stringify(posts[0].files).includes("GEHEIM"), "Erneuern veröffentlicht nur, was schon veröffentlicht war");
    eq(posts[0].files.length, aged.length - 1, "alle veröffentlichten Dateien bleiben im Ordner");
    eq(await lead.run(async () => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === "team-veroeffentlicht").length; }), 0, "Erneuern ist kein Veröffentlichen und füllt das Protokoll nicht");
    const again = await lead.run(async f => { window.__posts.length = 0; sealTried = 0; await teamReceive({ dir: "/team", files: f, protokolle: [] }); await new Promise(r => setTimeout(r, 150)); return window.__posts.filter(p => p.type === "teamPublish").length; }, [{ path: "rosetta-team.json", content: posts[0].manifest }].concat(posts[0].files));
    eq(again, 0, "frisches Siegel wird nicht noch einmal erneuert");
    await expire(anna, 17);
    await receive(anna, [{ path: "rosetta-team.json", content: posts[0].manifest }].concat(posts[0].files));
    const r = await anna.run(async () => { await auditFlush(); return { st: teamFresh().state, version: teamCache.version, updates: auditVerify(auditFiles, false).entries.filter(e => e.art === "team-aktualisiert").length }; });
    eq(r, { st: "gruen", version: 1, updates: 0 });
  });

  await test("Alte Kopie: Ein älterer Stand im Ordner wird nicht übernommen, und sein Siegel zählt nicht", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const pub1 = await publish(lead);
    const pub2 = await lead.run(async pub1 => { await teamReceive({ dir: "/team", files: pub1, protokolle: [] }); state.standards[0].rules[0].text = "Kunde ist kreditgeprüft, neu."; const b = await teamBuild(); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); }, pub1);
    const anna = await join(pub2);
    eq(await anna.run(() => teamCache.version), 2);
    await receive(anna, pub1);
    const r = await anna.run(() => { area = "start"; render(); return { version: teamCache.version, rule: state.standards.find(x => x.id === "s-angebot").rules[0].text, warn: (document.querySelector(".team-card.warn") || {}).textContent || "" }; });
    eq([r.version, r.rule], [2, "Kunde ist kreditgeprüft, neu."]);
    ok(/älterer Stand \(Version 1\)/.test(r.warn) && /Es gilt weiter Version 2/.test(r.warn), r.warn);
  });

  await test("Kenntnisnahme: wesentliche Änderung wird einmal bestätigt, signiert im eigenen Protokoll; die Leitung sieht den Anteil, das PDF keine Namen", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    await lead.run(() => { state.prefs.teamCollect = true; });
    const pub1 = await publish(lead);
    const anna = await join(pub1), ben = await join(pub1, { name: "Ben Beispiel", konto: "ben@pc" });
    eq(await anna.run(() => !!teamAckOpen()), false, "kleine Änderungen laufen still durch");
    const pub2 = await lead.run(async pub1 => { await teamReceive({ dir: "/team", files: pub1, protokolle: [] }); state.standards[0].rules[0].text = "Kunde ist kreditgeprüft, ab 5.000 € durch die Leitung.";
      openTeamBox(); const c = document.querySelector("#teamEssential"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true }));
      document.querySelector("#teamBox [data-team=publish]").click(); const empty = window.__posts.filter(p => p.type === "teamPublish").length;
      document.querySelector("#teamEssentialText").value = "Neue Freigabegrenze für Angebote."; document.querySelector("#teamBox [data-team=publish]").click();
      await new Promise(r => setTimeout(r, 300)); await auditFlush();
      const post = window.__posts.filter(p => p.type === "teamPublish").pop();
      return { empty, files: [{ path: "rosetta-team.json", content: post.manifest }].concat(post.files), vorgaben: JSON.parse(post.files.find(f => f.path.endsWith("team-vorgaben.json")).content).kenntnisnahme, saved: JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/team.json").content).wesentliche_aenderung }; }, pub1);
    eq(pub2.empty, 0, "ohne einen Satz zur Änderung wird nicht veröffentlicht");
    eq([pub2.vorgaben.version, pub2.vorgaben.hinweis, pub2.saved.version], [2, "Neue Freigabegrenze für Angebote.", 2]);
    const teamCopy = page => page.run(() => { const f = {}; window.__posts.filter(p => p.type === "audit" && p.teamDatei).forEach(p => { f[p.teamDatei] = (f[p.teamDatei] || "") + p.zeile + "\n"; }); return Object.keys(f).map(k => ({ datei: k, inhalt: f[k] })); });
    await receive(anna, pub2.files); await receive(ben, pub2.files);
    const card = await anna.run(() => { area = "start"; render(); const c = document.querySelector(".ack-card"); return { text: c ? c.textContent : "", news: !!document.querySelector(".team-card.news") }; });
    ok(/Wesentliche Änderung im Team-Standard \(Version 2\)/.test(card.text) && /Neue Freigabegrenze/.test(card.text), card.text);
    eq(card.news, false, "nur eine Karte: die Bestätigung ersetzt „Gelesen“");
    await anna.run(async () => { document.querySelector("[data-team=ack]").click(); await auditFlush(); });
    const e = await lastAudit(anna, "kenntnisnahme");
    eq([e.daten.version, !!e.sig, await anna.run(() => [!!document.querySelector(".ack-card"), team().ack, JSON.parse(stateToFiles(state).find(f => f.path === "einstellungen/team.json").content).kenntnis_version])], [2, true, [false, 2, 2]]);
    const logs = (await teamCopy(anna)).concat(await teamCopy(ben));
    await receive(lead, pub2.files, logs);
    const m = await lead.run(async () => { const d = mgmtData(30); openMgmt(); const body = document.querySelector("#mgmtBody").textContent; const pdf = mgmtPdf();
      return { ack: d.ack, tile: /1 von 2/.test(body), hint: d.hints.find(h => /Wesentliche Änderung/.test(h)) || "", open: [...document.querySelectorAll(".ack-open li")].map(x => x.textContent), closed: !document.querySelector(".ack-open").open, pdf: pdf instanceof Blob ? await pdf.text() : typeof pdf === "string" ? pdf : Array.from(pdf, c => String.fromCharCode(c)).join("") }; });
    eq([m.ack.done, m.ack.total, m.ack.open, m.tile, m.open, m.closed], [1, 2, ["ben@pc"], true, ["ben@pc"], true]);
    ok(/1 von 2/.test(m.hint), m.hint);
    ok(/Kenntnisnahme best[^\n]*1 von 2/.test(m.pdf) && !/noch offen/.test(m.pdf), "PDF für die Leitung nennt bei der Kenntnisnahme nur den Anteil, keine Liste der Offenen");
  });

  await test("Regel ändert sich im laufenden Ablauf: Rosetta fragt die Pflicht-Regeln beim nächsten Schritt neu", async () => {
    const p = await open(); await setup(p);
    const s = await startRun(p, "f-angebot", { Kunde: "Muster" });
    eq(s.titles, ["Text vorbereiten", "Text kopieren", "Pflicht-Regeln bestätigen"]);
    const r = await p.run(async () => {
      state.standards[0].rules = [{ text: "Kunde ist kreditgeprüft.", required: true, check: null }, { text: "Angebot ist von der Leitung gesehen.", required: true, check: null }]; state.standards[0].version = 2;
      document.querySelector("#runNext").click(); await new Promise(r => setTimeout(r, 50));
      const moved = { cur: run.cur, titles: run.actions.map(x => x.title), items: run.actions[run.actions.length - 1].items.length };
      for (let i = 0; i < 6 && run.phase === "run"; i++) { document.querySelectorAll(".rs.cur [data-chk]").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); document.querySelector("#runNext").click(); await new Promise(r => setTimeout(r, 30)); }
      return { moved, phase: run.phase };
    });
    eq(r.moved, { cur: 1, titles: ["Text vorbereiten", "Text kopieren", "Geänderte Pflicht-Regeln bestätigen"], items: 2 }, "der Klick führt den Schritt nicht aus, sondern zeigt zuerst die neuen Regeln");
    eq(r.phase, "done");
    const e = await lastAudit(p, "lauf");
    eq([e.daten.regeln, e.daten.regeln_neu_bestaetigt, e.daten.fassungen], [2, true, ["s-angebot@2"]]);
  });

  await test("Englisch: Steckbrief, Regel-Monitor, Ampel, Halt und Kenntnisnahme ohne deutsche Texte", async () => {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" }); await setup(lead);
    const pub1 = await publish(lead);
    const pub2 = await lead.run(async pub1 => { await teamReceive({ dir: "/team", files: pub1, protokolle: [] }); const b = await teamBuild({ text: "New approval limit." }); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); }, pub1);
    const anna = await join(pub1, { lang: "en" });
    await receive(anna, pub2);
    const texts = await anna.run(async () => {
      const out = []; const grab = sel => document.querySelectorAll(sel).forEach(x => out.push(x.textContent.replace(/\s+/g, " ").trim()));
      state.standards.push(normStandards([{ id: "s-own", title: "Own", review: "2026-01-01", rules: [{ text: "Own rule", required: true }] }])[0]); state.standards.push(normStandards([{ id: "s-own2", title: "Own two", status: "entwurf", rules: [{ text: "Own rule 2", required: true }] }])[0]);
      area = "start"; render(); await new Promise(r => setTimeout(r, 150)); grab("[data-fresh=gruen]"); grab(".ack-card b, .ack-card p, .ack-card button");
      const now = Date.now(); teamCache.siegel = { until: new Date(now - 864e5).toISOString(), renewed: new Date(now - 17 * 864e5).toISOString(), days: 14 }; render(); await new Promise(r => setTimeout(r, 150)); grab("[data-fresh=gelb] b, [data-fresh=gelb] p");
      area = "std"; stdView = "list"; render(); await new Promise(r => setTimeout(r, 150)); grab(".mon-open"); grab(".std-profile-line");
      stdView = "monitor"; render(); await new Promise(r => setTimeout(r, 150)); grab("#stdArea .cov-sum, #stdArea h3, #stdArea .hint, #stdArea button, #stdArea .team-card");
      openStdDlg("s-own"); await new Promise(r => setTimeout(r, 150)); grab("#sProfile label, #sProfile .hint, #sStatus option"); document.querySelector("#stdDlg").close();
      openRun("f-angebot", { vals: { Kunde: "Sample" } }); document.querySelector("#runGo").click(); await new Promise(r => setTimeout(r, 150)); grab(".seal-stop b, .seal-stop span, .seal-stop label, .seal-stop option, .seal-stop button, .seal-stop small");
      document.querySelector("#sealWhy").value = "kunde"; document.querySelector("#sealGo").click(); await auditFlush();
      const e = auditVerify(auditFiles, false).entries.filter(e => e.art === "notfall-weiter").pop(); out.push(e.text); out.push(artName("notfall-weiter")); out.push(artName("kenntnisnahme")); out.push(artName("regel-geprueft"));
      return out.filter(Boolean);
    });
    ok(texts.length > 25, "zu wenige Texte geprüft: " + texts.length);
    const de = texts.filter(t => GERMAN.test(t.replace(/Angebot senden|Angebote|Vertrieb|Lea Leitung|Kunde ist kreditgeprüft\./g, "")));
    eq(de, [], "deutsche Resttexte");
    ok(texts.some(t => /Your team standard has not been updated for 17 days/.test(t)) && texts.some(t => /Emergency continue: start anyway/.test(t)) && texts.some(t => /Read and understood/.test(t)), "englische Kerntexte fehlen");
  });
};
