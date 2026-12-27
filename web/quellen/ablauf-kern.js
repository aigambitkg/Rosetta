/* ===== Rosetta: Abläufe (Ketten über mehrere Tools), Tool-Regeln und Wegweiser =====
   Deterministisch und lokal: Ein Ablauf plus Feldwerte plus Datum ergibt immer dieselben Aktionen.
   Dieselbe Logik steckt in mcp/rosetta_mcp.py (Probelauf über MCP); Änderungen bitte dort spiegeln. */
/* Wege (Harness Schritt 3 C): „Person entscheidet“, Bedingungen und Fehlerpfad. Den Weg bestimmen nur Felder und Entscheidungen
   einer Person, nie das Ergebnis eines Schritts und nie die Antwort einer KI. Gleiche Eingaben und gleiche Entscheidungen
   ergeben denselben Weg; tests/wege_faelle.py prüft das hier, in rosetta_mcp.py und in server.js mit denselben Fällen. */
const FLOW_SEED="ablaeufe-1";
const STEP_KINDS={
  text:{label:"Text vorbereiten",hint:"Setzt einen Text mit Feldern zusammen und merkt ihn sich für spätere Schritte.",auto:true,icon:"¶"},
  vorlage:{label:"Vorlage ausfüllen",hint:"Füllt eine vorhandene Vorlage oder einen Prompt mit den Feldern aus.",auto:true,icon:"▤"},
  ki:{label:"KI fragen",hint:"Schickt einen Text mit Feldern an ein KI-Modell und merkt sich die Antwort für spätere Schritte.",auto:false,icon:"✦"},
  kopieren:{label:"In Zwischenablage",hint:"Kopiert einen Text, damit du ihn im nächsten Tool einfügen kannst.",auto:false,icon:"⧉"},
  oeffnen:{label:"Tool öffnen",hint:"Öffnet ein Tool, eine Unterseite oder eine Adresse.",auto:false,icon:"↗"},
  mail:{label:"E-Mail vorbereiten",hint:"Öffnet dein Mailprogramm mit Empfänger, Betreff und Text.",auto:false,icon:"✉"},
  datei:{label:"Datei speichern",hint:"Speichert einen Text als Datei mit Standard-Dateinamen.",auto:false,icon:"⤓"},
  pruefen:{label:"Checkliste",hint:"Punkte zum Abhaken. Pflicht-Regeln eines Tools kommen automatisch dazu.",auto:false,icon:"✓"},
  entscheidung:{label:"Person entscheidet",hint:"Stellt eine Frage mit zwei bis vier Antworten. Spätere Schritte können davon abhängen.",auto:false,icon:"◇"},
  aufgabe:{label:"Aufgabe anlegen",hint:"Legt eine Aufgabe in dieser oder einer späteren Kalenderwoche an.",auto:true,icon:"☐"},
  protokoll:{label:"Notiz ablegen",hint:"Legt eine Notiz oder ein Protokoll im Bereich Protokolle ab.",auto:true,icon:"✎"}
};
/* Stufe D: AI models. "lokal" stays on this computer (Ollama), "anthropic" goes to the cloud and needs a release per flow */
const AI_PROVIDERS={lokal:"Lokales Modell (Ollama)",anthropic:"Anthropic (Claude)"};
const AI_CLOUD=new Set(["anthropic"]);
const AI_MODELS=["claude-opus-5-5","claude-sonnet-5-5","claude-haiku-5-5"],AI_LOCAL_URL="http://localhost:11434";
const localAiUrl=u=>/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?\/?$/i.test(str(u).trim());
function normAi(a){a=a&&typeof a==="object"?a:{};return {on:a.on===true,anthropicModel:AI_MODELS.includes(str(a.anthropicModel))?str(a.anthropicModel):AI_MODELS[0],
  localUrl:localAiUrl(a.localUrl)?str(a.localUrl).trim().replace(/\/$/,""):AI_LOCAL_URL,localModel:str(a.localModel).trim().slice(0,80),chatCloud:a.chatCloud===true,plan:a.plan!==false,protect:(Array.isArray(a.protect)?a.protect:[]).map(x=>str(x).trim()).filter(Boolean).slice(0,500),
  cats:Object.fromEntries(Object.entries(a.cats&&typeof a.cats==="object"?a.cats:{}).filter(([k,v])=>PSEUDO_CATS_KEYS.includes(k)&&typeof v==="boolean")),
  vars:Array.isArray(a.vars)?a.vars.map(x=>normKey(x)).filter(Boolean).slice(0,300):null,sensitive:(Array.isArray(a.sensitive)?a.sensitive:[]).map(x=>str(x).trim().toLowerCase()).filter(Boolean).slice(0,200),mcp:a.mcp!==false,tabs:normAiTabs(a.tabs)};}
/* per tool: may the AI in the chat operate this tool in a tab? Kept with the person's own AI settings (never in the tool file,
   so neither a team standard nor an AI suggestion can switch it on). Only tools that are switched on are listed. */
function normAiTabs(t){const o={};if(t&&typeof t==="object"&&!Array.isArray(t))Object.keys(t).slice(0,500).forEach(id=>{const c=t[id];if(c&&typeof c==="object"&&(c.on===true||c.an===true))o[str(id)]={on:true,free:false,local:c.local===true||c.nur_lokal===true};});return o;}
const PSEUDO_CATS_KEYS=["meine","namen","anrede","email","tel","iban","adresse","datum","betrag","nummer","sensibel"];
const aiToJson=a=>JSON.stringify({an:!!a.on,anthropic:{modell:a.anthropicModel},lokal:{adresse:a.localUrl,modell:a.localModel},chat:{anthropic:!!a.chatCloud,plan:a.plan!==false},schutzliste:a.protect||[],
  schutz:Object.assign({kategorien:pseudoCats(a)},Array.isArray(a.vars)?{variablen:a.vars}:{},a.sensitive&&a.sensitive.length?{stichworte:a.sensitive}:{},{mcp:a.mcp!==false}),tabs:Object.fromEntries(Object.entries(a.tabs||{}).map(([id,c])=>[id,{an:true,eingabe_frei:!!c.free,nur_lokal:!!c.local}])),
  hinweis:"Wird in Rosetta unter Speichern und Einstellungen > KI-Modelle festgelegt. Schlüssel liegen im Schlüsselbund des Systems, nie hier."},null,2)+"\n";
/* Stufe C: fill the start form from a photo or PDF. The model only proposes values; the person checks them and starts. */
function formFillPrompt(fields){
  return "Lies das beigefügte Dokument (Foto, Scan oder PDF) und fülle daraus diese Felder aus: "+fields.map(x=>`„${x.name}“${x.options&&x.options.length?` (einer von: ${x.options.join(", ")})`:""}`).join(", ")+
    ". Antworte nur mit einem JSON-Objekt, das genau diese Feldnamen als Schlüssel hat. Ist ein Wert im Dokument nicht zu finden, nimm einen leeren Text. Datumsangaben als TT.MM.JJJJ. Keine Erklärungen.";
}
function parseFormFill(text,fields){
  const t=str(text),a=t.indexOf("{"),b=t.lastIndexOf("}");if(a<0||b<=a)return {};
  let o;try{o=JSON.parse(t.slice(a,b+1));}catch(e){return {};}if(!o||typeof o!=="object")return {};
  const out={};Object.keys(o).forEach(k=>{const f=fields.find(x=>normKey(x.name)===normKey(k));const v=o[k]==null?"":String(o[k]).trim();
    if(!f||!v||typeof o[k]==="object")return;let w=v;if(f.options&&f.options.length){w=f.options.find(x=>x.toLowerCase()===v.toLowerCase());if(!w)return;}out[f.key]=w.slice(0,2000);});
  return out;
}
const RESULT_KINDS=new Set(["text","vorlage","ki"]);
/* Stufe B: steps that may run without a person (only local results inside Rosetta) */
const HEADLESS_KINDS=new Set(["text","vorlage","aufgabe","protokoll","datei"]);
function headlessBlockers(f){return [...new Set((f.steps||[]).filter(s=>!s.invalid&&(s.onFail||!HEADLESS_KINDS.has(s.kind))).map(s=>s.onFail&&HEADLESS_KINDS.has(s.kind)?"Fehlerpfad":STEP_KINDS[s.kind].label))];}
const STEP_ORDER=["text","vorlage","ki","kopieren","oeffnen","mail","datei","pruefen","entscheidung","aufgabe","protokoll"];
/* conditions: a fixed list, no code. true = needs a value */
const COND_KINDS={ist:true,ist_nicht:true,leer:false,ausgefuellt:false,mindestens:true,hoechstens:true};
const COND_LABEL={ist:"ist",ist_nicht:"ist nicht",leer:"ist leer",ausgefuellt:"ist ausgefüllt",mindestens:"ist mindestens",hoechstens:"ist höchstens"};
const MAX_CONDS=3,MAX_RETRY=3,MAX_ANSWERS=4,ANSWER_LEN=80;
/* steps that can fail: what Rosetta notices itself (no answer, no address) and what the person reports */
const FAIL_KINDS=new Set(["ki","kopieren","oeffnen","mail","datei"]);
const FAIL_VALUES=["ja","nein"];
/* field rules that keep the company standard: required, pattern, choice */
const FIELD_PATTERNS={
  email:{re:/^[^\s@]+@[^\s@]+\.[^\s@]+$/,label:"E-Mail-Adresse",hint:"eine E-Mail-Adresse wie name@firma.de"},
  zahl:{re:/^-?\d+([.,]\d+)?$/,label:"Zahl",hint:"eine Zahl, z. B. 1200 oder 12,5"},
  datum:{re:/^(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})$/,label:"Datum",hint:"ein Datum wie 31.12.2026"},
  telefon:{re:/^\+?[\d][\d\s\/()-]{4,}$/,label:"Telefonnummer",hint:"eine Telefonnummer wie +49 30 1234567"},
  plz:{re:/^\d{5}$/,label:"Postleitzahl",hint:"eine fünfstellige Postleitzahl"}
};
const WEEK_SHIFT={diese:0,naechste:1,uebernaechste:2,in4:4};
const WEEK_LABEL={diese:"diese Woche",naechste:"nächste Woche",uebernaechste:"übernächste Woche",in4:"in 4 Wochen"};
const str=v=>v==null?"":String(v);
/* ===== Prüfbare Regeln: eine Regel kann eine Prüfung tragen, die Rosetta selbst auswertet (deterministisch, lokal).
   Ohne Prüfung bleibt die Regel Freitext und eine Person hakt sie ab. Kann Rosetta eine Prüfung in einem Ablauf nicht
   auswerten (das Feld gibt es dort nicht, der Ablauf schreibt keine E-Mail), hakt ebenfalls eine Person ab.
   Datei: "pruefung": {"art": "feld|format|auswahl|zahl|ohne|mit", "feld", "muster", "werte", "min", "max", "worte"} ===== */
const RULE_CHECKS={feld:"Ein Feld ist ausgefüllt",format:"Ein Feld hat ein Format",auswahl:"Ein Feld hat einen erlaubten Wert",zahl:"Eine Zahl liegt im Bereich",ohne:"Kein Text enthält diese Wörter",mit:"Jede E-Mail enthält diese Wörter"};
const RULE_FIELD_KINDS=["feld","format","auswahl","zahl"];
function numDe(v){v=str(v).trim().replace(/\s|€|EUR/gi,"");if(!v)return NaN;if(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v))v=v.replace(/\./g,"").replace(",",".");else v=v.replace(",",".");return /^-?\d+(\.\d+)?$/.test(v)?Number(v):NaN;}
function normCheck(c){
  if(!c||typeof c!=="object")return null;
  const kind=str(c.kind||c.art);if(!RULE_CHECKS[kind])return null;
  const list=v=>(Array.isArray(v)?v:str(v).split(",")).map(x=>str(x).trim().slice(0,80)).filter(Boolean).slice(0,40),o={kind};
  if(RULE_FIELD_KINDS.includes(kind)){o.field=str(c.field||c.feld).trim().slice(0,80);if(!o.field)return null;}
  if(kind==="format"){o.pattern=str(c.pattern||c.muster).toLowerCase();if(!FIELD_PATTERNS[o.pattern])return null;}
  if(kind==="auswahl"){o.values=list(c.values||c.werte);if(!o.values.length)return null;}
  if(kind==="zahl"){const n=x=>x===""||x==null||isNaN(numDe(x))?null:numDe(x);o.min=n(c.min);o.max=n(c.max);if(o.min==null&&o.max==null)return null;}
  if(kind==="ohne"||kind==="mit"){o.words=list(c.words||c.worte);if(!o.words.length)return null;}
  return o;
}
const checkToJson=c=>Object.assign({art:c.kind},c.field?{feld:c.field}:{},c.pattern?{muster:c.pattern}:{},c.values?{werte:c.values}:{},c.min!=null?{min:c.min}:{},c.max!=null?{max:c.max}:{},c.words?{worte:c.words}:{});
/* what Rosetta checks, in plain words */
function checkText(c){
  if(!c)return "";const f=`„${c.field}“`,num=n=>String(n).replace(".",",");
  return c.kind==="feld"?`${f} ist ausgefüllt`:c.kind==="format"?`${f} hat das Format ${FIELD_PATTERNS[c.pattern].label}`:c.kind==="auswahl"?`${f} ist einer von: ${c.values.join(", ")}`
    :c.kind==="zahl"?`${f} ist ${c.min!=null?"mindestens "+num(c.min):""}${c.min!=null&&c.max!=null?" und ":""}${c.max!=null?"höchstens "+num(c.max):""}`
    :c.kind==="ohne"?`kein Text enthält: ${c.words.join(", ")}`:`jede E-Mail enthält: ${c.words.join(", ")}`;
}
/* steps whose text leaves Rosetta: these are the texts the word checks look at */
const OUT_KINDS=new Set(["mail","kopieren","datei","ki"]);
const actionOutText=a=>[a.to,a.subject,a.kind==="ki"?a.prompt:a.text,a.fileName].map(str).join("\n").toLowerCase();
/* ctx: {fields:[{key,name}], vals:{key:value}, actions:[resolved actions]} -> {state:"ok"|"fail"|"mensch", why, key, i} */
function ruleEval(c,ctx){
  if(!c)return {state:"mensch"};
  const fail=(why,extra)=>Object.assign({state:"fail",why},extra||{}),num=n=>String(n).replace(".",",");
  if(RULE_FIELD_KINDS.includes(c.kind)){
    const f=(ctx.fields||[]).find(x=>x.key===normKey(c.field));
    if(!f)return {state:"mensch",why:`Das Feld „${c.field}“ gibt es in diesem Ablauf nicht.`};
    const v=str((ctx.vals||{})[f.key]).trim(),k={key:f.key};
    if(!v)return fail(`„${f.name}“ ist leer.`,k);
    if(c.kind==="format"&&!patternOk(c.pattern,v))return fail(`„${f.name}“ braucht ${FIELD_PATTERNS[c.pattern].hint}.`,k);
    if(c.kind==="auswahl"&&!c.values.some(x=>x.toLowerCase()===v.toLowerCase()))return fail(`„${f.name}“ muss einer dieser Werte sein: ${c.values.join(", ")}.`,k);
    if(c.kind==="zahl"){const n=numDe(v);if(isNaN(n))return fail(`„${f.name}“ muss eine Zahl sein.`,k);
      if(c.min!=null&&n<c.min)return fail(`„${f.name}“ muss mindestens ${num(c.min)} sein.`,k);if(c.max!=null&&n>c.max)return fail(`„${f.name}“ darf höchstens ${num(c.max)} sein.`,k);}
    return {state:"ok"};
  }
  const outs=(ctx.actions||[]).filter(a=>OUT_KINDS.has(a.kind)&&(c.kind!=="mit"||a.kind==="mail"));
  if(!outs.length)return {state:"mensch"};
  for(const a of outs){const hay=actionOutText(a);
    for(const w of c.words){const hit=hay.includes(w.toLowerCase());
      if(c.kind==="ohne"&&hit)return fail(`Schritt „${a.title}“ enthält „${w}“.`,{i:a.i});
      if(c.kind==="mit"&&!hit)return fail(`Die E-Mail „${a.title}“ enthält nicht „${w}“.`,{i:a.i});}}
  return {state:"ok"};
}
function normRules(a){return Array.isArray(a)?a.filter(r=>r&&str(r.text).trim()).map(r=>({id:str(r.id)||uid(),text:str(r.text).replace(/\s*\n\s*/g," ").trim(),required:!!(r.required||r.pflicht),check:normCheck(r.check||r.pruefung)})):[];}
function normKeywords(a){return (Array.isArray(a)?a:str(a).split(",")).map(x=>str(x).trim()).filter(Boolean).filter((x,i,l)=>l.findIndex(y=>normKey(y)===normKey(x))===i);}
function normPatternName(p){p=str(p).trim();if(!p)return "";if(FIELD_PATTERNS[p.toLowerCase()])return p.toLowerCase();try{new RegExp(p);return p;}catch(e){return "";}}
function normFlowField(f){
  if(!f||!str(f.name).trim())return null;
  const options=(Array.isArray(f.options)?f.options:Array.isArray(f.auswahl)?f.auswahl:[]).map(x=>str(x).trim()).filter(Boolean);
  return {name:str(f.name).trim(),required:!!(f.required||f.pflicht),pattern:normPatternName(f.pattern||f.muster),options,hint:str(f.hint||f.hinweis).trim()};
}
/* broken conditions are kept as they are: flowIssues names them and the flow does not start. Nothing is dropped silently. */
const textOf=v=>v==null||typeof v==="object"?"":String(v).trim();
const normConds=a=>(Array.isArray(a)?a:a?[a]:[]).map(c=>{c=c&&typeof c==="object"&&!Array.isArray(c)?c:{};return {field:textOf(c.field||c.feld),kind:textOf(c.kind||c.art),value:textOf(c.value!=null?c.value:c.wert)};});
function normFail(o){if(!o)return null;const x=typeof o==="object"&&!Array.isArray(o)?o:{},r=x.retry!=null?x.retry:x.wiederholen;return {retry:typeof r==="number"&&r>0?Math.min(MAX_RETRY,Math.floor(r)):0,next:textOf(x.next||x.dann)||"anhalten",name:textOf(x.name)};}
const flowHasPaths=f=>f.steps.some(s=>s.kind==="entscheidung"||(s.conds||[]).length>0||!!s.onFail);
function normStep(s){
  if(!s||typeof s!=="object")return null;
  const kind=str(s.kind||s.art).toLowerCase();if(!STEP_KINDS[kind])return {id:str(s.id)||uid(),kind,title:str(s.title||s.titel),invalid:true};
  const items=(Array.isArray(s.items)?s.items:Array.isArray(s.punkte)?s.punkte:[]).map(x=>str(x).trim()).filter(Boolean);
  const week=str(s.week||s.woche)||"diese";
  return {id:str(s.id)||uid(),kind,title:str(s.title||s.titel).trim(),text:str(s.text),result:str(s.result||s.ergebnis).trim(),
    tplId:str(s.tplId||s.vorlage),toolId:str(s.toolId||s.tool),page:str(s.page||s.seite),url:str(s.url||s.adresse).trim(),
    to:str(s.to||s.an).trim(),subject:str(s.subject||s.betreff),fileName:str(s.fileName||s.dateiname),items,
    toolRules:str(s.toolRules||s.toolregeln),provider:AI_PROVIDERS[str(s.provider||s.anbieter)]?str(s.provider||s.anbieter):"lokal",withFile:s.withFile===true||s.withFile==="1"||s.datei===true,week:WEEK_SHIFT[week]!==undefined?week:"diese",noteKind:(s.noteKind||s.notizart)==="protokoll"?"protokoll":"notiz",
    answers:kind==="entscheidung"?(Array.isArray(s.answers)?s.answers:Array.isArray(s.antworten)?s.antworten:[]).map(textOf).filter(Boolean):[],conds:normConds(s.conds||s.wenn),onFail:normFail(s.onFail||s.bei_fehler)};
}
/* A flow with more than one way is stored inside an envelope (format 2). Versions before it find no title, so they neither
   show nor start nor rewrite such a file. Flows with one way keep the format they always had. */
const FLOW_FORMAT=2;
function normFlow(f){
  if(f&&f.format!=null&&f.ablauf&&typeof f.ablauf==="object"){if(f.format!==FLOW_FORMAT)return null;f=f.ablauf;}
  if(!f||!str(f.title||f.titel).trim())return null;
  const fields=(Array.isArray(f.fields)?f.fields:Array.isArray(f.felder)?f.felder:[]).map(normFlowField).filter(Boolean);
  const steps=(Array.isArray(f.steps)?f.steps:Array.isArray(f.schritte)?f.schritte:[]).map(normStep).filter(Boolean);
  const status=str(f.status)==="entwurf"?"entwurf":"aktiv",origin=["ki","beispiel"].includes(str(f.origin||f.herkunft))?str(f.origin||f.herkunft):"hand";
  return {id:str(f.id)||uid(),title:str(f.title||f.titel).trim(),desc:str(f.desc||f.beschreibung).trim(),status,origin,fields,steps,usedAt:Number(f.usedAt)||0,note:str(f.note||f.ki_hinweis).trim(),
    cloudOk:(f.cloudOk===true||f.cloud_erlaubt===true)&&status!=="entwurf",pseudo:!(f.pseudo===false||f.pseudonym===false)||status==="entwurf",
    ohneKlick:(f.ohneKlick===true||f.ohne_klick===true)&&status!=="entwurf"&&!headlessBlockers({steps}).length};
}
function normFlows(a){const seen=new Set();return (Array.isArray(a)?a:[]).map(normFlow).filter(f=>{if(!f||seen.has(f.id))return false;seen.add(f.id);return true;});}
function normOrders(a){return (Array.isArray(a)?a:[]).filter(o=>o&&str(o.flowId||o.ablauf_id)).map(o=>{const vals={};const w=o.vals||o.werte||{};if(w&&typeof w==="object")Object.keys(w).forEach(k=>{if(str(w[k]).trim())vals[str(k)]=str(w[k]);});
  return {id:str(o.id)||uid(),flowId:str(o.flowId||o.ablauf_id),vals,created:str(o.created||o.erstellt),from:str(o.from||o.von)||"ki",note:str(o.note||o.hinweis).trim(),auto:o.auto===true||str(o.modus)==="ohne_klick"};});}
/* run log of flows that ran without a click (einstellungen/laeufe.json), newest first, at most 50 */
const RUN_RESULTS=["ok","fehler","abgebrochen"];
function normRuns(a){return (Array.isArray(a)?a:[]).filter(r=>r&&str(r.flowId||r.ablauf_id)).map(r=>({id:str(r.id)||uid(),flowId:str(r.flowId||r.ablauf_id),title:str(r.title||r.titel),at:str(r.at||r.zeit),
  result:RUN_RESULTS.includes(str(r.result||r.ergebnis))?str(r.result||r.ergebnis):"fehler",from:str(r.from||r.von)||"hand",steps:Number(r.steps||r.schritte)||0,
  lines:(Array.isArray(r.lines||r.protokoll)?(r.lines||r.protokoll):[]).map(x=>str(x).slice(0,500)).slice(0,40),errors:(Array.isArray(r.errors||r.fehler)?(r.errors||r.fehler):[]).map(x=>str(x).slice(0,300)).slice(0,10),
  vals:(()=>{const v={},w=r.vals||r.werte;if(w&&typeof w==="object")Object.keys(w).forEach(k=>{v[str(k)]=str(w[k]).slice(0,2000);});return v;})(),order:str(r.order||r.auftrag)})).slice(0,50);}
const runsToJson=list=>JSON.stringify({hinweis:"Läufe ohne Klick, neueste zuerst. Wird von Rosetta geschrieben.",laeufe:list.slice(0,50).map(r=>({id:r.id,ablauf_id:r.flowId,titel:r.title,zeit:r.at,ergebnis:r.result,von:r.from,schritte:r.steps,protokoll:r.lines,fehler:r.errors,werte:r.vals,auftrag:r.order||undefined}))},null,2)+"\n";
/* files: German keys, readable and the same shape the MCP server writes */
function stepToJson(s){
  const o={art:s.kind};if(s.title)o.titel=s.title;
  if(["text","kopieren","mail","datei","aufgabe","protokoll","ki","entscheidung"].includes(s.kind)&&s.text)o.text=s.text;
  if(s.kind==="vorlage")o.vorlage=s.tplId;
  if((RESULT_KINDS.has(s.kind)||s.kind==="entscheidung")&&s.result)o.ergebnis=s.result;
  if(s.kind==="entscheidung")o.antworten=s.answers;
  if(s.kind==="ki"){o.anbieter=s.provider;if(s.withFile)o.datei=true;}
  if(s.kind==="oeffnen"){if(s.toolId)o.tool=s.toolId;if(s.page)o.seite=s.page;if(s.url)o.adresse=s.url;}
  if(s.kind==="mail"){if(s.to)o.an=s.to;if(s.subject)o.betreff=s.subject;}
  if(s.kind==="datei")o.dateiname=s.fileName;
  if(s.kind==="pruefen"){o.punkte=s.items;if(s.toolRules)o.toolregeln=s.toolRules;}
  if(s.kind==="aufgabe")o.woche=s.week;
  if(s.kind==="protokoll"){o.notizart=s.noteKind;if(s.tplId)o.vorlage=s.tplId;}
  if((s.conds||[]).length)o.wenn=s.conds.map(c=>Object.assign({feld:c.field,art:c.kind},c.value?{wert:c.value}:{}));
  if(s.onFail)o.bei_fehler=Object.assign(s.onFail.retry?{wiederholen:s.onFail.retry}:{},{dann:s.onFail.next},s.onFail.name?{name:s.onFail.name}:{});
  return o;
}
const FLOW_ENVELOPE="Ablauf mit Entscheidungen oder Bedingungen. Ältere Versionen von Rosetta zeigen ihn nicht an und starten ihn nicht.";
function flowToJson(f){
  const o={id:f.id,titel:f.title,beschreibung:f.desc,status:f.status,herkunft:f.origin};
  if(f.note)o.ki_hinweis=f.note;
  if(f.ohneKlick&&f.status!=="entwurf")o.ohne_klick=true;
  if(f.cloudOk&&f.status!=="entwurf")o.cloud_erlaubt=true;
  if(f.pseudo===false&&f.status!=="entwurf")o.pseudonym=false;
  o.felder=f.fields.map(x=>Object.assign({name:x.name},x.required?{pflicht:true}:{},x.pattern?{muster:x.pattern}:{},x.options.length?{auswahl:x.options}:{},x.hint?{hinweis:x.hint}:{}));
  o.schritte=f.steps.filter(s=>!s.invalid).map(stepToJson);
  return JSON.stringify(flowHasPaths(f)?{format:FLOW_FORMAT,hinweis:FLOW_ENVELOPE,ablauf:o}:o,null,2)+"\n";
}
const orderToJson=o=>JSON.stringify(Object.assign({id:o.id,ablauf_id:o.flowId,werte:o.vals,erstellt:o.created,von:o.from,hinweis:o.note},o.auto?{modus:"ohne_klick"}:{}),null,2)+"\n";
function toolExtraToJson(t){
  const o={};if(t.purpose)o.zweck=t.purpose;if(t.owner)o.zustaendig=t.owner;if((t.keywords||[]).length)o.stichworte=t.keywords;
  if((t.rules||[]).length)o.regeln=t.rules.map(r=>Object.assign({id:r.id,text:r.text,pflicht:r.required},r.check?{pruefung:checkToJson(r.check)}:{}));{const sb=profileToJson(t.profile);if(sb)o.steckbrief=sb;}return o;
}

/* ---- which fields a flow asks for: once at the start, declared ones first ---- */
function stepTexts(st,s){
  const out=[s.text,s.to,s.subject,s.fileName,s.url].concat(s.items||[]);
  if(s.kind==="aufgabe"||s.kind==="protokoll")out.push(s.title);
  const own=s.kind==="vorlage"?[]:out.map(t=>protect(t,false)),tpl=[];
  /* a template (also a protocol template in a "protokoll" step) brings its own fields */
  if(s.kind==="vorlage"||(s.kind==="protokoll"&&s.tplId)){const p=(st.templates||[]).find(x=>x.id===s.tplId);if(p){const cf=!!p.codeFields;tpl.push(protect(p.subject,cf),protect(p.text,cf));}}
  return s.kind==="vorlage"?out.concat(tpl):own.concat(tpl);
}
/* every name a step brings into being: a result, a decision, or "did this step fail?" */
function flowNames(f){
  const out=[];
  f.steps.forEach((s,i)=>{if(s.invalid)return;
    if(RESULT_KINDS.has(s.kind)&&s.result)out.push({key:normKey(s.result),name:s.result,i,what:"ergebnis"});
    if(s.kind==="entscheidung"&&s.result)out.push({key:normKey(s.result),name:s.result,i,what:"entscheidung",values:s.answers});
    if(s.onFail&&s.onFail.next==="weg"&&s.onFail.name)out.push({key:normKey(s.onFail.name),name:s.onFail.name,i,what:"fehler",values:FAIL_VALUES});});
  return out;
}
function flowResultKeys(f){return new Set(flowNames(f).map(n=>n.key));}
function flowFields(st,f){
  const results=flowResultKeys(f),map=new Map();
  /* declared choices are taken as they are: a value may itself contain a comma ("Nein, alles kann gelöscht werden") */
  f.fields.forEach(d=>{const ph=parsePh(d.name+(d.options.length?"|"+d.options.join(","):""));ph.name=d.name;if(d.options.length)ph.options=d.options.slice();map.set(ph.key,Object.assign(ph,{required:d.required,pattern:d.pattern,hint:d.hint,declared:true}));});
  f.steps.forEach(s=>{if(s.invalid)return;fieldsOf(...stepTexts(st,s)).forEach(ph=>{if(results.has(ph.key))return;
    if(!map.has(ph.key))map.set(ph.key,Object.assign(ph,{required:false,pattern:"",hint:"",declared:false}));
    else{const g=map.get(ph.key);if(!g.options&&ph.options){g.options=ph.options;g.type="select";}if(!g.def&&ph.def)g.def=ph.def;if(!g.fmt&&ph.fmt)g.fmt=ph.fmt;if(ph.type==="date"&&g.type==="text")g.type="date";if(ph.type==="long"&&g.type==="text")g.type="long";}});
    /* a field that only a condition looks at is asked at the start as well */
    s.conds.forEach(c=>{const key=normKey(c.field);if(key&&!results.has(key)&&!map.has(key))map.set(key,Object.assign(parsePh(c.field),{key,name:c.field,options:null,def:"",required:false,pattern:"",hint:"",declared:false}));});});
  map.forEach(f=>{if(f.pattern==="datum"&&f.type==="text")f.type="date";});
  return [...map.values()];
}
function patternOk(p,v){const b=FIELD_PATTERNS[p];if(b)return b.re.test(v);try{return new RegExp("^(?:"+p+")$").test(v);}catch(e){return true;}}
/* Klartext problems with the entered values; empty list = good to go */
function flowValueIssues(st,f,vals){
  const out=[];
  flowFields(st,f).forEach(x=>{const v=str(vals[x.key]).trim();
    if(!v){if(x.required)out.push({key:x.key,text:`„${x.name}“ ist Pflicht.`});return;}
    if(x.options&&x.options.length&&!x.options.includes(v))out.push({key:x.key,text:`„${x.name}“: bitte einen der Werte ${x.options.join(", ")} wählen.`});
    if(x.pattern&&!patternOk(x.pattern,v))out.push({key:x.key,text:`„${x.name}“ braucht ${FIELD_PATTERNS[x.pattern]?FIELD_PATTERNS[x.pattern].hint:"das vorgegebene Format"}.`});});
  return out;
}
/* ---- structural check: the same rules the MCP server applies before saving a draft ---- */
const httpUrl=u=>/^https?:\/\/[^\s]+$/i.test(str(u).trim());
function toolPage(t,page){if(!t||!page)return null;const k=normKey(page);return (t.pages||[]).find(pg=>pg.id===page||normKey(pg.name)===k)||null;}
const condText=c=>`„${c.field}“ ${COND_LABEL[c.kind]||c.kind}${COND_KINDS[c.kind]?` „${c.value}“`:""}`;
const condSame=(a,b)=>normKey(a.field)===normKey(b.field)&&a.kind===b.kind&&a.value.toLowerCase()===b.value.toLowerCase();
/* what has to hold so that the result of a step exists: its own conditions, and that it did not fail */
const stepNeeds=s=>s.conds.concat(s.onFail&&s.onFail.next==="weg"&&s.onFail.name?[{field:s.onFail.name,kind:"ist",value:"nein"}]:[]);
/* the rules for decisions, conditions and the error path of one step */
function pathIssues(f,s,i,names,fields,say){
  if(s.kind==="entscheidung"){
    const low=s.answers.map(x=>x.toLowerCase());
    if(low.length<2||low.length>MAX_ANSWERS||new Set(low).size!==low.length||s.answers.some(x=>[...x].length>ANSWER_LEN||x.includes("{{")))say(`Person entscheidet: zwei bis ${MAX_ANSWERS} verschiedene, kurze Antworten ohne Felder nötig.`);
  }
  if(s.conds.length>MAX_CONDS)say(`Höchstens ${MAX_CONDS} Bedingungen je Schritt.`);
  s.conds.forEach(c=>{
    const key=normKey(c.field);
    if(!key||COND_KINDS[c.kind]===undefined){say("Eine Bedingung ist unvollständig oder unbekannt.");return;}
    const n=names.get(key),fd=fields.get(key);
    if(n&&n.what==="ergebnis"){say(`Bedingungen prüfen nur Felder und Entscheidungen, nicht das Ergebnis „${n.name}“ aus Schritt ${n.i+1}.`);return;}
    if(n&&n.i>=i){say(`„${n.name}“ steht erst nach Schritt ${n.i+1} fest und kann hier noch keine Bedingung sein.`);return;}
    if(!COND_KINDS[c.kind])return;
    if(!c.value){say(`Bedingung zu „${c.field}“: Der Wert fehlt.`);return;}
    if(c.kind==="mindestens"||c.kind==="hoechstens"){if(isNaN(numDe(c.value)))say(`Bedingung zu „${c.field}“: „${c.value}“ ist keine Zahl.`);return;}
    const allowed=n?n.values:fd&&fd.options;
    if(allowed&&allowed.length&&!allowed.some(x=>x.toLowerCase()===c.value.toLowerCase()))say(`Bedingung zu „${c.field}“: „${c.value}“ gibt es nicht. Möglich: ${allowed.join(", ")}.`);
  });
  if(s.onFail){
    if(!FAIL_KINDS.has(s.kind))say(`Einen Fehlerpfad gibt es nur bei: ${[...FAIL_KINDS].map(k=>STEP_KINDS[k].label).join(", ")}.`);
    if(!["anhalten","weg"].includes(s.onFail.next))say(`Fehlerpfad: „${s.onFail.next}“ gibt es nicht. Möglich: anhalten, weg.`);
    if(s.onFail.next==="weg"&&!s.onFail.name)say("Fehlerpfad: Der Name für den anderen Weg fehlt.");
  }
  names.forEach(n=>{if(n.i===i&&n.what!=="ergebnis"&&(n.key==="datum"||n.key==="heute"||f.fields.some(d=>normKey(d.name)===n.key)))say(`„${n.name}“ ist schon ein Feld. Bitte einen eigenen Namen wählen.`);});
}
function flowIssues(st,f){
  const out=[],tools=st.tools||[],tool=id=>tools.find(t=>t.id===id||normKey(t.name)===normKey(id));
  if(!f.title)out.push({step:-1,text:"Der Ablauf braucht einen Titel."});
  if(!f.steps.length)out.push({step:-1,text:"Der Ablauf hat noch keine Schritte."});
  if(st.prefs&&st.prefs.flowPaths===false&&flowHasPaths(f))out.push({step:-1,text:"Entscheidungen und Bedingungen sind in Rosetta ausgeschaltet. Einschalten kann das nur eine Person in den Einstellungen."});
  const results=new Map();flowNames(f).forEach(n=>{if(results.has(n.key))out.push({step:n.i,text:`Der Name „${n.name}“ wird schon in Schritt ${results.get(n.key).i+1} vergeben.`});else results.set(n.key,n);});
  const fieldMap=new Map(flowFields(st,f).map(x=>[x.key,x]));
  f.steps.forEach((s,i)=>{
    const say=t=>out.push({step:i,text:t});
    if(s.invalid){say(`Unbekannte Schrittart „${s.kind}“. Erlaubt: ${STEP_ORDER.join(", ")}.`);return;}
    const need=(v,what)=>{if(!str(v).trim())say(`${STEP_KINDS[s.kind].label}: ${what} fehlt.`);};
    if(["text","kopieren","aufgabe","ki"].includes(s.kind)||(s.kind==="protokoll"&&!s.tplId))need(s.text,"Text");
    if(s.kind==="entscheidung"){need(s.text,"Frage");need(s.result,"Name der Entscheidung");}
    if(s.kind==="protokoll"&&s.tplId&&!(st.templates||[]).some(p=>p.id===s.tplId))say("Die gewählte Vorlage für die Notiz gibt es nicht (mehr).");
    if(s.kind==="vorlage"&&!(st.templates||[]).some(p=>p.id===s.tplId))say("Die gewählte Vorlage gibt es nicht (mehr).");
    if(s.kind==="oeffnen"){
      if(s.toolId){const t=tool(s.toolId);if(!t)say(`Das Tool „${s.toolId}“ gibt es nicht.`);else if(s.page&&!toolPage(t,s.page))say(`${t.name} hat keine Unterseite „${s.page}“.`);else if(!s.page&&!safeUrl(t.web)&&!s.url)say(`${t.name} hat noch keine Adresse.`);}
      else if(!s.url)say("Tool oder Adresse fehlt.");
      if(s.url&&!httpUrl(s.url.replace(PH_RE,"x")))say("Die Adresse muss mit https:// oder http:// beginnen.");
    }
    if(s.kind==="mail"&&!s.text.trim()&&!s.subject.trim())say("E-Mail: Betreff oder Text fehlt.");
    if(s.kind==="datei"){need(s.fileName,"Dateiname");need(s.text,"Inhalt");}
    if(s.kind==="pruefen"){const t=s.toolRules?tool(s.toolRules):null;if(s.toolRules&&!t)say(`Das Tool „${s.toolRules}“ gibt es nicht.`);
      if(!s.items.length&&!(t&&(t.rules||[]).some(r=>r.required)))say("Checkliste: mindestens ein Punkt oder ein Tool mit Pflicht-Regeln nötig.");}
    /* a result can only be used after the step that produces it */
    pathIssues(f,s,i,results,fieldMap,say);
    fieldsOf(...stepTexts(st,s)).forEach(ph=>{const n=results.get(ph.key);if(!n)return;
      if(n.i>=i){say(`„${ph.name}“ entsteht erst in Schritt ${n.i+1} und kann hier noch nicht verwendet werden.`);return;}
      /* on a way where the step did not run its result does not exist: the user of it needs the same conditions */
      const miss=(n.what==="ergebnis"?stepNeeds(f.steps[n.i]):f.steps[n.i].conds).filter(c=>!s.conds.some(x=>condSame(x,c)));
      miss.forEach(c=>say(`„${ph.name}“ aus Schritt ${n.i+1} gibt es nicht auf jedem Weg. Dieser Schritt braucht auch die Bedingung: ${condText(c)}`));});
  });
  return out;
}
/* ---- resolve: flow + values + date -> finished actions (no side effects). The same as the MCP "Probelauf". ---- */
function weekShift(now,n){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+7*n);return weekKey(d);}
function fillPlain(text,ctx){return unprotect(fillText(protect(text,false),ctx));}
function fillUrl(text,ctx){return str(text).replace(PH_RE,(m,raw)=>{const ph=parsePh(raw),v=phValue(ph,ctx);return v?encodeURIComponent(v):"";});}
/* one condition against a value; an empty value also stands for a decision nobody had to take */
function condTest(c,v){
  v=str(v).trim();
  if(c.kind==="leer")return !v;if(c.kind==="ausgefuellt")return !!v;
  if(c.kind==="ist")return v.toLowerCase()===c.value.toLowerCase();if(c.kind==="ist_nicht")return v.toLowerCase()!==c.value.toLowerCase();
  const a=numDe(v),b=numDe(c.value);return c.kind==="mindestens"?a>=b:c.kind==="hoechstens"?a<=b:false;
}
/* path: {choices:{key:answer}, fails:{key:true|false}, live}. Each action carries weg: "ja" (runs), "nein" (dropped) or "offen"
   (depends on a decision that is not taken yet) and tests, the result of each of its conditions. live: whether a step fails is
   open until it ran; in a dry run every step succeeds unless fails says otherwise. */
function resolveFlow(st,f,vals,now,answers,path){
  path=path||{};const choices=path.choices||{},fails=path.fails||{},known={};flowNames(f).forEach(n=>{if(n.what!=="ergebnis")known[n.key]=undefined;});
  now=now||new Date();const tools=st.tools||[],tool=id=>tools.find(t=>t.id===id||normKey(t.name)===normKey(id));
  const today=fmtDate.format(now),ctx={};
  flowFields(st,f).forEach(x=>{const v=str(vals&&vals[x.key]);ctx[x.key]=v.trim()?v:(x.key==="datum"||x.key==="heute")?today:(meValue(st,x.key)||x.def||"");});
  if(!ctx.datum)ctx.datum=today;if(!ctx.heute)ctx.heute=today;
  return f.steps.filter(s=>!s.invalid).map((s,i)=>{
    const a={i,id:s.id,kind:s.kind,title:s.title||STEP_KINDS[s.kind].label,auto:STEP_KINDS[s.kind].auto,conds:s.conds,onFail:s.onFail};
    a.tests=s.conds.map(c=>{const k=normKey(c.field),v=k in known?known[k]:str(ctx[k]);return v===undefined?null:condTest(c,v);});
    a.weg=a.tests.includes(false)?"nein":a.tests.includes(null)?"offen":"ja";
    if(s.kind==="entscheidung"){a.text=fillPlain(s.text,ctx);a.answers=s.answers;a.result=s.result;const k=normKey(s.result),c=s.answers.find(x=>x===choices[k]);
      a.choice=a.weg==="ja"&&c?c:"";known[k]=a.weg==="nein"?"":a.choice||undefined;if(a.choice)ctx[k]=a.choice;}
    if(s.onFail&&s.onFail.next==="weg"&&s.onFail.name){const k=normKey(s.onFail.name),x=fails[k];a.failed=a.weg==="ja"&&x===true;known[k]=a.weg==="nein"?"":a.weg==="offen"?undefined:x===true?"ja":x===false||!path.live?"nein":undefined;if(known[k])ctx[k]=known[k];}
    if(s.kind==="text"){a.text=fillPlain(s.text,ctx);}
    else if(s.kind==="vorlage"){const p=(st.templates||[]).find(x=>x.id===s.tplId);
      if(p){const v={};tplFields(p).forEach(ph=>{v[ph.key]=ctx[ph.key]||autoVal(st,ph);});const o=tplOutput(st,p,v);a.text=o.text;a.subject=o.subject;a.tplTitle=p.title;if(!s.title)a.title=`Vorlage „${p.title}“`;}else{a.text="";a.error="Vorlage fehlt";}}
    else if(s.kind==="kopieren"){a.text=fillPlain(s.text,ctx);}
    else if(s.kind==="ki"){a.prompt=fillPlain(s.text,ctx);a.provider=s.provider;a.cloud=AI_CLOUD.has(s.provider);a.withFile=!!s.withFile;const ans=answers&&answers[s.id];a.answered=ans!=null;a.text=a.answered?str(ans):"";}
    else if(s.kind==="oeffnen"){const t=s.toolId?tool(s.toolId):null,pg=toolPage(t,s.page);
      a.url=s.url?fillUrl(s.url,ctx):pg?pg.url:t?t.web:"";a.url=httpUrl(a.url)?safeUrl(a.url):"";a.toolId=t?t.id:"";a.toolName=t?t.name+(pg?` · ${pg.name}`:""):"";if(!s.title)a.title=t?`${a.toolName} öffnen`:"Adresse öffnen";}
    else if(s.kind==="mail"){a.to=fillPlain(s.to,ctx).replace(/[^\w.@+\-,; ]/g,"").replace(/\s+/g,"");a.subject=fillPlain(s.subject,ctx);a.text=fillPlain(s.text,ctx);
      const enc=x=>encodeURIComponent(str(x).replace(/\r\n/g,"\n")).replace(/%0A/g,"%0D%0A");a.url=`mailto:${a.to}?subject=${enc(a.subject)}&body=${enc(a.text)}`;}
    else if(s.kind==="datei"){const raw=fillPlain(s.fileName,ctx),m=/\.([A-Za-z0-9]{1,5})$/.exec(raw);const base=m?raw.slice(0,-m[0].length):raw;a.fileName=(cleanFilename(base)||"datei")+(m?"."+m[1].toLowerCase():".txt");a.text=fillPlain(s.text,ctx);}
    else if(s.kind==="pruefen"){const t=s.toolRules?tool(s.toolRules):null;a.items=s.items.map(x=>({text:fillPlain(x,ctx),rule:false})).concat(t?(t.rules||[]).filter(r=>r.required).map(r=>({text:r.text,rule:true,tool:t.name,check:r.check||null})):[]);}
    else if(s.kind==="aufgabe"){a.text=fillPlain(s.text,ctx).replace(/\s*\n\s*/g," ").trim();a.week=weekShift(now,WEEK_SHIFT[s.week]||0);a.weekLabel=WEEK_LABEL[s.week];a.flowId=f.id;}
    else if(s.kind==="protokoll"){const p=s.tplId?(st.templates||[]).find(x=>x.id===s.tplId):null;let body="";
      if(p){const v={};tplFields(p).forEach(ph=>{v[ph.key]=ctx[ph.key]||autoVal(st,ph);});body=tplOutput(st,p,v).text;a.tplTitle=p.title;}
      const extra=fillPlain(s.text,ctx);a.text=body&&extra.trim()?body.replace(/\s+$/,"")+"\n\n"+extra:body||extra;
      a.noteTitle=fillPlain(s.title||(p?p.title+" {{Datum}}":f.title),ctx).trim()||f.title;a.noteKind=p?"protokoll":s.noteKind;a.date=iso(now);a.flowId=f.id;}
    a.title=fillPlain(a.title,ctx);
    if(RESULT_KINDS.has(s.kind)&&s.result){a.result=s.result;if(a.weg!=="nein"&&(s.kind!=="ki"||a.answered))ctx[normKey(s.result)]=a.text||"";}
    return a;
  });
}
const flowTools=(st,f)=>{const ids=[];f.steps.forEach(s=>{[s.toolId,s.toolRules,s.kind==="vorlage"?((st.templates||[]).find(p=>p.id===s.tplId)||{}).toolId:""].forEach(id=>{const t=(st.tools||[]).find(x=>x.id===id);if(t&&!ids.includes(t.id))ids.push(t.id);});});return ids;};

/* ---- Wegweiser: "Was möchtest du tun?" -> flows and tools, ranked by plain word matches ---- */
function scoreHay(words,parts){let s=0;words.forEach(w=>{let hit=false;parts.forEach(([text,weight])=>{const h=normKey(text);if(h&&h.includes(w)){s+=weight;hit=true;}});if(!hit)s-=100;});return s;}
function guide(st,q){
  const words=str(q).toLowerCase().split(/\s+/).map(normKey).filter(w=>w.length>1);
  if(!words.length)return {flows:[],tools:[]};
  const flows=(st.flows||[]).map(f=>({f,s:scoreHay(words,[[f.title,5],[f.desc,2],[f.steps.map(s=>s.title).join(" "),1],[flowTools(st,f).map(id=>((st.tools||[]).find(t=>t.id===id)||{}).name).join(" "),1]])})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).map(x=>x.f);
  const tools=(st.tools||[]).map(t=>({t,s:scoreHay(words,[[t.name,5],[(t.keywords||[]).join(" "),4],[t.purpose,3],[t.owner,1],[(t.pages||[]).map(p=>p.name).join(" "),2]])})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).map(x=>x.t);
  return {flows,tools};
}

/* ---- starter content: purposes for the standard tools and three example flows ---- */
const TOOL_EXTRAS={
  asana:{purpose:"Aufgaben und Projekte im Team planen und verteilen",keywords:["aufgabe","projekt","planung","todo","verteilen"]},
  miro:{purpose:"Whiteboards, Workshops und gemeinsames Skizzieren",keywords:["whiteboard","workshop","brainstorming","skizze"]},
  hubspot:{purpose:"Kundenkontakte, Leads, Deals und Angebote",keywords:["kunde","lead","deal","angebot","crm","vertrieb"],rules:[{text:"Jeder neue Kontakt bekommt eine Quelle (Messe, Website, Empfehlung).",required:true},{text:"Ein Deal hat immer Phase, Betrag und erwartetes Abschlussdatum.",required:true}]},
  claude:{purpose:"KI-Assistent für Texte, Zusammenfassungen und Ideen",keywords:["ki","ai","text","zusammenfassen","prompt"],rules:[{text:"Keine Personendaten oder vertraulichen Kundendaten eingeben.",required:true}]},
  slack:{purpose:"Schnelle Abstimmung im Team, Status-Updates",keywords:["chat","nachricht","team","status","abstimmung"],rules:[{text:"Status-Updates im Projektkanal posten, nicht per Direktnachricht.",required:false}]},
  notion:{purpose:"Wissen, Dokumentation und Meeting-Notizen",keywords:["wiki","doku","dokumentation","wissen","notiz","meeting"]},
  google:{purpose:"E-Mail, Kalender, Dateien (Drive) und Videocalls",keywords:["mail","email","kalender","termin","drive","datei","ablage","meet"],rules:[{text:"Dateien im Team-Drive ablegen, nicht in „Meine Ablage“.",required:true}]}
};
function exampleFlows(){
  return [
    {id:"abl-lead",title:"Neuen Lead übernehmen",desc:"Vom ersten Kontakt bis zur Wiedervorlage, immer nach Vertriebsstandard.",origin:"beispiel",
      fields:[{name:"Firma",required:true},{name:"Name",required:true,hint:"Ansprechperson"},{name:"E-Mail",required:true,pattern:"email"},{name:"Quelle",required:true,options:["Messe","Website","Empfehlung","Kaltakquise"]},{name:"Thema",required:true}],
      steps:[
        {kind:"text",title:"Kontaktnotiz vorbereiten",text:"Lead: {{Firma}}\nAnsprechperson: {{Name}} ({{E-Mail}})\nQuelle: {{Quelle}}\nThema: {{Thema}}\nErfasst am {{Datum}}",result:"Kontaktnotiz"},
        {kind:"kopieren",title:"Kontaktnotiz kopieren",text:"{{Kontaktnotiz}}"},
        {kind:"oeffnen",title:"Kontakt in HubSpot anlegen",toolId:"hubspot"},
        {kind:"pruefen",title:"Vertriebsstandard prüfen",items:["Kontakt mit Firma und E-Mail angelegt","Notiz am Kontakt eingefügt"],toolRules:"hubspot"},
        {kind:"vorlage",title:"Erste Nachricht ausfüllen",tplId:"tpl-lead",result:"Erstmail"},
        {kind:"mail",title:"Erste Nachricht senden",to:"{{E-Mail}}",subject:"Kurzer Austausch zu {{Thema}}",text:"{{Erstmail}}"},
        {kind:"aufgabe",title:"Wiedervorlage",text:"{{Firma}}: Antwort von {{Name}} prüfen und nachfassen",week:"naechste"}
      ]},
    {id:"abl-meeting",title:"Meeting nachbereiten",desc:"Notiz ablegen, Team informieren, Aufgaben festhalten.",origin:"beispiel",
      fields:[{name:"Projekt",required:true},{name:"Entscheidungen",required:true},{name:"Nächste Schritte",required:true}],
      steps:[
        {kind:"protokoll",title:"Meeting {{Projekt}} {{Datum}}",text:"Meeting {{Projekt}} am {{Datum}}\n\nEntscheidungen\n{{Entscheidungen}}\n\nNächste Schritte\n{{Nächste Schritte}}",noteKind:"protokoll"},
        {kind:"text",title:"Status-Update formulieren",text:"Kurzes Update zu {{Projekt}}:\n• Entschieden: {{Entscheidungen}}\n• Nächste Schritte: {{Nächste Schritte}}",result:"Update"},
        {kind:"kopieren",title:"Status-Update kopieren",text:"{{Update}}"},
        {kind:"oeffnen",title:"In Slack posten",toolId:"slack"},
        {kind:"aufgabe",title:"Nächste Schritte als Aufgabe",text:"{{Projekt}}: {{Nächste Schritte}}",week:"diese"}
      ]},
    {id:"abl-ablage",title:"Datei nach Standard ablegen",desc:"Einheitlicher Dateiname und richtiger Ablageort, ohne Nachdenken.",origin:"beispiel",
      fields:[{name:"Dokumentart",required:true,options:["Angebot","Rechnung","Vertrag","Protokoll","Präsentation"]},{name:"Kunde oder Projekt",required:true},{name:"Version",pattern:"zahl"}],
      steps:[
        {kind:"text",title:"Dateinamen bilden",text:"{{Datum:JJJJ-MM-TT}}_{{Dokumentart}}_{{Kunde oder Projekt}}_v{{Version=1}}",result:"Dateiname"},
        {kind:"kopieren",title:"Dateinamen kopieren",text:"{{Dateiname}}"},
        {kind:"oeffnen",title:"Google Drive öffnen",url:"https://drive.google.com/"},
        {kind:"pruefen",title:"Ablage prüfen",items:["Datei mit dem kopierten Namen gespeichert","Im Projektordner des Kunden abgelegt"],toolRules:"google"}
      ]}
  ].map(normFlow);
}
/* adds purposes, keywords and rules to the standard tools once (only empty fields) and the example flows */
function seedRosetta(st){
  st.prefs.seeds=Array.isArray(st.prefs.seeds)?st.prefs.seeds:[];
  if(st.prefs.seeds.includes(FLOW_SEED))return false;
  st.tools.forEach(t=>{const x=TOOL_EXTRAS[t.id];if(!x)return;if(!t.purpose)t.purpose=x.purpose;if(!(t.keywords||[]).length)t.keywords=x.keywords.slice();if(!(t.rules||[]).length&&x.rules)t.rules=normRules(x.rules);});
  const have=new Set((st.flows||[]).map(f=>f.id));st.flows=(st.flows||[]).concat(exampleFlows().filter(f=>!have.has(f.id)));
  st.prefs.seeds.push(FLOW_SEED);return true;
}
/* English starter content: in English, Rosetta replaces the shipped German starter content (templates, record templates,
   output formats, example flows, purposes and rules of the standard tools, quick link "Kalender") once with the English
   version from startinhalte-en.json. Only entries that are still exactly as shipped change; anything the person edited
   stays as it is. Runs once per data folder (seed START_EN_SEED); switching back to German keeps the English texts. */
const START_EN_SEED="startinhalte-en-1";
function localizeStarter(st){
  const E=window.ROSETTA_START_EN;
  if(!E||!window.RosettaI18n||RosettaI18n.lang!=="en")return false;
  st.prefs.seeds=Array.isArray(st.prefs.seeds)?st.prefs.seeds:[];
  if(st.prefs.seeds.includes(START_EN_SEED))return false;
  const same=(a,b)=>String(a||"").replace(/\r\n/g,"\n").trim()===String(b||"").replace(/\r\n/g,"\n").trim();
  let n=0;
  const deTpl=new Map(defaultTemplates().concat(defaultProtocols()).map(p=>[p.id,p]));
  (st.templates||[]).forEach(p=>{const de=deTpl.get(p.id),en=E.templates&&E.templates[p.id];
    if(de&&en&&same(p.title,de.title)&&same(p.text,de.text)&&same(p.subject,de.subject)){p.title=en.title;p.text=en.text;p.subject=en.subject||"";n++;}});
  const deFmt=new Map(DEFAULT_FORMATS.map(f=>[f.id,f]));
  (st.formats||[]).forEach(f=>{const de=deFmt.get(f.id),en=E.formats&&E.formats[f.id];
    if(de&&en&&same(f.name,de.name)&&same(f.instruction,de.instruction)&&same(f.starter,de.starter)){f.name=en.name;f.instruction=en.instruction;f.starter=en.starter;n++;}});
  (st.tools||[]).forEach(t=>{const de=TOOL_EXTRAS[t.id],en=E.tools&&E.tools[t.id];if(!de||!en)return;
    if(en.purpose&&same(t.purpose,de.purpose)){t.purpose=en.purpose;n++;}
    (de.rules||[]).forEach((r,i)=>{const x=(t.rules||[]).find(y=>same(y.text,r.text));if(x&&en.rules&&en.rules[i]){x.text=en.rules[i];n++;}});});
  (st.quick||[]).forEach(q=>{const en=E.quick&&E.quick[q.label];if(en&&/calendar\.google\./.test(q.url||"")){q.label=en;n++;}});
  /* example flows: compared by what a person can change (title, description, fields, steps) */
  const sig=f=>JSON.stringify([f.title,f.desc||"",(f.fields||[]).map(x=>[x.name,!!x.required,x.options||[],x.pattern||"",x.hint||""]),
    (f.steps||[]).map(s=>[s.kind,s.title||"",s.text||"",s.to||"",s.subject||"",s.items||[],s.toolId||"",s.toolRules||"",s.tplId||"",s.url||"",s.result||"",s.week||""])]);
  const deFlow=new Map(exampleFlows().map(f=>[f.id,sig(f)]));
  (st.flows||[]).forEach((f,i)=>{const en=E.flows&&E.flows[f.id];if(!en||!deFlow.has(f.id)||sig(f)!==deFlow.get(f.id))return;
    const x=normFlow(Object.assign({id:f.id,origin:f.origin||"beispiel"},JSON.parse(JSON.stringify(en))));
    f.title=x.title;f.desc=x.desc;f.fields=x.fields;f.steps=x.steps;n++;});
  st.prefs.seeds.push(START_EN_SEED);
  return n>0;
}

/* ---- attachments: files in anhaenge/, listed in einstellungen/anhaenge.json with their owner ----
   owner: "tool:<id>", "ablauf:<id>", "vorlage:<id>" (templates and prompts), "protokoll:<id>" */
const ATT_OWNER=/^(tool|ablauf|vorlage|protokoll):[\w.\-]{1,120}$/;
const ATT_FILE=/^[^\/\\\x00]{1,200}$/;
function normAttachments(a){
  const seen=new Set();
  return (Array.isArray(a)?a:[]).map(x=>x&&({id:str(x.id)||uid(),owner:str(x.owner||x.gehoert_zu),name:str(x.name).trim().slice(0,160),datei:str(x.datei||x.file),size:Number(x.groesse||x.size)||0,at:str(x.am||x.at).slice(0,10),ki:x.ki===true||x.ki_lesen===true}))
    .filter(x=>x&&ATT_OWNER.test(x.owner)&&ATT_FILE.test(x.datei)&&!x.datei.startsWith(".")&&!seen.has(x.id)&&seen.add(x.id)).map(x=>Object.assign(x,{name:x.name||x.datei}));
}
function attachmentsToJson(list){
  return JSON.stringify({anhaenge:list.slice().sort((a,b)=>a.owner.localeCompare(b.owner)||a.at.localeCompare(b.at)||a.id.localeCompare(b.id)).map(a=>Object.assign({id:a.id,gehoert_zu:a.owner,name:a.name,datei:a.datei,groesse:a.size,am:a.at},a.ki?{ki_lesen:true}:{}))},null,2)+"\n";
}

/* ---- proposals of the AI (MCP): vorschlaege/<id>.json; a person accepts or discards them in Rosetta.
   art: vorlage | prompt | tool | aufgabe | protokoll; daten: the proposed object with German keys */
const PROPOSAL_KINDS={vorlage:"Vorlage",prompt:"Prompt",tool:"Tool",aufgabe:"Aufgabe",protokoll:"Notiz",standard:"Standard"};
function normProposals(a){
  const seen=new Set();
  return (Array.isArray(a)?a:[]).filter(o=>o&&PROPOSAL_KINDS[str(o.kind||o.art)]&&o.data!==null).map(o=>{
    const d=o.data||o.daten;return {id:str(o.id)||uid(),kind:str(o.kind||o.art),data:d&&typeof d==="object"&&!Array.isArray(d)?JSON.parse(JSON.stringify(d)):{},note:str(o.note||o.hinweis).trim().slice(0,400),created:str(o.created||o.erstellt).slice(0,19),from:str(o.from||o.von)||"ki"};
  }).filter(o=>/^[\w.-]{1,80}$/.test(o.id)&&!seen.has(o.id)&&seen.add(o.id));
}
function proposalToJson(o){return JSON.stringify({id:o.id,art:o.kind,daten:o.data,hinweis:o.note,erstellt:o.created,von:o.from},null,2)+"\n";}
/* ===== Standards: Prozess-, Tool- und Szenario-Standards. Gelten für Menschen und die KI.
   Datei: einstellungen/standards.json. Pflicht-Regeln sind verbindlich: Der Chat schickt sie bei jeder Aufgabe mit,
   und jede Freigabe zeigt die passenden Pflicht-Regeln zum Abhaken. Tool-Regeln an den Tools zählen als Tool-Standards. ===== */
const STD_KINDS={prozess:"Prozess-Standard",tool:"Tool-Standard",szenario:"Szenario-Standard"};
const STD_HINT={prozess:"Wie ein Vorgang immer abläuft, egal mit welchem Tool. Z. B. „Angebote“: Vier-Augen-Prinzip ab 5.000 €.",
  tool:"Wie ein Tool benutzt wird. Z. B. HubSpot: Jeder Kontakt bekommt eine Quelle.",
  szenario:"Was in einer bestimmten Lage gilt. Z. B. „Beschwerde eines Kunden“: innerhalb von 24 h antworten, Teamleitung in Kopie."};
/* ---- Lebende Regeln: every standard carries a short profile (who is responsible, version, valid from, next review, status).
   Only standards with status "gueltig" apply in runs and are handed to an AI. A draft is not in force yet, a retired one no longer. ---- */
const STD_STATUS={entwurf:["Entwurf","Draft"],gueltig:["Gültig","Valid"],ausgelaufen:["Ausgelaufen","Retired"]};
const REVIEW_MONTHS=12;
const normDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))?str(v):"";
const dayPlusMonths=(day,m)=>{const d=new Date(day+"T12:00:00");d.setMonth(d.getMonth()+m);return iso(d);};
const stdActive=s=>!!s&&(s.fromTool||!s.status||s.status==="gueltig");
function normStandards(a){
  return (Array.isArray(a)?a:[]).filter(s=>s&&str(s.title||s.titel).trim()).map(s=>{
    const kind=STD_KINDS[str(s.kind||s.art)]?str(s.kind||s.art):"prozess";
    const rules=(Array.isArray(s.rules)?s.rules:Array.isArray(s.regeln)?s.regeln:[]).map(r=>typeof r==="string"?{text:r,required:true,check:null}:{text:str(r&&r.text).trim(),required:!(r&&(r.required===false||r.pflicht===false)),check:normCheck(r&&(r.check||r.pruefung))}).filter(r=>r.text);
    return {id:str(s.id)||uid(),kind,title:str(s.title||s.titel).trim().slice(0,120),when:str(s.when||s.wann).trim().slice(0,600),
      toolId:str(s.toolId||s.tool),flowId:str(s.flowId||s.ablauf),keywords:(Array.isArray(s.keywords)?s.keywords:Array.isArray(s.stichworte)?s.stichworte:[]).map(x=>str(x).trim().toLowerCase()).filter(Boolean).slice(0,20),
      rules,refs:normRefs(s.refs||s.verweise),updatedAt:Number(s.updatedAt||0)||0,
      owner:str(s.owner||s.verantwortlich).trim().slice(0,120),version:Math.max(1,Math.floor(Number(s.version)||1)),validFrom:normDay(s.validFrom||s.gueltig_ab),review:normDay(s.review||s.naechste_pruefung),
      status:STD_STATUS[str(s.status)]?str(s.status):"gueltig",packStamp:str(s.packStamp||s.paket_stand).slice(0,12)};});
}
/* ---- Compliance-Verweise: optional, for which regulation and article a standard serves (e.g. DSGVO Art. 30).
   Stored as {regelwerk, stelle}; only a label, nothing is checked against the law text. ---- */
const REF_LAWS=[
  {law:"DSGVO",en:"GDPR",refs:[["Art. 5","Grundsätze der Verarbeitung","Principles of processing"],["Art. 6","Rechtmäßigkeit der Verarbeitung","Lawfulness of processing"],["Art. 7","Einwilligung","Conditions for consent"],["Art. 12","Fristen und Form der Antwort","Time limits and form of replies"],["Art. 13","Informationspflichten","Information to be provided"],["Art. 14","Information bei Daten aus anderer Quelle","Information when data come from another source"],["Art. 15","Auskunftsrecht","Right of access"],["Art. 16","Recht auf Berichtigung","Right to rectification"],["Art. 17","Recht auf Löschung","Right to erasure"],["Art. 18","Einschränkung der Verarbeitung","Restriction of processing"],["Art. 19","Mitteilung an Empfänger","Notification of recipients"],["Art. 20","Datenübertragbarkeit","Data portability"],["Art. 21","Widerspruchsrecht","Right to object"],["Art. 24","Verantwortung des Verantwortlichen","Responsibility of the controller"],["Art. 25","Datenschutz durch Technikgestaltung","Data protection by design"],["Art. 28","Auftragsverarbeitung","Processor"],["Art. 30","Verzeichnis von Verarbeitungstätigkeiten","Records of processing activities"],["Art. 32","Sicherheit der Verarbeitung","Security of processing"],["Art. 33","Meldung von Datenschutzverletzungen","Notification of a personal data breach"],["Art. 34","Benachrichtigung der Betroffenen","Communication to the data subject"],["Art. 35","Datenschutz-Folgenabschätzung","Data protection impact assessment"],["Art. 37","Datenschutzbeauftragte","Data protection officer"],["Art. 44","Übermittlung in Drittländer","Transfers to third countries"]]},
  {law:"EU AI Act",en:"EU AI Act",refs:[["Art. 4","KI-Kompetenz","AI literacy"],["Art. 5","Verbotene Praktiken","Prohibited practices"],["Art. 6","Einstufung als Hochrisiko","Classification as high-risk"],["Art. 9","Risikomanagement","Risk management"],["Art. 12","Aufzeichnungspflichten","Record-keeping"],["Art. 13","Transparenz für Betreiber","Transparency for deployers"],["Art. 14","Menschliche Aufsicht","Human oversight"],["Art. 26","Pflichten der Betreiber","Obligations of deployers"],["Art. 27","Grundrechte-Folgenabschätzung","Fundamental rights impact assessment"],["Art. 50","Transparenzpflichten","Transparency obligations"],["Art. 73","Meldung schwerwiegender Vorfälle","Reporting of serious incidents"]]},
  {law:"ISO/IEC 42001",en:"ISO/IEC 42001",refs:[["Kap. 5","Führung und KI-Politik","Leadership and AI policy"],["Kap. 6","Planung, Risiken","Planning, risks"],["Kap. 7","Unterstützung, Kompetenz","Support, competence"],["Kap. 8","Betrieb","Operation"],["Kap. 9","Bewertung der Leistung","Performance evaluation"],["A.2","KI-Richtlinien","Policies related to AI"],["A.3","Interne Organisation","Internal organization"],["A.5","Folgen abschätzen","Assessing impacts"],["A.6","Lebenszyklus von KI-Systemen","AI system life cycle"],["A.7","Daten für KI-Systeme","Data for AI systems"],["A.8","Informationen für Beteiligte","Information for interested parties"],["A.9","Nutzung von KI-Systemen","Use of AI systems"],["A.10","Dritte und Kunden","Third parties and customers"]]},
  {law:"ISO/IEC 27001",en:"ISO/IEC 27001",refs:[["A.5","Organisatorische Maßnahmen","Organizational controls"],["A.6","Personelle Maßnahmen","People controls"],["A.7","Physische Maßnahmen","Physical controls"],["A.8","Technologische Maßnahmen","Technological controls"]]},
  {law:"NIS2",en:"NIS2",refs:[["Art. 20","Verantwortung der Leitung","Governance"],["Art. 21","Risikomanagement-Maßnahmen","Risk-management measures"],["Art. 23","Meldepflichten","Reporting obligations"]]},
  {law:"BDSG",en:"BDSG",refs:[["§ 26","Beschäftigtendaten","Employee data"],["§ 38","Datenschutzbeauftragte","Data protection officer"]]},
  {law:"GoBD",en:"GoBD",refs:[]},
  {law:"HGB",en:"HGB",refs:[["§ 257","Aufbewahrung von Unterlagen","Retention of records"]]}];
function normRefs(a){
  const seen=new Set();
  return (Array.isArray(a)?a:[]).map(r=>typeof r==="string"?{law:r.trim().slice(0,60),ref:""}:{law:str(r&&(r.law||r.regelwerk)).trim().slice(0,60),ref:str(r&&(r.ref||r.stelle||r.artikel)).trim().slice(0,60)})
    .filter(r=>r.law&&!seen.has(normKey(r.law+" "+r.ref))&&seen.add(normKey(r.law+" "+r.ref))).slice(0,20);
}
const refLabel=r=>(r.law+(r.ref?" "+r.ref:"")).trim();
/* all compliance references of the standards a set of rules came from, without duplicates */
const refsText=refs=>refs.map(refLabel).join("; ");
function refsOfRules(items){const out=[];items.forEach(it=>(it.refs||[]).forEach(r=>out.push(r)));return normRefs(out);}
const standardsToJson=list=>JSON.stringify({standards:list.map(s=>Object.assign({id:s.id,art:s.kind,titel:s.title,wann:s.when},s.toolId?{tool:s.toolId}:{},s.flowId?{ablauf:s.flowId}:{},
  s.keywords.length?{stichworte:s.keywords}:{},(s.refs||[]).length?{verweise:s.refs.map(r=>({regelwerk:r.law,stelle:r.ref}))}:{},
  s.owner?{verantwortlich:s.owner}:{},(s.version||1)>1?{version:s.version}:{},s.validFrom?{gueltig_ab:s.validFrom}:{},s.review?{naechste_pruefung:s.review}:{},s.status&&s.status!=="gueltig"?{status:s.status}:{},s.packStamp?{paket_stand:s.packStamp}:{},{regeln:s.rules.map(r=>Object.assign({text:r.text,pflicht:r.required},r.check?{pruefung:checkToJson(r.check)}:{}))})),
  hinweis:"Wird in Rosetta unter Standards gepflegt. Pflicht-Regeln gelten für Menschen und die KI."},null,2)+"\n";
/* ---- Abdeckung: which duties of a regulation have rules, a workflow and evidence. A duty counts as covered when a standard
   with at least one mandatory rule refers to one of its places. COVERAGE lists the duties in plain words (most common ones for
   small and medium companies, not the whole law); a regulation without such a list falls back to the places in REF_LAWS.
   The view says what is on file in Rosetta. It is no legal advice and no confirmation of compliance. ---- */
const COVERAGE={DSGVO:{pack:"dsgvo",duties:[
  {id:"grundsaetze",refs:["Art. 5","Art. 6"],de:"Daten nur mit Zweck und Rechtsgrundlage verarbeiten",en:"Process data only with a purpose and a legal basis"},
  {id:"einwilligung",refs:["Art. 7"],de:"Einwilligungen nachweisen, Widerruf möglich machen",en:"Be able to prove consent and make withdrawal possible"},
  {id:"anfragen",refs:["Art. 12"],de:"Anfragen von Betroffenen innerhalb eines Monats beantworten",en:"Answer requests from data subjects within one month"},
  {id:"information",refs:["Art. 13","Art. 14"],de:"Betroffene informieren (Datenschutzhinweis)",en:"Inform data subjects (privacy notice)"},
  {id:"auskunft",refs:["Art. 15"],de:"Auskunft geben, welche Daten gespeichert sind",en:"Tell people which data is stored about them"},
  {id:"berichtigung",refs:["Art. 16","Art. 18","Art. 20"],de:"Daten berichtigen, einschränken oder herausgeben",en:"Correct, restrict or hand over data"},
  {id:"loeschung",refs:["Art. 17"],de:"Daten auf Verlangen löschen",en:"Erase data on request"},
  {id:"widerspruch",refs:["Art. 21"],de:"Widerspruch beachten, z. B. gegen Werbung",en:"Respect objections, e.g. to advertising"},
  {id:"zustaendigkeit",refs:["Art. 24","Art. 37"],de:"Zuständigkeit klären, Datenschutzbeauftragte prüfen",en:"Clarify responsibility, check the need for a data protection officer"},
  {id:"voreinstellungen",refs:["Art. 25"],de:"Datensparsame Voreinstellungen",en:"Data-saving default settings"},
  {id:"dienstleister",refs:["Art. 28"],de:"Dienstleister nur mit AV-Vertrag",en:"Service providers only with a data processing agreement"},
  {id:"verzeichnis",refs:["Art. 30"],de:"Verzeichnis der Verarbeitungen führen",en:"Keep the records of processing activities"},
  {id:"sicherheit",refs:["Art. 32"],de:"Daten schützen (Zugriff, Verschlüsselung)",en:"Protect data (access, encryption)"},
  {id:"panne",refs:["Art. 33","Art. 34"],de:"Datenpannen melden und dokumentieren",en:"Report and document data breaches"},
  {id:"folgenabschaetzung",refs:["Art. 35"],de:"Folgenabschätzung bei hohem Risiko",en:"Impact assessment when the risk is high"},
  {id:"drittland",refs:["Art. 44"],de:"Daten außerhalb der EU nur mit Garantien",en:"Data outside the EU only with safeguards"}]},
  /* EU AI Act for companies that use AI (deployers). Status December 2026, after the Digital Omnibus: Art. 4, 5 and 50 apply,
     the high-risk duties for Annex III from 2 December 2027. */
  "EU AI Act":{pack:"aiact",duties:[
  {id:"kompetenz",refs:["Art. 4"],de:"Für KI-Kompetenz sorgen: wer KI nutzt, wird geschult",en:"Ensure AI literacy: everyone who uses AI is trained"},
  {id:"verbote",refs:["Art. 5"],de:"Keine verbotenen KI-Praktiken einsetzen",en:"Do not use prohibited AI practices"},
  {id:"register",refs:["Art. 6"],de:"KI-Systeme erfassen und Risiko einordnen (KI-Register)",en:"Record AI systems and classify their risk (AI register)"},
  {id:"anleitung",refs:["Art. 13","Art. 26"],de:"Hochrisiko-KI nach Gebrauchsanweisung einsetzen, Protokolle aufbewahren, Beschäftigte und Betroffene informieren (ab 2. Dezember 2027)",en:"Use high-risk AI according to the instructions for use, keep its logs, inform staff and affected people (from 2 December 2027)"},
  {id:"aufsicht",refs:["Art. 14"],de:"Menschliche Aufsicht bei Hochrisiko-KI (ab 2. Dezember 2027)",en:"Human oversight of high-risk AI (from 2 December 2027)"},
  {id:"grundrechte",refs:["Art. 27"],de:"Grundrechte-Folgenabschätzung, wo vorgeschrieben (ab 2. Dezember 2027)",en:"Fundamental rights impact assessment where required (from 2 December 2027)"},
  {id:"kennzeichnung",refs:["Art. 50"],de:"KI-Inhalte und Deepfakes kennzeichnen, über Kontakt mit einer KI informieren",en:"Label AI content and deepfakes, tell people when they deal with an AI"},
  {id:"vorfall",refs:["Art. 73"],de:"Schwerwiegende Vorfälle melden",en:"Report serious incidents"}]}};
/* ---- KI-Register: every run of the workflow "pk-aiact-register" leaves a note ("Label: value" per line). The register lists
   the latest note per AI system; nothing else is stored and nothing leaves the device. Labels are read in German and English. ---- */
const AI_REGISTER_FLOW="pk-aiact-register";
const AI_REGISTER_COLS=[["name","KI-System","AI system"],["provider","Anbieter","Provider"],["purpose","Wofür","Purpose"],["users","Genutzt von","Used by"],["area","Einsatzbereich","Area of use"],
  ["data","Art der Daten","Type of data"],["risk","Risikoklasse","Risk class"],["prohibited","Verbotene Praktik","Prohibited practice"],["status","Status","Status"],["owner","Verantwortlich","Responsible"]];
function aiRegister(st){
  const label={};AI_REGISTER_COLS.forEach(([k,de,en])=>{label[normKey(de)]=k;label[normKey(en)]=k;});
  const latest=new Map();
  (st.notes||[]).forEach((n,i)=>{if(n.flowId!==AI_REGISTER_FLOW)return;
    const row={id:n.id,date:n.date,order:i};
    str(n.text).split("\n").forEach(l=>{const m=/^([^:]{1,60}):\s*(.*)$/.exec(l.trim());const k=m&&label[normKey(m[1])];if(k&&!(k in row))row[k]=m[2].trim();});
    if(!row.name)return;const key=normKey(row.name),was=latest.get(key);
    if(!was||row.date>was.date||(row.date===was.date&&row.order>was.order))latest.set(key,row);});
  return [...latest.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
/* high-risk or unclear entries need a look; "no longer in use" does not */
const aiRegisterAttention=r=>!/^(nicht mehr|no longer)/i.test(str(r.status))&&/^(hochrisiko|high-risk|unklar|unclear)/i.test(str(r.risk));
const lawOf=name=>{const k=normKey(name);return k?REF_LAWS.find(x=>normKey(x.law)===k||normKey(x.en)===k)||null:null;};
/* "Art. 30 Abs. 1" and "Artikel 30" hit the place "Art. 30"; "Art. 3" does not */
const refNorm=r=>str(r).trim().toLowerCase().replace(/\s+/g," ").replace(/^art(ikel|icle|\.)?\s*(?=\d)/,"art. ");
function refHits(ref,place){const a=refNorm(ref),b=refNorm(place);return !!b&&(a===b||(a.startsWith(b)&&!/[0-9a-z]/.test(a.charAt(b.length))));}
const coverLaws=()=>REF_LAWS.filter(x=>COVERAGE[x.law]||x.refs.length);
/* entries: lines of the approval log (runs note the references they served in daten.verweise) */
function coverage(st,lawName,entries){
  const cat=lawOf(lawName);if(!cat)return null;
  const names=[cat.law,cat.en],keys=names.map(normKey),cov=COVERAGE[cat.law]||null;
  const duties=cov?cov.duties:cat.refs.map(([r,de,en])=>({id:r,refs:[r],de,en}));
  const stds=(st.standards||[]).filter(stdActive).filter(s=>(s.refs||[]).some(r=>keys.includes(normKey(r.law))));
  const runs=(entries||[]).filter(e=>e&&(e.art==="lauf"||e.art==="lauf-ohne-klick")&&e.daten&&Array.isArray(e.daten.verweise));
  const labelHits=(label,place)=>names.some(n=>{const l=str(label).trim();return l.toLowerCase().startsWith(n.toLowerCase()+" ")&&refHits(l.slice(n.length+1),place);});
  const rows=duties.map(d=>{
    const ss=stds.filter(s=>s.rules.some(r=>r.required)&&s.refs.some(r=>keys.includes(normKey(r.law))&&d.refs.some(p=>refHits(r.ref,p))));
    const flows=[];ss.forEach(s=>{const f=s.flowId&&(st.flows||[]).find(x=>x.id===s.flowId&&x.status!=="entwurf");if(f&&!flows.includes(f))flows.push(f);});
    const must=ss.flatMap(s=>s.rules.filter(r=>r.required));
    const ev=runs.filter(e=>e.daten.verweise.some(l=>d.refs.some(p=>labelHits(l,p))));
    return {id:d.id,refs:d.refs,de:d.de,en:d.en,state:!ss.length?"offen":flows.length?"ablauf":"regeln",standards:ss,flows,rules:must.length,checked:must.filter(r=>r.check).length,
      proofs:ev.length,last:ev.length?ev.map(e=>str(e.zeit)).sort().pop():""};});
  return {law:cat.law,en:cat.en,catalog:!!cov,pack:cov?cov.pack:"",rows,total:rows.length,covered:rows.filter(r=>r.state!=="offen").length,
    withFlow:rows.filter(r=>r.state==="ablauf").length,withProof:rows.filter(r=>r.proofs).length};
}
/* all standards that apply, including the rules stored at the tools */
function allStandards(st){
  const own=(st.standards||[]).slice();
  (st.tools||[]).forEach(t=>{if((t.rules||[]).length)own.push({id:"tool:"+t.id,kind:"tool",title:t.name,when:"Immer bei "+t.name,toolId:t.id,flowId:"",keywords:[],rules:t.rules.map(r=>({text:r.text,required:!!r.required,check:r.check||null})),refs:[],fromTool:true});});
  return own;
}
/* the mandatory rules of a flow: from standards assigned to the flow and, in a guided run (tools=true), from every
   tool the flow opens or checks. Deterministic: only explicit assignments count, never a guess by words. */
function flowRules(st,f,tools){
  const ids=new Set();if(tools)f.steps.forEach(s=>{[s.kind==="oeffnen"?s.toolId:"",s.kind==="pruefen"?s.toolRules:""].forEach(id=>{const t=id&&(st.tools||[]).find(x=>x.id===id||normKey(x.name)===normKey(id));if(t)ids.add(t.id);});});
  const seen=new Set(),out=[];
  allStandards(st).filter(stdActive).forEach(s=>{if(!((s.flowId&&s.flowId===f.id)||(s.toolId&&ids.has(s.toolId))))return;
    s.rules.forEach(r=>{if(!r.required)return;const k=normKey(r.text);if(seen.has(k))return;seen.add(k);out.push({text:r.text,source:s.title,check:r.check||null,refs:s.refs||[],sid:s.id,ver:s.fromTool?0:s.version||1,team:!!s.team});});});
  return out;
}
/* short fingerprint of a set of rules: the approval log notes which state of the rules a run was checked against */
const ruleStamp=rules=>rules.length?sha256hex(JSON.stringify(rules.map(r=>[r.text,r.required!==false,r.check||null]))).slice(0,12):"";
/* which standards matter for an action: by tool, by flow, by words of the task */
function standardsFor(st,ctx){
  ctx=ctx||{};const text=normKey(ctx.text||""),ids=new Set(ctx.ids||[]);
  return allStandards(st).filter(stdActive).filter(s=>ids.has(s.id)||(ctx.toolId&&s.toolId===ctx.toolId)||(ctx.flowId&&s.flowId===ctx.flowId)||
    (text&&(s.keywords.some(k=>text.includes(normKey(k)))||(s.kind!=="tool"&&normKey(s.title).length>3&&text.includes(normKey(s.title))))));
}
const toolByHost=(st,u)=>{const h=siteOf(u).replace(/^www\./,"");if(!h)return null;return (st.tools||[]).find(t=>{const th=siteOf(t.web||"").replace(/^www\./,"");return th&&(h===th||h.endsWith("."+th)||th.endsWith("."+h));})||null;};
function standardsText(st){
  const l=allStandards(st).filter(stdActive);if(!l.length)return "(noch keine Standards hinterlegt)";
  return l.map(s=>`- ${STD_KINDS[s.kind]} „${s.title}“ (id ${s.id}${s.fromTool?"":", Version "+(s.version||1)})${s.when?" – gilt: "+s.when:""}${s.toolId&&toolById(s.toolId)?" – Tool "+toolById(s.toolId).name:""}${s.flowId&&flowById(s.flowId)?" – Ablauf "+flowById(s.flowId).title:""}`+((s.refs||[]).length?`\n    Dient: ${refsText(s.refs)}`:"")+"\n"+s.rules.map(r=>`    ${r.required?"[PFLICHT]":"[Empfehlung]"} ${r.text}`).join("\n")).join("\n");
}


/* ===== Pseudonymisierung: vor jedem Versand an eine Cloud-KI ersetzt Rosetta auf dem Gerät sensible Angaben durch
   Platzhalter ([NAME_1], [EMAIL_1] …) und setzt die echten Werte erst in der Antwort lokal wieder ein. Die Zuordnung
   bleibt nur im Speicher. Was geschützt wird, legt die Person je Kategorie fest (Einstellungen > KI-Modelle).
   Immer geschützt: Schutzliste und gewählte Vorlagen-Variablen. Gleiche Regeln im MCP-Server (mcp/rosetta_mcp.py). ===== */
const PSEUDO_CATS={
  meine:["Meine Angaben",true,"Dein Name, Telefon, E-Mail aus „Meine Angaben“"],
  namen:["Vor- und Nachnamen",true,"z. B. „Anna Weber“; danach auch „Weber“ allein"],
  anrede:["Namen nach Anrede",true,"Herr, Frau, Dr., Prof."],
  email:["E-Mail-Adressen",true,""],
  tel:["Telefonnummern",true,""],
  iban:["IBAN, Konto- und Kartennummern",true,""],
  adresse:["Adressen",true,"Straße mit Hausnummer, PLZ mit Ort"],
  datum:["Geburtsdaten und Datumsangaben",false,"z. B. 12.03.1985"],
  betrag:["Geldbeträge",false,"z. B. 4.500 €"],
  nummer:["Kunden-, Vertrags- und Steuernummern",false,"Zahlen ab 6 Stellen"],
  sensibel:["Sensible Inhalte",false,"Ganzer Satz, wenn ein sensibles Stichwort vorkommt (Gesundheit, Gehalt …)"]};
const PSEUDO_SENSITIVE=["krank","krankheit","krankmeldung","diagnose","therapie","attest","arzt","ärztin","klinik","behinderung","schwanger","psychisch","gesundheit",
  "gehalt","lohn","kündigung","abmahnung","schulden","pfändung","vorstrafe","religion","konfession","gewerkschaft","sexuell","ethnisch","politisch"];
const PSEUDO_VAR_AUTO=/name|kunde|firma|kontakt|ansprech|e-?mail|mail|telefon|handy|mobil|adresse|straße|strasse|ort|plz|iban|konto|geburt|person|mitarbeit|bewerber|rufnummer|partner|teilnehm|empf/i;
const PSEUDO_FIRST=("anna maria lena laura julia sarah sara lisa lea leonie hannah hanna sophie sophia emma mia marie lara katharina christina kristina jana nina "+
  "sandra sabine petra andrea claudia susanne stefanie stephanie nicole melanie jessica jennifer daniela kerstin karin monika ursula renate brigitte birgit heike "+
  "silke anja tanja katrin kathrin carina corinna simone martina barbara elisabeth helga gabriele ingrid inge christine angelika manuela michaela nadine vanessa "+
  "jasmin miriam theresa franziska johanna charlotte clara klara amelie emily emilia mila ella luisa louisa alina celina carla paula greta frieda ida ronja nele "+
  "pia selin elif ayse fatma zeynep merve olga natalia natalie irina svetlana ewa agnieszka lucia giulia chiara elena ana "+
  "peter thomas michael andreas stefan stephan markus marcus martin klaus jürgen juergen frank uwe wolfgang dieter hans werner manfred bernd ralf rolf holger jörg "+
  "joerg matthias christian daniel tobias florian sebastian alexander maximilian max lukas lucas leon paul jonas felix finn elias noah luca julian tim jan niklas "+
  "nils moritz philipp philip david simon fabian kevin dennis marcel patrick sven dirk heiko oliver torsten thorsten carsten karsten kai olaf rainer harald "+
  "günter guenter gerhard horst helmut heinz karl kurt otto fritz walter georg johannes jens lars mario marco benjamin dominik jonathan henry anton emil ben "+
  "mehmet ahmet ali mustafa murat hasan hüseyin ivan dmitri sergej piotr tomasz adam marek luca giuseppe antonio carlos juan josé jose pedro john james robert "+
  "william richard joseph charles george mary patricia linda elizabeth susan jennifer").split(" ");
const PSEUDO_TOKEN=/\[[A-ZÄÖÜ][A-ZÄÖÜ0-9]{1,23}_\d+\]/g;
function pseudoCats(a){const c=(a&&a.cats)||{};return Object.fromEntries(Object.keys(PSEUDO_CATS).map(k=>[k,typeof c[k]==="boolean"?c[k]:PSEUDO_CATS[k][1]]));}
const pseudoKind=label=>(str(label).toUpperCase().replace(/Ä/g,"AE").replace(/Ö/g,"OE").replace(/Ü/g,"UE").replace(/ß/g,"SS").replace(/[^A-Z0-9]/g,"").slice(0,20))||"FELD";
/* cfg: Array of terms (old form) or {terms, cats, fields:[{label,value}], sensitive:[words]} */
function makePseudo(cfg){
  cfg=Array.isArray(cfg)?{terms:cfg}:(cfg||{});
  const on=Object.assign(Object.fromEntries(Object.keys(PSEUDO_CATS).map(k=>[k,PSEUDO_CATS[k][1]])),cfg.cats||{});
  const fwd=new Map(),rev=new Map(),count={};
  const esc_=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const words=list=>{list=[...new Set(list.map(t=>str(t).trim()).filter(t=>t.length>=3))].sort((a,b)=>b.length-a.length);
    return list.length?new RegExp("(?<![\\p{L}\\d])("+list.map(esc_).join("|")+")(?![\\p{L}\\d])","giu"):null;};
  const termRe=words(cfg.terms||[]);
  const fieldRes=(cfg.fields||[]).filter(f=>str(f.value).trim().length>=2).map(f=>({kind:pseudoKind(f.label),re:words([f.value])})).filter(f=>f.re);
  const sensRe=on.sensibel?words(cfg.sensitive&&cfg.sensitive.length?cfg.sensitive:PSEUDO_SENSITIVE):null;
  const firstRe=new RegExp("(?<![\\p{L}])((?:"+PSEUDO_FIRST.map(esc_).join("|")+")(?:[- ]\\p{Lu}\\p{Ll}+)?)\\s+(\\p{Lu}[\\p{Ll}ß]+(?:-\\p{Lu}[\\p{Ll}ß]+)?)(?![\\p{L}])","giu");
  const tok=(kind,v)=>{const key=kind+"\u0000"+v.toLowerCase();if(fwd.has(key))return fwd.get(key);count[kind]=(count[kind]||0)+1;const t=`[${kind}_${count[kind]}]`;fwd.set(key,t);rev.set(t,v);return t;};
  const digits=s=>s.replace(/\D/g,"").length;
  const surnames=new Set();
  function mask(text){
    let s=str(text);if(!s)return s;
    if(termRe)s=s.replace(termRe,m=>tok("SCHUTZ",m));
    fieldRes.forEach(f=>{s=s.replace(f.re,m=>tok(f.kind,m));});
    if(sensRe)s=s.split(/(?<=[.!?\n])/).map(x=>{sensRe.lastIndex=0;if(!sensRe.test(x))return x;const t=x.match(/^(\s*)([\s\S]*?)(\s*)$/);return t[1]+tok("SENSIBEL",t[2])+t[3];}).join("");
    if(on.email)s=s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,m=>tok("EMAIL",m));
    if(on.iban){s=s.replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g,m=>tok("IBAN",m));
      s=s.replace(/\b(?:\d{4}[ -]?){3}\d{1,7}\b/g,m=>digits(m)>=13&&digits(m)<=19?tok("KONTO",m):m);
      s=s.replace(/\b(Konto(?:nummer|nr\.?)?|Kto\.?(?:-?Nr\.?)?)(\s*:?\s*)(\d[\d ]{4,14}\d)/gi,(m,a,b,n)=>a+b+tok("KONTO",n));}
    if(on.adresse){s=s.replace(/(?<![\p{L}])\p{Lu}[\p{L}ß.-]*?(?:straße|strasse|str\.|weg|gasse|allee|platz|ring|damm|ufer|chaussee|steig|pfad)\s+\d{1,4}\s?[a-zA-Z]?(?![\p{L}\d])/gu,m=>tok("ADRESSE",m));
      s=s.replace(/(?<![\p{L}])(?:Am|An der|Im|In der|Auf der|Zum|Zur)\s+\p{Lu}\p{Ll}+\s+\d{1,4}[a-z]?(?![\p{L}\d])/gu,m=>tok("ADRESSE",m));
      s=s.replace(/(?<![\d\p{L}])\d{5}\s+\p{Lu}[\p{L}-]+(?:\s(?:am|an der|im|in der)\s\p{Lu}[\p{L}-]+)?/gu,m=>tok("ADRESSE",m));}
    if(on.datum){s=s.replace(/(?<![\d.])\d{1,2}\.\s?\d{1,2}\.\s?(?:19|20)?\d{2}(?!\d)/g,m=>tok("DATUM",m));
      s=s.replace(/(?<![\d])\d{1,2}\.\s(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s\d{4}/g,m=>tok("DATUM",m));}
    if(on.tel)s=s.replace(/(?:\+|\b00|\b0)\d[\d \/().-]{5,}\d/g,m=>digits(m)>=7&&!/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(m.trim())?tok("TEL",m):m);
    if(on.betrag)s=s.replace(/(?:€|EUR)\s?\d[\d.,]*\d|\d[\d.]*(?:,\d{1,2})?\s?(?:€|EUR\b|Euro\b|Tsd\.? ?€)/g,m=>tok("BETRAG",m));
    if(on.nummer)s=s.replace(/(?<![\p{L}\d_\[])(?:[A-Z]{1,5}-?)?\d[\d\/-]{4,}\d(?![\d\]])/gu,m=>digits(m)>=6?tok("NUMMER",m):m);
    if(on.namen)s=s.replace(firstRe,(m,f,l)=>{if(/^(Herr|Frau|Dr|Prof)/i.test(l))return m;surnames.add(l);return tok("NAME",m);});
    if(on.anrede)s=s.replace(/\b(Herrn?|Frau|Hr\.|Fr\.|Dr\.|Prof\.)(\s+)((?:Dr\.\s+)?\p{Lu}[\p{Ll}ß]+(?:[- ]\p{Lu}[\p{Ll}ß]+)?)/gu,(m,a,sp,n)=>{surnames.add(n.replace(/^Dr\.\s+/,"").split(/[ ]/).pop());return a+sp+tok("NAME",n);});
    if(on.namen&&surnames.size){const re=new RegExp("(?<![\\p{L}\\[])("+[...surnames].filter(x=>x.length>=3).map(esc_).join("|")+")(?![\\p{L}])","gu");s=s.replace(re,m=>tok("NAME",m));}
    return s;
  }
  const unmask=text=>str(text).replace(PSEUDO_TOKEN,m=>rev.has(m)?rev.get(m):m);
  const deep=(v,fn)=>typeof v==="string"?fn(v):Array.isArray(v)?v.map(x=>deep(x,fn)):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,deep(x,fn)])):v;
  return {mask,unmask,maskDeep:v=>deep(v,mask),unmaskDeep:v=>deep(v,unmask),size:()=>rev.size};
}
/* the protected terms: own list plus own details (name, phone, e-mail) if that category is on */
function pseudoTerms(st){const a=st.prefs.ai||{};return (a.protect||[]).concat(pseudoCats(a).meine?((st.prefs&&st.prefs.me)||[]).map(x=>str(x.value)).filter(v=>v&&v.length<80):[]);}
/* all variables used in templates and flows; protected ones: chosen list, or names that look personal */
function pseudoAllVars(st){const m=new Map();
  (st.templates||[]).forEach(p=>{try{fieldsOf(protect(p.subject,!!p.codeFields),protect(p.text,!!p.codeFields)).forEach(f=>{if(!f.auto&&!m.has(f.key))m.set(f.key,f.name||f.key);});}catch(e){}});
  (st.flows||[]).forEach(f=>(f.fields||[]).forEach(d=>{const k=normKey(d.name);if(k&&!m.has(k))m.set(k,d.name);}));
  return [...m.entries()].map(([key,name])=>({key,name})).sort((a,b)=>a.name.localeCompare(b.name,"de"));}
function pseudoVarOn(st,key,name){const a=st.prefs.ai||{};return Array.isArray(a.vars)?a.vars.includes(key):PSEUDO_VAR_AUTO.test(name||key);}
/* everything a pseudonymizer needs; vals = current field values {key:value} with field list [{key,name|label}] */
function pseudoFor(st,vals,fields){const a=st.prefs.ai||{};
  const fl=(fields||[]).filter(f=>vals&&str(vals[f.key]).trim()&&pseudoVarOn(st,f.key,f.name||f.label)).map(f=>({label:f.name||f.label||f.key,value:str(vals[f.key])}));
  return makePseudo({terms:pseudoTerms(st),cats:pseudoCats(a),fields:fl,sensitive:a.sensitive||[]});}

/* ===== Inventar: Steckbrief je Tool, Lücken, Nutzung, KI-Register aus den Steckbriefen =====
   The profile ("steckbrief") is an optional part of the tool file; older versions ignore it. Rosetta collects and shows,
   people classify. Nothing is counted per person, and team numbers only appear when at least INV_MIN_PEOPLE contribute. */
const INV_MIN_PEOPLE=5,INV_DAYS=90;
const PROFILE_OPTS={
  kind:{tool:["Tool","Tool"],ki:["KI-System","AI system"],kifunktion:["Tool mit KI-Funktion","Tool with an AI feature"]},
  data:{personenbezogen:["Personenbezogene Daten","Personal data"],besondere:["Besondere Kategorien (z. B. Gesundheit)","Special categories (e.g. health)"],geheimnis:["Geschäftsgeheimnisse","Trade secrets"],intern:["Interne Daten","Internal data"],oeffentlich:["Öffentliche Daten","Public data"]},
  protection:{normal:["Normal","Normal"],hoch:["Hoch","High"],sehrhoch:["Sehr hoch","Very high"]},
  dpa:{liegtvor:["Vertrag liegt vor","Agreement in place"],fehlt:["Vertrag fehlt","Agreement missing"],nichtnoetig:["Nicht nötig","Not needed"]},
  aiRisk:{minimal:["Minimales Risiko","Minimal risk"],transparenz:["Transparenzpflicht","Transparency duty"],hoch:["Hochrisiko","High-risk"],unklar:["Unklar: Fachperson fragen","Unclear: ask an expert"]},
  status:{pruefung:["In Prüfung","Under review"],zugelassen:["Zugelassen","Approved"],eingeschraenkt:["Eingeschränkt","Restricted"],nichterlaubt:["Nicht erlaubt","Not allowed"]}
};
const profLabel=(field,key)=>{const o=PROFILE_OPTS[field]&&PROFILE_OPTS[field][key];return o?o[isEn()?1:0]:"";};
const isoDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))?str(v):"";
function normProfile(p){
  p=p&&typeof p==="object"?p:{};const pick=(field,v)=>PROFILE_OPTS[field][str(v)]?str(v):"";
  const list=v=>normKeywords(Array.isArray(v)?v:str(v).split(/[,;]/)).map(x=>x.slice(0,60)).slice(0,12);
  const kind=pick("kind",p.kind||p.art);
  return {kind:kind==="tool"?"":kind,aiName:str(p.aiName||p.ki_funktion).trim().slice(0,80),provider:str(p.provider||p.anbieter).trim().slice(0,120),location:str(p.location||p.speicherort).trim().slice(0,120),
    areas:list(p.areas||p.bereiche),data:Object.keys(PROFILE_OPTS.data).filter(k=>(Array.isArray(p.data)?p.data:Array.isArray(p.datenarten)?p.datenarten:[]).map(str).includes(k)),
    protection:pick("protection",p.protection||p.schutzbedarf),dpa:pick("dpa",p.dpa||p.auftragsverarbeitung),aiRisk:pick("aiRisk",p.aiRisk||p.ki_risikoklasse),status:pick("status",p.status),
    review:isoDay(p.review||p.naechste_pruefung),at:isoDay(p.at||p.stand)};
}
const profileEmpty=p=>!p||!(p.kind||p.aiName||p.provider||p.location||p.areas.length||p.data.length||p.protection||p.dpa||p.aiRisk||p.status||p.review);
const profileIsAi=p=>!!p&&(p.kind==="ki"||p.kind==="kifunktion");
function profileToJson(p){
  if(profileEmpty(p))return null;const o={art:p.kind||"tool"};
  if(p.aiName)o.ki_funktion=p.aiName;if(p.provider)o.anbieter=p.provider;if(p.location)o.speicherort=p.location;if(p.areas.length)o.bereiche=p.areas;if(p.data.length)o.datenarten=p.data;
  if(p.protection)o.schutzbedarf=p.protection;if(p.dpa)o.auftragsverarbeitung=p.dpa;if(p.aiRisk)o.ki_risikoklasse=p.aiRisk;if(p.status)o.status=p.status;if(p.review)o.naechste_pruefung=p.review;if(p.at)o.stand=p.at;
  return o;
}
/* what a profile says, as one comparable line (changes go to the approval log without free text) */
const profileStamp=p=>profileEmpty(p)?"":JSON.stringify(Object.assign({},profileToJson(p),{stand:undefined}));
function toolRuleCount(st,t){
  const own=t.rules||[],std=(st.standards||[]).filter(s=>s.toolId===t.id).flatMap(s=>s.rules||[]);
  return {rules:own.length+std.length,must:own.concat(std).filter(r=>r.required).length};
}
const INV_GAPS={
  regel:["Hoher Schutzbedarf, aber keine Regel","High protection need but no rule"],
  avv:["Personenbezogene Daten ohne Vertrag zur Auftragsverarbeitung","Personal data without a data processing agreement"],
  register:["KI ohne Risikoklasse im KI-Register","AI without a risk class in the AI register"],
  verantwortlich:["Keine verantwortliche Person","No responsible person"],
  pruefung:["Nächste Prüfung ist überfällig","Next review is overdue"]
};
function toolGaps(st,t,today){
  const p=t.profile||normProfile(null),g=[];
  if((p.protection==="hoch"||p.protection==="sehrhoch")&&!toolRuleCount(st,t).rules)g.push("regel");
  if((p.data.includes("personenbezogen")||p.data.includes("besondere"))&&p.dpa!=="liegtvor"&&p.dpa!=="nichtnoetig")g.push("avv");
  if(profileIsAi(p)&&!p.aiRisk)g.push("register");
  if(!str(t.owner).trim())g.push("verantwortlich");
  if(p.review&&p.review<(today||new Date().toISOString().slice(0,10)))g.push("pruefung");
  return g;
}
/* runs per tool from lines of the approval log (kind "lauf"): a run counts for every tool its workflow uses */
function toolUsage(st,entries,days,now){
  const from=(now||Date.now())-(days||INV_DAYS)*864e5,byFlow=new Map(),use=new Map();
  (st.flows||[]).forEach(f=>byFlow.set(f.id,flowTools(st,f)));
  (entries||[]).forEach(e=>{if(!e||(e.art!=="lauf"&&e.art!=="lauf-ohne-klick")||!e.daten||new Date(e.zeit).getTime()<from)return;
    (byFlow.get(str(e.daten.ablauf))||[]).forEach(id=>use.set(id,(use.get(id)||0)+1));});
  return use;
}
/* team numbers: only summed up, and only when enough people contribute (no performance monitoring) */
function teamUsageSource(chains,own){
  const people=(chains||[]).filter(c=>c&&Array.isArray(c.entries)&&c.entries.length).length;
  if(people>=INV_MIN_PEOPLE)return {team:true,people,entries:chains.flatMap(c=>c.entries)};
  return {team:false,people,entries:own||[]};
}
const NO_AREA="";
function inventory(st,entries,now){
  const use=toolUsage(st,entries,INV_DAYS,now),today=new Date(now||Date.now()).toISOString().slice(0,10);
  const rows=(st.tools||[]).map(t=>{const p=t.profile||normProfile(null),rc=toolRuleCount(st,t);
    return {tool:t,p,rules:rc.rules,must:rc.must,flows:(st.flows||[]).filter(f=>flowTools(st,f).includes(t.id)).length,usage:use.get(t.id)||0,gaps:toolGaps(st,t,today),ai:profileIsAi(p),filled:!profileEmpty(p)};});
  const names=[];rows.forEach(r=>r.p.areas.forEach(a=>{if(!names.some(x=>normKey(x)===normKey(a)))names.push(a);}));names.sort((a,b)=>a.localeCompare(b));
  const areas=names.map(a=>({name:a,rows:rows.filter(r=>r.p.areas.some(x=>normKey(x)===normKey(a)))}));
  const rest=rows.filter(r=>!r.p.areas.length);if(rest.length)areas.push({name:NO_AREA,rows:rest});
  return {rows,areas,maxUsage:Math.max(0,...rows.map(r=>r.usage)),ai:rows.filter(r=>r.ai).length,gaps:rows.reduce((a,r)=>a+r.gaps.length,0),withGaps:rows.filter(r=>r.gaps.length).length,filled:rows.filter(r=>r.filled).length};
}
/* ---- KI-Register: profiles of kind "KI" first; notes of the old workflow stay readable until they are taken over ---- */
const aiRegisterNotes=aiRegister;
const regRiskKey=v=>{v=normKey(v);return /^hoch|^high/.test(v)?"hoch":/^unklar|^unclear/.test(v)?"unklar":/^transparen/.test(v)?"transparenz":/^minimal/.test(v)?"minimal":"";};
const inventoryOn=st=>!(st&&st.prefs&&st.prefs.inventory===false);
function aiRegisterAll(st){
  const notes=aiRegisterNotes(st).map(r=>Object.assign({},r,{src:"notiz",riskKey:regRiskKey(r.risk),gone:/^(nicht mehr|no longer)/i.test(str(r.status))}));
  if(!inventoryOn(st))return notes;
  const rows=(st.tools||[]).filter(t=>profileIsAi(t.profile)).map(t=>{const p=t.profile,name=p.kind==="kifunktion"&&p.aiName?`${p.aiName} (${t.name})`:t.name;
    return {id:"tool:"+t.id,toolId:t.id,src:"steckbrief",name,provider:p.provider,purpose:str(t.purpose),users:p.areas.join("; "),area:"",data:p.data.map(k=>profLabel("data",k)).join("; "),
      risk:profLabel("aiRisk",p.aiRisk),riskKey:p.aiRisk,prohibited:"",status:profLabel("status",p.status),gone:p.status==="nichterlaubt",owner:str(t.owner),date:p.at};});
  const have=new Set();(st.tools||[]).filter(t=>profileIsAi(t.profile)).forEach(t=>{have.add(normKey(t.name));if(t.profile.aiName)have.add(normKey(t.profile.aiName));});
  return rows.concat(notes.filter(n=>!have.has(normKey(n.name)))).sort((a,b)=>a.name.localeCompare(b.name));
}
const regAttention=r=>!r.gone&&(r.riskKey==="hoch"||r.riskKey==="unklar");
/* one note of the old register becomes (part of) a tool profile; the note itself stays where it is */
function registerAdopt(st,row,today){
  const key=normKey(row.name);let t=(st.tools||[]).find(x=>normKey(x.name)===key),made=false;
  if(!t){let id=key||"ki",k=2;while(st.tools.some(x=>x.id===id))id=(key||"ki")+"-"+k++;
    t={id,name:str(row.name).slice(0,80),color:"#888888",web:"",app:"",note:"",pages:[],purpose:"",owner:"",keywords:[],rules:[],profile:normProfile(null)};st.tools.push(t);made=true;}
  const p=normProfile(t.profile),d=normKey(row.data),s=normKey(row.status);
  if(!profileIsAi(p))p.kind=made?"ki":"kifunktion";
  if(!p.provider)p.provider=str(row.provider).slice(0,120);
  if(!p.areas.length&&str(row.users).trim())p.areas=normProfile({areas:row.users}).areas;
  if(!p.data.length){const m=/personen|personal/.test(d)?"personenbezogen":/vertraulich|confidential/.test(d)?"geheimnis":/intern/.test(d)?"intern":/ffentlich|public/.test(d)?"oeffentlich":"";if(m)p.data=[m];}
  if(!p.aiRisk)p.aiRisk=regRiskKey(row.risk);
  if(!p.status)p.status=/^nichtmehr|^nolonger/.test(s)?"nichterlaubt":/^geplant|^planned/.test(s)?"pruefung":/^innutzung|^inuse/.test(s)?"zugelassen":"";
  p.at=today||new Date().toISOString().slice(0,10);t.profile=p;
  if(!t.purpose)t.purpose=str(row.purpose).slice(0,300);if(!t.owner)t.owner=str(row.owner).slice(0,120);
  return {tool:t,made};
}
function inventoryCsv(inv){
  const q=v=>{v=str(v);return /[;"\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;},D=v=>isEn()?v:isoToDe(v);
  const head=[["Tool","Tool"],["Art","Type"],["KI-Funktion","AI feature"],["Wofür","Purpose"],["Anbieter","Provider"],["Speicherort","Storage location"],["Verantwortlich","Responsible"],["Bereiche","Areas"],["Datenarten","Types of data"],["Schutzbedarf","Protection need"],
    ["Auftragsverarbeitung","Data processing agreement"],["KI-Risikoklasse","AI risk class"],["Status","Status"],["Nächste Prüfung","Next review"],["Regeln","Rules"],["Pflicht-Regeln","Mandatory rules"],["Abläufe","Workflows"],["Lücken","Gaps"],["Stand","As of"]].map(h=>h[isEn()?1:0]);
  return "\ufeff"+[head.join(";")].concat(inv.rows.map(r=>[r.tool.name,profLabel("kind",r.p.kind||"tool"),r.p.aiName,r.tool.purpose,r.p.provider,r.p.location,r.tool.owner,r.p.areas.join(", "),r.p.data.map(k=>profLabel("data",k)).join(", "),
    profLabel("protection",r.p.protection),profLabel("dpa",r.p.dpa),profLabel("aiRisk",r.p.aiRisk),profLabel("status",r.p.status),D(r.p.review),r.rules,r.must,r.flows,r.gaps.map(g=>INV_GAPS[g][isEn()?1:0]).join(", "),D(r.p.at)].map(q).join(";"))).join("\r\n")+"\r\n";
}
