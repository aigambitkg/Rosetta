/* ===== Standards: Ansicht und Editor (Daten und Regeln stehen in ablauf-kern.js) ===== */
/* ---------- view: area "Standards" ---------- */
let stdKind="",stdLaw="";
function renderStandards(){
  const el=$("#stdArea");if(!el)return;
  if(area!=="std"){el.hidden=true;return;}
  el.hidden=false;const q=normKey(query||"");
  const all=allStandards(state),laws=[...new Set(all.flatMap(s=>(s.refs||[]).map(r=>r.law)))].sort((a,b)=>a.localeCompare(b));
  if(stdLaw&&!laws.includes(stdLaw))stdLaw="";
  const list=all.filter(s=>(!stdKind||s.kind===stdKind)&&(!stdLaw||(s.refs||[]).some(r=>r.law===stdLaw))&&(!q||normKey(s.title+" "+s.when+" "+s.rules.map(r=>r.text).join(" ")+" "+refsText(s.refs||[])).includes(q)));
  const chip=(k,l)=>`<button type="button" data-std-kind="${k}" aria-pressed="${stdKind===k}">${l}</button>`;
  el.innerHTML=`<p class="hint" style="margin:0 0 10px">Standards gelten für dich und dein Team, und für eine KI, falls ihr eine nutzt. <b>Pflicht</b>-Regeln gelten in jedem Ablauf: Was Rosetta selbst prüfen kann, prüft es, den Rest hakst du vor der Freigabe ab.</p>
    <div class="std-chips">${chip("","Alle")}${Object.keys(STD_KINDS).map(k=>chip(k,STD_KINDS[k].replace("-Standard",""))).join("")}${laws.length?`<select class="field std-law" id="stdLaw" aria-label="Nach Regelwerk filtern"><option value="">Alle Regelwerke</option>${laws.map(l=>`<option value="${esc(l)}"${l===stdLaw?" selected":""} data-no-i18n>${esc(l)}</option>`).join("")}</select>`:""}</div>`+
    (list.length?`<div class="std-list">`+list.map(s=>`<article class="std-card"><div class="std-top"><span class="badge-kind">${esc(STD_KINDS[s.kind])}</span><b>${esc(s.title)}</b>
      ${s.fromTool?`<button class="link-btn" type="button" data-std-tool="${esc(s.toolId)}">Im Tool bearbeiten</button>`:`<button class="link-btn" type="button" data-std-edit="${esc(s.id)}">Bearbeiten</button>`}</div>
      ${s.when?`<p class="hint" style="margin:2px 0 6px">${esc(s.when)}</p>`:""}${refTagsHtml(s.refs)}
      <ul class="std-rules">${s.rules.map(r=>`<li class="${r.required?"must":""}">${r.required?"<b>Pflicht:</b> ":""}${esc(r.text)}${r.check?` <small class="rule-ok">Rosetta prüft: <span>${esc(checkText(r.check))}</span></small>`:""}</li>`).join("")}</ul></article>`).join("")+`</div>`
    :`<div class="empty-big"><strong>Noch keine Standards${stdKind?" dieser Art":""}</strong>Lege mit „Neuer Standard“ den ersten an, oder bitte den Chat: „Erstelle einen Prozess-Standard für Angebote“.</div>`);
}
$("#stdArea")&&$("#stdArea").addEventListener("change",e=>{if(e.target.id==="stdLaw"){stdLaw=e.target.value;renderStandards();}});
$("#stdArea")&&$("#stdArea").addEventListener("click",e=>{
  const k=e.target.closest("[data-std-kind]");if(k){stdKind=k.dataset.stdKind;renderStandards();return;}
  const ed=e.target.closest("[data-std-edit]");if(ed){openStdDlg(ed.dataset.stdEdit);return;}
  const tl=e.target.closest("[data-std-tool]");if(tl){openToolDlg(tl.dataset.stdTool);return;}
});
let editingStd=null;
function openStdDlg(id,preset){
  const s=id?(state.standards||[]).find(x=>x.id===id):null;editingStd=s?s.id:null;const p=s||preset||{kind:stdKind||"prozess",title:"",when:"",toolId:"",flowId:"",keywords:[],rules:[],refs:stdLaw?[{law:stdLaw,ref:""}]:[]};
  $("#stdH").textContent=s?"Standard bearbeiten":"Neuer Standard";
  $("#sKind").value=p.kind;$("#sTitle").value=p.title;$("#sWhen").value=p.when;$("#sKeys").value=(p.keywords||[]).join(", ");
  $("#sTool").innerHTML=`<option value="">Kein bestimmtes Tool</option>`+state.tools.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");$("#sTool").value=p.toolId||"";
  $("#sFlow").innerHTML=`<option value="">Kein bestimmter Ablauf</option>`+(state.flows||[]).map(f=>`<option value="${esc(f.id)}">${esc(f.title)}</option>`).join("");$("#sFlow").value=p.flowId||"";
  $("#sRules").innerHTML=p.rules.map(ruleRow).join("")||ruleRow({required:true});
  stdRefs=normRefs(p.refs||[]);$("#sRefBox").open=stdRefs.length>0;refLawSelect();renderStdRefs();
  $("#sDelete").hidden=!s;stdHint();$("#stdDlg").showModal();
}
function stdHint(){$("#sKindHint").textContent=STD_HINT[$("#sKind").value]||"";}
function stdFromDlg(){
  return normStandards([{id:editingStd||uid(),kind:$("#sKind").value,title:$("#sTitle").value,when:$("#sWhen").value,toolId:$("#sTool").value,flowId:$("#sFlow").value,
    keywords:$("#sKeys").value.split(",").map(x=>x.trim()).filter(Boolean),rules:readRuleRows("#sRules").rules,refs:stdRefs,updatedAt:Date.now()}])[0];
}
if($("#stdDlg")){
  $("#sKind").addEventListener("change",stdHint);
  ruleRowsWire("#sRules","#sRuleAdd");
  $("#sSave").addEventListener("click",()=>{const s=stdFromDlg();if(!s){toast("Bitte einen Titel eingeben");return;}if(!s.rules.length){toast("Bitte mindestens eine Regel eintragen");return;}
    {const bad=readRuleRows("#sRules").incomplete;if(bad){toast(RULE_INCOMPLETE);const el=bad.querySelector("[data-rcp] input");if(el)el.focus();return;}}
    state.standards=state.standards||[];const i=state.standards.findIndex(x=>x.id===s.id),was=i>=0?state.standards[i]:null;if(i>=0)state.standards[i]=s;else state.standards.push(s);
    /* who changed which standard when belongs in the approval log; the rule texts themselves stay in the standard */
    if(!was||ruleStamp(was.rules)!==ruleStamp(s.rules)||was.title!==s.title||was.flowId!==s.flowId||was.toolId!==s.toolId||refsText(was.refs||[])!==refsText(s.refs))
      audit("standard-geaendert",s.title,(was?"":L("Neu angelegt. ","Newly created. "))+rulesAuditText(s.rules)+refsAuditText(s.refs),Object.assign({standard:s.id,regelstand:ruleStamp(s.rules),vorher:was?ruleStamp(was.rules):""},s.refs.length?{verweise:s.refs.map(refLabel)}:{}));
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
