<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">Eine neue Weboberfläche für Jellyfin: eigene Startseite, eigene Film- und Serienseiten, frei einstellbares Aussehen.</p>

<p align="center"><a href="README.md">English</a> · <b>Deutsch</b></p>

![Startseite von Skyfin](docs/bilder/startseite.png)

Skyfin ist ein Plugin für den Jellyfin-Server. Nach der Installation sehen alle Nutzer die neue Oberfläche im Browser, ohne auf ihren Geräten etwas einzurichten. Jeder kann sie unter „Skyfin anpassen“ für sich verändern.

Skyfin gibt es auf **Deutsch und Englisch**. [Hilf mit, es in deine Sprache zu übersetzen](#hilf-beim-übersetzen) – dafür genügt eine einzige Textdatei.

## Was Skyfin kann

**📖 [Skyfin-Handbuch](docs/wiki/README.md): alle Funktionen mit Bildern erklärt (auf Englisch)**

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

### Gemeinsam schauen (neu, noch in Erprobung)
Einen Film oder eine Folge zusammen mit Freunden schauen, jeder an seinem eigenen Gerät. Den Raum auf der Film- oder Folgenseite öffnen und Link oder QR-Code weitergeben. Gäste brauchen kein Jellyfin-Konto, nur den Link und eine sechsstellige PIN.

- Alle bleiben im Gleichtakt, am Computer und am Handy
- Chat, Reaktionen und Avatare
- Der Gastgeber steuert die Wiedergabe und kann Gästen das Anhalten erlauben
- Bis zu vier Gäste je Raum; sie sehen nur das Video dieses Raums

Die Funktion ist **ab Werk aus**, weil die Raumseite ohne Anmeldung erreichbar ist. Einschalten lässt sie sich in den Skyfin-Einstellungen unter „Gemeinsam schauen“. Für Freunde außerhalb des eigenen Netzes muss der Server von außen erreichbar sein, am besten über HTTPS. Der Upload muss für alle Gäste reichen. [Rückmeldungen sind sehr willkommen](https://github.com/Darkdevil2385/Skyfin/issues/new).

### Avatare
17 mitgelieferte Avatare für den Gruppenraum und als Profilbild für normale Konten. Auswählen lassen sie sich im Profil-Menü oder auf der Profilseite.

### Jellyfins eigene Seiten
Profil, Anzeige, Wiedergabe, Untertitel und der Metadaten-Manager übernehmen das gewählte Aussehen. Eine gemeinsame Leiste verbindet die Einstellungsseiten.

### Aussehen
- Fertige Vorlagen, mehrere Farbschemata (auch hell) oder eigene Farben
- Zweites Farbschema für den Abend, nach Uhrzeit oder nach Gerät
- Schriften, Kartengröße, Abstände, Rundungen und Hintergrund einstellbar
- Eigenes Bild und eigener Name auf der Anmeldeseite
- Kinderansicht nach Altersfreigabe

### Sprachen
Skyfin folgt der Sprache, die in Jellyfin oder im Browser eingestellt ist. Jeder Nutzer kann sie unter „Skyfin anpassen“ selbst wählen. Auch die Einstellungsseite im Dashboard ist übersetzt.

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

## Hilf beim Übersetzen

Du möchtest Skyfin in deiner Sprache sehen? Hilfe ist sehr willkommen, und du musst dafür nicht programmieren können. Alle Texte stehen in einer einzigen Datei: [`en.json`](src/Jellyfin.Plugin.Skyfin/Web/lang/en.json).

1. [`en.json`](src/Jellyfin.Plugin.Skyfin/Web/lang/en.json) herunterladen und die Kopie nach dem zweistelligen Kürzel der Sprache benennen, zum Beispiel `fr.json` für Französisch oder `es.json` für Spanisch.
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

- **Einen Fehler melden:** Bei einem Programmfehler zeigt Skyfin einen Hinweis mit einem fertigen Bericht zum Kopieren. Ohne Hinweis geht es unter „Skyfin anpassen“ mit „Problem melden“. Den Bericht dann [hier als Issue](https://github.com/Darkdevil2385/Skyfin/issues/new) einfügen, auf Deutsch oder Englisch. Von selbst wird nichts verschickt.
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

Der Testserver läuft unter `http://localhost:8097`. Mit `node test/dev-proxy.js http://<server>:8096` lässt sich Skyfin an einem echten Server ausprobieren, ohne dort etwas zu installieren. Die Bilder dieser Seite erzeugt `python tools/bilder.py` (deutsch) und `python tools/bilder.py en` (englisch).

## Einsatz von KI

Skyfin ist mit umfangreicher Hilfe von KI entstanden. Code, Dokumentation und die englische Übersetzung wurden größtenteils mit Claude (Claude Code) geschrieben. Ideen, Gestaltung und Rückmeldungen kommen vom Betreiber des Projekts, der Skyfin auf dem eigenen Jellyfin-Server nutzt. Auch das Logo, die Avatare und das Hintergrundbild der Anmeldeseite wurden mit KI erstellt.

Der gesamte Quellcode ist öffentlich. Fehlermeldungen und Code-Reviews sind willkommen.

## Lizenz

Skyfin steht unter der [GNU General Public License, Version 3](LICENSE).

Das Theme für die übrigen Jellyfin-Seiten (`skyfin-theme.css`) ist eine veränderte Fassung von [ElegantFin](https://github.com/lscambo13/ElegantFin) von lscambo13 und steht unter der [GPL, Version 2](LICENSES/GPL-2.0.txt).

Der Gruppenraum nutzt [hls.js](https://github.com/video-dev/hls.js), lizenziert unter der [Apache-Lizenz, Version 2.0](LICENSES/hls.js.txt).

Skyfin ist ein unabhängiges Projekt und gehört nicht zu Jellyfin.
