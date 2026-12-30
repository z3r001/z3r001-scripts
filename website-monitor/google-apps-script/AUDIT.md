# AUDIT — Website Monitor v6.3 → v6.4

Autor: Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)
Data: 2026-12-28 · Obiect: tot proiectul (server, panou, setări rapide, cele 14 limbi, teste, documentație).

Legendă: **P0** critic · **P1** grav · **P2** mediu · **P3** minor · **[CONFIRMAT]** = test care pică dacă reintroduci defectul · **[DOVADĂ LIVE]** = văzut în alertele reale din Gmail.

## 1. Ce s-a întâmplat pe 26–28 decembrie

| Când (ora României) | Ce | Sursa |
|---|---|---|
| 26 dec, 17:38 | E-mail „z3r0.go.ro nu răspunde”; detaliu tehnic „Exception: Expirare: https://z3r0.go.ro/”, așteptat 29 s, motiv „nu e clar” | Gmail [DOVADĂ LIVE] |
| 26 → 28 dec | Nicio verificare timp de aproape 37 de ore | lipsa oricărui e-mail |
| 28 dec, 07:27:45 | E-mail „z3r0.go.ro răspunde din nou după 1 zi și 13 ore”, 200 OK, 757 ms | Gmail [DOVADĂ LIVE] |

Alerta de revenire a funcționat. Problema era că scriptul nu rula: cota zilnică se terminase.

## 2. Constatări

| ID | P | Componentă | Defect | Cauză-rădăcină | Reparat |
|---|---|---|---|---|---|
| Q-01 | P0 | `50_Engine`, `90_Admin` | Cota de 90 min/zi se putea termina la trigger de 1 minut cu un site căzut | Nicio limită pe cel mai rău caz; v6.3 doar rărea site-urile picate și alegea singur pasul | Buget calculat pe cel mai rău caz, înainte de fiecare tură (`fitTargetsIntoBudget`); site-urile care nu încap se amână [CONFIRMAT F6, Q3] |
| Q-02 | P1 | `50_Engine` | Fiecare pornire goală lua blocajul și citea toate setările | Lipsea un drum ieftin pentru „încă nu e timpul” | Poarta din Cache `WM_V64_NEXT_DUE_MS` [CONFIRMAT Q1, Q2] |
| E-01 | P1 | `10_Util.classifyError` | „Exception: Expirare” → „motivul nu e clar” | Mesajele Google sunt traduse în limba contului; codul căuta doar cuvinte englezești | Cuvinte în română + regula duratei (≥ 90 % din timeout = timeout) [CONFIRMAT E1, DOVADĂ LIVE] |
| E-02 | P1 | `10_Util.isGoogleServiceError` | Cota epuizată în altă limbă = „site picat” | Același motiv | Recunoaștere după „urlfetch” rămas fără adrese + fraze în română [CONFIRMAT E2] |
| S-01 | P2 | `31_Transitions` | „Reîncercările” nu schimbau pragul de alertă | Pragul era constantă (2) | Prag = 1 + reîncercări, din setări [CONFIRMAT S2] |
| B-01 | P2 | 62–66, `40_Checks` | Versiunea și tulceni.ro plecau în e-mail, Discord, webhook, User-Agent | Subsoluri și UA construite cu `APP_VERSION` | Doar „Website Monitor”; `version` scos din payload [CONFIRMAT B1] |
| A-01 | P2 | `Index.html`, `Chart.html` | Graficul nu avea text echivalent | Doar `aria-label` generic | Paragraf pentru cititorul de ecran cu fiecare punct, legat prin `aria-describedby` [CONFIRMAT e2e-a11y] |
| A-02 | P2 | `Styles.html` | Contrast sub 4,5:1: site-uri pe pauză (2,4:1), „Șterge” (4,0:1), text secundar în tema întunecată (4,0:1) | `opacity: 0.65` pe card; roșu și gri prea deschise | Pauză = chenar punctat; `--color-danger` #B91C1C; `--color-text-muted` #526075 / #8B98AC [CONFIRMAT axe] |
| A-03 | P3 | `Index.html`, `Core.html` | `aria-selected` pe butoane simple (nepermis) | Atribut de tab fără rol de tab | `aria-current="page"` [CONFIRMAT axe] |
| A-04 | P3 | `Index.html` | Butonul de temă avea alt nume decât textul vizibil | `aria-label` diferit | Numele = textul vizibil [CONFIRMAT axe] |

| O-01 | P2 | `Index.html` | Ordinea setărilor nu urma logica: Telegram înaintea e-mailului, Google Chat ascuns ca format în lista de webhook-uri, intervalul site-ului între coduri și textul așteptat, setările de ritm doar într-o pagină separată | Carduri adăugate pe rând, fără o regulă de ordonare | Ordine de la simplu la avansat, card Google Chat, setările de ritm direct în „Când verifică” [CONFIRMAT e2e-a11y, e2e-ui] |
| G-01 | P2 | 64_Webhook, panou | Google Chat promis în README, dar fără canal propriu și fără sigla de pe card | Preset folosit doar din listă | `67_GoogleChat.gs`: fir pe site, limita de 1 mesaj/s, validare, fără dubluri [CONFIRMAT G1–G3] |

**Verificate și găsite în regulă:** contoarele de stare din panou (nu trec de numărul site-urilor; testul K1 combină un site căzut, unul pe pauză și unul neverificat). Nu există niciun „>” rătăcit în panou sau în setări (căutat în tot textul vizibil). Alerta de revenire, inclusiv după o oprire lungă: testul R1 a trecut, iar alerta live de pe 28 dec a confirmat-o.

## 3. Analiza de recul

- **Alerte mai lente cu valorile implicite.** Cu 10 minute și 2 reîncercări, alerta de cădere pleacă la ~20 min după prima problemă (în v6.3: ~1 min). E alegerea din brief; se schimbă din setări rapide.
- **Site-uri cu interval sub cel al trigger-ului** sunt verificate la fiecare pornire a trigger-ului. Nu mai des.
- **Amânarea** poate întârzia alerta unui site când bugetul e aproape plin. Ordinea „cel mai vechi primul” garantează că fiecare site ajunge la rând.
- **Webhook-uri existente:** `version` a dispărut din corpul generic. `X-WM-Signature` și `X-WM-Signature-V2` sunt calculate la fel. Un șablon custom cu `{{version}}` se salvează în continuare și dă text gol.
- **Culori:** roșul și griul din tema luminoasă sunt mai închise. Nicio altă schimbare vizuală.

## 4. Validare

| Comandă | Rezultat |
|---|---|
| `node tests/monitor.test.js` / `dist` | [PASS] 61/61 pe ambele |
| `node tests/regression.test.js` | [PASS] 33/33 pe v6.4 · pe originalul v6.2: 25 picate, așa cum trebuie |
| `node tests/e2e-a11y.js` | [PASS] 20/20 (axe WCAG 2.1 AA: panou în ambele teme + setări; tastatură, focus, aria-live, contoare, ordinea setărilor, Google Chat) |
| `python3 tests/e2e-ui.py` | [PASS] 19/19 |
| `node tests/e2e-panel.js ro` | [PASS] 6/6 |
| `node tests/i18n-check.js`, `node tests/i18n-audit.js` | [PASS] 14 limbi, aceleași chei |
| `node cloudflare/tests/runtime.test.mjs` | [PASS] 6/6 (SHA-256 și HMAC identice cu Node, ZIP verificat cu unzip, ora României, e-mailul spre send_email) |
| `node cloudflare/tests/worker.test.mjs` | [PASS] 15/15 în workerd: parolă, blocaj, panou, setări rapide, API, cădere și revenire, timeout, Google Chat, semnătură webhook, cron, log, stocare |
| `node cloudflare/tests/e2e-worker.mjs` | [PASS] 5/5 în Chromium: intrare, site nou, verificare, Calendar ascuns, ieșire, axe WCAG |
| Worker urcat pe Cloudflare | [NOT RUN] nu am urcat nimic în contul tău |
| Deploy și verificare pe proiectul live | [NOT RUN] fără browser legat în sesiune (extensia de browser neconectată, browserul din aplicație indisponibil) |

---

# Audit și reparații — Website Monitor v6.2 → v6.3 (20 decembrie 2026)

**Autor proiect:** Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
**Ce am verificat:** tot codul din foaia „Script complet” (21 de module + 14 limbi, 12 369 de rânduri) și tot panoul din „Index complet” (4 097 de rânduri), adică întregul v6.2.
**Cum:** am citit fiecare modul, apoi am rulat codul ADEVĂRAT într-un simulator de Google Apps Script (`tests/gas-sim.js`), am provocat fiecare problemă, am reparat-o și am rulat aceleași teste pe ambele versiuni. Panoul a fost încărcat într-un Chromium adevărat.

---

## Pe scurt

| Verificare | v6.2 (originalul din foaie) | v6.3 (reparat) |
|---|---|---|
| `node tests/monitor.test.js` | **5/22** | **22/22** |
| `node tests/i18n-audit.js` | PASS | PASS |
| `node tests/e2e-ui.js` (ro, en, de) | — | 6/6 în fiecare limbă |
| `node --check` pe Code.gs | PASS | PASS |
| Așteptare pe zi, 1 site căzut, trigger real | **720 min** (Google oprește scriptul după ~3 h) | 25–35 min |

Cele 5 teste care trec pe v6.2 sunt cele de control (fluxul normal), deci ce mergea, merge în continuare.

---

## Problemele găsite și ce am făcut cu fiecare

| # | Gravitate | Problema, pe românește | v6.3 |
|---|---|---|---|
| F0 | **P0** | Trigger-ul de timp trimite un obiect-eveniment; codul îl citea ca „verifică tot acum”. Fiecare site era verificat **în fiecare minut**, intervalul tău (10 min) era ignorat. | Reparat |
| F6 | **P1** | Cota Google de 90 de minute pe zi se termină în timpul unei căderi; scriptul e oprit până a doua zi. | Reparat |
| F7 | P2 | Când Google refuză cererea (cotă epuizată), scriptul zicea că site-ul tău a picat și trimitea e-mail fals. | Reparat |
| F1 | P2 | Telegram: la multe căderi deodată, o bucată reușită de mesaj se retrimitea la fiecare tură. | Reparat |
| F2+F3 | P2 | Memoria rapidă (Cache) putea ține o stare veche și o prefera. Un site șters și readăugat nu mai trimitea alerta de cădere. | Reparat |
| F4+F5 | P2 | Panoul salva peste o verificare în curs: site-ul șters reapărea, reset-ul era anulat. | Reparat |
| F9 | P2 | Intervalul se măsura de la SFÂRȘITUL verificării: un site lent sărea un interval întreg. Găsit în timpul reparațiilor. | Reparat |
| F8 | P3 | Un site oprit din panou cât era picat raporta la repornire „a fost picat 21 de zile”. | Reparat |
| M1 | P3 | Semnătura HMAC fără set de caractere explicit (alertele au diacritice). | Reparat: UTF-8 |
| M2 | P3 | Semnătura fără oră: o cerere prinsă putea fi retrimisă. | Reparat: `X-WM-Timestamp` + `X-WM-Signature-V2` |
| M3 | P3 | Foaia „Setări” spunea că merge doar domeniul; panoul îl refuza (câmpul era `type="url"`). | Reparat |
| M4 | P3 | E-mailul nu se putea opri dacă în câmp era o adresă greșită. | Reparat |
| M5 | P3 | Salvarea unui webhook custom răspundea „ocupat” după 5 s cât rula o verificare. | Reparat: panoul așteaptă până la 30 s |
| M6 | P3 | Logul de curățare scria „90 days” fix, chiar dacă schimbai setarea. | Reparat |
| M7 | P3 | Creditul din cod era `c4talin+github.io@googlemail.com`. | Reparat: `c4talin+github.io@googlemail.com` peste tot |
| M8 | P3 | Instrucțiunile spuneau „până la 5 webhook-uri”; codul permite 10. | Reparat în documentație |
| M9 | P3 | `appsscript.json` nu era în foaia de calcul; nu se putea verifica setarea web app-ului. | Adăugat: Execute as Me, doar proprietarul |
| R1 | P3 | Anti-SSRF verifică doar numele, nu adresa la care duce (`127.0.0.1.nip.io` trece). | Risc acceptat, vezi `KNOWN_ISSUES.md` |
| R2 | P3 | Alerta e „livrată” dacă ajunge pe UN canal; celelalte canale nu o mai reîncearcă. | Comportament păstrat, documentat |

---

## Detaliile, una câte una (înainte → după)

### F0 — P0 — Trigger-ul verifica totul în fiecare minut
- **Unde:** `50_Engine.gs`, `executeBatch(forceAll = false, …)`.
- **Mecanism:** documentația Google („Time-driven events”) spune că un trigger de timp cheamă funcția cu un obiect: `{authMode, day-of-month, …, triggerUid, year}`. Obiectul ajungea în `forceAll` și era „adevărat”.
- **Dovadă:** site la 10 minute, 30 de minute de trigger → v6.2: **30** de verificări, v6.3: **3**. Cu un site căzut pe timeout, v6.2 aștepta 720 de minute pe zi: după vreo 3 ore Google oprea scriptul până a doua zi.
- **Efecte colaterale în v6.2:** reverificarea de confirmare nu exista practic; statistica zilnică număra 1 440 de verificări pe site; cât rula o tură lungă, tura următoare arunca „ocupat” și apărea ca execuție eșuată în Apps Script.
- **Reparație:** doar un `true` adevărat forțează (`forceAllArg === true`), doar un text e nume de site. Butoanele din panou și meniul trimit deja `true`, deci nu se schimbă nimic pentru ele.

### F6 — P1 — Cota zilnică de 90 de minute
- **Unde:** `00_Config.gs` (timeout), `40_Checks.gs`, `30_State.gs`, `50_Engine.gs`, `90_Admin.gs`.
- **Reparație, în straturi:**
  1. timeout 30 → **20 s**; un site deja anunțat ca picat primește **10 s** (vrem doar să aflăm dacă a revenit);
  2. trigger-ul se pune la **5 minute** când toate intervalele sunt de minim 10 și se împart la 5 (10 min → 288 de porniri pe zi în loc de 1 440); se reface singur când schimbi lista;
  3. **guvernator**: numără minutele de verificare pe ultimele 24 de ore; peste 45 de minute, site-urile deja anunțate ca picate se verifică o dată la 20 de minute (40 la 4–6 site-uri picate, și tot așa).
- **Dovadă (zi întreagă de cădere, trigger real):** 1 site la 7 min = 35 min; 1 site la 10 min = 25 min; 3 site-uri la 7 min = 66 min. Toate sub 90.

### F7 — P2 — Eroarea lui Google luată drept cădere
- **Reparație:** `isGoogleServiceError()` recunoaște „Service invoked too many times”, „Bandwidth quota exceeded”, „A server error occurred” etc. Tura e „neverificată”: starea, statistica și alertele rămân neatinse; în log apare un avertisment.
- **Dovadă:** cotă epuizată 3 ture la rând → stare `OPERATIONAL`, 0 e-mailuri (v6.2: `UNAVAILABLE`, e-mail „zeta is down”).
- **Ce n-am pus în listă:** „Unexpected error”. UrlFetch îl dă și când serverul tău închide conexiunea urât, deci rămâne o cădere reală.

### F1 — P2 — Telegram
- **Reparație:** `formatTelegramParts()` întoarce fiecare bucată cu site-urile din ea; livrarea se numără pe bucată, cum făcea deja Discord. Bucățile nu se mai taie niciodată la mijloc (o tăietură într-un `<b>` făcea Telegram să refuze tot mesajul).
- **Dovadă:** 30 de site-uri, a doua bucată refuzată mereu → primul site a ajuns o dată (v6.2: de 4 ori).

### F2 + F3 — P2 — Cache vs. Properties
- **Reparație:** fiecare stare are `savedAtMs`; câștigă cea mai nouă, la egalitate Properties. O stare ștearsă din Properties nu se mai ia din Cache. `pruneOrphanedStates` golește și Cache-ul. Dacă scrierea în Cache pică, cheile se șterg din Cache.
- **Dovadă:** Properties 1 eșec → motorul citește 1 (v6.2: 0). Site șters și readăugat → `OPERATIONAL/OPERATIONAL` (v6.2: `UNAVAILABLE/UNAVAILABLE`, alerta de cădere nu mai pleca).

### F4 + F5 — P2 — Blocaj la salvările din panou
- **Reparație:** `apiSaveTargets` și `apiResetStates` trec prin `withScriptLock()`, același blocaj ca motorul; panoul așteaptă până la 30 s.

### F9 — P2 — Interval măsurat de la sfârșit
- **Reparație:** starea ține `lastCheckStartMs`, iar planificatorul măsoară de la pornirea verificării.
- **Dovadă:** site lent (19 s), interval 10 min, trigger la 5 min → verificat la 0, 10, 20, 30 (v6.2: sărea sloturi).

### F8 — P3 — Pauza
- **Reparație:** la oprirea unui site picat, `pauseStatesOfDisabledTargets()` închide căderea: blocul din Calendar se termină la ultima verificare care l-a văzut picat, contoarele se golesc, statistica zilnică rămâne; la repornire site-ul e verificat imediat.
- **Dovadă:** picat → oprit → repornit după 21 de zile → 0 alerte de revenire, durata 0, blocul din Calendar de câteva minute (v6.2: „It was down for 21 days”).

---

## Analiza de recul (ce altceva s-a schimbat)

| Schimbare | Ce afectează | Verificat de |
|---|---|---|
| Trigger la 5 min pentru intervale de 10+ | Confirmarea unei căderi vine la tura următoare (≤5 min), nu după 1 min. Alerta de cădere pleacă la ~5–10 min de la primul eșec în loc de ~1–2 min. Pentru intervalul implicit de 7 min, trigger-ul rămâne la 1 min. | N1, N2 |
| Timeout 20 s / 10 s | Un site care răspunde abia după 20 s e considerat picat (în v6.2 după 30 s). | N8, C1 |
| Tura „neverificată” | O zi întreagă cu cota UrlFetch epuizată nu mai produce nicio alertă, nici reală. Rămâne avertismentul în log. | F7 |
| Guvernator | Peste 45 min/24 h, revenirea unui site picat se află cu întârziere de până la 20+ minute. | N3, F6 |
| `savedAtMs`, `lastCheckStartMs` în stare | Stările v6.2 fără câmpuri se citesc normal (valoare 0). Fără migrare. | F2, C3 |
| Antete noi la webhook | Receptorii vechi le ignoră; `X-WM-Signature` e identic. | N5 |
| `withScriptLock` în panou | Salvarea poate aștepta până la 30 s cât rulează o verificare. | F4, F5 |

---

## Validarea

| Comandă | Rezultat |
|---|---|
| `node tools/build-dist.js` | build reproduce bit cu bit foaia v6.2 când e rulat pe sursa v6.2 |
| `node --check` pe `dist/Code.gs` | PASS |
| `node tests/monitor.test.js` | 22/22 PASS |
| `node tests/monitor.test.js tests/baseline/Code-v6.2-original.gs` | 5/22 (doar controalele) |
| `node tests/i18n-audit.js` | PASS: 14 limbi, 450 de chei folosite, zero lipsă |
| `node tests/e2e-ui.js ro|en|de` | 6/6 PASS în fiecare (Chromium + Playwright) |
| `shellcheck install/termux-install.sh` | PASS |
| Rulare pe un cont Google adevărat | **NOT RUN**: sesiunea asta nu are cont Google |
| Instalatorul pe un telefon cu Termux | **NOT RUN**: comenzile clasp sunt cele din documentația oficială |

Simulatorul imită Google cât folosește codul. Timpii din F6 sunt timp de așteptare simulat; costul unei porniri goale a trigger-ului e **[PRESUPUNERE: ~0,5 s]**.

## Starea finală

Toate defectele P0–P2 și cele P3 reparabile sunt reparate și acoperite de teste. Ce rămâne e scris în `KNOWN_ISSUES.md`. Versiunea e 6.3 peste tot: cod, panou, alerte, e-mail, Calendar, documentație și foaia de calcul.


---

# AUDIT — Website Monitor v6.2

Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
Data: 2026-12-19 · Obiect: tot proiectul. Două treceri: a mea (cu documentația oficială deschisă) și a unui auditor independent (ARGUS) care a citit tot codul fără să-l modifice, apoi a reverificat reparațiile.

Legendă: **P0** critic · **P1** grav · **P2** mediu · **P3** minor · **[CONFIRMAT]** = test care pică dacă reintroduci defectul.

## 1. Surse oficiale verificate (zero „din memorie”)

| Afirmație folosită în cod | Sursă |
|---|---|
| `wait=true`; fără el 204 și mesajul nesalvat nu dă eroare | Discord `resources/webhook.mdx`, Execute Webhook |
| 10 embed-uri, 6000 de caractere totale, title 256, description 4096, field.value 1024, 25 câmpuri | Discord `resources/message.mdx`, Embed Limits |
| `allowed_mentions` implicit în webhook-uri = doar utilizatori; `parse` / `roles` / `users` | Discord `message.mdx`, Allowed Mentions |
| `SUPPRESS_NOTIFICATIONS = 1 << 12`; flags permise în webhook | Discord `message.mdx`, Message Flags; `webhook.mdx` |
| 429 cu `retry_after` (secunde, zecimale) în corp și `Retry-After` în antet | Discord `topics/rate-limits.mdx` |
| `timeoutSeconds` (implicit 360), `followRedirects`, `muteHttpExceptions`, `escaping` | Referința `UrlFetchApp.fetch(url, params)` |
| URL maximum 2082 de caractere (referință) / 2 KB (cote) → folosim 2048 | Referința `UrlFetchApp` + pagina de cote Apps Script |
| Properties: 9 KB pe valoare, 500 KB pe magazin | Pagina de cote Apps Script |

## 2. Constatări v6.2

| ID | P | Unde | Defect | Rezolvare | Dovadă |
|---|---|---|---|---|---|
| E1 | P1 | `64_Webhook` (preset Discord, din v6.0) | Tăia la 10 embed-uri și marca restul livrate; peste 6000 de caractere, Discord dădea 400 la nesfârșit | Delegare la `deliverDiscord` (împărțire după ambele limite) | 25 de site-uri, card și preset, niciunul pierdut [CONFIRMAT] |
| E2 | P1 | preset Discord | Fără `wait=true`: un mesaj nesalvat era socotit livrat | `?wait=true` mereu | mutație: fără el, 3 teste pică [CONFIRMAT] |
| E3 | P2 | `40_Checks`, toate canalele | Fără `timeoutSeconds`: o cerere putea ține 360 s | 30 s verificări, 15 s alerte | test `timeoutSeconds` [CONFIRMAT] |
| E4 | P2 | `50_Engine` + canale (ARGUS #3) | Faza de alerte fără limită de timp: rularea putea trece de 6 min înainte de salvare, deci alerte retrimise la fiecare tură | Termen la 270 s, verificat înaintea fiecărui canal, cereri și reîncercări; starea salvată înainte de Calendar | mutație pe `hasSendBudget` [CONFIRMAT] |
| E5 | P2 | `64_Webhook` (ARGUS #2) | Livrarea parțială a unui preset (ntfy 2 din 3) era aruncată → retrimitere | Livrare pe site, reuniune pe toate webhook-urile | mutație [CONFIRMAT] |
| E6 | P2 | preset Discord (ARGUS #1) | `thread_id` din adresă pierdut | `discordThreadFromUrl` | test [CONFIRMAT] |
| E7 | P2 | stocare (nou, la lista de 10) | 10 șabloane într-o singură setare ar fi depășit 9 KB | O cheie pe webhook + index; verificare de octeți la salvare, și la preset-uri | test 9 KB [CONFIRMAT] |
| E8 | P3 | `10_Util` (ARGUS #4) | IPv6 literal cu aliasuri interne (`[::ffff:a9fe:a9fe]` = metadata) și `.internal` acceptate | Refuzate | 7 adrese [CONFIRMAT] |
| E9 | P3 | `65` (ARGUS #5, #6, #7) | Antet secret dus la redirect / la server nou; `Content-Type`, `User-Agent` dublabile | `followRedirects:false` cu antet; păstrare doar pe același server; antete interzise | test [CONFIRMAT] |
| E10 | P3 | `65`, `66` (ARGUS #8, #9, #12) | Adresa nu se putea șterge; GET ștergea șablonul; Discord nu se putea opri cu ID gol | „-” șterge; șablonul rămâne; oprirea nu mai validează ID-ul | teste [CONFIRMAT] |
| E11 | P3 | dedupe (ARGUS #10) | `discordapp.com` ≠ `discord.com` → mesaj dublu | Comparare pe `{id, token, fir}` | test [CONFIRMAT] |
| E12 | P3 | vederi webhook (ARGUS #11) | Durata unui lot `fetchAll` raportată ca timp de răspuns | 0 când e durată de lot | test [CONFIRMAT] |
| E13 | P3 | re-audit ARGUS | Telegram putea reîncerca după termen; intrare fără adresă își pierdea numele/șablonul; index fără lock; câmp GET orfan peste adresa ascunsă | Verificare de termen pe fiecare reîncercare (termen coborât la 270 s); câmpurile păstrate; lock; explicație în loc de inserare | teste unitare + E2E [CONFIRMAT] |

## 3. Analiza de recul

- **Preset-urile** se comportă la fel pentru cine are totul în regulă; diferă doar când ceva pică parțial (acum corect) sau când rularea e lentă (acum amânată, nu tăiată de Google).
- **`isValidHttpUrl`** mai strict: site-urile cu IPv6 scris direct nu mai pot fi adăugate (rar; documentat în KNOWN_ISSUES W8). Domeniile și IPv4 publice rămân neschimbate.
- **Webhook-ul custom din v6.1** se citește fără migrare și e mutat în listă la prima salvare (test).
- **Lock la salvarea webhook-urilor custom**: dacă rulează o verificare, salvarea așteaptă max. 5 s, apoi spune clar de ce (KNOWN_ISSUES W9).
- **Cost:** +1 setare pe webhook custom, +2 cereri nimic altceva; UI fără JS pe drumul fierbinte (navigarea folosește `IntersectionObserver`).

## 4. Validare

| Verificare | Rezultat |
|---|---|
| `node tests/monitor.test.js` (src și dist) | [PASS] 61/61 |
| `node tests/i18n-check.js src` și `dist` | [PASS] 14 limbi × 544 chei, 0 lipsă, 0 parametri greșiți |
| `python3 tests/e2e-ui.py` (Chrome real: click, tastatură, formulare, apeluri spre server, 3 limbi, 390 px, „reduce motion”, id-uri unice) | [PASS] 19/19 |
| Mutații intenționate (6) pe reparațiile critice | [PASS] fiecare prinsă de cel puțin un test |
| ARGUS: audit + re-audit independent | 0 P0/P1; toate constatările închise |
| Rulare pe Google, Discord și webhook-uri reale | [NOT RUN] cere contul și adresele tale; butoanele „Trimite un test” fac exact verificarea asta |

## 5. Stare finală

E1–E13 reparate și acoperite de teste. Ce rămâne acceptat conștient e în `KNOWN_ISSUES.md` (D1–D4, T1, W1–W9, G1–G4).

---

## Istoric: auditul v6.1

Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
Data: 2026-12-18 · Obiect: tot proiectul (backend, panou, e-mail, pachetul grafic, teste, build), nu doar piesele noi.

Legendă: **P0** critic · **P1** grav · **P2** mediu · **P3** minor.
**[CONFIRMAT]** = dovedit prin test sau execuție · **[NEVERIFICAT]** = cere contul Google real.

## 1. Inventar

- Backend: Apps Script V8, 20 de module `.gs` (nou: `65_CustomWebhook`) + 14 pachete de limbă (475 de chei fiecare).
- Panou: `Index.html` + `ui/Styles`, `ui/StylesV6`, `ui/StylesV61` (nou) + `ui/Icons` (sprite generat, nou) + 6 module JS într-un singur IIFE.
- Grafică: `assets/brand/` + generatorul `tools/build-brand.py`.
- Flux nou: tura → registrul de canale → `customhook` → `buildCustomHookRequest` → `fetchHookWithRetry` (drum comun cu preset-urile).

## 2. Constatări și rezolvări (v6.1)

| ID | P | Unde | Defect | Mecanism și impact | Rezolvare | Dovadă |
|---|---|---|---|---|---|---|
| C1 | P2 | `10_Util.isValidHttpUrl` | IP-uri deghizate trec drept domenii | `https://0x7f.0.0.1/`, `https://127.1/` treceau regex-ul de domeniu; CGNAT `100.64/10` nu era blocat. UrlFetch rulează în cloud-ul Google, deci impactul e limitat, dar validarea mințea | Ultima etichetă trebuie să înceapă cu literă; `100.64/10` respins | test „webhook doar https…”, 4 adrese noi + 2 de control [CONFIRMAT] |
| C2 | P3 | `64_Webhook` | Adresa completă a webhook-ului ajungea în loguri | Excepțiile UrlFetch conțin URL-ul, cu cheia IFTTT / tokenul Discord. Logurile sunt doar ale proprietarului, dar sunt păstrate și pot fi capturate | `fetchHookWithRetry` înlocuiește adresa cu masca în mesajul de eroare | test „eroarea nu dezvăluie adresa” verifică și mesajul, și logul [CONFIRMAT] |
| C3 | P2 | `assets` (pachet grafic) | Monograma desena „PM”, nu „WM” | Path-ul SVG avea un P (bara + bucla) în loc de W. Logo-ul greșit ar fi ajuns în panou, e-mail și favicon | W redesenat pe aceeași grilă și grosime | randare [CONFIRMAT] |
| C4 | P2 | `assets/icons` | 5 perechi de PNG identice | `online.png` = `offline.png`, `telegram.png` = `timer.png`, `sheets.png` = `shield.png`, `bell.png` = `body-guard.png`: oricine folosea PNG-urile afișa starea greșită | PNG-urile se randează din SVG, nu se copiază | `md5sum`: 0 duplicate, în afară de aliasul declarat [CONFIRMAT] |
| C5 | P3 | `assets/icons` | „offline” și „warning” erau verzi | Roșul care e verde minte; daltoniștii nu aveau nici formă, nici culoare | Culori semantice în generator; în panou, iconița vine din `currentColor` | randare [CONFIRMAT] |
| C6 | P3 | `og-image.png`, `logo-horizontal` | Titlu dublat suprapus, subsol tăiat, slogan „TELEGRAM ALERTS” depășit | Previzualizarea la share arăta stricat | Reparat (titlu unic, subsol rescris), slogan actualizat | randare [CONFIRMAT] |
| C7 | P1 | `ui/js/Core` (prins în timpul lucrului) | `const SVG_NS` declarat a doua oară | Toate modulele stau în același `<script>`: o declarație dublă = `SyntaxError` = panou complet gol | Declarația scoasă; **test nou** care compilează exact scriptul primit de browser | testul pică dacă reintroduci dublura, verificat [CONFIRMAT] |
| C8 | P2 | `65_CustomWebhook` (prins în timpul lucrului) | `"cod": {{http}}` refuzat; `{{site}} e picat` tratat ca JSON | Proba de validare dădea text și câmpurilor numerice; orice corp care începe cu `{` era luat drept JSON | Câmpurile numerice primesc la probă un număr; JSON = începe cu `[` sau cu `{` neurmat de `{` | 2 teste [CONFIRMAT] |
| C9 | P3 | `ui/StylesV61` | Cursorul tab-urilor depinde de `:has()` | Fără `:has()`, cursorul ar fi rămas pe „Panou” chiar cu „Setări” activ | `@supports selector(:has(a))`; altfel evidențierea clasică | inspecție [CONFIRMAT] |

**Webhook custom — suprafața de atac verificată:** domeniu construit din date (blocat), schemă `http` (blocată), adrese interne (blocate, după randarea cu valori-capcană), antete periculoase și CR/LF (blocate), câmpuri necunoscute (blocate), JSON invalid (blocat la salvare), secrete în browser (niciodată), secrete în log (mascate), configurație coruptă în Properties (nu trimite nimic). Fiecare are test.

## 3. Analiza de recul

- **Webhook-urile cu preset** trec acum prin `fetchHookWithRetry`. Același comportament (2 încercări, fără retry pe 4xx în afară de 429, semnătură identică); testele v6.0 de HMAC, IFTTT, ntfy, Discord, Slack trec neschimbate.
- **`isValidHttpUrl` mai strict** se aplică și site-urilor monitorizate. Un site cu adresă IP publică (`https://8.8.8.8/`) trece în continuare; un TLD real începe mereu cu literă (inclusiv `xn--…`). Nicio adresă legitimă pierdută.
- **`createBadge` / `setBadge`** construiesc acum iconița în loc de punct. Variantele fără iconiță (`muted`) păstrează punctul. Niciun cod nu citea textul insignei.
- **Titlurile cu iconiță** au textul mutat într-un `<span data-i18n>`: traducerea nu mai șterge iconița. Titlul editorului (`#editor-heading`), schimbat din JS, a rămas fără iconiță intenționat.
- **Cost:** sprite ~5 KB, stratul CSS ~18 KB (necomprimat), 30 de chei × 14 limbi în dicționar. O singură animație infinită (punctul viu) + respirația insignei „Merge”; zero JS adăugat pe drumul fierbinte.

## 4. Validare

| Verificare | Rezultat |
|---|---|
| `node tests/monitor.test.js` (src) | [PASS] 46/46 |
| `node tests/monitor.test.js dist` | [PASS] 46/46 |
| `node tests/i18n-check.js src` și `dist` | [PASS] 14 limbi × 475 chei, 0 lipsă, 0 parametri greșiți |
| Chrome (Playwright): panou en/ro, 1440 și 390 px, temă întunecată și luminoasă, Panou + Setări | [PASS] 0 erori în consolă |
| Chrome: e-mailul de test ro, logo nou | [PASS] |
| `python3 tools/build-brand.py` | [PASS] 16 iconițe + alias, sprite, logo-uri |
| Rulare pe Google, `clasp push`, apel real spre un webhook custom | [NOT RUN] cere contul tău; butonul „Trimite un test” din card face exact verificarea asta |

## 5. Stare finală

C1–C9 reparate și acoperite de teste sau de randare. Riscurile acceptate sunt în `KNOWN_ISSUES.md` (W1–W5, G1–G4).

---

## Istoric: auditul v6.0

Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
Data: 2026-12-18 · Obiect: întreg proiectul după modularizare (`src/` complet, `dist/`, instalator), nu doar piesele noi.

Legendă: **P0** critic · **P1** grav · **P2** mediu · **P3** minor.
**[CONFIRMAT]** = dovedit prin test sau execuție · **[NEVERIFICAT]** = cere contul Google real.

### 1. Inventar

- Backend: Apps Script V8, 19 module `.gs` + 14 pachete de limbă, un spațiu global comun. Servicii: UrlFetch, Properties, Cache, Lock, Spreadsheet, Calendar, Mail, Session, Utilities.
- Frontend: `Index.html` (schelet templated) + `ui/Styles`, `ui/StylesV6` + 6 module JS incluse într-un singur IIFE.
- Flux: trigger 1 min → `executeBatch` → planificator → fetch → mașina de stări → **registrul de canale** (Telegram, e-mail, webhook) + Calendar → stare în Properties/Cache → jurnal neutru în Sheet → traducere la afișare.
- Verificare: `tests/monitor.test.js` (38 de teste, modulele reale, încărcate ca scripturi separate ca în Apps Script), `tests/i18n-check.js` (paritatea limbilor), randare reală în Chrome a panoului (en, ro, el; 390 px și 1366 px; temă întunecată și luminoasă) și a e-mailului (en, ro, de).
- [NEVERIFICAT] Rularea pe serverele Google și instalatorul `clasp` (cer contul tău).

### 2. Constatări și rezolvări

| ID | P | Unde | Defect | Mecanism și impact | Rezolvare | Dovadă |
|---|---|---|---|---|---|---|
| B1 | P1 | modularizare | Risc de ordine de încărcare | Apps Script rulează fișierele în ordinea din proiect. Un apel cross-file la nivel de fișier (de exemplu `t()` într-o constantă) crapă tot dacă ordinea se schimbă după un copy-paste | Regula „la nivel de fișier doar declarații”; pachetele de limbă se înregistrează în `globalThis.WM_I18N` | 40 de ordini aleatoare, 0 erori [CONFIRMAT] |
| B2 | P1 | webhook | URL-urile conțin chei secrete (IFTTT, Make, Discord) | Trimise în panou, ar fi ajuns în DOM, istoric de browser, capturi de ecran | Panoul vede doar varianta mascată; un rând neatins pleacă doar cu indexul (`keep`) | testele „URL-ul webhook nu ajunge…” și „keep” [CONFIRMAT] |
| B3 | P1 | webhook | SSRF prin URL ales de utilizator | Un `http://192.168…` sau `localhost` ar fi lovit infrastructura Google/rețeaua | Doar `https` + validatorul anti-SSRF existent | test cu 5 adrese interzise [CONFIRMAT] |
| B4 | P2 | jurnal | Valori traduse scrise în foaie | Schimbarea limbii ar fi amestecat „PICAT” cu „DOWN” în aceeași coloană și ar fi stricat statisticile | Foaia ține coduri neutre, traducerea se face la citire; textele v5.3 sunt recunoscute | test „în foaie stau coduri neutre” [CONFIRMAT] |
| B5 | P2 | HMAC | Apps Script întoarce byte-uri cu semn (−128…127) | O conversie naivă în hex ar produce semnături greșite, refuzate de verificator | `b < 0 ? b + 256 : b` | test: semnătura egală cu `crypto` din Node, pe dublura care imită byte-urile cu semn [CONFIRMAT] |
| B6 | P2 | panou | Boot JSON injectat în `<script>` | Un `</script>` sau U+2028 într-o traducere ar fi spart pagina | Escapare `<`, U+2028, U+2029 | test „boot JSON” [CONFIRMAT] |
| B7 | P2 | panou | Etichete de buton scrise ca text | După schimbarea limbii, un buton ieșit din „ocupat” revenea în limba veche | Butoanele își țin cheia (`data-i18n`); `setButtonBusy` re-traduce | schimbare live în 6 limbi, 0 chei brute pe ecran [CONFIRMAT] |
| B8 | P2 | i18n | Plural greșit la „{k} din {n} webhook-uri” | Forma era aleasă după numărul greșit | Pluralul urmează totalul (`{n}`), reușitele sunt `{k}` în toate limbile | `i18n-check` [CONFIRMAT] |
| B9 | P3 | e-mail | SVG cerut pentru grafică | Gmail web și aplicația nu afișează SVG în e-mail | PNG inline prin `cid:` (fără atașamente vizibile); SVG pur în panou, unde merge | caniemail + randare [CONFIRMAT] |
| B10 | P3 | e-mail | Cardul de link când nu există foaie | Ar fi trimis un link mort | Cade pe atașament CSV, iar panoul explică de ce | test „fără foaie” [CONFIRMAT] |
| B11 | P3 | cs.gs | Typo „Použávám” | Text greșit în cehă | „Používám” | inspecție |
| B12 | P3 | loguri | Amestec română/engleză | Greu de căutat în Executions | Toate logurile tehnice în engleză | grep pe `src/` [CONFIRMAT] |

### 3. Analiza de recul

- **Foaia veche (v5.3, în română)** se citește: `normalizeAuditStatus`, `normalizeErrorTypeCode` acceptă ambele forme. Antetul se rescrie în limba curentă la prima scriere.
- **Calendarul dedicat vechi** e găsit după numele vechi și refolosit (test).
- **Setarea veche de e-mail** `attach=true` devine `both` (test).
- **Cost:** dicționarul de ~445 de chei intră în pagina panoului (aproximativ 40 KB necomprimat). Acceptabil pentru un panou privat; se încarcă o dată, fără apel suplimentar.

### 4. Validare

| Verificare | Rezultat |
|---|---|
| `node tests/monitor.test.js` (src) | [PASS] 38/38 |
| `node tests/monitor.test.js dist` | [PASS] 38/38 |
| `node tests/i18n-check.js src` | [PASS] 14 limbi × 445 chei, 0 lipsă, 0 parametri greșiți |
| `node --check` pe JS-ul panoului asamblat | [PASS] |
| Chrome headless: panou en/ro/el, 390 și 1366 px | [PASS] 0 erori în consolă |
| Chrome headless: e-mail en/ro/de | [PASS] |
| Rulare pe Google, instalator `clasp` | [NOT RUN] cere contul tău |

### 5. Stare finală

Toate constatările P1–P3 de mai sus sunt reparate și acoperite de teste. Riscurile rămase sunt în `KNOWN_ISSUES.md`.
