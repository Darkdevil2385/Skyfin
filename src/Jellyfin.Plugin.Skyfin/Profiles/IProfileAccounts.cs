namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Was die Profile über ein Konto wissen müssen. Restricted = Jugendschutz oder Zeitplan.</summary>
public sealed record ProfileAccount(Guid Id, string Name, bool Admin, bool Restricted, bool Disabled, string? ImageTag);

/// <summary>Von welchem Gerät die Anfrage kommt; die neue Sitzung gehört zum selben.</summary>
public sealed record ProfileDevice(string App, string Version, string Id, string Name, string Address);

/// <summary>Verbindung zu den Konten. Im Testserver steht dahinter ein Ersatz.</summary>
public interface IProfileAccounts
{
    /// <summary>Off, Admins oder All: wer Profile anlegen darf.</summary>
    string Mode { get; }

    ProfileAccount? Find(Guid id);

    /// <summary>Legt ein Konto mit zufälligem Passwort an, das nicht auf der Anmeldeseite steht.</summary>
    Task<Guid> CreateAsync(Guid ownerId, string name, int? age);

    /// <summary>Gleicht die Rechte mit dem Inhaber ab und setzt die Altersgrenze.</summary>
    Task ApplyAsync(Guid id, Guid ownerId, int? age);

    Task SetAvatarAsync(Guid id, string avatar);

    Task DeleteAsync(Guid id);

    /// <summary>Meldet das Konto ohne Passwort an und liefert den Zugangsschlüssel.</summary>
    Task<string> SignInAsync(Guid id, ProfileDevice device);

    Task SignOutAsync(string token);
}
