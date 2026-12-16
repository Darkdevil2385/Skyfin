using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>
/// Eigene Schriften: liest den Schriften-Ordner des Plugins aus und beschreibt die gefundenen Dateien
/// als Schriftfamilien. Unterordner der ersten Ebene sind „Pakete“. Dateinamen im üblichen Muster
/// „Familie-Schnitt.endung“ (z. B. <c>Inter-Bold.woff2</c>, <c>Nunito-VariableFont_wght.ttf</c>).
/// </summary>
public static partial class FontLibrary
{
    private const int MaxFiles = 600;

    private static readonly Dictionary<string, (string Format, string ContentType, int Rank)> Types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".woff2"] = ("woff2", "font/woff2", 0),
        [".woff"] = ("woff", "font/woff", 1),
        [".otf"] = ("opentype", "font/otf", 2),
        [".ttf"] = ("truetype", "font/ttf", 3)
    };

    // Zusammengesetzte Namen zuerst, sonst träfe „Bold“ schon auf „ExtraBold“.
    private static readonly (string Word, string Weight)[] Weights =
    {
        ("ExtraLight", "200"), ("UltraLight", "200"), ("SemiBold", "600"), ("DemiBold", "600"),
        ("ExtraBold", "800"), ("UltraBold", "800"), ("Thin", "100"), ("Hairline", "100"),
        ("Light", "300"), ("Medium", "500"), ("Black", "900"), ("Heavy", "900"), ("Bold", "700"), ("Regular", "400")
    };

    private static readonly object Sync = new();

    private static (string Root, DateTime Expires, IReadOnlyList<Face> Faces) _cache = (string.Empty, DateTime.MinValue, Array.Empty<Face>());

    /// <summary>Eine Schriftdatei mit dem, was der Browser dazu wissen muss.</summary>
    public sealed record Face(string Id, string Family, string Pack, string RelativePath, string Weight, string Style, string Format, int Rank);

    [GeneratedRegex(@"^[A-Za-z0-9 _.,()\[\]&+\-]+$")]
    private static partial Regex SafeName();

    [GeneratedRegex(@"(?<=[a-z0-9])(?=[A-Z])")]
    private static partial Regex CamelCase();

    /// <summary>Alle Schriftdateien unter <paramref name="root"/>; das Ergebnis wird kurz gemerkt.</summary>
    public static IReadOnlyList<Face> Scan(string root)
    {
        lock (Sync)
        {
            if (_cache.Root == root && _cache.Expires > DateTime.UtcNow)
            {
                return _cache.Faces;
            }

            var faces = Read(root);
            _cache = (root, DateTime.UtcNow.AddSeconds(20), faces);
            return faces;
        }
    }

    private static List<Face> Read(string root)
    {
        var found = new List<Face>();
        if (string.IsNullOrEmpty(root) || !Directory.Exists(root))
        {
            return found;
        }

        try
        {
            foreach (var file in Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories).Take(MaxFiles))
            {
                if (!Types.TryGetValue(Path.GetExtension(file), out var type))
                {
                    continue;
                }

                var relative = Path.GetRelativePath(root, file).Replace('\\', '/');
                var segments = relative.Split('/');
                if (segments.Any(segment => !SafeName().IsMatch(segment) || segment.StartsWith('.')))
                {
                    continue;
                }

                var pack = segments.Length > 1 ? segments[0] : string.Empty;
                var stem = Path.GetFileNameWithoutExtension(segments[^1]);
                var cut = stem.IndexOfAny(new[] { '-', '[' });
                var name = cut > 0 ? stem[..cut] : stem;
                var rest = cut > 0 ? stem[cut..] : string.Empty;
                var family = CamelCase().Replace(name.Replace('_', ' '), " ").Trim();
                if (family.Length == 0)
                {
                    continue;
                }

                var variable = rest.Contains("Variable", StringComparison.OrdinalIgnoreCase)
                    || rest.Contains("wght", StringComparison.OrdinalIgnoreCase);
                var weight = variable
                    ? "100 900"
                    : Weights.FirstOrDefault(entry => rest.Contains(entry.Word, StringComparison.OrdinalIgnoreCase)).Weight ?? "400";
                var style = rest.Contains("Italic", StringComparison.OrdinalIgnoreCase) || rest.Contains("Oblique", StringComparison.OrdinalIgnoreCase)
                    ? "italic"
                    : "normal";
                var id = pack.Length == 0 ? family : pack + "/" + family;
                found.Add(new Face(id, family, pack, relative, weight, style, type.Format, type.Rank));
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return new List<Face>();
        }

        var result = new List<Face>();
        foreach (var family in found.GroupBy(face => face.Id, StringComparer.Ordinal))
        {
            // Variable Schrift vorhanden: Die einzelnen Schnitte daneben (oft im Ordner „static“) wären doppelt.
            var faces = family.Any(face => face.Weight == "100 900")
                ? family.Where(face => face.Weight == "100 900")
                : family;
            result.AddRange(faces
                .GroupBy(face => (face.Weight, face.Style))
                .Select(group => group.OrderBy(face => face.Rank).ThenBy(face => face.RelativePath, StringComparer.Ordinal).First()));
        }

        return result
            .OrderBy(face => face.Pack, StringComparer.OrdinalIgnoreCase)
            .ThenBy(face => face.Family, StringComparer.OrdinalIgnoreCase)
            .ThenBy(face => face.Weight, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>Die Familien für die Auswahl: Kennung, Name und Paket.</summary>
    public static IEnumerable<Dictionary<string, object?>> Families(string root) => Scan(root)
        .GroupBy(face => face.Id, StringComparer.Ordinal)
        .Select(group => new Dictionary<string, object?>
        {
            ["id"] = group.Key,
            ["name"] = group.First().Family,
            ["pack"] = group.First().Pack
        });

    /// <summary>
    /// Die <c>@font-face</c>-Regeln. Die Adressen sind relativ zu <c>/Skyfin/fonts/css</c>, damit sie auch
    /// hinter einem Proxy mit Unterpfad stimmen.
    /// </summary>
    public static string Css(string root)
    {
        var css = new StringBuilder();
        foreach (var face in Scan(root))
        {
            var url = string.Join('/', face.RelativePath.Split('/').Select(Uri.EscapeDataString));
            css.Append(CultureInfo.InvariantCulture, $"@font-face{{font-family:\"SF:{face.Id}\";src:url(\"file/{url}\") format(\"{face.Format}\");")
                .Append(CultureInfo.InvariantCulture, $"font-weight:{face.Weight};font-style:{face.Style};font-display:swap}}\n");
        }

        return css.ToString();
    }

    /// <summary>
    /// Vollständiger Pfad und Inhaltstyp zu einer Datei aus der Liste; <c>null</c> für alles andere.
    /// Ausgeliefert wird nur, was <see cref="Scan"/> selbst gefunden hat – kein freier Zugriff auf Pfade.
    /// </summary>
    public static (string Path, string ContentType)? Resolve(string root, string? relative)
    {
        var face = Scan(root).FirstOrDefault(entry => string.Equals(entry.RelativePath, relative, StringComparison.Ordinal));
        if (face is null)
        {
            return null;
        }

        var full = Path.GetFullPath(Path.Combine(root, face.RelativePath));
        return File.Exists(full) ? (full, Types[Path.GetExtension(full)].ContentType) : null;
    }

    /// <summary>Gültige Kennung einer eigenen Schrift in den Einstellungen (<c>Font:Paket/Familie</c>).</summary>
    public static bool IsFontSetting(string? value) =>
        value is { Length: > 5 and <= 130 } && value.StartsWith("Font:", StringComparison.Ordinal)
        && value.AsSpan(5).IndexOfAnyExcept("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 _.,()&+-/") < 0;
}
