package io.github.darkdevil2385.skyfin.tv

import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ProgressBar
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.atomic.AtomicInteger

/** Startseite: oben der große Kopf, darunter die Reihen aus den Skyfin-Einstellungen. */
class HomePage(tv: TvActivity, saved: JSONObject?) : Page(tv) {
    companion object {
        /** Bilder einer Reihe bereitlegen, bevor sie zu sehen ist. */
        fun prepare(row: Row) {
            val look = Look.now
            if (row.kind == Kind.GENRE || row.kind == Kind.SQUARE) return
            row.items.take(7).forEach { if (row.kind == Kind.WIDE) Images.prepare(it.wide(look.wideWidth, look.wideHeight, false)) else Images.prepare(it.poster(look.posterWidth, look.posterHeight)) }
        }

        private fun iso(time: Long): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(time))
        private fun time(text: String) = if (text.length < 19) 0L else runCatching { SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(text.take(19))!!.time }.getOrDefault(0L)
    }

    override val tab = "home"
    private val top = Look.now.heroTop
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val hero = Hero(tv, tv.stage, { tv.play(it) }, { tv.open(it, null) })
    private val rows = RowList(tv, tv, 8.dp, 4.dp)
    private val spinner = ProgressBar(tv)
    private var slides = Kids.known(saved?.list("slides").orEmpty().map(::Item))
    private var views = emptyList<JSONObject>()
    private var run = 0
    private var stale = false
    private var visible = false
    /** Was der Server inzwischen geändert hat, während die Seite nicht zu sehen war. */
    private val missed = HashSet<String>()
    private var wishes = emptyList<Wish>()

    init {
        val banner = Look.now.banner
        frame.put(rows, MATCH, MATCH, top = top.dp + 6.dp)
        frame.put(hero, MATCH, (if (banner) top - 40 else top).dp, left = 8.dp, top = if (banner) 36.dp else 0, right = 28.dp)
        frame.put(spinner, 44.dp, 44.dp, Gravity.CENTER)
        val known = saved?.list("rows").orEmpty().map(Row::read).onEach { it.allowed() }.filter { !it.empty }
        if (known.isNotEmpty()) {
            spinner.visibility = View.GONE
            rows.fill(known)
        }
        // Erst mit der richtigen Größe zeichnen.
        if (slides.isNotEmpty()) hero.post { if (hero.item == null) hero.slides(slides) ; tv.claim(this) }
    }

    /** Sind Vorschläge bekannt, beginnt man oben beim großen Kopf, auch wenn er erst im nächsten Moment steht. */
    override fun focus() = hero.focus() || (slides.isEmpty() || hero.item != null) && rows.requestFocus()

    override fun shown() {
        visible = true
        hero.item?.let { if (!Look.now.banner) tv.stage.show(it, true, true) else hero.again() }
        hero.back()
        hero.rest(false)
        // Wer lange woanders war, bekommt auch das zu sehen, was inzwischen dazugekommen ist.
        if (stale || at > 0 && android.os.SystemClock.elapsedRealtime() - at > 600_000) refresh() else if (missed.isNotEmpty()) renew(missed.toSet())
    }

    private var at = 0L

    /** Erst laden, wenn die Seite wirklich zu sehen ist. */
    fun later(all: List<JSONObject>) {
        views = all
        stale = true
    }

    override fun hidden() {
        visible = false
        hero.leave()
    }

    /** Von weiter unten führt „Zurück“ erst nach oben. */
    override fun back(): Boolean {
        if (hero.focusedHere || !hero.isShown) return false
        rows.selectedPosition = 0
        return hero.focus()
    }

    /** Eine Karte ist gewählt: Der Kopf zeigt weiter seine eigene Auswahl und hält nur still, solange geblättert wird. */
    fun look() = hero.still()

    /** Umgeschaltet: die Wahl für das nächste Mal merken. */
    fun turned(row: Row) = Api.app.getSharedPreferences("skyfin-tv", 0).edit().putInt("demnaechst", row.side).apply()

    /** Neuer Stand von einem anderen Gerät: auf den Karten gleich nachtragen. */
    fun marks(all: Map<String, JSONObject>) {
        (rows.all.flatMap { it.items } + slides).distinct().forEach { item ->
            val news = all[key(item.id)] ?: return@forEach
            news.keys().forEach { if (it != "ItemId" && it != "Key") item.user.put(it, news.get(it)) }
            rows.touch(item)
        }
    }

    /** Nur die Reihen dieser Arten neu holen; alles andere bleibt, wie es ist. */
    fun renew(types: Set<String>) {
        if (!visible || wishes.isEmpty()) {
            missed.addAll(types)
            return
        }
        missed.removeAll(types)
        val mine = run
        val some = wishes.filter { it.type in types }
        val left = AtomicInteger(some.size)
        some.forEach { wish ->
            background(wish.load) { answer ->
                if (mine != run) return@background
                if (answer.isSuccess) {
                    val now = rows.all.associateBy { it.key }.toMutableMap()
                    val row = answer.getOrNull()
                    if (row == null || row.empty) now.remove(wish.key) else now[wish.key] = row
                    rows.fill(wishes.mapNotNull { now[it.key] })
                    tv.claim(this)
                }
                if (left.decrementAndGet() == 0) keep()
            }
        }
    }

    override fun refresh() {
        if (!visible) {
            stale = true
            return
        }
        stale = false
        if (views.isNotEmpty()) load(views)
    }

    fun failed() {
        spinner.visibility = View.GONE
        tv.toast(tr("Der Server antwortet nicht.", "The server is not responding."))
        frame.postDelayed({ if (views.isEmpty() && frame.isAttachedToWindow) tv.enter() }, 15_000)
    }

    /* ---------------------------------------------------------------- Laden */

    private class Wish(val key: String, val type: String, val load: () -> Row?)

    fun load(all: List<JSONObject>) {
        views = all
        at = android.os.SystemClock.elapsedRealtime()
        val mine = ++run
        val first = slides.isEmpty()
        // Vorschläge: Beim ersten Mal sofort, sonst erst für die nächste Runde, damit nichts umspringt.
        if (Config.now.optBoolean("sliderEnabled", true)) background(::suggestions) { answer ->
            val found = answer.getOrNull().orEmpty()
            if (mine != run || found.isEmpty()) return@background
            val outdated = Kids.known(slides).size != slides.size
            if (first || outdated) {
                slides = found
                if (hero.item == null || outdated) hero.slides(found)
                tv.claim(this)
            } else {
                hero.next = found
                slides = found
            }
        }
        background(::plan) { answer ->
            if (mine != run) return@background
            val wishes = answer.getOrElse { return@background failed() }
            this.wishes = wishes
            missed.clear()
            val known = rows.all.associateBy { it.key }
            val ready = arrayOfNulls<Row>(wishes.size)
            val done = BooleanArray(wishes.size)
            val left = AtomicInteger(wishes.size)
            wishes.forEachIndexed { at, wish ->
                background(wish.load) { result ->
                    if (mine != run) return@background
                    // Antwortet der Server auf eine Reihe nicht, bleibt die alte stehen.
                    ready[at] = result.getOrElse { known[wish.key] }?.takeIf { !it.empty }
                    done[at] = true
                    val last = left.decrementAndGet() == 0
                    // Reihe für Reihe zeigen, was fertig ist. Was schon da war, bleibt bis dahin stehen.
                    // Beim allerersten Mal auf die oberste warten: Was später darüber käme, läge außerhalb des Bildes.
                    if (known.isEmpty() && !done[0]) return@background
                    rows.fill(wishes.indices.mapNotNull { i -> if (done[i]) ready[i] else known[wishes[i].key] })
                    ready[at]?.takeIf { it.kind == Kind.GENRE }?.let { row -> work.execute { runCatching { Facets.dress(row.items) { item -> main.post { rows.touch(item) } } } } }
                    spinner.visibility = if (last || rows.all.isNotEmpty()) View.GONE else View.VISIBLE
                    if (hero.item == null && slides.isEmpty() && rows.all.isNotEmpty() && last) rows.all[0].items.firstOrNull()?.let(hero::look)
                    tv.claim(this)
                    if (last) {
                        keep()
                        Clock.note("Start frisch")
                    }
                }
            }
        }
    }

    private fun keep() = tv.save(
        JSONObject().put("rows", JSONArray().also { all -> rows.all.forEach { all.put(it.save()) } }).put("slides", JSONArray().also { all -> slides.forEach { all.put(it.json) } })
    )

    private fun suggestions(): List<Item> {
        val config = Config.now
        val types = listOfNotNull("Movie".takeIf { config.optBoolean("sliderIncludeMovies", true) }, "Series".takeIf { config.optBoolean("sliderIncludeSeries", true) })
        if (types.isEmpty()) return emptyList()
        val count = config.optInt("sliderItemCount", 8).coerceIn(1, 15)
        return Api.items(
            "Items", "IncludeItemTypes" to types.joinToString(","), "Recursive" to true, "HasOverview" to true, "ImageTypes" to "Backdrop",
            "IsPlayed" to if (config.optBoolean("sliderOnlyUnplayed")) false else null, "SortBy" to "Random", "Limit" to Kids.more(count),
        ).take(count)
    }

    /** Welche Reihen es gibt und in welcher Reihenfolge; dieselben Regeln wie im Plugin (loadRowConfig und withCinemaRow in skyfin.js). */
    private fun plan(): List<Wish> {
        val config = Config.now
        val known = views.associateBy { key(it.text("Id")) }
        var removed = JSONObject()
        var specs = emptyList<JSONObject>()
        if (config.text("homeRowsMode") == "TvApp") runCatching {
            val custom = Api.get("DisplayPreferences/default", "userId" to Api.userId, "client" to "Wholphin").optJSONObject("CustomPrefs") ?: JSONObject()
            runCatching { removed = JSONObject(custom.text("removeNextUp")).optJSONObject("value") ?: JSONObject() }
            specs = JSONObject(custom.text("home_settings")).list("rows")
        }
        if (config.text("homeRowsMode") == "Custom") specs = runCatching { JSONArray(config.text("homeRows")).objects() }.getOrDefault(emptyList())
        specs = specs.filter { it.text("type").isNotEmpty() && (it.text("parentId").isEmpty() || key(it.text("parentId")) in known) }
        if (specs.isEmpty()) {
            specs = listOf(spec("ContinueWatchingCombined")) + views.filter { it.text("CollectionType") !in setOf("livetv", "playlists") }.map { spec("RecentlyAdded").put("parentId", it.text("Id")) }
        }
        val list = specs.toMutableList()
        fun has(type: String) = list.any { it.text("type") == type }
        fun after(vararg types: String) = list.indexOfLast { it.text("type") in types } + 1
        val resume = arrayOf("ContinueWatching", "NextUp", "ContinueWatchingCombined")
        when (if (has("MyList")) "" else config.text("myListRow")) {
            "Top" -> list.add(list.indexOfFirst { it.text("type") in resume }.let { if (it >= 0) it + 1 else minOf(1, list.size) }, spec("MyList"))
            "Bottom" -> list.add(spec("MyList"))
        }
        // Erinnerungen ganz oben; die Reihe bleibt unsichtbar, solange nichts davon da ist.
        if (!has("Reminders")) list.add(0, spec("Reminders"))
        if (Config.flag("tmdbTrailers")) when (if (has("UpcomingEpisodes")) "" else config.text("upcomingEpisodesRow")) {
            "Top" -> list.add(after(*resume, "MyList").let { if (it > 0) it else minOf(1, list.size) }, spec("UpcomingEpisodes"))
            "Bottom" -> list.add(spec("UpcomingEpisodes"))
        }
        when (if (has("TopTen")) "" else config.text("topRow")) {
            "Top" -> list.add(after("Reminders", *resume, "MyList"), spec("TopTen"))
            "Bottom" -> list.add(spec("TopTen"))
        }
        if (Kids.active) list.removeAll { it.text("type") == "UpcomingCinema" }
        else when (if (has("UpcomingCinema")) "" else config.text("cinemaRow")) {
            "Top" -> list.add(minOf(1, list.size), spec("UpcomingCinema"))
            "Bottom" -> list.add(spec("UpcomingCinema"))
        }
        return list.flatMapIndexed { at, spec -> wishes(spec, at, known[key(spec.text("parentId"))], removed) }
    }

    private fun spec(type: String) = JSONObject().put("type", type)

    private fun wishes(spec: JSONObject, at: Int, library: JSONObject?, removed: JSONObject): List<Wish> {
        val type = spec.text("type")
        val parent = spec.text("parentId").ifEmpty { null }
        val name = library?.text("Name").orEmpty()
        val limit = Config.number("rowItemLimit", 25).coerceIn(5, 100)
        val many = Kids.more(limit)
        val from = "ParentId" to parent
        val all = "Recursive" to true
        val id = "$type-${parent.orEmpty()}-$at"
        // Kartenformat und Titel je Reihe, wie in „Skyfin anpassen“ gewählt
        val view = spec.optJSONObject("viewOptions") ?: JSONObject()
        fun one(title: String, kind: Kind = Kind.POSTER, play: Boolean = false, more: JSONObject? = null, load: () -> List<Item>): List<Wish> {
            val format = if (kind == Kind.GENRE || kind == Kind.PERSON) kind else when (view.text("aspectRatio")) {
                "TALL" -> Kind.POSTER
                "WIDE" -> Kind.WIDE
                "SQUARE" -> Kind.SQUARE
                else -> kind
            }
            return listOf(Wish(id, type) {
                val items = load().take(limit)
                Row(id, spec.text("title").ifEmpty { title }, if (more == null || items.size < limit) items else items + Item(more), format, play, titled = view.optBoolean("showTitles"))
            })
        }
        fun more() = JSONObject().put("Id", "mehr-$id").put("Type", "More").put("Name", tr("Mehr anzeigen", "Show more")).put("skyfinParent", parent.orEmpty()).put("skyfinTitle", name)

        val wide = if (Look.now.banner) Kind.WIDE else Kind.POSTER
        return when (type) {
            "ContinueWatching" -> one(tr("Weiterschauen", "Continue watching"), wide, true) { resume(limit) }
            "NextUp" -> one(tr("Als Nächstes", "Next up"), wide, true) { (nextParts().map { it.first } + nextUp(many, removed)).distinctBy { it.id } }
            "ContinueWatchingCombined" -> one(tr("Weiterschauen", "Continue watching"), wide, true) { combined(limit, removed) }
            "RecentlyAdded" -> one(if (name.isEmpty()) tr("Zuletzt hinzugefügt", "Recently added") else tr("Neu in $name", "New in $name"), more = more()) {
                Titles.apply(Kids.filter(Api.array("Items/Latest", "userId" to Api.userId, "parentId" to parent, "groupItems" to true, "limit" to many, *Api.basics().filter { it.first != "EnableTotalRecordCount" }.toTypedArray()).objects().map(::Item)))
            }
            "Genres" -> one(if (name.isEmpty()) "Genres" else tr("Genres in $name", "Genres in $name"), Kind.GENRE) {
                Facets.load("Genres", parent, mapOf("movies" to "Movie", "tvshows" to "Series")[library?.text("CollectionType")], if (Kids.active) null else limit)
            }
            "Studios" -> one(if (name.isEmpty()) "Studios" else tr("Studios in $name", "Studios in $name"), Kind.GENRE) { Facets.load("Studios", parent, "Series", if (Kids.active) null else limit) }
            "Recordings" -> one(tr("Aktive Aufnahmen", "Active recordings"), Kind.WIDE, true) { Api.items("LiveTv/Recordings", "IsInProgress" to true, "Limit" to limit) }
            "TvPrograms" -> one(tr("Live ansehen", "Watch live"), Kind.WIDE, true) { LivePage.airing(limit) }
            "TvChannels" -> one(tr("Kanäle", "Channels"), Kind.WIDE, true) { Api.items("LiveTv/Channels", "Limit" to limit) }
            "Reminders" -> one(tr("Jetzt verfügbar", "Now available")) { Reminders.found() }
            "UpcomingEpisodes" -> one(tr("Demnächst bei dir", "Coming up for you")) { airing() }
            "RecentlyReleased" -> one(tr("Neu erschienen in $name", "Recently released in $name")) {
                Api.items("Items", from, all, "SortBy" to "PremiereDate,SortName", "SortOrder" to "Descending,Ascending", "MaxPremiereDate" to iso(System.currentTimeMillis()), "Limit" to many)
            }
            "Suggestions" -> one(tr("Vorschläge aus $name", "Suggestions from $name")) {
                Api.items("Items", from, all, "IncludeItemTypes" to if (library?.text("CollectionType") == "tvshows") "Series" else "Movie", "IsPlayed" to false, "SortBy" to "Random", "Limit" to many)
            }
            "ByParent" -> one(name) { Api.items("Items", from, "Recursive" to spec.optBoolean("recursive"), "Limit" to many, *sorted(spec)) }
            "Favorite" -> {
                val kind = spec.text("kind").ifEmpty { "Movie" }
                val names = mapOf(
                    "Movie" to tr("Favorisierte Filme", "Favorite movies"), "Series" to tr("Favorisierte Serien", "Favorite shows"), "Episode" to tr("Favorisierte Episoden", "Favorite episodes"),
                    "Person" to tr("Favorisierte Personen", "Favorite people"), "MusicArtist" to tr("Favorisierte Interpreten", "Favorite artists"),
                )
                if (kind == "Person" || kind == "MusicArtist") one(names.getValue(kind), Kind.PERSON) { people(if (kind == "Person") "Persons" else "Artists", limit) }
                else one(names[kind] ?: tr("Favoriten", "Favorites"), if (kind == "Episode") wide else Kind.POSTER) { Api.items("Items", all, "IsFavorite" to true, "IncludeItemTypes" to kind, "Limit" to many) }
            }
            "Filter" -> one(tr("Für dich", "For you")) { filtered(spec, parent, many) }
            "GetItems" -> one(spec.text("name")) {
                val query = spec.optJSONObject("getItems") ?: JSONObject()
                Api.items("Items", "Limit" to many, *query.keys().asSequence().filter { it != "userId" && !query.isNull(it) }.map { name ->
                    name.replaceFirstChar(Char::uppercase) to (query.optJSONArray(name)?.let { list -> (0 until list.length()).joinToString(",") { list.optString(it) } } ?: query.get(name))
                }.toList().toTypedArray())
            }
            "MyList" -> one(tr("Meine Liste", "My list")) {
                Api.items("Items", all, "IsFavorite" to true, "IncludeItemTypes" to "Movie,Series", "SortBy" to "DatePlayed,DateCreated", "SortOrder" to "Descending", "Limit" to many * 2).filter { !it.played }
            }
            "TopTen" -> {
                val ranking = lazy { Api.get("Skyfin/top") }
                listOf("movies" to tr("Top 10 Filme auf diesem Server", "Top 10 movies on this server"), "series" to tr("Top 10 Serien auf diesem Server", "Top 10 series on this server")).map { (kind, title) ->
                    Wish("$id-$kind", type) {
                        val ids = ranking.value.names(kind).map(::key)
                        val found = if (ids.isEmpty()) emptyMap() else Api.items("Items", "Ids" to ids.joinToString(","), "Limit" to ids.size).associateBy { key(it.id) }
                        val best = ids.mapNotNull { found[it] }.take(10).onEachIndexed { place, item -> item.json.put("skyfinRank", place + 1) }
                        // Zwei Titel sind noch keine Rangliste.
                        if (best.size < 3) null else Row("$id-$kind", title, best, Kind.POSTER, ranked = true)
                    }
                }
            }
            // Eine Reihe mit Umschalter, wie „Cinema.row“ in skyfin.js
            "UpcomingCinema" -> listOf(Wish(id, type) {
                if (!Config.flag("cinemaStreaming", true)) Row(id, spec.text("title").ifEmpty { tr("Demnächst im Kino", "Coming to cinemas") }, Cinema.items(false), Kind.POSTER)
                else {
                    val both = Api.all(listOf({ Cinema.items(false) }, { Cinema.items(true) }))
                    if (both.all { it == null }) error("keine Antwort")
                    Row(
                        id, spec.text("title").ifEmpty { tr("Demnächst", "Coming soon") }, emptyList(), Kind.POSTER, sides = listOf(
                            Side(tr("Im Kino", "In cinemas"), tr("Keine Kinostarts gefunden.", "No cinema releases found."), both[0].orEmpty()),
                            Side("Streaming", tr("Keine Streaming-Starts gefunden.", "No streaming releases found."), both[1].orEmpty()),
                        )
                    ).settle(Api.app.getSharedPreferences("skyfin-tv", 0).getInt("demnaechst", 0))
                }
            })
            else -> emptyList()
        }
    }

    private fun people(path: String, limit: Int) = Api.page(path, "IsFavorite" to true, "Limit" to limit).list("Items").map(::Item)

    /** Laufende Serien der Bibliothek, zu denen TMDb einen Sendetermin kennt. */
    private fun airing(): List<Item> {
        val series = Api.items("Items", "Recursive" to true, "IncludeItemTypes" to "Series", "SeriesStatus" to "Continuing", "SortBy" to "SortName", "Limit" to 1000, "Fields" to "ProviderIds")
            .filter { Movies.number(it.json, "Tmdb").isNotEmpty() }.distinctBy { Movies.number(it.json, "Tmdb") }
            .sortedBy { if (it.favorite || it.played || it.user.optDouble("PlayedPercentage", 0.0) > 0) 0 else 1 }.take(200)
        Upcoming.load(series.map { Movies.number(it.json, "Tmdb") })
        return series.mapNotNull { item -> Upcoming.next(Movies.number(item.json, "Tmdb"))?.let { item.json.put("skyfinNext", it); item } }.sortedBy { it.airing!!.text("date") }
    }

    /** Wer einen Teil einer Filmreihe gesehen hat, bekommt den nächsten angeboten („CollectionNext“ in skyfin.js). */
    private fun nextParts(): List<Pair<Item, Long>> = runCatching {
        if (!Config.flag("collectionNextUp", true)) return emptyList()
        val since = System.currentTimeMillis() - (Config.number("maxDaysNextUp", 0).takeIf { it > 0 } ?: 120) * 86_400_000L
        val triggers = LinkedHashMap<String, Pair<String, Long>>()
        Api.get("Items", "userId" to Api.userId, "IncludeItemTypes" to "Movie", "Recursive" to true, "Filters" to "IsPlayed", "SortBy" to "DatePlayed", "SortOrder" to "Descending", "Limit" to 25, "Fields" to "ProviderIds", "EnableUserData" to true, "EnableImages" to false, "EnableTotalRecordCount" to false)
            .list("Items").forEach { movie ->
                val set = Movies.number(movie, "TmdbCollection")
                val at = moment(movie.optJSONObject("UserData")?.text("LastPlayedDate").orEmpty())
                if (set.isNotEmpty() && at >= since && set !in triggers) triggers[set] = movie.text("Id") to at
            }
        if (triggers.isEmpty()) return emptyList()
        val parts = Movies.list().filter { Movies.number(it, "TmdbCollection") in triggers }.groupBy { Movies.number(it, "TmdbCollection") }.filterValues { it.size > 1 }
        val full = Api.byIds(parts.values.flatten().map { it.text("Id") }).associateBy { it.id }
        triggers.mapNotNull { (set, trigger) ->
            val all = parts[set].orEmpty().mapNotNull { full[it.text("Id")] }.sortedBy { it.json.text("PremiereDate").ifEmpty { "${it.year ?: 9999}" } }
            val at = all.indexOfFirst { it.id == trigger.first }
            if (at < 0) null else all.drop(at + 1).firstOrNull { !it.played }?.let { it to trigger.second }
        }.sortedByDescending { it.second }.take(6)
    }.getOrDefault(emptyList())

    private fun sorted(spec: JSONObject): Array<Pair<String, Any?>> {
        val sort = spec.optJSONObject("sort") ?: return emptyArray()
        val by = sort.text("sort").ifEmpty { return emptyArray() }
        return arrayOf("SortBy" to if (by == "SortName") by else "$by,SortName", "SortOrder" to sort.text("direction").ifEmpty { "Ascending" })
    }

    private fun filtered(spec: JSONObject, parent: String?, many: Int): List<Item> {
        val f = spec.optJSONObject("filter") ?: JSONObject()
        val minutes = f.optDouble("maxMinutes", 0.0).let { if (it.isNaN()) 0.0 else it }
        val sort = when (f.text("sort")) {
            "Added" -> "DateCreated" to "Descending"
            "Rating" -> "CommunityRating,SortName" to "Descending"
            "Year" -> "PremiereDate,SortName" to "Descending"
            "Name" -> "SortName" to "Ascending"
            else -> "Random" to null
        }
        val (low, high) = f.optInt("yearFrom") to f.optInt("yearTo")
        val years = if (low == 0 && high == 0) null else ((if (low > 0) low else 1920)..(if (high > 0) high else 2100).coerceAtMost((if (low > 0) low else 1920) + 129)).joinToString(",")
        return Api.items(
            "Items", "ParentId" to parent, "Recursive" to true, "IncludeItemTypes" to f.text("kind").ifEmpty { "Movie,Series" }, "Genres" to f.text("genre").ifEmpty { null },
            "MinCommunityRating" to f.optDouble("minRating", 0.0).takeIf { it > 0 }, "IsPlayed" to if (f.optBoolean("unplayed")) false else null, "Years" to years,
            "SortBy" to sort.first, "SortOrder" to sort.second, "Limit" to if (minutes > 0) 300 else many,
        ).filter { minutes == 0.0 || it.ticks > 0 && it.ticks / 6e8 < minutes }
    }

    private fun resume(limit: Int): List<Item> {
        val config = Config.now
        val least = config.optInt("resumeMinMinutes") * 600_000_000L
        val (low, high) = config.optInt("resumeMinPercent") to config.optInt("resumeMaxPercent", 100)
        val since = config.optInt("resumeMaxDays").let { if (it > 0) System.currentTimeMillis() - it * 86_400_000L else 0L }
        val strict = least > 0 || low > 0 || high < 100 || since > 0
        val types = config.text("resumeTypes").takeIf { it == "Movie" || it == "Episode" }
        return Api.items("UserItems/Resume", "Limit" to if (strict) minOf(150, limit * 4) else Kids.more(limit), "MediaTypes" to "Video", "IncludeItemTypes" to types)
            .filter { !strict || it.position >= least && it.percent >= low && it.percent <= high && (since == 0L || time(it.user.text("LastPlayedDate")) >= since) }.take(limit)
    }

    private fun nextUp(limit: Int, removed: JSONObject): List<Item> {
        val days = Config.number("maxDaysNextUp", 0)
        val hidden = removed.keys().asSequence().associate { key(it) to time(removed.optString(it)) }
        return Api.items("Shows/NextUp", "Limit" to limit, "EnableResumable" to false, "EnableRewatching" to Config.flag("rewatchNextUp"), "NextUpDateCutoff" to if (days > 0) iso(System.currentTimeMillis() - days * 86_400_000L) else null)
            .filter { item -> hidden[key(item.seriesId)].let { it == null || time(item.user.text("LastPlayedDate")) > it } }
    }

    /** Angefangenes und nächste Folgen in einer Reihe, zuletzt Gesehenes vorne. */
    private fun combined(limit: Int, removed: JSONObject): List<Item> {
        val next = helpers.submit<List<Item>> { nextUp(Kids.more(limit), removed) }
        val begun = resume(limit)
        val stamps = HashMap<String, Long>()
        begun.forEach { stamps[it.id] = time(it.user.text("LastPlayedDate")) }
        val follow = next.get()
        if (follow.isNotEmpty()) {
            // Eine Abfrage für alle Serien: die zuletzt gesehenen Folgen, neueste zuerst.
            val series = HashMap<String, Long>()
            runCatching {
                Api.get("Items", "userId" to Api.userId, "Recursive" to true, "IncludeItemTypes" to "Episode", "SortBy" to "DatePlayed", "SortOrder" to "Descending", "IsPlayed" to true, "Limit" to 200, "EnableUserData" to true, "EnableImages" to false, "EnableTotalRecordCount" to false)
                    .list("Items").forEach { val one = Item(it); if (one.seriesId !in series) series[one.seriesId] = time(one.user.text("LastPlayedDate")) }
            }
            follow.forEach { stamps[it.id] = series[it.seriesId] ?: 0L }
        }
        return (begun + follow).distinctBy { it.id }.sortedByDescending { stamps[it.id] ?: 0L }
    }
}
