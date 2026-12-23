using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Skyfin.Online;

/// <summary>Findet zur Seite einer Sendung das Vorschaubild („og:image“) und merkt sich dessen Adresse.</summary>
public static class MediathekImages
{
    private const int MaxKnown = 5000;

    private const int MaxHead = 1024 * 1024;

    /// <summary>Nur die Seiten der Sender selbst: Der Server fragt nicht nach beliebigen Adressen.</summary>
    private static readonly string[] Hosts =
    [
        "ardmediathek.de", "daserste.de", "tagesschau.de", "zdf.de", "zdfheute.de", "3sat.de", "arte.tv", "kika.de", "phoenix.de", "funk.net", "orf.at", "srf.ch", "dw.com",
        "wdr.de", "ndr.de", "br.de", "swr.de", "mdr.de", "hr.de", "rbb-online.de", "sr.de", "radiobremen.de",
    ];

    private static readonly Regex Tag = new(@"<meta\b[^>]*\b(?:property|name)\s*=\s*[""'](?:og|twitter):image(?::url|:secure_url)?[""'][^>]*>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex Content = new(@"\bcontent\s*=\s*(?:""([^""]+)""|'([^']+)')", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly ConcurrentDictionary<string, (DateTime Until, string Image)> Known = new();

    /// <summary>Nur wenige Seiten gleichzeitig, auch wenn viele Karten auf einmal zu sehen sind.</summary>
    private static readonly SemaphoreSlim Gate = new(8);

    public static bool Allowed(string? page) =>
        page is { Length: <= 2000 } && Uri.TryCreate(page, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp) && uri.IsDefaultPort
        && Hosts.Any(host => uri.Host.Equals(host, StringComparison.OrdinalIgnoreCase) || uri.Host.EndsWith("." + host, StringComparison.OrdinalIgnoreCase));

    /// <summary>[load] holt die Seite, bis die übergebene Prüfung zufrieden ist.</summary>
    public static async Task<string> FindAsync(string page, CancellationToken cancel, Func<Func<byte[], bool>, Task<byte[]?>> load)
    {
        if (Known.TryGetValue(page, out var known) && known.Until > DateTime.UtcNow)
        {
            return known.Image;
        }

        await Gate.WaitAsync(cancel).ConfigureAwait(false);
        try
        {
            if (Known.TryGetValue(page, out known) && known.Until > DateTime.UtcNow)
            {
                return known.Image;
            }

            // Eine träge Seite soll die anderen Karten nicht aufhalten.
            byte[]? bytes;
            try
            {
                bytes = await load(start => start.Length >= MaxHead || Tag.IsMatch(Encoding.UTF8.GetString(start))).WaitAsync(TimeSpan.FromSeconds(8), cancel).ConfigureAwait(false);
            }
            catch (TimeoutException)
            {
                bytes = null;
            }

            var image = bytes is null ? string.Empty : Read(Encoding.UTF8.GetString(bytes), page);
            if (Known.Count >= MaxKnown)
            {
                foreach (var old in Known.OrderBy(entry => entry.Value.Until).Take(MaxKnown / 5))
                {
                    Known.TryRemove(old.Key, out _);
                }
            }

            // Antwortet der Sender gerade nicht, später noch einmal fragen.
            Known[page] = (DateTime.UtcNow + (bytes is null ? TimeSpan.FromMinutes(10) : image.Length == 0 ? TimeSpan.FromHours(12) : TimeSpan.FromDays(14)), image);
            return image;
        }
        finally
        {
            Gate.Release();
        }
    }

    public static string Read(string html, string page)
    {
        foreach (Match tag in Tag.Matches(html))
        {
            var content = Content.Match(tag.Value);
            var text = WebUtility.HtmlDecode(content.Groups[1].Success ? content.Groups[1].Value : content.Groups[2].Value).Trim();
            if (content.Success && text.Length > 0 && !text.Contains("{{", StringComparison.Ordinal) && Uri.TryCreate(new Uri(page), text, out var uri) && uri.Scheme == Uri.UriSchemeHttps && uri.AbsoluteUri.Length <= 2000)
            {
                return Smaller(uri.AbsoluteUri);
            }
        }

        return string.Empty;
    }

    /// <summary>Die Vorschaubilder sind für ganze Bildschirme gemacht; für Karten reichen die kleineren Fassungen, die die Sender auch anbieten.</summary>
    private static string Smaller(string image)
    {
        var host = new Uri(image).Host;
        if (host == "www.ardmediathek.de")
        {
            return Regex.Replace(image, @"(?<=[?&]imwidth=)\d+", "640");
        }

        if (host is "www.zdf.de" or "www.zdfheute.de" or "www.3sat.de")
        {
            return Regex.Replace(image, @"~(?:1920x1080|1280x720)(?=$|\?)", "~768x432");
        }

        if (host == "epg-image.zdf.de")
        {
            return Regex.Replace(image, @"(?<=[?&]layout=)1920x1080\b", "768x432");
        }

        if (host == "api-cdn.arte.tv")
        {
            // Ohne eingebrannten Titel und Senderzeichen.
            return Regex.Replace(image, @"/1920x1080(?:\?.*)?$", "/940x530");
        }

        return host == "il.srgssr.ch" ? Regex.Replace(image, @"(?<=[?&]width=)960\b", "480") : image;
    }
}
