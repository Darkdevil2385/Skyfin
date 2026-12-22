package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.Dialog
import android.graphics.Color
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.text.DateFormatSymbols
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date

/** Bild, das sich selbst nachlädt. */
@SuppressLint("ViewConstructor", "AppCompatCustomView")
class Photo(context: android.content.Context) : ImageView(context), Frame {
    @Volatile
    override var wanted: String? = null
    override fun show(picture: Picture?) = setImageBitmap(picture?.bitmap)
}

/* ---------------------------------------------------------------- Was schau ich heute? */

/** Würfelt einen Titel aus, der zu den gewählten Grenzen passt. Was schon gezeigt wurde, kommt erst wieder, wenn alles durch ist. */
class PickPage(tv: TvActivity) : Page(tv) {
    override val tab = "random"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val bar = row(tv)
    private val body = column(tv)
    private val eyebrow = label(tv, 13f, look.bright, true)
    private val name = label(tv, 34f, look.text, true, 2)
    private val logo = Logo(tv, name)
    private val facts = Facts(tv)
    private val genres = label(tv, 13.5f, look.soft)
    private val about = label(tv, 14.5f, look.text, lines = 5).apply { setLineSpacing(4f.dp, 1f) }
    private val play = Pill(tv, R.drawable.i_play, tr("Abspielen", "Play"), true) { item?.let { tv.play(it) } }
    private val more = Pill(tv, R.drawable.i_info, tr("Mehr Infos", "More info")) { item?.let { tv.open(it, null) } }
    private val trailer = Pill(tv, R.drawable.i_trailer, "Trailer") { item?.let { tv.trailer(it) } }
    private val again = Pill(tv, R.drawable.i_dice, tr("Nochmal würfeln", "Roll again")) { next() }
    private val empty = label(tv, 17f, look.soft, lines = 3)
    private val spinner = ProgressBar(tv)
    private val wish = Shelf.read("auswahl") ?: JSONObject().put("unseen", true)
    private var names = listOf<Pair<String, String>>()
    private var pool = emptyList<Item>()
    private val seen = HashSet<String>()
    private var item: Item? = null
    private var run = 0

    init {
        bar.clipChildren = false
        body.clipChildren = false
        frame.put(label(tv, 24f, look.text, true).apply { text = tr("Was schau ich heute?", "What to watch?") }, WRAP, WRAP, left = 8.dp, top = 40.dp)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 82.dp)
        body.put(eyebrow)
        body.put(logo, (320 * look.logo).toInt().dp, (84 * look.logo).toInt().dp, top = 8.dp)
        body.put(name, 640.dp, top = 8.dp)
        body.put(facts, MATCH, top = 12.dp)
        body.put(genres, 600.dp, top = 10.dp)
        body.put(about, 600.dp, top = 10.dp)
        val buttons = body.put(row(tv), MATCH, 46.dp, top = 18.dp)
        buttons.clipChildren = false
        listOf(play, more, trailer, again).forEach { buttons.addView(it) }
        frame.put(body, MATCH, WRAP, left = 8.dp, top = 156.dp)
        frame.put(empty, 560.dp, WRAP, left = 8.dp, top = 170.dp)
        frame.put(spinner, 44.dp, 44.dp, Gravity.CENTER)
        body.visibility = View.INVISIBLE
        paint()
        fetch()
        background({ Facets.load("Genres", null, "Movie,Series").map { it.id to it.name } }) { answer -> names = answer.getOrDefault(emptyList()); paint() }
    }

    override fun focus() = if (body.isShown) again.requestFocus() else bar.requestFocus()
    override fun shown() = tv.stage.show(item, true)

    private fun filters() = listOf(
        Triple("kind", tr("Art", "Type"), listOf("" to tr("Filme und Serien", "Movies and shows"), "Movie" to tr("Filme", "Movies"), "Series" to tr("Serien", "Shows"))),
        Triple("genre", "Genre", listOf("" to tr("Alle Genres", "All genres")) + names),
        Triple("length", tr("Länge", "Length"), listOf("" to tr("Beliebig lang", "Any length"), "90" to tr("Bis 1½ Stunden", "Up to 1½ hours"), "120" to tr("Bis 2 Stunden", "Up to 2 hours"), "long" to tr("Über 2 Stunden", "Over 2 hours"))),
        Triple("fsk", tr("Alter", "Age"), listOf("" to tr("Jede Freigabe", "Any rating")) + listOf("0", "6", "12", "16").map { it to tr("Bis FSK $it", "Up to age $it") }),
        Triple("rating", tr("Bewertung", "Rating"), listOf("" to tr("Jede Bewertung", "Any score")) + listOf("6", "7", "8").map { it to tr("Ab $it Sterne", "$it stars and up") }),
        Triple("unseen", tr("Gesehen", "Watched"), listOf("true" to tr("Nur Ungesehenes", "Unwatched only"), "" to tr("Auch Gesehenes", "Include watched"))),
    )

    private fun value(key: String) = if (key == "unseen") (if (wish.optBoolean("unseen", true)) "true" else "") else wish.text(key)

    private fun paint() {
        val had = bar.focusedChild?.let { bar.indexOfChild(it) }
        bar.removeAllViews()
        filters().forEach { (key, title, choices) ->
            val at = choices.indexOfFirst { it.first == value(key) }
            bar.addView(Pill(tv, if (at > 0 && key != "unseen") R.drawable.i_check else 0, (choices.getOrNull(at) ?: choices[0]).second) {
                tv.choose(title, choices.map { it.second }, maxOf(at, 0)) { chosen ->
                    if (key == "unseen") wish.put(key, choices[chosen].first.isNotEmpty()) else wish.put(key, choices[chosen].first)
                    val copy = JSONObject(wish.toString())
                    work.execute { Shelf.write("auswahl", copy) }
                    paint()
                    fetch()
                }
            })
        }
        if (had != null) bar.getChildAt(had)?.requestFocus()
    }

    private fun fetch() {
        val mine = ++run
        spinner.visibility = View.VISIBLE
        empty.text = ""
        val (kind, genre, length) = listOf("kind", "genre", "length").map(::value)
        val age = value("fsk").toIntOrNull()
        background({
            Api.items(
                "Items", "IncludeItemTypes" to kind.ifEmpty { "Movie,Series" }, "Recursive" to true, "SortBy" to "Random", "Limit" to Kids.more(120),
                "GenreIds" to genre.ifEmpty { null }, "IsPlayed" to if (value("unseen").isEmpty()) null else false, "MinCommunityRating" to value("rating").ifEmpty { null },
            ).filter { one ->
                val minutes = one.ticks / 6e8
                val fits = length.isEmpty() || one.type != "Movie" || minutes > 0 && (length == "90" && minutes <= 95 || length == "120" && minutes <= 125 || length == "long" && minutes >= 120)
                fits && (age == null || Kids.age(one.rating).let { it != null && it <= age })
            }
        }) { answer ->
            if (mine != run) return@background
            spinner.visibility = View.GONE
            pool = answer.getOrElse { return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding.")) }
            next()
        }
    }

    private fun next() {
        if (pool.isNotEmpty() && pool.all { it.id in seen }) seen.clear()
        val found = pool.firstOrNull { it.id !in seen }
        item = found
        body.visibility = if (found == null) View.INVISIBLE else View.VISIBLE
        empty.text = if (found == null) tr("Dazu passt gerade nichts. Lockere einen der Filter.", "Nothing matches. Try relaxing a filter.") else ""
        tv.stage.show(found, true)
        if (found == null) {
            bar.getChildAt(0)?.requestFocus()
            return
        }
        seen.add(found.id)
        eyebrow.text = tr("Wie wäre es mit …", "How about …")
        logo.set(found)
        facts.set(found, true)
        genres.text = found.json.names("Genres").take(4).joinToString(", ")
        about.text = found.json.text("Overview")
        trailer.visibility = if (tv.hasTrailer(found)) View.VISIBLE else View.GONE
        pool.firstOrNull { it.id !in seen }?.let { Images.prepare(it.backdrop(1280, 720), Stage.SHAPE) }
        tv.claim(this)
    }
}

/* ---------------------------------------------------------------- Filmwünsche */

class WishPage(tv: TvActivity, start: String = "") : Page(tv) {
    override val tab = "wishes"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val keyboard = Keyboard(tv) { later() }
    private val list = column(tv)
    private val scroll = ScrollView(tv)
    private val hint = label(tv, 16f, look.soft, lines = 3)
    private val spinner = ProgressBar(tv)
    private var data: JSONObject? = null
    private var run = 0
    private val ask = Runnable { search() }

    init {
        frame.put(label(tv, 24f, look.text, true).apply { text = tr("Filmwünsche", "Requests") }, WRAP, WRAP, left = 8.dp, top = 40.dp)
        keyboard.hint = tr("Film oder Serie suchen", "Search a movie or show")
        frame.put(keyboard, WRAP, WRAP, left = 8.dp, top = 84.dp)
        list.setPadding(4.dp, 8.dp, 28.dp, 40.dp)
        scroll.addView(list)
        scroll.isFocusable = false
        scroll.isVerticalScrollBarEnabled = false
        frame.put(scroll, left = 312.dp, top = 76.dp)
        frame.put(hint, 460.dp, WRAP, left = 326.dp, top = 98.dp)
        frame.put(spinner, 36.dp, 36.dp, left = 326.dp, top = 92.dp)
        background({ Api.get("Skyfin/wishes") }) { answer ->
            spinner.visibility = View.GONE
            data = answer.getOrElse { return@background say(tr("Die Wünsche lassen sich gerade nicht laden.", "Requests cannot be loaded right now.")) }
            tv.wishes = data
            if (start.isEmpty()) show() else keyboard.set(start)
            if ((data?.optInt("news") ?: 0) > 0) work.execute { runCatching { Api.post("Skyfin/wishes/seen") }; main.post { tv.wishes?.put("news", 0); tv.menuChanged() } }
        }
    }

    override fun focus() = keyboard.focus()
    override fun shown() = tv.stage.show(null, false)
    override fun key(event: KeyEvent) = keyboard.key(event)
    override fun back() = list.hasFocus() && keyboard.focus()

    private fun say(text: String) {
        list.removeAllViews()
        hint.text = text
        hint.visibility = View.VISIBLE
    }

    private fun state(status: String) = when (status) {
        "coming" -> tr("Kommt", "Coming")
        "rejected" -> tr("Abgelehnt", "Declined")
        "there" -> tr("Ist da", "Available")
        else -> tr("Offen", "Open")
    }

    /** Plakat, Titel, Zustand und Knöpfe. Ohne Knöpfe ist die Zeile selbst wählbar, sonst käme man nicht an ihr vorbei. */
    private fun entry(title: JSONObject, sub: String, status: String?, news: Boolean, actions: List<Pill>) {
        val line = row(tv)
        line.setPadding(10.dp, 8.dp, 10.dp, 8.dp)
        line.background = if (actions.isEmpty()) buttonFrame() else box(fade(look.text, if (news) 0.14f else 0.06f), 10f.dp, if (news) look.accent else 0)
        line.isFocusable = actions.isEmpty()
        line.clipChildren = false
        val poster = Photo(tv).apply { background = box(look.surface, 5f.dp); scaleType = ImageView.ScaleType.CENTER_CROP; outlineProvider = android.view.ViewOutlineProvider.BACKGROUND; clipToOutline = true }
        line.addView(poster, LinearLayout.LayoutParams(48.dp, 72.dp))
        Images.into(poster, title.text("poster").ifEmpty { null }?.let { Cinema.image(it, "w185") })
        val words = column(tv)
        val head = words.put(row(tv), MATCH)
        head.addView(label(tv, 15.5f, look.text, true).apply { text = title.text("title") }, LinearLayout.LayoutParams(0, WRAP, 1f))
        if (status != null) head.addView(chip(tv, state(status), when (status) { "there" -> 0xFF5BC46A.toInt(); "rejected" -> 0xFFFF8A8A.toInt(); "coming" -> look.bright; else -> look.soft }))
        words.put(label(tv, 12.5f, look.soft).apply { text = listOf(if (title.text("media") == "tv") tr("Serie", "Show") else tr("Film", "Movie"), title.text("year"), sub).filter { it.isNotEmpty() && it != "0" }.joinToString("  ·  ") }, MATCH, top = 3.dp)
        if (actions.isNotEmpty()) {
            val buttons = words.put(row(tv), MATCH, top = 8.dp)
            buttons.clipChildren = false
            actions.forEach { buttons.addView(it, LinearLayout.LayoutParams(WRAP, 32.dp).apply { marginEnd = 8.dp }) }
        }
        line.addView(words, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 14.dp })
        list.put(line, MATCH, top = 8.dp)
    }

    private fun act(task: () -> JSONObject, done: () -> Unit = { show() }) = background(task) { answer ->
        val next = answer.getOrNull()
        if (next == null) {
            val why = (answer.exceptionOrNull() as? Refused)?.answer?.text("reason")
            return@background tv.toast(when (why) {
                "there" -> tr("Den Titel gibt es schon auf dem Server.", "This title is already on the server.")
                "full" -> tr("Du hast schon 20 offene Wünsche.", "You already have 20 open requests.")
                "tmdb" -> tr("TMDb antwortet gerade nicht.", "TMDb is not responding right now.")
                else -> tr("Das hat nicht geklappt.", "That did not work.")
            })
        }
        data = next
        tv.wishes = next
        tv.menuChanged()
        done()
    }

    private fun watch(id: String) = Pill(tv, R.drawable.i_play, tr("Ansehen", "Watch"), true) { background({ Api.item(id) }) { answer -> answer.getOrNull()?.let { tv.open(it, null) } } }

    private fun show() {
        val all = data ?: return
        val admin = all.optBoolean("admin")
        val wishes = all.list("wishes")
        val at = list.focusedChild?.let { list.indexOfChild(it) }
        list.removeAllViews()
        hint.visibility = View.GONE
        if (wishes.isEmpty()) return say(tr("Noch keine Wünsche. Such links nach einem Film oder einer Serie.", "No requests yet. Search for a movie or show on the left.")).also { if (at != null) keyboard.focus() }
        listOf("open" to tr("Offen", "Open"), "coming" to tr("Kommt bald", "Coming soon"), "there" to tr("Inzwischen da", "Now available"), "rejected" to tr("Abgelehnt", "Declined")).forEach { (status, heading) ->
            val group = wishes.filter { it.text("status") == status }
            if (group.isEmpty()) return@forEach
            list.put(label(tv, 15f, look.bright, true).apply { text = heading }, top = if (list.childCount == 0) 4.dp else 20.dp)
            group.forEach { wish ->
                val path = "Skyfin/wishes/${wish.text("id")}"
                fun answer(next: String) = act({ Api.post(path, JSONObject().put("status", next)) })
                entry(wish, if (admin) tr("Wunsch von ", "Requested by ") + wish.names("names").joinToString(", ") else "", null, wish.optBoolean("news"), listOfNotNull(
                    wish.text("item").ifEmpty { null }?.let(::watch),
                    if (admin && status == "open") Pill(tv, R.drawable.i_check, tr("Kommt", "Coming"), true) { answer("coming") } else null,
                    if (admin && status == "open") Pill(tv, R.drawable.i_close, tr("Ablehnen", "Decline")) { answer("rejected") } else null,
                    if (admin && (status == "coming" || status == "rejected")) Pill(tv, R.drawable.i_replay, tr("Wieder offen", "Reopen")) { answer("open") } else null,
                    Pill(tv, R.drawable.i_delete, if (admin) tr("Löschen", "Delete") else if (status == "open") tr("Zurücknehmen", "Withdraw") else tr("Entfernen", "Remove")) { act({ Api.delete(path + if (admin) "?all=true" else "") }) },
                ))
            }
        }
        if (at != null) (list.getChildAt(at.coerceAtMost(list.childCount - 1)) ?: keyboard).requestFocus()
    }

    private fun later() {
        run++
        frame.removeCallbacks(ask)
        if (keyboard.text.trim().length < 2) {
            spinner.visibility = View.GONE
            return show()
        }
        frame.postDelayed(ask, 450)
    }

    private fun search() {
        val mine = ++run
        val term = keyboard.text.trim()
        spinner.visibility = View.VISIBLE
        say("")
        background({ Api.array("Skyfin/wishes/search", "q" to term, "lang" to Texts.language).objects() }) { answer ->
            if (mine != run) return@background
            spinner.visibility = View.GONE
            val found = answer.getOrElse { problem -> return@background say(if ((problem as? Refused)?.status == 403) tr("Dieses Konto kann sich nichts wünschen.", "This account cannot make requests.") else tr("TMDb antwortet gerade nicht.", "TMDb is not responding right now.")) }
            if (found.isEmpty()) return@background say(tr("Nichts gefunden zu „$term“.", "Nothing found for “$term”."))
            offers(found)
        }
    }

    private fun offers(found: List<JSONObject>, focus: Int? = null) {
        list.removeAllViews()
        hint.visibility = View.GONE
        found.forEachIndexed { at, title ->
            val known = data?.list("wishes")?.firstOrNull { it.optBoolean("mine") && it.text("id") == title.text("id") }
            val (status, actions) = when {
                title.optBoolean("there") -> "there" to listOfNotNull(title.text("item").ifEmpty { null }?.let(::watch))
                known != null || title.optBoolean("mine") -> (known?.text("status") ?: "open") to emptyList()
                else -> null to listOf(Pill(tv, R.drawable.i_add, tr("Wünschen", "Request"), true) {
                    act({ Api.post("Skyfin/wishes", JSONObject().put("media", title.text("media")).put("tmdb", title.opt("tmdb")).put("lang", Texts.language)) }) {
                        tv.toast(tr("„${title.text("title")}“ gewünscht", "“${title.text("title")}” requested"))
                        offers(found, at)
                    }
                })
            }
            entry(title, "", status, false, actions)
        }
        if (focus != null) list.getChildAt(focus)?.requestFocus()
    }
}

/** Rahmen für wählbare Zeilen ohne Knöpfe. */
fun buttonFrame(): android.graphics.drawable.Drawable = android.graphics.drawable.StateListDrawable().apply {
    val look = Look.now
    addState(intArrayOf(android.R.attr.state_focused), box(fade(look.text, 0.14f), 10f.dp, Color.WHITE, 2.dp))
    addState(intArrayOf(), box(fade(look.text, 0.06f), 10f.dp))
}

/* ---------------------------------------------------------------- Dein Jahr */

class YearPage(tv: TvActivity) : Page(tv) {
    override val tab = "year"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val heading = label(tv, 24f, look.text, true).apply { text = tr("Dein Jahr", "Your year") }
    private val years = row(tv)
    private val body = column(tv)
    private val scroll = ScrollView(tv)
    private val spinner = ProgressBar(tv)
    private var all = emptyList<Pair<Calendar, Item>>()

    init {
        val bar = row(tv)
        bar.clipChildren = false
        years.clipChildren = false
        bar.addView(heading)
        bar.put(years, start = 24.dp)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        body.setPadding(8.dp, 8.dp, 36.dp, 40.dp)
        body.clipChildren = false
        body.clipToPadding = false
        scroll.clipToPadding = false
        scroll.isVerticalScrollBarEnabled = false
        // Auch ohne Plakate darunter muss man blättern können.
        scroll.isFocusable = true
        scroll.addView(body)
        frame.put(scroll, top = 84.dp)
        frame.put(spinner, 44.dp, 44.dp, Gravity.CENTER)
        background({
            Titles.apply(Kids.filter(Api.get(
                "Items", "userId" to Api.userId, "Recursive" to true, "IsPlayed" to true, "IncludeItemTypes" to "Movie,Episode", "Fields" to "Genres,SeriesPrimaryImageTag", "EnableUserData" to true,
                "EnableImageTypes" to "Primary", "ImageTypeLimit" to 1, "SortBy" to "DatePlayed", "SortOrder" to "Descending", "EnableTotalRecordCount" to false, "Limit" to 5000,
            ).list("Items").map(::Item))).mapNotNull { item ->
                val at = moment(item.user.text("LastPlayedDate"))
                if (at == 0L) null else Calendar.getInstance().apply { timeInMillis = at } to item
            }
        }) { answer ->
            spinner.visibility = View.GONE
            all = answer.getOrElse { return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding.")) }
            val found = all.map { it.first.get(Calendar.YEAR) }.distinct().sortedDescending().take(6)
            if (found.isEmpty()) body.put(label(tv, 16f, look.soft, lines = 3).apply { text = tr("Noch nichts gesehen. Schau etwas, dann füllt sich diese Seite.", "Nothing watched yet. Watch something and this page will fill up.") }, top = 20.dp)
            else show(found[0], found)
            tv.claim(this)
        }
    }

    override fun focus() = (years.childCount > 0 && years.requestFocus()) || scroll.requestFocus()
    override fun shown() = tv.stage.show(null, false)

    private fun show(year: Int, available: List<Int>) {
        heading.text = tr("Dein Jahr $year", "Your year $year")
        val had = years.hasFocus()
        years.removeAllViews()
        if (available.size > 1) available.forEachIndexed { at, one ->
            years.addView(Pill(tv, 0, "$one", one == year) { if (one != year) show(one, available) })
            if (had && one == year) years.getChildAt(at).requestFocus()
        }
        body.removeAllViews()
        scroll.scrollTo(0, 0)
        val list = all.filter { it.first.get(Calendar.YEAR) == year }
        val movies = list.filter { it.second.type == "Movie" }
        val episodes = list.filter { it.second.episode }
        val series = episodes.filter { it.second.seriesId.isNotEmpty() }.groupBy { it.second.seriesId }
        val number = NumberFormat.getIntegerInstance(Texts.locale)
        val tiles = body.put(row(tv), MATCH)
        fun tile(value: String, name: String, icon: Int) {
            val box = column(tv)
            box.background = box(fade(look.text, 0.07f), 12f.dp, fade(look.text, 0.1f))
            box.setPadding(16.dp, 14.dp, 16.dp, 14.dp)
            box.put(ImageView(tv).apply { setImageResource(icon); setColorFilter(look.bright) }, 22.dp, 22.dp)
            box.put(label(tv, 28f, look.text, true).apply { text = value }, top = 8.dp)
            box.put(label(tv, 13f, look.soft).apply { text = name }, top = 3.dp)
            tiles.addView(box, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginEnd = 12.dp })
        }
        tile(number.format(movies.size), if (movies.size == 1) tr("Film", "Movie") else tr("Filme", "Movies"), R.drawable.i_movie)
        tile(number.format(episodes.size), if (episodes.size == 1) tr("Folge", "Episode") else tr("Folgen", "Episodes"), R.drawable.i_tv)
        tile(number.format(series.size), if (series.size == 1) tr("Serie", "Show") else tr("Serien", "Shows"), R.drawable.i_list)
        tile(number.format(Math.round(list.sumOf { it.second.ticks } / 36e9)) + tr(" Std.", " h"), tr("mindestens geschaut", "watched at least"), R.drawable.i_clock)

        val symbols = DateFormatSymbols(Texts.locale)
        val months = IntArray(12).also { all -> list.forEach { all[it.first.get(Calendar.MONTH)]++ } }
        val days = IntArray(8).also { all -> list.forEach { all[it.first.get(Calendar.DAY_OF_WEEK)]++ } }
        val first = list.minByOrNull { it.first.timeInMillis }?.second
        val longest = movies.maxByOrNull { it.second.ticks }?.second
        body.put(label(tv, 15f, look.text, lines = 5).apply {
            setLineSpacing(6f.dp, 1f)
            text = pairs(listOf(
                tr("Aktivster Monat", "Busiest month") to symbols.months[months.indices.maxBy { months[it] }], tr("Lieblingstag", "Favorite day") to symbols.weekdays[days.indices.maxBy { days[it] }],
                tr("Erster Titel des Jahres", "First title of the year") to (first?.let { if (it.episode) "${it.title} – ${it.name}" else it.name }.orEmpty()),
                tr("Längster Film", "Longest movie") to (longest?.let { "${it.name} (${duration(it.ticks)})" }.orEmpty()),
            ))
        }, MATCH, top = 20.dp)

        fun title(text: String) = body.put(label(tv, 17f, look.text, true).apply { this.text = text }, top = 26.dp)
        val genres = list.flatMap { it.second.json.names("Genres") }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.take(6)
        if (genres.isNotEmpty()) {
            title(tr("Lieblingsgenres", "Favorite genres"))
            genres.forEach { (name, count) ->
                val line = body.put(row(tv), MATCH, top = 9.dp)
                line.put(label(tv, 14f).apply { text = name }, 150.dp)
                val share = count / genres[0].value.toFloat()
                val track = row(tv)
                track.background = box(fade(look.text, 0.1f), 5f.dp)
                track.addView(View(tv).apply { background = box(look.accent, 5f.dp) }, LinearLayout.LayoutParams(0, 10.dp, maxOf(0.06f, share)))
                track.addView(View(tv), LinearLayout.LayoutParams(0, 10.dp, 1 - maxOf(0.06f, share)))
                line.addView(track, LinearLayout.LayoutParams(0, WRAP, 1f))
                line.put(label(tv, 14f, look.soft).apply { text = number.format(count); gravity = Gravity.END }, 60.dp)
            }
        }
        fun posters(heading: String, items: List<Pair<Item, String>>) {
            if (items.isEmpty()) return
            title(heading)
            val line = body.put(row(tv), MATCH, top = 10.dp)
            line.clipChildren = false
            items.forEach { (item, sub) ->
                item.json.put("skyfinLine", sub)
                line.addView(CardView(tv, Kind.POSTER, 116.dp, 174.dp, false).apply { titled = true; bind(item); setOnClickListener { tv.open(item, null) } }, LinearLayout.LayoutParams(WRAP, WRAP).apply { marginEnd = 14.dp })
            }
        }
        posters(tr("Meistgeschaute Serien", "Most watched shows"), series.entries.sortedByDescending { it.value.size }.take(6).map { (id, parts) ->
            val one = parts[0].second
            val tag = one.json.text("SeriesPrimaryImageTag")
            Item(JSONObject().put("Id", id).put("Type", "Series").put("Name", one.title).put("ImageTags", JSONObject().also { if (tag.isNotEmpty()) it.put("Primary", tag) })) to "${parts.size} " + if (parts.size == 1) tr("Folge", "episode") else tr("Folgen", "episodes")
        })
        posters(tr("Zuletzt gesehene Filme", "Recently watched movies"), movies.sortedByDescending { it.first.timeInMillis }.take(6).map { (at, item) ->
            Item(JSONObject(item.json.toString()).also { it.remove("UserData") }) to SimpleDateFormat(tr("d. MMMM", "MMMM d"), Texts.locale).format(Date(at.timeInMillis))
        })
        title(tr("Über das Jahr", "Through the year"))
        val chart = body.put(row(tv), MATCH, 130.dp, top = 12.dp)
        chart.gravity = Gravity.BOTTOM
        months.forEachIndexed { at, count ->
            val one = column(tv)
            one.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            if (count > 0) one.put(label(tv, 11f, look.soft).apply { text = "$count" })
            one.put(View(tv).apply { background = box(if (count > 0) look.accent else fade(look.text, 0.1f), 4f.dp) }, 34.dp, maxOf(3, 84 * count / maxOf(1, months.max())).dp, top = 4.dp)
            one.put(label(tv, 12f, look.soft).apply { text = symbols.shortMonths[at].take(3) }, top = 6.dp)
            chart.addView(one, LinearLayout.LayoutParams(0, MATCH, 1f))
        }
        body.put(label(tv, 12.5f, look.soft, lines = 4).apply {
            setLineSpacing(3f.dp, 1f)
            text = tr("Grundlage ist, wann du einen Titel zuletzt gesehen hast. Mehrfach Gesehenes zählt einmal, im Jahr des letzten Ansehens – die Stunden sind deshalb ein Mindestwert.", "Based on when you last watched a title. Titles watched more than once count once, in the year you last watched them – so the hours are a minimum.")
        }, MATCH, top = 20.dp)
    }
}

/* ---------------------------------------------------------------- Fotos */

/** Ein Foto in voller Größe; links und rechts blättert durch denselben Ordner. */
class PhotoView(private val tv: TvActivity, private val item: Item) : Dialog(tv, android.R.style.Theme_Black_NoTitleBar_Fullscreen) {
    private val picture = Photo(tv).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
    private var all = listOf(item)
    private var at = 0

    init {
        setContentView(picture)
        turn(0)
        val parent = item.json.text("ParentId")
        if (parent.isNotEmpty()) background({ Api.items("Items", "ParentId" to parent, "IncludeItemTypes" to "Photo", "SortBy" to "SortName", "Limit" to 1000) }) { answer ->
            val found = answer.getOrNull().orEmpty()
            val here = found.indexOfFirst { it.id == item.id }
            if (here < 0) return@background
            all = found
            at = here
            turn(0)
        }
    }

    private fun turn(by: Int) {
        at = (at + by + all.size) % all.size
        Images.into(picture, all[at].photo())
        if (all.size > 1) Images.prepare(all[(at + 1) % all.size].photo())
    }

    override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
        when (code) {
            KeyEvent.KEYCODE_DPAD_LEFT -> turn(-1)
            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_DPAD_CENTER -> turn(1)
            else -> return super.onKeyDown(code, event)
        }
        return true
    }
}
