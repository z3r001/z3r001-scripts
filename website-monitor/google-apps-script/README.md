# Website Monitor v6.4 — uptime pe Google Apps Script, în 14 limbi, cu alerte oriunde vrei

**Autor:** Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)
**Licență:** Proprietar și confidențial. Toate drepturile rezervate.
**Inspirație:** Website Monitor 5.0 de Amit Agarwal ([labnol/website-monitor](https://github.com/labnol/website-monitor), MIT). Ideile de Calendar și de „link spre foaie în e-mail” vin de acolo; codul e scris de la zero.

> *„În mijlocul haosului se află și oportunitatea.”* — Sun Tzu, Arta Războiului

---

## 1. Ce face

Verifică site-urile tale la intervalul ales (1, 5 sau 10 minute; implicit 10) și te anunță când unul pică și când revine. Rulează pe contul tău Google: fără server, fără abonament.

| Canal | Ce primești |
|---|---|
| **Telegram** | Mesaj scurt: ce s-a întâmplat, de când, ce poți face. |
| **Google Chat** | Mesaj în spațiul echipei, cu fiecare site în firul lui de discuție. Doar pe conturi Google Workspace Business sau Enterprise. |
| **Discord** | Card colorat în canal, cu stare, cod HTTP, timp de răspuns și ce poți face. Ping la rol / persoană / @here doar când ceva pică; revenirile vin fără sunet. |
| **E-mail** | Sus, alerta pe înțelesul oricui (colorată, cu pictograme și banda de 30 de zile). Jos, detaliile tehnice. La final, cardul cu linkul spre foaia ta, ca la scriptul original. |
| **Google Calendar** | Fiecare cădere e un bloc roșu lung cât a durat, care se face verde la revenire. |
| **Webhook** | IFTTT, Make, Zapier, n8n, Home Assistant, Slack/Mattermost, Google Chat, ntfy (și Discord, pentru compatibilitate cu v6.0). Până la 5 deodată, semnate HMAC-SHA256. |
| **Webhook custom** | Până la 10, fiecare cu numele lui. Orice adresă a ta: pornești comutatorul, lipești URL-ul, gata. „+ Adaugă încă un webhook” pune altul. Opțional: metodă POST/PUT/GET, corp scris de tine cu `{{câmpuri}}`, un antet (`Authorization: Bearer …`). |
| **Panou web** | Grafic, uptime, starea fiecărui site, toate setările. 14 limbi, temă întunecată și luminoasă. |

Codul culorilor e același peste tot: 🔴 picat · 🟡 certificat SSL · 🟠 conținut greșit · ✅ revenit · 🔵 test.

**Limbi:** English (implicit), Deutsch, Français, Español, Italiano, Português, Polski, Română, Nederlands, Українська, Русский, Čeština, Magyar, Ελληνικά. Limba aleasă în panou se aplică peste tot: panou, Telegram, e-mail, Calendar, antetul foii, CSV, meniul din Sheets.

---

## Două variante

| | **Google Apps Script** (arhiva `…-GoogleAppsScript.zip`) | **Cloudflare Workers** (arhiva `…-Cloudflare.zip`) |
|---|---|---|
| Unde rulează | în contul tău Google | în contul tău Cloudflare |
| Intrarea în panou | contul Google proprietar | parola ta |
| E-mail | Gmail | Cloudflare Email Service |
| Google Calendar | da | nu |
| Instalare | mai jos, secțiunea 2 | `cloudflare/README.md` |

Codul serverului e unul singur. Varianta Cloudflare se construiește din el, așa că o reparație făcută o dată ajunge în amândouă.

---

## 2. Instalare

### Varianta A — o singură comandă din Termux (creează Google Sheet-ul cu tot scriptul în el)

Descarcă `Website-Monitor-v6.4.zip` pe telefon, apoi în Termux, din folderul tău de start (`~`), lipești:

```bash
[ -d ~/storage/downloads ] || { termux-setup-storage; sleep 8; }; pkg install -y nodejs unzip && Z=$(ls -t ~/storage/downloads/Website-Monitor-v6*.zip | head -1) && rm -rf ~/wm6 && unzip -q "$Z" -d ~/wm6 && cd ~/wm6/Website-Monitor-v6* && bash install/termux-install.sh
```

Comanda găsește singură arhiva, o despachetează, pune `clasp` (unealta oficială Google), te loghează și creează un **Google Sheet nou, „Website Monitor”, cu tot scriptul legat de el**, exact ca foaia pe care o dădea Amit. La final îți scrie linkul.

O singură dată, înainte: pornește **Google Apps Script API** la [script.google.com/home/usersettings](https://script.google.com/home/usersettings). Scriptul îți amintește.

> De ce nu un fișier Excel: un `.xlsx` nu poate conține cod Apps Script. Scriptul trăiește doar într-un Google Sheet, așa că instalatorul îl creează direct acolo.

### Varianta B — copy-paste, fără nimic instalat

1. Google Sheet nou → **Extensions → Apps Script**.
2. În `Code.gs` lipești `dist/Code.gs`.
3. **`+` → HTML**, numele exact `Index`, lipești `dist/Index.html`. Încă un **`+` → HTML**, numele exact `Settings`, lipești `dist/Settings.html`.
4. ⚙ Project Settings → bifezi „Show appsscript.json” și lipești `dist/appsscript.json`.
5. Salvezi, reîncarci foaia, meniul **Website Monitor → Open dashboard**.

`dist/` e același cod ca `src/`, doar lipit într-un fișier. Testele rulează pe ambele.

### Ordinea din Setări (v6.4)

1. **Ce urmărești:** lista de site-uri și formularul. Ordinea câmpurilor: nume, adresă, cât de des, apoi ce înseamnă „merge” (coduri, text așteptat, text interzis) și comutatoarele.
2. **Când verifică:** pornești sau oprești verificarea, alegi intervalul (1 / 5 / 10 minute), timeout-ul și reîncercările.
3. **Unde pleacă alertele:** E-mail, Telegram, Discord, Google Chat, Webhook-uri (IFTTT, Make, Zapier, n8n, Home Assistant, Slack, ntfy), Webhook custom. De la ce merge fără nimic instalat până la ce cere un server al tău.
4. **Istoricul incidentelor:** Google Calendar.
5. **Întreținere:** copie de siguranță, resetarea contoarelor, susținere și „Despre autor”.

Comutatorul „Strânge serviciile oprite”, de la începutul grupei de alerte, lasă la vedere doar serviciile pe care le folosești. Un serviciu oprit apare ca un rând cu numele lui și butonul „Deschide”.

### Setări rapide (nou în v6.4)

Adresa panoului web + `?page=settings`, sau linkul „Setări rapide” din panou, la „Verificare automată”. Pagina e în română, făcută pentru cititorul de ecran, de sus în jos:

1. Titlul „Setări rapide” și o frază scurtă despre ce faci aici.
2. „Acum”: la cât rulează verificarea, când pleacă alerta de cădere și câte minute din cota zilnică s-au folosit.
3. Grupul „Interval de verificare”, cu trei butoane radio (1 minut, 5 minute, 10 minute) și o explicație despre cota Google.
4. Câmpul „Timeout de fetch în secunde”, între 1 și 30, cu explicația sub el.
5. Câmpul „Număr de reîncercări de confirmare”, între 0 și 5, cu explicația sub el.
6. Butonul albastru „Salvează setările”. Rezultatul se anunță singur, fără să muți focusul.
7. Linkul „Înapoi la panou”.

Aceleași trei setări sunt și în panou, la „Când verifică”.

Cât de repede vine alerta: (reîncercări × interval) minute după prima problemă. Cu valorile implicite (10 min, 2 reîncercări) asta înseamnă cam 20 de minute. Oricât ai alege, scriptul nu trece de cota Google: își verifică singur bugetul înainte de fiecare tură.

### Panoul ca pagină web (opțional)

**Deploy → New deployment → Web app**, Execute as **Me**, acces **Only myself**. Chiar dacă îl publici din greșeală pentru „Anyone”, panoul și API-ul refuză pe oricine nu e proprietarul.

---

## 3. Primii pași în panou

1. **Settings → + New site**: nume scurt, adresă, eventual un text care trebuie să existe în pagină.
2. Alege canalele: Telegram, e-mail, Calendar, webhook. Fiecare card are buton de test.
3. **Start automatic checking.**
4. Limba: selectorul din dreapta sus.

### Webhook-uri pe scurt

| Vrei | Alegi formatul | Ce pui la adresă |
|---|---|---|
| Notificare pe telefon fără aplicații Google | ntfy | `https://ntfy.sh/numele-tau-secret` |
| IFTTT (lumini, SMS, orice applet) | IFTTT | `https://maker.ifttt.com/trigger/EVENIMENT/with/key/CHEIA` |
| Make / Zapier / n8n | JSON | URL-ul din modulul „Webhook” |
| Google Home / Nest să spună alerta cu voce | JSON | webhook-ul din Home Assistant (vezi `documentatie.md`) |
| Discord, Slack, Google Chat | formatul lor | URL-ul de webhook al canalului |

### Google Chat pe scurt (nou în v6.4)

Merge doar pe un cont Google Workspace Business sau Enterprise. Pe un cont Gmail obișnuit Google nu oferă webhook-uri în Chat.

1. Deschide Google Chat pe calculator (nu din aplicația de telefon), intră în spațiul tău.
2. Săgeata de lângă numele spațiului → **Aplicații și integrări** → **Adaugă webhook-uri** → dai un nume → **Salvează** → **Copiază linkul**.
3. În panou: **Setări → Unde pleacă alertele → Google Chat**, pornești comutatorul, lipești linkul, **Salvează**, apoi **Trimite un test**.

Fiecare site primește firul lui de discuție: căderea și revenirea stau una sub alta.

### Discord pe scurt (nou în v6.2)

1. În Discord: setările canalului → **Integrări** → **Webhook-uri** → **Webhook nou** → **Copiază URL-ul**.
2. În Website Monitor: **Setări → 3 · Unde pleacă alertele → Discord**. Pornești comutatorul, lipești adresa, **Salvează**, apoi **Trimite un test**.
3. Opțional, **Ping la probleme**: un rol sau o persoană (îți trebuie ID-ul: Setări Discord → Avansat → Mod dezvoltator, apoi clic dreapta → Copiază ID-ul). Pentru canale de tip forum, pui ID-ul firului la **Avansat**.

Ce primești: un card pe site, colorat după problemă (roșu picat, galben SSL, portocaliu conținut, verde revenit). La multe căderi deodată, mesajele sunt împărțite după limitele Discord, deci nu se pierde niciun site. Dacă Discord spune „prea repede” (429), scriptul așteaptă cât cere el; dacă e prea mult, alerta pleacă tura următoare. Tokenul din adresă nu ajunge niciodată în browser sau în loguri.

Ai deja Discordul în lista de webhook-uri din v6.0? Merge în continuare. Dacă pui aceeași adresă și pe card, mesajul pleacă o singură dată.

### Webhook-uri custom pe scurt (din v6.1, listă din v6.2)

Cardul **Webhook-uri custom** din Setări → 3 · Unde pleacă alertele:

1. **+ Adaugă încă un webhook** (până la 10). Îi dai un nume dacă vrei („Node-RED”, „API-ul meu”).
2. Pornești comutatorul **Folosește webhook custom** și lipești adresa (doar `https://`, server public).
3. **Salvează**, apoi **Trimite un test**. Testul merge și cu comutatorul oprit, ca să verifici adresa înainte. **Șterge** scoate webhook-ul de tot.

Fiecare rând e independent: unul poate fi POST cu JSON, altul GET cu câmpurile în adresă, altul text simplu cu un token în antet. Toate pornite primesc fiecare alertă.

Atât. Fără nimic altceva completat, primești același JSON ca preset-ul „JSON” (toate alertele într-o cerere). Vrei altă formă? Scrii corpul tău și atingi câmpurile ca să le inserezi:

```json
{ "text": "{{headline}}", "site": "{{site}}", "cod": {{http}}, "de_ce": "{{reason}}" }
```

| Scrii | Pleacă |
|---|---|
| nimic în corp | JSON-ul standard, un lot pe tură |
| corp care începe cu `{` sau `[` | JSON; valorile sunt escapate automat (ghilimelele dintr-un mesaj de eroare nu-ți strică JSON-ul). Se verifică la salvare. |
| alt corp | text simplu, o cerere pe site |
| metoda GET | fără corp; câmpurile merg în adresă, codate: `https://api.tu.ro/alert?s={{site}}&st={{status}}` |

Câmpuri: `site url status category headline reason when advice error http ms downtime time lang version`. `http` și `ms` sunt numere, deci merg fără ghilimele în JSON. La **Advanced** pui un antet (de ex. `Authorization` / `Bearer …`); valoarea lui și adresa rămân ascunse, panoul vede doar o mască. Dacă ai pus secretul de semnare la webhook-uri, se semnează și cererile custom (`X-WM-Signature`; la GET se semnează adresa finală).

Google nu are API public prin care un script din cloud să facă un Nest să vorbească. Drumul care merge azi: Home Assistant primește webhook-ul și rulează `tts.speak` pe difuzorul Google. Câmpul `speech` din JSON e deja fraza gata de citit.

---

## 4. Structura proiectului

```
src/                    ← sursa adevărată (asta urcă clasp)
  00_Config.gs … 90_Admin.gs     backend, câte un fișier pe responsabilitate
  i18n/xx.gs                     un fișier pe limbă (14)
  Index.html                     scheletul panoului
  Settings.html                  setările rapide (?page=settings)
  ui/Styles, StylesV6, StylesV61  CSS (V61 = stratul de brand: sticlă, comutatoare iOS, iconițe)
  ui/Icons.html                  sprite SVG cu monograma și iconițele (generat)
  ui/js/*.html                   JS-ul panoului pe module (I18n, Core, Chart, Dashboard, Settings, Main)
  appsscript.json                manifest
dist/                   ← build într-un fișier, pentru copy-paste (generat)
install/                ← instalatorul Termux
tests/                  ← teste + previzualizări
tools/build-dist.js     ← regenerează dist/
tools/build-brand.py    ← regenerează iconițele, sprite-ul, logo-urile și logo-ul din e-mail
assets/brand/           ← pachetul grafic: logo, favicon, afișe sociale, iconițe SVG + PNG
```

### Identitatea vizuală (v6.1, extinsă în v6.2)

Pachetul grafic e integrat, nu doar pus lângă: monograma **WM** în bara de sus și în antetul e-mailului, iconițe pe fiecare card și pe fiecare stare (✓ merge, ✕ picat, scut = SSL, triunghi = conținut), comutatoare ca pe iPhone, tab-uri cu cursor care alunecă, bară de sus din sticlă mată, halou verde discret pe fundal. Paleta e exact cea din pachet (`#0B0E14`, emerald `#10B981`, sky `#38BDF8`, amber `#F59E0B`, red `#EF4444`). Fără fonturi sau imagini descărcate: totul e CSS și SVG inline. Cine are „reduce motion” pornit în sistem primește panoul fără nicio animație.

Toate iconițele vin dintr-o singură definiție (`tools/build-brand.py`): SVG colorat pentru web, PNG 128 px randat din el, sprite `currentColor` pentru panou. Nu mai pot diverge.

**Cum adaugi o limbă:** copiezi `src/i18n/en.gs`, traduci valorile, pui codul în `I18N_LANGS` din `01_I18n.gs`, rulezi `node tests/i18n-check.js src`. Checker-ul îți spune orice cheie lipsă, parametru greșit sau formă de plural uitată.

**Cum adaugi un canal:** un fișier nou cu `isReady` și `send`, plus o linie în `getAlertChannels()` din `60_Channels.gs`.

---

## 5. Teste

```bash
node tests/monitor.test.js          # 61 de teste pe modulele reale (inclusiv 40 de ordini aleatoare de încărcare)
node tests/monitor.test.js dist     # aceleași teste pe build-ul copy-paste
node tests/i18n-check.js src        # paritatea celor 14 limbi
node tests/regression.test.js       # 33 de teste: defectele din audit, cota, setările rapide, Google Chat, mesajele fără marcă
node tests/e2e-a11y.js              # accesibilitate (axe-core, WCAG 2.1 AA, ambele teme) și contoarele panoului
node tests/e2e-panel.js ro          # panoul adevărat cu serverul din simulator
python3 tests/e2e-ui.py             # 19 teste E2E în Chrome: click-uri, tastatură, telefon, 3 limbi
node tests/preview-ui.js ro /tmp/ui.html config   # panoul în orice limbă, de deschis în browser
node tests/preview-mail.js de /tmp/mail.html       # e-mailul de test în orice limbă
```

---

## 6. Susține proiectul

E gratuit și fără reclame. Dacă ți-a salvat o noapte proastă: [Donează cu PayPal](https://www.paypal.com/donate/?hosted_button_id=N8EEJ3QKF86NC). Butonul e și în panou, în Settings.

---

Documente: `CHANGELOG.md` · `KNOWN_ISSUES.md` · `AUDIT.md` · `ROADMAP.md` · `documentatie.md`
