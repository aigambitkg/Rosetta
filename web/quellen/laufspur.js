/* ===== Laufspur und Ansicht „KI-Läufe“ (Harness Schritt 3 A, Kevs Vorgabe 2026-12-24: 100 % Transparenz) =====
   - Jede Aufgabe im Chat und jeder Schritt „KI fragen“ in einem Ablauf ist ein Lauf mit eigener Nummer.
   - Die App schreibt die Spur (laufspur/<Jahr>-<Monat>.jsonl): Anfragen an ein Modell, Eingangsprüfung, Aktionen in Tabs und
     ihre eigenen Fenster aus eigener Kenntnis. Was nur diese Seite weiß (Werkzeuge, Karten, Vorprüfung), meldet sie der App;
     diese Zeilen tragen von:"oberflaeche" und sind in der Ansicht so gekennzeichnet.
   - Jeder Schritt steht vor dem Start und mit dem Ergebnis da. Fehlt das Ergebnis, ist er abgebrochen.
   - Bestätigt die App eine Zeile nicht, hält der Lauf an (spurOk wird false).
   - Inhalte stehen nie in der Spur. Mit eigenem Schalter (ab Werk aus) hebt Rosetta sie verschlüsselt 30 Tage auf, nur auf
     diesem Gerät; der Schlüssel liegt im Schlüsselbund des Systems.
   - Die Ansicht rechnet jede Prüfsumme nach, prüft Vollständigkeit und vergleicht den letzten Wert je Lauf mit dem
     signierten Eintrag „KI-Lauf beendet“ im Freigabe-Protokoll. ===== */
const SPUR_APP=APP&&APP_FEATURES.includes("laufspur");
const SPUR_MONATE=[3,6,12,24,36];
const SPUR_FEHLT=()=>L("Die Laufspur lässt sich gerade nicht schreiben. Ohne Laufspur macht die KI nicht weiter.","The run trace cannot be written right now. Without the trace the AI does not continue.");

/* ---------- bridge ---------- */
const spurWait=new Map();let spurSeq=0;
function spurHost(msg){return new Promise(res=>{const id="l"+Date.now().toString(36)+(++spurSeq);spurWait.set(id,res);appPost(Object.assign({type:"lauf",id},msg));
  /* a tool call can wait for a window of the app (breakpoint, limit of the run) */
  setTimeout(()=>{if(spurWait.has(id)){spurWait.delete(id);res({ok:false});}},msg.art==="werkzeug"?900000:15000);});}
window.__appLauf=(id,res)=>{const r=spurWait.get(id);if(r){spurWait.delete(id);r(res||{ok:false});}};

/* ---------- writing: used by the chat ---------- */
var spurRun=null;                 // {lauf, ok, pflicht, antwort}: the running run of the chat; antwort: what the app said to the last step
let spurInhaltAn=false,spurKey=null;
const spurOk=()=>!spurRun||spurRun.ok;
/* "" when the run may begin, otherwise what the person reads */
async function spurBeginn(provider,pseudonym){
  spurRun=null;if(!SPUR_APP)return SPUR_FEHLT();
  const r=await spurHost({aktion:"start",provider,daten:{pseudonym:!!pseudonym}});if(!r.ok||!r.lauf)return r.error&&!r.spur?tUI(r.error):SPUR_FEHLT();
  spurRun={lauf:r.lauf,ok:true,pflicht:r.planpflicht===true,antwort:{}};spurLiveStart(r.lauf);
  return "";
}
/* reports one step to the app; without a run (0) the caller goes on, a refused line sets spurOk() to false */
async function spurMelden(msg){
  if(!spurRun)return 0;const run=spurRun;
  const r=await spurHost(Object.assign({lauf:run.lauf},msg));if(!r.ok)run.ok=false;run.antwort=r;return r.ok?r.schritt||0:0;
}
const spurSchritt=(art,daten)=>spurMelden({aktion:"schritt",art,daten});
const spurFertig=(nr,daten)=>nr?spurMelden({aktion:"schrittEnde",schritt:nr,daten}):Promise.resolve(0);
const spurPruef=(quelle,p)=>spurMelden({aktion:"eintrag",art:"pruefung",daten:{quelle,urteil:p.urteil,treffer:(p.treffer||[]).map(t=>str(t&&t.id||t)),entfernt:p.entfernt||0,versteckt:p.versteckt||0,texte:p.texte||1,fassung:HARNESS_REGELN.fassung}});
async function spurSchluss(ergebnis){
  const run=spurRun;if(!run)return;
  const r=await spurHost({aktion:"ende",lauf:run.lauf,daten:{ergebnis}});
  if(r.ok)spurAnker("Chat",r,ergebnis);
  spurRun=null;spurLiveEnde(run.lauf);return r.plan||null;
}
const SPUR_ENDE={fertig:["fertig","done"],angehalten:["von der Person angehalten","stopped by the person"],fehler:["mit Fehler beendet","ended with an error"],gestoppt:["von der Eingangsprüfung gestoppt","stopped by the input check"],
  grenze:["an der Schritt-Grenze angehalten","stopped at the step limit"],"spur-fehlt":["angehalten, Laufspur nicht schreibbar","stopped, trace could not be written"],ok:["fertig","done"]};
const spurEndeText=e=>(SPUR_ENDE[e]||[e,e])[isEn()?1:0];
/* the last checksum of a run goes into the signed approval log: whoever rewrites the trace later no longer matches it */
function spurAnker(objekt,r,ergebnis){audit("ki-lauf",objekt,`${L("Lauf","Run")} ${r.lauf}, ${spurSteps(r.schritte)}, ${spurEndeText(ergebnis)}.`,{lauf:r.lauf,schritte:r.schritte,summe:r.summe});}
/* lines of the approval log that belong to the running run carry its number (called by audit) */
const SPUR_ARTEN=new Set(["chat-erlaubt","chat-abgelehnt","chat-cloud","tab-aktion","eingangspruefung"]);
function spurDaten(art,daten){return spurRun&&SPUR_ARTEN.has(art)?Object.assign({},daten,{lauf:spurRun.lauf}):daten;}

/* ---------- contents: only with the switch, encrypted here, kept by the app on this computer ---------- */
const spurB64=buf=>{const u=new Uint8Array(buf);let s="";for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);};
async function spurKeyGet(){
  if(spurKey)return spurKey;if(!hasCrypto())return null;
  const r=await spurHost({aktion:"schluessel"});if(!r.ok||!r.schluessel)return null;
  try{spurKey=await crypto.subtle.importKey("raw",unb64(r.schluessel),{name:"AES-GCM"},false,["encrypt","decrypt"]);}catch(e){spurKey=null;}
  return spurKey;
}
const spurAad=(lauf,schritt,was)=>enc.encode(lauf+"|"+schritt+"|"+was);   // a content cannot be moved to another step unnoticed
async function spurInhalt(schritt,was,text){
  if(!spurRun||!spurInhaltAn)return;const run=spurRun;
  try{const k=await spurKeyGet();if(!k)throw new Error("key");
    const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:spurAad(run.lauf,schritt,was)},k,enc.encode(str(text).slice(0,200000)));
    const r=await spurHost({aktion:"inhalt",zeile:JSON.stringify({lauf:run.lauf,schritt,was,iv:spurB64(iv),ct:spurB64(ct)})});if(!r.ok)throw new Error("write");
  }catch(e){if(!run.inhaltWarn){run.inhaltWarn=true;toast(L("Inhalte dieses Laufs ließen sich nicht speichern. Die Schritte stehen trotzdem in der Spur.","The contents of this run could not be saved. The steps are in the trace all the same."));}}
}
async function spurInhalteLesen(lauf){
  const r=await spurHost({aktion:"inhaltLesen",lauf}),k=(r.zeilen||[]).length?await spurKeyGet():null,out=[];
  for(const z of r.zeilen||[]){let d;try{d=JSON.parse(z);}catch(e){continue;}if(d.lauf!==lauf)continue;
    try{if(!k)throw new Error("key");out.push({schritt:d.schritt,was:d.was,text:new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(d.iv),additionalData:spurAad(d.lauf,d.schritt,d.was)},k,unb64(d.ct)))});}
    catch(e){out.push({schritt:d.schritt,was:d.was,text:null});}}
  return out;
}

/* ---------- reading and checking ---------- */
const SPUR_ZEILE=/^(\{.*),"summe":"([0-9a-f]{64})"\}$/;
/* files: [{datei,inhalt}] in any order. gesammelt: lines of a team member, where a gap only means "not collected". */
function spurLesen(dateien,gesammelt){
  const laeufe=new Map(),fehler=[];let vorher=null,zeilen=0,erste="",luecken=0;
  (dateien||[]).slice().sort((a,b)=>a.datei<b.datei?-1:1).forEach(f=>f.zuGross?(vorher=null,fehler.push({datei:f.datei,zeile:0,was:"gross"})):str(f.inhalt).split("\n").forEach((z,i)=>{
    if(!z.trim())return;zeilen++;const wo={datei:f.datei,zeile:i+1},m=SPUR_ZEILE.exec(z);
    let e=null;if(m&&sha256hex(m[1]+"}")===m[2])try{e=JSON.parse(z);}catch(x){}
    if(!e){fehler.push(Object.assign(wo,{was:"zeile"}));vorher=m?m[2]:null;return;}
    if(vorher!==null&&e.vorher!==vorher){if(gesammelt)luecken++;else fehler.push(Object.assign(wo,{was:"kette"}));}
    vorher=e.summe;if(!erste)erste=e.zeit;
    let r=laeufe.get(e.lauf);if(!r){r={lauf:e.lauf,zeit:e.zeit,start:null,ende:null,schritte:[],nr:new Map(),doppelt:0};laeufe.set(e.lauf,r);}
    if(e.art==="lauf"){if(e.phase==="start"){if(r.start)r.doppelt++;r.start=e;}else{if(r.ende)r.doppelt++;r.ende=e;}return;}
    let s=r.nr.get(e.schritt);
    if(!s){s={nr:e.schritt,art:e.art,von:e.von,zu:e.zu,zeit:e.zeit,start:null,ende:null};r.nr.set(e.schritt,s);r.schritte.push(s);}
    else if(e.phase!=="ende"||s.ende||s.art!==e.art)r.doppelt++;
    if(e.phase!=="ende")s.start=e;if(e.phase!=="start")s.ende=e;
  }));
  const list=[...laeufe.values()];list.forEach(r=>{r.schritte.sort((a,b)=>a.nr-b.nr);r.luecken=spurLuecken(r);});
  return {laeufe:list,fehler,zeilen,erste,luecken};
}
const spurD=s=>Object.assign({},s.start&&s.start.daten,s.ende&&s.ende.daten);
/* is a run complete? Every step has a result, no number is missing, and what the model asked for was carried out in that order */
function spurLuecken(r){
  const out=[],add=(de,en)=>out.push(L(de,en));
  if(!r.start)add("Der Anfang des Laufs fehlt.","The beginning of the run is missing.");
  if(r.doppelt)add(`${r.doppelt} Zeilen stehen doppelt.`,`${r.doppelt} lines appear twice.`);
  r.schritte.forEach((s,i)=>{if(s.nr!==i+1&&(i===0||r.schritte[i-1].nr!==s.nr-1))add(`Vor Schritt ${s.nr} fehlen Schritte.`,`Steps are missing before step ${s.nr}.`);if(!s.start)add(`Schritt ${s.nr} hat keinen Anfang.`,`Step ${s.nr} has no beginning.`);});
  if(r.ende&&Number(r.ende.daten.schritte)!==r.schritte.length)add(`Der Lauf endet mit ${r.ende.daten.schritte} Schritten, in der Spur stehen ${r.schritte.length}.`,`The run ends with ${r.ende.daten.schritte} steps, the trace holds ${r.schritte.length}.`);
  if(((r.start||{}).daten||{}).weg==="chat"){
    let want=[],after=0;
    const check=end=>{if(want.length&&(end||after))add(`Das Modell wollte nach Schritt ${after} noch: ${want.map(spurWerkzeug).join(", ")}. Dazu steht kein Schritt da.`,`After step ${after} the model also asked for: ${want.map(spurWerkzeug).join(", ")}. There is no step for it.`);want=[];};
    r.schritte.forEach(s=>{const d=spurD(s);
      if(s.art==="modell"){check(true);want=(d.werkzeuge||[]).slice();after=s.nr;}
      else if(s.art==="werkzeug"){if(want[0]===d.werkzeug)want.shift();else add(`Schritt ${s.nr} (${spurWerkzeug(d.werkzeug)}) hat das Modell nicht verlangt.`,`Step ${s.nr} (${spurWerkzeug(d.werkzeug)}) was not asked for by the model.`);}
      else if(s.art==="tab"&&!s.zu)add(`Schritt ${s.nr}: Aktion im Tab ohne gemeldetes Werkzeug.`,`Step ${s.nr}: action in a tab without a reported tool call.`);});
    if(r.ende)check(true);
  }
  spurPlanLuecken(r,add);
  if(((r.start||{}).daten||{}).weg==="ablauf-weg")wegLuecken(r,add);
  return out;
}
/* counts again, without the app: did everything with an effect have its step in the approved plan, and not more often than approved? */
function spurPlanLuecken(r,add){
  if((((r.start||{}).daten)||{}).planpflicht!==true)return;
  let plan=null,mal={},nein=0,sagt=0;
  r.schritte.forEach(s=>{const d=spurD(s);
    if(s.art==="plan"){if(d.aktion==="freigegeben"){plan=(d.planschritte||[]).map(spurPlanSchritt);mal={};}else if(d.aktion==="abgewiesen")nein++;else if(d.aktion==="abgleich")sagt=d.abgewiesen||0;return;}
    const w=s.art==="tab"?SPUR_TAB_WERKZEUG[d.aktion]:s.art==="werkzeug"&&PLAN_NUR_MIT.has(d.werkzeug)&&!d.werkzeug.startsWith("tab_")?d.werkzeug:"";
    if(!w||d.ergebnis!=="ok"||d.link)return;   // free: a plain link inside the plan or an address the person stored
    const p=plan&&plan.find(x=>x&&x.nr===d.planschritt);if(p)mal[p.nr]=(mal[p.nr]||0)+1;
    if(!p||p.werkzeug!==w&&!(w==="tab_klicken"&&p.werkzeug==="tab_oeffnen")&&!(w==="tab_tippen"&&p.werkzeug==="tab_absenden"))add(`Schritt ${s.nr} (${spurWerkzeug(w)}) lief außerhalb des freigegebenen Plans.`,`Step ${s.nr} (${spurWerkzeug(w)}) ran outside the approved plan.`);
    else if(mal[p.nr]>p.hoechstens)add(`Schritt ${s.nr} (${spurWerkzeug(w)}) lief öfter als freigegeben.`,`Step ${s.nr} (${spurWerkzeug(w)}) ran more often than approved.`);});
  if(r.ende&&nein!==sagt)add(`Die Spur nennt ${nein} abgewiesene Versuche, der Abgleich ${sagt}.`,`The trace names ${nein} refused attempts, the comparison ${sagt}.`);
}
/* compares the runs with the signed lines in the approval log */
function spurAnkerPruefen(sp){
  const out=[],anker=new Map();auditVerify(auditFiles,false).entries.forEach(e=>{if((e.art==="ki-lauf"||e.art==="ablauf-weg")&&e.daten&&e.daten.lauf)anker.set(e.daten.lauf,e);});
  const da=new Map(sp.laeufe.map(r=>[r.lauf,r]));
  anker.forEach((e,id)=>{const r=da.get(id);
    if(!r){if(sp.erste?e.zeit>sp.erste:Date.now()-new Date(e.zeit).getTime()<state.prefs.spurMonate*28*864e5)out.push(L(`Lauf ${id} steht im Freigabe-Protokoll, fehlt aber in der Spur.`,`Run ${id} is in the approval log but missing in the trace.`));}
    else if(!r.ende||r.ende.summe!==e.daten.summe){r.verankert="falsch";out.push(L(`Lauf ${id} passt nicht zum signierten Wert im Freigabe-Protokoll.`,`Run ${id} does not match the signed value in the approval log.`));}
    else r.verankert="ja";});
  return out;
}

/* ---------- plain language ---------- */
const SPUR_WERKZEUG={ablauf_lesen:["Ablauf lesen","Read a workflow"],ablauf_starten:["Ablauf öffnen","Open a workflow"],vorlage_ausfuellen:["Vorlage ausfüllen","Fill in a template"],aufgaben_lesen:["Aufgaben lesen","Read tasks"],aufgabe_anlegen:["Aufgabe anlegen","Add a task"],notiz_anlegen:["Notiz anlegen","Add a note"],
  tool_erstellen:["Tool hinzufügen","Add a tool"],vorlage_erstellen:["Vorlage erstellen","Create a template"],ablauf_erstellen:["Ablauf erstellen","Create a workflow"],standard_erstellen:["Standard erstellen","Create a standard"],text_kopieren:["Text kopieren","Copy text"],
  tabs_auflisten:["Tabs auflisten","List tabs"],tab_oeffnen:["Tab öffnen","Open a tab"],tab_lesen:["Tab lesen","Read a tab"],tab_klicken:["Im Tab klicken","Click in a tab"],tab_tippen:["Im Tab schreiben","Type in a tab"],tab_auswaehlen:["Im Tab auswählen","Choose in a tab"],tab_scrollen:["Im Tab scrollen","Scroll in a tab"],tab_absenden:["Im Tab schreiben und abschicken","Type in a tab and send"],tab_ansehen:["Element im Tab ansehen","Look at an element in a tab"],plan_vorlegen:["Plan vorlegen","Present a plan"]};
/* why the app refused something by the plan */
const SPUR_GRUND={"kein-plan":["ohne freigegebenen Plan","without an approved plan"],"nicht-im-plan":["steht nicht im Plan","not in the plan"],"anderer-ort":["Seite gehört nicht zum Plan","page is not part of the plan"],reihenfolge:["im Plan nicht an der Reihe","not its turn in the plan"],
  aufgebraucht:["schon so oft gelaufen wie freigegeben","already carried out as often as approved"],haltepunkt:["am Haltepunkt von der Person angehalten","stopped by the person at the breakpoint"],grenze:["Grenze des Laufs erreicht","limit of the run reached"]};
/* one step of an approved plan as the app wrote it: "<step>:<tool>:<at most>[:halt]:<place>" */
function spurPlanSchritt(x){const m=/^(\d+):([a-z_]+):(\d+)(:halt)?:(-|[th]:.*)$/.exec(str(x));if(!m)return null;
  const ort=m[5]==="-"?"":m[5].slice(2),t=m[5].startsWith("t:")&&toolById(ort);return {nr:Number(m[1]),werkzeug:m[2],ort:t?t.name:ort,hoechstens:Number(m[3]),halt:!!m[4]};}
const SPUR_TAB_WERKZEUG={oeffnen:"tab_oeffnen",klick:"tab_klicken",eingabe:"tab_tippen",auswahl:"tab_auswaehlen"};
const spurWerkzeug=w=>SPUR_WERKZEUG[w]?SPUR_WERKZEUG[w][isEn()?1:0]:str(w).replace(/_/g," ");
const SPUR_TAB={oeffnen:["Seite öffnen","Open a page"],lesen:["Seite lesen","Read the page"],scrollen:["Scrollen","Scroll"],ansehen:["Element ansehen","Look at an element"],klick:["Klicken","Click"],eingabe:["In ein Feld schreiben","Type into a field"],auswahl:["Aus einer Liste wählen","Choose from a list"]};
const SPUR_FRAGE={"tool-erlauben":["Darf die KI dieses Tool bedienen?","May the AI operate this tool?"],"weiteres-tool":["Darf die KI ein weiteres Tool bedienen?","May the AI operate a further tool?"],"fremde-adresse":["Darf die KI eine fremde Adresse nutzen?","May the AI use an outside address?"],"eigene-adresse":["Darf die KI eine selbst zusammengesetzte Adresse öffnen?","May the AI open an address it put together itself?"],
  klick:["Darf die KI klicken?","May the AI click?"],eingabe:["Darf die KI etwas eintragen?","May the AI enter something?"],absenden:["Darf die KI etwas eintragen und abschicken?","May the AI enter and send something?"],auswahl:["Darf die KI etwas auswählen?","May the AI choose something?"],
  plan:["Gilt dieser Plan?","Does this plan apply?"],haltepunkt:["Haltepunkt: weiter mit dem nächsten Schritt?","Breakpoint: continue with the next step?"],grenze:["Grenze des Laufs erreicht: weitermachen?","Limit of the run reached: go on?"]};
const SPUR_ERG={ok:["erledigt","done"],fehler:["nicht gelungen","failed"],abgelehnt:["von der Person abgelehnt","declined by the person"],gesperrt:["von Rosetta abgewiesen","refused by Rosetta"],gestoppt:["gestoppt","stopped"],"nicht-gesendet":["nicht gesendet","not sent"],uebersprungen:["nicht ausgeführt, angehalten","not carried out, stopped"]};
const SPUR_QUELLE={nachricht:["Nachricht der Person","message of the person"],anfrage:["ganze Anfrage an das Modell","whole request to the model"],tab:["gelesene Seite","page read"],datei:["Datei","file"],gespeichert:["gespeicherte Inhalte aus Rosetta","stored contents of Rosetta"],"werkzeug-ergebnis":["Ergebnis des Werkzeugs","result of the tool"],
  standards:["Standards","standards"],bestand:["Tools, Abläufe und Vorlagen","tools, workflows and templates"]};
const SPUR_ART={modell:["Modell","Model"],pruefung:["Prüfung","Check"],werkzeug:["Werkzeug","Tool call"],tab:["Tab","Tab"],freigabe:["Freigabe","Approval"],plan:["Plan","Plan"],weg:["Ablauf","Workflow"],mcp:["Claude Desktop","Claude Desktop"]};
const spurT=(map,k)=>map[k]?map[k][isEn()?1:0]:str(k);
const spurX=(n,de1,deN,en1,enN)=>`${spurN(n)} ${n===1?L(de1,en1):L(deN,enN)}`;
const spurSteps=n=>spurX(n,"Schritt","Schritte","step","steps"),spurRuns=n=>spurX(n,"Lauf","Läufe","run","runs");
const spurN=n=>Number(n||0).toLocaleString(isEn()?"en-GB":"de-DE");
const spurDauer=ms=>ms===undefined?"":ms<1000?`${ms} ms`:ms<60000?`${(ms/1000).toLocaleString(isEn()?"en-GB":"de-DE",{maximumFractionDigits:1})} s`:`${Math.floor(ms/60000)} min ${Math.round(ms%60000/1000)} s`;
const spurWo=d=>{const t=d.tool&&toolById(d.tool);return t?t.name+(d.seite?` (${d.seite})`:""):d.seite||d.tool||"";};
const spurModell=d=>(d.modell||L("ohne Namen","no name"))+", "+(d.ort==="cloud"?L("Cloud","cloud"):d.ort==="geraet"?L("dieses Gerät","this device"):L("Ort unbekannt","place unknown"));
function spurZiel(d){const z=str(d.ziel);if(!z)return "";
  if(/^ablauf_/.test(d.werkzeug)){const f=flowById(z);return f?f.title:z;}
  if(d.werkzeug==="vorlage_ausfuellen"){const t=tplById(z);return t?t.title:z;}
  return z;}
const spurPlanNr=d=>d.planschritt?L(` (Plan, Schritt ${d.planschritt})`,` (plan, step ${d.planschritt})`):"";
/* one step in plain words: {titel, text, klasse} */
function spurSatz(s,r){
  const d=spurD(s),offen=!s.ende,ab=offen?L("abgebrochen, kein Ergebnis notiert","broken off, no result recorded"):"";let titel="",text="",k=offen?"offen":"ok";
  if(s.art==="modell"){titel=L("Modell gefragt","Model asked")+" ("+spurModell(d)+")";
    if(!offen){k=d.ergebnis==="ok"?"ok":"schlecht";text=(d.ergebnis==="ok"?"":spurT(SPUR_ERG,d.ergebnis)+". ")+(d.zeichen_gesendet!==undefined?L(`${spurN(d.zeichen_gesendet)} Zeichen gesendet, ${spurN(d.zeichen)} zurück, ${spurDauer(d.dauer_ms)}.`,`${spurN(d.zeichen_gesendet)} characters sent, ${spurN(d.zeichen)} back, ${spurDauer(d.dauer_ms)}.`):L("Es wurde nichts gesendet.","Nothing was sent."))
      +((d.werkzeuge||[]).length?" "+L("Das Modell will: ","The model asks for: ")+d.werkzeuge.map(spurWerkzeug).join(", ")+".":"");}}
  else if(s.art==="pruefung"){titel=L("Eingangsprüfung","Input check")+": "+spurT(SPUR_QUELLE,d.quelle);k=d.urteil==="frei"?"ok":d.urteil==="gestoppt"?"schlecht":"warn";
    text=(d.urteil==="frei"?L("nichts gefunden","nothing found"):d.urteil==="gestoppt"?L("gestoppt","stopped"):L("markiert","flagged"))+((d.treffer||[]).length?": "+d.treffer.join(", "):"")+(d.entfernt?L(`, ${d.entfernt} Stellen nicht weitergegeben`,`, ${d.entfernt} passages not handed on`):"")+(d.texte>1?L(`, ${d.texte} Texte geprüft`,`, ${d.texte} texts checked`):"")+".";}
  else if(s.art==="werkzeug"){const z=spurZiel(d);titel=spurWerkzeug(d.werkzeug)+(z?": "+z:"")+spurPlanNr(d);if(!offen){k=d.ergebnis==="ok"?"ok":"warn";text=spurT(SPUR_ERG,d.ergebnis)+(d.dauer_ms!==undefined?", "+spurDauer(d.dauer_ms):"")+".";}}
  else if(s.art==="tab"){titel=L("Im Tab: ","In the tab: ")+spurT(SPUR_TAB,d.aktion)+(spurWo(d)?", "+spurWo(d):"")+spurPlanNr(d);if(!offen){k=d.ergebnis==="ok"?"ok":"warn";text=spurT(SPUR_ERG,d.ergebnis)+(d.ergebnis==="ok"?(d.freigabe?L(", von der Person freigegeben",", approved by the person"):L(", frei (ohne Wirkung)",", free (no effect)")):"")+".";}}
  else if(s.art==="freigabe"){const w=SPUR_FRAGE[d.frage];titel=w?w[isEn()?1:0]:L(`Freigabe gefragt: ${spurWerkzeug(d.frage)}`,`Approval asked: ${spurWerkzeug(d.frage)}`);if(spurWo(d))titel+=" "+spurWo(d);
    if(!offen){k=d.antwort==="ja"?"ok":"warn";text=(d.antwort==="ja"?L("Die Person hat Ja gesagt","The person said yes"):d.antwort==="nein"?L("Die Person hat Nein gesagt","The person said no"):d.antwort==="nicht-gefragt"?L("Nicht gefragt, es war schon ein Fenster offen. Gilt als Nein","Not asked, a window was already open. Counts as no"):L("Angehalten. Gilt als Nein","Stopped. Counts as no"))+(d.regeln&&d.antwort==="ja"?L(`, ${d.regeln} Pflicht-Regeln bestätigt`,`, ${d.regeln} mandatory rules confirmed`):"")+(d.geaendert?(d.frage==="plan"?L(", Plan vorher von der Person geändert",", plan changed by the person before"):L(", Text vorher von der Person geändert",", text changed by the person before")):"")+".";}}
  else if(s.art==="plan"){
    if(d.aktion==="abgewiesen"){k="warn";titel=L("Abgewiesen: ","Refused: ")+spurWerkzeug(d.werkzeug)+(spurWo(d)?", "+spurWo(d):"");text=spurT(SPUR_GRUND,d.grund)+". "+L("Nichts ausgeführt.","Nothing carried out.");}
    else if(d.aktion==="abgleich"){k=d.ergebnis==="erfuellt"&&!d.abgewiesen?"ok":"warn";titel=d.plan?L(`Abgleich mit Plan ${d.plan}`,`Compared with plan ${d.plan}`):L("Abgleich ohne Plan","Comparison without a plan");text=planSchlussText({nummer:d.plan||0,abgleich:d.planschritte,abgewiesen:d.abgewiesen});}
    else{titel=L(`Plan ${d.plan} gilt`,`Plan ${d.plan} applies`);text=(d.planschritte||[]).map(spurPlanSchritt).filter(Boolean).map(x=>`${x.nr}. ${planTitel(x)} (${planMal(x.hoechstens)}${x.halt?L(", vorher anhalten",", stop before"):""})`).join("; ")+".";}}
  else if(s.art==="weg"){const w=wegSatz(s,d,r);titel=w.titel;text=w.text;if(!offen)k=w.klasse;}
  else {titel=s.titel||s.art;text=s.text||"";k=s.klasse||"ok";}
  return {titel,text:offen&&s.art!=="mcp"?ab+".":text,klasse:k};
}
const SPUR_FELD={modell:["Modell","Model"],anbieter:["Anbieter","Provider"],ort:["Ort","Place"],nachrichten:["Nachrichten in der Anfrage","Messages in the request"],quellen:["Mitgegebene Datenquellen","Data sources sent along"],stufe:["Stufe des Gesprächs","Stage of the conversation"],zeichen_gesendet:["Zeichen gesendet","Characters sent"],zeichen:["Zeichen im Ergebnis","Characters in the result"],dauer_ms:["Dauer in Millisekunden","Duration in milliseconds"],
  werkzeuge:["Verlangte Werkzeuge","Tools asked for"],werkzeug:["Werkzeug","Tool call"],ziel:["Betrifft","Concerns"],tool:["Tool","Tool"],seite:["Website","Website"],tab:["Tab-Nummer","Tab number"],aktion:["Aktion","Action"],element:["Art des Elements","Kind of element"],ergebnis:["Ergebnis","Result"],freigabe:["Von der Person freigegeben","Approved by the person"],frage:["Frage","Question"],antwort:["Antwort","Answer"],regeln:["Pflicht-Regeln","Mandatory rules"],
  quelle:["Geprüfter Text","Text checked"],urteil:["Urteil","Verdict"],treffer:["Treffer (Kennungen der Regeln)","Hits (rule ids)"],entfernt:["Entfernte Stellen","Passages removed"],versteckt:["Versteckte Zeichen oder Elemente","Hidden characters or elements"],texte:["Geprüfte Texte","Texts checked"],fassung:["Fassung der Regeln","Version of the rules"],plan:["Nummer des Plans","Number of the plan"],planschritt:["Schritt im Plan","Step in the plan"],planschritte:["Schritte des Plans","Steps of the plan"],abgewiesen:["Abgewiesene Versuche","Refused attempts"],ablaufschritt:["Schritt im Ablauf","Step of the workflow"],versuch:["Versuch","Attempt"],bedingungen:["Bedingungen (Nummer und Ergebnis)","Conditions (number and result)"],grund:["Grund","Reason"],link:["Einfacher Link oder gespeicherte Adresse","Plain link or stored address"],geaendert:["Von der Person geändert","Changed by the person"],datei:["Datei","File"]};
const SPUR_WERT={geraet:["dieses Gerät","this device"],cloud:["Cloud","cloud"],sauber:["sauber","clean"],beruehrt:["berührt","touched"],frei:["frei","free"],markiert:["markiert","flagged"],ja:["ja","yes"],nein:["nein","no"],"nicht-gefragt":["nicht gefragt","not asked"],angehalten:["angehalten","stopped"],freigegeben:["freigegeben","approved"],abgewiesen:["abgewiesen","refused"],abgleich:["Abgleich","comparison"],erfuellt:["alle Schritte gelaufen","all steps carried out"],offen:["nicht alle Schritte gelaufen","not all steps carried out"]};
const spurWert=v=>v===true?L("ja","yes"):v===false?L("nein","no"):Array.isArray(v)?(v.map(spurWert).join(", ")||L("keine","none")):typeof v==="number"?spurN(v):SPUR_WERT[v]?spurT(SPUR_WERT,v):SPUR_GRUND[v]?spurT(SPUR_GRUND,v):SPUR_ERG[v]?spurT(SPUR_ERG,v):str(v);
const spurVon=s=>s.von==="app"?L("von der App geschrieben","written by the app"):s.von==="oberflaeche"?L("von der Oberfläche gemeldet","reported by the interface"):L("aus dem MCP-Protokoll","from the MCP log");
const spurUhr=z=>{const d=new Date(z);return isNaN(d)?str(z):d.toLocaleTimeString(isEn()?"en-GB":"de-DE");};
function spurTitel(r){const d=(r.start||{}).daten||{};
  if(r.mcp)return "Claude Desktop";
  if(d.weg==="ablauf"||d.weg==="ablauf-weg"){const f=flowById(d.ablauf);return L("Ablauf","Workflow")+(f?": "+f.title:"");}
  return d.quelle==="ohne-anmeldung"?L("Chat, Lauf nicht angemeldet","Chat, run not announced"):"Chat";}
function spurStand(r){
  if(r.mcp)return ["mcp",""];
  if(!r.ende)return spurRun&&spurRun.lauf===r.lauf||run&&run.spur&&run.spur.lauf===r.lauf&&run.phase==="run"?["laeuft",L("läuft gerade","running")]:["offen",L("abgebrochen","broken off")];
  const e=r.ende.daten.ergebnis;return [e==="fertig"||e==="ok"?"ok":"warn",spurEndeText(e)];}
/* list of steps, shared by the view and the chat. Clean checks fold into one line so the list stays readable; nothing is left out. */
function spurListe(schritte,voll,inhalte,r){
  const cont=nr=>(inhalte||[]).filter(x=>x.schritt===nr);
  return schritte.map(s=>{const t=spurSatz(s,r),d=spurD(s);
    const head=`<span class="lauf-nr">${s.nr||""}</span><span class="lauf-art">${esc(spurT(SPUR_ART,s.art))}</span><span class="lauf-txt"><b>${esc(t.titel)}</b> ${esc(t.text)}</span>`;
    const cls=`lauf-schritt k-${t.klasse}${s.zu?" zu":""}`;
    if(!voll)return `<li class="${cls}">${head}</li>`;
    const rows=[[L("Zeit","Time"),spurUhr(s.zeit)],[L("Woher die Zeile kommt","Where the line comes from"),spurVon(s)]].concat(s.zu?[[L("Gehört zu","Belongs to"),L("Schritt ","step ")+s.zu]]:[]).concat(Object.keys(d).filter(k=>SPUR_FELD[k]).map(k=>[spurT(SPUR_FELD,k),k==="ziel"?spurZiel(d):k==="tool"?spurWo({tool:d.tool}):spurWert(d[k])])).concat(s.ende&&s.ende.summe?[[L("Prüfsumme","Checksum"),s.ende.summe]]:[]);
    return `<li class="${cls}"><details><summary>${head}</summary><dl class="lauf-dl">${rows.map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>${cont(s.nr).map(spurInhaltHtml).join("")}</details></li>`;}).join("");
}
const SPUR_WAS={nachricht:["Nachricht der Person","Message of the person"],antwort:["Antwort des Modells (Angabe des Modells, kein Nachweis)","Answer of the model (the model's own statement, no proof)"],angaben:["Angaben des Modells an das Werkzeug","What the model passed to the tool"],ergebnis:["Ergebnis, das das Modell bekam","Result the model received"],plan:["Plan, wie ihn die Person freigegeben hat","Plan as approved by the person"]};
const spurInhaltHtml=x=>`<div class="lauf-inhalt"><small>${esc(spurT(SPUR_WAS,x.was))}</small><div class="preview run-pre">${esc(x.text===null?L("Lässt sich nicht entschlüsseln.","Cannot be decrypted."):x.text)}</div></div>`;

/* ---------- live in the chat ---------- */
let spurLive=null;                // {lauf, zeilen, el}
function spurLiveStart(lauf){
  const el=document.createElement("details");el.className="lauf-live";el.dataset.lauf=lauf;el.innerHTML=`<summary></summary><ol class="lauf-liste"></ol>`;
  $("#chatLog").appendChild(el);const had=spurLive&&spurLive.vor||[];spurLive={lauf,zeilen:had.filter(z=>z.includes(`"lauf":"${lauf}"`)),el,vor:[]};spurLiveZeigen();
}
function spurLiveZeigen(){
  const v=spurLive;if(!v||!v.el)return;const r=spurLesen([{datei:"live",inhalt:v.zeilen.join("\n")}],true).laeufe.find(x=>x.lauf===v.lauf);if(!r)return;
  v.el.querySelector("summary").textContent=L("Laufspur: ","Run trace: ")+spurSteps(r.schritte.length)+", "+spurStand(r)[1];
  v.el.querySelector("ol").innerHTML=spurListe(r.schritte,false);
  v.el.querySelectorAll(".k-offen .lauf-txt").forEach(x=>{if(spurRun&&spurRun.lauf===r.lauf)x.lastChild.textContent=" "+L("läuft …","running …");});
}
function spurLiveEnde(){spurLiveZeigen();}
/* every line the app writes arrives here as well; a line of the team collection goes on from here, without contents */
window.__appSpur=z=>{
  z=str(z);if(!spurLive)spurLive={vor:[],zeilen:[]};
  if(spurLive.lauf&&z.includes(`"lauf":"${spurLive.lauf}"`)){spurLive.zeilen.push(z);spurLiveZeigen();}else{spurLive.vor.push(z);spurLive.vor=spurLive.vor.slice(-20);}
  /* the way of a workflow stays on this computer, also when the team collects the runs of the AI */
  if(z.includes('"weg":"ablauf-weg"'))wegLaeufe.add((/"lauf":"([^"]+)"/.exec(z)||[])[1]);
  if(spurTeamAn()&&!wegLaeufe.has((/"lauf":"([^"]+)"/.exec(z)||[])[1]))appPost({type:"audit",datei:"",zeile:z,teamDatei:`laeufe_${auditSafe(auditKonto()||auditWer())}-${new Date().toISOString().slice(0,7)}.jsonl`,nurTeam:true});
};
function spurTeamAn(){const t=typeof team==="function"?team():{};return t.role==="gestalten"?state.prefs.teamRuns===true:t.role==="nutzen"?teamVorgaben().laeufe_sammeln===true:false;}

/* ---------- Claude Desktop: from the log of the MCP server, grouped by breaks of 30 minutes ---------- */
function spurMcp(text){
  const out=[];let r=null,last=0;
  str(text).split("\n").forEach(z=>{let e;try{e=JSON.parse(z);}catch(x){return;}if(!e||!e.zeit||!e.werkzeug)return;
    const at=new Date(e.zeit).getTime();if(isNaN(at))return;
    if(!r||at-last>18e5||e.werkzeug==="verbunden"){r={lauf:"claude-"+e.zeit,zeit:new Date(at).toISOString(),mcp:true,start:null,ende:null,schritte:[],luecken:[]};out.push(r);}
    last=at;const treffer=Array.isArray(e.pruefung)?e.pruefung.map(str):[];
    r.schritte.push({nr:r.schritte.length+1,art:"mcp",von:"mcp",zu:0,zeit:new Date(at).toISOString(),titel:e.werkzeug==="verbunden"?L("Verbunden","Connected"):spurWerkzeug(e.werkzeug),
      text:(e.ok===false?L("nicht gelungen oder abgewiesen","failed or refused"):L("erledigt","done"))+(treffer.length?L(`. Eingangsprüfung: ${treffer.join(", ")}`,`. Input check: ${treffer.join(", ")}`):"")+".",klasse:e.ok===false||treffer.length?"warn":"ok",
      ende:{daten:Object.assign({werkzeug:str(e.werkzeug),ergebnis:e.ok===false?"fehler":"ok"},treffer.length?{treffer}:{},e.id?{ziel:str(e.id)}:{})}});});
  return out;
}

/* ---------- dialog ---------- */
let spurView={src:"ich",range:"30",q:"",lauf:"",data:null,inhalte:null,inhalteVon:""};
function spurTeamDateien(){
  const g={};((teamLive&&teamLive.laeufe)||[]).forEach(f=>{const m=/^laeufe_(.+)-(\d{4}-\d{2})\.jsonl$/.exec(f.datei);if(m)(g[m[1]]=g[m[1]]||[]).push({datei:m[2]+".jsonl",inhalt:f.inhalt});});return g;}
async function spurLaden(){
  const r=await spurHost({aktion:"lesen"});if(!r.ok)return false;
  const sp=spurLesen(r.dateien);sp.anker=spurAnkerPruefen(sp);sp.mcp=spurMcp(r.mcp);sp.inhalte=r.inhalte||{};
  const g=spurTeamDateien();sp.team=Object.keys(g).sort().map(p=>{const x=spurLesen(g[p],true);x.laeufe.forEach(l=>{l.person=p;});return Object.assign({person:p},x);});
  spurView.data=sp;return true;
}
function spurAuswahl(){
  const v=spurView,sp=v.data,from=v.range==="30"?Date.now()-30*864e5:v.range==="7"?Date.now()-7*864e5:0,q=normKey(v.q);
  const all=v.src==="team"?sp.team.flatMap(t=>t.laeufe):v.src==="claude"?sp.mcp:sp.laeufe;
  return all.filter(r=>new Date(r.zeit).getTime()>=from&&(!q||normKey([r.lauf,r.person||"",spurTitel(r),spurStand(r)[1]].concat(r.schritte.map(s=>{const t=spurSatz(s,r);return t.titel+" "+t.text;})).join(" ")).includes(q))).sort((a,b)=>a.zeit<b.zeit?1:-1);
}
function spurKopf(){
  const sp=spurView.data,box=(c,b,t)=>`<div class="audit-state ${c}"><b>${esc(b)}</b> ${esc(t)}</div>`;
  if(spurView.src==="claude")return box("note",L("Aus Claude Desktop","From Claude Desktop"),L("Hier stehen die Aufrufe von Rosettas Werkzeugen. Was Claude sonst tut (andere Erweiterungen, Websuche, der Wortlaut des Gesprächs), sieht Rosetta nicht.","These are the calls of Rosetta's tools. What else Claude does (other extensions, web search, the wording of the conversation) is not visible to Rosetta."));
  if(spurView.src==="team")return sp.team.map(t=>box(t.fehler.length?"bad":t.luecken?"note":"ok",t.person,t.fehler.length?L(`${t.fehler.length} Zeilen passen nicht zu ihrer Prüfsumme.`,`${t.fehler.length} lines do not match their checksum.`):spurRuns(t.laeufe.length)+L(", Zeilen unverändert",", lines unchanged")+(t.luecken?L(`. An ${t.luecken} Stellen wurde nicht gesammelt (z. B. Ordner nicht erreichbar).`,`. ${t.luecken} times nothing was collected (e.g. folder not reachable).`):"."))).join("");
  if(!sp.zeilen&&!sp.anker.length)return box("",L("Noch keine Läufe.","No runs yet."),L("Sobald du dem Chat eine Aufgabe gibst oder ein Ablauf die KI fragt, stehen die Schritte hier.","As soon as you give the chat a task or a workflow asks the AI, the steps appear here."));
  const f=sp.fehler[0],bad=f?(f.was==="gross"?L(`${f.datei} ist zu groß, um sie hier zu zeigen. Die Datei liegt im Datenordner unter laufspur.`,`${f.datei} is too large to show here. The file is in the data folder under laufspur.`):f.was==="kette"?L(`In ${f.datei}, Zeile ${f.zeile}, reißt die Kette. Davor fehlt oder ändert sich etwas.`,`In ${f.datei}, line ${f.zeile}, the chain breaks. Something before it is missing or changed.`):L(`In ${f.datei} passt Zeile ${f.zeile} nicht zu ihrer Prüfsumme.`,`In ${f.datei} line ${f.zeile} does not match its checksum.`)):sp.anker[0]||"";
  const gap=sp.laeufe.filter(r=>r.luecken.length).length,ab=sp.laeufe.filter(r=>spurStand(r)[0]==="offen"||r.schritte.some(s=>!s.ende&&spurStand(r)[0]!=="laeuft")).length;
  return bad?box("bad",L("Achtung","Warning"),bad):box(gap?"note":"ok",gap?L("Unverändert, aber nicht vollständig.","Unchanged but not complete."):L("Unverändert und vollständig.","Unchanged and complete."),spurRuns(sp.laeufe.length)+L(`, ${spurN(sp.zeilen)} Zeilen, lückenlos verkettet`,`, ${spurN(sp.zeilen)} lines, chained without gaps`)+(gap?L(`, bei ${gap===1?"einem Lauf":gap+" Läufen"} fehlt etwas`,`, something is missing in ${gap===1?"one run":gap+" runs"}`):"")+(ab?L(`, ${ab} mit abgebrochenen Schritten`,`, ${ab} with broken-off steps`):"")+".");
}
function spurDetail(r){
  if(!r)return `<p class="hint">${esc(L("Wähle links einen Lauf.","Pick a run on the left."))}</p>`;
  const d=(r.start||{}).daten||{},st=spurStand(r),inh=spurView.inhalteVon===r.lauf?spurView.inhalte:null;
  const kopf=r.mcp?"":`<p class="hint" style="margin:0">${esc([L("Lauf ","Run ")+r.lauf,d.modell?spurModell(d):"",d.ort==="cloud"?(d.weg==="chat"?(d.pseudonym?L("pseudonymisiert","pseudonymized"):L("nicht pseudonymisiert","not pseudonymized")):""):"",r.verankert==="ja"?L("Endwert signiert im Freigabe-Protokoll","final value signed in the approval log"):""].filter(Boolean).join(" · "))}</p>`;
  return `<div class="lauf-kopf"><b>${esc(spurTitel(r))}</b> <span>${esc(auditWhen(r))}${st[1]?" · "+esc(st[1]):""}</span></div>${kopf}`+
    r.luecken.map(x=>`<div class="audit-state bad">${esc(x)}</div>`).join("")+
    (inh?inh.filter(x=>x.schritt===0).map(spurInhaltHtml).join(""):"")+
    `<ol class="lauf-liste">${spurListe(r.schritte,true,inh,r)}</ol>`+
    (r.mcp?"":`<p class="hint">${esc(inh?(inh.length?L("Inhalte sind entschlüsselt und stehen in den aufgeklappten Schritten.","Contents are decrypted and appear in the opened steps."):L("Zu diesem Lauf sind keine Inhalte gespeichert.","No contents are stored for this run.")):L("Die Spur enthält keine Texte.","The trace holds no texts."))}${!inh&&spurView.src==="ich"&&(d.inhalte===true)?` <button class="link-btn" type="button" id="laufInhaltZeigen">${esc(L("Gespeicherte Inhalte zeigen","Show stored contents"))}</button>`:""}</p>`);
}
function spurRender(){
  const v=spurView,sp=v.data,t=typeof team==="function"?team():{},body=$("#laufBody");
  if(!sp){body.innerHTML=`<p class="hint">${esc(L("Die Spur lässt sich nicht lesen.","The trace cannot be read."))}</p>`;return;}
  const teamOk=t.role==="gestalten"&&sp.team.length>0;if((v.src==="team"&&!teamOk)||(v.src==="claude"&&!sp.mcp.length))v.src="ich";
  const list=spurAuswahl(),shown=list.slice(0,200);if(!shown.some(r=>r.lauf===v.lauf))v.lauf=shown.length?shown[0].lauf:"";
  const seg=[["ich",L("Rosetta","Rosetta")]].concat(sp.mcp.length?[["claude","Claude Desktop"]]:[],teamOk?[["team",L("Ganzes Team","Whole team")]]:[]);
  body.innerHTML=spurKopf()+`<div class="audit-bar">${seg.length>1?`<div class="seg" role="group">${seg.map(([k,n])=>`<button type="button" data-lauf-src="${k}" aria-pressed="${v.src===k}">${esc(n)}</button>`).join("")}</div>`:""}
    <select class="field" id="laufRange" aria-label="${esc(L("Zeitraum","Period"))}">${[["7",L("Letzte 7 Tage","Last 7 days")],["30",L("Letzte 30 Tage","Last 30 days")],["alle",L("Alles","Everything")]].map(([k,n])=>`<option value="${k}"${v.range===k?" selected":""}>${esc(n)}</option>`).join("")}</select>
    <input class="field" id="laufQ" type="search" placeholder="${esc(L("Suchen: Tool, Werkzeug, Laufnummer","Search: tool, tool call, run number"))}" value="${esc(v.q)}"></div>
    <div class="lauf-zwei"><div class="lauf-links" role="listbox" aria-label="${esc(L("Läufe","Runs"))}">${shown.map(r=>{const st=spurStand(r),f=r.schritte.filter(s=>s.art==="freigabe").length;
      return `<button type="button" role="option" aria-selected="${r.lauf===v.lauf}" class="lauf-zeile" data-lauf="${esc(r.lauf)}"><b>${esc(spurTitel(r))}</b><span>${esc(auditWhen(r))}${r.person?" · "+esc(r.person):""}</span><span>${esc(spurSteps(r.schritte.length)+(f?", "+spurX(f,"Freigabe","Freigaben","approval","approvals"):"")+(st[1]?", "+st[1]:""))}${r.luecken.length?" · "+esc(L("Lücke","gap")):""}</span></button>`;}).join("")||`<p class="hint">${esc(L("Keine Läufe im gewählten Zeitraum.","No runs in the chosen period."))}</p>`}
      ${list.length>shown.length?`<p class="hint">${esc(L(`Angezeigt: die neuesten 200 von ${list.length}. Der Export enthält alle.`,`Showing the newest 200 of ${list.length}. The export contains all.`))}</p>`:""}</div>
    <div class="lauf-rechts" id="laufDetail">${spurDetail(shown.find(r=>r.lauf===v.lauf))}</div></div>`;
  $("#laufMonate").value=String(state.prefs.spurMonate);
  $("#laufTeamRow").hidden=t.role!=="gestalten";$("#laufSammeln").checked=state.prefs.teamRuns===true;
  $("#laufMemberNote").hidden=!(t.role==="nutzen"&&spurTeamAn());
  const i=sp.inhalte;$("#laufInhalte").checked=i.an===true;$("#laufInhalte").disabled=!i.an&&(!i.moeglich||!hasCrypto());$("#laufInhalteNo").hidden=!$("#laufInhalte").disabled;
}
async function openRuns(lauf){
  spurView.q="";spurView.inhalte=null;spurView.inhalteVon="";if(lauf){spurView.lauf=lauf;spurView.src="ich";}
  if(!(await spurLaden())&&!spurView.data)spurView.data=null;spurRender();if(!$("#laufDlg").open)$("#laufDlg").showModal();
}

/* ---------- export ---------- */
function spurZeilenExport(list){return list.flatMap(r=>[{r,s:null}].concat(r.schritte.map(s=>({r,s}))));}
function spurCsv(list){
  const q=v=>{v=str(v);if(/^[=+\-@\t]/.test(v))v="'"+v;return /[;"\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;};
  const head=[L("Lauf","Run"),L("Schritt","Step"),L("Gehört zu","Belongs to"),L("Zeit","Time"),L("Person","Person"),L("Art","Kind"),L("Was","What"),L("Ergebnis","Result"),L("Modell","Model"),L("Ort","Place"),L("Website","Website"),L("Zeichen gesendet","Characters sent"),L("Zeichen im Ergebnis","Characters in the result"),L("Dauer (ms)","Duration (ms)"),L("Prüfung","Check"),L("Freigabe","Approval"),L("Quelle der Zeile","Source of the line"),L("Prüfsumme","Checksum")];
  return "\ufeff"+[head.join(";")].concat(spurZeilenExport(list).map(({r,s})=>{
    if(!s){const d=(r.start||{}).daten||{};return [r.lauf,"","",auditWhen(r),r.person||"",L("Lauf","Run"),spurTitel(r),(spurStand(r)[1]+(r.luecken.length?". "+r.luecken.join(" "):"")),d.modell||"",d.ort?spurWert(d.ort):"","","","","","","",r.mcp?spurVon({von:"mcp"}):spurVon({von:"app"}),r.ende?r.ende.summe:""].map(q).join(";");}
    const d=spurD(s),t=spurSatz(s,r);return [r.lauf,s.nr,s.zu||"",auditWhen(s),r.person||"",spurT(SPUR_ART,s.art),t.titel,t.text,d.modell||"",d.ort?spurWert(d.ort):"",d.seite||"",d.zeichen_gesendet??"",d.zeichen??"",d.dauer_ms??"",d.urteil?spurWert(d.urteil)+((d.treffer||[]).length?": "+d.treffer.join(", "):""):"",d.antwort?spurWert(d.antwort):d.freigabe===true?L("ja","yes"):"",spurVon(s),s.ende&&s.ende.summe||""].map(q).join(";");})).join("\r\n")+"\r\n";
}
function spurPdf(list,title,check){
  const pages=[];let ops=[],y=0;const cols=[[4,"Nr."],[9,L("Zeit","Time")],[10,L("Art","Kind")],[52,L("Was","What")],[60,L("Ergebnis","Result")],[13,L("Quelle","Source")]],lh=10.5;
  const neu=()=>{if(ops.length)pages.push(ops);ops=[];y=50;ops.push({f:"F2",s:13,x:40,y,t:title});y+=16;
    pdfWrap(`${L("Erstellt","Created")} ${fmtDate.format(new Date())} ${fmtTime.format(new Date())} · ${auditWer()} · ${check}`,150).forEach(l=>{ops.push({f:"F1",s:8.5,x:40,y,t:l});y+=11;});y+=8;};
  neu();
  list.forEach(r=>{const d=(r.start||{}).daten||{};if(y>500)neu();
    y+=6;ops.push({f:"F2",s:9.5,x:40,y,t:`${spurTitel(r)} · ${auditWhen(r)}${r.person?" · "+r.person:""} · ${spurStand(r)[1]||spurSteps(r.schritte.length)}`});y+=12;
    if(!r.mcp){ops.push({f:"F1",s:8,x:40,y,t:`${L("Lauf","Run")} ${r.lauf}${d.modell?" · "+spurModell(d):""}${r.ende?` · ${L("Prüfsumme","checksum")} ${r.ende.summe}`:""}`});y+=12;}
    r.luecken.forEach(x=>pdfWrap(L("Lücke: ","Gap: ")+x,150).forEach(l=>{ops.push({f:"F2",s:8,x:40,y,t:l});y+=lh;}));
    r.schritte.forEach(s=>{const t=spurSatz(s,r),cells=[String(s.nr),spurUhr(s.zeit),spurT(SPUR_ART,s.art),t.titel,t.text,s.von==="app"?"App":s.von==="oberflaeche"?L("Oberfläche","Interface"):"MCP"].map((v,i)=>pdfWrap(v,cols[i][0])),n=Math.max(...cells.map(c=>c.length));
      if(y+n*lh>560)neu();let x=40;cells.forEach((c,i)=>{c.forEach((v,j)=>ops.push({f:"F3",s:8,x,y:y+j*lh,t:v}));x+=cols[i][0]*4.8+4;});y+=n*lh+2;});});
  if(!list.length)ops.push({f:"F1",s:10,x:40,y,t:L("Keine Läufe im gewählten Zeitraum.","No runs in the chosen period.")});
  pages.push(ops);pages.forEach((p,i)=>p.push({f:"F1",s:8,x:40,y:580,t:`${L("Seite","Page")} ${i+1} / ${pages.length} · Rosetta ${COCKPIT_VERSION} · ${L("Ohne Inhalte. Angaben eines Modells sind kein Nachweis.","Without contents. Statements of a model are no proof.")}`}));
  return makePdf(pages,true);
}
$("#laufDlg").addEventListener("input",e=>{if(e.target.id!=="laufQ")return;spurView.q=e.target.value;clearTimeout(spurRender.t);spurRender.t=setTimeout(()=>{const pos=e.target.selectionStart;spurRender();const q=$("#laufQ");q.focus();try{q.setSelectionRange(pos,pos);}catch(x){}},200);});
$("#laufDlg").addEventListener("change",async e=>{const t=e.target;
  if(t.id==="laufRange"){spurView.range=t.value;spurRender();}
  if(t.id==="laufMonate"){const v=Number(t.value);if(!SPUR_MONATE.includes(v))return;const old=state.prefs.spurMonate;state.prefs.spurMonate=v;commit();
    audit("aufbewahrung",L("Laufspur der KI","Run trace of the AI"),L(`Aufbewahrung von ${old} auf ${v} Monate geändert.`,`Retention changed from ${old} to ${v} months.`));toast(L("Gespeichert. Ältere Monate löscht Rosetta beim nächsten Start.","Saved. Rosetta deletes older months at the next start."));}
  if(t.id==="laufSammeln"){
    if(t.checked&&!(await askConfirm(L("Laufspuren aller Personen im Team-Ordner sammeln?","Collect the run traces of everyone in the team folder?"),L("Damit wird sichtbar, wann wer mit der KI gearbeitet hat (ohne Inhalte). Gibt es einen Betriebsrat, muss er vorher zustimmen (§ 87 Abs. 1 Nr. 6 BetrVG). Alle im Team sehen einen Hinweis.","This shows who worked with the AI and when (without contents). If there is a works council, it has to agree first (in Germany § 87(1) no. 6 BetrVG). Everyone in the team sees a note."),L("Sammeln einschalten","Switch collection on")))){t.checked=false;return;}
    state.prefs.teamRuns=t.checked;commit();audit("einstellung",L("Team-Standard","Team standard"),t.checked?L("Laufspuren der KI im Team-Ordner sammeln: an (gilt nach dem nächsten Veröffentlichen).","Collect run traces of the AI in the team folder: on (applies after the next publish)."):L("Laufspuren der KI im Team-Ordner sammeln: aus (gilt nach dem nächsten Veröffentlichen).","Collect run traces of the AI in the team folder: off (applies after the next publish)."));
    toast(L("Gilt für alle, sobald du den Team-Standard das nächste Mal veröffentlichst.","Applies to everyone once you publish the team standard next time."));}
  if(t.id==="laufInhalte"){const an=t.checked;
    if(!(await askConfirm(an?L("Inhalte der KI-Läufe 30 Tage aufheben?","Keep the contents of the AI runs for 30 days?"):L("Inhalte nicht mehr aufheben?","No longer keep contents?"),
      an?L("Rosetta speichert dann, was du schreibst, was das Modell antwortet und was es in Tabs liest. Verschlüsselt, nur auf diesem Gerät. Darin können Kundendaten stehen. Ausschalten löscht alles sofort.","Rosetta then stores what you write, what the model answers and what it reads in tabs. Encrypted, on this computer only. It can contain customer data. Switching off deletes everything at once."):L("Alle gespeicherten Inhalte und der Schlüssel dazu werden sofort gelöscht. Die Spur ohne Inhalte bleibt.","All stored contents and their key are deleted at once. The trace without contents stays."),
      an?L("Aufheben","Keep them"):L("Ausschalten und löschen","Switch off and delete")))){t.checked=!an;return;}
    const r=await spurHost({aktion:"schalter",an});spurKey=null;
    if(!r.ok){t.checked=r.inhalte?r.inhalte.an===true:!an;toast(an?L("Der Schlüsselbund steht nicht zur Verfügung. Ohne ihn speichert Rosetta keine Inhalte.","The keychain is not available. Without it Rosetta stores no contents."):L("Nicht alle Inhalte ließen sich löschen. Bitte erneut versuchen.","Not all contents could be deleted. Please try again."));if(!r.inhalte)return;}
    spurInhaltAn=r.inhalte.an===true;spurView.inhalte=null;spurView.inhalteVon="";ui_chatPriv();
    audit("einstellung",L("Laufspur der KI","Run trace of the AI"),spurInhaltAn?L("Inhalte der KI-Läufe 30 Tage auf diesem Gerät aufheben: an.","Keep contents of the AI runs on this computer for 30 days: on."):L("Inhalte der KI-Läufe aufheben: aus. Gespeicherte Inhalte gelöscht.","Keep contents of the AI runs: off. Stored contents deleted."));
    await spurLaden();spurRender();}
});
$("#laufDlg").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const v=spurView;
  if(b.dataset.laufSrc){v.src=b.dataset.laufSrc;v.lauf="";spurRender();return;}
  if(b.dataset.lauf){v.lauf=b.dataset.lauf;v.inhalte=null;v.inhalteVon="";const top=$(".lauf-links").scrollTop;spurRender();$(".lauf-links").scrollTop=top;return;}
  if(b.id==="laufInhaltZeigen"){v.inhalte=await spurInhalteLesen(v.lauf);v.inhalteVon=v.lauf;spurRender();return;}
  if(b.id==="laufCsv"||b.id==="laufPdf"){if(!v.data)return;const list=spurAuswahl(),csv=b.id==="laufCsv",name=`${L("KI-Laeufe","AI-runs")}_${v.src==="team"?"Team_":v.src==="claude"?"Claude_":""}${iso(new Date())}.${csv?"csv":"pdf"}`;
    const el=document.createElement("div");el.innerHTML=spurKopf();const check=[...el.children].map(x=>x.textContent).join(" ");
    if(await downloadFile(name,csv?spurCsv(list):spurPdf(list,L("KI-Läufe in Rosetta","AI runs in Rosetta"),check),csv?"text/csv":"application/pdf"))audit("protokoll-export",L("KI-Läufe","AI runs"),L(`Als ${csv?"Tabelle (CSV)":"PDF"}, ${spurRuns(list.length)}, ohne Inhalte.`,`As ${csv?"table (CSV)":"PDF"}, ${spurRuns(list.length)}, without contents.`));}
});
$("#laufOpen").addEventListener("click",()=>{if($("#setDlg").open)$("#setDlg").close();openRuns();});
if($("#chatRuns"))$("#chatRuns").addEventListener("click",()=>openRuns(spurLive&&spurLive.lauf));
$("#auditRuns").addEventListener("click",()=>{$("#auditDlg").close();openRuns();});
["#laufOpen","#chatRuns","#auditRuns"].forEach(s=>{const el=$(s);if(el)el.hidden=!SPUR_APP;});
function ui_chatPriv(){const el=$("#chatPriv");if(el)el.textContent=spurInhaltAn?L("Wortlaut 30 Tage verschlüsselt auf diesem Gerät. Schritte in der Laufspur.","Wording kept encrypted on this computer for 30 days. Steps in the run trace."):L("Der Wortlaut wird nicht gespeichert, die Schritte stehen in der Laufspur.","The wording is not saved; the steps are in the run trace.");}
/* start: is the switch for contents on, and did the app delete months after the retention period? */
if(SPUR_APP){spurInhaltAn=(APPB_A.laufInhalte||{}).an===true;
  const weg=(APPB_A.laufspurGeloescht||[]).map(str).filter(n=>/^\d{4}-\d{2}\.jsonl$/.test(n));
  if(weg.length)setTimeout(()=>auditKeyReady.then(()=>audit("aufbewahrung-geloescht",L("Laufspur der KI","Run trace of the AI"),L(`Monate gelöscht, Aufbewahrung abgelaufen: ${weg.map(n=>n.slice(0,7)).join(", ")}.`,`Months deleted, retention has ended: ${weg.map(n=>n.slice(0,7)).join(", ")}.`),{dateien:weg})),1600);}
ui_chatPriv();
