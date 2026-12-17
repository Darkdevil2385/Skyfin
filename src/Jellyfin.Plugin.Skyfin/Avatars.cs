namespace Jellyfin.Plugin.Skyfin;

/// <summary>
/// Mitgelieferte Avatare. Jede Datei unter Web/avatars/Gruppe/Name.webp erscheint ohne weiteren Code in der Auswahl;
/// ein Unterstrich im Dateinamen steht für ein Leerzeichen.
/// </summary>
public static class Avatars
{
    private const string Prefix = "Jellyfin.Plugin.Skyfin.Web.avatars.";

    private const string Extension = ".webp";

    /// <summary>Kennung wie in der Adresse: Gruppe/Name.</summary>
    public static IReadOnlyList<string> All { get; } =
    [
        .. typeof(Avatars).Assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(Prefix, StringComparison.Ordinal) && name.EndsWith(Extension, StringComparison.Ordinal))
            .Select(name => name[Prefix.Length..^Extension.Length].Split('.', 2))
            .Where(parts => parts.Length == 2)
            .OrderBy(parts => parts[0] == "Mix" ? 0 : 1).ThenBy(parts => parts[0], StringComparer.Ordinal).ThenBy(parts => parts[1], StringComparer.Ordinal)
            .Select(parts => $"{parts[0]}/{parts[1]}")
    ];

    /// <summary>Nur Kennungen aus der Liste gelten, alles andere wird zu null.</summary>
    public static string? Check(string? id) => id is not null && All.Contains(id, StringComparer.Ordinal) ? id : null;
}
