/* ===== Standards: Ansicht und Editor (Daten und Regeln stehen in ablauf-kern.js) ===== */
/* ---------- view: area "Standards" ---------- */
let stdKind="",stdLaw="",stdView="list",covLaw="DSGVO";
function renderStandards(){
  const el=$("#stdArea");if(!el)return;
  if(area!=="std"){el.hidden=true;return;}
  el.hidden=false;if(stdView==="monitor"){el.innerHTML=monitorHtml();return;}if(stdView==="cover"){el.innerHTML=coverHtml();return;}if(stdView==="register"){el.innerHTML=registerHtml();return;}
  const q=normKey(query||"");
  const all=allStandards(state),laws=[...new Set(all.flatMap(s=>(s.refs||[]).map(r=>r.law)))].sort((a,b)=>a.localeCompare(b));
  if(stdLaw&&!laws.includes(stdLaw))stdLaw="";
  const list=all.filter(s=>(!stdKind||s.kind===stdKind)&&(!stdLaw||(s.refs||[]).some(r=>r.law===stdLaw))&&(!q||normKey(s.title+" "+s.when+" "+s.rules.map(r=>r.text).join(" ")+" "+refsText(s.refs||[])).includes(q)));
  const chip=(k,l)=>`<button type="button" data-std-kind="${k}" aria-pressed="${stdKind===k}">${l}</button>`;
  el.innerHTML=`<p class="hint" style="margin:0 0 10px">Standards gelten für dich und dein Team, und für eine KI, falls ihr eine nutzt. <b>Pflicht</b>-Regeln gelten in jedem Ablauf: Was Rosetta selbst prüfen kann, prüft es, den Rest hakst du vor der Freigabe ab.</p>
    <div class="std-chips">${chip("","Alle")}${Object.keys(STD_KINDS).map(k=>chip(k,STD_KINDS[k].replace("-Standard",""))).join("")}${laws.length?`<select class="field std-law" id="stdLaw" aria-label="Nach Regelwerk filtern"><option value="">Alle Regelwerke</option>${laws.map(l=>`<option value="${esc(l)}"${l===stdLaw?" selected":""} data-no-i18n>${esc(l)}</option>`).join("")}</select>`:""}<button type="button" class="cov-open" data-std-view="cover">Abdeckung zeigen</button>${(n=>`<button type="button" class="mon-open${n?" due":""}" data-std-view="monitor">${esc(L("Regel-Monitor","Rule monitor"))}${n?` <span class="cnt">${n}</span>`:""}</button>`)(ruleMonitor(state).count)}${flowById(AI_REGISTER_FLOW)||aiRegisterAll(state).length?`<button type="button" class="reg-open" data-std-view="register">KI-Register</button>`:""}${inventoryOn(state)?`<button type="button" class="reg-open" data-area="inv">Inventar</button>`:""}</div>`+
    (list.length?`<div class="std-list">`+list.map(s=>`<article class="std-card"><div class="std-top"><span class="badge-kind">${esc(STD_KINDS[s.kind])}</span><b>${esc(s.title)}</b>
      ${s.fromTool?`<button class="link-btn" type="button" data-std-tool="${esc(s.toolId)}">Im Tool bearbeiten</button>`:`<button class="link-btn" type="button" data-std-edit="${esc(s.id)}">Bearbeiten</button>`}</div>
      ${s.when?`<p class="hint" style="margin:2px 0 6px">${esc(s.when)}</p>`:""}${stdProfileHtml(s)}${refTagsHtml(s.refs)}
      <ul class="std-rules">${s.rules.map(r=>`<li class="${r.required?"must":""}">${r.required?"<b>Pflicht:</b> ":""}${esc(r.text)}${r.check?` <small class="rule-ok">Rosetta prüft: <span>${esc(checkText(r.check))}</span></small>`:""}</li>`).join("")}</ul></article>`).join("")+`</div>`
    :`<div class="empty-big"><strong>Noch keine Standards${stdKind?" dieser Art":""}</strong>Lege mit „Neuer Standard“ den ersten an, oder bitte den Chat: „Erstelle einen Prozess-Standard für Angebote“.</div>`);
}
$("#stdArea")&&$("#stdArea").addEventListener("change",e=>{if(e.target.id==="stdLaw"){stdLaw=e.target.value;renderStandards();}if(e.target.id==="covLaw"){covLaw=e.target.value;renderStandards();}});
$("#stdArea")&&$("#stdArea").addEventListener("click",e=>{
  const k=e.target.closest("[data-std-kind]");if(k){stdKind=k.dataset.stdKind;renderStandards();return;}
  const v=e.target.closest("[data-std-view]");if(v){stdView=["cover","register","monitor"].includes(v.dataset.stdView)?v.dataset.stdView:"list";renderStandards();return;}
  if(monitorClick(e))return;
  const rn=e.target.closest("[data-reg-note]");if(rn){openNoteDlg(rn.dataset.regNote);return;}
  if(e.target.closest("[data-reg-csv]")){downloadFile(L("KI-Register_","AI-register_")+iso(new Date())+".csv",registerCsv(aiRegisterAll(state)),"text/csv");return;}
  const ad=e.target.closest("[data-reg-adopt]");if(ad){const row=aiRegisterAll(state).find(r=>r.src==="notiz"&&r.id===ad.dataset.regAdopt);if(!row)return;const r=registerAdopt(state,row,iso(new Date()));
    audit("register-uebernommen",r.tool.name,(r.made?L("Neues Tool angelegt. ","New tool created. "):L("In vorhandenes Tool übernommen. ","Taken over into an existing tool. "))+profileAuditText(r.tool.profile),{tool:r.tool.id,notiz:row.id,steckbrief:profileToJson(r.tool.profile)||{}});
    commit();toast(L("In den Steckbrief übernommen. Prüfe ihn kurz.","Taken over into the profile. Give it a quick check."));openToolDlg(r.tool.id);return;}
  const cn=e.target.closest("[data-cov-new]");if(cn){const c=coverNow(),d=c&&c.rows.find(r=>r.id===cn.dataset.covNew);
    if(d)openStdDlg(null,{kind:"prozess",title:"",when:"",toolId:"",flowId:"",keywords:[],rules:[],refs:d.refs.map(x=>({law:isEn()?c.en:c.law,ref:x}))});return;}
  const cr=e.target.closest("[data-cov-run]");if(cr){openRun(cr.dataset.covRun);return;}
  const cp=e.target.closest("[data-cov-pack]");if(cp){const r=installPack(cp.dataset.covPack);commit();toast(r.flows||r.standards?`Hinzugefügt: ${r.flows} Abläufe, ${r.standards} Standards`:"Schon alles da");renderStandards();return;}
  const ed=e.target.closest("[data-std-edit]");if(ed){openStdDlg(ed.dataset.stdEdit);return;}
  const tl=e.target.closest("[data-std-tool]");if(tl){openToolDlg(tl.dataset.stdTool);return;}
});
/* ---------- Abdeckung: welche Pflichten eines Regelwerks haben Regeln, einen Ablauf und Nachweise (Logik: coverage() im Kern) ---------- */
const coverNow=()=>coverage(state,covLaw,(typeof auditCheck!=="undefined"&&auditCheck&&auditCheck.entries)||[]);
function coverHtml(){
  const laws=coverLaws();if(!laws.some(x=>x.law===covLaw))covLaw=laws[0].law;
  const c=coverNow(),en=isEn(),lawName=en?c.en:c.law,pct=c.total?Math.round(c.covered/c.total*100):0,pl=(n,de,enS)=>n===1?"":L(de,enS);
  const pk=c.pack&&PACKS.find(p=>p.id===c.pack),pkIn=pk&&pk.standards.every(s=>(state.standards||[]).some(x=>x.id===s.id));
  const label={offen:L("Offen","Open"),regeln:L("Regeln hinterlegt","Rules on file"),ablauf:L("Regeln und Ablauf","Rules and workflow")};
  const day=iso=>{const d=new Date(iso);return isNaN(d)?"":fmtDate.format(d);};
  const row=r=>`<article class="cov-row ${r.state}" data-cov-row="${esc(r.id)}"><div class="cov-top"><span class="cov-state ${r.state}">${esc(label[r.state])}</span><b data-no-i18n>${esc(en?r.en:r.de)}</b><span class="ref-tags">${r.refs.map(x=>`<span class="ref-tag" data-no-i18n>${esc(x)}</span>`).join("")}</span></div>`+
    (r.state==="offen"?`<div class="cov-line"><span class="hint">${esc(L("Noch keine Pflicht-Regel verweist auf diese Stelle.","No mandatory rule refers to this place yet."))}</span><button class="btn small" type="button" data-cov-new="${esc(r.id)}">${esc(L("Standard anlegen","Create standard"))}</button></div>`
    :`<div class="cov-line"><span class="cov-k">${esc(L("Standards:","Standards:"))}</span>${r.standards.map(s=>`<button class="link-btn" type="button" data-std-edit="${esc(s.id)}">${esc(s.title)}</button>`).join("")}</div>
      <div class="cov-line"><span class="hint">${esc(L(`${r.rules} Pflicht-Regel${pl(r.rules,"n","")}, davon prüft Rosetta ${r.checked} selbst`,`${r.rules} mandatory rule${pl(r.rules,"","s")}, ${r.checked} checked by Rosetta itself`))} · ${esc(r.proofs?L(`${r.proofs} Nachweis${pl(r.proofs,"e","")} im Freigabe-Protokoll, zuletzt am ${day(r.last)}`,`${r.proofs} record${pl(r.proofs,"","s")} in the approval log, last on ${day(r.last)}`)
        :r.state==="ablauf"?L("Noch kein Nachweis. Er entsteht bei jedem Lauf des Ablaufs.","No record yet. One is created with every run of the workflow."):L("Nachweise entstehen, sobald ein Ablauf an diesem Standard hängt.","Records are created once a workflow is linked to this standard."))}</span></div>
      ${r.flows.length?`<div class="cov-line">${r.flows.map(f=>`<button class="btn small" type="button" data-cov-run="${esc(f.id)}">${esc(L("Ablauf starten: ","Start workflow: ")+f.title)}</button>`).join("")}</div>`:""}`)+`</article>`;
  return `<div class="std-chips"><button type="button" data-std-view="list">${esc(L("Zurück zu den Standards","Back to the standards"))}</button><select class="field std-law" id="covLaw" aria-label="${esc(L("Regelwerk wählen","Choose regulation"))}">${laws.map(x=>`<option value="${esc(x.law)}"${x.law===c.law?" selected":""} data-no-i18n>${esc(en?x.en:x.law)}</option>`).join("")}</select></div>
    <section class="cov-sum"><div class="cov-sum-top"><b>${esc(L(`${c.covered} von ${c.total} Pflichten haben Regeln`,`${c.covered} of ${c.total} duties have rules`))}</b><span>${esc(L(`${c.withFlow} mit Ablauf · ${c.withProof} mit Nachweis`,`${c.withFlow} with a workflow · ${c.withProof} with a record`))}</span></div>
      <div class="cov-meter" role="img" aria-label="${pct} %"><i style="width:${pct}%"></i></div>
      <p class="hint">${esc(c.catalog?L(`Die Liste nennt die Pflichten aus ${lawName}, die in kleinen und mittleren Unternehmen am häufigsten gelten. Sie ist nicht vollständig.`,`The list names the duties from ${lawName} that most often apply in small and medium-sized companies. It is not complete.`)
        :L(`Für ${lawName} gibt es noch kein fertiges Paket. Die Liste zeigt häufig genutzte Stellen, nicht alle Pflichten.`,`There is no ready-made pack for ${lawName} yet. The list shows frequently used places, not all duties.`))} ${esc(L("Die Abdeckung zeigt, wofür ihr in Rosetta Regeln, Abläufe und Nachweise habt. Sie ist keine Rechtsberatung und keine Bestätigung, dass ihr das Regelwerk einhaltet.","Coverage shows what you have rules, workflows and records for in Rosetta. It is not legal advice and does not confirm that you comply with the regulation."))}</p></section>`+
    (c.pack==="aiact"&&(flowById(AI_REGISTER_FLOW)||aiRegisterAll(state).length)?`<div class="std-chips"><button type="button" class="reg-open" data-std-view="register">${esc(L(`KI-Register öffnen (${aiRegisterAll(state).length})`,`Open AI register (${aiRegisterAll(state).length})`))}</button></div>`:"")+coverInvHtml(c)+
    (pk&&!pkIn?`<section class="team-card news cov-pack"><div><b>${esc(L("Fertiges Paket: ","Ready-made pack: ")+packEn(pk.title,"title"))}</b><p>${esc(L(`${pk.standards.length} Standards und ${pk.flows.length} Abläufe decken jede Zeile dieser Liste ab. Nichts wird überschrieben, du kannst danach alles anpassen.`,`${pk.standards.length} standards and ${pk.flows.length} workflows cover every line of this list. Nothing is overwritten, and you can adjust everything afterwards.`))}</p></div>
      <div class="team-acts"><button class="btn primary" type="button" data-cov-pack="${esc(pk.id)}">${esc(L("Paket hinzufügen","Add pack"))}</button></div></section>`:"")+
    `<div class="cov-list">${c.rows.map(row).join("")}</div>`;
}
/* ---------- KI-Register: jüngster Eintrag je KI-System aus dem Ablauf „KI-System ins KI-Register aufnehmen“ (Logik: aiRegister() im Kern) ---------- */
function registerHtml(){
  const rows=aiRegisterAll(state),has=!!flowById(AI_REGISTER_FLOW),pk=PACKS.find(p=>p.id==="aiact"),on=inventoryOn(state),old=rows.filter(r=>r.src==="notiz").length;
  const att=rows.filter(regAttention).length,active=rows.filter(r=>!r.gone).length,day=v=>isEn()?v:isoToDe(v);
  const head=`<div class="std-chips"><button type="button" data-std-view="list">${esc(L("Zurück zu den Standards","Back to the standards"))}</button>${on?`<button type="button" class="reg-open" data-act="add-tool">${esc(L("KI-System als Tool erfassen","Record an AI system as a tool"))}</button><button type="button" data-area="inv">${esc(L("Inventar und Landkarte","Inventory and map"))}</button>`:""}${has?`<button type="button" class="${on?"":"reg-open"}" data-cov-run="${AI_REGISTER_FLOW}">${esc(on?L("Mit dem Ablauf erfassen","Record with the workflow"):L("KI-System erfassen","Record an AI system"))}</button>`:""}${rows.length?`<button type="button" data-reg-csv>${esc(L("Als Tabelle (CSV) speichern","Save as table (CSV)"))}</button>`:""}</div>`;
  const sum=`<section class="cov-sum"><div class="cov-sum-top"><b>${esc(L(`${rows.length} KI-System${rows.length===1?"":"e"} im KI-Register`,`${rows.length} AI system${rows.length===1?"":"s"} in the AI register`))}</b><span>${esc(L(`${active} in Nutzung oder geplant · ${att} mit Hochrisiko oder unklar`,`${active} in use or planned · ${att} high-risk or unclear`))}</span></div>
    <p class="hint">${esc(on?L("Das Register liest die Steckbriefe aller Tools mit der Art „KI-System“ oder „Tool mit KI-Funktion“. Ältere Einträge aus dem Ablauf „KI-System ins KI-Register aufnehmen“ bleiben lesbar und lassen sich mit einem Klick in einen Steckbrief übernehmen; die Notiz bleibt erhalten. Das Register liegt nur bei euch. Die Risikoklasse tragt ihr selbst ein: Rosetta stuft nicht ein und ersetzt keine Rechtsberatung.","The register reads the profiles of all tools of the type “AI system” or “Tool with an AI feature”. Older entries from the workflow “Add an AI system to the AI register” stay readable and can be taken over into a profile with one click; the note is kept. The register stays with you. You enter the risk class yourselves: Rosetta does not classify and is not legal advice.")
      :L("Jeder Lauf von „KI-System ins KI-Register aufnehmen“ legt einen Eintrag unter Notizen ab; hier steht der jüngste je KI-System. Ändert sich etwas, erfasst das System einfach neu. Das Register liegt nur bei euch. Die Risikoklasse trägt ihr selbst ein: Rosetta stuft nicht ein und ersetzt keine Rechtsberatung.","Every run of “Add an AI system to the AI register” leaves an entry under Notes; this list shows the latest one per AI system. If something changes, simply record the system again. The register stays with you. You enter the risk class yourselves: Rosetta does not classify and is not legal advice."))}</p></section>`;
  const offer=!has&&pk&&!on?`<section class="team-card news cov-pack"><div><b>${esc(L("Fertiges Paket: ","Ready-made pack: ")+packEn(pk.title,"title"))}</b><p>${esc(L("Das Paket bringt den Ablauf für das KI-Register mit, dazu Schulung, Kennzeichnung, Vorfälle und den Hochrisiko-Check.","The pack brings the workflow for the AI register, plus training, labelling, incidents and the high-risk check."))}</p></div><div class="team-acts"><button class="btn primary" type="button" data-cov-pack="aiact">${esc(L("Paket hinzufügen","Add pack"))}</button></div></section>`:"";
  if(!rows.length)return head+sum+offer+`<div class="empty-big"><strong>${esc(L("Noch kein KI-System erfasst","No AI system recorded yet"))}</strong>${esc(L("Erfasse jedes KI-Tool, das ihr nutzt oder plant, auch kostenlose Tools und KI-Funktionen in vorhandener Software.","Record every AI tool you use or plan to use, including free tools and AI features in existing software."))}${on?" "+esc(L("Wähle dazu im Steckbrief eines Tools die Art „KI-System“ oder „Tool mit KI-Funktion“.","To do so, choose the type “AI system” or “Tool with an AI feature” in a tool's profile.")):""}</div>`;
  const th=[L("KI-System","AI system"),L("Wofür","Purpose"),L("Risikoklasse","Risk class"),L("Verantwortlich","Responsible"),L("Status","Status"),L("Stand","As of")].concat(on&&old?[L("Quelle","Source")]:[]);
  return head+sum+offer+`<div class="reg-wrap"><table class="reg-table"><thead><tr>${th.map(t=>`<th>${esc(t)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr class="${regAttention(r)?"reg-att":""}${r.gone?" reg-gone":""}" data-reg-row="${esc(r.name)}" data-reg-src="${r.src}">
    <td><button class="link-btn" type="button" ${r.src==="steckbrief"?`data-edit-tool="${esc(r.toolId)}"`:`data-reg-note="${esc(r.id)}"`} data-no-i18n>${esc(r.name)}</button>${r.provider?`<small data-no-i18n>${esc(r.provider)}</small>`:""}</td><td data-no-i18n>${esc(r.purpose||"")}</td><td data-no-i18n><span class="reg-risk">${esc(r.risk||(r.src==="steckbrief"?L("Noch nicht eingestuft","Not classified yet"):""))}</span></td><td data-no-i18n>${esc(r.owner||"")}</td><td data-no-i18n>${esc(r.status||"")}</td><td data-no-i18n>${esc(day(r.date))}</td>${on&&old?`<td>${r.src==="notiz"?`<button class="btn small" type="button" data-reg-adopt="${esc(r.id)}">${esc(L("In Steckbrief übernehmen","Take over into profile"))}</button>`:esc(L("Steckbrief","Profile"))}</td>`:""}</tr>`).join("")}</tbody></table></div>`;
}
/* the coverage view points to the inventory entries that belong to a regulation */
function coverInvHtml(c){
  if(!inventoryOn(state)||!["DSGVO","EU AI Act"].includes(c.law))return "";const inv=inventory(state,[]);let text="";
  if(c.law==="DSGVO"){const pd=inv.rows.filter(r=>r.p.data.includes("personenbezogen")||r.p.data.includes("besondere")),no=pd.filter(r=>r.gaps.includes("avv")).length;
    text=L(`Inventar: ${pd.length} ${pd.length===1?"Tool":"Tools"} mit personenbezogenen Daten, davon ${no} ohne Vertrag zur Auftragsverarbeitung (Art. 28, 30).`,`Inventory: ${pd.length} ${pd.length===1?"tool":"tools"} with personal data, ${no} of them without a data processing agreement (Art. 28, 30).`);}
  else{const no=inv.rows.filter(r=>r.gaps.includes("register")).length;text=L(`Inventar: ${inv.ai} ${inv.ai===1?"Tool":"Tools"} mit KI, davon ${no} ohne Risikoklasse (Art. 6, 50).`,`Inventory: ${inv.ai} ${inv.ai===1?"tool":"tools"} with AI, ${no} of them without a risk class (Art. 6, 50).`);}
  return `<div class="cov-line cov-inv"><span class="hint">${esc(text)}</span><button class="btn small" type="button" data-area="inv">${esc(L("Inventar öffnen","Open inventory"))}</button></div>`;
}
function registerCsv(rows){
  const q=v=>{v=str(v);return /[;"\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;};
  return "\ufeff"+[AI_REGISTER_COLS.map(c=>L(c[1],c[2])).concat([L("Stand","As of")]).join(";")].concat(rows.map(r=>AI_REGISTER_COLS.map(c=>r[c[0]]||"").concat([r.date]).map(q).join(";"))).join("\r\n")+"\r\n";
}
let editingStd=null;
function openStdDlg(id,preset){
  const s=id?(state.standards||[]).find(x=>x.id===id):null;editingStd=s?s.id:null;const p=s||preset||{kind:stdKind||"prozess",title:"",when:"",toolId:"",flowId:"",keywords:[],rules:[],refs:stdLaw?[{law:stdLaw,ref:""}]:[]};
  $("#stdH").textContent=s?"Standard bearbeiten":"Neuer Standard";
  $("#sKind").value=p.kind;$("#sTitle").value=p.title;$("#sWhen").value=p.when;$("#sKeys").value=(p.keywords||[]).join(", ");
  $("#sTool").innerHTML=`<option value="">Kein bestimmtes Tool</option>`+state.tools.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");$("#sTool").value=p.toolId||"";
  $("#sFlow").innerHTML=`<option value="">Kein bestimmter Ablauf</option>`+(state.flows||[]).map(f=>`<option value="${esc(f.id)}">${esc(f.title)}</option>`).join("");$("#sFlow").value=p.flowId||"";
  $("#sRules").innerHTML=p.rules.map(ruleRow).join("")||ruleRow({required:true});
  stdProfileFill(s,p);
  stdRefs=normRefs(p.refs||[]);$("#sRefBox").open=stdRefs.length>0;refLawSelect();renderStdRefs();
  $("#sDelete").hidden=!s;stdHint();$("#stdDlg").showModal();
}
function stdHint(){$("#sKindHint").textContent=STD_HINT[$("#sKind").value]||"";}
function stdFromDlg(){
  return normStandards([{id:editingStd||uid(),kind:$("#sKind").value,title:$("#sTitle").value,when:$("#sWhen").value,toolId:$("#sTool").value,flowId:$("#sFlow").value,
    keywords:$("#sKeys").value.split(",").map(x=>x.trim()).filter(Boolean),rules:readRuleRows("#sRules").rules,refs:stdRefs,updatedAt:Date.now(),
    owner:$("#sOwner")?$("#sOwner").value:"",status:$("#sStatus")?$("#sStatus").value:"gueltig",review:$("#sReview")?$("#sReview").value:""}])[0];
}
if($("#stdDlg")){
  $("#sKind").addEventListener("change",stdHint);
  ruleRowsWire("#sRules","#sRuleAdd");
  $("#sSave").addEventListener("click",()=>{const s=stdFromDlg();if(!s){toast("Bitte einen Titel eingeben");return;}if(!s.rules.length){toast("Bitte mindestens eine Regel eintragen");return;}
    {const bad=readRuleRows("#sRules").incomplete;if(bad){toast(RULE_INCOMPLETE);const el=bad.querySelector("[data-rcp] input");if(el)el.focus();return;}}
    state.standards=state.standards||[];const i=state.standards.findIndex(x=>x.id===s.id),was=i>=0?state.standards[i]:null;
    stdStampVersion(s,was);if(i>=0)state.standards[i]=s;else state.standards.push(s);
    /* who changed which standard when belongs in the approval log; the rule texts themselves stay in the standard */
    if(!was||ruleStamp(was.rules)!==ruleStamp(s.rules)||was.title!==s.title||was.flowId!==s.flowId||was.toolId!==s.toolId||refsText(was.refs||[])!==refsText(s.refs)||was.status!==s.status||was.owner!==s.owner||was.review!==s.review)
      audit("standard-geaendert",s.title,(was?"":L("Neu angelegt. ","Newly created. "))+rulesAuditText(s.rules)+stdProfileAuditText(s)+refsAuditText(s.refs),Object.assign({standard:s.id,regelstand:ruleStamp(s.rules),vorher:was?ruleStamp(was.rules):"",version:s.version,status:s.status},s.refs.length?{verweise:s.refs.map(refLabel)}:{}));
    commit();$("#stdDlg").close();toast("Standard gespeichert");});
  $("#sDelete").addEventListener("click",async()=>{if(!editingStd||!(await askConfirm("Diesen Standard löschen?","","Löschen")))return;const was=state.standards.find(x=>x.id===editingStd);state.standards=state.standards.filter(x=>x.id!==editingStd);
    if(was)audit("standard-geloescht",was.title,rulesAuditText(was.rules),{standard:was.id,regelstand:ruleStamp(was.rules)});commit();$("#stdDlg").close();});
  $("#sCancel").addEventListener("click",()=>$("#stdDlg").close());
}

/* ---------- Compliance-Verweise im Standard-Editor: Regelwerk wählen, Artikel anklicken oder eintragen ---------- */
let stdRefs=[];
const REF_OWN="__eigenes";
const refTagsHtml=refs=>(refs||[]).length?`<div class="ref-tags" aria-label="Compliance-Verweise">${refs.map(r=>`<span class="ref-tag" data-no-i18n>${esc(refLabel(r))}</span>`).join("")}</div>`:"";
const refsAuditText=refs=>(refs||[]).length?L(` Dient: ${refsText(refs)}.`,` Serves: ${refsText(refs)}.`):"";
function refLawSelect(){
  const own=[...new Set((state.standards||[]).flatMap(s=>(s.refs||[]).map(r=>r.law)))].filter(l=>!REF_LAWS.some(x=>x.law===l||x.en===l));
  $("#sRefLaw").innerHTML=REF_LAWS.map(x=>{const n=isEn()?x.en:x.law;return `<option value="${esc(n)}" data-no-i18n>${esc(n)}</option>`;}).join("")+own.map(l=>`<option value="${esc(l)}" data-no-i18n>${esc(l)}</option>`).join("")+`<option value="${REF_OWN}">Anderes Regelwerk …</option>`;
  $("#sRefLawOwn").hidden=true;$("#sRefLawOwn").value="";$("#sRefArt").value="";refSuggest();
}
const refLawNow=()=>$("#sRefLaw").value===REF_OWN?$("#sRefLawOwn").value.trim():$("#sRefLaw").value;
function refSuggest(){
  const law=refLawNow(),cat=REF_LAWS.find(x=>x.law===law||x.en===law),have=new Set(stdRefs.map(r=>normKey(refLabel(r))));
  const items=cat?cat.refs.filter(([r])=>!have.has(normKey(law+" "+r))):[];
  $("#sRefSuggest").innerHTML=items.length?`<span class="hint" style="margin:0">Häufig, ein Klick fügt hinzu:</span>`+items.map(([r,de,en])=>`<button type="button" class="ref-pick" data-ref-pick="${esc(r)}"><b data-no-i18n>${esc(r)}</b> <span data-no-i18n>${esc(isEn()?en:de)}</span></button>`).join(""):"";
}
function renderStdRefs(){
  $("#sRefs").innerHTML=stdRefs.map((r,i)=>`<span class="ref-tag"><span data-no-i18n>${esc(refLabel(r))}</span><button type="button" class="ref-del" data-ref-del="${i}" aria-label="Verweis entfernen">×</button></span>`).join("")||`<span class="hint" style="margin:0">Noch keine Verweise.</span>`;
  $("#sRefCnt").textContent=stdRefs.length?String(stdRefs.length):"";refSuggest();
}
function addStdRef(law,ref){
  law=str(law).trim();ref=str(ref).trim();if(!law){toast("Bitte ein Regelwerk wählen oder eintragen");return false;}
  const before=stdRefs.length;stdRefs=normRefs(stdRefs.concat([{law,ref}]));
  if(stdRefs.length===before){toast("Diesen Verweis gibt es schon");return false;}
  renderStdRefs();return true;
}
if($("#stdDlg")){
  $("#sRefLaw").addEventListener("change",()=>{const own=$("#sRefLaw").value===REF_OWN;$("#sRefLawOwn").hidden=!own;if(own)$("#sRefLawOwn").focus();refSuggest();});
  $("#sRefLawOwn").addEventListener("input",refSuggest);
  $("#sRefAdd").addEventListener("click",()=>{if(addStdRef(refLawNow(),$("#sRefArt").value)){$("#sRefArt").value="";$("#sRefArt").focus();}});
  $("#sRefArt").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#sRefAdd").click();}});
  $("#sRefSuggest").addEventListener("click",e=>{const b=e.target.closest("[data-ref-pick]");if(b)addStdRef(refLawNow(),b.dataset.refPick);});
  $("#sRefs").addEventListener("click",e=>{const b=e.target.closest("[data-ref-del]");if(b){stdRefs.splice(Number(b.dataset.refDel),1);renderStdRefs();}});
}

/* ===== Lebende Regeln: Steckbrief je Standard und Regel-Monitor =====
   Steckbrief: verantwortliche Person, Version (zählt bei jeder Änderung der Regeln hoch), gültig ab, nächste Prüfung, Status.
   Regel-Monitor: eine Liste "fällig" für die Person, die Regeln pflegt. Alles wird auf diesem Rechner gerechnet. */
const dayText=v=>isEn()?v:isoToDe(v);
const stdStatusName=k=>(STD_STATUS[k]||STD_STATUS.gueltig)[isEn()?1:0];
const stdReviewDue=(s,today)=>!!(s.review&&s.review<=(today||iso(new Date())));
function stdProfileHtml(s){
  if(s.fromTool)return "";
  const bits=[];if(s.owner)bits.push(L("Verantwortlich: ","Responsible: ")+s.owner);
  bits.push(L("Version ","Version ")+(s.version||1));if(s.validFrom)bits.push(L("gültig ab ","valid from ")+dayText(s.validFrom));if(s.review)bits.push(L("nächste Prüfung ","next review ")+dayText(s.review));
  const st=s.status&&s.status!=="gueltig"?`<span class="std-state ${esc(s.status)}">${esc(stdStatusName(s.status))}</span>`:stdReviewDue(s)?`<span class="std-state faellig">${esc(L("Prüfung fällig","Review due"))}</span>`:"";
  return `<p class="std-profile-line" data-no-i18n>${st}${esc(bits.join(" · "))}${s.status==="entwurf"?esc(L(" · gilt noch nicht"," · not in force yet")):s.status==="ausgelaufen"?esc(L(" · gilt nicht mehr"," · no longer in force")):""}</p>`;
}
function stdProfileFill(s,p){
  const el=$("#sProfile");if(!el)return;const today=iso(new Date());
  el.innerHTML=`<label class="f">${esc(L("Verantwortlich","Responsible"))} <small>${esc(L("wer pflegt die Regeln?","who maintains the rules?"))}</small><input class="field" id="sOwner" maxlength="120" autocomplete="off" data-no-i18n value="${esc(p.owner||"")}"></label>
    <label class="f">${esc(L("Nächste Prüfung","Next review"))}<input class="field" type="date" id="sReview" value="${esc(p.review||(s?"":dayPlusMonths(today,REVIEW_MONTHS)))}"></label>
    <label class="f">${esc(L("Status","Status"))}<select class="field" id="sStatus">${Object.keys(STD_STATUS).map(k=>`<option value="${k}"${(p.status||"gueltig")===k?" selected":""}>${esc(stdStatusName(k))}</option>`).join("")}</select></label>
    <span class="hint" style="margin:0;grid-column:1/-1" data-no-i18n>${esc(s?L(`Version ${s.version||1}${s.validFrom?`, gültig ab ${dayText(s.validFrom)}`:""}. Ändern sich die Regeln, zählt Rosetta die Version beim Speichern hoch.`,`Version ${s.version||1}${s.validFrom?`, valid from ${dayText(s.validFrom)}`:""}. When the rules change, Rosetta raises the version on saving.`):L("Nur gültige Standards greifen in Abläufen. Ein Entwurf gilt noch nicht, ein ausgelaufener nicht mehr.","Only valid standards apply in workflows. A draft is not in force yet, a retired one no longer."))}</span>`;
}
/* version and "valid from" follow the rules: a new stamp of the rules is a new version */
function stdStampVersion(s,was){
  const today=iso(new Date());
  if(!was){s.version=1;s.validFrom=today;return;}
  s.packStamp=was.packStamp||"";
  const changed=ruleStamp(was.rules)!==ruleStamp(s.rules);
  s.version=(was.version||1)+(changed?1:0);s.validFrom=changed||!was.validFrom?today:was.validFrom;
}
const stdProfileAuditText=s=>" "+L(`Version ${s.version||1}, Status ${stdStatusName(s.status)}${s.owner?", verantwortliche Person hinterlegt":", ohne verantwortliche Person"}${s.review?`, nächste Prüfung ${dayText(s.review)}`:""}.`,`Version ${s.version||1}, status ${stdStatusName(s.status)}${s.owner?", responsible person on file":", no responsible person"}${s.review?`, next review ${dayText(s.review)}`:""}.`);
/* what is due: review date reached, nobody responsible, pack rules that differ from the pack as shipped now */
function ruleMonitor(st,today){
  today=today||iso(new Date());
  const own=(st.standards||[]).filter(s=>!s.team&&s.status!=="ausgelaufen");
  const due=own.filter(s=>s.status==="gueltig"&&stdReviewDue(s,today));
  const open=own.filter(s=>s.status==="gueltig"&&(!s.owner||!s.review)&&!due.includes(s)).map(s=>({id:s.id,title:s.title,owner:!s.owner,review:!s.review}))
    .concat((st.tools||[]).filter(t=>!t.team&&(t.rules||[]).length&&!str(t.owner).trim()).map(t=>({id:"tool:"+t.id,title:t.name,owner:true,review:false,tool:t.id})));
  const drafts=own.filter(s=>s.status==="entwurf");
  const pack=[];
  own.forEach(s=>{const p=typeof packStdNow==="function"?packStdNow(s.id):null;if(!p)return;const cur=ruleStamp(s.rules);
    if(p.stamps.includes(cur))return;                                   /* same as the pack today */
    if(s.packStamp&&p.stamps.includes(s.packStamp))return;              /* the pack did not change: the person adjusted the rules on purpose */
    const fl=s.flowId&&(st.flows||[]).find(f=>f.id===s.flowId);
    pack.push({id:s.id,title:s.title,pack:p.pack.id,packTitle:p.pack.title,newer:!!s.packStamp,flow:fl?fl.title:""});});
  return {today,due,open,drafts,pack,count:due.length+open.length+pack.length};
}
function monitorHtml(){
  const m=ruleMonitor(state),t=typeof team==="function"?team():{};
  const sec=(title,hint,rows)=>rows?`<h3 class="mgmt-h">${esc(title)}</h3><p class="hint" style="margin:0 0 6px">${esc(hint)}</p><div class="cov-list">${rows}</div>`:"";
  const edit=(id,tool)=>tool?`<button class="btn small" type="button" data-std-tool="${esc(tool)}">${esc(L("Im Tool eintragen","Enter at the tool"))}</button>`:`<button class="btn small" type="button" data-std-edit="${esc(id)}">${esc(L("Bearbeiten","Edit"))}</button>`;
  const row=(cls,title,text,acts,id)=>`<article class="cov-row ${cls}" data-mon-row="${esc(id)}"><div class="cov-top"><b data-no-i18n>${esc(title)}</b></div><div class="cov-line"><span class="hint" data-no-i18n>${esc(text)}</span>${acts}</div></article>`;
  const seal=typeof teamFresh==="function"?teamFresh():{state:"ohne"};
  const sealHtml=t.role==="nutzen"&&seal.state!=="ohne"?`<section class="team-card ${seal.state==="gelb"?"warn fresh-gelb":"fresh-gruen"}" data-fresh="${seal.state}"><div><b>${esc(seal.title)}</b><p data-no-i18n>${esc(seal.text)}</p></div></section>`:"";
  const head=`<div class="std-chips"><button type="button" data-std-view="list">${esc(L("Zurück zu den Standards","Back to the standards"))}</button></div>
    <section class="cov-sum"><div class="cov-sum-top"><b>${esc(m.count?L(`${m.count} ${m.count===1?"Punkt ist":"Punkte sind"} fällig`,`${m.count} ${m.count===1?"item is":"items are"} due`):L("Nichts fällig. Alle Regeln sind gepflegt.","Nothing due. All rules are maintained."))}</b><span>${esc(L(`${m.due.length} Prüfung fällig · ${m.open.length} ohne Verantwortung oder Prüfdatum · ${m.pack.length} mit Abweichung vom Paket`,`${m.due.length} review due · ${m.open.length} without responsible person or review date · ${m.pack.length} differing from the pack`))}</span></div>
      <p class="hint">${esc(L("Der Regel-Monitor zeigt, welche deiner Regeln Pflege brauchen. Er rechnet nur auf diesem Rechner und sendet nichts. Regeln aus dem Team-Standard pflegt die Person, die ihn gestaltet.","The rule monitor shows which of your rules need care. It calculates on this computer only and sends nothing. Rules from the team standard are maintained by the person who designs it."))}</p></section>`;
  const due=m.due.map(s=>row("offen",s.title,L(`Nächste Prüfung war am ${dayText(s.review)}${s.owner?`, verantwortlich: ${s.owner}`:""}. Stimmen die Regeln noch?`,`Next review was on ${dayText(s.review)}${s.owner?`, responsible: ${s.owner}`:""}. Are the rules still right?`),
    `<button class="btn small primary" type="button" data-mon-ok="${esc(s.id)}">${esc(L("Geprüft, passt weiter","Reviewed, still fits"))}</button>${edit(s.id)}`,s.id)).join("");
  const open=m.open.map(o=>row("regeln",o.title,o.owner&&o.review?L("Ohne verantwortliche Person und ohne Prüfdatum.","No responsible person and no review date."):o.owner?L("Ohne verantwortliche Person.","No responsible person."):L("Ohne Prüfdatum.","No review date."),edit(o.id,o.tool),o.id)).join("");
  const bulk=m.open.length>1?`<div class="mon-bulk"><input class="field" id="monOwner" maxlength="120" autocomplete="off" placeholder="${esc(L("Name der verantwortlichen Person","Name of the responsible person"))}" aria-label="${esc(L("Name der verantwortlichen Person","Name of the responsible person"))}"><button class="btn small" type="button" data-mon-bulk>${esc(L(`Bei allen ${m.open.length} eintragen, Prüfung in ${REVIEW_MONTHS} Monaten`,`Enter for all ${m.open.length}, review in ${REVIEW_MONTHS} months`))}</button></div>`:"";
  const pack=m.pack.map(p=>row("regeln",p.title,(p.newer?L(`Das Paket „${packEn(p.packTitle,"title")}“ hat inzwischen eine neuere Fassung dieser Regeln.`,`The pack “${packEn(p.packTitle,"title")}” now has a newer version of these rules.`):L(`Die Regeln weichen vom Paket „${packEn(p.packTitle,"title")}“ ab: selbst angepasst oder aus einer älteren Paket-Version.`,`The rules differ from the pack “${packEn(p.packTitle,"title")}”: adjusted by you or from an older pack version.`))+(p.flow?L(` Betrifft den Ablauf „${p.flow}“.`,` Affects the workflow “${p.flow}”.`):""),
    `<button class="btn small primary" type="button" data-mon-pack="${esc(p.id)}">${esc(L("Paket-Fassung übernehmen","Take the pack version"))}</button><button class="btn small" type="button" data-mon-keep="${esc(p.id)}">${esc(L("Meine Fassung behalten","Keep my version"))}</button>${edit(p.id)}`,p.id)).join("");
  const drafts=m.drafts.length?`<p class="hint" data-no-i18n>${esc(L(`${m.drafts.length} ${m.drafts.length===1?"Standard ist":"Standards sind"} noch Entwurf und ${m.drafts.length===1?"gilt":"gelten"} deshalb nicht: ${m.drafts.map(s=>s.title).join(", ")}.`,`${m.drafts.length} ${m.drafts.length===1?"standard is":"standards are"} still a draft and therefore not in force: ${m.drafts.map(s=>s.title).join(", ")}.`))}</p>`:"";
  return head+sealHtml+sec(L("Prüfung fällig","Review due"),L("Das Prüfdatum ist erreicht. Ein Klick bestätigt die Regeln für weitere 12 Monate und steht im Freigabe-Protokoll.","The review date has been reached. One click confirms the rules for another 12 months and is noted in the approval log."),due)
    +sec(L("Ohne verantwortliche Person oder Prüfdatum","No responsible person or review date"),L("Jede Regel braucht jemanden, der sie pflegt, und einen Termin für die nächste Durchsicht.","Every rule needs someone who maintains it and a date for the next review."),open?bulk+open:"")
    +sec(L("Weicht vom Paket ab","Differs from the pack"),L("Compliance-Pakete werden mit Rosetta aktualisiert, zum Beispiel bei neuen Fristen. Deine Regeln ändert Rosetta nie von selbst.","Compliance packs are updated with Rosetta, for example when deadlines change. Rosetta never changes your rules on its own."),pack)+drafts;
}
function monitorClick(e){
  const std=id=>(state.standards||[]).find(x=>x.id===id&&!x.team),today=iso(new Date());
  const ok=e.target.closest("[data-mon-ok]");
  if(ok){const s=std(ok.dataset.monOk);if(!s)return true;s.review=dayPlusMonths(today,REVIEW_MONTHS);s.updatedAt=Date.now();
    audit("regel-geprueft",s.title,L(`Regeln durchgesehen und bestätigt, Version ${s.version||1}, nächste Prüfung ${dayText(s.review)}.`,`Rules reviewed and confirmed, version ${s.version||1}, next review ${dayText(s.review)}.`),{standard:s.id,regelstand:ruleStamp(s.rules),version:s.version||1});
    commit();toast(L("Prüfung notiert. Nächste Prüfung in 12 Monaten.","Review noted. Next review in 12 months."));renderStandards();return true;}
  if(e.target.closest("[data-mon-bulk]")){const name=($("#monOwner")&&$("#monOwner").value||"").trim();if(!name){toast(L("Bitte einen Namen eintragen.","Please enter a name."));return true;}
    let n=0;ruleMonitor(state).open.forEach(o=>{if(o.tool){const t=toolById(o.tool);if(t&&!str(t.owner).trim()){t.owner=name.slice(0,120);n++;}return;}
      const s=std(o.id);if(!s)return;if(!s.owner)s.owner=name.slice(0,120);if(!s.review)s.review=dayPlusMonths(today,REVIEW_MONTHS);if(!s.validFrom)s.validFrom=today;n++;});
    if(n)audit("standard-geaendert",L("Regel-Monitor","Rule monitor"),L(`Verantwortliche Person und Prüfdatum bei ${n} Standards eingetragen.`,`Responsible person and review date entered for ${n} standards.`),{anzahl:n});
    commit();toast(L(`Bei ${n} eingetragen.`,`Entered for ${n}.`));renderStandards();return true;}
  const pk=e.target.closest("[data-mon-pack]"),kp=e.target.closest("[data-mon-keep]");
  if(pk||kp){const s=std((pk||kp).dataset.monPack||(pk||kp).dataset.monKeep),p=s&&packStdNow(s.id);if(!p)return true;
    const now=ruleStamp(p.now.rules);
    if(kp){s.packStamp=now;commit();toast(L("Deine Fassung bleibt.","Your version stays."));renderStandards();return true;}
    const before=ruleStamp(s.rules);s.rules=p.now.rules;s.packStamp=now;s.version=(s.version||1)+1;s.validFrom=today;s.updatedAt=Date.now();if(!s.review||s.review<=today)s.review=dayPlusMonths(today,REVIEW_MONTHS);
    audit("standard-geaendert",s.title,L("Paket-Fassung übernommen. ","Pack version taken. ")+rulesAuditText(s.rules)+stdProfileAuditText(s),{standard:s.id,regelstand:now,vorher:before,version:s.version,paket:p.pack.id});
    commit();toast(L("Paket-Fassung übernommen.","Pack version taken."));renderStandards();return true;}
  return false;
}
