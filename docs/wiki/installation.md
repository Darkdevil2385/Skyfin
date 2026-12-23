[Skyfin guide](README.md)

# Installation

The easiest way is [through Jellyfin](../../README.md#installation). You then get updates automatically.

## Installing manually

1. Download the ZIP file of the latest version from [Releases](https://github.com/Darkdevil2385/Skyfin/releases/latest). You will not get updates automatically this way.
2. Create a folder named `Skyfin_<version>` in Jellyfin's plugin folder and extract the ZIP file there. Remove the folders of older Skyfin versions, but keep `configurations`.
3. Restart Jellyfin and reload the web interface with Ctrl+F5.

| System | Usual plugin folder |
| --- | --- |
| Linux (package) | `/var/lib/jellyfin/plugins` |
| Docker | `/config/plugins` |
| Windows | `C:\ProgramData\Jellyfin\Server\plugins` |

On Linux, the files must belong to the user `jellyfin`:

```bash
sudo chown -R jellyfin:jellyfin /var/lib/jellyfin/plugins/Skyfin_<version>
sudo systemctl restart jellyfin
```

## TV app

The app for Android TV and Google TV is a separate download: [install the TV app](tv-app.md#install).

## After the installation

The settings are in the dashboard under **Plugins → Skyfin**. They are the defaults for everyone. Each user makes their own changes in the profile menu under **Customize Skyfin**.

## Removing Skyfin

Uninstall the plugin in the dashboard and restart Jellyfin. Skyfin normally adds itself only while the page is being delivered. If that does not work and `index.html` is writable, Skyfin adds itself to that file (this can be turned off); in that case, reinstall `jellyfin-web` once after removing the plugin.

---

[Overview](README.md) · [FAQ](faq.md)
