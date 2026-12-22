using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Jellyfin.Plugin.Skyfin.Spotify;

/// <summary>Ein verbundenes Spotify-Konto: gerade so viel, wie zum Verbinden nötig ist.</summary>
public sealed class SpotifyAccount
{
    /// <summary>Eigene Kennung, mit der Skyfin die Konten eines Nutzers unterscheidet.</summary>
    [JsonPropertyName("id")]
    public string Id { get; set; } = SpotifyStore.NewId();

    /// <summary>Kennung bei Spotify, damit dasselbe Konto nicht doppelt dasteht.</summary>
    [JsonPropertyName("user")]
    public string User { get; set; } = string.Empty;

    /// <summary>Client ID, über die das Konto verbunden wurde. Leer: der erste Zugang.</summary>
    [JsonPropertyName("client")]
    public string Client { get; set; } = string.Empty;

    /// <summary>Das Konto hat zugestimmt, dass Skyfin selbst abspielt. Bis 1.0.4.22 wurde danach nicht gefragt.</summary>
    [JsonPropertyName("plays")]
    public bool Plays { get; set; }

    [JsonPropertyName("refresh")]
    public string Refresh { get; set; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    /// <summary>Zeitpunkt der Anmeldung; nach sechs Monaten verlangt Spotify eine neue.</summary>
    [JsonPropertyName("since")]
    public DateTime Since { get; set; }
}

/// <summary>Die Spotify-Konten eines Nutzers und welches davon gerade gilt.</summary>
public sealed class SpotifyPerson
{
    [JsonPropertyName("active")]
    public string Active { get; set; } = string.Empty;

    [JsonPropertyName("accounts")]
    public List<SpotifyAccount> Accounts { get; set; } = [];

    [JsonIgnore]
    public SpotifyAccount? Now => Accounts.Find(account => account.Id == Active) ?? Accounts.FirstOrDefault();
}

/// <summary>Verbundene Spotify-Konten je Nutzer, in einer Datei bei den Plugin-Einstellungen. Inhalte von Spotify stehen hier nie.</summary>
public sealed class SpotifyStore
{
    public static readonly TimeSpan LoginTime = TimeSpan.FromMinutes(10);

    private readonly string _path;

    private readonly ConcurrentDictionary<string, (Guid User, string Client, DateTime Until)> _logins = new();

    public SpotifyStore(string path)
    {
        _path = path;
        try
        {
            People = File.Exists(path) ? Read(File.ReadAllText(path)) : [];
        }
        catch (JsonException)
        {
            People = [];
        }
    }

    public Dictionary<Guid, SpotifyPerson> People { get; }

    /// <summary>Kurzlebige Zugänge je Konto; nur im Arbeitsspeicher.</summary>
    public Dictionary<string, (string Token, DateTime Until)> Access { get; } = [];

    /// <summary>Alles, was Konten liest oder ändert, läuft nacheinander.</summary>
    public SemaphoreSlim Gate { get; } = new(1, 1);

    public static string NewId() => Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant();

    /// <summary>Bis 1.0.4.21 stand je Nutzer genau ein Konto in der Datei.</summary>
    private static Dictionary<Guid, SpotifyPerson> Read(string text)
    {
        var people = new Dictionary<Guid, SpotifyPerson>();
        foreach (var (user, data) in JsonSerializer.Deserialize<Dictionary<Guid, JsonElement>>(text) ?? [])
        {
            var person = data.ValueKind == JsonValueKind.Object && data.TryGetProperty("refresh", out _)
                ? new SpotifyPerson { Accounts = [data.Deserialize<SpotifyAccount>()!] }
                : data.Deserialize<SpotifyPerson>();
            if (person is { Accounts.Count: > 0 })
            {
                people[user] = person;
            }
        }

        return people;
    }

    /// <summary>Nimmt ein frisch angemeldetes Konto auf und macht es zum aktuellen.</summary>
    public void Add(Guid user, SpotifyAccount account, string token)
    {
        if (!People.TryGetValue(user, out var person))
        {
            People[user] = person = new SpotifyPerson();
        }

        // Ältere Einträge kennen die Kennung bei Spotify noch nicht; dort entscheidet der Name.
        var known = person.Accounts.FindIndex(old => old.User.Length > 0 ? old.User == account.User : old.Name == account.Name);
        if (known >= 0)
        {
            account.Id = person.Accounts[known].Id;
            person.Accounts[known] = account;
        }
        else
        {
            person.Accounts.Add(account);
        }

        person.Active = account.Id;
        Access[account.Id] = (token, DateTime.UtcNow.AddMinutes(50));
        Save();
    }

    /// <summary>Vergisst ein Konto; danach gilt das erste übrige.</summary>
    public void Remove(Guid user, SpotifyAccount account)
    {
        Access.Remove(account.Id);
        if (People.TryGetValue(user, out var person) && person.Accounts.RemoveAll(one => one.Id == account.Id) > 0)
        {
            if (person.Accounts.Count == 0)
            {
                People.Remove(user);
            }

            Save();
        }
    }

    public void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var draft = _path + ".neu";
        File.WriteAllText(draft, JsonSerializer.Serialize(People));
        if (!OperatingSystem.IsWindows())
        {
            // Die Zugänge gehen nur Jellyfin selbst etwas an.
            File.SetUnixFileMode(draft, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        }

        File.Move(draft, _path, true);
    }

    /// <summary>Beginnt eine Anmeldung; das Kennwort gilt einmal und nur kurz.</summary>
    public string Begin(Guid user, string client)
    {
        foreach (var old in _logins.Where(entry => entry.Value.Until < DateTime.UtcNow))
        {
            _logins.TryRemove(old.Key, out _);
        }

        var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        _logins[state] = (user, client, DateTime.UtcNow + LoginTime);
        return state;
    }

    public (Guid User, string Client)? End(string? state) =>
        state is not null && _logins.TryRemove(state, out var login) && login.Until >= DateTime.UtcNow ? (login.User, login.Client) : null;
}
