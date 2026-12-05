/* ===== Sprache: Rosetta auf Deutsch oder Englisch =====
   Die Oberfläche ist auf Deutsch geschrieben. Ist Englisch gewählt, übersetzt diese Schicht jeden sichtbaren Text
   (Textknoten und die Attribute placeholder, title, aria-label, alt) über das Wörterbuch ROSETTA_EN.
   Einträge mit {} sind Muster: {} steht für einen beliebigen Teil (Zahl, Name), {s} für eine deutsche Pluralendung
   (wird im Englischen zu "s"), {_} für einen Teil, der im Englischen wegfällt, {1}/{2} für vertauschte Reihenfolge,
   {*} für einen beliebig langen Rest (Meldungen der App mit technischem Zusatz, z. B. "Kopieren fehlgeschlagen: {*}").
   Eigene Inhalte (Titel deiner Abläufe usw.) bleiben, wie du sie geschrieben hast, außer sie stimmen genau mit einem
   Text der Oberfläche überein. Gewählt wird die Sprache beim ersten Start oder unter Speichern und Einstellungen. */
(()=>{
  const APPB=window.__COCKPIT_APP;
  function stored(){
    // 1. Einstellung im Datenordner (App), 2. Browser-Speicher, 3. bestehende Daten = Deutsch, 4. Sprache des Systems
    try{
      const f=APPB&&(APPB.files||[]).find(x=>x.path==="einstellungen/cockpit.json");
      if(f){const c=JSON.parse(f.content);if(c.sprache==="en"||c.sprache==="de")return c.sprache;
        // without a language and before the first setup (no start.json) the system language decides
        if((APPB.files||[]).some(x=>x.path==="einstellungen/start.json"))return "de";}
    }catch(e){}
    try{const l=localStorage.getItem("rosetta-sprache");if(l==="en"||l==="de")return l;}catch(e){}
    try{const s=localStorage.getItem("cockpit-state")||localStorage.getItem("rosetta-state");if(s){const p=JSON.parse(s);if(p&&p.prefs&&p.prefs.lang)return p.prefs.lang;return "de";}}catch(e){}
    return /^de\b/i.test(navigator.language||"de")?"de":"en";
  }
  let lang=stored();
  const DICT=new Map(),PATS=[];
  const esc=s=>s.replace(/[.*+?^$()|[\]\\]/g,"\\$&");
  for(const [de,en] of Object.entries(window.ROSETTA_EN||{})){
    if(!/\{\*?\}/.test(de))DICT.set(de,en);
    else{
      const parts=de.split(/\{\*?\}/);
      const key=parts.reduce((a,b)=>b.length>a.length?b:a,"");
      if(key.trim().length<4)continue; // too generic (e.g. "{} bis {}"), would change people's own texts
      // plural endings ({s}, {_}) are short letter groups and taken greedily, so "Vorlage{}{}" splits "n" from what follows
      const kinds=/\{\d\}/.test(en)?[]:(en.match(/\{(s|_|\*)?\}/g)||[]);
      let src="^"+esc(parts[0]);for(let i=1;i<parts.length;i++)src+=(kinds[i-1]==="{s}"||kinds[i-1]==="{_}"?"([a-zäöü]{0,3})":"([\\s\\S]*?)")+esc(parts[i]);
      PATS.push({re:new RegExp(src+"$"),en,key:key.trim(),len:de.length});
    }
  }
  PATS.sort((a,b)=>b.len-a.len);
  /* texts of the starter packs (area hints, tool groups, …) also appear as UI text, e.g. in the setup questions */
  {const P=window.ROSETTA_PACKS_EN&&window.ROSETTA_PACKS_EN.text;if(P)for(const [de,en] of Object.entries(P))if(!DICT.has(de))DICT.set(de,en);}
  const fill=(en,g)=>{let i=0;return en.replace(/\{(s|_|\*|\d)?\}/g,(m,k)=>{
    if(k==="s"){const v=g[i++]||"";return v&&v!=="uf"?"s":"";}
    if(k==="_"){i++;return "";}
    if(k&&/\d/.test(k))return tr(g[Number(k)-1]||"");
    return tr(g[i++]||"");});};
  // a placeholder stands for a number, a name or a short phrase, never for whole sentences; plural endings are short;
  // only {*} takes a rest of any length (messages of the app with a technical addition)
  const fits=(p,g)=>{const kinds=(p.en.match(/\{(s|_|\*|\d)?\}/g)||[]);
    return g.every((v,i)=>{const k=kinds[i]||"{}";if(k==="{*}")return true;if(k==="{s}"||k==="{_}")return v.length<=3&&!/\s/.test(v);return v.length<=60&&!/[.!?:]\s/.test(v);});};
  const cache=new Map();
  function tr(s){
    if(lang!=="en"||!s)return s;
    const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s);const core=m[2];
    if(!core||!/[A-Za-zÄÖÜäöüß]/.test(core))return s;
    const n=core.replace(/\s+/g," ");
    if(cache.has(n))return m[1]+cache.get(n)+m[3];
    let out=DICT.get(n);
    if(out===undefined){
      for(const p of PATS){if(p.key&&!n.includes(p.key))continue;const g=p.re.exec(n);if(g&&fits(p,g.slice(1))){out=fill(p.en,g.slice(1));break;}}
    }
    if(out===undefined)out=n===core?core:core;
    if(cache.size<20000)cache.set(n,out);
    return m[1]+out+m[3];
  }
  const ATTRS=["placeholder","title","aria-label","alt"];
  const SKIP=new Set(["SCRIPT","STYLE","TEXTAREA","CODE","PRE"]);
  const own=el=>el.closest&&el.closest("[contenteditable],[data-no-i18n]");
  function doNode(n){
    if(n.nodeType===3){const p=n.parentNode;if(!p||SKIP.has(p.nodeName)||own(p))return;const t=tr(n.data);if(t!==n.data)n.data=t;return;}
    if(n.nodeType!==1||own(n))return;
    for(const a of ATTRS){const v=n.getAttribute(a);if(v){const t=tr(v);if(t!==v)n.setAttribute(a,t);}}
    if(SKIP.has(n.nodeName))return;
    if((n.nodeName==="INPUT")&&/^(button|submit)$/i.test(n.type)&&n.value){const t=tr(n.value);if(t!==n.value)n.value=t;}
    const w=document.createTreeWalker(n,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);let c;
    while((c=w.nextNode())){
      if(c.nodeType===3){const p=c.parentNode;if(SKIP.has(p.nodeName)||own(p))continue;const t=tr(c.data);if(t!==c.data)c.data=t;}
      else{if(own(c))continue;for(const a of ATTRS){const v=c.getAttribute(a);if(v){const t=tr(v);if(t!==v)c.setAttribute(a,t);}}}
    }
  }
  let obs=null;
  function start(){
    if(lang!=="en"||obs)return;
    document.documentElement.lang="en";
    doNode(document.body);
    document.title=tr(document.title);
    obs=new MutationObserver(list=>{
      for(const r of list){
        if(r.type==="characterData")doNode(r.target);
        else if(r.type==="attributes"){const v=r.target.getAttribute(r.attributeName);if(v&&!own(r.target)){const t=tr(v);if(t!==v)r.target.setAttribute(r.attributeName,t);}}
        else r.addedNodes.forEach(doNode);
      }
    });
    obs.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
  }
  window.RosettaI18n={
    get lang(){return lang;},
    t:tr,
    // used when the person picks a language; the page reloads so every text is built fresh
    set(l,{reload=true}={}){if(l!=="de"&&l!=="en")return;try{localStorage.setItem("rosetta-sprache",l);}catch(e){}if(l===lang)return;lang=l;
      if(!reload)return;
      const host=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.cockpitApp;
      // in the app the host reloads with fresh files (the choice is saved in einstellungen/cockpit.json first)
      setTimeout(()=>{if(host&&APPB)host.postMessage({type:"reload"});else location.reload();},400);},
    start
  };
  if(document.body)start();else document.addEventListener("DOMContentLoaded",start);
})();
