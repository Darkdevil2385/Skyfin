using System.Globalization;
using Jellyfin.Plugin.Skyfin.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.Skyfin;

/// <summary>
/// Skyfin: Startseite mit Hero-Slider für die Jellyfin-Weboberfläche.
/// </summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        RenameLegacySettings();
        Instance = this;
        MigrateConfiguration();
        FontsPath = Path.Combine(applicationPaths.PluginConfigurationsPath, "Skyfin", "fonts");
        DataPath = Path.Combine(applicationPaths.PluginConfigurationsPath, "Skyfin");
        try
        {
            Directory.CreateDirectory(FontsPath);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Ohne Ordner gibt es schlicht keine eigenen Schriften.
        }
    }

    /// <summary>
    /// Ordner für eigene Schriften. Liegt bei den Plugin-Einstellungen, damit er ein Update des Plugins übersteht.
    /// </summary>
    public string FontsPath { get; }

    /// <summary>Ordner für hochgeladene Dateien (Bild der Anmeldeseite). Übersteht ein Update des Plugins.</summary>
    public string DataPath { get; }

    /// <summary>Hier legt Jellyfin die Antworten von OMDb ab (höchstens 30 Tage). Erst bei Bedarf bestimmt, weil der Cache-Ordner einstellbar ist.</summary>
    public string OmdbCachePath => Path.Combine(ApplicationPaths.CachePath, "omdb");

    /// <summary>
    /// Bis 1.5.0.9 trugen zwei Einstellungen den Namen der TV-App. Die gespeicherte Datei wird
    /// umgeschrieben, bevor sie zum ersten Mal gelesen wird, sonst gingen die Einstellungen verloren.
    /// </summary>
    private void RenameLegacySettings()
    {
        try
        {
            var path = ConfigurationFilePath;
            if (!File.Exists(path))
            {
                return;
            }

            var xml = File.ReadAllText(path);
            var renamed = xml
                .Replace("UseWholphinRows>", "UseTvAppRows>", StringComparison.Ordinal)
                .Replace("<HeaderMode>Wholphin</HeaderMode>", "<HeaderMode>Focus</HeaderMode>", StringComparison.Ordinal);
            if (!ReferenceEquals(renamed, xml) && renamed != xml)
            {
                File.WriteAllText(path, renamed);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Nicht lesbar oder nicht beschreibbar: Jellyfin lädt dann die Standardwerte.
        }
    }

    public static Plugin? Instance { get; private set; }

    public override string Name => "Skyfin";

    public override Guid Id => Guid.Parse("5f6c2a3e-8b1d-4c7a-9e2f-3a6b7c8d9e01");

    public override string Description => Text(
        "Startseite, Hero-Slider und Theme für die Jellyfin-Weboberfläche – update-sicher eingebunden.",
        "Home screen, hero slider and theme for the Jellyfin web interface.");

    /// <summary>Texte, die Jellyfin selbst anzeigt: in der eingestellten Sprache, bei „Automatisch“ in der des Servers.</summary>
    internal static string Text(string german, string english)
    {
        var language = Instance?.Configuration?.UiLanguage;
        if (string.IsNullOrEmpty(language))
        {
            language = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        }

        return language.StartsWith("de", StringComparison.OrdinalIgnoreCase) ? german : english;
    }

    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            new PluginPageInfo
            {
                Name = Name,
                EmbeddedResourcePath = string.Format(
                    CultureInfo.InvariantCulture,
                    "{0}.Configuration.configPage.html",
                    GetType().Namespace)
            }
        ];
    }

    private void MigrateConfiguration()
    {
        var config = Configuration;
        if (config.ConfigVersion >= PluginConfiguration.CurrentConfigVersion)
        {
            return;
        }

        if (config.ConfigVersion < 2 && config.SliderIntervalSeconds == 8)
        {
            config.SliderIntervalSeconds = 5;
        }

        if (config.ConfigVersion < 3)
        {
            config.HeaderMode = config.SliderEnabled ? HeaderMode.Slider
                : config.HoverHeaderEnabled ? HeaderMode.Focus
                : HeaderMode.None;
            if (config.HoverResumeSeconds == 6)
            {
                config.HoverResumeSeconds = 0;
            }

            config.UiScalePercent = config.UiScalePercent is 0 ? 100 : config.UiScalePercent;
            config.PagesEnabled = true;
            config.ShowClock = true;
            config.ShowLogos = true;
            config.ShowOfficialRating = true;
            config.ShowCommunityRating = true;
            config.ShowCriticRating = true;
        }

        config.ConfigVersion = PluginConfiguration.CurrentConfigVersion;
        SaveConfiguration();
    }
}
