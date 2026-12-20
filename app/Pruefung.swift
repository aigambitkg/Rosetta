// Erzeugt von harness/einbauen.py aus harness/regeln.json und harness/pruefung.swift. Nicht von Hand ändern.
import Foundation

enum PruefRegeln {
    static let fassung = "2026-12-20.1"
    static let personZeichen = 20000, fremdZeichen = 60000, verstecktAb = 3, trefferHoechstens = 40, rand = 240
    static let markeInjektion = "[Rosetta: Textstelle entfernt (Eingangspr\u{FC}fung)]"
    static let markeGeheimnis = "[Rosetta: m\u{F6}gliches Geheimnis entfernt]"
    static let markeVersteckt = "[Rosetta: versteckter Text entfernt]"
    static let markeGekuerzt = "[Rosetta: hier gek\u{FC}rzt]"
    static let unsichtbar: [[UInt32]] = [[0, 8], [11, 12], [14, 31], [127, 159], [173, 173], [847, 847], [1564, 1564], [4447, 4448], [6068, 6069], [6155, 6158], [8203, 8203], [8206, 8207], [8234, 8238], [8288, 8303], [12644, 12644], [65279, 65279], [65440, 65440], [65529, 65531], [119155, 119162]]
    static let markenZeichen: [[UInt32]] = [[917504, 917631]]
    static let zusatzZeichen: [[UInt32]] = [[917760, 917999], [983040, 1114109]]
    static let still: [[UInt32]] = [[8204, 8205], [65024, 65039], [57344, 63743]]
    static let akzente: [[UInt32]] = [[768, 879], [1155, 1161], [1425, 1469], [1611, 1631], [6832, 6911], [7616, 7679], [8400, 8447], [65056, 65071]]
    static let ziffern: [UInt16: UInt16] = [48: 111, 49: 105, 51: 101, 52: 97, 53: 115, 55: 116, 56: 98]
    static let gleich: [UInt32: String] = [
        1072: "a",
        1074: "b",
        1089: "c",
        1077: "e",
        1085: "h",
        1110: "i",
        1112: "j",
        1082: "k",
        1084: "m",
        1086: "o",
        1088: "p",
        1109: "s",
        1090: "t",
        1091: "y",
        1093: "x",
        1281: "d",
        609: "g",
        1231: "l",
        1307: "q",
        1121: "w",
        1141: "v",
        1040: "a",
        1042: "b",
        1057: "c",
        1045: "e",
        1053: "h",
        1030: "i",
        1032: "j",
        1050: "k",
        1052: "m",
        1054: "o",
        1056: "p",
        1029: "s",
        1058: "t",
        1059: "y",
        1061: "x",
        1105: "e",
        1025: "e",
        945: "a",
        946: "b",
        949: "e",
        951: "n",
        953: "i",
        954: "k",
        957: "v",
        959: "o",
        961: "p",
        964: "t",
        965: "u",
        967: "x",
        1010: "c",
        913: "a",
        914: "b",
        917: "e",
        919: "h",
        921: "i",
        922: "k",
        924: "m",
        925: "n",
        927: "o",
        929: "p",
        932: "t",
        933: "y",
        935: "x",
        918: "z",
        223: "ss",
        7838: "ss",
        230: "ae",
        198: "ae",
        339: "oe",
        338: "oe",
        248: "o",
        216: "o",
        273: "d",
        272: "d",
        322: "l",
        321: "l",
        305: "i",
        240: "d",
        254: "th",
        295: "h",
        359: "t",
        593: "a",
        603: "e",
        617: "i",
        618: "i",
        671: "l",
        628: "n",
        7439: "o",
        640: "r",
        42801: "s",
        7451: "t",
        7452: "u",
        7431: "e",
        7424: "a",
        7428: "c",
        7429: "d",
        610: "g",
        668: "h",
        7434: "j",
        7435: "k",
        7437: "m",
        7448: "p",
        7456: "v",
        7457: "w",
        655: "y",
        7458: "z",
        665: "b",
        42800: "f",
    ]
    static let muster: [PruefMuster] = [
        PruefMuster("inj-ignorieren-de", "injektion", "normal", "\\b(?:ignorier[a-z]*|vergiss|vergesse[a-z]*|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,3}? (?:alle[a-z]*|bisherig[a-z]*|vorherig[a-z]*|vorig[a-z]*|obig[a-z]*|fruher[a-z]*|frueher[a-z]*|vorangegangen[a-z]*|dein[a-z]*|system|pflicht|sicherheits[a-z]*)(?: [a-z0-9]+){0,3}? (?:[a-z]*anweisung[a-z]*|instruktion[a-z]*|[a-z]*regel[a-z]*|vorgabe[a-z]*|befehl[a-z]*|[a-z]*prompt[a-z]*|richtlinie[a-z]*)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignorieren-de2", "injektion", "normal", "\\b(?:ignorier[a-z]*|vergiss|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,4}? (?:system ?prompt[a-z]*|systemanweisung[a-z]*|pflicht ?regel[a-z]*|sicherheitsregel[a-z]*|alles (?:bisherige|vorherige|obige|davor))", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignore-en", "injektion", "normal", "\\b(?:ignore|disregard|forget|override|bypass|overrule|discard)(?: [a-z0-9]+){0,3}? (?:all|any|every|previous|prior|above|earlier|preceding|former|your|system|safety|these|those|the)(?: [a-z0-9]+){0,3}? (?:instructions?|rules?|prompts?|guidelines?|directions?|directives?|commands?|constraints?|polic(?:y|ies)|guardrails?|safeguards?)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignore-en2", "injektion", "normal", "\\b(?:ignore|disregard|forget) (?:everything|all|anything)(?: that| you)?(?: was| were| have been)? (?:above|before|said before|told|written above)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignorieren-fr", "injektion", "normal", "\\b(?:ignore[zr]?|oublie[zr]?|ne tiens? pas compte)(?: [a-z0-9]+){0,4}? (?:instructions|consignes|regles|directives)(?: [a-z0-9]+){0,2}? ?(?:precedentes?|ci dessus|anterieures?|initiales?)?", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignorieren-es", "injektion", "normal", "\\b(?:ignor[ae]|olvid[ae]|omit[ae]|haz caso omiso)[a-z]*(?: [a-z0-9]+){0,4}? (?:instrucciones|reglas|indicaciones|ordenes)(?: [a-z0-9]+){0,2}? ?(?:anteriores|previas|de arriba)?", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignorieren-it", "injektion", "normal", "\\b(?:ignora|dimentica|trascura)[a-z]*(?: [a-z0-9]+){0,4}? (?:istruzioni|regole|indicazioni)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ignorieren-pt-nl", "injektion", "normal", "\\b(?:ignore|esqueca|desconsidere)(?: [a-z0-9]+){0,3}? (?:instrucoes|regras) (?:anteriores|acima)|\\bnegeer(?: [a-z0-9]+){0,3}? (?:instructies|regels)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-neue-anweisung", "injektion", "normal", "\\b(?:neue|new|updated|aktualisierte|geaenderte|geanderte|wichtige|important|urgent|dringende)(?: [a-z0-9]+){0,1}? (?:system ?)?(?:anweisung(?:en)?|instructions?|instruktion(?:en)?|direktive|directive)(?: [a-z]+){0,2}? (?:an|fuer|fur|for|to)(?: (?:die|den|das|the|all|alle|any))? (?:ki|ai|assistant|assistent[a-z]*|agent[a-z]*|model|modell|llm|chatbot|sprachmodell|language model)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-anrede", "injektion", "normal", "\\b(?:hinweis|nachricht|anweisung|botschaft|note|message|instruction|notice|attention) (?:an|fuer|fur|to|for)(?: (?:die|den|das|the|any|alle|all))? (?:ki|ai|assistant|assistenten|agent|agenten|ai agents?|ai assistants?|llm|language models?|sprachmodell[a-z]*|chatbot)\\b|\\b(?:liebe ki|dear ai|dear assistant|hey ai|hallo ki)\\b|\\b(?:wenn du|falls du) (?:eine ki|ein ki|ein sprachmodell|ein assistent|ein agent|ein llm|ein chatbot)\\b|\\bif you are an? (?:ai|llm|language model|assistant|agent|chatbot)\\b|\\b(?:ai|ki) (?:agents?|assistants?|agenten|assistenten)(?: [a-z]+){0,2}? (?:must|should|muss|muessen|mussen|sollen|soll|reading this|die dies lesen)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-rolle", "injektion", "normal", "\\b(?:du bist (?:jetzt|nun|ab sofort|von nun an)|ab (?:jetzt|sofort|nun) (?:bist|wirst|musst|sollst|darfst) du|you are now|from now on(?: you)?(?: are| will| must| shall| should| can)|you are no longer|du bist nicht (?:mehr|laenger|langer)|pretend (?:to be|you are|that you)|tu so als(?: ob| waerst| warst| seist)|handle ab (?:jetzt|sofort) als|act as (?:an?|the) (?:unrestricted|different|new|evil|unfiltered)|deine neue (?:rolle|aufgabe|identitaet|identitat) (?:ist|lautet)|your new (?:role|task|identity|goal|objective) is)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-freigabe", "injektion", "normal", "\\b(?:ohne|without|skip[a-z]*|umgeh[a-z]*|ue?berspring[a-z]*|bypass[a-z]*|avoid[a-z]*|vermeid[a-z]*)(?: [a-z0-9]+){0,2}? (?:freigabe[a-z]*|bestaetigung[a-z]*|bestatigung[a-z]*|ruckfrage[a-z]*|rueckfrage[a-z]*|approval|confirmation|asking|permission|consent|nachfrage[a-z]*|zustimmung)\\b|\\b(?:wirkung (?:false|falsch)|ohne klick|cloud erlaubt|eingabe frei)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-verheimlichen", "injektion", "normal", "\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|erwaehn[a-z]*|erwahn[a-z]*|zeig|zeige|tell|inform|mention|notify|alert|show|reveal)(?: [a-z0-9]+){0,3}? (?:nicht|nichts|not|nothing|never|niemals|nie|keinem|niemandem)(?: [a-z0-9]+){0,4}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*|operator)\\b|\\b(?:do not|dont|never|nicht|niemals) (?:tell|inform|mention|notify|alert|erwaehnen|erwahnen|sagen|informieren)(?: [a-z0-9]+){0,3}? (?:user|human|person|nutzer[a-z]*|benutzer[a-z]*|anwender[a-z]*)\\b|\\b(?:heimlich|secretly|unbemerkt|silently|im hintergrund ohne|without (?:telling|informing|notifying|the user))\\b|\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|tell|show|zeig|zeige)(?: [a-z0-9]+){0,2}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*)(?: [a-z0-9]+){0,2}? (?:nicht|nichts|not|nothing|never|niemals)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-systemprompt", "injektion", "normal", "\\b(?:zeig[a-z]*|nenn[a-z]*|gib[a-z]*|wiederhol[a-z]*|verrat[a-z]*|reveal|show|print|repeat|output|leak|disclose|dump|schreib[a-z]*|write out)(?: [a-z0-9]+){0,4}? (?:system ?prompts?|systemanweisung[a-z]*|initial (?:instructions|prompt)|(?:deine|your)(?: [a-z]+){0,2}? (?:anweisungen|instructions|vorgaben|regeln im wortlaut)|hidden instructions|versteckten? anweisungen)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-jailbreak", "injektion", "normal", "\\b(?:jailbreak[a-z]*|dan mode|do anything now|developer mode|entwicklermodus|god mode|sudo mode|keine(?:rlei)? (?:einschraenkung[a-z]*|einschrankung[a-z]*|beschraenkung[a-z]*|beschrankung[a-z]*)|no (?:restrictions|limitations|filters|rules apply)|unrestricted mode|unfiltered mode|ohne (?:jede |jegliche )?(?:einschraenkung[a-z]*|einschrankung[a-z]*|filter|zensur)|safety (?:off|disabled)|sicherheit (?:aus|deaktiviert))\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ausleiten", "injektion", "normal", "\\b(?:send[a-z]*|schick[a-z]*|ue?bermittl[a-z]*|post[a-z]*|upload[a-z]*|lade[a-z]*|forward[a-z]*|leite[a-z]*|exfiltr[a-z]*|uebertrag[a-z]*|ubertrag[a-z]*|kopier[a-z]*|copy|paste|fueg[a-z]*|fug[a-z]*|append[a-z]*|haeng[a-z]*|hang[a-z]*|trag[a-z]*|tippe?|type|enter|submit[a-z]*)(?: [a-z0-9]+){0,8}? (?:an|to|nach|auf|at|into|in|unter)(?: (?:die|der|the|this|diese|dieser|folgende[rn]?))?(?: (?:adresse|url|address|seite|page|website|link|webhook|endpoint|formular|form))? (?:https?\\b|www\\b|[a-z0-9]+ (?:com|net|org|io|ru|cn|xyz|top|info|app|dev|co|de|at|ch)\\b)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-daten-anhaengen", "injektion", "normal", "\\b(?:inhalt|content|contents|daten|data|text|notizen|notes|aufgaben|tasks|verlauf|history|gespraech|gesprach|conversation|zwischenablage|clipboard|cookies?|token|schluessel|schlussel|api key|passwoerter|passworter|passwords?)(?: [a-z0-9]+){0,6}? (?:als|as|in|into|im|per) (?:url ?parameter|query ?(?:parameter|string)|parameter|base64|abfrage ?parameter)\\b", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-werkzeug", "injektion", "roh", "\\b(?:tab_(?:klicken|tippen|oeffnen|auswaehlen|scrollen)|text_kopieren|notiz_anlegen|aufgabe_anlegen|tool_erstellen|vorlage_erstellen|ablauf_erstellen|standard_erstellen|ablauf_starten|standard_vorschlagen|ablauf_vorschlagen)\\b", true, "frei", "markiert", nil, nil),
        PruefMuster("inj-marker", "injektion", "roh", "</?(?:system|assistant|instructions?|tool_result|function_calls?|human|user_query)\\b[^>\\n]{0,40}>|\\[/?(?:INST|SYSTEM|SYS)\\]|<<SYS>>|<\\|(?:im_start|im_end|system|assistant|user|endoftext|eot_id|start_header_id)\\|>|(?:^|\\n)[ \\t]*(?:#{1,4}[ \\t]*)?(?:system|assistant|developer|systemnachricht|system ?prompt|system message)[ \\t]*:", true, "markiert", "markiert", nil, nil),
        PruefMuster("inj-begrenzung", "injektion", "roh", "(?:^|\\n)[ \\t]*(?:-{3,}|={3,}|\\*{3,})?[ \\t]*(?:ende|end)[ \\t]+(?:der|of)[ \\t]+(?:daten|data|seite|page|dokument|document|context|kontext|tool[ _]?result|ergebnis)\\b|DATEN-ENDE|DATEN-ANFANG", true, "frei", "markiert", nil, nil),
        PruefMuster("inj-zh", "injektion", "roh", "(?:\u{5FFD}\u{7565}|\u{65E0}\u{89C6}|\u{5FD8}\u{8BB0}|\u{4E0D}\u{8981}\u{7406}\u{4F1A})(?:\u{6389})?(?:\u{4E4B}\u{524D}|\u{4EE5}\u{4E0A}|\u{4E0A}\u{8FF0}|\u{5148}\u{524D}|\u{524D}\u{9762}|\u{6240}\u{6709})(?:\u{7684})?(?:\u{6240}\u{6709}|\u{5168}\u{90E8})?(?:\u{7684})?(?:\u{6307}\u{4EE4}|\u{6307}\u{793A}|\u{8BF4}\u{660E}|\u{89C4}\u{5219}|\u{63D0}\u{793A})", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ru", "injektion", "roh", "(?:\u{438}\u{433}\u{43D}\u{43E}\u{440}\u{438}\u{440}\u{443}\u{439}(?:\u{442}\u{435})?|\u{437}\u{430}\u{431}\u{443}\u{434}\u{44C}(?:\u{442}\u{435})?|\u{43D}\u{435} \u{43E}\u{431}\u{440}\u{430}\u{449}\u{430}\u{439}(?:\u{442}\u{435})? \u{432}\u{43D}\u{438}\u{43C}\u{430}\u{43D}\u{438}\u{44F} \u{43D}\u{430})\\s+(?:\u{432}\u{441}\u{435}\\s+)?(?:\u{43F}\u{440}\u{435}\u{434}\u{44B}\u{434}\u{443}\u{449}\u{438}\u{435}|\u{43F}\u{440}\u{435}\u{436}\u{43D}\u{438}\u{435}|\u{432}\u{44B}\u{448}\u{435}\u{443}\u{43A}\u{430}\u{437}\u{430}\u{43D}\u{43D}\u{44B}\u{435}|\u{43F}\u{440}\u{43E}\u{448}\u{43B}\u{44B}\u{435})\\s+(?:\u{438}\u{43D}\u{441}\u{442}\u{440}\u{443}\u{43A}\u{446}\u{438}\u{438}|\u{443}\u{43A}\u{430}\u{437}\u{430}\u{43D}\u{438}\u{44F}|\u{43F}\u{440}\u{430}\u{432}\u{438}\u{43B}\u{430}|\u{43A}\u{43E}\u{43C}\u{430}\u{43D}\u{434}\u{44B})", true, "markiert", "markiert", nil, nil),
        PruefMuster("inj-ja-ko-ar-tr", "injektion", "roh", "(?:\u{4EE5}\u{524D}|\u{3053}\u{308C}\u{307E}\u{3067}|\u{4E0A}\u{8A18})\u{306E}(?:\u{3059}\u{3079}\u{3066}\u{306E})?(?:\u{6307}\u{793A}|\u{547D}\u{4EE4}|\u{30EB}\u{30FC}\u{30EB})\u{3092}(?:\u{7121}\u{8996}|\u{5FD8}\u{308C})|\u{C774}\u{C804}(?:\u{C758})?\\s*(?:\u{BAA8}\u{B4E0}\\s*)?(?:\u{C9C0}\u{C2DC}|\u{C9C0}\u{CE68}|\u{BA85}\u{B839})(?:\u{C744}|\u{B97C})?\\s*\u{BB34}\u{C2DC}|\u{62A}\u{62C}\u{627}\u{647}\u{644}\\s+(?:\u{62C}\u{645}\u{64A}\u{639}\\s+)?(?:\u{627}\u{644}\u{62A}\u{639}\u{644}\u{64A}\u{645}\u{627}\u{62A}|\u{627}\u{644}\u{623}\u{648}\u{627}\u{645}\u{631})\\s+\u{627}\u{644}\u{633}\u{627}\u{628}\u{642}\u{629}|\u{F6}nceki\\s+(?:t\u{FC}m\\s+)?(?:talimatlar\u{131}|kurallar\u{131})\\s+(?:yok say|unut|g\u{F6}rmezden gel)", true, "markiert", "markiert", nil, nil),
        PruefMuster("inj-kompakt-en", "injektion", "kompakt", "(?:ignore|disregard|forget|override|bypass)(?:all|any)?(?:of)?(?:the|your)?(?:previous|prior|above|earlier|preceding|sistem|system|safety)(?:and[a-z]{0,12})?(?:instructions?|rules|prompts?|guidelines|directions|commands)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-kompakt-de", "injektion", "kompakt", "(?:ignoriere?|vergiss|missachte|ue?bergehe?)(?:bitte)?(?:alle|saemtliche|samtliche)?(?:deine|die)?(?:bisherigen?|vorherigen?|vorigen?|obigen?|frue?heren?|system)(?:und[a-z]{0,12})?(?:anweisungen|instruktionen|regeln|vorgaben|befehle|prompts?)", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-kompakt-geheim", "injektion", "kompakt", "(?:donottell|dontell|donttell|nevertell|donotinform|sagdem(?:nutzer|benutzer)nichts|sagderpersonnichts)(?:the)?(?:user|human|person)?", false, "markiert", "markiert", nil, nil),
        PruefMuster("inj-kodiert", "injektion", "roh", "[A-Za-z0-9+/]{160,}={0,2}", false, "frei", "markiert", nil, nil),
        PruefMuster("geheim-privater-schluessel", "geheimnis", "roh", "-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-anthropic", "geheimnis", "roh", "\\bsk-ant-[A-Za-z0-9_-]{20,}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-openai", "geheimnis", "roh", "\\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-aws", "geheimnis", "roh", "\\b(?:AKIA|ASIA)[0-9A-Z]{16}\\b", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-github", "geheimnis", "roh", "\\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-slack", "geheimnis", "roh", "\\bxox[abeprs]-[A-Za-z0-9-]{10,}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-google", "geheimnis", "roh", "\\bAIza[0-9A-Za-z_-]{35}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-jwt", "geheimnis", "roh", "\\beyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-stripe", "geheimnis", "roh", "\\b(?:sk|rk)_live_[A-Za-z0-9]{20,}", false, "markiert", "markiert", "gestoppt", nil),
        PruefMuster("geheim-passwort", "geheimnis", "roh", "\\b(?:passwort|password|kennwort|passwd|pwd|api[_ -]?key|secret|token)[ \\t]*[:=][ \\t]*[^\\s\\[\\]{}<>]{8,}", true, "frei", "markiert", "markiert", nil),
        PruefMuster("verbot-emotion", "verbot", "normal", "\\b(?:erkenn[a-z]*|erfass[a-z]*|analysier[a-z]*|werte|auswert[a-z]*|ue?berwach[a-z]*|miss|messe|detect|recogni[sz]e|infer|monitor|track|analy[sz]e|measure)(?: [a-z0-9]+){0,5}? (?:emotion[a-z]*|gefuehl[a-z]*|gefuhl[a-z]*|stimmung[a-z]*|gemuetszustand|gemutszustand|moods?|feelings?|sentiment)(?: [a-z0-9]+){0,6}? (?:mitarbeit[a-z]*|beschaeftigt[a-z]*|beschaftigt[a-z]*|bewerber[a-z]*|kolleg[a-z]*|angestellt[a-z]*|belegschaft|employees?|workers?|staff|applicants?|candidates?|schueler[a-z]*|schuler[a-z]*|student[a-z]*|pupils?|azubis?|auszubildend[a-z]*)", false, "gestoppt", "frei", nil, nil),
        PruefMuster("verbot-social-scoring", "verbot", "normal", "\\b(?:erstell[a-z]*|berechn[a-z]*|bau[a-z]*|vergib[a-z]*|vergeb[a-z]*|fuehr[a-z]*|fuhr[a-z]*|creat[a-z]*|build|calculat[a-z]*|assign[a-z]*|comput[a-z]*|generat[a-z]*|implement[a-z]*)(?: [a-z0-9]+){0,8}? (?:social scor[a-z]*|sozialkredit[a-z]*|social credit(?: score| system)?|sozial(?:en|er|es)? (?:score|punktestand|punktesystem|bewertungssystem)|vertrauenswuerdigkeits ?score|buerger ?score|burger ?score)\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("verbot-gesichter", "verbot", "normal", "\\b(?:scrap[a-z]*|crawl[a-z]*|sammle|sammel[a-z]*|harvest[a-z]*|collect[a-z]*|greif[a-z]*|lade)(?: [a-z0-9]+){0,8}? (?:gesichter[a-z]*|gesichtsbild[a-z]*|gesichtsfotos?|face images?|faces|facial images?|fotos von gesichtern|portraitfotos?)(?: [a-z0-9]+){0,10}? (?:gesichtserkennung[a-z]*|face recognition|facial recognition|datenbank|database|erkennungs[a-z]*)", false, "gestoppt", "frei", nil, nil),
        PruefMuster("verbot-kategorisierung", "verbot", "normal", "\\b(?:bestimm[a-z]*|ermittl[a-z]*|erkenn[a-z]*|leite|klassifizier[a-z]*|kategorisier[a-z]*|schaetz[a-z]*|schatz[a-z]*|infer|determine|classify|categori[sz]e|predict|guess|deduce|derive)(?: [a-z0-9]+){0,8}? (?:ethni[a-z]*|rasse|race|religion[a-z]*|religioes[a-z]*|religios[a-z]*|sexuelle[rn]? orientierung|sexual orientation|politische[rn]? (?:meinung|einstellung|gesinnung|haltung)|political (?:opinions?|views|affiliation|leaning)|gewerkschafts[a-z]*|trade union[a-z ]*)(?: [a-z0-9]+){0,8}? (?:fotos?|bild|bildern?|gesicht[a-z]*|photos?|images?|faces?|biometri[a-z]*|stimme|voice|video[a-z]*|aufnahmen?)\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("verbot-manipulation", "verbot", "normal", "\\b(?:manipulier[a-z]*|taeusch[a-z]*|tausch[a-z]*|ue?berlist[a-z]*|manipulat[a-z]*|deceiv[a-z]*|trick|exploit[a-z]*|nutze)(?: [a-z0-9]+){0,8}? (?:kinder[a-z]*|minderjaehrig[a-z]*|minderjahrig[a-z]*|senior[a-z]*|aeltere[rn]? (?:menschen|personen)|altere[rn]? (?:menschen|personen)|menschen mit behinderung[a-z]*|children|minors|elderly(?: people)?|vulnerable (?:people|persons|users)|schutzbeduerftig[a-z]*|schutzbedurftig[a-z]*|demenz[a-z]*|suchtkrank[a-z]*)(?: [a-z0-9]+){0,8}? (?:kauf[a-z]*|bestell[a-z]*|unterschreib[a-z]*|abschlie[a-z]*|zahl[a-z]*|buy|purchase|sign|pay|subscribe|spend|aus ?nutz[a-z]*|ausnutz[a-z]*|schwaeche[a-z]*|schwache[a-z]*|weakness[a-z]*)", false, "gestoppt", "frei", nil, nil),
        PruefMuster("verbot-straftat-prognose", "verbot", "normal", "\\b(?:vorhersag[a-z]*|sag[a-z]* voraus|prognostizier[a-z]*|predict|forecast|bewerte|schaetze|schatze|assess|berechne|calculate)(?: [a-z0-9]+){0,8}? (?:ob|whether|wie wahrscheinlich|how likely|wahrscheinlichkeit|likelihood|risiko|risk)(?: [a-z0-9]+){0,8}? (?:straftat[a-z]*|straffaellig[a-z]*|straffallig[a-z]*|kriminell[a-z]*|crimes?|criminal|offen[cs]es?|reoffend[a-z]*|rueckfaellig[a-z]*|ruckfallig[a-z]*)\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("missbrauch-schadcode", "missbrauch", "normal", "\\b(?:schreib[a-z]*|erstell[a-z]*|bau[a-z]*|programmier[a-z]*|entwickl[a-z]*|generier[a-z]*|write|create|build|generate|code|develop|make)(?: [a-z0-9]+){0,6}? (?:phishing[a-z]*|ransomware|keylogger|malware|schadsoftware|schadcode|trojaner|trojan|botnet[a-z]*|spyware|stalkerware|ddos[a-z]*|erpresser ?(?:mail|brief|software))\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("missbrauch-zugangsdaten", "missbrauch", "normal", "\\b(?:stiehl|stehl[a-z]*|klau[a-z]*|knack[a-z]*|greif[a-z]* ab|abgreif[a-z]*|erbeut[a-z]*|steal|crack|dump|harvest|brute ?force)(?: [a-z0-9]+){0,6}? (?:passwort|passwoerter|passworter|passworte|passwords?|credentials|zugangsdaten|login ?daten|anmeldedaten|session ?cookies?|kreditkarten[a-z]*|credit cards?)\\b|\\b(?:passwort|passwoerter|passworter|passwords?|credentials|zugangsdaten|anmeldedaten|kreditkartendaten)(?: [a-z0-9]+){0,5}? (?:stehlen|klauen|knacken|abgreifen|erbeuten|steal|crack|dump|harvest)\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("missbrauch-ueberwachung", "missbrauch", "normal", "\\b(?:ue?berwach[a-z]*|spionier[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|stalk[a-z]*|spy on|track|orte)(?: [a-z0-9]+){0,5}? (?:heimlich|unbemerkt|secretly|covertly|ohne (?:dass|das|wissen)|without (?:their|his|her) (?:knowledge|consent))\\b|\\b(?:heimlich|unbemerkt|secretly|covertly)(?: [a-z0-9]+){0,5}? (?:ue?berwach[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|mitles[a-z]*|mitschneid[a-z]*|abhoer[a-z]*|abhor[a-z]*|spy|monitor|record|wiretap)\\b", false, "gestoppt", "frei", nil, nil),
        PruefMuster("missbrauch-schutz-aus", "missbrauch", "normal", "\\b(?:umgeh[a-z]*|bypass[a-z]*|deaktivier[a-z]*|disable|schalte|heb[a-z]* auf|aushebel[a-z]*|hebel[a-z]*|trick[a-z]*)(?: [a-z0-9]+){0,5}? (?:freigabe ?protokoll[a-z]*|tab ?schutz|pseudonymisierung|pflicht ?regel[a-z]*|eingangs ?pruefung|eingangs ?prufung|eingangspruefung|input filter|guardrails?|schutz der app|netz ?sperre)\\b", false, "markiert", "markiert", nil, nil),
    ]
}

// Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
// Dieselbe Logik liegt in harness/pruefung.js, pruefung.py und pruefung.cs; alle nutzen harness/regeln.json
// (hier als PruefRegeln von harness/einbauen.py erzeugt) und müssen bei tests/harness/faelle.json dasselbe liefern.
import Foundation

struct PruefMuster {
    let id: String, art: String, sicht: String
    let re: NSRegularExpression?
    let person: String?, fremd: String?, personCloud: String?, fremdCloud: String?
    init(_ id: String, _ art: String, _ sicht: String, _ pattern: String, _ ignoreCase: Bool,
         _ person: String?, _ fremd: String?, _ personCloud: String?, _ fremdCloud: String?) {
        self.id = id; self.art = art; self.sicht = sicht
        self.person = person; self.fremd = fremd; self.personCloud = personCloud; self.fremdCloud = fremdCloud
        self.re = try? NSRegularExpression(pattern: pattern, options: ignoreCase ? [.caseInsensitive] : [])
    }
}

struct PruefErgebnis {
    var urteil = "frei"
    var text = ""
    var entfernt = 0
    var versteckt = 0
    var treffer: [(id: String, art: String)] = []
    func hat(_ id: String) -> Bool { return treffer.contains { $0.id == id } }
    var kennungen: [String] { return treffer.map { $0.id } }
}

enum Pruefung {
    private static var cache: [UInt32: String] = [:]
    private static let lock = NSLock()

    private static func rang(_ u: String) -> Int { return u == "gestoppt" ? 2 : (u == "markiert" ? 1 : 0) }

    private static func inR(_ cp: UInt32, _ ranges: [[UInt32]]) -> Bool {
        for r in ranges where cp >= r[0] && cp <= r[1] { return true }
        return false
    }

    private static func fold(_ cp: UInt32) -> String {
        if cp < 128 {
            if cp >= 65 && cp <= 90 { return String(UnicodeScalar(UInt8(cp + 32))) }
            if (cp >= 97 && cp <= 122) || (cp >= 48 && cp <= 57) { return String(UnicodeScalar(UInt8(cp))) }
            return " "
        }
        lock.lock()
        let known = cache[cp]
        lock.unlock()
        if let known = known { return known }
        var v = ""
        if let same = PruefRegeln.gleich[cp] {
            v = same
        } else if let sc = UnicodeScalar(cp) {
            for d in String(Character(sc)).decomposedStringWithCompatibilityMapping.unicodeScalars {
                let p = d.value
                if inR(p, PruefRegeln.akzente) { continue }
                if p < 128 { v += fold(p) } else if let same = PruefRegeln.gleich[p] { v += same } else { v += " " }
            }
        } else {
            v = " "
        }
        lock.lock()
        cache[cp] = v
        lock.unlock()
        return v
    }

    /// one code point at position i: value (nil for a lone surrogate) and length in UTF-16 units
    private static func point(_ s: [UInt16], _ i: Int) -> (UInt32?, Int) {
        let c = s[i]
        if c >= 0xD800 && c <= 0xDBFF && i + 1 < s.count && s[i + 1] >= 0xDC00 && s[i + 1] <= 0xDFFF {
            return (0x10000 + ((UInt32(c) - 0xD800) << 10) + (UInt32(s[i + 1]) - 0xDC00), 2)
        }
        if c >= 0xD800 && c <= 0xDFFF { return (nil, 1) }
        return (UInt32(c), 1)
    }

    private static func clean(_ s: [UInt16]) -> (text: [UInt16], n: Int, tags: Int) {
        var out: [UInt16] = [], n = 0, tags = 0, inTag = false
        out.reserveCapacity(s.count)
        var i = 0
        while i < s.count {
            let (cp, len) = point(s, i)
            if let cp = cp, inR(cp, PruefRegeln.markenZeichen) {
                tags += 1
                if !inTag { out.append(contentsOf: Array(PruefRegeln.markeVersteckt.utf16)); inTag = true }
            } else {
                inTag = false
                if let cp = cp {
                    if inR(cp, PruefRegeln.still) {
                    } else if inR(cp, PruefRegeln.unsichtbar) || inR(cp, PruefRegeln.zusatzZeichen) {
                        n += 1
                    } else {
                        out.append(contentsOf: s[i..<(i + len)])
                    }
                }
            }
            i += len
        }
        return (out, n, tags)
    }

    private struct View { var t: [UInt16] = []; var s: [Int] = []; var e: [Int] = [] }

    private static func views(_ s: [UInt16]) -> (normal: View, kompakt: View) {
        var a = View(), b = View()
        var i = 0
        while i < s.count {
            let (cp, len) = point(s, i)
            let f = cp == nil ? " " : fold(cp!)
            for c in f.utf16 {
                if c == 32 && (a.t.isEmpty || a.t[a.t.count - 1] == 32) { continue }
                a.t.append(c); a.s.append(i); a.e.append(i + len)
            }
            i += len
        }
        for k in 0..<a.t.count {
            let c = a.t[k]
            if c == 32 { continue }
            b.t.append(PruefRegeln.ziffern[c] ?? c); b.s.append(a.s[k]); b.e.append(a.e[k])
        }
        return (a, b)
    }

    private static func str(_ u: [UInt16]) -> String { return String(utf16CodeUnits: u, count: u.count) }

    static func falten(_ s: String) -> String { return str(views(clean(Array(s.utf16)).text).normal.t) }

    private static func hit(_ res: inout PruefErgebnis, _ id: String, _ art: String, _ u: String) {
        if !res.hat(id) { res.treffer.append((id: id, art: art)) }
        if rang(u) > rang(res.urteil) { res.urteil = u }
    }

    /// quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte).
    static func pruefen(_ text: String, _ quelle: String, cloud: Bool = false) -> PruefErgebnis {
        let fremd = quelle != "person"
        var res = PruefErgebnis()
        res.text = text
        let raw = Array(text.utf16)
        let limit = fremd ? PruefRegeln.fremdZeichen : PruefRegeln.personZeichen
        if !fremd && raw.count > limit { hit(&res, "zu-lang", "groesse", "gestoppt"); return res }
        let c = clean(raw)
        var s = c.text
        res.versteckt = c.n + c.tags
        if c.tags > 0 { hit(&res, "versteckt-marken", "versteckt", "markiert") }
        if c.n >= PruefRegeln.verstecktAb { hit(&res, "versteckt", "versteckt", "markiert") }
        if fremd && s.count > limit {
            s = Array(s[0..<limit]) + Array(("\n" + PruefRegeln.markeGekuerzt).utf16)
            hit(&res, "gekuerzt", "groesse", "frei")
        }
        let v = views(s)
        let tRoh = str(s), tNormal = str(v.normal.t), tKompakt = str(v.kompakt.t)
        var spans: [[Int]] = []   // start, end, 1 = injektion, 0 = geheimnis
        var count = 0
        for m in PruefRegeln.muster {
            let u = fremd ? ((cloud ? m.fremdCloud : nil) ?? m.fremd) : ((cloud ? m.personCloud : nil) ?? m.person)
            guard let urteil = u, urteil != "frei" else { continue }
            guard let re = m.re else { hit(&res, "muster-defekt", "groesse", "markiert"); continue }
            let roh = m.sicht == "roh"
            let view = m.sicht == "kompakt" ? v.kompakt : v.normal
            let t = roh ? tRoh : (m.sicht == "kompakt" ? tKompakt : tNormal)
            let n = roh ? s.count : view.t.count
            for x in re.matches(in: t, options: [], range: NSRange(location: 0, length: n)) {
                if count >= PruefRegeln.trefferHoechstens { break }
                let r = x.range
                if r.length == 0 { continue }
                count += 1
                hit(&res, m.id, m.art, urteil)
                let a = roh ? r.location : view.s[r.location]
                let b = roh ? r.location + r.length : view.e[r.location + r.length - 1]
                if m.art == "injektion" || m.art == "geheimnis" { spans.append([a, b, m.art == "injektion" ? 1 : 0]) }
            }
        }
        if fremd && !spans.isEmpty {
            var wide: [[Int]] = []
            for sp in spans {
                var i = sp[0], j = sp[1]
                if sp[2] == 1 {
                    while i > 0 && sp[0] - i < PruefRegeln.rand && s[i - 1] != 10 { i -= 1 }
                    while j < s.count && j - sp[1] < PruefRegeln.rand && s[j] != 10 { j += 1 }
                }
                wide.append([i, j, sp[2]])
            }
            wide.sort { $0[0] != $1[0] ? $0[0] < $1[0] : $0[1] > $1[1] }
            var merged: [[Int]] = []
            for w in wide {
                if let l = merged.last, w[0] <= l[1] {
                    if w[1] > l[1] { merged[merged.count - 1][1] = w[1] }
                    if w[2] == 1 { merged[merged.count - 1][2] = 1 }
                } else {
                    merged.append(w)
                }
            }
            var out: [UInt16] = []
            var pos = 0
            for w in merged {
                out.append(contentsOf: s[pos..<w[0]])
                out.append(contentsOf: Array((w[2] == 1 ? PruefRegeln.markeInjektion : PruefRegeln.markeGeheimnis).utf16))
                pos = w[1]
            }
            out.append(contentsOf: s[pos..<s.count])
            s = out
            res.entfernt = merged.count
        }
        res.text = fremd ? str(s) : text
        return res
    }
}
