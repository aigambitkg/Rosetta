/* Mehrzeilige Textfelder wachsen mit dem Inhalt (web/quellen/textfeld.js): klein beim Öffnen, beim Hineinklicken
   so hoch wie der Text, beim Schreiben weiter, höchstens 60 % der Fensterhöhe; geleert wieder Starthöhe. */
const { open, test, eq, ok } = require("./harness");
const LINES = n => Array.from({ length: n }, (_, i) => "Punkt " + (i + 1) + " ist geprüft und für alle Beteiligten sichtbar").join("\n");
const m = (p, sel) => p.evaluate(s => { const t = document.querySelector(s); return { h: t.offsetHeight, inner: t.clientHeight, need: t.scrollHeight, oy: getComputedStyle(t).overflowY, vh: window.innerHeight }; }, sel);
const ITEMS = '#flowDlg textarea[data-sp="items"]';
async function editor(lang, n) {
  const p = await open({ lang });
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.run(n => { openFlowDlg(); edFlow.steps = [normStep({ kind: "pruefen", title: "Vor dem Start", items: n.split("\n") })]; renderFlowEditor(); }, LINES(n));
  return p;
}
module.exports = async () => {
  console.log("\nTextfelder wachsen mit dem Inhalt");
  for (const lang of ["de", "en"]) {
    await test(`Ablauf-Editor (${lang}): Feld startet klein und zeigt beim Hineinklicken den ganzen Text`, async () => {
      const p = await editor(lang, 12);
      const a = await m(p, ITEMS);
      ok(a.h < 120 && a.need > a.inner, "Feld sollte klein starten: " + JSON.stringify(a));
      await p.focus(ITEMS);
      const b = await m(p, ITEMS);
      ok(b.need <= b.inner + 1, "ganzer Text sichtbar: " + JSON.stringify(b));
      ok(b.h > a.h + 150 && b.oy === "hidden", "gewachsen, ohne Rollbalken: " + JSON.stringify(b));
      await p.keyboard.press("Control+End"); await p.keyboard.type("\nNeu A\nNeu B\nNeu C");
      const c = await m(p, ITEMS);
      ok(c.h > b.h + 40 && c.need <= c.inner + 1, "wächst beim Schreiben mit: " + JSON.stringify(c));
      const kept = await p.run(() => edFlow.steps[0].items.length);
      eq(kept, 15, "Eingabe kommt weiter im Ablauf an");
      await p.keyboard.press("Control+A"); await p.keyboard.press("Backspace");
      const d = await m(p, ITEMS);
      eq(d.h, a.h, "geleert: wieder Starthöhe");
      eq(p.errors, []);
    });
  }
  await test("Sehr langer Text: Feld hört bei 60 % der Fensterhöhe auf und rollt dann im Feld", async () => {
    const p = await editor("de", 80);
    await p.focus(ITEMS);
    const b = await m(p, ITEMS);
    eq(b.h, Math.round(b.vh * 0.6), "Höchstgrenze");
    ok(b.oy === "auto" && b.need > b.inner, "rollt im Feld: " + JSON.stringify(b));
    eq(p.errors, []);
  });
  await test("Die Seite springt beim Schreiben nicht", async () => {
    const p = await editor("de", 12);
    await p.focus(ITEMS);
    await p.keyboard.press("Control+End");
    await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: "center" }), ITEMS);
    const y0 = await p.evaluate(() => window.scrollY);
    ok(y0 > 0, "Seite ist gerollt");
    await p.keyboard.type(" und mehr");
    eq(await p.evaluate(() => window.scrollY), y0, "Rollposition bleibt");
  });
  await test("Selbst am Griff gezogene Höhe bleibt beim Weiterschreiben", async () => {
    const p = await editor("de", 12);
    await p.focus(ITEMS);
    await p.evaluate(s => { const t = document.querySelector(s); t.style.height = "150px"; t.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); }, ITEMS);
    await p.keyboard.type("\nnoch eine Zeile\nund noch eine");
    eq((await m(p, ITEMS)).h, 150);
  });
  await test("Gilt auch für andere mehrzeilige Felder (Vorlagentext, Notiz zum Tool, Assistent)", async () => {
    const p = await editor("de", 2);
    const got = await p.run(long => ["#pText", "#oNote", "#chatInput", "#sWhen"].map(id => {
      const t = document.querySelector(id), d = t.closest("dialog"), was = d && !d.open; if (was) d.show();
      const panel = t.closest("[hidden]"); if (panel) panel.hidden = false;
      t.value = long; const before = t.offsetHeight; RosettaTextfeld.fit(t); const r = [id, before > 0, t.scrollHeight <= t.clientHeight + 1 || t.offsetHeight >= parseFloat(getComputedStyle(t).maxHeight) - 1, t.offsetHeight > before];
      t.value = ""; RosettaTextfeld.fit(t); if (was) d.close(); return r; }), LINES(18));
    eq(got, ["#pText", "#oNote", "#chatInput", "#sWhen"].map(id => [id, true, true, true]));
    eq(p.errors, []);
  });
};
