/* Skyfin-Neustart-Helfer: steht direkt in der index.html, solange Skyfin deaktiviert ist.
   Zeigt auf der Plugin-Seite von Skyfin einen Neustart-Knopf, sobald Jellyfin den Status "Restart" meldet. */
(function () {
  if (window.__skyfinRestartHelper) return;
  window.__skyfinRestartHelper = true;

  // Läuft ohne das übrige Skyfin, deshalb stehen hier beide Sprachen direkt im Code.
  function tr(german, english) {
    return /^de/i.test(document.documentElement.lang || navigator.language || "de") ? german : english;
  }

  var ID = "5f6c2a3e8b1d4c7a9e2f3a6b7c8d9e01";
  var box = null;
  var busy = false;
  var lastCheck = 0;
  var pending = false;
  // "enabled": aktiviert, aber noch nicht geladen. "disabled": deaktiviert, läuft bis zum Neustart noch im Server.
  var mode = "";
  var shownMode = "";

  function api() {
    var client = window.ApiClient;
    return client && client.getUrl && client.accessToken && client.accessToken() ? client : null;
  }

  function onPluginPage() {
    var hash = decodeURIComponent(location.hash || "").toLowerCase();
    return hash.replace(/-/g, "").indexOf(ID) >= 0 || (hash.indexOf("plugins") >= 0 && hash.indexOf("name=skyfin") >= 0);
  }

  function request(path, method) {
    var client = api();
    return fetch(client.getUrl(path), {
      method: method || "GET",
      cache: "no-store",
      headers: { Authorization: 'MediaBrowser Token="' + client.accessToken() + '"' },
    });
  }

  function drop() {
    if (countdown) clearInterval(countdown);
    countdown = 0;
    if (box) box.remove();
    box = null;
  }

  function waitForServer() {
    var url = (window.ApiClient && window.ApiClient.getUrl ? window.ApiClient.getUrl("System/Info/Public") : "../System/Info/Public");
    fetch(url, { cache: "no-store" }).then(
      function (response) {
        if (response.ok) location.reload();
        else setTimeout(waitForServer, 2000);
      },
      function () {
        setTimeout(waitForServer, 2000);
      }
    );
  }

  var countdown = 0;
  var autoDone = false;

  function stopCountdown() {
    if (countdown) clearInterval(countdown);
    countdown = 0;
  }

  function restart(button, note, silent) {
    if (!silent && !confirm(tr("Jellyfin-Server jetzt neu starten?\nLaufende Wiedergaben werden unterbrochen.", "Restart the Jellyfin server now?\nActive playback will be interrupted."))) return;
    stopCountdown();
    var cancel = box && box.querySelector("[data-skyfin-cancel]");
    if (cancel) cancel.remove();
    busy = true;
    button.disabled = true;
    button.style.opacity = "0.7";
    button.textContent = tr("Server startet neu …", "Server is restarting …");
    note.textContent = tr("Die Seite lädt von selbst neu, sobald der Server wieder da ist.", "The page reloads by itself as soon as the server is back.");
    request("System/Restart", "POST").then(
      function (response) {
        if (!response.ok) throw new Error(String(response.status));
        setTimeout(waitForServer, 6000);
      }
    ).catch(function () {
      busy = false;
      button.disabled = false;
      button.style.opacity = "1";
      button.textContent = tr("Neustart fehlgeschlagen – erneut versuchen", "Restart failed – try again");
      note.textContent = tr("Der Server hat den Neustart nicht angenommen.", "The server did not accept the restart.");
    });
  }

  function findAnchor() {
    var buttons = document.querySelectorAll("button, a");
    for (var i = buttons.length - 1; i >= 0; i--) {
      var text = (buttons[i].textContent || "").trim().toLowerCase();
      if ((text === "deinstallieren" || text === "uninstall") && buttons[i].offsetParent) return buttons[i];
    }
    return null;
  }

  function show() {
    if (box && document.contains(box) && shownMode === mode) return;
    drop();
    shownMode = mode;
    var anchor = findAnchor();
    box = document.createElement("div");
    box.setAttribute("data-skyfin-restart-box", "");
    box.style.cssText = anchor
      ? "display:flex;flex-direction:column;gap:6px;width:100%;margin:8px 0 0"
      : "position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;flex-direction:column;gap:6px;width:320px;padding:14px;border-radius:12px;background:#1d1a24;box-shadow:0 10px 30px rgba(0,0,0,.5)";

    var button = document.createElement("button");
    button.type = "button";
    button.textContent = tr("Server neu starten", "Restart server");
    button.style.cssText = "width:100%;min-height:36px;padding:8px 16px;border:0;border-radius:4px;background:#f59e0b;color:#1b1300;font:inherit;font-weight:700;cursor:pointer";

    var note = document.createElement("div");
    note.textContent = mode === "disabled"
      ? tr("Skyfin ist deaktiviert und bereits abgeschaltet. Der Neustart entlädt das Plugin nur noch vollständig.", "Skyfin is disabled and already switched off. The restart only unloads the plugin completely.")
      : tr("Skyfin ist aktiviert und wird erst nach einem Neustart des Servers geladen.", "Skyfin is enabled and will be loaded after a server restart.");
    note.style.cssText = "font-size:13px;line-height:1.4;opacity:.75;color:inherit";
    if (!anchor) note.style.color = "#e8dff0";

    button.addEventListener("click", function () {
      restart(button, note);
    });
    box.appendChild(button);
    box.appendChild(note);

    // Frisch aktiviert und noch nicht geladen: nach kurzer Bedenkzeit von selbst neu starten.
    // Höchstens ein selbst ausgelöster Neustart alle fünf Minuten; der Knopf bleibt immer benutzbar.
    var lastAuto = 0;
    try {
      lastAuto = parseInt(localStorage.getItem("skyfin_auto_restart") || "0", 10) || 0;
    } catch (error) {}
    if (mode === "enabled" && window.__skyfinAutoRestart && !autoDone && Date.now() - lastAuto > 300000) {
      autoDone = true;
      var left = 8;
      var cancel = document.createElement("button");
      cancel.type = "button";
      cancel.setAttribute("data-skyfin-cancel", "");
      cancel.textContent = tr("Abbrechen", "Cancel");
      cancel.style.cssText = "align-self:flex-start;padding:4px 12px;border:1px solid currentColor;border-radius:4px;background:none;color:inherit;font:inherit;font-size:13px;opacity:.8;cursor:pointer";
      var text = function () {
        note.textContent = tr("Skyfin ist aktiviert. Der Server startet in " + left + " Sekunden von selbst neu.", "Skyfin is enabled. The server restarts by itself in " + left + " seconds.");
      };
      text();
      cancel.addEventListener("click", function () {
        stopCountdown();
        cancel.remove();
        note.textContent = tr("Skyfin ist aktiviert und wird erst nach einem Neustart des Servers geladen.", "Skyfin is enabled and will be loaded after a server restart.");
      });
      box.appendChild(cancel);
      stopCountdown();
      countdown = setInterval(function () {
        left -= 1;
        if (left > 0) return text();
        try {
          localStorage.setItem("skyfin_auto_restart", String(Date.now()));
        } catch (error) {}
        restart(button, note, true);
      }, 1000);
    }
    if (anchor) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else document.body.appendChild(box);
  }

  function check() {
    lastCheck = Date.now();
    request("Plugins")
      .then(function (response) {
        return response.ok ? response.json() : [];
      })
      .then(function (list) {
        var restart = (list || []).some(function (plugin) {
          return String(plugin.Id || "").replace(/-/g, "").toLowerCase() === ID && plugin.Status === "Restart";
        });
        if (!restart) return "";
        // Jellyfin meldet "Restart" nach dem Aktivieren und nach dem Deaktivieren. Antwortet Skyfin noch,
        // ist es geladen: dann wurde es deaktiviert (oder ohne Neustart wieder eingeschaltet und läuft schon).
        return fetch(api().getUrl("Skyfin/config"), { cache: "no-store" }).then(
          function (response) {
            if (!response.ok) return "enabled";
            return response.json().then(function (config) {
              return config && config.disabled ? "disabled" : "";
            });
          },
          function () {
            return "enabled";
          }
        );
      })
      .then(function (result) {
        mode = result;
        pending = !!result;
        if (pending && onPluginPage()) show();
        else if (!busy) drop();
      })
      .catch(function () {});
  }

  setInterval(function () {
    if (busy) return;
    if (!onPluginPage() || !api()) {
      drop();
      return;
    }
    if (Date.now() - lastCheck > 3000) check();
    else if (pending) show();
  }, 1000);
})();
