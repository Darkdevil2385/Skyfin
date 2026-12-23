<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">Eine neue Weboberfläche für Jellyfin: eigene Startseite, eigene Film- und Serienseiten, frei einstellbares Aussehen.</p>

<p align="center"><a href="README.md">English</a> · <b>Deutsch</b></p>

<p align="center"><a href="#installieren"><b>Installieren</b></a> · <a href="docs/wiki/README.md"><b>Handbuch (Englisch)</b></a> · <a href="#wo-finde-ich-was"><b>Wo finde ich was?</b></a> · <a href="https://github.com/Darkdevil2385/Skyfin/issues/new"><b>Problem melden</b></a></p>

![Startseite von Skyfin](docs/bilder/startseite.png)

Skyfin ist ein Plugin für den Jellyfin-Server. Einmal installiert, sehen alle Nutzer die neue Oberfläche im Browser. Jeder kann sie für sich anpassen. Für den Fernseher gibt es eine passende [App für Android TV und Google TV](docs/wiki/installation.de.md#app-für-den-fernseher).

## Was Skyfin kann

- **[Startseite](docs/wiki/home-screen.md)** mit großem Kopfbereich, vier Layouts und eigenen Reihen
- **[Film- und Serienseiten](docs/wiki/movies-and-shows.md)** mit Wertungen, Trailern und den nächsten Folgen im Player
- **[Eigenes Aussehen](docs/wiki/customize.md)**: Farben, Schriften, Karten und drei Menüpositionen
- **[App für den Fernseher](docs/wiki/tv-app.md)** für Android TV und Google TV, gemacht für die Fernbedienung (neu)
- **[Musik, Radio, Podcasts und Mediatheken](docs/wiki/music-and-media.md)**, Spotify mit eigenem Premium-Konto (neu)
- **[Profile](docs/wiki/profiles.md)**: „Wer schaut?“ mit PIN, Bildschirmzeit, Kinderansicht und Filmwünschen (neu)
- **[Gemeinsam schauen](docs/wiki/watch-together.md)** mit Freunden, per Link und PIN
- **[Extras](docs/wiki/extras.md)**: Avatare, Zufallsauswahl, Jahresrückblick, Einschlaf-Timer

| Film | Menü als Leiste oben |
| --- | --- |
| ![Filmseite](docs/bilder/film.png) | ![Menü als Leiste oben](docs/bilder/menue-oben.png) |

| App für den Fernseher | Serie |
| --- | --- |
| ![Startseite der App am Fernseher](docs/bilder/tv-app.webp) | ![Serienseite](docs/bilder/serie.png) |

**📖 [Alle Funktionen mit Bildern im Skyfin-Handbuch](docs/wiki/README.md)** (auf Englisch)

## Installieren

Du brauchst einen Jellyfin-Server ab Version 12.1 und einen aktuellen Browser.

1. Im Dashboard unter „Plugins“ die Verwaltung der Repositories öffnen und ein neues hinzufügen. Name: `Skyfin`, Adresse:
   ```
   https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main/manifest.json
   ```
2. Im Plugin-Katalog „Skyfin“ auswählen und installieren.
3. Jellyfin neu starten und die Weboberfläche mit Strg+F5 neu laden.

Neue Versionen erscheinen danach von selbst im Dashboard. Skyfin lässt sich auch [von Hand installieren](docs/wiki/installation.de.md#von-hand-installieren) und [wieder entfernen](docs/wiki/installation.de.md#skyfin-entfernen).

### App für den Fernseher

**[Skyfin-TV.apk herunterladen](https://github.com/Darkdevil2385/Skyfin/releases/latest/download/Skyfin-TV.apk)** für Android TV und Google TV (ab Android 6, auf dem Server muss Skyfin 1.0.5 laufen). [So wird sie installiert](docs/wiki/installation.de.md#app-für-den-fernseher)

## Wo finde ich was?

| Ich möchte … | Wo |
| --- | --- |
| Farben, Schriften oder die Startseite ändern | Profil-Menü → **Skyfin anpassen** |
| das Menü verschieben oder Einträge ausblenden | Profil-Menü → **Skyfin anpassen** → Menü |
| ein Profilbild auswählen | Profil-Menü → **Avatar auswählen** |
| Passwort, Ton oder Untertitel ändern | Profil-Menü → **Einstellungen** |
| die Kinderansicht einschalten | Profil-Menü → **Skyfin anpassen** → Design |
| die Vorgaben für alle festlegen | Dashboard → **Plugins → Skyfin** |
| „Gemeinsam schauen“ einschalten | Dashboard → Plugins → Skyfin → **Watch Party** |
| Profile einschalten | Dashboard → Plugins → Skyfin → **Profile & Kinder** |
| Radio, Podcasts oder Mediatheken ein- oder ausschalten | Dashboard → Plugins → Skyfin → **Musik & Mediatheken** |
| einen Schlüssel für TMDb, OMDb oder Spotify eintragen | Dashboard → Plugins → Skyfin → **Online-Dienste** |

Das Profil-Menü öffnet sich mit einem Klick auf deinen Namen im Menü. **[Weitere Fragen und Antworten](docs/wiki/faq.de.md)**

## Fehlersuche

Klappt etwas nicht, stehen die häufigsten Lösungen in den [Fragen und Antworten](docs/wiki/faq.de.md#etwas-funktioniert-nicht). Sonst gern [ein Issue öffnen](https://github.com/Darkdevil2385/Skyfin/issues/new), auf Deutsch oder Englisch.

## Hilf beim Übersetzen

Skyfin gibt es auf Deutsch und Englisch. Du möchtest es in deiner Sprache? Dafür genügt eine einzige Textdatei, ganz ohne Programmieren. [So geht es](docs/wiki/contributing.de.md#übersetzen).

## Einsatz von KI

Skyfin ist mit umfangreicher Hilfe von KI entstanden. Code, Dokumentation und die englische Übersetzung wurden größtenteils mit Claude (Claude Code) geschrieben. Ideen, Gestaltung und Rückmeldungen kommen vom Betreiber des Projekts, der Skyfin auf dem eigenen Jellyfin-Server nutzt. Auch das Logo, die Avatare und das Hintergrundbild der Anmeldeseite wurden mit KI erstellt.

Der gesamte Quellcode ist öffentlich, und du kannst [Skyfin selbst bauen](docs/wiki/contributing.de.md#skyfin-selbst-bauen). Fehlermeldungen und Code-Reviews sind willkommen.

<sub>Alle Titel und Motive auf den Bildern sind erfunden. This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>

## Lizenz

Skyfin steht unter der [GNU General Public License, Version 3](LICENSE).

Das Theme für die übrigen Jellyfin-Seiten (`skyfin-theme.css`) ist eine veränderte Fassung von [ElegantFin](https://github.com/lscambo13/ElegantFin) von lscambo13 und steht unter der [GPL, Version 2](LICENSES/GPL-2.0.txt).

Der Gruppenraum nutzt [hls.js](https://github.com/video-dev/hls.js), lizenziert unter der [Apache-Lizenz, Version 2.0](LICENSES/hls.js.txt).

Die App für den Fernseher enthält AndroidX, Media3, Kotlin, Guava, ZXing und Material Icons, alle unter der Apache-Lizenz, Version 2.0 ([Einzelheiten](LICENSES/android.txt)).

Skyfin ist ein unabhängiges Projekt und gehört nicht zu Jellyfin, Spotify oder einem Sender. Alle Namen und Marken gehören ihren Inhabern.
