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
| Farben und Karten für alle festlegen | Farben & Design |
| eigene Schriften nutzen | Schriften |
| das Bild der Anmeldeseite ändern | Anmeldeseite |
| den Namen meines Servers eintragen | Kopfbereich & Layout |
| die Reihen für alle festlegen | Reihen |
| festlegen, was unter „Weiterschauen“ erscheint | Weiterschauen |
| Logos, Abzeichen und Wertungen ein- oder ausschalten | Titel & Bewertungen |
| „Gemeinsam schauen“ einschalten oder die Kinderansicht vorgeben | Extras & Kinder |
| Sprache und Datumsformat festlegen | Sprache & Uhr |
| einen TMDb- oder OMDb-Schlüssel eintragen | Online-Dienste |
| eigenes CSS ergänzen | Ansichten & Theme |
| Titel ohne Bild oder Zuordnung finden | Bibliotheks-Check |
| prüfen, ob Skyfin aktiv ist | Status & Einbindung |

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
Die Funktion ist ab Werk aus. Ein Administrator kann sie unter „Extras & Kinder“ einschalten.

**Ändert Skyfin etwas an meiner Bibliothek?**
Nein. Übersetzte Titel und Plakate werden nur angezeigt, die Bibliothek bleibt, wie sie ist.

**Welche anderen Dienste nutzt Skyfin?**
Der Browser lädt Schriften von Google Fonts, Plakate für Neuerscheinungen und übersetzte Titel von TMDb und Trailer von YouTube. Die Schlüssel für TMDb und OMDb bleiben auf dem Server.

## Etwas funktioniert nicht

**Es erscheint die normale Jellyfin-Oberfläche.**
Lade die Seite mit Strg+F5 neu. Hilft das nicht, schau im Dashboard unter **Plugins → Skyfin → Status & Einbindung** nach.

**Skyfin-Dateien liefern den Fehler 503.**
Unter Linux gehören die Plugin-Dateien dann meist nicht dem Benutzer `jellyfin`, siehe [Von Hand installieren](installation.de.md#von-hand-installieren). Steht ein Proxy mit Zwischenspeicher davor, auch dessen Speicher leeren.

**Wie melde ich ein Problem?**
Bei einem Programmfehler zeigt Skyfin einen Hinweis mit einem fertigen Bericht zum Kopieren. Ohne Hinweis geht es über **Skyfin anpassen → Problem melden**. Den Bericht dann in ein [neues Issue](https://github.com/Darkdevil2385/Skyfin/issues/new) einfügen, auf Deutsch oder Englisch. Von selbst wird nichts verschickt.

**Wo gibt es mehr Einzelheiten?**
Die Browser-Konsole zeigt Meldungen mit `[Skyfin]`.
