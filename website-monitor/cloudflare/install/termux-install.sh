#!/data/data/com.termux/files/usr/bin/bash
# =====================================================================================
# Website Monitor v6.4 — instalare dintr-o singură comandă, din Termux
# Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
#
# Ce face, pe scurt: pune Node + clasp, te loghează în Google, creează un Google Sheet NOU
# cu tot scriptul legat de el (exact ca foaia lui Amit Agarwal, dar cu codul tău modular),
# urcă toate modulele și îți dă linkul. Nu atinge nimic din ce ai deja în Drive.
#
# Rulează-l din folderul proiectului (comanda unică din README face asta pentru tine).
# =====================================================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"

say() { printf '\n\033[1;32m▶ %s\033[0m\n' "$1"; }
die() { printf '\n\033[1;31m✖ %s\033[0m\n' "$1"; exit 1; }

say "Pas 1/5 — Node.js și clasp (unealta oficială Google pentru Apps Script)"
command -v node >/dev/null 2>&1 || pkg install -y nodejs
command -v clasp >/dev/null 2>&1 || npm install -g @google/clasp

say "Pas 2/5 — Verific dacă ai pornit Apps Script API"
cat <<'TXT'
   Dacă n-ai făcut-o niciodată: deschide în browser
     https://script.google.com/home/usersettings
   și pune „Google Apps Script API” pe ON. Fără asta Google refuză crearea proiectului.
TXT
read -r -p "   Apasă Enter când e pornit... " _

say "Pas 3/5 — Login Google (se deschide un link; copiezi înapoi codul primit)"
if [ ! -f "$HOME/.clasprc.json" ]; then
  clasp login --no-localhost
else
  echo "   Ești deja logat. (Altă adresă? rulează: clasp logout)"
fi

say "Pas 4/5 — Creez Google Sheet-ul „Website Monitor” cu scriptul legat"
rm -f .clasp.json
# create-script poate rescrie manifestul cu unul gol; îl punem la loc imediat după.
clasp create-script --type sheets --title "Website Monitor" --rootDir src
cp install/appsscript.json src/appsscript.json

say "Pas 5/5 — Urc toate modulele (backend, 14 limbi, panou)"
clasp push -f

SHEET_ID="$(node -e 'try{const c=require("./.clasp.json");process.stdout.write(c.parentId?String([].concat(c.parentId)[0]):"")}catch(e){}')"
SCRIPT_ID="$(node -e 'try{process.stdout.write(require("./.clasp.json").scriptId||"")}catch(e){}')"

echo
echo "────────────────────────────────────────────────────────────"
echo " Gata. Foaia ta:"
[ -n "$SHEET_ID" ] && echo "   https://docs.google.com/spreadsheets/d/$SHEET_ID/edit"
[ -n "$SCRIPT_ID" ] && echo " Codul (editor):" && echo "   https://script.google.com/d/$SCRIPT_ID/edit"
echo
echo " Ce urmează:"
echo "  1. Deschide foaia, reîncarc-o o dată. Apare meniul „Website Monitor”."
echo "  2. Website Monitor → Open dashboard. Google cere permisiunile o singură dată."
echo "  3. În panou: Settings → adaugi site-urile, alertele, apoi Start automatic checking."
echo "  4. Limba se schimbă din colțul din dreapta sus (14 limbi)."
echo "────────────────────────────────────────────────────────────"
