#!/usr/bin/env node
/* Der eingebaute Leser (web/quellen/lesen.js): liest dieselben Dateien auf Mac, Windows und Linux, weil er in der Seite läuft.
   Geprüft wird an selbst erzeugten Dateien in tests/lesen/ (reportlab, LibreOffice, pikepdf; keine fremden Inhalte) und an
   einer PDF, die dieser Test von Hand baut (LZW, ASCIIHex, RunLength, Differences, Formular-Objekt, eingebettetes Bild).
   Aufruf: node tests/lesen_test.js. Braucht kein Netz und keinen Browser. */
const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");
const Lesen = require("../web/quellen/lesen.js");
const DIR = path.join(__dirname, "lesen");
let n = 0, bad = 0;
function check(name, cond, info) { n++; if (!cond) { bad++; console.log("  FEHLER " + name + (info ? "\n         " + info : "")); } else console.log("  ok    " + name); }
const read = (f, wort) => Lesen.dateiText(f, new Uint8Array(fs.readFileSync(path.join(DIR, f))), wort);
const bytes = s => Uint8Array.from(Buffer.from(s, "latin1"));

console.log("\nEingebauter Leser");
const REISE = ["## Seite 1", "Reisekostenrichtlinie", "Fahrten mit dem eigenen Pkw werden mit 0,30 € je Kilometer erstattet.", "Übernachtungen bis 120 € pro Nacht; Belege sind einzureichen.", "Größere Ausgaben genehmigt die Geschäftsführung.", "## Seite 2", "Zweite Seite: Verpflegungsmehrau"];
for (const f of ["rl.pdf", "rl-objstm.pdf", "rl-rc4-40.pdf", "rl-rc4-128.pdf", "rl-aes-128.pdf", "rl-aes-256.pdf"]) {
  const r = read(f);
  check("PDF " + f + ": beide Seiten, Umlaute und Eurozeichen, kein Hinweis", r.art === "pdf" && r.seiten === 2 && r.hinweis === "" && REISE.every(t => r.text.includes(t)), JSON.stringify(r).slice(0, 300));
}
{ const a = read("rl.pdf").text; check("Geschützte PDF (RC4 40 und 128, AES 128 und 256, Objektströme) ergeben wortgleich denselben Text wie die offene", ["rl-objstm.pdf", "rl-rc4-40.pdf", "rl-rc4-128.pdf", "rl-aes-128.pdf", "rl-aes-256.pdf"].every(f => read(f).text === a)); }
{ const r = read("rl.pdf", { seite: "Page" }); check("Seitenüberschrift in der Sprache der Oberfläche", r.text.startsWith("## Page 1") && r.text.includes("## Page 2")); }
{ const r = read("rl-passwort.pdf"); check("PDF mit Kennwort zum Öffnen: kein Text, Hinweis passwort", r.text === "" && r.hinweis === "passwort", JSON.stringify(r)); }
{ const r = read("scan.pdf"); check("PDF nur aus Bild: kein Text, Hinweis kein-text", r.text === "" && r.hinweis === "kein-text" && r.seiten === 1, JSON.stringify(r)); }
const URLAUB = "Jede Mitarbeiterin und jeder Mitarbeiter hat Anspruch auf 30 Tage Erholungsurlaub im Kalenderjahr.";
for (const f of ["a.docx", "a.odt", "a.html"]) { const r = read(f); check("Text aus " + f, r.hinweis === "" && r.text.includes("Urlaubsregelung der Muster GmbH") && r.text.includes(URLAUB) && !/<[a-z]/i.test(r.text), JSON.stringify(r).slice(0, 300)); }
for (const f of ["t.xlsx", "t.ods"]) { const r = read(f); check("Tabelle aus " + f + ": Zeilen und Spalten bleiben", r.text === "Name\tBetrag\tOrt\nMüller\t12,50\tKöln\nSchmidt\t7\tBerlin", JSON.stringify(r.text)); }
{ const r = read("t.csv"); check("Textdatei t.csv unverändert", r.art === "text" && r.text.includes("Müller;12,50;Köln")); }
{ const r = read("p.pptx", { folie: "Slide" }); check("Präsentation: Folien in Reihenfolge, Überschrift je Folie", r.text.indexOf("## Slide 1") === 0 && r.text.indexOf("Quartalsziele") < r.text.indexOf("## Slide 2") && r.text.includes("Pilot starten"), JSON.stringify(r.text)); }

/* --- a PDF built by hand: every filter and the cases the generated files do not have --- */
function lzw(data) {
  const out = []; let buf = 0, nb = 0, bits = 9, next = 258; let dict = new Map();
  const put = c => { buf = (buf << bits) | c; nb += bits; while (nb >= 8) { out.push((buf >> (nb - 8)) & 255); nb -= 8; } buf &= (1 << nb) - 1; };
  put(256); let w = "";
  for (const b of data) {
    const c = String.fromCharCode(b), wc = w + c;
    if (wc.length === 1 || dict.has(wc)) { w = wc; continue; }
    put(w.length === 1 ? w.charCodeAt(0) : dict.get(w)); dict.set(wc, next++);
    if (next + 1 > (1 << bits) - 1 && bits < 12) bits++;
    if (next >= 4094) { put(256); dict = new Map(); next = 258; bits = 9; }
    w = c;
  }
  if (w) put(w.length === 1 ? w.charCodeAt(0) : dict.get(w));
  put(257); if (nb) out.push((buf << (8 - nb)) & 255);
  return Buffer.from(out);
}
const hex = b => Buffer.from(b.toString("hex").replace(/(.{40})/g, "$1\n") + ">", "latin1");
function runLength(b) { const out = []; for (let i = 0; i < b.length;) { let j = i; while (j < b.length && j - i < 127 && b[j] === b[i]) j++; if (j - i > 1) { out.push(257 - (j - i), b[i]); i = j; } else { let k = i; while (k < b.length && k - i < 127 && !(k + 1 < b.length && b[k] === b[k + 1])) k++; if (k === i) k++; out.push(k - i - 1, ...b.slice(i, k)); i = k; } } out.push(128); return Buffer.from(out); }
function pdf(objs) {
  let out = Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1"); const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); const head = Buffer.from((i + 1) + " 0 obj\n", "latin1"); const body = Buffer.isBuffer(o) ? o : Buffer.from(o, "latin1"); out = Buffer.concat([out, head, body, Buffer.from("\nendobj\n", "latin1")]); });
  const x = out.length; let t = "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n"; offs.forEach(o => { t += String(o).padStart(10, "0") + " 00000 n \n"; });
  return new Uint8Array(Buffer.concat([out, Buffer.from(t + "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF\n", "latin1")]));
}
const stream = (dict, data) => Buffer.concat([Buffer.from("<< " + dict + " /Length " + data.length + " >>\nstream\n", "latin1"), data, Buffer.from("\nendstream", "latin1")]);
const FONT = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [ 1 /Adieresis /germandbls /Euro ] >> >>";
const page = (nr, content) => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> /XObject << /Fm1 9 0 R >> >> /Contents " + content + " 0 R >>";
const c1 = Buffer.from("BT /F1 12 Tf 72 760 Td (Erste Seite mit LZW: \\001rger, Stra\\002e, 5 \\003) Tj 0 -16 Td (Zeile zwei mit LZW LZW LZW LZW LZW LZW LZW LZW) Tj ET", "latin1");
const c2 = Buffer.from("BT /F1 12 Tf 72 760 Td (Zweite Seite in Hex) Tj ET\nq 10 0 0 10 0 0 cm BI /W 2 /H 2 /BPC 8 /CS /G ID (Falsch) Tj EI Q\n/Fm1 Do", "latin1");
const c3 = Buffer.from("BT /F1 12 Tf 72 760 Td [(Dritte) -300 (Seite) -300 (mit) -300 (Laufl\\344nge)] TJ ET" + " ".repeat(60), "latin1");
const form = Buffer.from("BT /F1 12 Tf 72 700 Td (Text aus dem Formular-Objekt) Tj ET", "latin1");
const hand = pdf([
  "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [4 0 R 5 0 R 6 0 R] /Count 3 >>", FONT,
  page(1, 7), page(2, 8), page(3, 10),
  stream("/Filter /LZWDecode", lzw(c1)), stream("/Filter /ASCIIHexDecode", hex(c2)),
  stream("/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Filter [/ASCIIHexDecode /FlateDecode]", hex(zlib.deflateSync(form))),
  stream("/Filter /RunLengthDecode", runLength(c3))]);
{ const r = Lesen.dateiText("hand.pdf", hand);
  check("Von Hand gebaute PDF: drei Seiten ohne Hinweis", r.seiten === 3 && r.hinweis === "", JSON.stringify(r));
  check("LZW und Differences: Ärger, Straße, Eurozeichen", r.text.includes("Erste Seite mit LZW: Ärger, Straße, 5 €") && r.text.includes("Zeile zwei mit LZW LZW LZW LZW LZW LZW LZW LZW"), JSON.stringify(r.text));
  check("ASCIIHex, eingebettetes Bild wird übersprungen, Formular-Objekt wird gelesen", r.text.includes("Zweite Seite in Hex") && !r.text.includes("Falsch") && r.text.includes("Text aus dem Formular-Objekt"), JSON.stringify(r.text));
  check("Lauflänge und Wortabstände aus TJ", r.text.includes("Dritte Seite mit Lauflänge"), JSON.stringify(r.text)); }
{ const cut = hand.slice(0, 60); const r = Lesen.dateiText("kaputt.pdf", cut); check("Abgeschnittene PDF: Hinweis statt Absturz", r.text === "" && r.hinweis === "beschaedigt", JSON.stringify(r)); }
{ const r = Lesen.dateiText("bild.png", bytes("\x89PNG\r\n\x1a\n" + "\0".repeat(40))); check("Unbekannte Dateiart: Hinweis unbekannt, kein Text", r.text === "" && r.hinweis === "unbekannt", JSON.stringify(r)); }
{ const r = Lesen.dateiText("leer.txt", new Uint8Array(0)); check("Leere Datei: Hinweis leer", r.text === "" && r.hinweis === "leer", JSON.stringify(r)); }
{ const r = Lesen.dateiText("kaputt.docx", bytes("PK\x03\x04kaputt")); check("Kaputte Office-Datei: Hinweis statt Absturz", r.text === "" && r.hinweis !== "", JSON.stringify(r)); }
{ let ok = true; for (let i = 0; i < 300; i++) { const b = new Uint8Array(hand); for (let k = 0; k < 12; k++) b[(i * 7919 + k * 104729) % b.length] = (i * 31 + k * 17) & 255; try { const r = Lesen.dateiText("x.pdf", b); if (typeof r.text !== "string") ok = false; } catch (e) { ok = false; console.log(String(e)); break; } } check("300 beschädigte Fassungen der PDF: immer eine Antwort, nie ein Absturz", ok); }
/* the helpers the reader brings along, against Node's own */
{ let ok = true; for (let i = 0; i < 40; i++) { const m = crypto.randomBytes(i * 7); if (Buffer.from(Lesen.md5(new Uint8Array(m))).toString("hex") !== crypto.createHash("md5").update(m).digest("hex")) ok = false; if (Buffer.from(Lesen.sha256(new Uint8Array(m))).toString("hex") !== crypto.createHash("sha256").update(m).digest("hex")) ok = false; const d = crypto.randomBytes(i * 211); if (Buffer.compare(Buffer.from(Lesen.inflateZlib(new Uint8Array(zlib.deflateSync(d)))), d) !== 0) ok = false; } check("MD5, SHA-256 und Entpacken wie Node", ok); }
console.log(`\n${n - bad} von ${n} Prüfungen bestanden.`);
process.exit(bad ? 1 : 0);
