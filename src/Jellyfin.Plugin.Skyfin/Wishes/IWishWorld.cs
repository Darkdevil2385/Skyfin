namespace Jellyfin.Plugin.Skyfin.Wishes;

/// <summary>Restricted: Konto mit Jugendschutz. Es darf nicht wünschen, weil die Suche bei TMDb keine Altersgrenze kennt.</summary>
public sealed record WishUser(string Name, bool Admin, bool Restricted);

/// <summary>Was die Wünsche von Jellyfin und TMDb wissen müssen. Im Testserver durch eine Attrappe ersetzt.</summary>
public interface IWishWorld
{
    bool Enabled { get; }

    WishUser? Find(Guid userId);

    /// <summary>Ist der Titel in der Bibliothek? ItemId nur, wenn dieser Nutzer ihn sehen darf.</summary>
    (bool There, Guid? ItemId) Look(string media, long tmdb, Guid userId);

    /// <summary>null, wenn TMDb nicht antwortet.</summary>
    Task<IReadOnlyList<WishTitle>?> SearchAsync(string text, string language, CancellationToken cancel);

    Task<WishTitle?> TitleAsync(string media, long tmdb, string language, CancellationToken cancel);
}
