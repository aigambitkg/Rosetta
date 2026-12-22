/* Die ausgelieferte Seite (web/rosetta.html) mit ihrer Content Security Policy, so wie die Apps sie laden:
   Nur die beiden eigenen Skripte laufen (per Prüfsumme benannt). Eine eingeschleuste Zeile HTML mit Skript läuft nicht.
   Die anderen Prüfungen nehmen die Policy für ihren Test-Zugang heraus (harness.js); hier bleibt sie drin. */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const { test, eq, ok } = require("./harness");

module.exports = async function () {
  console.log("\nSchutz der Seite (Content Security Policy)");
  const file = path.join(__dirname, "..", "web", "rosetta.html"), src = fs.readFileSync(file, "utf8");
  const csp = (src.match(/<meta http-equiv="Content-Security-Policy" id="cockpit-csp" content="([^"]*)">/) || [])[1] || "";

  await test("Policy der Apps: nur die eigenen Skripte per Prüfsumme, kein beliebiges Inline-Skript, kein eval, kein Netz", async () => {
    const script = (csp.match(/script-src ([^;]*)/) || [])[1] || "";
    eq(script.split(" ").length, 2, "zwei Skripte"); ok(script.split(" ").every(x => /^'sha256-[A-Za-z0-9+/]{43}='$/.test(x)), script);
    ok(!/unsafe-inline|unsafe-eval|unsafe-hashes|\*|https?:/.test(script), script);
    for (const part of ["default-src 'none'", "connect-src 'none'", "frame-src 'none'", "object-src 'none'", "form-action 'none'", "base-uri 'none'"]) ok(csp.includes(part), part);
  });

  await test("Die Seite startet mit der Policy; eingeschleustes HTML mit Skript, Ereignis-Attribut oder Skript-Adresse läuft nicht", async () => {
    const browser = await chromium.launch(); const page = await (await browser.newContext({ locale: "de-DE" })).newPage();
    const errors = [], refused = [];
    page.on("pageerror", e => errors.push(String(e)));
    page.on("console", m => { if (/Content Security Policy/.test(m.text())) refused.push(m.text()); });
    await page.addInitScript(b => { window.__posts = []; window.webkit = { messageHandlers: { cockpitApp: { postMessage: o => window.__posts.push(o) } } }; window.__COCKPIT_APP = b; },
      { dataDir: "/test/daten", files: [{ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: "de", eingespielt: [] }) }, { path: "einstellungen/start.json", content: JSON.stringify({ fertig: true }) }], folders: ["tools", "einstellungen"], platform: "linux", features: ["tabs", "ki", "chat", "protokoll"], team: null, konto: "anna@pc", protokoll: [] });
    await page.goto("file://" + file);
    await page.waitForFunction(() => typeof window.__appChat === "function" && document.querySelectorAll("button").length > 10);
    eq(refused, [], "die eigenen Skripte laufen"); eq(errors, []);
    /* what an injected line could try */
    await page.evaluate(() => {
      document.body.insertAdjacentHTML("beforeend", '<img src="data:image/png;base64,AAAA" onerror="window.__pwn=1"><button id="pwnBtn" onclick="window.__pwn=2">x</button><a id="pwnA" href="javascript:window.__pwn=3">y</a>');
      const s = document.createElement("script"); s.textContent = "window.__pwn=4"; document.body.appendChild(s);
      const e = document.createElement("script"); e.src = "data:text/javascript,window.__pwn=5"; document.body.appendChild(e);
      document.getElementById("pwnBtn").click(); document.getElementById("pwnA").click();
    });
    await page.waitForTimeout(400);
    eq(await page.evaluate(() => window.__pwn), undefined, "nichts davon lief"); ok(refused.length >= 3, "die Policy hat abgewiesen: " + refused.length);
    await browser.close();
  });
};
