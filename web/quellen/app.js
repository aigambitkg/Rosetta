(function(){
"use strict";
/* Capture the untouched page first: it is the template for saving the state back into an HTML file. */
const PRISTINE="<!doctype html>\n"+document.documentElement.outerHTML;
const OFFLINE_CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
/* ===== Shared core for cockpit and HUD: data model and template engine (no AI) ===== */
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normKey=s=>String(s||"").toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[^a-z0-9]/g,"");
/* Security: address types that can run code or open local files are never allowed (also in imported packages) */
const BLOCKED_SCHEMES=/^\s*(javascript|data|vbscript|file|blob|about|view-source|filesystem|jar|res|shell|chrome|edge|ms-msdt|search-ms|search|ms-officecmd|ms-cxh|ms-cxh-full|ms-appinstaller|ms-installer):/i;
const isBlockedUrl=u=>BLOCKED_SCHEMES.test(String(u||""));
const safeColor=c=>/^#[0-9a-f]{6}$/i.test(String(c||""))?String(c):"#888888";
function safeUrl(u){
  u=String(u||"").trim(); if(!u) return "";
  if(isBlockedUrl(u)) return "";
  if(/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  if(/^[\w-]+(\.[\w-]+)+/.test(u)) return "https://"+u;
  return "";
}
function monoText(name){
  const w=String(name||"?").trim().split(/\s+/).filter(Boolean);
  if(w.length>1) return (w[0][0]+w[1][0]).toUpperCase();
  const s=w[0]||"?"; return s.charAt(0).toUpperCase()+(s.charAt(1)||"").toLowerCase();
}
function inkFor(hex){
  const m=/^#?([0-9a-f]{6})$/i.exec(hex||""); if(!m) return "#fff";
  const n=parseInt(m[1],16),L=x=>x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4);
  return (0.2126*L((n>>16&255)/255)+0.7152*L((n>>8&255)/255)+0.0722*L((n&255)/255))>0.42?"#1A1A1A":"#FFFFFF";
}
const fmtDate=new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"});
const fmtTime=new Intl.DateTimeFormat("de-DE",{hour:"2-digit",minute:"2-digit"});
function iso(d){const z=new Date(d.getTime()-d.getTimezoneOffset()*60000);return z.toISOString().slice(0,10);}
function isoToDe(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||""));return m?`${m[3]}.${m[2]}.${m[1]}`:String(v||"");}
function deToIso(v){
  v=String(v||"").trim();let m=/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(v);
  if(m){let y=Number(m[3]);if(y<100)y+=2000;return `${y}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;}
  m=/^(\d{4})-(\d{2})-(\d{2})/.exec(v);return m?`${m[1]}-${m[2]}-${m[3]}`:"";
}
/* Dates from tables: 2026-10-20, 20.10.26 or an Excel serial number all become 20.10.2026 */
function normalizeDate(v){
  v=String(v||"").trim();if(!v)return "";
  if(/^\d{5}(\.\d+)?$/.test(v)){const n=Math.floor(Number(v));if(n>20000&&n<80000){const d=new Date(Date.UTC(1899,11,30)+n*86400000);return `${String(d.getUTCDate()).padStart(2,"0")}.${String(d.getUTCMonth()+1).padStart(2,"0")}.${d.getUTCFullYear()}`;}}
  const i=deToIso(v);return i?isoToDe(i):v;
}
const PALETTE=["#F06A6A","#F5C518","#FF7A59","#C96B4B","#7C3A8C","#8A8780","#4285F4","#2E8B57","#3B6EA8","#14A3A3","#E0457B","#6B7F2A"];
/* standard protocols: fillable like templates; a field alone on its line becomes a large text box */
const PROTOCOL_SEED="protokolle-1";
function defaultProtocols(){
  const p=(id,title,text)=>({id,toolId:"",title,text,subject:"",fav:false,usedAt:0,kind:"protokoll"});
  return [
    p("prt-team","Teammeeting","Teammeeting am {{Datum}}\nModeration: {{Mein Name}}\nTeilnehmende: {{Teilnehmende}}\nNicht dabei: {{Nicht dabei}}\n\nThemen\n{{Themen}}\n\nErgebnisse und Entscheidungen\n{{Ergebnisse und Entscheidungen}}\n\nAufgaben (wer, was, bis wann)\n{{Aufgaben}}\n\nNächstes Treffen: {{Nächstes Treffen}}"),
    p("prt-1zu1","1:1-Gespräch","1:1-Gespräch am {{Datum}}\nMit: {{Gesprächspartner}}\nAnlass: {{Anlass|Regeltermin,Feedback,Zielvereinbarung,Einarbeitung,Sonstiges}}\n\nWas gut läuft\n{{Was gut läuft}}\n\nHerausforderungen und Unterstützungsbedarf\n{{Herausforderungen}}\n\nVereinbarungen\n{{Vereinbarungen}}\n\nNächster Termin: {{Nächster Termin}}"),
    p("prt-kickoff","Kick-off","Kick-off: {{Projekt}}\nDatum: {{Datum}}\nTeilnehmende: {{Teilnehmende}}\n\nZiel\n{{Ziel}}\n\nUmfang und Abgrenzung\n{{Umfang und Abgrenzung}}\n\nRollen und Zuständigkeiten\n{{Rollen und Zuständigkeiten}}\n\nMeilensteine und Termine\n{{Meilensteine}}\n\nRisiken und offene Fragen\n{{Risiken und offene Fragen}}\n\nNächste Schritte\n{{Nächste Schritte}}"),
    p("prt-workshop","Workshop","Workshop: {{Thema}}\nDatum: {{Datum}} · Format: {{Format|Vor Ort,Online,Hybrid}}\nLeitung: {{Mein Name}}\nTeilnehmende: {{Teilnehmende}}\n\nZiele\n{{Ziele}}\n\nAblauf und Ergebnisse\n{{Ablauf und Ergebnisse}}\n\nFeedback der Teilnehmenden\n{{Feedback}}\n\nNächste Schritte\n{{Nächste Schritte}}"),
    p("prt-telefon","Telefonnotiz","Telefonnotiz vom {{Datum}}, {{Uhrzeit}} Uhr\nGesprächspartner: {{Gesprächspartner}}\nOrganisation: {{Organisation}}\nRückruf unter: {{Rückrufnummer}}\n\nAnliegen\n{{Anliegen}}\n\nVereinbart\n{{Vereinbart}}\n\nErledigen bis: {{Erledigen bis}}"),
    p("prt-kurs","Kursdurchführung","Kursdurchführung: {{Kurs}}\nDatum: {{Datum}} · Format: {{Format|Vor Ort,Online,Hybrid}}\nTrainer/in: {{Mein Name}}\nTeilnehmende: {{Anzahl Teilnehmende}}\n\nBehandelte Inhalte\n{{Behandelte Inhalte}}\n\nBesonderheiten\n{{Besonderheiten}}\n\nFeedback\n{{Feedback}}\n\nNachbereitung (Material, Zertifikate, Lernplattform)\n{{Nachbereitung}}"),
    p("prt-entscheidung","Entscheidung","Entscheidung: {{Thema}}\nDatum: {{Datum}}\nEntschieden von: {{Entschieden von}}\n\nAusgangslage\n{{Ausgangslage}}\n\nBetrachtete Optionen\n{{Optionen}}\n\nEntscheidung und Begründung\n{{Entscheidung und Begründung}}\n\nUmsetzung und Folgen\n{{Umsetzung}}")
  ];
}
function defaultTemplates(){
  const p=(id,toolId,title,text,subject)=>({id,toolId,title,text,subject:subject||"",fav:false,usedAt:0});
  return [
    p("tpl-status","slack","Status-Update","Kurzes Update zu {{Projekt}}:\n• Stand: {{Stand}}\n• Nächster Schritt: {{Nächster Schritt}}\n• Brauche von euch: {{Bedarf}}\nZiel bis {{Termin}}."),
    p("tpl-followup","google","Follow-up nach Termin","{{Anrede|Hallo,Liebe,Lieber,Guten Tag}} {{Name}},\n\nvielen Dank für das Gespräch am {{Datum}}. Wie besprochen fasse ich die nächsten Schritte kurz zusammen:\n\n{{Nächste Schritte}}\n\nMeld dich gern, wenn etwas fehlt oder sich etwas ändert.\n\nViele Grüße\n{{Mein Name}}","Zusammenfassung unseres Gesprächs am {{Datum}}"),
    p("tpl-confirm","google","Termin bestätigen","{{Anrede|Hallo,Liebe,Lieber,Guten Tag}} {{Name}},\n\nhiermit bestätige ich unseren Termin am {{Datum}} um {{Uhrzeit}} Uhr ({{Ort|Online,Vor Ort,Telefonisch}}).\n\nViele Grüße\n{{Mein Name}}\n{{Telefon}}","Terminbestätigung {{Datum}}"),
    p("tpl-handover","asana","Aufgabe übergeben","Ziel: {{Ziel}}\nHintergrund: {{Hintergrund}}\nErwartetes Ergebnis: {{Ergebnis}}\nFällig: {{Termin}}\nAnsprechperson bei Fragen: {{Mein Name}}"),
    p("tpl-lead","hubspot","Lead nachfassen","Hallo {{Name}},\n\nich knüpfe kurz an unser Gespräch zu {{Thema}} an. Passt Ihnen ein kurzer Austausch in der Woche ab dem {{Wunschtermin}}? Ich richte mich gern nach Ihrem Kalender.\n\nBeste Grüße\n{{Mein Name}}","Kurzer Austausch zu {{Thema}}"),
    p("tpl-notes","notion","Meeting-Notiz","{{Titel}} am {{Datum}}\nTeilnehmende: {{Teilnehmende}}\n\nEntscheidungen\n{{Entscheidungen}}\n\nNächste Schritte\n{{Nächste Schritte}}"),
    p("tpl-feedback","","Feedback zu Inhalten","Feedback zu {{Inhalt}}:\nPasst gut: {{Was passt}}\nBitte anpassen: {{Änderungen}}\nFreigabe: {{Freigabe|Ja,Nein,Nach Überarbeitung}}"),
    Object.assign(p("tpl-p-lernziele","claude","Lernziele formulieren","Formuliere {{Anzahl=3}} Lernziele zu {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}.\nJedes Lernziel beginnt mit „Die Teilnehmenden können …“ und nutzt ein beobachtbares Verb.\n\nKontext:\n{{Kontext}}"),{kind:"prompt",format:"stichpunkte",cell:0}),
    Object.assign(p("tpl-p-quiz","claude","Quiz erstellen","Erstelle {{Anzahl=5}} Multiple-Choice-Fragen zu {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene}}.\n\nSchwierigkeit: {{Schwierigkeit|leicht,mittel,anspruchsvoll}}\n\nGrundlage:\n{{Inhalt}}"),{kind:"prompt",format:"quiz",cell:1}),
    Object.assign(p("tpl-p-folien","claude","Foliengliederung","Erstelle eine Foliengliederung zu {{Thema}}.\n\nZielgruppe: {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}\nDauer: {{Dauer=30}} Minuten\nAnzahl Folien: {{Anzahl=8}}\n\nGrundlage:\n{{Inhalt}}"),{kind:"prompt",format:"folien",cell:2})
  ];
}
/* Output formats for prompt templates (editable, extendable) */
const DEFAULT_FORMATS=[
  {id:"fliesstext",name:"Fließtext",
   instruction:"Antworte in gut lesbarem Fließtext mit kurzen Absätzen (höchstens 4 Sätze je Absatz). Keine Aufzählungen, keine Überschriften. Beginne direkt mit dem Inhalt, ohne Einleitungssatz.",
   starter:"Erkläre {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}.\n\nKontext:\n{{Kontext}}\n\nLänge: etwa {{Umfang=200}} Wörter\nTon: {{Ton|sachlich,freundlich,motivierend}}"},
  {id:"stichpunkte",name:"Stichpunkte",
   instruction:"Antworte als Aufzählung mit „- “. Ein Gedanke pro Punkt, höchstens 15 Wörter je Punkt. Keine Einleitung und kein Schlusssatz.",
   starter:"Fasse {{Thema}} in {{Anzahl=5}} Kernpunkten zusammen.\n\nGrundlage:\n{{Inhalt}}\n\nZielgruppe: {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}"},
  {id:"tabelle",name:"Tabelle",
   instruction:"Gib das Ergebnis als Markdown-Tabelle aus:\n| Spalte 1 | Spalte 2 | Spalte 3 |\n|---|---|---|\nWähle sinnvolle Spaltennamen, eine Zeile pro Eintrag, keine leeren Zellen. Kein Text vor oder nach der Tabelle.",
   starter:"Vergleiche {{Gegenstand}} anhand dieser Kriterien: {{Kriterien=Nutzen, Aufwand, Risiken}}.\n\nKontext:\n{{Kontext}}"},
  {id:"markdown",name:"Markdown-Dokument",
   instruction:"Gib das Ergebnis als Markdown-Dokument aus:\n# Titel\n## Abschnitt\nText in kurzen Absätzen, bei Bedarf Aufzählungen mit „- “.\nKein Text außerhalb des Dokuments.",
   starter:"Erstelle ein Dokument zu {{Thema}} für {{Zielgruppe|Teilnehmende,Kolleginnen und Kollegen,Führungskräfte}}.\n\nZiel des Dokuments: {{Ziel}}\nGliederung: Einleitung, {{Abschnitte=3}} Hauptabschnitte, Fazit\n\nGrundlage:\n{{Inhalt}}"},
  {id:"json",name:"JSON",
   instruction:"Gib ausschließlich gültiges JSON aus, ohne Erklärtext und ohne Codeblock-Markierung. Verwende genau die genannten Feldnamen, fehlende Werte als null. Struktur:\n{\"eintraege\": [{\"feld\": \"wert\"}]}",
   starter:"Extrahiere aus dem folgenden Text die Felder: {{Felder=name, datum, thema}}.\nJeder Fund wird ein Eintrag.\n\nText:\n{{Inhalt}}"},
  {id:"csv",name:"CSV",
   instruction:"Gib ausschließlich CSV aus: erste Zeile Spaltennamen, Semikolon als Trennzeichen, Texte mit Semikolon in doppelten Anführungszeichen. Kein Erklärtext, keine Codeblock-Markierung.",
   starter:"Erstelle eine Liste zu {{Thema}} mit den Spalten: {{Spalten=Titel;Beschreibung;Verantwortlich}}.\n\nGrundlage:\n{{Inhalt}}"},
  {id:"email",name:"E-Mail",
   instruction:"Formuliere eine fertige E-Mail in dieser Form:\nBetreff: …\n\nAnrede,\n\nHauptteil in kurzen Absätzen\n\nGrußformel\nName\nHöchstens 150 Wörter.",
   starter:"Schreibe eine E-Mail an {{Empfänger}} zum Anlass: {{Anlass}}.\n\nWichtige Punkte:\n{{Punkte}}\n\nTon: {{Ton|förmlich (Sie),freundlich (Du)}}\nAbsender: {{Mein Name}}"},
  {id:"folien",name:"Folienstruktur",
   instruction:"Gliedere das Ergebnis in Folien in dieser Form:\nFolie 1: Titel\n- Stichpunkt\n- Stichpunkt\nHöchstens 5 Stichpunkte pro Folie, höchstens 8 Wörter je Stichpunkt. Letzte Folie: Zusammenfassung.",
   starter:"Erstelle eine Foliengliederung zu {{Thema}}.\n\nZielgruppe: {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}\nDauer: {{Dauer=30}} Minuten\nAnzahl Folien: {{Anzahl=8}}\n\nGrundlage:\n{{Inhalt}}"},
  {id:"quiz",name:"Quiz",
   instruction:"Gib jede Frage in dieser Form aus:\nFrage 1: …\nA) …\nB) …\nC) …\nD) …\nRichtig: B\nBegründung: ein Satz\nGenau eine Antwort ist richtig, die falschen sind plausibel.",
   starter:"Erstelle {{Anzahl=5}} Multiple-Choice-Fragen zu {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene}}.\n\nSchwierigkeit: {{Schwierigkeit|leicht,mittel,anspruchsvoll}}\n\nGrundlage:\n{{Inhalt}}"}
];
/* English wording of the default format rules; used when English is chosen and the rule was not changed */
const FORMAT_EN={
  fliesstext:"Answer in readable prose with short paragraphs (at most 4 sentences each). No lists, no headings. Start directly with the content, without an introduction.",
  stichpunkte:"Answer as a list with \"- \". One thought per point, at most 15 words per point. No introduction and no closing sentence.",
  tabelle:"Output the result as a Markdown table:\n| Column 1 | Column 2 | Column 3 |\n|---|---|---|\nChoose meaningful column names, one row per entry, no empty cells. No text before or after the table.",
  markdown:"Output the result as a Markdown document:\n# Title\n## Section\nText in short paragraphs, lists with \"- \" where useful.\nNo text outside the document.",
  json:"Output only valid JSON, without explanation and without code block markers. Use exactly the field names given, missing values as null. Structure:\n{\"entries\": [{\"field\": \"value\"}]}",
  csv:"Output only CSV: first line column names, semicolon as separator, texts containing a semicolon in double quotes. No explanation, no code block markers.",
  email:"Write a finished email in this form:\nSubject: …\n\nGreeting,\n\nMain part in short paragraphs\n\nClosing\nName\nAt most 150 words.",
  folien:"Structure the result as slides in this form:\nSlide 1: Title\n- Point\n- Point\nAt most 5 points per slide, at most 8 words per point. Last slide: summary.",
  quiz:"Output each question in this form:\nQuestion 1: …\nA) …\nB) …\nC) …\nD) …\nCorrect: B\nReason: one sentence\nExactly one answer is correct, the wrong ones are plausible."
};
const isEn=()=>!!(window.RosettaI18n&&RosettaI18n.lang==="en");
/* one UI text through the dictionary, for texts built from several parts (only English changes anything) */
const tUI=s=>window.RosettaI18n&&RosettaI18n.lang==="en"?RosettaI18n.t(s):s;
function fmtInstruction(f){const d=DEFAULT_FORMATS.find(x=>x.id===f.id);return isEn()&&d&&f.instruction===d.instruction&&FORMAT_EN[f.id]?FORMAT_EN[f.id]:f.instruction;}
/* earlier one-line instructions are upgraded automatically, unless someone changed them */
const OLD_FORMAT_TEXT={fliesstext:"Antworte in gut lesbarem Fließtext ohne Aufzählungen.",stichpunkte:"Antworte in knappen Stichpunkten, ein Gedanke pro Punkt.",tabelle:"Gib das Ergebnis als Markdown-Tabelle mit sinnvollen Spaltennamen aus.",markdown:"Gib das Ergebnis als Markdown-Dokument mit Überschriften (##) und Absätzen aus.",json:"Gib ausschließlich gültiges JSON aus, ohne Erklärtext und ohne Codeblock-Markierung.",csv:"Gib das Ergebnis als CSV mit Kopfzeile und Semikolon als Trennzeichen aus, ohne Erklärtext.",email:"Formuliere eine E-Mail mit Betreffzeile, Anrede, Hauptteil und Grußformel.",folien:"Gliedere das Ergebnis in Folien: pro Folie ein Titel und höchstens fünf Stichpunkte.",quiz:"Erstelle Multiple-Choice-Fragen mit je vier Antwortmöglichkeiten und kennzeichne die richtige Antwort."};
function defaults(){
  const t=(id,name,color,web,app,note)=>({id,name,color,web:web||"",app:app||"",note:note||""});
  const q=(label,url,toolId)=>({id:"q-"+normKey(label),label,url,toolId});
  const d={
    v:3,updatedAt:0,stats:{bank:0},tasks:[],notes:[],absences:[],standards:[],flows:[],orders:[],attachments:[],proposals:[],runs:[],
    prefs:{lang:window.RosettaI18n?RosettaI18n.lang:"de",theme:"system",tableFormat:"csv",seeds:[PROTOCOL_SEED],me:[{key:"Mein Name",value:""},{key:"Signatur",value:""},{key:"Telefon",value:""},{key:"E-Mail",value:""}],lastBackup:0,backupSnooze:0,since:0,ai:normAi()},
    tools:[
      t("asana","Asana","#F06A6A","https://app.asana.com/"),
      t("miro","Miro","#F5C518","https://miro.com/app/dashboard/"),
      t("hubspot","HubSpot","#FF7A59","https://app.hubspot.com/"),
      t("claude","Claude","#C96B4B","https://claude.ai/","claude://"),
      t("slack","Slack","#7C3A8C","https://app.slack.com/client","slack://open"),
      t("notion","Notion","#8A8780","https://www.notion.so/","notion://www.notion.so"),
      t("google","Google Workspace","#4285F4","https://mail.google.com/")
    ],
    quick:[q("Gmail","https://mail.google.com/","google"),q("Kalender","https://calendar.google.com/","google"),q("Drive","https://drive.google.com/","google"),q("Meet","https://meet.google.com/","google")],
    templates:defaultTemplates().concat(defaultProtocols()).map(normTpl),
    formats:clone(DEFAULT_FORMATS)
  };
  seedRosetta(d);localizeStarter(d);
  return d;
}
const KINDS=["","prompt","filename","protokoll"];
/* sub pages of a tool (e.g. HubSpot: Kontakte, Deals): direct addresses inside the tool */
function normPages(a){return Array.isArray(a)?a.filter(x=>x&&String(x.name||"").trim()&&String(x.url||"").trim()&&!isBlockedUrl(x.url)).map(x=>({id:String(x.id||uid()),name:String(x.name).trim(),url:String(x.url).trim()})):[];}
function normTpl(p){
  return {id:String(p.id||uid()),title:String(p.title),text:String(p.text||""),subject:String(p.subject||""),toolId:p.toolId||"",pageId:String(p.pageId||""),fav:!!p.fav,usedAt:Number(p.usedAt)||0,
    kind:KINDS.includes(p.kind)?p.kind:"",format:String(p.format||""),fn:{umlaut:!(p.fn&&p.fn.umlaut===false),space:!(p.fn&&p.fn.space===false)},codeFields:!!p.codeFields,
    cell:Number.isInteger(p.cell)&&p.cell>=0?p.cell:null,
    rows:Array.isArray(p.rows)?p.rows.filter(r=>r&&Number.isInteger(Number(r.id))).map(r=>({id:Number(r.id),c:Number(r.c)||0,v:Object.assign({},r.v||{})})):[]};
}
function normalize(s){
  const d=defaults();
  if(!s||typeof s!=="object") return d;
  const prefs=Object.assign({lang:window.RosettaI18n?RosettaI18n.lang:"de",theme:"system",lastBackup:0,backupSnooze:0,since:0,tableFormat:"csv",archiveDays:0,spurMonate:12},s.prefs||{});
  if(![0,30,90,365].includes(Number(prefs.archiveDays)))prefs.archiveDays=0;prefs.archiveDays=Number(prefs.archiveDays);
  if(!["csv","json","xml"].includes(prefs.tableFormat))prefs.tableFormat="csv";
  const me=Array.isArray(prefs.me)?prefs.me.filter(x=>x&&String(x.key||"").trim()).map(x=>({key:String(x.key).trim(),value:String(x.value||"")})):clone(d.prefs.me);
  if(prefs.myName){const f=me.find(x=>normKey(x.key)==="meinname");if(f){if(!f.value)f.value=String(prefs.myName);}else me.unshift({key:"Mein Name",value:String(prefs.myName)});}
  delete prefs.myName; prefs.me=me; prefs.inTabs=prefs.inTabs!==false; prefs.inventory=prefs.inventory!==false; prefs.flowPaths=prefs.flowPaths!==false; prefs.invName=String(prefs.invName||"").trim().slice(0,60); prefs.kiTasks=prefs.kiTasks===true; prefs.kiNotes=prefs.kiNotes===true; prefs.ai=normAi(prefs.ai);
  const out={v:3,updatedAt:Number(s.updatedAt)||0,prefs,stats:{bank:Number(s.stats&&s.stats.bank)||0},tasks:normTasks(s.tasks),notes:normNotes(s.notes),absences:normAbsences(s.absences)};
  out.tools=Array.isArray(s.tools)?s.tools.filter(t=>t&&t.id&&t.name).map(t=>({id:String(t.id),name:String(t.name),color:safeColor(t.color),web:t.web||"",app:t.app||"",note:t.note||"",pages:normPages(t.pages),purpose:String(t.purpose||"").trim(),owner:String(t.owner||"").trim(),keywords:normKeywords(t.keywords),rules:normRules(t.rules),profile:normProfile(t.profile)})):d.tools.map(t=>Object.assign({},t,{pages:normPages(t.pages),purpose:"",owner:"",keywords:[],rules:[],profile:normProfile(null)}));
  if(Array.isArray(s.quick)) out.quick=s.quick.filter(q=>q&&q.url&&q.label).map(q=>({id:String(q.id||uid()),label:String(q.label),url:String(q.url),toolId:q.toolId||""}));
  else{out.quick=[];(s.tools||[]).forEach(t=>(t.links||[]).forEach(l=>{if(l&&l.url)out.quick.push({id:uid(),label:l.label||l.url,url:l.url,toolId:t.id});}));if(!out.quick.length)out.quick=d.quick;}
  out.templates=Array.isArray(s.templates)?s.templates.filter(p=>p&&p.title).map(normTpl):defaultTemplates().map(normTpl);
  /* a template pointing to a sub page that no longer exists opens the tool's start page */
  out.templates.forEach(p=>{if(p.pageId){const t=out.tools.find(x=>x.id===p.toolId);if(!t||!t.pages.some(pg=>pg.id===p.pageId))p.pageId="";}});
  /* standard protocols are added once to existing data; deleting one later is respected */
  prefs.seeds=Array.isArray(prefs.seeds)?prefs.seeds.map(String):[];
  if(!prefs.seeds.includes(PROTOCOL_SEED)){const have=new Set(out.templates.map(t=>t.id));defaultProtocols().forEach(p=>{if(!have.has(p.id))out.templates.push(normTpl(p));});prefs.seeds.push(PROTOCOL_SEED);}
  out.formats=Array.isArray(s.formats)?s.formats.filter(f=>f&&f.id&&f.name).map(f=>{
    const d=DEFAULT_FORMATS.find(x=>x.id===f.id);let ins=String(f.instruction||""),st=f.starter==null?null:String(f.starter);
    if(d&&ins===OLD_FORMAT_TEXT[f.id])ins=d.instruction;
    if(d&&st===null)st=d.starter;
    return {id:String(f.id),name:String(f.name),instruction:ins,starter:st||""};
  }):clone(DEFAULT_FORMATS);
  /* Rosetta: flows (chains of steps across tools) and orders prepared by an AI via MCP */
  out.standards=normStandards(s.standards);out.flows=normFlows(s.flows);out.orders=normOrders(s.orders).filter(o=>out.flows.some(f=>f.id===o.flowId));
  out.attachments=normAttachments(s.attachments);
  out.proposals=normProposals(s.proposals);
  out.runs=normRuns(s.runs);
  seedRosetta(out);localizeStarter(out);
  return out;
}

/* Placeholders: {{Name}}, {{Tool|Claude,Miro}} (choice), {{Anrede=Hallo}} (default). Spelling and spaces don't matter: {{ thema }} = {{Thema}} */
const PH_RE=/\{\{\s*([^{}]+?)\s*\}\}/g;
const LONG_KEYS=/schritte|aufgaben|entscheidungen|stand|aenderungen|hintergrund|notiz|kontext|punkte|beschreibung|details|zusammenfassung|inhalt|grundlage/;
function parsePh(raw){
  raw=String(raw||"");let name=raw,options=null,def="";
  const bar=raw.indexOf("|"),eq=raw.indexOf("=");
  if(bar>0&&(eq<0||bar<eq)){name=raw.slice(0,bar);options=raw.slice(bar+1).split(",").map(x=>x.trim()).filter(Boolean);if(!options.length)options=null;}
  else if(eq>0){name=raw.slice(0,eq);def=raw.slice(eq+1).trim();}
  let fmt="";const ci=name.indexOf(":");
  if(ci>0&&/^[JYMTD.\-_\/ ]+$/i.test(name.slice(ci+1).trim())){fmt=name.slice(ci+1).trim();name=name.slice(0,ci);}
  name=name.trim();const key=normKey(name);
  const type=options?"select":(/datum/.test(key)||fmt)?"date":LONG_KEYS.test(key)?"long":"text";
  return {name,key,options,def,type,fmt};
}
function fieldsOf(...texts){
  const map=new Map();
  texts.forEach(t=>{let m;PH_RE.lastIndex=0;while((m=PH_RE.exec(String(t||"")))){const f=parsePh(m[1]);if(!f.key)continue;
    if(!map.has(f.key))map.set(f.key,f);else{const g=map.get(f.key);if(!g.options&&f.options){g.options=f.options;g.type="select";}if(!g.def&&f.def)g.def=f.def;if(f.type==="date"&&g.type==="text")g.type="date";}}});
  return [...map.values()];
}
function meValue(st,key){const f=((st.prefs&&st.prefs.me)||[]).find(x=>normKey(x.key)===key);return f&&f.value?f.value:"";}
function autoVal(st,f){
  if(f.key==="datum"||f.key==="heute")return fmtDate.format(new Date());
  return meValue(st,f.key)||f.def||"";
}
/* {{Datum:JJJJ-MM-TT}} writes the date in that pattern (JJJJ/JJ year, MM month, TT day) */
function formatDateStr(v,fmt){const i=deToIso(v);if(!i||!fmt)return v;const [y,m,d]=i.split("-");return fmt.replace(/JJJJ|YYYY/g,y).replace(/JJ|YY/g,y.slice(2)).replace(/MM/g,m).replace(/TT|DD/g,d);}
function phValue(f,vals){const v=vals&&vals[f.key];return v&&f.fmt?formatDateStr(v,f.fmt):v;}
function fillText(text,vals){return String(text||"").replace(PH_RE,(m,raw)=>{const f=parsePh(raw);return phValue(f,vals)||`[${f.name}]`;});}
function previewHtml(text,vals){
  text=String(text||"");let out="",last=0,m;PH_RE.lastIndex=0;
  while((m=PH_RE.exec(text))){out+=esc(text.slice(last,m.index));const f=parsePh(m[1]),v=phValue(f,vals);out+=v?esc(v):`<mark>${esc(f.name)}</mark>`;last=PH_RE.lastIndex;}
  return (out+esc(text.slice(last))).replace(/\uE000/g,"{{").replace(/\uE001/g,"}}");
}
/* \{{ writes literal braces; {{ }} inside ``` code blocks stays text unless the template says otherwise */
function protect(text,codeFields){
  let t=String(text||"").replace(/\\\{\{([^{}\n]*)\}\}/g,"\uE000$1\uE001").replace(/\\\{\{/g,"\uE000");
  if(!codeFields)t=t.replace(/```[\s\S]*?(```|$)/g,m=>m.replace(/\{\{/g,"\uE000").replace(/\}\}/g,"\uE001"));
  return t;
}
const unprotect=s=>String(s||"").replace(/\uE000/g,"{{").replace(/\uE001/g,"}}");
function cleanFilename(s,o){
  o=o||{};s=String(s||"").replace(/[\r\n\t]+/g," ").trim();
  if(o.umlaut!==false)s=s.replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/Ä/g,"Ae").replace(/Ö/g,"Oe").replace(/Ü/g,"Ue").replace(/ß/g,"ss");
  s=s.replace(/[\/\\:|]/g,"-").replace(/[*?"<>\u0000-\u001f]/g,"");
  s=o.space!==false?s.replace(/\s+/g,"_"):s.replace(/\s+/g," ");
  return s.replace(/[_ ]*-[-_ ]*/g,"-").replace(/_{2,}/g,"_").replace(/^[\s._-]+|[\s._-]+$/g,"");
}
const formatById=(st,id)=>((st&&st.formats)||[]).find(f=>f.id===id)||null;
function tplFields(p){
  const cf=!!p.codeFields,fs=fieldsOf(protect(p.subject,cf),protect(p.text,cf));
  /* protocol templates: a field that stands alone on its line is a section to write in, so it gets a large text box */
  if(p.kind==="protokoll"){const lines=protect(p.text,cf).split("\n").map(l=>l.trim());fs.forEach(f=>{if(f.type==="text"&&lines.some(l=>{const m=/^\{\{([^{}]+)\}\}$/.exec(l);return m&&parsePh(m[1]).key===f.key;}))f.type="long";});}
  return fs;
}
function tplIssues(p){const cf=!!p.codeFields;return templateIssues(protect(p.subject,cf)+"\n"+protect(p.text,cf));}
/* The finished result of a template: cleaned file name, prompt with its output format, or plain text */
function tplOutput(st,p,vals,fmtId){
  const cf=!!p.codeFields;
  let text=unprotect(fillText(protect(p.text,cf),vals));
  const subject=p.subject&&p.kind===""?unprotect(fillText(protect(p.subject,cf),vals)):"";
  if(p.kind==="filename")text=cleanFilename(text,p.fn);
  if(p.kind==="prompt"){const f=formatById(st,fmtId===undefined?p.format:fmtId);if(f&&f.instruction)text=text.replace(/\s+$/,"")+(isEn()?"\n\nOutput format: ":"\n\nAusgabeformat: ")+fmtInstruction(f);}
  return {subject,text};
}
function tplPreview(st,p,vals,fmtId){
  const cf=!!p.codeFields;
  if(p.kind==="filename")return esc(tplOutput(st,p,vals).text);
  let html=previewHtml(protect(p.text,cf),vals);
  if(p.kind==="prompt"){const f=formatById(st,fmtId===undefined?p.format:fmtId);if(f&&f.instruction)html=html.replace(/\s+$/,"")+`\n\n<span class="fmt-note">Ausgabeformat: ${esc(fmtInstruction(f))}</span>`;}
  return html;
}
const kindLabel=p=>p.kind==="prompt"?"Prompt":p.kind==="filename"?"Dateiname":p.kind==="protokoll"?"Besprechungsnotiz":p.subject?"E-Mail":"";

/* Markdown files: front matter with title, tool, type, output format; body is the template text */
function tplToMd(st,p,full){
  const t=(st.tools||[]).find(x=>x.id===p.toolId),f=formatById(st,p.format),q=s=>JSON.stringify(String(s));
  const lines=["---"];
  if(full)lines.push(`id: ${q(p.id)}`);
  lines.push(`titel: ${q(p.title)}`);
  if(t){lines.push(`tool: ${q(t.name)}`);if(full)lines.push(`tool_id: ${q(t.id)}`);
    const pg=p.pageId&&(t.pages||[]).find(x=>x.id===p.pageId);if(pg){lines.push(`seite: ${q(pg.name)}`);if(full)lines.push(`seite_id: ${q(pg.id)}`);}}
  lines.push(`typ: ${p.kind==="prompt"?"prompt":p.kind==="filename"?"dateiname":p.kind==="protokoll"?"protokoll":"text"}`);
  if(p.subject)lines.push(`betreff: ${q(p.subject)}`);
  if(f){lines.push(`ausgabeformat: ${q(f.name)}`);if(full)lines.push(`format_id: ${q(f.id)}`);}
  if(full){
    if(p.fav)lines.push("favorit: true");
    if(p.kind==="filename"){lines.push(`umlaute_ersetzen: ${p.fn.umlaut}`);lines.push(`leerzeichen_ersetzen: ${p.fn.space}`);}
    if(p.codeFields)lines.push("felder_in_codebloecken: true");
  }
  const fs=tplFields(p);if(fs.length)lines.push(`felder: ${q(fs.map(x=>x.name).join(", "))}`);
  lines.push("---","");
  return lines.join("\n")+p.text+(p.text.endsWith("\n")?"":"\n");
}
function mdToTpl(md,fileName){
  md=String(md||"").replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");
  const meta={};let body=md,warn="";
  if(md.startsWith("---\n")){
    const end=md.indexOf("\n---",4);
    if(end<0)warn="Dateikopf ohne Abschluss, Datei wurde komplett als Text übernommen.";
    else{
      md.slice(4,end).split("\n").forEach(l=>{const i=l.indexOf(":");if(i<1)return;const k=l.slice(0,i).trim().toLowerCase();let v=l.slice(i+1).trim();if(/^".*"$/.test(v)){try{v=JSON.parse(v);}catch(e){v=v.slice(1,-1);}}else if(/^'.*'$/.test(v))v=v.slice(1,-1);meta[k]=v;});
      body=md.slice(end+4).replace(/^[^\n]*\n/,"").replace(/^\n/,"");
    }
  }
  const h=/^#\s+(.+)$/m.exec(body);
  const title=(meta.titel||meta.title||(h&&h[1])||String(fileName||"Vorlage").replace(/\.(md|markdown|txt)$/i,"")).trim();
  const typ=String(meta.typ||meta.type||"prompt").toLowerCase();
  const yes=v=>v===true||String(v).toLowerCase()==="true";
  body=body.replace(/\n$/,"");
  return {title,text:body,subject:String(meta.betreff||meta.subject||""),tool:String(meta.tool||""),kind:typ.startsWith("datei")?"filename":typ.startsWith("protokoll")?"protokoll":typ==="text"?"":"prompt",formatName:String(meta.ausgabeformat||meta.format||""),warn,
    id:String(meta.id||""),toolId:String(meta.tool_id||""),pageId:String(meta.seite_id||""),pageName:String(meta.seite||""),formatId:String(meta.format_id||""),fav:yes(meta.favorit),hasMeta:Object.keys(meta).length>0,
    fn:{umlaut:meta.umlaute_ersetzen===undefined?true:yes(meta.umlaute_ersetzen),space:meta.leerzeichen_ersetzen===undefined?true:yes(meta.leerzeichen_ersetzen)},codeFields:yes(meta.felder_in_codebloecken)};
}

/* Minimal ZIP writer (stored, no compression) for exporting several .md files at once */
function makeZip(files){
  const enc=new TextEncoder(),crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  const crc=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
  const parts=[],central=[];let off=0;
  const d=new Date(),dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF,dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
  files.forEach(f=>{
    const name=enc.encode(f.name),data=enc.encode(f.content),c=crc(data);
    const h=new DataView(new ArrayBuffer(30));
    [[0,0x04034b50,4],[4,20,2],[6,0x0800,2],[8,0,2],[10,dt,2],[12,dd,2],[14,c,4],[18,data.length,4],[22,data.length,4],[26,name.length,2],[28,0,2]].forEach(([o,v,s])=>s===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
    parts.push(new Uint8Array(h.buffer),name,data);
    const ch=new DataView(new ArrayBuffer(46));
    [[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x0800,2],[10,0,2],[12,dt,2],[14,dd,2],[16,c,4],[20,data.length,4],[24,data.length,4],[28,name.length,2],[30,0,2],[32,0,2],[34,0,2],[36,0,2],[38,0,4],[42,off,4]].forEach(([o,v,s])=>s===4?ch.setUint32(o,v,true):ch.setUint16(o,v,true));
    central.push(new Uint8Array(ch.buffer),name);
    off+=30+name.length+data.length;
  });
  const cSize=central.reduce((a,b)=>a+b.length,0),end=new DataView(new ArrayBuffer(22));
  [[0,0x06054b50,4],[4,0,2],[6,0,2],[8,files.length,2],[10,files.length,2],[12,cSize,4],[16,off,4],[20,0,2]].forEach(([o,v,s])=>s===4?end.setUint32(o,v,true):end.setUint16(o,v,true));
  return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:"application/zip"});
}
/* file names never contain ".." (the Mac app rejects such paths for safety) */
const fileSafe=s=>cleanFilename(s,{umlaut:true,space:true}).replace(/\.{2,}/g,".").replace(/^[.\-_]+|[.\-_]+$/g,"").slice(0,80)||"vorlage";
function templateIssues(text){
  const rest=String(text||"").replace(PH_RE,""),issues=[];
  let i=rest.indexOf("{{");if(i>=0)issues.push(`Nicht geschlossen: „${rest.slice(i,i+26).replace(/\s+/g," ")}…“`);
  i=rest.indexOf("}}");if(i>=0)issues.push(`Schließende Klammern ohne Anfang: „…${rest.slice(Math.max(0,i-20),i+2).replace(/\s+/g," ")}“`);
  return issues;
}
function fieldHtml(f,val,cls,attr){
  const a=`${attr}="${esc(f.key)}"`;
  if(f.type==="select")return `<label class="f">${esc(f.name)}<select class="${cls}" ${a}><option value="">Bitte wählen</option>${f.options.map(o=>`<option${o===val?" selected":""}>${esc(o)}</option>`).join("")}</select></label>`;
  if(f.type==="date")return `<label class="f">${esc(f.name)}<input type="date" class="${cls}" ${a} value="${esc(deToIso(val))}"></label>`;
  if(f.type==="long")return `<label class="f wide">${esc(f.name)}<textarea class="${cls} small" ${a}>${esc(val)}</textarea></label>`;
  return `<label class="f">${esc(f.name)}<input class="${cls}" ${a} value="${esc(val)}"></label>`;
}
const readField=el=>el.type==="date"?isoToDe(el.value):el.value;
function mailtoUrl(subject,body){const enc=s=>encodeURIComponent(String(s||"").replace(/\r\n/g,"\n")).replace(/%0A/g,"%0D%0A");return `mailto:?subject=${enc(subject)}&body=${enc(body)}`;}

/* ===== Template tables: one table per template, columns = its fields, every row has a fixed ID ===== */
function tableCols(p){
  const fs=tplFields(p),known=new Set(fs.map(f=>f.key)),orphan=new Map();
  p.rows.forEach(r=>Object.keys(r.v).forEach(k=>{if(!known.has(k)&&String(r.v[k]||"").trim()&&!orphan.has(k))orphan.set(k,k);}));
  return {fields:fs,orphans:[...orphan.keys()]};
}
const nextRowId=p=>p.rows.reduce((m,r)=>Math.max(m,r.id),0)+1;
/* every row records when it was created: date and time, set automatically like the ID */
const newRow=(p,v)=>({id:nextRowId(p),c:Date.now(),v:v||{}});
const rowDate=r=>r.c?fmtDate.format(new Date(r.c)):"";
const rowTime=r=>r.c?fmtTime.format(new Date(r.c)):"";
function rowStamp(d,t){const i=deToIso(d);if(!i)return 0;const [y,m,dd]=i.split("-").map(Number);const mt=/^(\d{1,2}):(\d{2})/.exec(String(t||""));return new Date(y,m-1,dd,mt?Number(mt[1]):0,mt?Number(mt[2]):0).getTime();}
function rowVals(st,p,r){const v={};tplFields(p).forEach(f=>{v[f.key]=(r.v[f.key]||"").trim()?r.v[f.key]:autoVal(st,f);});return v;}
const csvSafe=v=>{v=String(v??"");if(/^[=+\-@\t\r]/.test(v)&&!/^-?\d+([.,]\d+)?$/.test(v))v="'"+v;return /[";\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
const xmlEsc=s=>String(s??"").replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[c]));
function tableToText(p,fmt){
  const {fields,orphans}=tableCols(p),cols=[...fields.map(f=>({key:f.key,name:f.name})),...orphans.map(k=>({key:k,name:k}))];
  if(fmt==="json")return JSON.stringify({vorlage:p.title,vorlage_id:p.id,spalten:["ID","Erstellt am","Erstellt um",...cols.map(c=>c.name)],zeilen:p.rows.map(r=>{const o={ID:r.id,"Erstellt am":rowDate(r),"Erstellt um":rowTime(r)};cols.forEach(c=>o[c.name]=r.v[c.key]||"");return o;})},null,2)+"\n";
  if(fmt==="xml")return `<?xml version="1.0" encoding="UTF-8"?>\n<tabelle vorlage="${xmlEsc(p.title)}" vorlage_id="${xmlEsc(p.id)}">\n`+p.rows.map(r=>`  <zeile id="${r.id}" erstellt_am="${rowDate(r)}" erstellt_um="${rowTime(r)}">\n`+cols.map(c=>`    <feld name="${xmlEsc(c.name)}">${xmlEsc(r.v[c.key]||"")}</feld>\n`).join("")+`  </zeile>\n`).join("")+"</tabelle>\n";
  return "\uFEFF"+[["ID","Erstellt am","Erstellt um",...cols.map(c=>c.name)],...p.rows.map(r=>[r.id,rowDate(r),rowTime(r),...cols.map(c=>r.v[c.key]||"")])].map(r=>r.map(csvSafe).join(";")).join("\r\n")+"\r\n";
}
function parseCsvText(text){
  text=String(text||"").replace(/^\uFEFF/,"");if(!text.trim())return [];
  const first=text.split(/\r?\n/)[0],count=c=>first.split(c).length-1;
  const d=count("\t")>0?"\t":(count(";")>0&&count(";")>=count(",")?";":",");
  const rows=[];let row=[],cell="",q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=ch;continue;}
    if(ch==='"'&&cell===""){q=true;continue;}
    if(ch===d){row.push(cell);cell="";continue;}
    if(ch==="\n"||ch==="\r"){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";continue;}
    cell+=ch;}
  if(cell!==""||row.length){row.push(cell);rows.push(row);}
  return rows.map(r=>r.map(c=>c.trim())).filter(r=>r.some(c=>c!==""));
}
/* reads a table file back into rows; keys follow the header names (spelling-independent) */
function parseTableText(text,fmt){
  const out=[];let maxId=0;const unsafe=v=>String(v??"").replace(/^'(?=[=+\-@])/,"");
  const SYS=new Set(["id","erstelltam","erstelltum"]);
  const push=(id,obj,d,t)=>{id=Number(id);if(!Number.isInteger(id)||id<1||out.some(r=>r.id===id))id=null;const v={};let dd=d,tt=t;
    Object.keys(obj).forEach(k=>{const kk=normKey(k);if(kk==="erstelltam")dd=obj[k];else if(kk==="erstelltum")tt=obj[k];else if(kk&&!SYS.has(kk))v[kk]=unsafe(obj[k]);});
    out.push({id,c:rowStamp(dd,tt),v});};
  if(fmt==="json"){const o=JSON.parse(text);(o.zeilen||o.rows||[]).forEach(z=>push(z.ID??z.id,z));}
  else if(fmt==="xml"){const doc=new DOMParser().parseFromString(text,"application/xml");if(doc.querySelector("parsererror"))throw new Error("xml");doc.querySelectorAll("zeile").forEach(z=>{const o={};z.querySelectorAll("feld").forEach(f=>o[f.getAttribute("name")||""]=f.textContent);push(z.getAttribute("id"),o,z.getAttribute("erstellt_am"),z.getAttribute("erstellt_um"));});}
  else{const rows=parseCsvText(text);if(!rows.length)return [];const head=rows[0];rows.slice(1).forEach(r=>{const o={};head.forEach((h,i)=>o[h]=r[i]??"");push(o.ID??o.Id??o.id,o);});}
  out.forEach(r=>{if(r.id)maxId=Math.max(maxId,r.id);});out.forEach(r=>{if(!r.id)r.id=++maxId;});
  return out;
}

/* ===== Data folder (desktop app): state <-> files =====
   tools/<id>.json (+ .md for reading), schnellzugriffe/<name>.json (+ .md), vorlagen/<name>.md, prompts/<name>.md,
   einstellungen/cockpit.json (formats, theme), prompt-raster.json, meine-angaben.json and nutzung.json (both local only) */
function toolMd(t){return `# ${t.name}\n\n- Adresse: ${t.web||"keine"}\n${t.app?`- Desktop-App: ${t.app}\n`:""}${(t.pages||[]).length?`\nUnterseiten\n${t.pages.map(pg=>`- ${pg.name}: ${pg.url}`).join("\n")}\n`:""}${t.note?`\n${t.note}\n`:""}\n_Diese Datei erzeugt Rosetta zum Lesen. Maßgeblich ist ${fileSafe(t.id)}.json._\n`;}
function quickMd(st,q,base){const t=(st.tools||[]).find(x=>x.id===q.toolId);return `# ${q.label}\n\n- Adresse: ${q.url}\n${t?`- Tool: ${t.name}\n`:""}\n_Diese Datei erzeugt Rosetta zum Lesen. Maßgeblich ist ${base}.json._\n`;}
/* file names of templates (also used for their tables): stable, collision-free, case-insensitive */
function tplBases(st){
  const used=new Set(),map=new Map();
  st.templates.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).forEach(p=>{const dir=p.kind==="prompt"?"prompts":"vorlagen";let n=`${dir}/${fileSafe(p.title)}`;if(used.has(n.toLowerCase()))n+=`-${String(p.id).slice(-5)}`;used.add(n.toLowerCase());map.set(p.id,n);});
  return map;
}
function stateToFiles(st){
  st=teamStrip(st);
  const files=[],add=(path,content)=>files.push({path,content}),used=new Set();
  const nameFor=(dir,title,id)=>{let n=`${dir}/${fileSafe(title)}`;if(used.has(n.toLowerCase()))n+=`-${String(id).slice(-5)}`;used.add(n.toLowerCase());return n;};
  st.tools.forEach((t,i)=>{const b="tools/"+fileSafe(t.id);used.add(b.toLowerCase());add(b+".json",JSON.stringify(Object.assign({id:t.id,name:t.name,farbe:t.color,adresse:t.web,app:t.app,notiz:t.note},(t.pages||[]).length?{unterseiten:t.pages.map(pg=>({id:pg.id,name:pg.name,adresse:pg.url}))}:{},toolExtraToJson(t),{reihenfolge:i}),null,2)+"\n");add(b+".md",toolMd(t));});
  const byId=(a,b)=>String(a.id).localeCompare(String(b.id));
  st.quick.map((q,i)=>Object.assign({},q,{_i:i})).sort(byId).forEach(q=>{const i=q._i;const b=nameFor("schnellzugriffe",q.label,q.id);add(b+".json",JSON.stringify({id:q.id,beschriftung:q.label,adresse:q.url,tool_id:q.toolId,reihenfolge:i},null,2)+"\n");add(b+".md",quickMd(st,q,b.split("/").pop()));});
  const bases=tplBases(st),fmt=st.prefs.tableFormat||"csv";
  st.templates.forEach(p=>{const b=bases.get(p.id);add(b+".md",tplToMd(st,p,true));if(p.rows.length)add(`tabellen/${b.split("/")[1]}${p.kind==="prompt"?".prompt":""}.${fmt}`,tableToText(p,fmt));});
  const raster={},use={};st.templates.slice().sort(byId).forEach(p=>{if(p.kind==="prompt"&&p.cell!=null)raster[p.id]=p.cell;if(p.usedAt)use[p.id]=p.usedAt;});
  (st.flows||[]).slice().sort(byId).forEach(f=>{add(nameFor("ablaeufe",f.title,f.id)+".json",flowToJson(f));if(f.usedAt)use[f.id]=f.usedAt;});
  (st.orders||[]).slice().sort(byId).forEach(o=>add(`auftraege/${fileSafe(o.id)}.json`,orderToJson(o)));
  (st.proposals||[]).slice().sort(byId).forEach(o=>add(`vorschlaege/${fileSafe(o.id)}.json`,proposalToJson(o)));
  /* what the AI (MCP server) may read and propose beyond tools, flows and templates; the server only reads this file */
  add("einstellungen/ki-zugriff.json",JSON.stringify({aufgaben:!!st.prefs.kiTasks,protokolle:!!st.prefs.kiNotes,hinweis:"Wird in Rosetta unter Speichern und Einstellungen > KI-Zugriff festgelegt. Anhänge liest die KI nur, wenn sie einzeln freigegeben sind."},null,2)+"\n");
  add("einstellungen/ki-modelle.json",aiToJson(st.prefs.ai));
  add("einstellungen/cockpit.json",JSON.stringify({sprache:st.prefs.lang||"de",darstellung:st.prefs.theme,tools_in_rosetta:st.prefs.inTabs!==false,inventar:st.prefs.inventory===false?"aus":undefined,entscheidungen:st.prefs.flowPaths===false?"aus":undefined,inventar_name:st.prefs.invName||undefined,tabellenformat:fmt,datenordner_abgleich_bestaetigt:st.prefs.syncOk||undefined,archiv_aufbewahrung_tage:st.prefs.archiveDays||0,freigaben_aufbewahrung_jahre:st.prefs.auditYears||6,freigaben_stand:auditMarkJson(),team_freigaben_sammeln:st.prefs.teamCollect===true||undefined,laufspur_monate:st.prefs.spurMonate||12,team_laeufe_sammeln:st.prefs.teamRuns===true||undefined,aufgabenfeld:st.prefs.tasksOpen===false?"zu":undefined,firmenkonto:typeof ssoToJson==="function"?ssoToJson(normSso(st.prefs.sso)):undefined,eingespielt:st.prefs.seeds||[],ausgabeformate:st.formats},null,2)+"\n");
  add("einstellungen/prompt-raster.json",JSON.stringify(raster,null,2)+"\n");
  add("einstellungen/meine-angaben.json",JSON.stringify(st.prefs.me,null,2)+"\n");
  add("einstellungen/nutzung.json",JSON.stringify(use,null,2)+"\n");
  if((st.attachments||[]).length)add("einstellungen/anhaenge.json",attachmentsToJson(st.attachments));
  add("einstellungen/standards.json",standardsToJson(st.standards||[]));
  add("einstellungen/start.json",onbToJson(normOnb(st.prefs.onb)));
  if(normTeam(st.prefs.team).role||(st.prefs.teamFirstPick||[]).length)add("einstellungen/team.json",teamToJson(normTeam(st.prefs.team),st.prefs.teamFirstPick,normTeam(st.prefs.team).role==="gestalten"?normMembers(st.prefs.teamMembers):[]));
  /* the personal key of the approval log: kept as the file says, never part of the state, exports or the team folder */
  {const k=auditKeyJson();if(k)add("einstellungen/protokoll-schluessel.json",k);}
  if(st.prefs.teamKey&&st.prefs.teamKey.d)add("einstellungen/team-schluessel.json",JSON.stringify({hinweis:"Privater Schlüssel zum Signieren des Team-Standards. Bleibt auf diesem Rechner, nie weitergeben.",schluessel:st.prefs.teamKey},null,2)+"\n");
  if(st.prefs.teamCache&&normTeam(st.prefs.team).role==="nutzen")add("einstellungen/team-stand.json",JSON.stringify({hinweis:"Zuletzt geprüfter Stand des Team-Standards (gilt auch ohne Internet).",stand:st.prefs.teamCache})+"\n");
  if((st.runs||[]).length)add("einstellungen/laeufe.json",runsToJson(st.runs));
  planToFiles(st).forEach(f=>files.push(f));
  return files.sort((a,b)=>a.path.localeCompare(b.path));
}
function filesToState(files){
  files=Array.isArray(files)?files:[];
  const warns=[],keep=[];let dirty=false;
  if(!files.length)return {state:defaults(),dirty:true,warns,keep};
  const json=path=>{const f=files.find(x=>x.path===path);if(!f)return null;try{return JSON.parse(f.content);}catch(e){warns.push(path);keep.push(path);return null;}};
  const inDir=(dir,ext)=>files.filter(f=>f.path.startsWith(dir+"/")&&f.path.toLowerCase().endsWith(ext));
  const st=defaults();
  const cfg=json("einstellungen/cockpit.json");
  st.prefs.seeds=cfg&&Array.isArray(cfg.eingespielt)?cfg.eingespielt.map(String):[];
  if(cfg){if(cfg.sprache==="en"||cfg.sprache==="de")st.prefs.lang=cfg.sprache;if(cfg.darstellung)st.prefs.theme=cfg.darstellung;if(cfg.tools_in_rosetta===false)st.prefs.inTabs=false;if(cfg.inventar==="aus")st.prefs.inventory=false;if(cfg.entscheidungen==="aus")st.prefs.flowPaths=false;if(typeof cfg.inventar_name==="string")st.prefs.invName=cfg.inventar_name.trim().slice(0,60);if(["csv","json","xml"].includes(cfg.tabellenformat))st.prefs.tableFormat=cfg.tabellenformat;if(typeof cfg.datenordner_abgleich_bestaetigt==="string")st.prefs.syncOk=cfg.datenordner_abgleich_bestaetigt.slice(0,40);if([0,30,90,365].includes(Number(cfg.archiv_aufbewahrung_tage)))st.prefs.archiveDays=Number(cfg.archiv_aufbewahrung_tage);if(Array.isArray(cfg.ausgabeformate))st.formats=cfg.ausgabeformate;if([1,3,6,10].includes(Number(cfg.freigaben_aufbewahrung_jahre)))st.prefs.auditYears=Number(cfg.freigaben_aufbewahrung_jahre);if(cfg.team_freigaben_sammeln===true)st.prefs.teamCollect=true;if([3,6,12,24,36].includes(Number(cfg.laufspur_monate)))st.prefs.spurMonate=Number(cfg.laufspur_monate);if(cfg.team_laeufe_sammeln===true)st.prefs.teamRuns=true;if(cfg.aufgabenfeld==='zu')st.prefs.tasksOpen=false;if(cfg.firmenkonto&&typeof normSso==="function"){const so=normSso(cfg.firmenkonto);if(so)st.prefs.sso=so;}}
  const me=json("einstellungen/meine-angaben.json");if(Array.isArray(me))st.prefs.me=me;
  const raster=json("einstellungen/prompt-raster.json")||{},use=json("einstellungen/nutzung.json")||{};
  const tools=[];
  inDir("tools",".json").forEach(f=>{try{const t=JSON.parse(f.content);if(!t||!t.name)throw 0;tools.push(t);}catch(e){warns.push(f.path);keep.push(f.path);}});
  st.tools=tools.sort((a,b)=>(a.reihenfolge??999)-(b.reihenfolge??999)).map(t=>({id:String(t.id||normKey(t.name)),name:String(t.name),color:t.farbe||t.color||"#888888",web:t.adresse||t.web||"",app:t.app||"",note:t.notiz||t.note||"",pages:normPages((t.unterseiten||t.pages||[]).map(pg=>({id:pg.id,name:pg.name,url:pg.adresse||pg.url}))),purpose:String(t.zweck||t.purpose||""),owner:String(t.zustaendig||t.owner||""),keywords:normKeywords(t.stichworte||t.keywords),rules:normRules(t.regeln||t.rules),profile:normProfile(t.steckbrief||t.profile)}));
  const quick=[];
  inDir("schnellzugriffe",".json").forEach(f=>{try{const q=JSON.parse(f.content);const url=q&&(q.adresse||q.url),label=q&&(q.beschriftung||q.label);if(!url||!label)throw 0;quick.push({id:String(q.id||uid()),label:String(label),url:String(url),toolId:String(q.tool_id||q.toolId||""),o:q.reihenfolge??999});if(!q.id)dirty=true;}catch(e){warns.push(f.path);keep.push(f.path);}});
  st.quick=quick.sort((a,b)=>a.o-b.o).map(({o,...q})=>q);
  const seen=new Set(),tpls=[];
  [["vorlagen",""],["prompts","prompt"]].forEach(([dir,defKind])=>inDir(dir,".md").forEach(f=>{
    const t=mdToTpl(f.content,f.path.split("/").pop());
    let id=t.id;if(!id||seen.has(id)){id=uid();dirty=true;}seen.add(id);
    if(!t.hasMeta)dirty=true;
    const kind=t.hasMeta?t.kind:defKind;
    const toolId=st.tools.some(x=>x.id===t.toolId)?t.toolId:((st.tools.find(x=>normKey(x.name)===normKey(t.tool))||{}).id||"");
    const format=(st.formats.find(x=>x.id===t.formatId)||st.formats.find(x=>normKey(x.name)===normKey(t.formatName))||{}).id||"";
    const tl=st.tools.find(x=>x.id===toolId),pageId=tl?((tl.pages.find(pg=>pg.id===t.pageId)||tl.pages.find(pg=>normKey(pg.name)===normKey(t.pageName))||{}).id||""):"";
    tpls.push(normTpl({id,title:t.title,text:t.text,subject:t.subject,toolId,pageId,kind,format,fav:t.fav,fn:t.fn,codeFields:t.codeFields,cell:Number.isInteger(raster[id])?raster[id]:null,usedAt:Number(use[id])||0}));
  }));
  st.templates=tpls;
  /* tables: tabellen/<template file name>[.prompt].<csv|json|xml>; the chosen format wins if several exist */
  const bases=tplBases(st),pref=st.prefs.tableFormat||"csv";
  st.templates.forEach(p=>{
    const base=`tabellen/${bases.get(p.id).split("/")[1]}${p.kind==="prompt"?".prompt":""}`;
    const cand=["csv","json","xml"].map(x=>files.find(f=>f.path===`${base}.${x}`)).filter(Boolean).sort((a,b)=>(b.path.endsWith("."+pref))-(a.path.endsWith("."+pref)));
    if(!cand.length)return;
    try{p.rows=parseTableText(cand[0].content,cand[0].path.split(".").pop());if(cand.length>1)dirty=true;}catch(e){warns.push(cand[0].path);keep.push(cand[0].path);}
  });
  const plan=filesToPlan(files,warns,keep);st.tasks=plan.tasks;st.notes=plan.notes;st.absences=plan.absences;if(plan.dirty)dirty=true;
  /* Rosetta: ablaeufe/*.json (flows), auftraege/*.json (prepared starts from the MCP server) */
  const flows=[],orders=[];
  inDir("ablaeufe",".json").forEach(f=>{try{const o=JSON.parse(f.content);const fl=normFlow(o);if(!fl)throw 0;if(!o.id)dirty=true;fl.usedAt=Number(use[fl.id])||0;flows.push(fl);}catch(e){warns.push(f.path);keep.push(f.path);}});
  inDir("auftraege",".json").forEach(f=>{try{const o=JSON.parse(f.content);const x=normOrders([o]);if(!x.length)throw 0;orders.push(x[0]);}catch(e){warns.push(f.path);keep.push(f.path);}});
  st.flows=flows;st.orders=orders;
  const props=[];inDir("vorschlaege",".json").forEach(f=>{try{const x=normProposals([JSON.parse(f.content)]);if(!x.length)throw 0;props.push(x[0]);}catch(e){warns.push(f.path);keep.push(f.path);}});
  st.proposals=props;
  {const k=json("einstellungen/ki-zugriff.json");if(k){st.prefs.kiTasks=k.aufgaben===true;st.prefs.kiNotes=k.protokolle===true;}else dirty=true;}
  /* Rosetta: einstellungen/anhaenge.json lists which file in anhaenge/ belongs to which tool, flow, template or prompt */
  {const a=json("einstellungen/anhaenge.json");st.attachments=a?normAttachments(a.anhaenge||a):[];}
  {const k=json("einstellungen/ki-modelle.json");if(k)st.prefs.ai=normAi({on:k.an===true,anthropicModel:(k.anthropic||{}).modell,localUrl:(k.lokal||{}).adresse,localModel:(k.lokal||{}).modell,chatCloud:(k.chat||{}).anthropic===true,plan:(k.chat||{}).plan!==false,protect:k.schutzliste,cats:(k.schutz||{}).kategorien,vars:(k.schutz||{}).variablen,sensitive:(k.schutz||{}).stichworte,mcp:(k.schutz||{}).mcp!==false&&k.mcp_pseudonym!==false,tabs:k.tabs});else dirty=true;}
  {const r=json("einstellungen/laeufe.json");st.runs=r?normRuns(r.laeufe||r):[];}
  {const r=json("einstellungen/standards.json");st.standards=r?normStandards(r.standards||r):[];}
  {const r=onbFromJson(json("einstellungen/start.json"));st.prefs.onb=r||normOnb(null);if(!r)dirty=true;}
  {const r=json("einstellungen/team.json");st.prefs.team=teamFromJson(r)||normTeam(null);st.prefs.teamFirstPick=r&&Array.isArray(r.erste_woche_auswahl)?r.erste_woche_auswahl.map(String):[];st.prefs.teamMembers=normMembers(r&&r.mitglieder);}
  {const r=json("einstellungen/team-schluessel.json");st.prefs.teamKey=r&&r.schluessel&&r.schluessel.d?r.schluessel:null;}
  {const r=json("einstellungen/team-stand.json");st.prefs.teamCache=r&&r.stand&&Array.isArray(r.stand.files)?r.stand:null;}
  const seededBefore=st.prefs.seeds.includes(PROTOCOL_SEED)&&st.prefs.seeds.includes(FLOW_SEED),enBefore=st.prefs.seeds.includes(START_EN_SEED);
  const out=normalize(st);
  if(!seededBefore||enBefore!==out.prefs.seeds.includes(START_EN_SEED))dirty=true;
  return {state:out,dirty,warns,keep};
}

/* ===== Calendar weeks, tasks, notes (protocols, handovers) and absences with substitutes ===== */
function isoWeekOf(d){const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));const day=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-day);const y=t.getUTCFullYear();return {y,w:Math.ceil(((t-Date.UTC(y,0,1))/86400000+1)/7)};}
const weekKey=d=>{const o=isoWeekOf(d);return `${o.y}-W${String(o.w).padStart(2,"0")}`;};
const isWeekKey=k=>/^\d{4}-W\d{2}$/.test(String(k||""));
function weekMonday(key){const m=/^(\d{4})-W(\d{2})$/.exec(key);if(!m)return null;const y=+m[1],w=+m[2],jan4=new Date(y,0,4),day=jan4.getDay()||7;return new Date(y,0,4-day+1+(w-1)*7);}
function shiftWeek(key,n){const m=weekMonday(key);m.setDate(m.getDate()+7*n);return weekKey(m);}
const weekNum=key=>Number(String(key).slice(6));
const dm=d=>`${String(d.getDate()).padStart(2,"0")}.${String(d.getMonth()+1).padStart(2,"0")}.`;
function weekRange(key){const m=weekMonday(key),s=new Date(m);s.setDate(m.getDate()+6);return `${dm(m)}–${dm(s)}${s.getFullYear()}`;}
const isIsoDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""));
const isoToDate=v=>{const [y,m,d]=String(v).split("-").map(Number);return new Date(y,m-1,d);};
const NOTE_KINDS={protokoll:"Besprechungsnotiz",uebergabe:"Übergabe",notiz:"Notiz"};
function normTasks(a){return Array.isArray(a)?a.filter(t=>t&&String(t.text||"").trim()).map(t=>({id:String(t.id||uid()),text:String(t.text).replace(/\s*\n\s*/g," ").replace(/<!--/g,"< !--").replace(/-->/g,"-- >").trim(),week:isWeekKey(t.week)?t.week:weekKey(new Date()),done:!!t.done,doneAt:Number(t.doneAt)||0,flowId:/^[\w.-]{1,80}$/.test(String(t.flowId||""))?String(t.flowId):""})):[];}
function normNotes(a){return Array.isArray(a)?a.filter(n=>n&&(String(n.title||"").trim()||String(n.text||"").trim())).map(n=>({id:String(n.id||uid()),kind:NOTE_KINDS[n.kind]?n.kind:"notiz",title:String(n.title||"").trim()||"Ohne Titel",date:isIsoDay(n.date)?n.date:iso(new Date()),text:String(n.text||""),absenceId:String(n.absenceId||""),flowId:String(n.flowId||""),vals:normVals(n.vals)})):[];}
/* field values of a note ({{Feld}} in its text), kept so the note stays fillable like a template */
function normVals(v){const o={};if(v&&typeof v==="object")Object.keys(v).sort().forEach(k=>{const s=String(v[k]??"");if(k&&s.trim())o[String(k)]=s;});return o;}
const notePseudo=n=>({kind:"protokoll",text:String(n.text||""),subject:"",codeFields:false});
const noteFields=n=>tplFields(notePseudo(n));
/* finished text of a note; dash=true writes "–" for empty fields (copy, mail, export) */
function noteOutput(st,n,dash){const vals={};noteFields(n).forEach(f=>{const v=String((n.vals||{})[f.key]||"").trim();vals[f.key]=v?n.vals[f.key]:(dash?"–":"");});return tplOutput(st,notePseudo(n),vals).text;}
function normAbsences(a){return Array.isArray(a)?a.filter(x=>x&&isIsoDay(x.from)).map(x=>{let from=x.from,to=isIsoDay(x.to)?x.to:x.from;if(to<from)[from,to]=[to,from];
  return {id:String(x.id||uid()),reason:String(x.reason||"Urlaub").trim()||"Urlaub",from,to,reps:Array.isArray(x.reps)?x.reps.filter(r=>r&&String(r.name||"").trim()).map(r=>({name:String(r.name).trim(),contact:String(r.contact||"").trim(),scope:String(r.scope||"").trim()})):[]};}):[];}

/* files: aufgaben/2026-KW44.md (readable checklist), protokolle/<date>_<title>.md, abwesenheiten/<from>_<to>.json */
function frontMatter(md){
  md=String(md||"").replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");const meta={};let body=md;
  if(md.startsWith("---\n")){const end=md.indexOf("\n---",4);if(end>=0){md.slice(4,end).split("\n").forEach(l=>{const i=l.indexOf(":");if(i<1)return;const k=l.slice(0,i).trim().toLowerCase();let v=l.slice(i+1).trim();if(/^".*"$/.test(v)){try{v=JSON.parse(v);}catch(x){v=v.slice(1,-1);}}meta[k]=v;});body=md.slice(end+4).replace(/^[^\n]*\n/,"");}}
  return {meta,body};
}
function tasksToMd(key,list){
  return ["---",`kalenderwoche: "${key}"`,"---",`# KW ${weekNum(key)} · ${weekRange(key)}`,""].concat(list.map(t=>`- [${t.done?"x":" "}] ${t.text} <!-- id:${t.id}${t.flowId?` ablauf:${t.flowId}`:""}${t.done&&t.doneAt?` erledigt:${new Date(t.doneAt).toISOString()}`:""} -->`)).join("\n")+"\n";
}
function mdToTasks(md,fileName){
  const {meta,body}=frontMatter(md),fm=/(\d{4})-KW(\d{2})/i.exec(String(fileName||""));
  const key=isWeekKey(meta.kalenderwoche)?meta.kalenderwoche:fm?`${fm[1]}-W${fm[2]}`:"";if(!key)return null;
  const out=[];
  body.split("\n").forEach(l=>{const m=/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/.exec(l);if(!m)return;
    const c=/<!--\s*(id:[\s\S]*?)-->/.exec(m[2]),text=m[2].replace(/<!--[\s\S]*?-->/g,"").trim();if(!text)return;
    const kv={};if(c)c[1].trim().split(/\s+/).forEach(x=>{const i=x.indexOf(":");if(i>0)kv[x.slice(0,i)]=x.slice(i+1);});
    out.push({id:kv.id||"",text,week:key,done:m[1]!==" ",doneAt:kv.erledigt?Date.parse(kv.erledigt)||0:0,flowId:kv.ablauf||""});});
  return out;
}
function noteToMd(n){
  const vals=n.vals&&Object.keys(n.vals).length?[`werte: ${JSON.stringify(n.vals)}`]:[];
  return ["---",`id: ${JSON.stringify(n.id)}`,`titel: ${JSON.stringify(n.title)}`,`art: ${n.kind}`,`datum: "${n.date}"`].concat(n.absenceId?[`abwesenheit_id: ${JSON.stringify(n.absenceId)}`]:[]).concat(n.flowId?[`ablauf_id: ${JSON.stringify(n.flowId)}`]:[]).concat(vals).concat(["---",""]).join("\n")+n.text+(n.text.endsWith("\n")?"":"\n");
}
function mdToNote(md,fileName){
  const {meta,body}=frontMatter(md),h=/^#\s+(.+)$/m.exec(body);
  return {id:String(meta.id||""),title:String(meta.titel||meta.title||(h&&h[1])||String(fileName||"Notiz").replace(/\.md$/i,"")).trim(),kind:NOTE_KINDS[meta.art]?meta.art:"notiz",date:isIsoDay(meta.datum)?meta.datum:(/^(\d{4}-\d{2}-\d{2})/.exec(String(fileName||""))||[])[1]||iso(new Date()),text:body.replace(/\n$/,""),absenceId:String(meta.abwesenheit_id||""),flowId:String(meta.ablauf_id||""),vals:(()=>{try{return meta.werte?JSON.parse(meta.werte):{};}catch(x){return {};}})(),hasMeta:Object.keys(meta).length>0};
}
const absenceToJson=a=>JSON.stringify({id:a.id,grund:a.reason,von:a.from,bis:a.to,vertretungen:a.reps.map(r=>({name:r.name,kontakt:r.contact,zustaendig:r.scope}))},null,2)+"\n";
function planToFiles(st){
  const files=[],used=new Set(),name=(dir,base,id)=>{let n=`${dir}/${base}`;if(used.has(n.toLowerCase()))n+=`-${String(id).slice(-5)}`;used.add(n.toLowerCase());return n;};
  const weeks=new Map();st.tasks.forEach(t=>{if(!weeks.has(t.week))weeks.set(t.week,[]);weeks.get(t.week).push(t);});
  [...weeks.keys()].sort().forEach(k=>files.push({path:`aufgaben/${k.slice(0,4)}-KW${k.slice(6)}.md`,content:tasksToMd(k,weeks.get(k))}));
  st.notes.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).forEach(n=>files.push({path:name("protokolle",`${n.date}_${fileSafe(n.title)}`,n.id)+".md",content:noteToMd(n)}));
  st.absences.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).forEach(a=>files.push({path:name("abwesenheiten",`${a.from}_${a.to}`,a.id)+".json",content:absenceToJson(a)}));
  return files;
}
function filesToPlan(files,warns,keep){
  let dirty=false;const tasks=[],notes=[],absences=[],seen=new Set();
  files.filter(f=>f.path.startsWith("aufgaben/")&&/\.md$/i.test(f.path)).sort((a,b)=>a.path.localeCompare(b.path)).forEach(f=>{
    const list=mdToTasks(f.content,f.path.split("/").pop());if(!list){warns.push(f.path);keep.push(f.path);return;}
    list.forEach(t=>{if(!t.id||seen.has(t.id)){t.id=uid();dirty=true;}seen.add(t.id);tasks.push(t);});});
  files.filter(f=>f.path.startsWith("protokolle/")&&/\.md$/i.test(f.path)).forEach(f=>{const n=mdToNote(f.content,f.path.split("/").pop());if(!n.id||seen.has(n.id)){n.id=uid();dirty=true;}if(!n.hasMeta)dirty=true;seen.add(n.id);notes.push(n);});
  files.filter(f=>f.path.startsWith("abwesenheiten/")&&/\.json$/i.test(f.path)).forEach(f=>{try{const o=JSON.parse(f.content);if(!o||!isIsoDay(o.von))throw 0;
    absences.push({id:String(o.id||uid()),reason:o.grund,from:o.von,to:o.bis,reps:(o.vertretungen||[]).map(r=>({name:r.name,contact:r.kontakt,scope:r.zustaendig}))});if(!o.id)dirty=true;}catch(x){warns.push(f.path);keep.push(f.path);}});
  return {tasks:normTasks(tasks),notes:normNotes(notes),absences:normAbsences(absences),dirty};
}

/*@@ABLAUF_KERN@@*/
/* qrcode-generator 1.4.4, (c) Kazuhiko Arase, MIT license */
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();


const $=s=>document.querySelector(s);
/* shown under Speichern und Einstellungen, so you can see which file is actually loaded */
const COCKPIT_VERSION="2027-01-01.1";
/* Name des Release nach dem Schema JJJJVx.y. Dieses Release trägt technisch noch einmal eine Datumsversion, damit installierte
   Apps das Update annehmen; ab dem nächsten Release steht der Name selbst in COCKPIT_VERSION, dann bleibt ROSETTA_NAME leer. */
const ROSETTA_NAME="2027V0.35";
const VERSION_ANZEIGE=ROSETTA_NAME&&ROSETTA_NAME!==COCKPIT_VERSION?`${ROSETTA_NAME} (${COCKPIT_VERSION})`:COCKPIT_VERSION;
/* Desktop app: the page runs inside the Rosetta app, which keeps everything as files in a data folder */
const APP=!!(window.__COCKPIT_APP&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.cockpitApp);
function appPost(o){try{window.webkit.messageHandlers.cockpitApp.postMessage(o);}catch(e){}}
/* the desktop app tells which system it runs on (macOS or Linux); wording follows */
const APP_OS=!APP?"":window.__COCKPIT_APP.platform==="linux"?"linux":window.__COCKPIT_APP.platform==="windows"?"windows":"mac";
const PLAN_OK=!APP||(Array.isArray(window.__COCKPIT_APP.folders)&&window.__COCKPIT_APP.folders.includes("aufgaben"));
const isMac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const ICON_APP='<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
const ICON_DOTS='<svg class="i" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>';
const ICON_STAR='<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
const ICON_COPY='<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const ICON_UP='<svg viewBox="0 0 24 24"><path d="M4 20h16"/><path d="M12 16V4"/><path d="m6 10 6-6 6 6"/></svg>';
const ICON_DEL='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICON_CLOCK='<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
async function copyText(text){
  if(APP){appPost({type:"copy",text:String(text)});return true;}
  try{await navigator.clipboard.writeText(text);return true;}catch(e){}
  try{const ta=document.createElement("textarea");ta.value=text;ta.style.position="fixed";ta.style.opacity="0";(document.querySelector("dialog[open]")||document.body).appendChild(ta);ta.select();const ok=document.execCommand("copy");ta.remove();return ok;}catch(e){return false;}
}
/* Tools and websites open inside Rosetta (a tab in the app window) unless switched off in the settings;
   in the browser each site gets one reusable browser tab instead of a new one per click */
const APP_FEATURES=APP&&Array.isArray(window.__COCKPIT_APP.features)?window.__COCKPIT_APP.features:[];
const APP_TABS=APP_FEATURES.includes("tabs");
const siteOf=u=>{try{return new URL(u).host.toLowerCase();}catch(e){return "";}};
function openUrl(u,title){u=safeUrl(u);if(!u)return;
  const web=/^https?:/i.test(u),inside=state.prefs.inTabs!==false;
  if(web&&inside&&APP_TABS){appPost({type:"tab",url:u,title:title||""});return;}
  if(APP){appPost({type:"open",url:u});return;}
  if(web&&inside){const w=window.open(u,"rosetta-"+siteOf(u).replace(/[^a-z0-9]+/g,"-"));if(w){try{w.opener=null;}catch(e){}return;}}
  window.open(u,"_blank","noopener");}
/* every web link in Rosetta (tool keys, buttons, sub pages) goes through openUrl */
document.addEventListener("click",e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest("a[href]");if(!a||a.hasAttribute("download"))return;
  const href=a.getAttribute("href")||"";if(!/^https?:/i.test(href))return;
  e.preventDefault();openUrl(href,a.dataset.title||a.textContent.trim().slice(0,40));
},true);
async function downloadFile(name,data,type){
  if(APP){
    if(data instanceof Blob){const b64=await new Promise(res=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]||"");r.readAsDataURL(data);});appPost({type:"download",name,base64:b64});}
    else appPost({type:"download",name,text:String(data)});
    return true;
  }
  try{const dl=window.claude&&typeof window.claude.use==="function"?await window.claude.use("downloads"):null;if(dl){await dl.save({filename:name,data});return true;}}catch(e){if(e&&e.code==="declined")return false;}
  try{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);return true;}
  catch(e){toast("Herunterladen geht hier nicht");return false;}
}

/* ---------- State ---------- */
const LS_KEY="cockpit.v1";
function loadLocal(){try{const r=localStorage.getItem(LS_KEY);return r?normalize(JSON.parse(r)):null;}catch(e){return null;}}
const lacksSeed=raw=>!!raw&&!(raw.prefs&&Array.isArray(raw.prefs.seeds)&&raw.prefs.seeds.includes(PROTOCOL_SEED));
function readEmbedded(){try{const el=document.getElementById("cockpit-data");const t=el&&el.textContent.trim();if(!t||t==="null")return null;return normalize(JSON.parse(t));}catch(e){return null;}}
function saveLocal(){try{localStorage.setItem(LS_KEY,JSON.stringify(state));}catch(e){}}
let appInit=APP?filesToState(window.__COCKPIT_APP.files):null,appKeep=appInit?appInit.keep:[];
let state=APP?appInit.state:(()=>{const a=loadLocal(),b=readEmbedded();if(a&&b)return b.updatedAt>a.updatedAt?b:a;return a||b||defaults();})();
const toolById=id=>state.tools.find(t=>t.id===id);
const tplById=id=>state.templates.find(p=>p.id===id);
function persist(){state.updatedAt=Date.now();if(!state.prefs.since)state.prefs.since=state.updatedAt;if(APP){scheduleApp();return;}if(FOLDER()){saveLocal();scheduleFolder();return;}saveLocal();scheduleRemote();scheduleFile();scheduleHud();scheduleTables();}
function commit(){persist();render();}
/* ---------- App: save as files ---------- */
let appTimer=null,appArchive=[];
function scheduleApp(){saveState="pending";renderSyncPill();clearTimeout(appTimer);appTimer=setTimeout(flushApp,350);}
function flushApp(){clearTimeout(appTimer);appTimer=null;appPost({type:"save",plan:{files:stateToFiles(state),archive:appArchive.splice(0),keep:appKeep}});}
window.__appSaved=(ok,msg)=>{saveState=ok?"saved":"error";if(ok)lastSavedAt=Date.now();else toast("Speichern im Datenordner fehlgeschlagen. "+(msg||""));renderSync();};
window.__appToast=m=>toast(String(m||""));

/* ---------- Data folder in the browser (Windows, Chrome/Edge): the same folder structure as the Mac app ---------- */
const FOLDER_DIRS=["tools","vorlagen","prompts","schnellzugriffe","einstellungen","tabellen","aufgaben","protokolle","abwesenheiten","ablaeufe","auftraege","vorschlaege"];
const FOLDER_EXT={tabellen:["csv","json","xml"],archiv:["md","csv","json","xml"]};
const folderExtOk=(d,n)=>(FOLDER_EXT[d]||["md","json"]).includes(String(n).split(".").pop().toLowerCase());
const DIR_PICK_OK=typeof window.showDirectoryPicker==="function"&&window.self===window.top&&!APP;
let dataDir=null,dataDirGranted=false,folderCache=new Map(),folderSig="",folderTimer=null,folderBusy=false,folderAgain=false,folderLastWrite=0,folderKeep=[];
const FOLDER=()=>!!(dataDir&&dataDirGranted);
const SYNC_KEY="cockpit.folderSync";
const folderSyncedAt=()=>{try{return Number(localStorage.getItem(SYNC_KEY))||0;}catch(e){return 0;}};
const setFolderSynced=t=>{try{localStorage.setItem(SYNC_KEY,String(t));}catch(e){}};
async function writeText(dir,name,content){const fh=await dir.getFileHandle(name,{create:true});const w=await fh.createWritable();await w.write(content);await w.close();}
async function folderReadAll(){
  const files=[];
  for(const d of FOLDER_DIRS){
    const h=await dataDir.getDirectoryHandle(d,{create:true});
    for await(const [name,entry] of h.entries()){
      if(entry.kind!=="file"||name.startsWith(".")||!folderExtOk(d,name))continue;
      const f=await entry.getFile();let text=await f.text();
      if(text.includes("\uFFFD")){try{text=new TextDecoder("windows-1252").decode(await f.arrayBuffer());}catch(x){}}
      files.push({path:`${d}/${name}`,content:text});
    }
  }
  return files;
}
async function folderSignature(){
  const parts=[];
  for(const d of FOLDER_DIRS){
    const h=await dataDir.getDirectoryHandle(d,{create:true});
    for await(const [name,entry] of h.entries()){if(entry.kind!=="file"||name.startsWith(".")||!folderExtOk(d,name))continue;const f=await entry.getFile();parts.push(`${d}/${name}|${f.lastModified}|${f.size}`);}
  }
  return parts.sort().join("\n");
}
function scheduleFolder(){if(!FOLDER())return;saveState="pending";renderSyncPill();clearTimeout(folderTimer);folderTimer=setTimeout(flushFolder,400);}
async function flushFolder(){
  clearTimeout(folderTimer);folderTimer=null;
  if(!FOLDER())return;
  if(folderBusy){folderAgain=true;return;}
  folderBusy=true;saveState="pending";renderSyncPill();
  try{
    const want=new Map(stateToFiles(state).map(f=>[f.path,f.content])),keep=new Set(folderKeep),archive=appArchive.splice(0);
    for(const d of FOLDER_DIRS){
      const h=await dataDir.getDirectoryHandle(d,{create:true});
      for(const [path,content] of want){if(!path.startsWith(d+"/")||folderCache.get(path)===content)continue;await writeText(h,path.slice(d.length+1),content);folderCache.set(path,content);}
      const names=[];for await(const [name,entry] of h.entries()){if(entry.kind==="file"&&!name.startsWith(".")&&folderExtOk(d,name))names.push(name);}
      /* files Rosetta no longer has are removed (templates were archived beforehand); files that appeared since the last read, e.g. drafts from the MCP server, stay */
      for(const name of names){const path=`${d}/${name}`;if(!want.has(path)&&!keep.has(path)&&folderCache.has(path)){try{await h.removeEntry(name);}catch(e){}folderCache.delete(path);}}
    }
    if(archive.length){const h=await dataDir.getDirectoryHandle("archiv",{create:true});for(const x of archive)await writeText(h,x.path.replace(/^archiv\//,""),x.content);}
    folderLastWrite=Date.now();folderSig=await folderSignature();setFolderSynced(state.updatedAt);
    saveState="saved";lastSavedAt=Date.now();
  }catch(e){
    saveState="error";
    if(e&&(e.name==="NotAllowedError"||e.name==="SecurityError")){dataDirGranted=false;toast("Der Zugriff auf den Datenordner ist pausiert. Bitte oben „Speicherung fortsetzen“ klicken.");}
    else toast("Speichern im Datenordner hat nicht geklappt.");
  }
  folderBusy=false;renderSync();
  if(folderAgain){folderAgain=false;flushFolder();}
}
async function folderLoad(){
  const files=await folderReadAll();folderCache=new Map(files.map(f=>[f.path,f.content]));
  if(!files.length){await flushFolder();return;}
  const r=filesToState(files);folderKeep=r.keep;state=r.state;state.updatedAt=Date.now();saveLocal();setFolderSynced(state.updatedAt);render();
  if(r.warns.length)toast(`Nicht lesbar und unverändert gelassen: ${r.warns.join(", ")}`);
  folderSig=await folderSignature();
  if(r.dirty)scheduleFolder();
}
/* changes made in the folder (editor, Excel, git) are picked up */
setInterval(async()=>{
  if(!FOLDER()||folderBusy||folderTimer||Date.now()-folderLastWrite<1500)return;
  try{
    const sig=await folderSignature();if(sig===folderSig)return;folderSig=sig;
    const files=await folderReadAll();folderCache=new Map(files.map(f=>[f.path,f.content]));
    const r=filesToState(files);folderKeep=r.keep;
    if(JSON.stringify(stateToFiles(r.state))===JSON.stringify(stateToFiles(state)))return;
    state=r.state;state.updatedAt=Date.now();saveLocal();setFolderSynced(state.updatedAt);render();toast("Änderungen aus dem Datenordner übernommen");
    if(r.dirty)scheduleFolder();
  }catch(e){if(e&&e.name==="NotAllowedError"){dataDirGranted=false;renderSync();}}
},3000);
async function connectDataDir(){
  try{
    const d=await window.showDirectoryPicker({mode:"readwrite",id:"cockpit-daten"});
    const names=[];for await(const [n] of d.entries())names.push(n);
    const isCockpit=names.some(n=>FOLDER_DIRS.includes(n)||n==="archiv"||n==="export");
    if(names.length&&!isCockpit&&!(await askConfirm(`Ordner „${d.name}“ verwenden?`,"Er enthält bereits andere Dateien. Rosetta legt darin seine Unterordner an und lässt alles andere unberührt.","Verwenden")))return;
    let hasData=false;
    if(isCockpit){for(const n of ["vorlagen","prompts","tools"]){try{const h=await d.getDirectoryHandle(n);for await(const _e of h.entries()){hasData=true;break;}}catch(x){}if(hasData)break;}}
    if(hasData&&state.updatedAt>0){
      if(!(await askConfirm("Im Ordner liegen schon Rosetta-Daten.","Sie werden geladen. Dein bisheriger Stand in diesem Browser wird vorher zur Sicherheit als Datei heruntergeladen.","Laden")))return;
      await downloadFile(`cockpit-sicherung-${iso(new Date())}.json`,JSON.stringify({cockpit:3,exportedAt:new Date().toISOString(),state},null,2),"application/json");
    }
    dataDir=d;dataDirGranted=true;await IDB.set("dataDir",d);
    await folderLoad();
    toast(`Datenordner „${d.name}“ verbunden. Jede Änderung wird dort als Datei gespeichert.`);
  }catch(e){if(e&&e.name!=="AbortError")toast("Der Ordner konnte nicht verbunden werden");}
  renderSync();
}
async function resumeDataDir(){
  if(!dataDir)return;
  try{
    dataDirGranted=(await dataDir.requestPermission({mode:"readwrite"}))==="granted";
    if(dataDirGranted){
      /* edits made while the folder was paused are written; otherwise the folder wins */
      if(state.updatedAt>folderSyncedAt()){folderCache=new Map();await flushFolder();}else await folderLoad();
      toast("Datenordner wieder verbunden");
    }
  }catch(e){}
  renderSync();
}
async function disconnectDataDir(){dataDir=null;dataDirGranted=false;await IDB.del("dataDir");renderSync();toast("Datenordner getrennt. Rosetta speichert wieder im Browser.");}
async function initDataDir(){
  if(!DIR_PICK_OK)return;
  const d=await IDB.get("dataDir");if(!d){renderSync();return;}
  dataDir=d;
  try{dataDirGranted=(await d.queryPermission({mode:"readwrite"}))==="granted";}catch(e){dataDirGranted=false;}
  if(dataDirGranted){try{if(state.updatedAt>folderSyncedAt()){await flushFolder();}else await folderLoad();autoPurge();}catch(e){}}
  renderSync();
}
/* files changed outside the app (text editor, git pull): take them over */
window.__appFiles=files=>{
  const r=filesToState(files);appKeep=r.keep;
  if(JSON.stringify(stateToFiles(r.state))===JSON.stringify(stateToFiles(state)))return;
  state=r.state;teamOverlay(state);render();toast("Änderungen aus dem Datenordner übernommen");
  if(r.warns.length)toast(`Nicht lesbar und unverändert gelassen: ${r.warns.join(", ")}`);
  if(r.dirty)scheduleApp();
};

/* ---------- Account sync (published page) ---------- */
let docRef=null,verCol=null,syncMode="local",syncReady=false,writeTimer=null,writing=false,pendingWrite=false;
let sizeWarned=false,saveState="idle",lastSavedAt=0,retryDelay=0,retryTimer=null,lastVersionAt=0;
function scheduleRemote(){if(!docRef)return;saveState="pending";clearTimeout(writeTimer);writeTimer=setTimeout(flushRemote,600);renderSyncPill();}
async function flushRemote(){
  if(!docRef)return;
  clearTimeout(writeTimer);writeTimer=null;clearTimeout(retryTimer);
  if(writing){pendingWrite=true;return;}
  writing=true;saveState="pending";renderSyncPill();
  const stamp=state.updatedAt;
  if(!sizeWarned&&JSON.stringify(state).length>230000){sizeWarned=true;toast("Der Baukasten wird groß. Sehr große Tabellen besser herunterladen und hier ausdünnen, damit das Speichern im Konto sicher klappt.");}
  try{
    await docRef.set({state:clone(state),updatedAt:stamp});
    retryDelay=0;lastSavedAt=Date.now();saveState=state.updatedAt===stamp?"saved":"pending";
    snapshot("Automatisch",false);
  }catch(e){
    const code=e&&e.code;saveState="error";
    if(code==="quota_exceeded")toast("Der Speicher im Konto ist voll. Bitte alte Vorlagen löschen.");
    /* keep trying: nothing is dropped, the latest state is written as soon as the connection is back */
    retryDelay=Math.min(30000,retryDelay?retryDelay*2:2000);
    retryTimer=setTimeout(flushRemote,retryDelay);
  }
  writing=false;renderSync();
  if(pendingWrite){pendingWrite=false;flushRemote();}
}
/* Version history in the account: one snapshot at most every 10 minutes, plus one before every risky step */
async function snapshot(label,force){
  if(!verCol)return;
  const now=Date.now();if(!force&&now-lastVersionAt<10*60000)return;
  lastVersionAt=now;
  const data={at:now,label:label||"Automatisch",count:state.templates.length,state:clone(state)};
  try{await verCol.doc(String(now)).set(data);pruneVersions();}catch(e){}
}
async function pruneVersions(){try{const s=await verCol.orderBy("at","desc").get();for(const d of s.docs.slice(30)){await verCol.doc(d.id).delete();}}catch(e){}}
async function initSync(){
  if(APP||!window.claude||typeof window.claude.use!=="function"){syncReady=true;renderSync();return;}
  try{
    const [db,user]=await Promise.all([window.claude.use("db"),window.claude.use("user")]);
    if(!db||!user){syncReady=true;renderSync();return;}
    const id=await user.id();if(!id){syncReady=true;renderSync();return;}
    const ref=db.doc("data/users/"+id+"/cockpit");
    const snap=await ref.get();
    docRef=ref;syncMode="cloud";verCol=ref.collection("versions");
    try{const v=await verCol.orderBy("at","desc").limit(1).get();lastVersionAt=v.docs.length?Number(v.docs[0].data().at)||0:0;}catch(e){}
    if(snap.exists){
      const r=snap.data(),ts=Number(r&&r.updatedAt)||0;
      if(r&&r.state&&ts>0&&ts>=state.updatedAt){state=normalize(clone(r.state));saveLocal();saveState="saved";lastSavedAt=ts;render();if(lacksSeed(r.state))scheduleRemote();}
      else if(state.updatedAt>0)flushRemote();
    }else if(state.updatedAt>0)flushRemote();
    ref.onSnapshot(s=>{
      if(!s.exists||s.metadata.hasPendingWrites)return;
      const r=s.data(),ts=Number(r&&r.updatedAt)||0;
      if(r&&r.state&&ts>state.updatedAt){state=normalize(clone(r.state));saveLocal();render();}
    },()=>{});
    syncReady=true;renderSync();
  }catch(e){docRef=null;syncMode="local";syncReady=true;renderSync();}
}

/* ---------- Saving into this HTML file (local use, Chrome/Edge) ---------- */
const FS_OK=typeof window.showSaveFilePicker==="function"&&window.self===window.top;
let fileHandle=null,fileGranted=false,fileSavedAt=0,fileTimer=null,fileWriting=false,fileAgain=false;
const IDB={
  open(){return new Promise((res,rej)=>{const r=indexedDB.open("cockpit",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});},
  async get(k){try{const db=await this.open();return await new Promise(res=>{const q=db.transaction("kv").objectStore("kv").get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined);});}catch(e){return undefined;}},
  async set(k,v){try{const db=await this.open();await new Promise(res=>{const tx=db.transaction("kv","readwrite");tx.objectStore("kv").put(v,k);tx.oncomplete=res;tx.onerror=res;});}catch(e){}},
  async del(k){try{const db=await this.open();await new Promise(res=>{const tx=db.transaction("kv","readwrite");tx.objectStore("kv").delete(k);tx.oncomplete=res;tx.onerror=res;});}catch(e){}}
};
function buildHtml(){
  const doc=new DOMParser().parseFromString(PRISTINE,"text/html");
  doc.querySelectorAll("script:not([data-cockpit])").forEach(s=>s.remove());
  doc.querySelectorAll("meta[http-equiv]:not(#cockpit-csp)").forEach(m=>m.remove());
  /* saved copies always carry the rule that forbids any network access */
  if(!doc.getElementById("cockpit-csp")){const m=doc.createElement("meta");m.id="cockpit-csp";m.httpEquiv="Content-Security-Policy";m.content=OFFLINE_CSP;doc.head.insertBefore(m,doc.head.firstChild.nextSibling);}
  doc.getElementById("cockpit-data").textContent=JSON.stringify(state).replace(/</g,"\\u003c");
  return "<!doctype html>\n"+doc.documentElement.outerHTML;
}
function scheduleFile(){if(!fileHandle||!fileGranted)return;clearTimeout(fileTimer);fileTimer=setTimeout(writeFile,700);}
async function writeFile(){
  if(!fileHandle||!fileGranted)return;
  if(fileWriting){fileAgain=true;return;}
  fileWriting=true;
  try{const w=await fileHandle.createWritable();await w.write(buildHtml());await w.close();fileSavedAt=Date.now();}
  catch(e){fileGranted=false;toast("Speichern in die Datei hat nicht geklappt. Bitte erneut bestätigen.");}
  fileWriting=false;renderSync();
  if(fileAgain){fileAgain=false;writeFile();}
}
async function connectFile(){
  try{
    const h=await window.showSaveFilePicker({suggestedName:"cockpit.html",types:[{description:"HTML-Datei",accept:{"text/html":[".html",".htm"]}}]});
    fileHandle=h;fileGranted=true;await IDB.set("fileHandle",h);
    if(!state.updatedAt)state.updatedAt=Date.now();
    await writeFile();toast("Mit Datei verbunden");
  }catch(e){if(e&&e.name!=="AbortError")toast("Die Datei konnte nicht verbunden werden");}
  renderSync();
}
async function resumeFile(){
  if(dataDir&&!dataDirGranted){await resumeDataDir();return;}
  try{
    if(fileHandle&&!fileGranted){fileGranted=(await fileHandle.requestPermission({mode:"readwrite"}))==="granted";if(fileGranted){await writeFile();toast("Speicherung läuft wieder");}}
    else if(hudHandle&&!hudGranted){await resumeHud();}
  }catch(e){}
  renderSync();
}
async function disconnectFile(){fileHandle=null;fileGranted=false;await IDB.del("fileHandle");renderSync();toast("Verbindung zur Datei gelöst");}
async function initFile(){
  if(!FS_OK)return;
  const h=await IDB.get("fileHandle");if(!h)return;
  fileHandle=h;
  try{fileGranted=(await h.queryPermission({mode:"readwrite"}))==="granted";}catch(e){fileGranted=false;}
  renderSync();
}
async function exportHtml(){
  if(await downloadFile("cockpit.html",buildHtml(),"text/html")){state.prefs.lastBackup=Date.now();commit();}
}

/* ---------- Desktop HUD file: both sides write their state into cockpit-hud.html ---------- */
let hudHandle=null,hudGranted=false,hudTimer=null,hudSavedAt=0,hudWriting=false,hudAgain=false,hudSeen=0;
const HUD_RE=/(<script id="cockpit-data" type="application\/json"[^>]*>)([\s\S]*?)(<\/script>)/;
function scheduleHud(){if(!hudHandle||!hudGranted)return;clearTimeout(hudTimer);hudTimer=setTimeout(writeHud,900);}
async function writeHud(){
  if(!hudHandle||!hudGranted)return;
  if(hudWriting){hudAgain=true;return;}
  hudWriting=true;
  try{
    const txt=await (await hudHandle.getFile()).text();
    if(!HUD_RE.test(txt)||txt.indexOf("Cockpit HUD")<0){toast("Diese Datei ist nicht das Cockpit HUD");hudHandle=null;hudGranted=false;await IDB.del("hudHandle");}
    else{const json=JSON.stringify(state).replace(/</g,"\\u003c");const out=txt.replace(HUD_RE,(m,a,b,c)=>a+json+c);const w=await hudHandle.createWritable();await w.write(out);await w.close();hudSavedAt=Date.now();try{hudSeen=(await hudHandle.getFile()).lastModified;}catch(x){}}
  }catch(e){hudGranted=false;}
  hudWriting=false;renderSync();
  if(hudAgain){hudAgain=false;writeHud();}
}
async function pollHud(){
  if(!hudHandle||!hudGranted||hudWriting)return;
  try{
    const f=await hudHandle.getFile();if(f.lastModified===hudSeen)return;hudSeen=f.lastModified;
    const m=HUD_RE.exec(await f.text());if(!m)return;const t=m[2].trim();if(!t||t==="null")return;
    const s=normalize(JSON.parse(t));if(s.updatedAt>state.updatedAt){state=s;saveLocal();scheduleRemote();scheduleFile();render();}
  }catch(e){}
}
setInterval(pollHud,2500);
async function connectHud(){
  try{
    const [h]=await window.showOpenFilePicker({types:[{description:"Cockpit HUD",accept:{"text/html":[".html",".htm"]}}]});
    if((await h.requestPermission({mode:"readwrite"}))!=="granted"){toast("Ohne Schreibrecht kann das HUD nicht versorgt werden");return;}
    hudHandle=h;hudGranted=true;await IDB.set("hudHandle",h);await writeHud();if(hudHandle)toast("Desktop-HUD wird versorgt");
  }catch(e){if(e&&e.name!=="AbortError")toast("Die HUD-Datei konnte nicht verbunden werden");}
  renderSync();
}
async function resumeHud(){if(!hudHandle)return;try{hudGranted=(await hudHandle.requestPermission({mode:"readwrite"}))==="granted";if(hudGranted){await writeHud();toast("Desktop-HUD wird wieder versorgt");}}catch(e){}renderSync();}
async function disconnectHud(){hudHandle=null;hudGranted=false;await IDB.del("hudHandle");renderSync();toast("Desktop-HUD getrennt");}
async function initHud(){if(!FS_OK)return;const h=await IDB.get("hudHandle");if(!h)return;hudHandle=h;try{hudGranted=(await h.queryPermission({mode:"readwrite"}))==="granted";}catch(e){hudGranted=false;}if(hudGranted)scheduleHud();renderSync();}

/* ---------- UI state ---------- */
let toolFilter="",quickEditing=false,query="",kindFilter="";
const kindOf=p=>p.kind||"text";

/* ---------- Render ---------- */
function applyTheme(){
  const t=state.prefs.theme;
  if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);else document.documentElement.removeAttribute("data-theme");
  document.querySelectorAll("[data-theme-set]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.themeSet===t)));
  const lg=window.RosettaI18n?RosettaI18n.lang:"de";document.querySelectorAll("[data-lang-set]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.langSet===lg)));
  document.querySelectorAll("[data-tabs-set]").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.tabsSet==="in")===(state.prefs.inTabs!==false))));
  document.querySelectorAll("[data-inv-set]").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.invSet==="an")===inventoryOn(state))));
  renderAi();
  if($("#pathsOn"))$("#pathsOn").checked=state.prefs.flowPaths!==false;
  if($("#kiTasks")){$("#kiTasks").checked=!!state.prefs.kiTasks;$("#kiNotes").checked=!!state.prefs.kiNotes;}
  {const h=$("#tabHint");if(h)h.textContent=APP_TABS?"In Rosetta: Jede Seite öffnet als Tab im Rosetta-Fenster. Anmeldungen bleiben gespeichert. Mail- und App-Links öffnen weiter im System.":APP?"Diese Rosetta-Version öffnet Seiten im Browser. Tabs im Fenster gibt es ab der neuen App (Linux, Mac).":"Im Browser: Rosetta nutzt je Tool einen festen Browser-Tab, statt ständig neue zu öffnen.";}
}
function toolStyle(t){return t?`--c:${esc(t.color)};--mono-ink:${inkFor(t.color)}`:"";}
const tplsOf=id=>state.templates.filter(p=>p.toolId===id);
function renderSummary(){
  const n=state.templates.length,f=state.templates.filter(p=>p.fav).length;
  const fl=(state.flows||[]).length;
  /* the line under the name says where the data is, not how many things exist */
  let sync="";try{sync=syncOpen()?dataHome().sync:"";}catch(e){}
  const el=$("#summary");el.textContent=sync?`Achtung: Der Datenordner wird mit ${sync} abgeglichen`:"Lokal auf diesem Rechner · sendet nichts ohne dein OK";
  el.classList.toggle("warn-line",!!sync);el.title=`${state.tools.length} Tools, ${fl} Abläufe, ${n} Vorlagen${f?`, ${f} Favoriten`:""}, ${state.quick.length} Schnellzugriffe`;
}
function renderKeys(){
  $("#keys").innerHTML=state.tools.map((t,i)=>{
    const n=tplsOf(t.id).length,web=safeUrl(t.web),app=safeUrl(t.app);
    const head=`<span class="mono" aria-hidden="true">${esc(monoText(t.name))}</span><span class="key-name">${esc(t.name)}${web?"":"<small>Adresse fehlt</small>"}</span>`;
    const openEl=web?`<a class="key-open" href="${esc(web)}" target="_blank" rel="noopener" draggable="false" data-title="${esc(t.name)}" title="${esc(t.name)} öffnen">${head}</a>`
      :`<button class="key-open" type="button" data-edit-tool="${esc(t.id)}" title="Adresse hinterlegen">${head}</button>`;
    return `<li class="key${toolFilter===t.id?" active":""}" style="${toolStyle(t)}" draggable="true" data-tool="${esc(t.id)}">${openEl}
      ${i<9?`<kbd class="key-num" aria-hidden="true">${i+1}</kbd>`:""}
      ${t.note?`<p class="key-note" title="${esc(t.note)}">${esc(t.note)}</p>`:""}
      <div class="key-foot">
        <button class="key-tasks" type="button" data-filter="${esc(t.id)}" aria-pressed="${toolFilter===t.id}" title="${n?`${n} Vorlage${n===1?"":"n"} zeigen`:"Keine Vorlagen"}" aria-label="${n?`${n} Vorlage${n===1?"":"n"} zeigen`:"Keine Vorlagen"}"><span class="lamp${n?" on":""}"></span><span class="kt-n">${n}</span></button>
        ${app?`<button class="key-mini key-app" type="button" data-app="${esc(t.id)}" title="${esc(t.name)}-App öffnen" aria-label="${esc(t.name)}-App öffnen">${ICON_APP}</button>`:""}
        <button class="key-mini" type="button" data-edit-tool="${esc(t.id)}" aria-label="${esc(t.name)} bearbeiten">${ICON_DOTS}</button>
      </div></li>`;
  }).join("")+`<li><button class="key-add" type="button" data-act="add-tool" style="width:100%">Tool hinzufügen</button></li>`;
}
const pageOf=p=>{const t=toolById(p.toolId);return t&&p.pageId?(t.pages||[]).find(x=>x.id===p.pageId)||null:null;};
/* where "copy and open" leads: the chosen sub page, otherwise the tool's start page */
const tplUrl=p=>{const t=toolById(p.toolId),pg=pageOf(p);return safeUrl(pg?pg.url:(t?t.web:""));};
const tplPlace=p=>{const t=toolById(p.toolId),pg=pageOf(p);return t?(pg?`${t.name} · ${pg.name}`:t.name):"Allgemein";};
function toolOptions(sel,withNone){return (withNone?`<option value="">Allgemein (ohne Tool)</option>`:"")+state.tools.map(t=>`<option value="${esc(t.id)}"${t.id===sel?" selected":""}>${esc(t.name)}</option>`).join("");}
function autoVals(p){const v={};tplFields(p).forEach(f=>{v[f.key]=autoVal(state,f);});return v;}
function firstLine(p){return (p.kind==="filename"?tplOutput(state,p,autoVals(p)).text:unprotect(fillText(protect(p.text,p.codeFields),{})).split("\n").map(x=>x.trim()).find(Boolean))||"";}
function cardHtml(p){
  const t=toolById(p.toolId),fs=tplFields(p),open=fs.filter(f=>!autoVal(state,f)).length,kl=kindLabel(p);
  return `<article class="tcard" style="${toolStyle(t)}">
    <button class="tcard-main" type="button" data-use="${esc(p.id)}"><b>${esc(p.title)}</b>
      <span class="tcard-sub"><span class="dot"></span><span>${esc(tplPlace(p)+(fs.length?`, ${fs.length} Feld${fs.length===1?"":"er"}`:""))}</span>${kl?`<span class="badge-kind ${esc(p.kind)}">${esc(kl)}</span>`:""}${p.rows.length?`<span class="badge-rows">${p.rows.length} Zeile${p.rows.length===1?"":"n"}</span>`:""}${linkBadges("vorlage",p.id)}</span>
      <span class="tcard-text">${esc(firstLine(p))}</span></button>
    <div class="tcard-acts">
      <button class="icon-mini star" type="button" data-fav="${esc(p.id)}" aria-pressed="${p.fav}" aria-label="${p.fav?"Aus Favoriten entfernen":"Zu Favoriten"}" title="${p.fav?"Aus Favoriten entfernen":"Zu Favoriten"}">${ICON_STAR}</button>
      <button class="icon-mini" type="button" data-quickcopy="${esc(p.id)}" aria-label="Direkt kopieren" title="${open?"Ausfüllen und kopieren":"Direkt kopieren"}">${ICON_COPY}</button>
    </div></article>`;
}
function groupHtml(title,iconHtml,list,extra){
  return list.length?`<div class="tgroup"><h3 class="tgroup-h">${iconHtml}${esc(title)} <span class="cnt">${list.length}</span>${extra||""}</h3><div class="tgrid">${list.map(cardHtml).join("")}</div></div>`:"";
}
function renderKindChips(){
  const kinds=new Set(state.templates.filter(p=>p.kind!=="prompt"&&p.kind!=="protokoll").map(kindOf)),el=$("#kindChips");
  if(kinds.size<2||area!=="tpl"){el.hidden=true;if(kinds.size<2)kindFilter="";return;}
  if(kindFilter&&!kinds.has(kindFilter))kindFilter="";
  const L={text:"Texte",prompt:"Prompts",filename:"Dateinamen"};
  el.hidden=false;
  el.innerHTML=`<button type="button" data-kind="" aria-pressed="${!kindFilter}">Alle</button>`+["text","filename"].filter(k=>kinds.has(k)).map(k=>`<button type="button" data-kind="${k}" aria-pressed="${kindFilter===k}">${L[k]}</button>`).join("");
}
function renderTemplates(){
  const el=$("#tplOverview");renderKindChips();
  let list=state.templates.filter(p=>p.kind!=="prompt"&&p.kind!=="protokoll"&&(!toolFilter||p.toolId===toolFilter)&&(!kindFilter||kindOf(p)===kindFilter));
  if(!state.templates.some(p=>p.kind!=="prompt"&&p.kind!=="protokoll")){
    el.innerHTML=`<div class="empty-big"><strong>Noch keine Vorlagen</strong>Lege deine erste Standardformulierung an oder importiere ein Paket aus dem Team.<div class="ser-actions"><button class="btn primary" type="button" data-act="add-tpl">Neue Vorlage</button><button class="btn" type="button" data-act="pkg">Paket importieren</button></div></div>`;return;
  }
  if(query){
    const w=normKey(query)?query.toLowerCase().split(/\s+/).filter(Boolean):[];
    const hits=list.filter(p=>{const t=toolById(p.toolId),hay=(p.title+" "+p.subject+" "+p.text+" "+(t?t.name:"")+" "+kindLabel(p)).toLowerCase();return w.every(x=>hay.includes(x));});
    el.innerHTML=hits.length?groupHtml("Treffer",`<span class="ico"><svg viewBox="0 0 24 24" style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>`,hits)
      :`<div class="empty-big"><strong>Nichts gefunden</strong>Keine Vorlage enthält „${esc(query)}“.</div>`;
    return;
  }
  let html="";
  const favs=list.filter(p=>p.fav);
  html+=groupHtml("Favoriten",`<span class="ico" style="color:var(--signal)">${ICON_STAR.replace("<svg",'<svg style="width:15px;height:15px;fill:currentColor"')}</span>`,favs);
  const recent=list.filter(p=>p.usedAt).sort((a,b)=>b.usedAt-a.usedAt).slice(0,4);
  if(!toolFilter)html+=groupHtml("Zuletzt genutzt",`<span class="ico">${ICON_CLOCK.replace('class="i"','style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2"')}</span>`,recent);
  state.tools.forEach(t=>{if(toolFilter&&t.id!==toolFilter)return;html+=groupHtml(t.name,`<span class="mono" style="${toolStyle(t)}" aria-hidden="true">${esc(monoText(t.name))}</span>`,list.filter(p=>p.toolId===t.id).sort((a,b)=>a.title.localeCompare(b.title,"de")));});
  if(!toolFilter)html+=groupHtml("Allgemein",`<span class="ico">${ICON_COPY.replace("<svg",'<svg style="width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2"')}</span>`,list.filter(p=>!p.toolId||!toolById(p.toolId)).sort((a,b)=>a.title.localeCompare(b.title,"de")));
  el.innerHTML=html||`<div class="empty-big"><strong>Noch keine Vorlagen für ${esc(toolById(toolFilter)?toolById(toolFilter).name:"dieses Tool")}</strong>Leg die erste an, sie wird diesem Tool zugeordnet.<div class="ser-actions"><button class="btn primary" type="button" data-act="add-tpl">Neue Vorlage</button></div></div>`;
}
function renderFilterBar(){
  const bar=$("#filterBar"),t=toolById(toolFilter);
  if(!t){bar.hidden=true;return;}
  bar.hidden=false;bar.style.setProperty("--c",t.color);
  $("#filterText").innerHTML=`Nur <b>${esc(t.name)}</b>: Abläufe, Vorlagen und Schnellzugriffe`;
}
function renderToolCard(){
  const el=$("#toolCard"),t=toolById(toolFilter);
  if(!t){el.hidden=true;return;}
  const web=safeUrl(t.web),app=safeUrl(t.app);
  el.hidden=false;el.setAttribute("style",toolStyle(t));
  el.innerHTML=`<h2 style="display:flex;align-items:center;gap:10px"><span class="mono" style="width:30px;height:30px;font-size:.8rem;border-radius:7px" aria-hidden="true">${esc(monoText(t.name))}</span>${esc(t.name)}</h2>
    <div class="side-actions">
      ${web?`<a class="btn small primary" href="${esc(web)}" target="_blank" rel="noopener">Im Browser öffnen</a>`:""}
      ${app?`<button class="btn small" type="button" data-app="${esc(t.id)}">App öffnen</button>`:""}
      <button class="btn small" type="button" data-edit-tool="${esc(t.id)}">Bearbeiten</button>
      ${web?`<button class="btn small" type="button" data-qr="${esc(web)}" data-qr-label="${esc(t.name)}">QR-Code</button>`:""}
    </div>${(t.pages||[]).filter(pg=>safeUrl(pg.url)).length?`<div class="tool-pages"><span class="hint" style="margin:0">Unterseiten</span>${t.pages.filter(pg=>safeUrl(pg.url)).map(pg=>`<a class="btn small" href="${esc(safeUrl(pg.url))}" target="_blank" rel="noopener">${esc(pg.name)}</a>`).join("")}</div>`:""}${t.note?`<div class="note">${esc(t.note)}</div>`:""}${toolStdHtml(t)}`;
}
function renderQuick(){
  const list=state.quick.filter(q=>!toolFilter||q.toolId===toolFilter),el=$("#quickPanel");
  el.classList.toggle("editing",quickEditing);
  const btns=list.map(q=>{
    const t=toolById(q.toolId),u=safeUrl(q.url),inner=`<span class="dot"></span><span class="l">${esc(q.label)}</span>`;
    return quickEditing||!u?`<button class="qbtn" type="button" data-edit-quick="${esc(q.id)}" style="${toolStyle(t)}" title="Bearbeiten">${inner}</button>`
      :`<a class="qbtn" href="${esc(u)}" target="_blank" rel="noopener" style="${toolStyle(t)}" title="${esc(u)}">${inner}</a>`;
  }).join("");
  el.innerHTML=`<div class="panel-head"><h2 id="quickH">Schnellzugriffe</h2><div class="acts">${state.quick.length?`<button class="btn small" type="button" data-act="quick-edit" aria-pressed="${quickEditing}">${quickEditing?"Fertig":"Bearbeiten"}</button>`:""}</div></div>
    ${quickEditing?`<p class="hint">Tippe auf einen Button, um ihn zu ändern oder zu löschen.</p>`:""}
    <div class="qgrid">${btns}<button class="qbtn add" type="button" data-act="add-quick">Button anlegen</button></div>
    ${list.length?"":`<p class="hint" style="margin:10px 0 0">Boards, Ordner, Kanäle oder Seiten, die du oft brauchst, als Button ablegen.</p>`}`;
}
function renderShortcuts(){
  $("#toolsHint").textContent=state.prefs.inTabs===false?"Klick öffnet das Tool im Browser":APP_TABS?"Klick öffnet das Tool hier in Rosetta":"Klick öffnet das Tool, je Tool ein Browser-Tab";
  $("#shortcuts").innerHTML=`<div><span>Tool öffnen</span><span><kbd>1</kbd> bis <kbd>9</kbd></span></div><div><span>Was möchtest du tun?</span><kbd>/</kbd></div><div><span>Neuer Ablauf</span><kbd>A</kbd></div><div><span>Neue Vorlage</span><kbd>N</kbd></div><div><span>Alles durchsuchen</span><kbd>${isMac?"⌘ K":"Strg K"}</kbd></div>`;
}
function saveInfo(){
  if(dataDir&&!APP){
    if(!dataDirGranted)return {lamp:"var(--alert)",short:"Ordner pausiert",title:"Speichern im Datenordner ist pausiert",text:"Der Browser braucht nach dem Neustart einmal deine Bestätigung. Bis dahin liegen Änderungen nur im Browser."};
    if(saveState==="error")return {lamp:"var(--alert)",short:"Nicht gespeichert",title:"Speichern im Datenordner fehlgeschlagen",text:"Prüfe, ob der Ordner noch existiert und beschreibbar ist."};
    if(saveState==="pending")return {lamp:"var(--signal)",short:"Speichert …",title:"Wird im Datenordner gespeichert",text:""};
    return {lamp:"var(--ok)",short:lastSavedAt?`Gespeichert ${fmtTime.format(lastSavedAt)}`:"Im Datenordner",title:`Als Dateien im Ordner „${dataDir.name}“ gespeichert`,text:"Jede Änderung wird sofort als Datei gespeichert. Auch wenn der Browser geleert wird, bleibt alles im Ordner. Gelöschte Vorlagen landen im Unterordner „archiv“."};
  }
  if(APP){
    if(saveState==="error")return {lamp:"var(--alert)",short:"Nicht gespeichert",title:"Speichern im Datenordner fehlgeschlagen",text:"Prüfe, ob der Ordner erreichbar ist und Schreibrechte bestehen."};
    if(saveState==="pending")return {lamp:"var(--signal)",short:"Speichert …",title:"Wird im Datenordner gespeichert",text:""};
    return {lamp:"var(--ok)",short:lastSavedAt?`Gespeichert ${fmtTime.format(lastSavedAt)}`:"Im Datenordner",title:"Als Dateien im Datenordner gespeichert",text:"Jede Änderung wird sofort als Datei gespeichert. Gelöschte Vorlagen landen im Ordner „archiv“."};
  }
  if(syncMode==="cloud"){
    if(saveState==="error")return {lamp:"var(--alert)",short:"Nicht gespeichert",title:"Speichern im Konto gerade nicht möglich",text:"Wahrscheinlich ist die Verbindung weg. Rosetta versucht es automatisch weiter. Lass die Seite offen, bis hier wieder „Gespeichert“ steht."};
    if(saveState==="pending")return {lamp:"var(--signal)",short:"Speichert …",title:"Wird im Konto gespeichert",text:"Deine letzte Änderung wird gerade gesichert."};
    return {lamp:"var(--ok)",short:lastSavedAt?`Gespeichert ${fmtTime.format(lastSavedAt)}`:"Im Konto gesichert",title:"Sicher in deinem Claude-Konto gespeichert",text:"Jede Änderung wird sofort im Konto gesichert. Auch wenn der Browser geleert wird, ist nach dem Anmelden alles wieder da. Nur du siehst diese Daten."};
  }
  if(fileHandle&&fileGranted)return {lamp:"var(--ok)",short:fileSavedAt?`In Datei ${fmtTime.format(fileSavedAt)}`:"In Datei",title:"Sicher in der HTML-Datei gespeichert",text:`Jede Änderung landet sofort in „${fileHandle.name}“. Auch wenn der Browser geleert wird, hat die Datei den aktuellen Stand.`};
  if(fileHandle)return {lamp:"var(--alert)",short:"Speichern pausiert",title:"Speichern in die Datei ist pausiert",text:"Der Browser braucht nach dem Neustart einmal deine Bestätigung. Bis dahin liegen Änderungen nur im Browser."};
  return {lamp:"var(--alert)",short:"Nur im Browser",title:"Nicht dauerhaft gesichert",text:"Änderungen liegen nur im Speicher dieses Browsers. Wird er geleert, sind sie weg. Aktiviere das Speichern in die Datei oder nutze den Online-Link."};
}
function renderSyncPill(){const i=saveInfo(),pill=$("#syncPill"),was=pill.dataset.short;pill.dataset.short=i.short;if(was==="Speichert …"&&i.short!==was&&saveState!=="error"&&window.RosettaFx)setTimeout(()=>RosettaFx.ping(),0);pill.innerHTML=`<span class="lamp on" style="--c:${i.lamp}"></span><span class="txt">${esc(i.short)}</span>`;}
function renderSync(){
  const i=saveInfo();renderSyncPill();
  $("#syncStatus").innerHTML=`<span class="lamp on" style="--c:${i.lamp}"></span><div><b>${esc(i.title)}</b><br><span class="hint" style="margin:0">${esc(i.text)}</span>${syncMode==="cloud"&&saveState==="error"?'<br><button class="btn small" type="button" id="retrySave" style="margin-top:6px">Jetzt erneut versuchen</button>':""}</div>`;
  $("#verBox").hidden=syncMode!=="cloud";
  $("#appBox").hidden=!APP;if(APP)$("#appPath").textContent=String(window.__COCKPIT_APP.dataDir||"");
  $("#resumeBanner").hidden=!((fileHandle&&!fileGranted)||(hudHandle&&!hudGranted)||(dataDir&&!dataDirGranted));
  $("#resumeText").textContent=dataDir&&!dataDirGranted?`Dein Datenordner „${dataDir.name}“ ist verbunden. Bestätige einmal, damit Rosetta wieder darin speichern darf.`:"Rosetta ist mit einer Datei verbunden. Bestätige einmal, damit Änderungen wieder direkt gespeichert werden.";
  const fb=$("#folderBox");fb.hidden=!DIR_PICK_OK||syncMode==="cloud";
  $("#folderConnect").hidden=!!dataDir;$("#folderResume").hidden=!(dataDir&&!dataDirGranted);$("#folderDisconnect").hidden=!dataDir;
  $("#folderState").textContent=dataDir?(dataDirGranted?`Verbunden mit „${dataDir.name}“. Vorlagen, Prompts, Tools, Schnellzugriffe und Tabellen liegen dort als Dateien, gelöschte Vorlagen im Unterordner „archiv“.`:`„${dataDir.name}“ ist pausiert. Einmal „Speicherung fortsetzen“ klicken.`):"";
  const wish=decodeURIComponent((location.hash.match(/daten=([^&]+)/)||[])[1]||"");
  $("#folderWelcome").hidden=!DIR_PICK_OK||!!dataDir||!wish;
  if(wish)$("#folderWelcomeText").textContent=`Willkommen bei Rosetta! Verbinde einmal deinen Datenordner, dann wird jede Änderung dort als Datei gespeichert: ${wish}`;
  const box=$("#fileBox");
  if(syncMode==="cloud"||APP||dataDir)box.hidden=true;
  else{
    box.hidden=false;
    $("#fileHint").textContent=FS_OK?"Wähle einmal genau die HTML-Datei, die du gerade geöffnet hast, und überschreibe sie. Danach landet jede Änderung sofort darin.":"Dein Browser kann nicht direkt in Dateien schreiben. In Chrome oder Edge geht das. Alternativ unten als HTML herunterladen.";
    $("#fileConnect").hidden=!FS_OK||!!fileHandle;$("#fileDisconnect").hidden=!fileHandle;
  }
  const hb=$("#hudBox");hb.hidden=!FS_OK||syncMode==="cloud"||APP;
  $("#hudConnect").hidden=!!hudHandle;$("#hudDisconnect").hidden=!hudHandle;$("#hudResume").hidden=!(hudHandle&&!hudGranted);
  $("#hudState").textContent=hudHandle?(hudGranted?`Verbunden mit „${hudHandle.name}“${hudSavedAt?`, zuletzt um ${fmtTime.format(hudSavedAt)} Uhr`:""}.`:"Pausiert. Einmal „Weiter versorgen“ klicken."):"";
  renderBackup();
  if($("#setDlg").open)renderPrivacy();
}
function renderBackup(){
  /* local-only data is at risk: warn after the first change, until saving to the file is switched on */
  const p=state.prefs,localOnly=!APP&&!FOLDER()&&!dataDir&&syncReady&&syncMode!=="cloud"&&!(fileHandle&&fileGranted);
  const need=localOnly&&state.updatedAt>0&&state.updatedAt>(p.lastBackup||0)&&Date.now()-(p.backupSnooze||0)>20*3600000;
  $("#backupBanner").hidden=!need;
  $("#backupConnect").hidden=!FS_OK||!!fileHandle;
  $("#backupText").textContent=FS_OK?"Achtung: Deine Änderungen liegen nur im Speicher dieses Browsers. Wird er geleert, sind sie weg. Schalte das automatische Speichern in die Datei ein, dann ist jede Änderung sicher.":"Achtung: Deine Änderungen liegen nur im Speicher dieses Browsers. Dieser Browser kann nicht automatisch in die Datei speichern. Nutze den Online-Link oder Chrome bzw. Edge, oder sichere jetzt als HTML.";
}
let area="start",boardPage=0,selPrompt=null,dragPrompt=null,boardSaveQueued=false;
const promptsOf=()=>state.templates.filter(p=>p.kind==="prompt");
/* every prompt gets a fixed place in the grid; new ones take the first free cell */
function ensureCells(){
  const taken=new Set();let changed=false;
  promptsOf().forEach(p=>{if(p.cell!=null&&!taken.has(p.cell))taken.add(p.cell);else if(p.cell!=null){p.cell=null;}});
  promptsOf().forEach(p=>{if(p.cell==null){let i=0;while(taken.has(i))i++;p.cell=i;taken.add(i);changed=true;}});
  if(changed&&!boardSaveQueued){boardSaveQueued=true;setTimeout(()=>{boardSaveQueued=false;commit();},0);}
}
function renderArea(){
  document.querySelectorAll("[data-area]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.area===area)));
  const pr=area==="prompt",plan=area==="todo"||area==="notes";
  $("#tplOverview").hidden=area!=="tpl";$("#promptArea").hidden=!pr;$("#boardSort").hidden=!pr;
  if(area==="inv"&&!inventoryOn(state))area="std";$("#stdArea").hidden=area!=="std";$("#invArea").hidden=area!=="inv";if(area==="wis"&&!WISSEN_OK)area="std";if($("#invMenu"))$("#invMenu").hidden=!inventoryOn(state);$(".tpl-tools").hidden=area==="start";renderMore();$("#todoArea").hidden=area!=="todo"||!PLAN_OK;$("#notesArea").hidden=area!=="notes"||!PLAN_OK;$("#planNotice").hidden=!plan||PLAN_OK;
  $("#work").classList.toggle("wide",pr||area==="notes");
  $("#newTplBtn").textContent={start:"",flow:"Neuer Ablauf",tpl:"Neue Vorlage",prompt:"Neuer Prompt",todo:"Neue Aufgabe",notes:"Neue Notiz",std:"Neuer Standard",inv:"Tool hinzufügen",wis:"Neuer Eintrag"}[area];
  $("#newTplBtn").hidden=area==="flow"||area==="todo";
  $("#tplSearch").placeholder={start:"",flow:"Abläufe und Tools finden …",tpl:"Vorlagen durchsuchen …",prompt:"Prompts durchsuchen …",todo:"Aufgaben durchsuchen …",notes:"Notizen durchsuchen …",std:"Standards durchsuchen …",inv:"Inventar durchsuchen …",wis:"Wissen durchsuchen …"}[area];
  $("#tplSearch").setAttribute("aria-label",area==="flow"?"Abläufe und Tools finden":"Suchen");
  if(window.RosettaFx)RosettaFx.tabLine();
}
function promptMatch(p){
  if(toolFilter&&p.toolId!==toolFilter)return false;
  if(!query)return true;
  const t=toolById(p.toolId),f=formatById(state,p.format),hay=(p.title+" "+p.text+" "+(t?t.name:"")+" "+(f?f.name:"")).toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(x=>hay.includes(x));
}
function renderBoard(){
  if(area!=="prompt")return;
  ensureCells();
  const ps=promptsOf(),max=ps.reduce((m,p)=>Math.max(m,p.cell),-1),pages=Math.max(1,Math.ceil((max+2)/100));
  if(boardPage>=pages)boardPage=pages-1;
  const filtering=!!query||!!toolFilter,hits=ps.filter(promptMatch).length;
  $("#boardInfo").textContent=ps.length?(filtering?`${hits} von ${ps.length} Prompts passen`:`${ps.length} Prompt${ps.length===1?"":"s"}. Ziehen zum Sortieren, Klick für Details, Doppelklick zum Ausfüllen.`):"Noch keine Prompts. Klick auf ein freies Feld legt einen an.";
  $("#boardPages").innerHTML=pages>1?Array.from({length:pages},(_,i)=>`<button type="button" data-page="${i}" aria-pressed="${i===boardPage}">Seite ${i+1}</button>`).join(""):"";
  const at=new Map(ps.map(p=>[p.cell,p]));let html="";
  for(let i=boardPage*100;i<boardPage*100+100;i++){
    const p=at.get(i);
    if(!p){html+=`<div class="cell empty" data-cell="${i}" role="gridcell" title="Neuer Prompt an dieser Stelle"></div>`;continue;}
    const t=toolById(p.toolId),f=formatById(state,p.format),m=promptMatch(p);
    html+=`<div class="cell" data-cell="${i}" role="gridcell"><button class="ptile${filtering?(m?" hit":" dim"):""}${selPrompt===p.id?" sel":""}" type="button" draggable="true" data-prompt="${esc(p.id)}" style="${toolStyle(t)}" title="${esc(p.title)}${t?`, ${esc(t.name)}`:""}${f?`, ${esc(f.name)}`:""}">${p.fav?'<span class="pfav" aria-hidden="true">★</span>':""}<b>${esc(p.title)}</b><small>${esc(f?f.name:(t?t.name:"Prompt"))}</small></button></div>`;
  }
  $("#board").innerHTML=html;
  renderBoardDetail();
}
function renderBoardDetail(){
  const el=$("#boardDetail"),p=selPrompt&&tplById(selPrompt);
  if(!p||p.kind!=="prompt"){el.hidden=true;return;}
  const t=toolById(p.toolId),f=formatById(state,p.format),fs=tplFields(p);
  el.hidden=false;el.setAttribute("style",toolStyle(t));
  el.innerHTML=`<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline"><h3>${esc(p.title)}</h3><span class="meta">${esc([t?t.name:"Allgemein",f?`Format: ${f.name}`:"ohne Formatvorgabe",fs.length?`${fs.length} Feld${fs.length===1?"":"er"}`:""].filter(Boolean).join(", "))}</span></div>
    <div class="preview">${previewHtml(protect(p.text,p.codeFields),{})}</div>
    <div class="ser-actions"><button class="btn small primary" type="button" data-use="${esc(p.id)}">Ausfüllen</button><button class="btn small" type="button" data-edit-tpl="${esc(p.id)}">Bearbeiten</button><button class="btn small" type="button" data-fav="${esc(p.id)}">${p.fav?"Favorit entfernen":"Als Favorit"}</button><button class="btn small" type="button" data-md="${esc(p.id)}">Als .md</button></div>`;
}
function movePrompt(id,target){
  const p=tplById(id);if(!p||target<0||p.cell===target)return;
  const other=promptsOf().find(x=>x.cell===target);
  if(other)other.cell=p.cell;p.cell=target;commit();
}
function render(){applyTheme();renderSummary();renderAwayChip();renderMyTasks();renderKeys();renderFilterBar();renderArea();renderStart();renderFlows();renderTemplates();renderBoard();renderTodo();renderNotes();renderStandards();renderInventory();renderWissen();renderToolCard();renderQuick();renderSync();}

/* ---------- Toast & confirm ---------- */
let toastT;
function toast(m){const t=$("#toast");t.textContent=m;t.classList.toggle("warn",/nicht|fehl|kein|bitte|zu gro|gesperrt|pausiert/i.test(m));t.classList.remove("show");void t.offsetWidth;t.classList.add("show");clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove("show"),2600);if(window.RosettaFx&&!t.classList.contains("warn"))RosettaFx.confirm();}
function askConfirm(msg,sub,yes){
  return new Promise(res=>{
    const d=$("#confirmDlg");$("#confirmMsg").textContent=msg;$("#confirmSub").textContent=sub||"";$("#confirmSub").hidden=!sub;$("#confirmYes").textContent=yes||"Löschen";
    const done=v=>{d.removeEventListener("close",onClose);$("#confirmYes").onclick=null;$("#confirmNo").onclick=null;if(d.open)d.close();res(v);};
    const onClose=()=>done(false);
    $("#confirmYes").onclick=()=>done(true);$("#confirmNo").onclick=()=>done(false);
    d.addEventListener("close",onClose);d.showModal();$("#confirmNo").focus();
  });
}

/* ---------- Opening tools; desktop apps fall back to the web address ---------- */
function openApp(t){
  const app=safeUrl(t.app),web=safeUrl(t.web);
  if(!app){openUrl(web);return;}
  if(APP){appPost({type:"openApp",app,web,name:t.name});return;}
  let left=false;const onBlur=()=>{left=true;};
  window.addEventListener("blur",onBlur,{once:true});
  const a=document.createElement("a");a.href=app;a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>{window.removeEventListener("blur",onBlur);if(!left&&!document.hidden&&document.hasFocus()&&web){openUrl(web);toast(`${t.name}-App nicht gefunden, die Web-Version ist offen`);}},2200);
}

/* ---------- Fill a template: form and table side by side, preview of all results ---------- */
let usingTpl=null,useVals={},useFmt,pvMode="form",tblTimer=null,pvTimer=null;
function markUsed(p){p.usedAt=Date.now();commit();}
const UI_KEY="cockpit.ui";
function uiGet(){try{return JSON.parse(localStorage.getItem(UI_KEY)||"{}")||{};}catch(e){return {};}}
function uiSet(k,v){try{const u=uiGet();u[k]=v;localStorage.setItem(UI_KEY,JSON.stringify(u));}catch(e){}}
function openTable(id){openUseDlg(id,{table:true});}
function openUseDlg(id,opts){
  opts=opts||{};
  const p=tplById(id);if(!p)return;usingTpl=id;useVals={};useFmt=p.format;
  const t=toolById(p.toolId),fs=tplFields(p),preset=opts.preset,ui=uiGet();
  fs.forEach(f=>{useVals[f.key]=preset&&String(preset[f.key]||"").trim()?preset[f.key]:autoVal(state,f);});
  $("#useH").textContent=p.title;
  $("#useFmtWrap").hidden=p.kind!=="prompt";
  if(p.kind==="prompt")$("#useFmt").innerHTML=`<option value="">Ohne Formatvorgabe</option>`+state.formats.map(f=>`<option value="${esc(f.id)}"${f.id===p.format?" selected":""}>${esc(f.name)}</option>`).join("");
  $("#usePreview").classList.toggle("fn",p.kind==="filename");
  $("#tblFormat").value=state.prefs.tableFormat||"csv";
  $("#tblPasteBox").hidden=true;$("#tblPaste").value="";$("#tblPasteInfo").textContent="";
  /* the form folds away when you only want to work with the table; the window remembers your choice */
  $("#boxForm").open=preset?true:ui.form!==false;
  $("#boxTable").hidden=!fs.length;
  $("#boxTable").open=!!opts.table||(p.rows.length>0&&ui.table!==false);
  pvMode=!preset&&p.rows.length?"table":"form";
  const mail=!!p.subject&&p.kind==="";$("#useSubjWrap").hidden=!mail;$("#useMail").hidden=!mail;
  const web=tplUrl(p),prt=p.kind==="protokoll";
  $("#useOpen").hidden=!web||prt;if(web)$("#useOpen").textContent=`Kopieren und ${tplPlace(p)} öffnen`;
  $("#useSaveNote").hidden=!prt;
  $("#useCopy").classList.toggle("primary",!web&&!mail&&!prt);
  renderUseFields();renderTable();renderUsePreview();renderDocs("#uAtt",[["vorlage",p.id],["tool",p.toolId]],"Unterlagen");$("#useDlg").showModal();
  if(opts.table&&!p.rows.length){$("#tblAdd").focus();return;}
  if(pvMode==="table"){$("#tblCopyAll").focus();return;}
  const empty=$("#boxForm").open&&[...document.querySelectorAll("#useFields [data-ph]")].find(f=>!f.value);
  (empty||(web?$("#useOpen"):$("#useCopy"))).focus();
}
function renderUseFields(){
  const p=tplById(usingTpl);if(!p)return;const fs=tplFields(p);
  $("#useFields").innerHTML=fs.length?fs.map(f=>fieldHtml(f,useVals[f.key],"field","data-ph")).join(""):`<p class="hint" style="margin:0">Diese Vorlage hat keine Felder und kann direkt kopiert werden.</p>`;
  $("#formActs").hidden=!fs.length;$("#formCnt").textContent=fs.length?`(${fs.length})`:"";
  renderFormHint();
}
function renderFormHint(){
  const p=tplById(usingTpl);if(!p)return;const n=tplFields(p).filter(f=>!useVals[f.key]).length,h=$("#formHint");
  h.textContent=n?`${n} leer`:tplFields(p).length?"alles ausgefüllt":"";h.classList.toggle("warn",!!n);
}
function renderUsePreview(){
  const p=tplById(usingTpl);if(!p)return;
  const n=p.rows.length;if(!n)pvMode="form";
  $("#prevSeg").hidden=!n;
  $("#prevSeg").innerHTML=`<button type="button" data-pv="form" aria-pressed="${pvMode==="form"}">Formular</button><button type="button" data-pv="table" aria-pressed="${pvMode==="table"}">Tabelle (${n})</button>`;
  $("#usePrevLbl").textContent=p.kind==="protokoll"?"Besprechungsnotiz":p.kind==="filename"?(n&&pvMode==="table"?"Dateinamen":"Dateiname"):p.kind==="prompt"?(n&&pvMode==="table"?"Prompts":"Prompt"):"Vorschau";
  $("#prevForm").hidden=pvMode!=="form";$("#prevTable").hidden=pvMode!=="table";
  $("#footForm").hidden=pvMode!=="form";$("#footTable").hidden=pvMode!=="table";
  $("#tblCopyAll").textContent=n===1?"Kopieren":`Alle ${n} kopieren`;
  if(pvMode==="table"){renderPrevTable(p);return;}
  $("#usePreview").innerHTML=tplPreview(state,p,useVals,useFmt);
  if(p.subject&&p.kind==="")$("#useSubj").innerHTML=previewHtml(protect(p.subject,p.codeFields),useVals);
  let info="";
  if(p.kind==="filename"){const len=tplOutput(state,p,useVals).text.length;info=`${len} Zeichen`+(len>120?". Recht lang: kürzere Namen sind in Ablagen besser lesbar und vermeiden Probleme mit langen Pfaden.":"");}
  $("#useInfo").textContent=info;
}
/* every table row as its own finished result, each with its own copy button */
function renderPrevTable(p){
  const mail=!!p.subject&&p.kind==="",max=100,fs=tplFields(p);
  $("#prevTable").innerHTML=p.rows.slice(0,max).map(r=>{
    const v=rowVals(state,p,r),lab=fs.map(f=>r.v[f.key]).filter(x=>String(x||"").trim()).slice(0,2).join(", ");
    return `<div class="pcard"><div class="pcard-h"><b>#${r.id}</b>${r.c?`<span class="when">${rowDate(r)}, ${rowTime(r)}</span>`:""}<span class="hint">${esc(lab)}</span><span class="spacer"></span>${mail?`<button class="btn small" type="button" data-pmail="${r.id}">Mail</button>`:""}<button class="btn small" type="button" data-pcopy="${r.id}">Kopieren</button></div>${mail?`<div class="pcard-subj">${previewHtml(protect(p.subject,p.codeFields),v)}</div>`:""}<div class="pcard-body${p.kind==="filename"?" fn":""}">${tplPreview(state,p,v,useFmt)}</div></div>`;
  }).join("")+(p.rows.length>max?`<p class="hint" style="margin:0">Die Vorschau zeigt die ersten ${max}. „Alle kopieren“ enthält alle ${p.rows.length}.</p>`:"");
}
function previewSoon(){clearTimeout(pvTimer);pvTimer=setTimeout(renderUsePreview,120);}
function setPv(m){if(pvMode===m)return;pvMode=m;renderUsePreview();}
$("#prevSeg").addEventListener("click",e=>{const b=e.target.closest("[data-pv]");if(b)setPv(b.dataset.pv);});
$("#useFmt").addEventListener("change",()=>{useFmt=$("#useFmt").value;renderUsePreview();});
const onUseField=e=>{const k=e.target.dataset.ph;if(k===undefined)return;useVals[k]=readField(e.target);renderFormHint();if(pvMode!=="form"){pvMode="form";}renderUsePreview();};
$("#useFields").addEventListener("input",onUseField);
$("#useFields").addEventListener("change",onUseField);
/* clicking into the form shows the form result, clicking into the table shows all rows */
$("#boxForm").addEventListener("focusin",()=>setPv("form"));
$("#boxTable").addEventListener("focusin",e=>{if(e.target.classList&&e.target.classList.contains("ci"))setPv("table");});
$("#boxForm").addEventListener("toggle",()=>uiSet("form",$("#boxForm").open));
$("#boxTable").addEventListener("toggle",()=>uiSet("table",$("#boxTable").open));
$("#formReset").addEventListener("click",()=>{const p=tplById(usingTpl);if(!p)return;useVals={};tplFields(p).forEach(f=>{useVals[f.key]=autoVal(state,f);});renderUseFields();setPv("form");renderUsePreview();});
$("#formToRow").addEventListener("click",()=>{
  const p=tplById(usingTpl);if(!p)return;const v={};
  tplFields(p).forEach(f=>{const x=useVals[f.key];if(x&&x!==autoVal(state,f))v[f.key]=x;});
  if(!Object.keys(v).length){toast("Bitte zuerst etwas ins Formular eintragen");return;}
  const r=newRow(p,v);p.rows.push(r);commit();
  $("#boxTable").open=true;renderTable();pvMode="table";renderUsePreview();toast(`Als Zeile #${r.id} gespeichert`);
});
function missingNote(p,vals){const n=tplFields(p).filter(f=>!(vals&&vals[f.key])).length;return n?` ${n} Feld${n===1?"":"er"} noch leer, im Text als [Name] markiert.`:"";}
$("#useCopy").addEventListener("click",async()=>{const p=tplById(usingTpl);if(!p)return;const txt=tplOutput(state,p,useVals,useFmt).text;const ok=await copyText(txt);toast(ok?"Text kopiert."+missingNote(p,useVals):"Kopieren nicht möglich, bitte markieren");if(ok)markUsed(p);});
$("#useOpen").addEventListener("click",async()=>{const p=tplById(usingTpl),t=p&&toolById(p.toolId);if(!p)return;const txt=tplOutput(state,p,useVals,useFmt).text;const ok=await copyText(txt);const u=tplUrl(p);if(u)openUrl(u);toast(ok?`Kopiert. In ${t?tplPlace(p):"das Tool"} einfügen.`+missingNote(p,useVals):"Kopieren nicht möglich");if(ok)markUsed(p);});
function openMail(p,vals){
  const o=tplOutput(state,p,vals),url=mailtoUrl(o.subject,o.text);
  if(url.length>1900){copyText(o.text);toast("Der Text ist lang: Er ist zusätzlich kopiert, falls das Mailprogramm ihn kürzt.");}
  if(APP)appPost({type:"open",url});else window.open(url,"_blank");markUsed(p);
}
$("#useMail").addEventListener("click",()=>{const p=tplById(usingTpl);if(p)openMail(p,useVals);});
/* a filled protocol template becomes a saved protocol, then opens for the final touches */
function saveAsProtocol(p,vals){
  /* the protocol keeps the template's fields and the entered values, so it stays fillable later */
  const keep={};tplFields(p).forEach(f=>{if(String(vals[f.key]||"").trim())keep[f.key]=vals[f.key];});
  const text=p.text,dateIso=deToIso(vals.datum||"")||iso(new Date());
  const topic=["thema","projekt","kurs","gespraechspartner","anlass"].map(k=>String(vals[k]||"").trim()).find(Boolean);
  const n=normNotes([{id:uid(),kind:"protokoll",title:`${p.title}${topic?`: ${topic}`:""}`,date:dateIso,text,vals:keep}])[0];
  state.notes.push(n);markUsed(p);
  return n;
}
$("#useSaveNote").addEventListener("click",()=>{
  const p=tplById(usingTpl);if(!p)return;const n=saveAsProtocol(p,useVals);
  $("#useDlg").close();area="notes";render();openNoteDlg(n.id);toast("Als Notiz gespeichert");
});
$("#prevTable").addEventListener("click",async e=>{
  const p=tplById(usingTpl);if(!p)return;const b=e.target.closest("[data-pcopy],[data-pmail]");if(!b)return;
  const r=p.rows.find(x=>x.id===Number(b.dataset.pcopy||b.dataset.pmail));if(!r)return;
  if(b.dataset.pmail){openMail(p,rowVals(state,p,r));return;}
  const ok=await copyText(tplOutput(state,p,rowVals(state,p,r),useFmt).text);toast(ok?`Zeile #${r.id} kopiert`:"Kopieren nicht möglich");if(ok)markUsed(p);
});
const allRowTexts=(p,withId)=>p.rows.map(r=>(withId?`#${r.id}${r.c?` (${rowDate(r)}, ${rowTime(r)})`:""}\n`:"")+tplOutput(state,p,rowVals(state,p,r),useFmt).text).join("\n\n----------\n\n");
$("#tblCopyAll").addEventListener("click",async()=>{const p=tplById(usingTpl);if(!p||!p.rows.length)return;const ok=await copyText(allRowTexts(p,false));toast(ok?`${p.rows.length} Text${p.rows.length===1?"":"e"} kopiert`:"Kopieren nicht möglich");if(ok)markUsed(p);});
$("#tblTxtAll").addEventListener("click",async()=>{const p=tplById(usingTpl);if(!p||!p.rows.length)return;if(await downloadFile(`${fileSafe(p.title)}-texte.txt`,allRowTexts(p,true),"text/plain;charset=utf-8"))markUsed(p);});
$("#useDlg").addEventListener("close",()=>{if(tblTimer){clearTimeout(tblTimer);tblTimer=null;commit();}});
$("#useEdit").addEventListener("click",()=>{const id=usingTpl;$("#useDlg").close();openTplDlg(id);});
$("#useDup").addEventListener("click",()=>{const id=usingTpl;$("#useDlg").close();duplicateTpl(id);});
$("#useSeries").addEventListener("click",()=>{const id=usingTpl;$("#useDlg").close();openSeries(id);});
$("#useMd").addEventListener("click",()=>{const p=tplById(usingTpl);if(p)downloadFile(`${fileSafe(p.title)}.md`,tplToMd(state,p),"text/markdown;charset=utf-8");});
async function quickCopy(id){
  const p=tplById(id);if(!p)return;
  const fs=tplFields(p);
  if(fs.some(f=>!autoVal(state,f))){openUseDlg(id);return;}
  const ok=await copyText(tplOutput(state,p,autoVals(p)).text);toast(ok?`„${p.title}“ kopiert`:"Kopieren nicht möglich");if(ok)markUsed(p);
}
function duplicateTpl(id){
  const p=tplById(id);if(!p)return;
  const base=p.title.replace(/ \(Kopie( \d+)?\)$/,"");let title=`${base} (Kopie)`,n=2;
  while(state.templates.some(x=>x.title===title))title=`${base} (Kopie ${n++})`;
  const c=Object.assign(clone(p),{id:uid(),title,fav:false,usedAt:0,rows:[],cell:null});
  state.templates.splice(state.templates.indexOf(p)+1,0,c);commit();
  toast("Kopie angelegt");openTplDlg(c.id);
}

/* ---------- Edit a template ---------- */
let editingTpl=null,presetCell=null;
/* page choice appears only when the chosen tool has sub pages; changing the tool resets it */
function renderPageSelect(sel){
  const t=toolById($("#pTool").value),pages=t?t.pages||[]:[];
  $("#pPageRow").hidden=!pages.length;
  $("#pPage").innerHTML=`<option value="">Startseite von ${esc(t?t.name:"")}</option>`+pages.map(pg=>`<option value="${esc(pg.id)}">${esc(pg.name)}</option>`).join("");
  $("#pPage").value=pages.some(pg=>pg.id===sel)?sel:"";
}
$("#pTool").addEventListener("change",()=>renderPageSelect(""));
function openTplDlg(id,preset){
  const p=id?tplById(id):null;editingTpl=p?p.id:null;presetCell=preset&&Number.isInteger(preset.cell)?preset.cell:null;
  $("#tplDlgH").textContent=p?"Vorlage bearbeiten":"Neue Vorlage";
  $("#pTitle").value=p?p.title:"";$("#pSubject").value=p?p.subject:"";$("#pText").value=p?p.text:"";
  $("#pKind").value=p?p.kind:(preset&&preset.kind)||"";$("#pFnUml").checked=p?p.fn.umlaut:true;$("#pFnSpace").checked=p?p.fn.space:true;$("#pCode").checked=p?p.codeFields:false;
  fillFormatSelect(p?p.format:"");syncKindUi();
  $("#pTool").innerHTML=toolOptions(p?p.toolId:toolFilter,true);$("#pTool").value=p?p.toolId:(toolFilter||"");
  renderPageSelect(p?p.pageId:"");
  $("#pDelete").hidden=!p;renderAnalysis();renderAttBox("#pAtt",p?"vorlage:"+p.id:"");$("#tplDlg").showModal();$("#pTitle").focus();
}
function fillFormatSelect(sel){$("#pFormat").innerHTML=`<option value="">Format wählen …</option>`+state.formats.map(f=>`<option value="${esc(f.id)}"${f.id===sel?" selected":""}>${esc(f.name)}</option>`).join("");$("#pFormat").value=sel||"";}
function draftTpl(){const k=$("#pKind").value;return normTpl({title:$("#pTitle").value||"x",text:$("#pText").value,subject:k===""?$("#pSubject").value:"",kind:k,format:$("#pFormat").value,fn:{umlaut:$("#pFnUml").checked,space:$("#pFnSpace").checked},codeFields:$("#pCode").checked});}
function syncKindUi(){
  const k=$("#pKind").value;
  $("#pFormatWrap").hidden=k!=="prompt";syncStarterLink();$("#pFnWrap").hidden=k!=="filename";$("#pSubjectWrap").hidden=k!=="";
  $("#pTextLbl").textContent=k==="prompt"?"Prompt":k==="filename"?"Muster für den Dateinamen":k==="protokoll"?"Besprechungsnotiz (ein Feld allein in einer Zeile wird ein großes Textfeld)":"Text";
  $("#pText").style.minHeight=k==="filename"?"70px":"200px";
  $("#pText").placeholder=k==="filename"?"z. B. {{Datum:JJJJ-MM-TT}}_{{Kurs}}_{{Dokumenttyp}}_v{{Version}}":k==="prompt"?"z. B. Formuliere {{Anzahl=3}} Lernziele für {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene}}.":"";
  renderAnalysis();
}
["#pFnUml","#pFnSpace","#pCode"].forEach(s=>$(s).addEventListener("change",renderAnalysis));
$("#pKind").addEventListener("change",()=>{syncKindUi();if($("#pKind").value==="prompt"&&!$("#pText").value.trim()&&$("#pFormat").value)insertStarter(false);});
/* choosing an output format fills an empty prompt with its prepared text */
$("#pFormat").addEventListener("change",()=>{if(!$("#pText").value.trim())insertStarter(false);syncStarterLink();renderAnalysis();});
function syncStarterLink(){const f=formatById(state,$("#pFormat").value);$("#pStarter").hidden=!(f&&f.starter);if(f&&f.starter)$("#pStarter").textContent=`Fertigen Text für „${f.name}“ einsetzen`;}
async function insertStarter(ask){
  const f=formatById(state,$("#pFormat").value);if(!f||!f.starter)return;
  if(ask&&$("#pText").value.trim()&&!(await askConfirm(`Text durch die Vorlage für „${f.name}“ ersetzen?`,"Dein bisheriger Text in diesem Feld wird überschrieben.","Ersetzen")))return;
  $("#pText").value=f.starter;
  if(!$("#pTitle").value.trim())$("#pTitle").value=`${f.name}-Prompt`;
  renderAnalysis();$("#pText").focus();toast(`Fertiger Text für „${f.name}“ eingesetzt. Felder nach Bedarf anpassen.`);
}
$("#pStarter").addEventListener("click",()=>insertStarter(true));
$("#pFormatsBtn").addEventListener("click",()=>openFormats());
function renderAnalysis(){
  const d=draftTpl(),fs=tplFields(d),issues=tplIssues(d);
  const desc=f=>f.type==="select"?`Auswahl: ${f.options.join(", ")}`:f.type==="date"?"Kalender":autoVal(state,f)?`automatisch: ${autoVal(state,f)}`:f.type==="long"?"mehrzeilig":"Freitext";
  $("#pInfo").innerHTML=(fs.length?`<div><b>Erkannte Felder</b></div><div class="chips">${fs.map(f=>`<span class="chip">${esc(f.name)} <span class="muted">(${esc(desc(f))})</span></span>`).join("")}</div>`:`<div class="muted">Noch keine Felder. Schreib z. B. {{Name}} an die Stelle, die sich jedes Mal ändert.</div>`)
    +issues.map(i=>`<div class="warn">${esc(i)}</div>`).join("")
    +(d.kind==="filename"&&d.text.trim()?(()=>{const out=tplOutput(state,d,autoVals(d)).text;return `<div><b>Beispiel:</b> <code style="font-family:ui-monospace,Menlo,monospace">${esc(out)}</code></div>${out.length>120?'<div class="warn">Recht lang. Kürzere Namen sind in Ablagen besser lesbar.</div>':""}`;})():"");
}
$("#pText").addEventListener("input",renderAnalysis);
$("#pSubject").addEventListener("input",renderAnalysis);
$("#pSave").addEventListener("click",async()=>{
  const title=$("#pTitle").value.trim(),text=$("#pText").value,kind=$("#pKind").value,subject=kind===""?$("#pSubject").value.trim():"";
  if(!title){$("#pTitle").focus();toast("Bitte einen Namen eingeben");return;}
  if(!text.trim()){$("#pText").focus();toast("Bitte einen Text eingeben");return;}
  const d=draftTpl(),issues=tplIssues(d);
  if(issues.length&&!(await askConfirm("Die Vorlage enthält unvollständige Felder.",issues.join(" "),"Trotzdem speichern")))return;
  if(kind==="filename"&&/\n\s*\S/.test(text.trim())&&!(await askConfirm("Ein Dateiname hat nur eine Zeile.","Zeilenumbrüche werden beim Kopieren zu Leerzeichen bzw. Unterstrichen.","Trotzdem speichern")))return;
  const data={title,text,subject,toolId:$("#pTool").value,pageId:$("#pPageRow").hidden?"":$("#pPage").value,kind,format:kind==="prompt"?$("#pFormat").value:"",fn:{umlaut:$("#pFnUml").checked,space:$("#pFnSpace").checked},codeFields:$("#pCode").checked};
  if(editingTpl)Object.assign(tplById(editingTpl),data);
  else{const n=normTpl(Object.assign({id:uid(),fav:false,usedAt:0,cell:kind==="prompt"&&presetCell!=null&&!promptsOf().some(x=>x.cell===presetCell)?presetCell:null},data));state.templates.push(n);if(kind==="prompt")selPrompt=n.id;}
  $("#tplDlg").close();commit();toast(editingTpl?"Vorlage gespeichert":"Vorlage angelegt");
});
$("#pDelete").addEventListener("click",async()=>{
  const p=tplById(editingTpl);if(!p)return;
  if(!(await askConfirm(`Vorlage „${p.title}“ löschen?`,APP||FOLDER()?"Sie wird in den Ordner „archiv“ verschoben und bleibt dort erhalten.":syncMode==="cloud"?"Über die Versionen unter Speichern und Einstellungen lässt sie sich wiederherstellen.":"")))return;
  if(APP||FOLDER()){const now=new Date(),stamp=`${iso(now)}_${String(now.getHours()).padStart(2,"0")}${String(now.getMinutes()).padStart(2,"0")}`;appArchive.push({path:`archiv/${stamp}_${fileSafe(p.title)}.md`,content:tplToMd(state,p,true).replace(/^---\n/,`---\narchiviert_am: "${now.toISOString()}"\n`)});
    if(p.rows.length){const f=state.prefs.tableFormat||"csv";appArchive.push({path:`archiv/${stamp}_${fileSafe(p.title)}_tabelle.${f}`,content:tableToText(p,f)});}}
  await snapshot(`Vor dem Löschen von „${p.title}“`,true);
  state.templates=state.templates.filter(x=>x.id!==p.id);$("#tplDlg").close();commit();toast("Vorlage gelöscht");
});

/* ---------- Series: one template, many table rows ---------- */
let serTpl=null,serHead=[],serRows=[],serMap={},serFixed={},serOut=[],serSel=new Set(),serT=null;
function parseTable(text){
  text=String(text||"").replace(/^\uFEFF/,"");
  if(!text.trim())return [];
  const first=text.split(/\r?\n/)[0],count=c=>first.split(c).length-1;
  const d=count("\t")>0?"\t":(count(";")>0&&count(";")>=count(",")?";":",");
  const rows=[];let row=[],cell="",q=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=ch;continue;}
    if(ch==='"'&&cell===""){q=true;continue;}
    if(ch===d){row.push(cell);cell="";continue;}
    if(ch==="\n"||ch==="\r"){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";continue;}
    cell+=ch;
  }
  if(cell!==""||row.length){row.push(cell);rows.push(row);}
  return rows.map(r=>r.map(c=>c.trim())).filter(r=>r.some(c=>c!==""));
}
function openSeries(id){
  const p=tplById(id);if(!p)return;serTpl=id;
  const fs=tplFields(p);
  $("#serH").textContent=`Serie: ${p.title}`;
  $("#serSub").textContent=fs.length?`Felder: ${fs.map(f=>f.name).join(", ")}`:"Diese Vorlage hat keine Felder.";
  $("#serPaste").placeholder=fs.map(f=>f.name).join("\t")+"\n"+fs.map(()=>"…").join("\t");
  serHead=[];serRows=[];serMap={};serFixed={};serOut=[];serSel=new Set();
  $("#serPaste").value="";$("#serInfo").textContent="";
  renderSeries();$("#serDlg").showModal();$("#serPaste").focus();
}
function loadSeriesText(text){
  const rows=parseTable(text);
  if(rows.length<2){serHead=[];serRows=[];$("#serInfo").textContent=rows.length?"Unter den Spaltennamen fehlt noch mindestens eine Datenzeile.":"";renderSeries();return;}
  serHead=rows[0].map((h,i)=>h||`Spalte ${i+1}`);
  serRows=rows.slice(1).map(r=>serHead.map((_,i)=>r[i]??""));
  const p=tplById(serTpl),old=serMap;serMap={};
  tplFields(p).forEach(f=>{const i=serHead.findIndex(h=>normKey(h)===f.key);serMap[f.key]=i>=0?String(i):(old[f.key]==="fixed"?"fixed":(autoVal(state,f)?"auto":"fixed"));});
  /* duplicates are deselected by default */
  serSel=new Set();const seen=new Set();
  serRows.forEach((r,i)=>{const k=r.join("\u0001").toLowerCase();if(!seen.has(k)){seen.add(k);serSel.add(i);}});
  $("#serInfo").textContent=`${serRows.length} Zeile${serRows.length===1?"":"n"} und ${serHead.length} Spalten erkannt`;
  renderSeries();
}
function seriesValue(f,row){
  const m=serMap[f.key];
  let v=m==="auto"?autoVal(state,f):m==="fixed"?(serFixed[f.key]||""):(Number.isInteger(Number(m))?(row[Number(m)]||""):"");
  if(f.type==="date"&&v)v=normalizeDate(v);
  return v;
}
function buildSeries(){
  const p=tplById(serTpl);if(!p)return [];
  const fs=tplFields(p),seen=new Map();
  return serRows.map((row,i)=>{
    const vals={},miss=[];fs.forEach(f=>{const v=seriesValue(f,row);vals[f.key]=v;if(!v)miss.push(f.name);});
    const k=row.join("\u0001").toLowerCase(),dupOf=seen.has(k)?seen.get(k):-1;if(!seen.has(k))seen.set(k,i);
    const o=tplOutput(state,p,vals);return {i,row,vals,miss,dupOf,subject:o.subject,text:o.text};
  });
}
function renderSeries(){
  const p=tplById(serTpl);if(!p)return;
  const has=serRows.length>0,tb=$("#serTable");
  tb.hidden=!has;$("#serMapStep").hidden=!has;$("#serResStep").hidden=!has;
  if(!has)return;
  tb.innerHTML=`<table><thead><tr>${serHead.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${serRows.slice(0,50).map(r=>`<tr>${r.map(c=>`<td title="${esc(c)}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const fs=tplFields(p);
  $("#serMap").innerHTML=fs.length?fs.map(f=>{
    const m=serMap[f.key]||"fixed",auto=autoVal(state,f);
    const opts=serHead.map((h,i)=>`<option value="${i}"${m===String(i)?" selected":""}>Spalte: ${esc(h)}</option>`).join("")
      +(auto?`<option value="auto"${m==="auto"?" selected":""}>Automatisch (${esc(auto)})</option>`:"")
      +`<option value="fixed"${m==="fixed"?" selected":""}>Fester Wert für alle</option>`;
    const fixed=m!=="fixed"?"":f.type==="select"?`<select class="field" data-fixed="${esc(f.key)}"><option value="">Bitte wählen</option>${f.options.map(o=>`<option${o===serFixed[f.key]?" selected":""}>${esc(o)}</option>`).join("")}</select>`
      :`<input class="field" data-fixed="${esc(f.key)}" value="${esc(serFixed[f.key]||"")}" placeholder="Wert für alle Zeilen">`;
    return `<label class="map-row"><b>${esc(f.name)}</b><select class="field" data-map="${esc(f.key)}">${opts}</select>${fixed}</label>`;
  }).join(""):`<p class="hint" style="margin:0">Diese Vorlage hat keine Felder.</p>`;
  renderSeriesResults();
}
function renderSeriesResults(){
  serOut=buildSeries();
  const chosen=serOut.filter(o=>serSel.has(o.i)),missing=chosen.filter(o=>o.miss.length).length,dups=serOut.filter(o=>o.dupOf>=0).length,max=200;
  $("#serCount").textContent=`${chosen.length} von ${serOut.length} ausgewählt${missing?`, ${missing} mit fehlenden Angaben`:""}${dups?`, ${dups} doppelt`:""}`;
  $("#serResults").innerHTML=serOut.slice(0,max).map(o=>`<div class="ser-item${o.miss.length?" missing":""}${serSel.has(o.i)?"":" off"}">
      <header><label><input type="checkbox" data-ser-sel="${o.i}"${serSel.has(o.i)?" checked":""}><b>${o.i+1}. ${esc(o.row.filter(Boolean).slice(0,3).join(", "))}</b></label><button class="btn small" type="button" data-ser-copy="${o.i}">Kopieren</button></header>
      ${o.subject?`<pre style="font-weight:700">${esc(o.subject)}</pre>`:""}<pre>${esc(o.text)}</pre>
      ${o.dupOf>=0?`<span class="dup">Doppelt, gleich wie Zeile ${o.dupOf+1}. Deshalb abgewählt.</span>`:""}${o.miss.length?`<span class="miss">Fehlt: ${esc(o.miss.join(", "))}</span>`:""}</div>`).join("")
    +(serOut.length>max?`<p class="hint" style="margin:0">Die Vorschau zeigt die ersten ${max}. Kopieren und Downloads enthalten alle ausgewählten.</p>`:"");
}
/* cells starting with = + - @ are neutralised so spreadsheets don't run them as formulas */
const csvCell=v=>{v=String(v??"");if(/^[=+\-@\t\r]/.test(v)&&!/^-?\d+([.,]\d+)?$/.test(v))v="'"+v;return /[";\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
const toCsv=rows=>"\uFEFF"+rows.map(r=>r.map(csvCell).join(";")).join("\r\n");
const serSlug=()=>{const p=tplById(serTpl);return normKey(p?p.title:"serie").slice(0,40)||"serie";};
const serChosen=()=>serOut.filter(o=>serSel.has(o.i));
const serJoined=()=>serChosen().map(o=>(o.subject?`Betreff: ${o.subject}\n\n`:"")+o.text).join("\n\n----------\n\n");
function serUsed(){const p=tplById(serTpl);if(p)markUsed(p);}
$("#serPaste").addEventListener("input",()=>{clearTimeout(serT);serT=setTimeout(()=>loadSeriesText($("#serPaste").value),250);});
$("#serFile").addEventListener("change",async e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  let txt=await f.text();
  if(txt.includes("\uFFFD")){try{txt=new TextDecoder("windows-1252").decode(await f.arrayBuffer());}catch(x){}}
  $("#serPaste").value=txt;loadSeriesText(txt);e.target.value="";
});
$("#serMap").addEventListener("change",e=>{const k=e.target.dataset.map;if(k!==undefined){serMap[k]=e.target.value;renderSeries();return;}const fk=e.target.dataset.fixed;if(fk!==undefined){serFixed[fk]=e.target.value;renderSeriesResults();}});
$("#serMap").addEventListener("input",e=>{const k=e.target.dataset.fixed;if(k===undefined||e.target.tagName==="SELECT")return;serFixed[k]=e.target.value;renderSeriesResults();});
$("#serResults").addEventListener("change",e=>{const i=e.target.dataset.serSel;if(i===undefined)return;if(e.target.checked)serSel.add(Number(i));else serSel.delete(Number(i));renderSeriesResults();});
$("#serResults").addEventListener("click",async e=>{const b=e.target.closest("[data-ser-copy]");if(!b)return;const o=serOut[Number(b.dataset.serCopy)];if(o){const ok=await copyText(o.text);toast(ok?"Text kopiert":"Kopieren nicht möglich");if(ok)serUsed();}});
$("#serAll").addEventListener("click",()=>{const all=serSel.size===serOut.length;serSel=new Set(all?[]:serOut.map(o=>o.i));renderSeriesResults();$("#serAll").textContent=all?"Alle auswählen":"Keine auswählen";});
$("#serCopyAll").addEventListener("click",async()=>{const n=serChosen().length;if(!n){toast("Keine Zeile ausgewählt");return;}const ok=await copyText(serJoined());toast(ok?`${n} Texte kopiert`:"Kopieren nicht möglich");if(ok)serUsed();});
$("#serDlTxt").addEventListener("click",async()=>{if(!serChosen().length){toast("Keine Zeile ausgewählt");return;}if(await downloadFile(`${serSlug()}-serie.txt`,serJoined(),"text/plain;charset=utf-8"))serUsed();});
$("#serDlCsv").addEventListener("click",async()=>{
  const c=serChosen();if(!c.length){toast("Keine Zeile ausgewählt");return;}
  const p=tplById(serTpl),subj=!!(p&&p.subject&&p.kind===""),head=[...serHead,...(subj?["Fertiger Betreff"]:[]),p&&p.kind==="filename"?"Dateiname":"Fertiger Text"];
  if(await downloadFile(`${serSlug()}-serie.csv`,toCsv([head,...c.map(o=>[...o.row,...(subj?[o.subject]:[]),o.text])]),"text/csv;charset=utf-8"))serUsed();
});
$("#serToTable").addEventListener("click",()=>{
  const p=tplById(serTpl),c=serChosen();if(!p||!c.length){toast("Keine Zeile ausgewählt");return;}
  const fs=tplFields(p);let id=nextRowId(p);
  const now=Date.now();c.forEach(o=>{const v={};fs.forEach(f=>{if(serMap[f.key]!=="auto"&&o.vals[f.key])v[f.key]=o.vals[f.key];});p.rows.push({id:id++,c:now,v});});
  commit();toast(`${c.length} Zeile${c.length===1?"":"n"} in die Tabelle übernommen`);
});
$("#serSample").addEventListener("click",()=>{const p=tplById(serTpl);if(!p)return;const fs=tplFields(p).map(f=>f.name);downloadFile(`${serSlug()}-tabelle.csv`,toCsv([fs,fs.map(()=>"")]),"text/csv;charset=utf-8");});

/* ---------- Packages: share templates with colleagues ---------- */
let pkgPending=null,pkgDupMode="skip";
function openPkg(){
  const groups=[...state.tools.map(t=>({id:t.id,name:t.name,n:tplsOf(t.id).length})),{id:"",name:"Allgemein",n:state.templates.filter(p=>!p.toolId||!toolById(p.toolId)).length}].filter(g=>g.n);
  $("#pkgTools").innerHTML=groups.length?groups.map(g=>`<label><input type="checkbox" data-pkg-tool="${esc(g.id)}" checked> ${esc(g.name)} <span class="hint" style="margin:0">(${g.n})</span></label>`).join(""):`<span class="hint" style="margin:0">Noch keine Vorlagen zum Teilen.</span>`;
  pkgPending=null;$("#pkgText").value="";$("#pkgInfo").textContent="";$("#pkgImport").disabled=true;
  renderPkgCount();$("#pkgDlg").showModal();
}
function pkgSelection(){return new Set([...document.querySelectorAll("[data-pkg-tool]")].filter(c=>c.checked).map(c=>c.dataset.pkgTool));}
function buildPkg(){
  const sel=pkgSelection(),inSel=p=>sel.has(toolById(p.toolId)?p.toolId:"");
  const tpls=state.templates.filter(inSel),toolIds=new Set(tpls.map(p=>p.toolId).filter(id=>toolById(id)));
  const quick=$("#pkgQuick").checked?state.quick.filter(q=>toolIds.has(q.toolId)):[];
  const tn=id=>toolById(id)?toolById(id).name:"";
  return {cockpitPaket:1,erstellt:new Date().toISOString(),
    tools:[...toolIds].map(id=>{const t=toolById(id);return {name:t.name,color:t.color,web:t.web,app:t.app,pages:(t.pages||[]).map(pg=>({name:pg.name,url:pg.url}))};}),
    quick:quick.map(q=>({label:q.label,url:q.url,tool:tn(q.toolId)})),
    formats:state.formats.filter(f=>tpls.some(p=>p.format===f.id)).map(f=>({name:f.name,instruction:f.instruction,starter:f.starter||""})),
    templates:tpls.map(p=>{const f=formatById(state,p.format),pg=pageOf(p);return {title:p.title,subject:p.subject,text:p.text,tool:tn(p.toolId),page:pg?pg.name:"",kind:p.kind,format:f?f.name:"",fn:p.fn,codeFields:p.codeFields};})};
}
function renderPkgCount(){const p=buildPkg();$("#pkgCount").textContent=`${p.templates.length} Vorlage${p.templates.length===1?"":"n"}, ${p.quick.length} Schnellzugriff${p.quick.length===1?"":"e"}`;}
$("#pkgTools").addEventListener("change",renderPkgCount);$("#pkgQuick").addEventListener("change",renderPkgCount);
$("#pkgExport").addEventListener("click",async()=>{const p=buildPkg();if(!p.templates.length){toast("Bitte mindestens ein Tool auswählen");return;}if(await downloadFile(`vorlagenpaket-${iso(new Date())}.json`,JSON.stringify(p,null,2),"application/json")){state.prefs.lastBackup=Date.now();commit();}});
$("#pkgCopy").addEventListener("click",async()=>{const p=buildPkg();if(!p.templates.length){toast("Bitte mindestens ein Tool auswählen");return;}toast((await copyText(JSON.stringify(p)))?"Paket kopiert. Zum Teilen einfach einfügen.":"Kopieren nicht möglich");});
function mdPkg(files){
  const warns=[];const templates=files.map(f=>{const t=mdToTpl(f.text,f.name);if(t.warn)warns.push(`${f.name}: ${t.warn}`);return {title:t.title,text:t.text,subject:t.subject,tool:t.tool,kind:t.kind,format:t.formatName};});
  return {cockpitPaket:1,templates,warns};
}
function readPkg(txt,files){
  const raw=String(txt||"").replace(/^\uFEFF/,"").trim();
  if(!files&&raw&&!/^[\[{]/.test(raw))files=[{name:"eingefuegt.md",text:raw}];
  if(files){pkgPending=mdPkg(files);const n=pkgPending.templates.length;$("#pkgInfo").textContent=`Erkannt: ${n} .md-Vorlage${n===1?"":"n"}`+(pkgPending.warns.length?`. Hinweis: ${pkgPending.warns.join(" ")}`:"");$("#pkgImport").disabled=!n;return;}
  try{const o=JSON.parse(raw);if(!o||!Array.isArray(o.templates))throw 0;pkgPending=o;
    const nq=(o.quick||[]).length;$("#pkgInfo").textContent=`Erkannt: ${o.templates.length} Vorlage${o.templates.length===1?"":"n"}${(o.tools||[]).length?`, ${o.tools.length} Tools`:""}${nq?`, ${nq} Schnellzugriff${nq===1?"":"e"}`:""}`;$("#pkgImport").disabled=false;}
  catch(e){pkgPending=null;$("#pkgImport").disabled=true;$("#pkgInfo").textContent=String(txt||"").trim()?"Das ist kein gültiges Vorlagenpaket.":"";}
}
$("#pkgText").addEventListener("input",()=>readPkg($("#pkgText").value));
$("#pkgFile").addEventListener("change",async e=>{
  const fl=[...(e.target.files||[])];if(!fl.length)return;
  const md=fl.filter(f=>/\.(md|markdown|txt)$/i.test(f.name));
  if(md.length){const files=await Promise.all(md.map(async f=>({name:f.name,text:await f.text()})));$("#pkgText").value=md.length===1?files[0].text:files.map(f=>f.name).join("\n");readPkg("",files);}
  else{const t=await fl[0].text();$("#pkgText").value=t;readPkg(t);}
  e.target.value="";
});
$("#pkgMd").addEventListener("click",async()=>{
  const sel=pkgSelection(),tpls=state.templates.filter(p=>sel.has(toolById(p.toolId)?p.toolId:""));
  if(!tpls.length){toast("Bitte mindestens ein Tool auswählen");return;}
  const used=new Set(),files=tpls.map(p=>{let n=fileSafe(p.title),name=n+".md",i=2;while(used.has(name))name=`${n}-${i++}.md`;used.add(name);return {name,content:tplToMd(state,p)};});
  if(await downloadFile(`vorlagen-${iso(new Date())}.zip`,makeZip(files),"application/zip")){state.prefs.lastBackup=Date.now();commit();}
});
$("#pkgDup").addEventListener("click",e=>{const b=e.target.closest("[data-v]");if(!b)return;pkgDupMode=b.dataset.v;$("#pkgDup").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));});
$("#pkgImport").addEventListener("click",()=>{
  const o=pkgPending;if(!o)return;
  snapshot("Vor dem Paket-Import",true);
  const toolFor=name=>{if(!name)return "";const k=normKey(name);let t=state.tools.find(x=>normKey(x.name)===k);
    if(!t){const src=(o.tools||[]).find(x=>normKey(x.name)===k)||{name};let id=normKey(name)||"tool",n=2;while(toolById(id))id=normKey(name)+"-"+n++;
      t={id,name:String(src.name||name),color:/^#[0-9a-f]{6}$/i.test(String(src.color||""))?src.color:PALETTE[state.tools.length%PALETTE.length],web:safeUrl(src.web),app:safeUrl(src.app),note:"",pages:[]};state.tools.push(t);addedTools++;}
    /* sub pages from the package are added when the tool does not have them yet */
    const src=(o.tools||[]).find(x=>normKey(x.name)===k);
    if(src)normPages((src.pages||[]).map(pg=>({name:pg.name,url:safeUrl(pg.url)}))).forEach(pg=>{t.pages=t.pages||[];if(!t.pages.some(x=>normKey(x.name)===normKey(pg.name)))t.pages.push(pg);});
    return t.id;};
  const pageFor=(toolId,name)=>{const t=toolById(toolId);if(!t||!name)return "";return ((t.pages||[]).find(pg=>normKey(pg.name)===normKey(name))||{}).id||"";};
  let added=0,skipped=0,copies=0,addedTools=0,addedQuick=0;
  const formatFor=name=>{if(!name)return "";const k=normKey(name);let f=state.formats.find(x=>normKey(x.name)===k);
    if(!f){const src=(o.formats||[]).find(x=>normKey(x.name)===k);if(!src)return "";let id=k||"format",n=2;while(formatById(state,id))id=k+"-"+n++;f={id,name:String(src.name),instruction:String(src.instruction||""),starter:String(src.starter||"")};state.formats.push(f);}
    return f.id;};
  o.templates.forEach(x=>{
    if(!x||!x.title)return;
    const exists=state.templates.some(p=>normKey(p.title)===normKey(x.title));
    let title=String(x.title);
    if(exists){if(pkgDupMode==="skip"){skipped++;return;}let n=1;title=`${x.title} (Kopie)`;while(state.templates.some(p=>p.title===title))title=`${x.title} (Kopie ${++n})`;copies++;}
    const tid=toolFor(x.tool);
    state.templates.push(normTpl({id:uid(),title,text:String(x.text||""),subject:String(x.subject||""),toolId:tid,pageId:pageFor(tid,x.page),kind:x.kind,format:formatFor(x.format),fn:x.fn,codeFields:x.codeFields}));added++;
  });
  (o.quick||[]).forEach(q=>{const u=safeUrl(q&&q.url);if(!u||!q.label||state.quick.some(x=>x.url===u))return;state.quick.push({id:uid(),label:String(q.label),url:u,toolId:toolFor(q.tool)});addedQuick++;});
  commit();$("#pkgDlg").close();
  toast(`${added} Vorlage${added===1?"":"n"} importiert${copies?`, davon ${copies} als Kopie`:""}${skipped?`, ${skipped} übersprungen`:""}${addedTools?`, ${addedTools} neue Tools`:""}${addedQuick?`, ${addedQuick} Schnellzugriff${addedQuick===1?"":"e"}`:""}`);
});

/* ---------- Template table (inside the fill window) ---------- */
function cellInput(f,val,r){
  const a=`class="ci" data-r="${r.id}" data-k="${esc(f.key)}" aria-label="${esc(f.name)}, Zeile ${r.id}"`,auto=autoVal(state,f);
  if(f.type==="select")return `<select ${a}><option value="">${auto?esc(auto):"–"}</option>${f.options.map(o=>`<option${o===val?" selected":""}>${esc(o)}</option>`).join("")}</select>`;
  if(f.type==="date")return `<input type="date" ${a} value="${esc(deToIso(val))}" title="${auto?`leer: ${esc(auto)}`:""}">`;
  return `<input ${a} value="${esc(val)}"${auto?` placeholder="${esc(auto)}"`:""}>`;
}
function renderTable(){
  const p=tplById(usingTpl);if(!p)return;
  const {fields,orphans}=tableCols(p);
  const head=`<thead><tr><th>ID</th><th class="sys">Erstellt am</th><th class="sys">Erstellt um</th>${fields.map(f=>`<th>${esc(f.name)}</th>`).join("")}${orphans.map(k=>`<th class="orph" title="Dieses Feld gibt es in der Vorlage nicht mehr">${esc(k.charAt(0).toUpperCase()+k.slice(1))} (alt)<button type="button" data-orph="${esc(k)}" aria-label="Spalte ${esc(k)} löschen">✕</button></th>`).join("")}<th></th></tr></thead>`;
  const body=p.rows.length?p.rows.map(r=>`<tr><td class="id">#${r.id}</td><td class="sys">${rowDate(r)||"–"}</td><td class="sys">${rowTime(r)||"–"}</td>${fields.map(f=>`<td>${cellInput(f,r.v[f.key]||"",r)}</td>`).join("")}${orphans.map(k=>`<td><input class="ci" data-r="${r.id}" data-k="${esc(k)}" value="${esc(r.v[k]||"")}"></td>`).join("")}<td class="acts"><button type="button" class="ib" data-rfill="${r.id}" title="Ins Formular übernehmen" aria-label="Zeile ${r.id} ins Formular übernehmen">${ICON_UP}</button><button type="button" class="ib" data-rcopy="${r.id}" title="Text dieser Zeile kopieren" aria-label="Zeile ${r.id} kopieren">${ICON_COPY}</button><button type="button" class="ib del" data-rdel="${r.id}" title="Zeile löschen" aria-label="Zeile ${r.id} löschen">${ICON_DEL}</button></td></tr>`).join("")
    :`<tr class="empty-row"><td colspan="${fields.length+orphans.length+4}">Noch keine Zeilen. „Zeile hinzufügen“, Daten aus Excel einfügen oder das Formular „Als Zeile in die Tabelle“ übernehmen.</td></tr>`;
  $("#tbl").innerHTML=head+`<tbody>${body}</tbody>`;
  $("#tblCnt").textContent=p.rows.length?`(${p.rows.length})`:"";
  $("#tblSum").textContent=p.rows.length?"":"für mehrere Datensätze";
  const fmt=(state.prefs.tableFormat||"csv").toUpperCase();
  $("#tblSaveInfo").textContent=APP||FOLDER()?`Wird automatisch als ${fmt} im Unterordner „tabellen“ des Datenordners gespeichert. Enter in der letzten Zeile legt eine neue an.`:tblDir&&tblDirGranted?`Wird automatisch als ${fmt} im Ordner „${tblDir.name}“ gespeichert.`:`Wird mit Rosetta gespeichert. Leere Zellen nutzen die grauen Vorschläge, Enter in der letzten Zeile legt eine neue an.`;
}
const tblRow=(p,id)=>p.rows.find(r=>r.id===Number(id));
function saveTableSoon(){clearTimeout(tblTimer);tblTimer=setTimeout(()=>{tblTimer=null;commit();},500);}
const onCell=e=>{const el=e.target;if(!el.classList||!el.classList.contains("ci"))return;const p=tplById(usingTpl),r=p&&tblRow(p,el.dataset.r);if(!r)return;r.v[el.dataset.k]=el.type==="date"?isoToDe(el.value):el.value;saveTableSoon();pvMode="table";previewSoon();};
$("#tbl").addEventListener("input",onCell);$("#tbl").addEventListener("change",onCell);
$("#tbl").addEventListener("keydown",e=>{
  /* Enter in the last row adds a new one, so rows can be typed one after another */
  if(e.key!=="Enter"||!e.target.classList.contains("ci"))return;e.preventDefault();
  const p=tplById(usingTpl),r=tblRow(p,e.target.dataset.r);if(r&&r===p.rows[p.rows.length-1])addRow(e.target.dataset.k);
  else{const next=p.rows[p.rows.indexOf(r)+1];const n=next&&document.querySelector(`#tbl .ci[data-r="${next.id}"][data-k="${CSS.escape(e.target.dataset.k)}"]`);if(n)n.focus();}
});
function addRow(focusKey){
  const p=tplById(usingTpl);if(!p)return;const r=newRow(p);p.rows.push(r);commit();
  $("#boxTable").open=true;renderTable();pvMode="table";renderUsePreview();
  const k=focusKey||(tplFields(p)[0]||{}).key;const el=k&&document.querySelector(`#tbl .ci[data-r="${r.id}"][data-k="${CSS.escape(k)}"]`);if(el)el.focus();
}
$("#tblAdd").addEventListener("click",()=>addRow());
$("#tbl").addEventListener("click",async e=>{
  const p=tplById(usingTpl);if(!p)return;const t=e.target.closest("button")||e.target;
  if(t.dataset.rcopy){const r=tblRow(p,t.dataset.rcopy);const ok=await copyText(tplOutput(state,p,rowVals(state,p,r),useFmt).text);toast(ok?`Zeile #${r.id} kopiert`:"Kopieren nicht möglich");if(ok)markUsed(p);return;}
  if(t.dataset.rfill){const r=tblRow(p,t.dataset.rfill);tplFields(p).forEach(f=>{useVals[f.key]=String(r.v[f.key]||"").trim()?r.v[f.key]:autoVal(state,f);});$("#boxForm").open=true;renderUseFields();pvMode="form";renderUsePreview();$("#boxForm").scrollIntoView({block:"nearest"});toast(`Zeile #${r.id} ins Formular übernommen`);return;}
  if(t.dataset.rdel){const r=tblRow(p,t.dataset.rdel);if(!(await askConfirm(`Zeile #${r.id} löschen?`,"Ihre ID wird nicht wieder vergeben.")))return;p.rows=p.rows.filter(x=>x!==r);commit();renderTable();renderUsePreview();return;}
  if(t.dataset.orph){const k=t.dataset.orph;if(!(await askConfirm(`Spalte „${k}“ löschen?`,"Sie gehört zu keinem Feld der Vorlage mehr. Ihre Werte werden aus allen Zeilen entfernt.")))return;p.rows.forEach(r=>delete r.v[k]);commit();renderTable();}
});
$("#tblPasteBtn").addEventListener("click",()=>{$("#tblPasteBox").hidden=!$("#tblPasteBox").hidden;if(!$("#tblPasteBox").hidden)$("#tblPaste").focus();});
$("#tblPaste").addEventListener("input",()=>{
  const p=tplById(usingTpl),rows=parseCsvText($("#tblPaste").value);if(rows.length<2){$("#tblPasteInfo").textContent=rows.length?"Unter den Spaltennamen fehlt noch eine Datenzeile.":"";return;}
  const keys=new Set(tplFields(p).map(f=>f.key)),hit=rows[0].map(normKey).filter(k=>keys.has(k)).length;
  $("#tblPasteInfo").textContent=`${rows.length-1} Zeile${rows.length===2?"":"n"} erkannt, ${hit} von ${keys.size} Spalten passen zu den Feldern`;
});
$("#tblPasteOk").addEventListener("click",()=>{
  const p=tplById(usingTpl),rows=parseCsvText($("#tblPaste").value);if(rows.length<2){toast("Bitte Zeilen mit Spaltennamen einfügen");return;}
  const keys=new Set(tplFields(p).map(f=>f.key)),head=rows[0].map(normKey);let id=nextRowId(p),n=0;
  const now=Date.now();rows.slice(1).forEach(r=>{const v={};head.forEach((k,i)=>{if(keys.has(k)&&r[i])v[k]=r[i];});if(Object.keys(v).length){p.rows.push({id:id++,c:now,v});n++;}});
  if(!n){toast("Keine Spalte passt zu den Feldern dieser Vorlage");return;}
  $("#tblPaste").value="";$("#tblPasteInfo").textContent="";$("#tblPasteBox").hidden=true;commit();renderTable();pvMode="table";renderUsePreview();toast(`${n} Zeile${n===1?"":"n"} angehängt`);
});
$("#tblDl").addEventListener("click",()=>{const p=tplById(usingTpl);if(!p)return;const f=state.prefs.tableFormat||"csv";downloadFile(`${fileSafe(p.title)}.${f}`,tableToText(p,f),f==="csv"?"text/csv;charset=utf-8":f==="json"?"application/json":"application/xml");});
function setTableFormat(f){if(!["csv","json","xml"].includes(f))return;state.prefs.tableFormat=f;$("#tblFormat").value=f;$("#tblFormatSet").value=f;commit();if($("#useDlg").open)renderTable();renderTableStore();toast(`Tabellen werden jetzt als ${f.toUpperCase()} gespeichert`);}
$("#tblFormat").addEventListener("change",()=>setTableFormat($("#tblFormat").value));
$("#tblFormatSet").addEventListener("change",()=>setTableFormat($("#tblFormatSet").value));

/* Browser (Chrome/Edge, local file): optional folder where tables are written automatically */
let tblDir=null,tblDirGranted=false,tblDirTimer=null,tblDirLast={};
const DIR_OK=typeof window.showDirectoryPicker==="function"&&window.self===window.top;
function scheduleTables(){if(!tblDir||!tblDirGranted||FOLDER())return;clearTimeout(tblDirTimer);tblDirTimer=setTimeout(writeTables,800);}
async function writeTables(){
  if(!tblDir||!tblDirGranted)return;
  const f=state.prefs.tableFormat||"csv",want={};
  state.templates.forEach(p=>{if(p.rows.length)want[`${fileSafe(p.title)}${p.kind==="prompt"?".prompt":""}.${f}`]=tableToText(p,f);});
  try{
    for(const [name,content] of Object.entries(want)){if(tblDirLast[name]===content)continue;const h=await tblDir.getFileHandle(name,{create:true});const w=await h.createWritable();await w.write(content);await w.close();}
    tblDirLast=want;
  }catch(e){tblDirGranted=false;renderTableStore();toast("Speichern der Tabellen in den Ordner hat nicht geklappt. Bitte „Weiter speichern“ klicken.");}
}
async function connectTableDir(){
  try{const d=await window.showDirectoryPicker({mode:"readwrite"});tblDir=d;tblDirGranted=true;tblDirLast={};await IDB.set("tableDir",d);await writeTables();toast(`Tabellen werden im Ordner „${d.name}“ gespeichert`);}
  catch(e){if(e&&e.name!=="AbortError")toast("Der Ordner konnte nicht verbunden werden");}
  renderTableStore();
}
async function resumeTableDir(){if(!tblDir)return;try{tblDirGranted=(await tblDir.requestPermission({mode:"readwrite"}))==="granted";if(tblDirGranted){tblDirLast={};await writeTables();}}catch(e){}renderTableStore();}
async function initTableDir(){if(!DIR_OK||APP)return;const d=await IDB.get("tableDir");if(!d)return;tblDir=d;try{tblDirGranted=(await d.queryPermission({mode:"readwrite"}))==="granted";}catch(e){tblDirGranted=false;}renderTableStore();}
function renderTableStore(){
  const fmt=(state.prefs.tableFormat||"csv").toUpperCase();$("#tblFormatSet").value=state.prefs.tableFormat||"csv";
  $("#tblStoreInfo").textContent=APP||FOLDER()?`Jede Tabelle wird automatisch als ${fmt} im Unterordner „tabellen“ des Datenordners gespeichert.`
    :tblDir?(tblDirGranted?`Jede Tabelle wird automatisch als ${fmt} im Ordner „${tblDir.name}“ gespeichert.`:`Speichern in „${tblDir.name}“ ist pausiert. Einmal „Weiter speichern“ klicken.`)
    :DIR_OK?"Tabellen werden mit Rosetta gespeichert. Zusätzlich kannst du einen Ordner wählen, in den sie automatisch als Datei geschrieben werden.":"Tabellen werden mit Rosetta gespeichert und lassen sich in jeder Tabelle herunterladen.";
  $("#tblDirBox").hidden=APP||!DIR_OK||!!dataDir;$("#tblDirConnect").hidden=!!tblDir;$("#tblDirResume").hidden=!(tblDir&&!tblDirGranted);$("#tblDirDisconnect").hidden=!tblDir;
}
$("#tblDirConnect").addEventListener("click",connectTableDir);
$("#tblDirResume").addEventListener("click",resumeTableDir);
$("#tblDirDisconnect").addEventListener("click",async()=>{tblDir=null;tblDirGranted=false;await IDB.del("tableDir");renderTableStore();toast("Ordner für Tabellen getrennt");});

/* ---------- QR codes (generated locally, nothing leaves the browser) ---------- */
let qrLabel="qr-code";
function qrMatrix(text){qrcode.stringToBytes=qrcode.stringToBytesFuncs["UTF-8"];const q=qrcode(0,"M");q.addData(text,"Byte");q.make();return {n:q.getModuleCount(),dark:(r,c)=>q.isDark(r,c)};}
function qrSvg(text){
  const m=qrMatrix(text),Q=4,N=m.n+Q*2;let d="";
  for(let r=0;r<m.n;r++)for(let c=0;c<m.n;c++)if(m.dark(r,c))d+=`M${c+Q} ${r+Q}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
function openQr(text,label){qrLabel=fileSafe(label||"qr-code");$("#qrText").value=text||"";renderQr();$("#qrDlg").showModal();if(!text)$("#qrText").focus();}
function renderQr(){
  const t=$("#qrText").value.trim(),box=$("#qrBox"),info=$("#qrInfo");
  if(!t){box.innerHTML=`<span class="hint" style="margin:0">Adresse eingeben</span>`;info.textContent="";return;}
  try{box.innerHTML=qrSvg(t);info.textContent=t.length>300?`Lange Adresse (${t.length} Zeichen): Der Code wird sehr fein und ist auf Folien schwer lesbar. Ein kürzerer Link ist besser.`:/^https?:\/\//i.test(t)?"Der Code wird hier im Browser erzeugt, die Adresse geht an keinen fremden Dienst.":"Hinweis: Das ist keine Webadresse. Der Code enthält den Text so, wie er hier steht.";}
  catch(e){box.innerHTML="";info.textContent="Zu lang für einen QR-Code. Bitte einen kürzeren Link verwenden.";}
}
$("#qrText").addEventListener("input",renderQr);
$("#qrSvg").addEventListener("click",()=>{const t=$("#qrText").value.trim();if(!t)return;try{downloadFile(`${qrLabel}.svg`,qrSvg(t),"image/svg+xml");}catch(e){toast("Zu lang für einen QR-Code");}});
$("#qrPng").addEventListener("click",()=>{
  const t=$("#qrText").value.trim();if(!t)return;
  try{const m=qrMatrix(t),Q=4,S=12,N=(m.n+Q*2)*S,cv=document.createElement("canvas");cv.width=cv.height=N;const g=cv.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,N,N);g.fillStyle="#000";
    for(let r=0;r<m.n;r++)for(let c=0;c<m.n;c++)if(m.dark(r,c))g.fillRect((c+Q)*S,(r+Q)*S,S,S);
    cv.toBlob(b=>{if(b)downloadFile(`${qrLabel}.png`,b,"image/png");},"image/png");
  }catch(e){toast("Zu lang für einen QR-Code");}
});
$("#lQr").addEventListener("click",()=>{const u=safeUrl($("#lUrl").value)||$("#lUrl").value.trim();openQr(u,$("#lLabel").value||"link");});

/* ---------- Output formats ---------- */
function openFormats(){renderFormats();$("#fmtDlg").showModal();}
function renderFormats(){
  $("#fmtRows").innerHTML=state.formats.map((f,i)=>`<div class="fmt-row"><input class="field" data-fmt-name="${i}" value="${esc(f.name)}" aria-label="Name des Formats"><button class="btn small danger" type="button" data-fmt-del="${i}">Entfernen</button>
    <label class="f wide">Formatvorgabe<textarea class="field" data-fmt-ins="${i}" placeholder="Wird beim Kopieren unter den Prompt gesetzt">${esc(f.instruction)}</textarea></label>
    <label class="f wide">Fertiger Prompt-Text <small>optional, mit Feldern wie {{Thema}}</small><textarea class="field" data-fmt-st="${i}" placeholder="z. B. Erstelle {{Anzahl=5}} … zu {{Thema}}">${esc(f.starter||"")}</textarea></label></div>`).join("")||`<span class="hint" style="margin:0">Keine Formate vorhanden.</span>`;
}
$("#fmtRows").addEventListener("change",e=>{
  const n=e.target.dataset.fmtName,i=e.target.dataset.fmtIns;
  if(n!==undefined){const v=e.target.value.trim();if(!v){toast("Der Name darf nicht leer sein");renderFormats();return;}state.formats[Number(n)].name=v;}
  else if(i!==undefined)state.formats[Number(i)].instruction=e.target.value;
  else if(e.target.dataset.fmtSt!==undefined)state.formats[Number(e.target.dataset.fmtSt)].starter=e.target.value;else return;
  commit();if($("#tplDlg").open)fillFormatSelect($("#pFormat").value);
});
$("#fmtRows").addEventListener("click",async e=>{
  const d=e.target.dataset.fmtDel;if(d===undefined)return;
  const f=state.formats[Number(d)],used=state.templates.filter(p=>p.format===f.id).length;
  if(!(await askConfirm(`Format „${f.name}“ entfernen?`,used?`${used} Prompt-Vorlage${used===1?"":"n"} verlieren dann ihre Formatvorgabe.`:"","Entfernen")))return;
  state.templates.forEach(p=>{if(p.format===f.id)p.format="";});state.formats.splice(Number(d),1);commit();renderFormats();if($("#tplDlg").open)fillFormatSelect("");
});
$("#fmtAdd").addEventListener("click",()=>{let id="format",n=2;while(formatById(state,id))id="format-"+n++;state.formats.push({id,name:"Neues Format",instruction:"",starter:""});commit();renderFormats();const ins=document.querySelectorAll("[data-fmt-name]");const last=ins[ins.length-1];if(last){last.focus();last.select();}});
$("#fmtOpen").addEventListener("click",openFormats);

/* ---------- Tool dialog ---------- */
let editingTool=null,toolColor="#888888";
function renderSwatches(){$("#oSwatches").innerHTML=PALETTE.map(c=>`<button type="button" class="swatch" style="background:${c}" data-swatch="${c}" aria-label="Farbe ${c}" aria-pressed="${c.toLowerCase()===toolColor.toLowerCase()}"></button>`).join("")+`<input type="color" id="oColor" value="${esc(toolColor)}" aria-label="Eigene Farbe">`;}
function openToolDlg(id){
  const t=id?toolById(id):null;editingTool=t?t.id:null;
  toolColor=t?t.color:PALETTE[state.tools.length%PALETTE.length];
  $("#toolDlgH").textContent=t?`${t.name} bearbeiten`:"Tool hinzufügen";
  $("#oName").value=t?t.name:"";$("#oWeb").value=t?t.web:"";$("#oApp").value=t?t.app:"";$("#oNote").value=t?t.note:"";
  $("#oPages").innerHTML=(t?t.pages||[]:[]).map(pageRow).join("");fillToolStd(t);fillToolAiTab(t);
  const n=state.tools.length+(t?0:1),cur=t?state.tools.indexOf(t):n-1;
  $("#oPos").innerHTML=Array.from({length:n},(_,i)=>`<option value="${i}"${i===cur?" selected":""}>${i+1}</option>`).join("");
  $("#oDelete").hidden=!t;renderSwatches();renderAttBox("#oAtt",t?"tool:"+t.id:"");$("#toolDlg").showModal();(t&&!t.web?$("#oWeb"):$("#oName")).focus();
}
function pageRow(pg){return `<div class="page-row" data-pid="${esc(pg.id||"")}"><input class="field" data-pn placeholder="Name, z. B. Deals" value="${esc(pg.name||"")}" aria-label="Name der Unterseite"><input class="field" data-pu inputmode="url" placeholder="https://…" value="${esc(pg.url||"")}" aria-label="Adresse der Unterseite"><button type="button" data-pdel aria-label="Unterseite entfernen">✕</button></div>`;}
$("#oPageAdd").addEventListener("click",()=>{$("#oPages").insertAdjacentHTML("beforeend",pageRow({}));$("#oPages .page-row:last-child [data-pn]").focus();});
$("#oPages").addEventListener("click",e=>{if(e.target.closest("[data-pdel]"))e.target.closest(".page-row").remove();});
$("#oSwatches").addEventListener("click",e=>{const b=e.target.closest("[data-swatch]");if(!b)return;toolColor=b.dataset.swatch;renderSwatches();});
$("#oSwatches").addEventListener("input",e=>{if(e.target.id==="oColor"){toolColor=e.target.value;document.querySelectorAll("[data-swatch]").forEach(b=>b.setAttribute("aria-pressed","false"));}});
$("#oSave").addEventListener("click",()=>{
  const name=$("#oName").value.trim();if(!name){$("#oName").focus();toast("Bitte einen Namen eingeben");return;}
  if(isBlockedUrl($("#oWeb").value)||isBlockedUrl($("#oApp").value)){toast("Dieses Adressformat ist aus Sicherheitsgründen gesperrt, z. B. lokale Dateien oder Systemprotokolle.");return;}
  const pages=[];
  for(const row of document.querySelectorAll("#oPages .page-row")){
    const pn=row.querySelector("[data-pn]").value.trim(),pu=row.querySelector("[data-pu]").value.trim();
    if(!pn&&!pu)continue;
    if(!pn||!pu){toast("Bitte bei jeder Unterseite Name und Adresse eintragen");(pn?row.querySelector("[data-pu]"):row.querySelector("[data-pn]")).focus();return;}
    if(isBlockedUrl(pu)||!safeUrl(pu)){toast(`Die Adresse von „${pn}“ ist ungültig oder aus Sicherheitsgründen gesperrt.`);row.querySelector("[data-pu]").focus();return;}
    pages.push({id:row.dataset.pid||uid(),name:pn,url:safeUrl(pu)});
  }
  {const bad=readRuleRows("#oRules").incomplete;if(bad){toast(RULE_INCOMPLETE);const el=bad.querySelector("[data-rcp] input");if(el)el.focus();return;}}
  const data=Object.assign({name,color:safeColor(toolColor),web:safeUrl($("#oWeb").value),app:safeUrl($("#oApp").value),note:$("#oNote").value.trim(),pages},readToolStd());
  {const was=editingTool?toolById(editingTool):null,a=ruleStamp(was?was.rules||[]:[]),b=ruleStamp(data.rules);
    if(a!==b)audit("regeln-geaendert",name,rulesAuditText(data.rules),{tool:editingTool||"",regelstand:b,vorher:a});
    const pa=profileStamp(was?was.profile:null),pb=profileStamp(data.profile);
    if(pa!==pb){data.profile.at=iso(new Date());audit("steckbrief-geaendert",name,profileAuditText(data.profile),{tool:editingTool||"",steckbrief:profileToJson(data.profile)||{}});}else if(was&&was.profile)data.profile.at=was.profile.at;}
  let t;
  if(editingTool){t=toolById(editingTool);Object.assign(t,data);state.tools.splice(state.tools.indexOf(t),1);}
  else{const base=normKey(name)||"tool";let id=base,k=2;while(toolById(id))id=base+"-"+k++;t=Object.assign({id},data);}
  state.tools.splice(Math.min(Number($("#oPos").value),state.tools.length),0,t);
  saveToolAiTab(t);
  /* templates that pointed to a removed sub page open the start page again */
  state.templates.forEach(p=>{if(p.toolId===t.id&&p.pageId&&!t.pages.some(pg=>pg.id===p.pageId))p.pageId="";});
  $("#toolDlg").close();commit();toast(editingTool?"Tool gespeichert":"Tool hinzugefügt");
});
$("#oDelete").addEventListener("click",async()=>{
  const t=toolById(editingTool);if(!t)return;
  const n=tplsOf(t.id).length;
  if(!(await askConfirm(`${t.name} entfernen?`,n?`${n} Vorlage${n===1?"":"n"} und die Schnellzugriffe bleiben erhalten und stehen danach unter „Allgemein“.`:"","Entfernen")))return;
  state.tools=state.tools.filter(x=>x.id!==t.id);dropToolAiTab(t.id,t.name);
  [state.quick,state.templates].forEach(arr=>arr.forEach(x=>{if(x.toolId===t.id){x.toolId="";if("pageId" in x)x.pageId="";}}));
  if(toolFilter===t.id)toolFilter="";$("#toolDlg").close();commit();toast("Tool entfernt");
});
/* drag and drop sorting of tools */
let dragId=null;
$("#keys").addEventListener("dragstart",e=>{const li=e.target.closest("li[data-tool]");if(!li)return;dragId=li.dataset.tool;li.classList.add("dragging");try{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",dragId);}catch(x){}});
$("#keys").addEventListener("dragover",e=>{const li=e.target.closest("li[data-tool]");if(!dragId||!li)return;e.preventDefault();document.querySelectorAll(".drop-before").forEach(x=>x.classList.remove("drop-before"));if(li.dataset.tool!==dragId)li.classList.add("drop-before");});
$("#keys").addEventListener("drop",e=>{const li=e.target.closest("li[data-tool]");if(!dragId||!li)return;e.preventDefault();const from=state.tools.findIndex(t=>t.id===dragId);const t=state.tools.splice(from,1)[0];const to=state.tools.findIndex(x=>x.id===li.dataset.tool);state.tools.splice(to<0?state.tools.length:to,0,t);dragId=null;commit();});
$("#keys").addEventListener("dragend",()=>{dragId=null;document.querySelectorAll(".dragging,.drop-before").forEach(x=>x.classList.remove("dragging","drop-before"));});

/* ---------- Quick link dialog ---------- */
let editingQuick=null;
function openQuickDlg(id){
  const q=id?state.quick.find(x=>x.id===id):null;editingQuick=q?q.id:null;
  $("#qlDlgH").textContent=q?"Button bearbeiten":"Button anlegen";
  $("#lLabel").value=q?q.label:"";$("#lUrl").value=q?q.url:"";$("#lTool").innerHTML=toolOptions(q?q.toolId:toolFilter,true);$("#lTool").value=q?q.toolId:(toolFilter||"");
  $("#lDelete").hidden=!q;$("#qlDlg").showModal();$("#lLabel").focus();
}
$("#lSave").addEventListener("click",()=>{
  const label=$("#lLabel").value.trim(),url=safeUrl($("#lUrl").value);
  if(!label){$("#lLabel").focus();toast("Bitte eine Beschriftung eingeben");return;}
  if(isBlockedUrl($("#lUrl").value)){$("#lUrl").focus();toast("Dieses Adressformat ist aus Sicherheitsgründen gesperrt, z. B. lokale Dateien oder Systemprotokolle.");return;}
  if(!url){$("#lUrl").focus();toast("Bitte eine gültige Adresse eingeben");return;}
  const data={label,url,toolId:$("#lTool").value};
  if(editingQuick)Object.assign(state.quick.find(x=>x.id===editingQuick),data);else state.quick.push(Object.assign({id:uid()},data));
  $("#qlDlg").close();commit();toast(editingQuick?"Button gespeichert":"Button angelegt");
});
$("#lDelete").addEventListener("click",async()=>{
  const q=state.quick.find(x=>x.id===editingQuick);if(!q||!(await askConfirm(`Button „${q.label}“ löschen?`)))return;
  state.quick=state.quick.filter(x=>x.id!==editingQuick);$("#qlDlg").close();commit();toast("Button gelöscht");
});

/* ---------- Settings ---------- */
function renderMe(){
  $("#meRows").innerHTML=state.prefs.me.map((m,i)=>`<div class="me-row"><input class="field" data-me-key="${i}" value="${esc(m.key)}" aria-label="Bezeichnung"><input class="field" data-me-val="${i}" value="${esc(m.value)}" placeholder="Wert" aria-label="Wert für ${esc(m.key)}"><button class="btn small danger" type="button" data-me-del="${i}" aria-label="${esc(m.key)} entfernen">Entfernen</button></div>`).join("");
}
$("#meRows").addEventListener("change",e=>{
  const k=e.target.dataset.meKey,v=e.target.dataset.meVal;
  if(k!==undefined){const val=e.target.value.trim();if(!val){toast("Die Bezeichnung darf nicht leer sein");renderMe();return;}state.prefs.me[Number(k)].key=val;}
  else if(v!==undefined)state.prefs.me[Number(v)].value=e.target.value;else return;
  commit();
});
$("#meRows").addEventListener("click",e=>{const d=e.target.dataset.meDel;if(d===undefined)return;state.prefs.me.splice(Number(d),1);commit();renderMe();});
$("#meAdd").addEventListener("click",()=>{state.prefs.me.push({key:"Neue Angabe",value:""});commit();renderMe();const inputs=document.querySelectorAll("[data-me-key]");const last=inputs[inputs.length-1];if(last){last.focus();last.select();}});
function renderAbout(){
  const isFile=location.protocol==="file:",path=isFile?decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/,"$1"):"";
  const bundled=/\/Contents\/Resources\//.test(path);
  $("#aboutBox").innerHTML=`<span>Rosetta-Version <b>${esc(VERSION_ANZEIGE)}</b>${APP?(APP_OS==="linux"?", in der Linux-App":APP_OS==="windows"?", in der Windows-App":", in der Mac-App"):isFile?", lokale Datei":""}</span>`+(path?`<span>Geladen aus: <code>${esc(path)}</code></span>`:"")
    +(bundled?`<span class="warn">Die App nutzt ihre eingebaute Kopie, weil sie im Repo-Ordner keine web/cockpit.html gefunden hat. Bitte im Repo „bash app/build.sh“ ausführen.</span>`:"");
}
$("#syncPill").addEventListener("click",()=>{renderSync();renderAuditSet();applyTheme();renderMe();renderTableStore();renderAbout();renderPrivacy();if(aiCanRun())appPost({type:"secretStatus"});$("#setDlg").showModal();if(syncMode==="cloud")renderVersions();});
/* Stufe D: AI models. Keys never pass through the page's state: they go straight to the host's keychain */
const aiCanRun=()=>APP_FEATURES.includes("ki");let aiKeys={};
function renderAi(){
  if(!state.prefs.ai)state.prefs.ai=normAi();const a=state.prefs.ai;if(!$("#aiOn"))return;
  $("#aiOn").checked=a.on;$("#aiOn").disabled=!aiCanRun();
  $("#aiOnHint").textContent=aiCanRun()?(a.on?"an":"aus (Standard)"):"nur in der Rosetta-App (Mac, Windows, Linux)";
  $("#aiCfg").hidden=!a.on||!aiCanRun();
  if(document.activeElement!==$("#aiLocalModel"))$("#aiLocalModel").value=a.localModel;
  if(document.activeElement!==$("#aiLocalUrl"))$("#aiLocalUrl").value=a.localUrl;
  $("#aiModel").value=a.anthropicModel;$("#aiChatCloud").checked=a.chatCloud;$("#aiPlan").checked=a.plan;if(document.activeElement!==$("#aiProtect"))$("#aiProtect").value=(a.protect||[]).join("\n");renderPseudoCfg();
  $("#aiKeyState").textContent=aiKeys.anthropic?"hinterlegt ✓":"nicht hinterlegt";$("#aiKeyDrop").hidden=!aiKeys.anthropic;
}
window.__appSecrets=s=>{aiKeys=s&&typeof s==="object"?s:{};renderAi();};
$("#aiOn").addEventListener("change",e=>{state.prefs.ai.on=e.target.checked;audit("einstellung",L("KI-Modelle","AI models"),e.target.checked?L("KI-Schritte erlaubt.","AI steps allowed."):L("KI-Schritte ausgeschaltet.","AI steps switched off."));if(e.target.checked&&aiCanRun())appPost({type:"secretStatus"});commit();renderAi();toast(e.target.checked?"KI-Schritte sind erlaubt":"KI-Schritte sind aus. Abläufe halten vor jedem KI-Schritt an.");});
$("#aiProtect").addEventListener("change",e=>{state.prefs.ai.protect=e.target.value.split("\n").map(x=>x.trim()).filter(Boolean).slice(0,500);commit();toast(`Schutzliste gespeichert (${state.prefs.ai.protect.length} Begriffe)`);});
/* Was wird geschützt? Kategorien, eigene Variablen, sensible Stichworte */
function renderPseudoCfg(){const box=$("#pseudoCfg");if(!box)return;const a=state.prefs.ai,c=pseudoCats(a);
  const sub=$("#pseudoCats");if(!sub.dataset.built){sub.innerHTML=Object.keys(PSEUDO_CATS).map(k=>`<label class="ai-check"><input type="checkbox" data-pcat="${k}"> ${esc(PSEUDO_CATS[k][0])}${PSEUDO_CATS[k][2]?` <small>${esc(PSEUDO_CATS[k][2])}</small>`:""}</label>`).join("");sub.dataset.built="1";}
  sub.querySelectorAll("[data-pcat]").forEach(i=>{i.checked=c[i.dataset.pcat];});
  const vs=pseudoAllVars(state);$("#pseudoVarsN").textContent=`${vs.filter(v=>pseudoVarOn(state,v.key,v.name)).length} von ${vs.length} geschützt`;
  $("#pseudoVars").innerHTML=vs.length?vs.map(v=>`<label class="ai-check"><input type="checkbox" data-pvar="${esc(v.key)}"${pseudoVarOn(state,v.key,v.name)?" checked":""}> {{${esc(v.name)}}}</label>`).join(""):`<span class="hint">Noch keine Variablen in Vorlagen oder Abläufen.</span>`;
  if(document.activeElement!==$("#pseudoSens"))$("#pseudoSens").value=(a.sensitive&&a.sensitive.length?a.sensitive:PSEUDO_SENSITIVE).join(", ");
  $("#pseudoSensRow").hidden=!c.sensibel;$("#pseudoMcp").checked=a.mcp!==false;}
$("#pseudoCfg")&&$("#pseudoCfg").addEventListener("change",e=>{const a=state.prefs.ai,t=e.target;
  if(t.dataset.pcat){a.cats=Object.assign({},a.cats||{},{[t.dataset.pcat]:t.checked});commit();audit(t.checked?"pseudonym-an":"pseudonym-aus",L("Pseudonymisierung","Pseudonymization"),L(`${PSEUDO_CATS[t.dataset.pcat][0]}: ${t.checked?"werden vor dem Senden ersetzt":"werden nicht mehr ersetzt"}.`,`${RosettaI18n.t(PSEUDO_CATS[t.dataset.pcat][0])}: ${t.checked?"replaced before sending":"no longer replaced"}.`));renderPseudoCfg();toast(`${PSEUDO_CATS[t.dataset.pcat][0]}: ${t.checked?"werden geschützt":"nicht mehr geschützt"}`);return;}
  if(t.dataset.pvar){const vs=pseudoAllVars(state);a.vars=vs.filter(v=>v.key===t.dataset.pvar?t.checked:pseudoVarOn(state,v.key,v.name)).map(v=>v.key);commit();renderPseudoCfg();return;}
  if(t.id==="pseudoSens"){a.sensitive=t.value.split(/[,\n]/).map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,200);commit();toast(`${a.sensitive.length} sensible Stichworte gespeichert`);return;}
  if(t.id==="pseudoMcp"){a.mcp=t.checked;commit();audit(t.checked?"pseudonym-an":"pseudonym-aus","Claude Desktop (MCP)",t.checked?L("Gibt nur Platzhalter aus.","Outputs placeholders only."):L("Gibt Klartext aus.","Outputs plain text."));toast(t.checked?"Claude Desktop bekommt nur Platzhalter":"Achtung: Claude Desktop bekommt Klartext");}});
$("#aiChatCloud").addEventListener("change",e=>{state.prefs.ai.chatCloud=e.target.checked;commit();audit(e.target.checked?"cloud-erlaubt":"cloud-entzogen","Chat",e.target.checked?L("Der Chat darf an Anthropic senden, wenn die Person es im Gespräch wählt.","The chat may send to Anthropic when the person picks it in the conversation."):L("Der Chat nutzt nur noch das lokale Modell.","The chat only uses the local model."));toast(e.target.checked?"Der Chat darf an Anthropic senden, wenn du es im Chat auswählst.":"Der Chat nutzt nur noch das lokale Modell.");});
$("#aiPlan").addEventListener("change",e=>{state.prefs.ai.plan=e.target.checked;commit();audit("einstellung",L("Plan vor Wirkung","Plan before effect"),e.target.checked?L("An. Die KI im Chat braucht einen freigegebenen Plan, bevor sie etwas anlegt oder in Tabs auslöst.","On. The AI in the chat needs an approved plan before it creates anything or triggers anything in tabs."):L("Aus. Es gelten nur noch die einzelnen Freigaben.","Off. Only the individual approvals apply."));toast(e.target.checked?L("Ab der nächsten Aufgabe legt die KI erst einen Plan vor.","From the next task on, the AI presents a plan first."):L("Ohne Plan. Du gibst weiter jede Aktion einzeln frei.","Without a plan. You still approve every action individually."));});
$("#aiModel").addEventListener("change",e=>{state.prefs.ai.anthropicModel=e.target.value;commit();audit("einstellung",L("KI-Modelle","AI models"),L(`Anthropic-Modell: ${e.target.value}.`,`Anthropic model: ${e.target.value}.`));toast("Modell gespeichert");});
$("#aiLocalModel").addEventListener("change",e=>{state.prefs.ai.localModel=e.target.value.trim().slice(0,80);commit();});
$("#aiLocalUrl").addEventListener("change",e=>{const v=e.target.value.trim();if(v&&!localAiUrl(v)){toast("Nur Adressen auf diesem Gerät, z. B. http://localhost:11434");e.target.value=state.prefs.ai.localUrl;return;}state.prefs.ai.localUrl=v||AI_LOCAL_URL;commit();});
$("#aiKeySave").addEventListener("click",()=>{const k=$("#aiKey").value.trim();if(!k){toast("Bitte den Schlüssel einfügen");return;}audit("einstellung",L("KI-Modelle","AI models"),L("Anthropic-Schlüssel hinterlegt (der Schlüssel selbst steht nicht im Protokoll).","Anthropic key stored (the key itself is not in the log)."));appPost({type:"secretSet",provider:"anthropic",key:k});$("#aiKey").value="";});
$("#aiKeyDrop").addEventListener("click",()=>{audit("einstellung",L("KI-Modelle","AI models"),L("Anthropic-Schlüssel entfernt.","Anthropic key removed."));appPost({type:"secretSet",provider:"anthropic",key:""});});
$("#kiTasks").addEventListener("change",e=>{state.prefs.kiTasks=e.target.checked;commit();toast(e.target.checked?"Die KI darf jetzt Aufgaben lesen und vorschlagen":"Aufgaben sind für die KI wieder gesperrt");});
$("#kiNotes").addEventListener("change",e=>{state.prefs.kiNotes=e.target.checked;commit();toast(e.target.checked?"Die KI darf jetzt Notizen lesen und Entwürfe vorschlagen":"Notizen sind für die KI wieder gesperrt");});
$("#invSeg")&&$("#invSeg").addEventListener("click",e=>{const b=e.target.closest("[data-inv-set]");if(!b)return;const on=b.dataset.invSet==="an";if(on===inventoryOn(state))return;state.prefs.inventory=on;audit("einstellung",L("Inventar und Landkarte","Inventory and map"),on?L("Eingeschaltet.","Switched on."):L("Ausgeschaltet. Steckbriefe bleiben gespeichert.","Switched off. Profiles stay saved."),{inventar:on});commit();});
$("#tabSeg").addEventListener("click",e=>{const b=e.target.closest("[data-tabs-set]");if(!b)return;state.prefs.inTabs=b.dataset.tabsSet==="in";commit();});
$("#themeSeg").addEventListener("click",e=>{const b=e.target.closest("[data-theme-set]");if(!b)return;state.prefs.theme=b.dataset.themeSet;commit();});
$("#langSeg")&&$("#langSeg").addEventListener("click",e=>{const b=e.target.closest("[data-lang-set]");if(!b||!window.RosettaI18n)return;state.prefs.lang=b.dataset.langSet;commit();RosettaI18n.set(b.dataset.langSet);});
$("#fileConnect").addEventListener("click",connectFile);
$("#fileDisconnect").addEventListener("click",disconnectFile);
$("#resumeFile").addEventListener("click",resumeFile);
$("#hudConnect").addEventListener("click",connectHud);
$("#hudResume").addEventListener("click",resumeHud);
$("#hudDisconnect").addEventListener("click",disconnectHud);
$("#exportHtml").addEventListener("click",exportHtml);
$("#backupNow").addEventListener("click",exportHtml);
$("#backupConnect").addEventListener("click",connectFile);
document.addEventListener("click",e=>{if(e.target.id==="retrySave"){retryDelay=0;flushRemote();}});
$("#backupLater").addEventListener("click",()=>{state.prefs.backupSnooze=Date.now();commit();});
/* versions */
async function renderVersions(){
  const el=$("#verList");if(!verCol){el.innerHTML="";return;}
  el.innerHTML=`<span class="hint" style="margin:0">Lädt …</span>`;
  try{
    const s=await verCol.orderBy("at","desc").limit(30).get();
    const f=new Intl.DateTimeFormat(isEn()?"en-GB":"de-DE",{weekday:"short",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    el.innerHTML=s.docs.length?s.docs.map(d=>{const v=d.data();return `<div class="ver-row"><span><b>${esc(f.format(Number(v.at)||0))}</b> <span class="hint" style="margin:0">${esc(v.label||"")}, ${Number(v.count)||0} Vorlagen</span></span><button class="btn small" type="button" data-restore="${esc(d.id)}">Wiederherstellen</button></div>`;}).join("")
      :`<span class="hint" style="margin:0">Noch keine Versionen. Die erste entsteht mit der nächsten Änderung.</span>`;
  }catch(e){el.innerHTML=`<span class="hint" style="margin:0">Versionen konnten gerade nicht geladen werden.</span>`;}
}
$("#verList").addEventListener("click",async e=>{
  const id=e.target.dataset&&e.target.dataset.restore;if(!id||!verCol)return;
  try{const d=await verCol.doc(id).get();if(!d.exists)return;const v=d.data();
    if(!(await askConfirm("Diese Version wiederherstellen?","Der jetzige Stand wird vorher selbst als Version gesichert, du kannst also jederzeit zurück.","Wiederherstellen")))return;
    await snapshot("Vor Wiederherstellung",true);
    state=normalize(clone(v.state));toolFilter="";commit();renderMe();renderVersions();toast("Version wiederhergestellt");
  }catch(x){toast("Wiederherstellen hat nicht geklappt");}
});
$("#verNow").addEventListener("click",async()=>{await snapshot("Von Hand gesichert",true);renderVersions();toast("Version gespeichert");});
const backupText=()=>JSON.stringify({cockpit:3,exportedAt:new Date().toISOString(),state},null,2);
$("#exportCopy").addEventListener("click",async()=>{if(await copyText(backupText())){state.prefs.lastBackup=Date.now();commit();toast("Sicherung kopiert");}else{$("#importText").value=backupText();$("#importText").select();toast("Text markiert, jetzt kopieren");}});
$("#importBtn").addEventListener("click",async()=>{
  const raw=$("#importText").value.trim();if(!raw){toast("Füge zuerst eine Sicherung ein");return;}
  try{const o=JSON.parse(raw),s=o&&o.state?o.state:o;if(!s||!Array.isArray(s.tools))throw 0;
    if(!(await askConfirm("Aktuellen Stand durch die Sicherung ersetzen?","","Ersetzen")))return;
    await snapshot("Vor dem Einspielen einer Sicherung",true);
    state=normalize(clone(s));toolFilter="";$("#importText").value="";commit();renderMe();toast("Sicherung übernommen");
  }catch(e){toast("Das ist keine gültige Rosetta-Sicherung. Für Vorlagenpakete bitte „Pakete“ nutzen.");}
});
$("#resetAll").addEventListener("click",async()=>{if(!(await askConfirm("Alles auf den Ausgangszustand zurücksetzen?","Tools, Schnellzugriffe und Vorlagen werden ersetzt. Das lässt sich nicht rückgängig machen.","Zurücksetzen")))return;await snapshot("Vor dem Zurücksetzen",true);const theme=state.prefs.theme,me=state.prefs.me;state=defaults();state.prefs.theme=theme;state.prefs.me=me;toolFilter="";commit();audit("einstellung","Rosetta",L("Alles auf Anfang gesetzt (Tools, Schnellzugriffe, Vorlagen ersetzt).","Everything reset (tools, quick links, templates replaced)."));$("#setDlg").close();toast("Zurückgesetzt");});

/* ---------- Tasks by calendar week ---------- */
let viewWeek=weekKey(new Date());
const todayKey=()=>weekKey(new Date());
const qMatch=s=>!query||query.toLowerCase().split(/\s+/).filter(Boolean).every(x=>String(s).toLowerCase().includes(x));
function absencesInWeek(key){const m=weekMonday(key),s=new Date(m);s.setDate(m.getDate()+6);const a=iso(m),b=iso(s);return state.absences.filter(x=>x.from<=b&&x.to>=a);}
const fmtDay=v=>{const d=isoToDate(v);return `${["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]} ${dm(d)}${d.getFullYear()}`;};
const fmtShort=v=>dm(isoToDate(v));
const repLine=r=>`${r.name}${r.scope?`: ${r.scope}`:""}${r.contact?` (${r.contact})`:""}`;
function todoItem(t,opts){
  const nx=shiftWeek(t.week,1);
  return `<li class="todo${t.done?" done":""}" data-task="${esc(t.id)}"><input type="checkbox" data-tdone${t.done?" checked":""} aria-label="Erledigt"><input class="ttext" data-ttext value="${esc(t.text)}" aria-label="Aufgabe">${opts&&opts.week?`<span class="tweek">KW ${weekNum(t.week)}</span>`:""}${taskFlowChip(t)}`+
    (opts&&opts.take?`<button class="tk-btn" type="button" data-ttake>In diese Woche</button>`:t.done?"":`<button class="tk-btn" type="button" data-tnext title="Auf KW ${weekNum(nx)} verschieben">→ KW ${weekNum(nx)}</button>`)+
    `<button class="tk-btn del" type="button" data-tdel aria-label="Aufgabe löschen">✕</button></li>`;
}
function renderTodo(){
  if(area!=="todo"||!PLAN_OK)return;
  const wk=viewWeek,cur=todayKey(),list=state.tasks.filter(t=>t.week===wk&&qMatch(t.text));
  const open=list.filter(t=>!t.done),done=list.filter(t=>t.done);
  $("#wkLabel").textContent=`KW ${weekNum(wk)} · ${weekRange(wk)}`;
  $("#wkToday").hidden=wk===cur;
  $("#wkCount").textContent=`${open.length} offen${done.length?`, ${done.length} erledigt`:""}`;
  $("#todoInput").placeholder=`Neue Aufgabe für KW ${weekNum(wk)}, Enter zum Hinzufügen`;
  {const sel=$("#todoFlow"),v=sel.value,act=(state.flows||[]).filter(f=>f.status!=="entwurf").sort((a,b)=>a.title.localeCompare(b.title,"de"));sel.innerHTML=`<option value="">Ohne Ablauf</option>`+act.map(f=>`<option value="${esc(f.id)}">${tUI("Ablauf")}: ${esc(f.title)}</option>`).join("");sel.value=act.some(f=>f.id===v)?v:"";sel.hidden=!act.length;}
  const ab=absencesInWeek(wk);
  $("#wkAway").hidden=!ab.length;
  if(ab.length)$("#wkAway").textContent=ab.map(x=>`${x.reason} ${fmtShort(x.from)}–${fmtShort(x.to)}`+(x.reps.length?` · Vertretung: ${x.reps.map(r=>r.name+(r.scope?` (${r.scope})`:"")).join(", ")}`:" · Noch keine Vertretung eingetragen.")).join(" | ");
  $("#todoList").innerHTML=open.length?open.map(t=>todoItem(t)).join(""):`<li class="todo-empty">${query?"Keine passende Aufgabe in dieser Woche.":"Keine offenen Aufgaben in dieser Woche."}</li>`;
  $("#todoDone").hidden=!done.length;$("#todoDoneCnt").textContent=`(${done.length})`;$("#todoDoneList").innerHTML=done.map(t=>todoItem(t)).join("");
  /* open tasks of past weeks can be taken over with one click */
  const old=wk>=cur?state.tasks.filter(t=>!t.done&&t.week<cur&&qMatch(t.text)):[];
  $("#todoOld").hidden=!old.length;$("#todoOldCnt").textContent=`(${old.length})`;
  $("#todoOldList").innerHTML=old.sort((a,b)=>a.week.localeCompare(b.week)).map(t=>todoItem(t,{week:true,take:true})).join("");
}
function addTask(){
  const v=$("#todoInput").value.trim();if(!v)return;
  state.tasks.push(normTasks([{id:uid(),text:v,week:viewWeek,flowId:$("#todoFlow").value}])[0]);$("#todoInput").value="";$("#todoFlow").value="";commit();$("#todoInput").focus();
}
$("#todoAdd").addEventListener("click",addTask);
$("#todoInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addTask();}else if(e.key==="Escape")$("#todoInput").value="";});
$("#wkPrev").addEventListener("click",()=>{viewWeek=shiftWeek(viewWeek,-1);renderTodo();});
$("#wkNext").addEventListener("click",()=>{viewWeek=shiftWeek(viewWeek,1);renderTodo();});
$("#wkToday").addEventListener("click",()=>{viewWeek=todayKey();renderTodo();});
let taskTimer=null;
$("#todoArea").addEventListener("input",e=>{
  if(!e.target.matches("[data-ttext]"))return;const t=state.tasks.find(x=>x.id===e.target.closest("[data-task]").dataset.task);if(!t)return;
  t.text=e.target.value;clearTimeout(taskTimer);taskTimer=setTimeout(()=>{t.text=normTasks([t])[0]?normTasks([t])[0].text:t.text;persist();},500);
});
$("#todoArea").addEventListener("change",e=>{
  const li=e.target.closest("[data-task]");if(!li)return;const t=state.tasks.find(x=>x.id===li.dataset.task);if(!t)return;
  if(e.target.matches("[data-tdone]")){t.done=e.target.checked;t.doneAt=t.done?Date.now():0;commit();}
  else if(e.target.matches("[data-ttext]")&&!e.target.value.trim()){state.tasks=state.tasks.filter(x=>x!==t);commit();}
});
$("#todoArea").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("[data-ttext]")){e.preventDefault();e.target.blur();}});
$("#todoArea").addEventListener("click",e=>{
  const li=e.target.closest("[data-task]");if(!li)return;const t=state.tasks.find(x=>x.id===li.dataset.task);if(!t)return;
  if(e.target.closest("[data-tnext]")){t.week=shiftWeek(t.week,1);commit();toast(`Nach KW ${weekNum(t.week)} verschoben`);}
  else if(e.target.closest("[data-ttake]")){t.week=viewWeek;commit();}
  else if(e.target.closest("[data-tdel]")){state.tasks=state.tasks.filter(x=>x!==t);commit();toast("Aufgabe gelöscht");}
});
/* ---------- Meine Aufgaben: eigenes Feld über den Tools, auf- und zuklappbar (Wahl in einstellungen/cockpit.json) ----------
   Zeigt die offenen Aufgaben dieser Woche und offene aus früheren Wochen. Abhaken, neu anlegen, Ablauf starten. */
const MY_TASKS_MAX=8;
function renderMyTasks(){
  const box=$("#myTasks");if(!box)return;
  box.hidden=!PLAN_OK;if(!PLAN_OK)return;
  if(box.open!==(state.prefs.tasksOpen!==false))box.open=state.prefs.tasksOpen!==false;
  const cur=todayKey(),open=state.tasks.filter(t=>!t.done&&t.week<=cur).sort((a,b)=>a.week.localeCompare(b.week));
  const doneNow=state.tasks.filter(t=>t.done&&t.week===cur).length;
  $("#myTasksCnt").textContent=open.length?String(open.length):"";
  $("#myTasksCnt").title=`${open.length} offen${doneNow?`, ${doneNow} erledigt`:""}`;
  const shown=open.slice(0,MY_TASKS_MAX);
  $("#myTasksList").innerHTML=shown.length?shown.map(t=>`<li class="mt-item" data-mytask="${esc(t.id)}"><label><input type="checkbox" data-mydone aria-label="Erledigt"><span data-no-i18n>${esc(t.text)}</span></label>${t.week<cur?`<span class="tweek">KW ${weekNum(t.week)}</span>`:""}${taskFlowChip(t)}</li>`).join("")+
    (open.length>shown.length?`<li class="mt-more"><button class="link-btn" type="button" data-area="todo">+ ${open.length-shown.length} weitere</button></li>`:"")
    :`<li class="mt-empty">${doneNow?"Alles erledigt für diese Woche.":"Keine offenen Aufgaben."}</li>`;
}
if($("#myTasks")){
  $("#myTasks").addEventListener("toggle",()=>{const o=$("#myTasks").open;if((state.prefs.tasksOpen!==false)!==o){state.prefs.tasksOpen=o;commit();}});
  $("#myTasksList").addEventListener("change",e=>{if(!e.target.matches("[data-mydone]"))return;const t=state.tasks.find(x=>x.id===e.target.closest("[data-mytask]").dataset.mytask);if(!t)return;
    t.done=true;t.doneAt=Date.now();const li=e.target.closest("li");li.classList.add("done");setTimeout(commit,250);});
  $("#myTaskInput").addEventListener("keydown",e=>{if(e.key==="Escape"){e.target.value="";return;}if(e.key!=="Enter")return;e.preventDefault();const v=e.target.value.trim();if(!v)return;
    state.tasks.push(normTasks([{id:uid(),text:v,week:todayKey()}])[0]);e.target.value="";commit();toast("Aufgabe angelegt");});
  $("#myTasksAll").addEventListener("click",()=>{area="todo";viewWeek=todayKey();render();});
}
$("#todoOldAll").addEventListener("click",()=>{const cur=todayKey();let n=0;state.tasks.forEach(t=>{if(!t.done&&t.week<cur){t.week=viewWeek;n++;}});commit();toast(`${n} Aufgabe${n===1?"":"n"} übernommen`);});

/* ---------- Absences, substitutes, protocols, handover ---------- */
function absState(a){const t=iso(new Date());if(a.to<t)return "past";if(a.from<=t)return "now";return "next";}
function absStateText(a){const s=absState(a);if(s==="now")return "läuft";if(s==="past")return "vorbei";const d=Math.round((isoToDate(a.from)-isoToDate(iso(new Date())))/86400000);return d===1?"ab morgen":`in ${d} Tagen`;}
function renderAwayChip(){
  const t=iso(new Date()),soon=iso(new Date(Date.now()+14*86400000));
  const a=state.absences.filter(x=>x.to>=t&&x.from<=soon).sort((x,y)=>x.from.localeCompare(y.from))[0],chip=$("#awayChip");
  chip.hidden=!a||!PLAN_OK;if(!a)return;
  chip.textContent=`${absState(a)==="now"?`${a.reason} bis ${fmtShort(a.to)}`:`${a.reason} ab ${fmtShort(a.from)}`}${a.reps.length?` · Vertretung: ${a.reps.map(r=>r.name).join(", ")}`:" · Vertretung fehlt noch"}`;
  chip.dataset.abs=a.id;
}
$("#awayChip").addEventListener("click",()=>{area="notes";render();});
function renderNotes(){
  if(area!=="notes"||!PLAN_OK)return;
  const abs=state.absences.slice().sort((a,b)=>(absState(a)==="past")-(absState(b)==="past")||(absState(a)==="past"?b.from.localeCompare(a.from):a.from.localeCompare(b.from)));
  const card=a=>{const h=state.notes.find(n=>n.absenceId===a.id);return `<div class="abs-card${absState(a)==="past"?" past":""}"><div class="when">${esc(a.reason)} · ${esc(fmtDay(a.from))} – ${esc(fmtDay(a.to))}<span class="state">${esc(absStateText(a))}</span></div>`+
    (a.reps.length?`<ul>${a.reps.map(r=>`<li>${esc(repLine(r))}</li>`).join("")}</ul>`:`<span class="hint" style="margin:0">Noch keine Vertretung eingetragen.</span>`)+
    `<div class="acts"><button class="btn small${h?"":" primary"}" type="button" data-handover="${esc(a.id)}">${h?"Übergabe öffnen":"Übergabe erstellen"}</button><button class="btn small" type="button" data-abs="${esc(a.id)}">Bearbeiten</button></div></div>`;};
  const act=abs.filter(a=>absState(a)!=="past"),past=abs.filter(a=>absState(a)==="past");
  $("#absList").innerHTML=(act.length?act.map(card).join(""):`<p class="abs-empty">Keine Abwesenheit geplant. Trag deinen Urlaub ein, dann ist klar, wer wann zuständig ist.</p>`)+
    (past.length?`<details class="box" style="margin-top:8px"><summary><span class="chev" aria-hidden="true"></span><span>Vergangene</span><span class="cnt">(${past.length})</span></summary><div class="box-body" style="display:grid;gap:8px">${past.map(card).join("")}</div></details>`:"");
  const prts=state.templates.filter(p=>p.kind==="protokoll").sort((a,b)=>(b.fav-a.fav)||a.title.localeCompare(b.title,"de"));
  $("#prtRow").innerHTML=`<span class="hint" style="margin:0">Neue Notiz aus Vorlage:</span>`+prts.map(p=>`<button class="prt-chip" type="button" data-use="${esc(p.id)}">${p.fav?"★ ":""}${esc(p.title)}</button>`).join("")+
    `<button class="prt-chip ghost" type="button" data-prt-blank>Leer</button><button class="prt-chip ghost" type="button" data-prt-new>Eigene Vorlage</button>`;
  const notes=state.notes.filter(n=>qMatch(n.title+" "+noteOutput(state,n,false)+" "+NOTE_KINDS[n.kind])).sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title,"de"));
  $("#noteList").innerHTML=notes.length?notes.map(n=>{const first=noteOutput(state,n,true).split("\n").map(s=>s.trim()).find(Boolean)||"";return `<li><button class="note-item" type="button" data-note="${esc(n.id)}"><b>${esc(n.title)}</b><span class="meta"><span class="note-kind ${n.kind}">${NOTE_KINDS[n.kind]}</span>${esc(fmtDay(n.date))}${n.flowId&&flowById(n.flowId)?` · Ablauf: ${esc(flowById(n.flowId).title)}`:""}${attCount("protokoll",n.id)}</span>${first?`<span class="prev">${esc(first)}</span>`:""}</button></li>`;}).join("")
    :`<li class="note-empty">${query?"Keine passende Notiz.":"Noch keine Notizen. Lege eine an, oder erstelle links eine Übergabe."}</li>`;
}
$("#notesArea").addEventListener("click",e=>{
  if(e.target.closest("[data-prt-blank]")){openNoteDlg(null);return;}
  if(e.target.closest("[data-prt-new]")){openTplDlg(null,{kind:"protokoll"});return;}
  const n=e.target.closest("[data-note]"),a=e.target.closest("[data-abs]"),h=e.target.closest("[data-handover]");
  if(n)openNoteDlg(n.dataset.note);else if(a)openAbsDlg(a.dataset.abs);else if(h)openHandover(h.dataset.handover);
});
$("#absNew").addEventListener("click",()=>openAbsDlg(null));

/* absence dialog */
let editingAbs=null;
function repRow(r){return `<div class="rep"><input class="field" data-rn list="repNames" placeholder="Name" value="${esc(r.name||"")}" aria-label="Name der Vertretung"><input class="field" data-rc placeholder="E-Mail oder Telefon" value="${esc(r.contact||"")}" aria-label="Kontakt"><input class="field" data-rs placeholder="Zuständig für, z. B. Kurse, HubSpot" value="${esc(r.scope||"")}" aria-label="Zuständig für"><button type="button" data-rdel aria-label="Vertretung entfernen">✕</button></div>`;}
function openAbsDlg(id){
  const a=id?state.absences.find(x=>x.id===id):null;editingAbs=a?a.id:null;
  $("#absH").textContent=a?"Abwesenheit bearbeiten":"Abwesenheit eintragen";
  const t=iso(new Date());$("#aReason").value=a?a.reason:"Urlaub";if(!$("#aReason").value)$("#aReason").value="Sonstiges";
  $("#aFrom").value=a?a.from:t;$("#aTo").value=a?a.to:t;
  $("#aReps").innerHTML=(a&&a.reps.length?a.reps:[{}]).map(repRow).join("");
  const names=[...new Set(state.absences.flatMap(x=>x.reps.map(r=>r.name)))];$("#repNames").innerHTML=names.map(n=>`<option value="${esc(n)}">`).join("");
  $("#aDelete").hidden=!a;$("#absDlg").showModal();$("#aFrom").focus();
}
$("#aRepAdd").addEventListener("click",()=>{$("#aReps").insertAdjacentHTML("beforeend",repRow({}));$("#aReps .rep:last-child [data-rn]").focus();});
$("#aReps").addEventListener("click",e=>{if(e.target.closest("[data-rdel]"))e.target.closest(".rep").remove();});
/* a name used before fills contact and scope */
$("#aReps").addEventListener("change",e=>{if(!e.target.matches("[data-rn]"))return;const row=e.target.closest(".rep"),prev=state.absences.flatMap(x=>x.reps).reverse().find(r=>r.name===e.target.value.trim());if(prev){const c=row.querySelector("[data-rc]"),s=row.querySelector("[data-rs]");if(!c.value)c.value=prev.contact;if(!s.value)s.value=prev.scope;}});
function saveAbs(){
  const from=$("#aFrom").value,to=$("#aTo").value||from;
  if(!from){toast("Bitte ein Datum für den Beginn wählen");$("#aFrom").focus();return null;}
  const reps=[...document.querySelectorAll("#aReps .rep")].map(r=>({name:r.querySelector("[data-rn]").value,contact:r.querySelector("[data-rc]").value,scope:r.querySelector("[data-rs]").value}));
  const data=normAbsences([{id:editingAbs||uid(),reason:$("#aReason").value,from,to,reps}])[0];
  const i=state.absences.findIndex(x=>x.id===data.id);if(i>=0)state.absences[i]=data;else state.absences.push(data);
  commit();$("#absDlg").close();return data;
}
$("#aSave").addEventListener("click",()=>{if(saveAbs())toast("Abwesenheit gespeichert");});
$("#aHandover").addEventListener("click",()=>{const a=saveAbs();if(a)openHandover(a.id);});
$("#aDelete").addEventListener("click",async()=>{
  const a=state.absences.find(x=>x.id===editingAbs);if(!a)return;
  if(!(await askConfirm(`${a.reason} ${fmtShort(a.from)}–${fmtShort(a.to)} löschen?`,"Eine bereits erstellte Übergabe bleibt als Notiz erhalten.","Löschen")))return;
  state.absences=state.absences.filter(x=>x!==a);commit();$("#absDlg").close();toast("Abwesenheit gelöscht");
});

/* handover: built from period, substitutes and open tasks, then freely editable */
function handoverText(a){
  /* only open tasks of the calendar weeks the absence touches */
  const w1=weekKey(isoToDate(a.from)),w2=weekKey(isoToDate(a.to));
  const open=state.tasks.filter(t=>!t.done&&t.week>=w1&&t.week<=w2).sort((x,y)=>x.week.localeCompare(y.week));
  const byWeek=new Map();open.forEach(t=>{if(!byWeek.has(t.week))byWeek.set(t.week,[]);byWeek.get(t.week).push(t.text);});
  const L=[`Zeitraum: ${fmtDay(a.from)} bis ${fmtDay(a.to)}`,`Grund: ${a.reason}`,"Übergabe von: {{Mein Name}}","","Vertretung"];
  L.push(...(a.reps.length?a.reps.map(r=>`- ${repLine(r)}`):["- noch offen"]));
  L.push("",`Offene Aufgaben im Zeitraum (KW ${weekNum(w1)}${w2!==w1?`–${weekNum(w2)}`:""})`);
  if(byWeek.size)[...byWeek.keys()].forEach(k=>{L.push(`KW ${weekNum(k)} (${weekRange(k)})`);byWeek.get(k).forEach(x=>L.push(`- [ ] ${x}`));});else L.push("- keine");
  L.push("","Laufende Themen und Stand","{{Laufende Themen und Stand}}","","Wichtige Termine im Zeitraum","{{Wichtige Termine}}","","Ablage, Zugänge und Ansprechpersonen","{{Ablage und Zugänge}}","","Was bis zu meiner Rückkehr warten kann","{{Was warten kann}}");
  return L.join("\n");
}
function openHandover(absId){
  const a=state.absences.find(x=>x.id===absId);if(!a)return;
  const ex=state.notes.find(n=>n.absenceId===a.id);if(ex){openNoteDlg(ex.id);return;}
  openNoteDlg(null,{kind:"uebergabe",title:`Übergabe ${a.reason} ${fmtShort(a.from)}–${fmtShort(a.to)}${isoToDate(a.to).getFullYear()}`,date:iso(new Date()),text:handoverText(a),absenceId:a.id});
}

/* protocol dialog: fields like a template (mask left, finished text right) */
let editingNote=null,notePreset=null,noteDirty=false,nVals={};
const PROTOCOL_START="Datum: {{Datum}}\nTeilnehmende: {{Teilnehmende}}\nThema: {{Thema}}\n\nErgebnisse\n{{Ergebnisse}}\n\nNächste Schritte\n{{Nächste Schritte}}";
const curNote=()=>({text:$("#nText").value,vals:nVals});
function autoNoteVals(text,vals){const out=Object.assign({},vals||{});noteFields({text}).forEach(f=>{if(!String(out[f.key]||"").trim()){const v=autoVal(state,f);if(v)out[f.key]=v;}});return out;}
function renderNoteFields(){
  const fs=noteFields(curNote());
  $("#nFields").innerHTML=fs.length?fs.map(f=>fieldHtml(f,nVals[f.key]||"","field","data-nph")).join(""):`<p class="hint" style="margin:0">Dieser Text hat noch keine Felder. Schreib im Bereich „Text mit Feldern“ zum Beispiel {{Teilnehmende}}, dann erscheint hier ein Eingabefeld.</p>`;
  $("#nFieldCnt").textContent=fs.length?`(${fs.length})`:"";renderNoteHint();
}
function renderNoteHint(){const fs=noteFields(curNote()),n=fs.filter(f=>!String(nVals[f.key]||"").trim()).length,h=$("#nFieldHint");h.textContent=fs.length?(n?`${n} leer`:"alles ausgefüllt"):"";h.classList.toggle("warn",!!n);}
function renderNotePreview(){const n=curNote(),vals={};noteFields(n).forEach(f=>{vals[f.key]=nVals[f.key]||"";});$("#nPreview").innerHTML=previewHtml(protect(n.text,false),vals);$("#nPrevLbl").textContent=NOTE_KINDS[$("#nKind").value]||"Vorschau";}
function openNoteDlg(id,preset){
  const n=id?state.notes.find(x=>x.id===id):null;editingNote=n?n.id:null;notePreset=preset||null;
  const p=n||preset||{kind:"protokoll",title:"",date:iso(new Date()),text:PROTOCOL_START,vals:{}};
  $("#noteH").textContent=n?NOTE_KINDS[n.kind]:preset&&preset.kind==="uebergabe"?"Übergabe":"Neue Notiz";
  $("#nTitle").value=p.title;$("#nKind").value=p.kind;$("#nDate").value=p.date;$("#nText").value=p.text;
  /* new notes get date and own details filled once; saved values are kept as they are */
  nVals=n?Object.assign({},n.vals||{}):autoNoteVals(p.text,p.vals);
  const hasFields=noteFields(curNote()).length>0,ui=uiGet();
  $("#nBoxFields").open=hasFields&&ui.nFields!==false;$("#nBoxText").open=!hasFields||ui.nText===true;
  renderNoteFields();renderNotePreview();
  $("#nDelete").hidden=!n;noteDirty=!n&&!!preset;renderAttBox("#nAtt",n?"protokoll:"+n.id:"");$("#noteDlg").showModal();
  if(!p.title)$("#nTitle").focus();else{const empty=[...document.querySelectorAll("#nFields [data-nph]")].find(x=>!x.value);(empty||$("#nTitle")).focus();}
}
$("#nBoxFields").addEventListener("toggle",()=>uiSet("nFields",$("#nBoxFields").open));
$("#nBoxText").addEventListener("toggle",()=>uiSet("nText",$("#nBoxText").open));
const onNoteField=e=>{const k=e.target.dataset.nph;if(k===undefined)return;nVals[k]=readField(e.target);noteDirty=true;renderNoteHint();renderNotePreview();};
$("#nFields").addEventListener("input",onNoteField);$("#nFields").addEventListener("change",onNoteField);
/* editing the text updates the mask; values of fields that stay are kept */
let nTextTimer=null;
$("#nText").addEventListener("input",()=>{noteDirty=true;clearTimeout(nTextTimer);nTextTimer=setTimeout(()=>{renderNoteFields();renderNotePreview();},250);});
["#nTitle","#nKind","#nDate"].forEach(s=>$(s).addEventListener("input",()=>{noteDirty=true;if(s==="#nKind")renderNotePreview();}));
function noteData(){
  const keys=new Set(noteFields(curNote()).map(f=>f.key)),vals={};Object.keys(nVals).forEach(k=>{if(keys.has(k))vals[k]=nVals[k];});
  return {title:$("#nTitle").value.trim()||"Ohne Titel",kind:$("#nKind").value,date:$("#nDate").value||iso(new Date()),text:$("#nText").value,vals:normVals(vals)};
}
function saveNote(close){
  const d=noteData();
  if(editingNote)Object.assign(state.notes.find(x=>x.id===editingNote),d);
  else{const n=normNotes([Object.assign({id:uid(),absenceId:notePreset&&notePreset.absenceId||""},d)])[0];state.notes.push(n);editingNote=n.id;$("#nDelete").hidden=false;}
  noteDirty=false;commit();if(close)$("#noteDlg").close();toast("Gespeichert");
}
$("#nSave").addEventListener("click",()=>saveNote(true));
$("#nCopy").addEventListener("click",async()=>{const d=noteData();const ok=await copyText(`${d.title}\n\n${noteOutput(state,d,true)}`);toast(ok?"Kopiert":"Kopieren nicht möglich");});
$("#nMail").addEventListener("click",()=>{const d=noteData(),txt=noteOutput(state,d,true),url=mailtoUrl(d.title,txt);if(url.length>1900){copyText(txt);toast("Der Text ist lang: Er ist zusätzlich kopiert.");}if(APP)appPost({type:"open",url});else window.open(url,"_blank");});
$("#nMd").addEventListener("click",()=>{const d=noteData();downloadFile(`${d.date}_${fileSafe(d.title)}.md`,`# ${d.title}\n\n${noteOutput(state,d,true)}\n`,"text/markdown;charset=utf-8");});
$("#nDelete").addEventListener("click",async()=>{
  const n=state.notes.find(x=>x.id===editingNote);if(!n)return;
  if(!(await askConfirm(`„${n.title}“ löschen?`,"Die Notiz wird endgültig entfernt.","Löschen")))return;
  state.notes=state.notes.filter(x=>x!==n);noteDirty=false;commit();$("#noteDlg").close();toast("Notiz gelöscht");
});
async function closeNote(){if(!noteDirty){$("#noteDlg").close();return;}if(await askConfirm("Änderungen speichern?","Sonst gehen sie verloren.","Speichern"))saveNote(true);else{noteDirty=false;$("#noteDlg").close();}}
$("#noteDlg").addEventListener("cancel",e=>{e.preventDefault();closeNote();});
$("#nClose").addEventListener("click",closeNote);

/* ---------- Data protection: archive retention, removing data ---------- */
function renderPrivacy(){
  const folderish=APP||FOLDER();
  $("#archBox").hidden=!folderish;$("#archDays").value=String(state.prefs.archiveDays||0);
  $("#verDelAll").hidden=syncMode!=="cloud";
  $("#browserWipe").hidden=APP;
}
async function purgeArchive(days){
  if(APP){appPost({type:"purgeArchive",days});return;}
  if(!FOLDER())return;
  try{
    const h=await dataDir.getDirectoryHandle("archiv",{create:true}),cut=Date.now()-days*86400000,del=[];
    for await(const [name,entry] of h.entries()){
      if(entry.kind!=="file"||name.startsWith("."))continue;
      const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(name);
      if(days<0||(m&&new Date(Number(m[1]),Number(m[2])-1,Number(m[3])).getTime()<cut))del.push(name);
    }
    for(const n of del){try{await h.removeEntry(n);}catch(e){}}
    if(days<0||del.length)toast(del.length?`${del.length} Datei${del.length===1?"":"en"} aus dem Archiv gelöscht`:"Das Archiv ist bereits leer");
  }catch(e){}
}
function autoPurge(){const d=state.prefs.archiveDays||0;if(d>0)purgeArchive(d);}
$("#archDays").addEventListener("change",()=>{state.prefs.archiveDays=Number($("#archDays").value)||0;commit();autoPurge();toast(state.prefs.archiveDays?`Gelöschte Vorlagen werden nach ${state.prefs.archiveDays} Tagen endgültig entfernt`:"Gelöschte Vorlagen bleiben unbegrenzt im Archiv");});
$("#archPurge").addEventListener("click",async()=>{if(!(await askConfirm("Archiv jetzt endgültig leeren?","Alle gelöschten Vorlagen und ihre Tabellen werden unwiderruflich entfernt.","Leeren")))return;purgeArchive(-1);});
$("#verDelAll").addEventListener("click",async()=>{
  if(!verCol)return;
  if(!(await askConfirm("Alle gespeicherten Versionen löschen?","Ältere Stände, auch mit Tabellendaten, werden aus deinem Konto entfernt. Der aktuelle Stand bleibt erhalten.","Löschen")))return;
  try{const s=await verCol.get();for(const d of s.docs){await verCol.doc(d.id).delete();}lastVersionAt=Date.now();renderVersions();toast("Alle Versionen gelöscht");}catch(e){toast("Löschen hat nicht geklappt");}
});
$("#browserWipe").addEventListener("click",async()=>{
  const where=dataDir?"Die Dateien im Datenordner bleiben erhalten.":syncMode==="cloud"?"Die Daten in deinem Konto bleiben erhalten.":"Ohne Sicherung oder Datenordner sind die Daten danach weg.";
  if(!(await askConfirm("Alle Rosetta-Daten aus diesem Browser entfernen?",`Gelöscht werden die Kopie im Browser-Speicher und die gespeicherten Ordnerfreigaben. ${where}`,"Entfernen")))return;
  try{["cockpit.v1","cockpit.ui","cockpit.folderSync","cockpit.hud.v1"].forEach(k=>localStorage.removeItem(k));}catch(e){}
  for(const k of ["fileHandle","hudHandle","tableDir","dataDir"])await IDB.del(k);
  toast("Daten aus diesem Browser entfernt");setTimeout(()=>location.reload(),900);
});

/* ---------- Command palette ---------- */
let palItems=[],palIndex=0;
function buildPalette(q){
  q=q.trim().toLowerCase();const items=[];
  state.tools.forEach(t=>{
    const web=safeUrl(t.web),app=safeUrl(t.app);
    const th=[t.name,t.purpose||"",(t.keywords||[]).join(" "),t.owner||""].join(" ");
    items.push(web?{t,label:t.name,sub:t.purpose||"Öffnen",kind:"Tool",act:()=>openUrl(web,t.name),hay:th,tool:t}:{t,label:t.name,sub:"Adresse hinterlegen",kind:"Tool",act:()=>openToolDlg(t.id),hay:th,tool:t});
    if(app)items.push({t,label:`${t.name}-App`,sub:"Desktop-App öffnen",kind:"App",act:()=>openApp(t),hay:t.name+" app"});
    (t.pages||[]).forEach(pg=>{const u=safeUrl(pg.url);if(u)items.push({t,label:`${t.name} · ${pg.name}`,sub:"Unterseite öffnen",kind:"Seite",act:()=>openUrl(u,`${t.name} · ${pg.name}`),hay:t.name+" "+pg.name+" seite"});});
  });
  state.quick.forEach(x=>{const t=toolById(x.toolId),u=safeUrl(x.url);if(u)items.push({t,label:x.label,sub:t?t.name:"Schnellzugriff",kind:"Button",act:()=>openUrl(u,x.label),hay:x.label+" "+(t?t.name:"")});});
  state.templates.slice().sort((a,b)=>(b.fav-a.fav)||(b.usedAt-a.usedAt)).forEach(p=>{const t=toolById(p.toolId);
    items.push({t,label:p.title,sub:(t?t.name:"Allgemein")+(kindLabel(p)?`, ${kindLabel(p)}`:""),kind:p.fav?"Favorit":"Vorlage",act:()=>openUseDlg(p.id),hay:p.title+" vorlage "+p.subject+" "+(t?t.name:"")+" "+kindLabel(p)});
    items.push({t,label:`Serie: ${p.title}`,sub:"Für viele Zeilen aus einer Tabelle",kind:"Serie",act:()=>openSeries(p.id),hay:p.title+" serie tabelle csv",serie:true});
    items.push({t,label:`Tabelle: ${p.title}`,sub:p.rows.length?`${p.rows.length} Zeilen`:"Daten direkt eintragen",kind:"Tabelle",act:()=>openTable(p.id),hay:p.title+" tabelle daten zeilen",serie:true});});
  (state.flows||[]).filter(f=>f.status!=="entwurf").slice().sort((a,b)=>b.usedAt-a.usedAt).forEach(f=>{const t=toolById(flowTools(state,f)[0]);items.push({t,label:f.title,sub:f.desc||`${f.steps.length} Schritte`,kind:"Ablauf",act:()=>openRun(f.id),hay:f.title+" ablauf "+f.desc+" "+(f.keywords||[]).join(" ")+" "+flowTools(state,f).map(id=>(toolById(id)||{}).name).join(" "),flow:f});});
  items.push({label:"Neuer Ablauf",sub:"Tools zu festen Schritten verbinden",kind:"Aktion",act:()=>openFlowDlg(null),hay:"neuer ablauf kette automatisierung workflow anlegen"});
  items.push({label:"Neue Vorlage",sub:"Standardformulierung anlegen",kind:"Aktion",act:()=>openTplDlg(),hay:"neue vorlage anlegen"});
  items.push({label:"Neue Aufgabe",sub:"Für diese Kalenderwoche",kind:"Aktion",act:()=>{area="todo";viewWeek=todayKey();render();$("#todoInput").focus();},hay:"neue aufgabe todo woche kw"});
  items.push({label:"Neue Notiz",sub:"Besprechungsnotiz, Übergabe oder Notiz anlegen",kind:"Aktion",act:()=>{area="notes";render();openNoteDlg(null);},hay:"neues protokoll notiz besprechung"});
  items.push({label:"Abwesenheit eintragen",sub:"Urlaub mit Vertretungen",kind:"Aktion",act:()=>{area="notes";render();openAbsDlg(null);},hay:"abwesenheit urlaub vertretung eintragen"});
  {const nx=state.absences.filter(x=>absState(x)!=="past").sort((x,y)=>x.from.localeCompare(y.from))[0];if(nx)items.push({label:"Übergabe erstellen",sub:`${nx.reason} ${fmtShort(nx.from)}–${fmtShort(nx.to)}`,kind:"Aktion",act:()=>{area="notes";render();openHandover(nx.id);},hay:"übergabe protokoll urlaub vertretung"});}
  items.push({label:"Aufgaben dieser Woche",sub:`KW ${weekNum(todayKey())}`,kind:"Bereich",act:()=>{area="todo";viewWeek=todayKey();render();},hay:"aufgaben woche kw todo"});
  items.push({label:"Notizen und Vertretungen",sub:"Abwesenheiten, Übergaben, Notizen",kind:"Bereich",act:()=>{area="notes";render();},hay:"protokolle vertretungen übergaben notizen"});
  items.push({label:"Neuer Prompt",sub:"KI-Prompt-Vorlage anlegen",kind:"Aktion",act:()=>{area="prompt";render();openTplDlg(null,{kind:"prompt"});},hay:"neuer prompt ki ai anlegen"});
  items.push({label:"Prompt-Raster",sub:"Alle Prompts im 10×10-Raster",kind:"Bereich",act:()=>{area="prompt";render();},hay:"prompts raster bereich ki ai"});
  items.push({label:"Button anlegen",sub:"Schnellzugriff hinzufügen",kind:"Aktion",act:()=>openQuickDlg(),hay:"button schnellzugriff anlegen link"});
  items.push({label:"Vorlagenpakete",sub:"Teilen oder importieren, auch .md-Dateien",kind:"Aktion",act:openPkg,hay:"paket import export teilen md markdown"});
  items.push({label:"Startpakete",sub:"Fertige Abläufe und Regeln je Bereich hinzufügen",kind:"Aktion",act:()=>openPacks(),hay:"startpaket paket vertrieb marketing personal buchhaltung projekt service ki sicher"});
  items.push({label:"Team-Standard",sub:team().role==="gestalten"?"Veröffentlichen, erste Woche, Code":team().role==="nutzen"?"Dein Team, einfache Ansicht":"Einem Team beitreten oder einen Standard einrichten",kind:"Aktion",act:()=>openTeamBox(),hay:"team standard teilen gestalten nutzen ordner onedrive sharepoint drive beitreten code"});
  if(PROBE_SWITCH)items.push({label:"Probelauf",sub:"Sehen, wie Rosetta auf Regeln achtet. Nichts wird gespeichert oder gesendet.",kind:"Aktion",act:()=>openProbes(),hay:"probelauf ausprobieren demo test angebot auskunft dsgvo regel nachweis"});
  items.push({label:"Einrichtung wiederholen",sub:"Die 5 Fragen vom ersten Start",kind:"Aktion",act:()=>onbRestart(),hay:"einrichtung onboarding fragen neu start assistent"});
  items.push({label:"QR-Code erstellen",sub:"Für einen beliebigen Link",kind:"Aktion",act:()=>openQr("","qr-code"),hay:"qr code link folie"});
  items.push({label:"Ausgabeformate",sub:"Formate für Prompt-Vorlagen verwalten",kind:"Aktion",act:openFormats,hay:"format ausgabe prompt json tabelle"});
  if(!q)return items.filter(i=>!i.serie).slice(0,40);
  /* "Was möchtest du tun?": the Wegweiser ranks flows and tools first, then everything that contains all words */
  const g=guide(state,q),rank=new Map();g.flows.forEach((f,i)=>rank.set(f,i));g.tools.forEach((t,i)=>rank.set(t,100+i));
  const w=q.split(/\s+/),hit=items.filter(i=>(i.flow&&rank.has(i.flow))||(i.tool&&rank.has(i.tool))||w.every(x=>i.hay.toLowerCase().includes(x)));
  const r=i=>i.flow&&rank.has(i.flow)?rank.get(i.flow):i.tool&&rank.has(i.tool)?rank.get(i.tool):1000;
  return hit.map((i,k)=>[i,k]).sort((a,b)=>r(a[0])-r(b[0])||a[1]-b[1]).map(x=>x[0]).slice(0,40);
}
function renderPalette(){
  palItems=buildPalette($("#palInput").value);palIndex=Math.min(palIndex,Math.max(0,palItems.length-1));
  $("#palList").innerHTML=palItems.length?palItems.map((it,i)=>`<li class="pal-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="${i===palIndex}" style="${it.t?toolStyle(it.t):"--c:var(--line-strong);--mono-ink:var(--ink)"}">
    <span class="mono" aria-hidden="true">${esc(it.t?monoText(it.t.name):"+")}</span><span class="t"><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span><span class="kind">${esc(it.kind)}</span></li>`).join(""):`<li class="pal-empty">Nichts gefunden</li>`;
  $("#palInput").setAttribute("aria-activedescendant",palItems.length?`pal-${palIndex}`:"");
  const sel=document.getElementById("pal-"+palIndex);if(sel)sel.scrollIntoView({block:"nearest"});
}
function runPal(i){const it=palItems[i];if(!it)return;$("#palette").close();it.act();}
function openPalette(){$("#palInput").value="";palIndex=0;renderPalette();$("#palette").showModal();$("#palInput").focus();}
$("#paletteBtn").addEventListener("click",openPalette);
$("#palInput").addEventListener("input",()=>{palIndex=0;renderPalette();});
$("#palInput").addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"){e.preventDefault();palIndex=(palIndex+1)%Math.max(1,palItems.length);renderPalette();}
  else if(e.key==="ArrowUp"){e.preventDefault();palIndex=(palIndex-1+palItems.length)%Math.max(1,palItems.length);renderPalette();}
  else if(e.key==="Enter"){e.preventDefault();runPal(palIndex);}
});
$("#palList").addEventListener("click",e=>{const li=e.target.closest("[data-i]");if(li)runPal(Number(li.dataset.i));});
$("#palette").addEventListener("click",e=>{if(e.target.id==="palette")$("#palette").close();});

/* ---------- Global events ---------- */
document.addEventListener("click",e=>{
  const el=e.target.closest("[data-filter],[data-edit-tool],[data-edit-quick],[data-use],[data-fav],[data-quickcopy],[data-app],[data-qr],[data-kind],[data-area],[data-page],[data-prompt],[data-edit-tpl],[data-md],[data-app-cmd],.cell.empty,[data-close],[data-act],#clearFilter");
  if(!el)return;
  if(el.matches("[data-close]")){el.closest("dialog").close();return;}
  if(el.id==="clearFilter"){toolFilter="";render();return;}
  const act=el.dataset.act;
  if(act==="add-tool"){openToolDlg();return;}
  if(act==="add-quick"){openQuickDlg();return;}
  if(act==="quick-edit"){quickEditing=!quickEditing;renderQuick();return;}
  if(act==="add-tpl"){openTplDlg();return;}
  if(act==="pkg"){openPkg();return;}
  if(el.dataset.filter){toolFilter=toolFilter===el.dataset.filter?"":el.dataset.filter;render();if(toolFilter&&window.innerWidth<900)$("#tplH").scrollIntoView({behavior:"smooth",block:"start"});return;}
  if(el.dataset.editTool){openToolDlg(el.dataset.editTool);return;}
  if(el.dataset.editQuick){openQuickDlg(el.dataset.editQuick);return;}
  if(el.dataset.use){openUseDlg(el.dataset.use);return;}
  if(el.dataset.fav){const p=tplById(el.dataset.fav);if(p){p.fav=!p.fav;commit();toast(p.fav?"Zu Favoriten hinzugefügt":"Aus Favoriten entfernt");}return;}
  if(el.dataset.quickcopy){quickCopy(el.dataset.quickcopy);return;}
  if(el.dataset.app){const t=toolById(el.dataset.app);if(t)openApp(t);return;}
  if(el.dataset.qr!==undefined){openQr(el.dataset.qr,el.dataset.qrLabel);return;}
  if(el.dataset.area){area=el.dataset.area;selPrompt=null;render();return;}
  if(el.dataset.page!==undefined){boardPage=Number(el.dataset.page);renderBoard();return;}
  if(el.dataset.prompt){selPrompt=el.dataset.prompt;document.querySelectorAll("#board .ptile.sel").forEach(x=>x.classList.remove("sel"));el.classList.add("sel");renderBoardDetail();return;}
  if(el.dataset.editTpl){openTplDlg(el.dataset.editTpl);return;}
  if(el.dataset.md){const p=tplById(el.dataset.md);if(p)downloadFile(`${fileSafe(p.title)}.md`,tplToMd(state,p),"text/markdown;charset=utf-8");return;}
  if(el.dataset.appCmd){if(el.dataset.appCmd==="reveal")appPost({type:"reveal",folder:el.dataset.folder||""});else appPost({type:el.dataset.appCmd});return;}
  if(el.classList.contains("empty")&&el.dataset.cell!==undefined){openTplDlg(null,{kind:"prompt",cell:Number(el.dataset.cell)});return;}
  if(el.dataset.kind!==undefined){kindFilter=el.dataset.kind;renderTemplates();return;}
});
$("#newTplBtn").addEventListener("click",()=>{if(area==="flow"){openFlowDlg(null);return;}if(area==="std"){openStdDlg(null);return;}if(area==="inv"){openToolDlg(null);return;}if(area==="wis"){wisOpen(null);return;}if(area==="todo"){$("#todoInput").focus();return;}if(area==="notes"){openNoteDlg(null);return;}openTplDlg(null,area==="prompt"?{kind:"prompt"}:null);});
/* grid: double click fills, drag and drop moves (swaps with an occupied cell), Alt + arrow keys move the selected tile */
$("#board").addEventListener("dblclick",e=>{const t=e.target.closest("[data-prompt]");if(t)openUseDlg(t.dataset.prompt);});
$("#board").addEventListener("dragstart",e=>{const t=e.target.closest("[data-prompt]");if(!t)return;dragPrompt=t.dataset.prompt;t.classList.add("dragging");try{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",dragPrompt);}catch(x){}});
$("#board").addEventListener("dragover",e=>{const c=e.target.closest(".cell");if(!dragPrompt||!c)return;e.preventDefault();document.querySelectorAll(".cell.over").forEach(x=>x.classList.remove("over"));c.classList.add("over");});
$("#board").addEventListener("drop",e=>{const c=e.target.closest(".cell");if(!dragPrompt||!c)return;e.preventDefault();const id=dragPrompt;dragPrompt=null;selPrompt=id;movePrompt(id,Number(c.dataset.cell));});
$("#board").addEventListener("dragend",()=>{dragPrompt=null;document.querySelectorAll(".cell.over,.ptile.dragging").forEach(x=>x.classList.remove("over","dragging"));});
$("#board").addEventListener("keydown",e=>{
  const t=e.target.closest("[data-prompt]");if(!t)return;
  if(e.key==="Enter"&&!e.altKey){e.preventDefault();openUseDlg(t.dataset.prompt);return;}
  const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-10,ArrowDown:10}[e.key];if(!d||!e.altKey)return;
  e.preventDefault();const p=tplById(t.dataset.prompt);const to=p.cell+d;if(to<0)return;
  selPrompt=p.id;movePrompt(p.id,to);boardPage=Math.floor(to/100);renderBoard();const n=document.querySelector(`[data-prompt="${CSS.escape(p.id)}"]`);if(n)n.focus();
});
$("#boardSort").addEventListener("change",async()=>{
  const k=$("#boardSort").value;$("#boardSort").value="";if(!k)return;
  if(!(await askConfirm("Raster neu anordnen?","Alle Prompts werden der Reihe nach neu einsortiert. Deine bisherige Anordnung wird ersetzt.","Neu anordnen")))return;
  const tn=p=>(toolById(p.toolId)||{name:"~"}).name,fn=p=>(formatById(state,p.format)||{name:"~"}).name,byT=(a,b)=>a.title.localeCompare(b.title,"de");
  const cmp={name:byT,tool:(a,b)=>tn(a).localeCompare(tn(b),"de")||byT(a,b),format:(a,b)=>fn(a).localeCompare(fn(b),"de")||byT(a,b),fav:(a,b)=>(b.fav-a.fav)||byT(a,b),used:(a,b)=>(b.usedAt-a.usedAt)||byT(a,b)}[k];
  promptsOf().sort(cmp).forEach((p,i)=>p.cell=i);boardPage=0;commit();toast("Raster neu angeordnet");
});
$("#newTplTop").addEventListener("click",()=>openFlowDlg(null));
function renderAuditSet(){const c=auditVerify(auditFiles,false);$("#auditSetState").textContent=!c.count?"":c.ok?`Unverändert, ${c.count} Einträge.`:`Achtung: ${c.broken.why}`;}
$("#auditOpen").addEventListener("click",()=>{if($("#setDlg").open)$("#setDlg").close();openAudit();});
$("#pkgBtn").addEventListener("click",()=>{if($("#setDlg").open)$("#setDlg").close();openPkg();});
$("#tplSearch").addEventListener("input",()=>{query=$("#tplSearch").value.trim();renderFlows();renderTemplates();renderBoard();renderTodo();renderNotes();});
$("#tplSearch").addEventListener("keydown",e=>{if(e.key==="Escape"){$("#tplSearch").value="";query="";renderFlows();renderTemplates();renderBoard();renderTodo();renderNotes();}else if(e.key==="Enter"){if(area==="flow"){const f=document.querySelector("#flowArea [data-flow-run]");if(f)f.click();return;}if(area==="notes"){const n=document.querySelector("#noteList [data-note]");if(n)openNoteDlg(n.dataset.note);return;}if(area==="todo"||area==="wis")return;const first=area==="prompt"?document.querySelector("#board .ptile.hit"):document.querySelector("#tplOverview [data-use]");if(first)openUseDlg(first.dataset.use||first.dataset.prompt);}});
document.querySelectorAll("dialog").forEach(d=>d.addEventListener("keydown",e=>{
  if(e.key!=="Enter"||e.isComposing||e.shiftKey||d.id==="palette")return;
  const tg=e.target;if(!tg.matches||!tg.matches("input:not([type=checkbox]):not([type=color]):not([type=file])"))return;
  const b=d.querySelector("[data-primary]");if(b){e.preventDefault();b.click();}
}));
document.addEventListener("keydown",e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if($("#palette").open)$("#palette").close();else openPalette();return;}
  if(document.querySelector("dialog[open]:not(.docked)")||(e.target.closest&&e.target.closest("dialog.docked")))return;
  const tag=(e.target.tagName||"").toLowerCase();
  if(tag==="input"||tag==="textarea"||tag==="select"||e.target.isContentEditable||e.metaKey||e.ctrlKey||e.altKey)return;
  if(/^[1-9]$/.test(e.key)){const t=state.tools[Number(e.key)-1];if(!t)return;if(safeUrl(t.web)){openUrl(t.web);toast(`${t.name} geöffnet`);}else if(safeUrl(t.app))openApp(t);else openToolDlg(t.id);}
  else if(e.key==="/"){e.preventDefault();openPalette();}
  else if(e.key.toLowerCase()==="n"){e.preventDefault();openTplDlg();}
  else if(e.key.toLowerCase()==="a"){e.preventDefault();openFlowDlg(null);}
});
window.addEventListener("storage",e=>{if(e.key!==LS_KEY||!e.newValue)return;try{const s=normalize(JSON.parse(e.newValue));if(s.updatedAt>state.updatedAt){state=s;scheduleRemote();scheduleFile();scheduleHud();render();}}catch(x){}});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){if(writeTimer)flushRemote();if(fileTimer){clearTimeout(fileTimer);writeFile();}if(hudTimer){clearTimeout(hudTimer);writeHud();}}
  else renderBackup();
});
window.addEventListener("pagehide",()=>{if(writeTimer)flushRemote();if(fileTimer){clearTimeout(fileTimer);writeFile();}});
window.addEventListener("beforeunload",e=>{if(syncMode==="cloud"&&(saveState==="pending"||saveState==="error")){e.preventDefault();e.returnValue="";}});
/* ask the browser not to evict this data on its own (manual clearing still removes it) */
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){}

if(APP){
  if(APP_OS==="linux")$("#appReveal").textContent="Im Dateimanager zeigen";if(APP_OS==="windows")$("#appReveal").textContent="Im Explorer zeigen";
  $("#appJson").addEventListener("click",()=>downloadFile(`cockpit-${iso(new Date())}.json`,JSON.stringify({cockpit:3,exportedAt:new Date().toISOString(),state},null,2),"application/json"));
  /* links open through macOS */
  document.addEventListener("click",e=>{const l=e.target.closest("a[href]");if(!l||e.defaultPrevented)return;e.preventDefault();appPost({type:"open",url:l.href});},true);
  /* file inputs are served by the native open panel */
  document.querySelectorAll('input[type="file"]').forEach(inp=>{
    const lab=inp.closest("label");
    (lab||inp).addEventListener("click",e=>{e.preventDefault();appPost({type:"pick",id:inp.id,multiple:inp.multiple,accept:inp.accept});});
  });
  window.__appPicked=(id,files)=>{
    const inp=document.getElementById(id);if(!inp||!files||!files.length)return;
    const list=files.map(f=>({name:f.name,text:async()=>f.text,arrayBuffer:async()=>new TextEncoder().encode(f.text).buffer}));
    Object.defineProperty(inp,"files",{configurable:true,get:()=>list});
    inp.dispatchEvent(new Event("change",{bubbles:true}));
    setTimeout(()=>{try{delete inp.files;}catch(x){}},0);
  };
  if(appInit.warns.length)setTimeout(()=>toast(`Nicht lesbar und unverändert gelassen: ${appInit.warns.join(", ")}`),600);
  if(appInit.dirty)setTimeout(()=>{state.updatedAt=Date.now();flushApp();},50);
  setTimeout(autoPurge,1500);
}
/*@@ABLAUF_UI@@*/
/*@@START@@*/
$("#kbdHint").textContent="/";
if(!APP){try{if(lacksSeed(JSON.parse(localStorage.getItem(LS_KEY)||"null")))setTimeout(persist,400);}catch(e){}}
renderShortcuts();render();
Promise.resolve(initFile()).then(initHud).then(initTableDir).then(initDataDir);
$("#folderConnect").addEventListener("click",connectDataDir);
$("#folderWelcomeBtn").addEventListener("click",connectDataDir);
$("#folderResume").addEventListener("click",resumeDataDir);
$("#folderDisconnect").addEventListener("click",disconnectDataDir);
initSync();
/*@@STANDARDS@@*/
/*@@HARNESS@@*/
/*@@CHAT@@*/
})();
