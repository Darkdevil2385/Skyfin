// Einstellungsseite ohne Server: Vorgaben aus PluginConfiguration.cs, Speichern landet nur in window.__saved.
const fs = require("fs");
const path = require("path");
const DIR = path.join(__dirname, "..", "src", "Jellyfin.Plugin.Skyfin", "Configuration");

const defaults = () => {
  const cs = fs.readFileSync(path.join(DIR, "PluginConfiguration.cs"), "utf8");
  const config = {};
  for (const [, type, name, value] of cs.matchAll(/public (\w+) (\w+) \{ get; set; \}(?: = (.+);)?/g)) {
    if (!value) config[name] = type === "bool" ? false : type === "int" ? 0 : "";
    else if (value === "string.Empty") config[name] = "";
    else if (/^(true|false|\d+)$/.test(value)) config[name] = JSON.parse(value);
    else if (value.startsWith('"')) config[name] = JSON.parse(value);
    else config[name] = value.split(".").pop();
  }
  return config;
};

module.exports = () => {
  const config = defaults();
  const html = fs.readFileSync(path.join(DIR, "configPage.html"), "utf8");
  const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
  return `<!doctype html><html lang="de" class="skyfin-themed" style="--skyfin-brand:'Skyfin'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Skyfin – Einstellungen</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons"><link rel="stylesheet" href="/Skyfin/skyfin.css">
<style>html,body{margin:0;background:#15121c;color:#e8dff0;font-family:system-ui,Segoe UI,sans-serif}.page{padding:24px}</style>
<script>
  window.__config = ${JSON.stringify(config)};
  const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(r)));
  // ?lang=en: Sprache ist schon geladen; ?lang=en&spaet: skyfin.js meldet sie erst nach einer Sekunde.
  const query = new URLSearchParams(location.search);
  if (query.get("lang")) {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "/Skyfin/lang/" + query.get("lang") + ".json", false);
    xhr.send();
    const ready = { language: query.get("lang"), texts: JSON.parse(xhr.responseText), config: { languages: ["de", "en", "fr"] } };
    window.__skyfin = query.has("spaet") ? {} : ready;
    if (query.has("spaet")) setTimeout(() => { Object.assign(window.__skyfin, ready); dispatchEvent(new Event("skyfin-language")); }, 1000);
  }
  window.Dashboard = { showLoadingMsg() {}, hideLoadingMsg() {}, processPluginConfigurationUpdateResult() {}, alert() {} };
  window.ApiClient = {
    serverAddress: () => "https://jellyfin.example.com",
    getPluginConfiguration: () => Promise.resolve(JSON.parse(JSON.stringify(window.__config))),
    updatePluginConfiguration: (id, c) => { window.__saved = c; window.__skyfin = window.__skyfin || {}; window.__skyfin.refresh = async () => { window.__refreshed = (window.__refreshed || 0) + 1; }; return Promise.resolve({}); },
    getUrl: (p, q) => "/" + p + (q ? "?" + new URLSearchParams(q) : ""), getJSON: json, ajax: (o) => fetch(o.url, { method: o.type, body: o.data }),
    getCurrentUserId: () => "u1", serverId: () => "srv", accessToken: () => "", getUserViews: () => json("/UserViews"),
  };
</script></head><body>${body}<script>document.getElementById("skyfinConfigPage").dispatchEvent(new CustomEvent("pageshow"));document.getElementById("skyfinConfigPage").dispatchEvent(new CustomEvent("viewshow"));</script></body></html>`;
};
module.exports.defaults = defaults;
