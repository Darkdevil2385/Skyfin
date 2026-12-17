<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">Eine neue Weboberfläche für Jellyfin: eigene Startseite, eigene Film- und Serienseiten, frei einstellbares Aussehen.</p>

<p align="center"><a href="README.md">English</a> · <b>Deutsch</b></p>

<p align="center"><a href="#installieren"><b>Installieren</b></a> · <a href="docs/wiki/README.md"><b>Handbuch (Englisch)</b></a> · <a href="#wo-finde-ich-was"><b>Wo finde ich was?</b></a> · <a href="https://github.com/Darkdevil2385/Skyfin/issues/new"><b>Problem melden</b></a></p>

![Startseite von Skyfin](docs/bilder/startseite.png)

Skyfin ist ein Plugin für den Jellyfin-Server. Einmal installiert, sehen alle Nutzer die neue Oberfläche im Browser. Jeder kann sie für sich anpassen.

## Was Skyfin kann

- **[Startseite](docs/wiki/home-screen.md)** mit großem Kopfbereich, vier Layouts und eigenen Reihen
- **[Film- und Serienseiten](docs/wiki/movies-and-shows.md)** mit Wertungen, Trailern und den nächsten Folgen im Player
- **[Eigenes Aussehen](docs/wiki/customize.md)**: Farben, Schriften, Karten und drei Menüpositionen
- **[Gemeinsam schauen](docs/wiki/watch-together.md)** mit Freunden, per Link und PIN (neu, noch in Erprobung)
- **[Extras](docs/wiki/extras.md)**: Kinderansicht, Avatare, Zufallsauswahl, Jahresrückblick

| Film | Menü als Leiste oben |
| --- | --- |
| ![Filmseite](docs/bilder/film.png) | ![Menü als Leiste oben](docs/bilder/menue-oben.png) |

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

## Wo finde ich was?

| Ich möchte … | Wo |
| --- | --- |
| Farben, Schriften oder die Startseite ändern | Profil-Menü → **Skyfin anpassen** |
| das Menü verschieben oder Einträge ausblenden | Profil-Menü → **Skyfin anpassen** → Menü |
| ein Profilbild auswählen | Profil-Menü → **Avatar auswählen** |
| Passwort, Ton oder Untertitel ändern | Profil-Menü → **Einstellungen** |
| die Kinderansicht einschalten | Profil-Menü → **Skyfin anpassen** → Design |
| die Vorgaben für alle festlegen | Dashboard → **Plugins → Skyfin** |
| „Gemeinsam schauen“ einschalten | Dashboard → Plugins → Skyfin → **Extras & Kinder** |
| einen TMDb- oder OMDb-Schlüssel eintragen | Dashboard → Plugins → Skyfin → **Online-Dienste** |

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

Skyfin ist ein unabhängiges Projekt und gehört nicht zu Jellyfin.
