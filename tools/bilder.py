"""Macht die Bilder für docs/bilder: Testserver mit erfundenen Titeln, aufgenommen mit Microsoft Edge ohne Fenster.

Aufruf:  python tools/bilder.py [en] [Name ...]
Mit „en“ entstehen die Bilder der englischen README in docs/bilder/en.
"""
import json, os, subprocess, sys, tempfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "bilder")
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
PORT = 8140 + ("en" in sys.argv[1:2])
BASE = f"http://localhost:{PORT}"
PAGE = BASE + "/web/index.html"


def prefs(nav="Side", theme="Purple", layout="Classic", language="de"):
    return {"navStyle": nav, "language": language, "design": {"themeColors": theme, "homeLayout": layout, "reduceMotion": True}}


# Name: (Einstellungen, Adresse, Breite, Höhe)
SHOTS = {
    "startseite": (prefs(), PAGE + "#/home", 1600, 900),
    "menue-oben": (prefs("Top", layout="Cinema"), PAGE + "#/home", 1600, 900),
    "menue-unten": (prefs("Bottom", "Blue"), PAGE + "#/movies?topParentId=lib1&collectionType=movies", 1600, 900),
    "film": (prefs("Top"), PAGE + "#/details?id=m11&serverId=srv", 1600, 900),
    "serie": (prefs(), PAGE + "#/details?id=z4_1&serverId=srv", 1600, 1000),
    "player": (prefs(), PAGE + "?osd=liste#/home", 1600, 900),
    "hell": (prefs("Top", "Light"), PAGE + "#/home", 1600, 900),
    "englisch": (prefs("Top", "Green", "Banner", "en"), PAGE + "#/home", 1600, 900),
    "einstellungen": ({}, BASE + "/mock/config", 1500, 950),
}


def main():
    global OUT
    names = sys.argv[1:]
    english = names[:1] == ["en"]
    if english:
        names = names[1:]
        OUT = os.path.join(OUT, "en")
    os.makedirs(OUT, exist_ok=True)
    env = {**os.environ, "PORT": str(PORT), "MOCK_SHOTS": "1", "MOCK_LANG": "en" if english else "de"}
    server = subprocess.Popen(["node", os.path.join(ROOT, "test", "mock-server.js")], env=env, stdout=subprocess.DEVNULL)
    try:
        time.sleep(1)
        for name in names or [name for name in SHOTS if not (english and name == "englisch")]:
            settings, url, width, height = SHOTS[name]
            if english:
                settings = {**settings, "language": "en"}
                url = url + "?lang=en" if url.endswith("/mock/config") else url
            body = json.dumps({"Id": "skyfin", "Client": "Skyfin", "CustomPrefs": {"settings": json.dumps(settings)}}).encode()
            urllib.request.urlopen(urllib.request.Request(BASE + "/DisplayPreferences/skyfin?client=Skyfin", body, method="POST"))
            target = os.path.join(OUT, name + ".png")
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
                subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", f"--user-data-dir={profile}",
                                f"--window-size={width},{height}", "--virtual-time-budget=16000", f"--screenshot={target}", url],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
            print(name, os.path.getsize(target) // 1024 if os.path.exists(target) else "fehlt", "KB")
    finally:
        server.terminate()


main()
