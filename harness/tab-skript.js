(function(op,a){
var SEL='a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=textbox],[role=switch],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])';
function vis(e){var r=e.getBoundingClientRect();if(r.width<2||r.height<2)return false;var s=getComputedStyle(e);return s.visibility!=="hidden"&&s.display!=="none"&&s.opacity!=="0";}
function lab(e){var t=e.getAttribute("aria-label")||(e.labels&&e.labels[0]&&e.labels[0].innerText)||e.innerText||e.getAttribute("title")||e.getAttribute("placeholder")||e.getAttribute("alt")||e.getAttribute("name")||"";if(!t&&e.querySelector){var i=e.querySelector("img[alt],svg[aria-label]");if(i)t=i.getAttribute("alt")||i.getAttribute("aria-label")||"";}if(!t&&(e.type==="submit"||e.type==="button"))t=e.value||"";return String(t).replace(/\s+/g," ").trim().slice(0,90);}
function get(n){return document.querySelector('[data-rosetta-ai="'+n+'"]');}
function out(o){return JSON.stringify(o);}
var M=document.getElementById("rosetta-ki-rahmen");
if(op==="unmark"){if(M)M.remove();return out({ok:true});}
if(op==="stopped")return out({gestoppt:!!(M&&M.getAttribute("data-stopp"))});
if(a.host&&String(location.host).toLowerCase().replace(/^www\./,"")!==a.host)return out({gewechselt:true,fehler:"Der Tab zeigt inzwischen eine andere Adresse. Bitte tab_lesen erneut aufrufen."});
if(M&&M.getAttribute("data-stopp"))return out({gestoppt:true});
if(!M&&a.mark&&document.documentElement){try{
 M=document.createElement("div");M.id="rosetta-ki-rahmen";
 M.style.cssText="all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;border:4px solid #e8a33d;box-sizing:border-box";
 var R=M.attachShadow?M.attachShadow({mode:"closed"}):M,bar=document.createElement("div"),tx=document.createElement("span"),sb=document.createElement("button");
 bar.style.cssText="position:fixed;top:0;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:6px 12px;background:#e8a33d;color:#1b1b1b;font:600 13px/1.3 system-ui,-apple-system,Segoe UI,sans-serif;border-radius:0 0 10px 10px;pointer-events:auto;white-space:nowrap";
 tx.textContent=a.mark[0];sb.type="button";sb.textContent=a.mark[1];
 sb.style.cssText="font:700 13px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;padding:4px 12px;border:2px solid #1b1b1b;border-radius:8px;background:#fff;color:#1b1b1b;cursor:pointer";
 sb.addEventListener("click",function(ev){ev.preventDefault();ev.stopPropagation();M.setAttribute("data-stopp","1");tx.textContent=a.mark[2];sb.remove();M.style.borderColor="#b42318";bar.style.background="#b42318";bar.style.color="#fff";},true);
 bar.appendChild(tx);bar.appendChild(sb);R.appendChild(bar);document.documentElement.appendChild(M);}catch(x){}}
if(op==="mark")return out({ok:true});
if(op==="read"){var els=[],n=0;document.querySelectorAll("[data-rosetta-ai]").forEach(function(e){e.removeAttribute("data-rosetta-ai");});
 document.querySelectorAll(SEL).forEach(function(e){if(n>=250||!vis(e))return;if(e.closest("[aria-hidden=true]")||e.closest("#rosetta-ki-rahmen"))return;n++;e.setAttribute("data-rosetta-ai",n);
  var tag=e.tagName.toLowerCase(),type=(e.getAttribute("type")||e.getAttribute("role")||"").toLowerCase(),o={n:n,art:tag+(type?":"+type:""),text:lab(e)};
  if(tag==="input"||tag==="textarea"){if(type==="password")o.wert="(Passwortfeld)";else if(e.value)o.wert=String(e.value).slice(0,80);if(type==="checkbox"||type==="radio")o.an=!!e.checked;}
  if(tag==="select")o.optionen=[].slice.call(e.options,0,30).map(function(x){return x.text.trim();});
  if(tag==="a"&&e.href&&!/^javascript:/i.test(e.href))o.ziel=e.href.slice(0,120);
  if(e.form||e.closest("form"))o.formular=true;if(e.disabled)o.gesperrt=true;els.push(o);});
 var txt=(document.body&&document.body.innerText||"");
 /* text a person cannot see (transparent, tiny, pushed off the page, clipped to a dot, same colour as its background) is not handed on */
 var hid=0;try{var all=document.body?document.body.querySelectorAll("*"):[],root=null;
  for(var i=0;i<all.length&&i<6000;i++){var h=all[i];if(root&&root.contains(h))continue;if(h.id==="rosetta-ki-rahmen")continue;
   var cs=getComputedStyle(h);if(!cs.display||cs.display==="none"||cs.visibility==="hidden")continue;
   var r=h.getBoundingClientRect(),pos=cs.position==="absolute"||cs.position==="fixed";
   var gone=parseFloat(cs.opacity)<0.1||parseFloat(cs.fontSize)<3||cs.color==="transparent"||/^rgba\(.*,\s*0\)$/.test(cs.color)
    ||(pos&&(r.right+scrollX<0||r.bottom+scrollY<0))||(cs.overflow!=="visible"&&(r.width<=2||r.height<=2))
    ||(cs.color&&cs.color===cs.backgroundColor&&!/^rgba\(.*,\s*0\)$/.test(cs.backgroundColor)&&cs.backgroundColor!=="transparent"&&!h.children.length);
   if(!gone)continue;var ht=(h.innerText||"").trim();if(ht.length<4)continue;root=h;
   ht.split("\n").forEach(function(l){l=l.trim();if(l.length<4)return;var p=txt.indexOf(l);if(p>=0){txt=txt.slice(0,p)+txt.slice(p+l.length);hid++;}});}}catch(x){}
 txt=txt.replace(/\n{3,}/g,"\n\n");
 return out({titel:document.title,adresse:location.href,versteckt:hid,text:txt.slice(0,14000)+(txt.length>14000?"\n[… Seite gekürzt, tab_scrollen zeigt mehr]":""),elemente:els,scroll:Math.round(scrollY)+"/"+Math.max(0,document.documentElement.scrollHeight-innerHeight)});}
if(op==="info"){var e=get(a.n);if(!e)return out({fehler:"Element nicht gefunden. Bitte tab_lesen erneut aufrufen."});var tag=e.tagName.toLowerCase();
 var ac=(e.getAttribute("autocomplete")||"").toLowerCase(),ty=(e.getAttribute("type")||"").toLowerCase();
 return out({text:lab(e),art:tag,typ:ty,rolle:(e.getAttribute("role")||"").toLowerCase(),ziel:tag==="a"&&e.href&&!e.hasAttribute("download")?String(e.href):"",neu:tag==="a"&&(e.getAttribute("target")||"").toLowerCase()==="_blank",formular:!!(e.form||e.closest("form")),passwort:ty==="password"||/password|one-time-code|cc-/.test(ac)});}
if(op==="click"){var e=get(a.n);if(!e)return out({fehler:"Element nicht gefunden. Bitte tab_lesen erneut aufrufen."});e.scrollIntoView({block:"center"});try{e.focus();}catch(x){}
 ["pointerdown","mousedown","pointerup","mouseup"].forEach(function(t){e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window}));});e.click();return out({ok:true});}
if(op==="type"){var e=get(a.n);if(!e)return out({fehler:"Element nicht gefunden. Bitte tab_lesen erneut aufrufen."});e.scrollIntoView({block:"center"});e.focus();
 if((e.getAttribute("type")||"").toLowerCase()==="password"||/password|one-time-code|cc-/.test((e.getAttribute("autocomplete")||"").toLowerCase()))return out({fehler:"In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht."});
 if(e.isContentEditable){var r=document.createRange();r.selectNodeContents(e);var s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand("insertText",false,a.text);}
 else{var p=e.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,d=Object.getOwnPropertyDescriptor(p,"value");if(d&&d.set)d.set.call(e,a.text);else e.value=a.text;
  e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));}
 if(a.enter){["keydown","keypress","keyup"].forEach(function(t){e.dispatchEvent(new KeyboardEvent(t,{key:"Enter",code:"Enter",keyCode:13,which:13,bubbles:true,cancelable:true}));});var f=e.form||e.closest("form");if(f&&f.requestSubmit)try{f.requestSubmit();}catch(x){}}
 return out({ok:true});}
if(op==="select"){var e=get(a.n);if(!e||e.tagName!=="SELECT")return out({fehler:"Keine Auswahlliste mit dieser Nummer."});var w=String(a.wert).toLowerCase(),o=[].find.call(e.options,function(x){return x.text.trim().toLowerCase()===w||x.value.toLowerCase()===w;})||[].find.call(e.options,function(x){return x.text.toLowerCase().indexOf(w)>=0;});
 if(!o)return out({fehler:"Eintrag nicht gefunden."});e.value=o.value;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));return out({ok:true,gewaehlt:o.text.trim()});}
if(op==="scroll"){scrollBy(0,(a.richtung==="oben"?-0.85:0.85)*innerHeight);return out({ok:true});}
return out({fehler:"unbekannt"});})
