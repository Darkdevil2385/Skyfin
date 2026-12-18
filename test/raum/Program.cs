// Testserver für den Gruppenraum: der echte Raum-Code aus dem Plugin, dazu eine Anmeldung und eine Bibliothek zum Schein.
// Wird über test/mock-server.js (Port 8097) angesprochen, der /Skyfin/rooms hierher weiterleitet.
using System.Security.Claims;
using System.Text.Encodings.Web;
using Jellyfin.Plugin.Skyfin.Profiles;
using Jellyfin.Plugin.Skyfin.Rooms;
using Jellyfin.Plugin.Skyfin.Wishes;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:8101");
builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddSingleton<RoomStore>();
builder.Services.AddSingleton<IRoomMedia, TestMedia>();
// Frisch bei jedem Start; PROFILES_FILE behält die Profile über einen Neustart.
var profiles = Environment.GetEnvironmentVariable("PROFILES_FILE") ?? Path.Combine(Path.GetTempPath(), $"skyfin-profile-{Environment.ProcessId}.json");
builder.Services.AddSingleton(_ => new ProfileStore(profiles));
builder.Services.AddSingleton<IProfileAccounts>(TestAccounts.Instance);
// Bildschirmzeit: jede Sekunde statt alle zehn, die Uhr lässt sich vorstellen (siehe /mock/screen).
ScreenWatcher.Period = TimeSpan.FromSeconds(1);
ScreenWatcher.MaxStep = TimeSpan.FromDays(2);
ScreenTime.Clock = () => DateTime.Now + TestScreens.Offset;
builder.Services.AddSingleton<IScreenSessions>(TestScreens.Instance);
builder.Services.AddHostedService<ScreenWatcher>();
var wishes = Environment.GetEnvironmentVariable("WISHES_FILE") ?? Path.Combine(Path.GetTempPath(), $"skyfin-wuensche-{Environment.ProcessId}.json");
builder.Services.AddSingleton(_ => new WishStore(wishes));
builder.Services.AddSingleton<IWishWorld, TestWishes>();
builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", null);
builder.Services.AddAuthorization();
var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
// Abspielen zum Schein: /mock/screen?user=…&state=play|pause|stop&session=…, Uhr vorstellen mit &hours=… oder &minutes=…; Antwort: was der Server tat.
app.MapPost("/mock/screen", (Guid? user, string? state, string? session, double? hours, double? minutes) =>
{
    TestScreens.Offset += TimeSpan.FromHours(hours ?? 0) + TimeSpan.FromMinutes(minutes ?? 0);
    if (user is { } id)
    {
        TestScreens.Instance.Set(session ?? "tv", id, state ?? "play");
    }

    return TestScreens.Instance.Log;
});
app.MapPost("/mock/wunsch-da", (long id) => TestWishes.Library.Add(id));
app.Run();

/// <summary>Zwei Einträge: …1 läuft unverändert als Datei, …2 wird „umgewandelt“ (nachgebautes Jellyfin in test/mock-server.js).</summary>
internal sealed class TestMedia : IRoomMedia
{
    public bool Enabled => Environment.GetEnvironmentVariable("ROOMS_OFF") is null;

    private static readonly RoomTrack[] Tracks =
    [
        new(1, "audio", "Deutsch - AAC - Stereo", "ger"), new(2, "audio", "Englisch - AAC - 5.1", "eng"),
        new(3, "text", "Deutsch - SUBRIP", "ger"), new(4, "text", "Englisch - SUBRIP", "eng"), new(5, "image", "Deutsch (erzwungen) - PGSSUB", "ger")
    ];

    public RoomVideo? Find(Guid itemId, Guid userId, RoomTrack? audio = null, RoomTrack? burned = null)
    {
        if (Base(itemId) is not { } video)
        {
            return null;
        }

        audio = RoomTrack.Match(Tracks, audio) ?? Tracks[0];
        burned = RoomTrack.Match(Tracks, burned);
        return video with
        {
            ItemId = itemId,
            Tracks = Tracks,
            Audio = audio,
            Burned = burned,
            Subtitles = new Uri($"{Jellyfin}/Videos/{itemId:N}/{itemId:N}/Subtitles/"),
            Conversion = video.Conversion is null ? null : new Uri($"{video.Conversion}&audioStreamIndex={audio.Index}&subtitleStreamIndex={burned?.Index}")
        };
    }

    private static RoomVideo? Base(Guid itemId) => itemId.ToString("N")[^1] switch
    {
        '1' => new RoomVideo("Testfilm", Path.GetFullPath("video/testvideo.webm"), "video/webm"),
        '2' => Converted("skyfinroom" + Guid.NewGuid().ToString("N")),
        '3' => Converted("skyfinroom" + Guid.NewGuid().ToString("N")) with { Title = "Zweite Folge" },
        _ => null
    };

    /// <summary>…2 → …3 → …1, also einmal umgewandelt zu umgewandelt und einmal zur unveränderten Datei.</summary>
    public RoomNext? Next(Guid itemId, Guid userId) => itemId.ToString("N")[^1] switch
    {
        '2' => new RoomNext(Guid.Parse(itemId.ToString("N")[..^1] + "3"), "Zweite Folge"),
        '3' => new RoomNext(Guid.Parse(itemId.ToString("N")[..^1] + "1"), "Testfilm"),
        _ => null
    };

    public void KeepAlive(string session) => Tell("ping", session);

    public Task StopAsync(string session) => Tell("stop", session);

    private static RoomVideo Converted(string session) =>
        new("Testfilm mit Ton", "x.mkv", "video/mp4", new Uri($"{Jellyfin}/Videos/{new string('0', 31)}2/main.m3u8?playSessionId={session}"), session);

    private const string Jellyfin = "http://127.0.0.1:8097";

    private static readonly HttpClient Client = new();

    private static Task Tell(string what, string session) => Client.GetAsync($"{Jellyfin}/mock/transcode/{what}?playSessionId={session}");
}

/// <summary>Geräte zum Schein. Ein Stopp beendet die Wiedergabe wie bei einer echten App.</summary>
internal sealed class TestScreens : IScreenSessions
{
    public static readonly TestScreens Instance = new();

    public static TimeSpan Offset { get; set; }

    private readonly Dictionary<string, ScreenSession> _all = [];

    public List<string> Log { get; } = [];

    public void Set(string session, Guid user, string state)
    {
        lock (_all)
        {
            if (state == "stop")
            {
                _all.Remove(session);
            }
            else
            {
                _all[session] = new ScreenSession(session, user, state == "pause");
            }
        }
    }

    public IEnumerable<ScreenSession> Playing()
    {
        lock (_all)
        {
            return [.. _all.Values];
        }
    }

    public Task StopAsync(string sessionId)
    {
        lock (_all)
        {
            Log.Add($"stop {sessionId}");
            _all.Remove(sessionId);
        }

        return Task.CompletedTask;
    }

    public Task TellAsync(string sessionId, string german, string english)
    {
        lock (_all)
        {
            Log.Add($"sag {sessionId}: {german}");
        }

        return Task.CompletedTask;
    }
}

/// <summary>TMDb und Bibliothek zum Schein. Nummer 1 ist schon da, mit POST /mock/wunsch-da?id=… taucht ein weiterer Titel auf.</summary>
internal sealed class TestWishes : IWishWorld
{
    public static HashSet<long> Library { get; } = [1];

    private static readonly WishTitle[] Titles =
    [
        new("movie", 1, "Die letzte Düne", "2023", "/Items/m1/Images/Primary", "Schon in der Bibliothek."),
        new("movie", 2, "Die Düne der Träume", "2025", "/Items/m7/Images/Primary", "Eine Forscherin sucht in der Wüste nach einer Stadt, die nur nachts erscheint."),
        new("movie", 3, "Dünensturm", "2019", "", ""),
        new("tv", 4, "Leben auf der Düne", "2024", "/Items/s2/Images/Primary", "Dokumentation in sechs Teilen.")
    ];

    public bool Enabled => Environment.GetEnvironmentVariable("WISHES_OFF") is null;

    public WishUser? Find(Guid userId) => TestAccounts.Instance.Find(userId) is { } user ? new WishUser(user.Name, user.Admin, user.Restricted) : null;

    public (bool There, Guid? ItemId) Look(string media, long tmdb, Guid userId) => (Library.Contains(tmdb), Library.Contains(tmdb) ? Guid.Parse(new string('0', 31) + "1") : null);

    public Task<IReadOnlyList<WishTitle>?> SearchAsync(string text, string language, CancellationToken cancel) =>
        Task.FromResult<IReadOnlyList<WishTitle>?>(text == "kaputt" ? null : Titles.Where(t => t.Title.Contains(text, StringComparison.OrdinalIgnoreCase)).ToList());

    public Task<WishTitle?> TitleAsync(string media, long tmdb, string language, CancellationToken cancel) =>
        Task.FromResult(tmdb >= 1000 ? new WishTitle(media, tmdb, $"Titel {tmdb}", "2020", "", "") : Titles.FirstOrDefault(t => t.Media == media && t.Tmdb == tmdb));
}

/// <summary>Konten zum Schein: …1 ist Administrator, …2 ein normaler Nutzer, …3 hat Jugendschutz, …9 gehört zu niemandem.</summary>
internal sealed class TestAccounts : IProfileAccounts
{
    public static readonly TestAccounts Instance = new();

    private readonly Dictionary<Guid, ProfileAccount> _all = new[]
    {
        new ProfileAccount(Id('1'), "Alex", true, false, false, null),
        new ProfileAccount(Id('2'), "Sam", false, false, false, null),
        new ProfileAccount(Id('3'), "Mia", false, true, false, null),
        new ProfileAccount(Id('9'), "Fremd", true, false, false, null)
    }.ToDictionary(a => a.Id);

    /// <summary>Gültige Zugangsschlüssel. admin, sam, mia und fremd gelten von Anfang an.</summary>
    public Dictionary<string, Guid> Tokens { get; } = new() { ["admin"] = Id('1'), ["sam"] = Id('2'), ["mia"] = Id('3'), ["fremd"] = Id('9'), ["test"] = Id('1') };

    public string Mode => Environment.GetEnvironmentVariable("PROFILES_MODE") ?? "All";

    private static Guid Id(char digit) => Guid.Parse(new string(digit, 32));

    public ProfileAccount? Find(Guid id) => _all.GetValueOrDefault(id);

    public Task<Guid> CreateAsync(Guid ownerId, string name, int? age)
    {
        var id = Guid.NewGuid();
        _all[id] = new ProfileAccount(id, $"{_all[ownerId].Name} - {name}", false, age is not null, false, null);
        return Task.FromResult(id);
    }

    public Task ApplyAsync(Guid id, Guid ownerId, int? age)
    {
        _all[id] = _all[id] with { Restricted = age is not null };
        return Task.CompletedTask;
    }

    /// <summary>Das Kennzeichen ist der Avatar selbst, test/mock-server.js liefert danach das Bild.</summary>
    public Task SetAvatarAsync(Guid id, string avatar)
    {
        _all[id] = _all[id] with { ImageTag = avatar };
        return Task.CompletedTask;
    }

    public Task DeleteAsync(Guid id)
    {
        _all.Remove(id);
        foreach (var token in Tokens.Where(t => t.Value == id).Select(t => t.Key).ToList())
        {
            Tokens.Remove(token);
        }

        return Task.CompletedTask;
    }

    public Task<string> SignInAsync(Guid id, ProfileDevice device)
    {
        var token = Guid.NewGuid().ToString("N");
        Tokens[token] = id;
        return Task.FromResult(token);
    }

    public Task SignOutAsync(string token)
    {
        Tokens.Remove(token);
        return Task.CompletedTask;
    }
}

/// <summary>Die Profile kennen nur gültige Schlüssel. Im Gruppenraum ist angemeldet, wer irgendeinen Authorization-Kopf mitschickt.</summary>
internal sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.ContainsKey("Authorization"))
        {
            return Task.FromResult(AuthenticateResult.NoResult());
        }

        if (Request.Path.StartsWithSegments("/Skyfin/profiles") || Request.Path.StartsWithSegments("/Skyfin/wishes"))
        {
            var token = System.Text.RegularExpressions.Regex.Match(Request.Headers.Authorization.ToString(), "Token=\"([^\"]*)\"").Groups[1].Value;
            return Task.FromResult(TestAccounts.Instance.Tokens.TryGetValue(token, out var user)
                ? AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(
                    [new Claim("Jellyfin-UserId", user.ToString("N")), new Claim("Jellyfin-Token", token), new Claim("Jellyfin-DeviceId", "dev")], "Test")), "Test"))
                : AuthenticateResult.Fail("unbekannt"));
        }

        var identity = new ClaimsIdentity([new Claim("Jellyfin-UserId", "11111111-1111-1111-1111-111111111111"), new Claim("Jellyfin-Token", "geheimer-schluessel")], "Test");
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), "Test")));
    }
}
