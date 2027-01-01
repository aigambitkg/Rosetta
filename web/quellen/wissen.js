
/* ===== Wissen: die eigene Wissensbasis (Harness Phase 4, Schritt A). Einträge liegen als Textdateien im Ordner
   "wissen" des Datenordners, eine Datei je Eintrag, mit Dateikopf (Herkunft, verantwortlich, Stand, nächste Prüfung, Status).
   Die Suche läuft mit festen Regeln auf dem Gerät (harness/suche.js), ohne KI und ohne Netz. Dateien liest die Seite selbst
   (lesen.js), auf Mac, Windows und Linux gleich. Die KI liest dieses Wissen in diesem Schritt noch nicht. ===== */
var WISSEN_OK=APP&&APP_FEATURES.includes("wissen");
var WIS_MAX_TEXT=2000000,WIS_STATUS=["entwurf","gueltig","ausgelaufen"];
var wis={geladen:false,laedt:false,fehler:"",liste:[],zuviel:false,uebersprungen:0,filter:"",prep:new Map()},wisWait=new Map(),wisNr=0,wisEd=null,wisKern=null;
const wisStatusName=s=>({entwurf:L("Entwurf","Draft"),gueltig:L("Gültig","Valid"),ausgelaufen:L("Ausgelaufen","Expired")})[s]||s;
const wisOneLine=v=>String(v==null?"":v).replace(/[\r\n\u2028\u2029]+/g," ").trim();
const wisDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""))?String(v):"";
const wisDateShow=v=>!v?"":isEn()?v:isoToDe(v);
const wisFaellig=e=>e.status==="gueltig"&&!!e.naechste_pruefung&&e.naechste_pruefung<iso(new Date());
function wisPost(op,extra){
  return new Promise(res=>{
    if(!WISSEN_OK){res({ok:false,fehler:"unbekannt"});return;}
    const id="w"+(++wisNr);wisWait.set(id,res);appPost(Object.assign({type:"wissen",id,op},extra||{}));
  });
}
window.__appWissen=(id,res)=>{const r=wisWait.get(id);if(r){wisWait.delete(id);r(res&&typeof res==="object"?res:{ok:false,fehler:"unbekannt"});}};
function wisFehlerText(code){
  return ({name:L("Der Dateiname passt nicht.","The file name does not fit."),
    "zu-gross":L("Das ist zu groß. Eine Datei darf höchstens 25 MB haben, ein Eintrag höchstens 2 Millionen Zeichen.","This is too large. A file may have at most 25 MB, an entry at most 2 million characters."),
    voll:L("Der Ordner „wissen“ ist voll (höchstens 5000 Einträge oder 200 MB).","The folder “wissen” is full (at most 5000 entries or 200 MB)."),
    schreiben:L("Die Datei ließ sich nicht schreiben. Nichts wurde geändert.","The file could not be written. Nothing was changed."),
    lesen:L("Die Datei ließ sich nicht lesen.","The file could not be read.")})[code]||L("Das hat nicht geklappt. Nichts wurde geändert.","That did not work. Nothing was changed.");
}
/* one entry <-> one file. The header is plain "key: value" lines between two lines of three dashes. */
function wisZuDatei(e){
  const h=[["rosetta_wissen","1"],["titel",e.titel],["status",e.status],["verantwortlich",e.verantwortlich],["stand",e.stand],["naechste_pruefung",e.naechste_pruefung],["herkunft",e.herkunft],["datei",e.datei],["datei_sha256",e.datei_sha256],["gelesen_mit",e.gelesen_mit],["lese_hinweis",e.lese_hinweis],["stichworte",e.stichworte],["ki_lesen",e.ki_lesen==="ja"?"ja":"nein"],["cloud",e.cloud==="ja"?"ja":"nein"],["angelegt",e.angelegt],["geaendert",e.geaendert]];
  return "---\n"+h.map(([k,v])=>k+": "+wisOneLine(v)).join("\n")+"\n---\n\n"+String(e.text||"").replace(/\r\n?/g,"\n").replace(/\s+$/,"")+"\n";
}
function wisVonDatei(name,content){
  const id=String(name).replace(/\.md$/,""),raw=String(content||"").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  const e={id,name:String(name),titel:"",status:"entwurf",verantwortlich:"",stand:"",naechste_pruefung:"",herkunft:"eigen",datei:"",datei_sha256:"",gelesen_mit:"",lese_hinweis:"",stichworte:"",ki_lesen:"nein",cloud:"nein",angelegt:"",geaendert:"",text:raw,ohneKopf:true};
  if(raw.startsWith("---\n")){
    const end=raw.indexOf("\n---",3);
    if(end>0&&(raw.length===end+4||raw[end+4]==="\n")){
      const head={};raw.slice(4,end).split("\n").forEach(l=>{const i=l.indexOf(":");if(i>0)head[l.slice(0,i).trim().toLowerCase()]=l.slice(i+1).trim();});
      if(head.rosetta_wissen!==undefined){
        e.ohneKopf=false;e.text=raw.slice(end+4).replace(/^\n+/,"");
        ["titel","verantwortlich","datei","stichworte","angelegt","geaendert"].forEach(k=>{e[k]=String(head[k]||"").slice(0,300);});
        e.status=WIS_STATUS.includes(head.status)?head.status:"entwurf";e.stand=wisDate(head.stand);e.naechste_pruefung=wisDate(head.naechste_pruefung);
        e.herkunft=head.herkunft==="datei"?"datei":"eigen";e.datei_sha256=/^[0-9a-f]{64}$/.test(head.datei_sha256||"")?head.datei_sha256:"";
        e.gelesen_mit=["eingebaut","pdfkit","pdftotext"].includes(head.gelesen_mit)?head.gelesen_mit:"";e.lese_hinweis=/^[a-z-]{1,20}$/.test(head.lese_hinweis||"")?head.lese_hinweis:"";
        e.ki_lesen=head.ki_lesen==="ja"?"ja":"nein";e.cloud=head.cloud==="ja"?"ja":"nein";
      }
    }
  }
  e.text=e.text.replace(/\s+$/,"");
  if(!e.titel)e.titel=((/^#{1,6}[ \t]+(.+)$/m.exec(e.text)||[])[1]||id).trim().slice(0,300);
  /* a valid entry needs a responsible person and a text; a file that lacks them is shown as a draft */
  if(e.status==="gueltig"&&(!e.verantwortlich||!e.text))e.status="entwurf";
  return e;
}
function wisNeueId(){let id;do{id="w-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7);}while(wis.liste.some(e=>e.id===id));return id;}
function wisSuchkern(){if(!wisKern&&typeof Suche==="function"&&typeof SUCHE_REGELN==="object")wisKern=Suche(SUCHE_REGELN);return wisKern;}
function wisPrep(e){
  const k=wisSuchkern();if(!k)return null;
  const key=e.geaendert+"|"+e.titel+"|"+e.stichworte+"|"+e.text.length;let p=wis.prep.get(e.id);
  if(!p||p.key!==key){p={key,v:k.vorbereiten({id:e.id,titel:(e.titel+" "+e.stichworte).trim(),text:e.text})};wis.prep.set(e.id,p);}
  return p.v;
}
async function wisLaden(){
  if(!WISSEN_OK||wis.laedt)return;
  wis.laedt=true;wis.fehler="";renderWissen();
  const r=await wisPost("lesen");wis.laedt=false;
  if(!r.ok){wis.fehler=wisFehlerText(r.fehler);wis.geladen=true;renderWissen();return;}
  wis.liste=(Array.isArray(r.eintraege)?r.eintraege:[]).filter(x=>x&&typeof x.name==="string"&&/^[a-z0-9][a-z0-9-]{0,62}\.md$/.test(x.name)).map(x=>wisVonDatei(x.name,x.content));
  wis.zuviel=!!r.zuviel;wis.uebersprungen=Number(r.uebersprungen)||0;wis.geladen=true;
  const ids=new Set(wis.liste.map(e=>e.id));[...wis.prep.keys()].forEach(k=>{if(!ids.has(k))wis.prep.delete(k);});
  renderWissen();
}
/* marks inside a snippet are given in code points, so they stay right for every script */
function wisMarkHtml(text,marken){
  const cps=Array.from(String(text||""));let out="",pos=0;
  (marken||[]).slice().sort((a,b)=>a[0]-b[0]).forEach(m=>{const a=Math.max(pos,m[0]|0),b=Math.min(cps.length,m[1]|0);if(b<=a)return;out+=esc(cps.slice(pos,a).join(""))+"<mark>"+esc(cps.slice(a,b).join(""))+"</mark>";pos=b;});
  return out+esc(cps.slice(pos).join(""));
}
function wisChips(e){
  const c=[`<span class="wis-chip wis-${esc(e.status)}">${esc(wisStatusName(e.status))}</span>`];
  if(wisFaellig(e))c.push(`<span class="wis-chip wis-faellig">${esc(L("Prüfung fällig","Review due"))}</span>`);
  if(e.herkunft==="datei")c.push(`<span class="wis-chip">${esc(L("Aus Datei","From file"))}</span>`);
  if(e.ohneKopf)c.push(`<span class="wis-chip">${esc(L("Ohne Dateikopf","No file header"))}</span>`);
  return c.join("");
}
function wisMeta(e){
  return [e.verantwortlich?L("Verantwortlich: ","Responsible: ")+e.verantwortlich:L("Niemand verantwortlich","Nobody responsible"),e.stand?L("Stand ","As of ")+wisDateShow(e.stand):"",e.naechste_pruefung?L("Nächste Prüfung ","Next review ")+wisDateShow(e.naechste_pruefung):"",e.datei?L("Datei: ","File: ")+e.datei:""].filter(Boolean).join(" · ");
}
function wisCard(e,hits){
  const body=hits?hits.map(h=>`<div class="wis-hit"><div class="wis-where">${esc(L("Abschnitt ","Section ")+h.nr+(h.titel?": "+h.titel:""))}</div><div class="wis-snip">${wisMarkHtml(h.ausschnitt,h.marken)}</div><div class="wis-why">${esc(L("Gefunden wegen: ","Found because of: ")+h.worte.map(w=>w[0]+" ("+(w[1]==="genau"?L("ganzes Wort","whole word"):L("Wortteil","part of a word"))+")").join(", ")+(h.alle?"":L(". Nicht alle Suchworte kommen vor.",". Not all search words occur.")))}</div></div>`).join(""):`<div class="wis-snip">${esc(Array.from(e.text.replace(/\s+/g," ")).slice(0,220).join(""))}</div>`;
  return `<article class="wis-card" data-wis="${esc(e.id)}"><div class="wis-top"><button type="button" class="wis-title" data-wis-open="${esc(e.id)}">${esc(e.titel)}</button><span class="wis-chips">${wisChips(e)}</span></div><div class="wis-meta">${esc(wisMeta(e))}</div>${body}</article>`;
}
function renderWissen(){
  const el=$("#wisArea");if(!el||!wis)return;
  if($("#wisMenu"))$("#wisMenu").hidden=!WISSEN_OK;
  if(area!=="wis"){el.hidden=true;return;}
  el.hidden=false;
  if(!WISSEN_OK){el.innerHTML=`<div class="empty-big"><strong>${esc(L("Wissen gibt es in der Rosetta-App","Knowledge is available in the Rosetta app"))}</strong>${esc(L("Die Wissensbasis liegt als Dateien im Datenordner der App. Im Browser allein gibt es sie nicht.","The knowledge base is kept as files in the data folder of the app. It does not exist in the browser alone."))}</div>`;return;}
  if(!wis.geladen){el.innerHTML=`<p class="hint">${esc(L("Wissen wird geladen …","Loading knowledge …"))}</p>`;if(!wis.laedt)wisLaden();return;}
  const all=wis.liste,n=s=>all.filter(e=>e.status===s).length,due=all.filter(wisFaellig).length;
  const chip=(k,l,c)=>`<button type="button" data-wis-filter="${k}" aria-pressed="${wis.filter===k}">${esc(l)}${c!==undefined?` <span class="cnt">${c}</span>`:""}</button>`;
  let html=`<p class="hint" style="margin:0 0 10px">${esc(L("Hier liegt das Wissen deiner Firma: eine Datei je Eintrag im Ordner „wissen“ auf diesem Gerät. Die Suche läuft mit festen Regeln auf diesem Gerät, ohne KI und ohne Netz. Die KI liest dieses Wissen noch nicht, das folgt mit einer späteren Version und nur mit deiner Freigabe je Eintrag.","This is your company’s knowledge: one file per entry in the folder “wissen” on this device. The search runs with fixed rules on this device, without AI and without network. The AI does not read this knowledge yet; that follows with a later version and only with your approval per entry."))}</p>
    <div class="std-chips wis-bar">${chip("",L("Alle","All"),all.length)}${chip("gueltig",wisStatusName("gueltig"),n("gueltig"))}${chip("entwurf",wisStatusName("entwurf"),n("entwurf"))}${chip("ausgelaufen",wisStatusName("ausgelaufen"),n("ausgelaufen"))}${due?chip("faellig",L("Prüfung fällig","Review due"),due):""}<button type="button" class="cov-open" data-wis-datei>${esc(L("Datei aufnehmen","Add a file"))}</button><button type="button" data-wis-ordner>${esc(L("Ordner zeigen","Show folder"))}</button><button type="button" data-wis-neu-laden>${esc(L("Neu laden","Reload"))}</button></div>`;
  if(wis.fehler)html+=`<p class="wis-warn" role="alert">${esc(wis.fehler)}</p>`;
  if(wis.zuviel||wis.uebersprungen)html+=`<p class="wis-warn">${esc(L(`Nicht alles wurde geladen. Übersprungen: ${wis.uebersprungen} ${wis.uebersprungen===1?"Datei":"Dateien"} im Ordner „wissen“ (zu groß, zu viele oder unpassender Name).`,`Not everything was loaded. Skipped: ${wis.uebersprungen} ${wis.uebersprungen===1?"file":"files"} in the folder “wissen” (too large, too many or unsuitable name).`))}</p>`;
  const pass=e=>!wis.filter||(wis.filter==="faellig"?wisFaellig(e):e.status===wis.filter);
  const q=String(query||"").trim(),k=wisSuchkern();
  if(!all.length){html+=`<div class="empty-big"><strong>${esc(L("Noch kein Wissen","No knowledge yet"))}</strong>${esc(L("Lege einen Eintrag an oder nimm eine Datei auf (PDF, Word, Excel, PowerPoint, OpenDocument, Text). Der Text wird auf diesem Gerät gelesen, nichts wird hochgeladen.","Create an entry or add a file (PDF, Word, Excel, PowerPoint, OpenDocument, text). The text is read on this device, nothing is uploaded."))}</div>`;el.innerHTML=html;return;}
  if(q&&k){
    const pool=all.filter(pass),live=pool.filter(e=>e.status!=="ausgelaufen"),old=pool.filter(e=>e.status==="ausgelaufen");
    const run=list=>{const r=k.suchen(list.map(wisPrep).filter(Boolean),q),by=new Map();r.treffer.forEach(t=>{if(!by.has(t.id))by.set(t.id,[]);if(by.get(t.id).length<3)by.get(t.id).push(t);});return {r,by};};
    const a=run(live),b=run(old),byId=new Map(all.map(e=>[e.id,e]));
    if(!a.r.worte.length){html+=`<p class="hint">${esc(L("Die Suche braucht mindestens ein Wort mit zwei Zeichen, das kein Füllwort ist.","The search needs at least one word with two characters that is not a filler word."))}</p>`;}
    else{
      html+=`<p class="wis-info">${esc(L(`${a.by.size} ${a.by.size===1?"Eintrag":"Einträge"} gefunden. Gesucht nach: ${a.r.worte.join(", ")}. Regeln der Suche: Fassung ${a.r.fassung}.`,`${a.by.size} ${a.by.size===1?"entry":"entries"} found. Searched for: ${a.r.worte.join(", ")}. Search rules: version ${a.r.fassung}.`))}</p>`;
      html+=[...a.by.keys()].map(id=>wisCard(byId.get(id),a.by.get(id))).join("")||`<div class="empty-big"><strong>${esc(L("Nichts gefunden","Nothing found"))}</strong>${esc(L("In keinem gültigen Eintrag und in keinem Entwurf kommt eines der Suchworte vor.","None of the search words occurs in any valid entry or draft."))}</div>`;
      if(b.by.size)html+=`<details class="wis-old"><summary>${esc(L(`Ausgelaufen, gilt nicht mehr (${b.by.size})`,`Expired, no longer valid (${b.by.size})`))}</summary>${[...b.by.keys()].map(id=>wisCard(byId.get(id),b.by.get(id))).join("")}</details>`;
    }
  }else{
    const list=all.filter(pass).sort((x,y)=>(wisFaellig(y)-wisFaellig(x))||x.titel.localeCompare(y.titel));
    html+=list.map(e=>wisCard(e,null)).join("")||`<p class="hint">${esc(L("Kein Eintrag passt zu dieser Auswahl.","No entry matches this selection."))}</p>`;
  }
  el.innerHTML=html;
}
function wisHinweisText(h){
  return ({"kein-text":L("Diese Datei enthält keinen lesbaren Text, vermutlich nur Bilder (gescannt). Eine Texterkennung ist nicht eingebaut. Du kannst den Text selbst eintragen.","This file contains no readable text, probably only images (scanned). Text recognition is not built in. You can enter the text yourself."),
    teilweise:L("Der Text konnte nur zum Teil gelesen werden. Bitte vergleiche ihn mit der Datei, bevor du den Eintrag gültig setzt.","The text could only be read in part. Please compare it with the file before you set the entry to valid."),
    gekuerzt:L("Die Datei ist sehr lang. Der Text wurde gekürzt.","The file is very long. The text was shortened."),
    passwort:L("Diese Datei ist mit einem Kennwort geschützt. Öffne sie mit dem Kennwort, speichere sie ohne Schutz und nimm sie dann auf.","This file is protected with a password. Open it with the password, save it without protection and then add it."),
    "geschuetzt-neu":L("Diese Datei ist mit einem Verfahren geschützt, das Rosetta nicht lesen kann.","This file is protected with a method Rosetta cannot read."),
    geschuetzt:L("Diese Datei ist geschützt und ließ sich nicht lesen.","This file is protected and could not be read."),
    beschaedigt:L("Diese Datei ist beschädigt oder keine gültige Datei ihrer Art.","This file is damaged or not a valid file of its kind."),
    unbekannt:L("Diese Dateiart kann Rosetta nicht lesen. Es gehen PDF, Word, Excel, PowerPoint, OpenDocument und Textdateien.","Rosetta cannot read this kind of file. PDF, Word, Excel, PowerPoint, OpenDocument and text files work."),
    "zu-gross":L("Die Datei ist zu groß (höchstens 25 MB).","The file is too large (at most 25 MB)."),
    leer:L("Die Datei ist leer.","The file is empty.")})[h]||"";
}
function wisBytes(b64){const s=atob(String(b64||"")),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
const wisHex=u=>Array.from(u,x=>x.toString(16).padStart(2,"0")).join("");
/* reads a file the person picked in the app's own file window; nothing is saved before the person confirms the draft */
async function wisDateiAufnehmen(){
  const r=await wisPost("datei");
  if(!r.ok){if(!r.abgebrochen)toast(wisFehlerText(r.fehler));return;}
  let bytes;try{bytes=wisBytes(r.base64);}catch(err){toast(wisFehlerText("lesen"));return;}
  const name=wisOneLine(r.name).slice(0,200)||"Datei";
  let res;try{res=Lesen.dateiText(name,bytes,{seite:L("Seite","Page"),folie:L("Folie","Slide"),tabelle:L("Tabelle","Sheet")});}catch(err){res={text:"",hinweis:"beschaedigt",seiten:0};}
  let text=String(res.text||""),hinweis=res.hinweis||"",weg="eingebaut";
  /* the built-in reader comes first, so every device reads the same; only where it finds nothing, the text the device itself read is taken */
  if((!text.trim()||["kein-text","passwort","geschuetzt","geschuetzt-neu","beschaedigt"].includes(hinweis))&&typeof r.text==="string"&&r.text.trim()&&(r.weg==="pdfkit"||r.weg==="pdftotext")){text=r.text;weg=r.weg;hinweis="";}
  if(text.length>WIS_MAX_TEXT){text=text.slice(0,WIS_MAX_TEXT);hinweis="gekuerzt";}
  const today=iso(new Date()),next=new Date();next.setFullYear(next.getFullYear()+1);
  wisOpen(null,{titel:name.replace(/\.[A-Za-z0-9]{1,8}$/,"").slice(0,120),text:text.replace(/\s+$/,""),herkunft:"datei",datei:name,datei_sha256:wisHex(Lesen.sha256(bytes)),gelesen_mit:weg,lese_hinweis:hinweis,stand:today,naechste_pruefung:iso(next)});
}
function wisOpen(id,vorlage){
  const today=iso(new Date()),next=new Date();next.setFullYear(next.getFullYear()+1);
  const alt=id?wis.liste.find(e=>e.id===id):null;if(id&&!alt)return;
  const e=Object.assign({id:"",titel:"",status:"entwurf",verantwortlich:str(meValue(state,"meinname")).trim(),stand:today,naechste_pruefung:iso(next),herkunft:"eigen",datei:"",datei_sha256:"",gelesen_mit:"",lese_hinweis:"",stichworte:"",ki_lesen:"nein",cloud:"nein",angelegt:"",geaendert:"",text:""},alt||vorlage||{});
  wisEd={alt,e};
  $("#wisDlgH").textContent=alt?L("Eintrag bearbeiten","Edit entry"):e.herkunft==="datei"?L("Datei aufnehmen: bitte prüfen","Add a file: please check"):L("Neuer Eintrag","New entry");
  const hin=wisHinweisText(e.lese_hinweis),opt=s=>`<option value="${s}"${e.status===s?" selected":""}>${esc(wisStatusName(s))}</option>`;
  $("#wisDlgBody").innerHTML=`${e.herkunft==="datei"?`<p class="hint" style="margin:0">${esc(L("Herkunft: Datei ","Origin: file ")+e.datei+(e.gelesen_mit==="eingebaut"?L(", gelesen mit dem eingebauten Leser von Rosetta",", read with Rosetta’s built-in reader"):e.gelesen_mit?L(", gelesen mit dem Lesedienst dieses Geräts",", read with this device’s own reader"):"")+L(". Die Datei selbst bleibt, wo sie ist. Rosetta speichert nur den Text und einen Prüfwert der Datei.",". The file itself stays where it is. Rosetta stores only the text and a checksum of the file."))}</p>`:""}
    ${hin?`<p class="wis-warn" role="alert">${esc(hin)}</p>`:""}
    <label class="f">${esc(L("Titel","Title"))}<input class="field" id="wisTitel" maxlength="120" value="${esc(e.titel)}"></label>
    <div class="wis-grid"><label class="f">${esc(L("Status","Status"))}<select class="field" id="wisStatus">${WIS_STATUS.map(opt).join("")}</select></label>
    <label class="f">${esc(L("Verantwortlich","Responsible"))}<input class="field" id="wisWer" maxlength="120" value="${esc(e.verantwortlich)}"></label>
    <label class="f">${esc(L("Stand","As of"))}<input class="field" type="date" id="wisStand" value="${esc(e.stand)}"></label>
    <label class="f">${esc(L("Nächste Prüfung","Next review"))}<input class="field" type="date" id="wisPruef" value="${esc(e.naechste_pruefung)}"></label></div>
    <label class="f">${esc(L("Stichworte","Keywords"))} <small>${esc(L("Mit Komma getrennt. Die Suche findet den Eintrag auch über diese Worte.","Separated by commas. The search also finds the entry through these words."))}</small><input class="field" id="wisStich" maxlength="300" value="${esc(e.stichworte)}"></label>
    <label class="f">${esc(L("Text","Text"))} <small>${esc(L("Eine Zeile, die mit # beginnt, ist eine Überschrift und teilt den Text in Abschnitte.","A line that starts with # is a heading and divides the text into sections."))}</small><textarea class="field" id="wisText" rows="14" spellcheck="false"></textarea></label>
    <p class="hint" style="margin:0">${esc(L("„Gültig“ heißt: Eine verantwortliche Person steht für den Inhalt ein. Ein Entwurf wird gefunden, ist aber als Entwurf gekennzeichnet. Ausgelaufenes erscheint nur noch getrennt.","“Valid” means: a responsible person stands for the content. A draft is found but marked as a draft. Expired entries only appear separately."))}</p>`;
  $("#wisText").value=e.text;$("#wisDlgDel").hidden=!alt;$("#wisDlgDel").textContent=L("Löschen","Delete");$("#wisDlgNo").textContent=L("Abbrechen","Cancel");$("#wisDlgSave").textContent=L("Speichern","Save");
  $("#wisDlg").showModal();$("#wisTitel").focus();
}
async function wisSpeichern(){
  if(!wisEd)return;
  const e=Object.assign({},wisEd.e),alt=wisEd.alt;
  e.titel=wisOneLine($("#wisTitel").value).slice(0,120);e.status=WIS_STATUS.includes($("#wisStatus").value)?$("#wisStatus").value:"entwurf";e.verantwortlich=wisOneLine($("#wisWer").value).slice(0,120);
  e.stand=wisDate($("#wisStand").value);e.naechste_pruefung=wisDate($("#wisPruef").value);e.stichworte=wisOneLine($("#wisStich").value).slice(0,300);e.text=$("#wisText").value.replace(/\r\n?/g,"\n").replace(/\s+$/,"");
  if(!e.titel){toast(L("Bitte gib einen Titel an.","Please enter a title."));$("#wisTitel").focus();return;}
  if(e.text.length>WIS_MAX_TEXT){toast(wisFehlerText("zu-gross"));return;}
  if(e.status==="gueltig"&&!e.text){toast(L("Ein gültiger Eintrag braucht bitte einen Text.","A valid entry needs a text, please."));$("#wisText").focus();return;}
  if(e.status==="gueltig"&&!e.verantwortlich){toast(L("Ein gültiger Eintrag braucht bitte eine verantwortliche Person.","A valid entry needs a responsible person, please."));$("#wisWer").focus();return;}
  const now=new Date().toISOString().replace(/\.\d+Z$/,"Z");
  if(!alt){e.id=wisNeueId();e.name=e.id+".md";e.angelegt=now;}
  e.geaendert=now;e.ohneKopf=false;
  const content=wisZuDatei(e),btn=$("#wisDlgSave");btn.disabled=true;
  const r=await wisPost("speichern",{name:e.name,content});btn.disabled=false;
  if(!r.ok){toast(wisFehlerText(r.fehler));return;}
  const hash=sha256hex(e.text),daten={wissen:e.id,status:e.status,text_sha256:hash,zeichen:e.text.length};
  if(e.datei_sha256)daten.datei_sha256=e.datei_sha256;
  if(!alt){wis.liste.push(e);audit("wissen-aufgenommen",e.titel,(e.herkunft==="datei"?L(`Aus der Datei ${e.datei} aufgenommen`,`Added from the file ${e.datei}`):L("Neu angelegt","Newly created"))+L(`, Status ${wisStatusName(e.status)}, verantwortlich: ${e.verantwortlich||"niemand"}.`,`, status ${wisStatusName(e.status)}, responsible: ${e.verantwortlich||"nobody"}.`),daten);}
  else{
    const i=wis.liste.indexOf(alt);if(i>=0)wis.liste[i]=e;
    const was=[];if(alt.text!==e.text)was.push(L("Text","text"));if(alt.status!==e.status)was.push(L(`Status ${wisStatusName(alt.status)} zu ${wisStatusName(e.status)}`,`status ${wisStatusName(alt.status)} to ${wisStatusName(e.status)}`));if(alt.verantwortlich!==e.verantwortlich)was.push(L(`verantwortlich: ${e.verantwortlich||"niemand"}`,`responsible: ${e.verantwortlich||"nobody"}`));if(alt.titel!==e.titel)was.push(L("Titel","title"));if(alt.stand!==e.stand||alt.naechste_pruefung!==e.naechste_pruefung)was.push(L("Daten","dates"));if(alt.stichworte!==e.stichworte)was.push(L("Stichworte","keywords"));
    if(was.length||alt.ohneKopf)audit("wissen-geaendert",e.titel,L("Geändert: ","Changed: ")+(was.join(", ")||L("Dateikopf ergänzt","file header added"))+".",daten);
  }
  wisEd=null;$("#wisDlg").close();toast(L("Eintrag gespeichert","Entry saved"));renderWissen();
}
async function wisLoeschen(){
  if(!wisEd||!wisEd.alt)return;const e=wisEd.alt;
  if(!await askConfirm(L(`Eintrag „${e.titel}“ löschen?`,`Delete entry “${e.titel}”?`),L("Eine Kopie kommt in den Ordner „archiv“.","A copy goes into the folder “archiv”."),L("Löschen","Delete")))return;
  const now=new Date(),stamp=`${iso(now)}_${String(now.getHours()).padStart(2,"0")}${String(now.getMinutes()).padStart(2,"0")}`;
  appArchive.push({path:`archiv/${stamp}_wissen_${fileSafe(e.titel)}.md`,content:wisZuDatei(e)});scheduleApp();
  const r=await wisPost("loeschen",{name:e.name});
  if(!r.ok){toast(wisFehlerText(r.fehler));return;}
  wis.liste=wis.liste.filter(x=>x!==e);wis.prep.delete(e.id);
  audit("wissen-geloescht",e.titel,L("Eintrag gelöscht, Kopie im Ordner „archiv“.","Entry deleted, copy in the folder “archiv”."),{wissen:e.id,text_sha256:sha256hex(e.text)});
  wisEd=null;if($("#wisDlg").open)$("#wisDlg").close();toast(L("Eintrag gelöscht","Entry deleted"));renderWissen();
}
$("#wisArea")&&$("#wisArea").addEventListener("click",ev=>{
  const t=ev.target.closest("button");if(!t)return;
  if(t.dataset.wisOpen){wisOpen(t.dataset.wisOpen);return;}
  if(t.dataset.wisFilter!==undefined){wis.filter=t.dataset.wisFilter;renderWissen();return;}
  if(t.dataset.wisDatei!==undefined){wisDateiAufnehmen();return;}
  if(t.dataset.wisOrdner!==undefined){appPost({type:"reveal",folder:"wissen"});return;}
  if(t.dataset.wisNeuLaden!==undefined){wis.geladen=false;renderWissen();}
});
$("#tplSearch")&&$("#tplSearch").addEventListener("input",()=>{if(area==="wis")renderWissen();});
$("#tplSearch")&&$("#tplSearch").addEventListener("keydown",ev=>{if(ev.key==="Escape"&&area==="wis")setTimeout(renderWissen,0);});
$("#wisDlgSave")&&$("#wisDlgSave").addEventListener("click",wisSpeichern);
$("#wisDlgDel")&&$("#wisDlgDel").addEventListener("click",wisLoeschen);
