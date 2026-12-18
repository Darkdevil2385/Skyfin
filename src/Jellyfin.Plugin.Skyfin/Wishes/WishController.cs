using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Wishes;

/// <summary>
/// Filmwünsche: Nutzer wünschen sich Titel von TMDb, Administratoren antworten mit „kommt“ oder „abgelehnt“.
/// Jeder sieht nur seine eigenen Wünsche, Administratoren alle. Ob ein Titel da ist, weiß die Bibliothek.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/wishes")]
[RequestSizeLimit(8 * 1024)]
public class WishController : ControllerBase
{
    /// <summary>So lange bleibt ein erfüllter Wunsch noch in der Liste.</summary>
    private static readonly TimeSpan KeepFulfilled = TimeSpan.FromDays(30);

    private readonly WishStore _store;

    private readonly IWishWorld _world;

    private readonly ILogger<WishController> _logger;

    public WishController(WishStore store, IWishWorld world, ILogger<WishController> logger)
    {
        _store = store;
        _world = world;
        _logger = logger;
    }

    public sealed record WishRequest(
        [property: JsonPropertyName("media")] string? Media,
        [property: JsonPropertyName("tmdb")] long Tmdb,
        [property: JsonPropertyName("lang")] string? Lang);

    public sealed record StatusRequest([property: JsonPropertyName("status")] string? Status);

    private Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    [HttpGet]
    public Task<ActionResult> List() => Run(me => Task.FromResult<ActionResult>(Json(Describe(me))));

    [HttpGet("search")]
    public async Task<ActionResult> Search([FromQuery] string? q, [FromQuery] string? lang)
    {
        if (!_world.Enabled)
        {
            return NotFound();
        }

        if (_world.Find(Me) is not { Restricted: false })
        {
            return Problem("user", StatusCodes.Status403Forbidden);
        }

        var text = (q ?? string.Empty).Trim();
        if (text.Length is < 2 or > 100)
        {
            return Json(Array.Empty<object>());
        }

        IReadOnlyList<WishTitle>? found;
        try
        {
            // Bewusst ohne Schloss: Eine langsame Antwort von TMDb soll niemanden sonst aufhalten.
            found = await _world.SearchAsync(text, Language(lang), HttpContext.RequestAborted).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or OperationCanceledException)
        {
            found = null;
        }

        return found is null
            ? Problem("tmdb", StatusCodes.Status502BadGateway)
            : await Run(_ => Task.FromResult<ActionResult>(Json(found.Take(20).Select(title =>
            {
                var look = _world.Look(title.Media, title.Tmdb, Me);
                return new
                {
                    id = title.Id, media = title.Media, tmdb = title.Tmdb, title = title.Title, year = title.Year, poster = title.Poster, overview = title.Overview,
                    there = look.There, item = look.ItemId?.ToString("N"),
                    mine = _store.All.Any(w => w.Id == title.Id && w.Users.Any(u => u.UserId == Me))
                };
            })))).ConfigureAwait(false);
    }

    [HttpPost]
    public async Task<ActionResult> Create([FromBody] WishRequest request)
    {
        if (!_world.Enabled)
        {
            return NotFound();
        }

        if (request.Media is not ("movie" or "tv") || request.Tmdb <= 0)
        {
            return Problem("input", StatusCodes.Status400BadRequest);
        }

        if (_world.Find(Me) is not { Restricted: false })
        {
            return Problem("user", StatusCodes.Status403Forbidden);
        }

        WishTitle? title;
        try
        {
            // Titel und Bild kommen von TMDb, nicht vom Browser: So steht in der Liste nur, was es wirklich gibt.
            title = await _world.TitleAsync(request.Media, request.Tmdb, Language(request.Lang), HttpContext.RequestAborted).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or OperationCanceledException)
        {
            title = null;
        }

        if (title is null)
        {
            return Problem("tmdb", StatusCodes.Status502BadGateway);
        }

        return await Run(me =>
        {
            if (_world.Look(title.Media, title.Tmdb, Me).There)
            {
                return Task.FromResult<ActionResult>(Problem("there", StatusCodes.Status409Conflict));
            }

            var wish = _store.All.FirstOrDefault(w => w.Id == title.Id);
            if (wish?.Users.Any(u => u.UserId == Me) != true)
            {
                if (_store.All.Count(w => w.Status == WishStore.Open && w.Users.Any(u => u.UserId == Me)) >= WishStore.MaxOpen)
                {
                    return Task.FromResult<ActionResult>(Problem("full", StatusCodes.Status409Conflict));
                }

                if (wish is null)
                {
                    wish = new Wish { Id = title.Id, Title = title };
                    _store.All.Add(wish);
                }

                wish.Users.Add(new Wisher { UserId = Me, At = DateTime.UtcNow, Seen = wish.Status });
                _store.Save();
            }

            return Task.FromResult<ActionResult>(Json(Describe(me)));
        }).ConfigureAwait(false);
    }

    /// <summary>Antwort eines Administrators.</summary>
    [HttpPost("{id}")]
    public Task<ActionResult> Answer([FromRoute] string id, [FromBody] StatusRequest request) => Run(me =>
    {
        if (!me.Admin)
        {
            return Task.FromResult<ActionResult>(Problem("admin", StatusCodes.Status403Forbidden));
        }

        if (request.Status is not (WishStore.Open or WishStore.Coming or WishStore.Rejected))
        {
            return Task.FromResult<ActionResult>(Problem("input", StatusCodes.Status400BadRequest));
        }

        if (_store.All.FirstOrDefault(w => w.Id == id) is not { } wish)
        {
            return Task.FromResult<ActionResult>(NotFound());
        }

        wish.Status = request.Status;
        // Über die eigene Antwort muss sich niemand selbst benachrichtigen.
        foreach (var own in wish.Users.Where(u => u.UserId == Me))
        {
            own.Seen = wish.Status;
        }

        _store.Save();
        return Task.FromResult<ActionResult>(Json(Describe(me)));
    });

    /// <summary>Eigenen Wunsch zurücknehmen. Administratoren löschen mit all=true den ganzen Wunsch.</summary>
    [HttpDelete("{id}")]
    public Task<ActionResult> Remove([FromRoute] string id, [FromQuery] bool all) => Run(me =>
    {
        if (all && !me.Admin)
        {
            return Task.FromResult<ActionResult>(Problem("admin", StatusCodes.Status403Forbidden));
        }

        if (_store.All.FirstOrDefault(w => w.Id == id) is { } wish)
        {
            wish.Users.RemoveAll(u => all || u.UserId == Me);
            if (wish.Users.Count == 0)
            {
                _store.All.Remove(wish);
            }

            _store.Save();
        }

        return Task.FromResult<ActionResult>(Json(Describe(me)));
    });

    /// <summary>Die Neuigkeiten zu den eigenen Wünschen sind gesehen.</summary>
    [HttpPost("seen")]
    public Task<ActionResult> Seen() => Run(_ =>
    {
        var changed = false;
        foreach (var wish in _store.All)
        {
            foreach (var own in wish.Users.Where(u => u.UserId == Me && u.Seen != State(wish)))
            {
                own.Seen = State(wish);
                changed = true;
            }
        }

        if (changed)
        {
            _store.Save();
        }

        return Task.FromResult<ActionResult>(NoContent());
    });

    private async Task<ActionResult> Run(Func<WishUser, Task<ActionResult>> work)
    {
        if (!_world.Enabled)
        {
            return NotFound();
        }

        if (_world.Find(Me) is not { Restricted: false } me)
        {
            return Problem("user", StatusCodes.Status403Forbidden);
        }

        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            return await work(me).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "Skyfin: Wünsche konnten nicht gespeichert werden");
            return Problem("server", StatusCodes.Status500InternalServerError);
        }
        finally
        {
            _store.Gate.Release();
        }
    }

    private static string State(Wish wish) => wish.ThereSince is null ? wish.Status : WishStore.There;

    private object Describe(WishUser me)
    {
        var visible = _store.All.Where(w => me.Admin || w.Users.Any(u => u.UserId == Me)).ToList();
        var items = new Dictionary<string, Guid?>();
        var changed = false;
        foreach (var wish in visible)
        {
            var (there, item) = _world.Look(wish.Title.Media, wish.Title.Tmdb, Me);
            items[wish.Id] = item;
            if (there != wish.ThereSince is not null)
            {
                wish.ThereSince = there ? DateTime.UtcNow : null;
                changed = true;
            }
            else if (wish.ThereSince < DateTime.UtcNow - KeepFulfilled)
            {
                _store.All.Remove(wish);
                changed = true;
            }
        }

        if (changed)
        {
            _store.Save();
        }

        var list = visible.Where(_store.All.Contains).Select(wish =>
        {
            var own = wish.Users.FirstOrDefault(u => u.UserId == Me);
            return new
            {
                id = wish.Id, media = wish.Title.Media, tmdb = wish.Title.Tmdb, title = wish.Title.Title, year = wish.Title.Year, poster = wish.Title.Poster, overview = wish.Title.Overview,
                status = State(wish),
                item = items[wish.Id]?.ToString("N"),
                at = wish.Users.Min(u => u.At),
                mine = own is not null,
                news = own is not null && own.Seen != State(wish),
                count = me.Admin ? wish.Users.Count : 0,
                names = me.Admin ? wish.Users.Select(u => _world.Find(u.UserId)?.Name).OfType<string>() : []
            };
        }).OrderByDescending(w => w.at).ToList();
        return new { admin = me.Admin, open = me.Admin ? list.Count(w => w.status == WishStore.Open) : 0, news = list.Count(w => w.news), wishes = list };
    }

    private static string Language(string? lang) =>
        lang is { Length: >= 2 } && lang.Take(2).All(char.IsAsciiLetter) ? lang[..2].ToLowerInvariant() : "de";

    private ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    private ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }
}
