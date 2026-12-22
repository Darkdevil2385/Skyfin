package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/** Bildschirmtastatur neben den Treffern: Die Suche läuft mit, ohne dass ein Fenster den halben Bildschirm verdeckt. */
@SuppressLint("ViewConstructor")
class Keyboard(context: Context, private val changed: (String) -> Unit) : LinearLayout(context) {
    private val field = label(context, 20f, Look.now.text, true)
    private val keys = GridLayout(context).apply { columnCount = 6 }
    var text = ""
        private set

    init {
        orientation = VERTICAL
        clipChildren = false
        keys.clipChildren = false
        field.gravity = Gravity.CENTER_VERTICAL
        field.setPadding(14.dp, 0, 14.dp, 0)
        field.background = box(fade(Look.now.text, 0.08f), 8f.dp, fade(Look.now.text, 0.14f))
        field.ellipsize = android.text.TextUtils.TruncateAt.START
        field.setSingleLine()
        put(field, 282.dp, 44.dp)
        put(keys, top = 10.dp)
        (('a'..'z') + ('0'..'9') + listOf('ä', 'ö', 'ü', 'ß')).forEach { letter -> key(Pill(context, 0, "$letter") { type("$letter") }, 1) }
        key(Pill(context, R.drawable.i_space, "", hint = tr("Leerzeichen", "Space")) { type(" ") }, 1)
        key(Pill(context, R.drawable.i_erase, "", hint = tr("Löschen", "Delete")) { erase() }, 1)
        key(Pill(context, R.drawable.i_delete, tr("Alles löschen", "Clear")) { set("") }, 4)
        paint("")
    }

    private fun key(view: Pill, wide: Int) {
        view.setPadding(0, 0, 0, 0)
        keys.addView(view, GridLayout.LayoutParams(GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, wide)).apply {
            width = 42.dp * wide + 5.dp * (wide - 1)
            height = 36.dp
            setMargins(0, 0, 5.dp, 5.dp)
        })
    }

    var hint = ""
        set(value) {
            field = value
            paint(text)
        }

    private fun paint(now: String) {
        field.text = now.ifEmpty { hint }
        field.setTextColor(if (now.isEmpty()) Look.now.soft else Look.now.text)
    }

    fun set(next: String) {
        if (next == text) return
        text = next
        paint(next)
        changed(next)
    }

    fun type(letters: String) = set((text + letters).trimStart().take(60))
    fun erase() = set(text.dropLast(1))

    fun focus(): Boolean = keys.getChildAt(0).requestFocus()

    /** Eine angeschlossene oder per Handy simulierte Tastatur darf auch tippen. */
    fun key(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_DEL) return true.also { erase() }
        val letter = event.unicodeChar
        if (letter == 0 || Character.isISOControl(letter) || event.keyCode == KeyEvent.KEYCODE_DPAD_CENTER || event.keyCode == KeyEvent.KEYCODE_ENTER) return false
        type(String(Character.toChars(letter)))
        return true
    }
}

/** Sucht beim Tippen in Filmen, Serien, Folgen, Sammlungen, Musik und Personen. */
class SearchPage(tv: TvActivity) : Page(tv) {
    override val tab = "search"
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val keyboard = Keyboard(tv) { later() }
    private val results = RowList(tv, tv, 8.dp, 8.dp)
    private val hint = label(tv, 16f, Look.now.soft, lines = 3)
    private val spinner = ProgressBar(tv).apply { visibility = View.GONE }
    private val wish = Pill(tv, R.drawable.i_wish, "") { tv.open(WishPage(tv, keyboard.text)) }
    private val wishBox = row(tv)
    private var run = 0
    private val ask = Runnable { search() }

    init {
        keyboard.hint = tr("Suche", "Search")
        frame.put(label(tv, 24f, Look.now.text, true).apply { text = tr("Suche", "Search") }, WRAP, WRAP, left = 8.dp, top = 40.dp)
        frame.put(keyboard, WRAP, WRAP, left = 8.dp, top = 84.dp)
        frame.put(results, left = 304.dp, top = 34.dp)
        frame.put(hint, 400.dp, WRAP, left = 326.dp, top = 98.dp)
        frame.put(spinner, 36.dp, 36.dp, left = 326.dp, top = 92.dp)
        wishBox.clipChildren = false
        wishBox.setPadding(8.dp, 8.dp, 0, 14.dp)
        wishBox.addView(label(tv, 14f, Look.now.soft).apply { text = tr("Nicht dabei?", "Not here?") })
        wishBox.put(wish, WRAP, 38.dp, start = 12.dp)
        say()
    }

    private fun say(text: String = tr("Filme, Serien, Folgen, Sammlungen und Personen. Die Treffer erscheinen beim Tippen.", "Movies, shows, episodes, collections and people. Results appear as you type.")) {
        hint.text = text
        hint.visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
    }

    override fun focus() = keyboard.focus()
    override fun shown() = tv.stage.show(null, false)
    override fun key(event: KeyEvent) = keyboard.key(event)
    override fun refresh() {
        if (keyboard.text.length > 1) search()
    }

    /** Aus den Treffern führt „Zurück“ erst zur Tastatur. */
    override fun back() = results.hasFocus() && keyboard.focus()

    private fun later() {
        run++
        frame.removeCallbacks(ask)
        if (keyboard.text.trim().length < 2) {
            results.fill(emptyList())
            spinner.visibility = View.GONE
            return say()
        }
        frame.postDelayed(ask, 350)
    }

    private fun search() {
        val mine = ++run
        val term = keyboard.text.trim()
        if (results.all.isEmpty()) {
            say("")
            spinner.visibility = View.VISIBLE
        }
        background({ groups(term) }) { answer ->
            if (mine != run) return@background
            spinner.visibility = View.GONE
            val rows = answer.getOrElse { return@background say(tr("Der Server antwortet nicht.", "The server is not responding.")) }
            say(if (rows.isEmpty()) tr("Nichts gefunden zu „$term“.", "Nothing found for “$term”.") else "")
            val parts = ArrayList<Any>(rows)
            wish.set(R.drawable.i_wish, tr("„${term.take(24)}“ wünschen", "Request “${term.take(24)}”"))
            (hint.layoutParams as FrameLayout.LayoutParams).topMargin = if (rows.isEmpty()) 110.dp else 98.dp
            if (Config.flag("wishes") && !Kids.active) parts.add(wishBox)
            results.fill(parts)
            Clock.note("Treffer")
        }
    }

    private fun groups(term: String): List<Row> {
        val kinds = kinds()
        val more = helpers.submit<List<Item>> { Titles.search(term).let { if (it.isEmpty()) emptyList() else Api.byIds(it.take(30)) } }
        val people = helpers.submit<List<Item>> { Api.page("Persons", "searchTerm" to term, "Limit" to 20).list("Items").map(::Item) }
        val found = Api.all(kinds.map { (type, _, _) -> { Api.items("Items", "SearchTerm" to term, "IncludeItemTypes" to type, "Recursive" to true, "Limit" to Kids.more(30)) } })
        val extra = runCatching { more.get() }.getOrDefault(emptyList())
        val rows = kinds.mapIndexedNotNull { at, (type, name, kind) ->
            val items = (found[at].orEmpty() + extra.filter { it.type == type }).distinctBy { it.id }
            if (items.isEmpty()) null else Row("such-$type", "$name  ${items.size}", items, kind, titled = true)
        }.toMutableList()
        runCatching { people.get() }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { rows.add(minOf(2, rows.size), Row("such-leute", tr("Personen", "People") + "  ${it.size}", it, Kind.PERSON)) }
        return rows
    }

    companion object {
        fun kinds() = listOf(
            Triple("Movie", tr("Filme", "Movies"), Kind.POSTER), Triple("Series", tr("Serien", "Shows"), Kind.POSTER), Triple("Episode", tr("Folgen", "Episodes"), Kind.WIDE),
            Triple("BoxSet", tr("Sammlungen", "Collections"), Kind.POSTER), Triple("MusicVideo", tr("Musikvideos", "Music videos"), Kind.WIDE), Triple("MusicAlbum", tr("Alben", "Albums"), Kind.SQUARE),
        )
    }
}

/** Eine Seite nur aus Reihen: Favoriten, Live-TV. */
abstract class RowsPage(tv: TvActivity, private val title: String) : Page(tv) {
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val head = row(tv)
    protected val list = RowList(tv, tv, 8.dp, 30.dp)
    private val spinner = ProgressBar(tv)
    private var stale = false
    private var visible = false
    private var run = 0
    private var ready = false
    private var first = true

    protected open fun tools(): List<View> = emptyList()
    protected abstract fun load(): List<Row>
    protected open val nothing get() = tr("Hier ist noch nichts.", "Nothing here yet.")

    /** Erst aufrufen, wenn die eigene Seite fertig angelegt ist. */
    protected fun begin() {
        head.clipChildren = false
        head.setPadding(8.dp, 10.dp, 0, 18.dp)
        head.addView(label(tv, 24f, Look.now.text, true).apply { text = title })
        tools().forEach { head.put(it, WRAP, 36.dp, start = 20.dp) }
        frame.put(list)
        frame.put(spinner, 44.dp, 44.dp, Gravity.CENTER)
        list.fill(listOf(head))
        fetch()
    }

    private fun fetch() {
        val mine = ++run
        background(::load) { answer ->
            if (mine != run) return@background
            spinner.visibility = View.GONE
            val rows = answer.getOrElse { return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding.")) }.filter { it.items.isNotEmpty() }
            ready = true
            // Knöpfe im Kopf sollen nicht vor den Reihen gewählt sein.
            if (first && rows.isNotEmpty() && head.childCount > 1) list.selectedPosition = 1
            first = false
            list.fill(listOf(head) + rows.ifEmpty { listOf(label(tv, 16f, Look.now.soft, lines = 3).apply { text = nothing; setPadding(8.dp, 20.dp, 0, 0) }) })
            tv.claim(this)
        }
    }

    /** Bis die Reihen da sind, niemanden wählen: Sonst stünde die Auswahl auf einem Knopf im Kopf. */
    override fun focus() = ready && list.requestFocus()

    override fun shown() {
        visible = true
        tv.stage.show(null, false)
        if (stale) refresh()
    }

    override fun hidden() {
        visible = false
    }

    override fun refresh() {
        stale = !visible
        if (visible) fetch()
    }
}

class FavoritesPage(tv: TvActivity) : RowsPage(tv, tr("Favoriten", "Favorites")) {
    override val tab = "favorites"
    override val nothing get() = tr("Noch nichts gemerkt. Drücke bei einem Titel auf „Merken“.", "Nothing saved yet. Press “My list” on a title.")

    init {
        begin()
    }

    override fun load(): List<Row> {
        val kinds = SearchPage.kinds()
        val people = helpers.submit<List<Item>> { Api.page("Persons", "IsFavorite" to true, "Limit" to 60).list("Items").map(::Item) }
        val found = Api.all(kinds.map { (type, _, _) -> { Api.items("Items", "Filters" to "IsFavorite", "IncludeItemTypes" to type, "Recursive" to true, "SortBy" to "SortName", "Limit" to 60) } })
        if (found.all { it == null }) error("keine Antwort")
        return kinds.mapIndexed { at, (type, name, kind) -> Row("fav-$type", name, found[at].orEmpty(), kind, titled = true) } +
            Row("fav-leute", tr("Personen", "People"), runCatching { people.get() }.getOrDefault(emptyList()), Kind.PERSON)
    }
}

/** Live-TV: was gerade läuft, alle Kanäle, Aufnahmen. Programmübersicht und Aufnahmeplan liefert Jellyfin selbst. */
class LivePage(tv: TvActivity, title: String, override val tab: String) : RowsPage(tv, title) {
    companion object {
        fun airing(limit: Int): List<Item> = Api.items(
            "LiveTv/Programs", "IsAiring" to true, "MinEndDate" to stamp(System.currentTimeMillis() + 60_000), "Limit" to limit, "EnableImageTypes" to "Primary,Logo,Thumb", "ImageTypeLimit" to 1,
            "Fields" to "ChannelInfo,PrimaryImageAspectRatio",
        ).onEach { item -> item.json.put("skyfinLine", item.json.text("ChannelName")) }
    }

    override val nothing get() = tr("Auf diesem Server ist kein Live-TV eingerichtet.", "Live TV is not set up on this server.")

    init {
        begin()
    }

    override fun tools() = listOf(Pill(tv, R.drawable.i_list, tr("Programmübersicht", "TV guide")) { tv.open(GuidePage(tv, tab)) })

    override fun load(): List<Row> {
        val found = Api.all(listOf(
            { airing(40) },
            { Api.items("LiveTv/Channels", "Limit" to 200, "SortBy" to "SortName") },
            { Api.items("LiveTv/Recordings", "IsInProgress" to true, "Limit" to 20) },
            { Api.items("LiveTv/Recordings", "IsInProgress" to false, "Limit" to 50) },
        ))
        if (found.all { it == null }) error("keine Antwort")
        return listOf(
            Row("live-jetzt", tr("Läuft gerade", "On now"), found[0].orEmpty(), Kind.WIDE, play = true), Row("live-kanal", tr("Kanäle", "Channels"), found[1].orEmpty(), Kind.WIDE, play = true),
            Row("live-aktiv", tr("Aktive Aufnahmen", "Active recordings"), found[2].orEmpty(), Kind.WIDE, play = true), Row("live-alt", tr("Aufnahmen", "Recordings"), found[3].orEmpty(), Kind.WIDE, play = true),
        )
    }
}

/** Seite einer Person: Bild, Lebensdaten, Beschreibung und alles, was hier mit ihr zu sehen ist. */
class PersonPage(tv: TvActivity, private var item: Item) : Page(tv) {
    private val look = Look.now
    private val head = row(tv)
    private val words = column(tv)
    private val name = label(tv, 32f, look.text, true, 2)
    private val dates = label(tv, 14f, look.text, lines = 4).apply { setLineSpacing(4f.dp, 1f) }
    private val about = label(tv, 14f, look.text, lines = 7).apply { setLineSpacing(4f.dp, 1f) }
    private val liked = Pill(tv, R.drawable.i_heart, "") { tv.mark(item, true) { paint() } }
    private val picture = CardView(tv, Kind.PERSON, 150.dp, 150.dp, false).apply { isFocusable = false; isClickable = false }
    private val list = RowList(tv, tv, 8.dp, 0, 30.dp)
    override val view: View = FrameLayout(tv).apply { put(list) }
    private var run = 0
    private var stale = false
    private var visible = false

    /** Der erste Knopf im Kopf; bei Interpreten „Alle abspielen“. */
    private lateinit var first: View

    init {
        head.gravity = Gravity.TOP
        head.setPadding(8.dp, 44.dp, 40.dp, 20.dp)
        head.clipChildren = false
        head.clipToPadding = false
        head.put(picture)
        head.put(words, MATCH, start = 34.dp)
        words.clipChildren = false
        words.put(name)
        words.put(dates, MATCH, top = 10.dp)
        words.put(about, 620.dp, top = 10.dp)
        val buttons = words.put(row(tv), WRAP, WRAP, top = 14.dp)
        buttons.clipChildren = false
        // Interpreten: alle Lieder auf einmal, wie bei jedem Musikdienst.
        if (item.type == "MusicArtist") {
            buttons.addView(Pill(tv, R.drawable.i_play, tr("Alle abspielen", "Play all"), primary = true) { songs(false) }, gap())
            buttons.addView(Pill(tv, R.drawable.i_shuffle, tr("Zufall", "Shuffle")) { songs(true) }, gap())
        }
        buttons.addView(liked, gap())
        buttons.fence()
        first = buttons.getChildAt(0)
        paint()
        list.fill(listOf(head))
        list.post { tv.claim(this) }
        load()
    }

    override fun focus() = first.requestFocus()

    private fun gap() = LinearLayout.LayoutParams(WRAP, 38.dp).apply { marginEnd = 10.dp }

    private fun songs(shuffle: Boolean) {
        val id = item.id
        background({ Api.items("Items", "ArtistIds" to id, "IncludeItemTypes" to "Audio", "Recursive" to true, "SortBy" to "Album,ParentIndexNumber,IndexNumber,SortName", "Limit" to 500) }) { answer ->
            val found = answer.getOrNull()
            if (found.isNullOrEmpty()) return@background tv.toast(tr("Keine Lieder gefunden.", "No songs found."))
            tv.listen(found, 0, shuffle)
        }
    }

    override fun shown() {
        visible = true
        tv.stage.show(null, false)
        if (stale) refresh()
    }

    override fun hidden() {
        visible = false
    }

    override fun refresh() {
        stale = !visible
        if (visible) load()
    }

    private fun paint() {
        val json = item.json
        name.text = item.name
        fun day(text: String) = if (text.length < 10) "" else Cinema.date(JSONObject().put("date", text.take(10)))
        dates.text = pairs(listOf(tr("Geboren", "Born") to day(json.text("PremiereDate")), tr("Geburtsort", "Birthplace") to json.names("ProductionLocations").firstOrNull().orEmpty(), tr("Gestorben", "Died") to day(json.text("EndDate"))))
        dates.visibility = if (dates.text.isEmpty()) View.GONE else View.VISIBLE
        about.text = json.text("Overview")
        about.visibility = if (about.text.isEmpty()) View.GONE else View.VISIBLE
        liked.set(if (item.favorite) R.drawable.i_check else R.drawable.i_heart, if (item.favorite) tr("Favorit", "Favorite") else tr("Zu Favoriten", "Add to favorites"))
        picture.bind(Item(JSONObject().put("Id", item.id).put("Type", "Person").put("ImageTags", item.tags)))
    }

    private fun load() {
        val mine = ++run
        val id = item.id
        val key = if (item.type == "MusicArtist") "AlbumArtistIds" else "PersonIds"
        background({
            val person = helpers.submit<Item> { Item(Api.get("Items/$id", "userId" to Api.userId)) }
            fun titles(types: String) = Api.items("Items", key to id, "IncludeItemTypes" to types, "Recursive" to true, "SortBy" to "PremiereDate,SortName", "SortOrder" to "Descending", "Limit" to 100)
            val rows = if (key == "PersonIds") listOf(Row("p-filme", tr("Filme", "Movies"), titles("Movie"), Kind.POSTER, titled = true), Row("p-serien", tr("Serien", "Shows"), titles("Series"), Kind.POSTER, titled = true))
            else listOf(Row("p-alben", tr("Alben", "Albums"), titles("MusicAlbum"), Kind.SQUARE))
            runCatching { person.get() }.getOrNull() to rows.filter { it.items.isNotEmpty() }
        }) { answer ->
            if (mine != run) return@background
            val (person, rows) = answer.getOrNull() ?: return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding."))
            person?.let { item = it }
            paint()
            list.fill(listOf(head) + rows)
            tv.claim(this)
        }
    }
}
