using System.Text.Json;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Skyfin.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;

namespace Jellyfin.Plugin.Skyfin.Wishes;

public sealed class JellyfinWishes : IWishWorld
{
    private readonly IUserManager _users;

    private readonly ILibraryManager _library;

    private readonly IHttpClientFactory _clients;

    public JellyfinWishes(IUserManager users, ILibraryManager library, IHttpClientFactory clients)
    {
        _users = users;
        _library = library;
        _clients = clients;
    }

    private static string Key => (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();

    public bool Enabled => Plugin.Instance?.Configuration.Wishes == true && Key.Length > 0;

    public WishUser? Find(Guid userId)
    {
        if (_users.GetUserById(userId) is not { } user)
        {
            return null;
        }

        var policy = _users.GetUserDto(user, string.Empty).Policy;
        return new WishUser(user.Username, policy.IsAdministrator, policy.MaxParentalRating is not null);
    }

    public (bool There, Guid? ItemId) Look(string media, long tmdb, Guid userId)
    {
        var items = _library.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [media == "tv" ? BaseItemKind.Series : BaseItemKind.Movie],
            HasAnyProviderId = new Dictionary<string, string> { ["Tmdb"] = tmdb.ToString(System.Globalization.CultureInfo.InvariantCulture) },
            Recursive = true,
            IsVirtualItem = false
        });
        var user = _users.GetUserById(userId);
        var visible = user is null ? null : items.FirstOrDefault(item => item.IsVisibleStandalone(user));
        return (items.Count > 0, visible?.Id);
    }

    public async Task<IReadOnlyList<WishTitle>?> SearchAsync(string text, string language, CancellationToken cancel)
    {
        using var result = await Tmdb.GetAsync(_clients, Key, $"search/multi?language={language}&include_adult=false&query={Uri.EscapeDataString(text)}", cancel).ConfigureAwait(false);
        if (result.Document is null || !result.Document.RootElement.TryGetProperty("results", out var list) || list.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        return list.EnumerateArray()
            .Select(entry => (Entry: entry, Media: Text(entry, "media_type")))
            .Where(found => found.Media is "movie" or "tv")
            .Select(found => Read(found.Media, found.Entry))
            .OfType<WishTitle>()
            .ToList();
    }

    public async Task<WishTitle?> TitleAsync(string media, long tmdb, string language, CancellationToken cancel)
    {
        using var result = await Tmdb.GetAsync(_clients, Key, $"{media}/{tmdb}?language={language}", cancel).ConfigureAwait(false);
        return result.Document is null || (result.Document.RootElement.TryGetProperty("adult", out var adult) && adult.ValueKind == JsonValueKind.True)
            ? null
            : Read(media, result.Document.RootElement);
    }

    private static WishTitle? Read(string media, JsonElement entry)
    {
        var title = Text(entry, media == "tv" ? "name" : "title");
        var date = Text(entry, media == "tv" ? "first_air_date" : "release_date");
        return title.Length == 0 || !entry.TryGetProperty("id", out var id) || !id.TryGetInt64(out var number)
            ? null
            : new WishTitle(media, number, title, date.Length >= 4 ? date[..4] : string.Empty, Text(entry, "poster_path"), Text(entry, "overview"));
    }

    private static string Text(JsonElement entry, string name) =>
        entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? string.Empty : string.Empty;
}
