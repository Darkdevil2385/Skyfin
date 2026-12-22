using System.Text.Json;
using System.Text.Json.Serialization;

namespace Jellyfin.Plugin.Skyfin.Radio;

/// <summary>Ein Sender aus dem Verzeichnis von radio-browser.info, so knapp, wie Web und App ihn brauchen.</summary>
public sealed class Station
{
    /// <summary>Kennung beim Verzeichnis (stationuuid).</summary>
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>Adresse des Datenstroms, Wiedergabelisten schon aufgelöst.</summary>
    [JsonPropertyName("url")]
    public string Url { get; set; } = string.Empty;

    [JsonPropertyName("favicon")]
    public string Favicon { get; set; } = string.Empty;

    [JsonPropertyName("country")]
    public string Country { get; set; } = string.Empty;

    [JsonPropertyName("countryCode")]
    public string CountryCode { get; set; } = string.Empty;

    [JsonPropertyName("tags")]
    public string Tags { get; set; } = string.Empty;

    [JsonPropertyName("codec")]
    public string Codec { get; set; } = string.Empty;

    [JsonPropertyName("bitrate")]
    public int Bitrate { get; set; }

    [JsonPropertyName("hls")]
    public bool Hls { get; set; }
}

/// <summary>Lieblingssender je Nutzer, in einer Datei bei den Plugin-Einstellungen.</summary>
public sealed class RadioStore
{
    /// <summary>So viele Lieblingssender darf ein Nutzer haben.</summary>
    public const int MaxFavorites = 200;

    private static readonly JsonSerializerOptions Format = new() { WriteIndented = true };

    private readonly string _path;

    public RadioStore(string path)
    {
        _path = path;
        try
        {
            Favorites = File.Exists(path) ? JsonSerializer.Deserialize<Dictionary<Guid, List<Station>>>(File.ReadAllText(path)) ?? [] : [];
        }
        catch (JsonException)
        {
            Favorites = [];
        }
    }

    public Dictionary<Guid, List<Station>> Favorites { get; }

    /// <summary>Alles, was liest oder ändert, läuft nacheinander.</summary>
    public SemaphoreSlim Gate { get; } = new(1, 1);

    public void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var draft = _path + ".neu";
        File.WriteAllText(draft, JsonSerializer.Serialize(Favorites, Format));
        File.Move(draft, _path, true);
    }
}
