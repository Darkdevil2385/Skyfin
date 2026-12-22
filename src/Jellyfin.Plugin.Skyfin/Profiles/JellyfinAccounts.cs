using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using MediaBrowser.Common.Extensions;
using MediaBrowser.Controller.Authentication;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Providers;
using MediaBrowser.Controller.QuickConnect;
using MediaBrowser.Controller.Session;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Profile als echte Jellyfin-Konten.</summary>
public sealed partial class JellyfinAccounts : IProfileAccounts
{
    private readonly IUserManager _users;

    private readonly ISessionManager _sessions;

    private readonly IProviderManager _images;

    private readonly IServerConfigurationManager _configuration;

    private readonly IQuickConnect _quickConnect;

    public JellyfinAccounts(IUserManager users, ISessionManager sessions, IProviderManager images, IServerConfigurationManager configuration, IQuickConnect quickConnect)
    {
        _users = users;
        _sessions = sessions;
        _images = images;
        _configuration = configuration;
        _quickConnect = quickConnect;
    }

    public string Mode => Plugin.Instance?.Configuration.Profiles ?? "Off";

    public bool QuickConnect => _quickConnect.IsEnabled;

    public ProfileAccount? Find(Guid id)
    {
        if (_users.GetUserById(id) is not { } user)
        {
            return null;
        }

        var dto = _users.GetUserDto(user, string.Empty);
        var policy = dto.Policy;
        return new ProfileAccount(
            id,
            user.Username,
            policy.IsAdministrator,
            policy.MaxParentalRating is not null || policy.AccessSchedules is { Length: > 0 },
            policy.IsDisabled,
            dto.PrimaryImageTag);
    }

    public async Task<Guid> CreateAsync(Guid ownerId, string name, int? age)
    {
        var owner = _users.GetUserById(ownerId) ?? throw new InvalidOperationException("Inhaber fehlt");
        // Erlaubt sind in Kontonamen nur Buchstaben, Ziffern und wenige Zeichen.
        var wanted = NotAllowed().Replace($"{owner.Username} - {name}", string.Empty).Trim();
        var account = wanted;
        for (var number = 2; _users.GetUserByName(account) is not null; number++)
        {
            account = $"{wanted} {number}";
        }

        var user = await _users.CreateUserAsync(account).ConfigureAwait(false);
        try
        {
            // Ein neues Konto hat kein Passwort und wäre bis hierher für jeden offen: deshalb als Erstes.
            await _users.ChangePassword(user.Id, Convert.ToHexString(RandomNumberGenerator.GetBytes(24))).ConfigureAwait(false);
            await ApplyAsync(user.Id, ownerId, age).ConfigureAwait(false);
            await _users.UpdateConfigurationAsync(user.Id, _users.GetUserDto(owner, string.Empty).Configuration).ConfigureAwait(false);
        }
        catch
        {
            await _users.DeleteUserAsync(user.Id).ConfigureAwait(false);
            throw;
        }

        return user.Id;
    }

    public async Task ApplyAsync(Guid id, Guid ownerId, int? age)
    {
        if (_users.GetUserById(id) is not { } user || _users.GetUserById(ownerId) is not { } owner)
        {
            throw new InvalidOperationException("Konto fehlt");
        }

        var policy = _users.GetUserDto(user, string.Empty).Policy;
        var from = _users.GetUserDto(owner, string.Empty).Policy;

        policy.IsAdministrator = false;
        policy.IsHidden = true;
        policy.EnableContentDeletion = false;
        policy.EnableContentDeletionFromFolders = [];
        policy.EnableCollectionManagement = false;
        policy.EnableSubtitleManagement = false;
        policy.EnableLyricManagement = false;
        policy.EnableLiveTvManagement = false;
        policy.EnableRemoteControlOfOtherUsers = false;

        // Was der Inhaber nicht sehen oder nutzen darf, darf auch das Profil nicht.
        policy.EnableAllFolders = from.EnableAllFolders;
        policy.EnabledFolders = from.EnabledFolders;
        policy.BlockedMediaFolders = from.BlockedMediaFolders;
        policy.EnableAllChannels = from.EnableAllChannels;
        policy.EnabledChannels = from.EnabledChannels;
        policy.BlockedChannels = from.BlockedChannels;
        policy.BlockedTags = from.BlockedTags;
        policy.AllowedTags = from.AllowedTags;
        policy.EnableRemoteAccess = from.EnableRemoteAccess;
        policy.EnableLiveTvAccess = from.EnableLiveTvAccess;
        policy.EnableMediaPlayback = from.EnableMediaPlayback;
        policy.EnableAudioPlaybackTranscoding = from.EnableAudioPlaybackTranscoding;
        policy.EnableVideoPlaybackTranscoding = from.EnableVideoPlaybackTranscoding;
        policy.EnablePlaybackRemuxing = from.EnablePlaybackRemuxing;
        policy.ForceRemoteSourceTranscoding = from.ForceRemoteSourceTranscoding;
        policy.EnableContentDownloading = from.EnableContentDownloading;
        policy.RemoteClientBitrateLimit = from.RemoteClientBitrateLimit;
        policy.SyncPlayAccess = from.SyncPlayAccess;

        policy.MaxParentalRating = age;
        policy.MaxParentalSubRating = null;
        policy.BlockUnratedItems = age is null
            ? from.BlockUnratedItems
            : [UnratedItem.Movie, UnratedItem.Series, UnratedItem.Trailer, UnratedItem.LiveTvProgram, UnratedItem.ChannelContent, UnratedItem.Other];
        await _users.UpdatePolicyAsync(id, policy).ConfigureAwait(false);
    }

    /// <summary>Derselbe Weg wie beim Hochladen eines Profilbilds in Jellyfin.</summary>
    public async Task SetAvatarAsync(Guid id, string avatar)
    {
        var user = _users.GetUserById(id) ?? throw new InvalidOperationException("Konto fehlt");
        await using var picture = typeof(Avatars).Assembly.GetManifestResourceStream($"Jellyfin.Plugin.Skyfin.Web.avatars.{avatar.Replace('/', '.')}.webp")
            ?? throw new InvalidOperationException("Avatar fehlt");
        if (user.ProfileImage is not null)
        {
            await _users.ClearProfileImageAsync(user).ConfigureAwait(false);
        }

        user.ProfileImage = new ImageInfo(Path.Combine(_configuration.ApplicationPaths.UserConfigurationDirectoryPath, user.Username, "profile.webp"));
        await _images.SaveImage(picture, "image/webp", user.ProfileImage.Path).ConfigureAwait(false);
        await _users.UpdateUserAsync(user).ConfigureAwait(false);
    }

    public async Task DeleteAsync(Guid id)
    {
        if (Find(id) is not { } account)
        {
            return;
        }

        if (account.Admin)
        {
            throw new InvalidOperationException("Ein Administrator wird nie über die Profile gelöscht");
        }

        await _sessions.RevokeUserTokens(id, null).ConfigureAwait(false);
        await _users.DeleteUserAsync(id).ConfigureAwait(false);
    }

    public async Task<string> SignInAsync(Guid id, ProfileDevice device)
    {
        var user = _users.GetUserById(id) ?? throw new InvalidOperationException("Konto fehlt");
        var result = await _sessions.AuthenticateDirect(new AuthenticationRequest
        {
            UserId = id,
            Username = user.Username,
            App = device.App,
            AppVersion = device.Version,
            DeviceId = device.Id,
            DeviceName = device.Name,
            RemoteEndPoint = device.Address
        }).ConfigureAwait(false);
        return result.AccessToken;
    }

    public Task SignOutAsync(string token) => _sessions.Logout(token);

    public async Task<TvResult> ConnectAsync(Guid id, string code)
    {
        if (!QuickConnect)
        {
            return TvResult.Off;
        }

        try
        {
            return await _quickConnect.AuthorizeRequest(id, code).ConfigureAwait(false) ? TvResult.Connected : TvResult.Unknown;
        }
        catch (Exception ex) when (ex is ResourceNotFoundException or InvalidOperationException)
        {
            // Vertippt, abgelaufen oder schon benutzt.
            return TvResult.Unknown;
        }
        catch (AuthenticationException)
        {
            return TvResult.Off;
        }
    }

    [GeneratedRegex(@"[^\w \-'._@+]")]
    private static partial Regex NotAllowed();
}
