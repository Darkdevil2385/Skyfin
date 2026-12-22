/* Handyseite zum QR-Code am Fernseher. Eigenständig, ohne skyfin.js und ohne Jellyfin-Anmeldung auf dem Handy. */
(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  /* Sprache: deutsche Texte sind die Schlüssel, wie in skyfin.js. */
  let words = {};
  const T = (text, value) => (words[text] ?? text).replace("{0}", () => value ?? "");
  const wanted = (navigator.language || "en").slice(0, 2).toLowerCase();
  if (wanted !== "de") {
    for (const code of new Set([wanted, "en"])) {
      const response = await fetch(`lang/${code}.json`).catch(() => null);
      if (!response || !response.ok) continue;
      words = { ...(await response.json()).ui, ...words };
      if (code === wanted) document.documentElement.lang = code;
    }
    document.querySelectorAll("[data-t]").forEach((node) => (node.textContent = T(node.textContent)));
  }

  const show = (name) => ["wait", "code-form", "login", "done"].forEach((part) => ($(part).hidden = part !== name));
  const post = async (name, data) => {
    const response = await fetch(`tv/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    return { status: response.status, ...(await response.json().catch(() => ({}))) };
  };

  // Der Code steht hinter dem #, damit er in keinem Serverprotokoll landet.
  let code = decodeURIComponent(location.hash.slice(1));

  const askCode = (problem = "") => {
    $("code-error").textContent = problem;
    show("code-form");
    $("code").value = "";
    $("code").focus();
  };

  const look = async () => {
    show("wait");
    const answer = await post("look", { code }).catch(() => ({ status: 0 }));
    if (answer.status === 200) {
      $("device").textContent = T("„{0}“ anmelden", answer.device);
      $("server").textContent = T("bei {0}", answer.server);
      $("error").textContent = "";
      show("login");
      $("name").focus();
    } else if (answer.status === 404) askCode(T("Dieser Code gilt nicht mehr. Dein Fernseher zeigt einen neuen."));
    else askCode(T("Der Server ist gerade nicht erreichbar."));
  };

  $("code-form").addEventListener("submit", (event) => {
    event.preventDefault();
    code = $("code").value;
    look();
  });

  $("login").addEventListener("submit", async (event) => {
    event.preventDefault();
    if ($("go").disabled) return;
    $("go").disabled = true;
    $("error").textContent = "";
    const answer = await post("login", { code, name: $("name").value, password: $("password").value }).catch(() => ({ status: 0 }));
    $("go").disabled = false;
    if (answer.status === 200) {
      $("password").value = "";
      history.replaceState(null, "", location.pathname);
      return show("done");
    }
    if (answer.status === 404 || answer.left === 0) return askCode(T("Dieser Code gilt nicht mehr. Dein Fernseher zeigt einen neuen."));
    if (answer.reason === "wrong") {
      $("password").value = "";
      $("password").focus();
      $("error").textContent = T("Benutzer oder Passwort stimmt nicht.");
    } else if (answer.reason === "refused") $("error").textContent = T("Dieses Konto darf sich gerade nicht anmelden.");
    else $("error").textContent = T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
  });

  window.addEventListener("hashchange", () => {
    code = decodeURIComponent(location.hash.slice(1));
    if (code) look();
  });
  if (code) look();
  else askCode();
})();
