[Skyfin guide](README.md)

# Home screen

The home screen has a large header at the top and rows of cards below it. It opens right after you sign in.

![Home screen in the Classic layout](images/home-classic.webp)

## Header

The header rotates through titles from your library. Move the mouse over a card and the header shows that title instead. It contains:

- Title or logo, year, runtime and the time playback would end
- Age rating, community rating and critic rating
- Badges for 4K, HDR, audio format, languages and subtitles
- Buttons to play or resume, open the details, watch the trailer and add the title to your list

If you like, the header can also play the muted trailer instead of the image. This is off by default.

## Four layouts

Choose the layout under **Customize Skyfin → Home layout**.

| Classic | Banner |
| --- | --- |
| ![Classic](images/home-classic.webp) | ![Banner](images/home-banner.webp) |

| Compact | Cinema |
| --- | --- |
| ![Compact](images/home-compact.webp) | ![Cinema](images/home-cinema.webp) |

| Layout | What it looks like |
| --- | --- |
| Classic | Header across the full width |
| Banner | Header as a framed card, titles inside the cards |
| Compact | Slim header and smaller cards, more rows at a glance |
| Cinema | The image fills the screen, the header collapses while you browse the rows |

## Rows

- **Continue watching** and **Next up**: movies and episodes in progress, and the next episode of each show. After one part of a movie series, the next unwatched part can appear here too.
- **My list**: everything you added with "Add to list" and have not finished yet. This is the same as your Jellyfin favorites.
- **Recently added** for each library
- **Coming up for you** and **Coming soon**, see below
- **Top 10 on this server**: the most watched movies and shows, see below
- **Now available**: titles you set a reminder for, as soon as they are in your library
- More to choose from: recently released, suggestions, genres, studios, favorites and live TV

You can also create **your own rows with filters**, for example "Comedies under 100 minutes, unwatched only". See [Customize Skyfin](customize.md#home-screen-rows).

### Top 10 on this server

What was watched most on your server, separately for movies and shows. An administrator can turn it on under **Plugins → Skyfin → Rows & order → Additional rows**.

![Top 10 on this server](images/top10.webp)

### Coming up for you

Shows from your library that have a new episode within the next 60 days, with day and episode number. Needs a [TMDb key](admin-settings.md#online-services).

![Coming up for you, with day and episode number](images/coming-up.webp)

### Coming soon

Theatrical releases of the next three months. A switch changes to streaming releases. Needs a [TMDb key](admin-settings.md#online-services).

![Coming soon row with release dates](images/coming-soon-row.webp)

Click a title for the description, release date and trailer. With **Remind me**, the title appears at the top of your home screen as soon as it is in your library.

![Details of an upcoming movie with the Remind me button](images/coming-soon.webp)

## Cards

Rest the mouse on a card to open a larger **info card** with description, runtime and buttons. Right-click a card for the **card menu**: play, start over, mark as watched, add to favorites, open in a new tab and more.

| Info card on hover | Card menu on right-click |
| --- | --- |
| ![Info card on hover](images/info-card.webp) | ![Card menu on right-click](images/card-menu.webp) |

Cards also show your progress, a check mark for watched titles, the number of unwatched episodes and badges such as "New" or "2 new episodes".

## On a phone

The same home screen adapts to small screens. The menu moves to the bottom.

<img src="images/phone-home.webp" alt="Home screen on a phone" width="280"> <img src="images/phone-movie.webp" alt="Movie page on a phone" width="280">

---

[Overview](README.md) · [Menu, library and search →](menu-and-search.md)
