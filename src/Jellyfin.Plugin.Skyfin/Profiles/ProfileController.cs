using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>
/// Mehrere Profile unter einem Login („Wer schaut?“). Regeln: Gewechselt wird nur innerhalb der eigenen Gruppe, die PIN prüft
/// der Server. Ob der Inhaber eine PIN setzt, entscheidet er selbst; ohne kommt jedes Profil in sein Konto, darauf weist die Oberfläche hin.
/// </summary>
[ApiController]
[Authorize]
[Route("Skyfin/profiles")]
[RequestSizeLimit(8 * 1024)]
public class ProfileController : ControllerBase
{
    private static readonly int[] Ages = [0, 6, 12, 16];

    private readonly ProfileStore _store;

    private readonly IProfileAccounts _accounts;

    private readonly ILogger<ProfileController> _logger;

    public ProfileController(ProfileStore store, IProfileAccounts accounts, ILogger<ProfileController> logger)
    {
        _store = store;
        _accounts = accounts;
        _logger = logger;
    }

    /// <summary>Pin: vier Ziffern setzen, leerer Text entfernt sie, weglassen lässt sie, wie sie ist. OwnerPin gilt für den Inhaber selbst.</summary>
    public sealed record ProfileRequest(
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("age")] int? Age,
        [property: JsonPropertyName("avatar")] string? Avatar,
        [property: JsonPropertyName("pin")] string? Pin,
        [property: JsonPropertyName("ownerPin")] string? OwnerPin,
        [property: JsonPropertyName("screenMinutes")] int? ScreenMinutes = null,
        [property: JsonPropertyName("screenFrom")] int? ScreenFrom = null,
        [property: JsonPropertyName("screenUntil")] int? ScreenUntil = null);

    public sealed record BonusRequest([property: JsonPropertyName("minutes")] int Minutes);

    public sealed record SwitchRequest([property: JsonPropertyName("pin")] string? Pin);

    public sealed record TvRequest([property: JsonPropertyName("code")] string? Code, [property: JsonPropertyName("pin")] string? Pin);

    private Guid Me => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    [HttpGet]
    public Task<ActionResult> List() => Run(() => Task.FromResult<ActionResult>(Json(Describe())));

    [HttpPost]
    public Task<ActionResult> Create([FromBody] ProfileRequest request) => Run(async () =>
    {
        if (!MayManage(out var group) || _accounts.Find(Me) is not { } me)
        {
            return Forbidden("owner");
        }

        if (Clean(request.Name) is not { } name || !Valid(request) || (request.Pin is { Length: 0 }))
        {
            return Problem("input", StatusCodes.Status400BadRequest);
        }

        var fresh = group is null;
        group ??= new ProfileGroup { Owner = new Profile { UserId = Me, Name = me.Name } };
        if (group.Others.Count + 1 >= ProfileStore.MaxProfiles)
        {
            return Problem("full", StatusCodes.Status409Conflict);
        }

        if (Taken(group, name, null))
        {
            return Problem("name", StatusCodes.Status409Conflict);
        }

        var id = await _accounts.CreateAsync(Me, name, request.Age).ConfigureAwait(false);
        var profile = new Profile { UserId = id, Name = name, Age = request.Age };
        Screen(profile, request);
        if (request.Pin is not null)
        {
            ProfileStore.SetPin(profile, request.Pin);
        }

        if (group.Owner.PinHash is null && request.OwnerPin is not null)
        {
            ProfileStore.SetPin(group.Owner, request.OwnerPin);
        }

        group.Others.Add(profile);
        if (fresh)
        {
            _store.Add(group);
        }

        _store.Save();
        await AvatarAsync(id, request.Avatar).ConfigureAwait(false);
        return Json(Describe());
    });

    [HttpPost("{id:guid}")]
    public Task<ActionResult> Update([FromRoute] Guid id, [FromBody] ProfileRequest request) => Run(async () =>
    {
        if (!MayManage(out var group) || group?.Find(id) is not { } profile)
        {
            return Forbidden("owner");
        }

        if (Clean(request.Name) is not { } name || !Valid(request))
        {
            return Problem("input", StatusCodes.Status400BadRequest);
        }

        if (Taken(group, name, id))
        {
            return Problem("name", StatusCodes.Status409Conflict);
        }

        var owner = profile == group.Owner;
        if (!owner)
        {
            await _accounts.ApplyAsync(id, group.Owner.UserId, request.Age).ConfigureAwait(false);
            profile.Age = request.Age;
            Screen(profile, request);
        }

        profile.Name = name;
        if (request.Pin is not null)
        {
            ProfileStore.SetPin(profile, request.Pin.Length == 0 ? null : request.Pin);
        }

        _store.Save();
        await AvatarAsync(id, request.Avatar).ConfigureAwait(false);
        return Json(Describe());
    });

    /// <summary>Löscht das Profil samt Konto und Verlauf. Nur Konten, die Skyfin selbst angelegt hat, nie den Inhaber.</summary>
    [HttpDelete("{id:guid}")]
    public Task<ActionResult> Delete([FromRoute] Guid id) => Run(async () =>
    {
        if (!MayManage(out var group) || group?.Others.FirstOrDefault(p => p.UserId == id) is not { } profile)
        {
            return Forbidden("owner");
        }

        await _accounts.DeleteAsync(id).ConfigureAwait(false);
        group.Others.Remove(profile);
        if (group.Others.Count == 0)
        {
            _store.Remove(group);
        }

        _store.Save();
        return Json(Describe());
    });

    /// <summary>Bildschirmzeit des eigenen Profils, für den Hinweis in der Oberfläche.</summary>
    [HttpGet("screen")]
    public Task<ActionResult> MyScreen() => Run(() =>
    {
        var profile = _store.GroupOf(Me) is { } group && group.Owner.UserId != Me ? group.Find(Me) : null;
        if (profile is null || !ScreenTime.Limited(profile))
        {
            return Task.FromResult<ActionResult>(Json(new { limited = false }));
        }

        var status = ScreenTime.Status(profile, ScreenTime.Clock());
        return Task.FromResult<ActionResult>(Json(new { limited = true, blocked = status.Blocked, reason = status.Reason, left = status.Left, from = profile.ScreenFrom, until = profile.ScreenUntil }));
    });

    /// <summary>Inhaber: einem Profil für heute Zeit schenken.</summary>
    [HttpPost("{id:guid}/bonus")]
    public Task<ActionResult> Bonus([FromRoute] Guid id, [FromBody] BonusRequest request) => Run(() =>
    {
        if (!MayManage(out var group) || group?.Others.FirstOrDefault(p => p.UserId == id) is not { } profile)
        {
            return Task.FromResult<ActionResult>(Forbidden("owner"));
        }

        if (request.Minutes is < 5 or > 240 || !ScreenTime.Limited(profile))
        {
            return Task.FromResult<ActionResult>(Problem("input", StatusCodes.Status400BadRequest));
        }

        ScreenTime.Roll(profile, ScreenTime.Clock());
        profile.BonusMinutes = Math.Min(600, profile.BonusMinutes + request.Minutes);
        profile.Warned = null; // vor dem neuen Ende wieder warnen
        _store.Save();
        return Task.FromResult<ActionResult>(Json(Describe()));
    });

    /// <summary>Wechselt das Profil. Für das eigene Profil wird nur die PIN geprüft.</summary>
    [HttpPost("{id:guid}/switch")]
    public Task<ActionResult> Switch([FromRoute] Guid id, [FromBody] SwitchRequest request) => Run(async () =>
    {
        if (Refuse(id, request.Pin, out var group, out var target) is { } refusal)
        {
            return refusal;
        }

        if (id == Me)
        {
            return Json(new { same = true });
        }

        await RefreshAsync(group, target).ConfigureAwait(false);

        var device = new ProfileDevice(Claim("Client"), Claim("Version"), Claim("DeviceId"), Claim("Device"), HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty);
        var token = await _accounts.SignInAsync(id, device).ConfigureAwait(false);
        // Der alte Schlüssel darf nicht weiter gelten: Er könnte der des Administrators sein.
        await _accounts.SignOutAsync(Claim("Token")).ConfigureAwait(false);
        return Json(new { token, userId = id.ToString("N") });
    });

    /// <summary>Meldet einen Fernseher als dieses Profil an: Er zeigt einen Quick-Connect-Code, hier wird er freigegeben.</summary>
    [HttpPost("{id:guid}/tv")]
    public Task<ActionResult> Tv([FromRoute] Guid id, [FromBody] TvRequest request) => Run(async () =>
    {
        var code = new string((request.Code ?? string.Empty).Where(c => !char.IsWhiteSpace(c)).ToArray());
        if (code.Length != 6 || !code.All(char.IsAsciiDigit))
        {
            return Problem("code", StatusCodes.Status400BadRequest);
        }

        if (Refuse(id, request.Pin, out var group, out var target) is { } refusal)
        {
            return refusal;
        }

        await RefreshAsync(group, target).ConfigureAwait(false);
        return await _accounts.ConnectAsync(id, code).ConfigureAwait(false) switch
        {
            TvResult.Connected => Json(new { connected = true }),
            TvResult.Off => Problem("off", StatusCodes.Status409Conflict),
            _ => Problem("code", StatusCodes.Status404NotFound)
        };
    });

    /// <summary>In ein Profil kommt nur, wer zur selben Gruppe gehört und die PIN kennt. Null, wenn nichts dagegen spricht.</summary>
    private ContentResult? Refuse(Guid id, string? pin, out ProfileGroup group, out Profile target)
    {
        group = _store.GroupOf(Me)!;
        target = group?.Find(id)!;
        if (target is null
            || _accounts.Find(id) is not { Disabled: false }
            || _accounts.Find(group!.Owner.UserId) is not { Disabled: false })
        {
            return Forbidden("group");
        }

        return _store.CheckPin(target, pin) switch
        {
            PinResult.Locked => Json(new { reason = "locked", minutes = (int)Math.Ceiling((target.LockedUntil - DateTime.UtcNow).TotalMinutes) }, StatusCodes.Status423Locked),
            PinResult.Wrong => Forbidden("pin"),
            _ => null
        };
    }

    /// <summary>Hat der Administrator dem Inhaber Bibliotheken gegeben oder genommen, gilt das ab jetzt auch hier.</summary>
    private Task RefreshAsync(ProfileGroup group, Profile target) =>
        target == group.Owner ? Task.CompletedTask : _accounts.ApplyAsync(target.UserId, group.Owner.UserId, target.Age);

    private string Claim(string name) => User.FindFirstValue("Jellyfin-" + name) ?? string.Empty;

    private async Task<ActionResult> Run(Func<Task<ActionResult>> work)
    {
        if (_accounts.Mode is not ("Admins" or "All"))
        {
            return NotFound();
        }

        if (Me == Guid.Empty)
        {
            return Forbidden("user");
        }

        await _store.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            return await work().ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException or IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "Skyfin: Profil konnte nicht bearbeitet werden");
            return Problem("server", StatusCodes.Status500InternalServerError);
        }
        finally
        {
            _store.Gate.Release();
        }
    }

    /// <summary>Verwalten darf, wer Inhaber ist oder es mit dem ersten Profil wird.</summary>
    private bool MayManage(out ProfileGroup? group)
    {
        group = _store.GroupOf(Me);
        return _accounts.Find(Me) is { Disabled: false, Restricted: false } me
            && (_accounts.Mode == "All" || me.Admin)
            && (group is null || group.Owner.UserId == Me);
    }

    private object Describe()
    {
        var manage = MayManage(out var group);
        var owner = _accounts.Find(group?.Owner.UserId ?? Me);
        var now = ScreenTime.Clock();
        var all = group is null ? [new Profile { UserId = Me, Name = owner?.Name ?? string.Empty }] : group.Others.Prepend(group.Owner);
        return new
        {
            current = Me.ToString("N"),
            manage,
            tv = _accounts.QuickConnect,
            max = ProfileStore.MaxProfiles,
            profiles = all
                .Select(p => (Profile: p, Account: _accounts.Find(p.UserId)))
                .Where(p => p.Account is { Disabled: false })
                .Select(p => new
                {
                    id = p.Profile.UserId.ToString("N"),
                    name = p.Profile.Name,
                    age = p.Profile.Age,
                    pin = p.Profile.PinHash is not null,
                    owner = p.Profile.UserId == (group?.Owner.UserId ?? Me),
                    admin = p.Account!.Admin,
                    image = p.Account.ImageTag,
                    screen = ScreenTime.Limited(p.Profile) && (manage || p.Profile.UserId == Me) ? Screen(p.Profile, now) : null
                }),
            clock = now.ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture)
        };
    }

    private static object Screen(Profile profile, DateTime now)
    {
        var status = ScreenTime.Status(profile, now);
        return new { minutes = profile.ScreenMinutes, from = profile.ScreenFrom, until = profile.ScreenUntil, used = status.Used, bonus = profile.UsedDay == ScreenTime.Day(now) ? profile.BonusMinutes : 0, left = status.Left, blocked = status.Blocked };
    }

    private static void Screen(Profile profile, ProfileRequest request)
    {
        profile.ScreenMinutes = request.ScreenMinutes;
        profile.ScreenFrom = request.ScreenFrom;
        profile.ScreenUntil = request.ScreenFrom is null ? null : request.ScreenUntil;
    }

    private async Task AvatarAsync(Guid id, string? avatar)
    {
        if (Avatars.Check(avatar) is not { } known)
        {
            return;
        }

        try
        {
            await _accounts.SetAvatarAsync(id, known).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is InvalidOperationException or IOException or UnauthorizedAccessException)
        {
            // Ohne Bild ist das Profil trotzdem nutzbar.
            _logger.LogWarning(ex, "Skyfin: Avatar konnte nicht gesetzt werden");
        }
    }

    private static bool Valid(ProfileRequest request) =>
        (request.Age is null || Ages.Contains(request.Age.Value))
        && (string.IsNullOrEmpty(request.Pin) || ProfileStore.IsPin(request.Pin))
        && (request.OwnerPin is null || ProfileStore.IsPin(request.OwnerPin))
        && (request.ScreenMinutes is null or (>= 5 and <= 720))
        && ((request.ScreenFrom is null && request.ScreenUntil is null)
            || (request.ScreenFrom is >= 0 and <= 23 && request.ScreenUntil is >= 1 and <= 24 && request.ScreenFrom != request.ScreenUntil));

    private static string? Clean(string? name)
    {
        var text = new string((name ?? string.Empty).Where(c => !char.IsControl(c)).ToArray()).Trim();
        return text.Length is > 0 and <= 24 ? text : null;
    }

    private static bool Taken(ProfileGroup group, string name, Guid? except) =>
        group.Others.Prepend(group.Owner).Any(p => p.UserId != except && string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase));

    private ContentResult Forbidden(string reason) => Problem(reason, StatusCodes.Status403Forbidden);

    private ContentResult Problem(string reason, int status) => Json(new { reason }, status);

    private ContentResult Json(object data, int status = StatusCodes.Status200OK)
    {
        Response.Headers.CacheControl = "no-store";
        return new ContentResult { Content = JsonSerializer.Serialize(data), ContentType = "application/json; charset=utf-8", StatusCode = status };
    }
}
