using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;

namespace Jellyfin.Plugin.Skyfin.Rooms;

/// <summary>
/// Das Video, das in einem Raum läuft. Pfad und Adresse erfährt nur der Server, nie ein Gast.
/// Mit <paramref name="Conversion"/> (Jellyfins Liste der Teilstücke) wird es umgewandelt, sonst geht die Datei unverändert hinaus.
/// </summary>
public sealed record RoomVideo(string Title, string Path, string ContentType, Uri? Conversion = null, string Session = "")
{
    public Guid ItemId { get; init; }

    /// <summary>Wessen Plakat für dieses Video steht: bei Folgen die Serie.</summary>
    public Guid PosterId { get; init; }

    /// <summary>Altersfreigabe, bei Folgen ohne eigene die der Serie. Die Kinderansicht filtert damit die Raumliste.</summary>
    public string? Rating { get; init; }

    /// <summary>Alle Tonspuren und Untertitel, zwischen denen der Raum wählen kann.</summary>
    public IReadOnlyList<RoomTrack> Tracks { get; init; } = [];

    /// <summary>Die Tonspur, die gerade alle hören.</summary>
    public RoomTrack? Audio { get; init; }

    /// <summary>Untertitel, die fest ins Bild gerechnet sind.</summary>
    public RoomTrack? Burned { get; init; }

    /// <summary>Jellyfins Adresse der Untertitel; die Nummer der Spur kommt dahinter.</summary>
    public Uri? Subtitles { get; init; }
}

/// <param name="Kind">audio, text (jeder blendet sie für sich ein) oder image (nur fest im Bild, für alle).</param>
public sealed record RoomTrack(int Index, string Kind, string Label, string? Language)
{
    /// <summary>Dieselbe Spur in einer anderen Folge: erst ganz gleich, dann gleich benannt, dann gleiche Sprache.</summary>
    public static RoomTrack? Match(IEnumerable<RoomTrack> tracks, RoomTrack? wanted)
    {
        var same = wanted is null ? [] : tracks.Where(t => t.Kind == wanted.Kind).ToList();
        return same.Find(t => t == wanted)
            ?? same.Find(t => t.Label == wanted!.Label && t.Language == wanted.Language)
            ?? same.Find(t => t.Language is not null && t.Language == wanted!.Language);
    }
}

/// <summary>Ein angemeldeter Nutzer; <paramref name="Picture"/> ist der Pfad seines Profilbilds auf dem Server.</summary>
public sealed record RoomUser(string Name, string? Picture);

public sealed record RoomNext(Guid ItemId, string Title);

/// <summary>Wie es bei einem Gast läuft, von dessen Player gemeldet.</summary>
/// <param name="State">sync, loading, slow oder click (wartet auf einen Klick, weil der Browser sonst keinen Ton erlaubt).</param>
/// <param name="Details">Messwerte als Text, nur für den Gastgeber.</param>
public sealed record RoomStatus(string State, string Details)
{
    public static readonly string[] States = ["sync", "loading", "slow", "click"];
}

public sealed record RoomMessage(int Number, string Name, bool Host, string Text, DateTime At, string? Avatar);

/// <summary>Findet das Video zu einem Eintrag, sofern der Nutzer ihn sehen darf.</summary>
public interface IRoomMedia
{
    bool Enabled { get; }

    /// <summary>null = nicht vorhanden oder nicht erlaubt.</summary>
    /// <param name="itemId">Der Eintrag.</param>
    /// <param name="userId">Mit wessen Rechten.</param>
    /// <param name="audio">Gewünschte Tonspur; ohne Angabe die voreingestellte.</param>
    /// <param name="burned">Untertitel, die fest ins Bild sollen.</param>
    RoomVideo? Find(Guid itemId, Guid userId, RoomTrack? audio = null, RoomTrack? burned = null);

    /// <summary>Darf der Nutzer diesen Eintrag sehen? Nur dann erfährt er, dass es dazu einen Raum gibt.</summary>
    bool Visible(Guid itemId, Guid userId);

    RoomUser? User(Guid userId);

    /// <summary>Die Folge danach; null bei Filmen und nach der letzten Folge.</summary>
    RoomNext? Next(Guid itemId, Guid userId);

    /// <summary>Jellyfin räumt eine Umwandlung nach einer Minute ohne Abruf weg, auch in einer Pause. Das hier verhindert es.</summary>
    void KeepAlive(string session);

    Task StopAsync(string session);
}

public sealed class RoomMember
{
    /// <summary>Öffentliche Nummer im Raum, anders als <see cref="Token"/> kein Geheimnis.</summary>
    public required int Number { get; init; }

    /// <summary>Wird ausgelöst, wenn der Gastgeber diesen Gast entfernt.</summary>
    public CancellationTokenSource Removed { get; } = new();

    public required string Token { get; init; }

    public required string Name { get; init; }

    public required bool IsHost { get; init; }

    /// <summary>Einer der mitgelieferten Avatare oder null.</summary>
    public string? Avatar { get; set; }

    /// <summary>Pfad des Profilbilds, wenn jemand mit seinem Konto da ist. Verlässt den Server nie.</summary>
    public string? Picture { get; init; }

    public int Connections { get; set; }

    /// <summary>Hat an der aktuellen Stelle genug geladen, um loszulegen.</summary>
    public bool Ready { get; set; }

    public RoomStatus Status { get; set; } = new("loading", string.Empty);

    /// <summary>Wann die letzten Nachrichten kamen, gegen Überfluten.</summary>
    public Queue<DateTime> Sent { get; } = new();
}

public enum JoinResult
{
    Ok,
    WrongPin,
    Locked,
    Full
}

/// <summary>Ein Raum: genau ein Video, ein Gastgeber und dessen Gäste. Alles nur im Arbeitsspeicher.</summary>
public sealed class Room
{
    public const int MaxGuests = 4;

    private const int MaxWrongPins = 5;

    /// <summary>So lange nach dem letzten Lebenszeichen des Gastgebers schließt der Raum von selbst.</summary>
    private static readonly TimeSpan Lifetime = TimeSpan.FromHours(6);

    private static readonly TimeSpan LockTime = TimeSpan.FromMinutes(5);

    private readonly Lock _gate = new();

    private readonly Dictionary<string, RoomMember> _members = new(StringComparer.Ordinal);

    private readonly List<(Channel<string> Channel, bool IsHost)> _listeners = [];

    private readonly List<RoomMessage> _chat = [];

    private readonly CancellationTokenSource _ended = new();

    /// <summary>Falsche PINs je Konto, alle Gäste ohne Konto zählen gemeinsam (leere Kennung). So sperrt niemand aus der Raumliste die anderen aus.</summary>
    private readonly Dictionary<Guid, (int Wrong, DateTime LockedUntil)> _tries = [];

    private bool _playing;

    private double _position;

    private DateTime _reportedAt = DateTime.UtcNow;

    /// <summary>Zählt die Sprünge. Eine Bereit-Meldung gilt nur für die Stelle, zu der sie gehört.</summary>
    private int _jumps;

    private int _episode;

    private int _changing;

    private bool _guestPause;

    private (int Number, bool Playing, string Name) _wish;

    private int _lastMessage;

    private int _lastMember;

    public Room(RoomVideo video, RoomStream? stream, RoomNext? next, Guid ownerId, string ownerToken)
    {
        Video = video;
        Stream = stream;
        Next = next;
        OwnerId = ownerId;
        OwnerToken = ownerToken;
        _ended.CancelAfter(Lifetime);
    }

    public string Id { get; } = RandomNumberGenerator.GetHexString(32, lowercase: true);

    /// <summary>Ändert sich, sobald ein Gast entfernt wird, sonst käme er damit gleich wieder herein.</summary>
    public string Pin { get; private set; } = NewPin();

    public RoomSubtitles Subtitles { get; } = new();

    /// <summary>Damit weist sich der Gastgeber einmalig aus; danach gilt sein Cookie.</summary>
    public string HostKey { get; } = RandomNumberGenerator.GetHexString(32, lowercase: true);

    public RoomVideo Video { get; private set; }

    /// <summary>Das umgewandelte Video; null, wenn die Datei unverändert läuft.</summary>
    public RoomStream? Stream { get; private set; }

    public RoomNext? Next { get; private set; }

    public Guid OwnerId { get; }

    /// <summary>Jellyfin-Schlüssel des Gastgebers, um auch die nächste Folge umwandeln zu können. Verlässt den Server nie.</summary>
    public string OwnerToken { get; }

    /// <summary>Wo der Raum gerade steht, in Sekunden.</summary>
    public double Position
    {
        get
        {
            lock (_gate)
            {
                return _position + (_playing ? (DateTime.UtcNow - _reportedAt).TotalSeconds : 0);
            }
        }
    }

    /// <summary>Wird ausgelöst, sobald der Raum beendet oder abgelaufen ist.</summary>
    public CancellationToken Ended => _ended.Token;

    public void End() => _ended.Cancel();

    public RoomMember? Member(string? token)
    {
        lock (_gate)
        {
            return token is not null && !_ended.IsCancellationRequested && _members.TryGetValue(token, out var member) ? member : null;
        }
    }

    /// <summary>Was in der Raumliste steht.</summary>
    public (bool Open, bool Playing, double Position, int Guests) Glance()
    {
        lock (_gate)
        {
            var here = _members.Values.Where(m => m.Connections > 0).ToList();
            // Ohne Gastgeber steht der Film; so ein vergessener Raum nützt niemandem.
            return (here.Exists(m => m.IsHost), _playing, Position, here.Count(m => !m.IsHost));
        }
    }

    public RoomMember? JoinAsHost(string? key, string? picture = null)
    {
        lock (_gate)
        {
            return Same(key, HostKey) ? Add(string.Empty, true, picture) : null;
        }
    }

    /// <param name="name">Wie der Gast heißt.</param>
    /// <param name="pin">Die eingegebene PIN.</param>
    /// <param name="member">Der neue Gast, wenn es geklappt hat.</param>
    /// <param name="userId">Das Konto, sonst leer.</param>
    /// <param name="picture">Pfad des Profilbilds.</param>
    public JoinResult Join(string name, string? pin, out RoomMember? member, Guid userId = default, string? picture = null)
    {
        member = null;
        lock (_gate)
        {
            var (wrong, lockedUntil) = _tries.GetValueOrDefault(userId);
            if (DateTime.UtcNow < lockedUntil)
            {
                return JoinResult.Locked;
            }

            if (!Same(pin, Pin))
            {
                if (++wrong < MaxWrongPins)
                {
                    _tries[userId] = (wrong, default);
                    return JoinResult.WrongPin;
                }

                _tries[userId] = (0, DateTime.UtcNow + LockTime);
                return JoinResult.Locked;
            }

            if (_members.Values.Count(m => !m.IsHost && m.Connections > 0) >= MaxGuests)
            {
                return JoinResult.Full;
            }

            member = Add(name, false, picture);
            return JoinResult.Ok;
        }
    }

    /// <summary>Entfernt einen Gast: Sein Cookie gilt nicht mehr, laufende Übertragungen brechen ab, und die PIN ist neu.</summary>
    public bool Remove(int number)
    {
        RoomMember? member;
        lock (_gate)
        {
            member = _members.Values.FirstOrDefault(m => m.Number == number && !m.IsHost);
            if (member is null)
            {
                return false;
            }

            _members.Remove(member.Token);
            var old = Pin;
            while (Pin == old)
            {
                Pin = NewPin();
            }

            Broadcast();
        }

        // Außerhalb der Sperre: Die abgebrochenen Übertragungen melden sich gleich hier ab.
        member.Removed.Cancel();
        return true;
    }

    /// <summary>Beginnt den Wechsel zur nächsten Folge oder zu anderen Spuren. false = es läuft schon einer oder der Gastgeber meinte eine frühere Folge.</summary>
    public bool BeginChange(int episode) => episode == _episode && Interlocked.CompareExchange(ref _changing, 1, 0) == 0;

    /// <summary>Schließt den Wechsel ab, ohne <paramref name="video"/> bleibt alles beim Alten.</summary>
    /// <param name="video">Das neue Video.</param>
    /// <param name="stream">Dessen Umwandlung, falls nötig.</param>
    /// <param name="next">Die Folge danach.</param>
    /// <param name="stay">Dasselbe Video mit anderen Spuren: an derselben Stelle weitermachen.</param>
    public void EndChange(RoomVideo? video, RoomStream? stream, RoomNext? next, bool stay = false)
    {
        lock (_gate)
        {
            if (video is not null)
            {
                Video = video;
                Stream = stream;
                Next = next;
                _episode++;
                _jumps++;
                _position = stay ? Position : 0;
                _playing = false;
                _reportedAt = DateTime.UtcNow;
                foreach (var member in _members.Values)
                {
                    member.Ready = false;
                }

                Broadcast();
            }

            _changing = 0;
        }
    }

    /// <summary>Dürfen Gäste für alle anhalten und weiterlaufen lassen? Nur der Gastgeber stellt das um.</summary>
    public void AllowGuestPause(bool allowed)
    {
        lock (_gate)
        {
            _guestPause = allowed;
            Broadcast();
        }
    }

    /// <summary>
    /// Ein Gast möchte anhalten oder weiterschauen. Ausführen tut es der Player des Gastgebers, damit es weiterhin nur einen maßgeblichen Stand gibt.
    /// </summary>
    public bool Wish(RoomMember member, bool playing)
    {
        lock (_gate)
        {
            if (!_guestPause)
            {
                return false;
            }

            _wish = (_wish.Number + 1, playing, member.Name);
            Broadcast();
            return true;
        }
    }

    public void SetAvatar(RoomMember member, string? avatar)
    {
        lock (_gate)
        {
            member.Avatar = avatar;
            Broadcast();
        }
    }

    public void SetStatus(RoomMember member, RoomStatus status)
    {
        lock (_gate)
        {
            var changed = member.Status.State != status.State;
            member.Status = status;
            Broadcast(hostOnly: !changed);
        }
    }

    /// <summary>Nachricht an alle. false = zu viele in kurzer Zeit.</summary>
    public bool Say(RoomMember member, string text)
    {
        lock (_gate)
        {
            var now = DateTime.UtcNow;
            while (member.Sent.TryPeek(out var oldest) && now - oldest > TimeSpan.FromSeconds(10))
            {
                member.Sent.Dequeue();
            }

            if (member.Sent.Count >= 8)
            {
                return false;
            }

            member.Sent.Enqueue(now);
            _chat.Add(new RoomMessage(++_lastMessage, member.Name, member.IsHost, text, now, member.Avatar));
            if (_chat.Count > 300)
            {
                _chat.RemoveAt(0);
            }

            Broadcast();
            return true;
        }
    }

    public RoomMessage[] Messages(int after)
    {
        lock (_gate)
        {
            return [.. _chat.Where(m => m.Number > after)];
        }
    }

    /// <summary>Stand des Gastgebers übernehmen und an alle weitergeben. Antwort: Nummer des letzten Sprungs.</summary>
    /// <param name="playing">Läuft der Film?</param>
    /// <param name="position">Stelle in Sekunden.</param>
    /// <param name="measuredAt">Wann der Gastgeber die Stelle abgelesen hat (Serverzeit). Sonst ginge die Laufzeit der Meldung in die Stelle ein, und die schwankt.</param>
    /// <param name="episode">Zu welcher Folge die Meldung gehört. Verspätete Meldungen zur vorigen zählen nicht.</param>
    public int Report(bool playing, double position, long? measuredAt = null, int episode = 0)
    {
        lock (_gate)
        {
            if (episode != _episode)
            {
                return _jumps;
            }

            var now = DateTime.UtcNow;
            var at = now;
            if (measuredAt is { } stamp && stamp <= Milliseconds(now) && stamp > Milliseconds(now) - 5000)
            {
                at = DateTimeOffset.FromUnixTimeMilliseconds(stamp).UtcDateTime;
            }

            var expected = _position + (_playing ? (at - _reportedAt).TotalSeconds : 0);
            if (Math.Abs(position - expected) > 1.5)
            {
                _jumps++;
                foreach (var member in _members.Values)
                {
                    member.Ready = false;
                }
            }

            _playing = playing;
            _position = position;
            _reportedAt = at;
            if (!_ended.IsCancellationRequested)
            {
                _ended.CancelAfter(Lifetime);
            }

            Broadcast();
            return _jumps;
        }
    }

    /// <summary>Ein Gast meldet, ob er an der aktuellen Stelle loslegen kann.</summary>
    public void SetReady(RoomMember member, bool ready, int jump)
    {
        lock (_gate)
        {
            if (jump == _jumps && member.Ready != ready)
            {
                member.Ready = ready;
                Broadcast();
            }
        }
    }

    public Channel<string> Connect(RoomMember member)
    {
        // Es zählt nur der neueste Stand: Wer nicht nachkommt, überspringt ältere.
        var channel = Channel.CreateBounded<string>(new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropOldest });
        lock (_gate)
        {
            member.Connections++;
            _listeners.Add((channel, member.IsHost));
            Broadcast();
        }

        return channel;
    }

    public void Disconnect(RoomMember member, Channel<string> channel)
    {
        lock (_gate)
        {
            member.Connections--;
            _listeners.RemoveAll(l => l.Channel == channel);
            if (member.IsHost && member.Connections == 0 && _playing)
            {
                // Gastgeber weg: alle anhalten, statt ohne ihn weiterzulaufen.
                _position += (DateTime.UtcNow - _reportedAt).TotalSeconds;
                _reportedAt = DateTime.UtcNow;
                _playing = false;
            }

            Broadcast();
        }
    }

    /// <summary>Pfad des Profilbilds eines Teilnehmers.</summary>
    public string? Picture(int number)
    {
        lock (_gate)
        {
            return _members.Values.FirstOrDefault(m => m.Number == number)?.Picture;
        }
    }

    private RoomMember Add(string name, bool isHost, string? picture)
    {
        var member = new RoomMember { Number = ++_lastMember, Token = RandomNumberGenerator.GetHexString(32, lowercase: true), Name = name, IsHost = isHost, Picture = picture };
        _members[member.Token] = member;
        return member;
    }

    private void Broadcast(bool hostOnly = false)
    {
        foreach (var group in _listeners.Where(l => l.IsHost || !hostOnly).GroupBy(l => l.IsHost))
        {
            var text = Describe(group.Key);
            foreach (var (channel, _) in group)
            {
                channel.Writer.TryWrite(text);
            }
        }
    }

    private string Describe(bool forHost) =>
        JsonSerializer.Serialize(new Dictionary<string, object?>
        {
            ["title"] = Video.Title,
            ["playing"] = _playing,
            ["position"] = _position,
            ["reportedAt"] = Milliseconds(_reportedAt),
            ["jump"] = _jumps,
            ["episode"] = _episode,
            ["converted"] = Stream is not null,
            ["next"] = Next?.Title,
            ["guestPause"] = _guestPause,
            ["wish"] = new { number = _wish.Number, playing = _wish.Playing, name = _wish.Name },
            ["chat"] = _lastMessage,
            ["pin"] = forHost ? Pin : null,
            ["audio"] = Video.Audio?.Index,
            ["burned"] = Video.Burned?.Index,
            ["tracks"] = Video.Tracks.Select(t => new { index = t.Index, kind = t.Kind, label = t.Label, language = t.Language }),
            ["members"] = _members.Values.Where(m => m.Connections > 0)
                .Select(m => new Dictionary<string, object?> { ["id"] = m.Number, ["name"] = m.Name, ["host"] = m.IsHost, ["avatar"] = m.Avatar, ["picture"] = m.Picture is not null, ["ready"] = m.IsHost || m.Ready, ["state"] = m.IsHost ? null : m.Status.State, ["details"] = forHost ? m.Status.Details : null })
        });

    public static double Milliseconds(DateTime time) => (time - DateTime.UnixEpoch).TotalMilliseconds;

    private static string NewPin() => RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", System.Globalization.CultureInfo.InvariantCulture);

    private static bool Same(string? given, string expected) =>
        given is not null && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), Encoding.UTF8.GetBytes(expected));
}

/// <summary>Alle offenen Räume.</summary>
public sealed class RoomStore
{
    private const int MaxRooms = 20;

    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, Room> _rooms = new(StringComparer.Ordinal);

    public IEnumerable<Room> All => _rooms.Values.Where(r => !r.Ended.IsCancellationRequested);

    public Room? Get(string id) => _rooms.TryGetValue(id, out var room) && !room.Ended.IsCancellationRequested ? room : null;

    /// <summary>Öffnet einen Raum. Je Nutzer gibt es nur einen, ein früherer wird beendet. null = zu viele Räume.</summary>
    public Room? Open(RoomVideo video, RoomStream? stream, RoomNext? next, Guid ownerId, string ownerToken)
    {
        foreach (var old in _rooms.Values.Where(r => r.OwnerId == ownerId))
        {
            old.End();
        }

        if (_rooms.Count >= MaxRooms)
        {
            return null;
        }

        var room = new Room(video, stream, next, ownerId, ownerToken);
        _rooms[room.Id] = room;
        room.Ended.Register(() => _rooms.TryRemove(room.Id, out _));
        return room;
    }
}
