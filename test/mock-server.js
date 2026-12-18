// Lokaler Test-Server: simuliert die Jellyfin-API mit Testdaten, um Skyfin ohne Server anzusehen.
// Start: node test/mock-server.js  ->  http://localhost:8097/web/index.html#/home
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 8097);
// MOCK_SHOTS=1: kleinere Bibliothek ohne doppelte Titel, für die Bilder in docs/bilder.
const SHOTS = Boolean(process.env.MOCK_SHOTS);
// MOCK_LANG=en: erfundene Bibliothek und Oberfläche auf Englisch, für die Bilder der englischen README.
const ENGLISH = process.env.MOCK_LANG === "en";
const WEB = path.join(__dirname, "..", "src", "Jellyfin.Plugin.Skyfin", "Web");

// Erfundene Titel: Testdaten und Bilder dürfen veröffentlicht werden.
const titles = [
  "Nordlicht", "Die letzte Düne", "Stille Wasser", "Papierdrachen", "Der Uhrmacher von Riga", "Sturm über Aldava", "Smaragdstadt",
  "Waldmaschine", "Asphalt & Staub", "Station Kepler", "Windhose", "Pandas im Schnee", "Berg der Riesen", "Maskenball",
  "Geisterstunde", "Grenzland", "Matchball", "Nebelhaus", "Das Grinsen", "Tiefseeglühen",
  "Kometenjahr", "Am Ende der Gleise", "Salz und Licht", "Der stille Gast", "Feuerland", "Zwölf Inseln", "Wolkenfabrik", "Rote Erde",
  "Das Echo", "Mondlandung 9", "Bernstein", "Eisblumen", "Der Kartograf", "Sommer ohne Uhr", "Hinterm Deich", "Lichtspur",
];
const shows = ["Hafenlichter", "Akademie der Sterne", "Nachtfalter", "Die Bärenbande", "Kupferstadt", "Küche Sieben", "Abteilung Null", "Inselreich"];
const plots = [
  "In einer Winternacht folgt eine junge Funkerin einem Signal, das es nicht geben dürfte – bis weit hinter den Polarkreis.",
  "Zwei Geschwister durchqueren die größte Wüste des Planeten, um eine verschollene Karawane zu finden.",
  "Als der See vor dem Dorf über Nacht verschwindet, kommt ein altes Geheimnis ans Licht.",
  "Ein Junge baut einen Drachen, der stärker ist als jeder Sturm, und wagt mit ihm den Flug seines Lebens.",
];

const movie = (i) => ({
  Id: `m${i}`,
  Name: titles[i % titles.length],
  Type: "Movie",
  ProductionYear: 2024 - (i % 5),
  RunTimeTicks: (90 + ((i * 7) % 60)) * 600000000,
  OfficialRating: ["FSK-0", "FSK-6", "FSK-12", "FSK-16", "FSK-18"][i % 5],
  CommunityRating: 6 + (i % 4) * 0.6,
  CriticRating: 40 + ((i * 7) % 60),
  Overview: plots[i % plots.length],
  Genres: ["Abenteuer", "Animation"],
  ImageTags: i % 3 === 0 ? { Primary: "p", Logo: "l" } : { Primary: "p" },
  BackdropImageTags: ["b"],
  UserData: { Played: i % 7 === 3, IsFavorite: i % 5 === 1, PlayedPercentage: i % 4 === 1 ? 35 : 0, PlaybackPositionTicks: i % 4 === 1 ? 1e10 : 0 },
});

const episode = (i) => ({
  Id: `e${i}`,
  Name: `Episode ${i + 1}`,
  Type: "Episode",
  SeriesName: shows[i % shows.length],
  SeriesId: `s${i % shows.length}`,
  SeriesPrimaryImageTag: "p",
  ParentIndexNumber: 1 + (i % 3),
  IndexNumber: 3 + i,
  ProductionYear: 2025,
  RunTimeTicks: 45 * 600000000,
  Overview: "Ein Fund am Strand stellt alles infrage, was die Crew über die Insel zu wissen glaubte.",
  ImageTags: { Primary: "p" },
  ParentBackdropItemId: `s${i % shows.length}`,
  ParentBackdropImageTags: ["b"],
  ParentLogoItemId: `s${i % shows.length}`,
  ParentLogoImageTag: "l",
  UserData: { PlayedPercentage: i % 2 ? 60 : 0, PlaybackPositionTicks: i % 2 ? 1e10 : 0 },
});

// Übersetzte Titel, wie sie der Server sonst von TMDb holt.
const titlesEn = [
  "Northern Light", "The Last Dune", "Still Waters", "Paper Kites", "The Watchmaker of Riga", "Storm over Aldava", "Emerald City",
  "Forest Machine", "Asphalt & Dust", "Kepler Station", "Dust Devil", "Pandas in the Snow", "Mountain of Giants", "Masquerade",
  "Witching Hour", "Borderland", "Match Point", "House of Mist", "The Grin", "Deep Sea Glow",
  "Year of the Comet", "Where the Tracks End", "Salt and Light", "The Silent Guest", "Land of Fire", "Twelve Islands", "Cloud Factory", "Red Earth",
  "The Echo", "Moon Landing 9", "Amber", "Frost Flowers", "The Cartographer", "Summer Without a Clock", "Behind the Dyke", "Trail of Light",
];
const showsEn = ["Harbour Lights", "Academy of Stars", "Moths", "The Bear Gang", "Copper Town", "Kitchen Seven", "Department Zero", "Island Realm"];
const plotsEn = [
  "One winter night a young radio operator follows a signal that should not exist – far beyond the Arctic Circle.",
  "Two siblings cross the largest desert on the planet to find a lost caravan.",
  "When the lake outside the village vanishes overnight, an old secret comes to light.",
  "A boy builds a kite stronger than any storm and dares to make the flight of his life with it.",
];
if (ENGLISH) {
  titles.splice(0, titles.length, ...titlesEn);
  shows.splice(0, shows.length, ...showsEn);
  plots.splice(0, plots.length, ...plotsEn);
}
/** Übrige feste Texte der Testdaten für MOCK_LANG=en. */
const WORDS_EN = [
  ["Ein Fund am Strand stellt alles infrage, was die Crew über die Insel zu wissen glaubte.", "Something found on the beach calls into question everything the crew thought they knew about the island."],
  ["Eine Serie voller Geheimnisse, Freundschaft und unerwarteter Wendungen in einer kleinen Stadt.", "A show full of secrets, friendship and unexpected twists in a small town."],
  ["Das Abenteuer geht weiter.", "The adventure continues."], ["Alle Teile der Reihe.", "All parts of the series."],
  ["Hafenlichter", "Harbour Lights"], ["Sturmwarnung", "Storm Warning"], ["Endet um", "Ends at"], ["45 Min.", "45 min"],
  ["Rolle ", "Role "], ["Staffel ", "Season "], ["Kapitel ", "Chapter "], ["-Sammlung", " Collection"], ["Helden", "Heroes"],
  ["Ankunft", "Arrival"], ["Der Leuchtturm", "The Lighthouse"], ["Ebbe", "Low Tide"], ["Im Nebel", "In the Fog"], ["Das Logbuch", "The Logbook"],
  ["Gegenwind", "Headwind"], ["Unter Deck", "Below Deck"], ["Die Bucht", "The Bay"], ["Heimkehr", "Homecoming"], ["Abenteuer", "Adventure"],
  ["Komödie", "Comedy"], ["Krimi", "Crime"], ['"Filme"', '"Movies"'], ['"Serien"', '"Shows"'], ['"Sammlungen"', '"Collections"'],
];
const inEnglish = (text) => (ENGLISH ? WORDS_EN.reduce((all, [de, en]) => all.replaceAll(de, en), text) : text);
const translated = (id) => {
  const [, kind, number] = /^([a-z])(\d+)/.exec(id) || [];
  const i = Number(number);
  if (kind === "m") return { name: titlesEn[i % titlesEn.length] + (!SHOTS && i >= titles.length ? ` ${Math.floor(i / titles.length) + 1}` : ""), overview: plotsEn[i % plotsEn.length], tagline: "The adventure continues.", poster: "", logo: "" };
  if (kind === "s") return { name: showsEn[i % showsEn.length], overview: "A show full of secrets, friendship and unexpected twists in a small town.", tagline: "", poster: "", logo: "" };
  return { name: "", overview: "Something found on the beach calls into question everything the crew thought they knew about the island.", season: "" };
};

const people = ["Anna Berg", "Ben Kraus", "Clara Wolf", "David Stein", "Eva Lorenz", "Felix Hahn", "Greta Vogel", "Hans Roth"];
const person = (i, type = "Actor") => ({
  Id: `p${i}`,
  Name: people[i % people.length],
  Type: type,
  Role: type === "Actor" ? `Rolle ${i + 1}` : undefined,
  PrimaryImageTag: i % 3 === 2 ? undefined : "p",
});
const cast = [person(0, "Director"), ...Array.from({ length: 8 }, (_, i) => person(i))];

const mediaSources = [
  {
    Id: "ms1",
    Name: "4K HDR",
    DefaultAudioStreamIndex: 1,
    MediaStreams: [
      { Index: 0, Type: "Video", Width: 3840, Height: 2160, Codec: "hevc", VideoRangeType: "HDR10" },
      { Index: 1, Type: "Audio", Codec: "eac3", Profile: "", Channels: 6, Language: "ger", IsDefault: true },
      { Index: 2, Type: "Audio", Codec: "aac", Channels: 2, Language: "eng" },
      { Index: 3, Type: "Subtitle", Codec: "subrip", Language: "ger" },
    ],
  },
  {
    Id: "ms2",
    Name: "1080p",
    DefaultAudioStreamIndex: 1,
    MediaStreams: [
      { Index: 0, Type: "Video", Width: 1920, Height: 1080, Codec: "h264" },
      { Index: 1, Type: "Audio", Codec: "aac", Channels: 2, Language: "ger", IsDefault: true },
    ],
  },
];

// Zuletzt empfangener Abspielbefehl, damit sich prüfen lässt, was Skyfin an den Player schickt.
let lastPlayCommand = null;

const fullMovie = (i) => ({
  ...movie(i),
  Taglines: ["Das Abenteuer geht weiter."],
  People: cast,
  Studios: [{ Name: "Skyfin Pictures", Id: "st1" }],
  MediaSources: mediaSources,
  MediaStreams: mediaSources[0].MediaStreams,
  LocalTrailerCount: i % 2,
  Chapters: Array.from({ length: 6 }, (_, c) => ({ Name: `Kapitel ${c + 1}`, StartPositionTicks: c * 9e9, ImageTag: "c" })),
});

const series = (i) => ({
  Id: `s${i}`,
  Name: shows[i % shows.length],
  Type: "Series",
  ProductionYear: 2016 + (i % 8),
  OfficialRating: ["FSK-12", "FSK-16", "FSK-6"][i % 3],
  CommunityRating: 7.5 + (i % 3) * 0.4,
  Status: i % 2 ? "Ended" : "Continuing",
  Overview: "Eine Serie voller Geheimnisse, Freundschaft und unerwarteter Wendungen in einer kleinen Stadt.",
  Genres: ["Drama", "Mystery"],
  ImageTags: { Primary: "p", Logo: "l" },
  BackdropImageTags: ["b"],
  ChildCount: 3,
  People: cast,
  Studios: [{ Name: "Nordstern Film", Id: "st2" }],
  UserData: { UnplayedItemCount: 5 },
});

const season = (seriesIdx, n) => ({
  Id: `z${seriesIdx}_${n}`,
  Name: `Staffel ${n}`,
  Type: "Season",
  IndexNumber: n,
  SeriesId: `s${seriesIdx}`,
  SeriesName: shows[seriesIdx % shows.length],
  ProductionYear: 2016 + n,
  ImageTags: { Primary: "p" },
  UserData: {},
});

const seasonEpisode = (seriesIdx, n, e) => ({
  ...episode(seriesIdx),
  Id: `x${seriesIdx}_${n}_${e}`,
  Name: ["Ankunft", "Der Leuchtturm", "Ebbe", "Im Nebel", "Das Logbuch", "Gegenwind", "Unter Deck", "Die Bucht", "Sturmwarnung", "Heimkehr"][e - 1],
  ParentIndexNumber: n,
  IndexNumber: e,
  SeasonId: `z${seriesIdx}_${n}`,
  People: [person(e + 2, "GuestStar"), person(e + 3, "GuestStar")],
  MediaSources: mediaSources,
  UserData: { Played: n === 1 && e < 4, PlayedPercentage: n === 1 && e === 4 ? 40 : 0, PlaybackPositionTicks: n === 1 && e === 4 ? 1e10 : 0 },
});

const genreNames = ["Abenteuer", "Action", "Animation", "Drama", "Fantasy", "Horror", "Komödie", "Krimi", "Mystery", "Science-Fiction", "Thriller"];

const itemById = (id) => {
  if (/^m\d+$/.test(id)) return fullMovie(Number(id.slice(1)));
  if (/^s\d+$/.test(id)) return series(Number(id.slice(1)));
  if (/^z\d+_\d+$/.test(id)) {
    const [a, b] = id.slice(1).split("_").map(Number);
    return season(a, b);
  }
  if (/^x\d+_\d+_\d+$/.test(id)) {
    const [a, b, c] = id.slice(1).split("_").map(Number);
    return seasonEpisode(a, b, c);
  }
  if (/^e\d+$/.test(id)) return { ...episode(Number(id.slice(1))), SeasonId: `z${Number(id.slice(1)) % shows.length}_1` };
  if (/^p\d+$/.test(id)) {
    return { ...person(Number(id.slice(1))), Type: "Person", Role: undefined, ImageTags: { Primary: "p" }, PremiereDate: "1980-04-12T00:00:00Z", ProductionLocations: ["Berlin, Deutschland"], Overview: "Deutsche Schauspielerin, bekannt aus zahlreichen Kino- und Serienproduktionen." };
  }
  if (/^g\d+$/.test(id)) return { Id: id, Name: genreNames[Number(id.slice(1))], Type: "Genre" };
  if (id === "bs1") return { Id: "bs1", Name: "Abenteuer-Sammlung", Type: "BoxSet", Overview: "Alle Teile der Reihe.", ImageTags: { Primary: "p" }, BackdropImageTags: ["b"], UserData: {} };
  const view = views.find((v) => v.Id === id);
  if (view) return { ...view, Type: "CollectionFolder" };
  return fullMovie(0);
};

const numberedMovie = (i) => ({ ...movie(i), Name: `${titles[i % titles.length]}${i >= titles.length ? ` ${Math.floor(i / titles.length) + 1}` : ""}` });

const listItems = (q) => {
  const types = (q.get("IncludeItemTypes") || "Movie").split(",");
  const parent = q.get("ParentId");
  let pool;
  if (types.includes("Episode") && parent && parent.startsWith("s")) {
    pool = [1, 2, 3].flatMap((n) => Array.from({ length: 10 }, (_, e) => seasonEpisode(Number(parent.slice(1)), n, e + 1)));
  } else if (types.includes("Episode")) pool = Array.from({ length: 12 }, (_, i) => episode(i));
  else if (types.includes("Series") && !types.includes("Movie")) pool = Array.from({ length: SHOTS ? shows.length : 23 }, (_, i) => series(i));
  else if (types.includes("BoxSet")) pool = [itemById("bs1"), { ...itemById("bs1"), Id: "bs1", Name: "Helden-Sammlung" }];
  else pool = Array.from({ length: SHOTS ? titles.length : 137 }, (_, i) => numberedMovie(i));
  const letter = q.get("NameStartsWith");
  if (letter) pool = pool.filter((x) => x.Name.toUpperCase().startsWith(letter));
  if (q.get("NameLessThan")) pool = pool.filter((x) => !/^[A-Za-z]/.test(x.Name));
  const sort = q.get("SortBy") || "";
  if (sort.startsWith("Random")) pool = [...pool].sort(() => Math.random() - 0.5);
  else if (sort.startsWith("SortName")) pool = [...pool].sort((a, b) => a.Name.localeCompare(b.Name));
  if ((q.get("SortOrder") || "").startsWith("Descending")) pool.reverse();
  const start = Number(q.get("StartIndex") || 0);
  const limit = Number(q.get("Limit") || pool.length);
  return { Items: pool.slice(start, start + limit), TotalRecordCount: pool.length };
};

const views = [
  { Type: "CollectionFolder", Id: "lib1", Name: "Filme", CollectionType: "movies" },
  { Type: "CollectionFolder", Id: "lib2", Name: "Serien", CollectionType: "tvshows" },
  { Type: "CollectionFolder", Id: "lib3", Name: "Sammlungen", CollectionType: "boxsets" },
];

const json = (res, data, status = 200) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(inEnglish(JSON.stringify(data)));
};

/** Gezeichnete Landschaft je Titel: Himmel, Sonne oder Mond, Sterne, Bergketten oder Skyline. Immer gleich für dieselbe ID. */
const SKIES = [
  ["#0b1033", "#3b2a7a", "#ff8f6b"], ["#1a0b2e", "#7b1e5b", "#ffb36b"], ["#03202f", "#0f5f6e", "#9be7c4"], ["#101820", "#2b4a6f", "#d9e6f2"],
  ["#2b0a12", "#a3312a", "#ffd27a"], ["#071a12", "#1f6b46", "#f1e58a"], ["#140b3d", "#4a3fc4", "#7fd1ff"], ["#1c1512", "#8a5a2b", "#ffe0a8"],
];
const svg = (id, type) => {
  const seedText = id.startsWith("x") ? id : id.replace(/^e(\d+)$/, (_, d) => `s${d % shows.length}`);
  let seed = [...seedText].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 4; i += 1) rnd();
  const label = id.startsWith("m") ? titles[Number(id.slice(1)) % titles.length] : /^s\d+$/.test(id) ? shows[Number(id.slice(1)) % shows.length] : "";
  if (type === "Logo") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(300, label.length * 74)}" height="180"><text x="4" y="128" font-family="Georgia, serif" font-size="126" font-weight="bold" fill="#fff" textLength="${Math.max(280, label.length * 72)}">${label.replace("&", "&amp;")}</text></svg>`;
  }
  const portrait = type === "Primary" && !/^[xe]/.test(id);
  const [w, h] = portrait ? [400, 600] : [1280, 720];
  const sky = SKIES[Math.floor(rnd() * SKIES.length)];
  const horizon = h * (0.62 + rnd() * 0.1);
  const sunX = w * (0.2 + rnd() * 0.6);
  const sunR = h * (0.07 + rnd() * 0.1);
  const stars = Array.from({ length: 60 }, () => `<circle cx="${(rnd() * w).toFixed(0)}" cy="${(rnd() * horizon * 0.7).toFixed(0)}" r="${(0.5 + rnd() * 1.6).toFixed(1)}" fill="#fff" opacity="${(0.2 + rnd() * 0.6).toFixed(2)}"/>`).join("");
  const ridge = (base, height, steps) => {
    const points = [`0,${h}`];
    for (let i = 0; i <= steps; i += 1) points.push(`${((i / steps) * w).toFixed(0)},${(base - rnd() * height).toFixed(0)}`);
    return `${points.join(" ")} ${w},${h}`;
  };
  const city = rnd() > 0.6;
  const skyline = city
    ? Array.from({ length: 26 }, (_, i) => {
        const x = (i / 26) * w;
        const height = h * (0.06 + rnd() * 0.22);
        return `<rect x="${x.toFixed(0)}" y="${(horizon - height + h * 0.08).toFixed(0)}" width="${(w / 24).toFixed(0)}" height="${h}" fill="${sky[0]}"/>${rnd() > 0.4 ? `<rect x="${(x + w / 90).toFixed(0)}" y="${(horizon - height + h * 0.11).toFixed(0)}" width="${(w / 160).toFixed(0)}" height="${(h / 60).toFixed(0)}" fill="${sky[2]}" opacity="0.8"/>` : ""}`;
      }).join("")
    : `<polygon points="${ridge(horizon, h * 0.26, 7)}" fill="${sky[1]}" opacity="0.75"/><polygon points="${ridge(horizon + h * 0.08, h * 0.18, 11)}" fill="${sky[0]}" opacity="0.8"/>`;
  const words = label ? label.split(" ") : [];
  const lines = words.reduce((out, word) => {
    if (out.length && (out[out.length - 1] + word).length < 11) out[out.length - 1] += ` ${word}`;
    else out.push(word);
    return out;
  }, []);
  const title = portrait && label
    ? lines.map((line, i) => `<text x="200" y="${142 + i * 46}" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="${Math.min(46, 620 / Math.max(line.length, 8)).toFixed(0)}" letter-spacing="1" fill="#fff">${line.replace("&", "&amp;")}</text>`).join("")
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="0.55" stop-color="${sky[1]}"/><stop offset="0.8" stop-color="${sky[2]}"/></linearGradient>
    <radialGradient id="s"><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="${sky[2]}"/><stop offset="1" stop-color="${sky[2]}" stop-opacity="0"/></radialGradient>
    <linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${stars}
    <circle cx="${sunX.toFixed(0)}" cy="${(horizon - h * 0.16).toFixed(0)}" r="${(sunR * 2.6).toFixed(0)}" fill="url(#s)"/>
    ${skyline}<polygon points="${ridge(h * 0.93, h * 0.08, 14)}" fill="#05060c" opacity="0.92"/>
    <rect width="100%" height="100%" fill="url(#d)"/>${title}</svg>`;
};

// Der Aufruf mit „profile“ schaltet „Wer schaut?“ ein (dazu test/raum starten). Angemeldet wird dann über den Browserspeicher wie bei Jellyfin.
const PROFILES = process.argv.includes("profile");
const signIn = `<script>
  if (${PROFILES}) {
    if (!localStorage.getItem("jellyfin_credentials") && !/abgemeldet/.test(location.search)) localStorage.setItem("jellyfin_credentials", JSON.stringify({ Servers: [{ Id: "srv", UserId: "1".repeat(32), AccessToken: "admin", DateLastAccessed: 1 }] }));
    let own = (JSON.parse(localStorage.getItem("jellyfin_credentials") || "{}").Servers || [{}])[0];
    // Mit „?abgemeldet“: Anmelden wie Jellyfin, ohne Neuladen.
    window.mockLogin = (UserId, AccessToken) => {
      own = { Id: "srv", UserId, AccessToken, DateLastAccessed: 1 };
      localStorage.setItem("jellyfin_credentials", JSON.stringify({ Servers: [own] }));
      history.pushState(null, "", "#/home");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    ApiClient.accessToken = () => own.AccessToken;
    ApiClient.getCurrentUserId = () => own.UserId;
    ApiClient.logout = async () => localStorage.removeItem("jellyfin_credentials");
  }
</script>`;

/** Ladebildschirm im Seitenkopf, direkt aus SkyfinTag.cs: Die Verkettung dort ist auch gültiges JavaScript. */
const bootHead = () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/Jellyfin.Plugin.Skyfin/Injection/SkyfinTag.cs"), "utf8");
  const part = /return head\s*\+ ("<style data-skyfin-boot=\\"home[\s\S]*?)\+ script;/.exec(source)[1];
  return new Function("basePath", "login", `return (${part});`)("/Skyfin", "");
};
const indexHtml = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Skyfin Test</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons">
${SHOTS ? "<style>*,*::before,*::after{transition:none!important;animation-duration:0s!important}</style>" : ""}
<style>.hide{display:none!important}body{margin:0;background:#101010;font-family:system-ui,Segoe UI,Roboto,sans-serif;color:#fff}
.skinHeader{position:fixed;top:0;left:0;right:0;height:64px;background:#222;z-index:999}</style>
<script>
  window.ApiClient = {
    accessToken: () => "test", getCurrentUser: () => Promise.resolve({ Id: "u1", Name: "Alex", Configuration: { AudioLanguagePreference: "ger" }, Policy: { IsAdministrator: true } }), getCurrentUserId: () => "u1", serverAddress: () => location.origin,
    serverId: () => "srv", deviceId: () => "dev", deviceName: () => "Test", appName: () => "Test", appVersion: () => "1",
  };
</script>
${PROFILES ? bootHead() : ""}
${signIn}
<script defer src="/Skyfin/skyfin.js"></script>
<script>
  // ?osd zeigt die nachgebaute Player-Leiste, ?osd=liste öffnet dazu „Als Nächstes“.
  const osd = new URLSearchParams(location.search).get("osd");
  if (osd !== null) addEventListener("load", () => {
    document.head.append(Object.assign(document.createElement("script"), { src: "/mock/osd.js" }));
    if (osd === "liste") setTimeout(() => document.querySelector(".skyfin-pn-card").click(), 12000);
  });
</script>
</head><body><div class="skinHeader">Jellyfin-Kopfleiste</div><div class="skinBody" style="min-height:200vh"><div style="border:2px solid red;height:190vh">Jellyfin-Seite</div></div><header class="MuiAppBar-root" style="position:fixed;top:0;left:0;right:0;height:48px;background:#333;z-index:1100">MUI-Leiste</header><div id="indexPage"><div id="homeTab"></div></div></body></html>`;

http
  .createServer(function handle(req, res) {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const p = url.pathname;
    // Cookie „traege=100“: Antwortzeiten wie bei einem echten Server, schwere Abfragen dauern ein Mehrfaches (siehe test/start-test.js).
    const lag = !res.lagged && /traege=(\d+)/.exec(req.headers.cookie || "");
    if (lag && /^\/(Users|UserViews|UserItems|Items|Shows|Genres|Studios|DisplayPreferences|Persons|LiveTv|Skyfin\/(config|top|collection|cinema|upcoming|titles))/i.test(p) && !/\/Images\//.test(p)) {
      res.lagged = true;
      const query = url.searchParams;
      const heavy = /Episode/.test(query.get("IncludeItemTypes") || "") || /NextUp/.test(p) ? 4 : /Random/.test(query.get("SortBy") || "") ? 3 : /Latest|Resume|Genres|Studios/.test(p) ? 2 : 1;
      return void setTimeout(() => handle(req, res), Number(lag[1]) * heavy);
    }
    if (p.startsWith("/Videos/") || p.startsWith("/mock/transcode")) return require("./raum/jellyfin")(req, res, url);
    // Gruppenraum: läuft als echter Plugin-Code in test/raum (Port 8101, „dotnet run --project test/raum“).
    if (/^\/Skyfin\/(rooms|profiles|wishes)/.test(p) || p === "/mock/wunsch-da") {
      const target = p === "/Skyfin/rooms" ? `${p}?itemId=${"0".repeat(31)}${url.searchParams.get("itemId") === "m11" ? 1 : 2}` : req.url;
      const forward = http.request({ host: "127.0.0.1", port: 8101, path: target, method: req.method, headers: req.headers }, (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
        answer.on("error", () => res.destroy());
      });
      forward.on("error", () => (res.headersSent ? res.destroy() : json(res, {}, 502)));
      res.on("close", () => forward.destroy());
      // Cookie „langsam=1500“: Die Bildschirmzeit antwortet so viel später (bleibt der Ladebildschirm solange stehen?).
      const slow = /^\/Skyfin\/profiles(\/screen)?$/.test(p) && req.method === "GET" && /langsam=(\d+)/.exec(req.headers.cookie || "");
      if (slow) return void setTimeout(() => req.pipe(forward), Number(slow[1]));
      return req.pipe(forward);
    }
    // Ablage für das Testvideo aus test/raum/testvideo.html.
    if (p === "/mock/testvideo") {
      if (req.method === "POST") {
        const name = url.searchParams.get("name");
        if (!/^(testvideo\.webm|-?\d+\.mp4)$/.test(name)) return json(res, {}, 400);
        const folder = path.join(__dirname, "raum", "video");
        fs.mkdirSync(folder, { recursive: true });
        return req.pipe(fs.createWriteStream(path.join(folder, name))).on("finish", () => json(res, {}));
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(fs.readFileSync(path.join(__dirname, "raum", "testvideo.html")));
    }
    if (p === "/" || p === "/web/" || p === "/web/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(indexHtml);
    }
    if (p === "/Skyfin/avatars") return json(res, ["Mix", "Film", "Games"].flatMap((group) => fs.readdirSync(path.join(WEB, "avatars", group)).map((name) => `${group}/${name.slice(0, -5)}`)));
    const avatar = /^\/Skyfin\/avatars\/(\w+)\/([^/\\]+\.webp)$/.exec(decodeURIComponent(p));
    if (avatar) {
      res.writeHead(200, { "Content-Type": "image/webp" });
      return res.end(fs.readFileSync(path.join(WEB, "avatars", avatar[1], avatar[2])));
    }
    if (p === "/Skyfin/logo.png" || p === "/Skyfin/login.jpg") {
      res.writeHead(200, { "Content-Type": p.endsWith("png") ? "image/png" : "image/jpeg" });
      return res.end(fs.readFileSync(path.join(WEB, p.slice(8))));
    }
    if (p === "/Skyfin/cinema" || p === "/Skyfin/streaming" || p === "/Skyfin/upcoming-episodes") return json(res, []);
    if (p === "/Skyfin/top") return json(res, { movies: ["m5", "m1", "m38", "m12", "m7", "m20", "m3", "m44", "m9", "m15", "m30"], series: ["s1", "s0", "s3", "s2"] });
    if (p === "/Skyfin/ratings") return json(res, { imdb: 7.8, votes: 48211, tomatoes: 91, metacritic: 74 });
    const asset = p.match(/^\/Skyfin\/(skyfin\.js|skyfin\.css)$/);
    if (asset) {
      res.writeHead(200, { "Content-Type": asset[1].endsWith(".js") ? "application/javascript" : "text/css", "Cache-Control": "no-store" });
      return res.end(fs.readFileSync(path.join(WEB, asset[1])));
    }
    if (p === "/Skyfin/status") return json(res, { version: /version: "([\d.]+)"/.exec(fs.readFileSync(path.join(WEB, "skyfin.js"), "utf8"))[1], lastMiddlewareInjection: "gerade eben", filePatch: "nicht nötig" });
    if (p === "/mock/config") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(require("./config-page")());
    }
    // Nachgebaute Player-Bedienleiste: im Browser mit <script src="/mock/osd.js"> einblenden.
    if (p === "/mock/osd.js") {
      res.writeHead(200, { "Content-Type": "application/javascript", "Cache-Control": "no-store" });
      return res.end(inEnglish(fs.readFileSync(path.join(__dirname, "osd.js"), "utf8")));
    }
    if (p === "/Skyfin/theme.css") {
      res.writeHead(200, { "Content-Type": "text/css" });
      return res.end(fs.readFileSync(path.join(WEB, "skyfin-theme.css")));
    }
    if (p === "/Skyfin/titles") {
      const ids = (url.searchParams.get("ids") || "").split(",").filter(Boolean);
      const all = new Set([...ids, ...shows.map((_, i) => `s${i}`)]);
      return json(res, { items: Object.fromEntries([...all].map((id) => [id, translated(id)])), pending: [] });
    }
    if (p === "/Skyfin/titles/search") {
      const term = (url.searchParams.get("term") || "").toLowerCase();
      return json(res, titlesEn.flatMap((name, i) => (name.toLowerCase().includes(term) ? [`m${i}`] : [])));
    }
    const lang = /^\/Skyfin\/lang\/([a-z]{2})\.json$/.exec(p);
    if (lang) {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(fs.readFileSync(path.join(WEB, "lang", `${lang[1]}.json`)));
    }
    if (p === "/Skyfin/config") {
      let overlay = {};
      try {
        overlay = JSON.parse(fs.readFileSync(path.join(__dirname, "dev-config.json"), "utf8"));
      } catch {}
      return json(res, { themeMode: "None", sliderIntervalSeconds: 5, uiLanguage: "de", groupRooms: true, topRow: "Top", wishes: true, profiles: PROFILES, languages: ["de", ...fs.readdirSync(path.join(WEB, "lang")).map((name) => name.slice(0, 2))].sort(), titleTranslation: "All", metadataLanguages: ["de"], ...overlay, ...(/klassisch=1/.test(req.headers.cookie || "") && { detailLayout: "Classic" }), ...(/kinder=1/.test(req.headers.cookie || "") && { kidsMode: "On", kidsMaxAge: 6 }), ...(ENGLISH && { uiLanguage: "en", metadataLanguages: ["en"] }), version: String(Date.now()) });
    }
    // Avatar eines Profils: Das Kennzeichen ist sein Name, siehe TestAccounts.
    const face = /^\/Users\/\w+\/Images\/Primary$/.test(p) && /^(\w+)\/([^/\\]+)$/.exec(url.searchParams.get("tag") || "");
    if (face) {
      res.writeHead(200, { "Content-Type": "image/webp" });
      return res.end(fs.readFileSync(path.join(WEB, "avatars", face[1], `${face[2]}.webp`)));
    }
    const img = p.match(/^\/(?:Items|Users)\/([^/]+)\/Images\/(\w+)/);
    if (img) {
      // Wie Jellyfin: mit „tag“ darf der Browser das Bild behalten.
      res.writeHead(200, { "Content-Type": "image/svg+xml", "Access-Control-Allow-Origin": "*", ...(url.searchParams.get("tag") && { "Cache-Control": "public, max-age=31536000" }) });
      return res.end(svg(img[1], img[2]));
    }
    if (p === "/Sessions") return json(res, [{ Id: "sess1" }]);
    if (p === "/Sessions/sess1/Playing") {
      lastPlayCommand = Object.fromEntries(url.searchParams);
      res.writeHead(204);
      return res.end();
    }
    // Bildschirmzeit: darf vor der Sperre nie die Seite zeigen. Braucht „skyfin-profile“ und „skyfin-raum“; Ergebnis in window.__out.
    if (p === "/mock/frueh-test.js" || p === "/mock/start-test.js" || p === "/mock/seiten-test.js") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(fs.readFileSync(path.join(__dirname, path.basename(p))));
    }
    if (p === "/mock/last-play") return json(res, lastPlayCommand);
    if (p === "/UserViews") return json(res, { Items: views });
    if (p === "/Users/Me") return json(res, { Name: "Alex", Policy: { IsAdministrator: true } });
    if (p === "/System/Info/Public") return json(res, { ServerName: "Skyfin", Version: "12.1.0" });
    if (p.startsWith("/DisplayPreferences") && url.searchParams.get("client") === "Skyfin") {
      global.skyfinPrefs = global.skyfinPrefs || { Id: "skyfin", Client: "Skyfin", CustomPrefs: {} };
      if (req.method === "POST") {
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          try {
            global.skyfinPrefs = JSON.parse(body);
          } catch (error) {
            /* ungültiger Body: alten Stand behalten */
          }
          res.writeHead(204);
          res.end();
        });
        return;
      }
      return json(res, global.skyfinPrefs);
    }
    if (p.startsWith("/DisplayPreferences")) return json(res, {}, 404);
    if (p === "/UserItems/Resume") return json(res, { Items: [movie(1), episode(0), episode(1), movie(5)] });
    if (p === "/Shows/NextUp") return json(res, { Items: [episode(2), episode(3), episode(4)] });
    if (p === "/Items/Latest") {
      const parent = url.searchParams.get("ParentId");
      return json(res, parent === "lib2" ? shows.map((_, i) => episode(i)) : Array.from({ length: 14 }, (_, i) => movie(i + 2)));
    }
    if (p === "/Items" && url.searchParams.get("Ids")) {
      // Wie in Jellyfin: dieselben Angaben wie in den Listen.
      const items = url.searchParams.get("Ids").split(",").map((id) => (/^m\d+$/.test(id) ? numberedMovie(Number(id.slice(1))) : itemById(id))).filter((item) => item && item.Name);
      return json(res, { Items: items, TotalRecordCount: items.length });
    }
    // Cookie „genrelangsam=600“: Genre-Abfragen dauern so lange wie bei einer großen Bibliothek.
    const slowGenres = (p === "/Genres" || url.searchParams.get("GenreIds")) && /genrelangsam=(\d+)/.exec(req.headers.cookie || "");
    if (slowGenres) {
      const answer = p === "/Genres" ? { Items: genreNames.map((Name, i) => ({ Id: `g${i}`, Name, Type: "Genre" })) } : listItems(url.searchParams);
      return void setTimeout(() => json(res, answer), Number(slowGenres[1]));
    }
    if (p === "/Items") return json(res, listItems(url.searchParams));
    const showMatch = p.match(/^\/Shows\/s(\d+)\/(Seasons|Episodes)$/);
    if (showMatch) {
      const idx = Number(showMatch[1]);
      if (showMatch[2] === "Seasons") return json(res, { Items: [1, 2, 3].map((n) => season(idx, n)) });
      const seasonId = url.searchParams.get("SeasonId") || `z${idx}_1`;
      const n = Number(seasonId.split("_")[1] || 1);
      const limit = Number(url.searchParams.get("Limit") || 10);
      // Player: ab einer bestimmten Folge, auch über das Ende der Staffel hinaus.
      const start = (url.searchParams.get("StartItemId") || "").match(/_(\d+)_(\d+)$/);
      if (start) {
        const first = (Number(start[1]) - 1) * 10 + Number(start[2]) - 1;
        const rest = Math.max(0, Math.min(30 - first, limit));
        return json(res, { Items: Array.from({ length: rest }, (_, e) => seasonEpisode(idx, 1 + Math.floor((first + e) / 10), ((first + e) % 10) + 1)) });
      }
      return json(res, { Items: Array.from({ length: Math.min(10, limit) }, (_, e) => seasonEpisode(idx, n, e + 1)) });
    }
    if (/^\/Items\/[^/]+\/Similar$/.test(p)) return json(res, { Items: Array.from({ length: 10 }, (_, i) => movie(i + 4)) });
    if (/^\/Items\/[^/]+\/SpecialFeatures$/.test(p)) return json(res, [{ ...movie(3), Id: "m3", Name: "Making-of", Type: "Video" }]);
    if (/^\/Items\/[^/]+\/LocalTrailers$/.test(p)) return json(res, [{ ...movie(2), Type: "Trailer" }]);
    if (p === "/Genres") return json(res, { Items: genreNames.map((Name, i) => ({ Id: `g${i}`, Name, Type: "Genre" })) });
    if (p === "/Studios") return json(res, { Items: ["Nordstern Film", "Blauhimmel", "Atelier 9", "Skyfin Pictures", "Leuchtturm"].map((Name, i) => ({ Id: `st${i}`, Name, Type: "Studio" })) });
    if (/^\/Items\/[^/]+$/.test(p)) return json(res, itemById(p.split("/")[2]));
    return json(res, {}, 404);
  })
  .listen(PORT, () => console.log(`Skyfin-Test: http://localhost:${PORT}/web/index.html#/home`));
