using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace Jellyfin.Plugin.Skyfin.Online;

public sealed class PodcastShow
{
    /// <summary>Nummer im Verzeichnis von Apple.</summary>
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("author")]
    public string Author { get; set; } = string.Empty;

    [JsonPropertyName("image")]
    public string Image { get; set; } = string.Empty;
}

public sealed class PodcastEpisode
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    /// <summary>Erschienen, als ISO-Datum; leer, wenn der Podcast keins nennt.</summary>
    [JsonPropertyName("date")]
    public string Date { get; set; } = string.Empty;

    /// <summary>Länge in Sekunden, 0: unbekannt.</summary>
    [JsonPropertyName("length")]
    public long Length { get; set; }

    [JsonPropertyName("url")]
    public string Url { get; set; } = string.Empty;

    [JsonPropertyName("image")]
    public string Image { get; set; } = string.Empty;
}

/// <summary>Eine angefangene oder gehörte Folge.</summary>
public sealed class PodcastHeard
{
    [JsonPropertyName("show")]
    public PodcastShow Show { get; set; } = new();

    [JsonPropertyName("episode")]
    public PodcastEpisode Episode { get; set; } = new();

    /// <summary>Stelle in Sekunden.</summary>
    [JsonPropertyName("position")]
    public long Position { get; set; }

    [JsonPropertyName("done")]
    public bool Done { get; set; }

    [JsonPropertyName("at")]
    public DateTime At { get; set; }
}

public sealed class PodcastPerson
{
    [JsonPropertyName("shows")]
    public List<PodcastShow> Shows { get; set; } = [];

    [JsonPropertyName("heard")]
    public Dictionary<string, PodcastHeard> Heard { get; set; } = [];
}

/// <summary>Abonnierte Podcasts und Hörstellen je Nutzer.</summary>
public sealed class PodcastStore(string path) : UserFile<PodcastPerson>(path)
{
    public const int MaxShows = 200;

    public const int MaxHeard = 500;
}

/// <summary>Liest den Feed eines Podcasts (RSS).</summary>
public static class PodcastFeed
{
    private const int MaxEpisodes = 300;

    private static readonly XNamespace Itunes = "http://www.itunes.com/dtds/podcast-1.0.dtd";

    private static readonly XNamespace Content = "http://purl.org/rss/1.0/modules/content/";

    private static readonly Regex Breaks = new(@"<\s*(br|/p|/li|/div)\b[^>]*>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex Tags = new("<[^>]+>", RegexOptions.CultureInvariant);

    private static readonly Regex Gaps = new(@"[ \t\u00a0]*\n\s*\n\s*", RegexOptions.CultureInvariant);

    /// <summary>Beschreibung und Folgen, neueste zuerst; null, wenn das kein Podcast ist.</summary>
    public static (string Text, List<PodcastEpisode> Episodes)? Read(byte[] data)
    {
        XElement? channel;
        try
        {
            using var reader = XmlReader.Create(new MemoryStream(data), new XmlReaderSettings { DtdProcessing = DtdProcessing.Ignore, XmlResolver = null, CheckCharacters = false });
            channel = XDocument.Load(reader).Root?.Element("channel");
        }
        catch (Exception ex) when (ex is XmlException or ArgumentException)
        {
            return null;
        }

        if (channel is null)
        {
            return null;
        }

        var list = new List<PodcastEpisode>();
        foreach (var item in channel.Elements("item"))
        {
            var sound = item.Elements("enclosure").FirstOrDefault(one => !((string?)one.Attribute("type") ?? "audio").StartsWith("video", StringComparison.OrdinalIgnoreCase));
            var url = ((string?)sound?.Attribute("url") ?? string.Empty).Trim();
            if (!Uri.TryCreate(url, UriKind.Absolute, out var address) || (address.Scheme != Uri.UriSchemeHttp && address.Scheme != Uri.UriSchemeHttps) || url.Length > 2000)
            {
                continue;
            }

            var key = (string?)item.Element("guid") ?? url;
            var image = ((string?)item.Element(Itunes + "image")?.Attribute("href") ?? string.Empty).Trim();
            list.Add(new PodcastEpisode
            {
                Id = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)))[..24].ToLowerInvariant(),
                Title = Short(Plain((string?)item.Element("title")), 300),
                Text = Short(Plain((string?)item.Element("description") ?? (string?)item.Element(Itunes + "summary") ?? (string?)item.Element(Content + "encoded")), 1500),
                Date = Date((string?)item.Element("pubDate")),
                Length = Length((string?)item.Element(Itunes + "duration")),
                Url = url,
                Image = image.StartsWith("http", StringComparison.OrdinalIgnoreCase) && image.Length <= 2000 ? image : string.Empty,
            });
        }

        var sorted = list.DistinctBy(one => one.Id).OrderByDescending(one => one.Date, StringComparer.Ordinal).Take(MaxEpisodes).ToList();
        return (Short(Plain((string?)channel.Element("description") ?? (string?)channel.Element(Itunes + "summary")), 2000), sorted);
    }

    /// <summary>„1:02:03“, „62:03“ oder Sekunden.</summary>
    public static long Length(string? text)
    {
        long sum = 0;
        foreach (var part in (text ?? string.Empty).Trim().Split(':'))
        {
            if (!double.TryParse(part, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var number) || number > 1_000_000)
            {
                return 0;
            }

            sum = (sum * 60) + (long)number;
        }

        return sum;
    }

    /// <summary>Datum aus dem Feed; Kürzel wie „EST“ statt einer Verschiebung kennt .NET nicht.</summary>
    private static string Date(string? text)
    {
        var plain = (text ?? string.Empty).Trim();
        foreach (var (name, shift) in new[] { ("EST", "-0500"), ("EDT", "-0400"), ("CST", "-0600"), ("CDT", "-0500"), ("MST", "-0700"), ("MDT", "-0600"), ("PST", "-0800"), ("PDT", "-0700"), ("CET", "+0100"), ("CEST", "+0200"), ("UTC", "+0000"), ("UT", "+0000") })
        {
            if (plain.EndsWith(" " + name, StringComparison.OrdinalIgnoreCase))
            {
                plain = plain[..^name.Length] + shift;
                break;
            }
        }

        return DateTimeOffset.TryParse(plain, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var date) ? date.UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture) : string.Empty;
    }

    private static string Plain(string? html) =>
        Gaps.Replace(WebUtility.HtmlDecode(Tags.Replace(Breaks.Replace((html ?? string.Empty).Replace("\r", string.Empty, StringComparison.Ordinal), "\n"), string.Empty)), "\n\n").Trim();

    private static string Short(string text, int max) => text.Length > max ? text[..max].TrimEnd() + " …" : text;
}
