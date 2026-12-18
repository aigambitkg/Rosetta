/* ===== Inventar und Landkarte: Ansicht (Daten und Regeln stehen in ablauf-kern.js) =====
   Landkarte wie ein Organigramm: oben das Team, darunter die Bereiche, darunter die Tools, an jedem Tool seine KI-Funktion.
   Kachelgröße = Nutzung, Rand = Schutzbedarf, kleine Zeichen = Regeln und Lücken. Höchstens drei Ebenen. */
let invView="map",invMode="nutzung",invArea="";
const INV_MODES={nutzung:["Nutzung","Usage"],regeln:["Regeln","Rules"],risiko:["Risiko","Risk"],luecken:["Lücken","Gaps"]};
const gapText=g=>INV_GAPS[g][isEn()?1:0];
/* own log, or the collected logs of the team when the designing person sees at least INV_MIN_PEOPLE of them */
function invSource(){
  const own=(typeof auditCheck!=="undefined"&&auditCheck&&auditCheck.entries)||[];
  const t=typeof team==="function"?team():{},collected=t.role==="gestalten"&&typeof teamLive!=="undefined"&&teamLive&&(teamLive.protokolle||[]).length;
  if(!collected)return {team:false,people:0,asked:false,entries:own};
  let chains=[];try{chains=auditTeamChains();}catch(e){}
  return Object.assign(teamUsageSource(chains,own),{asked:true});
}
function invNow(){const src=invSource();return Object.assign(inventory(state,src.entries),{src});}
function profileAuditText(p){
  const parts=[profLabel("kind",p.kind||"tool"),p.protection?L("Schutzbedarf ","protection need ")+profLabel("protection",p.protection):"",p.dpa?L("Auftragsverarbeitung: ","data processing: ")+profLabel("dpa",p.dpa):"",
    p.aiRisk?L("KI-Risikoklasse ","AI risk class ")+profLabel("aiRisk",p.aiRisk):"",p.status?L("Status ","status ")+profLabel("status",p.status):"",p.review?L("nächste Prüfung ","next review ")+(isEn()?p.review:isoToDe(p.review)):""].filter(Boolean);
  return profileEmpty(p)?L("Steckbrief geleert.","Profile cleared."):L("Steckbrief: ","Profile: ")+parts.join(", ")+".";
}
/* ---------- Steckbrief im Tool-Fenster ---------- */
function fillToolProfile(p){
  if(!$("#oProfBox"))return;p=normProfile(p);
  const opts=(field,first)=>`<option value="">${esc(first)}</option>`+Object.keys(PROFILE_OPTS[field]).map(k=>`<option value="${k}" data-no-i18n>${esc(profLabel(field,k))}</option>`).join("");
  $("#oKind").innerHTML=Object.keys(PROFILE_OPTS.kind).map(k=>`<option value="${k}" data-no-i18n>${esc(profLabel("kind",k))}</option>`).join("");$("#oKind").value=p.kind||"tool";
  $("#oProtection").innerHTML=opts("protection",L("Noch nicht eingestuft","Not classified yet"));$("#oProtection").value=p.protection;
  $("#oDpa").innerHTML=opts("dpa",L("Noch nicht geklärt","Not clarified yet"));$("#oDpa").value=p.dpa;
  $("#oStatus").innerHTML=opts("status",L("Noch nicht festgelegt","Not decided yet"));$("#oStatus").value=p.status;
  $("#oAiRisk").innerHTML=opts("aiRisk",L("Noch nicht eingestuft","Not classified yet"));$("#oAiRisk").value=p.aiRisk;
  $("#oData").innerHTML=Object.keys(PROFILE_OPTS.data).map(k=>`<label><input type="checkbox" data-pdata="${k}"${p.data.includes(k)?" checked":""}> <span data-no-i18n>${esc(profLabel("data",k))}</span></label>`).join("");
  $("#oAiName").value=p.aiName;$("#oProvider").value=p.provider;$("#oLocation").value=p.location;$("#oAreas").value=p.areas.join(", ");$("#oReview").value=p.review;
  $("#oProfBox").hidden=!inventoryOn(state);$("#oProfBox").open=!profileEmpty(p)||area==="inv";$("#oProfCnt").textContent=profileEmpty(p)?L("noch leer","still empty"):"";profileKindShow();
}
function profileKindShow(){const k=$("#oKind").value;$("#oAiNameF").hidden=k!=="kifunktion";$("#oAiRiskF").hidden=k==="tool";}
function readToolProfile(){
  if(!$("#oProfBox"))return normProfile(null);const k=$("#oKind").value;
  return normProfile({kind:k,aiName:k==="kifunktion"?$("#oAiName").value:"",provider:$("#oProvider").value,location:$("#oLocation").value,areas:$("#oAreas").value,
    data:[...document.querySelectorAll("#oData [data-pdata]")].filter(c=>c.checked).map(c=>c.dataset.pdata),protection:$("#oProtection").value,dpa:$("#oDpa").value,aiRisk:k==="tool"?"":$("#oAiRisk").value,status:$("#oStatus").value,review:$("#oReview").value});
}
$("#oKind")&&$("#oKind").addEventListener("change",profileKindShow);
/* ---------- Ansicht ---------- */
function renderInventory(){
  const el=$("#invArea");if(!el)return;if(area!=="inv"){el.hidden=true;return;}el.hidden=false;
  const inv=invNow(),q=normKey(query||""),en=isEn();
  const areaKey=a=>a.name===NO_AREA?"__ohne":a.name;if(invArea&&!inv.areas.some(a=>areaKey(a)===invArea))invArea="";
  const match=r=>!q||normKey([r.tool.name,r.tool.purpose,r.tool.owner,r.p.provider,r.p.location,r.p.aiName,r.p.areas.join(" ")].join(" ")).includes(q);
  const areas=inv.areas.filter(a=>!invArea||areaKey(a)===invArea).map(a=>({name:a.name,rows:a.rows.filter(match)})).filter(a=>a.rows.length);
  const areaName=n=>n===NO_AREA?L("Ohne Bereich","No area"):n;
  const seg=(attr,cur,items)=>`<div class="seg inv-seg" role="group">${items.map(([k,l])=>`<button type="button" ${attr}="${k}" aria-pressed="${cur===k}">${esc(l)}</button>`).join("")}</div>`;
  const reg=aiRegisterAll(state);
  const head=`<div class="std-chips inv-head">${seg("data-inv-view",invView,[["map",L("Landkarte","Map")],["list",L("Liste","List")]])}
    ${inv.areas.length>1?`<select class="field std-law" id="invAreaSel" aria-label="${esc(L("Nach Bereich filtern","Filter by area"))}"><option value="">${esc(L("Alle Bereiche","All areas"))}</option>${inv.areas.map(a=>`<option value="${esc(areaKey(a))}"${areaKey(a)===invArea?" selected":""} data-no-i18n>${esc(areaName(a.name))}</option>`).join("")}</select>`:""}
    <button type="button" class="reg-open" data-inv-register>${esc(L(`KI-Register (${reg.length})`,`AI register (${reg.length})`))}</button>${inv.rows.length?`<button type="button" data-inv-csv>${esc(L("Als Tabelle (CSV) speichern","Save as table (CSV)"))}</button>`:""}</div>`;
  const src=inv.src,useNote=src.team?L(`Nutzung: Läufe der letzten ${INV_DAYS} Tage, zusammengefasst aus den Freigabe-Protokollen von ${src.people} Personen. Zahlen je Person gibt es nicht.`,`Usage: runs of the last ${INV_DAYS} days, summed up from the approval logs of ${src.people} people. There are no numbers per person.`)
    :src.asked?L(`Nutzung: nur deine eigenen Läufe der letzten ${INV_DAYS} Tage. Team-Zahlen zeigt Rosetta erst, wenn mindestens ${INV_MIN_PEOPLE} Personen beitragen (derzeit ${src.people}), damit keine Leistungskontrolle entsteht.`,`Usage: only your own runs of the last ${INV_DAYS} days. Rosetta shows team numbers only once at least ${INV_MIN_PEOPLE} people contribute (currently ${src.people}), so that nobody's performance is monitored.`)
    :L(`Nutzung: deine eigenen Läufe der letzten ${INV_DAYS} Tage aus dem Freigabe-Protokoll. Rosetta zählt lokal und ohne Tracking.`,`Usage: your own runs of the last ${INV_DAYS} days from the approval log. Rosetta counts locally and without tracking.`);
  const sum=`<section class="cov-sum"><div class="cov-sum-top"><b>${esc(L(`${inv.rows.length} Tool${inv.rows.length===1?"":"s"} im Inventar`,`${inv.rows.length} tool${inv.rows.length===1?"":"s"} in the inventory`))}</b><span>${esc(L(`${inv.ai} mit KI · ${inv.gaps} ${inv.gaps===1?"Lücke":"Lücken"} bei ${inv.withGaps} ${inv.withGaps===1?"Tool":"Tools"} · ${inv.filled} mit Steckbrief`,`${inv.ai} with AI · ${inv.gaps} ${inv.gaps===1?"gap":"gaps"} in ${inv.withGaps} ${inv.withGaps===1?"tool":"tools"} · ${inv.filled} with a profile`))}</span></div>
    <p class="hint">${esc(L("Jedes Tool hat einen Steckbrief: Klick auf ein Tool öffnet ihn. Das Inventar liegt nur bei euch und ersetzt keine Fachprüfung. Rosetta sammelt und zeigt, eingestuft wird von Menschen.","Every tool has a profile: click a tool to open it. The inventory stays with you and does not replace an expert review. Rosetta collects and shows, people classify."))} ${esc(useNote)}</p></section>`;
  if(!inv.rows.length){el.innerHTML=head+sum+`<div class="empty-big"><strong>${esc(L("Noch kein Tool hinterlegt","No tool on file yet"))}</strong>${esc(L("Lege mit „Tool hinzufügen“ das erste an.","Add the first one with “Add tool”."))}</div>`;return;}
  const none=`<div class="empty-big"><strong>${esc(L("Nichts gefunden","Nothing found"))}</strong>${esc(L("Ändere die Suche oder den Bereich.","Change the search or the area."))}</div>`;
  el.innerHTML=head+sum+(areas.length?(invView==="list"?invListHtml(areas,areaName):invMapHtml(inv,areas,areaName,seg)):none);
}
function invMapHtml(inv,areas,areaName,seg){
  const en=isEn(),t=typeof team==="function"?team():{},root=invRootName(),shown=new Set(areas.flatMap(a=>a.rows.map(r=>r.tool.id)));
  const size=r=>!inv.maxUsage||!r.usage?0:r.usage>=inv.maxUsage*.66?3:r.usage>=inv.maxUsage*.33?2:1;
  const val=r=>invMode==="nutzung"?L(`${r.usage} ${r.usage===1?"Lauf":"Läufe"}`,`${r.usage} ${r.usage===1?"run":"runs"}`)
    :invMode==="regeln"?(r.rules?L(`${r.rules} ${r.rules===1?"Regel":"Regeln"}, ${r.must} Pflicht`,`${r.rules} ${r.rules===1?"rule":"rules"}, ${r.must} mandatory`):L("Keine Regel","No rule"))
    :invMode==="risiko"?(r.p.protection?L("Schutzbedarf: ","Protection: ")+profLabel("protection",r.p.protection):L("Schutzbedarf offen","Protection not set"))
    :(r.gaps.length?"":L("Keine Lücke","No gap"));
  const tile=r=>{const warn=invMode==="regeln"?!r.rules:invMode==="luecken"?r.gaps.length>0:invMode==="risiko"?(r.p.protection==="sehrhoch"||r.p.aiRisk==="hoch"||r.p.aiRisk==="unklar"):false,dim=invMode==="luecken"&&!r.gaps.length;
    return `<div class="inv-tile s${size(r)} p-${r.p.protection||"offen"}${warn?" warn":""}${dim?" dim":""}" data-inv-tile="${esc(r.tool.id)}"><button type="button" class="inv-open" data-edit-tool="${esc(r.tool.id)}" aria-label="${esc(L(`${r.tool.name}: Steckbrief öffnen`,`${r.tool.name}: open profile`))}">
      <b data-no-i18n>${esc(r.tool.name)}</b>${val(r)?`<span class="inv-val">${esc(val(r))}</span>`:""}
      ${invMode==="luecken"&&r.gaps.length?`<span class="inv-gaps">${r.gaps.map(g=>`<i>${esc(gapText(g))}</i>`).join("")}</span>`:""}
      ${invMode==="risiko"&&r.p.data.length?`<span class="inv-val" data-no-i18n>${esc(r.p.data.map(k=>profLabel("data",k)).join(", "))}</span>`:""}
      ${r.ai?`<span class="inv-ai" data-no-i18n>${esc(L("KI","AI")+(r.p.aiName?": "+r.p.aiName:"")+(invMode==="risiko"||invMode==="luecken"?" · "+(profLabel("aiRisk",r.p.aiRisk)||L("ohne Risikoklasse","no risk class")):""))}</span>`:""}
      <span class="inv-marks"><i title="${esc(L("Regeln","Rules"))}">§ ${r.rules}</i>${r.gaps.length?`<i class="m-gap" title="${esc(L("Lücken","Gaps"))}">! ${r.gaps.length}</i>`:""}</span></button>
      <button type="button" class="link-btn inv-assign" data-inv-assign="${esc(r.tool.id)}">${esc(r.p.areas.length?L("Bereich ändern","Change area"):L("Bereich zuordnen","Assign area"))}</button></div>`;};
  const hint=inv.rows.some(r=>r.p.areas.length)?"":`<p class="hint inv-hint">${esc(L("Noch ist kein Tool einem Bereich zugeordnet. Klicke an einem Tool auf „Bereich zuordnen“ und wähle zum Beispiel Vertrieb oder Buchhaltung. Den Namen oben änderst du mit einem Klick darauf.","No tool is assigned to an area yet. Click “Assign area” on a tool and choose, for example, Sales or Accounting. Click the name at the top to change it."))}</p>`;
  const legend=`<p class="inv-legend"><span>${esc(L("Kachelgröße: Nutzung","Tile size: usage"))}</span><span><i class="lg p-normal"></i>${esc(L("Schutzbedarf normal","Protection normal"))}</span><span><i class="lg p-hoch"></i>${esc(L("hoch","high"))}</span><span><i class="lg p-sehrhoch"></i>${esc(L("sehr hoch","very high"))}</span><span><i class="lg p-offen"></i>${esc(L("noch nicht eingestuft","not classified yet"))}</span><span>§ ${esc(L("Regeln","rules"))}</span><span>! ${esc(L("Lücken","gaps"))}</span></p>`;
  return `<div class="inv-modes">${seg("data-inv-mode",invMode,Object.keys(INV_MODES).map(k=>[k,INV_MODES[k][en?1:0]]))}</div>
    <div class="inv-map" data-mode="${invMode}"><button type="button" class="inv-root" data-inv-rename-root title="${esc(L("Namen ändern","Change name"))}"><b data-no-i18n>${esc(root)}</b><span class="inv-edit">${esc(L("Namen ändern","Change name"))}</span><small>${esc(L(`${shown.size} ${shown.size===1?"Tool":"Tools"} in ${areas.length} ${areas.length===1?"Bereich":"Bereichen"}`,`${shown.size} ${shown.size===1?"tool":"tools"} in ${areas.length} ${areas.length===1?"area":"areas"}`))}</small></button>
    ${hint}<div class="inv-branches">${areas.map(a=>`<section class="inv-branch" data-inv-area="${esc(a.name)}"><h3><span data-no-i18n>${esc(areaName(a.name))}</span> <small>${a.rows.length}</small>${a.name===NO_AREA?"":`<button type="button" class="link-btn inv-edit" data-inv-rename-area="${esc(a.name)}">${esc(L("Umbenennen","Rename"))}</button>`}</h3><div class="inv-tiles">${a.rows.slice().sort((x,y)=>y.usage-x.usage||x.tool.name.localeCompare(y.tool.name)).map(tile).join("")}</div></section>`).join("")}</div></div>${legend}`;
}
function invListHtml(areas,areaName){
  const seen=new Set(),rows=areas.flatMap(a=>a.rows).filter(r=>!seen.has(r.tool.id)&&seen.add(r.tool.id)),D=v=>isEn()?v:isoToDe(v);
  const th=[L("Tool","Tool"),L("Anbieter und Speicherort","Provider and location"),L("Verantwortlich","Responsible"),L("Bereiche","Areas"),L("Daten und Schutzbedarf","Data and protection"),L("Auftragsverarbeitung","Data processing"),L("Status","Status"),L("Nächste Prüfung","Next review"),L("Lücken","Gaps")];
  return `<div class="reg-wrap"><table class="reg-table inv-table"><thead><tr>${th.map(t=>`<th>${esc(t)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr class="${r.gaps.length?"reg-att":""}" data-inv-row="${esc(r.tool.id)}">
    <td><button class="link-btn" type="button" data-edit-tool="${esc(r.tool.id)}" data-no-i18n>${esc(r.tool.name)}</button><small data-no-i18n>${esc(profLabel("kind",r.p.kind||"tool")+(r.p.aiName?": "+r.p.aiName:"")+(r.ai&&r.p.aiRisk?" · "+profLabel("aiRisk",r.p.aiRisk):""))}</small></td>
    <td data-no-i18n>${esc(r.p.provider)}${r.p.location?`<small>${esc(r.p.location)}</small>`:""}</td><td data-no-i18n>${esc(r.tool.owner)}</td><td data-no-i18n>${esc(r.p.areas.join(", "))}</td>
    <td data-no-i18n>${esc(r.p.data.map(k=>profLabel("data",k)).join(", "))}${r.p.protection?`<small>${esc(L("Schutzbedarf: ","Protection: ")+profLabel("protection",r.p.protection))}</small>`:""}</td>
    <td data-no-i18n>${esc(profLabel("dpa",r.p.dpa))}</td><td data-no-i18n>${esc(profLabel("status",r.p.status))}</td><td data-no-i18n>${esc(D(r.p.review))}</td>
    <td data-no-i18n>${r.gaps.length?`<ul class="inv-gaplist">${r.gaps.map(g=>`<li>${esc(gapText(g))}</li>`).join("")}</ul>`:esc(L("Keine","None"))}</td></tr>`).join("")}</tbody></table></div>`;
}
$("#invArea")&&$("#invArea").addEventListener("change",e=>{if(e.target.id==="invAreaSel"){invArea=e.target.value;renderInventory();}});
/* ---------- Zuordnung direkt in der Landkarte: Name oben, Bereich je Tool, Bereich umbenennen ---------- */
function invRootName(){const t=typeof team==="function"?team():{};return str(state.prefs.invName).trim()||str(t.name).trim()||L("Mein Arbeitsplatz","My workplace");}
let invDlgSave=null;
function invDlgOpen(title,html,save){$("#invDlgH").textContent=title;$("#invDlgBody").innerHTML=html;invDlgSave=save;$("#invDlg").showModal();const f=$("#invDlgBody input");if(f)f.focus();}
$("#invDlgSave")&&$("#invDlgSave").addEventListener("click",()=>{if(invDlgSave&&invDlgSave()!==false){$("#invDlg").close();invDlgSave=null;}});
$("#invDlgBody")&&$("#invDlgBody").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input[type=text],input:not([type])")){e.preventDefault();$("#invDlgSave").click();}});
function setToolAreas(t,areas){
  const p=normProfile(t.profile),before=profileStamp(p);p.areas=normProfile({areas}).areas;if(profileStamp(p)===before)return false;
  p.at=iso(new Date());t.profile=p;audit("steckbrief-geaendert",t.name,p.areas.length?L(`Bereiche: ${p.areas.join(", ")}.`,`Areas: ${p.areas.join(", ")}.`):L("Keinem Bereich mehr zugeordnet.","No longer assigned to an area."),{tool:t.id,steckbrief:profileToJson(p)||{}});return true;
}
function invRenameRoot(){
  invDlgOpen(L("Name der Landkarte","Name of the map"),`<label class="f">${esc(L("Name ganz oben","Name at the top"))} <small>${esc(L("Zum Beispiel der Name eurer Firma oder eures Teams. Leer lassen stellt den Vorgabewert wieder her.","For example the name of your company or team. Leave empty to restore the default."))}</small><input class="field" id="invDlgName" maxlength="60" value="${esc(state.prefs.invName||"")}" placeholder="${esc(invRootName())}" data-no-i18n></label>`,()=>{
    const v=$("#invDlgName").value.trim().slice(0,60);if(v===str(state.prefs.invName))return true;state.prefs.invName=v;
    audit("einstellung",L("Inventar und Landkarte","Inventory and map"),v?L(`Name der Landkarte: ${v}.`,`Name of the map: ${v}.`):L("Name der Landkarte zurückgesetzt.","Name of the map reset."),{inventar_name:v});commit();toast(L("Name gespeichert","Name saved"));return true;});
}
function invAssign(id){
  const t=toolById(id);if(!t)return;if(t.team){toast(L("Dieses Tool kommt aus dem Team-Standard. Die Zuordnung ändert, wer den Team-Standard gestaltet.","This tool comes from the team standard. Whoever designs the team standard changes the assignment."));return;}
  const all=inventory(state,[]).areas.map(a=>a.name).filter(n=>n!==NO_AREA),mine=(t.profile&&t.profile.areas||[]).map(normKey);
  invDlgOpen(L(`${t.name}: Bereiche`,`${t.name}: areas`),`${all.length?`<div class="f" style="display:grid;gap:6px"><span>${esc(L("Genutzt in diesen Bereichen","Used in these areas"))}</span><div class="inv-checks inv-areas">${all.map(a=>`<label><input type="checkbox" data-inv-a="${esc(a)}"${mine.includes(normKey(a))?" checked":""}> <span data-no-i18n>${esc(a)}</span></label>`).join("")}</div></div>`:""}
    <label class="f">${esc(all.length?L("Neuer Bereich","New area"):L("Bereich","Area"))} <small>${esc(L("Zum Beispiel Vertrieb. Mehrere mit Komma trennen.","For example Sales. Separate several with commas."))}</small><input class="field" id="invDlgNew" maxlength="120" data-no-i18n></label>`,()=>{
    const areas=[...document.querySelectorAll("#invDlgBody [data-inv-a]")].filter(c=>c.checked).map(c=>c.dataset.invA).concat($("#invDlgNew").value.split(/[,;]/));
    if(setToolAreas(t,areas)){commit();toast(L("Zuordnung gespeichert","Assignment saved"));}return true;});
}
function invRenameArea(name){
  invDlgOpen(L(`Bereich „${name}“ umbenennen`,`Rename area “${name}”`),`<label class="f">${esc(L("Neuer Name","New name"))} <small>${esc(L("Gilt für alle Tools dieses Bereichs. Leer lassen löst den Bereich auf.","Applies to all tools of this area. Leave empty to dissolve the area."))}</small><input class="field" id="invDlgName" maxlength="60" value="${esc(name)}" data-no-i18n></label>`,()=>{
    const v=$("#invDlgName").value.replace(/[,;]/g," ").trim().slice(0,60);if(v===name)return true;let n=0,team=0;
    state.tools.forEach(t=>{const p=t.profile;if(!p||!p.areas.some(a=>normKey(a)===normKey(name)))return;if(t.team){team++;return;}
      if(setToolAreas(t,p.areas.map(a=>normKey(a)===normKey(name)?v:a).filter(Boolean)))n++;});
    if(invArea===name)invArea="";if(n)commit();toast(team?L(`${n} Tools geändert. ${team} Tools aus dem Team-Standard bleiben, wie sie sind.`,`${n} tools changed. ${team} tools from the team standard stay as they are.`):L(`${n} Tools geändert`,`${n} tools changed`));return true;});
}
$("#invArea")&&$("#invArea").addEventListener("click",e=>{
  if(e.target.closest("[data-inv-rename-root]")){invRenameRoot();return;}
  const as=e.target.closest("[data-inv-assign]");if(as){invAssign(as.dataset.invAssign);return;}
  const ra=e.target.closest("[data-inv-rename-area]");if(ra){invRenameArea(ra.dataset.invRenameArea);return;}
  const v=e.target.closest("[data-inv-view]");if(v){invView=v.dataset.invView==="list"?"list":"map";renderInventory();return;}
  const m=e.target.closest("[data-inv-mode]");if(m){invMode=INV_MODES[m.dataset.invMode]?m.dataset.invMode:"nutzung";renderInventory();return;}
  if(e.target.closest("[data-inv-register]")){area="std";stdView="register";render();return;}
  if(e.target.closest("[data-inv-csv]")){downloadFile(L("Inventar_","Inventory_")+iso(new Date())+".csv",inventoryCsv(invNow()),"text/csv");return;}
});
$("#tplSearch")&&$("#tplSearch").addEventListener("input",()=>{if(area==="inv")renderInventory();});
