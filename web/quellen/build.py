#!/usr/bin/env python3
"""Builds rosetta.html (online) and rosetta-offline.html (local files and apps, with network lock) from the parts.
app.js holds two markers that receive the Rosetta parts: ablauf-kern.js (data model, engine) and ablauf-ui.js (screens)."""
import os
D = os.path.dirname(os.path.abspath(__file__))
r = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
app = r('app.js')
for marker, *parts in (('/*@@ABLAUF_KERN@@*/', 'ablauf-kern.js', 'startpakete.js'), ('/*@@ABLAUF_UI@@*/', 'ablauf-ui.js', 'wege.js'), ('/*@@STANDARDS@@*/', 'standards.js', 'inventar.js'), ('/*@@CHAT@@*/', 'plan.js', 'chat.js', 'update.js'), ('/*@@START@@*/', 'start.js', 'team.js', 'protokoll.js', 'laufspur.js', 'probelauf.js', 'sso.js', 'claude.js', 'lesen.js', 'wissen.js')):
    assert app.count(marker) == 1, marker
    app = app.replace(marker, '\n'.join(r(x) for x in parts))
# version of the MCP server in this release: Rosetta sees by it whether the extension in Claude is out of date
import re
assert app.count('@@MCP_VERSION@@') == 1
app = app.replace('@@MCP_VERSION@@', re.search(r'^VERSION = "([^"]+)"', open(os.path.join(D, '..', '..', 'mcp', 'rosetta_mcp.py'), encoding='utf-8').read(), re.M).group(1))
# Eingangsprüfung: the page gets the same rule file and check core as the apps and the MCP server (harness/)
import json
H = os.path.join(D, '..', '..', 'harness')
rules = json.dumps(json.load(open(os.path.join(H, 'regeln.json'), encoding='utf-8')), ensure_ascii=True, separators=(',', ':')).replace('</', '<\\/')
assert app.count('/*@@HARNESS@@*/') == 1
app = app.replace('/*@@HARNESS@@*/', 'const HARNESS_REGELN=' + rules + ';\n' + open(os.path.join(H, 'pruefung.js'), encoding='utf-8').read() + '\nconst SUCHE_REGELN=' + json.dumps(json.load(open(os.path.join(H, 'suche.json'), encoding='utf-8')), ensure_ascii=True, separators=(',', ':')).replace('</', '<\\/') + ';\n' + open(os.path.join(H, 'suche.js'), encoding='utf-8').read())
page = r('head.html') + r('schrift.css') + r('style.css') + r('ablauf.css') + r('design.css') + r('start.css') + '</style>\n</head>\n' + r('body.html') + '<script data-cockpit>\n' + 'window.ROSETTA_EN=' + r('sprache-en.json').strip() + ';\nwindow.ROSETTA_PACKS_EN=' + r('startpakete-en.json').strip() + ';\nwindow.ROSETTA_START_EN=' + r('startinhalte-en.json').strip() + ';\n' + r('sprache.js') + '\n</script>\n<script data-cockpit>\n' + app + '\n' + r('fx.js') + '\n' + r('dock.js') + '\n' + r('textfeld.js') + '\n</script>\n</body>\n</html>\n'
import base64
ICONS = os.path.join(D, '..', '..', 'icons')
uri = lambda n: 'data:image/png;base64,' + base64.b64encode(open(os.path.join(ICONS, n), 'rb').read()).decode()
assert page.count('@@LOGO@@') == 1 and page.count('@@FAVICON@@') == 1
page = page.replace('@@LOGO@@', uri('rosetta-128.png')).replace('@@FAVICON@@', uri('favicon-32.png'))
open(os.path.join(D, 'rosetta.html'), 'w', encoding='utf-8').write(page)
# Content Security Policy of the apps: only the page's own scripts run, named by their SHA-256. A line of HTML that got into
# the page (inline script, onclick=…) is refused by the browser engine. Before 2026.12.21 the policy allowed any inline script.
import hashlib, re
scripts = re.findall(r'<script data-cockpit>(.*?)</script>', page, re.S)
assert len(scripts) == 2 and len(re.findall(r'<script\b(?! data-cockpit>| id="cockpit-data" type="application)', page)) == 0, 'unerwartete Skript-Blöcke in der Seite'
hashes = ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(x.encode('utf-8')).digest()).decode() for x in scripts)
csp = r('csp.txt').strip()
assert csp.count('@@SKRIPTE@@') == 1 and 'unsafe-inline' not in csp.split('style-src')[0] and 'unsafe-eval' not in csp
off = page.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" id="cockpit-csp" content="%s">\n' % csp.replace('@@SKRIPTE@@', hashes), 1)
open(os.path.join(D, 'rosetta-offline.html'), 'w', encoding='utf-8').write(off)
