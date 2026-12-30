# ROADMAP — idei pentru Website Monitor

Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)

Ordonate după cât ajută raportat la efort. ★ = recomandat pentru v6.5.

> **Făcut în v6.1:** webhook custom (orice adresă, metodă, șablon, antet), identitatea vizuală integrată în panou și e-mail, anti-SSRF întărit.

## A. Detecție mai bună

1. ★ **Avertisment înainte să expire certificatul SSL.** Google nu dă detaliile certificatului din UrlFetch, dar un serviciu public (de exemplu crt.sh sau un endpoint mic pe Cloudflare Workers) îți poate spune data expirării. Alertă galbenă cu 14 și 3 zile înainte, nu după ce sperie vizitatorii.
2. ★ **Avertisment înainte să expire domeniul**, prin RDAP (standard public, JSON). Un domeniu uitat e cea mai proastă cădere: ia tot, inclusiv e-mailul.
3. **Alertă pe site „lent”, nu doar „picat”:** dacă mediana pe ultima oră trece de un prag (de exemplu 3 secunde), primești o alertă galbenă separată. Datele există deja.
4. **Detectare de defacement:** salvezi o amprentă (hash) a unei zone stabile din pagină, iar dacă se schimbă brusc, primești alertă portocalie.
5. **Verificare de cuvinte-cheie SEO:** titlul paginii sau meta-descrierea dispar după un update de temă. Bun pentru tulceni.ro.
6. **Verificare din a doua locație:** un Worker Cloudflare gratuit confirmă căderea din altă rețea înainte de alertă. Elimină alarmele false de la Google.

## B. Alerte și rapoarte

7. ★ **Raport săptămânal pe e-mail, luni dimineața:** disponibilitatea pe 7 zile per site, cel mai lung incident, cel mai lent site, cu fișierul atașat. Toate piesele există deja (e-mail, CSV, contor zilnic). Lipsește doar un trigger săptămânal.
8. **Ore de liniște:** între 00:00 și 07:00 fără Telegram, doar e-mail. La revenire primești un rezumat.
9. **Mentenanță programată:** „tulceni_ro în mentenanță 02:00–03:00”, fără alerte și fără să strice uptime-ul.
10. **Escaladare:** dacă e picat de 30 de minute, trimite și pe a doua adresă sau în alt chat Telegram.
11. **Butoane în mesajul Telegram:** „Verifică acum”, „Pune pe pauză 1 oră”, prin webhook spre `doPost`.

## C. Panou

12. ★ **Pagină publică de status** (`?status`) cu doar starea și uptime-ul, fără setări. Se poate pune pe status.tulceni.ro.
13. **Grafic pe axă de timp reală**, nu pe index, cu zoom pe 24h / 7z / 30z din contorul zilnic.
14. **Istoric de incidente** separat: listă cu început, sfârșit, durată și cauză, nu doar rânduri de verificare.
15. **Cartă de uptime pe zile** (pătrățele verde / galben / roșu pe 30 de zile), ca la statuspage.

## D. Performanță și cote

16. ★ **Trigger inteligent:** dacă toate site-urile au interval multiplu de 5, ceasul trece pe 5 minute în loc de 1. Asta înseamnă de 5 ori mai puține rulări goale din cota de 90 de minute pe zi.
17. **Arhivare lunară automată** a jurnalului într-o foaie separată, ca foaia principală să rămână mică și rapidă.
18. **Cache pentru setări în CacheService**, ca rulările goale să nu citească tot ScriptProperties.

## E. Integrare cu restul arsenalului

19. **Endpoint JSON** (`doGet?format=json`, cu cheie) pentru DietPi: un script Bash poate afișa starea pe ecran sau reporni Apache local.
20. ~~**Webhook generic** (Discord, Slack, ntfy.sh)~~ — **făcut în v6.0**, plus IFTTT, Make, Zapier, n8n, Home Assistant, Google Chat.
21. **Monitorizare de porturi** (SSH, MariaDB) printr-un agent mic pe Raspberry Pi care raportează în script, pentru că Google nu poate face TCP direct.

## F. Canale noi de notificare (pe registrul din v6.0, câte un fișier fiecare)

22. ★ **Pushover** — notificări push cu prioritate „urgentă” care sună până confirmi. API simplu, plată unică pe aplicație.
23. ★ **Gotify** — ntfy-ul tău, găzduit pe Raspberry Pi-ul cu DietPi. Zero cont extern.
24. **Microsoft Teams** — Workflows webhook (conectorii vechi Office 365 sunt retrași).
25. **Signal** — prin `signal-cli-rest-api` pe Pi (Google nu poate vorbi direct cu Signal).
26. **SMS prin Twilio** — pentru căderile grave; costă per mesaj, deci doar pe „picat > 15 minute”.
27. **WhatsApp** — Meta Cloud API (cont business) sau CallMeBot pentru uz personal.
28. **Matrix / Element** — un POST pe camera ta, cu token de bot.
29. **Pushbullet** — notificare pe telefon și desktop deodată.
30. **Google Home cu voce, fără Home Assistant** — de urmărit; azi nu există API public pentru asta.

## G. Limbi

31. Încă limbi: sv, da, fi, no, bg, hr, sk, sl, lt, lv, et, tr. Un fișier fiecare, checker-ul spune ce lipsește.
32. Fus orar ales din panou, nu doar din manifest.
