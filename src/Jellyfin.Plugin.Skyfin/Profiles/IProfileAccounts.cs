namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Was die Profile über ein Konto wissen müssen. Restricted = Jugendschutz oder Zeitplan.</summary>
public sealed record ProfileAccount(Guid Id, string Name, bool Admin, bool Restricted, bool Disabled, string? ImageTag);

/// <summary>Von welchem Gerät die Anfrage kommt; die neue Sitzung gehört zum selben.</summary>
public sealed record ProfileDevice(string App, string Version, string Id, string Name, string Address);

/// <summary>Unknown: Den Code gibt es nicht (mehr). Off: Quick Connect ist auf dem Server ausgeschaltet.</summary>
public enum TvResult
{
    Connected,
    Unknown,
    Off
}

/// <summary>Verbindung zu den Konten. Im Testserver steht dahinter ein Ersatz.</summary>
public interface IProfileAccounts
{
    /// <summary>Off, Admins oder All: wer Profile anlegen darf.</summary>
    string Mode { get; }

    /// <summary>Ist Quick Connect auf dem Server eingeschaltet? Ohne zeigt auch der Fernseher keinen Code.</summary>
    bool QuickConnect { get; }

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

    /// <summary>Gibt den Quick-Connect-Code eines anderen Geräts frei; es meldet sich dann als dieses Konto an.</summary>
    Task<TvResult> ConnectAsync(Guid id, string code);
}
