[Skyfin guide](README.md)

# Music, radio and media libraries

All of this is available in the browser and in the [TV app](tv-app.md). An administrator can turn every part on or off under **Plugins → Skyfin → Music & media libraries**.

## Music

**Music** in the menu combines your own albums, radio, podcasts and Spotify. Your complete Jellyfin music library stays available as its own menu item.

![My music](images/music.webp)

## Radio

Thousands of stations from the free directory [radio-browser.info](https://www.radio-browser.info), with search, genres, country and your own favorites. If a station sends the current song, the TV app shows it, with lyrics from [lrclib.net](https://lrclib.net) if there are any.

![Radio player with stations](images/radio.webp)

## Podcasts

Search, subscribe and continue where you stopped, separately for each user. No account or key is needed. Kids profiles only see podcasts for children.

| Overview | Podcast |
| --- | --- |
| ![Podcast overview](images/podcasts.webp) | ![Episodes of a podcast](images/podcast.webp) |

## Spotify

Each user connects their own Spotify account and can then browse, search and control playback from Skyfin. You need:

- a **Spotify Premium** account for each user
- your own free app in the [Spotify developer portal](https://developer.spotify.com/dashboard)
- an **https** address for your Jellyfin server

Until this is set up, the tab stays hidden:

1. In the dashboard, open **Plugins → Skyfin → Online services → Spotify** through your https address. Skyfin fills in the redirect address by itself.
2. In the developer portal, choose **Create app**, enter exactly this address under "Redirect URIs" and select "Web API".
3. Copy the Client ID and Client Secret into Skyfin and save.
4. In the developer portal, add the other Spotify accounts under "User Management". Spotify allows up to five per app. If you need more, you can add further apps in Skyfin.

Skyfin only uses Spotify's official interfaces. It does not download or record anything.

## Media libraries

Programmes from German-language public broadcasters such as ARD, ZDF, ARTE, 3sat, KiKA, ORF and SRF, with search, categories and a watchlist. The list comes from [MediathekViewWeb](https://mediathekviewweb.de), video and images come directly from the broadcaster. Some programmes can only be played in their own country. Kids profiles only see KiKA and ZDFtivi.

![Media libraries](images/mediathek.webp)

---

[← TV app](tv-app.md) · [Overview](README.md) · [Profiles and kids →](profiles.md)
