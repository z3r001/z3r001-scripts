# CHANGELOG — Website Monitor

Autor: Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)

## v6.4 — 2026-12-28

Pornit de la întreruperea din 26–28 decembrie: z3r0.go.ro a picat, scriptul a stat 37 de ore, iar alerta de revenire a venit abia când a repornit. Cauza era cota zilnică terminată: trigger-ul la un minut verifica tot la fiecare pornire, iar un site care tace mânca 30 s de fiecare dată.

### Reparat
- **Cota de 90 min/zi nu se mai poate termina**, oricare ar fi intervalul (1, 5 sau 10 minute) și oricât ar tăcea site-urile. Fiecare tură își calculează dinainte cel mai rău caz (suma timeout-urilor) și verifică doar câte site-uri încap în bugetul rămas pe ultimele 24 de ore. Cele care nu încap trec primele data viitoare. Bugetul lasă 10 minute rezervă și socotește și pornirile goale: 44 min de lucru la 1 minut, 72 la 5, 76 la 10.
- **Pornirile goale nu mai costă aproape nimic.** O „poartă” în Cache spune când e următoarea verificare; până atunci trigger-ul iese fără blocaj și fără să citească setările.
- **Timeout-ul în română („Exception: Expirare: …”) e raportat ca timeout**, nu „motivul nu e clar”. La fel „Adresă indisponibilă”, certificatul, conexiunea refuzată. Dacă eroarea vine aproape exact la limita de timp, e timeout oricum ar fi scrisă.
- **Cota epuizată în orice limbă** (de exemplu „…: urlfetch.”) lasă tura neverificată, fără alertă falsă.
- **Panoul pentru cititorul de ecran** (verificat cu axe-core, WCAG 2.1 AA, ambele teme):
  - graficul are acum și un text care spune fiecare punct;
  - taburile spun unde ești cu `aria-current`;
  - butonul de temă are ca nume textul pe care îl vezi;
  - contrastul e de cel puțin 4,5:1 peste tot, inclusiv pe site-urile puse pe pauză (nu mai sunt estompate) și pe butonul „Șterge”.

### Adăugat
- **Setări rapide** (`Settings.html`, adresa panoului + `?page=settings`, doar pentru proprietar): interval 1 / 5 / 10 minute, timeout 1–30 s, reîncercări de confirmare 0–5. Salvarea refă trigger-ul pe loc și spune în cuvinte când pleacă alerta și cât din cotă s-a folosit. Link din panou, la „Verificare automată”.
- `15_MonitorSettings.gs`: `getMonitorSettings()`, `saveMonitorSettings()`, `getFetchTimeoutSeconds_()`, `getConfirmationRetries_()`; setările stau în `MONITOR_INTERVAL_MINUTES`, `FETCH_TIMEOUT_SECONDS`, `CONFIRMATION_RETRIES`.
- **Varianta pentru Cloudflare Workers** (`cloudflare/`).
  - Același cod de server, făcut asincron mecanic de `cloudflare/tools/build-worker.cjs`. Serviciile Google sunt refăcute în `cloudflare/src/gas-runtime.js`, peste un Durable Object cu SQLite.
  - Panoul e același și se intră cu parolă. Cron-ul bate la minut, iar intervalul ales în panou hotărăște când rulează tura.
  - E-mailul pleacă prin Cloudflare Email Service. Google Calendar nu există pe această variantă.
- **Despre autor**: card nou după cel de donație, cu o frază la vedere și restul după „Citește mai mult” (buton cu `aria-expanded`). E în 14 limbi, cu „Website Monitor by z3r001.github.io” și linkuri spre tulceni.ro și GitHub. Același nume apare și sus, sub titlul panoului.
- **Serviciile oprite se strâng**: comutatorul „Strânge serviciile oprite” (pornit din start, ținut minte în browser). Un serviciu oprit rămâne doar cu titlul, insigna și butonul „Deschide”, care duce focusul la primul câmp. Un serviciu pornit pe jumătate (de exemplu fără adresă) rămâne deschis, pentru că are ceva de rezolvat.
- **Google Chat ca un canal adevărat** (`67_GoogleChat.gs`, card propriu lângă Discord), după documentația oficială Google:
  - un mesaj pe site, iar căderea și revenirea aceluiași site stau în același fir (`threadKey` + `messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD`; se poate opri);
  - 1,1 s între mesaje, pentru limita de 1 mesaj pe secundă pe spațiu; o reîncercare la 429 sau 5xx;
  - adresa se verifică (doar `chat.googleapis.com`, cu `key` și `token`); tokenul nu ajunge în browser;
  - aceeași adresă pusă și pe card, și în lista de webhook-uri pleacă o singură dată;
  - cardul spune de la început că webhook-urile Google Chat merg doar pe conturi Google Workspace Business sau Enterprise.
- **Setările de verificare direct în panou**, la „Când verifică”: interval, timeout și reîncercări, cu aceleași limite ca pagina de setări rapide. Salvarea din panou nu pornește o verificare oprită.
- Sub siglele de pe cardul „Webhook-uri”, o frază spune cu ce se poate lega și la ce folosește fiecare serviciu: IFTTT, Make, Zapier, n8n, Home Assistant, Slack, Google Chat, Discord și ntfy. E în toate cele 14 limbi. Siglele sunt doar decor, ascunse cititorului de ecran, așa că fraza e cea care îi spune omului ce poate alege.
- Cardul „Verificare automată” din panou arată intervalul, timeout-ul, reverificările și minutele folosite în ultimele 24 de ore.

### Schimbat
- **Implicit:** verificare la 10 minute, timeout 10 s, 2 reîncercări. Cu 2 reîncercări alerta de cădere pleacă după al 3-lea eșec la rând, adică la cam 20 de minute după prima problemă. Pune 1 dacă o vrei la 10 minute, 0 dacă o vrei din primul eșec.
- „Reîncercări de confirmare” înseamnă acum exact asta: câte verificări în plus confirmă căderea. Înainte pragul era fix pe 2.
- **Nimic din ce pleacă în afară nu mai poartă versiunea sau tulceni.ro.** Asta se aplică la e-mail, Calendar, Telegram, Discord, webhook-uri și User-Agent; semnătura lor e doar „Website Monitor”. Câmpul `version` a ieșit din corpul webhook-ului generic. În șabloanele custom, `{{version}}` e acceptat în continuare, dar rămâne gol. Versiunea apare doar în panou.
- **Setările, într-o ordine logică:**
  - **Alertele**, de la cel mai simplu la cel mai avansat: E-mail → Telegram → Discord → Google Chat → Webhook-uri → Webhook custom.
  - **Formularul de site**: nume, adresă, cât de des, apoi ce înseamnă „merge” (coduri, text așteptat, text interzis).
  - **Panoul**: starea → site-urile tale → graficul → ultimele verificări.
  - **Pagina de setări rapide**: rezumatul cu starea de acum stă înaintea câmpurilor.
  - **Lista de formate din Webhook-uri** urmează fraza de pe card, iar Google Chat apare și printre sigle.
- Intervalul implicit al unui site nou: 10 minute, la fel ca verificarea automată. Site-urile salvate își păstrează intervalul.
- Roșul din tema întunecată e puțin mai deschis (#F87171), pentru contrast de 4,5:1 pe butonul „Șterge”.
- Trigger-ul nu se mai alege singur după intervalele site-urilor: îl alegi tu în setările rapide. Un site cu intervalul mai mic decât al trigger-ului e verificat la fiecare pornire.

## v6.3 — 2026-12-20

Reparațiile din auditul complet al v6.2. Detalii, dovezi și teste în `AUDIT.md`.

### Reparat
- **Trigger-ul de timp verifica toate site-urile în fiecare minut.** Obiectul-eveniment trimis de Google era citit ca „forțează tot”. Acum intervalul fiecărui site e respectat, iar tura lungă nu mai produce execuții eșuate cu „ocupat”. (F0)
- **Cota Google de 90 min/zi nu se mai termină în timpul unei căderi:** timeout 20 s (10 s pentru site-urile deja picate), trigger la 5 min când intervalele permit, guvernator pe ultimele 24 de ore. (F6)
- **Eroare a lui Google ≠ site picat.** Cota UrlFetch epuizată și erorile interne de serviciu lasă tura neverificată, fără e-mail fals. (F7)
- **Telegram** numără livrarea pe bucată de mesaj; bucățile reușite nu se mai retrimit. Blocurile nu se mai taie la mijloc. (F1)
- **Cache vs. Properties:** câștigă starea cea mai nouă (`savedAtMs`); ștergerea unui site golește și Cache-ul. (F2, F3)
- **Panoul salvează sub blocaj** lista de site-uri și reset-ul. (F4, F5)
- **Intervalul se măsoară de la pornirea verificării** (`lastCheckStartMs`); un site lent nu mai sare un slot. (F9)
- **Pauza din panou** închide căderea deschisă și blocul din Calendar; repornirea începe curat. (F8)
- E-mailul se poate opri chiar cu o adresă greșită în câmp.
- Salvarea webhook-urilor custom așteaptă până la 30 s în loc să răspundă „ocupat” după 5 s.
- Logul de curățare folosește perioada din setări, nu „90 days” fix.

### Adăugat
- Adresa poate fi doar domeniul (`z3r0.go.ro` → `https://z3r0.go.ro/`), în panou și pe server.
- Webhook-uri: `X-WM-Timestamp` și `X-WM-Signature-V2` = HMAC-SHA256(secret, `"<timestamp>.<corp>"`), calculate explicit în UTF-8. `X-WM-Signature` rămâne identic.
- `computeTriggerMinutes()`, `syncTriggerCadence()`: pasul trigger-ului (1/5/10/15/30 min) se alege și se reface singur.
- `apiGetDashboardData` întoarce și `triggerMinutes`, `runtimeTodayMin`, `runtimeThrottled`.
- `appsscript.json` în proiect: V8, Europe/Bucharest, web app „Execute as Me”, doar proprietarul.
- `install/termux-install.sh` (clasp), `tools/build-dist.js`, simulator GAS, 22 de teste de regresie, test UI în Chromium.

### Schimbat
- Creditul din cod: `c4talin+github.io@googlemail.com`.
- Documentația: până la 10 webhook-uri cu preset (codul permitea deja 10).

## v6.2 — 2026-12-19

### Adăugat
- **Discord ca un canal adevărat** (`66_Discord.gs`, card propriu în Setări → Alerte), scris după documentația oficială Discord, nu din memorie:
  - `?wait=true` la fiecare mesaj: fără el, Discord răspunde 204 și un mesaj nesalvat nu dă eroare, deci am fi marcat drept livrată o alertă care n-a ajuns;
  - mesaje împărțite după ambele limite oficiale (10 embed-uri, 6000 de caractere în total), ca nicio alertă să nu se piardă la căderi multe deodată;
  - embed colorat cu câmpuri (stare, cod HTTP, timp de răspuns, cât a fost picat, ce poți face), oră exactă, subsol cu versiunea;
  - ping controlat: nimeni / @here / @everyone / un rol / o persoană, doar la probleme; `allowed_mentions` explicit, ca un nume de site de tipul „@everyone” să nu poată pinga pe nimeni;
  - revenirile pot sosi fără sunet (flag `SUPPRESS_NOTIFICATIONS`, 1 << 12);
  - fir de discuție opțional (`thread_id`), necesar la canalele forum;
  - 429: așteaptă exact cât cere Discord (`retry_after`), maximum 5 s; peste, alerta rămâne pentru tura următoare;
  - aceeași adresă și pe card, și în lista de webhook-uri = un singur mesaj, nu două.
- **Oricâte webhook-uri custom, până la 10**: butonul „+ Adaugă încă un webhook” pune un rând nou, cu nume, comutator, metodă, adresă, corp și antet proprii, și cu Salvează / Trimite un test / Șterge pe fiecare rând. Fiecare webhook stă în setarea lui (Google ține maximum 9 KB pe setare, iar 10 șabloane într-o singură setare ar fi depășit limita). Webhook-ul unic din v6.1 apare primul în listă și e mutat automat la prima salvare.
- Webhook-urile cu preset: limita urcă de la 5 la 10, cu verificarea celor 9 KB la salvare.
- **Setările în ordine logică**, pe cinci pași numerotați: 1 Ce urmărești · 2 Când verifică · 3 Unde pleacă alertele (Telegram, Discord, e-mail, webhook-uri, webhook custom) · 4 Istoricul incidentelor · 5 Întreținere. Bară de navigare fixă care arată unde ești.
- **Hero pe Panou**: starea într-o frază, cu radar care pulsează în culoarea stării (verde / roșu / chihlimbar).
- **Graficul**: gradient sub linie, strălucire discretă, punct care bate pe ultima măsurătoare.
- **Teste E2E într-un Chrome adevărat** (`tests/e2e-ui.py`, 19 teste): click pe comutatoare, tastatură, formulare, apelurile exacte spre server, 3 limbi, telefon de 390 px, „reduce motion”.
- 69 de chei noi în fiecare din cele 14 limbi (544 în total).

### Reparat
- **Preset-ul Discord din v6.0 putea pierde alerte**: tăia la 10 embed-uri și marca restul drept livrate, iar peste 6000 de caractere Discord refuza tot mesajul (400) la nesfârșit. Acum folosește aceeași implementare ca noul canal.
- **Timeout real**: verificările au acum 30 s (`timeoutSeconds`), canalele de alertă 15 s. Înainte, un site care nu răspundea ținea rularea până la 360 s (valoarea implicită din documentația UrlFetchApp).
- Webhook custom în modul GET: valorile lungi sunt tăiate în adresă, iar o adresă peste limita UrlFetch (2048 de caractere, valoarea mai mică dintre cele două pagini oficiale) nu mai pleacă orbește.
- **Audit independent (ARGUS), 12 constatări, toate reparate și testate:**
  - preset Discord: `thread_id` din adresă păstrat (altfel alerta cădea în canalul-părinte sau era refuzată la forum);
  - livrarea se numără pe site, nu pe webhook: un ntfy care primește 2 din 3 alerte nu le mai retrimite pe cele 2;
  - **termen de trimitere**: după 4,5 minute din cele 6 nu mai pornește nicio cerere sau reîncercare de alertă, iar starea se salvează înaintea Calendarului. Înainte, câteva servicii lente puteau duce rularea peste 6 minute, iar Google o oprea înainte de salvare, deci alertele plecau din nou la fiecare tură;
  - adrese IPv6 scrise direct și domenii `.internal` refuzate (aliasuri pentru adrese interne);
  - cu antet secret, webhook-ul custom nu mai urmează redirecționări (tokenul ar fi plecat la altă adresă);
  - tokenul din antet se păstrează doar dacă serverul a rămas același;
  - `Content-Type` și `User-Agent` nu mai pot fi dublate ca antet custom;
  - „-” șterge adresa salvată la Discord și la webhook-urile custom;
  - GET ales din greșeală nu mai șterge șablonul corpului;
  - deduplicarea Discord compară webhook-ul (id + token + fir), nu textul adresei: `discordapp.com` = `discord.com`;
  - durata unui lot `fetchAll` nu mai e raportată drept timpul de răspuns al site-ului;
  - Discord se poate opri chiar dacă ID-ul de rol e gol.

### Compatibilitate
- Nimic de migrat. Discord are cheia lui (`WM_V62_DISCORD_JSON`); preset-ul Discord din lista de webhook-uri merge în continuare.
- Permisiuni: aceleași.

## v6.1 — 2026-12-18

### Adăugat
- **Webhook custom** (card nou în Settings, modul `65_CustomWebhook.gs`): comutator „Folosește webhook custom” + câmp în care lipești orice adresă `https`. Opțional: metoda (POST / PUT / GET), corpul cererii scris de tine cu `{{câmpuri}}` (15 câmpuri, inserate dintr-o atingere), un antet suplimentar pentru token. Escaparea se face după destinație (JSON, text, URL), iar un șablon JSON invalid e refuzat la salvare, nu la prima cădere. Semnat cu același secret HMAC ca webhook-urile cu preset. Testul funcționează și cu comutatorul oprit. Tradus în toate cele 14 limbi (30 de chei noi).
- **Identitatea vizuală integrată în panou**: monograma WM în bara de sus cu punct „viu” care bate cât timp verificarea automată rulează, iconițe din pachet pe toate cardurile și KPI-urile, iconițe semantice în insignele de stare (✓ / ✕ / scut / triunghi), comutatoare tip iOS cu arc pe toate opțiunile on/off, control segmentat cu cursor care alunecă, bară de sus din sticlă mată, halou și grilă discrete pe fundal, intrare animată o singură dată. Pe telefon: KPI în 2×2, bara de sus nu mai stă lipită.
- `ui/StylesV61.html` (stratul de brand, separat), `ui/Icons.html` (sprite SVG generat).
- `tools/build-brand.py`: o singură definiție pentru iconițe → SVG colorat, PNG 128 px, sprite pentru panou, logo-ul din e-mail.
- `assets/brand/`: pachetul grafic complet, reparat (vezi mai jos), plus 5 iconițe noi pe aceeași grilă: mail, calendar, webhook, pulse, settings.
- 8 teste noi (46 în total), printre care unul care compilează exact scriptul primit de browser și verifică că fiecare iconiță folosită există în sprite.

### Reparat
- **Pachetul grafic**: monograma desena „PM” în loc de „WM”; 5 perechi de PNG-uri erau copii identice (online = offline, telegram = timer, sheets = shield, bell = body-guard); toate iconițele erau verzi, inclusiv „offline” și „warning”; `og-image.png` avea titlul scris de două ori suprapus și subsolul tăiat; `logo-horizontal` scria „TELEGRAM ALERTS”. Toate regenerate din sursă.
- **Logo-ul din e-mail** e acum monograma oficială WM.
- Erorile de rețea ale webhook-urilor nu mai scriu adresa completă (cu cheia IFTTT / tokenul Discord) în loguri: adresa e mascată.

### Securitate
- Validatorul anti-SSRF respinge acum IP-urile deghizate (`0x7f.0.0.1`, `127.1`) și rețeaua CGNAT `100.64.0.0/10`. Se aplică și site-urilor monitorizate, și tuturor webhook-urilor.
- Webhook custom: `{{câmpuri}}` interzise în numele serverului (doar după domeniu), antete `Host`, `Content-Length`, `Connection`, `Transfer-Encoding`, `X-WM-Signature` interzise, CR/LF în valoarea antetului refuzat (request smuggling), adresa și valoarea antetului nu ajung niciodată în browser.

### Compatibilitate
- Nimic de migrat. Setările v6.0 rămân neatinse; webhook-ul custom are cheia lui (`WM_V61_CUSTOM_HOOK_JSON`).
- Permisiuni: aceleași ca în v6.0.

## v6.0 — 2026-12-18

### Adăugat
- **14 limbi europene**, engleza implicit: en, de, fr, es, it, pt, pl, ro, nl, uk, ru, cs, hu, el. Un fișier pe limbă (`src/i18n/xx.gs`), 445 de chei fiecare, plural CLDR real (română „1 minut / 5 minute / 20 de minute”, poloneză, rusă, ucraineană, cehă, franceză). Selector în panou; limba aleasă se aplică peste tot, inclusiv în alerte, Calendar, CSV și antetul foii.
- **Canal Webhook**: până la 5 adrese, formate gata făcute pentru JSON generic (Make, Zapier, n8n, Home Assistant, cu câmp `speech` pentru citit cu voce), IFTTT (`value1..3`), Discord (embed colorat), Slack/Mattermost, Google Chat și ntfy (topic, prioritate, etichete). Semnătură opțională `X-WM-Signature: sha256=…` (HMAC). Doar `https`, fără adrese interne.
- **E-mail refăcut grafic**: antet închis cu logo, pictograme pe tip de problemă, plăcuțe cu durata / răspunsul / uptime-ul pe 7 zile, bandă colorată pe ultimele 30 de zile, text mai cald și mai omenesc.
- **Istoricul ca link, ca la scriptul original**: cardul „Open in Google Sheets” apare jos, ca un atașament. Trei moduri: link (implicit), CSV atașat, ambele. Fără foaie legată, cade singur pe atașament.
- **Card de susținere** cu buton PayPal (butonul găzduit `N8EEJ3QKF86NC`), ilustrat vectorial: pulsul din logo desenează o inimă. Plus un link discret sub jurnal.
- **Instalator Termux dintr-o comandă**: creează un Google Sheet nou cu tot scriptul legat (clasp), urcă modulele, dă linkul.
- **`dist/`**: același cod în două fișiere, pentru copy-paste.
- `appsscript.json` explicit: V8, Europe/Bucharest, web app doar pentru proprietar.

### Schimbat
- **Proiect modular**: `Code.gs` (2550 de linii) spart în 19 module + 14 pachete de limbă; panoul în schelet + 2 fișiere CSS + 6 module JS. Niciun fișier nu apelează alt fișier la încărcare, deci ordinea din editor nu contează (testat pe 40 de ordini aleatoare).
- **Canalele de alertă sunt un registru** (`60_Channels.gs`). Un canal nou = un fișier + o linie.
- **Foaia de calcul stochează coduri neutre** (`OPERATIONAL`, `TIMEOUT`, `YES`), traduse doar la afișare. Schimbi limba fără să strici istoricul; rândurile vechi în română sunt recunoscute.
- Logurile tehnice din editor sunt în engleză, uniforme.
- Calendarul dedicat se numește „Website Monitor — Incidents”; cel vechi „— Incidente” e găsit și refolosit, nu dublat.
- Panou: tema se ține minte, cardul unui site picat are bară colorată, butoanele își păstrează textul corect după schimbarea limbii.

### Securitate
- URL-urile de webhook și secretul nu ajung niciodată în browser: panoul vede doar varianta mascată, iar un rând nemodificat pleacă la salvare doar cu indexul.
- Dicționarul injectat în pagină e escapat (`<`, U+2028/2029), deci un text de traducere nu poate închide tag-ul `<script>`.
- Traducerile intră în pagină doar prin `textContent`.

### Compatibilitate
- Stările, site-urile, Telegramul, e-mailul și Calendarul din v5.x se citesc fără migrare. Setarea veche „atașează istoricul: da” devine „ambele”.
- Permisiuni: aceleași ca în v5.3.

## v5.3 — 2026-12-18

### Adăugat
- **Alerte pe e-mail** (MailApp), cu culori după tipul problemei: roșu = picat, galben = certificat SSL, portocaliu = conținut greșit, verde = revenit, albastru = test.
- E-mailul are două niveluri. Sus e alerta pentru oricine: banner colorat, o frază simplă și de cât timp ține problema. Jos, sub „Detalii tehnice”, sunt adresa, codul HTTP explicat, tipul problemei, mesajul tehnic, eșecurile la rând, ce poți face, disponibilitatea pe 7 zile și setările.
- **Istoric atașat:** jurnalul complet din foaie (CSV cu BOM și `;`, se deschide corect în Excel românesc, arhivat ZIP peste 1,5 MB) plus rezumatul zilnic de disponibilitate. Scriptul de la labnol trimitea doar un link spre foaie; aici primești fișierul.
- Card nou în Setări: comutator, destinatari (gol = adresa contului, maximum 10), atașare da/nu, legenda culorilor, test care arată toate cele patru tipuri de alertă.
- **Uptime real pe 7 și 30 de zile:** contor zilnic per site (35 de zile), independent de foaia de calcul.
- Coduri HTTP explicate pe românește (`503 = serviciu indisponibil…`, inclusiv erorile Cloudflare 520–526), durate omenești („14 minute”, „1 oră și 5 minute”) cu acordul corect („20 de minute”).
- `APP_VERSION` unic în `Code.gs`, afișat în panou, e-mail, Telegram, Calendar și User-Agent.

### Securitate
- **Doar proprietarul** poate deschide panoul și apela API-ul (`assertOwner` pe fiecare `api*`, `doGet` refuză pe oricine altcineva). Înainte, un deploy cu acces „Anyone” lăsa pe oricine să schimbe site-urile și Telegramul.
- CSV fără injecție de formule. Destinatarii de e-mail sunt validați și plafonați.

### Reparat
- Telegram: o alertă colectivă de peste 4096 de caractere era respinsă și nu pleca niciodată. Acum se împarte automat în mai multe mesaje.
- Un URL care conținea „timeout”, „ssl” sau „http” păcălea clasificarea erorii. URL-urile sunt scoase înainte de potrivire.
- „Verifică acum” spunea „gata” chiar dacă altă verificare ținea blocajul și nu rulase nimic. Acum spune clar de ce.
- Uptime-ul de pe card venea din ultimele 120 de rânduri ale foii (aproximativ 3 ore la 5 site-uri). Acum vine din contorul pe 7 zile.
- Caseta „Pune o listă” era mereu vizibilă: `.stack-col` bătea atributul `hidden`.
- Panoul nu mai apelează CalendarApp la fiecare refresh de 60 de secunde, pentru că numele calendarului e ținut în proprietăți.

### Schimbat
- Tot ce vede omul e pe românește: panou, Telegram, e-mail, Calendar, foaie de calcul, meniul din Sheets. Fără „OPERATIONAL”, „Trigger”, „Body Guard”.
- Telegram: întâi ce s-a întâmplat și de când, apoi ce poți face, apoi codul tehnic. Problemele grave apar primele.
- Foaia de calcul: antet și valori în română (`FUNCȚIONEAZĂ / PICAT`, `DA / NU`). Rândurile vechi sunt citite și traduse automat.
- Panou: badge-uri colorate pe tip de problemă, motivul căderii pe card, uptime pe 7 zile, media ponderată pe toate site-urile, avertisment roșu dacă nu ai niciun canal de alertă.
- Grafic: culorile seriilor nu mai folosesc galben sau portocaliu, care înseamnă probleme. Mișcarea mouse-ului e limitată la un calcul pe cadru.
- Mobil: toast pe toată lățimea, butoanele din antet se întind; suport pentru `prefers-reduced-motion`.

### Compatibilitate
- Stările v5.1/v5.2 se citesc fără migrare. E-mailul e oprit implicit.
- La prima rulare Google cere permisiunile noi: trimitere e-mail și citirea adresei tale, pentru verificarea de proprietar.

## v5.2 — 2026-12-18

### Adăugat
- **Jurnal de incidente în Google Calendar.** Un incident confirmat apare ca bloc roșu `🔴 PICAT · site`, crește la fiecare verificare și se închide verde `✅ REZOLVAT · site · durată` la revenire. Începe la primul eșec, nu la confirmare, deci lungimea blocului e durata reală a căderii.
- Trei moduri de scriere: calendar dedicat creat automat („Website Monitor — Incidente”), calendarul principal sau orice calendar după ID.
- Card nou în **Configurează**: comutator, alegerea calendarului, salvare cu verificare de acces pe loc, eveniment de test de 15 minute.
- Badge cu incidentele deschise în Calendar, iar KPI-ul „Ceas & Alerte” arată și dacă e activ Calendarul.
- API-uri noi: `apiSaveCalendarSettings(enabled, mode, customId)`, `apiSendTestCalendarEvent()`.
- Starea target-ului ține acum `calendarEventId` și `lastErrorDetails` (detaliul erorii ajunge în descrierea evenimentului).
- `tests/calendar.test.js` (în v5.3 inclus în `tests/monitor.test.js`): 11 teste care rulează `Code.gs` real peste dubluri ale serviciilor Google.

### Schimbat
- Versiunea e 5.2 peste tot: antet, User-Agent `Website-Monitor/5.2`, README, descrierea de deploy.
- E-mailul de autor din antete e acum `c4talin+github.io@googlemail.com`.

### Compatibilitate
- Stările v5.1 se citesc fără migrare; câmpurile noi pornesc `null`.
- Calendarul e **oprit** implicit. Cine nu-l activează nu vede nicio diferență și nu face niciun apel la CalendarApp.
- La prima rulare după update, Google cere o dată permisiunea `calendar`.

### Inspirație
- Website Monitor 5.0 de Amit Agarwal (labnol/website-monitor, MIT). De acolo am luat ideea, codul nu: originalul făcea un eveniment de 0 minute cu `addSmsReminder(0)`, iar SMS-urile din Google Calendar nu mai există din 2019.

## v5.1
- Versiunea de bază primită: planificator 7m peste trigger 1m, `fetchAll` paralel, Soft-404, backoff exponențial, Telegram HTML, audit în Sheets cu retenție 90 de zile, anti-SSRF, UI fără `innerHTML`.
