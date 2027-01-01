#!/usr/bin/env python3
"""Rosetta installer for Linux (Pop!_OS, Ubuntu).

A normal window: choose the folder, install, done. No administrator rights are needed; only if the
display component (WebKitGTK) is missing, the system asks once for the password to add it.
Nothing is downloaded except that system component from the regular package sources.
"""
import json
import os
import shutil
import stat
import subprocess
import sys

SETUP_DIR = os.path.dirname(os.path.abspath(__file__))
PROGRAM_FILES = ["rosetta.html", "rosetta_app.py", "rosetta_update.py", "rosetta_sso.py", "rosetta_claude.py", "rosetta_pruefung.py", "rosetta_plan.py", "rosetta_spur.py", "rosetta_wissen.py", "rosetta.png", "deinstallieren.py"]
DATA_FOLDERS = ["tools", "vorlagen", "prompts", "schnellzugriffe", "einstellungen", "tabellen",
                "aufgaben", "protokolle", "abwesenheiten", "ablaeufe", "auftraege", "vorschlaege", "anhaenge", "archiv", "export"]
HOME = os.path.expanduser("~")
CONFIG_DIR = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.join(HOME, ".config"), "rosetta")
INSTALL_INFO = os.path.join(CONFIG_DIR, "installation.json")
APPS_DIR = os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.join(HOME, ".local", "share"), "applications")
MENU_ENTRY = os.path.join(APPS_DIR, "rosetta.desktop")
WEBKIT_PACKAGE = "gir1.2-webkit2-4.1"


# ---------- steps (no window needed, so they can be tested) ----------
def user_dir(kind, fallback):
    """XDG folder such as DOCUMENTS or DESKTOP, in the user's language (e.g. ~/Dokumente)."""
    try:
        out = subprocess.run(["xdg-user-dir", kind], capture_output=True, text=True, timeout=5).stdout.strip()
        if out and out != HOME and os.path.isdir(out):
            return out
    except (OSError, subprocess.SubprocessError):
        pass
    return os.path.join(HOME, fallback)


def previous_install():
    try:
        with open(INSTALL_INFO, encoding="utf-8") as fh:
            p = json.load(fh).get("pfad")
        return p if p and os.path.isfile(os.path.join(p, "rosetta_app.py")) else None
    except (OSError, ValueError):
        return None


def webkit_available():
    code = ("import gi\ngi.require_version('Gtk','3.0')\n"
            "try:\n gi.require_version('WebKit2','4.1')\nexcept ValueError:\n gi.require_version('WebKit2','4.0')\n"
            "from gi.repository import WebKit2")
    return subprocess.run([sys.executable, "-c", code], capture_output=True).returncode == 0


def install_webkit():
    """Asks for the password in a system dialog (pkexec) and installs the display component."""
    if not shutil.which("pkexec") or not shutil.which("apt-get"):
        return False
    return subprocess.run(["pkexec", "apt-get", "install", "-y", WEBKIT_PACKAGE]).returncode == 0


def desktop_quote(path):
    for ch in ("\\", "\"", "`", "$"):
        path = path.replace(ch, "\\" + ch)
    return f"\"{path}\""


def desktop_entry(target):
    app = os.path.join(target, "rosetta_app.py")
    return ("[Desktop Entry]\n"
            "Type=Application\n"
            "Name=Rosetta\n"
            "Comment=Tools, Vorlagen, Prompts, Aufgaben und Protokolle\n"
            f"Exec={desktop_quote(sys.executable)} {desktop_quote(app)}\n"
            f"Icon={os.path.join(target, 'rosetta.png')}\n"
            "Terminal=false\n"
            "Categories=Office;\n"
            "StartupWMClass=rosetta\n")


def make_launcher(path, content):
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content)
    os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    # GNOME shows desktop launchers only when they are marked as trusted
    if shutil.which("gio"):
        subprocess.run(["gio", "set", path, "metadata::trusted", "true"], capture_output=True)


def write_mcp(target):
    """Copies the MCP server and writes a ready-to-paste configuration with the real paths of this installation."""
    src = os.path.join(SETUP_DIR, "mcp", "rosetta_mcp.py")
    if not os.path.exists(src):
        return
    mcp_dir = os.path.join(target, "mcp")
    os.makedirs(mcp_dir, exist_ok=True)
    shutil.copy2(src, os.path.join(mcp_dir, "rosetta_mcp.py"))
    ext = os.path.join(SETUP_DIR, "mcp", "Rosetta.mcpb")   # extension for Claude Desktop, opened by the button in Rosetta
    if os.path.exists(ext):
        shutil.copy2(ext, os.path.join(mcp_dir, "Rosetta.mcpb"))
    cfg = {"mcpServers": {"rosetta": {"command": sys.executable,
                                      "args": [os.path.join(mcp_dir, "rosetta_mcp.py"), "--daten", os.path.join(target, "daten")]}}}
    with open(os.path.join(mcp_dir, "mcp-konfiguration.json"), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")


def install(target, menu=True, desktop=True):
    """Copies the program, prepares the data folder (existing data is never overwritten), creates launchers."""
    target = os.path.abspath(os.path.expanduser(target))
    os.makedirs(target, exist_ok=True)
    for name in PROGRAM_FILES:
        shutil.copy2(os.path.join(SETUP_DIR, name), os.path.join(target, name))
    readme = os.path.join(os.path.dirname(SETUP_DIR), "LIESMICH.txt")
    if os.path.exists(readme):
        shutil.copy2(readme, os.path.join(target, "LIESMICH.txt"))
    write_mcp(target)
    data = os.path.join(target, "daten")
    for sub in DATA_FOLDERS:
        dest = os.path.join(data, sub)
        had_files = os.path.isdir(dest) and any(not n.startswith(".") for n in os.listdir(dest))
        os.makedirs(dest, exist_ok=True)
        src = os.path.join(SETUP_DIR, "daten", sub)
        if not had_files and os.path.isdir(src):
            for n in os.listdir(src):
                if not n.startswith("."):
                    shutil.copy2(os.path.join(src, n), os.path.join(dest, n))
    entry = desktop_entry(target)
    if menu:
        os.makedirs(APPS_DIR, exist_ok=True)
        make_launcher(MENU_ENTRY, entry)
        if shutil.which("update-desktop-database"):
            subprocess.run(["update-desktop-database", APPS_DIR], capture_output=True)
    elif os.path.exists(MENU_ENTRY):
        os.remove(MENU_ENTRY)
    desk = os.path.join(user_dir("DESKTOP", "Desktop"), "rosetta.desktop")
    if desktop and os.path.isdir(os.path.dirname(desk)):
        make_launcher(desk, entry)
    elif not desktop and os.path.exists(desk):
        os.remove(desk)
    os.makedirs(CONFIG_DIR, exist_ok=True)
    with open(INSTALL_INFO, "w", encoding="utf-8") as fh:
        json.dump({"pfad": target, "version": "1.1"}, fh, indent=2, ensure_ascii=False)
    return target


# ---------- window ----------
def run_window():
    import gi
    gi.require_version("Gtk", "3.0")
    from gi.repository import Gtk

    prev = previous_install()
    default = prev or os.path.join(user_dir("DOCUMENTS", "Dokumente"), "Rosetta")

    win = Gtk.Window(title="Rosetta installieren")
    win.set_default_size(560, 340)
    win.set_resizable(False)
    win.set_position(Gtk.WindowPosition.CENTER)
    icon = os.path.join(SETUP_DIR, "rosetta.png")
    if os.path.exists(icon):
        win.set_icon_from_file(icon)
    box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12, margin=24)
    win.add(box)

    title = Gtk.Label(xalign=0)
    title.set_markup("<span size='x-large' weight='bold'>Rosetta installieren</span>")
    box.pack_start(title, False, False, 0)
    intro = Gtk.Label(xalign=0, wrap=True, max_width_chars=60)
    intro.set_text("Rosetta ist schon installiert. Es wird aktualisiert, deine Vorlagen, Prompts, Aufgaben und "
                   "Protokolle bleiben dabei unverändert." if prev else
                   "Wähle, wo Rosetta und deine Daten liegen sollen. Es werden keine Administratorrechte "
                   "benötigt und nichts ins Internet gesendet.")
    box.pack_start(intro, False, False, 0)

    box.pack_start(Gtk.Label(label="Installationsordner", xalign=0), False, False, 0)
    row = Gtk.Box(spacing=8)
    entry = Gtk.Entry(text=default, hexpand=True)
    row.pack_start(entry, True, True, 0)
    browse = Gtk.Button(label="Durchsuchen …")
    row.pack_start(browse, False, False, 0)
    box.pack_start(row, False, False, 0)

    cb_menu = Gtk.CheckButton(label="Eintrag im Anwendungsmenü", active=True)
    cb_desk = Gtk.CheckButton(label="Symbol auf dem Schreibtisch", active=True)
    cb_launch = Gtk.CheckButton(label="Rosetta nach der Installation starten", active=True)
    for cb in (cb_menu, cb_desk, cb_launch):
        box.pack_start(cb, False, False, 0)

    status = Gtk.Label(xalign=0)
    box.pack_start(status, False, False, 0)
    buttons = Gtk.Box(spacing=8, halign=Gtk.Align.END)
    cancel = Gtk.Button(label="Abbrechen")
    ok = Gtk.Button(label="Aktualisieren" if prev else "Installieren")
    ok.get_style_context().add_class("suggested-action")
    buttons.pack_start(cancel, False, False, 0)
    buttons.pack_start(ok, False, False, 0)
    box.pack_end(buttons, False, False, 0)

    def message(text, kind=Gtk.MessageType.INFO):
        dlg = Gtk.MessageDialog(transient_for=win, modal=True, message_type=kind, buttons=Gtk.ButtonsType.OK, text="Rosetta")
        dlg.format_secondary_text(text)
        dlg.run()
        dlg.destroy()

    def on_browse(_b):
        dlg = Gtk.FileChooserDialog(title="Ordner für Rosetta wählen", transient_for=win,
                                    action=Gtk.FileChooserAction.SELECT_FOLDER)
        dlg.add_buttons("Abbrechen", Gtk.ResponseType.CANCEL, "Wählen", Gtk.ResponseType.ACCEPT)
        if dlg.run() == Gtk.ResponseType.ACCEPT:
            sel = dlg.get_filename()
            entry.set_text(sel if os.path.basename(sel).lower() == "rosetta" else os.path.join(sel, "Rosetta"))
        dlg.destroy()

    def on_install(_b):
        target = entry.get_text().strip()
        if not target or not os.path.isabs(os.path.expanduser(target)):
            message("Bitte einen vollständigen Ordnerpfad angeben, z. B. ~/Dokumente/Rosetta.", Gtk.MessageType.WARNING)
            return
        if not webkit_available():
            ask = Gtk.MessageDialog(transient_for=win, modal=True, message_type=Gtk.MessageType.QUESTION,
                                    buttons=Gtk.ButtonsType.OK_CANCEL, text="Ein Systembaustein fehlt")
            ask.format_secondary_text("Für die Anzeige braucht Rosetta WebKitGTK aus den normalen Paketquellen. "
                                      "Nach „OK“ fragt das System einmal nach deinem Passwort und installiert ihn.")
            go = ask.run() == Gtk.ResponseType.OK
            ask.destroy()
            if not go:
                return
            status.set_text("Systembaustein wird installiert …")
            while Gtk.events_pending():
                Gtk.main_iteration()
            if not install_webkit() or not webkit_available():
                message(f"Der Systembaustein konnte nicht installiert werden. Bitte die IT bitten, das Paket "
                        f"„{WEBKIT_PACKAGE}“ zu installieren, dann den Installer erneut starten.", Gtk.MessageType.ERROR)
                status.set_text("")
                return
        try:
            status.set_text("Dateien werden kopiert …")
            while Gtk.events_pending():
                Gtk.main_iteration()
            done = install(target, cb_menu.get_active(), cb_desk.get_active())
        except OSError as err:
            status.set_text("")
            message(f"Die Installation hat nicht geklappt:\n{err}", Gtk.MessageType.ERROR)
            return
        status.set_text("Fertig.")
        message(f"Rosetta ist aktualisiert. Deine Daten in\n{os.path.join(done, 'daten')}\nsind unverändert." if prev else
                f"Rosetta ist installiert. Du findest es im Anwendungsmenü unter „Rosetta“.\n\n"
                f"Deine Daten liegen in:\n{os.path.join(done, 'daten')}")
        if cb_launch.get_active():
            subprocess.Popen([sys.executable, os.path.join(done, "rosetta_app.py")], start_new_session=True)
        Gtk.main_quit()

    browse.connect("clicked", on_browse)
    ok.connect("clicked", on_install)
    cancel.connect("clicked", lambda *_: Gtk.main_quit())
    win.connect("destroy", Gtk.main_quit)
    win.show_all()
    Gtk.main()


if __name__ == "__main__":
    run_window()
