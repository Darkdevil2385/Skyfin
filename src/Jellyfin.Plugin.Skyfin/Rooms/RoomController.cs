using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Rooms;

/// <summary>
/// Gruppenraum. Nur das Öffnen verlangt eine Anmeldung bei Jellyfin. Gäste haben kein Konto, sondern nach der PIN ein Cookie,
/// das allein für diesen Raum gilt. Sie können kein Video auswählen: Es gibt nur „das Video dieses Raums“.
/// </summary>
[ApiController]
[Route("Skyfin/rooms")]
[RequestSizeLimit(16 * 1024)]
public class RoomController : ControllerBase
{
    private const string CookieName = "skyfin-room";

    private readonly RoomStore _rooms;

    private readonly IRoomMedia _media;

    private readonly IHttpClientFactory _clients;

    private readonly ILogger<RoomController> _logger;

    public RoomController(RoomStore rooms, IRoomMedia media, IHttpClientFactory clients, ILogger<RoomController> logger)
    {
        _clients = clients;
        _logger = logger;
        _rooms = rooms;
        _media = media;
    }

    public sealed record JoinRequest(
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("pin")] string? Pin,
        [property: JsonPropertyName("hostKey")] string? HostKey,
        [property: JsonPropertyName("avatar")] string? Avatar = null);

    public sealed record EnterRequest(
        [property: JsonPropertyName("pin")] string? Pin,
        [property: JsonPropertyName("avatar")] string? Avatar = null);

    public sealed record AvatarRequest([property: JsonPropertyName("avatar")] string? Avatar);

    public sealed record StateRequest(
        [property: JsonPropertyName("playing")] bool Playing,
        [property: JsonPropertyName("position")] double Position,
        [property: JsonPropertyName("at")] long? At = null,
        [property: JsonPropertyName("episode")] int Episode = 0);

    public sealed record ReadyRequest(
        [property: JsonPropertyName("ready")] bool Ready,
        [property: JsonPropertyName("jump")] int Jump);

    public sealed record NextRequest([property: JsonPropertyName("episode")] int Episode);

    public sealed record KickRequest([property: JsonPropertyName("id")] int Id);

    public sealed record TracksRequest(
        [property: JsonPropertyName("episode")] int Episode,
        [property: JsonPropertyName("audio")] int? Audio,
        [property: JsonPropertyName("burned")] int? Burned);

    public sealed record SettingsRequest([property: JsonPropertyName("guestPause")] bool GuestPause);

    public sealed record WishRequest([property: JsonPropertyName("playing")] bool Playing);

    public sealed record StatusRequest(
        [property: JsonPropertyName("state")] string? State,
        [property: JsonPropertyName("details")] string? Details);

    public sealed record ChatRequest([property: JsonPropertyName("text")] string? Text);

    [HttpPost]
    [Authorize]
    public async Task<ActionResult> Open([FromQuery] Guid itemId)
    {
        if (!_media.Enabled)
        {
            return NotFound();
        }

        if (Account() is not { } userId)
        {
            return Forbid();
        }

        var video = _media.Find(itemId, userId);
        if (video is null)
        {
            return NotFound();
        }

        var token = User.FindFirstValue("Jellyfin-Token") ?? string.Empty;
        RoomStream? stream;
        try
        {
            stream = await LoadAsync(video, token).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException or InvalidDataException or FormatException)
        {
            _logger.LogWarning(ex, "Skyfin: Umwandlung für den Gruppenraum nicht möglich");
            return StatusCode(StatusCodes.Status502BadGateway);
        }

        var room = _rooms.Open(video, stream, _media.Next(itemId, userId), userId, token);
        if (room is null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        room.Ended.Register(() => _ = StopAsync(_media, room.Video, _logger));
        return Json(new { id = room.Id, hostKey = room.HostKey });
    }

    /// <summary>Die offenen Räume, deren Film dieses Konto sehen darf. Die PIN steht nicht dabei; sie gibt der Gastgeber weiter.</summary>
    [HttpGet]
    [Authorize]
    public ActionResult List()
    {
        if (!_media.Enabled)
        {
            return NotFound();
        }

        if (Account() is not { } userId)
        {
            return Forbid();
        }

        var rooms = _rooms.All
            .Select(room => (Room: room, Now: room.Glance(), room.Video))
            .Where(r => r.Now.Open && _media.Visible(r.Video.ItemId, userId))
            .OrderBy(r => r.Video.Title, StringComparer.CurrentCultureIgnoreCase)
            .Select(r => new
            {
                id = r.Room.Id,
                title = r.Video.Title,
                poster = r.Video.PosterId.ToString("N"),
                rating = r.Video.Rating,
                host = _media.User(r.Room.OwnerId)?.Name,
                mine = r.Room.OwnerId == userId,
                playing = r.Now.Playing,
                position = r.Now.Position,
                guests = r.Now.Guests,
                max = Room.MaxGuests
            });
        return Json(new { rooms });
    }

    /// <summary>Beitritt aus der Raumliste: Name und Bild kommen vom Konto, die PIN braucht es trotzdem.</summary>
    [HttpPost("{id}/enter")]
    [Authorize]
    public ActionResult Enter([FromRoute] string id, [FromBody] EnterRequest request)
    {
        if (Account() is not { } userId || _media.User(userId) is not { } user)
        {
            return Forbid();
        }

        var room = Find(id);
        return room is null || !_media.Visible(room.Video.ItemId, userId)
            ? NotFound()
            : Welcome(room, room.Join(Clean(user.Name, 30), request.Pin?.Trim(), out var member, userId, user.Picture), member, request.Avatar);
    }

    /// <summary>Die Raumseite. Sie ist für jeden Raum gleich und verrät nicht, ob es ihn gibt oder was läuft.</summary>
    [HttpGet("{id}")]
    [AllowAnonymous]
    public ActionResult Page() => _media.Enabled ? Asset("room.html", "text/html; charset=utf-8") : NotFound();

    [HttpGet("assets/room.js")]
    [AllowAnonymous]
    public ActionResult Script() => Asset("room.js", "application/javascript; charset=utf-8");

    [HttpGet("assets/hls.js")]
    [AllowAnonymous]
    public ActionResult Player() => Asset("hls.js", "application/javascript; charset=utf-8", "public, max-age=604800");

    [HttpGet("assets/qr.js")]
    [AllowAnonymous]
    public ActionResult QrCode() => Asset("qr.js", "application/javascript; charset=utf-8");

    [HttpGet("assets/room.css")]
    [AllowAnonymous]
    public ActionResult Style() => Asset("room.css", "text/css; charset=utf-8");

    /// <summary>Wer bin ich in diesem Raum? Der Gastgeber bekommt die PIN zum Weitergeben dazu.</summary>
    [HttpGet("{id}/me")]
    [AllowAnonymous]
    public ActionResult Me([FromRoute] string id)
    {
        var room = Find(id);
        if (room is null)
        {
            return NotFound();
        }

        var member = Member(room);
        return Json(new { joined = member is not null, host = member?.IsHost == true, converted = member is not null && room.Stream is not null, pin = member?.IsHost == true ? room.Pin : null });
    }

    [HttpPost("{id}/join")]
    [AllowAnonymous]
    public ActionResult Join([FromRoute] string id, [FromBody] JoinRequest request)
    {
        var room = Find(id);
        if (room is null)
        {
            return NotFound();
        }

        RoomMember? member;
        if (request.HostKey is not null)
        {
            member = room.JoinAsHost(request.HostKey, _media.User(room.OwnerId)?.Picture);
            return Welcome(room, member is null ? JoinResult.WrongPin : JoinResult.Ok, member, request.Avatar);
        }

        var name = Clean(request.Name, 30);
        return name.Length == 0 ? BadRequest() : Welcome(room, room.Join(name, request.Pin?.Trim(), out member), member, request.Avatar);
    }

    /// <summary>Wer hineindarf, bekommt sein Cookie, sonst sagt der Status den Grund.</summary>
    private ActionResult Welcome(Room room, JoinResult result, RoomMember? member, string? avatar)
    {
        switch (result)
        {
            case JoinResult.WrongPin:
                return StatusCode(StatusCodes.Status403Forbidden);
            case JoinResult.Locked:
                return StatusCode(StatusCodes.Status429TooManyRequests);
            case JoinResult.Full:
                return StatusCode(StatusCodes.Status409Conflict);
        }

        member!.Avatar = Avatars.Check(avatar);
        Response.Cookies.Append(CookieName, member.Token, new CookieOptions
        {
            HttpOnly = true,
            IsEssential = true,
            SameSite = SameSiteMode.Strict,
            Secure = Request.IsHttps,
            Path = $"{Request.PathBase}/Skyfin/rooms/{room.Id}"
        });
        return NoContent();
    }

    /// <summary>Profilbild eines Teilnehmers, der mit seinem Konto da ist.</summary>
    [HttpGet("{id}/picture/{number:int}")]
    [AllowAnonymous]
    public ActionResult Picture([FromRoute] string id, [FromRoute] int number)
    {
        var room = Find(id);
        if (room is null || Member(room) is null || room.Picture(number) is not { } path || !System.IO.File.Exists(path))
        {
            return NotFound();
        }

        var type = Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            ".jpg" or ".jpeg" => "image/jpeg",
            _ => null
        };
        Response.Headers.CacheControl = "private, max-age=3600";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return type is null ? NotFound() : PhysicalFile(path, type);
    }

    /// <summary>Uhrzeit des Servers, damit jeder Browser die Abweichung seiner eigenen Uhr kennt.</summary>
    [HttpGet("{id}/time")]
    [AllowAnonymous]
    public ActionResult Time([FromRoute] string id) =>
        Member(Find(id)) is null ? NotFound() : Json(new { now = Room.Milliseconds(DateTime.UtcNow) });

    /// <summary>Meldungen an die Teilnehmer als Server-Sent Events (Jellyfin fängt WebSocket-Anfragen selbst ab).</summary>
    [HttpGet("{id}/events")]
    [AllowAnonymous]
    public async Task Events([FromRoute] string id)
    {
        var room = Find(id);
        var member = Member(room);
        if (room is null || member is null)
        {
            Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        Response.ContentType = "text/event-stream";
        Response.Headers.CacheControl = "no-store";
        Response.Headers["X-Accel-Buffering"] = "no";

        using var stop = CancellationTokenSource.CreateLinkedTokenSource(HttpContext.RequestAborted, room.Ended, member.Removed.Token);
        var channel = room.Connect(member);
        try
        {
            var next = channel.Reader.ReadAsync(stop.Token).AsTask();
            while (true)
            {
                // Das regelmäßige Lebenszeichen hält die Verbindung durch Proxys offen und deckt abgebrochene auf.
                var ready = await Task.WhenAny(next, Task.Delay(TimeSpan.FromSeconds(15), stop.Token)).ConfigureAwait(false);
                if (ready == next)
                {
                    await Response.WriteAsync($"data: {await next.ConfigureAwait(false)}\n\n", stop.Token).ConfigureAwait(false);
                    next = channel.Reader.ReadAsync(stop.Token).AsTask();
                }
                else
                {
                    await Response.WriteAsync(":\n\n", stop.Token).ConfigureAwait(false);
                }

                await Response.Body.FlushAsync(stop.Token).ConfigureAwait(false);
                if (member.IsHost && room.Stream is not null)
                {
                    _media.KeepAlive(room.Video.Session);
                }
            }
        }
        catch (OperationCanceledException)
        {
            if (!HttpContext.RequestAborted.IsCancellationRequested)
            {
                var reason = room.Ended.IsCancellationRequested ? "ended" : "removed";
                await Response.WriteAsync($"event: {reason}\ndata: {{}}\n\n", CancellationToken.None).ConfigureAwait(false);
            }
        }
        finally
        {
            room.Disconnect(member, channel);
        }
    }

    [HttpPost("{id}/state")]
    [AllowAnonymous]
    public ActionResult State([FromRoute] string id, [FromBody] StateRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (!member.IsHost)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        if (!double.IsFinite(request.Position) || request.Position < 0)
        {
            return BadRequest();
        }

        return Json(new { jump = room.Report(request.Playing, request.Position, request.At, request.Episode) });
    }

    [HttpPost("{id}/ready")]
    [AllowAnonymous]
    public ActionResult Ready([FromRoute] string id, [FromBody] ReadyRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        room.SetReady(member, request.Ready, request.Jump);
        return NoContent();
    }

    /// <summary>Wie es beim Gast läuft. Alle sehen den Zustand, die Messwerte nur der Gastgeber.</summary>
    [HttpPost("{id}/status")]
    [AllowAnonymous]
    public ActionResult Status([FromRoute] string id, [FromBody] StatusRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (member.IsHost || !RoomStatus.States.Contains(request.State))
        {
            return BadRequest();
        }

        room.SetStatus(member, new RoomStatus(request.State!, Clean(request.Details, 500, true)));
        return NoContent();
    }

    /// <summary>Gast: für alle anhalten oder weiterschauen, sofern der Gastgeber das erlaubt.</summary>
    [HttpPost("{id}/wish")]
    [AllowAnonymous]
    public ActionResult Wish([FromRoute] string id, [FromBody] WishRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        return room.Wish(member, request.Playing) ? NoContent() : StatusCode(StatusCodes.Status403Forbidden);
    }

    [HttpPost("{id}/settings")]
    [AllowAnonymous]
    public ActionResult Settings([FromRoute] string id, [FromBody] SettingsRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (!member.IsHost)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        room.AllowGuestPause(request.GuestPause);
        return NoContent();
    }

    /// <summary>Gastgeber: einen Gast aus dem Raum entfernen.</summary>
    [HttpPost("{id}/kick")]
    [AllowAnonymous]
    public ActionResult Kick([FromRoute] string id, [FromBody] KickRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (!member.IsHost)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        return room.Remove(request.Id) ? Json(new { pin = room.Pin }) : NotFound();
    }

    /// <summary>Eigenen Avatar wechseln; ohne Angabe bleibt der Anfangsbuchstabe.</summary>
    [HttpPost("{id}/avatar")]
    [AllowAnonymous]
    public ActionResult Avatar([FromRoute] string id, [FromBody] AvatarRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        room.SetAvatar(member, Avatars.Check(request.Avatar));
        return NoContent();
    }

    [HttpPost("{id}/chat")]
    [AllowAnonymous]
    public ActionResult Say([FromRoute] string id, [FromBody] ChatRequest request)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        var text = Clean(request.Text, 300);
        if (text.Length == 0)
        {
            return BadRequest();
        }

        return room.Say(member, text) ? NoContent() : StatusCode(StatusCodes.Status429TooManyRequests);
    }

    /// <summary>Nachrichten ab einer Nummer. Die Meldungen des Raums nennen nur die neueste Nummer, so geht keine verloren.</summary>
    [HttpGet("{id}/chat")]
    [AllowAnonymous]
    public ActionResult Messages([FromRoute] string id, [FromQuery] int after)
    {
        var room = Find(id);
        return room is null || Member(room) is null
            ? NotFound()
            : Json(room.Messages(after).Select(m => new { number = m.Number, name = m.Name, host = m.Host, avatar = m.Avatar, text = m.Text, at = new DateTimeOffset(m.At).ToUnixTimeMilliseconds() }));
    }

    /// <summary>Gastgeber: im selben Raum mit der nächsten Folge weitermachen. Welche das ist, bestimmt der Server.</summary>
    [HttpPost("{id}/next")]
    [AllowAnonymous]
    public Task<ActionResult> Next([FromRoute] string id, [FromBody] NextRequest request) =>
        ChangeAsync(id, request.Episode, room => room.Next is { } next ? (next.ItemId, room.Video.Audio, room.Video.Burned) : null);

    /// <summary>Gastgeber: andere Tonspur oder Untertitel fest im Bild, für alle und an derselben Stelle.</summary>
    [HttpPost("{id}/tracks")]
    [AllowAnonymous]
    public Task<ActionResult> Tracks([FromRoute] string id, [FromBody] TracksRequest request) =>
        ChangeAsync(id, request.Episode, room =>
        {
            RoomTrack? Track(string kind, int? index) => room.Video.Tracks.FirstOrDefault(t => t.Kind == kind && t.Index == index);
            var audio = request.Audio is null ? room.Video.Audio : Track("audio", request.Audio);
            var burned = Track("image", request.Burned);
            return (audio is null && request.Audio is not null) || (burned is null && request.Burned is not null) ? null : (room.Video.ItemId, audio, burned);
        });

    /// <summary>Untertitel als Text. Jeder im Raum wählt seine eigenen; 202 heißt: Jellyfin holt sie noch aus der Datei.</summary>
    [HttpGet("{id}/subtitles/{index:int}.vtt")]
    [AllowAnonymous]
    public async Task<ActionResult> Subtitles([FromRoute] string id, [FromRoute] int index)
    {
        var room = Find(id);
        if (room is null || Member(room) is null || room.Video is not { Subtitles: not null } video || !video.Tracks.Any(t => t.Kind == "text" && t.Index == index))
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-store";
        var text = room.Subtitles.Get(_clients, video, index, room.OwnerToken, room.Ended);
        try
        {
            // Kürzer, als Proxys üblicherweise auf eine Antwort warten.
            return await Task.WhenAny(text, Task.Delay(TimeSpan.FromSeconds(15), HttpContext.RequestAborted)).ConfigureAwait(false) == text
                ? Content(await text.ConfigureAwait(false), "text/vtt; charset=utf-8")
                : Accepted();
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException)
        {
            _logger.LogWarning(ex, "Skyfin: Untertitel für den Gruppenraum nicht abrufbar");
            return StatusCode(StatusCodes.Status502BadGateway);
        }
    }

    private async Task<ActionResult> ChangeAsync(string id, int episode, Func<Room, (Guid ItemId, RoomTrack? Audio, RoomTrack? Burned)?> choose)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (!member.IsHost)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        if (choose(room) is not { } next || !room.BeginChange(episode))
        {
            return StatusCode(StatusCodes.Status409Conflict);
        }

        RoomVideo? video = null;
        RoomStream? stream = null;
        var old = room.Video;
        try
        {
            video = _media.Find(next.ItemId, room.OwnerId, next.Audio, next.Burned);
            stream = video is null ? null : await LoadAsync(video, room.OwnerToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException or InvalidDataException or FormatException or OperationCanceledException)
        {
            _logger.LogWarning(ex, "Skyfin: Anderes Video für den Gruppenraum nicht abrufbar");
            video = null;
        }
        finally
        {
            room.EndChange(video, stream, video is null ? null : _media.Next(next.ItemId, room.OwnerId), next.ItemId == old.ItemId);
        }

        if (video is null)
        {
            return StatusCode(StatusCodes.Status502BadGateway);
        }

        await StopAsync(_media, old, _logger).ConfigureAwait(false);
        return NoContent();
    }

    [HttpPost("{id}/end")]
    [AllowAnonymous]
    public ActionResult End([FromRoute] string id)
    {
        var room = Find(id);
        if (room is null || Member(room) is not { } member)
        {
            return NotFound();
        }

        if (!member.IsHost)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        room.End();
        return NoContent();
    }

    /// <summary>Umgewandeltes Video: Liste der Teilstücke.</summary>
    [HttpGet("{id}/hls/main.m3u8")]
    [AllowAnonymous]
    public ActionResult Playlist([FromRoute] string id)
    {
        var room = Find(id);
        if (room?.Stream is null || Member(room) is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-store";
        return Content(room.Stream.Playlist, "application/vnd.apple.mpegurl");
    }

    /// <summary>Umgewandeltes Video: ein Teilstück oder (init) der gemeinsame Kopf.</summary>
    [HttpGet("{id}/hls/{name}.mp4")]
    [AllowAnonymous]
    public async Task<ActionResult> Segment([FromRoute] string id, [FromRoute] string name)
    {
        var room = Find(id);
        if (room?.Stream is not { } stream || Member(room) is not { } member)
        {
            return NotFound();
        }

        var number = -1;
        if (name != "init")
        {
            if (!int.TryParse(name, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out number) || !stream.Exists(number))
            {
                return NotFound();
            }

            if (!member.IsHost && !stream.IsNear(number, room.Position))
            {
                // 503: Der Player versucht es gleich noch einmal, bis dahin kennt der Server den neuen Stand.
                return StatusCode(StatusCodes.Status503ServiceUnavailable);
            }
        }

        Response.Headers.CacheControl = "no-store";
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(HttpContext.RequestAborted, room.Ended, member.Removed.Token);
        try
        {
            if (number < 0)
            {
                return File(await stream.InitAsync(stop.Token).ConfigureAwait(false), "video/mp4");
            }

            using var answer = await stream.SegmentAsync(number, stop.Token).ConfigureAwait(false);
            Response.ContentType = "video/mp4";
            Response.ContentLength = answer.Content.Headers.ContentLength;
            await answer.Content.CopyToAsync(Response.Body, stop.Token).ConfigureAwait(false);
            return new EmptyResult();
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or OperationCanceledException)
        {
            if (Response.HasStarted)
            {
                HttpContext.Abort();
                return new EmptyResult();
            }

            if (!stop.IsCancellationRequested)
            {
                _logger.LogWarning(ex, "Skyfin: Teilstück für den Gruppenraum nicht abrufbar");
            }

            Response.ContentLength = null;
            return StatusCode(StatusCodes.Status502BadGateway);
        }
    }

    /// <summary>Das unveränderte Video dieses Raums. Endet der Raum, bricht auch eine laufende Übertragung ab.</summary>
    [HttpGet("{id}/video")]
    [HttpHead("{id}/video")]
    [AllowAnonymous]
    public ActionResult Video([FromRoute] string id)
    {
        var room = Find(id);
        if (room is null || room.Stream is not null || Member(room) is not { } member)
        {
            return NotFound();
        }

        Response.RegisterForDispose(room.Ended.Register(HttpContext.Abort));
        Response.RegisterForDispose(member.Removed.Token.Register(HttpContext.Abort));
        Response.Headers.CacheControl = "no-store";
        return PhysicalFile(room.Video.Path, room.Video.ContentType, enableRangeProcessing: true);
    }

    /// <summary>Umwandlung vorbereiten; null, wenn die Datei unverändert läuft. Skyfin holt das Video mit den Rechten des Gastgebers.</summary>
    private async Task<RoomStream?> LoadAsync(RoomVideo video, string token) =>
        video.Conversion is null
            ? null
            : await RoomStream.LoadAsync(_clients.CreateClient(), video.Conversion, token, HttpContext.RequestAborted).ConfigureAwait(false);

    /// <summary>Text von außen: ohne Steuerzeichen und begrenzt.</summary>
    private static string Clean(string? text, int length, bool lines = false) =>
        new string((text ?? string.Empty).Where(c => !char.IsControl(c) || (lines && c == '\n')).Take(length).ToArray()).Trim();

    private static async Task StopAsync(IRoomMedia media, RoomVideo video, ILogger logger)
    {
        if (video.Conversion is null)
        {
            return;
        }

        try
        {
            await media.StopAsync(video.Session).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Skyfin: Umwandlung des Gruppenraums ließ sich nicht beenden");
        }
    }

    private Guid? Account() => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) && id != Guid.Empty ? id : null;

    private Room? Find(string id) => _media.Enabled ? _rooms.Get(id) : null;

    private RoomMember? Member(Room? room) => room?.Member(Request.Cookies[CookieName]);

    private ContentResult Json(object data)
    {
        Response.Headers.CacheControl = "no-store";
        return Content(JsonSerializer.Serialize(data), "application/json; charset=utf-8");
    }

    private ActionResult Asset(string name, string contentType, string cacheControl = "no-cache")
    {
        var stream = typeof(RoomController).Assembly.GetManifestResourceStream($"Jellyfin.Plugin.Skyfin.Web.{name}");
        if (stream is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = cacheControl;
        Response.Headers["Referrer-Policy"] = "no-referrer";
        Response.Headers["X-Robots-Tag"] = "noindex";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.ContentSecurityPolicy = "default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
        return File(stream, contentType);
    }
}
