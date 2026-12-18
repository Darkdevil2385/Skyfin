// Nachgebaute Bedienleiste von Jellyfin (Aufbau wie in der echten Vorlage), nur im Testserver.
(() => {
  document.querySelectorAll("#videoOsdPage,.videoPlayerContainer").forEach((n) => n.remove());
  const v = document.createElement("div");
  v.className = "videoPlayerContainer";
  v.style.cssText = "position:fixed;inset:0;z-index:1000;background:#000 url(/Items/s0/Images/Backdrop) center/cover";
  const p = document.createElement("div");
  p.id = "videoOsdPage";
  p.style.cssText = "position:fixed;inset:0;z-index:1001";
  const b = (c, i) => `<button class="${c} paper-icon-button-light autoSize" style="background:none;border:0;color:#fff;font-size:1.6em;padding:.4em"><span class="material-icons">${i}</span></button>`;
  p.innerHTML = `<div class="upNextContainer hide"></div><div class="videoOsdBottom" style="position:fixed;left:0;right:0;bottom:0;padding:7em 2.5em 1.75em;background:linear-gradient(transparent,rgba(0,0,0,.85));color:#fff">
    <div class="osdControls"><div class="osdMainTextContainer"><h3 class="osdTitle" style="margin:0;font-weight:500">Hafenlichter – S1:E9 – Sturmwarnung</h3></div>
    <div class="osdSecondaryMediaInfo" style="font-size:.9em;opacity:.8;margin:.5em 0">45 Min. · FSK-12</div>
    <div class="sliderContainer" style="height:4px;border-radius:4px;background:rgba(255,255,255,.3);margin:1em 0"><div style="width:62%;height:100%;border-radius:4px;background:#741bf8"></div></div>
    <div class="buttons focuscontainer-x" style="display:flex;align-items:center">${b("btnPreviousTrack", "skip_previous")}${b("btnPause", "pause")}${b("btnNextTrack", "skip_next")}<div class="osdTimeText" style="flex:1;margin:0 1em">28:04 / 45:00 &nbsp; Endet um 21:17</div>${b("btnUserRating", "favorite")}${b("btnSubtitles", "closed_caption")}${b("btnAudio", "audiotrack")}${b("btnFullscreen", "fullscreen")}</div></div></div>`;
  p.querySelector(".btnUserRating").dataset.id = window.__osdItem || "x0_1_9";
  p.querySelector(".btnNextTrack").addEventListener("click", () => (window.__next = (window.__next || 0) + 1));
  const css = document.createElement("style");
  css.textContent = ".paper-icon-button-light{background:none;border:0;color:#fff;font-size:1.6em;padding:.4em}.video_library::before{content:'video_library'}.bedtime::before{content:'bedtime'}";
  document.body.append(css, v, p);
})();
