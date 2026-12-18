using System.Text.Json;

namespace Jellyfin.Plugin.Skyfin.Wishes;

/// <summary>Wer sich einen Titel wünscht. Seen ist der Stand, den er zuletzt gesehen hat; weicht er ab, gibt es etwas Neues.</summary>
public sealed class Wisher
{
    public Guid UserId { get; set; }

    public DateTime At { get; set; }

    public string Seen { get; set; } = WishStore.Open;
}

/// <summary>Ein gewünschter Film oder eine Serie. Mehrere Nutzer können sich denselben Titel wünschen.</summary>
public sealed class Wish
{
    /// <summary>„movie-123“ oder „tv-123“ (Nummer bei TMDb).</summary>
    public string Id { get; set; } = string.Empty;

    public WishTitle Title { get; set; } = new(string.Empty, 0, string.Empty, string.Empty, string.Empty, string.Empty);

    public string Status { get; set; } = WishStore.Open;

    public List<Wisher> Users { get; set; } = [];

    /// <summary>Seit wann der Titel in der Bibliothek ist.</summary>
    public DateTime? ThereSince { get; set; }
}

public sealed record WishTitle(string Media, long Tmdb, string Title, string Year, string Poster, string Overview)
{
    public string Id => $"{Media}-{Tmdb}";
}

/// <summary>Merkt sich die Wünsche in einer Datei bei den Plugin-Einstellungen.</summary>
public sealed class WishStore
{
    public const string Open = "open";
    public const string Coming = "coming";
    public const string Rejected = "rejected";
    public const string There = "there";

    /// <summary>So viele offene Wünsche darf ein Nutzer gleichzeitig haben.</summary>
    public const int MaxOpen = 20;

    private static readonly JsonSerializerOptions Format = new() { WriteIndented = true };

    private readonly string _path;

    public WishStore(string path)
    {
        _path = path;
        All = File.Exists(path) ? JsonSerializer.Deserialize<List<Wish>>(File.ReadAllText(path)) ?? [] : [];
    }

    public List<Wish> All { get; }

    /// <summary>Alles, was Wünsche liest oder ändert, läuft nacheinander.</summary>
    public SemaphoreSlim Gate { get; } = new(1, 1);

    public void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var draft = _path + ".neu";
        File.WriteAllText(draft, JsonSerializer.Serialize(All, Format));
        File.Move(draft, _path, true);
    }
}
