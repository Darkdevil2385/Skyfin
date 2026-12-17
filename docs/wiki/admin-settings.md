[Skyfin guide](README.md)

# Settings for administrators

You find these settings in the dashboard under **Plugins → Skyfin**. They are the defaults for everyone. Users can change the look, the home screen and the menu for themselves under [Customize Skyfin](customize.md).

![Settings page with live preview](images/settings.webp)

The search field at the top left finds any setting. Color and design changes apply as soon as you save. For everything else, reload the web interface.

| Section | What you set there |
| --- | --- |
| Colors & design | Preset, colors, day and night, cards, image quality, background |
| Fonts | Fonts for headings, text and menu, your own font files |
| Login page | Background and dimming |
| Header & layout | Server name, home layout, slider, trailers in the header |
| Rows | Rows of the home screen and their order |
| Continue watching | What appears in "Continue watching" and "Next up" |
| Titles & ratings | Logos, badges, ratings, info card, trailers, movie series |
| Extras & kids | Menu, [Watch together](watch-together.md), shortcuts, kids view |
| Language & clock | Language, translated titles, clock and date format |
| Online services | Keys for TMDb and OMDb |
| Views & theme | Skyfin pages, theme for Jellyfin's own pages, custom CSS |
| Library check | Finds titles with something missing |
| Status & integration | Status, error reports and how Skyfin is loaded |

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
| Coming up for you, Coming soon, movie series, translated titles, more trailers | a free TMDb key |
| Ratings Jellyfin has already loaded | nothing |
| Ratings for titles that have none | your own OMDb key |

The keys stay on the server and are not sent to browsers.

**Translated titles:** With a TMDb key, titles, descriptions, posters and logos appear in each user's language, even if the library was scanned in a different one. The library itself is not changed. Jellyfin's own pages, the title in the player and alphabetical sorting stay in the language of the library.

Independently of this, the browser loads fonts from Google Fonts, posters for upcoming releases and translated titles from TMDb, and trailers from YouTube.

![Keys for TMDb and OMDb](images/settings-services.webp)

<sub>This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>

## Extras and kids

![Menu, Watch together and kids view](images/settings-extras.webp)

## Library check

Lists movies and shows without a TMDb match, poster, background image or video data, as well as possible duplicates and movies in low resolution. The check itself changes nothing. You can rescan single titles from here or export the list as a CSV file.

![Result of a library check](images/settings-check.webp)

## Status

Shows whether Skyfin is active and how it is loaded into the web interface. If users still see the normal Jellyfin interface, look here first.

![Status and integration](images/settings-status.webp)

More help: [Something is not working](faq.md#something-is-not-working)

---

[← Extras](extras.md) · [Overview](README.md) · [FAQ →](faq.md)
