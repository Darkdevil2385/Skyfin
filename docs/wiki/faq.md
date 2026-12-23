[Skyfin guide](README.md)

# Where do I find what?

**On this page:** [The profile menu](#the-profile-menu) · [For every user](#for-every-user) · [For administrators](#for-administrators) · [Common questions](#common-questions) · [Something is not working](#something-is-not-working)

## The profile menu

Click your name in the menu. This opens the profile menu:

| Entry | What you find there |
| --- | --- |
| Profile | Picture and password |
| Settings | Jellyfin's settings: display, home, playback, subtitles and controls |
| Dashboard | Jellyfin's administration (administrators only) |
| Create profiles, Manage profiles | [Profiles](profiles.md), if turned on |
| Metadata manager | Edit titles, descriptions and images (administrators only) |
| Customize Skyfin | Your own look, home screen, menu and language |
| Choose avatar | 17 built-in profile pictures |
| Sign out | Ends the session on this device |

![Menu with the profile menu open](images/menu-side.webp)

## For every user

| I want to … | Where |
| --- | --- |
| change the colors or use a light design | Customize Skyfin → Design → Color scheme |
| change everything in one step | Customize Skyfin → Design → Preset |
| switch to another color scheme in the evening | Customize Skyfin → Design → Second color scheme |
| change fonts, card size or background | Customize Skyfin → Design |
| use another home screen layout | Customize Skyfin → Design → Home layout |
| choose and sort the rows of the home screen | Customize Skyfin → Home → Custom rows |
| move the menu or hide items | Customize Skyfin → Menu |
| change the language | Customize Skyfin → Language |
| create or switch profiles | Create profiles or Switch profile, if your administrator turned [profiles](profiles.md) on |
| listen to radio or podcasts | Menu → Music |
| watch programmes from public broadcasters | Menu → Media libraries |
| request a missing movie | Menu → Requests |
| turn on the kids view | Customize Skyfin → Design → Kids view |
| go back to the defaults | Customize Skyfin → Reset everything to server default |
| find a random movie | Menu → What to watch? |
| see my year in review | Menu → Your year |
| put a title on my list | "Add to list" on the movie or series page |
| mark a title as watched | Right-click the card, or the check mark on the movie page |
| choose the audio track or subtitles | On the movie page, below the buttons |
| set my preferred audio and subtitle language | Settings → Playback, and Settings → Subtitles |
| see all keyboard shortcuts | Press <kbd>?</kbd> |

## For administrators

All of these are in the dashboard under **Plugins → Skyfin**. The search field at the top left finds every setting.

| I want to … | Section |
| --- | --- |
| set colors and cards for everyone | Design & colors |
| use my own fonts | Fonts |
| change the image of the login page or the server name | Login page |
| set the layout of the home screen | Header & slider |
| set the rows for everyone, or turn on the Top 10 | Rows & order |
| decide what appears in "Continue watching" | Continue watching |
| turn logos, badges and ratings on or off | Titles & ratings |
| turn music, radio, podcasts or media libraries on or off | Music & media libraries |
| turn on profiles or set the kids view | Profiles & kids |
| let users request movies | Requests |
| turn on "Watch together" | Watch Party |
| set the language and date format | Menu & controls |
| enter a TMDb, OMDb or Spotify key | Online services |
| add my own CSS | Design & colors → Theme & CSS |
| find titles without an image or match | System & maintenance → Library check |
| check whether Skyfin is active | System & maintenance → Status |

More about this: [Settings for administrators](admin-settings.md)

## Common questions

**I cannot find fonts, card size or the kids view under "Customize Skyfin".**
Choose a color scheme or a preset under "Design" first. While "Server default" is selected, the other options stay hidden.

**I changed the settings in the dashboard, but my own screen looks different.**
Your own choices under "Customize Skyfin" take priority. "Reset everything to server default" removes them.

**"Coming soon" or "Coming up for you" does not appear.**
Both rows need a [TMDb key](admin-settings.md#online-services). "Coming soon" is always hidden in the kids view.

**A children's movie is missing in the kids view.**
It probably has no age rating in Jellyfin. Titles without one are hidden. You can add it in the metadata manager.

**Can my child turn off the kids view?**
Yes, it is only a view. For real protection, use the parental controls in the dashboard under **Users → Access**.

**There is no "Watch together" button.**
It is off by default. An administrator can [turn it on](watch-together.md#turn-it-on).

**Is there an app for my TV?**
Yes, for Android TV and Google TV: [download and install it](tv-app.md). There is no app for iOS, Apple TV, Samsung or LG.

**My TV refuses to install the update of the app.**
Android only updates an app if both versions have the same signature. Uninstall the old app, then install the new one from [this repository](https://github.com/Darkdevil2385/Skyfin/releases/latest).

**There is no Spotify tab.**
It appears once an administrator has [set up Spotify](music-and-media.md#spotify). Kids and accounts with parental controls do not see it.

**Does Skyfin change my library?**
No. Translated titles and posters are only displayed, the library stays as it is.

**Which other services does Skyfin use?**
Your keys stay on the server. Administrators can turn off everything listed here except for the fonts.

| Service | For what | Who connects |
| --- | --- | --- |
| Google Fonts | fonts in the browser | your browser |
| TMDb (with data from JustWatch) | upcoming releases, translated titles, requests, "Also on" | your server, images also your device |
| OMDb | ratings, only with your own key | your server |
| YouTube | trailers | your device |
| radio-browser.info | radio directory | your server |
| lrclib.net | lyrics for the radio, only artist and title are sent | your server |
| Apple Podcasts | podcast directory | your server |
| MediathekViewWeb | programmes of public broadcasters | your server |
| Stations, podcast hosts, broadcasters | playback and images | your device |
| Spotify | only for connected accounts | your server and your browser |

## Something is not working

**I still see the normal Jellyfin interface.**
Reload the page with Ctrl+F5. If that does not help, look in the dashboard under **Plugins → Skyfin → System & maintenance**.

**Skyfin files return error 503.**
On Linux, the plugin files usually do not belong to the user `jellyfin`. See [Installing manually](installation.md#installing-manually). If there is a caching proxy in front of the server, clear its cache as well.

**How do I report a problem?**
If a program error occurs, Skyfin shows a notice with a finished report to copy. Without a notice, use **Customize Skyfin → Report a problem**. Paste the report into a [new issue](https://github.com/Darkdevil2385/Skyfin/issues/new), in English or German. Nothing is ever sent automatically.

**Where can I find more details?**
The browser console shows messages marked `[Skyfin]`.

---

[← Settings for administrators](admin-settings.md) · [Overview](README.md)
