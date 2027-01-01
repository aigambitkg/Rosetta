
/* ===== Rosetta Detailbereich: Abläufe, Vorlagen, Prompts, Protokolle und Tools öffnen sich unterhalb
   der Bereiche statt als Fenster darüber. Die bestehenden Dialoge werden dafür in den Detailbereich
   (#dock) gehängt und ohne Abdunklung geöffnet. Kleine Rückfragen (Bestätigen, Suche, Einstellungen) bleiben Fenster. ===== */
(()=>{
  const DOCKED=new Set(["useDlg","tplDlg","toolDlg","runDlg","flowDlg","noteDlg","absDlg","qlDlg","wisDlg"]);
  let stack=[];
  const proto=HTMLDialogElement.prototype,modal=proto.showModal;
  const dock=()=>document.getElementById("dock");
  const calm=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  proto.showModal=function(){
    const d=dock();
    if(!DOCKED.has(this.id)||!d)return modal.call(this);
    if(this.open&&this.classList.contains("docked")){this.classList.remove("under");return;}
    // Was schon offen ist, bleibt erhalten (z. B. der Ablauf-Editor beim Probelauf) und kommt nach dem Schließen zurück
    stack=stack.filter(o=>o!==this&&o.open);stack.forEach(o=>o.classList.add("under"));stack.push(this);
    if(this.parentNode!==d)d.appendChild(this);
    this.classList.add("docked");
    const head=this.querySelector(".dlg-head");
    if(head&&!head.querySelector(".dock-x")){const x=document.createElement("button");x.type="button";x.className="icon-btn dock-x";x.setAttribute("aria-label","Schließen");x.title="Schließen (Esc)";x.innerHTML='<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';head.appendChild(x);}
    this.show();
    d.classList.add("has");
    const first=this.querySelector("[autofocus]")||this.querySelector(".dlg-body input:not([type=hidden]):not([disabled]),.dlg-body textarea,.dlg-body select,.dlg-body button");
    requestAnimationFrame(()=>{
      const r=this.getBoundingClientRect();
      if(r.top<70||r.top>window.innerHeight*0.6)this.scrollIntoView({behavior:calm()?"auto":"smooth",block:"start"});
      if(first&&!this.contains(document.activeElement))try{first.focus({preventScroll:true});}catch(e){}
    });
  };
  document.addEventListener("close",e=>{
    const t=e.target;if(!(t instanceof HTMLDialogElement)||!t.classList.contains("docked"))return;
    t.classList.remove("under");
    stack=stack.filter(o=>o!==t&&o.open);
    const top=stack[stack.length-1];
    if(top&&top.classList.contains("under")){top.classList.remove("under");requestAnimationFrame(()=>top.scrollIntoView({behavior:calm()?"auto":"smooth",block:"nearest"}));}
    const d=dock();if(d&&!d.querySelector("dialog[open]"))d.classList.remove("has");
  },true);
  const shut=dlg=>{const ev=new Event("cancel",{cancelable:true});dlg.dispatchEvent(ev);if(!ev.defaultPrevented)dlg.close();};
  document.addEventListener("click",e=>{const x=e.target.closest&&e.target.closest(".dock-x");if(x)shut(x.closest("dialog"));});
  // Escape schließt den Detailbereich (wie vorher das Fenster), außer ein Fenster liegt darüber
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||e.defaultPrevented)return;
    if(document.querySelector("dialog[open]:not(.docked)"))return;
    const t=e.target.closest&&e.target.closest("dialog.docked[open]");
    const open=t||stack.filter(o=>o.open).pop();
    if(!open)return;
    e.preventDefault();shut(open);
  });
})();
