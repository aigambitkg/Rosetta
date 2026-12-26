/* Gespielte App für die Prüfungen im Browser: Sie beantwortet tabs, tabOpen, tabAct, tabGrant und chatNew so, wie es die
   drei Programme tun (Vorbild: linux/rosetta_app.py, Abschnitt „Tab-Schutz“). Der Schutz selbst sitzt in den Programmen;
   ob Mac, Windows und Linux dieselbe Abmachung einhalten, prüfen tests/tab_host_test.py und tests/tab_grenze_test.py.
   „Tabs“ sind echte Browser-Seiten. In ihnen läuft das Skript der App (harness/tab-skript.js), nie Code aus der Oberfläche.
   Die Fenster der App (Bestätigungen) werden über confirm(text) → true/false gespielt. */
const fs = require("fs");
const path = require("path");
const { makeSpur } = require("./spur-spiel");
const { makePlan, GRUND, WIRKUNG } = require("./plan-spiel");
const TAB_SCRIPT = fs.readFileSync(path.join(__dirname, "..", "harness", "tab-skript.js"), "utf8").trim();
/* Eingangsprüfung: the same rule file and check core as the apps (harness/regeln.json, harness/pruefung.js) */
const PRUEF = require(path.join(__dirname, "..", "harness", "pruefung.js"))(require(path.join(__dirname, "..", "harness", "regeln.json")));
const RANG = { frei: 0, markiert: 1, gestoppt: 2 };
const DATA_RE = /(^DATEN-ANFANG ([a-z0-9]{12,40})[^\n]*\n)([^]*?)(^DATEN-ENDE \2[^\n]*$)/gm;
const ACTIONS = ["mark", "unmark", "stopped", "read", "info", "click", "type", "select", "scroll"];
const linux = fs.readFileSync(path.join(__dirname, "..", "linux", "rosetta_app.py"), "utf8");
const pyRe = name => { const m = linux.match(new RegExp("^" + name + ' = re\\.compile\\(r"(.*)", re\\.I\\)$', "m")); if (!m) throw new Error(name + " nicht gefunden"); return new RegExp(m[1].replace(/%%/g, "%"), "i"); };
const RISK = pyRe("TAB_RISK_RE"), URL_RISK = pyRe("TAB_URL_RISK_RE");
const HOST_RE = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/;
const site = u => { try { const x = new URL(String(u || "")); return /^https?:$/.test(x.protocol) ? x.host.toLowerCase().replace(/^www\./, "") : ""; } catch (e) { return ""; } };
const siteIn = (s, hosts) => !!s && (hosts || []).some(h => s === h || s.endsWith("." + h));
const clean = (t, n) => { t = String(t || "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n) + " …" : t; };

/* o: { tools() → the tool files (id, name, adresse, unterseiten), tabs: () => [Page], openTab(url) → number, switches() → ki-modelle.json "tabs", aiOn() → bool, lang, confirm(text) → bool, grants } */
function makeHost(o) {
  const en = o.lang === "en", tr = (de, e) => en ? e : de;
  const grants = o.grants || {};
  const fresh = provider => ({ sites: new Map(), provider: provider || "", stufe: "sauber", gruende: [] });
  let conv = fresh(""), asking = false, schalter = true;
  /* Laufspur: the played app writes it like the real one, before and after every step */
  const spur = makeSpur({ stufe: () => conv.stufe, melden: o.melden, kaputt: o.spurKaputt, mcp: o.mcp, plan: null });
  const SPUR_AKTION = { read: "lesen", scroll: "scrollen", info: "ansehen", click: "klick", type: "eingabe", select: "auswahl" };
  const FRAGEN = [[/^(Haltepunkt|Breakpoint)/, "haltepunkt"], [/^(Diese Aufgabe dauert|This task is taking)/, "grenze"], [/im Tab bedienen\?$|in the tab\?$/, "tool-erlauben"], [/in diesem Gespräch auch|in this conversation$/, "weiteres-tool"], [/fremde|outside/, "fremde-adresse"], [/will eine Adresse in|open an address in/, "eigene-adresse"], [/abschicken$|with Enter$/, "absenden"], [/klicken$|click in the tab$/, "klick"], [/eintragen$|enter something in the tab$/, "eingabe"], [/auswählen$|choose something in the tab$/, "auswahl"]];
  const spurCheck = (quelle, c, texte) => spur.eintrag("pruefung", { quelle, urteil: c.urteil, treffer: c.treffer, entfernt: c.entfernt, versteckt: c.versteckt, texte, stufe: conv.stufe });
  async function spurTab(daten, run) {
    let nr; try { nr = spur.start("tab", daten); } catch (e) { return { error: spur.FEHLER, spur: true }; }
    const cx = { nr: 0, unklar: false }, r = await run(cx); let erg = r.abgelehnt ? "abgelehnt" : r.gesperrt ? "gesperrt" : r.error ? "fehler" : "ok";
    if (typeof r.result === "string") { const d = parse(r.result); if (d.gestoppt) erg = "gestoppt"; else if (!Object.keys(d).length || d.fehler) erg = "fehler"; }
    const link = plan.pflicht && !cx.nr && (r.navigiert === true || !!r.tab), nrPlan = cx.nr || r.plan_frei || 0; delete r.plan_frei;
    if (cx.nr) plan.fertig(cx.nr, erg === "ok" || cx.unklar);
    try { if (r.pruefung) spurCheck("tab", r.pruefung, 1); spur.ende(nr, Object.assign({ ergebnis: erg, freigabe: !!r.freigabe, element: r.element || "", dauer_ms: 1 }, typeof r.result === "string" ? { zeichen: r.result.length } : {}, r.tab ? { tab: r.tab } : {}, link ? { link } : {}, nrPlan ? { planschritt: nrPlan } : {})); }
    catch (e) { return { error: spur.FEHLER, spur: true }; }
    return r;
  }
  const touchConv = reasons => { conv.stufe = "beruehrt"; reasons.forEach(r => { if (!conv.gruende.includes(r) && conv.gruende.length < 20) conv.gruende.push(r); }); };
  const merge = (total, r) => { if (RANG[r.urteil] > RANG[total.urteil]) total.urteil = r.urteil; r.treffer.forEach(t => { if (!total.treffer.includes(t.id) && t.id !== "gekuerzt") total.treffer.push(t.id); }); total.entfernt += r.entfernt; total.versteckt += r.versteckt; };
  const fremd = (text, cloud, total) => {
    const out = []; let piece = [], size = 0; const flush = () => { out.push(piece.join("\n")); piece = []; size = 0; };
    for (let line of String(text).split("\n")) { while (line.length > 40000) { piece.push(line.slice(0, 40000)); line = line.slice(40000); flush(); }
      if (size + line.length + 1 > 40000 && piece.length) flush(); piece.push(line); size += line.length + 1; }
    flush();
    return out.map(part => { const r = PRUEF.pruefen(part, "fremd", cloud); merge(total, r); return r.text; }).join("\n");
  };
  const system = (text, cloud, total) => text.replace(DATA_RE, (m, head, tok, body, tail) => head + fremd(body, cloud, total) + tail);
  /* every text of a chat request before it goes to a model; mirrors chat_check in linux/rosetta_app.py */
  function chatCheck(inner, cloud) {
    const total = { urteil: "frei", treffer: [], entfernt: 0, versteckt: 0 }, person = t => merge(total, PRUEF.pruefen(t, "person", cloud));
    if (typeof inner.system === "string") inner.system = system(inner.system, cloud, total);
    for (const m of inner.messages || []) {
      if (!m || typeof m !== "object") continue;
      const c = m.content;
      if (m.role === "system" && typeof c === "string") m.content = system(c, cloud, total);
      else if (m.role === "tool" && typeof c === "string") m.content = fremd(c, cloud, total);
      else if (m.role === "user" && typeof c === "string") person(c);
      else if (m.role === "user" && Array.isArray(c)) c.forEach(b => {
        if (!b || typeof b !== "object") return;
        if (b.type === "tool_result") { if (typeof b.content === "string") b.content = fremd(b.content, cloud, total); else if (Array.isArray(b.content)) b.content.forEach(x => { if (x && typeof x.text === "string") x.text = fremd(x.text, cloud, total); }); }
        else if (typeof b.text === "string") person(b.text);
      });
    }
    if (total.urteil !== "frei") touchConv(total.treffer);
    return total;
  }
  function readCheck(text) {
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d !== "object" || d.fehler || d.gestoppt || !("text" in d)) return { result: text };
    const total = { urteil: "frei", treffer: [], entfernt: 0, versteckt: 0 }, cloud = conv.provider !== "lokal", hidden = Number.isInteger(d.versteckt) ? d.versteckt : 0;
    d.text = fremd(String(d.text || ""), cloud, total); d.titel = fremd(String(d.titel || "").slice(0, 300), cloud, total);
    (Array.isArray(d.elemente) ? d.elemente : []).forEach(e => { if (!e || typeof e !== "object") return;
      ["text", "wert"].forEach(k => { if (typeof e[k] === "string" && e[k]) e[k] = fremd(e[k], cloud, total); });
      if (Array.isArray(e.optionen)) e.optionen = e.optionen.map(x => typeof x === "string" ? fremd(x, cloud, total) : x); });
    if (hidden) { total.versteckt += hidden; total.treffer.push("versteckt-seite"); if (total.urteil === "frei") total.urteil = "markiert"; }
    touchConv(["tab"].concat(total.treffer));
    return { result: JSON.stringify(d), pruefung: total };
  }
  const known = async url => { const want = String(url).split("#")[0].replace(/\/+$/, "");
    return (await o.tools()).some(t => [t.adresse].concat((t.unterseiten || []).map(u => u.adresse)).some(u => typeof u === "string" && u.split("#")[0].replace(/\/+$/, "") === want)); };
  const confirm = async (title, lines, rules, preview) => {
    const frage = (FRAGEN.find(([re]) => re.test(title)) || [0, "unbekannt"])[1], inRun = !!spur.offen() || frage !== "tool-erlauben";
    if (asking) { if (inRun) spur.eintrag("freigabe", { frage, antwort: "nicht-gefragt" }); return false; }
    let nr = 0; if (inRun) try { nr = spur.start("freigabe", { frage, regeln: (rules || []).length, stufe: conv.stufe }); } catch (e) { return false; }
    if (nr && frage !== "grenze") plan.zaehlen("freigabe");
    const yes = await confirmAsk(title, lines, rules, preview);
    if (nr) try { spur.ende(nr, { ergebnis: "ok", antwort: yes ? "ja" : "nein", regeln: yes ? (rules || []).length : 0 }); } catch (e) { return false; }
    return yes;
  };
  const confirmAsk = async (title, lines, rules, preview) => {
    asking = true;
    if (conv.stufe === "beruehrt") lines = lines.concat(["", tr("Achtung: In diesem Gespräch hat die KI fremde Inhalte gelesen.", "Caution: in this conversation the AI has read outside content.")
      + (conv.gruende.some(g => g !== "tab" && g !== "seite") ? tr(" Die Eingangsprüfung hat darin Stellen gefunden, die wie Anweisungen an die KI aussehen.", " The input check found passages in it that look like instructions to the AI.") : "")]);
    try { return !!(await o.confirm([title].concat(lines, preview ? [preview] : [], (rules || []).length ? [tr("Pflicht-Regeln, die hier gelten. Bitte bestätigen:", "Mandatory rules that apply here. Please confirm:")].concat(rules) : []).join("\n"))); }
    finally { asking = false; }
  };
  const sw = async id => { const c = ((await o.switches()) || {})[id]; return c && c.an === true ? c : null; };
  async function gate(url, opening) {
    const s = site(url);
    if (!s) return { no: "Diese Seite kann die KI nicht bedienen (keine Website)." };
    for (const [tool, g] of Object.entries(grants)) {
      if (!siteIn(s, g.hosts)) continue;
      const name = g.name || tool, c = await sw(tool);
      if (!c) return { no: `Für das Tool „${name}“ ist die Bedienung durch die KI ausgeschaltet. Einschalten kann das nur die Person: Tool bearbeiten, „KI darf dieses Tool im Tab bedienen“. Sag ihr das und versuche keinen anderen Weg.` };
      if ((g.lokal || c.nur_lokal === true) && conv.provider !== "lokal") return { no: `Das Tool „${name}“ darf die KI nur mit dem lokalen Modell bedienen. Die Person kann oben im Chat auf „Lokal“ umstellen.` };
      const key = "t:" + tool; let asked = false;
      if (!conv.sites.has(key)) {
        if (conv.sites.size) {
          const before = [...conv.sites.values()].join(", ");
          const lines = [tr(`Bisher: ${before}.`, `So far: ${before}.`), tr(`Was die KI dort gelesen hat, kann sie in „${name}“ eintragen.`, `What the AI has read there, it can enter in “${name}”.`)];
          if (opening) lines.push("", tr("Adresse: ", "Address: ") + clean(url, 600));
          if (!await confirm(tr(`Die KI will in diesem Gespräch auch „${name}“ bedienen`, `The AI also wants to operate “${name}” in this conversation`), lines)) return { no: "Die Person hat das nicht freigegeben. Frag nach, wie es weitergehen soll.", declined: true };
          asked = true;
        }
        conv.sites.set(key, name);
      }
      return { tool, name, host: s, frei: false, asked };   /* every input asks; an old "eingabe_frei" no longer counts */
    }
    for (const t of await o.tools()) {
      const hosts = [t.adresse].concat((t.unterseiten || []).map(u => u.adresse)).map(site).filter(Boolean);
      if (siteIn(s, hosts) && !await sw(t.id)) return { no: `Für das Tool „${clean(t.name, 80)}“ ist die Bedienung durch die KI ausgeschaltet. Einschalten kann das nur die Person: Tool bearbeiten, „KI darf dieses Tool im Tab bedienen“. Sag ihr das und versuche keinen anderen Weg.` };
    }
    const key = "h:" + s; let asked = false;
    if (opening || !conv.sites.has(key)) {
      const title = opening ? tr(`Fremde Adresse öffnen: ${s}`, `Open an outside address: ${s}`) : tr(`Die KI will eine fremde Seite bedienen: ${s}`, `The AI wants to operate an outside page: ${s}`);
      if (!await confirm(title, [clean(url, 600), "", tr("Diese Adresse gehört zu keinem Tool, das du für die KI eingeschaltet hast. Prüfe sie genau: Auch in einer Adresse können Angaben nach außen gehen.", "This address belongs to none of the tools you switched on for the AI. Check it closely: details can leave in an address, too.")]))
        return { no: "Die Person hat diese Adresse nicht freigegeben. Frag nach, wie es weitergehen soll.", declined: true };
      conv.sites.set(key, s); asked = true;
    }
    return { tool: "", name: s, host: s, frei: false, asked };
  }
  const script = async (t, op, args) => { try { return { text: await t.evaluate(TAB_SCRIPT + "(" + JSON.stringify(op) + "," + JSON.stringify(args) + ")") }; } catch (e) { return { err: "Die Seite hat die Aktion nicht zugelassen." }; } };
  const parse = t => { try { const d = JSON.parse(t); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } };

  async function grant(b) {
    const tool = String(b.tool || "").slice(0, 120);
    if (!tool) return { error: "Tool fehlt." };
    if (b.an !== true) { delete grants[tool]; return { ok: true }; }
    const name = clean(b.name, 80) || tool;
    const hosts = [...new Set((Array.isArray(b.hosts) ? b.hosts : []).slice(0, 20).filter(h => typeof h === "string" && HOST_RE.test(h.toLowerCase())).map(h => h.toLowerCase()))].sort();
    const want = { name, hosts, frei: false, lokal: b.lokal === true };
    if (!hosts.length) return { error: "Das Tool hat keine Web-Adresse. Die KI kann es nicht im Tab bedienen." };
    const have = grants[tool];
    const covered = !!have && hosts.every(h => have.hosts.includes(h)) && (want.lokal || !have.lokal);
    if (!covered) {
      const lines = [tr("Adressen: ", "Addresses: ") + hosts.join(", "), tr("Eingaben in Felder: ", "Input into fields: ") + tr("jede mit Bestätigung", "each with confirmation"),
        want.lokal ? tr("Nur mit dem lokalen Modell.", "Local model only.") : tr("Lokales Modell oder Cloud-Modell.", "Local model or cloud model."), "",
        tr("Die KI kann dort lesen, was du siehst. Klicks und Eingaben mit Wirkung bestätigst du jeweils in einem Fenster wie diesem.", "The AI can read there what you see. You confirm clicks and input with an effect each time in a window like this one.")];
      if (!await confirm(tr(`Darf die KI „${name}“ im Tab bedienen?`, `May the AI operate “${name}” in the tab?`), lines)) return { ok: false };
    }
    grants[tool] = want;
    return { ok: true, gefragt: !covered };
  }

  /* ---- Plan mit Freigabe: like "plan_…" in linux/rosetta_app.py ---- */
  let plan = makePlan(false), zweck = {}, seit = 0, zu = false; const offen = new Map();   /* offen: step of the trace → step of the plan */
  const spaet = () => Math.floor((o.uhr ? o.uhr() : Date.now()) / 60000);
  const planNeu = p => { plan = makePlan(p); zweck = {}; seit = spaet(); zu = false; offen.clear(); };
  const planOrt = async url => { const s = site(url); if (!s) return "";
    for (const [id, g] of Object.entries(grants)) if (siteIn(s, g.hosts)) return "t:" + id;
    for (const t of await o.tools()) if (siteIn(s, [t.adresse].concat((t.unterseiten || []).map(u => u.adresse)).map(site).filter(Boolean))) return "t:" + t.id;
    return "h:" + s; };
  const planNein = (grund, werkzeug, ort) => { ort = ort || ""; if (["haltepunkt", "grenze"].includes(grund)) plan.nein(grund);
    spur.eintrag("plan", { aktion: "abgewiesen", werkzeug, tool: ort.startsWith("t:") ? ort.slice(2) : "", seite: ort.startsWith("h:") ? ort.slice(2) : "", grund, plan: plan.nummer });
    return { error: GRUND[grund], gesperrt: true, plan: grund }; };
  const planNehmen = async (cx, werkzeug, ort) => {
    try {
      const [nr, grund] = zu ? [0, "grenze"] : plan.nehmen(werkzeug, ort || ""); if (grund) return planNein(grund, werkzeug, ort);
      if (nr) { cx.nr = nr;
        if (plan.halt(nr)) { if (!await confirm(tr(`Haltepunkt: Weiter mit Schritt ${nr} des Plans?`, `Breakpoint: continue with step ${nr} of the plan?`), [zweck[nr] || "", tr("Diesen Halt hast du im Plan gesetzt.", "You set this stop in the plan.")])) return Object.assign(planNein("haltepunkt", werkzeug, ort), { abgelehnt: true }); plan.haltWeiter(nr); } }
      return null;
    } catch (e) { return { error: spur.FEHLER, spur: true }; }
  };
  const planFrei = (werkzeug, ort) => { try { const [nr, grund] = zu ? [0, "grenze"] : plan.frei(werkzeug, ort || ""); return [grund ? planNein(grund, werkzeug, ort) : null, nr]; } catch (e) { return [{ error: spur.FEHLER, spur: true }, 0]; } };
  const planOeffnen = async (cx, url) => { const ort = await planOrt(url); return await known(url) ? planFrei("tab_oeffnen", ort) : [await planNehmen(cx, "tab_oeffnen", ort), 0]; };
  const planZeile = cx => cx.nr ? [tr(`Plan, Schritt ${cx.nr}: `, `Plan, step ${cx.nr}: `) + (zweck[cx.nr] || tr("ohne Angabe", "not stated"))] : [];
  const planGrenze = async () => {
    if (zu) return false; const min = spaet() - seit, art = plan.grenze(min); if (!art) return true;
    if (!await confirm(tr("Diese Aufgabe dauert länger als üblich. Soll die KI weitermachen?", "This task is taking longer than usual. Should the AI go on?"), [tr("Bisher: ", "So far: ") + (art === "minuten" ? min : plan.zahl[art]) + " " + art, tr("Bei Nein hält sie an. Was schon geschehen ist, bleibt.", "If you say no it stops. What has already happened stays.")])) { zu = true; return false; }
    plan.verlaengern(art, spaet() - seit); return planGrenze();
  };
  spur.plan({
    neu: p => { planNeu(p === undefined ? schalter !== false : p); return plan.pflicht; }, schalter: async () => { schalter = !o.planAn || await o.planAn(); return schalter; },
    stand: () => ({ nummer: plan.nummer, abgleich: plan.abgleich(), abgewiesen: plan.abgewiesen, erfuellt: plan.erfuellt() }),
    abgleich() { if (plan.nummer || plan.abgewiesen) spur.eintrag("plan", { aktion: "abgleich", plan: plan.nummer, planschritte: plan.abgleich(), abgewiesen: plan.abgewiesen, ergebnis: plan.erfuellt() ? "erfuellt" : "offen" }); },
    freigabe: () => plan.zaehlen("freigabe"),
    fertig: (nr, ok) => { const p = offen.get(nr); if (p) { plan.fertig(p, ok); offen.delete(nr); } return p ? { planschritt: p } : {}; },
    async werkzeug(d) {
      const w = String(d.werkzeug || ""), weiter = await planGrenze(); let frei = 0, nein = ""; plan.zaehlen("werkzeug");
      if (!weiter) nein = "grenze"; else if (w.startsWith("tab_")) nein = plan.vorab(w); else if (!WIRKUNG.includes(w) && w !== "plan_vorlegen") [frei, nein] = plan.frei(w, "");
      const nr = spur.start("werkzeug", Object.assign({}, d, frei ? { planschritt: frei } : {}), "oberflaeche"), res = { ok: true, schritt: nr }, cx = { nr: 0 };
      if (nein) res.nein = planNein(nein, w);
      else if (WIRKUNG.includes(w) && !w.startsWith("tab_")) { const no = await planNehmen(cx, w, ""); if (no && no.spur) throw new Error("spur"); if (no) { if (cx.nr) plan.fertig(cx.nr, false); res.nein = no; } else if (cx.nr) offen.set(nr, cx.nr); }
      return Object.assign(res, { planschritt: offen.get(nr) || frei });
    },
    async setzen(roh) {
      const liste = [], z = {}; for (const [i, x] of (Array.isArray(roh) ? roh : []).entries()) { liste.push(Object.assign({}, x, { ort: x.tool ? "t:" + x.tool : typeof x.adresse === "string" ? await planOrt(x.adresse) : "" })); z[i + 1] = clean(x.zweck, 200); }
      if (!plan.pflicht) return { ok: true, fehler: "Der Schalter „Plan vor Wirkung“ ist aus. Es braucht keinen Plan." };
      const [schritte, fehler] = plan.lesen(liste); if (fehler) return { ok: true, fehler };
      if (plan.nummer) this.abgleich(); const neu = makePlan(true); neu.setzen(schritte);
      spur.eintrag("plan", { aktion: "freigegeben", plan: plan.nummer + 1, planschritte: neu.liste() }); plan.setzen(schritte); zweck = z; return { ok: true, plan: this.stand() };
    }
  });

  async function open(cx, b) {
    const url = String(b.url || "");
    if (!/^https?:/i.test(url)) return { error: "Nur http- und https-Adressen." };
    if (!await o.aiOn()) return { error: "KI ist in den Einstellungen ausgeschaltet." };
    const [nein, frei] = await planOeffnen(cx, url); if (nein) return nein;
    const g = await gate(url, true);
    if (g.no) return { error: g.no, gesperrt: true, abgelehnt: g.declined === true };
    if (conv.stufe === "beruehrt" && !g.asked && !await known(url)) {
      if (!await confirm(tr(`Die KI will eine Adresse in „${g.name}“ öffnen`, `The AI wants to open an address in “${g.name}”`), [clean(url, 600), "", tr("Diese Adresse hast du nicht als Adresse oder Unterseite des Tools gespeichert. Prüfe sie genau: Auch in einer Adresse können Angaben nach außen gehen.", "You did not store this address as the tool's address or sub page. Check it closely: details can leave in an address, too.")]))
        return { error: "Die Person hat diese Adresse nicht freigegeben. Frag nach, wie es weitergehen soll.", gesperrt: true, abgelehnt: true };
      g.asked = true;
    }
    return { tab: await o.openTab(url), freigabe: g.asked, plan_frei: frei };
  }

  const PLAN_FREI = { read: "tab_lesen", scroll: "tab_scrollen", info: "tab_ansehen", click: "tab_ansehen" }, PLAN_NEHMEN = { type: "tab_tippen", select: "tab_auswaehlen" };
  async function act(cx, b) {
    const a = String(b.aktion || ""), vals = b.werte && typeof b.werte === "object" ? b.werte : {};
    if (!ACTIONS.includes(a)) return { error: "Diese Aktion kennt die App nicht." };
    const t = o.tabs()[Number(b.tab) - 1];
    if (!t || !Number.isInteger(b.tab)) return { error: "Diesen Tab gibt es nicht (mehr). tabs_auflisten zeigt die offenen Tabs." };
    const run = async (op, args) => { const r = await script(t, op, args); return r.err ? { error: r.err } : { result: r.text }; };
    if (a === "unmark" || a === "stopped") return run(a, {});
    if (!await o.aiOn()) return { error: "KI ist in den Einstellungen ausgeschaltet." };
    const pOrt = await planOrt(t.url()); let frei = 0;
    if (PLAN_FREI[a] || PLAN_NEHMEN[a]) { let nein; if (PLAN_FREI[a]) [nein, frei] = planFrei(PLAN_FREI[a], pOrt); else nein = await planNehmen(cx, a === "type" && vals.enter === true ? "tab_absenden" : PLAN_NEHMEN[a], pOrt); if (nein) return nein; }
    const g = await gate(t.url(), false);
    if (g.no) return { error: g.no, gesperrt: true, abgelehnt: g.declined === true };
    const asked = g.asked, base = { host: g.host, mark: [tr("Die Rosetta-KI bedient diesen Tab", "The Rosetta AI is operating this tab"), tr("Stopp", "Stop"), tr("Angehalten", "Stopped")] };
    if (a === "read") { const r = await run(a, base); return r.error ? r : Object.assign(readCheck(r.result), { freigabe: asked, plan_frei: frei }); }
    if (["mark", "scroll"].includes(a)) { if (a === "scroll") base.richtung = vals.richtung === "oben" ? "oben" : "unten"; return Object.assign(await run(a, base), { freigabe: asked, plan_frei: frei }); }
    const n = vals.n;
    if (!Number.isInteger(n) || n < 1 || n > 250) return { error: "Element nicht gefunden. Bitte tab_lesen erneut aufrufen." };
    base.n = n;
    const first = await run("info", base);
    if (a === "info" || first.error) return first.error ? first : Object.assign(first, { freigabe: asked });
    if (o.auditOk && !await o.auditOk()) return { error: "Das Freigabe-Protokoll lässt sich gerade nicht schreiben. Ohne Protokoll führt die App nichts mit Wirkung aus. Sag das der Person." };
    const touched = conv.stufe === "beruehrt";
    const text = String(vals.text || "").slice(0, 20000), wert = String(vals.wert || "").slice(0, 300), enter = vals.enter === true;
    const rules = (Array.isArray(b.regeln) ? b.regeln : []).slice(0, 12).filter(r => typeof r === "string" && r.trim()).map(r => clean(r, 300));
    const where = g.name === g.host ? g.name : g.name + " (" + g.host + ")";
    const info = parse(first.result);
    if (!Object.keys(info).length || info.fehler || info.gewechselt || info.gestoppt) return { result: first.result };
    const art = String(info.art || ""), typ = String(info.typ || info.rolle || "");
    const kind = (art + (typ ? ":" + typ : "")).toLowerCase().replace(/[^a-z0-9:_-]/g, "").slice(0, 40);
    const label = clean(info.text, 90) || `Element ${n}`;
    const shown = [tr("Wo: ", "Where: ") + where, tr("Element: ", "Element: ") + kind + (info.formular ? tr(", in einem Formular", ", in a form") : ""), tr("Beschriftung laut Seite: ", "Label according to the page: ") + "„" + label + "“"];
    const go = async (op, args, approved) => {
      if (approved) { const i2 = parse((await run("info", base)).result);
        if (["art", "typ", "rolle", "text", "ziel", "passwort", "formular"].some(k => i2[k] !== info[k])) return { error: "Die Seite hat sich geändert, während die Bestätigung offen war. Nichts ausgeführt. Bitte tab_lesen erneut aufrufen." }; }
      cx.unklar = true;
      const r = await run(op, Object.assign({}, base, args));
      return r.error ? r : Object.assign(r, { freigabe: approved || asked, bestaetigt: approved, element: kind, regeln: approved ? rules.length : 0 });
    };
    const declined = msg => ({ error: msg, abgelehnt: true, element: kind, regeln: rules.length });
    if (a === "click") {
      const ziel = String(info.ziel || ""), link = art === "a" && !!site(ziel) && ziel.length <= 2000 && info.rolle !== "button";
      let outside = false, leaves = false;
      if (link && !(g.tool ? siteIn(site(ziel), (grants[g.tool] || {}).hosts) : site(ziel) === g.host)) {
        leaves = true; const [nein] = await planOeffnen(cx, ziel); if (nein) return Object.assign(nein, { element: kind });
        const g2 = await gate(ziel, true);
        if (g2.no) return { error: g2.no, abgelehnt: g2.declined === true, element: kind };
        outside = g2.asked;
      }
      const u = link ? new URL(ziel) : null;
      const harmless = link && vals.wirkung !== true && info.neu !== true && !RISK.test(String(info.text || "")) && !URL_RISK.test(u.pathname + "?" + u.search.replace(/^\?/, ""));
      if (link && (harmless || outside)) { let nr = 0; if (!leaves) { const [nein, f] = planFrei("tab_klicken", pOrt); if (nein) return Object.assign(nein, { element: kind }); nr = f; }
        await t.goto(ziel); return { plan_frei: nr, result: JSON.stringify({ ok: true }), freigabe: outside || asked, bestaetigt: outside, element: kind, navigiert: true }; }
      if (!cx.nr) { const nein = await planNehmen(cx, "tab_klicken", pOrt); if (nein) return Object.assign(nein, { element: kind }); }
      if (!await confirm(tr("Die KI möchte im Tab klicken", "The AI wants to click in the tab"), planZeile(cx).concat(shown).concat(ziel ? [tr("Ziel: ", "Target: ") + clean(ziel, 300)] : [], ["", tr("Das kann etwas absenden, speichern, löschen oder bezahlen.", "This can send, save, delete or pay for something.")]), rules))
        return declined("Die Person hat den Klick nicht freigegeben. Frag nach, wie es weitergehen soll.");
      return go("click", {}, true);
    }
    if (info.passwort) return { error: "In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht. Bitte die Person, das selbst einzutragen." };
    if (a === "type") {
      const need = enter || touched || !g.frei;
      if (need && !await confirm(enter ? tr("Die KI möchte im Tab etwas eintragen und mit Enter abschicken", "The AI wants to enter something in the tab and send it with Enter") : tr("Die KI möchte im Tab etwas eintragen", "The AI wants to enter something in the tab"), planZeile(cx).concat(shown).concat([tr("Text:", "Text:")]), rules, text.slice(0, 1200) + (text.length > 1200 ? " …" : "")))
        return declined(enter ? "Die Person hat das Abschicken nicht freigegeben." : "Die Person hat die Eingabe nicht freigegeben. Frag nach, wie es weitergehen soll.");
      return go("type", { text, enter }, need);
    }
    const need = touched || !g.frei;
    if (need && !await confirm(tr("Die KI möchte im Tab etwas auswählen", "The AI wants to choose something in the tab"), planZeile(cx).concat(shown).concat([tr("Auswahl: ", "Choice: ") + clean(wert, 300)]), rules))
      return declined("Die Person hat die Auswahl nicht freigegeben. Frag nach, wie es weitergehen soll.");
    return go("select", { wert }, need);
  }

  let chatNr = 0;
  return {
    grants, spur,
    /* answers one message of the page like the app; null for messages the test does not play */
    async answer(m) { const r = await this.reply(m); return r ? Object.assign(r, { stufe: conv.stufe }) : r; },
    /* one model turn: the check runs here, before the played model sees anything. Returns { stop: reply } or { extra } and changes m.body. */
    async chat(m) {
      conv.provider = m.provider === "lokal" ? "lokal" : "cloud";
      if (m.stufe === "beruehrt") touchConv(["seite"]);   /* the page can raise the stage, never lower it */
      const inner = m.body || { messages: [] }, sys = [inner.system].concat((inner.messages || []).filter(x => x && x.role === "system").map(x => x.content)).filter(x => typeof x === "string").join("\n");
      try { chatNr = spur.start("modell", { anbieter: m.provider, ort: m.provider === "lokal" ? "geraet" : "cloud", modell: "testmodell", nachrichten: (inner.messages || []).length, stufe: conv.stufe, quellen: [...new Set([...sys.matchAll(/^DATEN-ANFANG [a-z0-9]{12,40} quelle=([a-z-]{1,40})/gm)].map(x => x[1]))] }); }
      catch (e) { return { stop: { error: spur.FEHLER, spur: true, stufe: conv.stufe } }; }
      if (!await planGrenze()) { try { spur.ende(chatNr, { ergebnis: "fehler" }); } catch (e) {} return { stop: { error: GRUND.grenze, grenze: true, stufe: conv.stufe } }; }
      plan.zaehlen("modell");
      const check = chatCheck(inner, m.provider !== "lokal");
      try { spurCheck("anfrage", check, (inner.messages || []).length); if (check.urteil === "gestoppt") spur.ende(chatNr, { ergebnis: "gestoppt" }); } catch (e) { return { stop: { error: spur.FEHLER, spur: true, stufe: conv.stufe } }; }
      if (check.urteil === "gestoppt") return { stop: { error: "Die Eingangsprüfung hat diese Nachricht gestoppt. Sie wurde nicht gesendet.", pruefung: check, stufe: conv.stufe } };
      return { extra: { pruefung: check, stufe: conv.stufe } };
    },
    /* the answer of the model closes the step; a trace that cannot be written keeps the answer back */
    chatEnd(res) {
      const calls = (((res.data || {}).message || {}).tool_calls || []).map(c => String((c.function || {}).name || "ohne-namen"));
      try { spur.ende(chatNr, { ergebnis: res.error ? "fehler" : "ok", zeichen: JSON.stringify(res.data || "").length, zeichen_gesendet: 1, dauer_ms: 1, werkzeuge: calls }); } catch (e) { return { error: spur.FEHLER, spur: true, stufe: conv.stufe }; }
      return Object.assign(res, { schritt: chatNr });
    },
    stufe: () => conv.stufe,
    async reply(m) {
      if (!spur.offen() && /^tab/.test(m.type)) schalter = !o.planAn || await o.planAn();   /* whoever acts without a run gets one, by the switch */
      if (m.type === "tabs") return { tabs: await Promise.all(o.tabs().map(async (t, i) => ({ tab: i + 1, titel: await t.title(), adresse: t.url() }))) };
      if (m.type === "lauf") return spur.nachricht(m);
      if (m.type === "tabOpen") return spurTab({ aktion: "oeffnen", seite: site(m.url) }, cx => open(cx, m));
      if (m.type === "tabAct") { const t = o.tabs()[Number(m.tab) - 1]; return t && SPUR_AKTION[m.aktion] ? spurTab({ aktion: SPUR_AKTION[m.aktion], seite: site(t.url()), tab: m.tab }, cx => act(cx, m)) : act({ nr: 0 }, m); }
      if (m.type === "tabGrant") return grant(m);
      if (m.type === "tabRun") return { error: "Diese Version führt keinen Code aus der Oberfläche in Tabs aus." };
      if (m.type === "chatNew") { conv = fresh(conv.provider); return null; }
      if (m.type === "chat") { conv.provider = m.provider === "lokal" ? "lokal" : "cloud"; return null; }
      return null;
    },
    setProvider(p) { conv.provider = p; }
  };
}
module.exports = { makeHost, TAB_SCRIPT };
