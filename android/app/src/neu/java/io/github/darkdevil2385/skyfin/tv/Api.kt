package io.github.darkdevil2385.skyfin.tv

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import io.github.darkdevil2385.skyfin.Account
import io.github.darkdevil2385.skyfin.Server
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

val main = Handler(Looper.getMainLooper())
val work: ExecutorService = Executors.newFixedThreadPool(6) { Thread(it, "daten").apply { priority = Thread.NORM_PRIORITY - 1 } }

/** Zeitnahme fürs Protokoll: vom letzten Tastendruck (oder vom Start der App) bis das Ergebnis auf dem Bildschirm steht. */
object Clock {
    var key = android.os.Process.getStartUptimeMillis()
    fun note(what: String) {
        val from = key
        val choreographer = android.view.Choreographer.getInstance()
        choreographer.postFrameCallback { choreographer.postFrameCallback { android.util.Log.i("SkyfinZeit", "$what ${android.os.SystemClock.uptimeMillis() - from}") } }
    }
}

/** Für Teilabfragen, auf die eine andere Abfrage wartet. Aus demselben Vorrat könnten sie sich gegenseitig blockieren. */
val helpers: ExecutorService = Executors.newCachedThreadPool { Thread(it, "teildaten").apply { priority = Thread.NORM_PRIORITY - 1 } }

/** Im Hintergrund holen, das Ergebnis auf der Oberfläche verwenden. */
fun <T> background(task: () -> T, done: (Result<T>) -> Unit) = work.execute {
    val result = runCatching(task)
    result.exceptionOrNull()?.let { android.util.Log.w("Skyfin", "Abfrage: $it") }
    main.post { done(result) }
}

fun JSONObject.text(key: String): String = if (isNull(key)) "" else optString(key)
fun JSONObject.list(key: String): List<JSONObject> = optJSONArray(key).objects()
fun JSONObject.names(key: String): List<String> = optJSONArray(key)?.let { all -> List(all.length()) { all.optString(it) } }.orEmpty()
fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else List(length()) { optJSONObject(it) }.filterNotNull()

/** Jellyfin schreibt dieselbe Kennung mal mit, mal ohne Striche. */
fun key(id: String) = id.replace("-", "").lowercase()

class Refused(val status: Int, val answer: JSONObject) : IOException("$status")

/** Alle Abfragen an Jellyfin und an das Plugin. Es werden nur Daten geladen; alles andere bringt die App mit. */
object Api {
    lateinit var app: Context
    var server = ""

    @Volatile
    var account: Account? = null
    val userId get() = account?.userId.orEmpty()
    val auth get() = Account.header(app, account?.token)

    /** Gerade genug für Karten und Kopfbereich. Der Rest kommt erst, wenn ein Titel geöffnet wird. */
    private const val FIELDS = "Overview,Genres,DateCreated,ProviderIds"

    fun basics() = arrayOf<Pair<String, Any?>>(
        "Fields" to FIELDS, "EnableImageTypes" to "Primary,Backdrop,Logo,Thumb", "ImageTypeLimit" to 1,
        "EnableUserData" to true, "EnableTotalRecordCount" to false,
    )

    fun url(path: String, vararg query: Pair<String, Any?>): String {
        val full = StringBuilder(server).append('/').append(path)
        var mark = '?'
        query.forEach { (name, value) ->
            if (value != null) {
                full.append(mark).append(name).append('=').append(Uri.encode(value.toString(), ","))
                mark = '&'
            }
        }
        return full.toString()
    }

    fun request(method: String, url: String, body: JSONObject? = null): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 8000
        connection.readTimeout = 20000
        connection.setRequestProperty("Authorization", auth)
        connection.setRequestProperty("Accept", "application/json")
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        // Nicht trennen: Die Verbindung bleibt für die nächste Abfrage offen.
        val status = connection.responseCode
        val text = (if (status in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
        if (status !in 200..299) throw Refused(status, runCatching { JSONObject(text) }.getOrDefault(JSONObject()))
        return text
    }

    fun get(path: String, vararg query: Pair<String, Any?>) = JSONObject(request("GET", url(path, *query)))
    fun array(path: String, vararg query: Pair<String, Any?>) = JSONArray(request("GET", url(path, *query)))
    fun post(path: String, body: JSONObject = JSONObject()) = JSONObject(request("POST", "$server/$path", body).ifEmpty { "{}" })
    fun delete(path: String) = JSONObject(request("DELETE", "$server/$path").ifEmpty { "{}" })

    /** Spätere Angaben gehen den Grundangaben vor. */
    private fun merged(query: Array<out Pair<String, Any?>>) = (arrayOf<Pair<String, Any?>>("userId" to userId) + basics() + query).toMap(LinkedHashMap()).toList().toTypedArray()

    fun page(path: String, vararg query: Pair<String, Any?>) = get(path, *merged(query))
    fun items(path: String, vararg query: Pair<String, Any?>) = Titles.apply(Kids.filter(page(path, *query).list("Items").map(::Item)))
    fun item(id: String) = Titles.apply(listOf(Item(get("Items/$id", "userId" to userId))))[0]

    /** Titel zu einer Liste von Kennungen, in deren Reihenfolge. */
    fun byIds(ids: List<String>): List<Item> {
        val found = ids.chunked(80).flatMap { items("Items", "Ids" to it.joinToString(","), "Limit" to it.size) }.associateBy { key(it.id) }
        return ids.mapNotNull { found[key(it)] }
    }

    /** Mehrere Abfragen gleichzeitig. Was nicht klappt, fehlt im Ergebnis. */
    fun <T> all(tasks: List<() -> T>): List<T?> = tasks.map { task -> helpers.submit<T> { task() } }.map { runCatching { it.get() }.getOrNull() }

    fun mark(item: Item, favorite: Boolean, on: Boolean) {
        request(if (on) "POST" else "DELETE", url("${if (favorite) "UserFavoriteItems" else "UserPlayedItems"}/${item.id}", "userId" to userId))
        item.user.put(if (favorite) "IsFavorite" else "Played", on)
        if (!favorite) item.user.put("PlaybackPositionTicks", 0).put("PlayedPercentage", if (on) 100 else 0)
    }

    fun start(context: Context) {
        app = context.applicationContext
        server = Server.address(app).orEmpty()
        account = Account.load(app)
    }
}

/** Ein Titel, wie Jellyfin ihn beschreibt. */
class Item(val json: JSONObject) {
    val id = json.text("Id")
    val type = json.text("Type")
    val name get() = json.text("Name")
    val user: JSONObject = json.optJSONObject("UserData") ?: JSONObject().also { json.put("UserData", it) }
    val tags: JSONObject = json.optJSONObject("ImageTags") ?: JSONObject()

    /** Kinostart von TMDb, nicht in der eigenen Bibliothek. */
    val cinema: JSONObject? = json.optJSONObject("skyfinCinema")

    /** Nächste Ausstrahlung einer Serie (TMDb). */
    val airing: JSONObject? get() = json.optJSONObject("skyfinNext")
    val facet get() = type == "Genre" || type == "Studio"

    val episode get() = type == "Episode"
    val seriesId get() = json.text("SeriesId")
    val title get() = if (episode) json.text("SeriesName").ifEmpty { name } else name
    val ticks get() = json.optLong("RunTimeTicks")
    val position get() = user.optLong("PlaybackPositionTicks")
    val played get() = user.optBoolean("Played")
    val favorite get() = user.optBoolean("IsFavorite")
    val percent get() = if (ticks > 0 && position > 0) position * 100.0 / ticks else 0.0
    val year get() = json.optInt("ProductionYear").takeIf { it > 0 }
    val rating get() = json.text("OfficialRating")
    val stars get() = json.optDouble("CommunityRating", 0.0).takeIf { !it.isNaN() && it > 0 }
    val playable get() = type in setOf("Movie", "Episode", "Video", "MusicVideo", "Recording", "Trailer", "Audio", "TvChannel", "Program")

    /** Kürzel einer Folge, z. B. „S2 E5“. */
    val number: String
        get() {
            if (!episode) return ""
            if (json.has("ParentIndexNumber") && json.optInt("ParentIndexNumber") == 0) return "Special"
            return listOfNotNull(
                if (json.isNull("ParentIndexNumber")) null else "S${json.optInt("ParentIndexNumber")}",
                if (json.isNull("IndexNumber")) null else "E${json.optInt("IndexNumber")}",
            ).joinToString(" ")
        }

    private fun image(id: String, kind: String, tag: String, width: Int, height: Int?, quality: Int = 90) =
        Api.url("Items/$id/Images/$kind", "tag" to tag, "fillWidth" to width, "fillHeight" to height, "quality" to quality, "format" to "Webp")

    fun poster(width: Int, height: Int): String? = when {
        type == "Avatar" -> json.text("skyfinPicture")
        type == Music.RADIO -> json.text("favicon").ifEmpty { null }
        type == Music.PODCAST -> json.text("skyfinPicture").ifEmpty { null }
        json.has("skyfinPoster") -> Cinema.image(json.text("skyfinPoster"), "w342")
        type == "Audio" && !tags.has("Primary") && json.text("AlbumPrimaryImageTag").isNotEmpty() -> image(json.text("AlbumId"), "Primary", json.text("AlbumPrimaryImageTag"), width, height)
        type == "Program" && !tags.has("Primary") && json.text("ChannelPrimaryImageTag").isNotEmpty() -> image(json.text("ChannelId"), "Primary", json.text("ChannelPrimaryImageTag"), width, null)
        cinema != null -> Cinema.image(cinema.text("poster"), "w342")
        episode && json.text("SeriesPrimaryImageTag").isNotEmpty() -> image(seriesId, "Primary", json.text("SeriesPrimaryImageTag"), width, height)
        tags.has("Primary") -> image(id, "Primary", tags.text("Primary"), width, height)
        tags.has("Thumb") -> image(id, "Thumb", tags.text("Thumb"), width, height)
        else -> null
    }

    /** Breites Bild für „Weiterschauen“ und Folgen. [own]: lieber das Standbild der Folge als das der Serie. */
    fun wide(width: Int, height: Int, own: Boolean): String? {
        json.text("skyfinPicture").let { if (it.isNotEmpty()) return it }
        if (type == "Genre") return null
        if (type == "TvChannel") return if (tags.has("Primary")) image(id, "Primary", tags.text("Primary"), width, null) else null
        if (own && tags.has("Primary")) return image(id, "Primary", tags.text("Primary"), width, height)
        if (episode && json.text("ParentThumbImageTag").isNotEmpty()) return image(json.text("ParentThumbItemId"), "Thumb", json.text("ParentThumbImageTag"), width, height)
        if (tags.has("Thumb")) return image(id, "Thumb", tags.text("Thumb"), width, height)
        return backdrop(width, height) ?: poster(width, height)
    }

    /** Große Bilder in höherer Auflösung, wenn es so eingestellt ist. Karten werden ohnehin punktgenau geladen. */
    private fun big(size: Int) = if (Look.now.fine && size >= 720) size * 3 / 2 else size

    fun backdrop(width: Int, height: Int? = null): String? {
        cinema?.let { return Cinema.image(it.text("backdrop"), if (Look.now.fine) "original" else "w1280") ?: Cinema.image(it.text("poster"), "w780") }
        json.names("BackdropImageTags").firstOrNull()?.let { return image(id, "Backdrop/0", it, big(width), height?.let(::big), if (Look.now.fine) 95 else 85) }
        json.names("ParentBackdropImageTags").firstOrNull()?.let { return image(json.text("ParentBackdropItemId"), "Backdrop/0", it, big(width), height?.let(::big), if (Look.now.fine) 95 else 85) }
        if (tags.has("Thumb")) return image(id, "Thumb", tags.text("Thumb"), width, height)
        return null
    }

    fun photo() = Api.url("Items/$id/Images/Primary", "tag" to tags.text("Primary"), "maxWidth" to 1920, "maxHeight" to 1080, "quality" to 90, "format" to "Webp")

    /** Logos sind mal breit, mal hoch: in den Rahmen einpassen statt füllen. */
    fun logo(width: Int, height: Int): String? {
        // Logo in der Sprache des Nutzers; leer heißt: lieber den übersetzten Namen als ein Logo in der falschen.
        if (json.has("skyfinLogo")) return Cinema.image(json.text("skyfinLogo"), "w500")
        val (from, tag) = if (tags.has("Logo")) id to tags.text("Logo") else json.text("ParentLogoItemId") to json.text("ParentLogoImageTag")
        return if (from.isEmpty() || tag.isEmpty()) null
        else Api.url("Items/$from/Images/Logo", "tag" to tag, "maxWidth" to width, "maxHeight" to height, "quality" to 90, "format" to "Webp")
    }

    /** Bleibt das gleich, muss die Karte nicht neu gezeichnet werden. */
    val print: String get() = "$id|$name|$position|$played|$favorite|${user.optInt("UnplayedItemCount")}|${tags.text("Primary")}|${json.text("skyfinPicture")}|${json.text("skyfinBadge")}"
}

/** Kinderansicht: Was der Jugendschutz des Kontos oder die Einstellung nicht zulässt, kommt gar nicht erst auf den Bildschirm. */
object Kids {
    @Volatile
    var policyMax: Int? = null
    private val american = mapOf("G" to 0, "TV-Y" to 0, "TV-G" to 0, "TV-Y7" to 6, "PG" to 6, "TV-PG" to 6, "PG-13" to 12, "TV-14" to 12, "R" to 16, "TV-MA" to 16, "NC-17" to 18)
    private val rated = setOf("Movie", "Series", "Season", "Episode", "BoxSet", "Video", "MusicVideo", "Trailer", "Program", "Recording", "TvChannel")
    private val series = ConcurrentHashMap<String, String>()

    val active: Boolean
        get() = when (Config.now.text("kidsMode")) {
            "On" -> true
            "Off" -> false
            else -> policyMax.let { it != null && it <= 12 }
        }

    val print get() = "$active|$max"

    /** Genres und Studios, zu denen es etwas Erlaubtes gibt. */
    fun facets(all: List<JSONObject>, kind: String, parent: String?, types: String?): List<JSONObject> {
        if (!active || all.isEmpty()) return all
        val names = filter(Api.get(
            "Items", "userId" to Api.userId, "ParentId" to parent, "IncludeItemTypes" to (types ?: "Movie,Series"), "Recursive" to true, "Fields" to kind,
            "EnableImages" to false, "EnableUserData" to false, "EnableTotalRecordCount" to false,
        ).list("Items").map(::Item)).flatMap { item -> if (kind == "Studios") item.json.list(kind).map { it.text("Name") } else item.json.names(kind) }.map { it.lowercase() }.toSet()
        return all.filter { it.text("Name").lowercase() in names }
    }

    private val max get() = policyMax?.takeIf { Config.now.text("kidsMode") != "On" } ?: Config.now.optInt("kidsMaxAge", 6)

    fun age(rating: String): Int? {
        val text = rating.trim().uppercase()
        return american[text] ?: Regex("\\d{1,2}").find(text)?.value?.toInt()
    }

    /** Für Einträge, von denen nur die Freigabe bekannt ist, z. B. in der Raumliste. */
    fun allows(rating: String) = !active || age(rating).let { it != null && it <= max }

    /** Mehr holen, wenn danach gefiltert wird, damit die Reihen voll bleiben. */
    fun more(limit: Int) = if (active) minOf(150, limit * 4) else limit

    /** Für den gemerkten Stand, ohne Nachfrage beim Server: Die Grenze kann inzwischen strenger sein. */
    fun known(items: List<Item>): List<Item> = if (!active) items else items.filter { item ->
        val own = age(item.rating)
        item.type !in rated || if (own != null) own <= max else item.type == "Episode" || item.type == "Season"
    }

    fun filter(items: List<Item>): List<Item> {
        if (!active) return items
        items.forEach { if (it.type == "Series") series[it.id] = it.rating }
        val parts = setOf("Episode", "Season")
        items.filter { it.type in parts }.map { it.seriesId }.filter { it.isNotEmpty() && !series.containsKey(it) }.distinct().chunked(80).forEach { some ->
            runCatching { Api.get("Items", "userId" to Api.userId, "Ids" to some.joinToString(","), "EnableImages" to false, "EnableUserData" to false) }
                .getOrNull()?.list("Items")?.forEach { series[it.text("Id")] = it.text("OfficialRating") }
        }
        return items.filter { item ->
            if (item.type !in rated) return@filter true
            val own = age(item.rating)
            if (item.type !in parts) return@filter own != null && own <= max
            if (own != null && own > max) return@filter false
            // Serie unbekannt: lieber weglassen.
            val whole = age(series[item.seriesId].orEmpty())
            whole != null && whole <= max
        }
    }
}

object Cinema {
    fun image(path: String, size: String): String? = when {
        path.isEmpty() -> null
        path.startsWith("http") -> path
        path.startsWith("/Items/") -> Api.server + path
        else -> "https://image.tmdb.org/t/p/$size$path"
    }

    fun items(streaming: Boolean): List<Item> {
        val text = Api.request("GET", Api.url(if (streaming) "Skyfin/streaming" else "Skyfin/cinema", "lang" to Texts.language))
        if (!text.startsWith("[")) return emptyList()
        return JSONArray(text).objects().map { movie ->
            Item(JSONObject().put("Id", "tmdb-${movie.text("media")}-${movie.text("id")}").put("Name", movie.text("title")).put("Type", "Cinema").put("Overview", movie.text("overview")).put("skyfinCinema", movie))
        }
    }

    /** Das Abzeichen auf der Karte, „dateText“ in skyfin.js. */
    fun badge(movie: JSONObject): String {
        val days = days(movie.text("date")) ?: return ""
        if (days <= 0) return if (movie.text("media").isNotEmpty()) tr("Verfügbar", "Available") else tr("Jetzt im Kino", "In cinemas now")
        if (days == 1) return tr("Ab morgen", "From tomorrow")
        val day = java.text.SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(movie.text("date"))!!
        return tr("Ab ", "From ") + java.text.SimpleDateFormat(if (Texts.language == "de") "d. MMM" else "d MMM", Texts.locale).format(day)
    }

    fun date(movie: JSONObject): String = runCatching {
        val day = java.text.SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(movie.text("date"))!!
        java.text.DateFormat.getDateInstance(java.text.DateFormat.MEDIUM, Texts.locale).format(day)
    }.getOrDefault("")

    /** Tage bis zu einem Datum; null ohne gültiges. */
    fun days(date: String): Int? = runCatching {
        val day = java.text.SimpleDateFormat("yyyy-MM-dd HH", Locale.ROOT).parse("$date 12")!!.time
        val noon = java.util.Calendar.getInstance().apply { set(java.util.Calendar.HOUR_OF_DAY, 12); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0) }.timeInMillis
        Math.round((day - noon) / 86_400_000.0).toInt()
    }.getOrNull()

    fun dayText(date: String): String {
        val days = days(date) ?: return ""
        if (days == 0) return tr("Heute", "Today")
        if (days == 1) return tr("Morgen", "Tomorrow")
        val day = java.text.SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(date)!!
        return java.text.SimpleDateFormat(if (days < 7) "EEEE" else "EE, d. MMM", Texts.locale).format(day)
    }
}

/** Einstellungen des Servers, ergänzt um die persönlichen. Der letzte Stand liegt auf dem Gerät, damit der Start nicht warten muss. */
object Config {
    @Volatile
    var now = JSONObject()

    private val own = setOf(
        "themeColors", "customAccentColor", "customBackgroundColor", "customTextColor", "cardRadius", "cardSizePercent", "cardGapPercent",
        "cardTitles", "homeLayout", "genreCards", "heroSize", "backdropDimPercent", "backdropBlur", "backdropZoom", "imageQuality", "heroTrailer", "heroTrailerMode", "reduceMotion", "fontFamily", "fontHeading", "fontMenu", "uiScalePercent", "kidsMode", "kidsMaxAge", "nightMode", "nightTheme", "nightFrom", "nightTo",
    )

    /** Vorgabe des Servers und, davon getrennt, was dieses Profil selbst eingestellt hat. */
    @Volatile
    var server = JSONObject()
        private set

    @Volatile
    var saved = JSONObject()
        private set

    /**
     * Wiedergabe in der App: Untertitel, Überspringen, Zurückspringen, „Schaust du noch?“. Liegt getrennt von „settings“,
     * weil die Weboberfläche beim Speichern alles weglässt, was sie selbst nicht kennt.
     */
    @Volatile
    var playback = JSONObject()
        private set

    fun keepPlayback(next: JSONObject) {
        playback = JSONObject(next.toString())
        val user = Api.userId
        val text = next.toString()
        Server.work.execute { if (user == Api.userId) runCatching { Prefs.write("skyfin", "playback", text) } }
    }

    /** Für wen die Vorgabe und die eigenen Einstellungen schon geladen sind. */
    @Volatile
    var ready = ""
        private set

    fun flag(name: String, usual: Boolean = false) = now.optBoolean(name, usual)
    fun number(name: String, usual: Int) = now.optInt(name, usual)

    fun load(): JSONObject {
        val own = helpers.submit<JSONObject> { Prefs.all("skyfin") }
        server = Api.get("Skyfin/config")
        val prefs = runCatching { own.get() }.getOrDefault(JSONObject())
        saved = runCatching { JSONObject(prefs.text("settings")) }.getOrDefault(JSONObject())
        playback = runCatching { JSONObject(prefs.text("playback")) }.getOrDefault(JSONObject())
        ready = Api.userId
        return compose(saved)
    }

    /** Speichert wie die Weboberfläche: nur, was von der Vorgabe abweicht. So folgt alles andere weiter dem Server. */
    fun keep(next: JSONObject, failed: () -> Unit) {
        next.optJSONObject("design")?.let { design ->
            design.keys().asSequence().toList().forEach { name ->
                if (name != "themeColors" && !name.startsWith("custom") && design.opt(name)?.toString() == server.opt(name)?.toString()) design.remove(name)
            }
        }
        saved = JSONObject(next.toString())
        now = compose(saved)
        val user = Api.userId
        val text = next.toString()
        // Der Reihe nach, damit die letzte Änderung auch zuletzt ankommt.
        Server.work.execute { if (user == Api.userId && runCatching { Prefs.write("skyfin", "settings", text) }.isFailure) main.post(failed) }
    }

    fun compose(saved: JSONObject): JSONObject {
        val next = JSONObject(server.toString())
        saved.optJSONObject("design")?.let { design -> design.keys().forEach { if (it in own && !design.isNull(it)) next.put(it, design.get(it)) } }
        saved.optJSONObject("rows")?.let { rows ->
            next.put("homeRowsMode", rows.text("mode"))
            next.put("homeRows", (rows.optJSONArray("list") ?: JSONArray()).toString())
        }
        saved.optJSONArray("nav")?.let { next.put("navItems", it) }
        listOf("streamsPlace", "streamsLook").forEach { name -> saved.text(name).takeIf { it.isNotEmpty() }?.let { next.put(name, it) } }
        saved.text("language").takeIf { it.isNotEmpty() }?.let { next.put("uiLanguage", it) }
        // Sagen nichts über die Oberfläche, ändern sich aber.
        next.remove("cacheKey")
        next.remove("version")
        return next
    }
}

/** Persönliche Daten, die Jellyfin je Konto aufbewahrt. Dieselben Fächer nutzt auch die Weboberfläche. */
object Prefs {
    private fun at(id: String) = arrayOf<Pair<String, Any?>>("userId" to Api.userId, "client" to "Skyfin") to "DisplayPreferences/$id"

    fun text(id: String, name: String): String {
        val (query, path) = at(id)
        return Api.get(path, *query).optJSONObject("CustomPrefs")?.text(name).orEmpty()
    }

    fun read(id: String, name: String): JSONObject = runCatching { JSONObject(text(id, name)) }.getOrDefault(JSONObject())

    /** Alle eigenen Werte auf einmal, eine Anfrage statt mehrerer. */
    fun all(id: String): JSONObject {
        val (query, path) = at(id)
        return Api.get(path, *query).optJSONObject("CustomPrefs") ?: JSONObject()
    }

    fun write(id: String, name: String, value: String) {
        val (query, path) = at(id)
        val all = Api.get(path, *query)
        all.put("CustomPrefs", (all.optJSONObject("CustomPrefs") ?: JSONObject()).put(name, value))
        Api.request("POST", Api.url(path, *query), all)
    }
}

/** Übersetzte Titel, wenn die Bibliothek in einer anderen Sprache eingelesen ist als der Nutzer sie liest. */
object Titles {
    private val known = ConcurrentHashMap<String, JSONObject>()
    private val types = setOf("Movie", "Series", "Season", "Episode", "BoxSet")

    @Volatile
    private var language = ""

    @Volatile
    private var genres: JSONObject? = null
    private val mode get() = Config.now.text("titleTranslation").ifEmpty { "Off" }
    private val wanted get() = mode != "Off" && Config.now.names("metadataLanguages").any { it != Texts.language }

    fun genre(name: String): String = genres?.text(name)?.ifEmpty { null } ?: name

    /** Wörterbuch der Genres, einmal je Sprache. Läuft im Hintergrund. */
    fun learn() {
        if (Texts.language == language) return
        known.clear()
        language = Texts.language
        genres = if (language == "de") null else runCatching { Api.get("Skyfin/lang/$language.json").optJSONObject("genres") }.getOrNull()
    }

    fun apply(items: List<Item>): List<Item> {
        if (genres != null) items.forEach { item ->
            item.json.optJSONArray("Genres")?.let { all -> item.json.put("Genres", JSONArray(List(all.length()) { genre(all.optString(it)) })) }
            if (item.type == "Genre") item.json.put("Name", genre(item.name))
        }
        if (!wanted || items.isEmpty()) return items
        items.filter { it.type in types && !known.containsKey(it.id) }.map { it.id }.distinct().chunked(100).forEach { ids ->
            runCatching {
                val answer = Api.get("Skyfin/titles", "ids" to ids.joinToString(","), "lang" to Texts.language)
                val pending = answer.names("pending").toSet()
                val found = answer.optJSONObject("items") ?: JSONObject()
                found.keys().forEach { id -> found.optJSONObject(id)?.let { known[id] = it } }
                ids.filter { it !in pending }.forEach { known.putIfAbsent(it, JSONObject()) }
            }
        }
        items.forEach { item ->
            val json = item.json
            known[item.seriesId]?.text("name")?.takeIf { it.isNotEmpty() }?.let { json.put("SeriesName", it) }
            val entry = known[item.id] ?: return@forEach
            val renamed = entry.text("name").isNotEmpty() && entry.text("name") != item.name
            if (renamed) json.put("skyfinName", item.name).put("Name", entry.text("name"))
            if (entry.text("overview").isNotEmpty() && json.text("Overview").isNotEmpty()) json.put("Overview", entry.text("overview"))
            if (entry.text("tagline").isNotEmpty() && json.names("Taglines").isNotEmpty()) json.put("Taglines", JSONArray().put(entry.text("tagline")))
            if (mode == "All" && entry.text("poster").isNotEmpty()) json.put("skyfinPoster", entry.text("poster"))
            if (mode == "All" && entry.text("logo").isNotEmpty()) json.put("skyfinLogo", entry.text("logo")) else if (renamed) json.put("skyfinLogo", "")
        }
        return items
    }

    fun search(term: String): List<String> {
        if (!wanted) return emptyList()
        return runCatching { Api.array("Skyfin/titles/search", "term" to term, "lang" to Texts.language).let { all -> List(all.length()) { all.optString(it) } } }.getOrDefault(emptyList())
    }
}

/** Filme in einer schlanken Liste (nur Nummern), um Filmreihen zu erkennen. */
object Movies {
    private var at = 0L
    private var whose = ""
    private var all = emptyList<JSONObject>()

    @Synchronized
    fun list(): List<JSONObject> {
        if (whose != Api.userId || System.currentTimeMillis() - at > 300_000) {
            all = Api.get("Items", "userId" to Api.userId, "IncludeItemTypes" to "Movie", "Recursive" to true, "Fields" to "ProviderIds", "SortBy" to "SortName", "EnableImages" to false, "EnableUserData" to false, "EnableTotalRecordCount" to false).list("Items")
            at = System.currentTimeMillis()
            whose = Api.userId
        }
        return all
    }

    fun number(movie: JSONObject, name: String) = movie.optJSONObject("ProviderIds")?.text(name).orEmpty()
}

/** „Erinnern, wenn da“: Titel von TMDb, auf die jemand wartet. */
object Reminders {
    var all = listOf<JSONObject>()
        private set
    private var whose = ""

    private fun key(entry: JSONObject) = (if (entry.text("media") == "tv") "tv" else "movie") + "-" + entry.text("id")
    fun has(movie: JSONObject) = all.any { key(it) == key(movie) }

    fun load(): List<JSONObject> {
        if (whose != Api.userId) {
            all = runCatching { JSONArray(Prefs.text("skyfin-reminders", "list")).objects() }.getOrDefault(emptyList()).filter { it.text("id").isNotEmpty() && it.text("title").isNotEmpty() }
            whose = Api.userId
        }
        return all
    }

    fun toggle(movie: JSONObject): Boolean {
        load()
        val on = !has(movie)
        val next = if (!on) all.filter { key(it) != key(movie) } else all + JSONObject().put("id", movie.opt("id")).put("media", if (movie.text("media") == "tv") "tv" else "movie").put("title", movie.text("title"))
            .put("originalTitle", movie.text("originalTitle")).put("season", movie.optInt("season")).put("date", movie.text("date")).put("addedAt", stamp(System.currentTimeMillis()))
        save(next)
        return on
    }

    private fun save(next: List<JSONObject>) {
        Prefs.write("skyfin-reminders", "list", JSONArray(next).toString())
        all = next
    }

    /** Was davon inzwischen in der Bibliothek ist. Gesehenes und Altes fällt aus der Liste. */
    fun found(): List<Item> {
        val list = load().take(30)
        if (list.isEmpty()) return emptyList()
        val items = Api.all(list.map { entry -> { find(entry) } })
        var changed = false
        val gone = HashSet<JSONObject>()
        val ready = list.indices.mapNotNull { at ->
            val entry = list[at]
            val item = items[at] ?: return@mapNotNull null
            if (entry.text("foundAt").isEmpty()) { entry.put("foundAt", stamp(System.currentTimeMillis())); changed = true }
            val old = System.currentTimeMillis() - (moment(entry.text("foundAt")).takeIf { it > 0 } ?: System.currentTimeMillis()) > 30 * 86_400_000L
            if (item.played || old) { gone.add(entry); changed = true; null } else entry.text("foundAt") to item
        }
        if (changed) runCatching { save(all.filter { it !in gone }) }
        return ready.sortedByDescending { it.first }.map { it.second }
    }

    private fun find(entry: JSONObject): Item? {
        val series = entry.text("media") == "tv"
        for (term in listOf(entry.text("title"), entry.text("originalTitle")).filter(String::isNotEmpty).distinct()) {
            val match = Api.items("Items", "SearchTerm" to term, "IncludeItemTypes" to if (series) "Series" else "Movie", "Recursive" to true, "Limit" to 12)
                .firstOrNull { Movies.number(it.json, "Tmdb") == entry.text("id") } ?: continue
            if (series && entry.optInt("season") > 1 &&
                Api.get("Items", "userId" to Api.userId, "ParentId" to match.id, "IncludeItemTypes" to "Episode", "Recursive" to true, "ParentIndexNumber" to entry.optInt("season"), "Limit" to 1).list("Items").isEmpty()
            ) return null
            return match
        }
        return null
    }
}

/** Sendetermine von TMDb zu Serien, drei Stunden gemerkt. */
object Upcoming {
    private val known = ConcurrentHashMap<String, Pair<Long, JSONObject?>>()

    fun load(ids: List<String>) {
        val now = System.currentTimeMillis()
        ids.filter { it.isNotEmpty() && now - (known[it]?.first ?: 0) > 3 * 3600_000L }.chunked(100).forEach { part ->
            val text = Api.request("GET", Api.url("Skyfin/upcoming-episodes", "ids" to part.joinToString(","), "lang" to Texts.language))
            if (!text.startsWith("[")) return
            part.forEach { known[it] = now to null }
            JSONArray(text).objects().forEach { known[it.text("id")] = now to it }
        }
    }

    fun next(id: String): JSONObject? = known[id]?.second?.takeIf { (Cinema.days(it.text("date")) ?: -1) in 0..60 }
    fun number(next: JSONObject) = if (next.optInt("season") > 0 && next.optInt("episode") > 0) "S${next.optInt("season")} E${next.optInt("episode")}" else ""

    fun sentence(next: JSONObject): String {
        val start = when {
            next.optInt("episode") == 1 && next.optInt("season") == 1 -> tr("Serienstart", "Series premiere")
            next.optInt("episode") == 1 -> tr("Staffel ${next.optInt("season")} startet", "Season ${next.optInt("season")} starts")
            next.optBoolean("finale") -> tr("Staffelfinale", "Season finale")
            else -> tr("Nächste Folge", "Next episode")
        }
        return "$start: ${Cinema.dayText(next.text("date"))}" + number(next).let { if (it.isEmpty()) "" else "  ·  $it" }
    }
}

private val utc = object : ThreadLocal<java.text.SimpleDateFormat>() {
    override fun initialValue() = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
}

fun stamp(time: Long): String = utc.get()!!.format(java.util.Date(time)) + "Z"
fun moment(text: String): Long = if (text.length < 19) 0L else runCatching { utc.get()!!.parse(text.take(19))!!.time }.getOrDefault(0L)

/** Was beim letzten Mal zu sehen war, je Profil. Damit steht die Startseite da, bevor der Server geantwortet hat. */
object Shelf {
    private val folder by lazy { File(Api.app.filesDir, "stand").apply { mkdirs() } }
    private fun file(name: String) = File(folder, name.filter { it.isLetterOrDigit() || it == '-' })

    fun read(name: String): JSONObject? = runCatching { JSONObject(file(name).readText()) }.getOrNull()

    fun write(name: String, data: JSONObject) {
        runCatching {
            val fresh = File(folder, file(name).name + ".neu")
            fresh.writeText(data.toString())
            fresh.renameTo(file(name))
        }
    }

    fun clear() = folder.listFiles()?.forEach { it.delete() }
}

object Texts {
    val language: String get() = Config.now.text("uiLanguage").ifEmpty { Locale.getDefault().language }.take(2)
    val locale: Locale get() = Locale.forLanguageTag(language)
}

fun tr(german: String, english: String) = if (Texts.language == "de") german else english
