using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using Jellyfin.Plugin.Skyfin.Configuration;
using Jellyfin.Plugin.Skyfin.Injection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace Jellyfin.Plugin.Skyfin.Api;

[ApiController]
[Route("Skyfin")]
public class SkyfinController : ControllerBase
{
    private const string ImageCacheControl = "public, max-age=604800, stale-while-revalidate=86400";

    private static readonly ConcurrentDictionary<string, (byte[] Data, string ETag)> Cache = new();

    private readonly MediaBrowser.Common.Plugins.IPluginManager _pluginManager;

    private readonly MediaBrowser.Common.Updates.IInstallationManager _installationManager;

    private static readonly ConcurrentDictionary<string, (DateTime Expires, string Json)> TrailerCache = new();

    private readonly IHttpClientFactory _httpClientFactory;

    private readonly MediaBrowser.Controller.Library.ILibraryManager _libraryManager;

    private readonly MediaBrowser.Controller.Configuration.IServerConfigurationManager _serverConfiguration;

    private static (DateTime Expires, string[] Languages) _metadataLanguages;

    public SkyfinController(
        MediaBrowser.Common.Plugins.IPluginManager pluginManager,
        MediaBrowser.Common.Updates.IInstallationManager installationManager,
        IHttpClientFactory httpClientFactory,
        MediaBrowser.Controller.Library.ILibraryManager libraryManager,
        MediaBrowser.Controller.Configuration.IServerConfigurationManager serverConfiguration)
    {
        _libraryManager = libraryManager;
        _serverConfiguration = serverConfiguration;
        _httpClientFactory = httpClientFactory;
        _pluginManager = pluginManager;
        _installationManager = installationManager;
    }

    [HttpGet("skyfin.js")]
    [AllowAnonymous]
    public ActionResult GetScript() => Resource("skyfin.js", "application/javascript; charset=utf-8", KeyedCacheControl);

    /// <summary>Der Schlüssel in der Adresse wechselt mit jedem Serverstart; mit dem aktuellen darf der Browser die Datei behalten.</summary>
    private string KeyedCacheControl => Request.Query["v"] == SkyfinTag.CacheKey ? ImageCacheControl : "no-cache";

    /// <summary>Eigene Schriften aus dem Schriften-Ordner: Liste der Familien für die Auswahl.</summary>
    [HttpGet("fonts")]
    [AllowAnonymous]
    public ActionResult GetFonts()
    {
        Response.Headers[HeaderNames.CacheControl] = "no-cache";
        return Content(JsonSerializer.Serialize(FontLibrary.Families(Plugin.Instance?.FontsPath ?? string.Empty)), "application/json; charset=utf-8");
    }

    /// <summary>Die <c>@font-face</c>-Regeln zu den eigenen Schriften.</summary>
    [HttpGet("fonts/css")]
    [AllowAnonymous]
    public ActionResult GetFontsCss()
    {
        Response.Headers[HeaderNames.CacheControl] = "no-cache";
        return Content(FontLibrary.Css(Plugin.Instance?.FontsPath ?? string.Empty), "text/css; charset=utf-8");
    }

    /// <summary>Eine Schriftdatei. Ohne Anmeldung, weil der Browser Schriften ohne Anmeldedaten lädt.</summary>
    [HttpGet("fonts/file/{**path}")]
    [AllowAnonymous]
    public ActionResult GetFontFile([FromRoute] string? path)
    {
        var file = FontLibrary.Resolve(Plugin.Instance?.FontsPath ?? string.Empty, path);
        if (file is null)
        {
            return NotFound();
        }

        Response.Headers[HeaderNames.CacheControl] = "public, max-age=86400";
        return PhysicalFile(file.Value.Path, file.Value.ContentType);
    }

    /// <summary>Wo der Schriften-Ordner liegt und wie viele Schriften darin gefunden wurden (für die Einstellseite).</summary>
    [HttpGet("fonts/info")]
    [Authorize(Policy = "RequiresElevation")]
    public ActionResult GetFontsInfo()
    {
        var root = Plugin.Instance?.FontsPath ?? string.Empty;
        var payload = new Dictionary<string, object?>
        {
            ["folder"] = root,
            ["exists"] = Directory.Exists(root),
            ["families"] = FontLibrary.Families(root).Count()
        };
        return Content(JsonSerializer.Serialize(payload), "application/json; charset=utf-8");
    }

    /// <summary>Wie viele Titel gespeicherte Wertungen haben und wie viele Dateien gerade in Jellyfins OMDb-Cache liegen.</summary>
    [HttpGet("ratings/info")]
    [Authorize(Policy = "RequiresElevation")]
    public ActionResult GetRatingsInfo() => RatingsInfo(0);

    /// <summary>Übernimmt die Wertungen aus Jellyfins OMDb-Cache sofort statt erst beim nächsten Durchlauf.</summary>
    [HttpPost("ratings/import")]
    [Authorize(Policy = "RequiresElevation")]
    public ActionResult ImportRatings() =>
        RatingsInfo(Plugin.Instance is { } plugin ? RatingsStore.ImportFolder(plugin.OmdbCachePath, null, HttpContext.RequestAborted) : 0);

    private ContentResult RatingsInfo(int added)
    {
        var files = 0;
        try
        {
            var folder = Plugin.Instance?.OmdbCachePath;
            files = Directory.Exists(folder) ? Directory.EnumerateFiles(folder, "tt*.json").Count() : 0;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Nicht lesbar: dann eben null.
        }

        return Content(JsonSerializer.Serialize(new { added, count = RatingsStore.Count, files }), "application/json; charset=utf-8");
    }

    [HttpGet("skyfin.css")]
    [AllowAnonymous]
    public ActionResult GetStyle() => Resource("skyfin.css", "text/css; charset=utf-8", KeyedCacheControl);

    [HttpGet("theme.css")]
    [AllowAnonymous]
    public ActionResult GetTheme() => Resource("skyfin-theme.css", "text/css; charset=utf-8", KeyedCacheControl);

    /// <summary>Sprachdatei der Oberfläche. Jede Datei in Web/lang ist ohne weiteren Code eine wählbare Sprache.</summary>
    [HttpGet("lang/{code}.json")]
    [AllowAnonymous]
    public ActionResult GetLanguage(string code) =>
        Languages.Contains(code, StringComparer.Ordinal)
            ? Resource($"lang.{code}.json", "application/json; charset=utf-8", ImageCacheControl)
            : NotFound();

    private static readonly string[] Languages = FindLanguages();

    private static string[] FindLanguages()
    {
        var prefix = $"{typeof(Plugin).Namespace}.Web.lang.";
        return typeof(SkyfinController).Assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(prefix, StringComparison.Ordinal) && name.EndsWith(".json", StringComparison.Ordinal))
            .Select(name => name[prefix.Length..^".json".Length])
            .Append("de")
            .Order(StringComparer.Ordinal)
            .ToArray();
    }

    /// <summary>Mitgelieferte Avatare, auch für Gäste im Gruppenraum, die kein Konto haben.</summary>
    [HttpGet("avatars")]
    [AllowAnonymous]
    public ActionResult GetAvatars()
    {
        Response.Headers.CacheControl = "no-cache";
        return Content(JsonSerializer.Serialize(Avatars.All), "application/json; charset=utf-8");
    }

    [HttpGet("avatars/{group}/{name}.webp")]
    [AllowAnonymous]
    public ActionResult GetAvatar(string group, string name) =>
        Avatars.Check($"{group}/{name}") is null ? NotFound() : Resource($"avatars.{group}.{name}.webp", "image/webp", ImageCacheControl);

    [HttpGet("logo.png")]
    [AllowAnonymous]
    public ActionResult GetLogo() => Resource("logo.png", "image/png", ImageCacheControl);

    [HttpGet("login.jpg")]
    [AllowAnonymous]
    public ActionResult GetLoginBackground() => Resource("login.jpg", "image/jpeg", ImageCacheControl);

    /// <summary>Eigenes Bild der Anmeldeseite. Ohne Anmeldung, weil es vor dem Anmelden gebraucht wird.</summary>
    [HttpGet("login-image")]
    [AllowAnonymous]
    public ActionResult GetLoginImage()
    {
        var image = LoginImage.Find();
        if (image is null)
        {
            return NotFound();
        }

        // Die Adresse trägt den Änderungszeitpunkt, ein neues Bild hat also eine neue Adresse.
        Response.Headers[HeaderNames.CacheControl] = Request.Query.ContainsKey("v") ? ImageCacheControl : "no-cache";
        Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";
        return PhysicalFile(image.Value.Path, image.Value.ContentType);
    }

    /// <summary>Lädt ein eigenes Bild für die Anmeldeseite hoch (Inhalt der Anfrage ist das Bild selbst).</summary>
    [HttpPost("login-image")]
    [Authorize(Policy = "RequiresElevation")]
    [RequestSizeLimit(LoginImage.MaxBytes)]
    public async Task<ActionResult> SetLoginImage()
    {
        using var memory = new MemoryStream();
        await Request.Body.CopyToAsync(memory, HttpContext.RequestAborted).ConfigureAwait(false);
        try
        {
            return LoginImage.Save(memory.ToArray()) ? NoContent() : BadRequest();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return StatusCode(507);
        }
    }

    /// <summary>Entfernt das eigene Bild der Anmeldeseite.</summary>
    [HttpDelete("login-image")]
    [Authorize(Policy = "RequiresElevation")]
    public ActionResult DeleteLoginImage()
    {
        try
        {
            LoginImage.Delete();
            return NoContent();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return StatusCode(500);
        }
    }

    /// <summary>
    /// Die Plugin-Seite von Jellyfin fragt zu jedem Plugin dessen Software-Depot ab. Skyfin wird von Hand
    /// installiert und steht in keinem Depot, die Abfrage endete deshalb mit 404 und einer Warnung.
    /// Diese Antwort beschreibt die installierte Version; die feste Route hat Vorrang vor der von Jellyfin.
    /// </summary>
    [HttpGet("/Packages/Skyfin")]
    [Authorize]
    public async Task<ActionResult> GetPackageInfo()
    {
        var plugin = Plugin.Instance;

        // Steht Skyfin in einem eingetragenen Depot, gilt dessen Auskunft – genau wie ohne diese Route.
        try
        {
            var packages = await _installationManager.GetAvailablePackages(HttpContext.RequestAborted).ConfigureAwait(false);
            var known = packages.FirstOrDefault(package => plugin is not null && package.Id.Equals(plugin.Id));
            if (known is not null)
            {
                return Ok(known);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or InvalidOperationException)
        {
            // Depot nicht erreichbar: die Angaben zur installierten Version genügen.
        }

        var payload = new Dictionary<string, object?>
        {
            ["name"] = "Skyfin",
            ["description"] = plugin?.Description ?? string.Empty,
            ["overview"] = Plugin.Text("Startseite mit Hero-Slider und Theme", "Home screen with hero slider and theme"),
            ["owner"] = "Darkdevil2385",
            ["category"] = "General",
            ["guid"] = plugin?.Id ?? Guid.Empty,
            ["versions"] = new[]
            {
                new Dictionary<string, object?>
                {
                    ["version"] = SkyfinTag.Version,
                    ["VersionNumber"] = SkyfinTag.Version,
                    ["changelog"] = Plugin.Text("Von Hand installiert – Updates über die ZIP-Datei.", "Installed manually – update with the ZIP file."),
                    ["targetAbi"] = "12.1.0.0",
                    ["sourceUrl"] = string.Empty,
                    ["checksum"] = string.Empty,
                    ["timestamp"] = string.Empty,
                    ["repositoryName"] = Plugin.Text("Lokal installiert", "Installed locally"),
                    ["repositoryUrl"] = string.Empty
                }
            },
            ["imageUrl"] = string.Empty
        };
        return Content(JsonSerializer.Serialize(payload), "application/json; charset=utf-8");
    }

    /// <summary>
    /// Trailer zu einem Titel bei TMDb nachschlagen. Der Schlüssel bleibt auf dem Server; der Browser
    /// bekommt nur die Liste der Videos. Antworten werden zwölf Stunden zwischengespeichert.
    /// </summary>
    [HttpGet("trailers")]
    [Authorize]
    public async Task<ActionResult> GetTrailers([FromQuery] string? tmdbId, [FromQuery] string? type, [FromQuery] string? lang)
    {
        var key = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        var kind = string.Equals(type, "tv", StringComparison.OrdinalIgnoreCase) ? "tv" : "movie";
        var language = string.IsNullOrEmpty(lang) || lang.Length < 2 || !lang.Take(2).All(char.IsAsciiLetter)
            ? "de"
            : lang[..2].ToLowerInvariant();
        if (key.Length == 0 || string.IsNullOrEmpty(tmdbId) || tmdbId.Length > 12 || !tmdbId.All(char.IsAsciiDigit))
        {
            return Content("[]", "application/json; charset=utf-8");
        }

        var cacheKey = $"{kind}/{tmdbId}/{language}";
        if (TrailerCache.TryGetValue(cacheKey, out var cached) && cached.Expires > DateTime.UtcNow)
        {
            return Content(cached.Json, "application/json; charset=utf-8");
        }

        // 32 Hex-Zeichen = klassischer v3-Schlüssel, alles andere ist ein v4-Token.
        var isV3 = key.Length == 32 && key.All(char.IsAsciiHexDigit);
        var url = $"https://api.themoviedb.org/3/{kind}/{tmdbId}/videos?language={language}&include_video_language={language},en,null"
            + (isV3 ? "&api_key=" + key : string.Empty);
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            if (!isV3)
            {
                request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", key);
            }

            using var response = await _httpClientFactory.CreateClient().SendAsync(request, HttpContext.RequestAborted).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                // Falscher Schlüssel oder unbekannter Titel: kurz merken, damit nicht jeder Klick erneut anfragt.
                var failed = JsonSerializer.Serialize(new { error = (int)response.StatusCode });
                TrailerCache[cacheKey] = (DateTime.UtcNow.AddMinutes(5), failed);
                return Content(failed, "application/json; charset=utf-8");
            }

            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(HttpContext.RequestAborted).ConfigureAwait(false));
            var videos = new List<(int Rank, Dictionary<string, object?> Video)>();
            if (document.RootElement.TryGetProperty("results", out var results) && results.ValueKind == JsonValueKind.Array)
            {
                foreach (var entry in results.EnumerateArray())
                {
                    string Text(string name) => entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                        ? value.GetString() ?? string.Empty
                        : string.Empty;
                    var videoType = Text("type");
                    var videoKey = Text("key");
                    if (Text("site") != "YouTube" || videoKey.Length == 0 || (videoType != "Trailer" && videoType != "Teaser"))
                    {
                        continue;
                    }

                    var videoLanguage = Text("iso_639_1");
                    var official = entry.TryGetProperty("official", out var flag) && flag.ValueKind == JsonValueKind.True;

                    // Sprache des Nutzers zuerst, dann Trailer vor Teaser, dann offizielle Videos.
                    var rank = (videoLanguage == language ? 0 : 4) + (videoType == "Trailer" ? 0 : 2) + (official ? 0 : 1);
                    videos.Add((rank, new Dictionary<string, object?>
                    {
                        ["key"] = videoKey,
                        ["name"] = Text("name"),
                        ["lang"] = videoLanguage,
                        ["type"] = videoType
                    }));
                }
            }

            var json = JsonSerializer.Serialize(videos.OrderBy(video => video.Rank).Select(video => video.Video).Take(12));
            TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(12), json);
            return Content(json, "application/json; charset=utf-8");
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException)
        {
            return Content(JsonSerializer.Serialize(new { error = 0 }), "application/json; charset=utf-8");
        }
    }

    private static string TitleMode(PluginConfiguration? config) =>
        config is null || string.IsNullOrWhiteSpace(config.TmdbApiKey) ? "Off" : config.TitleTranslation is "Off" or "Text" ? config.TitleTranslation : "All";

    private static bool IsLanguage(string? lang) => lang is { Length: 2 } && lang.All(char.IsAsciiLetterLower);

    /// <summary>Titel, Texte und Bilder zu Einträgen der Bibliothek in einer anderen Sprache. Siehe <see cref="TitleStore"/>.</summary>
    [HttpGet("titles")]
    [Authorize]
    public async Task<ActionResult> GetTitles([FromQuery] string? ids, [FromQuery] string? lang)
    {
        var config = Plugin.Instance?.Configuration;
        if (TitleMode(config) == "Off" || !IsLanguage(lang) || string.IsNullOrEmpty(ids))
        {
            return Content("{\"items\":{},\"pending\":[]}", "application/json; charset=utf-8");
        }

        var list = ids.Split(',', StringSplitOptions.RemoveEmptyEntries).Distinct(StringComparer.Ordinal).Take(100).ToArray();
        var (items, pending) = await TitleStore.GetAsync(list, lang!, config!.TmdbApiKey.Trim(), _libraryManager, _httpClientFactory, TimeSpan.FromSeconds(2.5)).ConfigureAwait(false);
        Response.Headers.CacheControl = "no-store";
        return Content(JsonSerializer.Serialize(new { items, pending }), "application/json; charset=utf-8");
    }

    /// <summary>Suche in den übersetzten Titeln. Liefert nur Nummern; ob der Nutzer sie sehen darf, prüft Jellyfin beim Abruf.</summary>
    [HttpGet("titles/search")]
    [Authorize]
    public ActionResult SearchTitles([FromQuery] string? term, [FromQuery] string? lang)
    {
        var found = TitleMode(Plugin.Instance?.Configuration) != "Off" && IsLanguage(lang) && term?.Trim() is { Length: > 1 and < 100 } text
            ? TitleStore.Search(text, lang!)
            : [];
        return Content(JsonSerializer.Serialize(found.Select(id => id.ToString("N"))), "application/json; charset=utf-8");
    }

    /// <summary>Sprachen, in denen Jellyfin die Bibliotheken einliest. Spricht der Nutzer dieselbe, fragt die Oberfläche nichts nach.</summary>
    private string[] MetadataLanguages()
    {
        if (_metadataLanguages.Expires <= DateTime.UtcNow)
        {
            try
            {
                var standard = _serverConfiguration.Configuration.PreferredMetadataLanguage;
                var languages = _libraryManager.GetVirtualFolders()
                    .Where(folder => folder.CollectionType is null or MediaBrowser.Model.Entities.CollectionTypeOptions.movies or MediaBrowser.Model.Entities.CollectionTypeOptions.tvshows or MediaBrowser.Model.Entities.CollectionTypeOptions.mixed)
                    .Select(folder => folder.LibraryOptions?.PreferredMetadataLanguage is { Length: > 1 } own ? own : standard)
                    .Append(standard)
                    .Select(language => language is { Length: > 1 } ? language[..2].ToLowerInvariant() : "en")
                    .Distinct(StringComparer.Ordinal)
                    .ToArray();
                _metadataLanguages = (DateTime.UtcNow.AddMinutes(5), languages);
            }
            catch (Exception)
            {
                // Bibliotheken gerade nicht lesbar: Die Oberfläche muss trotzdem starten, nur ohne übersetzte Titel.
                return _metadataLanguages.Languages ?? [];
            }
        }

        return _metadataLanguages.Languages;
    }

    /// <summary>
    /// Filmreihe zu einem Film bei TMDb nachschlagen: Name der Reihe und alle Teile nach Erscheinungsdatum.
    /// Welche Teile vorhanden sind, entscheidet der Browser anhand der Bibliothek des Nutzers.
    /// </summary>
    [HttpGet("collection")]
    [Authorize]
    public async Task<ActionResult> GetCollection([FromQuery] string? tmdbId, [FromQuery] string? lang)
    {
        const string Empty = "{}";
        var config = Plugin.Instance?.Configuration;
        var key = (config?.TmdbApiKey ?? string.Empty).Trim();
        var language = string.IsNullOrEmpty(lang) || lang.Length < 2 || !lang.Take(2).All(char.IsAsciiLetter)
            ? "de"
            : lang[..2].ToLowerInvariant();
        if (config is null || !config.MovieCollections || key.Length == 0
            || string.IsNullOrEmpty(tmdbId) || tmdbId.Length > 12 || !tmdbId.All(char.IsAsciiDigit))
        {
            return Content(Empty, "application/json; charset=utf-8");
        }

        var movieKey = $"m/{tmdbId}/{language}";
        if (TrailerCache.TryGetValue(movieKey, out var cached) && cached.Expires > DateTime.UtcNow)
        {
            return Content(cached.Json, "application/json; charset=utf-8");
        }

        try
        {
            string collectionId;
            using (var movie = await TmdbGetAsync(key, $"movie/{tmdbId}?language={language}").ConfigureAwait(false))
            {
                if (movie.Document is null)
                {
                    var failed = JsonSerializer.Serialize(new { error = movie.Status });
                    TrailerCache[movieKey] = (DateTime.UtcNow.AddMinutes(5), failed);
                    return Content(failed, "application/json; charset=utf-8");
                }

                if (!movie.Document.RootElement.TryGetProperty("belongs_to_collection", out var belongs)
                    || belongs.ValueKind != JsonValueKind.Object
                    || !belongs.TryGetProperty("id", out var idValue)
                    || idValue.ValueKind != JsonValueKind.Number)
                {
                    TrailerCache[movieKey] = (DateTime.UtcNow.AddHours(12), Empty);
                    return Content(Empty, "application/json; charset=utf-8");
                }

                collectionId = idValue.GetInt64().ToString(System.Globalization.CultureInfo.InvariantCulture);
            }

            // Alle Teile einer Reihe teilen sich dieselbe Antwort.
            var collectionKey = $"c/{collectionId}/{language}";
            if (!TrailerCache.TryGetValue(collectionKey, out var collection) || collection.Expires <= DateTime.UtcNow)
            {
                using var result = await TmdbGetAsync(key, $"collection/{collectionId}?language={language}").ConfigureAwait(false);
                if (result.Document is null)
                {
                    return Content(JsonSerializer.Serialize(new { error = result.Status }), "application/json; charset=utf-8");
                }

                var root = result.Document.RootElement;
                var parts = new List<(string Date, Dictionary<string, object?> Part)>();
                if (root.TryGetProperty("parts", out var list) && list.ValueKind == JsonValueKind.Array)
                {
                    foreach (var entry in list.EnumerateArray())
                    {
                        if (!entry.TryGetProperty("id", out var partId) || partId.ValueKind != JsonValueKind.Number)
                        {
                            continue;
                        }

                        string Text(string name) => entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                            ? value.GetString() ?? string.Empty
                            : string.Empty;
                        var date = Text("release_date");
                        parts.Add((date.Length == 0 ? "9999" : date, new Dictionary<string, object?>
                        {
                            ["id"] = partId.GetInt64(),
                            ["title"] = Text("title"),
                            ["date"] = date
                        }));
                    }
                }

                var name = root.TryGetProperty("name", out var nameValue) && nameValue.ValueKind == JsonValueKind.String
                    ? nameValue.GetString() ?? string.Empty
                    : string.Empty;
                var json = JsonSerializer.Serialize(new Dictionary<string, object?>
                {
                    ["id"] = collectionId,
                    ["name"] = name,
                    ["parts"] = parts.OrderBy(part => part.Date, StringComparer.Ordinal).Select(part => part.Part)
                });
                collection = (DateTime.UtcNow.AddHours(12), json);
                TrailerCache[collectionKey] = collection;
            }

            TrailerCache[movieKey] = collection;
            return Content(collection.Json, "application/json; charset=utf-8");
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException)
        {
            return Content(JsonSerializer.Serialize(new { error = 0 }), "application/json; charset=utf-8");
        }
    }

    /// <summary>Nur bekannte Schrift-Werte an die Oberfläche geben, alles andere wird zum Standard.</summary>
    private static string FontValue(string? value, string fallback) =>
        value is "Default" or "System" or "Rounded" or "Condensed" or "Serif" or "Mono" || FontLibrary.IsFontSetting(value) ? value! : fallback;

    private static string ClockValue(string? value, string fallback) =>
        TimeOnly.TryParseExact(value, "HH:mm", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out _) ? value! : fallback;

    private static string NormalizeRegion(string? region)
    {
        var value = (region ?? string.Empty).Trim().ToUpperInvariant();
        return value.Length == 2 && value.All(char.IsAsciiLetterUpper) ? value : "DE";
    }

    /// <summary>
    /// Kinostarts der nächsten drei Monate im eingestellten Land laut TMDb, nach Startdatum sortiert.
    /// Das Datum ist der Kinostart im Land (nicht der weltweite Start). Antworten werden sechs Stunden zwischengespeichert.
    /// </summary>
    [HttpGet("cinema")]
    [Authorize]
    public async Task<ActionResult> GetCinema([FromQuery] string? lang)
    {
        var config = Plugin.Instance?.Configuration;
        var key = (config?.TmdbApiKey ?? string.Empty).Trim();
        if (config is null || key.Length == 0 || config.CinemaRow == "Off")
        {
            return Content("[]", "application/json; charset=utf-8");
        }

        var region = NormalizeRegion(config.CinemaRegion);
        var language = string.IsNullOrEmpty(lang) || lang.Length < 2 || !lang.Take(2).All(char.IsAsciiLetter)
            ? "de"
            : lang[..2].ToLowerInvariant();
        var cacheKey = $"cinema/{region}/{language}";
        if (TrailerCache.TryGetValue(cacheKey, out var cached) && cached.Expires > DateTime.UtcNow)
        {
            return Content(cached.Json, "application/json; charset=utf-8");
        }

        var today = DateTime.UtcNow.Date;
        var from = today.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var to = today.AddDays(90).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        try
        {
            var movies = new List<(long Id, Dictionary<string, object?> Movie)>();
            for (var page = 1; page <= 2; page++)
            {
                using var result = await TmdbGetAsync(
                    key,
                    $"discover/movie?language={language}-{region}&region={region}&with_release_type=2|3&release_date.gte={from}&release_date.lte={to}"
                        + $"&sort_by=popularity.desc&include_adult=false&page={page}").ConfigureAwait(false);
                if (result.Document is null)
                {
                    var failed = JsonSerializer.Serialize(new { error = result.Status });
                    TrailerCache[cacheKey] = (DateTime.UtcNow.AddMinutes(5), failed);
                    return Content(failed, "application/json; charset=utf-8");
                }

                if (!result.Document.RootElement.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array)
                {
                    break;
                }

                foreach (var entry in list.EnumerateArray())
                {
                    if (!entry.TryGetProperty("id", out var idValue) || idValue.ValueKind != JsonValueKind.Number)
                    {
                        continue;
                    }

                    string Text(string name) => entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                        ? value.GetString() ?? string.Empty
                        : string.Empty;
                    var id = idValue.GetInt64();
                    if (movies.Any(movie => movie.Id == id) || Text("poster_path").Length == 0)
                    {
                        continue;
                    }

                    movies.Add((id, new Dictionary<string, object?>
                    {
                        ["id"] = id,
                        ["title"] = Text("title"),
                        ["originalTitle"] = Text("original_title"),
                        ["overview"] = Text("overview"),
                        ["poster"] = Text("poster_path"),
                        ["backdrop"] = Text("backdrop_path"),
                        ["date"] = Text("release_date"),
                        ["rating"] = entry.TryGetProperty("vote_average", out var vote) && vote.ValueKind == JsonValueKind.Number ? vote.GetDouble() : 0,
                    }));
                }
            }

            // Kinostart im Land nachschlagen (TMDb liefert sonst das weltweite Datum).
            var top = movies.Take(30).ToList();
            await Task.WhenAll(top.Select(async movie =>
            {
                try
                {
                    using var dates = await TmdbGetAsync(key, $"movie/{movie.Id}/release_dates?x=1").ConfigureAwait(false);
                    if (dates.Document is null || !dates.Document.RootElement.TryGetProperty("results", out var countries))
                    {
                        return;
                    }

                    foreach (var country in countries.EnumerateArray())
                    {
                        if (!country.TryGetProperty("iso_3166_1", out var code) || code.GetString() != region
                            || !country.TryGetProperty("release_dates", out var releases))
                        {
                            continue;
                        }

                        var best = releases.EnumerateArray()
                            .Where(release => release.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Number && type.GetInt32() is 2 or 3)
                            .Select(release => release.TryGetProperty("release_date", out var date) ? date.GetString() ?? string.Empty : string.Empty)
                            .Where(date => date.Length >= 10)
                            .OrderBy(date => date, StringComparer.Ordinal)
                            .FirstOrDefault();
                        if (best is not null)
                        {
                            movie.Movie["date"] = best[..10];
                        }

                        string? certification = releases.EnumerateArray()
                            .Select(release => release.TryGetProperty("certification", out var cert) ? cert.GetString() : null)
                            .FirstOrDefault(cert => !string.IsNullOrEmpty(cert));
                        if (certification is not null)
                        {
                            movie.Movie["fsk"] = certification;
                        }
                    }
                }
                catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException or InvalidOperationException)
                {
                    // Ohne Landesdatum bleibt das weltweite Datum stehen.
                }
            })).ConfigureAwait(false);

            var json = JsonSerializer.Serialize(top
                .Select(movie => movie.Movie)
                .Where(movie => string.CompareOrdinal(movie["date"] as string ?? string.Empty, from) >= 0)
                .OrderBy(movie => movie["date"] as string, StringComparer.Ordinal)
                .Take(24));
            TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(6), json);
            return Content(json, "application/json; charset=utf-8");
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException)
        {
            return Content(JsonSerializer.Serialize(new { error = 0 }), "application/json; charset=utf-8");
        }
    }

    /// <summary>
    /// Bei welchen Streaming-Diensten ein Titel im eingestellten Land im Abo oder kostenlos läuft, laut TMDb (Daten von JustWatch).
    /// Antworten werden zwölf Stunden zwischengespeichert.
    /// </summary>
    [HttpGet("providers")]
    [Authorize]
    public async Task<ActionResult> GetProviders([FromQuery] string? tmdbId, [FromQuery] string? type)
    {
        var config = Plugin.Instance?.Configuration;
        var key = (config?.TmdbApiKey ?? string.Empty).Trim();
        if (config is null || !config.StreamingHint || key.Length == 0 || string.IsNullOrEmpty(tmdbId) || tmdbId.Length > 12 || !tmdbId.All(char.IsAsciiDigit))
        {
            return Content("[]", "application/json; charset=utf-8");
        }

        var kind = string.Equals(type, "tv", StringComparison.OrdinalIgnoreCase) ? "tv" : "movie";
        var region = NormalizeRegion(config.CinemaRegion);
        var cacheKey = $"providers/{region}/{kind}/{tmdbId}";
        if (TrailerCache.TryGetValue(cacheKey, out var cached) && cached.Expires > DateTime.UtcNow)
        {
            return Content(cached.Json, "application/json; charset=utf-8");
        }

        try
        {
            using var result = await TmdbGetAsync(key, $"{kind}/{tmdbId}/watch/providers?language=en").ConfigureAwait(false);
            if (result.Document is null && result.Status != 404)
            {
                return Content("[]", "application/json; charset=utf-8");
            }

            var list = new List<(string Name, string Logo, bool Free)>();
            if (result.Document is { } document && document.RootElement.TryGetProperty("results", out var lands) && lands.TryGetProperty(region, out var local))
            {
                foreach (var group in new[] { "flatrate", "free", "ads" })
                {
                    if (!local.TryGetProperty(group, out var entries) || entries.ValueKind != JsonValueKind.Array)
                    {
                        continue;
                    }

                    foreach (var entry in entries.EnumerateArray())
                    {
                        var name = entry.TryGetProperty("provider_name", out var title) ? title.GetString() ?? string.Empty : string.Empty;
                        var logo = entry.TryGetProperty("logo_path", out var path) && path.ValueKind == JsonValueKind.String ? path.GetString()! : string.Empty;
                        // „Netflix Standard with Ads“ neben „Netflix“ sagt nichts Neues.
                        if (name.Length > 0 && !list.Any(one => name.StartsWith(one.Name, StringComparison.OrdinalIgnoreCase)))
                        {
                            list.RemoveAll(one => one.Name.StartsWith(name + " ", StringComparison.OrdinalIgnoreCase));
                            list.Add((name, logo, group != "flatrate"));
                        }
                    }
                }
            }

            var json = JsonSerializer.Serialize(list.Take(8).Select(one => new { name = one.Name, logo = one.Logo, free = one.Free }));
            TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(12), json);
            return Content(json, "application/json; charset=utf-8");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return Content("[]", "application/json; charset=utf-8");
        }
    }

    /// <summary>
    /// Nächste Folge der genannten Serien (TMDb-Nummern, durch Komma getrennt), sofern sie in den nächsten 60 Tagen läuft.
    /// Die Nummern liefert der Browser aus der Bibliothek des Nutzers. Je Serie wird sechs Stunden zwischengespeichert.
    /// </summary>
    [HttpGet("upcoming-episodes")]
    [Authorize]
    public async Task<ActionResult> GetUpcomingEpisodes([FromQuery] string? ids, [FromQuery] string? lang)
    {
        var key = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        var wanted = (ids ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(id => id.Length is > 0 and <= 9 && id.All(char.IsAsciiDigit))
            .Distinct()
            .Take(100)
            .ToList();
        if (key.Length == 0 || wanted.Count == 0)
        {
            return Content("[]", "application/json; charset=utf-8");
        }

        var language = string.IsNullOrEmpty(lang) || lang.Length < 2 || !lang.Take(2).All(char.IsAsciiLetter)
            ? "de"
            : lang[..2].ToLowerInvariant();

        static string Text(JsonElement entry, string name) =>
            entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? string.Empty : string.Empty;
        static int Number(JsonElement entry, string name) =>
            entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : 0;

        var failed = 0;
        using var gate = new SemaphoreSlim(6);

        async Task<string> LoadAsync(string id)
        {
            var cacheKey = $"next-episode/{language}/{id}";
            if (TrailerCache.TryGetValue(cacheKey, out var cached) && cached.Expires > DateTime.UtcNow)
            {
                return cached.Json;
            }

            await gate.WaitAsync().ConfigureAwait(false);
            try
            {
                using var result = await TmdbGetAsync(key, $"tv/{id}?language={language}").ConfigureAwait(false);
                if (result.Document is null)
                {
                    if (result.Status != 404)
                    {
                        Interlocked.CompareExchange(ref failed, result.Status, 0);
                        return string.Empty;
                    }

                    TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(24), string.Empty);
                    return string.Empty;
                }

                var json = string.Empty;
                if (result.Document.RootElement.TryGetProperty("next_episode_to_air", out var next) && next.ValueKind == JsonValueKind.Object)
                {
                    json = JsonSerializer.Serialize(new Dictionary<string, object?>
                    {
                        ["id"] = id,
                        ["date"] = Text(next, "air_date"),
                        ["season"] = Number(next, "season_number"),
                        ["episode"] = Number(next, "episode_number"),
                        ["name"] = Text(next, "name"),
                        ["overview"] = Text(next, "overview"),
                        ["finale"] = Text(next, "episode_type") == "finale"
                    });
                }

                TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(6), json);
                return json;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                Interlocked.CompareExchange(ref failed, -1, 0);
                return string.Empty;
            }
            finally
            {
                gate.Release();
            }
        }

        var found = await Task.WhenAll(wanted.Select(LoadAsync)).ConfigureAwait(false);
        var entries = found.Where(json => json.Length > 0).ToList();
        if (entries.Count == 0 && failed != 0)
        {
            return Content(JsonSerializer.Serialize(new { error = failed }), "application/json; charset=utf-8");
        }

        return Content("[" + string.Join(",", entries) + "]", "application/json; charset=utf-8");
    }

    /// <summary>
    /// Wertungen von IMDb, Rotten Tomatoes und Metacritic zu einer IMDb-Nummer: aus dem Speicher, sonst aus Jellyfins
    /// OMDb-Cache, und nur mit eigenem Schlüssel zuletzt von OMDb (kostenlos sind 1000 Abfragen am Tag).
    /// </summary>
    [HttpGet("ratings")]
    [Authorize]
    public async Task<ActionResult> GetRatings([FromQuery] string? imdb)
    {
        const string JsonType = "application/json; charset=utf-8";
        var key = Plugin.Instance?.Configuration.ActiveOmdbKey() ?? string.Empty;
        var id = (imdb ?? string.Empty).Trim();
        if (Plugin.Instance?.Configuration.RatingsSource == "Off" || id.Length is < 5 or > 12 || !id.StartsWith("tt", StringComparison.Ordinal) || !id.Skip(2).All(char.IsAsciiDigit))
        {
            return Content("{}", JsonType);
        }

        var known = RatingsStore.Get(id);
        if (known is { Fresh: true } || key.Length == 0)
        {
            return Content(known?.Json ?? "{}", JsonType);
        }

        // Antwortet OMDb nicht, ist die abgelaufene Wertung besser als keine.
        ActionResult Failed(int status) => Content(known?.Json ?? JsonSerializer.Serialize(new { error = status }), JsonType);

        // Ein abgelehnter Schlüssel oder ein aufgebrauchtes Tageskontingent trifft alle Titel: kurz Pause statt weiterer Abfragen.
        const string BlockKey = "ratings-blocked";
        if (TrailerCache.TryGetValue(BlockKey, out var blocked) && blocked.Expires > DateTime.UtcNow && blocked.Json == key)
        {
            return Failed(401);
        }

        try
        {
            using var response = await _httpClientFactory.CreateClient()
                .GetAsync($"https://www.omdbapi.com/?i={id}&apikey={Uri.EscapeDataString(key)}", HttpContext.RequestAborted)
                .ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                if ((int)response.StatusCode == 401)
                {
                    TrailerCache[BlockKey] = (DateTime.UtcNow.AddMinutes(15), key);
                }

                return Failed((int)response.StatusCode);
            }

            var body = await response.Content.ReadAsStringAsync(HttpContext.RequestAborted).ConfigureAwait(false);
            using var document = JsonDocument.Parse(body);
            RatingsStore.Set(id, document.RootElement);
            return Content(RatingsStore.Get(id)?.Json ?? "{}", JsonType);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return Failed(-1);
        }
    }

    /// <summary>
    /// Streaming-Starts der nächsten zwei Monate laut TMDb: Filme mit digitalem Start im Land und Serien mit einer
    /// neuen Staffel bzw. ganz neue Serien bei Streaming-Diensten. Mit Anbieter (Netflix, Prime Video …), sofern bekannt.
    /// Antworten werden sechs Stunden zwischengespeichert.
    /// </summary>
    [HttpGet("streaming")]
    [Authorize]
    public async Task<ActionResult> GetStreaming([FromQuery] string? lang)
    {
        var config = Plugin.Instance?.Configuration;
        var key = (config?.TmdbApiKey ?? string.Empty).Trim();
        if (config is null || key.Length == 0 || config.CinemaRow == "Off" || !config.CinemaStreaming)
        {
            return Content("[]", "application/json; charset=utf-8");
        }

        var region = NormalizeRegion(config.CinemaRegion);
        var language = string.IsNullOrEmpty(lang) || lang.Length < 2 || !lang.Take(2).All(char.IsAsciiLetter)
            ? "de"
            : lang[..2].ToLowerInvariant();
        var cacheKey = $"streaming/{region}/{language}";
        if (TrailerCache.TryGetValue(cacheKey, out var cached) && cached.Expires > DateTime.UtcNow)
        {
            return Content(cached.Json, "application/json; charset=utf-8");
        }

        var culture = System.Globalization.CultureInfo.InvariantCulture;
        var today = DateTime.UtcNow.Date;
        var from = today.ToString("yyyy-MM-dd", culture);
        var to = today.AddDays(60).ToString("yyyy-MM-dd", culture);
        var locale = $"{language}-{region}";

        static string Text(JsonElement entry, string name) => entry.ValueKind == JsonValueKind.Object
            && entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString() ?? string.Empty
                : string.Empty;

        // Anbieter im Land: erst Abo (flatrate), dann Kaufen/Leihen.
        static (string Name, string Logo, string Kind) Provider(JsonElement root, string country)
        {
            if (!root.TryGetProperty("watch/providers", out var providers)
                || !providers.TryGetProperty("results", out var results)
                || !results.TryGetProperty(country, out var local))
            {
                return (string.Empty, string.Empty, string.Empty);
            }

            foreach (var (group, kind) in new[] { ("flatrate", "flatrate"), ("free", "flatrate"), ("ads", "flatrate"), ("rent", "rent"), ("buy", "buy") })
            {
                if (local.TryGetProperty(group, out var list) && list.ValueKind == JsonValueKind.Array && list.GetArrayLength() > 0)
                {
                    var first = list[0];
                    return (Text(first, "provider_name"), Text(first, "logo_path"), kind);
                }
            }

            return (string.Empty, string.Empty, string.Empty);
        }

        async Task<List<long>> DiscoverAsync(string path, int pages)
        {
            var ids = new List<long>();
            for (var page = 1; page <= pages; page++)
            {
                using var result = await TmdbGetAsync(key, $"{path}&page={page}").ConfigureAwait(false);
                if (result.Document is null)
                {
                    if (page == 1)
                    {
                        throw new HttpRequestException($"TMDb {result.Status}");
                    }

                    break;
                }

                if (!result.Document.RootElement.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array)
                {
                    break;
                }

                foreach (var entry in list.EnumerateArray())
                {
                    if (entry.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.Number && Text(entry, "poster_path").Length > 0)
                    {
                        ids.Add(id.GetInt64());
                    }
                }
            }

            return ids.Distinct().ToList();
        }

        try
        {
            var movieIds = await DiscoverAsync(
                $"discover/movie?language={locale}&region={region}&with_release_type=4&release_date.gte={from}&release_date.lte={to}&sort_by=popularity.desc&include_adult=false",
                1).ConfigureAwait(false);
            var tvIds = await DiscoverAsync(
                $"discover/tv?language={locale}&watch_region={region}&with_watch_monetization_types=flatrate&air_date.gte={from}&air_date.lte={to}&sort_by=popularity.desc&include_adult=false",
                2).ConfigureAwait(false);

            var entries = new System.Collections.Concurrent.ConcurrentBag<Dictionary<string, object?>>();
            using var gate = new SemaphoreSlim(6);

            async Task MovieAsync(long id)
            {
                await gate.WaitAsync().ConfigureAwait(false);
                try
                {
                    using var detail = await TmdbGetAsync(key, $"movie/{id}?language={locale}&append_to_response=release_dates,watch/providers").ConfigureAwait(false);
                    if (detail.Document is null)
                    {
                        return;
                    }

                    var root = detail.Document.RootElement;
                    string date = string.Empty;
                    string fsk = string.Empty;
                    if (root.TryGetProperty("release_dates", out var dates) && dates.TryGetProperty("results", out var countries))
                    {
                        foreach (var country in countries.EnumerateArray())
                        {
                            if (Text(country, "iso_3166_1") != region || !country.TryGetProperty("release_dates", out var releases))
                            {
                                continue;
                            }

                            date = releases.EnumerateArray()
                                .Where(release => release.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Number && type.GetInt32() == 4)
                                .Select(release => Text(release, "release_date"))
                                .Where(value => value.Length >= 10)
                                .Select(value => value[..10])
                                .OrderBy(value => value, StringComparer.Ordinal)
                                .FirstOrDefault() ?? string.Empty;
                            fsk = releases.EnumerateArray().Select(release => Text(release, "certification")).FirstOrDefault(value => value.Length > 0) ?? string.Empty;
                        }
                    }

                    if (date.Length == 0 || string.CompareOrdinal(date, from) < 0 || string.CompareOrdinal(date, to) > 0)
                    {
                        return;
                    }

                    var provider = Provider(root, region);
                    entries.Add(new Dictionary<string, object?>
                    {
                        ["id"] = id,
                        ["media"] = "movie",
                        ["title"] = Text(root, "title"),
                        ["originalTitle"] = Text(root, "original_title"),
                        ["overview"] = Text(root, "overview"),
                        ["poster"] = Text(root, "poster_path"),
                        ["backdrop"] = Text(root, "backdrop_path"),
                        ["date"] = date,
                        ["rating"] = root.TryGetProperty("vote_average", out var vote) && vote.ValueKind == JsonValueKind.Number ? vote.GetDouble() : 0,
                        ["fsk"] = fsk,
                        ["label"] = "Film",
                        ["provider"] = provider.Name,
                        ["providerLogo"] = provider.Logo,
                        ["providerKind"] = provider.Kind,
                    });
                }
                catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException or InvalidOperationException)
                {
                    // Einzelner Titel fehlt, der Rest bleibt.
                }
                finally
                {
                    gate.Release();
                }
            }

            async Task SeriesAsync(long id)
            {
                await gate.WaitAsync().ConfigureAwait(false);
                try
                {
                    using var detail = await TmdbGetAsync(key, $"tv/{id}?language={locale}&append_to_response=watch/providers").ConfigureAwait(false);
                    if (detail.Document is null)
                    {
                        return;
                    }

                    var root = detail.Document.RootElement;
                    if (!root.TryGetProperty("next_episode_to_air", out var next) || next.ValueKind != JsonValueKind.Object)
                    {
                        return;
                    }

                    var date = Text(next, "air_date");
                    var episode = next.TryGetProperty("episode_number", out var episodeValue) && episodeValue.ValueKind == JsonValueKind.Number ? episodeValue.GetInt32() : 0;
                    var season = next.TryGetProperty("season_number", out var seasonValue) && seasonValue.ValueKind == JsonValueKind.Number ? seasonValue.GetInt32() : 0;

                    // Nur Neues: eine neue Serie oder der Start einer neuen Staffel (keine einzelnen Wochenfolgen).
                    if (date.Length < 10 || episode != 1 || string.CompareOrdinal(date, from) < 0 || string.CompareOrdinal(date, to) > 0)
                    {
                        return;
                    }

                    var provider = Provider(root, region);
                    if (provider.Name.Length == 0 && root.TryGetProperty("networks", out var networks) && networks.ValueKind == JsonValueKind.Array && networks.GetArrayLength() > 0)
                    {
                        provider = (Text(networks[0], "name"), Text(networks[0], "logo_path"), "network");
                    }

                    entries.Add(new Dictionary<string, object?>
                    {
                        ["id"] = id,
                        ["media"] = "tv",
                        ["title"] = Text(root, "name"),
                        ["originalTitle"] = Text(root, "original_name"),
                        ["overview"] = Text(root, "overview"),
                        ["poster"] = Text(root, "poster_path"),
                        ["backdrop"] = Text(root, "backdrop_path"),
                        ["date"] = date[..10],
                        ["rating"] = root.TryGetProperty("vote_average", out var vote) && vote.ValueKind == JsonValueKind.Number ? vote.GetDouble() : 0,
                        ["fsk"] = string.Empty,
                        ["label"] = season <= 1 ? "Neue Serie" : $"Staffel {season}",
                        ["season"] = season,
                        ["provider"] = provider.Name,
                        ["providerLogo"] = provider.Logo,
                        ["providerKind"] = provider.Kind,
                    });
                }
                catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException or InvalidOperationException)
                {
                    // Einzelner Titel fehlt, der Rest bleibt.
                }
                finally
                {
                    gate.Release();
                }
            }

            await Task.WhenAll(movieIds.Take(20).Select(MovieAsync).Concat(tvIds.Take(40).Select(SeriesAsync))).ConfigureAwait(false);

            var json = JsonSerializer.Serialize(entries
                .OrderBy(entry => entry["date"] as string, StringComparer.Ordinal)
                .Take(30));
            TrailerCache[cacheKey] = (DateTime.UtcNow.AddHours(6), json);
            return Content(json, "application/json; charset=utf-8");
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or TaskCanceledException)
        {
            var failed = JsonSerializer.Serialize(new { error = 0 });
            TrailerCache[cacheKey] = (DateTime.UtcNow.AddMinutes(5), failed);
            return Content(failed, "application/json; charset=utf-8");
        }
    }

    private Task<TmdbResult> TmdbGetAsync(string key, string pathAndQuery) =>
        Tmdb.GetAsync(_httpClientFactory, key, pathAndQuery, HttpContext.RequestAborted);

    [HttpGet("config")]
    [AllowAnonymous]
    public ActionResult GetClientConfig()
    {
        var config = Plugin.Instance?.Configuration ?? new PluginConfiguration();
        var rowsMode = config.HomeRowsMode switch
        {
            "TvApp" or "Default" or "Custom" => config.HomeRowsMode,
            _ => config.UseTvAppRows ? "TvApp" : "Default"
        };
        var payload = new Dictionary<string, object?>
        {
            ["version"] = SkyfinTag.Version,
            ["cacheKey"] = SkyfinTag.CacheKey,
            ["disabled"] = !SkyfinState.IsEnabled(_pluginManager),
            ["homeEnabled"] = config.HomeEnabled,
            ["pagesEnabled"] = config.PagesEnabled,
            ["headerMode"] = config.HeaderMode.ToString(),
            ["sliderEnabled"] = config.HeaderMode == HeaderMode.Slider,
            ["sliderIntervalSeconds"] = Math.Clamp(config.SliderIntervalSeconds, 3, 120),
            ["sliderItemCount"] = Math.Clamp(config.SliderItemCount, 1, 50),
            ["sliderIncludeMovies"] = config.SliderIncludeMovies,
            ["sliderIncludeSeries"] = config.SliderIncludeSeries,
            ["sliderOnlyUnplayed"] = config.SliderOnlyUnplayed,
            ["hoverHeaderEnabled"] = config.HeaderMode != HeaderMode.None,
            ["hoverResumeSeconds"] = Math.Clamp(config.HoverResumeSeconds, 0, 120),
            ["useTvAppRows"] = rowsMode == "TvApp",
            ["homeRowsMode"] = rowsMode,
            ["homeRows"] = rowsMode == "Custom" ? config.HomeRowsJson ?? string.Empty : string.Empty,
            ["rowItemLimit"] = Math.Clamp(config.RowItemLimit, 5, 100),
            ["maxDaysNextUp"] = Math.Clamp(config.MaxDaysNextUp, 0, 3650),
            ["rewatchNextUp"] = config.RewatchNextUp,
            ["imageQuality"] = config.ImageQuality is "High" or "Original" ? config.ImageQuality : "Standard",
            ["resumeMinMinutes"] = Math.Clamp(config.ResumeMinMinutes, 0, 240),
            ["resumeMinPercent"] = Math.Clamp(config.ResumeMinPercent, 0, 95),
            ["resumeMaxPercent"] = config.ResumeMaxPercent is 0 ? 100 : Math.Clamp(config.ResumeMaxPercent, 5, 100),
            ["resumeMaxDays"] = Math.Clamp(config.ResumeMaxDays, 0, 3650),
            ["resumeTypes"] = config.ResumeTypes is "Movie" or "Episode" ? config.ResumeTypes : "All",
            ["homeClickToPlay"] = config.HomeClickToPlay,
            ["hideNativeHomeSections"] = config.HideNativeHomeSections,
            ["themeColors"] = config.ThemeColors.ToString(),
            ["customAccentColor"] = config.CustomAccentColor,
            ["customBackgroundColor"] = config.CustomBackgroundColor,
            ["customTextColor"] = config.CustomTextColor,
            ["cardRadius"] = Math.Clamp(config.CardRadius, 0, 32),
            ["cardSizePercent"] = Math.Clamp(config.CardSizePercent is 0 ? 100 : config.CardSizePercent, 70, 150),
            ["cardGapPercent"] = Math.Clamp(config.CardGapPercent is 0 ? 100 : config.CardGapPercent, 50, 200),
            ["heroSize"] = config.HeroSize is "Compact" or "Large" ? config.HeroSize : "Normal",
            ["backdropDimPercent"] = Math.Clamp(config.BackdropDimPercent, 0, 100),
            ["backdropBlur"] = Math.Clamp(config.BackdropBlur, 0, 30),
            ["fontFamily"] = FontValue(config.FontFamily, "Default"),
            ["fontHeading"] = FontValue(config.FontHeading, "Inherit"),
            ["fontMenu"] = FontValue(config.FontMenu, "Inherit"),
            ["genreCards"] = config.GenreCards is "Slices" or "CoverFlow" or "PosterFlow" or "PosterSlices" or "PosterWall" or "CoverWall" ? config.GenreCards : "Single",
            ["cardTitles"] = config.CardTitles is "Always" or "Never" ? config.CardTitles : "Auto",
            ["homeLayout"] = config.HomeLayout is "Banner" or "Compact" or "Cinema" ? config.HomeLayout : "Classic",
            ["nightMode"] = config.NightMode is "Time" or "System" ? config.NightMode : "Off",
            ["nightTheme"] = Enum.TryParse<ThemeColors>(config.NightTheme, out var night) && night != ThemeColors.Custom ? night.ToString() : "OledBlack",
            ["nightFrom"] = ClockValue(config.NightFrom, "20:00"),
            ["nightTo"] = ClockValue(config.NightTo, "07:00"),
            ["reduceMotion"] = config.ReduceMotion,
            ["backdropZoom"] = config.BackdropZoom,
            ["trailersEnabled"] = config.TrailersEnabled,
            ["heroTrailer"] = config.HeroTrailer,
            ["heroTrailerDelaySeconds"] = Math.Clamp(config.HeroTrailerDelaySeconds is 0 ? 5 : config.HeroTrailerDelaySeconds, 1, 60),
            ["heroTrailerMode"] = config.HeroTrailerMode is "Auto" ? "Auto" : "Hover",
            ["randomPicker"] = config.RandomPicker,
            ["cinemaRow"] = string.IsNullOrWhiteSpace(config.TmdbApiKey) ? "Off" : config.CinemaRow is "Top" or "Off" ? config.CinemaRow : "Bottom",
            ["cinemaRegion"] = NormalizeRegion(config.CinemaRegion),
            ["cinemaStreaming"] = config.CinemaStreaming,
            ["upcomingEpisodesRow"] = string.IsNullOrWhiteSpace(config.TmdbApiKey) ? "Off" : config.UpcomingEpisodesRow is "Bottom" or "Off" ? config.UpcomingEpisodesRow : "Top",
            ["externalRatings"] = config.RatingsSource != "Off" && (config.ActiveOmdbKey().Length > 0 || RatingsStore.Count > 0),
            ["myListRow"] = config.MyListRow is "Top" or "Bottom" ? config.MyListRow : "Off",
            ["newEpisodeBadge"] = config.NewEpisodeBadge,
            ["newBadgeDays"] = config.NewBadgeDays is 0 ? 14 : Math.Clamp(config.NewBadgeDays, 1, 90),
            ["cardPreview"] = config.CardPreview,
            ["keyboardShortcuts"] = config.KeyboardShortcuts,
            ["playerNextEpisodes"] = config.PlayerNextEpisodes,
            ["navStyle"] = config.NavStyle is "Top" or "Bottom" ? config.NavStyle : "Side",
            ["yearReview"] = config.YearReview,
            ["music"] = config.Music,
            ["musicMine"] = config.MusicMine,
            ["radio"] = config.Music && config.Radio,
            ["radioLyrics"] = config.RadioLyrics,
            ["spotify"] = config.SpotifyReady,
            ["podcasts"] = config.Music && config.Podcasts,
            ["mediathek"] = config.Mediathek,
            ["streamingHint"] = config.StreamingHint && !string.IsNullOrWhiteSpace(config.TmdbApiKey),
            ["streamsPlace"] = config.StreamsPlace is "Details" or "Off" ? config.StreamsPlace : "Header",
            ["streamsLook"] = config.StreamsLook is "Logo" ? "Logo" : "Full",
            ["radioCountry"] = config.RadioCountry is { Length: 2 } country && country.All(char.IsAsciiLetter) ? country.ToUpperInvariant() : string.Empty,
            ["groupRooms"] = config.GroupRooms,
            ["profiles"] = config.Profiles is "Admins" or "All",
            ["topRow"] = config.TopRow is "Top" or "Bottom" ? config.TopRow : "Off",
            ["sleepTimer"] = config.SleepTimer,
            ["wishes"] = config.Wishes && !string.IsNullOrWhiteSpace(config.TmdbApiKey),
            ["kidsMode"] = config.KidsMode is "On" or "Off" ? config.KidsMode : "Auto",
            ["kidsMaxAge"] = config.KidsMaxAge is 0 or 6 or 12 ? config.KidsMaxAge : 6,
            ["tmdbTrailers"] = !string.IsNullOrWhiteSpace(config.TmdbApiKey),
            ["groupRemakes"] = config.GroupRemakes,
            ["collectionNextUp"] = config.CollectionNextUp,
            ["movieCollections"] = config.MovieCollections && !string.IsNullOrWhiteSpace(config.TmdbApiKey),
            ["backdropStyle"] = config.BackdropStyle.ToString(),
            ["uiScalePercent"] = Math.Clamp(config.UiScalePercent is 0 ? 100 : config.UiScalePercent, 50, 200),
            ["showClock"] = config.ShowClock,
            ["showDate"] = config.ShowDate,
            ["dateTimeFormat"] = string.IsNullOrEmpty(config.DateTimeFormat) ? "EU" : config.DateTimeFormat,
            ["errorReports"] = config.ErrorReports is "Admins" or "Off" ? config.ErrorReports : "All",
            ["showLogos"] = config.ShowLogos,
            ["showOfficialRating"] = config.ShowOfficialRating,
            ["showCommunityRating"] = config.ShowCommunityRating,
            ["showCriticRating"] = config.ShowCriticRating,
            ["showTechBadges"] = config.ShowTechBadges,
            ["logoScalePercent"] = Math.Clamp(config.LogoScalePercent is 0 ? 100 : config.LogoScalePercent, 50, 200),
            ["uiLanguage"] = config.UiLanguage ?? string.Empty,
            ["languages"] = Languages,
            ["titleTranslation"] = TitleMode(config),
            ["metadataLanguages"] = MetadataLanguages(),
            ["themeMode"] = config.ThemeMode.ToString(),
            ["themeUrl"] = config.ThemeUrl,
            ["detailEnhancements"] = config.DetailEnhancements,
            ["customCss"] = config.CustomCss
        };

        Response.Headers.CacheControl = "no-cache";
        return Content(JsonSerializer.Serialize(payload), "application/json; charset=utf-8");
    }

    [HttpGet("status")]
    [Authorize(Policy = "RequiresElevation")]
    public ActionResult GetStatus()
    {
        var payload = new Dictionary<string, object?>
        {
            ["version"] = SkyfinTag.Version,
            ["lastMiddlewareInjection"] = InjectionStatus.LastMiddlewareInjection?.ToString("u"),
            ["filePatch"] = InjectionStatus.FilePatch
        };
        return Content(JsonSerializer.Serialize(payload), "application/json; charset=utf-8");
    }

    private ActionResult Resource(string fileName, string contentType, string cacheControl = "no-cache")
    {
        var entry = Cache.GetOrAdd(fileName, static name =>
        {
            var assembly = typeof(SkyfinController).Assembly;
            using var stream = assembly.GetManifestResourceStream($"{typeof(Plugin).Namespace}.Web.{name}");
            if (stream is null)
            {
                return (Array.Empty<byte>(), string.Empty);
            }

            using var memory = new MemoryStream();
            stream.CopyTo(memory);
            var data = memory.ToArray();
            var etag = "\"" + Convert.ToHexString(SHA256.HashData(data))[..16] + "\"";
            return (data, etag);
        });

        if (entry.Data.Length == 0)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = cacheControl;
        return File(entry.Data, contentType, lastModified: null, entityTag: new EntityTagHeaderValue(entry.ETag));
    }
}
