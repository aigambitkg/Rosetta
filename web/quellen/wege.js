/* ===== Abläufe mit mehreren Wegen (Harness Schritt 3 C): „Person entscheidet“, Bedingungen, Fehlerpfad =====
   - Den Weg berechnet resolveFlow (ablauf-kern.js) aus Feldern und Entscheidungen einer Person. Diese Datei zeigt ihn an,
     nimmt Entscheidungen und Fehlermeldungen entgegen und meldet jeden Schritt der App für die Laufspur.
   - Nur Abläufe mit mehr als einem Weg hinterlassen eine Laufspur. Sie nennt Nummern (Schritt, Antwort, Bedingung ja/nein),
     nie Feldwerte und nie Wortlaut. Jede Entscheidung steht außerdem signiert im Freigabe-Protokoll.
   - Eine Zeile steht, bevor ein Schritt wirkt. Bestätigt die App sie nicht, hält der Lauf an, bis sie geschrieben ist.
   - Schalter „Entscheidungen und Bedingungen“ aus: solche Abläufe starten nicht. Eine Bedingung wird nie übergangen. ===== */
const pathsOn=()=>state.prefs.flowPaths!==false;
/* why a flow must not start: a step this version does not know, or a way that is not clear */
function flowStop(f){
  if(f.steps.some(s=>s.invalid))return L("Der Ablauf enthält einen Schritt, den diese Version von Rosetta nicht kennt. Er startet deshalb nicht.","The workflow contains a step this version of Rosetta does not know. It therefore does not start.");
  if(!flowHasPaths(f))return "";
  const x=flowIssues(state,f)[0];return x?L("Der Ablauf startet nicht. ","The workflow does not start. ")+(x.step>=0?L(`Schritt ${x.step+1}: `,`Step ${x.step+1}: `):"")+tUI(x.text):"";
}
const COND_EN={ist:"is",ist_nicht:"is not",leer:"is empty",ausgefuellt:"is filled in",mindestens:"is at least",hoechstens:"is at most"};
const condLabel=c=>isEn()?`“${c.field}” ${COND_EN[c.kind]||c.kind}${COND_KINDS[c.kind]?` “${tUI(c.value)}”`:""}`:condText(c);
const wegWert=c=>{const k=normKey(c.field),fd=run&&run.fields.find(x=>x.key===k);return fd?str(run.vals[k]).trim()||L("leer","empty"):"";};
/* each condition of a step with its result, in words; the value of a field is only shown here, never written down */
function condsHtml(a){
  return (a.conds||[]).map((c,k)=>{const t=(a.tests||[])[k],v=wegWert(c);
    return `<span class="weg-cond ${t===true?"ja":t===false?"nein":"offen"}">${esc(condLabel(c))}: <b>${esc(t===true?L("trifft zu","true"):t===false?L("trifft nicht zu","not true"):L("noch offen","still open"))}</b>${v?` <small>(${esc(L("Wert","value"))}: ${esc(v)})</small>`:""}</span>`;}).join("");
}
function wegHtml(a,i,st){
  let h="";
  if((a.conds||[]).length&&!(st==="open"&&a.weg==="ja"&&!run.dry))h+=`<div class="weg-why" data-no-i18n><b>${esc(a.weg==="nein"?L("Entfällt, weil","Dropped because"):a.weg==="offen"?L("Hängt ab von","Depends on"):L("Läuft, weil","Runs because"))}</b>${condsHtml(a)}</div>`;
  if(a.kind==="entscheidung"&&a.weg!=="nein"){
    const act=st==="cur"||run.dry&&a.weg==="ja",sel=run.dry?a.choice:run.pick;
    h+=`<fieldset class="weg-wahl"${act?"":" disabled"}><legend>${esc(a.text)}</legend>${a.answers.map((x,k)=>`<label class="weg-antwort"><input type="radio" name="weg-${i}" data-wahl="${i}:${k}"${(st==="done"?a.choice===x:sel===x)?" checked":""}> <span>${esc(x)}</span></label>`).join("")}</fieldset>`;
    if(st==="done"&&a.choice)h+=`<span class="hint" data-no-i18n>${esc(L("Entschieden: ","Decided: ")+a.choice)}</span>`;}
  if(a.onFail&&a.onFail.next==="weg"&&run.dry&&a.weg==="ja")h+=`<label class="inline-check"><input type="checkbox" data-dry-fail="${i}"${a.failed?" checked":""}> <span data-no-i18n>${esc(L("Annehmen, dass dieser Schritt nicht klappt","Assume that this step does not work"))}</span></label>`;
  if(run.failed.has(a.id)&&!run.dry)h+=`<p class="rule-stop" data-no-i18n>${esc(run.phase==="stopped"?L("Hat nicht geklappt. Der Lauf hält hier an.","Did not work. The run stops here."):L("Hat nicht geklappt. Weiter auf dem anderen Weg.","Did not work. Continuing on the other way."))}</p>`;
  else if(st==="cur"&&run.tries[a.id])h+=`<p class="rule-stop" data-no-i18n>${esc(L(`Hat nicht geklappt (Versuch ${run.tries[a.id]} von ${a.onFail.retry+1}). Du kannst es noch einmal versuchen.`,`Did not work (attempt ${run.tries[a.id]} of ${a.onFail.retry+1}). You can try again.`))}</p>`;
  return h;
}
const wegStuckHtml=()=>run.spur&&run.spur.stuck?`<p class="rule-stop" role="alert" data-no-i18n><b>${esc(L("Der Lauf hält an.","The run is on hold."))}</b> ${esc(L("Rosetta kann die Laufspur gerade nicht schreiben. Ohne sie wäre der Weg nicht nachvollziehbar.","Rosetta cannot write the run trace right now. Without it the way could not be traced."))} <button class="btn small" type="button" id="wegNochmal">${esc(L("Noch einmal versuchen","Try again"))}</button></p>`:"";

/* ---------- a decision, a failure ---------- */
/* the browser reports a closed window with a delay: ask the window itself before anything goes on */
const wegOffen=r=>run===r&&r.phase==="run"&&$("#runDlg").open;
const wegResolve=()=>{run.actions=runResolve();};
async function wegEntscheiden(){
  const r=run,a=r.actions[r.cur],k=a.answers.indexOf(r.pick);if(k<0||r.busy)return;
  r.pick="";r.choices[normKey(a.result)]=a.answers[k];r.decided++;
  audit("entscheidung",r.flow.title,L(`Schritt ${a.i+1} „${a.result}“: „${a.answers[k]}“ gewählt (Antwort ${k+1} von ${a.answers.length}).`,`Step ${a.i+1} “${a.result}”: “${a.answers[k]}” chosen (answer ${k+1} of ${a.answers.length}).`),Object.assign({ablauf:r.flow.id,schritt:a.i+1,antwort:k+1},r.spur?{lauf:r.spur.lauf}:{}));
  r.log.push(L(`Entschieden: „${a.result}“ ist „${a.answers[k]}“`,`Decided: “${a.result}” is “${a.answers[k]}”`));
  wegResolve();await wegWeiter({ergebnis:"ok",antwort:String(k+1)});
}
/* the current step is finished: write its result, then go on. Without a trace this is what the run always did. */
async function wegWeiter(daten){
  const r=run,a=r.actions[r.cur];
  if(a.onFail&&a.onFail.next==="weg"&&!r.failed.has(a.id)){r.fails[normKey(a.onFail.name)]=false;wegResolve();}
  if(daten.ergebnis!=="uebersprungen")r.done.add(r.cur);
  r.cur++;
  if(r.spur){wegEnde(r,a,daten);if(!(await wegFlush(r))||!wegOffen(r))return;}
  if(run===r&&r.phase==="run")advance();
}
/* a step did not work: try again as often as the flow allows, then take the other way or stop */
async function wegFehler(grund){
  const r=run,a=r.actions[r.cur];if(!a||!a.onFail||r.busy)return;
  const n=r.tries[a.id]=(r.tries[a.id]||0)+1;
  r.log.push(L(`Nicht geklappt: ${a.title} (Versuch ${n} von ${a.onFail.retry+1})`,`Did not work: ${a.title} (attempt ${n} of ${a.onFail.retry+1})`));
  wegEintrag(r,{ablaufschritt:a.i+1,aktion:a.kind,ergebnis:"fehler",versuch:n,grund});
  if(n<=a.onFail.retry){await wegFlush(r);if(run===r)renderRun();return;}
  r.failed.add(a.id);
  if(a.onFail.next==="weg"){r.fails[normKey(a.onFail.name)]=true;r.otherWay++;wegResolve();await wegWeiter({ergebnis:"anderer-weg"});return;}
  wegEnde(r,a,{ergebnis:"angehalten"});
  await wegSchluss(r,"fehler");if(run!==r)return;
  r.phase="stopped";commit();renderRun();
}

/* ---------- trace: every line goes through one queue, in order; the run waits until the app has confirmed it ---------- */
const wegSpurAn=f=>SPUR_APP&&flowHasPaths(f);
const wegStempel=f=>sha256hex(flowToJson(Object.assign({},f,{usedAt:0}))).slice(0,16);
const wegLaeufe=new Set();        // numbers of these runs: their lines never go to the team collection
async function wegBeginn(r){
  const x=await spurHost({aktion:"wegStart",daten:{ablauf:r.flow.id,fassung:wegStempel(r.flow),schritte:r.flow.steps.length}});
  if(!x.ok||!x.lauf)return false;
  wegLaeufe.add(x.lauf);r.spur={lauf:x.lauf,queue:[],offen:{},stuck:false};return true;
}
const wegDaten=a=>Object.assign({ablaufschritt:a.i+1,aktion:a.kind},(a.tests||[]).length?{bedingungen:a.tests.map((t,k)=>`${k+1}:${t===true?"ja":t===false?"nein":"offen"}`)}:{});
const wegEintrag=(r,daten)=>{if(r.spur)r.spur.queue.push(()=>spurHost({aktion:"weg",lauf:r.spur.lauf,phase:"eintrag",daten}));};
/* a step begins once, however often the window is drawn again */
function wegAnfang(r,a){
  if(!r.spur||a.id in r.spur.offen)return;r.spur.offen[a.id]=0;const daten=wegDaten(a);
  r.spur.queue.push(async()=>{const x=await spurHost({aktion:"weg",lauf:r.spur.lauf,phase:"start",daten});if(x.ok)r.spur.offen[a.id]=x.schritt;return x;});
}
const wegEnde=(r,a,daten)=>{if(r.spur)r.spur.queue.push(()=>spurHost({aktion:"weg",lauf:r.spur.lauf,phase:"ende",schritt:r.spur.offen[a.id],daten:Object.assign({ablaufschritt:a.i+1},daten)}));};
async function wegFlush(r){
  const s=r.spur;if(!s)return true;if(r.busy)return false;r.busy=true;let ok=true;
  while(s.queue.length){const x=await s.queue[0]();if(!x.ok){ok=false;break;}s.queue.shift();s.letzte=x;}
  r.busy=false;s.stuck=!ok;if(!ok&&run===r&&r.phase!=="closed")renderRun();return ok;
}
/* the end of a run: its last checksum goes into the signed approval log */
async function wegSchluss(r,ergebnis){
  if(!r.spur){if(ergebnis!=="fertig")audit("ablauf-weg",r.flow.title,L(`Lauf ${spurEndeText(ergebnis)}.`,`Run ${spurEndeText(ergebnis)}.`),{ablauf:r.flow.id});return true;}
  if(!r.spur.schluss){r.spur.schluss=true;r.spur.queue.push(()=>spurHost({aktion:"wegEnde",lauf:r.spur.lauf,daten:{ergebnis}}));}
  if(!(await wegFlush(r)))return false;
  const x=r.spur.letzte;if(!r.spur.fest){r.spur.fest=true;audit("ablauf-weg",r.flow.title,`${L("Lauf","Run")} ${x.lauf}, ${spurSteps(x.schritte)}, ${spurEndeText(ergebnis)}.`,{ablauf:r.flow.id,lauf:x.lauf,schritte:x.schritte,summe:x.summe});}
  return true;
}
async function wegNochmal(){const r=run;if(!(await wegFlush(r))||!wegOffen(r))return;if(r.spur.schluss&&r.phase==="run"&&r.cur<r.actions.length){r.phase="stopped";commit();renderRun();return;}advance();}
/* window closed in the middle: the run ends here, nothing goes on in the background */
function wegZu(r){if(!r||r.dry||r.probe||!r.spur||r.phase!=="run")return;r.phase="closed";const go=()=>r.busy?setTimeout(go,50):wegSchluss(r,"angehalten").then(()=>commit());go();}
/* a run without a click: the app notes its beginning first, the steps with their conditions, and the end */
async function wegOhneKlick(f,vals,from,orderId){
  if(orderId){state.orders=state.orders.filter(o=>o.id!==orderId);autoDue.delete(orderId);}
  const r={flow:f,dry:false,probe:null,phase:"auto"};
  if(!(await wegBeginn(r))){logRun({id:uid(),flowId:f.id,title:f.title,at:new Date().toISOString(),from:from||"hand",steps:0,lines:[],errors:[SPUR_FEHLT_WEG()],vals:Object.assign({},vals||{}),order:orderId||"",result:"fehler"});commit();toast(SPUR_FEHLT_WEG());return false;}
  const acts=[],ok=runHeadless(f,vals,from,orderId,acts);
  acts.forEach(a=>wegEintrag(r,Object.assign(wegDaten(a),{ergebnis:a.weg==="nein"?"entfallen":"ok"})));
  await wegSchluss(r,ok?"fertig":"fehler");return ok;
}
const SPUR_FEHLT_WEG=()=>L("Rosetta kann die Laufspur gerade nicht schreiben. Abläufe mit mehreren Wegen starten nur mit Laufspur.","Rosetta cannot write the run trace right now. Workflows with several ways only start with a trace.");

/* ---------- plain language for the view „KI-Läufe“ ---------- */
const WEG_ERG={ok:["erledigt","done"],entfallen:["entfallen","dropped"],uebersprungen:["von der Person übersprungen","skipped by the person"],fehler:["hat nicht geklappt","did not work"],"anderer-weg":["hat nicht geklappt, weiter auf dem anderen Weg","did not work, continued on the other way"],angehalten:["hat nicht geklappt, Lauf angehalten","did not work, run stopped"]};
const WEG_GRUND={person:["von der Person gemeldet","reported by the person"],"keine-antwort":["keine Antwort vom Modell","no answer from the model"],"keine-adresse":["keine gültige Adresse","no valid address"],speichern:["Datei nicht gespeichert","file not saved"]};
/* the wording comes from the flow, and only while it is exactly the flow that ran */
function wegAblauf(r){const d=((r&&r.start)||{}).daten||{},f=flowById(d.ablauf);return f&&wegStempel(f)===d.fassung?f:null;}
function wegSatz(s,d,r){
  const f=wegAblauf(r),st=f&&f.steps[(d.ablaufschritt||0)-1],kind=STEP_KINDS[d.aktion],n=d.ablaufschritt||0;
  const name=st?tUI(st.title||STEP_KINDS[st.kind].label):n>((r&&r.start||{}).daten||{}).schritte?L("Pflicht-Regeln bestätigen","Confirm mandatory rules"):kind?tUI(kind.label):"";
  const bed=(d.bedingungen||[]).map(x=>{const m=/^(\d+):(ja|nein|offen)$/.exec(str(x));if(!m)return "";const c=st&&st.conds[Number(m[1])-1];
    return `${c?condLabel(c):L(`Bedingung ${m[1]}`,`condition ${m[1]}`)}: ${m[2]==="ja"?L("trifft zu","true"):m[2]==="nein"?L("trifft nicht zu","not true"):L("noch offen","still open")}`;}).filter(Boolean);
  const wahl=d.antwort?L("Die Person hat entschieden: ","The person decided: ")+(st&&st.answers[Number(d.antwort)-1]?`„${st.answers[Number(d.antwort)-1]}“ (${L("Antwort","answer")} ${d.antwort})`:L("Antwort ","answer ")+d.antwort)+". ":"";
  const k=!d.ergebnis?"offen":d.ergebnis==="ok"?"ok":d.ergebnis==="entfallen"?"ok":d.ergebnis==="angehalten"?"schlecht":"warn";
  return {titel:L(`Schritt ${n} im Ablauf`,`Step ${n} of the workflow`)+(name?": "+name:"")+(d.versuch?L(`, Versuch ${d.versuch}`,`, attempt ${d.versuch}`):""),klasse:k,
    text:wahl+(d.ergebnis&&!(wahl&&d.ergebnis==="ok")?spurT(WEG_ERG,d.ergebnis)+(d.grund?", "+spurT(WEG_GRUND,d.grund):"")+". ":"")+(bed.length?L("Grund: ","Reason: ")+bed.join("; ")+". ":"")+(d.ziel?L("Eigener KI-Lauf: ","AI run of its own: ")+d.ziel+".":"")};
}
/* counts again, without trusting the run: is there a line for every step, and do the conditions fit the decisions taken? */
function wegLuecken(r,add){
  const start=((r.start||{}).daten)||{},ende=((r.ende||{}).daten)||{},da=new Map(),wahl={};
  r.schritte.forEach(s=>{const d=spurD(s);if(d.ergebnis&&d.ergebnis!=="fehler"){if(da.has(d.ablaufschritt))add(`Schritt ${d.ablaufschritt} des Ablaufs steht doppelt da.`,`Step ${d.ablaufschritt} of the workflow appears twice.`);da.set(d.ablaufschritt,d);}});
  if(ende.ergebnis==="fertig")for(let n=1;n<=(start.schritte||0);n++)if(!da.has(n))add(`Zu Schritt ${n} des Ablaufs steht nichts da.`,`There is no line for step ${n} of the workflow.`);
  const f=wegAblauf(r);if(!f)return;
  f.steps.forEach((s,i)=>{const d=da.get(i+1);if(!d)return;
    if((d.bedingungen||[]).length!==s.conds.length)add(`Schritt ${i+1} des Ablaufs: Die Bedingungen in der Spur passen nicht zum Ablauf.`,`Step ${i+1} of the workflow: the conditions in the trace do not match the workflow.`);
    s.conds.forEach((c,k)=>{const key=normKey(c.field),said=str((d.bedingungen||[])[k]).endsWith(":ja");if(key in wahl&&condTest(c,wahl[key])!==said)add(`Schritt ${i+1} des Ablaufs: Der Weg passt nicht zur Entscheidung „${c.field}“.`,`Step ${i+1} of the workflow: the way does not match the decision “${c.field}”.`);});
    const drop=(d.bedingungen||[]).some(x=>x.endsWith(":nein"));if(drop!==(d.ergebnis==="entfallen"))add(`Schritt ${i+1} des Ablaufs lief anders, als seine Bedingungen sagen.`,`Step ${i+1} of the workflow ran differently from what its conditions say.`);
    if(s.kind==="entscheidung")wahl[normKey(s.result)]=d.ergebnis==="entfallen"?"":s.answers[Number(d.antwort)-1]||"";
    if(s.onFail&&s.onFail.next==="weg")wahl[normKey(s.onFail.name)]=d.ergebnis==="entfallen"?"":d.ergebnis==="anderer-weg"?"ja":"nein";});
}

/* ---------- editor: when does a step run, and what happens if it does not work? ---------- */
function edWegHtml(s,i){
  if(!pathsOn()&&!s.conds.length&&!s.onFail)return "";
  const names=new Map(flowNames(edFlow).map(n=>[n.key,n])),fields=new Map(flowFields(state,edFlow).map(x=>[x.key,x])),e=t=>esc(t);
  const conds=s.conds.map((c,k)=>{const n=names.get(normKey(c.field)),fd=fields.get(normKey(c.field)),opts=n?n.values:fd&&fd.options,eq=c.kind==="ist"||c.kind==="ist_nicht",at=`data-si="${i}" data-ci="${k}"`;
    return `<div class="cond-row"><input class="field" list="wegNamen" data-cond="field" ${at} value="${e(c.field)}" placeholder="${e(L("Feld oder Entscheidung","Field or decision"))}" aria-label="${e(L("Feld oder Entscheidung","Field or decision"))}">
      <select class="field" data-cond="kind" ${at} aria-label="${e(L("Bedingung","Condition"))}">${Object.keys(COND_KINDS).map(x=>`<option value="${x}"${x===c.kind?" selected":""}>${e(isEn()?COND_EN[x]:COND_LABEL[x])}</option>`).join("")}</select>
      ${!COND_KINDS[c.kind]?"<span></span>":eq&&opts&&opts.length?`<select class="field" data-cond="value" ${at} aria-label="${e(L("Wert","Value"))}"><option value="">${e(L("Bitte wählen","Please choose"))}</option>${opts.map(x=>`<option value="${e(x)}"${x.toLowerCase()===c.value.toLowerCase()?" selected":""}>${e(n&&n.what==="fehler"?L(x,x==="ja"?"yes":"no"):x)}</option>`).join("")}</select>`:`<input class="field" data-cond="value" ${at} value="${e(c.value)}" placeholder="${e(eq?L("Wert","Value"):L("Zahl, z. B. 5000","Number, e.g. 5000"))}" aria-label="${e(L("Wert","Value"))}">`}
      <button type="button" class="del" data-cond-del="${i}:${k}" aria-label="${e(L("Bedingung entfernen","Remove condition"))}">✕</button></div>`;}).join("");
  const fl=s.onFail,fail=FAIL_KINDS.has(s.kind)||fl?`<label class="f">${e(L("Wenn es nicht klappt","If it does not work"))}<select class="field" data-fail="next" data-si="${i}">${[["",L("Stehen bleiben (wie bisher)","Stay here (as before)")],["anhalten",L("Wiederholen, dann Lauf anhalten","Repeat, then stop the run")],["weg",L("Wiederholen, dann anderer Weg","Repeat, then take another way")]].map(([v,l])=>`<option value="${v}"${(fl?fl.next:"")===v?" selected":""}>${e(l)}</option>`).join("")}</select></label>`+
    (fl?`<label class="f">${e(L("Wie oft noch einmal versuchen?","How often to try again?"))}<select class="field" data-fail="retry" data-si="${i}">${[0,1,2,3].map(n=>`<option value="${n}"${fl.retry===n?" selected":""}>${n?n+"×":e(L("gar nicht","not at all"))}</option>`).join("")}</select></label>`:"")+
    (fl&&fl.next==="weg"?`<label class="f">${e(L("Name für den anderen Weg","Name for the other way"))}<input class="field" data-fail="name" data-si="${i}" value="${e(fl.name)}"></label><p class="hint wide" style="margin:0">${e(L(`Schritte mit der Bedingung „${fl.name||"Name"}“ ist „ja“ laufen nur auf dem anderen Weg.`,`Steps with the condition “${fl.name||"name"}” is “yes” only run on the other way.`))}</p>`:""):"";
  return `<div class="step-weg" data-no-i18n>${conds?`<div class="cond-list"><b>${e(L("Läuft nur, wenn alles zutrifft:","Only runs if all of this is true:"))}</b>${conds}</div>`:""}${s.conds.length<MAX_CONDS?`<button type="button" class="link-btn" data-cond-add="${i}">${e(s.conds.length?L("+ Weitere Bedingung","+ Another condition"):L("+ Nur unter einer Bedingung","+ Only under a condition"))}</button>`:""}${fail?`<div class="ph-grid">${fail}</div>`:""}</div>`;
}
const edWegNamen=()=>`<datalist id="wegNamen">${flowFields(state,edFlow).map(x=>x.name).concat(flowNames(edFlow).filter(n=>n.what!=="ergebnis").map(n=>n.name)).map(x=>`<option value="${esc(x)}"></option>`).join("")}</datalist>`;
function edWegInput(t){
  const s=edFlow.steps[Number(t.dataset.si)];if(!s)return false;
  if(t.dataset.cond){s.conds[Number(t.dataset.ci)][t.dataset.cond]=t.value.trim();return true;}
  if(t.dataset.fail){const k=t.dataset.fail;
    if(k==="next")s.onFail=t.value?{retry:s.onFail?s.onFail.retry:1,next:t.value,name:t.value==="weg"?(s.onFail&&s.onFail.name)||L(`Fehler in Schritt ${Number(t.dataset.si)+1}`,`Error in step ${Number(t.dataset.si)+1}`):""}:null;
    else if(s.onFail)s.onFail[k]=k==="retry"?Number(t.value):t.value.trim();
    return true;}
  return false;
}
$("#flowDlg").addEventListener("input",e=>{const t=e.target;if((t.dataset.cond||t.dataset.fail)&&t.tagName==="INPUT"&&edWegInput(t))edSoon(false);});
$("#flowDlg").addEventListener("change",e=>{const t=e.target;if((t.dataset.cond||t.dataset.fail)&&edWegInput(t))renderFlowEditor();});
$("#flowDlg").addEventListener("click",e=>{const b=e.target.closest("[data-cond-add],[data-cond-del]");if(!b)return;
  if(b.dataset.condAdd!==undefined){const i=Number(b.dataset.condAdd),n=flowNames(edFlow).filter(x=>x.i<i&&x.what!=="ergebnis").pop();edFlow.steps[i].conds.push({field:n?n.name:"",kind:"ist",value:n&&n.what==="fehler"?"ja":""});renderFlowEditor();const el=[...$("#fSteps").querySelectorAll(`[data-cond="field"][data-si="${i}"]`)].pop();if(el)el.focus();return;}
  const [i,k]=b.dataset.condDel.split(":").map(Number);edFlow.steps[i].conds.splice(k,1);renderFlowEditor();});

/* ---------- wiring of the run window ---------- */
$("#runDlg").addEventListener("click",e=>{if(e.target.id==="runFail")wegFehler("person");if(e.target.id==="wegNochmal")wegNochmal();});
$("#runDlg").addEventListener("change",e=>{const t=e.target;if(!run)return;
  if(t.dataset.wahl){const [i,k]=t.dataset.wahl.split(":").map(Number),a=run.actions[i];
    if(run.dry){run.choices[normKey(a.result)]=a.answers[k];wegResolve();renderRun();const el=$("#runBody").querySelector(`[data-wahl="${i}:${k}"]`);if(el)el.focus();}
    else{run.pick=a.answers[k];$("#runNext").disabled=false;}}
  if(t.dataset.dryFail){const a=run.actions[Number(t.dataset.dryFail)];run.fails[normKey(a.onFail.name)]=t.checked;wegResolve();renderRun();}});
/* PACE: off means such flows do not start, never that their conditions are passed over */
$("#pathsOn").addEventListener("change",e=>{state.prefs.flowPaths=e.target.checked;commit();audit("einstellung",L("Entscheidungen und Bedingungen","Decisions and conditions"),e.target.checked?L("An. Abläufe können mehrere Wege haben.","On. Workflows can have several ways."):L("Aus. Abläufe mit mehreren Wegen starten nicht.","Off. Workflows with several ways do not start."));});
