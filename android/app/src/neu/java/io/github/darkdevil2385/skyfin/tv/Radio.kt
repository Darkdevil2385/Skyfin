package io.github.darkdevil2385.skyfin.tv

import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import io.github.darkdevil2385.skyfin.R
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** Radiosender vom Plugin (Verzeichnis radio-browser.info) und die eigenen Lieblingssender. */
object Radio {
    /** Kennungen der Lieblingssender, damit Karten ihr Herz zeigen. */
    val favorites = LinkedHashMap<String, JSONObject>()
    var loaded = false

    /** Gewähltes Land (zwei Buchstaben), leer: alle. Anfangs das aus den Einstellungen am Server. */
    private var chosen: String? = null
    var country: String
        get() = chosen ?: Config.now.optString("radioCountry")
        set(value) { chosen = value }

    fun countryName(code: String): String = if (code.isEmpty()) tr("Alle Länder", "All countries") else Locale("", code).getDisplayCountry(Texts.locale).ifEmpty { code }

    /** Liedtext zu dem, was ein Sender gerade nennt („Interpret - Titel“); leer: keiner. */
    private val words = HashMap<String, String>()

    fun lyrics(song: String, done: (String?) -> Unit) {
        words[song]?.let { return done(it) }
        val (artist, title) = parts(song)
        if (artist.isEmpty() || title.isEmpty()) return done("")
        background({ Api.get("Skyfin/radio/lyrics", "artist" to artist, "title" to title).text("text") }) { answer ->
            answer.getOrNull()?.let { words[song] = it }
            done(answer.getOrNull())
        }
    }

    /** Interpret und Titel; ohne Trennstrich ist alles der Titel. */
    fun parts(song: String): Pair<String, String> {
        val cut = song.split(" - ", " – ", limit = 2)
        return if (cut.size == 2) cut[0].trim() to cut[1].trim() else "" to song.trim()
    }

    /** Ein Sender als Eintrag für Karten und den Musikplayer. */
    fun item(station: JSONObject): Item {
        val json = JSONObject(station.toString())
            .put("Id", "radio-" + station.text("id"))
            .put("Name", station.text("name"))
            .put("Type", Music.RADIO)
            .put("skyfinLine", listOf(station.text("tags").split(",").take(2).joinToString(", ") { it.trim() }, station.text("country")).filter { it.isNotEmpty() }.firstOrNull().orEmpty())
            .put("UserData", JSONObject().put("IsFavorite", favorites.containsKey(station.text("id"))))
        return Item(json)
    }

    fun station(item: Item): JSONObject = JSONObject(item.json.toString()).also { json -> listOf("Id", "Name", "Type", "skyfinLine", "UserData").forEach { json.remove(it) } }

    fun objects(array: JSONArray): List<JSONObject> = List(array.length()) { array.optJSONObject(it) }.filterNotNull()

    /** Holt die Lieblingssender; in einem Hintergrund-Thread aufrufen. */
    fun fetchFavorites(): List<JSONObject> {
        val list = objects(Api.array("Skyfin/radio/favorites"))
        remember(list)
        return list
    }

    fun remember(list: List<JSONObject>) {
        favorites.clear()
        list.forEach { favorites[it.text("id")] = it }
        loaded = true
    }

    /** Sender merken oder vergessen; die Antwort ist die neue Liste der Lieblingssender. */
    fun favorite(tv: TvActivity, item: Item, on: Boolean, done: () -> Unit) {
        val id = item.json.text("id")
        background({
            val text = if (on) Api.request("POST", "${Api.server}/Skyfin/radio/favorites", station(item)) else Api.request("DELETE", "${Api.server}/Skyfin/radio/favorites/$id")
            objects(JSONArray(text))
        }) { result ->
            remember(result.getOrNull() ?: return@background tv.toast(tr("Das hat nicht geklappt.", "That did not work.")))
            tv.toast(if (on) tr("Gemerkt.", "Added to favorites.") else tr("Entfernt.", "Removed."))
            done()
        }
    }

    /** Einen Sender spielen und dem Verzeichnis sagen, dass er gehört wird. */
    fun play(tv: TvActivity, item: Item) {
        tv.listenRadio(item)
        val id = item.json.text("id")
        work.execute { runCatching { Api.post("Skyfin/radio/click/$id") } }
    }
}

/** Reiter „Radio“ im Bereich „Musik“: Lieblingssender, Beliebt, Suche und Genres. */
class RadioPage(tv: TvActivity, title: String, tabs: Tabs) : Page(tv) {
    override val tab = "music"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val bar = row(tv)
    private val chips = row(tv)
    private val strip = HorizontalScrollView(tv)
    private val keyboard = Keyboard(tv) { later() }
    private val grid = Grid(tv, 6) { pills.getOrNull(at.coerceAtLeast(0)) }
    private val land: Pill = Pill(tv, R.drawable.i_globe, Radio.countryName(Radio.country), hint = tr("Land", "Country")) { chooseCountry() }
    private val cards: StationAdapter
    private val body = FrameLayout(tv)
    private val sheet = Sheet(tv, NowBox.HEIGHT.dp + 6.dp) { focused ->
        if (grid.hasFocus()) grid.line(focused, grid.columns) > 0 else searching && keyboard.hasFocus()
    }
    private val art = StationArt(tv, NowBox.HEIGHT.dp - 36.dp, NowBox.HEIGHT.dp - 36.dp)
    private val wave = Wave(tv)
    private val hero = NowBox(tv, false, art, wave, 16f.dp)
    private val before = Round(tv, R.drawable.i_previous, tr("Vorheriger Sender", "Previous station")) { step(-1) }
    private val toggle: Round = Round(tv, R.drawable.i_play, tr("Abspielen", "Play"), main = true) { if (Music.live) Music.toggle() else station?.let { Radio.play(tv, it) } }
    private val after = Round(tv, R.drawable.i_next, tr("Nächster Sender", "Next station")) { step(1) }
    private val liked: Round = Round(tv, R.drawable.i_heart, tr("Merken", "Add to favorites")) { station?.let { favorite(it, !Radio.favorites.containsKey(it.json.text("id"))) } }
    private val words = Pill(tv, R.drawable.i_subtitle, tr("Liedtext", "Lyrics")) { tv.open(NowPlayingPage(tv)) }
    private val follow: () -> Unit = { paint() }

    /** Von dieser Kachel aus wurde zuletzt gestartet; dorthin führt „Zurück“ aus dem Player. */
    private var from = -1

    /** Der laufende Sender, sonst der erste aus der Liste. */
    private val station: Item? get() = Music.now?.takeIf { Music.live } ?: cards.items.firstOrNull()
    private val hint = label(tv, 16f, look.soft, lines = 3)
    private val spinner = ProgressBar(tv)
    private val pills = ArrayList<Pill>()
    private var at = -1
    private var run = 0
    private var searching = false
    private val ask = Runnable { search() }

    /** Genres: Name und Stichwort im Verzeichnis. */
    private val genres = listOf(
        "Pop" to "pop", "Rock" to "rock", tr("Nachrichten", "News") to "news", "Jazz" to "jazz", tr("Klassik", "Classical") to "classical",
        "Schlager" to "schlager", "Dance" to "dance", "Hip-Hop" to "hip-hop", tr("80er", "80s") to "80s", "Chillout" to "chillout", "Oldies" to "oldies",
        tr("Kinder", "Kids") to "kids",
    )

    private val choice = object : Choice {
        override fun open(item: Item, row: Row?) = Radio.play(tv, item)
        override fun menu(item: Item) = menuFor(item)
    }

    init {
        bar.clipChildren = false
        bar.addView(label(tv, 24f, look.text, true).apply { text = title }, LinearLayout.LayoutParams(WRAP, WRAP))
        tabs.into(bar)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)

        chips.clipChildren = false
        chips.setPadding(8.dp, 4.dp, 40.dp, 4.dp)
        val parts = listOf(tr("Lieblingssender", "Favorites") to R.drawable.i_heart, tr("Beliebt", "Popular") to R.drawable.i_star, tr("Suchen", "Search") to R.drawable.i_search) + genres.map { it.first to 0 }
        parts.forEachIndexed { index, (name, icon) ->
            val pill = Pill(tv, icon, name) { choose(index) }
            pills.add(pill)
            chips.addView(pill, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
            // Das Land steht gleich neben der Suche und gilt auch für Beliebt und die Genres.
            if (index == 2) chips.addView(land, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
        }
        chips.fence()
        strip.isHorizontalScrollBarEnabled = false
        strip.clipChildren = false
        strip.addView(chips)
        // Unter dem Reiter: der Player, die Auswahl, die Kacheln. Rutscht die Liste hoch, verschwindet der Player hinter den Reitern.
        val high = tv.resources.displayMetrics.heightPixels - 84.dp
        val shift = NowBox.HEIGHT.dp + 6.dp
        frame.put(body, MATCH, high, top = 84.dp)
        body.put(sheet, MATCH, high + shift)
        sheet.put(hero, MATCH, NowBox.HEIGHT.dp, left = 8.dp, right = 34.dp)
        sheet.put(strip, MATCH, 44.dp, top = shift)
        listOf(before, toggle, after, liked).forEachIndexed { at, one -> hero.controls.put(one, one.size, one.size, start = if (at == 0) 0 else 8.dp) }
        hero.controls.put(words.white(), WRAP, 38.dp, start = 16.dp)
        hero.controls.fence()
        (wave.layoutParams as LinearLayout.LayoutParams).height = 30.dp
        for (at in 0 until bar.childCount) bar.getChildAt(at).nextFocusDownId = toggle.id
        val up = bar.getChildAt(bar.childCount - 1).also { if (it.id == View.NO_ID) it.id = View.generateViewId(); it.nextFocusRightId = it.id }.id
        for (at in 0 until chips.childCount) chips.getChildAt(at).nextFocusUpId = toggle.id
        for (at in 0 until hero.controls.childCount) hero.controls.getChildAt(at).nextFocusUpId = up

        val w = ((tv.resources.displayMetrics.widthPixels - 100.dp) - 5 * 14.dp) / 6
        cards = StationAdapter(w, w * 100 / 124, choice)
        grid.adapter = cards
        sheet.put(grid, MATCH, high - 44.dp, top = shift + 44.dp)
        keyboard.hint = tr("Sender suchen", "Search stations")
        keyboard.visibility = View.GONE
        sheet.put(keyboard, WRAP, WRAP, left = 8.dp, top = shift + 52.dp)
        sheet.put(hint, 560.dp, WRAP, left = 16.dp, top = shift + 60.dp)
        sheet.put(spinner, 36.dp, 36.dp, left = 16.dp, top = shift + 60.dp)
        hint.visibility = View.GONE
        paint()
        // Mit Lieblingssendern geht es dort los, sonst bei „Beliebt“.
        background({ Radio.fetchFavorites() }) { answer ->
            choose(if (answer.getOrNull().isNullOrEmpty()) 1 else 0)
            tv.claim(this)
        }
    }

    override fun focus(): Boolean {
        if (searching) return keyboard.focus()
        return (cards.itemCount > 0 && grid.requestFocus()) || pills.getOrNull(at.coerceAtLeast(0))?.requestFocus() == true
    }

    override fun shown() {
        tv.stage.show(null, false)
        Music.listen(follow)
        paint()
    }

    override fun hidden() {
        Music.forget(follow)
        wave.on = false
    }

    override fun key(event: KeyEvent) = searching && keyboard.key(event)

    override fun back(): Boolean {
        if (hero.hasFocus() && from in cards.items.indices) {
            grid.selectedPosition = from
            from = -1
            return grid.requestFocus()
        }
        return searching && grid.hasFocus() && keyboard.focus()
    }

    /** Ein Sender wurde gestartet: den Player zeigen, auch wenn man weit unten in der Liste war. */
    fun playing() {
        if (grid.hasFocus()) {
            from = grid.selectedPosition
            toggle.requestFocus()
        }
        paint()
    }

    private fun step(by: Int) {
        val list = cards.items
        if (list.isEmpty()) return
        val at = list.indexOfFirst { it.id == Music.now?.id }
        Radio.play(tv, list[if (at < 0) 0 else (at + by + list.size) % list.size])
    }

    private fun paint() {
        val one = station
        val on = Music.live && Music.playing
        wave.on = on
        art.set(one)
        val facts = listOf(one?.json?.text("tags").orEmpty().split(",").take(2).joinToString(", ") { it.trim() }, one?.json?.text("countryCode").orEmpty().let { if (it.length == 2) Radio.countryName(it) else one?.json?.text("country").orEmpty() }).filter { it.isNotEmpty() }
        val song = if (Music.live) Music.song else ""
        hero.words(
            if (on) "LIVE" else if (Music.live) tr("PAUSIERT", "PAUSED") else tr("BEREIT", "READY"), if (on) NowBox.RED else NowBox.GRAY,
            one?.name ?: "Radio", song.ifEmpty { facts.firstOrNull() ?: tr("Wähle unten einen Sender.", "Pick a station below.") }, (if (song.isEmpty()) facts.drop(1) else facts).joinToString(" · "),
        )
        toggle.set(if (on) R.drawable.i_pause else R.drawable.i_play, if (on) tr("Pause", "Pause") else tr("Abspielen", "Play"))
        val known = Radio.favorites.containsKey(one?.json?.text("id"))
        liked.set(R.drawable.i_heart, if (known) tr("Lieblingssender", "Favorite station") else tr("Merken", "Add to favorites"))
        liked.mark(known)
        if (words.isFocused && !Music.live) toggle.requestFocus()
        words.visibility = if (Music.live && Config.flag("radioLyrics")) View.VISIBLE else View.GONE
        cards.repaint(grid)
    }

    private fun choose(index: Int) {
        at = index
        pills.forEachIndexed { i, pill -> pill.mark(i == index, false) }
        // Vom Player hinunter zum gewählten Punkt, nicht zu dem, der zufällig darunter steht.
        val chosen = pills[index].also { if (it.id == View.NO_ID) it.id = View.generateViewId() }.id
        for (one in 0 until hero.controls.childCount) hero.controls.getChildAt(one).nextFocusDownId = chosen
        searching = index == 2
        // Gleich auf die Tastatur: So rückt sie ganz ins Bild.
        if (searching && pills[index].isFocused) keyboard.post { if (searching) keyboard.focus() }
        keyboard.visibility = if (searching) View.VISIBLE else View.GONE
        (grid.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 304.dp else 0
        grid.columns = if (searching) 4 else 6
        grid.requestLayout()
        (hint.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 320.dp else 16.dp
        (spinner.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 320.dp else 16.dp
        when {
            index == 0 -> show(Radio.favorites.values.toList(), tr("Noch keine Lieblingssender. Halte bei einem Sender OK gedrückt oder drück die Menütaste, um ihn zu merken.", "No favorite stations yet. Long-press OK or press the menu key on a station to add it."))
            searching -> if (keyboard.text.isBlank()) show(emptyList(), tr("Tippe den Namen eines Senders.", "Type the name of a station.")) else search()
            index == 1 -> load("top" to true, "country" to Radio.country)
            else -> load("tag" to genres[index - 3].second, "country" to Radio.country)
        }
    }

    /** Erst alle, dann die Nachbarn, dann alphabetisch. */
    private fun chooseCountry() {
        background({ runCatching { Radio.objects(Api.array("Skyfin/radio/countries")).map { it.text("code") } }.getOrDefault(emptyList()) }) { answer ->
            val near = listOf("DE", "AT", "CH")
            val order = java.text.Collator.getInstance(Texts.locale)
            val rest = (answer.getOrDefault(emptyList()) + Radio.country).filter { it.isNotEmpty() && it !in near }.distinct().sortedWith { a, b -> order.compare(Radio.countryName(a), Radio.countryName(b)) }
            val codes = listOf("") + near + rest
            tv.choose(tr("Sender aus", "Stations from"), codes.map(Radio::countryName), codes.indexOf(Radio.country)) {
                Radio.country = codes[it]
                land.set(R.drawable.i_globe, Radio.countryName(codes[it]), tr("Land", "Country"))
                // Die Lieblingssender gelten für alle Länder; wer ein Land wählt, will dessen Sender sehen.
                choose(if (at <= 0) 1 else at)
            }
        }
    }

    private fun later() {
        main.removeCallbacks(ask)
        main.postDelayed(ask, 450)
    }

    private fun search() {
        val text = keyboard.text.trim()
        if (text.length < 2) return show(emptyList(), tr("Tippe den Namen eines Senders.", "Type the name of a station."))
        load("q" to text, "country" to Radio.country)
    }

    private fun load(vararg query: Pair<String, Any?>) {
        val mine = ++run
        spinner.visibility = View.VISIBLE
        hint.visibility = View.GONE
        background({ Radio.objects(Api.array("Skyfin/radio/stations", *query.filter { it.second.toString().isNotEmpty() }.toTypedArray())) }) { answer ->
            if (mine != run) return@background
            spinner.visibility = View.GONE
            val list = answer.getOrNull() ?: return@background show(emptyList(), tr("Das Senderverzeichnis antwortet gerade nicht.", "The station directory is not responding right now."))
            val where = Radio.countryName(Radio.country)
            show(list, if (Radio.country.isEmpty()) tr("Keine Sender gefunden.", "No stations found.") else tr("Keine Sender gefunden. Gesucht wird in: $where. Oben kannst du ein anderes Land wählen.", "No stations found. Searching in: $where. Pick another country above."))
        }
    }

    private fun show(list: List<JSONObject>, empty: String) {
        spinner.visibility = View.GONE
        cards.items = list.map(Radio::item)
        grid.selectedPosition = 0
        hint.text = empty
        hint.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
        from = -1
        paint()
    }

    private fun menuFor(item: Item) {
        val id = item.json.text("id")
        val known = Radio.favorites.containsKey(id)
        val list = ArrayList<Pair<String, () -> Unit>>()
        list.add(tr("Abspielen", "Play") to { Radio.play(tv, item) })
        list.add((if (known) tr("Aus Lieblingssendern entfernen", "Remove from favorites") else tr("Zu Lieblingssendern", "Add to favorites")) to { favorite(item, !known) })
        tv.choose(item.name, list.map { it.first }, -1) { list[it].second() }
    }

    private fun favorite(item: Item, on: Boolean) = Radio.favorite(tv, item, on) { repaint() }

    /** Herzen auf den Karten nachziehen; unter „Lieblingssender“ die Liste selbst. */
    private fun repaint() {
        // Wer das Herz im Player drückt, bleibt dort stehen.
        if (at == 0 && !hero.hasFocus()) choose(0) else if (at == 0) show(Radio.favorites.values.toList(), "") else paint()
    }
}
