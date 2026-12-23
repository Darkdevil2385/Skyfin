package io.github.darkdevil2385.skyfin.tv

import android.app.AlertDialog
import android.view.View
import android.widget.FrameLayout
import androidx.leanback.widget.OnChildViewHolderSelectedListener
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.Languages
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.util.concurrent.Future

/** Seite eines Films, einer Serie, einer Folge, einer Sammlung oder eines Kinostarts. */
class DetailPage(tv: TvActivity, private var item: Item) : Page(tv) {
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val choice = object : Choice by tv {
        override fun open(item: Item, row: Row?) {
            if (item.type == "Chapter") return tv.play(this@DetailPage.item, source = source, audio = audio, subtitle = subtitle, from = item.json.optLong("StartPositionTicks"))
            tv.open(item, row)
        }
    }
    private val list = RowList(tv, choice, 8.dp, 0, 26.dp)
    private val look = Look.now

    private val head = column(tv)
    private val series = label(tv, 15f, look.bright, true)
    private val name = label(tv, 34f, look.text, true, 2)
    private val logo = Logo(tv, name)
    private val facts = Facts(tv)
    private val genres = label(tv, 13.5f, look.soft)
    private val saying = label(tv, 14f, look.text).apply { setTypeface(typeface, android.graphics.Typeface.ITALIC) }
    private val overview = label(tv, 14f, look.text, lines = 3).apply { setLineSpacing(4f.dp, 1f) }
    private val people = label(tv, 13f, look.text, lines = 4).apply { setLineSpacing(4.5f.dp, 1f) }
    private val buttons = row(tv)
    private val tracks = row(tv)
    private val play = Pill(tv, R.drawable.i_play, tr("Abspielen", "Play"), true) { start(false) }
    private val again = Pill(tv, R.drawable.i_replay, "", hint = tr("Von Anfang an", "From the beginning")) { start(true) }
    private val liked = Pill(tv, R.drawable.i_add, tr("Merken", "My list")) { tv.mark(item, true) { paint() } }
    private val seen = Pill(tv, R.drawable.i_check, "", hint = tr("Als gesehen markieren", "Mark as watched")) { tv.mark(item, false) { paint() } }
    private val parent = Pill(tv, R.drawable.i_tv, tr("Zur Serie", "Go to series")) {
        tv.open(Item(JSONObject().put("Id", item.seriesId).put("Type", "Series").put("Name", item.title)), null)
    }
    private val trailer = Pill(tv, R.drawable.i_trailer, "Trailer") { tv.trailer(item) }
    private val shuffle = Pill(tv, R.drawable.i_shuffle, "", hint = tr("Zufällige Folgen", "Shuffle episodes")) {
        val id = item.id
        tv.playList { Api.items("Items", "ParentId" to id, "IncludeItemTypes" to "Episode", "Recursive" to true, "SortBy" to "Random", "Limit" to Kids.more(200)) }
    }
    private val room = Pill(tv, R.drawable.i_group, "", hint = tr("Gemeinsam schauen", "Watch together")) {
        tv.confirm(tr("Einen Raum öffnen, um „${item.title}“ mit Freunden gemeinsam zu schauen?", "Open a room to watch “${item.title}” together with friends?"), tr("Raum öffnen", "Open room")) { tv.room(item) }
    }
    private val remind = Pill(tv, R.drawable.i_bell, "") { toggleReminder() }
    private val airing = label(tv, 14f, look.bright, true)
    private val more = Pill(tv, R.drawable.i_more, "", hint = tr("Mehr", "More")) { tv.menu(item, true) }

    /** Film und Folge: Mitwirkende und Technik. Serie: Reiter mit Staffeln und Folgen. */
    private val split by lazy { Split(tv, choice) }
    private val panel by lazy { SeriesPanel(tv, choice).apply { layoutParams = FrameLayout.LayoutParams(MATCH, tv.resources.displayMetrics.heightPixels - 26.dp) } }
    private var infos = listOf<View>()
    private var loaded = false
    private var next: Item? = null
    private var source: String? = null
    private var audio: Int? = null
    private var subtitle: Int? = null
    private var rest = listOf<Row>()
    private var run = 0
    private var stale = false
    private var visible = false
    private val streams = row(tv)

    init {
        frame.put(list, left = 0, right = 0)
        head.setPadding(8.dp, 38.dp, 40.dp, 14.dp)
        head.clipChildren = false
        head.clipToPadding = false
        head.put(series)
        head.put(logo, (320 * look.logo).toInt().dp, (84 * look.logo).toInt().dp, top = 6.dp)
        head.put(name, 620.dp, top = 6.dp)
        head.put(facts, MATCH, top = 12.dp)
        head.put(airing, 600.dp, top = 10.dp)
        head.put(streams, WRAP, top = 10.dp)
        streams.visibility = View.GONE
        head.put(genres, 600.dp, top = 10.dp)
        head.put(saying, 600.dp, top = 8.dp)
        head.put(overview, 600.dp, top = 10.dp)
        head.put(people, 600.dp, top = 10.dp)
        head.put(buttons, MATCH, 44.dp, top = 11.dp)
        head.put(tracks, MATCH, 44.dp)
        listOf(buttons, tracks).forEach { it.clipChildren = false }
        listOf(play, remind, trailer, liked, again, shuffle, seen, room, more, parent).forEach(buttons::addView)
        airing.visibility = View.GONE
        if (item.cinema != null) background(Reminders::load) { paint() }
        if (item.type in setOf("Movie", "Episode", "Series", "Video", "MusicVideo")) {
            // So beginnt der untere Teil immer an derselben Stelle, auch bei kurzen Texten.
            head.minimumHeight = tv.resources.displayMetrics.heightPixels * (if (item.type == "Series") 63 else 68) / 100
            head.gravity = android.view.Gravity.TOP
            list.shaded = true
        }
        list.addOnChildViewHolderSelectedListener(object : OnChildViewHolderSelectedListener() {
            override fun onChildViewHolderSelected(parent: RecyclerView, child: RecyclerView.ViewHolder?, position: Int, part: Int) {
                if (visible) tv.stage.dim(position > 0)
            }
        })
        paint()
        list.fill(listOf(head))
        list.post { tv.claim(this) }
        load()
    }

    override fun focus() = play.requestFocus() || buttons.requestFocus() || list.requestFocus()

    override fun shown() {
        visible = true
        tv.stage.show(item, true)
        tv.stage.dim(list.selectedPosition > 0)
        if (stale) refresh()
    }

    override fun hidden() {
        visible = false
        tv.stage.dim(false)
    }

    override fun refresh() {
        stale = !visible
        if (visible) load()
    }

    /** Aus der Liste kommend ist das Wichtigste schon bekannt und steht sofort da; der Rest kommt nach. */
    private fun paint() {
        val json = item.json
        if (item.episode) {
            fun part(key: String, name: String) = if (json.isNull(key)) "" else "$name ${json.optInt(key)}"
            series.text = listOf(item.title, part("ParentIndexNumber", tr("Staffel", "Season")), part("IndexNumber", tr("Folge", "Episode"))).filter(String::isNotEmpty).joinToString("  ·  ")
            logo.visibility = View.GONE
            name.visibility = View.VISIBLE
            name.text = item.name
        } else logo.set(item)
        series.visibility = if (item.episode) View.VISIBLE else View.GONE
        facts.set(item, true)
        fun fill(view: android.widget.TextView, text: CharSequence) {
            view.text = text
            view.visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
        }
        fill(genres, if (item.type == "Series") "" else json.names("Genres").take(5).joinToString(", "))
        fill(saying, json.names("Taglines").firstOrNull().orEmpty())
        fill(overview, json.text("Overview"))
        val cast = json.list("People")
        fun named(type: String, count: Int = 3) = cast.filter { it.text("Type") == type }.take(count).joinToString(", ") { it.text("Name") }
        fill(people, pairs(listOf(
            tr("Idee", "Creator") to (if (item.type == "Series") named("Creator") else ""),
            tr("Regie", "Director") to (if (item.type == "Series") "" else named("Director")),
            tr("Drehbuch", "Writer") to (if (item.type == "Series") "" else named("Writer")),
            (if (item.episode) tr("Gaststars", "Guest stars") else tr("Darsteller", "Cast")) to named(if (item.episode) "GuestStar" else "Actor"),
            (if (item.type == "Series") tr("Sender", "Network") else "Studio") to (if (item.episode) "" else json.list("Studios").take(3).joinToString(", ") { it.text("Name") }),
        )))
        item.cinema?.let { one -> if (one.text("originalTitle").let { it.isNotEmpty() && it != one.text("title") }) fill(people, pairs(listOf(tr("Originaltitel", "Original title") to one.text("originalTitle")))) }
        item.airing?.let { airing.text = Upcoming.sentence(it); airing.visibility = View.VISIBLE }
        val cinema = item.cinema != null
        trailer.visibility = if (tv.hasTrailer(item)) View.VISIBLE else View.GONE
        shuffle.visibility = if (item.type == "Series") View.VISIBLE else View.GONE
        room.visibility = if (Config.flag("groupRooms") && (item.type == "Movie" || item.episode)) View.VISIBLE else View.GONE
        remind.visibility = if (cinema) View.VISIBLE else View.GONE
        // Was noch nicht da ist, lässt sich nicht abspielen: Hier ist das Erinnern der erste Knopf.
        play.visibility = if (cinema) View.GONE else View.VISIBLE
        if (cinema) Reminders.has(item.cinema!!).let { on -> remind.set(if (on) R.drawable.i_check else R.drawable.i_bell, if (on) tr("Erinnerung an", "Reminder on") else tr("Erinnern, wenn da", "Remind me when available")) }
        val begun = item.position > 0
        val target = next
        when {
            item.type == "Series" && target != null -> play.set(R.drawable.i_play, if (target.position > 0) tr("${target.number} fortsetzen", "Resume ${target.number}") else tr("${target.number} abspielen", "Play ${target.number}"))
            begun -> play.set(R.drawable.i_play, tr("Fortsetzen", "Resume"), tr("Fortsetzen", "Resume") + ", " + tr("noch ${duration(item.ticks - item.position)}", "${duration(item.ticks - item.position)} left"))
            else -> play.set(R.drawable.i_play, tr("Abspielen", "Play"))
        }
        again.visibility = if (begun && item.playable) View.VISIBLE else View.GONE
        liked.visibility = if (cinema) View.GONE else View.VISIBLE
        seen.visibility = liked.visibility
        parent.visibility = if (item.episode && item.seriesId.isNotEmpty()) View.VISIBLE else View.GONE
        liked.set(if (item.favorite) R.drawable.i_check else R.drawable.i_add, if (item.favorite) tr("Gemerkt", "On my list") else tr("Merken", "My list"))
        liked.mark(item.favorite)
        seen.mark(item.played)
        more.visibility = liked.visibility
        seen.set(R.drawable.i_check, "", if (item.played) tr("Als ungesehen markieren", "Mark as unwatched") else tr("Als gesehen markieren", "Mark as watched"))
        paintTracks()
    }

    private fun toggleReminder() {
        val movie = item.cinema ?: return
        background({ Reminders.toggle(movie) }) { answer ->
            paint()
            tv.toast(when (answer.getOrNull()) {
                true -> tr("Sobald „${item.title}“ in deiner Bibliothek ist, steht der Titel ganz oben auf der Startseite.", "As soon as “${item.title}” is in your library, it appears at the top of the home screen.")
                false -> tr("Erinnerung entfernt.", "Reminder removed.")
                else -> tr("Das hat nicht geklappt.", "That did not work.")
            })
        }
    }

    private fun start(fromStart: Boolean) {
        if (item.cinema != null) return tv.onBackPressed()
        if (item.type == "Series") next?.let { return tv.play(it) }
        tv.play(item, fromStart, source, audio, subtitle)
    }

    /* ---------------------------------------------------------------- Fassung, Ton, Untertitel */

    private fun paintTracks() {
        val had = tracks.focusedChild?.let { tracks.indexOfChild(it) }
        tracks.removeAllViews()
        val sources = item.json.list("MediaSources")
        val file = sources.firstOrNull { it.text("Id") == source } ?: sources.firstOrNull()
        tracks.visibility = if (file == null) View.GONE else View.VISIBLE
        if (file == null) return
        val streams = file.list("MediaStreams")
        val sounds = streams.filter { it.text("Type") == "Audio" }
        val texts = streams.filter { it.text("Type") == "Subtitle" }
        if (sources.size > 1) {
            tracks.addView(Pill(tv, R.drawable.i_movie, file.text("Name"), drop = true) {
                ask(tr("Fassung", "Version"), sources.map { it.text("Name") }, sources.indexOf(file)) { at ->
                    source = sources[at].text("Id")
                    audio = null
                    subtitle = null
                    lower()
                }
            })
        }
        if (sounds.isNotEmpty()) {
            val usual = sounds.firstOrNull { Languages.same(it.text("Language"), tv.me.text("audio")) } ?: sounds.firstOrNull { it.optInt("Index") == file.optInt("DefaultAudioStreamIndex", -1) } ?: sounds[0]
            val now = sounds.firstOrNull { it.optInt("Index") == audio } ?: usual
            tracks.addView(Pill(tv, R.drawable.i_sound, Tech.name(now), drop = true) {
                ask(tr("Ton", "Audio"), sounds.map { listOf(Tech.spoken(it), it.text("DisplayTitle")).filter(String::isNotEmpty).distinct().joinToString(" – ") }, sounds.indexOf(now)) { at ->
                    source = file.text("Id")
                    audio = sounds[at].optInt("Index")
                }
            })
        }
        if (texts.isNotEmpty()) {
            val at = subtitle ?: file.optInt("DefaultSubtitleStreamIndex", -1)
            val now = texts.firstOrNull { it.optInt("Index") == at }
            val off = tr("Aus", "Off")
            tracks.addView(Pill(tv, R.drawable.i_subtitle, now?.let(Tech::name) ?: off, drop = true) {
                ask(tr("Untertitel", "Subtitles"), listOf(off) + texts.map { listOf(Tech.spoken(it), it.text("DisplayTitle")).filter(String::isNotEmpty).distinct().joinToString(" – ") }, texts.indexOf(now) + 1) { chosen ->
                    source = file.text("Id")
                    subtitle = if (chosen == 0) -1 else texts[chosen - 1].optInt("Index")
                }
            })
        }
        if (had != null) tracks.getChildAt(had.coerceAtMost(tracks.childCount - 1))?.requestFocus()
    }

    private fun ask(title: String, names: List<String>, now: Int, done: (Int) -> Unit) {
        AlertDialog.Builder(tv).setTitle(title).setSingleChoiceItems(names.toTypedArray(), now) { dialog, at ->
            dialog.dismiss()
            done(at)
            paintTracks()
        }.show()
    }

    /* ---------------------------------------------------------------- Laden */

    private fun load() {
        if (item.cinema != null) return
        val mine = ++run
        val id = item.id
        val user = "userId" to Api.userId
        background({
            val found = helpers.submit<Item> { Api.item(id) }
            val follow: Future<Item?>? = if (item.type != "Series") null else helpers.submit<Item?> { Kids.filter(Api.get("Shows/NextUp", user, "seriesId" to id, "limit" to 1).list("Items").map(::Item)).firstOrNull() }
            val parts = if (item.type != "Series") emptyList() else Api.page("Shows/$id/Seasons").list("Items").map(::Item)
            Triple(found.get(), follow?.let { runCatching { it.get() }.getOrNull() }, parts)
        }) { answer ->
            if (mine != run) return@background
            val (full, follow, parts) = answer.getOrElse { return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding.")) }
            if (Kids.filter(listOf(full)).isEmpty()) {
                tv.toast(tr("Nicht in der Kinderansicht.", "Not available in the kids view."))
                return@background tv.onBackPressed()
            }
            val same = full.backdrop(1280, 720) == item.backdrop(1280, 720)
            item = full
            next = follow
            loaded = true
            if (parts.isNotEmpty()) full.json.put("ChildCount", parts.size)
            paint()
            if (visible && !same) tv.stage.show(item, true)
            if (item.type == "Series") panel.fill(full, parts, follow) else infos = Infos.build(tv, full)
            rest = listOfNotNull(chapters())
            lower()
            fill()
            tv.claim(this)
            Clock.note("Titel vollständig")
            more(mine)
        }
    }

    private var parted = false

    /** „Läuft auch bei …“: Streaming-Dienste, bei denen der Titel im Abo oder kostenlos zu sehen ist (JustWatch über TMDb). */
    private fun services(now: Item): List<JSONObject> {
        val number = Movies.number(now.json, "Tmdb")
        if (!Config.flag("streamingHint") || Config.now.text("streamsPlace") == "Off" || number.isEmpty() || now.type !in setOf("Movie", "Series")) return emptyList()
        return Api.array("Skyfin/providers", "tmdbId" to number, "type" to if (now.type == "Series") "tv" else "movie").objects()
    }

    private fun paintServices(list: List<JSONObject>) {
        streams.removeAllViews()
        streams.visibility = if (list.isEmpty()) View.GONE else View.VISIBLE
        if (list.isEmpty()) return
        streams.put(label(tv, 13f, look.text).apply { text = tr("Läuft auch bei", "Also streaming on") })
        Services.into(streams, list.take(if (Services.bare) 8 else 4), 8.dp)
    }

    /** Mitwirkende und Technik der gewählten Fassung. */
    private fun lower() {
        if (item.type !in setOf("Movie", "Episode", "Video", "MusicVideo")) return
        val all = item.json.list("People")
        val guests = all.filter { it.text("Type") == "GuestStar" }
        val shown = if (item.episode) guests + all.filter { it.text("Type") != "GuestStar" && it.text("Type") != "Actor" } else all.filter { it.text("Type") != "GuestStar" }
        val sources = item.json.list("MediaSources")
        parted = split.set(if (guests.isNotEmpty() && item.episode) tr("Gaststars & Crew", "Guest stars & crew") else tr("Darsteller & Crew", "Cast & crew"), SeriesPanel.people(shown), sources.firstOrNull { it.text("Id") == source } ?: sources.firstOrNull())
    }

    private fun chapters(): Row? {
        val all = item.json.list("Chapters")
        if (!item.playable || all.size < 2 || all.none { it.text("ImageTag").isNotEmpty() }) return null
        return Row("kapitel", tr("Kapitel", "Chapters"), all.mapIndexed { at, one ->
            val start = one.optLong("StartPositionTicks")
            val seconds = start / 10_000_000
            val tag = one.text("ImageTag")
            Item(JSONObject().put("Id", "${item.id}-k$at").put("Type", "Chapter").put("Name", one.text("Name")).put("StartPositionTicks", start)
                .put("skyfinLine", if (seconds >= 3600) "%d:%02d:%02d".format(seconds / 3600, seconds / 60 % 60, seconds % 60) else "%d:%02d".format(seconds / 60, seconds % 60))
                .put("skyfinPicture", if (tag.isEmpty()) "" else Api.url("Items/${item.id}/Images/Chapter/$at", "tag" to tag, "fillWidth" to look.wideWidth, "quality" to 85, "format" to "Webp")))
        }, Kind.EPISODE)
    }

    /** Alle Teile derselben Filmreihe, die es hier gibt („Collections“ in skyfin.js). */
    private fun reel(movie: Item): Row? {
        val number = Movies.number(movie.json, "Tmdb")
        if (!Config.flag("movieCollections") || number.isEmpty()) return null
        val answer = Api.get("Skyfin/collection", "tmdbId" to number, "lang" to Texts.language)
        val parts = answer.list("parts").map { it.text("id") }
        if (parts.size < 2) return null
        val own = Movies.list().associateBy({ Movies.number(it, "Tmdb") }, { it.text("Id") })
        val items = Api.byIds(parts.mapNotNull { own[it] })
        if (items.size < 2) return null
        val seen = items.count { it.played }
        return Row("reihe", answer.text("name").ifEmpty { tr("Filmreihe", "Movie series") } + tr("  ·  $seen von ${items.size} gesehen", "  ·  $seen of ${items.size} watched"), items, Kind.POSTER)
    }

    private fun remakes(movie: Item): Row? {
        if (!Config.flag("groupRemakes", true)) return null
        val name = movie.name.trim().lowercase()
        val ids = Movies.list().filter { it.text("Name").trim().lowercase() == name && it.text("Id") != movie.id }.map { it.text("Id") }
        return if (ids.isEmpty()) null else Row("neu", tr("Weitere Verfilmungen", "Other adaptations"), Api.byIds(ids), Kind.POSTER)
    }

    /** Was eigene Abfragen braucht, kommt nach. Reihenfolge wie in der Weboberfläche. */
    private fun more(mine: Int) {
        val now = item
        val type = now.type
        background({ services(now) }) { answer ->
            if (mine != run) return@background
            val found = answer.getOrDefault(emptyList())
            if (Config.now.text("streamsPlace") != "Details") return@background paintServices(found)
            if (found.isEmpty()) return@background
            now.json.put(Services.KEY, org.json.JSONArray(found))
            if (type == "Series") panel.refreshDetails() else {
                infos = Infos.build(tv, now)
                fill()
            }
        }
        background({
            val found = Api.all(listOf<() -> Row?>(
                { if (type == "Movie") reel(now) else null },
                { if (type == "Movie") remakes(now) else null },
                { if (type == "BoxSet") Row("teile", tr("In dieser Sammlung", "In this collection"), Api.items("Items", "ParentId" to now.id, "SortBy" to "PremiereDate,SortName"), Kind.POSTER) else null },
                { if (type == "Episode") others(now) else null },
                { if (type == "BoxSet" || type == "Episode") null else extras(now) },
                { if (type == "Movie" || type == "Series") Row("wie", if (type == "Movie") tr("Das könnte dir auch gefallen", "You might also like") else tr("Ähnliches", "More like this"), Api.items("Items/${now.id}/Similar", "Limit" to Kids.more(16)).take(16), Kind.POSTER) else null },
                { airing(now); null },
            )).map { row -> row?.takeIf { it.items.isNotEmpty() } }
            found
        }) { answer ->
            if (mine != run) return@background
            val found = answer.getOrNull() ?: return@background
            if (type == "Series") panel.similar(listOfNotNull(found[5], found[4])) else rest = listOfNotNull(found[0], found[1], found[2], found[3], found[5], found[4]) + listOfNotNull(chapters())
            item.airing?.let { airing.text = Upcoming.sentence(it); airing.visibility = View.VISIBLE }
            fill()
        }
    }

    /** Die übrigen Folgen der Staffel, bei der gezeigten beginnend. */
    private fun others(now: Item): Row? {
        val season = now.json.text("SeasonId")
        if (now.seriesId.isEmpty() || season.isEmpty()) return null
        val all = Api.items("Shows/${now.seriesId}/Episodes", "SeasonId" to season, "isMissing" to false)
        if (all.size < 2) return null
        return Row("weitere", listOf(tr("Weitere Folgen", "More episodes"), now.json.text("SeasonName")).filter(String::isNotEmpty).joinToString(" · "), all, Kind.EPISODE).apply { selected = all.indexOfFirst { it.id == now.id }.coerceAtLeast(0) }
    }

    private fun extras(now: Item): Row {
        val text = Api.request("GET", Api.url("Items/${now.id}/SpecialFeatures", "userId" to Api.userId))
        return Row("extras", "Extras", (if (text.startsWith("[")) org.json.JSONArray(text).objects() else JSONObject(text).list("Items")).map(::Item), Kind.EPISODE, play = true)
    }

    private fun airing(now: Item) {
        val number = Movies.number(now.json, "Tmdb")
        if (now.type != "Series" || now.json.text("Status") != "Continuing" || number.isEmpty() || !Config.flag("tmdbTrailers")) return
        Upcoming.load(listOf(number))
        Upcoming.next(number)?.let { now.json.put("skyfinNext", it) }
    }

    private fun fill() {
        val list = ArrayList<Any>()
        list.add(head)
        if (item.type == "Series" && loaded) list.add(panel)
        if (parted) list.add(split)
        list.addAll(rest)
        list.addAll(infos)
        this.list.fill(list)
    }
}
