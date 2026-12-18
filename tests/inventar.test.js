/* KI- und Tool-Inventar mit Landkarte: Steckbrief je Tool (Teil der Tool-Datei), Lücken, Nutzung aus dem Freigabe-Protokoll,
   Team-Zahlen erst ab 5 Personen, KI-Register aus den Steckbriefen (alte Notizen bleiben lesbar und übernehmbar),
   Landkarte mit vier Ansichten, Schalter zum Abschalten. Deutsch und Englisch. */
const { open, test, eq, ok } = require("./harness");

const lastAudit = (page, art) => page.run(async a => { await auditFlush(); return auditVerify(auditFiles, false).entries.filter(e => e.art === a).pop() || null; }, art);
const toolFile = (page, id) => page.run(i => { const f = stateToFiles(state).find(x => x.path === "tools/" + i + ".json"); return f ? JSON.parse(f.content) : null; }, id);
const showInv = page => page.run(() => { document.querySelector('#moreMenu [data-area=inv]').click(); });
const GERMAN = /[äöüß]|\b(und|der|die|das|nicht|mit|für|oder|eine?|Ablauf|Pflicht|Regeln?|Nachweis|bitte|KI|Lücken?|Bereich|Schutzbedarf)\b|z\. B\./;
const TOOLS = [
  { id: "hubspot", name: "HubSpot", zustaendig: "Leitung Vertrieb", regeln: [{ text: "Jeder Kontakt hat eine Quelle.", pflicht: true }], steckbrief: { art: "tool", anbieter: "HubSpot", speicherort: "EU (Frankfurt)", bereiche: ["Vertrieb", "Marketing"], datenarten: ["personenbezogen"], schutzbedarf: "hoch", auftragsverarbeitung: "liegtvor", status: "zugelassen" } },
  { id: "notion", name: "Notion", steckbrief: { art: "kifunktion", ki_funktion: "Notion AI", speicherort: "USA", bereiche: ["Marketing"], datenarten: ["intern"] } },
  { id: "personio", name: "Personio", zustaendig: "HR", steckbrief: { art: "tool", bereiche: ["Personal"], datenarten: ["personenbezogen", "besondere"], schutzbedarf: "sehrhoch", naechste_pruefung: "2026-01-10" } },
  { id: "claude", name: "Claude", zustaendig: "IT", regeln: [{ text: "Keine Personendaten eingeben.", pflicht: true }], steckbrief: { art: "ki", anbieter: "Anthropic", bereiche: ["Vertrieb"], schutzbedarf: "normal", ki_risikoklasse: "minimal", status: "zugelassen", unbekannt: "x" } },
  { id: "miro", name: "Miro" }
];
const files = (lang, extra) => [{ path: "einstellungen/cockpit.json", content: JSON.stringify(Object.assign({ sprache: lang || "de", eingespielt: [] }, extra || {})) }, { path: "einstellungen/start.json", content: JSON.stringify({ fertig: true }) },
  { path: "einstellungen/meine-angaben.json", content: JSON.stringify([{ key: "Mein Name", value: "Anna Test" }]) }].concat(TOOLS.map((t, i) => ({ path: "tools/" + t.id + ".json", content: JSON.stringify(Object.assign({ reihenfolge: i }, t)) })));
const NOTE = name => ({ kind: "notiz", title: "KI-Register: " + name, date: "2026-12-01", flowId: "pk-aiact-register", text: ["KI-System: " + name, "Anbieter: OpenAI", "Wofür: Texte entwerfen", "Genutzt von: Vertrieb", "Art der Daten: Personenbezogen", "Risikoklasse: Hochrisiko", "Status: In Nutzung", "Verantwortlich: Kim Weber"].join("\n") });

module.exports = async function () {
  console.log("\nInventar und Landkarte");

  await test("Steckbrief: Tool-Datei wird gelesen, unbekannte Werte fallen weg, ein Tool ohne Steckbrief bleibt unverändert, Speichern und Lesen ergibt dasselbe", async () => {
    const p = await open({ files: files() });
    const r = await p.run(() => ({ hub: toolById("hubspot").profile, claude: toolById("claude").profile, miro: profileEmpty(toolById("miro").profile) }));
    eq([r.hub.protection, r.hub.dpa, r.hub.areas, r.hub.data, r.hub.kind], ["hoch", "liegtvor", ["Vertrieb", "Marketing"], ["personenbezogen"], ""]);
    eq([r.claude.kind, r.claude.aiRisk, r.miro], ["ki", "minimal", true]);
    const miro = await toolFile(p, "miro"), hub = await toolFile(p, "hubspot");
    eq("steckbrief" in miro, false, "leerer Steckbrief wird nicht geschrieben");
    eq([hub.steckbrief.schutzbedarf, hub.steckbrief.bereiche, hub.zustaendig], ["hoch", ["Vertrieb", "Marketing"], "Leitung Vertrieb"]);
    eq(await p.run(() => { const back = filesToState(stateToFiles(state)).state; return JSON.stringify(back.tools.map(t => t.profile)) === JSON.stringify(state.tools.map(t => t.profile)); }), true);
    eq(p.errors, []);
  });

  await test("Steckbrief im Tool-Fenster: Felder speichern, KI-Felder nur bei KI, Änderung steht ohne Freitext im Freigabe-Protokoll, Speichern ohne Änderung schreibt nichts", async () => {
    const p = await open({ files: files() });
    await p.run(() => { openToolDlg("miro"); });
    eq(await p.run(() => [document.querySelector("#oAiNameF").hidden, document.querySelector("#oAiRiskF").hidden, document.querySelector("#oKind").value]), [true, true, "tool"]);
    await p.run(() => { const set = (id, v) => { const el = document.querySelector(id); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); };
      set("#oKind", "kifunktion"); set("#oAiName", "Miro AI"); set("#oProvider", "Miro"); set("#oLocation", "USA"); set("#oAreas", "Marketing, Vertrieb"); set("#oProtection", "normal"); set("#oDpa", "fehlt"); set("#oAiRisk", "unklar"); set("#oStatus", "pruefung"); set("#oReview", "2027-03-01");
      document.querySelector('#oData [data-pdata="intern"]').click(); });
    eq(await p.run(() => [document.querySelector("#oAiNameF").hidden, document.querySelector("#oAiRiskF").hidden]), [false, false]);
    await p.run(() => document.querySelector("#oSave").click());
    const f = await toolFile(p, "miro");
    eq([f.steckbrief.art, f.steckbrief.ki_funktion, f.steckbrief.bereiche, f.steckbrief.datenarten, f.steckbrief.ki_risikoklasse, f.steckbrief.naechste_pruefung, /^\d{4}-\d{2}-\d{2}$/.test(f.steckbrief.stand)], ["kifunktion", "Miro AI", ["Marketing", "Vertrieb"], ["intern"], "unklar", "2027-03-01", true]);
    const e = await lastAudit(p, "steckbrief-geaendert");
    ok(e && e.objekt === "Miro" && /Tool mit KI-Funktion/.test(e.text) && /Unklar/.test(e.text) && e.daten.steckbrief.status === "pruefung", JSON.stringify(e));
    const n = await p.run(async () => { await auditFlush(); return auditVerify(auditFiles, false).entries.length; });
    await p.run(() => { openToolDlg("miro"); document.querySelector("#oSave").click(); });
    eq(await p.run(async () => { await auditFlush(); return auditVerify(auditFiles, false).entries.length; }), n, "kein neuer Protokolleintrag ohne Änderung");
    eq(p.errors, []);
  });

  await test("Lücken: hoher Schutzbedarf ohne Regel, Personendaten ohne Vertrag, KI ohne Risikoklasse, keine verantwortliche Person, Prüfung überfällig", async () => {
    const p = await open({ files: files() });
    const g = await p.run(() => { const inv = inventory(state, []); return { by: Object.fromEntries(inv.rows.map(r => [r.tool.id, r.gaps])), ai: inv.ai, gaps: inv.gaps, withGaps: inv.withGaps, filled: inv.filled, areas: inv.areas.map(a => [a.name, a.rows.map(r => r.tool.id)]) }; });
    eq(g.by.hubspot, []); eq(g.by.claude, []);
    eq(g.by.notion, ["register", "verantwortlich"]);
    eq(g.by.personio, ["regel", "avv", "pruefung"]);
    eq(g.by.miro, ["verantwortlich"]);
    eq([g.ai, g.gaps, g.withGaps, g.filled], [2, 6, 3, 4]);
    eq(g.areas, [["Marketing", ["hubspot", "notion"]], ["Personal", ["personio"]], ["Vertrieb", ["hubspot", "claude"]], ["", ["miro"]]]);
    /* a standard bound to the tool counts as a rule of the tool */
    eq(await p.run(() => { state.standards.push(normStandards([{ id: "s1", kind: "tool", title: "Personaldaten", toolId: "personio", rules: [{ text: "Nur HR hat Zugriff.", required: true }] }])[0]); return inventory(state, []).rows.find(r => r.tool.id === "personio").gaps; }), ["avv", "pruefung"]);
    eq(p.errors, []);
  });

  await test("Nutzung zählt Läufe je Tool aus dem Freigabe-Protokoll der letzten 90 Tage; Team-Zahlen erst ab 5 Personen, darunter nur die eigenen", async () => {
    const p = await open({ files: files() });
    const r = await p.run(() => {
      state.flows.push(normFlow({ id: "f1", title: "Angebot", steps: [{ kind: "oeffnen", toolId: "hubspot" }, { kind: "pruefen", toolRules: "claude", items: ["ok"] }] }));
      const now = Date.parse("2026-12-18T10:00:00Z"), e = (zeit, ablauf) => ({ art: "lauf", zeit, daten: { ablauf } });
      const own = [e("2026-12-10T10:00:00Z", "f1"), e("2026-11-01T10:00:00Z", "f1"), e("2026-06-01T10:00:00Z", "f1"), e("2026-12-10T10:00:00Z", "weg"), { art: "einstellung", zeit: "2026-12-10T10:00:00Z", daten: { ablauf: "f1" } }];
      const use = toolUsage(state, own, 90, now), chain = n => ({ person: "p" + n, entries: [e("2026-12-11T10:00:00Z", "f1")] });
      const four = teamUsageSource([1, 2, 3, 4].map(chain).concat([{ person: "leer", entries: [] }]), own), five = teamUsageSource([1, 2, 3, 4, 5].map(chain), own);
      return { hub: use.get("hubspot"), claude: use.get("claude"), miro: use.get("miro") || 0, four: [four.team, four.people, four.entries.length], five: [five.team, five.people, five.entries.length], min: INV_MIN_PEOPLE,
        inv: inventory(state, five.entries, now).rows.map(x => [x.tool.id, x.usage, x.flows > 0]).filter(x => x[1]) };
    });
    eq([r.hub, r.claude, r.miro, r.min], [2, 2, 0, 5]);
    eq(r.four, [false, 4, 5], "vier Personen: nur die eigenen Einträge");
    eq(r.five, [true, 5, 5]);
    eq(r.inv, [["hubspot", 5, true], ["claude", 5, true]]);
    await showInv(p);
    const txt = await p.run(() => document.querySelector("#invArea").textContent);
    ok(/deine eigenen Läufe der letzten 90 Tage/.test(txt) && /ohne Tracking/.test(txt), txt.slice(0, 400));
    ok(!/Anna/.test(txt), "keine Namen in der Ansicht");
    eq(p.errors, []);
  });

  await test("Landkarte: Team oben, Bereiche, Tools mit KI-Zeichen; vier Ansichten, Filter nach Bereich, Liste, Klick öffnet den Steckbrief", async () => {
    const p = await open({ files: files() });
    await showInv(p);
    let r = await p.run(() => ({ area, more: document.querySelector("#moreBtn").textContent.trim(), root: document.querySelector(".inv-root b").textContent, branches: [...document.querySelectorAll(".inv-branch")].map(b => b.querySelector("h3 span").textContent + ":" + b.querySelectorAll(".inv-tile").length),
      modes: [...document.querySelectorAll("[data-inv-mode]")].map(b => b.textContent), ai: [...document.querySelectorAll(".inv-ai")].map(x => x.textContent), sum: document.querySelector("#invArea .cov-sum-top").textContent, btn: document.querySelector("#newTplBtn").textContent }));
    eq([r.area, r.more, r.root, r.btn], ["inv", "Inventar ▾", "Mein Arbeitsplatz", "Tool hinzufügen"]);
    eq(r.branches, ["Marketing:2", "Personal:1", "Vertrieb:2", "Ohne Bereich:1"]);
    eq(r.modes, ["Nutzung", "Regeln", "Risiko", "Lücken"]);
    ok(r.ai.includes("KI: Notion AI") && r.ai.includes("KI"), String(r.ai));
    ok(/5 Tools im Inventar/.test(r.sum) && /2 mit KI · 6 Lücken bei 3 Tools · 4 mit Steckbrief/.test(r.sum), r.sum);
    r = await p.run(() => { document.querySelector('[data-inv-mode="luecken"]').click(); return { warn: [...new Set([...document.querySelectorAll(".inv-tile.warn")].map(t => t.dataset.invTile))], dim: [...new Set([...document.querySelectorAll(".inv-tile.dim")].map(t => t.dataset.invTile))], text: document.querySelector('[data-inv-tile="personio"]').textContent }; });
    eq([r.warn.sort(), r.dim.sort()], [["miro", "notion", "personio"], ["claude", "hubspot"]]);
    ok(/Hoher Schutzbedarf, aber keine Regel/.test(r.text) && /ohne Vertrag zur Auftragsverarbeitung/.test(r.text) && /überfällig/.test(r.text), r.text);
    r = await p.run(() => { document.querySelector('[data-inv-mode="risiko"]').click(); return { warn: [...document.querySelectorAll(".inv-tile.warn")].map(t => t.dataset.invTile), cls: document.querySelector('[data-inv-tile="hubspot"]').className, notion: document.querySelector('[data-inv-tile="notion"]').textContent }; });
    eq(r.warn, ["personio"]); ok(/p-hoch/.test(r.cls)); ok(/ohne Risikoklasse/.test(r.notion), r.notion);
    r = await p.run(() => { document.querySelector('[data-inv-mode="regeln"]').click(); return [...new Set([...document.querySelectorAll(".inv-tile.warn")].map(t => t.dataset.invTile))].sort(); });
    eq(r, ["miro", "notion", "personio"]);
    r = await p.run(() => { const s = document.querySelector("#invAreaSel"); s.value = "Personal"; s.dispatchEvent(new Event("change", { bubbles: true })); return [...document.querySelectorAll(".inv-tile")].map(t => t.dataset.invTile); });
    eq(r, ["personio"]);
    r = await p.run(() => { const s = document.querySelector("#invAreaSel"); s.value = ""; s.dispatchEvent(new Event("change", { bubbles: true })); document.querySelector('[data-inv-view="list"]').click(); return { rows: [...document.querySelectorAll("[data-inv-row]")].map(t => t.dataset.invRow), att: document.querySelectorAll(".inv-table tr.reg-att").length }; });
    eq([r.rows, r.att], [["hubspot", "notion", "personio", "claude", "miro"], 3]);
    r = await p.run(() => { document.querySelector('[data-inv-view="map"]').click(); document.querySelector('[data-inv-tile="notion"] .inv-open').click(); return [document.querySelector("#toolDlg").open, document.querySelector("#oName").value, document.querySelector("#oProfBox").open, document.querySelector("#oAiName").value]; });
    eq(r, [true, "Notion", true, "Notion AI"]);
    eq(p.errors, []);
  });

  await test("Zuordnung direkt in der Landkarte: Name oben ändern, Tool einem Bereich zuordnen, Bereich umbenennen; alles wird gespeichert und protokolliert", async () => {
    const p = await open({ files: files().filter(f => !f.path.startsWith("tools/")).concat([{ path: "tools/miro.json", content: JSON.stringify({ id: "miro", name: "Miro" }) }, { path: "tools/slack.json", content: JSON.stringify({ id: "slack", name: "Slack", reihenfolge: 1 }) }]) });
    await showInv(p);
    let r = await p.run(() => ({ root: document.querySelector(".inv-root b").textContent, hint: (document.querySelector(".inv-hint") || {}).textContent || "", branches: [...document.querySelectorAll(".inv-branch h3 span")].map(x => x.textContent), assign: [...document.querySelectorAll("[data-inv-assign]")].map(x => x.textContent) }));
    eq([r.root, r.branches, r.assign], ["Mein Arbeitsplatz", ["Ohne Bereich"], ["Bereich zuordnen", "Bereich zuordnen"]]);
    ok(/Bereich zuordnen/.test(r.hint) && /Namen oben/.test(r.hint), r.hint);
    await p.run(() => { document.querySelector("[data-inv-rename-root]").click(); document.querySelector("#invDlgName").value = "Muster GmbH"; document.querySelector("#invDlgSave").click(); });
    eq(await p.run(() => [document.querySelector(".inv-root b").textContent, document.querySelector("#invDlg").open, JSON.parse(stateToFiles(state).find(x => x.path === "einstellungen/cockpit.json").content).inventar_name]), ["Muster GmbH", false, "Muster GmbH"]);
    await p.run(() => { document.querySelector('[data-inv-assign="miro"]').click(); document.querySelector("#invDlgNew").value = "Vertrieb, Marketing"; document.querySelector("#invDlgSave").click(); });
    r = await p.run(() => ({ branches: [...document.querySelectorAll(".inv-branch")].map(b => b.querySelector("h3 span").textContent + ":" + [...b.querySelectorAll(".inv-tile")].map(t => t.dataset.invTile)), hint: !!document.querySelector(".inv-hint"), label: document.querySelector('[data-inv-assign="miro"]').textContent }));
    eq([r.branches, r.hint, r.label], [["Marketing:miro", "Vertrieb:miro", "Ohne Bereich:slack"], false, "Bereich ändern"]);
    eq((await toolFile(p, "miro")).steckbrief.bereiche, ["Vertrieb", "Marketing"]);
    let e = await lastAudit(p, "steckbrief-geaendert");
    ok(e && e.objekt === "Miro" && /Bereiche: Vertrieb, Marketing/.test(e.text), JSON.stringify(e));
    /* existing areas are offered as check boxes; unticking removes the tool from the area */
    await p.run(() => { document.querySelector('[data-inv-assign="slack"]').click(); });
    eq(await p.run(() => [...document.querySelectorAll("#invDlgBody [data-inv-a]")].map(c => c.dataset.invA + ":" + c.checked)), ["Marketing:false", "Vertrieb:false"]);
    await p.run(() => { document.querySelector('#invDlgBody [data-inv-a="Vertrieb"]').click(); document.querySelector("#invDlgSave").click(); });
    await p.run(() => { document.querySelector('[data-inv-assign="miro"]').click(); document.querySelector('#invDlgBody [data-inv-a="Marketing"]').click(); document.querySelector("#invDlgSave").click(); });
    eq(await p.run(() => [...document.querySelectorAll(".inv-branch")].map(b => b.querySelector("h3 span").textContent + ":" + [...b.querySelectorAll(".inv-tile")].map(t => t.dataset.invTile))), ["Vertrieb:miro,slack"]);
    await p.run(() => { document.querySelector('[data-inv-rename-area="Vertrieb"]').click(); document.querySelector("#invDlgName").value = "Sales"; document.querySelector("#invDlgSave").click(); });
    eq(await p.run(() => [[...document.querySelectorAll(".inv-branch h3 span")].map(x => x.textContent), toolById("slack").profile.areas, toolById("miro").profile.areas]), [["Sales"], ["Sales"], ["Sales"]]);
    const back = await p.run(() => { const st = filesToState(stateToFiles(state)).state; return [st.prefs.invName, st.tools.map(t => t.profile.areas.join())]; });
    eq(back, ["Muster GmbH", ["Sales", "Sales"]]);
    await p.run(() => { document.querySelector("[data-inv-rename-root]").click(); document.querySelector("#invDlgName").value = ""; document.querySelector("#invDlgSave").click(); });
    eq(await p.run(() => document.querySelector(".inv-root b").textContent), "Mein Arbeitsplatz");
    eq(p.errors, []);
  });

  await test("KI-Register liest die Steckbriefe; alte Notizen bleiben lesbar und lassen sich mit einem Klick übernehmen, die Notiz bleibt", async () => {
    const p = await open({ files: files() });
    await p.run(n => { state.notes.push(normNotes([n.a])[0], normNotes([n.b])[0]); commit(); }, { a: NOTE("ChatGPT Team"), b: NOTE("Notion AI") });
    let r = await p.run(() => aiRegisterAll(state).map(x => [x.name, x.src, x.riskKey, regAttention(x)]));
    eq(r, [["ChatGPT Team", "notiz", "hoch", true], ["Claude", "steckbrief", "minimal", false], ["Notion AI (Notion)", "steckbrief", "", false]], "Notiz zu Notion AI ist durch den Steckbrief abgedeckt");
    await p.run(() => { document.querySelector('.tab[data-area=std]').click(); stdView = "register"; renderStandards(); });
    r = await p.run(() => ({ rows: [...document.querySelectorAll("[data-reg-row]")].map(x => x.dataset.regRow + ":" + x.dataset.regSrc), adopt: document.querySelectorAll("[data-reg-adopt]").length, sum: document.querySelector("#stdArea .cov-sum-top").textContent }));
    eq([r.rows, r.adopt], [["ChatGPT Team:notiz", "Claude:steckbrief", "Notion AI (Notion):steckbrief"], 1]);
    ok(/3 KI-Systeme im KI-Register/.test(r.sum) && /1 mit Hochrisiko oder unklar/.test(r.sum), r.sum);
    const notes = await p.run(() => state.notes.length);
    await p.run(() => document.querySelector("[data-reg-adopt]").click());
    r = await p.run(() => { const t = toolById("chatgptteam"); return { p: t && t.profile, owner: t && t.owner, purpose: t && t.purpose, notes: state.notes.length, dlg: document.querySelector("#toolDlg").open, reg: aiRegisterAll(state).map(x => [x.name, x.src]) }; });
    eq([r.p.kind, r.p.provider, r.p.areas, r.p.data, r.p.aiRisk, r.p.status, r.owner, r.purpose], ["ki", "OpenAI", ["Vertrieb"], ["personenbezogen"], "hoch", "zugelassen", "Kim Weber", "Texte entwerfen"]);
    eq([r.notes, r.dlg], [notes, true], "Notiz bleibt, Steckbrief öffnet sich zur Durchsicht");
    eq(r.reg, [["ChatGPT Team", "steckbrief"], ["Claude", "steckbrief"], ["Notion AI (Notion)", "steckbrief"]]);
    const e = await lastAudit(p, "register-uebernommen");
    ok(e && e.objekt === "ChatGPT Team" && /Neues Tool angelegt/.test(e.text) && e.daten.steckbrief.ki_risikoklasse === "hoch", JSON.stringify(e));
    const csv = await p.run(() => registerCsv(aiRegisterAll(state)));
    ok(/ChatGPT Team;OpenAI;Texte entwerfen;Vertrieb/.test(csv) && /Hochrisiko/.test(csv), csv);
    eq(p.errors, []);
  });

  await test("Schalter aus: Bereich Inventar verschwindet, KI-Register zeigt wieder nur die Notizen, Steckbriefe bleiben in den Dateien; wieder an ist alles da", async () => {
    const p = await open({ files: files("de", { inventar: "aus" }) });
    await p.run(n => { state.notes.push(normNotes([n])[0]); commit(); }, NOTE("ChatGPT Team"));
    let r = await p.run(() => ({ on: inventoryOn(state), menu: document.querySelector("#invMenu").hidden, reg: aiRegisterAll(state).map(x => x.name + ":" + x.src), box: (openToolDlg("hubspot"), document.querySelector("#oProfBox").hidden) }));
    eq([r.on, r.menu, r.reg, r.box], [false, true, ["ChatGPT Team:notiz"], true]);
    await p.run(() => document.querySelector("#oSave").click());
    const f = await toolFile(p, "hubspot");
    eq(f.steckbrief.schutzbedarf, "hoch", "Steckbrief bleibt beim Speichern erhalten");
    eq(await p.run(() => JSON.parse(stateToFiles(state).find(x => x.path === "einstellungen/cockpit.json").content).inventar), "aus");
    await p.run(() => document.querySelector('[data-inv-set="an"]').click());
    r = await p.run(() => ({ on: inventoryOn(state), menu: document.querySelector("#invMenu").hidden, reg: aiRegisterAll(state).length, cfg: JSON.parse(stateToFiles(state).find(x => x.path === "einstellungen/cockpit.json").content).inventar }));
    eq([r.on, r.menu, r.reg, r.cfg === undefined], [true, false, 3, true]);
    const e = await lastAudit(p, "einstellung");
    ok(e && e.daten.inventar === true, JSON.stringify(e));
    eq(p.errors, []);
  });

  await test("Tabelle (CSV) nennt jedes Tool mit Steckbrief und Lücken; Abdeckung verweist auf das Inventar; KI-Vorschlag bringt einen Steckbrief mit", async () => {
    const p = await open({ files: files() });
    const csv = await p.run(() => inventoryCsv(inventory(state, [])));
    const lines = csv.replace(/^\ufeff/, "").trim().split("\r\n");
    eq(lines.length, 6);
    ok(/^Tool;Art;KI-Funktion;Wofür;Anbieter;Speicherort;Verantwortlich;Bereiche;Datenarten;Schutzbedarf;Auftragsverarbeitung;KI-Risikoklasse;Status;Nächste Prüfung/.test(lines[0]), lines[0]);
    ok(/^HubSpot;Tool;;[^;]*;HubSpot;EU \(Frankfurt\);Leitung Vertrieb;"?Vertrieb, Marketing"?;Personenbezogene Daten;Hoch;Vertrag liegt vor;;Zugelassen/.test(lines[1]), lines[1]);
    ok(/Personio.*10\.01\.2026.*Hoher Schutzbedarf, aber keine Regel/.test(lines[3]), lines[3]);
    await p.run(() => { document.querySelector('.tab[data-area=std]').click(); stdView = "cover"; covLaw = "DSGVO"; renderStandards(); });
    const t = await p.run(() => document.querySelector(".cov-inv").textContent);
    ok(/2 Tools mit personenbezogenen Daten, davon 1 ohne Vertrag/.test(t), t);
    await p.run(() => document.querySelector(".cov-inv [data-area=inv]").click());
    eq(await p.run(() => area), "inv");
    const r = await p.run(() => { state.proposals = normProposals([{ id: "v1", kind: "tool", data: { name: "Perplexity", zweck: "Recherche", steckbrief: { art: "ki", anbieter: "Perplexity AI", speicherort: "USA", datenarten: ["intern"], status: "erfunden" } } }]); const prev = proposalPreview(state.proposals[0]); acceptProposal("v1"); const tl = state.tools.find(x => x.name === "Perplexity"); return { prev, p: tl && tl.profile }; });
    ok(/mit Steckbrief/.test(r.prev), r.prev);
    eq([r.p.kind, r.p.provider, r.p.location, r.p.data, r.p.status], ["ki", "Perplexity AI", "USA", ["intern"], ""]);
    eq(p.errors, []);
  });

  await test("Englisch: Inventar, Landkarte, Steckbrief-Fenster und KI-Register ohne deutsche Resttexte", async () => {
    const p = await open({ lang: "en", files: files("en") });
    await showInv(p);
    const grab = () => p.run(() => [...document.querySelectorAll("#invArea *")].filter(x => !x.children.length && !x.closest("[data-no-i18n]")).map(x => x.textContent.trim()).filter(Boolean));
    let texts = await grab();
    for (const m of ["regeln", "risiko", "luecken"]) { await p.run(k => document.querySelector(`[data-inv-mode="${k}"]`).click(), m); texts = texts.concat(await grab()); }
    texts = texts.concat(await p.run(() => [...document.querySelectorAll(".inv-tile .inv-val,.inv-tile .inv-gaps i,.inv-ai")].map(x => x.textContent)));
    await p.run(() => document.querySelector('[data-inv-view="list"]').click()); texts = texts.concat(await grab()).concat(await p.run(() => [...document.querySelectorAll(".inv-table td")].map(x => x.textContent.trim()).filter(Boolean)));
    let bad = texts.filter(t => GERMAN.test(t) && !/Leitung Vertrieb|Vertrieb|Personal/.test(t));
    eq(bad, [], "Inventar");
    ok(texts.includes("Map") && texts.includes("Gaps") && texts.some(t => /No responsible person/.test(t)) && texts.some(t => /Personal data/.test(t)), texts.slice(0, 30).join(" | "));
    await p.run(() => openToolDlg("notion"));
    await new Promise(r => setTimeout(r, 150));
    const dlg = await p.run(() => [...document.querySelectorAll("#oProfBox summary, #oProfBox label, #oProfBox .hint, #oProfBox option, #oProfBox span")].map(x => x.textContent.trim()).filter(Boolean).concat([...document.querySelectorAll("#oProfBox [placeholder]")].map(x => x.placeholder)));
    bad = dlg.filter(t => GERMAN.test(t)); eq(bad, [], "Steckbrief-Fenster");
    ok(dlg.some(t => /Tool with an AI feature/.test(t)) && dlg.some(t => /Protection need/.test(t)) && dlg.some(t => /Agreement missing/.test(t)), dlg.join(" | ").slice(0, 400));
    await p.run(() => { document.querySelector("#toolDlg").close(); document.querySelector('.tab[data-area=std]').click(); stdView = "register"; renderStandards(); });
    await new Promise(r => setTimeout(r, 150));
    const reg = await p.run(() => [...document.querySelectorAll("#stdArea button, #stdArea th, #stdArea .hint, #stdArea .cov-sum-top *")].map(x => x.textContent.trim()).filter(Boolean));
    bad = reg.filter(t => GERMAN.test(t) && !/^Notion AI|^Claude/.test(t)); eq(bad, [], "KI-Register");
    eq(await p.run(() => document.querySelector("#moreMenu [data-area=inv]").textContent), "Inventory");
    eq(p.errors, []);
  });
};
