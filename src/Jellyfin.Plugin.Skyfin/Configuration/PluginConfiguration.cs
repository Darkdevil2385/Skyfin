using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Skyfin.Configuration;

public enum ThemeMode
{
    Bundled,
    Url,
    None
}

/// <summary>Kopfbereich der Startseite.</summary>
public enum HeaderMode
{
    /// <summary>Skyfin-Slider mit wechselnden Titeln; Karten unter der Maus übernehmen den Header.</summary>
    Slider,

    /// <summary>Fokus-Header: zeigt immer den ausgewählten Eintrag.</summary>
    Focus,

    /// <summary>Nur Reihen.</summary>
    None
}

/// <summary>Farbschemata der Skyfin-Oberfläche.</summary>
public enum ThemeColors
{
    Purple,
    Blue,
    Green,
    Orange,
    BoldBlue,
    OledBlack,
    Red,
    Brown,

    /// <summary>Heller Modus.</summary>
    Light,

    /// <summary>Eigene Farben aus den Einstellungen.</summary>
    Custom
}

/// <summary>Art des Hintergrunds.</summary>
public enum BackdropStyle
{
    DynamicColor,
    ImageOnly,
    None
}

public class PluginConfiguration : BasePluginConfiguration
{
    public const int CurrentConfigVersion = 3;

    public int ConfigVersion { get; set; }

    public bool HomeEnabled { get; set; } = true;

    public bool PagesEnabled { get; set; } = true;

    public HeaderMode HeaderMode { get; set; } = HeaderMode.Slider;

    public bool SliderEnabled { get; set; } = true;

    public int SliderIntervalSeconds { get; set; } = 5;

    public int SliderItemCount { get; set; } = 15;

    public bool SliderIncludeMovies { get; set; } = true;

    public bool SliderIncludeSeries { get; set; } = true;

    public bool SliderOnlyUnplayed { get; set; } = true;

    public bool HoverHeaderEnabled { get; set; } = true;

    public int HoverResumeSeconds { get; set; }

    /// <summary>Startseiten-Reihen übernehmen, die die TV-App auf dem Server gespeichert hat.</summary>
    public bool UseTvAppRows { get; set; } = true;

    /// <summary>Woher die Reihen kommen: TvApp, Default oder Custom; leer = aus UseTvAppRows ableiten.</summary>
    public string HomeRowsMode { get; set; } = string.Empty;

    /// <summary>Eigene Reihen als JSON-Liste, gleiches Format wie die Reihen der TV-App.</summary>
    public string HomeRowsJson { get; set; } = string.Empty;

    public int RowItemLimit { get; set; } = 25;

    public int MaxDaysNextUp { get; set; }

    public bool RewatchNextUp { get; set; }

    /// <summary>Bildqualität für Hintergründe, Logos und Karten: Standard, High oder Original.</summary>
    public string ImageQuality { get; set; } = "Standard";

    /// <summary>Weiterschauen: mindestens so viele Minuten gesehen.</summary>
    public int ResumeMinMinutes { get; set; }

    /// <summary>Weiterschauen: mindestens so viel Prozent gesehen.</summary>
    public int ResumeMinPercent { get; set; }

    /// <summary>Weiterschauen: höchstens so viel Prozent gesehen (fast fertige Titel ausblenden).</summary>
    public int ResumeMaxPercent { get; set; } = 100;

    /// <summary>Weiterschauen: zuletzt vor höchstens so vielen Tagen gesehen (0 = keine Grenze).</summary>
    public int ResumeMaxDays { get; set; }

    /// <summary>Weiterschauen: All, Movie oder Episode.</summary>
    public string ResumeTypes { get; set; } = "All";

    public bool HomeClickToPlay { get; set; }

    public bool HideNativeHomeSections { get; set; } = true;

    public ThemeColors ThemeColors { get; set; } = ThemeColors.Purple;

    /// <summary>Farben für das Schema "Custom", jeweils als #rrggbb.</summary>
    public string CustomAccentColor { get; set; } = "#741bf8";

    public string CustomBackgroundColor { get; set; } = "#15121c";

    public string CustomTextColor { get; set; } = "#e8dff0";

    /// <summary>Eckenradius der Karten in dp.</summary>
    public int CardRadius { get; set; } = 8;

    public BackdropStyle BackdropStyle { get; set; } = BackdropStyle.DynamicColor;

    public int UiScalePercent { get; set; } = 100;

    public bool ShowClock { get; set; } = true;

    public bool ShowDate { get; set; } = true;

    /// <summary>EU, US, UK oder ISO.</summary>
    public string DateTimeFormat { get; set; } = "EU";

    /// <summary>Wer bei einem Programmfehler den Hinweis mit dem Fehlerbericht sieht: All, Admins oder Off.</summary>
    public string ErrorReports { get; set; } = "All";

    public bool ShowLogos { get; set; } = true;

    public bool ShowOfficialRating { get; set; } = true;

    public bool ShowCommunityRating { get; set; } = true;

    public bool ShowCriticRating { get; set; } = true;

    public bool ShowTechBadges { get; set; } = true;

    /// <summary>Kartengröße in Prozent (70–150), 100 = Standard.</summary>
    public int CardSizePercent { get; set; } = 100;

    /// <summary>Abstand zwischen den Karten in Prozent (50–200), 100 = Standard.</summary>
    public int CardGapPercent { get; set; } = 100;

    /// <summary>Höhe des Kopfbereichs der Startseite: Compact, Normal oder Large.</summary>
    public string HeroSize { get; set; } = "Normal";

    /// <summary>Abdunklung des Hintergrundbilds in Prozent (0–100).</summary>
    public int BackdropDimPercent { get; set; } = 100;

    /// <summary>Unschärfe des Hintergrundbilds (0–30).</summary>
    public int BackdropBlur { get; set; }

    /// <summary>Schriftart: Default, System, Rounded, Condensed, Serif oder Mono.</summary>
    public string FontFamily { get; set; } = "Default";

    /// <summary>Schrift der Überschriften: Inherit (wie der Text) oder ein Wert wie bei <see cref="FontFamily"/>.</summary>
    public string FontHeading { get; set; } = "Inherit";

    /// <summary>Schrift des Menüs: Inherit (wie der Text) oder ein Wert wie bei <see cref="FontFamily"/>.</summary>
    public string FontMenu { get; set; } = "Inherit";

    /// <summary>Titel unter den Karten: Auto (je nach Ansicht), Always oder Never.</summary>
    public string CardTitles { get; set; } = "Auto";

    /// <summary>Bilder auf den Genre-Karten: Single (ein Bild), Slices, CoverFlow, PosterFlow, PosterSlices, PosterWall oder CoverWall.</summary>
    public string GenreCards { get; set; } = "Single";

    /// <summary>Aufbau der Startseite: Classic (Kopfbereich über die ganze Breite), Banner (Kopf als Karte), Compact (flacher Kopf, mehr Reihen) oder Cinema (Bild über den ganzen Bildschirm).</summary>
    public string HomeLayout { get; set; } = "Classic";

    /// <summary>Zweites Farbschema: Off, Time (zwischen zwei Uhrzeiten) oder System (wenn das Gerät auf Dunkel steht).</summary>
    public string NightMode { get; set; } = "Off";

    /// <summary>Farbschema, das abends bzw. im dunklen Gerätemodus gilt.</summary>
    public string NightTheme { get; set; } = "OledBlack";

    /// <summary>Beginn des zweiten Farbschemas (HH:mm, Uhrzeit des Geräts).</summary>
    public string NightFrom { get; set; } = "20:00";

    /// <summary>Ende des zweiten Farbschemas (HH:mm, Uhrzeit des Geräts).</summary>
    public string NightTo { get; set; } = "07:00";

    /// <summary>Animationen und Übergänge auf ein Minimum reduzieren.</summary>
    public bool ReduceMotion { get; set; }

    /// <summary>Langsamer Zoom des Hintergrundbilds (in jedem Startseiten-Layout).</summary>
    public bool BackdropZoom { get; set; } = true;

    public int LogoScalePercent { get; set; } = 100;

    /// <summary>Sprache von Skyfin und Jellyfin, falls der Nutzer keine gewählt hat; leer = Browser-/Systemsprache.</summary>
    public string UiLanguage { get; set; } = string.Empty;

    /// <summary>
    /// Titel in der Sprache des Nutzers, wenn die Bibliothek in einer anderen eingelesen ist (über TMDb):
    /// „All“ = Texte, Plakate und Logos, „Text“ = nur Texte, „Off“ = aus. Braucht den TMDb-Schlüssel.
    /// </summary>
    public string TitleTranslation { get; set; } = "All";

    public ThemeMode ThemeMode { get; set; } = ThemeMode.Bundled;

    public string ThemeUrl { get; set; } = string.Empty;

    public bool DetailEnhancements { get; set; } = true;

    public string CustomCss { get; set; } = string.Empty;

    public bool PatchIndexFileFallback { get; set; } = true;

    /// <summary>
    /// Trailer-Knopf im Kopfbereich der Startseite und auf Detailseiten.
    /// </summary>
    public bool TrailersEnabled { get; set; } = true;

    /// <summary>Trailer stumm im Kopfbereich der Startseite abspielen, nachdem ein Titel kurz gezeigt wurde.</summary>
    public bool HeroTrailer { get; set; }

    /// <summary>Sekunden, bis der Trailer im Kopfbereich startet.</summary>
    public int HeroTrailerDelaySeconds { get; set; } = 5;

    /// <summary>Wann der Trailer im Kopfbereich startet: Hover (Maus auf dem Kopfbereich) oder Auto (bei jedem Titel).</summary>
    public string HeroTrailerMode { get; set; } = "Hover";

    /// <summary>Menüeintrag „Was schau ich heute?“ mit Zufallsauswahl und Filtern.</summary>
    public bool RandomPicker { get; set; } = true;

    /// <summary>Reihe „Demnächst im Kino“ (laut TMDb): Off, Top (nach der ersten Reihe) oder Bottom. Braucht den TMDb-Schlüssel.</summary>
    public string CinemaRow { get; set; } = "Bottom";

    /// <summary>Land für die Kinostarts (ISO-3166, z. B. DE, AT, CH).</summary>
    public string CinemaRegion { get; set; } = "DE";

    /// <summary>In „Demnächst“ auch Streaming-Starts (Filme digital, neue Serien und Staffeln) anbieten.</summary>
    public bool CinemaStreaming { get; set; } = true;

    /// <summary>Reihe „Meine Liste“ (gemerkte, noch nicht gesehene Filme und Serien): Off, Top oder Bottom.</summary>
    public string MyListRow { get; set; } = "Top";

    /// <summary>Reihe „Top 10“ (was auf diesem Server zuletzt am meisten gesehen wurde): Off, Top oder Bottom. Ab Werk aus, weil sie zeigt, was andere sehen.</summary>
    public string TopRow { get; set; } = "Off";

    /// <summary>Zeitraum für „Top 10“ in Tagen.</summary>
    public int TopDays { get; set; } = 30;

    /// <summary>Abzeichen „Neue Folgen“ auf Serien, zu denen neue, ungesehene Folgen hinzugekommen sind.</summary>
    public bool NewEpisodeBadge { get; set; } = true;

    /// <summary>So viele Tage gelten Titel als „Neu“ und Folgen als „neue Folgen“.</summary>
    public int NewBadgeDays { get; set; } = 14;

    /// <summary>Infokarte, wenn die Maus kurz auf einer Karte bleibt.</summary>
    public bool CardPreview { get; set; } = true;

    /// <summary>Tastenkürzel (/, H, P, I, T, F, R, J, ?).</summary>
    public bool KeyboardShortcuts { get; set; } = true;

    /// <summary>Im Player die nächste Folge anzeigen, mit Liste der weiteren Folgen.</summary>
    public bool PlayerNextEpisodes { get; set; } = true;

    /// <summary>Einschlaf-Timer im Player.</summary>
    public bool SleepTimer { get; set; } = true;

    /// <summary>Bereich „Musik“ im Menü von Web und App: die Musikbibliothek, ohne sie ein Hinweis, wie man eine anlegt.</summary>
    public bool Music { get; set; } = true;

    /// <summary>Reiter „Meine Musik“ im Bereich „Musik“: die Alben der Musikbibliothek. Aus: Der Bereich zeigt nur Radio, Podcasts und Spotify.</summary>
    public bool MusicMine { get; set; } = true;

    /// <summary>Radio im Bereich „Musik“: Sender aus dem freien Verzeichnis radio-browser.info, Lieblingssender je Nutzer.</summary>
    public bool Radio { get; set; } = true;

    /// <summary>Liedtext zum laufenden Titel eines Senders, aus dem freien Verzeichnis lrclib.net.</summary>
    public bool RadioLyrics { get; set; } = true;

    /// <summary>Vorausgewähltes Land der Sender (zwei Buchstaben, z. B. DE). Leer: weltweit.</summary>
    public string RadioCountry { get; set; } = "DE";

    /// <summary>Podcasts im Bereich „Musik“: Verzeichnis von Apple, Folgen aus dem Feed des Podcasts, Abos und Hörstellen je Nutzer.</summary>
    public bool Podcasts { get; set; } = true;

    /// <summary>Menüpunkt „Mediatheken“: ARD, ZDF, ARTE und andere über das freie Verzeichnis MediathekViewWeb.</summary>
    public bool Mediathek { get; set; } = true;

    /// <summary>„Läuft auch bei …“ auf der Seite von Filmen und Serien, laut TMDb (Daten von JustWatch). Braucht den TMDb-Schlüssel.</summary>
    public bool StreamingHint { get; set; } = true;

    /// <summary>Wo „Läuft auch bei …“ steht: Header (Kopfbereich), Details (unter „Informationen“) oder Off. Vorgabe, jeder Nutzer kann es für sich ändern.</summary>
    public string StreamsPlace { get; set; } = "Header";

    /// <summary>Wie die Dienste erscheinen: Full (Logo und Name) oder Logo. Vorgabe, jeder Nutzer kann es für sich ändern.</summary>
    public string StreamsLook { get; set; } = "Full";

    /// <summary>Spotify im Bereich „Musik“. Aus: Zugänge und verbundene Konten bleiben gespeichert.</summary>
    public bool SpotifyEnabled { get; set; } = true;

    /// <summary>Eigene App im Spotify-Entwicklerportal; ohne sie gibt es den Reiter „Spotify“ nicht.</summary>
    public string SpotifyClientId { get; set; } = string.Empty;

    public string SpotifyClientSecret { get; set; } = string.Empty;

    /// <summary>Frei gewählter Name dieses Zugangs; nur wichtig, wenn es mehrere gibt.</summary>
    public string SpotifyKeyName { get; set; } = string.Empty;

    /// <summary>Weitere Zugänge als JSON-Liste mit name, id und secret, z. B. von Mitbewohnern mit eigenem Entwicklerkonto.</summary>
    public string SpotifyKeysJson { get; set; } = string.Empty;

    /// <summary>Rückadresse, genau so auch im Entwicklerportal eingetragen: https://…/Skyfin/spotify/callback.</summary>
    public string SpotifyRedirect { get; set; } = string.Empty;

    [System.Xml.Serialization.XmlIgnore]
    [System.Text.Json.Serialization.JsonIgnore]
    public bool SpotifyReady => Music && SpotifyEnabled && !string.IsNullOrWhiteSpace(SpotifyRedirect) && Spotify.SpotifyKey.All(this).Count > 0;

    /// <summary>Filmwünsche: Nutzer schlagen Filme und Serien vor, Administratoren entscheiden. Braucht den TMDb-Schlüssel.</summary>
    public bool Wishes { get; set; }

    /// <summary>Menü: Side (links, klappt auf), Top (Leiste oben) oder Bottom (Leiste unten). Vorgabe, je Nutzer änderbar.</summary>
    public string NavStyle { get; set; } = "Side";

    /// <summary>Menüpunkt „Dein Jahr“ (Jahresrückblick).</summary>
    public bool YearReview { get; set; } = true;

    /// <summary>
    /// Gruppenräume (Prototyp): Angemeldete Nutzer können einen Film mit Gästen ohne Konto schauen.
    /// Ab Werk aus, weil die Raumseite ohne Anmeldung erreichbar ist.
    /// </summary>
    public bool GroupRooms { get; set; }

    /// <summary>Höchste Datenrate je Zuschauer im Gruppenraum in Mbit/s. Darüber wandelt Jellyfin um; unter 4 auf 720p.</summary>
    public int GroupRoomMegabits { get; set; } = 6;

    /// <summary>
    /// Profile unter einem Login („Wer schaut?“): Off, Admins (nur Administratoren legen welche an) oder All.
    /// Ab Werk aus, weil Skyfin dafür Jellyfin-Konten anlegt.
    /// </summary>
    public string Profiles { get; set; } = "Off";

    /// <summary>Kinderansicht: Auto (bei Jugendschutz bis FSK 12 im Konto), On oder Off.</summary>
    public string KidsMode { get; set; } = "Auto";

    /// <summary>Höchste Altersfreigabe in der Kinderansicht, wenn das Konto keinen Jugendschutz vorgibt: 0, 6 oder 12.</summary>
    public int KidsMaxAge { get; set; } = 6;

    /// <summary>
    /// Optionaler TMDb-Schlüssel (v3-Schlüssel oder v4-Token). Damit sucht Skyfin Trailer direkt bei TMDb,
    /// auch für Titel, zu denen Jellyfin keinen Trailer-Link gespeichert hat. Verlässt den Server nicht.
    /// </summary>
    public string TmdbApiKey { get; set; } = string.Empty;

    /// <summary>
    /// Reihe „Demnächst bei dir“: kommende Folgen der Serien aus der eigenen Bibliothek laut TMDb (Off, Top, Bottom).
    /// Braucht den TMDb-Schlüssel.
    /// </summary>
    public string UpcomingEpisodesRow { get; set; } = "Top";

    /// <summary>
    /// Optionaler OMDb-Schlüssel. Damit zeigt Skyfin die Wertungen von IMDb, Rotten Tomatoes und Metacritic.
    /// Verlässt den Server nicht.
    /// </summary>
    public string OmdbApiKey { get; set; } = string.Empty;

    /// <summary>
    /// Quelle der Wertungen: Jellyfin (ohne Schlüssel, aus Jellyfins OMDb-Daten), Key (zusätzlich OMDb mit eigenem Schlüssel)
    /// oder Off. Leer = noch nicht gewählt: mit Schlüssel Key, sonst Jellyfin.
    /// </summary>
    public string RatingsSource { get; set; } = string.Empty;

    /// <summary>Schlüssel für OMDb, sofern er benutzt werden soll, sonst leer.</summary>
    public string ActiveOmdbKey() => RatingsSource is "Jellyfin" or "Off" ? string.Empty : (OmdbApiKey ?? string.Empty).Trim();

    /// <summary>Name auf Anmeldeseite, Ladebildschirm und im Dashboard. Leer = Skyfin.</summary>
    public string BrandName { get; set; } = string.Empty;

    /// <summary>Hintergrund der Anmeldeseite: Default (mitgeliefertes Bild), Image (hochgeladenes Bild) oder Color.</summary>
    public string LoginBackground { get; set; } = "Default";

    /// <summary>Farbe der Anmeldeseite, wenn <see cref="LoginBackground"/> auf Color steht.</summary>
    public string LoginColor { get; set; } = "#141a2e";

    /// <summary>Abdunklung des Bilds auf der Anmeldeseite in Prozent (50 = wie mitgeliefert).</summary>
    public int LoginDimPercent { get; set; } = 50;

    /// <summary>
    /// Filmreihen auf der Detailseite: zeigt die vorhandenen Teile einer Reihe laut TMDb. Reine Anzeige,
    /// es werden keine Sammlungen in Jellyfin angelegt. Braucht den TMDb-Schlüssel.
    /// </summary>
    public bool MovieCollections { get; set; } = true;

    /// <summary>
    /// Neuauflagen: Filme mit genau demselben Titel gelten als zusammengehörig (Sortierung „Filmreihen zusammen“
    /// und Reihe „Weitere Verfilmungen“ auf der Detailseite). Reine Anzeige.
    /// </summary>
    public bool GroupRemakes { get; set; } = true;

    /// <summary>
    /// Nächster Teil einer Filmreihe in „Als nächstes“ und „Weiterschauen“: nach Teil 2 wird Teil 3 angeboten.
    /// Nutzt die Reihen-Nummer, die Jellyfin von TMDb speichert. Reine Anzeige.
    /// </summary>
    public bool CollectionNextUp { get; set; } = true;

    /// <summary>
    /// Startet den Server von selbst neu, sobald Skyfin in der Plugin-Übersicht aktiviert oder deaktiviert wird.
    /// </summary>
    public bool AutoRestartOnToggle { get; set; }
}
