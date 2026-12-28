/* ===== Rosetta screens: tab "Abläufe" with Wegweiser, running a flow, building a flow, tool standards ===== */
const flowById=id=>(state.flows||[]).find(f=>f.id===id);
const ICON_PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>';
const ICON_EDIT='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
function toolChips(ids){return ids.map(id=>{const t=toolById(id);return t?`<span class="mono mini" style="${toolStyle(t)}" title="${esc(t.name)}" aria-label="${esc(t.name)}">${esc(monoText(t.name))}</span>`:"";}).join("");}
function flowCard(f){
  const ids=flowTools(state,f),n=f.steps.length,draft=f.status==="entwurf",issues=flowIssues(state,f).length;
  return `<article class="fcard${draft?" draft":""}">
    <button class="fcard-main" type="button" data-flow-${draft?"edit":"run"}="${esc(f.id)}">
      <b>${esc(f.title)}</b>
      ${f.desc?`<span class="fcard-desc">${esc(f.desc)}</span>`:""}
      <span class="fcard-sub"><span class="tool-chips">${toolChips(ids)}</span><span>${n} Schritt${n===1?"":"e"}</span>${attCount("ablauf",f.id)}${f.ohneKlick&&!draft?`<span class="badge-kind auto" title="Darf ohne Klick laufen">ohne Klick</span>`:""}${f.team?`<span class="badge-kind team">Team</span>`:draft?`<span class="badge-kind ki">Vorschlag der KI</span>`:f.origin==="beispiel"?`<span class="badge-kind">Beispiel</span>`:""}${issues?`<span class="badge-kind warn">${issues} Hinweis${issues===1?"":"e"}</span>`:""}</span>
    </button>
    <div class="fcard-acts">
      ${draft?`<button class="btn small primary" type="button" data-flow-edit="${esc(f.id)}">Prüfen</button>`:`<button class="btn small go" type="button" data-flow-run="${esc(f.id)}">${ICON_PLAY}Starten</button>`}
      <button class="icon-mini" type="button" data-flow-edit="${esc(f.id)}" aria-label="${esc(f.title)} bearbeiten" title="Bearbeiten">${ICON_EDIT}</button>
    </div></article>`;
}
function toolGuideCard(t){
  const rules=(t.rules||[]).slice(0,4),web=safeUrl(t.web);
  return `<article class="gcard" style="${toolStyle(t)}">
    <div class="gcard-head"><span class="mono" aria-hidden="true">${esc(monoText(t.name))}</span><b>${esc(t.name)}</b>${web?`<a class="btn small" href="${esc(web)}" target="_blank" rel="noopener">Öffnen</a>`:""}</div>
    ${t.purpose?`<p class="gcard-purpose">${esc(t.purpose)}</p>`:`<p class="gcard-purpose muted">Zweck noch nicht hinterlegt. <button class="link-btn" type="button" data-edit-tool="${esc(t.id)}">Ergänzen</button></p>`}
    ${t.owner?`<p class="gcard-owner">Zuständig: ${esc(t.owner)}</p>`:""}
    ${rules.length?`<ul class="rule-list">${rules.map(r=>`<li class="${r.required?"req":""}">${esc(r.text)}</li>`).join("")}</ul>`:""}
  </article>`;
}
function renderFlows(){
  const el=$("#flowArea");
  if(area!=="flow"){el.hidden=true;return;}
  el.hidden=false;let html="";
  html+=proposalsHtml();
  (state.orders||[]).forEach(o=>{const f=flowById(o.flowId);if(!f)return;const n=Object.keys(o.vals).length;
    if(o.auto&&autoOk(o)){html+=`<div class="order-banner auto" style="--auto:${autoLeft(o)}s"><span><b>Läuft gleich ohne Klick:</b> ${esc(f.title)}${o.from==="ki"?" (von der KI)":""}${o.note?` · ${esc(o.note)}`:""}</span><span class="spacer"></span><span class="auto-left" data-auto-left="${esc(o.id)}">${autoLeft(o)} s</span><button class="btn small" type="button" data-auto-stop="${esc(o.id)}">Abbrechen</button><button class="btn small primary" type="button" data-auto-now="${esc(o.id)}">Jetzt</button></div>`;return;}
    if(o.auto)html+=`<p class="hint warn-line">„${esc(f.title)}“ sollte ohne Klick laufen, ist dafür aber nicht freigegeben. Bitte selbst prüfen und starten.</p>`;
    html+=`<div class="order-banner"><span><b>Vorbereitet${o.from==="ki"?" von der KI":""}:</b> ${esc(f.title)}${n?`, ${n} Feld${n===1?"":"er"} ausgefüllt`:""}${o.note?` · ${esc(o.note)}`:""}</span><span class="spacer"></span><button class="btn small primary" type="button" data-order-run="${esc(o.id)}">Ansehen und starten</button><button class="btn small" type="button" data-order-drop="${esc(o.id)}">Verwerfen</button></div>`;});
  html+=runsHtml();
  const all=(state.flows||[]).filter(f=>!toolFilter||flowTools(state,f).includes(toolFilter));
  if(query){
    const g=guide(state,query),flows=g.flows.filter(f=>all.includes(f)),tools=g.tools.slice(0,3);
    html+=flows.length?`<div class="tgroup"><h3 class="tgroup-h">Passende Abläufe <span class="cnt">${flows.length}</span></h3><div class="fgrid">${flows.map(flowCard).join("")}</div></div>`:"";
    html+=tools.length?`<div class="tgroup"><h3 class="tgroup-h">Dafür nutzen wir</h3><div class="ggrid">${tools.map(toolGuideCard).join("")}</div></div>`:"";
    if(!flows.length&&!tools.length)html+=`<div class="empty-big"><strong>Dazu gibt es noch nichts</strong>Kein Ablauf und kein Tool passt zu „${esc(query)}“. Leg einen Ablauf an oder ergänze bei den Tools „Wofür nutzen wir es?“ und Stichworte.<div class="ser-actions"><button class="btn primary" type="button" data-act="add-flow">Neuer Ablauf</button></div></div>`;
    else html+=`<p class="hint">Nicht das Richtige? <button class="link-btn" type="button" data-act="add-flow">Neuen Ablauf „${esc(query)}“ anlegen</button></p>`;
    el.innerHTML=html;return;
  }
  const drafts=all.filter(f=>f.status==="entwurf"),active=all.filter(f=>f.status!=="entwurf");
  if(drafts.length)html+=`<div class="tgroup"><h3 class="tgroup-h">Vorschläge der KI, bitte prüfen und freigeben <span class="cnt">${drafts.length}</span></h3><div class="fgrid">${drafts.map(flowCard).join("")}</div></div>`;
  if(!(state.flows||[]).length){el.innerHTML=html+`<div class="empty-big"><strong>Noch keine Abläufe</strong>Ein Ablauf verbindet deine Tools zu festen Schritten: Text vorbereiten, Tool öffnen, Checkliste abhaken, Aufgabe anlegen. Einmal gebaut, für alle gleich.<div class="ser-actions"><button class="btn primary" type="button" data-act="add-flow">Ersten Ablauf bauen</button></div></div>`;return;}
  if(!active.length&&!drafts.length){el.innerHTML=html+`<div class="empty-big"><strong>Noch kein Ablauf mit ${esc((toolById(toolFilter)||{}).name||"diesem Tool")}</strong><div class="ser-actions"><button class="btn primary" type="button" data-act="add-flow">Neuer Ablauf</button></div></div>`;return;}
  const recent=active.filter(f=>f.usedAt).sort((a,b)=>b.usedAt-a.usedAt).slice(0,3),rest=active.slice().sort((a,b)=>a.title.localeCompare(b.title,"de"));
  if(recent.length&&!toolFilter&&active.length>4)html+=`<div class="tgroup"><h3 class="tgroup-h">Zuletzt genutzt</h3><div class="fgrid">${recent.map(flowCard).join("")}</div></div>`;
  html+=active.length?`<div class="tgroup"><h3 class="tgroup-h">${toolFilter?`Abläufe mit ${esc(toolById(toolFilter).name)}`:"Alle Abläufe"} <span class="cnt">${active.length}</span></h3><div class="fgrid">${rest.map(flowCard).join("")}</div></div>`:"";
  if(!toolFilter)html+=`<p class="hint guide-tip">Tipp: Drück <kbd>/</kbd> und schreib, was du tun möchtest, z. B. „Lead“, „Datei ablegen“ oder „Kunde“. Rosetta zeigt den passenden Ablauf und welches Tool dafür gilt.</p>`;
  el.innerHTML=html;
}

/* ---------- Running a flow ---------- */
let run=null;
function openRun(flowOrId,opts){
  opts=opts||{};const f=typeof flowOrId==="string"?flowById(flowOrId):flowOrId;if(!f)return "";
  if(!opts.dry&&!opts.probe){const stop=flowStop(f);if(stop){toast(stop);return stop;}}
  wegZu(run);
  const vals={},fields=flowFields(state,f),given=opts.vals||{};
  fields.forEach(x=>{const v=Object.keys(given).find(k=>normKey(k)===x.key);vals[x.key]=v!==undefined?String(given[v]):(x.key==="datum"||x.key==="heute")?fmtDate.format(new Date()):(meValue(state,x.key)||x.def||"");});
  run={flow:f,vals,fields,answers:{},aiWait:null,filling:false,filled:new Set(),autoVals:new Set(fields.filter(x=>vals[x.key]&&!Object.keys(given).some(k=>normKey(k)===x.key)).map(x=>x.key)),now:new Date(),phase:"form",actions:[],done:new Set(),skipped:new Set(),checks:{},cur:0,dry:!!opts.dry,probe:opts.probe||null,orderId:opts.orderId||"",issues:[],startedAt:Date.now(),log:[],
    choices:{},fails:{},tries:{},failed:new Set(),pick:"",decided:0,otherWay:0,spur:null,busy:false};
  $("#runH").textContent=(run.dry||run.probe?tUI("Probelauf")+": ":"")+tUI(f.title);$("#runEdit").hidden=run.dry||!!run.probe||!flowById(f.id);
  if(!fields.length)startRun();else renderRun();
  if(!$("#runDlg").open)$("#runDlg").showModal();
  const first=$("#runBody").querySelector("[data-rv]");if(first)first.focus();
  return "";
}
/* ---------- mandatory rules in every guided run ----------
   Rules that apply (flowRules) and are not yet part of a checklist of the flow become one last step.
   Rules with a check are evaluated by Rosetta: field checks before the run starts, word checks before a text leaves. */
const RULE_SWITCH=true;   // PACE "Alternative": false = runs behave as before 2026-12-03
function runRuleItems(){
  if(!RULE_SWITCH||!run)return [];   /* a dry run shows the rule step too, so it shows the whole run */
  if(run.probe)return run.probe.rules;   /* a probe brings its own rules (probelauf.js) */
  return flowRules(state,run.flow,true).map(r=>({text:r.text,rule:true,tool:r.source,check:r.check,refs:r.refs||[]}));
}
function runResolve(){
  const acts=resolveFlow(state,run.flow,run.vals,run.now,run.answers,{choices:run.choices,fails:run.fails,live:!run.dry});
  /* a checklist that is not on this way confirms nothing: its mandatory rules come back at the end */
  const have=new Set();acts.forEach(a=>{if(a.kind==="pruefen"&&a.weg!=="nein")a.items.forEach(it=>{if(it.rule)have.add(normKey(it.text));});});
  const rest=runRuleItems().filter(it=>!have.has(normKey(it.text)));
  if(rest.length){const step={i:acts.length,id:"pflicht-regeln",kind:"pruefen",title:"Pflicht-Regeln bestätigen",auto:false,items:rest,added:true};
    /* in a probe the rules are confirmed before anything would leave, so the four-eyes check comes before the e-mail */
    const out=run.probe?acts.findIndex(a=>OUT_KINDS.has(a.kind)):-1;
    if(out>=0){acts.splice(out,0,step);acts.forEach((a,k)=>{a.i=k;});}else acts.push(step);}
  return acts;
}
const runCtx=only=>({fields:run.fields,vals:run.vals,actions:only||run.actions.filter((a,i)=>!run.skipped.has(i)&&a.weg!=="nein")});
const itemEval=it=>it.check&&RULE_SWITCH?ruleEval(it.check,runCtx()):{state:"mensch"};
/* a checklist is open while a rule Rosetta checks fails or a point for a person is not ticked */
function checksOpen(i){const a=run.actions[i],c=checksOf(i);return a.items.some((it,k)=>{const ev=itemEval(it);return ev.state==="fail"||(ev.state==="mensch"&&!c.has(k));});}
/* field rules: problems are shown at the field before anything runs */
function runRuleIssues(){
  const seen=new Set(),out=[];
  runRuleItems().forEach(it=>{if(!it.check||!RULE_FIELD_KINDS.includes(it.check.kind))return;const ev=ruleEval(it.check,{fields:run.fields,vals:run.vals});
    if(ev.state==="fail"&&!seen.has(ev.key)){seen.add(ev.key);out.push({key:ev.key,text:ev.why,rule:it.text});}});
  return out;
}
/* word rules: the reason why this step must not go out as it is, or "" */
function actionRuleBlock(a){
  if(!a||!OUT_KINDS.has(a.kind))return "";
  for(const it of runRuleItems()){if(!it.check||RULE_FIELD_KINDS.includes(it.check.kind))continue;const ev=ruleEval(it.check,runCtx([a]));if(ev.state==="fail")return {why:ev.why,rule:it.text};}
  return null;
}
/* the rule a message refers to: the person's own words, shown as written (not translated) */
const ruleRefHtml=text=>` <small class="rule-src">Regel: <span data-no-i18n>${esc(text)}</span></small>`;
/* ---------- Lebende Regeln im Lauf ----------
   Rot: Ist das Frische-Siegel des Team-Standards abgelaufen und hängen an diesem Ablauf Pflicht-Regeln aus dem Team,
   startet er erst nach einem Notfall-Weiter mit Grund. Der Grund ist eine feste Auswahl (kein freier Text), damit auch
   hier keine Inhalte ins Freigabe-Protokoll gelangen. */
const EMERGENCY_REASONS=[["frist",["Eine Frist läuft, die Arbeit kann nicht warten","A deadline is running, the work cannot wait"]],["kunde",["Eine Kundin oder ein Kunde wartet","A customer is waiting"]],["leitung",["Die Leitung hat zugestimmt","Management has agreed"]],["ordner",["Der geteilte Ordner ist gestört und gemeldet","The shared folder is disrupted and reported"]]];
function runSealBlock(){
  if(!run||run.dry||run.probe||run.emergency||typeof teamFresh!=="function"||!LIVE_SWITCH.sperre)return null;
  const fr=teamFresh();if(fr.state!=="gelb")return null;
  return flowRules(state,run.flow,true).some(r=>r.team)?fr:null;
}
function sealStopHtml(){
  const fr=run&&run.sealStop;if(!fr)return "";
  return `<div class="seal-stop" role="alert"><b data-no-i18n>${esc(L("Halt: Dein Team-Standard ist nicht mehr als aktuell bestätigt","Stop: your team standard is no longer confirmed as current"))}</b>
    <span data-no-i18n>${esc(L(`Für diesen Ablauf gelten Pflicht-Regeln aus dem Team. Deine Kopie wurde seit ${fr.days} Tagen nicht bestätigt, die Regeln könnten überholt sein. Prüfe zuerst, ob der geteilte Ordner synchronisiert.`,`Mandatory team rules apply to this workflow. Your copy has not been confirmed for ${fr.days} days, so the rules may be outdated. First check whether the shared folder is syncing.`))}</span>
    <label class="f" data-no-i18n>${esc(L("Notfall-Weiter: Warum muss es jetzt sein?","Emergency continue: why does it have to be now?"))}<select class="field" id="sealWhy"><option value="">${esc(L("Bitte wählen","Please choose"))}</option>${EMERGENCY_REASONS.map(([k,t])=>`<option value="${k}">${esc(t[isEn()?1:0])}</option>`).join("")}</select></label>
    <button class="btn" type="button" id="sealGo">${esc(L("Notfall-Weiter: trotzdem starten","Emergency continue: start anyway"))}</button>
    <small data-no-i18n>${esc(L("Das Notfall-Weiter steht mit dem gewählten Grund in deinem Freigabe-Protokoll.","The emergency continue is noted with the chosen reason in your approval log."))}</small></div>`;
}
function sealGo(){
  const k=$("#sealWhy")&&$("#sealWhy").value,r=EMERGENCY_REASONS.find(x=>x[0]===k);if(!r){toast(L("Bitte einen Grund wählen.","Please choose a reason."));return;}
  const fr=run.sealStop;run.emergency=k;run.sealStop=null;
  audit("notfall-weiter",run.flow.title,L(`Team-Standard seit ${fr.days} Tagen nicht bestätigt (Version ${teamCache?teamCache.version:"?"}). Grund: ${r[1][0]}.`,`Team standard not confirmed for ${fr.days} days (version ${teamCache?teamCache.version:"?"}). Reason: ${r[1][1]}.`),{ablauf:run.flow.id,grund:k,tage:fr.days,teamversion:teamCache?teamCache.version:0});
  startRun();
}
/* which state of the rules a run stands on: the stamp of all mandatory rules plus the version of every standard involved */
const runRuleStampNow=()=>ruleStamp(runRuleItems().map(it=>({text:it.text,check:it.check||null})));
function runRuleVersions(){const seen=new Set(),out=[];if(!run||run.probe)return out;flowRules(state,run.flow,true).forEach(r=>{if(!r.ver||seen.has(r.sid))return;seen.add(r.sid);out.push(r.sid+"@"+r.ver);});return out.slice(0,20);}
/* a mandatory rule changed while the run was open (new team version, edited standard): the rules are asked again,
   all of them, in one fresh step before the run can finish */
function runRulesMoved(){
  if(!run||run.phase!=="run"||run.dry||run.probe)return false;
  const now=runRuleStampNow();if(now===run.ruleStamp)return false;
  run.ruleStamp=now;run.rulesMoved=(run.rulesMoved||0)+1;
  const items=runRuleItems();
  run.actions=run.actions.filter((a,i)=>!((a.id==="pflicht-regeln"||a.id==="pflicht-regeln-neu")&&!run.done.has(i)));
  if(items.length){run.actions.push({i:run.actions.length,id:"pflicht-regeln-neu",kind:"pruefen",title:L("Geänderte Pflicht-Regeln bestätigen","Confirm changed mandatory rules"),auto:false,items,added:true});delete run.checks[run.actions.length-1];}
  run.actions.forEach((a,k)=>{a.i=k;});
  if(run.cur>=run.actions.length)run.cur=run.actions.length-1;
  toast(L("Eine Pflicht-Regel hat sich geändert. Bitte bestätige die Regeln neu.","A mandatory rule has changed. Please confirm the rules again."));
  if($("#runDlg").open)renderRun();
  return true;
}
async function startRun(){
  if(run.busy)return;
  run.issues=run.dry?[]:flowValueIssues(state,run.flow,run.vals);
  if(!run.issues.length&&!run.dry)run.issues=runRuleIssues();   /* dry run: fields may stay empty */
  if(run.issues.length){renderRun();const k=run.issues[0].key,el=$("#runBody").querySelector(`[data-rv="${CSS.escape(k)}"]`);if(el)el.focus();return;}
  run.sealStop=runSealBlock();if(run.sealStop){renderRun();const el=$("#sealWhy");if(el)el.focus();return;}
  if(!run.dry&&!run.probe&&wegSpurAn(run.flow)){const r=run;r.busy=true;const ok=await wegBeginn(r);r.busy=false;if(run!==r)return;if(!ok){toast(SPUR_FEHLT_WEG());return;}if(!$("#runDlg").open){r.phase="run";wegZu(r);return;}}
  run.now=new Date();run.actions=runResolve();run.ruleStamp=runRuleStampNow();run.phase="run";run.cur=0;advance();
}
/* automatic steps run on their own; the flow stops at the next step that needs a click or a tick */
async function advance(){
  const r=run;
  while(run.cur<run.actions.length){
    const a=run.actions[run.cur];
    if(run.dry){run.cur=run.actions.length;break;}
    if(a.weg==="nein"){run.log.push(L("Entfallen: ","Dropped: ")+a.title);wegEintrag(r,Object.assign(wegDaten(a),{ergebnis:"entfallen"}));run.cur++;continue;}
    /* with a trace: the line of a step is written before the step has an effect */
    if(r.spur){wegAnfang(r,a);if(!(await wegFlush(r))||!wegOffen(r))return;}
    if(!a.auto)break;
    if(run.probe){if(a.kind==="aufgabe"&&a.text)run.log.push(`Probelauf: Aufgabe nicht angelegt (${a.weekLabel}): ${a.text}`);if(a.kind==="protokoll")run.log.push(`Probelauf: Notiz nicht abgelegt: ${a.noteTitle}`);}
    else if(a.kind==="aufgabe"&&a.text){state.tasks.push({id:uid(),text:a.text,week:a.week,done:false,doneAt:0,flowId:a.flowId||""});run.log.push(`Aufgabe angelegt (${a.weekLabel}): ${a.text}`);}
    else if(a.kind==="protokoll"&&a.text.trim()){state.notes.push(normNotes([{kind:a.noteKind,title:a.noteTitle,date:a.date,text:a.text,flowId:a.flowId||""}])[0]);run.log.push(`Notiz abgelegt: ${a.noteTitle}`);}
    if(r.spur)wegEnde(r,a,{ergebnis:"ok"});
    run.done.add(run.cur);run.cur++;
  }
  if(r.spur&&run.cur>=run.actions.length&&(!(await wegSchluss(r,"fertig"))||run!==r))return;
  if(!run.dry&&run.cur>=run.actions.length)finishRun();
  else{if(!run.dry&&!run.probe)commit();renderRun();}
}
/* the approval-log entry of a finished run: written by a real run, only shown by a probe */
function runAuditEntry(){
  const drop=run.actions.filter(a=>a.weg==="nein").length,n=run.actions.length-drop,sk=run.skipped.size,ticks=Object.values(run.checks).reduce((a,b)=>a+b.size,0);let rules=0,auto=0;const all=[];
  run.actions.forEach((x,i)=>{if(x.kind!=="pruefen"||x.weg==="nein")return;x.items.forEach((it,j)=>{if(!it.rule)return;all.push({text:it.text,check:it.check||null});if(itemEval(it).state==="ok")auto++;else if(checksOf(i).has(j))rules++;});});
  const stamp=ruleStamp(all),refs=refsOfRules(runRuleItems()),vers=runRuleVersions(),tv=!run.probe&&typeof team==="function"&&team().role==="nutzen"&&teamCache?teamCache.version:0;
  return {art:"lauf",objekt:run.flow.title,text:L(`${n-sk} von ${n} Schritten erledigt${sk?`, ${sk} übersprungen`:""}${drop?`, ${drop} entfallen`:""}${run.decided?`, ${run.decided} ${run.decided===1?"Entscheidung":"Entscheidungen"}`:""}${run.otherWay?`, ${run.otherWay}-mal anderer Weg nach Fehler`:""}${ticks?`, ${ticks} Punkte abgehakt`:""}${rules?`, davon ${rules} Pflicht-Regeln bestätigt`:""}${auto?`, ${auto} Pflicht-Regeln von Rosetta geprüft`:""}${stamp?`, Regelstand ${stamp}`:""}${tv?`, Team-Standard Version ${tv}`:""}${run.emergency?", Notfall-Weiter":""}${run.rulesMoved?", Regeln während des Laufs geändert und neu bestätigt":""}.`,`${n-sk} of ${n} steps done${sk?`, ${sk} skipped`:""}${drop?`, ${drop} dropped`:""}${run.decided?`, ${run.decided} ${run.decided===1?"decision":"decisions"}`:""}${run.otherWay?`, ${run.otherWay} times another way after an error`:""}${ticks?`, ${ticks} items ticked`:""}${rules?`, including ${rules} mandatory rules confirmed`:""}${auto?`, ${auto} mandatory rules checked by Rosetta`:""}${stamp?`, rule state ${stamp}`:""}${tv?`, team standard version ${tv}`:""}${run.emergency?", emergency continue":""}${run.rulesMoved?", rules changed during the run and confirmed again":""}.`)+refsAuditText(refs),
    daten:Object.assign({ablauf:run.flow.id,schritte:n,erledigt:n-sk,regeln:rules},drop?{entfallen:drop}:{},run.decided?{entscheidungen:run.decided}:{},run.spur?{lauf:run.spur.lauf}:{},auto?{geprueft:auto}:{},stamp?{regelstand:stamp}:{},vers.length?{fassungen:vers}:{},tv?{teamversion:tv}:{},run.emergency?{notfall:run.emergency}:{},run.rulesMoved?{regeln_neu_bestaetigt:true}:{},refs.length?{verweise:refs.map(refLabel)}:{})};
}
function finishRun(){
  run.phase="done";
  if(run.probe){run.proof=Object.assign({zeit:new Date(),wer:auditWer()},runAuditEntry());renderRun();if(window.RosettaFx)RosettaFx.celebrate();return;}
  {const e=runAuditEntry();audit(e.art,e.objekt,e.text,e.daten);}
  const f=flowById(run.flow.id);if(f)f.usedAt=Date.now();
  if(run.orderId)state.orders=state.orders.filter(o=>o.id!==run.orderId);
  commit();renderRun();
  if(window.RosettaFx)RosettaFx.celebrate();
}
const checksOf=i=>run.checks[i]||(run.checks[i]=new Set());
function actionPreview(a,full){
  const pre=t=>t?`<div class="preview run-pre${full?"":" clamp"}">${esc(t)}</div>`:"";
  if(a.kind==="ki"){const where=a.cloud?`<span class="ai-where cloud">Geht an: <b>Anthropic</b> (${esc(state.prefs.ai.anthropicModel)}), Cloud</span>`:`<span class="ai-where">Bleibt auf diesem Gerät: <b>${esc(state.prefs.ai.localModel||"lokales Modell")}</b></span>`;
    return where+`<div class="preview run-pre${full?"":" clamp"}">${esc(a.prompt)}</div>`+(a.withFile?`<span class="hint ai-file">Mit Datei: Beim Senden wählst du ein Foto oder PDF.</span>`:"")+(a.answered?`<span class="hint">Antwort der KI${a.result?`, gemerkt als {{${esc(a.result)}}}`:""}:</span><div class="preview run-pre ai-answer${full?"":" clamp"}">${esc(a.text)}</div>`:(run&&run.aiWait===a.i?`<span class="hint ai-wait">Wartet auf Antwort …</span>`:""));}
  if(a.kind==="text"||a.kind==="vorlage"||a.kind==="kopieren")return (a.subject?`<div class="preview subj run-pre">${esc(a.subject)}</div>`:"")+pre(a.text)+(a.result?`<span class="hint run-res">${tUI("gemerkt als")} {{${esc(a.result)}}}</span>`:"");
  if(a.kind==="oeffnen")return a.url?`<span class="hint run-url">${esc(a.url)}</span>`:`<span class="warn">Keine gültige Adresse</span>`;
  if(a.kind==="mail")return `<span class="hint">An: ${esc(a.to||"(selbst eintragen)")} · Betreff: ${esc(a.subject)}</span>`+pre(a.text);
  if(a.kind==="datei")return `<span class="hint">Dateiname: <b>${esc(a.fileName)}</b></span>`+pre(a.text);
  if(a.kind==="aufgabe")return `<span class="hint">${esc(tUI(a.weekLabel))}: ${esc(a.text)}</span>`;
  if(a.kind==="protokoll")return `<span class="hint">${a.noteKind==="protokoll"?"Besprechungsnotiz":"Notiz"}: ${esc(a.noteTitle)}</span>`;
  return "";
}
function checklistHtml(a,i,active){
  const c=checksOf(i);
  return `<div class="run-checks">${a.items.map((it,k)=>{const ev=itemEval(it),src=it.rule?` <small>Regel ${esc(it.tool)}</small>`:"";
    if(ev.state==="ok")return `<label class="inline-check rule auto"><input type="checkbox" checked disabled> <span>${esc(it.text)}${src} <small class="rule-ok">Von Rosetta geprüft: <span>${esc(checkText(it.check))}</span></small></span></label>`;
    if(ev.state==="fail")return `<label class="inline-check rule fail"><input type="checkbox" disabled> <span>${esc(it.text)}${src} <small class="rule-bad"><span>${esc(ev.why)}</span></small></span></label>`;
    return `<label class="inline-check${it.rule?" rule":""}"><input type="checkbox" data-chk="${i}:${k}"${c.has(k)?" checked":""}${active?"":" disabled"}> <span>${esc(it.text)}${src}</span></label>`;}).join("")}</div>`;
}
const ACTION_BTN={ki:"An KI senden",kopieren:"Kopieren",oeffnen:"Öffnen",mail:"E-Mail öffnen",datei:"Datei speichern",pruefen:"Alles erledigt, weiter",entscheidung:"Entscheidung festhalten"};
function runDocsHtml(f){
  const tmp=document.createElement("div");tmp.id="runDocsTmp";document.body.appendChild(tmp);
  renderDocs("#runDocsTmp",[["ablauf",f.id]].concat(flowTools(state,f).map(id=>["tool",id])).concat(f.steps.filter(s=>s.tplId).map(s=>["vorlage",s.tplId])),"Unterlagen");
  const h=tmp.innerHTML;tmp.remove();return h;
}
/* probe (probelauf.js): what to expect, the stop with its fix, and at the end the proof a real run would write */
function probeNoteHtml(){
  const p=run&&run.probe;if(!p)return "";
  if(run.phase==="form"){const stop=run.issues.some(x=>x.rule);
    if(stop)return `<div class="probe-note stop" role="status"><b>${esc(p.stop)}</b><span>Genau so hält Rosetta bei der Arbeit an: am Feld, mit der Regel dazu.</span>${p.fix?`<button class="btn small primary" type="button" data-probe-fix>${esc(p.fix.label)}</button>`:""}</div>`;
    if(p.fixed)return `<div class="probe-note ok" role="status"><b>Korrigiert.</b><span>Klick noch einmal auf „Los geht's“.</span></div>`;
    return `<div class="probe-note"><b>Probelauf: nichts wird gespeichert oder gesendet.</b><span>${esc(p.intro)}</span></div>`;}
  if(run.phase==="run"){const a=run.actions[run.cur]||{};
    return `<div class="probe-note"><b>Probelauf: nichts wird gespeichert oder gesendet.</b><span>${a.id==="pflicht-regeln"?"Rosetta hat geprüft, was sich prüfen lässt. Den Rest bestätigt ein Mensch: Ohne Haken geht es nicht weiter.":"Rosetta führt dich Schritt für Schritt. E-Mails und Tools würden sich hier öffnen, im Probelauf passiert nichts."}</span></div>`;}
  return "";
}
function probeDoneHtml(){
  const e=run.proof,z=e.zeit;
  const row=(k,v)=>`<div><dt>${esc(k)}</dt><dd data-no-i18n>${esc(v)}</dd></div>`;
  return `<div class="run-done"><div class="big-ok" aria-hidden="true">✓</div><b>Probelauf geschafft.</b><span class="hint">Rosetta hat angehalten, als eine Regel verletzt war, und erst weitergemacht, als alles stimmte.</span></div>
    <section class="probe-proof"><h4>Der Nachweis: diesen Eintrag schreibt ein echter Lauf ins Freigabe-Protokoll</h4>
    <dl>${row(L("Wann","When"),`${fmtDate.format(z)}, ${fmtTime.format(z)}${isEn()?"":" Uhr"}`)}${row(L("Wer","Who"),e.wer)}${row(L("Was","What"),artName(e.art))}${row(L("Ablauf","Workflow"),e.objekt)}${row(L("Ergebnis","Result"),e.text)}</dl>
    <p class="hint">Ohne Inhalte: keine Namen, Beträge oder Texte, nur wer, wann, was und welcher Regelstand. Der Eintrag bleibt auf diesem Rechner. Im Probelauf wurde er nicht geschrieben.</p></section>`+
    (run.log.length?`<details class="onb-more"><summary>Was im Probelauf nicht passiert ist</summary><ul class="run-log">${run.log.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>`:"");
}
function renderRun(){
  const f=run.flow,body=$("#runBody"),foot=$("#runFoot");
  $("#runSub").textContent=run.phase==="form"?`${run.fields.length} Feld${run.fields.length===1?"":"er"} · ${f.steps.length} Schritte`:run.phase==="done"?"Fertig":run.dry?"Nichts wird ausgeführt":`Schritt ${Math.min(run.cur+1,run.actions.length)} von ${run.actions.length}`;
  if(run.phase==="form"){
    const bad=new Map(run.issues.map(x=>[x.key,x.text])),badRule=new Map(run.issues.filter(x=>x.rule).map(x=>[x.key,x.rule]));
    body.innerHTML=(f.desc?`<p class="hint" style="margin:0">${esc(f.desc)}</p>`:"")+runDocsHtml(f)+(run.dry?`<p class="dry-note">Probelauf: Felder dürfen leer bleiben, nichts wird angelegt, kopiert oder geöffnet.</p>`:"")+probeNoteHtml()+sealStopHtml()+
      `<div class="ph-grid run-form">${run.fields.map(x=>{let h=fieldHtml(x,run.vals[x.key]||"","field","data-rv");
        const tag=(x.required?" *":"")+(x.pattern&&FIELD_PATTERNS[x.pattern]?` <small>${esc(FIELD_PATTERNS[x.pattern].label)}</small>`:"")+(x.hint?` <small>${esc(x.hint)}</small>`:"");
        h=h.replace(`>${esc(x.name)}<`,`>${esc(x.name)}${tag}<`);
        if(run.filled.has(x.key))h=h.replace('class="f','class="f ai-filled').replace("</label>",`<span class="hint ai-tag">aus der Datei, bitte prüfen</span></label>`);
        return bad.has(x.key)?h.replace('class="f','class="f bad').replace("</label>",`<span class="err"><span>${esc(bad.get(x.key))}</span>${badRule.has(x.key)?ruleRefHtml(badRule.get(x.key)):""}</span></label>`):h;}).join("")}</div>`+
      `<ol class="run-steps preview-list">${f.steps.map(s=>`<li><span class="step-ico">${STEP_KINDS[s.kind]?STEP_KINDS[s.kind].icon:"?"}</span>${esc(s.title||(STEP_KINDS[s.kind]||{label:s.kind}).label)}</li>`).join("")}</ol>`;
    const fillBtn=!run.dry&&!run.probe&&run.fields.length&&aiCanRun()?`<button class="btn" type="button" id="runFill"${run.filling?" disabled":""} title="Ein Foto oder PDF wählen, die KI schlägt die Werte vor">${run.filling?"Liest die Datei …":"Aus Foto oder PDF ausfüllen"}</button>`:"";
    foot.innerHTML=`${fillBtn}<span class="spacer"></span><button class="btn" type="button" data-close>Abbrechen</button><button class="btn go" type="button" id="runGo">${run.dry?"Ergebnis zeigen":"Los geht's"}</button>`;
    return;
  }
  if(run.phase==="done"&&run.probe){body.innerHTML=probeDoneHtml();
    foot.innerHTML=`<button class="btn" type="button" id="runAgain">Noch einmal</button><span class="spacer"></span>${PROBES.filter(p=>p.id!==run.probe.id).map(p=>`<button class="btn" type="button" data-probe="${esc(p.id)}">Probelauf: ${esc(p.title)}</button>`).join("")}<button class="btn primary" type="button" data-close>Fertig</button>`;return;}
  if(run.phase==="stopped"){const a=run.actions[run.cur];
    body.innerHTML=`<div class="run-done stopped" data-no-i18n><div class="big-ok" aria-hidden="true">!</div><b>${esc(L("Lauf angehalten","Run stopped"))}</b><span class="hint">${esc(L(`Schritt ${run.cur+1} „${a.title}“ hat nicht geklappt. Danach lief nichts mehr. Was vorher erledigt war, bleibt erledigt.`,`Step ${run.cur+1} “${a.title}” did not work. Nothing ran after it. What was done before stays done.`))}</span></div>`+(run.log.length?`<ul class="run-log">${run.log.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:"");
    foot.innerHTML=`<button class="btn" type="button" id="runProof">Nachweis unter Notizen ablegen</button><span class="spacer"></span><button class="btn" type="button" id="runAgain">Noch einmal</button><button class="btn primary" type="button" data-close>Schließen</button>`;return;}
  if(run.phase==="done"){
    const drop=run.actions.filter(a=>a.weg==="nein").length;
    const skipped=[...run.skipped].map(i=>run.actions[i].title);
    body.innerHTML=`<div class="run-done"><div class="big-ok" aria-hidden="true">✓</div><b>${esc(f.title)} ist erledigt.</b><span class="hint">${run.actions.length-drop-run.skipped.size} von ${run.actions.length-drop} Schritten ausgeführt${skipped.length?`, übersprungen: ${esc(skipped.join(", "))}`:""}.</span>${run.otherWay?`<span class="hint" data-no-i18n>${esc(L("Nicht geklappt: ","Did not work: ")+run.actions.filter(a=>run.failed.has(a.id)).map(a=>a.title).join(", ")+L(". Weiter ging es auf dem anderen Weg.",". It continued on the other way."))}</span>`:""}${drop?`<span class="hint" data-no-i18n>${esc(L(`${drop} ${drop===1?"Schritt entfiel":"Schritte entfielen"} auf diesem Weg.`,`${drop} ${drop===1?"step was":"steps were"} dropped on this way.`))}</span>`:""}</div>`+
      (run.log.length?`<ul class="run-log">${run.log.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:"");
    foot.innerHTML=`<button class="btn" type="button" id="runProof">Nachweis unter Notizen ablegen</button><span class="spacer"></span><button class="btn" type="button" id="runAgain">Noch einmal</button><button class="btn primary" type="button" data-close>Schließen</button>`;
    return;
  }
  body.innerHTML=(run.dry?`<p class="dry-note">Probelauf: So sieht das Ergebnis aus. Nichts wurde angelegt, kopiert oder geöffnet.</p>`:run.probe?probeNoteHtml():runDocsHtml(f)+wegStuckHtml())+
    `<ol class="run-steps">${run.actions.map((a,i)=>{const st=a.weg==="nein"&&(run.dry||i<=run.cur||run.phase!=="run")?"drop":run.skipped.has(i)?"skip":run.done.has(i)?"done":i===run.cur?"cur":"open";
      return `<li class="rs ${st}"><div class="rs-head"><span class="rs-state" aria-hidden="true">${st==="done"?"✓":st==="skip"||st==="drop"?"–":i+1}</span><b>${esc(a.title)}</b><span class="badge-kind">${esc(STEP_KINDS[a.kind].label)}</span>${(a.result&&(a.kind!=="ki"||a.answered))||a.kind==="kopieren"?`<button class="link-btn rs-copy" type="button" data-copy-act="${i}">kopieren</button>`:""}</div>
        <div class="rs-body">${a.weg==="nein"?"":actionPreview(a,run.dry||st==="cur")}${a.kind==="pruefen"&&a.weg!=="nein"?checklistHtml(a,i,st==="cur"):""}${wegHtml(a,i,st)}${(()=>{const b=st==="cur"&&!run.dry?actionRuleBlock(a):null;return b?`<p class="rule-stop"><b>Geht so nicht raus.</b> <span>${esc(b.why)}</span>${ruleRefHtml(b.rule)}</p>`:"";})()}</div></li>`;}).join("")}</ol>`;
  if(run.dry){foot.innerHTML=`<span class="spacer"></span><button class="btn primary" type="button" data-close>Schließen</button>`;return;}
  const a=run.actions[run.cur],need=(a.kind==="pruefen"&&checksOpen(run.cur))||run.aiWait!=null||!!actionRuleBlock(a)||(a.kind==="entscheidung"&&!run.pick)||!!(run.spur&&run.spur.stuck);
  const label=a.kind==="oeffnen"&&a.toolName?`${a.toolName} öffnen`:ACTION_BTN[a.kind]||"Weiter";
  foot.innerHTML=`<button class="btn" type="button" id="runSkip"${a.kind==="pruefen"?` disabled title="Checklisten sichern den Standard und lassen sich nicht überspringen"`:a.kind==="entscheidung"?` disabled title="${esc(L("Eine Entscheidung lässt sich nicht überspringen","A decision cannot be skipped"))}"`:""}>Überspringen</button>${a.onFail&&!run.probe?`<button class="btn" type="button" id="runFail"${run.aiWait!=null||run.spur&&run.spur.stuck?" disabled":""} data-no-i18n>${esc(L("Hat nicht geklappt","Did not work"))}</button>`:""}<span class="spacer"></span><button class="btn" type="button" data-close>${run.probe?"Probelauf beenden":run.spur?"Lauf beenden":"Später weiter"}</button><button class="btn primary" type="button" id="runNext"${need?" disabled":""}>${esc(label)}</button>`;
  const cur=body.querySelector(".rs.cur");if(cur)cur.scrollIntoView({block:"nearest"});
}
async function doAction(){
  if(run.busy||run.spur&&run.spur.stuck||runRulesMoved())return;
  const a=run.actions[run.cur];if(!a)return;
  if(a.kind==="entscheidung"&&!run.probe){wegEntscheiden();return;}
  {const b=actionRuleBlock(a);if(b){toast(b.why);return;}}
  const r=run,at=run.cur;   // a second click or a closed window while copying or saving must not finish the next step
  if(run.probe&&a.kind!=="pruefen"){   /* a probe never copies, opens, saves or sends anything */
    const what=a.kind==="mail"?`E-Mail an ${a.to||"(offen)"} nicht geöffnet`:a.kind==="oeffnen"?`${a.toolName||a.url} nicht geöffnet`:a.kind==="datei"?`Datei ${a.fileName} nicht gespeichert`:a.kind==="ki"?"Nichts an eine KI gesendet":"Nichts kopiert";
    run.log.push(`Probelauf: ${what}`);toast("Probelauf: Schritt erledigt, ohne zu senden");run.done.add(run.cur);run.cur++;advance();return;}
  if(a.kind==="ki"){aiSend(a);return;}
  if(a.kind==="kopieren"){await copyText(a.text);toast("Kopiert. Im nächsten Tool einfügen.");run.log.push(`Kopiert: ${a.title}`);}
  else if(a.kind==="oeffnen"){if(!a.url){toast("Keine gültige Adresse hinterlegt");if(a.onFail)wegFehler("keine-adresse");return;}openUrl(a.url,a.toolName);run.log.push(`Geöffnet: ${a.toolName||a.url}`);}
  else if(a.kind==="mail"){if(APP)appPost({type:"open",url:a.url});else location.href=a.url;run.log.push(`E-Mail vorbereitet an ${a.to||"(offen)"}`);}
  else if(a.kind==="datei"){if((await downloadFile(a.fileName,a.text,"text/plain;charset=utf-8"))===false&&a.onFail){wegFehler("speichern");return;}run.log.push(`Datei gespeichert: ${a.fileName}`);}
  else if(a.kind==="pruefen"){if(checksOpen(run.cur))return;run.log.push(L("Geprüft: ","Checked: ")+a.items.map(x=>x.text+(itemEval(x).state==="ok"?L(" (von Rosetta geprüft)"," (checked by Rosetta)"):"")).join("; "));}
  if(run!==r||r.cur!==at||r.phase!=="run")return;
  wegWeiter({ergebnis:"ok"});
}
/* Stufe C: start form from a photo or PDF. Cloud only if the flow is released for it, otherwise the local model. */
function formFillWhy(){
  if(!aiCanRun())return "Nur in der Rosetta-App (Mac, Windows, Linux).";
  if(!state.prefs.ai||!state.prefs.ai.on)return "KI-Schritte sind aus (Einstellungen > KI-Modelle).";
  const f=flowById(run.flow.id)||{};if(!f.cloudOk&&!state.prefs.ai.localModel)return "Bitte ein lokales Modell eintragen oder für diesen Ablauf Senden an Anthropic erlauben.";
  return "";
}
async function formFill(){
  if(run.aiWait!=null||run.filling)return;const why=formFillWhy();if(why){toast(why);return;}
  const f=flowById(run.flow.id)||{},provider=f.cloudOk?"anthropic":"lokal",rid=uid();
  if(provider==="anthropic"&&!(await askConfirm("Foto oder PDF an Anthropic senden?","Dateien lassen sich nicht pseudonymisieren. Namen und Daten darin gehen im Klartext in die Cloud. Für vertrauliche Belege das lokale Modell nutzen.","Trotzdem senden")))return;
  aiPending.set(rid,{run,fill:true});run.filling=true;renderRun();
  if(provider==="anthropic")audit("ki-cloud-datei",run.flow.title,L(`Felder aus Foto oder PDF ausfüllen lassen, an ${state.prefs.ai.anthropicModel}, Datei nicht pseudonymisierbar.`,`Fields filled from photo or PDF, to ${state.prefs.ai.anthropicModel}, file cannot be pseudonymized.`),{ablauf:run.flow.id,pseudonym:false});
  appPost({type:"ai",id:rid,provider,prompt:formFillPrompt(run.fields),flowId:run.flow.id,file:"pick",json:true});
}
/* Stufe D: one AI request per step; the host sends it and answers via __appAi. The answer fills later steps. */
function aiBlock(a){
  if(!aiCanRun())return "KI-Schritte gehen nur in der Rosetta-App. Überspringe den Schritt oder nutze die App.";
  if(!state.prefs.ai.on)return "KI-Schritte sind aus. Einschalten unter Speichern und Einstellungen > KI-Modelle.";
  if(a.cloud&&!(flowById(run.flow.id)||{}).cloudOk)return "Senden an Anthropic ist für diesen Ablauf nicht freigegeben. Im Ablauf unter „Senden an Anthropic erlauben“ einschalten.";
  if(!a.cloud&&!state.prefs.ai.localModel)return "Bitte zuerst in den Einstellungen den Namen des lokalen Modells eintragen.";
  if(!a.prompt.trim())return "Der Text für die KI ist leer.";
  return "";
}
const aiPending=new Map();
async function aiSend(a){
  if(run.aiWait!=null)return;const why=aiBlock(a);if(why){toast(why);return;}
  const fl=flowById(run.flow.id)||{};
  if(a.cloud&&a.withFile&&!(await askConfirm("Foto oder PDF an Anthropic senden?","Dateien lassen sich nicht pseudonymisieren. Namen und Daten darin gehen im Klartext in die Cloud.","Trotzdem senden")))return;
  const P=a.cloud&&fl.pseudo!==false?pseudoFor(state,run.vals,run.fields):null,prompt=P?P.mask(a.prompt)+"\n\n(Platzhalter wie [NAME_1] stehen für echte Angaben. Übernimm sie unverändert.)":a.prompt;
  const rid=uid();aiPending.set(rid,{run,step:a.id,i:a.i,P});run.aiWait=a.i;renderRun();
  if(P&&P.size())run.log.push(`Pseudonymisiert: ${P.size()} Angaben ersetzt`);
  if(a.cloud)audit(a.withFile?"ki-cloud-datei":"ki-cloud",run.flow.title,L(`Schritt „${a.title}“ an ${state.prefs.ai.anthropicModel}, ${prompt.length} Zeichen, ${P?`pseudonymisiert (${P.size()} Angaben ersetzt)`:"nicht pseudonymisiert"}${a.withFile?", mit Datei (nicht pseudonymisierbar)":""}.`,`Step “${a.title}” to ${state.prefs.ai.anthropicModel}, ${prompt.length} characters, ${P?`pseudonymized (${P.size()} details replaced)`:"not pseudonymized"}${a.withFile?", with file (cannot be pseudonymized)":""}.`),{ablauf:run.flow.id,pseudonym:!!P&&!a.withFile});
  appPost(Object.assign({type:"ai",id:rid,provider:a.provider,prompt,flowId:run.flow.id},a.withFile?{file:"pick"}:{}));
}
window.__appAi=(rid,res)=>{
  /* the app wrote the trace of this request; its last checksum goes into the signed approval log */
  if(res&&res.lauf&&res.lauf.lauf){const f0=(aiPending.get(rid)||{}).run;spurAnker(f0?f0.flow.title:L("Ablauf","Workflow"),res.lauf,typeof res.text==="string"?"ok":"fehler");}
  const p=aiPending.get(rid);aiPending.delete(rid);if(!p||p.run!==run||run.phase==="closed")return;run.aiWait=null;
  if(p.fill){res=res||{};run.filling=false;
    if(res.error||typeof res.text!=="string"){toast(`${window.RosettaI18n&&RosettaI18n.lang==="en"?"AI":"KI"}: ${tUI(res.error||"keine Antwort")}`);renderRun();return;}
    const got=parseFormFill(res.text,run.fields),keys=Object.keys(got).filter(k=>!str(run.vals[k]).trim()||run.autoVals.has(k));
    keys.forEach(k=>{run.vals[k]=got[k];run.filled.add(k);});
    renderRun();toast(keys.length?`${keys.length} Feld${keys.length===1?"":"er"} aus der Datei vorausgefüllt. Bitte prüfen.`:"In der Datei war nichts Passendes zu finden.");return;}
  res=res||{};if(res.error||typeof res.text!=="string"){toast(`${window.RosettaI18n&&RosettaI18n.lang==="en"?"AI":"KI"}: ${tUI(res.error||"keine Antwort")}`);renderRun();if(run.cur===p.i&&run.actions[p.i].onFail)wegFehler("keine-antwort");return;}
  if(p.P)res.text=p.P.unmask(res.text);
  run.answers[p.step]=res.text;run.actions=runResolve();
  run.log.push(`KI-Antwort erhalten (${res.text.length} Zeichen, ${res.via||"Modell"})`);
  if(run.cur===p.i)wegWeiter(Object.assign({ergebnis:"ok"},res.lauf&&res.lauf.lauf?{ziel:res.lauf.lauf}:{}));else renderRun();
};
function proofNote(){
  const f=run.flow,now=new Date();
  const lines=[`Ablauf: ${f.title}`,`Durchgeführt: ${fmtDate.format(now)}, ${fmtTime.format(now)} Uhr`,`Von: ${meValue(state,"meinname")||"–"}`,"","Eingaben"]
    .concat(run.fields.map(x=>`- ${x.name}: ${run.vals[x.key]||"–"}`)).concat(["","Schritte"])
    .concat(run.actions.map((a,i)=>`- [${run.done.has(i)&&!run.failed.has(a.id)?"x":" "}] ${a.title}${run.skipped.has(i)?" (übersprungen)":a.weg==="nein"?L(" (entfallen: "," (dropped: ")+a.conds.filter((c,k)=>a.tests[k]===false).map(c=>condLabel(c)+L(" trifft nicht zu"," is not true")).join("; ")+")":run.failed.has(a.id)?L(" (hat nicht geklappt)"," (did not work)"):a.choice?L(" (entschieden: "," (decided: ")+a.choice+")":""}`)).concat(run.log.length?["","Protokoll"].concat(run.log.map(x=>`- ${x}`)):[]);
  state.notes.push(normNotes([{kind:"protokoll",title:`Nachweis ${f.title}`,date:iso(now),text:lines.join("\n"),flowId:f.id}])[0]);commit();toast("Nachweis unter Notizen abgelegt");$("#runProof").disabled=true;
}
$("#runDlg").addEventListener("click",async e=>{
  const t=e.target;
  if(t.id==="runGo"){startRun();return;}
  if(t.id==="sealGo"){sealGo();return;}
  if(t.id==="runFill"){formFill();return;}
  if(t.id==="runNext"){doAction();return;}
  if(t.id==="runSkip"){if(run.busy||run.spur&&run.spur.stuck)return;run.skipped.add(run.cur);run.log.push(`Übersprungen: ${run.actions[run.cur].title}`);wegWeiter({ergebnis:"uebersprungen"});return;}
  if(t.id==="runProof"){proofNote();return;}
  if(t.id==="runAgain"){if(run.probe)probeRun(run.probe.id);else openRun(run.flow.id);return;}
  if(t.closest("[data-probe-fix]")&&run.probe&&run.probe.fix){const x=run.fields.find(y=>y.name===run.probe.fix.field);if(x){run.vals[x.key]=run.probe.fix.value;run.autoVals.delete(x.key);run.issues=[];run.probe.fixed=true;renderRun();const el=$("#runBody").querySelector(`[data-rv="${CSS.escape(x.key)}"]`);if(el)el.focus();}return;}
  const c=t.closest("[data-copy-act]");if(c){const a=run.actions[Number(c.dataset.copyAct)];if(a){await copyText(a.text);toast("Kopiert");}return;}
});
$("#runDlg").addEventListener("input",e=>{const k=e.target.dataset.rv;if(k!==undefined){run.vals[k]=readField(e.target);run.autoVals.delete(k);return;}});
$("#runDlg").addEventListener("change",e=>{
  const k=e.target.dataset.rv;if(k!==undefined){run.vals[k]=readField(e.target);return;}
  const c=e.target.dataset.chk;if(c){const [i,n]=c.split(":").map(Number),s=checksOf(i);e.target.checked?s.add(n):s.delete(n);
    $("#runNext").disabled=checksOpen(i);}
});
$("#runDlg").addEventListener("keydown",e=>{if(e.key==="Enter"&&run&&run.phase==="form"&&e.target.tagName==="INPUT"){e.preventDefault();startRun();}});
$("#runEdit").addEventListener("click",()=>{const id=run&&run.flow.id;$("#runDlg").close();if(id)openFlowDlg(id);});
$("#runDlg").addEventListener("close",()=>{if($("#runDlg").open)return;   /* already open again for the next run */
  if(run&&run.spur&&run.phase==="run"){wegZu(run);toast(L("Lauf angehalten. Was erledigt ist, bleibt erledigt.","Run stopped. What is done stays done."));return;}if(run&&!run.dry&&!run.probe&&run.phase==="run"&&run.done.size)toast("Ablauf pausiert. Erledigte Schritte bleiben erledigt.");});

/* ---------- Building a flow ---------- */
let edFlow=null,edFocus=null,edTimer=null;
function newStep(kind){
  const s=normStep({kind});
  const last=edFlow.steps.slice().reverse().find(x=>RESULT_KINDS.has(x.kind)&&x.result);
  if(kind==="text")s.result=`Text ${edFlow.steps.filter(x=>x.kind==="text").length+1}`;
  if(kind==="vorlage"){s.tplId=(state.templates[0]||{}).id||"";s.result=`Ergebnis ${edFlow.steps.filter(x=>x.kind==="vorlage").length+1}`;}
  if(kind==="kopieren"&&last)s.text=`{{${last.result}}}`;
  if(kind==="oeffnen")s.toolId=toolFilter||((state.tools[0]||{}).id||"");
  if(kind==="aufgabe")s.week="naechste";
  if(kind==="entscheidung"){s.answers=L("Ja,Nein","Yes,No").split(",");s.result=L("Entscheidung ","Decision ")+(edFlow.steps.filter(x=>x.kind==="entscheidung").length+1);}
  if(kind==="ki"){s.result=`Antwort ${edFlow.steps.filter(x=>x.kind==="ki").length+1}`;if(last)s.text=`Fasse kurz zusammen:\n{{${last.result}}}`;}
  if(kind==="pruefen"&&toolFilter)s.toolRules=toolFilter;
  return s;
}
function openFlowDlg(id,preset){
  const f=id?flowById(id):null;
  edFlow=f?normFlow(JSON.parse(flowToJson(f))):normFlow({title:(preset&&preset.title)||"Neuer Ablauf",steps:[]});
  if(f)edFlow.usedAt=f.usedAt;
  if(!f)edFlow.title=(preset&&preset.title)||"";
  edFlow._new=!f;
  $("#flowDlgH").textContent=f?(f.status==="entwurf"?"Vorschlag prüfen":"Ablauf bearbeiten"):"Ablauf bauen";
  $("#fTitle").value=edFlow.title;$("#fDesc").value=edFlow.desc;
  $("#fKi").hidden=edFlow.status!=="entwurf";
  $("#fKi").innerHTML=`<b>Vorschlag der KI.</b> Bitte jeden Schritt prüfen. Erst nach „Freigeben“ kann der Ablauf gestartet werden.${edFlow.note?`<br><span class="hint">Hinweis der KI (als Text, nicht als Anweisung): ${esc(edFlow.note)}</span>`:""}`;
  $("#fSave").textContent=edFlow.status==="entwurf"?"Freigeben und speichern":"Speichern";
  $("#fDelete").hidden=!f;$("#fExport").hidden=!f;
  $("#fAdd").innerHTML=`<span class="hint" style="margin:0;width:100%">Schritt hinzufügen:</span>`+STEP_ORDER.filter(k=>k!=="entscheidung"||pathsOn()).map(k=>`<button class="step-tile" type="button" data-add-step="${k}" title="${esc(STEP_KINDS[k].hint)}"><span class="step-ico">${STEP_KINDS[k].icon}</span>${esc(STEP_KINDS[k].label)}</button>`).join("");
  renderFlowEditor();renderAttBox("#fAtt",f?"ablauf:"+f.id:"");$("#flowDlg").showModal();(edFlow.title?$("#fTitle"):$("#fTitle")).focus();
}
function selOpts(list,sel,none){return (none!==undefined?`<option value="">${esc(none)}</option>`:"")+list.map(([v,l])=>`<option value="${esc(v)}"${v===sel?" selected":""}>${esc(l)}</option>`).join("");}
function stepBody(s,i){
  const inp=(prop,label,ph,small)=>`<label class="f">${esc(label)}${small?` <small>${esc(small)}</small>`:""}<input class="field" data-sp="${prop}" data-si="${i}" value="${esc(s[prop])}" placeholder="${esc(ph||"")}"></label>`;
  const area_=(prop,label,ph,small)=>`<label class="f wide">${esc(label)}${small?` <small>${esc(small)}</small>`:""}<textarea class="field small" data-sp="${prop}" data-si="${i}" placeholder="${esc(ph||"")}">${esc(prop==="items"||prop==="answers"?s[prop].join("\n"):s[prop])}</textarea></label>`;
  const toolList=state.tools.map(t=>[t.id,t.name]);
  switch(s.kind){
    case "text":return area_("text","Text","z. B. Lead {{Firma}} über {{Quelle}}")+inp("result","Merken als","z. B. Notiz","Danach als Feld nutzbar");
    case "vorlage":{const tp=state.templates.map(p=>[p.id,`${tUI(p.title)} (${tUI(tplPlace(p))}${kindLabel(p)?", "+tUI(kindLabel(p)):""})`]);const p=tplById(s.tplId);
      return `<label class="f">Vorlage<select class="field" data-sp="tplId" data-si="${i}">${selOpts(tp,s.tplId,"Vorlage wählen …")}</select></label>`+inp("result","Merken als","z. B. Erstmail","Danach als Feld nutzbar")+(p?`<p class="hint wide" style="margin:0">Felder der Vorlage: ${tplFields(p).map(x=>esc(x.name)).join(", ")||"keine"}. Gleichnamige Felder des Ablaufs werden eingesetzt.</p>`:"");}
    case "kopieren":return area_("text","Was wird kopiert?","z. B. {{Notiz}}");
    case "ki":return `<label class="f">Modell<select class="field" data-sp="provider" data-si="${i}">${selOpts(Object.keys(AI_PROVIDERS).map(k=>[k,AI_PROVIDERS[k]]),s.provider)}</select></label>`+inp("result","Merken als","z. B. Zusammenfassung","Die Antwort ist danach als Feld nutzbar")+
      area_("text","Frage an die KI","z. B. Formuliere eine freundliche Antwort auf: {{Anfrage}}")+`<label class="f">Foto oder PDF mitschicken<select class="field" data-sp="withFile" data-si="${i}">${selOpts([["","Nein"],["1","Ja, beim Senden wählen"]],s.withFile?"1":"")}</select></label>`+`<p class="hint wide" style="margin:0">${AI_CLOUD.has(s.provider)?"Geht an Anthropic in der Cloud. Nur mit Freigabe für diesen Ablauf (unten).":"Bleibt auf diesem Gerät (Ollama)."} Vor dem Senden zeigt Rosetta den fertigen Text.</p>`;
    case "oeffnen":{const t=toolById(s.toolId),pages=t?(t.pages||[]).map(pg=>[pg.name,pg.name]):[];
      return `<label class="f">Tool<select class="field" data-sp="toolId" data-si="${i}">${selOpts(toolList,s.toolId,"Eigene Adresse")}</select></label>`+
        (t&&pages.length?`<label class="f">Seite<select class="field" data-sp="page" data-si="${i}">${selOpts(pages,s.page,"Startseite")}</select></label>`:"")+
        (!t||s.url?inp("url",t?"Abweichende Adresse":"Adresse","https://…","Felder wie {{Firma}} werden passend eingesetzt"):"");}
    case "mail":return inp("to","An","z. B. {{E-Mail}}")+inp("subject","Betreff","z. B. Ihr Angebot {{Nummer}}")+area_("text","Text","z. B. {{Erstmail}}");
    case "datei":return inp("fileName","Dateiname","z. B. {{Datum:JJJJ-MM-TT}}_Angebot_{{Firma}}.md","Wird nach Standard bereinigt")+area_("text","Inhalt","z. B. {{Notiz}}");
    case "pruefen":return area_("items","Punkte zum Abhaken","Ein Punkt pro Zeile","Eine Zeile = ein Haken")+`<label class="f">Pflicht-Regeln übernehmen von<select class="field" data-sp="toolRules" data-si="${i}">${selOpts(toolList.map(([id,n])=>{const t=toolById(id),c=(t.rules||[]).filter(r=>r.required).length;return [id,`${n} (${c} Pflicht-Regel${c===1?"":"n"})`];}),s.toolRules,"keinem Tool")}</select></label>`;
    case "entscheidung":return area_("text","Frage","z. B. Nehmen wir das Angebot über {{Betrag}} an?")+area_("answers","Antworten","Eine Antwort pro Zeile","Zwei bis vier, eine pro Zeile")+inp("result","Name der Entscheidung","z. B. Freigabe","Danach in Bedingungen und als Feld nutzbar")+`<p class="hint wide" style="margin:0">Hier entscheidet immer eine Person. Die Antwort steht mit Zeit und Name im Freigabe-Protokoll.</p>`;
    case "aufgabe":return inp("text","Aufgabe","z. B. {{Firma}} nachfassen")+`<label class="f">Wann<select class="field" data-sp="week" data-si="${i}">${selOpts(Object.keys(WEEK_LABEL).map(k=>[k,WEEK_LABEL[k]]),s.week)}</select></label>`;
    case "protokoll":{const pr=state.templates.filter(p=>p.kind==="protokoll").map(p=>[p.id,p.title]);
      return `<label class="f">Vorlage <small>optional</small><select class="field" data-sp="tplId" data-si="${i}">${selOpts(pr,s.tplId,"Ohne Vorlage, eigener Text")}</select></label>`+inp("title","Titel",s.tplId?"z. B. Kick-off {{Projekt}} {{Datum}}":"z. B. Meeting {{Projekt}} {{Datum}}")+
        (s.tplId?"":`<label class="f">Art<select class="field" data-sp="noteKind" data-si="${i}">${selOpts([["notiz","Notiz"],["protokoll","Besprechungsnotiz"]],s.noteKind)}</select></label>`)+
        area_("text",s.tplId?"Zusätzlicher Text":"Text",s.tplId?"optional, wird unter die Notiz gesetzt":"z. B. {{Notiz}}")+(s.tplId?`<p class="hint wide" style="margin:0">Die Felder der Vorlage werden beim Start mit abgefragt. Die fertige Notiz liegt danach unter „Notizen“, verknüpft mit diesem Ablauf.</p>`:"");}
  }
  return `<p class="warn">Unbekannte Schrittart „${esc(s.kind)}“. Bitte löschen.</p>`;
}
function renderFlowEditor(){
  const steps=edFlow.steps,results=steps.map((s,i)=>(RESULT_KINDS.has(s.kind)||s.kind==="entscheidung")&&s.result?[s.result,i]:null).filter(Boolean);
  const fields=flowFields(state,edFlow);
  const chips=fields.map(x=>`<button type="button" class="chip" data-ins="${esc(x.name)}">${esc(x.name)}</button>`).concat(results.map(([r])=>`<button type="button" class="chip res" data-ins="${esc(r)}" title="Ergebnis eines Schritts">${esc(r)}</button>`)).join("");
  $("#fSteps").innerHTML=(steps.length?"":`<li class="step-empty hint">Noch keine Schritte. Wähle unten, was als Erstes passieren soll.</li>`)+steps.map((s,i)=>`<li class="step-card" data-step="${i}">
      <div class="step-head"><span class="step-num">${i+1}</span><span class="step-ico">${STEP_KINDS[s.kind]?STEP_KINDS[s.kind].icon:"?"}</span><b>${esc((STEP_KINDS[s.kind]||{label:s.kind}).label)}</b>
        <input class="field step-title" data-sp="title" data-si="${i}" value="${esc(s.title)}" placeholder="Name des Schritts (optional)" aria-label="Name des Schritts">
        <span class="step-btns"><button type="button" data-mv="${i}:-1" aria-label="Nach oben"${i?"":" disabled"}>↑</button><button type="button" data-mv="${i}:1" aria-label="Nach unten"${i<steps.length-1?"":" disabled"}>↓</button><button type="button" data-del-step="${i}" aria-label="Schritt löschen" class="del">✕</button></span></div>
      <div class="step-body ph-grid">${stepBody(s,i)}</div>${s.invalid?"":edWegHtml(s,i)}</li>`).join("")+edWegNamen()+(chips?`<li class="chip-row"><span class="hint" style="margin:0">Feld einfügen:</span>${chips}</li>`:"");
  renderFlowFields(fields);renderFlowIssues();
}
function renderFlowFields(fields){
  fields=fields||flowFields(state,edFlow);
  $("#fFieldCnt").textContent=fields.length?`${fields.length}`:"";
  $("#fFields").innerHTML=fields.length?`<div class="ffield-head"><span>Feld</span><span>Pflicht</span><span>Format</span><span>Auswahl (mit Komma)</span></div>`+fields.map(x=>{const d=edFlow.fields.find(y=>normKey(y.name)===x.key)||{};
    return `<div class="ffield" data-fk="${esc(x.key)}" data-fn="${esc(x.name)}"><b>${esc(x.name)}</b><input type="checkbox" data-ff="required" aria-label="${esc(x.name)} ist Pflicht"${d.required?" checked":""}>
      <select class="field" data-ff="pattern" aria-label="Format von ${esc(x.name)}">${selOpts(Object.keys(FIELD_PATTERNS).map(k=>[k,FIELD_PATTERNS[k].label]).concat(d.pattern&&!FIELD_PATTERNS[d.pattern]?[[d.pattern,"Eigenes Muster"]]:[]),d.pattern||"","beliebig")}</select>
      <input class="field" data-ff="options" value="${esc((d.options||[]).join(", "))}" placeholder="${esc((x.options||[]).join(", ")||"frei")}" aria-label="Auswahlwerte für ${esc(x.name)}"></div>`;}).join(""):`<p class="hint" style="margin:0">Noch keine Felder. Schreib in einen Schritt z. B. {{Firma}}.</p>`;
}
function renderFlowAuto(){
  const cloud=edFlow.steps.some(s=>s.kind==="ki"&&AI_CLOUD.has(s.provider));$("#fCloudBox").hidden=!cloud;if(!cloud)edFlow.cloudOk=false;$("#fCloud").checked=!!edFlow.cloudOk;$("#fPseudo").checked=edFlow.pseudo!==false;
  const bl=headlessBlockers(edFlow),box=$("#fAuto");if(!box)return;
  if(bl.length)edFlow.ohneKlick=false;
  box.checked=!!edFlow.ohneKlick;box.disabled=!!bl.length;
  $("#fAutoHint").textContent=bl.length?`Geht nicht, weil diese Schritte eine Person brauchen: ${bl.map(tUI).join(", ")}.`:
    edFlow.ohneKlick?"Läuft dann ohne Fenster: Texte, Vorlagen, Aufgaben, Notizen und Dateien (als Anhang am Ablauf). Jeder Lauf steht unter „Läufe ohne Klick“ und lässt sich wiederholen.":
    "Nur lokale Schritte, nichts geht nach außen. Vor dem Start bleiben ein paar Sekunden zum Abbrechen.";
}
function renderFlowIssues(){renderFlowAuto();const is=flowIssues(state,edFlow);$("#fIssues").innerHTML=is.length?is.map(x=>`<span class="warn">${x.step>=0?`Schritt ${x.step+1}: `:""}${esc(x.text)}</span>`).join(""):`<span class="muted">Alles stimmig. ${edFlow.steps.length} Schritt${edFlow.steps.length===1?"":"e"}, ${flowFields(state,edFlow).length} Feld${flowFields(state,edFlow).length===1?"":"er"}.</span>`;}
function edSoon(full){clearTimeout(edTimer);edTimer=setTimeout(()=>{if(full){const a=document.activeElement,si=a&&a.dataset.si,sp=a&&a.dataset.sp,pos=a&&a.selectionStart;renderFlowEditor();if(si!==undefined){const n=$("#fSteps").querySelector(`[data-si="${si}"][data-sp="${sp}"]`);if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(x){}}}}else{renderFlowFields();renderFlowIssues();}},350);}
function readFieldRules(){
  const out=[];document.querySelectorAll("#fFields .ffield").forEach(r=>{const req=r.querySelector('[data-ff="required"]').checked,pat=r.querySelector('[data-ff="pattern"]').value,opts=r.querySelector('[data-ff="options"]').value.split(",").map(x=>x.trim()).filter(Boolean);
    if(req||pat||opts.length)out.push({name:r.dataset.fn,required:req,pattern:pat,options:opts,hint:""});});
  edFlow.fields=out;
}
$("#flowDlg").addEventListener("input",e=>{
  const t=e.target;
  if(t.id==="fTitle"){edFlow.title=t.value.trim();renderFlowIssues();return;}
  if(t.id==="fDesc"){edFlow.desc=t.value.trim();return;}
  if(t.dataset.ff){readFieldRules();renderFlowIssues();return;}
  const i=t.dataset.si,p=t.dataset.sp;if(i===undefined||!p)return;const s=edFlow.steps[Number(i)];
  if(p==="items"||p==="answers")s[p]=t.value.split("\n").map(x=>x.trim()).filter(Boolean);else s[p]=t.value;
  edSoon(p==="result"||p==="answers"||t.tagName==="SELECT");
});
$("#flowDlg").addEventListener("change",e=>{const t=e.target;if(t.id==="fAuto"){edFlow.ohneKlick=t.checked&&!headlessBlockers(edFlow).length;renderFlowAuto();return;}if(t.id==="fCloud"){edFlow.cloudOk=t.checked;renderFlowAuto();return;}if(t.id==="fPseudo"){edFlow.pseudo=t.checked;return;}if(t.dataset.ff){readFieldRules();renderFlowIssues();return;}if(t.tagName==="SELECT"&&t.dataset.sp){const s=edFlow.steps[Number(t.dataset.si)];s[t.dataset.sp]=t.value;if(t.dataset.sp==="toolId"){s.page="";s.url="";}renderFlowEditor();}});
$("#flowDlg").addEventListener("focusin",e=>{if(e.target.dataset&&e.target.dataset.sp&&e.target.dataset.sp!=="title"&&(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT"))edFocus=e.target;});
$("#flowDlg").addEventListener("mousedown",e=>{if(e.target.closest("[data-ins]"))e.preventDefault();});
$("#flowDlg").addEventListener("click",async e=>{
  const t=e.target.closest("button");if(!t)return;
  if(t.dataset.addStep){edFlow.steps.push(newStep(t.dataset.addStep));renderFlowEditor();const c=$("#fSteps").querySelector(".step-card:last-of-type .step-body .field");if(c){c.focus();c.scrollIntoView({block:"nearest"});}return;}
  if(t.dataset.mv){const [i,d]=t.dataset.mv.split(":").map(Number),j=i+d;if(j<0||j>=edFlow.steps.length)return;[edFlow.steps[i],edFlow.steps[j]]=[edFlow.steps[j],edFlow.steps[i]];renderFlowEditor();return;}
  if(t.dataset.delStep!==undefined){edFlow.steps.splice(Number(t.dataset.delStep),1);renderFlowEditor();return;}
  if(t.dataset.ins){const el=edFocus&&document.body.contains(edFocus)?edFocus:null,tok=`{{${t.dataset.ins}}}`;if(!el){copyText(tok);toast(`${tok} kopiert. Klick zuerst in ein Textfeld, dann wird es direkt eingefügt.`);return;}
    const a=el.selectionStart??el.value.length,b=el.selectionEnd??a;el.value=el.value.slice(0,a)+tok+el.value.slice(b);el.focus();el.setSelectionRange(a+tok.length,a+tok.length);el.dispatchEvent(new Event("input",{bubbles:true}));return;}
  if(t.id==="fTry"){readFieldRules();openRun(normFlow(JSON.parse(flowToJson(edFlow))),{dry:true});return;}
  if(t.id==="fExport"){downloadFile(`${fileSafe(edFlow.title||"ablauf")}.json`,flowToJson(edFlow),"application/json");return;}
  if(t.id==="fDelete"){if(!(await askConfirm(`Ablauf „${edFlow.title}“ löschen?`,"Vorlagen, Aufgaben und Notizen bleiben erhalten.","Löschen")))return;
    state.flows=state.flows.filter(f=>f.id!==edFlow.id);state.orders=state.orders.filter(o=>o.flowId!==edFlow.id);$("#flowDlg").close();commit();
    audit("ablauf-geloescht",edFlow.title,L(`Ablauf mit ${edFlow.steps.length} Schritten gelöscht.`,`Workflow with ${edFlow.steps.length} steps deleted.`),{ablauf:edFlow.id});toast("Ablauf gelöscht");return;}
  if(t.id==="fSave"){
    edFlow.title=$("#fTitle").value.trim();edFlow.desc=$("#fDesc").value.trim();readFieldRules();
    const is=flowIssues(state,edFlow);if(is.length){renderFlowIssues();toast(`Bitte zuerst klären: ${is[0].step>=0?`Schritt ${is[0].step+1}: `:""}${is[0].text}`);return;}
    const wasDraft=edFlow.status==="entwurf";edFlow.status="aktiv";if(edFlow.origin==="ki"&&wasDraft)edFlow.note="";
    const f=normFlow(JSON.parse(flowToJson(edFlow)));f.usedAt=edFlow.usedAt||0;
    const at=state.flows.findIndex(x=>x.id===f.id),before=at>=0?state.flows[at]:null;if(at>=0)state.flows[at]=f;else state.flows.push(f);
    auditFlowSave(before,f,wasDraft);
    $("#flowDlg").close();area="flow";commit();toast(wasDraft?"Freigegeben. Der Ablauf kann jetzt gestartet werden.":edFlow._new?"Ablauf angelegt":"Ablauf gespeichert");return;}
});

/* ---------- Tool standards: purpose, owner, keywords, rules ---------- */
/* one rule: text, mandatory or not, and optionally what Rosetta checks itself (used for tools and for standards) */
function ruleCheckParams(kind,c){
  c=c||{};const fld=`<input class="field" data-rcf value="${esc(c.field||"")}" placeholder="Name des Feldes, z. B. Betrag" aria-label="Name des Feldes">`,num=n=>n==null?"":String(n).replace(".",",");
  if(kind==="feld")return fld;
  if(kind==="format")return fld+`<select class="field" data-rcm aria-label="Format">${Object.keys(FIELD_PATTERNS).map(k=>`<option value="${k}"${c.pattern===k?" selected":""}>${esc(FIELD_PATTERNS[k].label)}</option>`).join("")}</select>`;
  if(kind==="auswahl")return fld+`<input class="field" data-rcv value="${esc((c.values||[]).join(", "))}" placeholder="Erlaubte Werte, mit Komma" aria-label="Erlaubte Werte">`;
  if(kind==="zahl")return fld+`<input class="field" data-rcmin value="${esc(num(c.min))}" placeholder="mindestens" inputmode="decimal" aria-label="mindestens"><input class="field" data-rcmax value="${esc(num(c.max))}" placeholder="höchstens" inputmode="decimal" aria-label="höchstens">`;
  if(kind==="ohne")return `<input class="field" data-rcw value="${esc((c.words||[]).join(", "))}" placeholder="Verbotene Wörter, mit Komma" aria-label="Verbotene Wörter">`;
  if(kind==="mit")return `<input class="field" data-rcw value="${esc((c.words||[]).join(", "))}" placeholder="Wörter, die in jeder E-Mail stehen müssen, mit Komma" aria-label="Wörter, die in jeder E-Mail stehen müssen">`;
  return "";
}
function ruleRow(r){const c=r.check||null,kind=c?c.kind:"";
  return `<div class="rule-row" data-rid="${esc(r.id||"")}"><input class="field" data-rt value="${esc(r.text||"")}" placeholder="z. B. Jeder Deal hat einen Betrag" aria-label="Regel"><label class="inline-check" style="font-weight:400"><input type="checkbox" data-rr${r.required?" checked":""}> Pflicht</label><button type="button" data-rdel aria-label="Regel entfernen">✕</button>
    <div class="rule-check"><label class="rule-check-l">Rosetta prüft selbst<select class="field" data-rc><option value="">Nein, eine Person hakt ab</option>${Object.keys(RULE_CHECKS).map(k=>`<option value="${k}"${kind===k?" selected":""}>${esc(RULE_CHECKS[k])}</option>`).join("")}</select></label><span class="rule-check-p" data-rcp>${ruleCheckParams(kind,c)}</span></div></div>`;}
/* reads the rows of one list. incomplete = a check was chosen but not filled in (nothing is saved then) */
function readRuleRows(sel){
  let incomplete=null;
  const rules=[...document.querySelectorAll(sel+" .rule-row")].map(r=>{
    const v=q=>{const el=r.querySelector(q);return el?el.value.trim():"";},kind=v("[data-rc]");
    const check=kind?normCheck({kind,field:v("[data-rcf]"),pattern:v("[data-rcm]"),values:v("[data-rcv]"),min:v("[data-rcmin]"),max:v("[data-rcmax]"),words:v("[data-rcw]")}):null;
    const text=v("[data-rt]");if(text&&kind&&!check&&!incomplete)incomplete=r;
    return {id:r.dataset.rid||uid(),text,required:r.querySelector("[data-rr]").checked,check};}).filter(r=>r.text);
  return {rules,incomplete};
}
function ruleRowsWire(sel,addBtn){
  $(addBtn).addEventListener("click",()=>{$(sel).insertAdjacentHTML("beforeend",ruleRow({required:true}));$(sel+" .rule-row:last-child [data-rt]").focus();});
  $(sel).addEventListener("click",e=>{if(e.target.closest("[data-rdel]"))e.target.closest(".rule-row").remove();});
  $(sel).addEventListener("change",e=>{if(e.target.matches("[data-rc]")){const row=e.target.closest(".rule-row"),old=row.querySelector("[data-rcf]");row.querySelector("[data-rcp]").innerHTML=ruleCheckParams(e.target.value,{field:old?old.value:""});const f=row.querySelector("[data-rcp] input");if(f)f.focus();}});
}
const RULE_INCOMPLETE="Bitte die Prüfung vervollständigen oder auf „Nein, eine Person hakt ab“ stellen.";
function fillToolStd(t){$("#oPurpose").value=t?t.purpose||"":"";$("#oOwner").value=t?t.owner||"":"";$("#oKeywords").value=t?(t.keywords||[]).join(", "):"";$("#oRules").innerHTML=(t?t.rules||[]:[]).map(ruleRow).join("");fillToolProfile(t?t.profile:null);}
function readToolStd(){
  const r=readRuleRows("#oRules");
  return {purpose:$("#oPurpose").value.trim(),owner:$("#oOwner").value.trim(),keywords:normKeywords($("#oKeywords").value),rules:normRules(r.rules),profile:readToolProfile()};
}
/* what changed in a list of rules, for the approval log (no rule text beyond the count: texts stay in the standard) */
function rulesAuditText(rules){const must=rules.filter(r=>r.required).length,auto=rules.filter(r=>r.check).length;
  return L(`${must} Pflicht-Regeln, ${rules.length-must} Empfehlungen${auto?`, ${auto} davon prüft Rosetta selbst`:""}, Regelstand ${ruleStamp(rules)||"leer"}.`,`${must} mandatory rules, ${rules.length-must} recommendations${auto?`, ${auto} of them checked by Rosetta`:""}, rule state ${ruleStamp(rules)||"empty"}.`);}
ruleRowsWire("#oRules","#oRuleAdd");
function toolStdHtml(t){
  const flows=(state.flows||[]).filter(f=>f.status!=="entwurf"&&flowTools(state,f).includes(t.id)),rules=t.rules||[];
  return (t.purpose||t.owner?`<div class="tool-std">${t.purpose?`<p><b>Wofür:</b> ${esc(t.purpose)}</p>`:""}${t.owner?`<p><b>Zuständig:</b> ${esc(t.owner)}</p>`:""}</div>`:`<p class="hint">Noch kein Zweck hinterlegt. <button class="link-btn" type="button" data-edit-tool="${esc(t.id)}">Standards ergänzen</button></p>`)+
    (rules.length?`<div class="tool-std"><b>Regeln</b><ul class="rule-list">${rules.map(r=>`<li class="${r.required?"req":""}">${esc(r.text)}${r.required?" <small>Pflicht</small>":""}${r.check?` <small class="rule-ok">Rosetta prüft: <span>${esc(checkText(r.check))}</span></small>`:""}</li>`).join("")}</ul></div>`:"")+
    (flows.length?`<div class="tool-std"><b>Abläufe mit ${esc(t.name)}</b><div class="tool-pages">${flows.map(f=>`<button class="btn small" type="button" data-flow-run="${esc(f.id)}">${ICON_PLAY}${esc(f.title)}</button>`).join("")}</div></div>`:"");
}

/* ---------- Stufe B: flows without a click (only local steps, approved per flow by a person) ---------- */
const AUTO_DELAY=8000;const autoDue=new Map();
function autoOk(o){const f=flowById(o.flowId);return !!(f&&f.status!=="entwurf"&&f.ohneKlick&&!headlessBlockers(f).length);}
function autoLeft(o){if(!autoDue.has(o.id))autoDue.set(o.id,Date.now()+AUTO_DELAY);return Math.max(0,Math.ceil((autoDue.get(o.id)-Date.now())/1000));}
/* Freigabe-Protokoll: what changed when a flow is saved; only facts, never field values */
function auditFlowSave(before,f,wasDraft){
  const steps=f.steps.length,cloud=f.steps.some(s=>s.kind==="ki"&&AI_CLOUD.has(s.provider));
  const wd=f.steps.filter(s=>s.kind==="entscheidung").length,wc=f.steps.filter(s=>s.conds.length).length,we=f.steps.filter(s=>s.onFail).length;
  const wege=flowHasPaths(f)?L(`, Entscheidungen: ${wd}, Schritte mit Bedingung: ${wc}, Fehlerpfade: ${we}`,`, decisions: ${wd}, steps with a condition: ${wc}, error paths: ${we}`):"";
  const was=before&&before.status!=="entwurf"?before:null;
  if(wasDraft||!was)audit("ablauf-freigegeben",f.title,L(`${steps} Schritte${wege}${f.ohneKlick?", ohne Klick erlaubt":""}${cloud?(f.cloudOk?", Senden an Anthropic erlaubt":", KI nur lokal"):""}.`,`${steps} steps${wege}${f.ohneKlick?", run without click allowed":""}${cloud?(f.cloudOk?", sending to Anthropic allowed":", AI local only"):""}.`),{ablauf:f.id,pruefsumme:sha256hex(flowToJson(f)).slice(0,16)});
  else{
    const changed=flowToJson(Object.assign({},was,{usedAt:0}))!==flowToJson(Object.assign({},f,{usedAt:0}));
    if(changed)audit("ablauf-geaendert",f.title,L(`${steps} Schritte${wege}${was.steps.length!==steps?` (vorher ${was.steps.length})`:""}${!!was.ohneKlick!==!!f.ohneKlick?(f.ohneKlick?", ohne Klick jetzt erlaubt":", ohne Klick nicht mehr erlaubt"):""}.`,`${steps} steps${wege}${was.steps.length!==steps?` (before ${was.steps.length})`:""}${!!was.ohneKlick!==!!f.ohneKlick?(f.ohneKlick?", run without click now allowed":", run without click no longer allowed"):""}.`),{ablauf:f.id,pruefsumme:sha256hex(flowToJson(f)).slice(0,16)});
  }
  const oldCloud=!!(was&&was.cloudOk);
  if(cloud&&f.cloudOk&&!oldCloud)audit("cloud-erlaubt",f.title,L(`KI-Schritte dürfen an Anthropic senden (${f.pseudo===false?"ohne":"mit"} Pseudonymisierung).`,`AI steps may send to Anthropic (${f.pseudo===false?"without":"with"} pseudonymization).`),{ablauf:f.id});
  if(oldCloud&&!f.cloudOk)audit("cloud-entzogen",f.title,L("KI-Schritte bleiben ab jetzt auf diesem Gerät.","AI steps stay on this device from now on."),{ablauf:f.id});
  if(cloud&&f.cloudOk&&f.pseudo===false&&!(was&&was.pseudo===false))audit("pseudonym-aus",f.title,L("Namen und Kontaktdaten gehen in diesem Ablauf im Klartext an Anthropic.","Names and contact details go to Anthropic in plain text in this workflow."),{ablauf:f.id});
  if(cloud&&was&&was.pseudo===false&&f.pseudo!==false)audit("pseudonym-an",f.title,L("Vor dem Senden an Anthropic wird wieder pseudonymisiert.","Pseudonymized again before sending to Anthropic."),{ablauf:f.id});
}
function logRun(r){state.runs=[r].concat(state.runs||[]).slice(0,50);}
function runHeadless(f,vals,from,orderId,spurActs){
  if(!spurActs&&wegSpurAn(f)){wegOhneKlick(f,vals,from,orderId);return true;}   // several ways: the app notes the beginning first, then this runs
  const base={id:uid(),flowId:f.id,title:f.title,at:new Date().toISOString(),from:from||"hand",steps:0,lines:[],errors:[],vals:Object.assign({},vals||{}),order:orderId||""};
  if(orderId)state.orders=state.orders.filter(o=>o.id!==orderId);autoDue.delete(orderId);
  const bl=headlessBlockers(f),stop=flowStop(f);
  const vmap={};flowFields(state,f).forEach(x=>{const k=Object.keys(vals||{}).find(k=>normKey(k)===x.key);if(k!==undefined)vmap[x.key]=String(vals[k]);});
  const issues=stop?[stop]:f.status==="entwurf"?["Der Ablauf ist noch ein Entwurf."]:!f.ohneKlick?["Der Ablauf ist nicht für „ohne Klick“ freigegeben."]:bl.length?[`Schritte brauchen eine Person: ${bl.join(", ")}`]:flowValueIssues(state,f,vmap).map(x=>x.text);
  const acts=issues.length?[]:resolveFlow(state,f,vmap,new Date()),files=[];
  /* mandatory rules assigned to this flow: without a person only rules Rosetta can check itself may apply */
  const hrules=RULE_SWITCH&&!issues.length?flowRules(state,f,false):[];let hauto=0;
  if(typeof teamFresh==="function"&&LIVE_SWITCH.sperre&&hrules.some(r=>r.team)&&teamFresh().state==="gelb")issues.push(L("Der Team-Standard ist nicht mehr als aktuell bestätigt. Abläufe mit Pflicht-Regeln aus dem Team brauchen dann eine Person.","The team standard is no longer confirmed as current. Workflows with mandatory team rules then need a person."));
  hrules.forEach(r=>{const ev=ruleEval(r.check,{fields:flowFields(state,f),vals:vmap,actions:acts.filter(a=>a.weg!=="nein")});
    if(ev.state==="ok")hauto++;else issues.push(ev.state==="fail"?ev.why:`Diese Pflicht-Regel braucht eine Person: ${r.text}`);});
  if(issues.length){logRun(Object.assign(base,{result:"fehler",errors:issues}));commit();toast(`„${f.title}“ lief nicht: ${issues[0]}`);return false;}
  if(spurActs)spurActs.push(...acts);
  const drop=acts.filter(a=>a.weg==="nein").length;
  acts.forEach(a=>{
    if(a.weg==="nein"){base.lines.push(L("Entfallen: ","Dropped: ")+a.title);return;}
    if(a.error)base.errors.push(`${a.title}: ${a.error}`);
    if(a.kind==="text"||a.kind==="vorlage")base.lines.push(`${a.title}: ${(a.text||"").length} Zeichen`);
    if(a.kind==="aufgabe"&&a.text){state.tasks.push({id:uid(),text:a.text,week:a.week,done:false,doneAt:0,flowId:f.id});base.lines.push(`Aufgabe angelegt (${a.weekLabel}): ${a.text}`);}
    if(a.kind==="protokoll"&&a.text.trim()){state.notes.push(normNotes([{kind:a.noteKind,title:a.noteTitle,date:a.date,text:a.text,flowId:f.id}])[0]);base.lines.push(`Notiz abgelegt: ${a.noteTitle}`);}
    if(a.kind==="datei"){if(canAttach()){files.push(new File([a.text],a.fileName,{type:"text/plain"}));base.lines.push(`Datei als Anhang am Ablauf: ${a.fileName}`);}else base.errors.push(`Datei „${a.fileName}“ übersprungen: kein Datenordner verbunden.`);}
    base.steps++;
  });
  base.result=base.errors.length?"fehler":"ok";
  const live=flowById(f.id);if(live)live.usedAt=Date.now();
  logRun(base);commit();
  audit("lauf-ohne-klick",f.title,L(`${base.steps} Schritte${drop?`, ${drop} entfallen`:""}, ${base.result==="ok"?"ohne Fehler":`${base.errors.length} Hinweise`}, ausgelöst ${base.from==="hand"?"von Hand":base.from==="mcp"?"über Claude Desktop":"durch "+base.from}${hauto?`, ${hauto} Pflicht-Regeln von Rosetta geprüft`:""}.`,`${base.steps} steps${drop?`, ${drop} dropped`:""}, ${base.result==="ok"?"no errors":`${base.errors.length} notes`}, started ${base.from==="hand"?"by hand":base.from==="mcp"?"via Claude Desktop":"by "+base.from}${hauto?`, ${hauto} mandatory rules checked by Rosetta`:""}.`)+refsAuditText(refsOfRules(hrules)),Object.assign({ablauf:f.id,schritte:base.steps,erledigt:base.result==="ok"?base.steps:base.steps-base.errors.length,fehler:base.errors.length},hauto?{geprueft:hauto,regelstand:ruleStamp(hrules)}:{},refsOfRules(hrules).length?{verweise:refsOfRules(hrules).map(refLabel)}:{}));
  if(files.length)attFiles("ablauf:"+f.id,files);
  toast(base.result==="ok"?`„${f.title}“ ohne Klick erledigt (${base.steps} Schritt${base.steps===1?"":"e"})`:`„${f.title}“ lief mit Hinweisen: ${base.errors[0]}`);
  if(base.result==="ok"&&window.RosettaFx)RosettaFx.burstAt(document.querySelector(".runs")||document.querySelector("#syncPill"),16);
  return true;
}
function autoStop(id){const o=(state.orders||[]).find(x=>x.id===id);if(!o)return;const f=flowById(o.flowId);
  state.orders=state.orders.filter(x=>x.id!==id);autoDue.delete(id);
  logRun({id:uid(),flowId:o.flowId,title:f?f.title:"",at:new Date().toISOString(),from:o.from,steps:0,lines:[],errors:["Von Hand abgebrochen"],vals:o.vals,order:o.id,result:"abgebrochen"});commit();toast("Lauf abgebrochen");}
function autoTick(){
  const due=(state.orders||[]).filter(o=>o.auto&&autoOk(o));
  [...autoDue.keys()].forEach(id=>{if(!due.some(o=>o.id===id))autoDue.delete(id);});
  due.forEach(o=>{const left=autoLeft(o);const el=document.querySelector(`[data-auto-left="${CSS.escape(o.id)}"]`);if(el)el.textContent=left+" s";
    if(left<=0){const f=flowById(o.flowId);if(f)runHeadless(f,o.vals,o.from,o.id);}});
  if(due.length&&!document.querySelector("[data-auto-left]")&&area==="flow")renderFlows();
}
setInterval(autoTick,1000);
const RUN_LABEL={ok:"erledigt",fehler:"mit Fehler",abgebrochen:"abgebrochen"};
function runsHtml(){
  const list=(state.runs||[]).slice(0,5);if(!list.length)return "";
  const when=r=>{const d=new Date(r.at);return isNaN(d)?"":d.toLocaleString(window.RosettaI18n&&RosettaI18n.lang==="en"?"en-GB":"de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});};
  return `<section class="runs" aria-label="Läufe ohne Klick"><div class="props-h"><b>Läufe ohne Klick</b> <span class="cnt">${(state.runs||[]).length}</span><span class="spacer"></span><button class="link-btn" type="button" data-runs-clear>Liste leeren</button></div>
    <ul class="runs-list">${list.map(r=>{const f=flowById(r.flowId);return `<li class="run-item ${esc(r.result)}"><span class="run-dot" aria-hidden="true"></span><details><summary><b>${esc(f?f.title:r.title||"Ablauf")}</b> <small>${esc(when(r))} · ${esc(RUN_LABEL[r.result])}${r.from==="ki"?" · von der KI":""}</small></summary>
      ${r.lines.length?`<ul class="run-lines">${r.lines.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}${r.errors.length?`<ul class="run-lines err">${r.errors.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}</details>
      ${f&&f.ohneKlick?`<button class="btn small" type="button" data-run-again="${esc(r.id)}">Wiederholen</button>`:""}</li>`;}).join("")}</ul></section>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-auto-stop],[data-auto-now],[data-run-again],[data-runs-clear]");if(!b)return;
  if(b.dataset.autoStop){autoStop(b.dataset.autoStop);return;}
  if(b.dataset.autoNow){const o=(state.orders||[]).find(x=>x.id===b.dataset.autoNow);const f=o&&flowById(o.flowId);if(f)runHeadless(f,o.vals,o.from,o.id);return;}
  if(b.dataset.runAgain){const r=(state.runs||[]).find(x=>x.id===b.dataset.runAgain);const f=r&&flowById(r.flowId);if(f)runHeadless(f,r.vals,"hand","");return;}
  if(b.hasAttribute("data-runs-clear")){state.runs=[];commit();toast("Laufliste geleert");}
});

/* ---------- wiring ---------- */
document.addEventListener("click",e=>{
  const el=e.target.closest("[data-flow-run],[data-flow-edit],[data-order-run],[data-order-drop],[data-act=add-flow]");if(!el)return;
  if(el.dataset.act==="add-flow"){openFlowDlg(null,{title:query&&area==="flow"?query.charAt(0).toUpperCase()+query.slice(1):""});return;}
  if(el.dataset.flowRun){if($("#palette").open)$("#palette").close();openRun(el.dataset.flowRun);return;}
  if(el.dataset.flowEdit){openFlowDlg(el.dataset.flowEdit);return;}
  if(el.dataset.orderRun){const o=state.orders.find(x=>x.id===el.dataset.orderRun);if(!o)return;const f=flowById(o.flowId);if(!f)return;
    if(f.status==="entwurf"){toast("Der Ablauf ist noch ein Vorschlag. Bitte zuerst prüfen und freigeben.");openFlowDlg(f.id);return;}openRun(f.id,{vals:o.vals,orderId:o.id});return;}
  if(el.dataset.orderDrop){state.orders=state.orders.filter(o=>o.id!==el.dataset.orderDrop);commit();toast("Vorbereiteten Ablauf verworfen");return;}
});
window.RosettaKern={resolveFlow:(f,v,d,path)=>resolveFlow(state,normFlow(f),v,d?new Date(d):new Date(),null,path),flowToJson:f=>flowToJson(normFlow(f)),flowIssues:f=>flowIssues(state,normFlow(f)),flowFields:f=>flowFields(state,normFlow(f)).map(x=>({name:x.name,key:x.key})),guide:q=>{const g=guide(state,q);return {flows:g.flows.map(f=>f.id),tools:g.tools.map(t=>t.id)};}};

/* ---------- Attachments (PDFs and other files) and links between flows, templates, tasks and notes ---------- */
const RISKY_EXT=new Set("exe msi bat cmd com ps1 vbs js jse wsf scr jar sh bash run bin appimage desktop py pl rb app command pkg dmg deb rpm lnk reg".split(" "));
const attExt=a=>{const m=/\.([A-Za-z0-9]{1,8})$/.exec(a.name||a.datei);return m?m[1].toLowerCase():"";};
const attsOf=owner=>(state.attachments||[]).filter(a=>a.owner===owner);
const fmtSize=n=>n>=1048576?`${(n/1048576).toFixed(1).replace(".",",")} MB`:n>=1024?`${Math.round(n/1024)} KB`:`${n} B`;
function attCount(kind,id){const n=attsOf(`${kind}:${id}`).length;return n?` <span class="clip" title="${n} Datei${n===1?"":"en"} angehängt">📎 ${n}</span>`:"";}
function canAttach(){return APP_FEATURES.includes("anhaenge")||FOLDER();}
function attChip(a,removable){
  return `<span class="att"><span class="att-ico">${esc((attExt(a)||"datei").toUpperCase())}</span><button class="att-open" type="button" data-att-open="${esc(a.id)}" title="${esc(a.name)} öffnen">${esc(a.name)}</button>${a.size?`<small>${fmtSize(a.size)}</small>`:""}${removable?`<button class="att-ki" type="button" data-att-ki="${esc(a.id)}" aria-pressed="${!!a.ki}" title="${a.ki?"Die KI darf den Inhalt lesen. Klick sperrt ihn wieder.":"Für die KI gesperrt. Klick erlaubt ihr, den Inhalt zu lesen."}">KI</button><button class="att-del" type="button" data-att-del="${esc(a.id)}" aria-label="${esc(a.name)} entfernen" title="Entfernen">✕</button>`:(a.ki?`<small class="att-ki-on" title="Die KI darf den Inhalt lesen">KI</small>`:"")}</span>`;
}
/* editable box in a dialog: list, drop zone, button */
function renderAttBox(sel,owner){
  const el=$(sel);if(!el)return;el.dataset.owner=owner||"";
  if(!owner){el.innerHTML=`<div class="att-head">Dateien <small>Nach dem ersten Speichern kannst du hier PDFs und andere Dateien anhängen.</small></div>`;return;}
  const list=attsOf(owner);
  el.innerHTML=`<div class="att-head">Dateien${list.length?` <span class="cnt">${list.length}</span>`:""} <small>PDFs, Bilder, Tabellen. Sie liegen im Datenordner unter „anhaenge“.</small></div>`+
    (list.length?`<div class="att-list">${list.map(a=>attChip(a,true)).join("")}</div>`:"")+
    (canAttach()?`<div class="att-drop" data-att-drop="${esc(owner)}"><button class="btn small" type="button" data-att-add="${esc(owner)}">Datei anhängen</button><span>oder hierher ziehen</span></div>`
      :`<p class="hint" style="margin:0">Dateien anhängen geht in der Rosetta-App oder mit verbundenem Datenordner (Speichern und Einstellungen).</p>`);
}
/* read-only list for running a flow or using a template: its own files plus those of its tools */
function renderDocs(sel,owners,label){
  const el=$(sel);if(!el)return;const seen=new Set(),list=[];
  owners.forEach(([k,id])=>{if(id)attsOf(`${k}:${id}`).forEach(a=>{if(!seen.has(a.id)){seen.add(a.id);list.push(a);}});});
  el.innerHTML=list.length?`<div class="run-docs"><div class="att-head">${esc(label)} <small>zum Nachschlagen</small></div><div class="att-list">${list.map(a=>attChip(a,false)).join("")}</div></div>`:"";
}
function refreshAtt(){document.querySelectorAll(".att-box[data-owner]").forEach(el=>{if(el.closest("dialog[open]")&&el.id!=="uAtt")renderAttBox("#"+el.id,el.dataset.owner);});}
const attPending=new Map();
function attStore(owner,items){
  const at=iso(new Date());items.forEach(it=>state.attachments.push({id:uid(),owner,name:String(it.name||it.datei),datei:String(it.datei),size:Number(it.groesse)||0,at}));
  if(items.length){commit();toast(items.length===1?`„${items[0].name}“ angehängt`:`${items.length} Dateien angehängt`);}refreshAtt();
}
window.__appAttached=(rid,items,err)=>{const owner=attPending.get(rid);attPending.delete(rid);if(err)toast(err);if(owner&&Array.isArray(items))attStore(owner,items);};
const cleanAttName=n=>{const m=/^(.*?)(\.[A-Za-z0-9]{1,8})?$/.exec(String(n).split(/[\\/]/).pop()||"datei");return ((m[1]||"datei").replace(/[^\wäöüÄÖÜß .-]+/g,"_").replace(/^[ .]+|[ .]+$/g,"").slice(0,80)||"datei")+(m[2]?m[2].toLowerCase():"");};
async function attFiles(owner,files){
  files=[...files];if(!files.length)return;
  const big=files.find(f=>f.size>50*1048576);if(big){toast(`„${big.name}“ ist größer als 50 MB.`);files=files.filter(f=>f!==big);}
  if(APP_FEATURES.includes("anhaenge")){
    for(const f of files){const rid=uid();attPending.set(rid,owner);
      const b64=await new Promise(res=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]||"");r.onerror=()=>res("");r.readAsDataURL(f);});
      appPost({type:"attach",id:rid,name:f.name,base64:b64});}
    return;
  }
  if(FOLDER()){
    try{const h=await dataDir.getDirectoryHandle("anhaenge",{create:true}),out=[];
      for(const f of files){const datei=`${Date.now().toString(16).slice(-7)}${out.length||""}-${cleanAttName(f.name)}`;const fh=await h.getFileHandle(datei,{create:true}),w=await fh.createWritable();await w.write(f);await w.close();out.push({name:f.name,datei,groesse:f.size});}
      attStore(owner,out);}catch(e){toast("Die Datei ließ sich nicht im Datenordner speichern.");}
  }
}
function attAdd(owner){
  if(APP_FEATURES.includes("anhaenge")){const rid=uid();attPending.set(rid,owner);appPost({type:"attachPick",id:rid});return;}
  const inp=document.createElement("input");inp.type="file";inp.multiple=true;inp.style.display="none";
  inp.addEventListener("change",()=>{attFiles(owner,inp.files);inp.remove();});document.body.appendChild(inp);inp.click();
}
async function attOpen(id){
  const a=(state.attachments||[]).find(x=>x.id===id);if(!a)return;
  if(APP){appPost({type:"openAttachment",datei:a.datei});return;}
  if(RISKY_EXT.has(attExt(a))){toast("Programme und Skripte öffnet Rosetta nicht direkt. Du findest die Datei im Ordner „anhaenge“.");return;}
  if(!FOLDER()){toast("Die Datei liegt im Datenordner. Bitte den Datenordner verbinden.");return;}
  try{const h=await dataDir.getDirectoryHandle("anhaenge"),f=await (await h.getFileHandle(a.datei)).getFile();const u=URL.createObjectURL(f);window.open(u,"_blank","noopener");setTimeout(()=>URL.revokeObjectURL(u),60000);}
  catch(e){toast("Diese Datei fehlt im Ordner „anhaenge“.");}
}
async function attDel(id){
  const a=(state.attachments||[]).find(x=>x.id===id);if(!a)return;
  if(!(await askConfirm(`„${a.name}“ entfernen?`,"Die Datei wird aus dem Ordner „anhaenge“ gelöscht.","Entfernen")))return;
  state.attachments=state.attachments.filter(x=>x.id!==id);
  if(!state.attachments.some(x=>x.datei===a.datei)){
    if(APP)appPost({type:"removeAttachment",datei:a.datei});
    else if(FOLDER()){try{const h=await dataDir.getDirectoryHandle("anhaenge");await h.removeEntry(a.datei);}catch(e){}}
  }
  commit();refreshAtt();
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-att-add],[data-att-open],[data-att-del],[data-att-ki]");if(!b)return;
  if(b.dataset.attKi){const a=(state.attachments||[]).find(x=>x.id===b.dataset.attKi);if(!a)return;a.ki=!a.ki;commit();refreshAtt();toast(a.ki?`„${a.name}“: Die KI darf den Inhalt lesen`:`„${a.name}“ ist für die KI wieder gesperrt`);return;}
  if(b.dataset.attAdd){attAdd(b.dataset.attAdd);return;}
  if(b.dataset.attOpen){attOpen(b.dataset.attOpen);return;}
  if(b.dataset.attDel){attDel(b.dataset.attDel);}
});
document.addEventListener("dragover",e=>{const z=e.target.closest&&e.target.closest("[data-att-drop]");if(!z)return;e.preventDefault();z.classList.add("over");});
document.addEventListener("dragleave",e=>{const z=e.target.closest&&e.target.closest("[data-att-drop]");if(z)z.classList.remove("over");});
document.addEventListener("drop",e=>{const z=e.target.closest&&e.target.closest("[data-att-drop]");if(!z)return;e.preventDefault();z.classList.remove("over");if(e.dataTransfer&&e.dataTransfer.files.length)attFiles(z.dataset.attDrop,e.dataTransfer.files);});
/* objects that are deleted take their attachment entries with them (the files stay until removed) */
function dropAttachmentsOf(owner){const n=(state.attachments||[]).length;state.attachments=(state.attachments||[]).filter(a=>a.owner!==owner);return n!==state.attachments.length;}

/* links: which flows use a template, which flow a task or note belongs to */
function flowsUsingTpl(id){return (state.flows||[]).filter(f=>f.status!=="entwurf"&&f.steps.some(s=>(s.kind==="vorlage"||s.kind==="protokoll")&&s.tplId===id));}
function linkBadges(kind,id){
  const fl=kind==="vorlage"?flowsUsingTpl(id):[];
  return (fl.length?`<span class="badge-kind" title="Verwendet in: ${esc(fl.map(f=>f.title).join(", "))}">in ${fl.length} Ablauf${fl.length===1?"":"en"}</span>`:"")+attCount(kind,id);
}
function taskFlowChip(t){const f=t.flowId&&flowById(t.flowId);return f&&!t.done?`<button class="link-chip todo-flow" type="button" data-flow-run="${esc(f.id)}" title="Ablauf „${esc(f.title)}“ starten">${ICON_PLAY}${esc(f.title)}</button>`:"";}

/* ===== Proposals of the AI (vorschlaege/): shown on top of "Abläufe", accepted or discarded by a person ===== */
function proposalTitle(o){const d=o.data||{};return str(d.titel||d.name||d.text||"Ohne Titel").replace(/\s+/g," ").slice(0,120);}
function proposalPreview(o){const d=o.data||{};
  if(o.kind==="tool")return [d.adresse,d.zweck,(Array.isArray(d.regeln)?d.regeln.length:0)?`${d.regeln.length} Regel${d.regeln.length===1?"":"n"}`:"",profileEmpty(normProfile(d.steckbrief))?"":"mit Steckbrief"].filter(Boolean).join(" · ");
  if(o.kind==="standard"){const r=Array.isArray(d.regeln)?d.regeln:[];return [STD_KINDS[str(d.art)]||"",d.wann,r.length?`${r.length} Regel${r.length===1?"":"n"}`:""].filter(Boolean).join(" · ");}
  if(o.kind==="aufgabe"){const f=d.ablauf_id&&flowById(str(d.ablauf_id));return [d.woche?`Woche ${str(d.woche).replace("-W"," KW ")}`:"diese Woche",f?`zum Ablauf ${f.title}`:""].filter(Boolean).join(" · ");}
  return str(d.text).replace(/\s+/g," ").slice(0,160);}
function proposalsHtml(){
  const list=state.proposals||[];if(!list.length)return "";
  return `<section class="props" aria-label="Vorschläge der KI"><div class="props-h"><b>Vorschläge der KI</b> <span class="cnt">${list.length}</span><span class="hint" style="margin:0">Nichts davon gilt, bevor du es übernimmst.</span></div>
    <ul class="props-list">${list.map(o=>`<li class="prop"><span class="prop-kind">${esc(PROPOSAL_KINDS[o.kind])}</span><div class="prop-main"><b>${esc(proposalTitle(o))}</b>${proposalPreview(o)?`<small>${esc(proposalPreview(o))}</small>`:""}${o.note?`<small class="prop-note">KI: ${esc(o.note)}</small>`:""}</div>
      <div class="prop-acts"><button class="btn small primary" type="button" data-prop-ok="${esc(o.id)}">Übernehmen</button><button class="btn small" type="button" data-prop-drop="${esc(o.id)}">Verwerfen</button></div></li>`).join("")}</ul></section>`;
}
function acceptProposal(id){
  const o=(state.proposals||[]).find(x=>x.id===id);if(!o)return;const d=o.data||{};
  const toolRef=v=>{v=str(v);if(!v)return "";const t=state.tools.find(x=>x.id===v)||state.tools.find(x=>normKey(x.name)===normKey(v));return t?t.id:"";};
  const flowRef=v=>{v=str(v);return v&&flowById(v)?v:"";};
  state.proposals=state.proposals.filter(x=>x.id!==id);
  if(o.kind==="vorlage"||o.kind==="prompt"){
    const art=normKey(d.art||"");const kind=o.kind==="prompt"?"prompt":art.startsWith("datei")?"filename":art.startsWith("protokoll")?"protokoll":"";
    const p=normTpl({id:uid(),title:str(d.titel).trim()||"Vorschlag der KI",text:str(d.text),subject:str(d.betreff),toolId:toolRef(d.tool_id||d.tool),kind});
    state.templates.push(p);commit();toast(`${PROPOSAL_KINDS[o.kind]} übernommen. Prüfe sie kurz.`);openTplDlg(p.id);return;}
  if(o.kind==="tool"){
    const name=str(d.name).trim().slice(0,80)||"Neues Tool";let tid=normKey(name)||uid(),n=2;while(state.tools.some(t=>t.id===tid))tid=normKey(name)+"-"+(n++);
    const web=safeUrl(str(d.adresse))&&/^https?:/i.test(str(d.adresse))?str(d.adresse):"";
    state.tools.push({id:tid,name,color:PALETTE[state.tools.length%PALETTE.length],web,app:"",note:str(d.notiz).slice(0,500),pages:[],purpose:str(d.zweck).trim().slice(0,300),owner:str(d.zustaendig).trim().slice(0,120),keywords:normKeywords(d.stichworte||[]),rules:normRules(d.regeln),profile:Object.assign(normProfile(d.steckbrief),{at:iso(new Date())})});
    commit();toast("Tool übernommen. Prüfe Adresse und Regeln.");openToolDlg(tid);return;}
  if(o.kind==="aufgabe"){
    const t=normTasks([{id:uid(),text:str(d.text).slice(0,500),week:isWeekKey(str(d.woche))?str(d.woche):weekKey(new Date()),flowId:flowRef(d.ablauf_id)}])[0];
    if(t)state.tasks.push(t);commit();toast(t?`Aufgabe übernommen (${t.week.replace("-W"," KW ")})`:"Die Aufgabe war leer");return;}
  if(o.kind==="protokoll"){
    const n=normNotes([{id:uid(),kind:NOTE_KINDS[str(d.art)]?str(d.art):"protokoll",title:str(d.titel).trim().slice(0,160)||"Protokoll",text:str(d.text),date:iso(new Date()),flowId:flowRef(d.ablauf_id)}])[0];
    if(n)state.notes.push(n);commit();toast("Notiz übernommen. Prüfe den Text.");if(n)openNoteDlg(n.id);return;}
  if(o.kind==="standard"){
    const sd=normStandards([{id:uid(),art:d.art,titel:d.titel,wann:d.wann,tool:toolRef(d.tool),stichworte:d.stichworte,regeln:d.regeln,verweise:d.verweise,updatedAt:Date.now()}])[0];
    if(sd&&sd.rules.length){state.standards=state.standards||[];state.standards.push(sd);audit("standard-geaendert",sd.title,L("Vorschlag der KI übernommen. ","AI proposal accepted. ")+rulesAuditText(sd.rules)+refsAuditText(sd.refs),Object.assign({standard:sd.id,regelstand:ruleStamp(sd.rules)},sd.refs.length?{verweise:sd.refs.map(refLabel)}:{}));commit();toast("Standard übernommen. Prüfe die Regeln.");openStdDlg(sd.id);}
    else{commit();toast("Der Standard war leer");}return;}
  commit();
}
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-prop-ok],[data-prop-drop]");if(!b)return;
  if(b.dataset.propOk){acceptProposal(b.dataset.propOk);return;}
  state.proposals=(state.proposals||[]).filter(x=>x.id!==b.dataset.propDrop);commit();toast("Vorschlag verworfen");
});
