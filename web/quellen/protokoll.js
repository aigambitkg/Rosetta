/* ===== Freigabe-Protokoll: wer hat wann was freigegeben =====
   Jede Freigabe wird eine Zeile in freigaben/<Jahr>.jsonl im Datenordner. Die Zeilen sind verkettet: Jede trägt die
   Prüfsumme (SHA-256) der vorigen. Wird eine Zeile geändert, gelöscht oder eingeschoben, passt die Kette nicht mehr,
   und Rosetta zeigt genau die Stelle. Die App hängt nur an, sie schreibt nie eine Zeile um.
   Inhalte (Texte, Feldwerte, KI-Antworten) stehen nie im Protokoll, nur wer, wann, was und welcher Ablauf.
   Aufbewahrung: ganze Jahre, Standard 6. Ältere Jahre löscht Rosetta zum Jahreswechsel und notiert das in der Kette.
   Im Team kann die gestaltende Person festlegen, dass jede Zeile zusätzlich in den Team-Ordner geht
   (freigaben/<Konto>-<Jahr>.jsonl), damit Datenschutz und Leitung das ganze Team sehen.

   Drei Sicherungen über die Kette hinaus (ab 2026-12-03, alle nur auf diesem Rechner, nichts wird gesendet):
   1. Persönlicher Schlüssel: Jede Zeile trägt eine Signatur (ECDSA P-256, Felder "sk" und "sig"). Den öffentlichen
      Teil hinterlegt ein Eintrag "schluessel" in der Kette. Niemand ohne diesen Schlüssel kann Zeilen einer Person
      nachbauen. Die Teamleitung bestätigt einmal den Code der Person; ab dann ist der Name geprüft.
   2. Wasserstand: Rosetta merkt sich außerhalb des Protokolls Nummer und Prüfsumme der letzten Zeile. Fehlt das Ende
      oder wurde das Protokoll ersetzt, fällt das beim Start auf und wird als "protokoll-luecke" in der Kette notiert.
   3. Gegenzeichnung: Im Team notiert Rosetta höchstens einmal am Tag im eigenen Protokoll, bis zu welcher Nummer es
      das Protokoll der anderen gesehen hat. Schreibt jemand das eigene Protokoll später um, passt es nicht mehr dazu.
   Die Prüfsumme deckt dieselben Felder wie bisher. Ältere Versionen lesen die neuen Zeilen ohne Fehlalarm. */
/* PACE "Alternative": jede Sicherung lässt sich hier einzeln abschalten, ohne das Protokoll selbst zu berühren */
const AUDIT_SWITCH={signatur:true,wasserstand:true,gegenzeichnung:true};
const AUDIT_GENESIS="0".repeat(64);
const AUDIT_YEARS=[1,3,6,10];
const AUDIT_ART={
  "ablauf-freigegeben":["Ablauf freigegeben","Workflow approved"],
  "ablauf-geaendert":["Ablauf geändert","Workflow changed"],
  "ablauf-geloescht":["Ablauf gelöscht","Workflow deleted"],
  "wissen-aufgenommen":["Wissen aufgenommen","Knowledge added"],
  "wissen-geaendert":["Wissen geändert","Knowledge changed"],
  "wissen-geloescht":["Wissen gelöscht","Knowledge deleted"],
  "cloud-erlaubt":["Senden an Anthropic erlaubt","Sending to Anthropic allowed"],
  "cloud-entzogen":["Senden an Anthropic entzogen","Sending to Anthropic withdrawn"],
  "pseudonym-aus":["Pseudonymisierung ausgeschaltet","Pseudonymization switched off"],
  "pseudonym-an":["Pseudonymisierung eingeschaltet","Pseudonymization switched on"],
  "lauf":["Ablauf durchgeführt","Workflow run"],
  "lauf-ohne-klick":["Ablauf ohne Klick durchgeführt","Workflow run without click"],
  "entscheidung":["Im Ablauf entschieden","Decided in a workflow"],
  "ablauf-weg":["Weg eines Ablaufs festgehalten","Way of a workflow recorded"],
  "ki-cloud":["An Anthropic gesendet","Sent to Anthropic"],
  "ki-cloud-datei":["Datei an Anthropic gesendet","File sent to Anthropic"],
  "chat-erlaubt":["Aktion im Chat erlaubt","Chat action allowed"],
  "chat-abgelehnt":["Aktion im Chat abgelehnt","Chat action declined"],
  "chat-cloud":["Chat an Anthropic","Chat to Anthropic"],
  "tab-aktion":["KI-Aktion im Tab","AI action in a tab"],
  "ki-tab-erlaubt":["KI-Bedienung im Tab erlaubt","AI operation in the tab allowed"],
  "ki-tab-entzogen":["KI-Bedienung im Tab entzogen","AI operation in the tab withdrawn"],
  "ki-lauf":["KI-Lauf beendet","AI run finished"],
  "eingangspruefung":["Eingangsprüfung","Input check"],
  "einstellung":["Einstellung geändert","Setting changed"],
  "team-veroeffentlicht":["Team-Standard veröffentlicht","Team standard published"],
  "team-beigetreten":["Team-Standard übernommen","Team standard joined"],
  "team-verlassen":["Team-Standard verlassen","Team standard left"],
  "team-aktualisiert":["Team-Standard aktualisiert","Team standard updated"],
  "protokoll-export":["Protokoll exportiert","Log exported"],
  "aufbewahrung":["Aufbewahrung geändert","Retention changed"],
  "aufbewahrung-geloescht":["Jahr nach Aufbewahrung gelöscht","Year deleted after retention"],
  "protokoll-beginn":["Protokoll begonnen","Log started"],
  "schluessel":["Persönlicher Schlüssel hinterlegt","Personal key registered"],
  "protokoll-luecke":["Lücke im Protokoll festgestellt","Gap in the log detected"],
  "gegenzeichnung":["Protokoll gegengezeichnet","Log countersigned"],
  "mitglied-bestaetigt":["Identität bestätigt","Identity confirmed"],
  "mitglied-entfernt":["Bestätigung zurückgenommen","Confirmation withdrawn"],
  "identitaet-sso":["Identität über Firmenkonto bestätigt","Identity confirmed through company account"],
  "standard-geaendert":["Standard geändert","Standard changed"],
  "standard-geloescht":["Standard gelöscht","Standard deleted"],
  "regeln-geaendert":["Tool-Regeln geändert","Tool rules changed"],
  "regel-geprueft":["Regeln durchgesehen","Rules reviewed"],
  "kenntnisnahme":["Gelesen und verstanden","Read and understood"],
  "notfall-weiter":["Notfall-Weiter trotz abgelaufenem Team-Standard","Emergency continue despite expired team standard"],
  "steckbrief-geaendert":["Tool-Steckbrief geändert","Tool profile changed"],
  "register-uebernommen":["KI-Register-Eintrag in Steckbrief übernommen","AI register entry taken over into a profile"],
  "update":["Rosetta aktualisiert","Rosetta updated"]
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
const auditTeamSent=new Set();     // "nr:hash" of lines handed to the team folder in this session
function auditLoad(){
  auditFiles={};
  if(AUDIT_APP)(APPB_A.protokoll||[]).forEach(f=>{if(/^\d{4}\.jsonl$/.test(f.datei))auditFiles[f.datei]=String(f.inhalt||"");});
  else{try{const o=JSON.parse(localStorage.getItem(AUDIT_LS)||"{}");Object.keys(o).forEach(k=>{if(/^\d{4}\.jsonl$/.test(k))auditFiles[k]=String(o[k]);});}catch(e){}}
  auditCheck=auditVerify(auditFiles,false);
  auditHead=auditCheck.head;
  auditAnnounced="";auditCheck.entries.forEach(e=>{if(e.art==="schluessel"&&e.daten&&e.daten.code)auditAnnounced=str(e.daten.code);});
  auditKeyReady=auditTimeout(auditKeyInit(),4000).catch(()=>null);
}
function auditStoreLocal(){try{localStorage.setItem(AUDIT_LS,JSON.stringify(auditFiles));}catch(e){}}

/* ---------- personal key: signs every line, lives in einstellungen/protokoll-schluessel.json (never in the team folder) ---------- */
const AUDIT_KEY_FILE="einstellungen/protokoll-schluessel.json",AUDIT_KEY_LS="rosetta-freigaben-schluessel",AUDIT_MARK_LS="rosetta-freigaben-stand";
var auditKeyRaw;                   // text of the key file; undefined = not read yet
var auditMark;                     // {nr,hash}: last line this computer wrote, kept outside the log; undefined = not read yet
let auditKey=null;                 // {priv,x,y,code} once ready
let auditAnnounced="";             // code of the key the chain already knows
let auditQueue=Promise.resolve();  // lines are signed and handed to the app strictly in order
function auditKeyJson(){
  if(auditKeyRaw===undefined){
    auditKeyRaw="";
    try{if(AUDIT_APP){const f=(APPB_A.files||[]).find(x=>x.path===AUDIT_KEY_FILE);if(f)auditKeyRaw=String(f.content||"");}else auditKeyRaw=localStorage.getItem(AUDIT_KEY_LS)||"";}catch(e){}
  }
  return auditKeyRaw;
}
function auditMarkGet(){
  if(auditMark===undefined){
    auditMark=null;
    try{let o=null;
      if(AUDIT_APP){const f=(APPB_A.files||[]).find(x=>x.path==="einstellungen/cockpit.json");o=f?(JSON.parse(f.content)||{}).freigaben_stand:null;}
      else o=JSON.parse(localStorage.getItem(AUDIT_MARK_LS)||"null");
      if(o&&Number.isInteger(o.nr)&&o.nr>0&&/^[0-9a-f]{64}$/.test(str(o.pruefsumme)))auditMark={nr:o.nr,hash:o.pruefsumme};}catch(e){}
  }
  return auditMark;
}
const auditMarkJson=()=>{const m=auditMarkGet();return m?{nr:m.nr,pruefsumme:m.hash}:undefined;};
function auditMarkSet(nr,hash){
  auditMarkGet();auditMark={nr,hash};
  if(!AUDIT_APP){try{localStorage.setItem(AUDIT_MARK_LS,JSON.stringify(auditMarkJson()));}catch(e){}}
}
const auditTimeout=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error("timeout")),ms))]);
async function auditKeyInit(){
  if(!AUDIT_SWITCH.signatur||!hasCrypto())return null;
  try{
    let jwk=null;try{const o=JSON.parse(auditKeyJson()||"null");jwk=o&&o.schluessel;}catch(e){}
    if(!(jwk&&jwk.d&&jwk.x&&jwk.y&&jwk.crv==="P-256")){
      const k=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
      jwk=await crypto.subtle.exportKey("jwk",k.privateKey);
      auditKeyRaw=JSON.stringify({hinweis:"Persönlicher Schlüssel für das Freigabe-Protokoll. Bleibt auf diesem Rechner, nie weitergeben. Geht er verloren, legt Rosetta einen neuen an; die Teamleitung bestätigt dann den neuen Code.",schluessel:{kty:"EC",crv:"P-256",x:jwk.x,y:jwk.y,d:jwk.d}},null,2)+"\n";
      if(AUDIT_APP)persist();else{try{localStorage.setItem(AUDIT_KEY_LS,auditKeyRaw);}catch(e){}}
    }
    const priv=await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x:jwk.x,y:jwk.y,d:jwk.d,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
    auditKey={priv,x:jwk.x,y:jwk.y,code:await fingerprint(jwk)};
  }catch(e){auditKey=null;}
  return auditKey;
}
let auditKeyReady=Promise.resolve(null);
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
    auditTailCheck();auditBegin();auditAnnounce();
    return auditWrite(art,objekt,text,typeof spurDaten==="function"?spurDaten(art,daten):daten);
  }catch(err){return null;}
}
function auditBegin(){if(!auditHead.nr&&!Object.keys(auditFiles).length)auditWrite("protokoll-beginn","",L("Ab hier wird jede Freigabe notiert.","From here on every approval is recorded."));}
/* the chain learns the public part of the key once; every later line names it by its code */
function auditAnnounce(){
  if(!auditKey||auditAnnounced===auditKey.code)return;
  auditAnnounced=auditKey.code;
  auditWrite("schluessel",auditKey.code,L(`Ab hier sind die Einträge mit dem persönlichen Schlüssel signiert. Code ${auditKey.code}.`,`From here on entries are signed with the personal key. Code ${auditKey.code}.`),{code:auditKey.code,x:auditKey.x,y:auditKey.y});
}
function auditWrite(art,objekt,text,daten){
  const now=new Date(),year=String(now.getFullYear()),file=year+".jsonl";
  const e={nr:auditHead.nr+1,zeit:now.toISOString(),wer:auditWer(),konto:auditKonto(),art,objekt:str(objekt).slice(0,200),text:str(text).replace(/\s+/g," ").trim().slice(0,600),vorher:auditHead.hash};
  if(daten&&typeof daten==="object")e.daten=daten;
  e.hash=sha256hex(auditCanon(e));
  const line=JSON.stringify(e);
  auditFiles[file]=(auditFiles[file]||"")+line+"\n";auditHead={nr:e.nr,hash:e.hash};
  if(AUDIT_SWITCH.wasserstand){auditMarkSet(e.nr,e.hash);if(AUDIT_APP)persist();}
  if(auditCheck){auditCheck.count++;auditCheck.entries.push(e);}
  const teamFile=auditTeamCollect()?auditTeamName(year):"";
  /* the chain is fixed above, at once. Signing needs a moment, so the line goes to the app right after, in order.
     A line is never held back by the signature: if signing fails or takes too long, it is written unsigned. */
  auditQueue=auditQueue.then(async()=>{
    let out=line;
    try{
      await auditKeyReady;
      if(auditKey){const sig=await auditTimeout(crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},auditKey.priv,enc.encode(e.hash)),3000);
        e.sk=auditKey.code;e.sig=b64(sig);out=JSON.stringify(e);
        if(auditFiles[file])auditFiles[file]=auditFiles[file].replace(line+"\n",out+"\n");}
    }catch(err){}
    if(AUDIT_APP){appPost({type:"audit",id:"a"+e.nr,datei:file,zeile:out,teamDatei:teamFile});if(teamFile)auditTeamSent.add(e.nr+":"+e.hash);}
    else{auditStoreLocal();auditAck("a"+e.nr,true);}
    if(auditKey&&auditAnnounced!==auditKey.code)auditAnnounce();
  }).catch(()=>{});
  return e;
}
/* Fail closed (Harness Schritt 2): the app answers every line it was handed. auditFest writes a line and resolves true only
   when the app confirmed it; no answer within 8 seconds counts as not written. Who calls it does nothing with an effect on false. */
const auditWaiting=new Map();
function auditAck(id,ok){const r=auditWaiting.get(id);if(r){auditWaiting.delete(id);r(ok===true);}}
window.__appAudit=auditAck;
function auditFest(art,objekt,text,daten){
  const e=audit(art,objekt,text,daten);if(!e)return Promise.resolve(false);
  return new Promise(res=>{const id="a"+e.nr;auditWaiting.set(id,res);setTimeout(()=>auditAck(id,false),8000);});
}
/* all lines written so far have reached the app (used before exports and in tests) */
const auditFlush=()=>auditQueue;

/* ---------- Wasserstand: is the end of the log still where this computer left it? ---------- */
let auditTailDone=false;
function auditTailState(){
  const m=AUDIT_SWITCH.wasserstand?auditMarkGet():null;if(!m)return {ok:true};
  const es=auditCheck?auditCheck.entries:auditVerify(auditFiles,false).entries,at=es.find(e=>e.nr===m.nr);
  if(at&&at.hash===m.hash)return {ok:true};
  const last=es.length?es[es.length-1].nr:0;
  /* a year deleted after retention takes the marked line with it only if the mark is older than every kept line */
  if(!at&&es.length&&es[0].nr>m.nr)return {ok:true};
  return at?{ok:false,kind:"ersetzt",nr:m.nr,last}:{ok:false,kind:"gekuerzt",nr:m.nr,last};
}
/* runs once per start, before the first new line: a missing end or a replaced log is written down in the chain itself */
function auditTailCheck(){
  if(auditTailDone)return;auditTailDone=true;
  const t=auditTailState();if(t.ok)return;
  const m=Object.assign({},auditMarkGet());
  auditBegin();
  auditWrite("protokoll-luecke",L("Freigabe-Protokoll","Approval log"),t.kind==="ersetzt"
    ?L(`Eintrag Nr. ${t.nr} ist nicht mehr der, den dieser Rechner zuletzt geschrieben hat. Das Protokoll wurde ersetzt oder umgeschrieben.`,`Entry no. ${t.nr} is no longer the one this computer wrote last. The log was replaced or rewritten.`)
    :L(`Dieser Rechner hatte zuletzt Eintrag Nr. ${t.nr} geschrieben, das Protokoll endet aber bei Nr. ${t.last}. Am Ende fehlen Einträge.`,`This computer last wrote entry no. ${t.nr}, but the log ends at no. ${t.last}. Entries are missing at the end.`),
    {art:t.kind,erwartet_nr:m.nr,erwartet_pruefsumme:m.hash,gefunden_nr:t.last});
}
/* entries that did not reach the team folder (folder offline, collection switched on later) are handed in later:
   at start and whenever the team folder is read again. The order in the team file does not matter, the check sorts by number. */
function auditTeamFill(){
  if(!AUDIT_APP||!auditTeamCollect()||!teamLive)return;
  const now=new Date().getFullYear();
  [now-1,now].forEach(y=>{
    const year=String(y),name=auditTeamName(year),mine=auditParse(auditFiles[year+".jsonl"]||"").entries;if(!mine.length)return;
    const file=(teamLive.protokolle||[]).find(f=>f.datei===name);if(!file&&y!==now)return;
    const have=new Set(auditParse(file?file.inhalt:"").entries.map(e=>e.nr+":"+e.hash));
    mine.forEach(e=>{const k=e.nr+":"+e.hash;if(have.has(k)||auditTeamSent.has(k))return;auditTeamSent.add(k);appPost({type:"audit",datei:"",zeile:JSON.stringify(e),teamDatei:name,nurTeam:true});});
  });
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
  if(partial){
    /* team copies are filled by several starts and by sync programs: lines may arrive late or twice.
       Same number with the same checksum is one line; same number with different content is a real problem. */
    const seen=new Map(),uniq=[];
    all.forEach(x=>{const o=seen.get(x[1].nr);if(!o){seen.set(x[1].nr,x[1]);uniq.push(x);}
      else if(o.hash!==x[1].hash&&!broken)broken={datei:x[0],nr:x[1].nr,why:L(`Eintrag Nr. ${x[1].nr} liegt zweimal mit verschiedenem Inhalt vor.`,`Entry no. ${x[1].nr} exists twice with different content.`)};});
    all.length=0;uniq.sort((a,b)=>a[1].nr-b[1].nr).forEach(x=>all.push(x));
  }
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
  return {ok:!broken,broken,count:broken?count:all.length,first,head:last?{nr:Number(last.nr)||0,hash:str(last.hash)}:{nr:0,hash:AUDIT_GENESIS},entries:all.map(x=>x[1]),
    gaps:all.map(x=>x[1]).filter(e=>e.art==="protokoll-luecke")};
}

/* ---------- signatures, identity and countersignatures (asynchronous: WebCrypto) ---------- */
const auditSigCache=new Map();     // "code|hash|sig" -> true/false
const auditKeyCache=new Map();     // "x.y" -> imported public key or null
async function auditPubKey(d){
  const id=str(d.x)+"."+str(d.y);if(auditKeyCache.has(id))return auditKeyCache.get(id);
  let k=null;
  try{if(await fingerprint({x:d.x,y:d.y})===d.code)k=await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x:d.x,y:d.y,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);}catch(e){}
  auditKeyCache.set(id,k);return k;
}
/* one chain -> {signed, unsigned, bad:[nr], code (key of the newest signed line), codes:[all keys], stripped:nr of an unsigned line after signed ones} */
async function auditSigs(entries){
  const out={signed:0,unsigned:0,bad:[],code:"",codes:[],stripped:0,can:hasCrypto()};
  if(!out.can){out.unsigned=entries.length;return out;}
  const keys=new Map();
  for(const e of entries)if(e.art==="schluessel"&&e.daten&&e.daten.code&&!keys.has(e.daten.code))keys.set(e.daten.code,await auditPubKey(e.daten));
  let any=false;
  for(const e of entries){
    if(!e.sig||!e.sk){out.unsigned++;if(any&&!out.stripped)out.stripped=e.nr;continue;}
    any=true;const ck=e.sk+"|"+e.hash+"|"+e.sig;let ok=auditSigCache.get(ck);
    if(ok===undefined){ok=false;const k=keys.get(e.sk);
      if(k){try{ok=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},k,unb64(e.sig),enc.encode(e.hash));}catch(x){ok=false;}}
      if(auditSigCache.size<200000)auditSigCache.set(ck,ok);}
    if(ok){out.signed++;out.code=e.sk;if(!out.codes.includes(e.sk))out.codes.push(e.sk);}else out.bad.push(e.nr);
  }
  return out;
}
/* who is who in the team: the designing person confirms each person's code once (kept in einstellungen/team.json,
   published inside the signed team standard as team-vorgaben.json > mitglieder) */
function auditMembers(){
  const t=typeof team==="function"?team():{};
  if(t.role==="gestalten")return Array.isArray(state.prefs.teamMembers)?state.prefs.teamMembers:[];
  const m=teamVorgaben().mitglieder;return Array.isArray(m)?m:[];
}
const auditMe=()=>auditSafe(auditKonto()||auditWer());
function auditIdentity(person,sig){
  if(person===auditMe()&&auditKey&&sig.code===auditKey.code)return {state:"ich",code:sig.code};
  const m=auditMembers().find(x=>x&&x.person===person);
  if(!sig.signed)return {state:m?"gewechselt":"unsigniert",code:"",known:m?m.code:""};
  if(!m)return {state:"offen",code:sig.code};
  return m.code===sig.code?{state:"bestaetigt",code:sig.code,name:m.name,ueber:str(m.ueber),adresse:str(m.adresse)}:{state:"gewechselt",code:sig.code,known:m.code,name:m.name};
}
/* countersignatures found in any chain are compared with the chain they speak about */
function auditWitnessProblems(chains){
  const by=new Map(chains.map(c=>[c.person,c])),out=new Map();
  chains.forEach(a=>{if(!a.ok)return;a.entries.forEach(w=>{
    if(w.art!=="gegenzeichnung"||!w.daten||!w.daten.person)return;
    const b=by.get(w.daten.person);if(!b||!b.entries.length||b.entries[0].nr>w.daten.nr)return;
    const at=b.entries.find(e=>e.nr===w.daten.nr);
    if(at&&at.hash===w.daten.pruefsumme)return;
    const why=at?L(`Eintrag Nr. ${w.daten.nr} ist nicht mehr der, den ${a.person} am ${auditWhen(w)} gesehen hat. Das Protokoll wurde umgeschrieben.`,`Entry no. ${w.daten.nr} is no longer the one ${a.person} saw on ${auditWhen(w)}. The log was rewritten.`)
      :L(`${a.person} hat am ${auditWhen(w)} Eintrag Nr. ${w.daten.nr} gesehen, das Protokoll endet jetzt früher. Am Ende fehlen Einträge.`,`${a.person} saw entry no. ${w.daten.nr} on ${auditWhen(w)}, the log now ends earlier. Entries are missing at the end.`);
    if(!out.has(b.person))out.set(b.person,why);});});
  return out;
}
/* everything the views need about the team logs, with signatures checked */
async function auditTeamDeep(){
  const chains=auditTeamChains();
  for(const c of chains)c.sig=await auditSigs(c.entries);
  const wit=auditWitnessProblems(chains);
  chains.forEach(c=>{c.id=auditIdentity(c.person,c.sig);c.witness=wit.get(c.person)||"";
    c.sigWhy=c.sig.bad.length?L(`Signatur von Eintrag Nr. ${c.sig.bad[0]} passt nicht${c.sig.bad.length>1?` (und ${c.sig.bad.length-1} weitere)`:""}.`,`Signature of entry no. ${c.sig.bad[0]} does not match${c.sig.bad.length>1?` (and ${c.sig.bad.length-1} more)`:""}.`)
      :c.sig.stripped?L(`Eintrag Nr. ${c.sig.stripped} ist nicht signiert, obwohl frühere Einträge es sind.`,`Entry no. ${c.sig.stripped} is not signed although earlier entries are.`):"";
    c.clean=c.ok&&!c.sigWhy&&!c.witness;});
  /* confirmations through the company account that people presented in their logs (sso.js) */
  if(typeof ssoChain==="function")for(const c of chains){try{c.sso=await ssoChain(c);}catch(e){c.sso=null;}}
  return chains;
}
async function auditOwnDeep(){
  const c=Object.assign({person:auditMe()},auditVerify(auditFiles,false));
  c.sig=await auditSigs(c.entries);c.tail=auditTailState();
  const foreign=c.sig.codes.filter(k=>auditKey&&k!==auditKey.code).length;
  c.sigWhy=c.sig.bad.length?L(`Signatur von Eintrag Nr. ${c.sig.bad[0]} passt nicht${c.sig.bad.length>1?` (und ${c.sig.bad.length-1} weitere)`:""}.`,`Signature of entry no. ${c.sig.bad[0]} does not match${c.sig.bad.length>1?` (and ${c.sig.bad.length-1} more)`:""}.`)
    :c.sig.stripped?L(`Eintrag Nr. ${c.sig.stripped} ist nicht signiert, obwohl frühere Einträge es sind.`,`Entry no. ${c.sig.stripped} is not signed although earlier entries are.`):"";
  c.tailWhy=c.tail.ok?"":c.tail.kind==="ersetzt"?L(`Eintrag Nr. ${c.tail.nr} ist nicht mehr der, den dieser Rechner zuletzt geschrieben hat.`,`Entry no. ${c.tail.nr} is no longer the one this computer wrote last.`)
    :L(`Am Ende fehlen Einträge: zuletzt geschrieben wurde Nr. ${c.tail.nr}, das Protokoll endet bei Nr. ${c.tail.last}.`,`Entries are missing at the end: the last one written was no. ${c.tail.nr}, the log ends at no. ${c.tail.last}.`);
  c.foreign=foreign;c.clean=c.ok&&!c.sigWhy&&!c.tailWhy;
  return c;
}
/* countersign: at most once a day per person, and only a log that checks out. Designing person: everyone.
   Everyone else: the designing person's log. So nobody can rewrite the own log later without it showing. */
const AUDIT_WITNESS_MS=20*36e5;
async function auditWitness(){
  if(!AUDIT_SWITCH.gegenzeichnung||!AUDIT_APP||!auditTeamCollect()||!teamLive||!(teamLive.protokolle||[]).length)return 0;
  const t=team(),me=auditMe(),lead=str(teamVorgaben().gestaltung);let n=0;
  const mine=auditVerify(auditFiles,false).entries.filter(e=>e.art==="gegenzeichnung"&&e.daten);
  /* first what is due at all, then the signatures of just those logs (a large team stays fast) */
  const due=auditTeamChains().filter(c=>{
    if(c.person===me||!c.count||!c.ok||!(t.role==="gestalten"||c.person===lead))return false;
    const last=mine.filter(e=>e.daten.person===c.person).pop();
    return !(last&&(last.daten.nr>=c.head.nr||Date.now()-new Date(last.zeit).getTime()<AUDIT_WITNESS_MS));});
  for(const c of due){
    const g=await auditSigs(c.entries);if(g.bad.length||g.stripped)continue;
    audit("gegenzeichnung",c.person,L(`Protokoll bis Eintrag Nr. ${c.head.nr} gesehen und geprüft.`,`Log seen and checked up to entry no. ${c.head.nr}.`),{person:c.person,nr:c.head.nr,pruefsumme:c.head.hash});n++;
  }
  return n;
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
  const head=[L("Nr.","No."),L("Zeit","Time"),L("Wer","Who"),L("Konto","Account"),L("Was","What"),L("Betrifft","Concerns"),L("Details","Details"),L("Prüfsumme","Checksum"),L("Signiert mit Code","Signed with code"),L("Signatur","Signature")];
  return "﻿"+[head.join(";")].concat(list.map(e=>[e.nr,auditWhen(e),e.wer,e.konto,artName(e.art),e.objekt,e.text,e.hash,e.sk||"",e.sig||""].map(q).join(";"))).join("\r\n")+"\r\n";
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
function auditPdf(list,title,check,seal){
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
  pages.forEach((p,i)=>p.push({f:"F1",s:8,x:40,y:580,t:`${L("Seite","Page")} ${i+1} / ${pages.length} · Rosetta ${COCKPIT_VERSION}${seal?` · ${L("Stand","State")}: ${L("Nr.","no.")} ${seal.nr}, ${L("Prüfsumme","checksum")} ${seal.hash}`:""}`}));
  return makePdf(pages,true);
}
/* description for the data protection officer (Art. 30 GDPR record and access concept) */
function auditDpoText(){
  const years=state.prefs.auditYears||6,t=typeof team==="function"?team():{},coll=auditTeamCollect();
  const de=[
    ["Beschreibung des Freigabe-Protokolls in Rosetta",""],
    ["Zweck","Nachweis, wer wann welchen Ablauf freigegeben, geändert oder durchgeführt hat und wann Daten an einen Cloud-Dienst (Anthropic) gingen. Grundlage für Revision, Datenschutz-Kontrolle und Leitung."],
    ["Was notiert wird","Laufende Nummer, Zeitpunkt, Name aus „Meine Angaben“, Benutzerkonto des Rechners, Art der Freigabe, betroffener Ablauf oder Bereich, eine kurze Beschreibung (z. B. „3 von 4 Schritten, 2 Pflicht-Regeln bestätigt“) und die Signatur mit dem persönlichen Schlüssel der Person (Code aus acht Zeichen)."],
    ["Wer ist die Person","Der Name stammt aus „Meine Angaben“ und ist für sich allein nicht geprüft. Geprüft wird er im Team: Die gestaltende Person vergleicht einmal den Schlüssel-Code mit der Person und bestätigt ihn. Ab dann gehören alle Einträge mit dieser Signatur nachweisbar zu dieser Person. Einträge von Personen ohne Bestätigung zeigt Rosetta als „Identität nicht bestätigt“. Zusätzlich kann jede Person ihren Schlüssel einmal über das Firmenkonto bestätigen lassen (SSO, nur wenn die Firma es eingerichtet hat, abschaltbar): Der Anmeldedienst der Firma signiert dann, welches Konto zu diesem Schlüssel gehört. Dieser Eintrag enthält Name, Adresse des Kontos und die signierte Bestätigung. Rosetta verlangt keine Anmeldung, um zu arbeiten."],
    ["Was nie notiert wird","Inhalte: keine Texte, Feldwerte, Kundendaten, Dateien, Prompts oder KI-Antworten. Bei Cloud-Anfragen nur Modell, Ablauf, Zeichenzahl und ob pseudonymisiert wurde."],
    ["Laufspur der KI",`Daneben notiert Rosetta jeden Schritt jeder KI-Aufgabe im Ordner „laufspur“: Zeitpunkt, Art des Schritts, Werkzeug, Tool, Name der Website, Modell, Gerät oder Cloud, Zeichenzahl, Dauer, Ergebnis der Eingangsprüfung, Freigabe und Ergebnis, ohne Inhalte. Die Zeilen sind verkettet; den letzten Wert jeder Aufgabe signiert Rosetta in diesem Protokoll. Aufbewahrung: ${state.prefs.spurMonate||12} Monate. ${spurTeamAn()?"Das Team sammelt die Laufspuren im Team-Ordner, ohne Inhalte.":"Die Laufspur bleibt auf dem Rechner der Person."} Den Wortlaut speichert Rosetta nur, wenn die Person das selbst einschaltet (ab Werk aus): verschlüsselt, nur auf ihrem Gerät, 30 Tage. Bei Betriebsrat Mitbestimmung beachten.`],
    ["Wo es liegt",`Im Datenordner der Person auf ihrem Rechner, Ordner „freigaben“, eine Datei je Jahr.${coll?` Zusätzlich im geteilten Team-Ordner „${t.name||"Team"}“, Ordner „freigaben“, eine Datei je Person und Jahr (Vorgabe des Teams).`:" Es verlässt den Rechner nicht (keine Sammlung im Team eingestellt)."}`],
    ["Schutz vor Veränderung","Vier Sicherungen. 1. Kette: Jede Zeile enthält die SHA-256-Prüfsumme der vorigen; Rosetta hängt nur an. 2. Signatur: Jede Zeile ist mit dem persönlichen Schlüssel der Person signiert (ECDSA P-256). Wer den Schlüssel nicht hat, kann keine Zeile dieser Person nachbauen, auch nicht mit Schreibzugriff auf den Team-Ordner. 3. Wasserstand: Rosetta merkt sich außerhalb des Protokolls die letzte Zeile. Fehlt das Ende oder wurde das Protokoll ersetzt, steht das beim nächsten Start als eigener Eintrag in der Kette. 4. Gegenzeichnung im Team: Rosetta notiert höchstens einmal täglich im Protokoll der gestaltenden Person, bis zu welcher Nummer es die Protokolle der anderen gesehen hat, und umgekehrt. Ein später umgeschriebenes oder gekürztes Protokoll passt nicht mehr dazu. Grenzen: Der Schlüssel liegt als Datei im Datenordner der Person (einstellungen/protokoll-schluessel.json), nicht im Schlüsselbund des Systems. Wer diesen Ordner lesen kann, kann im Namen der Person signieren. Ohne Team-Sammlung gibt es keine Gegenzeichnung; dann schützt gegen ein Umschreiben durch die Person selbst nur ein regelmäßiger Export (PDF mit Stand und Prüfsumme in der Fußzeile). Dateien löschen kann jeder mit Schreibzugriff; das ist erkennbar, aber nicht verhinderbar."],
    ["Aufbewahrung",`${years} Jahre, gezählt ab Ende des Kalenderjahres. Danach löscht Rosetta das ganze Jahr und notiert die Löschung mit der letzten Prüfsumme in der Kette. Einstellbar: 1, 3, 6 oder 10 Jahre.`],
    ["Zugriff","Die Person selbst. Im Team-Ordner alle, die den Ordner lesen dürfen; das legt die IT über die Ordnerrechte fest. Empfehlung: Lesen nur für Teamleitung, Datenschutz und Revision."],
    ["Rechtsgrundlage (Vorschlag, bitte prüfen)","Art. 6 Abs. 1 lit. c und f DSGVO (Nachweispflichten, berechtigtes Interesse an nachvollziehbaren Freigaben). Keine Leistungs- oder Verhaltenskontrolle; bei Betriebsrat Mitbestimmung nach § 87 Abs. 1 Nr. 6 BetrVG beachten."],
    ["Export","Als Tabelle (CSV) und als PDF, gefiltert nach Zeitraum, jeweils mit Prüfsummen und Prüfergebnis."]
  ];
  const en=[
    ["Description of the approval log in Rosetta",""],
    ["Purpose","Proof of who approved, changed or ran which workflow and when data went to a cloud service (Anthropic). Basis for audit, data protection control and management."],
    ["What is recorded","Running number, time, name from “My details”, the computer's user account, type of approval, the workflow or area concerned, a short description (e.g. “3 of 4 steps, 2 mandatory rules confirmed”) and the signature made with the person's personal key (code of eight characters)."],
    ["Who the person is","The name comes from “My details” and is not verified on its own. It is verified in the team: the designing person compares the key code with the person once and confirms it. From then on all entries with this signature provably belong to this person. Entries of people without confirmation are shown as “identity not confirmed”. In addition every person can have their key confirmed once through the company account (SSO, only if the company has set it up, can be switched off): the company's sign-in service then signs which account belongs to this key. That entry contains name, address of the account and the signed confirmation. Rosetta requires no sign-in to work."],
    ["What is never recorded","Content: no texts, field values, customer data, files, prompts or AI answers. For cloud requests only model, workflow, number of characters and whether it was pseudonymized."],
    ["Run trace of the AI",`In addition Rosetta notes every step of every AI task in the folder “laufspur”: time, kind of step, tool call, tool, name of the website, model, computer or cloud, number of characters, duration, result of the input check, approval and outcome, without contents. The lines are chained; Rosetta signs the last value of each task in this log. Retention: ${state.prefs.spurMonate||12} months. ${spurTeamAn()?"The team collects the run traces in the team folder, without contents.":"The run trace stays on the person's computer."} Rosetta stores the wording only if the person switches this on (off by default): encrypted, on their computer only, for 30 days. Where a works council exists, observe co-determination rights.`],
    ["Where it is stored",`In the person's data folder on their computer, folder “freigaben”, one file per year.${coll?` Also in the shared team folder “${t.name||"Team"}”, folder “freigaben”, one file per person and year (set by the team).`:" It does not leave the computer (no team collection set)."}`],
    ["Protection against changes","Four safeguards. 1. Chain: every line contains the SHA-256 checksum of the previous one; Rosetta only appends. 2. Signature: every line is signed with the person's personal key (ECDSA P-256). Without the key nobody can rebuild a line of this person, not even with write access to the team folder. 3. High-water mark: Rosetta remembers the last line outside the log. If the end is missing or the log was replaced, the next start records this as its own entry in the chain. 4. Countersigning in the team: at most once a day Rosetta notes in the designing person's log up to which number it has seen the logs of the others, and the other way round. A log rewritten or shortened later no longer matches. Limits: the key is a file in the person's data folder (einstellungen/protokoll-schluessel.json), not in the system keychain. Whoever can read that folder can sign in the person's name. Without team collection there is no countersigning; then only a regular export (PDF with state and checksum in the footer) protects against the person rewriting their own log. Anyone with write access can delete files; this is detectable but cannot be prevented."],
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
/* c: result of auditVerify, optionally with the deep fields (sig, sigWhy, tailWhy, witness, id) once signatures are checked */
function auditProblem(c){return !c.ok?c.broken.why+" "+L(`Datei ${c.broken.datei}.`,`File ${c.broken.datei}.`):c.sigWhy||c.tailWhy||c.witness||"";}
function auditSigText(c){
  if(!c.sig)return "";const g=c.sig;
  if(!g.can)return L(" Signaturen lassen sich in dieser Umgebung nicht prüfen."," Signatures cannot be checked in this environment.");
  if(!g.signed)return L(" Noch ohne Signatur (ältere Version)."," Not signed yet (older version).");
  return L(` ${g.signed} signiert mit Code ${g.code}${g.unsigned?`, ${g.unsigned} ältere ohne Signatur`:""}.`,` ${g.signed} signed with code ${g.code}${g.unsigned?`, ${g.unsigned} older ones unsigned`:""}.`);
}
function auditIdHtml(c){
  if(!c.id||c.id.state==="ich")return "";const i=c.id,p=esc(c.person);
  const btn=(l,code)=>` <button class="link-btn" type="button" data-audit-confirm="${p}" data-code="${esc(code)}">${esc(l)}</button>`;
  const sso=typeof ssoIdHtml==="function"?ssoIdHtml(c):"";
  if(i.state==="bestaetigt")return `<span class="audit-id ok">${esc(i.ueber==="firmenkonto"?L(`Identität über das Firmenkonto bestätigt: ${i.name||c.person}${i.adresse&&i.adresse!==i.name?` (${i.adresse})`:""}, Code ${i.code}.`,`Identity confirmed through the company account: ${i.name||c.person}${i.adresse&&i.adresse!==i.name?` (${i.adresse})`:""}, code ${i.code}.`):L(`Identität bestätigt: ${i.name||c.person}, Code ${i.code}.`,`Identity confirmed: ${i.name||c.person}, code ${i.code}.`))} <button class="link-btn" type="button" data-audit-unconfirm="${p}">${esc(L("Zurücknehmen","Withdraw"))}</button></span>`;
  if(i.state==="offen")return `<span class="audit-id open">${esc(L(`Identität nicht bestätigt. Code ${i.code}.`,`Identity not confirmed. Code ${i.code}.`))}${btn(L("Code verglichen, bestätigen","Code compared, confirm"),i.code)}</span>${sso}`;
  if(i.state==="gewechselt")return `<span class="audit-id bad">${esc(i.code?L(`Neuer Schlüssel: Code ${i.code}, bestätigt war ${i.known}. Bitte bei der Person nachfragen.`,`New key: code ${i.code}, confirmed was ${i.known}. Please ask the person.`):L(`Einträge ohne Signatur, obwohl Code ${i.known} bestätigt ist.`,`Unsigned entries although code ${i.known} is confirmed.`))}${i.code?btn(L("Neuen Code bestätigen","Confirm new code"),i.code):""}</span>${sso}`;
  return `<span class="audit-id open">${esc(L("Identität nicht prüfbar: Diese Person nutzt noch eine Version ohne Signatur.","Identity cannot be checked: this person still uses a version without signatures."))}</span>`;
}
function auditStatusHtml(c,label){
  if(!c.count&&c.ok&&!c.tailWhy)return `<div class="audit-state">${esc(L("Noch keine Einträge.","No entries yet."))}</div>`;
  const why=auditProblem(c),gap=(c.gaps||[]).length?c.gaps[c.gaps.length-1]:null;
  const note=gap?`<span class="audit-id open">${esc(L(`Hinweis: Am ${auditWhen(gap)} wurde eine Lücke festgestellt und als Eintrag Nr. ${gap.nr} notiert.`,`Note: on ${auditWhen(gap)} a gap was detected and recorded as entry no. ${gap.nr}.`))}</span>`:"";
  return !why?`<div class="audit-state ${gap?"note":"ok"}"><b>${esc(L("Unverändert","Unchanged"))}</b> ${esc(label?label+": ":"")}${esc(L(`${c.count} Einträge, lückenlos verkettet${c.first?` seit ${auditWhen(c.first)}`:""}.`,`${c.count} entries, chained without gaps${c.first?` since ${auditWhen(c.first)}`:""}.`))}${esc(auditSigText(c))}${note}${auditIdHtml(c)}</div>`
    :`<div class="audit-state bad"><b>${esc(L("Achtung","Warning"))}</b> ${esc(label?label+": ":"")}${esc(why)}${note}${auditIdHtml(c)}</div>`;
}
let auditDeep={own:null,team:null};   // last deep results, shown as soon as the signatures are checked
let auditDeepRun=0;
function auditHeadHtml(){
  if(auditView.src==="team"){const cs=auditDeep.team||auditTeamChains();
    return cs.map(c=>auditStatusHtml(c,c.person)).join("")||`<div class="audit-state">${esc(L("Im Team-Ordner liegen noch keine Protokolle.","There are no logs in the team folder yet."))}</div>`;}
  const own=auditDeep.own||Object.assign({},auditCheck,{tailWhy:""});
  return auditStatusHtml(own,"")+(auditKey?`<p class="hint audit-code">${esc(L("Dein Schlüssel-Code:","Your key code:"))} <span class="team-code">${esc(auditKey.code)}</span> ${esc(L("Damit sind deine Einträge signiert. Im Team nennst du ihn einmal der Person, die den Team-Standard gestaltet.","Your entries are signed with it. In a team you tell it once to the person who designs the team standard."))}</p>`:"")+(typeof ssoOwnHtml==="function"?ssoOwnHtml():"");
}
/* signatures take a moment: the view appears at once and the status lines are refreshed when the check is done */
async function auditDeepRefresh(){
  const run=++auditDeepRun;
  try{await auditFlush();const own=await auditOwnDeep(),t=typeof team==="function"?team():{};
    const tm=t.role==="gestalten"&&teamLive&&(teamLive.protokolle||[]).length?await auditTeamDeep():null;
    if(run!==auditDeepRun)return;auditDeep={own,team:tm};
    const el=$("#auditHead");if(el&&$("#auditDlg").open)el.innerHTML=auditHeadHtml();
  }catch(e){}
  return auditDeep;
}
function renderAudit(){
  auditCheck=auditVerify(auditFiles,false);
  const t=typeof team==="function"?team():{},teamOk=t.role==="gestalten"&&(teamLive&&(teamLive.protokolle||[]).length);
  if(!teamOk)auditView.src="ich";
  const list=auditFilter(auditRows(auditView.src),auditView.range,auditView.q);
  const shown=list.slice(0,300);
  $("#auditBody").innerHTML=`<div id="auditHead">${auditHeadHtml()}</div>`+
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
function openAudit(){auditView.q="";renderAudit();if(!$("#auditDlg").open)$("#auditDlg").showModal();auditDeepRefresh();}
function auditExportName(ext){return `${L("Freigabe-Protokoll","Approval-log")}_${auditView.src==="team"?auditSafe((typeof team==="function"?team().name:"")||"Team")+"_":""}${iso(new Date())}.${ext}`;}
async function auditCheckLine(){
  const d=await auditDeepRefresh();
  if(auditView.src==="team"){const cs=d.team||[],bad=cs.filter(c=>!c.clean),open=cs.filter(c=>c.id&&c.id.state!=="ich"&&c.id.state!=="bestaetigt").length;
    return (bad.length?L(`Prüfung: ${bad.length} von ${cs.length} Protokollen auffällig`,`Check: ${bad.length} of ${cs.length} logs show problems`):L(`Prüfung: ${cs.length} Protokolle unverändert`,`Check: ${cs.length} logs unchanged`))+(open?L(`, ${open} ohne bestätigte Identität`,`, ${open} without confirmed identity`):"");}
  const c=d.own;return c.clean?L(`Prüfung: unverändert, ${c.count} Einträge lückenlos, ${c.sig.signed} signiert${c.sig.code?` (Code ${c.sig.code})`:""}`,`Check: unchanged, ${c.count} entries without gaps, ${c.sig.signed} signed${c.sig.code?` (code ${c.sig.code})`:""}`):L("Prüfung: AUFFÄLLIG – ","Check: PROBLEM – ")+auditProblem(c);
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
  if(b.dataset.auditSrc){auditView.src=b.dataset.auditSrc;renderAudit();auditDeepRefresh();return;}
  if(b.dataset.auditConfirm){
    const person=b.dataset.auditConfirm,code=b.dataset.code,c=(auditDeep.team||[]).find(x=>x.person===person);if(!c||!code||team().role!=="gestalten")return;
    const name=str((c.entries[c.entries.length-1]||{}).wer)||person;
    if(!(await askConfirm(L(`Gehört der Code ${code} zu „${name}“?`,`Does the code ${code} belong to “${name}”?`),L("Vergleiche den Code mit der Person, am Telefon oder am Platz. Sie findet ihn in ihrem Freigabe-Protokoll unter „Dein Schlüssel-Code“. Erst bestätigen, wenn er genau übereinstimmt.","Compare the code with the person, by phone or in person. They find it in their approval log under “Your key code”. Confirm only if it matches exactly."),L("Stimmt überein, bestätigen","Matches, confirm"))))return;
    state.prefs.teamMembers=(state.prefs.teamMembers||[]).filter(x=>x.person!==person).concat([{person,name:name.slice(0,120),code,am:iso(new Date())}]);
    audit("mitglied-bestaetigt",name,L(`Code ${code} mit der Person verglichen und bestätigt (Protokoll ${person}).`,`Code ${code} compared with the person and confirmed (log ${person}).`),{person,code});
    commit();toast(L("Bestätigt. Gilt für alle, sobald du den Team-Standard das nächste Mal veröffentlichst.","Confirmed. Applies to everyone once you publish the team standard next time."));renderAudit();auditDeepRefresh();return;}
  if(b.dataset.auditUnconfirm){
    const person=b.dataset.auditUnconfirm,m=(state.prefs.teamMembers||[]).find(x=>x.person===person);if(!m||team().role!=="gestalten")return;
    if(!(await askConfirm(L(`Bestätigung für „${m.name}“ zurücknehmen?`,`Withdraw the confirmation for “${m.name}”?`),"",L("Zurücknehmen","Withdraw"))))return;
    state.prefs.teamMembers=state.prefs.teamMembers.filter(x=>x.person!==person);
    audit("mitglied-entfernt",m.name,L(`Bestätigung für Code ${m.code} zurückgenommen (Protokoll ${person}).`,`Confirmation for code ${m.code} withdrawn (log ${person}).`),{person,code:m.code});
    commit();renderAudit();auditDeepRefresh();return;}
  const list=()=>auditFilter(auditRows(auditView.src),auditView.range,auditView.q);
  const what=L({"30":"letzte 30 Tage",jahr:"dieses Jahr",alle:"alles"}[auditView.range],{"30":"last 30 days",jahr:"this year",alle:"everything"}[auditView.range]);
  if(b.id==="auditCsv"){const l=list();if(await downloadFile(auditExportName("csv"),auditCsv(l),"text/csv"))audit("protokoll-export",auditView.src==="team"?L("ganzes Team","whole team"):L("eigenes Protokoll","own log"),L(`Als Tabelle (CSV), ${what}, ${l.length} Einträge.`,`As table (CSV), ${what}, ${l.length} entries.`));return;}
  if(b.id==="auditPdfBtn"){const l=list();const title=L("Freigabe-Protokoll","Approval log")+(auditView.src==="team"?` · ${team().name||"Team"}`:"")+` · ${what}`;
    const check=await auditCheckLine(),seal=auditView.src==="team"?null:auditHead;
    if(await downloadFile(auditExportName("pdf"),auditPdf(l,title,check,seal),"application/pdf"))audit("protokoll-export",auditView.src==="team"?L("ganzes Team","whole team"):L("eigenes Protokoll","own log"),L(`Als PDF, ${what}, ${l.length} Einträge.`,`As PDF, ${what}, ${l.length} entries.`));return;}
  if(b.id==="auditDpo"){await downloadFile(`${L("Freigabe-Protokoll_Beschreibung-Datenschutz","Approval-log_data-protection-description")}.pdf`,auditDpoPdf(),"application/pdf");return;}
});

/* ---------- start ---------- */
auditLoad();
setTimeout(()=>{auditKeyReady.then(()=>{auditTailCheck();auditRetention();auditTeamFill();auditWitness();});},1500);

/* ===== Übersicht für die Leitung: Einhaltung auf einen Blick =====
   Quelle ist das Freigabe-Protokoll: im Team die gesammelten Protokolle aller (wenn die gestaltende Person das
   eingeschaltet hat), sonst das eigene. Bewusst keine Zahlen je Person (keine Leistungskontrolle): je Person nur,
   ob ihr Protokoll unverändert ist und welche Version des Team-Standards sie nutzt. */
let mgmtDays=30,mgmtDeep=null;
const ID_TEXT={ich:["du","you"],bestaetigt:["bestätigt","confirmed"],offen:["nicht bestätigt","not confirmed"],gewechselt:["Schlüssel gewechselt","key changed"],unsigniert:["ohne Signatur","unsigned"]};
function mgmtData(days){
  const t=typeof team==="function"?team():{},teamSrc=t.role==="gestalten"&&!!(teamLive&&(teamLive.protokolle||[]).length);
  /* with signatures checked where that is done already (mgmtDeep), otherwise the chain check alone */
  const chains=(teamSrc?(mgmtDeep&&mgmtDeep.team)||auditTeamChains():[(mgmtDeep&&mgmtDeep.own)||Object.assign({person:auditWer()},auditVerify(auditFiles,false))]).map(c=>Object.assign({},c,{ok:c.clean!==undefined?c.clean:c.ok,broken:c.broken||{why:auditProblem(c)},why:auditProblem(c)}));
  const from=Date.now()-days*864e5,inP=e=>new Date(e.zeit).getTime()>=from;
  const ev=chains.flatMap(c=>c.entries.map(e=>Object.assign({},e,{_p:c.person}))).filter(inP);
  const D=e=>e.daten||{};
  const runs=ev.filter(e=>e.art==="lauf"||e.art==="lauf-ohne-klick");
  const complete=runs.filter(e=>D(e).schritte!=null&&D(e).erledigt>=D(e).schritte).length;
  const rules=runs.reduce((a,e)=>a+(Number(D(e).regeln)||0),0),rulesAuto=runs.reduce((a,e)=>a+(Number(D(e).geprueft)||0),0);
  const cloud=ev.filter(e=>e.art==="ki-cloud"||e.art==="ki-cloud-datei"||e.art==="chat-cloud"),pseudo=cloud.filter(e=>D(e).pseudonym===true).length;
  const chatOk=ev.filter(e=>e.art==="chat-erlaubt").length,chatNo=ev.filter(e=>e.art==="chat-abgelehnt").length;
  const okChains=chains.filter(c=>c.ok).length;
  const current=teamSrc&&teamCheck&&teamCheck.ok?teamCheck.m.version:0;
  const people=teamSrc?chains.map(c=>{const vs=c.entries.filter(e=>(e.art==="team-beigetreten"||e.art==="team-aktualisiert"||e.art==="team-veroeffentlicht")&&D(e).version).map(e=>Number(D(e).version));
    const last=c.entries.length?c.entries[c.entries.length-1]:null;
    return {person:c.person,ok:c.ok,why:c.ok?"":c.why,version:vs.length?Math.max(...vs):0,last:last?last.zeit:"",id:c.id?c.id.state:""};}):[];
  // flows: runs per flow in the period, plus active flows nobody used
  const byFlow=new Map();
  runs.forEach(e=>{const k=D(e).ablauf||e.objekt;const x=byFlow.get(k)||{title:e.objekt,runs:0,complete:0,last:""};x.runs++;if(D(e).schritte!=null&&D(e).erledigt>=D(e).schritte)x.complete++;if(e.zeit>x.last)x.last=e.zeit;x.title=e.objekt;byFlow.set(k,x);});
  (state.flows||[]).filter(f=>f.status!=="entwurf").forEach(f=>{const x=byFlow.get(f.id)||{title:f.title,runs:0,complete:0,last:""};x.cloud=!!f.cloudOk;x.pseudoOff=!!f.cloudOk&&f.pseudo===false;x.known=true;byFlow.set(f.id,x);});
  const flows=[...byFlow.values()].sort((a,b)=>b.runs-a.runs||a.title.localeCompare(b.title));
  /* Kenntnisnahme: share of people who confirmed the last essential change (all time, not only the period).
     The designing person wrote the change and counts as informed. */
  const ess=t.role==="gestalten"&&typeof normEssential==="function"?normEssential(t.essential):null,me=auditMe();
  const ack=ess&&teamSrc?(()=>{const open=chains.filter(c=>c.person!==me&&!c.entries.some(e=>e.art==="kenntnisnahme"&&Number(D(e).version)>=ess.version)).map(c=>c.person);
    return {version:ess.version,text:ess.text,total:chains.length,done:chains.length-open.length,open};})():null;
  const cloudGrants=ev.filter(e=>e.art==="cloud-erlaubt"||e.art==="cloud-entzogen"||e.art==="pseudonym-aus");
  const hints=[];
  chains.filter(c=>!c.ok).forEach(c=>hints.push(L(`Protokoll ${teamSrc?"von "+c.person+" ":""}auffällig: ${c.why}`,`Log ${teamSrc?"of "+c.person+" ":""}shows a problem: ${c.why}`)));
  {const open=people.filter(p=>p.id&&p.id!=="ich"&&p.id!=="bestaetigt").length;if(open)hints.push(L(`Bei ${open} ${open===1?"Person ist":"Personen ist"} die Identität nicht bestätigt. Bestätigen im Freigabe-Protokoll unter „Ganzes Team“.`,`The identity of ${open} ${open===1?"person is":"people is"} not confirmed. Confirm it in the approval log under “Whole team”.`));}
  chains.forEach(c=>(c.gaps||[]).filter(inP).forEach(g=>hints.push(L(`Lücke im Protokoll ${teamSrc?"von "+c.person+" ":""}am ${auditWhen(g)} festgestellt (Eintrag Nr. ${g.nr}).`,`Gap in the log ${teamSrc?"of "+c.person+" ":""}detected on ${auditWhen(g)} (entry no. ${g.nr}).`))));
  if(cloud.length>pseudo)hints.push(L(`${cloud.length-pseudo} von ${cloud.length} Sendungen an Anthropic waren nicht pseudonymisiert.`,`${cloud.length-pseudo} of ${cloud.length} transfers to Anthropic were not pseudonymized.`));
  flows.filter(f=>f.pseudoOff).forEach(f=>hints.push(L(`„${f.title}“ darf an Anthropic senden, ohne zu pseudonymisieren.`,`“${f.title}” may send to Anthropic without pseudonymizing.`)));
  const old=people.filter(p=>current&&p.version&&p.version<current);if(old.length)hints.push(L(`${old.length} ${old.length===1?"Person nutzt":"Personen nutzen"} eine ältere Version des Team-Standards.`,`${old.length} ${old.length===1?"person uses":"people use"} an older version of the team standard.`));
  const unused=flows.filter(f=>f.known&&!f.runs);if(unused.length&&flows.length)hints.push(L(`${unused.length} freigegebene ${unused.length===1?"Ablauf wurde":"Abläufe wurden"} im Zeitraum nicht genutzt.`,`${unused.length} approved ${unused.length===1?"workflow was":"workflows were"} not used in the period.`));
  if(ack&&ack.open.length)hints.push(L(`Wesentliche Änderung (Version ${ack.version}): ${ack.done} von ${ack.total} haben „gelesen und verstanden“ bestätigt.`,`Essential change (version ${ack.version}): ${ack.done} of ${ack.total} have confirmed “read and understood”.`));
  if(ess&&!teamSrc)hints.push(L("Wer die wesentliche Änderung bestätigt hat, zeigt die Übersicht erst, wenn die Protokolle des Teams gesammelt werden.","Who confirmed the essential change is only shown once the team logs are collected."));
  if(t.role==="gestalten"&&!state.prefs.teamCollect)hints.push(L("Die Protokolle des Teams werden nicht gesammelt. Diese Übersicht zeigt nur dein eigenes Protokoll. Einschalten im Freigabe-Protokoll.","Team logs are not collected. This overview shows only your own log. Switch it on in the approval log."));
  return {ack,teamSrc,chains,okChains,runs:runs.length,complete,rules,rulesAuto,cloud:cloud.length,pseudo,chatOk,chatNo,current,people,flows,cloudGrants,hints,changes:ev.filter(e=>/^ablauf-(freigegeben|geaendert|geloescht)$/.test(e.art)).length};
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
      ${tile(d.rules,L("Pflicht-Regeln bestätigt","Mandatory rules confirmed"),d.rulesAuto?L(`dazu ${d.rulesAuto} von Rosetta geprüft`,`plus ${d.rulesAuto} checked by Rosetta`):"")}
      ${tile(d.cloud,L("Sendungen an Anthropic","Transfers to Anthropic"),d.cloud?L(`${pct(d.pseudo,d.cloud)} pseudonymisiert`,`${pct(d.pseudo,d.cloud)} pseudonymized`):"",d.cloud>d.pseudo)}
      ${tile(`${d.chatOk} / ${d.chatNo}`,L("Chat-Aktionen erlaubt / abgelehnt","Chat actions allowed / declined"),"")}
      ${tile(d.changes,L("Abläufe freigegeben oder geändert","Workflows approved or changed"),"")}
      ${tile(`${d.okChains} / ${d.chains.length}`,L("Protokolle unverändert","Logs unchanged"),"",d.okChains<d.chains.length)}
      ${d.ack?tile(L(`${d.ack.done} von ${d.ack.total}`,`${d.ack.done} of ${d.ack.total}`),L("Kenntnisnahme bestätigt","Acknowledgement confirmed"),L(`wesentliche Änderung, Version ${d.ack.version}`,`essential change, version ${d.ack.version}`),d.ack.done<d.ack.total):""}
    </div>
    ${d.ack&&d.ack.open.length?`<details class="ack-open"><summary>${esc(L("Wer ist noch offen? Nur zum Nachfassen.","Who is still open? For follow-up only."))}</summary><p class="hint" style="margin:6px 0">${esc(L("Diese Liste sieht nur, wer den Team-Standard gestaltet. Sie steht nicht im PDF für die Leitung. Gibt es einen Betriebsrat, stimmt die Nutzung vorher mit ihm ab.","Only the person who designs the team standard sees this list. It is not part of the PDF for management. If there is a works council, agree on its use beforehand."))}</p><ul class="mgmt-hints" data-no-i18n>${d.ack.open.map(p=>`<li>${esc(p)}</li>`).join("")}</ul></details>`:""}
    <h3 class="mgmt-h">${esc(L("Handlungsbedarf","Action needed"))}</h3>
    ${d.hints.length?`<ul class="mgmt-hints">${d.hints.map(h=>`<li>${esc(h)}</li>`).join("")}</ul>`:`<p class="audit-state ok" style="margin:0">${esc(L("Alles in Ordnung. Nichts zu tun.","All good. Nothing to do."))}</p>`}
    <h3 class="mgmt-h">${esc(L("Abläufe","Workflows"))}</h3>
    ${d.flows.length?`<div class="audit-table"><div class="audit-row mgmt-row audit-th"><span>${esc(L("Ablauf","Workflow"))}</span><span>${esc(L("Läufe","Runs"))}</span><span>${esc(L("Vollständig","Complete"))}</span><span>${esc(L("Zuletzt","Last"))}</span><span>Anthropic</span></div>`+
      d.flows.map(f=>`<div class="audit-row mgmt-row"><span>${esc(f.title)}</span><span>${f.runs}</span><span>${pct(f.complete,f.runs)}</span><span>${f.last?esc(auditWhen({zeit:f.last})):"–"}</span><span>${f.cloud?(f.pseudoOff?esc(L("erlaubt, ohne Pseudonymisierung","allowed, without pseudonymization")):esc(L("erlaubt","allowed"))):"–"}</span></div>`).join("")+`</div>`:`<p class="hint">${esc(L("Noch keine Abläufe.","No workflows yet."))}</p>`}
    ${d.teamSrc?`<h3 class="mgmt-h">${esc(L("Team-Stand","Team status"))}</h3><p class="hint" style="margin:0 0 6px">${esc(L(`Aktuelle Version: ${d.current||"?"}. Je Person nur Version und Prüfung, keine Leistungszahlen.`,`Current version: ${d.current||"?"}. Per person only version and check, no performance figures.`))}</p>
      <div class="audit-table"><div class="audit-row mgmt-row2 audit-th"><span>${esc(L("Person","Person"))}</span><span>${esc(L("Version","Version"))}</span><span>${esc(L("Protokoll","Log"))}</span></div>`+
      d.people.map(p=>`<div class="audit-row mgmt-row2"><span>${esc(p.person)}</span><span>${p.version||"?"}${d.current&&p.version&&p.version<d.current?" ⚠":""}</span><span>${p.ok?esc(L("unverändert","unchanged")):`<b>${esc(L("auffällig","problem"))}</b> ${esc(p.why)}`}${p.id&&ID_TEXT[p.id]?esc(L(`, Identität ${ID_TEXT[p.id][0]}`,`, identity ${ID_TEXT[p.id][1]}`)):""}</span></div>`).join("")+`</div>`:""}`;
  $("#mgmtRange").value=String(mgmtDays);
}
function openMgmt(){renderMgmt();if(!$("#mgmtDlg").open)$("#mgmtDlg").showModal();
  auditDeepRefresh().then(d=>{mgmtDeep=d;if($("#mgmtDlg").open)renderMgmt();});}
function mgmtPdf(){
  const d=mgmtData(mgmtDays),pages=[];let ops=[],y=60;
  const line=(t,f,s,gap)=>{pdfWrap(t,f==="F2"?70:95).forEach(l=>{if(y>790){pages.push(ops);ops=[];y=60;}ops.push({f,s,x:50,y,t:l});y+=s+3;});y+=gap||0;};
  line(L("Übersicht Einhaltung","Compliance overview")+(d.teamSrc?` · ${team().name||"Team"}`:""),"F2",15,4);
  line(`${L("Zeitraum","Period")}: ${L(`letzte ${mgmtDays} Tage`,`last ${mgmtDays} days`)} · ${L("Stand","As of")} ${fmtDate.format(new Date())} ${fmtTime.format(new Date())} · Rosetta ${COCKPIT_VERSION}`,"F1",9,12);
  line(L("Kennzahlen","Key figures"),"F2",11,2);
  [[L("Abläufe durchgeführt","Workflows run"),d.runs?`${d.runs} (${pct(d.complete,d.runs)} ${L("vollständig","complete")})`:"0"],[L("Pflicht-Regeln bestätigt","Mandatory rules confirmed"),d.rulesAuto?`${d.rules} (${L(`dazu ${d.rulesAuto} von Rosetta geprüft`,`plus ${d.rulesAuto} checked by Rosetta`)})`:d.rules],[L("Sendungen an Anthropic","Transfers to Anthropic"),d.cloud?`${d.cloud} (${pct(d.pseudo,d.cloud)} ${L("pseudonymisiert","pseudonymized")})`:"0"],[L("Chat-Aktionen erlaubt / abgelehnt","Chat actions allowed / declined"),`${d.chatOk} / ${d.chatNo}`],[L("Abläufe freigegeben oder geändert","Workflows approved or changed"),d.changes],[L("Protokolle unverändert","Logs unchanged"),`${d.okChains} / ${d.chains.length}`]]
    .concat(d.ack?[[L("Kenntnisnahme bestätigt","Acknowledgement confirmed"),L(`${d.ack.done} von ${d.ack.total} (wesentliche Änderung, Version ${d.ack.version})`,`${d.ack.done} of ${d.ack.total} (essential change, version ${d.ack.version})`)]]:[])
    .forEach(([k,v])=>line(`${k}: ${v}`,"F1",10));
  y+=8;line(L("Handlungsbedarf","Action needed"),"F2",11,2);
  (d.hints.length?d.hints:[L("Alles in Ordnung.","All good.")]).forEach(h=>line("• "+h,"F1",10));
  y+=8;line(L("Abläufe","Workflows"),"F2",11,2);
  d.flows.forEach(f=>line(`${f.title}: ${f.runs} ${f.runs===1?L("Lauf","run"):L("Läufe","runs")}${f.runs?`, ${pct(f.complete,f.runs)} ${L("vollständig","complete")}`:""}${f.cloud?`, Anthropic ${f.pseudoOff?L("ohne Pseudonymisierung","without pseudonymization"):L("erlaubt","allowed")}`:""}`,"F3",8.5));
  if(d.teamSrc){y+=8;line(L("Team-Stand","Team status"),"F2",11,2);d.people.forEach(p=>line(`${p.person}: ${L("Version","version")} ${p.version||"?"}, ${p.ok?L("Protokoll unverändert","log unchanged"):L("Protokoll auffällig: ","log problem: ")+p.why}${p.id&&ID_TEXT[p.id]?L(`, Identität ${ID_TEXT[p.id][0]}`,`, identity ${ID_TEXT[p.id][1]}`):""}`,"F3",8.5));}
  pages.push(ops);return makePdf(pages,false);
}
$("#mgmtDlg").addEventListener("change",e=>{if(e.target.id==="mgmtRange"){mgmtDays=Number(e.target.value)||30;renderMgmt();}});
$("#mgmtDlg").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
  if(b.id==="mgmtPdf"){if(await downloadFile(`${L("Uebersicht-Einhaltung","Compliance-overview")}_${iso(new Date())}.pdf`,mgmtPdf(),"application/pdf"))audit("protokoll-export",L("Übersicht für die Leitung","Management overview"),L(`Als PDF, letzte ${mgmtDays} Tage.`,`As PDF, last ${mgmtDays} days.`));}
  if(b.id==="mgmtAudit"){$("#mgmtDlg").close();openAudit();}});
document.addEventListener("click",e=>{if(e.target.closest("[data-mgmt-open]")){if($("#setDlg").open)$("#setDlg").close();openMgmt();}});
