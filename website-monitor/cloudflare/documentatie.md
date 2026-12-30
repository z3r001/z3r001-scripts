# Documentație tehnică — Website Monitor v6.4

Autor: Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)

Partea −3: ce aduce v6.4 (plafonul de cotă, setările rapide, mesaje fără marcă, accesibilitate). Partea −2: ce a adus v6.2 (Discord, listă de webhook-uri custom, termen de trimitere, setări în ordine logică). Partea −1: ce a adus v6.1 (webhook custom, identitatea vizuală, anti-SSRF). Partea 0: ce a adus v6.0 (module, limbi, canale, webhook-uri, instalare). Părțile I și II, mai jos, descriu e-mailul, statisticile și Calendarul; logica lor a rămas aceeași, doar textele trec acum prin `t()`.

# Partea −3 — v6.4

## Q1. De ce se termina cota

Google dă unui cont personal 90 de minute pe zi de rulare din trigger-e. În v6.2 trigger-ul de un minut primea un obiect-eveniment pe care codul îl citea ca „verifică tot”, deci fiecare pornire verifica toate site-urile. Un site căzut care tace consumă tot timeout-ul (30 s): 1 440 de porniri × 30 s = 12 ore pe zi. Cota se termina după vreo 3 ore, iar scriptul stătea până a doua zi.

## Q2. Plafonul (`30_State.gs`)

- `workBudgetMs(interval)` = 90 min − 10 min rezervă − (porniri pe zi × 1,5 s). Ultimul termen plătește pornirile goale.
- `fitTargetsIntoBudget()` ia site-urile scadente, cele mai vechi primele, și le adaugă cât timp suma timeout-urilor + 15 s regie încape în ce a rămas din buget. Restul sunt amânate, nu uitate.
- Peste 60 % din buget, site-urile picate sunt verificate mai rar (la 20 de minute), ca să rămână loc pentru cele sănătoase.
- Minutele folosite stau în `WM_V63_RUNTIME_24H`, pe ore, pentru ultimele 24.

## Q3. Poarta (`WM_V64_NEXT_DUE_MS`, în Cache)

La finalul fiecărei ture scriptul scrie când e următoarea verificare. O pornire care vine mai devreme citește doar această valoare și iese: fără blocaj, fără Properties, cam o zecime de secundă. Orice schimbare din panou (site-uri, setări, reset) șterge poarta, ca schimbarea să se vadă la tura următoare.

## Q4. Setările rapide (`15_MonitorSettings.gs`, `Settings.html`)

| Setare | Cheie în Script Properties | Implicit | Limite |
|---|---|---|---|
| Interval de verificare | `MONITOR_INTERVAL_MINUTES` | 10 | 1, 5, 10 |
| Timeout de fetch | `FETCH_TIMEOUT_SECONDS` | 10 | 1–30 s |
| Reîncercări de confirmare | `CONFIRMATION_RETRIES` | 2 | 0–5 |

`saveMonitorSettings()` cere proprietarul, validează pe server (aceleași limite ca în pagină), scrie sub blocaj și refă trigger-ul. Pragul de cădere = 1 + reîncercări. Un site deja picat primește timeout-ul cel mai mic dintre setare și 10 s.

`doGet(e)` verifică întâi proprietarul, apoi servește `?page=settings` sau panoul.

## Q5. Ce pleacă în afară

Mesajele trimise (e-mail, Calendar, Telegram, Discord, webhook, webhook custom) și User-Agent-ul („Website-Monitor”) nu conțin versiunea sau tulceni.ro. `APP_VERSION` rămâne doar în panou și în API-ul panoului. Testul B1 trimite o cădere și o revenire pe toate canalele și caută versiunea și domeniul în fiecare cerere, e-mail și eveniment.

## Q6. Google Chat (`67_GoogleChat.gs`)

- Adresa acceptată: `https://chat.googleapis.com/v1/spaces/SPACE_ID/messages?key=…&token=…`. Alți parametri copiați în link sunt scoși la salvare.
- Cererea: `POST`, `Content-Type: application/json; charset=UTF-8`, corp `{ text, thread: { threadKey } }`, iar la adresă se adaugă `&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD`.
- `threadKey` = `wm-` + primele 24 de caractere din HMAC-SHA256(numele site-ului): același site, același fir, fără să apară numele în cheie.
- Textul folosește formatarea Chat: `*aldin*`, `_cursiv_`, `<adresă|text>`. Caracterele de formatare din numele site-ului sunt scoase, ca să nu strice mesajul.
- 1,1 s între mesaje, cel mult 20 pe tură, o reîncercare la 429/5xx. 403/404 = webhook șters din spațiu.
- Setările: `WM_V64_GCHAT_JSON` = `{ enabled, url, threadPerSite }`. API: `apiSaveGoogleChat`, `apiSendTestGoogleChat`.

## Q7. Ordinea din Setări

| Grupă | Carduri, în ordine | De ce așa |
|---|---|---|
| 1 Ce urmărești | Site-uri, Formularul | Fără site-uri nu ai ce verifica. Formularul: identitate (nume, adresă), ritm, apoi criteriile de „merge” |
| 2 Când verifică | Verificare automată (pornire, interval, timeout, reîncercări) | Tot ce ține de ritm, într-un singur loc |
| 3 Unde pleacă alertele | E-mail, Telegram, Discord, Google Chat, Webhook-uri, Webhook custom | De la canalul care merge fără nimic instalat până la cel care cere un server al tău |
| 4 Istoricul incidentelor | Google Calendar | Calendarul nu „livrează” alerte, ține evidența căderilor |
| 5 Întreținere | Copie de siguranță, Reset, Susținere | Lucruri rare, la final |

Panoul: starea → site-urile tale → graficul → ultimele verificări (de la „ce se întâmplă acum” la detaliu).

## Q8. Cloudflare Workers (`cloudflare/`)

| Fișier | Ce face |
|---|---|
| `tools/build-worker.cjs` | Ia `dist/Code.gs`, găsește tot ce ajunge la `UrlFetchApp.fetch/fetchAll`, `Utilities.sleep`, `MailApp.sendEmail` sau `channel.send` și le face `async`/`await`. Se oprește dacă un apel asincron ar ajunge într-un callback neașteptat. Scrie `dist/app.js`. |
| `src/gas-runtime.js` | Serviciile Google: Properties în `ctx.storage.kv` (sincron, SQLite), Cache în memorie, Lock în memorie, UrlFetchApp peste `fetch` (timeout prin `AbortSignal.timeout`, corp citit până la 1 MB), MailApp peste `send_email`, ScriptApp ca o înregistrare de trigger, foaia de log în tabelul `sheet_rows`, SHA-256 și HMAC sincrone, ZIP „stored”. |
| `src/worker.js` | Durable Object-ul `Monitor`: intrare cu parolă, `/api` pentru `google.script.run`, panoul, cron-ul (`tick`). |
| `wrangler.toml` | Durable Object pe SQLite, cron la minut, variabile. |

Rutele: `GET /health` (fără parolă), `GET|POST /login`, `GET /logout`, `GET /` (panoul; `?page=settings` = setările rapide), `POST /api` cu `{ m, a }`.

## Q9. Accesibilitate

`tests/e2e-a11y.js` rulează axe-core (WCAG 2.1 AA) pe panou, în ambele teme, și pe setările rapide. Verifică și numele fiecărui câmp, ordinea de tab, focusul vizibil, mesajul de eroare cu `aria-invalid` și anunțul `aria-live`, textul echivalent al graficului și faptul că contoarele nu trec de numărul site-urilor.

# Partea −2 — v6.2

Fiecare afirmație despre API-uri de mai jos e verificată în documentația oficială (Discord: `developers/resources/webhook.mdx`, `message.mdx`, `topics/rate-limits.mdx`; Google: referința `UrlFetchApp` și pagina de cote Apps Script), nu luată din memorie.

## D1. Canalul Discord (`66_Discord.gs`)

| Regula oficială | Ce face codul |
|---|---|
| Fără `wait=true`, răspunsul e 204 și „un mesaj care nu e salvat nu întoarce eroare” | Fiecare POST are `?wait=true`; 2xx = livrat, orice altceva = nelivrat |
| Maximum 10 embed-uri; 6000 de caractere în total (title + description + field.name + field.value + footer.text + author.name) | `chunkDiscordEmbeds` taie după ambele limite; `discordEmbedChars` numără exact câmpurile din regulă |
| title 256, description 4096, field.value 1024 | `clipText` pe fiecare; descrierea e ținută la 1500 ca 10 embed-uri să încapă în 6000 |
| În webhook-uri, implicit se parsează doar mențiunile de utilizator | `allowed_mentions` trimis mereu: `parse: []` fără mențiune, `roles: [id]` / `users: [id]` / `parse: ["everyone"]` cu |
| Mențiunile din embed nu notifică | Ping-ul stă în `content`, doar în mesajele care conțin o problemă |
| `flags`: doar `SUPPRESS_EMBEDS`, `SUPPRESS_NOTIFICATIONS` (1 << 12), `IS_COMPONENTS_V2` | Revenirile pot primi `flags: 4096` |
| Forum: `thread_id` în query sau `thread_name` | `thread_id` opțional, validat ca snowflake (17–20 cifre) |
| 429: `retry_after` (secunde, cu zecimale) în corp, `Retry-After` în antet | Corpul are prioritate; ≤ 5 s = așteptăm și reîncercăm o dată; > 5 s = nelivrat, tura următoare |

Preset-ul `discord` din `64_Webhook` nu mai are constructor propriu: deleagă la `deliverDiscord`, cu `thread_id` extras din adresă. Deduplicarea card ↔ preset compară `discordWebhookKey` = `{id}/{token}#{fir}`, deci `discordapp.com`, `/api/v10/` și `discord.com/api/` sunt același webhook.

## D2. Lista de webhook-uri custom

Cota Properties e **9 KB pe valoare și 500 KB pe tot magazinul**. O listă de 10 șabloane într-un singur JSON ar fi depășit-o. Stocarea:

```
WM_V62_CW_INDEX        ["a1b2c3d4e5", "f6g7h8i9j0", …]      ordinea din panou, maximum 10
WM_V62_CW_<id>         { label, enabled, url, method, template, headerName, headerValue }
```

Fiecare intrare e verificată la salvare: `utf8Bytes(JSON) ≤ 8500`. Webhook-ul unic din v6.1 (`WM_V61_CUSTOM_HOOK_JSON`) apare ca primul din listă la citire, fără nicio salvare; la prima salvare, `migrateLegacyCustomHook` îl mută în format nou și șterge cheia veche. La citire, o intrare coruptă rămâne vizibilă, oprită, ca s-o poți șterge.

Reguli de păstrare: adresa goală = păstrează, `-` = șterge; valoarea antetului goală = păstrează **doar dacă** numele antetului și serverul (`hostOf`) au rămas aceleași. Cu antet secret, `followRedirects: false`: UrlFetch ar duce antetul la orice adresă indică un 30x.

În panou, fiecare rând e o clonă a `<template id="cw-item-template">`, cu elemente găsite după `data-role` (zero id-uri duplicate, verificat în E2E). Un rând modificat (`data-dirty`) sau o ciornă nesalvată (`data-id=""`) nu e redesenat când vin date noi de la server.

## D3. Termenul de trimitere

Apps Script oprește o rulare la 6 minute. Faza de verificare avea gardă (240 s), faza de alerte nu. Cu un site lent și două servicii de notificare care nu răspund, rularea putea depăși 6 minute înainte de `saveAllTargetStates`, deci alertele deja livrate nu erau marcate și plecau din nou la fiecare tură.

Acum: `setSendDeadline(batchStart + 270 s)` înainte de `dispatchNotifications`, `hasSendBudget()` înaintea fiecărui canal și a fiecărei cereri (Telegram, Discord, fiecare webhook, fiecare webhook custom), `timeoutSeconds: 15` pe orice cerere de alertă și `30` pe verificări. Starea se salvează **înainte** de Calendar și încă o dată după, pentru ID-urile de eveniment.

## D4. Setările în ordine logică

Cinci grupe, numerotate, în ordinea în care configurezi: **1 Ce urmărești** (site-uri, editor) → **2 Când verifică** (trigger) → **3 Unde pleacă alertele** (Telegram, Discord, e-mail, webhook-uri, webhook-uri custom: de la cel mai simplu la cel mai tehnic) → **4 Istoricul incidentelor** (Calendar) → **5 Întreținere** (copie, resetare, susținere). Titlul de grupă e `h2`, cardurile `h3`. Navigarea de sus folosește `IntersectionObserver`, deci nu face nimic cât timp nu derulezi.

# Partea −1 — v6.1

## N1. Webhook custom: de ce un canal separat și nu încă un preset

Preset-urile din `64_Webhook` sunt „dialecte” fixe: știu ele forma corpului. Webhook-ul custom e opusul: forma o dai tu. Dacă ar fi fost un preset, ar fi avut nevoie de șablon, metodă și antet pe fiecare rând din listă, iar cardul de webhook-uri ar fi devenit un formular de 5 × 5 câmpuri. Separat, e un singur card simplu: un comutator, o adresă, gata. Tot restul e opțional.

Canalul e înregistrat în `60_Channels` cu id `customhook`, deci intră în regula „livrat pe cel puțin un canal” ca toate celelalte și apare în KPI-ul „Verificare automată”.

**Stocare:** `WM_V61_CUSTOM_HOOK_JSON` = `{ enabled, url, method, template, headerName, headerValue }`. La citire, configurația trece din nou prin `validateCustomHook`: un JSON editat greșit de mână în Script Properties nu trimite nimic, nu crapă tura.

**Păstrare (aceeași regulă ca la Telegram și la webhook-uri):** adresa goală la salvare = păstrează adresa salvată; valoarea antetului goală = păstreaz-o (dacă numele antetului e același); `-` = șterge-o. Browserul nu primește niciodată adresa sau valoarea antetului, doar `masked` și `hasHeaderValue`.

## N2. Șablonul și escaparea după destinație

| Unde ajunge `{{câmp}}` | Ce i se face | De ce |
|---|---|---|
| corp care începe cu `{` (nu `{{`) sau `[` | `JSON.stringify(v).slice(1, -1)` | ghilimele, backslash, rând nou din mesajele de eroare rămân JSON valid |
| alt corp | nimic | text simplu, `text/plain; charset=utf-8` |
| adresă (orice metodă) | `encodeURIComponent` | spațiile, `&`, `#`, diacriticele nu rup interogarea |

Validarea de la salvare randează șablonul cu valori-capcană (ghilimele, `\`, rând nou, `&?=#`, diacritice) și cere `JSON.parse` să treacă. Excepție: `http` și `ms` primesc la probă un număr, ca `"cod": {{http}}` să fie acceptat. Un `{{site}}` lăsat fără ghilimele e prins aici, nu la 3 noaptea.

Câmpurile sunt luate din `webhookAlertView` (aceeași sursă ca preset-urile), deci textul e în limba aleasă: `site url status category headline reason when advice error http ms downtime time lang version`.

**Lot sau pe site:** fără șablon și fără câmpuri în adresă → un singur POST cu JSON-ul standard pentru toate alertele. Altfel, o cerere pe site. La primul refuz, bucla se oprește (serverul care refuză un site le refuză pe toate); site-urile rămase sunt `alertPending` și se reîncearcă tura următoare.

## N3. Securitate

- `{{…}}` interzis înainte de primul `/`, `?` sau `#`: domeniul nu poate fi construit din date de alertă.
- Adresa e validată după randarea cu valori-capcană, prin același `isValidHttpUrl` ca restul proiectului.
- `isValidHttpUrl` respinge acum orice gazdă a cărei ultimă etichetă nu începe cu literă (`0x7f.0.0.1`, `127.1`, `1.2.3.4.5`) și `100.64.0.0/10`.
- Antete interzise: `Host`, `Content-Length`, `Transfer-Encoding`, `Connection`, `X-WM-Signature`. Numele: `[A-Za-z0-9-]{1,64}`. Valoarea: fără CR/LF, maximum 1024.
- `fetchHookWithRetry` (în `64_Webhook`) e drumul unic al tuturor webhook-urilor: semnătură, două încercări, fără retry pe 4xx (în afară de 429), iar adresa din mesajele de excepție UrlFetch e înlocuită cu masca înainte de log.

## N4. Identitatea vizuală

**Sursă unică:** `tools/build-brand.py` ține definiția fiecărei iconițe (grila 64, linie 3.5, capete rotunde, ca pachetul original) și culoarea ei semantică. Din ea ies: `assets/brand/icons/*.svg` (colorate), `*.png` (128 px, randate cu cairosvg, nu copiate), `src/ui/Icons.html` (sprite `<symbol>` cu `currentColor`), logo-ul PNG 96 px din `62_EmailAssets.gs`. Monograma din sprite își ia culorile din variabilele temei prin `style="…var(--…)"`: în `style` e garantat în orice browser, în atributele de prezentare depinde de motor.

**Stratul de brand** (`ui/StylesV61.html`), inclus după `StylesV6`, fără să atingă markup-ul vechi în afară de iconițe:

| Element | Cum | Cost |
|---|---|---|
| Atmosfera | un `div` fix cu două `radial-gradient` + grilă de 48 px, mascată spre margini | compus o dată, zero la scroll |
| Bara de sus | `backdrop-filter: saturate(160%) blur(16px)` peste `--glass` | doar pe bară |
| Tab-uri | `::before` mutat cu `:has(#tab-config[aria-selected=true])`, arc `cubic-bezier(.34,1.56,.64,1)`; protejat cu `@supports selector(:has(a))` | zero JS |
| Comutatoare | checkbox real cu `appearance:none` + `role="switch"`; bila se lățește cât ții apăsat, ca pe iOS | tastatură, cititor de ecran și `form.reset()` merg ca înainte |
| Insigne | iconiță în loc de punct: ✓ / ✕ / scut / triunghi | starea se citește și fără culoare |
| Punct viu | lângă logo, pulsează doar când `data-engine="on"` (setat din `renderKpis`) | o singură animație infinită pe pagină, plus respirația insignei „Merge” |
| Intrare | carduri `opacity/translateY`, decalate, o singură dată | dezactivate complet de `prefers-reduced-motion` |

Pe telefon (≤ 640 px): bara de sus nu mai e lipită (avea trei rânduri), tab-urile ocupă toată lățimea, KPI-urile sunt 2 × 2.

# Partea 0 — v6.0

## M1. De ce module și o singură regulă

Apps Script pune toate fișierele `.gs` în **același spațiu global** și le rulează în ordinea din proiect. Funcțiile sunt ridicate (hoisting) doar în interiorul fișierului lor, deci un apel la nivel de fișier spre alt fișier depinde de ordine. Regula proiectului: **la nivel de fișier doar declarații**. Orice calcul se face în funcții, chemate la rulare. Testul de modularitate încarcă modulele în 40 de ordini aleatoare.

Pachetele de limbă sunt singura excepție aparentă: se înregistrează singure, fără să cheme nimic:

```js
(globalThis.WM_I18N = globalThis.WM_I18N || {}).ro = { meta: {...}, strings: {...} };
```

`const` la nivel de fișier nu devine proprietate a lui `globalThis`, de aceea pachetele folosesc explicit `globalThis`.

## M2. Motorul de limbi (`01_I18n.gs`)

- `getLanguage()` citește `WM_V6_LANG` (implicit `en`), cu cache pe durata rulării.
- `t(cheie, parametri, limbă)`: text simplu cu `{param}`. Dacă valoarea e obiect, e plural: `params.n` alege forma prin regula limbii.
- `tHtml(...)`: escapează șablonul, apoi inserează parametri deja siguri (pentru Telegram HTML și e-mail).
- Reguli de plural (CLDR, numere întregi): `one_other` (en, de, es, it, pt, nl, hu, el), `fr` (0 și 1 la singular), `ro` (one / few: 0 sau n%100 între 1 și 19 / other cu „de”), `pl`, `east_slavic` (uk, ru), `cs`.
- Cheie lipsă în limbă → engleza. Cheie lipsă și în engleză → apare cheia, ca s-o vezi.
- `getUiDictionary(lang)` trimite în browser engleza îmbinată cu limba aleasă. Browserul are o oglindă mică (`ui/js/I18n`) cu aceleași reguli.

**Ce se traduce unde.** Tot ce citește un om. Ce citește o mașină rămâne neutru: foaia ține `OPERATIONAL`, `TIMEOUT`, `YES`; JSON-ul de webhook are `status` și `errorType` ca și coduri, plus textele traduse în `headline`, `reason`, `when`, `advice`.

## M3. Registrul de canale (`60_Channels.gs`)

```js
getAlertChannels() → [{ id: "telegram", isReady(props), send(alerts, props, states) }, email, webhook]
```

`dispatchNotifications` le ia pe rând, fiecare în try/catch propriu. Alerta e livrată dacă **cel puțin un canal** a reușit. Calendarul nu e canal de alertă (e jurnal), deci rămâne separat, în `syncCalendarIncidents`.

## M4. Webhook-uri (`64_Webhook.gs`)

Fiecare alertă devine întâi o „vedere” neutră:

```json
{ "site": "tulceni_ro", "url": "https://www.tulceni.ro/", "status": "UNAVAILABLE", "category": "down",
  "headline": "tulceni_ro is down", "reason": "…", "when": "Down since 04:38, that's 14 minutes now",
  "advice": "…", "errorType": "TIMEOUT", "httpCode": 0, "responseTimeMs": 0, "downtimeMs": 0,
  "changedAt": "2026-12-18 04:38:00" }
```

| Format | Corp trimis | O cerere pe |
|---|---|---|
| generic (Make, Zapier, n8n, Home Assistant) | `{ event, version, lang, sentAt, summary, speech, alerts[] }` | tură |
| ifttt | `{ value1: titlu, value2: motiv + când, value3: url }` | alertă |
| discord | `{ username, embeds[] }` cu culoarea categoriei | tură |
| slack / gchat | `{ text }` | tură |
| ntfy | `{ topic, title, message, tags, priority, click }` la rădăcina serverului | alertă |

**Semnătura.** Cu secret setat, fiecare cerere are `X-WM-Signature: sha256=<hex>` = HMAC-SHA256 peste corpul exact trimis. În Make/n8n compari antetul cu HMAC-ul calculat pe corp și respingi orice altceva.

**Livrare.** Două încercări pe hook, fără reîncercare pe 4xx (în afară de 429). Canalul webhook reușește dacă măcar un hook a primit.

## M5. Google Home / Nest cu voce, prin Home Assistant

Nu există API public prin care un script din cloud să facă un difuzor Google să vorbească. Home Assistant poate, prin Google Cast. Pași:

1. În Home Assistant, o automatizare cu declanșator webhook (exemplu):

```yaml
alias: Website Monitor — anunț vocal
triggers:
  - trigger: webhook
    webhook_id: website-monitor-un-id-greu-de-ghicit
    allowed_methods: [POST]
    local_only: false
actions:
  - action: tts.speak
    target:
      entity_id: tts.google_translate_en_com
    data:
      media_player_entity_id: media_player.difuzor_sufragerie
      message: "{{ trigger.json.speech }}"
```

2. În panou: Webhook → format **JSON** → adresa `https://<home-assistant-ul-tău>/api/webhook/website-monitor-un-id-greu-de-ghicit`. Home Assistant trebuie să fie accesibil din internet (Nabu Casa sau domeniul tău cu HTTPS).
3. „Send a test”. Câmpul `speech` e deja fraza în limba aleasă.

## M6. E-mailul v6

- Structură: antet închis cu logo → o frază caldă (lead) → câte un banner per alertă (pictogramă, etichetă, titlu, motiv, de când, 3 plăcuțe, banda de 30 de zile) → detalii tehnice → cardul spre foaie → subsol.
- **Grafica**: Gmail nu afișează SVG în e-mail, deci logo-ul și pictogramele sunt PNG de 96×96, desenate vectorial (cairo) și trimise `inlineImages` cu `cid:`. Nu apar ca atașamente și nu se descarcă din internet.
- **Banda de 30 de zile** e făcută din celule de tabel, nu din imagine: verde ≥ 99,5%, galben ≥ 97%, roșu sub, gri fără date.
- **Istoricul**: `prepareHistory` decide după `historyMode`: `link` (cardul cu „Open in Google Sheets”, linkul duce direct la fila jurnalului `#gid=`), `attach` (CSV complet + rezumat zilnic, ZIP peste 1,5 MB), `both`. Fără foaie legată, `link` devine automat `attach`.

## M7. Panoul

- `Index.html` e template: `<?!= include('ui/…') ?>` lipește CSS-ul și modulele JS, `<?!= bootJson ?>` pune limba, dicționarul și lista de limbi direct în pagină (primul ecran apare deja tradus, fără „săritură”).
- Textele statice au `data-i18n`, `data-i18n-ph`, `data-i18n-title`, `data-i18n-aria`. Schimbarea limbii cere un singur apel (`apiSetLanguage`), primește dicționarul și datele, re-traduce și re-desenează.
- Fiecare apel la server trece prin `callApi(metodă, argumente, { buton, cheie_ocupat, onOk })`: buton ocupat, eroare în toast, buton eliberat cu textul corect în limba curentă.

## M8. Instalarea cu clasp

`install/termux-install.sh`: `pkg install nodejs` → `npm i -g @google/clasp` → `clasp login --no-localhost` → `clasp create-script --type sheets --title "Website Monitor" --rootDir src` (creează foaia și proiectul legat) → readuce `appsscript.json` → `clasp push -f`. `.claspignore` urcă doar `appsscript.json`, `*.gs` și `*.html`.

# Partea I — E-mail, limbaj și statistici (din v5.3)

> În v6.0 funcțiile `roDuration`, `ERROR_INFO`, `HTTP_MEANING` au devenit `humanDuration`, `getErrorInfo(tip, limbă)`, `describeHttpCode`, cu textele în `i18n/`. Logica de mai jos e neschimbată.

## E1. Fluxul unei alerte

```
executeBatch
  → computeNextTargetState → recordDailyCheck   (contorul zilnic se actualizează la fiecare verificare)
  → pendingAlerts (îmbogățite: url, eroare, durată, uptime 7z)
  → dispatchNotifications
       ├─ Telegram: formatTelegramMessages → bucăți sub 3800 de caractere → sendTelegramHtml
       └─ E-mail:  buildHistoryAttachments → buildAlertEmail → sendMail (cotă → trimite → retry fără atașament)
  → livrat = cel puțin un canal a reușit → notifiedStatus actualizat
  → syncCalendarIncidents → saveAllTargetStates → flushAuditEvents
```

## E2. Stratul de limbaj

Tot ce citește un om trece prin câteva funcții, ca textul să fie la fel în e-mail, Telegram și panou:

- `ERROR_INFO[tip]` → `category` (decide culoarea), `label` (2–4 cuvinte), `plain` (fraza pentru oricine), `advice` (ce poți face).
- `describeHttpCode(503)` → `503 (serviciu indisponibil, suprasolicitat sau în mentenanță)`.
- `roDuration(ms)` → `14 minute`, `20 de minute`, `1 oră și 5 minute`, cu acordul românesc corect.
- `headlineFor`, `plainReason`, `sinceLabel` → titlul și fraza din banner. „Picat de la” apare doar când chiar e picat; la SSL și conținut scrie „Problema există de la”.
- `sortBySeverity` → roșu, portocaliu, galben, apoi verde. Ce arde apare primul.

## E3. Culorile e-mailului (`MAIL_PALETTE`)

| Categorie | Banner | Text pe banner | Contrast |
|---|---|---|---|
| down | #DC2626 | alb | 4,8:1 |
| ssl | #FACC15 | #422006 | peste 10:1 |
| content | #C2410C | alb | 5,2:1 |
| up | #15803D | alb | 5,0:1 |
| info | #2563EB | alb | 5,2:1 |

HTML-ul e pe tabele cu stiluri inline: Gmail și Outlook aruncă blocurile `<style>`. Preheader-ul (rândul gri din inbox) conține deja alerta.

## E4. Atașamentele

- `…-istoric-complet-AAAA-LL-ZZ_OOMM.csv`: tot jurnalul din foaie, cu antet românesc. Valorile vechi (`OPERATIONAL`, `YES`, coduri de eroare) sunt traduse la export. ZIP peste 1,5 MB.
- `…-rezumat-zilnic-….csv`: `Site;Zi;Verificări;Reușite;Disponibilitate %`, din contorul zilnic, inclusiv tura curentă (`freshStates`).
- Format: BOM UTF-8 și `;`, ca Excel cu setări românești să deschidă direct. Celulele care încep cu `= + - @` primesc `'` în față (anti CSV injection).

## E5. Setări (ScriptProperties)

| Cheie | Valori |
|---|---|
| `WM_V5_MAIL_ENABLED` | `"true"` / `"false"` (implicit oprit) |
| `WM_V5_MAIL_TO` | adrese separate prin virgulă; gol = adresa contului |
| `WM_V5_MAIL_ATTACH` | `"false"` oprește atașarea (implicit pornită) |
| `WM_V5_CAL_NAME` | numele calendarului, ținut aici ca panoul să nu apeleze Calendar la fiecare refresh |

## E6. Contorul zilnic

`state.daily = { "2026-12-18": [reușite, total], … }`, maximum 35 de zile, pe fusul orar `Europe/Bucharest`. `uptimeFromDaily(daily, zile)` dă procentul pe 1, 7 sau 30 de zile. Panoul face media ponderată pe numărul de verificări, deci un site verificat des cântărește mai mult.

## E7. Accesul

`isOwnerSession()` compară `Session.getActiveUser()` cu `Session.getEffectiveUser()`. Cu „Execute as: Me”, adresa activă e goală pentru oricine nu e proprietarul. `doGet` și fiecare `api*` refuză tot ce nu e proprietar. Trigger-ul nu trece prin verificarea asta.

# Partea II — Calendar


Autor: Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)

## 1. Ce problemă rezolvă

Telegram îți spune *acum* că a picat ceva. Peste o lună nu mai știi când, cât și de câte ori. Calendarul răspunde exact la asta: te uiți pe o săptămână și vezi blocurile roșii, lungi cât au durat căderile.

## 2. Ce am luat de la original și ce nu

| | Website Monitor 5.0 (labnol, 2016) | v5.2 |
|---|---|---|
| Când scrie | la fiecare schimbare, sus sau jos | doar la incident confirmat |
| Eveniment | 0 minute, `now → now` | bloc real, de la primul eșec la revenire |
| Scop | truc pentru SMS gratuit | istoric vizual al căderilor |
| SMS | `addSmsReminder(0)`, mort din 2019 | nu există, Telegram face alerta |
| Retry | niciunul | prag de confirmare + backoff, ca la Telegram |
| Calendar | principal, fix | dedicat / principal / după ID |
| Erori Calendar | cad toată rularea | izolate per site, recuperate automat |

## 3. Modelul: stare, nu evenimente

Fiecare target are în `WM_V5_STATE_<nume>` câmpul `calendarEventId`. La fiecare rulare, `syncCalendarIncidents()` se uită doar la starea curentă:

```
status UNAVAILABLE + consecutiveFailures >= prag
   ├─ fără calendarEventId  -> openIncidentEvent()    (creează, roșu, tag wm_target)
   └─ cu calendarEventId    -> extendIncidentEvent()  (capătul = ultima verificare)

status OPERATIONAL + calendarEventId
   └─ closeIncidentEvent()  (capăt = ora revenirii, verde, titlu cu durata) -> id = null
```

De ce așa: dacă o rulare pică din orice motiv (cotă, Calendar căzut, buget de timp consumat), starea rămâne neschimbată și tura următoare face exact aceeași operație. Nu există „tranziția pe care am ratat-o”.

## 4. Cazuri de margine tratate

- **Eveniment șters de mână în timpul incidentului:** `getEventById` dă `null`, îl refacem.
- **Eveniment șters înainte de revenire:** scriem retroactiv un bloc verde cu durata din stare.
- **Calendar dedicat șters:** căutăm după nume (`getOwnedCalendarsByName`) înainte să creăm altul, ca să nu umplem contul de clone. ID-ul salvat se repară singur.
- **Start = sfârșit:** orice bloc are minim 1 minut (`CONFIG.CALENDAR.MIN_EVENT_MS`), altfel Calendar îl desenează ca linie.
- **Buget de execuție:** dacă s-au dus 4 minute pe verificări, sincronizarea Calendar se amână pe tura următoare.
- **Telegram picat:** Calendarul rulează oricum, e apelat după dispatch, independent de rezultat.

## 5. Unde se salvează setările

| Cheie ScriptProperties | Valori |
|---|---|
| `WM_V5_CAL_ENABLED` | `"true"` / `"false"` (implicit oprit) |
| `WM_V5_CAL_MODE` | `dedicated` / `default` / `custom` |
| `WM_V5_CAL_ID` | ID-ul calendarului (dedicat: completat automat; custom: introdus de tine) |

Constante în `CONFIG.CALENDAR`: numele și culoarea calendarului dedicat, durata minimă a blocului, cheia de tag, durata evenimentului de test.

## 6. Costul în apeluri

- Calendar oprit: zero apeluri.
- Toate site-urile sus, fără incidente deschise: zero apeluri.
- Un site jos: un `getEventById` + `setTime` + `setDescription` pe verificare. Calendarul se rezolvă o singură dată pe rulare (cache în memorie).

## 7. API pentru UI

- `apiSaveCalendarSettings(enabled, mode, customId)` — validează, verifică accesul (creează calendarul dedicat dacă trebuie), apoi salvează. Dacă verificarea pică, nu se salvează nimic.
- `apiSendTestCalendarEvent()` — bloc de 15 minute, cyan, începând acum.
- `apiGetDashboardData().calendar` — `{ enabled, mode, calendarId, calendarName }`; fiecare target are `state.calendarIncidentOpen`.

## 8. Teste

```
node tests/monitor.test.js Code.gs
```

21 de scenarii: Calendar, securitate, reparațiile din audit, e-mail (culori, ordine, atașamente, cotă, căderea atașamentului, canale multiple) și regresii. Pe codul v5.2 trec doar 2, iar restul pică. Asta arată că testele prind exact ce s-a schimbat.
