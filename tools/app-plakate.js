// Die Android-App kann kein SVG. Für ihre Bilder in docs macht dieses Werkzeug aus den gezeichneten Plakaten des Testservers PNG-Dateien.
//
// Aufruf:  node tools/app-plakate.js <Ordner>      (Testserver läuft auf Port 8097, Microsoft Edge ist da)
// Danach:  MOCK_PLAKATE=<Ordner> MOCK_SHOTS=1 MOCK_LANG=en node test/mock-server.js profile
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const OUT = path.resolve(process.argv[2]);
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const some = (letter, count) => Array.from({ length: count }, (_, i) => `${letter}${i}`);
const wanted = [
  ...[...some("m", 36), ...some("s", 8)].flatMap((id) => ["Primary", "Backdrop", "Logo"].map((type) => [id, type])),
  ...[...some("e", 12), ...some("al", 6), ...some("ar", 4), ...some("pl", 2), ...some("pod", 12), ...some("st", 20), ...some("p", 9)].map((id) => [id, "Primary"]),
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=9360", `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "plakate-"))}`, "http://localhost:8097/mock/last-play"], { stdio: "ignore" });
  try {
    let page;
    for (let i = 0; i < 50 && !page; i++) {
      await wait(200);
      page = await fetch("http://127.0.0.1:9360/json/list").then((r) => r.json(), () => []).then((all) => all.find((one) => one.type === "page" && one.url.includes("last-play")));
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));
    let count = 0;
    const open = new Map();
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (open.has(message.id)) open.get(message.id)(message.result);
    };
    const run = (expression) => new Promise((resolve) => {
      open.set(++count, resolve);
      ws.send(JSON.stringify({ id: count, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    await wait(1500);
    for (const [id, type] of wanted) {
      const answer = await run(`(async () => { const i = new Image(); i.src = "/Items/${id}/Images/${type}"; await i.decode(); const c = document.createElement("canvas"); const f = Math.min(1, 1280 / i.naturalWidth); c.width = i.naturalWidth * f; c.height = i.naturalHeight * f; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/png").split(",")[1]; })()`);
      if (typeof answer.result.value === "string") fs.writeFileSync(path.join(OUT, `${id}-${type}.png`), Buffer.from(answer.result.value, "base64"));
      else console.log("fehlt", id, type);
    }
    console.log(fs.readdirSync(OUT).length, "Bilder");
  } finally {
    edge.kill();
    setTimeout(() => process.exit(), 200);
  }
})();
