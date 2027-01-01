#!/usr/bin/env node
/* Alle automatischen Prüfungen: node tests/alle.js (vorher python3 web/quellen/build.py und nach web/rosetta.html kopieren).
   Braucht Node.js und Playwright mit Chromium. Nichts wird gesendet, es werden keine echten Dateien angefasst. */
const { close, summary } = require("./harness");
(async () => {
  const only = process.argv[2];
  for (const name of ["protokoll", "regeln", "datenhoheit", "verweise-aufgaben", "dsgvo", "aiact", "inventar", "tabschutz", "angriffe", "plan", "plan-angriffe", "laufspur", "wege", "seitenschutz", "probelauf", "englisch", "update", "sso", "claude", "lebende-regeln", "textfeld", "wissen"]) {
    if (only && only !== name) continue;
    let suite; try { suite = require("./" + name + ".test.js"); } catch (e) { if (e.code === "MODULE_NOT_FOUND" && String(e.message).includes(name + ".test")) continue; throw e; }
    await suite();
  }
  await close();
  process.exit(summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
