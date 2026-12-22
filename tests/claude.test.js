/* Claude Desktop verbinden: Zustände, Aufklärung vor dem Verbinden, Trennen, Hilfe, Deutsch und Englisch.
   Die Antworten der App werden über window.__appClaude gespielt; nichts wird gesendet. */
const { open, test, eq, ok } = require("./harness");
const fs = require("fs"), path = require("path");
const FEAT = ["tabs", "anhaenge", "ki", "chat", "team", "protokoll", "claude"];
const MCP = /^VERSION = "([^"]+)"/m.exec(fs.readFileSync(path.join(__dirname, "..", "mcp", "rosetta_mcp.py"), "utf8"))[1];
const OFF = { an: false, seit: "", zuletzt: "", version: "", programm: true, datei: true };
const WAIT = Object.assign({}, OFF, { an: true, seit: "2026-12-22T10:00:00" });
const LIVE = Object.assign({}, WAIT, { zuletzt: "2026-12-22T10:05:00", version: MCP });
const box = p => p.evaluate(() => document.querySelector("#claudeBox").innerText);
const say = (p, s) => p.evaluate(x => window.__appClaude(x), s);
const has = (p, act) => p.evaluate(a => !!document.querySelector(`#claudeBox [data-claude=${a}]`), act);
const settings = async o => { const p = await open(Object.assign({ features: FEAT, claude: OFF }, o)); await p.click("#syncPill"); return p; };
const audits = async p => { await p.run(() => auditFlush()); const f = await p.logFiles(); return f.length ? f[0].inhalt.trim().split("\n").map(l => JSON.parse(l)).filter(e => e.objekt === "Claude Desktop") : []; };

module.exports = async function () {
  console.log("\nClaude Desktop verbinden");

  await test("Ohne die Funktion der App gibt es keinen Knopf, nur den Hinweis auf die App", async () => {
    const p = await settings({ features: ["ki"] });
    ok(/installierten Rosetta-App/.test(await box(p)), "Hinweis fehlt");
    ok(!(await has(p, "verbinden")), "Knopf sichtbar");
    eq((await p.posts()).filter(x => /^claude/.test(x.type)), []);
    eq(p.errors, []);
  });

  await test("Verbinden klärt zuerst auf; erst das Ja sendet den Auftrag und steht im Protokoll", async () => {
    const p = await settings();
    ok(/Nicht verbunden/.test(await box(p)), "Zustand fehlt");
    await p.click("#claudeBox [data-claude=verbinden]");
    const text = await p.evaluate(() => document.querySelector("#claudeDlg").innerText);
    for (const want of [/an Anthropic in die Cloud/, /Platzhalter/, /erkennt nicht jede/, /Team oder Enterprise/, /Free, Pro und Max/, /Websuche/, /nur, wenn du sie hier erlaubst/, /jederzeit trennen/]) ok(want.test(text), "fehlt: " + want);
    eq(await p.evaluate(() => document.activeElement.id), "claudeNo", "Vorgabe");
    await p.click("#claudeNo");
    eq(await p.posts("claudeConnect"), [], "ohne Ja gesendet");
    eq(await audits(p), []);
    await p.click("#claudeBox [data-claude=verbinden]");
    await p.click("#claudeYes");
    eq((await p.posts("claudeConnect")).length, 1);
    ok(/eingeschaltet/.test((await audits(p))[0].text), "Protokoll");
    eq(p.errors, []);
  });

  await test("Die Aufklärung sagt, was erlaubt ist und ob der Schutz aus ist", async () => {
    const p = await settings();
    await p.run(() => { state.prefs.kiTasks = true; state.prefs.ai = state.prefs.ai || normAi(); state.prefs.ai.mcp = false; });
    await p.click("#claudeBox [data-claude=verbinden]");
    const text = await p.evaluate(() => document.querySelector("#claudeDlg").innerText);
    ok(/Dazu Aufgaben, weil du das erlaubt hast/.test(text), "Aufgaben");
    ok(/im Klartext/.test(text) && !/ersetzt Rosetta vorher/.test(text), "Schutz aus");
  });

  await test("Wartet, verbunden, veraltet, getrennt: Die Anzeige folgt nur dem, was die App meldet", async () => {
    const p = await settings();
    await say(p, Object.assign({ aktion: "claudeConnect", weg: "geoeffnet", fehler: "" }, WAIT));
    ok(/Wartet auf Claude/.test(await box(p)) && /Installieren/.test(await box(p)), "wartet");
    await p.waitForFunction(() => window.__posts.some(x => x.type === "claudeStatus"), null, { timeout: 6000 });
    await say(p, Object.assign({ aktion: "claudeStatus" }, LIVE));
    ok(/Verbunden, zuletzt genutzt am/.test(await box(p)) && !(await has(p, "verbinden")) && await has(p, "trennen"), "verbunden");
    await say(p, Object.assign({ aktion: "claudeStatus" }, LIVE, { version: "2026-12-01.9" }));
    ok(/veraltet/.test(await box(p)) && await has(p, "erneuern"), "veraltet");
    await say(p, Object.assign({ aktion: "claudeStatus" }, LIVE, { version: "2099-01-01.1" }));
    ok(/Verbunden, zuletzt/.test(await box(p)), "neuere Fassung ist nicht veraltet");
    await p.click("#claudeBox [data-claude=trennen]");
    eq((await p.posts("claudeDisconnect")).length, 1);
    await say(p, Object.assign({ aktion: "claudeDisconnect" }, OFF));
    ok(/Nicht verbunden/.test(await box(p)), "getrennt");
    ok((await audits(p)).some(e => /getrennt/.test(e.text)), "Protokoll");
    eq(p.errors, []);
  });

  await test("Claude Desktop fehlt: Hinweis und offene Hilfe mit Download-Seite und Datei", async () => {
    const p = await settings({ claude: Object.assign({}, OFF, { programm: false }) });
    ok(/nicht gefunden/.test(await box(p)), "Hinweis");
    await say(p, Object.assign({ aktion: "claudeConnect", weg: "fehlt" }, WAIT, { programm: false }));
    ok(await p.evaluate(() => document.querySelector("#claudeBox .cla-help").open), "Hilfe zu");
    await p.click("#claudeBox [data-claude=laden]");
    eq((await p.posts("open")).pop().url, "https://claude.com/download");
    await p.click("#claudeBox [data-claude=datei]");
    eq((await p.posts("claudeFile")).length, 1);
    await say(p, Object.assign({ aktion: "claudeFile", fehler: "Die Datei Rosetta.mcpb fehlt in dieser Installation. Bitte installiere Rosetta neu." }, WAIT));
    ok(/Wartet/.test(await box(p)), "Zustand nach Fehler");
  });

  await test("Alles auch auf Englisch, ohne deutsche Reste", async () => {
    const p = await settings({ lang: "en" });
    const german = /\b(und|der|die|das|nicht|mit|für|Verbinden|Trennen|Datei|wird)\b|[äöüß]/;
    const seen = [await box(p)];
    await p.click("#claudeBox [data-claude=verbinden]");
    seen.push(await p.evaluate(() => document.querySelector("#claudeDlg").innerText));
    await p.click("#claudeNo");
    for (const s of [Object.assign({ aktion: "claudeConnect", weg: "fehlt" }, WAIT, { programm: false }), Object.assign({ aktion: "claudeStatus" }, LIVE), Object.assign({ aktion: "claudeStatus" }, LIVE, { version: "2026-01-01.1" })]) { await say(p, s); seen.push(await box(p)); }
    seen.forEach(t => ok(!german.test(t), "deutsch: " + (german.exec(t) || [])[0] + " in " + t));
    ok(/Connected, last used/.test(seen[3]), seen[3]);
    eq(p.errors, []);
  });
};
