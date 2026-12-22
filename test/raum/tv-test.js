/* Prüft das Anmelden am Fernseher per QR-Code gegen den Testserver (skyfin-raum): node test/raum/tv-test.js */
const BASE = "http://localhost:8101";
let failed = 0;
const ok = (name, good, info = "") => {
  if (!good) failed++;
  console.log(good ? "ok  " : "FEHLER", name, good ? "" : info);
};
const post = async (name, data, headers = {}) => {
  const response = await fetch(`${BASE}/Skyfin/tv/${name}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(data) });
  const text = await response.text();
  let body = {};
  try { body = JSON.parse(text); } catch {}
  return { status: response.status, text, headers: response.headers, ...body };
};
const open = (deviceId = `geraet-${Math.random()}`, more = {}) => post("open", { app: "Skyfin", version: "1", deviceId, device: "TV", title: "Wohnzimmer", ...more });
const login = (code, password = "geheim", name = "Alex") => post("login", { code, name, password });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
(async () => {
  let a = await open();
  ok("Code und Geheimnis", /^[A-Z2-9]{8}$/.test(a.code) && a.secret.length === 64 && a.headers.get("cache-control") === "no-store", a.text);
  ok("wartet", (await post("poll", { secret: a.secret })).state === "waiting");
  let look = await post("look", { code: `${a.code.slice(0, 4).toLowerCase()}-${a.code.slice(4)}` });
  ok("Handy sieht Gerät und Server, kein Geheimnis", look.device === "Wohnzimmer" && look.server === "Testserver" && !look.text.includes(a.secret), look.text);
  ok("Fernseher merkt das Handy", (await post("poll", { secret: a.secret })).state === "seen");
  const wrong = await login(a.code, "falsch");
  ok("falsches Passwort", wrong.status === 403 && wrong.reason === "wrong" && wrong.left === 4, wrong.text);
  ok("unbekannter Nutzer sieht gleich aus", (await login(a.code, "x", "Niemand")).reason === "wrong");
  const right = await login(a.code);
  ok("richtiges Passwort, Handy bekommt keinen Schlüssel", right.status === 200 && right.text === '{"done":true}', right.text);
  ok("Code ist danach verbraucht", (await login(a.code)).status === 404 && (await post("look", { code: a.code })).status === 404);
  ok("Code statt Geheimnis hilft nicht", (await post("poll", { secret: a.code })).state === "gone");
  const done = await post("poll", { secret: a.secret });
  ok("Fernseher bekommt die Anmeldung", done.state === "done" && done.userId === "1".repeat(32) && Boolean(done.token), done.text);
  ok("genau einmal", (await post("poll", { secret: a.secret })).state === "gone");

  a = await open();
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await login(a.code, "falsch" + i)).status);
  ok("nach fünf falschen Passwörtern ist Schluss", tries.join() === "403,403,403,403,403,404" && (await login(a.code)).status === 404, tries.join());
  ok("der Fernseher holt dann einen neuen", (await post("poll", { secret: a.secret })).state === "gone");

  a = await open();
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => login(a.code, "falsch" + i)));
  ok("gleichzeitig wird nur ein Passwort geprüft", many.filter((x) => x.status === 403).length <= 2, many.map((x) => x.status).join());
  ok("gesperrtes Konto", (await login(a.code, "geheim", "Gesperrt")).reason === "refused");
  const broken = await login(a.code, "geheim", "Kaputt");
  ok("Serverfehler ohne Einzelheiten", broken.status === 500 && broken.text === '{"reason":"server"}', broken.text);
  ok("danach geht es weiter", (await login(a.code)).status === 200);
  await post("poll", { secret: a.secret });

  const first = await open("gleich");
  const second = await open("gleich");
  ok("neuer Code ersetzt den alten desselben Geräts", (await post("look", { code: first.code })).status === 404 && (await post("look", { code: second.code })).status === 200);
  for (const [name, path, data] of [["ohne Gerät", "open", { deviceId: " " }], ["ohne Namen", "login", { code: second.code, name: "", password: "x" }], ["ohne Passwortfeld", "login", { code: second.code, name: "Alex" }], ["sehr langes Passwort", "login", { code: second.code, name: "Alex", password: "x".repeat(2000) }]]) {
    const answer = await post(path, data);
    ok(name, answer.status === 400, answer.status);
  }
  ok("riesige Anfrage", [400, 413].includes((await post("open", { deviceId: "x".repeat(9000) })).status));
  ok("falscher Inhaltstyp (fremde Seite)", (await fetch(`${BASE}/Skyfin/tv/login`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status === 415);
  ok("leere Abfrage", (await post("poll", {})).state === "gone" && (await post("poll", { secret: "ä".repeat(64) })).state === "gone");
  const evil = await open("boese", { title: '<img src=x onerror="alert(1)">\u0000\n', device: "a\r\nb" });
  look = await post("look", { code: evil.code });
  ok("Steuerzeichen entfernt", !/[\u0000-\u001f]/.test(look.device), look.text);

  // Kurze Dauer: prüft das Ablaufen, und die vielen Codes danach sperren niemanden aus.
  const lasting = (seconds) => fetch(`${BASE}/mock/tv-dauer?sekunden=${seconds}`, { method: "POST" });
  await lasting(0.3);
  const old = await open("alt");
  await sleep(400);
  ok("abgelaufener Code", (await login(old.code)).status === 404 && (await post("poll", { secret: old.secret })).state === "gone");
  await lasting(3);
  let opened = 0;
  let last;
  for (let i = 0; i < 14; i++) if ((last = await open()).status === 200) opened++;
  ok("höchstens zehn offene je Adresse", last.status === 429 && opened < 11, `${opened} ${last.status}`);

  await lasting(300);
  const page = await fetch(`${BASE}/Skyfin/tv`);
  ok("Seite mit Schutzkopfzeilen", page.status === 200 && /frame-ancestors 'none'/.test(page.headers.get("content-security-policy")) && page.headers.get("referrer-policy") === "no-referrer");
  for (const file of ["tv.js", "tv.css", "qr.js"]) ok(file, (await fetch(`${BASE}/Skyfin/tv/${file}`)).status === 200);
  console.log(failed ? `${failed} Fehler` : "alles ok");
  process.exit(failed ? 1 : 0);
})();
