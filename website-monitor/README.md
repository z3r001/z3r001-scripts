# Website Monitor v6.4

Your sites, watched around the clock, from your own account.

Website Monitor checks your websites every 1, 5 or 10 minutes and lets
you know the moment one goes down — and again when it comes back. No
server of your own, no monthly bill. The alerts land where you already
are: Telegram, Discord, Google Chat, email, Google Calendar, or any
webhook you point it at (IFTTT, Make, n8n, Home Assistant, Slack, ntfy
and friends, HMAC-signed).

The web panel shows charts, uptime and the state of every site, with all
settings in one place. Fourteen languages, dark and light themes, and the
same colour code everywhere: red is down, yellow is an SSL problem,
orange is wrong content, green is back, blue is a test.

## Two variants, pick your home

| | [Google Apps Script](google-apps-script/) | [Cloudflare Workers](cloudflare/) |
|---|---|---|
| Runs on | your Google account | your Cloudflare account |
| Panel sign-in | the owner Google account | your own password |
| Email | Gmail | Cloudflare Email Service |
| Google Calendar blocks | yes | no |
| Install guide | in the folder's README | in the folder's README |

Both variants share the same monitoring core, the same panel and the same
alerts. If you live in Google Workspace, take the first. If you'd rather
keep it on Cloudflare, take the second. Either way the code, the tests
and the documentation are in the folder, ready to read before you run
anything.

## Credit where it's due

Inspired by Website Monitor 5.0 by Amit Agarwal
([labnol/website-monitor](https://github.com/labnol/website-monitor), MIT).
The Calendar idea and the "link to your sheet in the email" come from
there. The code here is written from scratch.

## Author and support

Călin Cătălin Alexandru (z3r001), Tulcea, Romania —
c4talin+github.io@googlemail.com

If it keeps your sites honest and your nights quiet, you can
[donate through PayPal](https://www.paypal.com/donate/?hosted_button_id=N8EEJ3QKF86NC).

---

*În română: Website Monitor îți verifică site-urile la 1, 5 sau 10 minute
și te anunță când pică unul și când revine, pe Telegram, Discord, e-mail
sau unde vrei tu. Două variante: pe contul tău Google sau pe Cloudflare.
Fără server, fără abonament.*
