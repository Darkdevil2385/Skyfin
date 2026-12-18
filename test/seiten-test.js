/**
 * Wie schnell stehen Film-, Serien- und Bibliotheksseiten nach dem Klick? Im Browser über „skyfin-mock“ (Port 8097):
 *   Skript /mock/seiten-test.js laden, dann  await seitenMessen(100)   (100 = Antwortzeit des Testservers in ms)
 */
(() => {
  const until = async (f, ms = 12000) => {
    for (const end = performance.now() + ms; performance.now() < end; ) {
      const value = f();
      if (value) return value;
      await new Promise((r) => setTimeout(r, 5));
    }
    return null;
  };
  const lag = (ms) => (document.cookie = `traege=${ms};path=/`);

  /** Öffnet Skyfin in einem Rahmen und wartet, bis die Startseite fertig ist. */
  const open = async (hash = "#/home") => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;inset:0;width:1300px;height:850px;z-index:2147483647;border:0";
    f.src = `/?r=${Math.random()}${hash}`;
    document.body.appendChild(f);
    await until(() => f.contentWindow.performance.getEntriesByName("skyfin-home").length || (hash !== "#/home" && f.contentDocument.querySelector(".skyfin-page-body:not(.is-loading)")));
    return f;
  };
  const go = async (f, hash) => {
    f.contentWindow.location.hash = hash;
    await new Promise((r) => setTimeout(r, 400));
  };

  /** Zeiten vom Klick an, bis die genannten Dinge auf der Seite stehen. */
  const times = async (f, click, marks) => {
    const t0 = performance.now();
    click(f.contentDocument);
    const out = {};
    await until(() => {
      Object.entries(marks).forEach(([key, test]) => {
        if (out[key] == null && test(f.contentDocument)) out[key] = Math.round(performance.now() - t0);
      });
      return Object.keys(marks).every((key) => out[key] != null);
    });
    return out;
  };
  const row = (d, re) => [...d.querySelectorAll(".skyfin-page .skyfin-row:not(.is-waiting)")].some((r) => re.test(r.textContent));
  const film = {
    titel: (d) => d.querySelector(".skyfin-page .skyfin-dv-title"),
    knoepfe: (d) => d.querySelector(".skyfin-page .skyfin-dv-actions"),
    aehnliche: (d) => row(d, /Das könnte dir auch gefallen/),
  };
  const serie = {
    titel: film.titel,
    knoepfe: film.knoepfe,
    folgen: (d) => d.querySelector(".skyfin-page .skyfin-dv-ep"),
  };
  const raster = { karten: (d) => d.querySelector(".skyfin-page .skyfin-grid:not(.is-waiting) .skyfin-card") };
  const link = (d, href) => [...d.querySelectorAll(".skyfin-home a")].find((a) => (a.getAttribute("href") || "").includes(href));
  // Karten in „Weiterschauen“ starten die Wiedergabe, die zählen hier nicht.
  const cards = (d, kind) => [...d.querySelectorAll(".skyfin-rows .skyfin-row")].filter((r) => !/^Weiterschauen/.test(r.textContent)).flatMap((r) => [...r.querySelectorAll(`.skyfin-card[data-kind="${kind}"]`)]);
  const press = (node) => {
    ["pointerover", "mouseenter", "pointerdown", "mousedown", "pointerup", "mouseup"].forEach((type) =>
      node.dispatchEvent(new (type.startsWith("p") ? node.ownerDocument.defaultView.PointerEvent : node.ownerDocument.defaultView.MouseEvent)(type, { bubbles: type !== "mouseenter", cancelable: true, pointerType: "mouse" }))
    );
    node.click();
  };

  const seitenMessen = async (ms) => {
    const out = [];
    lag(0);
    localStorage.removeItem("skyfin_prefs_u1");
    localStorage.setItem("skyfin_top_mode", "series");
    const f = await open();
    try {
      lag(ms);
      out.push({ seite: "Film", ...(await times(f, (d) => press(cards(d, "Movie")[0]), film)) });
      await go(f, "#/home");
      out.push({ seite: "Film, Maus kurz vorher darauf", ...(await hover(f, (d) => cards(d, "Movie")[1], film)) });
      await go(f, "#/home");
      out.push({ seite: "Film, zum zweiten Mal", ...(await times(f, (d) => press(cards(d, "Movie")[0]), film)) });
      await go(f, "#/home");
      out.push({ seite: "Serie", ...(await times(f, (d) => press(cards(d, "Series")[0]), serie)) });
      await go(f, "#/home");
      out.push({ seite: "Serie, Maus kurz vorher darauf", ...(await hover(f, (d) => cards(d, "Series")[1], serie)) });
      await go(f, "#/home");
      out.push({ seite: "Bibliothek", ...(await times(f, (d) => link(d, "topParentId=lib1").click(), raster)) });
      await go(f, "#/home");
      await new Promise((r) => setTimeout(r, 1500));
      out.push({ seite: "Bibliothek, zum zweiten Mal", ...(await times(f, (d) => link(d, "topParentId=lib1").click(), raster)) });
    } catch (error) {
      out.push(String(error.stack));
    } finally {
      lag(0);
      f.remove();
    }
    return out;
  };
  const hover = async (f, pick, marks) => {
    const node = pick(f.contentDocument);
    const W = f.contentWindow;
    node.dispatchEvent(new W.PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    await new Promise((r) => setTimeout(r, 400));
    return times(f, () => press(node), marks);
  };
  /** Prüft das Verhalten: nichts doppelt, nichts Veraltetes, nichts vom falschen Titel. */
  const seitenTest = async () => {
    const out = [];
    const check = (name, ok, info) => out.push(`${ok ? "ok    " : "FEHLER"} ${name}${ok ? "" : ` ${JSON.stringify(info)}`}`);
    const store = async (mode, action) => {
      const db = await new Promise((ok, no) => {
        const q = indexedDB.open("skyfin", 1);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      });
      const value = await new Promise((ok) => {
        const t = db.transaction("home", mode);
        const q = action(t.objectStore("home"));
        t.oncomplete = () => ok(q.result);
      });
      db.close();
      return value;
    };
    lag(0);
    localStorage.removeItem("skyfin_prefs_u1");
    Object.keys(localStorage).filter((key) => key.startsWith("skyfin-grid-")).forEach((key) => localStorage.removeItem(key));
    localStorage.setItem("skyfin_top_mode", "series");
    const f = await open();
    await store("readwrite", (s) => s.delete("grid|u1|skyfin-grid-lib-lib1"));
    const d = f.contentDocument;
    const w = f.contentWindow;
    const page = () => d.querySelector(".skyfin-page");
    const idle = () => until(() => d.querySelector(".skyfin-page-body") && !d.querySelector(".skyfin-page-body.is-loading"));
    const asked = (re) => w.performance.getEntriesByType("resource").filter((e) => re.test(e.name)).length;
    w.performance.setResourceTimingBufferSize(5000);
    const errors = [];
    w.addEventListener("error", (e) => errors.push(e.message));
    w.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason && e.reason.stack)));
    const warn = w.console.warn;
    w.console.warn = (...args) => (errors.push(args.map(String).join(" ")), warn.apply(w.console, args));
    try {
      lag(60);
      // Film
      let node = cards(d, "Movie")[0];
      const name = node.title;
      press(node);
      await until(() => page().querySelector(".skyfin-dv-hero"));
      const early = page().querySelector(".skyfin-dv-hero");
      check("Film: Kopf aus der Karte, noch nicht bedienbar", early.inert && early.textContent.includes(name) | !!early.querySelector("img[alt]") && !early.querySelector("button"), early.outerHTML.slice(0, 300));
      await idle();
      check("Film: genau ein Kopf mit Knöpfen", page().querySelectorAll(".skyfin-dv-hero").length === 1 && !page().querySelector(".skyfin-dv-hero").inert && page().querySelector(".skyfin-dv-actions"), "");
      check("Film: keine Platzhalter übrig", !page().querySelector(".is-waiting:not(.skyfin-dv-chips), .skyfin-dv-lower > [hidden]"), "");
      const order = [...page().querySelectorAll(".skyfin-dv-lower .skyfin-row-title")].map((x) => x.textContent);
      out.push(`       Reihen: ${order.join(" | ")}`);

      // Merken: danach muss die Seite neu fragen.
      const id = new URLSearchParams(w.location.hash.split("?")[1]).get("id");
      const one = new RegExp(`/Items/${id}\\?`);
      const before = asked(one);
      await go(f, "#/home");
      press(cards(d, "Movie")[0]);
      await idle();
      check("Film, zweites Mal: ohne neue Abfrage", asked(one) === before, [before, asked(one)]);
      [...page().querySelectorAll(".skyfin-dv-btn")].find((b) => /Merken|Gemerkt/.test(b.textContent)).click();
      await new Promise((r) => setTimeout(r, 300));
      await go(f, "#/home");
      press(cards(d, "Movie")[0]);
      await idle();
      check("Nach dem Merken: frisch abgefragt", asked(one) > before, [before, asked(one)]);

      // Schnell umentschieden: nur der zweite Film zählt.
      await go(f, "#/home");
      lag(200);
      const [a, b] = cards(d, "Movie").slice(2, 4);
      const hrefs = [a, b].map((x) => x.getAttribute("href"));
      a.click();
      await new Promise((r) => setTimeout(r, 40));
      w.location.hash = hrefs[1];
      await new Promise((r) => setTimeout(r, 1200));
      await idle();
      const title = page().querySelector(".skyfin-dv-title");
      const shown = title.textContent || title.querySelector("img").alt;
      check("Schnell umentschieden: richtiger Film", a.title.replace(/ \d$/, "") !== shown && b.title.replace(/ \d$/, "") === shown && page().querySelectorAll(".skyfin-dv-hero").length === 1, [shown, b.title]);
      lag(60);

      // Serie: Staffel wechseln, Reiter, direkter Aufruf ohne Karte
      await go(f, "#/home");
      press(cards(d, "Series")[0]);
      await until(() => page().querySelector(".skyfin-dv-ep"));
      check("Serie: ein Kopf, Folgen da", page().querySelectorAll(".skyfin-dv-hero").length === 1 && !page().querySelector(".skyfin-dv-hero").inert, "");
      const seasons = [...page().querySelectorAll(".skyfin-dv-seasonbtn")];
      const firstEp = page().querySelector(".skyfin-dv-ep-title").getAttribute("href");
      (seasons.find((x) => !x.classList.contains("is-active")) || seasons[0]).click();
      check("Serie: Staffel gewechselt", seasons.length < 2 || (await until(() => page().querySelector(".skyfin-dv-ep-title").getAttribute("href") !== firstEp, 3000)), firstEp);
      page().querySelector('.skyfin-dv-tabs [data-key="similar"]').click();
      check("Serie: Reiter „Ähnliches“", await until(() => page().querySelector(".skyfin-dv-similar .skyfin-row"), 3000), "");
      w.location.hash = "#/details?id=s3";
      check("Serie ohne Karte davor", await until(() => /id=/.test(w.location.hash) && page().querySelector(".skyfin-dv-ep") && page().querySelectorAll(".skyfin-dv-hero").length === 1, 4000), "");
      w.location.hash = "#/details?id=e1";
      check("Folge", await until(() => page().querySelector(".skyfin-dv--episode .skyfin-dv-actions") && page().querySelector(".skyfin-dv-moreeps"), 4000), "");
      w.location.hash = "#/details?id=p1";
      check("Person", await until(() => page().querySelector(".skyfin-phead") && page().querySelector(".skyfin-drows .skyfin-card") && !page().querySelector(".skyfin-dv-hero"), 4000), "");
      w.location.hash = "#/details?id=bs1";
      check("Sammlung", await until(() => page().querySelector(".skyfin-grid .skyfin-card"), 4000), "");

      // Bibliothek
      const grid = () => page().querySelector(".skyfin-grid");
      const names = () => [...grid().querySelectorAll(".skyfin-card")].map((c) => c.title);
      const full = () => until(() => grid() && !grid().classList.contains("is-waiting") && names().length && /\d/.test(page().querySelector(".skyfin-gridcount").textContent));
      await go(f, "#/home");
      link(d, "topParentId=lib1").click();
      check("Bibliothek, erstes Mal: Platzhalter", await until(() => grid() && grid().classList.contains("is-waiting"), 1000), "");
      await full();
      await new Promise((r) => setTimeout(r, 400));
      const all = names();
      check("Bibliothek: nichts doppelt", new Set([...grid().querySelectorAll("a")].map((c) => c.getAttribute("href"))).size === all.length, all.length);
      await until(() => !page().querySelector(".x"), 1);
      const scroller = page().querySelector(".skyfin-gridscroll");
      scroller.scrollTop = scroller.scrollHeight;
      check("Bibliothek: lädt beim Blättern nach", await until(() => names().length > 60, 4000), names().length);
      const letter = [...page().querySelectorAll(".skyfin-letter")].find((x) => x.textContent === "S");
      letter.click();
      check("Bibliothek: Buchstabe S", await until(() => !grid().classList.contains("is-waiting") && names().length && names().every((n) => n[0] === "S"), 4000), names());
      const KEY = "grid|u1|skyfin-grid-lib-lib1";
      // Erst wenn der neue Stand geschrieben ist, läuft keine Antwort mehr, die unsere Änderung überschreibt.
      const written = async (since) => {
        for (let i = 0; i < 200; i++) {
          const value = await store("readonly", (s) => s.get(KEY));
          if (value && value.time >= since) return value;
          await new Promise((r) => setTimeout(r, 20));
        }
        return null;
      };
      let since = Date.now();
      letter.click();
      const saved = await written(since);
      check("Bibliothek: gemerkt", saved && saved.items.length === 60 && saved.total > 60, saved && saved.items.length);
      const first = saved.items[0].Name;
      saved.items[0].Name = "Alter Name";
      saved.items.splice(1, 0, { ...saved.items[0], Id: "weg", Name: "Geloeschter Film" });
      await store("readwrite", (s) => s.put(saved, KEY));
      await go(f, "#/home");
      lag(150);
      since = Date.now();
      link(d, "topParentId=lib1").click();
      check("Bibliothek, veraltet: erst der alte Stand", await until(() => grid() && names().includes("Geloeschter Film"), 2000), "");
      check("Bibliothek, veraltet: danach berichtigt", await until(() => grid() && names()[0] === first && !names().includes("Geloeschter Film"), 4000), names().slice(0, 3));

      const locked = await written(since);
      locked.look = locked.look.replace("IsAdministrator", "IsAdministratorx");
      locked.items.forEach((item) => (item.Name = "Verboten"));
      await store("readwrite", (s) => s.put(locked, KEY));
      await go(f, "#/home");
      link(d, "topParentId=lib1").click();
      let seen = false;
      await until(() => ((seen = seen || /Verboten/.test(page().innerHTML)), grid() && !grid().classList.contains("is-waiting") && names()[0] === first), 4000);
      check("Bibliothek, andere Rechte: alter Stand nie sichtbar", !seen && names()[0] === first, names().slice(0, 2));

      // Genre: Überschrift ohne und mit angeklickter Karte
      w.location.hash = "#/list?genreId=g1&parentId=lib1";
      check("Genre: Raster und Überschrift", (await full()) && (await until(() => /· Filme/.test((page().querySelector(".skyfin-page-title") || {}).textContent), 3000)), (page().querySelector(".skyfin-page-title") || {}).textContent);
      // Zurück an dieselbe Stelle
      lag(0);
      w.location.hash = "#/home";
      await new Promise((r) => setTimeout(r, 400));
      check("Startseite wieder da", d.querySelector(".skyfin-home").dataset.view === "home" && d.querySelector(".skyfin-rows .skyfin-card"), "");
      const real = errors.filter((text) => !/FavoriteItems/.test(text)); // kennt der Testserver nicht
      check("Keine Fehler in der Konsole", !real.length, real);
    } catch (error) {
      check("Abbruch", false, String(error.stack));
    } finally {
      lag(0);
      f.remove();
      localStorage.removeItem("skyfin_top_mode");
    }
    return out;
  };

  /** Klassisches Layout, Kinderansicht und „Zurück“ an dieselbe Stelle im Raster. */
  const seitenTest2 = async () => {
    const out = [];
    const check = (name, ok, info) => out.push(`${ok ? "ok    " : "FEHLER"} ${name}${ok ? "" : ` ${JSON.stringify(info)}`}`);
    const cookie = (name, value) => (document.cookie = `${name}=${value};path=/`);
    const run = async (name, work) => {
      const f = await open();
      const errors = [];
      const w = f.contentWindow;
      const warn = w.console.warn;
      w.console.warn = (...args) => (errors.push(args.map(String).join(" ")), warn.apply(w.console, args));
      w.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason && e.reason.stack)));
      try {
        await work(f, w, f.contentDocument, () => f.contentDocument.querySelector(".skyfin-page"));
      } catch (error) {
        check(`${name}: Abbruch`, false, String(error.stack));
      }
      check(`${name}: keine Fehler in der Konsole`, !errors.length, errors);
      f.remove();
    };
    const idle = (d) => until(() => d.querySelector(".skyfin-page-body") && !d.querySelector(".skyfin-page-body.is-loading"));
    lag(0);
    try {
      cookie("klassisch", 1);
      await run("Klassisch", async (f, w, d, page) => {
        lag(80);
        press(cards(d, "Movie")[0]);
        await until(() => page().querySelector(".skyfin-dhead"));
        await idle(d);
        const titles = [...page().querySelectorAll(".skyfin-drows .skyfin-row-title")].map((x) => x.textContent);
        out.push(`       Reihen: ${titles.join(" | ")}`);
        check("Klassisch: Film", page().querySelectorAll(".skyfin-dhead").length === 1 && !page().querySelector(".skyfin-dv-hero, .skyfin-drows > [hidden]") && titles.length > 3, titles);
        for (const type of ["SpecialFeatures", "Similar"]) {
          const n = w.performance.getEntriesByType("resource").filter((e) => e.name.includes(type)).length;
          check(`Klassisch: ${type} nur einmal gefragt`, n === 1, n);
        }
        w.location.hash = "#/details?id=s3";
        check("Klassisch: Serie", await until(() => page().querySelector(".skyfin-grid--seasons .skyfin-card"), 4000), "");
        w.location.hash = "#/details?id=z3_1";
        check("Klassisch: Staffel", await until(() => /z3_1/.test(w.location.hash) && page().querySelector('[href*="id=x3_1_"], [data-item^="x3_1_"], .skyfin-episode, .skyfin-ep') , 4000), page().innerHTML.slice(0, 600));
      });
      cookie("klassisch", 0);

      cookie("kinder", 1);
      await run("Kinder", async (f, w, d, page) => {
        lag(80);
        press(cards(d, "Movie")[0]);
        await idle(d);
        check("Kinder: erlaubter Film", await until(() => page().querySelector(".skyfin-dv-actions"), 3000), "");
        let seen = false;
        w.location.hash = "#/details?id=m4"; // FSK 18
        const blocked = await until(() => ((seen = seen || [...d.querySelectorAll(".skyfin-page .skyfin-dv-hero")].some((h) => /FSK.18/.test(h.textContent))), page().querySelector(".skyfin-kids-blocked")), 4000);
        check("Kinder: Film ab 18 gesperrt und nie zu sehen", blocked && !seen && !page().querySelector(".skyfin-dv-hero"), [!!blocked, seen]);
        w.location.hash = "#/movies?topParentId=lib1&collectionType=movies";
        await until(() => page().querySelector(".skyfin-grid:not(.is-waiting) .skyfin-card"));
        const hrefs = [...page().querySelectorAll(".skyfin-grid .skyfin-card")].map((c) => Number(/id=m(\d+)/.exec(c.getAttribute("href"))[1]));
        check("Kinder: Bibliothek nur bis 6", hrefs.length && hrefs.every((n) => n % 5 < 2), hrefs.slice(0, 10));
      });
      cookie("kinder", 0);

      await run("Zurück", async (f, w, d, page) => {
        link(d, "topParentId=lib1").click();
        await until(() => page().querySelector(".skyfin-grid:not(.is-waiting) .skyfin-card") && page().querySelectorAll(".skyfin-grid .skyfin-card").length >= 60);
        let bad = [...page().querySelectorAll(".skyfin-grid .skyfin-card")].filter((c) => Number((/id=m(\d+)/.exec(c.getAttribute("href")) || [])[1]) % 5 > 1).length;
        check("Nach der Kinderansicht: wieder alle Filme", bad > 0, bad);
        await new Promise((r) => setTimeout(r, 400));
        const scroller = () => page().querySelector(".skyfin-gridscroll");
        for (let i = 0; i < 4; i++) {
          scroller().scrollTop = scroller().scrollHeight;
          await new Promise((r) => setTimeout(r, 300));
        }
        const at = (scroller().scrollTop = Math.round(scroller().scrollHeight * 0.6));
        await new Promise((r) => setTimeout(r, 300));
        lag(100);
        press([...page().querySelectorAll(".skyfin-grid .skyfin-card")].slice(-30)[0]);
        await until(() => page().querySelector(".skyfin-dv-actions"));
        await idle(d);
        w.history.back();
        check("Zurück an dieselbe Stelle", await until(() => scroller() && Math.abs(scroller().scrollTop - at) < 3, 6000), [at, scroller() && scroller().scrollTop]);
      });
    } finally {
      lag(0);
      cookie("klassisch", 0);
      cookie("kinder", 0);
    }
    return out;
  };

  Object.assign(window, { seitenMessen, seitenTest, seitenTest2, seitenHilfen: { open, go, until, lag, press, cards, link, row, times, film, serie, raster } });
})();
