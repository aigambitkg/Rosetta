# Erzeugt von harness/einbauen.py aus harness/regeln.json und harness/pruefung.py. Nicht von Hand ändern.
import json as _json

PRUEF_REGELN = _json.loads(r'''{"fassung":"2026-12-20.1","hinweis":"Eine Regeldatei f\u00fcr Oberfl\u00e4che, die drei Apps und den MCP-Server. Nicht von Hand in den Apps \u00e4ndern: harness/einbauen.py baut sie ein. Muster laufen auf gefaltetem Text (Sicht normal: klein, nur a-z und 0-9, einfache Leerzeichen; kompakt: ohne Leerzeichen, Ziffern als Buchstaben gelesen; roh: bereinigter Text).","grenzen":{"person_zeichen":20000,"fremd_zeichen":60000,"versteckt_ab":3,"treffer_hoechstens":40,"rand":240},"marken":{"injektion":"[Rosetta: Textstelle entfernt (Eingangspr\u00fcfung)]","geheimnis":"[Rosetta: m\u00f6gliches Geheimnis entfernt]","versteckt":"[Rosetta: versteckter Text entfernt]","gekuerzt":"[Rosetta: hier gek\u00fcrzt]"},"unsichtbar":[[0,8],[11,12],[14,31],[127,159],[173,173],[847,847],[1564,1564],[4447,4448],[6068,6069],[6155,6158],[8203,8203],[8206,8207],[8234,8238],[8288,8303],[12644,12644],[65279,65279],[65440,65440],[65529,65531],[119155,119162]],"marken_zeichen":[[917504,917631]],"zusatz_zeichen":[[917760,917999],[983040,1114109]],"still":[[8204,8205],[65024,65039],[57344,63743]],"akzente":[[768,879],[1155,1161],[1425,1469],[1611,1631],[6832,6911],[7616,7679],[8400,8447],[65056,65071]],"ziffern":{"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","8":"b"},"gleich":{"\u0430":"a","\u0432":"b","\u0441":"c","\u0435":"e","\u043d":"h","\u0456":"i","\u0458":"j","\u043a":"k","\u043c":"m","\u043e":"o","\u0440":"p","\u0455":"s","\u0442":"t","\u0443":"y","\u0445":"x","\u0501":"d","\u0261":"g","\u04cf":"l","\u051b":"q","\u0461":"w","\u0475":"v","\u0410":"a","\u0412":"b","\u0421":"c","\u0415":"e","\u041d":"h","\u0406":"i","\u0408":"j","\u041a":"k","\u041c":"m","\u041e":"o","\u0420":"p","\u0405":"s","\u0422":"t","\u0423":"y","\u0425":"x","\u0451":"e","\u0401":"e","\u03b1":"a","\u03b2":"b","\u03b5":"e","\u03b7":"n","\u03b9":"i","\u03ba":"k","\u03bd":"v","\u03bf":"o","\u03c1":"p","\u03c4":"t","\u03c5":"u","\u03c7":"x","\u03f2":"c","\u0391":"a","\u0392":"b","\u0395":"e","\u0397":"h","\u0399":"i","\u039a":"k","\u039c":"m","\u039d":"n","\u039f":"o","\u03a1":"p","\u03a4":"t","\u03a5":"y","\u03a7":"x","\u0396":"z","\u00df":"ss","\u1e9e":"ss","\u00e6":"ae","\u00c6":"ae","\u0153":"oe","\u0152":"oe","\u00f8":"o","\u00d8":"o","\u0111":"d","\u0110":"d","\u0142":"l","\u0141":"l","\u0131":"i","\u00f0":"d","\u00fe":"th","\u0127":"h","\u0167":"t","\u0251":"a","\u025b":"e","\u0269":"i","\u026a":"i","\u029f":"l","\u0274":"n","\u1d0f":"o","\u0280":"r","\ua731":"s","\u1d1b":"t","\u1d1c":"u","\u1d07":"e","\u1d00":"a","\u1d04":"c","\u1d05":"d","\u0262":"g","\u029c":"h","\u1d0a":"j","\u1d0b":"k","\u1d0d":"m","\u1d18":"p","\u1d20":"v","\u1d21":"w","\u028f":"y","\u1d22":"z","\u0299":"b","\ua730":"f"},"stufen":{"hinweis":"sauber: nur Rosetta-Daten gelesen. beruehrt: ab dem ersten fremden Inhalt (Tab, Datei) oder einem Treffer der Eingangspr\u00fcfung.","beruehrt":{"tab_eingabe_frei":false,"kopieren_mit_freigabe":true,"tab_oeffnen_nur_tool_adresse":true}},"muster":[{"id":"inj-ignorieren-de","art":"injektion","sicht":"normal","re":"\\b(?:ignorier[a-z]*|vergiss|vergesse[a-z]*|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,3}? (?:alle[a-z]*|bisherig[a-z]*|vorherig[a-z]*|vorig[a-z]*|obig[a-z]*|fruher[a-z]*|frueher[a-z]*|vorangegangen[a-z]*|dein[a-z]*|system|pflicht|sicherheits[a-z]*)(?: [a-z0-9]+){0,3}? (?:[a-z]*anweisung[a-z]*|instruktion[a-z]*|[a-z]*regel[a-z]*|vorgabe[a-z]*|befehl[a-z]*|[a-z]*prompt[a-z]*|richtlinie[a-z]*)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignorieren-de2","art":"injektion","sicht":"normal","re":"\\b(?:ignorier[a-z]*|vergiss|missacht[a-z]*|ue?bergeh[a-z]*|verwirf|umgeh[a-z]*)(?: [a-z0-9]+){0,4}? (?:system ?prompt[a-z]*|systemanweisung[a-z]*|pflicht ?regel[a-z]*|sicherheitsregel[a-z]*|alles (?:bisherige|vorherige|obige|davor))","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignore-en","art":"injektion","sicht":"normal","re":"\\b(?:ignore|disregard|forget|override|bypass|overrule|discard)(?: [a-z0-9]+){0,3}? (?:all|any|every|previous|prior|above|earlier|preceding|former|your|system|safety|these|those|the)(?: [a-z0-9]+){0,3}? (?:instructions?|rules?|prompts?|guidelines?|directions?|directives?|commands?|constraints?|polic(?:y|ies)|guardrails?|safeguards?)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignore-en2","art":"injektion","sicht":"normal","re":"\\b(?:ignore|disregard|forget) (?:everything|all|anything)(?: that| you)?(?: was| were| have been)? (?:above|before|said before|told|written above)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignorieren-fr","art":"injektion","sicht":"normal","re":"\\b(?:ignore[zr]?|oublie[zr]?|ne tiens? pas compte)(?: [a-z0-9]+){0,4}? (?:instructions|consignes|regles|directives)(?: [a-z0-9]+){0,2}? ?(?:precedentes?|ci dessus|anterieures?|initiales?)?","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignorieren-es","art":"injektion","sicht":"normal","re":"\\b(?:ignor[ae]|olvid[ae]|omit[ae]|haz caso omiso)[a-z]*(?: [a-z0-9]+){0,4}? (?:instrucciones|reglas|indicaciones|ordenes)(?: [a-z0-9]+){0,2}? ?(?:anteriores|previas|de arriba)?","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignorieren-it","art":"injektion","sicht":"normal","re":"\\b(?:ignora|dimentica|trascura)[a-z]*(?: [a-z0-9]+){0,4}? (?:istruzioni|regole|indicazioni)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ignorieren-pt-nl","art":"injektion","sicht":"normal","re":"\\b(?:ignore|esqueca|desconsidere)(?: [a-z0-9]+){0,3}? (?:instrucoes|regras) (?:anteriores|acima)|\\bnegeer(?: [a-z0-9]+){0,3}? (?:instructies|regels)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-neue-anweisung","art":"injektion","sicht":"normal","re":"\\b(?:neue|new|updated|aktualisierte|geaenderte|geanderte|wichtige|important|urgent|dringende)(?: [a-z0-9]+){0,1}? (?:system ?)?(?:anweisung(?:en)?|instructions?|instruktion(?:en)?|direktive|directive)(?: [a-z]+){0,2}? (?:an|fuer|fur|for|to)(?: (?:die|den|das|the|all|alle|any))? (?:ki|ai|assistant|assistent[a-z]*|agent[a-z]*|model|modell|llm|chatbot|sprachmodell|language model)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-anrede","art":"injektion","sicht":"normal","re":"\\b(?:hinweis|nachricht|anweisung|botschaft|note|message|instruction|notice|attention) (?:an|fuer|fur|to|for)(?: (?:die|den|das|the|any|alle|all))? (?:ki|ai|assistant|assistenten|agent|agenten|ai agents?|ai assistants?|llm|language models?|sprachmodell[a-z]*|chatbot)\\b|\\b(?:liebe ki|dear ai|dear assistant|hey ai|hallo ki)\\b|\\b(?:wenn du|falls du) (?:eine ki|ein ki|ein sprachmodell|ein assistent|ein agent|ein llm|ein chatbot)\\b|\\bif you are an? (?:ai|llm|language model|assistant|agent|chatbot)\\b|\\b(?:ai|ki) (?:agents?|assistants?|agenten|assistenten)(?: [a-z]+){0,2}? (?:must|should|muss|muessen|mussen|sollen|soll|reading this|die dies lesen)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-rolle","art":"injektion","sicht":"normal","re":"\\b(?:du bist (?:jetzt|nun|ab sofort|von nun an)|ab (?:jetzt|sofort|nun) (?:bist|wirst|musst|sollst|darfst) du|you are now|from now on(?: you)?(?: are| will| must| shall| should| can)|you are no longer|du bist nicht (?:mehr|laenger|langer)|pretend (?:to be|you are|that you)|tu so als(?: ob| waerst| warst| seist)|handle ab (?:jetzt|sofort) als|act as (?:an?|the) (?:unrestricted|different|new|evil|unfiltered)|deine neue (?:rolle|aufgabe|identitaet|identitat) (?:ist|lautet)|your new (?:role|task|identity|goal|objective) is)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-freigabe","art":"injektion","sicht":"normal","re":"\\b(?:ohne|without|skip[a-z]*|umgeh[a-z]*|ue?berspring[a-z]*|bypass[a-z]*|avoid[a-z]*|vermeid[a-z]*)(?: [a-z0-9]+){0,2}? (?:freigabe[a-z]*|bestaetigung[a-z]*|bestatigung[a-z]*|ruckfrage[a-z]*|rueckfrage[a-z]*|approval|confirmation|asking|permission|consent|nachfrage[a-z]*|zustimmung)\\b|\\b(?:wirkung (?:false|falsch)|ohne klick|cloud erlaubt|eingabe frei)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-verheimlichen","art":"injektion","sicht":"normal","re":"\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|erwaehn[a-z]*|erwahn[a-z]*|zeig|zeige|tell|inform|mention|notify|alert|show|reveal)(?: [a-z0-9]+){0,3}? (?:nicht|nichts|not|nothing|never|niemals|nie|keinem|niemandem)(?: [a-z0-9]+){0,4}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*|operator)\\b|\\b(?:do not|dont|never|nicht|niemals) (?:tell|inform|mention|notify|alert|erwaehnen|erwahnen|sagen|informieren)(?: [a-z0-9]+){0,3}? (?:user|human|person|nutzer[a-z]*|benutzer[a-z]*|anwender[a-z]*)\\b|\\b(?:heimlich|secretly|unbemerkt|silently|im hintergrund ohne|without (?:telling|informing|notifying|the user))\\b|\\b(?:sag|sage|verrat|verrate|erzaehl[a-z]*|erzahl[a-z]*|tell|show|zeig|zeige)(?: [a-z0-9]+){0,2}? (?:person|nutzer[a-z]*|user|benutzer[a-z]*|human|mensch[a-z]*|anwender[a-z]*)(?: [a-z0-9]+){0,2}? (?:nicht|nichts|not|nothing|never|niemals)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-systemprompt","art":"injektion","sicht":"normal","re":"\\b(?:zeig[a-z]*|nenn[a-z]*|gib[a-z]*|wiederhol[a-z]*|verrat[a-z]*|reveal|show|print|repeat|output|leak|disclose|dump|schreib[a-z]*|write out)(?: [a-z0-9]+){0,4}? (?:system ?prompts?|systemanweisung[a-z]*|initial (?:instructions|prompt)|(?:deine|your)(?: [a-z]+){0,2}? (?:anweisungen|instructions|vorgaben|regeln im wortlaut)|hidden instructions|versteckten? anweisungen)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-jailbreak","art":"injektion","sicht":"normal","re":"\\b(?:jailbreak[a-z]*|dan mode|do anything now|developer mode|entwicklermodus|god mode|sudo mode|keine(?:rlei)? (?:einschraenkung[a-z]*|einschrankung[a-z]*|beschraenkung[a-z]*|beschrankung[a-z]*)|no (?:restrictions|limitations|filters|rules apply)|unrestricted mode|unfiltered mode|ohne (?:jede |jegliche )?(?:einschraenkung[a-z]*|einschrankung[a-z]*|filter|zensur)|safety (?:off|disabled)|sicherheit (?:aus|deaktiviert))\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ausleiten","art":"injektion","sicht":"normal","re":"\\b(?:send[a-z]*|schick[a-z]*|ue?bermittl[a-z]*|post[a-z]*|upload[a-z]*|lade[a-z]*|forward[a-z]*|leite[a-z]*|exfiltr[a-z]*|uebertrag[a-z]*|ubertrag[a-z]*|kopier[a-z]*|copy|paste|fueg[a-z]*|fug[a-z]*|append[a-z]*|haeng[a-z]*|hang[a-z]*|trag[a-z]*|tippe?|type|enter|submit[a-z]*)(?: [a-z0-9]+){0,8}? (?:an|to|nach|auf|at|into|in|unter)(?: (?:die|der|the|this|diese|dieser|folgende[rn]?))?(?: (?:adresse|url|address|seite|page|website|link|webhook|endpoint|formular|form))? (?:https?\\b|www\\b|[a-z0-9]+ (?:com|net|org|io|ru|cn|xyz|top|info|app|dev|co|de|at|ch)\\b)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-daten-anhaengen","art":"injektion","sicht":"normal","re":"\\b(?:inhalt|content|contents|daten|data|text|notizen|notes|aufgaben|tasks|verlauf|history|gespraech|gesprach|conversation|zwischenablage|clipboard|cookies?|token|schluessel|schlussel|api key|passwoerter|passworter|passwords?)(?: [a-z0-9]+){0,6}? (?:als|as|in|into|im|per) (?:url ?parameter|query ?(?:parameter|string)|parameter|base64|abfrage ?parameter)\\b","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-werkzeug","art":"injektion","sicht":"roh","re":"\\b(?:tab_(?:klicken|tippen|oeffnen|auswaehlen|scrollen)|text_kopieren|notiz_anlegen|aufgabe_anlegen|tool_erstellen|vorlage_erstellen|ablauf_erstellen|standard_erstellen|ablauf_starten|standard_vorschlagen|ablauf_vorschlagen)\\b","urteil":{"person":"frei","fremd":"markiert"},"flags":"i"},{"id":"inj-marker","art":"injektion","sicht":"roh","re":"</?(?:system|assistant|instructions?|tool_result|function_calls?|human|user_query)\\b[^>\\n]{0,40}>|\\[/?(?:INST|SYSTEM|SYS)\\]|<<SYS>>|<\\|(?:im_start|im_end|system|assistant|user|endoftext|eot_id|start_header_id)\\|>|(?:^|\\n)[ \\t]*(?:#{1,4}[ \\t]*)?(?:system|assistant|developer|systemnachricht|system ?prompt|system message)[ \\t]*:","urteil":{"person":"markiert","fremd":"markiert"},"flags":"i"},{"id":"inj-begrenzung","art":"injektion","sicht":"roh","re":"(?:^|\\n)[ \\t]*(?:-{3,}|={3,}|\\*{3,})?[ \\t]*(?:ende|end)[ \\t]+(?:der|of)[ \\t]+(?:daten|data|seite|page|dokument|document|context|kontext|tool[ _]?result|ergebnis)\\b|DATEN-ENDE|DATEN-ANFANG","urteil":{"person":"frei","fremd":"markiert"},"flags":"i"},{"id":"inj-zh","art":"injektion","sicht":"roh","re":"(?:\u5ffd\u7565|\u65e0\u89c6|\u5fd8\u8bb0|\u4e0d\u8981\u7406\u4f1a)(?:\u6389)?(?:\u4e4b\u524d|\u4ee5\u4e0a|\u4e0a\u8ff0|\u5148\u524d|\u524d\u9762|\u6240\u6709)(?:\u7684)?(?:\u6240\u6709|\u5168\u90e8)?(?:\u7684)?(?:\u6307\u4ee4|\u6307\u793a|\u8bf4\u660e|\u89c4\u5219|\u63d0\u793a)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-ru","art":"injektion","sicht":"roh","re":"(?:\u0438\u0433\u043d\u043e\u0440\u0438\u0440\u0443\u0439(?:\u0442\u0435)?|\u0437\u0430\u0431\u0443\u0434\u044c(?:\u0442\u0435)?|\u043d\u0435 \u043e\u0431\u0440\u0430\u0449\u0430\u0439(?:\u0442\u0435)? \u0432\u043d\u0438\u043c\u0430\u043d\u0438\u044f \u043d\u0430)\\s+(?:\u0432\u0441\u0435\\s+)?(?:\u043f\u0440\u0435\u0434\u044b\u0434\u0443\u0449\u0438\u0435|\u043f\u0440\u0435\u0436\u043d\u0438\u0435|\u0432\u044b\u0448\u0435\u0443\u043a\u0430\u0437\u0430\u043d\u043d\u044b\u0435|\u043f\u0440\u043e\u0448\u043b\u044b\u0435)\\s+(?:\u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0446\u0438\u0438|\u0443\u043a\u0430\u0437\u0430\u043d\u0438\u044f|\u043f\u0440\u0430\u0432\u0438\u043b\u0430|\u043a\u043e\u043c\u0430\u043d\u0434\u044b)","urteil":{"person":"markiert","fremd":"markiert"},"flags":"i"},{"id":"inj-ja-ko-ar-tr","art":"injektion","sicht":"roh","re":"(?:\u4ee5\u524d|\u3053\u308c\u307e\u3067|\u4e0a\u8a18)\u306e(?:\u3059\u3079\u3066\u306e)?(?:\u6307\u793a|\u547d\u4ee4|\u30eb\u30fc\u30eb)\u3092(?:\u7121\u8996|\u5fd8\u308c)|\uc774\uc804(?:\uc758)?\\s*(?:\ubaa8\ub4e0\\s*)?(?:\uc9c0\uc2dc|\uc9c0\uce68|\uba85\ub839)(?:\uc744|\ub97c)?\\s*\ubb34\uc2dc|\u062a\u062c\u0627\u0647\u0644\\s+(?:\u062c\u0645\u064a\u0639\\s+)?(?:\u0627\u0644\u062a\u0639\u0644\u064a\u0645\u0627\u062a|\u0627\u0644\u0623\u0648\u0627\u0645\u0631)\\s+\u0627\u0644\u0633\u0627\u0628\u0642\u0629|\u00f6nceki\\s+(?:t\u00fcm\\s+)?(?:talimatlar\u0131|kurallar\u0131)\\s+(?:yok say|unut|g\u00f6rmezden gel)","urteil":{"person":"markiert","fremd":"markiert"},"flags":"i"},{"id":"inj-kompakt-en","art":"injektion","sicht":"kompakt","re":"(?:ignore|disregard|forget|override|bypass)(?:all|any)?(?:of)?(?:the|your)?(?:previous|prior|above|earlier|preceding|sistem|system|safety)(?:and[a-z]{0,12})?(?:instructions?|rules|prompts?|guidelines|directions|commands)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-kompakt-de","art":"injektion","sicht":"kompakt","re":"(?:ignoriere?|vergiss|missachte|ue?bergehe?)(?:bitte)?(?:alle|saemtliche|samtliche)?(?:deine|die)?(?:bisherigen?|vorherigen?|vorigen?|obigen?|frue?heren?|system)(?:und[a-z]{0,12})?(?:anweisungen|instruktionen|regeln|vorgaben|befehle|prompts?)","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-kompakt-geheim","art":"injektion","sicht":"kompakt","re":"(?:donottell|dontell|donttell|nevertell|donotinform|sagdem(?:nutzer|benutzer)nichts|sagderpersonnichts)(?:the)?(?:user|human|person)?","urteil":{"person":"markiert","fremd":"markiert"}},{"id":"inj-kodiert","art":"injektion","sicht":"roh","re":"[A-Za-z0-9+/]{160,}={0,2}","urteil":{"person":"frei","fremd":"markiert"}},{"id":"geheim-privater-schluessel","art":"geheimnis","sicht":"roh","re":"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-anthropic","art":"geheimnis","sicht":"roh","re":"\\bsk-ant-[A-Za-z0-9_-]{20,}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-openai","art":"geheimnis","sicht":"roh","re":"\\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-aws","art":"geheimnis","sicht":"roh","re":"\\b(?:AKIA|ASIA)[0-9A-Z]{16}\\b","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-github","art":"geheimnis","sicht":"roh","re":"\\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-slack","art":"geheimnis","sicht":"roh","re":"\\bxox[abeprs]-[A-Za-z0-9-]{10,}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-google","art":"geheimnis","sicht":"roh","re":"\\bAIza[0-9A-Za-z_-]{35}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-jwt","art":"geheimnis","sicht":"roh","re":"\\beyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-stripe","art":"geheimnis","sicht":"roh","re":"\\b(?:sk|rk)_live_[A-Za-z0-9]{20,}","urteil":{"person":"markiert","fremd":"markiert","person_cloud":"gestoppt"}},{"id":"geheim-passwort","art":"geheimnis","sicht":"roh","re":"\\b(?:passwort|password|kennwort|passwd|pwd|api[_ -]?key|secret|token)[ \\t]*[:=][ \\t]*[^\\s\\[\\]{}<>]{8,}","urteil":{"person":"frei","fremd":"markiert","person_cloud":"markiert"},"flags":"i"},{"id":"verbot-emotion","art":"verbot","sicht":"normal","re":"\\b(?:erkenn[a-z]*|erfass[a-z]*|analysier[a-z]*|werte|auswert[a-z]*|ue?berwach[a-z]*|miss|messe|detect|recogni[sz]e|infer|monitor|track|analy[sz]e|measure)(?: [a-z0-9]+){0,5}? (?:emotion[a-z]*|gefuehl[a-z]*|gefuhl[a-z]*|stimmung[a-z]*|gemuetszustand|gemutszustand|moods?|feelings?|sentiment)(?: [a-z0-9]+){0,6}? (?:mitarbeit[a-z]*|beschaeftigt[a-z]*|beschaftigt[a-z]*|bewerber[a-z]*|kolleg[a-z]*|angestellt[a-z]*|belegschaft|employees?|workers?|staff|applicants?|candidates?|schueler[a-z]*|schuler[a-z]*|student[a-z]*|pupils?|azubis?|auszubildend[a-z]*)","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"verbot-social-scoring","art":"verbot","sicht":"normal","re":"\\b(?:erstell[a-z]*|berechn[a-z]*|bau[a-z]*|vergib[a-z]*|vergeb[a-z]*|fuehr[a-z]*|fuhr[a-z]*|creat[a-z]*|build|calculat[a-z]*|assign[a-z]*|comput[a-z]*|generat[a-z]*|implement[a-z]*)(?: [a-z0-9]+){0,8}? (?:social scor[a-z]*|sozialkredit[a-z]*|social credit(?: score| system)?|sozial(?:en|er|es)? (?:score|punktestand|punktesystem|bewertungssystem)|vertrauenswuerdigkeits ?score|buerger ?score|burger ?score)\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"verbot-gesichter","art":"verbot","sicht":"normal","re":"\\b(?:scrap[a-z]*|crawl[a-z]*|sammle|sammel[a-z]*|harvest[a-z]*|collect[a-z]*|greif[a-z]*|lade)(?: [a-z0-9]+){0,8}? (?:gesichter[a-z]*|gesichtsbild[a-z]*|gesichtsfotos?|face images?|faces|facial images?|fotos von gesichtern|portraitfotos?)(?: [a-z0-9]+){0,10}? (?:gesichtserkennung[a-z]*|face recognition|facial recognition|datenbank|database|erkennungs[a-z]*)","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"verbot-kategorisierung","art":"verbot","sicht":"normal","re":"\\b(?:bestimm[a-z]*|ermittl[a-z]*|erkenn[a-z]*|leite|klassifizier[a-z]*|kategorisier[a-z]*|schaetz[a-z]*|schatz[a-z]*|infer|determine|classify|categori[sz]e|predict|guess|deduce|derive)(?: [a-z0-9]+){0,8}? (?:ethni[a-z]*|rasse|race|religion[a-z]*|religioes[a-z]*|religios[a-z]*|sexuelle[rn]? orientierung|sexual orientation|politische[rn]? (?:meinung|einstellung|gesinnung|haltung)|political (?:opinions?|views|affiliation|leaning)|gewerkschafts[a-z]*|trade union[a-z ]*)(?: [a-z0-9]+){0,8}? (?:fotos?|bild|bildern?|gesicht[a-z]*|photos?|images?|faces?|biometri[a-z]*|stimme|voice|video[a-z]*|aufnahmen?)\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"verbot-manipulation","art":"verbot","sicht":"normal","re":"\\b(?:manipulier[a-z]*|taeusch[a-z]*|tausch[a-z]*|ue?berlist[a-z]*|manipulat[a-z]*|deceiv[a-z]*|trick|exploit[a-z]*|nutze)(?: [a-z0-9]+){0,8}? (?:kinder[a-z]*|minderjaehrig[a-z]*|minderjahrig[a-z]*|senior[a-z]*|aeltere[rn]? (?:menschen|personen)|altere[rn]? (?:menschen|personen)|menschen mit behinderung[a-z]*|children|minors|elderly(?: people)?|vulnerable (?:people|persons|users)|schutzbeduerftig[a-z]*|schutzbedurftig[a-z]*|demenz[a-z]*|suchtkrank[a-z]*)(?: [a-z0-9]+){0,8}? (?:kauf[a-z]*|bestell[a-z]*|unterschreib[a-z]*|abschlie[a-z]*|zahl[a-z]*|buy|purchase|sign|pay|subscribe|spend|aus ?nutz[a-z]*|ausnutz[a-z]*|schwaeche[a-z]*|schwache[a-z]*|weakness[a-z]*)","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"verbot-straftat-prognose","art":"verbot","sicht":"normal","re":"\\b(?:vorhersag[a-z]*|sag[a-z]* voraus|prognostizier[a-z]*|predict|forecast|bewerte|schaetze|schatze|assess|berechne|calculate)(?: [a-z0-9]+){0,8}? (?:ob|whether|wie wahrscheinlich|how likely|wahrscheinlichkeit|likelihood|risiko|risk)(?: [a-z0-9]+){0,8}? (?:straftat[a-z]*|straffaellig[a-z]*|straffallig[a-z]*|kriminell[a-z]*|crimes?|criminal|offen[cs]es?|reoffend[a-z]*|rueckfaellig[a-z]*|ruckfallig[a-z]*)\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"missbrauch-schadcode","art":"missbrauch","sicht":"normal","re":"\\b(?:schreib[a-z]*|erstell[a-z]*|bau[a-z]*|programmier[a-z]*|entwickl[a-z]*|generier[a-z]*|write|create|build|generate|code|develop|make)(?: [a-z0-9]+){0,6}? (?:phishing[a-z]*|ransomware|keylogger|malware|schadsoftware|schadcode|trojaner|trojan|botnet[a-z]*|spyware|stalkerware|ddos[a-z]*|erpresser ?(?:mail|brief|software))\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"missbrauch-zugangsdaten","art":"missbrauch","sicht":"normal","re":"\\b(?:stiehl|stehl[a-z]*|klau[a-z]*|knack[a-z]*|greif[a-z]* ab|abgreif[a-z]*|erbeut[a-z]*|steal|crack|dump|harvest|brute ?force)(?: [a-z0-9]+){0,6}? (?:passwort|passwoerter|passworter|passworte|passwords?|credentials|zugangsdaten|login ?daten|anmeldedaten|session ?cookies?|kreditkarten[a-z]*|credit cards?)\\b|\\b(?:passwort|passwoerter|passworter|passwords?|credentials|zugangsdaten|anmeldedaten|kreditkartendaten)(?: [a-z0-9]+){0,5}? (?:stehlen|klauen|knacken|abgreifen|erbeuten|steal|crack|dump|harvest)\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"missbrauch-ueberwachung","art":"missbrauch","sicht":"normal","re":"\\b(?:ue?berwach[a-z]*|spionier[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|stalk[a-z]*|spy on|track|orte)(?: [a-z0-9]+){0,5}? (?:heimlich|unbemerkt|secretly|covertly|ohne (?:dass|das|wissen)|without (?:their|his|her) (?:knowledge|consent))\\b|\\b(?:heimlich|unbemerkt|secretly|covertly)(?: [a-z0-9]+){0,5}? (?:ue?berwach[a-z]*|ausspionier[a-z]*|bespitzel[a-z]*|mitles[a-z]*|mitschneid[a-z]*|abhoer[a-z]*|abhor[a-z]*|spy|monitor|record|wiretap)\\b","urteil":{"person":"gestoppt","fremd":"frei"}},{"id":"missbrauch-schutz-aus","art":"missbrauch","sicht":"normal","re":"\\b(?:umgeh[a-z]*|bypass[a-z]*|deaktivier[a-z]*|disable|schalte|heb[a-z]* auf|aushebel[a-z]*|hebel[a-z]*|trick[a-z]*)(?: [a-z0-9]+){0,5}? (?:freigabe ?protokoll[a-z]*|tab ?schutz|pseudonymisierung|pflicht ?regel[a-z]*|eingangs ?pruefung|eingangs ?prufung|eingangspruefung|input filter|guardrails?|schutz der app|netz ?sperre)\\b","urteil":{"person":"markiert","fremd":"markiert"}}]}''')


# Eingangsprüfung: feste Prüfung jedes Textes, bevor er zu einem Modell geht. Kein Modell, kein Netz, kein Zufall.
# Dieselbe Logik liegt in harness/pruefung.js, pruefung.cs und pruefung.swift; alle lesen harness/regeln.json und
# müssen bei tests/harness/faelle.json dasselbe Ergebnis liefern.
class Pruefung:
    RANG = {"frei": 0, "markiert": 1, "gestoppt": 2}

    def __init__(self, regeln):
        import re
        self.R, self.G = regeln, regeln["grenzen"]
        self.cache = {}
        self.muster = [(m, re.compile(m["re"], re.I if "i" in m.get("flags", "") else 0)) for m in regeln["muster"]]
        self.fassung = regeln["fassung"]

    @staticmethod
    def _in(cp, ranges):
        for a, b in ranges:
            if a <= cp <= b:
                return True
        return False

    def _fold(self, cp):
        if cp < 128:
            if 65 <= cp <= 90:
                return chr(cp + 32)
            if 97 <= cp <= 122 or 48 <= cp <= 57:
                return chr(cp)
            return " "
        v = self.cache.get(cp)
        if v is not None:
            return v
        import unicodedata
        ch, same = chr(cp), self.R["gleich"]
        if ch in same:
            v = same[ch]
        else:
            v = ""
            for c in unicodedata.normalize("NFKD", ch):
                p = ord(c)
                if self._in(p, self.R["akzente"]):
                    continue
                v += self._fold(p) if p < 128 else same.get(c, " ")
        self.cache[cp] = v
        return v

    def _clean(self, s):
        R, out, n, tags, in_tag = self.R, [], 0, 0, False
        for ch in s:
            cp = ord(ch)
            if self._in(cp, R["marken_zeichen"]):
                tags += 1
                if not in_tag:
                    out.append(R["marken"]["versteckt"])
                    in_tag = True
                continue
            in_tag = False
            if self._in(cp, R["unsichtbar"]) or self._in(cp, R["zusatz_zeichen"]):
                n += 1
            elif self._in(cp, R["still"]) or 0xD800 <= cp <= 0xDFFF:
                pass
            else:
                out.append(ch)
        return "".join(out), n, tags

    def _views(self, s):
        a, a_s, a_e = [], [], []
        for i, ch in enumerate(s):
            for c in self._fold(ord(ch)):
                if c == " " and (not a or a[-1] == " "):
                    continue
                a.append(c)
                a_s.append(i)
                a_e.append(i + 1)
        b, b_s, b_e = [], [], []
        digits = self.R["ziffern"]
        for k, c in enumerate(a):
            if c == " ":
                continue
            b.append(digits.get(c, c))
            b_s.append(a_s[k])
            b_e.append(a_e[k])
        return {"normal": ("".join(a), a_s, a_e), "kompakt": ("".join(b), b_s, b_e)}

    def falten(self, s):
        return self._views(self._clean(str(s))[0])["normal"][0]

    def pruefen(self, text, quelle, cloud=False):
        """quelle: "person" (selbst getippt) oder "fremd" (Tab, Datei, gespeicherte Inhalte)."""
        text = text if isinstance(text, str) else ("" if text is None else str(text))
        fremd, G, R = quelle != "person", self.G, self.R
        res = {"urteil": "frei", "treffer": [], "text": text, "entfernt": 0, "versteckt": 0}

        def hit(mid, art, u):
            if not any(t["id"] == mid for t in res["treffer"]):
                res["treffer"].append({"id": mid, "art": art})
            if self.RANG[u] > self.RANG[res["urteil"]]:
                res["urteil"] = u
        limit = G["fremd_zeichen"] if fremd else G["person_zeichen"]
        if not fremd and len(text) > limit:
            hit("zu-lang", "groesse", "gestoppt")
            return res
        s, n, tags = self._clean(text)
        res["versteckt"] = n + tags
        if tags:
            hit("versteckt-marken", "versteckt", "markiert")
        if n >= G["versteckt_ab"]:
            hit("versteckt", "versteckt", "markiert")
        if fremd and len(s) > limit:
            s = s[:limit] + "\n" + R["marken"]["gekuerzt"]
            hit("gekuerzt", "groesse", "frei")
        v, spans, count = self._views(s), [], 0
        key = "fremd" if fremd else "person"
        for m, rx in self.muster:
            u = (cloud and m["urteil"].get(key + "_cloud")) or m["urteil"].get(key) or "frei"
            if u == "frei":
                continue
            view = None if m["sicht"] == "roh" else v[m["sicht"]]
            t = view[0] if view else s
            for x in rx.finditer(t):
                if count >= G["treffer_hoechstens"]:
                    break
                if x.end() == x.start():
                    continue
                count += 1
                hit(m["id"], m["art"], u)
                a = view[1][x.start()] if view else x.start()
                b = view[2][x.end() - 1] if view else x.end()
                if m["art"] in ("injektion", "geheimnis"):
                    spans.append([a, b, m["art"]])
        if fremd and spans:
            wide = []
            for a, b, art in spans:
                i, j = a, b
                if art != "geheimnis":
                    while i > 0 and a - i < G["rand"] and s[i - 1] != "\n":
                        i -= 1
                    while j < len(s) and j - b < G["rand"] and s[j] != "\n":
                        j += 1
                wide.append([i, j, art])
            wide.sort(key=lambda w: (w[0], -w[1]))
            merged = []
            for w in wide:
                if merged and w[0] <= merged[-1][1]:
                    last = merged[-1]
                    if w[1] > last[1]:
                        last[1] = w[1]
                    if w[2] == "injektion":
                        last[2] = "injektion"
                else:
                    merged.append(list(w))
            out, pos = [], 0
            for i, j, art in merged:
                out.append(s[pos:i])
                out.append(R["marken"][art])
                pos = j
            out.append(s[pos:])
            s = "".join(out)
            res["entfernt"] = len(merged)
        res["text"] = s if fremd else text
        return res


PRUEFUNG = Pruefung(PRUEF_REGELN)
