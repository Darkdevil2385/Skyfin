using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>
/// Titel, Beschreibungen, Plakate und Logos in einer anderen Sprache als der der Bibliothek. Jellyfin speichert je Titel
/// nur eine Sprache; die übrigen holt Skyfin einmal von TMDb und behält sie in einer Datei je Sprache.
/// An der Bibliothek ändert sich nichts.
/// </summary>
public static class TitleStore
{
    private static readonly ConcurrentDictionary<string, Book> Books = new(StringComparer.Ordinal);

    private static readonly Dictionary<string, Task> Running = new(StringComparer.Ordinal);

    private static readonly SemaphoreSlim Slots = new(8);

    private static DateTime _blockedUntil = DateTime.MinValue;

    /// <summary>Texte einer Folge.</summary>
    public sealed record EpisodeText(string Name, string Overview);

    /// <summary>Ein Film, eine Serie, eine Staffel oder eine Filmreihe. Ohne <c>Name</c> gibt es keine Übersetzung.</summary>
    public sealed record Entry(DateTime Expires, string Name, string Overview, string Tagline, string Poster, string Logo, Dictionary<int, EpisodeText>? Episodes = null);

    /// <summary>Alle gespeicherten Titel einer Sprache.</summary>
    private sealed class Book(string path)
    {
        public ConcurrentDictionary<string, Entry> Entries { get; } = Read(path);

        /// <summary>Welcher Eintrag der Bibliothek zu welchem Titel gehört; nur für die Suche.</summary>
        public ConcurrentDictionary<Guid, string> Items { get; } = new();

        public DateTime LastFill { get; set; } = DateTime.MinValue;

        private readonly object _sync = new();

        private DateTime _saved = DateTime.UtcNow;

        private static ConcurrentDictionary<string, Entry> Read(string path)
        {
            try
            {
                if (File.Exists(path) && JsonSerializer.Deserialize<Dictionary<string, Entry>>(File.ReadAllText(path)) is { } stored)
                {
                    return new ConcurrentDictionary<string, Entry>(stored, StringComparer.Ordinal);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
            {
                // Datei unlesbar: neu anlegen, TMDb liefert alles noch einmal.
            }

            return new ConcurrentDictionary<string, Entry>(StringComparer.Ordinal);
        }

        /// <summary>Schreibt höchstens alle 20 Sekunden, am Ende eines Durchlaufs sofort.</summary>
        public void Save(bool force)
        {
            lock (_sync)
            {
                if (!force && DateTime.UtcNow - _saved < TimeSpan.FromSeconds(20))
                {
                    return;
                }

                _saved = DateTime.UtcNow;
                try
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(new Dictionary<string, Entry>(Entries)));
                    File.Move(path + ".tmp", path, overwrite: true);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    // Nicht beschreibbar: Die Titel gelten bis zum Neustart.
                }
            }
        }
    }

    private static Book Open(string language) =>
        Books.GetOrAdd(language, static name => new Book(Path.Combine(Plugin.Instance?.DataPath ?? Path.GetTempPath(), $"titles-{name}.json")));

    /// <summary>Sprache, in der Jellyfin einen Eintrag eingelesen hat.</summary>
    private static bool Speaks(BaseItem item, string language) =>
        (item.GetPreferredMetadataLanguage() ?? "en").StartsWith(language, StringComparison.OrdinalIgnoreCase);

    private static string? Tmdb(BaseItem? item) =>
        item?.GetProviderId(MetadataProvider.Tmdb) is { Length: > 0 and < 13 } id && id.All(char.IsAsciiDigit) ? id : null;

    private static string? KeyOf(BaseItem item) => item switch
    {
        Movie => Tmdb(item) is { } id ? "movie/" + id : null,
        Series => Tmdb(item) is { } id ? "tv/" + id : null,
        Season { IndexNumber: { } number } season => Tmdb(season.Series) is { } id ? $"tv/{id}/season/{number}" : null,
        Episode { ParentIndexNumber: { } number } episode => Tmdb(episode.Series) is { } id ? $"tv/{id}/season/{number}" : null,
        BoxSet => Tmdb(item) is { } id ? "collection/" + id : null,
        _ => null
    };

    /// <summary>
    /// Übersetzungen zu Einträgen der Bibliothek. Was noch nicht gespeichert ist, wird bei TMDb geholt; nach
    /// <paramref name="patience"/> kommt die Antwort trotzdem, der Rest steht dann in <c>pending</c>.
    /// </summary>
    public static async Task<(Dictionary<string, object> Items, List<string> Pending)> GetAsync(
        IReadOnlyList<string> ids, string language, string apiKey, ILibraryManager library, IHttpClientFactory clients, TimeSpan patience)
    {
        var book = Open(language);
        var wanted = new Dictionary<string, (string Key, BaseItem Item)>(StringComparer.Ordinal);
        foreach (var id in ids)
        {
            if (Guid.TryParse(id, out var guid) && library.GetItemById(guid) is { } item && !Speaks(item, language) && KeyOf(item) is { } key)
            {
                wanted[id] = (key, item);
                // Zu Staffeln und Folgen gehört die Serie: ihr Name, Plakat und Logo stehen auf denselben Karten.
                var series = (item as Season)?.Series ?? (item as Episode)?.Series;
                if (series is not null && KeyOf(series) is { } seriesKey)
                {
                    wanted.TryAdd(series.Id.ToString("N", CultureInfo.InvariantCulture), (seriesKey, series));
                }
            }
        }

        var tasks = new List<Task>();
        foreach (var (key, item) in wanted.Values.DistinctBy(entry => entry.Key))
        {
            if (item is Movie or Series)
            {
                book.Items[item.Id] = key;
            }

            var known = book.Entries.TryGetValue(key, out var entry);
            if (!known || entry!.Expires <= DateTime.UtcNow)
            {
                var task = FetchOnce(book, key, language, apiKey, clients);
                if (!known)
                {
                    tasks.Add(task);
                }
            }
        }

        if (tasks.Count > 0)
        {
            await Task.WhenAny(Task.WhenAll(tasks), Task.Delay(patience)).ConfigureAwait(false);
        }

        Fill(book, language, apiKey, library, clients);

        var result = new Dictionary<string, object>(StringComparer.Ordinal);
        var pending = new List<string>();
        foreach (var (id, (key, item)) in wanted)
        {
            if (!book.Entries.TryGetValue(key, out var entry))
            {
                pending.Add(id);
                continue;
            }

            if (item is Episode episode)
            {
                EpisodeText? text = null;
                if (episode.IndexNumber is { } number)
                {
                    entry.Episodes?.TryGetValue(number, out text);
                }

                result[id] = new { name = text?.Name ?? string.Empty, overview = text?.Overview ?? string.Empty, season = entry.Name };
            }
            else if (entry.Name.Length > 0)
            {
                result[id] = new { name = entry.Name, overview = entry.Overview, tagline = entry.Tagline, poster = entry.Poster, logo = entry.Logo };
            }
        }

        return (result, pending);
    }

    /// <summary>Filme und Serien, deren übersetzter Name den Suchbegriff enthält.</summary>
    public static List<Guid> Search(string term, string language)
    {
        var book = Open(language);
        var compare = CultureInfo.InvariantCulture.CompareInfo;
        return book.Items
            .Where(item => book.Entries.TryGetValue(item.Value, out var entry)
                && compare.IndexOf(entry.Name, term, CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) >= 0)
            .Select(item => item.Key)
            .Take(60)
            .ToList();
    }

    /// <summary>Holt die ganze Bibliothek im Hintergrund, beim ersten Aufruf einer Sprache und danach alle zwölf Stunden.</summary>
    private static void Fill(Book book, string language, string apiKey, ILibraryManager library, IHttpClientFactory clients)
    {
        lock (book)
        {
            if (DateTime.UtcNow - book.LastFill < TimeSpan.FromHours(12) || DateTime.UtcNow < _blockedUntil)
            {
                return;
            }

            book.LastFill = DateTime.UtcNow;
        }

        _ = Task.Run(async () =>
        {
            try
            {
                var items = library.GetItemList(new InternalItemsQuery
                {
                    IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Series, BaseItemKind.Season, BaseItemKind.BoxSet],
                    Recursive = true
                });
                foreach (var item in items)
                {
                    if (Speaks(item, language) || KeyOf(item) is not { } key)
                    {
                        continue;
                    }

                    if (item is Movie or Series)
                    {
                        book.Items[item.Id] = key;
                    }

                    if (book.Entries.TryGetValue(key, out var entry) && entry.Expires > DateTime.UtcNow)
                    {
                        continue;
                    }

                    if (DateTime.UtcNow < _blockedUntil)
                    {
                        // TMDb lehnt gerade ab: in einer Viertelstunde darf der nächste Aufruf weitermachen.
                        book.LastFill = DateTime.UtcNow.AddHours(-12).AddMinutes(15);
                        break;
                    }

                    // Nacheinander: Was gerade jemand sehen will, kommt auf den übrigen Plätzen vorher dran.
                    await FetchOnce(book, key, language, apiKey, clients).ConfigureAwait(false);
                }
            }
            catch (Exception)
            {
                // Bibliothek wird gerade eingelesen o. Ä.: Einzelne Titel kommen weiter bei Bedarf.
            }
            finally
            {
                book.Save(force: true);
            }
        });
    }

    private static Task FetchOnce(Book book, string key, string language, string apiKey, IHttpClientFactory clients)
    {
        var name = language + ":" + key;
        lock (Running)
        {
            return Running.TryGetValue(name, out var running) ? running : Running[name] = Task.Run(() => FetchAndStoreAsync(name));
        }

        async Task FetchAndStoreAsync(string entryName)
        {
            await Slots.WaitAsync().ConfigureAwait(false);
            try
            {
                if (DateTime.UtcNow >= _blockedUntil && await FetchAsync(key, language, apiKey, clients).ConfigureAwait(false) is { } entry)
                {
                    book.Entries[key] = entry;
                    book.Save(force: false);
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or IOException or OperationCanceledException or InvalidOperationException)
            {
                // TMDb nicht erreichbar: beim nächsten Aufruf noch einmal.
            }
            finally
            {
                Slots.Release();
                lock (Running)
                {
                    Running.Remove(entryName);
                }
            }
        }
    }

    private static async Task<Entry?> FetchAsync(string key, string language, string apiKey, IHttpClientFactory clients)
    {
        var locale = language switch { "en" => "en-US", "de" => "de-DE", _ => language };
        // 32 Hex-Zeichen = klassischer v3-Schlüssel, alles andere ist ein v4-Token.
        var isV3 = apiKey.Length == 32 && apiKey.All(char.IsAsciiHexDigit);
        var season = key.Contains("/season/", StringComparison.Ordinal);
        var images = season || key.StartsWith("collection/", StringComparison.Ordinal) ? string.Empty : $"&append_to_response=images&include_image_language={language}";
        using var request = new HttpRequestMessage(HttpMethod.Get, $"https://api.themoviedb.org/3/{key}?language={locale}{images}{(isV3 ? "&api_key=" + apiKey : string.Empty)}");
        if (!isV3)
        {
            request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", apiKey);
        }

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        using var response = await clients.CreateClient().SendAsync(request, timeout.Token).ConfigureAwait(false);
        var status = (int)response.StatusCode;
        if (status == 404)
        {
            return new Entry(DateTime.UtcNow.AddDays(14), string.Empty, string.Empty, string.Empty, string.Empty, string.Empty);
        }

        if (!response.IsSuccessStatusCode)
        {
            // Falscher Schlüssel: länger warten. Zu viele Anfragen: nur kurz.
            _blockedUntil = DateTime.UtcNow.AddSeconds(status is 401 or 403 ? 900 : 10);
            return null;
        }

        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(timeout.Token).ConfigureAwait(false));
        var root = document.RootElement;
        var name = Text(root, "title") is { Length: > 0 } title ? title : Text(root, "name");
        var original = Text(root, "original_title") is { Length: > 0 } first ? first : Text(root, "original_name");
        var overview = Text(root, "overview");
        var foreign = Text(root, "original_language") is { Length: > 0 } spoken && spoken != language;
        if (!season && overview.Length == 0 && foreign && name == original)
        {
            // TMDb füllt fehlende Übersetzungen mit dem Originaltitel auf: Dann ist der Titel der Bibliothek besser.
            name = string.Empty;
        }

        Dictionary<int, EpisodeText>? episodes = null;
        if (season && root.TryGetProperty("episodes", out var list) && list.ValueKind == JsonValueKind.Array)
        {
            episodes = [];
            foreach (var episode in list.EnumerateArray())
            {
                if (episode.TryGetProperty("episode_number", out var number) && number.TryGetInt32(out var index))
                {
                    episodes[index] = new EpisodeText(Text(episode, "name"), Text(episode, "overview"));
                }
            }
        }

        var logo = string.Empty;
        if (root.TryGetProperty("images", out var media) && media.TryGetProperty("logos", out var logos) && logos.ValueKind == JsonValueKind.Array)
        {
            logo = logos.EnumerateArray()
                .Where(entry => Text(entry, "iso_639_1") == language && Text(entry, "file_path").EndsWith(".png", StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(entry => entry.TryGetProperty("vote_average", out var votes) && votes.TryGetDouble(out var value) ? value : 0)
                .Select(entry => Text(entry, "file_path"))
                .FirstOrDefault() ?? string.Empty;
        }

        // Staffeln laufen noch, Filme ändern sich kaum.
        var days = season ? 7 : key.StartsWith("movie/", StringComparison.Ordinal) ? 90 : 30;
        return new Entry(DateTime.UtcNow.AddDays(days), name, overview, Text(root, "tagline"), Text(root, "poster_path"), logo, episodes);
    }

    private static string Text(JsonElement entry, string name) =>
        entry.ValueKind == JsonValueKind.Object && entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? string.Empty : string.Empty;
}
