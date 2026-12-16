using MediaBrowser.Model.Tasks;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>
/// Übernimmt regelmäßig die Wertungen aus Jellyfins OMDb-Cache, bevor Jellyfin ihn nach 30 Tagen leert.
/// Liest nur Dateien auf dem Server, es gibt keine Abfrage im Internet.
/// </summary>
public class RatingsTask : IScheduledTask
{
    public string Name => Plugin.Text("Skyfin: Wertungen übernehmen", "Skyfin: import ratings");

    public string Key => "SkyfinRatings";

    public string Description => Plugin.Text(
        "Speichert die Wertungen von IMDb, Rotten Tomatoes und Metacritic, die Jellyfin beim Einlesen von OMDb bekommen hat, dauerhaft in Skyfin.",
        "Permanently stores the IMDb, Rotten Tomatoes and Metacritic ratings that Jellyfin received from OMDb during library scans.");

    public string Category => "Skyfin";

    public Task ExecuteAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        if (Plugin.Instance is { } plugin)
        {
            RatingsStore.ImportFolder(plugin.OmdbCachePath, progress, cancellationToken);
        }

        return Task.CompletedTask;
    }

    public IEnumerable<TaskTriggerInfo> GetDefaultTriggers() =>
    [
        new TaskTriggerInfo { Type = TaskTriggerInfoType.StartupTrigger },
        new TaskTriggerInfo { Type = TaskTriggerInfoType.IntervalTrigger, IntervalTicks = TimeSpan.FromHours(12).Ticks }
    ];
}
