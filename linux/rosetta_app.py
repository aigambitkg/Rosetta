#!/usr/bin/env python3
"""Rosetta for Linux (Pop!_OS, Ubuntu): shows rosetta.html in a window and keeps all data as files.

Folders in the data folder: tools/, schnellzugriffe/, vorlagen/, prompts/, tabellen/, aufgaben/,
protokolle/, abwesenheiten/, ablaeufe/, auftraege/, vorschlaege/, einstellungen/, anhaenge/, archiv/, export/.
Files that appear while the window is open (e.g. drafts from the Rosetta MCP server) are never removed
before the page has seen them.
All logic lives in rosetta.html; this program only reads, writes and watches files and bridges
desktop features (clipboard, links, file dialogs, attachments). The Rosetta view is blocked from loading
internet resources. The only thing this program sends is a "KI fragen" step that a person starts: to a local
model (Ollama on this computer) or, if the flow is released for it, to Anthropic. Keys stay in the system keyring.
Tools and websites can open in tabs inside the window. Each tab is a separate browser view with its own
storage (logins stay in ~/.local/share/rosetta/web); it never sees Rosetta's data or messages.
The view shows 1, 2 or 4 tabs at once (buttons "1 Tab", "2 Tabs", "4 Tabs" in the title bar, remembered in the settings).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from urllib.parse import urlsplit

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
try:
    gi.require_version("WebKit2", "4.1")
except ValueError:
    gi.require_version("WebKit2", "4.0")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

import rosetta_update as ru  # noqa: E402  (liegt neben dieser Datei)
import rosetta_sso as rs  # noqa: E402

APP_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_DIR = os.path.join(GLib.get_user_config_dir(), "rosetta")
CONFIG_FILE = os.path.join(CONFIG_DIR, "einstellungen.json")
MANAGED = ["tools", "vorlagen", "prompts", "schnellzugriffe", "einstellungen", "tabellen",
           "aufgaben", "protokolle", "abwesenheiten", "ablaeufe", "auftraege", "vorschlaege"]
ALL_FOLDERS = MANAGED + ["anhaenge", "archiv", "export"]
# Team-Standard: a folder the company already shares (OneDrive, Drive, Nextcloud ...). Rosetta reads it; only "Gestalten" writes.
TEAM_SUB = ["tools", "schnellzugriffe", "ablaeufe", "vorlagen", "prompts", "einstellungen"]
TEAM_SETTINGS = {"standards.json", "erste-woche.json", "team-vorgaben.json"}
# Freigabe-Protokoll: one line per approval, chained by SHA-256 in the page; the app only ever appends
AUDIT_DIR = "freigaben"
AUDIT_LINE_LIMIT = 8000
AUDIT_FILE_LIMIT = 8 * 1024 * 1024
TEAM_LIMIT = 20 * 1024 * 1024
ATTACH_LIMIT = 50 * 1024 * 1024
# Stufe D: AI step. Models a person can pick in Rosetta; the default is the most capable one.
AI_MODELS = ("claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5")
AI_FALLBACK_MODELS = ("claude-opus-5-5", "claude-sonnet-5-5")   # models with server-side refusal fallbacks
ANTHROPIC_URL = os.environ.get("ROSETTA_ANTHROPIC_URL", "https://api.anthropic.com/v1/messages")
AI_TIMEOUT = 300
AI_PROMPT_LIMIT = 200000
AI_FILE_LIMIT = 20 * 1024 * 1024
AI_FILE_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".pdf": "application/pdf"}
LOCAL_AI_RE = re.compile(r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?/?$", re.I)
# attachments with these endings are never opened directly (they could run code); Rosetta shows the folder instead
RISKY = {"exe", "msi", "bat", "cmd", "com", "ps1", "vbs", "js", "jse", "wsf", "scr", "jar", "sh", "bash", "run",
         "bin", "appimage", "desktop", "py", "pl", "rb", "app", "command", "pkg", "dmg", "deb", "rpm", "lnk", "reg"}
WEB_DATA_DIR = os.path.join(GLib.get_user_data_dir(), "rosetta", "web")
WEB_SCHEMES = {"http", "https", "mailto", "tel"}
BLOCKED_SCHEMES = {"file", "javascript", "vbscript", "data", "blob", "about", "ms-msdt", "search-ms",
                   "ms-officecmd", "shell"}
# every http(s) and websocket request of the web view is blocked (same rules as the Mac app)
CONTENT_RULES = json.dumps([
    {"trigger": {"url-filter": "^https?://"}, "action": {"type": "block"}},
    {"trigger": {"url-filter": "^wss?://"}, "action": {"type": "block"}},
])


def allowed_extensions(folder):
    if folder == "tabellen":
        return {"csv", "json", "xml"}
    if folder == "archiv":
        return {"md", "csv", "json", "xml"}
    return {"md", "json"}


def read_text(path):
    """UTF-8 first, Windows-1252 as fallback (older Excel exports)."""
    with open(path, "rb") as fh:
        data = fh.read()
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


def write_atomic(path, text):
    tmp = path + ".tmp-rosetta"
    with open(tmp, "w", encoding="utf-8", newline="") as fh:
        fh.write(text)
    os.replace(tmp, path)


def load_config():
    try:
        with open(CONFIG_FILE, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def save_config(cfg):
    os.makedirs(CONFIG_DIR, exist_ok=True)
    write_atomic(CONFIG_FILE, json.dumps(cfg, indent=2, ensure_ascii=False))


# ---------- split view: 1, 2 or 4 tabs side by side ----------
PANE_CSS = b"""
.rosetta-pane { border-top: 3px solid transparent; background: #f6f3ec; }
.rosetta-pane.focus { border-top-color: #d4af37; }
.rosetta-split { background: #0d2329; }
.rosetta-empty { color: #5b6b70; }
"""
LAYOUTS = {1: [(0, 0)], 2: [(0, 0), (1, 0)], 4: [(0, 0), (1, 0), (0, 1), (1, 1)]}


def fit_zoom(layout, on, pane_w, pane_h, full_w, full_h):
    """Zoom for a page in the split view: with "Ganze Seiten" on, each pane shows its page as in the full window, only
    smaller (the page lays out at the full size and is scaled down to the pane). The same rule in all three apps
    (Mac fitZoom, Windows FitZoom), checked by tests/ansicht_test.py. Steps of 5 %, never below 30 % or above 100 %."""
    if layout == 1 or not on or pane_w <= 0 or pane_h <= 0 or full_w <= 0 or full_h <= 0:
        return 1.0
    z = min(pane_w / full_w, pane_h / full_h, 1.0)
    return max(0.3, int(z * 20 + 0.5) / 20)


class SplitRule:
    """Which tab shows in which pane. Pure logic without GTK (tests/ansicht_test.py); the same rules in all three apps:
    a tab already on screen gets the focus; otherwise it goes into an empty pane, else into the focused pane,
    but never silently over Rosetta itself (then into the pane used longest ago)."""

    def __init__(self, home, layout=1):
        self.home = home
        self.layout = layout if layout in LAYOUTS else 1
        self.slots = [None] * 4
        self.focus = 0
        self.mru = []

    def shown(self):
        return [r for r in self.slots[:self.layout] if r is not None]

    def touch(self, rec):
        if rec in self.mru:
            self.mru.remove(rec)
        self.mru.insert(0, rec)

    def show(self, rec):
        n = self.layout
        if rec in self.slots[:n]:
            self.focus = self.slots.index(rec)
        else:
            free = [i for i in range(n) if self.slots[i] is None]
            if free:
                target = free[0]
            elif n > 1 and self.slots[self.focus] is self.home:
                rank = lambda i: self.mru.index(self.slots[i]) if self.slots[i] in self.mru else 99
                target = max((i for i in range(n) if self.slots[i] is not self.home), key=rank)
            else:
                target = self.focus
            self.slots[target] = rec
            self.focus = target
        self.touch(rec)

    def focus_on(self, rec):
        """A click into a pane makes it the target for the next tab. True if something changed."""
        if rec not in self.slots[:self.layout] or self.slots.index(rec) == self.focus:
            return False
        self.focus = self.slots.index(rec)
        self.touch(rec)
        return True

    def set_layout(self, n):
        """Switch to 1, 2 or 4 panes; the focused tab comes first, free panes get the tabs used last."""
        if n not in LAYOUTS or n == self.layout:
            return False
        cur = self.slots[self.focus] if self.focus < self.layout else None
        order = ([cur] if cur else []) + [r for r in self.slots[:self.layout] if r and r is not cur]
        order += [r for r in self.mru if r not in order]
        self.layout = n
        self.slots = (order[:n] + [None] * 4)[:4]
        self.focus = 0
        return True

    def forget(self, rec):
        if rec in self.mru:
            self.mru.remove(rec)
        for i in range(4):
            if self.slots[i] is rec:
                rest = [r for r in self.mru if r not in self.slots[:self.layout]]
                self.slots[i] = rest[0] if rest else (self.home if self.layout == 1 else None)


class Panes:
    """Shows up to four tab records at once. A record is the notebook page (an empty box) that carries
    .content (the widget to show), .view, .tab_id, .site and .title. The notebook is only the tab bar."""

    def __init__(self, app, layout):
        self.app = app
        self.rule = SplitRule(app.home, layout)
        self.grid = Gtk.Grid(row_homogeneous=True, column_homogeneous=True, row_spacing=2, column_spacing=2)
        self.grid.get_style_context().add_class("rosetta-split")
        self.frames = []
        for _ in range(4):
            f = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, hexpand=True, vexpand=True)
            f.get_style_context().add_class("rosetta-pane")
            f.empty = Gtk.Label(label="", wrap=True, justify=Gtk.Justification.CENTER)
            f.empty.get_style_context().add_class("rosetta-empty")
            self.frames.append(f)
        self.busy = False
        self.fit = app.config.get("einpassen", True) is not False
        self.grid.connect("size-allocate", lambda *_: GLib.idle_add(self.update_zoom))

    def set_fit(self, on):
        """Turns "Ganze Seiten" on or off and remembers the choice."""
        if on != self.fit:
            self.fit = on
            self.app.config["einpassen"] = on
            save_config(self.app.config)
        self.update_zoom()

    def update_zoom(self):
        """Each shown page gets the zoom of its pane (fit_zoom); pages not on screen go back to 100 %."""
        full = self.grid.get_allocation()
        shown = set()
        for i in range(self.layout):
            rec = self.slots[i]
            if rec is None:
                continue
            shown.add(id(rec))
            a = self.frames[i].get_allocation()
            z = fit_zoom(self.layout, self.fit, a.width, a.height, full.width, full.height)
            if abs(rec.view.get_zoom_level() - z) > 0.001:
                rec.view.set_zoom_level(z)
        for rec in [self.app.home] + self.app.web_tabs():
            if id(rec) not in shown and abs(rec.view.get_zoom_level() - 1.0) > 0.001:
                rec.view.set_zoom_level(1.0)
        return False

    @property
    def layout(self):
        return self.rule.layout

    @property
    def slots(self):
        return self.rule.slots

    @property
    def focus(self):
        return self.rule.focus

    def show(self, rec):
        self.rule.show(rec)
        self.apply()

    def focus_rec(self, rec):
        if not self.busy and self.rule.focus_on(rec):
            self.apply()

    def set_layout(self, n):
        if self.rule.set_layout(n):
            self.app.config["ansicht"] = n
            save_config(self.app.config)
        self.apply()

    def forget(self, rec):
        self.rule.forget(rec)
        self.apply()

    def apply(self):
        self.busy = True
        try:
            n = self.layout
            want = [(self.slots[i].content if self.slots[i] is not None else self.frames[i].empty) if i < n else None for i in range(4)]
            # only views that change their place are moved; a moved web view is redrawn right after
            moved = []
            for i, f in enumerate(self.frames):
                for child in f.get_children():
                    if child is not want[i]:
                        f.remove(child)
            for i, f in enumerate(self.frames):
                if want[i] is not None and want[i].get_parent() is not f:
                    if want[i].get_parent():
                        want[i].get_parent().remove(want[i])
                    f.pack_start(want[i], True, True, 0)
                    moved.append(want[i])
                attached = f.get_parent() is self.grid
                pos = LAYOUTS[n][i] if i < n else None
                if attached and (pos is None or (self.grid.child_get_property(f, "left-attach"), self.grid.child_get_property(f, "top-attach")) != pos):
                    self.grid.remove(f)
                    attached = False
                if pos is not None and not attached:
                    self.grid.attach(f, pos[0], pos[1], 1, 1)
                if pos is not None:
                    if want[i] is f.empty:
                        f.empty.set_text(self.app.tr("Hier erscheint das nächste Tool, das du öffnest.\nOder wähle oben einen Tab.",
                                                     "The next tool you open appears here.\nOr choose a tab above."))
                    ctx = f.get_style_context()
                    (ctx.add_class if n > 1 and i == self.focus else ctx.remove_class)("focus")
                    f.show_all()
            for w in moved:
                GLib.idle_add(lambda w=w: w.queue_resize() or w.queue_draw() or False)
            rec = self.slots[self.focus]
            if rec is not None:
                num = self.app.tabs.page_num(rec)
                if num >= 0 and self.app.tabs.get_current_page() != num:
                    self.app.tabs.set_current_page(num)
                title = (rec.view.get_title() or rec.title or rec.site) if rec is not self.app.home else ""
                self.app.window.set_title(f"{title} · Rosetta" if title else "Rosetta")
            for k, b in self.app.layout_buttons.items():
                if b.get_active() != (k == n):
                    b.set_active(k == n)
            fb = getattr(self.app, "fit_button", None)
            if fb is not None:
                fb.set_visible(n > 1)
                if fb.get_active() != self.fit:
                    fb.set_active(self.fit)
            GLib.idle_add(self.update_zoom)
        finally:
            self.busy = False


# ---------- data folder and cloud sync ----------
# A folder that a sync program mirrors to the cloud (OneDrive, Dropbox, Nextcloud …) would move Rosetta's data off this
# computer without Rosetta sending anything. Rosetta names the service it recognizes and offers a local folder instead.
SYNC_NAMES = (("onedrive", "OneDrive"), ("dropbox", "Dropbox"), ("nextcloud", "Nextcloud"), ("owncloud", "ownCloud"),
              ("google drive", "Google Drive"), ("googledrive", "Google Drive"), ("my drive", "Google Drive"),
              ("meine ablage", "Google Drive"), ("pcloud", "pCloud"), ("seafile", "Seafile"), ("megasync", "MEGA"),
              ("icloud", "iCloud"), ("mobile documents", "iCloud"))


def cloud_sync(path):
    """Name of the sync service whose folder holds path, or "" (recognized by the folder names on the way)."""
    parts = [x.lower() for x in os.path.abspath(path).replace("\\", "/").split("/") if x]
    for part in parts:
        for key, name in SYNC_NAMES:
            if key in part:
                return name
    return ""


def local_data_dir():
    """Suggested local folder outside any synced area: ~/Rosetta/daten."""
    return os.path.join(os.path.expanduser("~"), "Rosetta", "daten")


def same_files(src, dst):
    """True if every file below src exists below dst with the same content."""
    import hashlib

    def digest(f):
        h = hashlib.sha256()
        with open(f, "rb") as fh:
            for block in iter(lambda: fh.read(1 << 20), b""):
                h.update(block)
        return h.hexdigest()
    for root, _dirs, files in os.walk(src):
        for n in files:
            a = os.path.join(root, n)
            b = os.path.join(dst, os.path.relpath(a, src))
            if not os.path.isfile(b) or os.path.getsize(a) != os.path.getsize(b) or digest(a) != digest(b):
                return False
    return True


def copy_data(src, dst):
    """Copies the data folder to dst and checks every file. Returns "" or a reason in plain words. Never deletes."""
    src, dst = os.path.abspath(src), os.path.abspath(dst)
    if dst == src or dst.startswith(src + os.sep):
        return "Der neue Ordner liegt im alten Ordner."
    if os.path.isdir(dst) and os.listdir(dst):
        return "Am Ziel liegen schon Dateien: " + dst
    if cloud_sync(dst):
        return "Der neue Ordner wird ebenfalls abgeglichen (" + cloud_sync(dst) + ")."
    try:
        if os.path.isdir(dst):
            os.rmdir(dst)
        shutil.copytree(src, dst)
    except OSError as e:
        return "Kopieren fehlgeschlagen: " + str(e)
    if not same_files(src, dst):
        return "Die Kopie stimmt nicht mit dem Original überein. Der alte Ordner bleibt in Gebrauch."
    return ""


def host_language(data_dir, system=None):
    """Language of the window's own texts. Same order as the page (sprache.js): the choice in the data folder, German for
    a folder set up before there was a choice, otherwise (first start) the language of the system."""
    if data_dir:
        folder = os.path.join(data_dir, "einstellungen")
        try:
            with open(os.path.join(folder, "cockpit.json"), encoding="utf-8") as fh:
                lang = json.load(fh).get("sprache")
            if lang in ("de", "en"):
                return lang
        except (OSError, ValueError, AttributeError):
            pass
        if os.path.exists(os.path.join(folder, "start.json")):
            return "de"
    if system is None:
        env = os.environ
        system = env.get("LANGUAGE") or env.get("LC_ALL") or env.get("LC_MESSAGES") or env.get("LANG") or ""
    return "de" if system.lower().startswith("de") else "en"


class RosettaApp:
    def __init__(self):
        self.config = load_config()
        self.lang_texts = []  # texts of the window (setter, German, English), set again after a language change
        self.data_dir = self.resolve_data_dir()
        self.ensure_folders()
        self.last_write = 0.0
        self.last_sent = 0.0  # when the page last received the files; newer files (e.g. from the MCP server) are never removed
        self.signature = ""
        self.team_sig = ""
        self.own_writes = set()  # files this program wrote for the page; the page may remove them again
        self.confirmed_schemes = set()

        self.ucm = WebKit2.UserContentManager()
        self.ucm.register_script_message_handler("cockpitApp")
        self.ucm.connect("script-message-received::cockpitApp", self.on_message)
        self.web = WebKit2.WebView.new_with_user_content_manager(self.ucm)
        settings = self.web.get_settings()
        settings.set_enable_developer_extras(False)
        settings.set_javascript_can_open_windows_automatically(False)
        self.web.connect("decide-policy", self.on_decide_policy)
        self.web.connect("create", self.on_create)

        self.window = Gtk.Window(title="Rosetta")
        self.window.set_default_size(1280, 860)
        icon = os.path.join(APP_DIR, "rosetta.png")
        if os.path.exists(icon):
            self.window.set_icon_from_file(icon)
        self.window.set_titlebar(self.build_header())
        # the notebook is only the tab bar; its pages are empty records, the views themselves sit in self.panes
        self.home = Gtk.Box()
        self.home.content, self.home.view, self.home.tab_id, self.home.site, self.home.title = self.web, self.web, 0, "", "Rosetta"
        self.tabs = Gtk.Notebook(scrollable=True, show_border=False)
        self.tabs.set_show_tabs(False)
        self.tabs.append_page(self.home, self.tab_label("Rosetta", None))
        self.panes = Panes(self, self.config.get("ansicht", 1))
        self.tabs.connect("switch-page", self.on_switch_tab)
        self.web.connect("focus-in-event", lambda *_: self.panes.focus_rec(self.home) or False)
        css = Gtk.CssProvider()
        css.load_from_data(PANE_CSS)
        Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        self.web_context = None
        self.tab_seq = 0
        body = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        body.pack_start(self.tabs, False, False, 0)
        body.pack_start(self.panes.grid, True, True, 0)
        self.window.add(body)
        self.panes.show(self.home)
        self.window.connect("destroy", Gtk.main_quit)
        self.window.connect("key-press-event", self.on_key)
        self.window.show_all()

        self.install_filter_then_load()
        GLib.timeout_add(2000, self.watch)

    # ---------- folders ----------
    def resolve_data_dir(self):
        p = self.config.get("datenordner")
        if p and os.path.isdir(p):
            return p
        if os.access(APP_DIR, os.W_OK):
            return os.path.join(APP_DIR, "daten")
        # installed as a system package (/opt/rosetta): the data lives in ~/Dokumente/Rosetta/daten,
        # filled once with the starter data that comes with the program
        docs = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) or os.path.expanduser("~")
        target = os.path.join(docs, "Rosetta", "daten")
        seed = os.path.join(APP_DIR, "daten")
        if not os.path.exists(target) and os.path.isdir(seed):
            try:
                shutil.copytree(seed, target)
            except OSError:
                pass
        return target

    def data_dir_info(self):
        info = {"pfad": self.data_dir, "abgleich": cloud_sync(self.data_dir), "vorschlag": local_data_dir()}
        old = self.config.get("alter_datenordner")
        if old and os.path.isdir(old):
            info["alt"] = old
            info["alt_abgleich"] = cloud_sync(old)
        return info

    def data_move(self):
        """Moves the data to the local folder: copy, check every file, switch. The old folder stays until the person removes it."""
        if not cloud_sync(self.data_dir):
            self.toast("Der Datenordner wird nicht abgeglichen. Es gibt nichts umzuziehen.")
            return
        target = local_data_dir()
        reason = copy_data(self.data_dir, target)
        if reason:
            self.toast(reason)
            return
        self.config["alter_datenordner"] = self.data_dir
        self.config["datenordner"] = target
        save_config(self.config)
        self.data_dir = target
        self.ensure_folders()
        self.load_page()

    def data_old_remove(self):
        old = self.config.get("alter_datenordner")
        if not old or not os.path.isdir(old) or os.path.abspath(old) == os.path.abspath(self.data_dir):
            return
        if not same_files(old, self.data_dir):
            self.toast("Im alten Ordner gibt es Dateien, die im neuen fehlen. Er bleibt erhalten.")
            return
        msg = Gtk.MessageDialog(transient_for=self.window, modal=True, message_type=Gtk.MessageType.QUESTION,
                                buttons=Gtk.ButtonsType.NONE, text=self.tr("Alten Datenordner löschen?", "Delete the old data folder?"))
        msg.format_secondary_text(old + "\n\n" + self.tr(
            "Alle Dateien sind geprüft im neuen Ordner. Der Abgleichdienst kann noch eine Kopie in seinem Papierkorb behalten.",
            "All files are checked and in the new folder. The sync service may still keep a copy in its trash."))
        msg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Löschen", "Delete"), Gtk.ResponseType.OK)
        ok = msg.run() == Gtk.ResponseType.OK
        msg.destroy()
        if not ok:
            return
        try:
            shutil.rmtree(old)
            parent = os.path.dirname(old)
            if os.path.basename(parent) == "Rosetta" and not os.listdir(parent):
                os.rmdir(parent)
        except OSError as e:
            self.toast("Löschen fehlgeschlagen: " + str(e))
            return
        self.config.pop("alter_datenordner", None)
        save_config(self.config)
        self.load_page()

    def ensure_folders(self):
        for f in ALL_FOLDERS:
            os.makedirs(os.path.join(self.data_dir, f), exist_ok=True)

    def read_files(self):
        out = []
        for folder in MANAGED:
            d = os.path.join(self.data_dir, folder)
            try:
                names = sorted(os.listdir(d))
            except OSError:
                continue
            for name in names:
                if name.startswith(".") or name.rsplit(".", 1)[-1].lower() not in allowed_extensions(folder):
                    continue
                path = os.path.join(d, name)
                if not os.path.isfile(path):
                    continue
                try:
                    out.append({"path": f"{folder}/{name}", "content": read_text(path)})
                except OSError:
                    pass
        return out

    def current_signature(self):
        parts = []
        for folder in MANAGED:
            d = os.path.join(self.data_dir, folder)
            try:
                for entry in os.scandir(d):
                    if entry.is_file() and not entry.name.startswith("."):
                        st = entry.stat()
                        parts.append(f"{folder}/{entry.name}|{st.st_mtime_ns}|{st.st_size}")
            except OSError:
                pass
        return "\n".join(sorted(parts))

    def safe_path(self, rel, allowed):
        parts = rel.split("/")
        if len(parts) != 2 or parts[0] not in allowed:
            return None
        name = parts[1]
        ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        if (not name or name.startswith(".") or ".." in name or "\\" in name or "\x00" in name
                or ext not in allowed_extensions(parts[0])):
            return None
        return os.path.join(self.data_dir, parts[0], name)

    # ---------- page ----------
    def install_filter_then_load(self):
        store_dir = os.path.join(GLib.get_user_cache_dir(), "rosetta", "filter")
        os.makedirs(store_dir, exist_ok=True)
        store = WebKit2.UserContentFilterStore.new(store_dir)

        def done(st, res):
            try:
                self.ucm.add_filter(st.save_finish(res))
            except GLib.Error:
                pass  # the Content Security Policy in rosetta.html still blocks all network access
            self.load_page()

        store.save("rosetta-offline", GLib.Bytes.new(CONTENT_RULES.encode()), None, done)

    def load_page(self):
        self.apply_language()   # Rosetta reloads after the person picks another language
        self.ucm.remove_all_scripts()
        self.last_sent = time.time()
        boot = {"dataDir": self.data_dir, "files": self.read_files(), "folders": MANAGED, "platform": "linux",
                "features": ["tabs", "anhaenge", "ki", "chat", "team", "protokoll"] + (["updates"] if ru.UPDATE_KEY else []) + ["sso"],
                "team": self.read_team(), "update": self.update_state(), "sso": self.sso_state(),
                "konto": self.account(), "protokoll": self.audit_files(os.path.join(self.data_dir, AUDIT_DIR)),
                "datenordner": self.data_dir_info()}
        script = WebKit2.UserScript.new(
            "window.__COCKPIT_APP=" + json.dumps(boot, ensure_ascii=False) + ";",
            WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None)
        self.ucm.add_script(script)
        self.signature = self.current_signature()
        self.team_sig = self.team_signature()
        self.web.load_uri(GLib.filename_to_uri(os.path.join(APP_DIR, "rosetta.html"), None))

    def js(self, source):
        if hasattr(self.web, "evaluate_javascript"):
            self.web.evaluate_javascript(source, -1, None, None, None, None, None)
        else:
            self.web.run_javascript(source, None, None, None)

    def toast(self, msg):
        self.js("window.__appToast&&window.__appToast(" + json.dumps(msg) + ");")

    def watch(self):
        """Picks up changes made outside the app (text editor, Excel, git pull)."""
        sig = self.current_signature()
        if sig != self.signature and time.time() - self.last_write >= 1.5:
            self.signature = sig
            self.last_sent = time.time()
            self.js("window.__appFiles&&window.__appFiles(" + json.dumps(self.read_files(), ensure_ascii=False) + ");")
        tsig = self.team_signature()
        if tsig != self.team_sig:
            self.team_sig = tsig
            self.send_team()
        return True

    # ---------- Team-Standard ----------
    def team_dir(self):
        d = self.config.get("teamordner") or ""
        return d if d and os.path.isdir(d) else ""

    def team_paths(self):
        d = self.team_dir()
        if not d:
            return []
        out = [("rosetta-team.json", os.path.join(d, "rosetta-team.json"))]
        for sub in TEAM_SUB:
            folder = os.path.join(d, "standard", sub)
            try:
                names = sorted(os.listdir(folder))
            except OSError:
                continue
            for n in names:
                if n.startswith(".") or n.rsplit(".", 1)[-1].lower() not in ("md", "json"):
                    continue
                if sub == "einstellungen" and n not in TEAM_SETTINGS:
                    continue
                out.append((f"standard/{sub}/{n}", os.path.join(folder, n)))
        return out

    def read_team(self):
        if not self.config.get("teamordner"):
            return None
        files, total = [], 0
        for rel, path in self.team_paths():
            try:
                if not os.path.isfile(path):
                    continue
                total += os.path.getsize(path)
                if total > TEAM_LIMIT:
                    break
                files.append({"path": rel, "content": read_text(path)})
            except OSError:
                pass
        d = self.team_dir()
        return {"dir": self.config.get("teamordner"), "files": files,
                "protokolle": self.audit_files(os.path.join(d, AUDIT_DIR)) if d else []}

    def team_signature(self):
        parts = []
        for rel, path in self.team_paths():
            try:
                st = os.stat(path)
                parts.append(f"{rel}|{st.st_mtime_ns}|{st.st_size}")
            except OSError:
                pass
        return "\n".join(parts)

    def send_team(self):
        self.js("window.__appTeam&&window.__appTeam(" + json.dumps(self.read_team(), ensure_ascii=False) + ");")

    def team_pick(self, body):
        publish = body.get("mode") == "publish"
        dlg = Gtk.FileChooserDialog(title=self.tr("Ordner für den Team-Standard wählen", "Choose the folder for the team standard") if publish
                                    else self.tr("Geteilten Ordner des Teams wählen", "Choose the team's shared folder"),
                                    transient_for=self.window, action=Gtk.FileChooserAction.SELECT_FOLDER)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Wählen", "Choose"), Gtk.ResponseType.ACCEPT)
        path = dlg.get_filename() if dlg.run() == Gtk.ResponseType.ACCEPT else ""
        dlg.destroy()
        if not path:
            return
        if os.path.realpath(path).startswith(os.path.realpath(self.data_dir) + os.sep) and not path.endswith("team-datei"):
            self.toast("Bitte einen geteilten Ordner außerhalb des Datenordners wählen.")
            return
        self.config["teamordner"] = path
        save_config(self.config)
        self.team_sig = self.team_signature()
        self.send_team()

    def team_leave(self):
        self.config.pop("teamordner", None)
        save_config(self.config)
        self.team_sig = ""

    def team_publish(self, body):
        d = self.team_dir()
        files, manifest = body.get("files"), str(body.get("manifest") or "")
        if not d or not isinstance(files, list) or not manifest:
            self.toast("Kein Team-Ordner gewählt.")
            return
        keep = set()
        try:
            for f in files:
                rel = str((f or {}).get("path") or "")
                parts = rel.split("/")
                if (len(parts) != 3 or parts[0] != "standard" or parts[1] not in TEAM_SUB or parts[2].startswith(".") or ".." in parts[2]
                        or "\\" in parts[2] or parts[2].rsplit(".", 1)[-1].lower() not in ("md", "json")
                        or (parts[1] == "einstellungen" and parts[2] not in TEAM_SETTINGS)):
                    continue
                folder = os.path.join(d, "standard", parts[1])
                os.makedirs(folder, exist_ok=True)
                write_atomic(os.path.join(folder, parts[2]), str(f.get("content") or ""))
                keep.add(rel)
            for rel, path in self.team_paths():
                if rel.startswith("standard/") and rel not in keep:
                    try:
                        os.remove(path)
                    except OSError:
                        pass
            write_atomic(os.path.join(d, "rosetta-team.json"), manifest)
        except OSError as err:
            self.toast("Veröffentlichen hat nicht geklappt: " + str(err)[:120])
            return
        self.team_sig = self.team_signature()
        self.send_team()

    def team_import(self):
        dlg = Gtk.FileChooserDialog(title=self.tr("Team-Datei einlesen", "Read in a team file"), transient_for=self.window, action=Gtk.FileChooserAction.OPEN)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Einlesen", "Read in"), Gtk.ResponseType.ACCEPT)
        flt = Gtk.FileFilter()
        flt.set_name(self.tr("Team-Datei (.json)", "Team file (.json)"))
        flt.add_pattern("*.json")
        dlg.add_filter(flt)
        path = dlg.get_filename() if dlg.run() == Gtk.ResponseType.ACCEPT else ""
        dlg.destroy()
        if not path:
            return
        try:
            with open(path, encoding="utf-8") as fh:
                bundle = json.load(fh)
            if not isinstance(bundle, dict) or bundle.get("rosetta_team_datei") != 1 or not isinstance(bundle.get("dateien"), list):
                raise ValueError
        except (OSError, ValueError):
            self.toast("Das ist keine Rosetta-Team-Datei.")
            return
        target = os.path.join(self.data_dir, "team-datei")
        shutil.rmtree(os.path.join(target, "standard"), ignore_errors=True)
        os.makedirs(target, exist_ok=True)
        self.config["teamordner"] = target
        save_config(self.config)
        self.team_publish({"files": bundle["dateien"], "manifest": json.dumps(bundle.get("manifest") or {}, ensure_ascii=False, indent=2)})

    # ---------- messages from the page ----------
    def on_message(self, _ucm, result):
        value = result.get_js_value() if hasattr(result, "get_js_value") else result
        try:
            body = json.loads(value.to_json(0))
        except (ValueError, TypeError):
            return
        if not isinstance(body, dict):
            return
        kind = body.get("type")
        if kind == "save":
            self.save(body.get("plan") or {})
        elif kind == "copy":
            cb = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
            cb.set_text(str(body.get("text", "")), -1)
            cb.store()
        elif kind == "open":
            self.open_safely(str(body.get("url", "")))
        elif kind == "tab":
            self.open_tab(str(body.get("url", "")), str(body.get("title") or ""))
        elif kind == "attachPick":
            self.attach_pick(str(body.get("id") or ""))
        elif kind == "attach":
            self.attach_data(body)
        elif kind == "openAttachment":
            self.open_attachment(str(body.get("datei") or ""))
        elif kind == "removeAttachment":
            self.remove_attachment(str(body.get("datei") or ""))
        elif kind == "openApp":
            app, web = str(body.get("app") or ""), str(body.get("web") or "")
            scheme = urlsplit(app).scheme.lower()
            if app and scheme and Gio.AppInfo.get_default_for_uri_scheme(scheme):
                self.open_safely(app)
            elif web:
                self.open_safely(web)
                self.toast("Die Desktop-App ist nicht installiert, die Web-Version ist offen.")
        elif kind == "download":
            self.download(body)
        elif kind == "pick":
            self.pick(body)
        elif kind == "reveal":
            folder = str(body.get("folder") or "")
            self.reveal(folder if folder in ALL_FOLDERS else "")
        elif kind == "reload":
            self.load_page()
        elif kind == "dataMove":
            self.data_move()
        elif kind == "dataOldRemove":
            self.data_old_remove()
        elif kind == "dataOldKeep":
            self.config.pop("alter_datenordner", None)
            save_config(self.config)
            self.load_page()
        elif kind == "audit":
            self.audit_append(body)
        elif kind == "auditPurge":
            self.audit_purge(body)
        elif kind == "ai":
            self.ai_request(body)
        elif kind == "chat":
            self.chat_request(body)
        elif kind == "tabs":
            self.tab_reply(str(body.get("id") or ""), {"tabs": [{"tab": p.tab_id, "titel": p.view.get_title() or p.title or p.site,
                                                                "adresse": p.view.get_uri() or ""} for p in self.web_tabs()]})
        elif kind == "tabOpen":
            self.chat_tab_open(body)
        elif kind == "tabRun":
            self.tab_run(body)
        elif kind == "focus":
            self.panes.show(self.home)
            self.window.present()
        elif kind == "teamPick":
            self.team_pick(body)
        elif kind == "teamLeave":
            self.team_leave()
        elif kind == "teamPublish":
            self.team_publish(body)
        elif kind == "teamImport":
            self.team_import()
        elif kind == "secretSet":
            self.secret_set(str(body.get("provider") or ""), str(body.get("key") or ""))
        elif kind == "secretStatus":
            self.secret_status()
        elif kind == "updateSet":
            self.update_set(body.get("an") is True)
        elif kind == "updateAsked":
            self.update_cfg(gefragt=True)
        elif kind == "updateCheck":
            self.update_check()
        elif kind == "updateDownload":
            self.update_download(str(body.get("version") or ""))
        elif kind == "updateApply":
            self.update_apply(str(body.get("version") or ""))
        elif kind == "ssoStart":
            self.sso_start(body)
        elif kind == "ssoCancel":
            self.sso_cancel()
        elif kind == "ssoKeys":
            self.sso_keys(body)
        elif kind == "purgeArchive":
            try:
                self.purge_archive(int(body.get("days") or 0))
            except (TypeError, ValueError):
                pass

    def save(self, plan):
        files = plan.get("files")
        if not isinstance(files, list):
            self.reply(False, "Ungültige Daten")
            return
        keep = set()
        for rel in plan.get("keep") or []:
            p = self.safe_path(str(rel), MANAGED)
            if p:
                keep.add(os.path.realpath(p))
        try:
            self.ensure_folders()
            for f in files:
                p = self.safe_path(str(f.get("path", "")), MANAGED) if isinstance(f, dict) else None
                if not p:
                    continue
                content = str(f.get("content", ""))
                keep.add(os.path.realpath(p))
                try:
                    if read_text(p) == content:
                        continue
                except OSError:
                    pass
                write_atomic(p, content)
                self.own_writes.add(os.path.realpath(p))
            # files Rosetta no longer has are removed (templates were archived beforehand)
            for folder in MANAGED:
                d = os.path.join(self.data_dir, folder)
                for name in os.listdir(d):
                    path = os.path.join(d, name)
                    ext = name.rsplit(".", 1)[-1].lower()
                    if (os.path.isfile(path) and not name.startswith(".") and ext in allowed_extensions(folder)
                            and os.path.realpath(path) not in keep
                            and (os.path.realpath(path) in self.own_writes or os.path.getmtime(path) < self.last_sent - 0.5)):
                        try:
                            os.remove(path)
                        except OSError:
                            pass
            for f in plan.get("archive") or []:
                p = self.safe_path(str(f.get("path", "")), ["archiv"]) if isinstance(f, dict) else None
                if p:
                    write_atomic(p, str(f.get("content", "")))
            self.last_write = time.time()
            self.signature = self.current_signature()
            self.reply(True, "")
        except OSError as err:
            self.reply(False, str(err))

    def reply(self, ok, msg):
        self.js("window.__appSaved&&window.__appSaved(" + ("true" if ok else "false") + "," + json.dumps(msg) + ");")

    # ---------- links ----------
    def open_safely(self, url):
        """Web and mail links open directly; other apps only after confirmation; local files and
        system protocols that can run code are never opened."""
        scheme = urlsplit(url).scheme.lower()
        if scheme in WEB_SCHEMES:
            try:
                Gio.AppInfo.launch_default_for_uri(url, None)
            except GLib.Error:
                self.toast("Kein Programm für diesen Link gefunden.")
            return
        if not scheme or scheme in BLOCKED_SCHEMES:
            self.toast("Dieser Link wird aus Sicherheitsgründen nicht geöffnet.")
            return
        if scheme in self.confirmed_schemes:
            try:
                Gio.AppInfo.launch_default_for_uri(url, None)
            except GLib.Error:
                self.toast("Kein Programm für diesen Link gefunden.")
            return
        dlg = Gtk.MessageDialog(transient_for=self.window, modal=True, message_type=Gtk.MessageType.QUESTION,
                                buttons=Gtk.ButtonsType.NONE, text=self.tr("Anderes Programm öffnen?", "Open another program?"))
        dlg.format_secondary_text(self.tr(f"Der Link „{url[:140]}“ öffnet ein Programm auf diesem Rechner. Nur öffnen, wenn du dem Link vertraust.",
                                          f"The link “{url[:140]}” opens a program on this computer. Only open it if you trust the link."))
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Öffnen", "Open"), Gtk.ResponseType.OK)
        if dlg.run() == Gtk.ResponseType.OK:
            self.confirmed_schemes.add(scheme)
            try:
                Gio.AppInfo.launch_default_for_uri(url, None)
            except GLib.Error:
                self.toast("Kein Programm für diesen Link gefunden.")
        dlg.destroy()

    def on_decide_policy(self, _web, decision, kind):
        if kind in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            uri = decision.get_navigation_action().get_request().get_uri() or ""
            if not uri.startswith("file://"):
                decision.ignore()
                if uri and not uri.startswith("about:"):
                    self.open_safely(uri)
                return True
        return False

    def on_create(self, _web, action):
        uri = action.get_request().get_uri() or ""
        if uri:
            self.open_safely(uri)
        return None

    # ---------- tabs ----------
    def tab_label(self, title, close_cb):
        box = Gtk.Box(spacing=6)
        label = Gtk.Label(label=title[:28] or self.tr("Seite", "Page"))
        label.set_ellipsize(3)
        label.set_width_chars(min(max(len(title), 6), 18))
        label.set_max_width_chars(24)
        box.pack_start(label, True, True, 0)
        if close_cb:
            btn = Gtk.Button.new_from_icon_name("window-close-symbolic", Gtk.IconSize.MENU)
            btn.set_relief(Gtk.ReliefStyle.NONE)
            self.loc(box, btn.set_tooltip_text, "Tab schließen (Strg+W)", "Close tab (Ctrl+W)")
            btn.connect("clicked", lambda *_: close_cb())
            box.pack_start(btn, False, False, 0)
        box.label = label
        box.show_all()
        return box

    def context(self):
        """One shared browser storage for all tabs, separate from Rosetta's own view."""
        if self.web_context is None:
            os.makedirs(WEB_DATA_DIR, exist_ok=True)
            manager = WebKit2.WebsiteDataManager(base_data_directory=WEB_DATA_DIR,
                                                 base_cache_directory=os.path.join(GLib.get_user_cache_dir(), "rosetta", "web"))
            self.web_context = WebKit2.WebContext.new_with_website_data_manager(manager)
            try:
                manager.get_cookie_manager().set_persistent_storage(os.path.join(WEB_DATA_DIR, "cookies.sqlite"),
                                                                    WebKit2.CookiePersistentStorage.SQLITE)
            except (AttributeError, GLib.Error):
                pass
            self.web_context.connect("download-started", self.on_download)
        return self.web_context

    def web_tabs(self):
        return [self.tabs.get_nth_page(i) for i in range(1, self.tabs.get_n_pages())]

    def open_tab(self, url, title=""):
        """http(s) opens in a tab; the tab of the same site is reused so tools do not pile up."""
        scheme = urlsplit(url).scheme.lower()
        if scheme not in ("http", "https"):
            self.open_safely(url)
            return
        host = urlsplit(url).netloc.lower()
        for page in self.web_tabs():
            if page.site == host:
                page.view.load_uri(url)
                self.panes.show(page)
                return
        self.add_tab(url=url, title=title)

    def add_tab(self, url=None, title="", related=None):
        if related is not None:
            view = WebKit2.WebView(related_view=related)
        else:
            view = WebKit2.WebView(web_context=self.context())
        st = view.get_settings()
        st.set_enable_developer_extras(False)
        st.set_javascript_can_open_windows_automatically(True)
        for name in ("set_enable_media_stream", "set_enable_webrtc", "set_enable_fullscreen", "set_enable_encrypted_media"):
            if hasattr(st, name):
                getattr(st, name)(True)
        view.connect("permission-request", self.on_permission)
        content = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        page = Gtk.Box()   # the record in the tab bar; the view lives in content, shown by self.panes
        page.content = content
        page.view = view
        self.tab_seq += 1
        page.tab_id = self.tab_seq
        page.site = urlsplit(url).netloc.lower() if url else ""
        page.title = title
        bar = Gtk.Box(spacing=4, margin=4)
        for icon, fn in (("go-previous-symbolic", lambda *_: view.go_back()), ("go-next-symbolic", lambda *_: view.go_forward()),
                         ("view-refresh-symbolic", lambda *_: view.reload())):
            b = Gtk.Button.new_from_icon_name(icon, Gtk.IconSize.BUTTON)
            if icon == "go-previous-symbolic":
                self.loc(page, b.set_tooltip_text, "Zurück", "Back")
            elif icon == "go-next-symbolic":
                self.loc(page, b.set_tooltip_text, "Vor", "Forward")
            else:
                self.loc(page, b.set_tooltip_text, "Neu laden", "Reload")
            b.connect("clicked", fn)
            bar.pack_start(b, False, False, 0)
        addr = Gtk.Label(label=url or "", xalign=0)
        addr.set_ellipsize(3)
        addr.set_selectable(True)
        addr.get_style_context().add_class("dim-label")
        bar.pack_start(addr, True, True, 6)
        close = Gtk.Button.new_from_icon_name("window-close-symbolic", Gtk.IconSize.BUTTON)
        self.loc(page, close.set_tooltip_text, "Tab schließen (Strg+W)", "Close tab (Ctrl+W)")
        close.connect("clicked", lambda *_: self.close_tab(page))
        bar.pack_end(close, False, False, 0)
        ext = Gtk.Button()
        self.loc(page, ext.set_label, "Im Browser öffnen", "Open in browser")
        ext.connect("clicked", lambda *_: self.open_safely(view.get_uri() or ""))
        bar.pack_end(ext, False, False, 0)
        home = Gtk.Button()
        self.loc(page, home.set_label, "Zu Rosetta", "Go to Rosetta")
        home.connect("clicked", lambda *_: self.panes.show(self.home))
        bar.pack_end(home, False, False, 0)
        content.pack_start(bar, False, False, 0)
        content.pack_start(view, True, True, 0)
        view.connect("focus-in-event", lambda *_: self.panes.focus_rec(page) or False)
        label = self.tab_label(title or page.site or self.tr("Seite", "Page"), lambda: self.close_tab(page))
        page.show_all()
        content.show_all()
        idx = self.tabs.append_page(page, label)
        self.tabs.set_tab_reorderable(page, True)
        self.tabs.set_show_tabs(True)

        def on_title(v, _p):
            t = v.get_title() or page.title or page.site
            label.label.set_text(t[:28])
            label.label.set_width_chars(min(max(len(t), 6), 18))
            label.set_tooltip_text(t)
            if self.panes.slots[self.panes.focus] is page:
                self.window.set_title(f"{t} · Rosetta")

        def on_uri(v, _p):
            if v.get_uri():
                addr.set_text(v.get_uri())
                page.site = urlsplit(v.get_uri()).netloc.lower() or page.site

        view.connect("notify::title", on_title)
        view.connect("notify::uri", on_uri)
        view.connect("decide-policy", self.on_tab_policy)
        view.connect("create", lambda v, action: self.add_tab(related=v, title=self.tr("Anmeldung", "Sign-in")))
        view.connect("close", lambda v: self.close_tab(page))
        if url:
            view.load_uri(url)
        if self.tabs.get_current_page() == idx:
            self.panes.show(page)
        else:
            self.tabs.set_current_page(idx)
        return view

    def on_permission(self, view, request):
        """Camera, microphone, location or notifications: the person decides, like in a normal browser."""
        site = urlsplit(view.get_uri() or "").netloc or self.tr("Diese Seite", "This page")
        if isinstance(request, WebKit2.UserMediaPermissionRequest):
            cam = WebKit2.user_media_permission_is_for_video_device(request)
            mic = WebKit2.user_media_permission_is_for_audio_device(request)
            what = (self.tr("Kamera und Mikrofon", "camera and microphone") if cam and mic else self.tr("die Kamera", "the camera") if cam
                    else self.tr("das Mikrofon", "the microphone"))
        elif isinstance(request, WebKit2.GeolocationPermissionRequest):
            what = self.tr("deinen Standort", "your location")
        elif isinstance(request, WebKit2.NotificationPermissionRequest):
            what = self.tr("Mitteilungen", "notifications")
        else:
            request.deny()
            return True
        dlg = Gtk.MessageDialog(transient_for=self.window, modal=True, message_type=Gtk.MessageType.QUESTION,
                                buttons=Gtk.ButtonsType.NONE,
                                text=self.tr(f"{site} möchte {what} nutzen. Erlauben?", f"{site} wants to use {what}. Allow?"))
        dlg.add_buttons(self.tr("Nein", "No"), Gtk.ResponseType.NO, self.tr("Ja", "Yes"), Gtk.ResponseType.YES)
        ok = dlg.run() == Gtk.ResponseType.YES
        dlg.destroy()
        (request.allow if ok else request.deny)()
        return True

    def close_tab(self, page):
        n = self.tabs.page_num(page)
        if n > 0:
            self.panes.busy = True
            self.tabs.remove_page(n)
            self.panes.busy = False
            self.panes.forget(page)
            page.view.destroy()
        if self.tabs.get_n_pages() == 1:
            self.tabs.set_show_tabs(False)

    def on_switch_tab(self, _nb, page, _num):
        if not self.panes.busy:
            self.panes.show(page)

    def tr(self, de, en):
        """German or English for the texts of the window itself (menu, dialogs, tab bar), after the language chosen in Rosetta."""
        return en if self.language() == "en" else de

    def language(self):
        """Same order as the page (sprache.js): the choice in the data folder, German for a folder set up before there was
        a choice, otherwise (first start) the language of the system."""
        return host_language(getattr(self, "data_dir", None))

    def loc(self, owner, setter, de, en):
        """Sets a text of the window now and again after a language change. owner is the window itself (None) or the
        widget of a tab, so the entries go away with the tab."""
        if owner is None:
            texts = self.lang_texts
        else:
            texts = getattr(owner, "lang_texts", None)
            if texts is None:
                texts = owner.lang_texts = []
        texts.append((setter, de, en))
        setter(self.tr(de, en))

    def apply_language(self):
        lang = self.language()
        pages = self.web_tabs() if getattr(self, "tabs", None) else []
        owners = pages + [self.tabs.get_tab_label(p) for p in pages]
        for texts in [self.lang_texts] + [getattr(o, "lang_texts", []) for o in owners if o is not None]:
            for setter, de, en in texts:
                setter(en if lang == "en" else de)

    def build_layout_buttons(self):
        box = Gtk.Box(spacing=0)
        box.get_style_context().add_class("linked")
        self.layout_buttons = {}
        for n in (1, 2, 4):
            b = Gtk.ToggleButton(label=f"{n} Tab" + ("" if n == 1 else "s"))
            if n == 1:
                self.loc(None, b.set_tooltip_text, "Ein Tab (Strg+1)", "One tab (Ctrl+1)")
            elif n == 2:
                self.loc(None, b.set_tooltip_text, "Zwei Tabs nebeneinander (Strg+2)", "Two tabs side by side (Ctrl+2)")
            else:
                self.loc(None, b.set_tooltip_text, "Vier Tabs im Raster (Strg+4)", "Four tabs in a grid (Ctrl+4)")
            b.connect("toggled", lambda btn, k=n: (btn.get_active() and not self.panes.busy and self.panes.set_layout(k)) or
                      (not btn.get_active() and not self.panes.busy and self.panes.layout == k and btn.set_active(True)))
            self.layout_buttons[n] = b
            box.pack_start(b, False, False, 0)
        return box

    def on_tab_policy(self, _web, decision, kind):
        """Inside tabs only web pages load; mail, phone and app links go to the system."""
        if kind in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            uri = decision.get_navigation_action().get_request().get_uri() or ""
            scheme = urlsplit(uri).scheme.lower()
            if scheme not in ("http", "https", "about", "blob", "data", ""):
                decision.ignore()
                self.open_safely(uri)
                return True
        return False

    def on_download(self, _ctx, download):
        def destination(d, suggested):
            folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) or os.path.expanduser("~")
            name = os.path.basename(suggested or "download")
            base, ext = os.path.splitext(name)
            path, i = os.path.join(folder, name), 1
            while os.path.exists(path):
                path, i = os.path.join(folder, f"{base} ({i}){ext}"), i + 1
            d.set_destination(GLib.filename_to_uri(path, None))
            self.toast(f"Download: {os.path.basename(path)} landet in „Downloads“.")
            return True
        download.connect("decide-destination", destination)

    # ---------- AI step (Stufe D) ----------
    # Keys live in the Secret Service keyring (secret-tool from libsecret-tools), never in the data folder.
    SECRET_ATTRS = ["app", "rosetta", "anbieter"]

    def secret_get(self, provider):
        if provider != "anthropic" or not shutil.which("secret-tool"):
            return ""
        try:
            r = subprocess.run(["secret-tool", "lookup"] + self.SECRET_ATTRS + [provider], capture_output=True, text=True, timeout=15)
            return r.stdout.strip() if r.returncode == 0 else ""
        except (OSError, subprocess.SubprocessError):
            return ""

    def secret_set(self, provider, key):
        if provider != "anthropic":
            return
        if not shutil.which("secret-tool"):
            self.toast("Zum sicheren Speichern braucht Rosetta das Programm secret-tool (Paket libsecret-tools).")
            return
        try:
            if key:
                subprocess.run(["secret-tool", "store", "--label=Rosetta: Anthropic-Schlüssel"] + self.SECRET_ATTRS + [provider],
                               input=key, text=True, capture_output=True, timeout=30, check=True)
                self.toast("Schlüssel im Schlüsselbund gespeichert")
            else:
                subprocess.run(["secret-tool", "clear"] + self.SECRET_ATTRS + [provider], capture_output=True, timeout=15)
                self.toast("Schlüssel entfernt")
        except (OSError, subprocess.SubprocessError):
            self.toast("Der Schlüsselbund hat den Schlüssel nicht angenommen.")
        self.secret_status()

    def secret_status(self):
        self.js("window.__appSecrets&&window.__appSecrets(" + json.dumps({"anthropic": bool(self.secret_get("anthropic"))}) + ");")

    def read_json(self, *parts):
        try:
            with open(os.path.join(self.data_dir, *parts), encoding="utf-8") as fh:
                d = json.load(fh)
            return d if isinstance(d, dict) else {}
        except (OSError, ValueError):
            return {}

    def flow_cloud_ok(self, flow_id):
        d = os.path.join(self.data_dir, "ablaeufe")
        for n in (sorted(os.listdir(d)) if os.path.isdir(d) else []):
            if n.endswith(".json"):
                f = self.read_json("ablaeufe", n)
                if str(f.get("id")) == flow_id:
                    return f.get("cloud_erlaubt") is True and f.get("status") != "entwurf"
        return False

    def ai_pick(self):
        dlg = Gtk.FileChooserDialog(title=self.tr("Foto oder PDF für die KI", "Photo or PDF for the AI"), transient_for=self.window, action=Gtk.FileChooserAction.OPEN)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Senden", "Send"), Gtk.ResponseType.ACCEPT)
        flt = Gtk.FileFilter()
        flt.set_name(self.tr("Fotos und PDFs", "Photos and PDFs"))
        for ext in AI_FILE_TYPES:
            flt.add_pattern("*" + ext)
            flt.add_pattern("*" + ext.upper())
        dlg.add_filter(flt)
        path = dlg.get_filename() if dlg.run() == Gtk.ResponseType.ACCEPT else ""
        dlg.destroy()
        return path

    @staticmethod
    def pdf_text(path):
        """Local text of a PDF (pdftotext from poppler-utils); nothing leaves the computer."""
        if not shutil.which("pdftotext"):
            return ""
        try:
            r = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", path, "-"], capture_output=True, timeout=60)
            return r.stdout.decode("utf-8", "replace").strip() if r.returncode == 0 else ""
        except (OSError, subprocess.SubprocessError):
            return ""

    def ai_reply(self, rid, text=None, error="", via=""):
        res = {"text": text, "via": via} if text is not None else {"error": error}
        self.js("window.__appAi&&window.__appAi(" + json.dumps(rid) + "," + json.dumps(res, ensure_ascii=False) + ");")
        return False

    # ---------- Freigabe-Protokoll ----------
    @staticmethod
    def account():
        try:
            import getpass
            import socket
            return (getpass.getuser() + "@" + socket.gethostname())[:120]
        except Exception:
            return ""

    @staticmethod
    def audit_files(folder):
        out = []
        try:
            names = sorted(os.listdir(folder))
        except OSError:
            return out
        for n in names:
            path = os.path.join(folder, n)
            if n.startswith(".") or not n.endswith(".jsonl") or not os.path.isfile(path):
                continue
            try:
                if os.path.getsize(path) <= AUDIT_FILE_LIMIT:
                    out.append({"datei": n, "inhalt": read_text(path)})
            except OSError:
                pass
        return out

    @staticmethod
    def audit_name(name):
        return bool(re.fullmatch(r"[A-Za-z0-9._@-]{1,120}\.jsonl", name)) and ".." not in name

    def audit_append(self, body):
        """Appends one line; never rewrites or shortens a file. The page builds the hash chain."""
        line, name = str(body.get("zeile") or ""), str(body.get("datei") or "")
        if not line or "\n" in line or "\r" in line or len(line) > AUDIT_LINE_LIMIT:
            return
        try:
            if not isinstance(json.loads(line), dict):
                return
        except ValueError:
            return
        targets = []
        if not body.get("nurTeam"):
            if not re.fullmatch(r"\d{4}\.jsonl", name):
                return
            targets.append((os.path.join(self.data_dir, AUDIT_DIR), name, True))
        team = str(body.get("teamDatei") or "")
        if team and self.audit_name(team) and self.team_dir():
            targets.append((os.path.join(self.team_dir(), AUDIT_DIR), team, False))
        for folder, fname, own in targets:
            try:
                os.makedirs(folder, exist_ok=True)
                with open(os.path.join(folder, fname), "a", encoding="utf-8") as fh:
                    fh.write(line + "\n")
            except OSError as err:
                if own:
                    self.toast("Freigabe-Protokoll konnte nicht geschrieben werden: " + str(err)[:100])

    def audit_purge(self, body):
        """Retention: removes a whole year file of the local protocol, only years before the current one."""
        name = str(body.get("datei") or "")
        m = re.fullmatch(r"(\d{4})\.jsonl", name)
        if not m or int(m.group(1)) >= time.localtime().tm_year:
            return
        try:
            os.remove(os.path.join(self.data_dir, AUDIT_DIR, name))
        except OSError:
            pass

    def ai_log(self, entry):
        try:
            with open(os.path.join(self.data_dir, "einstellungen", "ki-protokoll.jsonl"), "a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except OSError:
            pass

    def ai_request(self, body):
        """Checks the rules again (the page might be stale), then sends in a thread. Never logs content."""
        rid, provider = str(body.get("id") or ""), str(body.get("provider") or "")
        prompt, flow_id = str(body.get("prompt") or ""), str(body.get("flowId") or "")
        cfg = self.read_json("einstellungen", "ki-modelle.json")
        if cfg.get("an") is not True:
            return self.ai_reply(rid, error="KI-Schritte sind in den Einstellungen ausgeschaltet.")
        if not prompt.strip() or len(prompt) > AI_PROMPT_LIMIT:
            return self.ai_reply(rid, error="Der Text für die KI ist leer oder zu lang.")
        if provider not in ("anthropic", "lokal"):
            return self.ai_reply(rid, error="Unbekannter Anbieter.")
        if provider == "anthropic" and not self.flow_cloud_ok(flow_id):
            return self.ai_reply(rid, error="Für diesen Ablauf ist Senden an Anthropic nicht freigegeben.")
        # Stufe C: a photo or PDF the person picks right now goes along with the text
        media, b64, ftype = "", "", ""
        if body.get("file") == "pick":
            path = self.ai_pick()
            if not path:
                return self.ai_reply(rid, error="Keine Datei gewählt.")
            ext = os.path.splitext(path)[1].lower()
            media = AI_FILE_TYPES.get(ext, "")
            if not media:
                return self.ai_reply(rid, error="Bitte ein Foto (JPG, PNG, GIF, WEBP) oder ein PDF wählen.")
            try:
                if os.path.getsize(path) > AI_FILE_LIMIT:
                    return self.ai_reply(rid, error="Die Datei ist größer als 20 MB.")
                with open(path, "rb") as fh:
                    raw = fh.read()
            except OSError:
                return self.ai_reply(rid, error="Die Datei ließ sich nicht lesen.")
            ftype = ext[1:]
            if provider == "lokal" and media == "application/pdf":
                text = self.pdf_text(path)
                if not text:
                    return self.ai_reply(rid, error="Aus diesem PDF ließ sich lokal kein Text lesen. Bitte ein Foto davon wählen.")
                prompt += "\n\nInhalt des PDFs:\n" + text[:100000]
            else:
                b64 = GLib.base64_encode(raw)
        if provider == "anthropic":
            if not self.flow_cloud_ok(flow_id):
                return self.ai_reply(rid, error="Für diesen Ablauf ist Senden an Anthropic nicht freigegeben.")
            key = self.secret_get("anthropic")
            if not key:
                return self.ai_reply(rid, error="Kein Anthropic-Schlüssel hinterlegt (Einstellungen > KI-Modelle).")
            model = str((cfg.get("anthropic") or {}).get("modell") or "")
            model = model if model in AI_MODELS else AI_MODELS[0]
            content = prompt
            if b64:
                block = "document" if media == "application/pdf" else "image"
                content = [{"type": block, "source": {"type": "base64", "media_type": media, "data": b64}}, {"type": "text", "text": prompt}]
            payload = {"model": model, "max_tokens": 16000, "messages": [{"role": "user", "content": content}]}
            headers = {"content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}
            if model in AI_FALLBACK_MODELS:
                payload["fallbacks"] = "default"
                headers["anthropic-beta"] = "server-side-fallback-2026-07-01"
            req = urllib.request.Request(ANTHROPIC_URL, data=json.dumps(payload).encode(), headers=headers, method="POST")
            via = f"Anthropic {model}"
        elif provider == "lokal":
            loc = cfg.get("lokal") or {}
            url, model = str(loc.get("adresse") or "http://localhost:11434"), str(loc.get("modell") or "").strip()
            if not LOCAL_AI_RE.match(url):
                return self.ai_reply(rid, error="Lokale Modelle nur über eine Adresse auf diesem Gerät.")
            if not model:
                return self.ai_reply(rid, error="Bitte den Namen des lokalen Modells eintragen.")
            msg = {"role": "user", "content": prompt}
            if b64:
                msg["images"] = [b64]
            payload = {"model": model, "stream": False, "messages": [msg]}
            if body.get("json") is True:
                payload["format"] = "json"
            req = urllib.request.Request(url.rstrip("/") + "/api/chat", data=json.dumps(payload).encode(),
                                         headers={"content-type": "application/json"}, method="POST")
            via = f"lokal {model}"
        else:
            return self.ai_reply(rid, error="Unbekannter Anbieter.")
        started = time.time()

        def work():
            text, err = None, ""
            try:
                # a local model is reached directly, never through a proxy
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if provider == "lokal" else urllib.request.build_opener()
                with opener.open(req, timeout=AI_TIMEOUT) as r:
                    data = json.loads(r.read().decode("utf-8"))
                if provider == "anthropic":
                    if data.get("stop_reason") == "refusal":
                        err = "Das Modell hat die Anfrage abgelehnt."
                    else:
                        text = "".join(b.get("text", "") for b in data.get("content") or [] if b.get("type") == "text").strip()
                        if data.get("stop_reason") == "max_tokens":
                            text += "\n\n" + self.tr("[Antwort gekürzt]", "[Answer cut short]")
                else:
                    text = str((data.get("message") or {}).get("content") or "").strip()
                if text is not None and not text and not err:
                    text, err = None, "Das Modell hat nichts geantwortet."
            except urllib.error.HTTPError as e:
                msg = ""
                try:
                    msg = str((json.loads(e.read().decode("utf-8")).get("error") or {}).get("message") or "")
                except (ValueError, AttributeError, OSError):
                    pass
                err = {401: "Der Schlüssel wurde abgelehnt.", 429: "Zu viele Anfragen. Bitte gleich noch einmal.",
                       404: "Modell oder Adresse nicht gefunden."}.get(e.code, f"Fehler {e.code}") + (f" ({msg[:200]})" if msg else "")
            except (urllib.error.URLError, OSError, ValueError) as e:
                err = "Keine Verbindung" + (" zum lokalen Modell. Läuft Ollama?" if provider == "lokal" else ".") + f" ({str(e)[:120]})"
            entry = {"zeit": datetime.now().isoformat(timespec="seconds"), "anbieter": provider, "modell": model, "ablauf_id": flow_id,
                     "zeichen_gesendet": len(prompt), "datei": ftype, "zeichen_erhalten": len(text or ""), "ergebnis": "ok" if text else "fehler",
                     "dauer_s": round(time.time() - started, 1)}

            def done():
                self.ai_log(entry)
                return self.ai_reply(rid, text, err, via)
            GLib.idle_add(done)
        threading.Thread(target=work, daemon=True).start()

    # ---------- updates: only after the person switched them on; see rosetta_update.py ----------
    def update_locked(self):
        # Richtlinie der IT: /etc/rosetta/richtlinien.json ("Updates": "aus") oder ROSETTA_UPDATES=aus
        return "verwaltung" if rs.ist_aus(rs.richtlinien().get("Updates")) else ""

    # ---------- Firmenkonto (SSO): only after a click; see rosetta_sso.py. Nothing is stored here. ----------
    def sso_state(self):
        pol = rs.richtlinien()
        fixed = None
        if pol.get("SsoAussteller") and pol.get("SsoClientId"):
            fixed = {"aussteller": pol["SsoAussteller"], "clientId": pol["SsoClientId"], "domain": pol.get("SsoDomain", "")}
        return {"gesperrt": "verwaltung" if rs.ist_aus(pol.get("Sso")) else "", "richtlinie": fixed}

    def sso_reply(self, art, **data):
        data["art"] = art
        self.js("window.__appSso&&window.__appSso(" + json.dumps(data, ensure_ascii=False) + ");")
        return False

    def sso_start(self, body):
        self.sso_cancel()
        try:
            cfg = rs.einstellung(rs.richtlinien(), body.get("einstellung"))
            login = rs.Anmeldung(cfg, str(body.get("nonce") or ""), str(body.get("sprache") or "de"))
        except rs.SsoFehler as e:
            return self.sso_reply("anmeldung", status="fehler", fehler=str(e))
        self.sso_login = login

        def work():
            try:
                url = login.vorbereiten()
                GLib.idle_add(lambda: self.sso_open(login, url))
                res = login.warten()
                GLib.idle_add(lambda: self.sso_finish(login, status="ok", **res))
            except rs.SsoFehler as e:
                msg = str(e)
                GLib.idle_add(lambda: self.sso_finish(login, status="fehler", fehler=msg))
        threading.Thread(target=work, daemon=True).start()

    def sso_open(self, login, url):
        if getattr(self, "sso_login", None) is not login:
            return False
        try:
            Gio.AppInfo.launch_default_for_uri(url, None)
            self.sso_reply("anmeldung", status="offen")
        except GLib.Error:
            login.abbrechen()
            self.sso_login = None
            self.sso_reply("anmeldung", status="fehler", fehler="Der Browser ließ sich nicht öffnen.")
        return False

    def sso_finish(self, login, **data):
        # a cancelled or replaced sign-in never reaches the page
        if getattr(self, "sso_login", None) is login:
            self.sso_login = None
            self.sso_reply("anmeldung", **data)
        return False

    def sso_cancel(self):
        login = getattr(self, "sso_login", None)
        self.sso_login = None
        if login:
            login.abbrechen()

    def sso_keys(self, body):
        def work():
            try:
                res = rs.schluessel(rs.einstellung(rs.richtlinien(), body.get("einstellung")))
                GLib.idle_add(lambda: self.sso_reply("schluessel", status="ok", **res))
            except rs.SsoFehler as e:
                msg = str(e)
                GLib.idle_add(lambda: self.sso_reply("schluessel", status="fehler", fehler=msg))
        threading.Thread(target=work, daemon=True).start()

    def update_cfg(self, **changes):
        u = dict(self.config.get("updates") or {})
        u.update(changes)
        self.config["updates"] = u
        save_config(self.config)
        return u

    def update_state(self, **extra):
        u = self.config.get("updates") or {}
        locked = self.update_locked()
        st = {"an": u.get("an") is True and not locked, "gefragt": u.get("gefragt") is True, "gesperrt": locked,
              "letzte": str(u.get("letzte") or "")}
        st.update(extra)
        return st

    def update_reply(self, **extra):
        self.js("window.__appUpdate&&window.__appUpdate(" + json.dumps(self.update_state(**extra), ensure_ascii=False) + ");")
        return False

    def update_set(self, on):
        if self.update_locked():
            return self.update_reply()
        self.update_cfg(an=on, gefragt=True)
        if not on:
            self.update_offer = None
        self.update_reply(**({} if on else {"status": "", "angebot": None}))

    def update_check(self):
        if not ru.UPDATE_KEY or not self.update_state()["an"]:
            return self.update_reply(status="", angebot=None)
        current = ru.version_from_html(os.path.join(APP_DIR, "rosetta.html"))

        def work():
            try:
                offer = ru.check_manifest(ru.fetch_manifest(), ru.UPDATE_KEY, current, "linux")
                err = ""
            except ru.UpdateFehler as e:
                offer, err = None, str(e)

            def done():
                self.update_cfg(letzte=datetime.now().isoformat(timespec="seconds"))
                self.update_offer = offer
                if err:
                    return self.update_reply(status="fehler", fehler=err, angebot=None)
                return self.update_reply(status="neu" if offer else "aktuell", fehler="", angebot=offer)
            GLib.idle_add(done)
        threading.Thread(target=work, daemon=True).start()

    def update_download(self, version):
        offer = getattr(self, "update_offer", None)
        if not offer or offer["version"] != version or not self.update_state()["an"]:
            return self.update_reply(status="fehler", fehler="Bitte erst nach Updates suchen.")
        folder = os.path.join(GLib.get_user_cache_dir(), "rosetta", "update")
        shutil.rmtree(folder, ignore_errors=True)
        os.makedirs(folder, mode=0o700)
        target = os.path.join(folder, offer["datei"])

        def work():
            try:
                ru.download(offer, target, lambda p: GLib.idle_add(lambda: self.update_reply(status="laedt", fortschritt=p)))
                self.update_ready = {"version": version, "pfad": target}
                GLib.idle_add(lambda: self.update_reply(status="geladen", version=version, datei=offer["datei"], sha256=offer["sha256"]))
            except ru.UpdateFehler as e:
                msg = str(e)
                GLib.idle_add(lambda: self.update_reply(status="fehler", fehler=msg))
        threading.Thread(target=work, daemon=True).start()

    def update_apply(self, version):
        ready = getattr(self, "update_ready", None)
        if not ready or ready["version"] != version or not os.path.isfile(ready["pfad"]):
            return self.update_reply(status="fehler", fehler="Die geprüfte Datei fehlt. Bitte noch einmal installieren.")
        path = ready["pfad"]
        # checked once more right before it runs (the file sits in the user's cache folder)
        if ru.sha256_file(path) != (getattr(self, "update_offer", None) or {}).get("sha256"):
            return self.update_reply(status="fehler", fehler="Die Prüfsumme stimmt nicht mehr. Nichts installiert.")
        pkexec, apt = shutil.which("pkexec"), shutil.which("apt-get") or "/usr/bin/apt-get"
        if not (APP_DIR.startswith("/opt/rosetta") and pkexec and os.path.exists(apt)):
            # installed from the ZIP or without a password dialog: hand the checked file to the person
            self.reveal_path(os.path.dirname(path))
            return self.update_reply(status="manuell", fehler=f"Geprüft und gespeichert: {path}. Installieren im Terminal mit: sudo apt install {path}")

        def work():
            try:
                r = subprocess.run([pkexec, apt, "install", "-y", path], capture_output=True, text=True, timeout=900)
                ok = r.returncode == 0
                err = "" if ok else ("Abgebrochen." if r.returncode in (126, 127) else (r.stderr or r.stdout or "")[-300:])
            except (OSError, subprocess.SubprocessError) as e:
                ok, err = False, str(e)[:200]

            def done():
                if not ok:
                    return self.update_reply(status="fehler", fehler="Installation nicht abgeschlossen. " + err)
                subprocess.Popen([shutil.which("rosetta") or "/usr/bin/rosetta"], start_new_session=True)
                Gtk.main_quit()
                return False
            GLib.idle_add(done)
        threading.Thread(target=work, daemon=True).start()

    # ---------- Rosetta-Chat: the page runs the loop; the host sends to the model and acts in tabs ----------
    def tab_reply(self, rid, res):
        self.js("window.__appTab&&window.__appTab(" + json.dumps(rid) + "," + json.dumps(res, ensure_ascii=False) + ");")
        return False

    def chat_tab_open(self, body):
        rid, url = str(body.get("id") or ""), str(body.get("url") or "")
        if urlsplit(url).scheme.lower() not in ("http", "https"):
            return self.tab_reply(rid, {"error": "Nur http- und https-Adressen."})
        host = urlsplit(url).netloc.lower()
        for page in self.web_tabs():
            if page.site == host:
                page.view.load_uri(url)
                return self.tab_reply(rid, {"tab": page.tab_id})
        self.add_tab(url=url, title=host)
        self.tabs.set_current_page(0)   # Rosetta (and the chat) stays in front
        return self.tab_reply(rid, {"tab": self.web_tabs()[-1].tab_id})

    def tab_run(self, body):
        """Runs the page's tab script in one tab (read, click, type) and hands back its JSON text."""
        rid, code = str(body.get("id") or ""), str(body.get("code") or "")
        page = next((p for p in self.web_tabs() if p.tab_id == body.get("tab")), None)
        if page is None:
            return self.tab_reply(rid, {"error": "Diesen Tab gibt es nicht (mehr). tabs_auflisten zeigt die offenen Tabs."})
        if len(code) > 200000:
            return self.tab_reply(rid, {"error": "Zu lang."})

        def done(view, res):
            try:
                if hasattr(view, "evaluate_javascript_finish"):
                    val = view.evaluate_javascript_finish(res)
                else:
                    val = view.run_javascript_finish(res).get_js_value()
                self.tab_reply(rid, {"result": val.to_string()})
            except GLib.Error as e:
                self.tab_reply(rid, {"error": "Die Seite hat die Aktion nicht zugelassen (" + str(e.message)[:120] + ")."})
        if hasattr(page.view, "evaluate_javascript"):
            page.view.evaluate_javascript(code, -1, None, None, None, done)
        else:
            page.view.run_javascript(code, None, done)
        return False

    def chat_reply(self, rid, data=None, error=""):
        res = {"data": data} if data is not None else {"error": error}
        self.js("window.__appChat&&window.__appChat(" + json.dumps(rid) + "," + json.dumps(res, ensure_ascii=False) + ");")
        return False

    def chat_request(self, body):
        """One model turn for the chat. Checks the rules again; never logs content."""
        rid, provider, inner = str(body.get("id") or ""), str(body.get("provider") or ""), body.get("body") or {}
        cfg = self.read_json("einstellungen", "ki-modelle.json")
        if cfg.get("an") is not True:
            return self.chat_reply(rid, error="KI ist in den Einstellungen ausgeschaltet.")
        if not isinstance(inner, dict) or not isinstance(inner.get("messages"), list):
            return self.chat_reply(rid, error="Ungültige Anfrage.")
        size = len(json.dumps(inner))
        if size > 3 * AI_PROMPT_LIMIT:
            return self.chat_reply(rid, error="Das Gespräch ist zu lang. Bitte mit „Neu“ beginnen.")
        if provider == "anthropic":
            if (cfg.get("chat") or {}).get("anthropic") is not True:
                return self.chat_reply(rid, error="Senden an Anthropic ist für den Chat nicht freigegeben.")
            key = self.secret_get("anthropic")
            if not key:
                return self.chat_reply(rid, error="Kein Anthropic-Schlüssel hinterlegt (Einstellungen > KI-Modelle).")
            model = str((cfg.get("anthropic") or {}).get("modell") or "")
            model = model if model in AI_MODELS else AI_MODELS[0]
            payload = {"model": model, "max_tokens": 16000, "messages": inner["messages"]}
            for k in ("system", "tools"):
                if k in inner:
                    payload[k] = inner[k]
            headers = {"content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}
            if model in AI_FALLBACK_MODELS:
                payload["fallbacks"] = "default"
                headers["anthropic-beta"] = "server-side-fallback-2026-07-01"
            req = urllib.request.Request(ANTHROPIC_URL, data=json.dumps(payload).encode(), headers=headers, method="POST")
        elif provider == "lokal":
            loc = cfg.get("lokal") or {}
            url, model = str(loc.get("adresse") or "http://localhost:11434"), str(loc.get("modell") or "").strip()
            if not LOCAL_AI_RE.match(url):
                return self.chat_reply(rid, error="Lokale Modelle nur über eine Adresse auf diesem Gerät.")
            if not model:
                return self.chat_reply(rid, error="Bitte den Namen des lokalen Modells eintragen.")
            payload = {"model": model, "stream": False, "messages": inner["messages"]}
            if isinstance(inner.get("tools"), list):
                payload["tools"] = inner["tools"]
            req = urllib.request.Request(url.rstrip("/") + "/api/chat", data=json.dumps(payload).encode(),
                                         headers={"content-type": "application/json"}, method="POST")
        else:
            return self.chat_reply(rid, error="Unbekannter Anbieter.")
        started = time.time()

        def work():
            data, err = None, ""
            try:
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if provider == "lokal" else urllib.request.build_opener()
                with opener.open(req, timeout=AI_TIMEOUT) as r:
                    data = json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                msg = ""
                try:
                    msg = str((json.loads(e.read().decode("utf-8")).get("error") or {}).get("message") or "")
                except (ValueError, AttributeError, OSError):
                    pass
                err = {401: "Der Schlüssel wurde abgelehnt.", 429: "Zu viele Anfragen. Bitte gleich noch einmal.",
                       404: "Modell oder Adresse nicht gefunden."}.get(e.code, f"Fehler {e.code}") + (f" ({msg[:200]})" if msg else "")
                if provider == "lokal" and e.code == 400 and "tools" in msg:
                    err = "Dieses lokale Modell kann keine Werkzeuge nutzen. Bitte ein Modell mit Werkzeugen wählen, z. B. qwen3 oder llama3.1."
            except (urllib.error.URLError, OSError, ValueError) as e:
                err = "Keine Verbindung" + (" zum lokalen Modell. Läuft Ollama?" if provider == "lokal" else ".") + f" ({str(e)[:120]})"
            got = len(json.dumps(data)) if data is not None else 0
            entry = {"zeit": datetime.now().isoformat(timespec="seconds"), "art": "chat", "anbieter": provider, "modell": model,
                     "zeichen_gesendet": size, "zeichen_erhalten": got, "ergebnis": "ok" if data is not None else "fehler",
                     "dauer_s": round(time.time() - started, 1)}

            def done():
                self.ai_log(entry)
                return self.chat_reply(rid, data, err)
            GLib.idle_add(done)
        threading.Thread(target=work, daemon=True).start()

    # ---------- attachments ----------
    def attach_dir(self):
        d = os.path.join(self.data_dir, "anhaenge")
        os.makedirs(d, exist_ok=True)
        return d

    @staticmethod
    def clean_name(name):
        name = os.path.basename(str(name)).replace("\x00", "")
        base, ext = os.path.splitext(name)
        base = re.sub(r"[^\w .-]+", "_", base, flags=re.UNICODE).strip(" .") or "datei"
        ext = re.sub(r"[^\w]+", "", ext[1:])[:12]
        return (base[:80] + ("." + ext.lower() if ext else ""))

    def store_attachment(self, name, data=None, source=None):
        clean = self.clean_name(name)
        stamp = format(int(time.time() * 1000), "x")[-7:]
        datei, n = f"{stamp}-{clean}", 1
        while os.path.exists(os.path.join(self.attach_dir(), datei)):
            datei, n = f"{stamp}{n}-{clean}", n + 1
        path = os.path.join(self.attach_dir(), datei)
        if source:
            shutil.copyfile(source, path)
        else:
            with open(path, "wb") as fh:
                fh.write(data)
        return {"name": os.path.basename(str(name))[:120], "datei": datei, "groesse": os.path.getsize(path)}

    def attached(self, rid, items, error=""):
        self.js("window.__appAttached&&window.__appAttached(" + json.dumps(rid) + "," + json.dumps(items, ensure_ascii=False)
                + "," + json.dumps(error) + ");")

    def attach_pick(self, rid):
        dlg = Gtk.FileChooserDialog(title=self.tr("Datei anhängen", "Attach a file"), transient_for=self.window, action=Gtk.FileChooserAction.OPEN)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Anhängen", "Attach"), Gtk.ResponseType.ACCEPT)
        dlg.set_select_multiple(True)
        items, error = [], ""
        if dlg.run() == Gtk.ResponseType.ACCEPT:
            for path in dlg.get_filenames():
                try:
                    if os.path.getsize(path) > ATTACH_LIMIT:
                        error = f"„{os.path.basename(path)}“ ist größer als 50 MB."
                        continue
                    items.append(self.store_attachment(os.path.basename(path), source=path))
                except OSError:
                    error = f"„{os.path.basename(path)}“ ließ sich nicht kopieren."
        dlg.destroy()
        self.attached(rid, items, error)

    def attach_data(self, body):
        rid = str(body.get("id") or "")
        try:
            data = GLib.base64_decode(str(body.get("base64") or ""))
            if len(data) > ATTACH_LIMIT:
                self.attached(rid, [], "Die Datei ist größer als 50 MB.")
                return
            self.attached(rid, [self.store_attachment(str(body.get("name") or "datei"), data=data)])
        except (OSError, GLib.Error):
            self.attached(rid, [], "Die Datei ließ sich nicht speichern.")

    def attachment_path(self, datei):
        if not datei or "/" in datei or "\\" in datei or datei.startswith(".") or "\x00" in datei:
            return None
        p = os.path.join(self.data_dir, "anhaenge", datei)
        return p if os.path.isfile(p) else None

    def open_attachment(self, datei):
        p = self.attachment_path(datei)
        if not p:
            self.toast("Diese Datei fehlt im Ordner „anhaenge“.")
            return
        if datei.rsplit(".", 1)[-1].lower() in RISKY:
            self.reveal("anhaenge")
            self.toast("Programme und Skripte öffnet Rosetta nicht direkt. Der Ordner ist offen.")
            return
        try:
            Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(p, None), None)
        except GLib.Error:
            self.toast("Kein Programm für diese Datei gefunden.")

    def remove_attachment(self, datei):
        p = self.attachment_path(datei)
        if p:
            try:
                os.remove(p)
            except OSError:
                pass

    # ---------- file dialogs ----------
    def download(self, body):
        name = str(body.get("name") or "export.txt")
        if "base64" in body:
            data = GLib.base64_decode(str(body.get("base64") or ""))
        else:
            data = str(body.get("text", "")).encode("utf-8")
        dlg = Gtk.FileChooserDialog(title=self.tr("Speichern unter", "Save as"), transient_for=self.window, action=Gtk.FileChooserAction.SAVE)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Speichern", "Save"), Gtk.ResponseType.ACCEPT)
        dlg.set_do_overwrite_confirmation(True)
        dlg.set_current_folder(os.path.join(self.data_dir, "export"))
        dlg.set_current_name(os.path.basename(name))
        if dlg.run() == Gtk.ResponseType.ACCEPT:
            try:
                with open(dlg.get_filename(), "wb") as fh:
                    fh.write(data)
            except OSError:
                self.toast("Speichern hat nicht geklappt.")
        dlg.destroy()

    def pick(self, body):
        field = str(body.get("id") or "")
        dlg = Gtk.FileChooserDialog(title=self.tr("Datei wählen", "Choose a file"), transient_for=self.window, action=Gtk.FileChooserAction.OPEN)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Öffnen", "Open"), Gtk.ResponseType.ACCEPT)
        dlg.set_select_multiple(bool(body.get("multiple")))
        if dlg.run() == Gtk.ResponseType.ACCEPT:
            files = []
            for path in dlg.get_filenames():
                try:
                    files.append({"name": os.path.basename(path), "text": read_text(path)})
                except OSError:
                    pass
            self.js("window.__appPicked&&window.__appPicked(" + json.dumps(field) + "," + json.dumps(files, ensure_ascii=False) + ");")
        dlg.destroy()

    def purge_archive(self, days):
        """Storage limitation: removes archived files older than the chosen number of days (negative: all)."""
        folder = os.path.join(self.data_dir, "archiv")
        cutoff = datetime.now() - timedelta(days=max(days, 0))
        removed = 0
        for name in os.listdir(folder):
            path = os.path.join(folder, name)
            if not os.path.isfile(path) or name.startswith(".") or name.rsplit(".", 1)[-1].lower() not in allowed_extensions("archiv"):
                continue
            old = days < 0
            if not old:
                try:
                    old = datetime.strptime(name[:10], "%Y-%m-%d") < cutoff
                except ValueError:
                    old = False
            if old:
                try:
                    os.remove(path)
                    removed += 1
                except OSError:
                    pass
        if days < 0 or removed:
            self.toast("Das Archiv ist bereits leer." if removed == 0 else f"{removed} Datei(en) aus dem Archiv gelöscht.")

    # ---------- menu ----------
    def build_header(self):
        bar = Gtk.HeaderBar(title="Rosetta", show_close_button=True)
        menu = Gtk.Menu()

        def entry(de, en, handler):
            item = Gtk.MenuItem()
            self.loc(None, item.set_label, de, en)
            item.connect("activate", handler)
            menu.append(item)

        entry("Datenordner im Dateimanager zeigen", "Show data folder in file manager", lambda *_: self.reveal(""))
        entry("Archiv öffnen", "Open archive", lambda *_: self.reveal("archiv"))
        entry("Datenordner wählen …", "Choose data folder …", self.choose_data_dir)
        menu.append(Gtk.SeparatorMenuItem())
        entry("Neu einlesen (Strg+R)", "Reload (Ctrl+R)", lambda *_: self.load_page())
        menu.append(Gtk.SeparatorMenuItem())
        entry("Rosetta entfernen …", "Remove Rosetta …", self.uninstall)
        menu.show_all()
        button = Gtk.MenuButton(popup=menu)
        button.add(Gtk.Image.new_from_icon_name("open-menu-symbolic", Gtk.IconSize.BUTTON))
        self.loc(None, button.set_tooltip_text, "Menü", "Menu")
        bar.pack_end(button)
        bar.pack_end(self.build_layout_buttons())
        self.fit_button = Gtk.ToggleButton(active=self.config.get("einpassen", True) is not False, no_show_all=True)
        self.loc(None, self.fit_button.set_label, "Ganze Seiten", "Whole pages")
        self.loc(None, self.fit_button.set_tooltip_text, "Jedes Feld zeigt die ganze Seite, verkleinert wie im großen Fenster",
                 "Each pane shows the whole page, scaled down as in the full window")
        self.fit_button.connect("toggled", lambda b: self.panes.set_fit(b.get_active()) if getattr(self, "panes", None) and not self.panes.busy else None)
        bar.pack_end(self.fit_button)
        return bar

    def reveal(self, folder):
        target = os.path.join(self.data_dir, folder) if folder else self.data_dir
        try:
            Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(target, None), None)
        except GLib.Error:
            self.toast("Kein Dateimanager gefunden.")

    def reveal_path(self, path):
        try:
            Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(path, None), None)
        except GLib.Error:
            pass

    def choose_data_dir(self, *_):
        dlg = Gtk.FileChooserDialog(title=self.tr("Datenordner für Rosetta wählen", "Choose the data folder for Rosetta"), transient_for=self.window,
                                    action=Gtk.FileChooserAction.SELECT_FOLDER)
        dlg.add_buttons(self.tr("Abbrechen", "Cancel"), Gtk.ResponseType.CANCEL, self.tr("Wählen", "Choose"), Gtk.ResponseType.ACCEPT)
        dlg.set_current_folder(self.data_dir)
        if dlg.run() == Gtk.ResponseType.ACCEPT:
            self.data_dir = dlg.get_filename()
            self.config["datenordner"] = self.data_dir
            save_config(self.config)
            self.ensure_folders()
            self.load_page()
        dlg.destroy()

    def uninstall(self, *_):
        script = os.path.join(APP_DIR, "deinstallieren.py")
        if not os.access(APP_DIR, os.W_OK):
            msg = Gtk.MessageDialog(transient_for=self.window, modal=True, message_type=Gtk.MessageType.INFO,
                                    buttons=Gtk.ButtonsType.OK, text=self.tr("Rosetta entfernen", "Remove Rosetta"))
            msg.format_secondary_text(self.tr(
                "Rosetta wurde als Programmpaket installiert. Entfernen geht über die Software-Verwaltung "
                "oder im Terminal mit: sudo apt remove rosetta\n\nDeine Daten in Dokumente/Rosetta bleiben erhalten.",
                "Rosetta was installed as a package. Remove it in your software manager "
                "or in the terminal with: sudo apt remove rosetta\n\nYour data in Documents/Rosetta stays."))
            msg.run()
            msg.destroy()
            return
        if os.path.exists(script):
            GLib.spawn_async([sys.executable, script], flags=GLib.SpawnFlags.DEFAULT)

    def on_key(self, _w, event):
        ctrl = event.state & Gdk.ModifierType.CONTROL_MASK
        name = Gdk.keyval_name(event.keyval)
        if ctrl and name in ("1", "2", "4"):
            self.panes.set_layout(int(name))
            return True
        if ctrl and name in ("w", "W") and self.tabs.get_current_page() > 0:
            self.close_tab(self.tabs.get_nth_page(self.tabs.get_current_page()))
            return True
        if ctrl and name in ("Tab", "ISO_Left_Tab") and self.tabs.get_n_pages() > 1:
            step = -1 if event.state & Gdk.ModifierType.SHIFT_MASK or name == "ISO_Left_Tab" else 1
            self.tabs.set_current_page((self.tabs.get_current_page() + step) % self.tabs.get_n_pages())
            return True
        if ctrl and name in ("r", "R") and self.tabs.get_current_page() > 0:
            self.tabs.get_nth_page(self.tabs.get_current_page()).view.reload()
            return True
        if ctrl and Gdk.keyval_name(event.keyval) in ("r", "R"):
            self.load_page()
            return True
        if ctrl and Gdk.keyval_name(event.keyval) in ("q", "Q"):
            Gtk.main_quit()
            return True
        return False


def main():
    GLib.set_prgname("rosetta")
    GLib.set_application_name("Rosetta")
    RosettaApp()
    Gtk.main()


if __name__ == "__main__":
    main()
