// Macht die Bilder für docs/wiki: Testserver mit erfundenen Titeln auf Englisch, aufgenommen mit Microsoft Edge ohne Fenster.
//
// Aufruf:  node tools/wiki-bilder.js [Name ...]
// Schneller geht es mit mehreren Aufrufen nebeneinander, jeder mit eigener Nummer: TEIL=1 node tools/wiki-bilder.js home-classic …
// Für die Bilder room-* und who-* muss „dotnet run --project test/raum“ laufen und das Testvideo vorhanden sein (test/raum/testvideo.html).
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "docs", "wiki", "images");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PART = Number(process.env.TEIL || 0);
const PORT = 8110 + PART * 2;
const BASE = `http://localhost:${PORT}`;
const PAGE = `${BASE}/web/index.html`;
// Zweiter Testserver mit Profilen und Anmeldung, für „who“.
const WHO = `http://localhost:${PORT + 1}`;
const HOME = "#/home";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Läuft vor Skyfin in der Seite: erfundene Antworten für das, was sonst TMDb und die Wiedergabe-Geschichte liefern. */
const inPage = (config) => {
  const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
  const soon = (id, title, offset, fsk, rating, overview, extra) => ({ id, title, originalTitle: "", overview, date: day(offset), rating, fsk, poster: `/Items/m${id}/Images/Primary`, backdrop: `/Items/m${id}/Images/Backdrop`, ...extra });
  const cinema = [
    soon(23, "The Silent Guest", 2, "12", 7.4, "A stranger checks into an empty hotel and never says a word. By morning, every guest knows a secret about him."),
    soon(24, "Land of Fire", 9, "16", 8.1, "At the end of the world, a lighthouse keeper finds the last map of a country that never existed."),
    soon(31, "Frost Flowers", 16, "6", 7.0, "Three siblings build a greenhouse in the ice."), soon(26, "Cloud Factory", 23, "0", 7.8, "Where do clouds come from? A girl finds out."),
    soon(29, "Moon Landing 9", 30, "12", 6.9, "The ninth mission was never announced."), soon(21, "Where the Tracks End", 37, "12", 7.2, "A night train, one passenger, no timetable."),
    soon(32, "The Cartographer", 44, "12", 7.7, "He draws places before they exist."), soon(35, "Trail of Light", 51, "6", 7.1, "A lantern leads the way home."),
    soon(30, "Amber", 58, "16", 7.5, "A find in the sea changes a whole village."), soon(28, "The Echo", 65, "16", 6.8, "She calls into the valley. Someone else answers."),
  ];
  const real = window.fetch;
  const answer = (data) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const q = url.searchParams;
    if (url.pathname === "/Skyfin/config") return answer({ ...(await (await real(input, init)).json()), heroTrailer: false, homeLayout: "Classic", homeClickToPlay: false, tmdbTrailers: true, externalRatings: true, cinemaRow: "Off", upcomingEpisodesRow: "Off", nightMode: "Off", topRow: "Off", streamingHint: false, ...config });
    if (url.pathname === "/Skyfin/status") return answer({ ...(await (await real(input, init)).json()), lastMiddlewareInjection: "just now", filePatch: "nicht nötig" });
    if (/^\/Items\/[ms]\d+$/.test(url.pathname)) return answer({ ...(await (await real(input, init)).json()), ProviderIds: { Imdb: "tt0000011", Tmdb: "11" } });
    // Kopfbereich: immer dieselben Titel zuerst; „Amber“ hat im gezeichneten Logo zu enge Buchstaben.
    if (url.pathname === "/Items" && (q.get("SortBy") || "").startsWith("Random")) {
      q.delete("Limit");
      const data = await (await real(url.href, init)).json();
      const first = ["m6", "m18", "m9", "m12", "m27", "m3"];
      const rank = (item) => (first.includes(item.Id) ? first.indexOf(item.Id) : 99);
      data.Items = data.Items.filter((item) => item.Id !== "m30").sort((a, b) => rank(a) - rank(b));
      return answer(data);
    }
    if (url.pathname === "/Skyfin/wishes") {
      const wish = (id, title, year, poster, status, names) => ({ id, media: "movie", title, year, poster: `/Items/m${poster}/Images/Primary`, status, names, mine: false, news: false });
      const wishes = [wish(1, "The Silent Guest", "2025", 23, "open", ["Sophie", "Max"]), wish(2, "Cloud Factory", "2024", 26, "open", ["Lena"]), wish(3, "Moon Landing 9", "2025", 29, "coming", ["Max"]), wish(4, "Twelve Islands", "2023", 25, "there", ["Sophie"])];
      return answer({ admin: true, open: 2, news: 0, wishes });
    }
    if (url.pathname === "/Skyfin/cinema") return answer(cinema);
    if (url.pathname === "/Skyfin/upcoming-episodes") return answer((q.get("ids") || "").split(",").slice(0, 6).map((id, i) => ({ id: Number(id), date: day([0, 1, 4, 9, 16, 30][i]), season: 2 + (i % 2), episode: [5, 1, 8, 1, 3, 10][i], finale: i === 5 })));
    if (url.pathname === "/Items" && q.get("SeriesStatus")) {
      const data = await (await real(input, init)).json();
      data.Items = data.Items.map((item, i) => ({ ...item, ProviderIds: { Tmdb: String(900 + i) } }));
      return answer(data);
    }
    if (url.pathname === "/Items" && q.get("SortBy") === "DatePlayed" && q.get("Limit") === "5000") {
      q.set("SortBy", "SortName");
      q.delete("Limit");
      const load = async (type) => (q.set("IncludeItemTypes", type), (await (await real(url.href, init)).json()).Items);
      const [movies, episodes] = [await load("Movie"), await load("Episode")];
      const year = new Date().getFullYear();
      const genres = [["Adventure", "Drama"], ["Comedy"], ["Science Fiction", "Adventure"], ["Crime", "Drama"], ["Animation"]];
      const many = [...movies, ...Array.from({ length: 96 }, (_, i) => ({ ...episodes[[0, 0, 1, 0, 2, 1, 3, 4][i % 8]], Id: `y${i}` }))];
      return answer({ Items: many.map((item, i) => ({ ...item, Genres: genres[i % 5], UserData: { Played: true, LastPlayedDate: new Date(year, [0, 1, 1, 2, 3, 4, 6, 8, 9, 9, 10, 10, 11][i % 13], 1 + ((i * 5) % 15), 20).toISOString() } })) });
    }
    return real(input, init);
  };
};

const prefs = (design = {}, more = {}) => ({ language: "en", navStyle: "Side", design: { themeColors: "Purple", homeLayout: "Classic", reduceMotion: true, ...design }, ...more });
const click = (selector) => `document.querySelector(${JSON.stringify(selector)}).click()`;
const byText = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}))`;
const menu = (text) => `${click(".skyfin-nav-profile a")};${byText(".skyfin-nav-menu a", text)}.click()`;
const row = (title) => `${byText(".skyfin-row", title)}.scrollIntoView({block:"center"})`;
const key = (name) => `document.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(name)}, bubbles: true }))`;
const mouse = (selector, n = 0) => `(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${n}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`;
const tab = (name) => `document.querySelector('.sfc-tab[data-tab="${name}"]').click()`;
const sub = (name) => `document.querySelector('.sfc-subtabs button[data-sub="${name}"]').click()`;
const settings = (name, more = {}) => ({ prefs: {}, url: `${BASE}/mock/config?lang=en`, run: [tab(name)], ...more });
const TMDB = { movieCollections: true, cinemaRow: "Top", upcomingEpisodesRow: "Top" };

// Name: { prefs, config, url, size, run: Schritte in der Seite, hover: Element unter der Maus }
const SHOTS = {
  "home-classic": {},
  "home-banner": { prefs: prefs({ homeLayout: "Banner" }) },
  "home-compact": { prefs: prefs({ homeLayout: "Compact" }) },
  "home-cinema": { prefs: prefs({ homeLayout: "Cinema" }) },
  "coming-up": { config: TMDB, run: [row("Coming up for you")] },
  "coming-soon-row": { config: TMDB },
  "coming-soon": { config: TMDB, run: [row("Coming soon"), `${byText(".skyfin-row", "Coming soon")}.querySelector(".skyfin-card").click()`] },
  "info-card": { run: [row("Recently")], hover: `(() => { const r = ${byText(".skyfin-row", "Recently")}.querySelectorAll(".skyfin-card")[3].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()` },
  "card-menu": { run: [row("Continue watching")], button: "right", hover: `(() => { const r = ${byText(".skyfin-row", "Continue watching")}.querySelectorAll(".skyfin-card")[3].getBoundingClientRect(); return [r.x + r.width / 2, r.y + 30]; })()` },
  "menu-side": { run: [click(".skyfin-nav-profile a")], hover: mouse(".skyfin-nav-profile a") },
  "menu-top": { prefs: prefs({}, { navStyle: "Top" }) },
  "menu-bottom": { prefs: prefs({}, { navStyle: "Bottom" }) },
  "library": { url: `${PAGE}#/movies?topParentId=lib1&collectionType=movies` },
  "genres": { url: `${PAGE}#/movies?topParentId=lib1&collectionType=movies&tab=2` },
  "search": { url: `${PAGE}#/search?query=the` },
  "favorites": { url: `${PAGE}#/home?tab=1` },
  "movie": { config: TMDB, url: `${PAGE}#/details?id=m11&serverId=srv` },
  "movie-more": { config: TMDB, url: `${PAGE}#/details?id=m11&serverId=srv`, run: [`[...document.querySelectorAll("h2,h3,.skyfin-row-title")].find((e) => /You might also like/.test(e.textContent)).scrollIntoView({ block: "center" })`] },
  "show": { url: `${PAGE}#/details?id=s0&serverId=srv` },
  "player": { url: `${PAGE}?osd=liste${HOME}`, pause: 13500 },
  "what-to-watch": { run: [menuless("r")], pause: 2500 },
  "your-year": { run: [menuless("j")], size: [1440, 1000] },
  "shortcuts": { run: [menuless("?")] },
  "kids": { prefs: prefs({ kidsMode: "On" }), again: true },
  "customize": { run: [menu("Customize Skyfin")] },
  "customize-colors": { run: [menu("Customize Skyfin"), `(() => { const s = [...document.querySelectorAll(".skyfin-prefs select")].find((e) => [...e.options].some((o) => o.value === "Custom" && /Custom colors/.test(o.text))); s.value = "Custom"; s.dispatchEvent(new Event("change", { bubbles: true })); s.scrollIntoView({ block: "center" }); })()`] },
  "customize-rows": { prefs: prefs({}, { rows: { mode: "Custom", list: [{ type: "ContinueWatchingCombined" }, { type: "MyList" }, { type: "Filter" }] } }), run: [menu("Customize Skyfin"), `${byText(".skyfin-prefs-section", "Home screen rows")}.scrollIntoView()`] },
  "customize-menu": { run: [menu("Customize Skyfin"), `${byText(".skyfin-prefs-section", "Position")}.scrollIntoView()`] },
  "avatars": { run: [menu("Choose avatar")] },
  "theme-light": { prefs: prefs({ themeColors: "Light" }) },
  "theme-oled": { prefs: prefs({ themeColors: "OledBlack" }) },
  "theme-green": { prefs: prefs({ themeColors: "Green" }) },
  "theme-ocean": { prefs: prefs({ themeColors: "Custom", customAccentColor: "#1fb6c9", customBackgroundColor: "#0c1a24", customTextColor: "#dff1f5", cardRadius: 12 }) },
  "top10": { config: { topRow: "Top" }, run: [row("Top 10")] },
  "music": { run: [music("My music")] },
  "radio": { run: [music("Radio"), `${byText(".skyfin-radio-card", "Jazz Lounge")}.click()`], pause: 3000 },
  "podcasts": { run: [music("Podcasts")], pause: 3000 },
  "podcast": { run: [music("Podcasts"), `new Promise((r) => setTimeout(r, 1500))`, `${byText(".skyfin-music-card", "Morning Coffee")}.click()`], pause: 3000 },
  "requests": { run: [entry("Requests")] },
  "mediathek": { run: [entry("Media libraries")], pause: 3500 },
  "who": { who: true },
  "phone-home": { size: [390, 844] },
  "phone-movie": { size: [390, 844], config: TMDB, url: `${PAGE}#/details?id=m11&serverId=srv` },
  "settings": settings("design"),
  "settings-fonts": settings("fonts"),
  "settings-login": settings("login"),
  "settings-rows": settings("rows"),
  "settings-music": settings("music"),
  "settings-profiles": settings("profiles", { run: [tab("profiles"), `(() => { const s = document.querySelector("#Profiles"); s.value = "All"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`] }),
  "settings-services": settings("services"),
  "settings-check": settings("system", { run: [tab("system"), sub("check"), `${byText("button", "Start check")}.click()`], pause: 4000 }),
  "settings-status": settings("system", { run: [tab("system"), sub("status")] }),
  "settings-party": settings("party"),
  "report": { run: [menu("Customize Skyfin"), `${byText(".skyfin-prefs button", "Report a problem")}.click()`] },
  "room-button": { url: `${PAGE}#/details?id=m11&serverId=srv`, run: [`document.querySelector('[title="Watch together"]').focus()`], hover: `(() => { const r = document.querySelector('[title="Watch together"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()` },
  "room-join": { room: "door" },
  "room": { room: "host" },
  "room-invite": { room: "host", run: [click("#open-invite"), `document.querySelector("#link").value = "https://jellyfin.example.com/Skyfin/rooms/…"`] },
  "room-settings": { room: "host", run: [click("#open-settings")] },
  "room-phone": { room: "guest", size: [390, 844] },
};
/** Punkt im Menü, danach im Bereich „Musik“ der Reiter. */
function entry(text) {
  return `${byText(".skyfin-nav a, .skyfin-nav button", text)}.click()`;
}
function music(name) {
  return `(async () => { ${entry("Music")}; await new Promise((r) => setTimeout(r, 1200)); const t = [...document.querySelectorAll(".skyfin-music [role=tab], .skyfin-music button")].find((e) => e.textContent.includes(${JSON.stringify(name)})); if (t) t.click(); })()`;
}
function menuless(name) {
  return key(name);
}

/* ---------------- Gruppenraum mit erfundenen Gästen ---------------- */
const GUESTS = [["Sophie", "Film/Nachtkurierin", "Popcorn is ready 🍿"], ["Max", "Games/Bergungsroboter", "I'm in!"], ["Lena", "Games/Kristallluchs", "Look at the little one ❤️"]];
const openRoom = async () => {
  const { id, hostKey } = await (await fetch(`${BASE}/Skyfin/rooms?itemId=m11`, { method: "POST", headers: { Authorization: "Test" } })).json();
  const call = (cookie, name, body) => fetch(`${BASE}/Skyfin/rooms/${id}/${name}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
  const cookieOf = (response) => response.headers.get("set-cookie").split(";")[0];
  const host = cookieOf(await call("", "join", { hostKey }));
  const { pin } = await (await call(host, "me")).json();
  return {
    id, hostKey, pin,
    fill: async (count) => {
      for (const [name, avatar, text] of GUESTS.slice(0, count)) {
        const cookie = cookieOf(await call("", "join", { name, pin, avatar }));
        call(cookie, "events").then(async (r) => { for await (const _ of r.body); }).catch(() => {});
        await wait(300);
        await call(cookie, "status", { state: "sync", details: "" });
        await call(cookie, "chat", { text });
      }
    },
  };
};
/** Statt des Testvideos ein gezeichnetes Bild und ein Titel aus der erfundenen Bibliothek. */
const SCENE = `(() => { const v = document.querySelector("#video"); v.style.opacity = 0; const i = Object.assign(new Image(), { src: "/Items/m11/Images/Backdrop" }); i.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover"; v.after(i); document.querySelector("#title").textContent = "Pandas in the Snow"; document.querySelector("#trouble").hidden = true; return i.decode(); })()`;

/* ---------------- Aufnahme ---------------- */
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn("node", [path.join(ROOT, "test", "mock-server.js")], { env: { ...process.env, PORT: String(PORT), MOCK_SHOTS: "1", MOCK_LANG: "en" }, stdio: "ignore" });
  const second = spawn("node", [path.join(ROOT, "test", "mock-server.js"), "profile"], { env: { ...process.env, PORT: String(PORT + 1), MOCK_SHOTS: "1", MOCK_LANG: "en" }, stdio: "ignore" });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-"));
  const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--lang=en-US", "--accept-lang=en-US", `--remote-debugging-port=${9342 + PART}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  try {
    let version;
    for (let i = 0; i < 50 && !version; i++) {
      await wait(200);
      version = await fetch(`http://127.0.0.1:${9342 + PART}/json/version`).then((r) => r.json(), () => null);
    }
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));
    let count = 0;
    const open = new Map();
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (open.has(message.id)) open.get(message.id)(message);
    };
    const raw = (method, params, sessionId) => new Promise((resolve, reject) => {
      open.set(++count, (m) => (m.error ? reject(Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: count, method, params, sessionId }));
    });
    const wanted = process.argv.slice(2);
    for (const name of wanted.length ? wanted : Object.keys(SHOTS)) {
      const shot = SHOTS[name];
      const [width, height] = shot.size || [1440, 810];
      const { browserContextId } = await raw("Target.createBrowserContext", {});
      const { targetId } = await raw("Target.createTarget", { url: "about:blank", browserContextId, width, height });
      const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true });
      const send = (method, params = {}) => raw(method, params, sessionId);
      const run = async (expression) => {
        const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails) throw Error(`${expression.slice(0, 90)}: ${result.exceptionDetails.exception.description}`);
        return result.result.value;
      };
      try {
        await fetch(`${BASE}/DisplayPreferences/skyfin?client=Skyfin`, { method: "POST", body: JSON.stringify({ Id: "skyfin", Client: "Skyfin", CustomPrefs: { settings: JSON.stringify(shot.prefs || prefs()) } }) });
        const phone = width < 600;
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: phone ? 1.5 : 1, mobile: phone });
        if (phone) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
        await send("Emulation.setEmulatedMedia", { features: phone ? [] : [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }] });
        await send("Page.enable");
        if (shot.who) {
          const add = (name, more) => fetch(`${WHO}/Skyfin/profiles`, { method: "POST", headers: { Authorization: 'MediaBrowser Token="admin"', "Content-Type": "application/json" }, body: JSON.stringify({ name, ...more }) }).then((r) => r.text());
          if ((await (await fetch(`${WHO}/Skyfin/profiles`, { headers: { Authorization: 'MediaBrowser Token="admin"' } })).json()).profiles.length < 2) {
            await add("Sophie", { avatar: "Film/Nachtkurierin" });
            await add("Max", { avatar: "Games/Bergungsroboter", age: 12 });
            await add("Lena", { avatar: "Games/Kristallluchs", age: 6, screenMinutes: 60 });
          }
        }
        if (!shot.room) await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${inPage})(${JSON.stringify(shot.config || {})})` });
        if (shot.room) {
          const room = await openRoom();
          const address = `${BASE}/Skyfin/rooms/${room.id}`;
          if (shot.room !== "door") {
            await send("Page.navigate", { url: address });
            await wait(1500);
            await run(`localStorage.setItem("skyfin-avatar", "${shot.room === "host" ? "Film/Sternenlotse" : "Games/Wolkenmechaniker"}")`);
            await send("Page.navigate", { url: "about:blank" });
          }
          await send("Page.navigate", { url: shot.room === "host" ? `${address}#host=${room.hostKey}` : address });
          await wait(2500);
          if (shot.room === "door") {
            await run(`localStorage.setItem("skyfin-avatar", "Games/Wolkenmechaniker"); location.reload()`);
            await wait(2500);
            await run(`document.querySelector("#name").value = "Alex"`);
          } else {
            if (shot.room === "guest") await run(`document.querySelector("#name").value = "Alex"; document.querySelector("#pin").value = ${JSON.stringify(room.pin)}; document.querySelector("#join button.primary").click()`);
            await room.fill(3);
            await wait(2500);
            await run(SCENE);
          }
        } else {
          await send("Page.navigate", { url: shot.who ? `${WHO}/web/index.html${HOME}` : shot.url || PAGE + HOME });
          for (let i = 0; i < 60 && !(await run(`Boolean(document.querySelector(".skyfin-nav a, .sfc-tab, .skyfin-who-tile"))`).catch(() => false)); i++) await wait(250);
          await wait(4000);
          if (shot.again) {
            await send("Page.reload");
            await wait(4500);
          }
        }
        for (const step of shot.run || []) {
          await run(step);
          await wait(900);
        }
        if (shot.hover) {
          const [x, y] = await run(shot.hover);
          await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - 3, y });
          await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
          if (shot.button) for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: shot.button, clickCount: 1 });
          await wait(1500);
        }
        await wait(shot.pause || 1200);
        const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 84 });
        fs.writeFileSync(path.join(OUT, `${name}.webp`), Buffer.from(data, "base64"));
        console.log("ok    ", name, Math.round((data.length * 0.75) / 1024), "KB");
      } catch (error) {
        console.log("FEHLER", name, error.message);
      }
      await raw("Target.disposeBrowserContext", { browserContextId });
    }
    await raw("Browser.close", {}).catch(() => {});
  } finally {
    server.kill();
    second.kill();
    edge.kill();
    setTimeout(() => process.exit(), 300);
  }
})();
