using System.Collections.Concurrent;
using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Skyfin.Configuration;
using Jellyfin.Plugin.Skyfin.Injection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Radio;

/// <summary>
/// Radio im Bereich „Musik“: Sender aus dem freien Verzeichnis radio-browser.info, Lieblingssender je Nutzer.
/// Der Server fragt das Verzeichnis, damit Web und App dieselben Antworten bekommen und nur er die Adresse kennen muss.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/radio")]
[RequestSizeLimit(16 * 1024)]
public class RadioController : ControllerBase
{
    /// <summary>Spiegel des Verzeichnisses; fällt einer aus, kommt der nächste dran.</summary>
    private static readonly string[] Mirrors = ["de1.api.radio-browser.info", "de2.api.radio-browser.info", "fi1.api.radio-browser.info", "all.api.radio-browser.info"];

    private static int _mirror;

    /// <summary>Länder mit Sendern; ändert sich kaum, darum einen Tag lang gemerkt.</summary>
    private static (DateTime Until, List<object> List)? _countries;

    /// <summary>Gefundene Liedtexte (leer: es gibt keinen), damit derselbe Titel nicht jedes Mal nachgefragt wird.</summary>
    private static readonly ConcurrentDictionary<string, string> Lyrics = new();

    private readonly IHttpClientFactory _clients;

    private readonly RadioStore _store;

    private readonly ILogger<RadioController> _logger;

    public RadioController(IHttpClientFactory clients, RadioStore store, ILogger<RadioController> logger)
    {
        _clients = clients;
        _store = store;
        _logger = logger;
    }

    private static bool Enabled => (Plugin.Instance?.Configuration ?? new PluginConfiguration()).Radio;

    private Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    /// <summary>Sender suchen: nach Name [q], Stichwort [tag] und Land [country]; [top] sortiert nach Beliebtheit.</summary>
    [HttpGet("stations")]
    public async Task<ActionResult> Stations([FromQuery] string? q, [FromQuery] string? tag, [FromQuery] string? country, [FromQuery] bool top = false, [FromQuery] int limit = 60)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        var query = new List<string> { "hidebroken=true", "limit=" + Math.Clamp(limit, 1, 100).ToString(CultureInfo.InvariantCulture) };
        query.Add(top || string.IsNullOrWhiteSpace(q) ? "order=clickcount&reverse=true" : "order=votes&reverse=true");
        if (Clean(q, 80) is { } name)
        {
            query.Add("name=" + Uri.EscapeDataString(name));
        }

        if (Clean(tag, 40) is { } word)
        {
            query.Add("tag=" + Uri.EscapeDataString(word.ToLowerInvariant()));
        }

        if (country is { Length: 2 } && country.All(char.IsAsciiLetter))
        {
            query.Add("countrycode=" + country.ToUpperInvariant());
        }

        using var document = await AskAsync("json/stations/search?" + string.Join('&', query), HttpContext.RequestAborted).ConfigureAwait(false);
        if (document is null)
        {
            return Problem("directory", StatusCodes.Status502BadGateway);
        }

        var list = document.RootElement.EnumerateArray().Select(Read).Where(station => station is not null).Select(station => station!).ToList();
        // Derselbe Sender steht im Verzeichnis oft mehrfach, mit verschiedenen Datenströmen.
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return Json(list.Where(station => seen.Add(station.Name.Trim())).ToList());
    }

    /// <summary>Länder, aus denen es Sender gibt: Kürzel und Anzahl. Die Namen kennt die Oberfläche in ihrer Sprache.</summary>
    [HttpGet("countries")]
    public async Task<ActionResult> Countries()
    {
        if (!Enabled)
        {
            return NotFound();
        }

        if (_countries is { } known && known.Until > DateTime.UtcNow)
        {
            return Json(known.List);
        }

        using var document = await AskAsync("json/countries?hidebroken=true&order=stationcount&reverse=true", HttpContext.RequestAborted).ConfigureAwait(false);
        if (document is null || document.RootElement.ValueKind != JsonValueKind.Array)
        {
            return Problem("directory", StatusCodes.Status502BadGateway);
        }

        var list = new List<object>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var entry in document.RootElement.EnumerateArray())
        {
            var code = entry.TryGetProperty("iso_3166_1", out var iso) && iso.ValueKind == JsonValueKind.String ? iso.GetString()!.ToUpperInvariant() : string.Empty;
            var count = entry.TryGetProperty("stationcount", out var amount) && amount.TryGetInt32(out var number) ? number : 0;
            if (code.Length == 2 && code.All(char.IsAsciiLetter) && count > 0 && seen.Add(code))
            {
                list.Add(new { code, count });
            }
        }

        _countries = (DateTime.UtcNow.AddDays(1), list);
        return Json(list);
    }

    /// <summary>Liedtext zum Titel, den ein Sender gerade nennt, aus dem freien Verzeichnis lrclib.net. Leer: keiner gefunden.</summary>
    [HttpGet("lyrics")]
    public async Task<ActionResult> Words([FromQuery] string? artist, [FromQuery] string? title)
    {
        if (!Enabled || !(Plugin.Instance?.Configuration ?? new PluginConfiguration()).RadioLyrics)
        {
            return NotFound();
        }

        if (Clean(Core(artist), 120) is not { } by || Clean(Core(title), 160) is not { } name)
        {
            return Json(new { text = string.Empty });
        }

        var key = Plain(by) + "|" + Plain(name);
        if (!Lyrics.TryGetValue(key, out var text))
        {
            // Manche Sender schreiben „Titel - Interpret“ statt „Interpret - Titel“.
            text = await FindWordsAsync(by, name).ConfigureAwait(false);
            if (text?.Length == 0)
            {
                text = await FindWordsAsync(name, by).ConfigureAwait(false);
            }

            if (text is null)
            {
                return Problem("lyrics", StatusCodes.Status502BadGateway);
            }

            if (Lyrics.Count >= 500)
            {
                Lyrics.Clear();
            }

            Lyrics[key] = text;
        }

        return Json(new { text });
    }

    [HttpGet("favorites")]
    public async Task<ActionResult> Favorites()
    {
        if (!Enabled)
        {
            return NotFound();
        }

        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            return Json(_store.Favorites.TryGetValue(Me, out var list) ? list : []);
        }
        finally
        {
            _store.Gate.Release();
        }
    }

    /// <summary>Sender merken. Er wird so gespeichert, wie er kam; beim Abspielen prüft das Verzeichnis die Adresse ohnehin nicht.</summary>
    [HttpPost("favorites")]
    public async Task<ActionResult> Add([FromBody] Station? station)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        if (station is null || !Guid.TryParse(station.Id, out _) || Clean(station.Name, 200) is null || !Web(station.Url))
        {
            return Problem("station", StatusCodes.Status400BadRequest);
        }

        var keep = new Station
        {
            Id = station.Id.ToLowerInvariant(),
            Name = Clean(station.Name, 200)!,
            Url = station.Url,
            Favicon = Web(station.Favicon) ? station.Favicon : string.Empty,
            Country = Clean(station.Country, 80) ?? string.Empty,
            CountryCode = Clean(station.CountryCode, 2) ?? string.Empty,
            Tags = Clean(station.Tags, 300) ?? string.Empty,
            Codec = Clean(station.Codec, 20) ?? string.Empty,
            Bitrate = Math.Clamp(station.Bitrate, 0, 10_000),
            Hls = station.Hls,
        };
        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var list = _store.Favorites.TryGetValue(Me, out var known) ? known : _store.Favorites[Me] = [];
            list.RemoveAll(entry => entry.Id == keep.Id);
            if (list.Count >= RadioStore.MaxFavorites)
            {
                return Problem("full", StatusCodes.Status409Conflict);
            }

            list.Insert(0, keep);
            _store.Save();
            return Json(list);
        }
        finally
        {
            _store.Gate.Release();
        }
    }

    [HttpDelete("favorites/{id}")]
    public async Task<ActionResult> Remove(string id)
    {
        if (!Enabled)
        {
            return NotFound();
        }

        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (!_store.Favorites.TryGetValue(Me, out var list))
            {
                return Json(Array.Empty<Station>());
            }

            if (list.RemoveAll(entry => string.Equals(entry.Id, id, StringComparison.OrdinalIgnoreCase)) > 0)
            {
                _store.Save();
            }

            return Json(list);
        }
        finally
        {
            _store.Gate.Release();
        }
    }

    /// <summary>Dem Verzeichnis sagen, dass ein Sender gehört wird; so bittet es darum, und so entsteht „Beliebt“.</summary>
    [HttpPost("click/{id}")]
    public async Task<ActionResult> Click(string id)
    {
        if (!Enabled || !Guid.TryParse(id, out var station))
        {
            return NotFound();
        }

        using var document = await AskAsync("json/url/" + station.ToString("D"), HttpContext.RequestAborted).ConfigureAwait(false);
        return NoContent();
    }

    /// <summary>
    /// Den Datenstrom über den Server leiten. Nur für die Weboberfläche: Läuft sie über https, spielt der Browser
    /// keine Sender, die nur http haben. Die Adresse kommt aus dem Verzeichnis, nie vom Aufrufer.
    /// </summary>
    [HttpGet("stream/{id}")]
    public async Task Stream(string id)
    {
        if (!Enabled || !Guid.TryParse(id, out var key))
        {
            Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        var cancel = HttpContext.RequestAborted;
        Station? station;
        using (var document = await AskAsync("json/stations/byuuid/" + key.ToString("D"), cancel).ConfigureAwait(false))
        {
            station = document?.RootElement.ValueKind == JsonValueKind.Array ? document.RootElement.EnumerateArray().Select(Read).FirstOrDefault(found => found is not null) : null;
        }

        if (station is null || station.Hls)
        {
            Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, station.Url);
            request.Headers.UserAgent.Add(new ProductInfoHeaderValue("Skyfin", SkyfinTag.Version));
            using var answer = await _clients.CreateClient().SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
            if (!answer.IsSuccessStatusCode)
            {
                Response.StatusCode = StatusCodes.Status502BadGateway;
                return;
            }

            Response.ContentType = answer.Content.Headers.ContentType?.ToString() ?? "audio/mpeg";
            Response.Headers.CacheControl = "no-store";
            await using var body = await answer.Content.ReadAsStreamAsync(cancel).ConfigureAwait(false);
            await body.CopyToAsync(Response.Body, cancel).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or OperationCanceledException or InvalidOperationException)
        {
            // Der Hörer hat abgeschaltet oder der Sender ist weg; beides ist kein Fehler des Servers.
            _logger.LogDebug(ex, "Radio stream ended");
        }
    }

    /// <summary>Sucht einen Liedtext; leer, wenn es keinen gibt, null, wenn das Verzeichnis nicht antwortet.</summary>
    private async Task<string?> FindWordsAsync(string artist, string title)
    {
        var cancel = HttpContext.RequestAborted;
        var client = _clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(10);
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, $"https://lrclib.net/api/search?artist_name={Uri.EscapeDataString(artist)}&track_name={Uri.EscapeDataString(title)}");
            request.Headers.UserAgent.Add(new ProductInfoHeaderValue("Skyfin", SkyfinTag.Version));
            using var answer = await client.SendAsync(request, cancel).ConfigureAwait(false);
            if (!answer.IsSuccessStatusCode)
            {
                return null;
            }

            using var document = JsonDocument.Parse(await answer.Content.ReadAsStringAsync(cancel).ConfigureAwait(false));
            if (document.RootElement.ValueKind != JsonValueKind.Array)
            {
                return string.Empty;
            }

            string Text(JsonElement entry, string name) => entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : string.Empty;
            bool Alike(string one, string other) => one.Length > 0 && other.Length > 0 && (one.Contains(other, StringComparison.Ordinal) || other.Contains(one, StringComparison.Ordinal));
            // Lieber keinen Text als den eines anderen Liedes.
            return document.RootElement.EnumerateArray()
                .Where(entry => Alike(Plain(Text(entry, "trackName")), Plain(title)) && Alike(Plain(Text(entry, "artistName")), Plain(artist)))
                .Select(entry => Text(entry, "plainLyrics"))
                .FirstOrDefault(words => words.Length > 0) ?? string.Empty;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException && !cancel.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Lyrics directory did not answer");
            return null;
        }
    }

    /// <summary>Ohne Zusätze wie „(Radio Edit)“ oder „feat. …“, die Sender anhängen und an denen die Suche scheitert.</summary>
    private static string Core(string? text) => Extras.Replace(text ?? string.Empty, string.Empty);

    private static readonly Regex Extras = new(@"\s*[\(\[][^\)\]]*[\)\]]|\s+(feat|ft|featuring)\b\.?.*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    /// <summary>Nur Buchstaben und Ziffern, klein: zum Vergleichen von Titeln und Interpreten.</summary>
    private static string Plain(string text) => string.Concat(text.Where(char.IsLetterOrDigit)).ToLowerInvariant();

    /// <summary>Fragt das Verzeichnis; null, wenn kein Spiegel antwortet.</summary>
    private async Task<JsonDocument?> AskAsync(string pathAndQuery, CancellationToken cancel)
    {
        var client = _clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(8);
        for (var tries = 0; tries < Mirrors.Length; tries++)
        {
            var mirror = Volatile.Read(ref _mirror) % Mirrors.Length;
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, $"https://{Mirrors[mirror]}/{pathAndQuery}");
                request.Headers.UserAgent.Add(new ProductInfoHeaderValue("Skyfin", SkyfinTag.Version));
                using var answer = await client.SendAsync(request, cancel).ConfigureAwait(false);
                if (answer.IsSuccessStatusCode)
                {
                    return JsonDocument.Parse(await answer.Content.ReadAsStringAsync(cancel).ConfigureAwait(false));
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException && !cancel.IsCancellationRequested)
            {
                _logger.LogDebug(ex, "Radio directory {Mirror} did not answer", Mirrors[mirror]);
            }

            Interlocked.CompareExchange(ref _mirror, mirror + 1, mirror);
        }

        return null;
    }

    private static Station? Read(JsonElement entry)
    {
        string Text(string name) => entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()?.Trim() ?? string.Empty : string.Empty;
        var url = Text("url_resolved");
        if (string.IsNullOrEmpty(url))
        {
            url = Text("url");
        }

        if (!Guid.TryParse(Text("stationuuid"), out _) || Text("name").Length == 0 || !Web(url))
        {
            return null;
        }

        return new Station
        {
            Id = Text("stationuuid").ToLowerInvariant(),
            Name = Text("name"),
            Url = url,
            Favicon = Web(Text("favicon")) ? Text("favicon") : string.Empty,
            Country = Text("country"),
            CountryCode = Text("countrycode"),
            Tags = string.Join(", ", Text("tags").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Take(4)),
            Codec = Text("codec"),
            Bitrate = entry.TryGetProperty("bitrate", out var bitrate) && bitrate.TryGetInt32(out var rate) ? rate : 0,
            Hls = entry.TryGetProperty("hls", out var hls) && hls.ValueKind == JsonValueKind.Number && hls.GetInt32() == 1,
        };
    }

    private static bool Web(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) && url!.Length <= 1000;

    private static string? Clean(string? text, int max)
    {
        var trimmed = (text ?? string.Empty).Trim();
        return trimmed.Length == 0 ? null : trimmed.Length > max ? trimmed[..max] : trimmed;
    }

    private ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    private ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }
}
