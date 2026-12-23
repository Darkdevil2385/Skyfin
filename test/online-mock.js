// Podcasts, Mediatheken und „Läuft auch bei“ für den Testserver. Gleiche Antworten wie der echte Server, nur erfunden.
// /mock/online?podcasts=0|1&mediathek=0|1&streamingHint=0|1&spotify=0|1&radio=0|1 schaltet Bereiche ab; blocked=1: Bildschirmzeit ist um.
const flags = {};
let blocked = false;
const reports = [];

const NAMES = ["Morgenkaffee", "Tatort Hinterhof", "Sternenstaub", "Rückblende", "Kurz erklärt", "Lachen am Limit", "Waldgeflüster", "Zahlenspiel", "Auf dem Platz", "Bits und Brötchen", "Märchenkiste", "Zwei Stimmen"];
const shows = (host) => NAMES.map((name, i) => ({ id: String(1000 + i), name, author: `Studio ${i + 1}`, image: i === 4 ? "" : `http://${host}/Items/pod${i}/Images/Primary?format=png&fillWidth=400&fillHeight=400` }));
const episodes = (host, show) =>
  Array.from({ length: show.id === "1003" ? 95 : 12 }, (_, i) => ({
    id: `${show.id}-${i}`,
    title: `Folge ${100 - i}: ${["Der lange Weg", "Was wirklich geschah", "Gäste, Kaffee und eine sehr lange Überschrift, die nicht in eine Zeile passt", "Fragen von euch"][i % 4]}`,
    text: "Worum es in dieser Folge geht, steht hier in zwei, drei Sätzen. Dazu ein paar Hinweise und Quellen zum Nachlesen.",
    date: new Date(Date.UTC(2026, 11, 20) - i * 7 * 86400000).toISOString(),
    length: 90,
    url: i === 0 && real.audio ? real.audio : i === 11 ? `http://${host}/mock/podcast/fehlt` : `http://${host}/mock/podcast/${i}`,
    image: "",
  }));
const subscribed = [];
const heard = new Map();
const tell = (show, episode) => ({ show, episode, position: 0, done: false, ...heard.get(episode.id)?.state });
const mine = () => ({ shows: subscribed, resume: [...heard.values()].filter((one) => one.state.position > 0).reverse().map((one) => ({ show: one.show, episode: one.episode, ...one.state })) });

// Echte Adressen für den Abspieltest: /mock/online?video=<Adresse>&video=<Adresse>&audio=<Adresse>
const real = { video: [], audio: "", images: [] };
const CHANNELS = ["ARD", "ZDF", "ARTE.DE", "3Sat", "KiKA", "ZDF-tivi", "ORF", "SRF", "NDR", "WDR"];
const items = (host) =>
  Array.from({ length: 120 }, (_, i) => ({
    id: `m${i}`,
    channel: CHANNELS[i % CHANNELS.length],
    topic: ["Abendkrimi", "Weltreise", "Nachrichten des Tages", "Die Sendung mit dem langen Namen", "Kulturzeit"][i % 5],
    title: `${["Der Fall am Deich", "Im Land der Seen", "Ausgabe vom Abend", "Warum Vögel singen", "Bühne frei"][i % 5]} (${i + 1})`,
    text: "Eine erfundene Sendung zum Testen.",
    date: 1797800000 - i * 40000,
    length: i % 7 === 6 ? 0 : 1200 + i * 45,
    video: real.video[i] || i === 3 && `http://${host}/mock/podcast/fehlt` || `http://${host}/Videos/media${i}/stream?static=true`,
    small: "",
    page: `https://example.com/sendung/${i}`,
  }));
const saved = new Map();
const seen = new Map();
const media = (item) => ({ item, saved: saved.has(item.id), position: seen.get(item.id)?.position || 0 });

const body = (req) => new Promise((done) => {
  let text = "";
  req.on("data", (part) => (text += part));
  req.on("end", () => done(JSON.parse(text || "{}")));
});

let services = null;

module.exports = (req, res, url, p, json) => {
  const q = url.searchParams;
  const host = req.headers.host;
  const none = (status = 204) => (res.writeHead(status), res.end(), true);
  if (p === "/mock/online") {
    for (const name of ["podcasts", "mediathek", "streamingHint", "spotify", "radio", "music", "musicMine"]) if (q.has(name)) flags[name] = q.get(name) !== "0";
    // Vorgaben für „Läuft auch bei …“: streamsPlace=Header|Details|Off, streamsLook=Full|Logo.
    for (const name of ["streamsPlace", "streamsLook"]) if (q.has(name)) flags[name] = q.get(name);
    if (q.has("dienste")) services = q.get("dienste") === "" ? null : Number(q.get("dienste"));
    if (q.has("video")) real.video = q.getAll("video");
    if (q.has("image")) real.images = q.getAll("image");
    if (q.has("audio")) real.audio = q.get("audio");
    if (q.has("blocked")) blocked = q.get("blocked") === "1";
    return json(res, { flags, blocked, reports: reports.slice(-20) }), true;
  }
  if (p === "/mock/podcast/fehlt") return none(404);
  const sound = /^\/mock\/podcast\/(\d+)$/.exec(p);
  if (sound) {
    const file = require("./music-mock").wav({ Id: `pod${sound[1]}`, seconds: 90, tone: 200 + Number(sound[1]) * 12 });
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    const from = range ? Number(range[1]) : 0;
    const to = range && range[2] ? Number(range[2]) : file.length - 1;
    res.writeHead(range ? 206 : 200, { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Content-Length": to - from + 1, ...(range && { "Content-Range": `bytes ${from}-${to}/${file.length}` }) });
    return res.end(file.subarray(from, to + 1)), true;
  }
  if (p === "/Skyfin/providers") {
    const n = Number(q.get("tmdbId"));
    // /mock/online?dienste=6: so viele Dienste bei jedem Titel, sonst je nach Nummer keiner bis zwei.
    const some = [["Netflix", "/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg"], ["ARD Mediathek", "/97yvRBw1GzX7fXprcF80er19ot.jpg", true], ["Ohne Logo", ""]];
    const count = services === null ? (n % 3 === 2 ? 0 : 1 + (n % 3)) : services;
    return json(res, flags.streamingHint === false ? [] : Array.from({ length: count }, (_, i) => some[i % 3]).map(([name, logo, free]) => ({ name, logo, free: Boolean(free) }))), true;
  }
  const kids = /kinder=1/.test(req.headers.cookie || "") || q.get("kids") === "1";
  if (p.startsWith("/Skyfin/podcasts/")) {
    if (flags.podcasts === false) return none(404);
    const all = shows(host);
    const path = p.slice(17);
    if (path === "shows") {
      const text = (q.get("q") || "").toLowerCase();
      return json(res, text ? all.filter((show) => show.name.toLowerCase().includes(text)) : kids ? all.slice(10, 11) : q.get("genre") ? all.slice(3, 9) : all), true;
    }
    if (path.startsWith("shows/")) {
      const show = all.find((one) => one.id === path.slice(6));
      if (!show) return none(404);
      if (show.id === "1007") return json(res, { reason: "feed" }, 502), true;
      return json(res, { show, text: `${show.name} ist ein erfundener Podcast. ${"Hier steht, worum es geht und wer ihn macht. ".repeat(8)}`, subscribed: subscribed.some((one) => one.id === show.id), episodes: episodes(host, show).map((episode) => tell(show, episode)) }), true;
    }
    if (path === "new") return json(res, subscribed.flatMap((show) => episodes(host, show).slice(0, 5).map((episode) => tell(show, episode)))), true;
    if (path === "mine" && req.method === "GET") return json(res, mine()), true;
    if (path === "mine") return body(req).then((show) => (subscribed.unshift(show), json(res, mine()))), true;
    if (path.startsWith("mine/")) {
      const at = subscribed.findIndex((one) => one.id === path.slice(5));
      if (at >= 0) subscribed.splice(at, 1);
      return json(res, mine()), true;
    }
    if (path === "progress") return body(req).then((sent) => {
      reports.push(sent);
      heard.delete(sent.episode.id);
      if (sent.done || sent.position >= 10) heard.set(sent.episode.id, { show: sent.show, episode: sent.episode, state: { position: sent.done ? 0 : sent.position, done: sent.done === true } });
      none();
    }), true;
    return none(404);
  }
  if (p.startsWith("/Skyfin/mediathek/")) {
    if (flags.mediathek === false) return none(404);
    const path = p.slice(18);
    if (path === "image") {
      const n = Number(/(\d+)$/.exec(q.get("page"))?.[1] || 0);
      return json(res, { image: real.images[n] || (n % 5 === 4 ? "" : n % 5 === 3 ? `http://${host}/mock/podcast/fehlt` : `http://${host}/Items/m${(n % 40) + 1}/Images/Backdrop?tag=x&maxWidth=640`) }), true;
    }
    if (path === "channels") return json(res, kids ? ["KiKA", "ZDF-tivi"] : CHANNELS), true;
    if (path === "items") {
      const text = (q.get("q") || "").toLowerCase();
      const from = Number(q.get("offset") || 0);
      let list = items(host);
      if (kids) list = list.filter((item) => ["KiKA", "ZDF-tivi"].includes(item.channel));
      if (text) list = list.filter((item) => `${item.title} ${item.topic}`.toLowerCase().includes(text));
      if (q.get("channel")) list = list.filter((item) => item.channel === q.get("channel"));
      if (q.get("kind") === "crime") list = list.filter((item) => item.topic === "Abendkrimi");
      return json(res, { items: list.slice(from, from + 50).map(media), next: from + 50 < list.length ? from + 50 : 0 }), true;
    }
    if (path === "mine" && req.method === "GET") return json(res, { saved: [...saved.values()].reverse().map(media), resume: [...seen.values()].filter((one) => one.position > 0).reverse().map((one) => media(one.item)) }), true;
    if (path === "mine" || path === "forget") return body(req).then((item) => (path === "mine" ? saved.set(item.id, item) : saved.delete(item.id), json(res, {}))), true;
    if (path === "progress") return body(req).then((sent) => {
      reports.push(sent);
      seen.delete(sent.item.id);
      if (sent.position >= 5) seen.set(sent.item.id, sent);
      json(res, { blocked });
    }), true;
    return none(404);
  }
  return false;
};
module.exports.flags = flags;
