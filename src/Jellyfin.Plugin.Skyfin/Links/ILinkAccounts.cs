namespace Jellyfin.Plugin.Skyfin.Links;

public enum LinkResult
{
    Ok,
    Wrong,

    /// <summary>Das Passwort kann stimmen, aber das Konto darf gerade nicht: gesperrt, Zeitplan, zu viele Geräte.</summary>
    Refused
}

/// <summary>Anmeldung mit Name und Passwort. Im Testserver steht dahinter ein Ersatz.</summary>
public interface ILinkAccounts
{
    string ServerName { get; }

    /// <param name="address">Adresse des Handys, von dem das Passwort kommt.</param>
    Task<(LinkResult Result, LinkSignIn? SignIn)> SignInAsync(string name, string password, LinkDevice device, string address);
}
