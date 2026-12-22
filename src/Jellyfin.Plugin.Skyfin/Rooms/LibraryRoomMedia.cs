using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;

namespace Jellyfin.Plugin.Skyfin.Rooms;

/// <summary>Videos aus der Jellyfin-Bibliothek, mit den Rechten des Nutzers, der den Raum öffnet.</summary>
public sealed class LibraryRoomMedia : IRoomMedia
{
    private readonly ILibraryManager _library;

    private readonly IUserManager _users;

    private readonly IMediaSourceManager _sources;

    private readonly ITranscodeManager _transcodes;

    private readonly IServerApplicationHost _host;

    public LibraryRoomMedia(
        ILibraryManager library,
        IUserManager users,
        IMediaSourceManager sources,
        ITranscodeManager transcodes,
        IServerApplicationHost host)
    {
        _library = library;
        _users = users;
        _sources = sources;
        _transcodes = transcodes;
        _host = host;
    }

    public bool Enabled => Plugin.Instance?.Configuration.GroupRooms == true;

    private static int Megabits => Math.Clamp(Plugin.Instance?.Configuration.GroupRoomMegabits ?? 6, 1, 40);

    public RoomVideo? Find(Guid itemId, Guid userId, RoomTrack? audio = null, RoomTrack? burned = null)
    {
        var item = _library.GetItemById<Video>(itemId, userId);
        if (item is null || _users.GetUserById(userId) is not { } user)
        {
            return null;
        }

        var sources = _sources.GetStaticMediaSources(item, false, user);
        var source = sources.FirstOrDefault(s => Guid.TryParse(s.Id, out var id) && id == item.Id) ?? sources.FirstOrDefault();
        if (source is null)
        {
            return null;
        }

        var title = TitleOf(item);
        var tracks = source.MediaStreams
            .Where(s => s.Type is MediaStreamType.Audio or MediaStreamType.Subtitle)
            .Select(s => new RoomTrack(
                s.Index,
                s.Type == MediaStreamType.Audio ? "audio" : s.IsTextSubtitleStream ? "text" : "image",
                s.DisplayTitle ?? s.Language ?? s.Index.ToString(CultureInfo.InvariantCulture),
                s.Language))
            .ToList();
        var sound = RoomTrack.Match(tracks, audio)
            ?? tracks.Find(t => t.Kind == "audio" && t.Index == source.DefaultAudioStreamIndex)
            ?? tracks.Find(t => t.Kind == "audio");
        var picture = RoomTrack.Match(tracks, burned);

        var video = picture is null && DirectType(item, source, sound) is { } type
            ? new RoomVideo(title, item.Path, type)
            : Converted(title, item, source, sound, picture);
        return video with
        {
            ItemId = item.Id,
            PosterId = item is Episode { SeriesId: var series } && series != Guid.Empty ? series : item.Id,
            Rating = item.OfficialRatingForComparison,
            Tracks = tracks,
            Audio = sound,
            Burned = picture,
            Subtitles = new Uri($"{Server}/Videos/{item.Id:N}/{Uri.EscapeDataString(source.Id)}/Subtitles/")
        };
    }

    private string Server => _host.GetApiUrlForLocalAccess(IPAddress.Loopback, false).TrimEnd('/');

    public bool Visible(Guid itemId, Guid userId) => _library.GetItemById<Video>(itemId, userId) is not null;

    public RoomUser? User(Guid userId) =>
        _users.GetUserById(userId) is { } user ? new RoomUser(user.Username, user.ProfileImage?.Path is { } path && File.Exists(path) ? path : null) : null;

    public RoomNext? Next(Guid itemId, Guid userId)
    {
        if (_library.GetItemById<Video>(itemId, userId) is not Episode { ParentIndexNumber: { } season, IndexNumber: { } number } episode
            || _users.GetUserById(userId) is not { } user)
        {
            return null;
        }

        // Eine Datei kann mehrere Folgen enthalten.
        var last = episode.IndexNumberEnd ?? number;
        var next = _library.GetItemList(new InternalItemsQuery(user)
        {
            AncestorIds = [episode.SeriesId],
            IncludeItemTypes = [BaseItemKind.Episode],
            IsVirtualItem = false,
            Recursive = true
        })
            .OfType<Episode>()
            // Nach einer normalen Staffel nicht bei den Extras (Staffel 0) landen und umgekehrt.
            .Where(e => e.ParentIndexNumber is { } s && e.IndexNumber is { } n && (s == season ? n > last : s > season && season > 0))
            .MinBy(e => (e.ParentIndexNumber, e.IndexNumber));
        return next is null ? null : new RoomNext(next.Id, TitleOf(next));
    }

    private static string TitleOf(Video item) =>
        item is Episode episode ? $"{episode.SeriesName} – S{episode.ParentIndexNumber}:E{episode.IndexNumber} – {episode.Name}" : item.Name;

    public void KeepAlive(string session) => _transcodes.PingTranscodingJob(session, null);

    public Task StopAsync(string session) => _transcodes.KillTranscodingJobs(session, session, _ => true);

    /// <summary>Inhaltstyp, wenn jeder Browser die Datei so abspielt, wie sie ist, und sie die Leitung nicht überlastet; sonst null.</summary>
    private static string? DirectType(Video item, MediaSourceInfo source, RoomTrack? sound)
    {
        var video = source.MediaStreams.FirstOrDefault(s => s.Type == MediaStreamType.Video);
        var audio = source.MediaStreams.Where(s => s.Type == MediaStreamType.Audio).ToList();
        if (!item.IsFileProtocol
            || video is null
            || source.Bitrate is null
            || source.Bitrate > Megabits * 1_000_000L
            || !File.Exists(item.Path)
            // Browser nehmen die erste Tonspur; für jede andere muss Jellyfin ran.
            || (audio.Count > 1 && audio[0].Index != sound?.Index))
        {
            return null;
        }

        bool Sound(params string[] codecs) => audio.Count == 0 || codecs.Contains(audio[0].Codec, StringComparer.OrdinalIgnoreCase);

        return Path.GetExtension(item.Path).ToLowerInvariant() switch
        {
            ".mp4" or ".m4v" when video.Codec is "h264" && video.BitDepth is 8 && Sound("aac", "mp3") => "video/mp4",
            ".webm" when video.Codec is "vp8" or "vp9" && Sound("opus", "vorbis") => "video/webm",
            _ => null
        };
    }

    private RoomVideo Converted(string title, Video item, MediaSourceInfo source, RoomTrack? sound, RoomTrack? picture)
    {
        // Eigene Kennung: So beendet das Schließen eines anderen Players des Gastgebers nicht die Umwandlung des Raums.
        var session = "skyfinroom" + RandomNumberGenerator.GetHexString(24, lowercase: true);
        var query = new Dictionary<string, string?>
        {
            ["mediaSourceId"] = source.Id,
            ["deviceId"] = session,
            ["playSessionId"] = session,
            ["segmentContainer"] = "mp4",
            ["segmentLength"] = "6",
            ["minSegments"] = "1",
            ["videoCodec"] = "h264",
            ["profile"] = "high",
            ["level"] = "41",
            ["maxVideoBitDepth"] = "8",
            ["videoBitRate"] = (Megabits * 1_000_000).ToString(CultureInfo.InvariantCulture),
            ["maxWidth"] = Megabits < 4 ? "1280" : "1920",
            ["audioCodec"] = "aac",
            ["audioBitRate"] = "192000",
            ["transcodingMaxAudioChannels"] = "2",
            ["audioStreamIndex"] = sound?.Index.ToString(CultureInfo.InvariantCulture),
            ["subtitleStreamIndex"] = picture?.Index.ToString(CultureInfo.InvariantCulture),
            ["subtitleMethod"] = picture is null ? null : "Encode",
            // Immer neu erzeugen: Nur dann sind alle Teilstücke gleich lang und die Datenmenge ist begrenzt.
            ["allowVideoStreamCopy"] = "false",
            ["allowAudioStreamCopy"] = "false"
        };
        var address = Server
            + $"/Videos/{item.Id:N}/main.m3u8?"
            + string.Join('&', query.Where(p => p.Value is not null).Select(p => $"{p.Key}={Uri.EscapeDataString(p.Value!)}"));
        return new RoomVideo(title, item.Path, "video/mp4", new Uri(address), session);
    }
}
