
/* ===== Rosetta Bewegung: jede Aktion antwortet sichtbar (Welle, Bestätigung, Partikel, gleitender Tab-Strich).
   Rein dekorativ: keine Daten, kein Netz. Respektiert „Bewegung reduzieren“. ===== */
const RosettaFx=(()=>{
  const calm=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  const RIP=".btn,.icon-btn,.sync-pill,.key-open,.fcard-main,.tab,.seg button,.chip,.prt-chip,.qbtn,.link-chip,.kind-chips button,.search-btn,.pal-item";
  let lastBtn=null,lastAt=0;
  // 1 Welle am Klickpunkt
  document.addEventListener("pointerdown",e=>{
    const el=e.target.closest&&e.target.closest(RIP);if(!el||el.disabled)return;
    lastBtn=el;lastAt=Date.now();if(calm())return;
    const r=el.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2;
    if(getComputedStyle(el).position==="static")el.style.position="relative";
    if(getComputedStyle(el).overflow!=="hidden")el.style.overflow="hidden";
    const s=document.createElement("span");s.className="fx-rip";
    s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;
    el.appendChild(s);setTimeout(()=>s.remove(),600);
  },{passive:true});
  // 2 Bestätigung: der zuletzt geklickte Knopf leuchtet kurz, wenn die Aktion gelungen ist
  function confirm(){
    if(!lastBtn||Date.now()-lastAt>4000||!lastBtn.isConnected)return;
    const b=lastBtn;b.classList.remove("fx-ok");void b.offsetWidth;b.classList.add("fx-ok");setTimeout(()=>b.classList.remove("fx-ok"),950);
  }
  // 3 Partikel: kleine facettierte Steine in Grün und Gold
  let layer=null;
  function burst(x,y,n){
    if(calm())return;
    if(!layer||!layer.isConnected){layer=document.createElement("div");layer.className="fx-layer";layer.setAttribute("aria-hidden","true");}
    const host=document.querySelector("dialog[open]:not(.docked)")||document.body;if(layer.parentNode!==host)host.appendChild(layer);
    const css=getComputedStyle(document.documentElement),cols=[css.getPropertyValue("--brand"),css.getPropertyValue("--gold"),css.getPropertyValue("--brand"),"#5CC4A8"];
    for(let i=0;i<(n||14);i++){
      const b=document.createElement("i");b.className="fx-bit";b.style.background=cols[i%cols.length];
      const a=Math.PI*2*i/(n||14)+Math.random()*.5,dist=40+Math.random()*70,sz=5+Math.random()*7;
      b.style.width=b.style.height=sz+"px";layer.appendChild(b);
      const dx=Math.cos(a)*dist,dy=Math.sin(a)*dist-20;
      b.animate([{transform:`translate(${x}px,${y}px) rotate(0) scale(1)`,opacity:1},
                 {transform:`translate(${x+dx}px,${y+dy+40}px) rotate(${(Math.random()-.5)*540}deg) scale(.4)`,opacity:0}],
                {duration:700+Math.random()*350,easing:"cubic-bezier(.2,.8,.2,1)",fill:"forwards"}).onfinish=()=>b.remove();
    }
  }
  function burstAt(el,n){if(!el)return;const r=el.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2,n);}
  function celebrate(){const d=document.querySelector("#runDlg[open] .big-ok")||document.querySelector("#runDlg[open]");setTimeout(()=>burstAt(d,26),180);}
  // 4 Einblenden in Wellen (Liste nach Bereichswechsel oder Start)
  function stagger(sel){
    if(calm()||!Element.prototype.animate)return;
    [...document.querySelectorAll(sel)].filter(el=>el.offsetParent!==null).slice(0,28).forEach((el,i)=>
      el.animate([{opacity:0,transform:"translateY(10px)"},{opacity:1,transform:"none"}],{duration:340,delay:i*28,easing:"cubic-bezier(.2,.8,.2,1)",fill:"backwards"}));
  }
  // 5 Gleitender Strich unter den Bereichs-Tabs
  function tabLine(){
    const tl=document.querySelector(".main-tabs"),on=tl&&tl.querySelector('[aria-selected="true"]');if(!on)return;
    tl.style.setProperty("--tx",on.offsetLeft+"px");tl.style.setProperty("--ty",(on.offsetTop+on.offsetHeight-tl.clientHeight+6)+"px");tl.style.setProperty("--tw",on.offsetWidth+"px");
    if(!tl.dataset.ready)requestAnimationFrame(()=>tl.dataset.ready="1");
  }
  // 6 Speichern: Lampe sendet einen Ring
  function ping(){const p=document.querySelector("#syncPill");if(!p)return;p.classList.remove("ping");void p.offsetWidth;p.classList.add("ping");setTimeout(()=>p.classList.remove("ping"),850);}

  document.addEventListener("click",e=>{
    const t=e.target.closest&&e.target.closest("[data-area]");
    if(t)setTimeout(()=>{tabLine();stagger("#work .fcard,#work .gcard,#work .tcard,#work .todo,#work .note-item,#work .prt-chip,#work .tcell,#work li.card");},0);
    const chk=e.target.matches&&e.target.matches("[data-tdone]")&&e.target.checked;
    if(chk)burstAt(e.target,10);
  });
  window.addEventListener("resize",tabLine);
  if(window.ResizeObserver){const mt=document.querySelector(".main-tabs");if(mt)new ResizeObserver(()=>tabLine()).observe(mt);}
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(tabLine);
  const start=()=>{tabLine();stagger(".keys>li,.qbtn,#work .fcard");};
  if(document.readyState==="complete")setTimeout(start,30);else window.addEventListener("load",()=>setTimeout(start,30));
  return {confirm,burst,burstAt,celebrate,stagger,tabLine,ping};
})();
window.RosettaFx=RosettaFx;
