#!/usr/bin/env python3
"""
Website Monitor — construiește foaia de calcul cu tot proiectul: instrucțiuni, setări, cod, panou, audit.
Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro

Un rând de fișier = un rând de foaie, în coloana A, ca text pur. Nicio celulă nu devine formulă,
chiar dacă linia de cod începe cu „=”. Rulare: python3 tools/build-xlsx.py
"""
import os
import re
import sys
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = re.search(r'const APP_VERSION = "([^"]+)"', open(os.path.join(ROOT, "src/00_Config.gs"), encoding="utf-8").read()).group(1)
OUT = os.path.join(ROOT, f"Website-Monitor-v{VERSION}.xlsx")

ARIAL = Font(name="Arial", size=10)
ARIAL_B = Font(name="Arial", size=10, bold=True, color="FFFFFF")
MONO = Font(name="Consolas", size=10)
HEAD_FILL = PatternFill("solid", fgColor="0F172A")


def lines(rel):
    text = open(os.path.join(ROOT, rel), encoding="utf-8").read()
    out = text.split("\n")
    if out and out[-1] == "":
        out.pop()
    return out


def text_sheet(wb, title, rows, font, width):
    ws = wb.create_sheet(title)
    for i, line in enumerate(rows, start=1):
        if len(line) > 32767:
            sys.exit(f"{title}: rândul {i} are {len(line)} caractere, peste limita unei celule")
        c = ws.cell(row=i, column=1)
        c.value = line
        c.data_type = "s"          # text, niciodată formulă
        c.font = font
    ws.column_dimensions["A"].width = width
    return ws


def table_sheet(wb, title, header, rows, widths):
    ws = wb.create_sheet(title)
    ws.append(header)
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.font = ARIAL_B
        c.fill = HEAD_FILL
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = ARIAL
            c.alignment = Alignment(wrap_text=True, vertical="top")
            if isinstance(c.value, str) and c.value.startswith("="):
                c.data_type = "s"
    for col, w in widths.items():
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "A2"
    return ws


wb = openpyxl.Workbook()
wb.remove(wb.active)
text_sheet(wb, "Instrucțiuni", lines("README.md"), ARIAL, 140)
table_sheet(wb, "Setări", ["Setare", "Valoare", "Explicație"], [
    ["Site de monitorizat", "z3r0.go.ro", "Domeniu sau adresă întreagă; merge și doar domeniul (se pune https:// în față). Se schimbă din panou."],
    ["Email pentru alerte", "owner@example.com", "Notificări pe email: pornite"],
    ["Calendar", "primary", "Notificări în Calendar: pornite, calendarul implicit al contului"],
    ["Interval de verificare (minute)", 10, "Din setările rapide: 1, 5 sau 10. Cheia MONITOR_INTERVAL_MINUTES."],
    ["Timeout de fetch (secunde)", 10, "Din setările rapide: 1–30. Cheia FETCH_TIMEOUT_SECONDS. Un site deja picat primește cel mult 10 s."],
    ["Reîncercări de confirmare", 2, "Din setările rapide: 0–5. Cheia CONFIRMATION_RETRIES. Cu 2, alerta pleacă după al 3-lea eșec la rând (cam 20 de minute la intervalul de 10)."],
    ["Plafon zilnic", "76 min din 90", "Bugetul de lucru la 10 minute (44 la 1 minut, 72 la 5). Scriptul nu trece de el, oricâte site-uri ar tăcea."],
    ["Fus orar", "Europe/Bucharest", "Ora României"],
    ["Limbă", "română", "Limba panoului, emailurilor și evenimentelor din Calendar"],
    ["Discord", "oprit", "Nu se folosește deocamdată"],
    ["Telegram", "oprit", "Nu se folosește deocamdată"],
    ["Webhook", "oprit", "Nu se folosește deocamdată"],
    ["Versiune", VERSION, "Versiunea codului din foile „Script complet”, „Index complet” și „Settings complet”. Apare doar în panou, niciodată în mesajele trimise."],
], {"A": 30, "B": 26, "C": 110})
table_sheet(wb, "Jurnal", ["Moment", "Domeniu", "Stare", "Detalii"], [], {"A": 22, "B": 26, "C": 16, "D": 80})
text_sheet(wb, "Script complet", lines("dist/Code.gs"), MONO, 160)
text_sheet(wb, "Index complet", lines("dist/Index.html"), MONO, 160)
text_sheet(wb, "Settings complet", lines("dist/Settings.html"), MONO, 160)
if os.path.exists(os.path.join(ROOT, "cloudflare/src/worker.js")):  # doar în arhiva cu varianta Cloudflare
    text_sheet(wb, "Cloudflare worker", lines("cloudflare/src/worker.js"), MONO, 160)
if os.path.exists(os.path.join(ROOT, "cloudflare/src/gas-runtime.js")):  # doar în arhiva cu varianta Cloudflare
    text_sheet(wb, "Cloudflare runtime", lines("cloudflare/src/gas-runtime.js"), MONO, 160)
if os.path.exists(os.path.join(ROOT, "cloudflare/README.md")):  # doar în arhiva cu varianta Cloudflare
    text_sheet(wb, "Cloudflare README", lines("cloudflare/README.md"), ARIAL, 140)
text_sheet(wb, "appsscript.json", lines("dist/appsscript.json"), MONO, 60)
text_sheet(wb, "Audit", lines("AUDIT.md"), ARIAL, 160)
text_sheet(wb, "Documentație", lines("documentatie.md"), ARIAL, 160)
text_sheet(wb, "Changelog", lines("CHANGELOG.md"), ARIAL, 140)
text_sheet(wb, "Probleme cunoscute", lines("KNOWN_ISSUES.md"), ARIAL, 160)
text_sheet(wb, "Teste", lines("tests/REZULTATE.txt"), MONO, 160)
wb.properties.creator = "Călin Cătălin Alexandru"
wb.properties.title = f"Website Monitor v{VERSION}"
wb.save(OUT)
print(f"{os.path.basename(OUT)}: {len(wb.sheetnames)} foi")
