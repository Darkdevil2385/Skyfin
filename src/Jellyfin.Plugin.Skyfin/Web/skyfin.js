/*
 * Skyfin – Startseite mit Hero-Slider für Jellyfin Web.
 *
 * Bewusst unabhängig von Jellyfin-Interna: nur öffentliche ApiClient-Methoden
 * (accessToken, serverAddress, getCurrentUserId, serverId, deviceId) und die REST-API.
 * Eigene Klassen mit "skyfin-"-Präfix, damit Jellyfin-Styles/-Skripte nicht kollidieren.
 */
(() => {
  "use strict";

  if (window.__skyfin) return;
  window.__skyfin = { version: "1.0.5.0" };

  const SCRIPT_BASE = (() => {
    const src = (document.currentScript && document.currentScript.src) || "";
    const match = src.match(/^(.*\/Skyfin\/)skyfin\.js/i);
    if (match) return match[1];
    return location.origin + location.pathname.replace(/\/web\/.*$/i, "") + "/Skyfin/";
  })();

  /**
   * Alles, was Skyfin in die Browser-Konsole schreibt, läuft hier durch und steht später im Fehlerbericht.
   * Muss vor allem anderen stehen, damit auch Fehler beim Start dabei sind. Anzeige: ErrorReport.
   */
  const problems = { log: [], onSevere: null, waiting: [] };
  const noteProblem = (level, args) => {
    try {
      const error = args.find((arg) => arg instanceof Error) || null;
      const text = args
        .map((arg) => (arg instanceof Error ? `${arg.name}: ${arg.message}` : typeof arg === "object" && arg ? JSON.stringify(arg) : String(arg)))
        .join(" ")
        .slice(0, 400);
      const entry = { at: new Date(), level, text, stack: (error && error.stack) || "" };
      problems.log.push(entry);
      if (problems.log.length > 40) problems.log.shift();
      // Netzaussetzer und Antworten wie 404 sind keine Programmfehler: nur merken, nicht aufspringen.
      const network = error && /failed to fetch|networkerror|load failed|aborted|not logged in/i.test(`${error.name} ${error.message}`);
      const code = error && !network && !error.status && ["TypeError", "ReferenceError", "RangeError", "SyntaxError"].includes(error.name);
      const server = error && error.status === 500 && /\bSkyfin\//.test(error.message);
      if (!code && !server && !(level === "uncaught" && !network)) return;
      if (problems.onSevere) problems.onSevere(entry);
      else problems.waiting.push(entry);
    } catch {}
  };
  const console = Object.create(window.console, {
    warn: { value: (...args) => (window.console.warn(...args), noteProblem("warn", args)) },
    error: { value: (...args) => (window.console.error(...args), noteProblem("error", args)) },
  });
  // Nicht abgefangene Fehler: nur die aus Skyfins eigener Datei, nicht die von Jellyfin oder anderen Plugins.
  const ours = (text) => /\/Skyfin\/skyfin\.js/i.test(String(text || "").split("\n").slice(0, 3).join("\n"));
  window.addEventListener("error", (event) => {
    if (event.error instanceof Error && (ours(event.error.stack) || ours(event.filename))) noteProblem("uncaught", [event.error]);
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (event.reason instanceof Error && ours(event.reason.stack)) noteProblem("uncaught", [event.reason]);
  });

  // Login-Hintergrund parallel zu Jellyfin laden statt erst nach theme.css (URL muss der aus dem Theme entsprechen).
  try {
    const loggedIn = /"AccessToken":"[^"]/.test(localStorage.getItem("jellyfin_credentials") || "");
    if (!loggedIn || /^#\/login/i.test(location.hash)) {
      const own = document.querySelector("style[data-login-src]");
      const source = own ? own.dataset.loginSrc : `${SCRIPT_BASE}login.jpg`;
      if (source) {
        const preload = document.createElement("link");
        preload.rel = "preload";
        preload.as = "image";
        preload.href = source;
        preload.fetchPriority = "high";
        document.head.appendChild(preload);
      }
    }
  } catch {}

  const DEFAULTS = {
    homeEnabled: true,
    sliderEnabled: true,
    sliderIntervalSeconds: 5,
    sliderItemCount: 15,
    sliderIncludeMovies: true,
    sliderIncludeSeries: true,
    sliderOnlyUnplayed: true,
    hoverHeaderEnabled: true,
    hoverResumeSeconds: 0,
    useTvAppRows: true,
    playerNextEpisodes: true,
    navStyle: "Side",
    rowItemLimit: 25,
    maxDaysNextUp: 0,
    rewatchNextUp: false,
    homeClickToPlay: false,
    hideNativeHomeSections: true,
    pagesEnabled: true,
    headerMode: "Slider",
    themeColors: "Purple",
    customAccentColor: "#741bf8",
    customBackgroundColor: "#15121c",
    customTextColor: "#e8dff0",
    cardRadius: 8,
    cardSizePercent: 100,
    cardGapPercent: 100,
    heroSize: "Normal",
    backdropDimPercent: 100,
    backdropBlur: 0,
    fontFamily: "Default",
    fontHeading: "Inherit",
    fontMenu: "Inherit",
    cardTitles: "Auto",
    homeLayout: "Classic",
    nightMode: "Off",
    nightTheme: "OledBlack",
    nightFrom: "20:00",
    nightTo: "07:00",
    reduceMotion: false,
    backdropZoom: true,
    homeRowsMode: "",
    homeRows: "",
    backdropStyle: "DynamicColor",
    uiScalePercent: 100,
    showClock: true,
    showDate: true,
    dateTimeFormat: "EU",
    uiLanguage: "",
    languages: ["de", "en"],
    showLogos: true,
    showOfficialRating: true,
    showCommunityRating: true,
    showCriticRating: true,
    showTechBadges: true,
    movieCollections: false,
    groupRemakes: true,
    collectionNextUp: true,
    trailersEnabled: true,
    heroTrailer: false,
    heroTrailerDelaySeconds: 5,
    heroTrailerMode: "Hover",
    imageQuality: "Standard",
    genreCards: "Single",
    resumeMinMinutes: 0,
    resumeMinPercent: 0,
    resumeMaxPercent: 100,
    resumeMaxDays: 0,
    resumeTypes: "All",
    randomPicker: true,
    cinemaRow: "Off",
    cinemaRegion: "DE",
    cinemaStreaming: true,
    upcomingEpisodesRow: "Off",
    externalRatings: false,
    myListRow: "Top",
    topRow: "Off",
    sleepTimer: true,
    wishes: false,
    newEpisodeBadge: true,
    newBadgeDays: 14,
    cardPreview: true,
    keyboardShortcuts: true,
    errorReports: "All",
    yearReview: true,
    music: true,
    groupRooms: false,
    profiles: false,
    kidsMode: "Auto",
    kidsMaxAge: 6,
    tmdbTrailers: false,
    logoScalePercent: 100,
    themeMode: "Bundled",
    themeUrl: "",
    detailEnhancements: true,
    detailLayout: "Modern",
    customCss: "",
  };

  const ITEM_FIELDS = "PrimaryImageAspectRatio,Overview,Genres,ChildCount,Taglines,Status,EndDate,DateCreated";
  const IMAGE_TYPES = "Primary,Backdrop,Logo,Thumb";
  const PLAYABLE = new Set(["Movie", "Episode", "Video", "MusicVideo", "Recording", "TvChannel", "Program"]);

  /* ------------------------------------------------------------------ */
  /* Sprache                                                             */
  /* ------------------------------------------------------------------ */

  /** Wörterbuch der geladenen Sprache. Schlüssel ist der deutsche Text; fehlt ein Eintrag, bleibt es beim deutschen. */
  let WORDS = {};

  /** Übersetzen: T("Abspielen") oder T`noch ${zeit}` (Schlüssel im Wörterbuch: „noch {0}“). */
  const T = (text, ...values) => {
    const key = Array.isArray(text) ? text.reduce((all, part, index) => `${all}{${index - 1}}${part}`) : text;
    const found = WORDS[key] ?? key;
    return values.length ? found.replace(/\{(\d+)\}/g, (match, index) => values[index] ?? "") : found;
  };

  /** Feste Tabellen mit Texten: werden einmal übersetzt, sobald die Sprache feststeht. */
  const TABLES = [];
  const L = (table) => {
    TABLES.push(table);
    return table;
  };
  const translateTable = (table) => {
    Object.keys(table).forEach((key) => {
      const value = table[key];
      // In Paaren wie ["Purple", "Lila"] ist der erste Eintrag ein Wert und kein Text.
      if (typeof value === "string") {
        if (!(Array.isArray(table) && key === "0" && table.length < 4 && typeof table[1] === "string")) table[key] = T(value);
      } else if (value && typeof value === "object") translateTable(value);
    });
  };

  const Lang = {
    /** Sprache der Skyfin-Texte; jede Sprache außer Deutsch braucht eine Datei in Web/lang. */
    current: "de",
    texts: {},

    /** Persönliche Wahl, dann die in Jellyfin gewählte Sprache, dann die Servervorgabe, dann der Browser. */
    code(userId) {
      let own = "";
      try {
        own = (userId && localStorage.getItem(`${userId}-language`)) || "";
      } catch {}
      if (own === "auto") own = "";
      const personal = userId && UserPrefs.userId === userId ? UserPrefs.data.language : "";
      return (personal || own || SERVER_CONFIG.uiLanguage || navigator.language || "de").slice(0, 2).toLowerCase();
    },

    available: () => (Array.isArray(SERVER_CONFIG.languages) && SERVER_CONFIG.languages.length ? SERVER_CONFIG.languages : ["de", "en"]),

    wanted(userId) {
      const code = this.code(userId);
      return this.available().includes(code) ? code : "en";
    },

    /** Sprache für Trailer und Texte von TMDb, auch wenn Skyfin selbst sie nicht spricht. */
    content() {
      return this.code(UserPrefs.userId);
    },

    /** Schreibweise von Datum und Zahlen. */
    locale() {
      if (this.current === "de") return "de-DE";
      if (this.current === "en") return CONFIG.dateTimeFormat === "US" ? "en-US" : "en-GB";
      return this.current;
    },

    /** Name einer Sprache in ihr selbst: Deutsch, English, Français. */
    nameOf(code) {
      try {
        const name = new Intl.DisplayNames([code], { type: "language" }).of(code);
        return name.charAt(0).toUpperCase() + name.slice(1);
      } catch {
        return code;
      }
    },

    async load(userId) {
      this.current = this.wanted(userId);
      if (this.current === "de") return;
      try {
        const response = await fetch(`${SCRIPT_BASE}lang/${this.current}.json?v=${window.__skyfin.version}`);
        if (!response.ok) throw new Error(String(response.status));
        this.texts = await response.json();
        WORDS = this.texts.ui || {};
      } catch (error) {
        console.warn("[Skyfin] Sprachdatei nicht erreichbar, Texte bleiben deutsch", error);
        return;
      }
      TABLES.forEach(translateTable);
      document.documentElement.style.setProperty("--skyfin-signin", JSON.stringify(T("Anmelden um fortzufahren")));
    },

    /** Andere Sprache gewählt (hier, auf einem anderen Gerät oder in Jellyfin): Seite neu laden, aber nie während einer Wiedergabe. */
    check() {
      const s = session();
      if (!s || UserPrefs.userId !== s.userId || PrefsDialog.node || this.wanted(s.userId) === this.current) return;
      if (document.documentElement.classList.contains("skyfin-playback")) return;
      if ([...document.querySelectorAll("video, audio")].some((media) => !media.paused)) return;
      const key = "skyfin_lang_reload";
      if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 10000) return;
      sessionStorage.setItem(key, String(Date.now()));
      location.reload();
    },
  };

  const TEXT = L({
    continueWatching: "Weiterschauen",
    nextUp: "Als nächstes",
    recentlyAdded: (n) => (n ? T`Zuletzt hinzugefügt in ${n}` : T("Zuletzt hinzugefügt")),
    recentlyReleased: (n) => (n ? T`Kürzlich veröffentlicht in ${n}` : T("Kürzlich veröffentlicht")),
    genres: (n) => (n ? T`Genres in ${n}` : T("Genres")),
    studios: (n) => (n ? T`Studios in ${n}` : T("Studios")),
    suggestions: (n) => (n ? T`Vorschläge für ${n}` : T("Vorschläge")),
    favorites: (kind) => T`Favorisierte ${KIND_PLURAL[kind] || kind}`,
    recordings: "Aktive Aufnahmen",
    watchLive: "Live ansehen",
    channels: "Kanäle",
    viewMore: "Mehr anzeigen",
    play: "Abspielen",
    resume: "Fortsetzen",
    details: "Mehr Infos",
    favorite: "Favorit",
    addFavorite: "Zu Favoriten hinzufügen",
    unfavorite: "Aus Favoriten entfernen",
    newTab: "In neuem Tab öffnen",
    moreActions: "Weitere Aktionen …",
    movie: "Film",
    series: "Serie",
    season: (n) => `${n} ${n === 1 ? T("Staffel") : T("Staffeln")}`,
    endsAt: (t) => T`Endet um ${t}`,
    left: (t) => T`noch ${t}`,
    prev: "Zurück",
    next: "Weiter",
    pause: "Pause",
    restart: "Von vorn",
    markPlayed: "Als gesehen markieren",
    markUnplayed: "Als ungesehen markieren",
    trailer: "Trailer",
    trailerNone: "Zu diesem Titel wurde kein Trailer gefunden.",
    trailerLoading: "Trailer wird gesucht …",
    trailerOnYoutube: "Auf YouTube öffnen",
    close: "Schließen",
    more: "Mehr",
    shuffle: "Zufällig",
    playAll: "Alle abspielen",
    castCrew: "Darsteller & Crew",
    guestStars: "Gaststars",
    chapters: "Kapitel",
    extras: "Extras",
    similar: "Ähnliches",
    movieSeries: "Filmreihe",
    seriesProgress: (seen, total) => (seen >= total ? T("alle gesehen") : T`${seen} von ${total} gesehen`),
    remakes: "Weitere Verfilmungen",
    back: "Zurück",
    seasons: (n) => T`Staffeln (${n})`,
    episodes: "Episoden",
    director: "Regie",
    library: "Bibliothek",
    collections: "Sammlungen",
    genresTab: "Genres",
    studiosTab: "Studios",
    movies: "Filme",
    shows: "Serien",
    items: (n) => `${n} ${n === 1 ? T("Eintrag") : T("Einträge")}`,
    sortBy: "Sortieren",
    filter: "Filter",
    empty: "Keine Einträge gefunden.",
    born: "Geboren",
    died: "Gestorben",
  });

  const KIND_PLURAL = L({
    Movie: "Filme",
    Series: "Serien",
    Episode: "Episoden",
    BoxSet: "Sammlungen",
    Person: "Personen",
    MusicArtist: "Interpreten",
    MusicAlbum: "Alben",
    Audio: "Titel",
    Playlist: "Wiedergabelisten",
    Video: "Videos",
  });

  const RATIO = { TALL: 2 / 3, WIDE: 16 / 9, FOUR_THREE: 4 / 3, SQUARE: 1 };

  /* ------------------------------------------------------------------ */
  /* Hilfsfunktionen                                                     */
  /* ------------------------------------------------------------------ */

  const el = (tag, className, attrs) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (key === "text") node.textContent = value;
        else if (key === "html") node.innerHTML = value;
        else node.setAttribute(key, value === true ? "" : value);
      });
    }
    return node;
  };

  const icon = (name) => el("span", "material-icons skyfin-icon", { "aria-hidden": "true", text: name });

  const normId = (id) => String(id || "").replace(/-/g, "").toLowerCase();

  const isVisible = (node) =>
    Boolean(node && node.isConnected && (node.offsetWidth || node.offsetHeight || node.getClientRects().length));

  const debounce = (fn, ms) => {
    let timer = 0;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  };

  const formatDuration = (ticks) => {
    const minutes = Math.round(ticks / 600000000);
    if (!minutes) return "";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (!h) return T`${m} Min.`;
    return m ? T`${h} Std. ${m} Min.` : T`${h} Std.`;
  };

  const DATE_FORMATS = {
    EU: { locale: "", time: { hour: "2-digit", minute: "2-digit", hour12: false }, short: { weekday: "short", day: "2-digit", month: "2-digit" }, full: { day: "2-digit", month: "2-digit", year: "numeric" } },
    US: { locale: "en-US", time: { hour: "numeric", minute: "2-digit", hour12: true }, short: { weekday: "short", month: "numeric", day: "numeric" }, full: { month: "numeric", day: "numeric", year: "numeric" } },
    UK: { locale: "en-GB", time: { hour: "2-digit", minute: "2-digit", hour12: false }, short: { weekday: "short", day: "2-digit", month: "2-digit" }, full: { day: "2-digit", month: "2-digit", year: "numeric" } },
    ISO: { locale: "sv-SE", time: { hour: "2-digit", minute: "2-digit", hour12: false }, short: { year: "numeric", month: "2-digit", day: "2-digit" }, full: { year: "numeric", month: "2-digit", day: "2-digit" } },
  };
  const dateFormat = () => {
    const format = DATE_FORMATS[CONFIG.dateTimeFormat] || DATE_FORMATS.EU;
    return format.locale ? format : { ...format, locale: Lang.locale() };
  };
  // toLocale… baut sein Werkzeug jedes Mal neu auf, am Fernseher dauert das spürbar lange.
  const dateTools = new Map();
  const formatWith = (kind, date) => {
    const format = dateFormat();
    const key = `${format.locale}|${CONFIG.dateTimeFormat}|${kind}`;
    if (!dateTools.has(key)) dateTools.set(key, new Intl.DateTimeFormat(format.locale || undefined, format[kind]));
    return dateTools.get(key).format(date);
  };
  const formatClock = (date) => formatWith("time", date);
  const formatShortDate = (date) => formatWith("short", date);
  const formatDate = (value) => {
    const date = value ? new Date(value) : null;
    return date && !isNaN(date) ? formatWith("full", date) : "";
  };

  /* ------------------------------------------------------------------ */
  /* Sitzung & API                                                       */
  /* ------------------------------------------------------------------ */

  const session = () => {
    const api = window.ApiClient;
    if (!api) return null;
    try {
      const token = typeof api.accessToken === "function" ? api.accessToken() : "";
      const userId = typeof api.getCurrentUserId === "function" ? api.getCurrentUserId() : "";
      if (!token || !userId) return null;
      const address =
        (typeof api.serverAddress === "function" && api.serverAddress()) ||
        location.origin + location.pathname.replace(/\/web\/.*$/i, "");
      return {
        token,
        userId,
        server: String(address).replace(/\/+$/, ""),
        serverId: (typeof api.serverId === "function" && api.serverId()) || "",
        deviceId: (typeof api.deviceId === "function" && api.deviceId()) || "skyfin",
        deviceName: (typeof api.deviceName === "function" && api.deviceName()) || "Skyfin",
        appName: (typeof api.appName === "function" && api.appName()) || "Jellyfin Web",
        appVersion: (typeof api.appVersion === "function" && api.appVersion()) || "0",
      };
    } catch (error) {
      return null;
    }
  };

  /** Zuletzt angemeldeter Nutzer laut Jellyfin-Anmeldedaten im Browser (vor dem Start des ApiClient). */
  const storedServer = () => {
    try {
      const servers = (JSON.parse(localStorage.getItem("jellyfin_credentials") || "{}").Servers || [])
        .filter((server) => server && server.UserId && server.AccessToken)
        .sort((a, b) => (b.DateLastAccessed || 0) - (a.DateLastAccessed || 0));
      return servers[0] || null;
    } catch {
      return null;
    }
  };
  const storedUserId = () => String((storedServer() || {}).UserId || "");

  const authHeader = (s) =>
    `MediaBrowser Client="${s.appName}", Device="${s.deviceName}", DeviceId="${s.deviceId}", Version="${s.appVersion}", Token="${s.token}"`;

  const buildQuery = (query) => {
    const params = new URLSearchParams();
    Object.entries(query || {}).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      params.set(key, Array.isArray(value) ? value.join(",") : String(value));
    });
    const text = params.toString();
    return text ? "?" + text : "";
  };

  const request = async (method, path, query) => {
    const s = session();
    if (!s) throw new Error("not logged in");
    const response = await fetch(`${s.server}/${path}${buildQuery(query)}`, {
      method,
      cache: "no-store",
      headers: { Authorization: authHeader(s), Accept: "application/json" },
    });
    if (!response.ok) {
      const error = new Error(`${method} ${path}: ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const type = response.headers.get("content-type") || "";
    return type.includes("json") ? response.json() : null;
  };

  /** Probiert moderne Routen zuerst und fällt bei 404 auf ältere zurück. */
  const requestAny = async (method, paths, query) => {
    let lastError;
    for (const path of paths) {
      try {
        return await request(method, path, query);
      } catch (error) {
        lastError = error;
        if (error.status !== 404 && error.status !== 405) throw error;
      }
    }
    throw lastError;
  };

  const getJson = async (paths, query) => Titles.apply(await requestAny("GET", Array.isArray(paths) ? paths : [paths], query));

  /**
   * Titel in der Sprache des Nutzers. Jellyfin kennt je Eintrag nur die Sprache, in der die Bibliothek eingelesen wurde;
   * die anderen hält der Server bereit (von TMDb). Jede Antwort von Jellyfin läuft hier durch, bevor sie angezeigt wird.
   */
  const Titles = {
    TYPES: new Set(["Movie", "Series", "Season", "Episode", "BoxSet"]),
    /** Antworten des Servers je Eintrag; null = keine Übersetzung vorhanden. */
    known: new Map(),
    /** Plakate zum gemerkten Stand der Startseite, bis der Server geantwortet hat. */
    saved: new Map(),
    waiting: new Set(),
    pauseUntil: 0,
    rounds: 0,
    timer: 0,

    /** Nur nötig, wenn eine Bibliothek in einer anderen Sprache eingelesen ist. */
    wanted() {
      const languages = SERVER_CONFIG.metadataLanguages || [];
      return (SERVER_CONFIG.titleTranslation || "Off") !== "Off" && languages.some((code) => code !== Lang.content());
    },

    genre: (name) => (Lang.texts.genres || {})[name] || name,

    async apply(data) {
      if (!data || typeof data !== "object") return data;
      const items = (Array.isArray(data) ? data : Array.isArray(data.Items) ? data.Items : [data]).filter((item) => item && item.Id && item.Type);
      if (!items.length || (Lang.current === "de" && !this.wanted())) return data;
      if (this.wanted() && Date.now() > this.pauseUntil) {
        const missing = [...new Set(items.filter((item) => this.TYPES.has(item.Type) && !this.known.has(item.Id) && !this.waiting.has(item.Id)).map((item) => item.Id))];
        const parts = [];
        for (let i = 0; i < missing.length; i += 100) parts.push(missing.slice(i, i + 100));
        await Promise.all(parts.map((ids) => this.fetch(ids)));
      }
      items.forEach((item) => this.put(item));
      return data;
    },

    async fetch(ids) {
      try {
        const data = await request("GET", "Skyfin/titles", { ids, lang: Lang.content() });
        const pending = new Set(data.pending);
        ids.forEach((id) => !pending.has(id) && !this.known.has(id) && this.known.set(id, null));
        Object.entries(data.items).forEach(([id, entry]) => this.known.set(id, entry));
        ids.forEach((id) => (pending.has(id) ? this.waiting.add(id) : this.waiting.delete(id)));
        if (this.waiting.size) this.later();
      } catch (error) {
        console.info("[Skyfin] Übersetzte Titel nicht abrufbar", error);
        this.pauseUntil = Date.now() + 60000;
      }
    },

    /** Beim allerersten Mal holt der Server noch: nachfragen und die Startseite einmal neu zeichnen, wenn alles da ist. */
    later() {
      if (this.timer || this.rounds >= 12) return;
      this.rounds++;
      this.timer = setTimeout(async () => {
        this.timer = 0;
        const ids = [...this.waiting].slice(0, 100);
        const before = this.waiting.size;
        await this.fetch(ids);
        if (before && !this.waiting.size) {
          this.rounds = 0;
          if (!document.documentElement.classList.contains("skyfin-playback") && !PrefsDialog.node) window.__skyfin.reload();
        }
      }, 4000);
    },

    put(item) {
      if (item.Genres && item.Genres.length) item.Genres = item.Genres.map(this.genre);
      if (item.Type === "Genre") this.rename(item, this.genre(item.Name));
      // „Filme“ und „Serien“ heißen Bibliotheken meist von Haus aus; eigene Namen stehen nicht im Wörterbuch.
      if (item.Type === "CollectionFolder" || item.Type === "UserView") this.rename(item, T(item.Name));
      const season = /^(?:Staffel|Season) (\d+)$/;
      if (item.Type === "Season") this.rename(item, String(item.Name || "").replace(season, (all, number) => T`Staffel ${number}`));
      if (item.SeasonName) item.SeasonName = item.SeasonName.replace(season, (all, number) => T`Staffel ${number}`);

      const series = item.SeriesId && this.known.get(item.SeriesId);
      if (series) {
        series.renamed = series.renamed || Boolean(item.SeriesName && series.name !== item.SeriesName);
        item.SeriesName = series.name;
      }
      const entry = this.known.get(item.Id);
      if (!entry) return;
      if (entry.name) {
        entry.renamed = entry.renamed || entry.name !== item.Name;
        this.rename(item, entry.name);
      }
      if (entry.season) item.SeasonName = entry.season;
      if (entry.overview && item.Overview) item.Overview = entry.overview;
      if (entry.tagline && item.Taglines && item.Taglines.length) item.Taglines = [entry.tagline];
    },

    /** Der Name aus der Bibliothek bleibt für Abfragen an Jellyfin erhalten. */
    rename(item, name) {
      if (!name || name === item.Name) return;
      item.__name = item.__name || item.Name;
      item.Name = name;
    },

    nameInLibrary: (item) => item.__name || item.Name || "",

    url: (path, sizes) =>
      `https://image.tmdb.org/t/p/${CONFIG.imageQuality === "Original" ? "original" : CONFIG.imageQuality === "High" ? sizes[1] : sizes[0]}${path}`,

    poster(id) {
      const entry = SERVER_CONFIG.titleTranslation === "All" && (this.known.has(id) ? this.known : this.saved).get(id);
      return entry && entry.poster ? this.url(entry.poster, ["w500", "w780"]) : "";
    },

    /** Logo in der richtigen Sprache; null = das aus der Bibliothek, leer = keines (dann steht der Titel als Text da). */
    logo(id) {
      const entry = this.known.get(id);
      if (!entry) return null;
      if (SERVER_CONFIG.titleTranslation === "All" && entry.logo) return this.url(entry.logo, ["w500", "original"]);
      return entry.renamed ? "" : null;
    },

    /** Filme und Serien, deren übersetzter Name zum Suchbegriff passt; Jellyfin selbst kennt nur den aus der Bibliothek. */
    async search(term) {
      if (!this.wanted()) return [];
      return (await request("GET", "Skyfin/titles/search", { term, lang: Lang.content() }).catch(() => [])) || [];
    },
  };

  const itemsOf = (data) => (data && Array.isArray(data.Items) ? data.Items : Array.isArray(data) ? data : []);

  const API = {
    views: (userId) => getJson(["UserViews", `Users/${userId}/Views`], { userId }),
    item: (userId, id) => getJson([`Items/${id}`, `Users/${userId}/Items/${id}`], { userId }),
    // Was diese Abfragen liefern, hat die Kinderansicht schon durchgesehen (Kids.screen).
    items: (userId, query) => Kids.screen(userId, () => getJson(["Items", `Users/${userId}/Items`], { userId, ...query })),
    resume: (userId, query) => Kids.screen(userId, () => getJson(["UserItems/Resume", `Users/${userId}/Items/Resume`], { userId, ...query })),
    latest: (userId, query) => Kids.screen(userId, () => getJson(["Items/Latest", `Users/${userId}/Items/Latest`], { userId, ...query })),
    nextUp: (userId, query) => Kids.screen(userId, () => getJson("Shows/NextUp", { userId, ...query })),
    displayPrefs: (userId, id, client) => getJson(`DisplayPreferences/${encodeURIComponent(id)}`, { userId, client }),
    setFavorite: (userId, id, value) =>
      requestAny(value ? "POST" : "DELETE", [`UserFavoriteItems/${id}`, `Users/${userId}/FavoriteItems/${id}`], { userId }).finally(() => Ahead.clear()),
    setPlayed: (userId, id, value) =>
      requestAny(value ? "POST" : "DELETE", [`UserPlayedItems/${id}`, `Users/${userId}/PlayedItems/${id}`], { userId }).finally(() => Ahead.clear()),
    similar: async (userId, id, query) => {
      const data = await Kids.screen(userId, () => getJson(`Items/${id}/Similar`, { userId, ...query, Limit: Kids.more(query.Limit) }));
      return { ...data, Items: itemsOf(data).slice(0, query.Limit) };
    },
    extras: async (userId, id) => {
      const data = await getJson([`Items/${id}/SpecialFeatures`, `Users/${userId}/Items/${id}/SpecialFeatures`], { userId });
      // Bonusmaterial hat meist keine eigene Freigabe, dann gilt die des Titels, zu dem es gehört.
      return Kids.active() ? itemsOf(data).filter((item) => Picker.age(item.OfficialRating) == null || Kids.allow(item)) : data;
    },
    trailers: (userId, id) => getJson([`Items/${id}/LocalTrailers`, `Users/${userId}/Items/${id}/LocalTrailers`], { userId }),
    seasons: (userId, seriesId) =>
      getJson(`Shows/${seriesId}/Seasons`, { userId, Fields: ITEM_FIELDS, EnableImageTypes: IMAGE_TYPES, EnableUserData: true }),
    episodes: (userId, seriesId, query) =>
      getJson(`Shows/${seriesId}/Episodes`, {
        userId,
        Fields: `${ITEM_FIELDS},MediaSources,People,ExternalUrls,Studios,OriginalTitle,DateCreated`,
        EnableImageTypes: IMAGE_TYPES,
        EnableUserData: true,
        ...query,
      }),
    genres: (userId, query) => getJson("Genres", { userId, ...query }),
    studios: (userId, query) => getJson("Studios", { userId, ...query }),
  };

  /**
   * Bildqualität (Einstellung „Bildqualität“): Standard = passende Größe, Hoch = für große und hochauflösende
   * Bildschirme (mindestens 1,5-fach, bis 4K), Original = Datei in voller Größe.
   */
  const imageSize = (opts) => {
    let { maxWidth, maxHeight } = opts;
    let quality = opts.quality || 90;
    const mode = CONFIG.imageQuality;
    // Viele kleine Bilder in einer Karte: nie in voller Größe laden.
    if (mode === "Original" && !opts.small) return { quality: 96 };
    if (mode === "High" || mode === "Original") {
      const factor = Math.max(1.5, Math.min(3, window.devicePixelRatio || 1));
      if (maxWidth) maxWidth = Math.min(3840, Math.round(maxWidth * factor));
      if (maxHeight) maxHeight = Math.min(2160, Math.round(maxHeight * factor));
      quality = Math.max(quality, 94);
    }
    return { maxWidth, maxHeight, quality };
  };

  const imageUrl = (itemId, type, opts = {}) => {
    const s = session();
    if (!s || !itemId) return "";
    const translated = type === "Primary" && Titles.poster(itemId);
    if (translated) return translated;
    const index = opts.index !== undefined ? `/${opts.index}` : "";
    const query = buildQuery({
      tag: opts.tag,
      ...imageSize(opts),
    });
    return `${s.server}/Items/${itemId}/Images/${type}${index}${query}`;
  };

  const detailsHref = (item) => {
    const s = session();
    return `#/details?id=${item.Id}${s && s.serverId ? "&serverId=" + s.serverId : ""}`;
  };

  /* ------------------------------------------------------------------ */
  /* Bilder                                                              */
  /* ------------------------------------------------------------------ */

  /** Breite für Hintergrundbilder: mindestens Full HD, auf großen oder hochauflösenden Bildschirmen bis 4K. */
  let knownWidth = 0;
  window.addEventListener("resize", () => (knownWidth = 0));
  const backdropWidth = () => {
    // innerWidth zwingt den Browser jedes Mal, die ganze Seite neu auszurechnen: nur einmal fragen.
    if (!knownWidth) knownWidth = Remote.tv ? 1280 : measuredWidth();
    return knownWidth;
  };
  const measuredWidth = () => {
    const needed = Math.ceil(((window.innerWidth || 1920) * (window.devicePixelRatio || 1) * 1.1) / 320) * 320;
    // Bei „Hoch“ verdoppelt imageSize() ohnehin bis 4K; hier nur die Grundgröße.
    return Math.max(1920, Math.min(3840, needed));
  };

  const backdropOf = (item, maxWidth = backdropWidth()) => {
    if (!item) return "";
    if (item.BackdropImageTags && item.BackdropImageTags.length) {
      return imageUrl(item.Id, "Backdrop", { index: 0, tag: item.BackdropImageTags[0], maxWidth, quality: 85 });
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags.length) {
      return imageUrl(item.ParentBackdropItemId, "Backdrop", {
        index: 0,
        tag: item.ParentBackdropImageTags[0],
        maxWidth,
        quality: 85,
      });
    }
    if (item.ImageTags && item.ImageTags.Thumb) {
      return imageUrl(item.Id, "Thumb", { tag: item.ImageTags.Thumb, maxWidth });
    }
    if (item.SeriesId) return imageUrl(item.SeriesId, "Backdrop", { index: 0, maxWidth, quality: 85 });
    return "";
  };

  const logoOf = (item) => {
    if (!item) return "";
    const translated = Titles.logo(item.ImageTags && item.ImageTags.Logo ? item.Id : item.ParentLogoItemId || item.Id);
    if (translated !== null) return translated;
    if (item.ImageTags && item.ImageTags.Logo) {
      return imageUrl(item.Id, "Logo", { tag: item.ImageTags.Logo, maxWidth: 800 });
    }
    if (item.ParentLogoItemId && item.ParentLogoImageTag) {
      return imageUrl(item.ParentLogoItemId, "Logo", { tag: item.ParentLogoImageTag, maxWidth: 800 });
    }
    return "";
  };

  const cardImageOf = (item, imageType, useSeries, wide) => {
    if (item.__image) return item.__image;
    const size = wide ? { maxWidth: 640 } : { maxHeight: 520 };
    const tags = item.ImageTags || {};
    const isEpisode = item.Type === "Episode";

    if (imageType === "THUMB") {
      if (isEpisode && useSeries && item.ParentThumbItemId && item.ParentThumbImageTag) {
        return imageUrl(item.ParentThumbItemId, "Thumb", { tag: item.ParentThumbImageTag, ...size });
      }
      if (tags.Thumb) return imageUrl(item.Id, "Thumb", { tag: tags.Thumb, ...size });
      if (item.ParentThumbItemId && item.ParentThumbImageTag) {
        return imageUrl(item.ParentThumbItemId, "Thumb", { tag: item.ParentThumbImageTag, ...size });
      }
      if (item.BackdropImageTags && item.BackdropImageTags.length) {
        return imageUrl(item.Id, "Backdrop", { index: 0, tag: item.BackdropImageTags[0], ...size });
      }
      if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags.length) {
        return imageUrl(item.ParentBackdropItemId, "Backdrop", { index: 0, tag: item.ParentBackdropImageTags[0], ...size });
      }
    }

    if (isEpisode && useSeries && item.SeriesId && item.SeriesPrimaryImageTag) {
      return imageUrl(item.SeriesId, "Primary", { tag: item.SeriesPrimaryImageTag, ...size });
    }
    if (tags.Primary) return imageUrl(item.Id, "Primary", { tag: tags.Primary, ...size });
    if (item.AlbumId && item.AlbumPrimaryImageTag) {
      return imageUrl(item.AlbumId, "Primary", { tag: item.AlbumPrimaryImageTag, ...size });
    }
    if (tags.Thumb) return imageUrl(item.Id, "Thumb", { tag: tags.Thumb, ...size });
    if (item.BackdropImageTags && item.BackdropImageTags.length) {
      return imageUrl(item.Id, "Backdrop", { index: 0, tag: item.BackdropImageTags[0], ...size });
    }
    return "";
  };

  /* ------------------------------------------------------------------ */
  /* Reihen der Startseite                                               */
  /* ------------------------------------------------------------------ */

  const VIEW_DEFAULT = {
    heightDp: 172,
    spacing: 16,
    contentScale: "FILL",
    aspectRatio: "TALL",
    imageType: "PRIMARY",
    showTitles: false,
    useSeries: true,
    episodeContentScale: "FILL",
    episodeAspectRatio: "TALL",
    episodeImageType: "PRIMARY",
  };
  const VIEW_GENRE = { ...VIEW_DEFAULT, heightDp: 128, aspectRatio: "WIDE" };
  const VIEW_LIVE = { ...VIEW_DEFAULT, heightDp: 96, aspectRatio: "WIDE", contentScale: "FIT" };

  const viewOptionsForCollection = (type) => {
    switch (type) {
      case "music":
        return { ...VIEW_DEFAULT, heightDp: 128, aspectRatio: "SQUARE" };
      case "photos":
      case "homevideos":
      case "musicvideos":
      case "trailers":
        return { ...VIEW_DEFAULT, heightDp: 128, aspectRatio: "WIDE" };
      case "livetv":
        return VIEW_LIVE;
      default:
        return VIEW_DEFAULT;
    }
  };

  const ROW_DEFAULT_VIEW = { Genres: VIEW_GENRE, Studios: VIEW_GENRE, TvPrograms: VIEW_LIVE, TvChannels: VIEW_LIVE };

  const withView = (row) => ({
    ...row,
    viewOptions: { ...(ROW_DEFAULT_VIEW[row.type] || VIEW_DEFAULT), ...(row.viewOptions || {}) },
  });

  const parseJson = (text) => {
    try {
      return typeof text === "string" ? JSON.parse(text) : text || null;
    } catch (error) {
      return null;
    }
  };

  /** Einzige Stelle mit dem Namen der TV-App: unter diesem Client-Namen legt sie ihre Startseite auf dem Server ab. */
  const TV_APP_CLIENT = "Wholphin";

  /** Reihe „Demnächst im Kino“ nach Einstellung einfügen, falls sie nicht schon in der Liste steht. */
  const withCinemaRow = (config) => {
    let rows = config.rows.slice();
    // „Meine Liste“ direkt nach Weiterschauen bzw. ans Ende.
    if ((CONFIG.myListRow === "Top" || CONFIG.myListRow === "Bottom") && !rows.some((row) => row.type === "MyList")) {
      const row = withView({ type: "MyList" });
      if (CONFIG.myListRow === "Top") {
        const resume = rows.findIndex((r) => r.type === "ContinueWatching" || r.type === "NextUp" || r.type === "ContinueWatchingCombined");
        rows.splice(resume >= 0 ? resume + 1 : Math.min(1, rows.length), 0, row);
      } else rows.push(row);
    }
    // „Jetzt verfügbar“ (Kino-Erinnerungen) ganz oben; bleibt leer und damit unsichtbar, solange nichts da ist.
    if (!rows.some((row) => row.type === "Reminders")) rows.unshift(withView({ type: "Reminders" }));
    // „Demnächst bei dir“: oben direkt nach Weiterschauen, sonst am Ende (vor den Kinostarts).
    if (Upcoming.enabled() && !rows.some((row) => row.type === "UpcomingEpisodes")) {
      const row = withView({ type: "UpcomingEpisodes" });
      if (CONFIG.upcomingEpisodesRow === "Top") {
        let after = -1;
        rows.forEach((r, i) => {
          if (["ContinueWatching", "NextUp", "ContinueWatchingCombined", "MyList"].includes(r.type)) after = i;
        });
        rows.splice(after >= 0 ? after + 1 : Math.min(1, rows.length), 0, row);
      } else rows.push(row);
    }
    if (TopTen.enabled() && !rows.some((row) => row.type === "TopTen")) {
      const row = withView({ type: "TopTen" });
      if (CONFIG.topRow === "Top") {
        let after = -1;
        rows.forEach((r, i) => {
          if (["Reminders", "ContinueWatching", "NextUp", "ContinueWatchingCombined", "MyList"].includes(r.type)) after = i;
        });
        rows.splice(after + 1, 0, row);
      } else rows.push(row);
    }
    if (Kids.active()) rows = rows.filter((row) => row.type !== "UpcomingCinema");
    else if (Cinema.enabled() && !rows.some((row) => row.type === "UpcomingCinema")) {
      const row = withView({ type: "UpcomingCinema" });
      if (CONFIG.cinemaRow === "Top") rows.splice(Math.min(1, rows.length), 0, row);
      else rows.push(row);
    }
    return { ...config, rows };
  };

  const loadRowConfig = async (userId, viewsLoading) => {
    let removedNextUp = {};
    if (CONFIG.useTvAppRows) {
      try {
        const prefs = await API.displayPrefs(userId, "default", TV_APP_CLIENT);
        const custom = (prefs && prefs.CustomPrefs) || {};
        const removed = parseJson(custom.removeNextUp);
        if (removed && removed.value) {
          Object.entries(removed.value).forEach(([id, date]) => (removedNextUp[normId(id)] = Date.parse(date) || 0));
        }
        const settings = parseJson(custom.home_settings);
        if (settings && Array.isArray(settings.rows) && settings.rows.length && (settings.version || 1) <= 1) {
          return { rows: settings.rows.filter((r) => r && r.type).map(withView), removedNextUp, source: "TV-App" };
        }
      } catch (error) {
        console.info("[Skyfin] Keine Startseite der TV-App auf dem Server gespeichert, nutze Skyfin-Standard", error);
      }
    }

    const views = await viewsLoading;
    if (CONFIG.homeRowsMode === "Custom") {
      const known = new Set(views.map((view) => normId(view.Id)));
      const custom = (parseJson(CONFIG.homeRows) || [])
        // Reihen zu Bibliotheken, die es nicht mehr gibt oder die dieser Nutzer nicht sehen darf, auslassen.
        .filter((row) => row && row.type && (!row.parentId || known.has(normId(row.parentId))))
        .map((row) => {
          const lib = row.parentId ? views.find((view) => normId(view.Id) === normId(row.parentId)) : null;
          const base = lib && !ROW_DEFAULT_VIEW[row.type] ? viewOptionsForCollection(lib.CollectionType) : {};
          return { ...row, viewOptions: { ...base, ...(row.viewOptions || {}) } };
        });
      if (custom.length) return { rows: custom.map(withView), removedNextUp, source: "eigene Reihen" };
      console.info("[Skyfin] Keine eigenen Reihen eingerichtet, nutze Skyfin-Standard");
    }

    const rows = [{ type: "ContinueWatchingCombined" }];
    views.forEach((view) => {
      if (view.CollectionType === "livetv") rows.push({ type: "TvPrograms" });
      else rows.push({ type: "RecentlyAdded", parentId: view.Id, viewOptions: viewOptionsForCollection(view.CollectionType) });
    });
    return { rows: rows.map(withView), removedNextUp, source: "Skyfin-Standard" };
  };

  const baseQuery = () => ({
    Fields: ITEM_FIELDS,
    EnableImageTypes: IMAGE_TYPES,
    ImageTypeLimit: 1,
    EnableUserData: true,
    EnableTotalRecordCount: false,
  });

  const lastPlayedOfSeries = async (userId, seriesId) => {
    const data = await API.items(userId, {
      ParentId: seriesId,
      Recursive: true,
      IncludeItemTypes: "Episode",
      SortBy: "DatePlayed",
      SortOrder: "Descending",
      IsPlayed: true,
      Limit: 1,
      EnableTotalRecordCount: false,
    });
    const episode = itemsOf(data)[0];
    return (episode && episode.UserData && Date.parse(episode.UserData.LastPlayedDate)) || 0;
  };

  /**
   * Letztes Abspieldatum je Serie mit einer Abfrage: die zuletzt gesehenen Episoden, neueste zuerst.
   * Nur wenn die Liste abgeschnitten ist, wird für fehlende Serien einzeln nachgefragt.
   */
  const lastPlayedBySeries = async (userId, seriesIds) => {
    const wanted = new Set(seriesIds);
    const stamps = new Map();
    if (!wanted.size) return stamps;
    const batch = 200;
    let full = false;
    try {
      const data = await API.items(userId, {
        Recursive: true,
        IncludeItemTypes: "Episode",
        SortBy: "DatePlayed",
        SortOrder: "Descending",
        IsPlayed: true,
        Limit: batch,
        EnableUserData: true,
        EnableImages: false,
        EnableTotalRecordCount: false,
      });
      const episodes = itemsOf(data);
      full = episodes.length >= batch;
      episodes.forEach((episode) => {
        if (!wanted.has(episode.SeriesId) || stamps.has(episode.SeriesId)) return;
        stamps.set(episode.SeriesId, (episode.UserData && Date.parse(episode.UserData.LastPlayedDate)) || 0);
      });
    } catch (error) {
      full = true;
    }
    if (full) {
      await runLimited(
        seriesIds
          .filter((id) => !stamps.has(id))
          .map((id) => async () => stamps.set(id, await lastPlayedOfSeries(userId, id))),
        3
      );
    }
    return stamps;
  };

  const loadNextUp = async (ctx, limit) => {
    const data = await API.nextUp(ctx.userId, {
      ...baseQuery(),
      Limit: limit,
      EnableResumable: false,
      EnableRewatching: Boolean(CONFIG.rewatchNextUp),
      NextUpDateCutoff: CONFIG.maxDaysNextUp > 0 ? new Date(Date.now() - CONFIG.maxDaysNextUp * 86400000).toISOString() : undefined,
    });
    return itemsOf(data).filter((item) => {
      const removedAt = ctx.removedNextUp[normId(item.SeriesId)];
      if (!removedAt) return true;
      const played = item.UserData && Date.parse(item.UserData.LastPlayedDate);
      return Boolean(played && played > removedAt);
    });
  };

  /**
   * Nächster Teil einer Filmreihe für „Als nächstes": Wer zuletzt Teil 2 gesehen hat, bekommt Teil 3 angeboten.
   * Grundlage ist die Reihen-Nummer, die Jellyfin beim Einlesen von TMDb speichert (kein TMDb-Schlüssel nötig).
   */
  const CollectionNext = {
    async load(ctx) {
      if (!CONFIG.collectionNextUp) return [];
      const days = CONFIG.maxDaysNextUp > 0 ? CONFIG.maxDaysNextUp : 120;
      const cutoff = Date.now() - days * 86400000;
      const played = itemsOf(
        await API.items(ctx.userId, {
          IncludeItemTypes: "Movie",
          Recursive: true,
          Filters: "IsPlayed",
          SortBy: "DatePlayed",
          SortOrder: "Descending",
          Limit: 25,
          Fields: "ProviderIds",
          EnableImages: false,
          EnableTotalRecordCount: false,
        })
      );
      // Je Reihe zählt der zuletzt gesehene Teil.
      const triggers = new Map();
      played.forEach((movie) => {
        const collection = movie.ProviderIds && movie.ProviderIds.TmdbCollection;
        const stamp = (movie.UserData && Date.parse(movie.UserData.LastPlayedDate)) || 0;
        if (!collection || stamp < cutoff || triggers.has(String(collection))) return;
        triggers.set(String(collection), { id: movie.Id, stamp });
      });
      if (!triggers.size) return [];
      const members = new Map();
      (await MovieIndex.load(ctx.userId)).forEach((movie) => {
        const collection = String((movie.ProviderIds && movie.ProviderIds.TmdbCollection) || "");
        if (!triggers.has(collection)) return;
        if (!members.has(collection)) members.set(collection, []);
        members.get(collection).push(movie.Id);
      });
      const ids = [...members.values()].filter((list) => list.length > 1).flat();
      if (!ids.length) return [];
      const full = new Map((await MovieIndex.full(ctx.userId, ids)).map((movie) => [movie.Id, movie]));
      const released = (item) => (item.PremiereDate ? Date.parse(item.PremiereDate) : item.ProductionYear ? Date.UTC(item.ProductionYear, 0, 1) : Infinity);
      const out = [];
      triggers.forEach((trigger, collection) => {
        const list = (members.get(collection) || [])
          .map((id) => full.get(id))
          .filter(Boolean)
          .sort((a, b) => released(a) - released(b));
        const at = list.findIndex((movie) => movie.Id === trigger.id);
        if (at < 0) return;
        const next = list.slice(at + 1).find((movie) => !(movie.UserData && movie.UserData.Played));
        if (next) out.push({ item: next, stamp: trigger.stamp });
      });
      // Höchstens sechs Vorschläge, damit Serienfolgen nicht aus der Reihe gedrängt werden.
      return out.sort((a, b) => b.stamp - a.stamp).slice(0, 6);
    },
  };

  /** Weiterschauen nach den Einstellungen filtern: Mindestzeit, Prozentbereich, Alter, Art. */
  const resumeFilter = () => {
    const minTicks = Math.max(0, Number(CONFIG.resumeMinMinutes) || 0) * 600000000;
    const minPct = Math.max(0, Number(CONFIG.resumeMinPercent) || 0);
    const maxPct = Math.min(100, Number(CONFIG.resumeMaxPercent) || 100);
    const maxDays = Math.max(0, Number(CONFIG.resumeMaxDays) || 0);
    const since = maxDays ? Date.now() - maxDays * 86400000 : 0;
    const active = minTicks || minPct || maxPct < 100 || since;
    if (!active) return null;
    return (item) => {
      const data = item.UserData || {};
      const position = data.PlaybackPositionTicks || 0;
      const pct = data.PlayedPercentage || (item.RunTimeTicks ? (position / item.RunTimeTicks) * 100 : 0);
      if (position < minTicks) return false;
      if (pct < minPct || pct > maxPct) return false;
      if (since && (Date.parse(data.LastPlayedDate) || 0) < since) return false;
      return true;
    };
  };

  const loadResume = async (ctx, limit) => {
    const filter = resumeFilter();
    const query = { ...baseQuery(), Limit: filter ? Math.min(150, limit * 4) : limit, MediaTypes: "Video" };
    if (CONFIG.resumeTypes === "Movie") query.IncludeItemTypes = "Movie";
    else if (CONFIG.resumeTypes === "Episode") query.IncludeItemTypes = "Episode";
    const items = itemsOf(await API.resume(ctx.userId, query));
    return (filter ? items.filter(filter) : items).slice(0, limit);
  };

  /**
   * Merkt sich im Browser, welche Genres es gibt und welche Bilder ihre Karten zeigen. Beim nächsten Laden steht das sofort
   * fest, und weil die Bildadressen gleich bleiben, kommen auch die Bilder aus dem Speicher des Browsers.
   * Aufgefrischt wird im Hintergrund; das Neue gilt ab dem nächsten Laden.
   */
  const Stash = {
    DAY: 86400000,
    userId: "",
    data: {},
    /** Ein Ergebnis je Schlüssel, solange die Seite offen ist. */
    open: new Map(),
    /** Bildadresse → Schlüssel, damit ein verschwundenes Bild neu ausgesucht wird. */
    urls: new Map(),
    later: [],
    saveTimer: 0,

    name: (userId) => `skyfin_genres_${userId}`,

    use(userId) {
      if (this.userId === userId) return;
      this.save();
      this.userId = userId;
      this.open.clear();
      this.urls.clear();
      this.later = [];
      this.data = parseJson(localStorage.getItem(this.name(userId))) || {};
      // Was lange niemand gesehen hat, gehört zu gelöschten Genres oder alten Einstellungen.
      Object.keys(this.data).forEach((key) => {
        if (!this.data[key] || !(Date.now() - this.data[key].t < 30 * this.DAY)) delete this.data[key];
      });
    },

    /** Altersgrenze und Sprache gehören zum Schlüssel: Nach einer Änderung wird neu gesucht. */
    key: (...parts) => [...parts.map((part) => part || ""), Kids.key(), Kids.policyMax ?? "", Lang.current].join("|"),

    /**
     * Gemerktes sofort, sonst fetch(). Ist es älter als maxAge, holt der Hintergrund es neu und ruft vorher warm() auf,
     * damit die neuen Bilder beim nächsten Laden schon da sind.
     */
    get(userId, key, fetch, maxAge, warm) {
      this.use(userId);
      if (!this.open.has(key)) {
        const known = this.data[key];
        const keep = (value) => {
          if (this.userId === userId && value.length) this.put(key, value);
          return value;
        };
        if (known) {
          if (Date.now() - known.t > maxAge) {
            this.later.push(async () => {
              const value = await fetch();
              if (value.length && warm) await warm(value);
              keep(value);
            });
          }
          this.open.set(key, Promise.resolve(known.v));
        } else {
          const found = fetch().then(keep);
          found.catch(() => this.open.delete(key));
          this.open.set(key, found);
        }
      }
      return this.open.get(key);
    },

    put(key, v) {
      this.data[key] = { t: Date.now(), v };
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.save(), 400);
    },

    save() {
      if (!this.saveTimer) return;
      clearTimeout(this.saveTimer);
      this.saveTimer = 0;
      try {
        localStorage.setItem(this.name(this.userId), JSON.stringify(this.data));
      } catch {
        /* Speicher voll oder gesperrt: dann wird eben jedes Mal neu geladen */
      }
    },

    /** Bild gibt es nicht mehr (Titel gelöscht): beim nächsten Laden neu aussuchen. */
    broken(url) {
      const key = this.urls.get(url);
      if (!key || !navigator.onLine || !this.data[key]) return;
      delete this.data[key];
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.save(), 400);
    },

    async refresh() {
      const userId = this.userId;
      await runLimited(this.later.splice(0).map((task) => () => (this.userId === userId ? task() : null)), 2);
    },
  };
  window.addEventListener("pagehide", () => Stash.save());

  /** Zufällige Bilder eines Genres als { id, tag }. */
  const pickGenreImages = async (userId, genreId, parentId, type, count) => {
    const data = await API.items(userId, {
      GenreIds: genreId,
      ParentId: parentId,
      Recursive: true,
      IncludeItemTypes: "Movie,Series",
      ImageTypes: type,
      SortBy: "Random",
      Limit: Kids.active() ? 60 : count,
      EnableImageTypes: type,
      ImageTypeLimit: 1,
      EnableTotalRecordCount: false,
    });
    return itemsOf(data)
      .map((item) => ({ id: item.Id, tag: type === "Backdrop" ? (item.BackdropImageTags || [])[0] : (item.ImageTags || {}).Primary }))
      .filter((image) => image.tag)
      .slice(0, count);
  };

  /** Adressen der gemerkten oder neu gewählten Bilder eines Genres. */
  const genreImages = async (userId, genreId, parentId, { type, width, want, small, count }) => {
    const key = Stash.key("img", genreId, parentId, type, count);
    const toUrls = (list) =>
      list.slice(0, want).map(({ id, tag }) => {
        const url = imageUrl(id, type, { index: type === "Backdrop" ? 0 : undefined, tag, maxWidth: width, small });
        Stash.urls.set(url, key);
        return url;
      });
    const list = await Stash.get(userId, key, () => pickGenreImages(userId, genreId, parentId, type, count), Stash.DAY, (fresh) => warmImages(toUrls(fresh)));
    return toUrls(list);
  };

  const genreImage = async (userId, genreId, parentId) =>
    (await genreImages(userId, genreId, parentId, { type: "Backdrop", width: 640, want: 1, count: 1 }))[0] || "";

  /** Bilder in den Speicher des Browsers holen, ohne dem Sichtbaren die Leitung wegzunehmen. */
  const warmImages = (urls) =>
    runLimited(
      urls.map((url) => () =>
        new Promise((done) => {
          const img = new Image();
          img.fetchPriority = "low";
          img.onload = img.onerror = done;
          img.src = url;
        })
      ),
      3
    );

  /** Genres oder Studios einer Bibliothek, gemerkt; einmal je Laden wird die Liste im Hintergrund erneuert. */
  const facetList = (userId, kind, query) =>
    Stash.get(
      userId,
      Stash.key("list", kind, query.ParentId, query.IncludeItemTypes, query.Limit),
      async () => {
        const data = await getJson(kind, { userId, ...query });
        const list = await Kids.facets(userId, itemsOf(data), kind, query);
        return list.map(({ Id, Name, Type, __name, ImageTags }) => ({ Id, Name, Type, __name, ImageTags: ImageTags && ImageTags.Thumb ? { Thumb: ImageTags.Thumb } : undefined }));
      },
      0
    );

  const facetQuery = (lib, itemType) => ({ ParentId: lib.Id, IncludeItemTypes: itemType || undefined, SortBy: "SortName", EnableTotalRecordCount: false });

  /**
   * Genre-Karten aus mehreren Bildern. „Cover“ nimmt Szenenbilder ohne Schrift, „Poster“ die Plakate.
   * Gezeichnet wird auf einer Fläche von 960 × 540, die die Karte in jeder Größe ausfüllt.
   */
  const GenreCards = {
    W: 960,
    H: 540,
    STYLES: {
      Slices: { type: "Backdrop", width: 640, want: 4 },
      CoverFlow: { type: "Backdrop", width: 480, want: 7 },
      PosterFlow: { type: "Primary", width: 260, want: 5 },
      PosterSlices: { type: "Primary", width: 360, want: 3 },
      PosterWall: { type: "Primary", width: 180, want: 12 },
      CoverWall: { type: "Backdrop", width: 320, want: 12 },
    },
    warmedFor: "",

    style() {
      return this.STYLES[CONFIG.genreCards] ? CONFIG.genreCards : "";
    },

    images(userId, genreId, parentId) {
      return genreImages(userId, genreId, parentId, { ...this.STYLES[this.style()], small: true, count: 12 });
    },

    /** Nach der Startseite, wenn der Browser Ruhe hat: die Genre-Reiter der Bibliotheken vorbereiten und Altes auffrischen. */
    async preload(s, views) {
      const wanted = `${s.userId}|${CONFIG.genreCards}|${CONFIG.imageQuality}|${Kids.key()}`;
      // Am Fernseher fehlen dafür Rechenzeit und Speicher.
      if (this.warmedFor === wanted || Remote.tv) return;
      this.warmedFor = wanted;
      await new Promise((done) => setTimeout(done, 2500));
      if (window.requestIdleCallback) await new Promise((done) => requestIdleCallback(done, { timeout: 5000 }));
      const going = () => this.warmedFor === wanted && !document.documentElement.classList.contains("skyfin-playback");
      const saving = navigator.connection && navigator.connection.saveData;
      for (const lib of views) {
        const itemType = { movies: "Movie", tvshows: "Series" }[lib.CollectionType];
        if (!itemType || saving) continue;
        const genres = await facetList(s.userId, "Genres", facetQuery(lib, itemType)).catch(() => []);
        await runLimited(
          genres.map((genre) => async () => {
            if (!going()) return;
            const urls = this.style() ? await this.images(s.userId, genre.Id, lib.Id) : [];
            await warmImages(urls.length > 1 ? urls : [await genreImage(s.userId, genre.Id, lib.Id)].filter(Boolean));
          }),
          2
        );
      }
      if (going()) await Stash.refresh();
    },

    /** Fertige Fläche für die Karte; null, wenn es zu wenige Bilder gibt. Dann bleibt es beim einzelnen Bild. */
    async create(userId, genreId, parentId) {
      const style = this.style();
      if (!style) return null;
      const urls = await this.images(userId, genreId, parentId);
      return urls.length < 2 ? null : this.draw(style, urls);
    },

    draw(style, urls) {
      const set = el("div", "skyfin-gset", { "aria-hidden": "true", "data-style": style });
      const stage = set.appendChild(el("div", "skyfin-gset-stage"));
      if (style === "Slices" || style === "PosterSlices") this.slices(stage, urls, style === "Slices" ? 122 : 84);
      else if (style === "CoverFlow" || style === "PosterFlow") this.flow(stage, urls);
      else this.wall(stage, urls, style === "PosterWall" ? [169, 249] : [300, 169]);
      return set;
    },

    img(url) {
      // Nicht „lazy“: Gemerkte Bilder liegen schon im Browser und sollen sofort dastehen.
      const img = el("img", "", { src: url, alt: "", decoding: "async" });
      img.addEventListener(
        "error",
        () => {
          Stash.broken(url);
          img.remove();
        },
        { once: true }
      );
      return img;
    },

    /** Kasten auf der Fläche, Maße in deren Einheiten. */
    box(parent, x, y, w, h, className) {
      const node = parent.appendChild(el("div", className));
      node.style.cssText = `left:${(x / this.W) * 100}%;top:${(y / this.H) * 100}%;width:${(w / this.W) * 100}%;height:${(h / this.H) * 100}%`;
      return node;
    },

    clip(points) {
      return `polygon(${points.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(",")})`;
    },

    /** Schräge Streifen nebeneinander. */
    slices(stage, urls, slant) {
      const n = urls.length;
      const line = 3.5;
      urls.forEach((url, i) => {
        const x = (i * this.W) / n;
        const end = ((i + 1) * this.W) / n;
        const first = i === 0;
        const last = i === n - 1;
        const topLeft = first ? 0 : x + slant / 2 + line;
        const bottomLeft = first ? 0 : x - slant / 2 + line;
        const topRight = last ? this.W : end + slant / 2 - line;
        const bottomRight = last ? this.W : end - slant / 2 - line;
        const width = topRight - bottomLeft;
        const at = (value) => (value - bottomLeft) / width;
        const box = this.box(stage, bottomLeft, 0, width, this.H, "skyfin-gset-pic");
        box.style.clipPath = this.clip([[at(topLeft), 0], [at(topRight), 0], [at(bottomRight), 1], [at(bottomLeft), 1]]);
        box.appendChild(this.img(url));
      });
    },

    /** Ein Bild vorne, die anderen gekippt dahinter. Immer eine ungerade Zahl, damit eines in der Mitte steht. */
    flow(stage, urls) {
      const wide = urls.length > 5;
      const n = wide ? 7 : urls.length > 3 ? 5 : 3;
      const step = { 3: 250, 5: 172, 7: 122 }[n];
      const mid = (n - 1) / 2;
      stage.appendChild(el("div", "skyfin-gset-back")).appendChild(this.img(urls[0]));
      for (let k = mid; k >= 0; k--) {
        for (const side of k ? [-1, 1] : [0]) {
          const w = 284;
          const skew = k ? 16 : 0;
          const h = w * 1.52 * (1 - 0.12 * k) + 2 * skew;
          const box = this.box(stage, this.W / 2 + side * k * step - w / 2, this.H / 2 - h / 2, w, h, `skyfin-gset-pic is-flow${k ? "" : " is-front"}`);
          const cut = (2 * skew) / h;
          const shape = side < 0 ? [[0, cut], [1, 0], [1, 1], [0, 1 - cut]] : [[0, 0], [1, cut], [1, 1 - cut], [0, 1]];
          if (k) box.style.clipPath = this.clip(shape);
          const img = this.img(urls[(mid + side * k) % urls.length]);
          if (k) {
            img.style.clipPath = box.style.clipPath;
            img.style.filter = `brightness(${1 - 0.14 * k})`;
          }
          box.appendChild(img);
        }
      }
    },

    /** Gekippte Wand aus Reihen. Nur die Kacheln, die in der Karte zu sehen sind. */
    wall(stage, urls, [w, h]) {
      const angle = -0.196;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const gap = 5;
      const turned = stage.appendChild(el("div", "skyfin-gset-wall"));
      const visible = (x, y) => {
        const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [a * cos - b * sin, a * sin + b * cos]);
        const xs = corners.map((corner) => corner[0]);
        const ys = corners.map((corner) => corner[1]);
        return Math.max(...xs) > -this.W / 2 && Math.min(...xs) < this.W / 2 && Math.max(...ys) > -this.H / 2 && Math.min(...ys) < this.H / 2;
      };
      for (let row = -3; row <= 3; row++) {
        for (let column = -5; column <= 5; column++) {
          const x = column * (w + gap) - w / 2 + (row % 2 ? w * 0.27 : 0);
          const y = row * (h + gap) - h / 2;
          if (!visible(x, y)) continue;
          const index = (column + row * 5 + 100 * urls.length) % urls.length;
          this.box(turned, this.W / 2 + x, this.H / 2 + y, w, h, "skyfin-gset-pic").appendChild(this.img(urls[index]));
        }
      }
    },

    /** Setzt die Fläche in eine fertige Karte ein. */
    place(card, set) {
      const frame = card.querySelector(".skyfin-card-frame");
      frame.querySelectorAll(".skyfin-card-img, .skyfin-card-fallback").forEach((node) => node.remove());
      frame.classList.remove("is-empty");
      frame.prepend(set);
      card.classList.add("has-gset");
    },
  };

  const runLimited = async (tasks, concurrency) => {
    const queue = tasks.slice();
    const worker = async () => {
      while (queue.length) {
        const task = queue.shift();
        try {
          await task();
        } catch (error) {
          /* einzelne Bilder dürfen fehlen */
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
  };

  const capitalizeKeys = (obj) => {
    const out = {};
    Object.entries(obj || {}).forEach(([key, value]) => {
      if (key === "userId" || value === null || value === undefined) return;
      out[key.charAt(0).toUpperCase() + key.slice(1)] = value;
    });
    return out;
  };

  const sortParams = (sort) => {
    if (!sort || !sort.sort) return {};
    const direction = sort.direction || "Ascending";
    if (sort.sort === "Random") return { SortBy: "SortName,Random", SortOrder: `Ascending,${direction}` };
    if (sort.sort === "SortName") return { SortBy: "SortName", SortOrder: direction };
    return { SortBy: `${sort.sort},SortName`, SortOrder: `${direction},Ascending` };
  };

  const listHref = (params) => {
    const s = session();
    return `#/list${buildQuery({ ...params, serverId: s && s.serverId })}`;
  };

  /** „Top 10“: was auf diesem Server zuletzt am meisten gesehen wurde, mit großer Platznummer neben dem Plakat. */
  const TopTen = {
    MIN: 3,

    enabled: () => CONFIG.topRow === "Top" || CONFIG.topRow === "Bottom",

    view: (view) => ({ ...view, aspectRatio: "TALL", imageType: "PRIMARY", overlay: false }),

    async items(ctx, ids) {
      if (!ids.length) return [];
      const data = await API.items(ctx.userId, { ...baseQuery(), Ids: ids.join(","), Limit: ids.length });
      const found = new Map(itemsOf(data).map((item) => [normId(item.Id), item]));
      return ids
        .map((id) => found.get(normId(id)))
        .filter(Boolean)
        .slice(0, 10)
        .map((item, i) => ({ ...item, __rank: i + 1 }));
    },

    async row(ctx) {
      const data = await getJson("Skyfin/top", {});
      const lists = {};
      for (const key of ["movies", "series"]) {
        const items = await this.items(ctx, data[key] || []);
        // Zwei Titel sind noch keine Rangliste.
        if (items.length >= this.MIN) lists[key] = items;
      }
      const keys = Object.keys(lists);
      if (!keys.length) return null;
      const saved = localStorage.getItem("skyfin_top_mode");
      const active = lists[saved] ? saved : keys[0];
      const result = {
        title: keys.length > 1 ? T("Top 10 auf diesem Server") : active === "movies" ? T("Top 10 Filme auf diesem Server") : T("Top 10 Serien auf diesem Server"),
        items: lists[active],
        view: this.view,
      };
      if (keys.length > 1) {
        result.activeTab = active;
        result.tabs = [["movies", T("Filme")], ["series", T("Serien")]];
        result.switchTab = async (key) => {
          localStorage.setItem("skyfin_top_mode", key);
          return { items: lists[key] };
        };
      }
      return result;
    },
  };

  /** Lädt eine einzelne Reihe. Gibt {title, items, moreHref} zurück. */
  const loadRow = async (row, ctx) => {
    // In der Kinderansicht fällt vieles heraus: mehr holen, damit die Reihen nach dem Filtern voll bleiben.
    const limit = Kids.active() ? Math.min(150, CONFIG.rowItemLimit * 4) : CONFIG.rowItemLimit;
    const lib = row.parentId ? ctx.libraries.get(normId(row.parentId)) : null;
    const libName = lib ? lib.Name : "";
    const parentName = async () => {
      if (libName) return libName;
      try {
        return (await API.item(ctx.userId, row.parentId)).Name || "";
      } catch (error) {
        return "";
      }
    };

    switch (row.type) {
      case "ContinueWatching":
        return { title: TEXT.continueWatching, items: await loadResume(ctx, limit), playOnClick: true };

      case "NextUp": {
        const [nextUp, parts] = await Promise.all([
          loadNextUp(ctx, limit),
          CollectionNext.load(ctx).catch((error) => (console.warn("[Skyfin] Nächster Filmteil nicht verfügbar", error), [])),
        ]);
        const seenIds = new Set();
        const items = parts
          .map((part) => part.item)
          .concat(nextUp)
          .filter((item) => (seenIds.has(item.Id) ? false : seenIds.add(item.Id)));
        return { title: TEXT.nextUp, items: items.slice(0, limit), playOnClick: true };
      }

      case "ContinueWatchingCombined": {
        const [resume, nextUp, parts] = await Promise.all([
          loadResume(ctx, limit),
          loadNextUp(ctx, limit),
          CollectionNext.load(ctx).catch((error) => (console.warn("[Skyfin] Nächster Filmteil nicht verfügbar", error), [])),
        ]);
        const stamps = new Map();
        resume.forEach((item) => stamps.set(item.Id, (item.UserData && Date.parse(item.UserData.LastPlayedDate)) || 0));
        const withSeries = nextUp.filter((item) => item.SeriesId);
        const bySeries = await lastPlayedBySeries(ctx.userId, [...new Set(withSeries.map((item) => item.SeriesId))]);
        withSeries.forEach((item) => stamps.set(item.Id, bySeries.get(item.SeriesId) || 0));
        parts.forEach((part) => stamps.set(part.item.Id, part.stamp));
        const seen = new Set();
        const combined = resume
          .concat(nextUp, parts.map((part) => part.item))
          .filter((item) => (seen.has(item.Id) ? false : seen.add(item.Id)))
          .sort((a, b) => (stamps.get(b.Id) || 0) - (stamps.get(a.Id) || 0));
        return { title: TEXT.continueWatching, items: combined.slice(0, limit), playOnClick: true };
      }

      case "RecentlyAdded": {
        const data = await API.latest(ctx.userId, {
          ...baseQuery(),
          ParentId: row.parentId,
          GroupItems: true,
          Limit: limit,
        });
        return {
          title: TEXT.recentlyAdded(libName),
          items: itemsOf(data),
          moreHref: listHref({ parentId: row.parentId, sortBy: "DateCreated", sortOrder: "Descending" }),
        };
      }

      case "RecentlyReleased": {
        const data = await API.items(ctx.userId, {
          ...baseQuery(),
          ParentId: row.parentId,
          Recursive: true,
          SortBy: "PremiereDate,SeriesSortName,AiredEpisodeOrder",
          SortOrder: "Descending,Ascending,Descending",
          MaxPremiereDate: new Date().toISOString(),
          IsUnaired: false,
          Limit: limit,
        });
        return { title: TEXT.recentlyReleased(libName), items: itemsOf(data) };
      }

      case "Genres": {
        const found = await facetList(ctx.userId, "Genres", { ParentId: row.parentId, Limit: limit, EnableTotalRecordCount: false });
        const genres = found.slice(0, CONFIG.rowItemLimit).map((genre) => ({
          ...genre,
          __kind: "genre",
          __href: listHref({ genreId: genre.Id, parentId: row.parentId }),
        }));
        await runLimited(
          genres.map((genre) => async () => {
            genre.__set = await GenreCards.create(ctx.userId, genre.Id, row.parentId).catch(() => null);
            if (!genre.__set) genre.__image = await genreImage(ctx.userId, genre.Id, row.parentId);
          }),
          4
        );
        return { title: TEXT.genres(libName), items: genres };
      }

      case "Studios": {
        const data = await getJson("Studios", {
          userId: ctx.userId,
          ParentId: row.parentId,
          IncludeItemTypes: "Series",
          Limit: limit,
          EnableTotalRecordCount: false,
        });
        const found = await Kids.facets(ctx.userId, itemsOf(data), "Studios", { ParentId: row.parentId, IncludeItemTypes: "Series" });
        const studios = found.map((studio) => ({
          ...studio,
          __kind: "genre",
          __image: imageUrl(studio.Id, "Thumb", { maxWidth: 640 }),
          __href: listHref({ studioId: studio.Id, parentId: row.parentId }),
        }));
        return { title: TEXT.studios(libName), items: studios };
      }

      case "Favorite": {
        const kind = row.kind || "Movie";
        let data;
        if (kind === "Person") {
          data = await getJson("Persons", { userId: ctx.userId, IsFavorite: true, Limit: limit, EnableImages: true });
        } else if (kind === "MusicArtist") {
          data = await getJson("Artists", { userId: ctx.userId, IsFavorite: true, Limit: limit, Fields: ITEM_FIELDS });
        } else {
          data = await API.items(ctx.userId, {
            ...baseQuery(),
            Recursive: true,
            IsFavorite: true,
            IncludeItemTypes: kind,
            Limit: limit,
          });
        }
        return { title: TEXT.favorites(kind), items: itemsOf(data) };
      }

      case "Recordings": {
        const data = await getJson("LiveTv/Recordings", {
          userId: ctx.userId,
          IsInProgress: true,
          Limit: limit,
          Fields: ITEM_FIELDS,
          EnableUserData: true,
        });
        return { title: TEXT.recordings, items: itemsOf(data) };
      }

      case "TvPrograms": {
        const data = await getJson("LiveTv/Programs", {
          userId: ctx.userId,
          IsAiring: true,
          Limit: limit,
          Fields: ITEM_FIELDS,
          EnableImageTypes: "Primary,Logo,Thumb",
          ImageTypeLimit: 1,
          MinEndDate: new Date(Date.now() + 60000).toISOString(),
        });
        return { title: TEXT.watchLive, items: itemsOf(data) };
      }

      case "TvChannels": {
        const data = await getJson("LiveTv/Channels", { userId: ctx.userId, Limit: limit, EnableImages: true });
        return { title: TEXT.channels, items: itemsOf(data) };
      }

      case "Suggestions": {
        const name = await parentName();
        const data = await API.items(ctx.userId, {
          ...baseQuery(),
          ParentId: row.parentId,
          Recursive: true,
          IncludeItemTypes: lib && lib.CollectionType === "tvshows" ? "Series" : "Movie",
          IsPlayed: false,
          SortBy: "Random",
          Limit: limit,
        });
        return { title: TEXT.suggestions(name), items: itemsOf(data) };
      }

      case "ByParent": {
        const name = await parentName();
        const data = await API.items(ctx.userId, {
          ...baseQuery(),
          ParentId: row.parentId,
          Recursive: Boolean(row.recursive),
          Limit: limit,
          ...sortParams(row.sort),
        });
        return { title: name, items: itemsOf(data), moreHref: detailsHref({ Id: row.parentId }) };
      }

      case "UpcomingCinema":
        return Cinema.row();

      case "UpcomingEpisodes":
        return Upcoming.row(ctx);

      case "TopTen":
        return TopTen.row(ctx);

      case "Filter":
        return FilterRows.row(row, ctx, limit);

      case "Reminders":
        return Reminders.row(ctx);

      case "MyList": {
        const data = await API.items(ctx.userId, {
          ...baseQuery(),
          Recursive: true,
          IsFavorite: true,
          IncludeItemTypes: "Movie,Series",
          SortBy: "DatePlayed,DateCreated",
          SortOrder: "Descending",
          Limit: limit * 2,
        });
        // Gesehenes fällt heraus; angefangene Serien bleiben, bis alle Folgen gesehen sind.
        const items = itemsOf(data).filter((item) => !(item.UserData && item.UserData.Played)).slice(0, limit);
        return { title: T("Meine Liste"), items };
      }

      case "GetItems": {
        const query = capitalizeKeys(row.getItems);
        if (!query.Limit) query.Limit = limit;
        const data = await API.items(ctx.userId, { Fields: ITEM_FIELDS, EnableImageTypes: IMAGE_TYPES, ...query });
        return { title: row.name || "", items: itemsOf(data) };
      }

      default:
        return null;
    }
  };

  /** Reihen mit eigener Darstellung (Kinostarts, kommende Folgen) passen die Ansicht der Startseite an. */
  const rowDisplay = (result, view) => (result.cinema ? Cinema.view(view) : result.view ? result.view(view) : view);

  /**
   * „Demnächst bei dir“: die nächste Folge zu Serien aus der eigenen Bibliothek. Welche Serien es gibt, weiß Jellyfin,
   * die Sendetermine kommen von TMDb (über den Server, der Schlüssel bleibt dort).
   */
  const Upcoming = {
    cache: new Map(),
    DAYS: 60,

    enabled() {
      return CONFIG.tmdbTrailers && (CONFIG.upcomingEpisodesRow === "Top" || CONFIG.upcomingEpisodesRow === "Bottom");
    },

    tmdbId: (item) => String((item.ProviderIds && (item.ProviderIds.Tmdb || item.ProviderIds.TMDB)) || "").replace(/\D.*$/, ""),

    /** Termine zu TMDb-Nummern, drei Stunden im Browser gemerkt. */
    async load(ids) {
      const now = Date.now();
      const missing = ids.filter((id) => !(this.cache.has(id) && now - this.cache.get(id).at < 3 * 3600 * 1000));
      const lang = Lang.content();
      for (let i = 0; i < missing.length; i += 100) {
        const part = missing.slice(i, i + 100);
        const data = await getJson("Skyfin/upcoming-episodes", { ids: part.join(","), lang });
        if (!Array.isArray(data)) {
          console.warn("[Skyfin] Kommende Folgen von TMDb nicht abrufbar, Status", data && data.error);
          break;
        }
        part.forEach((id) => this.cache.set(id, { at: now, next: null }));
        data.forEach((next) => next && next.id && this.cache.set(String(next.id), { at: now, next }));
      }
    },

    /** Tage bis zur Ausstrahlung; null ohne gültiges Datum. */
    days(next) {
      if (!next || !/^\d{4}-\d{2}-\d{2}$/.test(next.date || "")) return null;
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      return Math.round((new Date(`${next.date}T12:00:00`) - today) / 86400000);
    },

    next(id) {
      const entry = this.cache.get(id);
      const days = entry && this.days(entry.next);
      return days != null && days >= 0 && days <= this.DAYS ? entry.next : null;
    },

    dayText(next) {
      const days = this.days(next);
      if (days === 0) return T("Heute");
      if (days === 1) return T("Morgen");
      const date = new Date(`${next.date}T12:00:00`);
      return days < 7
        ? date.toLocaleDateString(Lang.locale(), { weekday: "long" })
        : date.toLocaleDateString(Lang.locale(), { weekday: "short", day: "numeric", month: "short" });
    },

    episodeText: (next) => (next.season && next.episode ? `S${next.season} E${next.episode}` : ""),

    /** Ein Satz für Infokarte und Detailseite. */
    sentence(next) {
      const start = next.episode === 1 ? (next.season === 1 ? T("Serienstart") : T`Staffel ${next.season} startet`) : next.finale ? T("Staffelfinale") : T("Nächste Folge");
      const date = new Date(`${next.date}T12:00:00`).toLocaleDateString(Lang.locale(), { weekday: "short", day: "numeric", month: "short" });
      const days = this.days(next);
      return `${start}: ${days <= 1 ? this.dayText(next) : date}${this.episodeText(next) ? ` · ${this.episodeText(next)}` : ""}`;
    },

    async forSeries(item) {
      if (!CONFIG.tmdbTrailers || !item || item.Type !== "Series") return null;
      const id = this.tmdbId(item);
      if (!id) return null;
      await this.load([id]);
      return this.next(id);
    },

    async row(ctx) {
      if (!CONFIG.tmdbTrailers) return null;
      const data = await API.items(ctx.userId, {
        ...baseQuery(),
        Fields: `${ITEM_FIELDS},ProviderIds`,
        Recursive: true,
        IncludeItemTypes: "Series",
        SeriesStatus: "Continuing",
        SortBy: "SortName",
        Limit: 1000,
      });
      const byId = new Map();
      itemsOf(data).forEach((item) => {
        const id = this.tmdbId(item);
        if (id && !byId.has(id)) byId.set(id, item);
      });
      // Gemerkte und angefangene Serien zuerst: Sie sind auch bei einer sehr großen Bibliothek sicher dabei.
      const rank = (item) => {
        const d = item.UserData || {};
        return d.IsFavorite || d.Played || d.PlayedPercentage > 0 ? 0 : 1;
      };
      const ids = Array.from(byId.keys()).sort((a, b) => rank(byId.get(a)) - rank(byId.get(b))).slice(0, 200);
      await this.load(ids);
      const items = ids
        .map((id) => ({ item: byId.get(id), next: this.next(id) }))
        .filter((entry) => entry.next)
        .sort((a, b) => (a.next.date < b.next.date ? -1 : a.next.date > b.next.date ? 1 : rank(a.item) - rank(b.item)))
        .slice(0, Math.max(CONFIG.rowItemLimit, 20))
        .map((entry) => ({ ...entry.item, __next: entry.next }));
      return items.length ? { title: T("Demnächst bei dir"), items, view: (view) => this.view(view) } : null;
    },

    view(view) {
      return {
        ...view,
        showTitles: true,
        titleOf: (item) => item.Name,
        subOf: (item) => [this.dayText(item.__next), this.episodeText(item.__next)].filter(Boolean).join(" · "),
      };
    },
  };

  /** Eigene Filter-Reihen, z. B. „Action unter 100 Minuten“. */
  const FilterRows = {
    KINDS: L([["", "Filme und Serien"], ["Movie", "Filme"], ["Series", "Serien"]]),
    SORTS: L([["Random", "Zufällig"], ["Added", "Zuletzt hinzugefügt"], ["Rating", "Beste Bewertung"], ["Year", "Neueste zuerst"], ["Name", "Name"]]),
    SORT_QUERY: {
      Random: { SortBy: "Random" },
      Added: { SortBy: "DateCreated", SortOrder: "Descending" },
      Rating: { SortBy: "CommunityRating,SortName", SortOrder: "Descending" },
      Year: { SortBy: "PremiereDate,SortName", SortOrder: "Descending" },
      Name: { SortBy: "SortName", SortOrder: "Ascending" },
    },

    /** Nur bekannte Felder mit sinnvollen Werten. */
    clean(filter) {
      const f = filter && typeof filter === "object" ? filter : {};
      const num = (value, min, max) => {
        const n = Number(value);
        return value != null && value !== "" && Number.isFinite(n) && n >= min && n <= max ? n : 0;
      };
      return {
        kind: f.kind === "Movie" || f.kind === "Series" ? f.kind : "",
        genre: typeof f.genre === "string" ? f.genre.trim() : "",
        maxMinutes: num(f.maxMinutes, 1, 1000),
        minRating: num(f.minRating, 0.1, 10),
        yearFrom: num(f.yearFrom, 1880, 2200),
        yearTo: num(f.yearTo, 1880, 2200),
        unplayed: f.unplayed === true,
        sort: this.SORT_QUERY[f.sort] ? f.sort : "Random",
      };
    },

    /** Titel aus den Bedingungen, falls keiner vergeben ist. */
    title(filter) {
      const f = this.clean(filter);
      const noun = { Movie: T("Filme"), Series: T("Serien") }[f.kind] || T("Filme und Serien");
      const head = [Titles.genre(f.genre) || noun, f.maxMinutes ? T`unter ${f.maxMinutes} Minuten` : ""].filter(Boolean).join(" ");
      const years = f.yearFrom && f.yearTo ? `${f.yearFrom}–${f.yearTo}` : f.yearFrom ? T`ab ${f.yearFrom}` : f.yearTo ? T`bis ${f.yearTo}` : "";
      const rating = f.minRating ? T`ab ${f.minRating.toLocaleString(Lang.locale())} Sternen` : "";
      return [head, years, rating, f.unplayed ? T("ungesehen") : ""].filter(Boolean).join(", ");
    },

    /** Jellyfin filtert vor, hier wird nachgeprüft: Die Laufzeit kennt die Abfrage nicht. */
    matches(item, f) {
      if (f.maxMinutes && !(item.RunTimeTicks && item.RunTimeTicks / 6e8 < f.maxMinutes)) return false;
      if (f.minRating && !(item.CommunityRating >= f.minRating)) return false;
      const year = item.ProductionYear || 0;
      if (f.yearFrom && year < f.yearFrom) return false;
      if (f.yearTo && (!year || year > f.yearTo)) return false;
      if (f.unplayed && item.UserData && item.UserData.Played) return false;
      return true;
    },

    async row(row, ctx, limit) {
      const f = this.clean(row.filter);
      const query = {
        ...baseQuery(),
        ParentId: row.parentId,
        Recursive: true,
        IncludeItemTypes: f.kind || "Movie,Series",
        Genres: f.genre || undefined,
        MinCommunityRating: f.minRating || undefined,
        IsPlayed: f.unplayed ? false : undefined,
        ...this.SORT_QUERY[f.sort],
      };
      if (f.yearFrom || f.yearTo) {
        const from = f.yearFrom || 1900;
        const to = Math.max(from, f.yearTo || new Date().getFullYear() + 1);
        if (to - from < 130) query.Years = Array.from({ length: to - from + 1 }, (_, i) => from + i).join(",");
      }
      // Mit Laufzeitgrenze mehr holen und bei fester Reihenfolge weiterblättern, bis die Reihe voll ist.
      const page = f.maxMinutes ? 300 : limit;
      const items = [];
      for (let start = 0; start < 5 * page; start += page) {
        const data = await API.items(ctx.userId, { ...query, Limit: page, StartIndex: start || undefined });
        const part = itemsOf(data);
        items.push(...part.filter((item) => this.matches(item, f)));
        if ((data.__fetched ?? part.length) < page || items.length >= limit || f.sort === "Random") break;
      }
      return { title: this.title(f), items: items.slice(0, limit) };
    },
  };

  /** Wie loadRow, aber mit dem in den Einstellungen vergebenen Titel, falls einer gesetzt ist. */
  const loadRowTitled = async (row, ctx) => {
    const result = await loadRow(row, ctx);
    if (result && row.title) result.title = row.title;
    if (result && Array.isArray(result.items) && Kids.active()) result.items = result.items.filter(Kids.allow).slice(0, CONFIG.rowItemLimit);
    return result;
  };

  /* ------------------------------------------------------------------ */
  /* Abspielen & Favoriten                                               */
  /* ------------------------------------------------------------------ */

  /** Solange gesetzt, bleibt die Skyfin-Oberfläche weg. Der Vorhang liegt nur bis der Player im DOM ist. */
  let sawPlayer = false;
  let playbackReleaseTimer = 0;
  const playerElement = () =>
    document.querySelector(
      ".videoPlayerContainer:not(.hide), .htmlVideoPlayerContainer:not(.hide), #videoOsdPage:not(.hide), .videoOsdPage:not(.hide)"
    );
  const playbackCover = (on) => {
    let node = document.getElementById("skyfin-playback-cover");
    if (!on) {
      if (node) node.remove();
      return;
    }
    if (!node) {
      node = document.createElement("div");
      node.id = "skyfin-playback-cover";
      document.documentElement.appendChild(node);
    }
  };
  /**
   * Der Player liegt schon im DOM, bevor das erste Bild kommt; bis dahin scheint die Jellyfin-Seite darunter durch.
   * Der Vorhang bleibt deshalb, bis das Video wirklich läuft (spätestens 8 Sekunden, falls Jellyfin etwas fragt).
   */
  let playerSeenAt = 0;
  let coverPoll = 0;
  const playerReady = () => {
    if (!playerSeenAt) playerSeenAt = Date.now();
    const video = document.querySelector(".videoPlayerContainer video, .htmlVideoPlayerContainer video, video.htmlvideoplayer");
    if (video && (video.readyState >= 3 || video.currentTime > 0)) return true;
    return Date.now() - playerSeenAt > 8000;
  };
  const stopCoverPoll = () => {
    clearInterval(coverPoll);
    coverPoll = 0;
  };
  const coverUntilPlaying = () => {
    if (playerReady()) {
      stopCoverPoll();
      playbackCover(false);
      return;
    }
    playbackCover(true);
    if (!coverPoll) coverPoll = setInterval(() => playerElement() && coverUntilPlaying(), 150);
  };
  const releasePlayback = () => {
    // Nach der Wiedergabe stimmen "Weiterschauen" und die Fortschritte nicht mehr.
    if (sawPlayer) Home.loadedAt = 0;
    Ahead.clear();
    sawPlayer = false;
    playerSeenAt = 0;
    stopCoverPoll();
    document.documentElement.classList.remove("skyfin-playback");
    playbackCover(false);
  };
  const holdForPlayback = () => {
    document.documentElement.classList.add("skyfin-playback");
    Home.deactivate();
    playerSeenAt = 0;
    if (playerElement()) {
      sawPlayer = true;
      coverUntilPlaying();
      return;
    }
    sawPlayer = false;
    playbackCover(true);
    clearTimeout(playbackReleaseTimer);
    playbackReleaseTimer = setTimeout(() => {
      if (!playerElement()) {
        releasePlayback();
        tick();
      }
    }, 12000);
  };
  /** true = Tick bricht ab, Skyfin darf nicht wieder aufbauen. */
  /**
   * „Nächste Folge“ im Player: Der Knopf „Jetzt starten“ füllt sich im Takt des Countdowns. Jellyfin schreibt die
   * Sekunden selbst in das Fenster, hier werden sie nur gelesen. Aussehen siehe skyfin.css (Wiedergabe).
   */
  const UpNext = {
    bind() {
      const box = document.querySelector(".upNextContainer");
      if (!box || box.dataset.skyfin) return;
      box.dataset.skyfin = "1";
      let total = 0;
      let last = -1;
      new MutationObserver(() => {
        const count = box.querySelector(".upNextDialog-countdownText");
        const button = box.querySelector(".btnStartNow");
        const seconds = count ? parseInt((count.textContent.match(/\d+/) || [])[0], 10) : NaN;
        if (!button || !Number.isFinite(seconds)) return;
        if (last < 0 || seconds > last) total = Math.max(seconds, 1);
        if (seconds === last) return;
        last = seconds;
        button.style.setProperty("--skyfin-upnext", `${Math.min(100, Math.max(0, (1 - seconds / total) * 100))}%`);
      }).observe(box, { childList: true, subtree: true });
    },
  };

  /**
   * „Als Nächstes“ im Player: Karte mit der nächsten Folge in der Bedienleiste, dahinter eine Liste der weiteren
   * Folgen. Welche Folge läuft, steht am Merken-Knopf der Bedienleiste (Jellyfin setzt dort die ID).
   */
  const PlayerNext = {
    LIMIT: 30,
    timer: 0,
    itemId: "",
    current: null,
    list: [],
    card: null,
    button: null,
    panel: null,

    watch() {
      if (this.timer || CONFIG.playerNextEpisodes === false) return;
      this.timer = setInterval(() => this.check(), 1000);
      this.check();
    },

    stop() {
      clearInterval(this.timer);
      this.timer = 0;
      this.itemId = "";
      this.clear();
    },

    clear() {
      this.close();
      this.current = null;
      this.list = [];
      [this.card, this.button].forEach((node) => node && node.remove());
      this.card = null;
      this.button = null;
      document.documentElement.style.removeProperty("--skyfin-pn-top");
    },

    check() {
      if (!playerElement()) return this.stop();
      const page = document.querySelector("#videoOsdPage:not(.hide)");
      const mark = page && page.querySelector(".btnUserRating");
      const id = (mark && mark.dataset.id) || "";
      if (!id) return;
      if (id !== this.itemId) {
        this.clear();
        this.itemId = id;
        this.load(id).catch((error) => console.info("[Skyfin] Nächste Folgen nicht abrufbar", error));
      } else if (this.card && !page.contains(this.card)) this.mount(page);
      else this.place();
    },

    /** Die Karte sitzt immer knapp über Knöpfen und Zeitleiste, egal in welcher Reihenfolge Jellyfin sie anordnet. */
    place() {
      const controls = this.card && this.card.parentElement;
      if (!controls) return;
      const box = controls.getBoundingClientRect();
      const tops = [...controls.querySelectorAll(".buttons, .sliderContainer")].map((node) => node.getBoundingClientRect()).filter((rect) => rect.height);
      if (!box.height || !tops.length) return;
      this.card.style.bottom = `${Math.round(box.bottom - Math.min(...tops.map((rect) => rect.top)) + 14)}px`;
      // „Intro überspringen“ erscheint in derselben Ecke und rückt über die Karte.
      const card = this.card.getBoundingClientRect();
      const root = document.documentElement;
      if (!card.height) root.style.removeProperty("--skyfin-pn-top");
      else if (!controls.closest(".videoOsdBottom-hidden")) root.style.setProperty("--skyfin-pn-top", `${Math.round(window.innerHeight - card.top + 14)}px`);
    },

    async load(id) {
      const s = session();
      if (!s) return;
      const item = itemsOf(await API.items(s.userId, { Ids: id, EnableUserData: false }))[0];
      if (!item || item.Type !== "Episode" || !item.SeriesId) return;
      const found = itemsOf(
        await API.episodes(s.userId, item.SeriesId, { StartItemId: id, Limit: this.LIMIT + 1, IsMissing: false, Fields: "Overview" })
      );
      const list = found.filter((ep) => normId(ep.Id) !== normId(id) && ep.LocationType !== "Virtual");
      // Inzwischen läuft etwas anderes: verwerfen.
      if (this.itemId !== id || !list.length) return;
      this.current = item;
      this.list = list;
      const page = document.querySelector("#videoOsdPage:not(.hide)");
      if (page) this.mount(page);
    },

    code(ep) {
      const season = ep.ParentIndexNumber;
      const number = ep.IndexNumber;
      if (season === 0) return "Special";
      return [season != null && `S${season}`, number != null && `E${number}${ep.IndexNumberEnd ? `–${ep.IndexNumberEnd}` : ""}`].filter(Boolean).join(" · ");
    },

    image(ep, width) {
      const box = el("span", "skyfin-pn-image");
      const tag = ep.ImageTags && ep.ImageTags.Primary;
      let src = "";
      if (tag) src = imageUrl(ep.Id, "Primary", { tag, maxWidth: width });
      else if (ep.ParentThumbItemId) src = imageUrl(ep.ParentThumbItemId, "Thumb", { tag: ep.ParentThumbImageTag, maxWidth: width });
      if (src) {
        const img = el("img", "", { src, alt: "", loading: "lazy" });
        img.addEventListener("error", () => img.replaceWith(icon("tv")));
        box.appendChild(img);
      } else box.appendChild(icon("tv"));
      const data = ep.UserData || {};
      if (data.Played) {
        const done = el("i", "skyfin-pn-seen", { title: T("Gesehen") });
        done.appendChild(icon("check"));
        box.appendChild(done);
      } else if (data.PlayedPercentage > 0) {
        const bar = el("i", "skyfin-pn-progress");
        bar.style.width = `${Math.min(100, data.PlayedPercentage)}%`;
        box.appendChild(bar);
      }
      return box;
    },

    mount(page) {
      const controls = page.querySelector(".videoOsdBottom .osdControls");
      const buttons = page.querySelector(".videoOsdBottom .buttons");
      if (!controls || !buttons) return;
      const next = this.list[0];
      if (!this.card) {
        const label = T`Als Nächstes: ${[this.code(next), next.Name].filter(Boolean).join(" – ")}`;
        this.card = el("button", "skyfin-pn-card", { type: "button", title: T("Nächste Folgen anzeigen"), "aria-label": label });
        const text = el("span", "skyfin-pn-text");
        text.append(
          el("small", "", { text: T("Als Nächstes") }),
          el("b", "", { text: next.Name || this.code(next) }),
          el("span", "", { text: [this.code(next), formatDuration(next.RunTimeTicks)].filter(Boolean).join(" · ") })
        );
        this.card.append(this.image(next, 320), text);
        this.card.addEventListener("click", () => this.open());
        this.button = el("button", "skyfin-pn-button paper-icon-button-light autoSize", { type: "button", title: T("Nächste Folgen"), "aria-label": T("Nächste Folgen") });
        this.button.appendChild(el("span", "xlargePaperIconButton material-icons video_library", { "aria-hidden": "true" }));
        this.button.addEventListener("click", () => (this.panel ? this.close() : this.open()));
      }
      controls.appendChild(this.card);
      buttons.insertBefore(this.button, buttons.querySelector(".btnUserRating"));
      this.place();
    },

    entry(ep, first) {
      const row = el("button", `skyfin-pn-entry${first ? " is-first" : ""}`, { type: "button" });
      const text = el("span", "skyfin-pn-text");
      const position = (ep.UserData || {}).PlaybackPositionTicks || 0;
      const time = position > 0 && ep.RunTimeTicks ? TEXT.left(formatDuration(Math.max(ep.RunTimeTicks - position, 0))) : formatDuration(ep.RunTimeTicks);
      text.append(el("b", "", { text: ep.Name || this.code(ep) }), el("span", "", { text: [this.code(ep), time].filter(Boolean).join(" · ") }));
      if (first) {
        if (ep.Overview) text.appendChild(el("p", "", { text: ep.Overview }));
        const play = el("span", "skyfin-pn-play");
        play.append(icon("play_arrow"), document.createTextNode(T("Jetzt abspielen")));
        text.appendChild(play);
      }
      row.append(this.image(ep, first ? 640 : 260), text);
      row.addEventListener("click", () => this.play(ep));
      return row;
    },

    open() {
      if (this.panel || !this.list.length) return;
      const panel = el("aside", "skyfin-pn-panel", { role: "dialog", "aria-label": T("Nächste Folgen") });
      const head = el("div", "skyfin-pn-head");
      const title = el("div");
      title.append(el("h2", "", { text: T("Als Nächstes") }), el("p", "", { text: this.current.SeriesName || "" }));
      const close = el("button", "skyfin-pn-close", { type: "button", title: T("Schließen"), "aria-label": T("Schließen") });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      const body = el("div", "skyfin-pn-body");
      let season = this.current.ParentIndexNumber;
      this.list.slice(0, this.LIMIT).forEach((ep, index) => {
        const changed = ep.ParentIndexNumber !== season;
        season = ep.ParentIndexNumber;
        if (changed || index === 1) body.appendChild(el("h3", "", { text: changed ? ep.SeasonName || T`Staffel ${season}` : T("Danach") }));
        body.appendChild(this.entry(ep, index === 0));
      });
      panel.append(head, body);
      // Jellyfin hört im Player auf Tasten (Leertaste, Pfeile) und Klicks: im Fenster gelten sie nur hier.
      ["click", "dblclick", "pointerdown", "pointerup", "wheel"].forEach((type) => panel.addEventListener(type, (event) => event.stopPropagation()));
      this.onKey = (event) => {
        if (event.key === "Escape" || event.key === "Backspace") {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.close();
        } else if (panel.contains(event.target)) {
          event.stopImmediatePropagation();
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const all = Array.from(panel.querySelectorAll("button"));
          const target = all[all.indexOf(document.activeElement) + step];
          if (target) target.focus();
        }
      };
      window.addEventListener("keydown", this.onKey, true);
      document.body.appendChild(panel);
      this.panel = panel;
      document.documentElement.classList.add("skyfin-pn-open");
      // Einmal messen, damit das Hereinfahren vom Rand aus beginnt.
      void panel.offsetWidth;
      panel.classList.add("is-open");
      const first = panel.querySelector(".skyfin-pn-entry");
      if (first) first.focus({ preventScroll: true });
    },

    close() {
      if (!this.panel) return;
      const panel = this.panel;
      this.panel = null;
      window.removeEventListener("keydown", this.onKey, true);
      document.documentElement.classList.remove("skyfin-pn-open");
      panel.classList.remove("is-open");
      setTimeout(() => panel.remove(), 300);
    },

    play(ep) {
      const position = (ep.UserData || {}).PlaybackPositionTicks || 0;
      const next = document.querySelector("#videoOsdPage:not(.hide) .btnNextTrack:not(.hide):not([disabled])");
      const direct = next && ep === this.list[0] && !position;
      this.close();
      // Die direkt folgende Folge steht meist schon in Jellyfins Warteschlange.
      if (direct) next.click();
      else playItems([ep.Id], position);
    },
  };

  /**
   * Einschlaf-Timer: Knopf in der Bedienleiste des Players. Stoppt nach einer Zeit oder am Ende des Titels und fragt
   * eine Minute vorher nach. Gilt nur in diesem Tab und nur, bis er abgelaufen ist.
   */
  const SleepTimer = {
    MINUTES: [15, 30, 45, 60, 90],
    WARN: 60000,
    timer: 0,
    until: 0,
    /** Titel, nach dem Schluss sein soll. */
    endOf: "",
    button: null,
    menu: null,
    ask: null,

    watch() {
      if (this.timer || CONFIG.sleepTimer === false) return;
      // Abgelaufen, während gar nichts lief: Der nächste Film soll nicht sofort wieder enden.
      if (this.until <= Date.now()) this.until = 0;
      this.timer = setInterval(() => this.check(), 500);
      this.check();
    },

    /** Player geschlossen: aufräumen. Eine laufende Zeit bleibt, falls gleich der nächste Film startet. */
    leave() {
      clearInterval(this.timer);
      this.timer = 0;
      this.closeMenu();
      this.closeAsk();
      if (this.button) this.button.remove();
      this.button = null;
      this.endOf = "";
    },

    set(minutes) {
      this.endOf = "";
      this.until = minutes ? Date.now() + minutes * 60000 : 0;
      this.closeAsk();
      this.paint();
    },

    playing() {
      const page = document.querySelector("#videoOsdPage:not(.hide)");
      const mark = page && page.querySelector(".btnUserRating");
      return { page, id: (mark && mark.dataset.id) || "" };
    },

    check() {
      if (!playerElement()) return this.leave();
      const { page, id } = this.playing();
      if (page && (!this.button || !page.contains(this.button))) this.mount(page);
      if (this.endOf) {
        const media = document.querySelector(".videoPlayerContainer video");
        const left = media && Number.isFinite(media.duration) ? media.duration - media.currentTime : NaN;
        // Kurz vor Schluss anhalten, sonst startet Jellyfin die nächste Folge. Läuft schon eine andere, ebenfalls.
        if ((id && id !== this.endOf) || left < 1.2) this.stop();
      } else if (this.until) {
        const left = this.until - Date.now();
        if (left <= 0) this.stop();
        else if (left <= this.WARN) this.warn(Math.ceil(left / 1000));
      }
      this.paint();
    },

    stop() {
      this.until = 0;
      this.endOf = "";
      this.closeAsk();
      this.closeMenu();
      const manager = Playback.manager();
      if (manager && typeof manager.stop === "function") manager.stop();
      else document.querySelectorAll(".videoPlayerContainer video").forEach((video) => video.pause());
    },

    /** Was am Knopf steht: Restminuten, „Ende“ oder nichts. */
    label() {
      if (this.endOf) return T("Ende");
      return this.until ? String(Math.max(1, Math.ceil((this.until - Date.now()) / 60000))) : "";
    },

    paint() {
      if (!this.button) return;
      const text = this.label();
      const badge = this.button.querySelector("b");
      if (badge.textContent !== text) badge.textContent = text;
      badge.hidden = !text;
    },

    mount(page) {
      const buttons = page.querySelector(".videoOsdBottom .buttons");
      if (!buttons) return;
      if (!this.button) {
        this.button = el("button", "skyfin-sleep-button paper-icon-button-light autoSize", {
          type: "button",
          title: T("Einschlaf-Timer"),
          "aria-label": T("Einschlaf-Timer"),
          "aria-haspopup": "true",
        });
        this.button.append(el("span", "xlargePaperIconButton material-icons bedtime", { "aria-hidden": "true" }), el("b", "", { hidden: true }));
        this.button.addEventListener("click", () => (this.menu ? this.closeMenu() : this.openMenu()));
      }
      buttons.insertBefore(this.button, buttons.querySelector(".btnUserRating"));
    },

    /** Im Fenster gelten Tasten und Klicks nur hier, sonst hört Jellyfins Player mit. */
    guard(node, close) {
      ["click", "dblclick", "pointerdown", "pointerup", "wheel"].forEach((type) => node.addEventListener(type, (event) => event.stopPropagation()));
      const onKey = (event) => {
        if (event.key === "Escape" || event.key === "Backspace") {
          event.preventDefault();
          event.stopImmediatePropagation();
          close();
        } else if (node.contains(event.target)) {
          event.stopImmediatePropagation();
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const all = [...node.querySelectorAll("button")];
          const next = all[all.indexOf(document.activeElement) + step];
          if (next) next.focus();
        }
      };
      window.addEventListener("keydown", onKey, true);
      return () => window.removeEventListener("keydown", onKey, true);
    },

    openMenu() {
      PlayerNext.close();
      const menu = el("div", "skyfin-sleep-menu", { role: "menu", "aria-label": T("Einschlaf-Timer") });
      menu.appendChild(el("h2", "", { text: T("Einschlaf-Timer") }));
      const add = (text, active, run) => {
        const entry = el("button", active ? "is-active" : "", { type: "button", role: "menuitem", text });
        entry.addEventListener("click", () => {
          run();
          this.closeMenu();
          this.paint();
        });
        menu.appendChild(entry);
      };
      this.MINUTES.forEach((minutes) => add(T`In ${minutes} Minuten`, false, () => this.set(minutes)));
      const { id } = this.playing();
      if (id) {
        add(T("Am Ende dieses Titels"), this.endOf === id, () => {
          this.set(0);
          this.endOf = id;
        });
      }
      if (this.until || this.endOf) add(T("Timer ausschalten"), false, () => this.set(0));
      document.body.appendChild(menu);
      const box = this.button.getBoundingClientRect();
      menu.style.right = `${Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, window.innerWidth - box.right))}px`;
      menu.style.bottom = `${Math.round(window.innerHeight - box.top + 10)}px`;
      const free = this.guard(menu, () => this.closeMenu());
      const outside = (event) => !menu.contains(event.target) && !(this.button && this.button.contains(event.target)) && this.closeMenu();
      document.addEventListener("pointerdown", outside, true);
      this.menu = menu;
      this.freeMenu = () => {
        free();
        document.removeEventListener("pointerdown", outside, true);
      };
      menu.querySelector("button").focus({ preventScroll: true });
    },

    closeMenu() {
      if (!this.menu) return;
      this.freeMenu();
      this.menu.remove();
      this.menu = null;
    },

    warn(seconds) {
      if (!this.ask) {
        this.closeMenu();
        const ask = el("div", "skyfin-sleep-ask", { role: "alertdialog", "aria-label": T("Einschlaf-Timer") });
        const text = el("div");
        text.append(el("b", "", { text: T("Noch wach?") }), el("span", "skyfin-sleep-left"));
        const more = el("button", "is-primary", { type: "button", text: T("15 Minuten weiter") });
        more.addEventListener("click", () => this.set(15));
        const off = el("button", "", { type: "button", text: T("Timer ausschalten") });
        off.addEventListener("click", () => this.set(0));
        ask.append(icon("bedtime"), text, more, off);
        document.body.appendChild(ask);
        this.freeAsk = this.guard(ask, () => this.set(15));
        this.ask = ask;
        more.focus({ preventScroll: true });
      }
      this.ask.querySelector(".skyfin-sleep-left").textContent = T`Die Wiedergabe stoppt in ${seconds} Sekunden.`;
    },

    closeAsk() {
      if (!this.ask) return;
      this.freeAsk();
      this.ask.remove();
      this.ask = null;
    },
  };

  const blockForPlayback = () => {
    if (playerElement()) {
      sawPlayer = true;
      UpNext.bind();
      PlayerNext.watch();
      SleepTimer.watch();
      document.documentElement.classList.add("skyfin-playback");
      coverUntilPlaying();
      Home.deactivate();
      return true;
    }
    if (!document.documentElement.classList.contains("skyfin-playback")) return false;
    if (sawPlayer) {
      releasePlayback();
      return false;
    }
    playbackCover(true);
    Home.deactivate();
    return true;
  };

  /**
   * Jellyfins eigener Wiedergabe-Manager in diesem Tab. Der Weg über die Sitzung am Server reicht nicht: Alle Tabs
   * eines Browsers teilen sich dort eine Sitzung, und der Server schickt den Befehl an irgendeinen davon.
   */
  const Playback = {
    found: null,

    manager() {
      if (!this.found) {
        this.found = Bundle.find(
          (src) => src.includes(".getPlayerState=") && src.includes(".setActivePlayer=") && src.includes(".queueNext="),
          (mod) => Object.values(mod || {}).find((value) => value && typeof value.play === "function" && typeof value.getPlayerState === "function")
        );
      }
      return this.found;
    },

    /** Läuft gerade eine Fernbedienung (Chromecast, anderes Gerät)? Dann erscheint hier kein Player. */
    remote(manager) {
      const player = manager._currentPlayer;
      return Boolean(player && !player.isLocalPlayer);
    },
  };

  const sendSessionCommand = async (sessionId, name, args) => {
    const s = session();
    const response = await fetch(`${s.server}/Sessions/${sessionId}/Command`, {
      method: "POST",
      headers: { Authorization: authHeader(s), "Content-Type": "application/json" },
      body: JSON.stringify({ Name: name, Arguments: args }),
    });
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
  };

  /**
   * Jellyfins „Spurauswahl merken" überschreibt eine mitgegebene Ton-/Untertitelspur, sobald in
   * derselben Sitzung schon etwas lief. Deshalb nach dem Start prüfen und bei Bedarf nachstellen.
   */
  let trackRun = 0;
  const enforceTracks = async (sessionId, itemId, choice, manager) => {
    const wantAudio = choice.audioStreamIndex;
    const wantSub = choice.subtitleStreamIndex;
    if (wantAudio == null && wantSub == null) return;
    const run = ++trackRun;
    const s = session();
    try {
      for (let attempt = 0; attempt < 15; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (run !== trackRun) return;
        if (manager) {
          const player = manager._currentPlayer;
          const item = player && manager.currentItem(player);
          if (!item || normId(item.Id) !== normId(itemId)) continue;
          if (wantAudio != null && manager.getAudioStreamIndex(player) !== wantAudio) await manager.setAudioStreamIndex(wantAudio, player);
          const shown = manager.getSubtitleStreamIndex(player);
          if (wantSub != null && (shown == null ? -1 : shown) !== wantSub) await manager.setSubtitleStreamIndex(wantSub, player);
          return;
        }
        const sessions = await request("GET", "Sessions", { deviceId: s.deviceId });
        const own = Array.isArray(sessions) ? sessions[0] : null;
        const playing = own && own.NowPlayingItem;
        if (!playing || normId(playing.Id) !== normId(itemId) || !own.PlayState) continue;
        const state = own.PlayState;
        if (wantAudio != null && state.AudioStreamIndex !== wantAudio) {
          await sendSessionCommand(sessionId, "SetAudioStreamIndex", { Index: String(wantAudio) });
        }
        const haveSub = state.SubtitleStreamIndex == null ? -1 : state.SubtitleStreamIndex;
        if (wantSub != null && haveSub !== wantSub) {
          await sendSessionCommand(sessionId, "SetSubtitleStreamIndex", { Index: String(wantSub) });
        }
        return;
      }
    } catch (error) {
      console.warn("[Skyfin] Gewählte Spur konnte nicht nachgestellt werden", error);
    }
  };

  /** Startet die Wiedergabe und hält Skyfin unsichtbar, bis der Player wirklich da ist. */
  const playItems = async (ids, startTicks, choice) => {
    const s = session();
    if (!s || !ids.length) return;
    const list = ids.slice(0, 200);
    if (Remote.app) return Remote.play(list, startTicks, choice);
    const manager = Playback.manager();
    if (manager) {
      const remote = Playback.remote(manager);
      if (!remote) holdForPlayback();
      try {
        const started = manager.play({
          ids: list,
          serverId: s.serverId,
          startPositionTicks: startTicks || undefined,
          mediaSourceId: (choice && choice.mediaSourceId) || undefined,
          audioStreamIndex: choice && choice.audioStreamIndex != null ? choice.audioStreamIndex : undefined,
          subtitleStreamIndex: choice && choice.subtitleStreamIndex != null ? choice.subtitleStreamIndex : undefined,
        });
        if (choice && list.length === 1 && !remote) enforceTracks("", list[0], choice, manager);
        await started;
      } catch (error) {
        // Jellyfin meldet den Grund selbst; hier nur den Vorhang wieder öffnen.
        console.warn("[Skyfin] Wiedergabe nicht gestartet", error);
        if (!remote && !playerElement()) {
          clearTimeout(playbackReleaseTimer);
          releasePlayback();
          tick();
        }
      }
      return;
    }
    // Ohne Zugriff auf den Wiedergabe-Manager (geänderte Jellyfin-Version): Befehl über die Sitzung am Server.
    holdForPlayback();
    try {
      const sessions = await request("GET", "Sessions", { deviceId: s.deviceId });
      const own = Array.isArray(sessions) ? sessions[0] : null;
      if (!own) throw new Error("Keine Sitzung");
      await request("POST", `Sessions/${own.Id}/Playing`, {
        playCommand: "PlayNow",
        itemIds: list.join(","),
        startPositionTicks: startTicks || undefined,
        mediaSourceId: (choice && choice.mediaSourceId) || undefined,
        audioStreamIndex: choice && choice.audioStreamIndex != null ? choice.audioStreamIndex : undefined,
        subtitleStreamIndex: choice && choice.subtitleStreamIndex != null ? choice.subtitleStreamIndex : undefined,
      });
      if (choice && ids.length === 1) enforceTracks(own.Id, ids[0], choice);
    } catch (error) {
      console.warn("[Skyfin] Abspielen über Sitzung fehlgeschlagen", error);
      const q = new URLSearchParams();
      q.set("id", ids[0]);
      if (s.serverId) q.set("serverId", s.serverId);
      if (startTicks) q.set("startPositionTicks", String(Math.floor(startTicks)));
      location.hash = `#/video?${q}`;
    }
  };

  /**
   * Der Server beachtet Ton- und Untertitelspur nur zusammen mit der Datei-ID (mediaSourceId).
   * Ohne sie startet der Film mit der Standardspur, egal was gewählt wurde.
   */
  /**
   * Bevorzugte Tonsprache aus dem Jellyfin-Konto. Sie hat in Skyfin Vorrang vor der Standard-Markierung in der
   * Datei – sonst startet z. B. ein Film mit polnischer Standardspur polnisch, obwohl Deutsch gewünscht ist.
   */
  const AudioPref = {
    userId: "",
    lang: "",
    promise: null,

    load() {
      const s = session();
      if (!s) return Promise.resolve();
      if (this.promise && this.userId === s.userId) return this.promise;
      this.userId = s.userId;
      this.promise = Promise.resolve(window.ApiClient.getCurrentUser())
        .then((user) => {
          this.lang = (user && user.Configuration && user.Configuration.AudioLanguagePreference) || "";
        })
        .catch(() => {
          this.promise = null;
        });
      return this.promise;
    },

    /** Index der Tonspur, die starten soll: die erste in der Wunschsprache (Standardspur zuerst), sonst die Standardspur. */
    index(source) {
      const audio = ((source && source.MediaStreams) || []).filter((x) => x.Type === "Audio");
      if (!audio.length) return undefined;
      const fallback = source.DefaultAudioStreamIndex ?? (audio.find((x) => x.IsDefault) || audio[0]).Index;
      if (!this.lang) return fallback;
      const wanted = languageName(this.lang).toLowerCase();
      const match = audio.filter((x) => x.Language && languageName(x.Language).toLowerCase() === wanted);
      if (!match.length) return fallback;
      return (match.find((x) => x.Index === fallback) || match.find((x) => x.IsDefault) || match[0]).Index;
    },
  };

  const playChoice = (item) => {
    const sources = (item.MediaSources || []).filter((x) => x && x.Id);
    let choice = item.__play ? { ...item.__play } : {};
    const source = sources.find((x) => x.Id === choice.mediaSourceId) || sources[0];
    // Ohne eigene Wahl: Wunschsprache, wenn sie von der Standardspur der Datei abweicht.
    if (source && choice.audioStreamIndex == null) {
      const wanted = AudioPref.index(source);
      const fileDefault = source.DefaultAudioStreamIndex;
      if (wanted != null && wanted !== fileDefault) choice.audioStreamIndex = wanted;
    }
    if (choice.audioStreamIndex == null && choice.subtitleStreamIndex == null && !choice.mediaSourceId) return undefined;
    if (!choice.mediaSourceId && source) choice.mediaSourceId = source.Id;
    return choice;
  };

  const playItem = async (item, fromStart) => {
    HeroTrailer.stop();
    // Karten aus Reihen kennen die Tonspuren nicht: kurz nachladen, damit die Wunschsprache greift.
    if (PLAYABLE.has(item.Type) && !item.MediaSources && !item.__play && item.Type !== "TvChannel" && item.Type !== "Program") {
      const s = session();
      await AudioPref.load();
      if (s && AudioPref.lang) item = (await API.item(s.userId, item.Id).catch(() => null)) || item;
    }
    return playItems([item.Id], fromStart ? 0 : item.UserData && item.UserData.PlaybackPositionTicks, playChoice(item));
  };

  const toggleFavorite = async (item, button) => {
    const s = session();
    const next = !(item.UserData && item.UserData.IsFavorite);
    try {
      await API.setFavorite(s.userId, item.Id, next);
      item.UserData = { ...(item.UserData || {}), IsFavorite: next };
      button.classList.toggle("is-active", next);
    } catch (error) {
      console.warn("[Skyfin] Favorit konnte nicht gesetzt werden", error);
    }
  };

  const togglePlayed = async (item, button) => {
    const s = session();
    const next = !(item.UserData && item.UserData.Played);
    try {
      await API.setPlayed(s.userId, item.Id, next);
      item.UserData = { ...(item.UserData || {}), Played: next, PlaybackPositionTicks: 0, PlayedPercentage: next ? 100 : 0 };
      button.classList.toggle("is-active", next);
      const label = button.querySelector(".skyfin-xbtn-label");
      if (label) label.textContent = next ? TEXT.markUnplayed : TEXT.markPlayed;
    } catch (error) {
      console.warn("[Skyfin] Gesehen-Status konnte nicht gesetzt werden", error);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Dynamische Hintergrundfarben                                        */
  /* ------------------------------------------------------------------ */

  const Palette = {
    cache: new Map(),

    rgba: (c, alpha) => (c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})` : "rgba(0, 0, 0, 0)"),

    isCool: (c) => c[2] > c[0] && c[2] + c[1] > c[0] * 1.5,

    /** Vereinfachte Android-Palette: Pixel nach Sättigung/Helligkeit gruppieren, dominanten Farbton mitteln. */
    analyse(img) {
      const w = 48;
      const h = 27;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const groups = { vibrant: [], darkVibrant: [], lightVibrant: [], muted: [], darkMuted: [] };
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b) / 255;
        const min = Math.min(r, g, b) / 255;
        const l = (max + min) / 2;
        if (l < 0.05 || l > 0.95) continue;
        const d = max - min;
        const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        let hue = 0;
        if (d) {
          const rn = r / 255;
          const gn = g / 255;
          const bn = b / 255;
          if (max === rn) hue = ((gn - bn) / d) % 6;
          else if (max === gn) hue = (bn - rn) / d + 2;
          else hue = (rn - gn) / d + 4;
          hue = (hue * 60 + 360) % 360;
        }
        const px = [r, g, b, Math.floor(hue / 30)];
        if (s >= 0.35) {
          if (l < 0.3) groups.darkVibrant.push(px);
          else if (l > 0.7) groups.lightVibrant.push(px);
          else groups.vibrant.push(px);
        } else if (l < 0.3) {
          groups.darkMuted.push(px);
        } else if (l <= 0.7) {
          groups.muted.push(px);
        }
      }
      const minCount = w * h * 0.01;
      const pick = (list) => {
        if (list.length < minCount) return null;
        const buckets = new Map();
        list.forEach((px) => {
          const bucket = buckets.get(px[3]) || [];
          bucket.push(px);
          buckets.set(px[3], bucket);
        });
        const best = Array.from(buckets.values()).sort((a, b) => b.length - a.length)[0];
        const sum = best.reduce((acc, px) => [acc[0] + px[0], acc[1] + px[1], acc[2] + px[2]], [0, 0, 0]);
        return sum.map((v) => Math.round(v / best.length));
      };
      const vibrant = pick(groups.vibrant);
      const darkVibrant = pick(groups.darkVibrant);
      const lightVibrant = pick(groups.lightVibrant);
      const muted = pick(groups.muted);
      const darkMuted = pick(groups.darkMuted);
      const secondary =
        vibrant && this.isCool(vibrant) ? vibrant : muted && this.isCool(muted) ? muted : vibrant || muted;
      return {
        primary: this.rgba(darkVibrant || darkMuted, 0.4),
        secondary: this.rgba(secondary, 0.4),
        tertiary: this.rgba(vibrant || lightVibrant, 0.35),
      };
    },

    load(url) {
      if (!url) return Promise.resolve(null);
      if (this.cache.has(url)) return this.cache.get(url);
      const promise = new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => {
          try {
            resolve(this.analyse(img));
          } catch (error) {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
      this.cache.set(url, promise);
      if (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value);
      return promise;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Header (Slider + Hover-Header)                                      */
  /* ------------------------------------------------------------------ */

  /** Logohöhe in dp bei gleicher Fläche: breite Logos werden flacher, hohe Logos schmaler. */
  const logoHeight = (width, height) => {
    if (!width || !height) return 75;
    const ratio = width / height;
    let h = Math.sqrt(38000 / ratio);
    h = Math.min(150, Math.max(64, h));
    if (h * ratio > 500) h = 500 / ratio;
    return Math.round(h * 10) / 10;
  };

  const shuffle = (list) => {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  /** Titel/Logo, Untertitel, Infozeile und Beschreibung eines Headers (Startseite, Bibliothek). */
  /** Wie viele Tage etwas als „neu“ gilt (Einstellung, Standard 14). */
  const newDays = () => Math.min(90, Math.max(1, Number(CONFIG.newBadgeDays) || 14));
  const isNewItem = (item) => {
    const data = item.UserData || {};
    if (data.Played || data.PlaybackPositionTicks > 0 || !item.DateCreated) return false;
    return Date.now() - Date.parse(item.DateCreated) < newDays() * 864e5;
  };

  /** Kleine Überschrift über dem Titel im Banner-Layout. */
  const bannerLabel = (item) => {
    const data = item.UserData || {};
    if (data.PlaybackPositionTicks > 0) return TEXT.continueWatching;
    if (isNewItem(item)) return T("Neu hinzugefügt");
    return { Movie: TEXT.movie, Series: TEXT.series, Episode: T("Folge"), BoxSet: T("Sammlung") }[item.Type] || "";
  };

  const fillHeaderInfo = (root, item) => {
    const isEpisode = item.Type === "Episode";
    const name = isEpisode ? item.SeriesName || item.Name : item.Name;

    const title = root.querySelector(".skyfin-header-title");
    title.href = isEpisode && item.SeriesId ? detailsHref({ Id: item.SeriesId }) : detailsHref(item);
    title.innerHTML = "";
    const heading = el("h1", "skyfin-header-name", { text: name || "" });
    const logo = CONFIG.showLogos ? logoOf(item) : "";
    if (logo) {
      const img = el("img", "skyfin-header-logo", { alt: name || "", src: logo });
      img.addEventListener("error", () => img.replaceWith(heading));
      const fit = () => img.style.setProperty("--skyfin-logo-h", logoHeight(img.naturalWidth, img.naturalHeight));
      if (img.complete && img.naturalWidth) fit();
      else img.addEventListener("load", fit, { once: true });
      title.appendChild(img);
    } else {
      title.appendChild(heading);
    }

    const sub = root.querySelector(".skyfin-header-sub");
    sub.textContent = isEpisode ? item.Name || "" : "";
    sub.hidden = !isEpisode;

    const quick = root.querySelector(".skyfin-quick");
    quick.replaceChildren(...quickDetails(item));
    // Fehlt noch etwas, erscheint die Infozeile erst vollständig statt nach und nach – höchstens eine Sekunde später.
    const pending = [TechBadges.apply(quick, item), ExternalRatings.apply(quick, item)].filter(Boolean);
    const turn = (quick._turn = (quick._turn || 0) + 1);
    quick.classList.toggle("is-waiting", pending.length > 0);
    if (pending.length) {
      const reveal = () => quick._turn === turn && quick.classList.remove("is-waiting");
      Promise.all(pending).then(reveal, reveal);
      setTimeout(reveal, 1000);
    }

    const overview = root.querySelector(".skyfin-header-overview");
    overview.textContent = item.Overview || "";
    overview.classList.toggle("is-two-lines", isEpisode);
  };

  /** Selbst gezeichnete Symbole der Wertungen: rote Tomate (ab 60 %), grüner Klecks (darunter), M im Kreis. */
  const RATING_ICONS = {
    fresh:
      '<circle cx="12" cy="13.6" r="9.2" fill="#f93208"/><path d="M5.6 11.2a7 7 0 0 1 3-3.6" stroke="#fff" stroke-opacity=".45" stroke-width="1.6" stroke-linecap="round" fill="none"/><path d="M12 6.9c-1.9 2-4.300 1.900-5.900.8 1.500-.3 2.400-1.200 3.500-2 -1-.3-1.900-.2-2.900.2 1.200-1.700 3-1.900 4.600-1.200L12.200 1.600l1.700.6-.9 2.500c1.700-.6 3.500-.1 4.500 1.600-1-.4-1.900-.4-2.900 0 1.100.7 2 1.500 3.500 1.700-1.700 1.200-4.300 1-6.100-1.100z" fill="#12a35a"/>',
    rotten:
      '<path d="M12 2.600l2 4 3.700-2.500-.3 4.500 4.700.1-3.200 3.300 3.500 2.900-4.400 1 1.200 4.300-4.100-1.500L13 22.400l-2.700-3.500-3.700 2.400.2-4.400-4.600-.4 3.300-3.200-3.400-3 4.500-.9-1-4.300 4.200 1.600z" fill="#6cb52d"/><circle cx="9.600" cy="11.400" r="1.500" fill="#fff" fill-opacity=".5"/>',
    meta: '<circle cx="12" cy="12" r="10.600" fill="#ffcc33"/><circle cx="12" cy="12" r="9" fill="#111"/><path d="M7.400 16.300V8h2.100l2.500 4.200L14.500 8h2.100v8.300h-2.100v-4.700L12 15.600l-2.500-4v4.700z" fill="#fff"/>',
  };
  const ratingIcon = (kind) => {
    const node = el("span", "skyfin-rating-icon", { "aria-hidden": "true" });
    node.innerHTML = `<svg viewBox="0 0 24 24">${RATING_ICONS[kind]}</svg>`;
    return node;
  };

  /** Wertungen von IMDb, Rotten Tomatoes und Metacritic. Der Server holt sie aus Jellyfins Daten oder von OMDb, hier kommen nur die Zahlen an. */
  const ExternalRatings = {
    cache: new Map(),
    /** Fertige Antworten nach Titel. Liegen auch im Browser, damit sie beim nächsten Besuch ohne Abfrage da sind. */
    ready: new Map(),
    STORE: "skyfin_ratings",
    MAX_AGE: 7 * 864e5,
    warned: false,
    timer: 0,
    saveTimer: 0,

    restore() {
      this.restored = true;
      try {
        const now = Date.now();
        Object.entries(JSON.parse(localStorage.getItem(this.STORE) || "{}")).forEach(([id, entry]) => {
          if (entry && now - entry.t < this.MAX_AGE && this.list(entry.d).length) this.ready.set(id, entry);
        });
      } catch (error) {
        /* unlesbar: dann eben neu abfragen */
      }
    },

    remember(id, data) {
      this.ready.set(id, { t: Date.now(), d: data });
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(this.STORE, JSON.stringify(Object.fromEntries([...this.ready].slice(-1500))));
        } catch (error) {
          /* Speicher voll oder gesperrt: gilt dann nur für diese Sitzung */
        }
      }, 1500);
    },

    /** Schon bekannte Antwort, sonst undefined. */
    known(item) {
      if (!this.restored) this.restore();
      const entry = item && this.ready.get(item.Id);
      return entry && entry.d;
    },

    supports(item) {
      return Boolean(CONFIG.externalRatings && item && item.Id && ["Movie", "Series", "Episode"].includes(item.Type) && !String(item.Id).startsWith("tmdb-"));
    },

    load(item) {
      if (!this.supports(item)) return Promise.resolve(null);
      const known = this.known(item);
      if (known) return Promise.resolve(known);
      if (this.cache.has(item.Id)) return this.cache.get(item.Id);
      const s = session();
      if (!s) return Promise.resolve(null);
      const promise = (async () => {
        let ids = item.ProviderIds;
        if (!ids) ids = (itemsOf(await API.items(s.userId, { Ids: item.Id, Fields: "ProviderIds", EnableImages: false, EnableUserData: false }))[0] || {}).ProviderIds;
        const imdb = String((ids && ids.Imdb) || "").trim();
        if (!/^tt\d{3,10}$/.test(imdb)) return null;
        const data = await getJson("Skyfin/ratings", { imdb });
        if (data && data.error) {
          if (!this.warned) console.warn("[Skyfin] Wertungen von OMDb nicht abrufbar, Status", data.error);
          this.warned = true;
          // Schlüssel abgelehnt oder Tageskontingent aufgebraucht: diesen Titel bis zum nächsten Laden nicht noch einmal fragen.
          if (data.error !== 401) this.cache.delete(item.Id);
          return null;
        }
        // Ohne Zahlen nichts merken: Sie können später auf dem Server dazukommen.
        if (this.list(data).length) this.remember(item.Id, data);
        return data;
      })().catch((error) => {
        console.info("[Skyfin] Wertungen nicht abrufbar", error);
        this.cache.delete(item.Id);
        return null;
      });
      this.cache.set(item.Id, promise);
      return promise;
    },

    /** [Art, Kürzel, Text, Erklärung] je vorhandener Wertung. */
    list(data) {
      if (!data) return [];
      const out = [];
      if (data.imdb > 0) {
        const votes = data.votes ? T` aus ${Number(data.votes).toLocaleString(Lang.locale())} Stimmen` : "";
        const value = data.imdb.toLocaleString(Lang.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        out.push(["imdb", "IMDb", value, T`IMDb: ${value} von 10${votes}`]);
      }
      if (typeof data.tomatoes === "number") out.push([data.tomatoes >= 60 ? "fresh" : "rotten", "Rotten Tomatoes", `${Math.round(data.tomatoes)} %`, T`Rotten Tomatoes: ${Math.round(data.tomatoes)} % positive Kritiken`]);
      if (data.metacritic > 0) out.push(["meta", "Metacritic", String(Math.round(data.metacritic)), T`Metacritic: ${Math.round(data.metacritic)} von 100`]);
      return out;
    },

    node(data, cls) {
      const list = this.list(data);
      if (!list.length) return null;
      const box = el("span", `skyfin-ratings${cls ? ` ${cls}` : ""}`);
      list.forEach(([kind, short, value, title]) => {
        const part = el("span", "skyfin-rating", { "data-kind": kind, title });
        if (kind === "imdb") part.append(el("b", "", { text: short }), document.createTextNode(value));
        else if (kind === "meta") {
          // Punktzahl im farbigen Feld, wie man es von Metacritic kennt: grün ab 61, gelb ab 40, sonst rot.
          const score = Number(value);
          part.append(ratingIcon(kind), el("i", "", { text: value, "data-level": score >= 61 ? "good" : score >= 40 ? "mixed" : "bad" }));
        } else part.append(ratingIcon(kind), document.createTextNode(value));
        box.appendChild(part);
      });
      return box;
    },

    place(quick, item, data) {
      if (quick.dataset.ratingId !== item.Id || quick.querySelector(".skyfin-ratings")) return;
      const node = this.node(data);
      if (!node) return;
      // Jellyfins Kritikerwert stammt ebenfalls von Rotten Tomatoes: nicht doppelt zeigen.
      const critic = quick.querySelector(".skyfin-quick-critic");
      if (critic && typeof data.tomatoes === "number") critic.remove();
      quick.insertBefore(node, quick.querySelector(".skyfin-tech"));
    },

    /**
     * Bekannte Wertungen sofort einsetzen. Sonst kurz warten und dann fragen: Beim Überfliegen der Karten wäre das
     * Tageskontingent schnell weg. Liefert ein Versprechen, solange noch etwas aussteht.
     */
    apply(quick, item) {
      clearTimeout(this.timer);
      quick.dataset.ratingId = item.Id || "";
      if (!this.supports(item) || item.Type === "Episode") return null;
      const known = this.known(item);
      if (known) {
        this.place(quick, item, known);
        return null;
      }
      return new Promise((resolve) => {
        this.timer = setTimeout(
          () => this.load(item).then((data) => resolve(this.place(quick, item, data))),
          this.cache.has(item.Id) || Hero.slides.includes(item) ? 0 : 250
        );
      });
    },
  };

  /** Technik-Abzeichen im Kopfbereich: Auflösung, HDR, Tonformat, Sprachen, Untertitel. Wird je Titel einmal nachgeladen. */
  const TechBadges = {
    cache: new Map(),
    ready: new Map(),
    LANG: { ger: "DE", deu: "DE", de: "DE", eng: "EN", en: "EN", fre: "FR", fra: "FR", spa: "ES", ita: "IT", jpn: "JA", kor: "KO", tur: "TR", rus: "RU", pol: "PL", nld: "NL", dut: "NL" },

    supports(item) {
      return Boolean(CONFIG.showTechBadges && item && item.Id && ["Movie", "Episode", "Series"].includes(item.Type));
    },

    lang(stream) {
      const code = String(stream.Language || "").toLowerCase();
      if (!code || code === "und") return "";
      return this.LANG[code] || code.toUpperCase();
    },

    langs(streams) {
      const list = [];
      streams.forEach((s) => {
        const code = this.lang(s);
        if (code && !list.includes(code)) list.push(code);
      });
      return list;
    },

    short(list) {
      return list.length > 3 ? `${list.slice(0, 3).join(" ")} +${list.length - 3}` : list.join(" ");
    },

    channels(stream) {
      const n = stream.Channels || 0;
      if (n >= 8) return "7.1";
      if (n >= 6) return "5.1";
      return "";
    },

    /** Liste aus [Art, Text, Erklärung]. */
    build(source) {
      const streams = (source && source.MediaStreams) || [];
      const out = [];
      const video = streams.find((s) => s.Type === "Video");
      if (video) {
        // Unter 720p sagt die Zeilenzahl wenig (z. B. "308p" bei Breitbild) – dort steht schlicht "SD".
        const exact = Detail.resolution(video.Width, video.Height, video.IsInterlaced);
        const res = /^(8K|4K|1440|1080|720)/.test(exact) ? exact : exact ? "SD" : "";
        if (res) out.push(["res", res, `${video.Width}×${video.Height}`]);
        const hdr = Detail.hdr(video);
        if (hdr) out.push(["hdr", hdr, T("Erweiterter Farb- und Helligkeitsumfang")]);
      }
      const audio = streams.filter((s) => s.Type === "Audio");
      if (audio.length) {
        const best = audio.slice().sort((a, b) => (b.Channels || 0) - (a.Channels || 0))[0];
        const atmos = audio.some((s) => /atmos/i.test(`${s.Profile || ""} ${s.DisplayTitle || ""} ${s.Title || ""}`));
        const dtsx = audio.some((s) => /dts[:-]?x/i.test(`${s.Profile || ""} ${s.DisplayTitle || ""}`));
        const label = [atmos ? "Atmos" : dtsx ? "DTS:X" : "", this.channels(best)].filter(Boolean).join(" ");
        if (label) out.push(["sound", label, audio.map((s) => s.DisplayTitle).filter(Boolean).join("\n")]);
        const langs = this.langs(audio);
        if (langs.length) out.push(["audio", this.short(langs), T`Tonspuren: ${langs.join(", ")}`]);
      }
      const subs = streams.filter((s) => s.Type === "Subtitle");
      if (subs.length) {
        const langs = this.langs(subs);
        out.push(["subtitle", langs.length ? this.short(langs) : String(subs.length), T`Untertitel: ${langs.length ? langs.join(", ") : subs.length}`]);
      }
      return out;
    },

    load(item) {
      if (this.cache.has(item.Id)) return this.cache.get(item.Id);
      const s = session();
      if (!s) return Promise.resolve([]);
      const base = { Fields: "MediaSources", Limit: 1, EnableImages: false, EnableUserData: false, EnableTotalRecordCount: false };
      // Serien haben selbst keine Datei: Die erste Folge steht stellvertretend für die Serie.
      const query =
        item.Type === "Series"
          ? { ...base, ParentId: item.Id, IncludeItemTypes: "Episode", Recursive: true, SortBy: "ParentIndexNumber,IndexNumber" }
          : { ...base, Ids: item.Id };
      const promise = API.items(s.userId, query)
        .then((data) => {
          const found = itemsOf(data)[0];
          const badges = this.build(found && found.MediaSources && found.MediaSources[0]);
          this.ready.set(item.Id, badges);
          return badges;
        })
        .catch(() => {
          this.cache.delete(item.Id);
          return [];
        });
      if (this.cache.size > 400) {
        this.cache.clear();
        this.ready.clear();
      }
      this.cache.set(item.Id, promise);
      return promise;
    },

    apply(quick, item) {
      quick.dataset.techId = item && item.Id ? item.Id : "";
      if (!this.supports(item)) return null;
      const place = (badges) => {
        if (!badges.length || quick.dataset.techId !== item.Id || quick.querySelector(".skyfin-tech")) return;
        const box = el("span", "skyfin-tech");
        badges.forEach(([kind, text, title]) => box.appendChild(el("span", "skyfin-tech-badge", { "data-kind": kind, text, title: title || "" })));
        quick.appendChild(box);
      };
      if (this.ready.has(item.Id)) return place(this.ready.get(item.Id)) || null;
      return this.load(item).then(place);
    },
  };

  const Hero = {
    root: null,
    bg: null,
    slides: [],
    index: 0,
    timer: 0,
    resumeTimer: 0,
    hoverItem: null,
    shownId: "",
    bgSlot: 0,
    paused: false,

    buildBackground() {
      const bg = el("div", "skyfin-bg", { "aria-hidden": "true" });
      bg.innerHTML = `
        <div class="skyfin-bg-colors"></div>
        <div class="skyfin-bg-image"><div class="skyfin-bg-slot"><img class="skyfin-bg-img" alt=""></div><div class="skyfin-bg-slot"><img class="skyfin-bg-img" alt=""></div></div>
        <div class="skyfin-bg-scrim"></div>`;
      this.bg = bg;
      return bg;
    },

    build() {
      const root = el("section", "skyfin-header", { "aria-roledescription": "carousel" });
      root.innerHTML = `
        <div class="skyfin-banner-media" aria-hidden="true"><div class="skyfin-bg-slot"><img class="skyfin-bg-img" alt=""></div><div class="skyfin-bg-slot"><img class="skyfin-bg-img" alt=""></div></div>
        <div class="skyfin-banner-scrim" aria-hidden="true"></div>
        <div class="skyfin-header-content">
          <div class="skyfin-header-eyebrow"></div>
          <a class="skyfin-header-title"></a>
          <div class="skyfin-header-details">
            <div class="skyfin-header-sub"></div>
            <div class="skyfin-quick"></div>
            <p class="skyfin-header-overview"></p>
          </div>
        </div>
        <div class="skyfin-header-bar">
          <div class="skyfin-header-actions"></div>
          <div class="skyfin-header-nav">
            <button type="button" class="skyfin-header-arrow" data-dir="-1" title="${TEXT.prev}"></button>
            <div class="skyfin-header-dots"></div>
            <button type="button" class="skyfin-header-arrow" data-dir="1" title="${TEXT.next}"></button>
          </div>
        </div>`;
      root.querySelector('[data-dir="-1"]').appendChild(icon("chevron_left"));
      root.querySelector('[data-dir="1"]').appendChild(icon("chevron_right"));
      root.querySelectorAll(".skyfin-header-arrow").forEach((button) =>
        button.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.go(this.index + Number(button.dataset.dir), true);
        })
      );
      root.addEventListener("mouseenter", () => {
        this.setPaused(true);
        HeroTrailer.enter();
      });
      root.addEventListener("mouseleave", () => {
        this.setPaused(false);
        HeroTrailer.leave();
        if (!this.hoverItem) this.restartTimer();
      });

      let touchX = 0;
      root.addEventListener("touchstart", (e) => (touchX = e.changedTouches[0].screenX), { passive: true });
      root.addEventListener(
        "touchend",
        (e) => {
          const diff = e.changedTouches[0].screenX - touchX;
          if (Math.abs(diff) > 50) this.go(this.index + (diff > 0 ? -1 : 1), true);
        },
        { passive: true }
      );
      this.root = root;
      return root;
    },

    rebuildDots() {
      const dots = this.root.querySelector(".skyfin-header-dots");
      dots.innerHTML = "";
      this.slides.forEach((_, i) => {
        const dot = el("button", "skyfin-header-dot", { type: "button", "aria-label": T`Slide ${i + 1}` });
        dot.appendChild(el("span"));
        dot.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.go(i, true);
        });
        dots.appendChild(dot);
      });
      this.root.classList.toggle("has-slides", this.slides.length > 1);
    },

    slideLimit() {
      const count = Math.floor(Number(CONFIG.sliderItemCount));
      return Math.max(1, count || 5);
    },

    setSlides(items) {
      this.slides = items.filter((item) => item && item.Id).slice(0, this.slideLimit());
      this.index = 0;
      this.shownId = "";
      this.rebuildDots();
      if (this.slides.length) this.go(0, false);
    },

    /** Ein Titel, der noch nicht in der Reihe liegt und nicht das erste Bild ist. */
    takeNextItem() {
      const seen = new Set(this.slides.map((item) => item.Id));
      const currentId = this.slides[this.index] && this.slides[this.index].Id;
      const firstId = this.slides[0] && this.slides[0].Id;
      const pool = []
        .concat(Home.upcoming || [], Home.slidePool || [])
        .filter((item) => item && !seen.has(item.Id) && item.Id !== currentId);
      const pick = pool.find((item) => item.Id !== firstId) || pool[0];
      if (!pick) return null;
      if (Home.upcoming) Home.upcoming = Home.upcoming.filter((item) => item.Id !== pick.Id);
      return pick;
    },

    go(index, manual) {
      if (!this.slides.length) return;
      if (index >= this.slides.length) {
        if (Home.nextSlides()) return;
        const extra = this.takeNextItem();
        if (extra) {
          this.slides[0] = extra;
          this.rebuildDots();
          index = 0;
        } else if (Home.slideUserId && !this.loadingMore) {
          this.loadingMore = true;
          Home.fetchPool(Home.slideUserId)
            .then((items) => {
              if (items && items.length) Home.slidePool = items;
              if (!Home.nextSlides()) {
                const again = this.takeNextItem();
                if (again) {
                  this.slides[0] = again;
                  this.rebuildDots();
                  this.go(0, manual);
                }
              }
            })
            .finally(() => {
              this.loadingMore = false;
            });
          return;
        } else {
          return;
        }
      } else if (index < 0) {
        index = this.slides.length - 1;
      }
      this.index = index;
      this.shownId = "";
      this.hoverItem = null;
      this.show(this.slides[this.index], "slider");
      if (this.index >= this.slides.length - 2) Home.prefetchDeck();
      this.root
        .querySelectorAll(".skyfin-header-dot")
        .forEach((dot, i) => dot.classList.toggle("is-active", i === this.index));
      this.restartTimer();
      if (manual) this.preload(this.index + 1);
    },

    preload(index) {
      if (!this.slides.length) return;
      const nextDeck = index >= this.slides.length && Home.nextDeck && Home.nextDeck[0];
      const item = nextDeck || this.slides[(index + this.slides.length) % this.slides.length];
      if (TechBadges.supports(item)) TechBadges.load(item);
      if (item.Type !== "Episode") ExternalRatings.load(item);
      const url = backdropOf(item);
      if (url) new Image().src = url;
      Palette.load(backdropOf(item, 160));
      const logo = logoOf(item);
      if (logo) new Image().src = logo;
    },

    restartTimer() {
      clearInterval(this.timer);
      const active = this.root.querySelector(".skyfin-header-dot.is-active span");
      this.root.querySelectorAll(".skyfin-header-dot span").forEach((bar) => (bar.style.animation = "none"));
      if (!CONFIG.sliderEnabled || this.slides.length < 2 || this.hoverItem) {
        this.root.classList.add("is-static");
        return;
      }
      this.root.classList.remove("is-static");
      if (active && !Remote.tv) {
        void active.offsetWidth;
        active.style.animation = `skyfin-progress ${CONFIG.sliderIntervalSeconds}s linear forwards`;
      }
      this.timer = setInterval(() => {
        if (this.paused || this.hoverItem || !Home.active || Trailers.node || HeroTrailer.playing || HeroTrailer.wrap) return;
        this.go(this.index + 1, false);
      }, CONFIG.sliderIntervalSeconds * 1000);
      this.preload(this.index + 1);
    },

    setPaused(paused) {
      this.paused = paused;
      this.root.classList.toggle("is-paused", paused);
    },

    /** Wird von den Karten aufgerufen (Hover/Fokus). */
    hover(item) {
      clearTimeout(this.hoverTimer);
      if (!this.root || !CONFIG.hoverHeaderEnabled || !item || item.__kind === "genre") return;
      if (!Remote.tv) return this.hoverNow(item);
      // Beim Durchblättern mit der Fernbedienung wechselt das große Bild erst, wenn man stehen bleibt.
      clearInterval(this.timer);
      this.hoverTimer = setTimeout(() => Home.active && this.hoverNow(item), 500);
    },

    hoverNow(item) {
      clearTimeout(this.resumeTimer);
      this.hoverItem = item;
      clearInterval(this.timer);
      this.root.classList.add("is-static");
      this.show(item, "hover");
    },

    leave() {
      clearTimeout(this.hoverTimer);
      if (this.root && Remote.tv && !this.hoverItem && Home.active) this.restartTimer();
      if (!this.root || !this.hoverItem) return;
      clearTimeout(this.resumeTimer);
      // Kurze Gnadenfrist, damit der Wechsel zwischen zwei Karten nicht zum Slider zurückspringt.
      this.resumeTimer = setTimeout(() => {
        if (this.slides.length && Home.active) this.go(this.index, false);
        else this.hoverItem = null;
      }, Math.max(0.35, CONFIG.hoverResumeSeconds) * 1000);
    },

    showBackdrop(item) {
      const banner = CONFIG.homeLayout === "Banner" && this.root ? this.root.querySelector(".skyfin-banner-media") : null;
      if (banner) this.swapImage(banner, item);
      if (!this.bg || CONFIG.backdropStyle === "None") return;
      this.swapImage(this.bg, item);
      this.applyPalette(item);
    },

    /** Überblendet zwischen den zwei Bildebenen eines Behälters; der Zoom startet bei jeder Einblendung neu. */
    swapImage(box, item) {
      const url = backdropOf(item);
      const slots = box.querySelectorAll(".skyfin-bg-slot");
      const current = Number(box.dataset.slot || 0);
      const nextSlot = slots[1 - current];
      const prevSlot = slots[current];
      const nextImg = nextSlot.querySelector(".skyfin-bg-img");
      const prevImg = prevSlot.querySelector(".skyfin-bg-img");
      if (url) {
        let opened = false;
        const reveal = () => {
          if (opened || this.shownId !== item.Id) return;
          opened = true;
          // Zoom neu starten, solange die Ebene noch unsichtbar ist. Danach nur die Ebene überblenden.
          if (!Remote.tv) {
            nextImg.classList.remove("is-zooming");
            void nextImg.offsetWidth;
            nextImg.classList.add("is-zooming");
          }
          nextSlot.classList.add("is-visible");
          if (prevSlot !== nextSlot && prevSlot.classList.contains("is-visible")) {
            prevSlot.classList.remove("is-visible");
            clearTimeout(box._leaveTimer);
            box._leaveTimer = setTimeout(() => prevImg.classList.remove("is-zooming"), 900);
          }
          box.dataset.slot = String(1 - current);
        };
        nextImg.onload = reveal;
        if (nextImg.getAttribute("src") !== url) nextImg.src = url;
        if (nextImg.complete && nextImg.naturalWidth) reveal();
      } else {
        slots.forEach((slot) => slot.classList.remove("is-visible"));
      }
    },

    applyPalette(item) {
      if (CONFIG.backdropStyle !== "DynamicColor") return;
      Palette.load(backdropOf(item, 160)).then((colors) => {
        if (this.shownId !== item.Id || !this.bg) return;
        const style = this.bg.firstElementChild.style;
        style.setProperty("--skyfin-c1", colors ? colors.primary : "rgba(0, 0, 0, 0)");
        style.setProperty("--skyfin-c2", colors ? colors.secondary : "rgba(0, 0, 0, 0)");
        style.setProperty("--skyfin-c3", colors ? colors.tertiary : "rgba(0, 0, 0, 0)");
      });
    },

    clearBackdrop() {
      HeroTrailer.stop();
      this.shownId = null;
      this.hoverItem = null;
      if (this.bg) {
        this.bg.querySelectorAll(".skyfin-bg-slot").forEach((slot) => slot.classList.remove("is-visible"));
        this.bg.querySelectorAll(".skyfin-bg-img").forEach((img) => img.classList.remove("is-zooming"));
      }
      if (this.bg) ["--skyfin-c1", "--skyfin-c2", "--skyfin-c3"].forEach((name) => this.bg.firstElementChild.style.setProperty(name, "rgba(0, 0, 0, 0)"));
    },

    show(item, source) {
      if (!this.root || !item || item.Id === this.shownId) return;
      this.shownId = item.Id;
      this.shownItem = item;
      this.showBackdrop(item);

      const root = this.root;
      fillHeaderInfo(root, item);
      const eyebrow = root.querySelector(".skyfin-header-eyebrow");
      if (eyebrow) eyebrow.textContent = bannerLabel(item);

      const actions = root.querySelector(".skyfin-header-actions");
      actions.innerHTML = "";
      if (PLAYABLE.has(item.Type) || item.Type === "Series" || item.Type === "BoxSet") {
        const resumable = item.UserData && item.UserData.PlaybackPositionTicks > 0;
        const play = el("button", "skyfin-btn skyfin-btn-primary", { type: "button" });
        play.append(icon("play_arrow"), el("span", "", { text: resumable ? TEXT.resume : TEXT.play }));
        play.addEventListener("click", (e) => {
          e.preventDefault();
          playItem(item);
        });
        actions.appendChild(play);
      }
      const info = el("a", "skyfin-btn", { href: detailsHref(item) });
      info.append(icon("info"), el("span", "", { text: TEXT.details }));
      const fav = el("button", "skyfin-btn skyfin-btn-icon", { type: "button", title: TEXT.favorite });
      fav.appendChild(icon("favorite"));
      fav.classList.toggle("is-active", Boolean(item.UserData && item.UserData.IsFavorite));
      fav.addEventListener("click", (e) => {
        e.preventDefault();
        toggleFavorite(item, fav);
      });
      actions.append(info);
      if (Trailers.offered(item)) {
        const trailer = el("button", "skyfin-btn", { type: "button" });
        trailer.append(icon("theaters"), el("span", "", { text: TEXT.trailer }));
        trailer.addEventListener("click", (e) => {
          e.preventDefault();
          Trailers.open(item);
        });
        actions.append(trailer);
      }
      actions.append(fav);
      if (GroupRoom.available(item)) {
        const label = T("Gemeinsam schauen");
        const group = el("button", "skyfin-btn skyfin-btn-icon", { type: "button", title: label, "aria-label": label });
        group.appendChild(icon("groups"));
        group.addEventListener("click", (e) => {
          e.preventDefault();
          GroupRoom.open(item, session());
        });
        actions.append(group);
      }

      const content = root.querySelector(".skyfin-header-content");
      if (!Remote.tv) {
        content.classList.remove("is-in");
        void content.offsetWidth;
      }
      content.classList.add("is-in");
      root.dataset.source = source;
      HeroTrailer.schedule(item);
    },
  };

  /** Infozeile: Basis · Altersfreigabe · Bewertung★ · Kritiker% · Endet um */
  const quickDetails = (item) => {
    const basic = [];
    const year = item.ProductionYear || (item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : "");
    if (item.Type === "Episode") {
      if (item.ParentIndexNumber != null && item.IndexNumber != null) basic.push(`S${item.ParentIndexNumber} E${item.IndexNumber}`);
      if (item.PremiereDate) basic.push(formatDate(item.PremiereDate));
    } else if (item.Type === "Series") {
      if (year) {
        const end = item.Status === "Continuing" ? "" : item.EndDate ? new Date(item.EndDate).getFullYear() : "";
        basic.push(item.Status === "Continuing" ? T`${year} - heute` : end && end !== year ? `${year} - ${end}` : String(year));
      }
    } else if (item.Type === "BoxSet") {
      if (year) basic.push(String(year));
      if (item.ChildCount) basic.push(T`${item.ChildCount} Titel`);
    } else if (year) {
      basic.push(String(year));
    }
    const position = (item.UserData && item.UserData.PlaybackPositionTicks) || 0;
    if (item.RunTimeTicks && item.Type !== "Series") {
      const runtime = formatDuration(item.RunTimeTicks);
      if (runtime) basic.push(runtime);
      if (position) {
        const left = formatDuration(Math.max(item.RunTimeTicks - position, 0));
        if (left) basic.push(TEXT.left(left));
      }
    }

    const parts = [];
    if (basic.length) parts.push(el("span", "skyfin-quick-part", { text: basic.join(" · ") }));
    if (item.OfficialRating && CONFIG.showOfficialRating) {
      const fsk = (String(item.OfficialRating).match(/(\d+)/) || [])[1];
      const badge = el("span", "skyfin-fsk", { text: item.OfficialRating });
      if (fsk) badge.dataset.fsk = fsk;
      const part = el("span", "skyfin-quick-part");
      part.append(badge);
      parts.push(part);
    }
    if (typeof item.CommunityRating === "number" && CONFIG.showCommunityRating) {
      const node = el("span", "skyfin-quick-part skyfin-quick-star");
      node.append(document.createTextNode(item.CommunityRating.toLocaleString(Lang.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })), icon("star"));
      parts.push(node);
    }
    if (typeof item.CriticRating === "number" && CONFIG.showCriticRating) {
      const critic = el("span", "skyfin-quick-part skyfin-quick-critic", { title: T`Rotten Tomatoes: ${Math.round(item.CriticRating)} % positive Kritiken` });
      critic.append(ratingIcon(item.CriticRating >= 60 ? "fresh" : "rotten"), document.createTextNode(`${Math.round(item.CriticRating)} %`));
      parts.push(critic);
    }
    if (item.RunTimeTicks && item.Type !== "Series") {
      const remaining = Math.max(item.RunTimeTicks - position, 0);
      parts.push(el("span", "skyfin-quick-part", { text: TEXT.endsAt(formatClock(new Date(Date.now() + remaining / 10000))) }));
    } else if (item.EndDate && item.Type === "Program") {
      parts.push(el("span", "skyfin-quick-part", { text: TEXT.endsAt(formatClock(new Date(item.EndDate))) }));
    }
    return parts;
  };

  /* ------------------------------------------------------------------ */
  /* Reihen-Darstellung                                                  */
  /* ------------------------------------------------------------------ */

  /** Rechtsklick-Menü der Karten: die häufigen Aktionen ohne Umweg über die Detailseite. */
  const CardMenu = {
    node: null,
    bound: false,
    MARKABLE: new Set(["Movie", "Episode", "Series", "Season", "BoxSet", "Video", "MusicVideo"]),

    close() {
      if (this.node) this.node.remove();
      this.node = null;
    },

    bind() {
      if (this.bound) return;
      this.bound = true;
      const closeOutside = (event) => {
        if (this.node && !this.node.contains(event.target)) this.close();
      };
      document.addEventListener("pointerdown", closeOutside, true);
      document.addEventListener("wheel", closeOutside, { capture: true, passive: true });
      document.addEventListener("keydown", (event) => event.key === "Escape" && this.close(), true);
      window.addEventListener("hashchange", () => this.close());
      window.addEventListener("resize", () => this.close());
      window.addEventListener("blur", () => this.close());
    },

    entries(item, view, card) {
      const s = session();
      const data = item.UserData || {};
      const resumable = data.PlaybackPositionTicks > 0;
      const canPlay = PLAYABLE.has(item.Type) || item.Type === "Series" || item.Type === "BoxSet";
      const redraw = () => {
        Home.loadedAt = 0;
        redrawCard(card);
      };
      const dummy = document.createElement("span");
      return [
        canPlay && [resumable ? "play_arrow" : "play_arrow", resumable ? TEXT.resume : TEXT.play, () => playItem(item)],
        canPlay && resumable && PLAYABLE.has(item.Type) && ["replay", TEXT.restart, () => playItem(item, true)],
        this.MARKABLE.has(item.Type) && [
          data.Played ? "remove_done" : "check",
          data.Played ? TEXT.markUnplayed : TEXT.markPlayed,
          () => togglePlayed(item, dummy).then(redraw),
        ],
        [
          data.IsFavorite ? "heart_broken" : "favorite",
          data.IsFavorite ? TEXT.unfavorite : TEXT.addFavorite,
          () => toggleFavorite(item, dummy).then(redraw),
        ],
        "-",
        ["info", TEXT.details, () => (location.hash = detailsHref(item))],
        !Remote.app && ["open_in_new", TEXT.newTab, () => window.open(location.href.split("#")[0] + detailsHref(item), "_blank", "noopener")],
        s && ["more_horiz", TEXT.moreActions, () => NativeMenu.open(item, s, card)],
      ].filter(Boolean);
    },

    open(item, view, card, x, y) {
      Preview.hide();
      this.close();
      this.bind();
      const host = Home.root && Home.root.isConnected ? Home.root : null;
      if (!host) return;
      const menu = el("div", "skyfin-ctx", { role: "menu", "aria-label": item.Name || "" });
      menu.appendChild(el("div", "skyfin-ctx-title", { text: item.Type === "Episode" ? `${item.SeriesName || ""} – ${item.Name || ""}` : item.Name || "" }));
      this.entries(item, view, card).forEach((entry) => {
        if (entry === "-") return menu.appendChild(el("div", "skyfin-ctx-sep", { role: "separator" }));
        const [iconName, label, run] = entry;
        const button = el("button", "skyfin-ctx-item", { type: "button", role: "menuitem" });
        button.append(icon(iconName), el("span", "", { text: label }));
        button.addEventListener("click", (event) => {
          event.preventDefault();
          this.close();
          run();
        });
        return menu.appendChild(button);
      });
      menu.addEventListener("contextmenu", (event) => event.preventDefault());
      menu.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const items = Array.from(menu.querySelectorAll(".skyfin-ctx-item"));
        const at = items.indexOf(document.activeElement);
        items[(at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      });
      host.appendChild(menu);
      this.node = menu;
      // Im Fenster halten: am rechten und unteren Rand nach innen klappen.
      const rect = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
      const first = menu.querySelector(".skyfin-ctx-item");
      if (first) first.focus({ preventScroll: true });
    },
  };

  /** Karte -> { item, view }, damit sich einzelne Karten nach einer Änderung neu zeichnen lassen. */
  const cardInfo = new WeakMap();

  const redrawCard = (card) => {
    const info = cardInfo.get(card);
    if (!info || !card.isConnected) return;
    const fresh = createCard(info.item, info.view);
    if (card.dataset.id) fresh.dataset.id = card.dataset.id;
    fresh.classList.toggle("is-current", card.classList.contains("is-current"));
    card.replaceWith(fresh);
  };

  const cornerText = (item) => {
    const data = item.UserData || {};
    if (["Series", "Season", "Episode", "BoxSet"].includes(item.Type)) {
      if (item.Type === "Episode" && item.IndexNumber != null) return `E${item.IndexNumber}`;
      if (data.UnplayedItemCount > 0) return data.UnplayedItemCount > 999 ? "999+" : String(data.UnplayedItemCount);
    }
    return "";
  };

  /**
   * Beim Scrollen mit dem Mausrad ziehen Karten unter dem stehenden Zeiger vorbei und lösen „mouseenter“ aus.
   * Das soll weder den Kopfbereich umschalten (großes Bild laden, Farben berechnen) noch die Infokarte öffnen:
   * erst eine echte Mausbewegung zählt.
   */
  const ScrollGuard = {
    until: 0,
    bound: false,
    bind() {
      if (this.bound) return;
      this.bound = true;
      const mark = () => (this.until = Date.now() + 220);
      document.addEventListener("wheel", mark, { capture: true, passive: true });
      document.addEventListener("scroll", mark, { capture: true, passive: true });
    },
    active() {
      return Date.now() < this.until;
    },
  };

  const createCard = (item, view) => {
    const isEpisode = item.Type === "Episode";
    const aspect = (isEpisode ? view.episodeAspectRatio : view.aspectRatio) || "TALL";
    const imageType = (isEpisode ? view.episodeImageType : view.imageType) || "PRIMARY";
    const scale = (isEpisode ? view.episodeContentScale : view.contentScale) || "FILL";
    const ratio = RATIO[aspect] || RATIO.TALL;

    const card = el("a", "skyfin-card", {
      href: item.__href || detailsHref(item),
      title: isEpisode ? `${item.SeriesName || ""} – ${item.Name || ""}` : item.Name || "",
      "data-kind": item.__kind || item.Type,
    });
    card.style.setProperty("--skyfin-ratio", String(ratio));
    if (view.overlay) card.classList.add("is-overlay", ratio > 1 ? "is-wide" : "is-tall");

    const frame = el("div", "skyfin-card-frame");
    const url = cardImageOf(item, imageType, view.useSeries !== false, ratio > 1);
    if (url) {
      const img = el("img", "skyfin-card-img", { src: url, alt: "", loading: item.__kind === "genre" ? "eager" : "lazy", decoding: "async" });
      if (scale === "FIT") img.classList.add("is-fit");
      img.addEventListener("error", () => {
        Stash.broken(url);
        img.remove();
        frame.classList.add("is-empty");
        frame.appendChild(el("div", "skyfin-card-fallback", { text: item.Name || "" }));
      });
      frame.appendChild(img);
    } else {
      frame.classList.add("is-empty");
    }

    if (item.__kind === "genre") {
      let hash = 0;
      for (const ch of String(item.Id || item.Name || "")) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
      frame.appendChild(el("span", "skyfin-card-tint")).style.setProperty("--skyfin-tint", `hsl(${Math.abs(hash) % 360} 55% 32%)`);
      frame.appendChild(el("div", "skyfin-card-label", { text: item.Name || "" }));
    } else {
      if (frame.classList.contains("is-empty")) {
        frame.appendChild(el("div", "skyfin-card-fallback", { text: item.Name || "" }));
      }
      const data = item.UserData || {};
      const corner = cornerText(item);
      if (data.Played) frame.appendChild(el("span", "skyfin-watched")).appendChild(icon("check"));
      else if (corner) frame.appendChild(el("span", "skyfin-corner", { text: corner }));
      const freshEpisodes = NewEpisodes.count(item);
      if (freshEpisodes) {
        // Die Zahl oben rechts (ungesehene Folgen) würde sich mit dem Abzeichen überschneiden.
        const cornerNode = frame.querySelector(".skyfin-corner");
        if (cornerNode) cornerNode.remove();
        frame.appendChild(el("span", "skyfin-new skyfin-new-episodes", { text: freshEpisodes === 1 ? T("1 neue Folge") : T`${freshEpisodes} neue Folgen` }));
      } else if (view.overlay && isNewItem(item)) frame.appendChild(el("span", "skyfin-new", { text: T("Neu") }));
      if (item.__remind) frame.appendChild(el("span", "skyfin-new skyfin-remind-badge", { text: T("Erinnerung") }));
      if (item.__kind === "cinema" && Reminders.has(item.__movie)) {
        frame.appendChild(el("span", "skyfin-remind-flag", { title: T("Erinnerung aktiv") })).appendChild(icon("notifications_active"));
      }
      if (item.__kind === "cinema" && item.__movie.date) {
        frame.appendChild(el("span", "skyfin-new skyfin-cinema-date", { text: Cinema.dateText(item.__movie.date, false, item.__movie.media) }));
        if (item.__movie.providerLogo) {
          frame.appendChild(el("img", "skyfin-provider-logo", { src: Cinema.img(item.__movie.providerLogo, "w92"), alt: item.__movie.provider || "", title: item.__movie.provider || "" }));
        }
      }
      if (data.IsFavorite) frame.appendChild(el("span", "skyfin-fav")).appendChild(icon("favorite"));
      if (data.PlayedPercentage > 0 && data.PlayedPercentage < 100) {
        frame.appendChild(el("span", "skyfin-progressbar")).style.width = `${data.PlayedPercentage}%`;
      }
    }
    if (item.__rank) {
      card.classList.add("is-ranked");
      card.dataset.rank = item.__rank;
      card.appendChild(el("span", "skyfin-rank", { text: item.__rank, "aria-hidden": "true" }));
    }
    card.appendChild(frame);
    if (item.__set) GenreCards.place(card, item.__set);

    const withTitle = CONFIG.cardTitles === "Always" || view.overlay ? CONFIG.cardTitles !== "Never" : CONFIG.cardTitles === "Never" ? false : view.showTitles;
    if (withTitle && item.__kind !== "genre") {
      const text = el("div", "skyfin-card-text");
      const titleText = view.titleOf ? view.titleOf(item) : isEpisode ? item.SeriesName || item.Name : item.Name || "";
      text.appendChild(el("div", "skyfin-card-title", { text: titleText }));
      const subtitle = view.subOf
        ? view.subOf(item)
        : isEpisode
          ? view.overlay
            ? `S${item.ParentIndexNumber ?? "?"} · E${item.IndexNumber ?? "?"}`
            : `S${item.ParentIndexNumber ?? "?"} E${item.IndexNumber ?? "?"} · ${item.Name || ""}`
          : item.ProductionYear || "";
      const subRow = el("div", "skyfin-card-subrow");
      subRow.appendChild(el("div", "skyfin-card-sub", { text: String(subtitle || " ") }));
      const userData = item.UserData || {};
      const position = userData.PlaybackPositionTicks || 0;
      if (view.overlay && ratio > 1 && position && item.RunTimeTicks) {
        const left = formatDuration(Math.max(item.RunTimeTicks - position, 0));
        if (left) subRow.appendChild(el("div", "skyfin-card-left", { text: TEXT.left(left) }));
      }
      text.appendChild(subRow);
      if (view.overlay && userData.PlayedPercentage > 0 && userData.PlayedPercentage < 100) {
        const track = el("div", "skyfin-card-track");
        track.appendChild(el("span")).style.width = `${userData.PlayedPercentage}%`;
        text.appendChild(track);
      }
      card.appendChild(text);
    }

    ScrollGuard.bind();
    const onEnter = () => (view.onFocus ? view.onFocus(item) : Hero.hover(item));
    const withPreview = (!view.onFocus || item.__kind === "cinema") && item.__kind !== "genre";
    // Beim Scrollen vorbeigezogene Karte: erst bei der nächsten echten Mausbewegung reagieren.
    let pending = false;
    card.addEventListener("mouseenter", () => {
      Shortcuts.hovered = item;
      if (ScrollGuard.active()) {
        pending = true;
        return;
      }
      onEnter();
      if (withPreview) Preview.schedule(card, item);
    });
    card.addEventListener("mousemove", () => {
      if (!pending || ScrollGuard.active()) return;
      pending = false;
      onEnter();
      if (withPreview) Preview.schedule(card, item);
    });
    card.addEventListener("focus", onEnter);
    card.addEventListener("mouseleave", () => {
      if (Shortcuts.hovered === item) Shortcuts.hovered = null;
      if (pending) {
        pending = false;
        return;
      }
      if (!view.onFocus) Hero.leave();
      if (withPreview) Preview.leave();
    });
    if (withPreview) card.addEventListener("mousedown", () => Preview.hide());
    if (view.onClick) {
      card.addEventListener("click", (e) => {
        e.preventDefault();
        view.onClick(item, card);
      });
    } else if (view.playOnClick && CONFIG.homeClickToPlay && PLAYABLE.has(item.Type)) {
      card.addEventListener("click", (e) => {
        e.preventDefault();
        playItem(item);
      });
    }
    if (item.__kind !== "genre" && item.__kind !== "cinema" && item.Id) {
      cardInfo.set(card, { item, view });
      card.dataset.item = normId(item.Id);
      card.addEventListener("contextmenu", (e) => {
        // Umschalt + Rechtsklick lässt das Browser-Menü durch (Link kopieren, Bild speichern).
        if (e.shiftKey) return;
        e.preventDefault();
        const box = card.getBoundingClientRect();
        const byKeyboard = !e.clientX && !e.clientY;
        CardMenu.open(item, view, card, byKeyboard ? box.left + 12 : e.clientX, byKeyboard ? box.top + 12 : e.clientY);
      });
    }
    card.addEventListener("keydown", (e) => {
      if ((e.key === "MediaPlayPause" || e.key === "p") && PLAYABLE.has(item.Type) && item.__kind !== "cinema") {
        e.preventDefault();
        playItem(item);
      }
    });
    return card;
  };

  const createRow = (result, view) => {
    const section = el("section", "skyfin-row");
    section.style.setProperty("--skyfin-card-h", String(view.heightDp || 172));
    section.style.setProperty("--skyfin-gap", String(view.spacing ?? 16));

    const heading = el("h2", "skyfin-row-title", { text: result.title });
    const viewport = el("div", "skyfin-row-viewport");
    const scroller = el("div", "skyfin-row-scroller");
    const cardView = result.playOnClick ? { ...view, playOnClick: true } : view;
    if (result.tabs && result.tabs.length > 1) {
      // Umschalter im Reihenkopf, z. B. „Im Kino | Streaming“.
      const head = el("div", "skyfin-row-head");
      const tabs = el("div", "skyfin-row-tabs", { role: "tablist" });
      let busy = 0;
      result.tabs.forEach(([key, label]) => {
        const tab = el("button", "skyfin-row-tab", { type: "button", role: "tab", text: label });
        tab.classList.toggle("is-active", key === result.activeTab);
        tab.setAttribute("aria-selected", String(key === result.activeTab));
        tab.addEventListener("click", async () => {
          if (tab.classList.contains("is-active")) return;
          const run = ++busy;
          tabs.querySelectorAll(".skyfin-row-tab").forEach((other) => {
            other.classList.toggle("is-active", other === tab);
            other.setAttribute("aria-selected", String(other === tab));
          });
          scroller.classList.add("is-loading");
          const next = await result.switchTab(key).catch(() => null);
          if (run !== busy) return;
          scroller.classList.remove("is-loading");
          if (!next) return;
          if (next.title) heading.textContent = next.title;
          scroller.replaceChildren(...next.items.map((item) => createCard(item, cardView)));
          if (!next.items.length) scroller.appendChild(el("div", "skyfin-row-empty", { text: next.empty || TEXT.empty }));
          scroller.scrollLeft = 0;
          scroller.dispatchEvent(new Event("scroll"));
        });
        tabs.appendChild(tab);
      });
      head.append(heading, tabs);
      section.appendChild(head);
    } else {
      section.appendChild(heading);
    }
    (result.nodes || []).forEach((node) => scroller.appendChild(node));
    (result.items || []).forEach((item) => item && item.Id && scroller.appendChild(createCard(item, cardView)));
    if (result.moreHref && (result.items || []).length >= CONFIG.rowItemLimit) {
      const more = el("a", "skyfin-card skyfin-card-more", { href: result.moreHref });
      more.style.setProperty("--skyfin-ratio", String(RATIO[view.aspectRatio] || RATIO.TALL));
      const frame = el("div", "skyfin-card-frame");
      frame.append(icon("arrow_forward"), el("span", "", { text: TEXT.viewMore }));
      more.appendChild(frame);
      scroller.appendChild(more);
    }

    const left = el("button", "skyfin-row-arrow", { type: "button", "data-dir": "-1", title: TEXT.prev, tabindex: "-1" });
    left.appendChild(icon("chevron_left"));
    const right = el("button", "skyfin-row-arrow", { type: "button", "data-dir": "1", title: TEXT.next, tabindex: "-1" });
    right.appendChild(icon("chevron_right"));

    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      left.hidden = scroller.scrollLeft <= 2;
      right.hidden = max <= 8 || scroller.scrollLeft >= max - 2;
    };
    [left, right].forEach((button) =>
      button.addEventListener("click", (e) => {
        e.preventDefault();
        scroller.scrollBy({ left: Number(button.dataset.dir) * Math.max(scroller.clientWidth * 0.8, 240), behavior: "smooth" });
      })
    );
    scroller.addEventListener("scroll", debounce(update, 60), { passive: true });
    new ResizeObserver(update).observe(scroller);
    scroller.addEventListener("mouseleave", () => Hero.leave());
    scroller.addEventListener("focusout", (e) => {
      if (!scroller.contains(e.relatedTarget)) Hero.leave();
    });
    scroller.addEventListener("focusin", (e) => {
      const card = e.target.closest(".skyfin-card");
      if (card) card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      section.scrollIntoView({ block: "start", behavior: "smooth" });
    });

    viewport.append(scroller, left, right);
    section.appendChild(viewport);
    return section;
  };

  /* ------------------------------------------------------------------ */
  /* Menü links und Uhr                                                  */
  /* ------------------------------------------------------------------ */

  const LIBRARY_ICON = {
    movies: "movie",
    tvshows: "tv",
    music: "music_note",
    musicvideos: "music_video",
    homevideos: "video_library",
    photos: "photo_library",
    livetv: "live_tv",
    boxsets: "folder",
    playlists: "playlist_play",
    books: "menu_book",
  };

  /** Reiter im Bereich „Musik“, so wie der Administrator sie eingeschaltet hat. */
  const musicParts = () => [
    ...(CONFIG.musicMine !== false ? [["mine", T("Meine Musik")]] : []),
    ...(CONFIG.radio === true ? [["radio", "Radio"]] : []),
    ...(CONFIG.podcasts === true ? [["podcasts", "Podcasts"]] : []),
    ...(SpotifyTab.available() ? [["spotify", "Spotify"]] : []),
  ];

  /** Gibt es im Bereich nur „Meine Musik“, ist „Musik“ die Bibliothek selbst. Sonst steht sie als eigener Punkt im Menü. */
  const musicIsLibrary = () => CONFIG.music === true && musicParts().every(([key]) => key === "mine") && CONFIG.musicMine !== false;

  /** Die Musikbibliothek hieße meist genauso wie der Bereich. */
  const libraryName = (view) => {
    const name = view.Name || "";
    return view.CollectionType === "music" && CONFIG.music === true && musicParts().length && name.trim().toLowerCase() === T("Musik").toLowerCase() ? T("Musikbibliothek") : name;
  };

  /** Menüpunkt „Musik“: der eigene Bereich mit seinen Reitern. Ist dort alles aus, gibt es ihn nicht. */
  const musicEntry = (views) => {
    if (CONFIG.music !== true || !musicParts().length) return null;
    const library = views.find((view) => view.CollectionType === "music") || null;
    if (!musicIsLibrary()) return { key: "music", iconName: "headphones", label: T("Musik"), run: () => MusicHub.open(library) };
    return library
      ? { key: "music", href: libraryHref(library), iconName: "library_music", label: T("Musik") }
      : { key: "music", iconName: "library_music", label: T("Musik"), run: () => MusicHub.open(null) };
  };

  const libraryHref = (view) => {
    const id = view.Id;
    const type = view.CollectionType;
    switch (type) {
      case "movies":
        return `#/movies?topParentId=${id}&collectionType=movies`;
      case "tvshows":
        return `#/tv?topParentId=${id}&collectionType=tvshows`;
      case "music":
        return `#/music?topParentId=${id}&collectionType=music`;
      case "musicvideos":
        return `#/musicvideos?topParentId=${id}&collectionType=musicvideos`;
      case "homevideos":
        return `#/homevideos?topParentId=${id}`;
      case "boxsets":
        return `#/boxsets?topParentId=${id}&collectionType=boxsets`;
      case "playlists":
        return `#/playlists?topParentId=${id}&collectionType=playlists`;
      case "livetv":
        return "#/livetv?collectionType=livetv";
      default:
        return type ? listHref({ parentId: id }) : `#/mixed?topParentId=${id}&collectionType=mixed`;
    }
  };

  const Nav = {
    root: null,
    loadedFor: "",
    selectedKey: "home",

    /** Das Menü steht offen, solange die Maus oder die Auswahl darin ist. Als Klasse, denn :has() an der ganzen Seite ist teuer. */
    markOpen() {
      const home = this.root && this.root.parentElement;
      if (home) home.classList.toggle("is-nav-open", this.root.matches(":hover, :focus-within"));
    },

    select(key) {
      this.selectedKey = key || "";
      if (!this.root) return;
      requestAnimationFrame(() => this.markOpen());
      this.root.querySelectorAll(".skyfin-nav-item").forEach((link) => link.classList.toggle("is-selected", Boolean(key) && link.dataset.key === key));
    },

    build() {
      this.root = el("nav", "skyfin-nav", { "aria-label": T("Navigation") });
      // Mit der Maus bedient: beim Verlassen Fokus abgeben, sonst hält :focus-within das Menü offen.
      // Mit Tastatur/Fernbedienung bleibt der Fokus (und damit das Menü) erhalten.
      let pointer = false;
      document.addEventListener("pointerdown", () => (pointer = true), true);
      document.addEventListener("keydown", () => (pointer = false), true);
      this.root.addEventListener("mouseleave", () => {
        const active = document.activeElement;
        if (pointer && active && this.root.contains(active)) active.blur();
      });
      ["mouseenter", "mouseleave", "focusin"].forEach((type) => this.root.addEventListener(type, () => this.markOpen()));
      // Wandert die Auswahl nur weiter, ist hier noch nichts Neues gewählt: kurz abwarten.
      this.root.addEventListener("focusout", () => setTimeout(() => this.markOpen(), 0));
      let resizeTimer = 0;
      window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          this.fitWidth();
          Home.placeNative();
        }, 150);
      });
      return this.root;
    },

    /** Offene Breite: mindestens die Standardbreite, sonst passend zum längsten Eintrag (max. 40 % des Fensters). */
    fitWidth() {
      const home = this.root && this.root.parentElement;
      if (!home || !home.isConnected) return;
      home.style.removeProperty("--skyfin-drawer-open");
      this.root.classList.remove("is-tight");
      if (home.dataset.nav === "Top" || home.dataset.nav === "Bottom") {
        document.documentElement.style.setProperty("--skyfin-native-bar", `${this.root.offsetHeight}px`);
        // Leiste: Reicht der Platz nicht für alle Namen, bleiben nur die Symbole.
        const clock = home.querySelector(".skyfin-clock");
        home.style.setProperty("--skyfin-clock-w", `${clock ? clock.offsetWidth : 0}px`);
        const list = this.listEl;
        if (!list) return;
        const full = () => list.scrollWidth > list.clientWidth + 1;
        if (full()) this.root.classList.add("is-tight");
        const selected = list.querySelector(".is-selected");
        if (selected && full()) list.scrollLeft = selected.offsetLeft - list.clientWidth / 2;
        return;
      }
      const labels = this.root.querySelectorAll(".skyfin-nav-label, .skyfin-nav-sub");
      const item = this.root.querySelector(".skyfin-nav-item");
      const lead = this.root.querySelector(".skyfin-nav-icon");
      if (!labels.length || !item || !lead) return;
      const widest = Math.max(...Array.from(labels, (label) => label.scrollWidth));
      const style = getComputedStyle(item);
      const needed =
        widest +
        lead.getBoundingClientRect().width +
        parseFloat(style.columnGap || style.gap || 0) +
        parseFloat(style.paddingLeft) * 2 +
        parseFloat(style.marginLeft) * 2 +
        8;
      const probe = el("div", "skyfin-nav-probe");
      home.appendChild(probe);
      const minimum = probe.offsetWidth;
      probe.remove();
      if (needed > minimum) {
        home.style.setProperty("--skyfin-drawer-open", `${Math.round(Math.min(needed, window.innerWidth * 0.4))}px`);
      }
    },

    item({ href, iconName, label, sub, image, key }) {
      const link = el("a", "skyfin-nav-item", { href, title: label, "aria-label": label, "data-key": key || "" });
      if (key && key === this.selectedKey) link.classList.add("is-selected");
      const lead = el("span", "skyfin-nav-icon");
      if (image) {
        const img = el("img", "skyfin-nav-avatar", { src: image, alt: "" });
        img.addEventListener("error", () => img.replaceWith(icon("account_circle")));
        lead.appendChild(img);
      } else {
        lead.appendChild(icon(iconName));
      }
      const text = el("span", "skyfin-nav-text");
      text.appendChild(el("span", "skyfin-nav-label", { text: label }));
      if (sub) {
        text.appendChild(el("span", "skyfin-nav-sub", { text: sub }));
        link.classList.add("has-sub");
      }
      link.append(lead, text);
      return link;
    },

    async load(s, views) {
      if (!this.root || this.loadedFor === s.userId) return;
      this.loadedFor = s.userId;
      const [user, info, profiles] = await Promise.all([
        request("GET", "Users/Me").catch(() => null),
        request("GET", "System/Info/Public").catch(() => null),
        CONFIG.profiles ? Profiles.call("GET", "").catch(() => null) : null,
      ]);
      const ownProfile = profiles && profiles.profiles.find((entry) => entry.id === profiles.current);
      this.canSwitch = Boolean(profiles && (profiles.manage || profiles.profiles.length > 1));

      const policy = (user && user.Policy) || {};
      this.isAdmin = Boolean(policy.IsAdministrator);
      const top = el("div", "skyfin-nav-group skyfin-nav-profile");
      const avatar = user && user.PrimaryImageTag ? `${s.server}/Users/${s.userId}/Images/Primary?tag=${user.PrimaryImageTag}&maxHeight=96` : "";
      const profile = this.item({
        href: "#",
        iconName: "account_circle",
        image: avatar,
        label: (ownProfile && ownProfile.name) || (user && user.Name) || T("Profil"),
        sub: (info && info.ServerName) || "",
      });
      profile.setAttribute("role", "button");
      profile.setAttribute("aria-expanded", "false");
      const caret = el("span", "skyfin-nav-caret");
      caret.appendChild(icon("expand_more"));
      profile.appendChild(caret);

      const menu = el("div", "skyfin-nav-menu");
      const entries = [
        { href: `#/userprofile?userId=${s.userId}`, iconName: "person", label: T("Profil") },
        { href: "#/mypreferencesmenu", iconName: "settings", label: T("Einstellungen") },
        this.isAdmin && { href: "#/dashboard", iconName: "dashboard", label: T("Übersicht") },
        this.isAdmin && { href: "#/metadata", iconName: "edit_note", label: T("Metadaten-Manager") },
      ].filter(Boolean);
      entries.forEach((entry) => menu.appendChild(this.item(entry)));
      const personalize = this.item({ href: "#", iconName: "palette", label: T("Skyfin anpassen") });
      personalize.addEventListener("click", (e) => {
        e.preventDefault();
        PrefsDialog.open();
      });
      menu.appendChild(personalize);
      const picture = this.item({ href: "#", iconName: "face", label: T("Avatar auswählen") });
      picture.addEventListener("click", (e) => {
        e.preventDefault();
        AvatarDialog.open(s.userId);
      });
      menu.appendChild(picture);
      if (this.canSwitch) {
        const change = this.item({ href: "#", iconName: "switch_account", label: profiles.profiles.length > 1 ? T("Profil wechseln") : T("Profile anlegen") });
        change.addEventListener("click", (e) => {
          e.preventDefault();
          Profiles.open();
        });
        menu.prepend(change);
      }
      const logout = this.item({ href: "#", iconName: "logout", label: T("Abmelden") });
      logout.addEventListener("click", (e) => {
        e.preventDefault();
        this.logout();
      });
      menu.appendChild(logout);

      const setOpen = (open) => {
        top.classList.toggle("is-open", open);
        profile.setAttribute("aria-expanded", String(open));
      };
      profile.addEventListener("click", (e) => {
        e.preventDefault();
        setOpen(!top.classList.contains("is-open"));
      });
      menu.addEventListener("click", () => setOpen(false));
      this.root.addEventListener("mouseleave", () => setOpen(false));
      this.root.addEventListener("focusout", (e) => !this.root.contains(e.relatedTarget) && setOpen(false));
      top.append(profile, menu);

      this.entries = this.available(s, views);
      this.listEl = el("div", "skyfin-nav-group skyfin-nav-list");
      this.root.replaceChildren(top, this.listEl);
      this.renderList();
      Wishes.check();
    },

    /** Alles, was im Menü stehen kann, in der Standardreihenfolge. optional = steht nur da, wenn der Nutzer es einschaltet. */
    available(s, views) {
      return [
        { key: "search", href: "#/search", iconName: "search", label: T("Suche") },
        { key: "home", href: "#/home", iconName: "home", label: T("Startseite") },
        musicEntry(views),
        ...views.filter((view) => !musicIsLibrary() || view !== views.find((one) => one.CollectionType === "music")).map((view) => ({
          key: normId(view.Id),
          href: libraryHref(view),
          iconName: LIBRARY_ICON[view.CollectionType] || "folder",
          label: libraryName(view),
        })),
        Mediathek.enabled() && { key: "mediathek", iconName: "ondemand_video", label: T("Mediatheken"), run: () => Mediathek.open() },
        { key: "favorites", href: "#/home?tab=1", iconName: "favorite", label: T("Favoriten") },
        CONFIG.randomPicker && { key: "random", iconName: "casino", label: T("Was schau ich heute?"), run: () => Picker.open() },
        CONFIG.yearReview !== false && { key: "year", iconName: "insights", label: T("Dein Jahr"), run: () => YearReview.open() },
        Wishes.enabled() && { key: "wishes", iconName: "playlist_add", label: T("Filmwünsche"), run: () => Wishes.open() },
        CONFIG.groupRooms === true && { key: "rooms", iconName: "groups", label: T("Räume"), run: () => RoomList.open() },
        this.canSwitch && { key: "profiles", iconName: "switch_account", label: T("Profil wechseln"), run: () => Profiles.open(), optional: true },
        { key: "personalize", iconName: "palette", label: T("Skyfin anpassen"), run: () => PrefsDialog.open(), optional: true },
        { key: "settings", href: "#/mypreferencesmenu", iconName: "settings", label: T("Einstellungen"), optional: true },
        this.isAdmin && { key: "dashboard", href: "#/dashboard", iconName: "dashboard", label: T("Übersicht"), optional: true },
        this.isAdmin && { key: "metadata", href: "#/metadata", iconName: "edit_note", label: T("Metadaten-Manager"), optional: true },
        { key: "logout", iconName: "logout", label: T("Abmelden"), run: () => this.logout(), optional: true },
      ].filter(Boolean);
    },

    /**
     * Einträge in der Reihenfolge des Nutzers, jeder mit on (sichtbar). Was er noch nicht kennt, z. B. eine neue
     * Bibliothek, steht hinter seinem Nachbarn aus der Standardreihenfolge.
     */
    arrange(saved) {
      const all = this.entries || [];
      const byKey = new Map(all.map((entry) => [entry.key, entry]));
      const out = (Array.isArray(saved) ? saved : [])
        .filter((row) => byKey.has(row.key))
        .map((row) => ({ ...byKey.get(row.key), on: row.on !== false }));
      all.forEach((entry, index) => {
        if (out.some((row) => row.key === entry.key)) return;
        const before = index ? out.findIndex((row) => row.key === all[index - 1].key) : -1;
        out.splice(before + 1, 0, { ...entry, on: !entry.optional });
      });
      return out;
    },

    renderList() {
      if (!this.listEl || !this.entries) return;
      const nodes = this.arrange(CONFIG.navItems)
        .filter((entry) => entry.on)
        .map((entry) => {
          const link = this.item({ ...entry, href: entry.href || "#" });
          if (entry.run) {
            link.addEventListener("click", (e) => {
              e.preventDefault();
              entry.run();
            });
          }
          return link;
        });
      this.listEl.replaceChildren(...nodes);
      Wishes.badge();
      requestAnimationFrame(() => this.fitWidth());
    },

    async logout() {
      sessionStorage.removeItem(Profiles.CHOSEN);
      if (window.Dashboard && typeof window.Dashboard.logout === "function") {
        window.Dashboard.logout();
        return;
      }
      try {
        const api = window.ApiClient;
        if (api && typeof api.logout === "function") await api.logout();
        else await request("POST", "Sessions/Logout");
      } catch (error) {
        console.warn("[Skyfin] Abmelden fehlgeschlagen", error);
      }
      location.hash = "#/login";
      location.reload();
    },
  };

  /** Zurück-Knopf: merkt sich die besuchten Seiten, damit er nicht aus Jellyfin hinausführt. */
  const BackNav = {
    KEY: "skyfin_back_stack",
    stack: [],
    button: null,
    /** true, wenn die letzte Navigation ein Schritt zurück war (dann Scrollstellen wiederherstellen). */
    wentBack: false,
    /** Scrollstellen der Raster je Seite, nur für diese Sitzung. */
    scroll: new Map(),

    init() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(this.KEY) || "[]");
        if (Array.isArray(saved)) this.stack = saved.slice(-50);
      } catch {
        this.stack = [];
      }
      this.note("pop");
    },

    hash() {
      return (location.hash || "#/").replace(/^#!/, "#");
    },

    /** kind: "push" (neue Seite), "replace" (nur Parameter geändert), "pop" (Zurück/Vor oder Link). */
    note(kind) {
      const hash = this.hash();
      const top = this.stack[this.stack.length - 1];
      if (kind === "replace" && this.stack.length) this.stack[this.stack.length - 1] = hash;
      else if (hash === top) return;
      else if (kind === "pop" && hash === this.stack[this.stack.length - 2]) {
        this.stack.pop();
        this.wentBack = true;
      } else {
        this.stack.push(hash);
        this.wentBack = false;
      }
      if (this.stack.length > 50) this.stack = this.stack.slice(-50);
      try {
        sessionStorage.setItem(this.KEY, JSON.stringify(this.stack));
      } catch {
        /* privater Modus: dann nur im Speicher */
      }
    },

    go() {
      if (this.stack.length > 1) history.back();
      else location.hash = "#/home";
    },

    build() {
      const label = TEXT.back;
      this.button = el("button", "skyfin-back", { type: "button", title: label, "aria-label": label });
      this.button.appendChild(icon("arrow_back"));
      this.button.addEventListener("click", (event) => {
        event.preventDefault();
        this.go();
      });
      return this.button;
    },
  };

  const Clock = {
    el: null,
    timer: 0,

    build() {
      const wrap = el("div", "skyfin-clock", { "aria-hidden": "true" });
      this.el = el("span", "skyfin-clock-time");
      if (CONFIG.showDate) {
        this.dateEl = el("span", "skyfin-clock-date");
        wrap.appendChild(this.dateEl);
      }
      wrap.append(this.el, el("img", "skyfin-clock-logo", { src: `${SCRIPT_BASE}logo.png`, alt: "" }));
      this.update();
      return wrap;
    },

    update() {
      const now = new Date();
      const set = (node, text) => node && node.textContent !== text && (node.textContent = text);
      set(this.el, formatClock(now));
      if (this.dateEl) set(this.dateEl, formatShortDate(now));
    },

    start() {
      this.update();
      clearInterval(this.timer);
      this.timer = setInterval(() => this.update(), 10000);
    },

    stop() {
      clearInterval(this.timer);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Startseite: eigene Vollbild-Ebene                                   */
  /* ------------------------------------------------------------------ */

  /**
   * Der letzte Stand der Startseite je Nutzer, in der Datenbank des Browsers (für localStorage wäre er zu groß).
   * Schlägt etwas fehl, lädt die Startseite einfach wie beim ersten Mal.
   */
  const HomeCache = {
    MAX_AGE: 30 * 86400000,
    reading: null,

    open() {
      this.db =
        this.db ||
        new Promise((resolve, reject) => {
          const opening = indexedDB.open("skyfin", 1);
          opening.onupgradeneeded = () => opening.result.createObjectStore("home");
          opening.onsuccess = () => resolve(opening.result);
          opening.onerror = opening.onblocked = () => reject(opening.error || new Error("blocked"));
        });
      return this.db;
    },

    async run(mode, action) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("home", mode);
        const asked = action(transaction.objectStore("home"));
        transaction.oncomplete = () => resolve(asked.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    },

    /** early(): schon beim Start der Seite lesen, solange Jellyfin noch lädt. */
    early(userId) {
      if (userId) this.reading = { userId, data: this.fetch(userId) };
    },

    read(userId) {
      const early = this.reading;
      this.reading = null;
      return early && early.userId === userId ? early.data : this.fetch(userId);
    },

    async fetch(userId) {
      const data = await this.get(userId);
      return data && Array.isArray(data.rows) && Array.isArray(data.slides) ? data : null;
    },

    /** Gemerktes zu einem Schlüssel; null, wenn es fehlt, zu alt ist oder die Datenbank nicht antwortet. */
    get(key) {
      const found = this.run("readonly", (store) => store.get(key))
        .then((data) => (data && Date.now() - data.time < this.MAX_AGE ? data : null))
        .catch(() => null);
      return Promise.race([found, new Promise((resolve) => setTimeout(resolve, 500, null))]);
    },

    write(userId, data) {
      let plain;
      try {
        plain = JSON.parse(JSON.stringify(data));
      } catch {
        return;
      }
      this.run("readwrite", (store) => store.put(plain, userId)).catch(() => {});
    },

    pack: ({ title, items, moreHref, playOnClick, cinema, tabs, activeTab }) => ({ title, items, moreHref, playOnClick, cinema, tabs, activeTab }),

    /** Was sich nicht speichern lässt (Darstellung, Umschalter), wieder anfügen. null = diese Reihe lieber neu laden. */
    revive(entry, result) {
      if (!result || !Array.isArray(result.items)) return null;
      const type = entry.row.type;
      if (type === "TopTen") result.view = TopTen.view;
      if (type === "UpcomingEpisodes") {
        result.view = (view) => Upcoming.view(view);
        result.items = result.items.filter((item) => item.__next && Upcoming.days(item.__next) >= 0);
      }
      if (result.tabs) {
        // Inzwischen auf die andere Seite umgeschaltet?
        const wanted = type === "TopTen" ? localStorage.getItem("skyfin_top_mode") || result.activeTab : Cinema.mode();
        if (wanted !== result.activeTab) return null;
        // Umschalten geht erst mit frischen Daten; ein früher Klick wartet darauf.
        const fresh = new Promise((resolve) => (entry.arrived = resolve));
        result.switchTab = async (key) => (await fresh).switchTab(key);
      }
      return result;
    },
  };

  const Home = {
    root: null,
    rowsEl: null,
    active: false,
    loadedFor: "",
    loadedAt: 0,
    loading: null,
    /** Reihen in der Folge der Seite: { key, row, section, shown, … } */
    rowState: [],

    isHomeRoute() {
      const hash = location.hash || "";
      const path = hash.startsWith("#") ? hash.slice(1) : location.pathname.replace(/^.*\/web/i, "");
      const [route, query] = path.split("?");
      const clean = (route || "/").replace(/\/+$/, "") || "/";
      if (!["/", "/home", "/home.html"].includes(clean.toLowerCase())) return false;
      const tab = new URLSearchParams(query || "").get("tab");
      if (tab && tab !== "0") return false;
      if (Remote.tv) return true; // Jellyfins Reiter sind dort ausgeblendet
      // Tab-Wechsel (z. B. "Favoriten") ändert nicht immer die URL.
      const activeTab = Array.from(document.querySelectorAll(".headerTabs .emby-tab-button-active, .skinHeader .emby-tab-button-active")).find(isVisible);
      return !activeTab || !activeTab.dataset.index || activeTab.dataset.index === "0";
    },

    build() {
      const root = el("div", "skyfin-home", {
        "data-theme": Design.theme(),
        "data-backdrop": CONFIG.backdropStyle,
        "data-view": "home",
      });
      root.style.setProperty("--skyfin-kb", `${CONFIG.sliderIntervalSeconds + 4}s`);
      root.style.setProperty("--skyfin-logo-scale", String((CONFIG.logoScalePercent || 100) / 100));
      Design.apply(root);
      const main = el("main", "skyfin-main");
      if (CONFIG.sliderEnabled || CONFIG.hoverHeaderEnabled) main.appendChild(Hero.build());
      else root.classList.add("no-header");
      this.rowsEl = el("div", "skyfin-rows");
      this.rowsEl.addEventListener("scroll", () => this.foldHeader(), { passive: true });
      main.appendChild(this.rowsEl);
      this.pageEl = el("div", "skyfin-page");
      new MutationObserver(() => root.classList.toggle("has-grid", Boolean(this.pageEl.querySelector(".skyfin-gridwrap")))).observe(this.pageEl, { childList: true, subtree: true });
      root.append(Hero.buildBackground(), main, this.pageEl, Nav.build(), BackNav.build());
      if (CONFIG.showClock) root.appendChild(Clock.build());
      this.root = root;
    },

    /** Kino-Layout: Beim Blättern in den Reihen macht der große Kopfbereich Platz, ganz oben kommt er zurück. */
    foldHeader() {
      const root = this.root;
      const rows = this.rowsEl;
      if (!root || !rows) return;
      const folded = root.dataset.folded === "on";
      if (CONFIG.homeLayout !== "Cinema") {
        if (folded) delete root.dataset.folded;
        return;
      }
      if (!folded && rows.scrollTop > 24) {
        // Nur einklappen, wenn danach noch etwas zu scrollen bleibt; sonst spränge die Ansicht hin und her.
        if (rows.scrollHeight - rows.clientHeight > window.innerHeight * 0.4) root.dataset.folded = "on";
      } else if (folded && rows.scrollTop <= 2) delete root.dataset.folded;
    },

    /** Karten je Layout: Banner und Kino zeigen Titel, Restzeit und „Neu“ im Bild, Kompakt verkleinert die Karten. */
    rowView(view, row) {
      if (CONFIG.homeLayout === "Compact") return { ...view, heightDp: Math.round((view.heightDp || 172) * 0.78) };
      if (CONFIG.homeLayout !== "Banner" && CONFIG.homeLayout !== "Cinema") return view;
      const out = { ...view, overlay: true };
      // Weiterschauen als breite Bildkarten mit Restzeit und Fortschritt.
      if (row && ["ContinueWatching", "ContinueWatchingCombined", "NextUp"].includes(row.type)) {
        Object.assign(out, {
          aspectRatio: "WIDE",
          episodeAspectRatio: "WIDE",
          imageType: "THUMB",
          episodeImageType: "THUMB",
          heightDp: Math.round((view.heightDp || 172) * 0.82),
        });
      }
      return out;
    },

    /** Gemeinsame Hülle (Hintergrund, Menü, Uhr) für Startseite und Skyfin-Seiten. */
    ensureShell(view) {
      if (!this.root) this.build();
      if (this.root.parentElement !== document.body) document.body.appendChild(this.root);
      if (!this.shown) {
        this.shown = true;
        Clock.start();
        document.documentElement.classList.add("skyfin-home-active");
      }
      setBoot(false);
      this.root.dataset.view = view;
      const html = document.documentElement;
      html.classList.toggle("skyfin-hide-native", view === "home" && CONFIG.hideNativeHomeSections);
      html.classList.toggle("skyfin-cover", view !== "native");
      html.classList.toggle("skyfin-native", view === "native");
      this.placeNative();
      const s = session();
      if (s && Nav.loadedFor !== s.userId) {
        this.views(s)
          .then((views) => Nav.load(s, views))
          .catch((error) => console.warn("[Skyfin] Menü konnte nicht geladen werden", error));
      }
    },

    /** Platz neben dem Menü für Jellyfins eigene Seiten. Auf dem Handy liegt es unten und braucht keinen (600px wie in skyfin.css). */
    placeNative() {
      const html = document.documentElement;
      if (!this.root || !html.classList.contains("skyfin-native")) return;
      const below = window.matchMedia("(max-width: 600px)").matches;
      html.style.setProperty("--skyfin-native-offset", `${below ? 0 : this.root.offsetWidth}px`);
    },

    views(s) {
      if (!this.viewsPromise || this.viewsUser !== s.userId) {
        this.viewsUser = s.userId;
        this.viewsPromise = API.views(s.userId)
          .then(itemsOf)
          .catch((error) => {
            this.viewsPromise = null;
            throw error;
          });
      }
      return this.viewsPromise;
    },

    activate() {
      const wasActive = this.active;
      if (!wasActive) {
        Pages.reset();
        if (this.pageEl) this.pageEl.replaceChildren();
      }
      this.ensureShell("home");
      this.active = true;
      Nav.select("home");
      if (!wasActive && Hero.root) {
        const pending = this.pendingSlides;
        this.pendingSlides = null;
        Hero.shownId = "";
        if (pending) {
          Hero.setSlides(pending);
          this.prefetchDeck();
        } else if (Hero.slides.length) Hero.go(Hero.index, false);
        else if (this.firstItem) Hero.show(this.firstItem, "hover");
      }
      const s = session();
      const key = s ? s.userId : "";
      // Neu laden nur beim Zurückkommen (andere Seite, Player, Tab wieder sichtbar), nicht während man auf der Startseite ist.
      const stale = (!wasActive || this.refreshWanted) && Date.now() - this.loadedAt > 45000;
      if (key && (key !== this.loadedFor || stale) && !this.loading) {
        this.refreshWanted = false;
        this.loading = this.load(s).finally(() => (this.loading = null));
      }
    },

    deactivate() {
      this.active = false;
      HeroTrailer.stop();
      Preview.hide();
      if (!this.shown) return;
      this.shown = false;
      Clock.stop();
      Pages.reset();
      document.documentElement.classList.remove("skyfin-home-active", "skyfin-hide-native", "skyfin-cover", "skyfin-native");
      setBoot(false);
      if (this.root) this.root.remove();
    },

    /** Alles, wovon abhängt, was die Startseite zeigen darf und wie. Passt es nicht, gilt der gemerkte Stand nicht. */
    print() {
      const { cacheKey, version, ...config } = CONFIG;
      return JSON.stringify([window.__skyfin.version, config, Lang.current, Lang.content(), Kids.key(), Kids.policyPrint]);
    },

    async load(s) {
      const userChanged = this.loadedFor !== s.userId;
      // Ein neuerer Durchlauf löst einen laufenden ab, sonst überschreibt der ältere das Ergebnis.
      const run = (this.loadRun = (this.loadRun || 0) + 1);
      const outdated = () => run !== this.loadRun;
      this.loadedFor = s.userId;
      this.loadedAt = Date.now();
      this.complete = false;
      if (userChanged) this.arrange([]);
      this.root.classList.add("is-loading");
      try {
        // Was nicht voneinander abhängt, läuft gleichzeitig.
        const remembered = this.rowState.length ? null : HomeCache.read(s.userId);
        const viewsLoading = this.views(s);
        viewsLoading.catch(noop);
        // Beides muss vor den Reihen feststehen, sonst zeigt die Kinderansicht Titel über der Altersgrenze.
        await Kids.ready();
        if (outdated()) return;
        const configLoading = loadRowConfig(s.userId, viewsLoading);
        configLoading.catch(noop);
        const kidsKey = (this.kidsKey = Kids.key());
        const print = (this.shownPrint = this.print());
        const kidsChanged = this.slidesKey !== kidsKey;
        if (kidsChanged) {
          this.nextDeck = null;
          this.upcoming = [];
        }
        let wantSlides = CONFIG.sliderEnabled && (userChanged || kidsChanged || !Hero.slides.length);

        const saved = await remembered;
        if (outdated()) return;
        let slidesSaved = false;
        if (saved && saved.print === print) {
          slidesSaved = wantSlides && saved.slides.length > 0;
          this.showSaved(saved, s, kidsKey, slidesSaved);
          if (slidesSaved) wantSlides = false;
        }
        const badges = NewEpisodes.load(s.userId).catch((error) => console.warn("[Skyfin] Neue Folgen nicht abrufbar", error));
        const slidesLoading = wantSlides
          ? this.loadSlides(s.userId).then((slides) => {
              if (outdated()) return;
              this.slidesKey = kidsKey;
              if (slides.length) this.useSlides(slides);
              else Hero.slides = [];
            })
          : Promise.resolve();
        slidesLoading.catch(noop);

        const views = await viewsLoading;
        const config = withCinemaRow(await configLoading);
        if (outdated()) return;
        const ctx = (this.rowCtx = { userId: s.userId, libraries: this.libraries(views), removedNextUp: config.removedNextUp });
        this.arrange(config.rows);
        const state = this.rowState;
        state.forEach((entry) => this.placeWaiting(entry));
        badges.then(() => {
          // „Neue Folgen“ kommt später als die Karten: nur die Reihen neu zeichnen, in denen sich dadurch etwas ändert.
          if (!outdated()) this.rowState.forEach((entry) => entry.shown && this.place(entry, entry.shown));
        });
        await Promise.all(
          state.map(async (entry) => {
            const loading = loadRowTitled(entry.row, ctx).catch((error) => {
              console.warn("[Skyfin] Reihe fehlgeschlagen", entry.row.type, error);
              return undefined;
            });
            if (entry.arrived) entry.arrived(loading);
            let result = await loading;
            if (outdated()) return;
            if (entry.saved && result && entry.look === this.look(entry) && this.isRandom(entry.row)) {
              // Zufallsreihen nicht vor den Augen austauschen: die neue Auswahl gilt ab dem nächsten Öffnen.
              entry.next = result;
              result = await this.stillThere(entry, ctx);
              if (outdated()) return;
            } else entry.next = null;
            entry.saved = false;
            this.place(entry, result);
          })
        );
        await slidesLoading;
        await badges;
        if (outdated()) return;
        this.complete = true;
        this.showFirst();
        if (slidesSaved) this.checkSlides(s.userId, outdated).catch(noop);
        if (Hero.slides.length) this.prefetchDeck();
        this.saveSoon();
        GenreCards.preload(s, views).catch(() => {});
        performance.mark("skyfin-home");
        console.info(`[Skyfin] Startseite geladen (${config.source}, ${this.rowsEl.children.length} Reihen)`);
      } catch (error) {
        if (outdated()) return;
        console.error("[Skyfin] Startseite konnte nicht geladen werden", error);
        this.loadedAt = 0;
        if (!this.rowsEl.children.length) {
          // Jellyfins eigene Startseite springt ein und braucht ab jetzt wieder echte Daten.
          NativeHome.off = true;
          this.deactivate();
        }
      } finally {
        if (!outdated()) this.root.classList.remove("is-loading");
      }
    },

    libraries: (views) => new Map(views.map((view) => [normId(view.Id), view])),

    /** Stellt die Reihen in die gewünschte Folge. Was schon dasteht, bleibt stehen. */
    arrange(rows) {
      const old = this.rowState.slice();
      const state = rows.map((row) => {
        const key = JSON.stringify(row);
        const at = old.findIndex((entry) => entry.key === key);
        return at >= 0 ? old.splice(at, 1)[0] : { key, row, section: null, shown: null };
      });
      old.forEach((entry) => entry.section && entry.section.remove());
      let next = null;
      for (let i = state.length - 1; i >= 0; i--) {
        const section = state[i].section;
        if (!section) continue;
        if (section.nextSibling !== next) this.rowsEl.insertBefore(section, next);
        next = section;
      }
      this.rowState = state;
    },

    insert(entry, section) {
      const old = entry.section;
      if (old && old.isConnected) old.replaceWith(section);
      else {
        const next = this.rowState.slice(this.rowState.indexOf(entry) + 1).find((later) => later.section && later.section.isConnected);
        this.rowsEl.insertBefore(section, next ? next.section : null);
      }
      entry.section = section;
    },

    /** Diese Reihen sind fast immer gefüllt und bekommen einen Platzhalter, damit beim ersten Laden nichts springt. */
    EXPECTED: new Set(["ContinueWatching", "ContinueWatchingCombined", "RecentlyAdded", "RecentlyReleased", "Genres", "Studios", "Suggestions", "ByParent", "Filter", "GetItems"]),

    placeWaiting(entry) {
      if (entry.section || !this.EXPECTED.has(entry.row.type)) return;
      const view = this.rowView(entry.row.viewOptions, entry.row);
      const section = createWaitingRow(view);
      this.insert(entry, section);
    },

    /** Alles außer den Daten, was das Aussehen einer Reihe bestimmt. */
    look(entry) {
      return this.shownPrint + JSON.stringify(this.rowView(entry.row.viewOptions, entry.row));
    },

    content(result) {
      const posters = SERVER_CONFIG.titleTranslation === "All" ? result.items.map((item) => Titles.poster(item.Id)) : 0;
      return JSON.stringify([result.title, result.items, result.moreHref, result.playOnClick, result.tabs, result.activeTab, posters], (key, value) =>
        key === "__set" ? Boolean(value) : value
      );
    },

    badges: (result) => result.items.map((item) => NewEpisodes.count(item)).join(),

    /** Zeigt das Ergebnis einer Reihe, aber nur, wenn sich gegenüber dem Gezeigten etwas geändert hat. undefined = Abfrage fehlgeschlagen. */
    place(entry, result) {
      const look = this.look(entry);
      if (result === undefined && entry.shown && entry.look === look) return;
      if (!result || !result.items || !result.items.length) {
        if (entry.section) entry.section.remove();
        entry.section = entry.shown = null;
        return;
      }
      const badges = this.badges(result);
      if (entry.shown && entry.section && entry.look === look && entry.badges === badges && this.content(entry.shown) === this.content(result)) return;
      const old = entry.section;
      const fresh = createRow(result, rowDisplay(result, this.rowView(entry.row.viewOptions, entry.row)));
      const left = old ? old.querySelector(".skyfin-row-scroller").scrollLeft : 0;
      const focused = old && old.contains(document.activeElement) ? document.activeElement.dataset.item : "";
      if (old && Preview.card && old.contains(Preview.card)) Preview.hide();
      this.insert(entry, fresh);
      if (left) fresh.querySelector(".skyfin-row-scroller").scrollLeft = left;
      if (focused) {
        const card = fresh.querySelector(`.skyfin-card[data-item="${CSS.escape(focused)}"]`);
        if (card) card.focus({ preventScroll: true });
      }
      Object.assign(entry, { shown: result, look, badges });
    },

    isRandom(row) {
      if (row.type === "Filter") return FilterRows.clean(row.filter).sort === "Random";
      return row.type === "Suggestions" || (["ByParent", "GetItems"].includes(row.type) && /Random/.test(JSON.stringify(row)));
    },

    /** Die gemerkten Titel einer Zufallsreihe auf den neuesten Stand bringen; Gelöschtes und nicht mehr Passendes fällt heraus. */
    async stillThere(entry, ctx) {
      const shown = entry.shown;
      if (!shown) return entry.next;
      const ids = shown.items.map((item) => item.Id);
      const data = await API.items(ctx.userId, { ...baseQuery(), Ids: ids.join(","), Limit: ids.length }).catch(() => null);
      if (!data) return undefined;
      const found = new Map(itemsOf(data).map((item) => [item.Id, item]));
      let items = ids.map((id) => found.get(id)).filter(Boolean);
      if (entry.row.type === "Filter") {
        const filter = FilterRows.clean(entry.row.filter);
        items = items.filter((item) => FilterRows.matches(item, filter));
      }
      // Ist zu viel weggefallen, doch gleich die neue Auswahl nehmen.
      return items.length * 2 < ids.length ? entry.next : { ...shown, items };
    },

    /** Der Stand vom letzten Mal, sofort nach dem Öffnen. Danach ersetzt load() nur, was sich geändert hat. */
    showSaved(saved, s, kidsKey, withSlides) {
      const ctx = { userId: s.userId, libraries: this.libraries(saved.views), removedNextUp: {} };
      if (NewEpisodes.userId !== s.userId) NewEpisodes.map = new Map(saved.badges);
      Titles.saved = new Map(saved.posters);
      this.arrange(saved.rows.map((entry) => entry.row));
      this.rowState.forEach((entry, i) => {
        if (entry.row.type === "Genres") {
          // Die Bilder der Genre-Karten merkt sich Stash selbst.
          this.placeWaiting(entry);
          const print = this.shownPrint;
          loadRowTitled(entry.row, ctx)
            .then((result) => !entry.shown && print === this.shownPrint && this.rowState.includes(entry) && this.place(entry, result))
            .catch(noop);
          return;
        }
        const result = HomeCache.revive(entry, saved.rows[i].result);
        if (!result) return;
        entry.saved = true;
        this.place(entry, result);
      });
      if (withSlides) {
        this.slideUserId = s.userId;
        this.slidesKey = kidsKey;
        this.useSlides(saved.slides);
      } else if (!CONFIG.sliderEnabled) this.showFirst();
      this.root.classList.remove("is-loading");
    },

    useSlides(slides) {
      if (!this.active) this.pendingSlides = slides;
      else if (Hero.root) Hero.setSlides(slides);
    },

    /** Ohne Slider (oder ohne passende Titel) steht der erste Titel der Startseite im Kopfbereich. */
    showFirst() {
      const first = this.rowState.flatMap((entry) => (entry.shown ? entry.shown.items : [])).find((item) => item.__kind !== "genre" && item.__kind !== "cinema");
      this.firstItem = first || null;
      if (!first || !this.active || (Hero.root && Hero.slides.length)) return;
      if (Hero.root) Hero.show(first, "hover");
      else if (Hero.shownId !== first.Id) {
        Hero.shownId = first.Id;
        Hero.showBackdrop(first);
      }
    },

    /** Gemerkte Slider-Titel prüfen: Gelöschtes fliegt heraus, Merken und Fortschritt werden nachgetragen. */
    async checkSlides(userId, outdated) {
      const slides = this.pendingSlides || Hero.slides;
      const data = await API.items(userId, { ...baseQuery(), Ids: slides.map((item) => item.Id).join(","), Limit: slides.length });
      if (outdated() || slides !== (this.pendingSlides || Hero.slides)) return;
      const found = new Map(itemsOf(data).map((item) => [item.Id, item]));
      const fresh = slides.map((item) => found.get(item.Id)).filter((item) => item && !(CONFIG.sliderOnlyUnplayed && item.UserData && item.UserData.Played));
      if (JSON.stringify(fresh.map((item) => [item.Id, item.UserData])) === JSON.stringify(slides.map((item) => [item.Id, item.UserData]))) return;
      const all = fresh.length ? fresh : await this.loadSlides(userId);
      if (!outdated()) this.useSlides(all);
    },

    saveSoon() {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.save(), 1500);
    },

    save() {
      if (!this.complete || !this.rowCtx || !Kids.policyPrint || this.shownPrint !== this.print()) return;
      const rows = this.rowState
        .filter((entry) => entry.shown)
        .map((entry) => ({ row: entry.row, result: entry.row.type === "Genres" ? null : HomeCache.pack(entry.next || entry.shown) }));
      const deck = this.nextDeck && this.nextDeck.length > 1 ? this.nextDeck : this.pendingSlides || Hero.slides;
      const slides = CONFIG.sliderEnabled ? deck.slice(0, Hero.slideLimit()) : [];
      // Das erste Kopfbild fürs nächste Mal schon jetzt holen.
      if (slides[0]) warmImages([backdropOf(slides[0]), logoOf(slides[0])].filter(Boolean));
      const ids = rows.flatMap((entry) => (entry.result ? entry.result.items.map((item) => item.Id) : []));
      HomeCache.write(this.rowCtx.userId, {
        print: this.shownPrint,
        time: Date.now(),
        views: [...this.rowCtx.libraries.values()],
        rows,
        slides,
        badges: [...NewEpisodes.map],
        posters: ids.filter((id) => Titles.known.get(id)).map((id) => [id, Titles.known.get(id)]),
      });
    },

    /** Lädt nur die Reihen der genannten Typen neu; die übrigen und die Scrollposition bleiben stehen. */
    async refreshRows(types) {
      const state = this.rowState;
      const ctx = this.rowCtx;
      if (!state.length || !ctx || !this.rowsEl || this.loading) return;
      await Promise.all(
        state.map(async (entry) => {
          if (!types.has(entry.row.type)) return;
          const result = await loadRowTitled(entry.row, ctx).catch((error) => {
            console.warn("[Skyfin] Reihe konnte nicht aktualisiert werden", entry.row.type, error);
            return undefined;
          });
          if (this.rowState === state) this.place(entry, result);
        })
      );
      this.loadedAt = Date.now();
      this.saveSoon();
    },

    async fetchPool(userId) {
      const types = [CONFIG.sliderIncludeMovies && "Movie", CONFIG.sliderIncludeSeries && "Series"].filter(Boolean);
      if (!types.length) return [];
      const data = await API.items(userId, {
        ...baseQuery(),
        IncludeItemTypes: types.join(","),
        Recursive: true,
        HasOverview: true,
        ImageTypes: "Backdrop",
        IsPlayed: CONFIG.sliderOnlyUnplayed ? false : undefined,
        SortBy: "Random",
        Limit: Math.min(150, Math.max(40, CONFIG.sliderItemCount * 4)),
      });
      return itemsOf(data).filter(Kids.allow);
    },

    async loadSlides(userId) {
      this.slideUserId = userId;
      this.slidePool = await this.fetchPool(userId);
      const items = this.pickSlides([]);
      if (items[0]) Palette.load(backdropOf(items[0], 160));
      return items;
    },

    /** Weitere Titel im Hintergrund holen, damit der nächste Pfeilklick nicht warten muss. */
    prefetchDeck() {
      // Liegt das nächste Set schon bereit, nicht bei jedem Slide-Wechsel erneut beim Server fragen.
      if (!this.slideUserId || this.deckLoading || (this.nextDeck && this.nextDeck.length > 1)) return;
      this.deckLoading = true;
      const seen = new Set((Hero.slides || []).map((item) => item.Id));
      this.fetchPool(this.slideUserId)
        .then((items) => {
          const fresh = shuffle((items || []).filter((item) => item && !seen.has(item.Id)));
          if (fresh.length) {
            this.slidePool = items;
            this.upcoming = fresh;
            const deck = this.pickSlides(Hero.slides || []);
            if (deck.length > 1) this.nextDeck = deck;
            this.saveSoon();
          }
        })
        .catch(() => {})
        .finally(() => {
          this.deckLoading = false;
        });
    },

    /** Zufällige Auswahl aus dem Pool, möglichst ohne die gerade gezeigten Titel. */
    pickSlides(current) {
      const count = Math.max(1, CONFIG.sliderItemCount);
      const pool = this.slidePool || [];
      const shown = new Set((current || []).map((item) => item.Id));
      const fresh = shuffle(pool.filter((item) => item && !shown.has(item.Id)));
      const rest = shuffle(pool.filter((item) => item && shown.has(item.Id)));
      return fresh.concat(rest).slice(0, count);
    },

    /**
     * Am Ende eines Durchlaufs das vorgeladene Set zeigen.
     * Es beginnt nie mit dem Bild, das gerade läuft oder den letzten Durchlauf eröffnet hat.
     */
    nextSlides() {
      if (!CONFIG.sliderEnabled) return false;
      const previous = Hero.slides || [];
      const showingId = previous[Hero.index] && previous[Hero.index].Id;
      const openerId = previous[0] && previous[0].Id;
      let next = (this.nextDeck && this.nextDeck.length > 1 ? this.nextDeck : this.pickSlides(previous)).slice();
      this.nextDeck = null;
      const sameOrder =
        next.length === previous.length && next.every((item, i) => previous[i] && item.Id === previous[i].Id);
      if (next.length > 1 && (sameOrder || next[0].Id === showingId || next[0].Id === openerId)) {
        next = shuffle(next);
        let guard = next.length;
        while (guard-- && next.length > 1 && (next[0].Id === showingId || next[0].Id === openerId)) next.push(next.shift());
      }
      if (next.length < 2) return false;
      Hero.setSlides(next);
      this.prefetchDeck();
      return true;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Skyfin-Seiten: Details, Staffeln, Bibliotheken                      */
  /* ------------------------------------------------------------------ */

  const noop = () => {};

  const setBackdrop = (item) => {
    if (!item) return;
    Hero.shownId = item.Id;
    Hero.showBackdrop(item);
  };

  const setBackdropSoon = debounce(setBackdrop, 220);

  const formatTimestamp = (ticks) => {
    const total = Math.floor((ticks || 0) / 1e7);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = String(total % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  };

  const PERSON_ROLE = L({ Director: "Regie", Writer: "Drehbuch", Producer: "Produktion", Composer: "Musik", GuestStar: "Gaststar" });

  /** Runde Personenkarte. */
  const createPersonCard = (person) => {
    const card = el("a", "skyfin-person", { href: detailsHref(person), title: person.Name || "" });
    const frame = el("div", "skyfin-person-img");
    if (person.PrimaryImageTag) {
      frame.appendChild(
        el("img", "", {
          src: imageUrl(person.Id, "Primary", { tag: person.PrimaryImageTag, maxHeight: 240 }),
          alt: "",
          loading: "lazy",
          decoding: "async",
        })
      );
    } else {
      frame.appendChild(icon("person"));
    }
    card.append(frame, el("div", "skyfin-person-name", { text: person.Name || "" }));
    const role = person.Role || PERSON_ROLE[person.Type] || "";
    if (role) card.appendChild(el("div", "skyfin-person-role", { text: role }));
    return card;
  };

  const createChapterCard = (item, chapter, index) => {
    const card = el("a", "skyfin-card skyfin-chapter", { href: "#", title: chapter.Name || "" });
    card.style.setProperty("--skyfin-ratio", String(16 / 9));
    const frame = el("div", "skyfin-card-frame");
    if (chapter.ImageTag) {
      frame.appendChild(
        el("img", "skyfin-card-img", {
          src: imageUrl(item.Id, "Chapter", { index, tag: chapter.ImageTag, maxWidth: 480 }),
          alt: "",
          loading: "lazy",
        })
      );
    } else {
      frame.classList.add("is-empty");
    }
    card.appendChild(frame);
    const text = el("div", "skyfin-card-text");
    text.append(
      el("div", "skyfin-card-title", { text: chapter.Name || T`Kapitel ${index + 1}` }),
      el("div", "skyfin-card-sub", { text: formatTimestamp(chapter.StartPositionTicks) })
    );
    card.appendChild(text);
    card.addEventListener("click", (e) => {
      e.preventDefault();
      playItems([item.Id], chapter.StartPositionTicks || 0, playChoice(item));
    });
    return card;
  };

  /** Runder Knopf, dessen Beschriftung bei Hover/Fokus ausklappt. */
  const xButton = (iconName, label, onClick, opts = {}) => {
    const b = el(opts.href ? "a" : "button", "skyfin-xbtn", {
      type: opts.href ? undefined : "button",
      href: opts.href,
      target: opts.target,
      rel: opts.target ? "noopener" : undefined,
      title: label,
      "aria-label": label,
    });
    if (opts.primary) b.classList.add("is-primary");
    if (opts.active) b.classList.add("is-active");
    b.append(icon(iconName), el("span", "skyfin-xbtn-label", { text: label }));
    if (onClick) {
      b.addEventListener("click", (e) => {
        e.preventDefault();
        onClick(b);
      });
    }
    return b;
  };

  const formatBytes = (bytes) => {
    if (!bytes) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / 1024 ** i).toLocaleString(Lang.locale(), { maximumFractionDigits: i > 2 ? 2 : 0 })} ${units[i]}`;
  };

  const formatBitrate = (bps) => (bps ? T`${(bps / 1e6).toLocaleString(Lang.locale(), { maximumFractionDigits: 1 })} Mbit/s` : "");

  /** Zugriff auf Module des Jellyfin-Web-Bundles (webpack). */
  const Bundle = {
    req: null,

    require() {
      if (this.req) return this.req;
      try {
        const key = Object.keys(window).find((k) => k.startsWith("webpackChunk") && Array.isArray(window[k]));
        if (key) window[key].push([[Symbol("skyfin")], {}, (r) => (this.req = r)]);
      } catch (error) {
        console.warn("[Skyfin] Jellyfin-Bundle nicht erreichbar", error);
      }
      return this.req;
    },

    find(test, pick) {
      const req = this.require();
      if (!req || !req.m) return null;
      for (const id of Object.keys(req.m)) {
        let src = "";
        try {
          src = Function.prototype.toString.call(req.m[id]);
        } catch (error) {
          continue;
        }
        if (!test(src)) continue;
        try {
          const found = pick(req(id));
          if (found) return found;
        } catch (error) {
          console.warn("[Skyfin] Jellyfin-Modul nicht ladbar", error);
        }
      }
      return null;
    },
  };

  /** Sprache der Jellyfin-Oberfläche aus den Plugin-Einstellungen, solange der Nutzer keine eigene gewählt hat. */
  const Language = {
    done: false,
    tries: 0,

    apply() {
      const forced = CONFIG.uiLanguage;
      if (!forced || this.done || this.tries >= 10) return;
      this.tries++;
      const exported = (mod, test) => Object.values(mod || {}).find((value) => value && typeof value === "object" && test(value));
      const globalize = Bundle.find(
        (src) => src.includes("updateCurrentCulture") && src.includes("getCurrentLocale"),
        (mod) => exported(mod, (v) => typeof v.updateCurrentCulture === "function")
      );
      const settings = Bundle.find(
        (src) => src.includes("dateTimeLocale") && src.includes("setUserInfo"),
        (mod) => exported(mod, (v) => typeof v.language === "function" && typeof v.dateTimeLocale === "function")
      );
      if (!globalize || !settings) return;
      this.done = true;
      const own = settings.language;
      settings.language = function (value) {
        if (value !== undefined) return own.call(this, value);
        // Eine in Skyfin gewählte Sprache gilt auch für Jellyfins Menüs, sonst geht die dort gewählte vor.
        return (UserPrefs.data.language && CONFIG.uiLanguage) || own.call(this) || forced;
      };
      globalize.updateCurrentCulture();
    },
  };

  const LANG_ALIASES = { ger: "de", fre: "fr", dut: "nl", chi: "zh", cze: "cs", gre: "el", per: "fa", rum: "ro", slo: "sk", alb: "sq", arm: "hy", baq: "eu", bur: "my", geo: "ka", ice: "is", mac: "mk", mao: "mi", may: "ms", tib: "bo", wel: "cy" };
  let langNames = null;
  const SUB_CODECS = { subrip: "SRT", srt: "SRT", ass: "ASS", ssa: "SSA", pgssub: "PGS", dvdsub: "VobSub", dvd_subtitle: "VobSub", mov_text: "MOV-Text", webvtt: "WebVTT", dvbsub: "DVB" };

  const languageName = (code) => {
    if (!code) return "";
    const key = code.toLowerCase();
    if (key === "und" || key === "mis") return "";
    try {
      if (!langNames) langNames = new Intl.DisplayNames([Lang.current], { type: "language" });
      return langNames.of(LANG_ALIASES[key] || key) || code;
    } catch (error) {
      return code;
    }
  };

  /** Spurbezeichnung in der Sprache der Oberfläche statt der englischen DisplayTitle vom Server. */
  const streamLabel = (stream) => {
    const lang = languageName(stream.Language);
    const parts = [lang || T("Unbekannt")];
    let title = (stream.Title || "").trim();
    // Manche Dateien tragen den Dateinamen als Spurtitel ("Film.2009.DE.EN.AC3.1080p.mkv"): der sagt nichts.
    if (/\.(mkv|mp4|m4v|avi|ts|mov)$/i.test(title) || (title.length > 40 && !/\s/.test(title))) title = "";
    if (title && title.toLowerCase() !== lang.toLowerCase()) parts.push(title);
    if (stream.Type === "Audio") {
      parts.push(Detail.audioCodec(stream.Codec, stream.Profile) || (stream.Codec || "").toUpperCase());
      const layout = (stream.ChannelLayout || "").toLowerCase();
      parts.push(layout === "stereo" ? T("Stereo") : layout === "mono" ? T("Mono") : stream.ChannelLayout || (stream.Channels ? T`${stream.Channels} Kanäle` : ""));
    } else {
      parts.push(SUB_CODECS[(stream.Codec || "").toLowerCase()] || (stream.Codec || "").toUpperCase());
    }
    if (stream.IsDefault) parts.push(T("Standard"));
    if (stream.IsForced) parts.push(T("Erzwungen"));
    if (stream.IsHearingImpaired) parts.push(T("Hörgeschädigte"));
    if (stream.IsExternal) parts.push(T("Extern"));
    // Der Dateititel nennt Codec und Kanäle oft schon selbst ("Dolby Digital 5.1").
    const inTitle = title.toLowerCase();
    return parts.filter((part, index) => part && (index < 2 || !inTitle || !inTitle.includes(String(part).toLowerCase()))).join(" · ");
  };

  /** Informationen-Bereich der Detailseite: Details, Medien und Links als Karten (über den Darstellern). */
  const InfoSection = {
    facts(item) {
      const isEpisode = item.Type === "Episode";
      const people = (type) => (item.People || []).filter((p) => p.Type === type).map((p) => p.Name);
      return [
        [T("Originaltitel"), item.OriginalTitle && item.OriginalTitle !== item.Name ? item.OriginalTitle : ""],
        [isEpisode ? T("Ausgestrahlt") : T("Veröffentlicht"), formatDate(item.PremiereDate)],
        [T("Status"), item.Type === "Series" ? (item.Status === "Ended" ? T`Beendet${item.EndDate ? ` (${new Date(item.EndDate).getFullYear()})` : ""}` : item.Status === "Continuing" ? T("Laufend") : "") : ""],
        [T("Laufzeit"), item.RunTimeTicks ? formatDuration(item.RunTimeTicks) : ""],
        [T("Altersfreigabe"), item.OfficialRating || ""],
        [T("Bewertung"), item.CommunityRating ? `${item.CommunityRating.toFixed(1)} / 10` : ""],
        [T("Kritiker"), item.CriticRating ? `${item.CriticRating} %` : ""],
        [T("Genres"), (item.Genres || []).join(", ")],
        [T("Studios"), (item.Studios || []).map((x) => x.Name).join(", ")],
        [T("Regie"), people("Director").join(", ")],
        [T("Drehbuch"), people("Writer").join(", ")],
        [T("Produktion"), people("Producer").slice(0, 6).join(", ")],
        [T("Musik"), people("Composer").join(", ")],
        [T("Hinzugefügt"), formatDate(item.DateCreated)],
      ].filter(([, value]) => value);
    },

    card(iconName, title) {
      const card = el("div", "skyfin-info-card");
      const head = el("div", "skyfin-info-head");
      head.append(icon(iconName), el("h3", "skyfin-info-h", { text: title }));
      card.appendChild(head);
      return card;
    },

    chips(values, className = "") {
      const row = el("div", "skyfin-info-chips");
      values.filter(Boolean).forEach((value) => row.appendChild(el("span", `skyfin-info-chip ${className}`.trim(), { text: value })));
      return row;
    },

    detailsCard(item) {
      const facts = this.facts(item);
      const links = item.ExternalUrls || [];
      if (!facts.length && !links.length) return null;
      const card = this.card("info", T("Details"));
      if (facts.length) {
        const dl = el("dl", "skyfin-info-facts");
        facts.forEach(([label, value]) => {
          const fact = el("div", "skyfin-info-fact");
          fact.append(el("dt", "", { text: label }), el("dd", "", { text: String(value) }));
          dl.appendChild(fact);
        });
        card.appendChild(dl);
        if (CONFIG.streamsPlace === "Details")
          StreamingHint.load(item)
            .then((list) => list.length && dl.appendChild(StreamingHint.fact(list)))
            .catch(() => {});
      }
      if (links.length) {
        const row = el("div", "skyfin-info-links");
        links.forEach((link) => {
          const a = el("a", "skyfin-info-link", { href: link.Url, target: "_blank", rel: "noopener" });
          a.append(el("span", "", { text: link.Name }), icon("open_in_new"));
          row.appendChild(a);
        });
        card.appendChild(row);
      }
      return card;
    },

    mediaCard(item, source, index, count) {
      const streams = source.MediaStreams || item.MediaStreams || [];
      const video = streams.find((x) => x.Type === "Video");
      const audio = streams.filter((x) => x.Type === "Audio");
      const subs = streams.filter((x) => x.Type === "Subtitle");
      const title = count > 1 ? source.Name || T`Version ${index + 1}` : T("Medien");
      const card = this.card("movie", title);
      const fps = video && (video.RealFrameRate || video.AverageFrameRate);
      card.appendChild(
        this.chips([
          video && Detail.resolution(video.Width, video.Height, video.IsInterlaced),
          video && (video.Codec || "").toUpperCase(),
          video && Detail.hdr(video),
          video && video.Width ? `${video.Width}×${video.Height}` : "",
          fps ? `${Math.round(fps * 100) / 100} fps` : "",
          (source.Container || "").toUpperCase(),
          formatBytes(source.Size),
          formatBitrate(source.Bitrate),
        ])
      );
      const group = (iconName, label, values) => {
        if (!values.length) return;
        const box = el("div", "skyfin-info-group");
        const h = el("div", "skyfin-info-sub");
        h.append(icon(iconName), el("span", "", { text: `${label} (${values.length})` }));
        box.append(h, el("ul", "skyfin-info-list"));
        values.forEach((value) => box.lastChild.appendChild(el("li", "", { text: value })));
        card.appendChild(box);
      };
      group("volume_up", T("Audio"), audio.map(streamLabel));
      group("subtitles", T("Untertitel"), subs.map(streamLabel));
      return card;
    },

    build(item) {
      const sources = (item.MediaSources || []).slice(0, 3);
      const cards = [this.detailsCard(item), ...sources.map((source, i) => this.mediaCard(item, source, i, sources.length))].filter(Boolean);
      if (!cards.length) return null;
      const section = el("section", "skyfin-row skyfin-info");
      const grid = el("div", "skyfin-info-grid");
      grid.append(...cards);
      section.append(el("h2", "skyfin-row-title", { text: T("Informationen") }), grid);
      return section;
    },
  };

  /** "Mehr": Jellyfins eigenes Kontextmenü (Sammlung, Playlist, Metadaten, Bilder, Untertitel, …) aus dem Web-Bundle. */
  const NativeMenu = {
    mod: undefined,

    find() {
      if (this.mod) return this.mod;
      this.mod = Bundle.find(
        (src) => src.includes("getCommands") && src.includes("editsubtitles") && src.includes("identify"),
        (mod) => (typeof mod.show === "function" ? mod : null)
      );
      if (!this.mod) console.warn("[Skyfin] Jellyfin-Kontextmenü nicht gefunden");
      return this.mod;
    },

    async open(item, s, anchor) {
      const mod = this.find();
      if (!mod) {
        location.hash = `#/details?id=${item.Id}${s.serverId ? `&serverId=${s.serverId}` : ""}&native=1`;
        return;
      }
      let full = item;
      let user = null;
      try {
        [full, user] = await Promise.all([API.item(s.userId, item.Id).catch(() => item), window.ApiClient.getCurrentUser()]);
      } catch (error) {
        console.warn("[Skyfin] Benutzer für Kontextmenü nicht geladen", error);
        return;
      }
      let result;
      try {
        result = await mod.show({
          item: full,
          positionTo: anchor,
          user,
          play: false,
          queue: false,
          playAllFromHere: false,
          queueAllFromHere: false,
          shuffle: false,
          instantMix: false,
          cancelTimer: false,
          record: false,
          deleteItem: full.CanDelete === true,
          share: true,
        });
      } catch (error) {
        return;
      }
      if (result && result.deleted) history.back();
      else if (result && result.updated) Pages.reload();
    },
  };

  /**
   * Auswahl von Version, Tonspur und Untertitel vor dem Abspielen. Erscheint nur, wenn es etwas zu wählen gibt.
   * Die Wahl liegt in item.__play und geht nur dann an den Player, wenn sie vom Standard abweicht.
   */
  const createPlayOptions = (item) => {
    const sources = (item.MediaSources || []).filter((source) => source && source.Id);
    if (!PLAYABLE.has(item.Type) || !sources.length) return null;
    const box = el("div", "skyfin-playopts");
    const select = (iconName, label, options, value, onChange) => {
      const wrap = el("label", "skyfin-playopt", { title: label });
      const node = el("select", "skyfin-select", { "aria-label": label });
      options.forEach(([optionValue, text]) => node.appendChild(el("option", "", { value: String(optionValue), text })));
      node.value = String(value);
      node.addEventListener("change", () => onChange(node.value));
      wrap.append(icon(iconName), node);
      return wrap;
    };
    const render = () => {
      const chosen = item.__play || {};
      const source = sources.find((x) => x.Id === chosen.mediaSourceId) || sources[0];
      const streams = source.MediaStreams || [];
      const audio = streams.filter((x) => x.Type === "Audio");
      const subs = streams.filter((x) => x.Type === "Subtitle");
      const defaultAudio = AudioPref.index(source);
      const defaultSub = source.DefaultSubtitleStreamIndex ?? -1;
      const set = (patch) => {
        item.__play = { ...(item.__play || {}), ...patch };
        render();
      };
      const parts = [];
      if (sources.length > 1) {
        parts.push(
          select("movie", T("Version"), sources.map((x, i) => [x.Id, x.Name || T`Version ${i + 1}`]), source.Id, (value) =>
            // Andere Datei, andere Spuren: Ton und Untertitel zurück auf deren Standard.
            set({ mediaSourceId: value, audioStreamIndex: undefined, subtitleStreamIndex: undefined })
          )
        );
      }
      if (audio.length > 1) {
        parts.push(
          select("volume_up", T("Tonspur"), audio.map((x) => [x.Index, streamLabel(x)]), chosen.audioStreamIndex ?? defaultAudio, (value) =>
            set({ audioStreamIndex: Number(value) })
          )
        );
      }
      if (subs.length) {
        parts.push(
          select(
            "subtitles",
            T("Untertitel"),
            [[-1, T("Aus")], ...subs.map((x) => [x.Index, streamLabel(x)])],
            chosen.subtitleStreamIndex ?? defaultSub,
            (value) => set({ subtitleStreamIndex: Number(value) })
          )
        );
      }
      box.replaceChildren(...parts);
      box.hidden = !parts.length;
    };
    render();
    return box.childElementCount ? box : null;
  };

  /**
   * Trailer in einem Fenster über der Seite. Quellen: die Trailer-Links, die Jellyfin zum Titel gespeichert
   * hat, und – mit TMDb-Schlüssel in den Einstellungen – die Videoliste von TMDb (über /Skyfin/trailers).
   * Abgespielt wird immer von YouTube; gespeichert oder heruntergeladen wird nichts.
   */
  const Trailers = {
    node: null,
    onKey: null,

    youtubeId(url) {
      const match = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i.exec(url || "");
      return match ? match[1] : "";
    },

    /** Titelarten, die überhaupt Trailer haben. */
    supports(item) {
      return Boolean(CONFIG.trailersEnabled && item && (item.Type === "Movie" || item.Type === "Series"));
    },

    /** Karten aus Reihen bringen die Trailer-Felder nicht mit: der Knopf wird angeboten, gesucht wird beim Klick. */
    offered(item) {
      return this.supports(item);
    },

    /** Für vollständig geladene Titel (Detailseite): nur anbieten, wenn es eine Quelle gibt. */
    available(item) {
      if (!this.supports(item)) return false;
      if ((item.RemoteTrailers || []).some((trailer) => this.youtubeId(trailer.Url))) return true;
      return Boolean(CONFIG.tmdbTrailers && item.ProviderIds && item.ProviderIds.Tmdb);
    },

    async find(item) {
      const s = session();
      let full = item;
      if (s && (!item.ProviderIds || !item.RemoteTrailers)) {
        full = (await API.item(s.userId, item.Id).catch(() => null)) || item;
      }
      const list = [];
      const add = (key, name) => {
        if (key && !list.some((video) => video.key === key)) list.push({ key, name: name || "" });
      };
      const tmdbId = full.ProviderIds && full.ProviderIds.Tmdb;
      if (CONFIG.tmdbTrailers && tmdbId) {
        const lang = Lang.content();
        const found = await getJson("Skyfin/trailers", { tmdbId, type: full.Type === "Series" ? "tv" : "movie", lang }).catch(() => null);
        if (Array.isArray(found)) found.forEach((video) => add(video.key, video.name));
        else if (found && found.error) console.warn("[Skyfin] TMDb-Abfrage für Trailer fehlgeschlagen, Status", found.error);
      }
      (full.RemoteTrailers || []).forEach((trailer) => add(this.youtubeId(trailer.Url), trailer.Name));
      return list;
    },

    close() {
      if (this.node) this.node.remove();
      this.node = null;
      if (this.onKey) document.removeEventListener("keydown", this.onKey, true);
      this.onKey = null;
    },

    async open(item) {
      this.close();
      HeroTrailer.stop();
      const backdrop = el("div", "skyfin-trailer", { role: "dialog", "aria-modal": "true", "aria-label": `${TEXT.trailer}: ${item.Name || ""}` });
      const box = el("div", "skyfin-trailer-box");
      const head = el("div", "skyfin-trailer-head");
      const title = el("div", "skyfin-trailer-title", { text: item.Name || TEXT.trailer });
      const close = el("button", "skyfin-trailer-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      const stage = el("div", "skyfin-trailer-stage");
      stage.appendChild(el("div", "skyfin-trailer-message", { text: TEXT.trailerLoading }));
      const foot = el("div", "skyfin-trailer-foot");
      box.append(head, stage, foot);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => {
        if (e.target === backdrop) this.close();
      });
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      document.body.appendChild(backdrop);
      this.node = backdrop;
      close.focus();

      const videos = await this.find(item);
      if (this.node !== backdrop) return;
      if (!videos.length) {
        stage.firstChild.textContent = TEXT.trailerNone;
        return;
      }

      const chips = el("div", "skyfin-trailer-chips");
      const link = el("a", "skyfin-trailer-link", { target: "_blank", rel: "noopener" });
      link.append(icon("open_in_new"), el("span", "", { text: TEXT.trailerOnYoutube }));
      const play = (index) => {
        const video = videos[index];
        stage.innerHTML = "";
        stage.appendChild(
          el("iframe", "skyfin-trailer-frame", {
            src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.key)}?autoplay=1&rel=0&modestbranding=1`,
            title: video.name || TEXT.trailer,
            allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
            allowfullscreen: "",
            referrerpolicy: "strict-origin-when-cross-origin",
          })
        );
        link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(video.key)}`;
        Array.from(chips.children).forEach((chip, i) => chip.classList.toggle("is-active", i === index));
      };
      if (videos.length > 1) {
        videos.forEach((video, index) => {
          const chip = el("button", "skyfin-trailer-chip", { type: "button", text: video.name || `${TEXT.trailer} ${index + 1}`, title: video.name || "" });
          chip.addEventListener("click", () => play(index));
          chips.appendChild(chip);
        });
      }
      foot.append(chips, link);
      play(0);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Trailer im Kopfbereich                                              */
  /* ------------------------------------------------------------------ */

  /**
   * Spielt den Trailer stumm im Kopfbereich, wenn ein Titel ein paar Sekunden gezeigt wird.
   * Der Slider wartet, bis der Trailer zu Ende ist, und geht dann weiter.
   */
  const HeroTrailer = {
    timer: 0,
    watchdog: 0,
    wrap: null,
    frame: null,
    itemId: "",
    playing: false,
    videos: [],
    tries: 0,
    bound: false,
    soundBtn: null,

    get sound() {
      return sessionStorage.getItem("skyfin_trailer_sound") === "1";
    },
    set sound(on) {
      sessionStorage.setItem("skyfin_trailer_sound", on ? "1" : "0");
    },

    enabled() {
      return Boolean(CONFIG.heroTrailer && CONFIG.trailersEnabled);
    },

    canPlay() {
      return !ScreenLock.root && Home.active && Home.shown && document.visibilityState === "visible" && !Trailers.node && !document.getElementById("skyfin-playback-cover");
    },

    bind() {
      if (this.bound) return;
      this.bound = true;
      window.addEventListener("message", (e) => this.onMessage(e));
      document.addEventListener("visibilitychange", () => document.visibilityState !== "visible" && this.stop());
    },

    /** Hover: nur solange die Maus auf dem Kopfbereich liegt. Auto: jeder gezeigte Titel. */
    onHover() {
      return CONFIG.heroTrailerMode !== "Auto";
    },

    cache: new Map(),

    /** Bei Folgen läuft der Trailer der Serie. */
    targetOf(item) {
      return item.Type === "Episode" && item.SeriesId ? { Id: item.SeriesId, Type: "Series", Name: item.SeriesName } : item;
    },

    /** Trailer-Liste je Titel nur einmal holen (der Server fragt TMDb ohnehin mit Zwischenspeicher). */
    videosOf(target) {
      if (!this.cache.has(target.Id)) {
        const promise = Trailers.find(target).catch(() => []);
        this.cache.set(target.Id, promise);
        if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value);
      }
      return this.cache.get(target.Id);
    },

    schedule(item) {
      this.stop();
      this.lastItem = item || null;
      if (!this.enabled() || !item || !Hero.root) return;
      const target = this.targetOf(item);
      if (!Trailers.supports(target)) return;
      const hover = this.onHover();
      if (hover && !Hero.paused) {
        // Liste schon jetzt holen, damit es beim Darüberfahren schnell geht.
        clearTimeout(this.prefetchTimer);
        this.prefetchTimer = setTimeout(() => Hero.shownId === item.Id && this.videosOf(target), 800);
        return;
      }
      this.bind();
      const id = item.Id;
      this.itemId = id;
      const wanted = Math.max(1, Number(CONFIG.heroTrailerDelaySeconds) || 5) * 1000;
      let delay = wanted;
      if (hover) {
        // Unsichtbar schon fast sofort laden; sichtbar wird er frühestens nach der eingestellten Zeit.
        delay = 400;
        this.minShowAt = Date.now() + wanted;
      } else {
        this.minShowAt = 0;
        // Im Slider spätestens eine Sekunde vor dem nächsten Wechsel starten, sonst käme der Trailer nie dran.
        if (CONFIG.sliderEnabled && !Hero.hoverItem && Hero.slides.length > 1) {
          delay = Math.min(delay, Math.max(1000, (Number(CONFIG.sliderIntervalSeconds) || 8) * 1000 - 1000));
        }
      }
      this.timer = setTimeout(async () => {
        const videos = await this.videosOf(target);
        if (this.itemId !== id || Hero.shownId !== id || !this.canPlay() || !videos.length) return;
        this.videos = videos;
        this.tries = 0;
        this.mount();
      }, delay);
    },

    host() {
      if (!Hero.root) return null;
      if (CONFIG.homeLayout === "Banner") return Hero.root.querySelector(".skyfin-banner-media");
      if (!Hero.bg || CONFIG.backdropStyle === "None") return null;
      return Hero.bg.querySelector(".skyfin-bg-image");
    },

    mount() {
      const host = this.host();
      const video = this.videos[this.tries];
      if (!host || !video) return this.stop();
      this.unmount();
      const wrap = el("div", "skyfin-hero-video", { "aria-hidden": "true" });
      const query = buildQuery({
        autoplay: 1,
        mute: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        enablejsapi: 1,
        origin: location.origin,
      });
      const frame = el("iframe", "", {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.key)}${query}`,
        title: video.name || TEXT.trailer,
        allow: "autoplay; encrypted-media",
        tabindex: "-1",
        referrerpolicy: "strict-origin-when-cross-origin",
      });
      frame.addEventListener("load", () => {
        this.post({ event: "listening", id: 1, channel: "widget" });
      });
      wrap.appendChild(frame);
      host.appendChild(wrap);
      this.wrap = wrap;
      this.frame = frame;
      // Kommt nach 12 Sekunden kein Bild (gesperrt, offline), bleibt es beim Standbild.
      clearTimeout(this.watchdog);
      this.watchdog = setTimeout(() => !this.playing && this.next(), 12000);
    },

    post(message) {
      try {
        if (this.frame && this.frame.contentWindow) this.frame.contentWindow.postMessage(JSON.stringify(message), "*");
      } catch (error) {
        /* Rahmen schon weg */
      }
    },

    command(func, args = []) {
      this.post({ event: "command", func, args });
    },

    onMessage(e) {
      if (!this.frame || e.source !== this.frame.contentWindow) return;
      let data = e.data;
      try {
        if (typeof data === "string") data = JSON.parse(data);
      } catch (error) {
        return;
      }
      if (!data || typeof data !== "object") return;
      if (data.event === "onReady") {
        if (this.sound) this.command("unMute");
        // Startet von selbst (autoplay). Ein zusätzliches „playVideo“ zeigt YouTubes Pause-Symbol mit Ladelinie;
        // nur nachhelfen, wenn der Browser den Start blockiert hat.
        clearTimeout(this.kick);
        this.kick = setTimeout(() => !this.playing && this.wrap && this.command("playVideo"), 2500);
        return;
      }
      if (data.event === "onError") return this.next();
      let state = null;
      if (data.event === "onStateChange") state = data.info;
      if (data.event === "infoDelivery" && data.info) {
        if (typeof data.info.playerState === "number") state = data.info.playerState;
        // Kurz vor Schluss aufhören: YouTube zeigt sonst am Ende Vorschläge an.
        const { currentTime, duration } = data.info;
        if (this.playing && duration > 5 && currentTime >= duration - 1.2) return this.ended();
        // YouTube zeigt in den ersten Sekunden Titelleiste und Ladebalken: erst danach einblenden.
        if (this.playing && currentTime >= 3.2) this.show();
      }
      if (state === 1) this.started();
      else if (state === 0 && this.playing) this.ended();
    },

    started() {
      if (this.playing || !this.wrap) return;
      if (!this.canPlay()) return this.stop();
      clearTimeout(this.watchdog);
      clearTimeout(this.kick);
      this.playing = true;
      // Erst einblenden, wenn YouTubes Startanzeige (Titelleiste, Ladebalken) verschwunden ist:
      // sobald der Player 3 Sekunden Spielzeit meldet, spätestens nach 5 Sekunden.
      clearTimeout(this.reveal);
      this.reveal = setTimeout(() => this.show(), 5000);
      Hero.root.classList.add("is-trailer");
      clearInterval(Hero.timer);
    },

    show() {
      clearTimeout(this.reveal);
      if (!this.wrap || !this.playing || this.wrap.classList.contains("is-playing")) return;
      const wait = (this.minShowAt || 0) - Date.now();
      if (wait > 0) {
        this.reveal = setTimeout(() => this.show(), wait);
        return;
      }
      this.wrap.classList.add("is-playing");
      this.showSoundButton();
    },

    showSoundButton() {
      const actions = Hero.root && Hero.root.querySelector(".skyfin-header-actions");
      if (!actions) return;
      if (this.soundBtn) this.soundBtn.remove();
      const button = el("button", "skyfin-btn skyfin-btn-icon skyfin-trailer-sound", { type: "button" });
      const render = () => {
        button.replaceChildren(icon(this.sound ? "volume_up" : "volume_off"));
        button.title = this.sound ? T("Ton aus") : T("Ton an");
        button.setAttribute("aria-label", button.title);
      };
      render();
      button.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.sound = !this.sound;
        this.command(this.sound ? "unMute" : "mute");
        if (this.sound) this.command("setVolume", [60]);
        render();
      });
      actions.appendChild(button);
      this.soundBtn = button;
    },

    next() {
      this.tries++;
      if (this.tries < Math.min(this.videos.length, 3) && this.canPlay()) this.mount();
      else this.stop();
    },

    /** Maus kommt auf den Kopfbereich bzw. verlässt ihn. */
    enter() {
      if (this.onHover() && this.lastItem && !this.itemId && !this.playing) this.schedule(this.lastItem);
    },

    leave() {
      if (this.onHover()) this.stop();
    },

    ended() {
      if (this.onHover()) return this.stop();
      const fromSlider = Hero.root && Hero.root.dataset.source === "slider" && !Hero.hoverItem;
      if (fromSlider && CONFIG.sliderEnabled && Hero.slides.length > 1 && Home.active) {
        Hero.go(Hero.index + 1, false);
      } else {
        this.stop();
      }
    },

    unmount() {
      clearTimeout(this.watchdog);
      clearTimeout(this.kick);
      clearTimeout(this.reveal);
      const wrap = this.wrap;
      this.wrap = null;
      this.frame = null;
      if (!wrap) return;
      wrap.classList.remove("is-playing");
      setTimeout(() => wrap.remove(), 700);
    },

    stop() {
      clearTimeout(this.timer);
      this.itemId = "";
      const wasPlaying = this.playing;
      this.playing = false;
      this.unmount();
      if (this.soundBtn) this.soundBtn.remove();
      this.soundBtn = null;
      if (Hero.root) Hero.root.classList.remove("is-trailer");
      if (wasPlaying && Hero.root && !Hero.hoverItem && Home.active) Hero.restartTimer();
    },
  };

  /* ------------------------------------------------------------------ */
  /* Was schau ich heute? (Zufallsauswahl mit Filtern)                   */
  /* ------------------------------------------------------------------ */

  const Picker = {
    node: null,
    onKey: null,
    pool: [],
    shown: new Set(),
    genres: null,
    KEY: "skyfin_pick_filters",
    DEFAULTS: { kind: "Both", genre: "", length: "", fsk: "", rating: "", unseen: true },
    US_RATINGS: { G: 0, "TV-Y": 0, "TV-G": 0, "TV-Y7": 6, PG: 6, "TV-PG": 6, "PG-13": 12, "TV-14": 12, R: 16, "TV-MA": 16, "NC-17": 18 },

    filters() {
      try {
        return { ...this.DEFAULTS, ...(JSON.parse(localStorage.getItem(this.KEY) || "{}") || {}) };
      } catch (error) {
        return { ...this.DEFAULTS };
      }
    },

    save(filters) {
      localStorage.setItem(this.KEY, JSON.stringify(filters));
    },

    /** Altersfreigabe als Zahl (FSK-12, DE-12, 12, PG-13 …); unbekannt = null. */
    age(rating) {
      if (!rating) return null;
      const text = String(rating).trim().toUpperCase();
      if (text in this.US_RATINGS) return this.US_RATINGS[text];
      const match = /(\d{1,2})/.exec(text);
      return match ? Number(match[1]) : null;
    },

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    async loadGenres(s) {
      await Kids.ready();
      if (this.genres && this.genresFor === Kids.key()) return this.genres;
      const data = await getJson("Genres", { userId: s.userId, IncludeItemTypes: "Movie,Series", Recursive: true, SortBy: "SortName" }).catch(() => null);
      this.genresFor = Kids.key();
      const genres = await Kids.facets(s.userId, itemsOf(data), "Genres", {}).catch(() => []);
      this.genres = genres.map((genre) => ({ id: genre.Id, name: genre.Name })).filter((genre) => genre.id && genre.name);
      return this.genres;
    },

    async fetch(s, f) {
      const types = f.kind === "Movie" ? "Movie" : f.kind === "Series" ? "Series" : "Movie,Series";
      const query = { ...baseQuery(), IncludeItemTypes: types, Recursive: true, SortBy: "Random", Limit: Kids.more(120) };
      if (f.genre) query.GenreIds = f.genre;
      if (f.unseen) query.IsPlayed = false;
      if (f.rating) query.MinCommunityRating = Number(f.rating);
      const items = itemsOf(await API.items(s.userId, query));
      const maxAge = f.fsk === "" ? null : Number(f.fsk);
      return items.filter((item) => {
        if (!Kids.allow(item)) return false;
        if (maxAge != null) {
          const age = this.age(item.OfficialRating);
          if (age == null || age > maxAge) return false;
        }
        if (f.length && item.Type === "Movie") {
          const minutes = (item.RunTimeTicks || 0) / 600000000;
          if (!minutes) return false;
          if (f.length === "90" && minutes > 95) return false;
          if (f.length === "120" && minutes > 125) return false;
          if (f.length === "long" && minutes < 120) return false;
        }
        return true;
      });
    },

    async open() {
      const s = session();
      if (!s || this.node) return;
      HeroTrailer.stop();
      const f = this.filters();
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick", { role: "dialog", "aria-modal": "true", "aria-label": T("Was schau ich heute?") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("casino"), el("h2", "", { text: T("Was schau ich heute?") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);

      let changed = () => {};
      const bar = el("div", "skyfin-pick-filters");
      const seg = el("div", "skyfin-pick-seg", { role: "group", "aria-label": T("Art") });
      [["Both", T("Beides")], ["Movie", T("Filme")], ["Series", T("Serien")]].forEach(([value, text]) => {
        const button = el("button", "skyfin-pick-segbtn", { type: "button", text, "data-value": value });
        button.classList.toggle("is-active", f.kind === value);
        button.addEventListener("click", () => {
          f.kind = value;
          seg.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === button));
          changed();
        });
        seg.appendChild(button);
      });
      const select = (key, label, options) => {
        const wrap = el("label", "skyfin-pick-select");
        const control = el("select", "", { "aria-label": label });
        options.forEach(([value, text]) => control.appendChild(el("option", "", { value, text })));
        control.value = String(f[key] ?? "");
        if (control.value !== String(f[key] ?? "")) control.value = "";
        control.addEventListener("change", () => {
          f[key] = control.value;
          changed();
        });
        wrap.append(control, icon("expand_more"));
        return wrap;
      };
      const genreWrap = select("genre", T("Genre"), [["", T("Alle Genres")]]);
      const unseen = el("label", "skyfin-pick-check");
      const unseenBox = el("input", "", { type: "checkbox" });
      unseenBox.checked = Boolean(f.unseen);
      unseenBox.addEventListener("change", () => {
        f.unseen = unseenBox.checked;
        changed();
      });
      unseen.append(unseenBox, el("span", "", { text: T("Nur Ungesehenes") }));
      bar.append(
        seg,
        genreWrap,
        select("length", T("Länge"), [["", T("Jede Länge")], ["90", T("Bis 90 Min.")], ["120", T("Bis 2 Std.")], ["long", T("Über 2 Std.")]]),
        select("fsk", T("Altersfreigabe"), [["", T("Jede Freigabe")], ["0", T("Bis FSK 0")], ["6", T("Bis FSK 6")], ["12", T("Bis FSK 12")], ["16", T("Bis FSK 16")]]),
        select("rating", T("Bewertung"), [["", T("Jede Bewertung")], ["6", T("Ab 6 ★")], ["7", T("Ab 7 ★")], ["8", T("Ab 8 ★")]]),
        unseen
      );

      const stage = el("div", "skyfin-pick-stage");
      const foot = el("div", "skyfin-pick-foot");
      const count = el("span", "skyfin-pick-count");
      const roll = el("button", "skyfin-dv-btn is-primary skyfin-pick-roll", { type: "button" });
      roll.append(icon("casino"), el("span", "skyfin-xbtn-label", { text: T("Nochmal würfeln") }));
      foot.append(count, roll);
      box.append(head, bar, stage, foot);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape" || Trailers.node) return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      (Home.root || document.body).appendChild(backdrop);
      this.node = backdrop;
      roll.focus();

      this.loadGenres(s).then((genres) => {
        const control = genreWrap.querySelector("select");
        genres.forEach((genre) => control.appendChild(el("option", "", { value: genre.id, text: genre.name })));
        control.value = f.genre;
        if (control.value !== f.genre) {
          control.value = "";
          f.genre = "";
        }
      });

      let token = 0;
      const rollNow = async () => {
        const mine = ++token;
        roll.disabled = true;
        stage.classList.add("is-rolling");
        try {
          if (!this.pool.length) {
            stage.replaceChildren(el("div", "skyfin-pick-message", { text: T("Suche passende Titel …") }));
            const found = await this.fetch(s, f);
            if (mine !== token || !this.node) return;
            this.pool = found;
            // Länge und Freigabe werden erst hier gefiltert: dann ist die Zahl nur ein Ausschnitt und bleibt weg.
            const exact = !f.length && f.fsk === "";
            count.textContent = !exact || !found.length ? "" : found.length >= 100 ? T("Über 100 Titel passen") : T`${found.length} Titel passen`;
          }
          let candidates = this.pool.filter((item) => !this.shown.has(item.Id));
          if (!candidates.length && this.pool.length) {
            this.shown.clear();
            candidates = this.pool.slice();
          }
          if (!candidates.length) {
            stage.replaceChildren(el("div", "skyfin-pick-message", { text: T("Nichts gefunden. Lockere die Filter etwas.") }));
            return;
          }
          const pick = candidates[Math.floor(Math.random() * candidates.length)];
          this.shown.add(pick.Id);
          await this.spin(stage, candidates, mine, () => token);
          if (mine !== token || !this.node) return;
          stage.replaceChildren(this.result(pick));
        } catch (error) {
          console.warn("[Skyfin] Zufallsauswahl fehlgeschlagen", error);
          if (mine === token) stage.replaceChildren(el("div", "skyfin-pick-message", { text: T("Das hat nicht geklappt. Versuch es noch einmal.") }));
        } finally {
          if (mine === token) {
            roll.disabled = false;
            stage.classList.remove("is-rolling");
          }
        }
      };
      changed = () => {
        this.save(f);
        this.pool = [];
        this.shown.clear();
        rollNow();
      };
      roll.addEventListener("click", rollNow);
      this.pool = [];
      this.shown.clear();
      rollNow();
    },

    /** Kurzes Durchblättern der Poster, bevor das Ergebnis erscheint. */
    spin(stage, candidates, mine, current) {
      const posters = candidates
        .slice()
        .sort(() => Math.random() - 0.5)
        .slice(0, 12)
        .map((item) => cardImageOf(item, "PRIMARY", true, false))
        .filter(Boolean);
      if (CONFIG.reduceMotion || posters.length < 3) return Promise.resolve();
      const strip = el("div", "skyfin-pick-spin");
      const img = el("img", "", { alt: "" });
      strip.appendChild(img);
      stage.replaceChildren(strip);
      return new Promise((resolve) => {
        let i = 0;
        const step = () => {
          if (mine !== current() || !this.node) return resolve();
          img.src = posters[i % posters.length];
          i++;
          if (i >= 10) return setTimeout(resolve, 140);
          setTimeout(step, 60 + i * 14);
        };
        step();
      });
    },

    result(item) {
      const card = el("div", "skyfin-pick-result");
      const bg = backdropOf(item);
      if (bg) card.style.setProperty("--skyfin-pick-bg", `url("${bg}")`);
      const body = el("div", "skyfin-pick-body");
      const titleBox = el("div", "skyfin-pick-name");
      appendLogoOrTitle(titleBox, item, "skyfin-pick-heading");
      body.appendChild(titleBox);
      const chips = el("div", "skyfin-dv-chips");
      chips.append(...DetailView.chips(item));
      body.appendChild(chips);
      if (item.Overview) body.appendChild(el("p", "skyfin-pick-overview", { text: item.Overview }));
      const actions = el("div", "skyfin-dv-actions");
      const button = (iconName, label, onClick, primary) => {
        const b = el("button", `skyfin-dv-btn${primary ? " is-primary" : ""}`, { type: "button" });
        b.append(icon(iconName), el("span", "skyfin-xbtn-label", { text: label }));
        b.addEventListener("click", (e) => {
          e.preventDefault();
          onClick();
        });
        return b;
      };
      const resumable = item.UserData && item.UserData.PlaybackPositionTicks > 0;
      actions.appendChild(
        button(
          "play_arrow",
          resumable ? TEXT.resume : TEXT.play,
          () => {
            this.close();
            playItem(item);
          },
          true
        )
      );
      actions.appendChild(
        button("info", TEXT.details, () => {
          this.close();
          location.hash = detailsHref(item).replace(/^#/, "");
        })
      );
      if (Trailers.offered(item)) actions.appendChild(button("theaters", TEXT.trailer, () => Trailers.open(item)));
      body.appendChild(actions);
      card.appendChild(body);
      return card;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Demnächst im Kino (TMDb)                                            */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* Neue Folgen und Infokarte                                           */
  /* ------------------------------------------------------------------ */

  /** Zählt je Serie die in den letzten Tagen hinzugekommenen, ungesehenen Folgen. */
  const NewEpisodes = {
    map: new Map(),
    userId: "",
    loadedAt: 0,

    async load(userId) {
      if (!CONFIG.newEpisodeBadge) {
        this.map = new Map();
        return;
      }
      if (this.userId === userId && Date.now() - this.loadedAt < 120000) return;
      // Die Items-Abfrage kennt keine Untergrenze fürs Hinzufügedatum: neueste zuerst holen und selbst abschneiden.
      const data = await API.items(userId, {
        IncludeItemTypes: "Episode",
        Recursive: true,
        IsPlayed: false,
        SortBy: "DateCreated",
        SortOrder: "Descending",
        Fields: "SeriesId,DateCreated",
        EnableImages: false,
        EnableUserData: false,
        EnableTotalRecordCount: false,
        Limit: 400,
      });
      const since = Date.now() - newDays() * 864e5;
      const map = new Map();
      itemsOf(data).forEach((episode) => {
        if (!episode.SeriesId || (Date.parse(episode.DateCreated || "") || 0) < since) return;
        const id = normId(episode.SeriesId);
        map.set(id, (map.get(id) || 0) + 1);
      });
      this.map = map;
      this.userId = userId;
      this.loadedAt = Date.now();
    },

    /** Nur Serien, die es schon länger gibt: ganz neue Serien tragen ohnehin „Neu“. */
    count(item) {
      if (!CONFIG.newEpisodeBadge || !item || item.Type !== "Series") return 0;
      const created = Date.parse(item.DateCreated || "") || 0;
      if (!created || Date.now() - created < newDays() * 864e5) return 0;
      return this.map.get(normId(item.Id)) || 0;
    },
  };

  /** Infokarte: bleibt die Maus kurz auf einer Karte, klappt eine größere Karte mit Infos und Knöpfen auf. */
  const Preview = {
    node: null,
    card: null,
    timer: 0,
    hideTimer: 0,
    bound: false,

    enabled() {
      return CONFIG.cardPreview !== false && Boolean(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    },

    bind() {
      if (this.bound) return;
      this.bound = true;
      // Beim Scrollen (Seite oder Reihe) passt die Lage nicht mehr: schließen.
      document.addEventListener("scroll", (e) => this.node && !this.node.contains(e.target) && this.hide(), true);
      window.addEventListener("blur", () => this.hide());
      document.addEventListener("keydown", (e) => e.key === "Escape" && this.hide(), true);
    },

    schedule(card, item) {
      if (!this.enabled() || !item || !item.Id || (item.__kind && item.__kind !== "cinema")) return;
      this.bind();
      clearTimeout(this.timer);
      clearTimeout(this.hideTimer);
      if (this.card === card && this.node) return;
      this.timer = setTimeout(() => this.show(card, item), this.node ? 200 : 650);
    },

    leave() {
      clearTimeout(this.timer);
      clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => this.hide(), 160);
    },

    hide() {
      clearTimeout(this.timer);
      clearTimeout(this.hideTimer);
      if (this.node) this.node.remove();
      this.node = null;
      this.card = null;
    },

    show(card, item) {
      if (!card.isConnected || !Home.root || !Home.root.isConnected || CardMenu.node) return;
      this.hide();
      const rect = card.getBoundingClientRect();
      if (!rect.width) return;
      const box = el("div", "skyfin-preview", { "aria-hidden": "true" });
      if (item.__kind === "cinema") {
        this.fillCinema(box, item.__movie);
        this.place(box, card, rect);
        return;
      }
      const media = el("a", "skyfin-preview-media", { href: detailsHref(item), tabindex: "-1" });
      const image = backdropOf(item, 720) || cardImageOf(item, "THUMB", true, true);
      if (image) media.appendChild(el("img", "skyfin-preview-img", { src: image, alt: "", decoding: "async" }));
      const name = item.Type === "Episode" ? item.SeriesName || item.Name : item.Name;
      const logo = CONFIG.showLogos ? logoOf(item) : "";
      if (logo) {
        const img = el("img", "skyfin-preview-logo", { src: logo, alt: name || "" });
        img.addEventListener("error", () => img.replaceWith(el("div", "skyfin-preview-name", { text: name || "" })));
        media.appendChild(img);
      } else {
        media.appendChild(el("div", "skyfin-preview-name", { text: name || "" }));
      }
      const data = item.UserData || {};
      if (data.PlayedPercentage > 0 && data.PlayedPercentage < 100) {
        const track = el("div", "skyfin-card-track skyfin-preview-track");
        track.appendChild(el("span")).style.width = `${data.PlayedPercentage}%`;
        media.appendChild(track);
      }

      const body = el("div", "skyfin-preview-body");
      const actions = el("div", "skyfin-preview-actions");
      const round = (iconName, label, onClick, cls = "") => {
        const button = el("button", `skyfin-preview-btn ${cls}`.trim(), { type: "button", title: label, "aria-label": label, tabindex: "-1" });
        button.appendChild(icon(iconName));
        button.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick(button);
        });
        return button;
      };
      if (PLAYABLE.has(item.Type) || item.Type === "Series" || item.Type === "BoxSet" || item.Type === "Season") {
        actions.appendChild(
          round(
            "play_arrow",
            data.PlaybackPositionTicks > 0 ? TEXT.resume : TEXT.play,
            () => {
              this.hide();
              playItem(item);
            },
            "is-primary"
          )
        );
      }
      const fav = round(data.IsFavorite ? "check" : "add", data.IsFavorite ? T("Gemerkt") : T("Merken"), async (button) => {
        await toggleFavorite(item, button);
        const on = Boolean(item.UserData && item.UserData.IsFavorite);
        button.replaceChildren(icon(on ? "check" : "add"));
        button.title = on ? T("Gemerkt") : T("Merken");
      });
      fav.classList.toggle("is-active", Boolean(data.IsFavorite));
      actions.appendChild(fav);
      if (Trailers.offered(item)) actions.appendChild(round("theaters", TEXT.trailer, () => (this.hide(), Trailers.open(item))));
      const info = el("a", "skyfin-preview-btn skyfin-preview-more", { href: detailsHref(item), title: TEXT.details, "aria-label": TEXT.details, tabindex: "-1" });
      info.appendChild(icon("expand_more"));
      actions.appendChild(info);
      body.appendChild(actions);

      if (item.Type === "Episode") {
        body.appendChild(
          el("div", "skyfin-preview-episode", { text: `S${item.ParentIndexNumber ?? "?"} · E${item.IndexNumber ?? "?"} · ${item.Name || ""}` })
        );
      }
      const chips = el("div", "skyfin-dv-chips skyfin-preview-chips");
      chips.append(...DetailView.chips(item));
      body.appendChild(chips);
      if (item.__next) body.appendChild(el("div", "skyfin-preview-new", { text: Upcoming.sentence(item.__next) }));
      const fresh = NewEpisodes.count(item);
      if (fresh) body.appendChild(el("div", "skyfin-preview-new", { text: fresh === 1 ? T("1 neue Folge") : T`${fresh} neue Folgen` }));
      if (item.Genres && item.Genres.length) body.appendChild(el("div", "skyfin-preview-genres", { text: item.Genres.slice(0, 3).join(" · ") }));
      if (item.Overview) body.appendChild(el("p", "skyfin-preview-overview", { text: item.Overview }));
      box.append(media, body);

      this.place(box, card, rect);
    },

    /** Kleine Infokarte für Kino- und Streaming-Titel aus „Demnächst“. */
    fillCinema(box, movie) {
      const tv = movie.media === "tv";
      const media = el("div", "skyfin-preview-media is-clickable");
      const image = Cinema.img(movie.backdrop, "w780") || Cinema.img(movie.poster, "w342");
      if (image) media.appendChild(el("img", "skyfin-preview-img", { src: image, alt: "", decoding: "async" }));
      media.appendChild(el("div", "skyfin-preview-name", { text: movie.title || "" }));
      media.addEventListener("click", () => {
        this.hide();
        Cinema.open(movie);
      });

      const round = (iconName, label, onClick, cls = "") => {
        const button = el("button", `skyfin-preview-btn ${cls}`.trim(), { type: "button", title: label, "aria-label": label, tabindex: "-1" });
        button.appendChild(icon(iconName));
        button.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick(button);
        });
        return button;
      };
      const body = el("div", "skyfin-preview-body");
      const actions = el("div", "skyfin-preview-actions");
      if (CONFIG.trailersEnabled && CONFIG.tmdbTrailers) {
        actions.appendChild(
          round(
            "theaters",
            TEXT.trailer,
            () => {
              this.hide();
              Trailers.open({ Id: `tmdb-${movie.id}`, Name: movie.title, Type: tv ? "Series" : "Movie", ProviderIds: { Tmdb: String(movie.id) }, RemoteTrailers: [] });
            },
            "is-primary"
          )
        );
      }
      const bell = round(Reminders.has(movie) ? "notifications_active" : "notifications_none", T("Erinnern, wenn da"), async (button) => {
        button.disabled = true;
        try {
          const on = await Reminders.toggle(movie);
          button.replaceChildren(icon(on ? "notifications_active" : "notifications_none"));
          button.classList.toggle("is-active", on);
          button.title = on ? T("Erinnerung an") : T("Erinnern, wenn da");
          Toast.show(on ? T("Erinnerung gespeichert – du siehst den Titel oben, sobald er da ist") : T("Erinnerung entfernt"), on ? "notifications_active" : "notifications_off");
          document.querySelectorAll(`.skyfin-card[href*="/${tv ? "tv" : "movie"}/${movie.id}"] .skyfin-card-frame`).forEach((frame) => {
            const flag = frame.querySelector(".skyfin-remind-flag");
            if (on && !flag) frame.appendChild(el("span", "skyfin-remind-flag", { title: T("Erinnerung aktiv") })).appendChild(icon("notifications_active"));
            if (!on && flag) flag.remove();
          });
        } catch (error) {
          console.warn("[Skyfin] Erinnerung nicht gespeichert", error);
          Toast.show(T("Erinnerung konnte nicht gespeichert werden"), "error");
        } finally {
          button.disabled = false;
        }
      });
      bell.classList.toggle("is-active", Reminders.has(movie));
      if (Reminders.has(movie)) bell.title = T("Erinnerung an");
      actions.appendChild(bell);
      const more = round("expand_more", TEXT.details, () => {
        this.hide();
        Cinema.open(movie);
      }, "skyfin-preview-more");
      actions.appendChild(more);
      body.appendChild(actions);

      const when = [Cinema.dateText(movie.date, false, movie.media), movie.media ? movie.label : ""].filter(Boolean).join(" · ");
      if (when) body.appendChild(el("div", "skyfin-preview-new", { text: when }));
      const chips = el("div", "skyfin-dv-chips skyfin-preview-chips");
      const chip = (text, cls) => el("span", `skyfin-dv-chip${cls ? ` ${cls}` : ""}`, { text });
      if (movie.provider) {
        const provider = el("span", "skyfin-dv-chip skyfin-provider-chip");
        if (movie.providerLogo) provider.appendChild(el("img", "", { src: Cinema.img(movie.providerLogo, "w92"), alt: "" }));
        provider.appendChild(document.createTextNode(movie.provider));
        chips.appendChild(provider);
      }
      if (movie.date) chips.appendChild(chip(new Date(`${movie.date}T12:00:00`).toLocaleDateString(Lang.locale(), { day: "numeric", month: "short", year: "numeric" })));
      if (movie.fsk) {
        const fsk = chip(`FSK ${movie.fsk}`, "skyfin-dv-chip--fsk");
        fsk.dataset.fsk = String(movie.fsk);
        chips.appendChild(fsk);
      }
      if (movie.rating > 0) {
        const star = el("span", "skyfin-dv-chip skyfin-dv-chip--star");
        star.append(icon("star"), document.createTextNode(Number(movie.rating).toLocaleString(Lang.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })));
        chips.appendChild(star);
      }
      if (chips.childNodes.length) body.appendChild(chips);
      body.appendChild(el("p", "skyfin-preview-overview", { text: movie.overview || T("Noch keine Beschreibung vorhanden.") }));
      box.append(media, body);
    },

    place(box, card, rect) {
      if (!box.dataset.bound) {
        box.dataset.bound = "1";
        box.addEventListener("mouseenter", () => {
          clearTimeout(this.hideTimer);
          clearTimeout(Hero.resumeTimer);
        });
        box.addEventListener("mouseleave", () => {
          this.leave();
          Hero.leave();
        });
      }
      Home.root.appendChild(box);
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const margin = 12;
      const left = Math.min(Math.max(margin, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - margin);
      const top = Math.min(Math.max(margin, rect.top + rect.height / 2 - height / 2), window.innerHeight - height - margin);
      box.style.left = `${Math.round(left)}px`;
      box.style.top = `${Math.round(top)}px`;
      box.style.transformOrigin = `${Math.round(rect.left + rect.width / 2 - left)}px ${Math.round(rect.top + rect.height / 2 - top)}px`;
      this.node = box;
      this.card = card;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Kinderbereich                                                       */
  /* ------------------------------------------------------------------ */

  /**
   * Kinderansicht: verspieltes Design und nur Titel bis zur gewählten Altersfreigabe.
   * „Automatisch“ schaltet sie ein, wenn im Jellyfin-Konto ein Jugendschutz bis FSK 12 eingestellt ist.
   * Das ist eine Ansicht, keine Sperre: Schutz bietet nur der Jugendschutz des Jellyfin-Kontos.
   */
  const Kids = {
    policyMax: null,
    /** Alle Rechte des Kontos als Text: Ändert sich etwas, gilt der gemerkte Stand der Startseite nicht mehr. */
    policyPrint: "",
    userId: "",
    asked: null,

    /** Schon fragen, während Jellyfin noch lädt. Die Antwort zählt nur, wenn sich danach derselbe Nutzer meldet. */
    early() {
      const { UserId: userId, AccessToken: token } = storedServer() || {};
      if (!userId || !token) return;
      const answer = fetch(`${SCRIPT_BASE}../Users/Me`, { cache: "no-store", headers: { Authorization: `MediaBrowser Token="${token}"`, Accept: "application/json" } })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      this.asked = { userId, token, answer };
    },

    load(s) {
      if (!s || this.userId === s.userId) return Promise.resolve();
      if (!this.loading || this.loadingFor !== s.userId) {
        this.loadingFor = s.userId;
        const current = (this.loading = this.fetchPolicy(s).finally(() => {
          if (this.loading === current) this.loading = null;
        }));
      }
      return this.loading;
    },

    async fetchPolicy(s) {
      const asked = this.asked;
      this.asked = null;
      const early = asked && asked.userId === s.userId && asked.token === s.token ? await asked.answer : null;
      const user = early || (await request("GET", "Users/Me").catch(() => null));
      if (!user) return; // beim nächsten Laden erneut versuchen
      const { InvalidLoginAttemptCount, ...policy } = user.Policy || {};
      this.policyPrint = JSON.stringify(policy);
      const max = (user.Policy || {}).MaxParentalRating;
      this.policyMax = typeof max === "number" && max >= 0 ? max : null;
      this.userId = s.userId;
      if (Home.root) Design.apply(Home.root);
    },

    /** Erst wenn Einstellung und Jugendschutz bekannt sind, steht fest, was gezeigt werden darf. */
    async ready() {
      const s = session();
      if (s) await Promise.all([UserPrefs.ready(s.userId), this.load(s).catch(() => {})]);
    },

    active() {
      if (CONFIG.kidsMode === "On") return true;
      if (CONFIG.kidsMode === "Off") return false;
      return this.policyMax != null && this.policyMax <= 12;
    },

    /** Woran die Startseite erkennt, dass sich Ansicht oder Altersgrenze geändert haben. */
    key() {
      return this.active() ? `on:${this.maxAge()}` : "off";
    },

    maxAge() {
      if (CONFIG.kidsMode !== "On" && this.policyMax != null) return this.policyMax;
      const age = Number(CONFIG.kidsMaxAge);
      return Number.isFinite(age) ? age : 6;
    },

    /** Arten mit Altersfreigabe. Alles andere (Ordner, Bibliotheken, Genres, Personen …) bleibt immer sichtbar. */
    RATED: new Set(["Movie", "Series", "Season", "Episode", "BoxSet", "Video", "MusicVideo", "Trailer", "Program", "Recording", "LiveTvProgram", "TvChannel", "LiveTvChannel"]),

    /** Titel ohne bekannte Freigabe fallen heraus; Folgen und Staffeln tragen oft keine eigene, da zählt die Serie (siehe filter). */
    allow(item) {
      if (!item || !Kids.active() || item.__kind || !Kids.RATED.has(item.Type)) return true;
      const age = Picker.age(item.OfficialRating);
      if (age == null) return item.Type === "Episode" || item.Type === "Season";
      return age <= Kids.maxAge();
    },

    /** Altersfreigaben der Serien, zu denen Folgen und Staffeln gehören. */
    series: new Map(),

    async filter(userId, items) {
      if (!this.active()) return items;
      const ids = new Set();
      items.forEach((item) => {
        if (!item) return;
        if (item.Type === "Series") this.series.set(item.Id, item.OfficialRating || "");
        else if (item.SeriesId && !this.series.has(item.SeriesId)) ids.add(item.SeriesId);
      });
      const missing = [...ids].filter((id) => !this.series.has(id));
      for (let i = 0; i < missing.length; i += 80) {
        const part = missing.slice(i, i + 80);
        const query = { userId, Ids: part.join(","), Limit: part.length, EnableImages: false, EnableUserData: false };
        const data = await requestAny("GET", ["Items", `Users/${userId}/Items`], query).catch(() => null);
        itemsOf(data).forEach((series) => this.series.set(series.Id, series.OfficialRating || ""));
      }
      return items.filter((item) => {
        if (!this.allow(item)) return false;
        if (!item || (item.Type !== "Episode" && item.Type !== "Season")) return true;
        // Serie unbekannt: lieber weglassen.
        const age = Picker.age(this.series.get(item.SeriesId));
        return age != null && age <= this.maxAge();
      });
    },

    /** Antwort von Jellyfin durchsehen. __fetched = Anzahl vorher, fürs Weiterblättern. */
    async screen(userId, load) {
      await this.ready();
      const data = await load();
      if (!this.active() || !data) return data;
      if (Array.isArray(data)) return this.filter(userId, data);
      if (!Array.isArray(data.Items)) return data;
      return { ...data, Items: await this.filter(userId, data.Items), __fetched: data.Items.length };
    },

    /** Mehr holen, wenn danach gefiltert wird, damit Listen voll bleiben. */
    more: (limit) => (Kids.active() ? limit * 4 : limit),

    /** Genres und Studios ohne einen einzigen passenden Titel weglassen. */
    async facets(userId, list, kind, query) {
      if (!this.active() || !list.length) return list;
      const data = await API.items(userId, {
        ParentId: query.ParentId,
        IncludeItemTypes: query.IncludeItemTypes || "Movie,Series",
        Recursive: true,
        Fields: kind,
        EnableImages: false,
        EnableUserData: false,
        EnableTotalRecordCount: false,
      });
      const names = new Set(itemsOf(data).flatMap((item) => (item[kind] || []).map((entry) => String(entry.Name || entry).toLowerCase())));
      return list.filter((entry) => names.has(String(entry.Name || "").toLowerCase()));
    },

    /** Seite für einen Titel, der in der Kinderansicht nicht gezeigt wird (z. B. über einen alten Link). */
    blocked(body) {
      Hero.clearBackdrop();
      const box = el("div", "skyfin-empty skyfin-kids-blocked", { role: "status" });
      box.append(
        el("h1", "skyfin-page-title", { text: T("Nicht in der Kinderansicht") }),
        el("p", "", { text: T("Dieser Titel liegt über der eingestellten Altersgrenze oder hat keine Altersfreigabe.") }),
        el("a", "skyfin-prefs-primary", { href: "#/home", text: T("Zur Startseite") })
      );
      body.append(box);
      return true;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Kino-Erinnerung                                                     */
  /* ------------------------------------------------------------------ */

  /**
   * Gemerkte Kino- und Streaming-Titel. Sobald einer in der Bibliothek auftaucht (bei Serien: die erwartete Staffel),
   * erscheint er oben in „Jetzt verfügbar“. Gespeichert pro Nutzer auf dem Server (DisplayPreferences), also auf allen Geräten.
   */
  const Reminders = {
    list: [],
    loadedFor: "",
    ID: "skyfin-reminders",
    KEEP_DAYS: 30,

    url(s) {
      return `${s.server}/DisplayPreferences/${this.ID}${buildQuery({ userId: s.userId, client: "Skyfin" })}`;
    },

    async fetchDto(s) {
      const response = await fetch(this.url(s), { cache: "no-store", headers: { Authorization: authHeader(s), Accept: "application/json" } });
      if (!response.ok) throw new Error(`DisplayPreferences: ${response.status}`);
      return response.json();
    },

    async load() {
      const s = session();
      if (!s) return [];
      if (this.loadedFor === s.userId) return this.list;
      try {
        const dto = await this.fetchDto(s);
        const list = parseJson((dto.CustomPrefs || {}).list);
        this.list = Array.isArray(list) ? list.filter((entry) => entry && entry.id && entry.title) : [];
      } catch (error) {
        console.info("[Skyfin] Erinnerungen nicht abrufbar", error);
        this.list = [];
      }
      this.loadedFor = s.userId;
      return this.list;
    },

    async save() {
      const s = session();
      if (!s) return;
      const dto = await this.fetchDto(s);
      dto.CustomPrefs = { ...(dto.CustomPrefs || {}), list: JSON.stringify(this.list) };
      const response = await fetch(this.url(s), {
        method: "POST",
        headers: { Authorization: authHeader(s), "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      });
      if (!response.ok) throw new Error(`DisplayPreferences: ${response.status}`);
    },

    key(movie) {
      return `${movie.media === "tv" ? "tv" : "movie"}-${movie.id}`;
    },

    has(movie) {
      const key = this.key(movie);
      return this.list.some((entry) => this.key(entry) === key);
    },

    async toggle(movie) {
      await this.load();
      const key = this.key(movie);
      if (this.has(movie)) {
        this.list = this.list.filter((entry) => this.key(entry) !== key);
      } else {
        this.list = this.list.concat({
          id: movie.id,
          media: movie.media === "tv" ? "tv" : "movie",
          title: movie.title,
          originalTitle: movie.originalTitle || "",
          season: movie.season || 0,
          date: movie.date || "",
          addedAt: new Date().toISOString(),
        });
      }
      await this.save();
      return this.has(movie);
    },

    /** Sucht den Titel in der Bibliothek (Name, dann Originaltitel) und vergleicht die TMDb-Nummer. */
    async find(userId, entry) {
      const type = entry.media === "tv" ? "Series" : "Movie";
      for (const term of [entry.title, entry.originalTitle].filter((value, index, all) => value && all.indexOf(value) === index)) {
        const data = await API.items(userId, {
          ...baseQuery(),
          Fields: `${ITEM_FIELDS},ProviderIds`,
          SearchTerm: term,
          IncludeItemTypes: type,
          Recursive: true,
          Limit: 12,
        });
        const match = itemsOf(data).find((item) => item.ProviderIds && String(item.ProviderIds.Tmdb || item.ProviderIds.tmdb || "") === String(entry.id));
        if (!match) continue;
        if (type === "Series" && entry.season > 1) {
          const episodes = await API.items(userId, {
            ParentId: match.Id,
            IncludeItemTypes: "Episode",
            Recursive: true,
            ParentIndexNumber: entry.season,
            Limit: 1,
            EnableImages: false,
            EnableTotalRecordCount: false,
          });
          if (!itemsOf(episodes).length) return null;
        }
        return match;
      }
      return null;
    },

    /** Reihe „Jetzt verfügbar“: erinnerte Titel, die inzwischen da sind. */
    async row(ctx) {
      await this.load();
      if (!this.list.length) return null;
      let changed = false;
      const found = [];
      const now = Date.now();
      await runLimited(
        this.list.slice(0, 30).map((entry) => async () => {
          const item = await this.find(ctx.userId, entry).catch(() => null);
          if (!item) return;
          if (!entry.foundAt) {
            entry.foundAt = new Date().toISOString();
            changed = true;
          }
          const played = item.UserData && item.UserData.Played;
          const old = now - (Date.parse(entry.foundAt) || now) > this.KEEP_DAYS * 864e5;
          if (played || old) {
            entry.done = true;
            changed = true;
            return;
          }
          found.push({ ...item, __remind: true, __foundAt: entry.foundAt });
        }),
        4
      );
      if (changed) {
        this.list = this.list.filter((entry) => !entry.done);
        this.save().catch((error) => console.warn("[Skyfin] Erinnerungen nicht gespeichert", error));
      }
      if (!found.length) return null;
      found.sort((a, b) => String(b.__foundAt).localeCompare(String(a.__foundAt)));
      return { title: T("Jetzt verfügbar"), items: found };
    },
  };

  /* ------------------------------------------------------------------ */
  /* Filmwünsche                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Nutzer wünschen sich Filme und Serien, Administratoren antworten. Eine Zahl am Menüeintrag zeigt Neues: dem
   * Administrator offene Wünsche, dem Nutzer Antworten auf seine eigenen.
   */
  const Wishes = {
    data: null,
    node: null,

    enabled: () => Boolean(CONFIG.wishes) && !Kids.active(),

    async call(method, path, body) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/wishes${path}`, {
        method,
        cache: "no-store",
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      const answer = response.status === 204 ? {} : await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`wishes: ${response.status}`), { status: response.status, reason: answer.reason });
      return answer;
    },

    /** Einmal je Anmeldung nachsehen, ob es etwas Neues gibt. */
    async check() {
      this.data = null;
      if (!this.enabled()) return;
      try {
        this.data = await this.call("GET", "");
      } catch (error) {
        console.info("[Skyfin] Wünsche nicht abrufbar", error);
        return;
      }
      this.badge();
      const there = this.data.wishes.find((wish) => wish.news && wish.status === "there");
      if (there) Toast.show(T`Dein Wunsch „${there.title}“ ist da`, "movie");
    },

    badge() {
      const link = Nav.root && Nav.root.querySelector('.skyfin-nav-item[data-key="wishes"]');
      if (!link || !this.data) return;
      const count = this.data.open + this.data.news;
      let dot = link.querySelector(".skyfin-nav-badge");
      if (!count) {
        if (dot) dot.remove();
        return;
      }
      if (!dot) {
        dot = el("i", "skyfin-nav-badge");
        link.querySelector(".skyfin-nav-icon").appendChild(dot);
      }
      dot.textContent = count > 9 ? "9+" : String(count);
    },

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    async open(term) {
      this.close();
      HeroTrailer.stop();
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-wish", { role: "dialog", "aria-modal": "true", "aria-label": T("Filmwünsche") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("playlist_add"), el("h2", "", { text: T("Filmwünsche") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      const form = el("form", "skyfin-wish-search", { role: "search" });
      const label = T("Film oder Serie suchen und wünschen …");
      this.input = el("input", "", { type: "search", placeholder: label, "aria-label": label, autocomplete: "off", maxlength: "100" });
      this.input.value = term || "";
      form.append(icon("search"), this.input);
      this.input.addEventListener("input", debounce(() => this.search(), 400));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        this.search();
      });
      this.body = el("div", "skyfin-wish-body");
      box.append(head, form, this.body);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      uiHost().appendChild(backdrop);
      this.node = backdrop;
      this.input.focus();
      this.hint(T("Wird geladen …"));
      try {
        this.data = await this.call("GET", "");
      } catch (error) {
        console.warn("[Skyfin] Wünsche nicht abrufbar", error);
        if (this.node === backdrop) this.hint(error.status === 403 ? T("Dieses Konto kann sich nichts wünschen.") : T("Die Wünsche sind gerade nicht erreichbar."));
        return;
      }
      if (this.node !== backdrop) return;
      if (this.input.value.trim()) this.search();
      else this.list();
      if (this.data.news) {
        this.call("POST", "/seen").then(() => {
          this.data.news = 0;
          this.badge();
        }, noop);
      }
    },

    hint(text) {
      this.body.replaceChildren(el("p", "skyfin-wish-hint", { text }));
    },

    stateText: (state) => ({ open: T("Offen"), coming: T("Kommt"), rejected: T("Abgelehnt"), there: T("Ist da") })[state],

    /** Zeile mit Plakat, Titel und Knöpfen. */
    entry(title, sub, actions, state) {
      const row = el("article", "skyfin-wish-entry");
      const poster = el("span", "skyfin-wish-poster");
      if (title.poster) poster.appendChild(el("img", "", { src: Cinema.img(title.poster, "w185"), alt: "", loading: "lazy" }));
      else poster.appendChild(icon(title.media === "tv" ? "tv" : "movie"));
      const text = el("div", "skyfin-wish-text");
      text.append(
        el("b", "", { text: title.title }),
        el("small", "", { text: [title.media === "tv" ? T("Serie") : T("Film"), title.year].filter(Boolean).join(" · ") })
      );
      if (sub) text.appendChild(el("p", "", { text: sub }));
      const side = el("div", "skyfin-wish-side");
      if (state) side.appendChild(el("span", "skyfin-wish-state", { "data-state": state, text: this.stateText(state) }));
      side.append(...actions.filter(Boolean));
      row.append(poster, text, side);
      return row;
    },

    button(iconName, label, run, primary) {
      const button = el("button", `skyfin-wish-btn${primary ? " is-primary" : ""}`, { type: "button" });
      button.append(icon(iconName), el("span", "", { text: label }));
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await run();
        } catch (error) {
          console.warn("[Skyfin] Wunsch nicht bearbeitet", error);
          const why = {
            there: T("Den Titel gibt es schon auf dem Server"),
            full: T("Du hast schon 20 offene Wünsche"),
            tmdb: T("TMDb antwortet gerade nicht"),
          }[error.reason];
          Toast.show(why || T("Das hat nicht geklappt"), "error");
        } finally {
          button.disabled = false;
        }
      });
      return button;
    },

    watch(itemId) {
      return this.button(
        "play_arrow",
        T("Ansehen"),
        () => {
          this.close();
          location.hash = detailsHref({ Id: itemId }).replace(/^#/, "");
        },
        true
      );
    },

    list() {
      const { admin, wishes } = this.data;
      if (!wishes.length) {
        this.hint(admin ? T("Noch keine Wünsche. Nutzer finden „Filmwünsche“ im Menü.") : T("Noch keine Wünsche. Such oben nach einem Film oder einer Serie."));
        return;
      }
      const change = (method, path, body) => async () => {
        this.data = await this.call(method, path, body);
        this.list();
        this.badge();
      };
      const nodes = [];
      [["open", T("Offen")], ["coming", T("Kommt bald")], ["there", T("Inzwischen da")], ["rejected", T("Abgelehnt")]].forEach(([status, heading]) => {
        const group = wishes.filter((wish) => wish.status === status);
        if (!group.length) return;
        nodes.push(el("h3", "", { text: heading }));
        group.forEach((wish) => {
          const path = `/${wish.id}`;
          const answer = (next) => change("POST", path, { status: next });
          const row = this.entry(wish, admin ? T`Wunsch von ${wish.names.join(", ")}` : "", [
            wish.item && this.watch(wish.item),
            admin && status === "open" && this.button("check", T("Kommt"), answer("coming"), true),
            admin && status === "open" && this.button("block", T("Ablehnen"), answer("rejected")),
            admin && (status === "coming" || status === "rejected") && this.button("undo", T("Wieder offen"), answer("open")),
            admin
              ? this.button("delete", T("Löschen"), change("DELETE", `${path}?all=true`))
              : this.button("close", status === "open" ? T("Zurücknehmen") : T("Entfernen"), change("DELETE", path)),
          ]);
          if (wish.news) row.classList.add("is-news");
          nodes.push(row);
        });
      });
      this.body.replaceChildren(...nodes);
    },

    async search() {
      const term = this.input.value.trim();
      const run = {};
      this.run = run;
      if (term.length < 2) {
        this.body.classList.remove("is-loading");
        if (this.data) this.list();
        return;
      }
      this.body.classList.add("is-loading");
      let found = null;
      let refused = false;
      try {
        found = await this.call("GET", `/search${buildQuery({ q: term, lang: Lang.content() })}`);
      } catch (error) {
        refused = error.status === 403;
      }
      if (this.run !== run || !this.node) return;
      this.body.classList.remove("is-loading");
      this.body.scrollTop = 0;
      if (!found) return this.hint(refused ? T("Dieses Konto kann sich nichts wünschen.") : T("TMDb antwortet gerade nicht"));
      if (!found.length) return this.hint(T`Nichts gefunden zu „${term}“.`);
      this.body.replaceChildren(...found.map((title) => this.offer(title)));
    },

    /** Suchtreffer: schon da, schon gewünscht oder zum Wünschen. */
    offer(title) {
      if (title.there) return this.entry(title, title.overview, [title.item && this.watch(title.item)], "there");
      const known = this.data && this.data.wishes.find((wish) => wish.mine && wish.id === title.id);
      if (known || title.mine) return this.entry(title, title.overview, [], known ? known.status : "open");
      const row = this.entry(title, title.overview, [
        this.button(
          "add",
          T("Wünschen"),
          async () => {
            this.data = await this.call("POST", "", { media: title.media, tmdb: title.tmdb, lang: Lang.content() });
            row.replaceWith(this.offer(title));
            this.badge();
            Toast.show(T`„${title.title}“ gewünscht`, "check");
          },
          true
        ),
      ]);
      return row;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Hinweis unten (Toast)                                               */
  /* ------------------------------------------------------------------ */

  /** Sichtbarer Skyfin-Bereich für Fenster: dort gelten die Design-Variablen (Farben, Größen). */
  const uiHost = () => (Home.root && Home.root.isConnected ? Home.root : document.querySelector(".skyfin-home") || document.body);

  /**
   * Fehlerbericht: Bei einem Programmfehler erscheint unten ein Hinweis. Das Fenster dahinter zeigt einen Bericht zum
   * Kopieren und öffnet auf Wunsch GitHub. Von selbst wird nichts verschickt. Hängt bewusst direkt an <body> und nutzt
   * nur Grundbausteine, damit es auch dann erscheint, wenn die Startseite selbst kaputt ist.
   */
  const ErrorReport = {
    ISSUES: "https://github.com/Darkdevil2385/Skyfin/issues/new",
    card: null,
    node: null,
    seen: new Set(),
    pending: null,
    server: "",

    /** Jellyfins Version nachtragen, sobald sie da ist; den Rest des Textes nicht anfassen. */
    async addServer(area) {
      if (this.server) return;
      const info = await request("GET", "System/Info/Public").catch(() => null);
      this.server = (info && info.Version) || "";
      if (this.server && area.isConnected) area.value = area.value.replace("- Jellyfin: ?", `- Jellyfin: ${this.server}`);
    },

    install() {
      problems.onSevere = (entry) => this.queue(entry);
      problems.waiting.splice(0).forEach((entry) => this.queue(entry));
      window.__skyfin.report = () => this.open();
      // Beim Schauen stört kein Hinweis: erst danach zeigen.
      setInterval(() => this.flush(), 2000);
    },

    queue(entry) {
      const key = `${entry.text}|${entry.stack.split("\n")[1] || ""}`;
      // Jeden Fehler nur einmal melden und höchstens drei Hinweise, bis die Seite neu geladen wird.
      if (this.seen.has(key) || this.seen.size >= 3) return;
      this.seen.add(key);
      this.pending = entry;
      setTimeout(() => this.flush(), 300);
    },

    wanted() {
      if (CONFIG.disabled || CONFIG.errorReports === "Off") return false;
      return CONFIG.errorReports !== "Admins" || Nav.isAdmin === true;
    },

    flush() {
      if (!this.pending || this.card || this.node || document.documentElement.classList.contains("skyfin-playback") || !this.wanted()) return;
      const entry = this.pending;
      this.pending = null;
      this.notice(entry);
    },

    notice(entry) {
      const card = el("div", "skyfin-report-card", { role: "alert" });
      const show = el("button", "skyfin-report-main", { type: "button", text: T("Bericht ansehen") });
      const close = el("button", "skyfin-report-close", { type: "button", "aria-label": T("Schließen") });
      close.appendChild(icon("close"));
      const done = () => {
        card.remove();
        this.card = null;
      };
      show.addEventListener("click", () => {
        done();
        this.open(entry);
      });
      close.addEventListener("click", done);
      const text = el("div", "skyfin-report-text");
      text.append(el("b", "", { text: T("In Skyfin ist ein Fehler aufgetreten") }), el("span", "", { text: T("Mit einem Bericht lässt er sich schneller finden.") }));
      card.append(icon("bug_report"), text, show, close);
      this.card = card;
      document.body.appendChild(card);
    },

    /** Adressen, Kennungen, Schlüssel und Suchbegriffe entfernen: Der Bericht landet öffentlich auf GitHub. */
    clean(text) {
      const hosts = [location.host, location.hostname];
      try {
        hosts.push(new URL(session().server).host, new URL(session().server).hostname);
      } catch {}
      let out = String(text || "");
      out = out.replace(/\bhttps?:\/\/[^\s/"'()]+/gi, (match) => (/\/\/([^/]+\.)?(github\.com|themoviedb\.org|tmdb\.org|googleapis\.com|gstatic\.com|youtube\.com)$/i.test(match) ? match : "<server>"));
      [...new Set(hosts)].filter((host) => host && host.length > 3).sort((a, b) => b.length - a.length).forEach((host) => (out = out.split(host).join("<server>")));
      return out
        .replace(/\?[^\s:)"']*/g, (query) => (query.length > 1 && query.includes("=") ? "?…" : query))
        .replace(/\b(token|api_?key|password|pw|secret|authorization)\b(["'\s:=]+)[^\s,"'}]+/gi, "$1$2…")
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<mail>")
        .replace(/(?<![\/\w.])(\d{1,3}\.){3}\d{1,3}(:\d+)?\b/g, (match) => (match === window.__skyfin.version || match === this.server ? match : "<ip>"))
        .replace(/\b[0-9a-f]{8}-?([0-9a-f]{4}-?){3}[0-9a-f]{12}\b/gi, "<id>");
    },

    text(entry) {
      const time = (date) => date.toTimeString().slice(0, 8);
      const html = document.documentElement;
      const look = ["themeMode", "themeColors", "homeLayout", "headerMode", "navStyle", "nightMode", "uiScalePercent", "kidsMode"].map((key) => `${key}=${CONFIG[key] ?? "-"}`);
      look.push(`homeEnabled=${CONFIG.homeEnabled}`, `pagesEnabled=${CONFIG.pagesEnabled}`, `customCss=${Boolean(CONFIG.customCss)}`);
      const fence = "```";
      const lines = [
        `### ${T("Was ist passiert?")}`,
        T("(Bitte kurz beschreiben: Was hast du gemacht, was hast du erwartet?)"),
        "",
        `### ${T("Technische Angaben")}`,
        `- Skyfin: ${window.__skyfin.version}`,
        `- Jellyfin: ${this.server || "?"}`,
        `- ${T("Seite")}: ${(location.hash || location.pathname).split("?")[0]}`,
        `- ${T("Zeit")}: ${new Date().toISOString()}`,
        `- ${T("Browser")}: ${navigator.userAgent}`,
        `- ${T("Fenster")}: ${innerWidth} × ${innerHeight} @${devicePixelRatio}`,
        `- ${T("Sprache")}: ${Lang.current}`,
        `- ${T("Ansicht")}: ${html.className}`,
        `- ${T("Einstellungen")}: ${look.join(", ")}`,
      ];
      if (entry) lines.push("", `### ${T("Fehler")}`, fence, entry.stack.includes(entry.text) || !entry.stack ? entry.stack || entry.text : `${entry.text}\n${entry.stack}`, fence);
      const log = problems.log.slice(-15).map((item) => `${time(item.at)} ${item.level}: ${item.text}`);
      lines.push("", `### ${T("Letzte Meldungen")}`, fence, log.length ? log.join("\n") : T("keine"), fence);
      return this.clean(lines.join("\n"));
    },

    /** Über http im Heimnetz gibt es navigator.clipboard nicht, deshalb zuerst der klassische Weg. */
    async copy(area) {
      area.focus({ preventScroll: true });
      area.select();
      try {
        if (document.execCommand("copy")) return true;
      } catch {}
      try {
        await navigator.clipboard.writeText(area.value);
        return true;
      } catch {
        return false;
      }
    },

    open(entry) {
      if (this.node) return;
      const last = entry || [...problems.log].reverse().find((item) => item.stack) || null;
      const backdrop = el("div", "skyfin-report-backdrop");
      const box = el("div", "skyfin-report", { role: "dialog", "aria-modal": "true", "aria-label": T("Fehlerbericht") });
      const area = el("textarea", "", { spellcheck: "false", "aria-label": T("Fehlerbericht") });
      area.value = this.text(last);
      const status = el("span", "skyfin-report-status", { role: "status" });
      const button = (text, className, run) => {
        const node = el("button", className, { type: "button", text });
        node.addEventListener("click", run);
        return node;
      };
      const copied = (done) => (status.textContent = done ? T("Kopiert") : T("Kopieren nicht möglich. Bitte den Text von Hand markieren."));
      const foot = el("div", "skyfin-report-foot");
      foot.append(
        status,
        button(T("Schließen"), "skyfin-report-ghost", () => this.close()),
        button(T("Kopieren"), "skyfin-report-ghost", async () => copied(await this.copy(area))),
        button(T("Kopieren und GitHub öffnen"), "skyfin-report-main", () => {
          // Der Bericht selbst steht nicht in der Adresse: Er bleibt in der Zwischenablage, bis der Nutzer ihn einfügt.
          this.copy(area).then(copied);
          const query = new URLSearchParams({ title: `[${window.__skyfin.version}] `, body: T("Bericht hier einfügen (Strg+V)") });
          window.open(`${this.ISSUES}?${query}`, "_blank", "noopener");
        })
      );
      box.append(
        el("h2", "", { text: T("Fehlerbericht") }),
        el("p", "", { text: T("Kopiere den Bericht und füge ihn bei GitHub ein (dort brauchst du ein Konto). Server-Adresse, Kennungen und Schlüssel sind entfernt. Bitte sieh ihn trotzdem kurz durch, er ist dort öffentlich. Du kannst ihn hier noch ändern.") }),
        area,
        foot
      );
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (event) => event.target === backdrop && this.close());
      this.onKey = (event) => {
        // Jellyfins und Skyfins Tastenkürzel sollen beim Schreiben im Bericht nicht auslösen.
        if (event.key === "Escape") this.close();
        if (event.key === "Escape" || box.contains(event.target)) event.stopPropagation();
      };
      document.addEventListener("keydown", this.onKey, true);
      this.node = backdrop;
      document.body.appendChild(backdrop);
      this.addServer(area);
      foot.lastChild.focus({ preventScroll: true });
    },

    close() {
      if (!this.node) return;
      document.removeEventListener("keydown", this.onKey, true);
      this.node.remove();
      this.node = null;
    },
  };

  const Toast = {
    node: null,
    timer: 0,
    show(text, iconName, ms = 2200) {
      clearTimeout(this.timer);
      if (!this.node) {
        this.node = el("div", "skyfin-toast", { role: "status", "aria-live": "polite" });
      }
      if (this.node.parentNode !== uiHost()) uiHost().appendChild(this.node);
      this.node.replaceChildren();
      if (iconName) this.node.appendChild(icon(iconName));
      this.node.appendChild(el("span", "", { text }));
      this.node.classList.add("is-visible");
      this.timer = setTimeout(() => this.node && this.node.classList.remove("is-visible"), ms);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Tastenkürzel                                                        */
  /* ------------------------------------------------------------------ */

  const Shortcuts = {
    bound: false,
    hovered: null,
    help: null,
    onHelpKey: null,

    LIST: L([
      ["/", "Suche öffnen"],
      ["H", "Startseite"],
      ["P", "Abspielen bzw. fortsetzen"],
      ["I", "Mehr Infos"],
      ["T", "Trailer"],
      ["F", "Merken / nicht mehr merken"],
      ["R", "Was schau ich heute?"],
      ["J", "Dein Jahr (Rückblick)"],
      ["?", "Diese Übersicht"],
    ]),

    /** Bezug für P, I, T, F: Karte unter der Maus, sonst der Titel im Kopfbereich. */
    target() {
      if (this.hovered && this.hovered.Id && !this.hovered.__kind) return this.hovered;
      const hero = Hero.shownItem;
      return Home.active && hero && hero.Id && !hero.__kind ? hero : null;
    },

    typing(target) {
      if (!target || !target.closest) return false;
      return Boolean(target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
    },

    bind() {
      if (this.bound) return;
      this.bound = true;
      document.addEventListener("keydown", (e) => this.onKey(e));
    },

    onKey(e) {
      if (CONFIG.keyboardShortcuts === false || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (this.typing(e.target) || document.documentElement.classList.contains("skyfin-playback")) return;
      // Offene Skyfin-Fenster haben ihre eigenen Tasten.
      if (Picker.node || Wishes.node || RoomList.node || Cinema.node || Trailers.node || YearReview.node || PrefsDialog.node || this.help) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const run = (fn) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      const item = this.target();
      switch (key) {
        case "/":
          return run(() => (location.hash = "#/search"));
        case "h":
          return run(() => (location.hash = "#/home"));
        case "?":
          return run(() => this.showHelp());
        case "r":
          if (CONFIG.randomPicker) run(() => Picker.open());
          return;
        case "j":
          if (CONFIG.yearReview !== false) run(() => YearReview.open());
          return;
        case "p":
          if (item && (PLAYABLE.has(item.Type) || item.Type === "Series" || item.Type === "Season" || item.Type === "BoxSet")) run(() => playItem(item));
          return;
        case "i":
          if (item) run(() => (location.hash = detailsHref(item)));
          return;
        case "t":
          if (item && Trailers.offered(item)) run(() => Trailers.open(item));
          return;
        case "f":
          if (!item) return;
          return run(async () => {
            const dummy = document.createElement("span");
            await toggleFavorite(item, dummy);
            const on = Boolean(item.UserData && item.UserData.IsFavorite);
            Toast.show(on ? T`„${item.Name}“ gemerkt` : T`„${item.Name}“ nicht mehr gemerkt`, on ? "check" : "remove");
            if (Home.active) Home.refreshRows(new Set(["MyList"]));
          });
        default:
      }
    },

    showHelp() {
      if (this.help) return;
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-keys", { role: "dialog", "aria-modal": "true", "aria-label": T("Tastenkürzel") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("keyboard"), el("h2", "", { text: T("Tastenkürzel") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      head.append(title, close);
      const list = el("div", "skyfin-keys-list");
      this.LIST.forEach(([keyName, label]) => {
        const row = el("div", "skyfin-keys-row");
        row.append(el("kbd", "", { text: keyName }), el("span", "", { text: label }));
        list.appendChild(row);
      });
      const hint = el("p", "skyfin-keys-hint", {
        text: T("P, I, T und F beziehen sich auf die Karte unter der Maus, sonst auf den Titel oben im Kopfbereich. In Eingabefeldern und während der Wiedergabe sind die Kürzel aus."),
      });
      box.append(head, list, hint);
      backdrop.appendChild(box);
      const hide = () => {
        backdrop.remove();
        this.help = null;
        document.removeEventListener("keydown", this.onHelpKey, true);
      };
      close.addEventListener("click", hide);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && hide());
      this.onHelpKey = (e) => {
        if (e.key !== "Escape" && e.key !== "?") return;
        e.preventDefault();
        e.stopPropagation();
        hide();
      };
      document.addEventListener("keydown", this.onHelpKey, true);
      uiHost().appendChild(backdrop);
      this.help = backdrop;
      close.focus();
    },
  };

  /* ------------------------------------------------------------------ */
  /* Skyfin-App für Android: Fernbedienung und Player                    */
  /* ------------------------------------------------------------------ */

  /**
   * Läuft Skyfin in der eigenen App, stellt sie „SkyfinApp“ bereit (Quelltext: android/). Dann spielt ihr Player ab,
   * und am Fernseher übernehmen die Pfeiltasten die Auswahl. Im Browser ist hier nichts aktiv. Zum Ausprobieren ohne
   * App: localStorage.setItem("skyfin-remote", "1") und neu laden.
   */
  /**
   * Erste Anmeldung am Fernseher: QR-Code scannen, am Handy Name und Passwort eingeben, fertig. Den Code und die Anmeldung
   * verwaltet der Server (LinkController.cs). Wer lieber die Fernbedienung nimmt, kommt auf Jellyfins Anmeldeseite.
   */
  const TvLogin = {
    LIMIT: 12, // so oft wird ein abgelaufener Code von selbst erneuert (eine Stunde)
    root: null,
    /** Jellyfins Anmeldeseite wurde ausdrücklich gewünscht. */
    byHand: false,
    run: 0,

    signedIn() {
      try {
        return /"AccessToken":"[^"]/.test(localStorage.getItem("jellyfin_credentials") || "");
      } catch {
        return false;
      }
    },

    /** Läuft mit jedem Durchgang von Remote mit. */
    watch() {
      const wanted = /^\/(login|selectserver)/i.test(routePath()) && !this.signedIn();
      if (!wanted) {
        this.byHand = false;
        if (this.root && !this.leaving) this.close();
      } else if (!this.root && !this.byHand) this.open();
    },

    open() {
      this.leaving = false;
      const root = el("div", "skyfin-who skyfin-link", { role: "dialog", "aria-modal": "true", "aria-label": T("Am Fernseher anmelden") });
      this.code = el("div", "skyfin-link-code");
      this.status = el("p", "skyfin-link-status", { role: "status" });
      this.typed = el("p", "skyfin-who-note");
      const steps = el("ol", "skyfin-link-steps");
      [T("Scanne den Code mit der Kamera deines Handys."), T("Gib dort deinen Benutzernamen und dein Passwort ein."), T("Der Fernseher meldet sich von selbst an.")].forEach((text) => steps.appendChild(el("li", "", { text })));
      const hand = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Mit der Fernbedienung anmelden") });
      hand.addEventListener("click", () => {
        this.byHand = true;
        this.close();
      });
      this.again = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Neuen Code zeigen") });
      this.again.hidden = true;
      this.again.addEventListener("click", () => this.start());
      const foot = el("div", "skyfin-link-foot");
      foot.append(this.again, hand);
      const side = el("div", "skyfin-link-side");
      side.append(el("h1", "", { text: T("Mit dem Handy anmelden") }), steps, this.status, this.typed, foot);
      const box = el("div", "skyfin-link-box");
      box.append(this.code, side);
      root.appendChild(box);
      this.root = root;
      document.body.appendChild(root);
      hand.focus({ preventScroll: true });
      this.start();
    },

    close() {
      this.run++;
      if (this.root) this.root.remove();
      this.root = null;
    },

    async post(name, data) {
      const response = await fetch(`${SCRIPT_BASE}tv/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
      if (!response.ok) throw Object.assign(new Error(`tv/${name}: ${response.status}`), { status: response.status });
      return response.json();
    },

    draw(text) {
      const rows = window.skyfinQr && window.skyfinQr(text);
      if (!rows) return this.code.replaceChildren();
      const size = rows.length + 8; // rundum vier Punkte Rand
      const make = (name, attributes) => {
        const shape = document.createElementNS("http://www.w3.org/2000/svg", name);
        Object.entries(attributes).forEach(([key, value]) => shape.setAttribute(key, value));
        return shape;
      };
      const picture = make("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": T("QR-Code zum Anmelden"), "shape-rendering": "crispEdges" });
      const dots = rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
      picture.append(make("rect", { width: size, height: size, fill: "#fff" }), make("path", { d: dots, fill: "#000" }));
      this.code.replaceChildren(picture);
    },

    async start() {
      const run = ++this.run;
      const here = () => run === this.run && this.root;
      const pause = (ms) => new Promise((done) => setTimeout(done, ms));
      this.again.hidden = true;
      this.status.textContent = T("Wird geladen …");
      const api = window.ApiClient || {};
      const ask = (name) => (typeof api[name] === "function" && api[name]()) || "";
      let title = "";
      try {
        title = String(Remote.app.device());
      } catch {}
      const device = { app: ask("appName") || "Skyfin", version: ask("appVersion") || "1", deviceId: ask("deviceId") || localStorage.getItem("_deviceId2") || "skyfin", device: ask("deviceName") || "TV", title };

      for (let round = 0; round < this.LIMIT && here(); round++) {
        let link;
        try {
          if (!window.skyfinQr) {
            await new Promise((done, fail) => document.head.appendChild(Object.assign(document.createElement("script"), { src: `${SCRIPT_BASE}tv/qr.js`, onload: done, onerror: fail })));
          }
          link = await this.post("open", device);
        } catch (error) {
          if (!here()) return;
          console.warn("[Skyfin] QR-Anmeldung nicht möglich", error);
          this.code.replaceChildren();
          this.typed.textContent = "";
          this.status.textContent = T("Der Server ist gerade nicht erreichbar.");
          await pause(5000);
          round--; // ein Neustart des Servers darf dauern
          continue;
        }
        if (!here()) return;
        const page = new URL(`${SCRIPT_BASE}tv`, location.href).href;
        this.draw(`${page}#${link.code}`);
        this.typed.textContent = T("Ohne Kamera: {0} öffnen und {1} eingeben.", page.replace(/^https?:\/\//, ""), `${link.code.slice(0, 4)}-${link.code.slice(4)}`);
        let state = "";
        while (here() && state !== "gone") {
          let answer = null;
          if (!document.hidden) answer = await this.post("poll", { secret: link.secret }).catch(() => null);
          if (answer) state = answer.state;
          if (state === "done") return this.finish(answer); // nur einmal abzuholen, auch wenn inzwischen jemand „Fernbedienung“ wählt
          if (!here()) return;
          this.status.textContent = state === "seen" ? T("Dein Handy ist verbunden. Melde dich dort an.") : T("Warte auf dein Handy …");
          if (state !== "gone") await pause(2000);
        }
      }
      if (!here()) return;
      this.code.replaceChildren();
      this.typed.textContent = "";
      this.status.textContent = T("Der Code ist abgelaufen.");
      this.again.hidden = false;
      this.again.focus({ preventScroll: true });
    },

    /** Trägt die Anmeldung dort ein, wo Jellyfin sie beim Laden sucht. */
    async finish(answer) {
      this.leaving = true;
      if (this.root) this.root.replaceChildren(el("i", "skyfin-who-spinner", { role: "status", "aria-label": T("Wird geladen …") }));
      const base = location.origin + location.pathname.replace(/\/web(\/.*)?$/i, "");
      let info = {};
      try {
        info = await (await fetch(`${base}/System/Info/Public`)).json();
      } catch {}
      let data = {};
      try {
        data = JSON.parse(localStorage.getItem("jellyfin_credentials") || "{}");
      } catch {}
      const servers = (data.Servers = Array.isArray(data.Servers) ? data.Servers : []);
      let server = servers.find((entry) => entry.Id && entry.Id === info.Id) || (info.Id ? null : servers[0]);
      if (!server) servers.push((server = { Id: info.Id, Name: info.ServerName, ManualAddress: base, LastConnectionMode: 2 }));
      Object.assign(server, { UserId: answer.userId, AccessToken: answer.token, DateLastAccessed: Date.now() });
      localStorage.setItem("jellyfin_credentials", JSON.stringify(data));
      localStorage.setItem("enableAutoLogin", "true");
      // Danach fragt „Wer schaut?“ wie nach jeder Anmeldung.
      sessionStorage.removeItem(Profiles.CHOSEN);
      if (CONFIG.profiles) localStorage.setItem(Profiles.HINT, answer.userId);
      sessionStorage.removeItem(BackNav.KEY);
      history.replaceState(null, "", "#/home");
      location.reload();
    },
  };

  const Remote = {
    app: window.SkyfinApp || null,
    tv: false,
    /** Zuletzt gewähltes Element je Seite, damit „Zurück“ dort weitermacht, wo man war. */
    last: new Map(),
    pressed: 0,
    typing: null,
    heroAt: -1,
    heroTimer: 0,
    DIALOGS: ".skyfin-select-popup, .skyfin-ctx, [role=dialog][aria-modal=true], .dialogContainer .dialog.opened",
    FOCUSABLE: "a[href], button, input, select, textarea, [tabindex]",
    // Pfeile und Punkte sind für die Maus da, „Zurück“ hat eine eigene Taste.
    SKIP: "[tabindex='-1'], :disabled, [type=hidden], .skyfin-back, .skyfin-header-arrow, .skyfin-header-dot, .skyfin-header-title, .skyfin-row-arrow",

    install() {
      let wanted = false;
      try {
        wanted = this.app ? Boolean(this.app.tv()) : localStorage.getItem("skyfin-remote") === "1";
      } catch {}
      if (!wanted) return;
      this.tv = true;
      document.documentElement.classList.add("skyfin-tv");
      // Fernseher melden nur 960 Punkte Breite, dafür gäbe es die Tablet-Ansicht. Ein 1080p-Bild verträgt die große.
      const view = this.app && document.querySelector("meta[name=viewport]");
      if (view) {
        // Maßstab fest vorgeben: Wird mitten im Laden neu geladen, bleibt die Seite sonst vergrößert stehen.
        const fit = Math.min(1, (screen.width || 1280) / 1280).toFixed(4);
        view.content = `width=1280, initial-scale=${fit}, minimum-scale=${fit}, maximum-scale=${fit}`;
      }
      window.addEventListener("keydown", (e) => this.onKey(e), true);
      window.addEventListener("keyup", (e) => this.onKeyUp(e), true);
      document.addEventListener("focusin", (e) => {
        if (!(e.target instanceof Element) || this.dialog()) return;
        if (e.target.closest(".skyfin-nav")) return Hero.leave();
        this.last.set(location.hash, e.target);
        const actions = e.target.closest(".skyfin-header-actions");
        this.heroAt = actions ? [...actions.children].indexOf(e.target) : -1;
        this.holdHero(actions);
      });
      // Im Menü gewählt: Die Auswahl gehört danach auf die neue Seite, und das Menü klappt zu.
      window.addEventListener("hashchange", () => {
        const node = document.activeElement;
        if (node && node.closest(".skyfin-nav")) node.blur();
      });
      // Nach dem Laden und nach jedem Seitenwechsel muss sofort etwas ausgewählt sein, sonst sieht man nicht, wo man ist.
      setInterval(() => !this.calm() && requestAnimationFrame(() => this.settle()), 350);
    },

    /** Wer gerade an den Knöpfen im Kopfbereich ist, dem darf das Bild nicht unter den Fingern wegwechseln. */
    holdHero(on) {
      clearTimeout(this.heroTimer);
      if (on) clearTimeout(Hero.hoverTimer);
      if (!Hero.root) return;
      Hero.setPaused(Boolean(on));
      if (on) {
        // Von einer Karte nach oben: Der Titel, den man gerade sieht, bleibt stehen, damit „Abspielen“ ihn meint.
        clearTimeout(Hero.resumeTimer);
        this.heroTimer = setTimeout(() => {
          Hero.setPaused(false);
          if (!Hero.hoverItem) Hero.restartTimer();
        }, 12000);
      }
    },

    /* ---- Was ist gerade bedienbar? ---- */

    dialog() {
      if (ScreenLock.root && !Profiles.root) return ScreenLock.root;
      const open = [...document.querySelectorAll(this.DIALOGS)].filter((node) => node.getClientRects().length);
      return open.find((node) => node.matches(".skyfin-select-popup")) || open[open.length - 1] || null;
    },

    scope() {
      return this.dialog() || (Home.shown && Home.root && Home.root.isConnected && Home.root.dataset.view !== "native" ? Home.root : document.body);
    },

    visible(node) {
      const box = node.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) return false;
      return node.checkVisibility ? node.checkVisibility({ checkVisibilityCSS: true }) : getComputedStyle(node).visibility !== "hidden";
    },

    candidates(scope) {
      return [...scope.querySelectorAll(this.FOCUSABLE)].filter((node) => !node.matches(this.SKIP) && !node.closest("[inert], [aria-hidden=true]") && this.visible(node));
    },

    current(scope) {
      const node = document.activeElement;
      return node && node !== document.body && node !== scope && scope.contains(node) && this.visible(node) ? node : null;
    },

    focus(node) {
      if (!node) return false;
      node.focus({ preventScroll: true });
      const row = node.closest(".skyfin-row-scroller");
      if (row) return true; // die Reihe blättert selbst, siehe createRow
      const head = node.closest(".skyfin-header");
      const rows = head && Home.rowsEl;
      if (rows) rows.scrollTo({ top: 0, behavior: "smooth" });
      node.scrollIntoView({ block: node.closest(".skyfin-nav") ? "nearest" : "center", inline: "nearest", behavior: "smooth" });
      return true;
    },

    /** Womit eine Seite beginnt: der gemerkten Stelle, sonst dem wichtigsten Knopf, sonst dem ersten Titel. */
    first(scope) {
      const known = this.last.get(location.hash);
      if (known && scope.contains(known) && this.visible(known)) return known;
      const all = this.candidates(scope);
      // Neues Bild im Kopfbereich: Dieselbe Stelle bei den Knöpfen gilt weiter.
      const actions = known && !known.isConnected && this.heroAt >= 0 && scope.contains(Hero.root) && Hero.root.querySelector(".skyfin-header-actions");
      const same = actions && actions.children[this.heroAt];
      if (same && all.includes(same)) return same;
      // Die Karte wurde inzwischen neu gezeichnet: dieselbe suchen.
      const again = known && known.dataset.item && all.find((node) => node.dataset.item === known.dataset.item);
      if (again) return again;
      const content = all.filter((node) => !node.closest(".skyfin-nav"));
      return (
        content.find((node) => node.matches(".is-current, .skyfin-btn-primary, .skyfin-dv-btn.is-primary, .btnPlay, .button-submit")) ||
        content.find((node) => node.matches(".skyfin-card")) ||
        content[0] ||
        all[0]
      );
    },

    /**
     * Ob ein Element zu sehen ist, weiß der Browser erst, wenn er die Seite durchgerechnet hat. Solange dieselbe
     * Auswahl auf derselben Seite steht, genügt diese Prüfung alle drei Sekunden.
     */
    calm() {
      const node = document.activeElement;
      const was = this.steady;
      const root = Home.root;
      const now = [location.hash, root && root.dataset.view, Home.shown, Boolean(ScreenLock.root), Boolean(Profiles.root), document.querySelectorAll(this.DIALOGS).length].join("|");
      if (was && was.node === node && node && node !== document.body && node.isConnected && was.key === now && Date.now() - was.time < 3000) return true;
      this.steady = { node, key: now, time: Date.now() };
      return false;
    },

    settle() {
      TvLogin.watch();
      if (document.hidden || document.documentElement.classList.contains("skyfin-boot")) return;
      const scope = this.scope();
      if (this.current(scope)) return;
      if (scope === Home.root) {
        // Solange die Seite noch lädt, gibt es dort nichts auszuwählen.
        const page = scope.dataset.view === "page" && scope.querySelector(".skyfin-page-body");
        if (page && page.classList.contains("is-loading")) return;
        if (!this.candidates(scope).some((node) => !node.closest(".skyfin-nav"))) return;
      }
      this.focus(this.first(scope));
    },

    /* ---- Pfeiltasten ---- */

    /** Das nächste Element in Pfeilrichtung. Waagerecht nur in derselben Zeile, senkrecht erst die nächste Zeile, darin das nächstliegende. */
    nearest(from, all, dir) {
      const a = from.getBoundingClientRect();
      const across = dir === "left" || dir === "right";
      const list = [];
      for (const node of all) {
        if (node === from || node.contains(from) || from.contains(node)) continue;
        const b = node.getBoundingClientRect();
        const away = { left: a.left - b.right, right: b.left - a.right, up: a.top - b.bottom, down: b.top - a.bottom }[dir];
        const size = across ? Math.min(a.width, b.width) : Math.min(a.height, b.height);
        if (away < -size / 2) continue;
        // Aus anderen Reihen zählen nur Karten, die gerade im Bild sind.
        const row = node.closest(".skyfin-row-scroller, .emby-scroller");
        if (row && !row.contains(from)) {
          const r = row.getBoundingClientRect();
          if (b.left + b.width / 2 < r.left || b.left + b.width / 2 > r.right) continue;
        }
        const shared = across ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
        if (across && shared < Math.min(a.height, b.height) * 0.3) continue;
        const side = across ? Math.abs(a.top + a.height / 2 - b.top - b.height / 2) : shared > 0 ? 0 : -shared;
        const center = across ? 0 : Math.abs(a.left + a.width / 2 - b.left - b.width / 2);
        list.push({ node, away: Math.max(0, away), side, center, height: b.height });
      }
      if (!list.length) return null;
      if (across) return list.sort((x, y) => x.away - y.away || x.side - y.side)[0].node;
      const close = Math.min(...list.map((x) => x.away));
      return list.filter((x) => x.away <= close + Math.min(x.height, a.height) * 0.6).sort((x, y) => x.side - y.side || x.center - y.center || x.away - y.away)[0].node;
    },

    move(dir) {
      const scope = this.scope();
      let from = this.current(scope);
      if (!from) {
        const known = this.last.has(location.hash);
        this.focus(this.first(scope));
        from = known && this.current(scope);
        if (!from) return true;
      }
      const nav = from.closest(".skyfin-nav");
      const all = this.candidates(scope).filter((node) => (nav ? nav.contains(node) : !node.closest(".skyfin-nav")));
      const row = !nav && from.closest(".skyfin-row-scroller");
      const across = dir === "left" || dir === "right";
      const pool = row && across ? all.filter((node) => row.contains(node)) : all;
      // Senkrecht zuerst innerhalb der Reihen: Was nach oben hinausgeblättert ist, liegt hinter dem Kopfbereich.
      const rows = !across && !nav && from.closest(".skyfin-rows");
      const next = (rows && this.nearest(from, pool.filter((node) => rows.contains(node)), dir)) || this.nearest(from, pool, dir);
      if (next) return this.focus(next);
      if (scope !== Home.root && scope !== document.body) return false;
      // Am Rand: hinüber ins Menü und wieder zurück, je nachdem, wo es liegt.
      const place = (Home.root && Home.root.dataset.nav) || "";
      const toNav = place === "Top" ? "up" : place === "Bottom" ? "down" : "left";
      const back = { up: "down", down: "up", left: "right" }[toNav];
      if (nav && dir === back) {
        const known = this.last.get(location.hash);
        const content = this.candidates(scope).filter((node) => !node.closest(".skyfin-nav"));
        return this.focus(known && content.includes(known) ? known : this.first(scope));
      }
      if (!nav && dir === toNav) return this.toNav();
      return false;
    },

    toNav() {
      const bar = Home.root && Home.root.querySelector(".skyfin-nav");
      if (!bar || !this.visible(bar)) return false;
      const items = this.candidates(bar);
      return this.focus(items.find((node) => node.matches(".is-selected")) || items[0]);
    },

    onKey(e) {
      // Eigene Ereignisse (siehe back) und laufende Wiedergabe in Jellyfins Player gehen hier vorbei.
      if (!e.isTrusted || document.querySelector(".videoPlayerContainer:not(.hide)")) return;
      const stop = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      const dir = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[e.key];
      const node = document.activeElement;
      if (dir) {
        if (SelectPopup.node) return; // hat eigene Pfeiltasten
        const across = dir === "left" || dir === "right";
        if (across && node && node.matches("input[type=range]")) return;
        if (across && node && node.matches("textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])") && node.value) {
          // Im Text bleibt die Schreibmarke beweglich, erst am Rand geht es weiter.
          const at = node.selectionStart;
          if (at != null && (dir === "left" ? at > 0 : at < node.value.length)) return;
        }
        stop();
        this.move(dir);
        return;
      }
      if (e.key !== "Enter" || !node) return;
      if (node.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]), textarea")) {
        // Die Bildschirmtastatur öffnet sich am Fernseher nicht von selbst.
        if (this.app && !node.readOnly) {
          // Erst beim Loslassen: Sonst bekommt die Tastatur das Ende des Tastendrucks ab und tippt ihren ersten Buchstaben.
          stop();
          this.typing = node;
        }
        return;
      }
      if (!node.matches(".skyfin-card")) return;
      // Karte: kurz drücken öffnet sie, lang drücken zeigt ihr Menü.
      stop();
      if (e.repeat || this.pressed) return;
      this.pressed = setTimeout(() => {
        this.pressed = -1;
        this.menu();
      }, 600);
    },

    onKeyUp(e) {
      if (e.key === "Enter" && this.typing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (this.typing === document.activeElement) this.app.keyboard();
        this.typing = null;
        return;
      }
      if (e.key !== "Enter" || !this.pressed) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const short = this.pressed > 0;
      clearTimeout(this.pressed);
      this.pressed = 0;
      const card = document.activeElement;
      if (short && card && card.matches(".skyfin-card")) card.click();
    },

    /** Kontextmenü der gewählten Karte (langes Drücken oder Menü-Taste). */
    menu() {
      const card = document.activeElement;
      if (card && card.matches(".skyfin-card")) card.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    },

    /** Zurück-Taste der App. false heißt: Hier geht es nicht weiter zurück, die App darf fragen, ob sie beendet werden soll. */
    back() {
      const escape = () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      if (SelectPopup.node || CardMenu.node) return escape(), true;
      if (Profiles.root) {
        if (!Profiles.back && Profiles.forced) return false;
        return escape(), true;
      }
      if (ScreenLock.root) return false;
      const dialog = this.dialog();
      if (dialog && dialog === TvLogin.root) return false;
      if (dialog) {
        if (dialog.closest(".dialogContainer")) history.back();
        else escape();
        return true;
      }
      if (TvLogin.byHand) return (TvLogin.byHand = false), TvLogin.watch(), true; // zurück zum QR-Code
      if (/^\/(login|selectserver|addserver|wizard|startup)/i.test(routePath())) return false;
      if (!Home.isHomeRoute()) return BackNav.go(), true;
      if (!this.tv) return false;
      const node = document.activeElement;
      return node && node.closest(".skyfin-nav") ? false : this.toNav();
    },

    /* ---- Player der App ---- */

    play(ids, startTicks, choice) {
      const s = session();
      HeroTrailer.stop();
      this.app.play(
        JSON.stringify({
          ids,
          startTicks: Math.floor(startTicks || 0),
          mediaSourceId: (choice && choice.mediaSourceId) || "",
          audio: choice && choice.audioStreamIndex != null ? choice.audioStreamIndex : null,
          subtitle: choice && choice.subtitleStreamIndex != null ? choice.subtitleStreamIndex : null,
          userId: s.userId,
          auth: authHeader(s),
        })
      );
    },

    /** Zurück aus dem Player: „Weiterschauen“ und Fortschritte stimmen nicht mehr. Der Server braucht einen Moment für die letzte Meldung. */
    played() {
      ScreenLock.check(false);
      setTimeout(() => {
        Ahead.clear();
        Home.loadedAt = 0;
        Home.refreshWanted = true;
        if (Home.root && Home.root.dataset.view === "page") Pages.reload();
        else tick();
      }, 700);
    },

    /** Ziffernfeld für die PIN: schneller als die Bildschirmtastatur. Zifferntasten der Fernbedienung gehen auch. */
    pinPad(input) {
      const pad = el("div", "skyfin-pinpad");
      const put = (text) => {
        if (input.disabled) return;
        input.value = text === "back" ? input.value.slice(0, -1) : (input.value + text).slice(0, 4);
        input.dispatchEvent(new Event("input"));
      };
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"].forEach((key) => {
        if (!key) return pad.appendChild(el("span"));
        const button = el("button", "", { type: "button", text: key === "back" ? "" : key });
        if (key === "back") {
          button.appendChild(icon("backspace"));
          button.setAttribute("aria-label", T("Löschen"));
        }
        button.addEventListener("click", () => put(key));
        return pad.appendChild(button);
      });
      pad.addEventListener("keydown", (e) => /^\d$/.test(e.key) && put(e.key));
      return pad;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Jahresrückblick                                                     */
  /* ------------------------------------------------------------------ */

  /** Aussehen von Radio und Spotify: großes Player-Feld, Senderkacheln, Knöpfe. */
  const MusicLook = {
    scenes: {},

    /** Stadt im Abendrot (Radio) oder in Neonlicht (Spotify): selbst gezeichnet, damit keine fremden Fotos im Paket liegen. */
    scene(kind) {
      if (this.scenes[kind]) return this.scenes[kind];
      const neon = kind === "neon";
      let seed = neon ? 77 : 21;
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const sky = neon ? ["#0b0f2e", "#3a1160", "#b01266"] : ["#2a1f5c", "#b03a78", "#ff9a52"];
      const layers = neon ? ["#4a1770", "#24104f", "#0c0926"] : ["#a2486f", "#5b2a5c", "#1f1536"];
      const lamps = neon ? ["#37e6ff", "#ff3fa4", "#8f6bff"] : ["#ffd28a", "#ffb35c", "#ffe7bd"];
      let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x2="0" y2="1">${sky.map((color, i) => `<stop offset="${[0, 0.5, 0.86][i]}" stop-color="${color}"/>`).join("")}</linearGradient><radialGradient id="g"><stop stop-color="${neon ? "#ff4fb0" : "#ffe0a0"}" stop-opacity=".8"/><stop offset="1" stop-color="${neon ? "#ff4fb0" : "#ffb060"}" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="500" fill="url(#s)"/><circle cx="930" cy="330" r="260" fill="url(#g)"/>`;
      if (!neon) for (let i = 0; i < 9; i++) out += `<ellipse cx="${Math.round(300 + next() * 900)}" cy="${Math.round(50 + next() * 190)}" rx="${Math.round(90 + next() * 170)}" ry="${Math.round(4 + next() * 9)}" fill="#ffb3a0" opacity=".22"/>`;
      layers.forEach((color, depth) => {
        if (depth === 1) out += `<g fill="${color}"><path d="M838 500 846 214h8l8 286z"/><circle cx="850" cy="204" r="21"/><path d="M845 186 849 70h2l4 116z"/><rect x="838" y="176" width="24" height="7" rx="3"/></g>`;
        for (let x = -20; x < 1200; ) {
          const w = 34 + next() * 62;
          const h = [150, 120, 62][depth] + next() * [95, 90, 80][depth];
          const y = 500 - h;
          out += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(w + 1).toFixed(0)}" height="${h.toFixed(0)}" fill="${color}"/>`;
          if (depth) for (let r = y + 10; r < 490; r += 15) for (let c = x + 7; c < x + w - 9; c += 12) if (next() < 0.24) out += `<rect x="${c.toFixed(0)}" y="${r.toFixed(0)}" width="5" height="7" fill="${lamps[Math.floor(next() * 3)]}" opacity="${(0.35 + next() * 0.6).toFixed(2)}"/>`;
          x += w + (next() < 0.25 ? 12 : 0);
        }
      });
      return (this.scenes[kind] = `url("data:image/svg+xml,${encodeURIComponent(out + "</svg>")}")`);
    },

    wave() {
      const wave = el("div", "skyfin-hub-wave", { "aria-hidden": "true" });
      for (let i = 0; i < 56; i++) {
        const bar = el("i");
        bar.style.height = `${Math.round(13 + Math.abs(Math.sin(i * 0.72) * Math.cos(i * 0.181)) * 83)}%`;
        bar.style.animationDelay = `-${(i * 0.37).toFixed(2)}s`;
        wave.appendChild(bar);
      }
      return wave;
    },

    /** Kachel eines Senders: sein Logo auf farbigem Grund, ohne Logo sein Name als Schriftzug. */
    station(station) {
      const art = el("div", "skyfin-station");
      let hue = 0;
      for (const sign of station.name || "") hue = (hue * 31 + sign.charCodeAt(0)) % 360;
      art.style.setProperty("--hue", hue);
      const word = () => {
        const name = String(station.name || "").split(/\s+[-–|(]|[|(]/)[0].trim().slice(0, 26) || "Radio";
        const longest = Math.max(...name.split(/\s+/).map((part) => part.length));
        const text = el("span", "skyfin-station-word", { text: name });
        text.style.fontSize = `${Math.min(24, 118 / Math.max(longest, 4)).toFixed(1)}cqw`;
        art.appendChild(text);
      };
      if (!station.favicon) return word(), art;
      // Das Logo, groß und unscharf dahinter, gibt der Kachel seine Farben.
      const glow = el("img", "skyfin-station-glow", { src: station.favicon, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      const logo = el("img", "skyfin-station-logo", { src: station.favicon, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      logo.addEventListener("load", () => logo.classList.toggle("is-small", logo.naturalWidth > 0 && logo.naturalWidth < 64));
      logo.addEventListener("error", () => (glow.remove(), logo.remove(), word()));
      art.append(glow, logo);
      return art;
    },

    button(symbol, label, run, kind) {
      const button = el("button", `skyfin-hub-button${kind ? ` is-${kind}` : ""}`, { type: "button", title: label, "aria-label": label });
      button.dataset.key = label;
      button.appendChild(icon(symbol));
      button.addEventListener("click", run);
      return button;
    },

    volume(value, change) {
      const box = el("label", "skyfin-hub-volume", { title: T("Lautstärke") });
      const range = el("input", "", { type: "range", min: "0", max: "100", "aria-label": T("Lautstärke") });
      range.value = String(Math.round(value));
      range.addEventListener("input", () => change(Number(range.value), false));
      range.addEventListener("change", () => change(Number(range.value), true));
      box.append(icon("volume_up"), range);
      return box;
    },

    /** Lautstärke von Radio und Spotify in diesem Browser. */
    get level() {
      const saved = Number(localStorage.getItem("skyfin-music-volume") || NaN);
      return saved >= 0 && saved <= 100 ? saved : 80;
    },
    set level(value) {
      try {
        localStorage.setItem("skyfin-music-volume", String(value));
      } catch {}
    },

    /** Füllt das große Player-Feld neu, ohne dass die Tastatur ihren Platz verliert. */
    hero(box, { neon, art, tag, on, title, sub, line, middle, controls }) {
      const active = box.contains(document.activeElement) ? document.activeElement.dataset.key : "";
      box.classList.toggle("is-on", on === true);
      const scene = el("div", "skyfin-hub-scene");
      scene.style.backgroundImage = this.scene(neon ? "neon" : "dusk");
      const cover = el("div", "skyfin-hub-cover");
      cover.appendChild(art);
      const info = el("div", "skyfin-hub-info");
      const mark = el("div", "skyfin-hub-tag");
      mark.append(el("i"), el("span", "", { text: tag }));
      const row = el("div", "skyfin-hub-controls");
      row.append(...controls.filter(Boolean));
      info.append(mark, el("h3", "", { text: title, title }));
      if (sub) info.appendChild(el("p", "skyfin-hub-sub", { text: sub }));
      if (line) info.appendChild(el("p", "skyfin-hub-line", { text: line }));
      if (middle) info.appendChild(middle);
      info.appendChild(row);
      box.replaceChildren(scene, cover, info);
      if (active) [...box.querySelectorAll("[data-key]")].find((node) => node.dataset.key === active)?.focus({ preventScroll: true });
    },
  };

  /**
   * Bereich „Musik“: „Meine Musik“ (die Musikbibliothek oder ein Hinweis, wie man sie anlegt) und Radio.
   * Gespielt wird das Radio von einem eigenen kleinen Player unten links, der beim Blättern weiterläuft.
   */
  const MusicHub = {
    node: null,
    onKey: null,
    tab: "",
    run: 0,

    get GENRES() {
      return [
      ["Pop", "pop"], ["Rock", "rock"], [T("Nachrichten"), "news"], ["Jazz", "jazz"], [T("Klassik"), "classical"], ["Schlager", "schlager"],
      ["Dance", "dance"], ["Hip-Hop", "hip-hop"], [T("80er"), "80s"], ["Chillout", "chillout"], ["Oldies", "oldies"], [T("Kinder"), "kids"],
      ];
    },

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
      this.bars();
    },

    /** Die kleine Leiste unten links verschwindet, solange der große Player zu sehen ist. */
    bars() {
      const shown = this.node ? this.tab : "";
      if (RadioPlayer.bar) RadioPlayer.bar.hidden = shown === "radio";
      if (SpotifyHere.bar) SpotifyHere.bar.hidden = shown === "spotify";
      if (PodcastPlayer.bar) PodcastPlayer.bar.hidden = shown === "podcasts";
    },

    async call(method, path, body) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/radio${path}`, {
        method,
        cache: "no-store",
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw Object.assign(new Error(`radio: ${response.status}`), { status: response.status });
      return response.status === 204 ? null : response.json();
    },

    /** [library]: die Musikbibliothek im Bereich, sonst null. */
    open(library, wanted) {
      const s = session();
      if (!s) return;
      this.close();
      HeroTrailer.stop();
      Preview.hide();
      this.library = library;
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-music", { role: "dialog", "aria-modal": "true", "aria-label": T("Musik") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("headphones"), el("h2", "", { text: T("Musik") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      this.tabs = el("div", "skyfin-year-tabs", { role: "tablist" });
      this.body = el("div", "skyfin-music-body");
      const parts = musicParts();
      if (!parts.length) return;
      parts.forEach(([key, label]) => {
        const tab = el("button", "skyfin-row-tab", { type: "button", role: "tab", text: label });
        tab.dataset.tab = key;
        tab.addEventListener("click", () => this.show(key));
        this.tabs.appendChild(tab);
      });
      box.append(head, this.tabs, this.body);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      uiHost().appendChild(backdrop);
      this.node = backdrop;
      const first = library ? parts[0] : parts.find(([key]) => key !== "mine") || parts[0];
      this.show(parts.some(([key]) => key === wanted) ? wanted : first[0]);
    },

    show(key) {
      this.tab = key;
      this.tabs.querySelectorAll(".skyfin-row-tab").forEach((tab) => {
        const on = tab.dataset.tab === key;
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-selected", String(on));
      });
      this.body.replaceChildren();
      this.bars();
      if (key === "mine") this.mine();
      else if (key === "spotify") SpotifyTab.show(this.body);
      else if (key === "podcasts") PodcastTab.show(this.body);
      else this.radio();
    },

    /** Meine Musik: zuletzt hinzugefügte Alben und der Weg in die ganze Bibliothek, ohne Bibliothek ein Hinweis. */
    async mine() {
      const library = this.library;
      if (!library) {
        const admin = Nav.isAdmin === true;
        const box = el("div", "skyfin-music-empty-body");
        box.append(
          el("p", "skyfin-music-empty-lead", { text: T("Auf diesem Server gibt es noch keine Musik.") }),
          el("p", "", {
            text: admin
              ? T("Lege in Jellyfin eine Bibliothek vom Typ „Musik“ an, dann erscheinen hier deine Alben, Interpreten und Playlists.")
              : T("Sobald ein Administrator eine Musikbibliothek anlegt, erscheinen hier Alben, Interpreten und Playlists."),
          }),
        );
        if (admin) {
          const create = el("button", "skyfin-btn skyfin-btn-primary", { type: "button" });
          create.append(icon("add"), el("span", "", { text: T("Musikbibliothek anlegen") }));
          create.addEventListener("click", () => {
            this.close();
            location.hash = "#/dashboard/libraries";
          });
          box.appendChild(create);
        }
        this.body.appendChild(box);
        return;
      }
      const whole = el("a", "skyfin-btn skyfin-btn-primary", { href: libraryHref(library) });
      whole.append(icon("library_music"), el("span", "", { text: T("Ganze Bibliothek öffnen") }));
      whole.addEventListener("click", () => this.close());
      const grid = el("div", "skyfin-music-grid");
      this.body.append(whole, el("h3", "skyfin-music-heading", { text: T("Neu hinzugefügt") }), grid);
      const mine = ++this.run;
      let albums = [];
      try {
        albums = await API.latest(session().userId, { ParentId: library.Id, IncludeItemTypes: "MusicAlbum", Limit: 24, Fields: "PrimaryImageAspectRatio", EnableImageTypes: "Primary", ImageTypeLimit: 1 });
      } catch {}
      if (mine !== this.run) return;
      (Array.isArray(albums) ? albums : itemsOf(albums)).forEach((album) => {
        const card = el("a", "skyfin-music-card", { href: detailsHref(album), title: album.Name || "" });
        const art = el("div", "skyfin-music-art");
        const tag = album.ImageTags && album.ImageTags.Primary;
        if (tag) art.appendChild(el("img", "", { src: imageUrl(album.Id, "Primary", { tag, fillWidth: 240, fillHeight: 240 }), alt: "", loading: "lazy" }));
        else art.appendChild(icon("album"));
        card.append(art, el("span", "skyfin-music-name", { text: album.Name || "" }), el("span", "skyfin-music-sub", { text: album.AlbumArtist || "" }));
        card.addEventListener("click", () => this.close());
        grid.appendChild(card);
      });
      if (!grid.childElementCount) grid.appendChild(el("p", "skyfin-music-hint", { text: T("Hier ist noch nichts.") }));
    },

    /** Radio: Lieblingssender, Beliebt, Suche und Genres. */
    async radio() {
      const chips = el("div", "skyfin-music-chips");
      const field = el("input", "skyfin-music-search", { type: "search", placeholder: T("Sender suchen"), "aria-label": T("Sender suchen") });
      const grid = el("div", "skyfin-music-grid skyfin-station-grid");
      this.hero = el("section", "skyfin-hub", { "aria-label": "Radio" });
      this.list = [];
      const land = el("select", "skyfin-music-search skyfin-music-land", { "aria-label": T("Land"), title: T("Land") });
      const bar = el("div", "skyfin-music-bar");
      bar.append(field, land);
      this.body.append(this.hero, bar, chips, grid);
      this.paint();
      const parts = [["favorites", T("Lieblingssender"), "favorite"], ["top", T("Beliebt"), "star"], ...this.GENRES.map(([name, tag]) => [tag, name, ""])];
      const pick = (key) => {
        chips.querySelectorAll("button").forEach((chip) => chip.classList.toggle("is-active", chip.dataset.key === key));
        field.value = "";
        this.stations(grid, key);
      };
      this.lands(land);
      land.addEventListener("change", () => {
        this.country = land.value;
        const chip = chips.querySelector("button.is-active");
        const text = field.value.trim();
        if (!chip && text.length > 1) this.stations(grid, "search", text);
        // Die Lieblingssender gelten für alle Länder; wer ein Land wählt, will dessen Sender sehen.
        else pick(chip && chip.dataset.key !== "favorites" ? chip.dataset.key : "top");
      });
      parts.forEach(([key, name, symbol]) => {
        const chip = el("button", "skyfin-row-tab", { type: "button" });
        chip.dataset.key = key;
        if (symbol) chip.appendChild(icon(symbol));
        chip.appendChild(el("span", "", { text: name }));
        chip.addEventListener("click", () => pick(key));
        chips.appendChild(chip);
      });
      let wait = 0;
      field.addEventListener("input", () => {
        clearTimeout(wait);
        wait = setTimeout(() => {
          const text = field.value.trim();
          if (text.length < 2) return;
          chips.querySelectorAll("button").forEach((chip) => chip.classList.remove("is-active"));
          this.stations(grid, "search", text);
        }, 400);
      });
      await RadioPlayer.loadFavorites();
      pick(RadioPlayer.favorites.length ? "favorites" : "top");
    },

    /** Auswahl der Länder: erst alle, dann die Nachbarn, dann alphabetisch in der Sprache der Oberfläche. */
    async lands(select) {
      if (this.country === undefined) this.country = CONFIG.radioCountry || "";
      let names = null;
      try {
        names = new Intl.DisplayNames([Lang.current], { type: "region" });
      } catch {}
      const name = (code) => {
        try {
          return (names && names.of(code)) || code;
        } catch {
          return code;
        }
      };
      const fill = (codes) => {
        const near = ["DE", "AT", "CH"];
        const rest = [...new Set([...codes, ...(this.country ? [this.country] : [])])].filter((code) => !near.includes(code));
        rest.sort((a, b) => name(a).localeCompare(name(b)));
        select.replaceChildren(el("option", "", { value: "", text: T("Alle Länder") }), ...[...near, ...rest].map((code) => el("option", "", { value: code, text: name(code) })));
        select.value = this.country;
      };
      fill([]);
      try {
        fill((await this.call("GET", "/countries")).map((entry) => entry.code));
      } catch {}
    },

    async stations(grid, key, text) {
      const mine = ++this.run;
      grid.replaceChildren(el("div", "skyfin-spinner"));
      const country = this.country || "";
      let list;
      try {
        if (key === "favorites") list = RadioPlayer.favorites;
        else if (key === "top") list = await this.call("GET", buildQuery({ top: true, country }).replace("?", "/stations?"));
        else if (key === "search") list = await this.call("GET", "/stations" + buildQuery({ q: text, country }));
        else list = await this.call("GET", "/stations" + buildQuery({ tag: key, country }));
      } catch {
        list = null;
      }
      if (mine !== this.run || !this.node) return;
      grid.replaceChildren();
      if (!list) return grid.appendChild(el("p", "skyfin-music-hint", { text: T("Das Senderverzeichnis antwortet gerade nicht.") }));
      if (!list.length)
        return grid.appendChild(el("p", "skyfin-music-hint", { text: key === "favorites" ? T("Noch keine Lieblingssender. Merke dir Sender mit dem Herz.") : T("Keine Sender gefunden.") }));
      this.list = list;
      list.forEach((station) => grid.appendChild(this.card(station, () => key === "favorites" && this.stations(grid, key))));
      this.paint();
    },

    /** Der Sender im großen Feld: der laufende, sonst der erste aus der Liste. */
    get station() {
      return RadioPlayer.station || (this.list || [])[0] || null;
    },

    /** Vor und zurück durch die Sender, die gerade zu sehen sind. */
    step(by) {
      const list = this.list || [];
      if (!list.length) return;
      const at = list.findIndex((station) => RadioPlayer.station && station.id === RadioPlayer.station.id);
      RadioPlayer.play(list[at < 0 ? 0 : (at + by + list.length) % list.length]);
    },

    /** Großes Player-Feld und die Markierung der laufenden Kachel. */
    paint() {
      if (!this.node || this.tab !== "radio" || !this.hero || !this.hero.isConnected) return;
      this.bars();
      const station = this.station;
      const current = RadioPlayer.station;
      const on = Boolean(current && RadioPlayer.audio && !RadioPlayer.audio.paused);
      this.body.querySelectorAll(".skyfin-radio-card").forEach((card) => {
        const same = Boolean(current && card.dataset.id === current.id);
        card.classList.toggle("is-current", same);
        card.classList.toggle("is-playing", same && on);
      });
      this.hero.hidden = !station;
      if (!station) return;
      const liked = RadioPlayer.isFavorite(station.id);
      const many = (this.list || []).length > 1;
      let land = station.country || "";
      if (/^[A-Z]{2}$/.test(station.countryCode || ""))
        try {
          land = new Intl.DisplayNames([Lang.current], { type: "region" }).of(station.countryCode) || land;
        } catch {}
      const tags = String(station.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 2).join(", ");
      const problem = current && RadioPlayer.state;
      MusicLook.hero(this.hero, {
        art: MusicLook.station(station),
        tag: on ? "LIVE" : current ? T("Pausiert") : T("Bereit"),
        on,
        title: station.name,
        sub: problem || tags || "Radio",
        line: problem ? [tags, land].filter(Boolean).join(" · ") : land,
        middle: MusicLook.wave(),
        controls: [
          many && MusicLook.button("skip_previous", T("Vorheriger Sender"), () => this.step(-1)),
          MusicLook.button(on ? "pause" : "play_arrow", on ? T("Pause") : T("Abspielen"), () => (current ? RadioPlayer.toggle() : RadioPlayer.play(station)), "main"),
          many && MusicLook.button("skip_next", T("Nächster Sender"), () => this.step(1)),
          MusicLook.button(liked ? "favorite" : "favorite_border", liked ? T("Aus Lieblingssendern entfernen") : T("Zu Lieblingssendern"), () => RadioPlayer.toggleFavorite(station), liked ? "liked" : ""),
          MusicLook.volume(MusicLook.level, (value) => {
            MusicLook.level = value;
            if (RadioPlayer.audio) RadioPlayer.audio.volume = value / 100;
          }),
        ],
      });
    },

    card(station, changed) {
      const card = el("div", "skyfin-music-card skyfin-radio-card", { role: "button", tabindex: "0", title: station.name });
      card.dataset.id = station.id;
      const art = el("div", "skyfin-music-art");
      const beat = el("span", "skyfin-station-beat", { "aria-hidden": "true" });
      beat.append(el("i"), el("i"), el("i"));
      art.append(MusicLook.station(station), beat);
      const heart = el("button", "skyfin-radio-heart", { type: "button" });
      const paint = () => {
        const on = RadioPlayer.isFavorite(station.id);
        heart.replaceChildren(icon(on ? "favorite" : "favorite_border"));
        heart.title = on ? T("Aus Lieblingssendern entfernen") : T("Zu Lieblingssendern");
        heart.setAttribute("aria-label", heart.title);
        heart.classList.toggle("is-on", on);
      };
      paint();
      heart.addEventListener("click", async (e) => {
        e.stopPropagation();
        await RadioPlayer.toggleFavorite(station);
        paint();
        changed();
      });
      art.appendChild(heart);
      const sub = [String(station.tags || "").split(",").slice(0, 2).join(", "), station.country].filter(Boolean)[0] || "";
      card.append(art, el("span", "skyfin-music-name", { text: station.name }), el("span", "skyfin-music-sub", { text: sub }));
      const play = () => {
        RadioPlayer.play(station);
        this.node.querySelector(".skyfin-music").scrollTo({ top: 0, behavior: CONFIG.reduceMotion ? "auto" : "smooth" });
      };
      card.addEventListener("click", play);
      card.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), play()));
      return card;
    },
  };

  /**
   * Reiter „Spotify“: eigenes Konto verbinden, stöbern und ein Spotify-Gerät steuern. Alles läuft über den Server,
   * der Browser bekommt weder Schlüssel noch Zugang. Gespielt wird nie hier, sondern auf dem gewählten Gerät.
   */
  /**
   * Skyfin im Browser als Spotify-Gerät, mit Spotifys Web Playback SDK. Läuft weiter, während man blättert, mit kleiner Leiste
   * unten links. Browser erlauben das nur auf https-Seiten.
   */
  const SpotifyHere = {
    player: null,
    id: "",
    failed: false,
    paused: true,
    bar: null,

    possible() {
      return window.isSecureContext && !this.failed;
    },

    start() {
      if (this.player || this.loading || !this.possible()) return;
      this.loading = true;
      if (!this.watching) {
        this.watching = true;
        // Beginnt ein Film, schweigt die Musik; stumme Vorschauen stören nicht.
        document.addEventListener("play", (e) => e.target && !e.target.muted && this.pause(), true);
      }
      const create = () => {
        this.loading = false;
        if (this.player) return;
        const player = new window.Spotify.Player({
          name: T("Skyfin im Browser"),
          volume: MusicLook.level / 100,
          getOAuthToken: (done) => SpotifyTab.call("GET", "token").then((data) => done(data.token)).catch(() => {}),
        });
        this.player = player;
        const on = (name, run) => player.addListener(name, (data) => player === this.player && run(data || {}));
        on("ready", ({ device_id }) => ((this.id = device_id), SpotifyTab.refresh()));
        on("not_ready", () => (this.id = ""));
        on("player_state_changed", (state) => this.heard(state));
        on("initialization_error", () => this.fail());
        on("authentication_error", () => this.stop());
        on("account_error", () => (this.fail(), Toast.show(T("Dafür braucht dieses Konto Spotify Premium."), "error", 5000)));
        on("playback_error", () => Toast.show(T("Dieses Lied lässt sich hier nicht abspielen."), "error", 5000));
        player.connect();
      };
      if (window.Spotify && window.Spotify.Player) return create();
      window.onSpotifyWebPlaybackSDKReady = create;
      const script = el("script", "", { src: "https://sdk.scdn.co/spotify-player.js" });
      script.addEventListener("error", () => this.fail());
      document.head.appendChild(script);
    },

    fail() {
      this.failed = true;
      this.loading = false;
      this.stop();
      SpotifyTab.painted = "";
      SpotifyTab.refresh();
    },

    /** Browser lassen Ton erst nach einem Klick zu; darum gleich beim Klick aufrufen. */
    unlock() {
      if (this.player) Promise.resolve(this.player.activateElement()).catch(() => {});
    },

    /** Die eigene Gerätekennung; wartet kurz, falls der Player noch startet. */
    async ready() {
      for (let i = 0; i < 40 && !this.id && (this.player || this.loading); i++) await new Promise((next) => setTimeout(next, 200));
      return this.id;
    },

    pause() {
      if (this.player && !this.paused) this.player.pause();
    },

    stop() {
      const player = this.player;
      this.player = null;
      this.id = "";
      this.paused = true;
      if (player) player.disconnect();
      this.hide();
    },

    hide() {
      this.pause();
      if (this.bar) this.bar.remove();
      this.bar = null;
    },

    heard(state) {
      const song = state.track_window && state.track_window.current_track;
      const began = song && !state.paused && this.paused;
      this.paused = !song || state.paused === true;
      if (began) {
        RadioPlayer.stop();
        PodcastPlayer.stop();
      }
      // Nach dem Schließen meldet sich die Pause noch einmal; die Leiste kommt erst mit dem nächsten Lied zurück.
      if (!song || (!this.bar && this.paused)) return;
      if (!this.bar) {
        this.bar = el("div", "skyfin-radio-bar skyfin-spotify-here", { role: "region", "aria-label": "Spotify" });
        uiHost().appendChild(this.bar);
      }
      const art = el("div", "skyfin-radio-bar-art");
      const image = ((song.album && song.album.images) || [])[0];
      if (image) art.appendChild(el("img", "", { src: image.url, alt: "", referrerpolicy: "no-referrer" }));
      else art.appendChild(icon("music_note"));
      const words = el("div", "skyfin-radio-bar-words");
      words.append(el("strong", "", { text: song.name }), el("span", "", { text: [...(song.artists || []).map((artist) => artist.name).slice(0, 2), "Spotify"].join(" · ") }));
      const button = (symbol, label, run) => {
        const b = el("button", `skyfin-radio-bar-button${/^(play_arrow|pause)$/.test(symbol) ? " is-main" : ""}`, { type: "button", title: label, "aria-label": label });
        b.appendChild(icon(symbol));
        b.addEventListener("click", run);
        return b;
      };
      this.bar.replaceChildren(
        art,
        words,
        button("skip_previous", T("Zurück"), () => this.player.previousTrack()),
        button(this.paused ? "play_arrow" : "pause", this.paused ? T("Abspielen") : T("Pause"), () => (this.unlock(), this.player.togglePlay())),
        button("skip_next", T("Weiter"), () => this.player.nextTrack()),
        button("close", T("Musik beenden"), () => this.hide()),
      );
      this.bar.classList.toggle("is-on", !this.paused);
      this.reopen(this.bar, "spotify");
      MusicHub.bars();
      clearTimeout(this.told);
      this.told = setTimeout(() => SpotifyTab.refresh(), 700);
    },

    /** Ein Klick auf Bild oder Text der Leiste öffnet den großen Player. */
    reopen(bar, tab) {
      bar.querySelectorAll(".skyfin-radio-bar-art, .skyfin-radio-bar-words").forEach((part) => part.addEventListener("click", () => MusicHub.open(MusicHub.library, tab)));
    },
  };

  const SpotifyTab = {
    PAGE: 20,
    device: "",
    timer: 0,
    run: 0,

    available: () => CONFIG.spotify === true && !Kids.active(),

    async call(method, path, query, body) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/spotify/${path}${query ? `?${new URLSearchParams(query)}` : ""}`, {
        method,
        cache: "no-store",
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`spotify: ${response.status}`), { reason: data.reason || "" });
      return data;
    },

    api(method, path, query, body) {
      return this.call(method, `api/${path}`, query, body);
    },

    problem(error) {
      return (
        {
          device: T("Kein Spotify-Gerät gefunden. Öffne Spotify auf dem Handy, dem Fernseher oder einem Lautsprecher und wähle es dann hier aus."),
          here: T("Der Spotify-Player in Skyfin ist noch nicht bereit. Versuche es gleich noch einmal oder wähle ein anderes Gerät."),
          premium: T("Dafür braucht dieses Konto Spotify Premium."),
          limit: T("Spotify nimmt gerade keine weiteren Anfragen an. Bitte warte etwas."),
          key: T("Spotify lehnt den hinterlegten Schlüssel ab. Bitte sag dem Administrator Bescheid."),
          forbidden: T("Das erlaubt Spotify hier nicht."),
          missing: T("Das gibt Spotify nicht heraus."),
        }[error && error.reason] || T("Spotify antwortet gerade nicht.")
      );
    },

    fail(error) {
      if (error && error.reason === "reconnect" && this.root && this.root.isConnected) return this.show(this.root);
      Toast.show(this.problem(error), "error", 5000);
    },

    async show(root) {
      this.root = root;
      clearInterval(this.timer);
      const mine = ++this.run;
      root.replaceChildren(el("div", "skyfin-spinner"));
      let status = null;
      try {
        status = await this.call("GET", "status");
      } catch {}
      if (mine !== this.run || !root.isConnected) return;
      root.replaceChildren();
      if (!status || !status.available) return root.appendChild(el("p", "skyfin-music-hint", { text: status ? T("Spotify ist für dieses Konto nicht verfügbar.") : T("Spotify antwortet gerade nicht.") }));
      if (status.connected) this.browse(status);
      else this.welcome(status);
    },

    /** Konto verbinden: das erste oder, mit adding, ein weiteres. */
    welcome(status, adding, again) {
      const box = el("div", "skyfin-music-empty-body");
      box.append(
        el("p", "skyfin-music-empty-lead", { text: again ? T("Spotify-Konto neu verbinden") : adding ? T("Weiteres Spotify-Konto verbinden") : T("Verbinde dein Spotify-Konto") }),
        el("p", "", { text: T("Danach siehst du hier deine Playlists, Alben und Lieblingssongs und steuerst Spotify auf deinen Geräten. Du brauchst Spotify Premium. Skyfin speichert nur die Verbindung, nicht dein Passwort.") }),
      );
      const go = el("button", "skyfin-btn skyfin-btn-primary", { type: "button" });
      go.append(icon("link"), el("span", "", { text: T("Mit Spotify verbinden") }));
      const note = el("p", "", { text: again ? T("Einmal nötig, damit Skyfin selbst abspielen darf.") : adding ? T("Ist im Browser noch das andere Konto angemeldet, wähle bei Spotify „Nicht du?“.") : "" });
      const keys = status.keys || [];
      const key = el("select", "skyfin-music-search skyfin-music-land", { "aria-label": T("Zugang"), title: T("Zugang") });
      keys.forEach((one, index) => key.appendChild(el("option", "", { value: one.id, text: one.name ? T("Zugang: {0}", one.name) : T("Zugang {0}", index + 1) })));
      // Neu verbinden: über den Zugang dieses Kontos. Sonst den ersten vorschlagen, über den noch keins verbunden ist.
      const used = (status.accounts || []).map((one) => one.key);
      const mine = again ? (status.accounts || []).find((one) => one.id === status.account) : keys.find((one) => !used.includes(one.id));
      const wanted = mine && (again ? mine.key : mine.id);
      if (keys.some((one) => one.id === wanted)) key.value = wanted;
      const buttons = el("div", "skyfin-spotify-buttons");
      buttons.append(go);
      if (keys.length > 1) buttons.append(key);
      if (adding) {
        const back = el("button", "skyfin-btn", { type: "button", text: T("Abbrechen") });
        back.addEventListener("click", () => this.show(this.root));
        buttons.append(back);
      }
      go.addEventListener("click", async () => {
        // Das Fenster gleich beim Klick öffnen, sonst hält der Browser es für Werbung.
        const tab = window.open("", "_blank");
        try {
          const { url } = await this.call("POST", "login", keys.length > 1 ? { key: key.value } : null);
          if (tab) {
            tab.opener = null;
            tab.location.href = url;
          } else location.href = url;
          note.textContent = T("Melde dich im neuen Fenster an. Hier geht es danach von selbst weiter.");
          this.wait(status.stamp || 0);
        } catch (error) {
          if (tab) tab.close();
          this.fail(error);
        }
      });
      box.append(buttons, note);
      this.root.appendChild(box);
    },

    wait(stamp) {
      clearInterval(this.timer);
      const root = this.root;
      const until = Date.now() + 600000;
      this.timer = setInterval(async () => {
        if (!root.isConnected || root !== this.root || Date.now() > until) return clearInterval(this.timer);
        const status = await this.call("GET", "status").catch(() => null);
        if (status && status.connected && status.stamp !== stamp && root.isConnected && root.querySelector(".skyfin-music-empty-body")) this.show(root);
      }, 2500);
    },

    browse(status) {
      const root = this.root;
      this.status = status;
      if (status.player) SpotifyHere.start();
      this.player = el("section", "skyfin-hub skyfin-spotify-player", { "aria-label": "Spotify" });
      const field = el("input", "skyfin-music-search", { type: "search", placeholder: T("Bei Spotify suchen"), "aria-label": T("Bei Spotify suchen") });
      const accounts = status.accounts || [];
      const who = el("select", "skyfin-music-search skyfin-music-land skyfin-spotify-who", { "aria-label": T("Spotify-Konto"), title: T("Spotify-Konto") });
      accounts.forEach((one) => who.appendChild(el("option", "", { value: one.id, text: one.name || "Spotify" })));
      who.appendChild(el("option", "", { value: "+", text: T("+ Konto hinzufügen") }));
      who.value = status.account;
      who.addEventListener("change", async () => {
        who.blur();
        if (who.value === "+") {
          // Laufende Antworten und das Nachsehen beim Player enden hier.
          this.run++;
          clearInterval(this.timer);
          root.replaceChildren();
          return this.welcome(status, true);
        }
        this.device = "";
        SpotifyHere.stop();
        await this.call("POST", "use", { account: who.value }).catch((error) => this.fail(error));
        this.show(root);
      });
      const account = el("button", "skyfin-spotify-account", { type: "button", title: T("Spotify-Konto trennen"), "aria-label": T("Spotify-Konto trennen") });
      account.append(icon("logout"));
      account.addEventListener("click", async () => {
        if (!window.confirm(T("Spotify-Konto „{0}“ trennen? Skyfin löscht dann die gespeicherte Verbindung.", status.name || "Spotify"))) return;
        this.device = "";
        SpotifyHere.stop();
        await this.call("POST", "logout", status.account ? { account: status.account } : null).catch((error) => this.fail(error));
        this.show(root);
      });
      const bar = el("div", "skyfin-music-bar");
      bar.append(field, who, account);
      const chips = el("div", "skyfin-music-chips");
      this.content = el("div", "skyfin-spotify-content");
      root.append(this.player, bar, chips, this.content, el("p", "skyfin-spotify-source", { text: T("Inhalte von Spotify") }));
      const pick = (key) => {
        chips.querySelectorAll("button").forEach((chip) => chip.classList.toggle("is-active", chip.dataset.key === key));
        field.value = "";
        this.section(key);
      };
      [
        ["playlists", "Playlists", "queue_music"],
        ["albums", T("Alben"), "album"],
        ["songs", T("Lieblingssongs"), "favorite"],
        ["recent", T("Zuletzt gehört"), "history"],
      ].forEach(([key, name, symbol]) => {
        const chip = el("button", "skyfin-row-tab", { type: "button" });
        chip.dataset.key = key;
        chip.append(icon(symbol), el("span", "", { text: name }));
        chip.addEventListener("click", () => pick(key));
        chips.appendChild(chip);
      });
      let wait = 0;
      field.addEventListener("input", () => {
        clearTimeout(wait);
        wait = setTimeout(() => {
          const text = field.value.trim();
          if (text.length < 2) return;
          chips.querySelectorAll("button").forEach((chip) => chip.classList.remove("is-active"));
          this.section("search", text);
        }, 600);
      });
      pick("playlists");
      this.watch();
    },

    /** Was Spotify schickt, in eine Form bringen: Titel, Alben und Playlists. */
    entry(raw, kind) {
      if (!raw || !raw.uri) return null;
      const album = raw.album || {};
      const images = raw.images || album.images || [];
      const by = (raw.artists || []).map((artist) => artist.name).join(", ");
      return {
        kind: kind || raw.type,
        id: raw.id,
        uri: raw.uri,
        name: raw.name || "",
        by: by || (raw.owner && raw.owner.display_name) || "",
        image: (images.find((image) => image.width && image.width <= 320) || images[0] || {}).url || "",
        link: (raw.external_urls && raw.external_urls.spotify) || "",
        ms: raw.duration_ms || 0,
        explicit: raw.explicit === true,
      };
    },

    async load(key, offset, text) {
      const page = { limit: this.PAGE, offset };
      const tidy = (list) => list.filter(Boolean);
      if (key === "search") {
        const found = await this.api("GET", "search", { q: text, type: "track,album,playlist", limit: 10 });
        const part = (name) => ((found[name] && found[name].items) || []).map((raw) => this.entry(raw));
        return { list: tidy([...part("tracks"), ...part("albums"), ...part("playlists")]), more: false };
      }
      if (key === "recent") {
        const seen = new Set();
        const data = await this.api("GET", "me/player/recently-played", { limit: this.PAGE });
        return { list: tidy((data.items || []).map((row) => this.entry(row.track, "track"))).filter((song) => !seen.has(song.uri) && seen.add(song.uri)), more: false };
      }
      const data = await this.api("GET", { playlists: "me/playlists", albums: "me/albums", songs: "me/tracks" }[key], page);
      return { list: tidy((data.items || []).map((row) => this.entry(key === "albums" ? row.album : key === "songs" ? row.track : row, { playlists: "playlist", albums: "album", songs: "track" }[key]))), more: Boolean(data.next) };
    },

    /** Eine Übersicht aus Karten oder, bei Liedern, eine Liste. */
    async section(key, text) {
      const mine = ++this.run;
      const box = this.content;
      box.replaceChildren(el("div", "skyfin-spinner"));
      const songs = key === "songs" || key === "recent";
      const place = el("div", songs ? "skyfin-spotify-tracks" : "skyfin-music-grid");
      const all = [];
      const add = async (offset) => {
        const { list, more } = await this.load(key, offset, text);
        if (mine !== this.run) return;
        if (!offset) box.replaceChildren(place);
        list.forEach((entry) => {
          all.push(entry);
          place.appendChild(songs ? this.track(entry, all.length, () => this.play({ uris: all.slice(all.indexOf(entry), all.indexOf(entry) + 50).map((song) => song.uri) })) : this.card(entry));
        });
        if (!all.length) place.appendChild(el("p", "skyfin-music-hint", { text: key === "search" ? T("Nichts gefunden.") : T("Hier ist noch nichts.") }));
        if (more) this.more(box, () => add(offset + this.PAGE));
      };
      await add(0).catch((error) => this.broken(mine, box, error));
    },

    broken(mine, box, error) {
      if (mine !== this.run) return;
      if (error && error.reason === "reconnect") return this.show(this.root);
      box.replaceChildren(el("p", "skyfin-music-hint", { text: this.problem(error) }));
    },

    more(box, next) {
      const button = el("button", "skyfin-btn", { type: "button", text: T("Mehr anzeigen") });
      button.addEventListener("click", async () => {
        button.disabled = true;
        await next().catch((error) => this.fail(error));
        button.remove();
      });
      box.appendChild(button);
    },

    card(entry) {
      const card = el("div", "skyfin-music-card skyfin-spotify-card", { role: "button", tabindex: "0", title: entry.name });
      const art = el("div", "skyfin-music-art");
      if (entry.image) art.appendChild(el("img", "", { src: entry.image, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }));
      else art.appendChild(icon("album"));
      const kind = { track: T("Lied"), album: T("Album"), playlist: "Playlist" }[entry.kind];
      card.append(art, el("span", "skyfin-music-name", { text: entry.name }), el("span", "skyfin-music-sub", { text: [kind, entry.by].filter(Boolean).join(" · ") }));
      const open = () => (entry.kind === "track" ? this.play({ uris: [entry.uri] }) : this.detail(entry));
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open()));
      return card;
    },

    track(entry, number, play) {
      const row = el("div", "skyfin-spotify-track", { role: "button", tabindex: "0", title: entry.name });
      const words = el("span", "skyfin-spotify-words");
      words.append(el("strong", "", { text: entry.name }), el("span", "", { text: (entry.explicit ? "🅴 " : "") + entry.by }));
      const seconds = Math.round(entry.ms / 1000);
      row.append(el("span", "skyfin-spotify-number", { text: String(number) }), words, el("span", "skyfin-spotify-time", { text: seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "" }));
      row.addEventListener("click", play);
      row.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), play()));
      return row;
    },

    outside(entry) {
      const link = el("a", "skyfin-btn", { href: entry.link, target: "_blank", rel: "noopener noreferrer" });
      link.append(icon("open_in_new"), el("span", "", { text: T("In Spotify öffnen") }));
      return link;
    },

    async detail(entry) {
      const mine = ++this.run;
      const box = this.content;
      const head = el("div", "skyfin-spotify-head");
      const words = el("div", "skyfin-spotify-headwords");
      const buttons = el("div", "skyfin-spotify-buttons");
      const play = el("button", "skyfin-btn skyfin-btn-primary", { type: "button" });
      play.append(icon("play_arrow"), el("span", "", { text: T("Abspielen") }));
      play.addEventListener("click", () => this.play({ context_uri: entry.uri }));
      buttons.append(play);
      if (/^https:\/\/open\.spotify\.com\//.test(entry.link)) buttons.append(this.outside(entry));
      words.append(el("h3", "", { text: entry.name }), el("p", "", { text: entry.by }), buttons);
      if (entry.image) head.appendChild(el("img", "", { src: entry.image, alt: "", referrerpolicy: "no-referrer" }));
      head.appendChild(words);
      const place = el("div", "skyfin-spotify-tracks");
      const rest = el("div", "skyfin-spotify-content");
      rest.append(place, el("div", "skyfin-spinner"));
      box.replaceChildren(head, rest);
      let count = 0;
      const add = async (offset) => {
        const data = await this.api("GET", entry.kind === "album" ? `albums/${entry.id}/tracks` : `playlists/${entry.id}/items`, { limit: 50, offset });
        if (mine !== this.run) return;
        rest.querySelectorAll(".skyfin-spinner").forEach((node) => node.remove());
        (data.items || []).forEach((row) => {
          const song = this.entry(entry.kind === "album" ? row : row && (row.item || row.track));
          if (song) place.appendChild(this.track(song, ++count, () => this.play({ context_uri: entry.uri, offset: { uri: song.uri } })));
        });
        if (!count) place.appendChild(el("p", "skyfin-music-hint", { text: T("Hier ist noch nichts.") }));
        if (data.next) this.more(rest, () => add(offset + 50));
      };
      await add(0).catch((error) => {
        // Manche Playlists zeigt Spotify anderen Programmen nicht; abspielen lassen sie sich trotzdem.
        if (error && ["forbidden", "missing"].includes(error.reason)) error = Object.assign(new Error(), { reason: "missing" });
        this.broken(mine, rest, error);
      });
    },

    async play(body) {
      SpotifyHere.unlock();
      try {
        const device = await this.target();
        const start = () => this.api("PUT", "me/player/play", { device_id: device }, body || {});
        // Ein eben erst angemeldetes Gerät kennt Spotify manchmal noch nicht überall.
        await start().catch((error) => {
          if (error.reason !== "device" && error.reason !== "missing") throw error;
          return new Promise((next) => setTimeout(next, 1500)).then(start);
        });
        RadioPlayer.pause();
        PodcastPlayer.pause();
        this.soon();
      } catch (error) {
        if (error.reason === "device") this.device = "";
        this.fail(error);
      }
    },

    /** Das gewählte Gerät, sonst Skyfin selbst, sonst das aktive oder irgendeins, das gerade bereit ist. */
    async target() {
      if (this.device) return this.device;
      if (this.status && this.status.player && SpotifyHere.possible()) {
        SpotifyHere.start();
        const here = await SpotifyHere.ready();
        if (here) return here;
        // Nicht still auf ein anderes Gerät ausweichen, womöglich in einem anderen Zimmer.
        if (SpotifyHere.possible()) throw Object.assign(new Error("not ready"), { reason: "here" });
      }
      const { devices = [] } = await this.api("GET", "me/player/devices");
      const one = devices.find((device) => device.is_active) || devices.find((device) => !device.is_restricted);
      if (!one) throw Object.assign(new Error("no device"), { reason: "device" });
      return one.id;
    },

    async command(method, path, query) {
      try {
        await this.api(method, `me/player/${path}`, query);
        this.soon();
      } catch (error) {
        this.fail(error);
      }
    },

    soon() {
      setTimeout(() => this.refresh(), 900);
    },

    /** Solange der Reiter offen und sichtbar ist, alle paar Sekunden nachsehen, was läuft. */
    watch() {
      clearInterval(this.timer);
      const root = this.root;
      this.painted = "";
      this.time = null;
      this.refresh();
      let beat = 0;
      this.timer = setInterval(() => {
        if (!root.isConnected || !root.contains(this.player)) return clearInterval(this.timer);
        if (!document.hidden && ++beat % 8 === 0) this.refresh();
        this.tick();
      }, 1000);
    },

    /** Zwischen zwei Antworten von Spotify läuft die Zeit hier weiter. */
    tick() {
      const time = this.time;
      const box = this.player && this.player.querySelector(".skyfin-hub-time");
      if (!time || !box) return;
      const range = box.querySelector("input");
      if (range.matches(":active")) return;
      const now = Math.min(time.length, time.at + (time.on ? Date.now() - time.since : 0));
      if (time.on && time.length && now >= time.length && !time.over) {
        time.over = true;
        this.soon();
      }
      range.max = String(time.length);
      range.value = String(now);
      range.style.setProperty("--part", `${time.length ? (now / time.length) * 100 : 0}%`);
      box.querySelector("span").textContent = this.clock(now);
    },

    clock(ms) {
      const seconds = Math.round(ms / 1000);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    },

    async refresh() {
      const box = this.player;
      if (!box || !box.isConnected) return;
      let state;
      let devices;
      try {
        [state, { devices = [] }] = await Promise.all([this.api("GET", "me/player"), this.api("GET", "me/player/devices")]);
      } catch (error) {
        if (error.reason === "reconnect") this.show(this.root);
        return;
      }
      const print = JSON.stringify([state.item && state.item.uri, state.is_playing, state.shuffle_state, state.repeat_state, SpotifyHere.id, this.device, devices.map((device) => [device.id, device.name, device.is_active])]);
      this.time = state.item ? { at: state.progress_ms || 0, since: Date.now(), on: state.is_playing === true, length: state.item.duration_ms || 0 } : null;
      // Nicht neu zeichnen, während jemand das Gerät auswählt oder einen Regler zieht.
      if (print === this.painted || box.querySelector("input:active")) return this.tick();
      if (box.contains(document.activeElement && document.activeElement.closest("select"))) return;
      this.painted = print;
      const song = this.entry(state.item, "track");
      const active = devices.find((device) => device.is_active);
      if (this.device && !devices.some((device) => device.id === this.device)) this.device = "";
      const own = SpotifyHere.possible();
      const others = devices.filter((device) => device.id && device.id !== SpotifyHere.id);
      // Angezeigt wird, wo es gerade spielt, sonst, wo es spielen würde.
      const elsewhere = state.is_playing && active && active.id !== SpotifyHere.id ? active.id : this.device;
      const place = elsewhere || (own && this.status.player ? "here" : active ? active.id : "");
      const album = (state.item && state.item.album) || {};
      const picture = ((album.images || [])[0] || {}).url || (song && song.image);
      const art = picture ? el("img", "skyfin-hub-picture", { src: picture, alt: "", referrerpolicy: "no-referrer" }) : icon("music_note");
      const select = el("select", "skyfin-music-search skyfin-music-land", { "aria-label": T("Gerät"), title: T("Gerät") });
      if (!place) select.appendChild(el("option", "", { value: "", text: others.length || own ? T("Gerät wählen") : T("Kein Gerät bereit") }));
      if (own) select.appendChild(el("option", "", { value: "here", text: T("Dieser Browser") }));
      others.forEach((device) => select.appendChild(el("option", "", { value: device.id, text: device.name })));
      select.value = place;
      select.addEventListener("change", async () => {
        const here = select.value === "here";
        select.blur();
        if (here && !this.status.player) {
          this.run++;
          clearInterval(this.timer);
          this.root.replaceChildren();
          return this.welcome(this.status, true, true);
        }
        if (here) SpotifyHere.unlock();
        this.device = here ? "" : select.value;
        this.painted = "";
        if (!state.item) return;
        try {
          const target = await this.target();
          await this.api("PUT", "me/player", null, { device_ids: [target], play: state.is_playing === true });
          this.soon();
        } catch (error) {
          this.fail(error);
        }
      });
      const time = el("div", "skyfin-hub-time");
      const range = el("input", "", { type: "range", min: "0", max: "1", step: "1000", "aria-label": T("Stelle im Lied") });
      range.addEventListener("input", () => (time.querySelector("span").textContent = this.clock(Number(range.value))));
      range.addEventListener("change", () => {
        const to = Math.round(Number(range.value));
        if (this.time) Object.assign(this.time, { at: to, since: Date.now(), over: false });
        this.command("PUT", "seek", { position_ms: to });
      });
      time.append(range, el("span", "", { text: "0:00" }), el("span", "", { text: song ? this.clock(song.ms) : "" }));
      const loop = state.repeat_state || "off";
      const here = place === "here";
      const loud = here ? MusicLook.level : active ? active.volume_percent : null;
      const B = MusicLook;
      B.hero(box, {
        neon: true,
        art,
        tag: "Spotify",
        on: state.is_playing === true,
        title: song ? song.name : T("Gerade läuft nichts"),
        sub: song ? song.by : T("Wähle ein Gerät und dann etwas zum Abspielen."),
        line: song ? [album.name, String(album.release_date || "").slice(0, 4)].filter(Boolean).join(" · ") : "",
        middle: song ? time : null,
        controls: [
          song && B.button("shuffle", T("Zufallswiedergabe"), () => this.command("PUT", "shuffle", { state: state.shuffle_state !== true }), state.shuffle_state ? "active" : ""),
          song && B.button("skip_previous", T("Zurück"), () => this.command("POST", "previous")),
          song && (state.is_playing ? B.button("pause", T("Pause"), () => this.command("PUT", "pause"), "main") : B.button("play_arrow", T("Abspielen"), () => this.play(), "main")),
          song && B.button("skip_next", T("Weiter"), () => this.command("POST", "next")),
          song && B.button(loop === "track" ? "repeat_one" : "repeat", T("Wiederholen"), () => this.command("PUT", "repeat", { state: { off: "context", context: "track", track: "off" }[loop] || "off" }), loop === "off" ? "" : "active"),
          song && typeof loud === "number" && !(active && active.supports_volume === false && !here) &&
            B.volume(loud, (value, done) => {
              if (!here) return done && this.command("PUT", "volume", { volume_percent: value });
              B.level = value;
              if (SpotifyHere.player) SpotifyHere.player.setVolume(value / 100);
            }),
          select,
        ],
      });
      this.tick();
    },
  };

  /** Reiter „Podcasts“ im Bereich „Musik“: suchen, abonnieren, weiterhören. Gespielt wird direkt vom Anbieter. */
  const PodcastTab = {
    run: 0,
    mine: { shows: [], resume: [] },

    get GENRES() {
      return [
        [T("Nachrichten"), "1489"], ["Comedy", "1303"], ["True Crime", "1488"], [T("Gesellschaft"), "1324"], [T("Wissenschaft"), "1533"], [T("Geschichte"), "1487"],
        [T("Hörspiele"), "1483"], [T("Sport"), "1545"], [T("Wirtschaft"), "1321"], [T("Technik"), "1318"], [T("Gesundheit"), "1512"], [T("Film und Fernsehen"), "1309"], [T("Kinder"), "1305"],
      ];
    },

    async call(method, path, body) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/podcasts/${path}${Kids.active() ? (path.includes("?") ? "&" : "?") + "kids=1" : ""}`, {
        method,
        cache: "no-store",
        keepalive: Boolean(body),
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw Object.assign(new Error(`podcasts: ${response.status}`), { status: response.status });
      return response.status === 204 ? null : response.json();
    },

    async show(root) {
      this.root = root;
      this.hero = el("section", "skyfin-hub skyfin-podcast-player", { "aria-label": "Podcast" });
      const field = el("input", "skyfin-music-search", { type: "search", placeholder: T("Podcasts suchen"), "aria-label": T("Podcasts suchen") });
      const bar = el("div", "skyfin-music-bar");
      bar.appendChild(field);
      this.chips = el("div", "skyfin-music-chips");
      this.content = el("div", "skyfin-spotify-content");
      root.append(this.hero, bar, this.chips, this.content);
      this.paint();
      const parts = [["mine", T("Meine Podcasts"), "favorite"], ["new", T("Neue Folgen"), "fiber_new"], ["top", T("Beliebt"), "star"], ...(Kids.active() ? [] : this.GENRES.map(([name, id]) => [id, name, ""]))];
      parts.forEach(([key, name, symbol]) => {
        const chip = el("button", "skyfin-row-tab", { type: "button" });
        chip.dataset.key = key;
        if (symbol) chip.appendChild(icon(symbol));
        chip.appendChild(el("span", "", { text: name }));
        chip.addEventListener("click", () => ((field.value = ""), this.pick(key)));
        this.chips.appendChild(chip);
      });
      let wait = 0;
      field.addEventListener("input", () => {
        clearTimeout(wait);
        wait = setTimeout(() => {
          const text = field.value.trim();
          if (text.length > 1) this.pick("search", text);
        }, 450);
      });
      const mine = ++this.run;
      try {
        this.mine = await this.call("GET", "mine");
      } catch {}
      if (mine === this.run && root.isConnected) this.pick(this.mine.shows.length || this.mine.resume.length ? "mine" : "top");
    },

    async pick(key, text) {
      const mine = ++this.run;
      const box = this.content;
      this.back = () => this.pick(key, text);
      this.chips.querySelectorAll("button").forEach((chip) => chip.classList.toggle("is-active", chip.dataset.key === key));
      box.replaceChildren(el("div", "skyfin-spinner"));
      try {
        if (key === "mine") {
          this.mine = await this.call("GET", "mine");
          if (mine !== this.run) return;
          box.replaceChildren();
          if (this.mine.resume.length) box.append(el("h3", "skyfin-music-heading", { text: T("Weiterhören") }), this.rows(this.mine.resume, true));
          if (this.mine.shows.length) box.append(el("h3", "skyfin-music-heading", { text: T("Abonniert") }), this.grid(this.mine.shows));
          if (!box.childElementCount) box.appendChild(el("p", "skyfin-music-hint", { text: T("Noch nichts abonniert. Such oben nach einem Podcast oder stöbere unter „Beliebt“.") }));
          return;
        }
        const list = await this.call("GET", key === "new" ? "new" : "shows" + buildQuery(key === "search" ? { q: text } : { genre: key === "top" ? "" : key }));
        if (mine !== this.run) return;
        box.replaceChildren();
        if (!list.length) box.appendChild(el("p", "skyfin-music-hint", { text: key === "new" ? T("Hier stehen die neuesten Folgen deiner abonnierten Podcasts.") : T("Keine Podcasts gefunden.") }));
        else box.appendChild(key === "new" ? this.rows(list, true) : this.grid(list));
      } catch {
        if (mine === this.run) box.replaceChildren(el("p", "skyfin-music-hint", { text: T("Das Podcast-Verzeichnis antwortet gerade nicht.") }));
      }
    },

    grid(shows) {
      const grid = el("div", "skyfin-music-grid");
      shows.forEach((show) => {
        const card = el("div", "skyfin-music-card", { role: "button", tabindex: "0", title: show.name });
        const art = el("div", "skyfin-music-art");
        art.appendChild(this.image(show.image));
        card.append(art, el("span", "skyfin-music-name", { text: show.name }), el("span", "skyfin-music-sub", { text: show.author }));
        card.addEventListener("click", () => this.detail(show));
        card.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), this.detail(show)));
        grid.appendChild(card);
      });
      return grid;
    },

    image(address) {
      if (!address) return icon("podcasts");
      const image = el("img", "", { src: address, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      image.addEventListener("error", () => image.replaceWith(icon("podcasts")));
      return image;
    },

    async detail(show) {
      const mine = ++this.run;
      const box = this.content;
      this.chips.querySelectorAll("button").forEach((chip) => chip.classList.remove("is-active"));
      const back = el("button", "skyfin-btn", { type: "button" });
      back.append(icon("arrow_back"), el("span", "", { text: T("Zurück") }));
      const leave = this.back;
      back.addEventListener("click", () => (leave ? leave() : this.pick("mine")));
      const head = el("div", "skyfin-spotify-head");
      const words = el("div", "skyfin-spotify-headwords");
      const buttons = el("div", "skyfin-spotify-buttons");
      buttons.appendChild(back);
      const text = el("p", "skyfin-podcast-text", { tabindex: "0", title: T("Klicken für den ganzen Text") });
      text.addEventListener("click", () => text.classList.toggle("is-expanded"));
      words.append(el("h3", "", { text: show.name }), el("p", "skyfin-music-sub", { text: show.author }), text, buttons);
      const art = el("div", "skyfin-podcast-cover");
      art.appendChild(this.image(show.image));
      head.append(art, words);
      const rest = el("div", "skyfin-spotify-content");
      rest.appendChild(el("div", "skyfin-spinner"));
      box.replaceChildren(head, rest);
      let data;
      try {
        data = await this.call("GET", `shows/${show.id}`);
      } catch (error) {
        if (mine === this.run) rest.replaceChildren(el("p", "skyfin-music-hint", { text: error.status === 403 ? T("Dieser Podcast ist nichts für die Kinderansicht.") : T("Dieser Podcast antwortet gerade nicht.") }));
        return;
      }
      if (mine !== this.run) return;
      text.textContent = data.text;
      let on = data.subscribed;
      const follow = el("button", "skyfin-btn skyfin-btn-primary", { type: "button" });
      const paint = () => {
        follow.replaceChildren(icon(on ? "check" : "add"), el("span", "", { text: on ? T("Abonniert") : T("Abonnieren") }));
        follow.classList.toggle("skyfin-btn-primary", !on);
      };
      paint();
      follow.addEventListener("click", async () => {
        follow.disabled = true;
        try {
          this.mine = on ? await this.call("DELETE", `mine/${show.id}`) : await this.call("POST", "mine", data.show);
          on = !on;
          paint();
        } catch {
          Toast.show(T("Das hat nicht geklappt."), "error");
        }
        follow.disabled = false;
      });
      buttons.prepend(follow);
      rest.replaceChildren(data.episodes.length ? this.rows(data.episodes, false) : el("p", "skyfin-music-hint", { text: T("Keine Folgen gefunden.") }));
    },

    /** Folgen untereinander, je 40 auf einmal. [named]: aus verschiedenen Podcasts, mit Bild und Name. */
    rows(list, named) {
      const box = el("div", "skyfin-spotify-tracks");
      const more = el("button", "skyfin-btn", { type: "button", text: T("Mehr anzeigen") });
      let count = 0;
      const add = () => {
        list.slice(count, count + 40).forEach((entry) => box.insertBefore(this.row(entry, named), more));
        count += 40;
        more.hidden = count >= list.length;
      };
      more.addEventListener("click", add);
      box.appendChild(more);
      add();
      return box;
    },

    row(entry, named) {
      const { show, episode } = entry;
      const row = el("div", "skyfin-spotify-track skyfin-podcast-row", { role: "button", tabindex: "0", title: episode.title });
      row.dataset.id = episode.id;
      const lead = el("span", "skyfin-podcast-lead");
      if (named) lead.appendChild(this.image(episode.image || show.image));
      lead.appendChild(icon("play_arrow"));
      const words = el("span", "skyfin-spotify-words");
      const facts = el("span", "skyfin-podcast-facts");
      const line = el("span", "skyfin-podcast-line");
      line.appendChild(el("i"));
      words.append(el("strong", "", { text: episode.title }), facts, line);
      if (episode.text && !named) words.appendChild(el("span", "skyfin-podcast-about", { text: episode.text }));
      const done = el("button", "skyfin-podcast-done", { type: "button" });
      row.append(lead, words, done);
      const paint = () => {
        const left = episode.length - entry.position;
        facts.textContent = [named && show.name, PodcastPlayer.date(episode.date), entry.done ? T("Gehört") : entry.position > 0 && episode.length ? T("noch {0}", PodcastPlayer.span(left)) : PodcastPlayer.span(episode.length)].filter(Boolean).join(" · ");
        line.hidden = !entry.position || !episode.length;
        line.firstChild.style.width = `${episode.length ? Math.min(100, (entry.position / episode.length) * 100) : 0}%`;
        row.classList.toggle("is-done", entry.done);
        done.replaceChildren(icon(entry.done ? "check_circle" : "check_circle_outline"));
        done.title = entry.done ? T("Als ungehört markieren") : T("Als gehört markieren");
        done.setAttribute("aria-label", done.title);
      };
      row.paint = paint;
      row.entry = entry;
      paint();
      done.addEventListener("click", async (e) => {
        e.stopPropagation();
        const next = !entry.done;
        try {
          await this.call("POST", "progress", { show, episode, position: 0, done: next });
          Object.assign(entry, { done: next, position: 0 });
          paint();
        } catch {
          Toast.show(T("Das hat nicht geklappt."), "error");
        }
      });
      const play = () => {
        const now = PodcastPlayer.entry;
        if (now && now.episode.id === episode.id) PodcastPlayer.toggle();
        else PodcastPlayer.play(entry);
        const shell = MusicHub.node && MusicHub.node.querySelector(".skyfin-music");
        if (shell) shell.scrollTo({ top: 0, behavior: CONFIG.reduceMotion ? "auto" : "smooth" });
      };
      row.addEventListener("click", play);
      row.addEventListener("keydown", (e) => e.target === row && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), play()));
      return row;
    },

    paint() {
      if (!MusicHub.node || MusicHub.tab !== "podcasts" || !this.hero || !this.hero.isConnected) return;
      MusicHub.bars();
      const player = PodcastPlayer;
      const entry = player.entry;
      const on = player.playing;
      this.root.querySelectorAll(".skyfin-podcast-row").forEach((row) => {
        const same = Boolean(entry && row.dataset.id === entry.episode.id);
        if (same && row.entry !== entry) Object.assign(row.entry, { position: entry.position, done: entry.done });
        if (same) row.paint();
        row.classList.toggle("is-current", same);
        row.querySelector(".skyfin-podcast-lead > .material-icons").textContent = same && on ? "pause" : "play_arrow";
      });
      this.hero.hidden = !entry;
      if (!entry) return;
      const { show, episode } = entry;
      const art = el("div", "skyfin-podcast-art");
      art.appendChild(this.image(episode.image || show.image));
      const time = el("div", "skyfin-hub-time");
      const range = el("input", "", { type: "range", min: "0", max: String(Math.max(1, Math.round(player.length))), step: "1", "aria-label": T("Stelle in der Folge") });
      range.value = String(Math.round(player.position));
      const label = el("span", "", { text: player.clock(player.position) });
      range.addEventListener("input", () => ((player.dragging = true), (label.textContent = player.clock(Number(range.value)))));
      range.addEventListener("change", () => ((player.dragging = false), player.seek(Number(range.value))));
      time.append(range, label, el("span", "", { text: player.clock(player.length) }));
      const speed = el("select", "skyfin-music-search skyfin-music-land", { "aria-label": T("Tempo"), title: T("Tempo") });
      [0.8, 1, 1.25, 1.5, 1.75, 2].forEach((value) => speed.appendChild(el("option", "", { value: String(value), text: `${value.toLocaleString(Lang.locale())}×` })));
      speed.value = String(player.speed);
      speed.addEventListener("change", () => (player.speed = Number(speed.value)));
      const B = MusicLook;
      B.hero(this.hero, {
        neon: true,
        art,
        tag: on ? T("Läuft") : T("Pausiert"),
        on,
        title: episode.title,
        sub: show.name,
        line: player.state || PodcastPlayer.date(episode.date),
        middle: time,
        controls: [
          B.button("replay_10", T("10 Sekunden zurück"), () => player.skip(-10)),
          B.button(on ? "pause" : "play_arrow", on ? T("Pause") : T("Abspielen"), () => player.toggle(), "main"),
          B.button("forward_30", T("30 Sekunden vor"), () => player.skip(30)),
          B.button("queue_music", T("Zum Podcast"), () => this.detail(show)),
          B.volume(B.level, (value) => {
            B.level = value;
            if (player.audio) player.audio.volume = value / 100;
          }),
          speed,
        ],
      });
    },

    /** Nur die Zeit, viermal je Sekunde; alles andere bleibt stehen. */
    move() {
      if (!this.hero || !this.hero.isConnected || PodcastPlayer.dragging) return;
      const time = this.hero.querySelector(".skyfin-hub-time");
      if (!time) return;
      const [range, now, all] = time.children;
      range.max = String(Math.max(1, Math.round(PodcastPlayer.length)));
      range.value = String(Math.round(PodcastPlayer.position));
      now.textContent = PodcastPlayer.clock(PodcastPlayer.position);
      all.textContent = PodcastPlayer.clock(PodcastPlayer.length);
    },
  };

  /** Spielt Podcasts, läuft beim Blättern weiter und merkt sich die Stelle auf dem Server. */
  const PodcastPlayer = {
    audio: null,
    bar: null,
    entry: null,
    state: "",
    told: 0,

    get playing() {
      return Boolean(this.audio && this.entry && !this.audio.paused);
    },
    /** Bis die Datei da ist, gilt die gemerkte Stelle. */
    get position() {
      return !this.entry ? 0 : this.start > 0 ? this.start : (this.audio && this.audio.currentTime) || 0;
    },
    get length() {
      const own = this.audio && this.audio.duration;
      return own && isFinite(own) ? own : (this.entry && this.entry.episode.length) || 0;
    },
    get speed() {
      const saved = Number(localStorage.getItem("skyfin-podcast-speed") || 1);
      return saved >= 0.5 && saved <= 3 ? saved : 1;
    },
    set speed(value) {
      try {
        localStorage.setItem("skyfin-podcast-speed", String(value));
      } catch {}
      if (this.audio) this.audio.playbackRate = value;
    },

    clock(seconds) {
      const all = Math.max(0, Math.floor(seconds || 0));
      const h = Math.floor(all / 3600);
      const m = Math.floor(all / 60) % 60;
      return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(all % 60).padStart(2, "0")}`;
    },

    span(seconds) {
      return seconds > 0 ? ScreenLock.duration(Math.max(60, seconds)) : "";
    },

    date(text) {
      const date = new Date(text);
      return text && !isNaN(date) ? date.toLocaleDateString(Lang.locale(), { day: "numeric", month: "short", year: "numeric" }) : "";
    },

    play(entry) {
      if (!this.audio) {
        const audio = (this.audio = new Audio());
        audio.preload = "auto";
        audio.volume = MusicLook.level / 100;
        audio.addEventListener("loadedmetadata", () => {
          if (this.start > 0 && this.start < audio.duration - 5) audio.currentTime = this.start;
          this.start = 0;
          audio.playbackRate = this.speed;
          this.paint();
        });
        ["play", "playing", "waiting", "error"].forEach((name) => audio.addEventListener(name, () => this.paint(name)));
        audio.addEventListener("pause", () => (this.tell(), this.paint()));
        audio.addEventListener("ended", () => (this.tell(true), this.paint()));
        audio.addEventListener("timeupdate", () => {
          if (!this.entry) return;
          if (!this.start) this.entry.position = Math.floor(audio.currentTime);
          PodcastTab.move();
          if (!audio.paused && Date.now() - this.told > 15000) this.tell();
        });
        // Beginnt ein Video oder Lied, hört der Podcast auf; stumme Vorschauen stören nicht.
        document.addEventListener("play", (e) => e.target && !e.target.muted && this.pause(), true);
        window.addEventListener("pagehide", () => this.playing && this.tell());
      }
      this.tell();
      RadioPlayer.stop();
      SpotifyHere.hide();
      if (entry.done) Object.assign(entry, { done: false, position: 0 });
      this.entry = entry;
      this.start = entry.position || 0;
      this.told = Date.now();
      this.audio.src = entry.episode.url;
      this.audio.play().catch((error) => error.name !== "AbortError" && this.paint("error"));
      this.paint();
    },

    toggle() {
      if (!this.entry) return;
      if (this.playing) return this.audio.pause();
      if (this.audio.error || !this.audio.src) return this.play(this.entry);
      RadioPlayer.stop();
      SpotifyHere.hide();
      this.audio.play().catch(() => this.paint("error"));
    },

    pause() {
      if (this.playing) this.audio.pause();
    },

    seek(to) {
      if (!this.entry) return;
      this.audio.currentTime = Math.max(0, Math.min(to, this.length - 1));
      this.entry.position = Math.floor(this.audio.currentTime);
      PodcastTab.move();
    },

    skip(by) {
      this.seek(this.position + by);
    },

    /** Stelle auf dem Server merken, damit es auf jedem Gerät dort weitergeht. */
    tell(done) {
      const entry = this.entry;
      if (!entry || this.start > 0 || !this.audio || !this.audio.duration) return;
      this.told = Date.now();
      if (done) Object.assign(entry, { done: true, position: 0 });
      const length = Math.round(this.length) || entry.episode.length;
      entry.episode.length = length;
      PodcastTab.call("POST", "progress", { show: entry.show, episode: entry.episode, position: done ? 0 : Math.floor(this.audio.currentTime), done: done === true }).catch(() => {});
    },

    stop() {
      if (this.entry) {
        // Die Meldung „pause“ kommt erst, wenn die Folge schon weg ist; darum die Stelle gleich merken.
        if (this.playing) this.tell();
        this.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
      }
      this.entry = null;
      this.state = "";
      if (this.bar) this.bar.remove();
      this.bar = null;
      PodcastTab.paint();
    },

    paint(event) {
      const entry = this.entry;
      if (!entry) return PodcastTab.paint();
      this.state = event === "error" ? T("Diese Folge lässt sich gerade nicht abspielen.") : event === "waiting" ? T("Verbinde …") : "";
      PodcastTab.paint();
      if (!this.bar) {
        this.bar = el("div", "skyfin-radio-bar skyfin-spotify-here", { role: "region", "aria-label": "Podcast" });
        uiHost().appendChild(this.bar);
      }
      const art = el("div", "skyfin-radio-bar-art");
      art.appendChild(PodcastTab.image(entry.episode.image || entry.show.image));
      const words = el("div", "skyfin-radio-bar-words");
      words.append(el("strong", "", { text: entry.episode.title }), el("span", "", { text: this.state || entry.show.name }));
      const button = (symbol, label, run) => {
        const b = el("button", `skyfin-radio-bar-button${/^(play_arrow|pause)$/.test(symbol) ? " is-main" : ""}`, { type: "button", title: label, "aria-label": label });
        b.appendChild(icon(symbol));
        b.addEventListener("click", run);
        return b;
      };
      const on = this.playing;
      this.bar.replaceChildren(
        art,
        words,
        button("replay_10", T("10 Sekunden zurück"), () => this.skip(-10)),
        button(on ? "pause" : "play_arrow", on ? T("Pause") : T("Abspielen"), () => this.toggle()),
        button("forward_30", T("30 Sekunden vor"), () => this.skip(30)),
        button("close", T("Podcast beenden"), () => this.stop()),
      );
      this.bar.classList.toggle("is-on", on);
      SpotifyHere.reopen(this.bar, "podcasts");
      MusicHub.bars();
    },
  };

  /** Menüpunkt „Mediatheken“: Sendungen der öffentlich-rechtlichen Sender, gespielt direkt vom Sender. */
  const Mediathek = {
    node: null,
    run: 0,
    COLORS: { ARD: "#0a4a9c", ZDF: "#e8641b", ZDFneo: "#1b9e9b", ZDFinfo: "#b3202c", "ZDF-tivi": "#3f9b1f", "ARTE.DE": "#e8451a", "3Sat": "#b01f2e", KiKA: "#1c8fd6", ONE: "#7a2f9a", PHOENIX: "#3c5a78", ORF: "#c2202f", SRF: "#a81220", tagesschau24: "#0b3f86", "Funk.net": "#3a3a3a" },
    NAMES: { "ARTE.DE": "ARTE", "ZDF-tivi": "ZDFtivi", "3Sat": "3sat", PHOENIX: "phoenix", "Funk.net": "funk" },

    enabled: () => CONFIG.mediathek === true,
    channel(name) {
      return this.NAMES[name] || name;
    },

    async call(method, path, body) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/mediathek/${path}${Kids.active() ? (path.includes("?") ? "&" : "?") + "kids=1" : ""}`, {
        method,
        cache: "no-store",
        keepalive: Boolean(body),
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw Object.assign(new Error(`mediathek: ${response.status}`), { status: response.status });
      return response.json();
    },

    close() {
      if (!this.node) return;
      this.run++;
      this.watcher?.disconnect();
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    open() {
      this.close();
      HeroTrailer.stop();
      Preview.hide();
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-music skyfin-mediathek", { role: "dialog", "aria-modal": "true", "aria-label": T("Mediatheken") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("ondemand_video"), el("h2", "", { text: T("Mediatheken") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      const field = el("input", "skyfin-music-search", { type: "search", placeholder: T("Sendung suchen"), "aria-label": T("Sendung suchen") });
      const station = el("select", "skyfin-music-search skyfin-music-land", { "aria-label": T("TV-Sender"), title: T("TV-Sender") });
      station.appendChild(el("option", "", { value: "", text: T("Alle Sender") }));
      const bar = el("div", "skyfin-music-bar");
      bar.append(field, station);
      const chips = el("div", "skyfin-music-chips");
      this.content = el("div", "skyfin-spotify-content");
      const body = el("div", "skyfin-music-body");
      body.append(bar, chips, this.content);
      box.append(head, body);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape" || MediathekPlayer.node) return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      uiHost().appendChild(backdrop);
      this.node = backdrop;
      const kids = Kids.active();
      const parts = [["mine", T("Meine Sendungen"), "favorite"], ["new", T("Neu"), "fiber_new"], ...(kids ? [] : [["movies", T("Filme"), ""], ["crime", T("Krimis"), ""], ["docs", T("Dokus"), ""], ["news", T("Nachrichten"), ""], ["culture", T("Kultur"), ""], ["kids", T("Kinder"), ""]])];
      let now = "new";
      const pick = (key, text) => {
        now = key;
        chips.querySelectorAll("button").forEach((chip) => chip.classList.toggle("is-active", chip.dataset.key === key));
        if (key !== "search") field.value = "";
        this.load(key, text || "", station.value);
      };
      parts.forEach(([key, name, symbol]) => {
        const chip = el("button", "skyfin-row-tab", { type: "button" });
        chip.dataset.key = key;
        if (symbol) chip.appendChild(icon(symbol));
        chip.appendChild(el("span", "", { text: name }));
        chip.addEventListener("click", () => pick(key));
        chips.appendChild(chip);
      });
      let wait = 0;
      field.addEventListener("input", () => {
        clearTimeout(wait);
        wait = setTimeout(() => {
          const text = field.value.trim();
          if (text.length > 1) pick("search", text);
        }, 450);
      });
      // Die Merkliste gilt für alle Sender; wer einen wählt, will dessen Sendungen sehen.
      station.addEventListener("change", () => pick(now === "mine" ? "new" : now, field.value.trim()));
      this.call("GET", "channels")
        .then((list) => list.forEach((name) => station.appendChild(el("option", "", { value: name, text: this.channel(name) }))))
        .catch(() => {});
      close.focus();
      this.refresh = () => now === "mine" && pick("mine");
      const mine = ++this.run;
      this.call("GET", "mine")
        .then((own) => mine === this.run && pick(own.resume.length || own.saved.length ? "mine" : "new"))
        .catch(() => mine === this.run && pick("new"));
    },

    async load(key, text, channel) {
      const mine = ++this.run;
      const box = this.content;
      box.replaceChildren(el("div", "skyfin-spinner"));
      const hint = (words) => box.replaceChildren(el("p", "skyfin-music-hint", { text: words }));
      try {
        if (key === "mine") {
          const own = await this.call("GET", "mine");
          if (mine !== this.run) return;
          box.replaceChildren();
          [[T("Weiterschauen"), own.resume], [T("Gemerkt"), own.saved]].forEach(([name, list]) => {
            if (!list.length) return;
            const grid = el("div", "skyfin-media-grid");
            grid.append(...list.map((entry) => this.card(entry)));
            box.append(el("h3", "skyfin-music-heading", { text: name }), grid);
          });
          if (!box.childElementCount) hint(T("Noch nichts gemerkt. Merke dir Sendungen mit dem Herz."));
          return;
        }
        const grid = el("div", "skyfin-media-grid");
        const known = new Set();
        const add = async (offset) => {
          const data = await this.call("GET", "items" + buildQuery({ q: text, kind: key === "search" ? "" : key, channel, offset }));
          if (mine !== this.run) return;
          if (!offset) box.replaceChildren(grid);
          data.items.filter((entry) => !known.has(entry.item.id) && known.add(entry.item.id)).forEach((entry) => grid.appendChild(this.card(entry)));
          if (!known.size && !data.next) return hint(T("Keine Sendungen gefunden."));
          if (!data.next) return;
          const more = el("button", "skyfin-btn", { type: "button", text: T("Mehr anzeigen") });
          more.addEventListener("click", async () => {
            more.disabled = true;
            try {
              await add(data.next);
              more.remove();
            } catch {
              more.disabled = false;
              Toast.show(T("Das Verzeichnis der Mediatheken antwortet gerade nicht."), "error");
            }
          });
          box.appendChild(more);
        };
        await add(0);
      } catch {
        if (mine === this.run) hint(T("Das Verzeichnis der Mediatheken antwortet gerade nicht."));
      }
    },

    date(item) {
      return item.date ? new Date(item.date * 1000).toLocaleDateString(Lang.locale(), { day: "numeric", month: "short", year: "numeric" }) : "";
    },

    /** Titelbild von der Seite des Senders, erst wenn die Karte zu sehen ist. Gibt es keines, bleibt die Farbkarte. */
    images: new Map(),
    watcher: null,
    picture(art, page) {
      if (!page || typeof IntersectionObserver !== "function") return;
      this.watcher ||= new IntersectionObserver((seen) =>
        seen.forEach(async ({ target, isIntersecting }) => {
          if (!isIntersecting) return;
          this.watcher.unobserve(target);
          const from = target.dataset.page;
          if (!this.images.has(from)) this.images.set(from, this.call("GET", "image" + buildQuery({ page: from })).then((data) => data.image || "", () => (this.images.delete(from), "")));
          const url = await this.images.get(from);
          if (!url || !target.isConnected) return;
          const img = el("img", "skyfin-media-image", { src: url, alt: "", referrerPolicy: "no-referrer" });
          img.addEventListener("load", () => target.classList.add("has-image"));
          img.addEventListener("error", () => img.remove());
          target.prepend(img);
        }),
      );
      art.dataset.page = page;
      this.watcher.observe(art);
    },

    /** Farbe des Senders, darauf der Name der Sendung; darüber legt sich das Titelbild, sobald es da ist. */
    card(entry) {
      const { item } = entry;
      const card = el("div", "skyfin-music-card skyfin-media-card", { role: "button", tabindex: "0", title: item.text ? `${item.title}\n\n${item.text}` : item.title });
      const art = el("div", "skyfin-music-art skyfin-media-art");
      let hue = 0;
      for (const sign of item.channel) hue = (hue * 31 + sign.charCodeAt(0)) % 360;
      art.style.setProperty("--tone", this.COLORS[item.channel] || `hsl(${hue} 55% 36%)`);
      art.append(el("span", "skyfin-media-channel", { text: this.channel(item.channel) }), el("span", "skyfin-media-topic", { text: item.topic || item.title }));
      this.picture(art, item.page);
      if (item.length) art.appendChild(el("span", "skyfin-media-length", { text: ScreenLock.duration(item.length) }));
      const line = el("span", "skyfin-podcast-line");
      line.appendChild(el("i"));
      art.appendChild(line);
      const heart = el("button", "skyfin-radio-heart", { type: "button" });
      card.paint = () => {
        line.hidden = !entry.position || !item.length;
        line.firstChild.style.width = `${item.length ? Math.min(100, (entry.position / item.length) * 100) : 0}%`;
        heart.replaceChildren(icon(entry.saved ? "favorite" : "favorite_border"));
        heart.title = entry.saved ? T("Nicht mehr merken") : T("Merken");
        heart.setAttribute("aria-label", heart.title);
        heart.classList.toggle("is-on", entry.saved);
      };
      card.paint();
      heart.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          await this.call("POST", entry.saved ? "forget" : "mine", item);
          entry.saved = !entry.saved;
          card.paint();
        } catch {
          Toast.show(T("Das hat nicht geklappt."), "error");
        }
      });
      art.appendChild(heart);
      card.append(art, el("span", "skyfin-music-name", { text: item.title }), el("span", "skyfin-music-sub", { text: [item.topic, this.date(item)].filter(Boolean).join(" · ") }));
      const play = () => MediathekPlayer.open(entry, () => (card.paint(), this.refresh && this.refresh()));
      card.addEventListener("click", play);
      card.addEventListener("keydown", (e) => e.target === card && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), play()));
      return card;
    },
  };

  /** Video einer Sendung im ganzen Fenster, mit gemerkter Stelle. */
  const MediathekPlayer = {
    node: null,

    async script() {
      if (window.Hls) return;
      await new Promise((done, fail) => {
        const node = el("script", "", { src: `${SCRIPT_BASE}rooms/assets/hls.js` });
        node.addEventListener("load", done);
        node.addEventListener("error", fail);
        document.head.appendChild(node);
      });
    },

    open(entry, closed) {
      this.close();
      const { item } = entry;
      PodcastPlayer.pause();
      RadioPlayer.pause();
      SpotifyHere.pause();
      const node = el("div", "skyfin-media-player", { role: "dialog", "aria-modal": "true", "aria-label": item.title });
      const video = el("video", "", { playsinline: "" });
      video.controls = true;
      const head = el("div", "skyfin-media-head");
      const back = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      back.appendChild(icon("arrow_back"));
      back.addEventListener("click", () => this.close());
      const words = el("div", "skyfin-media-words");
      words.append(el("strong", "", { text: item.title }), el("span", "", { text: [Mediathek.channel(item.channel), item.topic, Mediathek.date(item)].filter(Boolean).join(" · ") }));
      head.append(back, words);
      const note = el("div", "skyfin-media-note");
      note.hidden = true;
      node.append(video, head, note);
      this.node = node;
      this.video = video;
      this.closed = closed;
      let hls = null;
      let small = false;
      let start = entry.position || 0;
      const alive = () => this.node === node;
      const fail = () => {
        if (!alive()) return;
        // Erst die kleinere Fassung versuchen, dann aufgeben.
        if (!small && item.small) {
          small = true;
          start = video.currentTime || start;
          return load(item.small);
        }
        const link = el("a", "skyfin-btn skyfin-btn-primary", { href: item.page || "#", target: "_blank", rel: "noopener noreferrer" });
        link.append(icon("open_in_new"), el("span", "", { text: T("Beim Sender öffnen") }));
        note.replaceChildren(el("p", "", { text: T("Diese Sendung lässt sich hier nicht abspielen. Vielleicht ist sie abgelaufen, oder es gibt sie nur in einem anderen Land.") }), ...(item.page ? [link] : []));
        note.hidden = false;
      };
      const load = async (address) => {
        if (hls) hls.destroy();
        hls = null;
        // Manche Browser behaupten nur, HLS selbst zu können. Darum zuerst hls.js, der eingebaute Weg bleibt für iPhones.
        const stream = /\.m3u8(\?|$)/i.test(address);
        if (stream) await this.script().catch(() => {});
        if (!alive()) return;
        if (stream && window.Hls && window.Hls.isSupported()) {
          hls = new window.Hls();
          hls.on(window.Hls.Events.ERROR, (_, data) => data.fatal && fail());
          hls.loadSource(address);
          hls.attachMedia(video);
        } else video.src = address;
        video.play().catch(() => {});
      };
      let told = 0;
      let excerpt = false;
      this.tell = (playing) => {
        told = Date.now();
        if (!start && !excerpt) entry.position = Math.floor(video.currentTime);
        Mediathek.call("POST", "progress", { item, position: entry.position || 0, playing })
          .then((answer) => {
            if (!answer.blocked || !alive()) return;
            this.close();
            ScreenLock.check(false);
          })
          .catch(() => {});
      };
      video.addEventListener("loadedmetadata", () => {
        if (start > 0 && start < video.duration - 10) video.currentTime = start;
        start = 0;
        // Manche Einträge führen nur zu einem Ausschnitt; das ist dann keine gesehene Sendung.
        excerpt = item.length >= 300 && video.duration < item.length / 2;
        if (excerpt) {
          note.replaceChildren(el("p", "", { text: T("Der Sender liefert hier nur einen kurzen Ausschnitt.") }));
          note.hidden = false;
          setTimeout(() => alive() && (note.hidden = true), 7000);
        }
      });
      video.addEventListener("playing", () => (excerpt || (note.hidden = true), this.tell(true)));
      video.addEventListener("pause", () => alive() && this.tell(false));
      video.addEventListener("timeupdate", () => !video.paused && Date.now() - told > 10000 && this.tell(true));
      video.addEventListener("ended", () => this.close());
      video.addEventListener("error", () => !hls && video.getAttribute("src") && fail());
      this.stop = () => hls && hls.destroy();
      let hide = 0;
      const wake = () => {
        node.classList.remove("is-idle");
        clearTimeout(hide);
        hide = setTimeout(() => !video.paused && node.classList.add("is-idle"), 3000);
      };
      node.addEventListener("mousemove", wake);
      node.addEventListener("focusin", wake);
      this.onKey = (e) => {
        if (e.key === "Escape") {
          if (document.fullscreenElement) return;
          e.preventDefault();
          e.stopPropagation();
          return this.close();
        }
        // Skyfins und Jellyfins Tastenkürzel gelten hier nicht.
        if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab") return;
        if (e.target !== video && node.contains(e.target)) return;
        const run = { " ": () => (video.paused ? video.play() : video.pause()), ArrowLeft: () => (video.currentTime -= 10), ArrowRight: () => (video.currentTime += 30), f: () => video.requestFullscreen() }[e.key];
        e.stopPropagation();
        if (!run) return;
        e.preventDefault();
        run();
        wake();
      };
      window.addEventListener("keydown", this.onKey, true);
      this.leaving = () => this.tell(false);
      window.addEventListener("pagehide", this.leaving);
      uiHost().appendChild(node);
      video.focus();
      wake();
      load(item.video);
    },

    close() {
      const node = this.node;
      if (!node) return;
      this.tell(false);
      this.node = null;
      window.removeEventListener("keydown", this.onKey, true);
      window.removeEventListener("pagehide", this.leaving);
      this.stop();
      this.video.pause();
      this.video.removeAttribute("src");
      this.video.load();
      node.remove();
      if (this.closed) setTimeout(this.closed, 300);
    },
  };

  /** „Läuft auch bei …“: Streaming-Dienste, bei denen ein Film oder eine Serie im Abo oder kostenlos zu sehen ist. */
  const StreamingHint = {
    known: new Map(),

    async load(item) {
      const number = item && item.ProviderIds && item.ProviderIds.Tmdb;
      if (CONFIG.streamingHint !== true || CONFIG.streamsPlace === "Off" || !number || !["Movie", "Series"].includes(item.Type)) return [];
      const type = item.Type === "Series" ? "tv" : "movie";
      const key = `${type}/${number}`;
      if (!this.known.has(key)) {
        const list = await getJson("Skyfin/providers", { tmdbId: number, type });
        this.known.set(key, Array.isArray(list) ? list : []);
      }
      return this.known.get(key);
    },

    PLACES: L([["Header", "Im Kopfbereich"], ["Details", "Unter „Informationen“"], ["Off", "Nicht anzeigen"]]),
    LOOKS: L([["Full", "Logo und Name"], ["Logo", "Nur Logo"]]),

    /** Die Dienste nebeneinander, je nach Einstellung mit Namen oder nur als Logo. Ohne Logo steht immer der Name da. */
    chips(list) {
      return list.map((one) => {
        const name = one.free ? T("{0} (kostenlos)", one.name) : one.name;
        const bare = CONFIG.streamsLook === "Logo" && one.logo;
        const chip = el("span", bare ? "skyfin-provider-bare" : "skyfin-dv-chip skyfin-provider-chip", { title: name });
        if (one.logo) {
          const img = el("img", "", { src: Cinema.img(one.logo, "w92"), alt: bare ? name : "" });
          if (bare) img.addEventListener("error", () => chip.replaceChildren(document.createTextNode(name)));
          chip.appendChild(img);
        }
        if (!bare) chip.appendChild(document.createTextNode(name));
        return chip;
      });
    },

    /** Zeile im Kopfbereich. */
    node(list) {
      const line = el("div", "skyfin-dv-streams", { title: T("Quelle: JustWatch") });
      line.append(el("span", "", { text: T("Läuft auch bei") }), ...this.chips(list), el("small", "", { text: "JustWatch" }));
      return line;
    },

    /** Eintrag in der Karte „Details“ unter „Informationen“. */
    fact(list) {
      const fact = el("div", "skyfin-info-fact skyfin-info-streams");
      const value = el("dd", "skyfin-dv-streams", { title: T("Quelle: JustWatch") });
      value.append(...this.chips(list), el("small", "", { text: "JustWatch" }));
      fact.append(el("dt", "", { text: T("Läuft auch bei") }), value);
      return fact;
    },
  };

  /** Kleiner Radio-Player unten links: läuft weiter, während man blättert, und schweigt, sobald ein Film beginnt. */
  const RadioPlayer = {
    audio: null,
    bar: null,
    station: null,
    favorites: [],

    isFavorite(id) {
      return this.favorites.some((station) => station.id === id);
    },

    async loadFavorites() {
      try {
        this.favorites = (await MusicHub.call("GET", "/favorites")) || [];
      } catch {
        this.favorites = [];
      }
    },

    async toggleFavorite(station) {
      try {
        this.favorites = this.isFavorite(station.id) ? await MusicHub.call("DELETE", `/favorites/${station.id}`) : await MusicHub.call("POST", "/favorites", station);
      } catch {
        Toast.show(T("Das hat nicht geklappt."), "error");
      }
      this.paint();
    },

    /** Läuft die Seite über https, nimmt der Browser keine Sender über http an; dann leitet der Server den Strom weiter. */
    source(station) {
      const s = session();
      if (location.protocol === "https:" && /^http:/i.test(station.url) && !station.hls && s) {
        return `${s.server}/Skyfin/radio/stream/${station.id}?api_key=${encodeURIComponent(s.token)}`;
      }
      return station.url;
    },

    pause() {
      if (this.audio && !this.audio.paused) this.audio.pause();
    },

    play(station) {
      if (!this.audio) {
        this.audio = new Audio();
        this.audio.preload = "none";
        this.audio.volume = MusicLook.level / 100;
        ["play", "pause", "playing", "waiting", "error"].forEach((name) => this.audio.addEventListener(name, () => this.paint(name)));
        // Beginnt irgendwo ein Video oder Lied von Jellyfin, hört das Radio auf.
        document.addEventListener("play", (e) => e.target !== this.audio && this.audio && !this.audio.paused && this.audio.pause(), true);
      }
      this.station = station;
      SpotifyHere.hide();
      PodcastPlayer.stop();
      this.audio.src = this.source(station);
      this.audio.play().catch(() => this.paint("error"));
      MusicHub.call("POST", `/click/${station.id}`).catch(() => {});
      this.paint();
    },

    toggle() {
      if (!this.audio || !this.station) return;
      if (this.audio.paused) {
        // Live weiter, nicht dort, wo man angehalten hat.
        SpotifyHere.hide();
        this.audio.src = this.source(this.station);
        this.audio.play().catch(() => this.paint("error"));
      } else this.audio.pause();
    },

    stop() {
      if (this.audio) {
        this.audio.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
      }
      this.station = null;
      this.state = "";
      this.bar && this.bar.remove();
      this.bar = null;
      MusicHub.paint();
    },

    paint(event) {
      const station = this.station;
      if (!station) return MusicHub.paint();
      this.state = event === "error" ? T("Der Sender antwortet gerade nicht.") : event === "waiting" ? T("Verbinde …") : "";
      MusicHub.paint();
      if (!this.bar) {
        this.bar = el("div", "skyfin-radio-bar", { role: "region", "aria-label": "Radio" });
        uiHost().appendChild(this.bar);
      }
      const art = el("div", "skyfin-radio-bar-art");
      art.appendChild(MusicLook.station(station));
      const words = el("div", "skyfin-radio-bar-words");
      const state = this.state || String(station.tags || "").split(",").slice(0, 2).join(", ");
      words.append(el("strong", "", { text: station.name }), el("span", "", { text: state || "Radio" }));
      const button = (symbol, label, run) => {
        const b = el("button", `skyfin-radio-bar-button${/^(play_arrow|pause)$/.test(symbol) ? " is-main" : ""}`, { type: "button", title: label, "aria-label": label });
        b.appendChild(icon(symbol));
        b.addEventListener("click", run);
        return b;
      };
      const paused = !this.audio || this.audio.paused;
      const on = this.isFavorite(station.id);
      this.bar.replaceChildren(
        art,
        words,
        button(on ? "favorite" : "favorite_border", on ? T("Aus Lieblingssendern entfernen") : T("Zu Lieblingssendern"), () => this.toggleFavorite(station)),
        button(paused ? "play_arrow" : "pause", paused ? T("Abspielen") : T("Pause"), () => this.toggle()),
        button("close", T("Radio beenden"), () => this.stop()),
      );
      this.bar.classList.toggle("is-on", !paused);
      SpotifyHere.reopen(this.bar, "radio");
      MusicHub.bars();
    },
  };

  const YearReview = {
    node: null,
    onKey: null,
    cache: null,
    cachedFor: "",
    MONTHS: L(["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]),
    DAYS: L(["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"]),

    async data(s) {
      if (this.cache && this.cachedFor === s.userId) return this.cache;
      const data = await API.items(s.userId, {
        Recursive: true,
        IsPlayed: true,
        IncludeItemTypes: "Movie,Episode",
        Fields: "Genres,SeriesPrimaryImageTag,ProductionYear,DateCreated",
        EnableUserData: true,
        EnableImageTypes: "Primary,Backdrop,Thumb",
        ImageTypeLimit: 1,
        SortBy: "DatePlayed",
        SortOrder: "Descending",
        EnableTotalRecordCount: false,
        Limit: 5000,
      });
      this.cache = itemsOf(data).filter((item) => item.UserData && item.UserData.LastPlayedDate);
      this.cachedFor = s.userId;
      return this.cache;
    },

    stats(items, year) {
      const list = items.filter((item) => new Date(item.UserData.LastPlayedDate).getFullYear() === year && Kids.allow(item));
      const movies = list.filter((item) => item.Type === "Movie");
      const episodes = list.filter((item) => item.Type === "Episode");
      const minutes = list.reduce((sum, item) => sum + (item.RunTimeTicks || 0) / 600000000, 0);
      const genres = new Map();
      list.forEach((item) => (item.Genres || []).forEach((genre) => genres.set(genre, (genres.get(genre) || 0) + 1)));
      const series = new Map();
      episodes.forEach((episode) => {
        if (!episode.SeriesId) return;
        const entry = series.get(episode.SeriesId) || { id: episode.SeriesId, name: episode.SeriesName || "", tag: episode.SeriesPrimaryImageTag, count: 0, minutes: 0 };
        entry.count += 1;
        entry.minutes += (episode.RunTimeTicks || 0) / 600000000;
        series.set(episode.SeriesId, entry);
      });
      const months = new Array(12).fill(0);
      const days = new Array(7).fill(0);
      list.forEach((item) => {
        const date = new Date(item.UserData.LastPlayedDate);
        months[date.getMonth()] += 1;
        days[date.getDay()] += 1;
      });
      const byDate = list.slice().sort((a, b) => Date.parse(a.UserData.LastPlayedDate) - Date.parse(b.UserData.LastPlayedDate));
      return {
        year,
        total: list.length,
        movies,
        episodes,
        hours: Math.round(minutes / 60),
        genres: [...genres.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
        series: [...series.values()].sort((a, b) => b.count - a.count).slice(0, 6),
        seriesCount: series.size,
        months,
        topMonth: months.indexOf(Math.max(...months)),
        topDay: days.indexOf(Math.max(...days)),
        first: byDate[0],
        last: byDate[byDate.length - 1],
        longest: movies.slice().sort((a, b) => (b.RunTimeTicks || 0) - (a.RunTimeTicks || 0))[0],
      };
    },

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    async open(year) {
      const s = session();
      if (!s) return;
      this.close();
      HeroTrailer.stop();
      Preview.hide();
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-year", { role: "dialog", "aria-modal": "true", "aria-label": T("Dein Jahr") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      const heading = el("h2", "", { text: T("Dein Jahr") });
      title.append(icon("insights"), heading);
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      const years = el("div", "skyfin-year-tabs");
      const body = el("div", "skyfin-year-body");
      body.appendChild(el("div", "skyfin-spinner"));
      box.append(head, years, body);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      uiHost().appendChild(backdrop);
      this.node = backdrop;
      close.focus();

      let items;
      try {
        items = await this.data(s);
      } catch (error) {
        body.replaceChildren(el("p", "skyfin-year-empty", { text: T("Der Verlauf konnte nicht geladen werden.") }));
        return;
      }
      if (this.node !== backdrop) return;
      const available = [...new Set(items.map((item) => new Date(item.UserData.LastPlayedDate).getFullYear()))].sort((a, b) => b - a).slice(0, 6);
      const current = new Date().getFullYear();
      const chosen = year && available.includes(year) ? year : available.includes(current) ? current : available[0];
      if (!chosen) {
        body.replaceChildren(el("p", "skyfin-year-empty", { text: T("Noch nichts gesehen – der Rückblick füllt sich mit der Zeit.") }));
        return;
      }
      const render = (selected) => {
        heading.textContent = T`Dein Jahr ${selected}`;
        years.querySelectorAll(".skyfin-row-tab").forEach((tab) => tab.classList.toggle("is-active", Number(tab.dataset.year) === selected));
        body.replaceChildren(...this.view(this.stats(items, selected), s));
        body.scrollTop = 0;
      };
      if (available.length > 1) {
        available.forEach((value) => {
          const tab = el("button", "skyfin-row-tab", { type: "button", text: String(value) });
          tab.dataset.year = String(value);
          tab.addEventListener("click", () => render(value));
          years.appendChild(tab);
        });
      }
      render(chosen);
    },

    view(st, s) {
      const nodes = [];
      const number = (value) => Number(value).toLocaleString(Lang.locale());
      const tiles = el("div", "skyfin-year-tiles");
      const tile = (value, label, iconName) => {
        const node = el("div", "skyfin-year-tile");
        node.append(icon(iconName), el("b", "", { text: value }), el("span", "", { text: label }));
        tiles.appendChild(node);
      };
      tile(number(st.movies.length), st.movies.length === 1 ? T("Film") : T("Filme"), "movie");
      tile(number(st.episodes.length), st.episodes.length === 1 ? T("Folge") : T("Folgen"), "tv");
      tile(number(st.seriesCount), st.seriesCount === 1 ? T("Serie") : T("Serien"), "video_library");
      tile(T`${number(st.hours)} Std.`, T("mindestens geschaut"), "schedule");
      nodes.push(tiles);

      if (st.total) {
        const facts = el("div", "skyfin-year-facts");
        const fact = (label, text) => {
          if (!text) return;
          const node = el("div", "skyfin-year-fact");
          node.append(el("span", "", { text: label }), el("b", "", { text }));
          facts.appendChild(node);
        };
        fact(T("Aktivster Monat"), this.MONTHS[st.topMonth]);
        fact(T("Lieblingstag"), this.DAYS[st.topDay]);
        fact(T("Erster Titel des Jahres"), st.first && (st.first.Type === "Episode" ? `${st.first.SeriesName} – ${st.first.Name}` : st.first.Name));
        fact(T("Längster Film"), st.longest && `${st.longest.Name} (${formatDuration(st.longest.RunTimeTicks || 0)})`);
        nodes.push(facts);
      }

      if (st.genres.length) {
        const section = el("div", "skyfin-year-section");
        section.appendChild(el("h3", "", { text: T("Lieblingsgenres") }));
        const max = st.genres[0][1];
        st.genres.forEach(([name, count]) => {
          const bar = el("div", "skyfin-year-bar");
          const fill = el("span", "skyfin-year-fill");
          fill.style.width = `${Math.max(6, (count / max) * 100)}%`;
          bar.append(el("span", "skyfin-year-label", { text: name }), el("span", "skyfin-year-track"), el("span", "skyfin-year-count", { text: number(count) }));
          bar.querySelector(".skyfin-year-track").appendChild(fill);
          section.appendChild(bar);
        });
        nodes.push(section);
      }

      const posters = (heading, entries) => {
        if (!entries.length) return;
        const section = el("div", "skyfin-year-section");
        section.appendChild(el("h3", "", { text: heading }));
        const row = el("div", "skyfin-year-posters");
        entries.forEach((entry) => row.appendChild(entry));
        section.appendChild(row);
        nodes.push(section);
      };
      const poster = (id, tag, name, sub, href) => {
        const link = el("a", "skyfin-year-poster", { href });
        link.addEventListener("click", () => this.close());
        const frame = el("div", "skyfin-year-poster-img");
        const url = imageUrl(id, "Primary", { tag, maxHeight: 330 });
        if (url) frame.appendChild(el("img", "", { src: url, alt: "", loading: "lazy" }));
        link.append(frame, el("b", "", { text: name }), el("span", "", { text: sub }));
        return link;
      };
      posters(
        T("Meistgeschaute Serien"),
        st.series.map((entry) => poster(entry.id, entry.tag, entry.name, `${entry.count} ${entry.count === 1 ? T("Folge") : T("Folgen")}`, detailsHref({ Id: entry.id })))
      );
      posters(
        T("Zuletzt gesehene Filme"),
        st.movies
          .slice()
          .sort((a, b) => Date.parse(b.UserData.LastPlayedDate) - Date.parse(a.UserData.LastPlayedDate))
          .slice(0, 6)
          .map((movie) =>
            poster(movie.Id, movie.ImageTags && movie.ImageTags.Primary, movie.Name, new Date(movie.UserData.LastPlayedDate).toLocaleDateString(Lang.locale(), { day: "numeric", month: "long" }), detailsHref(movie))
          )
      );

      const months = el("div", "skyfin-year-section");
      months.appendChild(el("h3", "", { text: T("Über das Jahr") }));
      const chart = el("div", "skyfin-year-months");
      const maxMonth = Math.max(1, ...st.months);
      st.months.forEach((count, index) => {
        const column = el("div", "skyfin-year-month", { title: `${this.MONTHS[index]}: ${count}` });
        const fill = el("span", "skyfin-year-month-fill");
        fill.style.height = `${(count / maxMonth) * 100}%`;
        column.append(el("span", "skyfin-year-month-bar"), el("span", "skyfin-year-month-name", { text: this.MONTHS[index].slice(0, 3) }));
        column.firstChild.appendChild(fill);
        chart.appendChild(column);
      });
      months.appendChild(chart);
      nodes.push(months);

      nodes.push(
        el("p", "skyfin-year-hint", {
          text: T("Grundlage ist, wann du einen Titel zuletzt gesehen hast. Mehrfach Gesehenes zählt einmal, im Jahr des letzten Ansehens – die Stunden sind deshalb ein Mindestwert."),
        })
      );
      return nodes;
    },
  };

  const Cinema = {
    cache: null,
    cachedAt: 0,
    node: null,
    onKey: null,
    IMG: "https://image.tmdb.org/t/p/",

    img(path, size) {
      if (!path) return "";
      if (CONFIG.imageQuality === "Original") size = "original";
      else if (CONFIG.imageQuality === "High") size = { w342: "w780", w1280: "original" }[size] || size;
      return /^(https?:)?\/\//.test(path) || path.startsWith("/Items/") ? path : `${this.IMG}${size}${path}`;
    },

    enabled() {
      return CONFIG.cinemaRow === "Top" || CONFIG.cinemaRow === "Bottom";
    },

    async load() {
      if (this.cache && Date.now() - this.cachedAt < 3 * 3600 * 1000) return this.cache;
      const lang = Lang.content();
      const data = await getJson("Skyfin/cinema", { lang });
      if (!Array.isArray(data)) {
        if (data && data.error) console.warn("[Skyfin] Kinostarts von TMDb nicht abrufbar, Status", data.error);
        return [];
      }
      this.cache = data;
      this.cachedAt = Date.now();
      return data;
    },

    streamCache: null,
    streamAt: 0,

    async loadStreaming() {
      if (this.streamCache && Date.now() - this.streamAt < 3 * 3600 * 1000) return this.streamCache;
      const lang = Lang.content();
      const data = await getJson("Skyfin/streaming", { lang });
      if (!Array.isArray(data)) {
        if (data && data.error !== undefined) console.warn("[Skyfin] Streaming-Starts von TMDb nicht abrufbar");
        return [];
      }
      this.streamCache = data;
      this.streamAt = Date.now();
      return data;
    },

    dateText(value, long, media) {
      if (!value) return "";
      const date = new Date(`${value}T12:00:00`);
      if (long) return date.toLocaleDateString(Lang.locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      const days = Math.round((date - today) / 86400000);
      if (days <= 0) return media ? T("Verfügbar") : T("Jetzt im Kino");
      if (days === 1) return T("Ab morgen");
      return T`Ab ${date.toLocaleDateString(Lang.locale(), { day: "numeric", month: "short" })}`;
    },

    mode() {
      if (!CONFIG.cinemaStreaming) return "cinema";
      return localStorage.getItem("skyfin_upcoming_mode") === "streaming" ? "streaming" : "cinema";
    },

    toItems(list) {
      return list.map((movie) => ({
        Id: `tmdb-${movie.media || "movie"}-${movie.id}`,
        Name: movie.title,
        Type: movie.media === "tv" ? "Series" : "Movie",
        __kind: "cinema",
        __href: `https://www.themoviedb.org/${movie.media === "tv" ? "tv" : "movie"}/${movie.id}`,
        __image: this.img(movie.poster, "w342"),
        __movie: movie,
        UserData: {},
      }));
    },

    async items(mode) {
      return this.toItems(mode === "streaming" ? await this.loadStreaming() : await this.load());
    },

    /** Kino- bzw. Streaming-Starts als Karten für eine Reihe der Startseite, mit Umschalter. */
    async row() {
      if (!this.enabled()) return null;
      let mode = this.mode();
      let items = await this.items(mode);
      if (!items.length && CONFIG.cinemaStreaming) {
        // Leere Liste: andere Seite zeigen statt die Reihe ganz auszublenden.
        mode = mode === "cinema" ? "streaming" : "cinema";
        items = await this.items(mode);
      }
      if (!items.length) return null;
      const result = { title: CONFIG.cinemaStreaming ? T("Demnächst") : T("Demnächst im Kino"), items, cinema: true };
      if (CONFIG.cinemaStreaming) {
        result.tabs = [["cinema", T("Im Kino")], ["streaming", T("Streaming")]];
        result.activeTab = mode;
        result.switchTab = async (key) => {
          localStorage.setItem("skyfin_upcoming_mode", key);
          return { items: await this.items(key), empty: key === "streaming" ? T("Keine Streaming-Starts gefunden.") : T("Keine Kinostarts gefunden.") };
        };
      }
      return result;
    },

    view(view) {
      return {
        ...view,
        aspectRatio: "TALL",
        imageType: "PRIMARY",
        showTitles: true,
        titleOf: (item) => item.Name,
        subOf: (item) => {
          const movie = item.__movie;
          if (movie.media) return [movie.provider, movie.label].filter(Boolean).join(" · ") || this.dateText(movie.date, true).replace(/^\w+, /, "");
          return this.dateText(movie.date, true).replace(/^\w+, /, "");
        },
        onFocus: () => {},
        onClick: (item) => this.open(item.__movie),
      };
    },

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    open(movie) {
      this.close();
      HeroTrailer.stop();
      const backdrop = el("div", "skyfin-pick-backdrop skyfin-cinema-backdrop");
      const box = el("div", "skyfin-pick skyfin-cinema", { role: "dialog", "aria-modal": "true", "aria-label": movie.title });
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      const card = el("div", "skyfin-pick-result skyfin-cinema-result");
      if (movie.backdrop) card.style.setProperty("--skyfin-pick-bg", `url("${this.img(movie.backdrop, "w1280")}")`);
      const poster = el("img", "skyfin-cinema-poster", { alt: "", src: this.img(movie.poster, "w342") });
      const body = el("div", "skyfin-pick-body");
      const streaming = Boolean(movie.media);
      const tv = movie.media === "tv";
      body.appendChild(
        el("div", "skyfin-cinema-eyebrow", {
          text: [this.dateText(movie.date, false, movie.media) || (streaming ? T("Demnächst") : T("Demnächst im Kino")), streaming ? movie.label : ""].filter(Boolean).join(" · "),
        })
      );
      body.appendChild(el("h2", "skyfin-pick-heading", { text: movie.title }));
      if (movie.originalTitle && movie.originalTitle !== movie.title) body.appendChild(el("div", "skyfin-cinema-original", { text: movie.originalTitle }));
      const chips = el("div", "skyfin-dv-chips");
      const chip = (text, cls) => el("span", `skyfin-dv-chip${cls ? ` ${cls}` : ""}`, { text });
      if (movie.date) chips.appendChild(chip(`${streaming ? T("Start") : T("Kinostart")}: ${this.dateText(movie.date, true)}`));
      if (movie.provider) {
        const provider = el("span", "skyfin-dv-chip skyfin-provider-chip");
        if (movie.providerLogo) provider.appendChild(el("img", "", { src: this.img(movie.providerLogo, "w92"), alt: "" }));
        const kind = { rent: T(" (leihen)"), buy: T(" (kaufen)") }[movie.providerKind] || "";
        provider.appendChild(document.createTextNode(`${movie.provider}${kind}`));
        chips.appendChild(provider);
      }
      if (movie.fsk) {
        const fsk = chip(`FSK ${movie.fsk}`, "skyfin-dv-chip--fsk");
        fsk.dataset.fsk = String(movie.fsk);
        chips.appendChild(fsk);
      }
      if (movie.rating > 0) {
        const star = el("span", "skyfin-dv-chip skyfin-dv-chip--star");
        star.append(icon("star"), document.createTextNode(Number(movie.rating).toLocaleString(Lang.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })));
        chips.appendChild(star);
      }
      body.appendChild(chips);
      body.appendChild(el("p", "skyfin-pick-overview", { text: movie.overview || T("Noch keine Beschreibung vorhanden.") }));
      const actions = el("div", "skyfin-dv-actions");
      if (CONFIG.trailersEnabled && CONFIG.tmdbTrailers) {
        const trailer = el("button", "skyfin-dv-btn is-primary", { type: "button" });
        trailer.append(icon("theaters"), el("span", "skyfin-xbtn-label", { text: TEXT.trailer }));
        trailer.addEventListener("click", () =>
          Trailers.open({ Id: `tmdb-${movie.id}`, Name: movie.title, Type: tv ? "Series" : "Movie", ProviderIds: { Tmdb: String(movie.id) }, RemoteTrailers: [] })
        );
        actions.appendChild(trailer);
      }
      const remind = el("button", "skyfin-dv-btn", { type: "button" });
      const paintRemind = (on) => {
        remind.replaceChildren(icon(on ? "notifications_active" : "notifications_none"), el("span", "skyfin-xbtn-label", { text: on ? T("Erinnerung an") : T("Erinnern, wenn da") }));
        remind.classList.toggle("is-active", on);
        remind.title = on
          ? T("Klicken, um die Erinnerung zu entfernen")
          : T("Erscheint oben unter „Jetzt verfügbar“, sobald der Titel in deiner Bibliothek ist");
      };
      Reminders.load().then(() => paintRemind(Reminders.has(movie)));
      paintRemind(Reminders.has(movie));
      remind.addEventListener("click", async () => {
        remind.disabled = true;
        try {
          const on = await Reminders.toggle(movie);
          paintRemind(on);
          Toast.show(on ? T("Erinnerung gespeichert – du siehst den Titel oben, sobald er da ist") : T("Erinnerung entfernt"), on ? "notifications_active" : "notifications_off");
          document.querySelectorAll(`.skyfin-card[href*="/${tv ? "tv" : "movie"}/${movie.id}"] .skyfin-card-frame`).forEach((frame) => {
            const flag = frame.querySelector(".skyfin-remind-flag");
            if (on && !flag) frame.appendChild(el("span", "skyfin-remind-flag", { title: T("Erinnerung aktiv") })).appendChild(icon("notifications_active"));
            if (!on && flag) flag.remove();
          });
        } catch (error) {
          console.warn("[Skyfin] Erinnerung nicht gespeichert", error);
          Toast.show(T("Erinnerung konnte nicht gespeichert werden"), "error");
        } finally {
          remind.disabled = false;
        }
      });
      actions.appendChild(remind);
      const link = el("a", "skyfin-dv-btn", { href: `https://www.themoviedb.org/${tv ? "tv" : "movie"}/${movie.id}`, target: "_blank", rel: "noopener" });
      link.append(icon("open_in_new"), el("span", "skyfin-xbtn-label", { text: T("Bei TMDb") }));
      actions.appendChild(link);
      body.appendChild(actions);
      card.append(poster, body);
      box.append(close, card);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape" || Trailers.node) return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      (Home.root || document.body).appendChild(backdrop);
      this.node = backdrop;
      close.focus();
    },
  };

  /** Gruppenraum: öffnet für einen Film oder eine Folge einen Raum, in den auch Gäste ohne Konto eingeladen werden können. */
  const GroupRoom = {
    available: (item) => CONFIG.groupRooms === true && (item.Type === "Movie" || item.Type === "Episode"),

    async open(item, s) {
      try {
        const room = await request("POST", "Skyfin/rooms", { itemId: item.Id });
        location.href = `${s.server}/Skyfin/rooms/${room.id}#host=${room.hostKey}`;
      } catch (error) {
        Toast.show(T("Der Raum konnte nicht geöffnet werden"), "error");
      }
    },
  };

  /** Die offenen Räume des Servers. Wer hier angemeldet ist, braucht zum Beitreten nur noch die PIN. */
  const RoomList = {
    node: null,
    rows: new Map(),

    close() {
      if (!this.node) return;
      clearInterval(this.timer);
      this.node.remove();
      this.node = null;
      this.rows.clear();
      document.removeEventListener("keydown", this.onKey, true);
    },

    open() {
      this.close();
      HeroTrailer.stop();
      const backdrop = el("div", "skyfin-pick-backdrop");
      const box = el("div", "skyfin-pick skyfin-wish skyfin-rooms", { role: "dialog", "aria-modal": "true", "aria-label": T("Räume") });
      const head = el("div", "skyfin-pick-head");
      const title = el("div", "skyfin-pick-title");
      title.append(icon("groups"), el("h2", "", { text: T("Räume") }));
      const close = el("button", "skyfin-pick-close", { type: "button", title: TEXT.close, "aria-label": TEXT.close });
      close.appendChild(icon("close"));
      close.addEventListener("click", () => this.close());
      head.append(title, close);
      this.body = el("div", "skyfin-wish-body");
      this.hint = el("p", "skyfin-wish-hint", { text: T("Wird geladen …") });
      this.body.appendChild(this.hint);
      box.append(head, this.body);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      uiHost().appendChild(backdrop);
      this.node = backdrop;
      close.focus();
      this.load();
      this.timer = setInterval(() => this.load(), 5000);
    },

    async load() {
      const node = this.node;
      let rooms = null;
      try {
        rooms = (await request("GET", "Skyfin/rooms")).rooms;
      } catch (error) {
        console.info("[Skyfin] Räume nicht abrufbar", error);
      }
      if (!node || this.node !== node) return;
      if (!rooms) {
        // Ein kurzer Aussetzer soll die Liste nicht leeren.
        if (!this.rows.size) this.say(T("Die Räume sind gerade nicht erreichbar."));
        return;
      }
      if (Kids.active()) rooms = rooms.filter((room) => Picker.age(room.rating) != null && Picker.age(room.rating) <= Kids.maxAge());
      // Zeilen behalten: Jemand tippt vielleicht gerade eine PIN.
      const ids = new Set(rooms.map((room) => room.id));
      [...this.rows].forEach(([id, row]) => {
        if (ids.has(id)) return;
        row.node.remove();
        this.rows.delete(id);
      });
      rooms.forEach((room) => {
        let row = this.rows.get(room.id);
        if (!row) {
          row = this.row(room);
          this.rows.set(room.id, row);
          this.body.appendChild(row.node);
        }
        row.update(room);
      });
      this.say(rooms.length ? "" : T("Gerade ist kein Raum offen. Über „Gemeinsam schauen“ auf einer Film- oder Folgenseite öffnest du einen."));
    },

    say(text) {
      this.hint.textContent = text;
      this.hint.hidden = !text;
    },

    row(room) {
      const s = session();
      const node = el("article", "skyfin-wish-entry");
      const poster = el("span", "skyfin-wish-poster");
      const picture = el("img", "", { src: `${s.server}/Items/${room.poster}/Images/Primary?fillWidth=174&fillHeight=261&quality=90`, alt: "", loading: "lazy" });
      picture.addEventListener("error", () => picture.replaceWith(icon("movie")));
      poster.appendChild(picture);
      const text = el("div", "skyfin-wish-text");
      const title = el("b");
      const sub = el("small");
      text.append(title, sub);
      const side = el("div", "skyfin-wish-side");
      const join = el("button", "skyfin-wish-btn is-primary", { type: "button" });
      join.append(icon("login"), el("span", "", { text: T("Beitreten") }));
      join.addEventListener("click", () => this.ask(room, side, join));
      side.appendChild(join);
      node.append(poster, text, side);
      return {
        node,
        update(now) {
          title.textContent = now.title;
          sub.textContent = [
            now.mine ? T("Dein Raum") : now.host && T`Gastgeber: ${now.host}`,
            now.playing ? T("Läuft gerade") : T("Pausiert"),
            now.guests >= now.max ? T("Voll") : T`${now.guests} von ${now.max} Gästen`,
          ]
            .filter(Boolean)
            .join(" · ");
        },
      };
    },

    /** Wer in diesem Browser schon im Raum ist, kommt ohne PIN zurück. */
    async ask(room, side, join) {
      const s = session();
      const address = `${s.server}/Skyfin/rooms/${room.id}`;
      join.disabled = true;
      const me = await fetch(`${address}/me`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      join.disabled = false;
      if (me && me.joined) return void (location.href = address);
      const form = el("form", "skyfin-rooms-pin");
      const input = el("input", "", { type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "7", placeholder: "PIN", "aria-label": T("PIN vom Gastgeber") });
      const go = el("button", "skyfin-wish-btn is-primary", { type: "submit", text: T("Beitreten") });
      const error = el("small", "", { role: "alert" });
      form.append(input, go, error);
      input.addEventListener("input", () => (error.textContent = ""));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const pin = input.value.replace(/\s/g, "");
        if (!pin) return input.focus();
        go.disabled = true;
        let avatar = null;
        try {
          avatar = localStorage.getItem("skyfin-avatar");
        } catch {}
        const response = await fetch(`${address}/enter`, {
          method: "POST",
          headers: { Authorization: authHeader(s), "Content-Type": "application/json" },
          body: JSON.stringify({ pin, avatar }),
        }).catch(() => null);
        if (response && response.ok) return void (location.href = address);
        go.disabled = false;
        error.textContent =
          {
            403: T("Die PIN stimmt nicht."),
            404: T("Diesen Raum gibt es nicht mehr."),
            409: T("Der Raum ist voll."),
            429: T("Zu viele falsche Versuche. Bitte warte fünf Minuten."),
          }[response && response.status] || T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
        input.select();
      });
      side.replaceChildren(form);
      input.focus();
    },
  };

  const createItemButtons = (item, s, opts = {}) => {
    const bar = el("div", "skyfin-xbtns");
    const data = item.UserData || {};
    const resumable = data.PlaybackPositionTicks > 0;
    if (opts.play) {
      bar.appendChild(xButton("play_arrow", opts.playLabel || (resumable ? TEXT.resume : TEXT.play), opts.play, { primary: true }));
    }
    if (resumable && opts.restart !== false && PLAYABLE.has(item.Type)) {
      bar.appendChild(xButton("replay", TEXT.restart, () => playItem(item, true)));
    }
    if (opts.shuffle) bar.appendChild(xButton("shuffle", TEXT.shuffle, opts.shuffle));
    bar.appendChild(
      xButton(data.Played ? "check_circle" : "check", data.Played ? TEXT.markUnplayed : TEXT.markPlayed, (b) => togglePlayed(item, b), {
        active: data.Played,
      })
    );
    bar.appendChild(xButton("favorite", TEXT.favorite, (b) => toggleFavorite(item, b), { active: data.IsFavorite }));
    if (item.LocalTrailerCount > 0) {
      bar.appendChild(
        xButton("theaters", TEXT.trailer, async () => {
          const trailer = itemsOf(await API.trailers(s.userId, item.Id))[0];
          if (trailer) playItem(trailer, true);
        })
      );
    } else if (Trailers.available(item)) {
      bar.appendChild(xButton("theaters", TEXT.trailer, () => Trailers.open(item)));
    }
    if (GroupRoom.available(item)) bar.appendChild(xButton("groups", T("Gemeinsam schauen"), () => GroupRoom.open(item, s)));
    bar.appendChild(xButton("more_horiz", TEXT.more, (b) => NativeMenu.open(item, s, b)));
    const playOptions = opts.play ? createPlayOptions(item) : null;
    if (playOptions) bar.appendChild(playOptions);
    return bar;
  };

  const appendLogoOrTitle = (box, item, headingClass) => {
    const name = item.Name || "";
    const heading = el("h1", headingClass, { text: name });
    const logo = CONFIG.showLogos ? logoOf(item) : "";
    if (!logo) return box.appendChild(heading);
    const img = el("img", "skyfin-header-logo", { alt: name, src: logo });
    img.addEventListener("error", () => img.replaceWith(heading));
    const fit = () => img.style.setProperty("--skyfin-logo-h", logoHeight(img.naturalWidth, img.naturalHeight));
    if (img.complete && img.naturalWidth) fit();
    else img.addEventListener("load", fit, { once: true });
    return box.appendChild(img);
  };

  /** Kopf der Detailseite: Logo, Infozeile, Genres, Technik, Tagline, Beschreibung, Regie/Studios. */
  const createDetailHeader = (item, opts = {}) => {
    const head = el("section", "skyfin-dhead");
    const titleBox = el("div", "skyfin-dhead-title");
    appendLogoOrTitle(titleBox, item, "skyfin-dhead-name");
    head.appendChild(titleBox);
    const quick = el("div", "skyfin-quick");
    quick.append(...quickDetails(item));
    head.appendChild(quick);
    if (item.Genres && item.Genres.length) head.appendChild(el("div", "skyfin-dgenres", { text: item.Genres.slice(0, 6).join(", ") }));
    const pills = Detail.pills(item);
    if (pills.length) {
      const row = el("div", "skyfin-detail-pills");
      pills.forEach(([kind, text]) => row.appendChild(el("span", "skyfin-pill", { "data-kind": kind, text })));
      head.appendChild(row);
    }
    if (item.Taglines && item.Taglines[0]) head.appendChild(el("div", "skyfin-dtagline", { text: item.Taglines[0] }));
    if (item.Overview) {
      const overview = el("p", "skyfin-doverview", { text: item.Overview, tabindex: "0" });
      overview.addEventListener("click", () => overview.classList.toggle("is-expanded"));
      head.appendChild(overview);
    }
    const footer = [];
    const directors = (item.People || []).filter((p) => p.Type === "Director").map((p) => p.Name);
    if (directors.length) footer.push(`${TEXT.director}: ${directors.join(", ")}`);
    if (opts.studios && item.Studios && item.Studios.length) footer.push(item.Studios.map((st) => st.Name).join(", "));
    if (footer.length) head.appendChild(el("div", "skyfin-dfooter", { text: footer.join(" · ") }));
    return head;
  };

  const VIEW_DETAIL_ROW = { ...VIEW_DEFAULT, heightDp: 150, onFocus: noop };
  const VIEW_EXTRAS = { ...VIEW_DEFAULT, heightDp: 100, aspectRatio: "WIDE", imageType: "THUMB", showTitles: true, onFocus: noop };

  const castRow = (title, people) =>
    people.length ? createRow({ title, nodes: people.slice(0, 40).map(createPersonCard) }, VIEW_DETAIL_ROW) : null;

  /** Darsteller, Kapitel, Extras, Ähnliches (unter Film und Serie). */
  /** Hält Plätze in fester Reihenfolge frei; jede Reihe erscheint, sobald sie da ist, und keine wartet auf eine andere. */
  const lateRows = (box, alive) => async (loading, waiting) => {
    const slot = box.appendChild(waiting || el("div", "", { hidden: true }));
    const row = await loading.catch(() => null);
    if (alive() && row) slot.replaceWith(row);
    else slot.remove();
  };

  const appendDetailRows = async (item, s, rowsEl, alive, extra = []) => {
    const people = (item.People || []).filter((p) => p.Type !== "GuestStar");
    const later = lateRows(rowsEl, alive);
    const waiting = extra.map((row) => later(Promise.resolve(row)));
    const info = InfoSection.build(item);
    if (info) rowsEl.appendChild(info);
    const cast = castRow(TEXT.castCrew, people);
    if (cast) rowsEl.appendChild(cast);
    const chapters = (item.Chapters || []).filter((ch) => ch.ImageTag);
    if (chapters.length > 1) {
      rowsEl.appendChild(
        createRow({ title: TEXT.chapters, nodes: item.Chapters.map((ch, i) => createChapterCard(item, ch, i)) }, { ...VIEW_DETAIL_ROW, heightDp: 90 })
      );
    }
    const row = (data, title, view) => (itemsOf(data).length ? createRow({ title, items: itemsOf(data) }, view) : null);
    waiting.push(
      later(Ahead.extras(s, item.Id).then((data) => row(data, TEXT.extras, VIEW_EXTRAS))),
      later(Ahead.similar(s, item.Id).then((data) => row(data, TEXT.similar, VIEW_DETAIL_ROW)))
    );
    await Promise.all(waiting);
  };

  /**
   * Filmreihen: TMDb sagt, welche Filme zusammengehören; angezeigt werden nur die Teile aus der eigenen Bibliothek.
   * Reine Anzeige – in Jellyfin wird nichts angelegt, deshalb ist die Funktion jederzeit abschaltbar.
   */
  /**
   * Schlanke Liste aller Filme: nur Name, Jahr, Sortiername und Nummern – keine Bilder, Texte oder Nutzerdaten.
   * Damit bleiben Filmreihen und die Reihen-Sortierung auch bei mehreren tausend Filmen schnell; die vollen
   * Karten-Daten werden nur für die gerade sichtbaren Filme nachgeladen.
   */
  const MovieIndex = {
    cache: new Map(),

    load(userId, extra = {}) {
      const key = JSON.stringify([userId, extra, Kids.key()]);
      const hit = this.cache.get(key);
      if (hit && Date.now() - hit.time < 300000) return hit.promise;
      const promise = API.items(userId, {
        IncludeItemTypes: "Movie",
        Recursive: true,
        Fields: "ProviderIds,SortName",
        SortBy: "SortName",
        SortOrder: "Ascending",
        EnableImages: false,
        EnableUserData: false,
        EnableTotalRecordCount: false,
        ...extra,
      })
        .then(itemsOf)
        .catch((error) => {
          this.cache.delete(key);
          throw error;
        });
      if (this.cache.size > 20) this.cache.clear();
      this.cache.set(key, { time: Date.now(), promise });
      return promise;
    },

    /** Volle Karten-Daten zu einer Liste von Ids, in der übergebenen Reihenfolge. */
    async full(userId, ids) {
      if (!ids.length) return [];
      const data = await API.items(userId, { ...baseQuery(), Ids: ids.join(","), Limit: ids.length });
      const byId = new Map(itemsOf(data).map((item) => [item.Id, item]));
      return ids.map((id) => byId.get(id)).filter(Boolean);
    },
  };

  const Collections = {
    enabled(item) {
      return Boolean(CONFIG.movieCollections && item && item.Type === "Movie" && item.ProviderIds && item.ProviderIds.Tmdb);
    },

    async row(item, s) {
      if (!this.enabled(item)) return null;
      const lang = (document.documentElement.lang || navigator.language || "de").slice(0, 2);
      const data = await getJson("Skyfin/collection", { tmdbId: item.ProviderIds.Tmdb, lang });
      if (!data || !Array.isArray(data.parts) || data.parts.length < 2) {
        if (data && data.error != null) console.warn("[Skyfin] Filmreihe: TMDb meldet Fehler", data.error);
        return null;
      }
      const byTmdb = new Map();
      (await MovieIndex.load(s.userId)).forEach((movie) => {
        const tmdb = movie.ProviderIds && movie.ProviderIds.Tmdb;
        if (tmdb && !byTmdb.has(String(tmdb))) byTmdb.set(String(tmdb), movie.Id);
      });
      const ids = data.parts.map((part) => byTmdb.get(String(part.id))).filter(Boolean);
      // Eine Reihe ist es erst ab zwei vorhandenen Teilen; fehlende Teile werden einfach ausgelassen.
      if (ids.length < 2) return null;
      const owned = await MovieIndex.full(s.userId, ids);
      if (owned.length < 2) return null;
      const row = createRow({ title: data.name || TEXT.movieSeries, items: owned }, VIEW_DETAIL_ROW);
      if (row) {
        row.classList.add("skyfin-collection-row");
        const seen = owned.filter((movie) => movie.UserData && movie.UserData.Played).length;
        const title = row.querySelector(".skyfin-row-title");
        if (title) {
          const badge = el("span", "skyfin-row-progress", { text: TEXT.seriesProgress(seen, owned.length) });
          if (seen >= owned.length) badge.classList.add("is-done");
          badge.style.setProperty("--skyfin-progress", `${Math.round((seen / owned.length) * 100)}%`);
          title.appendChild(badge);
        }
      }
      return row;
    },
  };

  /** Neuauflagen: andere Filme der Bibliothek mit genau demselben Titel (z. B. Aladdin 1992 und 2019). */
  const Remakes = {
    async row(item, s) {
      if (!CONFIG.groupRemakes || !item || item.Type !== "Movie" || !item.Name) return null;
      const name = Titles.nameInLibrary(item).trim().toLowerCase();
      const data = await API.items(s.userId, { ...baseQuery(), IncludeItemTypes: "Movie", Recursive: true, SearchTerm: Titles.nameInLibrary(item), Limit: 30 });
      const others = itemsOf(data)
        .filter((other) => other.Id !== item.Id && Titles.nameInLibrary(other).trim().toLowerCase() === name)
        .sort((a, b) => (a.ProductionYear || 0) - (b.ProductionYear || 0));
      if (!others.length) return null;
      // Gleiche Titel: Das Jahr unterscheidet die Fassungen.
      return createRow({ title: TEXT.remakes, items: others }, VIEW_DETAIL_ROW);
    },
  };

  const staticGrid = (items, view, className) => {
    const grid = el("div", "skyfin-grid");
    if (className) grid.classList.add(className);
    items.forEach((item) => grid.appendChild(createCard(item, view)));
    return grid;
  };

  /** Abschnitt mit Überschrift und Raster in Bildschirmbreite (statt Slider-Reihe). */
  const gridSection = (title, items, view, className) => {
    const section = el("section", "skyfin-row skyfin-gsection");
    section.append(el("h2", "skyfin-row-title", { text: title }), staticGrid(items, view, className));
    return section;
  };

  /**
   * Neue Detailansicht für Filme und Serien: großer Kopf mit Kennzahlen-Chips, Eckdaten und beschrifteten
   * Knöpfen; bei Serien darunter Reiter mit Staffelliste, Folgenliste und Seitenspalte (Als nächstes, Serieninfo).
   */
  /** Auflösung als Kennung; unter 720p schlicht "SD" statt Zeilenzahlen wie "300p". */
  const resLabel = (video) => {
    const res = Detail.resolution(video.Width, video.Height, video.IsInterlaced);
    return /^(8K|4K|1440|1080|720)/.test(res) ? res : res ? "SD" : "";
  };

  /** Platzhalter in der Größe einer echten Reihe. */
  const createWaitingRow = (view) => {
    const section = el("section", "skyfin-row is-waiting", { "aria-hidden": "true" });
    section.style.setProperty("--skyfin-card-h", String(view.heightDp || 172));
    section.style.setProperty("--skyfin-gap", String(view.spacing ?? 16));
    const scroller = el("div", "skyfin-row-scroller");
    scroller.append(...waitingCards(12, view));
    const viewport = el("div", "skyfin-row-viewport");
    viewport.appendChild(scroller);
    section.append(el("h2", "skyfin-row-title", { text: "\u00a0" }), viewport);
    return section;
  };

  const waitingCards = (count, view) =>
    Array.from({ length: count }, () => {
      const card = el("div", "skyfin-card");
      card.style.setProperty("--skyfin-ratio", String(RATIO[view.aspectRatio] || RATIO.TALL));
      card.appendChild(el("div", "skyfin-card-frame"));
      return card;
    });

  /**
   * Vorsprung für Detailseiten: Ruht die Maus auf einer Karte, wird die Seite dahinter schon abgefragt, und beim Klick
   * zeigt sie sofort, was die Karte weiß. Antworten gelten zwei Minuten; sobald sich etwas ändert, sind sie vergessen.
   */
  const Ahead = {
    AGE: 120000,
    calls: new Map(),
    hints: new Map(),
    timer: 0,

    clear() {
      this.calls.clear();
    },

    /** Jeder Aufrufer bekommt eine eigene Kopie: Seiten merken sich an den Daten z. B. die gewählte Fassung. */
    call(s, key, load) {
      const name = [s.userId, Kids.key(), key].join("|");
      let hit = this.calls.get(name);
      if (!hit || Date.now() - hit.time > this.AGE) {
        hit = { time: Date.now(), done: false, promise: load() };
        this.calls.set(name, hit);
        hit.promise.then(
          () => (hit.done = true),
          () => this.calls.get(name) === hit && this.calls.delete(name)
        );
        if (this.calls.size > 80) this.calls.delete(this.calls.keys().next().value);
      }
      return hit.promise.then((data) => structuredClone(data));
    },

    has(s, id) {
      const hit = this.calls.get([s.userId, Kids.key(), `item|${id}`].join("|"));
      return Boolean(hit && hit.done && Date.now() - hit.time <= this.AGE);
    },

    item: (s, id) => Ahead.call(s, `item|${id}`, () => API.item(s.userId, id)),
    seasons: (s, id) => Ahead.call(s, `seasons|${id}`, () => API.seasons(s.userId, id)),
    episodes: (s, id, season) => Ahead.call(s, `episodes|${id}|${season}`, () => API.episodes(s.userId, id, { SeasonId: season })),
    nextUp: (s, id) =>
      Ahead.call(s, `next|${id}`, () => API.nextUp(s.userId, { ...baseQuery(), Fields: `${ITEM_FIELDS},MediaSources`, SeriesId: id, Limit: 1, EnableResumable: true })),
    extras: (s, id) => Ahead.call(s, `extras|${id}`, () => API.extras(s.userId, id)),
    similar: (s, id) =>
      Ahead.call(s, `similar|${id}`, () => API.similar(s.userId, id, { Limit: 16, Fields: ITEM_FIELDS, EnableImageTypes: IMAGE_TYPES, ImageTypeLimit: 1 })),

    /** Alles anstoßen, was die Seite zu diesem Titel braucht. deep: Die Seite wird wirklich geöffnet. */
    prepare(item, s, deep) {
      const jobs = [this.item(s, item.Id)];
      const series = item.Type === "Series" ? item.Id : item.Type === "Season" ? item.SeriesId : "";
      if (series) {
        jobs.push(this.seasons(s, series), this.nextUp(s, series));
        if (series !== item.Id) jobs.push(this.item(s, series));
      }
      if (deep && item.Type === "Season" && series) jobs.push(this.episodes(s, series, item.Id));
      if (deep && item.Type === "Episode" && item.SeriesId && item.SeasonId) jobs.push(this.episodes(s, item.SeriesId, item.SeasonId));
      if (deep && item.Type === "Movie") jobs.push(this.similar(s, item.Id), this.extras(s, item.Id));
      jobs.forEach((job) => job.catch(noop));
    },

    /** Was die angeklickte Karte über den Titel weiß. */
    hint(id) {
      const item = this.hints.get(id);
      if (!item || !item.Type || !item.Name || !Kids.allow(item)) return null;
      // Ohne eigene Freigabe (Folgen, Staffeln) zählt die Serie; das klärt erst die Seite selbst.
      return Kids.active() && Picker.age(item.OfficialRating) == null ? null : item;
    },

    target(node) {
      const link = node instanceof Element && node.closest(".skyfin-home a[href]");
      if (!link) return null;
      const info = cardInfo.get(link);
      if (info) return info.item;
      const id = (/\/details\?id=([\w-]+)/.exec(link.getAttribute("href")) || [])[1];
      if (!id) return null;
      return Hero.shownItem && Hero.shownItem.Id === id ? Hero.shownItem : { Id: id };
    },

    bind() {
      const soon = (event, ms) => {
        clearTimeout(this.timer);
        const item = this.target(event.target);
        if (!item || !item.Id || item.__kind || !CONFIG.pagesEnabled || (navigator.connection && navigator.connection.saveData)) return;
        this.timer = setTimeout(() => {
          const s = session();
          if (s && Kids.userId === s.userId) this.prepare(item, s, false);
        }, ms);
      };
      document.addEventListener("pointerover", (event) => event.pointerType === "mouse" && soon(event, 120), { passive: true });
      document.addEventListener("pointerdown", (event) => soon(event, event.pointerType === "mouse" ? 0 : 60), { capture: true, passive: true });
      // Mit dem Finger gescrollt statt getippt.
      document.addEventListener("pointercancel", () => clearTimeout(this.timer), { capture: true, passive: true });
      document.addEventListener("focusin", (event) => soon(event, 300));
      document.addEventListener(
        "click",
        (event) => {
          const item = this.target(event.target);
          if (!item || !item.Name) return;
          this.hints.delete(item.Id);
          this.hints.set(item.Id, item);
          if (this.hints.size > 60) this.hints.delete(this.hints.keys().next().value);
        },
        true
      );
    },
  };

  const DetailView = {
    enabled() {
      return CONFIG.detailLayout !== "Classic";
    },

    chip(text, kind) {
      const node = el("span", "skyfin-dv-chip", { text });
      if (kind) node.dataset.kind = kind;
      return node;
    },

    source(item) {
      const chosen = item.__play && item.__play.mediaSourceId;
      const sources = item.MediaSources || [];
      return sources.find((x) => x.Id === chosen) || sources[0] || { MediaStreams: item.MediaStreams || [] };
    },

    chips(item, opts = {}) {
      const out = [];
      if (typeof item.CommunityRating === "number") {
        const star = el("span", "skyfin-dv-chip skyfin-dv-chip--star");
        star.append(icon("star"), document.createTextNode(item.CommunityRating.toLocaleString(Lang.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })));
        out.push(star);
      }
      const year = item.ProductionYear || (item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : "");
      if (item.Type === "Series") {
        if (year) {
          const end = item.EndDate ? new Date(item.EndDate).getFullYear() : "";
          out.push(this.chip(item.Status === "Continuing" ? T`${year} – heute` : end && end !== year ? `${year} – ${end}` : String(year)));
        }
      } else if (item.Type === "Episode" && item.PremiereDate) {
        out.push(this.chip(formatDate(item.PremiereDate)));
      } else if (year) {
        out.push(this.chip(String(year)));
      }
      if (item.RunTimeTicks && item.Type !== "Series") {
        const h = Math.floor(item.RunTimeTicks / 36e9);
        const m = Math.round((item.RunTimeTicks % 36e9) / 6e8);
        out.push(this.chip(h ? T`${h} Std. ${String(m).padStart(2, "0")} Min.` : T`${m} Min.`));
      }
      if (item.OfficialRating) {
        const fsk = (String(item.OfficialRating).match(/(\d+)/) || [])[1];
        const node = this.chip(item.OfficialRating, "rating");
        if (fsk) node.dataset.fsk = fsk;
        out.push(node);
      }
      if (opts.seasons) out.push(this.chip(TEXT.season(opts.seasons)));
      const streams = this.source(item).MediaStreams || [];
      const video = streams.find((x) => x.Type === "Video");
      if (video) {
        const label = [resLabel(video), (video.Codec || "").toUpperCase()].filter(Boolean).join(" ");
        if (label) out.push(this.chip(label));
        const hdr = Detail.hdr(video);
        if (hdr) out.push(this.chip(hdr));
      }
      const audio = streams.filter((x) => x.Type === "Audio");
      const main = audio.find((x) => x.IsDefault) || audio[0];
      if (main) {
        const ch = TechBadges.channels(main) || (main.Channels === 2 ? "2.0" : "");
        if (ch) out.push(this.chip(ch));
      }
      if (opts.genres && item.Genres && item.Genres.length) out.push(this.chip(item.Genres.slice(0, 3).join(", ")));
      return out;
    },

    facts(item) {
      const names = (type, max = 4) =>
        (item.People || [])
          .filter((p) => p.Type === type)
          .slice(0, max)
          .map((p) => p.Name);
      const studios = (item.Studios || []).slice(0, 3).map((x) => x.Name);
      const rows =
        item.Type === "Episode"
          ? [
              [TEXT.director, names("Director").join(", ")],
              [T("Drehbuch"), names("Writer", 3).join(", ")],
              [TEXT.guestStars, names("GuestStar", 3).join(", ")],
            ]
          : item.Type === "Series"
          ? [
              [T("Idee"), names("Creator").join(", ")],
              [T("Darsteller"), names("Actor", 3).join(", ")],
              [T("Sender"), studios.join(", ")],
            ]
          : [
              [TEXT.director, names("Director").join(", ")],
              [T("Drehbuch"), names("Writer", 3).join(", ")],
              [T("Darsteller"), names("Actor", 3).join(", ")],
              [T("Studio"), studios.join(", ")],
            ];
      const list = rows.filter(([, value]) => value);
      if (!list.length) return null;
      const dl = el("dl", "skyfin-dv-facts");
      list.forEach(([label, value]) => dl.append(el("dt", "", { text: label }), el("dd", "", { text: value })));
      return dl;
    },

    button(iconName, label, onClick, opts = {}) {
      const b = el("button", `skyfin-dv-btn${opts.primary ? " is-primary" : ""}${opts.square ? " is-square" : ""}`, {
        type: "button",
        title: label,
        "aria-label": label,
      });
      if (opts.active) b.classList.add("is-active");
      b.appendChild(icon(iconName));
      if (!opts.square) b.appendChild(el("span", "skyfin-xbtn-label", { text: label }));
      b.addEventListener("click", (e) => {
        e.preventDefault();
        onClick(b);
      });
      return b;
    },

    actions(item, s, opts = {}) {
      const bar = el("div", "skyfin-dv-actions");
      const data = item.UserData || {};
      const resumable = data.PlaybackPositionTicks > 0;
      bar.appendChild(this.button("play_arrow", opts.playLabel || (resumable ? TEXT.resume : TEXT.play), opts.play, { primary: true }));
      if (item.LocalTrailerCount > 0) {
        bar.appendChild(
          this.button("theaters", TEXT.trailer, async () => {
            const trailer = itemsOf(await API.trailers(s.userId, item.Id))[0];
            if (trailer) playItem(trailer, true);
          })
        );
      } else if (Trailers.available(item)) {
        bar.appendChild(this.button("theaters", TEXT.trailer, () => Trailers.open(item)));
      }
      const fav = this.button(data.IsFavorite ? "check" : "add", data.IsFavorite ? T("Gemerkt") : T("Merken"), async (b) => {
        await toggleFavorite(item, b);
        const on = Boolean(item.UserData && item.UserData.IsFavorite);
        b.querySelector(".skyfin-icon").textContent = on ? "check" : "add";
        b.querySelector(".skyfin-xbtn-label").textContent = on ? T("Gemerkt") : T("Merken");
      }, { active: data.IsFavorite });
      bar.appendChild(fav);
      if (resumable && opts.restart !== false && PLAYABLE.has(item.Type)) {
        bar.appendChild(this.button("replay", TEXT.restart, () => playItem(item, true), { square: true }));
      }
      if (opts.shuffle) bar.appendChild(this.button("shuffle", TEXT.shuffle, opts.shuffle, { square: true }));
      const played = this.button(data.Played ? "check_circle" : "check", data.Played ? TEXT.markUnplayed : TEXT.markPlayed, async (b) => {
        await togglePlayed(item, b);
        const on = Boolean(item.UserData && item.UserData.Played);
        b.querySelector(".skyfin-icon").textContent = on ? "check_circle" : "check";
        b.title = on ? TEXT.markUnplayed : TEXT.markPlayed;
      }, { square: true, active: data.Played });
      bar.appendChild(played);
      if (GroupRoom.available(item)) bar.appendChild(this.button("groups", T("Gemeinsam schauen"), () => GroupRoom.open(item, s), { square: true }));
      bar.appendChild(this.button("more_horiz", TEXT.more, (b) => NativeMenu.open(item, s, b), { square: true }));
      return bar;
    },

    /** Kopfbereich links: Titel/Logo, Chips, Genres, Beschreibung, Eckdaten, Knöpfe. */
    hero(item, s, opts) {
      const hero = el("section", "skyfin-dv-hero");
      const main = el("div", "skyfin-dv-main");
      hero.inert = Boolean(opts.preview);
      if (opts.episode && item.SeriesId) {
        const series = el("a", "skyfin-dv-series", { href: detailsHref({ Id: item.SeriesId }), title: item.SeriesName || "" });
        const logo = CONFIG.showLogos && item.ParentLogoItemId && item.ParentLogoImageTag ? logoOf(item) : "";
        if (logo) {
          const img = el("img", "skyfin-dv-series-logo", { src: logo, alt: item.SeriesName || "" });
          img.addEventListener("error", () => img.replaceWith(document.createTextNode(item.SeriesName || "")));
          series.appendChild(img);
        } else {
          series.textContent = item.SeriesName || "";
        }
        main.appendChild(series);
        const label = [item.ParentIndexNumber != null ? T`Staffel ${item.ParentIndexNumber}` : "", item.IndexNumber != null ? T`Folge ${item.IndexNumber}` : ""].filter(Boolean).join(" · ");
        if (label) main.appendChild(el("div", "skyfin-dv-epnum", { text: label }));
        main.appendChild(el("h1", "skyfin-dv-name skyfin-dv-name--episode", { text: item.Name || "" }));
      } else {
        const titleBox = el("div", "skyfin-dv-title");
        appendLogoOrTitle(titleBox, item, "skyfin-dv-name");
        main.appendChild(titleBox);
      }
      const chips = el("div", "skyfin-dv-chips");
      chips.append(...this.chips(item, opts));
      main.appendChild(chips);
      const placeRatings = (data) => {
        const node = ExternalRatings.node(data, "skyfin-ratings--chips");
        if (node) chips.insertBefore(node, chips.querySelector(".skyfin-dv-chip--star") ? chips.children[1] || null : chips.firstChild);
        chips.classList.remove("is-waiting");
      };
      if (ExternalRatings.supports(item)) {
        const known = ExternalRatings.known(item);
        if (known) placeRatings(known);
        else {
          chips.classList.add("is-waiting");
          setTimeout(() => chips.classList.remove("is-waiting"), 1000);
          ExternalRatings.load(item).then(placeRatings);
        }
      }
      (opts.preview ? Promise.resolve(null) : Upcoming.forSeries(item))
        .then((next) => {
          if (!next) return;
          const line = el("div", "skyfin-dv-airing");
          line.append(icon("event"), el("span", "", { text: Upcoming.sentence(next) }));
          if (next.name && !/^(Folge|Episode) \d+$/i.test(next.name)) line.appendChild(el("span", "skyfin-dv-airing-name", { text: `„${next.name}“` }));
          chips.after(line);
        })
        .catch(() => {});
      if (!opts.preview && CONFIG.streamsPlace !== "Details")
        StreamingHint.load(item)
          .then((list) => list.length && chips.after(StreamingHint.node(list)))
          .catch(() => {});
      if (!opts.genres && item.Genres && item.Genres.length) main.appendChild(el("div", "skyfin-dv-genres", { text: item.Genres.slice(0, 5).join(", ") }));
      if (item.Taglines && item.Taglines[0]) main.appendChild(el("div", "skyfin-dtagline", { text: item.Taglines[0] }));
      if (item.Overview) {
        const overview = el("p", "skyfin-dv-overview", { text: item.Overview, tabindex: "0", title: T("Klicken für den ganzen Text") });
        overview.addEventListener("click", () => overview.classList.toggle("is-expanded"));
        main.appendChild(overview);
      }
      const facts = this.facts(item);
      if (facts) main.appendChild(facts);
      hero.appendChild(main);
      if (opts.preview) return hero;
      const actions = this.actions(item, s, opts);
      const playOptions = PLAYABLE.has(item.Type) ? createPlayOptions(item) : null;
      if (playOptions) actions.appendChild(playOptions);
      main.appendChild(actions);
      if (opts.side) hero.appendChild(opts.side);
      return hero;
    },

    /** Kopf ohne Knöpfe aus dem, was schon bekannt ist; die fertige Seite ersetzt ihn. */
    preview(item, body, s) {
      setBackdrop(item);
      if (!this.enabled() || !["Movie", "Series", "Episode"].includes(item.Type)) return;
      body.classList.add("skyfin-details", "skyfin-dv");
      body.replaceChildren(this.hero(item, s, { preview: true, episode: item.Type === "Episode", genres: item.Type === "Series" }));
    },

    /** Bewertungskarte rechts im Kopf (Serien). */
    scoreCard(item) {
      const rows = [];
      if (typeof item.CommunityRating === "number") rows.push([T("Nutzerwertung"), item.CommunityRating.toLocaleString(Lang.locale(), { maximumFractionDigits: 1 }), item.CommunityRating * 10]);
      if (typeof item.CriticRating === "number") rows.push([T("Kritiker"), `${Math.round(item.CriticRating)} %`, item.CriticRating]);
      const total = item.RecursiveItemCount || 0;
      const unplayed = item.UserData && typeof item.UserData.UnplayedItemCount === "number" ? item.UserData.UnplayedItemCount : null;
      if (total && unplayed != null) {
        const seen = Math.max(0, total - unplayed);
        rows.push([T("Folgen gesehen"), T`${seen} von ${total}`, (seen / total) * 100]);
      }
      if (!rows.length) return null;
      const card = el("aside", "skyfin-dv-score");
      rows.forEach(([label, value, pct]) => {
        const row = el("div", "skyfin-dv-score-row");
        const bar = el("div", "skyfin-dv-bar");
        bar.appendChild(el("span")).style.width = `${Math.max(0, Math.min(100, pct))}%`;
        row.append(el("div", "skyfin-dv-score-label", { text: label }), el("div", "skyfin-dv-score-value", { text: value }), bar);
        card.appendChild(row);
      });
      return card;
    },

    /** Technik-Karten Video, Audio, Untertitel. */
    techCards(item) {
      const source = this.source(item);
      const streams = source.MediaStreams || [];
      const video = streams.find((x) => x.Type === "Video");
      const audio = streams.filter((x) => x.Type === "Audio");
      const subs = streams.filter((x) => x.Type === "Subtitle");
      const card = (iconName, title, lines, max = 4) => {
        const node = el("div", "skyfin-dv-tech");
        const head = el("div", "skyfin-dv-tech-head");
        head.append(icon(iconName), el("span", "", { text: title }));
        node.appendChild(head);
        const list = el("ul", "skyfin-dv-tech-list");
        lines.slice(0, max).forEach((line) => list.appendChild(el("li", "", { text: line, title: line })));
        if (lines.length > max) list.appendChild(el("li", "skyfin-dv-tech-more", { text: T`+ ${lines.length - max} weitere` }));
        node.appendChild(list);
        return node;
      };
      const out = [];
      if (video) {
        const fps = video.RealFrameRate || video.AverageFrameRate;
        out.push(
          card("videocam", "Video", [
            [resLabel(video), (video.Codec || "").toUpperCase()].filter(Boolean).join(" "),
            video.Width ? `${video.Width} × ${video.Height}` : "",
            fps ? `${Math.round(fps * 1000) / 1000} fps` : "",
            Detail.hdr(video) || "SDR",
            formatBitrate(source.Bitrate),
          ].filter(Boolean), 5)
        );
      }
      const short = (stream) => {
        const lang = languageName(stream.Language) || T("Unbekannt");
        if (stream.Type === "Audio") {
          const codec = Detail.audioCodec(stream.Codec, stream.Profile);
          const ch = TechBadges.channels(stream) || (stream.Channels === 2 ? "2.0" : stream.Channels === 1 ? T("Mono") : "");
          return `${lang} (${[codec, ch].filter(Boolean).join(" ")})`;
        }
        const extra = [stream.IsForced ? T("Erzwungen") : "", stream.IsHearingImpaired ? "SDH" : "", SUB_CODECS[(stream.Codec || "").toLowerCase()] || ""].filter(Boolean);
        return extra.length ? `${lang} (${extra.join(", ")})` : lang;
      };
      if (audio.length) out.push(card("volume_up", T("Audio"), audio.map(short)));
      if (subs.length) out.push(card("subtitles", T("Untertitel"), subs.map(short)));
      if (!out.length) return null;
      const box = el("div", "skyfin-dv-techs");
      box.append(...out);
      return box;
    },

    section(title, content, className) {
      const section = el("section", `skyfin-dv-section${className ? ` ${className}` : ""}`);
      if (title) section.appendChild(el("h2", "skyfin-row-title", { text: title }));
      section.appendChild(content);
      return section;
    },

    async movie(item, body, alive, s) {
      setBackdrop(item);
      body.classList.add("skyfin-details", "skyfin-dv");
      body.replaceChildren(this.hero(item, s, { play: () => playItem(item) }));
      const lower = el("div", "skyfin-dv-lower");
      body.appendChild(lower);

      // Darsteller links, Technik rechts
      const people = (item.People || []).filter((p) => p.Type !== "GuestStar");
      const split = el("div", "skyfin-dv-split");
      if (people.length) {
        const cast = el("div", "skyfin-dv-castrow");
        people.slice(0, 30).forEach((p) => cast.appendChild(createPersonCard(p)));
        split.appendChild(this.section(TEXT.castCrew, cast, "skyfin-dv-cast"));
      }
      const tech = this.techCards(item);
      if (tech) split.appendChild(tech);
      if (split.childElementCount) lower.appendChild(split);

      const view = { ...VIEW_DETAIL_ROW, heightDp: 190, showTitles: true };
      const later = lateRows(lower, alive);
      const rows = [
        later(
          Promise.race([
            Collections.row(item, s).catch((error) => (console.warn("[Skyfin] Filmreihe nicht verfügbar", error), null)),
            new Promise((resolve) => setTimeout(resolve, 3000, null)),
          ])
        ),
        later(Remakes.row(item, s)),
        later(
          Ahead.similar(s, item.Id).then((data) => {
            const items = itemsOf(data);
            return items.length ? createRow({ title: T("Das könnte dir auch gefallen"), items }, view) : null;
          }),
          createWaitingRow(view)
        ),
        later(
          Ahead.extras(s, item.Id).then((data) => {
            const items = itemsOf(data);
            return items.length ? createRow({ title: TEXT.extras, items }, VIEW_EXTRAS) : null;
          })
        ),
      ];
      const chapters = (item.Chapters || []).filter((ch) => ch.ImageTag);
      if (chapters.length > 1) {
        lower.appendChild(
          createRow({ title: TEXT.chapters, nodes: item.Chapters.map((ch, i) => createChapterCard(item, ch, i)) }, { ...VIEW_DETAIL_ROW, heightDp: 90 })
        );
      }
      const info = InfoSection.build(item);
      if (info) lower.appendChild(info);
      await Promise.all(rows);
      return true;
    },

    async series(item, body, alive, s, seasonId) {
      setBackdrop(item);
      body.classList.add("skyfin-details", "skyfin-dv");
      if (!body.childElementCount) this.preview(item, body, s);
      const [seasonsData, nextData] = await Promise.all([Ahead.seasons(s, item.Id).catch(() => null), Ahead.nextUp(s, item.Id).catch(() => null)]);
      if (!alive()) return true;
      const seasons = itemsOf(seasonsData);
      const next = itemsOf(nextData)[0];
      let playLabel = TEXT.play;
      if (next && next.IndexNumber != null) {
        const resumable = next.UserData && next.UserData.PlaybackPositionTicks > 0;
        playLabel = resumable ? T`S${next.ParentIndexNumber ?? 1} E${next.IndexNumber} fortsetzen` : T`S${next.ParentIndexNumber ?? 1} E${next.IndexNumber} abspielen`;
      }
      const play = async () => {
        if (next) return playItem(next);
        const first = itemsOf(await API.episodes(s.userId, item.Id, { Limit: 1 }))[0];
        if (first) playItem(first);
      };
      const shuffle = async () => {
        const episodes = itemsOf(
          await API.items(s.userId, { ParentId: item.Id, Recursive: true, IncludeItemTypes: "Episode", SortBy: "Random", Limit: 200, EnableTotalRecordCount: false })
        );
        playItems(episodes.map((e) => e.Id), 0);
      };
      body.replaceChildren(
        this.hero(item, s, { play, playLabel, shuffle, restart: false, seasons: seasons.length, genres: true })
      );

      const lower = el("div", "skyfin-dv-lower");
      const tabs = el("div", "skyfin-tabs skyfin-dv-tabs", { role: "tablist" });
      const panel = el("div", "skyfin-dv-panel");
      lower.append(tabs, panel);
      body.appendChild(lower);

      const people = (item.People || []).filter((p) => p.Type !== "GuestStar");
      let similarCache = null;
      const panels = {};
      let selectedSeason =
        (seasonId && seasons.find((x) => x.Id === seasonId)) || (next && seasons.find((x) => x.Id === next.SeasonId)) || seasons[0] || null;

      const build = {
        episodes: () => this.episodesPanel(item, seasons, next, s, alive, () => selectedSeason, (season) => (selectedSeason = season)),
        seasons: () =>
          staticGrid(
            seasons,
            {
              ...VIEW_DETAIL_ROW,
              showTitles: true,
              subOf: (x) => (x.ChildCount ? T`${x.ChildCount} Folgen` : x.ProductionYear || ""),
              onClick: (season) => {
                selectedSeason = season;
                delete panels.episodes;
                select("episodes");
              },
            },
            "skyfin-grid--seasons"
          ),
        cast: () => {
          const wrap = el("div", "skyfin-dv-people");
          people.forEach((p) => wrap.appendChild(createPersonCard(p)));
          return wrap;
        },
        details: () => InfoSection.build(item) || el("div", "skyfin-empty", { text: TEXT.empty }),
        similar: () => {
          const box = el("div", "skyfin-dv-similar");
          const fill = (data) => {
            const [extrasData, similarData] = data;
            const similar = itemsOf(similarData);
            const extras = itemsOf(extrasData);
            if (similar.length) box.appendChild(createRow({ title: TEXT.similar, items: similar }, { ...VIEW_DETAIL_ROW, heightDp: 190, showTitles: true }));
            if (extras.length) box.appendChild(createRow({ title: TEXT.extras, items: extras }, VIEW_EXTRAS));
            if (!box.childElementCount) box.appendChild(el("div", "skyfin-empty", { text: TEXT.empty }));
          };
          similarCache =
            similarCache ||
            Promise.all([Ahead.extras(s, item.Id).catch(() => null), Ahead.similar(s, item.Id).catch(() => null)]);
          similarCache.then((data) => alive() && fill(data));
          return box;
        },
      };
      const list = [
        ["episodes", TEXT.episodes],
        ["seasons", TEXT.seasons(seasons.length)],
        ["cast", TEXT.castCrew],
        ["details", T("Details")],
        ["similar", TEXT.similar],
      ].filter(([key]) => (key === "cast" ? people.length : key === "episodes" || key === "seasons" ? seasons.length : true));

      const select = (key) => {
        tabs.querySelectorAll(".skyfin-tab").forEach((t) => t.classList.toggle("is-active", t.dataset.key === key));
        if (!panels[key]) panels[key] = build[key]();
        panel.replaceChildren(panels[key]);
      };
      list.forEach(([key, label]) => {
        const tab = el("button", "skyfin-tab", { type: "button", role: "tab", text: label });
        tab.dataset.key = key;
        tab.addEventListener("click", () => select(key));
        tabs.appendChild(tab);
      });
      if (list.length) select(list[0][0]);
      return true;
    },

    /** Eigene Seite für eine Folge: aufgebaut wie ein Film, dazu die übrigen Folgen der Staffel. */
    async episode(item, body, alive, s) {
      setBackdrop(item);
      body.classList.add("skyfin-details", "skyfin-dv", "skyfin-dv--episode");
      body.replaceChildren(this.hero(item, s, { play: () => playItem(item), episode: true }));
      const lower = el("div", "skyfin-dv-lower");
      body.appendChild(lower);

      const guests = (item.People || []).filter((p) => p.Type === "GuestStar");
      const crew = (item.People || []).filter((p) => p.Type !== "GuestStar" && p.Type !== "Actor");
      const split = el("div", "skyfin-dv-split");
      const people = guests.concat(crew);
      if (people.length) {
        const cast = el("div", "skyfin-dv-castrow");
        people.slice(0, 30).forEach((p) => cast.appendChild(createPersonCard(p)));
        split.appendChild(this.section(guests.length ? T`${TEXT.guestStars} & Crew` : TEXT.castCrew, cast, "skyfin-dv-cast"));
      }
      const tech = this.techCards(item);
      if (tech) split.appendChild(tech);
      if (split.childElementCount) lower.appendChild(split);

      if (item.SeriesId && item.SeasonId) {
        const episodes = itemsOf(await Ahead.episodes(s, item.SeriesId, item.SeasonId).catch(() => null));
        if (!alive()) return true;
        if (episodes.length > 1) {
          const view = {
            ...VIEW_DEFAULT,
            heightDp: 120,
            aspectRatio: "WIDE",
            episodeAspectRatio: "WIDE",
            imageType: "PRIMARY",
            episodeImageType: "PRIMARY",
            useSeries: false,
            showTitles: true,
            titleOf: (ep) => `${ep.IndexNumber != null ? `${ep.IndexNumber}. ` : ""}${ep.Name || ""}`,
            subOf: (ep) => formatDuration(ep.RunTimeTicks || 0),
            onFocus: noop,
          };
          const row = createRow({ title: T`Weitere Folgen · ${item.SeasonName || ""}`.replace(/ · $/, ""), items: episodes }, view);
          if (row) {
            row.classList.add("skyfin-dv-moreeps");
            const current = row.querySelector(`.skyfin-card[data-item="${normId(item.Id)}"]`);
            if (current) {
              current.classList.add("is-current");
              // Nur die Reihe waagerecht verschieben, nicht die Seite (scrollIntoView würde die Seite mitziehen).
              requestAnimationFrame(() => {
                let track = current.parentElement;
                while (track && track !== row && !(track.scrollWidth > track.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(track).overflowX))) track = track.parentElement;
                if (!track || track === row) return;
                const box = current.getBoundingClientRect();
                const area = track.getBoundingClientRect();
                track.scrollLeft += box.left - area.left - (area.width - box.width) / 2;
              });
            }
            lower.appendChild(row);
          }
        }
      }
      const info = InfoSection.build(item);
      if (info) lower.appendChild(info);
      return true;
    },

    /** Reiter „Episoden“: Staffeln links, Folgen in der Mitte, rechts Als nächstes und Serieninfo. */
    episodesPanel(series, seasons, next, s, alive, getSeason, setSeason) {
      const wrap = el("div", "skyfin-dv-eps");
      const nav = el("div", "skyfin-dv-seasonnav");
      const listBox = el("div", "skyfin-dv-eplist");
      const side = el("div", "skyfin-dv-side");
      wrap.append(nav, listBox, side);

      if (next) side.appendChild(this.nextCard(next));
      const infoSlot = el("div");
      side.appendChild(infoSlot);

      let token = 0;
      const show = async (season) => {
        setSeason(season);
        nav.querySelectorAll(".skyfin-dv-seasonbtn").forEach((b) => b.classList.toggle("is-active", b.dataset.id === season.Id));
        const hash = `#/details?id=${season.Id}${s.serverId ? `&serverId=${s.serverId}` : ""}`;
        if (location.hash !== hash && /^#\/details/i.test(location.hash)) {
          history.replaceState(history.state, "", hash);
          Pages.current = location.hash;
        }
        const mine = ++token;
        listBox.classList.add("is-loading");
        const episodes = itemsOf(await Ahead.episodes(s, series.Id, season.Id));
        if (!alive() || mine !== token) return;
        listBox.classList.remove("is-loading");
        const head = el("h2", "skyfin-dv-ephead", { text: season.Name || "" });
        const rows = episodes.map((ep) => {
          const row = this.episodeRow(ep, s);
          if (next && ep.Id === next.Id) row.classList.add("is-next");
          return row;
        });
        listBox.replaceChildren(head, ...(rows.length ? rows : [el("div", "skyfin-empty", { text: TEXT.empty })]));
        infoSlot.replaceChildren(this.seriesInfo(series, episodes));
      };

      seasons.forEach((season) => {
        const b = el("button", "skyfin-dv-seasonbtn", { type: "button" });
        b.dataset.id = season.Id;
        const text = el("span", "skyfin-dv-seasonbtn-text");
        text.append(el("span", "skyfin-dv-seasonbtn-name", { text: season.Name || "" }));
        if (season.ChildCount) text.append(el("span", "skyfin-dv-seasonbtn-sub", { text: `${season.ChildCount} ${season.ChildCount === 1 ? T("Folge") : T("Folgen")}` }));
        b.append(text, icon("chevron_right"));
        if (season.UserData && season.UserData.Played) b.classList.add("is-played");
        b.addEventListener("click", () => show(season));
        nav.appendChild(b);
      });
      const first = getSeason();
      if (first) show(first);
      return wrap;
    },

    episodeRow(ep, s) {
      const data = ep.UserData || {};
      const row = el("div", "skyfin-dv-ep");
      if (data.Played) row.classList.add("is-played");
      const thumb = el("button", "skyfin-dv-ep-thumb", { type: "button", title: TEXT.play, "aria-label": `${TEXT.play}: ${ep.Name || ""}` });
      const url = ep.ImageTags && ep.ImageTags.Primary ? imageUrl(ep.Id, "Primary", { tag: ep.ImageTags.Primary, maxWidth: 400 }) : cardImageOf(ep, "THUMB", true, true);
      if (url) {
        const img = el("img", "", { src: url, alt: "", loading: "lazy", decoding: "async" });
        img.addEventListener("error", () => img.remove());
        thumb.appendChild(img);
      }
      thumb.appendChild(el("span", "skyfin-dv-ep-play")).appendChild(icon("play_arrow"));
      if (data.Played) thumb.appendChild(el("span", "skyfin-dv-ep-check")).appendChild(icon("check"));
      if (data.PlayedPercentage > 0 && data.PlayedPercentage < 100) thumb.appendChild(el("span", "skyfin-progressbar")).style.width = `${data.PlayedPercentage}%`;
      thumb.addEventListener("click", () => playItem(ep));

      const text = el("div", "skyfin-dv-ep-text");
      const title = el("a", "skyfin-dv-ep-title", { href: detailsHref(ep), text: `${ep.IndexNumber != null ? `${ep.IndexNumber}. ` : ""}${ep.Name || ""}` });
      text.appendChild(title);
      if (ep.Overview) text.appendChild(el("p", "skyfin-dv-ep-overview", { text: ep.Overview }));

      const meta = el("div", "skyfin-dv-ep-meta");
      if (ep.PremiereDate) meta.appendChild(el("span", "skyfin-dv-ep-date", { text: formatDate(ep.PremiereDate) }));
      const position = data.PlaybackPositionTicks || 0;
      if (ep.RunTimeTicks) {
        const runtime = position ? TEXT.left(formatDuration(Math.max(ep.RunTimeTicks - position, 0))) : formatDuration(ep.RunTimeTicks);
        meta.appendChild(el("span", "skyfin-dv-ep-runtime", { text: runtime }));
      }

      const actions = el("div", "skyfin-dv-ep-actions");
      const played = this.button(data.Played ? "check_circle" : "check", data.Played ? TEXT.markUnplayed : TEXT.markPlayed, async (b) => {
        await togglePlayed(ep, b);
        const on = Boolean(ep.UserData && ep.UserData.Played);
        b.querySelector(".skyfin-icon").textContent = on ? "check_circle" : "check";
        b.title = on ? TEXT.markUnplayed : TEXT.markPlayed;
        row.classList.toggle("is-played", on);
      }, { square: true, active: data.Played });
      actions.append(played, this.button("more_horiz", TEXT.more, (b) => NativeMenu.open(ep, s, b), { square: true }));

      row.append(thumb, text, meta, actions);
      return row;
    },

    nextCard(ep) {
      const card = el("div", "skyfin-dv-card skyfin-dv-next");
      card.appendChild(el("h3", "skyfin-dv-card-title", { text: TEXT.nextUp }));
      const body = el("div", "skyfin-dv-next-body");
      const thumb = el("button", "skyfin-dv-ep-thumb", { type: "button", title: TEXT.play });
      const url = ep.ImageTags && ep.ImageTags.Primary ? imageUrl(ep.Id, "Primary", { tag: ep.ImageTags.Primary, maxWidth: 320 }) : cardImageOf(ep, "THUMB", true, true);
      if (url) thumb.appendChild(el("img", "", { src: url, alt: "", loading: "lazy" }));
      thumb.appendChild(el("span", "skyfin-dv-ep-play")).appendChild(icon("play_arrow"));
      thumb.addEventListener("click", () => playItem(ep));
      const text = el("div", "skyfin-dv-next-text");
      text.appendChild(el("div", "skyfin-dv-airing-name", { text: `S${ep.ParentIndexNumber ?? 1} E${ep.IndexNumber ?? "?"} · ${ep.Name || ""}` }));
      const data = ep.UserData || {};
      const pct = data.PlayedPercentage || 0;
      const bar = el("div", "skyfin-dv-bar");
      bar.appendChild(el("span")).style.width = `${pct}%`;
      text.appendChild(bar);
      if (ep.RunTimeTicks) {
        const left = formatDuration(Math.max(ep.RunTimeTicks - (data.PlaybackPositionTicks || 0), 0));
        text.appendChild(el("div", "skyfin-dv-next-left", { text: data.PlaybackPositionTicks ? TEXT.left(left) : left }));
      }
      body.append(thumb, text);
      card.appendChild(body);
      return card;
    },

    seriesInfo(series, episodes) {
      const sample = episodes.find((ep) => ep.MediaSources && ep.MediaSources.length) || {};
      const streams = (sample.MediaSources && sample.MediaSources[0] && sample.MediaSources[0].MediaStreams) || [];
      const video = streams.find((x) => x.Type === "Video");
      const langs = (type) => {
        const list = [];
        streams.filter((x) => x.Type === type).forEach((x) => {
          const name = languageName(x.Language);
          if (name && !list.includes(name)) list.push(name);
        });
        return list.length > 3 ? `${list.slice(0, 3).join(", ")} +${list.length - 3}` : list.join(", ");
      };
      const lastAired = episodes.reduce((max, ep) => (ep.PremiereDate && ep.PremiereDate > max ? ep.PremiereDate : max), "");
      const rows = [
        [T("Status"), series.Status === "Ended" ? T("Beendet") : series.Status === "Continuing" ? T("Laufend") : ""],
        [T("Erstausstrahlung"), formatDate(series.PremiereDate)],
        [T("Letzte Folge"), formatDate(series.EndDate || lastAired)],
        [T("Sender"), (series.Studios || []).slice(0, 2).map((x) => x.Name).join(", ")],
        ["Video", video ? [resLabel(video), (video.Codec || "").toUpperCase(), Detail.hdr(video)].filter(Boolean).join(" ") : ""],
        [T("Audio"), langs("Audio")],
        [T("Untertitel"), langs("Subtitle")],
      ].filter(([, value]) => value);
      const card = el("div", "skyfin-dv-card");
      card.appendChild(el("h3", "skyfin-dv-card-title", { text: T("Serieninfo") }));
      const dl = el("dl", "skyfin-dv-facts skyfin-dv-facts--small");
      rows.forEach(([label, value]) => dl.append(el("dt", "", { text: label }), el("dd", "", { text: value })));
      card.appendChild(dl);
      return card;
    },
  };

  const Details = {
    async render(id, body, alive, s) {
      const known = Ahead.hint(id);
      const ready = Ahead.has(s, id);
      if (known) {
        Ahead.prepare(known, s, true);
        if (!ready) DetailView.preview(known, body, s);
      }
      const [item] = await Promise.all([Ahead.item(s, id), AudioPref.load()]);
      const allowed = (await Kids.filter(s.userId, [item])).length > 0;
      if (!alive()) return true;
      if (!allowed) {
        body.className = "skyfin-page-body";
        body.replaceChildren();
        return Kids.blocked(body);
      }
      // Der Kopf aus der Karte bleibt stehen, bis die Seite ihn selbst ersetzt; die übrigen Seiten fangen leer an.
      if (!DetailView.enabled() || !["Movie", "Series", "Episode"].includes(item.Type)) body.replaceChildren();
      switch (item.Type) {
        case "Movie":
        case "Video":
        case "MusicVideo":
        case "Trailer":
          return DetailView.enabled() ? DetailView.movie(item, body, alive, s) : this.movie(item, body, alive, s);
        case "Series":
          return DetailView.enabled() ? DetailView.series(item, body, alive, s) : this.series(item, body, alive, s);
        case "Season":
          if (DetailView.enabled() && item.SeriesId) {
            const series = await Ahead.item(s, item.SeriesId);
            if (!alive()) return true;
            return DetailView.series(series, body, alive, s, item.Id);
          }
          return Season.render(s, item.SeriesId, item.Id, "", body, alive);
        case "Episode":
          if (DetailView.enabled()) return DetailView.episode(item, body, alive, s);
          return item.SeriesId ? Season.render(s, item.SeriesId, item.SeasonId, item.Id, body, alive) : this.movie(item, body, alive, s);
        case "BoxSet":
          return this.boxset(item, body, alive, s);
        case "Person":
          return this.person(item, body, alive, s);
        default:
          return false;
      }
    },

    async movie(item, body, alive, s) {
      setBackdrop(item);
      body.classList.add("skyfin-details");
      const rows = el("div", "skyfin-drows");
      body.append(createDetailHeader(item), createItemButtons(item, s, { play: () => playItem(item) }), rows);
      // Nach drei Sekunden geht es ohne die Filmreihe weiter.
      const collection = Promise.race([
        Collections.row(item, s).catch((error) => (console.warn("[Skyfin] Filmreihe nicht verfügbar", error), null)),
        new Promise((resolve) => setTimeout(resolve, 3000, null)),
      ]);
      await appendDetailRows(item, s, rows, alive, [collection, Remakes.row(item, s)]);
      return true;
    },

    async series(item, body, alive, s) {
      setBackdrop(item);
      body.classList.add("skyfin-details");
      const [seasonsData, nextData] = await Promise.all([
        Ahead.seasons(s, item.Id).catch(() => null),
        Ahead.nextUp(s, item.Id).catch(() => null),
      ]);
      if (!alive()) return true;
      const seasons = itemsOf(seasonsData);
      const next = itemsOf(nextData)[0];
      let playLabel = TEXT.play;
      if (next && next.IndexNumber != null) {
        const resumable = next.UserData && next.UserData.PlaybackPositionTicks > 0;
        playLabel = resumable ? T`S${next.ParentIndexNumber ?? 1} E${next.IndexNumber} fortsetzen` : T`S${next.ParentIndexNumber ?? 1} E${next.IndexNumber} abspielen`;
      }
      const play = async () => {
        if (next) return playItem(next);
        const first = itemsOf(await API.episodes(s.userId, item.Id, { Limit: 1 }))[0];
        if (first) playItem(first);
      };
      const shuffleAll = async () => {
        const episodes = itemsOf(
          await API.items(s.userId, {
            ParentId: item.Id,
            Recursive: true,
            IncludeItemTypes: "Episode",
            SortBy: "Random",
            Limit: 200,
            EnableTotalRecordCount: false,
          })
        );
        playItems(episodes.map((e) => e.Id), 0);
      };
      const rows = el("div", "skyfin-drows");
      body.append(createDetailHeader(item, { studios: true }), createItemButtons(item, s, { play, playLabel, shuffle: shuffleAll, restart: false }), rows);
      const seasonRow = seasons.length
        ? gridSection(TEXT.seasons(seasons.length), seasons, { ...VIEW_DETAIL_ROW, showTitles: true, subOf: (x) => x.ProductionYear || "" }, "skyfin-grid--seasons")
        : null;
      await appendDetailRows(item, s, rows, alive, [seasonRow]);
      return true;
    },

    async boxset(item, body, alive, s) {
      setBackdrop(item);
      body.classList.add("skyfin-details");
      const children = itemsOf(
        await API.items(s.userId, { ...baseQuery(), ParentId: item.Id, SortBy: "PremiereDate,SortName", SortOrder: "Ascending", Limit: 300 })
      );
      if (!alive()) return true;
      const playable = children.filter((child) => PLAYABLE.has(child.Type));
      body.append(
        createDetailHeader(item),
        createItemButtons(item, s, { play: () => playItems(playable.map((c) => c.Id), 0), playLabel: TEXT.playAll, restart: false }),
        el("h2", "skyfin-row-title skyfin-section-title", { text: TEXT.items(children.length) }),
        staticGrid(children, { ...VIEW_DEFAULT, showTitles: true, onFocus: noop })
      );
      return true;
    },

    async person(item, body, alive, s) {
      body.classList.add("skyfin-details");
      const head = el("section", "skyfin-dhead skyfin-phead");
      const photo = el("div", "skyfin-phead-photo");
      if (item.ImageTags && item.ImageTags.Primary) {
        photo.appendChild(el("img", "", { src: imageUrl(item.Id, "Primary", { tag: item.ImageTags.Primary, maxHeight: 480 }), alt: "" }));
      } else {
        photo.appendChild(icon("person"));
      }
      const info = el("div", "skyfin-phead-info");
      info.appendChild(el("h1", "skyfin-dhead-name", { text: item.Name || "" }));
      const life = [];
      if (item.PremiereDate) life.push(`${TEXT.born}: ${formatDate(item.PremiereDate)}`);
      if (item.ProductionLocations && item.ProductionLocations[0]) life.push(item.ProductionLocations[0]);
      if (item.EndDate) life.push(`${TEXT.died}: ${formatDate(item.EndDate)}`);
      if (life.length) info.appendChild(el("div", "skyfin-quick", { text: life.join(" · ") }));
      if (item.Overview) {
        const overview = el("p", "skyfin-doverview", { text: item.Overview, tabindex: "0" });
        overview.addEventListener("click", () => overview.classList.toggle("is-expanded"));
        info.appendChild(overview);
      }
      head.append(photo, info);
      const rows = el("div", "skyfin-drows");
      body.append(head, xButtonsRow([xButton("favorite", TEXT.favorite, (b) => toggleFavorite(item, b), { active: item.UserData && item.UserData.IsFavorite })]), rows);
      const query = (types) => ({
        ...baseQuery(),
        PersonIds: item.Id,
        Recursive: true,
        IncludeItemTypes: types,
        SortBy: "PremiereDate,SortName",
        SortOrder: "Descending,Ascending",
        Limit: 60,
      });
      const [movies, series] = await Promise.all([
        API.items(s.userId, query("Movie")).then(itemsOf).catch(() => []),
        API.items(s.userId, query("Series")).then(itemsOf).catch(() => []),
      ]);
      if (!alive()) return true;
      const withBackdrop = movies.concat(series).find((x) => x.BackdropImageTags && x.BackdropImageTags.length);
      if (withBackdrop) setBackdrop(withBackdrop);
      const view = { ...VIEW_DETAIL_ROW, showTitles: true };
      if (movies.length) rows.appendChild(createRow({ title: TEXT.movies, items: movies }, view));
      if (series.length) rows.appendChild(createRow({ title: TEXT.shows, items: series }, view));
      return true;
    },
  };

  const xButtonsRow = (buttons) => {
    const bar = el("div", "skyfin-xbtns");
    buttons.forEach((b) => bar.appendChild(b));
    return bar;
  };

  /* Staffelansicht: Staffel-Tabs, Episodenreihe, Knöpfe der gewählten Episode */
  const Season = {
    async render(s, seriesId, seasonId, episodeId, body, alive) {
      const [series, seasonsData] = await Promise.all([Ahead.item(s, seriesId), Ahead.seasons(s, seriesId)]);
      if (!alive()) return true;
      const seasons = itemsOf(seasonsData);
      if (!seasons.length) return false;
      setBackdrop(series);
      body.classList.add("skyfin-season");

      const seriesLink = el("a", "skyfin-season-series", { href: detailsHref(series), title: series.Name || "" });
      appendLogoOrTitle(seriesLink, series, "skyfin-season-name");
      const tabs = el("div", "skyfin-tabs", { role: "tablist" });
      const content = el("div", "skyfin-season-body");
      body.append(seriesLink, tabs, content);

      let token = 0;
      const select = async (id, epId) => {
        tabs.querySelectorAll(".skyfin-tab").forEach((t) => t.classList.toggle("is-active", t.dataset.id === id));
        const active = tabs.querySelector(".skyfin-tab.is-active");
        if (active) active.scrollIntoView({ block: "nearest", inline: "nearest" });
        const hash = `#/details?id=${epId || id}${s.serverId ? `&serverId=${s.serverId}` : ""}`;
        if (location.hash !== hash) history.replaceState(history.state, "", hash);
        Pages.current = location.hash;
        const mine = ++token;
        content.classList.add("is-loading");
        const episodes = itemsOf(await Ahead.episodes(s, seriesId, id));
        if (!alive() || mine !== token) return;
        content.classList.remove("is-loading");
        this.fill(s, series, episodes, epId, content);
      };

      seasons.forEach((season) => {
        const tab = el("button", "skyfin-tab", { type: "button", role: "tab", text: season.Name || "" });
        tab.dataset.id = season.Id;
        tab.addEventListener("click", () => select(season.Id, ""));
        tabs.appendChild(tab);
      });
      await select(seasonId && seasons.some((x) => x.Id === seasonId) ? seasonId : seasons[0].Id, episodeId);
      return true;
    },

    fill(s, series, episodes, epId, content) {
      content.replaceChildren();
      if (!episodes.length) {
        content.appendChild(el("div", "skyfin-empty", { text: TEXT.empty }));
        return;
      }
      const head = el("section", "skyfin-ephead");
      const title = el("h2", "skyfin-ephead-title");
      const quick = el("div", "skyfin-quick");
      const overview = el("p", "skyfin-ephead-overview");
      head.append(title, quick, overview);
      const buttonsSlot = el("div", "skyfin-ephead-buttons");
      const infoSlot = el("div");
      const guestSlot = el("div");

      let current = null;
      const focus = (ep) => {
        if (!ep || ep === current) return;
        current = ep;
        grid.querySelectorAll(".skyfin-card").forEach((card) => card.classList.toggle("is-current", card.dataset.id === ep.Id));
        title.textContent = `${ep.IndexNumber != null ? `E${ep.IndexNumber} · ` : ""}${ep.Name || ""}`;
        quick.replaceChildren(...quickDetails(ep));
        overview.textContent = ep.Overview || "";
        buttonsSlot.replaceChildren(createItemButtons(ep, s, { play: () => playItem(ep) }));
        infoSlot.replaceChildren(...[InfoSection.build(ep)].filter(Boolean));
        const guests = (ep.People || []).filter((p) => p.Type === "GuestStar");
        guestSlot.replaceChildren(...[castRow(TEXT.guestStars, guests)].filter(Boolean));
      };

      const view = {
        ...VIEW_DEFAULT,
        aspectRatio: "WIDE",
        episodeAspectRatio: "WIDE",
        imageType: "PRIMARY",
        episodeImageType: "PRIMARY",
        useSeries: false,
        showTitles: true,
        titleOf: (ep) => `${ep.IndexNumber != null ? `${ep.IndexNumber}. ` : ""}${ep.Name || ""}`,
        subOf: (ep) => formatDuration(ep.RunTimeTicks || 0),
        onFocus: focus,
        onClick: (ep) => (ep === current ? playItem(ep) : focus(ep)),
      };
      const section = gridSection(TEXT.episodes, episodes, view, "skyfin-grid--episodes");
      section.classList.add("skyfin-episodes");
      const grid = section.querySelector(".skyfin-grid");
      grid.querySelectorAll(".skyfin-card").forEach((card, i) => (card.dataset.id = episodes[i].Id));

      // Kopf + Knöpfe bleiben beim Scrollen durch das Episodenraster sichtbar
      const sticky = el("div", "skyfin-season-sticky");
      sticky.append(head, buttonsSlot);
      // Hintergrund nur, solange der Kopf über dem gescrollten Raster klebt
      const page = Home.pageEl;
      if (this.onScroll) page.removeEventListener("scroll", this.onScroll);
      this.onScroll = () => {
        const stuck = page.scrollTop > 0 && sticky.getBoundingClientRect().top <= page.getBoundingClientRect().top + 1;
        sticky.classList.toggle("is-stuck", stuck);
      };
      page.addEventListener("scroll", this.onScroll, { passive: true });
      const cast = castRow(TEXT.castCrew, (series.People || []).filter((p) => p.Type === "Actor"));
      content.append(sticky, section, infoSlot, guestSlot);
      if (cast) content.appendChild(cast);

      const start =
        episodes.find((ep) => ep.Id === epId) ||
        episodes.find((ep) => ep.UserData && ep.UserData.PlaybackPositionTicks > 0) ||
        episodes.find((ep) => !(ep.UserData && ep.UserData.Played)) ||
        episodes[0];
      focus(start);
    },
  };

  /* Bibliotheken: Tabs, Raster, Genres */
  const SORTS = L([
    ["SortName", "Name"],
    ["DateCreated", "Hinzugefügt"],
    ["PremiereDate", "Veröffentlicht"],
    ["ProductionYear", "Erscheinungsjahr"],
    ["CommunityRating", "Bewertung"],
    ["CriticRating", "Kritiker"],
    ["Runtime", "Laufzeit"],
    ["DatePlayed", "Zuletzt gesehen"],
    ["OfficialRating", "Altersfreigabe"],
    ["Random", "Zufällig"],
  ]);
  const FILTERS = L([
    ["", "Alle"],
    ["IsUnplayed", "Ungesehen"],
    ["IsPlayed", "Gesehen"],
    ["IsFavorite", "Favoriten"],
    ["IsResumable", "Begonnen"],
  ]);
  const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

  /** Eigene Sortierung nur für Filme: nach Name, aber Teile einer Filmreihe stehen zusammen und in Erscheinungsreihenfolge. */
  const SERIES_SORT = "SkyfinSeries";
  const SERIES_SORT_LABEL = () => T("Name (Filmreihen zusammen)");

  /**
   * Ordnet eine nach Name sortierte Filmliste um. Welche Filme zusammengehören, steht in der TMDb-Reihennummer,
   * die Jellyfin beim Einlesen speichert. Die Reihe steht dort im Alphabet, wo die meisten ihrer Teile stehen
   * (Star Wars bei S, auch wenn ein Teil "Krieg der Sterne" heißt).
   */
  const orderBySeries = (items, descending) => {
    const sortName = (item) => String(item.SortName || item.Name || "").toLowerCase();
    const released = (item) => (item.PremiereDate ? Date.parse(item.PremiereDate) : item.ProductionYear ? Date.UTC(item.ProductionYear, 0, 1) : Infinity);
    // Zusammen gehört, was dieselbe Reihennummer hat – und, wenn gewünscht, was genau gleich heißt (Neuauflagen).
    const parent = new Map();
    const find = (key) => {
      if (!parent.has(key)) parent.set(key, key);
      let root = key;
      while (parent.get(root) !== root) root = parent.get(root);
      parent.set(key, root);
      return root;
    };
    const groupOf = (item) => find(`i:${item.Id}`);
    items.forEach((item) => {
      const collection = item.ProviderIds && item.ProviderIds.TmdbCollection;
      const name = CONFIG.groupRemakes ? String(item.Name || "").trim().toLowerCase() : "";
      [collection && `c:${collection}`, name && `n:${name}`].filter(Boolean).forEach((key) => parent.set(find(key), groupOf(item)));
    });
    const groups = new Map();
    items.forEach((item) => {
      const id = groupOf(item);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(item);
    });
    const blocks = [];
    const used = new Set();
    items.forEach((item) => {
      const id = groupOf(item);
      const members = groups.get(id);
      if (members.length < 2) {
        blocks.push({ key: sortName(item), items: [item] });
        return;
      }
      if (used.has(id)) return;
      used.add(id);
      const words = new Map();
      members.forEach((m) => {
        const word = sortName(m).split(/[\s:,-]+/)[0];
        words.set(word, (words.get(word) || 0) + 1);
      });
      const top = Array.from(words).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
      const key = members.map(sortName).filter((name) => name.split(/[\s:,-]+/)[0] === top).sort()[0];
      blocks.push({ key, items: members.slice().sort((a, b) => released(a) - released(b) || (sortName(a) < sortName(b) ? -1 : 1)) });
    });
    blocks.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (descending) blocks.reverse();
    return blocks.flatMap((block) => block.items);
  };

  const itemTypeForCollection = (type) =>
    ({ movies: "Movie", tvshows: "Series", boxsets: "BoxSet", musicvideos: "MusicVideo", homevideos: "Video,Photo" })[type] || "";

  /** Raster mit Sortierung, Filter, A–Z und Nachladen beim Scrollen. */
  const createGridView = (opts) => {
    const s = session();
    const storeKey = `skyfin-grid-${opts.storageKey || "default"}`;
    const saved = parseJson(localStorage.getItem(storeKey)) || {};
    const state = {
      sortBy: opts.sortBy || saved.sortBy || "SortName",
      sortOrder: opts.sortOrder || saved.sortOrder || "Ascending",
      filter: saved.filter || "",
      letter: "",
      start: 0,
      total: null,
      loading: false,
      token: 0,
    };

    const wrap = el("div", "skyfin-gridwrap");
    const bar = el("div", "skyfin-gridbar");
    if (opts.title) {
      const heading = bar.appendChild(el("h1", "skyfin-page-title"));
      Promise.resolve(opts.title).then((text) => (heading.textContent = text));
    }
    const sort = el("select", "skyfin-select", { "aria-label": TEXT.sortBy });
    SORTS.forEach(([value, label]) => sort.appendChild(el("option", "", { value, text: label })));
    // Filmreihen-Sortierung nur dort, wo ausschließlich Filme stehen.
    if (opts.includeTypes === "Movie") sort.insertBefore(el("option", "", { value: SERIES_SORT, text: SERIES_SORT_LABEL() }), sort.children[1]);
    else if (state.sortBy === SERIES_SORT) state.sortBy = "SortName";
    sort.value = state.sortBy;
    const dir = xButton("arrow_upward", T("Aufsteigend"), () => {
      state.sortOrder = state.sortOrder === "Ascending" ? "Descending" : "Ascending";
      reload();
    });
    const filter = el("select", "skyfin-select", { "aria-label": TEXT.filter });
    FILTERS.forEach(([value, label]) => filter.appendChild(el("option", "", { value, text: label })));
    filter.value = state.filter;
    const count = el("span", "skyfin-gridcount");
    const spacer = el("span", "skyfin-gridspacer");
    bar.append(sort, dir, filter, count, spacer, xButton("shuffle", TEXT.shuffle, () => playAll(true)), xButton("play_arrow", TEXT.playAll, () => playAll(false)));

    const letters = el("div", "skyfin-letters");
    LETTERS.forEach((letter) => {
      const b = el("button", "skyfin-letter", { type: "button", text: letter });
      b.addEventListener("click", () => {
        state.letter = state.letter === letter ? "" : letter;
        reload();
      });
      letters.appendChild(b);
    });

    const grid = el("div", "skyfin-grid");
    if (opts.wide) grid.classList.add("is-wide");
    const sentinel = el("div", "skyfin-grid-sentinel");
    const scroller = el("div", "skyfin-gridscroll");
    scroller.append(grid, sentinel);
    const main = el("div", "skyfin-gridmain");
    main.append(scroller, letters);
    wrap.append(bar, main);

    const view = {
      ...VIEW_DEFAULT,
      aspectRatio: opts.wide ? "WIDE" : "TALL",
      episodeAspectRatio: opts.wide ? "WIDE" : "TALL",
      showTitles: true,
      onFocus: (item) => setBackdropSoon(item),
    };

    const byName = () => state.sortBy === "SortName" || state.sortBy === SERIES_SORT;

    const query = () => {
      const q = {
        ...baseQuery(),
        EnableTotalRecordCount: true,
        ParentId: opts.parentId,
        Recursive: opts.recursive || undefined,
        IncludeItemTypes: opts.includeTypes || undefined,
        SortBy: byName() ? "SortName" : `${state.sortBy},SortName`,
        SortOrder: byName() ? (state.sortBy === SERIES_SORT ? "Ascending" : state.sortOrder) : `${state.sortOrder},Ascending`,
        Filters: state.filter || undefined,
        ...(opts.query || {}),
      };
      if (state.letter === "#") q.NameLessThan = "A";
      else if (state.letter) q.NameStartsWith = state.letter;
      return q;
    };

    // Die erste Seite vom letzten Mal, damit die Bibliothek sofort gefüllt ist.
    const memory = opts.remember ? `grid|${s.userId}|${storeKey}` : "";
    const memoryLook = () => (memory && Kids.policyPrint && !state.letter && state.sortBy !== "Random" ? JSON.stringify([Home.print(), state.sortBy, state.sortOrder, state.filter]) : "");
    const waiting = (on) => {
      if (on) grid.replaceChildren(...waitingCards(Remote.tv ? 21 : 36, view));
      else if (grid.classList.contains("is-waiting")) grid.replaceChildren();
      grid.classList.toggle("is-waiting", on);
    };
    const showMemory = async () => {
      const mine = state.token;
      const look = memoryLook();
      const saved = look ? await HomeCache.get(memory) : null;
      if (mine !== state.token || state.total !== null) return;
      if (!saved || saved.look !== look || !Array.isArray(saved.items)) return waiting(true);
      state.shown = saved.items;
      grid.replaceChildren(...saved.items.map((item) => createCard(item, view)));
      count.textContent = TEXT.items(saved.total);
    };

    const portion = Remote.tv ? 30 : 60;
    const nearEnd = () => scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 800;

    const loadMore = async () => {
      if (state.loading || (state.total !== null && state.start >= state.total)) return;
      state.loading = true;
      const mine = state.token;
      try {
        let data;
        let items;
        let advance = -1;
        const first = state.start === 0;
        if (state.sortBy === SERIES_SORT || Kids.active()) {
          // Umsortieren geht nur mit der ganzen Liste: einmal alles laden, dann seitenweise anzeigen.
          // Die Reihenfolge entsteht aus der schlanken Filmliste; volle Daten gibt es nur für die nächste Seite.
          // In der Kinderansicht ebenso: Nur mit der ganzen Liste stimmen nach dem Filtern Anzahl und Weiterblättern.
          if (!state.all && state.sortBy !== SERIES_SORT) {
            const slim = { Fields: "", EnableImages: false, EnableUserData: false, EnableTotalRecordCount: false };
            const all = itemsOf(await API.items(s.userId, { ...query(), ...slim }));
            if (mine !== state.token) return;
            state.all = all.map((item) => item.Id);
          }
          if (!state.all) {
            const q = query();
            const index = await MovieIndex.load(s.userId, { ParentId: q.ParentId, Filters: q.Filters, ...(opts.query || {}) });
            if (mine !== state.token) return;
            state.all = orderBySeries(index, state.sortOrder === "Descending").map((movie) => movie.Id);
          }
          const ids = state.all.slice(state.start, state.start + portion);
          items = await MovieIndex.full(s.userId, ids);
          if (mine !== state.token) return;
          advance = ids.length;
          data = { TotalRecordCount: state.all.length };
        } else {
          data = await API.items(s.userId, { ...query(), StartIndex: state.start, Limit: portion });
          if (mine !== state.token) return;
          items = itemsOf(data);
        }
        state.start += advance < 0 ? items.length : advance;
        state.total = items.length || advance > 0 ? (data && data.TotalRecordCount) ?? state.start : state.start;
        waiting(false);
        const shown = state.shown;
        state.shown = null;
        // Steht die erste Seite schon richtig da, bleibt sie stehen.
        if (!shown || JSON.stringify(shown) !== JSON.stringify(items)) {
          if (shown) grid.replaceChildren();
          grid.append(...items.map((item) => createCard(item, view)));
        }
        const look = first && memoryLook();
        if (look) HomeCache.write(memory, { look, time: Date.now(), items, total: state.total });
        count.textContent = TEXT.items(state.total);
        if (!state.total) grid.replaceChildren(el("div", "skyfin-empty", { text: TEXT.empty }));
      } catch (error) {
        console.warn("[Skyfin] Raster konnte nicht geladen werden", error);
        if (mine !== state.token) return;
        waiting(false);
        state.total = state.start;
      } finally {
        if (mine === state.token) state.loading = false;
      }
      if (mine === state.token && nearEnd()) requestAnimationFrame(loadMore);
    };

    const reload = () => {
      state.token++;
      state.start = 0;
      state.total = null;
      state.all = null;
      state.loading = false;
      state.shown = null;
      waiting(false);
      grid.replaceChildren();
      count.textContent = "";
      scroller.scrollTop = 0;
      const asc = state.sortOrder === "Ascending";
      dir.querySelector(".skyfin-icon").textContent = asc ? "arrow_upward" : "arrow_downward";
      dir.querySelector(".skyfin-xbtn-label").textContent = asc ? T("Aufsteigend") : T("Absteigend");
      dir.title = asc ? T("Aufsteigend") : T("Absteigend");
      letters.hidden = state.sortBy !== "SortName";
      letters.querySelectorAll(".skyfin-letter").forEach((b) => b.classList.toggle("is-active", b.textContent === state.letter));
      localStorage.setItem(storeKey, JSON.stringify({ sortBy: state.sortBy, sortOrder: state.sortOrder, filter: state.filter }));
      loadMore();
      showMemory();
    };

    const playAll = async (random) => {
      const q = { ...query(), Limit: Kids.more(200), EnableTotalRecordCount: false, Fields: "", EnableImageTypes: "", EnableUserData: false };
      if (random) {
        q.SortBy = "Random";
        delete q.SortOrder;
      }
      const items = itemsOf(await API.items(s.userId, q));
      playItems(items.slice(0, 200).map((i) => i.Id), 0);
    };

    sort.addEventListener("change", () => {
      state.sortBy = sort.value;
      if (state.sortBy !== "SortName") state.letter = "";
      if (["DateCreated", "PremiereDate", "ProductionYear", "CommunityRating", "CriticRating", "DatePlayed"].includes(state.sortBy)) {
        state.sortOrder = "Descending";
      }
      reload();
    });
    filter.addEventListener("change", () => {
      state.filter = filter.value;
      reload();
    });
    new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(), {
      root: scroller,
      rootMargin: "800px",
    }).observe(sentinel);
    reload();

    // Mit „Zurück" an dieselbe Stelle im Raster: so weit nachladen, bis die alte Position erreichbar ist.
    const memoryKey = `${storeKey}|${location.hash}`;
    const restoreTo = BackNav.wentBack ? BackNav.scroll.get(memoryKey) || 0 : 0;
    let restoring = restoreTo > 0;
    scroller.addEventListener("scroll", () => {
      if (!restoring) BackNav.scroll.set(memoryKey, scroller.scrollTop);
    }, { passive: true });
    if (restoring) {
      const mine = state.token;
      (async () => {
        for (let step = 0; step < 80 && mine === state.token; step += 1) {
          const done = state.total !== null && state.start >= state.total;
          if (scroller.isConnected && !state.loading && (done || scroller.scrollHeight >= restoreTo + scroller.clientHeight)) break;
          if (scroller.isConnected && !state.loading) await loadMore();
          else await new Promise((resolve) => setTimeout(resolve, 100));
        }
        if (mine === state.token) scroller.scrollTop = restoreTo;
        restoring = false;
      })();
    }
    return wrap;
  };

  /** Genre-/Studio-Raster mit 16:9-Karten. */
  const createFacetGrid = async (s, lib, itemType, kind, alive) => {
    const wrap = el("div", "skyfin-gridwrap");
    const scroller = el("div", "skyfin-gridscroll");
    const grid = el("div", "skyfin-grid skyfin-grid--genres");
    scroller.appendChild(grid);
    wrap.appendChild(scroller);
    const param = kind === "studios" ? "studioId" : "genreId";
    const list = await facetList(s.userId, kind === "studios" ? "Studios" : "Genres", facetQuery(lib, itemType));
    if (!alive()) return wrap;
    const facets = list.map((f) => ({
      ...f,
      __kind: "genre",
      __href: listHref({ [param]: f.Id, parentId: lib.Id }),
      __image: kind === "studios" && f.ImageTags && f.ImageTags.Thumb ? imageUrl(f.Id, "Thumb", { tag: f.ImageTags.Thumb, maxWidth: 640 }) : "",
    }));
    if (!facets.length) grid.appendChild(el("div", "skyfin-empty", { text: TEXT.empty }));
    const view = { ...VIEW_DEFAULT, aspectRatio: "WIDE", onFocus: noop };
    const cards = facets.map((f) => grid.appendChild(createCard(f, view)));
    runLimited(
      facets.map((f, i) => async () => {
        if (f.__image || !alive()) return;
        const set = kind === "studios" ? null : await GenreCards.create(s.userId, f.Id, lib.Id).catch(() => null);
        if (set) return GenreCards.place(cards[i], set);
        const url = await genreImage(s.userId, f.Id, lib.Id);
        if (!url) return;
        const frame = cards[i].querySelector(".skyfin-card-frame");
        const img = el("img", "skyfin-card-img", { src: url, alt: "", decoding: "async" });
        img.addEventListener("load", () => frame.classList.remove("is-empty"), { once: true });
        img.addEventListener(
          "error",
          () => {
            Stash.broken(url);
            img.remove();
          },
          { once: true }
        );
        frame.prepend(img);
      }),
      4
    );
    return wrap;
  };

  const LIB_TABS = {
    movies: ["library", "collections", "genres"],
    tvshows: ["library", "genres", "studios"],
  };
  const TAB_LABEL = L({
    library: TEXT.library,
    collections: TEXT.collections,
    genres: TEXT.genresTab,
    studios: TEXT.studiosTab,
  });

  /** Die Bibliotheken kennt das Menü schon, dafür braucht es keine eigene Abfrage. */
  const knownView = async (s, id) => (await Home.views(s).catch(() => [])).find((view) => normId(view.Id) === normId(id)) || null;

  const Library = {
    async render(s, libId, params, body, alive) {
      const lib = (await knownView(s, libId)) || (await API.item(s.userId, libId));
      if (!alive()) return true;
      const type = lib.CollectionType || params.get("collectionType") || "";
      if (["music", "books", "photos", "playlists", "livetv"].includes(type)) return false;
      Nav.select(normId(libId));
      body.classList.add("skyfin-library");
      const keys = LIB_TABS[type] || ["library"];
      const tabs = el("div", "skyfin-tabs", { role: "tablist" });
      const tabBody = el("div", "skyfin-tab-body");
      if (keys.length > 1) body.appendChild(tabs);
      body.appendChild(tabBody);

      // Aus dem Menü (ohne tab=) immer "Bibliothek"; "Zurück" stellt den Tab aus der URL wieder her.
      const fromUrl = params.get("tab");
      let index = fromUrl !== null && /^\d+$/.test(fromUrl) ? Number(fromUrl) : 0;
      if (index >= keys.length) index = 0;

      const show = (i) => {
        tabs.querySelectorAll(".skyfin-tab").forEach((t, j) => t.classList.toggle("is-active", j === i));
        const [route, query] = location.hash.split("?");
        const p = new URLSearchParams(query || "");
        p.set("tab", String(i));
        history.replaceState(history.state, "", `${route}?${p}`);
        Pages.current = location.hash;
        tabBody.replaceChildren();
        this.renderTab(keys[i], s, lib, type, tabBody, alive);
      };
      keys.forEach((key, i) => {
        const tab = el("button", "skyfin-tab", { type: "button", role: "tab", text: TAB_LABEL[key] });
        tab.addEventListener("click", () => show(i));
        tabs.appendChild(tab);
      });
      show(index);
      return true;
    },

    async renderTab(key, s, lib, type, tabBody, alive) {
      const itemType = itemTypeForCollection(type);
      const wide = ["homevideos", "musicvideos"].includes(type);
      if (key === "library") {
        if (!itemType) setBackdrop(lib);
        return tabBody.appendChild(
          createGridView({
            title: LIB_TABS[type] ? "" : lib.Name,
            parentId: lib.Id,
            includeTypes: itemType,
            recursive: Boolean(itemType),
            wide,
            storageKey: `lib-${normId(lib.Id)}`,
            remember: true,
          })
        );
      }
      if (key === "collections") {
        return tabBody.appendChild(createGridView({ includeTypes: "BoxSet", recursive: true, storageKey: "collections", remember: true }));
      }
      const grid = await createFacetGrid(s, lib, itemType, key, alive);
      if (alive()) tabBody.appendChild(grid);
    },
  };

  /* #/list: Genre, Studio oder Ordner als Raster */
  const ListPage = {
    async render(s, params, body, alive) {
      const genreId = params.get("genreId");
      const studioId = params.get("studioId");
      const parentId = params.get("parentId");
      const facetId = genreId || studioId;
      const parent = parentId ? (await knownView(s, parentId)) || (await API.item(s.userId, parentId).catch(() => null)) : null;
      if (!alive()) return true;
      if (!facetId && (!parent || ["Playlist", "MusicAlbum", "PhotoAlbum"].includes(parent.Type))) return false;
      const type = parent ? parent.CollectionType || "" : "";
      if (["music", "books", "photos", "playlists", "livetv"].includes(type)) return false;
      const itemType = itemTypeForCollection(type);
      if (parent && parent.Type === "CollectionFolder") Nav.select(normId(parent.Id));
      const titleOf = (name) => [name, parent && parent.Name].filter(Boolean).join(" · ");
      const clicked = facetId && Ahead.hints.get(facetId);
      // Nur für die Überschrift muss das Raster nicht warten.
      const title = !facetId ? titleOf("") : clicked ? titleOf(clicked.Name) : API.item(s.userId, facetId).then((facet) => titleOf(facet.Name)).catch(() => titleOf(""));
      body.classList.add("skyfin-library");
      body.appendChild(
        createGridView({
          title,
          parentId: parentId || undefined,
          includeTypes: itemType || (facetId ? "Movie,Series" : undefined),
          recursive: Boolean(itemType || facetId),
          wide: ["homevideos", "musicvideos"].includes(type),
          query: genreId ? { GenreIds: genreId } : studioId ? { StudioIds: studioId } : {},
          sortBy: params.get("sortBy") || undefined,
          sortOrder: params.get("sortOrder") || undefined,
          storageKey: genreId ? "genre" : studioId ? "studio" : `list-${normId(parentId)}`,
        })
      );
      return true;
    },
  };

  const VIEW_RESULTS = { ...VIEW_DETAIL_ROW, showTitles: true };
  const VIEW_RESULTS_WIDE = {
    ...VIEW_RESULTS,
    heightDp: 110,
    aspectRatio: "WIDE",
    episodeAspectRatio: "WIDE",
    imageType: "THUMB",
    episodeImageType: "THUMB",
    useSeries: false,
  };
  const RESULT_GROUPS = L([
    ["Movie", "Filme"],
    ["Series", "Serien"],
    ["Episode", "Episoden"],
    ["BoxSet", "Sammlungen"],
    ["MusicVideo", "Musikvideos"],
    ["MusicAlbum", "Alben"],
  ]);

  const toPerson = (p) => ({ Id: p.Id, Name: p.Name, Type: "Person", PrimaryImageTag: p.ImageTags && p.ImageTags.Primary });

  /** Ergebnisreihen je Typ (Suche, Favoriten); Personen als zweite/dritte Reihe. */
  const resultRows = (groups, people) => {
    const rows = [];
    RESULT_GROUPS.forEach(([type, title], i) => {
      const items = groups[i] || [];
      if (items.length) rows.push(createRow({ title, items }, type === "Episode" ? VIEW_RESULTS_WIDE : VIEW_RESULTS));
    });
    const cast = castRow(T("Personen"), people.map(toPerson));
    if (cast) rows.splice(Math.min(2, rows.length), 0, cast);
    return rows;
  };

  /* Suche */
  const SearchPage = {
    render(s, params, body) {
      Nav.select("search");
      body.classList.add("skyfin-search");
      const form = el("form", "skyfin-search-bar", { role: "search" });
      const input = el("input", "skyfin-search-input", {
        type: "search",
        placeholder: T("Filme, Serien, Episoden, Personen …"),
        "aria-label": T("Suche"),
        autocomplete: "off",
        enterkeyhint: "search",
      });
      input.value = params.get("query") || "";
      form.append(icon("search"), input);
      const results = el("div", "skyfin-search-results");
      body.append(form, results);

      let token = 0;
      const run = async () => {
        const term = input.value.trim();
        const hash = `#/search${term ? `?query=${encodeURIComponent(term)}` : ""}`;
        if (location.hash !== hash) history.replaceState(history.state, "", hash);
        Pages.current = location.hash;
        const mine = ++token;
        if (term.length < 2) {
          results.replaceChildren(el("div", "skyfin-search-hint", { text: T("Mindestens zwei Zeichen eingeben.") }));
          return;
        }
        results.classList.add("is-loading");
        const base = { ...baseQuery(), SearchTerm: term, Recursive: true, Limit: Kids.more(30) };
        const translated = Titles.search(term);
        const group = async (type) => {
          const items = await API.items(s.userId, { ...base, IncludeItemTypes: type }).then((data) => itemsOf(data).slice(0, 30)).catch(() => []);
          const ids = type === "Movie" || type === "Series" ? (await translated).filter((id) => !items.some((item) => item.Id === id)) : [];
          if (!ids.length) return items;
          return items.concat(await API.items(s.userId, { ...baseQuery(), Ids: ids, IncludeItemTypes: type, Limit: ids.length }).then(itemsOf).catch(() => []));
        };
        const [people, ...groups] = await Promise.all([
          getJson("Persons", { userId: s.userId, searchTerm: term, Limit: 30, EnableImageTypes: "Primary", ImageTypeLimit: 1 })
            .then(itemsOf)
            .catch(() => []),
          ...RESULT_GROUPS.map(([type]) => group(type)),
        ]);
        if (mine !== token || !body.isConnected) return;
        results.classList.remove("is-loading");
        const rows = resultRows(groups, people);
        results.replaceChildren(...(rows.length ? rows : [el("div", "skyfin-search-hint", { text: T`Keine Ergebnisse für „${term}“.` })]));
        if (Wishes.enabled()) {
          const wish = el("button", "skyfin-wish-btn skyfin-search-wish", { type: "button" });
          wish.append(icon("playlist_add"), el("span", "", { text: T("Nicht dabei? Film oder Serie wünschen") }));
          wish.addEventListener("click", () => Wishes.open(term));
          results.appendChild(wish);
        }
      };
      input.addEventListener("input", debounce(run, 350));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        input.blur();
        run();
      });
      run();
      requestAnimationFrame(() => input.focus({ preventScroll: true }));
      return true;
    },
  };

  /* Favoriten */
  const FavoritesPage = {
    async render(s, body, alive) {
      Nav.select("favorites");
      body.classList.add("skyfin-favorites");
      const base = { ...baseQuery(), Filters: "IsFavorite", Recursive: true, SortBy: "SortName", SortOrder: "Ascending", Limit: 60 };
      const [people, ...groups] = await Promise.all([
        getJson("Persons", { userId: s.userId, IsFavorite: true, Limit: 60, EnableImageTypes: "Primary", ImageTypeLimit: 1 })
          .then(itemsOf)
          .catch(() => []),
        ...RESULT_GROUPS.map(([type]) => API.items(s.userId, { ...base, IncludeItemTypes: type }).then(itemsOf).catch(() => [])),
      ]);
      if (!alive()) return true;
      const rows = resultRows(groups, people);
      body.append(
        el("h1", "skyfin-page-title skyfin-page-heading", { text: T("Favoriten") }),
        ...(rows.length ? rows : [el("div", "skyfin-search-hint", { text: T("Noch keine Favoriten markiert.") })])
      );
      return true;
    },
  };

  /** Übrige Jellyfin-Seiten (Einstellungen, Profil, Musik, …) mit Skyfin-Menü statt Jellyfin-Kopfleiste. */
  const NativeShell = {
    // Player, Anmeldung/Einrichtung und Admin-Bereich behalten ihre eigene Oberfläche
    EXCLUDE: /^\/(video|login|selectserver|addserver|forgotpassword|wizard|startup|dashboard|metadata|configurationpage|plugins)/,

    allowed(route) {
      if (this.EXCLUDE.test(route.path)) return false;
      if (document.body.classList.contains("dashboardDocument")) return false;
      return !document.querySelector(".videoPlayerContainer:not(.hide)");
    },

    show(route) {
      const wasNative = Home.shown && Home.root && Home.root.dataset.view === "native";
      if (!wasNative) {
        Pages.reset();
        if (Home.pageEl) Home.pageEl.replaceChildren();
      }
      Home.active = false;
      Home.ensureShell("native");
      const p = route.params;
      Nav.select(normId(p.get("topParentId") || p.get("parentId") || ""));
    },
  };

  /** Router für die Skyfin-Seiten; alles andere bleibt Jellyfin. */
  const Pages = {
    current: "",
    token: 0,
    fallback: new Set(),

    parse() {
      const hash = location.hash || "";
      const [path, query] = hash.replace(/^#!?/, "").split("?");
      return { key: hash, path: (path || "/").toLowerCase(), params: new URLSearchParams(query || "") };
    },

    match(route) {
      const p = route.params;
      if (p.get("native") === "1" || this.fallback.has(route.key)) return false;
      switch (route.path) {
        case "/details":
          return Boolean(p.get("id"));
        case "/movies":
        case "/tv":
        case "/homevideos":
        case "/mixed":
        case "/boxsets":
        case "/musicvideos":
          return Boolean(p.get("topParentId"));
        case "/list":
          return Boolean(p.get("genreId") || p.get("studioId") || p.get("parentId"));
        case "/search":
        case "/search.html":
          return true;
        case "/home":
        case "/home.html":
          return p.get("tab") === "1";
        default:
          return false;
      }
    },

    reset() {
      this.current = "";
      this.kidsKey = "";
      this.token++;
    },

    reload() {
      const route = this.parse();
      if (!this.match(route)) return;
      Ahead.clear();
      this.current = "";
      this.open(route);
    },

    async open(route) {
      const showing = Home.root && Home.root.dataset.view === "page" && Home.shown;
      if (this.current === route.key && showing) return;
      // Jellyfin-Fenster (Mehr-Menü usw.) legen einen Verlaufseintrag mit der Adresse an, die Jellyfins Router
      // zuletzt kannte – nach einem Staffelwechsel ist das die alte. Das ist kein Seitenwechsel: nichts neu laden.
      const state = history.state;
      if (showing && this.current && state && state.usr && Array.isArray(state.usr.dialogs) && state.usr.dialogs.length) return;
      this.current = route.key;
      const token = ++this.token;
      const alive = () => token === this.token;
      Home.active = false;
      HeroTrailer.stop();
      Home.ensureShell("page");
      Nav.select("");
      const body = el("div", "skyfin-page-body is-loading");
      Home.pageEl.replaceChildren(body);
      Home.pageEl.scrollTop = 0;
      const s = session();
      try {
        await Kids.ready();
        if (!alive()) return;
        this.kidsKey = Kids.key();
        const handled = await this.render(route, s, body, alive);
        if (alive() && handled === false) this.giveUp(route);
      } catch (error) {
        console.warn("[Skyfin] Seite konnte nicht geladen werden, zeige Jellyfin", error);
        if (alive()) this.giveUp(route);
      } finally {
        body.classList.remove("is-loading");
      }
    },

    giveUp(route) {
      this.fallback.add(route.key);
      this.current = "";
      Home.deactivate();
    },

    render(route, s, body, alive) {
      const p = route.params;
      if (route.path === "/details") return Details.render(p.get("id"), body, alive, s);
      if (route.path === "/list") return ListPage.render(s, p, body, alive);
      if (route.path.startsWith("/search")) {
        Hero.clearBackdrop();
        return SearchPage.render(s, p, body);
      }
      if (route.path.startsWith("/home")) {
        Hero.clearBackdrop();
        return FavoritesPage.render(s, body, alive);
      }
      return Library.render(s, p.get("topParentId"), p, body, alive);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Detailseite (FSK-Farben, Genres, Technik-Pills)                     */
  /* ------------------------------------------------------------------ */

  const Detail = {
    cache: { id: "", block: null },
    pending: false,

    itemId() {
      const hash = location.hash || "";
      if (!/^#\/details/i.test(hash)) return "";
      return new URLSearchParams(hash.split("?")[1] || "").get("id") || "";
    },

    resolution(width, height, interlaced) {
      if (!width || !height) return "";
      if (height > width) [width, height] = [height, width];
      const s = interlaced ? "i" : "p";
      if (width > 5120 || height > 4320) return "8K";
      if (width > 2560 || height > 1440) return "4K";
      if (width > 1920 || height > 1080) return `1440${s}`;
      if (width > 1280 || height > 962) return `1080${s}`;
      if (width > 1024 || height > 576) return `720${s}`;
      return `${height}${s}`;
    },

    hdr(stream) {
      const type = String(stream.VideoRangeType || "").toUpperCase();
      if (stream.VideoDoViTitle || type.includes("DOVI")) return "Dolby Vision";
      if (type.includes("HDR10PLUS")) return "HDR10+";
      if (type.includes("HDR10")) return "HDR10";
      if (type.includes("HLG")) return "HLG";
      return String(stream.VideoRange || "").toUpperCase() === "HDR" ? "HDR" : "";
    },

    audioCodec(codec, profile) {
      const c = String(codec || "").toLowerCase();
      const p = String(profile || "");
      if (/atmos/i.test(p)) return "Dolby Atmos";
      if (/dts/i.test(p)) return /x/i.test(p) ? "DTS:X" : /ma/i.test(p) ? "DTS-HD MA" : /hd/i.test(p) ? "DTS-HD" : "DTS";
      return { truehd: "TrueHD", ac3: "Dolby Digital", eac3: "Dolby Digital Plus", dca: "DTS", dts: "DTS", aac: "AAC" }[c] || (codec ? String(codec).toUpperCase() : "");
    },

    pills(item) {
      const source = (item.MediaSources && item.MediaSources[0]) || {};
      const streams = source.MediaStreams || item.MediaStreams || [];
      const pick = (type) => {
        const list = streams.filter((s) => s.Type === type);
        return { stream: list.find((s) => s.IsDefault) || list[0], count: list.length };
      };
      const lang = (s) => s.DisplayLanguage || s.Language || "";
      const more = (text, count) => (count > 1 ? `${text} (+${count - 1})` : text);
      const out = [];
      const video = pick("Video").stream;
      if (video) {
        const versions = (item.MediaSources || []).length;
        const text = [this.resolution(video.Width, video.Height, video.IsInterlaced), this.hdr(video)].filter(Boolean).join(" ");
        if (text) out.push(["video", more(text, versions)]);
        if (video.Codec) out.push(["codec", String(video.Codec).toUpperCase()]);
      }
      const audio = pick("Audio");
      if (audio.stream) {
        const s = audio.stream;
        out.push(["audio", more([lang(s), this.audioCodec(s.Codec, s.Profile), s.ChannelLayout].filter(Boolean).join(" "), audio.count)]);
      }
      const sub = pick("Subtitle");
      if (sub.stream) {
        const s = sub.stream;
        out.push(["subtitle", more([lang(s), s.IsHearingImpaired ? "SDH" : "", s.Codec ? String(s.Codec).toUpperCase() : ""].filter(Boolean).join(" "), sub.count)]);
      }
      return out.filter(([, text]) => text);
    },

    tagRatings(page) {
      page.querySelectorAll(".mediaInfoOfficialRating").forEach((node) => {
        const value = (String(node.textContent || "").match(/(\d+)/) || [])[1] || "";
        if (value && node.dataset.fsk !== value) node.dataset.fsk = value;
      });
    },

    async enhance() {
      if (!CONFIG.detailEnhancements) return;
      const id = this.itemId();
      const page = Array.from(document.querySelectorAll("#itemDetailPage")).find(isVisible);
      if (!id || !page) return;
      this.tagRatings(page);
      if (page.querySelector(`.skyfin-detail[data-id="${id}"]`) || this.pending) return;
      const anchor = page.querySelector(".itemMiscInfo-primary") || page.querySelector(".itemMiscInfo") || page.querySelector(".nameContainer");
      if (!anchor) return;

      if (this.cache.id === id) {
        if (this.cache.block) {
          page.querySelectorAll(".skyfin-detail").forEach((node) => node.remove());
          anchor.insertAdjacentElement("afterend", this.cache.block);
        }
        return;
      }

      const s = session();
      if (!s) return;
      this.pending = true;
      try {
        let item = await API.item(s.userId, id);
        if (!item || !["Movie", "Series", "Episode", "Season"].includes(item.Type)) {
          this.cache = { id, block: null };
          return;
        }
        if (item.Type === "Series" && !(item.MediaSources && item.MediaSources.length)) {
          const next = itemsOf(await API.nextUp(s.userId, { SeriesId: item.Id, Limit: 1, Fields: "MediaSources,MediaStreams" }))[0];
          if (next) item = { ...item, MediaSources: next.MediaSources, MediaStreams: next.MediaStreams };
        }
        if (this.itemId() !== id) return;
        page.querySelectorAll(".skyfin-detail").forEach((node) => node.remove());
        const block = el("div", "skyfin-detail", { "data-id": id });
        const genres = (item.Genres || []).slice(0, 5);
        if (genres.length) {
          const row = el("div", "skyfin-detail-genres");
          genres.forEach((genre) => row.appendChild(el("span", "skyfin-detail-genre", { text: genre })));
          block.appendChild(row);
        }
        const pills = this.pills(item);
        if (pills.length) {
          const row = el("div", "skyfin-detail-pills");
          pills.forEach(([kind, text]) => row.appendChild(el("span", "skyfin-pill", { "data-kind": kind, text })));
          block.appendChild(row);
        }
        this.cache = { id, block: block.childElementCount ? block : null };
        if (this.cache.block) anchor.insertAdjacentElement("afterend", block);
      } catch (error) {
        console.warn("[Skyfin] Detailinfos nicht verfügbar", error);
      } finally {
        this.pending = false;
      }
    },
  };

  /* ------------------------------------------------------------------ */
  /* Start                                                               */
  /* ------------------------------------------------------------------ */

  let CONFIG = { ...DEFAULTS };
  /** Vorgaben des Servers; CONFIG = diese Vorgaben plus die persönlichen Einstellungen des angemeldeten Nutzers. */
  let SERVER_CONFIG = CONFIG;

  const THEME_CACHE_KEY = "skyfin_theme_vars";

  const addStylesheet = (href, id) => {
    if (!href || document.getElementById(id)) return;
    const link = el("link", "", { rel: "stylesheet", href, id });
    document.head.appendChild(link);
  };

  /** Skyfin-Farbschema global auf <html>: Player, übrige Jellyfin-Seiten, Theme-Variablen und Dashboard (MUI). */
  const ThemeVars = {
    apply() {
      const probe = el("div", "skyfin-home", { "data-theme": Design.theme() });
      probe.style.display = "none";
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe);
      const v = (name) => cs.getPropertyValue(name).trim();
      const rgb = (name) => v(name).split(",").map((x) => parseFloat(x));
      const bg = rgb("--skyfin-bg-rgb");
      const fg = rgb("--skyfin-fg-rgb");
      const accentRgb = rgb("--skyfin-accent-rgb");
      const c = {
        bg: v("--skyfin-background"),
        fg: v("--skyfin-on-surface"),
        dim: v("--skyfin-on-surface-variant"),
        accent: v("--skyfin-border-solid"),
        light: v("--skyfin-tertiary"),
        field: v("--skyfin-secondary-container"),
      };
      probe.remove();
      if (![bg, fg, accentRgb].every((x) => x.length === 3 && x.every((n) => !isNaN(n)))) return;

      const mix = (amount) => bg.map((ch, i) => Math.round(ch + (fg[i] - ch) * amount));
      const hex = (arr) => `#${arr.map((ch) => ch.toString(16).padStart(2, "0")).join("")}`;
      const rgba = (arr, a) => `rgba(${arr.join(", ")}, ${a})`;
      const surface = mix(0.06);
      const vars = {
        "--skyfin-g-bg-rgb": bg.join(", "),
        "--skyfin-g-fg-rgb": fg.join(", "),
        "--skyfin-g-accent-rgb": accentRgb.join(", "),
        "--skyfin-g-light": c.light,
        // Schrift auf Flächen in Akzentfarbe: auf Gelb oder Hellgrün wäre Weiß nicht lesbar.
        "--skyfin-g-on-accent": (0.2126 * accentRgb[0] + 0.7152 * accentRgb[1] + 0.0722 * accentRgb[2]) / 255 > 0.6 ? "#14121a" : "#fff",
        "--skyfin-native-bg": c.bg,
        "--skyfin-native-accent": c.light,
        "--skyfin-native-fg": c.fg,
      };
      if (CONFIG.themeMode === "Bundled") {
        Object.assign(vars, {
          "--darkerGradientPoint": c.bg,
          "--darkerGradientPointAlpha": rgba(bg, 0.85),
          "--lighterGradientPoint": hex(surface),
          "--lighterGradientPointAlpha": rgba(surface, 0.85),
          "--gradientPointAlpha": rgba(surface, 0.3),
          "--headerColor": rgba(bg, 0.8),
          "--drawerColor": rgba(bg, 0.94),
          "--borderColor": hex(mix(0.22)),
          "--darkerBorderColor": hex(mix(0.12)),
          "--selectorBackgroundColor": c.field,
          "--selectorBackgroundColorAlpha": `color-mix(in srgb, ${c.field} 50%, transparent)`,
          "--textColor": c.fg,
          "--dimTextColor": c.dim,
          "--accentColor": c.accent,
          "--accentHoverColor": c.light,
          "--btnSubmitColor": c.accent,
          "--btnSubmitBorderColor": c.light,
          "--checkboxCheckedBgColor": c.accent,
          "--highlightOutlineColor": c.light,
          "--tableBodyColor": hex(surface),
          "--osdSeekBarPlayedColor": c.light,
          "--osdSeekBarThumbColor": c.fg,
          "--headerColorGradient": `linear-gradient(180deg, ${rgba(bg, 0.95)} 30%, 55%, transparent 90%)`,
          "--headerColorGradientAlt": `linear-gradient(180deg, ${c.bg}, 70%, transparent)`,
          "--jf-palette-primary-main": c.accent,
          "--jf-palette-primary-mainChannel": accentRgb.join(" "),
          "--jf-palette-primary-light": c.light,
          "--jf-palette-primary-dark": c.accent,
          "--jf-palette-primary-contrastText": "#fff",
          "--jf-palette-secondary-main": c.light,
          "--jf-palette-background-default": c.bg,
          "--jf-palette-background-defaultChannel": bg.join(" "),
          "--jf-palette-background-paper": hex(surface),
          "--jf-palette-background-paperChannel": surface.join(" "),
          "--jf-palette-AppBar-defaultBg": c.bg,
          "--jf-palette-AppBar-darkBg": c.bg,
          "--jf-palette-text-primary": c.fg,
          "--jf-palette-text-secondary": c.dim,
          "--jf-palette-divider": rgba(fg, 0.12),
        });
      }
      const style = document.documentElement.style;
      Object.entries(vars).forEach(([name, value]) => style.setProperty(name, value));
      document.documentElement.classList.add("skyfin-themed");
      document.documentElement.classList.toggle("skyfin-light", (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.5);
      // Für den nächsten Seitenaufbau merken: der Kopf der Seite setzt die Farben dann sofort (kein Aufblitzen).
      try {
        localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(vars));
      } catch {}
    },
  };

  const applyStyles = () => {
    // cacheKey ändert sich bei jedem Jellyfin-Start (siehe SkyfinTag.CacheKey).
    const version = encodeURIComponent(CONFIG.cacheKey || CONFIG.version || "1");
    if (CONFIG.themeMode === "Bundled") addStylesheet(`${SCRIPT_BASE}theme.css?v=${version}`, "skyfin-theme");
    else if (CONFIG.themeMode === "Url" && CONFIG.themeUrl) addStylesheet(CONFIG.themeUrl, "skyfin-theme");
    addStylesheet(`${SCRIPT_BASE}skyfin.css?v=${version}`, "skyfin-style");
    if (CONFIG.customCss && !document.getElementById("skyfin-custom")) {
      const style = el("style", "", { id: "skyfin-custom" });
      style.textContent = CONFIG.customCss;
      document.head.appendChild(style);
    }
  };

  /**
   * Jellyfins eigene Einstellungsseiten (Profil, Anzeige, Wiedergabe …): eine gemeinsame Leiste verbindet sie, und die
   * Übersicht sagt zu jedem Bereich, was darin steckt. Das Aussehen steht in skyfin.css („Jellyfins eigene Seiten“).
   */
  const NativeSettings = {
    PAGES: [
      ["userprofile", "person", "lnkUserProfile", "Profil", "Bild und Passwort"],
      ["mypreferencesdisplay", "tv", "lnkDisplayPreferences", "Anzeige", "Sprache, Theme und Bildschirmschoner"],
      ["mypreferenceshome", "home", "lnkHomePreferences", "Startseite", "Bereiche und Reihenfolge der Bibliotheken"],
      ["mypreferencesplayback", "play_circle", "lnkPlaybackPreferences", "Wiedergabe", "Ton, Bildqualität und nächste Folge"],
      ["mypreferencessubtitles", "closed_caption", "lnkSubtitlePreferences", "Untertitel", "Sprache, Modus und Aussehen"],
      ["mypreferencescontrols", "keyboard", "lnkControlsPreferences", "Steuerung", "Gamepad und Bedienung"],
    ],

    enhance() {
      const route = routePath().replace(/^\//, "").toLowerCase();
      const menu = route === "mypreferencesmenu";
      const current = this.PAGES.find(([name]) => name === route);
      if (!menu && !current) return;
      const page = [...document.querySelectorAll(".userPreferencesPage:not(.hide)")].find((node) => node.offsetParent !== null || node.getClientRects().length);
      if (!page) return;
      if (menu) this.describe(page);
      if (route === "userprofile") this.offerAvatars(page);
      let bar = [...page.children].find((node) => node.classList.contains("skyfin-sub"));
      if (bar && bar.dataset.route === route && bar.dataset.lang === Lang.current) return;
      if (bar) bar.remove();
      bar = this.bar(route);
      page.classList.add("skyfin-sub-page");
      page.appendChild(bar);
      // Auf dem Handy ist die Leiste seitlich scrollbar: den aktuellen Bereich ins Bild holen.
      const active = bar.querySelector(".is-active");
      if (active) bar.scrollLeft = active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
    },

    bar(route) {
      // Verwalter können auch die Seiten anderer Nutzer öffnen: dann bleibt die Leiste bei diesem Nutzer.
      const userId = new URLSearchParams((location.hash.split("?")[1] || "")).get("userId") || session().userId;
      const bar = el("nav", "skyfin-sub", { "aria-label": T("Einstellungen") });
      bar.dataset.route = route;
      // „Steuerung“ (Gamepad) blendet Jellyfin auf dem Handy aus.
      const mobile = document.documentElement.classList.contains("layout-mobile");
      bar.dataset.lang = Lang.current;
      bar.appendChild(el("h1", "", { text: T("Einstellungen") }));
      const link = (name, iconName, text) => {
        const href = `#/${name}?userId=${encodeURIComponent(userId)}`;
        const node = el("a", name === route ? "is-active" : "", { href });
        if (name === route) node.setAttribute("aria-current", "page");
        node.append(icon(iconName), el("span", "", { text }));
        bar.appendChild(node);
      };
      link("mypreferencesmenu", "settings", T("Alle Bereiche"));
      this.PAGES.filter(([name]) => !mobile || name !== "mypreferencescontrols").forEach(([name, iconName, , text]) => link(name, iconName, T(text)));
      bar.appendChild(el("hr"));
      const own = el("button", "", { type: "button" });
      own.append(icon("palette"), el("span", "", { text: T("Skyfin anpassen") }));
      own.addEventListener("click", () => PrefsDialog.open());
      bar.appendChild(own);
      return bar;
    },

    /** Auf der Profilseite neben „Bild hinzufügen“: die mitgelieferten Avatare. */
    offerAvatars(page) {
      const anchor = page.querySelector("#btnDeleteImage");
      if (!anchor || page.querySelector(".skyfin-avatar-button")) return;
      const button = el("button", "raised emby-button skyfin-avatar-button", { type: "button" });
      button.appendChild(el("span", "", { text: T("Avatar auswählen") }));
      button.addEventListener("click", () => AvatarDialog.open(new URLSearchParams(location.hash.split("?")[1] || "").get("userId") || session().userId));
      anchor.after(button);
    },

    describe(page) {
      this.PAGES.forEach(([, , name, , note]) => {
        const body = page.querySelector(`.${name} .listItemBody`);
        if (body && !body.querySelector(".skyfin-sub-note")) body.appendChild(el("div", "skyfin-sub-note", { text: T(note) }));
      });
    },
  };

  const tick = () => {
    if (blockForPlayback()) return;
    document.body.classList.toggle("skyfin-audio", Boolean(document.body.querySelector(":scope > audio[src]")));
    Language.apply();
    if (!session()) {
      Home.deactivate();
      return;
    }
    if (CONFIG.homeEnabled && Home.isHomeRoute()) {
      Home.activate();
      return;
    }
    const route = Pages.parse();
    if (CONFIG.pagesEnabled && Pages.match(route)) {
      Pages.open(route);
      return;
    }
    if (CONFIG.pagesEnabled && NativeShell.allowed(route)) NativeShell.show(route);
    else Home.deactivate();
    Detail.enhance();
    NativeSettings.enhance();
  };

  const scheduleTick = debounce(tick, 150);

  /**
   * Live-Meldungen des Servers: geänderter Wiedergabestatus und Änderungen an der Bibliothek.
   * Aktualisiert nur betroffene Karten und Reihen statt der ganzen Seite.
   * Hört auf das "message"-Ereignis, das Jellyfin für jede Server-Meldung am ApiClient auslöst
   * (window.Events). Fehlt das, direkt auf den WebSocket; fehlt auch der, bleibt alles wie ohne Live-Meldungen.
   */
  const Live = {
    socket: null,
    changed: new Map(),
    libraryDirty: false,
    USER_ROWS: new Set(["ContinueWatching", "NextUp", "ContinueWatchingCombined", "MyList"]),
    LIBRARY_ROWS: new Set(["RecentlyAdded", "RecentlyReleased", "ContinueWatching", "NextUp", "ContinueWatchingCombined"]),

    attach() {
      const api = window.ApiClient;
      if (!api) return;
      const events = window.Events;
      const hub = window.ServerNotifications;
      if (events && typeof events.on === "function" && hub) {
        // Jellyfin verteilt Servermeldungen hier, je Meldungstyp: (event, apiClient, data).
        if (this.hub === hub) return;
        this.hub = hub;
        ["UserDataChanged", "LibraryChanged"].forEach((type) => {
          events.on(hub, type, (event, source, data) => this.onMessage({ MessageType: type, Data: data }));
        });
        return;
      }
      if (events && typeof events.on === "function") {
        if (api === this.api) return;
        this.api = api;
        events.on(api, "message", (event, message) => this.onMessage(message));
        return;
      }
      const socket = api._webSocket;
      if (!socket || socket === this.socket || typeof socket.addEventListener !== "function") return;
      this.socket = socket;
      socket.addEventListener("message", (event) => {
        try {
          this.onMessage(JSON.parse(event.data));
        } catch (error) {
          /* keine JSON-Meldung */
        }
      });
    },

    onMessage(message) {
      const s = session();
      if (!s || !message || !message.MessageType) return;
      const data = message.Data || {};
      if (/^(UserData|Library)Changed$/.test(message.MessageType)) Ahead.clear();
      if (message.MessageType === "UserDataChanged") {
        if (data.UserId && normId(data.UserId) !== normId(s.userId)) return;
        (data.UserDataList || []).forEach((entry) => entry && entry.ItemId && this.changed.set(normId(entry.ItemId), entry));
        if (this.changed.size) this.flushUserData();
      } else if (message.MessageType === "LibraryChanged") {
        const touched = (data.ItemsAdded || []).length + (data.ItemsRemoved || []).length;
        if (!touched) return;
        this.libraryDirty = true;
        this.flushLibrary();
      }
    },

    /** Während der Wiedergabe oder auf einer anderen Seite nur vormerken; beim Zurückkommen lädt die Startseite neu. */
    homeVisible() {
      return Home.active && Home.root && Home.root.isConnected && !document.documentElement.classList.contains("skyfin-playback") && !document.hidden;
    },

    applyUserData() {
      const changed = this.changed;
      this.changed = new Map();
      if (Home.root && Home.root.isConnected) {
        changed.forEach((entry, id) => {
          Home.root.querySelectorAll(`.skyfin-card[data-item="${id}"]`).forEach((card) => {
            const info = cardInfo.get(card);
            if (!info) return;
            const { ItemId, Key, ...userData } = entry;
            info.item.UserData = { ...(info.item.UserData || {}), ...userData };
            redrawCard(card);
          });
        });
      }
      if (this.homeVisible()) Home.refreshRows(this.USER_ROWS);
      else Home.loadedAt = 0;
    },

    applyLibrary() {
      if (!this.libraryDirty) return;
      this.libraryDirty = false;
      if (this.homeVisible()) Home.refreshRows(this.LIBRARY_ROWS);
      else Home.loadedAt = 0;
    },
  };
  Live.flushUserData = debounce(() => Live.applyUserData(), 1200);
  Live.flushLibrary = debounce(() => Live.applyLibrary(), 6000);

  /**
   * Eigene Schriften aus dem Schriften-Ordner des Servers. Der Server liefert die Liste der Familien und ein
   * Stylesheet mit den @font-face-Regeln; geladen wird eine Schriftdatei erst, wenn die Schrift benutzt wird.
   * In den Einstellungen steht eine eigene Schrift als "Font:Paket/Familie".
   */
  const Fonts = {
    list: [],
    loading: null,

    isCustom: (value) => typeof value === "string" && /^Font:[A-Za-z0-9 _.,()&+\-\/]{1,125}$/.test(value),

    /** CSS-Schriftliste zu einer eigenen Schrift; fällt auf die Systemschrift zurück, wenn es sie hier nicht gibt. */
    stack(value) {
      return this.isCustom(value) ? `"SF:${value.slice(5)}", system-ui, "Segoe UI", sans-serif` : "";
    },

    /** CSS-Schriftliste zu jedem Wert der Schrift-Einstellungen; leer bei „Wie der Text“. */
    css(value) {
      if (!value || value === "Inherit") return "";
      return this.stack(value) || Design.FONTS[value] || 'Inter, system-ui, "Segoe UI", sans-serif';
    },

    /** Die Schrift des Skyfin-Designs. Kommt nach, ohne dass die Seite darauf wartet. */
    inter() {
      // Am Fernseher die Schrift des Geräts: Das Nachladen kostet Zeit, und danach wird alles neu umbrochen.
      if (Remote.tv || !document.getElementById("skyfin-theme") || document.getElementById("skyfin-inter")) return;
      addStylesheet("https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap", "skyfin-inter");
    },

    load() {
      this.inter();
      if (this.loading) return this.loading;
      this.loading = fetch(`${SCRIPT_BASE}fonts`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : []))
        .then((list) => {
          this.list = Array.isArray(list) ? list.filter((font) => font && this.isCustom(`Font:${font.id}`)) : [];
          if (this.list.length) addStylesheet(`${SCRIPT_BASE}fonts/css`, "skyfin-fonts");
        })
        .catch(() => {
          this.list = [];
        });
      return this.loading;
    },

    /** Auswahlliste: eingebaute Schriften, dann die eigenen; eine gewählte, aber fehlende Schrift bleibt sichtbar. */
    labels(current) {
      const own = this.list.map((font) => [`Font:${font.id}`, font.pack && font.pack !== font.name ? `${font.pack} · ${font.name}` : font.name]);
      const all = [...Design.FONT_LABELS, ...own];
      if (this.isCustom(current) && !all.some(([value]) => value === current)) all.push([current, T`${current.slice(5)} (nicht vorhanden)`]);
      return all;
    },
  };

  /**
   * Design-Einstellungen: Farben, Karten, Kopfbereich, Hintergrund, Schrift. Jede hat eine Servervorgabe und
   * kann je Nutzer überschrieben werden. Ein Design lässt sich als Vorlage wählen und als Datei weitergeben.
   */
  const Design = {
    KEYS: [
      "themeColors", "customAccentColor", "customBackgroundColor", "customTextColor", "cardRadius", "cardSizePercent",
      "cardGapPercent", "heroSize", "backdropDimPercent", "backdropBlur", "fontFamily", "fontHeading", "fontMenu", "cardTitles", "reduceMotion", "backdropZoom", "heroTrailer", "heroTrailerMode", "imageQuality", "genreCards", "kidsMode", "kidsMaxAge", "uiScalePercent",
      "homeLayout", "nightMode", "nightTheme", "nightFrom", "nightTo",
    ],
    THEMES: ["Purple", "Blue", "Green", "Orange", "BoldBlue", "OledBlack", "Red", "Brown", "Light", "Custom"],
    LAYOUTS: ["Classic", "Banner", "Compact", "Cinema"],
    NAV_LABELS: L([["Side", "Links (klappt auf)"], ["Top", "Leiste oben"], ["Bottom", "Leiste unten"]]),
    NIGHT_KEYS: ["nightMode", "nightTheme", "nightFrom", "nightTo"],
    NIGHT_LABELS: L([["Off", "Aus"], ["Time", "Nach Uhrzeit"], ["System", "Wenn das Gerät auf Dunkel steht"]]),
    FONTS: {
      Default: "",
      System: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      Rounded: '"Nunito", "Quicksand", "Varela Round", "Segoe UI Rounded", "Trebuchet MS", "Segoe UI", sans-serif',
      Condensed: '"Bahnschrift", "Roboto Condensed", "Arial Narrow", "Segoe UI", sans-serif',
      Serif: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
      Mono: '"Cascadia Code", Consolas, "SF Mono", Menlo, monospace',
    },
    FONT_LABELS: L([["Default", "Standard"], ["System", "Systemschrift"], ["Rounded", "Rund"], ["Condensed", "Schmal"], ["Serif", "Serifen"], ["Mono", "Feste Breite"]]),
    HERO_LABELS: L([["Compact", "Kompakt (ohne Beschreibung)"], ["Normal", "Normal"], ["Large", "Groß"]]),
    TITLE_LABELS: L([["Auto", "Automatisch"], ["Always", "Immer"], ["Never", "Nie"]]),
    LAYOUT_LABELS: L([["Classic", "Klassisch"], ["Banner", "Banner"], ["Compact", "Kompakt (mehr Reihen auf einen Blick)"], ["Cinema", "Kino (Bild über den ganzen Bildschirm)"]]),
    KIDS_LABELS: L([["Auto", "Automatisch (nach Jugendschutz des Kontos)"], ["On", "An"], ["Off", "Aus"]]),
    KIDS_AGE_LABELS: L([["0", "FSK 0"], ["6", "bis FSK 6"], ["12", "bis FSK 12"]]),
    QUALITY_LABELS: L([["Standard", "Standard (schnell)"], ["High", "Hoch (scharf, auch auf 4K)"], ["Original", "Original (volle Größe)"]]),
    GENRE_LABELS: L([["Single", "Ein Bild"], ["Slices", "Slices"], ["CoverFlow", "Cover Flow"], ["PosterFlow", "Poster Flow"], ["PosterSlices", "Poster Slices"], ["PosterWall", "Poster Wall"], ["CoverWall", "Cover Wall"]]),
    TRAILER_LABELS: L([["Hover", "Beim Darüberfahren mit der Maus"], ["Auto", "Automatisch bei jedem Titel"]]),
    BASE: {
      themeColors: "Purple", customAccentColor: "#741bf8", customBackgroundColor: "#15121c", customTextColor: "#e8dff0",
      cardRadius: 8, cardSizePercent: 100, cardGapPercent: 100, heroSize: "Normal", backdropDimPercent: 100, backdropBlur: 0,
      fontFamily: "Default", fontHeading: "Inherit", fontMenu: "Inherit", cardTitles: "Auto", reduceMotion: false, backdropZoom: true, uiScalePercent: 100, homeLayout: "Classic",
    },
    /* PRESETS-BEGIN (dieselbe Liste steht in configPage.html) */
    PRESETS: L([
      ["Skyfin Standard", {}],
      ["Kino (OLED-Schwarz)", { themeColors: "OledBlack", cardRadius: 4, cardSizePercent: 110, cardGapPercent: 80, heroSize: "Large" }],
      ["Kompakt", { themeColors: "Blue", cardRadius: 6, cardSizePercent: 80, cardGapPercent: 70, heroSize: "Compact", cardTitles: "Always" }],
      ["Weich & rund", { themeColors: "Custom", customAccentColor: "#e0569b", customBackgroundColor: "#1c1422", customTextColor: "#f3e6f0", cardRadius: 22, cardSizePercent: 105, cardGapPercent: 130, backdropBlur: 10, fontFamily: "Rounded" }],
      ["Ozean", { themeColors: "Custom", customAccentColor: "#1fb6c9", customBackgroundColor: "#0c1a24", customTextColor: "#dff1f5", cardRadius: 12 }],
      ["Hell", { themeColors: "Light", cardRadius: 10 }],
      ["Hoher Kontrast", { themeColors: "Custom", customAccentColor: "#ffd400", customBackgroundColor: "#000000", customTextColor: "#ffffff", cardRadius: 2, cardTitles: "Always", reduceMotion: true, fontFamily: "System", uiScalePercent: 110 }],
    ]),
    /* PRESETS-END */

    /** Gilt gerade das zweite Farbschema? */
    night() {
      if (CONFIG.nightMode === "System") return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (CONFIG.nightMode !== "Time") return false;
      const minutes = (value) => {
        const [h, m] = String(value || "").split(":").map(Number);
        return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : -1;
      };
      const from = minutes(CONFIG.nightFrom);
      const to = minutes(CONFIG.nightTo);
      if (from < 0 || to < 0 || from === to) return false;
      const date = new Date();
      const now = date.getHours() * 60 + date.getMinutes();
      return from < to ? now >= from && now < to : now >= from || now < to;
    },

    /** Das jetzt gültige Farbschema (Zeitplan berücksichtigt). */
    theme() {
      return this.night() && this.THEMES.includes(CONFIG.nightTheme) ? CONFIG.nightTheme : CONFIG.themeColors;
    },

    /** Zur eingestellten Uhrzeit bzw. beim Umschalten des Geräts ohne Neuladen wechseln. */
    watch() {
      let last = this.theme();
      const check = () => {
        const now = this.theme();
        if (now === last) return;
        last = now;
        this.apply(Home.root);
        ThemeVars.apply();
      };
      setInterval(check, 20000);
      if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", check);
      document.addEventListener("visibilitychange", () => document.hidden || check());
    },

    preset(name) {
      const found = this.PRESETS.find(([label]) => label === name);
      return found ? { ...this.BASE, ...found[1] } : null;
    },

    /** Nur bekannte Felder mit gültigen Werten übernehmen (auch für importierte Dateien). */
    sanitize(input) {
      const out = {};
      if (!input || typeof input !== "object") return out;
      const pick = (key, list) => list.includes(input[key]) && (out[key] = input[key]);
      const num = (key, min, max) => {
        const n = Number(input[key]);
        if (input[key] != null && input[key] !== "" && Number.isFinite(n)) out[key] = Math.round(Math.min(max, Math.max(min, n)));
      };
      const color = (key) => /^#[0-9a-f]{6}$/i.test(input[key] || "") && (out[key] = input[key].toLowerCase());
      pick("themeColors", this.THEMES);
      ["customAccentColor", "customBackgroundColor", "customTextColor"].forEach(color);
      num("cardRadius", 0, 32);
      num("cardSizePercent", 70, 150);
      num("cardGapPercent", 50, 200);
      pick("heroSize", ["Compact", "Normal", "Large"]);
      num("backdropDimPercent", 0, 100);
      num("backdropBlur", 0, 30);
      if (Fonts.isCustom(input.fontFamily)) out.fontFamily = input.fontFamily;
      else pick("fontFamily", Object.keys(this.FONTS));
      ["fontHeading", "fontMenu"].forEach((key) => {
        if (Fonts.isCustom(input[key])) out[key] = input[key];
        else pick(key, ["Inherit", ...Object.keys(this.FONTS)]);
      });
      pick("cardTitles", ["Auto", "Always", "Never"]);
      pick("homeLayout", this.LAYOUTS);
      pick("nightMode", ["Off", "Time", "System"]);
      pick("nightTheme", this.THEMES.filter((name) => name !== "Custom"));
      ["nightFrom", "nightTo"].forEach((key) => /^([01]\d|2[0-3]):[0-5]\d$/.test(input[key] || "") && (out[key] = input[key]));
      if (typeof input.reduceMotion === "boolean") out.reduceMotion = input.reduceMotion;
      if (typeof input.backdropZoom === "boolean") out.backdropZoom = input.backdropZoom;
      if (typeof input.heroTrailer === "boolean") out.heroTrailer = input.heroTrailer;
      pick("heroTrailerMode", ["Hover", "Auto"]);
      pick("imageQuality", ["Standard", "High", "Original"]);
      pick("genreCards", ["Single", ...Object.keys(GenreCards.STYLES)]);
      pick("kidsMode", ["Auto", "On", "Off"]);
      num("kidsMaxAge", 0, 12);
      if ("kidsMaxAge" in out && ![0, 6, 12].includes(Number(out.kidsMaxAge))) delete out.kidsMaxAge;
      else if ("kidsMaxAge" in out) out.kidsMaxAge = Number(out.kidsMaxAge);
      num("uiScalePercent", 50, 200);
      return out;
    },

    /** Das gerade geltende Design (Servervorgabe plus eigene Änderungen) als vollständiger Satz. */
    current() {
      const out = {};
      this.KEYS.forEach((key) => (out[key] = CONFIG[key] ?? this.BASE[key]));
      return { ...this.BASE, ...this.sanitize(out) };
    },

    apply(root) {
      if (!root) return;
      const set = (name, value) => root.style.setProperty(name, String(value));
      root.dataset.theme = this.theme();
      // Heller Hintergrund (Farbschema „Hell“ oder eigene helle Farben): manches braucht dann andere Schatten.
      const bg = getComputedStyle(root).getPropertyValue("--skyfin-bg-rgb").split(",").map(Number);
      const light = bg.length === 3 && (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.5;
      root.dataset.tone = light ? "light" : "dark";
      root.dataset.hero = CONFIG.heroSize || "Normal";
      root.dataset.layout = this.LAYOUTS.includes(CONFIG.homeLayout) ? CONFIG.homeLayout : "Classic";
      const navStyle = ["Top", "Bottom"].includes(CONFIG.navStyle) ? CONFIG.navStyle : "Side";
      root.dataset.nav = navStyle;
      document.documentElement.dataset.skyfinNav = navStyle;
      if (root === Home.root) requestAnimationFrame(() => Nav.fitWidth());
      root.dataset.motion = CONFIG.reduceMotion ? "reduced" : "normal";
      root.dataset.zoom = CONFIG.backdropZoom === false ? "off" : "on";
      const kids = Kids.active();
      root.dataset.kids = kids ? "on" : "off";
      document.documentElement.classList.toggle("skyfin-kids", kids);
      set("--skyfin-scale", (CONFIG.uiScalePercent || 100) / 100);
      set("--skyfin-card-radius", kids ? Math.max(18, CONFIG.cardRadius ?? 8) : CONFIG.cardRadius ?? 8);
      set("--skyfin-card-scale", ((CONFIG.cardSizePercent || 100) / 100) * (kids ? 1.18 : 1));
      set("--skyfin-gap-scale", (CONFIG.cardGapPercent || 100) / 100);
      const heroHeight = { Compact: 162, Large: 300 }[CONFIG.heroSize] || 230;
      set("--skyfin-hero-h", CONFIG.homeLayout === "Compact" ? Math.round(heroHeight * 0.52) : heroHeight);
      if (root === Home.root) Home.foldHeader();
      set("--skyfin-dim", (CONFIG.backdropDimPercent ?? 100) / 100);
      set("--skyfin-bg-blur", CONFIG.backdropBlur || 0);
      root.dataset.blur = CONFIG.backdropBlur > 0 ? "on" : "off";
      const font = Fonts.stack(CONFIG.fontFamily) || this.FONTS[CONFIG.fontFamily];
      if (font) set("--skyfin-font", font);
      else root.style.removeProperty("--skyfin-font");
      [["--skyfin-font-heading", CONFIG.fontHeading], ["--skyfin-font-menu", CONFIG.fontMenu]].forEach(([name, value]) => {
        const stack = Fonts.css(value);
        if (stack) set(name, stack);
        else root.style.removeProperty(name);
      });
    },

    download(design) {
      const body = JSON.stringify({ skyfin: "design", version: 1, design: { ...this.BASE, ...this.sanitize(design) } }, null, 2);
      const link = el("a", "", { href: URL.createObjectURL(new Blob([body], { type: "application/json" })), download: "skyfin-design.json" });
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        URL.revokeObjectURL(link.href);
        link.remove();
      }, 1000);
    },

    /** Datei wählen lassen und als Design lesen; lehnt alles ab, was kein Skyfin-Design ist. */
    upload() {
      return new Promise((resolve, reject) => {
        const input = el("input", "", { type: "file", accept: ".json,application/json" });
        input.addEventListener("change", () => {
          const file = input.files && input.files[0];
          if (!file) return reject(new Error("keine Datei"));
          if (file.size > 100000) return reject(new Error("Datei zu groß"));
          file
            .text()
            .then((text) => {
              const parsed = JSON.parse(text);
              const design = this.sanitize(parsed && parsed.skyfin === "design" ? parsed.design : null);
              if (!design.themeColors) throw new Error("kein Skyfin-Design");
              resolve({ ...this.BASE, ...design });
            })
            .catch(reject);
        });
        input.click();
      });
    },
  };

  /** Farbschema "Eigene Farben": leitet aus Akzent, Hintergrund und Text alle übrigen Töne ab. */
  const CustomTheme = {
    parse(value, fallback) {
      const match = /^#?([0-9a-f]{6})$/i.exec(String(value || "").trim());
      if (!match) return fallback;
      const n = parseInt(match[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    },

    apply() {
      if (CONFIG.themeColors !== "Custom") return;
      const accent = this.parse(CONFIG.customAccentColor, [116, 27, 248]);
      const bg = this.parse(CONFIG.customBackgroundColor, [21, 18, 28]);
      const fg = this.parse(CONFIG.customTextColor, [232, 223, 240]);
      const mix = (a, b, t) => a.map((ch, i) => Math.round(ch + (b[i] - ch) * t));
      const hex = (c) => `#${c.map((ch) => ch.toString(16).padStart(2, "0")).join("")}`;
      const darkBg = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 < 0.5;
      // Helle Akzentvariante für Text und Symbole; auf hellem Hintergrund stattdessen abdunkeln.
      const light = mix(accent, darkBg ? [255, 255, 255] : [0, 0, 0], 0.4);
      const vars = {
        "--skyfin-background": hex(bg),
        "--skyfin-on-surface": hex(fg),
        "--skyfin-on-surface-variant": hex(mix(fg, bg, 0.18)),
        "--skyfin-surface-variant": hex(mix(bg, fg, 0.22)),
        "--skyfin-secondary-container": hex(mix(mix(bg, fg, 0.16), accent, 0.2)),
        "--skyfin-tertiary": hex(light),
        "--skyfin-border": `rgba(${accent.join(", ")}, 0.75)`,
        "--skyfin-border-solid": hex(accent),
        "--skyfin-bg-rgb": bg.join(", "),
        "--skyfin-fg-rgb": fg.join(", "),
        "--skyfin-accent-rgb": accent.join(", "),
      };
      const body = Object.entries(vars)
        .map(([name, value]) => `${name}: ${value};`)
        .join(" ");
      let style = document.getElementById("skyfin-custom-theme");
      if (!style) {
        style = el("style", "", { id: "skyfin-custom-theme" });
        document.head.appendChild(style);
      }
      style.textContent = `.skyfin-home[data-theme="Custom"] { ${body} }`;
    },
  };

  /**
   * Persönliche Einstellungen je Nutzer (Farben, Karten, Reihen der Startseite).
   * Liegen in den Anzeige-Einstellungen des Nutzers auf dem Server und gelten damit auf jedem Gerät.
   * Eine Kopie im Browser sorgt dafür, dass beim Start nichts umspringt.
   */
  const UserPrefs = {
    userId: "",
    data: {},

    cacheKey: (userId) => `skyfin_prefs_${userId}`,

    clean(data) {
      const out = {};
      const design = data && data.design;
      if (design && typeof design === "object") {
        const cleaned = Design.sanitize(design);
        if (cleaned.themeColors) out.design = cleaned;
      }
      const rows = data && data.rows;
      if (rows && typeof rows === "object" && ["TvApp", "Default", "Custom"].includes(rows.mode)) {
        out.rows = { mode: rows.mode, list: Array.isArray(rows.list) ? rows.list.filter((row) => row && row.type) : [] };
      }
      const nav = data && data.nav;
      if (Array.isArray(nav)) {
        const seen = new Set();
        out.nav = nav
          .filter((row) => row && typeof row.key === "string" && row.key && row.key.length <= 64 && !seen.has(row.key) && seen.add(row.key))
          .slice(0, 200)
          .map((row) => ({ key: row.key, on: row.on !== false }));
      }
      if (data && ["Side", "Top", "Bottom"].includes(data.navStyle)) out.navStyle = data.navStyle;
      if (data && StreamingHint.PLACES.some(([value]) => value === data.streamsPlace)) out.streamsPlace = data.streamsPlace;
      if (data && StreamingHint.LOOKS.some(([value]) => value === data.streamsLook)) out.streamsLook = data.streamsLook;
      if (data && typeof data.language === "string" && Lang.available().includes(data.language)) out.language = data.language;
      return out;
    },

    /** CONFIG aus Servervorgabe und den Einstellungen dieses Nutzers zusammensetzen. */
    compose(data) {
      const next = { ...SERVER_CONFIG };
      if (data.design) Object.assign(next, data.design);
      if (data.rows) {
        next.homeRowsMode = data.rows.mode;
        next.useTvAppRows = data.rows.mode === "TvApp";
        next.homeRows = JSON.stringify(data.rows.list || []);
      }
      if (data.nav) next.navItems = data.nav;
      if (data.navStyle) next.navStyle = data.navStyle;
      if (data.streamsPlace) next.streamsPlace = data.streamsPlace;
      if (data.streamsLook) next.streamsLook = data.streamsLook;
      if (data.language) next.uiLanguage = data.language === "en" ? "en-us" : data.language;
      CONFIG = next;
    },

    /** Farben und Karten sofort umstellen; die Reihen lädt die Startseite neu. */
    applyLive(data, reloadRows) {
      const titlesBefore = CONFIG.cardTitles;
      const layoutBefore = CONFIG.homeLayout;
      const qualityBefore = CONFIG.imageQuality;
      const genresBefore = CONFIG.genreCards;
      const navBefore = JSON.stringify(CONFIG.navItems || null);
      const streamsBefore = `${CONFIG.streamsPlace}|${CONFIG.streamsLook}`;
      this.compose(data);
      if (streamsBefore !== `${CONFIG.streamsPlace}|${CONFIG.streamsLook}` && Home.root && !Home.active && /^\/details/i.test(routePath())) Pages.reload();
      if (navBefore !== JSON.stringify(CONFIG.navItems || null)) Nav.renderList();
      CustomTheme.apply();
      Design.apply(Home.root);
      ThemeVars.apply();
      // Titel unter den Karten entstehen beim Zeichnen der Karte: Reihen neu aufbauen.
      const qualityChanged = qualityBefore !== CONFIG.imageQuality;
      if (titlesBefore !== CONFIG.cardTitles || layoutBefore !== CONFIG.homeLayout || qualityChanged) reloadRows = true;
      if ((layoutBefore !== CONFIG.homeLayout || qualityChanged) && Hero.slides.length) {
        Hero.shownId = "";
        Hero.go(Hero.index, false);
      }
      if (Home.kidsKey && Home.kidsKey !== Kids.key()) reloadRows = true;
      if (genresBefore !== CONFIG.genreCards) {
        reloadRows = true;
        if (!Home.active && document.querySelector(".skyfin-grid--genres")) Pages.reload();
      }
      if (Pages.kidsKey && Pages.kidsKey !== Kids.key() && !Home.active) Pages.reload();
      if (reloadRows && Home.root) {
        Home.loadedAt = 0;
        Home.refreshWanted = true;
        if (Home.active) Home.load(session()).catch(() => {});
      }
    },

    init(userId) {
      this.userId = userId;
      let cached = {};
      try {
        cached = JSON.parse(localStorage.getItem(this.cacheKey(userId)) || "{}");
      } catch (error) {
        cached = {};
      }
      this.data = this.clean(cached);
      this.applyLive(this.data, false);
    },

    url(s) {
      return `${s.server}/DisplayPreferences/skyfin${buildQuery({ userId: s.userId, client: "Skyfin" })}`;
    },

    async fetchDto(s) {
      const response = await fetch(this.url(s), { cache: "no-store", headers: { Authorization: authHeader(s), Accept: "application/json" } });
      if (!response.ok) throw new Error(`DisplayPreferences: ${response.status}`);
      return response.json();
    },

    /** Auf einem neuen Gerät kurz auf die Einstellungen vom Server warten; sonst genügt der gemerkte Stand. */
    async ready(userId) {
      if (this.userId !== userId) this.init(userId);
      if (this.asked === userId || localStorage.getItem(this.cacheKey(userId))) return;
      await Promise.race([this.sync(userId), new Promise((resolve) => setTimeout(resolve, 4000))]);
      this.asked = userId;
    },

    /** Gleichzeitige Aufrufe teilen sich eine Anfrage. */
    sync(userId) {
      if (!this.syncing || this.syncingFor !== userId) {
        this.syncingFor = userId;
        const current = (this.syncing = this.fetchStored(userId).finally(() => {
          if (this.syncing === current) this.syncing = null;
        }));
      }
      return this.syncing;
    },

    async fetchStored(userId) {
      const s = session();
      if (!s || s.userId !== userId) return;
      try {
        const dto = await this.fetchDto(s);
        const stored = this.clean(parseJson((dto.CustomPrefs || {}).settings) || {});
        if (this.userId !== userId) return;
        localStorage.setItem(this.cacheKey(userId), JSON.stringify(stored));
        if (JSON.stringify(stored) === JSON.stringify(this.data)) return;
        const rowsChanged = JSON.stringify(stored.rows || null) !== JSON.stringify(this.data.rows || null);
        this.data = stored;
        this.applyLive(stored, rowsChanged);
      } catch (error) {
        console.info("[Skyfin] Persönliche Einstellungen nicht abrufbar, nutze den letzten Stand", error);
      }
    },

    async save(data) {
      const s = session();
      if (!s) throw new Error("not logged in");
      const cleaned = this.clean(data);
      // Nur Abweichungen von der Servervorgabe merken. Was der Nutzer nicht anders eingestellt hat, folgt damit
      // weiter dem Server – sonst bliebe z. B. eine Unschärfe stehen, die der Admin längst abgeschaltet hat.
      if (cleaned.design) {
        Design.KEYS.forEach((key) => {
          if (key === "themeColors" || key.startsWith("custom")) return;
          if (cleaned.design[key] === (SERVER_CONFIG[key] ?? Design.BASE[key])) delete cleaned.design[key];
        });
      }
      const dto = await this.fetchDto(s);
      dto.CustomPrefs = { ...(dto.CustomPrefs || {}), settings: JSON.stringify(cleaned) };
      const response = await fetch(this.url(s), {
        method: "POST",
        headers: { Authorization: authHeader(s), "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      });
      if (!response.ok) throw new Error(`DisplayPreferences: ${response.status}`);
      const rowsChanged = JSON.stringify(cleaned.rows || null) !== JSON.stringify(this.data.rows || null);
      this.data = cleaned;
      this.userId = s.userId;
      localStorage.setItem(this.cacheKey(s.userId), JSON.stringify(cleaned));
      this.applyLive(cleaned, rowsChanged);
    },
  };

  /** Schriftauswahl mit Beispielen: ein Knopf zeigt die gewählte Schrift, darunter klappt die Liste auf. */
  const FontPicker = {
    SAMPLES: L({
      heading: "Zuletzt hinzugefügt",
      text: "Größe, Länge & Spaß in 120 Min.",
      menu: "Startseite · Filme · Serien",
    }),

    /** textFont liefert die aktuelle Textschrift; nur dann gibt es den Eintrag „Wie der Text“. */
    create(kind, label, current, textFont, onChange) {
      const wrap = el("div", "skyfin-prefs-field skyfin-fontpick");
      wrap.dataset.kind = kind;
      const button = el("button", "skyfin-prefs-input skyfin-fontpick-btn", { type: "button", "aria-expanded": "false" });
      const name = el("span", "skyfin-fontpick-current");
      button.append(name, icon("expand_more"));
      const list = el("div", "skyfin-fontpick-list", { role: "radiogroup", "aria-label": label });
      list.hidden = true;
      let value = current;
      const labels = () => [...(textFont ? [["Inherit", T("Wie der Text")]] : []), ...Fonts.labels(value)];
      const stackOf = (entry) => Fonts.css(entry === "Inherit" ? textFont() : entry);
      const sync = () => {
        const found = labels().find(([entry]) => entry === value);
        name.textContent = found ? found[1] : value;
        name.style.fontFamily = stackOf(value);
        button.setAttribute("aria-label", `${label}: ${name.textContent}`);
        list.querySelectorAll(".skyfin-fontpick-item").forEach((item) => {
          const on = item.dataset.value === value;
          item.classList.toggle("is-active", on);
          item.setAttribute("aria-checked", String(on));
        });
      };
      const fill = () => {
        list.replaceChildren(
          ...labels().map(([entry, text]) => {
            const item = el("button", "skyfin-fontpick-item", { type: "button", role: "radio", "data-value": entry });
            const sample = el("span", "skyfin-fontpick-sample", { text: this.SAMPLES[kind] });
            sample.style.fontFamily = stackOf(entry);
            item.append(el("span", "skyfin-fontpick-name", { text }), sample);
            item.addEventListener("click", () => {
              value = entry;
              onChange(entry);
              sync();
            });
            return item;
          })
        );
      };
      const toggle = (open) => {
        if (open) fill();
        list.hidden = !open;
        wrap.classList.toggle("is-open", open);
        button.setAttribute("aria-expanded", String(open));
        sync();
      };
      button.addEventListener("click", () => {
        const open = list.hidden;
        // Immer nur eine Liste offen.
        wrap.parentElement.querySelectorAll(".skyfin-fontpick.is-open").forEach((other) => other !== wrap && other.querySelector(".skyfin-fontpick-btn").click());
        toggle(open);
      });
      wrap.append(el("span", "", { text: label }), button, list);
      sync();
      return wrap;
    },
  };

  /** Dialog "Skyfin anpassen" im Profil-Menü. */
  /** Mitgelieferte Avatare als Profilbild. Gespeichert wird über Jellyfin selbst, das Bild gilt also in jeder App. */
  const AvatarDialog = {
    node: null,

    close() {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
    },

    async open(userId) {
      const s = session();
      if (!s || this.node) return;
      const url = (id) => `${s.server}/Skyfin/avatars/${id}.webp`;
      const backdrop = el("div", "skyfin-prefs-backdrop skyfin-avatars");
      const box = el("div", "skyfin-prefs", { role: "dialog", "aria-modal": "true", "aria-label": T("Avatar auswählen") });
      const head = el("div", "skyfin-prefs-head");
      head.append(el("h2", "", { text: T("Avatar auswählen") }), el("p", "", { text: T("Ersetzt dein jetziges Profilbild, auf allen Geräten.") }));
      const gallery = el("div", "skyfin-avatar-gallery");
      const status = el("span", "skyfin-prefs-status", { role: "status" });
      const cancel = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Abbrechen") });
      const save = el("button", "skyfin-prefs-primary", { type: "button", text: T("Übernehmen") });
      save.disabled = true;
      let chosen = "";
      const foot = el("div", "skyfin-prefs-foot");
      foot.append(status, cancel, save);
      box.append(head, gallery, foot);
      backdrop.appendChild(box);
      cancel.addEventListener("click", () => this.close());
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close());
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        this.close();
      };
      document.addEventListener("keydown", this.onKey, true);
      this.node = backdrop;
      (Home.root || document.body).appendChild(backdrop);
      cancel.focus({ preventScroll: true });

      save.addEventListener("click", async () => {
        save.disabled = true;
        status.textContent = T("Wird gespeichert …");
        try {
          await this.save(s, userId, url(chosen));
        } catch (error) {
          status.textContent = error.status === 403 ? T("Dein Konto darf das Profilbild nicht ändern.") : T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
          save.disabled = false;
          return;
        }
        // Im Gruppenraum ist er dann schon ausgewählt.
        if (userId === s.userId) localStorage.setItem("skyfin-avatar", chosen);
        // Jellyfin zeigt das Profilbild an mehreren Stellen und merkt sich das alte, auch über das Neuladen hinweg.
        await this.forget();
        location.reload();
      });

      const all = await request("GET", "Skyfin/avatars").catch(() => []);
      let group = "";
      all.forEach((id) => {
        const [of, file] = id.split("/");
        if (of !== group) gallery.appendChild(el("h3", "", { text: T((group = of)) }));
        const button = el("button", "skyfin-avatar-choice", { type: "button", "aria-pressed": "false" });
        button.append(el("img", "", { src: url(id), alt: "", loading: "lazy" }), el("span", "", { text: T(file.replace(/_/g, " ")) }));
        button.addEventListener("click", () => {
          chosen = id;
          save.disabled = false;
          gallery.querySelectorAll("button").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
        });
        gallery.appendChild(button);
      });
    },

    /** Den Zwischenspeicher der Jellyfin-Oberfläche leeren; sie füllt ihn beim nächsten Laden neu. */
    forget: () =>
      new Promise((resolve) => {
        const opening = indexedDB.open("keyval-store");
        opening.onupgradeneeded = () => opening.transaction.abort(); // gab es nicht, also auch nicht anlegen
        opening.onerror = resolve;
        opening.onsuccess = () => {
          const db = opening.result;
          if (!db.objectStoreNames.contains("keyval")) return resolve();
          const change = db.transaction("keyval", "readwrite");
          change.oncomplete = change.onabort = change.onerror = resolve;
          change.objectStore("keyval").delete("jellyfin-query-cache");
        };
        setTimeout(resolve, 1500);
      }),

    /** Jellyfin erwartet das Bild als Base64-Text mit dem Bildtyp im Kopf. */
    async save(s, userId, source) {
      const picture = await fetch(source).then((response) => response.blob());
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(picture);
      });
      const response = await fetch(`${s.server}/UserImage${buildQuery({ userId })}`, {
        method: "POST",
        headers: { Authorization: authHeader(s), "Content-Type": "image/webp" },
        body: data,
      });
      if (!response.ok) throw Object.assign(new Error(`UserImage: ${response.status}`), { status: response.status });
    },
  };

  /**
   * „Wer schaut?“: mehrere Profile unter einem Login. Jedes Profil ist ein eigenes Jellyfin-Konto, der Wechsel läuft über den
   * Server (Profiles/ProfileController.cs), der auch die PIN prüft.
   */
  const Profiles = {
    CHOSEN: "skyfin-profile",
    HINT: "skyfin-profiles-user",
    KEEP: "skyfin-profile-keep",
    AGES: [null, 0, 6, 12, 16],
    root: null,
    data: null,
    managing: false,
    forced: false,
    /** Gerade mit Passwort angemeldet: Dann muss der Inhaber seine eigene PIN nicht noch einmal wissen. */
    fresh: !/"AccessToken":"[^"]/.test(localStorage.getItem("jellyfin_credentials") || ""),

    /** Jellyfin kennt den Nutzer erst Sekunden nach dem Start. Was die Anmeldung ändert, wartet darauf. */
    async ready() {
      for (let i = 0; i < 300 && !session() && this.ahead; i++) await new Promise((done) => setTimeout(done, 50));
      return session();
    },

    async call(method, path, body) {
      const s = session() || (await this.ready());
      if (!s) throw new Error("not logged in");
      const response = await fetch(`${s.server}/Skyfin/profiles${path}`, {
        method,
        cache: "no-store",
        headers: { Authorization: authHeader(s), Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`profiles: ${response.status}`), { status: response.status, reason: answer.reason, minutes: answer.minutes });
      return answer;
    },

    /** Schon gewählt: in diesem Fenster oder in der Fernseher-App, die diese Seite geöffnet hat. */
    chosen(userId) {
      if (sessionStorage.getItem(this.CHOSEN) === userId) return true;
      try {
        if (!window.SkyfinApp || typeof window.SkyfinApp.profile !== "function" || window.SkyfinApp.profile() !== userId) return false;
      } catch {
        return false;
      }
      sessionStorage.setItem(this.CHOSEN, userId);
      return true;
    },

    /** Fenster desselben Browsers sagen einander, wer gewählt ist. */
    channel: null,
    listen() {
      if (this.channel || typeof BroadcastChannel !== "function") return;
      this.channel = new BroadcastChannel("skyfin-profile");
      this.channel.addEventListener("message", (event) => {
        const { ask, chosen } = event.data || {};
        if (ask && sessionStorage.getItem(this.CHOSEN) === ask) this.channel.postMessage({ chosen: ask });
        if (chosen && this.hoping === chosen) this.found();
      });
    },

    /** Ein neues Fenster übernimmt die Wahl aus einem offenen, statt noch einmal zu fragen. */
    inherit(userId) {
      this.listen();
      if (!this.channel || this.fresh) return Promise.resolve(false);
      return new Promise((done) => {
        const end = (yes) => {
          this.hoping = "";
          done(yes);
        };
        this.hoping = userId;
        this.found = () => end(true);
        setTimeout(() => end(false), 250);
        this.channel.postMessage({ ask: userId });
      });
    },

    /** In der Verwaltung schaut niemand: Dort wird nur gefragt, wenn das eigene Profil eine PIN hat. */
    needless(data) {
      if (!/^\/(dashboard|metadata|configurationpage|plugins)/i.test(routePath())) return false;
      const own = data.profiles.find((profile) => profile.id === data.current);
      return Boolean(own && !own.pin);
    },

    /** Noch bevor Jellyfin bereit ist: Wer mehrere Profile hat, soll nicht erst die Startseite des letzten sehen. */
    early(userId) {
      if (CONFIG.profiles) this.listen();
      if (!CONFIG.profiles || !userId || this.fresh || /^\/(video|login)/i.test(routePath())) return;
      if (localStorage.getItem(this.HINT) !== userId || this.chosen(userId)) return;
      this.mount(true);
      this.wait();
      this.inherit(userId).then((yes) => yes && this.root && this.forced && this.enter(userId));
      setTimeout(() => this.root && !this.data && this.close(), 12000);
      this.lookAhead(userId);
    },

    /** Für wen die Auswahl schon steht, bevor Jellyfin fertig geladen ist. */
    ahead: "",

    /** Die Profile mit der gespeicherten Anmeldung holen und schon zeigen. Klappt das nicht, fragt ask() wie gewohnt. */
    async lookAhead(userId) {
      try {
        const token = (storedServer() || {}).AccessToken;
        if (!token) return;
        const response = await fetch(`${SCRIPT_BASE}profiles`, { cache: "no-store", headers: { Authorization: `MediaBrowser Token="${token}"`, Accept: "application/json" } });
        const data = response.ok ? await response.json() : null;
        if (!data || data.current !== userId || !(data.profiles.length > 1) || !this.root || this.data || session()) return;
        this.ahead = userId;
        this.data = data;
        if (this.needless(data)) this.close();
        else this.choose();
      } catch {}
    },

    /** Nach dem Anmelden bleibt der Ladebildschirm stehen, bis feststeht, ob es Profile gibt. */
    held: false,
    signedOut: false,
    busy: null,

    async guard() {
      if (!CONFIG.profiles || this.held) return;
      this.held = true;
      this.fresh = true;
      sessionStorage.removeItem(this.CHOSEN); // wer sich neu anmeldet, wird immer gefragt
      const giveUp = setTimeout(() => this.release(), 8000);
      while (this.held && !session()) await new Promise((done) => setTimeout(done, 30));
      if (this.held) {
        watchUser(); // sonst erst beim nächsten Durchgang nach bis zu 1,5 s
        const s = session();
        if (!this.busy && !this.root && s) this.check(s.userId);
        await this.busy;
      }
      clearTimeout(giveUp);
      this.release();
    },

    release() {
      if (!this.held) return;
      this.held = false;
      veil();
    },

    check(userId) {
      const run = this.ask(userId).finally(() => {
        if (this.busy === run) this.busy = null;
      });
      this.busy = run;
      return run;
    },

    async ask(userId) {
      // Siehe switchTo: Nach dem Neuladen gilt wieder, was der Nutzer bei „Angemeldet bleiben“ gewählt hat.
      if (sessionStorage.getItem(this.KEEP)) {
        sessionStorage.removeItem(this.KEEP);
        localStorage.setItem("enableAutoLogin", "false");
      }
      const shown = this.ahead === userId && Boolean(this.data) && CONFIG.profiles;
      this.ahead = "";
      if (shown) {
        localStorage.setItem(this.HINT, userId);
        return;
      }
      this.data = null;
      if (!CONFIG.profiles) return;
      try {
        this.data = await this.call("GET", "");
      } catch {
        if (this.forced) this.close();
        return;
      }
      if (this.data.profiles.length < 2) {
        localStorage.removeItem(this.HINT);
        if (this.forced) this.close();
        return;
      }
      localStorage.setItem(this.HINT, userId);
      if (this.chosen(userId) || /^\/video/i.test(routePath())) return;
      if (this.needless(this.data)) {
        if (this.forced) this.close();
        return;
      }
      if (!this.root && (await this.inherit(userId))) return void sessionStorage.setItem(this.CHOSEN, userId);
      this.mount(true);
      this.choose();
    },

    async open() {
      // Vom Sperrbildschirm aus kann der Klick kommen, bevor Jellyfin bereit ist.
      for (let i = 0; i < 50 && !session(); i++) await new Promise((done) => setTimeout(done, 100));
      try {
        this.data = await this.call("GET", "");
      } catch (error) {
        console.warn("[Skyfin] Profile nicht erreichbar", error);
        return;
      }
      this.mount(false);
      this.choose();
    },

    mount(forced) {
      this.forced = forced;
      this.managing = false;
      this.unlocked = false;
      if (this.root) return;
      this.root = el("div", "skyfin-who", { role: "dialog", "aria-modal": "true", "aria-label": T("Wer schaut?") });
      // Tastenkürzel der Seite dahinter bleiben stumm, der Fokus bleibt in der Auswahl.
      this.onKey = (e) => {
        const inside = this.root.contains(e.target);
        if (e.key === "Escape") {
          if (this.back) this.back();
          else if (!this.forced) this.close();
        } else if (e.key === "Tab" || !inside) {
          const all = [...this.root.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
          const at = all.indexOf(document.activeElement);
          const next = e.key === "Tab" ? all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length] : all[0];
          if (next) next.focus();
          e.preventDefault();
        } else if (/^Arrow(Left|Right)$/.test(e.key) && e.target.matches(".skyfin-who-tile")) {
          const tiles = [...this.root.querySelectorAll(".skyfin-who-tile")];
          const next = tiles[tiles.indexOf(e.target) + (e.key === "ArrowLeft" ? -1 : 1)];
          if (next) next.focus();
        }
        e.stopPropagation();
      };
      window.addEventListener("keydown", this.onKey, true);
      document.body.appendChild(this.root);
      document.documentElement.classList.add("skyfin-who-open");
      veil();
    },

    close() {
      if (!this.root) return;
      window.removeEventListener("keydown", this.onKey, true);
      this.root.remove();
      this.root = null;
      this.back = null;
      if (!ScreenLock.root) document.documentElement.classList.remove("skyfin-who-open");
      else ScreenLock.root.querySelector("button").focus();
      veil(); // die Seite dahinter ist vielleicht noch nicht fertig
    },

    image(profile) {
      const s = session() || (this.ahead && { server: SCRIPT_BASE.replace(/\/Skyfin\/$/i, "") });
      const face = el("span", "skyfin-who-face");
      const letter = () => face.prepend(el("b", "", { text: (profile.name || "?").slice(0, 1).toUpperCase() }));
      if (profile.image && s) {
        const img = el("img", "", { src: `${s.server}/Users/${profile.id}/Images/Primary?tag=${profile.image}&maxHeight=320`, alt: "" });
        img.addEventListener("error", () => {
          img.remove();
          letter();
        });
        face.appendChild(img);
      } else {
        letter();
      }
      return face;
    },

    button(text, run, look = "skyfin-prefs-ghost") {
      const node = el("button", look, { type: "button", text });
      node.addEventListener("click", run);
      return node;
    },

    choose() {
      if (!this.root) return;
      this.back = null;
      const { profiles, current, manage, max } = this.data;
      const later = (run) => async () => {
        if (!session()) {
          this.wait();
          if (!(await this.ready())) return this.choose();
        }
        if (this.root) run();
      };
      const list = el("div", "skyfin-who-list");
      profiles.forEach((profile) => {
        const tile = el("button", "skyfin-who-tile", { type: "button" });
        const face = this.image(profile);
        if (this.managing) face.appendChild(icon("edit"));
        const name = el("span", "skyfin-who-name", { text: profile.name });
        if (profile.pin) name.appendChild(icon("lock"));
        tile.append(face, name);
        if (profile.age != null) tile.appendChild(el("span", "skyfin-who-age", { text: this.ageText(profile.age) }));
        if (profile.screen) tile.appendChild(el("span", "skyfin-who-age skyfin-who-screen", { text: ScreenLock.short(profile.screen) }));
        if (profile.id === current) tile.classList.add("is-current");
        tile.addEventListener("click", () => (this.managing ? this.edit(profile) : this.pick(profile)));
        list.appendChild(tile);
      });
      if (manage && profiles.length < max) {
        const tile = el("button", "skyfin-who-tile is-add", { type: "button" });
        const face = el("span", "skyfin-who-face");
        face.appendChild(icon("add"));
        tile.append(face, el("span", "skyfin-who-name", { text: T("Profil hinzufügen") }));
        tile.addEventListener("click", later(() => this.unlock(() => this.edit(null))));
        list.appendChild(tile);
      }
      const manageMode = (on) => {
        this.managing = on;
        this.choose();
      };
      const foot = el("div", "skyfin-who-foot");
      if (manage && this.managing) foot.appendChild(this.button(T("Fertig"), () => manageMode(false)));
      else if (manage) foot.appendChild(this.button(T("Profile verwalten"), later(() => this.unlock(() => manageMode(true)))));
      if (!this.managing && !Remote.tv) foot.appendChild(this.button(T("Fernseher verbinden"), later(() => this.tv())));
      if (this.forced) foot.appendChild(this.button(T("Abmelden"), later(() => this.logout())));
      else foot.appendChild(this.button(T("Schließen"), () => this.close()));
      this.root.replaceChildren(el("h1", "", { text: this.managing ? T("Profile verwalten") : T("Wer schaut?") }), list, foot);
      (list.querySelector(".is-current") || list.firstElementChild).focus({ preventScroll: true });
    },

    logout() {
      this.close();
      Nav.logout();
    },

    /** Verwalten darf der Inhaber. Hat er eine PIN, wird sie einmal je Öffnen verlangt. */
    unlock(then) {
      const own = this.data.profiles.find((profile) => profile.id === this.data.current);
      if (!own || !own.pin || this.fresh || this.unlocked) return then();
      this.askPin(own, () => {
        this.unlocked = true;
        then();
      });
    },

    async pick(profile) {
      if (profile.id === this.data.current && (!profile.pin || this.fresh || this.unlocked || !this.forced)) return this.enter(profile.id);
      if (profile.pin) return this.askPin(profile, (answer) => (answer.same ? this.enter(profile.id) : this.switchTo(answer)));
      this.wait();
      let answer;
      try {
        answer = await this.call("POST", `/${profile.id}/switch`, {});
      } catch (error) {
        this.choose();
        this.root.appendChild(el("p", "skyfin-who-error", { role: "alert", text: this.explain(error) }));
        return;
      }
      this.switchTo(answer);
    },

    enter(userId) {
      sessionStorage.setItem(this.CHOSEN, userId);
      this.close();
    },

    wait() {
      this.root.replaceChildren(el("i", "skyfin-who-spinner", { role: "status", "aria-label": T("Wird geladen …") }));
    },

    askPin(profile, done) {
      this.back = () => this.choose();
      const form = el("form", "skyfin-who-pin");
      const input = el("input", "", { type: "password", inputmode: "numeric", autocomplete: "off", maxlength: "4", "aria-label": "PIN" });
      const status = el("p", "skyfin-who-error", { role: "alert" });
      const foot = el("div", "skyfin-who-foot");
      foot.appendChild(this.button(T("Zurück"), () => this.choose()));
      if (profile.id === this.data.current) foot.appendChild(this.button(T("PIN vergessen? Mit Passwort anmelden"), async () => (await this.ready(), this.logout())));
      input.addEventListener("input", async () => {
        input.value = input.value.replace(/\D/g, "");
        if (input.value.length !== 4) return;
        input.disabled = true;
        status.textContent = "";
        let answer;
        try {
          answer = await this.call("POST", `/${profile.id}/switch`, { pin: input.value });
        } catch (error) {
          status.textContent = this.explain(error);
          input.disabled = false;
          input.value = "";
          if (!Remote.tv) input.focus();
          return;
        }
        done(answer);
      });
      form.addEventListener("submit", (e) => e.preventDefault());
      form.append(this.image(profile), el("h2", "", { text: T("PIN für {0}").replace("{0}", profile.name) }), input, status, foot);
      const pad = Remote.tv ? Remote.pinPad(input) : null;
      if (pad) {
        input.readOnly = true;
        input.tabIndex = -1;
        status.after(pad); // die Meldung bleibt so immer im Bild
      }
      this.root.replaceChildren(form);
      (pad ? pad.firstElementChild : input).focus();
    },

    /** Fernseher-Apps zeigen Skyfin nicht. Dort führt Jellyfins Quick Connect ins Profil: Code ablesen, hier eintippen. */
    tv() {
      this.back = () => this.choose();
      const list = el("div", "skyfin-who-list");
      this.data.profiles.forEach((profile) => {
        const tile = el("button", "skyfin-who-tile", { type: "button" });
        const name = el("span", "skyfin-who-name", { text: profile.name });
        if (profile.pin) name.appendChild(icon("lock"));
        tile.append(this.image(profile), name);
        tile.addEventListener("click", () => this.tvCode(profile));
        list.appendChild(tile);
      });
      const foot = el("div", "skyfin-who-foot");
      const back = foot.appendChild(this.button(T("Zurück"), () => this.choose()));
      if (!this.data.tv) {
        this.root.replaceChildren(el("h1", "", { text: T("Fernseher verbinden") }), el("p", "skyfin-who-note", { text: this.explain({ reason: "off" }) }), foot);
        return back.focus();
      }
      this.root.replaceChildren(
        el("h1", "", { text: T("Fernseher verbinden") }),
        el("p", "skyfin-who-note", { text: T("Welches Profil soll am Fernseher angemeldet werden?") }),
        list,
        foot
      );
      list.firstElementChild.focus({ preventScroll: true });
    },

    tvCode(profile) {
      this.back = () => this.tv();
      const form = el("form", "skyfin-who-pin skyfin-who-tv");
      const digits = (label, length, type) => {
        const input = el("input", "", { type, inputmode: "numeric", autocomplete: "off", "aria-label": label });
        input.addEventListener("input", () => (input.value = input.value.replace(/\D/g, "").slice(0, length)));
        return input;
      };
      const code = digits(T("Code vom Fernseher"), 6, "text");
      const pin = profile.pin ? digits(T("PIN für {0}").replace("{0}", profile.name), 4, "password") : null;
      const steps = el("ol", "skyfin-who-steps");
      [T("Öffne die Jellyfin-App am Fernseher und wähle bei der Anmeldung „Quick Connect“."), T("Tippe den Code, den der Fernseher zeigt, hier ein.")].forEach((text) => steps.appendChild(el("li", "", { text })));
      const status = el("p", "skyfin-who-error", { role: "alert" });
      const send = el("button", "skyfin-prefs-primary", { type: "submit", text: T("Verbinden") });
      const foot = el("div", "skyfin-who-foot");
      foot.append(this.button(T("Zurück"), () => this.tv()), send);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (send.disabled) return;
        if (code.value.length !== 6) {
          status.textContent = T("Der Code hat 6 Ziffern.");
          return code.focus();
        }
        if (pin && pin.value.length !== 4) {
          status.textContent = T("Die PIN braucht 4 Ziffern.");
          return pin.focus();
        }
        send.disabled = true;
        status.textContent = "";
        try {
          await this.call("POST", `/${profile.id}/tv`, { code: code.value, pin: pin ? pin.value : undefined });
        } catch (error) {
          if (!form.isConnected) return;
          status.textContent = this.explain(error);
          send.disabled = false;
          const wrong = pin && error.reason === "pin" ? pin : code;
          wrong.value = "";
          return wrong.focus();
        }
        if (form.isConnected) this.tvDone(profile);
      });
      form.append(this.image(profile), el("h2", "", { text: T("{0} am Fernseher anmelden").replace("{0}", profile.name) }), steps, code);
      if (pin) form.append(el("p", "", { text: T("PIN für {0}").replace("{0}", profile.name) }), pin);
      if (pin) form.appendChild(el("p", "skyfin-who-note", { text: T("Die App am Fernseher merkt sich die Anmeldung und fragt dort nicht nach der PIN.") }));
      form.append(status, foot);
      this.root.replaceChildren(form);
      code.focus();
    },

    tvDone(profile) {
      this.back = () => this.choose();
      const box = el("div", "skyfin-who-pin");
      const foot = el("div", "skyfin-who-foot");
      const done = this.button(T("Fertig"), () => this.choose(), "skyfin-prefs-primary");
      foot.append(this.button(T("Weiteres Profil verbinden"), () => this.tv()), done);
      box.append(
        this.image(profile),
        el("h2", "", { text: T("Fernseher verbunden"), role: "status" }),
        el("p", "skyfin-who-note", { text: T("Der Fernseher meldet sich gleich als {0} an. Verbinde jedes Profil einmal, dann wählst du es dort in der Nutzerauswahl der App.").replace("{0}", profile.name) }),
        foot
      );
      this.root.replaceChildren(box);
      done.focus();
    },

    explain(error) {
      if (error.reason === "code") return T("Diesen Code gibt es nicht oder er ist abgelaufen. Lass dir am Fernseher einen neuen zeigen.");
      if (error.reason === "off") return T("Quick Connect ist auf dem Server ausgeschaltet. Ein Administrator kann es in Jellyfin unter Dashboard → Allgemein einschalten.");
      if (error.reason === "pin") return T("Die PIN stimmt nicht.");
      if (error.reason === "locked") return T("Zu viele Versuche. Bitte warte {0} Min.").replace("{0}", error.minutes);
      if (error.reason === "name") return T("Diesen Namen gibt es schon.");
      if (error.reason === "full") return T("Mehr Profile gehen nicht.");
      return T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
    },

    /** Trägt die neue Anmeldung dort ein, wo Jellyfin sie beim Laden sucht, und lädt neu. */
    async switchTo(answer) {
      this.wait();
      const s = session();
      const data = JSON.parse(localStorage.getItem("jellyfin_credentials") || "{}");
      const server = (data.Servers || []).find((entry) => entry.Id === s.serverId) || (data.Servers || [])[0];
      if (!server) return this.logout();
      server.UserId = answer.userId;
      server.AccessToken = answer.token;
      server.DateLastAccessed = Date.now();
      localStorage.setItem("jellyfin_credentials", JSON.stringify(data));
      // Ohne „Angemeldet bleiben“ verwirft Jellyfin die Anmeldung beim Laden: für dieses eine Mal behalten, siehe check.
      if (localStorage.getItem("enableAutoLogin") === "false") {
        sessionStorage.setItem(this.KEEP, "1");
        localStorage.setItem("enableAutoLogin", "true");
      }
      sessionStorage.setItem(this.CHOSEN, answer.userId);
      localStorage.setItem(this.HINT, answer.userId);
      sessionStorage.removeItem(BackNav.KEY);
      await AvatarDialog.forget();
      history.replaceState(null, "", "#/home");
      location.reload();
    },

    ageText: (age) => (age == null ? T("Alles") : age === 0 ? T("FSK 0") : T("bis FSK {0}").replace("{0}", age)),

    edit(profile) {
      const adding = !profile;
      const owner = !adding && profile.owner;
      const s = session();
      this.back = () => this.choose();
      const form = el("form", "skyfin-prefs skyfin-who-edit");
      const head = el("div", "skyfin-prefs-head");
      head.appendChild(el("h2", "", { text: adding ? T("Profil hinzufügen") : T("Profil bearbeiten") }));
      const field = (label, node, hint) => {
        const box = el("div", "skyfin-prefs-field");
        box.append(el("span", "", { text: label }), node);
        if (hint) box.appendChild(el("small", "", { text: hint }));
        return box;
      };
      const pinInput = (label) => {
        const input = el("input", "skyfin-prefs-input skyfin-who-digits", { type: "password", inputmode: "numeric", maxlength: "4", autocomplete: "new-password", "aria-label": label });
        input.addEventListener("input", () => (input.value = input.value.replace(/\D/g, "")));
        return input;
      };
      const name = el("input", "skyfin-prefs-input", { type: "text", maxlength: "24", autocomplete: "off", "aria-label": T("Name") });
      name.value = adding ? "" : profile.name;
      const fields = [field(T("Name"), name)];

      let age = adding ? null : profile.age;
      if (!owner) {
        const ages = el("div", "skyfin-who-ages");
        this.AGES.forEach((value) => {
          const choice = this.button(this.ageText(value), () => {
            age = value;
            [...ages.children].forEach((other) => other.setAttribute("aria-pressed", String(other === choice)));
          });
          choice.setAttribute("aria-pressed", String(value === age));
          ages.appendChild(choice);
        });
        fields.push(field(T("Was darf das Profil sehen?"), ages, T("Mit Altersgrenze sperrt der Server alles darüber und alles ohne Altersfreigabe, auch in anderen Apps.")));
      }

      const screen = (!adding && profile.screen) || {};
      const choice = (label, options, value) => {
        const node = el("select", "skyfin-prefs-input", { "aria-label": label });
        options.forEach(([key, text]) => node.appendChild(el("option", "", { value: key, text })));
        node.value = value == null ? "" : String(value);
        return node;
      };
      const hour = (h) => T("{0} Uhr").replace("{0}", h);
      const minutes = choice(T("Minuten am Tag"), [["", T("Unbegrenzt")], ...[30, 45, 60, 90, 120, 180, 240].map((m) => [m, ScreenLock.duration(m * 60)])], screen.minutes);
      const from = choice(T("Ab"), [["", T("Jederzeit")], ...Array.from({ length: 24 }, (_, h) => [h, T("ab {0}").replace("{0}", hour(h))])], screen.from);
      const until = choice(T("Bis"), Array.from({ length: 24 }, (_, h) => [h + 1, T("bis {0}").replace("{0}", hour(h + 1))]), screen.until ?? 20);
      const hours = el("div", "skyfin-who-hours");
      hours.append(from, until);
      const showUntil = () => (until.hidden = !from.value);
      from.addEventListener("change", showUntil);
      showUntil();
      if (!owner) {
        const box = field(
          T("Bildschirmzeit"),
          minutes,
          T("Zählt in jeder App, auch am Fernseher; Pausen zählen nicht. Fünf Minuten vor Schluss kommt ein Hinweis, dann hält die Wiedergabe an.")
        );
        box.append(el("span", "", { text: T("Erlaubte Uhrzeit") }), hours, el("small", "", { text: T("Es gilt die Uhrzeit des Servers, gerade {0} Uhr.").replace("{0}", this.data.clock) }));
        if (screen.minutes != null) {
          const today = el("small", "skyfin-who-today", { role: "status" });
          const show = (now) => (today.textContent = T("Heute geschaut: {0}").replace("{0}", ScreenLock.duration(now.used)) + (now.bonus ? ` · ${T("{0} geschenkt").replace("{0}", ScreenLock.duration(now.bonus * 60))}` : "") + (now.blocked ? ` · ${T("gerade gesperrt")}` : ""));
          show(screen);
          const more = this.button(T("Heute 15 Minuten mehr"), async () => {
            more.disabled = true;
            try {
              this.data = await this.call("POST", `/${profile.id}/bonus`, { minutes: 15 });
              show(this.data.profiles.find((one) => one.id === profile.id).screen);
            } catch (error) {
              today.textContent = this.explain(error);
            }
            more.disabled = false;
          });
          box.append(today, more);
        }
        fields.push(box);
      }

      const mine = this.data.profiles.find((other) => other.owner);
      /** Die PIN des Inhabers ist freiwillig. Solange keine da ist, steht darunter, was das bedeutet. */
      const pinWarning = (box, missing) => {
        const note = el("small", "skyfin-who-warning", { role: "status" });
        const text = mine && mine.admin ? T("Ohne PIN kommt jeder, der ein Profil benutzt, auch Kinder, in dein Konto und damit in die Verwaltung des Servers.") : T("Ohne PIN kommt jeder, der ein Profil benutzt, auch Kinder, in dein Profil.");
        const show = () => {
          note.replaceChildren(...(missing() ? [icon("warning"), el("span", "", { text })] : []));
        };
        box.append(note);
        box.addEventListener("input", show);
        box.addEventListener("click", show);
        show();
      };

      const pin = pinInput("PIN");
      let removePin = false;
      const pinBox = field(
        !adding && profile.pin ? T("Neue PIN (leer lassen = bleibt)") : T("PIN, 4 Ziffern (freiwillig)"),
        pin
      );
      if (!adding && profile.pin) {
        const remove = this.button(T("PIN entfernen"), () => {
          removePin = !removePin;
          pin.value = "";
          pin.disabled = removePin;
          remove.setAttribute("aria-pressed", String(removePin));
        });
        remove.setAttribute("aria-pressed", "false");
        pinBox.appendChild(remove);
      }
      if (owner) pinWarning(pinBox, () => !pin.value && (removePin || !profile.pin));
      fields.push(pinBox);

      const ownerPin = pinInput(T("PIN für dein Profil"));
      if (adding && mine && !mine.pin) {
        const box = field(T("PIN für dein eigenes Profil ({0}), freiwillig").replace("{0}", mine.name), ownerPin);
        pinWarning(box, () => !ownerPin.value);
        fields.push(box);
      }

      let avatar = null;
      const gallery = el("div", "skyfin-avatar-gallery");
      const status = el("span", "skyfin-prefs-status", { role: "alert" });
      const foot = el("div", "skyfin-prefs-foot");
      if (!adding && !owner) foot.appendChild(this.button(T("Profil löschen"), () => this.confirmDelete(profile), "skyfin-prefs-ghost skyfin-who-delete"));
      const save = el("button", "skyfin-prefs-primary", { type: "submit", text: adding ? T("Anlegen") : T("Speichern") });
      foot.append(status, this.button(T("Abbrechen"), () => this.choose()), save);

      const problem = () => {
        if (!name.value.trim()) return T("Bitte gib einen Namen ein.");
        if ([pin, ownerPin].some((input) => input.value && input.value.length !== 4)) return T("Die PIN braucht 4 Ziffern.");
        if (from.value && from.value === until.value) return T("Von und bis dürfen nicht gleich sein.");
        return "";
      };
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (save.disabled || (status.textContent = problem())) return;
        save.disabled = true;
        status.textContent = T("Wird gespeichert …");
        try {
          this.data = await this.call("POST", adding ? "" : `/${profile.id}`, {
            name: name.value.trim(),
            age,
            avatar,
            pin: removePin ? "" : pin.value || null,
            ownerPin: ownerPin.value || null,
            screenMinutes: !owner && minutes.value ? Number(minutes.value) : null,
            screenFrom: !owner && from.value ? Number(from.value) : null,
            screenUntil: !owner && from.value ? Number(until.value) : null,
          });
        } catch (error) {
          status.textContent = this.explain(error);
          save.disabled = false;
          return;
        }
        localStorage.setItem(this.HINT, this.data.current);
        this.unlocked = true; // die PIN hat er gerade selbst vergeben
        this.choose();
      });
      form.append(head, ...fields, field(T("Avatar"), gallery), foot);
      this.root.replaceChildren(form);
      name.focus({ preventScroll: true });

      request("GET", "Skyfin/avatars").catch(() => []).then((all) =>
        all.forEach((id) => {
          const choice = this.button("", () => {
            avatar = id;
            gallery.querySelectorAll("button").forEach((other) => other.setAttribute("aria-pressed", String(other === choice)));
          }, "skyfin-avatar-choice");
          choice.setAttribute("aria-pressed", "false");
          choice.setAttribute("aria-label", T(id.split("/")[1].replace(/_/g, " ")));
          choice.appendChild(el("img", "", { src: `${s.server}/Skyfin/avatars/${id}.webp`, alt: "", loading: "lazy" }));
          gallery.appendChild(choice);
        })
      );
    },

    confirmDelete(profile) {
      this.back = () => this.edit(profile);
      const box = el("div", "skyfin-who-pin");
      const foot = el("div", "skyfin-who-foot");
      const status = el("p", "skyfin-who-error", { role: "alert" });
      const cancel = this.button(T("Abbrechen"), () => this.edit(profile));
      const remove = this.button(T("Endgültig löschen"), async () => {
        remove.disabled = true;
        try {
          this.data = await this.call("DELETE", `/${profile.id}`);
        } catch (error) {
          status.textContent = this.explain(error);
          remove.disabled = false;
          return;
        }
        this.managing = this.data.profiles.length > 1;
        this.choose();
      }, "skyfin-prefs-primary skyfin-who-delete");
      foot.append(cancel, remove);
      box.append(
        this.image(profile),
        el("h2", "", { text: T("Profil „{0}“ löschen?").replace("{0}", profile.name) }),
        el("p", "", { text: T("Das Konto mit „Weiterschauen“, Favoriten und Verlauf wird gelöscht. Das lässt sich nicht rückgängig machen.") }),
        status,
        foot
      );
      this.root.replaceChildren(box);
      cancel.focus();
    },
  };

  /**
   * Bildschirmzeit aus Sicht des Kindes: Restzeit beim Start, und ist sie um, ein freundlicher Bildschirm statt der Startseite.
   * Durchgesetzt wird sie vom Server, der auch in anderen Apps die Wiedergabe anhält; das hier ist nur die Anzeige.
   */
  const ScreenLock = {
    root: null,
    timer: 0,
    HINT: "skyfin-screen-user",
    limited: false,
    /** Solange die erste Antwort des Servers fehlt, bleibt der Ladebildschirm stehen: Erst prüfen, dann zeigen. */
    held: false,
    first: null,

    /** Läuft gleich beim Laden des Skripts, mit der gespeicherten Anmeldung: Auf Jellyfin zu warten dauert zu lange. */
    early() {
      const path = routePath();
      const userId = storedUserId();
      if (!userId || /^\/(video|login)/i.test(path)) return;
      let token = "";
      let hint = "";
      try {
        const servers = JSON.parse(localStorage.getItem("jellyfin_credentials") || "{}").Servers || [];
        token = (servers.find((server) => server && server.UserId === userId && server.AccessToken) || {}).AccessToken;
        hint = localStorage.getItem(this.HINT);
      } catch {}
      if (!token) return;
      // Auf der Startseite steht der Ladebildschirm ohnehin; anderswo nur für Profile mit Bildschirmzeit.
      this.held = /^\/(|home|home\.html)$/i.test(path) || hint === userId;
      const abort = new AbortController();
      setTimeout(() => abort.abort(), 5000);
      this.first = fetch(`${SCRIPT_BASE}profiles/screen`, {
        cache: "no-store",
        signal: abort.signal,
        headers: { Authorization: `MediaBrowser Token="${token}"`, Accept: "application/json" },
      })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      setTimeout(() => this.release(), 8000);
    },

    /** Sobald Texte und Stile da sind: sperren, falls nötig, und erst dann den Ladebildschirm freigeben. */
    async settle(sheet) {
      if (!this.first) return;
      const [state] = await Promise.all([
        this.first,
        !this.held || !sheet || sheet.sheet ? null : new Promise((done) => ["load", "error"].forEach((name) => sheet.addEventListener(name, done, { once: true }))),
      ]);
      if (state && CONFIG.profiles) {
        this.remember(state.limited, storedUserId());
        if (state.limited && state.blocked && !/^\/(video|login)/i.test(routePath())) this.lock(state);
      }
      this.release();
    },

    release() {
      if (!this.held) return;
      this.held = false;
      veil();
    },

    remember(limited, userId) {
      this.limited = limited;
      try {
        if (limited) localStorage.setItem(this.HINT, userId);
        else if (localStorage.getItem(this.HINT) === userId) localStorage.removeItem(this.HINT);
      } catch {}
    },

    duration(seconds) {
      const minutes = Math.max(0, Math.round(seconds / 60));
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      if (!h) return T("{0} Min.").replace("{0}", m);
      return m ? T("{0} Std. {1} Min.").replace("{0}", h).replace("{1}", m) : T("{0} Std.").replace("{0}", h);
    },

    /** Für die Kachel in „Wer schaut?“. */
    short(screen) {
      if (screen.blocked) return T("Fernsehpause");
      return screen.left == null ? T("Zeitplan") : T("noch {0}").replace("{0}", this.duration(screen.left));
    },

    async check(start) {
      clearTimeout(this.timer);
      if (!CONFIG.profiles) return;
      let state;
      try {
        state = await Profiles.call("GET", "/screen");
      } catch {
        return;
      }
      const s = session();
      if (s) this.remember(state.limited, s.userId);
      if (!state.limited) return this.unlock();
      // Bis kurz nach der nächsten Grenze warten, höchstens eine Minute.
      this.timer = setTimeout(() => this.check(false), state.blocked || state.left == null ? 60000 : Math.min(60000, state.left * 1000 + 2000));
      if (state.blocked) return this.lock(state);
      this.unlock();
      if (start && state.left != null) Toast.show(T("Heute noch {0} Fernsehzeit").replace("{0}", this.duration(state.left)), "schedule", 6000);
    },

    lock(state) {
      const key = `${state.reason}-${state.from}`;
      if (this.root && this.root.dataset.state === key) return; // nichts Neues: Knöpfe und Fokus bleiben
      const hours = state.reason === "hours";
      const text = hours
        ? T("Ab {0} Uhr geht es weiter.").replace("{0}", state.from)
        : T("Morgen geht es weiter.");
      const root = this.root || el("div", "skyfin-who skyfin-screen-lock", { role: "dialog", "aria-modal": "true" });
      const foot = el("div", "skyfin-who-foot");
      // Der Sperrbildschirm bleibt darunter liegen: Wer die Auswahl schließt, ist wieder hier.
      foot.append(Profiles.button(T("Profil wechseln"), () => Profiles.open()), Profiles.button(T("Abmelden"), () => {
        this.unlock();
        Nav.logout();
      }));
      const art = el("span", "skyfin-screen-moon", { "aria-hidden": "true" });
      art.appendChild(icon(hours ? "schedule" : "bedtime"));
      root.replaceChildren(art, el("h1", "", { text: hours ? T("Jetzt ist keine Fernsehzeit") : T("Für heute ist Schluss") }), el("p", "", { text }), foot);
      root.setAttribute("aria-label", root.querySelector("h1").textContent);
      root.dataset.state = key;
      if (!this.root) {
        this.root = root;
        document.body.appendChild(root);
        document.documentElement.classList.add("skyfin-who-open");
        // Was dahinter liegt, bleibt stumm.
        this.onKey = (e) => {
          if (Profiles.root) return;
          if (!root.contains(e.target) || e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            root.querySelector("button").focus();
          }
        };
        window.addEventListener("keydown", this.onKey, true);
        HeroTrailer.stop();
        MediathekPlayer.close();
        Mediathek.close();
      }
      if (!Profiles.root) root.querySelector("button").focus({ preventScroll: true });
      veil();
    },

    unlock() {
      if (!this.root) return;
      window.removeEventListener("keydown", this.onKey, true);
      this.root.remove();
      this.root = null;
      if (!Profiles.root) document.documentElement.classList.remove("skyfin-who-open");
      veil();
    },
  };

  const PrefsDialog = {
    node: null,
    THEMES: L([
      ["Purple", "Lila"],
      ["Blue", "Blau"],
      ["Green", "Grün"],
      ["Orange", "Orange"],
      ["BoldBlue", "Kräftiges Blau"],
      ["OledBlack", "OLED-Schwarz"],
      ["Red", "Rot"],
      ["Brown", "Braun"],
      ["Light", "Hell"],
      ["Custom", "Eigene Farben …"],
    ]),
    ROW_TYPES: L([
      ["ContinueWatchingCombined", "Weiterschauen & Als nächstes (kombiniert)", false],
      ["ContinueWatching", "Weiterschauen", false],
      ["NextUp", "Als nächstes", false],
      ["RecentlyAdded", "Zuletzt hinzugefügt", true],
      ["RecentlyReleased", "Kürzlich veröffentlicht", true],
      ["Suggestions", "Vorschläge (ungesehen, zufällig)", true],
      ["Genres", "Genres", true],
      ["Studios", "Studios", true],
      ["Favorite:Movie", "Favorisierte Filme", false],
      ["Favorite:Series", "Favorisierte Serien", false],
      ["Favorite:Episode", "Favorisierte Episoden", false],
      ["TvPrograms", "Live-TV: läuft gerade", false],
      ["TvChannels", "Live-TV: Kanäle", false],
      ["Recordings", "Aktive Aufnahmen", false],
      ["UpcomingCinema", "Demnächst im Kino (TMDb)", false],
      ["UpcomingEpisodes", "Demnächst bei dir (kommende Folgen)", false],
      ["MyList", "Meine Liste", false],
      ["Filter", "Eigener Filter (Genre, Länge, Bewertung …)", true],
    ]),
    FORMATS: {
      TALL: { aspectRatio: "TALL", imageType: "PRIMARY", episodeAspectRatio: "TALL", episodeImageType: "PRIMARY" },
      WIDE: { aspectRatio: "WIDE", imageType: "THUMB", episodeAspectRatio: "WIDE", episodeImageType: "THUMB", heightDp: 128 },
      SQUARE: { aspectRatio: "SQUARE", imageType: "PRIMARY", episodeAspectRatio: "SQUARE", episodeImageType: "PRIMARY", heightDp: 128 },
    },

    close(revert) {
      if (!this.node) return;
      this.node.remove();
      this.node = null;
      document.removeEventListener("keydown", this.onKey, true);
      if (revert) UserPrefs.applyLive(UserPrefs.data, false);
    },

    async open() {
      const s = session();
      if (!s || !Home.root || this.node) return;
      let libraries = [];
      try {
        libraries = await Home.views(s);
      } catch (error) {
        libraries = [];
      }
      let genres = [];
      const genresLoaded = getJson("Genres", { userId: s.userId, IncludeItemTypes: "Movie,Series", Recursive: true, SortBy: "SortName", EnableImages: false, EnableUserData: false })
        .then((data) => (genres = itemsOf(data).map((genre) => [Titles.nameInLibrary(genre), genre.Name]).filter(([name]) => name)))
        .catch(() => {});
      const draft = JSON.parse(JSON.stringify(UserPrefs.data || {}));
      const preview = () => UserPrefs.applyLive(UserPrefs.clean(draft), false);
      const option = (value, text) => el("option", "", { value: String(value), text });
      const field = (label, control) => {
        const wrap = el("label", "skyfin-prefs-field");
        wrap.append(el("span", "", { text: label }), control);
        return wrap;
      };

      const backdrop = el("div", "skyfin-prefs-backdrop");
      const box = el("div", "skyfin-prefs", { role: "dialog", "aria-modal": "true", "aria-label": T("Skyfin anpassen") });
      const head = el("div", "skyfin-prefs-head");
      head.append(el("h2", "", { text: T("Skyfin anpassen") }), el("p", "", { text: T("Gilt nur für dein Profil – auf allen Geräten.") }));

      /* ---- Sprache ---- */
      const languageBox = el("section", "skyfin-prefs-section");
      const languageBody = el("div", "skyfin-prefs-body");
      const language = el("select", "skyfin-prefs-input");
      language.appendChild(option("", T("Automatisch (wie in Jellyfin)")));
      Lang.available().forEach((code) => language.appendChild(option(code, Lang.nameOf(code))));
      language.value = draft.language || "";
      language.addEventListener("change", () => {
        if (language.value) draft.language = language.value;
        else delete draft.language;
      });
      languageBody.append(field(T("Sprache der Oberfläche"), language), el("span", "skyfin-prefs-status", { text: T("Nach dem Speichern lädt die Seite neu.") }));
      languageBox.append(el("h3", "", { text: T("Sprache") }), languageBody);

      /* ---- Farben ---- */
      const designBox = el("section", "skyfin-prefs-section");
      const designBody = el("div", "skyfin-prefs-body");
      const renderDesign = () => {
        const own = draft.design;
        const replace = (design) => {
          draft.design = design;
          preview();
          renderDesign();
        };
        const scheme = el("select", "skyfin-prefs-input");
        scheme.appendChild(option("", T("Vorgabe des Servers")));
        this.THEMES.forEach(([value, text]) => scheme.appendChild(option(value, text)));
        scheme.value = own ? own.themeColors : "";
        scheme.addEventListener("change", () => {
          if (!scheme.value) delete draft.design;
          else draft.design = { ...Design.current(), ...(draft.design || {}), themeColors: scheme.value };
          preview();
          renderDesign();
        });
        const presets = el("select", "skyfin-prefs-input");
        presets.appendChild(option("", T("Vorlage wählen …")));
        Design.PRESETS.forEach(([name]) => presets.appendChild(option(name, name)));
        presets.addEventListener("change", () => {
          if (!presets.value) return;
          // Eine Vorlage ändert das Aussehen, nicht den Zeitplan.
          const keep = {};
          Design.NIGHT_KEYS.forEach((key) => own && own[key] != null && (keep[key] = own[key]));
          replace({ ...Design.preset(presets.value), ...keep });
        });
        const parts = [field(T("Vorlage"), presets), field(T("Farbschema"), scheme)];
        if (!own) parts.push(el("span", "skyfin-prefs-hint", { text: T("Wähle eine Vorlage oder ein Farbschema, dann erscheinen hier auch Schriften, Karten, Kinderansicht und mehr.") }));
        if (own) {
          const full = { ...Design.current(), ...own };
          const change = (key, value) => {
            own[key] = value;
            preview();
          };
          const range = (key, label, min, max, step, unit) => {
            const input = el("input", "skyfin-prefs-range", { type: "range", min: String(min), max: String(max), step: String(step), value: String(full[key]) });
            const value = el("b", "skyfin-prefs-value", { text: `${full[key]}${unit}` });
            input.addEventListener("input", () => {
              value.textContent = `${input.value}${unit}`;
              change(key, Number(input.value));
            });
            const wrap = field(label, input);
            wrap.firstChild.appendChild(value);
            return wrap;
          };
          const choice = (key, label, list) => {
            const select = el("select", "skyfin-prefs-input");
            list.forEach(([value, text]) => select.appendChild(option(value, text)));
            select.value = full[key];
            select.addEventListener("change", () => change(key, select.value));
            return field(label, select);
          };
          if (own.themeColors === "Custom") {
            [
              ["customAccentColor", T("Akzentfarbe")],
              ["customBackgroundColor", T("Hintergrund")],
              ["customTextColor", T("Schrift")],
            ].forEach(([key, label]) => {
              const input = el("input", "skyfin-prefs-color", { type: "color", value: /^#[0-9a-f]{6}$/i.test(full[key] || "") ? full[key] : "#000000" });
              input.addEventListener("input", () => change(key, input.value));
              parts.push(field(label, input));
            });
          }
          const motion = el("input", "skyfin-prefs-check", { type: "checkbox" });
          motion.checked = Boolean(full.reduceMotion);
          motion.addEventListener("change", () => change("reduceMotion", motion.checked));
          const zoom = el("input", "skyfin-prefs-check", { type: "checkbox" });
          zoom.checked = full.backdropZoom !== false;
          zoom.addEventListener("change", () => change("backdropZoom", zoom.checked));
          const trailer = el("input", "skyfin-prefs-check", { type: "checkbox" });
          trailer.checked = Boolean(full.heroTrailer);
          trailer.addEventListener("change", () => change("heroTrailer", trailer.checked));
          const time = (key, label) => {
            const input = el("input", "skyfin-prefs-input", { type: "time", value: full[key] });
            input.addEventListener("change", () => input.value && change(key, input.value));
            return field(label, input);
          };
          const night = choice("nightMode", T("Zweites Farbschema"), Design.NIGHT_LABELS);
          night.querySelector("select").addEventListener("change", renderDesign);
          parts.push(night);
          if (full.nightMode && full.nightMode !== "Off") {
            parts.push(choice("nightTheme", full.nightMode === "Time" ? T("Farbschema in dieser Zeit") : T("Farbschema bei Dunkel"), this.THEMES.filter(([value]) => value !== "Custom")));
            if (full.nightMode === "Time") parts.push(time("nightFrom", T("Von")), time("nightTo", T("Bis")));
          }
          parts.push(
            FontPicker.create("heading", T("Schrift für Überschriften"), full.fontHeading, () => full.fontFamily, (value) => change("fontHeading", (full.fontHeading = value))),
            FontPicker.create("text", T("Schrift für Texte"), full.fontFamily, null, (value) => change("fontFamily", (full.fontFamily = value))),
            FontPicker.create("menu", T("Schrift für das Menü"), full.fontMenu, () => full.fontFamily, (value) => change("fontMenu", (full.fontMenu = value))),
            range("uiScalePercent", T("Größe der Oberfläche"), 50, 200, 5, " %"),
            range("cardRadius", T("Ecken der Karten"), 0, 32, 1, ""),
            range("cardSizePercent", T("Kartengröße"), 70, 150, 5, " %"),
            range("cardGapPercent", T("Abstand der Karten"), 50, 200, 10, " %"),
            choice("homeLayout", T("Startseiten-Layout"), Design.LAYOUT_LABELS),
            choice("cardTitles", T("Titel unter den Karten"), Design.TITLE_LABELS),
            choice("genreCards", T("Genre-Karten"), Design.GENRE_LABELS),
            choice("heroSize", T("Höhe des Kopfbereichs"), Design.HERO_LABELS),
            range("backdropDimPercent", T("Abdunklung des Hintergrunds"), 0, 100, 5, " %"),
            range("backdropBlur", T("Unschärfe des Hintergrunds"), 0, 30, 1, ""),
            field(T("Zoom-Effekt im Hintergrund"), zoom),
            field(T("Trailer im Kopfbereich abspielen"), trailer),
            choice("heroTrailerMode", T("Trailer starten"), Design.TRAILER_LABELS),
            choice("imageQuality", T("Bildqualität"), Design.QUALITY_LABELS),
            choice("kidsMode", T("Kinderansicht"), Design.KIDS_LABELS),
            choice("kidsMaxAge", T("Kinderansicht zeigt"), Design.KIDS_AGE_LABELS),
            field(T("Animationen reduzieren"), motion)
          );
        }
        const files = el("div", "skyfin-prefs-actions");
        const exportBtn = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Design exportieren") });
        exportBtn.addEventListener("click", () => Design.download(Design.current()));
        const importBtn = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Design importieren") });
        const note = el("span", "skyfin-prefs-status");
        importBtn.addEventListener("click", () =>
          Design.upload().then(replace, () => {
            note.textContent = T("Das ist keine gültige Skyfin-Design-Datei.");
          })
        );
        files.append(exportBtn, importBtn, note);
        designBody.replaceChildren(...parts, files);
      };
      designBox.append(el("h3", "", { text: T("Design") }), designBody);

      /* ---- Startseite ---- */
      const rowsBox = el("section", "skyfin-prefs-section");
      const rowsBody = el("div", "skyfin-prefs-body is-wide");
      const defaultRows = () => {
        const list = [{ type: "ContinueWatchingCombined" }];
        libraries.forEach((lib) => list.push(lib.CollectionType === "livetv" ? { type: "TvPrograms" } : { type: "RecentlyAdded", parentId: lib.Id }));
        return list;
      };
      const miniButton = (iconName, title, onClick) => {
        const button = el("button", "skyfin-prefs-mini", { type: "button", title });
        button.appendChild(icon(iconName));
        button.addEventListener("click", onClick);
        return button;
      };
      /* Bedingungen einer Filter-Reihe, als zweite Zeile unter der Reihe. */
      const filterFields = (row, title) => {
        const box = el("div", "skyfin-prefs-filter");
        const filter = (row.filter = row.filter || { kind: "Movie", sort: "Random" });
        const hint = () => (title.placeholder = FilterRows.title(filter));
        hint();
        const set = (key, value) => {
          if (value === "" || value === false || value == null) delete filter[key];
          else filter[key] = value;
          hint();
        };
        const select = (key, label, list) => {
          const input = el("select", "skyfin-prefs-input");
          list.forEach(([value, text]) => input.appendChild(option(value, text)));
          if (filter[key] && !list.some(([value]) => value === filter[key])) input.appendChild(option(filter[key], filter[key]));
          input.value = filter[key] || list[0][0];
          input.addEventListener("change", () => set(key, input.value));
          return field(label, input);
        };
        const number = (key, label, min, max, step) => {
          const input = el("input", "skyfin-prefs-input", { type: "number", min: String(min), max: String(max), step: String(step), placeholder: T("egal") });
          input.value = filter[key] || "";
          input.addEventListener("input", () => set(key, input.value === "" ? "" : Number(input.value)));
          return field(label, input);
        };
        const unplayed = el("input", "skyfin-prefs-check", { type: "checkbox" });
        unplayed.checked = filter.unplayed === true;
        unplayed.addEventListener("change", () => set("unplayed", unplayed.checked));
        box.append(
          select("kind", T("Was"), FilterRows.KINDS),
          select("genre", T("Genre"), [["", T("Alle Genres")], ...genres]),
          number("maxMinutes", T("Kürzer als (Min.)"), 1, 1000, 5),
          number("minRating", T("Ab Bewertung"), 1, 10, 0.5),
          number("yearFrom", T("Jahr von"), 1880, 2200, 1),
          number("yearTo", T("Jahr bis"), 1880, 2200, 1),
          select("sort", T("Reihenfolge"), FilterRows.SORTS),
          field(T("Nur Ungesehenes"), unplayed)
        );
        return box;
      };
      const renderRows = () => {
        const mode = el("select", "skyfin-prefs-input");
        [
          ["", T("Vorgabe des Servers")],
          ["TvApp", T("Reihen der TV-App übernehmen")],
          ["Default", T("Skyfin-Standard (Weiterschauen + Neues je Bibliothek)")],
          ["Custom", T("Eigene Reihen")],
        ].forEach(([value, text]) => mode.appendChild(option(value, text)));
        mode.value = draft.rows ? draft.rows.mode : "";
        mode.addEventListener("change", () => {
          if (!mode.value) delete draft.rows;
          else {
            const list = (draft.rows && draft.rows.list) || [];
            draft.rows = { mode: mode.value, list: mode.value === "Custom" && !list.length ? defaultRows() : list };
          }
          renderRows();
        });
        const parts = [field(T("Reihen der Startseite"), mode)];
        if (draft.rows && draft.rows.mode === "Custom") {
          const list = draft.rows.list;
          const editor = el("div", "skyfin-prefs-rows");
          list.forEach((row, index) => {
            const line = el("div", "skyfin-prefs-row");
            const key = row.type === "Favorite" ? `Favorite:${row.kind || "Movie"}` : row.type;
            const type = el("select", "skyfin-prefs-input", { title: T("Inhalt der Reihe") });
            this.ROW_TYPES.forEach(([value, text]) => type.appendChild(option(value, text)));
            // Reihentypen, die der Editor nicht anbietet, unverändert behalten.
            if (!this.ROW_TYPES.some(([value]) => value === key)) type.appendChild(option(key, T`Sonderreihe: ${row.name || row.type}`));
            type.value = key;
            type.addEventListener("change", () => {
              const [name, kind] = type.value.split(":");
              row.type = name;
              if (kind) row.kind = kind;
              else delete row.kind;
              renderRows();
            });

            const needsLibrary = this.ROW_TYPES.some(([value, , needs]) => value === key && needs);
            const library = el("select", "skyfin-prefs-input", { title: T("Bibliothek") });
            library.appendChild(option("", T("Alle Bibliotheken")));
            libraries.forEach((lib) => library.appendChild(option(lib.Id, lib.Name || "")));
            library.value = row.parentId || "";
            library.style.visibility = needsLibrary ? "" : "hidden";
            library.addEventListener("change", () => {
              if (library.value) row.parentId = library.value;
              else delete row.parentId;
            });

            const title = el("input", "skyfin-prefs-input", { type: "text", placeholder: T("Eigener Titel (optional)"), value: row.title || "" });
            title.addEventListener("input", () => {
              if (title.value.trim()) row.title = title.value.trim();
              else delete row.title;
            });

            const format = el("select", "skyfin-prefs-input", { title: T("Kartenformat") });
            [
              ["", T("Automatisch")],
              ["TALL", T("Hochformat (Poster)")],
              ["WIDE", T("Querformat")],
              ["SQUARE", T("Quadratisch")],
            ].forEach(([value, text]) => format.appendChild(option(value, text)));
            const ratio = row.viewOptions && row.viewOptions.aspectRatio;
            format.value = this.FORMATS[ratio] ? ratio : "";
            format.addEventListener("change", () => {
              const titles = row.viewOptions && row.viewOptions.showTitles;
              if (format.value) row.viewOptions = { ...this.FORMATS[format.value] };
              else delete row.viewOptions;
              if (titles) row.viewOptions = { ...(row.viewOptions || {}), showTitles: true };
            });

            const tools = el("div", "skyfin-prefs-tools");
            const titlesLabel = el("label", "", { title: T("Titel unter den Karten anzeigen") });
            const titles = el("input", "", { type: "checkbox" });
            titles.checked = Boolean(row.viewOptions && row.viewOptions.showTitles);
            titles.addEventListener("change", () => {
              row.viewOptions = { ...(row.viewOptions || {}) };
              if (titles.checked) row.viewOptions.showTitles = true;
              else delete row.viewOptions.showTitles;
              if (!Object.keys(row.viewOptions).length) delete row.viewOptions;
            });
            titlesLabel.append(titles, document.createTextNode(T("Titel")));
            const up = miniButton("arrow_upward", T("Nach oben"), () => {
              list.splice(index - 1, 0, list.splice(index, 1)[0]);
              renderRows();
            });
            up.disabled = index === 0;
            const down = miniButton("arrow_downward", T("Nach unten"), () => {
              list.splice(index + 1, 0, list.splice(index, 1)[0]);
              renderRows();
            });
            down.disabled = index === list.length - 1;
            const remove = miniButton("delete", T("Reihe entfernen"), () => {
              list.splice(index, 1);
              renderRows();
            });
            tools.append(titlesLabel, up, down, remove);
            line.append(type, library, title, format, tools);
            if (row.type === "Filter") line.appendChild(filterFields(row, title));
            editor.appendChild(line);
          });
          const add = el("button", "skyfin-prefs-ghost", { type: "button", text: T("+ Reihe hinzufügen") });
          add.addEventListener("click", () => {
            list.push({ type: "RecentlyAdded" });
            renderRows();
          });
          const template = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Standard als Vorlage") });
          template.addEventListener("click", () => {
            draft.rows.list = defaultRows();
            renderRows();
          });
          const actions = el("div", "skyfin-prefs-actions");
          actions.append(add, template);
          parts.push(editor, actions);
        }
        rowsBody.replaceChildren(...parts);
      };
      rowsBox.append(el("h3", "", { text: T("Startseite") }), rowsBody);

      /* ---- Menü ---- */
      const navBox = el("section", "skyfin-prefs-section");
      const navBody = el("div", "skyfin-prefs-body is-wide");
      const renderNav = () => {
        const entries = Nav.arrange(draft.nav);
        const store = () => {
          draft.nav = entries.map(({ key, on }) => ({ key, on }));
          preview();
        };
        const move = (from, to) => {
          entries.splice(to, 0, entries.splice(from, 1)[0]);
          store();
          renderNav();
        };
        const list = el("div", "skyfin-prefs-nav");
        entries.forEach((entry, index) => {
          const line = el("div", "skyfin-prefs-navrow");
          line.classList.toggle("is-off", !entry.on);
          const label = el("label", "");
          const check = el("input", "skyfin-prefs-check", { type: "checkbox" });
          check.checked = entry.on;
          check.addEventListener("change", () => {
            entry.on = check.checked;
            line.classList.toggle("is-off", !entry.on);
            store();
          });
          label.append(check, icon(entry.iconName), el("span", "", { text: entry.label }));
          const up = miniButton("arrow_upward", T`${entry.label}: nach oben`, () => move(index, index - 1));
          up.disabled = index === 0;
          const down = miniButton("arrow_downward", T`${entry.label}: nach unten`, () => move(index, index + 1));
          down.disabled = index === entries.length - 1;
          line.append(label, up, down);
          list.appendChild(line);
        });
        const standard = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Standardmenü") });
        standard.disabled = !draft.nav;
        standard.addEventListener("click", () => {
          delete draft.nav;
          preview();
          renderNav();
        });
        const actions = el("div", "skyfin-prefs-actions");
        actions.append(standard, el("span", "skyfin-prefs-status", { text: T("Dein Profil bleibt immer im Menü.") }));
        const style = el("select", "skyfin-prefs-input");
        style.appendChild(option("", T("Vorgabe des Servers")));
        Design.NAV_LABELS.forEach(([value, text]) => style.appendChild(option(value, text)));
        style.value = draft.navStyle || "";
        style.addEventListener("change", () => {
          if (style.value) draft.navStyle = style.value;
          else delete draft.navStyle;
          preview();
        });
        navBody.replaceChildren(field(T("Position"), style), list, actions);
      };
      navBox.append(el("h3", "", { text: T("Menü") }), navBody);

      /* ---- Filme & Serien ---- */
      const titleBox = el("section", "skyfin-prefs-section");
      const titleBody = el("div", "skyfin-prefs-body");
      const renderTitles = () => {
        const choice = (key, label, list) => {
          const select = el("select", "skyfin-prefs-input");
          select.appendChild(option("", T("Vorgabe des Servers")));
          list.forEach(([value, text]) => select.appendChild(option(value, text)));
          select.value = draft[key] || "";
          select.addEventListener("change", () => {
            if (select.value) draft[key] = select.value;
            else delete draft[key];
            preview();
            renderTitles();
          });
          return field(label, select);
        };
        const parts = [choice("streamsPlace", T("„Läuft auch bei“ zeigen"), StreamingHint.PLACES)];
        if ((draft.streamsPlace || SERVER_CONFIG.streamsPlace) !== "Off") parts.push(choice("streamsLook", T("Streaming-Dienste als"), StreamingHint.LOOKS));
        titleBody.replaceChildren(...parts);
      };
      titleBox.append(el("h3", "", { text: T("Filme & Serien") }), titleBody);
      titleBox.hidden = SERVER_CONFIG.streamingHint !== true;

      /* ---- Fuß ---- */
      const foot = el("div", "skyfin-prefs-foot");
      const status = el("span", "skyfin-prefs-status");
      const reset = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Alles auf Servervorgabe") });
      reset.addEventListener("click", () => {
        delete draft.design;
        delete draft.rows;
        delete draft.nav;
        delete draft.navStyle;
        delete draft.streamsPlace;
        delete draft.streamsLook;
        delete draft.language;
        language.value = "";
        preview();
        renderDesign();
        renderRows();
        renderNav();
        renderTitles();
      });
      const cancel = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Abbrechen") });
      cancel.addEventListener("click", () => this.close(true));
      const save = el("button", "skyfin-prefs-primary", { type: "button", text: T("Speichern") });
      save.addEventListener("click", async () => {
        save.disabled = true;
        status.textContent = T("Speichert …");
        try {
          await UserPrefs.save(draft);
          this.close(false);
          Lang.check();
        } catch (error) {
          console.warn("[Skyfin] Persönliche Einstellungen konnten nicht gespeichert werden", error);
          status.textContent = T("Speichern fehlgeschlagen.");
          save.disabled = false;
        }
      });
      const report = el("button", "skyfin-prefs-ghost", { type: "button", text: T("Problem melden") });
      report.addEventListener("click", () => {
        this.close(true);
        ErrorReport.open();
      });
      foot.append(reset, report, status, cancel, save);

      renderDesign();
      renderRows();
      renderNav();
      renderTitles();
      // Die Genre-Liste kommt nach: offene Filter-Reihen dann neu zeichnen.
      genresLoaded.then(() => {
        if (this.node === backdrop && genres.length && draft.rows && draft.rows.list.some((row) => row.type === "Filter")) renderRows();
      });
      box.append(head, languageBox, designBox, rowsBox, navBox, titleBox, foot);
      backdrop.appendChild(box);
      backdrop.addEventListener("mousedown", (e) => e.target === backdrop && this.close(true));
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        this.close(true);
      };
      document.addEventListener("keydown", this.onKey, true);
      this.node = backdrop;
      Home.root.appendChild(backdrop);
      save.focus({ preventScroll: true });
    },
  };

  /**
   * Jellyfins eigene Startseite lädt hinter Skyfin weiter ihre Reihen samt Bildern.
   * Solange Skyfin die Startseite zeigt, bekommen diese Abfragen sofort eine leere Antwort.
   * Skyfin selbst fragt über fetch, Jellyfins Startseite über XMLHttpRequest – daran werden sie unterschieden.
   */
  const NativeHome = {
    ready: false,
    off: false,
    PATTERN: /\/(UserItems\/Resume|Users\/[^/]+\/Items\/(Resume|Latest)|Shows\/NextUp|Items\/Latest|LiveTv\/Programs\/Recommended|LiveTv\/Recordings)$/i,

    wanted() {
      return this.ready && !this.off && CONFIG.homeEnabled && CONFIG.hideNativeHomeSections && Boolean(session()) && Home.isHomeRoute();
    },

    LISTS: /\/(Items|Users\/[^/]+\/Items|Studios|Genres|Items\/Filters2?)$/i,
    ROUTES: ["/movies", "/tv", "/homevideos", "/mixed", "/boxsets", "/musicvideos"],

    /** Am Fernseher dasselbe für Jellyfins Bibliotheksseiten: Die verdeckte Liste aufzubauen dauert dort länger als die sichtbare. */
    coversList(url) {
      if (!Remote.tv || !this.ready || this.off || !CONFIG.pagesEnabled || !this.LISTS.test(url.pathname)) return false;
      const route = Pages.parse();
      return this.ROUTES.includes(route.path) && Pages.match(route) && Boolean(session());
    },

    install() {
      const proto = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
      if (!proto || proto.__skyfin) return;
      proto.__skyfin = true;
      const self = this;
      const open = proto.open;
      const send = proto.send;
      proto.open = function (method, url) {
        this.__skyfinStub = null;
        try {
          if (String(method).toUpperCase() === "GET") {
            const target = new URL(String(url), location.href);
            if ((self.PATTERN.test(target.pathname) && self.wanted()) || self.coversList(target)) this.__skyfinStub = target;
          }
        } catch (error) {
          this.__skyfinStub = null;
        }
        return open.apply(this, arguments);
      };
      proto.send = function () {
        const target = this.__skyfinStub;
        if (!target) return send.apply(this, arguments);
        const xhr = this;
        const body = /\/Latest$/i.test(target.pathname) ? "[]" : /\/Filters2?$/i.test(target.pathname) ? '{"Genres":[],"Tags":[],"OfficialRatings":[],"Years":[]}' : '{"Items":[],"TotalRecordCount":0,"StartIndex":0}';
        const define = (name, value) => Object.defineProperty(xhr, name, { configurable: true, get: () => value });
        setTimeout(() => {
          define("readyState", 4);
          define("status", 200);
          define("statusText", "OK");
          define("responseURL", target.href);
          define("responseText", body);
          define("response", xhr.responseType === "json" ? JSON.parse(body) : body);
          xhr.getAllResponseHeaders = () => "content-type: application/json; charset=utf-8\r\n";
          xhr.getResponseHeader = (name) => (/^content-type$/i.test(name) ? "application/json; charset=utf-8" : null);
          ["readystatechange", "load", "loadend"].forEach((type) => xhr.dispatchEvent(new ProgressEvent(type)));
        }, 0);
        return undefined;
      };
    },
  };

  /**
   * Lehnt der Server die Plugin-Abfragen ab (401, z. B. nach dem Abmelden in einem anderen Tab), merkt sich Jellyfin
   * eine leere Liste und zeigt „Keine Ergebnisse gefunden“. Dann steht dort stattdessen der wirkliche Grund
   * (Darstellung: skyfin.css, „skyfin-plugins-denied“).
   */
  const PluginList = {
    ready: false,
    denied: false,
    PATTERN: /\/(Packages|Plugins)\/?$/i,

    install() {
      const proto = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
      if (!proto || proto.__skyfinPlugins) return;
      proto.__skyfinPlugins = true;
      const self = this;
      const open = proto.open;
      const send = proto.send;
      proto.open = function (method, url) {
        this.__skyfinPluginList = false;
        try {
          this.__skyfinPluginList = String(method).toUpperCase() === "GET" && self.PATTERN.test(new URL(String(url), location.href).pathname);
        } catch {}
        return open.apply(this, arguments);
      };
      proto.send = function () {
        if (this.__skyfinPluginList) {
          this.addEventListener("loadend", () => {
            if (this.status !== 401 && this.status !== 200) return;
            self.denied = this.status === 401;
            self.show();
          }, { once: true });
        }
        return send.apply(this, arguments);
      };
    },

    start() {
      this.ready = true;
      this.show();
    },

    show() {
      const root = document.documentElement;
      const on = this.ready && this.denied;
      if (on) root.style.setProperty("--skyfin-plugins-text", JSON.stringify(T("Deine Anmeldung ist nicht mehr gültig. Bitte melde dich ab und wieder an.")));
      root.classList.toggle("skyfin-plugins-denied", on);
    },
  };

  /**
   * Ersetzt die Aufklappliste von Auswahlfeldern durch eine eigene im Skyfin-Design. Das Feld selbst
   * bleibt ein normales <select>: nur die Liste des Browsers wird unterdrückt und nachgebaut. Gilt für
   * die Skyfin-Ansichten, den Dialog „Skyfin anpassen“ und die Einstellseite des Plugins.
   */
  const SelectPopup = {
    MATCH: "select.skyfin-select, select.skyfin-prefs-input, select.skyfin-music-land, #skyfinConfigPage select, .skyfin-sub-page select, .editItemMetadataForm select",
    node: null,
    select: null,
    items: [],
    active: -1,
    typed: "",
    typedAt: 0,

    install() {
      // Auf Touch-Geräten ist die Auswahl des Systems besser bedienbar.
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return;
      document.addEventListener("mousedown", (event) => this.onMouseDown(event), true);
      document.addEventListener("keydown", (event) => this.onKeyDown(event), true);
      document.addEventListener("scroll", (event) => {
        // Am Fernseher rollt die Seite nach dem Auswählen noch nach: kein Grund zu schließen.
        if (this.node && !Remote.tv && !this.node.contains(event.target)) this.close();
      }, true);
      window.addEventListener("resize", () => this.close());
      window.addEventListener("hashchange", () => this.close());
      window.addEventListener("blur", () => this.close());
    },

    find(target) {
      const select = target && target.closest ? target.closest(this.MATCH) : null;
      return select && !select.disabled && !select.multiple && select.options.length ? select : null;
    },

    onMouseDown(event) {
      if (this.node && this.node.contains(event.target)) return;
      const wasOpenFor = this.select;
      if (this.node) this.close();
      if (event.button !== 0) return;
      const select = this.find(event.target);
      if (!select) return;
      event.preventDefault();
      select.focus();
      if (select !== wasOpenFor) this.open(select);
    },

    onKeyDown(event) {
      if (this.node) {
        const last = this.items.length - 1;
        if (event.key === "Escape" || event.key === "Tab") {
          this.close();
          if (event.key === "Tab") return;
        } else if (event.key === "ArrowDown") this.setActive(Math.min(last, this.active + 1));
        else if (event.key === "ArrowUp") this.setActive(Math.max(0, this.active - 1));
        else if (event.key === "Home" || event.key === "PageUp") this.setActive(0);
        else if (event.key === "End" || event.key === "PageDown") this.setActive(last);
        else if (event.key === "Enter" || event.key === " ") this.choose(this.active);
        else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) this.typeAhead(event.key);
        else return;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (![" ", "Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
      const select = event.target && event.target.matches && event.target.matches(this.MATCH) ? this.find(event.target) : null;
      if (!select) return;
      event.preventDefault();
      this.open(select);
    },

    typeAhead(key) {
      const now = Date.now();
      this.typed = now - this.typedAt < 700 ? this.typed + key.toLowerCase() : key.toLowerCase();
      this.typedAt = now;
      const index = this.items.findIndex((item) => item.textContent.trim().toLowerCase().startsWith(this.typed));
      if (index >= 0) this.setActive(index);
    },

    setActive(index) {
      this.active = index;
      this.items.forEach((item, i) => item.classList.toggle("is-active", i === index));
      const item = this.items[index];
      if (item) item.scrollIntoView({ block: "nearest" });
    },

    choose(index) {
      const item = this.items[index];
      const select = this.select;
      this.close();
      if (!item || !select) return;
      select.focus();
      if (select.value === item.dataset.value) return;
      select.value = item.dataset.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },

    open(select) {
      this.close();
      const node = el("div", "skyfin-select-popup", { role: "listbox" });
      this.items = Array.from(select.options)
        .filter((option) => !option.disabled && !option.hidden)
        .map((option, index) => {
          const item = el("div", "skyfin-select-option", { role: "option" });
          item.textContent = option.textContent;
          item.dataset.value = option.value;
          if (option.selected) {
            item.classList.add("is-selected");
            item.setAttribute("aria-selected", "true");
            this.active = index;
          }
          item.addEventListener("mousemove", () => {
            if (this.active !== index) this.setActive(index);
          });
          item.addEventListener("click", () => this.choose(index));
          node.appendChild(item);
          return item;
        });
      if (!this.items.length) return;
      this.node = node;
      this.select = select;
      select.classList.add("is-open");
      document.body.appendChild(node);

      // Unter dem Feld, wenn der Platz reicht, sonst darüber; nie über den Fensterrand hinaus.
      const rect = select.getBoundingClientRect();
      const gap = 6;
      const below = window.innerHeight - rect.bottom - gap - 10;
      const above = rect.top - gap - 10;
      const wanted = Math.min(node.scrollHeight + 2, 340);
      const up = below < Math.min(wanted, 160) && above > below;
      const height = Math.max(80, Math.min(wanted, up ? above : below));
      const width = Math.max(rect.width, 200);
      node.style.width = `${width}px`;
      node.style.maxHeight = `${height}px`;
      node.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
      if (up) node.style.bottom = `${window.innerHeight - rect.top + gap}px`;
      else node.style.top = `${rect.bottom + gap}px`;
      node.classList.toggle("is-up", up);
      this.setActive(Math.max(0, this.active));
    },

    close() {
      if (this.node) this.node.remove();
      if (this.select) this.select.classList.remove("is-open");
      this.node = null;
      this.select = null;
      this.items = [];
      this.active = -1;
      this.typed = "";
    },
  };
  SelectPopup.install();

  const loadConfig = async () => {
    try {
      const response = await fetch(`${SCRIPT_BASE}config`, { cache: "no-store" });
      if (response.ok) CONFIG = { ...DEFAULTS, ...(await response.json()) };
    } catch (error) {
      console.warn("[Skyfin] Konfiguration nicht erreichbar, nutze Standardwerte", error);
    }
    SERVER_CONFIG = CONFIG;
  };

  /** Bemerkt einen Benutzerwechsel; siehe start. */
  let watchUser = () => {};

  /** Sobald Jellyfin den Nutzer kennt, sofort loslegen statt auf den nächsten Durchgang zu warten. */
  let started = false;
  let expecting = false;
  const expectUser = async () => {
    if (expecting) return;
    expecting = true;
    for (let i = 0; i < 400 && !session(); i++) await new Promise((done) => setTimeout(done, 25));
    expecting = false;
    if (!session() || CONFIG.disabled) return;
    watchUser();
    if (started) tick();
  };

  const start = async () => {
    NativeHome.install();
    PluginList.install();
    Shortcuts.bind();
    window.__skyfin.remote = Remote;
    Remote.install();
    Kids.early();
    HomeCache.early(storedUserId());
    await loadConfig();
    if (!CONFIG.disabled) Fonts.load();
    // Plugin in Jellyfin deaktiviert, der Server aber noch nicht neu gestartet: nichts tun und alles Eingebundene entfernen.
    if (CONFIG.disabled) {
      NativeHome.off = true;
      bootAllowed = false;
      ScreenLock.held = false;
      setBoot(false);
      document.querySelectorAll("link[data-skyfin], #skyfin-theme, #skyfin-style, #skyfin-custom-theme").forEach((node) => node.remove());
      try {
        localStorage.removeItem(THEME_CACHE_KEY);
      } catch {}
      console.info("[Skyfin] Plugin ist deaktiviert");
      return;
    }
    // Jellyfin meldet den Nutzer oft erst nach dem Start: dann den zuletzt angemeldeten aus dem Browser nehmen,
    // sonst gilt kurz die Servervorgabe und die Farben springen (persönliches Design kommt erst Sekunden später).
    const known = session();
    const knownUser = known ? known.userId : storedUserId();
    if (knownUser) UserPrefs.init(knownUser);
    NativeHome.ready = true;
    await Lang.load(knownUser);
    PluginList.start();
    ErrorReport.install();
    window.__skyfin.language = Lang.current;
    window.__skyfin.texts = Lang.texts;
    window.dispatchEvent(new Event("skyfin-language"));
    Profiles.early(knownUser);
    CustomTheme.apply();
    Design.watch();
    // Ohne Skyfin-Startseite und Skyfin-Ansichten löst nichts den Ladebildschirm ab.
    if (!CONFIG.homeEnabled && !CONFIG.pagesEnabled) {
      bootAllowed = false;
      setBoot(false);
    }
    applyStyles();
    const skyfinSheet = document.getElementById("skyfin-style");
    ScreenLock.settle(skyfinSheet);
    if (skyfinSheet && skyfinSheet.sheet) ThemeVars.apply();
    else if (skyfinSheet) skyfinSheet.addEventListener("load", () => ThemeVars.apply(), { once: true });

    const onNavigate = () => {
      if (blockForPlayback()) return;
      scheduleTick();
    };
    // Von einer Skyfin-Seite zur nächsten gibt es nichts abzuwarten.
    const onMove = () => {
      if (blockForPlayback()) return;
      if (Home.shown && (Pages.match(Pages.parse()) || Home.isHomeRoute())) tick();
      scheduleTick();
    };
    Ahead.bind();
    window.addEventListener("hashchange", onMove);
    window.addEventListener("popstate", onMove);
    document.addEventListener("viewshow", onNavigate, true);
    new MutationObserver((mutations) => {
      if (blockForPlayback()) return;
      if (Home.root && mutations.every((m) => Home.root.contains(m.target))) return;
      scheduleTick();
    }).observe(document.body, { childList: true, subtree: true });

    let lastUser = "";
    watchUser = () => {
      Live.attach();
      const s = session();
      const user = s ? s.userId : "";
      if (user !== lastUser) {
        lastUser = user;
        if (user) {
          UserPrefs.init(user);
          UserPrefs.sync(user);
          Profiles.check(user);
          ScreenLock.check(true);
        }
        // Nur bei einem echten Benutzerwechsel verwerfen, sonst lädt die Startseite direkt nach dem Start doppelt.
        if (Home.loadedFor !== user) {
          Home.loadedFor = "";
          Hero.slides = [];
        }
        scheduleTick();
      }
      Lang.check();
    };
    setInterval(watchUser, 1500);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      // Handy aus der Tasche, Reiter von gestern: sofort nachsehen statt erst beim nächsten Durchgang.
      if (ScreenLock.limited) ScreenLock.check(false);
      Home.refreshWanted = true;
      scheduleTick();
    });

    started = true;
    if (session()) tick();
    else expectUser();
    Object.defineProperty(window.__skyfin, "config", { configurable: true, get: () => CONFIG });
    /** Nach dem Speichern im Dashboard: neue Vorgaben holen und Farben, Karten und Schriften ohne Neuladen umstellen. */
    window.__skyfin.refresh = async () => {
      await loadConfig();
      const s = session();
      if (CONFIG.disabled || !s) return;
      UserPrefs.init(s.userId);
      Home.loadedAt = 0;
      Home.refreshWanted = true;
    };
    window.__skyfin.reload = () => {
      Home.loadedAt = 0;
      Home.refreshWanted = true;
      tick();
    };
  };

  /** Login-Seite bleibt, die Maske wird zum Ladekreis, bis Skyfin steht. */
  let bootAllowed = true;
  let bootTimer = 0;
  const setBoot = (on) => {
    if (on && !bootAllowed) on = false;
    if (ScreenLock.held || Profiles.held) on = true;
    else if (ScreenLock.root || Profiles.root) on = false; // Sperre und Profilauswahl decken die Seite selbst ab
    document.documentElement.classList.toggle("skyfin-boot", on);
    const existing = document.getElementById("skyfin-boot");
    if (!on) {
      clearTimeout(bootTimer);
      bootTimer = 0;
      if (existing) existing.remove();
      return;
    }
    // Notausgang: baut sich die Oberfläche nicht auf, gibt der Ladebildschirm die Seite wieder frei.
    if (!bootTimer) {
      bootTimer = setTimeout(() => {
        console.warn("[Skyfin] Oberfläche nach 15 s nicht aufgebaut, Ladebildschirm entfernt");
        bootAllowed = false;
        setBoot(false);
      }, 15000);
    }
    if (existing) return;
    const screen = document.createElement("div");
    screen.id = "skyfin-boot";
    screen.innerHTML = `<div class="skyfin-boot-card"><img alt="" src="${SCRIPT_BASE}logo.png"><b></b><i></i></div>`;
    document.documentElement.appendChild(screen);
  };

  const BOOT_SKIP = /^\/(video|login|selectserver|addserver|forgotpassword|wizard|startup|dashboard|metadata|configurationpage|plugins)/;
  const routePath = () => {
    const hash = location.hash || "";
    return (hash.startsWith("#") ? hash.slice(1) : "/").split("?")[0].replace(/\/+$/, "") || "/";
  };
  let lastPath = routePath();
  const veil = () => {
    const html = document.documentElement;
    const path = routePath();
    html.classList.toggle("skyfin-login", /^\/login/i.test(path));
    if (html.classList.contains("skyfin-playback") || /^\/video/i.test(path)) {
      setBoot(false);
      lastPath = path;
      return;
    }
    const cameFromLogin = /\/(login|selectserver|wizard|startup)/i.test(lastPath);
    lastPath = path;
    let loggedIn = false;
    try {
      loggedIn = !!session() || /"AccessToken":"[^"]/.test(localStorage.getItem("jellyfin_credentials") || "");
    } catch {
      loggedIn = false;
    }
    // Nur wer vorher wirklich abgemeldet war, hat sich gerade mit Passwort angemeldet.
    if (!loggedIn) Profiles.signedOut = true;
    else if (Profiles.signedOut && !BOOT_SKIP.test(path)) {
      Profiles.signedOut = false;
      Profiles.guard();
      expectUser();
    }
    if (!loggedIn || BOOT_SKIP.test(path) || html.classList.contains("skyfin-home-active")) {
      setBoot(false);
      return;
    }
    // Nur nach der Anmeldung oder beim ersten Öffnen der Startseite, nicht bei Filme, Serien usw.
    const isHome = /^\/(|home|home\.html)$/i.test(path);
    if (cameFromLogin || html.classList.contains("skyfin-login-wait") || isHome) setBoot(true);
    else setBoot(false);
  };

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : event.target && event.target.parentElement;
    if (!target || !target.closest("#loginPage")) return;
    if (!target.closest("#loginPage .button-submit, #loginPage .card, #loginPage #divUsers .listItem")) return;
    document.documentElement.classList.add("skyfin-login-wait");
  }, true);
  document.addEventListener("input", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest("#loginPage")) document.documentElement.classList.remove("skyfin-login-wait");
  }, true);
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest(".dialogContainer")) document.documentElement.classList.remove("skyfin-login-wait");
  }, true);
  BackNav.init();
  ["pushState", "replaceState"].forEach((name) => {
    const original = history[name];
    history[name] = function skyfinHistory() {
      const result = original.apply(this, arguments);
      BackNav.note(name === "pushState" ? "push" : "replace");
      veil();
      return result;
    };
  });
  window.addEventListener("hashchange", () => {
    BackNav.note("pop");
    if (/^\/video/i.test(routePath())) holdForPlayback();
    veil();
  });
  window.addEventListener("popstate", () => {
    BackNav.note("pop");
    veil();
  });
  document.addEventListener("viewshow", veil, true);
  ScreenLock.early();
  veil();

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
})();

