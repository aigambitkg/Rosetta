/* Automatische Updates in der Oberfläche: aus, bis die Person einschaltet; einmalige Frage; Angebot mit Notizen;
   Installieren erst nach Bestätigung, mit Eintrag im Freigabe-Protokoll, bevor die App installiert. Ohne Netz:
   die Antworten der App werden über window.__appUpdate gespielt. */
const { open, test, eq, ok } = require("./harness");

const ready = lang => [{ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: lang || "de", eingespielt: [] }) }, { path: "einstellungen/start.json", content: JSON.stringify({ erledigt: true }) }, { path: "einstellungen/meine-angaben.json", content: JSON.stringify([{ key: "Mein Name", value: "Anna Test" }]) }];
const FEAT = ["tabs", "anhaenge", "ki", "chat", "team", "protokoll", "updates"];
const OFFER = { version: "2026.12.06.1", datei: "rosetta_2026.12.06.1_all.deb", sha256: "c".repeat(64), groesse: 2 * 1048576,
  notizen: { de: "• Neu: automatische Updates", en: "• New: automatic updates" }, hinweis: { de: "", en: "" } };
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ""; }, sel);
const shown = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async function () {
  console.log("\nAutomatische Updates");

  await test("Ohne eingebauten Update-Schlüssel gibt es weder Schalter noch Frage, und nichts wird abgefragt", async () => {
    const p = await open({ files: ready() });
    await p.click("#syncPill");
    ok(!(await shown(p, "#updBox")), "Update-Bereich sichtbar");
    ok(!(await shown(p, "#updBanner")), "Frage sichtbar");
    eq(await p.posts("updateCheck"), []);
    eq(p.errors, []);
  });

  await test("Standard ist aus: einmalige Frage, „Nein, danke“ merkt sich das, keine Abfrage", async () => {
    const p = await open({ files: ready(), features: FEAT, update: { an: false, gefragt: false, gesperrt: "", letzte: "" } });
    ok(await shown(p, "#updBanner"), "Frage fehlt");
    ok((await text(p, "#updBanner")).includes("nur deine IP-Adresse"), "Hinweis, was gesendet wird, fehlt");
    await p.click("#updBannerNo");
    ok(!(await shown(p, "#updBanner")), "Frage bleibt stehen");
    eq((await p.posts()).filter(x => /^update/.test(x.type)).map(x => x.type), ["updateAsked"]);
    await wait(4500);
    eq(await p.posts("updateCheck"), [], "fragt trotz aus");
    eq(p.errors, []);
  });

  await test("Einschalten: App merkt es sich, prüft sofort, Einstellung steht im Freigabe-Protokoll", async () => {
    const p = await open({ files: ready(), features: FEAT, update: { an: false, gefragt: false, gesperrt: "", letzte: "" } });
    await p.click("#updBannerYes");
    eq(await p.posts("updateSet"), [{ type: "updateSet", an: true }]);
    eq((await p.posts("updateCheck")).length, 1, "keine Prüfung nach dem Einschalten");
    const log = (await p.logFiles()).map(f => f.inhalt).join("");
    ok(/"art":"einstellung","objekt":"Updates"/.test(log), "Einschalten fehlt im Protokoll");
    eq(p.errors, []);
  });

  await test("Angebot: Hinweis oben, Notizen und Größe in den Einstellungen; Installieren erst nach Bestätigung", async () => {
    const p = await open({ files: ready(), features: FEAT, update: { an: true, gefragt: true, gesperrt: "", letzte: new Date().toISOString() } });
    await wait(300);
    eq(await p.posts("updateCheck"), [], "heute schon geprüft, trotzdem erneut abgefragt");
    await p.evaluate(o => window.__appUpdate({ status: "neu", angebot: o }), OFFER);
    ok((await text(p, "#updBanner")).includes("Rosetta 2026.12.06.1 ist da"), "Hinweis fehlt");
    await p.click("#updBannerYes");
    await wait(200);
    ok(await shown(p, "#updOffer"), "Angebot in den Einstellungen fehlt");
    ok((await text(p, "#updOfferHead")).includes("2,0 MB"), "Größe fehlt");
    ok((await text(p, "#updOfferNotes")).includes("automatische Updates"), "Notizen fehlen");
    await p.click("#updInstall");
    await p.click("#confirmNo");
    eq(await p.posts("updateDownload"), [], "ohne Bestätigung geladen");
    await p.click("#updInstall");
    await p.click("#confirmYes");
    eq(await p.posts("updateDownload"), [{ type: "updateDownload", version: "2026.12.06.1" }]);
    await p.evaluate(() => window.__appUpdate({ status: "laedt", fortschritt: 40 }));
    ok((await text(p, "#updProgress")).includes("40 %"), "Fortschritt fehlt");
    eq(p.errors, []);
  });

  await test("Geprüfte Datei: erst Eintrag im Freigabe-Protokoll und Speichern, dann installiert die App", async () => {
    const p = await open({ files: ready(), features: FEAT, update: { an: true, gefragt: true, gesperrt: "", letzte: new Date().toISOString() } });
    await p.evaluate(o => window.__appUpdate({ status: "neu", angebot: o }), OFFER);
    await p.evaluate(o => window.__appUpdate({ status: "geladen", version: o.version, datei: o.datei, sha256: o.sha256 }), OFFER);
    await p.waitForFunction(() => window.__posts.some(x => x.type === "updateApply"), null, { timeout: 5000 });
    const posts = await p.posts();
    const iLog = posts.findIndex(x => x.type === "audit" && /"art":"update"/.test(x.zeile));
    const iApply = posts.findIndex(x => x.type === "updateApply");
    ok(iLog >= 0, "Update fehlt im Protokoll");
    ok(iLog < iApply, "App installiert, bevor das Protokoll geschrieben ist");
    ok(posts.slice(0, iApply).some(x => x.type === "save"), "vor dem Installieren nicht gespeichert");
    const e = JSON.parse(posts[iLog].zeile);
    const installed = await p.run(() => COCKPIT_VERSION);
    eq(e.daten, { von: installed, nach: "2026.12.06.1", datei: OFFER.datei, sha256: OFFER.sha256 });
    ok(e.text.includes("Signatur geprüft") && e.text.includes(OFFER.sha256), "Protokolltext unvollständig");
    eq(posts[iApply], { type: "updateApply", version: "2026.12.06.1" });
    eq(p.errors, []);
  });

  await test("Von der IT abgeschaltet: Schalter gesperrt, keine Frage, keine Abfrage", async () => {
    const p = await open({ files: ready(), features: FEAT, update: { an: false, gefragt: false, gesperrt: "verwaltung", letzte: "" } });
    ok(!(await shown(p, "#updBanner")), "Frage trotz Sperre");
    await p.click("#syncPill");
    ok(await p.evaluate(() => document.querySelector("#updOn").disabled), "Schalter nicht gesperrt");
    ok((await text(p, "#updOnHint")).includes("Verwaltung"), "Grund fehlt");
    eq((await p.posts()).filter(x => /^update/.test(x.type)), []);
    eq(p.errors, []);
  });

  await test("Englisch: Frage, Schalter und Angebot ohne deutsche Texte", async () => {
    const p = await open({ lang: "en", files: ready("en"), features: FEAT, update: { an: false, gefragt: false, gesperrt: "", letzte: "" } });
    ok((await text(p, "#updBanner")).includes("Should Rosetta show you new versions?"), "Frage nicht englisch");
    await p.click("#updBannerYes");
    await p.evaluate(o => window.__appUpdate({ status: "neu", angebot: o }), OFFER);
    await p.click("#syncPill");
    const t = await text(p, "#updBox");
    ok(t.includes("Show new versions") && t.includes("Rosetta 2026.12.06.1 is available") && t.includes("New: automatic updates") && t.includes("Install"), "Texte fehlen: " + t);
    ok(!/Neue Versionen|ist da|Installieren|Zuletzt/.test(t), "deutsche Reste: " + t);
    eq(p.errors, []);
  });
};
