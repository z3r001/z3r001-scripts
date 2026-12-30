# KNOWN_ISSUES — Website Monitor v6.4

Autor: Călin Cătălin Alexandru (z3r001) | `c4talin+github.io@googlemail.com` | [tulceni.ro](https://www.tulceni.ro)

Lucrurile pe care le știm, spuse cinstit.

## Limbi

1. **Traducerile sunt făcute de mine, nu de vorbitori nativi** pentru toate cele 14 limbi. Sunt naturale și verificate gramatical (pluralele CLDR), dar un nativ poate găsi formulări mai bune. Corecturile intră într-un singur fișier, `src/i18n/xx.gs`.
2. **Mesajul tehnic de la Google** (de exemplu „Address unavailable”) rămâne în engleză în detalii, pentru că vine direct de la UrlFetch. Eticheta și explicația de deasupra lui sunt traduse.
3. Schimbarea limbii nu rescrie titlurile evenimentelor deja închise în Calendar. Cele noi apar în limba nouă.

## E-mail

4. **Pictogramele sunt PNG inline, nu SVG.** Gmail (web și aplicația) nu afișează SVG în e-mail. PNG-urile merg ca `cid:` inline, deci nu sunt atașamente vizibile și nu depind de internet.
5. Cotă Google: aproximativ 100 de destinatari pe zi pe un cont personal. Când se termină, alerta se reîncearcă tura următoare; Telegramul și webhook-urile merg în continuare.
6. Linkul spre foaie merge doar pentru cine are acces la foaie (tu). Dacă trimiți alertele și altcuiva, alege „ambele” ca să primească și CSV-ul.
7. Outlook desktop vechi nu rotunjește colțurile. Culorile și textul rămân corecte.

## Webhook

8. Google Home: nu există API public prin care un script din cloud să facă un Nest să vorbească. Merge prin Home Assistant (`tts.speak` pe Google Cast).
9. Un webhook care răspunde lent mănâncă din bugetul de 6 minute al rulării. Fiecare apel are două încercări, fără reîncercări pe erori 4xx (în afară de 429).
10. „Livrat” înseamnă livrat pe cel puțin un canal. Dacă un canal e jos și altul merge, alerta nu se repetă pe primul când își revine.

## Discord (v6.2)

D1. **ID-urile de rol și persoană** se iau din Discord cu Modul dezvoltator pornit. Fără el, opțiunea „Copiază ID-ul” nu apare în meniu.
D2. Un 429 cu așteptare peste 5 s nu ține tura pe loc: alerta pleacă la tura următoare (de obicei un minut mai târziu).
D3. Un webhook Discord șters dă 404 sau 401. Alerta rămâne în așteptare și reapare în log până pui o adresă nouă sau oprești canalul.
D4. Revenirile „fără sunet” apar în canal normal, doar fără notificare push. Le poți face cu sunet din comutator.

## Timeout (v6.2)

T1. Excepția pe care o aruncă UrlFetchApp la depășirea `timeoutSeconds` nu e documentată și e tradusă în limba contului. Pe contul tău apare „Exception: Expirare: https://…” (văzut în alerta din 26 decembrie). Din v6.4 clasificarea o recunoaște în engleză și română, iar în orice altă limbă după durată: o eroare venită la 90 % din timeout e timeout.

## Google Chat (v6.4)

G1. Webhook-urile din Google Chat merg doar pe conturi Google Workspace Business sau Enterprise, iar administratorul trebuie să le permită. Pe un cont Gmail personal butonul „Adaugă webhook-uri” nu există, deci canalul nu se poate folosi de acolo.
G2. Google primește cel mult un mesaj pe secundă pe spațiu. La multe căderi deodată, mesajele pleacă la 1,1 s unul de altul, maximum 20 pe tură; restul vin la tura următoare.
G3. Webhook-ul scrie doar în spațiul în care a fost creat. Nu poate citi mesaje și nu răspunde la ele.

## Cloudflare Workers (v6.4)

CF1. Planul gratuit dă 10 ms de procesor pe cerere. Așteptarea răspunsurilor nu se numără, dar o tură mare (multe site-uri, e-mail cu imagini, log lung) poate trece de limită. Nu am măsurat asta pe serverele Cloudflare. Workers Paid ridică limita la 30 s.
CF2. Pe planul gratuit, o tură face cel mult 50 de cereri spre internet: un site = o cerere, o alertă pe un canal = încă una.
CF3. Google Calendar nu există pe această variantă, iar istoricul din e-mail vine doar ca atașament.
CF4. Textele despre cota Google de 90 de minute rămân și pe Cloudflare. Plafonul e păstrat ca siguranță, deși Cloudflare nu are cota asta.
CF5. Dacă salvezi ceva din panou exact cât rulează o tură, primești „ocupat” imediat, nu după o așteptare ca la Google.
CF6. E-mailul cere un domeniu cu Cloudflare Email Service. Pe planul gratuit, destinatarul trebuie să fie o adresă verificată acolo.

## Cotă și setări rapide (v6.4)

Q1. Bugetul socotește cel mai rău caz: fiecare site tace până la timeout. Dacă ai multe site-uri căzute, un timeout mare și trigger la 1 minut, unele site-uri sunt amânate la tura următoare. Alerta lor vine atunci mai târziu, dar scriptul nu se oprește.
Q2. Minutele folosite se adună pe ore, pe ultimele 24. Google numără pe zi calendaristică, după ora lui; diferența e acoperită de cele 10 minute rezervă.
Q3. Cu 2 reîncercări la 10 minute, alerta de cădere vine la cam 20 de minute după prima problemă. Pentru alerte mai rapide pune 1 sau 0.
Q4. Contul Workspace are 6 ore pe zi, nu 90 de minute. Scriptul păstrează plafonul de 90, ca să fie sigur pe orice cont.

## Webhook-uri custom (v6.1, listă din v6.2)

W1. **Maximum 10.** Fiecare e salvat separat, sub limita Google de 9 KB pe setare. Un șablon foarte lung, cu multe diacritice sau chirilice, poate fi refuzat la salvare, cu mesaj clar.
W2. **Șablonul corpului se vede în panou.** Adresa și valoarea antetului sunt mascate, dar textul corpului se întoarce în browser ca să-l poți edita. Nu pune tokenuri în corp: pune-le în antet (Avansat).
W3. **Adresa salvată nu se vede**, ci doar masca ei. Ca să adaugi `{{câmpuri}}` într-o adresă GET deja salvată, o scrii din nou întreagă.
W4. **Redirecționări.** Cu un antet secret, webhook-ul nu urmează redirecționări (un 301/302 apare ca eroare clară): pune adresa finală.
W5. Cu șablon sau cu GET pleacă **o cerere pe site**, nu un lot. La 10 site-uri picate deodată, 10 cereri pe fiecare webhook. Dacă serverul tău o refuză pe prima, restul nu se mai trimit în tura aia (sunt reîncercate la următoarea), ca să nu-l bombardăm.
W6. La GET nu există corp, deci semnătura HMAC se calculează pe **adresa finală** (cu câmpurile completate).
W7. Pot fi scrise fără ghilimele în JSON doar `{{http}}` și `{{ms}}`. Orice alt câmp lăsat fără ghilimele e refuzat la salvare.
W9. Salvarea sau ștergerea unui webhook custom așteaptă cel mult 5 s dacă tocmai rulează o verificare (indexul e protejat cu lock). Dacă verificarea durează mai mult, primești „încearcă din nou în câteva secunde”.
W8. Doar `https` spre servere publice, după nume. Adresele IPv6 scrise direct (`https://[2001:…]/`) nu sunt acceptate nici la site-uri, nici la webhook-uri. Un Home Assistant sau Node-RED din rețeaua ta de acasă nu e accesibil din cloud-ul Google decât printr-un tunel (Nabu Casa, Cloudflare Tunnel).

## Grafică (v6.1)

G1. **Favicon-ul nu apare în tab-ul Web App-ului.** HtmlService acceptă favicon doar printr-un URL public (`setFaviconUrl`). PNG-urile sunt în `assets/brand/`; dacă le urci undeva public, adaugi `.setFaviconUrl("…/favicon-192.png")` în `doGet`.
G2. Cursorul care alunecă pe tab-uri cere `:has()` (Chrome 105+, Safari 15.4+, Firefox 121+). Browserele mai vechi primesc evidențierea clasică, fără animație.
G3. Sticla mată (`backdrop-filter`) lipsește în browserele foarte vechi: bara rămâne opacă, totul se citește la fel.
G4. Afișele sociale (`hero`, `social-feed`, `story-reel`, `og-*`) au valori demonstrative, nu date live.

## Instalare

11. Instalatorul Termux cere **Apps Script API pornit** în contul Google. Fără el, `clasp create-script` e refuzat.
12. Un fișier `.xlsx` nu poate conține cod Apps Script. Scriptul trăiește doar într-un Google Sheet.

## Calendar, panou, motor (moștenite)

13. Calendarul e istoric vizual, nu alarmă. Remindere pe evenimente deja începute nu sună.
14. „Reset counters” uită ID-urile evenimentelor; un incident deschis atunci rămâne roșu.
15. Pe telefon, cifrele axelor graficului sunt mici (graficul se scalează pe lățime).
16. ~~UrlFetch nu are timeout configurabil~~ — rezolvat în v6.2: `timeoutSeconds` 30 s pe verificări, 15 s pe canale. Execuția are plafon de 6 minute, cu gardă internă la 4.
17. Ceasul la 1 minut consumă din cota de 90 de minute pe zi a trigger-elor chiar fără nimic de verificat (ROADMAP #16).

## Teste

18. Testele rulează pe dubluri ale serviciilor Google. Dovedesc logica, nu comportamentul exact al serverelor Google. Prima rulare reală o confirmi cu butoanele de test din panou.
19. Instalatorul Termux nu a putut fi rulat aici (cere contul tău Google). Pașii și flag-urile `clasp` sunt verificate pe documentația oficială.
