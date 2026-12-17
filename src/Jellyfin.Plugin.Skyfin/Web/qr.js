/* QR-Code für die Einladung, nach ISO/IEC 18004: Bytes, Fehlerkorrektur M, Größe 1 bis 10 (bis 213 Zeichen). Ergebnis: Zeilen aus true/false. */
globalThis.skyfinQr = (text) => {
  "use strict";
  const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346]; // Codewörter je Größe
  const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // davon Prüfwörter je Block
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const bytes = new TextEncoder().encode(text);
  const room = (v) => TOTAL[v - 1] - CHECK[v - 1] * BLOCKS[v - 1];
  let version = 1;
  while (version <= 10 && bytes.length > room(version) - (version < 10 ? 2 : 3)) version++;
  if (version > 10) return null;

  /* Daten: Art, Länge, Inhalt, Füllung */
  const bits = [];
  const put = (value, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => put(byte, 8));
  put(0, Math.min(4, room(version) * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < room(version); pad ^= 0xec ^ 0x11) data.push(pad);

  /* Prüfwörter nach Reed-Solomon im Körper GF(256) */
  const times = (a, b) => {
    let result = 0;
    for (; b; b >>= 1, a = (a << 1) ^ (a & 128 ? 0x11d : 0)) if (b & 1) result ^= a;
    return result;
  };
  const degree = CHECK[version - 1];
  let generator = [1];
  for (let i = 0, root = 1; i < degree; i++, root = times(root, 2)) {
    const next = [...generator, 0];
    generator.forEach((factor, n) => (next[n + 1] ^= times(factor, root)));
    generator = next;
  }
  const checkOf = (block) => {
    const rest = [...block, ...Array(degree).fill(0)];
    block.forEach((_, i) => {
      const lead = rest[i];
      generator.forEach((factor, n) => (rest[i + n] ^= times(factor, lead)));
    });
    return rest.slice(block.length);
  };

  /* Auf Blöcke verteilen (die hinteren sind um eins länger) und verschränken */
  const count = BLOCKS[version - 1];
  const short = Math.floor(data.length / count);
  const blocks = [];
  for (let i = 0, at = 0; i < count; i++) {
    const size = short + (i >= count - (data.length % count) ? 1 : 0);
    blocks.push(data.slice(at, (at += size)));
  }
  const checks = blocks.map(checkOf);
  const words = [];
  for (let i = 0; i <= short; i++) blocks.forEach((block) => i < block.length && words.push(block[i]));
  for (let i = 0; i < degree; i++) checks.forEach((check) => words.push(check[i]));

  /* Feste Muster */
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (row, col, dark) => {
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    grid[row][col] = Boolean(dark);
    fixed[row][col] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [row, col] of [[3, 3], [3, size - 4], [size - 4, 3]]) {
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const ring = Math.max(Math.abs(x), Math.abs(y));
        set(row + y, col + x, ring !== 2 && ring !== 4);
      }
    }
  }
  const centers = ALIGN[version - 1];
  const last = centers.length - 1;
  centers.forEach((row, i) =>
    centers.forEach((col, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(row + y, col + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    })
  );
  /** Angaben mit angehängten Prüfbits (BCH). */
  const guarded = (value, length, divisor) => {
    let rest = value;
    for (let i = 0; i < length; i++) rest = (rest << 1) ^ ((rest >> (length - 1)) * divisor);
    return (value << length) | rest;
  };
  if (version >= 7) {
    const info = guarded(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, (info >> i) & 1);
      set(b, a, (info >> i) & 1);
    }
  }
  const format = (mask) => {
    const info = guarded(mask, 10, 0x537) ^ 0x5412; // 00 = Fehlerkorrektur M
    const bit = (i) => (info >> i) & 1;
    for (let i = 0; i < 6; i++) set(i, 8, bit(i));
    set(7, 8, bit(6));
    set(8, 8, bit(7));
    set(8, 7, bit(8));
    for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) set(8, size - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) set(size - 15 + i, 8, bit(i));
    set(size - 8, 8, true);
  };
  format(0);

  /* Daten im Zickzack von rechts unten */
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      for (const col of [right, right - 1]) {
        const row = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (fixed[row][col]) continue;
        grid[row][col] = n < words.length * 8 && ((words[n >> 3] >> (7 - (n & 7))) & 1) === 1;
        n++;
      }
    }
  }

  /* Die Maske wählen, die am wenigsten große Flächen und Streifen übrig lässt */
  const MASKS = [
    (r, c) => (r + c) % 2,
    (r) => r % 2,
    (r, c) => c % 3,
    (r, c) => (r + c) % 3,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2,
    (r, c) => ((r * c) % 2) + ((r * c) % 3),
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2,
  ];
  const flip = (mask) => {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!fixed[r][c] && MASKS[mask](r, c) === 0) grid[r][c] = !grid[r][c];
  };
  const penalty = () => {
    let points = 0;
    let dark = 0;
    for (let i = 0; i < size; i++) {
      for (const at of [(k) => grid[i][k], (k) => grid[k][i]]) {
        let run = 0;
        let line = "";
        for (let k = 0; k < size; k++) {
          run = k && at(k) === at(k - 1) ? run + 1 : 1;
          if (run === 5) points += 3;
          else if (run > 5) points++;
          line += at(k) ? 1 : 0;
        }
        for (const finder of ["10111010000", "00001011101"]) for (let f = line.indexOf(finder); f >= 0; f = line.indexOf(finder, f + 1)) points += 40;
      }
      for (let k = 0; k < size; k++) {
        if (grid[i][k]) dark++;
        if (i && k && grid[i][k] === grid[i - 1][k] && grid[i][k] === grid[i][k - 1] && grid[i][k] === grid[i - 1][k - 1]) points += 3;
      }
    }
    return points + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  };
  let chosen = 0;
  let least = Infinity;
  MASKS.forEach((_, mask) => {
    format(mask);
    flip(mask);
    const points = penalty();
    if (points < least) [least, chosen] = [points, mask];
    flip(mask);
  });
  format(chosen);
  flip(chosen);
  return grid;
};
