/* ===== Team-Bereich: ein Team-Standard für alle, ohne eigenen Server =====
   Gestaltende legen Tools, Regeln, Abläufe und Vorlagen fest und veröffentlichen sie in einen Ordner, den die Firma
   schon teilt (OneDrive, SharePoint, Google Drive, Dropbox, Nextcloud, Netzlaufwerk). Nutzende lesen diesen Ordner nur.
   Aufbau des Team-Ordners:
     rosetta-team.json          Name, Version, Datum, öffentlicher Schlüssel, Prüfsummen aller Dateien, Signatur (ECDSA P-256)
     standard/<ordner>/<datei>  tools, schnellzugriffe, ablaeufe, vorlagen, prompts, einstellungen/standards.json, einstellungen/erste-woche.json
   Persönliches (Feldwerte, Aufgaben, Protokolle, Notizen, Chat, Meine Angaben) verlässt den Rechner nie.
   Team-Inhalte liegen nur als Überlagerung im Speicher: Rosetta schreibt sie nie in den eigenen Datenordner. */
const TEAM_FOLDERS=["tools","schnellzugriffe","ablaeufe","vorlagen","prompts"];
const TEAM_SETTINGS=["einstellungen/standards.json","einstellungen/erste-woche.json","einstellungen/team-vorgaben.json"];
const TEAM_FIRST_DAYS=14;
const APP_TEAM=APP&&APP_FEATURES.includes("team");
function normTeam(t){t=t&&typeof t==="object"?t:{};
  return {role:["gestalten","nutzen"].includes(t.role)?t.role:"",name:str(t.name).slice(0,80),fp:str(t.fp).slice(0,20),joined:str(t.joined).slice(0,10),
    seen:Number(t.seen)||0,seenFiles:t.seenFiles&&typeof t.seenFiles==="object"?t.seenFiles:{},simple:t.simple===true,news:t.news&&typeof t.news==="object"?t.news:null};}
/* people whose key code the designing person compared and confirmed: {person (name of their log file), name, code, am} */
function normMembers(a){const seen=new Set();return (Array.isArray(a)?a:[]).filter(m=>m&&/^[A-Za-z0-9._@-]{1,80}$/.test(str(m.person))&&/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(str(m.code))&&!seen.has(m.person)&&seen.add(m.person))
  .map(m=>Object.assign({person:str(m.person),name:str(m.name).slice(0,120),code:str(m.code),am:str(m.am).slice(0,10)},m.ueber==="firmenkonto"?{ueber:"firmenkonto",adresse:str(m.adresse).slice(0,200)}:{})).slice(0,500);}
function teamToJson(t,first,members){return JSON.stringify({rolle:t.role,name:t.name,code:t.fp,beigetreten:t.joined||undefined,gesehene_version:t.seen,gesehene_dateien:t.seenFiles,einfache_ansicht:t.simple||undefined,erste_woche_auswahl:first&&first.length?first:undefined,mitglieder:members&&members.length?members:undefined,
  hinweis:"Nur auf diesem Rechner. Der Ordner des Team-Standards steht in den Einstellungen der App, nicht hier."},null,2)+"\n";}
function teamFromJson(o){return o?normTeam({role:o.rolle,name:o.name,fp:o.code,joined:o.beigetreten,seen:o.gesehene_version,seenFiles:o.gesehene_dateien,simple:o.einfache_ansicht===true}):null;}
function team(){if(!state.prefs.team||typeof state.prefs.team!=="object")state.prefs.team=normTeam(null);return state.prefs.team;}

/* ---------- crypto (WebCrypto, nur lokal) ---------- */
const enc=new TextEncoder();
const hasCrypto=()=>!!(window.crypto&&crypto.subtle);
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function sha256(text){const h=await crypto.subtle.digest("SHA-256",enc.encode(text));return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function fingerprint(jwk){const h=await crypto.subtle.digest("SHA-256",enc.encode(jwk.x+"."+jwk.y));const A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const b=new Uint8Array(h);let s="";for(let i=0;i<8;i++)s+=A[b[i]%32];return s.slice(0,4)+"-"+s.slice(4);}
function signedText(m){return JSON.stringify([m.format,m.name,m.version,m.veroeffentlicht,m.von,m.schluessel.x,m.schluessel.y,Object.keys(m.dateien).sort().map(k=>[k,m.dateien[k]])]);}
async function teamKeys(){
  if(state.prefs.teamKey&&state.prefs.teamKey.d)return state.prefs.teamKey;
  const k=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  state.prefs.teamKey=await crypto.subtle.exportKey("jwk",k.privateKey);return state.prefs.teamKey;
}
async function verifyTeam(files){
  const mf=files.find(f=>f.path==="rosetta-team.json");if(!mf)return {ok:false,why:"Im gewählten Ordner liegt kein Team-Standard (rosetta-team.json fehlt)."};
  let m;try{m=JSON.parse(mf.content);}catch(e){return {ok:false,why:"Die Datei rosetta-team.json ist beschädigt oder noch nicht fertig synchronisiert."};}
  if(!m||m.format!==1||!m.schluessel||!m.dateien||!m.signatur)return {ok:false,why:"Die Datei rosetta-team.json ist unvollständig."};
  if(!hasCrypto())return {ok:false,why:"Diese Umgebung kann Signaturen nicht prüfen."};
  const fp=await fingerprint(m.schluessel);
  const body=files.filter(f=>f.path.startsWith("standard/"));
  for(const p of Object.keys(m.dateien)){const f=body.find(x=>x.path===p);if(!f)return {ok:false,why:`Datei fehlt noch: ${p}. Vermutlich synchronisiert der Ordner gerade.`,m,fp};
    if(await sha256(f.content)!==m.dateien[p])return {ok:false,why:`Datei wurde verändert: ${p}.`,m,fp};}
  try{const key=await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x:m.schluessel.x,y:m.schluessel.y,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const ok=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,unb64(m.signatur),enc.encode(signedText(m)));
    if(!ok)return {ok:false,why:"Die Signatur passt nicht zum Inhalt.",m,fp};}catch(e){return {ok:false,why:"Die Signatur ließ sich nicht prüfen.",m,fp};}
  return {ok:true,m,fp,files:body.filter(f=>m.dateien[f.path])};
}

/* ---------- overlay: team items join the local state, marked and read-only ---------- */
let teamLive=null;      // {dir, files} from the app
let teamCheck=null;     // last verification result
let teamPendingPublish=false;
let teamCache=null;     // last verified files (einstellungen/team-stand.json): survives partial syncs and offline use
function teamParse(files){
  const local=files.map(f=>({path:f.path.replace(/^standard\//,""),content:f.content}));
  local.push({path:"einstellungen/cockpit.json",content:JSON.stringify({eingespielt:[PROTOCOL_SEED,FLOW_SEED]})});
  const st=filesToState(local).state;
  const ew=local.find(f=>f.path==="einstellungen/erste-woche.json");let first=[];try{first=ew?(JSON.parse(ew.content).ablaeufe||[]).map(String):[];}catch(e){}
  return {tools:st.tools,quick:st.quick,flows:(st.flows||[]).filter(f=>f.status!=="entwurf"),templates:st.templates.filter(t=>local.some(f=>f.path.startsWith(t.kind==="prompt"?"prompts/":"vorlagen/"))),standards:st.standards||[],first};
}
function teamOverlay(st){
  st=st||state;const t=normTeam(st.prefs.team);
  if(t.role!=="nutzen"||!teamCache||!teamCache.files)return st;
  const x=teamParse(teamCache.files);
  const merge=(key,list)=>{const ids=new Set(list.map(i=>i.id));list.forEach(i=>i.team=true);st[key]=list.concat((st[key]||[]).filter(i=>!ids.has(i.id)&&!i.team));};
  merge("tools",x.tools);merge("quick",x.quick);merge("flows",x.flows);merge("templates",x.templates);merge("standards",x.standards);
  st.teamFirst=x.first;
  return st;
}
/* what is saved locally never contains team items */
function teamStrip(st){
  if(!["tools","quick","flows","templates","standards"].some(k=>(st[k]||[]).some(i=>i.team)))return st;
  const o=Object.assign({},st);["tools","quick","flows","templates","standards"].forEach(k=>{o[k]=(st[k]||[]).filter(i=>!i.team);});return o;
}
async function teamReceive(live){
  teamLive=live&&live.dir?live:null;
  if(!teamLive){teamCheck=null;render();return;}
  /* the team folder was read again: hand in own log lines it does not have yet, then countersign what was seen */
  setTimeout(()=>{try{auditKeyReady.then(()=>{auditTeamFill();auditWitness();});}catch(e){}},0);
  const r=await verifyTeam(teamLive.files||[]);teamCheck=r;const t=team();
  if(!t.role){render();return;}            // waiting for the person to confirm the code
  if(t.role==="gestalten"&&teamPendingPublish){teamPendingPublish=false;await teamPublish();return;}
  if(r.ok&&r.fp!==t.fp){teamCheck={ok:false,why:`Der Team-Standard ist jetzt mit einem anderen Code signiert (${r.fp} statt ${t.fp}). Bitte bei der Teamleitung nachfragen.`,m:r.m,fp:r.fp,changedKey:true};render();return;}
  if(r.ok&&t.role==="nutzen"&&(!teamCache||teamCache.version!==r.m.version||teamCache.hash!==r.m.signatur)){
    const prevV=teamCache?teamCache.version:0;
    teamCache={version:r.m.version,name:r.m.name,date:r.m.veroeffentlicht,hash:r.m.signatur,manifest:r.m.dateien,files:r.files};state.prefs.teamCache=teamCache;
    if(prevV&&prevV!==r.m.version)audit("team-aktualisiert",r.m.name,L(`Version ${r.m.version} übernommen (vorher ${prevV}), Signatur geprüft.`,`Version ${r.m.version} taken over (before ${prevV}), signature checked.`),{version:r.m.version});
    if(!t.name)t.name=r.m.name;
    teamOverlayFresh();persist();render();
    if(t.seen&&r.m.version>t.seen)toast(`Neu im Team-Standard: Version ${r.m.version}`);
    return;
  }
  render();
}
function teamOverlayFresh(){["tools","quick","flows","templates","standards"].forEach(k=>{state[k]=(state[k]||[]).filter(i=>!i.team);});teamOverlay(state);}
window.__appTeam=live=>{teamReceive(live);};

/* ---------- what changed since the person last pressed "Gelesen" ---------- */
const TEAM_WORDS_EN={tools:["tool","tools"],ablaeufe:["workflow","workflows"],vorlagen:["template","templates"],prompts:["prompt","prompts"],schnellzugriffe:["quick link","quick links"],einstellungen:["standard file","standard files"]};
const TEAM_WORDS={tools:["Tool","Tools"],ablaeufe:["Ablauf","Abläufe"],vorlagen:["Vorlage","Vorlagen"],prompts:["Prompt","Prompts"],schnellzugriffe:["Schnellzugriff","Schnellzugriffe"],einstellungen:["Standard-Datei","Standard-Dateien"]};
function teamNews(){
  const t=team();if(t.role!=="nutzen"||!teamCache||teamCache.version<=t.seen)return null;
  const now=teamCache.manifest||{},old=t.seenFiles||{},cnt={};
  const bump=(p,w)=>{const f=p.split("/")[1];if(f==="tools"&&p.endsWith(".md"))return;if(f==="schnellzugriffe"&&p.endsWith(".md"))return;cnt[f]=cnt[f]||{neu:0,geaendert:0,entfernt:0};cnt[f][w]++;};
  Object.keys(now).forEach(p=>{if(!(p in old))bump(p,"neu");else if(old[p]!==now[p])bump(p,"geaendert");});
  Object.keys(old).forEach(p=>{if(!(p in now))bump(p,"entfernt");});
  const parts=[];const en=!!(window.RosettaI18n&&RosettaI18n.lang==="en");if(cnt.einstellungen){parts.push(en?"standards adjusted":"Standards angepasst");delete cnt.einstellungen;}Object.keys(cnt).forEach(f=>{const w=TEAM_WORDS[f]||[f,f];["neu","geaendert","entfernt"].forEach(k=>{const n=cnt[f][k];if(n)parts.push(en?`${n} ${(n===1?TEAM_WORDS_EN[f]?.[0]:TEAM_WORDS_EN[f]?.[1])||f} ${{neu:"new",geaendert:"changed",entfernt:"removed"}[k]}`:`${n} ${n===1?w[0]:w[1]} ${k==="geaendert"?"geändert":k}`);});});
  return {version:teamCache.version,date:teamCache.date,text:t.seen?parts.join(", ")||"kleine Änderungen":"Erste Version übernommen"};
}
function teamSeen(){const t=team();if(!teamCache)return;t.seen=teamCache.version;t.seenFiles=Object.assign({},teamCache.manifest);commit();}

/* ---------- Start: team card ---------- */
function teamStartHtml(){
  if(!APP_TEAM)return "";
  const t=team();let h="";
  if(teamLive&&!t.role&&teamCheck){
    h+=teamCheck.ok?`<section class="team-card ask"><div><b>Team-Standard „${esc(teamCheck.m.name)}“ gefunden</b><p>Code <span class="team-code">${esc(teamCheck.fp)}</span>. Stimmt er mit dem Code überein, den dir deine Teamleitung genannt hat?</p></div>
      <div class="team-acts"><button class="btn primary" type="button" data-team="trust">Ja, beitreten</button><button class="btn" type="button" data-team="leave">Abbrechen</button></div></section>`
      :`<section class="team-card warn"><div><b>Kein gültiger Team-Standard</b><p>${esc(teamCheck.why)}</p></div><div class="team-acts"><button class="btn" type="button" data-team="pick">Anderen Ordner wählen</button><button class="btn" type="button" data-team="leave">Abbrechen</button></div></section>`;
    return h;
  }
  if(t.role==="nutzen"){
    const n=teamNews();
    if(teamCheck&&!teamCheck.ok&&teamLive)h+=`<section class="team-card warn"><div><b>Neuer Stand nicht übernommen</b><p>${esc(teamCheck.why)} Es gilt weiter Version ${teamCache?teamCache.version:"?"}.</p></div></section>`;
    if(n)h+=`<section class="team-card news"><div><b>Neu im Team-Standard</b><p>Version ${n.version}${n.date?` vom ${esc(fmtShort(n.date.slice(0,10)))}`:""}: ${esc(n.text)}.</p></div><div class="team-acts"><button class="btn small" type="button" data-area="std">Ansehen</button><button class="btn small primary" type="button" data-team="seen">Gelesen</button></div></section>`;
    if(auditTeamCollect())h+=`<section class="team-card"><div><b>Freigaben werden im Team gesammelt</b><p>Dein Team hat festgelegt, dass dein Freigabe-Protokoll auch im Team-Ordner liegt: wer wann was freigegeben hat, ohne Inhalte. <button class="link-btn" type="button" data-audit-open>Protokoll ansehen</button></p></div></section>`;
    const first=(state.teamFirst||[]).map(id=>flowById(id)).filter(Boolean);
    const fresh=t.joined&&(Date.now()-new Date(t.joined).getTime())/864e5<=TEAM_FIRST_DAYS;
    if(first.length&&fresh){const done=first.filter(f=>f.usedAt).length;
      h+=`<section class="team-card first"><div><b>Deine erste Woche</b><p>${done} von ${first.length} wichtigen Abläufen einmal gemacht. Einmal geführt durchspielen, dann sitzt der Standard.</p>
        <ol class="first-list">${first.map(f=>`<li class="${f.usedAt?"done":""}"><button class="link-btn" type="button" data-flow-run="${esc(f.id)}">${esc(f.title)}</button></li>`).join("")}</ol></div></section>`;}
  }
  if(t.role==="gestalten")h+=`<section class="team-card own"><div><b>Du gestaltest den Team-Standard „${esc(t.name)}“</b><p>Code für dein Team: <span class="team-code">${esc(t.fp)}</span>${teamCheck&&teamCheck.ok?` · Version ${teamCheck.m.version} vom ${esc(fmtShort(teamCheck.m.veroeffentlicht.slice(0,10)))}`:""}</p></div>
    <div class="team-acts"><button class="btn primary" type="button" data-team="publish">Änderungen veröffentlichen</button><button class="btn small" type="button" data-team="box">Team</button></div></section>`;
  return h;
}

/* ---------- team box (klappt im Start auf) ---------- */
function openTeamBox(){
  area="start";render();const body=$("#startBody");if(!body||!APP_TEAM){if(!APP_TEAM)toast("Den Team-Bereich gibt es in der Rosetta-App (Mac, Windows, Linux).");return;}
  const t=team(),old=$("#teamBox");if(old)old.remove();
  let inner="";
  if(!t.role)inner=`<p>Ein Team-Standard ist ein Ordner, den deine Firma schon teilt, zum Beispiel in OneDrive, SharePoint oder Google Drive. Rosetta legt dort nur den Standard ab: Tools, Regeln, Abläufe, Vorlagen. Persönliches bleibt auf jedem Rechner.</p>
    <div class="onb-grid"><button class="onb-choice" type="button" data-team="join"><b>Mein Team nutzt es schon</b><small>Den geteilten Ordner wählen und den Code bestätigen.</small></button>
    <button class="onb-choice" type="button" data-team="create"><b>Team-Standard einrichten</b><small>Du legst fest, was gilt. Ordner wählen, Namen geben, veröffentlichen.</small></button></div>
    <p class="hint">Ohne geteilten Ordner: Eine Team-Datei per Mail oder Chat weitergeben und hier einlesen. <button class="link-btn" type="button" data-team="import">Team-Datei einlesen</button></p>`;
  else if(t.role==="nutzen")inner=`<p>Du nutzt den Team-Standard <b>„${esc(t.name)}“</b> (Code ${esc(t.fp)}${teamCache?`, Version ${teamCache.version}`:""}). Team-Inhalte erkennst du am Zeichen <span class="badge-kind team">Team</span>. Eigene Abläufe und Vorlagen kannst du dazu anlegen.</p>
    <label class="check"><input type="checkbox" id="teamSimple" ${t.simple?"checked":""}> Einfache Ansicht: Baukasten-Knöpfe ausblenden</label>
    <div class="team-acts"><button class="btn" type="button" data-team="leave">Team-Standard verlassen</button></div>`;
  else inner=teamPublishForm();
  body.insertAdjacentHTML("afterbegin",`<section class="pack-box" id="teamBox"><div class="col-head"><b>Team</b><button class="btn small" type="button" data-team="close">Schließen</button></div>${inner}</section>`);
  $("#teamBox").scrollIntoView({block:"nearest",behavior:"smooth"});
}
function teamPublishForm(){
  const flows=(state.flows||[]).filter(f=>f.status!=="entwurf"),first=new Set(state.prefs.teamFirstPick||[]);
  return `<p>Veröffentlicht werden alle Tools mit Regeln, Schnellzugriffe, freigegebenen Abläufe, Vorlagen, Prompts und Standards. Nie dabei: Aufgaben, Protokolle, Tabellen, Meine Angaben, KI-Einstellungen.</p>
    <p><b>Deine erste Woche</b> für neue Kolleginnen und Kollegen (bis zu 5 Abläufe):</p>
    <div class="first-pick">${flows.map(f=>`<label class="check"><input type="checkbox" data-first="${esc(f.id)}" ${first.has(f.id)?"checked":""}> ${esc(f.title)}</label>`).join("")}</div>
    <div class="team-acts"><button class="btn primary" type="button" data-team="publish">Jetzt veröffentlichen</button><button class="btn" type="button" data-mgmt-open>Übersicht für die Leitung</button><button class="btn" type="button" data-team="export">Als Team-Datei speichern</button><button class="link-btn" type="button" data-team="leave">Nicht mehr gestalten</button></div>
    <p class="hint">Code für dein Team: <span class="team-code">${esc(team().fp)}</span>. Neue Kolleginnen und Kollegen wählen beim ersten Start „Mein Team nutzt es schon“, dann den geteilten Ordner, und vergleichen diesen Code.</p>`;
}
function teamPublishFiles(){
  const sub=Object.assign({},state,{flows:(state.flows||[]).filter(f=>f.status!=="entwurf"),orders:[],proposals:[],tasks:[],notes:[],absences:[],attachments:[],runs:[],templates:state.templates.map(p=>Object.assign({},p,{rows:[],usedAt:0}))});
  const all=stateToFiles(sub).filter(f=>TEAM_FOLDERS.includes(f.path.split("/")[0])||f.path==="einstellungen/standards.json");
  all.push({path:"einstellungen/erste-woche.json",content:JSON.stringify({ablaeufe:(state.prefs.teamFirstPick||[]).filter(id=>flowById(id)).slice(0,5),hinweis:"Abläufe, die neue Kolleginnen und Kollegen in der ersten Woche einmal geführt durchspielen."},null,2)+"\n"});
  all.push({path:"einstellungen/team-vorgaben.json",content:JSON.stringify({freigaben_sammeln:state.prefs.teamCollect===true,gestaltung:auditMe(),mitglieder:normMembers(state.prefs.teamMembers),firmenkonto:typeof ssoConfig==="function"?ssoToJson(ssoConfig()):undefined,
    hinweis:"Vorgaben der gestaltenden Person für alle im Team. freigaben_sammeln: Jede Person schreibt ihr Freigabe-Protokoll (ohne Inhalte) zusätzlich in den Ordner freigaben dieses Team-Ordners. gestaltung: Name des Protokolls der gestaltenden Person. mitglieder: Personen, deren Schlüssel-Code die gestaltende Person verglichen und bestätigt hat (ueber: firmenkonto = über den Anmeldedienst der Firma bestätigt). firmenkonto: Anmeldedienst der Firma für die Bestätigung per Firmenkonto (SSO); verbunden wird nur nach Klick der Person."},null,2)+"\n"});
  return all.map(f=>({path:"standard/"+f.path,content:f.content}));
}
async function teamBuild(){
  if(!hasCrypto()){toast("Signieren geht hier nicht.");return null;}
  const t=team(),jwk=await teamKeys(),files=teamPublishFiles(),dateien={};
  for(const f of files)dateien[f.path]=await sha256(f.content);
  const prev=teamCheck&&teamCheck.ok?teamCheck.m.version:0;
  const meName=(state.prefs.me.find(x=>normKey(x.key)==="meinname")||{}).value||"";
  const m={format:1,name:t.name,version:prev+1,veroeffentlicht:new Date().toISOString(),von:meName,schluessel:{kty:"EC",crv:"P-256",x:jwk.x,y:jwk.y},dateien};
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  m.signatur=b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,enc.encode(signedText(m))));
  m.hinweis="Team-Standard für Rosetta. Nur die Person, die gestaltet, ändert diesen Ordner. Rosetta prüft die Signatur, bevor es etwas übernimmt.";
  return {manifest:JSON.stringify(m,null,2)+"\n",files,version:m.version};
}
async function teamPublish(){
  const t=team();if(t.role!=="gestalten")return;
  if(!t.fp){const jwk=await teamKeys();t.fp=await fingerprint(jwk);}
  if(teamCheck&&teamCheck.ok&&teamCheck.fp!==t.fp){toast("In diesem Ordner liegt der Standard von jemand anderem. Bitte einen eigenen Ordner wählen.");return;}
  const b=await teamBuild();if(!b)return;
  appPost({type:"teamPublish",manifest:b.manifest,files:b.files});
  audit("team-veroeffentlicht",t.name,L(`Version ${b.version} mit ${b.files.length} Dateien, signiert mit Code ${t.fp}${state.prefs.teamCollect?", Freigabe-Protokolle werden im Team-Ordner gesammelt":""}.`,`Version ${b.version} with ${b.files.length} files, signed with code ${t.fp}${state.prefs.teamCollect?", approval logs are collected in the team folder":""}.`),{version:b.version});
  persist();if(window.RosettaFx)RosettaFx.celebrate&&RosettaFx.celebrate();toast(`Version ${b.version} veröffentlicht. Dein Team bekommt sie, sobald der Ordner synchronisiert ist.`);
}
async function teamExport(){
  const b=await teamBuild();if(!b)return;
  const bundle={rosetta_team_datei:1,manifest:JSON.parse(b.manifest),dateien:b.files};
  downloadFile(`Rosetta-Team-${fileSafe(team().name||"Standard")}.json`,JSON.stringify(bundle),"application/json");
}
function teamJoin(){if(!APP_TEAM){toast("Den Team-Bereich gibt es in der Rosetta-App.");return;}team().role="";appPost({type:"teamPick"});toast("Wähle den geteilten Ordner, in dem euer Team-Standard liegt.");}
function teamSetupHint(){setTimeout(openTeamBox,300);}
async function teamTrust(){
  if(!teamCheck||!teamCheck.ok)return;const t=team();
  t.role="nutzen";t.fp=teamCheck.fp;t.name=teamCheck.m.name;t.joined=iso(new Date());t.seen=0;t.seenFiles={};t.simple=true;
  teamCache=null;await teamReceive(teamLive);
  if(teamCache){t.seen=teamCache.version;t.seenFiles=Object.assign({},teamCache.manifest);}
  commit();audit("team-beigetreten",t.name,L(`Version ${teamCache?teamCache.version:"?"}, Code ${t.fp} verglichen und bestätigt.`,`Version ${teamCache?teamCache.version:"?"}, code ${t.fp} compared and confirmed.`),{version:teamCache?teamCache.version:0});toast(`Willkommen im Team „${t.name}“`);
}
function teamCreateForm(){const box=$("#teamBox");if(!box)return;
  box.querySelector(".col-head").nextElementSibling&&[...box.children].slice(1).forEach(x=>x.remove());
  box.insertAdjacentHTML("beforeend",`<label class="fld"><span>Name des Team-Standards</span><input class="field" id="teamName" placeholder="z. B. Vertrieb Nord" maxlength="80"></label>
    <p class="hint">Im nächsten Schritt wählst du einen Ordner, den dein Team schon teilt (OneDrive, SharePoint, Google Drive …). Rosetta legt dort die erste Version ab.</p>
    <div class="team-acts"><button class="btn primary" type="button" data-team="create-go">Ordner wählen und veröffentlichen</button><button class="btn" type="button" data-team="box">Zurück</button></div>`);
  $("#teamName").focus();}
async function teamCreate(){
  const name=($("#teamName")&&$("#teamName").value||"").trim();if(!name){toast("Bitte einen Namen eintragen.");return;}
  const t=team();t.role="gestalten";t.name=name.slice(0,80);const jwk=await teamKeys();t.fp=await fingerprint(jwk);commit();
  teamPendingPublish=true;appPost({type:"teamPick",mode:"publish"});toast("Wähle einen Ordner, den dein Team schon teilt (OneDrive, SharePoint, Drive …).");
}
function teamLeave(){const t=team();state.prefs.teamMembers=[];if(t.role)audit("team-verlassen",t.name,t.role==="gestalten"?L("Gestaltet den Team-Standard nicht mehr.","No longer designs the team standard."):L("Nutzt den Team-Standard nicht mehr.","No longer uses the team standard."));state.prefs.team=normTeam({simple:false});teamCache=null;state.prefs.teamCache=null;teamCheck=null;teamOverlayFresh();appPost({type:"teamLeave"});commit();if(t.role)toast("Team-Standard verlassen. Deine eigenen Daten bleiben.");}
document.addEventListener("click",e=>{
  if(e.target.closest("[data-audit-open]")){openAudit();return;}
  const b=e.target.closest("[data-team]");if(!b)return;const a=b.dataset.team;
  if(a==="trust")teamTrust();else if(a==="leave")teamLeave();else if(a==="pick"||a==="join")teamJoin();else if(a==="seen")teamSeen();
  else if(a==="box")openTeamBox();else if(a==="close"){const x=$("#teamBox");if(x)x.remove();}
  else if(a==="publish"){if($("#teamBox"))state.prefs.teamFirstPick=[...document.querySelectorAll("#teamBox [data-first]:checked")].map(x=>x.dataset.first).slice(0,5);teamPublish();}
  else if(a==="export")teamExport();else if(a==="create")teamCreateForm();else if(a==="create-go")teamCreate();
  else if(a==="import")appPost({type:"teamImport"});
});
document.addEventListener("change",e=>{if(e.target.id==="teamSimple"){team().simple=e.target.checked;commit();}
  if(e.target.matches("#teamBox [data-first]")&&document.querySelectorAll("#teamBox [data-first]:checked").length>5){e.target.checked=false;toast("Höchstens 5 Abläufe für die erste Woche.");}});

/* ---------- team items stay as they are for Nutzende ---------- */
function teamLocked(item){return !!(item&&item.team&&team().role==="nutzen");}
const LOCK_MSG="Das gehört zum Team-Standard. Ändern kann nur, wer ihn gestaltet. Du kannst eine eigene Kopie anlegen.";
{const of=openFlowDlg;openFlowDlg=function(id,preset){const f=id&&flowById(id);if(teamLocked(f)){toast(LOCK_MSG);return;}return of.apply(this,arguments);};}
{const ot=openToolDlg;openToolDlg=function(id){const t=id&&toolById(id);if(teamLocked(t)){toast(LOCK_MSG);return;}return ot.apply(this,arguments);};}
{const os=openStdDlg;openStdDlg=function(id){const s=id&&(state.standards||[]).find(x=>x.id===id);if(teamLocked(s)){toast(LOCK_MSG);return;}return os.apply(this,arguments);};}
{const op=openTplDlg;openTplDlg=function(id){const p=id&&tplById(id);if(teamLocked(p)){toast(LOCK_MSG);return;}return op.apply(this,arguments);};}
function applySimple(){document.body.classList.toggle("simple",team().role==="nutzen"&&team().simple);}

/* boot: last verified team stand first (no flicker, works offline), then the live folder */
if(APP_TEAM){
  teamCache=state.prefs.teamCache||null;
  if(team().role==="nutzen"&&teamCache)teamOverlayFresh();
  if(window.__COCKPIT_APP.team)setTimeout(()=>teamReceive(window.__COCKPIT_APP.team),0);
}
