/* ===== Start: eine Frage am Anfang, Onboarding mit 5 Fragen, Startpakete =====
   Prinzipien (Roadmap): Eine Frage am Anfang. Nutzen in 5 Minuten. Niemand startet mit einer leeren Seite.
   Daten: state.prefs.onb (einstellungen/start.json in der App). Pakete legen nur Abläufe, Standards und Tools an,
   die es noch nicht gibt; nichts wird überschrieben. */
function normOnb(o){o=o&&typeof o==="object"?o:{};
  return {done:o.done===true,use:["allein","team","beitreten"].includes(o.use)?o.use:"",area:ONB_AREAS.some(a=>a.id===o.area)?o.area:"",
    packs:(Array.isArray(o.packs)?o.packs:[]).map(String).filter(id=>PACKS.some(p=>p.id===id)),firstFlow:str(o.firstFlow),guided:o.guided===true};}
function onbToJson(o){return JSON.stringify({erledigt:!!o.done,nutzung:o.use,bereich:o.area,pakete:o.packs,erster_ablauf:o.firstFlow||undefined,gefuehrt:o.guided||undefined,
  hinweis:"Antworten aus der Einrichtung beim ersten Start. Wird von Rosetta geschrieben; „Einrichtung wiederholen“ findest du unter „Was möchtest du tun?“."},null,2)+"\n";}
function onbFromJson(o){return o?normOnb({done:o.erledigt===true,use:o.nutzung,area:o.bereich,packs:o.pakete,firstFlow:o.erster_ablauf,guided:o.gefuehrt===true}):null;}
function onb(){if(!state.prefs.onb||typeof state.prefs.onb!=="object")state.prefs.onb=normOnb(null);return state.prefs.onb;}

/* ---------- packs ---------- */
function toolFromCatalog(c){return {id:c.id,name:c.name,color:c.color,web:c.web||"",app:c.app||"",note:"",pages:[],purpose:c.purpose||"",owner:"",keywords:(c.keywords||[]).slice(),rules:[]};}
/* English starter packs: the German pack data is translated when it is installed (field names stay consistent in {{…}}).
   {{Datum:…}} and {{Mein Name}} are fixed Rosetta fields and keep their names. */
const PACK_TEXT_KEYS=new Set(["title","hint","desc","when","rules","text","name","options","items","result","subject","to","pattern","label","purpose","group","values","words","fileName"]);
function packEn(v,key,force){
  const L=window.ROSETTA_PACKS_EN;if(!L||(!force&&(!window.RosettaI18n||RosettaI18n.lang!=="en")))return v;
  if(Array.isArray(v)){if(key==="keywords")return [...new Set([...v,...v.map(w=>L.keywords[w]).filter(Boolean)])];return v.map(x=>packEn(x,key,force));}
  if(v&&typeof v==="object"){const o={};for(const [k,x] of Object.entries(v))o[k]=packEn(x,k,force);return o;}
  /* a rule check names a field of the flow: it must follow the translated field name, or Rosetta could not evaluate it */
  if(typeof v==="string"&&key==="field")return L.fields[v]||v;
  if(typeof v!=="string"||!PACK_TEXT_KEYS.has(key))return v;
  if(L.text[v])return L.text[v];
  return v.replace(/\{\{([^}:=]+)([:=][^}]*)?\}\}/g,(m,n,rest)=>L.fields[n]?"{{"+L.fields[n]+(rest||"")+"}}":m);
}
function addTools(ids){let n=0;ids.forEach(id=>{if(toolById(id))return;const c=TOOL_CATALOG.find(x=>x.id===id);if(c){state.tools.push(toolFromCatalog(packEn(c)));n++;}});return n;}
/* the rules of a pack standard as shipped now, in both languages: tells "the pack has a newer version" from "the language was switched" */
function packStdNow(id){
  for(const p of PACKS){const s=p.standards.find(x=>x.id===id);if(!s)continue;
    const de=normStandards([clone(s)])[0],en=normStandards([packEn(clone(s),undefined,true)])[0];
    return {pack:p,de,en,stamps:[ruleStamp(de.rules),ruleStamp(en.rules)],now:isEn()?en:de};}
  return null;
}
/* compliance packs (law set) are marked, so nobody takes them for a department pack */
const packBadge=p=>p.law?`<span class="badge-kind auto">Compliance-Paket</span>`:"";
function installPack(id){
  const p=PACKS.find(x=>x.id===id);if(!p)return {flows:0,standards:0};
  const haveF=new Set((state.flows||[]).map(f=>f.id)),haveS=new Set((state.standards||[]).map(s=>s.id));let nf=0,ns=0;
  p.flows.forEach(f=>{if(haveF.has(f.id))return;const fl=normFlow(Object.assign({origin:"beispiel"},packEn(clone(f))));
    /* steps point to tools only if this Rosetta knows them */
    fl.steps.forEach(s=>{if(s.toolId&&!toolById(s.toolId))s.toolId="";if(s.toolRules&&!toolById(s.toolRules))s.toolRules="";});
    state.flows.push(fl);nf++;});
  p.standards.forEach(s=>{if(haveS.has(s.id))return;const x=normStandards([packEn(clone(s))]);if(x.length){x[0].id=s.id;
      /* references name the regulation the way the person reads it (DSGVO / GDPR); the coverage view knows both */
      if(isEn())x[0].refs.forEach(r=>{const c=REF_LAWS.find(l=>l.law===r.law);if(c)r.law=c.en;});
      /* Lebende Regeln: the pack version the rules came from, valid from today, first review in a year */
      x[0].packStamp=ruleStamp(x[0].rules);x[0].validFrom=iso(new Date());x[0].review=dayPlusMonths(x[0].validFrom,REVIEW_MONTHS);
      state.standards.push(x[0]);ns++;}});
  const o=onb();if(!o.packs.includes(id))o.packs.push(id);
  if(nf||ns)audit("ablauf-freigegeben",packEn(clone(p)).title||p.title||id,L(`Startpaket übernommen: ${nf} ${nf===1?"Ablauf":"Abläufe"} und ${ns} ${ns===1?"Standard":"Standards"} als freigegeben angelegt.`,`Starter pack added: ${nf} ${nf===1?"workflow":"workflows"} and ${ns} ${ns===1?"standard":"standards"} created as approved.`),{paket:id});
  return {flows:nf,standards:ns};
}

/* ---------- Datenhoheit: wo die Daten liegen und ob ein Cloud-Dienst den Ordner abgleicht ----------
   Rosetta sendet nichts. Liegt der Datenordner aber in OneDrive, iCloud, Dropbox & Co., kopiert dieser Dienst ihn in die Cloud.
   Die App nennt den Dienst (boot.datenordner); ältere Apps und der Browser liefern nur den Pfad, dann helfen die Ordnernamen. */
const SYNC_HINTS=[[/onedrive/i,"OneDrive"],[/mobile documents|icloud/i,"iCloud"],[/dropbox/i,"Dropbox"],[/nextcloud/i,"Nextcloud"],[/owncloud/i,"ownCloud"],
  [/google ?drive|my drive|meine ablage/i,"Google Drive"],[/pcloud/i,"pCloud"],[/seafile/i,"Seafile"]];
function dataHome(){
  const b=window.__COCKPIT_APP||{},d=b.datenordner&&typeof b.datenordner==="object"?b.datenordner:null;
  const path=str(d?d.pfad:b.dataDir);
  let sync=d?str(d.abgleich):"";
  if(!d&&path){const h=SYNC_HINTS.find(([re])=>path.split(/[\\/]/).some(x=>re.test(x)));sync=h?h[1]:"";}
  return {path,sync,canMove:!!d&&APP,suggest:d?str(d.vorschlag):"",old:d&&d.alt?str(d.alt):"",oldSync:d&&d.alt_abgleich?str(d.alt_abgleich):""};
}
function syncOpen(){const h=dataHome();return !!h.sync&&state.prefs.syncOk!==h.sync;}
function dataHomeHtml(){
  const h=dataHome();
  if(h.old)return `<section class="team-card news trust-card" role="status"><div><b>Umzug fertig: Deine Daten liegen jetzt lokal.</b><p>Neuer Ordner: „${esc(h.path)}“. Der alte Ordner liegt noch ${h.oldSync?`in ${esc(h.oldSync)}`:"an seinem Platz"}: „${esc(h.old)}“.</p></div>
    <div class="team-acts"><button class="btn primary" type="button" data-home="oldRemove">Alten Ordner löschen</button><button class="btn" type="button" data-home="oldKeep">Behalten</button></div></section>`;
  if(!syncOpen())return "";
  return `<section class="team-card warn trust-card" role="status"><div><b>Dein Datenordner wird mit ${esc(h.sync)} abgeglichen.</b><p>Rosetta sendet nichts. ${esc(h.sync)} kopiert diesen Ordner aber automatisch in die Cloud: „${esc(h.path)}“.</p>
    ${h.canMove?`<p>Rosetta kopiert alles nach „${esc(h.suggest)}“, prüft jede Datei und fragt erst danach, ob der alte Ordner weg soll.</p>`:`<p>Wähle einen Datenordner außerhalb von ${esc(h.sync)}, zum Beispiel im Menü unter „Datenordner wählen …“.</p>`}</div>
    <div class="team-acts">${h.canMove?`<button class="btn primary" type="button" data-home="move">In lokalen Ordner umziehen</button>`:""}<button class="btn" type="button" data-home="keep">So lassen, ${esc(h.sync)} ist bei uns freigegeben</button></div></section>`;
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-home]");if(!b)return;
  const h=dataHome(),act=b.dataset.home,obj=L("Datenordner","Data folder");
  if(act==="move"){audit("einstellung",obj,L(`Umzug aus ${h.sync} in einen lokalen Ordner gewählt.`,`Chose to move out of ${h.sync} into a local folder.`));
    b.disabled=true;toast("Rosetta zieht um und prüft jede Datei …");try{await auditQueue;}catch(err){}appPost({type:"dataMove"});}
  else if(act==="keep"){state.prefs.syncOk=h.sync;audit("einstellung",obj,L(`Abgleich mit ${h.sync} bewusst beibehalten.`,`Kept the sync with ${h.sync} on purpose.`));commit();}
  else if(act==="oldRemove"){audit("einstellung",obj,L("Alten Datenordner zum Löschen freigegeben.","Approved deleting the old data folder."));try{await auditQueue;}catch(err){}appPost({type:"dataOldRemove"});}
  else if(act==="oldKeep"){audit("einstellung",obj,L("Alten Datenordner behalten.","Kept the old data folder."));try{await auditQueue;}catch(err){}appPost({type:"dataOldKeep"});}
});

/* ---------- area "start" ---------- */
let startQuery="";
function startFlows(){
  const act=(state.flows||[]).filter(f=>f.status!=="entwurf");
  const pk=new Set(onb().packs.flatMap(id=>((PACKS.find(p=>p.id===id)||{}).flows||[]).map(f=>f.id)));
  return act.slice().sort((a,b)=>(b.usedAt||0)-(a.usedAt||0)||(pk.has(b.id)-pk.has(a.id))||a.title.localeCompare(b.title,"de")).slice(0,6);
}
function renderStart(){
  const el=$("#startArea");if(!el)return;
  {const w=$("#work");if(w)w.classList.toggle("onb",area==="start"&&!onb().done);}
  if(area!=="start"){el.hidden=true;return;}
  el.hidden=false;
  if(!onb().done){renderOnboarding(el);return;}
  if(el.dataset.view!=="home"){el.dataset.view="home";
    el.innerHTML=`<div class="start-hero"><h2 class="start-q">Was möchtest du tun?</h2>
      <div class="start-ask"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="startInput" class="field" type="search" autocomplete="off" placeholder="z. B. Angebot schreiben, Rechnung prüfen, Datei ablegen" aria-label="Was möchtest du tun?"></div>
      <ul class="start-hits" id="startHits" role="listbox" aria-label="Vorschläge"></ul></div>
      <div id="startBody"></div>`;
    $("#startInput").addEventListener("input",e=>{startQuery=e.target.value;renderStartHits();});
    $("#startInput").addEventListener("keydown",e=>{if(e.key==="Enter"){const f=$("#startHits [data-hit]");if(f)f.click();}else if(e.key==="Escape"){e.target.value="";startQuery="";renderStartHits();}});
  }
  $("#startInput").value=startQuery;renderStartHits();
  const flows=startFlows(),open=(state.tasks||[]).filter(t=>!t.done&&t.week<=todayKey()).length,teamHtml=typeof teamStartHtml==="function"?teamStartHtml():"";
  $("#startBody").innerHTML=dataHomeHtml()+teamHtml+
    (flows.length?`<div class="tgroup"><h3 class="tgroup-h">Deine Abläufe</h3><div class="fgrid">${flows.map(flowCard).join("")}</div>
      <p class="hint"><button class="link-btn" type="button" data-area="flow">Alle ${(state.flows||[]).length} Abläufe</button></p></div>`
      :`<div class="empty-big"><strong>Noch keine Abläufe</strong>Hol dir ein Startpaket für deinen Bereich, dann hast du sofort fertige Abläufe und Regeln.<div class="ser-actions"><button class="btn primary" type="button" data-start-act="packs">Startpaket wählen</button></div></div>`)+
    `<div class="start-row">
      <button class="start-tile" type="button" data-area="todo"><b>${open}</b><span>offene Aufgabe${open===1?"":"n"} diese Woche</span></button>
      <button class="start-tile" type="button" data-area="std"><b>${allStandards(state).length}</b><span>Standards, die für dich gelten</span></button>
      <button class="start-tile" type="button" data-start-act="audit"><b>✓</b><span>Freigabe-Protokoll: wer hat was freigegeben</span></button>
      <button class="start-tile" type="button" data-start-act="packs"><b>+</b><span>Startpaket hinzufügen</span></button>
      ${PROBE_SWITCH?`<button class="start-tile" type="button" data-start-act="probe"><b>▶</b><span>Probelauf: so arbeitet Rosetta</span></button>`:""}
      ${typeof APP_TEAM!=="undefined"&&APP_TEAM?`<button class="start-tile" type="button" data-start-act="team"><b>${team().role?"✓":"Team"}</b><span>${team().role==="gestalten"?"Team-Standard veröffentlichen":team().role==="nutzen"?"Dein Team-Standard":"Mit dem Team teilen"}</span></button>`:""}
    </div>`;
  if(window.RosettaFx&&RosettaFx.stagger)RosettaFx.stagger("#startBody .fcard,#startBody .start-tile");
}
function renderStartHits(){
  const ul=$("#startHits");if(!ul)return;
  if(!startQuery.trim()){ul.innerHTML="";ul.hidden=true;return;}
  const items=buildPalette(startQuery.trim()).slice(0,8);ul.hidden=false;
  ul.innerHTML=items.length?items.map((it,i)=>`<li><button type="button" class="pal-item" data-hit="${i}" style="${it.t?toolStyle(it.t):"--c:var(--line-strong);--mono-ink:var(--ink)"}"><span class="mono" aria-hidden="true">${esc(it.t?monoText(it.t.name):"→")}</span><span class="t"><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span><span class="kind">${esc(it.kind)}</span></button></li>`).join("")
    :`<li class="pal-empty">Dazu gibt es noch nichts. <button class="link-btn" type="button" data-start-act="newflow">Ablauf „${esc(startQuery.trim())}“ anlegen</button></li>`;
  ul._items=items;
}
$("#startArea")&&$("#startArea").addEventListener("click",e=>{
  const h=e.target.closest("[data-hit]");if(h){const it=($("#startHits")._items||[])[Number(h.dataset.hit)];if(it){startQuery="";it.act();}return;}
  const a=e.target.closest("[data-start-act]");if(!a)return;
  if(a.dataset.startAct==="packs")openPacks();
  if(a.dataset.startAct==="probe")openProbes();
  if(a.dataset.startAct==="team")openTeamBox();
  if(a.dataset.startAct==="audit"&&typeof openAudit==="function")openAudit();
  if(a.dataset.startAct==="newflow"){const t=startQuery.trim();startQuery="";openFlowDlg(null,{title:t.charAt(0).toUpperCase()+t.slice(1)});}
});

/* ---------- "Mehr": Vorlagen, Prompts, Protokolle sind da, aber nicht im Weg ---------- */
const MORE_AREAS={todo:"Aufgaben",prompt:"Prompts",notes:"Notizen",inv:"Inventar",wis:"Wissen"};
function renderMore(){
  const b=$("#moreBtn");if(!b)return;const inMore=!!MORE_AREAS[area];
  b.setAttribute("aria-selected",String(inMore));b.firstChild.textContent=inMore?MORE_AREAS[area]+" ":"Mehr ";
  if(typeof applySimple==="function")applySimple();
}
$("#moreBtn")&&$("#moreBtn").addEventListener("click",e=>{e.stopPropagation();const m=$("#moreMenu");m.hidden=!m.hidden;$("#moreBtn").setAttribute("aria-expanded",String(!m.hidden));});
document.addEventListener("click",e=>{const m=$("#moreMenu");if(m&&!m.hidden&&!e.target.closest("#moreMenu")){m.hidden=true;$("#moreBtn").setAttribute("aria-expanded","false");}});

/* ---------- Onboarding: 5 Fragen, alles überspringbar ---------- */
let onbStep=0,onbAns=null;
function onbStart(){onbStep=0;onbAns={use:onb().use||"",area:onb().area||"",tools:new Set(state.tools.map(t=>t.id)),packs:new Set(["ki"]),ai:state.prefs.ai.on?(state.prefs.ai.chatCloud?"claude":"lokal"):"aus"};}
const ONB_STEPS=5;
function onbNav(next,label){return `<div class="onb-nav">${onbStep>0?`<button class="btn" type="button" data-onb="back">Zurück</button>`:""}<span class="spacer"></span>
  <button class="link-btn" type="button" data-onb="skip">Überspringen</button>${next?`<button class="btn primary" type="button" data-onb="next">${label||"Weiter"}</button>`:""}</div>`;}
function onbChoice(name,val,label,hint,sel){return `<button type="button" class="onb-choice" data-onb-pick="${name}" data-val="${esc(val)}" aria-pressed="${!!sel}"><b>${esc(label)}</b>${hint?`<small>${esc(hint)}</small>`:""}</button>`;}
/* the first screen says what matters most to careful people: where the data stays and what Rosetta never does */
function trustHtml(){
  const h=dataHome();
  return `<div class="seg onb-lang" data-no-i18n><button type="button" data-onb-lang="de" aria-pressed="${!window.RosettaI18n||RosettaI18n.lang==="de"}">Deutsch</button><button type="button" data-onb-lang="en" aria-pressed="${!!window.RosettaI18n&&RosettaI18n.lang==="en"}">English</button></div>
    <div class="onb-hero"><img alt="" src="${esc((document.querySelector(".brand .logo img")||{}).src||"")}"><h2>Willkommen bei Rosetta</h2></div>
    <p class="onb-lead">Rosetta führt dich Schritt für Schritt durch wiederkehrende Aufgaben und achtet dabei auf eure Regeln. Vorher das Wichtigste:</p>
    <ol class="trust-list">
      <li><b>Deine Daten bleiben auf diesem Rechner.</b><span>Alles liegt als lesbare Dateien in deinem Datenordner${h.path?`: „${esc(h.path)}“`:""}. Es gibt kein Konto und keinen Rosetta-Server.</span></li>
      <li><b>Rosetta sendet nichts ohne dein OK.</b><span>Keine Werbung, keine Nutzungsstatistik, nichts wird aus dem Internet nachgeladen. Eine KI bleibt aus, bis du sie selbst einschaltest.</span></li>
      <li><b>Jede Freigabe wird nachvollziehbar festgehalten.</b><span>Im Freigabe-Protokoll steht, wer wann was freigegeben hat, ohne Inhalte. Es bleibt bei dir.</span></li>
    </ol>
    ${dataHomeHtml()}
    <details class="onb-more"><summary>Was genau passiert mit meinen Daten?</summary>
      <p>Öffnest du ein Tool wie Outlook oder HubSpot, gehen deine Eingaben dort an dieses Tool, so wie im Browser auch. Rosetta selbst liest dabei nicht mit.</p>
      <p>Arbeitet ihr im Team, liegen im gemeinsamen Ordner nur Regeln, Abläufe und Vorlagen. Deine Aufgaben, Notizen, Eingaben und Angaben bleiben immer bei dir.</p>
      <p>Schaltest du später eine KI ein, geht nur das an sie, was du in dem Moment freigibst. Namen und Kontaktdaten werden vorher ersetzt. Deinstallierst du Rosetta, bleiben deine Daten im Datenordner erhalten.</p>
    </details>
    ${PROBE_SWITCH?`<h3 class="probe-h">Erst ausprobieren?</h3><p class="onb-lead">Ein Probelauf zeigt in einer Minute, wie Rosetta bei der Arbeit auf eure Regeln achtet und was als Nachweis bleibt. Nichts wird gespeichert oder gesendet.</p>${probeCardsHtml()}`:""}
    <div class="onb-nav"><span class="spacer"></span><button class="btn primary" type="button" data-onb="trusted">Verstanden, weiter</button></div>`;
}
function renderOnboarding(el){
  el.dataset.view="onb";if(!onbAns)onbStart();const a=onbAns;
  if(!a.trusted){el.innerHTML=`<div class="onb">${trustHtml()}</div>`;return;}
  const dots=Array.from({length:ONB_STEPS},(_,i)=>`<span class="${i<onbStep?"done":i===onbStep?"cur":""}"></span>`).join("");
  let body="";
  if(onbStep===0)body=`<div class="seg onb-lang" data-no-i18n><button type="button" data-onb-lang="de" aria-pressed="${!window.RosettaI18n||RosettaI18n.lang==="de"}">Deutsch</button><button type="button" data-onb-lang="en" aria-pressed="${!!window.RosettaI18n&&RosettaI18n.lang==="en"}">English</button></div><p class="onb-lead">Fünf kurze Fragen, dann ist Rosetta für dich eingerichtet. Alles lässt sich später ändern.</p>
    <h3>Wie nutzt du Rosetta?</h3><div class="onb-grid">${onbChoice("use","allein","Allein","Ich richte mir meinen Arbeitsplatz ein",a.use==="allein")}
    ${onbChoice("use","team","Ich richte es für mein Team ein","Ich lege den Standard fest, den andere nutzen",a.use==="team")}
    ${onbChoice("use","beitreten","Mein Team nutzt es schon","Den Team-Standard übernehmen, fertig",a.use==="beitreten")}</div>`+onbNav(!!a.use);
  else if(onbStep===1)body=`<h3>In welchem Bereich arbeitest du?</h3><div class="onb-grid">${ONB_AREAS.map(x=>onbChoice("area",x.id,x.label,x.hint,a.area===x.id)).join("")}</div>`+onbNav(!!a.area);
  else if(onbStep===2){const groups=[...new Set(TOOL_CATALOG.map(c=>c.group))];
    body=`<h3>Welche Tools nutzt ihr?</h3><p class="onb-lead">Anklicken genügt, die Adressen sind schon eingetragen.</p>`+groups.map(g=>`<div class="onb-group"><span class="onb-gh">${esc(g)}</span><div class="onb-tools">${TOOL_CATALOG.filter(c=>c.group===g).map(c=>`<button type="button" class="onb-tool" data-onb-tool="${esc(c.id)}" aria-pressed="${a.tools.has(c.id)}" style="--c:${esc(c.color)}"><span class="mono" aria-hidden="true">${esc(monoText(c.name))}</span>${esc(c.name)}</button>`).join("")}</div></div>`).join("")+onbNav(true);}
  else if(onbStep===3){const rec=PACKS.filter(p=>p.area===a.area||!p.area),other=PACKS.filter(p=>!rec.includes(p));
    const card=p=>`<button type="button" class="onb-pack" data-onb-pack="${esc(p.id)}" aria-pressed="${a.packs.has(p.id)}">${packBadge(p)}<b>${esc(p.title)}</b><small>${esc(p.hint)}</small><span class="onb-pack-n">${p.flows.length} Abläufe · ${p.standards.length} Standard${p.standards.length===1?"":"s"}</span></button>`;
    body=`<h3>Startpaket wählen</h3><p class="onb-lead">Fertige Abläufe und Regeln für deinen Bereich. Du kannst sie danach anpassen.</p><div class="onb-grid">${rec.map(card).join("")}</div>
      <details class="onb-more"><summary>Weitere Bereiche</summary><div class="onb-grid">${other.map(card).join("")}</div></details>`+onbNav(true);}
  else if(onbStep===4)body=`<h3>Soll Rosetta eine KI nutzen?</h3><p class="onb-lead">Ohne KI funktioniert alles genauso. Freigeben, Absenden und Löschen macht immer ein Mensch.</p><div class="onb-grid">
    ${onbChoice("ai","aus","Aus","Kein KI-Zugriff. Später jederzeit einschaltbar.",a.ai==="aus")}
    ${onbChoice("ai","lokal","Lokal auf diesem Rechner","Ein KI-Programm, das auf diesem Rechner läuft (z. B. Ollama). Nichts verlässt den Rechner.",a.ai==="lokal")}
    ${onbChoice("ai","claude","Claude von Anthropic","Senden nur nach deiner Freigabe, Namen und Kontaktdaten werden vorher ersetzt. Die Einrichtung erklärt dir Schritt für Schritt, was du brauchst.",a.ai==="claude")}</div>`+onbNav(true,"Fertig einrichten");
  el.innerHTML=`<div class="onb"><div class="onb-dots" aria-label="Frage ${onbStep+1} von ${ONB_STEPS}">${dots}</div>${body}</div>`;
  if(window.RosettaFx&&RosettaFx.stagger)RosettaFx.stagger("#startArea .onb-choice,#startArea .onb-tool,#startArea .onb-pack");
}
function onbFinish(skip){
  const o=onb(),a=onbAns||{};
  if(!skip){
    o.use=a.use||"allein";o.area=a.area||"";
    const nt=addTools([...a.tools]);
    let nf=0,ns=0;[...a.packs].forEach(id=>{const r=installPack(id);nf+=r.flows;ns+=r.standards;});
    if(a.ai==="lokal"){state.prefs.ai.on=true;state.prefs.ai.chatCloud=false;}
    else if(a.ai==="claude"){state.prefs.ai.on=true;}
    else state.prefs.ai.on=false;
    const pk=PACKS.find(p=>p.area===o.area&&a.packs.has(p.id))||PACKS.find(p=>a.packs.has(p.id));
    o.firstFlow=pk&&pk.flows[0]?pk.flows[0].id:"";
    toast(`Eingerichtet: ${nf} Abläufe, ${ns} Standards${nt?`, ${nt} Tools`:""}`);
  }
  o.done=true;onbAns=null;$("#startArea").dataset.view="";
  commit();
  if(!skip&&o.use==="beitreten"&&typeof teamJoin==="function"){teamJoin();return;}
  if(!skip&&o.use==="team"&&typeof teamSetupHint==="function")teamSetupHint();
  /* one guided first flow, no tour with 12 bubbles */
  if(!skip&&o.firstFlow&&flowById(o.firstFlow)&&!o.guided){o.guided=true;persist();setTimeout(()=>{toast("Probier deinen ersten Ablauf: Felder ausfüllen, dann Schritt für Schritt.");openRun(o.firstFlow);},500);}
}
$("#startArea")&&$("#startArea").addEventListener("click",e=>{
  if(onb().done&&!onbAns)return;const a=onbAns;if(!a)return;
  const lg=e.target.closest("[data-onb-lang]");
  if(lg&&window.RosettaI18n){state.prefs.lang=lg.dataset.onbLang;commit();RosettaI18n.set(lg.dataset.onbLang);return;}
  const p=e.target.closest("[data-onb-pick]");
  if(p){a[p.dataset.onbPick]=p.dataset.val;if(p.dataset.onbPick==="area"){a.packs=new Set(["ki",...PACKS.filter(x=>x.area===p.dataset.val).map(x=>x.id)]);(ONB_TOOL_HINTS[p.dataset.val]||[]).forEach(id=>a.tools.add(id));}
    if(p.dataset.onbPick==="use"&&p.dataset.val==="beitreten"){onbStep=4;}
    else onbStep=Math.min(onbStep+1,ONB_STEPS-1);
    if(p.dataset.onbPick==="ai"){onbFinish(false);return;}
    renderStart();return;}
  const t=e.target.closest("[data-onb-tool]");if(t){const id=t.dataset.onbTool;a.tools.has(id)?a.tools.delete(id):a.tools.add(id);t.setAttribute("aria-pressed",String(a.tools.has(id)));return;}
  const k=e.target.closest("[data-onb-pack]");if(k){const id=k.dataset.onbPack;a.packs.has(id)?a.packs.delete(id):a.packs.add(id);k.setAttribute("aria-pressed",String(a.packs.has(id)));return;}
  const n=e.target.closest("[data-onb]");if(!n)return;
  if(n.dataset.onb==="trusted"){a.trusted=true;renderStart();return;}
  if(n.dataset.onb==="back"){onbStep=a.use==="beitreten"&&onbStep===4?0:Math.max(0,onbStep-1);renderStart();}
  else if(n.dataset.onb==="next"){if(onbStep>=ONB_STEPS-1)onbFinish(false);else{onbStep++;renderStart();}}
  else if(n.dataset.onb==="skip")onbFinish(true);
});
function onbRestart(){const o=onb();o.done=false;onbStart();area="start";$("#startArea").dataset.view="";render();}

/* ---------- Startpakete später hinzufügen (klappt unter dem Inhalt auf, kein Fenster) ---------- */
function openPacks(){
  area="start";render();const body=$("#startBody");if(!body)return;
  const card=p=>{const inst=onb().packs.includes(p.id)&&p.flows.every(f=>flowById(f.id));return `<article class="onb-pack static">${packBadge(p)}<b>${esc(p.title)}</b><small>${esc(p.hint)}</small><span class="onb-pack-n">${p.flows.length} Abläufe · ${p.standards.length} Standard${p.standards.length===1?"":"s"}</span>
    ${inst?`<span class="badge-kind">Eingespielt</span>`:`<button class="btn small primary" type="button" data-pack-add="${esc(p.id)}">Hinzufügen</button>`}</article>`;};
  body.insertAdjacentHTML("afterbegin",`<section class="pack-box" id="packBox"><div class="col-head"><b>Startpakete</b><button class="btn small" type="button" data-pack-close>Schließen</button></div><div class="onb-grid">${PACKS.map(card).join("")}</div></section>`);
  $("#packBox").scrollIntoView({block:"nearest",behavior:"smooth"});
}
document.addEventListener("click",e=>{
  const add=e.target.closest("[data-pack-add]");if(add){const r=installPack(add.dataset.packAdd);commit();toast(r.flows||r.standards?`Hinzugefügt: ${r.flows} Abläufe, ${r.standards} Standards`:"Schon alles da");openPacks();return;}
  if(e.target.closest("[data-pack-close]")){const b=$("#packBox");if(b)b.remove();}
});
