using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Skyfin.Profiles;
using Jellyfin.Plugin.Skyfin.Wishes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Skyfin.Online;

public sealed class MediathekItem
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("channel")]
    public string Channel { get; set; } = string.Empty;

    /// <summary>Name der Sendung, z. B. „Tatort“.</summary>
    [JsonPropertyName("topic")]
    public string Topic { get; set; } = string.Empty;

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    /// <summary>Gesendet, als Unix-Zeit.</summary>
    [JsonPropertyName("date")]
    public long Date { get; set; }

    /// <summary>Länge in Sekunden.</summary>
    [JsonPropertyName("length")]
    public long Length { get; set; }

    [JsonPropertyName("video")]
    public string Video { get; set; } = string.Empty;

    /// <summary>Kleinere Fassung, falls die große stockt oder fehlt.</summary>
    [JsonPropertyName("small")]
    public string Small { get; set; } = string.Empty;

    /// <summary>Seite beim Sender.</summary>
    [JsonPropertyName("page")]
    public string Page { get; set; } = string.Empty;
}

public sealed class MediathekEntry
{
    [JsonPropertyName("item")]
    public MediathekItem Item { get; set; } = new();

    [JsonPropertyName("saved")]
    public bool Saved { get; set; }

    [JsonPropertyName("position")]
    public long Position { get; set; }

    [JsonPropertyName("at")]
    public DateTime At { get; set; }
}

/// <summary>Meldung des Players: Stelle in Sekunden und ob das Bild gerade läuft.</summary>
public sealed record MediathekSeen(
    [property: JsonPropertyName("item")] MediathekItem? Item,
    [property: JsonPropertyName("position")] long Position,
    [property: JsonPropertyName("playing")] bool Playing);

public sealed class MediathekPerson
{
    [JsonPropertyName("entries")]
    public Dictionary<string, MediathekEntry> Entries { get; set; } = [];
}

/// <summary>Merkliste und angefangene Sendungen je Nutzer.</summary>
public sealed class MediathekStore(string path) : UserFile<MediathekPerson>(path)
{
    public const int MaxEntries = 400;
}

/// <summary>
/// Mediatheken der öffentlich-rechtlichen Sender: gesucht wird im freien Verzeichnis MediathekViewWeb,
/// gespielt wird direkt vom Sender. Skyfin lädt nichts herunter und speichert keine Videos.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/mediathek")]
[RequestSizeLimit(16 * 1024)]
public sealed class MediathekController : OnlineController
{
    private const int Page = 100;

    /// <summary>Sender, die Skyfin anbietet; ARTE nur auf Deutsch.</summary>
    private static readonly string[] Channels = ["ARD", "ZDF", "ARTE.DE", "3Sat", "ZDFneo", "ZDFinfo", "ONE", "KiKA", "ZDF-tivi", "PHOENIX", "ARD-alpha", "tagesschau24", "WDR", "NDR", "BR", "SWR", "MDR", "HR", "RBB", "SR", "Radio Bremen TV", "Funk.net", "ORF", "SRF", "DW"];

    private static readonly string[] KidsChannels = ["KiKA", "ZDF-tivi"];

    /// <summary>Dieselbe Sendung in einer besonderen Fassung; gezeigt wird nur die übliche.</summary>
    private static readonly Regex Versions = new(@"audiodeskription|gebärdensprache|hörfassung|klare sprache|originalversion|originalfassung|\(mit untertitel|\(ov\)|\(omu\)|^trailer\b|\btrailer:|vorschau", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private readonly MediathekStore _store;

    private readonly ProfileStore _profiles;

    public MediathekController(IHttpClientFactory clients, IWishWorld world, MediathekStore store, ProfileStore profiles)
        : base(clients, world)
    {
        _store = store;
        _profiles = profiles;
    }

    private static bool Enabled => Config.Mediathek;

    [HttpGet("channels")]
    public ActionResult Stations() => !Enabled ? NotFound() : Json(Child ? KidsChannels : Channels);

    /// <summary>
    /// Sendungen, neueste zuerst: nach Suchwort [q], Rubrik [kind] (new, movies, docs, crime, news, culture, kids) und Sender [channel].
    /// [offset] kommt aus „next“ der vorigen Antwort.
    /// </summary>
    [HttpGet("items")]
    public async Task<ActionResult> Items([FromQuery] string? q, [FromQuery] string? kind, [FromQuery] string? channel, [FromQuery] int offset = 0)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        var child = Child;
        var text = Cut(q, 80);
        var station = Channels.FirstOrDefault(one => string.Equals(one, channel, StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
        if (child && !KidsChannels.Contains(station))
        {
            station = string.Empty;
        }

        offset = Math.Clamp(offset, 0, 9900);
        var found = await RememberAsync($"mediathek/{child}/{station}/{kind}/{offset}/{text.ToLowerInvariant()}", TimeSpan.FromMinutes(10), () => AskAsync(text, kind, station, offset, child)).ConfigureAwait(false);
        if (found is null)
        {
            return Problem("directory", StatusCodes.Status502BadGateway);
        }

        return Json(await _store.UseAsync(Me, person => (false, new { items = found.Items.Select(item => Told(item, person)).ToList(), next = found.Next })).ConfigureAwait(false));
    }

    /// <summary>
    /// Titelbild einer Sendung. Das Verzeichnis kennt keine; die Seite beim Sender nennt aber eines für Vorschauen.
    /// Die Antwort enthält nur dessen Adresse, geladen wird es direkt vom Sender. Leer, wenn es keines gibt.
    /// </summary>
    [HttpGet("image")]
    public async Task<ActionResult> Image([FromQuery] string? page)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        return !MediathekImages.Allowed(page) ? Problem("page", StatusCodes.Status400BadRequest)
            : Json(new { image = await MediathekImages.FindAsync(page!, HttpContext.RequestAborted, enough => LoadAsync(page!, null, enough)).ConfigureAwait(false) });
    }

    /// <summary>Merkliste und Angefangenes, zuletzt Benutztes zuerst.</summary>
    [HttpGet("mine")]
    public async Task<ActionResult> Mine()
    {
        if (!Enabled)
        {
            return NotFound();
        }

        var child = Child;
        return Json(await _store.UseAsync(Me, person => (false, Own(person, child))).ConfigureAwait(false));
    }

    [HttpPost("mine")]
    public async Task<ActionResult> Save([FromBody] MediathekItem? item)
    {
        var child = Child;
        return await ChangeAsync(item, entry => entry.Saved = true, person => Json(Own(person, child))).ConfigureAwait(false);
    }

    /// <summary>Nicht mehr merken; eine angefangene Stelle bleibt.</summary>
    [HttpPost("forget")]
    public async Task<ActionResult> Forget([FromBody] MediathekItem? item)
    {
        var child = Child;
        return await ChangeAsync(item, entry => entry.Saved = false, person => Json(Own(person, child))).ConfigureAwait(false);
    }

    /// <summary>
    /// Stelle merken. Fast zu Ende gesehen zählt als fertig, dann steht die Sendung nicht mehr unter „Weiterschauen“.
    /// Die Antwort sagt, ob die Bildschirmzeit um ist; dann hört der Player auf.
    /// </summary>
    [HttpPost("progress")]
    public async Task<ActionResult> Progress([FromBody] MediathekSeen? seen)
    {
        var blocked = false;
        if (Enabled && seen is not null)
        {
            ScreenOutside.Beat(Me, seen.Playing);
            await _profiles.Gate.WaitAsync().ConfigureAwait(false);
            try
            {
                blocked = Config.Profiles is "Admins" or "All" && _profiles.All().FirstOrDefault(profile => profile.UserId == Me) is { } own && ScreenTime.Limited(own) && ScreenTime.Status(own, ScreenTime.Clock()).Blocked;
            }
            finally
            {
                _profiles.Gate.Release();
            }
        }

        return await ChangeAsync(
            seen?.Item,
            entry =>
            {
                var length = entry.Item.Length;
                var position = Math.Clamp(seen!.Position, 0, length > 0 ? length : 360_000);
                entry.Position = position < 30 || (length > 0 && position > length * 0.94) ? 0 : position;
            },
            _ => Json(new { blocked })).ConfigureAwait(false);
    }

    private static object Told(MediathekItem item, MediathekPerson person)
    {
        person.Entries.TryGetValue(item.Id, out var entry);
        return new { item, saved = entry?.Saved == true, position = entry?.Position ?? 0 };
    }

    private static object Own(MediathekPerson person, bool child)
    {
        var all = person.Entries.Values.Where(one => !child || KidsChannels.Contains(one.Item.Channel)).OrderByDescending(one => one.At).ToList();
        return new
        {
            saved = all.Where(one => one.Saved).Select(one => Told(one.Item, person)).ToList(),
            resume = all.Where(one => one.Position > 0).Take(30).Select(one => Told(one.Item, person)).ToList(),
        };
    }

    private async Task<ActionResult> ChangeAsync(MediathekItem? item, Action<MediathekEntry> change, Func<MediathekPerson, ActionResult> answer)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        if (item is null || Cut(item.Id, 101).Length is 0 or > 100 || Cut(item.Title, 1).Length == 0 || !Web(item.Video) || !Channels.Contains(item.Channel))
        {
            return Problem("item", StatusCodes.Status400BadRequest);
        }

        return await _store.UseAsync(Me, person =>
        {
            var entry = person.Entries.TryGetValue(item.Id, out var known) ? known : new MediathekEntry();
            entry.Item = new MediathekItem
            {
                Id = item.Id,
                Channel = item.Channel,
                Topic = Cut(item.Topic, 200),
                Title = Cut(item.Title, 300),
                Text = Cut(item.Text, 1500),
                Date = Math.Max(0, item.Date),
                Length = Math.Clamp(item.Length, 0, 360_000),
                Video = item.Video,
                Small = Web(item.Small) ? item.Small : string.Empty,
                Page = Web(item.Page) ? item.Page : string.Empty,
            };
            change(entry);
            entry.At = DateTime.UtcNow;
            if (entry.Saved || entry.Position > 0)
            {
                person.Entries[item.Id] = entry;
            }
            else
            {
                person.Entries.Remove(item.Id);
            }

            foreach (var old in person.Entries.OrderByDescending(one => one.Value.At).Skip(MediathekStore.MaxEntries).Select(one => one.Key).ToList())
            {
                person.Entries.Remove(old);
            }

            return (true, answer(person));
        }).ConfigureAwait(false);
    }

    private async Task<Found?> AskAsync(string text, string? kind, string station, int offset, bool child)
    {
        // Angaben zum selben Feld gelten wahlweise, zu verschiedenen Feldern gemeinsam.
        var queries = new List<object>();
        void Add(string field, params string[] words) => queries.AddRange(words.Select(word => new { fields = new[] { field }, query = word }));
        int? shortest = null;
        if (text.Length > 0)
        {
            queries.Add(new { fields = new[] { "title", "topic" }, query = text });
        }
        else
        {
            switch (kind)
            {
                case "movies":
                    Add("topic", "film", "filme", "spielfilm", "fernsehfilm", "kino");
                    shortest = 4200;
                    break;
                case "docs":
                    Add("topic", "doku", "dokumentation", "dokumentationen", "reportage", "reportagen", "terra", "dokumentarfilm");
                    shortest = 1200;
                    break;
                case "crime":
                    Add("topic", "tatort", "polizeiruf", "krimi", "soko");
                    shortest = 2400;
                    break;
                case "news":
                    Add("topic", "tagesschau", "tagesthemen", "heute", "nachrichten", "zib");
                    shortest = 240;
                    break;
                case "culture" when station.Length == 0:
                    Add("channel", "ARTE.DE", "3Sat");
                    shortest = 1500;
                    break;
                case "kids" when station.Length == 0 && !child:
                    Add("channel", KidsChannels);
                    break;
                default:
                    shortest = 600;
                    break;
            }
        }

        if (station.Length > 0)
        {
            Add("channel", station);
        }
        else if (child)
        {
            Add("channel", KidsChannels);
        }

        var body = new Dictionary<string, object> { ["queries"] = queries, ["sortBy"] = "timestamp", ["sortOrder"] = "desc", ["future"] = false, ["offset"] = offset, ["size"] = Page };
        if (shortest is { } seconds && !child)
        {
            body["duration_min"] = seconds;
        }

        using var answer = await LoadJsonAsync("https://mediathekviewweb.de/api/query", JsonSerializer.Serialize(body)).ConfigureAwait(false);
        if (answer is null || !answer.RootElement.TryGetProperty("result", out var result) || result.ValueKind != JsonValueKind.Object || !result.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var items = list.EnumerateArray().Select(Read).Where(item => item is not null).Select(item => item!)
            .Where(item => Channels.Contains(item.Channel) && (!child || KidsChannels.Contains(item.Channel)) && !Versions.IsMatch(item.Title) && seen.Add(item.Topic + "|" + item.Title)).ToList();
        return new Found(items, list.GetArrayLength() == Page && offset + Page <= 9900 ? offset + Page : 0);
    }

    /// <summary>
    /// Kurz vor der Ausstrahlung verweist ARTE bei manchen Filmen nur auf einen Hinweisclip. Zu erkennen an der
    /// Programmnummer: Seite und Video tragen sonst dieselbe.
    /// </summary>
    private static bool Teaser(string video, string page)
    {
        var number = Regex.Match(page, @"arte\.tv/[a-z]{2}/videos/(\d{6})-", RegexOptions.CultureInvariant);
        return number.Success && video.Contains(".m3u8", StringComparison.OrdinalIgnoreCase) && !video.Contains("/" + number.Groups[1].Value + "-", StringComparison.Ordinal);
    }

    private static MediathekItem? Read(JsonElement one)
    {
        var high = Text(one, "url_video_hd");
        var usual = Text(one, "url_video");
        var video = Web(high) ? high : usual;
        var channel = Channels.FirstOrDefault(name => string.Equals(name, Text(one, "channel"), StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
        return !Web(video) || Teaser(video, Text(one, "url_website")) || Text(one, "title").Length == 0 || Text(one, "id").Length is 0 or > 100 ? null : new MediathekItem
        {
            Id = Text(one, "id"),
            Channel = channel,
            Topic = Cut(Text(one, "topic"), 200),
            Title = Cut(Text(one, "title"), 300),
            Text = Cut(Text(one, "description"), 1500),
            Date = Number(one, "timestamp"),
            Length = Number(one, "duration"),
            Video = video,
            Small = Web(usual) && usual != video ? usual : string.Empty,
            Page = Web(Text(one, "url_website")) ? Text(one, "url_website") : string.Empty,
        };
    }

    private sealed record Found(List<MediathekItem> Items, int Next);
}
