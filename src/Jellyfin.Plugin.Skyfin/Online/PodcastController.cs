using System.Text.Json;
using System.Text.Json.Serialization;
using Jellyfin.Plugin.Skyfin.Wishes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Skyfin.Online;

/// <summary>
/// Podcasts im Bereich „Musik“: gesucht wird im freien Verzeichnis von Apple, die Folgen stehen im Feed des Podcasts.
/// Gespielt wird direkt vom Anbieter. Abos und Hörstellen gehören dem Nutzer und bleiben auf dem Server.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/podcasts")]
[RequestSizeLimit(32 * 1024)]
public sealed class PodcastController : OnlineController
{
    /// <summary>„Kinder und Familie“ im Verzeichnis.</summary>
    private const string Kids = "1305";

    private readonly PodcastStore _store;

    public PodcastController(IHttpClientFactory clients, IWishWorld world, PodcastStore store)
        : base(clients, world) => _store = store;

    private static bool Enabled => Config.Music && Config.Podcasts;

    /// <summary>Podcasts zu einem Suchwort [q], sonst die beliebtesten, auf Wunsch aus einem Bereich [genre].</summary>
    [HttpGet("shows")]
    public async Task<ActionResult> Shows([FromQuery] string? q, [FromQuery] string? genre, [FromQuery] string? country)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        var child = Child;
        var land = Land(country);
        var text = Cut(q, 80);
        var part = child ? Kids : genre is { Length: 4 } && genre.All(char.IsAsciiDigit) ? genre : string.Empty;
        var list = await RememberAsync($"podcast/{land}/{part}/{child}/{text.ToLowerInvariant()}", TimeSpan.FromHours(2), () => text.Length > 0 ? SearchAsync(text, land, child) : TopAsync(land, part)).ConfigureAwait(false);
        return list is null ? Problem("directory", StatusCodes.Status502BadGateway) : Json(list);
    }

    /// <summary>Ein Podcast mit seinen Folgen und den eigenen Hörstellen.</summary>
    [HttpGet("shows/{id}")]
    public async Task<ActionResult> Show(string id)
    {
        if (!Enabled || !Valid(id))
        {
            return NotFound();
        }

        var found = await FindAsync(id).ConfigureAwait(false);
        if (found is null)
        {
            return Problem("feed", StatusCodes.Status502BadGateway);
        }

        if (Child && !found.ForKids)
        {
            return Problem("kids", StatusCodes.Status403Forbidden);
        }

        return Json(await _store.UseAsync(Me, person => (false, new
        {
            show = found.Show,
            text = found.Text,
            subscribed = person.Shows.Any(one => one.Id == id),
            episodes = found.Episodes.Select(episode => Told(found.Show, episode, person)).ToList(),
        })).ConfigureAwait(false));
    }

    /// <summary>Abos und angefangene Folgen, zuletzt gehörte zuerst.</summary>
    [HttpGet("mine")]
    public async Task<ActionResult> Mine() => !Enabled ? NotFound() : Json(await _store.UseAsync(Me, person => (false, Own(person))).ConfigureAwait(false));

    /// <summary>Die neuesten Folgen aller Abos.</summary>
    [HttpGet("new")]
    public async Task<ActionResult> New()
    {
        if (!Enabled)
        {
            return NotFound();
        }

        var shows = await _store.UseAsync(Me, person => (false, person.Shows.Take(60).Select(one => one.Id).ToList())).ConfigureAwait(false);
        var child = Child;
        using var gate = new SemaphoreSlim(6);
        var all = await Task.WhenAll(shows.Select(async id =>
        {
            await gate.WaitAsync().ConfigureAwait(false);
            try
            {
                return await FindAsync(id).ConfigureAwait(false);
            }
            finally
            {
                gate.Release();
            }
        })).ConfigureAwait(false);
        var fresh = all.Where(one => one is not null && (!child || one.ForKids)).SelectMany(one => one!.Episodes.Take(5).Select(episode => (one.Show, Episode: episode)))
            .OrderByDescending(one => one.Episode.Date, StringComparer.Ordinal).Take(60).ToList();
        return Json(await _store.UseAsync(Me, person => (false, fresh.Select(one => Told(one.Show, one.Episode, person)).ToList())).ConfigureAwait(false));
    }

    [HttpPost("mine")]
    public async Task<ActionResult> Subscribe([FromBody] PodcastShow? show)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        if (Tidy(show) is not { } keep)
        {
            return Problem("show", StatusCodes.Status400BadRequest);
        }

        return await _store.UseAsync<ActionResult>(Me, person =>
        {
            person.Shows.RemoveAll(one => one.Id == keep.Id);
            if (person.Shows.Count >= PodcastStore.MaxShows)
            {
                return (false, Problem("full", StatusCodes.Status409Conflict));
            }

            person.Shows.Insert(0, keep);
            return (true, Json(Own(person)));
        }).ConfigureAwait(false);
    }

    [HttpDelete("mine/{id}")]
    public async Task<ActionResult> Unsubscribe(string id) =>
        !Enabled ? NotFound() : Json(await _store.UseAsync(Me, person => (person.Shows.RemoveAll(one => one.Id == id) > 0, Own(person))).ConfigureAwait(false));

    /// <summary>Hörstelle merken. Bis auf den Abspann gehört gilt als fertig.</summary>
    [HttpPost("progress")]
    public async Task<ActionResult> Progress([FromBody] PodcastHeard? heard)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        if (heard?.Episode is not { Id.Length: 24 } episode || !episode.Id.All(char.IsAsciiHexDigitLower) || !Web(episode.Url) || Tidy(heard.Show) is not { } show)
        {
            return Problem("episode", StatusCodes.Status400BadRequest);
        }

        var length = Math.Clamp(episode.Length, 0, 360_000);
        var position = Math.Clamp(heard.Position, 0, length > 0 ? length : 360_000);
        var keep = new PodcastHeard
        {
            Show = show,
            Episode = new PodcastEpisode { Id = episode.Id, Title = Cut(episode.Title, 310), Text = Cut(episode.Text, 1510), Date = Cut(episode.Date, 30), Length = length, Url = episode.Url, Image = Web(episode.Image) ? episode.Image : string.Empty },
            Done = heard.Done || (length > 120 && position > length - Math.Min(60, length / 20)),
            Position = position,
            At = DateTime.UtcNow,
        };
        return await _store.UseAsync<ActionResult>(Me, person =>
        {
            // Wer nur kurz hineinhört oder an den Anfang zurückgeht, hat nichts angefangen.
            if (!keep.Done && keep.Position < 10)
            {
                return (person.Heard.Remove(keep.Episode.Id), NoContent());
            }

            if (keep.Done)
            {
                keep.Position = 0;
            }

            person.Heard[keep.Episode.Id] = keep;
            foreach (var old in person.Heard.OrderByDescending(one => one.Value.At).Skip(PodcastStore.MaxHeard).Select(one => one.Key).ToList())
            {
                person.Heard.Remove(old);
            }

            return (true, NoContent());
        }).ConfigureAwait(false);
    }

    private static object Own(PodcastPerson person) => new
    {
        shows = person.Shows.ToList(),
        resume = person.Heard.Values.Where(one => !one.Done && one.Position > 0).OrderByDescending(one => one.At).Take(30).Select(one => Told(one.Show, one.Episode, person)).ToList(),
    };

    private static object Told(PodcastShow show, PodcastEpisode episode, PodcastPerson person)
    {
        person.Heard.TryGetValue(episode.Id, out var heard);
        return new { show, episode, position = heard?.Position ?? 0, done = heard?.Done == true };
    }

    private static bool Valid(string? id) => id is { Length: > 0 and <= 14 } && id.All(char.IsAsciiDigit);

    private static PodcastShow? Tidy(PodcastShow? show) => show is null || !Valid(show.Id) || Cut(show.Name, 1).Length == 0 ? null
        : new PodcastShow { Id = show.Id, Name = Cut(show.Name, 200), Author = Cut(show.Author, 200), Image = Web(show.Image) ? show.Image : string.Empty };

    private static string Land(string? country) =>
        country is { Length: 2 } && country.All(char.IsAsciiLetter) ? country.ToLowerInvariant() : Config.RadioCountry is { Length: 2 } usual && usual.All(char.IsAsciiLetter) ? usual.ToLowerInvariant() : "de";

    private async Task<List<PodcastShow>?> SearchAsync(string text, string land, bool child)
    {
        using var answer = await LoadJsonAsync($"https://itunes.apple.com/search?media=podcast&entity=podcast&limit=60&country={land}&term={Uri.EscapeDataString(text)}{(child ? "&explicit=No&genreId=" + Kids : string.Empty)}").ConfigureAwait(false);
        if (answer is null || !answer.RootElement.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        return list.EnumerateArray().Where(one => Web(Text(one, "feedUrl")) && (!child || ForKids(one))).Select(Read).Where(one => Valid(one.Id) && one.Name.Length > 0).DistinctBy(one => one.Id).ToList();
    }

    private async Task<List<PodcastShow>?> TopAsync(string land, string genre)
    {
        using var answer = await LoadJsonAsync($"https://itunes.apple.com/{land}/rss/toppodcasts/limit=60{(genre.Length > 0 ? "/genre=" + genre : string.Empty)}/json").ConfigureAwait(false);
        if (answer is null || !answer.RootElement.TryGetProperty("feed", out var feed))
        {
            return null;
        }

        if (!feed.TryGetProperty("entry", out var entries))
        {
            return [];
        }

        static string Label(JsonElement entry, string name) => entry.TryGetProperty(name, out var value) ? Text(value, "label") : string.Empty;
        var result = new List<PodcastShow>();
        // Bei nur einem Eintrag steht er ohne Liste da.
        foreach (var entry in entries.ValueKind == JsonValueKind.Array ? entries.EnumerateArray().ToList() : [entries])
        {
            var id = entry.TryGetProperty("id", out var number) && number.TryGetProperty("attributes", out var inside) ? Text(inside, "im:id") : string.Empty;
            var image = entry.TryGetProperty("im:image", out var images) && images.ValueKind == JsonValueKind.Array && images.GetArrayLength() > 0 ? Text(images[images.GetArrayLength() - 1], "label") : string.Empty;
            if (Valid(id) && Label(entry, "im:name").Length > 0)
            {
                result.Add(new PodcastShow { Id = id, Name = Label(entry, "im:name"), Author = Label(entry, "im:artist"), Image = Big(image) });
            }
        }

        return result;
    }

    private Task<Found?> FindAsync(string id) => RememberAsync($"podcast-show/{id}", TimeSpan.FromMinutes(30), async () =>
    {
        using var answer = await LoadJsonAsync("https://itunes.apple.com/lookup?entity=podcast&id=" + id).ConfigureAwait(false);
        if (answer is null || !answer.RootElement.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array || list.GetArrayLength() == 0)
        {
            return null;
        }

        var one = list[0];
        var feed = Text(one, "feedUrl");
        if (!Web(feed) || await LoadAsync(feed).ConfigureAwait(false) is not { } data || PodcastFeed.Read(data) is not { } read)
        {
            return null;
        }

        return new Found(Read(one), read.Text, read.Episodes, ForKids(one));
    });

    private static bool ForKids(JsonElement one) => Text(one, "contentAdvisoryRating") != "Explicit" && one.TryGetProperty("genreIds", out var genres) && genres.ValueKind == JsonValueKind.Array
        && genres.EnumerateArray().Any(genre => genre.ValueKind == JsonValueKind.String && genre.GetString() == Kids);

    private static PodcastShow Read(JsonElement one) => new()
    {
        Id = Number(one, "collectionId").ToString(System.Globalization.CultureInfo.InvariantCulture),
        Name = Text(one, "collectionName"),
        Author = Text(one, "artistName"),
        Image = Big(Text(one, "artworkUrl600")),
    };

    /// <summary>Apple liefert dasselbe Bild in jeder Größe; sie steht im letzten Teil der Adresse.</summary>
    private static string Big(string image)
    {
        var cut = image.LastIndexOf('/');
        return cut > 0 && image.Contains("mzstatic.com/", StringComparison.Ordinal) ? image[..cut] + "/400x400bb.jpg" : Web(image) ? image : string.Empty;
    }

    private sealed record Found(PodcastShow Show, string Text, List<PodcastEpisode> Episodes, bool ForKids);
}
