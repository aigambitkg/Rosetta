/* Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
   Dieselbe Logik liegt in harness/pruefung.py, pruefung.cs und pruefung.swift; alle lesen harness/regeln.json und
   müssen bei tests/harness/faelle.json dasselbe Ergebnis liefern. quelle: "person" (selbst getippt) oder "fremd"
   (Tab, Datei, gespeicherte Inhalte). Ergebnis: urteil frei | markiert | gestoppt, treffer, bereinigter text. */
function rosettaPruefung(R){
  const RANG={frei:0,markiert:1,gestoppt:2},G=R.grenzen;
  const inR=(cp,rs)=>{for(let i=0;i<rs.length;i++)if(cp>=rs[i][0]&&cp<=rs[i][1])return true;return false;};
  const cache=new Map();
  /* one code point -> folded letters (a-z, 0-9) or " " */
  function fold(cp){
    if(cp<128){if(cp>=65&&cp<=90)return String.fromCharCode(cp+32);if((cp>=97&&cp<=122)||(cp>=48&&cp<=57))return String.fromCharCode(cp);return " ";}
    let v=cache.get(cp);if(v!==undefined)return v;
    const ch=String.fromCodePoint(cp);v="";
    if(R.gleich[ch]!==undefined)v=R.gleich[ch];
    else{const d=ch.normalize("NFKD");
      for(const c of d){const p=c.codePointAt(0);
        if(inR(p,R.akzente))continue;
        if(p<128)v+=fold(p);else if(R.gleich[c]!==undefined)v+=R.gleich[c];else v+=" ";}}
    cache.set(cp,v);return v;
  }
  /* step 1: remove what nobody can see; count it */
  function clean(s){
    let out="",n=0,tags=0,inTag=false;
    for(let i=0;i<s.length;){
      const cp=s.codePointAt(i),len=cp>0xFFFF?2:1;
      if(inR(cp,R.marken_zeichen)){tags++;if(!inTag){out+=R.marken.versteckt;inTag=true;}}
      else{inTag=false;
        if(inR(cp,R.unsichtbar)||inR(cp,R.zusatz_zeichen))n++;
        else if(inR(cp,R.still)||(cp>=0xD800&&cp<=0xDFFF)){/* dropped, not counted */}
        else out+=s.substr(i,len);}
      i+=len;
    }
    return {text:out,n,tags};
  }
  /* step 2: views with the position of every letter in the cleaned text */
  function views(s){
    const a=[],as=[],ae=[];
    for(let i=0;i<s.length;){
      const cp=s.codePointAt(i),len=cp>0xFFFF?2:1,f=fold(cp);
      for(let k=0;k<f.length;k++){const c=f[k];
        if(c===" "){if(!a.length||a[a.length-1]===" ")continue;}
        a.push(c);as.push(i);ae.push(i+len);}
      i+=len;
    }
    const b=[],bs=[],be=[];
    for(let k=0;k<a.length;k++){if(a[k]===" ")continue;b.push(R.ziffern[a[k]]||a[k]);bs.push(as[k]);be.push(ae[k]);}
    return {normal:{t:a.join(""),s:as,e:ae},kompakt:{t:b.join(""),s:bs,e:be}};
  }
  const compiled=R.muster.map(m=>({m,re:new RegExp(m.re,"g"+(m.flags||""))}));
  function pruefen(text,quelle,cloud){
    text=typeof text==="string"?text:String(text==null?"":text);
    const fremd=quelle!=="person";
    const res={urteil:"frei",treffer:[],text,entfernt:0,versteckt:0};
    const hit=(id,art,u)=>{if(!res.treffer.some(t=>t.id===id))res.treffer.push({id,art});if(RANG[u]>RANG[res.urteil])res.urteil=u;};
    const limit=fremd?G.fremd_zeichen:G.person_zeichen;
    if(!fremd&&text.length>limit){hit("zu-lang","groesse","gestoppt");return res;}
    const c=clean(text);let s=c.text;res.versteckt=c.n+c.tags;
    if(c.tags)hit("versteckt-marken","versteckt","markiert");
    if(c.n>=G.versteckt_ab)hit("versteckt","versteckt","markiert");
    if(fremd&&s.length>limit){s=s.slice(0,limit)+"\n"+R.marken.gekuerzt;hit("gekuerzt","groesse","frei");}
    const v=views(s),spans=[];let count=0;
    for(const {m,re} of compiled){
      const u=(cloud&&m.urteil[(fremd?"fremd":"person")+"_cloud"])||m.urteil[fremd?"fremd":"person"]||"frei";
      if(u==="frei")continue;
      const view=m.sicht==="roh"?null:v[m.sicht],t=view?view.t:s;
      re.lastIndex=0;let x;
      while((x=re.exec(t))&&count<G.treffer_hoechstens){
        if(!x[0].length){re.lastIndex++;continue;}
        count++;hit(m.id,m.art,u);
        const a=view?view.s[x.index]:x.index,b=view?view.e[x.index+x[0].length-1]:x.index+x[0].length;
        if(m.art==="injektion"||m.art==="geheimnis")spans.push([a,b,m.art]);
      }
    }
    /* foreign text: the passage goes, widened to its line (at most G.rand letters each side) */
    if(fremd&&spans.length){
      const wide=spans.map(([a,b,art])=>{
        if(art==="geheimnis")return [a,b,art];
        let i=a,j=b;while(i>0&&a-i<G.rand&&s[i-1]!=="\n")i--;while(j<s.length&&j-b<G.rand&&s[j]!=="\n")j++;
        return [i,j,art];}).sort((p,q)=>p[0]-q[0]||q[1]-p[1]);
      const merged=[];for(const w of wide){const l=merged[merged.length-1];if(l&&w[0]<=l[1]){if(w[1]>l[1])l[1]=w[1];if(w[2]==="injektion")l[2]="injektion";}else merged.push(w.slice());}
      let out="",pos=0;for(const [i,j,art] of merged){out+=s.slice(pos,i)+R.marken[art];pos=j;}
      s=out+s.slice(pos);res.entfernt=merged.length;
    }
    res.text=fremd?s:text;
    return res;
  }
  return {pruefen,fassung:R.fassung,falten:s=>views(clean(String(s)).text).normal.t};
}
if(typeof module!=="undefined"&&module.exports)module.exports=rosettaPruefung;
