using System.Globalization;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Wie es um die Bildschirmzeit eines Profils steht.</summary>
/// <param name="Blocked">Gerade gesperrt.</param>
/// <param name="Reason">time = Zeit für heute aufgebraucht, hours = außerhalb der erlaubten Uhrzeit.</param>
/// <param name="Left">Sekunden bis zur Sperre; null = keine Grenze in Sicht.</param>
/// <param name="Used">Heute schon geschaut, in Sekunden.</param>
public sealed record ScreenStatus(bool Blocked, string? Reason, int? Left, int Used);

/// <summary>Eine Wiedergabe-Sitzung bei Jellyfin, egal mit welcher App.</summary>
public sealed record ScreenSession(string Id, Guid UserId, bool Paused);

/// <summary>Verbindung zu Jellyfins Sitzungen. Im Testserver steht dahinter ein Ersatz.</summary>
public interface IScreenSessions
{
    /// <summary>Alle Sitzungen, in denen gerade etwas läuft oder pausiert ist.</summary>
    IEnumerable<ScreenSession> Playing();

    Task StopAsync(string sessionId);

    /// <summary>Meldung auf dem Gerät, in der Sprache des Servers.</summary>
    Task TellAsync(string sessionId, string german, string english);
}

/// <summary>Regeln der Bildschirmzeit. Es gilt die Uhrzeit des Servers.</summary>
public static class ScreenTime
{
    public const int WarnSeconds = 300;

    /// <summary>Uhr des Servers; der Testserver stellt sie vor.</summary>
    public static Func<DateTime> Clock { get; set; } = () => DateTime.Now;

    public static bool Limited(Profile profile) => profile.ScreenMinutes is not null || profile.ScreenFrom is not null;

    /// <summary>Neuer Tag, neues Glück. true = etwas hat sich geändert.</summary>
    public static bool Roll(Profile profile, DateTime now)
    {
        var day = Day(now);
        if (profile.UsedDay == day)
        {
            return false;
        }

        profile.UsedDay = day;
        profile.UsedSeconds = 0;
        profile.BonusMinutes = 0;
        profile.Warned = null;
        return true;
    }

    public static ScreenStatus Status(Profile profile, DateTime now)
    {
        var used = profile.UsedDay == Day(now) ? profile.UsedSeconds : 0;
        var bonus = profile.UsedDay == Day(now) ? profile.BonusMinutes : 0;
        int? budget = profile.ScreenMinutes is { } minutes ? Math.Max(0, ((minutes + bonus) * 60) - used) : null;
        int? window = WindowLeft(profile, now);
        if (window == 0)
        {
            return new ScreenStatus(true, "hours", 0, used);
        }

        if (budget == 0)
        {
            return new ScreenStatus(true, "time", 0, used);
        }

        int? left = budget is null ? window : window is null ? budget : Math.Min(budget.Value, window.Value);
        return new ScreenStatus(false, null, left, used);
    }

    /// <summary>Sekunden bis zum Ende der erlaubten Zeit, 0 = außerhalb, null = keine Uhrzeit festgelegt. Bis 6 Uhr über Mitternacht geht auch.</summary>
    public static int? WindowLeft(Profile profile, DateTime now)
    {
        if (profile.ScreenFrom is not { } from || profile.ScreenUntil is not { } until)
        {
            return null;
        }

        var second = (int)now.TimeOfDay.TotalSeconds;
        var start = from * 3600;
        var end = until * 3600;
        if (start < end)
        {
            return second >= start && second < end ? end - second : 0;
        }

        // Über Mitternacht, etwa 18 bis 1 Uhr.
        return second >= start ? end + (86400 - second) : second < end ? end - second : 0;
    }

    public static string Day(DateTime now) => now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
}

/// <summary>
/// Zählt, wie lange Profile mit Bildschirmzeit schauen, und hält die Wiedergabe an, sobald es genug ist. Es zählt, was Jellyfin
/// als laufend meldet, deshalb gilt das in jeder App, auch am Fernseher. Pausen zählen nicht.
/// </summary>
public sealed class ScreenWatcher : IHostedService, IDisposable
{
    /// <summary>Wie oft nachgesehen wird. Der Testserver macht es öfter.</summary>
    public static TimeSpan Period { get; set; } = TimeSpan.FromSeconds(10);

    /// <summary>So viel zählt ein Durchgang höchstens, falls der Server zwischendurch schlief. Der Testserver erlaubt mehr, um Zeit vorzuspulen.</summary>
    public static TimeSpan MaxStep { get; set; } = TimeSpan.FromSeconds(30);

    private readonly ProfileStore _store;

    private readonly IScreenSessions _sessions;

    private readonly IProfileAccounts _accounts;

    private readonly ILogger<ScreenWatcher> _logger;

    /// <summary>Wann einem Gerät zuletzt gesagt wurde, dass Schluss ist: nicht bei jedem Durchgang noch einmal.</summary>
    private readonly Dictionary<string, DateTime> _told = [];

    private Timer? _timer;

    private DateTime _last;

    private DateTime _saved;

    private int _running;

    public ScreenWatcher(ProfileStore store, IScreenSessions sessions, IProfileAccounts accounts, ILogger<ScreenWatcher> logger)
    {
        _store = store;
        _sessions = sessions;
        _accounts = accounts;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _timer = new Timer(_ => _ = TickSafeAsync(), null, Period, Period);
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        _timer?.Change(Timeout.Infinite, Timeout.Infinite);
        return Task.CompletedTask;
    }

    public void Dispose() => _timer?.Dispose();

    private async Task TickSafeAsync()
    {
        if (Interlocked.Exchange(ref _running, 1) == 1)
        {
            return;
        }

        try
        {
            await TickAsync().ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Skyfin: Bildschirmzeit konnte nicht geprüft werden");
        }
        finally
        {
            _running = 0;
        }
    }

    public async Task TickAsync()
    {
        var now = ScreenTime.Clock();
        // Nach einer Unterbrechung (Server schlief) zählt höchstens ein Durchgang.
        var passed = _last == default ? 0 : (int)Math.Clamp((now - _last).TotalSeconds, 0, MaxStep.TotalSeconds);
        _last = now;
        if (_accounts.Mode is not ("Admins" or "All"))
        {
            return;
        }

        var playing = _sessions.Playing().ToList();
        // Ohne Kennung: Diese Player fragen selbst nach und hören dann auf.
        playing.AddRange(ScreenOutside.Watching().Select(user => new ScreenSession(string.Empty, user, false)));
        var actions = new List<Func<Task>>();
        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var changed = false;
            foreach (var profile in _store.All().Where(ScreenTime.Limited))
            {
                changed |= ScreenTime.Roll(profile, now);
                var mine = playing.Where(s => s.UserId == profile.UserId).ToList();
                if (mine.Count == 0)
                {
                    continue;
                }

                if (mine.Any(s => !s.Paused) && passed > 0)
                {
                    // Zwei Geräte zugleich zählen einmal: Es ist dieselbe Zeit vor dem Bildschirm.
                    profile.UsedSeconds += passed;
                    // Über die Grenze hinaus zählt nichts, sonst fräße das schon Überzogene eine geschenkte Viertelstunde an.
                    if (profile.ScreenMinutes is { } minutes)
                    {
                        profile.UsedSeconds = Math.Min(profile.UsedSeconds, (minutes + profile.BonusMinutes) * 60);
                    }
                    changed = true;
                }

                var status = ScreenTime.Status(profile, now);
                if (status.Blocked)
                {
                    foreach (var session in mine.Where(s => s.Id.Length > 0))
                    {
                        actions.Add(() => _sessions.StopAsync(session.Id));
                        if (!_told.TryGetValue(session.Id, out var told) || now - told > TimeSpan.FromMinutes(1))
                        {
                            _told[session.Id] = now;
                            actions.Add(() => status.Reason == "hours"
                                ? _sessions.TellAsync(session.Id, "Jetzt ist keine Fernsehzeit. Bis später!", "It is not TV time right now. See you later!")
                                : _sessions.TellAsync(session.Id, "Für heute ist die Bildschirmzeit um. Bis morgen!", "Screen time is over for today. See you tomorrow!"));
                        }
                    }
                }
                else if (status.Left <= ScreenTime.WarnSeconds && profile.Warned != profile.UsedDay && mine.Any(s => !s.Paused))
                {
                    profile.Warned = profile.UsedDay;
                    changed = true;
                    var minutes = Math.Max(1, (int)Math.Ceiling(status.Left.Value / 60.0));
                    foreach (var session in mine.Where(s => s.Id.Length > 0))
                    {
                        actions.Add(() => _sessions.TellAsync(session.Id, $"Noch {minutes} Minuten, dann ist Schluss für heute.", $"{minutes} more minutes, then it is time to stop."));
                    }
                }
            }

            if (changed && now - _saved > TimeSpan.FromMinutes(1))
            {
                _store.Save();
                _saved = now;
            }
        }
        finally
        {
            _store.Gate.Release();
        }

        foreach (var action in actions)
        {
            try
            {
                await action().ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                // Manche Apps lassen sich nicht fernsteuern; das nächste Mal klappt es vielleicht.
                _logger.LogDebug(ex, "Skyfin: Gerät reagiert nicht auf die Bildschirmzeit");
            }
        }
    }
}
