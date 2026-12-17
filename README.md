<p align="center"><img src="assets/plugin.png" alt="Skyfin" width="420"></p>

<h1 align="center">Skyfin</h1>

<p align="center">A new web interface for Jellyfin: its own home screen, its own movie and series pages, and a look you can customize.</p>

<p align="center"><b>English</b> · <a href="README.de.md">Deutsch</a></p>

<p align="center"><a href="#installation"><b>Installation</b></a> · <a href="docs/wiki/README.md"><b>Guide</b></a> · <a href="#where-do-i-find-what"><b>Where do I find what?</b></a> · <a href="https://github.com/Darkdevil2385/Skyfin/issues/new"><b>Report a problem</b></a></p>

![Skyfin home screen](docs/bilder/en/startseite.png)

Skyfin is a plugin for the Jellyfin server. Install it once, and all users see the new interface in their browser. Everyone can adjust it for themselves.

## What Skyfin can do

- **[Home screen](docs/wiki/home-screen.md)** with a large header, four layouts and your own rows
- **[Movie and series pages](docs/wiki/movies-and-shows.md)** with ratings, trailers and the next episodes in the player
- **[Your own look](docs/wiki/customize.md)**: colors, fonts, cards and three menu positions
- **[Watch together](docs/wiki/watch-together.md)** with friends, using a link and PIN (new, still being tested)
- **[Extras](docs/wiki/extras.md)**: kids view, avatars, random pick, your year in review

| Movie | Menu as a bar at the top |
| --- | --- |
| ![Movie page](docs/bilder/en/film.png) | ![Menu as a bar at the top](docs/bilder/en/menue-oben.png) |

**📖 [See all features with pictures in the Skyfin guide](docs/wiki/README.md)**

## Installation

You need Jellyfin server 12.1 or later and an up-to-date browser.

1. In the dashboard, open "Plugins", go to the repository management and add a new repository. Name: `Skyfin`, URL:
   ```
   https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main/manifest.json
   ```
2. Select "Skyfin" in the plugin catalog and install it.
3. Restart Jellyfin and reload the web interface with Ctrl+F5.

New versions then show up in the dashboard on their own. You can also [install Skyfin manually](docs/wiki/installation.md#installing-manually) or [remove it again](docs/wiki/installation.md#removing-skyfin).

## Where do I find what?

| I want to … | Where |
| --- | --- |
| change colors, fonts or the home screen | Profile menu → **Customize Skyfin** |
| move the menu or hide items | Profile menu → **Customize Skyfin** → Menu |
| choose a profile picture | Profile menu → **Choose avatar** |
| change my password, audio or subtitles | Profile menu → **Settings** |
| turn on the kids view | Profile menu → **Customize Skyfin** → Design |
| set the defaults for everyone | Dashboard → **Plugins → Skyfin** |
| turn on "Watch together" | Dashboard → Plugins → Skyfin → **Extras & kids** |
| enter a TMDb or OMDb key | Dashboard → Plugins → Skyfin → **Online services** |

You open the profile menu by clicking your name in the menu. **[More questions and answers](docs/wiki/faq.md)**

## Troubleshooting

If something does not work, the [FAQ](docs/wiki/faq.md#something-is-not-working) has the most common solutions. Otherwise, please [open an issue](https://github.com/Darkdevil2385/Skyfin/issues/new), in English or German.

## Help translate Skyfin

Skyfin is available in English and German. Would you like to see it in your language? All it takes is one text file, no programming. [Here is how](docs/wiki/contributing.md#translating).

## Use of AI

Skyfin was developed with extensive help from AI. The code, the documentation and the English translation were largely written with Claude (Claude Code). The ideas, design decisions and feedback come from the maintainer, who runs Skyfin on their own Jellyfin server. The logo, the avatars and the background image of the login page were also created with AI.

The full source code is public, and you can [build Skyfin yourself](docs/wiki/contributing.md#building-skyfin-yourself). Bug reports and code reviews are welcome.

<sub>All titles and artwork in the images are made up. This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>

## License

Skyfin is licensed under the [GNU General Public License, version 3](LICENSE).

The theme for the remaining Jellyfin pages (`skyfin-theme.css`) is a modified version of [ElegantFin](https://github.com/lscambo13/ElegantFin) by lscambo13 and is licensed under the [GPL, version 2](LICENSES/GPL-2.0.txt).

The group room uses [hls.js](https://github.com/video-dev/hls.js), licensed under the [Apache License, version 2.0](LICENSES/hls.js.txt).

Skyfin is an independent project and is not affiliated with Jellyfin.
