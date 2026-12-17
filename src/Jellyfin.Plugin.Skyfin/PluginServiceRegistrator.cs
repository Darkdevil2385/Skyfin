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
    }
}
