using System.Globalization;

namespace Jellyfin.Plugin.Skyfin.Rooms;

/// <summary>
/// Die Untertitel eines Raums als WebVTT. Jellyfin muss sie oft erst aus der Videodatei herausholen, das kann bei großen Dateien
/// Minuten dauern. Deshalb läuft je Spur nur ein Abruf, und alle im Raum teilen sich das Ergebnis.
/// </summary>
public sealed class RoomSubtitles
{
    private const int MaxBytes = 10 * 1024 * 1024;

    private readonly Lock _gate = new();

    private readonly Dictionary<(Guid ItemId, int Index), Task<string>> _loaded = [];

    /// <summary>Beginnt den Abruf oder liefert den laufenden. Nach einem Fehler beginnt er von vorn.</summary>
    public Task<string> Get(IHttpClientFactory clients, RoomVideo video, int index, string token, CancellationToken ended)
    {
        lock (_gate)
        {
            var key = (video.ItemId, index);
            if (!_loaded.TryGetValue(key, out var task) || task.IsFaulted || task.IsCanceled)
            {
                _loaded[key] = task = LoadAsync(clients, video, index, token, ended);
            }

            return task;
        }
    }

    private static async Task<string> LoadAsync(IHttpClientFactory clients, RoomVideo video, int index, string token, CancellationToken ended)
    {
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromMinutes(10);
        client.MaxResponseContentBufferSize = MaxBytes;
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(video.Subtitles!, $"{index.ToString(CultureInfo.InvariantCulture)}/Stream.vtt"));
        request.Headers.TryAddWithoutValidation("Authorization", $"MediaBrowser Token=\"{token}\"");
        using var response = await client.SendAsync(request, ended).ConfigureAwait(false);
        // Ohne Adresse in der Meldung, sie könnte in Protokollen landen.
        return response.IsSuccessStatusCode
            ? await response.Content.ReadAsStringAsync(ended).ConfigureAwait(false)
            : throw new HttpRequestException($"Jellyfin antwortet mit {(int)response.StatusCode}", null, response.StatusCode);
    }
}
