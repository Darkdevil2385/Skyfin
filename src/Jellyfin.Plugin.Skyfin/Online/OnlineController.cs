using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Json;
using Jellyfin.Plugin.Skyfin.Configuration;
using Jellyfin.Plugin.Skyfin.Injection;
using Jellyfin.Plugin.Skyfin.Wishes;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Skyfin.Online;

/// <summary>Gemeinsames für Podcasts und Mediatheken: Nutzer, Antworten, Abfragen mit kurzem Gedächtnis.</summary>
public abstract class OnlineController : ControllerBase
{
    private const int MaxAnswer = 32 * 1024 * 1024;

    private static readonly ConcurrentDictionary<string, (DateTime Until, object Value)> Known = new();

    private readonly IHttpClientFactory _clients;

    private readonly IWishWorld _world;

    protected OnlineController(IHttpClientFactory clients, IWishWorld world)
    {
        _clients = clients;
        _world = world;
    }

    protected static PluginConfiguration Config => Plugin.Instance?.Configuration ?? new PluginConfiguration();

    protected Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    /// <summary>Konto mit Jugendschutz oder Kinderansicht (für alle oder, mit „kids=1“, für diesen Nutzer eingeschaltet): nur, was die Anbieter selbst für Kinder führen.</summary>
    protected bool Child => Config.KidsMode == "On" || Request.Query["kids"] == "1" || (_world.Find(Me)?.Restricted ?? true);

    /// <summary>Merkt sich eine Antwort eine Weile, damit nicht jeder Klick draußen nachfragt. null wird nicht gemerkt.</summary>
    protected static async Task<T?> RememberAsync<T>(string key, TimeSpan time, Func<Task<T?>> load)
        where T : class
    {
        if (Known.TryGetValue(key, out var known) && known.Until > DateTime.UtcNow)
        {
            return (T)known.Value;
        }

        var value = await load().ConfigureAwait(false);
        if (value is null)
        {
            return null;
        }

        if (Known.Count >= 300)
        {
            foreach (var old in Known.OrderBy(entry => entry.Value.Until).Take(150))
            {
                Known.TryRemove(old.Key, out _);
            }
        }

        Known[key] = (DateTime.UtcNow + time, value);
        return value;
    }

    /// <summary>
    /// Holt eine Antwort; null, wenn niemand antwortet oder sie zu groß ist. Mit [body] wird gefragt statt nur geholt.
    /// Meldet [enough], dass der Anfang reicht, bleibt der Rest liegen.
    /// </summary>
    protected async Task<byte[]?> LoadAsync(string url, string? body = null, Func<byte[], bool>? enough = null)
    {
        var cancel = HttpContext.RequestAborted;
        var client = _clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(20);
        try
        {
            using var request = new HttpRequestMessage(body is null ? HttpMethod.Get : HttpMethod.Post, url);
            request.Headers.UserAgent.Add(new ProductInfoHeaderValue("Skyfin", SkyfinTag.Version));
            if (body is not null)
            {
                request.Content = new StringContent(body, System.Text.Encoding.UTF8, "text/plain");
            }

            using var answer = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
            if (!answer.IsSuccessStatusCode || answer.Content.Headers.ContentLength > MaxAnswer)
            {
                return null;
            }

            await using var from = await answer.Content.ReadAsStreamAsync(cancel).ConfigureAwait(false);
            using var all = new MemoryStream();
            var part = new byte[81920];
            int count;
            while ((count = await from.ReadAsync(part, cancel).ConfigureAwait(false)) > 0)
            {
                if (all.Length + count > MaxAnswer)
                {
                    return null;
                }

                all.Write(part, 0, count);
                if (enough is not null && enough(all.ToArray()))
                {
                    break;
                }
            }

            return all.ToArray();
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or UriFormatException or InvalidOperationException || (ex is OperationCanceledException && !cancel.IsCancellationRequested))
        {
            return null;
        }
    }

    protected async Task<JsonDocument?> LoadJsonAsync(string url, string? body = null)
    {
        var bytes = await LoadAsync(url, body).ConfigureAwait(false);
        try
        {
            return bytes is null ? null : JsonDocument.Parse(bytes);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    protected static string Text(JsonElement entry, string name) =>
        entry.ValueKind == JsonValueKind.Object && entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : string.Empty;

    /// <summary>Eine Zahl, auch wenn sie als Text oder mit Nachkommastellen kommt.</summary>
    protected static long Number(JsonElement entry, string name) =>
        entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) ? (long)number
            : long.TryParse(Text(entry, name), out var parsed) ? parsed : 0;

    protected static bool Web(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) && url!.Length <= 2000;

    protected static string Cut(string? text, int max)
    {
        var trimmed = (text ?? string.Empty).Trim();
        return trimmed.Length > max ? trimmed[..max] : trimmed;
    }

    protected ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    protected ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }
}
