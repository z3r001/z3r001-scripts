// -----------------------------------------------------------------------------
// Puncte de intrare Web App și Google Sheets UI
// -----------------------------------------------------------------------------
/**
 * Panoul controlează Telegram, e-mailul, webhook-urile și lista de site-uri. Dacă cineva publică
 * Web App-ul cu acces „Anyone”, fără gardul ăsta oricine cu linkul ar putea trimite spam din contul tău.
 * Cu „Execute as: Me”, getActiveUser() e gol pentru oricine nu e proprietarul.
 */
function isOwnerSession() {
  try {
    const active = String(Session.getActiveUser().getEmail() || "").toLowerCase();
    const owner = String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
    return active !== "" && active === owner;
  } catch (_) {
    return false;
  }
}

function assertOwner() {
  if (!isOwnerSession()) {
    throw new Error(t("err.access"));
  }
}

/** Folosit din Index.html: <?!= include('ui/Styles'); ?> — așa fiecare bucată de UI stă în fișierul ei. */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Datele cu care pornește panoul, injectate direct în pagină: limba, dicționarul, lista de limbi.
 * Fără ele, primul ecran ar apărea în engleză și apoi ar „sări” în limba aleasă.
 * Escapăm „<” ca un text tradus care conține „</script>” să nu poată rupe pagina.
 */
function buildUiBootJson() {
  const lang = getLanguage();
  const boot = {
    version: APP_VERSION,
    i18n: getUiDictionary(lang),
    languages: listLanguages()
  };
  return JSON.stringify(boot).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function renderDashboardHtml() {
  const template = HtmlService.createTemplateFromFile("Index");
  template.bootJson = buildUiBootJson();
  template.lang = getLanguage();
  return template.evaluate();
}

/** Pagina de setări rapide, cu datele deja în ea. */
function renderSettingsHtml() {
  const template = HtmlService.createTemplateFromFile("Settings");
  let panelUrl = "";
  try {
    panelUrl = ScriptApp.getService().getUrl() || "";
  } catch (_) {}
  template.bootJson = JSON.stringify({
    settings: describeMonitorSettings_(PropertiesService.getScriptProperties().getProperties()),
    panelUrl: panelUrl
  }).replace(/</g, "\\u003c");
  return template.evaluate()
    .setTitle("Website Monitor — setări rapide")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function doGet(e) {
  if (!isOwnerSession()) {
    const title = escapeHtml(t("web.denied.title"));
    return HtmlService.createHtmlOutput(
      `<!DOCTYPE html><meta charset='utf-8'><title>${title}</title>` +
      `<p style='font-family:sans-serif;padding:2rem'>${escapeHtml(t("web.denied.body"))}</p>`
    ).setTitle(t("web.denied.title"));
  }
  // ?page=settings → setările rapide; orice altceva → panoul. Garda de proprietar e mai sus, pentru ambele.
  const page = e && e.parameter ? String(e.parameter.page || "") : "";
  if (page === "settings") return renderSettingsHtml();
  return renderDashboardHtml()
    .setTitle(t("app.title"))
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("Website Monitor")
      .addItem(t("menu.open"), "openDashboardModal")
      .addSeparator()
      .addItem(t("menu.run"), "runNow")
      .addItem(t("menu.trigger"), "installTrigger")
      .addToUi();
  } catch (_) {
    // Ignorăm când scriptul rulează standalone fără container Sheet activ
  }
}

function openDashboardModal() {
  const html = renderDashboardHtml()
    .setWidth(1280)
    .setHeight(840);
  SpreadsheetApp.getUi().showModalDialog(html, t("app.title"));
}
