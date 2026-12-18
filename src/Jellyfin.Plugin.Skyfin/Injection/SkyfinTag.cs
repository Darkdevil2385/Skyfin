using System.Text.RegularExpressions;
using Jellyfin.Plugin.Skyfin.Configuration;

namespace Jellyfin.Plugin.Skyfin.Injection;

internal static class SkyfinTag
{
    private const string Marker = "data-skyfin";

    public static string Version { get; } =
        typeof(SkyfinTag).Assembly.GetName().Version?.ToString() ?? "1.0.0.0";

    /// <summary>
    /// Anhang für die Datei-Adressen: Version plus Startzeitpunkt dieses Jellyfin-Prozesses. Jeder Neustart ergibt
    /// neue Adressen. So kann ein Reverse-Proxy, der während des Neustarts die Antwort „Server lädt“ (503)
    /// zwischengespeichert hat, diese nie wieder ausliefern – die alte Adresse wird nicht mehr angefragt.
    /// </summary>
    public static string CacheKey { get; } =
        Version + "-" + DateTime.UtcNow.Ticks.ToString("x", System.Globalization.CultureInfo.InvariantCulture);

    public static bool IsPresent(string html) =>
        html.Contains(Marker, StringComparison.OrdinalIgnoreCase)
        || html.Contains("Skyfin/skyfin.js", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Stylesheets plus einen Ladebildschirm direkt im head. Der liegt über allem,
    /// bis Skyfin die Oberfläche aufgebaut hat, und hängt nicht am Jellyfin-HTML.
    /// </summary>
    /// <summary>
    /// Skyfin wird nur eingebunden, wenn mindestens ein Teil davon eingeschaltet ist.
    /// </summary>
    public static bool IsActive(PluginConfiguration? config) =>
        config is null
        || config.HomeEnabled
        || config.PagesEnabled
        || config.DetailEnhancements
        || config.ThemeMode != ThemeMode.None
        || !string.IsNullOrWhiteSpace(config.CustomCss);

    public static string Build(string scriptPath)
    {
        var slash = scriptPath.LastIndexOf('/');
        var basePath = slash >= 0 ? scriptPath[..slash] : "Skyfin";
        var config = Plugin.Instance?.Configuration;
        var theme = config?.ThemeMode == ThemeMode.Bundled
            ? $"<link rel=\"stylesheet\" {Marker} id=\"skyfin-theme\" href=\"{basePath}/theme.css?v={CacheKey}\" />\n"
            : string.Empty;
        var head = $"<style data-skyfin-boot=\"brand\">:root{{--skyfin-brand:\"{CssText(string.IsNullOrWhiteSpace(config?.BrandName) ? "Skyfin" : config.BrandName.Trim())}\"}}</style>\n"
            + theme
            + $"<link rel=\"stylesheet\" {Marker} id=\"skyfin-style\" href=\"{basePath}/skyfin.css?v={CacheKey}\" />\n";
        // Zuletzt verwendete Skyfin-Farben sofort setzen, bevor Jellyfin zeichnet (sonst erst Jellyfin-Farben, dann Skyfin).
        head += $"<script {Marker} data-skyfin-colors>"
            + "try{var v=JSON.parse(localStorage.getItem(\"skyfin_theme_vars\")||\"null\");if(v&&typeof v===\"object\"){var s=document.documentElement.style;for(var k in v)if(/^--[\\w-]+$/.test(k)&&typeof v[k]===\"string\")s.setProperty(k,v[k]);document.documentElement.classList.add(\"skyfin-themed\");}}catch(e){}"
            + "</script>\n";
        var login = LoginStyle(config, basePath);
        var script = $"<script defer {Marker} src=\"{scriptPath}?v={CacheKey}\"></script>";

        // Ohne Skyfin-Startseite und Skyfin-Ansichten baut niemand die Oberfläche auf, die den Ladebildschirm ablöst.
        if (config is not null && !config.HomeEnabled && !config.PagesEnabled)
        {
            return head + login + script;
        }

        return head
            + "<style data-skyfin-boot=\"home\">"
            + "#skyfin-boot{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:#0c0e16 url(\"" + basePath + "/login.jpg\") center/cover no-repeat}"
            + "#skyfin-boot .skyfin-boot-card{display:flex;flex-direction:column;align-items:center;width:min(26.5rem,calc(100vw - 2rem));padding:2.1rem 2rem 1.8rem;border:1px solid rgba(236,230,245,.1);border-radius:20px;background:rgba(12,14,22,.72)}"
            + "#skyfin-boot img{width:4.4rem;height:4.4rem;object-fit:contain}"
            + "#skyfin-boot b{margin-top:.85rem;color:#fff;font-size:1.55rem}#skyfin-boot b::after{content:var(--skyfin-brand,\"Skyfin\")}"
            + "#skyfin-boot i{display:block;width:1.7rem;height:1.7rem;margin-top:1.15rem;border:.18rem solid rgba(255,255,255,.16);border-top-color:#b69dff;border-radius:50%;animation:skyfin-boot-spin .7s linear infinite}"
            + "@keyframes skyfin-boot-spin{to{transform:rotate(360deg)}}"
            + "</style>\n"
            + login
            // skyfin-screen-user: Profil mit Bildschirmzeit. Dann steht der Ladebildschirm überall, bis die Sperre geprüft ist (siehe ScreenLock in skyfin.js).
            + "<script data-skyfin-boot=\"home\">(function(){function show(){if(document.getElementById(\"skyfin-boot\"))return;var d=document.createElement(\"div\");d.id=\"skyfin-boot\";d.innerHTML='<div class=\"skyfin-boot-card\"><img alt=\"\" src=\"" + basePath + "/logo.png\"><b></b><i></i></div>';document.documentElement.appendChild(d);}try{var c=localStorage.getItem(\"jellyfin_credentials\")||\"\";if(!/\"AccessToken\":\"[^\"]/.test(c))return;var p=((location.hash||\"#/\").slice(1).split(\"?\")[0].replace(/\\/+$/,\"\")||\"/\");if(!/^\\/(|home|home\\.html)$/i.test(p)&&(!localStorage.getItem(\"skyfin-screen-user\")||/^\\/(video|login)/i.test(p)))return;document.documentElement.classList.add(\"skyfin-boot\");show();"
            // Notausgang: lädt skyfin.js nicht (z. B. Plugin entfernt, index.html noch gepatcht), verschwindet der Ladebildschirm von selbst.
            + "setTimeout(function(){if(window.__skyfin)return;var b=document.getElementById(\"skyfin-boot\");if(b)b.remove();document.documentElement.classList.remove(\"skyfin-boot\");},10000);"
            + "}catch(e){}})();</script>\n"
            + script;
    }

    /// <summary>Text für eine CSS-Zeichenkette: alles außer Buchstaben, Ziffern und einfachen Zeichen als Zeichennummer.</summary>
    private static string CssText(string text) =>
        string.Concat(text.EnumerateRunes().Select(rune =>
            System.Text.Rune.IsLetterOrDigit(rune) || rune.Value is ' ' or '-' or '_' or '.'
                ? rune.ToString()
                : "\\" + rune.Value.ToString("x6", System.Globalization.CultureInfo.InvariantCulture)));

    /// <summary>
    /// Hintergrund der Anmeldeseite (und des gleich aussehenden Ladebildschirms), wenn er von der Vorgabe abweicht.
    /// Steht in der Seite selbst, damit er ohne Nachladen von Anfang an stimmt. <c>data-login-src</c> nennt skyfin.js das Bild zum Vorladen.
    /// </summary>
    private static string LoginStyle(PluginConfiguration? config, string basePath)
    {
        if (config is null)
        {
            return string.Empty;
        }

        var image = config.LoginBackground == "Image" ? Api.LoginImage.Find() : null;
        var dim = Math.Clamp(config.LoginDimPercent, 0, 100);
        var color = config.LoginBackground == "Color" && Regex.IsMatch(config.LoginColor ?? string.Empty, "^#[0-9a-fA-F]{6}$")
            ? config.LoginColor
            : null;
        if (color is null && image is null && dim == 50)
        {
            return string.Empty;
        }

        var source = color is not null ? string.Empty
            : image is null ? basePath + "/login.jpg"
            : basePath + "/login-image?v=" + image.Value.Stamp;
        string Shade(double strength) =>
            "rgba(12,14,22," + Math.Min(strength * dim / 50, 0.96).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture) + ")";
        var layers = color is not null
            ? "radial-gradient(120% 90% at 50% 0,rgba(255,255,255,.08),transparent 60%)"
            : $"radial-gradient(ellipse 55% 60% at 50% 48%,{Shade(0.55)} 0%,transparent 100%),"
                + $"linear-gradient(0deg,{Shade(0.85)} 0%,transparent 35%,transparent 75%,{Shade(0.6)} 100%),url(\"{source}\")";
        return $"<style data-skyfin-boot=\"login\" data-login-src=\"{source}\">"
            + $"html #loginPage,html #skyfin-boot{{background-color:{color ?? "#0c0e16"}!important;background-image:{layers}!important;"
            + "background-position:center!important;background-repeat:no-repeat!important;background-size:cover!important}"
            + "</style>\n";
    }

    /// <summary>
    /// Entfernt einen vorhandenen Skyfin-Eintrag und setzt den aktuellen ein. Dadurch bleibt
    /// auch eine früher gepatchte index.html nach einem Plugin-Update nicht auf dem alten Stand.
    /// </summary>
    public static string Inject(string html, string scriptPath)
    {
        html = Remove(html);
        var headEnd = html.LastIndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        if (headEnd < 0)
        {
            return html;
        }

        return html.Insert(headEnd, Build(scriptPath) + Environment.NewLine);
    }

    /// <summary>
    /// Für ein deaktiviertes Plugin: entfernt Skyfin aus der Seite und lässt nur den kleinen
    /// Neustart-Helfer zurück. Der zeigt auf der Plugin-Seite einen Neustart-Knopf, sobald Skyfin
    /// wieder aktiviert wurde – Skyfin selbst ist dann noch nicht geladen und könnte das nicht.
    /// </summary>
    public static string InjectRestartHelper(string html)
    {
        var clean = Remove(html);
        var headEnd = clean.LastIndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        if (headEnd < 0 || RestartHelper.Length == 0)
        {
            return clean;
        }

        var result = clean.Insert(headEnd, $"<script {Marker} data-skyfin-restart>window.__skyfinAutoRestart={(Plugin.Instance?.Configuration.AutoRestartOnToggle == true ? "true" : "false")};{RestartHelper}</script>" + Environment.NewLine);
        return result == html ? html : result;
    }

    private static string RestartHelper { get; } = LoadRestartHelper();

    private static string LoadRestartHelper()
    {
        using var stream = typeof(SkyfinTag).Assembly.GetManifestResourceStream($"{typeof(Plugin).Namespace}.Web.restart-helper.js");
        if (stream is null)
        {
            return string.Empty;
        }

        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().Replace("</script", "<\\/script", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Entfernt alle Skyfin-Einträge aus der Seite. Ohne Einträge bleibt der Text unverändert.
    /// </summary>
    public static string Remove(string html)
    {
        if (!IsPresent(html))
        {
            return html;
        }

        html = Regex.Replace(html, @"<link[^>]*data-skyfin[^>]*>\s*", "", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<style[^>]*data-skyfin-boot[^>]*>[\s\S]*?</style>\s*", "", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<script[^>]*data-skyfin[^>]*>[\s\S]*?</script>\s*", "", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<script[^>]*Skyfin/skyfin\.js[^>]*>\s*</script>\s*", "", RegexOptions.IgnoreCase);
        return html;
    }
}

internal static class SkyfinState
{
    /// <summary>
    /// Jellyfin lädt ein deaktiviertes Plugin erst nach dem Neustart nicht mehr. Bis dahin läuft der
    /// Code weiter, deshalb prüft Skyfin seinen Zustand selbst und schaltet sich sofort ab.
    /// </summary>
    public static bool IsEnabled(MediaBrowser.Common.Plugins.IPluginManager? pluginManager)
    {
        var plugin = Plugin.Instance;
        if (plugin is null || pluginManager is null)
        {
            return true;
        }

        var status = pluginManager.GetPlugin(plugin.Id)?.Manifest.Status;
        return status is not (MediaBrowser.Model.Plugins.PluginStatus.Disabled or MediaBrowser.Model.Plugins.PluginStatus.Deleted);
    }

    /// <summary>
    /// Deaktiviert, aber nicht deinstalliert: nur dann bleibt der Neustart-Helfer in der Seite.
    /// </summary>
    public static bool IsDisabled(MediaBrowser.Common.Plugins.IPluginManager? pluginManager)
    {
        var plugin = Plugin.Instance;
        return plugin is not null
            && pluginManager?.GetPlugin(plugin.Id)?.Manifest.Status == MediaBrowser.Model.Plugins.PluginStatus.Disabled;
    }
}

internal static class InjectionStatus
{
    public static DateTimeOffset? LastMiddlewareInjection { get; set; }

    /// <summary>Die Middleware hängt in der Anfragekette und bindet Skyfin beim Ausliefern ein.</summary>
    public static bool MiddlewareReady { get; set; }

    public static string FilePatch { get; set; } = "nicht ausgeführt";
}
