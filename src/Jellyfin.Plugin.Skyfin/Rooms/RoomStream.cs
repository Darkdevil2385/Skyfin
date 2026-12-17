using System.Globalization;
using System.Text;

namespace Jellyfin.Plugin.Skyfin.Rooms;

/// <summary>
/// Das von Jellyfin umgewandelte Video eines Raums. Jellyfin erzeugt es in Teilstücken, alle im Raum teilen sich eine Umwandlung.
/// Nach außen gibt es nur Nummern: Adressen und Zugangsschlüssel von Jellyfin bleiben auf dem Server.
/// </summary>
public sealed class RoomStream
{
    /// <summary>
    /// So weit dürfen Gäste vom Stand des Raums abweichen. Ein weit entferntes Teilstück ließe Jellyfin die Umwandlung dort neu starten,
    /// und der Film stünde bei allen.
    /// </summary>
    private const double Behind = 60;

    private const double Ahead = 120;

    private readonly HttpClient _client;

    private readonly string _token;

    private readonly Uri _init;

    private readonly List<(double Start, double Length, Uri Address)> _segments;

    private readonly SemaphoreSlim _initGate = new(1, 1);

    private byte[]? _initData;

    private RoomStream(HttpClient client, string token, Uri init, List<(double Start, double Length, Uri Address)> segments)
    {
        _client = client;
        _token = token;
        _init = init;
        _segments = segments;
        Playlist = CreatePlaylist(segments);
    }

    /// <summary>Die Liste der Teilstücke für den Player, mit eigenen Namen.</summary>
    public string Playlist { get; }

    /// <summary>Liest Jellyfins Liste der Teilstücke. Die Umwandlung beginnt erst mit dem ersten Abruf.</summary>
    public static async Task<RoomStream> LoadAsync(HttpClient client, Uri playlist, string token, CancellationToken cancellationToken)
    {
        using var response = await SendAsync(client, playlist, token, cancellationToken).ConfigureAwait(false);
        var text = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);

        Uri Resolve(string address)
        {
            var uri = new Uri(playlist, address);
            return uri.Authority == playlist.Authority && uri.Scheme == playlist.Scheme
                ? uri
                : throw new InvalidDataException("Teilstück liegt auf einem anderen Server");
        }

        Uri? init = null;
        var segments = new List<(double Start, double Length, Uri Address)>();
        double start = 0;
        double length = 0;
        foreach (var line in text.Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            if (line.StartsWith("#EXT-X-MAP:URI=\"", StringComparison.Ordinal))
            {
                init = Resolve(line.Split('"')[1]);
            }
            else if (line.StartsWith("#EXTINF:", StringComparison.Ordinal))
            {
                length = double.Parse(line["#EXTINF:".Length..].Split(',')[0], CultureInfo.InvariantCulture);
            }
            else if (line[0] != '#')
            {
                segments.Add((start, length, Resolve(line)));
                start += length;
            }
        }

        return init is not null && segments.Count > 0
            ? new RoomStream(client, token, init, segments)
            : throw new InvalidDataException("Liste der Teilstücke ist leer");
    }

    public bool Exists(int number) => number >= 0 && number < _segments.Count;

    public bool IsNear(int number, double position) =>
        _segments[number].Start + _segments[number].Length >= position - Behind && _segments[number].Start <= position + Ahead;

    /// <summary>
    /// Der gemeinsame Kopf aller Teilstücke. Bleibt im Speicher: Ist er bei Jellyfin gelöscht, finge die Umwandlung seinetwegen von vorn an.
    /// </summary>
    public async Task<byte[]> InitAsync(CancellationToken cancellationToken)
    {
        await _initGate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (_initData is null)
            {
                // Läuft auch weiter, wenn der Anfragende abbricht: Ein zweiter Abruf ließe die Umwandlung von vorn beginnen.
                using var response = await SendAsync(_client, _init, _token, CancellationToken.None).ConfigureAwait(false);
                _initData = await response.Content.ReadAsByteArrayAsync(CancellationToken.None).ConfigureAwait(false);
            }

            return _initData;
        }
        finally
        {
            _initGate.Release();
        }
    }

    public Task<HttpResponseMessage> SegmentAsync(int number, CancellationToken cancellationToken) =>
        SendAsync(_client, _segments[number].Address, _token, cancellationToken);

    private static async Task<HttpResponseMessage> SendAsync(HttpClient client, Uri address, string token, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, address);
        request.Headers.TryAddWithoutValidation("Authorization", $"MediaBrowser Token=\"{token}\"");
        var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
        if (response.IsSuccessStatusCode)
        {
            return response;
        }

        // Ohne Adresse in der Meldung, sie könnte in Protokollen landen.
        var status = response.StatusCode;
        response.Dispose();
        throw new HttpRequestException($"Jellyfin antwortet mit {(int)status}", null, status);
    }

    private static string CreatePlaylist(List<(double Start, double Length, Uri Address)> segments)
    {
        var text = new StringBuilder("#EXTM3U\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:")
            .Append(Math.Ceiling(segments.Max(s => s.Length)).ToString(CultureInfo.InvariantCulture))
            .Append("\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-MAP:URI=\"init.mp4\"\n");
        for (var i = 0; i < segments.Count; i++)
        {
            text.Append(CultureInfo.InvariantCulture, $"#EXTINF:{segments[i].Length:0.000000},\n{i}.mp4\n");
        }

        return text.Append("#EXT-X-ENDLIST\n").ToString();
    }
}
