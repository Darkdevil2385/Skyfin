using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Session;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Jellyfins Sitzungen: was gerade läuft, und Stopp und Meldung wie über die Fernsteuerung.</summary>
public sealed class JellyfinScreenSessions : IScreenSessions
{
    private readonly ISessionManager _sessions;

    private readonly IServerConfigurationManager _configuration;

    public JellyfinScreenSessions(ISessionManager sessions, IServerConfigurationManager configuration)
    {
        _sessions = sessions;
        _configuration = configuration;
    }

    public IEnumerable<ScreenSession> Playing() =>
        _sessions.Sessions
            .Where(s => s.NowPlayingItem is not null && s.UserId != Guid.Empty)
            .Select(s => new ScreenSession(s.Id, s.UserId, s.PlayState?.IsPaused == true))
            .ToList();

    public Task StopAsync(string sessionId) =>
        _sessions.SendPlaystateCommand(null, sessionId, new PlaystateRequest { Command = PlaystateCommand.Stop }, CancellationToken.None);

    public Task TellAsync(string sessionId, string german, string english) =>
        _sessions.SendMessageCommand(
            null,
            sessionId,
            new MessageCommand
            {
                Header = "Skyfin",
                Text = (_configuration.Configuration.UICulture ?? string.Empty).StartsWith("de", StringComparison.OrdinalIgnoreCase) ? german : english,
                TimeoutMs = 15000
            },
            CancellationToken.None);
}
