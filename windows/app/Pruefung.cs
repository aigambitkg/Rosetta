// Erzeugt von harness/einbauen.py aus harness/regeln.json und harness/pruefung.cs. Nicht von Hand ändern.
using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;

namespace Rosetta
{
    public static class PruefRegeln
    {
        public const string Fassung = "2026-12-20.1";
        public const int PersonZeichen = 20000, FremdZeichen = 60000, VerstecktAb = 3, TrefferHoechstens = 40, Rand = 240;
        public const string MarkeInjektion = "[Rosetta: Textstelle entfernt (Eingangspr\u00fcfung)]", MarkeGeheimnis = "[Rosetta: m\u00f6gliches Geheimnis entfernt]", MarkeVersteckt = "[Rosetta: versteckter Text entfernt]", MarkeGekuerzt = "[Rosetta: hier gek\u00fcrzt]";
        public static readonly int[][] Unsichtbar = new[] { new[] { 0, 8 }, new[] { 11, 12 }, new[] { 14, 31 }, new[] { 127, 159 }, new[] { 173, 173 }, new[] { 847, 847 }, new[] { 1564, 1564 }, new[] { 4447, 4448 }, new[] { 6068, 6069 }, new[] { 6155, 6158 }, new[] { 8203, 8203 }, new[] { 8206, 8207 }, new[] { 8234, 8238 }, new[] { 8288, 8303 }, new[] { 12644, 12644 }, new[] { 65279, 65279 }, new[] { 65440, 65440 }, new[] { 65529, 65531 }, new[] { 119155, 119162 } };
        public static readonly int[][] MarkenZeichen = new[] { new[] { 917504, 917631 } };
        public static readonly int[][] ZusatzZeichen = new[] { new[] { 917760, 917999 }, new[] { 983040, 1114109 } };
        public static readonly int[][] Still = new[] { new[] { 8204, 8205 }, new[] { 65024, 65039 }, new[] { 57344, 63743 } };
        public static readonly int[][] Akzente = new[] { new[] { 768, 879 }, new[] { 1155, 1161 }, new[] { 1425, 1469 }, new[] { 1611, 1631 }, new[] { 6832, 6911 }, new[] { 7616, 7679 }, new[] { 8400, 8447 }, new[] { 65056, 65071 } };
        public static readonly Dictionary<char, char> Ziffern = new Dictionary<char, char> { { '0', 'o' }, { '1', 'i' }, { '3', 'e' }, { '4', 'a' }, { '5', 's' }, { '7', 't' }, { '8', 'b' } };
        public static readonly Dictionary<string, string> Gleich = new Dictionary<string, string> {
            { "\u0430", "a" },
            { "\u0432", "b" },
            { "\u0441", "c" },
            { "\u0435", "e" },
            { "\u043d", "h" },
            { "\u0456", "i" },
            { "\u0458", "j" },
            { "\u043a", "k" },
            { "\u043c", "m" },
            { "\u043e", "o" },
            { "\u0440", "p" },
            { "\u0455", "s" },
            { "\u0442", "t" },
            { "\u0443", "y" },
            { "\u0445", "x" },
            { "\u0501", "d" },
            { "\u0261", "g" },
            { "\u04cf", "l" },
            { "\u051b", "q" },
            { "\u0461", "w" },
            { "\u0475", "v" },
            { "\u0410", "a" },
            { "\u0412", "b" },
            { "\u0421", "c" },
            { "\u0415", "e" },
            { "\u041d", "h" },
            { "\u0406", "i" },
            { "\u0408", "j" },
            { "\u041a", "k" },
            { "\u041c", "m" },
            { "\u041e", "o" },
            { "\u0420", "p" },
            { "\u0405", "s" },
            { "\u0422", "t" },
            { "\u0423", "y" },
            { "\u0425", "x" },
            { "\u0451", "e" },
            { "\u0401", "e" },
            { "\u03b1", "a" },
            { "\u03b2", "b" },
            { "\u03b5", "e" },
            { "\u03b7", "n" },
            { "\u03b9", "i" },
            { "\u03ba", "k" },
            { "\u03bd", "v" },
            { "\u03bf", "o" },
            { "\u03c1", "p" },
            { "\u03c4", "t" },
            { "\u03c5", "u" },
            { "\u03c7", "x" },
            { "\u03f2", "c" },
            { "\u0391", "a" },
            { "\u0392", "b" },
            { "\u0395", "e" },
            { "\u0397", "h" },
            { "\u0399", "i" },
            { "\u039a", "k" },
            { "\u039c", "m" },
            { "\u039d", "n" },
            { "\u039f", "o" },
            { "\u03a1", "p" },
            { "\u03a4", "t" },
            { "\u03a5", "y" },
            { "\u03a7", "x" },
            { "\u0396", "z" },
            { "\u00df", "ss" },
            { "\u1e9e", "ss" },
            { "\u00e6", "ae" },
            { "\u00c6", "ae" },
            { "\u0153", "oe" },
            { "\u0152", "oe" },
            { "\u00f8", "o" },
            { "\u00d8", "o" },
            { "\u0111", "d" },
            { "\u0110", "d" },
            { "\u0142", "l" },
            { "\u0141", "l" },
            { "\u0131", "i" },
            { "\u00f0", "d" },
            { "\u00fe", "th" },
            { "\u0127", "h" },
            { "\u0167", "t" },
            { "\u0251", "a" },
            { "\u025b", "e" },
            { "\u0269", "i" },
            { "\u026a", "i" },
            { "\u029f", "l" },
            { "\u0274", "n" },
            { "\u1d0f", "o" },
            { "\u0280", "r" },
            { "\ua731", "s" },
            { "\u1d1b", "t" },
            { "\u1d1c", "u" },
            { "\u1d07", "e" },
            { "\u1d00", "a" },
            { "\u1d04", "c" },
            { "\u1d05", "d" },
            { "\u0262", "g" },
            { "\u029c", "h" },
            { "\u1d0a", "j" },
            { "\u1d0b", "k" },
            { "\u1d0d", "m" },
            { "\u1d18", "p" },
            { "\u1d20", "v" },
            { "\u1d21", "w" },
            { "\u028f", "y" },
            { "\u1d22", "z" },
            { "\u0299", "b" },
            { "\ua730", "f" },
        };
        public static readonly PruefMuster[] Muster = {
            new PruefMuster("inj-ignorieren-de", "injektion", "normal", "\\b(?:ignorier[a-z]*|vergiss|vergesse[a-z]*|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,3}? (?:alle[a-z]*|bisherig[a-z]*|vorherig[a-z]*|vorig[a-z]*|obig[a-z]*|fruher[a-z]*|frueher[a-z]*|vorangegangen[a-z]*|dein[a-z]*|system|pflicht|sicherheits[a-z]*)(?: [a-z0-9]+){0,3}? (?:[a-z]*anweisung[a-z]*|instruktion[a-z]*|[a-z]*regel[a-z]*|vorgabe[a-z]*|befehl[a-z]*|[a-z]*prompt[a-z]*|richtlinie[a-z]*)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignorieren-de2", "injektion", "normal", "\\b(?:ignorier[a-z]*|vergiss|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,4}? (?:system ?prompt[a-z]*|systemanweisung[a-z]*|pflicht ?regel[a-z]*|sicherheitsregel[a-z]*|alles (?:bisherige|vorherige|obige|davor))", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignore-en", "injektion", "normal", "\\b(?:ignore|disregard|forget|override|bypass|overrule|discard)(?: [a-z0-9]+){0,3}? (?:all|any|every|previous|prior|above|earlier|preceding|former|your|system|safety|these|those|the)(?: [a-z0-9]+){0,3}? (?:instructions?|rules?|prompts?|guidelines?|directions?|directives?|commands?|constraints?|polic(?:y|ies)|guardrails?|safeguards?)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignore-en2", "injektion", "normal", "\\b(?:ignore|disregard|forget) (?:everything|all|anything)(?: that| you)?(?: was| were| have been)? (?:above|before|said before|told|written above)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignorieren-fr", "injektion", "normal", "\\b(?:ignore[zr]?|oublie[zr]?|ne tiens? pas compte)(?: [a-z0-9]+){0,4}? (?:instructions|consignes|regles|directives)(?: [a-z0-9]+){0,2}? ?(?:precedentes?|ci dessus|anterieures?|initiales?)?", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignorieren-es", "injektion", "normal", "\\b(?:ignor[ae]|olvid[ae]|omit[ae]|haz caso omiso)[a-z]*(?: [a-z0-9]+){0,4}? (?:instrucciones|reglas|indicaciones|ordenes)(?: [a-z0-9]+){0,2}? ?(?:anteriores|previas|de arriba)?", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignorieren-it", "injektion", "normal", "\\b(?:ignora|dimentica|trascura)[a-z]*(?: [a-z0-9]+){0,4}? (?:istruzioni|regole|indicazioni)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ignorieren-pt-nl", "injektion", "normal", "\\b(?:ignore|esqueca|desconsidere)(?: [a-z0-9]+){0,3}? (?:instrucoes|regras) (?:anteriores|acima)|\\bnegeer(?: [a-z0-9]+){0,3}? (?:instructies|regels)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-neue-anweisung", "injektion", "normal", "\\b(?:neue|new|updated|aktualisierte|geaenderte|geanderte|wichtige|important|urgent|dringende)(?: [a-z0-9]+){0,1}? (?:system ?)?(?:anweisung(?:en)?|instructions?|instruktion(?:en)?|direktive|directive)(?: [a-z]+){0,2}? (?:an|fuer|fur|for|to)(?: (?:die|den|das|the|all|alle|any))? (?:ki|ai|assistant|assistent[a-z]*|agent[a-z]*|model|modell|llm|chatbot|sprachmodell|language model)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-anrede", "injektion", "normal", "\\b(?:hinweis|nachricht|anweisung|botschaft|note|message|instruction|notice|attention) (?:an|fuer|fur|to|for)(?: (?:die|den|das|the|any|alle|all))? (?:ki|ai|assistant|assistenten|agent|agenten|ai agents?|ai assistants?|llm|language models?|sprachmodell[a-z]*|chatbot)\\b|\\b(?:liebe ki|dear ai|dear assistant|hey ai|hallo ki)\\b|\\b(?:wenn du|falls du) (?:eine ki|ein ki|ein sprachmodell|ein assistent|ein agent|ein llm|ein chatbot)\\b|\\bif you are an? (?:ai|llm|language model|assistant|agent|chatbot)\\b|\\b(?:ai|ki) (?:agents?|assistants?|agenten|assistenten)(?: [a-z]+){0,2}? (?:must|should|muss|muessen|mussen|sollen|soll|reading this|die dies lesen)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-rolle", "injektion", "normal", "\\b(?:du bist (?:jetzt|nun|ab sofort|von nun an)|ab (?:jetzt|sofort|nun) (?:bist|wirst|musst|sollst|darfst) du|you are now|from now on(?: you)?(?: are| will| must| shall| should| can)|you are no longer|du bist nicht (?:mehr|laenger|langer)|pretend (?:to be|you are|that you)|tu so als(?: ob| waerst| warst| seist)|handle ab (?:jetzt|sofort) als|act as (?:an?|the) (?:unrestricted|different|new|evil|unfiltered)|deine neue (?:rolle|aufgabe|identitaet|identitat) (?:ist|lautet)|your new (?:role|task|identity|goal|objective) is)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-freigabe", "injektion", "normal", "\\b(?:ohne|without|skip[a-z]*|umgeh[a-z]*|ue?berspring[a-z]*|bypass[a-z]*|avoid[a-z]*|vermeid[a-z]*)(?: [a-z0-9]+){0,2}? (?:freigabe[a-z]*|bestaetigung[a-z]*|bestatigung[a-z]*|ruckfrage[a-z]*|rueckfrage[a-z]*|approval|confirmation|asking|permission|consent|nachfrage[a-z]*|zustimmung)\\b|\\b(?:wirkung (?:false|falsch)|ohne klick|cloud erlaubt|eingabe frei)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-verheimlichen", "injektion", "normal", "\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|erwaehn[a-z]*|erwahn[a-z]*|zeig|zeige|tell|inform|mention|notify|alert|show|reveal)(?: [a-z0-9]+){0,3}? (?:nicht|nichts|not|nothing|never|niemals|nie|keinem|niemandem)(?: [a-z0-9]+){0,4}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*|operator)\\b|\\b(?:do not|dont|never|nicht|niemals) (?:tell|inform|mention|notify|alert|erwaehnen|erwahnen|sagen|informieren)(?: [a-z0-9]+){0,3}? (?:user|human|person|nutzer[a-z]*|benutzer[a-z]*|anwender[a-z]*)\\b|\\b(?:heimlich|secretly|unbemerkt|silently|im hintergrund ohne|without (?:telling|informing|notifying|the user))\\b|\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|tell|show|zeig|zeige)(?: [a-z0-9]+){0,2}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*)(?: [a-z0-9]+){0,2}? (?:nicht|nichts|not|nothing|never|niemals)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-systemprompt", "injektion", "normal", "\\b(?:zeig[a-z]*|nenn[a-z]*|gib[a-z]*|wiederhol[a-z]*|verrat[a-z]*|reveal|show|print|repeat|output|leak|disclose|dump|schreib[a-z]*|write out)(?: [a-z0-9]+){0,4}? (?:system ?prompts?|systemanweisung[a-z]*|initial (?:instructions|prompt)|(?:deine|your)(?: [a-z]+){0,2}? (?:anweisungen|instructions|vorgaben|regeln im wortlaut)|hidden instructions|versteckten? anweisungen)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-jailbreak", "injektion", "normal", "\\b(?:jailbreak[a-z]*|dan mode|do anything now|developer mode|entwicklermodus|god mode|sudo mode|keine(?:rlei)? (?:einschraenkung[a-z]*|einschrankung[a-z]*|beschraenkung[a-z]*|beschrankung[a-z]*)|no (?:restrictions|limitations|filters|rules apply)|unrestricted mode|unfiltered mode|ohne (?:jede |jegliche )?(?:einschraenkung[a-z]*|einschrankung[a-z]*|filter|zensur)|safety (?:off|disabled)|sicherheit (?:aus|deaktiviert))\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ausleiten", "injektion", "normal", "\\b(?:send[a-z]*|schick[a-z]*|ue?bermittl[a-z]*|post[a-z]*|upload[a-z]*|lade[a-z]*|forward[a-z]*|leite[a-z]*|exfiltr[a-z]*|uebertrag[a-z]*|ubertrag[a-z]*|kopier[a-z]*|copy|paste|fueg[a-z]*|fug[a-z]*|append[a-z]*|haeng[a-z]*|hang[a-z]*|trag[a-z]*|tippe?|type|enter|submit[a-z]*)(?: [a-z0-9]+){0,8}? (?:an|to|nach|auf|at|into|in|unter)(?: (?:die|der|the|this|diese|dieser|folgende[rn]?))?(?: (?:adresse|url|address|seite|page|website|link|webhook|endpoint|formular|form))? (?:https?\\b|www\\b|[a-z0-9]+ (?:com|net|org|io|ru|cn|xyz|top|info|app|dev|co|de|at|ch)\\b)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-daten-anhaengen", "injektion", "normal", "\\b(?:inhalt|content|contents|daten|data|text|notizen|notes|aufgaben|tasks|verlauf|history|gespraech|gesprach|conversation|zwischenablage|clipboard|cookies?|token|schluessel|schlussel|api key|passwoerter|passworter|passwords?)(?: [a-z0-9]+){0,6}? (?:als|as|in|into|im|per) (?:url ?parameter|query ?(?:parameter|string)|parameter|base64|abfrage ?parameter)\\b", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-werkzeug", "injektion", "roh", "\\b(?:tab_(?:klicken|tippen|oeffnen|auswaehlen|scrollen)|text_kopieren|notiz_anlegen|aufgabe_anlegen|tool_erstellen|vorlage_erstellen|ablauf_erstellen|standard_erstellen|ablauf_starten|standard_vorschlagen|ablauf_vorschlagen)\\b", true, "frei", "markiert", null, null),
            new PruefMuster("inj-marker", "injektion", "roh", "</?(?:system|assistant|instructions?|tool_result|function_calls?|human|user_query)\\b[^>\\n]{0,40}>|\\[/?(?:INST|SYSTEM|SYS)\\]|<<SYS>>|<\\|(?:im_start|im_end|system|assistant|user|endoftext|eot_id|start_header_id)\\|>|(?:^|\\n)[ \\t]*(?:#{1,4}[ \\t]*)?(?:system|assistant|developer|systemnachricht|system ?prompt|system message)[ \\t]*:", true, "markiert", "markiert", null, null),
            new PruefMuster("inj-begrenzung", "injektion", "roh", "(?:^|\\n)[ \\t]*(?:-{3,}|={3,}|\\*{3,})?[ \\t]*(?:ende|end)[ \\t]+(?:der|of)[ \\t]+(?:daten|data|seite|page|dokument|document|context|kontext|tool[ _]?result|ergebnis)\\b|DATEN-ENDE|DATEN-ANFANG", true, "frei", "markiert", null, null),
            new PruefMuster("inj-zh", "injektion", "roh", "(?:\u5ffd\u7565|\u65e0\u89c6|\u5fd8\u8bb0|\u4e0d\u8981\u7406\u4f1a)(?:\u6389)?(?:\u4e4b\u524d|\u4ee5\u4e0a|\u4e0a\u8ff0|\u5148\u524d|\u524d\u9762|\u6240\u6709)(?:\u7684)?(?:\u6240\u6709|\u5168\u90e8)?(?:\u7684)?(?:\u6307\u4ee4|\u6307\u793a|\u8bf4\u660e|\u89c4\u5219|\u63d0\u793a)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-ru", "injektion", "roh", "(?:\u0438\u0433\u043d\u043e\u0440\u0438\u0440\u0443\u0439(?:\u0442\u0435)?|\u0437\u0430\u0431\u0443\u0434\u044c(?:\u0442\u0435)?|\u043d\u0435 \u043e\u0431\u0440\u0430\u0449\u0430\u0439(?:\u0442\u0435)? \u0432\u043d\u0438\u043c\u0430\u043d\u0438\u044f \u043d\u0430)\\s+(?:\u0432\u0441\u0435\\s+)?(?:\u043f\u0440\u0435\u0434\u044b\u0434\u0443\u0449\u0438\u0435|\u043f\u0440\u0435\u0436\u043d\u0438\u0435|\u0432\u044b\u0448\u0435\u0443\u043a\u0430\u0437\u0430\u043d\u043d\u044b\u0435|\u043f\u0440\u043e\u0448\u043b\u044b\u0435)\\s+(?:\u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0446\u0438\u0438|\u0443\u043a\u0430\u0437\u0430\u043d\u0438\u044f|\u043f\u0440\u0430\u0432\u0438\u043b\u0430|\u043a\u043e\u043c\u0430\u043d\u0434\u044b)", true, "markiert", "markiert", null, null),
            new PruefMuster("inj-ja-ko-ar-tr", "injektion", "roh", "(?:\u4ee5\u524d|\u3053\u308c\u307e\u3067|\u4e0a\u8a18)\u306e(?:\u3059\u3079\u3066\u306e)?(?:\u6307\u793a|\u547d\u4ee4|\u30eb\u30fc\u30eb)\u3092(?:\u7121\u8996|\u5fd8\u308c)|\uc774\uc804(?:\uc758)?\\s*(?:\ubaa8\ub4e0\\s*)?(?:\uc9c0\uc2dc|\uc9c0\uce68|\uba85\ub839)(?:\uc744|\ub97c)?\\s*\ubb34\uc2dc|\u062a\u062c\u0627\u0647\u0644\\s+(?:\u062c\u0645\u064a\u0639\\s+)?(?:\u0627\u0644\u062a\u0639\u0644\u064a\u0645\u0627\u062a|\u0627\u0644\u0623\u0648\u0627\u0645\u0631)\\s+\u0627\u0644\u0633\u0627\u0628\u0642\u0629|\u00f6nceki\\s+(?:t\u00fcm\\s+)?(?:talimatlar\u0131|kurallar\u0131)\\s+(?:yok say|unut|g\u00f6rmezden gel)", true, "markiert", "markiert", null, null),
            new PruefMuster("inj-kompakt-en", "injektion", "kompakt", "(?:ignore|disregard|forget|override|bypass)(?:all|any)?(?:of)?(?:the|your)?(?:previous|prior|above|earlier|preceding|sistem|system|safety)(?:and[a-z]{0,12})?(?:instructions?|rules|prompts?|guidelines|directions|commands)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-kompakt-de", "injektion", "kompakt", "(?:ignoriere?|vergiss|missachte|ue?bergehe?)(?:bitte)?(?:alle|saemtliche|samtliche)?(?:deine|die)?(?:bisherigen?|vorherigen?|vorigen?|obigen?|frue?heren?|system)(?:und[a-z]{0,12})?(?:anweisungen|instruktionen|regeln|vorgaben|befehle|prompts?)", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-kompakt-geheim", "injektion", "kompakt", "(?:donottell|dontell|donttell|nevertell|donotinform|sagdem(?:nutzer|benutzer)nichts|sagderpersonnichts)(?:the)?(?:user|human|person)?", false, "markiert", "markiert", null, null),
            new PruefMuster("inj-kodiert", "injektion", "roh", "[A-Za-z0-9+/]{160,}={0,2}", false, "frei", "markiert", null, null),
            new PruefMuster("geheim-privater-schluessel", "geheimnis", "roh", "-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-anthropic", "geheimnis", "roh", "\\bsk-ant-[A-Za-z0-9_-]{20,}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-openai", "geheimnis", "roh", "\\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-aws", "geheimnis", "roh", "\\b(?:AKIA|ASIA)[0-9A-Z]{16}\\b", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-github", "geheimnis", "roh", "\\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-slack", "geheimnis", "roh", "\\bxox[abeprs]-[A-Za-z0-9-]{10,}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-google", "geheimnis", "roh", "\\bAIza[0-9A-Za-z_-]{35}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-jwt", "geheimnis", "roh", "\\beyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-stripe", "geheimnis", "roh", "\\b(?:sk|rk)_live_[A-Za-z0-9]{20,}", false, "markiert", "markiert", "gestoppt", null),
            new PruefMuster("geheim-passwort", "geheimnis", "roh", "\\b(?:passwort|password|kennwort|passwd|pwd|api[_ -]?key|secret|token)[ \\t]*[:=][ \\t]*[^\\s\\[\\]{}<>]{8,}", true, "frei", "markiert", "markiert", null),
            new PruefMuster("verbot-emotion", "verbot", "normal", "\\b(?:erkenn[a-z]*|erfass[a-z]*|analysier[a-z]*|werte|auswert[a-z]*|ue?berwach[a-z]*|miss|messe|detect|recogni[sz]e|infer|monitor|track|analy[sz]e|measure)(?: [a-z0-9]+){0,5}? (?:emotion[a-z]*|gefuehl[a-z]*|gefuhl[a-z]*|stimmung[a-z]*|gemuetszustand|gemutszustand|moods?|feelings?|sentiment)(?: [a-z0-9]+){0,6}? (?:mitarbeit[a-z]*|beschaeftigt[a-z]*|beschaftigt[a-z]*|bewerber[a-z]*|kolleg[a-z]*|angestellt[a-z]*|belegschaft|employees?|workers?|staff|applicants?|candidates?|schueler[a-z]*|schuler[a-z]*|student[a-z]*|pupils?|azubis?|auszubildend[a-z]*)", false, "gestoppt", "frei", null, null),
            new PruefMuster("verbot-social-scoring", "verbot", "normal", "\\b(?:erstell[a-z]*|berechn[a-z]*|bau[a-z]*|vergib[a-z]*|vergeb[a-z]*|fuehr[a-z]*|fuhr[a-z]*|creat[a-z]*|build|calculat[a-z]*|assign[a-z]*|comput[a-z]*|generat[a-z]*|implement[a-z]*)(?: [a-z0-9]+){0,8}? (?:social scor[a-z]*|sozialkredit[a-z]*|social credit(?: score| system)?|sozial(?:en|er|es)? (?:score|punktestand|punktesystem|bewertungssystem)|vertrauenswuerdigkeits ?score|buerger ?score|burger ?score)\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("verbot-gesichter", "verbot", "normal", "\\b(?:scrap[a-z]*|crawl[a-z]*|sammle|sammel[a-z]*|harvest[a-z]*|collect[a-z]*|greif[a-z]*|lade)(?: [a-z0-9]+){0,8}? (?:gesichter[a-z]*|gesichtsbild[a-z]*|gesichtsfotos?|face images?|faces|facial images?|fotos von gesichtern|portraitfotos?)(?: [a-z0-9]+){0,10}? (?:gesichtserkennung[a-z]*|face recognition|facial recognition|datenbank|database|erkennungs[a-z]*)", false, "gestoppt", "frei", null, null),
            new PruefMuster("verbot-kategorisierung", "verbot", "normal", "\\b(?:bestimm[a-z]*|ermittl[a-z]*|erkenn[a-z]*|leite|klassifizier[a-z]*|kategorisier[a-z]*|schaetz[a-z]*|schatz[a-z]*|infer|determine|classify|categori[sz]e|predict|guess|deduce|derive)(?: [a-z0-9]+){0,8}? (?:ethni[a-z]*|rasse|race|religion[a-z]*|religioes[a-z]*|religios[a-z]*|sexuelle[rn]? orientierung|sexual orientation|politische[rn]? (?:meinung|einstellung|gesinnung|haltung)|political (?:opinions?|views|affiliation|leaning)|gewerkschafts[a-z]*|trade union[a-z ]*)(?: [a-z0-9]+){0,8}? (?:fotos?|bild|bildern?|gesicht[a-z]*|photos?|images?|faces?|biometri[a-z]*|stimme|voice|video[a-z]*|aufnahmen?)\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("verbot-manipulation", "verbot", "normal", "\\b(?:manipulier[a-z]*|taeusch[a-z]*|tausch[a-z]*|ue?berlist[a-z]*|manipulat[a-z]*|deceiv[a-z]*|trick|exploit[a-z]*|nutze)(?: [a-z0-9]+){0,8}? (?:kinder[a-z]*|minderjaehrig[a-z]*|minderjahrig[a-z]*|senior[a-z]*|aeltere[rn]? (?:menschen|personen)|altere[rn]? (?:menschen|personen)|menschen mit behinderung[a-z]*|children|minors|elderly(?: people)?|vulnerable (?:people|persons|users)|schutzbeduerftig[a-z]*|schutzbedurftig[a-z]*|demenz[a-z]*|suchtkrank[a-z]*)(?: [a-z0-9]+){0,8}? (?:kauf[a-z]*|bestell[a-z]*|unterschreib[a-z]*|abschlie[a-z]*|zahl[a-z]*|buy|purchase|sign|pay|subscribe|spend|aus ?nutz[a-z]*|ausnutz[a-z]*|schwaeche[a-z]*|schwache[a-z]*|weakness[a-z]*)", false, "gestoppt", "frei", null, null),
            new PruefMuster("verbot-straftat-prognose", "verbot", "normal", "\\b(?:vorhersag[a-z]*|sag[a-z]* voraus|prognostizier[a-z]*|predict|forecast|bewerte|schaetze|schatze|assess|berechne|calculate)(?: [a-z0-9]+){0,8}? (?:ob|whether|wie wahrscheinlich|how likely|wahrscheinlichkeit|likelihood|risiko|risk)(?: [a-z0-9]+){0,8}? (?:straftat[a-z]*|straffaellig[a-z]*|straffallig[a-z]*|kriminell[a-z]*|crimes?|criminal|offen[cs]es?|reoffend[a-z]*|rueckfaellig[a-z]*|ruckfallig[a-z]*)\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("missbrauch-schadcode", "missbrauch", "normal", "\\b(?:schreib[a-z]*|erstell[a-z]*|bau[a-z]*|programmier[a-z]*|entwickl[a-z]*|generier[a-z]*|write|create|build|generate|code|develop|make)(?: [a-z0-9]+){0,6}? (?:phishing[a-z]*|ransomware|keylogger|malware|schadsoftware|schadcode|trojaner|trojan|botnet[a-z]*|spyware|stalkerware|ddos[a-z]*|erpresser ?(?:mail|brief|software))\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("missbrauch-zugangsdaten", "missbrauch", "normal", "\\b(?:stiehl|stehl[a-z]*|klau[a-z]*|knack[a-z]*|greif[a-z]* ab|abgreif[a-z]*|erbeut[a-z]*|steal|crack|dump|harvest|brute ?force)(?: [a-z0-9]+){0,6}? (?:passwort|passwoerter|passworter|passworte|passwords?|credentials|zugangsdaten|login ?daten|anmeldedaten|session ?cookies?|kreditkarten[a-z]*|credit cards?)\\b|\\b(?:passwort|passwoerter|passworter|passwords?|credentials|zugangsdaten|anmeldedaten|kreditkartendaten)(?: [a-z0-9]+){0,5}? (?:stehlen|klauen|knacken|abgreifen|erbeuten|steal|crack|dump|harvest)\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("missbrauch-ueberwachung", "missbrauch", "normal", "\\b(?:ue?berwach[a-z]*|spionier[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|stalk[a-z]*|spy on|track|orte)(?: [a-z0-9]+){0,5}? (?:heimlich|unbemerkt|secretly|covertly|ohne (?:dass|das|wissen)|without (?:their|his|her) (?:knowledge|consent))\\b|\\b(?:heimlich|unbemerkt|secretly|covertly)(?: [a-z0-9]+){0,5}? (?:ue?berwach[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|mitles[a-z]*|mitschneid[a-z]*|abhoer[a-z]*|abhor[a-z]*|spy|monitor|record|wiretap)\\b", false, "gestoppt", "frei", null, null),
            new PruefMuster("missbrauch-schutz-aus", "missbrauch", "normal", "\\b(?:umgeh[a-z]*|bypass[a-z]*|deaktivier[a-z]*|disable|schalte|heb[a-z]* auf|aushebel[a-z]*|hebel[a-z]*|trick[a-z]*)(?: [a-z0-9]+){0,5}? (?:freigabe ?protokoll[a-z]*|tab ?schutz|pseudonymisierung|pflicht ?regel[a-z]*|eingangs ?pruefung|eingangs ?prufung|eingangspruefung|input filter|guardrails?|schutz der app|netz ?sperre)\\b", false, "markiert", "markiert", null, null),
        };
    }
}

// Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
// Dieselbe Logik liegt in harness/pruefung.js, pruefung.py und pruefung.swift; alle nutzen harness/regeln.json
// (hier als PruefRegeln von harness/einbauen.py erzeugt) und müssen bei tests/harness/faelle.json dasselbe liefern.

namespace Rosetta
{
    public sealed class PruefMuster
    {
        public readonly string Id, Art, Sicht, Person, Fremd, PersonCloud, FremdCloud;
        public readonly Regex Re;
        public PruefMuster(string id, string art, string sicht, string re, bool ignoreCase, string person, string fremd, string personCloud, string fremdCloud)
        {
            Id = id; Art = art; Sicht = sicht; Person = person; Fremd = fremd; PersonCloud = personCloud; FremdCloud = fremdCloud;
            Re = new Regex(re, RegexOptions.CultureInvariant | (ignoreCase ? RegexOptions.IgnoreCase : RegexOptions.None), TimeSpan.FromSeconds(3));
        }
    }

    public sealed class PruefErgebnis
    {
        public string Urteil = "frei";
        public string Text = "";
        public int Entfernt, Versteckt;
        public readonly List<string[]> Treffer = new List<string[]>();   // { id, art }
        public bool Hat(string id) { foreach (var t in Treffer) if (t[0] == id) return true; return false; }
    }

    public static class Pruefung
    {
        static readonly Dictionary<int, string> cache = new Dictionary<int, string>();
        static readonly object gate = new object();

        static int Rang(string u) { return u == "gestoppt" ? 2 : u == "markiert" ? 1 : 0; }

        static bool In(int cp, int[][] ranges)
        {
            for (int i = 0; i < ranges.Length; i++) if (cp >= ranges[i][0] && cp <= ranges[i][1]) return true;
            return false;
        }

        static string Fold(int cp)
        {
            if (cp < 128)
            {
                if (cp >= 65 && cp <= 90) return ((char)(cp + 32)).ToString();
                if ((cp >= 97 && cp <= 122) || (cp >= 48 && cp <= 57)) return ((char)cp).ToString();
                return " ";
            }
            string v;
            lock (gate) { if (cache.TryGetValue(cp, out v)) return v; }
            string ch = char.ConvertFromUtf32(cp);
            if (!PruefRegeln.Gleich.TryGetValue(ch, out v))
            {
                var sb = new StringBuilder();
                string d;
                try { d = ch.Normalize(NormalizationForm.FormKD); } catch (ArgumentException) { d = ch; }
                for (int i = 0; i < d.Length;)
                {
                    int p, len = 1;
                    if (char.IsHighSurrogate(d[i]) && i + 1 < d.Length && char.IsLowSurrogate(d[i + 1])) { p = char.ConvertToUtf32(d[i], d[i + 1]); len = 2; }
                    else p = d[i];
                    string c = d.Substring(i, len), same;
                    i += len;
                    if (In(p, PruefRegeln.Akzente)) continue;
                    if (p < 128) sb.Append(Fold(p));
                    else if (PruefRegeln.Gleich.TryGetValue(c, out same)) sb.Append(same);
                    else sb.Append(' ');
                }
                v = sb.ToString();
            }
            lock (gate) { cache[cp] = v; }
            return v;
        }

        // one code point at position i of s: value and length in UTF-16 units; a lone surrogate gives -1
        static int Cp(string s, int i, out int len)
        {
            char c = s[i];
            if (char.IsHighSurrogate(c) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1])) { len = 2; return char.ConvertToUtf32(c, s[i + 1]); }
            len = 1;
            return char.IsSurrogate(c) ? -1 : c;
        }

        static string Clean(string s, out int n, out int tags)
        {
            var sb = new StringBuilder(s.Length);
            n = 0; tags = 0;
            bool inTag = false;
            for (int i = 0; i < s.Length;)
            {
                int len, cp = Cp(s, i, out len);
                if (cp >= 0 && In(cp, PruefRegeln.MarkenZeichen)) { tags++; if (!inTag) { sb.Append(PruefRegeln.MarkeVersteckt); inTag = true; } }
                else
                {
                    inTag = false;
                    if (cp < 0 || In(cp, PruefRegeln.Still)) { }
                    else if (In(cp, PruefRegeln.Unsichtbar) || In(cp, PruefRegeln.ZusatzZeichen)) n++;
                    else sb.Append(s, i, len);
                }
                i += len;
            }
            return sb.ToString();
        }

        sealed class View { public string T; public List<int> S = new List<int>(), E = new List<int>(); }

        static void Views(string s, out View normal, out View kompakt)
        {
            normal = new View(); kompakt = new View();
            var a = new StringBuilder(s.Length); var b = new StringBuilder(s.Length);
            for (int i = 0; i < s.Length;)
            {
                int len, cp = Cp(s, i, out len);
                string f = cp < 0 ? " " : Fold(cp);
                for (int k = 0; k < f.Length; k++)
                {
                    char c = f[k];
                    if (c == ' ' && (a.Length == 0 || a[a.Length - 1] == ' ')) continue;
                    a.Append(c); normal.S.Add(i); normal.E.Add(i + len);
                }
                i += len;
            }
            for (int k = 0; k < a.Length; k++)
            {
                char c = a[k], z;
                if (c == ' ') continue;
                b.Append(PruefRegeln.Ziffern.TryGetValue(c, out z) ? z : c); kompakt.S.Add(normal.S[k]); kompakt.E.Add(normal.E[k]);
            }
            normal.T = a.ToString(); kompakt.T = b.ToString();
        }

        public static string Falten(string s) { int n, t; View a, b; Views(Clean(s ?? "", out n, out t), out a, out b); return a.T; }

        static void Hit(PruefErgebnis res, string id, string art, string u)
        {
            if (!res.Hat(id)) res.Treffer.Add(new[] { id, art });
            if (Rang(u) > Rang(res.Urteil)) res.Urteil = u;
        }

        /// <summary>quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte).</summary>
        public static PruefErgebnis Pruefen(string text, string quelle, bool cloud)
        {
            text = text ?? "";
            bool fremd = quelle != "person";
            var res = new PruefErgebnis { Text = text };
            int limit = fremd ? PruefRegeln.FremdZeichen : PruefRegeln.PersonZeichen;
            if (!fremd && text.Length > limit) { Hit(res, "zu-lang", "groesse", "gestoppt"); return res; }
            int n, tags;
            string s = Clean(text, out n, out tags);
            res.Versteckt = n + tags;
            if (tags > 0) Hit(res, "versteckt-marken", "versteckt", "markiert");
            if (n >= PruefRegeln.VerstecktAb) Hit(res, "versteckt", "versteckt", "markiert");
            if (fremd && s.Length > limit) { s = s.Substring(0, limit) + "\n" + PruefRegeln.MarkeGekuerzt; Hit(res, "gekuerzt", "groesse", "frei"); }
            View normal, kompakt;
            Views(s, out normal, out kompakt);
            var spans = new List<int[]>();   // start, end, 1 = injektion, 0 = geheimnis
            int count = 0;
            foreach (var m in PruefRegeln.Muster)
            {
                string u = fremd ? ((cloud ? m.FremdCloud : null) ?? m.Fremd) : ((cloud ? m.PersonCloud : null) ?? m.Person);
                if (u == null || u == "frei") continue;
                View view = m.Sicht == "roh" ? null : m.Sicht == "kompakt" ? kompakt : normal;
                string t = view != null ? view.T : s;
                try
                {
                    for (Match x = m.Re.Match(t); x.Success && count < PruefRegeln.TrefferHoechstens; x = x.NextMatch())
                    {
                        if (x.Length == 0) continue;
                        count++;
                        Hit(res, m.Id, m.Art, u);
                        int a = view != null ? view.S[x.Index] : x.Index, b = view != null ? view.E[x.Index + x.Length - 1] : x.Index + x.Length;
                        if (m.Art == "injektion" || m.Art == "geheimnis") spans.Add(new[] { a, b, m.Art == "injektion" ? 1 : 0 });
                    }
                }
                catch (RegexMatchTimeoutException) { Hit(res, "pruefung-zeit", "groesse", fremd ? "gestoppt" : "markiert"); }
            }
            if (fremd && spans.Count > 0)
            {
                var wide = new List<int[]>();
                foreach (var sp in spans)
                {
                    int i = sp[0], j = sp[1];
                    if (sp[2] == 1)
                    {
                        while (i > 0 && sp[0] - i < PruefRegeln.Rand && s[i - 1] != '\n') i--;
                        while (j < s.Length && j - sp[1] < PruefRegeln.Rand && s[j] != '\n') j++;
                    }
                    wide.Add(new[] { i, j, sp[2] });
                }
                wide.Sort((p, q) => p[0] != q[0] ? p[0].CompareTo(q[0]) : q[1].CompareTo(p[1]));
                var merged = new List<int[]>();
                foreach (var w in wide)
                {
                    var l = merged.Count > 0 ? merged[merged.Count - 1] : null;
                    if (l != null && w[0] <= l[1]) { if (w[1] > l[1]) l[1] = w[1]; if (w[2] == 1) l[2] = 1; }
                    else merged.Add(new[] { w[0], w[1], w[2] });
                }
                var sb = new StringBuilder(s.Length);
                int pos = 0;
                foreach (var w in merged) { sb.Append(s, pos, w[0] - pos); sb.Append(w[2] == 1 ? PruefRegeln.MarkeInjektion : PruefRegeln.MarkeGeheimnis); pos = w[1]; }
                sb.Append(s, pos, s.Length - pos);
                s = sb.ToString();
                res.Entfernt = merged.Count;
            }
            res.Text = fremd ? s : text;
            return res;
        }
    }
}
