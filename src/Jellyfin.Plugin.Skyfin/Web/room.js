/* Gruppenraum: Der Gastgeber steuert, die Player der Gäste ziehen nach. Eigenständig, ohne skyfin.js und ohne Jellyfin-Anmeldung. */
(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  // Relativ zur Adresse der Seite, damit auch ein Basispfad vor /Skyfin funktioniert.
  const id = location.pathname.split("/").filter(Boolean).pop();
  const url = (name) => `${id}/${name}`;
  const video = $("video");

  /* Sprache: deutsche Texte sind die Schlüssel, wie in skyfin.js. */
  let words = {};
  const T = (text, value) => (words[text] ?? text).replace("{0}", value ?? "");
  const loadLanguage = async () => {
    const wanted = (navigator.language || "en").slice(0, 2).toLowerCase();
    if (wanted === "de") return;
    for (const code of new Set([wanted, "en"])) {
      const response = await fetch(`../lang/${code}.json`).catch(() => null);
      if (!response || !response.ok) continue;
      words = { ...(await response.json()).ui, ...words };
      if (code === wanted) document.documentElement.lang = code;
    }
    document.querySelectorAll("[data-t]").forEach((node) => (node.textContent = T(node.textContent)));
  };
  const label = (node, text) => {
    if (node.title === text) return;
    node.title = text;
    node.setAttribute("aria-label", text);
  };
  const icon = (node, name) => node.querySelector("use").setAttribute("href", `#i-${name}`);
  /** Anzeige oben links im Bild. good = läuft, still = steht, bad = Problem, sonst wird gerade geladen oder gewartet. */
  const tell = (text, tone = "") => {
    if ($("status").textContent !== text) $("status").textContent = text;
    $("status").className = tone;
  };

  const post = (name, data) =>
    fetch(url(name), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {}) });

  const show = (name) => ["door", "notice", "room"].forEach((part) => ($(part).hidden = part !== name));
  const notice = (text) => {
    if (hls) hls.destroy();
    hls = state = waiting = null; // nichts mehr melden oder nachregeln
    video.removeAttribute("src");
    video.load();
    $("notice-text").textContent = text;
    document.querySelectorAll("dialog[open]").forEach((box) => box.close());
    if (document.fullscreenElement) document.exitFullscreen();
    show("notice");
  };
  const GONE = "Diesen Raum gibt es nicht mehr.";

  /* ---------------- Gleichlauf ---------------- */

  let state = null;
  let isHost = false;
  let converted = false;
  let clockOffset = 0;

  /** Abweichung der eigenen Uhr vom Server: die Messung mit der kürzesten Laufzeit ist die genaueste.
      Eine gute Messung bleibt gültig, bis eine etwa gleich gute kommt. Sonst verschöbe jede Runde den Gleichlauf ein wenig. */
  let best = Infinity;
  const syncClock = async () => {
    best += 5;
    for (let i = 0; i < 5; i++) {
      const sent = Date.now();
      const response = await fetch(url("time")).catch(() => null);
      if (!response || !response.ok) return;
      const { now } = await response.json();
      const trip = Date.now() - sent;
      if (trip < best) {
        best = trip;
        clockOffset = now - (sent + trip / 2);
      }
    }
  };

  const hostPosition = () => {
    const passed = state.playing ? Math.max(0, (Date.now() + clockOffset - state.reportedAt) / 1000) : 0;
    return Math.min(state.position + passed, video.duration || Infinity);
  };

  /* Liegt die richtige Stelle nicht im Puffer, hilft kein Sprung dorthin: Bis sie geladen ist, ist der Film schon weiter.
     Der Gast lädt deshalb eine Stelle ein Stück voraus, wartet dort und läuft los, wenn der Raum sie erreicht. */
  const recent = []; // Ladezeiten der letzten Teilstücke (umgewandeltes Video)
  /** So viele Sekunden müssen geladen sein, bevor es losgeht: genug, bis das nächste Teilstück da ist. */
  const enough = () => {
    if (!converted) return 3;
    const slowest = Math.max(0, ...recent.map((entry) => (entry.waited + entry.loaded) / 1000));
    return recent.length ? Math.max(3, Math.min(14, slowest * 1.6)) : 8;
  };
  let meeting = null; // die Stelle, an der gewartet wird
  let lead = 0; // wie weit voraus
  /** So lange dauert es voraussichtlich, den Vorrat an einer neuen Stelle zu laden. Zu knapp ist teuer: Ein neuer Sprung verwirft das Teilstück, das gerade lädt. */
  const plan = () => {
    if (!recent.length) return converted ? 14 : 4;
    const each = recent.reduce((total, entry) => total + entry.waited + entry.loaded, 0) / recent.length / 1000;
    return Math.max(4, Math.min(40, (Math.ceil(enough() / 6) + 1) * each + 1));
  };
  let wakeUp = 0;

  /** Wie viele Sekunden ab dieser Stelle geladen sind. */
  const loadedFrom = (position) => {
    for (let i = 0; i < video.buffered.length; i++) {
      if (video.buffered.start(i) > position + 0.1 || video.buffered.end(i) <= position) continue;
      const end = video.buffered.end(i);
      return end >= video.duration - 1 ? Infinity : end - position;
    }
    return 0;
  };

  const meetAhead = (least = 0) => {
    lead = Math.min(40, Math.max(least, plan()));
    meeting = Math.min(hostPosition() + lead, (video.duration || Infinity) - 0.5);
    if (!video.paused) video.pause();
    video.playbackRate = 1;
    video.currentTime = meeting;
  };

  let fresh = false; // gerade erst losgelaufen
  let drifts = []; // die letzten Abweichungen; einzelne Ausreißer zählen nicht
  let chasing = false; // gleicht gerade über das Tempo aus
  let chasedAt = 0; // wann zuletzt ausgeglichen wurde
  /** So viel Abstand bleibt unangetastet. Handys verlieren bei jeder Tempoänderung selbst ein Stück, deshalb dort von Anfang an mehr. */
  let tolerance = matchMedia("(pointer: coarse)").matches ? 0.5 : 0.2;
  const count = { tempo: 0, seeks: 0, stalls: 0 };
  /** Tempo nur bei Bedarf anfassen: Jede Änderung kann auf Handys ruckeln und knacken. */
  const tempo = (rate) => {
    if (Math.abs(video.playbackRate - rate) < 0.005) return;
    video.playbackRate = rate;
    count.tempo++;
  };
  const start = async () => {
    fresh = true;
    try {
      await video.play();
      $("start").hidden = true;
    } catch (error) {
      // Browser starten Ton erst nach einem Klick auf der Seite.
      if (error.name === "NotAllowedError") $("start").hidden = false;
    }
  };

  /** Gast: kleine Abweichungen unmerklich über das Tempo ausgleichen, große durch einen Sprung. */
  const follow = () => {
    if (isHost || !state || video.readyState < 1) return;
    const target = hostPosition();
    const drift = target - video.currentTime;
    clearTimeout(wakeUp);

    if (!state.playing || target >= video.duration) {
      meeting = null;
      video.playbackRate = 1;
      if (!video.paused) video.pause();
      if (Math.abs(drift) > 0.1 && !video.seeking && !video.ended) video.currentTime = Math.min(target, video.duration);
      tell(...(video.readyState < 3 ? [T("Wird geladen …")] : [T("Pausiert"), "still"]));
      return;
    }

    if (meeting !== null) {
      const left = meeting - target;
      if (loadedFrom(target) >= enough()) {
        // Schneller geladen als gedacht: gleich einsteigen.
        meeting = null;
        video.currentTime = target;
        start();
      } else if (left > lead + 2) {
        meetAhead(); // der Gastgeber ist zurückgesprungen
      } else if (left > 0.02) {
        if (left < 0.6) wakeUp = setTimeout(follow, left * 1000);
      } else if (left > -2 && loadedFrom(meeting) >= enough()) {
        meeting = null;
        start();
      } else {
        meetAhead(lead * 1.6);
      }
      if (meeting !== null) tell(tooSlow || T("Lädt vor, gleich geht es weiter …"), tooSlow && "bad");
      return;
    }

    if (video.seeking) return;
    drifts = fresh || video.paused ? [] : [...drifts.slice(-6), drift];
    if (Math.abs(drift) > 2) {
      drifts = [];
      chasing = false;
      if (loadedFrom(target) >= enough()) video.currentTime = target;
      else return meetAhead();
      tempo(1);
    } else if (fresh && !video.paused && video.readyState >= 3) {
      // Jeder Browser läuft verschieden schnell an. Einmal gleich richtigstellen, danach stört kein Sprung mehr.
      fresh = false;
      if (Math.abs(drift) > 0.1 && loadedFrom(target) >= 1) video.currentTime = target;
    } else if (drifts.length >= 5) {
      const middle = [...drifts].sort((a, b) => a - b)[Math.floor(drifts.length / 2)];
      // Kleine Abstände merkt niemand. Erst darüber ausgleichen, dann aber mit festem Tempo, bis es wieder stimmt.
      if (!chasing && Math.abs(middle) > tolerance && tolerance < 1.5 && chasedAt && Date.now() - chasedAt < 60000) {
        // Kaum ausgeglichen, schon wieder daneben: Auf diesem Gerät bringt das Nachregeln nichts, also in Ruhe lassen.
        tolerance = Math.min(1.5, tolerance * 2);
      } else if (!chasing && Math.abs(middle) > tolerance) {
        chasing = true;
        tempo(middle > 0 ? (middle > 0.8 ? 1.1 : 1.05) : middle < -0.8 ? 0.9 : 0.95);
      } else if (chasing && middle * Math.sign(video.playbackRate - 1) < 0.1) {
        // Etwas früher aufhören: Der mittlere Wert hinkt der Wirklichkeit gut eine Sekunde hinterher.
        chasing = false;
        chasedAt = Date.now();
        tempo(1);
      }
    }
    if (video.paused) start();
    tell(...(tooSlow ? [tooSlow, "bad"] : video.readyState < 3 ? [T("Wird geladen …")] : [T("Synchron"), "good"]));
  };

  /** Gast: melden, ob an der aktuellen Stelle genug geladen ist. Der Gastgeber wartet beim Start und nach einem Sprung darauf. */
  let lastReady = "";
  const tellReady = () => {
    if (isHost || !state || video.readyState < 1) return;
    const ready = loadedFrom(hostPosition()) >= enough();
    const key = `${state.jump}|${ready}`;
    if (key === lastReady) return;
    lastReady = key;
    post("ready", { ready, jump: state.jump }).catch(() => (lastReady = ""));
  };

  /** Gast: dem Raum sagen, wie es läuft. Sofort, wenn sich etwas ändert, sonst alle zehn Sekunden neue Messwerte. */
  let told = "";
  let toldAt = 0;
  const tellStatus = () => {
    if (!state) return;
    const now = !$("start").hidden ? "click" : tooSlow ? "slow" : meeting !== null || video.readyState < 3 ? "loading" : "sync";
    if (now === told && Date.now() - toldAt < 10000) return;
    told = now;
    toldAt = Date.now();
    post("status", { state: now, details: (tooSlow ? `${tooSlow}\n` : "") + measure().join("\n") }).catch(() => (told = ""));
  };

  /* ---------------- Gastgeber ---------------- */

  /** Wartet gerade auf die Gäste: ab welchem Sprung ihre Meldungen zählen und seit wann alles andere bereit ist. */
  let waiting = null;
  const MAX_WAIT = 20000;
  const missing = () => state.members.filter((member) => !member.ready).map((member) => member.name);

  /** Den tatsächlichen Stand melden, in der richtigen Reihenfolge. Wer puffert oder spult, gilt als angehalten. */
  let lastReport = "";
  let sending = Promise.resolve();
  /** Gleiches Video mit anderen Spuren: Bis es geladen ist, zählt die Stelle, an der es weitergehen soll. */
  let arriving = null;
  const at = () => arriving ?? video.currentTime;
  const report = (force) => {
    if (!isHost || !state) return sending;
    const playing = !video.paused && !video.ended && !video.seeking && video.readyState >= 3;
    const key = `${playing}|${playing ? "" : at()}`;
    if (!waiting) tell(...(playing ? (tooSlow ? [tooSlow, "bad"] : [T(state.members.length > 1 ? "Synchron" : "Läuft"), "good"]) : video.paused ? [T("Pausiert"), "still"] : [T("Wird geladen …")]));
    if (!force && key === lastReport) return sending;
    lastReport = key;
    const body = { episode: state.episode, playing, position: at(), at: Math.round(Date.now() + clockOffset) };
    sending = sending
      .then(() => post("state", body))
      .then((response) => response.json())
      .catch(() => {
        lastReport = "";
        return null;
      });
    return sending;
  };

  /** Anhalten, bis alle Gäste geladen haben, dann läuft es für alle zugleich an. */
  const waitForGuests = async () => {
    const own = (waiting = { jump: Infinity, since: 0 });
    video.pause();
    tell(T("Wird geladen …"));
    $("start").textContent = T("Ohne Warten starten");
    $("start").hidden = false;
    const answer = await report(true);
    if (waiting !== own) return;
    own.jump = answer ? answer.jump : 0;
    checkGuests();
  };
  const goOn = () => {
    waiting = null;
    stopCountdown();
    $("start").hidden = true;
    video.play().catch((error) => {
      if (error.name !== "NotAllowedError") return;
      $("start").textContent = T("Wiedergabe starten");
      $("start").hidden = false;
    });
  };

  /* Nächste Folge: nach dem Ende von selbst, mit Bedenkzeit. */
  let countdown = 0;
  const stopCountdown = () => {
    clearInterval(countdown);
    countdown = 0;
    $("stay").hidden = true;
  };
  const playNext = async () => {
    stopCountdown();
    $("start").hidden = true;
    $("next").disabled = true;
    tell(T("Nächste Folge wird vorbereitet …"));
    const response = await post("next", { episode: state.episode }).catch(() => null);
    $("next").disabled = false;
    if (!response || !response.ok) tell(T("Die nächste Folge ließ sich nicht öffnen."), "bad");
  };
  const offerNext = () => {
    if (!state.next || countdown) return;
    let left = 10;
    const tick = () => {
      if (left <= 0) return playNext();
      $("start").textContent = T("Nächste Folge in {0} s", left--);
      $("start").hidden = $("stay").hidden = false;
    };
    tick();
    countdown = setInterval(tick, 1000);
  };

  /** Wünsche der Gäste führt der Player des Gastgebers aus, damit es nur einen maßgeblichen Stand gibt. */
  let lastWish = null;
  const followWish = ({ number, playing, name }) => {
    if (lastWish === null || number <= lastWish) return (lastWish = number);
    lastWish = number;
    if (playing && video.paused && !waiting && !video.ended) video.play().catch(() => {});
    if (!playing) {
      waiting = null;
      $("start").hidden = true;
      video.pause();
    }
    addLine(node("li", "note", playing ? T("{0} hat weitergeschaut", name) : T("{0} hat angehalten", name)));
  };
  const checkGuests = () => {
    if (!waiting || video.seeking || video.readyState < 3) return;
    waiting.since = waiting.since || Date.now();
    if (state.jump < waiting.jump) return;
    const names = missing();
    if (!names.length || Date.now() - waiting.since > MAX_WAIT) return goOn();
    tell(T("Wartet auf {0} …", names.join(", ")));
  };

  const hostEvents = () => {
    video.addEventListener("ended", offerNext);
    video.addEventListener("play", () => {
      stopCountdown();
      if (waiting) goOn(); // Wiedergabe gedrückt: nicht länger warten
      else if (missing().length) waitForGuests();
    });
    video.addEventListener("seeking", () => {
      if (countdown) {
        stopCountdown();
        $("start").hidden = true;
      }
      if (state.members.length > 1 && (waiting || !video.paused)) waitForGuests();
    });
    ["play", "playing", "pause", "seeking", "seeked", "waiting", "ended"].forEach((name) => video.addEventListener(name, () => report()));
    setInterval(checkGuests, 500);
    setInterval(() => !video.paused && report(true), 5000);
    report(true);
  };

  /* ---------------- Umgewandeltes Video ---------------- */

  /** Kommt der Nachschub dauerhaft langsamer als das Video läuft, hilft kein Puffer. Dann sagen, woran es liegt. */
  let tooSlow = "";
  const watchSupply = (event, { frag }) => {
    if (typeof frag.sn !== "number" || !frag.duration) return;
    const { start: asked, first, end } = frag.stats.loading;
    recent.push({ length: frag.duration * 1000, waited: first - asked, loaded: end - first });
    if (recent.length > 5) recent.shift();
    const sum = (key) => recent.reduce((total, entry) => total + entry[key], 0);
    tooSlow =
      recent.length < 3 || sum("waited") + sum("loaded") < sum("length") * 1.1
        ? ""
        : sum("loaded") > sum("waited")
          ? T("Die Verbindung ist zu langsam für diese Qualität")
          : T("Der Server kommt mit dem Umwandeln nicht nach");
  };

  /** Jellyfin wandelt in Teilstücken um. Der Player beginnt gleich an der richtigen Stelle, sonst liefe die Umwandlung erst von vorn an. */
  let hls = null;
  const script = (name) =>
    new Promise((resolve) => {
      const node = Object.assign(document.createElement("script"), { src: `assets/${name}` });
      node.onload = node.onerror = resolve;
      document.head.append(node);
    });
  const loadConverted = async (position) => {
    const wanted = state.episode;
    if (!window.Hls) await script("hls.js");
    if (wanted !== state.episode) return; // inzwischen schon die nächste Folge
    if (!window.Hls || !Hls.isSupported()) return notice(T("Dieser Browser kann das Video nicht abspielen."));
    // Das erste Teilstück nach einem Sprung dauert, weil Jellyfin die Umwandlung dort neu startet.
    const patient = {
      default: {
        maxTimeToFirstByteMs: 60000,
        maxLoadTimeMs: 120000,
        timeoutRetry: { maxNumRetry: 3, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 10, retryDelayMs: 500, maxRetryDelayMs: 3000 },
      },
    };
    const player = (hls = new Hls({ enableWorker: false, startPosition: position, maxBufferLength: 60, maxMaxBufferLength: 60, backBufferLength: 30, fragLoadPolicy: patient }));
    player.on(Hls.Events.FRAG_LOADED, watchSupply);
    player.on(Hls.Events.ERROR, (event, data) => {
      if (!data.fatal || player !== hls) return;
      console.warn("[Skyfin] Gruppenraum:", data.type, data.details);
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) player.recoverMediaError();
      else setTimeout(() => player === hls && player.startLoad(video.currentTime || position), 3000);
    });
    player.loadSource(url("hls/main.m3u8"));
    player.attachMedia(video);
  };

  /** Das Video des Raums laden: beim Betreten und bei jeder neuen Folge. */
  const load = () => {
    if (hls) hls.destroy();
    hls = null;
    meeting = null;
    drifts = [];
    chasing = fresh = false;
    recent.length = 0;
    tooSlow = lastReady = lastReport = "";
    video.playbackRate = 1;
    converted = state.converted;
    arriving = isHost && state.position > 0 ? state.position : null;
    if (!converted) {
      video.src = `${url("video")}?folge=${state.episode}`;
      return;
    }
    // Läuft der Film schon, gleich ein Stück voraus laden.
    if (!isHost && state.playing) meeting = hostPosition() + (lead = plan());
    loadConverted(isHost ? state.position : (meeting ?? hostPosition()));
  };

  /* ---------------- Tonspur und Untertitel ---------------- */

  /* Die Tonspur und Untertitel im Bild gelten für alle, denn alle teilen sich eine Umwandlung. Untertitel als Text wählt jeder für sich. */
  const TEXT = "skyfin-untertitel";
  let wantedText = null; // { label, language } der gewählten Untertitel, gilt auch in der nächsten Folge
  try {
    wantedText = JSON.parse(localStorage.getItem(TEXT));
  } catch {}
  let textRun = 0;
  let textTrack = null;
  const showCues = () => {
    const cues = textTrack && textTrack.track.activeCues ? [...textTrack.track.activeCues] : [];
    $("cues").replaceChildren(...cues.map((cue) => {
      const line = node("span", "", "");
      line.append(cue.getCueAsHTML());
      return line;
    }));
  };
  const currentText = () => {
    const texts = state.tracks.filter((track) => track.kind === "text");
    if (!wantedText) return null;
    return texts.find((track) => track.label === wantedText.label && track.language === wantedText.language) || texts.find((track) => track.language && track.language === wantedText.language) || null;
  };
  const loadText = async () => {
    const run = ++textRun;
    if (textTrack) {
      URL.revokeObjectURL(textTrack.src);
      textTrack.remove();
    }
    textTrack = null;
    showCues();
    $("tracks-note").textContent = "";
    const wanted = currentText();
    if (!wanted) return;
    $("tracks-note").textContent = T("Untertitel werden geladen. Bei großen Dateien kann das beim ersten Mal einige Minuten dauern.");
    let response = null;
    do {
      response = await fetch(url(`subtitles/${wanted.index}.vtt`)).catch(() => null);
      if (run !== textRun) return;
    } while (response && response.status === 202);
    const text = response && response.ok ? await response.text() : "";
    if (run !== textRun) return;
    $("tracks-note").textContent = text ? "" : T("Diese Untertitel ließen sich nicht laden.");
    if (!text) return;
    textTrack = Object.assign(document.createElement("track"), { kind: "subtitles", label: wanted.label, src: URL.createObjectURL(new Blob([text], { type: "text/vtt" })) });
    video.append(textTrack);
    textTrack.track.mode = "hidden"; // gezeichnet wird selbst, damit die Leiste nichts verdeckt
    textTrack.track.addEventListener("cuechange", showCues);
  };

  const fillSelect = (select, options, value) => {
    const key = JSON.stringify(options);
    if (select.dataset.key !== key) {
      select.dataset.key = key;
      select.replaceChildren(...options.map(([id, name]) => Object.assign(document.createElement("option"), { value: id, textContent: name })));
    }
    if (document.activeElement !== select) select.value = value;
  };
  const showTracks = () => {
    const of = (kind) => state.tracks.filter((track) => track.kind === kind).map((track) => [String(track.index), track.label]);
    const [audio, text, image] = [of("audio"), of("text"), of("image")];
    $("audio-field").hidden = !isHost || audio.length < 2;
    $("text-field").hidden = !text.length;
    $("image-field").hidden = !isHost || !image.length;
    $("open-tracks").hidden = $("audio-field").hidden && $("text-field").hidden && $("image-field").hidden;
    const now = currentText();
    fillSelect($("audio"), audio, String(state.audio));
    fillSelect($("text"), [["", T("Aus")], ...text], now ? String(now.index) : "");
    fillSelect($("image"), [["", T("Aus")], ...image], state.burned === null ? "" : String(state.burned));
  };
  let stayPaused = false;
  const changeTracks = async () => {
    const selects = [$("audio"), $("image")];
    stayPaused = video.paused && !waiting;
    selects.forEach((select) => (select.disabled = true));
    $("tracks-note").textContent = T("Wird für alle umgestellt …");
    const body = { episode: state.episode, audio: $("audio").value ? Number($("audio").value) : null, burned: $("image").value ? Number($("image").value) : null };
    const response = await post("tracks", body).catch(() => null);
    selects.forEach((select) => {
      select.disabled = false;
      select.blur();
    });
    $("tracks-note").textContent = response && response.ok ? "" : T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
    if (state) showTracks();
  };

  /* ---------------- Anzeige und Chat ---------------- */

  const node = (name, className, textContent) => Object.assign(document.createElement(name), { className, textContent });
  const STATES = { sync: "Im Gleichtakt", loading: "Lädt …", slow: "Kommt nicht nach", click: "Muss noch auf „Mitschauen“ klicken" };
  /** Gäste über den Link haben kein Konto und damit kein Bild: Anfangsbuchstabe, Farbe aus dem Namen. Aus der Raumliste kommt das Profilbild mit. */
  const face = (name, host, avatar, pictureOf) => {
    const round = node("span", host ? "face host" : "face", [...name][0].toUpperCase());
    round.setAttribute("aria-hidden", "true");
    round.style.setProperty("--hue", [...name].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 360, 7));
    if (avatar || pictureOf) {
      const picture = Object.assign(new Image(), { alt: "", src: avatar ? `../avatars/${avatar}.webp` : url(`picture/${pictureOf}`) });
      picture.addEventListener("error", () => picture.remove());
      round.append(picture);
    }
    return round;
  };
  const crown = () => {
    const button = $("open-invite").cloneNode(true);
    icon(button, "crown");
    button.firstElementChild.setAttribute("class", "crown");
    return button.firstElementChild;
  };
  let lastFaces = "";
  const showFaces = () => {
    const key = JSON.stringify(state.members.map(({ name, host, avatar, state: now }) => [name, host, avatar, now]));
    if (key === lastFaces) return;
    lastFaces = key;
    $("people-count").textContent = state.members.length;
    $("faces").replaceChildren(
      ...state.members.map((member) => {
        const name = member.host ? T("Gastgeber") : member.name;
        const line = node("li", member.state || "");
        const button = node("button", "", "");
        const round = face(name, member.host, member.avatar, member.picture && member.id);
        if (member.host) round.append(crown());
        button.append(round, node("span", "label", name));
        button.title = member.state ? `${name}: ${T(STATES[member.state])}` : name;
        button.addEventListener("click", () => $("people").showModal());
        line.append(button);
        return line;
      })
    );
    // Nur wenn es irgendwo hakt, steht es ausgeschrieben da.
    const trouble = state.members.filter((member) => member.state && member.state !== "sync").map((member) => `${member.name}: ${T(STATES[member.state])}`);
    $("trouble").textContent = trouble.join("\n");
    $("trouble").hidden = !trouble.length;
    $("chat").dataset.empty = isHost && state.members.length < 2 ? T("Noch niemand da. Über das Plus lädst du Freunde ein.") : T("Noch keine Nachrichten");
  };

  /** Entfernen verlangt einen zweiten Klick. Merkt sich den Gast, weil die Liste laufend neu gezeichnet wird. */
  let sure = null;
  const kick = async (member) => {
    if (sure !== member.id) {
      sure = member.id;
      setTimeout(() => sure === member.id && ((sure = null), state && showMembers()), 5000);
      return showMembers();
    }
    sure = null;
    const response = await post("kick", { id: member.id }).catch(() => null);
    $("people-note").textContent = response && response.ok ? T("{0} ist draußen. Die PIN hat sich geändert, die alte gilt nicht mehr.", member.name) : T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
  };

  const openDetails = new Set();
  const showMembers = () => {
    showFaces();
    $("members").replaceChildren(
      ...state.members.map((member) => {
        const line = node("li", member.state || "");
        line.append(face(member.host ? T("Gastgeber") : member.name, member.host, member.avatar, member.picture && member.id), node("span", "name", member.host ? T("Gastgeber") : member.name));
        if (member.state) line.append(node("span", "state", T(STATES[member.state])));
        if (member.details) {
          const more = node("details", "details");
          more.open = openDetails.has(member.id);
          more.addEventListener("toggle", () => openDetails[more.open ? "add" : "delete"](member.id));
          more.append(node("summary", "", T("Messwerte")), node("span", "", member.details));
          line.append(more);
        }
        if (isHost && !member.host) {
          const button = node("button", sure === member.id ? "kick danger" : "kick", sure === member.id ? T("Wirklich entfernen?") : T("Entfernen"));
          button.addEventListener("click", () => kick(member));
          line.append(button);
        }
        return line;
      })
    );
  };

  const addLine = (line) => {
    const list = $("chat");
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.append(line);
    while (list.children.length > 200) list.firstChild.remove();
    if (atEnd) list.scrollTop = list.scrollHeight;
  };
  /** Ein einzelnes Symbol aus der Leiste steigt im Bild auf, statt den Chat zu füllen. */
  const REACTIONS = [...document.querySelectorAll("#react-bar button")].map((button) => button.textContent);
  const react = (name, emoji) => {
    const bubble = node("span", "", emoji);
    bubble.append(node("small", "", name));
    bubble.style.left = `${55 + Math.random() * 33}%`;
    bubble.addEventListener("animationend", () => bubble.remove());
    $("reactions").append(bubble);
  };
  const wide = (on) => {
    $("room").classList.toggle("wide", on);
    if (on) return;
    $("unread").hidden = true;
    $("unread").textContent = "";
    $("chat").scrollTop = $("chat").scrollHeight;
  };
  const clock = (at) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
  let shown = 0;
  let caughtUp = false; // was vor dem Betreten war, wird nicht noch einmal gemeldet
  let fetching = false;
  let bubbleTimer = 0;
  const readChat = async () => {
    if (fetching) return;
    if (state.chat <= shown) return (caughtUp = true);
    fetching = true;
    const response = await fetch(`${url("chat")}?after=${shown}`).catch(() => null);
    const messages = response && response.ok ? await response.json() : [];
    for (const { number, name: given, host, avatar, text, at } of messages) {
      shown = number;
      const name = host ? T("Gastgeber") : given;
      if (REACTIONS.includes(text)) {
        if (caughtUp) react(name, text);
        continue;
      }
      const line = node("li", "");
      const body = node("div", "");
      body.append(node("b", "", name), node("time", "", clock(at - clockOffset)), node("div", "text", text));
      line.append(face(name, host, avatar), body);
      addLine(line);
      if (!caughtUp) continue;
      if ($("room").classList.contains("wide")) {
        $("unread").textContent = Number($("unread").textContent) + 1;
        $("unread").hidden = false;
      }
      $("bubble").textContent = `${name}: ${text}`;
      $("bubble").hidden = false;
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => ($("bubble").hidden = true), 6000);
    }
    fetching = false;
    if (messages.length) readChat();
    else caughtUp = true;
  };

  /* Avatar: gemerkt im Browser, damit man ihn im nächsten Raum nicht neu suchen muss. Skyfin merkt dort auch den des eigenen Kontos. */
  const KEEP = "skyfin-avatar";
  let avatar = null;
  try {
    avatar = localStorage.getItem(KEEP);
  } catch {}
  const showOwn = () => {
    const name = isHost ? T("Gastgeber") : $("name").value.trim() || "?";
    document.querySelectorAll(".choose .face").forEach((old) => old.replaceWith(face(name, isHost, avatar)));
  };
  const pick = (id) => {
    avatar = id;
    try {
      if (id) localStorage.setItem(KEEP, id);
      else localStorage.removeItem(KEEP);
    } catch {}
    showOwn();
    $("avatars").close();
    if (state) post("avatar", { avatar });
  };
  const openGallery = async () => {
    $("avatars").showModal();
    if (!$("gallery").firstChild) {
      const all = await fetch("../avatars").then((response) => response.json(), () => []);
      let group = "";
      $("gallery").replaceChildren(
        ...all.flatMap((id) => {
          const [of, file] = id.split("/");
          const name = T(file.replace(/_/g, " "));
          const button = node("button", "", "");
          button.type = "button";
          button.dataset.avatar = id;
          button.append(Object.assign(new Image(), { alt: "", loading: "lazy", src: `../avatars/${id}.webp` }), node("span", "", name));
          button.addEventListener("click", () => pick(id));
          const heading = of === group ? [] : [node("h3", "", T(of))];
          group = of;
          return [...heading, button];
        })
      );
    }
    $("gallery").querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.avatar === avatar)));
  };

  const onState = (data) => {
    const first = !state;
    const changed = first || data.episode !== state.episode;
    const newTitle = !first && data.title !== state.title;
    state = data;
    const [, title, subtitle] = data.title.match(/^(.+?)(?: – |: )(.+)$/) || [, data.title, ""];
    $("title").textContent = title;
    $("subtitle").textContent = subtitle;
    $("occasion").textContent = T(/ – S\d*:E\d* – /.test(data.title) ? "Serienabend" : "Filmabend");
    document.title = `${data.title} – Skyfin`;
    showMembers();
    readChat();
    $("wish").hidden = isHost || !data.guestPause;
    label($("wish"), data.playing ? T("Für alle anhalten") : T("Für alle weiterschauen"));
    icon($("wish"), data.playing ? "pause" : "play");
    if (changed) {
      load();
      if (first || newTitle) loadText();
    }
    showTracks();
    if (isHost) {
      $("show-pin").value = data.pin;
      $("next").hidden = !data.next;
      label($("next"), T("Nächste Folge: {0}", data.next));
      $("guest-pause").checked = data.guestPause;
      followWish(data.wish);
      if (changed && !first) {
        // Neue Folge: warten, bis alle geladen haben, und dann von selbst starten.
        stopCountdown();
        if (stayPaused && data.position > 0) {
          waiting = null;
          report(true);
        } else waitForGuests();
        stayPaused = false;
        return;
      }
    }
    if (!isHost) {
      follow();
      tellReady();
    } else if (!first) checkGuests();
    else {
      // Nach dem Neuladen dort weitermachen, wo der Raum stand.
      const resume = () => {
        if (data.position > 0) video.currentTime = data.position;
        hostEvents();
      };
      arriving = null;
      if (video.readyState >= 1) resume();
      else video.addEventListener("loadedmetadata", resume, { once: true });
    }
  };

  /** Messwerte zum Aufklappen: zeigen, woran es liegt, wenn es irgendwo ruckelt. */
  const measure = () => {
    const quality = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : { droppedVideoFrames: 0, totalVideoFrames: 0 };
    const slowest = recent.length ? Math.max(...recent.map((entry) => entry.waited + entry.loaded)) / 1000 : 0;
    return [
      T("Bild: {0}", `${video.videoWidth} × ${video.videoHeight}`),
      T("Ausgelassene Bilder: {0}", `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}`),
      T("Vorrat: {0} s", Math.round(Math.min(loadedFrom(video.currentTime), 999))),
      T("Längste Ladezeit: {0} s", slowest.toFixed(1)),
      T("Abstand zum Gastgeber: {0} s", isHost ? "0" : (video.currentTime - hostPosition()).toFixed(2)),
      T("Erlaubter Abstand: {0} s", tolerance.toFixed(1)),
      T("Laufzeit zum Server: {0} ms", Math.round(best)),
      T("Tempoänderungen: {0}", count.tempo),
      T("Sprünge: {0}", count.seeks),
      T("Stockungen: {0}", count.stalls),
    ];
  };
  const showDetails = () => {
    if ($("details").open && state) $("details-text").textContent = measure().join("\n");
  };

  /* ---------------- Bedienleiste ---------------- */

  const stage = $("stage");
  const pad = (value) => String(Math.floor(value)).padStart(2, "0");
  const timeText = (seconds) => `${video.duration >= 3600 ? `${pad(seconds / 3600)}:` : ""}${pad((seconds / 60) % 60)}:${pad(seconds % 60)}`;
  const fill = (slider) => slider.style.setProperty("--p", `${(100 * (slider.value - slider.min)) / (slider.max - slider.min || 1)}%`);
  let dragging = false;
  const showTime = () => {
    if (!video.duration) return;
    $("seek").max = video.duration;
    if (!dragging) $("seek").value = at();
    fill($("seek"));
    const at = Number($("seek").value);
    $("seek").setAttribute("aria-valuetext", timeText(at));
    $("time").textContent = `${timeText(at)} / ${timeText(video.duration)}`;
  };
  const showPlay = () => {
    label($("play"), video.paused ? T("Abspielen") : T("Pause"));
    icon($("play"), video.paused ? "play" : "pause");
  };
  const showVolume = () => {
    const silent = video.muted || video.volume === 0;
    icon($("mute"), silent ? "mute" : "sound");
    label($("mute"), silent ? T("Ton an") : T("Ton aus"));
    $("volume").value = video.muted ? 0 : video.volume;
    fill($("volume"));
  };

  /** Die Leiste verschwindet, solange der Film läuft und sich nichts rührt. */
  let idleTimer = 0;
  const wake = () => {
    stage.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!video.paused && !dragging && $("react-bar").hidden && !$("controls").matches(":hover") && !$("controls").querySelector(":focus-visible")) stage.classList.add("idle");
      else wake();
    }, 3000);
  };

  const toggle = () => {
    if (!state) return;
    if (!isHost) return state.guestPause && post("wish", { playing: !state.playing });
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };
  const skip = (seconds) => {
    if (isHost) video.currentTime = Math.max(0, Math.min((video.duration || 0) - 0.5, video.currentTime + seconds));
  };
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if ($("room").requestFullscreen) $("room").requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen(); // iPhone: nur das Video selbst
  };

  const controls = () => {
    $("play").hidden = $("rewind").hidden = $("forward").hidden = !isHost;
    $("seek").disabled = !isHost;
    $("seek").addEventListener("input", () => {
      dragging = true;
      showTime();
    });
    $("seek").addEventListener("change", () => {
      dragging = false;
      video.currentTime = Number($("seek").value);
    });
    $("play").addEventListener("click", toggle);
    $("wish").addEventListener("click", toggle);
    $("rewind").addEventListener("click", () => skip(-10));
    $("forward").addEventListener("click", () => skip(10));
    $("fullscreen").addEventListener("click", fullscreen);
    $("mute").addEventListener("click", () => {
      if (video.volume === 0) video.volume = 1;
      else video.muted = !video.muted;
    });
    $("volume").addEventListener("input", () => {
      video.muted = false;
      video.volume = Number($("volume").value);
    });
    ["timeupdate", "durationchange", "seeking"].forEach((name) => video.addEventListener(name, showTime));
    ["play", "pause"].forEach((name) => video.addEventListener(name, () => (showPlay(), wake())));
    video.addEventListener("volumechange", showVolume);
    showPlay();
    showVolume();

    stage.addEventListener("pointermove", wake);
    stage.addEventListener("focusin", wake);
    // Maus: Klick hält an, Doppelklick schaltet das Vollbild. Finger: Tippen blendet nur die Leiste ein und aus.
    let single = 0;
    let wasIdle = false;
    video.addEventListener("pointerdown", () => (wasIdle = stage.classList.contains("idle")));
    video.addEventListener("click", (event) => {
      if (event.pointerType !== "mouse") {
        wake();
        if (!wasIdle && !video.paused) stage.classList.add("idle");
        return;
      }
      clearTimeout(single);
      if (event.detail > 1) return;
      single = setTimeout(() => isHost && toggle(), 250);
    });
    video.addEventListener("dblclick", fullscreen);
    document.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.target.closest("input, button, summary, dialog")) return;
      const action = { " ": toggle, k: toggle, ArrowLeft: () => skip(-10), ArrowRight: () => skip(10), f: fullscreen, m: () => $("mute").click() }[event.key];
      if (!action) return;
      event.preventDefault();
      wake();
      action();
    });

    let before = false;
    document.addEventListener("fullscreenchange", () => {
      const full = Boolean(document.fullscreenElement);
      if (full) before = $("room").classList.contains("wide");
      $("room").classList.toggle("full", full);
      wide(full || before);
    });
    $("toggle-chat").addEventListener("click", () => wide(!$("room").classList.contains("wide")));
    $("hide-chat").addEventListener("click", () => wide(true));
    $("open-people").addEventListener("click", () => $("people").showModal());
    $("open-settings").addEventListener("click", () => $("settings").showModal());
    $("open-invite").addEventListener("click", () => (drawCode(), $("invite").showModal()));
    // Öffnet sich am Handy die Tastatur, rückt der Raum zusammen. Sonst schöbe der Browser den Film aus dem Bild.
    const view = window.visualViewport;
    const small = matchMedia("(max-width: 800px)");
    let full = 0;
    let width = 0;
    const fit = () => {
      if (innerWidth !== width) full = 0; // gedreht
      width = innerWidth;
      full = Math.max(full, view.height);
      const typing = small.matches && document.activeElement === $("message") && view.height < full * 0.8;
      $("room").classList.toggle("typing", typing);
      if (small.matches) $("room").style.setProperty("--height", `${view.height}px`);
      else $("room").style.removeProperty("--height");
      if (typing) scrollTo(0, 0);
      $("chat").scrollTop = $("chat").scrollHeight;
    };
    if (view) {
      fit();
      view.addEventListener("resize", fit);
      $("message").addEventListener("blur", () => setTimeout(fit, 100));
    }

    const reactBar = (open) => {
      $("react-bar").hidden = !open;
      $("open-react").setAttribute("aria-expanded", String(open));
    };
    $("open-react").addEventListener("click", () => reactBar($("react-bar").hidden));
    video.addEventListener("pointerdown", () => reactBar(false));
    $("open-tracks").addEventListener("click", () => {
      $("settings").showModal();
      const first = ["audio", "text", "image"].find((name) => !$(`${name}-field`).hidden);
      $(isHost ? first : "text").focus();
    });
    $("audio").addEventListener("change", changeTracks);
    $("image").addEventListener("change", changeTracks);
    $("text").addEventListener("change", () => {
      const track = state.tracks.find((one) => String(one.index) === $("text").value);
      wantedText = track ? { label: track.label, language: track.language } : null;
      try {
        localStorage.setItem(TEXT, JSON.stringify(wantedText));
      } catch {}
      loadText();
    });
    // Beim Umstellen springt der Player des Gastgebers an die alte Stelle, sobald das neue Video da ist.
    video.addEventListener("loadedmetadata", () => {
      if (arriving === null || !isHost) return;
      video.currentTime = arriving;
      arriving = null;
    });
    // Im Vollbild des iPhones zeichnet nur der Browser selbst.
    video.addEventListener("webkitbeginfullscreen", () => textTrack && (textTrack.track.mode = "showing"));
    video.addEventListener("webkitendfullscreen", () => textTrack && (textTrack.track.mode = "hidden"));

    const showClock = () => {
      const now = Date.now();
      $("date").textContent = new Date(now).toLocaleDateString(document.documentElement.lang, { weekday: "short", day: "numeric", month: "numeric" });
      $("clock").textContent = clock(now);
    };
    showClock();
    setInterval(showClock, 5000);
    wake();
  };

  /* ---------------- Raum ---------------- */

  const enter = async (me) => {
    isHost = me.host;
    showOwn();
    show("room");
    $("open-invite").hidden = $("guest-pause-field").hidden = $("end").hidden = !isHost;
    controls();
    if (isHost) {
      $("link").value = location.origin + location.pathname;
      $("show-pin").value = me.pin;
    }
    video.addEventListener("seeking", () => count.seeks++);
    video.addEventListener("waiting", () => count.stalls++);
    setInterval(showDetails, 1000);
    await syncClock();
    setInterval(syncClock, 60000);
    if (!isHost) {
      setInterval(() => (follow(), tellReady(), tellStatus()), 500);
      ["loadedmetadata", "seeked", "pause"].forEach((name) => video.addEventListener(name, follow));
    }
    // Auf dem iPhone und iPad bestimmt allein das Gerät die Lautstärke.
    video.volume = 0.5;
    setTimeout(() => {
      $("volume").hidden = video.volume !== 0.5;
      video.volume = 1;
    }, 100);
    const events = new EventSource(url("events"));
    events.onmessage = (event) => onState(JSON.parse(event.data));
    events.addEventListener("ended", () => {
      events.close();
      notice(T("Der Raum wurde beendet."));
    });
    events.addEventListener("removed", () => {
      events.close();
      notice(T("Der Gastgeber hat dich aus dem Raum entfernt."));
    });
    // Verlassene Seiten hält der Browser samt Verbindung im Hintergrund bereit: abmelden und bei der Rückkehr neu beginnen.
    addEventListener("pagehide", () => events.close());
    $("leave").addEventListener("click", () => {
      events.close();
      // Der Gastgeber kam aus Jellyfin. Der Raum bleibt offen und wartet auf ihn.
      if (isHost && history.length > 1) return history.back();
      if (isHost) return (location.href = "../../web/");
      notice(T("Du hast den Raum verlassen."));
      $("again").hidden = false;
    });
    addEventListener("pageshow", (event) => event.persisted && location.reload());
    events.onerror = async () => {
      // Nach einem Abbruch verbindet sich der Browser selbst neu. Bei geschlossener Verbindung ist der Raum weg oder der Server aus.
      if (events.readyState !== EventSource.CLOSED) return;
      const response = await fetch(url("me")).catch(() => null);
      if (response && response.status === 404) notice(T(GONE));
      else setTimeout(() => location.reload(), 3000);
    };
  };

  document.querySelectorAll("dialog").forEach((box) => {
    box.querySelector(".close").addEventListener("click", () => box.close());
    // Ein Klick daneben schließt.
    box.addEventListener("pointerdown", (event) => {
      const edge = box.getBoundingClientRect();
      if (event.clientX < edge.left || event.clientX > edge.right || event.clientY < edge.top || event.clientY > edge.bottom) box.close();
    });
  });
  $("choose").addEventListener("click", openGallery);
  $("change").addEventListener("click", () => ($("settings").close(), openGallery()));
  $("no-avatar").addEventListener("click", () => pick(null));
  $("name").addEventListener("input", showOwn);

  $("join").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("error").textContent = "";
    const response = await post("join", { name: $("name").value, pin: $("pin").value, avatar }).catch(() => null);
    if (response && response.ok) return enter(await (await fetch(url("me"))).json());
    if (response && response.status === 404) return notice(T(GONE));
    $("error").textContent = T(
      {
        403: "Die PIN stimmt nicht.",
        409: "Der Raum ist voll.",
        429: "Zu viele falsche Versuche. Bitte warte fünf Minuten.",
      }[response && response.status] || "Das hat nicht geklappt. Bitte versuche es noch einmal."
    );
  });
  $("start").addEventListener("click", () => {
    $("start").hidden = true;
    if (!isHost) follow();
    else if (countdown) playNext();
    else goOn();
  });
  $("stay").addEventListener("click", () => {
    stopCountdown();
    $("start").hidden = true;
  });
  $("next").addEventListener("click", playNext);
  $("guest-pause").addEventListener("change", () => post("settings", { guestPause: $("guest-pause").checked }));
  $("say").addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = $("message").value.trim();
    if (!text) return;
    const response = await post("chat", { text }).catch(() => null);
    $("chat-error").textContent = response && response.ok ? "" : response && response.status === 429 ? T("Etwas langsamer, bitte.") : T("Das hat nicht geklappt. Bitte versuche es noch einmal.");
    if (response && response.ok) $("message").value = "";
  });
  document.querySelectorAll("#emojis button, #react-bar button").forEach((button) => button.addEventListener("click", () => post("chat", { text: button.textContent })));
  $("again").addEventListener("click", () => location.reload());
  /** Nur der Link. Die PIN muss jeder selbst eingeben, sonst genügte ein Foto vom Bildschirm zum Beitreten. */
  const drawCode = async () => {
    if ($("qr-code").firstChild) return;
    if (!window.skyfinQr) await script("qr.js");
    const rows = window.skyfinQr && skyfinQr($("link").value);
    if (!rows) return;
    const make = (name, attributes) => {
      const shape = document.createElementNS("http://www.w3.org/2000/svg", name);
      for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
      return shape;
    };
    const size = rows.length + 8; // rundum vier Punkte Rand
    const picture = make("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": T("QR-Code zum Beitreten"), "shape-rendering": "crispEdges" });
    const dots = rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
    picture.append(make("rect", { width: size, height: size, fill: "#fff" }), make("path", { d: dots, fill: "#000" }));
    $("qr-code").replaceChildren(picture);
  };
  $("copy").addEventListener("click", async () => {
    const text = `${T("Schau mit mir:")} ${$("link").value}\nPIN: ${$("show-pin").value}`;
    // Über http im Heimnetz gibt es navigator.clipboard nicht.
    const area = Object.assign(document.createElement("textarea"), { value: text });
    $("invite").append(area); // außerhalb des offenen Fensters ließe sich nichts auswählen
    area.select();
    const copied = document.execCommand("copy") || (navigator.clipboard && (await navigator.clipboard.writeText(text).then(() => true, () => false)));
    area.remove();
    $("copy").textContent = copied ? T("Kopiert") : T("Bitte von Hand kopieren");
    setTimeout(() => ($("copy").textContent = T("Einladung kopieren")), 2500);
  });
  $("end").addEventListener("click", () => post("end"));

  /* Der Schlüssel des Gastgebers steht hinter dem #: Er geht so nie an den Server oder in dessen Protokolle und verschwindet gleich aus der Adresse. */
  const hostKey = new URLSearchParams(location.hash.slice(1)).get("host");
  if (location.hash) history.replaceState(null, "", location.pathname);
  await loadLanguage();
  document.querySelectorAll("[data-l]").forEach((node) => label(node, T(node.dataset.l)));
  $("message").placeholder = T("Nachricht schreiben …");
  $("message").title = "";
  if (hostKey) await post("join", { hostKey, avatar });
  const response = await fetch(url("me")).catch(() => null);
  if (!response || !response.ok) return notice(T(response ? GONE : "Der Server ist nicht erreichbar."));
  const me = await response.json();
  if (me.joined) enter(me);
  else {
    showOwn();
    show("door");
  }
})();
