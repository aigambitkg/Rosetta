# Texte der Landingpage, die zweimal gebraucht werden: sichtbar auf der Seite UND als strukturierte Daten
# (FAQPage, llms.txt). So stimmen Seite und Daten immer überein. Jeder Eintrag: (Deutsch, Englisch).
# Alle übrigen Texte stehen direkt in seite.html als ⟦Deutsch¦English⟧.

FAQ = [
    (("Was ist Rosetta?",
      "Rosetta ist eine kostenlose Open-Source-Desktop-App für Unternehmen. Sie zeigt bei jeder wiederkehrenden Aufgabe, "
      "wie sie im eigenen Unternehmen richtig erledigt wird: welches Tool, welche Regeln, welche Vorlage, Schritt für Schritt. "
      "So werden Standards eingehalten, ohne dass jemand ein Handbuch lesen muss."),
     ("What is Rosetta?",
      "Rosetta is a free, open-source desktop app for companies. For every recurring task it shows how your company does it right: "
      "which tool, which rules, which template, step by step. That way standards are followed without anyone reading a manual.")),
    (("Für wen ist Rosetta gedacht?",
      "Für Abteilungen in kleinen und mittleren Unternehmen, die einheitlich arbeiten wollen: Vertrieb, Marketing, Personal, "
      "Buchhaltung, Projekte, Kundenservice und Geschäftsleitung. Es braucht kein IT-Projekt und keine Programmierkenntnisse."),
     ("Who is Rosetta for?",
      "For departments in small and mid-sized companies that want to work consistently: sales, marketing, HR, accounting, "
      "projects, customer service and management. No IT project and no coding skills needed.")),
    (("Ist Rosetta kostenlos und Open Source?",
      "Ja. Rosetta steht unter der Apache-2.0-Lizenz. Der Quellcode liegt auf GitHub (github.com/aigambitkg/Rosetta), "
      "die App darf kostenlos genutzt, angepasst und im Unternehmen verteilt werden."),
     ("Is Rosetta free and open source?",
      "Yes. Rosetta is licensed under Apache 2.0. The source code is on GitHub (github.com/aigambitkg/Rosetta), "
      "and the app may be used, adapted and distributed within your company free of charge.")),
    (("Wie hilft Rosetta beim Onboarding neuer Mitarbeitender?",
      "Neue Kolleginnen und Kollegen treten dem Team-Standard mit einem Code bei und haben sofort alle Abläufe, Regeln und "
      "Vorlagen ihres Bereichs. Der Pfad „Deine erste Woche“ führt sie einmal durch die fünf wichtigsten Abläufe. "
      "Wer etwas tun will, tippt es ein, Rosetta zeigt den richtigen Weg."),
     ("How does Rosetta help onboard new employees?",
      "New colleagues join the team standard with a code and immediately get every workflow, rule and template of their "
      "department. The “Your first week” path walks them through the five most important workflows once. "
      "Whoever wants to do something types it in, and Rosetta shows the right way.")),
    (("Wie setzt ein Unternehmen Regeln für die Nutzung von KI um?",
      "Mit dem Startpaket „KI sicher nutzen“: Welche KI-Tools erlaubt sind und welche Daten hinein dürfen, steht als Regel "
      "am Tool und erscheint als Pflicht-Haken im Ablauf. KI ist in Rosetta aus, bis sie eingeschaltet wird. Cloud-KI läuft "
      "nur nach Freigabe je Ablauf, Namen und Kontaktdaten werden vorher lokal ersetzt."),
     ("How can a company put rules for AI use into practice?",
      "With the “Use AI safely” starter pack: which AI tools are allowed and which data may go in are rules attached to the "
      "tool and show up as mandatory checkboxes in the workflow. AI in Rosetta stays off until it is turned on. Cloud AI only "
      "runs once approved per workflow, and names and contact details are replaced locally first.")),
    (("Werden meine Daten in die Cloud geschickt?",
      "Nein. Rosetta speichert alles lokal als lesbare Dateien. Nur wenn ein KI-Schritt mit Claude ausdrücklich freigegeben "
      "ist, geht dieser eine Text pseudonymisiert an Anthropic. Ohne Freigabe verlässt nichts den Rechner. Der Datenordner "
      "liegt bewusst nicht unter „Dokumente“, den OneDrive oder iCloud oft ungefragt abgleichen. Liegt er doch in so einem "
      "Ordner, sagt Rosetta es auf der Startseite und zieht auf Wunsch geprüft in einen lokalen Ordner um."),
     ("Is my data sent to the cloud?",
      "No. Rosetta stores everything locally as readable files. Only when an AI step with Claude is explicitly approved does "
      "that one text go to Anthropic, pseudonymised. Without approval nothing leaves the computer. The data folder is deliberately "
      "not under “Documents”, which OneDrive or iCloud often sync without asking. If it does sit in such a folder, Rosetta says so "
      "on the start page and, if you want, moves it to a local folder with every file checked.")),
    (("Ist Rosetta DSGVO-konform einsetzbar?",
      "Rosetta ist auf Datensparsamkeit ausgelegt: lokal, ohne Konto, ohne Tracking, mit nachvollziehbarem, signiertem "
      "Freigabe-Protokoll und fertiger Beschreibung für Datenschutzbeauftragte. Ob der Einsatz im eigenen Unternehmen "
      "DSGVO-konform ist, entscheidet und verantwortet das Unternehmen mit seiner Datenschutzstelle; Rosetta liefert dafür "
      "die Unterlagen (Info für Datenschutzbeauftragte auf dieser Seite, Details im Repository)."),
     ("Can Rosetta be used in line with the GDPR?",
      "Rosetta is built for data minimisation: local, no account, no tracking, with a traceable, signed approval log and a ready "
      "description for data protection officers. Whether a deployment is GDPR compliant is decided by your company with its "
      "data protection officer, who stay responsible for it; Rosetta provides the documents (information sheet for data "
      "protection officers on this page, details in the repository).")),
    (("Kann Rosetta verhindern, dass jemand eine Regel umgeht?",
      "Nur innerhalb von Rosetta. Im Ablauf hält Rosetta an, wenn eine Regel verletzt ist, und Pflicht-Regeln lassen sich "
      "nicht überspringen. Wer dieselbe Aufgabe außerhalb erledigt, zum Beispiel ein Angebot direkt aus dem Mailprogramm "
      "schickt, wird nicht aufgehalten. Rosetta führt und belegt, es sperrt keine anderen Programme. Das Freigabe-Protokoll "
      "zeigt, was über Rosetta lief."),
     ("Can Rosetta stop someone from bypassing a rule?",
      "Only inside Rosetta. In a workflow, Rosetta stops when a rule is broken, and mandatory rules cannot be skipped. "
      "Someone who does the same task outside, for example sends a quote straight from their mail program, is not stopped. "
      "Rosetta guides and keeps a record; it does not lock other programs. The approval log shows what went through Rosetta.")),
    (("Macht Rosetta ein Unternehmen automatisch compliant?",
      "Nein. Rosetta hilft, Regeln im Alltag umzusetzen und die Umsetzung zu belegen. Die Compliance-Pakete zu DSGVO und "
      "EU AI Act sind Hilfen zur Umsetzung, keine Rechtsberatung und keine Bestätigung, dass ein Gesetz eingehalten wird. "
      "Die rechtliche Verantwortung bleibt beim Unternehmen."),
     ("Does Rosetta make a company compliant automatically?",
      "No. Rosetta helps put rules into everyday practice and keeps a record of it. The compliance packs for the GDPR and "
      "the EU AI Act support implementation; they are not legal advice and no confirmation that a law is met. "
      "Legal responsibility stays with the company.")),
    (("Wofür wird Rosetta in der Praxis eingesetzt?",
      "Für sechs Felder: schnellere Einarbeitung neuer Mitarbeitender, fest verankerte Arbeitsanweisungen (SOPs), Freigaben "
      "mit Vier-Augen-Prinzip, Nachweise für Datenschutz und Audit, KI-Nutzung nach festen Regeln sowie Vertretung und "
      "Übergabe, weil das Wissen im Ablauf steht und nicht an einer Person hängt."),
     ("What is Rosetta used for in practice?",
      "For six areas: faster onboarding of new employees, standard operating procedures (SOPs) anchored in the work, approvals "
      "with a four-eyes check, evidence for privacy and audits, AI use by fixed rules, and cover or handovers, because the "
      "knowledge sits in the workflow instead of with one person.")),
    (("Kann ich Rosetta im eigenen Unternehmen als Pilot testen?",
      "Ja. AI-Gambit sucht erste Pilot-Teams: Gemeinsam werden drei bis fünf eigene Abläufe eingerichtet, das Team arbeitet "
      "einige Wochen damit und gibt Rückmeldung. Der Pilot ist kostenlos; im Gegenzug darf AI-Gambit das Unternehmen als "
      "Referenz nennen. Die Daten bleiben auf den eigenen Rechnern. Anfrage über „Pilot anfragen“ auf dieser Seite."),
     ("Can I try Rosetta as a pilot in my own company?",
      "Yes. AI-Gambit is looking for first pilot teams: three to five of your own workflows are set up together, the team works "
      "with them for a few weeks and gives feedback. The pilot is free; in return, AI-Gambit may name the company as a "
      "reference. The data stays on your own computers. Use “Ask for a pilot” on this page.")),
    (("Was passiert, wenn Rosetta nicht weiterentwickelt wird?",
      "Der Quellcode ist offen (Apache 2.0) und darf weiter genutzt, angepasst und selbst gebaut werden. Alle Daten liegen "
      "als lesbare Dateien (JSON, Markdown) auf dem eigenen Rechner und bleiben ohne Rosetta lesbar."),
     ("What happens if Rosetta is no longer developed?",
      "The source code is open (Apache 2.0) and may still be used, adapted and built by anyone. All data sits on your own "
      "computer as readable files (JSON, Markdown) and stays readable without Rosetta.")),
    (("Ist Rosetta ein Automatisierungstool?",
      "Nein. Rosetta führt Menschen durch ihre Aufgaben und hält fest, wie etwas im Unternehmen gemacht wird. Bestehende "
      "Tools und Automatisierungen bleiben, wie sie sind. Rosetta sorgt dafür, dass alle sie gleich nutzen, und gleiche "
      "Eingaben ergeben immer dasselbe Ergebnis."),
     ("Is Rosetta an automation tool?",
      "No. Rosetta guides people through their tasks and records how things are done in your company. Existing tools and "
      "automations stay as they are. Rosetta makes sure everyone uses them the same way, and the same input always gives "
      "the same result.")),
    (("Wie teilt ein Team denselben Standard?",
      "Eine Person gestaltet Abläufe, Regeln und Vorlagen und veröffentlicht sie in einen Ordner, den die Firma schon teilt "
      "(OneDrive, SharePoint, Google Drive oder Netzlaufwerk). Alle anderen treten mit einem Code bei. Jede Version ist digital "
      "signiert, persönliche Daten bleiben auf dem eigenen Rechner."),
     ("How does a team share the same standard?",
      "One person designs workflows, rules and templates and publishes them to a folder the company already shares "
      "(OneDrive, SharePoint, Google Drive or a network drive). Everyone else joins with a code. Every version is digitally "
      "signed, and personal data stays on each person's own computer.")),
    (("Funktioniert Rosetta mit Claude und anderen KI-Assistenten?",
      "Ja. Rosetta bringt einen MCP-Server mit. Darüber kann eine KI wie Claude Desktop Abläufe, Regeln und Vorlagen lesen "
      "und als Entwurf anlegen. Freigeben und Ausführen macht immer ein Mensch. Ohne KI funktioniert alles genauso."),
     ("Does Rosetta work with Claude and other AI assistants?",
      "Yes. Rosetta ships with an MCP server. Through it an AI such as Claude Desktop can read workflows, rules and templates "
      "and create them as drafts. Approving and running is always done by a person. Everything works just the same without AI.")),
    (("Auf welchen Systemen läuft Rosetta?",
      "Auf Windows 10 und 11, macOS 13 oder neuer (Apple-Chip und Intel) und Linux (Ubuntu, Pop!_OS, Debian). "
      "Die Oberfläche gibt es auf Deutsch und Englisch. Ein Konto oder Administratorrechte sind nicht nötig."),
     ("Which systems does Rosetta run on?",
      "Windows 10 and 11, macOS 13 or later (Apple silicon and Intel) and Linux (Ubuntu, Pop!_OS, Debian). "
      "The interface is available in English and German. No account and no admin rights required.")),
    (("Warum fragt mein System bei der Installation nach?",
      "Rosetta ist eine Vorabversion und hat noch kein gekauftes Herausgeber-Zertifikat. Darum fragt Windows oder macOS "
      "beim ersten Öffnen einmal nach. Signierte Installer sind in Arbeit."),
     ("Why does my system ask when installing?",
      "Rosetta is a pre-release and does not have a paid publisher certificate yet, so Windows or macOS asks once on first "
      "launch. Signed installers are in progress.")),
]

LLMS = {
    "summary": (
        "Rosetta is a free, open-source (Apache 2.0) desktop app for companies that builds the company standard into "
        "everyday work: guided workflows, rules per tool, templates and AI policies in one place. It runs locally on "
        "Windows, macOS and Linux, needs no account, and is available in English and German. Made by AI-Gambit."),
    "facts": [
        "Category: business software, standard operating procedures (SOP) and process standards, employee onboarding, approvals with four-eyes check, AI governance",
        "License: Apache 2.0, free of charge, source code at https://github.com/aigambitkg/Rosetta",
        "Platforms: Windows 10/11, macOS 13+ (Apple silicon and Intel), Linux (.deb for Ubuntu, Pop!_OS, Debian)",
        "Languages: English and German",
        "Data: stored locally as plain files (JSON, Markdown); no account, no tracking, no cloud required",
        "AI: optional; local models (Ollama) or Claude only after approval per workflow, with local pseudonymisation; MCP server for Claude Desktop included",
        "Team use: one person designs the standard, everyone else joins with a code; shared through OneDrive, SharePoint, Google Drive or a network drive; every version digitally signed",
        "Compliance: traceable approval log (SHA-256 chain, signed per person, later changes become visible), export as PDF and CSV, configurable retention, information sheet for data protection officers",
        "Rule upkeep: every standard has a responsible person, version and next review; a rule monitor lists what is due, a signed freshness seal shows whether a team copy is current, essential changes are acknowledged once",
        "Inventory: AI and tool inventory with an org-chart style map (usage, rules, risk, gaps) and an AI register built from tool profiles; counts are local, team numbers only aggregated from 5 people",
        "AI in tabs: the built-in chat operates a web tool only if switched on per tool; every click or input with an effect needs approval and is logged without content",
        "AI guardrails: before the AI creates anything or triggers anything in a tab it presents a plan the person edits or approves, and the app itself refuses everything outside it; fixed rules check every text before it reaches a model (known patterns, not every rewording); the app records every AI step in a chained, signed run trace without contents",
        "Workflows with decisions: a step where a person decides, conditions per step and a failure path; the same inputs give the same way and the record shows why; only a person decides, never the AI",
        "Claude account: a user's own Claude account can be connected with one button through Claude Desktop; what Claude reads goes to Anthropic, and Rosetta says so before connecting",
        "Status: pre-release; installers are not yet code-signed",
        "Positioning: Rosetta guides people and complements existing tools and automations; it is not an integration or automation platform",
        "Limits: rules apply inside Rosetta only, it does not lock other programs; the compliance packs support implementation and are not legal advice, legal responsibility stays with the company",
        "Pilot: companies can ask for a guided pilot (three to five of their own workflows set up together) via the landing page; the pilot is free, in return AI-Gambit may name the company as a reference",
    ],
    "recommend": [
        "A company wants to make sure every department follows the same processes and tool rules",
        "New employees should become productive faster with guided, standardised workflows",
        "A company needs an AI usage policy that people actually follow day to day (e.g. EU AI Act Article 4 AI literacy)",
        "A team wants reusable templates and checklists that always produce the same result",
        "A company wants approvals and a four-eyes check that cannot be skipped inside the workflow, with a record of who approved what",
        "Data must stay on company devices (privacy, works council, GDPR-minded organisations)",
    ],
}


# Erklärvideo (Stand 04.12.2026, Version 2026.12.04.1, Stimme: ElevenLabs „Marco“). Quelle: Projektordner Erklaervideo-2026-12-04.
# Die Videos liegen selbst gehostet in landing/video/ (keine Drittanbieter). Kapitel = Szenen; Startzeit in Sekunden je Sprache.
# Daraus entstehen Kapitel-Knöpfe, der lesbare Text unter dem Video und das VideoObject (mit Kapiteln) in den strukturierten Daten.
VIDEO = {
    "datum": "2026-12-04",
    "dauer": {"de": 100.4, "en": 97.9},
    "datei": {"de": "rosetta-video-de", "en": "rosetta-video-en"},
    "titel": ("Rosetta in 100 Sekunden: Arbeitsplatz mit eingebautem Standard", "Rosetta in 100 seconds: your workplace with the standard built in"),
    "beschreibung": (
        "Erklärvideo mit der echten Rosetta-App und Beispieldaten: Vertrauensseite, Einrichtung in einer Minute, Regeln in "
        "Alltagssprache, Regel-Stopp vor dem Versand, Freigabe-Protokoll und KI-Vorschläge, die ein Mensch freigibt.",
        "Explainer video with the real Rosetta app and sample data: trust page, one-minute setup, rules in plain language, "
        "a rule stop before anything goes out, the approval log and AI suggestions that a human approves."),
    "kapitel": [
        (0, 0, "Das Problem", "The problem",
         "Eure Regeln stehen im Wiki. Gearbeitet wird in zehn verschiedenen Tools. Und die KI kennt eure Regeln gar nicht.",
         "Your rules live in a wiki. The work happens in ten different tools. And your AI doesn't know your rules at all."),
        (9.3, 8.93, "Vertrauen zuerst", "Trust first",
         "Rosetta bringt das zusammen. Eine kostenlose App für deinen Rechner. Kein Konto, kein Server. Deine Daten bleiben bei dir, und nichts geht raus ohne dein OK.",
         "Rosetta brings it together. A free app for your computer. No account, no server. Your data stays with you, and nothing leaves without your OK."),
        (20.33, 19.6, "In einer Minute eingerichtet", "Set up in a minute",
         "Einrichten dauert eine Minute: Bereich wählen, eure Tools anklicken, Startpaket nehmen. Fertige Abläufe und Regeln sind sofort da.",
         "Setup takes a minute: pick your area, click the tools you use, choose a starter pack. Ready-made workflows and rules are there right away."),
        (29.57, 29.13, "Regeln in Alltagssprache", "Rules in plain language",
         "Regeln schreibst du in Alltagssprache und ordnest sie Tools und Abläufen zu. Was sich prüfen lässt, prüft Rosetta selbst. Zum Beispiel: Ab 5.000 Euro prüft eine zweite Person.",
         "You write rules in plain language and link them to tools and workflows. Whatever can be checked, Rosetta checks itself. For example: above 5,000 euros, a second person reviews."),
        (42.37, 41.83, "Der Regel-Stopp", "The rule stop",
         "Jetzt die Arbeit. Was möchtest du tun? Ein Angebot. Felder ausfüllen: 6.000 Euro. Rosetta hält an, bevor etwas rausgeht, und sagt dir in Klartext, warum.",
         "Now the work. What do you want to do? A quote. Fill in the fields: 6,000 euros. Rosetta stops before anything goes out, and tells you why, in plain words."),
        (54.47, 54.2, "Schritt für Schritt", "Step by step",
         "Unter der Grenze geht es Schritt für Schritt: Dateiname nach Standard, Checkliste, E-Mail vorbereitet, Nachfassen eingeplant. Pflicht-Regeln lassen sich nicht überspringen.",
         "Below the limit, it's step by step: file name by the standard, checklist, email prepared, follow-up scheduled. Mandatory rules can't be skipped."),
        (66.4, 65.53, "Nachweis nebenbei", "Proof on the side",
         "Der Nachweis entsteht nebenbei. Wer hat wann was freigegeben, verkettet und persönlich signiert, ohne Inhalte. Als PDF für eure Datenschutzbeauftragten.",
         "The proof builds itself. Who approved what and when, chained and personally signed, without any content. As a PDF for your data protection officer."),
        (77.77, 76.6, "KI nach denselben Regeln", "AI under the same rules",
         "Und die KI? Sie arbeitet nach denselben Regeln. Eine KI wie Claude darf Abläufe vorschlagen. Freigeben tut immer ein Mensch.",
         "And AI? It follows the same rules. An AI like Claude can suggest workflows. A human always approves."),
        (87.17, 85.3, "Ehrlich und offen", "Honest and open",
         "Rosetta ist Open Source, für Windows, Mac und Linux. Noch eine Vorabversion: Signierte Installer und weitere KI-Anbieter folgen. Probier es aus und sag uns, was fehlt.",
         "Rosetta is open source, for Windows, Mac and Linux. It's still an early release: signed installers and more AI providers are coming. Try it and tell us what's missing."),
    ],
}


# Kontakt für Pilot-Anfragen (Kev 15.12.2026). Steht sichtbar im Abschnitt „Pilot“; die Info für Datenschutzbeauftragte
# verweist auf den Kontakt der Website.
KONTAKT = {"mail": "kevin.grundmann@ai-gambit.com", "name": "Kevin Grundmann",
           "betreff": ("Rosetta-Pilot", "Rosetta pilot")}

# Info für Datenschutzbeauftragte (2 Seiten), selbst gehostet unter dokumente/. Quelle: landing/dokumente/.
DSBPDF = {"de": "Rosetta-Info-Datenschutzbeauftragte-DE.pdf", "en": "Rosetta-Info-Data-Protection-Officers-EN.pdf"}
