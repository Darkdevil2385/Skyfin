// Nachgebaute Umwandlung von Jellyfin für den Gruppenraum, nach DynamicHlsController und TranscodeManager:
// verlangt den Schlüssel, liefert Teilstücke erst, wenn sie „fertig“ sind, und startet bei weiten Sprüngen neu.
const fs = require("fs");
const path = require("path");
const DIR = path.join(__dirname, "video");
const LENGTH = 6;
const START_MS = 1500; // bis das erste Teilstück fertig ist
const SPEED = 4; // so viel schneller als die Wiedergabe wird umgewandelt
const jobs = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Laufende Umwandlung: first = erstes Teilstück seit dem Start, done = fertige Teilstücke aus allen Anläufen. */
const advance = (job) => {
  const until = job.first + Math.floor((Date.now() - job.startedAt - START_MS) / ((LENGTH * 1000) / SPEED));
  for (let n = job.first; n <= until; n++) job.done.add(n);
  return Math.max(job.first, until);
};

module.exports = async (req, res, url) => {
  const session = url.searchParams.get("playSessionId");
  const send = (status, type, body) => {
    res.writeHead(status, { "Content-Type": type });
    res.end(body);
  };
  if (url.pathname.startsWith("/mock/transcode")) {
    const job = jobs.get(session);
    if (url.pathname.endsWith("/ping") && job) job.pings++;
    if (url.pathname.endsWith("/stop")) {
      if (job) job.stopped = true;
      else jobs.set(session, { stopped: true, starts: [], pings: 0, requests: 0 });
    }
    // Ohne Kennung: Überblick für test.js
    return send(200, "application/json", JSON.stringify([...jobs].map(([id, j]) => ({ id, tracks: j.tracks, starts: j.starts, pings: j.pings, requests: j.requests, stopped: Boolean(j.stopped) }))));
  }
  if (!(req.headers.authorization || "").includes('Token="geheimer-schluessel"')) return send(401, "text/plain", "");
  const subtitle = /\/Subtitles\/(\d+)\/Stream\.vtt$/.exec(url.pathname);
  if (subtitle) {
    // Das Herausholen dauert; Spur 4 so lange, dass der Raum zwischendurch vertrösten muss.
    await wait(subtitle[1] === "4" ? 17000 : 800);
    const time = (s) => new Date(s * 1000).toISOString().slice(11, 23);
    let text = "WEBVTT\n\n";
    for (let s = 0; s < 600; s += 3) text += `${time(s)} --> ${time(s + 2.5)}\n<i>Spur ${subtitle[1]}</i>, Satz ${s}\nzweite Zeile\n\n`;
    return send(200, "text/vtt", text);
  }
  const count = fs.readdirSync(DIR).filter((name) => /^\d+\.mp4$/.test(name)).length;
  if (url.pathname.endsWith("/main.m3u8")) {
    const name = (n, ticks, length) => `hls1/main/${n}.mp4${url.search}&runtimeTicks=${ticks}&actualSegmentLengthTicks=${length}`;
    let text = `#EXTM3U\r\n#EXT-X-PLAYLIST-TYPE:VOD\r\n#EXT-X-VERSION:7\r\n#EXT-X-TARGETDURATION:${LENGTH}\r\n#EXT-X-MEDIA-SEQUENCE:0\r\n#EXT-X-MAP:URI="${name(-1, 0, 0)}"\r\n`;
    for (let n = 0; n < count; n++) text += `#EXTINF:${LENGTH}.000000, nodesc\r\n${name(n, n * LENGTH * 1e7, LENGTH * 1e7)}\r\n`;
    return send(200, "application/vnd.apple.mpegurl", text + "#EXT-X-ENDLIST\r\n");
  }
  const match = /\/hls1\/main\/(-?\d+)\.mp4$/.exec(url.pathname);
  if (!match || !url.searchParams.has("runtimeTicks")) return send(400, "text/plain", "");
  const wanted = Number(match[1]);
  let job = jobs.get(session);
  if (!job) jobs.set(session, (job = { starts: [], done: new Set(), pings: 0, requests: 0 }));
  job.requests++;
  job.tracks = `${url.searchParams.get("audioStreamIndex")}/${url.searchParams.get("subtitleStreamIndex")}`;
  const start = (n) => Object.assign(job, { first: n, startedAt: Date.now() }) && job.starts.push(n);
  const number = Math.max(0, wanted);
  const current = job.startedAt ? advance(job) : null;
  // Den Anfang schreibt ffmpeg gleich zu Beginn jedes Laufs; deshalb startet er keine laufende Umwandlung neu.
  const exists = wanted === -1 ? current !== null : job.done.has(number);
  if (!exists && (wanted === -1 || current === null || number < current || number - current > 24 / LENGTH)) start(number);
  while (wanted === -1 ? !job.done.size : !job.done.has(number)) {
    await wait(50);
    if (res.destroyed) return;
    if (wanted !== -1 && job.first > number) start(number); // ein anderer hat inzwischen woanders neu gestartet
    advance(job);
  }
  const data = fs.readFileSync(path.join(DIR, `${wanted}.mp4`));
  // Wie beim echten ffmpeg: Der Ton liegt durchgehend um den Vorlauf des AAC-Encoders früher und beginnt damit vor null.
  if (wanted >= 0) {
    const at = data.lastIndexOf("tfdt") + 8;
    data.writeBigInt64BE(data.readBigInt64BE(at) - 2048n, at);
  }
  res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": data.length });
  res.end(data);
};
