/* ===== Mehrzeilige Textfelder wachsen mit dem Inhalt. Ein Feld startet klein; sobald man hineinklickt oder
   schreibt, wird es so hoch wie sein Text, höchstens 60 % der Fensterhöhe (darüber rollt es im Feld);
   eine eigene max-height im CSS (Eingabe im Assistenten) gilt als engere Grenze.
   Gilt für jedes <textarea> der Oberfläche, auch für später erzeugte. Wer ein Feld selbst am Griff zieht,
   behält seine Höhe. Ein geleertes Feld geht auf die Starthöhe zurück. ===== */
(()=>{
  const isTa=t=>t&&t.tagName==="TEXTAREA"&&!t.readOnly&&t.style.position!=="fixed";
  const limit=()=>Math.max(240,Math.round(window.innerHeight*0.6));
  const scroller=el=>{for(let p=el.parentElement;p;p=p.parentElement){const o=getComputedStyle(p).overflowY;if((o==="auto"||o==="scroll")&&p.scrollHeight>p.clientHeight)return p;}return null;};
  const reset=t=>{t.style.height="";t.style.overflowY="";delete t.dataset.autoH;};
  function fit(t){
    if(!isTa(t)||t.dataset.autoH==="hand")return;
    if(!t.value){reset(t);return;}
    const box=scroller(t),top=box?box.scrollTop:0,x=window.scrollX,y=window.scrollY;
    const frame=t.offsetHeight-t.clientHeight,own=parseFloat(getComputedStyle(t).maxHeight),max=own>0?Math.min(own,limit()):limit();
    t.style.height="auto";
    const need=t.scrollHeight+frame,h=Math.min(need,max);
    t.style.height=h+"px";
    t.style.overflowY=need>max?"auto":"hidden";
    t.dataset.autoH=String(t.offsetHeight);
    if(box&&box.scrollTop!==top)box.scrollTop=top;
    if(window.scrollX!==x||window.scrollY!==y)window.scrollTo(x,y);
  }
  document.addEventListener("focusin",e=>fit(e.target));
  document.addEventListener("input",e=>fit(e.target));
  // Felder, die ein Skript leert (z. B. die Eingabe im Assistenten nach dem Senden), gehen wieder auf die Starthöhe
  document.addEventListener("keyup",e=>{const t=e.target;if(isTa(t)&&!t.value&&t.style.height)reset(t);});
  // Mit dem Griff selbst gezogen: Die gewählte Höhe bleibt, das Feld wächst nicht mehr von allein
  document.addEventListener("mouseup",e=>{const t=e.target;if(isTa(t)&&t.dataset.autoH&&t.dataset.autoH!=="hand"&&Math.abs(t.offsetHeight-Number(t.dataset.autoH))>2){t.dataset.autoH="hand";t.style.overflowY="";}});
  window.addEventListener("resize",()=>{const t=document.activeElement;if(isTa(t))fit(t);});
  window.RosettaTextfeld={fit};
})();
