#!/usr/bin/env python3
"""Leitet alle Icon-Größen aus dem freigestellten Rosetta-Logo ab.

Quelle:  icons/quelle/rosetta-symbol.png        (Stein, transparent, quadratisch)
         icons/quelle/rosetta-symbol-klein.png  (vereinfachte Form für 16/24 px)
Ergebnis: icons/rosetta.png (256), icons/rosetta-512.png, icons/rosetta-1024.png,
          icons/rosetta.ico (16–256), app/AppIcon.icns (macOS), icons/favicon-*.png,
          icons/apple-touch-icon.png
Aufruf:  python3 icons/erzeugen.py
"""
import io, os, struct
from PIL import Image, ImageFilter

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
GROSS = Image.open(os.path.join(HIER, "quelle", "rosetta-symbol.png")).convert("RGBA")
KLEIN = Image.open(os.path.join(HIER, "quelle", "rosetta-symbol-klein.png")).convert("RGBA")


def stein(size, rand=0.0):
    """Stein auf transparentem Quadrat; unter 32 px die vereinfachte Form."""
    src = KLEIN if size < 32 else GROSS
    inner = max(1, round(size * (1 - 2 * rand)))
    im = src.resize((inner, inner), Image.LANCZOS)
    if size >= 48:
        im = im.filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=1))
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    c.alpha_composite(im, ((size - inner) // 2, (size - inner) // 2))
    return c


def mac(size):
    """macOS-Raster: Inhalt ca. 80 % mit weichem Schatten (wie Systemsymbole)."""
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = round(size * 0.80)
    st = stein(inner)
    sh = Image.new("RGBA", st.size, (0, 0, 0, 0))
    sh.putalpha(st.split()[3].point(lambda a: a * 0.45))
    sh = sh.filter(ImageFilter.GaussianBlur(max(1, size / 90)))
    o = (size - inner) // 2
    c.alpha_composite(sh, (o, o + max(1, size // 64)))
    c.alpha_composite(st, (o, o))
    return c


def dib_bytes(im):
    """Klassischer 32-Bit-Eintrag (BMP) für ICO, verträgt jedes Windows/.NET."""
    w, h = im.size
    hdr = struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, 0, 0, 0, 0, 0)
    px = im.convert("RGBA").transpose(Image.FLIP_TOP_BOTTOM).tobytes("raw", "BGRA")
    row = ((w + 31) // 32) * 4
    return hdr + px + b"\0" * (row * h)


def png_bytes(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return b.getvalue()


def main():
    out = lambda *p: os.path.join(HIER, *p)
    stein(256).save(out("rosetta.png"), optimize=True)
    stein(512).save(out("rosetta-512.png"), optimize=True)
    stein(1024).save(out("rosetta-1024.png"), optimize=True)
    stein(128).save(out("rosetta-128.png"), optimize=True)
    for s in (16, 32, 48, 192):
        stein(s).save(out(f"favicon-{s}.png"), optimize=True)
    # Apple-Touch-Icon braucht einen vollen Hintergrund
    t = Image.new("RGBA", (180, 180), (17, 20, 25, 255)); t.alpha_composite(stein(180, 0.08)); t.convert("RGB").save(out("apple-touch-icon.png"), optimize=True)
    # Windows-ICO mit allen Größen (PNG-komprimiert ab 256)
    sizes = [16, 24, 32, 48, 64, 128, 256]
    entries = [png_bytes(stein(s)) if s >= 256 else dib_bytes(stein(s)) for s in sizes]
    head = struct.pack("<HHH", 0, 1, len(sizes)); off = 6 + 16 * len(sizes); dir_ = b""
    for s, data in zip(sizes, entries):
        dir_ += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(data), off); off += len(data)
    with open(out("rosetta.ico"), "wb") as f:
        f.write(head + dir_ + b"".join(entries))
    fav = [16, 32, 48]; fe = [dib_bytes(stein(x)) for x in fav]; off = 6 + 16 * len(fav); d2 = b""
    for x, data in zip(fav, fe):
        d2 += struct.pack("<BBBBHHII", x, x, 0, 0, 1, 32, len(data), off); off += len(data)
    with open(out("favicon.ico"), "wb") as f:
        f.write(struct.pack("<HHH", 0, 1, len(fav)) + d2 + b"".join(fe))
    # macOS-ICNS (PNG-Einträge, ab macOS 10.7)
    types = [("icp4", 16), ("icp5", 32), ("icp6", 64), ("ic07", 128), ("ic08", 256), ("ic09", 512), ("ic10", 1024),
             ("ic11", 32), ("ic12", 64), ("ic13", 256), ("ic14", 512)]
    body = b""
    for t_, s in types:
        d = png_bytes(mac(s)); body += t_.encode() + struct.pack(">I", len(d) + 8) + d
    with open(os.path.join(REPO, "app", "AppIcon.icns"), "wb") as f:
        f.write(b"icns" + struct.pack(">I", len(body) + 8) + body)
    print("Icons erzeugt.")


if __name__ == "__main__":
    main()
