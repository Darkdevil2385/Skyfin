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
| set colors and cards for everyone | Colors & design |
| use my own fonts | Fonts |
| change the image of the login page | Login page |
| enter the name of my server | Header & layout |
| set the rows for everyone | Rows |
| decide what appears in "Continue watching" | Continue watching |
| turn logos, badges and ratings on or off | Titles & ratings |
| turn on "Watch together" or set the kids view | Extras & kids |
| set the language and date format | Language & clock |
| enter a TMDb or OMDb key | Online services |
| add my own CSS | Views & theme |
| find titles without an image or match | Library check |
| check whether Skyfin is active | Status & integration |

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

**Does Skyfin change my library?**
No. Translated titles and posters are only displayed, the library stays as it is.

**Which other services does Skyfin use?**
Your browser loads fonts from Google Fonts, posters for upcoming releases and translated titles from TMDb, and trailers from YouTube. Your TMDb and OMDb keys stay on the server.

## Something is not working

**I still see the normal Jellyfin interface.**
Reload the page with Ctrl+F5. If that does not help, look in the dashboard under **Plugins → Skyfin → Status & integration**.

**Skyfin files return error 503.**
On Linux, the plugin files usually do not belong to the user `jellyfin`. See [Installing manually](installation.md#installing-manually). If there is a caching proxy in front of the server, clear its cache as well.

**How do I report a problem?**
If a program error occurs, Skyfin shows a notice with a finished report to copy. Without a notice, use **Customize Skyfin → Report a problem**. Paste the report into a [new issue](https://github.com/Darkdevil2385/Skyfin/issues/new), in English or German. Nothing is ever sent automatically.

**Where can I find more details?**
The browser console shows messages marked `[Skyfin]`.

---

[← Settings for administrators](admin-settings.md) · [Overview](README.md)
