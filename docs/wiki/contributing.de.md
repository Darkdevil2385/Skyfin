[Skyfin-Handbuch (Englisch)](README.md) · [Startseite des Projekts](../../README.de.md)

# Mitmachen

## Übersetzen

Du möchtest Skyfin in deiner Sprache sehen? Hilfe ist sehr willkommen, und du musst dafür nicht programmieren können. Alle Texte stehen in einer einzigen Datei: [`en.json`](../../src/Jellyfin.Plugin.Skyfin/Web/lang/en.json).

1. [`en.json`](../../src/Jellyfin.Plugin.Skyfin/Web/lang/en.json) herunterladen und die Kopie nach dem zweistelligen Kürzel der Sprache benennen, zum Beispiel `fr.json` für Französisch oder `es.json` für Spanisch.
2. Nur den Text auf der **rechten** Seite jeder Zeile übersetzen. Der deutsche Text links ist der Schlüssel und muss genau so bleiben:
   ```json
   "Weiterschauen": "Continue watching",
   ```
   wird zu
   ```json
   "Weiterschauen": "Continuer à regarder",
   ```
3. Platzhalter wie `{0}` und `{1}` stehen lassen. Skyfin setzt dort Titel oder Zahlen ein.
4. Die Datei einreichen: als Pull Request in `src/Jellyfin.Plugin.Skyfin/Web/lang/` oder als Anhang an ein [neues Issue](https://github.com/Darkdevil2385/Skyfin/issues/new) (als ZIP, falls GitHub die Datei nicht direkt annimmt).

Sie muss nicht vollständig sein. Was unklar ist, bleibt einfach englisch. Die Datei hat drei Teile: `ui` ist die Oberfläche, die alle sehen, und der beste Anfang. `admin` ist die Einstellungsseite im Dashboard, `genres` enthält die Namen der Genres.

Mit der nächsten Version erscheint die neue Sprache von selbst in der Auswahl. Auch Verbesserungen an den englischen Texten sind willkommen.

<sub>Um die Übersetzung gleich zu sehen, die Datei in den genannten Ordner legen und `node test/mock-server.js` starten. Dann `http://localhost:8097` öffnen und die Sprache unter „Skyfin anpassen“ wählen.</sub>

## Skyfin selbst bauen

Benötigt das .NET SDK 10 und PowerShell.

```powershell
./build.ps1 -Version <Version>
```

Das Paket liegt danach in `dist`. Die App für den Fernseher liegt im Ordner `android`. Sie braucht JDK 17 oder neuer und das Android SDK und wird mit Gradle gebaut (`gradle assembleNeuRelease`). Ohne den Schlüssel des Projekts entsteht eine App mit deinem eigenen Testschlüssel. Sie lässt sich nicht über die veröffentlichte installieren.

Zum Entwickeln ohne eigenen Server gibt es einen Testserver mit erfundenen Titeln:

```powershell
node test/mock-server.js
```

Der Testserver läuft unter `http://localhost:8097`. Mit `node test/dev-proxy.js http://<server>:8096` lässt sich Skyfin an einem echten Server ausprobieren, ohne dort etwas zu installieren. Die Bilder der README erzeugt `python tools/bilder.py` (deutsch) und `python tools/bilder.py en` (englisch).
