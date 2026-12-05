/* Firmenkonto (SSO) in der Oberfläche: aus, bis ein Anmeldedienst hinterlegt ist; verbunden wird nur nach Klick;
   die Bestätigung wird hier geprüft (Signatur, Aussteller, Anwendung, Zeit, Domain, Bindung an den Schlüssel) und
   steht signiert im Freigabe-Protokoll; im Team bestätigt die Leitung nur, was der Anmeldedienst selbst bezeugt.
   Ohne Netz: Die Antworten der App werden über window.__appSso gespielt, der Anmeldedienst ist ein Schlüsselpaar im Test. */
const crypto = require("crypto");
const { open, test, eq, ok } = require("./harness");

const FEAT = ["tabs", "anhaenge", "ki", "chat", "team", "protokoll", "sso"];
const ISS = "https://login.firma.example/11111111-2222/v2.0";
const CFG = { aussteller: ISS, clientId: "rosetta-client" };
const POL = { gesperrt: "", richtlinie: { aussteller: ISS, clientId: "rosetta-client", domain: "" } };
const b64u = b => Buffer.from(b).toString("base64url");
function idp(kid) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const j = publicKey.export({ format: "jwk" });
  const jwk = { kty: "RSA", n: j.n, e: j.e, kid: kid || "k1", alg: "RS256" };
  const sign = (claims, head) => {
    const h = b64u(JSON.stringify(Object.assign({ alg: "RS256", typ: "JWT", kid: jwk.kid }, head || {}))), b = b64u(JSON.stringify(claims));
    return `${h}.${b}.` + b64u(crypto.sign("RSA-SHA256", Buffer.from(`${h}.${b}`), privateKey));
  };
  return { jwk, sign };
}
const IDP = idp();
const now = () => Math.floor(Date.now() / 1000);
const claims = (nonce, over) => Object.assign({ iss: ISS, aud: "rosetta-client", sub: "u-anna", nonce, iat: now() - 5, exp: now() + 3600, name: "Anna Konto", email: "anna@firma.example", email_verified: true }, over || {});
const wait = ms => new Promise(r => setTimeout(r, ms));
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ""; }, sel);
const shown = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
const entries = async p => { await p.run(() => auditFlush()); const f = await p.logFiles(); return f.length ? f[0].inhalt.trim().split("\n").map(l => JSON.parse(l)) : []; };
const openLog = p => p.run(async () => { openAudit(); await auditKeyReady; await auditDeepRefresh(); document.querySelector("#auditHead").innerHTML = auditHeadHtml(); });
/* click "confirm", accept the dialog, return what the page asked the app to do */
async function start(p) {
  await openLog(p);
  await p.click("[data-sso=start]");
  await wait(150);
  const dialog = await text(p, "#confirmDlg");
  await p.click("#confirmYes");
  await wait(150);
  return { dialog, post: (await p.posts("ssoStart")).pop() };
}
const answer = async (p, s) => { await p.evaluate(x => window.__appSso(x), Object.assign({ art: "anmeldung" }, s)); await wait(350); };
async function signIn(p, over, provider) {
  const s = await start(p), pr = provider || IDP;
  await answer(p, { status: "ok", token: pr.sign(claims(s.post.nonce, over)), jwk: pr.jwk, aussteller: ISS, clientId: "rosetta-client" });
  return s;
}

module.exports = async function () {
  console.log("\nFirmenkonto (SSO)");

  await test("Ohne die Funktion der App gibt es weder Einstellung noch Knopf, und nichts wird gesendet", async () => {
    const p = await open();
    await p.click("#syncPill");
    ok(!(await shown(p, "#ssoBox")), "Bereich sichtbar");
    await p.keyboard.press("Escape");
    await openLog(p);
    ok(!(await shown(p, "[data-sso]")), "Knopf sichtbar");
    eq((await p.posts()).filter(x => /^sso/.test(x.type)), []);
    eq(p.errors, []);
  });

  await test("Standard ist aus: Einstellung leer, kein Knopf im Protokoll, keine Verbindung", async () => {
    const p = await open({ features: FEAT, sso: { gesperrt: "", richtlinie: null } });
    await p.click("#syncPill");
    ok(await shown(p, "#ssoBox"), "Bereich fehlt");
    ok((await text(p, "#ssoState")).includes("Aus (Standard)"), "Zustand: " + await text(p, "#ssoState"));
    await p.keyboard.press("Escape");
    await openLog(p);
    ok(!(await shown(p, "[data-sso]")), "Knopf ohne Anmeldedienst sichtbar");
    eq((await p.posts()).filter(x => /^sso/.test(x.type)), []);
    eq(p.errors, []);
  });

  await test("Hinterlegen: ungültige Adresse abgelehnt; gültige steht in den Einstellungen und im Protokoll, verbunden wird noch nicht", async () => {
    const p = await open({ features: FEAT, sso: { gesperrt: "", richtlinie: null } });
    await p.click("#syncPill");
    await p.fill("#ssoIssuer", "http://login.firma.example"); await p.fill("#ssoClient", "rosetta-client");
    await p.click("#ssoSave");
    ok((await text(p, "#toast")).includes("https://"), "http angenommen");
    eq(await p.run(() => !!state.prefs.sso), false);
    await p.fill("#ssoIssuer", "https://accounts.google.com");
    await p.click("#ssoSave");
    ok((await text(p, "#toast")).includes("Google"), "Google ohne Domain angenommen");
    await p.fill("#ssoIssuer", ISS);
    await p.click("#ssoSave");
    await wait(600);
    const cfg = JSON.parse((await p.posts("save")).pop().plan.files.find(f => f.path === "einstellungen/cockpit.json").content);
    eq(cfg.firmenkonto, { aussteller: ISS, client_id: "rosetta-client" });
    ok((await text(p, "#ssoState")).startsWith("An."), "Zustand: " + await text(p, "#ssoState"));
    const es = await entries(p);
    ok(es.some(e => e.art === "einstellung" && e.text.includes("login.firma.example")), "Einstellung nicht im Protokoll");
    eq((await p.posts()).filter(x => /^sso/.test(x.type)), [], "verbindet ohne Klick");
    eq(p.errors, []);
  });

  await test("Bestätigen: Dialog nennt Anmeldedienst und was gesendet wird; Eintrag ist signiert und lässt sich ohne Netz nachrechnen", async () => {
    const p = await open({ features: FEAT, sso: POL });
    const s = await start(p);
    ok(s.dialog.includes("login.firma.example") && s.dialog.includes("Passwort sieht Rosetta nie") && s.dialog.includes("keine Inhalte"), "Dialog: " + s.dialog);
    ok(/^rosetta-sso-1\.[0-9a-f]{64}$/.test(s.post.nonce), "nonce: " + s.post.nonce);
    eq(s.post.einstellung, { aussteller: ISS, clientId: "rosetta-client", domain: "", geheimnis: "", port: 0 });
    ok((await text(p, "#auditHead")).includes("Warte auf die Anmeldung"), "kein Wartehinweis");
    await answer(p, { status: "offen" });
    await answer(p, { status: "ok", token: IDP.sign(claims(s.post.nonce)), jwk: IDP.jwk });
    const es = await entries(p), e = es.find(x => x.art === "identitaet-sso");
    ok(e, "kein Eintrag");
    const code = await p.run(() => auditKey.code);
    eq([e.objekt, e.daten.code, e.daten.name, e.daten.adresse, e.daten.aussteller, e.daten.sub, e.sk, !!e.sig], ["Anna Konto", code, "Anna Konto", "anna@firma.example", ISS, "u-anna", code, true]);
    ok(e.text.includes("anna@firma.example") && e.text.includes(code) && !e.text.includes(e.daten.token.slice(0, 20)), "Text: " + e.text);
    ok((await text(p, "#auditHead")).includes("Über dein Firmenkonto bestätigt: Anna Konto (anna@firma.example)"), "Anzeige: " + await text(p, "#auditHead"));
    const again = await p.run(async () => { const c = await auditOwnDeep(); const e = c.entries.find(x => x.art === "identitaet-sso"), k = c.entries.find(x => x.art === "schluessel");
      const r = await ssoCheck(e.daten.token, e.daten.jwk, { aussteller: e.daten.aussteller, clientId: e.daten.client, domain: "", nonce: ssoNonce(k.daten.x, k.daten.y), at: new Date(e.zeit).getTime() });
      return { clean: c.clean, ok: r.ok, name: r.person && r.person.name }; });
    eq(again, { clean: true, ok: true, name: "Anna Konto" });
    eq(p.errors, []);
  });

  await test("Abgelehnt: fremder Schlüssel, fremder Aussteller, fremde Anwendung, abgelaufen, gefälscht, anderes Verfahren, fremde Domain", async () => {
    const p = await open({ features: FEAT, sso: POL });
    await p.run(() => auditKeyReady);
    const nonce = await p.run(() => ssoNonce(auditKey.x, auditKey.y));
    const other = idp(), tok = IDP.sign(claims(nonce));
    const forged = tok.split("."); forged[1] = b64u(JSON.stringify(claims(nonce, { name: "Chef" })));
    const none = b64u(JSON.stringify({ alg: "none" })) + "." + tok.split(".")[1] + ".";
    const hs = (() => { const h = b64u(JSON.stringify({ alg: "HS256", kid: "k1" })), b = tok.split(".")[1]; return `${h}.${b}.` + b64u(crypto.createHmac("sha256", Buffer.from(IDP.jwk.n, "base64url")).update(`${h}.${b}`).digest()); })();
    const cases = [
      ["gültig", tok, IDP.jwk, {}], ["nonce", IDP.sign(claims("rosetta-sso-1." + "0".repeat(64))), IDP.jwk, {}], ["aussteller", IDP.sign(claims(nonce, { iss: "https://login.boese.example/v2.0" })), IDP.jwk, {}],
      ["anwendung", IDP.sign(claims(nonce, { aud: "andere-app" })), IDP.jwk, {}], ["zwei-anwendungen", IDP.sign(claims(nonce, { aud: ["rosetta-client", "andere"], azp: "andere" })), IDP.jwk, {}],
      ["abgelaufen", IDP.sign(claims(nonce, { iat: now() - 7200, exp: now() - 3600 })), IDP.jwk, {}], ["zukunft", IDP.sign(claims(nonce, { iat: now() + 3600, exp: now() + 7200 })), IDP.jwk, {}],
      ["inhalt-geaendert", forged.join("."), IDP.jwk, {}], ["fremder-schluessel", tok, other.jwk, {}], ["kid", tok, Object.assign({}, IDP.jwk, { kid: "k2" }), {}],
      ["alg-none", none, IDP.jwk, {}], ["alg-hs256", hs, IDP.jwk, {}], ["ohne-konto", IDP.sign(claims(nonce, { sub: "" })), IDP.jwk, {}], ["kaputt", "a.b", IDP.jwk, {}],
      ["domain-passt", tok, IDP.jwk, { domain: "firma.example" }], ["domain-fremd", tok, IDP.jwk, { domain: "andere.example" }],
      ["domain-unbestaetigt", IDP.sign(claims(nonce, { email_verified: false })), IDP.jwk, { domain: "firma.example" }],
      ["entra-upn", IDP.sign(claims(nonce, { email: undefined, preferred_username: "anna@firma.example" })), IDP.jwk, { domain: "firma.example" }],
      ["google-hd", IDP.sign(claims(nonce, { iss: "https://accounts.google.com", hd: "firma.example" })), IDP.jwk, { domain: "firma.example", aussteller: "https://accounts.google.com" }],
      ["google-ohne-hd", IDP.sign(claims(nonce, { iss: "https://accounts.google.com" })), IDP.jwk, { domain: "firma.example", aussteller: "https://accounts.google.com" }]];
    const res = await p.run(async a => { const out = {}; for (const [name, token, jwk, extra] of a.cases) { const r = await ssoCheck(token, jwk, Object.assign({ aussteller: a.iss, clientId: "rosetta-client", domain: "", nonce: a.nonce, at: Date.now() }, extra)); out[name] = r.ok; } return out; }, { cases, iss: ISS, nonce });
    const good = ["gültig", "domain-passt", "entra-upn", "google-hd"];
    eq(Object.keys(res).filter(k => res[k]).sort(), good.sort());
    eq(Object.keys(res).length, cases.length);
    /* end to end: a confirmation for another key leaves no entry and says why */
    const s = await start(p);
    await answer(p, { status: "ok", token: IDP.sign(claims("rosetta-sso-1." + "f".repeat(64))), jwk: IDP.jwk });
    ok((await text(p, "#toast")).includes("gehört nicht zu diesem persönlichen Schlüssel"), "Meldung: " + await text(p, "#toast"));
    ok(!(await entries(p)).some(e => e.art === "identitaet-sso"), "Eintrag trotz Ablehnung");
    ok(!!s.post, "Anmeldung wurde nicht gestartet");
    eq(p.errors, []);
  });

  await test("Abbruch und Fehler der App: kein Eintrag, Knopf wieder da", async () => {
    const p = await open({ features: FEAT, sso: POL });
    await start(p);
    await p.click("[data-sso=cancel]");
    eq((await p.posts("ssoCancel")).length, 1);
    ok(await shown(p, "[data-sso=start]"), "Knopf fehlt nach Abbruch");
    await answer(p, { status: "ok", token: "x.y.z", jwk: IDP.jwk });
    await start(p);
    await answer(p, { status: "fehler", fehler: "Keine Verbindung zum Anmeldedienst (login.firma.example)" });
    ok((await text(p, "#toast")).includes("Keine Verbindung zum Anmeldedienst"), "Meldung: " + await text(p, "#toast"));
    ok(!(await entries(p)).some(e => e.art === "identitaet-sso"), "Eintrag trotz Fehler");
    ok(await shown(p, "[data-sso=start]"), "Knopf fehlt nach Fehler");
    eq(p.errors, []);
  });

  await test("Richtlinie der IT: festgelegt gilt vor eigener Angabe und sperrt die Felder; abgeschaltet heißt kein Knopf", async () => {
    const own = [{ path: "einstellungen/cockpit.json", content: JSON.stringify({ sprache: "de", eingespielt: [], firmenkonto: { aussteller: "https://login.eigene.example", client_id: "eigene" } }) }, { path: "einstellungen/start.json", content: JSON.stringify({ fertig: true }) }, { path: "einstellungen/meine-angaben.json", content: JSON.stringify([{ key: "Mein Name", value: "Anna Test" }]) }];
    const p = await open({ features: FEAT, sso: POL, files: own });
    await p.click("#syncPill");
    ok((await text(p, "#ssoState")).includes("Von der Verwaltung festgelegt"), "Zustand: " + await text(p, "#ssoState"));
    eq(await p.evaluate(() => [document.querySelector("#ssoIssuer").disabled, document.querySelector("#ssoIssuer").value, document.querySelector("#ssoSave").hidden]), [true, ISS, true]);
    await p.keyboard.press("Escape");
    eq((await start(p)).post.einstellung.aussteller, ISS);
    const q = await open({ features: FEAT, sso: { gesperrt: "verwaltung", richtlinie: POL.richtlinie }, files: own });
    await q.click("#syncPill");
    ok((await text(q, "#ssoState")).includes("Von der Verwaltung abgeschaltet"), "Zustand: " + await text(q, "#ssoState"));
    await q.keyboard.press("Escape");
    await openLog(q);
    ok(!(await shown(q, "[data-sso]")), "Knopf trotz Sperre");
    eq(await q.run(() => ssoConfig()), null);
    eq(p.errors.concat(q.errors), []);
  });

  /* ---------- team ---------- */
  async function teamSetup() {
    const lead = await open({ name: "Lea Leitung", konto: "lea@pc", features: FEAT, sso: { gesperrt: "", richtlinie: null } });
    const pub = await lead.run(async cfg => { state.prefs.sso = normSso(cfg); const t = team(); t.role = "gestalten"; t.name = "Vertrieb"; const jwk = await teamKeys(); t.fp = await fingerprint(jwk); state.prefs.teamCollect = true; const b = await teamBuild(); return [{ path: "rosetta-team.json", content: b.manifest }].concat(b.files); }, CFG);
    const anna = await open({ name: "Anna Test", konto: "anna@pc", features: FEAT, sso: { gesperrt: "", richtlinie: null }, team: { dir: "/team", files: pub, protokolle: [] } });
    await anna.run(async () => { await new Promise(r => setTimeout(r, 300)); await teamTrust(); await auditFlush(); });
    return { lead, anna, pub };
  }
  const teamCopy = page => page.run(async () => { await auditFlush(); const f = {}; window.__posts.filter(p => p.type === "audit" && p.teamDatei).forEach(p => { f[p.teamDatei] = (f[p.teamDatei] || "") + p.zeile + "\n"; }); return Object.keys(f).map(k => ({ datei: k, inhalt: f[k] })); });
  const receive = (page, pub, protokolle) => page.run(async a => { await teamReceive({ dir: "/team", files: a.pub, protokolle: a.protokolle }); await new Promise(r => setTimeout(r, 200)); await auditFlush(); }, { pub, protokolle });
  const teamView = page => page.run(async () => (await auditTeamDeep()).map(c => ({ person: c.person, id: c.id.state, ueber: c.id.ueber || "", sso: c.sso ? c.sso.state : "", why: c.sso && c.sso.why || "" })));
  /* the designing person clicks "check with the sign-in service"; the test plays the app's answer */
  async function leadConfirm(lead, keys) {
    await lead.run(async () => { auditView.src = "team"; openAudit(); await auditDeepRefresh(); document.querySelector("#auditHead").innerHTML = auditHeadHtml(); });
    await lead.click("[data-sso-confirm]");
    await wait(150);
    const dialog = await text(lead, "#confirmDlg");
    await lead.click("#confirmYes");
    await wait(150);
    const post = (await lead.posts("ssoKeys")).pop();
    await lead.evaluate(k => window.__appSso({ art: "schluessel", status: "ok", aussteller: "", schluessel: k }), keys);
    await wait(400);
    await lead.run(() => auditFlush());
    return { dialog, post };
  }

  await test("Team: Anmeldedienst kommt aus dem Team-Standard; Leitung prüft beim Anmeldedienst und bestätigt ohne Code-Vergleich", async () => {
    const { lead, anna, pub } = await teamSetup();
    eq(JSON.parse(pub.find(f => f.path.endsWith("team-vorgaben.json")).content).firmenkonto, { aussteller: ISS, client_id: "rosetta-client" });
    eq(await anna.run(() => { const c = ssoConfig(); return c && [c.aussteller, c.quelle]; }), [ISS, "team"]);
    await signIn(anna);
    await receive(lead, pub, await teamCopy(anna));
    eq(await teamView(lead), [{ person: "anna@pc", id: "offen", ueber: "", sso: "vorgelegt", why: "" }]);
    eq((await lead.posts()).filter(x => /^sso/.test(x.type)), [], "fragt den Anmeldedienst ohne Klick");
    const c = await leadConfirm(lead, [idp("alt").jwk, IDP.jwk]);
    ok(c.dialog.includes("Anna Konto (anna@firma.example)") && c.dialog.includes("login.firma.example") && c.dialog.includes("keine Angaben über die Person"), "Dialog: " + c.dialog);
    eq(c.post.einstellung.aussteller, ISS);
    eq((await teamView(lead)).map(x => [x.person, x.id, x.ueber]), [["anna@pc", "bestaetigt", "firmenkonto"]]);
    const code = await anna.run(() => auditKey.code);
    const r = await lead.run(async () => { const b = await teamBuild(); const f = b.files.find(x => x.path.endsWith("team-vorgaben.json")); return { m: JSON.parse(f.content).mitglieder, log: auditVerify(auditFiles, false).entries.filter(e => e.art === "mitglied-bestaetigt").map(e => [e.objekt, e.daten.ueber, e.daten.adresse, e.daten.code]), head: document.querySelector("#auditHead").textContent }; });
    eq(r.m.map(m => [m.person, m.name, m.code, m.ueber, m.adresse]), [["anna@pc", "Anna Konto", code, "firmenkonto", "anna@firma.example"]]);
    eq(r.log, [["Anna Konto", "firmenkonto", "anna@firma.example", code]]);
    ok(r.head.includes("Identität über das Firmenkonto bestätigt: Anna Konto (anna@firma.example)"), "Anzeige: " + r.head);
    eq(lead.errors.concat(anna.errors), []);
  });

  await test("Team-Angriff: selbst gebastelte Bestätigung besteht nicht vor dem Anmeldedienst; fremde Bestätigung gilt nicht für den eigenen Schlüssel", async () => {
    const { lead, anna, pub } = await teamSetup();
    const fake = idp("k1");
    await signIn(anna, { name: "Lea Leitung", email: "lea@firma.example", sub: "u-lea" }, fake);
    await receive(lead, pub, await teamCopy(anna));
    eq((await teamView(lead)).map(x => x.sso), ["vorgelegt"]);
    await leadConfirm(lead, [IDP.jwk]);
    ok((await text(lead, "#toast")).includes("kennt den Schlüssel dieser Bestätigung nicht"), "Meldung: " + await text(lead, "#toast"));
    eq((await teamView(lead)).map(x => [x.id, x.ueber]), [["offen", ""]]);
    eq(await lead.run(() => (state.prefs.teamMembers || []).length), 0);
    /* Mallory copies Anna's real confirmation into the own log: it is bound to Anna's key, not Mallory's */
    const t2 = await teamSetup();
    await signIn(t2.anna);
    const real = (await entries(t2.anna)).find(e => e.art === "identitaet-sso").daten;
    const mallory = await open({ name: "Anna Konto", konto: "mallory@pc", features: FEAT, sso: { gesperrt: "", richtlinie: null }, team: { dir: "/team", files: t2.pub, protokolle: [] } });
    await mallory.run(async d => { await new Promise(r => setTimeout(r, 300)); await teamTrust(); await auditKeyReady; audit("identitaet-sso", d.name, "kopiert", Object.assign({}, d, { code: auditKey.code })); await auditFlush(); }, real);
    await receive(t2.lead, t2.pub, await teamCopy(mallory));
    const v = (await teamView(t2.lead)).find(x => x.person === "mallory@pc");
    eq([v.id, v.sso], ["offen", "ungueltig"]);
    ok(v.why.includes("gehört nicht zu diesem persönlichen Schlüssel"), "Grund: " + v.why);
    ok(!(await shown(t2.lead, "[data-sso-confirm]")), "Knopf für ungültige Bestätigung");
    eq(lead.errors.concat(anna.errors, mallory.errors, t2.lead.errors), []);
  });

  await test("Englisch: Einstellung, Dialog, Anzeige und Protokoll-Eintrag ohne deutsche Texte", async () => {
    const p = await open({ lang: "en", features: FEAT, sso: POL });
    await p.click("#syncPill");
    const box = await text(p, "#ssoBox");
    ok(box.includes("Company account (SSO)") && box.includes("Set by your IT") && box.includes("Address of the sign-in service") && !/Anmeldedienst|Firmenkonto|Verwaltung|Rückgabe/.test(box), "Einstellung: " + box);
    await p.keyboard.press("Escape");
    const s = await signIn(p);
    ok(s.dialog.includes("Confirm with the company account?") && s.dialog.includes("Open browser") && !/Anmeldedienst|Firmenkonto|Schlüssel/.test(s.dialog), "Dialog: " + s.dialog);
    eq(s.post.sprache, "en");
    const head = await text(p, "#auditHead");
    ok(head.includes("Confirmed through your company account: Anna Konto (anna@firma.example)") && !/Firmenkonto|bestätigt|Anmeldedienst/.test(head), "Anzeige: " + head);
    const e = (await entries(p)).find(x => x.art === "identitaet-sso");
    ok(e.text.startsWith("Company account anna@firma.example confirmed by the sign-in service"), "Eintrag: " + e.text);
    ok((await text(p, "#auditBody")).includes("Identity confirmed through company account"), "Art nicht übersetzt");
    eq(p.errors, []);
  });

  await test("Englisch: Meldungen der App (keine Verbindung, Fehler des Anmeldedienstes, Abbruch) erscheinen auf Englisch", async () => {
    const p = await open({ lang: "en", features: FEAT, sso: POL });
    for (const [de, en] of [
      ["Keine Verbindung zum Anmeldedienst (login.firma.example): timed out", "No connection to the sign-in service (login.firma.example): timed out"],
      ["Keine Verbindung zum Anmeldedienst (login.firma.example).", "No connection to the sign-in service (login.firma.example)."],
      ["Der Anmeldedienst (login.firma.example) antwortet mit Fehler 400. invalid_client", "The sign-in service (login.firma.example) answers with error 400. invalid_client"],
      ["Der Anmeldedienst hat die Anmeldung nicht abgeschlossen (access_denied).", "The sign-in service did not complete the sign-in (access_denied)."],
      ["Die Anmeldung wurde nicht innerhalb von fünf Minuten abgeschlossen.", "The sign-in was not completed within five minutes."]]) {
      await start(p);
      await answer(p, { status: "fehler", fehler: de });
      const t = await text(p, "#toast");
      ok(t.includes("Not confirmed: " + en), "Meldung: " + t);
    }
    eq(p.errors, []);
  });
};
