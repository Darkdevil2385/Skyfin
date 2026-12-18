using System.Security.Cryptography;
using System.Text.Json;

namespace Jellyfin.Plugin.Skyfin.Profiles;

/// <summary>Ein Profil. Dahinter steht immer ein eigenes Jellyfin-Konto, deshalb sind Verlauf, Favoriten und Jugendschutz getrennt.</summary>
public sealed class Profile
{
    public Guid UserId { get; set; }

    /// <summary>Anzeigename. Der Kontoname in Jellyfin muss eindeutig sein und sieht deshalb anders aus.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Altersgrenze eines Kinderprofils, sonst null.</summary>
    public int? Age { get; set; }

    public string? PinHash { get; set; }

    public int WrongPins { get; set; }

    public DateTime LockedUntil { get; set; }

    /// <summary>Bildschirmzeit: Minuten am Tag, null = unbegrenzt.</summary>
    public int? ScreenMinutes { get; set; }

    /// <summary>Erlaubte Uhrzeit, volle Stunden (bis 24); beide null = jederzeit.</summary>
    public int? ScreenFrom { get; set; }

    public int? ScreenUntil { get; set; }

    /// <summary>Für welchen Tag <see cref="UsedSeconds"/>, <see cref="BonusMinutes"/> und <see cref="Warned"/> gelten.</summary>
    public string? UsedDay { get; set; }

    public int UsedSeconds { get; set; }

    /// <summary>Vom Inhaber für heute geschenkt.</summary>
    public int BonusMinutes { get; set; }

    /// <summary>An welchem Tag schon vor dem Ende gewarnt wurde.</summary>
    public string? Warned { get; set; }
}

/// <summary>Alle Profile unter einem Login. Nur der Inhaber legt Profile an, ändert und löscht sie.</summary>
public sealed class ProfileGroup
{
    public Profile Owner { get; set; } = new();

    public List<Profile> Others { get; set; } = [];

    public Profile? Find(Guid userId) => Owner.UserId == userId ? Owner : Others.FirstOrDefault(p => p.UserId == userId);
}

public enum PinResult
{
    Right,
    Wrong,
    Locked
}

/// <summary>Merkt sich die Profile in einer Datei bei den Plugin-Einstellungen.</summary>
public sealed class ProfileStore
{
    public const int MaxProfiles = 8;

    private const int FreeTries = 5;

    private const int Iterations = 100_000;

    private static readonly JsonSerializerOptions Format = new() { WriteIndented = true };

    private readonly string _path;

    private readonly List<ProfileGroup> _groups;

    public ProfileStore(string path)
    {
        _path = path;
        // Eine beschädigte Datei darf nicht still durch eine leere ersetzt werden: Dann verlören Profile ihre PIN.
        _groups = File.Exists(path) ? JsonSerializer.Deserialize<List<ProfileGroup>>(File.ReadAllText(path)) ?? [] : [];
    }

    /// <summary>Alles, was Profile liest oder ändert, läuft nacheinander.</summary>
    public SemaphoreSlim Gate { get; } = new(1, 1);

    public ProfileGroup? GroupOf(Guid userId) => _groups.FirstOrDefault(g => g.Find(userId) is not null);

    /// <summary>Alle Profile außer den Inhabern.</summary>
    public IEnumerable<Profile> All() => _groups.SelectMany(g => g.Others);

    public void Add(ProfileGroup group) => _groups.Add(group);

    public void Remove(ProfileGroup group) => _groups.Remove(group);

    public void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var draft = _path + ".neu";
        File.WriteAllText(draft, JsonSerializer.Serialize(_groups, Format));
        File.Move(draft, _path, true);
    }

    public static bool IsPin(string? pin) => pin is { Length: 4 } && pin.All(char.IsAsciiDigit);

    public static void SetPin(Profile profile, string? pin)
    {
        profile.WrongPins = 0;
        profile.LockedUntil = default;
        if (pin is null)
        {
            profile.PinHash = null;
            return;
        }

        var salt = RandomNumberGenerator.GetBytes(16);
        profile.PinHash = $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(Hash(pin, salt))}";
    }

    /// <summary>Prüft die PIN und zählt Fehlversuche. Nach dem fünften wird gesperrt, jedes Mal doppelt so lange, höchstens einen Tag.</summary>
    public PinResult CheckPin(Profile profile, string? pin)
    {
        if (profile.PinHash is null)
        {
            return PinResult.Right;
        }

        if (profile.LockedUntil > DateTime.UtcNow)
        {
            return PinResult.Locked;
        }

        // Ohne Eingabe ist es nur die Frage, ob eine PIN nötig ist.
        if (!IsPin(pin))
        {
            return PinResult.Wrong;
        }

        var parts = profile.PinHash.Split('.');
        if (CryptographicOperations.FixedTimeEquals(Hash(pin!, Convert.FromBase64String(parts[0])), Convert.FromBase64String(parts[1])))
        {
            if (profile.WrongPins > 0)
            {
                profile.WrongPins = 0;
                Save();
            }

            return PinResult.Right;
        }

        profile.WrongPins++;
        if (profile.WrongPins >= FreeTries)
        {
            profile.LockedUntil = DateTime.UtcNow.AddMinutes(Math.Min(1440, 5 * Math.Pow(2, Math.Min(10, profile.WrongPins - FreeTries))));
        }

        Save();
        return profile.LockedUntil > DateTime.UtcNow ? PinResult.Locked : PinResult.Wrong;
    }

    private static byte[] Hash(string pin, byte[] salt) => Rfc2898DeriveBytes.Pbkdf2(pin, salt, Iterations, HashAlgorithmName.SHA256, 32);
}
