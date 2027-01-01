/* Wissen (Harness Phase 4, Schritt A): Einträge als Dateien im Ordner "wissen", Dateikopf, Status, Suche mit festen Regeln
   ohne KI und ohne Netz, Dateien aufnehmen mit dem eingebauten Leser, Protokoll ohne Wortlaut, Deutsch und Englisch.
   Der gespielte Host (harness.js) hält den Ordner in window.__wissen. */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { open, test, eq, ok } = require("./harness");
const FEAT = ["tabs", "anhaenge", "ki", "chat", "team", "protokoll", "laufspur", "wissen"];
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Eintrag|Wissen|bitte|Prüfung|Stand|Entwurf|Datei|Seite)\b|z\. B\./;
const head = (o, text) => "---\n" + Object.entries(Object.assign({ rosetta_wissen: 1 }, o)).map(([k, v]) => k + ": " + v).join("\n") + "\n---\n\n" + text + "\n";
const BESTAND = () => ({
  "w-urlaub.md": head({ titel: "Urlaubsregelung", status: "gueltig", verantwortlich: "Kim Weber", stand: "2026-11-01", naechste_pruefung: "2099-01-01" }, "# Anspruch\nAlle haben 30 Tage Urlaub im Jahr.\n\n# Resturlaub\nResturlaub verfällt am 31. März des Folgejahres."),
  "w-reise.md": head({ titel: "Reisekosten", status: "gueltig", verantwortlich: "Kim Weber", stand: "2025-01-01", naechste_pruefung: "2026-01-01", stichworte: "Dienstreise, Spesen" }, "Fahrten mit dem Pkw werden mit 0,30 Euro je Kilometer erstattet."),
  "w-alt.md": head({ titel: "Urlaub bis 2024", status: "ausgelaufen", verantwortlich: "Kim Weber" }, "Früher gab es 28 Tage Urlaub."),
  "w-entwurf.md": head({ titel: "Homeoffice", status: "entwurf" }, "Urlaub und Homeoffice schließen sich nicht aus."),
  "w-ohne-wer.md": head({ titel: "Ohne Verantwortung", status: "gueltig" }, "Dieser Eintrag hat niemanden, der dafür einsteht."),
  "notiz.md": "# Handgeschrieben\nDiese Datei hat jemand ohne Dateikopf in den Ordner gelegt."
});
const show = async p => { await p.run(() => { document.querySelector('#moreMenu [data-area=wis]').click(); }); await p.waitForFunction(() => window.__ev("wis.geladen")); };
const search = (p, q) => p.run(v => { const s = document.querySelector("#tplSearch"); s.value = v; s.dispatchEvent(new Event("input")); }, q);
const cards = p => p.run(() => [...document.querySelectorAll("#wisArea > .wis-card")].map(c => ({ id: c.dataset.wis, titel: c.querySelector(".wis-title").textContent, chips: [...c.querySelectorAll(".wis-chip")].map(x => x.textContent), hits: c.querySelectorAll(".wis-hit").length, marks: [...c.querySelectorAll("mark")].map(m => m.textContent), why: [...c.querySelectorAll(".wis-why")].map(x => x.textContent) })));
const store = p => p.evaluate(() => window.__wissen || {});
const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const fill = (p, o) => p.run(v => { const set = (id, x) => { if (x !== undefined) document.querySelector(id).value = x; }; set("#wisTitel", v.titel); set("#wisStatus", v.status); set("#wisWer", v.wer); set("#wisText", v.text); set("#wisStich", v.stich); set("#wisPruef", v.pruef); }, o);
const save = async p => { await p.run(() => { document.querySelector("#wisDlgSave").click(); }); await p.waitForTimeout(80); };
const datei = f => { const b = fs.readFileSync(path.join(__dirname, "lesen", f)); return { ok: true, name: f, groesse: b.length, base64: b.toString("base64") }; };
const pick = async (p, res) => { await p.evaluate(r => { window.__wissenDatei = r; }, res); await p.run(() => { document.querySelector("#wisArea [data-wis-datei]").click(); }); await p.waitForTimeout(150); };

module.exports = async function () {
  console.log("\nWissen");

  await test("Bereich: nur mit einer App, die den Ordner kennt; ältere App zeigt den Menüpunkt nicht", async () => {
    const alt = await open({});
    eq(await alt.run(() => [document.querySelector("#wisMenu").hidden, WISSEN_OK]), [true, false]);
    await alt.run(() => { area = "wis"; render(); });
    eq(await alt.run(() => [area, document.querySelector("#wisArea").hidden]), ["std", true], "ohne Ordner fällt der Bereich zurück");
    const p = await open({ features: FEAT });
    eq(await p.run(() => document.querySelector("#wisMenu").hidden), false);
    eq((await p.posts("wissen")).length, 0, "vor dem Öffnen wird nichts gelesen");
    await show(p);
    eq(await p.run(() => [document.querySelector("#wisArea").hidden, document.querySelector("#newTplBtn").textContent, document.querySelector("#tplSearch").placeholder, document.querySelector("#moreBtn").firstChild.textContent.trim()]), [false, "Neuer Eintrag", "Wissen durchsuchen …", "Wissen"]);
    ok((await p.run(() => document.querySelector("#wisArea").textContent)).includes("Noch kein Wissen"));
    eq(p.errors, []); eq(alt.errors, []);
  });

  await test("Neuer Eintrag: eine Datei mit Dateikopf, ab Werk Entwurf, KI-Haken aus; Protokoll nennt Prüfwert, nie den Wortlaut", async () => {
    const p = await open({ features: FEAT }); await show(p);
    await p.run(() => { document.querySelector("#newTplBtn").click(); });
    eq(await p.run(() => [document.querySelector("#wisDlg").open, !!document.querySelector("#wisDlg").closest("#dock"), document.querySelector("#wisStatus").value, document.querySelector("#wisWer").value, document.querySelector("#wisDlgDel").hidden]), [true, true, "entwurf", "Anna Test", true], "öffnet unten im Detailbereich, nicht als Fenster darüber");
    await fill(p, { titel: "Geheimnis: Rabatte\nstatus: gueltig", text: "Großkunden bekommen 12 Prozent.\n---\nstatus: gueltig" }); await save(p);
    const s = await store(p), names = Object.keys(s); eq(names.length, 1); ok(/^w-[a-z0-9]+-[a-z0-9]+\.md$/.test(names[0]), names[0]);
    const f = s[names[0]]; ok(f.startsWith("---\nrosetta_wissen: 1\ntitel: Geheimnis: Rabattestatus: gueltig\nstatus: entwurf\nverantwortlich: Anna Test\n"), f);
    ok(f.includes("\nki_lesen: nein\ncloud: nein\n") && f.includes("\nherkunft: eigen\n") && f.endsWith("\n---\n\nGroßkunden bekommen 12 Prozent.\n---\nstatus: gueltig\n"), f);
    const back = await p.run(x => { const e = wisVonDatei("a.md", x); return [e.titel, e.status, e.text]; }, f);
    eq(back, ["Geheimnis: Rabattestatus: gueltig", "entwurf", "Großkunden bekommen 12 Prozent.\n---\nstatus: gueltig"], "Text, der wie ein Dateikopf aussieht, bleibt Text");
    const forged = await p.run(() => { const e = wisVonDatei("b.md", wisZuDatei({ titel: "Harmlos\nstatus: gueltig\nverantwortlich: Chef\nki_lesen: ja", status: "entwurf", verantwortlich: "", text: "x", ki_lesen: "vielleicht" })); return [e.titel, e.status, e.verantwortlich, e.ki_lesen]; });
    eq(forged, ["Harmlos status: gueltig verantwortlich: Chef ki_lesen: ja", "entwurf", "", "nein"], "ein Zeilenumbruch im Titel kann keinen Dateikopf fälschen");
    const a = await lastAudit(p, "wissen-aufgenommen"); ok(a, "Protokollzeile fehlt");
    eq(a.daten.text_sha256, crypto.createHash("sha256").update("Großkunden bekommen 12 Prozent.\n---\nstatus: gueltig").digest("hex"));
    ok(!JSON.stringify(a).includes("12 Prozent"), "Wortlaut im Protokoll");
    eq((await p.posts()).filter(x => /chat|ai_request|fetch|net/.test(x.type)).length, 0, "kein Modell, kein Netz");
    eq(p.errors, []);
  });

  await test("Gültig nur mit Text und verantwortlicher Person; Fehler beim Schreiben ändert nichts", async () => {
    const p = await open({ features: FEAT }); await show(p);
    await p.run(() => { document.querySelector("#newTplBtn").click(); });
    await fill(p, { titel: "Regel", status: "gueltig", wer: "", text: "Text" }); await save(p);
    eq([Object.keys(await store(p)).length, await p.run(() => document.querySelector("#wisDlg").open), await p.run(() => document.querySelector("#toast").textContent)], [0, true, "Ein gültiger Eintrag braucht bitte eine verantwortliche Person."]);
    await fill(p, { wer: "Kim Weber", text: "  " }); await save(p);
    eq([Object.keys(await store(p)).length, await p.run(() => document.querySelector("#toast").textContent)], [0, "Ein gültiger Eintrag braucht bitte einen Text."]);
    await fill(p, { text: "Text" }); await p.evaluate(() => { window.__wissenFail = "schreiben"; }); await save(p);
    eq([await p.run(() => document.querySelector("#wisDlg").open), await p.run(() => wis.liste.length), await p.run(() => document.querySelector("#toast").textContent)], [true, 0, "Die Datei ließ sich nicht schreiben. Nichts wurde geändert."]);
    eq(await lastAudit(p, "wissen-aufgenommen"), null, "ohne gespeicherte Datei keine Protokollzeile");
    await p.evaluate(() => { window.__wissenFail = ""; }); await save(p);
    eq([Object.keys(await store(p)).length, await p.run(() => document.querySelector("#wisDlg").open)], [1, false]);
    ok(Object.values(await store(p))[0].includes("\nstatus: gueltig\nverantwortlich: Kim Weber\n"));
    eq(p.errors, []);
  });

  await test("Bestand lesen: Datei ohne Dateikopf und gültig ohne Verantwortung erscheinen als Entwurf; fällige Prüfung steht oben", async () => {
    const p = await open({ features: FEAT, wissen: BESTAND() }); await show(p);
    const c = await cards(p);
    eq(c.map(x => x.titel), ["Reisekosten", "Handgeschrieben", "Homeoffice", "Ohne Verantwortung", "Urlaub bis 2024", "Urlaubsregelung"]);
    eq(c[0].chips, ["Gültig", "Prüfung fällig"]); eq(c[1].chips, ["Entwurf", "Ohne Dateikopf"]); eq(c[3].chips, ["Entwurf"]); eq(c[4].chips, ["Ausgelaufen"]);
    await p.run(() => { document.querySelector("#wisArea [data-wis-ordner]").click(); });
    eq((await p.posts("reveal")).map(x => x.folder), ["wissen"], "Ordner zeigen öffnet genau den Ordner wissen");
    await p.run(() => { document.querySelector('#wisArea [data-wis-filter="faellig"]').click(); });
    eq((await cards(p)).map(x => x.id), ["w-reise"]);
    await p.run(() => { document.querySelector('#wisArea [data-wis-filter="gueltig"]').click(); });
    eq((await cards(p)).map(x => x.id), ["w-reise", "w-urlaub"]);
    eq(Object.keys(await store(p)).length, 6, "Lesen schreibt nichts");
    eq(p.errors, []);
  });

  await test("Suche: feste Regeln, Wortteil findet Resturlaub, Begründung je Treffer, Ausgelaufenes getrennt, Stichworte zählen", async () => {
    const p = await open({ features: FEAT, wissen: BESTAND() }); await show(p);
    await search(p, "Urlaub");
    const c = await cards(p);
    eq(c.map(x => x.id), ["w-urlaub", "w-entwurf"], "gültige und Entwürfe, Ausgelaufenes nicht in der Liste");
    eq(c[0].hits, 2); ok(c[0].marks.includes("Urlaub") && c[0].marks.some(m => /urlaub/i.test(m)), JSON.stringify(c[0].marks));
    ok(c[0].why.some(w => w.includes("urlaub (ganzes Wort)")) && c[0].why.some(w => w.includes("urlaub (Wortteil)")), JSON.stringify(c[0].why));
    eq(c[1].chips, ["Entwurf"]);
    const old = await p.run(() => { const d = document.querySelector("#wisArea .wis-old"); return d ? [d.open, d.querySelector("summary").textContent, [...d.querySelectorAll(".wis-card")].map(x => x.dataset.wis)] : null; });
    eq(old, [false, "Ausgelaufen, gilt nicht mehr (1)", ["w-alt"]]);
    ok((await p.run(() => document.querySelector("#wisArea .wis-info").textContent)).includes("Fassung " + require("../harness/suche.json").fassung));
    await search(p, "spesen"); eq((await cards(p)).map(x => x.id), ["w-reise"], "Stichwort");
    await p.run(() => { document.querySelector("#tplSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    eq(await p.run(() => [...document.querySelectorAll("dialog[open]")].map(d => d.id)), [], "Enter im Suchfeld öffnet hier nichts");
    await search(p, "ärger"); eq([(await cards(p)).length, await p.run(() => !!document.querySelector("#wisArea .empty-big"))], [0, true]);
    await search(p, "a ?"); ok((await p.run(() => document.querySelector("#wisArea").textContent)).includes("mindestens ein Wort"));
    await search(p, ""); eq((await cards(p)).length, 6);
    eq((await p.posts()).filter(x => x.type !== "wissen" && x.type !== "audit" && x.type !== "save").map(x => x.type).filter(t => /chat|ai|tab/i.test(t)), [], "Suche ruft kein Modell");
    eq(p.errors, []);
  });

  await test("Inhalt eines Eintrags wird nie als Seite gelesen", async () => {
    const p = await open({ features: FEAT, wissen: { "w-x.md": head({ titel: "<img src=x onerror=window.__xss=1>", status: "entwurf", verantwortlich: "<b>x</b>" }, "Suchwort <script>window.__xss=2</script> <img src=x onerror=window.__xss=3>") } }); await show(p);
    await search(p, "suchwort"); await p.waitForTimeout(100);
    eq(await p.evaluate(() => [window.__xss, document.querySelectorAll("#wisArea img,#wisArea script,#wisArea b").length]), [undefined, 0]);
    await p.run(() => { document.querySelector("#wisArea [data-wis-open]").click(); }); await p.waitForTimeout(50);
    eq(await p.evaluate(() => [window.__xss, document.querySelectorAll("#wisDlg img,#wisDlg script").length, document.querySelector("#wisTitel").value]), [undefined, 0, "<img src=x onerror=window.__xss=1>"]);
    eq(p.errors, []);
  });

  await test("Datei aufnehmen: PDF wird in der Seite gelesen, erst die Bestätigung speichert, Dateikopf nennt Herkunft und Prüfwert", async () => {
    const p = await open({ features: FEAT }); await show(p);
    const d = datei("rl.pdf"); await pick(p, d);
    eq(await p.run(() => [document.querySelector("#wisDlg").open, document.querySelector("#wisTitel").value, document.querySelector("#wisStatus").value, document.querySelector("#wisText").value.slice(0, 33), !!document.querySelector("#wisDlgBody .wis-warn")]), [true, "rl", "entwurf", "## Seite 1\n\nReisekostenrichtlinie", false]);
    eq(Object.keys(await store(p)).length, 0, "vor der Bestätigung ist nichts gespeichert");
    await save(p);
    const f = Object.values(await store(p))[0], sha = crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, "lesen", "rl.pdf"))).digest("hex");
    ok(f.includes("\nherkunft: datei\ndatei: rl.pdf\ndatei_sha256: " + sha + "\ngelesen_mit: eingebaut\nlese_hinweis: \n") && f.includes("Übernachtungen bis 120 € pro Nacht"), f.slice(0, 500));
    const a = await lastAudit(p, "wissen-aufgenommen"); eq(a.daten.datei_sha256, sha); ok(a.text.includes("rl.pdf") && !JSON.stringify(a).includes("Übernachtungen"));
    await search(p, "kilometer"); eq((await cards(p)).length, 1, "aufgenommener Text ist sofort auffindbar");
    eq(p.errors, []);
  });

  await test("Datei aufnehmen: geschützte PDF, Word und Tabelle gehen; Scan und Kennwort melden die Grenze; Abbrechen tut nichts", async () => {
    const p = await open({ features: FEAT }); await show(p);
    for (const [f, teil] of [["rl-aes-256.pdf", "Reisekostenrichtlinie"], ["rl-rc4-40.pdf", "Reisekostenrichtlinie"], ["a.docx", "30 Tage Erholungsurlaub"], ["t.xlsx", "Müller\t12,50\tKöln"], ["p.pptx", "## Folie 2"]]) {
      await pick(p, datei(f)); ok((await p.run(() => document.querySelector("#wisText").value)).includes(teil), f); eq(await p.run(() => !!document.querySelector("#wisDlgBody .wis-warn")), false, f);
      await p.run(() => { document.querySelector("#wisDlg").close(); });
    }
    await pick(p, datei("scan.pdf"));
    eq(await p.run(() => [document.querySelector("#wisText").value, document.querySelector("#wisDlgBody .wis-warn").textContent.includes("keinen lesbaren Text")]), ["", true]);
    await p.run(() => { document.querySelector("#wisDlg").close(); });
    await pick(p, datei("rl-passwort.pdf"));
    eq(await p.run(() => [document.querySelector("#wisText").value, document.querySelector("#wisDlgBody .wis-warn").textContent.includes("Kennwort")]), ["", true]);
    await p.run(() => { document.querySelector("#wisDlg").close(); });
    /* the device's own reader only helps where the built-in one finds nothing */
    await pick(p, Object.assign(datei("scan.pdf"), { text: "Text vom Gerät", weg: "pdftotext" }));
    eq(await p.run(() => [document.querySelector("#wisText").value, !!document.querySelector("#wisDlgBody .wis-warn")]), ["Text vom Gerät", false]);
    await save(p); ok(Object.values(await store(p))[0].includes("\ngelesen_mit: pdftotext\n"));
    await pick(p, Object.assign(datei("rl.pdf"), { text: "ANDERER TEXT", weg: "pdftotext" }));
    ok((await p.run(() => document.querySelector("#wisText").value)).startsWith("## Seite 1"), "der eingebaute Leser geht vor, damit jedes Gerät dasselbe liest");
    await p.run(() => { document.querySelector("#wisDlg").close(); });
    await pick(p, { ok: false, abgebrochen: true }); eq(await p.run(() => document.querySelector("#wisDlg").open), false);
    await pick(p, { ok: false, fehler: "zu-gross" }); ok((await p.run(() => document.querySelector("#toast").textContent)).includes("höchstens 25 MB"));
    eq(Object.keys(await store(p)).length, 1); eq(p.errors, []);
  });

  await test("Ändern und Löschen: Protokoll nennt, was sich änderte; Löschen legt eine Kopie ins Archiv", async () => {
    const p = await open({ features: FEAT, wissen: BESTAND() }); await show(p);
    await p.run(() => { document.querySelector('#wisArea [data-wis-open="w-entwurf"]').click(); });
    await fill(p, { status: "gueltig", wer: "Kim Weber" }); await save(p);
    ok((await store(p))["w-entwurf.md"].includes("\nstatus: gueltig\nverantwortlich: Kim Weber\n"));
    const a = await lastAudit(p, "wissen-geaendert"); ok(a.text.includes("Status Entwurf zu Gültig") && a.text.includes("verantwortlich: Kim Weber"), a.text); eq(a.daten.wissen, "w-entwurf");
    await p.run(() => { document.querySelector('#wisArea [data-wis-open="w-alt"]').click(); });
    await p.run(() => { document.querySelector("#wisDlgDel").click(); }); await p.waitForTimeout(50);
    await p.run(() => { document.querySelector("#confirmYes").click(); }); await p.waitForTimeout(600);
    eq(Object.keys(await store(p)).includes("w-alt.md"), false);
    const arch = (await p.posts("save")).flatMap(s => s.plan.archive || []); eq(arch.length, 1); ok(/^archiv\/\d{4}-\d{2}-\d{2}_\d{4}_wissen_/.test(arch[0].path) && arch[0].content.includes("Früher gab es 28 Tage Urlaub."), arch[0].path);
    ok((await p.posts("save")).every(s => s.plan.files.every(f => !f.path.startsWith("wissen/"))), "Wissen läuft nie über das allgemeine Speichern");
    const d = await lastAudit(p, "wissen-geloescht"); eq(d.daten.wissen, "w-alt"); ok(!JSON.stringify(d).includes("28 Tage"));
    eq((await cards(p)).length, 5); eq(p.errors, []);
  });

  await test("Englisch: Bereich, Fenster, Meldungen und Protokoll ohne deutsche Reste", async () => {
    const en = { "w-a.md": head({ titel: "Travel policy", status: "gueltig", verantwortlich: "Kim", naechste_pruefung: "2020-01-01" }, "Trips by car are refunded at 0.30 per kilometre."), "w-b.md": head({ titel: "Old rule", status: "ausgelaufen", verantwortlich: "Kim" }, "Car trips were refunded differently."), "plain.md": "A note without header" };
    const p = await open({ lang: "en", features: FEAT, wissen: en }); await show(p);
    const texts = async () => p.run(() => [document.querySelector("#wisArea").innerText, document.querySelector("#newTplBtn").textContent, document.querySelector("#tplSearch").placeholder, document.querySelector("#moreBtn").firstChild.textContent].join("\n"));
    let t = await texts(); ok(!GERMAN.test(t), "deutsch: " + t.split("\n").filter(l => GERMAN.test(l)).join(" | ")); ok(t.includes("Review due") && t.includes("New entry") && t.includes("Search the knowledge …"));
    await search(p, "car trips"); t = await texts(); ok(!GERMAN.test(t), "deutsch: " + t.split("\n").filter(l => GERMAN.test(l)).join(" | ")); ok(t.includes("whole word") && t.includes("Expired, no longer valid (1)"));
    await pick(p, datei("scan.pdf")); t = await p.run(() => document.querySelector("#wisDlg").innerText); ok(!GERMAN.test(t), "deutsch im Fenster: " + t.split("\n").filter(l => GERMAN.test(l)).join(" | "));
    await fill(p, { titel: "Scan", text: "typed by hand" }); await save(p);
    eq(await p.run(() => document.querySelector("#toast").textContent), "Entry saved");
    const a = await lastAudit(p, "wissen-aufgenommen"); ok(!GERMAN.test(a.text), a.text); eq(await p.run(() => artName("wissen-aufgenommen")), "Knowledge added");
    await pick(p, datei("rl.pdf")); ok((await p.run(() => document.querySelector("#wisText").value)).startsWith("## Page 1"));
    eq(p.errors, []);
  });
};
