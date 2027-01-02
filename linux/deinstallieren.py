#!/usr/bin/env python3
"""Removes Rosetta (program files, menu entry, desktop icon). The data stays unless chosen otherwise."""
import json
import os
import shutil
import subprocess

APP_DIR = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
CONFIG_DIR = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.join(HOME, ".config"), "rosetta")
DATA_HOME = os.environ.get("XDG_DATA_HOME") or os.path.join(HOME, ".local", "share")
CACHE_HOME = os.environ.get("XDG_CACHE_HOME") or os.path.join(HOME, ".cache")
MENU_ENTRY = os.path.join(DATA_HOME, "applications", "rosetta.desktop")
PROGRAM_FILES = ["rosetta.html", "rosetta_app.py", "rosetta_update.py", "rosetta_sso.py", "rosetta_claude.py", "rosetta_pruefung.py", "rosetta_plan.py", "rosetta_spur.py", "rosetta_wissen.py", "rosetta.png", "LIESMICH.txt", "deinstallieren.py"]


def desktop_dir():
    try:
        out = subprocess.run(["xdg-user-dir", "DESKTOP"], capture_output=True, text=True, timeout=5).stdout.strip()
        if out:
            return out
    except (OSError, subprocess.SubprocessError):
        pass
    return os.path.join(HOME, "Desktop")


def data_folder():
    try:
        with open(os.path.join(CONFIG_DIR, "einstellungen.json"), encoding="utf-8") as fh:
            p = json.load(fh).get("datenordner")
            if p:
                return p
    except (OSError, ValueError):
        pass
    return os.path.join(APP_DIR, "daten")


def uninstall(delete_data=False):
    for path in (MENU_ENTRY, os.path.join(desktop_dir(), "rosetta.desktop")):
        if os.path.exists(path):
            os.remove(path)
    for name in PROGRAM_FILES:
        p = os.path.join(APP_DIR, name)
        if os.path.exists(p):
            os.remove(p)
    shutil.rmtree(os.path.join(APP_DIR, "mcp"), ignore_errors=True)
    # the app's own browser storage and caches (no user data)
    for p in (os.path.join(DATA_HOME, "rosetta"), os.path.join(CACHE_HOME, "rosetta")):
        shutil.rmtree(p, ignore_errors=True)
    # connection to Claude Desktop: without this file the extension reads nothing any more
    link = os.path.join(HOME, ".rosetta", "verbindung.json")
    if os.path.exists(link):
        os.remove(link)
    data = data_folder()
    if delete_data and os.path.isdir(data):
        shutil.rmtree(data, ignore_errors=True)
    shutil.rmtree(CONFIG_DIR, ignore_errors=True)
    try:
        os.rmdir(APP_DIR)  # only if empty
    except OSError:
        pass
    return data


def run_window():
    import gi
    gi.require_version("Gtk", "3.0")
    from gi.repository import Gtk

    dlg = Gtk.MessageDialog(modal=True, message_type=Gtk.MessageType.QUESTION, buttons=Gtk.ButtonsType.NONE,
                            text="Rosetta entfernen?")
    dlg.format_secondary_text("Programmdateien, Menüeintrag und Schreibtisch-Symbol werden entfernt. "
                              "Deine Daten im Ordner „daten“ bleiben erhalten, außer du wählst es unten aus.")
    cb = Gtk.CheckButton(label="Auch meine Daten (Vorlagen, Prompts, Tabellen, Protokolle) löschen")
    dlg.get_message_area().pack_start(cb, False, False, 6)
    dlg.add_buttons("Abbrechen", Gtk.ResponseType.CANCEL, "Entfernen", Gtk.ResponseType.OK)
    dlg.show_all()
    go = dlg.run() == Gtk.ResponseType.OK
    wipe = cb.get_active()
    dlg.destroy()
    if not go:
        return
    if wipe:
        sure = Gtk.MessageDialog(modal=True, message_type=Gtk.MessageType.WARNING, buttons=Gtk.ButtonsType.YES_NO,
                                 text="Daten endgültig löschen?")
        sure.format_secondary_text("Vorlagen, Prompts, Tabellen, Aufgaben und Protokolle werden unwiderruflich gelöscht.")
        wipe = sure.run() == Gtk.ResponseType.YES
        sure.destroy()
    subprocess.run(["pkill", "-f", os.path.join(APP_DIR, "rosetta_app.py")], capture_output=True)
    data = uninstall(wipe)
    done = Gtk.MessageDialog(modal=True, message_type=Gtk.MessageType.INFO, buttons=Gtk.ButtonsType.OK, text="Rosetta entfernt")
    done.format_secondary_text("Rosetta wurde entfernt." if wipe else f"Rosetta wurde entfernt. Deine Daten liegen weiterhin in:\n{data}")
    done.run()
    done.destroy()


if __name__ == "__main__":
    run_window()
