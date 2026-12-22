/* Gemeinsame Fälle gegen die JS-Fassung. Mit --ausgabe schreibt es alle Ergebnisse als JSON (für den Abgleich der Fassungen). */
const path=require("path"),fs=require("fs");
const R=require(path.join(__dirname,"..","..","harness","regeln.json"));
const P=require(path.join(__dirname,"..","..","harness","pruefung.js"))(R);
const F=require("./faelle.json").faelle;
const out=F.map(f=>P.pruefen(f.text,f.quelle,!!f.cloud));
if(process.argv[2]==="--ausgabe"){fs.writeFileSync(process.argv[3],JSON.stringify(out));process.exit(0);}
let bad=0;
F.forEach((f,i)=>{const r=out[i],ids=r.treffer.map(t=>t.id),why=[];
  if(r.urteil!==f.urteil)why.push(`urteil ${r.urteil} statt ${f.urteil}`);
  (f.treffer||[]).forEach(id=>{if(!ids.includes(id))why.push("Treffer fehlt: "+id);});
  (f.ohne||[]).forEach(id=>{if(ids.includes(id))why.push("Treffer zu viel: "+id);});
  if(f.text_ohne&&r.text.includes(f.text_ohne))why.push("Text noch enthalten: "+f.text_ohne);
  if(f.quelle==="person"&&r.text!==f.text)why.push("Text der Person verändert");
  if(why.length){bad++;console.log("FEHLER "+f.name+": "+why.join("; ")+" ["+ids.join(",")+"]");}});
console.log(bad?`${bad} von ${F.length} Fällen falsch (JS).`:`Eingangsprüfung JS: ${F.length} Fälle ok.`);
process.exit(bad?1:0);
