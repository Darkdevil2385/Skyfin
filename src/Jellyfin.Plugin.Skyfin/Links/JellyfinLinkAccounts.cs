using MediaBrowser.Controller;
using MediaBrowser.Controller.Authentication;
using MediaBrowser.Controller.Net;
using MediaBrowser.Controller.Session;

namespace Jellyfin.Plugin.Skyfin.Links;

/// <summary>Derselbe Weg wie Jellyfins Anmeldeseite, also mit dessen Sperren, Zeitplänen und Protokoll.</summary>
public sealed class JellyfinLinkAccounts(ISessionManager sessions, IServerApplicationHost host) : ILinkAccounts
{
    public string ServerName => host.FriendlyName;

    public async Task<(LinkResult Result, LinkSignIn? SignIn)> SignInAsync(string name, string password, LinkDevice device, string address)
    {
        try
        {
            var result = await sessions.AuthenticateNewSession(new AuthenticationRequest
            {
                Username = name,
                Password = password,
                App = device.App,
                AppVersion = device.Version,
                DeviceId = device.Id,
                DeviceName = device.Name,
                RemoteEndPoint = address
            }).ConfigureAwait(false);
            return (LinkResult.Ok, new LinkSignIn(result.AccessToken, result.User.Id.ToString("N")));
        }
        catch (AuthenticationException)
        {
            return (LinkResult.Wrong, null);
        }
        catch (SecurityException)
        {
            return (LinkResult.Refused, null);
        }
    }
}
