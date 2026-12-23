[Skyfin guide](README.md)

# TV app

Skyfin has its own app for Android TV and Google TV: TVs, streaming sticks and boxes. It is made for the remote control, starts quickly and looks like Skyfin in the browser.

![Home screen of the TV app](images/app-home.webp)

> [!NOTE]
> The app needs **Skyfin 1.0.5 or later on your Jellyfin server** and Android 6 or later. It is not in the Play Store. You install the APK file yourself, as described below.

## Install

**[Download Skyfin-TV.apk](https://github.com/Darkdevil2385/Skyfin/releases/latest/download/Skyfin-TV.apk)** (always the latest version)

### With the Downloader app on the TV

1. On the TV, install **Downloader** (by AFTVnews) from the app store.
2. Allow it to install apps: **Settings → Apps → Security & restrictions → Unknown sources → Downloader**. The path can differ slightly between devices.
3. Open Downloader and enter this address:
   ```
   github.com/Darkdevil2385/Skyfin/releases/latest/download/Skyfin-TV.apk
   ```
4. Choose **Install**.

### From a computer

If developer options and network debugging are turned on, you can also install the app with [adb](https://developer.android.com/tools/adb):

```bash
adb connect <address of the TV>
adb install -r Skyfin-TV.apk
```

## Sign in

1. The app looks for your Jellyfin server on the home network. If it does not find it, enter the address.
2. Scan the QR code with your phone and sign in there. The TV then signs in by itself. You can also enter your name and password with the remote.

| Find the server | Sign in with your phone |
| --- | --- |
| ![Entering the server address](images/app-address.webp) | ![QR code for signing in with a phone](images/app-sign-in.webp) |

If [profiles](profiles.md) are turned on, the app starts with "Who's watching?".

![Choosing a profile on the TV](images/app-who.webp)

## What the app can do

- Home screen, movies, shows, collections, live TV, favorites, search and requests
- Its own player with audio tracks, subtitles, picture quality, preview images while seeking, skipping of intros and the next episode
- [Music, radio, podcasts, Spotify](music-and-media.md) and the media libraries of public broadcasters
- [Watch together](watch-together.md): open a room on the TV or join one
- The same look as in the browser, with a live preview under **your name → Customize Skyfin**

| Movie | Show |
| --- | --- |
| ![Movie page](images/app-movie.webp) | ![Show page](images/app-series.webp) |

| Music | Radio |
| --- | --- |
| ![Music library](images/app-music.webp) | ![Radio with the current song](images/app-radio.webp) |

| Media libraries | Customize Skyfin |
| --- | --- |
| ![Media libraries](images/app-media.webp) | ![Customize Skyfin with live preview](images/app-customize.webp) |

Preview images while seeking need Jellyfin's **Trickplay** for the library. Skipping intros needs media segments, which Jellyfin gets from a separate plugin.

## Update

The app does not update itself. Download the APK again and install it over the old version. Your sign-in and settings are kept.

## Good to know

- The app opens Jellyfin's account settings and the dashboard as a web page.
- Spotify in the app controls the Spotify app on your TV or another device. It does not play Spotify music itself.
- Install the APK only from [this repository](https://github.com/Darkdevil2385/Skyfin/releases). It is signed. Android refuses an update that comes from someone else.

---

[← Watch together](watch-together.md) · [Overview](README.md) · [Music, radio and media libraries →](music-and-media.md)
