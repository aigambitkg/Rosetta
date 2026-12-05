/* Englische Oberfläche: keine deutschen Resttexte in Abläufen, Probelauf und Editor; die mitgelieferten Startinhalte
   (Beispielabläufe, Vorlagen, Ausgabeformate, Tool-Zwecke und -Regeln) erscheinen auf Englisch, solange niemand sie
   geändert hat. Eigene Änderungen bleiben, wie sie sind. */
const fs = require("fs");
const path = require("path");
const { open, test, eq, ok } = require("./harness");

/* the shipped data folder (daten/), as the installers copy it, with a chosen language */
function shipped(lang) {
  const root = path.join(__dirname, "..", "daten"), out = [];
  for (const dir of fs.readdirSync(root)) for (const n of fs.readdirSync(path.join(root, dir))) {
    let content = fs.readFileSync(path.join(root, dir, n), "utf8");
    if (dir === "einstellungen" && n === "cockpit.json") { const c = JSON.parse(content); c.sprache = lang; content = JSON.stringify(c); }
    out.push({ path: dir + "/" + n, content });
  }
  out.push({ path: "einstellungen/start.json", content: JSON.stringify({ erledigt: true }) });
  return out;
}
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Woche|Ablauf|Schritt|Probelauf|bitte)\b|z\. B\./;
const germanIn = list => list.filter(t => GERMAN.test(t));

module.exports = async function () {
  console.log("\nEnglische Oberfläche");

  await test("Mitgelieferter Datenordner auf Englisch: Beispielabläufe, Vorlagen, Formate und Tool-Regeln sind englisch und werden gespeichert", async () => {
    const p = await open({ lang: "en", files: shipped("en") });
    const r = await p.run(() => ({ flows: state.flows.map(f => f.title), tpl: state.templates.map(t => t.title), fmt: state.formats.map(f => f.name),
      lead: flowById("abl-lead").fields.map(x => x.name), hub: (toolById("hubspot") || {}).rules.map(x => x.text), purpose: (toolById("google") || {}).purpose,
      cal: state.quick.map(q => q.label), seeds: state.prefs.seeds }));
    ok(r.flows.includes("Take on a new lead") && r.flows.includes("File a document by the standard"), "Beispielabläufe: " + r.flows);
    ok(r.tpl.includes("Follow up on a lead") && r.tpl.includes("Team meeting") && r.tpl.includes("Create a quiz"), "Vorlagen: " + r.tpl);
    ok(r.fmt.includes("Bullet points") && r.fmt.includes("Slide structure"), "Formate: " + r.fmt);
    eq(r.lead, ["Company", "Name", "Email", "Source", "Topic"]);
    ok(/new contact gets a source/.test(r.hub[0]), "HubSpot-Regel: " + r.hub);
    ok(/calendar/i.test(r.purpose), "Zweck: " + r.purpose);
    ok(r.cal.includes("Calendar"), "Schnellzugriff: " + r.cal);
    ok(r.seeds.includes("startinhalte-en-1"));
    const saved = await p.evaluate(() => window.__posts.filter(x => x.type === "save" || x.files).length);
    ok(saved > 0, "Englische Fassung wird in den Datenordner geschrieben");
    eq(p.errors, []);
  });

  await test("Geänderte Startinhalte bleiben, wie sie sind; Deutsch bleibt Deutsch", async () => {
    const files = shipped("en").map(f => f.path === "ablaeufe/Meeting_nachbereiten.json" ? { path: f.path, content: f.content.replace("Meeting nachbereiten", "Meeting nachbereiten (unser Team)") } : f)
      .map(f => f.path === "vorlagen/Lead_nachfassen.md" ? { path: f.path, content: f.content.replace("Beste Grüße", "Herzliche Grüße") } : f);
    const p = await open({ lang: "en", files });
    const r = await p.run(() => ({ meet: flowById("abl-meeting").title, lead: state.templates.find(t => t.id === "tpl-lead").title, other: flowById("abl-lead").title }));
    eq([r.meet, r.lead, r.other], ["Meeting nachbereiten (unser Team)", "Lead nachfassen", "Take on a new lead"]);
    const de = await open({ lang: "de", files: shipped("de") });
    const d = await de.run(() => ({ f: flowById("abl-lead").title, t: state.templates.find(t => t.id === "tpl-lead").title, s: state.prefs.seeds.includes("startinhalte-en-1") }));
    eq([d.f, d.t, d.s], ["Neuen Lead übernehmen", "Lead nachfassen", false]);
    eq(p.errors.concat(de.errors), []);
  });

  await test("Probelauf, Aufgaben-Auswahl und Ablauf-Editor zeigen keine deutschen Resttexte", async () => {
    const p = await open({ lang: "en", files: shipped("en") });
    const texts = await p.run(async () => {
      const tick = () => new Promise(r => setTimeout(r, 20));
      const grab = sel => { const out = [], root = document.querySelector(sel); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && !n.parentElement.closest("[data-no-i18n],textarea")) out.push(t); }
        root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => ["placeholder", "title", "aria-label"].forEach(a => e.getAttribute(a) && out.push(e.getAttribute(a)))); return out; };
      const all = [];
      for (const id of ["abl-lead", "abl-meeting", "abl-ablage"]) {
        openRun(id, { dry: true }); await tick(); all.push($("#runH").textContent); document.querySelector("#runGo").click(); await tick(); all.push(...grab("#runDlg")); $("#runDlg").close();
        openFlowDlg(id); await tick(); all.push(...grab("#flowDlg")); $("#flowDlg").close();
      }
      document.querySelector('[data-area="todo"]').click(); await tick(); all.push(...[...document.querySelectorAll("#todoFlow option")].map(o => o.textContent));
      return all;
    });
    eq(germanIn(texts), []);
    ok(texts.includes("Test run: Take on a new lead"), "Titel im Probelauf");
    ok(texts.some(t => /^next week: /.test(t)), "Woche im Probelauf");
    ok(texts.includes("No workflow"), "Aufgaben: ohne Ablauf");
    eq(p.errors, []);
  });
};
