using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Skyfin.Configuration;
using Jellyfin.Plugin.Skyfin.Wishes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Spotify;

/// <summary>
/// Spotify im Bereich „Musik“ über die offizielle Web API. Der Administrator hinterlegt die eigene Spotify-App, jeder Nutzer
/// verbindet sein eigenes Konto. Gespielt wird auf einem Spotify-Gerät oder in Skyfin selbst, dort mit Spotifys Web Playback SDK.
/// Geheimnis und Dauerzugang verlassen den Server nicht; das SDK bekommt nur den kurzlebigen Zugang des eigenen Kontos.
/// Inhalte von Spotify werden nicht gespeichert.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/spotify")]
[RequestSizeLimit(16 * 1024)]
public partial class SpotifyController(IHttpClientFactory clients, SpotifyStore store, IWishWorld world, ILogger<SpotifyController> logger) : ControllerBase
{
    private const string Scopes = "playlist-read-private playlist-read-collaborative user-library-read user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-recently-played streaming user-read-email user-read-private";

    /// <summary>Mehr als das hier reicht der Server nicht an Spotify weiter.</summary>
    [GeneratedRegex(@"^(GET (me/(playlists|tracks|albums|player(/devices|/recently-played)?)|search|playlists/[A-Za-z0-9]+(/items)?|albums/[A-Za-z0-9]+(/tracks)?)|PUT me/player(/(play|pause|shuffle|repeat|volume|seek))?|POST me/player/(next|previous))\z")]
    private static partial Regex Allowed();

    private static PluginConfiguration Config => Plugin.Instance?.Configuration ?? new PluginConfiguration();

    private Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    /// <summary>Spotify verbietet Angebote für Kinder; Konten mit Jugendschutz bekommen den Bereich darum nicht.</summary>
    private bool Open => Config.SpotifyReady && world.Find(Me) is { Restricted: false };

    [HttpGet("status")]
    public async Task<ActionResult> Status()
    {
        if (!Open)
        {
            return Json(new { available = false, connected = false });
        }

        await store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var all = SpotifyKey.All(Config);
            var keys = all.Select(key => new { id = key.Id, name = key.Name });
            if (!store.People.TryGetValue(Me, out var person) || person.Now is not { } now)
            {
                return Json(new { available = true, connected = false, stamp = 0L, accounts = Array.Empty<object>(), keys });
            }

            return Json(new
            {
                available = true,
                connected = true,
                name = now.Name,
                until = now.Since.AddDays(180),
                account = now.Id,
                player = now.Plays,
                // Zu jedem Konto sein Zugang: Neu verbinden geht nur über denselben, bei einem anderen ist es nicht freigeschaltet.
                accounts = person.Accounts.Select(one => new { id = one.Id, name = one.Name, key = one.Client.Length > 0 ? one.Client : all[0].Id }),
                // Ändert sich mit jeder Anmeldung: Daran erkennt die Oberfläche, dass ein weiteres Konto dazugekommen ist.
                stamp = person.Accounts.Max(one => one.Since).Ticks / TimeSpan.TicksPerMillisecond,
                keys,
            });
        }
        finally
        {
            store.Gate.Release();
        }
    }

    /// <summary>Adresse der Anmeldung bei Spotify, zum Öffnen im Browser oder als QR-Code am Fernseher.</summary>
    [HttpPost("login")]
    public ActionResult Login([FromQuery] string? key)
    {
        var keys = SpotifyKey.All(Config);
        var chosen = string.IsNullOrEmpty(key) ? keys.FirstOrDefault() : keys.FirstOrDefault(one => one.Id == key);
        if (!Open || chosen is null)
        {
            return Problem("off", StatusCodes.Status404NotFound);
        }

        var query = new Dictionary<string, string>
        {
            ["response_type"] = "code",
            ["client_id"] = chosen.Id!,
            ["scope"] = Scopes,
            ["redirect_uri"] = Config.SpotifyRedirect.Trim(),
            ["state"] = store.Begin(Me, chosen.Id!),
            // In einer Familie teilt man sich Geräte: immer zeigen, welches Konto verbunden wird.
            ["show_dialog"] = "true",
        };
        return Json(new
        {
            url = "https://accounts.spotify.com/authorize?" + string.Join('&', query.Select(entry => entry.Key + "=" + Uri.EscapeDataString(entry.Value))),
            seconds = (int)SpotifyStore.LoginTime.TotalSeconds,
        });
    }

    /// <summary>Hierher schickt Spotify den Browser nach der Anmeldung zurück. Wer das war, sagt das einmalige Kennwort.</summary>
    [HttpGet("callback")]
    [AllowAnonymous]
    public async Task<ActionResult> Callback([FromQuery] string? code, [FromQuery] string? state)
    {
        if (store.End(state) is not var (user, client) || !Config.SpotifyReady || world.Find(user) is not { Restricted: false } person)
        {
            return Page("Diese Anmeldung ist abgelaufen. Bitte starte sie in Skyfin noch einmal.", "This sign-in has expired. Please start it again in Skyfin.", false);
        }

        if (string.IsNullOrEmpty(code))
        {
            return Page("Die Verbindung mit Spotify wurde abgebrochen.", "Connecting to Spotify was cancelled.", false);
        }

        var cancel = HttpContext.RequestAborted;
        var (status, answer) = await TokenAsync(new() { ["grant_type"] = "authorization_code", ["code"] = code, ["redirect_uri"] = Config.SpotifyRedirect.Trim() }, client, cancel).ConfigureAwait(false);
        var refresh = Text(answer, "refresh_token");
        var token = Text(answer, "access_token");
        if (status != HttpStatusCode.OK || refresh.Length == 0 || token.Length == 0)
        {
            logger.LogWarning("Skyfin: Spotify hat die Anmeldung abgelehnt ({Status}, {Reason})", (int)status, Text(answer, "error"));
            return Page("Spotify hat die Anmeldung abgelehnt. Bitte prüfe Client ID und Client Secret in den Skyfin-Einstellungen.", "Spotify refused the sign-in. Please check the client ID and client secret in the Skyfin settings.", false);
        }

        var (found, me, _) = await SendAsync(HttpMethod.Get, "me", token, null, cancel).ConfigureAwait(false);
        if (found == HttpStatusCode.Forbidden)
        {
            return Page("Dieses Spotify-Konto ist noch nicht freigeschaltet. Der Administrator muss es im Spotify-Entwicklerportal unter „User Management“ eintragen.", "This Spotify account is not enabled yet. The administrator has to add it under “User Management” in the Spotify developer dashboard.", false);
        }

        if (found != HttpStatusCode.OK)
        {
            return Page("Spotify antwortet gerade nicht. Bitte versuche es gleich noch einmal.", "Spotify is not responding right now. Please try again in a moment.", false);
        }

        await store.Gate.WaitAsync(cancel).ConfigureAwait(false);
        try
        {
            var name = Text(Parse(me), "display_name");
            store.Add(user, new SpotifyAccount { User = Text(Parse(me), "id"), Client = client, Plays = Text(answer, "scope").Split(' ').Contains("streaming"), Refresh = refresh, Name = name.Length > 80 ? name[..80] : name, Since = DateTime.UtcNow }, token);
        }
        finally
        {
            store.Gate.Release();
        }

        return Page($"Verbunden mit dem Skyfin-Profil „{person.Name}“. Du kannst diese Seite schließen.", $"Connected to the Skyfin profile “{person.Name}”. You can close this page.", true);
    }

    /// <summary>Wechselt zu einem anderen verbundenen Konto des Nutzers.</summary>
    [HttpPost("use")]
    public async Task<ActionResult> Use([FromQuery] string? account)
    {
        await store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (!Open || !store.People.TryGetValue(Me, out var person) || person.Accounts.Find(one => one.Id == account) is not { } chosen)
            {
                return Problem("off", StatusCodes.Status404NotFound);
            }

            person.Active = chosen.Id;
            store.Save();
            return Json(new { account = chosen.Id });
        }
        finally
        {
            store.Gate.Release();
        }
    }

    /// <summary>Trennt ein Konto, ohne Angabe das aktuelle, und löscht alles, was dazu gespeichert ist.</summary>
    [HttpPost("logout")]
    public async Task<ActionResult> Logout([FromQuery] string? account)
    {
        await store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (store.People.TryGetValue(Me, out var person) && (string.IsNullOrEmpty(account) ? person.Now : person.Accounts.Find(one => one.Id == account)) is { } gone)
            {
                store.Remove(Me, gone);
            }

            return Json(new { connected = store.People.ContainsKey(Me) });
        }
        finally
        {
            store.Gate.Release();
        }
    }

    /// <summary>Kurzlebiger Zugang für das Web Playback SDK, das ihn im Browser und in der App selbst braucht.</summary>
    [HttpGet("token")]
    public async Task<ActionResult> Token()
    {
        if (!Open)
        {
            return Problem("off", StatusCodes.Status404NotFound);
        }

        var (token, problem) = await AccessAsync(Me, false, HttpContext.RequestAborted).ConfigureAwait(false);
        return token is null
            ? Problem(problem, problem == "reconnect" ? StatusCodes.Status409Conflict : StatusCodes.Status502BadGateway)
            : Json(new { token });
    }

    /// <summary>
    /// Reicht eine erlaubte Anfrage mit dem Konto des Nutzers an Spotify weiter. Nie mit 401 antworten:
    /// Das hieße für Jellyfin, dass die Anmeldung am Server ungültig ist.
    /// </summary>
    [HttpGet("api/{**path}")]
    [HttpPut("api/{**path}")]
    [HttpPost("api/{**path}")]
    public async Task<ActionResult> Relay(string path)
    {
        if (!Open || !Allowed().IsMatch(Request.Method + " " + path))
        {
            return Problem("off", StatusCodes.Status404NotFound);
        }

        var cancel = HttpContext.RequestAborted;
        string? body = null;
        if (!HttpMethods.IsGet(Request.Method))
        {
            using var reader = new StreamReader(Request.Body, Encoding.UTF8);
            body = await reader.ReadToEndAsync(cancel).ConfigureAwait(false);
        }

        var query = string.Join('&', Request.Query.Where(entry => !entry.Key.Equals("api_key", StringComparison.OrdinalIgnoreCase)).Select(entry => Uri.EscapeDataString(entry.Key.ToLowerInvariant()) + "=" + Uri.EscapeDataString(entry.Value.Count > 0 ? entry.Value[0] ?? string.Empty : string.Empty)));
        var target = path + (query.Length > 0 ? "?" + query : string.Empty);
        for (var tries = 0; tries < 2; tries++)
        {
            var (token, problem) = await AccessAsync(Me, tries > 0, cancel).ConfigureAwait(false);
            if (token is null)
            {
                return Problem(problem, problem == "reconnect" ? StatusCodes.Status409Conflict : StatusCodes.Status502BadGateway);
            }

            var (status, text, wait) = await SendAsync(new HttpMethod(Request.Method), target, token, body, cancel).ConfigureAwait(false);
            if (status == HttpStatusCode.Unauthorized)
            {
                continue;
            }

            if ((int)status is >= 200 and < 300)
            {
                // Steuerbefehle antworten leer oder mit einem Kürzel, das kein JSON ist.
                Response.Headers.CacheControl = "no-store";
                return new ContentResult { Content = Parse(text) is { } json ? json.GetRawText() : "{}", ContentType = "application/json; charset=utf-8" };
            }

            var error = Parse(text) is { ValueKind: JsonValueKind.Object } whole && whole.TryGetProperty("error", out var inner) && inner.ValueKind == JsonValueKind.Object ? inner : (JsonElement?)null;
            var reason = Text(error, "reason");
            if (wait is { } seconds)
            {
                Response.Headers.RetryAfter = ((int)seconds.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
            }

            return status switch
            {
                HttpStatusCode.TooManyRequests => Problem("limit", StatusCodes.Status429TooManyRequests),
                HttpStatusCode.NotFound => Problem(reason == "NO_ACTIVE_DEVICE" ? "device" : "missing", StatusCodes.Status404NotFound),
                HttpStatusCode.Forbidden => Problem(reason == "PREMIUM_REQUIRED" ? "premium" : "forbidden", StatusCodes.Status403Forbidden),
                HttpStatusCode.BadRequest => Problem("input", StatusCodes.Status400BadRequest),
                _ => Problem("spotify", StatusCodes.Status502BadGateway),
            };
        }

        return Problem("reconnect", StatusCodes.Status409Conflict);
    }

    /// <summary>Gültiger Zugang des Nutzers, bei Bedarf erneuert. Ohne Zugang steht im Grund, warum.</summary>
    private async Task<(string? Token, string Problem)> AccessAsync(Guid user, bool renew, CancellationToken cancel)
    {
        await store.Gate.WaitAsync(cancel).ConfigureAwait(false);
        try
        {
            if (!store.People.TryGetValue(user, out var person) || person.Now is not { } account)
            {
                return (null, "reconnect");
            }

            if (!renew && store.Access.TryGetValue(account.Id, out var known) && known.Until > DateTime.UtcNow)
            {
                return (known.Token, string.Empty);
            }

            var (status, answer) = await TokenAsync(new() { ["grant_type"] = "refresh_token", ["refresh_token"] = account.Refresh }, account.Client, cancel).ConfigureAwait(false);
            var token = Text(answer, "access_token");
            if (status == HttpStatusCode.OK && token.Length > 0)
            {
                var life = answer is { } fields && fields.TryGetProperty("expires_in", out var seconds) && seconds.TryGetInt32(out var number) ? number : 3600;
                store.Access[account.Id] = (token, DateTime.UtcNow.AddSeconds(Math.Max(60, life - 300)));
                if (Text(answer, "refresh_token") is { Length: > 0 } next && next != account.Refresh)
                {
                    account.Refresh = next;
                    store.Save();
                }

                return (token, string.Empty);
            }

            // Nur wenn Spotify den Zugang wirklich nicht mehr kennt, ist er wertlos; bei Störungen bleibt er.
            if (Text(answer, "error") == "invalid_grant")
            {
                store.Remove(user, account);
                return (null, "reconnect");
            }

            logger.LogWarning("Skyfin: Spotify-Zugang nicht erneuert ({Status}, {Reason})", (int)status, Text(answer, "error"));
            return (null, Text(answer, "error") == "invalid_client" ? "key" : "spotify");
        }
        finally
        {
            store.Gate.Release();
        }
    }

    private async Task<(HttpStatusCode Status, JsonElement? Answer)> TokenAsync(Dictionary<string, string> form, string client, CancellationToken cancel)
    {
        // Ein Konto bleibt an den Zugang gebunden, über den es verbunden wurde.
        var keys = SpotifyKey.All(Config);
        if ((client.Length > 0 ? keys.FirstOrDefault(one => one.Id == client) : keys.FirstOrDefault()) is not { } key)
        {
            return (HttpStatusCode.BadRequest, Parse("{\"error\":\"invalid_client\"}"));
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://accounts.spotify.com/api/token") { Content = new FormUrlEncodedContent(form) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(key.Id + ":" + key.Secret)));
        var (status, text, _) = await AskAsync(request, cancel).ConfigureAwait(false);
        return (status, Parse(text));
    }

    private async Task<(HttpStatusCode Status, string Text, TimeSpan? Wait)> SendAsync(HttpMethod method, string target, string token, string? body, CancellationToken cancel)
    {
        using var request = new HttpRequestMessage(method, "https://api.spotify.com/v1/" + target);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (method != HttpMethod.Get)
        {
            request.Content = new StringContent(body ?? string.Empty, Encoding.UTF8, "application/json");
        }

        return await AskAsync(request, cancel).ConfigureAwait(false);
    }

    private async Task<(HttpStatusCode Status, string Text, TimeSpan? Wait)> AskAsync(HttpRequestMessage request, CancellationToken cancel)
    {
        var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(12);
        try
        {
            using var answer = await client.SendAsync(request, cancel).ConfigureAwait(false);
            return (answer.StatusCode, await answer.Content.ReadAsStringAsync(cancel).ConfigureAwait(false), answer.Headers.RetryAfter?.Delta);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !cancel.IsCancellationRequested)
        {
            logger.LogDebug(ex, "Spotify did not answer");
            return (HttpStatusCode.BadGateway, string.Empty, null);
        }
    }

    private static JsonElement? Parse(string text)
    {
        try
        {
            using var document = JsonDocument.Parse(text);
            return document.RootElement.ValueKind == JsonValueKind.Object ? document.RootElement.Clone() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string Text(JsonElement? from, string name) =>
        from is { ValueKind: JsonValueKind.Object } whole && whole.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? string.Empty : string.Empty;

    /// <summary>Kleine Seite für den Browser, in dem die Anmeldung lief.</summary>
    private ContentResult Page(string german, string english, bool good)
    {
        var text = Request.Headers.AcceptLanguage.ToString().StartsWith("de", StringComparison.OrdinalIgnoreCase) ? german : english;
        Response.Headers.CacheControl = "no-store";
        Response.Headers["Referrer-Policy"] = "no-referrer";
        return new ContentResult
        {
            ContentType = "text/html; charset=utf-8",
            Content = "<!doctype html><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Skyfin</title>"
                + "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#15121c;color:#ece6f5;font:18px/1.5 system-ui,sans-serif}main{max-width:26em;padding:2em;text-align:center}b{display:block;font-size:3em;color:"
                + (good ? "#8b5cf6" : "#ef4444") + "}</style><main><b>" + (good ? "✓" : "!") + "</b><p>" + WebUtility.HtmlEncode(text) + "</p></main>",
        };
    }

    private ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    private ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }
}
