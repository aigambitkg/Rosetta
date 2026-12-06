/* ===== Probeläufe: in 2 Minuten sehen, was Rosetta tut (Onboarding, 05.12.2026) =====
   Zwei vorbereitete Abläufe laufen im echten Ablauf-Fenster, mit echten Regeln und der echten Prüfung von Rosetta.
   Unterschied zu einem normalen Lauf: Nichts wird gespeichert, angelegt, kopiert, geöffnet oder gesendet, und es entsteht
   kein Eintrag im Freigabe-Protokoll. Stattdessen zeigt Rosetta am Ende genau den Eintrag, den ein echter Lauf schreiben würde.
   Die Daten der Probeläufe sind auf Deutsch geschrieben und laufen wie die Startpakete durch packEn (startpakete-en.json);
   Texte der Oberfläche stehen in sprache-en.json. */
const PROBE_SWITCH=true;   // PACE "Alternative": false = keine Probeläufe anbieten, alles andere bleibt wie vorher
const probeDate=days=>{const d=new Date();d.setDate(d.getDate()+days);return fmtDate.format(d);};
const PROBES=[
  {id:"angebot",title:"Angebot über 6.000 €",hint:"Rosetta stoppt einen zu hohen Rabatt und verlangt die Vier-Augen-Prüfung.",
    intro:"Ein Angebot über 6.000 € netto mit 15 % Rabatt. Eure Regel erlaubt ohne Rücksprache höchstens 10 %. Klick auf „Los geht's“ und sieh, was passiert.",
    stop:"Rosetta hat angehalten, weil eine Regel verletzt ist. So geht das Angebot nicht raus.",
    fix:{field:"Rabatt in %",value:"10",label:"Rabatt auf 10 % setzen"},
    std:"Angebote",refs:[],
    rules:[{text:"Rabatte über 10 % nur nach Rücksprache mit der Leitung.",check:{kind:"zahl",field:"Rabatt in %",max:10}},
      {text:"Jedes Angebot hat ein Gültigkeitsdatum.",check:{kind:"format",field:"Gültig bis",pattern:"datum"}},
      {text:"Ab 5.000 € netto prüft eine zweite Person vor dem Versand (Vier-Augen-Prinzip).",check:null}],
    vals:()=>({"Kunde":L("Muster GmbH","Sample Ltd"),"Ansprechperson":L("Erika Muster","Jane Sample"),"E-Mail":L("erika.muster@example.com","jane.sample@example.com"),"Betrag netto":"6000","Rabatt in %":"15","Gültig bis":probeDate(30)}),
    flow:{id:"probe-angebot",title:"Angebot erstellen und versenden",desc:"Einheitlicher Dateiname, Vier-Augen-Prüfung, Nachfassen ist eingeplant.",
      fields:[{name:"Kunde",required:true},{name:"Ansprechperson",required:true},{name:"E-Mail",required:true,pattern:"email"},{name:"Betrag netto",required:true,pattern:"zahl"},
        {name:"Rabatt in %",required:true},{name:"Gültig bis"}],
      steps:[{kind:"text",title:"Dateinamen bilden",result:"Dateiname",text:"{{Datum:JJJJ-MM-TT}}_Angebot_{{Kunde}}"},
        {kind:"mail",title:"Angebot senden",to:"{{E-Mail}}",subject:"Ihr Angebot von uns",text:"Guten Tag {{Ansprechperson}},\n\nanbei erhalten Sie wie besprochen unser Angebot. Es ist gültig bis {{Gültig bis}}.\n\nBei Fragen melden Sie sich gern.\n\nViele Grüße\n{{Mein Name}}"},
        {kind:"aufgabe",title:"Nachfassen einplanen",text:"Angebot {{Kunde}} nachfassen ({{Betrag netto}} €)",week:"naechste"}]}},
  {id:"auskunft",title:"Datenschutz-Auskunft",hint:"Rosetta verlangt ein Eingangsdatum, damit die Monatsfrist stimmt, und belegt Art. 12 und 15 DSGVO.",
    intro:"Jemand möchte wissen, welche Daten ihr über ihn gespeichert habt. Der Eingang ist nur als „letzte Woche“ notiert. Klick auf „Los geht's“ und sieh, was passiert.",
    stop:"Rosetta hat angehalten, weil eine Regel verletzt ist. Ohne Eingangsdatum lässt sich die Frist von einem Monat nicht belegen.",
    fix:{field:"Eingegangen am",value:()=>probeDate(-6),label:"Datum eintragen"},
    std:"Auskunftsersuchen",refs:[{law:"DSGVO",ref:"Art. 12"},{law:"DSGVO",ref:"Art. 15"}],
    rules:[{text:"Der Eingang des Auskunftsersuchens ist mit Datum festgehalten.",check:{kind:"format",field:"Eingegangen am",pattern:"datum"}},
      {text:"Auskunft nur, wenn die Identität der Person geprüft ist.",check:null},
      {text:"Daten anderer Personen sind aus der Kopie entfernt oder geschwärzt.",check:null}],
    vals:()=>({"Anfragende Person":L("Max Beispiel","John Example"),"E-Mail":L("max.beispiel@example.com","john.example@example.com"),"Eingegangen am":L("letzte Woche","last week"),"Systeme":L("CRM, Mailprogramm","CRM, email")}),
    flow:{id:"probe-auskunft",title:"Auskunftsersuchen beantworten",desc:"Identität prüfen, Daten zusammentragen, vollständig und fristgerecht antworten.",
      fields:[{name:"Anfragende Person",required:true},{name:"E-Mail",required:true,pattern:"email"},{name:"Eingegangen am"},
        {name:"Systeme",required:true,hint:"Wo liegen Daten der Person? z. B. CRM, Mailprogramm, Buchhaltung"}],
      steps:[{kind:"text",title:"Auskunft formulieren",result:"Auskunftstext",text:"Guten Tag,\n\nSie haben am {{Eingegangen am}} um Auskunft über Ihre Daten gebeten. Hier ist unsere Auskunft nach Art. 15 DSGVO.\n\nWelche Daten wir von Ihnen gespeichert haben: siehe beigefügte Kopie.\nWofür wir sie nutzen: [Zwecke eintragen]\nAn wen wir sie weitergeben: [Empfänger eintragen oder „an niemanden“]\nWie lange wir sie speichern: [Dauer oder Kriterien eintragen]\nWoher wir sie haben: [von Ihnen selbst oder Quelle eintragen]\n\nSie können verlangen, dass wir Ihre Daten berichtigen, löschen oder ihre Verarbeitung einschränken, und Sie können der Verarbeitung widersprechen. Außerdem können Sie sich bei einer Datenschutz-Aufsichtsbehörde beschweren.\n\nFreundliche Grüße\n{{Mein Name}}"},
        {kind:"mail",title:"Auskunft senden",to:"{{E-Mail}}",subject:"Auskunft über Ihre Daten",text:"{{Auskunftstext}}"},
        {kind:"protokoll",title:"Auskunft vermerken",noteKind:"protokoll",text:"Auskunft an {{Anfragende Person}}: Eingang {{Eingegangen am}}, beantwortet am {{Datum:TT.MM.JJJJ}}"}]}}
];
const probeById=id=>PROBES.find(p=>p.id===id)||null;
/* the probe as it runs: flow and rules in the chosen language, field values keyed by the (translated) field names */
function probeRun(id){
  const p=probeById(id);if(!PROBE_SWITCH||!p)return;
  const flow=normFlow(packEn(clone(p.flow))),std=packEn(p.std,"title");
  const refs=p.refs.map(r=>{const c=isEn()?REF_LAWS.find(l=>l.law===r.law):null;return {law:c?c.en:r.law,ref:r.ref};});
  const rules=p.rules.map(r=>({text:packEn(r.text,"text"),rule:true,tool:std,check:r.check?normCheck(packEn(clone(r.check))):null,refs}));
  const vals={};Object.entries(p.vals()).forEach(([k,v])=>{vals[packEn(k,"field")]=v;});
  const fix=p.fix?{field:packEn(p.fix.field,"field"),value:typeof p.fix.value==="function"?p.fix.value():p.fix.value,label:p.fix.label}:null;
  openRun(flow,{vals,probe:{id:p.id,rules,intro:p.intro,stop:p.stop,fix}});
}
/* the two cards: on the trust page before the setup and on the start page */
function probeCardsHtml(){
  if(!PROBE_SWITCH)return "";
  return `<div class="onb-grid probe-grid">${PROBES.map(p=>`<button type="button" class="onb-pack probe-card" data-probe="${esc(p.id)}"><span class="badge-kind">Probelauf</span><b>${esc(p.title)}</b><small>${esc(p.hint)}</small><span class="onb-pack-n">ca. 1 Minute · nichts wird gespeichert oder gesendet</span></button>`).join("")}</div>`;
}
function openProbes(){
  if(!PROBE_SWITCH)return;
  area="start";render();const body=$("#startBody");if(!body)return;
  {const old=$("#probeBox");if(old)old.remove();}
  body.insertAdjacentHTML("afterbegin",`<section class="pack-box" id="probeBox"><div class="col-head"><b>Probelauf: so arbeitet Rosetta</b><button class="btn small" type="button" data-probe-close>Schließen</button></div>
    <p class="hint">Ein vorbereiteter Ablauf mit echten Regeln. Rosetta hält an, wenn eine Regel verletzt ist, und zeigt am Ende den Nachweis. Nichts wird gespeichert, angelegt oder gesendet.</p>${probeCardsHtml()}</section>`);
  $("#probeBox").scrollIntoView({block:"nearest",behavior:"smooth"});
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-probe]");if(b){probeRun(b.dataset.probe);return;}
  if(e.target.closest("[data-probe-close]")){const x=$("#probeBox");if(x)x.remove();}
});
