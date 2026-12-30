#!/usr/bin/env python3
"""
Website Monitor v6.2 — o singură sursă pentru toate iconițele și logo-urile.
Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)

De ce un script și nu fișiere desenate de mână: pachetul grafic venit din afară avea PNG-uri
copiate unul peste altul (online.png era identic cu offline.png, telegram.png cu timer.png) și
toate iconițele erau verzi, inclusiv „offline” și „warning”. Un roșu care e verde minte.
Aici fiecare iconiță e definită o dată, iar din definiția aia ies trei lucruri care nu mai pot
diverge între ele:

  assets/brand/icons/<nume>.svg   colorat semantic, pentru web, documentație, social
  assets/brand/icons/<nume>.png   128 px, randat din SVG-ul de mai sus (nu copiat)
  src/ui/Icons.html               sprite <symbol> cu currentColor, pentru panou
  src/62_EmailAssets.gs (logo)    monograma la 96 px, base64, pentru e-mail (Gmail nu afișează SVG)

Rulare: python3 tools/build-brand.py      (cere: pip install cairosvg)
"""
import base64
import io
import pathlib
import re

import cairosvg

ROOT = pathlib.Path(__file__).resolve().parent.parent
BRAND = ROOT / "assets" / "brand"
ICONS = BRAND / "icons"

EMERALD, SKY, AMBER, RED = "#10B981", "#38BDF8", "#F59E0B", "#EF4444"

# Grosimea și capetele liniei sunt ale pachetului original: 3.5 px pe 64, rotunjite.
# Culoarea e a sensului, nu a decorului: roșu doar unde ceva e picat, chihlimbar doar la avertisment.
ICON_DEFS = {
    "online":    (EMERALD, '<circle cx="32" cy="32" r="22"/><path d="m20 32 8 8 17-18"/>'),
    "offline":   (RED,     '<circle cx="32" cy="32" r="22"/><path d="m23 23 18 18m0-18L23 41"/>'),
    "warning":   (AMBER,   '<path d="M32 8 58 54H6Z"/><path d="M32 24v14m0 7v1"/>'),
    "shield":    (EMERALD, '<path d="M32 6 54 15v17c0 14-9 23-22 30C19 55 10 46 10 32V15Z"/><path d="m21 32 8 8 15-17"/>'),
    "latency":   (SKY,     '<path d="M6 35h12l8-18 12 34 8-16h10"/>'),
    "timer":     (EMERALD, '<circle cx="32" cy="35" r="22"/><path d="M32 13V6m-8 0h16m-8 16v14l10 6"/>'),
    "bell":      (EMERALD, '<path d="M14 45h36l-5-7V27a13 13 0 0 0-26 0v11Z"/><path d="M26 52a7 7 0 0 0 12 0"/>'),
    "telegram":  (SKY,     '<path d="m7 29 49-20-13 47-14-15-9 9 2-17Z"/><path d="m22 33 34-24"/>'),
    "sheets":    (EMERALD, '<path d="M15 7h25l12 12v39H15Z"/><path d="M40 7v13h12M15 29h37M15 41h37M28 29v29M41 29v29"/>'),
    "json":      (SKY,     '<path d="M24 10c-9 0-9 7-9 13v5c0 5-3 7-8 7 5 0 8 2 8 7v5c0 6 0 13 9 13m16-50c9 0 9 7 9 13v5c0 5 3 7 8 7-5 0-8 2-8 7v5c0 6 0 13-9 13"/>'),
    # Numele vechi „body-guard” ascundea un document cu rânduri. Acum îi spunem pe nume.
    "document":  (EMERALD, '<rect x="10" y="9" width="44" height="46" rx="5"/><path d="M18 22h28M18 32h20M18 42h24"/>'),
    # Noi în v6.1, desenate pe aceeași grilă de 64 și aceeași linie de 3.5:
    "mail":      (EMERALD, '<rect x="7" y="14" width="50" height="36" rx="5"/><path d="m9 18 23 18 23-18"/>'),
    "calendar":  (EMERALD, '<rect x="8" y="12" width="48" height="44" rx="6"/><path d="M8 26h48M21 6v12M43 6v12"/><path d="m24 42 6 6 11-12"/>'),
    "webhook":   (SKY,     '<circle cx="18" cy="46" r="7"/><circle cx="46" cy="46" r="7"/><circle cx="32" cy="18" r="7"/><path d="M28 24 21 39m15-15 7 15M25 46h14"/>'),
    "pulse":     (EMERALD, '<path d="M4 34h12l5-10 7 22 8-30 6 18h18"/>'),
    # Balon de chat generic pentru canalul Discord. Nu sigla lor: e marca lor înregistrată.
    "chat":      (SKY,     '<path d="M10 14h44a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H30l-12 10v-10h-8a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z"/><path d="M24 30h1m14 0h1"/>'),
    # Pași numerotați pe grupele din Setări nu au nevoie de iconiță; pentru navigare folosim săgeata.
    "arrow":     (EMERALD, '<path d="M14 32h36m-14-14 14 14-14 14"/>'),
    "settings":  (EMERALD, '<circle cx="32" cy="32" r="8"/><path d="M32 6v8m0 36v8M6 32h8m36 0h8M13.6 13.6l5.7 5.7m25.4 25.4 5.7 5.7m0-36.8-5.7 5.7M19.3 44.7l-5.7 5.7"/>'),
}
# Păstrat ca alias pentru cine are deja linkuri spre body-guard.svg din pachetul vechi.
ALIASES = {"body-guard": "document"}

WRAP = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="none" stroke="{c}" '
        'stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">{body}</g></svg>')

MONOGRAM = (BRAND / "logo-monogram.svg").read_text(encoding="utf8")


def write_icons():
    ICONS.mkdir(parents=True, exist_ok=True)
    for old in ICONS.glob("*"):
        old.unlink()
    for name, (color, body) in ICON_DEFS.items():
        svg = WRAP.format(c=color, body=body)
        (ICONS / f"{name}.svg").write_text(svg, encoding="utf8")
        cairosvg.svg2png(bytestring=svg.encode(), write_to=str(ICONS / f"{name}.png"), output_width=128, output_height=128)
    for alias, target in ALIASES.items():
        (ICONS / f"{alias}.svg").write_text((ICONS / f"{target}.svg").read_text(encoding="utf8"), encoding="utf8")
        (ICONS / f"{alias}.png").write_bytes((ICONS / f"{target}.png").read_bytes())


def write_sprite():
    # currentColor: în panou culoarea vine din CSS (badge roșu → iconiță roșie), nu din fișier.
    symbols = "\n".join(
        f'    <symbol id="i-{n}" viewBox="0 0 64 64"><g fill="none" stroke="currentColor" stroke-width="4" '
        f'stroke-linecap="round" stroke-linejoin="round">{b}</g></symbol>'
        for n, (_, b) in ICON_DEFS.items()
    )
    # Monograma intră și ea în sprite, cu culorile legate de tokenii temei (light/dark).
    mono_body = re.search(r"<svg[^>]*>(.*)</svg>", MONOGRAM, re.S).group(1)
    # var() în style e sigur în orice browser; în atribute de prezentare depinde de motor. De aici style="…".
    mono_body = (mono_body.replace('fill="#0B0E14" stroke="#242E42"',
                                   'style="fill:var(--brand-tile,#0B0E14);stroke:var(--brand-tile-edge,#242E42)"')
                 .replace('stroke="#10B981"', 'style="stroke:var(--color-accent,#10B981)"'))
    if mono_body.count("style=") != 3:
        raise SystemExit("logo-monogram.svg s-a schimbat: actualizează legarea culorilor din write_sprite()")
    html = (
        "<!-- ui/Icons — generat de tools/build-brand.py. Nu edita de mână: editează ICON_DEFS acolo.\n"
        "     Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com) -->\n"
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">\n'
        f'    <symbol id="i-brand" viewBox="0 0 512 512">{mono_body}</symbol>\n'
        f"{symbols}\n"
        "</svg>\n"
    )
    (ROOT / "src" / "ui" / "Icons.html").write_text(html, encoding="utf8")


def write_logos():
    cairosvg.svg2png(bytestring=MONOGRAM.encode(), write_to=str(BRAND / "logo-monogram.png"), output_width=260, output_height=260)
    for size in (192, 512):
        cairosvg.svg2png(bytestring=MONOGRAM.encode(), write_to=str(BRAND / f"favicon-{size}.png"), output_width=size, output_height=size)
    horiz = (BRAND / "logo-horizontal.svg").read_text(encoding="utf8")
    cairosvg.svg2png(bytestring=horiz.encode(), write_to=str(BRAND / "logo-horizontal.png"), output_width=1500, output_height=300)


def write_mail_logo():
    buf = io.BytesIO()
    cairosvg.svg2png(bytestring=MONOGRAM.encode(), write_to=buf, output_width=96, output_height=96)
    b64 = base64.b64encode(buf.getvalue()).decode()
    path = ROOT / "src" / "62_EmailAssets.gs"
    src = path.read_text(encoding="utf8")
    new, n = re.subn(r'(\n  logo: ")[A-Za-z0-9+/=]+(")', lambda m: m.group(1) + b64 + m.group(2), src, count=1)
    if n != 1:
        raise SystemExit("62_EmailAssets.gs: nu găsesc cheia logo")
    path.write_text(new, encoding="utf8")


if __name__ == "__main__":
    write_icons()
    write_sprite()
    write_logos()
    write_mail_logo()
    print(f"ok: {len(ICON_DEFS)} iconițe (+{len(ALIASES)} alias), sprite, logo-uri, logo e-mail")
