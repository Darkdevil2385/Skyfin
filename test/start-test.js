/**
 * Wie schnell steht die Startseite, und stimmt der gemerkte Stand? Im Browser über „skyfin-real-web“ (Port 8098):
 *   Skript /mock/start-test.js laden, dann  await startTest()  oder nur  await messen("/web/#/home", "Name")
 * Cookie „traege=100“ gibt dem Testserver Antwortzeiten wie bei einem echten Server.
 */
(() => {
  const until = async (f, ms = 15000) => {
    for (const end = performance.now() + ms; performance.now() < end; ) {
      const value = await f();
      if (value) return value;
      await new Promise((r) => setTimeout(r, 10));
    }
    return null;
  };
  // Immer nur kurz öffnen, damit die Seite im Rahmen nicht blockiert wird.
  const store = async (mode, action) => {
    const db = await new Promise((ok, no) => {
      const q = indexedDB.open("skyfin", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("home");
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    });
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction("home", mode);
        const q = action(t.objectStore("home"));
        t.oncomplete = () => ok(q.result);
        t.onerror = () => no(t.error);
      });
    } finally {
      db.close();
    }
  };
  const user = "u1";
  const read = () => store("readonly", (s) => s.get(user));
  const write = (data) => store("readwrite", (s) => s.put(data, user));
  const clear = () => store("readwrite", (s) => s.clear());

  /** Öffnet die Startseite in einem Rahmen. early(d) läuft, sobald die erste Reihe steht; late(d, w), wenn alles frisch ist. */
  const messen = async (url, name, { early, late } = {}) => {
    const before = ((await read().catch(() => null)) || {}).time || 0;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;inset:0;width:1300px;height:850px;z-index:2147483647;border:0";
    f.src = url;
    const t0 = performance.now();
    document.body.appendChild(f);
    const out = { name };
    let first;
    await until(() => {
      const d = f.contentDocument;
      const w = f.contentWindow;
      if (!d || !d.body || d.URL === "about:blank") return false;
      const mark = (key, ok) => out[key] == null && ok && (out[key] = Math.round(performance.now() - t0));
      let ok = false;
      try {
        ok = w.ApiClient && w.ApiClient.accessToken() && w.ApiClient.getCurrentUserId();
      } catch {}
      mark("angemeldet", ok);
      const home = d.querySelector(".skyfin-home");
      mark("oberflaeche", home && !d.getElementById("skyfin-boot"));
      const card = d.querySelector(".skyfin-row:not(.is-waiting) .skyfin-card");
      if (card && out.ersteReihe == null && early) first = early(d, w);
      mark("ersteReihe", card);
      mark("kopfbild", d.querySelector(".skyfin-bg-slot.is-visible"));
      const done = w.performance.getEntriesByName("skyfin-home").length;
      mark("fertig", done);
      return done && out.kopfbild != null;
    });
    const last = late ? await late(f.contentDocument, f.contentWindow, first) : undefined;
    const saved = await until(async () => ((await read()) || {}).time > before, 8000);
    if (!saved) out.nichtGemerkt = true;
    f.remove();
    return { ...out, first, last };
  };

  const startTest = async () => {
    const out = [];
    const check = (name, ok, info) => out.push(`${ok ? "ok    " : "FEHLER"} ${name}${ok ? "" : ` ${JSON.stringify(info)}`}`);
    const page = () => `/web/?r=${Math.random()}#/home`;
    const titles = (d) => [...d.querySelectorAll(".skyfin-row:not(.is-waiting)")].map((row) => `${row.querySelector(".skyfin-row-title").textContent}: ${[...row.querySelectorAll(".skyfin-card")].map((c) => c.title || c.textContent).join(", ")}`);
    const prefs = (settings) => {
      if (settings) localStorage.setItem("skyfin_prefs_u1", JSON.stringify(settings));
      else localStorage.removeItem("skyfin_prefs_u1");
      return fetch("/DisplayPreferences/skyfin?userId=u1&client=Skyfin", { method: "POST", body: JSON.stringify({ Id: "skyfin", Client: "Skyfin", CustomPrefs: settings ? { settings: JSON.stringify(settings) } : {} }) });
    };
    const rows = [
      { type: "ContinueWatchingCombined" },
      { type: "Genres", parentId: "lib1" },
      { type: "Suggestions", parentId: "lib1" },
      { type: "Filter", filter: { kind: "Movie", sort: "Random", maxMinutes: 200 } },
      { type: "RecentlyAdded", parentId: "lib2" },
    ];
    const all = (d) => ({ rows: titles(d), hero: (d.querySelector(".skyfin-header-title img") || {}).alt || d.querySelector(".skyfin-header-title").textContent });
    document.cookie = "traege=40;path=/";
    try {
      await prefs({ design: { themeColors: "Purple", genreCards: "PosterFlow" }, rows: { mode: "Custom", list: rows } });
      await clear();
      const first = await messen(page(), "erstes Mal", { early: (d) => d.querySelectorAll(".skyfin-row.is-waiting").length, late: all });
      check("erstes Mal: alle Reihen da", first.last.rows.length >= 5, first.last.rows);
      check("erstes Mal: Platzhalter für den Rest", first.first > 0, first.first);

      const saved = await read();
      const second = await messen(page(), "wieder", {
        early: (d) => ({ ...all(d), nodes: [...d.querySelectorAll(".skyfin-row")] }),
        late: (d, w, early) => ({ ...all(d), kept: [...d.querySelectorAll(".skyfin-row")].filter((row) => early.nodes.includes(row)).length, waiting: d.querySelectorAll(".is-waiting").length }),
      });
      check("wieder: vor den ersten Antworten gefüllt", second.ersteReihe < second.fertig - 80 && second.first.rows.length >= 4, second);
      check("wieder: nichts neu gezeichnet", second.last.kept >= second.last.rows.length - 1, [second.last.kept, second.last.rows.length]);
      check("wieder: Zufallsreihen stehen still", second.first.rows.filter((r) => !/Genres/.test(r)).every((r) => second.last.rows.includes(r)), [second.first.rows, second.last.rows]);
      check("wieder: Kopfbereich steht still", second.first.hero === second.last.hero && second.first.hero, [second.first.hero, second.last.hero]);
      check("wieder: keine Platzhalter übrig", !second.last.waiting, second.last.waiting);
      const third = await read();
      const suggestions = (data) => data.rows.find((r) => r.row.type === "Filter").result.items.map((i) => i.Id).join();
      check("nächstes Mal: neue Zufallsauswahl", suggestions(saved) !== suggestions(third), "");

      // Veralteter Stand: ein gelöschter Titel, ein alter Name, eine Reihe zu viel.
      const old = await read();
      old.rows.find((r) => r.row.type === "RecentlyAdded").result.items[0].Name = "Alter Name";
      const random = old.rows.find((r) => r.row.type === "Suggestions").result;
      random.items.unshift({ ...random.items[0], Id: "gibtesnicht", Name: "Geloeschter Film" });
      old.rows.push({ row: { ...old.rows.find((r) => r.row.type === "RecentlyAdded").row, parentId: "lib1" }, result: { title: "Reihe zu viel", items: [random.items[0]] } });
      await write(old);
      const changed = await messen(page(), "veraltet", { early: (d) => titles(d).join("|"), late: (d) => titles(d).join("|") });
      check("veraltet: erst der alte Stand", /Alter Name/.test(changed.first) && /Geloeschter Film/.test(changed.first) && /Reihe zu viel/.test(changed.first), changed.first);
      check("veraltet: danach berichtigt", !/Alter Name|Geloeschter Film|Reihe zu viel/.test(changed.last), changed.last);

      // Rechte des Kontos geändert (z. B. Jugendschutz): Der gemerkte Stand darf nicht einmal kurz erscheinen.
      const locked = await read();
      locked.print = locked.print.replace("EnableMediaPlayback", "EnableMediaPlaybackx");
      locked.rows.forEach((r) => r.result && r.result.items.forEach((item) => (item.Name = "Verboten")));
      locked.slides.forEach((item) => (item.Name = "Verboten"));
      await write(locked);
      const seen = [];
      let watching = true;
      (async () => {
        while (watching) {
          const frame = document.querySelector("iframe");
          const d = frame && frame.contentDocument;
          if (d && d.body && /Verboten/.test(d.body.innerHTML)) seen.push(1);
          await new Promise((r) => setTimeout(r, 5));
        }
      })();
      await messen(page(), "andere Rechte");
      watching = false;
      check("andere Rechte: alter Stand nie sichtbar", !seen.length, seen.length);

      // Andere Reihen eingestellt: alter Stand gilt nicht.
      await prefs({ design: { themeColors: "Purple" }, rows: { mode: "Custom", list: rows.slice(4) } });
      const fewer = await messen(page(), "andere Reihen", { late: (d) => titles(d).map((r) => r.split(":")[0]) });
      check("andere Reihen: nur die gewählten", !fewer.last.some((t) => /Genres/.test(t)), fewer.last);

      // Kaputter Stand: lädt wie beim ersten Mal.
      await write({ ...(await read()), rows: [{ row: null }], slides: [null] });
      const broken = await messen(page(), "kaputt", { late: titles });
      check("kaputter Stand: Startseite trotzdem da", broken.last && broken.last.length > 0, broken.last);
    } finally {
      document.cookie = "traege=0;path=/";
      await prefs(null);
      await clear();
    }
    return out;
  };
  Object.assign(window, { messen, startTest, startClear: clear });
})();
