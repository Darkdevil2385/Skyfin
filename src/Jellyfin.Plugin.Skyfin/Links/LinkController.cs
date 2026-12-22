using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Links;

/// <summary>
/// Anmelden am Fernseher per QR-Code: Der Fernseher holt einen Code, das Handy öffnet damit die Anmeldeseite, der Server prüft
/// Name und Passwort und gibt die Anmeldung nur an den Fernseher, der den Code geholt hat. Alles ohne Anmeldung erreichbar,
/// denn darum geht es ja gerade; mehr als Jellyfins eigene Anmeldeseite gibt es nicht preis.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("Skyfin/tv")]
[RequestSizeLimit(4 * 1024)]
public class LinkController(LinkStore links, ILinkAccounts accounts, ILogger<LinkController> logger) : ControllerBase
{
    public sealed record OpenRequest(
        [property: JsonPropertyName("app")] string? App,
        [property: JsonPropertyName("version")] string? Version,
        [property: JsonPropertyName("deviceId")] string? DeviceId,
        [property: JsonPropertyName("device")] string? Device,
        [property: JsonPropertyName("title")] string? Title);

    public sealed record CodeRequest([property: JsonPropertyName("code")] string? Code);

    public sealed record SecretRequest([property: JsonPropertyName("secret")] string? Secret);

    public sealed record SignInRequest(
        [property: JsonPropertyName("code")] string? Code,
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("password")] string? Password);

    private string Address => HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;

    [HttpGet]
    public ActionResult Page() => Asset("tv.html", "text/html; charset=utf-8");

    [HttpGet("tv.js")]
    public ActionResult Script() => Asset("tv.js", "application/javascript; charset=utf-8");

    [HttpGet("tv.css")]
    public ActionResult Style() => Asset("tv.css", "text/css; charset=utf-8");

    [HttpGet("qr.js")]
    public ActionResult QrCode() => Asset("qr.js", "application/javascript; charset=utf-8");

    /// <summary>Fernseher: einen Code holen.</summary>
    [HttpPost("open")]
    public ActionResult Open([FromBody] OpenRequest request)
    {
        if (Clean(request.DeviceId, 256) is not { } id)
        {
            return Problem("input", StatusCodes.Status400BadRequest);
        }

        var name = Clean(request.Device, 64) ?? "TV";
        var link = links.Open(new LinkDevice(Clean(request.App, 64) ?? "Skyfin", Clean(request.Version, 32) ?? "1", id, name, Clean(request.Title, 40) ?? name, Address));
        return link is null
            ? Problem("busy", StatusCodes.Status429TooManyRequests)
            : Json(new { code = link.Code, secret = link.Secret, seconds = (int)LinkStore.Lifetime.TotalSeconds });
    }

    /// <summary>Fernseher: Hat sich jemand angemeldet?</summary>
    [HttpPost("poll")]
    public ActionResult Poll([FromBody] SecretRequest request)
    {
        var (state, signIn) = links.Collect(request.Secret);
        return Json(new { state, token = signIn?.Token, userId = signIn?.UserId });
    }

    /// <summary>Handy: Welches Gerät wird hier angemeldet?</summary>
    [HttpPost("look")]
    public ActionResult Look([FromBody] CodeRequest request) =>
        links.Look(request.Code) is { } link ? Json(new { device = link.Device.Title, server = accounts.ServerName }) : Problem("code", StatusCodes.Status404NotFound);

    /// <summary>Handy: Name und Passwort prüfen lassen. Die Anmeldung selbst bekommt nur der Fernseher.</summary>
    [HttpPost("login")]
    public async Task<ActionResult> SignIn([FromBody] SignInRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 256 || request.Password is null or { Length: > 1024 })
        {
            return Problem("input", StatusCodes.Status400BadRequest);
        }

        if (links.Begin(request.Code) is not { } link)
        {
            return Problem("code", StatusCodes.Status404NotFound);
        }

        LinkSignIn? signIn = null;
        var result = LinkResult.Refused;
        var counts = false;
        try
        {
            (result, signIn) = await accounts.SignInAsync(request.Name.Trim(), request.Password, link.Device, Address).ConfigureAwait(false);
            counts = true;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            logger.LogError(ex, "Skyfin: Anmeldung für den Fernseher fehlgeschlagen");
            return Problem("server", StatusCodes.Status500InternalServerError);
        }
        finally
        {
            var left = links.End(link, signIn, counts);
            if (signIn is null && counts)
            {
                HttpContext.Items["left"] = left;
            }
        }

        return signIn is not null
            ? Json(new { done = true })
            : Json(new { reason = result == LinkResult.Refused ? "refused" : "wrong", left = HttpContext.Items["left"] }, StatusCodes.Status403Forbidden);
    }

    private static string? Clean(string? text, int max)
    {
        var clean = new string((text ?? string.Empty).Where(c => !char.IsControl(c)).Take(max).ToArray()).Trim();
        return clean.Length == 0 ? null : clean;
    }

    private ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    private ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }

    private ActionResult Asset(string name, string contentType)
    {
        if (typeof(LinkController).Assembly.GetManifestResourceStream($"Jellyfin.Plugin.Skyfin.Web.{name}") is not { } stream)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-cache";
        Response.Headers["Referrer-Policy"] = "no-referrer";
        Response.Headers["X-Robots-Tag"] = "noindex";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.ContentSecurityPolicy = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
        return File(stream, contentType);
    }
}
