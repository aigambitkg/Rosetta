/* Datenhoheit und Klarheit: Vertrauensseite beim ersten Start, Hinweis bei einem abgeglichenen Datenordner,
   Umzug nur mit Prüfung, klare Begriffe. Jede Prüfung beschreibt, was eine vorsichtige Person sehen muss. */
const { open, test, eq, ok } = require("./harness");

const fresh = lang => [{ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: lang || "de" }) }];
/* set up once: the start page shows, not the first-run questions */
const ready = extra => [{ path: "einstellungen/cockpit.json", content: JSON.stringify(Object.assign({ sprache: "de", eingespielt: [] }, extra || {})) }, { path: "einstellungen/start.json", content: JSON.stringify({ erledigt: true }) }];
const synced = { pfad: "/home/anna/OneDrive/Rosetta/daten", abgleich: "OneDrive", vorschlag: "/home/anna/Rosetta/daten" };
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ""; }, sel);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== "none" && e.offsetParent !== null; }, sel);

module.exports = async function () {
  console.log("\nDatenhoheit und Klarheit");

  await test("Erster Start: zuerst die drei Zusagen, ohne Seitenleiste, dann die Fragen", async () => {
    const p = await open({ files: fresh() });
    const t = await text(p, "#startArea");
    ok(t.includes("Deine Daten bleiben auf diesem Rechner."), "Zusage 1 fehlt");
    ok(t.includes("Rosetta sendet nichts ohne dein OK."), "Zusage 2 fehlt");
    ok(t.includes("Jede Freigabe wird nachvollziehbar festgehalten."), "Zusage 3 fehlt");
    ok(t.includes("/test/daten"), "Pfad des Datenordners fehlt");
    ok(!(await visible(p, ".side-col")), "Seitenleiste lenkt beim ersten Start ab");
    await p.click("[data-onb=trusted]");
    ok((await text(p, "#startArea")).includes("Fünf kurze Fragen"), "Fragen kommen nicht");
    eq(p.errors, []);
  });

  await test("Kopfzeile sagt, wo die Daten liegen, statt Zahlen zu zählen", async () => {
    const p = await open({ files: ready() });
    eq(await text(p, "#summary"), "Lokal auf diesem Rechner · sendet nichts ohne dein OK");
    eq(p.errors, []);
  });

  await test("Abgeglichener Ordner: Warnung auf Start und Kopf, Umzug wird protokolliert und an die App gegeben", async () => {
    const p = await open({ dataDir: synced.pfad, datenordner: synced, files: ready() });
    ok((await text(p, "#startBody")).includes("Dein Datenordner wird mit OneDrive abgeglichen."), "Warnung fehlt");
    ok((await text(p, "#summary")).includes("OneDrive"), "Kopfzeile warnt nicht");
    await p.click("[data-home=move]");
    await p.waitForFunction(() => window.__posts.some(x => x.type === "dataMove"));
    const log = (await p.logFiles()).map(f => f.inhalt).join("");
    ok(log.includes("Umzug aus OneDrive"), "Entscheidung nicht im Freigabe-Protokoll");
    eq(p.errors, []);
  });

  await test("Bewusst so lassen: Hinweis verschwindet, Wahl wird gespeichert und gilt beim nächsten Start", async () => {
    const p = await open({ dataDir: synced.pfad, datenordner: synced, files: ready() });
    await p.click("[data-home=keep]");
    ok(!(await text(p, "#startBody")).includes("abgeglichen"), "Hinweis bleibt");
    await p.run(() => flushApp());
    const plans = await p.posts("save"), files = plans[plans.length - 1].plan.files;
    const cfg = JSON.parse(files.find(f => f.path === "einstellungen/cockpit.json").content);
    eq(cfg.datenordner_abgleich_bestaetigt, "OneDrive");
    const q = await open({ dataDir: synced.pfad, datenordner: synced, files: ready(cfg) });
    ok(!(await text(q, "#startBody")).includes("abgeglichen"), "Hinweis kommt nach Neustart wieder");
    eq(p.errors.concat(q.errors), []);
  });

  await test("Ohne Angabe der App erkennt Rosetta den Abgleich am Pfad und rät nur zur Wahl eines anderen Ordners", async () => {
    const p = await open({ dataDir: "C:\\Users\\anna\\OneDrive - Firma\\Dokumente\\Rosetta\\daten", files: ready() });
    const t = await text(p, "#startBody");
    ok(t.includes("OneDrive"), "Abgleich nicht erkannt");
    ok(!(await p.$("[data-home=move]")), "Umzug angeboten, obwohl die App ihn nicht kann");
    eq(p.errors, []);
  });

  await test("Nach dem Umzug: alter Ordner wird erst nach eigener Freigabe gelöscht", async () => {
    const p = await open({ dataDir: synced.vorschlag, datenordner: { pfad: synced.vorschlag, abgleich: "", alt: synced.pfad, alt_abgleich: "OneDrive" }, files: ready() });
    ok((await text(p, "#startBody")).includes("Umzug fertig"), "Abschluss fehlt");
    eq((await p.posts("dataOldRemove")).length, 0);
    await p.click("[data-home=oldRemove]");
    await p.waitForFunction(() => window.__posts.some(x => x.type === "dataOldRemove"));
    eq(p.errors, []);
  });

  await test("Englisch: Vertrauensseite und Hinweis sind vollständig übersetzt", async () => {
    const p = await open({ lang: "en", files: fresh("en"), dataDir: synced.pfad, datenordner: synced });
    const t = await text(p, "#startArea");
    ok(t.includes("Your data stays on this computer.") && t.includes("Your data folder is synced with OneDrive."), "Übersetzung fehlt");
    for (const w of ["Deine", "Rosetta sendet", "Jede Freigabe", "abgeglichen", "Verstanden"]) ok(!t.includes(w), "Deutsch übrig: " + w);
    eq(p.errors, []);
  });

  await test("Begriffe: Notizen heißen Notizen, Protokoll meint nur das Freigabe-Protokoll", async () => {
    const p = await open({ files: ready() });
    const menu = await p.evaluate(() => [...document.querySelectorAll("[data-area]")].map(b => b.textContent.trim()).join("|"));
    ok(menu.includes("Notizen"), "Menüpunkt Notizen fehlt");
    ok(!/(^|\|)Protokolle(\||$)/.test(menu), "Menüpunkt heißt noch Protokolle");
    ok((await text(p, "#startBody")).includes("Freigabe-Protokoll"), "Freigabe-Protokoll nicht auf der Startseite");
    eq(p.errors, []);
  });
};
