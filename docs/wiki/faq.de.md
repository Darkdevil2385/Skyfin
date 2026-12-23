[Skyfin-Handbuch (Englisch)](README.md) · [Startseite des Projekts](../../README.de.md)

# Wo finde ich was?

**Auf dieser Seite:** [Das Profil-Menü](#das-profil-menü) · [Für alle Nutzer](#für-alle-nutzer) · [Für Administratoren](#für-administratoren) · [Häufige Fragen](#häufige-fragen) · [Etwas funktioniert nicht](#etwas-funktioniert-nicht)

## Das Profil-Menü

Klicke im Menü auf deinen Namen. Dann öffnet sich das Profil-Menü:

| Eintrag | Was du dort findest |
| --- | --- |
| Profil | Bild und Passwort |
| Einstellungen | Jellyfins Einstellungen: Anzeige, Startseite, Wiedergabe, Untertitel und Steuerung |
| Dashboard | Jellyfins Verwaltung (nur für Administratoren) |
| Metadaten-Manager | Titel, Beschreibungen und Bilder bearbeiten (nur für Administratoren) |
| Skyfin anpassen | Eigenes Aussehen, Startseite, Menü und Sprache |
| Avatar auswählen | 17 mitgelieferte Profilbilder |
| Abmelden | Beendet die Sitzung auf diesem Gerät |

## Für alle Nutzer

| Ich möchte … | Wo |
| --- | --- |
| die Farben ändern oder ein helles Design nutzen | Skyfin anpassen → Design → Farbschema |
| alles auf einmal ändern | Skyfin anpassen → Design → Vorlage |
| abends ein anderes Farbschema nutzen | Skyfin anpassen → Design → Zweites Farbschema |
| Schriften, Kartengröße oder Hintergrund ändern | Skyfin anpassen → Design |
| ein anderes Layout für die Startseite | Skyfin anpassen → Design → Startseiten-Layout |
| die Reihen der Startseite auswählen und sortieren | Skyfin anpassen → Startseite → Eigene Reihen |
| das Menü verschieben oder Einträge ausblenden | Skyfin anpassen → Menü |
| die Sprache ändern | Skyfin anpassen → Sprache |
| Profile anlegen oder wechseln | Profil-Menü → Profile anlegen oder Profil wechseln, wenn der Administrator Profile eingeschaltet hat |
| Radio oder Podcasts hören | Menü → Musik |
| Sendungen von ARD, ZDF und anderen sehen | Menü → Mediatheken |
| mir einen fehlenden Film wünschen | Menü → Filmwünsche |
| die Kinderansicht einschalten | Skyfin anpassen → Design → Kinderansicht |
| zurück zu den Vorgaben | Skyfin anpassen → Alles auf Servervorgabe |
| einen zufälligen Film finden | Menü → Was schau ich heute? |
| meinen Jahresrückblick sehen | Menü → Dein Jahr |
| einen Titel auf meine Liste setzen | „Merken“ auf der Film- oder Serienseite |
| einen Titel als gesehen markieren | Rechtsklick auf die Karte oder der Haken auf der Filmseite |
| Tonspur oder Untertitel wählen | Auf der Filmseite unter den Knöpfen |
| meine Sprache für Ton und Untertitel festlegen | Einstellungen → Wiedergabe und Einstellungen → Untertitel |
| alle Tastenkürzel sehen | Taste <kbd>?</kbd> drücken |

## Für Administratoren

Alles davon steht im Dashboard unter **Plugins → Skyfin**. Das Suchfeld oben links findet jede Einstellung.

| Ich möchte … | Bereich |
| --- | --- |
| Farben und Karten für alle festlegen | Design & Farben |
| eigene Schriften nutzen | Schriften |
| das Bild der Anmeldeseite oder den Servernamen ändern | Anmeldeseite |
| das Layout der Startseite festlegen | Kopfbereich & Slider |
| die Reihen für alle festlegen oder die Top 10 einschalten | Reihen & Reihenfolge |
| festlegen, was unter „Weiterschauen“ erscheint | Weiterschauen |
| Logos, Abzeichen und Wertungen ein- oder ausschalten | Titel & Bewertungen |
| Musik, Radio, Podcasts oder Mediatheken ein- oder ausschalten | Musik & Mediatheken |
| Profile einschalten oder die Kinderansicht vorgeben | Profile & Kinder |
| Filmwünsche erlauben | Filmwünsche |
| „Gemeinsam schauen“ einschalten | Watch Party |
| Sprache und Datumsformat festlegen | Menü & Bedienung |
| einen Schlüssel für TMDb, OMDb oder Spotify eintragen | Online-Dienste |
| eigenes CSS ergänzen | Design & Farben → Theme & CSS |
| Titel ohne Bild oder Zuordnung finden | System & Wartung → Bibliotheks-Check |
| prüfen, ob Skyfin aktiv ist | System & Wartung → Status |

## Häufige Fragen

**Unter „Skyfin anpassen“ fehlen Schriften, Kartengröße oder die Kinderansicht.**
Wähle unter „Design“ zuerst ein Farbschema oder eine Vorlage. Solange dort „Vorgabe des Servers“ steht, sind die weiteren Punkte ausgeblendet.

**Ich habe im Dashboard etwas geändert, aber bei mir sieht es anders aus.**
Deine eigene Auswahl unter „Skyfin anpassen“ hat Vorrang. „Alles auf Servervorgabe“ entfernt sie.

**„Demnächst“ oder „Demnächst bei dir“ erscheint nicht.**
Beide Reihen brauchen einen TMDb-Schlüssel. „Demnächst“ ist in der Kinderansicht immer ausgeblendet.

**In der Kinderansicht fehlt ein Kinderfilm.**
Vermutlich hat er in Jellyfin keine Altersfreigabe. Solche Titel werden ausgeblendet. Nachtragen kannst du sie im Metadaten-Manager.

**Kann mein Kind die Kinderansicht ausschalten?**
Ja, sie ist nur eine Ansicht. Echten Schutz bietet der Jugendschutz im Dashboard unter **Benutzer → Zugriff**.

**Der Knopf „Gemeinsam schauen“ fehlt.**
Die Funktion ist ab Werk aus. Ein Administrator kann sie unter „Watch Party“ einschalten.

**Gibt es eine App für den Fernseher?**
Ja, für Android TV und Google TV: [herunterladen und installieren](installation.de.md#app-für-den-fernseher). Für iOS, Apple TV, Samsung und LG gibt es keine App.

**Der Fernseher lehnt das Update der App ab.**
Android aktualisiert eine App nur, wenn beide Versionen gleich signiert sind. Entferne die alte App und installiere dann die neue aus [diesem Projekt](https://github.com/Darkdevil2385/Skyfin/releases/latest).

**Der Reiter „Spotify“ fehlt.**
Er erscheint, sobald ein Administrator unter „Online-Dienste → Spotify“ einen Zugang eingetragen hat. Jeder Nutzer braucht ein eigenes Konto mit Spotify Premium. Kinder und Konten mit Jugendschutz sehen den Reiter nicht.

**Ändert Skyfin etwas an meiner Bibliothek?**
Nein. Übersetzte Titel und Plakate werden nur angezeigt, die Bibliothek bleibt, wie sie ist.

**Welche anderen Dienste nutzt Skyfin?**
Google Fonts (Schriften), TMDb mit Daten von JustWatch (Neuerscheinungen, übersetzte Titel, Filmwünsche, „Läuft auch bei“), OMDb (Wertungen, nur mit eigenem Schlüssel), YouTube (Trailer), radio-browser.info (Radiosender), lrclib.net (Liedtexte zum Radio), das Podcast-Verzeichnis von Apple, MediathekViewWeb (Mediatheken) und Spotify (nur mit verbundenem Konto). Radio, Podcasts und Sendungen spielt dein Gerät direkt vom Anbieter ab. Bis auf die Schriften kann ein Administrator alles ausschalten. Schlüssel bleiben auf dem Server.

## Etwas funktioniert nicht

**Es erscheint die normale Jellyfin-Oberfläche.**
Lade die Seite mit Strg+F5 neu. Hilft das nicht, schau im Dashboard unter **Plugins → Skyfin → System & Wartung** nach.

**Skyfin-Dateien liefern den Fehler 503.**
Unter Linux gehören die Plugin-Dateien dann meist nicht dem Benutzer `jellyfin`, siehe [Von Hand installieren](installation.de.md#von-hand-installieren). Steht ein Proxy mit Zwischenspeicher davor, auch dessen Speicher leeren.

**Wie melde ich ein Problem?**
Bei einem Programmfehler zeigt Skyfin einen Hinweis mit einem fertigen Bericht zum Kopieren. Ohne Hinweis geht es über **Skyfin anpassen → Problem melden**. Den Bericht dann in ein [neues Issue](https://github.com/Darkdevil2385/Skyfin/issues/new) einfügen, auf Deutsch oder Englisch. Von selbst wird nichts verschickt.

**Wo gibt es mehr Einzelheiten?**
Die Browser-Konsole zeigt Meldungen mit `[Skyfin]`.
