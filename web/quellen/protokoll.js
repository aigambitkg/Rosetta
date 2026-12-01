/* ===== Freigabe-Protokoll: wer hat wann was freigegeben =====
   Jede Freigabe wird eine Zeile in freigaben/<Jahr>.jsonl im Datenordner. Die Zeilen sind verkettet: Jede trägt die
   Prüfsumme (SHA-256) der vorigen. Wird eine Zeile geändert, gelöscht oder eingeschoben, passt die Kette nicht mehr,
   und Rosetta zeigt genau die Stelle. Die App hängt nur an, sie schreibt nie eine Zeile um.
   Inhalte (Texte, Feldwerte, KI-Antworten) stehen nie im Protokoll, nur wer, wann, was und welcher Ablauf.
   Aufbewahrung: ganze Jahre, Standard 6. Ältere Jahre löscht Rosetta zum Jahreswechsel und notiert das in der Kette.
   Im Team kann die gestaltende Person festlegen, dass jede Zeile zusätzlich in den Team-Ordner geht
   (freigaben/<Konto>-<Jahr>.jsonl), damit Datenschutz und Leitung das ganze Team sehen. */
const AUDIT_GENESIS="0".repeat(64);
const AUDIT_YEARS=[1,3,6,10];
const AUDIT_ART={
  "ablauf-freigegeben":["Ablauf freigegeben","Workflow approved"],
  "ablauf-geaendert":["Ablauf geändert","Workflow changed"],
  "ablauf-geloescht":["Ablauf gelöscht","Workflow deleted"],
  "cloud-erlaubt":["Senden an Anthropic erlaubt","Sending to Anthropic allowed"],
  "cloud-entzogen":["Senden an Anthropic entzogen","Sending to Anthropic withdrawn"],
  "pseudonym-aus":["Pseudonymisierung ausgeschaltet","Pseudonymization switched off"],
  "pseudonym-an":["Pseudonymisierung eingeschaltet","Pseudonymization switched on"],
  "lauf":["Ablauf durchgeführt","Workflow run"],
  "lauf-ohne-klick":["Ablauf ohne Klick durchgeführt","Workflow run without click"],
  "ki-cloud":["An Anthropic gesendet","Sent to Anthropic"],
  "ki-cloud-datei":["Datei an Anthropic gesendet","File sent to Anthropic"],
  "chat-erlaubt":["Aktion im Chat erlaubt","Chat action allowed"],
  "chat-abgelehnt":["Aktion im Chat abgelehnt","Chat action declined"],
  "chat-cloud":["Chat an Anthropic","Chat to Anthropic"],
  "einstellung":["Einstellung geändert","Setting changed"],
  "team-veroeffentlicht":["Team-Standard veröffentlicht","Team standard published"],
  "team-beigetreten":["Team-Standard übernommen","Team standard joined"],
  "team-verlassen":["Team-Standard verlassen","Team standard left"],
  "team-aktualisiert":["Team-Standard aktualisiert","Team standard updated"],
  "protokoll-export":["Protokoll exportiert","Log exported"],
  "aufbewahrung":["Aufbewahrung geändert","Retention changed"],
  "aufbewahrung-geloescht":["Jahr nach Aufbewahrung gelöscht","Year deleted after retention"],
  "protokoll-beginn":["Protokoll begonnen","Log started"]
};
const L=(de,en)=>isEn()?en:de;
const artName=a=>(AUDIT_ART[a]||[a,a])[isEn()?1:0];

/* SHA-256 without WebCrypto, so the chain also works where crypto.subtle is missing (file://, older WebViews) */
const SHA_K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function sha256hex(text){
  const m=new TextEncoder().encode(text),l=m.length,n=((l+9+63)>>6)<<6,b=new Uint8Array(n);b.set(m);b[l]=0x80;
  const dv=new DataView(b.buffer);dv.setUint32(n-4,(l*8)>>>0);dv.setUint32(n-8,Math.floor(l/0x20000000));
  const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),W=new Uint32Array(64);
  const r=(x,k)=>(x>>>k)|(x<<(32-k));
  for(let o=0;o<n;o+=64){
    for(let i=0;i<16;i++)W[i]=dv.getUint32(o+i*4);
    for(let i=16;i<64;i++){const s0=r(W[i-15],7)^r(W[i-15],18)^(W[i-15]>>>3),s1=r(W[i-2],17)^r(W[i-2],19)^(W[i-2]>>>10);W[i]=(W[i-16]+s0+W[i-7]+s1)>>>0;}
    let [a,c,d,e,f,g,h,k]=[H[0],H[1],H[2],H[3],H[4],H[5],H[6],H[7]];
    for(let i=0;i<64;i++){const S1=r(f,6)^r(f,11)^r(f,25),ch=(f&g)^(~f&h),t1=(k+S1+ch+SHA_K[i]+W[i])>>>0,S0=r(a,2)^r(a,13)^r(a,22),mj=(a&c)^(a&d)^(c&d),t2=(S0+mj)>>>0;
      k=h;h=g;g=f;f=(e+t1)>>>0;e=d;d=c;c=a;a=(t1+t2)>>>0;}
    H[0]+=a;H[1]+=c;H[2]+=d;H[3]+=e;H[4]+=f;H[5]+=g;H[6]+=h;H[7]+=k;
  }
  return [...H].map(x=>x.toString(16).padStart(8,"0")).join("");
}
/* what the checksum covers: every field except the checksum itself, in a fixed order */
const auditCanon=e=>JSON.stringify([e.nr,e.zeit,e.wer,e.konto,e.art,e.objekt,e.text,e.daten||null,e.vorher]);

/* ---------- storage ---------- */
const APPB_A=window.__COCKPIT_APP||{};
const AUDIT_APP=APP&&APP_FEATURES.includes("protokoll");
const AUDIT_LS="rosetta-freigaben";
let auditFiles={};                 // "2026.jsonl" -> text (own log on this computer)
let auditHead={nr:0,hash:AUDIT_GENESIS};
let auditCheck=null;               // result of the last check of the own log
function auditLoad(){
  auditFiles={};
  if(AUDIT_APP)(APPB_A.protokoll||[]).forEach(f=>{if(/^\d{4}\.jsonl$/.test(f.datei))auditFiles[f.datei]=String(f.inhalt||"");});
  else{try{const o=JSON.parse(localStorage.getItem(AUDIT_LS)||"{}");Object.keys(o).forEach(k=>{if(/^\d{4}\.jsonl$/.test(k))auditFiles[k]=String(o[k]);});}catch(e){}}
  auditCheck=auditVerify(auditFiles,false);
  auditHead=auditCheck.head;
}
function auditStoreLocal(){try{localStorage.setItem(AUDIT_LS,JSON.stringify(auditFiles));}catch(e){}}
const auditKonto=()=>str(APPB_A.konto||"").slice(0,120);
const auditWer=()=>str(meValue(state,"meinname")).trim().slice(0,120)||auditKonto()||L("ohne Namen","no name");
const auditSafe=s=>str(s).replace(/[^A-Za-z0-9._@-]+/g,"_").replace(/^[._]+/,"").slice(0,80)||"person";

/* ---------- team collection ---------- */
function auditTeamCollect(){
  if(typeof team!=="function")return false;const t=team();
  if(t.role==="gestalten")return state.prefs.teamCollect===true;
  if(t.role==="nutzen")return teamVorgaben().freigaben_sammeln===true;
  return false;
}
function teamVorgaben(){
  try{const f=(teamCache&&teamCache.files||[]).find(x=>x.path==="standard/einstellungen/team-vorgaben.json");return f?JSON.parse(f.content)||{}:{};}catch(e){return {};}
}
const auditTeamName=year=>`${auditSafe(auditKonto()||auditWer())}-${year}.jsonl`;

/* ---------- writing ---------- */
function audit(art,objekt,text,daten){
  try{
    const now=new Date(),year=String(now.getFullYear()),file=year+".jsonl";
    if(!auditHead.nr&&!Object.keys(auditFiles).length&&art!=="protokoll-beginn")audit("protokoll-beginn","",L("Ab hier wird jede Freigabe notiert.","From here on every approval is recorded."));
    const e={nr:auditHead.nr+1,zeit:now.toISOString(),wer:auditWer(),konto:auditKonto(),art,objekt:str(objekt).slice(0,200),text:str(text).replace(/\s+/g," ").trim().slice(0,600),vorher:auditHead.hash};
    if(daten&&typeof daten==="object")e.daten=daten;
    e.hash=sha256hex(auditCanon(e));
    const line=JSON.stringify(e);
    auditFiles[file]=(auditFiles[file]||"")+line+"\n";auditHead={nr:e.nr,hash:e.hash};
    if(AUDIT_APP)appPost({type:"audit",datei:file,zeile:line,teamDatei:auditTeamCollect()?auditTeamName(year):""});
    else auditStoreLocal();
    if(auditCheck)auditCheck.count++;
    return e;
  }catch(err){return null;}
}
/* entries that did not reach the team folder (offline, collection switched on later) are sent once at start */
function auditTeamFill(){
  if(!AUDIT_APP||!auditTeamCollect()||!teamLive)return;
  const year=String(new Date().getFullYear()),name=auditTeamName(year),mine=auditParse(auditFiles[year+".jsonl"]||"").entries;
  const there=((teamLive.protokolle||[]).find(f=>f.datei===name)||{}).inhalt||"",have=new Set(auditParse(there).entries.map(e=>e.nr));
  const missing=mine.filter(e=>!have.has(e.nr));
  if(missing.length&&!have.size)missing.forEach(e=>appPost({type:"audit",datei:"",zeile:JSON.stringify(e),teamDatei:name,nurTeam:true}));
}

/* ---------- reading and checking ---------- */
function auditParse(text){
  const entries=[],bad=[];
  String(text||"").split("\n").forEach((l,i)=>{if(!l.trim())return;try{const e=JSON.parse(l);if(e&&typeof e==="object"&&Number.isInteger(e.nr))entries.push(e);else bad.push(i+1);}catch(x){bad.push(i+1);}});
  return {entries,bad};
}
/* own log: one chain over all years. team copies (partial=true) may start anywhere, but must be gapless after that */
function auditVerify(files,partial){
  const names=Object.keys(files).sort();let prev=null,count=0,first=null,broken=null;
  const purged={};      // year -> {nr,hash} noted when a year was deleted after retention
  const all=[];
  for(const n of names){const p=auditParse(files[n]);if(p.bad.length&&!broken)broken={datei:n,nr:0,why:L(`Zeile ${p.bad[0]} ist unlesbar.`,`Line ${p.bad[0]} cannot be read.`)};p.entries.forEach(e=>all.push([n,e]));}
  all.forEach(([,e])=>{if(e.art==="aufbewahrung-geloescht"&&e.daten&&e.daten.letzte_nr)purged[e.daten.jahr]={nr:e.daten.letzte_nr,hash:e.daten.letzte_pruefsumme};});
  for(const [n,e] of all){
    if(broken)break;
    if(sha256hex(auditCanon(e))!==e.hash){broken={datei:n,nr:e.nr,why:L(`Eintrag Nr. ${e.nr} wurde nachträglich verändert.`,`Entry no. ${e.nr} was changed afterwards.`)};break;}
    if(!prev){
      const start=Object.values(purged).find(p=>p.nr===e.nr-1&&p.hash===e.vorher);
      if(!(e.nr===1&&e.vorher===AUDIT_GENESIS)&&!start&&!partial){broken={datei:n,nr:e.nr,why:L(`Vor Eintrag Nr. ${e.nr} fehlen Einträge.`,`Entries before no. ${e.nr} are missing.`)};break;}
    }else if(e.nr!==prev.nr+1||e.vorher!==prev.hash){
      broken={datei:n,nr:e.nr,why:e.nr===prev.nr+2?L(`Eintrag Nr. ${prev.nr+1} fehlt.`,`Entry no. ${prev.nr+1} is missing.`):e.nr>prev.nr+1?L(`Einträge Nr. ${prev.nr+1} bis ${e.nr-1} fehlen.`,`Entries no. ${prev.nr+1} to ${e.nr-1} are missing.`):L(`Bei Eintrag Nr. ${e.nr} passt die Kette nicht. Ein Eintrag wurde entfernt oder eingeschoben.`,`The chain breaks at entry no. ${e.nr}. An entry was removed or inserted.`)};break;}
    if(!first)first=e;prev=e;count++;
  }
  // new entries always continue after the last line actually written, so a break stays visible where it happened
  const last=all.length?all[all.length-1][1]:null;
  return {ok:!broken,broken,count:broken?count:all.length,first,head:last?{nr:Number(last.nr)||0,hash:str(last.hash)}:{nr:0,hash:AUDIT_GENESIS},entries:all.map(x=>x[1])};
}
function auditTeamChains(){
  const groups={};
  ((teamLive&&teamLive.protokolle)||[]).forEach(f=>{const m=/^(.+)-(\d{4})\.jsonl$/.exec(f.datei);if(!m)return;(groups[m[1]]=groups[m[1]]||{})[m[2]+".jsonl"]=f.inhalt;});
  return Object.keys(groups).sort().map(k=>Object.assign({person:k},auditVerify(groups[k],true)));
}

/* ---------- retention ---------- */
function auditRetention(){
  const years=AUDIT_YEARS.includes(state.prefs.auditYears)?state.prefs.auditYears:6,now=new Date().getFullYear();
  Object.keys(auditFiles).sort().forEach(n=>{
    const y=Number(n.slice(0,4));if(!(now>y+years))return;
    const es=auditParse(auditFiles[n]).entries,last=es[es.length-1];
    audit("aufbewahrung-geloescht",String(y),L(`Jahr ${y} gelöscht, Aufbewahrung ${years} Jahre abgelaufen.`,`Year ${y} deleted, retention of ${years} years has ended.`),
      {jahr:String(y),eintraege:es.length,letzte_nr:last?last.nr:0,letzte_pruefsumme:last?last.hash:""});
    delete auditFiles[n];
    if(AUDIT_APP)appPost({type:"auditPurge",datei:n});else auditStoreLocal();
  });
}

/* ---------- export ---------- */
const auditWhen=e=>{const d=new Date(e.zeit);return isNaN(d)?e.zeit:`${fmtDate.format(d)} ${fmtTime.format(d)}`;};
function auditRows(src){
  if(src==="team")return auditTeamChains().flatMap(c=>c.entries);
  return auditVerify(auditFiles,false).entries;
}
function auditFilter(list,range,q){
  const now=Date.now(),from=range==="30"?now-30*864e5:range==="jahr"?new Date(new Date().getFullYear(),0,1).getTime():0;
  q=normKey(q||"");
  return list.filter(e=>new Date(e.zeit).getTime()>=from&&(!q||normKey([e.wer,e.konto,artName(e.art),e.objekt,e.text].join(" ")).includes(q)))
    .sort((a,b)=>String(b.zeit).localeCompare(String(a.zeit))||b.nr-a.nr);
}
function auditCsv(list){
  const q=v=>{v=str(v);return /[;"\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;};
  const head=[L("Nr.","No."),L("Zeit","Time"),L("Wer","Who"),L("Konto","Account"),L("Was","What"),L("Betrifft","Concerns"),L("Details","Details"),L("Prüfsumme","Checksum")];
  return "﻿"+[head.join(";")].concat(list.map(e=>[e.nr,auditWhen(e),e.wer,e.konto,artName(e.art),e.objekt,e.text,e.hash].map(q).join(";"))).join("\r\n")+"\r\n";
}

/* a small PDF writer: Courier for the table, Helvetica for headings, WinAnsi encoding (covers German) */
const PDF_WIN={"€":128,"‚":130,"„":132,"…":133,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"™":153};
function pdfText(s){let o="";for(const ch of str(s)){const c=ch.charCodeAt(0);const b=PDF_WIN[ch]||(c<256?c:63);const t=String.fromCharCode(b);o+=t==="("||t===")"||t==="\\"?"\\"+t:b<32?" ":t;}return o;}
function pdfWrap(s,width){const out=[];str(s).split("\n").forEach(par=>{let line="";par.split(/\s+/).forEach(w=>{while(w.length>width){if(line){out.push(line);line="";}out.push(w.slice(0,width));w=w.slice(width);}if(!line)line=w;else if((line+" "+w).length<=width)line+=" "+w;else{out.push(line);line=w;}});out.push(line);});return out;}
function makePdf(pages,landscape){
  const W=landscape?842:595,H=landscape?595:842,objs=[];
  const add=s=>{objs.push(s);return objs.length;};
  add("<< /Type /Catalog /Pages 2 0 R >>");add("");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  const kids=[];
  pages.forEach(ops=>{
    const body=ops.map(o=>`BT /${o.f} ${o.s} Tf ${o.x} ${H-o.y} Td (${pdfText(o.t)}) Tj ET`).join("\n");
    const c=add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${c} 0 R >>`));
  });
  objs[1]=`<< /Type /Pages /Kids [${kids.map(k=>k+" 0 R").join(" ")}] /Count ${kids.length} >>`;
  let out="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const offs=[];
  objs.forEach((o,i)=>{offs.push(out.length);out+=`${i+1} 0 obj\n${o}\nendobj\n`;});
  const x=out.length;out+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+offs.map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  const bytes=new Uint8Array(out.length);for(let i=0;i<out.length;i++)bytes[i]=out.charCodeAt(i)&255;
  return new Blob([bytes],{type:"application/pdf"});
}
function auditPdf(list,title,check){
  const pages=[];let ops=[],y=0;const top=50,bottom=560,lh=10.5;
  const cols=[[5,L("Nr.","No.")],[16,L("Zeit","Time")],[20,L("Wer","Who")],[26,L("Was","What")],[28,L("Betrifft","Concerns")],[40,L("Details","Details")]];
  const newPage=()=>{if(ops.length)pages.push(ops);ops=[];y=top;
    ops.push({f:"F2",s:13,x:40,y:y,t:title});y+=16;
    ops.push({f:"F1",s:8.5,x:40,y:y,t:`${L("Erstellt","Created")} ${fmtDate.format(new Date())} ${fmtTime.format(new Date())} · ${auditWer()}${auditKonto()?" ("+auditKonto()+")":""} · ${check}`});y+=18;
    let x=40;cols.forEach(([w,h])=>{ops.push({f:"F3",s:8,x,y,t:h});x+=w*4.8+4;});y+=lh+2;};
  newPage();
  list.forEach(e=>{
    const cells=[String(e.nr),auditWhen(e),e.wer,artName(e.art),e.objekt,e.text].map((v,i)=>pdfWrap(v,cols[i][0]));
    const n=Math.max(...cells.map(c=>c.length));if(y+n*lh>bottom)newPage();
    let x=40;cells.forEach((c,i)=>{c.forEach((t,j)=>ops.push({f:"F3",s:8,x,y:y+j*lh,t}));x+=cols[i][0]*4.8+4;});y+=n*lh+3;
  });
  if(!list.length)ops.push({f:"F1",s:10,x:40,y,t:L("Keine Einträge im gewählten Zeitraum.","No entries in the chosen period.")});
  pages.push(ops);
  pages.forEach((p,i)=>p.push({f:"F1",s:8,x:40,y:580,t:`${L("Seite","Page")} ${i+1} / ${pages.length} · Rosetta ${COCKPIT_VERSION}`}));
  return makePdf(pages,true);
}
/* description for the data protection officer (Art. 30 GDPR record and access concept) */
function auditDpoText(){
  const years=state.prefs.auditYears||6,t=typeof team==="function"?team():{},coll=auditTeamCollect();
  const de=[
    ["Beschreibung des Freigabe-Protokolls in Rosetta",""],
    ["Zweck","Nachweis, wer wann welchen Ablauf freigegeben, geändert oder durchgeführt hat und wann Daten an einen Cloud-Dienst (Anthropic) gingen. Grundlage für Revision, Datenschutz-Kontrolle und Leitung."],
    ["Was notiert wird","Laufende Nummer, Zeitpunkt, Name aus „Meine Angaben“, Benutzerkonto des Rechners, Art der Freigabe, betroffener Ablauf oder Bereich und eine kurze Beschreibung (z. B. „3 von 4 Schritten, 2 Pflicht-Regeln bestätigt“)."],
    ["Was nie notiert wird","Inhalte: keine Texte, Feldwerte, Kundendaten, Dateien, Prompts oder KI-Antworten. Bei Cloud-Anfragen nur Modell, Ablauf, Zeichenzahl und ob pseudonymisiert wurde."],
    ["Wo es liegt",`Im Datenordner der Person auf ihrem Rechner, Ordner „freigaben“, eine Datei je Jahr.${coll?` Zusätzlich im geteilten Team-Ordner „${t.name||"Team"}“, Ordner „freigaben“, eine Datei je Person und Jahr (Vorgabe des Teams).`:" Es verlässt den Rechner nicht (keine Sammlung im Team eingestellt)."}`],
    ["Schutz vor Veränderung","Jede Zeile enthält die SHA-256-Prüfsumme der vorigen. Rosetta hängt nur an und schreibt keine Zeile um. Jede nachträgliche Änderung, Löschung oder Einfügung wird beim Öffnen des Protokolls mit Nummer angezeigt. Grenze: Wer Schreibzugriff auf den Ordner hat, kann Dateien löschen. Das ist erkennbar (Lücke oder fehlende Datei), aber nicht verhinderbar. Für zusätzliche Sicherheit: Team-Ordner mit Versionsverlauf (SharePoint, OneDrive, Google Drive) nutzen und das Protokoll regelmäßig als PDF exportieren."],
    ["Aufbewahrung",`${years} Jahre, gezählt ab Ende des Kalenderjahres. Danach löscht Rosetta das ganze Jahr und notiert die Löschung mit der letzten Prüfsumme in der Kette. Einstellbar: 1, 3, 6 oder 10 Jahre.`],
    ["Zugriff","Die Person selbst. Im Team-Ordner alle, die den Ordner lesen dürfen; das legt die IT über die Ordnerrechte fest. Empfehlung: Lesen nur für Teamleitung, Datenschutz und Revision."],
    ["Rechtsgrundlage (Vorschlag, bitte prüfen)","Art. 6 Abs. 1 lit. c und f DSGVO (Nachweispflichten, berechtigtes Interesse an nachvollziehbaren Freigaben). Keine Leistungs- oder Verhaltenskontrolle; bei Betriebsrat Mitbestimmung nach § 87 Abs. 1 Nr. 6 BetrVG beachten."],
    ["Export","Als Tabelle (CSV) und als PDF, gefiltert nach Zeitraum, jeweils mit Prüfsummen und Prüfergebnis."]
  ];
  const en=[
    ["Description of the approval log in Rosetta",""],
    ["Purpose","Proof of who approved, changed or ran which workflow and when data went to a cloud service (Anthropic). Basis for audit, data protection control and management."],
    ["What is recorded","Running number, time, name from “My details”, the computer's user account, type of approval, the workflow or area concerned and a short description (e.g. “3 of 4 steps, 2 mandatory rules confirmed”)."],
    ["What is never recorded","Content: no texts, field values, customer data, files, prompts or AI answers. For cloud requests only model, workflow, number of characters and whether it was pseudonymized."],
    ["Where it is stored",`In the person's data folder on their computer, folder “freigaben”, one file per year.${coll?` Also in the shared team folder “${t.name||"Team"}”, folder “freigaben”, one file per person and year (set by the team).`:" It does not leave the computer (no team collection set)."}`],
    ["Protection against changes","Every line contains the SHA-256 checksum of the previous one. Rosetta only appends and never rewrites a line. Any later change, deletion or insertion is shown with its number when the log is opened. Limit: anyone with write access to the folder can delete files. This is detectable (gap or missing file) but cannot be prevented. For extra safety: use a team folder with version history (SharePoint, OneDrive, Google Drive) and export the log as PDF regularly."],
    ["Retention",`${years} years, counted from the end of the calendar year. Then Rosetta deletes the whole year and records the deletion with the last checksum in the chain. Adjustable: 1, 3, 6 or 10 years.`],
    ["Access","The person themselves. In the team folder everyone allowed to read the folder; IT sets this through folder permissions. Recommendation: read access only for team lead, data protection and audit."],
    ["Legal basis (suggestion, please check)","Art. 6(1)(c) and (f) GDPR (accountability, legitimate interest in traceable approvals). No monitoring of performance or behaviour; where a works council exists, observe co-determination rights."],
    ["Export","As table (CSV) and as PDF, filtered by period, each with checksums and check result."]
  ];
  return isEn()?en:de;
}
function auditDpoPdf(){
  const rows=auditDpoText(),pages=[];let ops=[],y=60;
  const push=()=>{pages.push(ops);ops=[];y=60;};
  rows.forEach(([h,t],i)=>{
    if(i===0){ops.push({f:"F2",s:15,x:50,y,t:h});y+=16;ops.push({f:"F1",s:9,x:50,y,t:`${L("Stand","As of")} ${fmtDate.format(new Date())} · Rosetta ${COCKPIT_VERSION}`});y+=26;return;}
    const lines=pdfWrap(t,92);if(y+14+lines.length*13>800)push();
    ops.push({f:"F2",s:11,x:50,y,t:h});y+=15;lines.forEach(l=>{ops.push({f:"F1",s:10,x:50,y,t:l});y+=13;});y+=10;
  });
  push();return makePdf(pages,false);
}

/* ---------- dialog ---------- */
let auditView={src:"ich",range:"jahr",q:""};
function auditStatusHtml(c,label){
  if(!c.count&&c.ok)return `<div class="audit-state">${esc(L("Noch keine Einträge.","No entries yet."))}</div>`;
  return c.ok?`<div class="audit-state ok"><b>${esc(L("Unverändert","Unchanged"))}</b> ${esc(label?label+": ":"")}${esc(L(`${c.count} Einträge, lückenlos verkettet${c.first?` seit ${auditWhen(c.first)}`:""}.`,`${c.count} entries, chained without gaps${c.first?` since ${auditWhen(c.first)}`:""}.`))}</div>`
    :`<div class="audit-state bad"><b>${esc(L("Achtung","Warning"))}</b> ${esc(label?label+": ":"")}${esc(c.broken.why)} ${esc(L(`Datei ${c.broken.datei}.`,`File ${c.broken.datei}.`))}</div>`;
}
function renderAudit(){
  auditCheck=auditVerify(auditFiles,false);
  const t=typeof team==="function"?team():{},teamOk=t.role==="gestalten"&&(teamLive&&(teamLive.protokolle||[]).length);
  if(!teamOk)auditView.src="ich";
  const chains=auditView.src==="team"?auditTeamChains():[];
  const list=auditFilter(auditRows(auditView.src),auditView.range,auditView.q);
  const head=auditView.src==="team"?chains.map(c=>auditStatusHtml(c,c.person)).join("")||`<div class="audit-state">${esc(L("Im Team-Ordner liegen noch keine Protokolle.","There are no logs in the team folder yet."))}</div>`:auditStatusHtml(auditCheck,"");
  const shown=list.slice(0,300);
  $("#auditBody").innerHTML=head+
    `<div class="audit-bar">${teamOk?`<div class="seg" role="group"><button type="button" data-audit-src="ich" aria-pressed="${auditView.src==="ich"}">Nur ich</button><button type="button" data-audit-src="team" aria-pressed="${auditView.src==="team"}">Ganzes Team</button></div>`:""}
      <select class="field" id="auditRange" aria-label="Zeitraum"><option value="30">Letzte 30 Tage</option><option value="jahr">Dieses Jahr</option><option value="alle">Alles</option></select>
      <input class="field" id="auditQ" type="search" placeholder="Suchen: Name, Ablauf, Art" value="${esc(auditView.q)}"></div>`+
    (shown.length?`<div class="audit-table" role="table"><div class="audit-row audit-th" role="row"><span>Nr.</span><span>Zeit</span><span>Wer</span><span>Was</span><span>Betrifft</span><span>Details</span></div>`+
      shown.map(e=>`<div class="audit-row" role="row"><span>${e.nr}</span><span>${esc(auditWhen(e))}</span><span title="${esc(e.konto||"")}">${esc(e.wer)}</span><span class="audit-art a-${esc(e.art.split("-")[0])}" data-no-i18n>${esc(artName(e.art))}</span><span>${esc(e.objekt)}</span><span>${esc(e.text)}</span></div>`).join("")+`</div>`
      +(list.length>shown.length?`<p class="hint">${esc(L(`Angezeigt: die neuesten 300 von ${list.length}. Der Export enthält alle.`,`Showing the newest 300 of ${list.length}. The export contains all.`))}</p>`:"")
      :`<p class="hint">${esc(L("Keine Einträge im gewählten Zeitraum.","No entries in the chosen period."))}</p>`);
  $("#auditRange").value=auditView.range;
  $("#auditYears").value=String(state.prefs.auditYears||6);
  $("#auditTeamRow").hidden=t.role!=="gestalten";$("#auditCollect").checked=state.prefs.teamCollect===true;
  $("#auditMemberNote").hidden=!(t.role==="nutzen"&&auditTeamCollect());
}
function openAudit(){auditView.q="";renderAudit();if(!$("#auditDlg").open)$("#auditDlg").showModal();}
function auditExportName(ext){return `${L("Freigabe-Protokoll","Approval-log")}_${auditView.src==="team"?auditSafe((typeof team==="function"?team().name:"")||"Team")+"_":""}${iso(new Date())}.${ext}`;}
function auditCheckLine(){
  if(auditView.src==="team"){const cs=auditTeamChains(),bad=cs.filter(c=>!c.ok);return bad.length?L(`Prüfung: ${bad.length} von ${cs.length} Protokollen auffällig`,`Check: ${bad.length} of ${cs.length} logs show problems`):L(`Prüfung: ${cs.length} Protokolle unverändert`,`Check: ${cs.length} logs unchanged`);}
  const c=auditVerify(auditFiles,false);return c.ok?L(`Prüfung: unverändert, ${c.count} Einträge lückenlos`,`Check: unchanged, ${c.count} entries without gaps`):L("Prüfung: AUFFÄLLIG – ","Check: PROBLEM – ")+c.broken.why;
}
$("#auditDlg").addEventListener("input",e=>{if(e.target.id==="auditQ"){auditView.q=e.target.value;clearTimeout(renderAudit.t);renderAudit.t=setTimeout(()=>{const pos=e.target.selectionStart;renderAudit();const q=$("#auditQ");q.focus();try{q.setSelectionRange(pos,pos);}catch(x){}},200);}});
$("#auditDlg").addEventListener("change",e=>{
  const t=e.target;
  if(t.id==="auditRange"){auditView.range=t.value;renderAudit();}
  if(t.id==="auditYears"){const v=Number(t.value);if(!AUDIT_YEARS.includes(v))return;const old=state.prefs.auditYears||6;state.prefs.auditYears=v;commit();
    audit("aufbewahrung",L("Freigabe-Protokoll","Approval log"),L(`Aufbewahrung von ${old} auf ${v} Jahre geändert.`,`Retention changed from ${old} to ${v} years.`));auditRetention();renderAudit();}
  if(t.id==="auditCollect"){state.prefs.teamCollect=t.checked;commit();
    audit("einstellung",L("Team-Standard","Team standard"),t.checked?L("Freigabe-Protokolle im Team-Ordner sammeln: an (gilt nach dem nächsten Veröffentlichen).","Collect approval logs in the team folder: on (applies after the next publish)."):L("Freigabe-Protokolle im Team-Ordner sammeln: aus (gilt nach dem nächsten Veröffentlichen).","Collect approval logs in the team folder: off (applies after the next publish)."));
    toast(L("Gilt für alle, sobald du den Team-Standard das nächste Mal veröffentlichst.","Applies to everyone once you publish the team standard next time."));renderAudit();}
});
$("#auditDlg").addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.auditSrc){auditView.src=b.dataset.auditSrc;renderAudit();return;}
  const list=()=>auditFilter(auditRows(auditView.src),auditView.range,auditView.q);
  const what=L({"30":"letzte 30 Tage",jahr:"dieses Jahr",alle:"alles"}[auditView.range],{"30":"last 30 days",jahr:"this year",alle:"everything"}[auditView.range]);
  if(b.id==="auditCsv"){const l=list();if(await downloadFile(auditExportName("csv"),auditCsv(l),"text/csv"))audit("protokoll-export",auditView.src==="team"?L("ganzes Team","whole team"):L("eigenes Protokoll","own log"),L(`Als Tabelle (CSV), ${what}, ${l.length} Einträge.`,`As table (CSV), ${what}, ${l.length} entries.`));return;}
  if(b.id==="auditPdfBtn"){const l=list();const title=L("Freigabe-Protokoll","Approval log")+(auditView.src==="team"?` · ${team().name||"Team"}`:"")+` · ${what}`;
    if(await downloadFile(auditExportName("pdf"),auditPdf(l,title,auditCheckLine()),"application/pdf"))audit("protokoll-export",auditView.src==="team"?L("ganzes Team","whole team"):L("eigenes Protokoll","own log"),L(`Als PDF, ${what}, ${l.length} Einträge.`,`As PDF, ${what}, ${l.length} entries.`));return;}
  if(b.id==="auditDpo"){await downloadFile(`${L("Freigabe-Protokoll_Beschreibung-Datenschutz","Approval-log_data-protection-description")}.pdf`,auditDpoPdf(),"application/pdf");return;}
});

/* ---------- start ---------- */
auditLoad();
setTimeout(()=>{auditRetention();auditTeamFill();},1500);

/* ===== Übersicht für die Leitung: Einhaltung auf einen Blick =====
   Quelle ist das Freigabe-Protokoll: im Team die gesammelten Protokolle aller (wenn die gestaltende Person das
   eingeschaltet hat), sonst das eigene. Bewusst keine Zahlen je Person (keine Leistungskontrolle): je Person nur,
   ob ihr Protokoll unverändert ist und welche Version des Team-Standards sie nutzt. */
let mgmtDays=30;
function mgmtData(days){
  const t=typeof team==="function"?team():{},teamSrc=t.role==="gestalten"&&!!(teamLive&&(teamLive.protokolle||[]).length);
  const chains=teamSrc?auditTeamChains():[Object.assign({person:auditWer()},auditVerify(auditFiles,false))];
  const from=Date.now()-days*864e5,inP=e=>new Date(e.zeit).getTime()>=from;
  const ev=chains.flatMap(c=>c.entries.map(e=>Object.assign({},e,{_p:c.person}))).filter(inP);
  const D=e=>e.daten||{};
  const runs=ev.filter(e=>e.art==="lauf"||e.art==="lauf-ohne-klick");
  const complete=runs.filter(e=>D(e).schritte!=null&&D(e).erledigt>=D(e).schritte).length;
  const rules=runs.reduce((a,e)=>a+(Number(D(e).regeln)||0),0);
  const cloud=ev.filter(e=>e.art==="ki-cloud"||e.art==="ki-cloud-datei"||e.art==="chat-cloud"),pseudo=cloud.filter(e=>D(e).pseudonym===true).length;
  const chatOk=ev.filter(e=>e.art==="chat-erlaubt").length,chatNo=ev.filter(e=>e.art==="chat-abgelehnt").length;
  const okChains=chains.filter(c=>c.ok).length;
  const current=teamSrc&&teamCheck&&teamCheck.ok?teamCheck.m.version:0;
  const people=teamSrc?chains.map(c=>{const vs=c.entries.filter(e=>(e.art==="team-beigetreten"||e.art==="team-aktualisiert"||e.art==="team-veroeffentlicht")&&D(e).version).map(e=>Number(D(e).version));
    const last=c.entries.length?c.entries[c.entries.length-1]:null;
    return {person:c.person,ok:c.ok,why:c.ok?"":c.broken.why,version:vs.length?Math.max(...vs):0,last:last?last.zeit:""};}):[];
  // flows: runs per flow in the period, plus active flows nobody used
  const byFlow=new Map();
  runs.forEach(e=>{const k=D(e).ablauf||e.objekt;const x=byFlow.get(k)||{title:e.objekt,runs:0,complete:0,last:""};x.runs++;if(D(e).schritte!=null&&D(e).erledigt>=D(e).schritte)x.complete++;if(e.zeit>x.last)x.last=e.zeit;x.title=e.objekt;byFlow.set(k,x);});
  (state.flows||[]).filter(f=>f.status!=="entwurf").forEach(f=>{const x=byFlow.get(f.id)||{title:f.title,runs:0,complete:0,last:""};x.cloud=!!f.cloudOk;x.pseudoOff=!!f.cloudOk&&f.pseudo===false;x.known=true;byFlow.set(f.id,x);});
  const flows=[...byFlow.values()].sort((a,b)=>b.runs-a.runs||a.title.localeCompare(b.title));
  const cloudGrants=ev.filter(e=>e.art==="cloud-erlaubt"||e.art==="cloud-entzogen"||e.art==="pseudonym-aus");
  const hints=[];
  chains.filter(c=>!c.ok).forEach(c=>hints.push(L(`Protokoll ${teamSrc?"von "+c.person+" ":""}auffällig: ${c.broken.why}`,`Log ${teamSrc?"of "+c.person+" ":""}shows a problem: ${c.broken.why}`)));
  if(cloud.length>pseudo)hints.push(L(`${cloud.length-pseudo} von ${cloud.length} Sendungen an Anthropic waren nicht pseudonymisiert.`,`${cloud.length-pseudo} of ${cloud.length} transfers to Anthropic were not pseudonymized.`));
  flows.filter(f=>f.pseudoOff).forEach(f=>hints.push(L(`„${f.title}“ darf an Anthropic senden, ohne zu pseudonymisieren.`,`“${f.title}” may send to Anthropic without pseudonymizing.`)));
  const old=people.filter(p=>current&&p.version&&p.version<current);if(old.length)hints.push(L(`${old.length} ${old.length===1?"Person nutzt":"Personen nutzen"} eine ältere Version des Team-Standards.`,`${old.length} ${old.length===1?"person uses":"people use"} an older version of the team standard.`));
  const unused=flows.filter(f=>f.known&&!f.runs);if(unused.length&&flows.length)hints.push(L(`${unused.length} freigegebene ${unused.length===1?"Ablauf wurde":"Abläufe wurden"} im Zeitraum nicht genutzt.`,`${unused.length} approved ${unused.length===1?"workflow was":"workflows were"} not used in the period.`));
  if(t.role==="gestalten"&&!state.prefs.teamCollect)hints.push(L("Die Protokolle des Teams werden nicht gesammelt. Diese Übersicht zeigt nur dein eigenes Protokoll. Einschalten im Freigabe-Protokoll.","Team logs are not collected. This overview shows only your own log. Switch it on in the approval log."));
  return {teamSrc,chains,okChains,runs:runs.length,complete,rules,cloud:cloud.length,pseudo,chatOk,chatNo,current,people,flows,cloudGrants,hints,changes:ev.filter(e=>/^ablauf-(freigegeben|geaendert|geloescht)$/.test(e.art)).length};
}
const pct=(a,b)=>b?Math.round(a*100/b)+" %":"–";
function renderMgmt(){
  const d=mgmtData(mgmtDays);
  const tile=(n,label,sub,warn)=>`<div class="kpi${warn?" warn":""}"><b>${esc(String(n))}</b><span>${esc(label)}</span>${sub?`<small>${esc(sub)}</small>`:""}</div>`;
  $("#mgmtBody").innerHTML=
    `<div class="audit-bar"><select class="field" id="mgmtRange" aria-label="Zeitraum"><option value="30">Letzte 30 Tage</option><option value="90">Letzte 90 Tage</option><option value="365">Letzte 12 Monate</option></select>
      <span class="hint" style="margin:0">${esc(d.teamSrc?L(`Quelle: Protokolle von ${d.chains.length} Personen im Team-Ordner`,`Source: logs of ${d.chains.length} people in the team folder`):L("Quelle: dein eigenes Freigabe-Protokoll","Source: your own approval log"))}</span></div>
    <div class="kpis">
      ${tile(d.runs,L("Abläufe durchgeführt","Workflows run"),d.runs?L(`${pct(d.complete,d.runs)} vollständig`,`${pct(d.complete,d.runs)} complete`):"",d.runs&&d.complete<d.runs)}
      ${tile(d.rules,L("Pflicht-Regeln bestätigt","Mandatory rules confirmed"),"")}
      ${tile(d.cloud,L("Sendungen an Anthropic","Transfers to Anthropic"),d.cloud?L(`${pct(d.pseudo,d.cloud)} pseudonymisiert`,`${pct(d.pseudo,d.cloud)} pseudonymized`):"",d.cloud>d.pseudo)}
      ${tile(`${d.chatOk} / ${d.chatNo}`,L("Chat-Aktionen erlaubt / abgelehnt","Chat actions allowed / declined"),"")}
      ${tile(d.changes,L("Abläufe freigegeben oder geändert","Workflows approved or changed"),"")}
      ${tile(`${d.okChains} / ${d.chains.length}`,L("Protokolle unverändert","Logs unchanged"),"",d.okChains<d.chains.length)}
    </div>
    <h3 class="mgmt-h">${esc(L("Handlungsbedarf","Action needed"))}</h3>
    ${d.hints.length?`<ul class="mgmt-hints">${d.hints.map(h=>`<li>${esc(h)}</li>`).join("")}</ul>`:`<p class="audit-state ok" style="margin:0">${esc(L("Alles in Ordnung. Nichts zu tun.","All good. Nothing to do."))}</p>`}
    <h3 class="mgmt-h">${esc(L("Abläufe","Workflows"))}</h3>
    ${d.flows.length?`<div class="audit-table"><div class="audit-row mgmt-row audit-th"><span>${esc(L("Ablauf","Workflow"))}</span><span>${esc(L("Läufe","Runs"))}</span><span>${esc(L("Vollständig","Complete"))}</span><span>${esc(L("Zuletzt","Last"))}</span><span>Anthropic</span></div>`+
      d.flows.map(f=>`<div class="audit-row mgmt-row"><span>${esc(f.title)}</span><span>${f.runs}</span><span>${pct(f.complete,f.runs)}</span><span>${f.last?esc(auditWhen({zeit:f.last})):"–"}</span><span>${f.cloud?(f.pseudoOff?esc(L("erlaubt, ohne Pseudonymisierung","allowed, without pseudonymization")):esc(L("erlaubt","allowed"))):"–"}</span></div>`).join("")+`</div>`:`<p class="hint">${esc(L("Noch keine Abläufe.","No workflows yet."))}</p>`}
    ${d.teamSrc?`<h3 class="mgmt-h">${esc(L("Team-Stand","Team status"))}</h3><p class="hint" style="margin:0 0 6px">${esc(L(`Aktuelle Version: ${d.current||"?"}. Je Person nur Version und Prüfung, keine Leistungszahlen.`,`Current version: ${d.current||"?"}. Per person only version and check, no performance figures.`))}</p>
      <div class="audit-table"><div class="audit-row mgmt-row2 audit-th"><span>${esc(L("Person","Person"))}</span><span>${esc(L("Version","Version"))}</span><span>${esc(L("Protokoll","Log"))}</span></div>`+
      d.people.map(p=>`<div class="audit-row mgmt-row2"><span>${esc(p.person)}</span><span>${p.version||"?"}${d.current&&p.version&&p.version<d.current?" ⚠":""}</span><span>${p.ok?esc(L("unverändert","unchanged")):`<b>${esc(L("auffällig","problem"))}</b> ${esc(p.why)}`}</span></div>`).join("")+`</div>`:""}`;
  $("#mgmtRange").value=String(mgmtDays);
}
function openMgmt(){renderMgmt();if(!$("#mgmtDlg").open)$("#mgmtDlg").showModal();}
function mgmtPdf(){
  const d=mgmtData(mgmtDays),pages=[];let ops=[],y=60;
  const line=(t,f,s,gap)=>{pdfWrap(t,f==="F2"?70:95).forEach(l=>{if(y>790){pages.push(ops);ops=[];y=60;}ops.push({f,s,x:50,y,t:l});y+=s+3;});y+=gap||0;};
  line(L("Übersicht Einhaltung","Compliance overview")+(d.teamSrc?` · ${team().name||"Team"}`:""),"F2",15,4);
  line(`${L("Zeitraum","Period")}: ${L(`letzte ${mgmtDays} Tage`,`last ${mgmtDays} days`)} · ${L("Stand","As of")} ${fmtDate.format(new Date())} ${fmtTime.format(new Date())} · Rosetta ${COCKPIT_VERSION}`,"F1",9,12);
  line(L("Kennzahlen","Key figures"),"F2",11,2);
  [[L("Abläufe durchgeführt","Workflows run"),d.runs?`${d.runs} (${pct(d.complete,d.runs)} ${L("vollständig","complete")})`:"0"],[L("Pflicht-Regeln bestätigt","Mandatory rules confirmed"),d.rules],[L("Sendungen an Anthropic","Transfers to Anthropic"),d.cloud?`${d.cloud} (${pct(d.pseudo,d.cloud)} ${L("pseudonymisiert","pseudonymized")})`:"0"],[L("Chat-Aktionen erlaubt / abgelehnt","Chat actions allowed / declined"),`${d.chatOk} / ${d.chatNo}`],[L("Abläufe freigegeben oder geändert","Workflows approved or changed"),d.changes],[L("Protokolle unverändert","Logs unchanged"),`${d.okChains} / ${d.chains.length}`]]
    .forEach(([k,v])=>line(`${k}: ${v}`,"F1",10));
  y+=8;line(L("Handlungsbedarf","Action needed"),"F2",11,2);
  (d.hints.length?d.hints:[L("Alles in Ordnung.","All good.")]).forEach(h=>line("• "+h,"F1",10));
  y+=8;line(L("Abläufe","Workflows"),"F2",11,2);
  d.flows.forEach(f=>line(`${f.title}: ${f.runs} ${f.runs===1?L("Lauf","run"):L("Läufe","runs")}${f.runs?`, ${pct(f.complete,f.runs)} ${L("vollständig","complete")}`:""}${f.cloud?`, Anthropic ${f.pseudoOff?L("ohne Pseudonymisierung","without pseudonymization"):L("erlaubt","allowed")}`:""}`,"F3",8.5));
  if(d.teamSrc){y+=8;line(L("Team-Stand","Team status"),"F2",11,2);d.people.forEach(p=>line(`${p.person}: ${L("Version","version")} ${p.version||"?"}, ${p.ok?L("Protokoll unverändert","log unchanged"):L("Protokoll auffällig: ","log problem: ")+p.why}`,"F3",8.5));}
  pages.push(ops);return makePdf(pages,false);
}
$("#mgmtDlg").addEventListener("change",e=>{if(e.target.id==="mgmtRange"){mgmtDays=Number(e.target.value)||30;renderMgmt();}});
$("#mgmtDlg").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
  if(b.id==="mgmtPdf"){if(await downloadFile(`${L("Uebersicht-Einhaltung","Compliance-overview")}_${iso(new Date())}.pdf`,mgmtPdf(),"application/pdf"))audit("protokoll-export",L("Übersicht für die Leitung","Management overview"),L(`Als PDF, letzte ${mgmtDays} Tage.`,`As PDF, last ${mgmtDays} days.`));}
  if(b.id==="mgmtAudit"){$("#mgmtDlg").close();openAudit();}});
document.addEventListener("click",e=>{if(e.target.closest("[data-mgmt-open]")){if($("#setDlg").open)$("#setDlg").close();openMgmt();}});
