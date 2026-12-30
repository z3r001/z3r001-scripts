# Website Monitor v6.4 pe Cloudflare Workers

**Autor:** Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)

Același Website Monitor ca în Google Apps Script, rulat pe Cloudflare: verifică site-urile, te anunță când pică și când revin, cu același panou, aceleași 14 limbi și aceleași setări. Nu ai nevoie de cont Google și nici de server.

## Ce e la fel și ce e diferit

| | Apps Script | Cloudflare Workers |
|---|---|---|
| Panoul, setările, cele 14 limbi | da | da, același cod |
| Telegram, Discord, Google Chat, webhook-uri, webhook custom | da | da |
| E-mail | Gmail-ul contului | Cloudflare Email Service (vezi mai jos) |
| Google Calendar | da | nu: ar cere acces OAuth la contul tău Google |
| Istoricul în e-mail | link spre foaie sau atașament | atașament CSV |
| Cine intră în panou | contul Google proprietar | parola ta (`ADMIN_PASSWORD`) |
| Cât de des verifică | 1, 5 sau 10 minute | 1, 5 sau 10 minute |

Codul serverului nu e scris de două ori. `tools/build-worker.cjs` ia `dist/Code.gs` și îl face asincron mecanic: fiecare funcție care ajunge la o cerere de rețea devine `async`, iar fiecare apel spre ea primește `await`. Dacă un apel asincron ar ajunge într-un `forEach` sau `map`, unde nu l-ar aștepta nimeni, build-ul se oprește cu eroare. Serviciile Google (`PropertiesService`, `UrlFetchApp`, `MailApp` și celelalte) sunt refăcute în `src/gas-runtime.js`, peste un Durable Object cu SQLite.

## Instalare

Pe calculator, cu Node.js 20 sau mai nou și un cont Cloudflare (planul gratuit ajunge). Din folderul în care ai despachetat arhiva:

```bash
cd cloudflare && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put ADMIN_PASSWORD && npx wrangler secret put SESSION_SECRET
```

Ce face comanda, pe rând:
1. instalează Wrangler, unealta oficială Cloudflare;
2. deschide browserul ca să te loghezi în Cloudflare;
3. urcă worker-ul;
4. îți cere parola panoului (minimum 12 caractere) și o cheie lungă pentru sesiune (orice text lung, aleatoriu). Până pui parola, panoul răspunde doar că lipsește.

La final îți scrie adresa, de forma `https://website-monitor.<contul-tău>.workers.dev`. O deschizi, te loghezi cu parola, adaugi site-urile la **Setări → Ce urmărești** și pornești verificarea la **Când verifică**.

Adresa ta de e-mail stă în `wrangler.toml`, la `OWNER_EMAIL`. Schimb-o acolo înainte de `deploy`, dacă vrei alta.

### E-mail (opțional)

Cloudflare trimite e-mailuri prin Email Service. Ai nevoie de un domeniu adăugat în Cloudflare, cu Email Service pornit. Pe planul gratuit, Cloudflare trimite doar spre adresele pe care le-ai verificat acolo. Apoi, în `wrangler.toml`, scoți comentariul de la `MAIL_FROM` și de la blocul `[[send_email]]` și rulezi din nou `npx wrangler deploy`.

Fără aceste setări, cardul de e-mail din panou funcționează, dar trimiterea răspunde clar că e-mailul nu e configurat pe Cloudflare. Celelalte canale merg normal.

## Securitate

- Panoul și API-ul cer parola. Cookie-ul de sesiune e semnat HMAC-SHA256 și e `HttpOnly`, `Secure`, `SameSite=Strict`, valabil 30 de zile.
- După 5 parole greșite în 15 minute, intrarea se blochează până trece fereastra.
- Comenzile din panou cer antetul `X-WM-Request`. Fără el, browserul face o cerere de verificare înainte, așa că o pagină străină nu poate trimite comenzi în numele tău.
- Doar funcțiile `api*` și setările rapide se pot chema din afară. Funcțiile interne răspund 404.
- Antete: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, fără cache.

## Teste

```bash
npm test              # serviciile refăcute (6) și worker-ul în workerd, cu Durable Object și cron (15)
npm run test:browser  # panoul în Chromium, servit de worker: intrare, site nou, verificare, ieșire, axe WCAG
```

Testele rulează exact pachetul pe care îl urcă `wrangler deploy`. Cererile spre internet sunt prinse de un server fals: site-uri care merg, care pică și care tac, plus Telegram, Google Chat și un webhook semnat.

## Limite, spuse pe față

- **Planul gratuit dă 10 ms de procesor pe cerere.** Așteptarea răspunsului de la un site nu se numără, doar calculul. O tură cu multe site-uri, e-mail cu imagini și log mare poate depăși limita. Nu am măsurat asta pe serverele Cloudflare. Dacă vezi în `npx wrangler tail` erori „exceeded CPU”, planul Workers Paid (5 dolari pe lună) ridică limita la 30 de secunde.
- **Pe planul gratuit, o tură poate face cel mult 50 de cereri spre internet.** Fiecare site e o cerere, fiecare alertă pe fiecare canal încă una. Cu 20 de site-uri și câteva canale ești liniștit.
- **Textele din panou vorbesc despre cota Google de 90 de minute.** Pe Cloudflare cota aceea nu există, dar plafonul rămâne în cod ca siguranță: nu strică nimic, doar limitează așteptarea zilnică.
- **Blocajul e în memoria Durable Object-ului.** Dacă salvezi ceva din panou exact cât rulează o tură, primești „ocupat, mai încearcă” imediat, nu după o așteptare ca la Google.
- **Google Calendar lipsește**, iar panoul ascunde secțiunea „Istoricul incidentelor”.
