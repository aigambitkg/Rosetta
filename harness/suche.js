/* ===== Wissenssuche: fester Suchkern ohne Modell =====
   Gleich in harness/suche.py; tests/suche_faelle.py prüft, dass beide Fassungen für dieselben Einträge und Anfragen
   dasselbe liefern: dieselben Treffer, dieselbe Reihenfolge, dieselben Punkte. Darum nur ganze Zahlen und eigene Regeln
   für Buchstaben (harness/suche.json), keine Funktionen der Sprache, die sich je Plattform unterscheiden könnten.
   Ablauf: Text in Abschnitte teilen (Überschriften, sonst nach Länge), Wörter vereinheitlichen (klein, ä = ae, ß = ss,
   ohne Akzente), je Abschnitt zählen. Ein Wort der Anfrage trifft genau oder als Teil eines Wortes (ab 4 Zeichen).
   Reihenfolge: zuerst Abschnitte mit allen Wörtern der Anfrage, dann nach Punkten, dann nach Kennung und Abschnitt.
   EN: the fixed search core of the knowledge base. No model, integers only, the same in JavaScript and Python. */
const Suche=(R=>{
  const G=R.grenzen,FALT=new Map(Object.entries(R.falten)),STOP=new Set(R.stoppworte),TR=R.trenner;
  const trenner=cp=>{for(let i=0;i<TR.length;i++)if(cp>=TR[i][0]&&cp<=TR[i][1])return true;return false;};
  /* words of a text as [word, from, to]; positions count code points */
  function worte(text){
    const out=[];let cur="",von=0,i=0;
    const ende=bis=>{if(cur.length>=G.wort_mindestens)out.push([cur.length>G.wort_zeichen?cur.slice(0,G.wort_zeichen):cur,von,bis]);cur="";};
    for(const ch of String(text)){
      const cp=ch.codePointAt(0);let add;
      if(cp>=0x300&&cp<=0x36F){if(cp===0x308&&cur&&"aou".indexOf(cur[cur.length-1])>=0)cur+="e";i++;continue;}
      if(FALT.has(ch))add=FALT.get(ch);
      else if(cp>=65&&cp<=90)add=String.fromCharCode(cp+32);
      else if((cp>=48&&cp<=57)||(cp>=97&&cp<=122))add=ch;
      else if(cp<0xC0||trenner(cp))add="";
      else if((cp>=0x391&&cp<=0x3A9&&cp!==0x3A2)||(cp>=0x410&&cp<=0x42F))add=String.fromCharCode(cp+32);
      else if(cp>=0x400&&cp<=0x40F)add=String.fromCharCode(cp+80);
      else add=ch;
      if(add===""){if(cur)ende(i);}else{if(!cur)von=i;cur+=add;}
      i++;
    }
    if(cur)ende(i);
    return out;
  }
  const leer=c=>c===" "||c==="\t"||c==="\n"||c==="\r";
  function stutzen(s){let a=0,b=s.length;while(a<b&&leer(s[a]))a++;while(b>a&&leer(s[b-1]))b--;return s.slice(a,b);}
  /* sections of a text: a line "# …" to "###### …" starts one with that title; long ones are cut at blank lines or by length */
  function abschnitte(text){
    const lines=String(text).replace(/\r\n?/g,"\n").split("\n"),out=[],MAX=G.abschnitt_zeichen;
    let titel="",cur=[],len=0;
    const flush=()=>{const t=stutzen(cur.join("\n"));if(t)out.push({nr:out.length+1,titel,text:t});cur=[];len=0;};
    for(const line of lines){
      let h=0;while(h<line.length&&h<7&&line[h]==="#")h++;
      if(h>=1&&h<=6&&h<line.length&&(line[h]===" "||line[h]==="\t")&&stutzen(line.slice(h))!==""){flush();titel=stutzen(line.slice(h));continue;}
      if(stutzen(line)===""){if(len*5>=MAX*3)flush();else if(len>0){cur.push("");len+=1;}continue;}
      const cps=Array.from(line),parts=[];
      if(cps.length<=MAX)parts.push([line,cps.length]);else for(let i=0;i<cps.length;i+=MAX){const p=cps.slice(i,i+MAX);parts.push([p.join(""),p.length]);}
      for(const [p,n] of parts){if(len>0&&len+n+1>MAX)flush();cur.push(p);len+=n+1;}
    }
    flush();
    return out;
  }
  function zaehlen(ws){const z=new Map();for(const w of ws)z.set(w[0],(z.get(w[0])||0)+1);return z;}
  /* one entry {id, titel, text} made ready for searching */
  function vorbereiten(e){
    const tt=worte(e.titel||"").map(w=>w[0]);
    return {id:String(e.id),titel:String(e.titel||""),tt,ab:abschnitte(e.text||"").map(a=>{const w=worte(a.text);return {nr:a.nr,titel:a.titel,text:a.text,w,n:w.length,z:zaehlen(w),tw:worte(a.titel).map(x=>x[0])};})};
  }
  function anfrage(text){
    const alle=[];for(const w of worte(text))if(alle.indexOf(w[0])<0)alle.push(w[0]);
    let q=alle.filter(w=>!STOP.has(w));if(!q.length)q=alle;
    return q.slice(0,G.anfrage_worte);
  }
  /* 2 = the same word, 1 = the word contains it (from 4 letters on, so „urlaub“ finds „Resturlaub“ and „Urlaubsantrag“) */
  const trifft=(wort,q)=>wort===q?2:(q.length>=G.teil_ab&&wort.length>q.length&&wort.indexOf(q)>=0?1:0);
  function bits(x){let n=0;while(x>0){n++;x=Math.floor(x/2);}return n;}
  function suchen(liste,text,limit){
    const q=anfrage(text),res={fassung:R.fassung,worte:q,abschnitte:0,treffer:[]};
    let N=0,total=0;for(const e of liste)for(const a of e.ab){N++;total+=a.n;}
    res.abschnitte=N;if(!q.length||!N)return res;
    const avg=Math.max(1,Math.floor(total/N)),df=q.map(()=>0),rows=[];
    for(const e of liste)for(const a of e.ab){
      const tf=[],ti=[];let any=false;
      for(let k=0;k<q.length;k++){
        let t2=0;for(const [w,c] of a.z){const m=trifft(w,q[k]);if(m)t2+=m*c;}
        let tk=0,te=0;for(const w of a.tw){const m=trifft(w,q[k]);if(m>tk)tk=m;}for(const w of e.tt){const m=trifft(w,q[k]);if(m>te)te=m;}
        if(t2||tk||(te&&a.nr===1))any=true;
        tf.push(t2);ti.push(te>tk?te:tk);
      }
      /* the title of the entry alone makes only its first section a hit, otherwise every page of a long document would be one */
      if(any){for(let k=0;k<q.length;k++)if(tf[k]||ti[k])df[k]++;rows.push({e,a,tf,ti});}
    }
    const idf=df.map(d=>Math.max(1,bits(Math.floor((N+1)*16/(d+1)))-4));
    for(const r of rows){
      let p=0,m=0;const ws=[];
      for(let k=0;k<q.length;k++){
        const t2=r.tf[k],tk=r.ti[k];if(!t2&&!tk)continue;m++;
        const part=t2?Math.floor(1000*t2*22*avg/(t2*10*avg+6*avg+18*r.a.n)):0;
        p+=idf[k]*(part+(tk===2?G.titel_genau:tk===1?G.titel_teil:0));
        let genau=tk===2||r.a.z.has(q[k]);
        ws.push([q[k],genau?"genau":"teil"]);
      }
      r.p=p;r.m=m;r.ws=ws;
    }
    rows.sort((x,y)=>y.m-x.m||y.p-x.p||(x.e.id<y.e.id?-1:x.e.id>y.e.id?1:0)||x.a.nr-y.a.nr);
    const max=limit>0?limit:G.treffer;
    for(const r of rows.slice(0,max)){
      const a=r.a,hit=w=>{for(const x of q)if(trifft(w,x))return true;return false;};
      let first=-1;for(const w of a.w)if(hit(w[0])){first=w[1];break;}
      const cps=Array.from(a.text),start=first<0?0:Math.max(0,first-G.ausschnitt_vorlauf),end=Math.min(cps.length,start+G.ausschnitt),off=start>0?1:0;
      const mid=cps.slice(start,end).map(c=>c==="\n"||c==="\r"||c==="\t"?" ":c).join(""),marken=[];
      for(const w of a.w)if(w[1]>=start&&w[2]<=end&&hit(w[0]))marken.push([w[1]-start+off,w[2]-start+off]);
      res.treffer.push({id:r.e.id,nr:a.nr,titel:a.titel,punkte:r.p,alle:r.m===q.length,worte:r.ws,ausschnitt:(start>0?"\u2026":"")+mid+(end<cps.length?"\u2026":""),marken});
    }
    return res;
  }
  return {worte,abschnitte,vorbereiten,anfrage,suchen,fassung:R.fassung};
});
if(typeof module!=="undefined"&&module.exports)module.exports=Suche;
