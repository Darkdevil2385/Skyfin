// Musik für den Testserver (nur mit „profile“): Interpreten, Alben, Lieder, Playlists, Liedtexte.
// Die Lieder sind kurze, leise Töne, jedes in eigener Höhe, damit sich Übergänge schnell prüfen lassen.

const artists = [
  { Id: "ar0", Name: "Nordlicht Quartett" },
  { Id: "ar1", Name: "Mira Sand" },
  { Id: "ar2", Name: "Die Hafenkapelle" },
  { Id: "ar3", Name: "Kobalt" },
];

const words = ["Polarstern", "Eisblumen", "Nordwind", "Schneelicht", "Weite", "Frostglas", "Lagerfeuer", "Morgengrau", "Leuchtturm", "Brandung", "Kompass", "Ankerplatz", "Dünen", "Treibsand", "Mittagshitze", "Oase", "Fata Morgana", "Abendrot", "Möwen", "Hafenlichter", "Ebbe", "Flut", "Wellenreiter", "Kai 7", "Nebelhorn", "Blaue Stunde", "Neon", "Kobaltblau", "Stromausfall", "Echo", "Mitternacht", "Groove 22", "Funkstille", "Taxi nach Hause", "Letzte Runde"];

// Album: Interpret, Jahr, Lieder je CD.
const albums = [
  { Id: "al0", Name: "Polarnacht", artist: 0, year: 2021, discs: [8] },
  { Id: "al1", Name: "Leuchtfeuer", artist: 0, year: 2023, discs: [6] },
  { Id: "al2", Name: "Sandkorn", artist: 1, year: 2019, discs: [7] },
  { Id: "al3", Name: "Ebbe und Flut", artist: 2, year: 2020, discs: [5, 4] },
  { Id: "al4", Name: "Kobaltblau", artist: 3, year: 2024, discs: [6] },
  { Id: "al5", Name: "Mitternachtsfunk", artist: 3, year: 2022, discs: [5], guest: 1 },
];

const ref = (i) => ({ Id: artists[i].Id, Name: artists[i].Name });
const TICK = 10_000_000;

const tracks = [];
albums.forEach((album, a) => {
  let n = 0;
  album.discs.forEach((count, d) => {
    for (let i = 1; i <= count; i++) {
      const seconds = 24 + ((a * 7 + n * 5) % 17);
      const guest = album.guest != null && i % 2 === 0;
      tracks.push({
        Id: `t${a}_${n}`,
        Name: words[(a * 6 + n) % words.length],
        Type: "Audio",
        MediaType: "Audio",
        Album: album.Name,
        AlbumId: album.Id,
        AlbumArtist: artists[album.artist].Name,
        AlbumArtists: [ref(album.artist)],
        Artists: guest ? [artists[album.artist].Name, artists[album.guest].Name] : [artists[album.artist].Name],
        ArtistItems: guest ? [ref(album.artist), ref(album.guest)] : [ref(album.artist)],
        IndexNumber: i,
        ParentIndexNumber: d + 1,
        RunTimeTicks: seconds * TICK,
        ProductionYear: album.year,
        AlbumPrimaryImageTag: "p",
        UserData: { IsFavorite: n === 2, Played: false, PlayCount: 0 },
        tone: 220 * Math.pow(2, ((a * 3 + n * 2) % 12) / 12),
        seconds,
      });
      n++;
    }
  });
});

const clean = ({ tone, seconds, ...rest }) => rest;
const songsOf = (albumId) => tracks.filter((t) => t.AlbumId === albumId);

const albumItem = (album) => ({
  Id: album.Id,
  Name: album.Name,
  Type: "MusicAlbum",
  AlbumArtist: artists[album.artist].Name,
  AlbumArtists: [ref(album.artist)],
  Artists: [artists[album.artist].Name],
  ProductionYear: album.year,
  RunTimeTicks: songsOf(album.Id).reduce((sum, t) => sum + t.RunTimeTicks, 0),
  ChildCount: songsOf(album.Id).length,
  ImageTags: { Primary: "p" },
  UserData: { IsFavorite: album.Id === "al2", Played: false },
});

const artistItem = (i) => ({
  ...ref(i),
  Type: "MusicArtist",
  ImageTags: { Primary: "p" },
  Overview: `${artists[i].Name} spielt seit Jahren in kleinen Clubs zwischen Hamburg und Kopenhagen.`,
  UserData: { IsFavorite: i === 1 },
});

const playlists = [
  { Id: "pl0", Name: "Lieblingslieder", songs: ["t0_0", "t2_1", "t4_3", "t3_6", "t1_2", "t5_1", "t2_4", "t0_5"] },
  { Id: "pl1", Name: "Zum Einschlafen", songs: ["t0_3", "t2_0", "t3_2", "t1_5", "t0_7"] },
];

const playlistItem = (list) => ({
  Id: list.Id,
  Name: list.Name,
  Type: "Playlist",
  MediaType: "Audio",
  ChildCount: list.songs.length,
  RunTimeTicks: list.songs.reduce((sum, id) => sum + tracks.find((t) => t.Id === id).RunTimeTicks, 0),
  ImageTags: { Primary: "p" },
  UserData: {},
});

const byId = (id) => {
  const song = tracks.find((t) => t.Id === id);
  if (song) return clean(song);
  const album = albums.find((a) => a.Id === id);
  if (album) return albumItem(album);
  const artist = artists.findIndex((a) => a.Id === id);
  if (artist >= 0) return artistItem(artist);
  const list = playlists.find((l) => l.Id === id);
  if (list) return playlistItem(list);
  return null;
};

const MUSIC_TYPES = /MusicAlbum|Audio|Playlist|MusicArtist/;

const page = (pool, q) => {
  const sort = q.get("SortBy") || "";
  if (sort.startsWith("Random")) pool = [...pool].sort(() => Math.random() - 0.5);
  else if (sort.startsWith("SortName") || sort.startsWith("Name")) pool = [...pool].sort((a, b) => a.Name.localeCompare(b.Name, "de"));
  else if (sort.startsWith("DateCreated")) pool = [...pool].reverse();
  if ((q.get("SortOrder") || "").startsWith("Descending") && !sort.startsWith("DateCreated")) pool = [...pool].reverse();
  const letter = q.get("NameStartsWith");
  if (letter) pool = pool.filter((x) => x.Name.toUpperCase().startsWith(letter));
  const start = Number(q.get("StartIndex") || 0);
  const limit = Number(q.get("Limit") || pool.length);
  return { Items: pool.slice(start, start + limit), TotalRecordCount: pool.length };
};

// Synchronisierter Text für das erste Lied, einfacher für ein anderes.
const lyrics = {
  t0_0: { Metadata: { IsSynced: true }, Lyrics: ["Über dem Eis steht ein Stern", "Er leuchtet nur für uns zwei", "Die Nacht ist lang und kalt", "Doch wir sind nicht allein", "", "Polarstern, zeig uns den Weg", "Bis der Morgen kommt", "Polarstern, bleib noch hier", "Bis der Morgen kommt"].map((Text, i) => ({ Text, Start: (1 + i * 2.5) * TICK })) },
  t2_0: { Metadata: { IsSynced: false }, Lyrics: ["Ein Korn im Wind", "Ein Lied im Sand", "Wir bauen Burgen", "Mit bloßer Hand", "", "Und kommt die Flut", "Dann bauen wir neu"].map((Text) => ({ Text })) },
};

// WAV-Dateien einmal erzeugen und behalten.
const waves = new Map();
const wav = (song) => {
  if (waves.has(song.Id)) return waves.get(song.Id);
  const rate = 22050;
  const samples = rate * song.seconds;
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    // Leise, mit sanftem Ein- und Ausblenden und einem langsamen Pulsieren.
    const fade = Math.min(1, t / 0.4, (song.seconds - t) / 0.6);
    const pulse = 0.65 + 0.35 * Math.sin(2 * Math.PI * 1.5 * t);
    const value = Math.sin(2 * Math.PI * song.tone * t) * 0.6 + Math.sin(2 * Math.PI * song.tone * 1.5 * t) * 0.25;
    data.writeInt16LE(Math.round(value * fade * pulse * 0.18 * 32767), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVE", 8);
  head.write("fmt ", 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36); head.writeUInt32LE(data.length, 40);
  const file = Buffer.concat([head, data]);
  waves.set(song.Id, file);
  return file;
};

// Radio: Testsender mit Stichwörtern; ihr Datenstrom ist ein langer leiser Ton vom Testserver.
const radioNames = ["Welle Nord", "Radio Kobalt", "Hafenfunk", "Pop 24", "Rockstation", "Nachrichten Aktuell", "Jazz Lounge", "Klassik Radio Test", "Schlagerwelle", "Dance FM", "Hip-Hop Hits", "Achtziger Radio", "Chillout Zone", "Oldie Express", "Kinderfunk", "Stadtradio", "Inselwelle", "Morgenmagazin", "Nachtexpress", "Weltempfänger", ...Array.from({ length: process.env.MOCK_SHOTS ? 0 : 24 }, (_, i) => `Testfunk ${i + 1}`)];
const radioTags = ["pop", "rock", "news", "jazz", "classical", "schlager", "dance", "hip-hop", "80s", "chillout", "oldies", "kids"];
const fitting = ["pop, rock", "pop, dance", "oldies, jazz", "pop", "rock", "news", "jazz, chillout", "classical", "schlager", "dance", "hip-hop", "80s, pop", "chillout", "oldies", "kids", "pop, news", "oldies", "news", "rock", "news, classical"];
// Logos, wie Sender sie wirklich haben: weiß oder dunkel auf durchsichtig, voll gefüllt, winzig.
const logos = {};
const logo = (k) => {
  if (logos[k]) return logos[k];
  const zlib = require("zlib");
  const [size, back, front] = [[220, [0, 0, 0, 0], [255, 255, 255, 255]], [220, [0, 0, 0, 0], [20, 24, 40, 255]], [220, [226, 0, 43, 255], [255, 255, 255, 255]], [32, [0, 90, 200, 255], [255, 220, 0, 255]]][k];
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [a, b] = [x / size - 0.5, y / size - 0.5];
    const ring = Math.hypot(a, b);
    Buffer.from((ring < 0.36 && ring > 0.24) || (Math.abs(a) < 0.05 && Math.abs(b) < 0.24) ? front : back).copy(rows, y * (size * 4 + 1) + 1 + x * 4);
  }
  const part = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [head, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    head.writeUInt32BE(data.length); sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([head, body, sum]);
  };
  const info = Buffer.alloc(13);
  info.writeUInt32BE(size, 0); info.writeUInt32BE(size, 4); info[8] = 8; info[9] = 6;
  return (logos[k] = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", info), part("IDAT", zlib.deflateSync(rows)), part("IEND", Buffer.alloc(0))]));
};
const stations = (host) =>
  radioNames.map((name, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    name,
    url: `http://${host}/mock/radio/${i}`,
    favicon: i % 6 === 1 ? "" : i % 6 === 5 ? `http://${host}/Items/st${i}/Images/Primary?format=png&fillWidth=200&fillHeight=200` : `http://${host}/mock/logo/${[0, 0, 1, 2, 3][i % 6]}.png?${i}`,
    country: i % 5 === 4 ? "Austria" : "Germany",
    countryCode: i % 5 === 4 ? "AT" : "DE",
    tags: (process.env.MOCK_SHOTS && fitting[i]) || [radioTags[i % radioTags.length], radioTags[(i + 3) % radioTags.length]].join(", "),
    codec: "MP3",
    bitrate: 128,
    hls: false,
    clicks: (37 * i) % 101,
  }));
const radioFavorites = [];
const radioClicks = [];

/** Beantwortet Musik-Anfragen; false, wenn die Anfrage nichts mit Musik zu tun hat. */
module.exports = (req, res, url, p, json) => {
  const q = url.searchParams;
  const picture = /^\/mock\/logo\/(\d)\.png$/.exec(p);
  if (picture) return res.writeHead(200, { "Content-Type": "image/png" }), res.end(logo(Number(picture[1]))), true;
  const radioStream = /^\/mock\/radio\/(\d+)$/.exec(p);
  if (radioStream) {
    // Fragt der Player danach, nennt der Sender wie ein echter seine Titel im Datenstrom (ICY).
    if (req.headers["icy-metadata"] === "1") {
      const number = Number(radioStream[1]);
      const body = wav({ Id: `radio${number}`, seconds: 90, tone: 180 + number * 15 });
      const every = 16000;
      const titles = number % 4 === 3 ? [] : ["Kobalt - Kobaltblau", "Nordlicht Quartett - Polarnacht", "Unbekannt - Ohne Worte"];
      const parts = [];
      let last = "";
      for (let at = 0, n = 0; at < body.length; at += every, n++) {
        const part = body.subarray(at, at + every);
        parts.push(part);
        if (part.length < every) break;
        const title = titles.length ? titles[Math.floor((at / body.length) * 9) % titles.length] : "";
        const text = title === last ? Buffer.alloc(0) : Buffer.from(`StreamTitle='${title}';`);
        last = title;
        const blocks = Math.ceil(text.length / 16);
        const block = Buffer.alloc(1 + blocks * 16);
        block[0] = blocks;
        text.copy(block, 1);
        parts.push(block);
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "icy-metaint": String(every), "icy-name": radioNames[number] });
      res.end(Buffer.concat(parts));
      return true;
    }
    const file = wav({ Id: `radio${radioStream[1]}`, seconds: 90, tone: 180 + Number(radioStream[1]) * 15 });
    res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": file.length });
    res.end(file);
    return true;
  }
  if (p.startsWith("/Skyfin/spotify/") || p.startsWith("/mock/spotify")) return require("./spotify-mock")(req, res, url, p, json), true;
  if (p.startsWith("/Skyfin/radio/")) {
    const all = stations(req.headers.host);
    if (p === "/Skyfin/radio/stations") {
      let list = all;
      const name = (q.get("q") || "").toLowerCase();
      if (name) list = list.filter((s) => s.name.toLowerCase().includes(name));
      if (q.get("tag")) list = list.filter((s) => s.tags.split(", ").includes(q.get("tag")));
      if (q.get("country")) list = list.filter((s) => s.countryCode === q.get("country"));
      if (q.get("top") === "true") list = [...list].sort((a, b) => b.clicks - a.clicks);
      return json(res, list.slice(0, Number(q.get("limit") || 60)).map(({ clicks, ...rest }) => rest)), true;
    }
    if (p === "/Skyfin/radio/countries") return json(res, [["US", 12000], ["DE", 6800], ["FR", 3100], ["AT", 400], ["CH", 500], ["GB", 2000], ["IT", 1700]].map(([code, count]) => ({ code, count }))), true;
    if (p === "/Skyfin/radio/lyrics") {
      const title = q.get("title") || "";
      return json(res, { text: title === "Ohne Worte" ? "" : Array.from({ length: 30 }, (_, i) => (i % 5 === 4 ? "" : `Testzeile ${i + 1} von ${title}`)).join("\n") }), true;
    }
    if (p === "/Skyfin/radio/favorites" && req.method === "GET") return json(res, radioFavorites), true;
    if (p === "/Skyfin/radio/favorites" && req.method === "POST") {
      let body = "";
      req.on("data", (part) => (body += part));
      req.on("end", () => {
        const station = JSON.parse(body || "{}");
        const at = radioFavorites.findIndex((s) => s.id === station.id);
        if (at >= 0) radioFavorites.splice(at, 1);
        radioFavorites.unshift(station);
        json(res, radioFavorites);
      });
      return true;
    }
    const gone = /^\/Skyfin\/radio\/favorites\/(.+)$/.exec(p);
    if (gone && req.method === "DELETE") {
      const at = radioFavorites.findIndex((s) => s.id === gone[1]);
      if (at >= 0) radioFavorites.splice(at, 1);
      return json(res, radioFavorites), true;
    }
    const click = /^\/Skyfin\/radio\/click\/(.+)$/.exec(p);
    if (click) return radioClicks.push(click[1]), res.writeHead(204), res.end(), true;
    if (p === "/mock/radio-clicks") return json(res, radioClicks), true;
  }
  if (p === "/mock/radio-clicks") return json(res, radioClicks), true;
  const audio = /^\/Audio\/([^/]+)\/(universal|stream|Lyrics)/.exec(p);
  if (audio) {
    const song = tracks.find((t) => t.Id === audio[1]);
    if (!song) return json(res, {}, 404), true;
    if (audio[2] === "Lyrics") return json(res, lyrics[song.Id] || {}, lyrics[song.Id] ? 200 : 404), true;
    const file = wav(song);
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    const from = range ? Number(range[1]) : 0;
    const to = range && range[2] ? Number(range[2]) : file.length - 1;
    res.writeHead(range ? 206 : 200, { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Content-Length": to - from + 1, ...(range && { "Content-Range": `bytes ${from}-${to}/${file.length}` }) });
    res.end(file.subarray(from, to + 1));
    return true;
  }
  if (p === "/Artists/AlbumArtists" || p === "/Artists") return json(res, page(artists.map((_, i) => artistItem(i)), q)), true;
  const list = /^\/Playlists\/([^/]+)\/Items$/.exec(p);
  if (list) {
    const found = playlists.find((l) => l.Id === list[1]);
    return json(res, page(found ? found.songs.map((id) => clean(tracks.find((t) => t.Id === id))) : [], new URLSearchParams())), true;
  }
  if (p === "/Items/Latest" && q.get("ParentId") === "lib5") return json(res, albums.map(albumItem).reverse()), true;
  const one = /^\/Items\/([^/]+)$/.exec(p);
  if (one && byId(one[1])) return json(res, byId(one[1])), true;
  if (p === "/Items" && q.get("Ids")) {
    const ids = q.get("Ids").split(",");
    if (!ids.every(byId)) return false;
    return json(res, { Items: ids.map(byId), TotalRecordCount: ids.length }), true;
  }
  if (p !== "/Items") return false;
  const types = q.get("IncludeItemTypes") || "";
  const parent = q.get("ParentId") || "";
  const artist = q.get("ArtistIds") || q.get("AlbumArtistIds") || "";
  const musical = MUSIC_TYPES.test(types) || parent === "lib5" || /^(al|pl)\d/.test(parent) || /^ar\d/.test(artist);
  if (!musical) return false;
  if (/^al\d/.test(parent)) return json(res, { Items: songsOf(parent).map(clean), TotalRecordCount: songsOf(parent).length }), true;
  if (types.includes("Playlist")) return json(res, page(playlists.map(playlistItem), q)), true;
  if (types.includes("Audio")) {
    const pool = tracks.filter((t) => !artist || t.ArtistItems.some((a) => a.Id === artist)).map(clean);
    return json(res, page(pool, q)), true;
  }
  // Alben, auch die eines Interpreten.
  const pool = albums.filter((a) => !artist || artists[a.artist].Id === artist || (a.guest != null && artists[a.guest].Id === artist)).map(albumItem);
  return json(res, page(pool, q)), true;
};

module.exports.wav = wav;
