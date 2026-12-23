[Skyfin guide](README.md)

# Watch together

> [!NOTE]
> This feature is **off by default**. [Feedback is very welcome.](https://github.com/Darkdevil2385/Skyfin/issues/new)

Watch a movie or an episode together, each on your own device. Guests do not need a Jellyfin account, only a link and a PIN.

![A room with the host, three guests and the chat](images/room.webp)

## Turn it on

1. In the dashboard, open **Plugins → Skyfin → Watch Party**.
2. Turn on **Watch together** and save.
3. Reload the web interface.

![Turning on Watch together](images/settings-party.webp)

Before you invite friends from outside your home network, check two things:

- **Your server must be reachable from outside**, preferably over HTTPS.
- **Your upload speed must be enough for all guests.** With the default of 6 Mbit/s per viewer, four guests need 24 Mbit/s. You can lower the value in the same place. Below 4 Mbit/s, the picture is scaled down to 720p.

## Open a room

Press the **Watch together** button on a movie or episode page. You are now the host.

![The Watch together button on a movie page](images/room-button.webp)

## Invite friends

Click the plus next to the avatars. Friends can scan the QR code, or you copy the invitation and send it to them. The QR code contains only the link. Guests always have to enter the PIN themselves.

![Invitation with QR code, PIN and link](images/room-invite.webp)

## Join as a guest

Open the link, enter a name and the PIN, and choose an avatar if you like. The browser may ask you to click **Start watching** once.

![Joining a room](images/room-join.webp)

<img src="images/room-phone.webp" alt="The room on a phone" width="280">

## Rooms in the menu

Signed-in users find all open rooms in the menu under **Rooms** and only need the PIN. This also works in the [TV app](tv-app.md), which can open a room as well.

## In the room

| | Host | Guest |
| --- | --- | --- |
| Play, pause and skip | yes | pause and resume, only if the host allows it |
| Start the next episode | yes | – |
| Invite others and end the room | yes | – |
| Chat, reactions and avatar | yes | yes |
| Volume and full screen, each for themselves | yes | yes |

- **In sync:** Skyfin keeps everyone at the same spot. At the start and after skipping, it waits until all guests have loaded. The host can also start without waiting.
- **Status dots** on the avatars show whether someone is in sync or still loading.
- **Settings** (gear icon): change your avatar or look at the technical details. The host can also let guests pause and end the room.

![Settings of the room for the host](images/room-settings.webp)

## Security and limits

- Every room has a random address and a six-digit PIN. After five wrong attempts, joining is blocked for five minutes.
- Guests only see the video of that room. They get no access to your library or your account.
- Up to 4 guests per room and 20 rooms at a time. Each user can have one open room.
- A room closes when the host ends it, or by itself 6 hours after the last sign of life from the host.
- Chat messages are kept in memory only and are gone when the room closes.

---

[← Movies and shows](movies-and-shows.md) · [Overview](README.md) · [TV app →](tv-app.md)
