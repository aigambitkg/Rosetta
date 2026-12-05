/* ===== Firmenkonto (SSO): Identitätsnachweis für das Freigabe-Protokoll =====
   Wozu: Der Name im Protokoll ist selbst eingetragen. Mit dem Firmenkonto bestätigt der Anmeldedienst der Firma
   (Entra ID, Google Workspace oder ein anderer OpenID-Connect-Dienst) einmal, welches Konto zum persönlichen
   Protokoll-Schlüssel gehört. Rosetta bekommt dafür keinen Server und kein eigenes Konto.

   Nur in der Rosetta-App und nur, wenn die App die Funktion "sso" meldet. Aus, bis eine Adresse des Anmeldedienstes
   und eine Client-ID hinterlegt sind (Richtlinie der IT, Team-Standard oder eigene Einstellung). Die Seite selbst
   sendet nie etwas: Browser öffnen, Rückgabe annehmen und die Bestätigung holen macht die App, und nur nach Klick.
   Geprüft wird hier, in der Oberfläche: Signatur des Anmeldedienstes (RS256), Aussteller, Client-ID, Zeit, Domain und
   die Bindung an den Schlüssel (nonce = Prüfsumme des öffentlichen Schlüssels). So kann jede Person mit dem
   Protokoll die Bestätigung später ohne Netz nachrechnen.

   Im Protokoll: Eintrag "identitaet-sso" mit Name, Adresse, Aussteller, Schlüssel-Code, der signierten Bestätigung
   und dem öffentlichen Schlüssel des Anmeldedienstes. Im Team prüft die gestaltende Person per Klick, ob dieser
   Schlüssel wirklich vom Anmeldedienst stammt, und bestätigt damit die Person (statt Code-Vergleich am Telefon).
   Nachrichten an die App: ssoStart {nonce, sprache, einstellung}, ssoCancel, ssoKeys {einstellung}.
   Antworten kommen über window.__appSso({art:"anmeldung"|"schluessel", status, ...}). */
/* PACE "Alternative": hier abschaltbar, ohne das Protokoll zu berühren. Die IT schaltet mit der Richtlinie Sso = aus ab. */
const SSO_SWITCH={an:true};
const SSO_APP=APP&&APP_FEATURES.includes("sso");
const SSO_GOOGLE="https://accounts.google.com";
const SSO_SKEW=5*60*1000;
const ssoBoot=(SSO_APP&&window.__COCKPIT_APP.sso&&typeof window.__COCKPIT_APP.sso==="object")?window.__COCKPIT_APP.sso:{};
let ssoRun=null;                    // running sign-in: {nonce, cfg, code, x, y}
let ssoIdpKeys=[];                  // keys the sign-in service itself named in this session (after a click)
let ssoKeysWait=null;               // resolver of a pending key request
const ssoTrim=u=>str(u).trim().replace(/\/+$/,"");
const ssoHost=u=>{try{return new URL(u).hostname;}catch(e){return str(u);}};
function normSso(o){
  o=o&&typeof o==="object"?o:{};
  const c={aussteller:str(o.aussteller).trim().slice(0,300),clientId:str(o.clientId||o.client_id).trim().slice(0,200),domain:str(o.domain).trim().toLowerCase().replace(/^@/,"").slice(0,253),
    geheimnis:str(o.geheimnis||o.client_geheimnis).trim().slice(0,200),port:Number(o.port)>0?Math.floor(Number(o.port)):0};
  return c.aussteller&&c.clientId?c:null;
}
const ssoToJson=c=>c?{aussteller:c.aussteller,client_id:c.clientId,domain:c.domain||undefined,client_geheimnis:c.geheimnis||undefined,port:c.port||undefined}:undefined;
/* why a setting cannot be used ("" = fine) */
function ssoConfigProblem(c){
  if(!c)return L("Adresse des Anmeldedienstes und Client-ID fehlen.","The address of the sign-in service and the client ID are missing.");
  let u=null;try{u=new URL(c.aussteller);}catch(e){}
  if(!u||u.protocol!=="https:"||u.username||u.password||u.search||u.hash)return L("Die Adresse des Anmeldedienstes muss mit https:// beginnen und darf keine Zusätze enthalten.","The address of the sign-in service must start with https:// and must not contain extras.");
  if(!/^[\x21-\x7e]{1,200}$/.test(c.clientId))return L("Die Client-ID ist ungültig.","The client ID is invalid.");
  if(c.domain&&!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(c.domain))return L("Die Firmen-Domain ist ungültig (Beispiel: firma.de).","The company domain is invalid (example: company.com).");
  if(c.port&&!(c.port>=1024&&c.port<=65535))return L("Der Port muss zwischen 1024 und 65535 liegen.","The port must be between 1024 and 65535.");
  if(ssoTrim(c.aussteller)===SSO_GOOGLE&&!c.domain)return L("Für Google Workspace ist die Firmen-Domain Pflicht, sonst könnte jedes Google-Konto bestätigen.","For Google Workspace the company domain is required, otherwise any Google account could confirm.");
  return "";
}
/* which setting applies: IT policy before team standard before own entry. null = function is off */
function ssoConfig(){
  if(!SSO_SWITCH.an||!SSO_APP||ssoBoot.gesperrt)return null;
  const pol=normSso(ssoBoot.richtlinie);if(pol)return Object.assign(pol,{quelle:"verwaltung"});
  const t=typeof team==="function"?team():{};
  if(t.role==="nutzen"){const tv=normSso(teamVorgaben().firmenkonto);if(tv&&!ssoConfigProblem(tv))return Object.assign(tv,{quelle:"team"});}
  const own=normSso(state.prefs.sso);
  return own&&!ssoConfigProblem(own)?Object.assign(own,{quelle:"eigene"}):null;
}

/* ---------- checking a confirmation (ID token) ---------- */
const ssoNonce=(x,y)=>"rosetta-sso-1."+sha256hex("rosetta-sso-1|"+str(x)+"."+str(y));
function ssoB64u(s){s=str(s).replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(s+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
function ssoParse(token){
  try{const p=str(token).split(".");if(p.length!==3||str(token).length>16384)return null;
    const dec=x=>JSON.parse(new TextDecoder().decode(ssoB64u(x)));const head=dec(p[0]),claims=dec(p[1]);
    if(!head||typeof head!=="object"||!claims||typeof claims!=="object")return null;
    return {head,claims,signed:p[0]+"."+p[1],sig:ssoB64u(p[2])};}catch(e){return null;}
}
/* want: {aussteller, clientId, domain, nonce, at (ms: when the confirmation was presented)}
   -> {ok:true, person:{sub,name,adresse,aussteller}} or {ok:false, why} */
async function ssoCheck(token,jwk,want){
  const no=why=>({ok:false,why});
  if(!hasCrypto())return no(L("Signaturen lassen sich in dieser Umgebung nicht prüfen.","Signatures cannot be checked in this environment."));
  const t=ssoParse(token);
  if(!t)return no(L("Die Bestätigung ist nicht lesbar.","The confirmation cannot be read."));
  if(t.head.alg!=="RS256")return no(L("Die Bestätigung nutzt ein Signaturverfahren, das Rosetta nicht annimmt.","The confirmation uses a signature method Rosetta does not accept."));
  if(!jwk||jwk.kty!=="RSA"||!jwk.n||!jwk.e)return no(L("Der Schlüssel des Anmeldedienstes fehlt.","The key of the sign-in service is missing."));
  if(t.head.kid&&jwk.kid&&t.head.kid!==jwk.kid)return no(L("Die Bestätigung nennt einen anderen Schlüssel.","The confirmation names a different key."));
  let good=false;
  try{if(ssoB64u(jwk.n).length<256)return no(L("Der Schlüssel des Anmeldedienstes ist zu kurz.","The key of the sign-in service is too short."));
    const k=await crypto.subtle.importKey("jwk",{kty:"RSA",n:str(jwk.n),e:str(jwk.e),alg:"RS256",ext:true},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    good=await crypto.subtle.verify({name:"RSASSA-PKCS1-v1_5"},k,t.sig,enc.encode(t.signed));}catch(e){good=false;}
  if(!good)return no(L("Die Signatur des Anmeldedienstes passt nicht.","The signature of the sign-in service does not match."));
  const c=t.claims;
  if(typeof c.iss!=="string"||ssoTrim(c.iss)!==ssoTrim(want.aussteller))return no(L("Die Bestätigung stammt von einem anderen Anmeldedienst.","The confirmation comes from a different sign-in service."));
  const aud=Array.isArray(c.aud)?c.aud:[c.aud];
  if(!aud.includes(want.clientId)||(aud.length>1&&c.azp!==want.clientId))return no(L("Die Bestätigung wurde für eine andere Anwendung ausgestellt.","The confirmation was issued for a different application."));
  if(!want.nonce||c.nonce!==want.nonce)return no(L("Die Bestätigung gehört nicht zu diesem persönlichen Schlüssel.","The confirmation does not belong to this personal key."));
  if(typeof c.exp!=="number"||typeof c.iat!=="number"||c.exp*1000<want.at-SSO_SKEW||c.iat*1000>want.at+SSO_SKEW)return no(L("Die Bestätigung war zu diesem Zeitpunkt nicht gültig.","The confirmation was not valid at that time."));
  if(typeof c.sub!=="string"||!c.sub)return no(L("Die Bestätigung nennt kein Konto.","The confirmation names no account."));
  const adresse=str(c.email||c.preferred_username||c.upn).trim().slice(0,200);
  if(want.domain){
    const dom=adresse.includes("@")?adresse.split("@").pop().toLowerCase():"",google=ssoTrim(want.aussteller)===SSO_GOOGLE;
    const fits=str(c.hd).toLowerCase()===want.domain||(!google&&dom===want.domain&&c.email_verified!==false);
    if(!fits)return no(L(`Das Konto gehört nicht zur Firmen-Domain ${want.domain}.`,`The account does not belong to the company domain ${want.domain}.`));
  }
  return {ok:true,person:{sub:c.sub.slice(0,200),name:str(c.name||adresse||c.sub).trim().slice(0,120),adresse,aussteller:ssoTrim(c.iss)}};
}
const ssoSameKey=(a,b)=>!!a&&!!b&&str(a.n)===str(b.n)&&str(a.e)===str(b.e);

/* ---------- own confirmation ---------- */
/* newest confirmation in the own log that belongs to the current key */
function ssoOwn(){
  if(!auditKey||!auditCheck)return null;
  const es=auditCheck.entries;
  for(let i=es.length-1;i>=0;i--){const e=es[i];if(e.art==="identitaet-sso"&&e.daten&&e.daten.code===auditKey.code)return e;}
  return null;
}
function ssoOwnHtml(){
  if(!SSO_SWITCH.an||!SSO_APP||!auditKey)return "";
  const own=ssoOwn(),cfg=ssoConfig();
  if(ssoBoot.gesperrt)return own?`<p class="hint audit-code">${esc(L("Die Anmeldung mit dem Firmenkonto ist von der Verwaltung abgeschaltet.","Signing in with the company account is switched off by your IT."))}</p>`:"";
  const done=own?`<span class="audit-id ok" id="ssoOwnState">${esc(L(`Über dein Firmenkonto bestätigt: ${own.daten.name}${own.daten.adresse&&own.daten.adresse!==own.daten.name?` (${own.daten.adresse})`:""}, am ${auditWhen(own)}, Anmeldedienst ${ssoHost(own.daten.aussteller)}.`,`Confirmed through your company account: ${own.daten.name}${own.daten.adresse&&own.daten.adresse!==own.daten.name?` (${own.daten.adresse})`:""}, on ${auditWhen(own)}, sign-in service ${ssoHost(own.daten.aussteller)}.`))}</span>`:"";
  if(!cfg)return done?`<p class="hint audit-code">${done}</p>`:"";
  if(ssoRun)return `<p class="hint audit-code" id="ssoOwnBox">${done}<span id="ssoWait">${esc(L("Warte auf die Anmeldung in deinem Browser …","Waiting for the sign-in in your browser …"))}</span> <button class="link-btn" type="button" data-sso="cancel">${esc(L("Abbrechen","Cancel"))}</button></p>`;
  return `<p class="hint audit-code" id="ssoOwnBox">${done}${own?"":esc(L(`Dein Name ist bisher selbst eingetragen. Du kannst ihn einmal über dein Firmenkonto bestätigen lassen (Anmeldedienst ${ssoHost(cfg.aussteller)}). `,`So far your name is self-entered. You can have it confirmed once through your company account (sign-in service ${ssoHost(cfg.aussteller)}). `))}<button class="${own?"link-btn":"btn small"}" type="button" data-sso="start">${esc(own?L("Erneut bestätigen","Confirm again"):L("Mit Firmenkonto bestätigen","Confirm with company account"))}</button></p>`;
}
function ssoRefresh(){const el=$("#auditHead");if(el&&$("#auditDlg").open)el.innerHTML=auditHeadHtml();}
async function ssoStart(){
  const cfg=ssoConfig();if(!cfg||ssoRun)return;
  await auditKeyReady;
  if(!auditKey){toast(L("Ohne persönlichen Schlüssel ist keine Bestätigung möglich.","No confirmation is possible without the personal key."));return;}
  const host=ssoHost(cfg.aussteller);
  if(!(await askConfirm(L("Mit dem Firmenkonto bestätigen?","Confirm with the company account?"),
    L(`Rosetta öffnet deinen Browser beim Anmeldedienst deiner Firma (${host}). Du meldest dich dort an, dein Passwort sieht Rosetta nie. An den Anmeldedienst gehen nur die Kennung von Rosetta bei deiner Firma und die Prüfsumme deines Schlüssels, keine Inhalte. Zurück kommt eine signierte Bestätigung mit deinem Namen und deiner Adresse. Sie wird im Freigabe-Protokoll notiert, sonst wird nichts gespeichert.`,
      `Rosetta opens your browser at your company's sign-in service (${host}). You sign in there, Rosetta never sees your password. Only Rosetta's identifier at your company and the checksum of your key go to the sign-in service, no content. A signed confirmation with your name and address comes back. It is recorded in the approval log, nothing else is stored.`),
    L("Browser öffnen","Open browser"))))return;
  ssoRun={nonce:ssoNonce(auditKey.x,auditKey.y),cfg,code:auditKey.code,x:auditKey.x,y:auditKey.y};
  appPost({type:"ssoStart",nonce:ssoRun.nonce,sprache:isEn()?"en":"de",einstellung:{aussteller:cfg.aussteller,clientId:cfg.clientId,domain:cfg.domain,geheimnis:cfg.geheimnis,port:cfg.port}});
  ssoRefresh();
}
function ssoCancel(){if(!ssoRun)return;ssoRun=null;appPost({type:"ssoCancel"});ssoRefresh();}
async function ssoDone(s){
  const run=ssoRun;if(!run)return;
  if(s.status==="offen")return;
  ssoRun=null;
  if(s.status!=="ok"){ssoRefresh();toast(L("Nicht bestätigt: ","Not confirmed: ")+(tUI(str(s.fehler))||L("Anmeldung nicht abgeschlossen.","Sign-in not completed.")));return;}
  if(!auditKey||auditKey.code!==run.code){ssoRefresh();toast(L("Nicht bestätigt: Der persönliche Schlüssel hat sich währenddessen geändert.","Not confirmed: the personal key changed in the meantime."));return;}
  const r=await ssoCheck(s.token,s.jwk,{aussteller:run.cfg.aussteller,clientId:run.cfg.clientId,domain:run.cfg.domain,nonce:run.nonce,at:Date.now()});
  if(!r.ok){ssoRefresh();toast(L("Nicht bestätigt: ","Not confirmed: ")+r.why);return;}
  const p=r.person,host=ssoHost(p.aussteller);
  audit("identitaet-sso",p.name,L(`Firmenkonto ${p.adresse||p.name} vom Anmeldedienst ${host} bestätigt und an den Schlüssel mit Code ${run.code} gebunden.`,`Company account ${p.adresse||p.name} confirmed by the sign-in service ${host} and bound to the key with code ${run.code}.`),
    {code:run.code,aussteller:p.aussteller,client:run.cfg.clientId,sub:p.sub,name:p.name,adresse:p.adresse,token:str(s.token),jwk:{kty:"RSA",n:str(s.jwk.n),e:str(s.jwk.e),kid:str(s.jwk.kid||""),alg:"RS256"}});
  ssoRefresh();if(typeof auditDeepRefresh==="function"&&$("#auditDlg").open){renderAudit();auditDeepRefresh();}
  toast(L(`Bestätigt: ${p.name}`,`Confirmed: ${p.name}`));
}

/* ---------- confirmations of others (designing person) ---------- */
/* newest confirmation in a team log that belongs to the key the log is signed with now
   -> null | {state:"vorgelegt", nr, person, jwk, echt} | {state:"ungueltig", why, nr} */
async function ssoChain(c){
  const cfg=ssoConfig();if(!cfg||!c||!c.sig||!c.sig.code)return null;
  let e=null;for(let i=c.entries.length-1;i>=0;i--){const x=c.entries[i];if(x.art==="identitaet-sso"&&x.daten&&x.daten.code===c.sig.code){e=x;break;}}
  if(!e)return null;
  const no=why=>({state:"ungueltig",why,nr:e.nr});
  if(e.sk!==c.sig.code||!e.sig||c.sig.bad.includes(e.nr))return no(L("Der Eintrag ist nicht mit diesem Schlüssel signiert.","The entry is not signed with this key."));
  const key=c.entries.find(x=>x.art==="schluessel"&&x.daten&&x.daten.code===c.sig.code);
  if(!key)return no(L("Der Schlüssel ist im Protokoll nicht hinterlegt.","The key is not registered in the log."));
  const r=await ssoCheck(e.daten.token,e.daten.jwk,{aussteller:cfg.aussteller,clientId:cfg.clientId,domain:cfg.domain,nonce:ssoNonce(key.daten.x,key.daten.y),at:new Date(e.zeit).getTime()});
  if(!r.ok)return no(r.why);
  return {state:"vorgelegt",nr:e.nr,person:r.person,jwk:e.daten.jwk,echt:ssoIdpKeys.some(k=>ssoSameKey(k,e.daten.jwk))};
}
function ssoIdHtml(c){
  if(!c.sso||!c.id||c.id.state==="ich")return "";
  const s=c.sso,p=esc(c.person);
  if(s.state==="ungueltig")return `<span class="audit-id bad" data-sso-state="ungueltig">${esc(L(`Vorgelegte Firmenkonto-Bestätigung (Eintrag Nr. ${s.nr}) gilt nicht: ${s.why}`,`The presented company account confirmation (entry no. ${s.nr}) is not valid: ${s.why}`))}</span>`;
  const who=`${s.person.name}${s.person.adresse&&s.person.adresse!==s.person.name?` (${s.person.adresse})`:""}`;
  if(c.id.state==="bestaetigt")return "";
  return `<span class="audit-id open" data-sso-state="vorgelegt">${esc(L(`Firmenkonto vorgelegt: ${who}, Anmeldedienst ${ssoHost(s.person.aussteller)}.`,`Company account presented: ${who}, sign-in service ${ssoHost(s.person.aussteller)}.`))} <button class="link-btn" type="button" data-sso-confirm="${p}">${esc(L("Beim Anmeldedienst prüfen und bestätigen","Check with the sign-in service and confirm"))}</button></span>`;
}
function ssoFetchKeys(cfg){
  return new Promise(res=>{
    if(ssoKeysWait)ssoKeysWait({ok:false,why:""});
    const t=setTimeout(()=>{if(ssoKeysWait===done)done({ok:false,why:L("Der Anmeldedienst antwortet nicht.","The sign-in service does not answer.")});},30000);
    const done=v=>{clearTimeout(t);ssoKeysWait=null;res(v);};
    ssoKeysWait=done;
    appPost({type:"ssoKeys",einstellung:{aussteller:cfg.aussteller,clientId:cfg.clientId,domain:cfg.domain,geheimnis:cfg.geheimnis,port:cfg.port}});
  });
}
async function ssoConfirmMember(person){
  const cfg=ssoConfig(),c=(auditDeep.team||[]).find(x=>x.person===person);
  if(!cfg||!c||!c.sso||c.sso.state!=="vorgelegt"||team().role!=="gestalten")return;
  const s=c.sso,host=ssoHost(cfg.aussteller),who=`${s.person.name}${s.person.adresse&&s.person.adresse!==s.person.name?` (${s.person.adresse})`:""}`;
  if(!(await askConfirm(L(`„${who}“ über das Firmenkonto bestätigen?`,`Confirm “${who}” through the company account?`),
    L(`Rosetta fragt beim Anmeldedienst (${host}) die öffentlichen Signatur-Schlüssel ab und vergleicht sie mit der vorgelegten Bestätigung. Dabei gehen keine Angaben über die Person mit, nur die Abfrage selbst. Passt alles, gilt der Schlüssel mit Code ${c.sig.code} als bestätigt.`,
      `Rosetta asks the sign-in service (${host}) for its public signing keys and compares them with the presented confirmation. No details about the person go along, only the request itself. If everything matches, the key with code ${c.sig.code} counts as confirmed.`),
    L("Prüfen und bestätigen","Check and confirm"))))return;
  const k=await ssoFetchKeys(cfg);
  if(!k.ok){if(k.why)toast(L("Nicht geprüft: ","Not checked: ")+k.why);return;}
  if(!ssoIdpKeys.some(x=>ssoSameKey(x,s.jwk))){toast(L("Nicht bestätigt: Der Anmeldedienst kennt den Schlüssel dieser Bestätigung nicht (mehr). Bitte die Person, erneut zu bestätigen, oder vergleiche den Code.","Not confirmed: the sign-in service does not (or no longer) know the key of this confirmation. Ask the person to confirm again, or compare the code."));return;}
  state.prefs.teamMembers=(state.prefs.teamMembers||[]).filter(x=>x.person!==person).concat([{person,name:s.person.name,code:c.sig.code,am:iso(new Date()),ueber:"firmenkonto",adresse:s.person.adresse}]);
  audit("mitglied-bestaetigt",s.person.name,L(`Code ${c.sig.code} über das Firmenkonto ${s.person.adresse||s.person.name} bestätigt (Anmeldedienst ${host}, Eintrag Nr. ${s.nr} im Protokoll ${person}).`,`Code ${c.sig.code} confirmed through the company account ${s.person.adresse||s.person.name} (sign-in service ${host}, entry no. ${s.nr} in log ${person}).`),
    {person,code:c.sig.code,ueber:"firmenkonto",adresse:s.person.adresse,sub:s.person.sub,aussteller:s.person.aussteller,nr:s.nr});
  commit();toast(L("Bestätigt. Gilt für alle, sobald du den Team-Standard das nächste Mal veröffentlichst.","Confirmed. Applies to everyone once you publish the team standard next time."));renderAudit();auditDeepRefresh();
}
window.__appSso=s=>{
  if(!s||typeof s!=="object"||!SSO_APP)return;
  if(s.art==="schluessel"){
    if(s.status==="ok"&&Array.isArray(s.schluessel))ssoIdpKeys=s.schluessel.filter(k=>k&&k.kty==="RSA"&&k.n&&k.e).slice(0,50);
    if(ssoKeysWait)ssoKeysWait(s.status==="ok"?{ok:true}:{ok:false,why:tUI(str(s.fehler))||L("Abfrage nicht möglich.","Request failed.")});
    return;
  }
  if(s.art==="anmeldung")ssoDone(s);
};

/* ---------- settings ---------- */
function renderSso(){
  const box=$("#ssoBox");if(!box)return;
  const t=typeof team==="function"?team():{};
  box.hidden=!(SSO_SWITCH.an&&SSO_APP);if(box.hidden)return;
  const pol=normSso(ssoBoot.richtlinie),tv=t.role==="nutzen"?normSso(teamVorgaben().firmenkonto):null,own=normSso(state.prefs.sso);
  const fixed=ssoBoot.gesperrt?"aus":pol?"verwaltung":tv?"team":"";
  const c=pol||tv||own||{aussteller:"",clientId:"",domain:"",geheimnis:"",port:0};
  $("#ssoIssuer").value=fixed==="aus"?"":c.aussteller;$("#ssoClient").value=fixed==="aus"?"":c.clientId;$("#ssoDomain").value=fixed==="aus"?"":c.domain;
  $("#ssoSecret").value=fixed?"":c.geheimnis;$("#ssoPort").value=!fixed&&c.port?String(c.port):"";
  ["#ssoIssuer","#ssoClient","#ssoDomain","#ssoSecret","#ssoPort","#ssoSave"].forEach(q=>{$(q).disabled=!!fixed;});
  $("#ssoMore").hidden=!!fixed;$("#ssoSave").hidden=!!fixed;
  $("#ssoState").textContent=fixed==="aus"?L("Von der Verwaltung abgeschaltet.","Switched off by your IT.")
    :fixed==="verwaltung"?L("Von der Verwaltung festgelegt.","Set by your IT.")
    :fixed==="team"?L("Vom Team-Standard vorgegeben.","Set by the team standard.")
    :own?(ssoConfigProblem(own)||L("An. Bestätigt wird im Freigabe-Protokoll, nur nach Klick.","On. Confirming happens in the approval log, only after a click."))+(t.role==="gestalten"?L(" Gilt für dein Team, sobald du den Team-Standard das nächste Mal veröffentlichst."," Applies to your team once you publish the team standard next time."):"")
    :L("Aus (Standard): kein Anmeldedienst hinterlegt.","Off (default): no sign-in service stored.");
}
function ssoSave(){
  if(ssoBoot.gesperrt||normSso(ssoBoot.richtlinie))return;
  const raw={aussteller:$("#ssoIssuer").value,clientId:$("#ssoClient").value,domain:$("#ssoDomain").value,geheimnis:$("#ssoSecret").value,port:$("#ssoPort").value};
  const empty=!str(raw.aussteller).trim()&&!str(raw.clientId).trim(),c=normSso(raw),had=normSso(state.prefs.sso);
  if(empty){
    if(!had){renderSso();return;}
    delete state.prefs.sso;commit();
    audit("einstellung",L("Firmenkonto (SSO)","Company account (SSO)"),L("Anmeldung mit dem Firmenkonto ausgeschaltet (Anmeldedienst entfernt).","Signing in with the company account switched off (sign-in service removed)."));
    renderSso();toast(L("Firmenkonto ausgeschaltet","Company account switched off"));return;
  }
  const why=ssoConfigProblem(c);if(why){toast(why);return;}
  state.prefs.sso=c;commit();
  audit("einstellung",L("Firmenkonto (SSO)","Company account (SSO)"),L(`Anmeldedienst ${ssoHost(c.aussteller)} hinterlegt${c.domain?`, Firmen-Domain ${c.domain}`:""}. Verbunden wird nur nach Klick.`,`Sign-in service ${ssoHost(c.aussteller)} stored${c.domain?`, company domain ${c.domain}`:""}. A connection is made only after a click.`));
  renderSso();toast(L("Firmenkonto hinterlegt","Company account stored"));
}
if(SSO_APP&&SSO_SWITCH.an){
  $("#ssoSave").addEventListener("click",ssoSave);
  $("#syncPill").addEventListener("click",renderSso);
  $("#auditDlg").addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.sso==="start")ssoStart();
    else if(b.dataset.sso==="cancel")ssoCancel();
    else if(b.dataset.ssoConfirm)ssoConfirmMember(b.dataset.ssoConfirm);
  });
  renderSso();
}
