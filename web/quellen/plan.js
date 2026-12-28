/* ===== Plan mit Freigabe (Harness Schritt 3 B, Kevs Freigabe 2026-12-24) =====
   - Will die KI etwas anlegen oder in einem Tab auslösen, legt sie vorher einen Plan vor. Lesen und reine Fragen brauchen keinen.
   - Diese Seite zeigt die Plankarte: je Schritt Werkzeug, Tool, Zweck, gelesene Daten, Wirkung, dazu die Pflicht-Regeln. Die
     Person ändert, streicht, setzt Haltepunkte und gibt frei.
   - Die App hält den freigegebenen Plan und gleicht jede Aktion nach fester Regel ab (linux/rosetta_plan.py, windows/app/Plan.cs,
     app/Plan.swift). Diese Seite entscheidet darüber nicht; sie zeigt nur, was die App zurückmeldet.
   - Der Plan ersetzt keine Bestätigung: Karten im Chat und Fenster der App bleiben. Er gilt für eine Aufgabe.
   - Was ein Schritt bewirkt, sagt Rosetta selbst (PLAN_WIRKT). Zweck und Daten sind Angaben der KI und so gekennzeichnet. ===== */
const PLAN_WIRKT={
  aufgabe_anlegen:["Legt eine Aufgabe an. Du gibst sie einzeln frei.","Adds a task. You approve it individually."],notiz_anlegen:["Legt eine Notiz an. Du gibst sie einzeln frei.","Adds a note. You approve it individually."],
  tool_erstellen:["Fügt ein Tool hinzu. Du gibst es einzeln frei.","Adds a tool. You approve it individually."],vorlage_erstellen:["Erstellt eine Vorlage. Du gibst sie einzeln frei.","Creates a template. You approve it individually."],
  ablauf_erstellen:["Erstellt einen Ablauf. Du gibst ihn einzeln frei.","Creates a workflow. You approve it individually."],standard_erstellen:["Erstellt einen Standard. Du gibst ihn einzeln frei.","Creates a standard. You approve it individually."],
  tab_oeffnen:["Öffnet eine Seite.","Opens a page."],tab_klicken:["Klickt im Tab. Jeden Klick mit Wirkung bestätigst du einzeln.","Clicks in the tab. You confirm every click with an effect individually."],
  tab_tippen:["Schreibt in ein Feld. Jede Eingabe bestätigst du einzeln.","Types into a field. You confirm every input individually."],tab_absenden:["Schreibt in ein Feld und schickt es mit Enter ab. Jedes Abschicken bestätigst du einzeln.","Types into a field and sends it with Enter. You confirm every sending individually."],tab_auswaehlen:["Wählt in einer Liste. Jede Auswahl bestätigst du einzeln.","Chooses from a list. You confirm every choice individually."],
  ablauf_starten:["Öffnet einen Ablauf. Du prüfst ihn und führst ihn aus.","Opens a workflow. You check it and carry it out."],text_kopieren:["Legt einen Text in die Zwischenablage.","Puts a text on the clipboard."],
  ablauf_lesen:["Liest nur.","Reads only."],vorlage_ausfuellen:["Füllt eine Vorlage aus, speichert nichts.","Fills in a template, saves nothing."],aufgaben_lesen:["Liest nur.","Reads only."],
  tabs_auflisten:["Liest nur.","Reads only."],tab_lesen:["Liest nur.","Reads only."],tab_scrollen:["Scrollt nur.","Scrolls only."]};
const PLAN_NUR_MIT=new Set(["aufgabe_anlegen","notiz_anlegen","tool_erstellen","vorlage_erstellen","ablauf_erstellen","standard_erstellen","tab_tippen","tab_auswaehlen"]);   // not even offered to the model without a plan
const PLAN_IMMER_TAB=["tabs_auflisten","tab_lesen","tab_scrollen","tab_oeffnen","tab_klicken"];   // reading, stored addresses and plain links
const planMehrfach=w=>/^tab_(klicken|tippen|absenden|auswaehlen|oeffnen)$|_(anlegen|erstellen)$/.test(w);
const PLAN_TOOL={name:"plan_vorlegen",description:"Legt der Person einen Plan zur Freigabe vor. Pflicht, bevor du etwas anlegst oder erstellst, eine selbst zusammengesetzte oder fremde Adresse öffnest oder in einem Tab klickst, schreibst oder auswählst. Nenne alle Schritte in der Reihenfolge, auch das Lesen. Für tab_tippen mit enter ist es ein eigener Schritt mit dem Werkzeug tab_absenden. Gibt den Plan zurück, wie ihn die Person freigegeben hat; nur dieser gilt. Ein neuer Plan ersetzt den alten.",
  input_schema:{type:"object",properties:{ziel:{type:"string",description:"Was am Ende erreicht ist, ein Satz"},schritte:{type:"array",items:{type:"object",properties:{
    werkzeug:{type:"string",enum:Object.keys(PLAN_WIRKT)},tool_id:{type:"string",description:"für Schritte im Tab: id des Tools"},adresse:{type:"string",description:"für Schritte im Tab ohne Tool: https://…"},
    zweck:{type:"string",description:"Wozu dieser Schritt dient, in einfachen Worten"},liest:{type:"string",description:"Welche Daten du dafür liest oder verwendest"},hoechstens:{type:"integer",description:"Wie oft der Schritt höchstens läuft, z. B. 4 für vier Felder (1 bis 20)"}},required:["werkzeug","zweck"]}}},required:["ziel","schritte"]}};

/* the tools the model gets: while planning only what reads, while carrying out only what the plan names */
function planWerkzeuge(alle,plan){
  if(!plan)return alle.filter(t=>!PLAN_NUR_MIT.has(t.name)).concat([PLAN_TOOL]);
  const w=new Set(plan.schritte.map(s=>s.werkzeug==="tab_absenden"?"tab_tippen":s.werkzeug));if([...w].some(x=>x.startsWith("tab")))PLAN_IMMER_TAB.forEach(x=>w.add(x));
  return alle.filter(t=>w.has(t.name)).concat([PLAN_TOOL]);
}
const planRegeltext=plan=>`
- Plan vor Wirkung: Bevor du etwas anlegst oder erstellst, eine selbst zusammengesetzte oder fremde Adresse öffnest oder in einem Tab etwas auslöst, legst du mit plan_vorlegen einen Plan vor. Ohne freigegebenen Plan führt Rosetta das nicht aus. Für reine Fragen, zum Lesen, für einfache Links und gespeicherte Adressen brauchst du keinen Plan.
- Lies vor dem Planen, was du dafür brauchst. Die Person kann den Plan ändern oder Schritte streichen: Es gilt nur die Fassung, die du zurückbekommst. Die Schritte laufen in dieser Reihenfolge und höchstens so oft wie angegeben. Weicht etwas ab, leg einen neuen Plan vor, statt es zu versuchen. Ein Plan gilt nur für die laufende Aufgabe und ersetzt keine einzelne Freigabe.
- Gerade gilt ${plan?`Plan ${plan.nummer} mit ${plan.schritte.length} Schritten`:"kein Plan"}.`;

/* what the model proposed, brought into shape: {ziel, schritte} or {fehler}. The place of a step is a tool of the person or a website. */
function planLesen(a){
  const l=Array.isArray(a.schritte)?a.schritte:[],out=[];if(!l.length||l.length>30)return {fehler:"Ein Plan hat 1 bis 30 Schritte."};
  const t1=(v,n)=>str(v).replace(/\s+/g," ").trim().slice(0,n);
  for(const [i,x] of l.entries()){const s=x&&typeof x==="object"?x:{},w=str(s.werkzeug),nr=i+1;
    if(!PLAN_WIRKT[w])return {fehler:`Schritt ${nr}: Dieses Werkzeug gibt es nicht. Möglich sind: ${Object.keys(PLAN_WIRKT).join(", ")}.`};
    const o={werkzeug:w,tool:"",adresse:"",ort:"",zweck:t1(s.zweck,200),liest:t1(s.liest,200),hoechstens:Number.isInteger(s.hoechstens)&&s.hoechstens>=1&&s.hoechstens<=20&&planMehrfach(w)?s.hoechstens:1,halt:false};
    if(!o.zweck)return {fehler:`Schritt ${nr}: Der Zweck fehlt.`};
    if(w.startsWith("tab_")){
      const id=str(s.tool_id),u=str(s.adresse),t=(id&&(toolById(id)||state.tools.find(z=>normKey(z.name)===normKey(id))))||(u&&planToolZu(u));
      if(t){o.tool=t.id;o.ort=t.name;if(!(state.prefs.ai.tabs||{})[t.id])return {fehler:`Schritt ${nr}: Für „${t.name}“ ist die Bedienung durch die KI ausgeschaltet. Einschalten kann das nur die Person im Tool.`};}
      else{const h=/^https?:/i.test(u)?siteOf(u):"";if(!h)return {fehler:`Schritt ${nr}: Nenne das Tool (tool_id) oder eine Adresse mit https://.`};o.adresse=u;o.ort=h;}
    }
    out.push(o);}
  return {ziel:t1(a.ziel,300),schritte:out};
}
/* the same question the app asks: does an address belong to a tool (its site or a site below it)? */
function planToolZu(u){let h="";try{h=new URL(u).host.toLowerCase().replace(/^www\./,"");}catch(e){}
  const teil=x=>{let t="";try{t=new URL(x).host.toLowerCase().replace(/^www\./,"");}catch(e){}return !!t&&!!h&&(h===t||h.endsWith("."+t));};
  return state.tools.find(t=>teil(t.web||"")||(t.pages||[]).some(p=>teil(p.url||"")))||null;}

/* what a new plan changes against the one that holds: per step "neu", "anders" or "", and the steps that are gone */
function planVergleich(alt,neu){
  const frei=alt.schritte.slice(),ort=s=>s.werkzeug+"|"+s.ort,out=new Array(neu.length).fill("neu");
  const nimm=(i,test)=>{const k=frei.findIndex(test);if(k<0)return false;frei.splice(k,1);return true;};
  neu.forEach((s,i)=>{if(nimm(i,x=>ort(x)===ort(s)&&x.zweck===s.zweck&&x.hoechstens===s.hoechstens))out[i]="";});
  neu.forEach((s,i)=>{if(out[i]&&nimm(i,x=>ort(x)===ort(s)))out[i]="anders";});
  return {je:out,weg:frei};
}

/* ---------- the card ---------- */
const planTitel=s=>spurWerkzeug(s.werkzeug)+(s.ort?" · "+s.ort:"");
const planMal=n=>n>1?L(`Höchstens ${n}-mal`,`At most ${n} times`):L("Einmal","Once");
/* o: {plan, alt, regeln, beruehrt}. Resolves {antwort:"ja"|"nein"|"angehalten", geaendert, schritte}; els.cancel stops it like every other card. */
function planKarte(o,log,els){
  const p=o.plan,diff=o.alt?planVergleich(o.alt,p.schritte):null,el=document.createElement("div");el.className="chat-ok chat-plan";
  const zeile=(s,i)=>{const d=diff?diff.je[i]:"";
    return `<li data-plan="${i}"><div class="plan-kopf"><b>${esc(planTitel(s))}</b>${d?` <span class="plan-neu">${esc(d==="neu"?L("neu","new"):L("geändert","changed"))}</span>`:""}<span class="plan-stand" data-plan-stand="${i}"></span></div>
      <div class="plan-zweck">${esc(s.zweck)}</div><label class="plan-edit">${esc(L("Zweck","Purpose"))}<textarea class="field" rows="2" maxlength="200" data-plan-zweck="${i}">${esc(s.zweck)}</textarea></label>
      <small class="hint">${esc(PLAN_WIRKT[s.werkzeug][isEn()?1:0])}${planMehrfach(s.werkzeug)?` <span data-plan-mal="${i}">${esc(planMal(s.hoechstens))}</span>.`:""}${s.liest?" "+esc(L("Verwendet: ","Uses: ")+s.liest):""}</small>
      <div class="plan-knopf">${planMehrfach(s.werkzeug)?`<label class="plan-edit">${esc(L("Höchstens","At most"))} <input class="field" type="number" min="1" max="20" value="${s.hoechstens}" data-plan-zahl="${i}"></label>`:""}
      ${PLAN_WIRKT[s.werkzeug]&&planMehrfach(s.werkzeug)?`<label><input type="checkbox" data-plan-halt="${i}"> ${esc(L("Vorher anhalten","Stop before this"))}</label>`:""}<label><input type="checkbox" data-plan-weg="${i}"> ${esc(L("Streichen","Remove"))}</label></div></li>`;};
  el.innerHTML=`<b>${esc(o.alt?L("Geänderter Plan: Freigabe nötig","Changed plan: approval needed"):L("Plan: Freigabe nötig","Plan: approval needed"))}</b><span>${esc(p.ziel)}</span>`+
    (o.beruehrt?`<span class="hint chat-touched">${esc(L("Achtung: Die KI hat vor diesem Plan fremde Inhalte gelesen. Prüfe genau, ob jeder Schritt zu deiner Aufgabe gehört.","Caution: the AI read outside content before making this plan. Check closely whether every step belongs to your task."))}</span>`:"")+
    `<ol class="plan-liste">${p.schritte.map(zeile).join("")}</ol>`+
    (diff&&diff.weg.length?`<span class="hint">${esc(L("Entfällt gegenüber dem bisherigen Plan: ","Dropped compared with the previous plan: ")+diff.weg.map(planTitel).join(", "))}</span>`:"")+
    (o.regeln.length?`<details class="plan-regeln"><summary>${esc(L(`Pflicht-Regeln dazu (${o.regeln.length})`,`Mandatory rules for this (${o.regeln.length})`))}</summary><ul>${o.regeln.map(r=>`<li>${esc(r.text)} <small class="hint">(${esc(r.std)})</small></li>`).join("")}</ul></details>`:"")+
    `<span class="hint">${esc(L("Zweck und Daten sind Angaben der KI. Die App lässt nur diese Schritte zu, in dieser Reihenfolge. Einzelne Bestätigungen kommen trotzdem.","Purpose and data are statements of the AI. The app allows only these steps, in this order. Individual confirmations still follow."))}</span>
    <div class="chat-ok-btns"><button class="btn small primary" type="button" data-ok="1">${esc(L("Plan freigeben","Approve plan"))}</button><button class="btn small" type="button" data-plan-aendern>${esc(L("Ändern","Edit"))}</button><button class="btn small" type="button" data-ok="0">${esc(L("Ablehnen","Decline"))}</button></div>`;
  const q=(n,i)=>el.querySelector(`[data-plan-${n}="${i}"]`);
  const jetzt=()=>p.schritte.map((s,i)=>Object.assign({},s,{nrAlt:i,zweck:q("zweck",i).value.replace(/\s+/g," ").trim().slice(0,200)||s.zweck,hoechstens:q("zahl",i)?Math.min(20,Math.max(1,Math.round(Number(q("zahl",i).value))||1)):s.hoechstens,halt:!!(q("halt",i)&&q("halt",i).checked)})).filter((s,i)=>!q("weg",i).checked);
  el.addEventListener("input",()=>{const l=jetzt();el.querySelector('[data-ok="1"]').disabled=!l.length;
    p.schritte.forEach((s,i)=>{const n=l.find(x=>x.nrAlt===i);el.querySelector(`[data-plan="${i}"]`).classList.toggle("weg",!n);if(n){el.querySelector(`[data-plan="${i}"] .plan-zweck`).textContent=n.zweck;if(q("mal",i))q("mal",i).textContent=planMal(n.hoechstens);}});});
  log.appendChild(el);
  /* a long plan starts at its first step: nobody should see the button before the steps */
  log.scrollTop=el.offsetHeight>log.clientHeight?log.scrollTop+el.getBoundingClientRect().top-log.getBoundingClientRect().top:log.scrollHeight;
  return new Promise(res=>{
    const zu=text=>{el.classList.remove("edit");el.querySelectorAll(".plan-knopf input").forEach(x=>{x.disabled=true;});el.querySelector(".chat-ok-btns").outerHTML=`<span class="hint">${esc(text)}</span>`;};
    el.addEventListener("click",e=>{if(e.target.closest("[data-plan-aendern]")){el.classList.toggle("edit");return;}
      const b=e.target.closest("[data-ok]");if(!b||!el.querySelector(".chat-ok-btns"))return;const ok=b.dataset.ok==="1",schritte=jetzt();
      el.classList.add(ok?"yes":"no");zu(ok?L("Freigegeben","Approved"):L("Abgelehnt","Declined"));
      const geaendert=ok&&(schritte.length!==p.schritte.length||schritte.some(s=>s.halt||s.zweck!==p.schritte[s.nrAlt].zweck||s.hoechstens!==p.schritte[s.nrAlt].hoechstens));
      /* the numbers of the approved plan: struck steps no longer count */
      if(ok)schritte.forEach((s,i)=>{q("stand",s.nrAlt).dataset.planNr=i+1;});
      res({antwort:ok?"ja":"nein",geaendert,schritte,el});});
    els.cancel=()=>{if(el.querySelector(".chat-ok-btns")){zu(L("Angehalten","Stopped"));res({antwort:"angehalten",geaendert:false,schritte:[],el});}};
  });
}
/* the plan as the model gets it back. Steps are named by their number in the proposal, not by the tool's name: the input check
   takes tool names out of every text that comes back, because outside text uses them to steer the AI. */
const planAntwort=(schritte,geaendert)=>JSON.stringify({freigegeben:true,geaendert_von_der_person:geaendert||undefined,schritte:schritte.map((s,i)=>({nr:i+1,in_deinem_vorschlag_nr:s.nrAlt+1,was:SPUR_WERKZEUG[s.werkzeug][0],ort:s.ort||undefined,zweck:s.zweck,hoechstens:s.hoechstens,haltepunkt:s.halt||undefined}))});

/* ---------- planned against done, as counted by the app ---------- */
const planZahlen=stand=>(stand&&Array.isArray(stand.abgleich)?stand.abgleich:[]).map(x=>{const [nr,getan,hoechstens,frei]=str(x).split(":").map(Number);return {nr,getan,hoechstens,frei};});
function planStandZeigen(plan,stand){
  if(!plan||!plan.el||!stand||stand.nummer!==plan.nummer)return;
  planZahlen(stand).forEach(z=>{const x=plan.el.querySelector(`[data-plan-nr="${z.nr}"]`);if(!x)return;const da=z.getan+z.frei>0;
    x.classList.toggle("da",da);x.textContent=!da?"":z.hoechstens>1&&z.getan?L(`✓ ${z.getan} von höchstens ${z.hoechstens}`,`✓ ${z.getan} of at most ${z.hoechstens}`):L("✓ erledigt","✓ done");});
}
function planSchlussText(stand){
  const z=planZahlen(stand),da=z.filter(x=>x.getan+x.frei>0).length,n=stand.abgewiesen||0,wo=stand.nummer?L("außerhalb des Plans","outside the plan"):L("ohne Plan","without a plan");
  return (stand.nummer?L(`Abgleich mit dem Plan: ${da} von ${z.length} Schritten gelaufen. `,`Compared with the plan: ${da} of ${z.length} steps carried out. `):"")+
    (n?L(`${n===1?"Ein Versuch":n+" Versuche"} ${wo} abgewiesen, nichts davon ausgeführt.`,`${n===1?"One attempt":n+" attempts"} ${wo} refused, none of it carried out.`):L("Kein Versuch außerhalb des Plans.","No attempt outside the plan."));
}
