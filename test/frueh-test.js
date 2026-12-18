(async () => {
  const ADMIN = { Authorization: 'MediaBrowser Token="test"', "Content-Type": "application/json" };
  const post = (path, body, h = ADMIN) => fetch("/Skyfin/profiles" + path, { method: "POST", headers: h, body: JSON.stringify(body) }).then((r) => r.json());
  let all = await fetch("/Skyfin/profiles", { headers: ADMIN }).then((r) => r.json());
  if (!all.profiles.find((p) => p.name === "Kind")) all = await post("", { name: "Kind", age: 6 });
  const kid = all.profiles.find((p) => p.name === "Kind").id;
  const h = new Date().getHours();
  const shut = { screenFrom: (h + 2) % 24, screenUntil: ((h + 3) % 24) + 1 };
  const kidToken = (await post(`/${kid}/switch`, {}, { ...ADMIN, Authorization: 'MediaBrowser Token="admin"' })).token;
  const look = async (name, { user, token, limit, hash, slow, hint, chosen, login }, want) => {
    await post("/" + kid, { name: "Kind", age: 6, ...limit });
    document.cookie = `langsam=${slow || 0};path=/`;
    if (login) localStorage.removeItem("jellyfin_credentials");
    else localStorage.setItem("jellyfin_credentials", JSON.stringify({ Servers: [{ Id: "srv", UserId: user, AccessToken: token, DateLastAccessed: 1 }] }));
    localStorage.removeItem("skyfin-screen-user");
    if (hint) localStorage.setItem("skyfin-screen-user", user);
    if (chosen === false) sessionStorage.removeItem("skyfin-profile");
    else sessionStorage.setItem("skyfin-profile", user);
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;inset:0;width:1200px;height:800px;z-index:2147483647;border:0";
    f.src = "/?x=" + Math.random() + (login ? "&abgemeldet" : "") + hash;
    let t0 = performance.now();
    document.body.appendChild(f);
    if (login) {
      await new Promise((r) => setTimeout(r, 1800)); // Zeit, die jemand zum Tippen braucht
      t0 = performance.now();
      f.contentWindow.mockLogin(user, token);
    }
    const steps = [];
    while (performance.now() - t0 < 4000 + Math.min(slow || 0, 5500)) {
      await new Promise((r) => setTimeout(r, 15));
      let d;
      try { d = f.contentDocument; } catch { continue; }
      if (!d || !d.body || d.URL === "about:blank") continue;
      const at = d.elementFromPoint(600, 400);
      const what = !at ? "leer" : at.closest("#skyfin-boot") ? "laden" : at.closest(".skyfin-screen-lock") ? "SPERRE" : at.closest(".skyfin-who") ? "auswahl" : "SEITE";
      if (!steps.length || steps[steps.length - 1][0] !== what) steps.push([what, Math.round(performance.now() - t0)]);
    }
    f.remove();
    const line = steps.map((s) => s.join("@")).join(" > ");
    return `${want(steps.map((s) => s[0])) ? "ok" : "FEHLER"} ${name}: ${line}`;
  };
  const never = (s) => !s.includes("SEITE") && s[s.length - 1] === "SPERRE";
  const ends = (w) => (s) => s[s.length - 1] === w;
  const K = { user: kid, token: kidToken };
  const A = { user: "1".repeat(32), token: "test" };
  const out = [];
  const S = { user: "2".repeat(32), token: "sam" };
  const chooser = (s) => !s.includes("SEITE") && s[s.length - 1] === "auswahl";
  out.push(await look("Anmelden, mit Profilen", { ...A, limit: {}, hash: "#/login", login: true, chosen: false }, chooser));
  out.push(await look("Anmelden, Server langsam", { ...A, limit: {}, hash: "#/login", login: true, chosen: false, slow: 2000 }, chooser));
  out.push(await look("Wieder angemeldet im selben Reiter", { ...A, limit: {}, hash: "#/login", login: true }, chooser));
  out.push(await look("Anmelden, ohne Profile", { ...S, limit: {}, hash: "#/login", login: true, chosen: false }, (s) => s[0] === "laden" && ends("SEITE")(s)));
  out.push(await look("gesperrt, Startseite", { ...K, limit: shut, hash: "#/home" }, never));
  out.push(await look("gesperrt, Server langsam", { ...K, limit: shut, hash: "#/home", slow: 3000 }, never));
  out.push(await look("gesperrt, Filmseite", { ...K, limit: shut, hash: "#/details?id=m1", hint: true }, never));
  out.push(await look("gesperrt, Wer schaut zuerst", { ...K, limit: shut, hash: "#/home", chosen: false }, (s) => !s.includes("SEITE") && s[s.length - 1] === "auswahl"));
  out.push(await look("erlaubt mit Minuten", { ...K, limit: { screenMinutes: 60 }, hash: "#/home" }, ends("SEITE")));
  out.push(await look("Inhaber", { ...A, limit: shut, hash: "#/home" }, ends("SEITE")));
  out.push(await look("Inhaber, Filmseite", { ...A, limit: shut, hash: "#/details?id=m1" }, (s) => !s.includes("laden") && ends("SEITE")(s)));
  out.push(await look("Server antwortet gar nicht", { ...K, limit: { screenMinutes: 60 }, hash: "#/home", slow: 9000 }, ends("SEITE")));
  window.__out = out;
})().catch((e) => (window.__out = String(e.stack)));
