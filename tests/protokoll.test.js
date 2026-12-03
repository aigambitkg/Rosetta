/* Freigabe-Protokoll: Kette, Signatur je Person, Wasserstand, Team-Kopie, Identität, Gegenzeichnung.
   Jede Prüfung beschreibt einen Angriff oder eine Panne und was Rosetta dann zeigen muss. */
const { open, test, eq, ok } = require("./harness");

const YEAR = String(new Date().getFullYear());
const FILE = YEAR + ".jsonl";
/* the check of version 2026-12-01.9, rebuilt here: the previous version must read new lines without a false alarm */
const oldCheck = async page => page.run(files => {
  let prev = null;
  for (const e of auditParse(Object.keys(files).sort().map(k => files[k]).join("")).entries) {
    if (sha256hex(JSON.stringify([e.nr, e.zeit, e.wer, e.konto, e.art, e.objekt, e.text, e.daten || null, e.vorher])) !== e.hash) return "geändert " + e.nr;
    if (prev ? (e.nr !== prev.nr + 1 || e.vorher !== prev.hash) : (e.nr !== 1 || e.vorher !== "0".repeat(64))) return "kette " + e.nr;
    prev = e;
  }
  return "ok";
}, Object.fromEntries((await page.logFiles()).map(f => [f.datei, f.inhalt])));
const write = (page, n, label) => page.run(async a => { for (let i = 0; i < a.n; i++) audit("einstellung", a.label || "Test", "Eintrag " + (i + 1)); await auditFlush(); return auditHead; }, { n, label });
const cockpit = mark => ({ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: "de", eingespielt: [], freigaben_stand: mark }) });
/* what the app holds after a session: the saved settings files and the log */
async function saved(page) {
  await page.run(async () => { await auditFlush(); flushApp(); });
  const plans = await page.posts("save");
  return { files: plans[plans.length - 1].plan.files, protokoll: await page.logFiles() };
}

module.exports = async function () {
  console.log("\nFreigabe-Protokoll");

  await test("Jede Zeile ist signiert, der Schlüssel steht einmal in der Kette", async () => {
    const p = await open();
    await write(p, 3);
    const lines = (await p.logFiles())[0].inhalt.trim().split("\n").map(l => JSON.parse(l));
    eq(lines.map(e => e.art), ["protokoll-beginn", "schluessel", "einstellung", "einstellung", "einstellung"]);
    ok(lines.every(e => e.sig && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(e.sk)), "Zeile ohne Signatur");
    const d = await p.run(async () => { const c = await auditOwnDeep(); return { clean: c.clean, signed: c.sig.signed, unsigned: c.sig.unsigned, code: c.sig.code, mine: auditKey.code }; });
    eq(d, { clean: true, signed: 5, unsigned: 0, code: d.mine, mine: d.mine });
    eq(p.errors, []);
  });

  await test("Die Vorversion liest die neuen Zeilen ohne Fehlalarm (Rückweg, PACE C)", async () => {
    const p = await open();
    await write(p, 4);
    eq(await oldCheck(p), "ok");
  });

  await test("Ein Protokoll der Vorversion (ohne Signatur) läuft weiter, neue Zeilen sind signiert", async () => {
    const old = await open();
    const legacy = await old.run(() => { let prev = AUDIT_GENESIS; const out = []; for (let i = 1; i <= 3; i++) { const e = { nr: i, zeit: new Date(Date.now() - 1e6 + i).toISOString(), wer: "Anna Test", konto: "anna@pc", art: i === 1 ? "protokoll-beginn" : "lauf", objekt: "Alt", text: "alt " + i, vorher: prev }; e.hash = sha256hex(auditCanon(e)); prev = e.hash; out.push(JSON.stringify(e)); } return out.join("\n") + "\n"; });
    const p = await open({ protokoll: [{ datei: FILE, inhalt: legacy }] });
    await write(p, 2);
    const d = await p.run(async () => { const c = await auditOwnDeep(); return { clean: c.clean, signed: c.sig.signed, unsigned: c.sig.unsigned, stripped: c.sig.stripped, count: c.count }; });
    eq(d, { clean: true, signed: 3, unsigned: 3, stripped: 0, count: 6 });
  });

  await test("Angriff: fremde Person schreibt die Kette um und rechnet alle Prüfsummen neu (bisher unbemerkt)", async () => {
    const p = await open();
    await write(p, 3);
    const r = await p.run(async () => {
      const es = auditParse(Object.values(auditFiles).join("")).entries; let prev = AUDIT_GENESIS;
      const forged = es.map(e => { const x = Object.assign({}, e, { text: e.art === "einstellung" ? "nachträglich geändert" : e.text, vorher: prev }); x.hash = sha256hex(auditCanon(x)); prev = x.hash; return x; });
      const chain = auditVerify({ "x.jsonl": forged.map(x => JSON.stringify(x)).join("\n") + "\n" }, false);
      const sig = await auditSigs(chain.entries);
      return { ketteAlleinMerktEs: !chain.ok, signaturMerktEs: sig.bad.length > 0, bad: sig.bad.length };
    });
    eq(r.ketteAlleinMerktEs, false, "die Kette allein erkennt das nicht (das war die Lücke)");
    ok(r.signaturMerktEs && r.bad >= 3, "die Signatur muss es erkennen");
  });

  await test("Angriff: Signaturen entfernt und Kette neu berechnet, eigenes Protokoll: Wasserstand schlägt an", async () => {
    const a = await open();
    await write(a, 3);
    const s = await saved(a);
    const stripped = await a.run(text => { let prev = AUDIT_GENESIS; return auditParse(text).entries.map(e => { const x = Object.assign({}, e, { wer: "Jemand Anderes", vorher: prev }); delete x.sig; delete x.sk; x.hash = sha256hex(auditCanon(x)); prev = x.hash; return JSON.stringify(x); }).join("\n") + "\n"; }, s.protokoll[0].inhalt);
    const p = await open({ files: s.files, protokoll: [{ datei: FILE, inhalt: stripped }] });
    const before = await p.run(async () => { const c = await auditOwnDeep(); return { chain: c.ok, clean: c.clean, kind: c.tail.kind }; });
    eq(before, { chain: true, clean: false, kind: "ersetzt" });
    await write(p, 1);
    const arts = (await p.logFiles())[0].inhalt.trim().split("\n").map(l => JSON.parse(l).art);
    eq(arts[0], "protokoll-luecke", "die Lücke muss als erster neuer Eintrag in der Kette stehen");
  });

  await test("Panne oder Angriff: Ende des Protokolls fehlt (bisher unbemerkt)", async () => {
    const a = await open();
    await write(a, 4);
    const s = await saved(a);
    const lines = s.protokoll[0].inhalt.trim().split("\n");
    const cut = lines.slice(0, lines.length - 2).join("\n") + "\n";
    const p = await open({ files: s.files, protokoll: [{ datei: FILE, inhalt: cut }] });
    const before = await p.run(async () => { const c = await auditOwnDeep(); return { chain: c.ok, clean: c.clean, kind: c.tail.kind, nr: c.tail.nr, last: c.tail.last }; });
    eq(before, { chain: true, clean: false, kind: "gekuerzt", nr: lines.length, last: lines.length - 2 });
    await write(p, 1);
    const after = await p.run(async () => { const c = await auditOwnDeep(); return { clean: c.clean, gaps: c.gaps.length, daten: c.gaps[0].daten.erwartet_nr }; });
    eq(after, { clean: true, gaps: 1, daten: lines.length }, "nach dem Eintrag ist die Kette wieder gültig, die Lücke bleibt sichtbar");
  });

  await test("Panne oder Angriff: ganzes Protokoll gelöscht (bisher sah das aus wie ein neues)", async () => {
    const a = await open();
    await write(a, 2);
    const s = await saved(a);
    const p = await open({ files: s.files, protokoll: [] });
    eq(await p.run(() => auditTailState().kind), "gekuerzt");
    await write(p, 1);
    const arts = (await p.logFiles())[0].inhalt.trim().split("\n").map(l => JSON.parse(l).art);
    eq(arts.slice(0, 2), ["protokoll-beginn", "protokoll-luecke"]);
  });

  await test("Unverändertes Protokoll nach Neustart: kein Fehlalarm, Schlüssel bleibt derselbe", async () => {
    const a = await open();
    await write(a, 2);
    const code = await a.run(() => auditKey.code);
    const s = await saved(a);
    ok(s.files.some(f => f.path === "einstellungen/protokoll-schluessel.json"), "Schlüsseldatei fehlt im Speicherplan");
    const p = await open({ files: s.files, protokoll: s.protokoll });
    await write(p, 1);
    const d = await p.run(async () => { const c = await auditOwnDeep(); return { clean: c.clean, gaps: c.gaps.length, code: auditKey.code, codes: c.sig.codes.length, keys: c.entries.filter(e => e.art === "schluessel").length }; });
    eq(d, { clean: true, gaps: 0, code, codes: 1, keys: 1 });
  });

  await test("Signieren scheitert: die Zeile wird trotzdem geschrieben (das Protokoll hängt nie an der Signatur)", async () => {
    const p = await open();
    await write(p, 1);
    await p.run(async () => { crypto.subtle.sign = () => Promise.reject(new Error("kaputt")); audit("einstellung", "Test", "ohne Signatur"); await auditFlush(); });
    const last = JSON.parse((await p.logFiles())[0].inhalt.trim().split("\n").pop());
    eq([last.text, last.sig === undefined], ["ohne Signatur", true]);
    eq(await oldCheck(p), "ok");
    eq(await p.run(() => auditVerify(auditFiles, false).ok), true);
  });

  await test("Schlüssel und Wasserstand verlassen den Rechner nicht (nicht im Team-Standard)", async () => {
    const p = await open();
    await write(p, 1);
    const r = await p.run(async () => { const t = team(); t.role = "gestalten"; t.name = "Vertrieb"; const jwk = await teamKeys(); t.fp = await fingerprint(jwk); const b = await teamBuild(); return { paths: b.files.map(f => f.path), all: JSON.stringify(b) , d: JSON.parse(auditKeyJson()).schluessel.d }; });
    ok(!r.paths.some(x => /schluessel|cockpit\.json/.test(x)), "Schlüssel- oder Einstellungsdatei im Team-Standard");
    ok(!r.all.includes(r.d), "privater Schlüssel im Team-Standard");
  });

  /* ---------- team ---------- */
  async function teamSetup() {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc" });
    const pub = await lead.run(async () => { const t = team(); t.role = "gestalten"; t.name = "Vertrieb"; const jwk = await teamKeys(); t.fp = await fingerprint(jwk); state.prefs.teamCollect = true; const b = await teamBuild(); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); });
    const anna = await open({ name: "Anna Test", konto: "anna@pc", team: { dir: "/team", files: pub, protokolle: [] } });
    await anna.run(async () => { await new Promise(r => setTimeout(r, 300)); await teamTrust(); await auditFlush(); });
    return { lead, anna, pub };
  }
  const teamCopy = page => page.run(() => { const f = {}; window.__posts.filter(p => p.type === "audit" && p.teamDatei).forEach(p => { f[p.teamDatei] = (f[p.teamDatei] || "") + p.zeile + "\n"; }); return Object.keys(f).map(k => ({ datei: k, inhalt: f[k] })); });
  const receive = (page, pub, protokolle) => page.run(async a => { await teamReceive({ dir: "/team", files: a.pub, protokolle: a.protokolle }); await new Promise(r => setTimeout(r, 200)); await auditFlush(); }, { pub, protokolle });
  const teamView = page => page.run(async () => (await auditTeamDeep()).map(c => ({ person: c.person, clean: c.clean, id: c.id.state, why: auditProblem(c), n: c.count })));

  await test("Team: Einträge gehen signiert in den Team-Ordner, Identität zuerst „nicht bestätigt“", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(anna, 3);
    const copy = await teamCopy(anna);
    eq(copy.map(f => f.datei), ["anna@pc-" + FILE]);
    await receive(lead, pub, copy);
    const v = await teamView(lead);
    eq(v.map(c => [c.person, c.clean, c.id]), [["anna@pc", true, "offen"]]);
  });

  await test("Team: Leitung bestätigt den Code, danach „bestätigt“ und in den signierten Vorgaben für alle", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(anna, 2);
    const copy = await teamCopy(anna);
    await receive(lead, pub, copy);
    const code = await anna.run(() => auditKey.code);
    await lead.run(async code => { auditView.src = "team"; openAudit(); await auditDeepRefresh(); const b = document.querySelector("[data-audit-confirm]"); if (!b || b.dataset.code !== code) throw new Error("Knopf zum Bestätigen fehlt oder zeigt einen anderen Code"); b.click(); await new Promise(r => setTimeout(r, 100)); document.querySelector("#confirmYes").click(); await new Promise(r => setTimeout(r, 200)); await auditFlush(); }, code);
    const v = await teamView(lead);
    eq(v.map(c => [c.person, c.id]), [["anna@pc", "bestaetigt"]]);
    const r = await lead.run(async () => { const b = await teamBuild(); const f = b.files.find(x => x.path.endsWith("team-vorgaben.json")); return { vorgaben: JSON.parse(f.content), log: auditVerify(auditFiles, false).entries.map(e => e.art) }; });
    eq(r.vorgaben.mitglieder.map(m => [m.person, m.name, m.code]), [["anna@pc", "Anna Test", code]]);
    eq(r.vorgaben.gestaltung, "lea@pc");
    ok(r.log.includes("mitglied-bestaetigt"), "die Bestätigung steht nicht im Protokoll");
  });

  await test("Team-Angriff: jemand mit Schreibzugriff ersetzt Annas Kopie durch eine selbst signierte", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(anna, 2);
    const copy = await teamCopy(anna);
    await receive(lead, pub, copy);
    await lead.run(async code => { state.prefs.teamMembers = [{ person: "anna@pc", name: "Anna Test", code, am: "2026-12-03" }]; }, await anna.run(() => auditKey.code));
    const mallory = await open({ name: "Anna Test", konto: "anna@pc" });
    await write(mallory, 4);
    const fake = (await mallory.logFiles()).map(f => ({ datei: "anna@pc-" + f.datei, inhalt: f.inhalt }));
    await receive(lead, pub, fake);
    const v = await teamView(lead);
    eq(v.map(c => [c.person, c.id]), [["anna@pc", "gewechselt"]], "ein fremder Schlüssel muss auffallen");
  });

  await test("Team: Gegenzeichnung, danach fällt ein von Anna selbst gekürztes oder umgeschriebenes Protokoll auf", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(anna, 4);
    const copy = await teamCopy(anna);
    await receive(lead, pub, copy);
    const w = await lead.run(() => auditVerify(auditFiles, false).entries.filter(e => e.art === "gegenzeichnung").map(e => [e.daten.person, e.daten.nr]));
    const n = copy[0].inhalt.trim().split("\n").length;
    eq(w, [["anna@pc", n]], "die Leitung muss Annas Stand einmal gegenzeichnen");
    await receive(lead, pub, copy);
    eq(await lead.run(() => auditVerify(auditFiles, false).entries.filter(e => e.art === "gegenzeichnung").length), 1, "höchstens einmal am Tag");
    const leadCopy = (await teamCopy(lead));
    /* Anna shortens her own log by two entries and keeps writing: every signature is valid, the chain is valid */
    const lines = copy[0].inhalt.trim().split("\n");
    const anna2 = await open({ name: "Anna Test", konto: "anna@pc", files: (await saved(anna)).files.filter(f => !f.path.endsWith("cockpit.json")).concat([cockpit(undefined)]), protokoll: [{ datei: FILE, inhalt: lines.slice(0, n - 2).join("\n") + "\n" }], team: { dir: "/team", files: pub, protokolle: [] } });
    await anna2.run(async () => { await new Promise(r => setTimeout(r, 300)); audit("einstellung", "Test", "anderer Verlauf"); await auditFlush(); });
    const rewritten = [{ datei: "anna@pc-" + FILE, inhalt: (await anna2.logFiles())[0] ? lines.slice(0, n - 2).join("\n") + "\n" + (await anna2.logFiles())[0].inhalt : "" }];
    await receive(lead, pub, rewritten.concat(leadCopy));
    const v = await teamView(lead);
    const a = v.find(c => c.person === "anna@pc");
    eq(a.clean, false, "umgeschriebenes Protokoll muss auffallen");
    ok(/umgeschrieben|fehlen/.test(a.why), a.why);
  });

  await test("Team: alle zeichnen das Protokoll der Leitung gegen (niemand prüft sich nur selbst)", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(lead, 2);
    const pub2 = await lead.run(async () => { const b = await teamBuild(); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); });
    const leadCopy = await teamCopy(lead);
    ok(leadCopy.length === 1 && leadCopy[0].datei === "lea@pc-" + FILE, "Leitung schreibt selbst in den Team-Ordner");
    await receive(anna, pub2, leadCopy);
    const w = await anna.run(() => auditVerify(auditFiles, false).entries.filter(e => e.art === "gegenzeichnung").map(e => e.daten.person));
    eq(w, ["lea@pc"]);
  });

  await test("Team-Panne: Ordner war zeitweise nicht erreichbar, Zeilen kommen später und in anderer Reihenfolge", async () => {
    const { lead, anna, pub } = await teamSetup();
    await write(anna, 5);
    const all = (await teamCopy(anna))[0].inhalt.trim().split("\n");
    const holes = all.filter((_, i) => i !== 2 && i !== 3);
    /* before: a team copy with holes showed "Einträge fehlen" forever. Now Anna's app hands in what is missing */
    await anna.run(() => { window.__posts.length = 0; auditTeamSent.clear(); });
    await receive(anna, pub, [{ datei: "anna@pc-" + FILE, inhalt: holes.join("\n") + "\n" }]);
    const sent = (await anna.posts("audit")).filter(p => p.nurTeam).map(p => JSON.parse(p.zeile).nr);
    eq(sent, [JSON.parse(all[2]).nr, JSON.parse(all[3]).nr]);
    const late = holes.concat([all[3], all[2], all[2]]).join("\n") + "\n";
    await receive(lead, pub, [{ datei: "anna@pc-" + FILE, inhalt: late }]);
    const v = await teamView(lead);
    eq(v.map(c => [c.person, c.clean, c.n]), [["anna@pc", true, all.length]], "späte und doppelte Zeilen sind kein Alarm");
    await receive(lead, pub, [{ datei: "anna@pc-" + FILE, inhalt: holes.join("\n") + "\n" }]);
    eq((await teamView(lead))[0].clean, false, "eine echte Lücke bleibt ein Alarm");
  });

  await test("Englisch: Statuszeile und Protokolltexte sind übersetzt", async () => {
    const p = await open({ lang: "en" });
    await write(p, 1);
    const r = await p.run(async () => { openAudit(); await auditDeepRefresh(); return { head: document.querySelector("#auditHead").textContent, key: auditVerify(auditFiles, false).entries.find(e => e.art === "schluessel").text }; });
    ok(/Unchanged/.test(r.head) && /signed with code/.test(r.head) && /Your key code/.test(r.head), r.head);
    ok(/^From here on entries are signed/.test(r.key), r.key);
  });
};
