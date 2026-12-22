using System.Security.Cryptography;

namespace Jellyfin.Plugin.Skyfin.Links;

/// <summary>Ein Fernseher, der auf die Anmeldung vom Handy wartet. Code steht im QR-Code, Secret kennt nur der Fernseher.</summary>
public sealed class Link
{
    public required string Code { get; init; }

    public required string Secret { get; init; }

    public required LinkDevice Device { get; init; }

    public required DateTime Expires { get; init; }

    public bool Seen { get; set; }

    public bool Busy { get; set; }

    public int Failures { get; set; }

    public LinkSignIn? SignIn { get; set; }
}

/// <summary>Das Gerät, dem die Anmeldung gehört. Title ist der Name, den der Nutzer auf dem Handy liest.</summary>
public sealed record LinkDevice(string App, string Version, string Id, string Name, string Title, string Address);

public sealed record LinkSignIn(string Token, string UserId);

/// <summary>Offene Verbindungen. Nur im Speicher: Nach einem Neustart zeigt der Fernseher einen neuen Code.</summary>
public sealed class LinkStore
{
    /// <summary>Falsche Passwörter je Code; danach braucht es einen neuen.</summary>
    public const int MaxFailures = 5;

    private const int MaxPerAddress = 10;

    private const int MaxOpen = 200;

    // Ohne 0/O, 1/I/L: Der Code muss sich auch abtippen lassen.
    private const string Letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    private readonly Lock _gate = new();

    private readonly Dictionary<string, Link> _links = [];

    public static TimeSpan Lifetime { get; set; } = TimeSpan.FromMinutes(5);

    /// <summary>Null, wenn von dieser Adresse oder insgesamt zu viele offen sind. Ein neuer Code ersetzt den alten desselben Geräts.</summary>
    public Link? Open(LinkDevice device)
    {
        lock (_gate)
        {
            Sweep();
            foreach (var old in _links.Values.Where(l => l.Device.Id == device.Id && l.Device.Address == device.Address && !l.Busy && l.SignIn is null).ToList())
            {
                _links.Remove(old.Code);
            }

            if (_links.Count >= MaxOpen || _links.Values.Count(l => l.Device.Address == device.Address) >= MaxPerAddress)
            {
                return null;
            }

            string code;
            do
            {
                code = RandomNumberGenerator.GetString(Letters, 8);
            }
            while (_links.ContainsKey(code));

            return _links[code] = new Link
            {
                Code = code,
                Secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                Device = device,
                Expires = DateTime.UtcNow + Lifetime
            };
        }
    }

    /// <summary>Das Handy öffnet die Seite: Welcher Fernseher ist gemeint?</summary>
    public Link? Look(string? code)
    {
        lock (_gate)
        {
            if (Find(code) is not { SignIn: null } link)
            {
                return null;
            }

            link.Seen = true;
            return link;
        }
    }

    /// <summary>Reserviert den Code für einen Anmeldeversuch, damit nicht viele Passwörter gleichzeitig geprüft werden.</summary>
    public Link? Begin(string? code)
    {
        lock (_gate)
        {
            if (Find(code) is not { SignIn: null, Busy: false } link)
            {
                return null;
            }

            link.Busy = true;
            return link;
        }
    }

    /// <summary>Wie viele Versuche bleiben; null beendet die Verbindung.</summary>
    public int End(Link link, LinkSignIn? signIn, bool counts = true)
    {
        lock (_gate)
        {
            link.Busy = false;
            link.SignIn = signIn;
            if (signIn is null && counts && ++link.Failures >= MaxFailures)
            {
                _links.Remove(link.Code);
            }

            return Math.Max(0, MaxFailures - link.Failures);
        }
    }

    /// <summary>Fragt der Fernseher nach der Anmeldung, bekommt er sie genau einmal.</summary>
    public (string State, LinkSignIn? SignIn) Collect(string? secret)
    {
        lock (_gate)
        {
            Sweep();
            var known = System.Text.Encoding.ASCII.GetBytes(secret ?? string.Empty);
            var link = _links.Values.FirstOrDefault(l => CryptographicOperations.FixedTimeEquals(System.Text.Encoding.ASCII.GetBytes(l.Secret), known));
            if (link is null)
            {
                return ("gone", null);
            }

            if (link.SignIn is { } signIn)
            {
                _links.Remove(link.Code);
                return ("done", signIn);
            }

            return (link.Seen ? "seen" : "waiting", null);
        }
    }

    private Link? Find(string? code)
    {
        Sweep();
        var clean = new string((code ?? string.Empty).Where(char.IsAsciiLetterOrDigit).ToArray()).ToUpperInvariant();
        return clean.Length == 8 ? _links.GetValueOrDefault(clean) : null;
    }

    /// <summary>Eine fertige Anmeldung darf noch abgeholt werden, auch wenn der Code gerade abläuft.</summary>
    private void Sweep()
    {
        var now = DateTime.UtcNow;
        foreach (var link in _links.Values.Where(l => !l.Busy && l.Expires + (l.SignIn is null ? TimeSpan.Zero : TimeSpan.FromMinutes(1)) < now).ToList())
        {
            _links.Remove(link.Code);
        }
    }
}
