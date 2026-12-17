<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">A new web interface for Jellyfin: its own home screen, its own movie and series pages, and a look you can customize.</p>

<p align="center"><b>English</b> · <a href="README.de.md">Deutsch</a></p>

![Skyfin home screen](docs/bilder/en/startseite.png)

Skyfin is a plugin for the Jellyfin server. Once it is installed, all users see the new interface in their browser without setting anything up on their devices. Everyone can adjust it for themselves under "Customize Skyfin".

Skyfin is available in **English and German**. [Help translate it into your language](#help-translate-skyfin) – all it takes is one text file.

## What Skyfin can do

**📖 [Skyfin guide](docs/wiki/README.md): all features explained with pictures**

### Home screen
- Large header with changing titles. Hovering over a card shows that title in the header.
- Four layouts: Classic, Banner, Compact and Cinema
- Rows can be chosen and sorted freely, including rows with your own filters
- "Continue watching", "My list", recently added titles, upcoming episodes and theatrical releases

### Three menu positions
A fold-out menu on the left, a bar at the top or a floating bar at the bottom. The menu always stays visible while scrolling. Each user decides which entries it shows and in what order.

| Bar at the top | Bar at the bottom |
| --- | --- |
| ![Menu as a bar at the top](docs/bilder/en/menue-oben.png) | ![Menu as a bar at the bottom](docs/bilder/en/menue-unten.png) |

### Movies and series
- Detail pages with age rating, video and audio format, cast and similar titles
- Choose version, audio track and subtitles before you start
- Ratings from IMDb, Rotten Tomatoes and Metacritic

| Movie | Series |
| --- | --- |
| ![Movie page](docs/bilder/en/film.png) | ![Series page](docs/bilder/en/serie.png) |

### Next episodes in the player
While you watch a series, the player controls show which episode comes next. One click opens the list of the following episodes, even beyond the end of the season.

![List of the next episodes in the player](docs/bilder/en/player.png)

### Watch together (new, still being tested)
Watch a movie or an episode together with friends, each on their own device. Open a room from the movie or episode page and share the link or QR code. Guests need no Jellyfin account, only the link and a six-digit PIN.

- Everyone stays in sync, on a computer or a phone
- Chat, reactions and avatars
- The host controls playback and can let guests pause
- Up to four guests per room; they only see the video of that room

This feature is **off by default**, because the room page can be reached without signing in. You can turn it on in the Skyfin settings under "Watch together". Friends outside your home network need to be able to reach your server, preferably over HTTPS. Your upload speed has to be enough for all guests. [Feedback is very welcome](https://github.com/Darkdevil2385/Skyfin/issues/new).

### Avatars
17 built-in avatars for the group room and as profile pictures for regular accounts. Choose one in the profile menu or on the profile page.

### Jellyfin's own pages
Profile, display, playback, subtitles and the metadata manager take on the look you have chosen. A shared sidebar connects the settings pages.

### Appearance
- Ready-made presets, several color schemes (including a light one) or your own colors
- A second color scheme for the evening, by time of day or following the device
- Adjustable fonts, card size, spacing, rounded corners and background
- Your own image and name on the login page
- Kids view based on age ratings

### Languages
Skyfin follows the language set in Jellyfin or in the browser. Each user can also choose it under "Customize Skyfin". The settings page in the dashboard is translated as well.

With a TMDb key, titles, descriptions, posters and logos also appear in the user's language, even if the library was scanned in a different one. The library itself is not changed. Jellyfin's own pages, the title in the player and alphabetical sorting stay in the language of the library.

### Light mode and settings

| Light mode | Settings in the dashboard |
| --- | --- |
| ![Light mode](docs/bilder/en/hell.png) | ![Settings page](docs/bilder/en/einstellungen.png) |

<sub>All titles and artwork in the images are made up. The player image shows a replica of the player controls.</sub>

## Requirements

- Jellyfin server 12.1 or later
- An up-to-date browser

## Installation

### Through Jellyfin (recommended)

1. In the dashboard, open "Plugins", go to the repository management and add a new repository. Name: `Skyfin`, URL:
   ```
   https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main/manifest.json
   ```
2. Select "Skyfin" in the plugin catalog and install it.
3. Restart Jellyfin and reload the web interface with Ctrl+F5.

New versions then show up in the dashboard on their own.

### Manually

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

The settings are in the dashboard under **Plugins → Skyfin**. They are the defaults for everyone. Each user makes their own changes in the profile menu under **Customize Skyfin**.

**Removing it:** Uninstall the plugin in the dashboard and restart Jellyfin. Skyfin normally adds itself only while the page is being delivered. If that does not work and `index.html` is writable, Skyfin adds itself to that file (this can be turned off); in that case, reinstall `jellyfin-web` once after removing the plugin.

## Help translate Skyfin

Would you like to see Skyfin in your language? Your help is very welcome, and you do not need to be a programmer. All texts are in a single file: [`en.json`](src/Jellyfin.Plugin.Skyfin/Web/lang/en.json).

1. Download [`en.json`](src/Jellyfin.Plugin.Skyfin/Web/lang/en.json) and rename the copy to the two-letter code of your language, for example `fr.json` for French or `es.json` for Spanish.
2. Translate only the text on the **right** side of each line. The German text on the left is the key and must stay exactly as it is:
   ```json
   "Weiterschauen": "Continue watching",
   ```
   becomes
   ```json
   "Weiterschauen": "Continuer à regarder",
   ```
3. Keep placeholders such as `{0}` and `{1}`. Skyfin replaces them with titles or numbers.
4. Send in the file: either as a pull request into `src/Jellyfin.Plugin.Skyfin/Web/lang/`, or attach it to a [new issue](https://github.com/Darkdevil2385/Skyfin/issues/new) (zipped, if GitHub does not accept it directly).

It does not have to be complete. Simply leave anything you are unsure about in English. The file has three parts: `ui` is the interface everyone sees and the best place to start, `admin` is the settings page in the dashboard, and `genres` contains the genre names.

With the next version, the new language appears in the selection by itself. Corrections to the existing English texts are welcome too.

<sub>To see your translation right away, put the file into the folder above and run `node test/mock-server.js`. Then open `http://localhost:8097` and choose the language under "Customize Skyfin".</sub>

## Optional online services

| Feature | Requires |
| --- | --- |
| Upcoming episodes, theatrical releases, trailers, movie collections, translated titles | a free TMDb key |
| Ratings from data Jellyfin has already loaded | nothing |
| Ratings for titles that have none | your own OMDb key |

The keys stay on the server and are not sent to browsers.

Independently of this, the browser loads fonts from Google Fonts, posters for theatrical releases and translated titles from TMDb, and trailers from YouTube.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Troubleshooting

- **Reporting a problem:** If a program error occurs, Skyfin shows a notice with a finished report to copy. Without a notice, use "Report a problem" under "Customize Skyfin". Then paste the report [into a new issue](https://github.com/Darkdevil2385/Skyfin/issues/new), in English or German. Nothing is ever sent automatically.
- **You still see the normal Jellyfin interface:** Reload the page with Ctrl+F5. The status on the settings page shows whether Skyfin is active.
- **Skyfin files return error 503:** On Linux, the plugin files usually do not belong to the user `jellyfin`, see above. If there is a caching proxy in front of the server, clear its cache as well.
- **More information:** The browser console shows messages marked `[Skyfin]`.

## Building it yourself

Requires the .NET SDK 10 and PowerShell.

```powershell
./build.ps1 -Version <version>
```

The package ends up in `dist`. To develop without your own server, there is a test server with made-up titles:

```powershell
node test/mock-server.js
```

The test server runs at `http://localhost:8097`. With `node test/dev-proxy.js http://<server>:8096` you can try Skyfin on a real server without installing anything there. The images on this page are created by `python tools/bilder.py` (German) and `python tools/bilder.py en` (English), those of the guide by `node tools/wiki-bilder.js`. Comments in the source code are in German.

## Use of AI

Skyfin was developed with extensive help from AI. The code, the documentation and the English translation were largely written with Claude (Claude Code). The ideas, design decisions and feedback come from the maintainer, who runs Skyfin on their own Jellyfin server. The logo, the avatars and the background image of the login page were also created with AI.

The full source code is public. Bug reports and code reviews are welcome.

## License

Skyfin is licensed under the [GNU General Public License, version 3](LICENSE).

The theme for the remaining Jellyfin pages (`skyfin-theme.css`) is a modified version of [ElegantFin](https://github.com/lscambo13/ElegantFin) by lscambo13 and is licensed under the [GPL, version 2](LICENSES/GPL-2.0.txt).

The group room uses [hls.js](https://github.com/video-dev/hls.js), licensed under the [Apache License, version 2.0](LICENSES/hls.js.txt).

Skyfin is an independent project and is not affiliated with Jellyfin.
