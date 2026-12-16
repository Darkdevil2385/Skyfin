<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">Eine neue Weboberfläche für Jellyfin: eigene Startseite, eigene Film- und Serienseiten, frei einstellbares Aussehen.</p>

![Startseite von Skyfin](docs/bilder/startseite.png)

> **English:** Skyfin is a Jellyfin server plugin (12.1+) that replaces the web home screen, library and detail pages with a customizable interface. Skyfin itself is available in **English and German**, only this documentation is in German.
>
> To install, add `https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main/manifest.json` under *Dashboard → Plugins → Repositories*, install Skyfin from the catalog and restart Jellyfin. Settings are in the dashboard under *Plugins → Skyfin*; each user can adjust their own view in the profile menu under *Customize Skyfin*.

Skyfin ist ein Plugin für den Jellyfin-Server. Nach der Installation sehen alle Nutzer die neue Oberfläche im Browser, ohne auf ihren Geräten etwas einzurichten. Jeder kann sie unter „Skyfin anpassen“ für sich verändern.

## Was Skyfin kann

### Startseite
- Großer Kopfbereich mit wechselnden Titeln. Beim Überfahren einer Karte zeigt er diesen Titel.
- Vier Layouts: Klassisch, Banner, Kompakt und Kino
- Reihen frei wählbar und sortierbar, auch mit eigenen Filtern
- „Weiterschauen“, „Meine Liste“, zuletzt Hinzugefügtes, kommende Folgen und Kinostarts

### Menü an drei Positionen
Links zum Aufklappen, als Leiste oben oder als schwebende Leiste unten. Das Menü bleibt beim Scrollen immer sichtbar. Einträge und Reihenfolge legt jeder Nutzer selbst fest.

| Leiste oben | Leiste unten |
| --- | --- |
| ![Menü als Leiste oben](docs/bilder/menue-oben.png) | ![Menü als Leiste unten](docs/bilder/menue-unten.png) |

### Filme und Serien
- Eigene Detailseiten mit Altersfreigabe, Bild- und Tonformat, Besetzung und ähnlichen Titeln
- Version, Tonspur und Untertitel vor dem Start wählen
- Wertungen von IMDb, Rotten Tomatoes und Metacritic

| Film | Serie |
| --- | --- |
| ![Filmseite](docs/bilder/film.png) | ![Serienseite](docs/bilder/serie.png) |

### Nächste Folgen im Player
Beim Schauen einer Serie steht in der Bedienleiste, welche Folge als Nächstes kommt. Ein Klick öffnet die Liste der weiteren Folgen, auch über das Staffelende hinaus.

![Liste der nächsten Folgen im Player](docs/bilder/player.png)

### Jellyfins eigene Seiten
Profil, Anzeige, Wiedergabe, Untertitel und der Metadaten-Manager übernehmen das gewählte Aussehen. Eine gemeinsame Leiste verbindet die Einstellungsseiten.

### Aussehen
- Fertige Vorlagen, mehrere Farbschemata (auch hell) oder eigene Farben
- Zweites Farbschema für den Abend, nach Uhrzeit oder nach Gerät
- Schriften, Kartengröße, Abstände, Rundungen und Hintergrund einstellbar
- Eigenes Bild und eigener Name auf der Anmeldeseite
- Kinderansicht nach Altersfreigabe

### Deutsch und Englisch
Skyfin folgt der Sprache, die in Jellyfin oder im Browser eingestellt ist. Jeder Nutzer kann sie unter „Skyfin anpassen“ selbst wählen. Auch die Einstellungsseite im Dashboard gibt es in beiden Sprachen.

Mit einem TMDb-Schlüssel erscheinen auch Titel, Beschreibungen, Plakate und Logos in der Sprache des Nutzers, selbst wenn die Bibliothek in einer anderen eingelesen ist. An der Bibliothek ändert sich dabei nichts. Jellyfins eigene Seiten und der Titel im Player bleiben in der Sprache der Bibliothek, ebenso die alphabetische Sortierung.

![Skyfin auf Englisch](docs/bilder/englisch.png)

### Heller Modus und Einstellungen

| Heller Modus | Einstellungen im Dashboard |
| --- | --- |
| ![Heller Modus](docs/bilder/hell.png) | ![Einstellungsseite](docs/bilder/einstellungen.png) |

<sub>Alle Titel und Motive auf den Bildern sind erfunden. Das Player-Bild zeigt eine nachgebaute Bedienleiste.</sub>

## Voraussetzungen

- Jellyfin-Server 12.1 oder neuer
- Ein aktueller Browser

## Installieren

### Über Jellyfin (empfohlen)

1. Im Dashboard unter „Plugins“ die Verwaltung der Repositories öffnen und ein neues hinzufügen. Name: `Skyfin`, Adresse:
   ```
   https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main/manifest.json
   ```
2. Im Plugin-Katalog „Skyfin“ auswählen und installieren.
3. Jellyfin neu starten und die Weboberfläche mit Strg+F5 neu laden.

Neue Versionen erscheinen danach von selbst im Dashboard.

### Von Hand

1. Die ZIP-Datei der neuesten Version unter [Releases](https://github.com/Darkdevil2385/Skyfin/releases/latest) herunterladen. Updates kommen auf diesem Weg nicht von selbst.
2. Im Plugin-Ordner von Jellyfin einen Ordner `Skyfin_<Version>` anlegen und die ZIP-Datei dort entpacken. Ordner älterer Skyfin-Versionen entfernen, `configurations` aber behalten.
3. Jellyfin neu starten und die Weboberfläche mit Strg+F5 neu laden.

| System | Üblicher Plugin-Ordner |
| --- | --- |
| Linux (Paket) | `/var/lib/jellyfin/plugins` |
| Docker | `/config/plugins` |
| Windows | `C:\ProgramData\Jellyfin\Server\plugins` |

Unter Linux müssen die Dateien dem Benutzer `jellyfin` gehören:

```bash
sudo chown -R jellyfin:jellyfin /var/lib/jellyfin/plugins/Skyfin_<Version>
sudo systemctl restart jellyfin
```

Die Einstellungen stehen im Dashboard unter **Plugins → Skyfin**. Was dort gilt, ist die Vorgabe für alle. Eigene Änderungen macht jeder Nutzer im Profil-Menü unter **Skyfin anpassen**.

**Entfernen:** Plugin im Dashboard deinstallieren und Jellyfin neu starten. Skyfin ergänzt die Seite normalerweise nur beim Ausliefern. Klappt das nicht und ist `index.html` beschreibbar, trägt Skyfin sich dort ein (abschaltbar); dann nach dem Entfernen `jellyfin-web` einmal neu installieren.

## Optionale Online-Dienste

| Funktion | Benötigt |
| --- | --- |
| Kommende Folgen, Kinostarts, Trailer, Filmreihen, übersetzte Titel | kostenloser TMDb-Schlüssel |
| Wertungen aus den Daten, die Jellyfin schon geladen hat | nichts |
| Wertungen für fehlende Titel | eigener OMDb-Schlüssel |

Die Schlüssel bleiben auf dem Server und werden nicht an die Browser ausgeliefert.

Unabhängig davon lädt der Browser Schriften von Google Fonts, Plakate für Kinostarts und übersetzte Titel von TMDb und Trailer von YouTube.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Fehlersuche

- **Einen Fehler melden:** Bei einem Programmfehler zeigt Skyfin einen Hinweis mit einem fertigen Bericht zum Kopieren. Ohne Hinweis geht es unter „Skyfin anpassen“ mit „Problem melden“. Den Bericht dann [hier als Issue](https://github.com/Darkdevil2385/Skyfin/issues/new) einfügen. Von selbst wird nichts verschickt.
- **Es erscheint die normale Jellyfin-Oberfläche:** Seite mit Strg+F5 neu laden. Auf der Einstellungsseite zeigt der Status, ob Skyfin eingebunden ist.
- **Skyfin-Dateien liefern den Fehler 503:** Unter Linux gehören die Plugin-Dateien meist nicht dem Benutzer `jellyfin`, siehe oben. Steht ein Proxy mit Zwischenspeicher davor, auch dessen Speicher leeren.
- **Mehr Informationen:** Die Browser-Konsole zeigt Meldungen mit `[Skyfin]`.

## Selbst bauen

Benötigt das .NET SDK 10 und PowerShell.

```powershell
./build.ps1 -Version <Version>
```

Das Paket liegt danach in `dist`. Zum Entwickeln ohne eigenen Server gibt es einen Testserver mit erfundenen Titeln:

```powershell
node test/mock-server.js
```

**Weitere Sprache:** `src/Jellyfin.Plugin.Skyfin/Web/lang/en.json` kopieren, nach dem Sprachkürzel benennen (zum Beispiel `fr.json`) und die Texte rechts übersetzen. Die Sprache erscheint dann von selbst in der Auswahl. Was fehlt, bleibt deutsch.

Der Testserver läuft unter `http://localhost:8097`. Mit `node test/dev-proxy.js http://<server>:8096` lässt sich Skyfin an einem echten Server ausprobieren, ohne dort etwas zu installieren. Die Bilder dieser Seite erzeugt `python tools/bilder.py`.

## Lizenz

Skyfin steht unter der [GNU General Public License, Version 3](LICENSE).

Das Theme für die übrigen Jellyfin-Seiten (`skyfin-theme.css`) ist eine veränderte Fassung von [ElegantFin](https://github.com/lscambo13/ElegantFin) von lscambo13 und steht unter der [GPL, Version 2](LICENSES/GPL-2.0.txt).

Das mitgelieferte Hintergrundbild der Anmeldeseite wurde mit KI erstellt.

Skyfin ist ein unabhängiges Projekt und gehört nicht zu Jellyfin.
