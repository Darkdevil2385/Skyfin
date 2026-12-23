[Skyfin guide](README.md)

# Profiles and kids

## Who's watching?

Several people can share one login. After opening Skyfin, everyone chooses their own profile. Each has its own "Continue watching", favorites and look.

![Choosing a profile](images/who.webp)

**Turn it on:** in the dashboard under **Plugins → Skyfin → Profiles & kids**. You decide whether only administrators can create profiles, or every account without parental controls. It is off by default.

![Turning on profiles](images/settings-profiles.webp)

**Create profiles:** click your name and choose **Create profiles**. For each profile you can set:

- name and avatar
- an age limit, which also applies on the server
- a four-digit PIN (optional)
- screen time: minutes per day and the hours in which watching is allowed

Up to 8 profiles belong to one login. Behind each profile is a separate Jellyfin account that does not appear on the login page.

> [!IMPORTANT]
> Give your own profile a PIN. Without one, anybody who uses a profile, including a child, can switch to your account. If you are an administrator, that includes the dashboard.

## Kids view

A playful design with large, round cards. Home screen, library, search, genres and favorites only show titles up to the chosen age limit. Titles without an age rating and "Coming soon" are hidden. It turns on by itself for accounts with parental controls up to age 12.

![Home screen in the kids view](images/kids.webp)

> [!IMPORTANT]
> The kids view is a view, not a lock. For real protection, use a profile with an age limit, or the parental controls of the Jellyfin account under **Dashboard → Users → Access**.

## Requests

Something missing in the library? Users search for a movie or show and request it. Administrators answer with **Coming** or **Decline**. When the title is in the library, the user sees "Your request is here".

![Requests from an administrator's view](images/requests.webp)

Turn it on under **Plugins → Skyfin → Requests**. It needs a [TMDb key](admin-settings.md#online-services). Skyfin itself does not download anything. Requests are not available in the kids view or for accounts with parental controls.

---

[← Music, radio and media libraries](music-and-media.md) · [Overview](README.md) · [Customize Skyfin →](customize.md)
