/**
 * Jellyfins echte Weboberfläche mit erfundenen Daten: nur die Dateien unter /web/ kommen vom Server, jede Abfrage
 * beantwortet der Testserver. So lassen sich Jellyfins eigene Seiten (Einstellungen, Metadaten-Manager) ohne
 * Anmeldung und ohne Zugriff auf echte Daten gestalten.
 *
 *   node test/real-web.js http://server:8096 [port]   ->   http://localhost:8098/web/#/mypreferencesmenu
 */
const http = require("http");
const path = require("path");
const { fork } = require("child_process");

const TARGET = new URL(process.argv[2] || "http://localhost:8096");
const PORT = Number(process.argv[3] || 8098);
const MOCK = PORT + 1000;
const child = fork(path.join(__dirname, "mock-server.js"), { env: { ...process.env, PORT: String(MOCK) } });
process.on("exit", () => child.kill());

const policy = { IsAdministrator: true, EnableUserPreferenceAccess: true, EnableMediaPlayback: true, EnableAllFolders: true, EnableContentDeletion: true, EnableContentDownloading: true, EnableAudioPlaybackTranscoding: true, EnableVideoPlaybackTranscoding: true, EnableCollectionManagement: true, EnableSubtitleManagement: true, AuthenticationProviderId: "x", PasswordResetProviderId: "x", SyncPlayAccess: "CreateAndJoinGroups" };
const configuration = { AudioLanguagePreference: "ger", PlayDefaultAudioTrack: true, SubtitleLanguagePreference: "", SubtitleMode: "Default", HidePlayedInLatest: true, EnableNextEpisodeAutoPlay: true, OrderedViews: [], LatestItemsExcludes: [], MyMediaExcludes: [], GroupedFolders: [] };
// Mit SKYFIN_USER=111…1 passen Nutzer und Profile aus test/raum zusammen (Anmelden per QR-Code, „Wer schaut?“).
const USER = process.env.SKYFIN_USER || "u1";
const user = { Id: USER, Name: "Alex", ServerId: "srv", HasPassword: true, HasConfiguredPassword: true, Policy: policy, Configuration: configuration };
const info = { Id: "srv", ServerName: "Skyfin", Version: "12.1.0", ProductName: "Jellyfin Server", StartupWizardCompleted: true, CastReceiverApplications: [{ Id: "c1", Name: "Stable" }], LocalAddress: `http://localhost:${PORT}` };
const cultures = [["German", "de", "ger"], ["English", "en", "eng"], ["French", "fr", "fre"]].map(([Name, two, three]) => ({ Name, DisplayName: Name, TwoLetterISOLanguageName: two, ThreeLetterISOLanguageName: three, ThreeLetterISOLanguageNames: [three] }));
const folder = (Id, Name, extra) => ({ Id, Name, ServerId: "srv", Type: "Folder", IsFolder: true, LockedFields: [], Genres: [], Tags: [], Studios: [], People: [], ProviderIds: {}, ImageTags: {}, BackdropImageTags: [], UserData: {}, ...extra });
const libraries = [["lib1", "Filme", "movies"], ["lib2", "Serien", "tvshows"], ["lib3", "Playlists", "playlists"]].map(([id, name, CollectionType]) => folder(id, name, { Type: "CollectionFolder", CollectionType }));
const editable = {
  ...folder("f1", "A"), Id: "f1", Path: "/medien/A", DateCreated: "2026-06-14T10:00:00Z", CanDelete: true,
  Overview: "", Genres: ["Abenteuer", "Komödie"], Tags: ["Familie"], People: [{ Id: "p1", Name: "Anna Berg", Type: "Actor", Role: "Mara" }, { Id: "p2", Name: "Jonas Feld", Type: "Director" }],
};

const answers = {
  "/system/info/public": info, "/system/info": info, "/system/endpoint": { IsLocal: true, IsInNetwork: true },
  "/users/me": user, "/users/u1": user, [`/users/${USER}`]: user, "/users/public": [], "/users": [user],
  "/branding/configuration": { LoginDisclaimer: "", CustomCss: "", SplashscreenEnabled: false }, "/quickconnect/enabled": false,
  "/localization/cultures": cultures, "/localization/countries": [{ Name: "DE", DisplayName: "Deutschland", TwoLetterISORegionName: "DE" }],
  "/localization/parentalratings": [{ Name: "FSK-6", Value: 6 }, { Name: "FSK-12", Value: 12 }],
  "/library/mediafolders": { Items: libraries, TotalRecordCount: 3 }, "/userviews": { Items: libraries, TotalRecordCount: 3 }, "/userviews/groupingoptions": [],
  "/playback/bitratetest": {}, "/sessions": [], "/plugins": [{ Id: "p1", Name: "Skyfin", Version: "1.0.0.0", Status: "Active", CanUninstall: true, HasImage: false }], "/web/configurationpages": [], "/livetv/channels": { Items: [], TotalRecordCount: 0 },
  "/system/configuration": {}, "/syncplay/list": [], "/users/u1/groupingoptions": [{ Id: "lib1", Name: "Filme" }, { Id: "lib2", Name: "Serien" }],
  "/items/f1/ancestors": [libraries[0]],
};

const send = (res, data, status = 200) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
};
const pass = (req, res, host, port, change) => {
  const up = http.request({ hostname: host, port, method: req.method, path: req.url, headers: { accept: req.headers.accept || "*/*", host: `${host}:${port}`, ...(port === MOCK && req.headers.cookie && { cookie: req.headers.cookie }), ...(port === MOCK && /^\/Skyfin\//i.test(req.url) && { authorization: req.headers.authorization || "", "content-type": req.headers["content-type"] || "" }) } }, (from) => {
    if (!change) {
      res.writeHead(from.statusCode, from.headers);
      return from.pipe(res);
    }
    const chunks = [];
    from.on("data", (chunk) => chunks.push(chunk));
    from.on("end", () => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(change(Buffer.concat(chunks).toString("utf8")));
    });
  });
  up.on("error", (error) => {
    if (!res.headersSent) res.writeHead(502);
    res.end(error.message);
  });
  if (change) up.end();
  else req.pipe(up);
};

const servers = { Servers: [{ Id: "srv", Name: "Skyfin", ManualAddress: `http://localhost:${PORT}`, LastConnectionMode: 2, DateLastAccessed: 1, AccessToken: USER === "u1" ? "nur-test" : "admin", UserId: USER }] };
const head = `<script>if(!sessionStorage.getItem("skyfin-app"))localStorage.setItem("jellyfin_credentials",${JSON.stringify(JSON.stringify(servers))});localStorage.setItem("enableAutoLogin","true");</script>
<link rel="stylesheet" id="skyfin-theme" href="/Skyfin/theme.css"><link rel="stylesheet" id="skyfin-style" href="/Skyfin/skyfin.css"><script defer src="/Skyfin/skyfin.js"></script></head>`;

let denied = false;
let signedOut = false;
let picture = null;

http
  .createServer((req, res) => {
    const p = req.url.split("?")[0].toLowerCase().replace(/\/$/, "") || "/";
    // Ungültige Anmeldung nachstellen: /mock/401 schaltet um, danach lehnt der Server die Plugin-Abfragen ab.
    if (p === "/mock/401") return send(res, (denied = !denied));
    // /mock/abgemeldet schaltet um: Die Oberfläche beginnt mit Jellyfins Anmeldeseite, jedes Passwort stimmt.
    if (p === "/mock/abgemeldet") return send(res, (signedOut = !signedOut));
    if (p === "/users/authenticatebyname") return send(res, { User: user, SessionInfo: { Id: "sess1", UserId: USER }, AccessToken: USER === "u1" ? "nur-test" : "admin", ServerId: "srv" });
    if (denied && (p === "/plugins" || p === "/packages")) return send(res, {}, 401);
    // Einstellungsseite des Plugins in der echten Oberfläche: /web/#/configurationpage?name=Skyfin
    if (p === "/web/configurationpage") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(require("fs").readFileSync(path.join(__dirname, "..", "src", "Jellyfin.Plugin.Skyfin", "Configuration", "configPage.html")));
    }
    if (/^\/plugins\/[^/]+\/configuration$/.test(p) && req.method === "GET") return send(res, require("./config-page").defaults());
    if (p === "/packages") return send(res, [{ guid: "p2", name: "Beispiel", category: "General", versions: [{ version: "2.0.0.0", VersionNumber: "2.0.0.0" }] }]);
    // Profilbild wie Jellyfin annehmen: Base64 im Text, der Bildtyp steht im Kopf.
    if (p === "/userimage" && req.method === "POST") {
      const parts = [];
      req.on("data", (chunk) => parts.push(chunk));
      return req.on("end", () => {
        picture = { type: req.headers["content-type"], data: Buffer.from(Buffer.concat(parts).toString(), "base64") };
        user.PrimaryImageTag = String(Date.now());
        res.writeHead(204);
        res.end();
      });
    }
    if (p === "/users/u1/images/primary" || p === "/userimage") {
      res.writeHead(picture ? 200 : 404, { "content-type": picture ? picture.type : "text/plain" });
      return res.end(picture ? picture.data : "");
    }
    if (answers[p] !== undefined) return send(res, answers[p]);
    if (p === "/") {
      res.writeHead(302, { location: "/web/" });
      return res.end();
    }
    if (p === "/web" || p === "/web/index.html") {
      return pass(req, res, TARGET.hostname, TARGET.port || 80, (html) =>
        html.replace(/<(link|script|style)[^>]*data-skyfin[^>]*>(?:[\s\S]*?<\/\1>)?/gi, (hit, tag) => (tag.toLowerCase() === "link" ? "" : "")).replace("</head>", signedOut ? head.replace(/<script>[\s\S]*?<\/script>/, "") : head)
      );
    }
    if (p.startsWith("/web/")) return req.method === "GET" ? pass(req, res, TARGET.hostname, TARGET.port || 80) : send(res, {}, 405);
    if (p === "/skyfin/config") {
      return http.get(`http://localhost:${MOCK}/Skyfin/config`, (from) => {
        let text = "";
        from.on("data", (chunk) => (text += chunk));
        from.on("end", () => send(res, { ...JSON.parse(text), themeMode: "Bundled", homeEnabled: true, ...JSON.parse(process.env.SKYFIN_CONFIG || "{}") }));
      });
    }
    if (p.startsWith("/displaypreferences/") && !/client=skyfin/i.test(req.url)) return req.method === "POST" ? send(res, {}, 204) : send(res, { Id: "usersettings", Client: "emby", CustomPrefs: {} });
    if (/^\/items\/[^/]+\/metadataeditor$/.test(p)) return send(res, { ParentalRatingOptions: answers["/localization/parentalratings"], Countries: answers["/localization/countries"], Cultures: cultures, ExternalIdInfos: [{ Name: "TheMovieDb", Key: "Tmdb", Type: "Movie" }], ContentTypeOptions: [] });
    if (/^\/(users\/u1\/)?items\/f\d+$/.test(p)) return send(res, { ...editable, Id: p.split("/").pop(), Name: "ABCDEFGHIJ"[Number(p.slice(-1)) - 1] || "A" });
    if (/^\/(users\/u1\/)?items\/lib\d$/.test(p)) return send(res, libraries[Number(p.slice(-1)) - 1]);
    if (/^\/(users\/u1\/)?items$/.test(p) && /parentid=lib1/i.test(req.url)) return send(res, { Items: [..."ABCDEFGHIJ"].map((name, i) => folder(`f${i + 1}`, name)), TotalRecordCount: 10 });
    if (req.method === "POST" && !p.startsWith("/displaypreferences/") && !/\/playbackinfo$|^\/sessions\/playing|^\/skyfin\/(tv|profiles)(\/|$)/.test(p)) {
      res.writeHead(204);
      return res.end();
    }
    return pass(req, res, "localhost", MOCK);
  })
  .listen(PORT, () => console.log(`Echte Oberfläche mit Testdaten: http://localhost:${PORT}/web/`));
