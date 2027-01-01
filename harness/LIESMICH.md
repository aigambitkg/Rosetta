# Harness: Regeln und Prüfung an einer Stelle

Dieser Ordner hält, was Oberfläche, die drei Apps und der MCP-Server gemeinsam nutzen.

| Datei | Zweck |
|---|---|
| `regeln.json` | Die Regeln der Eingangsprüfung: Grenzen, Marken, Zeichenbereiche, Muster mit Urteil je Quelle. Die einzige Stelle, an der Regeln geändert werden. |
| `pruefung.js`, `pruefung.py`, `pruefung.cs`, `pruefung.swift` | Der Prüfkern, wortgleich in vier Sprachen. |
| `suche.json` | Die Regeln der Wissenssuche: Grenzen, Trennzeichen, Faltung (ä = ae, Akzente), Füllwörter. |
| `suche.js`, `suche.py` | Der Suchkern, gleich gerechnet in zwei Sprachen (nur ganze Zahlen). Die Seite bekommt `suche.js` über `web/quellen/build.py`. |
| `tab-skript.js` | Das Skript, das die Apps in einem Tab ausführen (Schritt 1). |
| `einbauen.py` | Baut Regeln, Prüfkern und Tab-Skript in die Apps und den MCP-Server ein. `--pruefen` meldet, wenn etwas nicht eingebaut ist. |

## Eine Regel ändern oder ergänzen

1. Muster in `regeln.json` eintragen: `id`, `art` (injektion, geheimnis, verbot, missbrauch), `sicht` (normal = vereinheitlichter
   Text, kompakt = ohne Leerzeichen, roh = Originaltext), `re`, `urteil` je Quelle (person, fremd, optional person_cloud).
   Die Fassung oben in der Datei hochzählen.
2. Mindestens einen Fall, der treffen soll, und einen harmlosen, der nicht treffen darf, in `tests/harness/faelle.json` ergänzen.
3. `python3 harness/einbauen.py`, dann `sh tests/bauen-und-pruefen.sh`. Die gemeinsamen Fälle müssen in allen Fassungen
   dasselbe liefern, die Angriffstests (`tests/angriffe.test.js`) müssen grün bleiben.

Muster arbeiten auf dem vereinheitlichten Text (klein, ohne Akzente, Doppelgänger-Buchstaben ersetzt, einfache Leerzeichen).
Nur Schreibweisen nutzen, die JavaScript, Python, .NET und Swift gleich verstehen (keine Rückblicke variabler Länge, keine benannten Gruppen).

## Die Wissenssuche ändern

1. Regel in `suche.json` ändern und die Fassung oben hochzählen. Die Oberfläche zeigt die Fassung bei jedem Suchergebnis.
2. Einen festen Fall in `tests/suche/faelle.json` ergänzen (Bestand, Anfrage, erwartete Treffer in Reihenfolge).
3. `python3 tests/suche_faelle.py`: Python und JavaScript müssen für die festen Fälle und für einen zufälligen Bestand
   dieselben Treffer, dieselbe Reihenfolge und dieselben Punkte liefern.

Der Suchkern rechnet nur mit ganzen Zahlen und eigenen Zeichentabellen, damit er in jeder Sprache dasselbe ergibt. Er kennt
Wörter, keine Bedeutung. Fassungen in C# und Swift kommen erst dazu, wenn die Apps selbst suchen müssen (Schritt B).

## Was die Prüfung nicht leistet

Sie erkennt bekannte Muster. Frei umschriebene Bitten erkennt sie nicht. Die Garantie, dass nichts mit Wirkung ohne die
Person geschieht, kommt aus der Grenze in den Apps (Schritt 1) und den Stufen „sauber/berührt“ (Schritt 2).

*EN: This folder holds what the page, the three apps and the MCP server share: the rule file of the input check, the check
core in four languages, the tab script and the script that embeds them. Change rules only in `regeln.json`, add cases to
`tests/harness/faelle.json`, run `harness/einbauen.py` and the test script. The check catches known patterns only; the
guarantee comes from the boundary in the apps and the person's confirmation.*
