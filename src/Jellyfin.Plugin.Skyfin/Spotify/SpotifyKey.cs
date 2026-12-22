using System.Text.Json;
using System.Text.Json.Serialization;
using Jellyfin.Plugin.Skyfin.Configuration;

namespace Jellyfin.Plugin.Skyfin.Spotify;

/// <summary>Ein Zugang zur Spotify Web API: eine App aus dem Entwicklerportal.</summary>
public sealed record SpotifyKey(
    [property: JsonPropertyName("name")] string? Name,
    [property: JsonPropertyName("id")] string? Id,
    [property: JsonPropertyName("secret")] string? Secret)
{
    /// <summary>Alle vollständigen Zugänge, der aus den Hauptfeldern zuerst; jede Client ID nur einmal.</summary>
    public static IReadOnlyList<SpotifyKey> All(PluginConfiguration config)
    {
        SpotifyKey?[] more = [];
        try
        {
            more = string.IsNullOrWhiteSpace(config.SpotifyKeysJson) ? [] : JsonSerializer.Deserialize<SpotifyKey?[]>(config.SpotifyKeysJson) ?? [];
        }
        catch (JsonException)
        {
            // Von Hand verändert und unlesbar: Der erste Zugang gilt trotzdem.
        }

        return more.Prepend(new SpotifyKey(config.SpotifyKeyName, config.SpotifyClientId, config.SpotifyClientSecret))
            .OfType<SpotifyKey>()
            .Select(key => new SpotifyKey(key.Name?.Trim() ?? string.Empty, key.Id?.Trim() ?? string.Empty, key.Secret?.Trim() ?? string.Empty))
            .Where(key => key.Id!.Length > 0 && key.Secret!.Length > 0)
            .DistinctBy(key => key.Id)
            .ToList();
    }
}
