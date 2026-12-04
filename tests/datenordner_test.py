"""Datenordner-Umzug der Linux-App: Abgleich erkennen, kopieren, jede Datei prüfen.
Prüft nur die reinen Hilfsfunktionen aus linux/rosetta_app.py (ohne GTK), mit Wegwerf-Ordnern.
Aufruf: python3 tests/datenordner_test.py"""
import ast, os, shutil, sys, tempfile

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "linux", "rosetta_app.py")
tree = ast.parse(open(SRC, encoding="utf-8").read())
keep = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in ("cloud_sync", "local_data_dir", "same_files", "copy_data"))
        or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "SYNC_NAMES" for t in n.targets))]
ns = {"os": os, "shutil": shutil}
exec(compile(ast.Module(keep, []), SRC, "exec"), ns)
cs, copy, same = ns["cloud_sync"], ns["copy_data"], ns["same_files"]

# 1. Abgleich am Pfad erkennen, lokale Ordner nicht falsch melden
assert cs("/home/a/OneDrive - Firma GmbH/Dokumente/Rosetta/daten") == "OneDrive"
assert cs("C:\\Users\\a\\OneDrive\\Documents\\Rosetta\\daten") == "OneDrive"
assert cs("/Users/a/Library/Mobile Documents/com~apple~CloudDocs/Documents/Rosetta") == "iCloud"
assert cs("/Users/a/Library/CloudStorage/Dropbox/Rosetta") == "Dropbox"
assert cs("/home/a/Nextcloud/Rosetta/daten") == "Nextcloud"
assert cs("/home/a/Dokumente/Rosetta/daten") == ""
assert cs("/home/a/Rosetta/daten") == ""

d = tempfile.mkdtemp()
try:
    src = os.path.join(d, "OneDrive", "Rosetta", "daten")
    os.makedirs(os.path.join(src, "einstellungen")); os.makedirs(os.path.join(src, "freigaben"))
    open(os.path.join(src, "einstellungen", "a.json"), "w").write("{}")
    open(os.path.join(src, "freigaben", "2026.jsonl"), "w").write("x\n" * 1000)
    dst = os.path.join(d, "lokal", "Rosetta", "daten")
    # 2. Kopie gelingt und ist Datei für Datei gleich
    assert copy(src, dst) == ""
    assert same(src, dst)
    # 3. Nie über bestehende Daten, nie in einen abgeglichenen Ordner, nie in sich selbst
    assert copy(src, dst).startswith("Am Ziel")
    assert "abgeglichen" in copy(src, os.path.join(d, "Dropbox", "x"))
    assert "im alten" in copy(src, os.path.join(src, "sub"))
    # 4. Eine veränderte Datei fällt auf, dann wird nichts gelöscht
    open(os.path.join(dst, "freigaben", "2026.jsonl"), "w").write("y\n")
    assert not same(src, dst)
finally:
    shutil.rmtree(d)
print("  ok    Datenordner-Umzug (Linux-Hilfsfunktionen)")
