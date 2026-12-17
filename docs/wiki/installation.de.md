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

## Nach der Installation

Die Einstellungen stehen im Dashboard unter **Plugins → Skyfin**. Was dort gilt, ist die Vorgabe für alle. Eigene Änderungen macht jeder Nutzer im Profil-Menü unter **Skyfin anpassen**.

## Skyfin entfernen

Plugin im Dashboard deinstallieren und Jellyfin neu starten. Skyfin ergänzt die Seite normalerweise nur beim Ausliefern. Klappt das nicht und ist `index.html` beschreibbar, trägt Skyfin sich dort ein (abschaltbar); dann nach dem Entfernen `jellyfin-web` einmal neu installieren.
