// Testserver für den Gruppenraum: der echte Raum-Code aus dem Plugin, dazu eine Anmeldung und eine Bibliothek zum Schein.
// Wird über test/mock-server.js (Port 8097) angesprochen, der /Skyfin/rooms hierher weiterleitet.
using System.Security.Claims;
using System.Text.Encodings.Web;
using Jellyfin.Plugin.Skyfin.Rooms;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:8101");
builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddSingleton<RoomStore>();
builder.Services.AddSingleton<IRoomMedia, TestMedia>();
builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", null);
builder.Services.AddAuthorization();
var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();

/// <summary>Zwei Einträge: …1 läuft unverändert als Datei, …2 wird „umgewandelt“ (nachgebautes Jellyfin in test/mock-server.js).</summary>
internal sealed class TestMedia : IRoomMedia
{
    public bool Enabled => Environment.GetEnvironmentVariable("ROOMS_OFF") is null;

    public RoomVideo? Find(Guid itemId, Guid userId) => itemId.ToString("N")[^1] switch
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

/// <summary>Angemeldet ist, wer irgendeinen Authorization-Kopf mitschickt.</summary>
internal sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.ContainsKey("Authorization"))
        {
            return Task.FromResult(AuthenticateResult.NoResult());
        }

        var identity = new ClaimsIdentity([new Claim("Jellyfin-UserId", "11111111-1111-1111-1111-111111111111"), new Claim("Jellyfin-Token", "geheimer-schluessel")], "Test");
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), "Test")));
    }
}
