/* ===== Dateien lesen: Text aus PDF, Word, Excel, PowerPoint, OpenDocument und Textdateien =====
   Läuft in der Oberfläche, also in allen drei Apps gleich, ohne fremde Bibliothek und ohne Netz. Die App reicht nur die Bytes
   der Datei herein, die die Person im Dialog des Systems gewählt hat. Nichts wird ausgeführt, nichts verlässt das Gerät.
   Der PDF-Leser kennt: komprimierte Inhalte (Flate, LZW, ASCII85, ASCIIHex, RunLength), Objekt-Ströme, Schriften mit
   ToUnicode-Tabelle oder Standard-Kodierung, Formulare in Seiten, Schutz ohne Passwort (RC4, AES-128 und AES-256).
   Er kennt nicht: gescannte Seiten ohne Textebene (dafür bräuchte es Texterkennung), Schutz, der ein Passwort zum Öffnen verlangt.
   Was er nicht lesen kann, meldet er mit einer Kennung unter „hinweis“, statt still etwas wegzulassen.
   EN: Reads text from files inside the page, the same on macOS, Windows and Linux. No library, no network, nothing is run. */
const Lesen=(()=>{
const MAX_OUT=96*1024*1024,MAX_TEXT=4000000,MAX_PAGES=5000;
class LesenFehler extends Error{constructor(code){super(code);this.code=code;}}
const latin1=b=>{let s="";for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return s;};
const bytesOf=s=>{const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i)&255;return b;};

/* ---------- Entpacken (RFC 1951), liefert bei beschädigtem Ende, was bis dahin lesbar war ---------- */
const LBASE=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LEXT=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DBASE=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DEXT=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CLORD=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
function huff(lens,off,n){
  const count=new Uint16Array(16),symbol=new Uint16Array(n),offs=new Uint16Array(16);
  for(let i=0;i<n;i++)count[lens[off+i]]++;count[0]=0;
  for(let i=1;i<16;i++)offs[i]=offs[i-1]+count[i-1];
  for(let i=0;i<n;i++)if(lens[off+i])symbol[offs[lens[off+i]]++]=i;
  return {count,symbol};
}
let FIXED=null;
function inflate(src,pos,limit){
  limit=limit||MAX_OUT;
  let out=new Uint8Array(Math.min(limit,Math.max(1024,src.length*3))),op=0,buf=0,cnt=0,ok=true;
  const need=n=>{if(op+n<=out.length)return;if(op+n>limit)throw new LesenFehler("zu-gross");const nb=new Uint8Array(Math.min(limit,Math.max(out.length*2,op+n)));nb.set(out.subarray(0,op));out=nb;};
  const bits=n=>{let v=buf;while(cnt<n){if(pos>=src.length)throw new LesenFehler("ende");v|=src[pos++]<<cnt;cnt+=8;}buf=v>>>n;cnt-=n;return v&((1<<n)-1);};
  const sym=h=>{let code=0,first=0,index=0;for(let len=1;len<16;len++){code|=bits(1);const c=h.count[len];if(code-c<first)return h.symbol[index+(code-first)];index+=c;first+=c;first<<=1;code<<=1;}throw new LesenFehler("code");};
  try{
    let last;
    do{
      last=bits(1);const type=bits(2);
      if(type===0){
        buf=0;cnt=0;if(pos+4>src.length)throw new LesenFehler("ende");
        const len=src[pos]|src[pos+1]<<8;pos+=4;const n=Math.min(len,src.length-pos);need(n);out.set(src.subarray(pos,pos+n),op);op+=n;pos+=n;if(n<len)throw new LesenFehler("ende");
      }else if(type===3)throw new LesenFehler("block");
      else{
        let lh,dh;
        if(type===1){
          if(!FIXED){const l=new Uint8Array(318);l.fill(8,0,144);l.fill(9,144,256);l.fill(7,256,280);l.fill(8,280,288);l.fill(5,288,318);FIXED=[huff(l,0,288),huff(l,288,30)];}
          lh=FIXED[0];dh=FIXED[1];
        }else{
          const nl=bits(5)+257,nd=bits(5)+1,nc=bits(4)+4,lens=new Uint8Array(320);
          for(let i=0;i<nc;i++)lens[CLORD[i]]=bits(3);
          const ch=huff(lens,0,19);lens.fill(0,0,19);let i=0;
          while(i<nl+nd){
            const s=sym(ch);
            if(s<16)lens[i++]=s;
            else{let rep,val=0;if(s===16){if(!i)throw new LesenFehler("code");val=lens[i-1];rep=3+bits(2);}else if(s===17)rep=3+bits(3);else rep=11+bits(7);if(i+rep>nl+nd)throw new LesenFehler("code");while(rep--)lens[i++]=val;}
          }
          lh=huff(lens,0,nl);dh=huff(lens,nl,nd);
        }
        for(;;){
          const s=sym(lh);
          if(s<256){need(1);out[op++]=s;}
          else if(s===256)break;
          else{
            const k=s-257;if(k>=29)throw new LesenFehler("code");
            const len=LBASE[k]+bits(LEXT[k]),ds=sym(dh);if(ds>=30)throw new LesenFehler("code");
            const dist=DBASE[ds]+bits(DEXT[ds]);if(dist>op)throw new LesenFehler("code");
            need(len);for(let j=0;j<len;j++){out[op]=out[op-dist];op++;}
          }
        }
      }
    }while(!last);
  }catch(e){if(!(e instanceof LesenFehler)||e.code==="zu-gross")throw e;ok=false;}
  return {out:out.subarray(0,op),pos,ok};
}
function inflateZlib(src,limit){
  const z=src.length>2&&(src[0]&15)===8&&((src[0]<<8|src[1])%31)===0;
  return inflate(src,z?(src[1]&32?6:2):0,limit).out;
}
/* ---------- ZIP: nur was Office-Dateien brauchen (Inhaltsverzeichnis, gespeichert oder komprimiert) ---------- */
function unzip(b){
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);let e=-1;
  for(let i=b.length-22;i>=0&&i>=b.length-22-65535;i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
  if(e<0)throw new LesenFehler("zip");
  const out=new Map();let p=dv.getUint32(e+16,true);
  for(let n=dv.getUint16(e+10,true);n>0;n--){
    if(p+46>b.length||dv.getUint32(p,true)!==0x02014b50)throw new LesenFehler("zip");
    const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),size=dv.getUint32(p+24,true),nl=dv.getUint16(p+28,true),at=dv.getUint32(p+42,true);
    const name=new TextDecoder("utf-8").decode(b.subarray(p+46,p+46+nl));
    out.set(name,{size,read(){
      if(at+30>b.length||dv.getUint32(at,true)!==0x04034b50)throw new LesenFehler("zip");
      const a=at+30+dv.getUint16(at+26,true)+dv.getUint16(at+28,true),raw=b.subarray(a,a+csize);
      if(method===0)return raw;if(method!==8)throw new LesenFehler("zip");
      return inflate(raw,0,MAX_OUT).out;
    }});
    p+=46+nl+dv.getUint16(p+30,true)+dv.getUint16(p+32,true);
  }
  return out;
}
/* ---------- Text und XML ---------- */
function decodeText(b){
  if(b.length>=2&&b[0]===0xff&&b[1]===0xfe)return new TextDecoder("utf-16le").decode(b.subarray(2));
  if(b.length>=2&&b[0]===0xfe&&b[1]===0xff)return new TextDecoder("utf-16be").decode(b.subarray(2));
  try{return new TextDecoder("utf-8",{fatal:true}).decode(b).replace(/^\uFEFF/,"");}catch(e){}
  return new TextDecoder("windows-1252").decode(b);
}
const ENT={amp:"&",lt:"<",gt:">",quot:"\"",apos:"'",nbsp:" ",auml:"ä",ouml:"ö",uuml:"ü",Auml:"Ä",Ouml:"Ö",Uuml:"Ü",szlig:"ß",euro:"€",ndash:"–",mdash:"—",hellip:"…",copy:"©",reg:"®",laquo:"«",raquo:"»",bdquo:"„",ldquo:"“",rdquo:"”",lsquo:"‘",rsquo:"’",sect:"§",deg:"°",eacute:"é",egrave:"è",agrave:"à",ccedil:"ç",middot:"·",bull:"•",trade:"™"};
const unent=s=>s.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g,(all,e)=>{
  if(e[0]==="#"){const n=e[1]==="x"||e[1]==="X"?parseInt(e.slice(2),16):parseInt(e.slice(1),10);return n>0&&n<=0x10ffff&&(n<0xd800||n>0xdfff)&&(n>=32||n===9||n===10)?String.fromCodePoint(n):"";}
  return Object.prototype.hasOwnProperty.call(ENT,e)?ENT[e]:all;});
function stripXml(x,breaks){
  for(const t of breaks)x=x.split(t).join("\n"+t);
  return unent(x.replace(/<[^>]*>/g,"")).replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
const utf8=b=>new TextDecoder("utf-8").decode(b);
function docxText(z){
  const f=z.get("word/document.xml");if(!f)throw new LesenFehler("office");
  const x=utf8(f.read()),out=[],re=/<(\/?)w:(p|t|tab|br|cr|tr|tc|pStyle|tbl)\b([^>]*?)(\/?)>|([^<]+)/g;
  let para="",inT=false,head=0,row=null,cell=null,m;
  while((m=re.exec(x))){
    if(m[5]!==undefined){if(inT)para+=unent(m[5]);continue;}
    const close=m[1]==="/",tag=m[2],self=m[4]==="/";
    if(tag==="t"){inT=!close&&!self;}
    else if(tag==="tab"){para+="\t";}
    else if(tag==="br"||tag==="cr"){para+="\n";}
    else if(tag==="pStyle"){const s=/w:val="([^"]*)"/.exec(m[3]);const h=s&&/^(?:heading|berschrift|titel|title)\s*([1-6])?$/i.exec(s[1].replace(/^Ü|^ü/,""));if(h)head=Math.min(3,Number(h[1]||1));}
    else if(tag==="p"&&(close||self)){
      const t=para.replace(/[ \t]+$/,"");para="";const line=head&&t.trim()?"#".repeat(head)+" "+t.trim():t;head=0;
      if(cell!==null){if(line.trim())cell.push(line.trim());}else out.push(line);
    }
    else if(tag==="tr"){if(!close&&!self)row=[];else if(row){out.push(row.join("\t"));row=null;}}
    else if(tag==="tc"){if(!close&&!self)cell=[];else if(cell){if(row)row.push(cell.join(" "));cell=null;}}
  }
  return out.join("\n").replace(/\n{3,}/g,"\n\n").trim();
}
function xlsxText(z,wort){
  const shared=[],sf=z.get("xl/sharedStrings.xml");
  if(sf){const x=utf8(sf.read());for(const m of x.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)){let t="";for(const k of m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g,"").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))t+=unent(k[1]);shared.push(t);}}
  const no=n=>parseInt(/(\d+)\.xml$/.exec(n)[1],10),sheets=[...z.keys()].filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a,b)=>no(a)-no(b)),out=[];
  const col=r=>{let c=0;for(const ch of r){const k=ch.charCodeAt(0);if(k<65||k>90)break;c=c*26+k-64;}return c-1;};
  sheets.forEach((n,i)=>{
    const x=utf8(z.get(n).read()),lines=[];
    for(const r of x.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
      const cells=[];
      for(const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
        const a=c[1],body=c[2]||"",ref=/\br="([A-Z]+)\d+"/.exec(a),type=(/\bt="([^"]*)"/.exec(a)||[])[1]||"";
        let v="";
        if(type==="inlineStr"){for(const k of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))v+=unent(k[1]);}
        else{const k=/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);v=k?unent(k[1]):"";if(type==="s")v=shared[parseInt(v,10)]||"";}
        const at=ref?Math.min(col(ref[1]),200):cells.length;while(cells.length<at)cells.push("");cells[at]=v.replace(/\s*\n\s*/g," ");
      }
      const line=cells.join("\t").replace(/\t+$/,"");if(line.trim())lines.push(line);
    }
    if(lines.length)out.push((sheets.length>1?"## "+wort.tabelle+" "+(i+1)+"\n\n":"")+lines.join("\n"));
  });
  return out.join("\n\n");
}
function pptxText(z,wort){
  const no=n=>parseInt(/(\d+)\.xml$/.exec(n)[1],10),slides=[...z.keys()].filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>no(a)-no(b));
  return slides.map((n,i)=>{const t=stripXml(utf8(z.get(n).read()).replace(/<a:br\b[^>]*>/g,"\n"),["</a:p>"]);return t?"## "+wort.folie+" "+(i+1)+"\n\n"+t:"";}).filter(Boolean).join("\n\n");
}
function odText(z){
  const f=z.get("content.xml");if(!f)throw new LesenFehler("office");
  let x=utf8(f.read()).replace(/<text:h\b[^>]*text:outline-level="([1-6])"[^>]*>/g,(a,l)=>a+"#".repeat(Math.min(3,Number(l)))+" ").replace(/<text:tab\b[^>]*>/g,"\t").replace(/<text:line-break\b[^>]*>/g,"\n").replace(/<text:s\b[^>]*>/g," ").replace(/<\/text:p>\s*<\/table:table-cell>/g,"\t").replace(/<\/table:table-cell>/g,"\t");
  return stripXml(x,["</text:p>","</text:h>","</table:table-row>"]);
}
const ENC_WIN="\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\t\n\ufffd\ufffd\r\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\u2022\u20ac\u2022\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u2022\u017d\u2022\u2022\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u2022\u017e\u0178\u00a0\u00a1\u00a2\u00a3\u00a4\u00a5\u00a6\u00a7\u00a8\u00a9\u00aa\u00ab\u00ac\u00ad\u00ae\u00af\u00b0\u00b1\u00b2\u00b3\u00b4\u00b5\u00b6\u00b7\u00b8\u00b9\u00ba\u00bb\u00bc\u00bd\u00be\u00bf\u00c0\u00c1\u00c2\u00c3\u00c4\u00c5\u00c6\u00c7\u00c8\u00c9\u00ca\u00cb\u00cc\u00cd\u00ce\u00cf\u00d0\u00d1\u00d2\u00d3\u00d4\u00d5\u00d6\u00d7\u00d8\u00d9\u00da\u00db\u00dc\u00dd\u00de\u00df\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e6\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f0\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f7\u00f8\u00f9\u00fa\u00fb\u00fc\u00fd\u00fe\u00ff";
const ENC_MAC="\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\t\n\ufffd\ufffd\r\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\u007f\u00c4\u00c5\u00c7\u00c9\u00d1\u00d6\u00dc\u00e1\u00e0\u00e2\u00e4\u00e3\u00e5\u00e7\u00e9\u00e8\u00ea\u00eb\u00ed\u00ec\u00ee\u00ef\u00f1\u00f3\u00f2\u00f4\u00f6\u00f5\u00fa\u00f9\u00fb\u00fc\u2020\u00b0\u00a2\u00a3\u00a7\u2022\u00b6\u00df\u00ae\u00a9\u2122\u00b4\u00a8\u2260\u00c6\u00d8\u221e\u00b1\u2264\u2265\u00a5\u00b5\u2202\u2211\u220f\u03c0\u222b\u00aa\u00ba\u03a9\u00e6\u00f8\u00bf\u00a1\u00ac\u221a\u0192\u2248\u2206\u00ab\u00bb\u2026\u00a0\u00c0\u00c3\u00d5\u0152\u0153\u2013\u2014\u201c\u201d\u2018\u2019\u00f7\u25ca\u00ff\u0178\u2044\u20ac\u2039\u203a\ufb01\ufb02\u2021\u00b7\u201a\u201e\u2030\u00c2\u00ca\u00c1\u00cb\u00c8\u00cd\u00ce\u00cf\u00cc\u00d3\u00d4\uf8ff\u00d2\u00da\u00db\u00d9\u0131\u02c6\u02dc\u00af\u02d8\u02d9\u02da\u00b8\u02dd\u02db\u02c7";
const ENC_STD="\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd !\"#$%&\u2019()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_\u2018abcdefghijklmnopqrstuvwxyz{|}~\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\u00a1\u00a2\u00a3\u2044\u00a5\u0192\u00a7\u00a4'\u201c\u00ab\u2039\u203a\ufffd\ufffd\ufffd\u2013\u2020\u2021\u00b7\ufffd\u00b6\u2022\u201a\u201e\u201d\u00bb\u2026\u2030\ufffd\u00bf\ufffd`\u00b4\u02c6\u02dc\u00af\u02d8\u02d9\u00a8\ufffd\u02da\u00b8\ufffd\u02dd\u02db\u02c7\u2014\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\u00c6\ufffd\u00aa\ufffd\ufffd\ufffd\ufffd\u0141\u00d8\u0152\u00ba\ufffd\ufffd\ufffd\ufffd\ufffd\u00e6\ufffd\ufffd\ufffd\u0131\ufffd\ufffd\u0142\u00f8\u0153\u00df\ufffd\ufffd\ufffd\ufffd";
const GLYPH_NAMES="A:41 AE:c6 AEacute:1fc Aacute:c1 Abreve:102 Acircumflex:c2 Adieresis:c4 Agrave:c0 Alpha:391 Alphatonos:386 Amacron:100 Aogonek:104 Aring:c5 Aringacute:1fa Atilde:c3 B:42 Beta:392 C:43 Cacute:106 Ccaron:10c Ccedilla:c7 Ccircumflex:108 Cdotaccent:10a Chi:3a7 D:44 Dcaron:10e Dcroat:110 Delta:2206 E:45 Eacute:c9 Ebreve:114 Ecaron:11a Ecircumflex:ca Edieresis:cb Edotaccent:116 Egrave:c8 Emacron:112 Eng:14a Eogonek:118 Epsilon:395 Epsilontonos:388 Eta:397 Etatonos:389 Eth:d0 Euro:20ac F:46 G:47 Gamma:393 Gbreve:11e Gcaron:1e6 Gcircumflex:11c Gdotaccent:120 H:48 H18533:25cf H18543:25aa H18551:25ab H22073:25a1 Hbar:126 Hcircumflex:124 I:49 IJ:132 Iacute:cd Ibreve:12c Icircumflex:ce Idieresis:cf Idotaccent:130 Ifraktur:2111 Igrave:cc Imacron:12a Iogonek:12e Iota:399 Iotadieresis:3aa Iotatonos:38a Itilde:128 J:4a Jcircumflex:134 K:4b Kappa:39a L:4c Lacute:139 Lambda:39b Lcaron:13d Ldot:13f Lslash:141 M:4d Mu:39c N:4e Nacute:143 Ncaron:147 Ntilde:d1 Nu:39d O:4f OE:152 Oacute:d3 Obreve:14e Ocircumflex:d4 Odieresis:d6 Ograve:d2 Ohorn:1a0 Ohungarumlaut:150 Omacron:14c Omega:2126 Omegatonos:38f Omicron:39f Omicrontonos:38c Oslash:d8 Oslashacute:1fe Otilde:d5 P:50 Phi:3a6 Pi:3a0 Psi:3a8 Q:51 R:52 Racute:154 Rcaron:158 Rfraktur:211c Rho:3a1 S:53 SF010000:250c SF020000:2514 SF030000:2510 SF040000:2518 SF050000:253c SF060000:252c SF070000:2534 SF080000:251c SF090000:2524 SF100000:2500 SF110000:2502 SF190000:2561 SF200000:2562 SF210000:2556 SF220000:2555 SF230000:2563 SF240000:2551 SF250000:2557 SF260000:255d SF270000:255c SF280000:255b SF360000:255e SF370000:255f SF380000:255a SF390000:2554 SF400000:2569 SF410000:2566 SF420000:2560 SF430000:2550 SF440000:256c SF450000:2567 SF460000:2568 SF470000:2564 SF480000:2565 SF490000:2559 SF500000:2558 SF510000:2552 SF520000:2553 SF530000:256b SF540000:256a Sacute:15a Scaron:160 Scedilla:15e Scircumflex:15c Sigma:3a3 T:54 Tau:3a4 Tbar:166 Tcaron:164 Theta:398 Thorn:de U:55 Uacute:da Ubreve:16c Ucircumflex:db Udieresis:dc Ugrave:d9 Uhorn:1af Uhungarumlaut:170 Umacron:16a Uogonek:172 Upsilon:3a5 Upsilon1:3d2 Upsilondieresis:3ab Upsilontonos:38e Uring:16e Utilde:168 V:56 W:57 Wacute:1e82 Wcircumflex:174 Wdieresis:1e84 Wgrave:1e80 X:58 Xi:39e Y:59 Yacute:dd Ycircumflex:176 Ydieresis:178 Ygrave:1ef2 Z:5a Zacute:179 Zcaron:17d Zdotaccent:17b Zeta:396 a:61 aacute:e1 abreve:103 acircumflex:e2 acute:b4 acutecomb:301 adieresis:e4 ae:e6 aeacute:1fd agrave:e0 aleph:2135 alpha:3b1 alphatonos:3ac amacron:101 ampersand:26 angle:2220 angleleft:2329 angleright:232a anoteleia:387 aogonek:105 approxequal:2248 aring:e5 aringacute:1fb arrowboth:2194 arrowdblboth:21d4 arrowdbldown:21d3 arrowdblleft:21d0 arrowdblright:21d2 arrowdblup:21d1 arrowdown:2193 arrowleft:2190 arrowright:2192 arrowup:2191 arrowupdn:2195 arrowupdnbse:21a8 asciicircum:5e asciitilde:7e asterisk:2a asteriskmath:2217 at:40 atilde:e3 b:62 backslash:5c bar:7c beta:3b2 block:2588 braceleft:7b braceright:7d bracketleft:5b bracketright:5d breve:2d8 brokenbar:a6 bullet:2022 c:63 cacute:107 caron:2c7 carriagereturn:21b5 ccaron:10d ccedilla:e7 ccircumflex:109 cdotaccent:10b cedilla:b8 cent:a2 chi:3c7 circle:25cb circlemultiply:2297 circleplus:2295 circumflex:2c6 club:2663 colon:3a colonmonetary:20a1 comma:2c congruent:2245 copyright:a9 currency:a4 d:64 dagger:2020 daggerdbl:2021 dcaron:10f dcroat:111 degree:b0 delta:3b4 diamond:2666 dieresis:a8 dieresistonos:385 divide:f7 dkshade:2593 dnblock:2584 dollar:24 dong:20ab dotaccent:2d9 dotbelowcomb:323 dotlessi:131 dotmath:22c5 e:65 eacute:e9 ebreve:115 ecaron:11b ecircumflex:ea edieresis:eb edotaccent:117 egrave:e8 eight:38 element:2208 ellipsis:2026 emacron:113 emdash:2014 emptyset:2205 endash:2013 eng:14b eogonek:119 epsilon:3b5 epsilontonos:3ad equal:3d equivalence:2261 estimated:212e eta:3b7 etatonos:3ae eth:f0 exclam:21 exclamdbl:203c exclamdown:a1 existential:2203 f:66 female:2640 ff:fb00 ffi:fb03 ffl:fb04 fi:fb01 figuredash:2012 filledbox:25a0 filledrect:25ac five:35 fiveeighths:215d fl:fb02 florin:192 four:34 fraction:2044 franc:20a3 g:67 gamma:3b3 gbreve:11f gcaron:1e7 gcircumflex:11d gdotaccent:121 germandbls:df gradient:2207 grave:60 gravecomb:300 greater:3e greaterequal:2265 guillemotleft:ab guillemotright:bb guilsinglleft:2039 guilsinglright:203a h:68 hbar:127 hcircumflex:125 heart:2665 hookabovecomb:309 house:2302 hungarumlaut:2dd hyphen:2d i:69 iacute:ed ibreve:12d icircumflex:ee idieresis:ef igrave:ec ij:133 imacron:12b infinity:221e integral:222b integralbt:2321 integraltp:2320 intersection:2229 invbullet:25d8 invcircle:25d9 invsmileface:263b iogonek:12f iota:3b9 iotadieresis:3ca iotadieresistonos:390 iotatonos:3af itilde:129 j:6a jcircumflex:135 k:6b kappa:3ba kgreenlandic:138 l:6c lacute:13a lambda:3bb lcaron:13e ldot:140 less:3c lessequal:2264 lfblock:258c lira:20a4 logicaland:2227 logicalnot:ac logicalor:2228 longs:17f lozenge:25ca lslash:142 ltshade:2591 m:6d macron:af male:2642 middot:b7 minus:2212 minute:2032 mu:b5 multiply:d7 musicalnote:266a musicalnotedbl:266b n:6e nacute:144 napostrophe:149 nbspace:a0 ncaron:148 nine:39 notelement:2209 notequal:2260 notsubset:2284 ntilde:f1 nu:3bd numbersign:23 o:6f oacute:f3 obreve:14f ocircumflex:f4 odieresis:f6 oe:153 ogonek:2db ograve:f2 ohorn:1a1 ohungarumlaut:151 omacron:14d omega:3c9 omega1:3d6 omegatonos:3ce omicron:3bf omicrontonos:3cc one:31 onedotenleader:2024 oneeighth:215b onehalf:bd onequarter:bc onethird:2153 openbullet:25e6 ordfeminine:aa ordmasculine:ba orthogonal:221f oslash:f8 oslashacute:1ff otilde:f5 p:70 paragraph:b6 parenleft:28 parenright:29 partialdiff:2202 percent:25 period:2e periodcentered:b7 perpendicular:22a5 perthousand:2030 peseta:20a7 phi:3c6 phi1:3d5 pi:3c0 plus:2b plusminus:b1 prescription:211e product:220f propersubset:2282 propersuperset:2283 proportional:221d psi:3c8 q:71 question:3f questiondown:bf quotedbl:22 quotedblbase:201e quotedblleft:201c quotedblright:201d quoteleft:2018 quotereversed:201b quoteright:2019 quotesinglbase:201a quotesingle:27 r:72 racute:155 radical:221a rcaron:159 reflexsubset:2286 reflexsuperset:2287 registered:ae revlogicalnot:2310 rho:3c1 ring:2da rtblock:2590 s:73 sacute:15b scaron:161 scedilla:15f scircumflex:15d second:2033 section:a7 semicolon:3b seven:37 seveneighths:215e sfthyphen:ad shade:2592 sigma:3c3 sigma1:3c2 similar:223c six:36 slash:2f smileface:263a space:20 spade:2660 sterling:a3 suchthat:220b summation:2211 sun:263c t:74 tau:3c4 tbar:167 tcaron:165 therefore:2234 theta:3b8 theta1:3d1 thorn:fe three:33 threeeighths:215c threequarters:be tilde:2dc tildecomb:303 tonos:384 trademark:2122 triagdn:25bc triaglf:25c4 triagrt:25ba triagup:25b2 two:32 twodotenleader:2025 twothirds:2154 u:75 uacute:fa ubreve:16d ucircumflex:fb udieresis:fc ugrave:f9 uhorn:1b0 uhungarumlaut:171 umacron:16b underscore:5f underscoredbl:2017 union:222a universal:2200 uogonek:173 upblock:2580 upsilon:3c5 upsilondieresis:3cb upsilondieresistonos:3b0 upsilontonos:3cd uring:16f utilde:169 v:76 w:77 wacute:1e83 wcircumflex:175 wdieresis:1e85 weierstrass:2118 wgrave:1e81 x:78 xi:3be y:79 yacute:fd ycircumflex:177 ydieresis:ff yen:a5 ygrave:1ef3 z:7a zacute:17a zcaron:17e zdotaccent:17c zero:30 zeta:3b6";
/* ---------- PDF: Schutz ohne Passwort (MD5, RC4, AES) ---------- */
function md5(m){
  const K=md5.K||(md5.K=Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296)>>>0)),S=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  const n=m.length,len=((n+8)>>>6)+1,w=new Uint32Array(len*16);
  for(let i=0;i<n;i++)w[i>>2]|=m[i]<<((i&3)*8);
  w[n>>2]|=0x80<<((n&3)*8);w[len*16-2]=(n*8)>>>0;w[len*16-1]=Math.floor(n/536870912);
  let a=0x67452301,b=0xefcdab89,c=0x98badcfe,d=0x10325476;
  for(let o=0;o<w.length;o+=16){
    let A=a,B=b,C=c,D=d;
    for(let i=0;i<64;i++){
      let f,g;
      if(i<16){f=(B&C)|(~B&D);g=i;}else if(i<32){f=(D&B)|(~D&C);g=(5*i+1)&15;}else if(i<48){f=B^C^D;g=(3*i+5)&15;}else{f=C^(B|~D);g=(7*i)&15;}
      const x=(A+f+K[i]+w[o+g])|0,s=S[(i>>4)*4+(i&3)];A=D;D=C;C=B;B=(B+((x<<s)|(x>>>(32-s))))|0;
    }
    a=(a+A)|0;b=(b+B)|0;c=(c+C)|0;d=(d+D)|0;
  }
  const out=new Uint8Array(16);[a,b,c,d].forEach((v,i)=>{out[i*4]=v&255;out[i*4+1]=(v>>>8)&255;out[i*4+2]=(v>>>16)&255;out[i*4+3]=(v>>>24)&255;});
  return out;
}
function rc4(key,data){
  const s=new Uint8Array(256),out=new Uint8Array(data.length);for(let i=0;i<256;i++)s[i]=i;
  for(let i=0,j=0;i<256;i++){j=(j+s[i]+key[i%key.length])&255;const t=s[i];s[i]=s[j];s[j]=t;}
  for(let k=0,i=0,j=0;k<data.length;k++){i=(i+1)&255;j=(j+s[i])&255;const t=s[i];s[i]=s[j];s[j]=t;out[k]=data[k]^s[(s[i]+s[j])&255];}
  return out;
}
const AES=(()=>{
  const S=new Uint8Array(256),SI=new Uint8Array(256);let p=1,q=1;
  do{p=(p^(p<<1)^(p&128?0x1b:0))&255;q=(q^(q<<1))&255;q=(q^(q<<2))&255;q=(q^(q<<4))&255;if(q&128)q^=9;
    const x=(q^(q<<1|q>>7)^(q<<2|q>>6)^(q<<3|q>>5)^(q<<4|q>>4))&255;S[p]=x^0x63;}while(p!==1);
  S[0]=0x63;for(let i=0;i<256;i++)SI[S[i]]=i;
  const mul=(a,b)=>{let r=0;while(b){if(b&1)r^=a;a=(a<<1)^(a&128?0x11b:0);b>>=1;}return r&255;};
  const M=[9,11,13,14].map(k=>Uint8Array.from({length:256},(_,i)=>mul(i,k)));
  function expand(key){
    const nk=key.length/4,nr=nk+6,w=new Uint8Array(16*(nr+1));w.set(key);let rc=1;
    for(let i=nk;i<4*(nr+1);i++){
      let t=[w[4*i-4],w[4*i-3],w[4*i-2],w[4*i-1]];
      if(i%nk===0){t=[S[t[1]]^rc,S[t[2]],S[t[3]],S[t[0]]];rc=mul(rc,2);}else if(nk>6&&i%nk===4)t=t.map(v=>S[v]);
      for(let k=0;k<4;k++)w[4*i+k]=w[4*(i-nk)+k]^t[k];
    }
    return {w,nr};
  }
  function block(ks,inp,o,out,oo){
    const {w,nr}=ks,s=new Uint8Array(16),t=new Uint8Array(16);
    for(let i=0;i<16;i++)s[i]=inp[o+i]^w[nr*16+i];
    for(let r=nr-1;r>=0;r--){
      for(let c=0;c<4;c++)for(let row=0;row<4;row++)t[((c+row)&3)*4+row]=SI[s[c*4+row]];
      for(let i=0;i<16;i++)t[i]^=w[r*16+i];
      if(r===0){s.set(t);break;}
      for(let c=0;c<4;c++){const a=t[c*4],b=t[c*4+1],d=t[c*4+2],e=t[c*4+3];
        s[c*4]=M[3][a]^M[1][b]^M[2][d]^M[0][e];s[c*4+1]=M[0][a]^M[3][b]^M[1][d]^M[2][e];s[c*4+2]=M[2][a]^M[0][b]^M[3][d]^M[1][e];s[c*4+3]=M[1][a]^M[2][b]^M[0][d]^M[3][e];}
    }
    for(let i=0;i<16;i++)out[oo+i]=s[i];
  }
  /* CBC, the first 16 bytes are the start value, the end carries the padding */
  function cbc(key,data){
    if(data.length<32)return new Uint8Array(0);
    const ks=expand(key),n=(data.length>>4)-1,out=new Uint8Array(n*16);
    for(let i=0;i<n;i++){block(ks,data,16+i*16,out,i*16);for(let k=0;k<16;k++)out[i*16+k]^=data[i*16+k];}
    const pad=out[out.length-1];return pad>=1&&pad<=16?out.subarray(0,out.length-pad):out;
  }
  function forward(ks,s){
    const {w,nr}=ks,t=new Uint8Array(16);
    for(let i=0;i<16;i++)s[i]^=w[i];
    for(let r=1;r<=nr;r++){
      for(let c=0;c<4;c++)for(let row=0;row<4;row++)t[c*4+row]=S[s[((c+row)&3)*4+row]];
      if(r===nr)s.set(t);
      else for(let c=0;c<4;c++){const a=t[c*4],b=t[c*4+1],d=t[c*4+2],e=t[c*4+3];
        s[c*4]=mul(a,2)^mul(b,3)^d^e;s[c*4+1]=a^mul(b,2)^mul(d,3)^e;s[c*4+2]=a^b^mul(d,2)^mul(e,3);s[c*4+3]=mul(a,3)^b^d^mul(e,2);}
      for(let i=0;i<16;i++)s[i]^=w[r*16+i];
    }
  }
  /* CBC without padding: encrypt (for the key of revision 6) and decrypt with a given start value */
  function enc(key,iv,data){const ks=expand(key),out=new Uint8Array(data.length),s=new Uint8Array(16);let prev=iv;for(let o=0;o+16<=data.length;o+=16){for(let i=0;i<16;i++)s[i]=data[o+i]^prev[i];forward(ks,s);out.set(s,o);prev=out.subarray(o,o+16);}return out;}
  function dec(key,iv,data){const ks=expand(key),out=new Uint8Array(data.length);for(let o=0;o+16<=data.length;o+=16){block(ks,data,o,out,o);for(let i=0;i<16;i++)out[o+i]^=o?data[o-16+i]:iv[i];}return out;}
  return {cbc,block,expand,enc,dec};
})();
/* SHA-2 for PDFs protected with AES-256 (revision 5 and 6); the long variants use BigInt without literals, so older engines still load the page */
const SHA_K256="428a2f9871374491b5c0fbcfe9b5dba53956c25b59f111f1923f82a4ab1c5ed5d807aa9812835b01243185be550c7dc372be5d7480deb1fe9bdc06a7c19bf174e49b69c1efbe47860fc19dc6240ca1cc2de92c6f4a7484aa5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a7914706ca63511429296727b70a852e1b21384d2c6dfc53380d13650a7354766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819d6990624f40e3585106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f682e6ff3748f82ee78a5636f84c878148cc7020890befffaa4506cebbef9a3f7c67178f2",SHA_H256="6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19",SHA_K512="428a2f98d728ae227137449123ef65cdb5c0fbcfec4d3b2fe9b5dba58189dbbc3956c25bf348b53859f111f1b605d019923f82a4af194f9bab1c5ed5da6d8118d807aa98a303024212835b0145706fbe243185be4ee4b28c550c7dc3d5ffb4e272be5d74f27b896f80deb1fe3b1696b19bdc06a725c71235c19bf174cf692694e49b69c19ef14ad2efbe4786384f25e30fc19dc68b8cd5b5240ca1cc77ac9c652de92c6f592b02754a7484aa6ea6e4835cb0a9dcbd41fbd476f988da831153b5983e5152ee66dfaba831c66d2db43210b00327c898fb213fbf597fc7beef0ee4c6e00bf33da88fc2d5a79147930aa72506ca6351e003826f142929670a0e6e7027b70a8546d22ffc2e1b21385c26c9264d2c6dfc5ac42aed53380d139d95b3df650a73548baf63de766a0abb3c77b2a881c2c92e47edaee692722c851482353ba2bfe8a14cf10364a81a664bbc423001c24b8b70d0f89791c76c51a30654be30d192e819d6ef5218d69906245565a910f40e35855771202a106aa07032bbd1b819a4c116b8d2d0c81e376c085141ab532748774cdf8eeb9934b0bcb5e19b48a8391c0cb3c5c95a634ed8aa4ae3418acb5b9cca4f7763e373682e6ff3d6b2b8a3748f82ee5defb2fc78a5636f43172f6084c87814a1f0ab728cc702081a6439ec90befffa23631e28a4506cebde82bde9bef9a3f7b2c67915c67178f2e372532bca273eceea26619cd186b8c721c0c207eada7dd6cde0eb1ef57d4f7fee6ed17806f067aa72176fba0a637dc5a2c898a6113f9804bef90dae1b710b35131c471b28db77f523047d8432caab7b40c724933c9ebe0a15c9bebc431d67c49c100d4c4cc5d4becb3e42b6597f299cfc657e2a5fcb6fab3ad6faec6c44198c4a475817",SHA_H512="6a09e667f3bcc908bb67ae8584caa73b3c6ef372fe94f82ba54ff53a5f1d36f1510e527fade682d19b05688c2b3e6c1f1f83d9abfb41bd6b5be0cd19137e2179",SHA_H384="cbbb9d5dc1059ed8629a292a367cd5079159015a3070dd17152fecd8f70e593967332667ffc00b318eb44a8768581511db0c2e0d64f98fa747b5481dbefa4fa4";
function sha256(m){
  const K=sha256.K||(sha256.K=SHA_K256.match(/.{8}/g).map(h=>parseInt(h,16))),H=SHA_H256.match(/.{8}/g).map(h=>parseInt(h,16)|0);
  const n=m.length,len=((n+8)>>>6)+1,b=new Uint8Array(len*64),w=new Int32Array(64);b.set(m);b[n]=128;
  const bits=n*8;b[len*64-4]=bits>>>24;b[len*64-3]=(bits>>>16)&255;b[len*64-2]=(bits>>>8)&255;b[len*64-1]=bits&255;
  const r=(x,k)=>(x>>>k)|(x<<(32-k));
  for(let o=0;o<b.length;o+=64){
    for(let i=0;i<16;i++)w[i]=b[o+i*4]<<24|b[o+i*4+1]<<16|b[o+i*4+2]<<8|b[o+i*4+3];
    for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(r(x,7)^r(x,18)^(x>>>3))+w[i-7]+(r(y,17)^r(y,19)^(y>>>10)))|0;}
    let [a,c,d,e,f,g,h,j]=H;
    for(let i=0;i<64;i++){const t1=(j+(r(f,6)^r(f,11)^r(f,25))+((f&g)^(~f&h))+K[i]+w[i])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&c)^(a&d)^(c&d)))|0;j=h;h=g;g=f;f=(e+t1)|0;e=d;d=c;c=a;a=(t1+t2)|0;}
    [a,c,d,e,f,g,h,j].forEach((v,i)=>{H[i]=(H[i]+v)|0;});
  }
  const out=new Uint8Array(32);H.forEach((v,i)=>{out[i*4]=v>>>24;out[i*4+1]=(v>>>16)&255;out[i*4+2]=(v>>>8)&255;out[i*4+3]=v&255;});return out;
}
function sha512(m,short){
  const B=BigInt,M=(B(1)<<B(64))-B(1),K=sha512.K||(sha512.K=SHA_K512.match(/.{16}/g).map(h=>B("0x"+h))),H=(short?SHA_H384:SHA_H512).match(/.{16}/g).map(h=>B("0x"+h));
  const n=m.length,len=((n+16)>>>7)+1,b=new Uint8Array(len*128),w=new Array(80);b.set(m);b[n]=128;
  const bits=n*8;b[len*128-4]=bits>>>24;b[len*128-3]=(bits>>>16)&255;b[len*128-2]=(bits>>>8)&255;b[len*128-1]=bits&255;
  const r=(x,k)=>((x>>B(k))|(x<<B(64-k)))&M,s=(x,k)=>x>>B(k);
  for(let o=0;o<b.length;o+=128){
    for(let i=0;i<16;i++){let v=B(0);for(let k=0;k<8;k++)v=(v<<B(8))|B(b[o+i*8+k]);w[i]=v;}
    for(let i=16;i<80;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(r(x,1)^r(x,8)^s(x,7))+w[i-7]+(r(y,19)^r(y,61)^s(y,6)))&M;}
    let [a,c,d,e,f,g,h,j]=H;
    for(let i=0;i<80;i++){const t1=(j+(r(f,14)^r(f,18)^r(f,41))+((f&g)^((f^M)&h))+K[i]+w[i])&M,t2=((r(a,28)^r(a,34)^r(a,39))+((a&c)^(a&d)^(c&d)))&M;j=h;h=g;g=f;f=(e+t1)&M;e=d;d=c;c=a;a=(t1+t2)&M;}
    [a,c,d,e,f,g,h,j].forEach((v,i)=>{H[i]=(H[i]+v)&M;});
  }
  const out=new Uint8Array(short?48:64);for(let i=0;i<out.length;i++)out[i]=Number((H[i>>3]>>B(56-8*(i&7)))&B(255));return out;
}
const PAD=Uint8Array.of(0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A);
const cat=(...parts)=>{const out=new Uint8Array(parts.reduce((n,x)=>n+x.length,0));let o=0;for(const x of parts){out.set(x,o);o+=x.length;}return out;};

/* ---------- PDF: Objekte lesen ---------- */
const WS=new Uint8Array(256),DELIM=new Uint8Array(256);[0,9,10,12,13,32].forEach(c=>WS[c]=1);for(const c of "()<>[]{}/%")DELIM[c.charCodeAt(0)]=1;
class Ref{constructor(n,g){this.n=n;this.g=g;}}
class PStr{constructor(s){this.s=s;}}
class Op{constructor(k){this.k=k;}}
class PStream{constructor(dict,start,end,num,gen){this.dict=dict;this.start=start;this.end=end;this.num=num;this.gen=gen;}}
const EOF={},DICT_END={},ARR_END={};
const isName=x=>typeof x==="string";
class Lexer{
  constructor(b,p,end){this.b=b;this.p=p||0;this.end=end==null?b.length:end;}
  ws(){const b=this.b;for(;;){while(this.p<this.end&&WS[b[this.p]])this.p++;if(this.p<this.end&&b[this.p]===37){while(this.p<this.end&&b[this.p]!==10&&b[this.p]!==13)this.p++;}else return;}}
  word(){const b=this.b,a=this.p;while(this.p<this.end&&!WS[b[this.p]]&&!DELIM[b[this.p]])this.p++;let s="";for(let i=a;i<this.p;i++)s+=String.fromCharCode(b[i]);return s;}
  obj(depth){
    depth=depth||0;if(depth>60)throw new LesenFehler("tiefe");
    const b=this.b;
    for(;;){
      this.ws();if(this.p>=this.end)return EOF;
      const c=b[this.p];
      if(c===47){this.p++;const w=this.word();return "/"+(w.indexOf("#")<0?w:w.replace(/#([0-9a-fA-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16))));}
      if(c===40)return this.lit();
      if(c===60){
        if(b[this.p+1]===60){
          this.p+=2;const d=Object.create(null);
          for(;;){const k=this.obj(depth+1);if(k===DICT_END||k===EOF)break;if(!isName(k))continue;const v=this.obj(depth+1);if(v===DICT_END||v===EOF)break;if(v!==ARR_END)d[k.slice(1)]=v;}
          return d;
        }
        this.p++;let h="";while(this.p<this.end&&b[this.p]!==62){const k=b[this.p++];if((k>=48&&k<=57)||(k>=65&&k<=70)||(k>=97&&k<=102))h+=String.fromCharCode(k);}
        this.p++;if(h.length&1)h+="0";let s="";for(let i=0;i<h.length;i+=2)s+=String.fromCharCode(parseInt(h.substr(i,2),16));return new PStr(s);
      }
      if(c===91){this.p++;const a=[];for(;;){const v=this.obj(depth+1);if(v===ARR_END||v===EOF)break;if(v!==DICT_END)a.push(v);}return a;}
      if(c===62){if(b[this.p+1]===62){this.p+=2;return DICT_END;}this.p++;continue;}
      if(c===93){this.p++;return ARR_END;}
      if(c===41||c===123||c===125){this.p++;continue;}
      const w=this.word();if(!w){this.p++;continue;}
      if(/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)){
        if(/^\d+$/.test(w)){
          const save=this.p;this.ws();const g=this.word();
          if(/^\d+$/.test(g)){this.ws();if(b[this.p]===82&&(this.p+1>=this.end||WS[b[this.p+1]]||DELIM[b[this.p+1]])){this.p++;return new Ref(Number(w),Number(g));}}
          this.p=save;
        }
        return Number(w);
      }
      if(w==="true")return true;if(w==="false")return false;if(w==="null")return null;
      if(/^[+-]?[\d.]+[+-][\d.]*$/.test(w)||/^[+-][+-]/.test(w)){const n=parseFloat(w.replace(/^[+-]+/,m=>m[m.length-1]));return isNaN(n)?0:n;}
      return new Op(w);
    }
  }
  lit(){
    const b=this.b,out=[];let depth=1;this.p++;
    while(this.p<this.end){
      let c=b[this.p++];
      if(c===92){
        c=b[this.p++];
        if(c===110)out.push(10);else if(c===114)out.push(13);else if(c===116)out.push(9);else if(c===98)out.push(8);else if(c===102)out.push(12);
        else if(c>=48&&c<=55){let v=c-48;for(let k=0;k<2&&b[this.p]>=48&&b[this.p]<=55;k++)v=v*8+b[this.p++]-48;out.push(v&255);}
        else if(c===13){if(b[this.p]===10)this.p++;}else if(c===10){}
        else if(c!==undefined)out.push(c);
      }else if(c===40){depth++;out.push(c);}
      else if(c===41){if(--depth===0)break;out.push(c);}
      else if(c===13){if(b[this.p]===10)this.p++;out.push(10);}
      else out.push(c);
    }
    let s="";for(let i=0;i<out.length;i+=8192)s+=String.fromCharCode.apply(null,out.slice(i,i+8192));return new PStr(s);
  }
}
function predictor(d,parms){
  const pred=Number(parms.Predictor)||1;if(pred<2)return d;
  const colors=Number(parms.Colors)||1,bpc=Number(parms.BitsPerComponent)||8,cols=Number(parms.Columns)||1,bpp=Math.max(1,(colors*bpc+7)>>3),row=(colors*bpc*cols+7)>>3;
  if(pred===2){const out=d.slice();for(let r=0;r+row<=out.length;r+=row)for(let i=bpp;i<row;i++)out[r+i]=(out[r+i]+out[r+i-bpp])&255;return out;}
  const rows=Math.floor(d.length/(row+1)),out=new Uint8Array(rows*row);
  for(let r=0;r<rows;r++){
    const t=d[r*(row+1)],si=r*(row+1)+1,oi=r*row;
    for(let i=0;i<row;i++){
      const x=d[si+i],a=i>=bpp?out[oi+i-bpp]:0,b=r?out[oi+i-row]:0,c=r&&i>=bpp?out[oi+i-row-bpp]:0;let v=x;
      if(t===1)v=x+a;else if(t===2)v=x+b;else if(t===3)v=x+((a+b)>>1);else if(t===4){const pp=a+b-c,pa=Math.abs(pp-a),pb=Math.abs(pp-b),pc=Math.abs(pp-c);v=x+(pa<=pb&&pa<=pc?a:pb<=pc?b:c);}
      out[oi+i]=v&255;
    }
  }
  return out;
}
function lzw(d,early){
  const out=[];let dict=[],bits=9,buf=0,cnt=0,prev=null;
  const reset=()=>{dict=[];for(let i=0;i<256;i++)dict.push([i]);dict.push(null,null);bits=9;prev=null;};reset();
  for(let i=0;i<d.length;){
    while(cnt<bits&&i<d.length){buf=(buf<<8)|d[i++];cnt+=8;}
    if(cnt<bits)break;
    const code=(buf>>>(cnt-bits))&((1<<bits)-1);cnt-=bits;buf&=(1<<cnt)-1;
    if(code===256){reset();continue;}if(code===257)break;
    let e;
    if(code<dict.length&&dict[code])e=dict[code];else if(prev&&code===dict.length)e=prev.concat(prev[0]);else break;
    for(const x of e)out.push(x);
    if(prev)dict.push(prev.concat(e[0]));
    prev=e;if(out.length>MAX_OUT)throw new LesenFehler("zu-gross");
    const n=dict.length+(early?1:0);bits=n>=2048?12:n>=1024?11:n>=512?10:9;
  }
  return Uint8Array.from(out);
}
function a85(d){
  const out=[];let n=0,v=0;
  for(let i=0;i<d.length;i++){
    const c=d[i];if(WS[c])continue;if(c===126)break;
    if(c===122&&n===0){out.push(0,0,0,0);continue;}
    if(c<33||c>117)continue;
    v=v*85+(c-33);if(++n===5){out.push((v>>>24)&255,(v>>>16)&255,(v>>>8)&255,v&255);n=0;v=0;}
  }
  if(n>1){for(let k=n;k<5;k++)v=v*85+84;for(let k=0;k<n-1;k++)out.push((Math.floor(v/Math.pow(256,3-k)))&255);}
  return Uint8Array.from(out);
}
function ahex(d){const out=[];let h=-1;for(let i=0;i<d.length;i++){const c=d[i];if(c===62)break;const v=c>=48&&c<=57?c-48:c>=65&&c<=70?c-55:c>=97&&c<=102?c-87:-1;if(v<0)continue;if(h<0)h=v;else{out.push(h*16+v);h=-1;}}if(h>=0)out.push(h*16);return Uint8Array.from(out);}
function runlen(d){const out=[];for(let i=0;i<d.length;){const n=d[i++];if(n===128)break;if(n<128){for(let k=0;k<=n&&i<d.length;k++)out.push(d[i++]);}else{const c=d[i++];for(let k=0;k<257-n;k++)out.push(c);}}return Uint8Array.from(out);}
const IDENT=[1,0,0,1,0,0];
const mmul=(m,n)=>[m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
const num=(x,d)=>typeof x==="number"&&isFinite(x)?x:(d||0);
let GLYPHS=null;
function glyph(name){
  if(!GLYPHS){GLYPHS=new Map();for(const e of GLYPH_NAMES.split(" ")){const i=e.indexOf(":");GLYPHS.set(e.slice(0,i),String.fromCodePoint(parseInt(e.slice(i+1),16)));}}
  const one=n=>{
    if(GLYPHS.has(n))return GLYPHS.get(n);
    let m=/^uni((?:[0-9A-F]{4})+)$/.exec(n);if(m){let s="";for(let i=0;i<m[1].length;i+=4)s+=String.fromCharCode(parseInt(m[1].substr(i,4),16));return s;}
    m=/^u([0-9A-F]{4,6})$/.exec(n);if(m){const c=parseInt(m[1],16);return c<=0x10ffff&&(c<0xd800||c>0xdfff)?String.fromCodePoint(c):"\uFFFD";}
    return "\uFFFD";
  };
  name=name.split(".")[0];if(!name)return "\uFFFD";
  return name.indexOf("_")>0?name.split("_").map(one).join(""):one(name);
}
class Pdf{
  constructor(bytes){
    this.b=bytes;this.s=latin1(bytes);this.objs=new Map();this.crypt=null;this.fonts=new Map();this.ops=0;
    if(this.s.lastIndexOf("%PDF-",1024)<0)throw new LesenFehler("kein-pdf");
    this.scan();this.findTrailer();this.setupCrypt();this.objStreams();
  }
  streamAt(dict,p,n,g){
    /* p: just behind the dictionary. Returns the stream and where it ends, or null */
    const b=this.b,s=this.s;let q=p;while(q<b.length&&WS[b[q]])q++;
    if(!s.startsWith("stream",q))return null;
    q+=6;if(b[q]===13)q++;if(b[q]===10)q++;
    let end=-1;const len=dict.Length;
    if(typeof len==="number"&&len>=0&&q+len<=b.length){let e=q+len;while(e<b.length&&WS[b[e]])e++;if(s.startsWith("endstream",e))end=q+len;}
    if(end<0){let e=s.indexOf("endstream",q);if(e<0)e=b.length;end=e;if(end>q&&b[end-1]===10)end--;if(end>q&&b[end-1]===13)end--;}
    return new PStream(dict,q,end,n,g);
  }
  scan(){
    const s=this.s,re=/(\d{1,10})[\x00\t\n\f\r ]+(\d{1,5})[\x00\t\n\f\r ]+obj(?![A-Za-z0-9])/g;let m;
    while((m=re.exec(s))){
      if(m.index>0&&/[0-9A-Za-z.+\-]/.test(s[m.index-1]))continue;
      const n=Number(m[1]),g=Number(m[2]),lx=new Lexer(this.b,m.index+m[0].length);let val;
      try{val=lx.obj();}catch(e){continue;}
      if(val===EOF||val===DICT_END||val===ARR_END||val instanceof Op)val=null;
      if(val&&typeof val==="object"&&!Array.isArray(val)&&!(val instanceof PStr)&&!(val instanceof Ref)){const st=this.streamAt(val,lx.p,n,g);if(st){val=st;lx.p=st.end;}}
      this.objs.set(n,{pos:m.index,gen:g,val,dec:false});
      re.lastIndex=Math.max(re.lastIndex,lx.p);
      if(this.objs.size>2000000)throw new LesenFehler("zu-gross");
    }
  }
  findTrailer(){
    const t=Object.create(null),s=this.s,cands=[];let i=-1;
    while((i=s.indexOf("trailer",i+1))>=0){try{const d=new Lexer(this.b,i+7).obj();if(d&&typeof d==="object"&&!Array.isArray(d)&&d!==EOF)cands.push([i,d]);}catch(e){}}
    for(const [,e] of this.objs)if(e.val instanceof PStream&&e.val.dict.Type==="/XRef")cands.push([e.pos,e.val.dict]);
    cands.sort((a,b)=>a[0]-b[0]);
    for(const [,d] of cands)for(const k of ["Root","Encrypt","ID"])if(d[k]!==undefined)t[k]=d[k];
    if(t.Root===undefined)for(const [n,e] of this.objs){const d=e.val instanceof PStream?null:e.val;if(d&&typeof d==="object"&&d.Type==="/Catalog"){t.Root=new Ref(n,e.gen);}}
    this.trailer=t;
  }
  setupCrypt(){
    let enc=this.trailer.Encrypt;if(enc===undefined||enc===null)return;
    if(enc instanceof Ref){const e=this.objs.get(enc.n);if(!e)throw new LesenFehler("geschuetzt");e.dec=true;enc=e.val;}
    if(!enc||typeof enc!=="object")throw new LesenFehler("geschuetzt");
    if(enc.Filter!=="/Standard")throw new LesenFehler("geschuetzt");
    const V=num(enc.V),R=num(enc.R);
    if(V===5&&(R===5||R===6)){
      /* AES-256: the key is in UE, wrapped with a key made from the (empty) password */
      if(!(enc.U instanceof PStr)||!(enc.UE instanceof PStr)||enc.U.s.length<48||enc.UE.s.length<32)throw new LesenFehler("geschuetzt");
      const U=bytesOf(enc.U.s),UE=bytesOf(enc.UE.s).subarray(0,32),none=new Uint8Array(0);
      const hash=salt=>{
        let K=sha256(cat(none,salt));if(R===5)return K;
        for(let i=0;;i++){
          const K1=new Uint8Array(K.length*64);for(let k=0;k<64;k++)K1.set(K,k*K.length);
          const E=AES.enc(K.subarray(0,16),K.subarray(16,32),K1);let mod=0;for(let k=0;k<16;k++)mod+=E[k];mod%=3;
          K=mod===0?sha256(E):sha512(E,mod===1);
          if(i>=63&&E[E.length-1]<=i-32)break;
          if(i>2000)throw new LesenFehler("geschuetzt");
        }
        return K.subarray(0,32);
      };
      if(typeof BigInt!=="function"&&R===6)throw new LesenFehler("geschuetzt-neu");
      if(!hash(U.subarray(32,40)).every((v,i)=>v===U[i]))throw new LesenFehler("passwort");
      const key=AES.dec(hash(U.subarray(40,48)),new Uint8Array(16),UE),cf=this.resolve(enc.CF)||{};
      const how=name=>{if(!isName(name)||name==="/Identity")return "none";const c=this.resolve(cf[name.slice(1)])||{};return c.CFM==="/AESV3"||c.CFM==="/AESV2"?"aes":"none";};
      this.crypt={key,n:32,stm:how(enc.StmF),str:how(enc.StrF),meta:enc.EncryptMetadata!==false,v5:true};return;
    }
    if(V>=5||R>=5)throw new LesenFehler("geschuetzt-neu");if(V<1||R<2||!(enc.O instanceof PStr)||!(enc.U instanceof PStr))throw new LesenFehler("geschuetzt");
    let n=V===1?5:Math.max(5,Math.min(16,num(enc.Length,40)>>3)),stm="rc4",str="rc4";
    if(V===4){
      const cf=this.resolve(enc.CF)||{},how=name=>{if(!isName(name)||name==="/Identity")return "none";const c=this.resolve(cf[name.slice(1)])||{};return c.CFM==="/AESV2"?"aes":c.CFM==="/V2"?"rc4":"none";};
      stm=how(enc.StmF);str=how(enc.StrF);n=16;
    }
    const P=num(enc.P)|0,idv=this.trailer.ID,id0=Array.isArray(idv)&&idv[0] instanceof PStr?bytesOf(idv[0].s):new Uint8Array(0),O=bytesOf(enc.O.s),U=bytesOf(enc.U.s),meta=enc.EncryptMetadata!==false;
    let key=md5(cat(PAD,O.subarray(0,32),Uint8Array.of(P&255,(P>>8)&255,(P>>16)&255,(P>>24)&255),id0,R>=4&&!meta?Uint8Array.of(255,255,255,255):new Uint8Array(0)));
    if(R>=3)for(let i=0;i<50;i++)key=md5(key.subarray(0,n));
    key=key.slice(0,n);
    let okU;
    if(R===2){const x=rc4(key,PAD);okU=x.every((v,i)=>v===U[i]);}
    else{let x=rc4(key,md5(cat(PAD,id0)));for(let i=1;i<=19;i++)x=rc4(key.map(v=>v^i),x);okU=x.every((v,i)=>v===U[i]);}
    if(!okU)throw new LesenFehler("passwort");
    this.crypt={key,n,stm,str,meta};
  }
  decrypt(how,data,n,g){
    if(how==="none"||!this.crypt)return data;
    const c=this.crypt;if(c.v5)return AES.cbc(c.key,data);
    const k=md5(cat(c.key,Uint8Array.of(n&255,(n>>8)&255,(n>>16)&255,g&255,(g>>8)&255),how==="aes"?Uint8Array.of(0x73,0x41,0x6C,0x54):new Uint8Array(0))).subarray(0,Math.min(c.n+5,16));
    return how==="aes"?AES.cbc(k,data):rc4(k,data);
  }
  decStrings(v,n,g,depth){
    if(depth>40||!v||typeof v!=="object")return;
    if(v instanceof PStr){v.s=latin1(this.decrypt(this.crypt.str,bytesOf(v.s),n,g));return;}
    if(v instanceof Ref)return;
    if(v instanceof PStream){this.decStrings(v.dict,n,g,depth+1);return;}
    if(Array.isArray(v)){for(const x of v)this.decStrings(x,n,g,depth+1);return;}
    for(const k in v)this.decStrings(v[k],n,g,depth+1);
  }
  objStreams(){
    const list=[...this.objs.values()].filter(e=>e.val instanceof PStream&&e.val.dict.Type==="/ObjStm").sort((a,b)=>a.pos-b.pos);
    for(const e of list){
      let data;try{data=this.data(e.val);}catch(x){continue;}
      const N=num(e.val.dict.N),first=num(e.val.dict.First),lx=new Lexer(data,0,Math.min(first,data.length));
      for(let i=0;i<N;i++){
        const n=lx.obj(),off=lx.obj();if(typeof n!=="number"||typeof off!=="number")break;
        const old=this.objs.get(n);if(old&&old.pos>e.pos)continue;
        this.objs.set(n,{pos:e.pos,gen:0,val:undefined,lazy:{data,off:first+off},dec:true});
      }
    }
  }
  get(ref){
    const e=this.objs.get(ref.n);if(!e)return null;
    if(e.lazy){const l=e.lazy;e.lazy=null;try{const v=new Lexer(l.data,l.off).obj();e.val=v===EOF||v===DICT_END||v===ARR_END||v instanceof Op?null:v;}catch(x){e.val=null;}}
    if(!e.dec){e.dec=true;if(this.crypt&&this.crypt.str!=="none")this.decStrings(e.val,ref.n,e.gen,0);}
    return e.val;
  }
  resolve(x){for(let i=0;i<40&&x instanceof Ref;i++)x=this.get(x);return x instanceof Ref?null:x;}
  dict(x){x=this.resolve(x);if(x instanceof PStream)return x.dict;return x&&typeof x==="object"&&!Array.isArray(x)&&!(x instanceof PStr)?x:null;}
  data(st){
    let d=this.b.subarray(st.start,st.end);const dict=st.dict;
    if(this.crypt&&st.num!=null&&dict.Type!=="/XRef"&&!(dict.Type==="/Metadata"&&!this.crypt.meta))d=this.decrypt(this.crypt.stm,d,st.num,st.gen);
    let fs=this.resolve(dict.Filter),ps=this.resolve(dict.DecodeParms);
    fs=fs===undefined||fs===null?[]:Array.isArray(fs)?fs:[fs];ps=Array.isArray(ps)?ps:[ps];
    for(let i=0;i<fs.length;i++){
      const f=this.resolve(fs[i]),p=this.dict(ps[i])||{};
      if(f==="/FlateDecode"||f==="/Fl")d=predictor(inflateZlib(d),p);
      else if(f==="/LZWDecode"||f==="/LZW")d=predictor(lzw(d,p.EarlyChange!==0),p);
      else if(f==="/ASCII85Decode"||f==="/A85")d=a85(d);
      else if(f==="/ASCIIHexDecode"||f==="/AHx")d=ahex(d);
      else if(f==="/RunLengthDecode"||f==="/RL")d=runlen(d);
      else if(f==="/Crypt"){}
      else throw new LesenFehler("filter");
    }
    return d;
  }
  /* ----- Schriften ----- */
  toUnicode(st){
    const map=new Map(),lens=new Set();let data;try{data=this.data(st);}catch(e){return null;}
    const lx=new Lexer(data),u16=s=>{if(s.length===1)return s;let o="";for(let i=0;i+1<s.length;i+=2)o+=String.fromCharCode(s.charCodeAt(i)<<8|s.charCodeAt(i+1));return o;},code=s=>{let v=0;for(let i=0;i<s.length;i++)v=v*256+s.charCodeAt(i);return v;};
    let mode="",args=[];
    for(let guard=0;guard<2000000;guard++){
      const t=lx.obj();if(t===EOF)break;
      if(t instanceof Op){
        if(t.k==="begincodespacerange"||t.k==="beginbfchar"||t.k==="beginbfrange"){mode=t.k;args=[];}
        else if(t.k.startsWith("end"))mode="";
        else args=[];
        continue;
      }
      if(!mode)continue;args.push(t);
      if(mode==="begincodespacerange"&&args.length===2){if(args[0] instanceof PStr)lens.add(args[0].s.length);args=[];}
      else if(mode==="beginbfchar"&&args.length===2){if(args[0] instanceof PStr&&args[1] instanceof PStr)map.set(code(args[0].s),u16(args[1].s));args=[];}
      else if(mode==="beginbfrange"&&args.length===3){
        const [lo,hi,dst]=args;args=[];
        if(!(lo instanceof PStr)||!(hi instanceof PStr))continue;
        const a=code(lo.s),b=Math.min(code(hi.s),a+65535);
        if(Array.isArray(dst)){for(let c=a;c<=b&&c-a<dst.length;c++)if(dst[c-a] instanceof PStr)map.set(c,u16(dst[c-a].s));}
        else if(dst instanceof PStr){const base=u16(dst.s);if(!base)continue;const head=base.slice(0,-1),last=base.charCodeAt(base.length-1);for(let c=a;c<=b;c++)map.set(c,head+String.fromCharCode((last+c-a)&0xffff));}
        if(map.size>200000)break;
      }
    }
    return {map,lens};
  }
  font(x){
    const key=x instanceof Ref?x.n:x;if(this.fonts.has(key))return this.fonts.get(key);
    const d=this.dict(x),f={bytes:1,map:null,enc:null,w:null,dw:500,first:0,cid:false};this.fonts.set(key,f);
    if(!d)return f;
    const tu=this.resolve(d.ToUnicode);let lens=null;
    if(tu instanceof PStream){const r=this.toUnicode(tu);if(r&&r.map.size){f.map=r.map;lens=r.lens;}}
    if(d.Subtype==="/Type0"){
      f.cid=true;f.bytes=lens&&lens.size===1&&lens.has(1)?1:2;
      const ds=this.resolve(d.DescendantFonts),desc=this.dict(Array.isArray(ds)?ds[0]:ds)||{};
      f.dw=num(this.resolve(desc.DW),1000);f.w=new Map();
      const W=this.resolve(desc.W);
      if(Array.isArray(W))for(let i=0;i<W.length;){
        const a=this.resolve(W[i]),b=this.resolve(W[i+1]);
        if(Array.isArray(b)){b.forEach((v,k)=>f.w.set(a+k,num(this.resolve(v))));i+=2;}
        else{const v=num(this.resolve(W[i+2]));if(typeof a==="number"&&typeof b==="number"&&b-a<70000)for(let c=a;c<=b;c++)f.w.set(c,v);i+=3;}
        if(f.w.size>200000)break;
      }
      const e=this.resolve(d.Encoding);f.ident=e==="/Identity-H"||e==="/Identity-V";
      return f;
    }
    const fd=this.dict(d.FontDescriptor)||{},base=String(d.BaseFont||"");
    f.first=num(this.resolve(d.FirstChar));const ws=this.resolve(d.Widths);
    if(Array.isArray(ws))f.w=ws.map(v=>num(this.resolve(v)));
    f.dw=num(this.resolve(fd.MissingWidth))||(/Courier/i.test(base)?600:500);
    if(d.Subtype==="/Type3"){const fm=this.resolve(d.FontMatrix);f.ws=Array.isArray(fm)?Math.abs(num(this.resolve(fm[0])))*1000||1:1;}
    let e=this.resolve(d.Encoding),table=d.Subtype==="/TrueType"||(num(this.resolve(fd.Flags))&4)?ENC_WIN:ENC_STD,diff=null;
    if(e instanceof PStream)e=e.dict;
    if(e&&typeof e==="object"&&!isName(e)){diff=this.resolve(e.Differences);e=this.resolve(e.BaseEncoding);}
    if(e==="/WinAnsiEncoding")table=ENC_WIN;else if(e==="/MacRomanEncoding")table=ENC_MAC;else if(e==="/StandardEncoding")table=ENC_STD;
    f.enc=Array.from({length:256},(_,i)=>table[i]);
    if(Array.isArray(diff)){let c=0;for(const v0 of diff){const v=this.resolve(v0);if(typeof v==="number")c=v|0;else if(isName(v)){if(c>=0&&c<256)f.enc[c]=glyph(v.slice(1));c++;}}}
    return f;
  }
  /* ----- Seiten ----- */
  pages(){
    const out=[],seen=new Set(),walk=(x,res,depth)=>{
      if(out.length>=MAX_PAGES||depth>60)return;
      if(x instanceof Ref){if(seen.has(x.n))return;seen.add(x.n);}
      const d=this.dict(x);if(!d)return;
      const r=d.Resources!==undefined?d.Resources:res,kids=this.resolve(d.Kids);
      if(Array.isArray(kids)&&d.Type!=="/Page"){for(const k of kids)walk(k,r,depth+1);}
      else if(d.Contents!==undefined||d.Type==="/Page")out.push({dict:d,res:r});
    };
    const root=this.dict(this.trailer.Root);if(root)walk(root.Pages,undefined,0);
    if(!out.length)for(const [n,e] of [...this.objs].sort((a,b)=>a[0]-b[0])){const d=this.dict(new Ref(n,e.gen));if(d&&d.Type==="/Page"&&out.length<MAX_PAGES)out.push({dict:d,res:d.Resources});}
    return out;
  }
  contents(page){
    const c=this.resolve(page.dict.Contents),list=c instanceof PStream?[c]:Array.isArray(c)?c.map(x=>this.resolve(x)).filter(x=>x instanceof PStream):[],parts=[];
    for(const st of list){try{parts.push(this.data(st),Uint8Array.of(10));}catch(e){if(e.code==="zu-gross")throw e;}}
    return cat(...parts);
  }
  pageText(page){
    const T={out:[],u:0,v:0,fs:0,dx:1,dy:0,any:false};
    this.run(this.contents(page),page.res,IDENT,0,T);
    return T.out.join("");
  }
  run(data,resIn,ctm0,depth,T){
    const res=this.dict(resIn)||{},fontDict=this.dict(res.Font)||{},xobj=this.dict(res.XObject)||{},lx=new Lexer(data),st=[];
    let g={ctm:ctm0,font:null,size:0,tc:0,tw:0,th:1,tl:0},tm=IDENT,tlm=IDENT;const stack=[];
    const show=s=>{
      const f=g.font;if(!f||!(s instanceof PStr))return;
      let text="",adv=0,n=0,sp=0;const str=s.s;
      for(let i=0;i<str.length;i+=f.bytes){
        let c=str.charCodeAt(i);if(f.bytes===2)c=c<<8|(i+1<str.length?str.charCodeAt(i+1):0);
        let ch=f.map&&f.map.has(c)?f.map.get(c):f.enc?f.enc[c&255]:"\uFFFD";
        let w;if(f.cid)w=f.w.has(c)?f.w.get(c):f.dw;else{w=f.w&&c-f.first>=0&&c-f.first<f.w.length?f.w[c-f.first]:f.dw;if(c===32)sp++;}
        adv+=f.ws?w*f.ws:w;n++;text+=ch;
      }
      const M=mmul(tm,g.ctm),hs=Math.hypot(M[0],M[1])||1,vs=Math.hypot(M[2],M[3])||1,dx=M[0]/hs,dy=M[1]/hs,fs=Math.abs(g.size)*vs||1;
      const u=M[4]*dx+M[5]*dy,v=-M[4]*dy+M[5]*dx;
      text=text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,"");
      if(text){
        let sep="";
        if(T.any){
          const last=T.out.length?T.out[T.out.length-1]:"",m=Math.max(fs,T.fs);
          if(dx*T.dx+dy*T.dy<0.95)sep="\n";
          else{
            const pv=-T.x*dy+T.y*dx,pu=T.x*dx+T.y*dy,dv=v-pv,du=u-pu;
            if(Math.abs(dv)>0.7*m)sep=dv>3*m||dv<-1.9*m?"\n\n":"\n";
            else if(du>6*m)sep="\t";
            else if(du>0.17*Math.min(fs,T.fs)||du<-0.6*m)sep=" ";
          }
          if(sep===" "&&(/\s$/.test(last)||/^\s/.test(text)))sep="";
        }
        if(sep)T.out.push(sep);T.out.push(text);T.any=true;T.len=(T.len||0)+text.length;
        if(T.len>MAX_TEXT)throw new LesenFehler("text-voll");
      }
      const tx=(adv/1000*g.size+n*g.tc+sp*g.tw)*g.th;
      if(text){T.x=M[4]+tx*M[0];T.y=M[5]+tx*M[1];T.dx=dx;T.dy=dy;T.fs=fs;}
      tm=mmul([1,0,0,1,tx,0],tm);
    };
    const nl=()=>{tlm=mmul([1,0,0,1,0,-g.tl],tlm);tm=tlm;};
    for(;;){
      const t=lx.obj();if(t===EOF)break;
      if(!(t instanceof Op)){if(st.length<4000)st.push(t);continue;}
      if(++this.ops>20000000)throw new LesenFehler("zu-gross");
      const a=st,k=t.k,N=i=>num(a[a.length-i]);
      switch(k){
        case "q":stack.push(Object.assign({},g));break;
        case "Q":if(stack.length)g=stack.pop();break;
        case "cm":if(a.length>=6)g.ctm=mmul([N(6),N(5),N(4),N(3),N(2),N(1)],g.ctm);break;
        case "BT":tm=tlm=IDENT;break;
        case "Tf":{const nm=a[a.length-2];if(isName(nm)){const fx=fontDict[nm.slice(1)];g.font=fx===undefined?null:this.font(fx);}g.size=N(1);break;}
        case "Tc":g.tc=N(1);break;
        case "Tw":g.tw=N(1);break;
        case "Tz":g.th=N(1)/100||1;break;
        case "TL":g.tl=N(1);break;
        case "Td":tlm=mmul([1,0,0,1,N(2),N(1)],tlm);tm=tlm;break;
        case "TD":g.tl=-N(1);tlm=mmul([1,0,0,1,N(2),N(1)],tlm);tm=tlm;break;
        case "Tm":if(a.length>=6){tlm=[N(6),N(5),N(4),N(3),N(2),N(1)];tm=tlm;}break;
        case "T*":nl();break;
        case "Tj":show(a[a.length-1]);break;
        case "'":nl();show(a[a.length-1]);break;
        case "\"":g.tw=N(3);g.tc=N(2);nl();show(a[a.length-1]);break;
        case "TJ":{const arr=a[a.length-1];if(Array.isArray(arr))for(const x of arr){if(x instanceof PStr)show(x);else if(typeof x==="number")tm=mmul([1,0,0,1,-x/1000*g.size*g.th,0],tm);}break;}
        case "Do":{
          const nm=a[a.length-1],x=isName(nm)?this.resolve(xobj[nm.slice(1)]):null;
          if(x instanceof PStream&&x.dict.Subtype==="/Form"&&depth<12){
            let d;try{d=this.data(x);}catch(e){if(e.code==="zu-gross")throw e;break;}
            const mx=this.resolve(x.dict.Matrix),m=Array.isArray(mx)&&mx.length===6?mx.map(v=>num(this.resolve(v))):IDENT;
            this.run(d,x.dict.Resources!==undefined?x.dict.Resources:resIn,mmul(m,g.ctm),depth+1,T);
          }
          break;
        }
        case "BI":{
          /* inline image: skip the binary part up to EI */
          const b=data;let p=lx.p,found=-1;
          while(p<b.length-2){if(b[p]===73&&b[p+1]===68&&WS[b[p+2]]&&(p===0||WS[b[p-1]])){found=p+3;break;}p++;}
          if(found<0){lx.p=b.length;break;}
          p=found;let e=-1;
          while(p<b.length-1){if(b[p]===69&&b[p+1]===73&&WS[b[p-1]]&&(p+2>=b.length||WS[b[p+2]])){e=p+2;break;}p++;}
          lx.p=e<0?b.length:e;break;
        }
      }
      st.length=0;
    }
  }
}
const LIG={"\uFB00":"ff","\uFB01":"fi","\uFB02":"fl","\uFB03":"ffi","\uFB04":"ffl","\uFB05":"st","\uFB06":"st","\u00A0":" ","\u00AD":"","\u2028":"\n","\u2029":"\n"};
function tidy(t){
  t=t.replace(/[\uFB00-\uFB06\u00A0\u00AD\u2028\u2029]/g,c=>LIG[c]).replace(/\r\n?/g,"\n").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n");
  /* a word split at the end of a line is joined again; "Vor- und Nachteile" stays as it is */
  t=t.replace(/([a-zäöüßàâéèêëîïôùûç]{2})-\n([a-zäöüßàâéèêëîïôùûç]{2,})/g,(all,a,b)=>/^(und|oder|bzw|sowie|and|or|bis)$/.test(b)?all:a+b+"\n");
  return t.trim();
}
function pdfText(bytes,wort){
  const pdf=new Pdf(bytes),pages=pdf.pages(),out=[];let voll=false,leer=0;
  for(let i=0;i<pages.length&&!voll;i++){
    let t="";
    try{t=tidy(pdf.pageText(pages[i]));}catch(e){if(e instanceof LesenFehler&&e.code==="text-voll")voll=true;else if(e instanceof LesenFehler&&e.code==="zu-gross")throw e;}
    if(!t.replace(/\s/g,"")){leer++;continue;}
    out.push((pages.length>1?"## "+wort.seite+" "+(i+1)+"\n\n":"")+t);
  }
  return {text:out.join("\n\n"),seiten:pages.length,leer,voll};
}
/* ---------- Eine Datei lesen ---------- */
const TEXT_EXT=["txt","md","markdown","csv","tsv","json","xml","html","htm","log","yaml","yml","ini","rst","tex"],OFFICE_EXT=["docx","xlsx","pptx","odt","ods","odp"];
const ARTEN=TEXT_EXT.concat(OFFICE_EXT,["pdf"]);
/* dateiText(name, bytes, wort) → {text, art, seiten, hinweis}. hinweis: "" oder eine Kennung, die die Oberfläche in Klartext zeigt:
   kein-text (keine Textebene, z. B. gescannt), teilweise (ein Teil der Zeichen ließ sich nicht zuordnen), gekuerzt, passwort,
   geschuetzt-neu (AES-256), geschuetzt, beschaedigt, unbekannt (Dateityp), leer */
function dateiText(name,bytes,wort){
  wort=Object.assign({seite:"Seite",folie:"Folie",tabelle:"Tabelle"},wort||{});
  const ext=/\.([A-Za-z0-9]{1,8})$/.test(name)?name.slice(name.lastIndexOf(".")+1).toLowerCase():"";
  const res={text:"",art:"",seiten:0,hinweis:""};
  try{
    if(ext==="pdf"||(bytes.length>4&&bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70)){
      res.art="pdf";const r=pdfText(bytes,wort);res.text=r.text;res.seiten=r.seiten;
      const body=r.text.replace(/^## .*$/gm,"").replace(/\s/g,""),bad=(body.match(/\uFFFD/g)||[]).length;
      if(!r.seiten)res.hinweis="beschaedigt";
      else if(body.length<Math.max(8,2*r.seiten)||bad>body.length*0.5){res.hinweis="kein-text";if(bad>body.length*0.5)res.text="";}
      else if(bad>body.length*0.03||r.leer>r.seiten*0.5)res.hinweis="teilweise";
      else if(r.voll)res.hinweis="gekuerzt";
    }else if(OFFICE_EXT.includes(ext)){
      res.art="office";const z=unzip(bytes);
      res.text=ext==="docx"?docxText(z):ext==="xlsx"?xlsxText(z,wort):ext==="pptx"?pptxText(z,wort):odText(z);
    }else if(TEXT_EXT.includes(ext)){
      res.art="text";let t=decodeText(bytes);
      if(ext==="html"||ext==="htm")t=stripXml(t.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<h([1-3])\b[^>]*>/gi,(a,l)=>a+"#".repeat(Number(l))+" ").replace(/<br\b[^>]*>/gi,"\n"),["</p>","</div>","</li>","</tr>","</h1>","</h2>","</h3>","</h4>"]);
      res.text=t.replace(/\r\n?/g,"\n").replace(/\u0000/g,"");
    }else{res.hinweis="unbekannt";return res;}
  }catch(e){
    if(!(e instanceof LesenFehler))throw e;
    res.text="";res.hinweis=["passwort","geschuetzt-neu","geschuetzt"].includes(e.code)?e.code:e.code==="zu-gross"?"zu-gross":"beschaedigt";return res;
  }
  if(res.text.length>MAX_TEXT){res.text=res.text.slice(0,MAX_TEXT);res.hinweis=res.hinweis||"gekuerzt";}
  if(!res.hinweis&&!res.text.trim())res.hinweis="leer";
  return res;
}
return {dateiText,ARTEN,inflate,inflateZlib,unzip,md5,sha256,rc4,AES,pdfText,LesenFehler};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=Lesen;
