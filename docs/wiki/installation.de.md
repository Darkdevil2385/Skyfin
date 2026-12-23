[Skyfin-Handbuch (Englisch)](README.md) · [Startseite des Projekts](../../README.de.md)

# Installation

Am einfachsten geht es [über Jellyfin](../../README.de.md#installieren). Dann kommen Updates von selbst.

## Von Hand installieren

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

## App für den Fernseher

Die App läuft auf Android TV und Google TV, also auf Fernsehern, Sticks und Boxen ab Android 6. Auf dem Server muss Skyfin 1.0.5 oder neuer installiert sein.

**[Skyfin-TV.apk herunterladen](https://github.com/Darkdevil2385/Skyfin/releases/latest/download/Skyfin-TV.apk)** (immer die neueste Version)

1. Am Fernseher die App **Downloader** (von AFTVnews) aus dem App-Store installieren.
2. Ihr erlauben, Apps zu installieren: **Einstellungen → Apps → Sicherheit & Einschränkungen → Unbekannte Quellen → Downloader**. Der Weg heißt je nach Gerät etwas anders.
3. In Downloader diese Adresse eingeben und danach **Installieren** wählen:
   ```
   github.com/Darkdevil2385/Skyfin/releases/latest/download/Skyfin-TV.apk
   ```
4. Skyfin öffnen. Die App sucht den Server im Heimnetz, sonst die Adresse eintragen. Dann den QR-Code mit dem Handy scannen und dort anmelden.

Vom Computer aus geht es auch mit `adb install -r Skyfin-TV.apk`. Die App aktualisiert sich nicht von selbst: Für ein Update die APK erneut herunterladen und über die alte Version installieren. Anmeldung und Einstellungen bleiben erhalten.

## Nach der Installation

Die Einstellungen stehen im Dashboard unter **Plugins → Skyfin**. Was dort gilt, ist die Vorgabe für alle. Eigene Änderungen macht jeder Nutzer im Profil-Menü unter **Skyfin anpassen**.

## Skyfin entfernen

Plugin im Dashboard deinstallieren und Jellyfin neu starten. Skyfin ergänzt die Seite normalerweise nur beim Ausliefern. Klappt das nicht und ist `index.html` beschreibbar, trägt Skyfin sich dort ein (abschaltbar); dann nach dem Entfernen `jellyfin-web` einmal neu installieren.
