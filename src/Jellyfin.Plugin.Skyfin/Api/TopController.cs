using System.Security.Claims;
using System.Text.Json;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>„Top 10“: was auf diesem Server zuletzt am meisten gesehen wurde. Wer etwas gesehen hat, verlässt den Server nie.</summary>
[ApiController]
[Authorize]
[Route("Skyfin/top")]
public class TopController : ControllerBase
{
    /// <summary>So viele zuletzt gesehene Titel je Nutzer zählen höchstens.</summary>
    private const int PerUser = 400;

    private static readonly SemaphoreSlim Gate = new(1, 1);

    private static (DateTime Until, int Days, Guid[] Movies, Guid[] Series) _cache;

    private readonly IUserManager _users;

    private readonly ILibraryManager _library;

    private readonly IUserDataManager _data;

    public TopController(IUserManager users, ILibraryManager library, IUserDataManager data)
    {
        _users = users;
        _library = library;
        _data = data;
    }

    [HttpGet]
    public async Task<ActionResult> Get()
    {
        var config = Plugin.Instance?.Configuration;
        if (config is null || !Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) || _users.GetUserById(id) is not { } me)
        {
            return NotFound();
        }

        var days = Math.Clamp(config.TopDays is 0 ? 30 : config.TopDays, 1, 365);
        await Gate.WaitAsync(HttpContext.RequestAborted).ConfigureAwait(false);
        try
        {
            if (_cache.Until < DateTime.UtcNow || _cache.Days != days)
            {
                var (movies, series) = Count(days);
                _cache = (DateTime.UtcNow.AddMinutes(20), days, movies, series);
            }
        }
        finally
        {
            Gate.Release();
        }

        // Jeder bekommt nur Titel, die er in seiner Bibliothek auch sehen darf (Freigaben, Jugendschutz).
        IEnumerable<string> Visible(Guid[] ids) => ids
            .Where(item => _library.GetItemById(item)?.IsVisibleStandalone(me) == true)
            .Take(40)
            .Select(item => item.ToString("N"));
        Response.Headers.CacheControl = "no-store";
        return Content(JsonSerializer.Serialize(new { movies = Visible(_cache.Movies), series = Visible(_cache.Series) }), "application/json; charset=utf-8");
    }

    /// <summary>
    /// Filme: wie viele Nutzer ihn gesehen haben. Serien: Nutzer zählen fünffach, dazu kommen je Nutzer bis zu zehn Folgen,
    /// damit ein einzelner Serienmarathon nicht alles andere verdrängt. Bei Gleichstand gewinnt, was zuletzt lief.
    /// </summary>
    private (Guid[] Movies, Guid[] Series) Count(int days)
    {
        var since = DateTime.UtcNow.AddDays(-days);
        var movies = new Dictionary<Guid, (int Score, DateTime Last)>();
        var series = new Dictionary<Guid, (int Score, DateTime Last)>();

        static void Add(Dictionary<Guid, (int Score, DateTime Last)> into, Guid id, int score, DateTime last)
        {
            var old = into.GetValueOrDefault(id);
            into[id] = (old.Score + score, last > old.Last ? last : old.Last);
        }

        foreach (var user in _users.GetUsers())
        {
            var played = _library.GetItemList(new InternalItemsQuery(user)
            {
                IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Episode],
                IsPlayed = true,
                Recursive = true,
                OrderBy = [(ItemSortBy.DatePlayed, SortOrder.Descending)],
                Limit = PerUser
            });
            var episodes = new Dictionary<Guid, (int Count, DateTime Last)>();
            foreach (var item in played)
            {
                if (_data.GetUserData(user, item)?.LastPlayedDate is not { } last || last < since)
                {
                    continue;
                }

                if (item is Episode episode)
                {
                    var old = episodes.GetValueOrDefault(episode.SeriesId);
                    episodes[episode.SeriesId] = (old.Count + 1, last > old.Last ? last : old.Last);
                }
                else
                {
                    Add(movies, item.Id, 1, last);
                }
            }

            foreach (var (id, seen) in episodes.Where(e => e.Key != Guid.Empty))
            {
                Add(series, id, 5 + Math.Min(10, seen.Count), seen.Last);
            }
        }

        static Guid[] Rank(Dictionary<Guid, (int Score, DateTime Last)> from) =>
            from.OrderByDescending(e => e.Value.Score).ThenByDescending(e => e.Value.Last).Select(e => e.Key).ToArray();
        return (Rank(movies), Rank(series));
    }
}
