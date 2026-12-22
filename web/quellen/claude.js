/* ===== Claude Desktop verbinden: das eigene Claude-Abo nutzen, ohne Schlüssel und ohne Technik =====
   Nur in der Rosetta-App (Mac, Windows, Linux) und nur, wenn die App die Funktion "claude" meldet. Rosetta meldet sich
   nirgends bei Anthropic an und sendet hier nichts: Claude Desktop startet die mitgelieferte Erweiterung Rosetta.mcpb auf
   diesem Rechner. Sie liest den Datenordner nur, solange die Person die Verbindung eingeschaltet hat.
   Vor dem Verbinden steht, was Claude sieht, wohin es geht und was Rosetta nicht steuern kann.
   Nachrichten an die App: claudeStatus, claudeConnect, claudeDisconnect, claudeFile.
   Antworten kommen über window.__appClaude({an, seit, zuletzt, version, programm, datei, aktion, weg, fehler}). */
const CLA_SWITCH={an:true};        // PACE "Alternative": Bereich hier abschaltbar, der Server liest ohne Verbindung nichts
const CLA_APP=APP&&APP_FEATURES.includes("claude")&&CLA_SWITCH.an;
const CLA_MCP="@@MCP_VERSION@@";   // version of the server in this release (build.py)
const CLA_DOWNLOAD="https://claude.com/download";
let cla=Object.assign({an:false,seit:"",zuletzt:"",version:"",programm:false,datei:true},(CLA_APP&&window.__COCKPIT_APP.claude)||{});
let claHelp=false,claTimer=null;
const claNums=v=>(str(v).match(/\d+/g)||[]).map(Number);
const claOlder=(a,b)=>{const x=claNums(a),y=claNums(b);for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)<(y[i]||0);return false;};
/* aus: not connected, wartet: switched on, but Claude has not started the extension yet, alt: works, but an older version runs, verbunden */
const claState=()=>!cla.an?"aus":!cla.version?"wartet":claOlder(cla.version,CLA_MCP)?"alt":"verbunden";
const claWhen=s=>{const d=new Date(s);return isNaN(d)?"":`${fmtDate.format(d)} ${fmtTime.format(d)}`;};
const claQuestion=()=>L("Welche Standards gelten bei uns laut Rosetta?","Which standards apply to us according to Rosetta?");

function renderClaude(){
  const box=$("#claudeBox");if(!box)return;
  if(!CLA_APP){box.innerHTML=`<b>${esc(L("Mit Claude verbinden","Connect to Claude"))}</b><span class="hint">${esc(L("Das geht in der installierten Rosetta-App für Mac, Windows und Linux, nicht in der Browser-Version.","This works in the installed Rosetta app for Mac, Windows and Linux, not in the browser version."))}</span>`;return;}
  const st=claState(),btn=(act,label,cls)=>`<button class="btn small${cls?" "+cls:""}" type="button" data-claude="${act}">${esc(label)}</button>`;
  const line={
    aus:L("Nicht verbunden","Not connected"),wartet:L("Wartet auf Claude","Waiting for Claude"),
    alt:L("Verbunden, die Erweiterung in Claude ist veraltet","Connected, the extension in Claude is out of date"),
    verbunden:L(`Verbunden, zuletzt genutzt am ${claWhen(cla.zuletzt)}`,`Connected, last used ${claWhen(cla.zuletzt)}`)}[st];
  const text={
    aus:L("Nutze dein eigenes Claude-Konto mit Rosetta, ohne Schlüssel und ohne Zusatzkosten in Rosetta. Du brauchst das Programm Claude Desktop auf diesem Rechner.","Use your own Claude account with Rosetta, without a key and at no extra cost in Rosetta. You need the Claude Desktop program on this computer."),
    wartet:"",alt:L("Klicke auf Erneuern und bestätige in Claude noch einmal.","Click Renew and confirm in Claude once more."),
    verbunden:L("Claude liest deine Standards und Abläufe und macht Vorschläge. Du übernimmst oder verwirfst sie in Rosetta.","Claude reads your standards and workflows and makes suggestions. You accept or discard them in Rosetta.")}[st];
  const missing=st!=="verbunden"&&st!=="alt"&&!cla.programm;
  const steps=st!=="wartet"?"":`<ol class="cla-steps"><li>${esc(L("Claude öffnet sich und zeigt Rosetta. Klicke dort auf Installieren und bestätige.","Claude opens and shows Rosetta. Click Install there and confirm."))}</li>
    <li>${esc(L("Starte in Claude einen neuen Chat und frage:","Start a new chat in Claude and ask:"))} <q>${esc(claQuestion())}</q> <button class="link-btn" type="button" data-claude="kopieren">${esc(L("Kopieren","Copy"))}</button></li>
    <li>${esc(L("Hier steht dann „Verbunden“.","This then shows “Connected”."))}</li></ol>`;
  const help=`<details class="cla-help"${claHelp||(st==="wartet"&&missing)?" open":""}><summary>${esc(L("Klappt es nicht?","Not working?"))}</summary><ul>
    <li>${esc(L("Claude Desktop fehlt noch: Lade es bei Anthropic, melde dich dort mit deinem Konto an und klicke danach hier noch einmal.","Claude Desktop is still missing: download it from Anthropic, sign in there with your account and click here once more."))} ${btn("laden",L("Zur Download-Seite","Go to download page"))}</li>
    <li>${esc(L("Claude zeigt Rosetta nicht an: Lass dir die Datei zeigen und ziehe sie in Claude auf Einstellungen > Erweiterungen.","Claude does not show Rosetta: have the file shown and drag it onto Settings > Extensions in Claude."))} ${btn("datei",L("Datei zeigen","Show file"))}</li>
    <li>${esc(L("Claude sagt, die Erweiterung sei nicht erlaubt: Eure Verwaltung muss Rosetta in den Claude-Einstellungen der Organisation freigeben.","Claude says the extension is not allowed: your administrators have to allow Rosetta in the organization settings of Claude."))}</li></ul></details>`;
  box.innerHTML=`<b>${esc(L("Mit Claude verbinden","Connect to Claude"))}</b>
    <span class="cla-state ${st}" role="status"><i aria-hidden="true"></i>${esc(line)}</span>
    ${text?`<span class="hint">${esc(text)}</span>`:""}${missing&&st==="aus"?`<span class="hint">${esc(L("Claude Desktop wurde auf diesem Rechner nicht gefunden.","Claude Desktop was not found on this computer."))}</span>`:""}${steps}
    <div class="cla-row">${st==="aus"?btn("verbinden",L("Mit Claude verbinden","Connect to Claude"),"primary"):st==="alt"?btn("erneuern",L("Erneuern","Renew"),"primary"):st==="wartet"?btn("erneuern",L("Claude noch einmal öffnen","Open Claude again")):""}
    ${st==="aus"?"":btn("trennen",L("Trennen","Disconnect"))}</div>${st==="verbunden"?"":help}`;
}
/* what the person has to know before anything is switched on */
function claPoints(){
  const p=state.prefs,area=(on,de,en)=>on?L(de,en):"";
  const more=[area(p.kiTasks,"Aufgaben","tasks"),area(p.kiNotes,"Notizen","notes")].filter(Boolean).join(L(" und "," and "));
  const masked=!(p.ai&&p.ai.mcp===false);
  return [
    [L("Was Claude sieht","What Claude sees"),L("Standards, Tools, Abläufe, Vorlagen und Prompts aus Rosetta.","Standards, tools, workflows, templates and prompts from Rosetta.")+" "+
      (more?L(`Dazu ${more}, weil du das erlaubt hast.`,`Also ${more}, because you allowed it.`):L("Aufgaben und Notizen nur, wenn du sie hier erlaubst.","Tasks and notes only if you allow them here."))+" "+L("Anhänge nur einzeln nach Freigabe.","Attachments only one by one after approval.")],
    [L("Wohin es geht","Where it goes"),L("Was Claude aus Rosetta liest, geht über dein Claude-Konto an Anthropic in die Cloud.","What Claude reads from Rosetta goes to Anthropic in the cloud through your Claude account.")+" "+
      (masked?L("Namen, Nummern und Adressen ersetzt Rosetta vorher durch Platzhalter. Das erkennt nicht jede Angabe.","Rosetta replaces names, numbers and addresses with placeholders first. It does not recognise every detail.")
        :L("Achtung: Der Schutz durch Platzhalter ist für Claude Desktop ausgeschaltet, Inhalte gehen im Klartext raus.","Attention: protection by placeholders is switched off for Claude Desktop, contents go out as plain text."))],
    [L("Für Firmendaten","For company data"),L("Nutze Claude Team oder Enterprise. Nur dort gelten die Geschäftsbedingungen mit Vertrag zur Auftragsverarbeitung und ohne Training mit euren Inhalten. Bei Free, Pro und Max gelten Verbraucherbedingungen, das Training schaltest du dort selbst ab.","Use Claude Team or Enterprise. Only there do the commercial terms apply, with a data processing agreement and no training on your content. Free, Pro and Max come under consumer terms, and you switch off training there yourself.")],
    [L("Was Rosetta nicht steuert","What Rosetta does not control"),L("Websuche und andere Erweiterungen in Claude. Schalte sie in Chats mit Firmendaten aus.","Web search and other extensions in Claude. Switch them off in chats with company data.")],
    [L("Was Claude darf","What Claude may do"),L("Vorschlagen und Abläufe vorbereiten. Von selbst startet Claude nur Abläufe, die du für den Start ohne Klick freigegeben hast.","Suggest and prepare workflows. On its own Claude only starts workflows you approved for starting without a click.")]];
}
function claAsk(){
  $("#claudePoints").innerHTML=claPoints().map(([h,t])=>`<li><b>${esc(h)}</b><span>${esc(t)}</span></li>`).join("");
  $("#claudeDlg h2").textContent=L("Rosetta mit Claude verbinden?","Connect Rosetta to Claude?");
  $("#claudeEnd").textContent=L("Du kannst die Verbindung hier jederzeit trennen. Das wirkt sofort und steht im Freigabe-Protokoll.","You can disconnect here at any time. It takes effect at once and is recorded in the approval log.");
  $("#claudeNo").textContent=L("Abbrechen","Cancel");$("#claudeYes").textContent=L("Verbinden","Connect");
  $("#claudeDlg").showModal();$("#claudeNo").focus();
}
function claPoll(){
  clearInterval(claTimer);claTimer=null;
  if(!CLA_APP)return;
  claTimer=setInterval(()=>{if(!$("#setDlg").open||!["wartet","alt"].includes(claState())){clearInterval(claTimer);claTimer=null;return;}appPost({type:"claudeStatus"});},3000);
}
async function claAct(act){
  if(act==="verbinden"){claAsk();return;}
  if(act==="laden"){appPost({type:"open",url:CLA_DOWNLOAD});return;}
  if(act==="kopieren"){if(await copyText(claQuestion()))toast(L("Frage kopiert","Question copied"));return;}
  if(act==="datei"){claHelp=true;appPost({type:"claudeFile"});return;}
  if(act==="erneuern"){appPost({type:"claudeConnect"});return;}
  if(act==="trennen"){
    audit("einstellung","Claude Desktop",L("Verbindung mit Claude getrennt. Claude kann nichts mehr aus Rosetta lesen.","Connection to Claude switched off. Claude can no longer read anything from Rosetta."));
    appPost({type:"claudeDisconnect"});
  }
}
window.__appClaude=s=>{
  if(!CLA_APP||!s||typeof s!=="object")return;
  const before=claState();
  ["an","seit","zuletzt","version","programm","datei"].forEach(k=>{if(k in s)cla[k]=s[k];});
  if(s.weg==="fehlt")claHelp=true;
  const now=claState();
  if(s.aktion!=="claudeStatus"||now!==before||now==="verbunden")renderClaude();
  if(s.fehler)toast(tUI(str(s.fehler)));
  else if(s.weg==="datei")toast(L("Rosetta.mcpb liegt in deinen Downloads. Ziehe die Datei in Claude auf Einstellungen > Erweiterungen.","Rosetta.mcpb is in your downloads. Drag the file onto Settings > Extensions in Claude."));
  else if(s.aktion==="claudeDisconnect"&&now==="aus")toast(L("Von Claude getrennt","Disconnected from Claude"));
  else if(before!=="verbunden"&&now==="verbunden"&&s.aktion==="claudeStatus"){claHelp=false;renderClaude();toast(L("Rosetta ist mit Claude verbunden","Rosetta is connected to Claude"));}
  if(s.aktion==="claudeConnect")claPoll();
};
$("#syncPill").addEventListener("click",()=>{renderClaude();if(CLA_APP&&cla.an){appPost({type:"claudeStatus"});claPoll();}});
if(CLA_APP){
  $("#claudeBox").addEventListener("click",e=>{const b=e.target.closest("[data-claude]");if(b)claAct(b.dataset.claude);});
  $("#claudeBox").addEventListener("toggle",e=>{if(e.target.matches(".cla-help"))claHelp=e.target.open;},true);
  $("#claudeNo").addEventListener("click",()=>$("#claudeDlg").close());
  $("#claudeYes").addEventListener("click",()=>{
    $("#claudeDlg").close();
    audit("einstellung","Claude Desktop",L("Verbindung mit Claude eingeschaltet. Was Claude aus Rosetta liest, geht über das eigene Claude-Konto an Anthropic.","Connection to Claude switched on. What Claude reads from Rosetta goes to Anthropic through the person's own Claude account."));
    appPost({type:"claudeConnect"});
  });
}
renderClaude();
