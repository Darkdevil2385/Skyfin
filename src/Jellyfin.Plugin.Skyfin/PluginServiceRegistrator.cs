using Jellyfin.Plugin.Skyfin.Injection;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Skyfin;

public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, IndexInjectionStartupFilter>();
        serviceCollection.AddHostedService<IndexFilePatcher>();
        serviceCollection.AddSingleton<Rooms.RoomStore>();
        serviceCollection.AddSingleton<Rooms.IRoomMedia, Rooms.LibraryRoomMedia>();
        serviceCollection.AddSingleton(_ => new Profiles.ProfileStore(Path.Combine(Plugin.Instance!.DataPath, "profiles.json")));
        serviceCollection.AddSingleton<Profiles.IProfileAccounts, Profiles.JellyfinAccounts>();
        serviceCollection.AddSingleton<Profiles.IScreenSessions, Profiles.JellyfinScreenSessions>();
        serviceCollection.AddHostedService<Profiles.ScreenWatcher>();
        serviceCollection.AddSingleton<Links.LinkStore>();
        serviceCollection.AddSingleton<Links.ILinkAccounts, Links.JellyfinLinkAccounts>();
        serviceCollection.AddSingleton(_ => new Wishes.WishStore(Path.Combine(Plugin.Instance!.DataPath, "wishes.json")));
        serviceCollection.AddSingleton<Wishes.IWishWorld, Wishes.JellyfinWishes>();
        serviceCollection.AddSingleton(_ => new Radio.RadioStore(Path.Combine(Plugin.Instance!.DataPath, "radio.json")));
        serviceCollection.AddSingleton(_ => new Spotify.SpotifyStore(Path.Combine(Plugin.Instance!.DataPath, "spotify.json")));
        serviceCollection.AddSingleton(_ => new Online.PodcastStore(Path.Combine(Plugin.Instance!.DataPath, "podcasts.json")));
        serviceCollection.AddSingleton(_ => new Online.MediathekStore(Path.Combine(Plugin.Instance!.DataPath, "mediathek.json")));
    }
}
