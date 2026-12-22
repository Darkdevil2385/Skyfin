// Ersatz für Spotify hinter dem Plugin: Antworten in der Form der Web API, mit erfundenen Titeln.
// /mock/spotify?an=0|1 trennt alles oder verbindet ein weiteres Konto, /mock/spotify?geraete=0|1 nimmt die Geräte weg.
let accounts = [];
let account = "";
let stamp = 0;
let player = true;
const keys = [{ id: "k1", name: "Alex" }, { id: "k2", name: "" }];
let there = true;
let active = "";
let playing = false;
let now = null;
let shuffle = false;
let repeat = "off";
let since = 0;
let at = 0;
const spot = () => at + (playing ? Date.now() - since : 0);
const jump = (to) => ((at = to), (since = Date.now()));
const calls = [];

const art = (req, id) => [{ url: `http://${req.headers.host}/Items/${id}/Images/Primary?format=png&fillWidth=300&fillHeight=300`, width: 300, height: 300 }];
const track = (req, i) => ({ type: "track", id: `t${i}`, uri: `spotify:track:t${i}`, name: `Testlied ${i + 1}`, duration_ms: 150000 + i * 7000, explicit: i % 6 === 5, artists: [{ name: `Testband ${(i % 4) + 1}` }], album: { name: `Testalbum ${(i % 9) + 1}`, release_date: "2024-05-01", images: art(req, `sp${i % 9}`) }, external_urls: { spotify: `https://open.spotify.com/track/t${i}` } });
const album = (req, i) => ({ type: "album", id: `a${i}`, uri: `spotify:album:a${i}`, name: `Testalbum ${i + 1}`, artists: [{ name: `Testband ${(i % 4) + 1}` }], images: art(req, `sp${i % 9}`), external_urls: { spotify: `https://open.spotify.com/album/a${i}` } });
const playlist = (req, i) => ({ type: "playlist", id: `p${i}`, uri: `spotify:playlist:p${i}`, name: `Testplaylist ${i + 1}`, owner: { display_name: (accounts.find((one) => one.id === account) || { name: "Alex" }).name }, images: i % 7 === 6 ? null : art(req, `sp${(i + 3) % 9}`), external_urls: { spotify: `https://open.spotify.com/playlist/p${i}` } });

module.exports = (req, res, url, p, json) => {
  const q = url.searchParams;
  if (p === "/mock/spotify") {
    if (q.get("an") === "0") accounts = [];
    if (q.get("an") === "1") {
      const name = ["Alex", "Mia", "Tom"][accounts.length] || `Konto ${accounts.length + 1}`;
      accounts.push({ id: (account = `s${++stamp}`), name, key: keys[(accounts.length) % 2].id });
    }
    if (q.has("player")) player = q.get("player") === "1";
    if (q.has("geraete")) there = q.get("geraete") === "1";
    return json(res, { accounts, account, there, active, playing, now, calls: calls.splice(0) });
  }
  if (p === "/Skyfin/spotify/status") {
    const now = accounts.find((one) => one.id === account) || accounts[0];
    return json(res, { available: true, connected: Boolean(now), player, stamp, accounts, keys, ...(now && { name: now.name, account: now.id }) });
  }
  if (p === "/Skyfin/spotify/login") return calls.push(`login ${url.search}`), json(res, { url: `http://${req.headers.host}/mock/spotify?an=1`, seconds: 600 });
  if (p === "/Skyfin/spotify/logout") {
    accounts = accounts.filter((one) => one.id !== (q.get("account") || account));
    if (!accounts.some((one) => one.id === account)) account = accounts[0] ? accounts[0].id : "";
    return json(res, { connected: accounts.length > 0 });
  }
  if (p === "/Skyfin/spotify/token") return calls.push("token"), json(res, { token: "nur-ein-test" });
  if (p === "/Skyfin/spotify/use") return (account = q.get("account")), json(res, { account });
  let body = "";
  req.on("data", (part) => (body += part));
  req.on("end", () => {
    const path = p.replace("/Skyfin/spotify/api/", "");
    if (req.method !== "GET") calls.push(`${req.method} ${path}${url.search} ${body}`);
    if (!accounts.length) return json(res, { reason: "reconnect" }, 409);
    const from = Number(q.get("offset") || 0);
    const size = Number(q.get("limit") || 20);
    const page = (count, make) => {
      const items = Array.from({ length: Math.max(0, Math.min(size, count - from)) }, (_, i) => make(from + i));
      return json(res, { items, total: count, next: from + size < count ? "weiter" : null });
    };
    if (path === "me/playlists") return page(27, (i) => playlist(req, i));
    if (path === "me/albums") return page(8, (i) => ({ album: album(req, i) }));
    if (path === "me/tracks") return page(45, (i) => ({ track: track(req, i) }));
    if (path === "me/player/recently-played") return json(res, { items: [3, 1, 3, 7, 2].map((i) => ({ track: track(req, i) })) });
    if (path === "search") return json(res, { tracks: { items: [0, 1, 2].map((i) => track(req, i)) }, albums: { items: [0, 1].map((i) => album(req, i)) }, playlists: { items: [null, playlist(req, 0)] } });
    if (path === "playlists/p2/items") return json(res, { reason: "forbidden" }, 403);
    if (/^playlists\/\w+\/items$/.test(path)) return page(64, (i) => ({ item: i === 4 ? null : track(req, i) }));
    if (/^albums\/\w+\/tracks$/.test(path)) return page(11, (i) => ({ ...track(req, i), album: undefined }));
    const devices = there ? [{ id: "d1", name: "Wohnzimmer", is_active: active === "d1", volume_percent: 40, supports_volume: true }, { id: "d2", name: "Handy", is_active: active === "d2" }] : [];
    if (path === "me/player/devices") return json(res, { devices });
    if (path === "me/player" && req.method === "GET") return json(res, now ? { is_playing: playing, shuffle_state: shuffle, repeat_state: repeat, progress_ms: Math.min(spot(), now.duration_ms), item: now, device: devices.find((d) => d.is_active) } : {});
    if (!there) return json(res, { reason: "device" }, 404);
    const data = body ? JSON.parse(body) : {};
    if (path === "me/player/seek") return jump(Number(q.get("position_ms"))), json(res, {});
    if (path === "me/player/shuffle") return (shuffle = q.get("state") === "true"), json(res, {});
    if (path === "me/player/repeat") return (repeat = q.get("state")), json(res, {});
    if (path === "me/player/volume") return json(res, {});
    if (path === "me/player") return (active = data.device_ids[0]), json(res, {});
    if (path === "me/player/play") {
      active = q.get("device_id") || active || "d1";
      const uri = (data.uris && data.uris[0]) || (data.offset && data.offset.uri) || (data.context_uri && "spotify:track:t0");
      if (uri) now = track(req, Number(uri.split(":t").pop()));
      jump(uri ? 0 : at);
      playing = true;
    } else if (path === "me/player/pause") jump(spot()), (playing = false);
    else if (now) jump(0), now = track(req, Math.max(0, Number(now.id.slice(1)) + (path.endsWith("next") ? 1 : -1)));
    json(res, {});
  });
};
