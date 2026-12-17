// Vergleicht unseren QR-Code Punkt für Punkt mit der Bibliothek, die npm mitbringt (qrcode-terminal), über alle Größen und Masken.
const path = require("path");
require("../../src/Jellyfin.Plugin.Skyfin/Web/qr.js");
const vendor = path.join(path.dirname(process.execPath), "node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode");
const QRCode = require(vendor);
const LEVEL_M = 0;
let failed = 0;
const sizes = new Set();
for (let length = 1; length <= 213; length += 1) {
  const text = ("https://film.beispiel.de/Skyfin/rooms/" + "0a9f".repeat(60)).slice(0, length);
  const mine = skyfinQr(text);
  const version = (mine.length - 17) / 4;
  sizes.add(version);
  const other = new QRCode(version, LEVEL_M);
  other.addData(text);
  const same = [0, 1, 2, 3, 4, 5, 6, 7].some((mask) => {
    other.makeImpl(false, mask);
    return mine.every((row, r) => row.every((dark, c) => dark === other.isDark(r, c)));
  });
  if (!same) failed++, console.log("FEHLER bei Länge", length, "Größe", version);
}
if (skyfinQr("x".repeat(214)) !== null) failed++, console.log("FEHLER: zu langer Text");
console.log(failed ? `${failed} Abweichungen` : `ok     QR-Code gleicht der Vergleichsbibliothek (Größen ${[...sizes].join(", ")})`);
process.exit(failed ? 1 : 0);
