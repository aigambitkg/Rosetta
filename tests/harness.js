/* Test harness: loads the built page (web/rosetta.html) in headless Chromium and plays the desktop app.
   Everything the page sends to the app is collected in window.__posts. No network, no real files. */
const path = require("path");
const { chromium } = require("playwright");
const fs = require("fs");
/* The shipped page keeps its code in one closure and forbids eval. For tests only, a copy without the
   network lock gets one extra line that lets a test reach the inner functions. The code itself is unchanged. */
function testPage() {
  const src = fs.readFileSync(path.join(__dirname, "..", "web", "rosetta.html"), "utf8");
  const hook = "initSync();";
  if (src.split(hook).length !== 2) throw new Error("Anker für den Test-Zugang nicht gefunden");
  const out = src.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, "").replace(hook, hook + "window.__ev=c=>eval(c);");
  const dir = path.join(__dirname, ".tmp"); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "rosetta-test.html"), neu = file + "." + process.pid; fs.writeFileSync(neu, out); fs.renameSync(neu, file);   /* suites may run side by side */
  return "file://" + file;
}
const MANAGED = ["tools", "vorlagen", "prompts", "schnellzugriffe", "einstellungen", "tabellen", "aufgaben", "protokolle", "abwesenheiten", "ablaeufe", "auftraege", "vorschlaege"];
let browser = null;
async function open(opts = {}) {
  if (!browser) browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: opts.lang === "en" ? "en-US" : "de-DE" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  const boot = { dataDir: "/test/daten", files: opts.files || [{ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: opts.lang || "de", eingespielt: [] }) }, { path: "einstellungen/start.json", content: JSON.stringify({ fertig: true }) }, { path: "einstellungen/meine-angaben.json", content: JSON.stringify([{ key: "Mein Name", value: opts.name || "Anna Test" }]) }].concat(opts.extraFiles || []),
    folders: MANAGED, platform: "linux", features: opts.features || ["tabs", "anhaenge", "ki", "chat", "team", "protokoll", "laufspur"], team: opts.team || null, konto: opts.konto === undefined ? "anna@pc" : opts.konto, protokoll: opts.protokoll || [] };
  if (opts.dataDir) boot.dataDir = opts.dataDir;
  if (opts.datenordner) boot.datenordner = opts.datenordner;
  if (opts.update) boot.update = opts.update;
  if (opts.sso) boot.sso = opts.sso;
  if (opts.claude) boot.claude = opts.claude;
  if (opts.wissen) await page.addInitScript(w => { window.__wissen = w; }, opts.wissen);
  await page.addInitScript(b => {
    window.__posts = [];
    window.webkit = { messageHandlers: { cockpitApp: { postMessage: o => { window.__posts.push(JSON.parse(JSON.stringify(o)));
      /* the played app confirms every line of the approval log; window.__auditFail plays a log that cannot be written */
      /* the played app keeps the knowledge folder in window.__wissen (name -> content); window.__wissenDatei plays the file the person picks */
      if (o && o.type === "wissen" && o.id) { const W = window.__wissen = window.__wissen || {}; let r = { ok: false, fehler: "unbekannt" };
        if (window.__wissenFail) r = { ok: false, fehler: window.__wissenFail };
        else if (o.op === "lesen") r = { ok: true, eintraege: Object.keys(W).sort().map(k => ({ name: k, content: W[k] })), zuviel: false, uebersprungen: 0 };
        else if (o.op === "speichern") { if (!/^[a-z0-9][a-z0-9-]{0,62}\.md$/.test(o.name)) r = { ok: false, fehler: "name" }; else { W[o.name] = o.content; r = { ok: true }; } }
        else if (o.op === "loeschen") { delete W[o.name]; r = { ok: true }; }
        else if (o.op === "datei") r = window.__wissenDatei || { ok: false, abgebrochen: true };
        setTimeout(() => window.__appWissen && window.__appWissen(o.id, r), 0); }
      if (o && o.type === "audit" && o.id) setTimeout(() => window.__appAudit && window.__appAudit(o.id, !window.__auditFail), 0); } } } };
    window.__COCKPIT_APP = b;
  }, boot);
  await page.goto(testPage());
  await page.waitForFunction(() => typeof window.__ev === "function");
  /* run(fn, arg): runs fn inside the page's own scope, so it sees audit(), state and all other inner names */
  page.run = (fn, arg) => page.evaluate(([f, a]) => window.__ev("(" + f + ")(" + JSON.stringify(a === undefined ? null : a) + ")"), [fn.toString(), arg]);
  page.errors = errors;
  /* the files the app would hold now: saved state plus the appended log lines */
  page.posts = type => page.evaluate(t => window.__posts.filter(p => !t || p.type === t), type);
  page.logFiles = () => page.evaluate(() => { const f = {}; window.__posts.filter(p => p.type === "audit" && p.datei).forEach(p => { f[p.datei] = (f[p.datei] || "") + p.zeile + "\n"; }); return Object.keys(f).map(k => ({ datei: k, inhalt: f[k] })); });
  return page;
}
async function close() { if (browser) await browser.close(); browser = null; }
const results = [];
async function test(name, fn) {
  try { await fn(); results.push([true, name]); console.log("  ok    " + name); }
  catch (e) { results.push([false, name, e]); console.log("  FEHLER " + name + "\n         " + String(e && e.message || e).split("\n").join("\n         ")); }
}
function eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || "ungleich") + ": erwartet " + y + ", bekommen " + x); }
function ok(v, msg) { if (!v) throw new Error(msg || "Bedingung nicht erfüllt"); }
function summary() { const bad = results.filter(r => !r[0]).length; console.log(`\n${results.length - bad} von ${results.length} Prüfungen bestanden.`); return bad; }
module.exports = { open, close, test, eq, ok, summary };
