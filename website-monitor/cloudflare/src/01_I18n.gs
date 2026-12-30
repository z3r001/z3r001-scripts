/**
 * Website Monitor — motorul de traduceri (i18n)
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 *
 * O singură sursă de adevăr pentru server și browser: fiecare limbă e un fișier `i18n/xx.gs`
 * care se înregistrează singur în globalThis.WM_I18N. Panoul primește același dicționar la
 * încărcare, deci un text se traduce într-un singur loc și apare la fel în panou, e-mail,
 * Telegram și Calendar.
 *
 * De ce globalThis și nu un const: Apps Script rulează fișierele .gs în ordinea din proiect,
 * pe care nu o controlezi după un copy-paste. Un pachet de limbă care ar apela o funcție
 * definită mai jos ar crăpa la încărcare. Așa, ordinea nu mai contează deloc.
 *
 * Adaugi o limbă nouă: copiezi i18n/en.gs în i18n/xx.gs, traduci valorile, pui codul în
 * I18N_LANGS. Atât. Cheile lipsă cad automat pe engleză, deci nimic nu se strică pe jumătate.
 */

const I18N_DEFAULT = "en";

// Ordinea de aici e ordinea din selectorul de limbă.
const I18N_LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "pl", "ro", "nl", "uk", "ru", "cs", "hu", "el"]);

// Regulile CLDR de plural, doar pentru numere întregi (atât ne trebuie: minute, site-uri, verificări).
// Româna are „20 de minute”, poloneza/rusa/ucraineana au trei forme, franceza pune 0 la singular.
const I18N_PLURAL_RULES = Object.freeze({
  one_other: n => (n === 1 ? "one" : "other"),
  fr: n => (n === 0 || n === 1 ? "one" : "other"),
  ro: n => {
    if (n === 1) return "one";
    const m = n % 100;
    return (n === 0 || (m >= 1 && m <= 19)) ? "few" : "other";
  },
  pl: n => {
    if (n === 1) return "one";
    const m10 = n % 10;
    const m100 = n % 100;
    return (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) ? "few" : "many";
  },
  east_slavic: n => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return "one";
    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return "few";
    return "many";
  },
  cs: n => (n === 1 ? "one" : (n >= 2 && n <= 4 ? "few" : "other"))
});

let i18nRuntimeLang_ = null;

function i18nPacks() {
  return globalThis.WM_I18N || {};
}

function normalizeLang(code) {
  const c = String(code || "").toLowerCase().slice(0, 2);
  return I18N_LANGS.includes(c) && i18nPacks()[c] ? c : I18N_DEFAULT;
}

/** Limba salvată în proprietăți; o citim o singură dată pe execuție. */
function getLanguage(allProps = null) {
  if (i18nRuntimeLang_ && !allProps) return i18nRuntimeLang_;
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  i18nRuntimeLang_ = normalizeLang(props[STORAGE.LANG]);
  return i18nRuntimeLang_;
}

function setRuntimeLanguage(code) {
  i18nRuntimeLang_ = normalizeLang(code);
  return i18nRuntimeLang_;
}

function i18nRaw(key, lang) {
  const packs = i18nPacks();
  const own = packs[lang] && packs[lang].strings[key];
  if (own !== undefined) return own;
  const fallback = packs[I18N_DEFAULT] && packs[I18N_DEFAULT].strings[key];
  // Cheia lipsă se vede ca atare: mai bine „mail.footer” pe ecran decât un câmp gol care ascunde bug-ul.
  return fallback !== undefined ? fallback : key;
}

function i18nFill(template, params) {
  if (!params) return String(template);
  return String(template).replace(/\{(\w+)\}/g, (m, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : m
  ));
}

function pluralCategory(n, lang) {
  const meta = (i18nPacks()[lang] || i18nPacks()[I18N_DEFAULT]).meta;
  const rule = I18N_PLURAL_RULES[meta.plural] || I18N_PLURAL_RULES.one_other;
  return rule(Math.abs(Math.trunc(Number(n) || 0)));
}

/**
 * t("head.down", {name: "x"}) pentru text simplu.
 * Dacă valoarea din pachet e un obiect de plural, params.n alege forma.
 */
function t(key, params = null, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const raw = i18nRaw(key, L);
  if (raw && typeof raw === "object") {
    const n = params && params.n !== undefined ? params.n : 0;
    const cat = pluralCategory(n, L);
    const form = raw[cat] !== undefined ? raw[cat] : (raw.other !== undefined ? raw.other : (raw.many !== undefined ? raw.many : raw.one));
    return i18nFill(form, params);
  }
  return i18nFill(raw, params);
}

/** Variantă pentru HTML: traducerea se escapează, parametrii (deja HTML sigur) intră ca atare. */
function tHtml(key, htmlParams = null, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const raw = i18nRaw(key, L);
  const template = (raw && typeof raw === "object")
    ? (raw[pluralCategory(htmlParams && htmlParams.n, L)] || raw.other || raw.many || raw.one)
    : raw;
  return i18nFill(escapeHtml(template), htmlParams);
}

/** 99.41 -> "99,41" unde limba cere virgulă. */
function fmtDecimal(value, decimals = 2, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const meta = (i18nPacks()[L] || i18nPacks()[I18N_DEFAULT]).meta;
  const str = Number(value || 0).toFixed(decimals);
  return meta.dec === "," ? str.replace(".", ",") : str;
}

function listLanguages() {
  const packs = i18nPacks();
  return I18N_LANGS.filter(c => packs[c]).map(c => ({ code: c, name: packs[c].meta.name }));
}

/** Tot dicționarul unei limbi, pentru browser (fallback-ul englez e completat aici, nu în client). */
function getUiDictionary(lang) {
  const L = normalizeLang(lang);
  const packs = i18nPacks();
  return {
    lang: L,
    meta: packs[L].meta,
    strings: Object.assign({}, packs[I18N_DEFAULT].strings, packs[L].strings)
  };
}
