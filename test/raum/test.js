// Prüft den Gruppenraum mit zwei getrennten Browser-Sitzungen (Edge ohne Fenster): Gleichlauf und Zugriffsschutz.
// Vorher starten: node test/mock-server.js und (im Projektordner) dotnet run --project test/raum
// Aufruf: node test/raum/test.js [Ordner für Bilder]
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://localhost:8097";
const ROOMS = `${BASE}/Skyfin/rooms`;
const shots = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
let shotPrefix = "";
const check = (name, ok, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok    " : "FEHLER"} ${name}${info === "" ? "" : ` (${info})`}`);
};

const openRoom = async (item = "m11") => {
  const r = await fetch(`${ROOMS}?itemId=${item}`, { method: "POST", headers: { Authorization: "Test" } });
  return r.json();
};
const join = (id, body) => fetch(`${ROOMS}/${id}/join`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const cookieOf = (r) => (r.headers.get("set-cookie") || "").split(";")[0];
const status = async (url, options) => {
  const r = await fetch(url, options);
  await r.body?.cancel();
  return r.status;
};

async function access() {
  console.log("Zugriffsschutz");
  check("Raum öffnen ohne Anmeldung abgelehnt", (await status(`${ROOMS}?itemId=x`, { method: "POST" })) === 401);
  const a = await openRoom();
  const page = await (await fetch(`${ROOMS}/${a.id}`)).text();
  const none = await (await fetch(`${ROOMS}/${"0".repeat(32)}`)).text();
  check("Raumseite verrät nichts über den Raum", page === none && !page.includes("Testfilm"));
  for (const part of ["video", "events", "time"]) check(`${part} ohne Beitritt abgelehnt`, (await status(`${ROOMS}/${a.id}/${part}`)) === 404);

  const hostReply = await join(a.id, { hostKey: a.hostKey });
  const host = cookieOf(hostReply);
  const rules = hostReply.headers.get("set-cookie").toLowerCase();
  check("Cookie nur für diesen Raum, für Skripte unsichtbar", rules.includes(`path=/skyfin/rooms/${a.id}`) && rules.includes("httponly") && rules.includes("samesite=strict"));
  check("Falscher Gastgeber-Schlüssel abgelehnt", (await join(a.id, { hostKey: "0".repeat(32) })).status === 403);
  const { pin } = await (await fetch(`${ROOMS}/${a.id}/me`, { headers: { cookie: host } })).json();
  const guestReply = await join(a.id, { name: "Mia", pin });
  const guest = cookieOf(guestReply);
  check("Beitritt mit PIN", guestReply.status === 204);
  const me = await (await fetch(`${ROOMS}/${a.id}/me`, { headers: { cookie: guest } })).json();
  check("Gast erfährt die PIN nicht", me.joined && !me.host && me.pin === null);
  const part = await fetch(`${ROOMS}/${a.id}/video`, { headers: { cookie: guest, Range: "bytes=1000-1999" } });
  check("Video in Teilstücken (nötig zum Spulen)", part.status === 206 && (await part.arrayBuffer()).byteLength === 1000);
  const post = (name, cookie, body) => status(`${ROOMS}/${a.id}/${name}`, { method: "POST", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  check("Gast darf nicht steuern", (await post("state", guest, { playing: true, position: 5 })) === 403);
  check("Gast darf nicht beenden", (await post("end", guest)) === 403);
  check("Ungültige Position abgelehnt", (await post("state", host, { playing: true, position: -5 })) === 400);

  const wrong = [];
  const bad = pin === "000000" ? "000001" : "000000";
  for (let i = 0; i < 6; i++) wrong.push((await join(a.id, { name: "X", pin: bad })).status);
  check("Nach fünf falschen PINs gesperrt", wrong.join() === "403,403,403,403,429,429", wrong.join());
  check("Sperre gilt auch für die richtige PIN", (await join(a.id, { name: "X", pin })).status === 429);

  // Ein neuer Raum desselben Nutzers beendet den alten, auch eine laufende Übertragung.
  const running = await fetch(`${ROOMS}/${a.id}/video`, { headers: { cookie: guest } });
  const reader = running.body.getReader();
  await reader.read();
  const b = await openRoom();
  check("Cookie des alten Raums gilt im neuen nicht", (await status(`${ROOMS}/${b.id}/video`, { headers: { cookie: guest } })) === 404);
  check("Alter Raum ist geschlossen", (await status(`${ROOMS}/${a.id}/video`, { headers: { cookie: guest } })) === 404);
  let cut = false;
  let bytes = 0;
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) bytes += r.value.length;
  } catch {
    cut = true;
  }
  check("Laufende Übertragung bricht ab", cut, `${bytes} Byte danach`);
}

/** Raumliste: wer welche Räume sieht und wie man mit Konto beitritt. */
async function list() {
  console.log("Raumliste");
  const as = (token) => ({ Authorization: `MediaBrowser Token="${token}"` });
  const rooms = async (token) => (await (await fetch(ROOMS, { headers: as(token) })).json()).rooms;
  const enter = (id, token, pin) => fetch(`${ROOMS}/${id}/enter`, { method: "POST", headers: { ...(token && as(token)), "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
  check("Liste ohne Anmeldung abgelehnt", (await status(ROOMS)) === 401);
  const a = await openRoom("m12");
  check("Raum ohne Gastgeber steht nicht darin", (await rooms("sam")).length === 0);
  const host = cookieOf(await join(a.id, { hostKey: a.hostKey }));
  const line = new AbortController(); // offen gehalten über hostNews
  const hostNews = (await fetch(`${ROOMS}/${a.id}/events`, { headers: { cookie: host }, signal: line.signal })).body.getReader();
  await hostNews.read();
  const { pin } = await (await fetch(`${ROOMS}/${a.id}/me`, { headers: { cookie: host } })).json();
  const text = JSON.stringify(await rooms("sam"));
  const [seen] = JSON.parse(text);
  check("Raum mit Titel, Gastgeber und Plätzen", seen && seen.id === a.id && seen.title === "Testfilm mit Ton" && seen.host === "Alex" && !seen.mine && seen.guests === 0 && seen.max === 4, text);
  check("Liste verrät weder PIN noch Schlüssel", !text.includes(pin) && !text.includes(a.hostKey));
  check("Eigener Raum ist gekennzeichnet", (await rooms("admin"))[0].mine === true);
  check("Altersgrenze: Raum unsichtbar und nicht betretbar", (await rooms("mia")).length === 0 && (await enter(a.id, "mia", pin)).status === 404);
  check("Beitritt ohne Anmeldung abgelehnt", (await enter(a.id, "", pin)).status === 401);
  const bad = pin === "000000" ? "000001" : "000000";
  const wrong = [];
  for (let i = 0; i < 6; i++) wrong.push((await enter(a.id, "fremd", bad)).status);
  check("Nach fünf falschen PINs gesperrt", wrong.join() === "403,403,403,403,429,429", wrong.join());
  const reply = await enter(a.id, "sam", pin);
  check("Die Sperre trifft nur dieses Konto", reply.status === 204 && (await join(a.id, { name: "Link", pin })).status === 204);
  const guest = cookieOf(reply);
  const guestLine = new AbortController();
  const events = (await fetch(`${ROOMS}/${a.id}/events`, { headers: { cookie: guest }, signal: guestLine.signal })).body.getReader();
  const news = JSON.parse(new TextDecoder().decode((await events.read()).value).replace(/^data: /, ""));
  const sam = news.members.find((member) => !member.host);
  check("Name kommt vom Konto", sam.name === "Sam" && sam.picture === true && news.pin === null, JSON.stringify(sam));
  const face = await fetch(`${ROOMS}/${a.id}/picture/${sam.id}`, { headers: { cookie: guest } });
  check("Profilbild nur für Teilnehmer", face.status === 200 && face.headers.get("content-type") === "image/webp" && (await status(`${ROOMS}/${a.id}/picture/${sam.id}`)) === 404);
  check("Liste zählt die Gäste", (await rooms("sam"))[0].guests === 1);
  guestLine.abort();
  await hostNews.cancel();
  for (let i = 0; i < 40 && (await rooms("sam")).length; i++) await wait(100);
  check("Geht der Gastgeber, verschwindet der Raum aus der Liste", (await rooms("sam")).length === 0);
}

const jobs = () => fetch(`${BASE}/mock/transcode`).then((r) => r.json());

async function converted() {
  console.log("Umwandlung: Zugriffsschutz");
  const a = await openRoom("m12");
  const at = `${ROOMS}/${a.id}`;
  const host = cookieOf(await join(a.id, { hostKey: a.hostKey }));
  const { pin, converted: flag } = await (await fetch(`${at}/me`, { headers: { cookie: host } })).json();
  const guest = cookieOf(await join(a.id, { name: "Mia", pin }));
  const get = (name, cookie = guest) => status(`${at}/${name}`, { headers: { cookie } });
  check("Raum meldet umgewandeltes Video", flag === true);
  check("Liste und Teilstücke ohne Beitritt abgelehnt", (await get("hls/main.m3u8", "")) === 404 && (await get("hls/0.mp4", "")) === 404 && (await get("hls/init.mp4", "")) === 404);
  const list = await (await fetch(`${at}/hls/main.m3u8`, { headers: { cookie: guest } })).text();
  check("Liste verrät weder Schlüssel noch Jellyfin-Adressen", list.includes("99.mp4") && !/geheim|Videos|session|runtimeTicks|http/i.test(list));
  check("Anfang für Gäste abrufbar", (await get("hls/init.mp4")) === 200 && (await get("hls/0.mp4")) === 200);
  check("Weit entferntes Teilstück für Gäste gesperrt", (await get("hls/60.mp4")) === 503);
  check("Erfundene Namen abgelehnt", (await get("hls/100.mp4")) === 404 && (await get("hls/-1.mp4")) === 404 && (await get("hls/..%2Fx.mp4")) === 404);
  check("Originaldatei nicht abrufbar", (await get("video")) === 404);
  await fetch(`${at}/state`, { method: "POST", headers: { cookie: host, "Content-Type": "application/json" }, body: '{"playing":false,"position":360}' });
  check("Nach dem Sprung des Gastgebers ist es frei", (await get("hls/60.mp4")) === 200);
  await fetch(`${at}/end`, { method: "POST", headers: { cookie: host, "Content-Type": "application/json" }, body: "{}" });
  await wait(300);
  check("Beenden stoppt die Umwandlung", (await jobs()).at(-1).stopped);
}

/** Eine eigene Browser-Sitzung, gesteuert über das DevTools-Protokoll. */
async function browser(port, size) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "raum-"));
  const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio", "--lang=de", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${size}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await wait(200);
    target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page"), () => null);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const open = new Map();
  let n = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (open.has(m.id)) open.get(m.id)(m.result || m);
  };
  const send = (method, params = {}) => new Promise((r) => (open.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
  // Edge ohne Fenster hält sich nicht immer an --window-size.
  const [width, height] = size.split(",").map(Number);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  return {
    send,
    go: async (url) => (await send("Page.navigate", { url }), await wait(2000)),
    /** Wie ein echter Klick (userGesture), damit Ton erlaubt ist. */
    run: async (code) => {
      const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    shot: async (name) => {
      if (!shots) return;
      const r = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(shots, `raum-${shotPrefix}${name}.png`), Buffer.from(r.data, "base64"));
    },
    close: async () => {
      await send("Browser.close").catch(() => {});
      ws.close();
      await wait(500);
      child.kill();
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    },
  };
}

const AT = `(() => { const v = document.getElementById("video"); return { t: v.currentTime, now: Date.now(), paused: v.paused, rate: v.playbackRate }; })()`;

async function sync(item, slow) {
  console.log(slow ? "Gleichlauf mit Umwandlung" : "Gleichlauf mit unveränderter Datei");
  const host = await browser(9331, "1280,720");
  const guest = await browser(9332, "1280,720");
  const phone = await browser(9333, "400,800");
  /** Tatsächlicher Abstand in Sekunden (gleicher Rechner, also gleiche Uhr). */
  const gap = async () => {
    const [h, g] = await Promise.all([host.run(AT), guest.run(AT)]);
    return { gap: g.t - (h.t + (h.paused ? 0 : (g.now - h.now) / 1000)), h, g };
  };
  const inSync = async (name, limit = 0.15) => {
    const all = [];
    for (let i = 0; i < 10; i++) {
      all.push((await gap()).gap);
      await wait(300);
    }
    const worst = Math.max(...all.map(Math.abs));
    check(name, worst < limit, `größte Abweichung ${worst.toFixed(3)} s`);
  };
  try {
    const room = await openRoom(item);
    const link = `${ROOMS}/${room.id}`;
    await host.go(`${link}#host=${room.hostKey}`);
    const pin = await host.run(`document.getElementById("show-pin").value`);
    check("Gastgeber-Schlüssel steht nicht mehr in der Adresse", (await host.run("location.href")) === link);
    await guest.go(link);
    await guest.shot("eingang");
    const enter = (name, code) => `document.getElementById("name").value = "${name}"; document.getElementById("pin").value = "${code}"; document.querySelector("#join button.primary").click()`;
    await guest.run(enter("Mia", pin === "000000" ? "000001" : "000000"));
    await wait(500);
    check("Meldung bei falscher PIN", (await guest.run(`document.getElementById("error").textContent`)) === "Die PIN stimmt nicht.");
    await guest.run(enter("<b>Mia</b>", pin));
    await wait(1500);
    check("Beide stehen in der Liste, Name als reiner Text", (await host.run(`document.querySelectorAll("#members .name")[0].textContent + "|" + document.querySelectorAll("#members .name")[1].textContent`)) === "Gastgeber|<b>Mia</b>");

    await host.run(`document.getElementById("video").play()`);
    await wait(5000 + slow);
    await inSync("Nach dem Start");
    await host.shot("gastgeber");
    await guest.shot("gast");

    await host.run(`document.getElementById("video").currentTime = 300`);
    await wait(5000 + slow);
    const jump = await gap();
    check("Gast springt mit", jump.g.t > 300, `Gast bei ${jump.g.t.toFixed(1)} s`);
    if (slow) check("Ton und Bild sind dekodiert", await guest.run(`(() => { const v = document.getElementById("video"); return v.webkitAudioDecodedByteCount > 0 && v.webkitVideoDecodedByteCount > 0; })()`));
    await inSync("Nach dem Vorspulen");
    await host.run(`document.getElementById("video").currentTime = 60`);
    await wait(5000 + slow);
    await inSync("Nach dem Zurückspulen");

    await host.run(`document.getElementById("video").pause()`);
    await wait(1500);
    const stop = await gap();
    check("Pause gilt für alle", stop.g.paused && Math.abs(stop.gap) < 0.15, `Abstand ${stop.gap.toFixed(3)} s`);
    await host.run(`document.getElementById("video").play()`);
    await wait(3000);
    await inSync("Nach dem Weiterspielen");

    if (slow) {
      const job = (await jobs()).at(-1);
      check("Alle teilen sich eine Umwandlung, Neustart nur bei neuen Stellen", job.starts.length <= 3, `Starts bei Teilstück ${job.starts.join(", ")}`);
      check("Umwandlung wird wach gehalten", job.pings > 0, `${job.pings} Mal`);
    }

    // Wer später kommt, steigt an der laufenden Stelle ein.
    await phone.go(link);
    await phone.run(enter("Tom", pin));
    await wait(5000 + slow);
    const [h, p] = await Promise.all([host.run(AT), phone.run(AT)]);
    const late = p.t - (h.t + (p.now - h.now) / 1000);
    check("Später Beigetretener steigt richtig ein", Math.abs(late) < 0.15, `${late.toFixed(3)} s`);
    await phone.shot("handy");

    // Langsame Leitung und falsch gehende Uhr beim Gast.
    await guest.run(`(() => { const real = Date.now; Date.now = () => real() + 90000; })()`);
    await guest.send("Page.enable");
    await guest.send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { const real = Date.now; Date.now = () => real() + 90000; })()" });
    await guest.send("Network.enable");
    await guest.send("Network.emulateNetworkConditions", { offline: false, latency: 200, downloadThroughput: 250000, uploadThroughput: 60000 });
    await guest.run("location.reload()");
    await wait(9000);
    const waiting = await guest.run(`!document.getElementById("start").hidden`);
    if (waiting) await guest.run(`document.getElementById("start").click()`);
    await wait(6000);
    const [h2, g2] = await Promise.all([host.run(AT), guest.run(AT)]);
    check("Uhr des Gasts geht wirklich falsch", Math.abs(g2.now - h2.now - 90000) < 2000);
    const lag = g2.t - (h2.t + (g2.now - 90000 - h2.now) / 1000);
    check("Nach Neuladen, mit 200 ms Verzögerung und 90 s falscher Uhr", Math.abs(lag) < 0.3, `${lag.toFixed(3)} s`);

    // Gastgeber weg → Pause; wieder da → gleiche Stelle.
    const before = (await host.run(AT)).t;
    await host.go("about:blank");
    await wait(1500);
    check("Gastgeber weg: Gäste pausieren", (await phone.run(AT)).paused);
    await host.go(link);
    await wait(1500);
    const back = (await host.run(AT)).t;
    check("Gastgeber kommt an derselben Stelle zurück", Math.abs(back - before) < 2, `${before.toFixed(1)} → ${back.toFixed(1)} s`);

    await host.run(`document.getElementById("end").click()`);
    await wait(2000);
    check("Beenden schließt den Raum beim Gast", (await phone.run(`document.getElementById("notice-text").textContent`)) === "Der Raum wurde beendet.");
    await phone.shot("ende");
    check("Link danach ungültig", (await status(`${link}/me`)) === 404);
  } finally {
    await Promise.all([host.close(), guest.close(), phone.close()]);
  }
}

/** Gast an einer Leitung, die nur wenig schneller ist als das Video: Er muss trotzdem in den Gleichtakt finden und dort bleiben. */
async function slowLine(factor) {
  console.log(`Gast an langsamer Leitung (${factor}-fache Datenrate des Videos)`);
  const files = fs.readdirSync(path.join(__dirname, "video")).filter((name) => /^\d+\.mp4$/.test(name));
  const rate = files.reduce((sum, name) => sum + fs.statSync(path.join(__dirname, "video", name)).size, 0) / files.length / 6;
  const host = await browser(9331, "1280,720");
  const guest = await browser(9332, "1280,720");
  try {
    const room = await openRoom("m12");
    await host.go(`${ROOMS}/${room.id}#host=${room.hostKey}`);
    const pin = await host.run(`document.getElementById("show-pin").value`);
    await host.run(`document.getElementById("video").play()`);
    await wait(20000);
    await guest.go(`${ROOMS}/${room.id}`);
    await guest.send("Network.enable");
    const drifts = async (name, seconds) => {
      let settled = null;
      let jumps = 0;
      let last = 0;
      const late = [];
      for (let s = 0; s < seconds; s++) {
        const [h, g] = await Promise.all([host.run(AT), guest.run(AT)]);
        const gap = g.t - (h.t + (g.now - h.now) / 1000);
        const good = Math.abs(gap) < 0.5 && !g.paused;
        if (Math.abs(g.t - last) > 2.5) jumps++;
        last = g.t;
        if (good && settled === null) settled = s;
        if (settled !== null && !good) late.push(gap.toFixed(1));
        await wait(1000);
      }
      const shown = await guest.run(`document.getElementById("status").textContent`);
      check(name, factor < 1 ? shown === "Die Verbindung ist zu langsam für diese Qualität" : settled !== null && late.length < 3, `im Gleichtakt nach ${settled ?? "–"} s, danach ${late.length} Aussetzer, ${jumps} Sprünge, Anzeige: ${shown}`);
    };
    // Erst jetzt drosseln, sonst lädt schon die Seite minutenlang; hls.js kommt ungedrosselt aus dem Zwischenspeicher.
    await guest.run(`fetch("assets/hls.js", { cache: "reload" }).then((r) => r.text()).then(() => 1)`);
    await guest.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: rate * factor, uploadThroughput: 100000 });
    await guest.run(`document.getElementById("name").value = "Mia"; document.getElementById("pin").value = "${pin}"; document.querySelector("#join button.primary").click()`);
    await drifts("Beitritt mitten im Film", 45);
    await host.run(`document.getElementById("video").currentTime = 300`);
    let waited = 0;
    let waits = "";
    while (!waits.startsWith("Wartet") && waited < 15) {
      await wait(500);
      waited += 0.5;
      waits = await host.run(`document.getElementById("status").textContent + "|" + document.getElementById("video").paused`);
    }
    check("Gastgeber wartet nach dem Sprung auf den Gast", waits === "Wartet auf Mia …|true", waits);
    await host.shot("wartet");
    while ((await host.run(AT)).paused && waited < 40) await wait(500), (waited += 0.5);
    const [hostAt, guestAt] = [await host.run(AT), await guest.run(AT)];
    check("Danach läuft es für alle an", !hostAt.paused && hostAt.t < 303, `nach ${waited} s, Gast bei ${guestAt.t.toFixed(1)} s`);
    await drifts("Weiter Sprung", 45);
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
}

/** Status je Gast, Pause durch Gäste, Chat, QR-Code und nächste Folge. */
async function extras() {
  console.log("Status, Gästepause, Chat, QR-Code, nächste Folge");
  const host = await browser(9331, "1280,900");
  const guest = await browser(9332, "400,800");
  const text = (page, id) => page.run(`document.getElementById("${id}").innerText`);
  const until = async (what, seconds = 20) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (await what()) return true;
      await wait(250);
    }
    return false;
  };
  const paused = async (page) => (await page.run(AT)).paused;
  const visible = (page, id) => page.run(`document.getElementById("${id}").checkVisibility()`);
  try {
    const room = await openRoom("m12");
    await host.go(`${ROOMS}/${room.id}#host=${room.hostKey}`);
    const pin = await host.run(`document.getElementById("show-pin").value`);
    await guest.go(`${ROOMS}/${room.id}`);
    await guest.run(`document.getElementById("name").value = "Mia"; document.getElementById("pin").value = "${pin}"; document.getElementById("choose").click()`);
    await until(() => guest.run(`document.querySelectorAll("#gallery img").length >= 20`), 5);
    await wait(800);
    await guest.shot("extras-avatare");
    await guest.run(`document.querySelector('[data-avatar="Mix/Medusa"]').click()`);
    await wait(500);
    await guest.shot("extras-tuer");
    await guest.run(`document.querySelector("#join button.primary").click()`);
    await wait(3000);
    const faces = (page) => page.run(`[...document.querySelectorAll("#faces .face")].map((f) => (f.querySelector("img") || { src: "" }).src.split("/avatars/").pop()).join("|")`);
    check("Avatar des Gasts erscheint beim Gastgeber", (await faces(host)) === "|Mix/Medusa.webp", await faces(host));
    await host.run(`document.getElementById("change").click()`);
    await until(() => host.run(`document.querySelectorAll("#gallery img").length >= 20`), 5);
    await host.run(`document.querySelector('[data-avatar="Mix/Robin_Hood"]').click()`);
    check("Im Raum lässt er sich wechseln", await until(async () => (await faces(guest)) === "Mix/Robin_Hood.webp|Mix/Medusa.webp", 5), await faces(guest));

    const post = (page, name, body) => page.run(`fetch("${room.id}/${name}", { method: "POST", headers: { "Content-Type": "application/json" }, body: '${JSON.stringify(body)}' }).then((r) => r.status)`);
    check("Gast darf ab Werk nicht anhalten", (await post(guest, "wish", { playing: false })) === 403 && !(await visible(guest, "wish")));
    check("Gast darf nichts einstellen und keine Folge wählen", (await post(guest, "settings", { guestPause: true })) === 403 && (await post(guest, "next", { episode: 0 })) === 403);
    await post(guest, "avatar", { avatar: "../../logo.png?" });
    check("Erfundener Avatar wird verworfen", await until(async () => (await faces(host)) === "Mix/Robin_Hood.webp|", 5), await faces(host));
    await post(guest, "avatar", { avatar: "Mix/Medusa" });
    check("Erfundener Zustand abgelehnt", (await post(guest, "status", { state: "<b>" })) === 400);
    const outside = await Promise.all([["chat", { text: "x" }], ["wish", { playing: true }], ["next", { episode: 0 }], ["settings", {}], ["avatar", {}], ["status", { state: "sync" }]].map(([name, body]) => fetch(`${ROOMS}/${room.id}/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.status)));
    check("Ohne PIN geht nichts davon", outside.every((s) => s === 404) && (await fetch(`${ROOMS}/${room.id}/chat?after=0`)).status === 404, outside.join(" "));

    await host.run(`document.getElementById("video").play()`);
    check("Gastgeber sieht, dass der Gast im Gleichtakt ist", await until(async () => (await text(host, "members")).includes("Im Gleichtakt")), await text(host, "members"));
    check("Messwerte sieht nur der Gastgeber", (await text(host, "members")).includes("Messwerte") && !(await text(guest, "members")).includes("Messwerte"));

    await host.run(`document.getElementById("guest-pause").click()`);
    check("Nach dem Einschalten hat der Gast den Knopf", (await until(() => visible(guest, "wish"), 5)) && !(await visible(host, "wish")));
    await guest.run(`document.getElementById("wish").click()`);
    check("Gast hält für alle an", await until(async () => (await paused(host)) && (await paused(guest)), 5), await text(host, "chat"));
    await wait(1000);
    await guest.run(`document.getElementById("wish").click()`);
    check("Gast lässt für alle weiterlaufen", await until(async () => !(await paused(host)) && !(await paused(guest)), 25));

    const say = (page, message) => page.run(`document.getElementById("message").value = ${JSON.stringify(message)}; document.querySelector("#say button").click()`);
    await say(guest, "<img src=x onerror=alert(1)> Hallo");
    await say(host, "Hallo Mia");
    check("Chat kommt auf beiden Seiten an, als reiner Text", await until(async () => (await text(host, "chat")).match(/Mia\s*\d\d:\d\d\s+<img src=x onerror=alert\(1\)> Hallo/) && (await text(guest, "chat")).match(/Gastgeber\s*\d\d:\d\d\s+Hallo Mia/), 5), await text(guest, "chat"));
    await host.run(`document.querySelector("#emojis button").click()`);
    check("Reaktion steigt beim Gast im Bild auf, nicht im Chat", (await until(() => guest.run(`document.querySelector("#reactions").textContent === "❤️Gastgeber"`), 5)) && !(await text(guest, "chat")).includes("❤️"));
    await host.run(`document.getElementById("hide-chat").click()`);
    await say(guest, "Siehst du das?");
    check("Bei ausgeblendetem Chat zählt der Knopf neue Nachrichten", await until(async () => (await text(host, "unread")) === "1", 5), await text(host, "unread"));
    await host.shot("extras-breit");
    await host.run(`document.getElementById("toggle-chat").click()`);
    // Echtes Vollbild verweigert der ferngesteuerte Browser, deshalb hier nachgestellt.
    await host.run(`{ let on = null; const set = (v) => { on = v; document.dispatchEvent(new Event("fullscreenchange")); return Promise.resolve(); };
      Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => on }); Element.prototype.requestFullscreen = function () { return set(this); }; document.exitFullscreen = () => set(null); }`);
    await host.run(`document.getElementById("fullscreen").click()`);
    const size = await host.run(`(() => { const r = document.getElementById("stage").getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; })()`);
    await host.shot("extras-vollbild");
    await host.run(`document.getElementById("toggle-chat").click()`);
    const beside = await visible(host, "chat");
    await host.shot("extras-vollbild-chat");
    await host.run(`document.getElementById("fullscreen").click()`);
    check("Vollbild füllt den Bildschirm, der Chat lässt sich daneben einblenden", size && beside && (await visible(host, "chat")));
    const at = (await host.run(AT)).t;
    await host.run(`document.getElementById("forward").click()`);
    check("10 Sekunden vor gilt für alle", await until(async () => (await host.run(AT)).t > at + 9 && Math.abs((await host.run(AT)).t - (await guest.run(AT)).t) < 0.5 && !(await paused(guest)), 25));
    check("Gast hat keine Knöpfe zum Steuern", !(await visible(guest, "play")) && !(await visible(guest, "forward")) && (await guest.run(`document.getElementById("seek").disabled`)));
    await wait(8000); // Nachrichtenbremse
    const flood = [];
    for (let i = 0; i < 10; i++) flood.push(await post(guest, "chat", { text: String(i) }));
    check("Überfluten wird gebremst", flood.at(-1) === 429, flood.join(" "));

    await host.run(`document.getElementById("controls").dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))`);
    await host.shot("extras-gastgeber");
    await guest.run(`document.getElementById("controls").dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))`);
    await guest.shot("extras-handy");
    await host.run(`document.getElementById("open-invite").click()`);
    await until(() => host.run(`Boolean(document.querySelector("#qr-code path"))`), 5);
    check("QR-Code enthält nur den Link, nicht die PIN", await host.run(`document.querySelector("#qr-code path").getAttribute("d").split("M").length - 1 === skyfinQr(${JSON.stringify(`${ROOMS}/${room.id}`)}).flat().filter(Boolean).length`));
    await host.shot("extras-einladen");
    await host.run(`document.getElementById("invite").close(); document.getElementById("settings").showModal()`);
    await host.shot("extras-einstellungen");
    await host.run(`document.getElementById("settings").close()`);

    const before = (await (await fetch("http://localhost:8097/mock/transcode/jobs")).json()).length;
    const running = async (title) => (await text(host, "title")) === title && (await text(guest, "title")) === title && !(await paused(host)) && !(await paused(guest)) && (await guest.run(AT)).t > 0.5 && (await guest.run(AT)).t < 60;
    await host.run(`document.getElementById("next").click()`);
    check("Nächste Folge startet bei allen von vorn", await until(() => running("Zweite Folge"), 40), JSON.stringify([await text(host, "title"), await host.run(AT), await guest.run(AT)]));
    const jobs = await (await fetch("http://localhost:8097/mock/transcode/jobs")).json();
    check("Umwandlung der vorigen Folge ist beendet", jobs.length === before + 1 && jobs.at(-2).stopped && !jobs.at(-1).stopped);
    await wait(4000);
    let [h, g] = await Promise.all([host.run(AT), guest.run(AT)]);
    check("Auch danach im Gleichtakt", Math.abs(g.t - (h.t + (g.now - h.now) / 1000)) < 0.25, `${(g.t - h.t).toFixed(2)} s`);

    await host.run(`document.getElementById("video").currentTime = document.getElementById("video").duration - 4`);
    check("Am Ende wird die nächste Folge angekündigt", await until(async () => (await text(host, "start")).startsWith("Nächste Folge in"), 45), await text(host, "start"));
    await host.shot("extras-ende");
    check("Sie startet von selbst (jetzt als unveränderte Datei)", await until(() => running("Testfilm"), 40), JSON.stringify([await text(host, "title"), await host.run(AT), await guest.run(AT)]));
    check("Nach der letzten Folge gibt es keinen Knopf mehr", !(await visible(host, "next")));
    await host.run(`document.getElementById("end").click()`);
    await wait(1000);
    check("Beenden schließt den Raum", (await guest.run(`document.getElementById("notice-text").textContent`)) === "Der Raum wurde beendet.");
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
}

/** Tonspur, Untertitel, Reaktionen im Bild und Rauswerfen. */
async function tracks() {
  console.log("Tonspur, Untertitel, Reaktionen, Rauswerfen");
  const host = await browser(9331, "1280,900");
  const guest = await browser(9332, "1280,900");
  const until = async (what, seconds = 20) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (await what()) return true;
      await wait(250);
    }
    return false;
  };
  const text = (page, id) => page.run(`document.getElementById("${id}").innerText`);
  const visible = (page, id) => page.run(`document.getElementById("${id}").checkVisibility()`);
  const choose = (page, id, value) => page.run(`{ const s = document.getElementById("${id}"); s.value = "${value}"; s.dispatchEvent(new Event("change")); }`);
  const both = async () => {
    const [h, g] = await Promise.all([host.run(AT), guest.run(AT)]);
    return { h, g, gap: g.t - (h.t + (h.paused ? 0 : (g.now - h.now) / 1000)) };
  };
  const together = async (from, to) => {
    const { h, g, gap } = await both();
    return !h.paused && !g.paused && Math.abs(gap) < 0.3 && h.t > from && h.t < to;
  };
  try {
    const room = await openRoom("m12");
    const link = `${ROOMS}/${room.id}`;
    await host.go(`${link}#host=${room.hostKey}`);
    const pin = await host.run(`document.getElementById("show-pin").value`);
    await guest.go(link);
    const enter = (name, code) => guest.run(`document.getElementById("name").value = "${name}"; document.getElementById("pin").value = "${code}"; document.querySelector("#join button.primary").click()`);
    await enter("Mia", pin);
    await wait(2500);
    const post = (page, name, body) => page.run(`fetch("${room.id}/${name}", { method: "POST", headers: { "Content-Type": "application/json" }, body: '${JSON.stringify(body)}' }).then((r) => r.status)`);
    const get = (page, name) => page.run(`fetch("${room.id}/${name}").then((r) => r.status)`);
    check("Gast darf nicht umstellen oder rauswerfen", (await post(guest, "tracks", { episode: 0, audio: 2 })) === 403 && (await post(guest, "kick", { id: 1 })) === 403);
    check("Ohne PIN geht nichts davon", (await status(`${link}/subtitles/3.vtt`)) === 404 && (await status(`${link}/tracks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"episode":0,"audio":2}' })) === 404 && (await status(`${link}/kick`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"id":2}' })) === 404);
    check("Erfundene Spuren abgelehnt", (await post(host, "tracks", { episode: 0, audio: 3 })) === 409 && (await post(host, "tracks", { episode: 0, burned: 3 })) === 409 && (await get(guest, "subtitles/1.vtt")) === 404 && (await get(guest, "subtitles/5.vtt")) === 404);
    await guest.run(`document.getElementById("settings").showModal()`);
    check("Gast wählt nur eigene Untertitel", (await visible(guest, "text")) && !(await visible(guest, "audio")) && !(await visible(guest, "image")));
    await guest.run(`document.getElementById("settings").close()`);

    await host.run(`document.getElementById("video").play().catch(() => {})`);
    await until(() => together(2, 60), 25);
    await host.run(`document.getElementById("video").currentTime = 100`);
    await until(() => together(101, 130), 25);
    await choose(guest, "text", 3);
    check("Untertitel erscheinen, nur beim Gast", (await until(async () => /Spur 3, Satz \d+\nzweite Zeile/.test(await text(guest, "cues")), 8)) && (await text(host, "cues")) === "", await text(guest, "cues"));
    await guest.shot("spuren-gast");
    const satz = Number((await text(guest, "cues")).match(/Satz (\d+)/)?.[1]);
    check("Untertitel passen zur Stelle", Math.abs((await guest.run(AT)).t - satz) < 4, `Satz ${satz}`);

    const before = (await jobs()).length;
    const from = (await host.run(AT)).t;
    await host.run(`document.getElementById("open-tracks").click()`);
    await host.shot("spuren-einstellungen");
    await choose(host, "audio", 2);
    await until(async () => (await jobs()).length > before, 10);
    check("Andere Tonspur: alle an derselben Stelle weiter", await until(() => together(from - 1, from + 30), 40), JSON.stringify(await both()));
    let all = await jobs();
    check("Neue Umwandlung mit der Spur, alte beendet", all.length === before + 1 && all.at(-2).stopped && !all.at(-1).stopped && all.at(-1).tracks === "2/", JSON.stringify(all.at(-1)));
    check("Auswahl zeigt den neuen Stand", (await host.run(`document.getElementById("audio").value`)) === "2" && (await text(host, "tracks-note")) === "");
    check("Untertitel des Gasts bleiben", await until(async () => (await text(guest, "cues")).startsWith("Spur 3"), 6));
    await host.run(`document.getElementById("settings").close()`);

    await host.run(`document.getElementById("video").pause()`);
    await wait(1500);
    const rest = (await host.run(AT)).t;
    await choose(host, "image", 5);
    await until(async () => (await jobs()).at(-1).tracks === "2/5", 10);
    await until(async () => (await host.run(`document.getElementById("video").readyState`)) >= 1 && (await guest.run(`document.getElementById("video").readyState`)) >= 1, 40);
    await wait(2000);
    const still = await both();
    check("In der Pause umgestellt: bleibt stehen, gleiche Stelle", still.h.paused && still.g.paused && Math.abs(still.h.t - rest) < 0.3 && Math.abs(still.gap) < 0.3, JSON.stringify([rest, still, await host.run(`(() => { const v = document.getElementById("video"); return [v.readyState, v.networkState, v.buffered.length && v.buffered.end(0), v.src.slice(0, 20), document.getElementById("status").textContent, performance.getEntriesByType("resource").slice(-6).map((e) => e.name.split("/").pop() + ":" + e.responseStatus)]; })()`), (await jobs()).slice(-2)]));
    check("Untertitel im Bild angefordert, Tonspur behalten", (await jobs()).at(-1).tracks === "2/5");
    await host.run(`document.getElementById("video").play().catch(() => {})`);
    check("Danach geht es für alle weiter", await until(() => together(rest, rest + 30), 30), JSON.stringify(await both()));

    const twice = (await host.run(AT)).t;
    await choose(host, "audio", 1);
    await wait(700);
    await choose(host, "audio", 2);
    check("Zweimal schnell umgestellt: Stelle bleibt", await until(async () => (await jobs()).at(-1).tracks === "2/5" && (await together(twice - 1, twice + 40)), 40), JSON.stringify([twice, await both()]));

    await choose(guest, "text", 4);
    check("Dauert das Herausholen, wird gewartet", (await until(async () => (await text(guest, "cues")).startsWith("Spur 4"), 30)));
    await host.run(`document.getElementById("next").click()`);
    check("Nächste Folge behält Tonspur und Untertitel", (await until(async () => (await text(guest, "title")) === "Zweite Folge" && (await text(guest, "cues")).startsWith("Spur 4"), 60)) && (await jobs()).at(-1).tracks === "2/5", (await jobs()).at(-1).tracks);

    await host.run(`document.getElementById("hide-chat").click(); document.getElementById("open-react").click()`);
    await wait(300);
    await host.shot("spuren-reaktionen");
    await host.run(`document.querySelectorAll("#react-bar button")[9].click()`);
    check("Reaktion aus dem Bild kommt an", await until(() => guest.run(`document.querySelector("#reactions").textContent === "🎉Gastgeber"`), 5));
    await host.run(`document.getElementById("toggle-chat").click()`);

    await host.run(`document.getElementById("open-people").click()`);
    const kick = `document.querySelector("#members .kick").click()`;
    await host.run(kick);
    check("Entfernen fragt nach", (await host.run(`document.querySelector("#members .kick").textContent`)) === "Wirklich entfernen?" && (await host.run(`document.querySelectorAll("#members li").length`)) === 2);
    await host.shot("spuren-rauswerfen");
    await host.run(kick);
    check("Gast fliegt raus", await until(async () => (await text(guest, "notice-text")) === "Der Gastgeber hat dich aus dem Raum entfernt.", 5));
    await guest.shot("spuren-draussen");
    check("Sein Cookie gilt nicht mehr", (await get(guest, "time")) === 404 && (await get(guest, "hls/0.mp4")) === 404);
    const fresh = await host.run(`document.getElementById("show-pin").value`);
    check("PIN ist neu, die alte gilt nicht mehr", fresh !== pin && /^\d{6}$/.test(fresh) && (await join(room.id, { name: "Mia", pin })).status === 403, await text(host, "people-note"));
    check("Film läuft beim Gastgeber weiter", !(await host.run(AT)).paused);
    await guest.go(link);
    await enter("Mia", fresh);
    check("Mit der neuen PIN geht es wieder hinein", await until(() => visible(guest, "stage"), 5));
    await host.run(`document.getElementById("people").close()`);

    // Unveränderte Datei: andere Tonspur gäbe eine Umwandlung; hier nur Untertitel und Rauswerfen mitten in der Übertragung.
    const plain = await openRoom("m11");
    const owner = cookieOf(await join(plain.id, { hostKey: plain.hostKey }));
    const code = (await (await fetch(`${ROOMS}/${plain.id}/me`, { headers: { cookie: owner } })).json()).pin;
    const cookie = cookieOf(await join(plain.id, { name: "Tom", pin: code }));
    const running = await fetch(`${ROOMS}/${plain.id}/video`, { headers: { cookie } });
    const reader = running.body.getReader();
    await reader.read();
    const answer = await status(`${ROOMS}/${plain.id}/kick`, { method: "POST", headers: { cookie: owner, "Content-Type": "application/json" }, body: '{"id":2}' });
    let cut = false;
    try {
      for (let r = await reader.read(); !r.done; r = await reader.read());
    } catch {
      cut = true;
    }
    check("Rauswerfen bricht auch eine laufende Übertragung ab", answer === 200 && cut, answer);
    check("Gastgeber lässt sich nicht rauswerfen", (await status(`${ROOMS}/${plain.id}/kick`, { method: "POST", headers: { cookie: owner, "Content-Type": "application/json" }, body: '{"id":1}' })) === 404);
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
}

/** Schwankende Laufzeiten wie im WLAN am Handy: Tempoänderungen und Sprünge sieht und hört man, also müssen sie die Ausnahme bleiben. */
async function shakyLine(clumsy) {
  console.log(clumsy ? "Handy, das bei jeder Tempoänderung aus dem Tritt kommt" : "Schwankende Laufzeiten wie am Handy");
  const host = await browser(9331, "1280,720");
  const guest = await browser(9332, "400,800");
  const shaky = { source: `{ const real = window.fetch; window.fetch = async (...a) => { const d = () => new Promise((r) => setTimeout(r, Math.random() ** 2 * 400)); await d(); const r = await real(...a); await d(); return r; }; }` };
  try {
    for (const page of [host, guest]) {
      await page.send("Page.enable");
      await page.send("Page.addScriptToEvaluateOnNewDocument", shaky);
    }
    // Solche Geräte verlieren bei jeder Tempoänderung ein Stück, weil sie den Ton neu anlaufen lassen. Ein erster Anstoß genügt, und die Regelung jagt sich selbst.
    const stumble = `{ const p = HTMLMediaElement.prototype, time = Object.getOwnPropertyDescriptor(p, "currentTime"), rate = Object.getOwnPropertyDescriptor(p, "playbackRate"); let lag = 0; window.__push = () => (lag = 0.3);
      Object.defineProperty(p, "currentTime", { get() { return time.get.call(this) - lag; }, set(v) { lag = 0; time.set.call(this, v); } });
      Object.defineProperty(p, "playbackRate", { get() { return rate.get.call(this); }, set(v) { if (v !== rate.get.call(this)) lag += v === 1 ? 0.3 : 0.1; rate.set.call(this, v); } }); }`;
    if (clumsy) await guest.send("Page.addScriptToEvaluateOnNewDocument", { source: stumble });
    await guest.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const room = await openRoom("m12");
    await host.go(`${ROOMS}/${room.id}#host=${room.hostKey}`);
    await wait(3000);
    const pin = await host.run(`document.getElementById("show-pin").value`);
    await guest.go(`${ROOMS}/${room.id}`);
    await wait(2000);
    await guest.run(`document.getElementById("name").value = "Mia"; document.getElementById("pin").value = "${pin}"; document.querySelector("#join button.primary").click()`);
    await wait(8000);
    await host.run(`document.getElementById("video").play()`);
    await wait(12000);
    await guest.run(`window.__n = { tempo: 0, seeks: 0 }; { const v = document.getElementById("video"); v.addEventListener("ratechange", () => __n.tempo++); v.addEventListener("seeking", () => __n.seeks++); } ${clumsy ? "__push()" : ""}`);
    let worst = 0;
    for (let s = 0; s < 70; s++) {
      const [h, g] = await Promise.all([host.run(AT), guest.run(AT)]);
      worst = Math.max(worst, Math.abs(g.t - (h.t + (g.now - h.now) / 1000)));
      await wait(1000);
    }
    const n = await guest.run("__n");
    check("Läuft ruhig durch", n.tempo <= 4 && n.seeks === 0 && worst < (clumsy ? 1 : 0.35), `in 70 s ${n.tempo} Tempoänderungen, ${n.seeks} Sprünge, größte Abweichung ${worst.toFixed(2)} s`);
    await guest.run(`document.getElementById("details").open = true`);
    await wait(1500);
    await guest.shot("handy-ruhig");
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
}

(async () => {
  if (process.argv[3] === "extras") {
    await extras();
    process.exit(failed ? 1 : 0);
  }
  if (process.argv[3] === "liste") {
    await access();
    await list();
    process.exit(failed ? 1 : 0);
  }
  if (process.argv[3] === "spuren") {
    await tracks();
    process.exit(failed ? 1 : 0);
  }
  if (process.argv[3] === "handy") {
    await shakyLine(process.argv[4] === "stolpert");
    process.exit(failed ? 1 : 0);
  }
  if (process.argv[3] === "langsam") {
    await slowLine(Number(process.argv[4] || 1.5));
    process.exit(failed ? 1 : 0);
  }
  await access();
  await list();
  await converted();
  await sync("m11", 0);
  shotPrefix = "mkv-";
  await sync("m12", 5000);
  await slowLine(1.5);
  await slowLine(0.7);
  await shakyLine();
  await shakyLine(true);
  await extras();
  await tracks();
  console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : "Alles in Ordnung");
  process.exit(failed ? 1 : 0);
})();
