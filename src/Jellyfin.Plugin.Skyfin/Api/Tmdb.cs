using System.Text.Json;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>Antwort von TMDb; bei einem Fehlerstatus ist <c>Document</c> leer.</summary>
internal sealed record TmdbResult(int Status, JsonDocument? Document) : IDisposable
{
    public void Dispose() => Document?.Dispose();
}

internal static class Tmdb
{
    public static async Task<TmdbResult> GetAsync(IHttpClientFactory clients, string key, string pathAndQuery, CancellationToken cancel)
    {
        // 32 Hex-Zeichen = klassischer v3-Schlüssel, alles andere ist ein v4-Token.
        var isV3 = key.Length == 32 && key.All(char.IsAsciiHexDigit);
        var url = "https://api.themoviedb.org/3/" + pathAndQuery + (isV3 ? "&api_key=" + key : string.Empty);
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (!isV3)
        {
            request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", key);
        }

        using var response = await clients.CreateClient().SendAsync(request, cancel).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return new TmdbResult((int)response.StatusCode, null);
        }

        return new TmdbResult(200, JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancel).ConfigureAwait(false)));
    }
}
