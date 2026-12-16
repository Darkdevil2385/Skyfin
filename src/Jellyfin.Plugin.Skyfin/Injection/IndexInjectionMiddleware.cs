using System.Text;
using MediaBrowser.Common.Plugins;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Net.Http.Headers;

namespace Jellyfin.Plugin.Skyfin.Injection;

/// <summary>
/// Schreibt das Skyfin-Script-Tag beim Ausliefern in die index.html der Weboberfläche,
/// ohne die Datei auf der Platte zu verändern. Überlebt dadurch jedes jellyfin-web-Update.
/// </summary>
public class IndexInjectionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<IndexInjectionMiddleware> _logger;
    private readonly IPluginManager _pluginManager;

    public IndexInjectionMiddleware(RequestDelegate next, ILogger<IndexInjectionMiddleware> logger, IPluginManager pluginManager)
    {
        _next = next;
        _pluginManager = pluginManager;
        _logger = logger;
        InjectionStatus.MiddlewareReady = true;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!HttpMethods.IsGet(context.Request.Method)
            || !TryGetWebPrefix(context.Request.Path, out var prefix))
        {
            await _next(context).ConfigureAwait(false);
            return;
        }

        // Ausgeschaltet oder deaktiviert: nichts einbinden und einen Eintrag aus einer gepatchten index.html herausnehmen.
        var active = SkyfinTag.IsActive(Plugin.Instance?.Configuration) && SkyfinState.IsEnabled(_pluginManager);

        // Unkomprimiert und ohne 304 anfordern, sonst gibt es keinen Body zum Bearbeiten.
        context.Request.Headers.Remove(HeaderNames.AcceptEncoding);
        context.Request.Headers.Remove(HeaderNames.IfNoneMatch);
        context.Request.Headers.Remove(HeaderNames.IfModifiedSince);

        var originalBody = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;
        try
        {
            await _next(context).ConfigureAwait(false);
        }
        finally
        {
            context.Response.Body = originalBody;
        }

        var isHtml = context.Response.StatusCode == StatusCodes.Status200OK
            && (context.Response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) ?? false);

        if (!isHtml)
        {
            buffer.Position = 0;
            await buffer.CopyToAsync(originalBody, context.RequestAborted).ConfigureAwait(false);
            return;
        }

        var html = Encoding.UTF8.GetString(buffer.GetBuffer(), 0, (int)buffer.Length);
        var injected = active ? SkyfinTag.Inject(html, prefix + "/Skyfin/skyfin.js")
            : SkyfinState.IsDisabled(_pluginManager) ? SkyfinTag.InjectRestartHelper(html)
            : SkyfinTag.Remove(html);
        if (active && !ReferenceEquals(injected, html))
        {
            InjectionStatus.LastMiddlewareInjection = DateTimeOffset.UtcNow;
            _logger.LogDebug("Skyfin in {Path} eingebunden", context.Request.Path);
        }

        var bytes = Encoding.UTF8.GetBytes(injected);
        context.Response.ContentLength = bytes.Length;
        context.Response.Headers.Remove(HeaderNames.ETag);
        context.Response.Headers.Remove(HeaderNames.LastModified);
        context.Response.Headers.CacheControl = "no-cache";
        await originalBody.WriteAsync(bytes, context.RequestAborted).ConfigureAwait(false);
    }

    private static bool TryGetWebPrefix(PathString path, out string prefix)
    {
        prefix = string.Empty;
        var value = path.Value;
        if (string.IsNullOrEmpty(value))
        {
            return false;
        }

        var index = value.LastIndexOf("/web/", StringComparison.OrdinalIgnoreCase);
        if (index < 0)
        {
            return false;
        }

        var rest = value[(index + 5)..];
        var isDocument = rest.Length == 0
            || rest.Equals("index.html", StringComparison.OrdinalIgnoreCase)
            || !rest.Contains('.', StringComparison.Ordinal);
        if (!isDocument)
        {
            return false;
        }

        prefix = value[..index];
        return true;
    }
}
