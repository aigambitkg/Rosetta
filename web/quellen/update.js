/* ===== Updates: neue Versionen anzeigen und per Klick installieren =====
   Nur in der Rosetta-App (Mac, Windows, Linux) und nur, wenn die App die Funktion "updates" meldet (eingebauter
   Update-Schlüssel). Aus, bis die Person einschaltet; die Wahl liegt in der App (nicht im Datenordner), weil sie
   diese Installation betrifft. Die Seite selbst sendet nie etwas: Abfrage, Laden, Prüfen (Signatur, Prüfsumme,
   nur höhere Version) und Installieren macht die App. Jede Installation steht im Freigabe-Protokoll.
   Nachrichten an die App: updateSet {an}, updateAsked, updateCheck, updateDownload {version}, updateApply {version}.
   Antworten kommen über window.__appUpdate(zustand). */
const UPD_ON=APP&&APP_FEATURES.includes("updates");
const UPD_DAY=20*3600*1000;
let upd=Object.assign({an:false,gefragt:false,gesperrt:"",letzte:"",status:"",angebot:null,fehler:"",fortschritt:0},
  (UPD_ON&&window.__COCKPIT_APP.update)||{});
const updL=(de,en)=>window.RosettaI18n&&RosettaI18n.lang==="en"?en:de;
const updSize=b=>b>=1048576?`${(b/1048576).toFixed(1).replace(".",updL(",","."))} MB`:`${Math.max(1,Math.round(b/1024))} KB`;
const updWhen=s=>{const d=s?new Date(s):null;return d&&!isNaN(d)?`${fmtDate.format(d)} ${fmtTime.format(d)}`:updL("noch nie","never");};
const updOffer=()=>upd.angebot&&typeof upd.angebot==="object"?upd.angebot:null;
const updNote=o=>{const n=o&&o.notizen||{};return String((updL("de","en")==="en"?n.en||n.de:n.de||n.en)||"");};
const updHint=o=>{const n=o&&o.hinweis||{};return String((updL("de","en")==="en"?n.en||n.de:n.de||n.en)||"");};

function renderUpdate(){
  const box=$("#updBox");if(!box)return;
  box.hidden=!UPD_ON;if(!UPD_ON){$("#updBanner").hidden=true;return;}
  const o=updOffer(),busy=upd.status==="laedt"||upd.status==="prueft"||upd.status==="installiert";
  $("#updOn").checked=!!upd.an;$("#updOn").disabled=!!upd.gesperrt;
  $("#updOnHint").textContent=upd.gesperrt?updL("von der Verwaltung abgeschaltet","switched off by your IT"):upd.an?updL("an","on"):updL("aus (Standard)","off (default)");
  $("#updNow").hidden=!upd.an;$("#updNow").disabled=busy||upd.status==="sucht";
  const st=$("#updState");
  const lines=[`${updL("Installiert","Installed")}: <b>${esc(COCKPIT_VERSION)}</b>`];
  if(upd.an)lines.push(`${updL("Zuletzt geprüft","Last checked")}: ${esc(updWhen(upd.letzte))}`);
  if(upd.status==="sucht")lines.push(updL("Suche nach neuen Versionen …","Looking for new versions …"));
  else if(upd.status==="aktuell")lines.push(updL("Rosetta ist aktuell.","Rosetta is up to date."));
  else if(upd.status==="fehler")lines.push(`<span class="warn">${esc(upd.fehler||updL("Prüfung nicht möglich.","Check failed."))}</span>`);
  st.innerHTML=lines.join(" · ");
  const of=$("#updOffer");of.hidden=!o;
  if(o){
    const h=updHint(o);
    $("#updOfferHead").textContent=updL(`Rosetta ${o.version} ist da`,`Rosetta ${o.version} is available`)+(o.groesse?` (${updSize(o.groesse)})`:"");
    $("#updOfferHint").hidden=!h;$("#updOfferHint").textContent=h;
    $("#updOfferNotes").textContent=updNote(o)||updL("Ohne Beschreibung.","No description.");
    const pr=$("#updProgress");pr.hidden=!busy&&upd.status!=="manuell";
    pr.textContent=upd.status==="laedt"?updL(`Lade … ${upd.fortschritt||0} %`,`Downloading … ${upd.fortschritt||0} %`)
      :upd.status==="prueft"?updL("Prüfe Signatur und Prüfsumme …","Checking signature and checksum …")
      :upd.status==="installiert"?updL("Geprüft. Rosetta installiert jetzt und startet neu …","Verified. Rosetta is installing and restarts …")
      :upd.status==="manuell"?(upd.fehler||""):"";
    $("#updInstall").disabled=busy;$("#updInstall").hidden=upd.status==="manuell";
  }
  renderUpdateBanner();
}
function renderUpdateBanner(){
  const b=$("#updBanner");if(!b)return;
  const done=!!(state.prefs.onb&&state.prefs.onb.done);
  const o=updOffer();
  if(UPD_ON&&upd.an&&o&&!upd.gesperrt){
    b.classList.toggle("warn",!!updHint(o));
    $("#updBannerText").textContent=updHint(o)||updL(`Rosetta ${o.version} ist da. Installieren dauert unter einer Minute, deine Daten bleiben unverändert.`,`Rosetta ${o.version} is available. Installing takes under a minute, your data stays as it is.`);
    $("#updBannerYes").textContent=updL("Ansehen","View");$("#updBannerNo").textContent=updL("Später","Later");
    b.dataset.mode="angebot";b.hidden=sessionStorage.getItem("rosetta-upd-later")===o.version;return;
  }
  if(UPD_ON&&!upd.an&&!upd.gefragt&&!upd.gesperrt&&done){
    b.classList.remove("warn");
    $("#updBannerText").textContent=updL("Soll Rosetta dir neue Versionen anzeigen? Dafür fragt die App einmal am Tag bei GitHub nach, ob es eine neue Version gibt. Dabei geht nur deine IP-Adresse mit, keine Inhalte. Installiert wird nur, wenn du klickst.","Should Rosetta show you new versions? The app then asks GitHub once a day whether there is one. Only your IP address goes along, no content. Nothing is installed unless you click.");
    $("#updBannerYes").textContent=updL("Ja, anzeigen","Yes, show them");$("#updBannerNo").textContent=updL("Nein, danke","No, thanks");
    b.dataset.mode="frage";b.hidden=false;return;
  }
  b.hidden=true;
}
function updSet(on){
  if(upd.gesperrt)return;
  upd.an=on;upd.gefragt=true;if(!on){upd.angebot=null;upd.status="";}
  appPost({type:"updateSet",an:on});
  audit("einstellung",updL("Updates","Updates"),on?updL("Neue Versionen anzeigen eingeschaltet (tägliche Abfrage bei GitHub).","Show new versions switched on (daily request to GitHub)."):updL("Neue Versionen anzeigen ausgeschaltet.","Show new versions switched off."));
  renderUpdate();
  if(on)updCheck();
}
function updCheck(){if(!UPD_ON||!upd.an||upd.gesperrt)return;upd.status="sucht";upd.fehler="";renderUpdate();appPost({type:"updateCheck"});}
async function updInstall(){
  const o=updOffer();if(!o)return;
  if(!(await askConfirm(updL(`Rosetta ${o.version} installieren?`,`Install Rosetta ${o.version}?`),
    updL("Rosetta lädt die Datei von GitHub, prüft Signatur und Prüfsumme, schließt sich und startet neu. Deine Daten bleiben, wie sie sind. Der Schritt steht im Freigabe-Protokoll.","Rosetta downloads the file from GitHub, checks signature and checksum, closes and restarts. Your data stays as it is. The step is recorded in the approval log."),
    updL("Installieren","Install"))))return;
  upd.status="laedt";upd.fortschritt=0;renderUpdate();
  appPost({type:"updateDownload",version:o.version});
}
/* the app has downloaded and verified the file: record it, save everything, then let the app install */
async function updReady(s){
  const o=updOffer()||{};
  audit("update","Rosetta",updL(`Update von ${COCKPIT_VERSION} auf ${s.version} installiert. Datei ${s.datei}, Signatur geprüft, SHA-256 ${s.sha256}.`,`Update from ${COCKPIT_VERSION} to ${s.version} installed. File ${s.datei}, signature verified, SHA-256 ${s.sha256}.`),
    {von:COCKPIT_VERSION,nach:s.version,datei:s.datei,sha256:s.sha256});
  try{await auditFlush();}catch(e){}
  if(typeof flushApp==="function")flushApp();
  setTimeout(()=>appPost({type:"updateApply",version:s.version||o.version}),300);
}
window.__appUpdate=s=>{
  if(!s||typeof s!=="object")return;
  const prev=upd.status;
  ["an","gefragt","gesperrt","letzte","status","fehler","fortschritt"].forEach(k=>{if(k in s)upd[k]=s[k];});
  if("angebot" in s)upd.angebot=s.angebot;
  if(s.status==="geladen"){upd.status="installiert";renderUpdate();updReady(s);return;}
  renderUpdate();
  if(s.status==="fehler"&&(prev==="laedt"||prev==="prueft"))toast(updL("Update nicht installiert: ","Update not installed: ")+tUI(s.fehler||""));
};
if(UPD_ON){
  $("#updOn").addEventListener("change",e=>updSet(e.target.checked));
  $("#updNow").addEventListener("click",updCheck);
  $("#updInstall").addEventListener("click",updInstall);
  $("#updBannerYes").addEventListener("click",()=>{
    if($("#updBanner").dataset.mode==="frage"){updSet(true);toast(updL("Rosetta zeigt dir ab jetzt neue Versionen an","Rosetta now shows you new versions"));return;}
    $("#syncPill").click();setTimeout(()=>{const b=$("#updBox");if(b)b.scrollIntoView({block:"center"});},80);
  });
  $("#updBannerNo").addEventListener("click",()=>{
    if($("#updBanner").dataset.mode==="frage"){upd.gefragt=true;appPost({type:"updateAsked"});renderUpdateBanner();return;}
    const o=updOffer();if(o)sessionStorage.setItem("rosetta-upd-later",o.version);renderUpdateBanner();
  });
  $("#syncPill").addEventListener("click",renderUpdate);
  renderUpdate();
  /* at most once a day, a few seconds after start, so it never delays opening Rosetta */
  if(upd.an&&!upd.gesperrt){const last=Date.parse(upd.letzte||"")||0;if(Date.now()-last>UPD_DAY)setTimeout(updCheck,4000);}
}
