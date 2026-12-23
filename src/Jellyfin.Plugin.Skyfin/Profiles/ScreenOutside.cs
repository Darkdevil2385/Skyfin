using System.Collections.Concurrent;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>
/// Wer gerade etwas schaut, das nicht von Jellyfin kommt, etwa eine Sendung aus der Mediathek. Jellyfin weiß davon nichts,
/// darum meldet sich der Player selbst; so zählt auch das zur Bildschirmzeit.
/// </summary>
public static class ScreenOutside
{
    private static readonly TimeSpan Fresh = TimeSpan.FromSeconds(25);

    private static readonly ConcurrentDictionary<Guid, DateTime> Seen = new();

    public static void Beat(Guid user, bool playing)
    {
        if (playing)
        {
            Seen[user] = DateTime.UtcNow;
        }
        else
        {
            Seen.TryRemove(user, out _);
        }
    }

    public static IEnumerable<Guid> Watching() => Seen.Where(one => DateTime.UtcNow - one.Value < Fresh).Select(one => one.Key).ToList();
}
