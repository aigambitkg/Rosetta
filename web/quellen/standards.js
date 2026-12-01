/* ===== Standards: Ansicht und Editor (Daten und Regeln stehen in ablauf-kern.js) ===== */
/* ---------- view: area "Standards" ---------- */
let stdKind="";
function renderStandards(){
  const el=$("#stdArea");if(!el)return;
  if(area!=="std"){el.hidden=true;return;}
  el.hidden=false;const q=normKey(query||"");
  const list=allStandards(state).filter(s=>(!stdKind||s.kind===stdKind)&&(!q||normKey(s.title+" "+s.when+" "+s.rules.map(r=>r.text).join(" ")).includes(q)));
  const chip=(k,l)=>`<button type="button" data-std-kind="${k}" aria-pressed="${stdKind===k}">${l}</button>`;
  el.innerHTML=`<p class="hint" style="margin:0 0 10px">Standards gelten für dich, dein Team und die KI. <b>Pflicht</b>-Regeln hält der Rosetta-Chat bei jeder Aufgabe ein, und jede Freigabe zeigt sie dir zum Abhaken.</p>
    <div class="std-chips">${chip("","Alle")}${Object.keys(STD_KINDS).map(k=>chip(k,STD_KINDS[k].replace("-Standard",""))).join("")}</div>`+
    (list.length?`<div class="std-list">`+list.map(s=>`<article class="std-card"><div class="std-top"><span class="badge-kind">${esc(STD_KINDS[s.kind])}</span><b>${esc(s.title)}</b>
      ${s.fromTool?`<button class="link-btn" type="button" data-std-tool="${esc(s.toolId)}">Im Tool bearbeiten</button>`:`<button class="link-btn" type="button" data-std-edit="${esc(s.id)}">Bearbeiten</button>`}</div>
      ${s.when?`<p class="hint" style="margin:2px 0 6px">${esc(s.when)}</p>`:""}
      <ul class="std-rules">${s.rules.map(r=>`<li class="${r.required?"must":""}">${r.required?"<b>Pflicht:</b> ":""}${esc(r.text)}</li>`).join("")}</ul></article>`).join("")+`</div>`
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
  $("#sMust").value=p.rules.filter(r=>r.required).map(r=>r.text).join("\n");$("#sNice").value=p.rules.filter(r=>!r.required).map(r=>r.text).join("\n");
  $("#sDelete").hidden=!s;stdHint();$("#stdDlg").showModal();
}
function stdHint(){$("#sKindHint").textContent=STD_HINT[$("#sKind").value]||"";}
function stdFromDlg(){
  const lines=v=>v.split("\n").map(x=>x.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
  return normStandards([{id:editingStd||uid(),kind:$("#sKind").value,title:$("#sTitle").value,when:$("#sWhen").value,toolId:$("#sTool").value,flowId:$("#sFlow").value,
    keywords:$("#sKeys").value.split(",").map(x=>x.trim()).filter(Boolean),rules:lines($("#sMust").value).map(t=>({text:t,required:true})).concat(lines($("#sNice").value).map(t=>({text:t,required:false}))),updatedAt:Date.now()}])[0];
}
if($("#stdDlg")){
  $("#sKind").addEventListener("change",stdHint);
  $("#sSave").addEventListener("click",()=>{const s=stdFromDlg();if(!s){toast("Bitte einen Titel eingeben");return;}if(!s.rules.length){toast("Bitte mindestens eine Regel eintragen");return;}
    state.standards=state.standards||[];const i=state.standards.findIndex(x=>x.id===s.id);if(i>=0)state.standards[i]=s;else state.standards.push(s);commit();$("#stdDlg").close();toast("Standard gespeichert");});
  $("#sDelete").addEventListener("click",async()=>{if(!editingStd||!(await askConfirm("Diesen Standard löschen?","","Löschen")))return;state.standards=state.standards.filter(x=>x.id!==editingStd);commit();$("#stdDlg").close();});
  $("#sCancel").addEventListener("click",()=>$("#stdDlg").close());
}
