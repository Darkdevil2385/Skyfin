using System.Text.Json;

namespace Jellyfin.Plugin.Skyfin.Online;

/// <summary>Was sich Skyfin je Nutzer merkt, in einer Datei bei den Plugin-Einstellungen.</summary>
public abstract class UserFile<T>
    where T : class, new()
{
    private static readonly JsonSerializerOptions Format = new() { WriteIndented = true };

    private readonly string _path;

    private readonly Dictionary<Guid, T> _people;

    private readonly SemaphoreSlim _gate = new(1, 1);

    protected UserFile(string path)
    {
        _path = path;
        try
        {
            _people = File.Exists(path) ? JsonSerializer.Deserialize<Dictionary<Guid, T>>(File.ReadAllText(path)) ?? [] : [];
        }
        catch (JsonException)
        {
            _people = [];
        }
    }

    /// <summary>Liest oder ändert die Daten eines Nutzers, immer nacheinander. Gibt [work] true zurück, wird gespeichert.</summary>
    public async Task<TResult> UseAsync<TResult>(Guid user, Func<T, (bool Changed, TResult Result)> work)
    {
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var data = _people.TryGetValue(user, out var known) ? known : new T();
            var (changed, result) = work(data);
            if (changed)
            {
                _people[user] = data;
                Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
                var draft = _path + ".neu";
                await File.WriteAllTextAsync(draft, JsonSerializer.Serialize(_people, Format)).ConfigureAwait(false);
                File.Move(draft, _path, true);
            }

            return result;
        }
        finally
        {
            _gate.Release();
        }
    }
}
