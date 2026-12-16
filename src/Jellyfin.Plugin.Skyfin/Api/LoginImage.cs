using System.Globalization;

namespace Jellyfin.Plugin.Skyfin.Api;

/// <summary>
/// Eigenes Bild der Anmeldeseite. Es gibt höchstens eines; der Dateiname ist fest, vom Aufrufer kommt nur der Inhalt.
/// </summary>
public static class LoginImage
{
    /// <summary>Größte erlaubte Datei. Die Einstellseite verkleinert Bilder vorher auf unter 1 MB.</summary>
    public const int MaxBytes = 12 * 1024 * 1024;

    private static readonly (string Extension, string ContentType)[] Types =
    {
        (".jpg", "image/jpeg"), (".png", "image/png"), (".webp", "image/webp")
    };

    /// <summary>Das vorhandene Bild oder <c>null</c>. <c>Stamp</c> ändert sich mit jedem Hochladen.</summary>
    public static (string Path, string ContentType, string Stamp)? Find()
    {
        var folder = Plugin.Instance?.DataPath;
        if (string.IsNullOrEmpty(folder))
        {
            return null;
        }

        foreach (var (extension, contentType) in Types)
        {
            var file = new FileInfo(Path.Combine(folder, "login" + extension));
            if (file.Exists)
            {
                return (file.FullName, contentType, file.LastWriteTimeUtc.Ticks.ToString("x", CultureInfo.InvariantCulture));
            }
        }

        return null;
    }

    /// <summary>Speichert das Bild und ersetzt ein vorhandenes. <c>false</c>, wenn der Inhalt kein JPEG, PNG oder WebP ist.</summary>
    public static bool Save(byte[] data)
    {
        var folder = Plugin.Instance?.DataPath;
        var extension = Detect(data);
        if (string.IsNullOrEmpty(folder) || extension is null)
        {
            return false;
        }

        Directory.CreateDirectory(folder);
        var temp = Path.Combine(folder, "login.tmp");
        File.WriteAllBytes(temp, data);
        Delete();
        File.Move(temp, Path.Combine(folder, "login" + extension), overwrite: true);
        return true;
    }

    /// <summary>Entfernt das eigene Bild.</summary>
    public static void Delete()
    {
        var folder = Plugin.Instance?.DataPath;
        if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder))
        {
            return;
        }

        foreach (var (extension, _) in Types)
        {
            File.Delete(Path.Combine(folder, "login" + extension));
        }
    }

    // Am Inhalt erkannt, nicht am gemeldeten Typ: So landet nichts anderes als ein Bild im Ordner.
    private static string? Detect(ReadOnlySpan<byte> data)
    {
        if (data.Length < 16)
        {
            return null;
        }

        if (data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF)
        {
            return ".jpg";
        }

        if (data.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }))
        {
            return ".png";
        }

        return data.StartsWith("RIFF"u8) && data[8..].StartsWith("WEBP"u8) ? ".webp" : null;
    }
}
