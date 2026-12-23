[Skyfin guide](README.md)

# Settings for administrators

You find these settings in the dashboard under **Plugins → Skyfin**. They are the defaults for everyone. Users can change the look, the home screen and the menu for themselves under [Customize Skyfin](customize.md).

![Settings page with live preview](images/settings.webp)

The search field at the top left finds any setting. Color and design changes apply as soon as you save. For everything else, reload the web interface.

| Group | Section | What you set there |
| --- | --- | --- |
| Home | Header & slider | Home layout, slider, trailers in the header |
| Home | Rows & order | Rows of the home screen, their order, Top 10, Coming soon |
| Home | Continue watching | What appears in "Continue watching" and "Next up" |
| Interface | Design & colors | Preset, colors, day and night, cards, image quality, background, custom CSS |
| Interface | Fonts | Fonts for headings, text and menu, your own font files |
| Interface | Menu & controls | Menu position, shortcuts, language, clock and date format |
| Media & playback | Titles & ratings | Logos, badges, ratings, info card, trailers, movie series, "Also on" |
| Media & playback | Music & media libraries | [Music, radio, podcasts, Spotify, broadcasters](music-and-media.md) |
| Media & playback | Player & trailers | Next episodes and sleep timer in the player |
| Users & groups | Profiles & kids | [Profiles](profiles.md) and the kids view |
| Users & groups | Requests | [Requests](profiles.md#requests) for missing titles |
| Users & groups | Watch Party | [Watch together](watch-together.md) |
| Users & groups | Login page | Server name, background and dimming |
| Administration | Online services | Keys for TMDb, OMDb and Spotify |
| Administration | System & maintenance | Library check, status, error reports, how Skyfin is loaded |

## Home screen rows

![Choosing the rows for all users](images/settings-rows.webp)

## Fonts

Besides the included choices, you can put your own font files on the server. The settings page shows the folder. A subfolder becomes a font pack. The files can be accessed without signing in, so only use fonts you are allowed to share.

![Choosing fonts](images/settings-fonts.webp)

## Login page

Use the included image, upload your own or choose a solid color. Your own server name appears here as well.

![Background of the login page](images/settings-login.webp)

## Online services

Skyfin works without any keys. With them, you get more:

| Feature | Needs |
| --- | --- |
| Coming up for you, Coming soon, movie series, translated titles, more trailers, requests, "Also on" | a free TMDb key |
| Spotify | [your own Spotify app](music-and-media.md#spotify) and Premium accounts |
| Ratings Jellyfin has already loaded | nothing |
| Ratings for titles that have none | your own OMDb key |

The keys stay on the server and are not sent to browsers.

**Translated titles:** With a TMDb key, titles, descriptions, posters and logos appear in each user's language, even if the library was scanned in a different one. The library itself is not changed. Jellyfin's own pages, the title in the player and alphabetical sorting stay in the language of the library.

Independently of this, the browser loads fonts from Google Fonts, posters for upcoming releases and translated titles from TMDb, and trailers from YouTube.

Radio, podcasts and media libraries need no key. Your server searches the free directories radio-browser.info, Apple Podcasts and MediathekViewWeb, and playback comes directly from the station, podcast host or broadcaster. See [all services](faq.md#common-questions).

![Keys for TMDb, OMDb and Spotify](images/settings-services.webp)

<sub>This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>

## Music and media libraries

Each part has its own switch. If you turn everything off, the menu items disappear.

![Switches for music, radio, podcasts and Spotify](images/settings-music.webp)

## Library check

Lists movies and shows without a TMDb match, poster, background image or video data, as well as possible duplicates and movies in low resolution. The check itself changes nothing. You can rescan single titles from here or export the list as a CSV file.

![Result of a library check](images/settings-check.webp)

## Status

Shows whether Skyfin is active and how it is loaded into the web interface. If users still see the normal Jellyfin interface, look here first.

![Status and integration](images/settings-status.webp)

More help: [Something is not working](faq.md#something-is-not-working)

---

[← Extras](extras.md) · [Overview](README.md) · [FAQ →](faq.md)
