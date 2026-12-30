#!/usr/bin/env python3
"""
Website Monitor v6.2 — teste end-to-end pe panou, într-un Chrome adevărat.
Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)

Testele din monitor.test.js dovedesc serverul. Ăstea dovedesc ce vede și ce atinge omul: dau click
pe comutatoare, completează formulare, schimbă limba, apasă Tab și Space, micșorează fereastra la
un telefon, și verifică exact ce apel pleacă spre server (google.script.run e înlocuit cu un
înregistrator, în tests/preview-ui.js).

Rulare:  pip install playwright && python3 -m playwright install chromium
         python3 tests/e2e-ui.py            (CHROME=/cale/spre/chrome ca să folosești alt Chrome)
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RESULTS = []


def build(lang):
    out = Path(tempfile.gettempdir()) / f"wm-e2e-{lang}.html"
    subprocess.run(["node", str(ROOT / "tests" / "preview-ui.js"), lang, str(out)], check=True, capture_output=True)
    return out


def check(name, fn):
    try:
        fn()
        RESULTS.append((True, name, ""))
        print(f"PASS  {name}")
    except Exception as exc:  # noqa: BLE001 — vrem orice eroare raportată, nu doar AssertionError
        RESULTS.append((False, name, str(exc)))
        print(f"FAIL  {name}\n      {exc}")


def calls(page, api=None):
    all_calls = page.evaluate("window.__calls")
    return [c for c in all_calls if api is None or c[0] == api]


def open_page(browser, html, **ctx):
    context = browser.new_context(**ctx)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(f"file://{html}")
    page.wait_for_function("document.getElementById('kpi-online').textContent.includes('/')")
    return page, errors, context


def main():
    chrome = os.environ.get("CHROME") or ("/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None)
    html_ro, html_en = build("ro"), build("en")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch()

        page, errors, ctx = open_page(browser, html_en, viewport={"width": 1440, "height": 900})

        def no_errors():
            assert not errors, errors
        check("panoul se încarcă fără nicio eroare în consolă", no_errors)

        def hero():
            assert page.get_attribute("#hero", "data-state") == "bad"
            assert page.inner_text("#hero-title") == "Something needs your attention"
            assert "1 of 3 sites online" in page.inner_text("#hero-sub")
        check("hero: un site picat bate orice altă stare", hero)

        def chart():
            assert page.locator("#latency-svg .chart-line").count() >= 1
            assert page.locator("#latency-svg .chart-now").count() >= 1
        check("graficul desenează linii și punctul „acum”", chart)

        page.click("#tab-config")
        page.wait_for_selector("#panel-config:not([hidden])")

        def order():
            ids = page.eval_on_selector_all(".cfg-group", "gs => gs.map(g => g.id)")
            assert ids == ["grp-sites", "grp-when", "grp-alerts", "grp-history", "grp-care"], ids
            cards = page.eval_on_selector_all("#grp-alerts .card", "cs => cs.map(c => c.querySelector('.section-title').textContent.trim())")
            # De la cel mai simplu la cel mai avansat: e-mail, Telegram, chat-urile, apoi automatizările.
            assert "mail" in cards[0].lower() and cards[1].startswith("Telegram") and cards[2] == "Discord" and cards[3] == "Google Chat", cards
            assert cards[-1] == "Custom webhooks", cards
        check("setările sunt în ordinea logică: site-uri → verificare → alerte → istoric → întreținere", order)

        def headings():
            assert page.locator("#panel-config h2").count() == 5, "un h2 pe grupă"
            assert page.locator("#grp-alerts h3.section-title").count() == 6
        check("ierarhia de titluri e corectă (h2 grupă, h3 card)", headings)

        def nav():
            page.click(".cfg-nav a[href='#grp-alerts']")
            page.wait_for_function("document.querySelector(\".cfg-nav a[href='#grp-alerts']\").hasAttribute('aria-current')", timeout=4000)
        check("navigarea din setări duce la grupă și o marchează curentă", nav)

        def discord_switch():
            box = page.locator("#dc-enabled")
            before = box.is_checked()
            page.click("label.switch-item:has(#dc-enabled) span")
            assert box.is_checked() != before, "click pe etichetă nu a comutat"
            assert box.get_attribute("role") == "switch"
        check("comutatorul iOS se aprinde din click pe toată eticheta", discord_switch)

        def discord_keyboard():
            page.focus("#dc-silent")
            before = page.locator("#dc-silent").is_checked()
            page.keyboard.press("Space")
            assert page.locator("#dc-silent").is_checked() != before
            outline = page.eval_on_selector("#dc-silent", "n => getComputedStyle(n).outlineStyle")
            assert outline != "none", "fără inel de focus la tastatură"
        check("comutatorul merge din tastatură (Space) și are inel de focus", discord_keyboard)

        def mention_ui():
            page.select_option("#dc-mention", "none")
            assert page.locator("#dc-mention-id-box").is_hidden()
            page.select_option("#dc-mention", "role")
            assert page.locator("#dc-mention-id-box").is_visible()
        check("ID-ul de rol apare doar când alegi rol sau persoană", mention_ui)

        def discord_save():
            page.evaluate("window.__calls = []")
            url = "https://discord.com/api/webhooks/123456789012345678/" + "a" * 68
            page.fill("#dc-url", url)
            page.fill("#dc-mention-id", "987654321098765432")
            page.click("#btn-save-dc")
            page.wait_for_function("window.__calls.some(c => c[0] === 'apiSaveDiscord')")
            cfg = calls(page, "apiSaveDiscord")[0][1][0]
            assert cfg["url"] == url and cfg["mention"] == "role" and cfg["mentionId"] == "987654321098765432", cfg
            assert set(cfg) == {"enabled", "silentRecovery", "url", "mention", "mentionId", "threadId"}, cfg
        check("Discord → Salvează trimite exact configurația din formular", discord_save)

        def discord_test_guard():
            page.wait_for_timeout(200)
            page.evaluate("window.__calls = []")
            page.click("#btn-test-dc")
            page.wait_for_function("window.__calls.some(c => c[0] === 'apiSendTestDiscord')")
            page.fill("#dc-mention-id", "111111111111111111")
            page.evaluate("window.__calls = []")
            page.click("#btn-test-dc")
            page.wait_for_timeout(150)
            assert not calls(page, "apiSendTestDiscord"), "a trimis testul cu modificări nesalvate"
        check("testul Discord pleacă doar după salvare", discord_test_guard)

        def custom_list():
            items = page.locator("#cw-list .cw-item")
            assert items.count() == 2, items.count()
            first = items.nth(0)
            assert first.locator("[data-role=num]").inner_text() == "1"
            assert first.locator("[data-role=label]").input_value() == "Node-RED"
            page.click("#btn-add-cw")
            assert items.count() == 3, "„+ Adaugă încă un webhook” n-a adăugat rândul"
            draft = items.nth(2)
            assert draft.get_attribute("data-id") == "" and draft.get_attribute("data-dirty") == "1"
            draft.locator("[data-role=method]").select_option("GET")
            assert draft.locator("[data-role=body-block]").is_hidden() and draft.locator("[data-role=get-hint]").is_visible()
            draft.locator("[data-role=url]").fill("https://api.tulceni.ro/wm-get?s=")
            draft.locator("[data-role=url]").click()
            page.keyboard.press("End")
            draft.locator("[data-role=fields] button:has-text('{{site}}')").click()
            assert draft.locator("[data-role=url]").input_value().endswith("?s={{site}}")
            draft.locator("[data-role=label]").fill("Ping GET")
            page.evaluate("window.__calls = []")
            draft.locator("[data-role=save]").click()
            page.wait_for_function("window.__calls.some(c => c[0] === 'apiSaveCustomWebhook')")
            cfg = calls(page, "apiSaveCustomWebhook")[0][1][0]
            assert cfg["id"] == "" and cfg["method"] == "GET" and cfg["label"] == "Ping GET" and cfg["url"].endswith("{{site}}"), cfg
            page.wait_for_function("document.querySelectorAll('#cw-list .cw-item').length === 2")
        check("webhook custom: „+ Adaugă încă un webhook”, GET, câmp inserat la cursor, salvare cu id gol", custom_list)

        def custom_get_saved():
            item = page.locator("#cw-list .cw-item").nth(1)
            assert item.locator("[data-role=method]").input_value() == "GET"
            item.locator("[data-role=fields] button:has-text('{{site}}')").click()
            assert item.locator("[data-role=url]").input_value() == "", "a inserat un {{câmp}} orfan peste adresa ascunsă"
            assert "Paste the full address again" in page.inner_text("#toast")
        check("GET cu adresă salvată: câmpul nu se inserează orfan, apare explicația", custom_get_saved)

        def custom_ids_unique():
            page.click("#btn-add-cw")
            dup = page.evaluate("(() => { const ids = [...document.querySelectorAll('[id]')].map(n => n.id); return ids.filter((x, i) => ids.indexOf(x) !== i); })()")
            assert not dup, dup
            page.locator("#cw-list .cw-item").last.locator("[data-role=delete]").click()
            page.wait_for_function("document.querySelectorAll('#cw-list .cw-item').length === 2")
            assert not calls(page, "apiDeleteCustomWebhook"), "o ciornă nu se șterge pe server"
        check("zero id-uri duplicate cu mai multe rânduri; ștergerea unei ciorne nu cheamă serverul", custom_ids_unique)

        def custom_delete_saved():
            page.on("dialog", lambda d: d.accept())
            page.evaluate("window.__calls = []")
            page.locator("#cw-list .cw-item").nth(1).locator("[data-role=delete]").click()
            page.wait_for_function("window.__calls.some(c => c[0] === 'apiDeleteCustomWebhook')")
            assert calls(page, "apiDeleteCustomWebhook")[0][1][0] == "e5f6g7h8"
        check("ștergerea unui webhook salvat cere confirmare și trimite id-ul corect", custom_delete_saved)

        def no_raw_keys():
            for code in ["de", "el", "uk"]:
                page.evaluate(f"window.__calls = []; document.querySelector('#lang-select') && (document.querySelector('#lang-select').value = '{code}')")
                page.evaluate(f"""(() => {{ const s = document.querySelector('#lang-select'); if (s) s.dispatchEvent(new Event('change')); }})()""")
                page.wait_for_function(f"document.documentElement.lang === '{code}'", timeout=4000)
                text = page.inner_text("body")
                for prefix in ["dcui.", "grp.", "cwui.", "hero.", "err.", "dc.f."]:
                    assert prefix not in text, f"{code}: cheie brută {prefix}… pe ecran"
        check("în germană, greacă și ucraineană nu apare nicio cheie netradusă", no_raw_keys)
        ctx.close()

        # Telefon
        page, errors, ctx = open_page(browser, html_ro, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)

        def mobile_overflow():
            for tab in ["#tab-dashboard", "#tab-config"]:
                page.click(tab)
                page.wait_for_timeout(250)
                sw = page.evaluate("document.documentElement.scrollWidth")
                assert sw <= 390, f"{tab}: lățime {sw}px > 390px (scroll orizontal)"
        check("pe telefon (390 px) nimic nu iese în lateral", mobile_overflow)

        def mobile_targets():
            small = page.eval_on_selector_all(
                "#panel-config .switch-item input, #panel-config .btn",
                "ns => ns.filter(n => n.offsetParent).map(n => { const r = n.getBoundingClientRect(); return [n.id || n.textContent.trim(), Math.round(r.height)]; }).filter(x => x[1] < 28)")
            assert not small, f"ținte prea mici pentru deget: {small[:5]}"
        check("butoanele și comutatoarele au cel puțin 28 px pe telefon", mobile_targets)
        ctx.close()

        # Mișcare redusă
        page, errors, ctx = open_page(browser, html_ro, viewport={"width": 1200, "height": 800}, reduced_motion="reduce")

        def reduced():
            anim = page.eval_on_selector(".hero-ring", "n => getComputedStyle(n).animationName")
            assert anim == "none", anim
            tr = page.eval_on_selector("#dc-enabled", "n => getComputedStyle(n, '::before').transitionDuration")
            assert tr in ("0s", ""), tr
        check("cu „reduce motion” din sistem nu se mișcă nimic", reduced)
        ctx.close()
        browser.close()

    failed = [r for r in RESULTS if not r[0]]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} teste E2E trecute")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
