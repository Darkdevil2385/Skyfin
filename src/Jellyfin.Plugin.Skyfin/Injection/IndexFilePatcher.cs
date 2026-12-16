using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Injection;

/// <summary>
/// Rückfallebene: trägt das Script-Tag direkt in die index.html ein, aber nur, wenn die Middleware nicht läuft und die
/// Datei beschreibbar ist. Wird der Plugin-Ordner von Hand gelöscht, bliebe ein Eintrag in der Datei sonst für immer
/// stehen; mit laufender Middleware bleibt die Datei deshalb unberührt und alte Einträge werden entfernt. Der Eintrag wird laufend mit dem Zustand des Plugins abgeglichen: wird Skyfin
/// deaktiviert, deinstalliert oder die Rückfallebene ausgeschaltet, verschwindet er wieder – sonst
/// bliebe er nach dem Neustart ohne Plugin in der Datei zurück.
/// </summary>
public class IndexFilePatcher : IHostedService
{
    private readonly IApplicationPaths _paths;
    private readonly IPluginManager _pluginManager;
    private readonly ILogger<IndexFilePatcher> _logger;
    private readonly CancellationTokenSource _stop = new();
    private readonly ISystemManager _systemManager;
    private int _state = -1;
    private readonly DateTime _startedAt = DateTime.UtcNow;
    private bool? _enabled;
    private bool _restarting;

    public IndexFilePatcher(IApplicationPaths paths, IPluginManager pluginManager, ISystemManager systemManager, ILogger<IndexFilePatcher> logger)
    {
        _systemManager = systemManager;
        _paths = paths;
        _pluginManager = pluginManager;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _ = Task.Run(() => WatchAsync(_stop.Token), CancellationToken.None);
        return Task.CompletedTask;
    }

    public async Task StopAsync(CancellationToken cancellationToken)
    {
        await _stop.CancelAsync().ConfigureAwait(false);

        // Letzter Abgleich beim Herunterfahren: ein inzwischen deaktiviertes Plugin wird beim nächsten Start nicht mehr geladen.
        if (Plugin.Instance is not null)
        {
            await SyncAsync(CancellationToken.None).ConfigureAwait(false);
        }
    }

    private async Task WatchAsync(CancellationToken cancellationToken)
    {
        try
        {
            for (var i = 0; i < 60 && Plugin.Instance is null; i++)
            {
                await Task.Delay(1000, cancellationToken).ConfigureAwait(false);
            }

            // Der Webserver baut seine Anfragekette erst beim Start auf: abwarten, bevor die Datei angefasst wird.
            for (var i = 0; i < 60 && !InjectionStatus.MiddlewareReady; i++)
            {
                await Task.Delay(1000, cancellationToken).ConfigureAwait(false);
            }

            while (!cancellationToken.IsCancellationRequested)
            {
                await SyncAsync(cancellationToken).ConfigureAwait(false);
                RestartOnToggle();
                await Task.Delay(2000, cancellationToken).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException)
        {
            // Server fährt herunter.
        }
    }

    /// <summary>
    /// Jellyfin lädt und entlädt Plugins nur beim Start. Wird Skyfin umgeschaltet, während es läuft,
    /// löst es den dafür nötigen Neustart selbst aus. Der Eintrag in der index.html ist dann schon abgeglichen.
    /// </summary>
    private void RestartOnToggle()
    {
        var enabled = !SkyfinState.IsDisabled(_pluginManager);

        // Verglichen wird mit dem Zustand beim Start: wer zurückschaltet, braucht keinen Neustart.
        _enabled ??= enabled;
        if (_enabled == enabled || _restarting
            || Plugin.Instance?.Configuration.AutoRestartOnToggle != true)
        {
            return;
        }

        // Mehrere Neustarts kurz hintereinander haben den Server schon einmal in einen kaputten Zustand
        // gebracht (keine Protokolle mehr, Fehler 500). Deshalb frühestens eine Minute nach dem Start.
        if (DateTime.UtcNow - _startedAt < TimeSpan.FromSeconds(60))
        {
            return;
        }

        _restarting = true;
        _logger.LogInformation("Skyfin wurde {Action}, starte den Server neu", enabled ? "aktiviert" : "deaktiviert");
        _systemManager.Restart();
    }

    private async Task SyncAsync(CancellationToken cancellationToken)
    {
        var config = Plugin.Instance?.Configuration;
        var fallback = config?.PatchIndexFileFallback == true;
        var wanted = fallback
            && !InjectionStatus.MiddlewareReady
            && SkyfinTag.IsActive(config)
            && SkyfinState.IsEnabled(_pluginManager);

        // Deaktiviert: Skyfin heraus, nur der Neustart-Helfer bleibt für das spätere Wiedereinschalten.
        var helper = !wanted && fallback && SkyfinState.IsDisabled(_pluginManager);
        var state = wanted ? 2 : helper ? 1 : 0;
        if (_state == state)
        {
            return;
        }

        _state = state;
        var indexPath = Path.Combine(_paths.WebPath, "index.html");
        try
        {
            if (!File.Exists(indexPath))
            {
                InjectionStatus.FilePatch = "index.html nicht gefunden: " + indexPath;
                return;
            }

            var html = await File.ReadAllTextAsync(indexPath, cancellationToken).ConfigureAwait(false);
            var result = wanted ? SkyfinTag.Inject(html, "../Skyfin/skyfin.js")
                : helper ? SkyfinTag.InjectRestartHelper(html)
                : SkyfinTag.Remove(html);
            if (result == html)
            {
                InjectionStatus.FilePatch = wanted ? "bereits vorhanden" : InjectionStatus.MiddlewareReady ? "nicht nötig" : "deaktiviert";
                return;
            }

            await File.WriteAllTextAsync(indexPath, result, cancellationToken).ConfigureAwait(false);
            InjectionStatus.FilePatch = wanted ? "eingetragen in " + indexPath
                : helper ? "deaktiviert (nur Neustart-Helfer)"
                : "deaktiviert (Eintrag entfernt)";
            _logger.LogInformation("Skyfin: Script-Tag in {Path} {Action}", indexPath, wanted ? "eingetragen" : "entfernt");
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException or IOException)
        {
            InjectionStatus.FilePatch = "nicht beschreibbar (normal bei Paketinstallation, Middleware übernimmt)";
            _logger.LogInformation("Skyfin: {Path} ist nicht beschreibbar, nutze nur die Middleware", indexPath);
        }
    }
}
