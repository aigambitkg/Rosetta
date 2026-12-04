/* ===== Standards: Ansicht und Editor (Daten und Regeln stehen in ablauf-kern.js) ===== */
/* ---------- view: area "Standards" ---------- */
let stdKind="";
function renderStandards(){
  const el=$("#stdArea");if(!el)return;
  if(area!=="std"){el.hidden=true;return;}
  el.hidden=false;const q=normKey(query||"");
  const list=allStandards(state).filter(s=>(!stdKind||s.kind===stdKind)&&(!q||normKey(s.title+" "+s.when+" "+s.rules.map(r=>r.text).join(" ")).includes(q)));
  const chip=(k,l)=>`<button type="button" data-std-kind="${k}" aria-pressed="${stdKind===k}">${l}</button>`;
  el.innerHTML=`<p class="hint" style="margin:0 0 10px">Standards gelten für dich und dein Team, und für eine KI, falls ihr eine nutzt. <b>Pflicht</b>-Regeln gelten in jedem Ablauf: Was Rosetta selbst prüfen kann, prüft es, den Rest hakst du vor der Freigabe ab.</p>
    <div class="std-chips">${chip("","Alle")}${Object.keys(STD_KINDS).map(k=>chip(k,STD_KINDS[k].replace("-Standard",""))).join("")}</div>`+
    (list.length?`<div class="std-list">`+list.map(s=>`<article class="std-card"><div class="std-top"><span class="badge-kind">${esc(STD_KINDS[s.kind])}</span><b>${esc(s.title)}</b>
      ${s.fromTool?`<button class="link-btn" type="button" data-std-tool="${esc(s.toolId)}">Im Tool bearbeiten</button>`:`<button class="link-btn" type="button" data-std-edit="${esc(s.id)}">Bearbeiten</button>`}</div>
      ${s.when?`<p class="hint" style="margin:2px 0 6px">${esc(s.when)}</p>`:""}
      <ul class="std-rules">${s.rules.map(r=>`<li class="${r.required?"must":""}">${r.required?"<b>Pflicht:</b> ":""}${esc(r.text)}${r.check?` <small class="rule-ok">Rosetta prüft: <span>${esc(checkText(r.check))}</span></small>`:""}</li>`).join("")}</ul></article>`).join("")+`</div>`
    :`<div class="empty-big"><strong>Noch keine Standards${stdKind?" dieser Art":""}</strong>Lege mit „Neuer Standard“ den ersten an, oder bitte den Chat: „Erstelle einen Prozess-Standard für Angebote“.</div>`);
}
$("#stdArea")&&$("#stdArea").addEventListener("click",e=>{
  const k=e.target.closest("[data-std-kind]");if(k){stdKind=k.dataset.stdKind;renderStandards();return;}
  const ed=e.target.closest("[data-std-edit]");if(ed){openStdDlg(ed.dataset.stdEdit);return;}
  const tl=e.target.closest("[data-std-tool]");if(tl){openToolDlg(tl.dataset.stdTool);return;}
});
let editingStd=null;
function openStdDlg(id,preset){
  const s=id?(state.standards||[]).find(x=>x.id===id):null;editingStd=s?s.id:null;const p=s||preset||{kind:stdKind||"prozess",title:"",when:"",toolId:"",flowId:"",keywords:[],rules:[]};
  $("#stdH").textContent=s?"Standard bearbeiten":"Neuer Standard";
  $("#sKind").value=p.kind;$("#sTitle").value=p.title;$("#sWhen").value=p.when;$("#sKeys").value=(p.keywords||[]).join(", ");
  $("#sTool").innerHTML=`<option value="">Kein bestimmtes Tool</option>`+state.tools.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");$("#sTool").value=p.toolId||"";
  $("#sFlow").innerHTML=`<option value="">Kein bestimmter Ablauf</option>`+(state.flows||[]).map(f=>`<option value="${esc(f.id)}">${esc(f.title)}</option>`).join("");$("#sFlow").value=p.flowId||"";
  $("#sRules").innerHTML=p.rules.map(ruleRow).join("")||ruleRow({required:true});
  $("#sDelete").hidden=!s;stdHint();$("#stdDlg").showModal();
}
function stdHint(){$("#sKindHint").textContent=STD_HINT[$("#sKind").value]||"";}
function stdFromDlg(){
  return normStandards([{id:editingStd||uid(),kind:$("#sKind").value,title:$("#sTitle").value,when:$("#sWhen").value,toolId:$("#sTool").value,flowId:$("#sFlow").value,
    keywords:$("#sKeys").value.split(",").map(x=>x.trim()).filter(Boolean),rules:readRuleRows("#sRules").rules,updatedAt:Date.now()}])[0];
}
if($("#stdDlg")){
  $("#sKind").addEventListener("change",stdHint);
  ruleRowsWire("#sRules","#sRuleAdd");
  $("#sSave").addEventListener("click",()=>{const s=stdFromDlg();if(!s){toast("Bitte einen Titel eingeben");return;}if(!s.rules.length){toast("Bitte mindestens eine Regel eintragen");return;}
    {const bad=readRuleRows("#sRules").incomplete;if(bad){toast(RULE_INCOMPLETE);const el=bad.querySelector("[data-rcp] input");if(el)el.focus();return;}}
    state.standards=state.standards||[];const i=state.standards.findIndex(x=>x.id===s.id),was=i>=0?state.standards[i]:null;if(i>=0)state.standards[i]=s;else state.standards.push(s);
    /* who changed which standard when belongs in the approval log; the rule texts themselves stay in the standard */
    if(!was||ruleStamp(was.rules)!==ruleStamp(s.rules)||was.title!==s.title||was.flowId!==s.flowId||was.toolId!==s.toolId)
      audit("standard-geaendert",s.title,(was?"":L("Neu angelegt. ","Newly created. "))+rulesAuditText(s.rules),{standard:s.id,regelstand:ruleStamp(s.rules),vorher:was?ruleStamp(was.rules):""});
    commit();$("#stdDlg").close();toast("Standard gespeichert");});
  $("#sDelete").addEventListener("click",async()=>{if(!editingStd||!(await askConfirm("Diesen Standard löschen?","","Löschen")))return;const was=state.standards.find(x=>x.id===editingStd);state.standards=state.standards.filter(x=>x.id!==editingStd);
    if(was)audit("standard-geloescht",was.title,rulesAuditText(was.rules),{standard:was.id,regelstand:ruleStamp(was.rules)});commit();$("#stdDlg").close();});
  $("#sCancel").addEventListener("click",()=>$("#stdDlg").close());
}
