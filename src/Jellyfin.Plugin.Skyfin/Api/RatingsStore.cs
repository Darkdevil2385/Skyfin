using System.Globalization;
using System.Text.Json;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>
/// Wertungen von IMDb, Rotten Tomatoes und Metacritic nach IMDb-Nummer, dauerhaft in einer Datei.
/// Jellyfin legt jede Antwort von OMDb für höchstens 30 Tage in seinem Cache ab. Skyfin übernimmt die Zahlen von dort,
/// ohne selbst abzufragen; mit eigenem Schlüssel kommen fehlende Titel über OMDb dazu. Abgelaufene Einträge bleiben
/// erhalten: Sie werden weiter gezeigt, bis es neuere gibt.
/// </summary>
public static class RatingsStore
{
    private const int MaxEntries = 50000;

    private static readonly object Sync = new();

    private static Dictionary<string, Entry>? _entries;

    private static DateTime _saved = DateTime.MinValue;

    private static bool _dirty;

    /// <summary>Eine Antwort, ihr Ablaufdatum und der Stand der Zahlen.</summary>
    public sealed record Entry(DateTime Expires, string Json, DateTime Saved = default);

    private static string? FilePath => Plugin.Instance is { DataPath.Length: > 0 } plugin ? Path.Combine(plugin.DataPath, "ratings.json") : null;

    /// <summary>Anzahl der Titel mit gespeicherten Wertungen.</summary>
    public static int Count
    {
        get
        {
            lock (Sync)
            {
                return Load().Count;
            }
        }
    }

    /// <summary>
    /// Antwort zu einer IMDb-Nummer oder <c>null</c>. Fehlt sie oder ist sie abgelaufen, wird zuerst in Jellyfins Cache
    /// nachgesehen. <c>Fresh</c> ist falsch, wenn es nur eine abgelaufene gibt.
    /// </summary>
    public static (string Json, bool Fresh)? Get(string imdb)
    {
        var entry = Find(imdb);
        if (entry is null || entry.Expires <= DateTime.UtcNow)
        {
            if (Plugin.Instance is { } plugin && ImportFile(Path.Combine(plugin.OmdbCachePath, imdb + ".json")) > 0)
            {
                Save(force: false);
                entry = Find(imdb);
            }
        }

        return entry is null ? null : (entry.Json, entry.Expires > DateTime.UtcNow);
    }

    /// <summary>Merkt sich eine Antwort von OMDb. Auf die Platte geschrieben wird höchstens alle zehn Sekunden.</summary>
    public static void Set(string imdb, JsonElement root)
    {
        Put(imdb, root, DateTime.UtcNow, keepExisting: false);
        Save(force: false);
    }

    /// <summary>Übernimmt alle Wertungen aus Jellyfins OMDb-Cache und speichert sie. Liefert die Zahl der neuen oder erneuerten Titel.</summary>
    public static int ImportFolder(string folder, IProgress<double>? progress, CancellationToken cancellationToken)
    {
        var added = 0;
        try
        {
            if (Directory.Exists(folder))
            {
                // Titel vor Staffeln: Die Einzeldatei einer Folge enthält mehr als die Liste der Staffel.
                var files = Directory.GetFiles(folder, "tt*.json").OrderBy(file => file.Contains("_season_", StringComparison.Ordinal)).ToArray();
                for (var i = 0; i < files.Length; i++)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    added += ImportFile(files[i]);
                    progress?.Report(100d * (i + 1) / files.Length);
                }
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Ordner nicht lesbar: Es bleibt bei den vorhandenen Einträgen.
        }
        finally
        {
            Save(force: true);
        }

        return added;
    }

    private static int ImportFile(string path)
    {
        try
        {
            var file = new FileInfo(path);
            if (!file.Exists)
            {
                return 0;
            }

            using var document = JsonDocument.Parse(File.ReadAllText(path));
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return 0;
            }

            if (Property(root, "Episodes") is { ValueKind: JsonValueKind.Array } episodes)
            {
                return episodes.EnumerateArray().Count(episode =>
                    episode.ValueKind == JsonValueKind.Object
                    && Text(episode, "imdbID") is { Length: > 4 } id
                    && Put(id, episode, file.LastWriteTimeUtc, keepExisting: true));
            }

            return Put(Path.GetFileNameWithoutExtension(path), root, file.LastWriteTimeUtc, keepExisting: false) ? 1 : 0;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            // Jellyfin schreibt die Datei womöglich gerade: beim nächsten Durchlauf.
            return 0;
        }
    }

    private static bool Put(string imdb, JsonElement root, DateTime saved, bool keepExisting)
    {
        double? tomatoes = null;
        if (Property(root, "Ratings") is { ValueKind: JsonValueKind.Array } ratings)
        {
            foreach (var rating in ratings.EnumerateArray())
            {
                if (rating.ValueKind == JsonValueKind.Object && Text(rating, "Source").Equals("Rotten Tomatoes", StringComparison.OrdinalIgnoreCase))
                {
                    tomatoes = Number(Text(rating, "Value").TrimEnd('%'));
                }
            }
        }

        var score = Number(Text(root, "imdbRating"));
        var metacritic = Number(Text(root, "Metascore"));
        var empty = score is null && tomatoes is null && metacritic is null;
        var json = JsonSerializer.Serialize(new Dictionary<string, object?>
        {
            ["imdb"] = score,
            ["votes"] = Number(Text(root, "imdbVotes").Replace(",", string.Empty, StringComparison.Ordinal)),
            ["tomatoes"] = tomatoes,
            ["metacritic"] = metacritic
        });

        // Ältere Titel ändern sich kaum noch. Ohne jede Wertung (noch nicht erschienen) lieber bald wieder nachsehen.
        var year = LastYear(Text(root, "Year"));
        var days = empty || year is null || year >= DateTime.UtcNow.Year - 1 ? 7 : 90;

        lock (Sync)
        {
            var entries = Load();
            if (entries.TryGetValue(imdb, out var existing))
            {
                // Nichts Neueres, oder eine leere Antwort gegen vorhandene Zahlen: behalten.
                if (saved <= existing.Saved || (keepExisting && existing.Expires > DateTime.UtcNow))
                {
                    return false;
                }

                if (empty)
                {
                    entries[imdb] = existing with { Expires = saved.AddDays(days), Saved = saved };
                    _dirty = true;
                    return false;
                }
            }
            else if (empty && Plugin.Instance?.Configuration.ActiveOmdbKey() is not { Length: > 0 })
            {
                return false;
            }

            entries[imdb] = new Entry(saved.AddDays(days), json, saved);
            _dirty = true;
            return true;
        }
    }

    private static Entry? Find(string imdb)
    {
        lock (Sync)
        {
            return Load().GetValueOrDefault(imdb);
        }
    }

    private static void Save(bool force)
    {
        lock (Sync)
        {
            var path = FilePath;
            if (!_dirty || path is null || (!force && DateTime.UtcNow - _saved < TimeSpan.FromSeconds(10)))
            {
                return;
            }

            _saved = DateTime.UtcNow;
            var entries = Load();
            if (entries.Count > MaxEntries)
            {
                _entries = entries = entries.OrderByDescending(entry => entry.Value.Saved)
                    .Take(MaxEntries)
                    .ToDictionary(entry => entry.Key, entry => entry.Value, StringComparer.Ordinal);
            }

            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(entries));
                File.Move(path + ".tmp", path, overwrite: true);
                _dirty = false;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Nicht schreibbar: Die Wertungen gelten dann bis zum nächsten Neustart.
            }
        }
    }

    private static Dictionary<string, Entry> Load()
    {
        if (_entries is not null)
        {
            return _entries;
        }

        try
        {
            var path = FilePath;
            if (path is not null && File.Exists(path))
            {
                _entries = JsonSerializer.Deserialize<Dictionary<string, Entry>>(File.ReadAllText(path));
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            // Beschädigte Datei: neu anfangen.
        }

        return _entries ??= new Dictionary<string, Entry>(StringComparer.Ordinal);
    }

    /// <summary>Feld ohne Rücksicht auf Groß- und Kleinschreibung: Jellyfin schreibt die Antwort neu, nicht im Original.</summary>
    private static JsonElement? Property(JsonElement entry, string name)
    {
        foreach (var property in entry.EnumerateObject())
        {
            if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
            {
                return property.Value;
            }
        }

        return null;
    }

    private static string Text(JsonElement entry, string name) =>
        Property(entry, name) is { ValueKind: JsonValueKind.String } value ? value.GetString() ?? string.Empty : string.Empty;

    private static double? Number(string text) =>
        double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) && double.IsFinite(number) ? number : null;

    /// <summary>Letztes Jahr einer Angabe wie „2008–2012“. Läuft eine Serie noch („2019–“), gibt es keines.</summary>
    private static int? LastYear(string text)
    {
        text = text.Trim();
        return text.Length >= 4 && int.TryParse(text[^4..], NumberStyles.None, CultureInfo.InvariantCulture, out var year) ? year : null;
    }
}
