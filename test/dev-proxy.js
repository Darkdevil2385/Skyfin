/*
 * Skyfin Test-Proxy: reicht einen echten Jellyfin-Server durch und liefert Skyfin
 * (skyfin.js, skyfin.css, theme.css, config) direkt aus dem Projektordner.
 *
 *   node test/dev-proxy.js [http://server:8096] [port]
 *   -> http://localhost:8099/web/
 *
 * Konfiguration: Die Plugin-Konfiguration des Servers wird übernommen und mit
 * test/dev-config.json überschrieben (falls vorhanden).
 */
const http = require("http");
const https = require("https");
const net = require("net");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const TARGET = new URL(process.argv[2] || process.env.SKYFIN_TARGET || "http://localhost:8096");
const PORT = Number(process.argv[3] || process.env.PORT || 8099);
const WEB = path.join(__dirname, "..", "src", "Jellyfin.Plugin.Skyfin", "Web");
const DEV_CONFIG = path.join(__dirname, "dev-config.json");
const LOGIN_MOCK = path.join(__dirname, "login-mock.jpg");

/** Wie SkyfinTag.LoginStyle, nur für die Testumgebung: loginBackground/loginColor/loginDimPercent aus dev-config.json. */
const loginStyle = () => {
  let config = {};
  try {
    config = JSON.parse(fs.readFileSync(DEV_CONFIG, "utf8"));
  } catch {}
  const dim = config.loginDimPercent ?? 50;
  const color = config.loginBackground === "Color" ? config.loginColor : "";
  const own = config.loginBackground === "Image" && fs.existsSync(LOGIN_MOCK);
  if (!color && !own && dim === 50) return "";
  const source = color ? "" : own ? `/Skyfin/login-image?v=${fs.statSync(LOGIN_MOCK).mtimeMs}` : "/Skyfin/login.jpg";
  const shade = (n) => `rgba(12,14,22,${Math.min((n * dim) / 50, 0.96)})`;
  const layers = color
    ? "radial-gradient(120% 90% at 50% 0,rgba(255,255,255,.08),transparent 60%)"
    : `radial-gradient(ellipse 55% 60% at 50% 48%,${shade(0.55)} 0%,transparent 100%),linear-gradient(0deg,${shade(0.85)} 0%,transparent 35%,transparent 75%,${shade(0.6)} 100%),url("${source}")`;
  return `<style data-skyfin-boot="login" data-login-src="${source}">html #loginPage,html #skyfin-boot{background-color:${color || "#0c0e16"}!important;background-image:${layers}!important;background-position:center!important;background-repeat:no-repeat!important;background-size:cover!important}</style>\n`;
};
const FONT_MOCK = process.env.SKYFIN_FONTS || path.join(__dirname, "fonts-mock");
const client = TARGET.protocol === "https:" ? https : http;

const LOCAL_FILES = {
  "/skyfin/skyfin.js": ["skyfin.js", "application/javascript; charset=utf-8"],
  "/skyfin/restart-helper.js": ["restart-helper.js", "application/javascript; charset=utf-8"],
  "/skyfin/skyfin.css": ["skyfin.css", "text/css; charset=utf-8"],
  "/skyfin/theme.css": ["skyfin-theme.css", "text/css; charset=utf-8"],
  "/skyfin/logo.png": ["logo.png", "image/png"],
  "/skyfin/login.jpg": ["login.jpg", "image/jpeg"],
};

const devVersion = () => `dev-${Date.now()}`;

const forwardHeaders = (headers, extra) => {
  const out = { ...headers, ...extra };
  out.host = TARGET.host;
  if (out.origin) out.origin = TARGET.origin;
  if (out.referer) out.referer = out.referer.replace(/^https?:\/\/[^/]+/, TARGET.origin);
  return out;
};

const fetchTarget = (req, extraHeaders) =>
  new Promise((resolve, reject) => {
    const upstream = client.request(
      { protocol: TARGET.protocol, hostname: TARGET.hostname, port: TARGET.port, method: req.method, path: req.url, headers: forwardHeaders(req.headers, extraHeaders) },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    upstream.on("error", reject);
    upstream.end();
  });

const sendLocal = (res, file, type) => {
  fs.readFile(path.join(WEB, file), (error, data) => {
    if (error) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    res.end(data);
  });
};

const sendConfig = async (req, res) => {
  let config = {};
  try {
    const remote = await fetchTarget({ method: "GET", url: "/Skyfin/config", headers: { accept: "application/json" } });
    if (remote.status === 200) config = JSON.parse(remote.body.toString("utf8"));
  } catch (error) {
    console.warn("Server-Konfiguration nicht erreichbar:", error.message);
  }
  try {
    if (fs.existsSync(DEV_CONFIG)) Object.assign(config, JSON.parse(fs.readFileSync(DEV_CONFIG, "utf8")));
  } catch (error) {
    console.warn("dev-config.json ungültig:", error.message);
  }
  if (!config.languages) config.languages = ["de", "en"];
  config.version = devVersion();
  res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(config));
};

const sendIndex = async (req, res) => {
  const remote = await fetchTarget(req, { "accept-encoding": "identity" });
  let html = remote.body.toString("utf8");
  const version = devVersion();
  const tag = `<style data-skyfin-boot="brand">:root{--skyfin-brand:"Skyfin"}</style><link rel="stylesheet" data-skyfin id="skyfin-theme" href="/Skyfin/theme.css?v=${version}" />
<link rel="stylesheet" data-skyfin id="skyfin-style" href="/Skyfin/skyfin.css?v=${version}" />
<style data-skyfin-boot="home">#skyfin-boot{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:#0c0e16 url("/Skyfin/login.jpg") center/cover no-repeat}#skyfin-boot .skyfin-boot-card{display:flex;flex-direction:column;align-items:center;width:min(26.5rem,calc(100vw - 2rem));padding:2.1rem 2rem 1.8rem;border:1px solid rgba(236,230,245,.1);border-radius:20px;background:rgba(12,14,22,.72)}#skyfin-boot img{width:4.4rem;height:4.4rem;object-fit:contain}#skyfin-boot b{margin-top:.85rem;color:#fff;font-size:1.55rem}#skyfin-boot i{display:block;width:1.7rem;height:1.7rem;margin-top:1.15rem;border:.18rem solid rgba(255,255,255,.16);border-top-color:#b69dff;border-radius:50%;animation:skyfin-boot-spin .7s linear infinite}@keyframes skyfin-boot-spin{to{transform:rotate(360deg)}}</style>
<script data-skyfin data-skyfin-colors>try{var v=JSON.parse(localStorage.getItem("skyfin_theme_vars")||"null");if(v&&typeof v==="object"){var s=document.documentElement.style;for(var k in v)if(/^--[\\w-]+$/.test(k)&&typeof v[k]==="string")s.setProperty(k,v[k]);document.documentElement.classList.add("skyfin-themed");}}catch(e){}</script>
<script data-skyfin-boot="home">(function(){function show(){if(document.getElementById("skyfin-boot"))return;var d=document.createElement("div");d.id="skyfin-boot";d.innerHTML='<div class="skyfin-boot-card"><img alt="" src="/Skyfin/logo.png"><b></b><i></i></div>';document.documentElement.appendChild(d);}try{var c=localStorage.getItem("jellyfin_credentials")||"";if(!/"AccessToken":"[^"]/.test(c))return;var p=((location.hash||"#/").slice(1).split("?")[0].replace(/\\/+$/,"")||"/");if(!/^\\/(|home|home\\.html)$/i.test(p))return;document.documentElement.classList.add("skyfin-boot");show();setTimeout(function(){if(window.__skyfin)return;var b=document.getElementById("skyfin-boot");if(b)b.remove();document.documentElement.classList.remove("skyfin-boot");},10000);}catch(e){}})();</script>
${loginStyle()}<script data-skyfin defer src="/Skyfin/skyfin.js?v=${version}"></script>`;
  html = html.replace(/<link[^>]*data-skyfin[^>]*>/gi, "");
  html = html.replace(/<style[^>]*data-skyfin-boot[^>]*>[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<script[^>]*data-skyfin[^>]*>[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<script[^>]*Skyfin\/skyfin\.js[^>]*><\/script>/gi, "");
  html = html.includes("</head>") ? html.replace("</head>", `${tag}</head>`) : tag + html;
  const headers = { ...remote.headers, "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  delete headers["content-length"];
  delete headers["content-encoding"];
  delete headers["etag"];
  delete headers["last-modified"];
  res.writeHead(remote.status, headers);
  res.end(html);
};

const pipeToTarget = (req, res) => {
  const upstream = client.request(
    { protocol: TARGET.protocol, hostname: TARGET.hostname, port: TARGET.port, method: req.method, path: req.url, headers: forwardHeaders(req.headers) },
    (up) => {
      const headers = { ...up.headers };
      if (headers.location) headers.location = headers.location.replace(TARGET.origin, `http://localhost:${PORT}`);
      res.writeHead(up.statusCode, headers);
      up.pipe(res);
    }
  );
  upstream.on("error", (error) => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end(`Jellyfin nicht erreichbar: ${error.message}`);
  });
  req.pipe(upstream);
};

const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(req.url.split("?")[0]).toLowerCase();
  try {
    if (LOCAL_FILES[pathname]) return sendLocal(res, ...LOCAL_FILES[pathname]);
    // Eigenes Bild der Anmeldeseite: bleibt lokal in test/login-mock.jpg.
    if (pathname === "/skyfin/login-image") {
      if (req.method === "DELETE") {
        fs.rmSync(LOGIN_MOCK, { force: true });
        res.writeHead(204);
        return res.end();
      }
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        fs.writeFileSync(LOGIN_MOCK, Buffer.concat(chunks));
        res.writeHead(204);
        return res.end();
      }
      if (!fs.existsSync(LOGIN_MOCK)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
      return res.end(fs.readFileSync(LOGIN_MOCK));
    }
    if (pathname === "/skyfin/config") return await sendConfig(req, res);
    // Persönliche Einstellungen: liegt test/prefs-mock.json da, bleiben sie lokal und der echte Server unberührt.
    if (pathname === "/displaypreferences/skyfin" && fs.existsSync(path.join(__dirname, "prefs-mock.json"))) {
      const file = path.join(__dirname, "prefs-mock.json");
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const dto = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        fs.writeFileSync(file, (dto.CustomPrefs && dto.CustomPrefs.settings) || "{}");
        res.writeHead(204);
        return res.end();
      }
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify({ Id: "skyfin", Client: "Skyfin", CustomPrefs: { settings: fs.readFileSync(file, "utf8") } }));
    }
    // Kino-Erinnerungen: in der Testumgebung lokal speichern statt in den DisplayPreferences des echten Servers.
    if (pathname === "/displaypreferences/skyfin-reminders") {
      const file = path.join(__dirname, "reminders-mock.json");
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const dto = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        fs.writeFileSync(file, (dto.CustomPrefs && dto.CustomPrefs.list) || "[]");
        res.writeHead(204);
        return res.end();
      }
      const list = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "[]";
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify({ Id: "skyfin-reminders", Client: "Skyfin", CustomPrefs: { list } }));
    }
    const lang = /^\/skyfin\/lang\/([a-z]{2})\.json$/.exec(pathname);
    if (lang && fs.existsSync(path.join(__dirname, "../src/Jellyfin.Plugin.Skyfin/Web/lang", `${lang[1]}.json`))) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(fs.readFileSync(path.join(__dirname, "../src/Jellyfin.Plugin.Skyfin/Web/lang", `${lang[1]}.json`)));
    }
    if (pathname === "/skyfin/streaming" && fs.existsSync(path.join(__dirname, "streaming-mock.json"))) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(fs.readFileSync(path.join(__dirname, "streaming-mock.json")));
    }
    // Kommende Folgen: Jede dritte angefragte Serie bekommt einen erfundenen Termin.
    if (pathname === "/skyfin/upcoming-episodes") {
      const ids = (new URL(req.url, "http://x").searchParams.get("ids") || "").split(",").filter(Boolean);
      const list = ids.filter((id) => Number(id) % 3 === 0).map((id, i) => {
        const date = new Date(Date.now() + (i * 3 % 40) * 86400000);
        const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        return { id, date: day, season: 1 + (i % 4), episode: i % 5 === 1 ? 1 : 3 + i, name: i % 2 ? "Testfolge" : `Folge ${3 + i}`, overview: "", finale: i % 7 === 3 };
      });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify(list));
    }
    if (pathname === "/skyfin/ratings/info" || pathname === "/skyfin/ratings/import") {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify({ added: req.method === "POST" ? 12 : 0, count: req.method === "POST" ? 524 : 512, files: 431 }));
    }
    if (pathname === "/skyfin/ratings") {
      const imdb = new URL(req.url, "http://x").searchParams.get("imdb") || "";
      const n = Number(imdb.replace(/\D/g, "")) || 0;
      // So lange braucht OMDb ungefähr: damit fällt in der Testumgebung auf, was zu spät nachgeladen wird.
      await new Promise((resolve) => setTimeout(resolve, 350));
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify({ imdb: 5 + (n % 45) / 10, votes: n % 900000, tomatoes: n % 101, metacritic: n % 4 ? 40 + (n % 55) : null }));
    }
    // Kinostarts: solange der echte Server das alte Plugin hat, Beispieldaten aus test/cinema-mock.json.
    if (pathname === "/skyfin/cinema" && fs.existsSync(path.join(__dirname, "cinema-mock.json"))) {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(fs.readFileSync(path.join(__dirname, "cinema-mock.json")));
    }
    // Eigene Schriften: Der echte Server kennt die Endpunkte erst ab 1.5.0.30. Liegt ein Testordner in
    // SKYFIN_FONTS (mit _list.json und _fonts.css aus FontLibrary), wird er hier ausgeliefert.
    if (pathname.startsWith("/skyfin/fonts") && FONT_MOCK && fs.existsSync(FONT_MOCK)) {
      const send = (file, type) => {
        res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
        return res.end(fs.readFileSync(file));
      };
      if (pathname === "/skyfin/fonts") return send(path.join(FONT_MOCK, "_list.json"), "application/json; charset=utf-8");
      if (pathname === "/skyfin/fonts/css") return send(path.join(FONT_MOCK, "_fonts.css"), "text/css; charset=utf-8");
      if (pathname === "/skyfin/fonts/info") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ folder: "/var/lib/jellyfin/plugins/configurations/Skyfin/fonts", exists: true, families: JSON.parse(fs.readFileSync(path.join(FONT_MOCK, "_list.json"), "utf8")).length }));
      }
      const file = path.normalize(path.join(FONT_MOCK, decodeURIComponent(req.url.split("?")[0]).replace(/^\/skyfin\/fonts\/file\//i, "")));
      if (file.startsWith(path.normalize(FONT_MOCK)) && fs.existsSync(file)) return send(file, "font/ttf");
      res.writeHead(404);
      return res.end();
    }
    if (pathname === "/packages/skyfin") {
      // Entspricht der Antwort von SkyfinController.GetPackageInfo.
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({
        name: "Skyfin", description: "", overview: "Startseite mit Hero-Slider und Theme", owner: "Darkdevil2385", category: "General",
        guid: "5f6c2a3e-8b1d-4c7a-9e2f-3a6b7c8d9e01",
        versions: [{ version: "1.5.0.19", VersionNumber: "1.5.0.19", changelog: "Von Hand installiert – Updates über die ZIP-Datei.", targetAbi: "12.1.0.0", sourceUrl: "", checksum: "", timestamp: "", repositoryName: "Lokal installiert", repositoryUrl: "" }],
        imageUrl: "",
      }));
    }
    if (pathname === "/web/configurationpage" && /[?&]name=skyfin(&|$)/i.test(req.url)) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(fs.readFileSync(path.join(WEB, "..", "Configuration", "configPage.html")));
    }
    if (req.method === "GET" && (pathname === "/web/" || pathname === "/web/index.html")) return await sendIndex(req, res);
    if (pathname === "/" || pathname === "/web") {
      res.writeHead(302, { location: "/web/" });
      return res.end();
    }
    pipeToTarget(req, res);
  } catch (error) {
    console.error(req.url, error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

server.on("upgrade", (req, socket, head) => {
  const upstream = net.connect(Number(TARGET.port) || 80, TARGET.hostname, () => {
    const headers = forwardHeaders(req.headers);
    const lines = Object.entries(headers).map(([k, v]) => `${k}: ${v}`);
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join("\r\n")}\r\n\r\n`);
    if (head && head.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  const close = () => {
    socket.destroy();
    upstream.destroy();
  };
  upstream.on("error", close);
  socket.on("error", close);
});

server.listen(PORT, () => {
  console.log(`Skyfin Test-Proxy: http://localhost:${PORT}/web/  ->  ${TARGET.origin}`);
});
