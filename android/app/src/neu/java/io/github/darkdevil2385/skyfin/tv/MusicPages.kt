package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.leanback.widget.VerticalGridView
import androidx.media3.common.Player
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/** Minuten und Sekunden, wie auf jeder Hülle. */
fun clock(ms: Long): String {
    val seconds = (ms / 1000).coerceAtLeast(0)
    return if (seconds >= 3600) "%d:%02d:%02d".format(seconds / 3600, seconds / 60 % 60, seconds % 60) else "%d:%02d".format(seconds / 60, seconds % 60)
}

/** Interpreten eines Liedes, wie sie auf der Hülle stünden. */
val Item.artists get() = json.names("Artists").ifEmpty { listOfNotNull(json.text("AlbumArtist").ifEmpty { null }) }.joinToString(", ")

/** Quadratisches Cover mit runden Ecken. */
@SuppressLint("ViewConstructor")
class Cover(context: Context, private val size: Int, corner: Float = 10f.dp, private val none: Int = R.drawable.i_music) : ImageView(context), Frame {
    @Volatile
    override var wanted: String? = null

    init {
        scaleType = ScaleType.CENTER_CROP
        background = box(Look.now.surface, corner)
        outlineProvider = ViewOutlineProvider.BACKGROUND
        clipToOutline = true
    }

    fun set(url: String) = Images.into(this, url.ifEmpty { null })

    fun set(item: Item?) = Images.into(this, item?.poster(size, size), keep = true)

    override fun show(picture: Picture?) {
        if (picture != null) {
            scaleType = ScaleType.CENTER_CROP
            setPadding(0, 0, 0, 0)
            imageTintList = null
            setImageBitmap(picture.bitmap)
        } else {
            // Ohne Bild: ein Zeichen in der Mitte.
            scaleType = ScaleType.CENTER_INSIDE
            setImageResource(none)
            imageTintList = android.content.res.ColorStateList.valueOf(fade(Look.now.text, 0.35f))
            setPadding(width / 4, width / 4, width / 4, width / 4)
        }
    }
}

/** Eine Zeile in einer Titelliste: Nummer, Name, Interpret, Länge. Spielt er gerade, steht eine Note statt der Nummer. */
@SuppressLint("ViewConstructor")
class TrackRow(context: Context) : LinearLayout(context) {
    private val look = Look.now
    private val number = label(context, 14f, look.soft).apply { gravity = Gravity.END; isDuplicateParentStateEnabled = true }
    private val name = label(context, 15f, look.text, true).apply { isDuplicateParentStateEnabled = true }
    private val by = label(context, 12f, look.soft).apply { isDuplicateParentStateEnabled = true }
    private val length = label(context, 13f, look.soft).apply { isDuplicateParentStateEnabled = true }
    private val heart = ImageView(context).apply { setImageResource(R.drawable.i_heart); isDuplicateParentStateEnabled = true }

    init {
        gravity = Gravity.CENTER_VERTICAL
        isFocusable = true
        isClickable = true
        isLongClickable = true
        background = buttonBack(0, 10f.dp)
        setPadding(4.dp, 0, 16.dp, 0)
        put(number, 34.dp)
        val words = column(context)
        words.isDuplicateParentStateEnabled = true
        words.put(name, MATCH)
        words.put(by, MATCH, top = 3.dp)
        addView(words, LayoutParams(0, WRAP, 1f).apply { marginStart = 16.dp })
        put(heart, 16.dp, 16.dp, start = 10.dp)
        put(length, WRAP, start = 14.dp)
        name.setTextColor(buttonText(look.text))
        by.setTextColor(buttonText(look.soft))
        length.setTextColor(buttonText(look.soft))
        heart.imageTintList = buttonText(look.accentShown)
    }

    fun bind(item: Item, place: String, artist: Boolean, current: Boolean) {
        number.text = if (current) "♪" else place
        number.setTextColor(buttonText(if (current) look.accentShown else look.soft))
        number.textSize = if (current) 18f else 14f
        name.text = item.name
        name.setTextColor(buttonText(if (current) look.accentShown else look.text))
        by.text = if (artist) item.artists else ""
        by.visibility = if (by.text.isEmpty()) GONE else VISIBLE
        length.text = if (item.ticks > 0) clock(item.ticks / 10_000) else ""
        heart.visibility = if (item.favorite) VISIBLE else GONE
        contentDescription = listOf(item.name, by.text, length.text).filter { it.isNotEmpty() }.joinToString(", ")
    }
}

/** Album oder Playlist: Kopf mit Cover und Knöpfen, darunter alle Titel. */
class AlbumPage(tv: TvActivity, private var item: Item) : Page(tv) {
    private val look = Look.now
    private val playlist = item.type == "Playlist"
    private val head = row(tv)
    private val words = column(tv)
    private val kind = label(tv, 13f, look.accentShown, true)
    private val name = label(tv, 30f, look.text, true, 2)
    private val by = label(tv, 16f, look.text)
    private val facts = label(tv, 14f, look.soft)
    private val buttons = row(tv)
    private val play = Pill(tv, R.drawable.i_play, tr("Abspielen", "Play"), primary = true) { start(0, false) }
    private val mix = Pill(tv, R.drawable.i_shuffle, tr("Zufall", "Shuffle")) { start(0, true) }
    private val later = Pill(tv, R.drawable.i_queue, tr("Zur Warteschlange", "Add to queue")) { add() }
    /** Der Interpret als Knopf: Er führt zu seiner Seite. */
    private val artist = Pill(tv, R.drawable.i_person, "") { toArtist() }
    private val liked = Pill(tv, R.drawable.i_heart, "") { tv.mark(item, true) { paint() } }
    private val cover = Cover(tv, 210.dp)
    private val list = RowList(tv, tv, 8.dp, 0, 30.dp)
    override val view: View = FrameLayout(tv).apply { put(list) }
    private var tracks = emptyList<Item>()
    private val rows = ArrayList<Pair<TrackRow, Int>>()
    private val follow: () -> Unit = { mark() }
    private var run = 0
    private var stale = false
    private var visible = false

    init {
        head.gravity = Gravity.TOP
        head.setPadding(8.dp, 44.dp, 40.dp, 22.dp)
        head.clipChildren = false
        head.clipToPadding = false
        head.put(cover, 210.dp, 210.dp)
        head.put(words, MATCH, start = 34.dp)
        words.clipChildren = false
        words.put(kind)
        words.put(name, MATCH, top = 6.dp)
        words.put(by, MATCH, top = 8.dp)
        words.put(artist, WRAP, 34.dp, top = 8.dp)
        words.put(facts, MATCH, top = 10.dp)
        words.put(buttons, WRAP, WRAP, top = 18.dp)
        buttons.clipChildren = false
        listOf(play, mix, later, liked).forEach { buttons.addView(it, LinearLayout.LayoutParams(WRAP, 38.dp).apply { marginEnd = 10.dp }) }
        buttons.fence()
        paint()
        list.fill(listOf(head))
        list.post { tv.claim(this) }
        load()
    }

    override fun focus() = play.requestFocus()

    override fun shown() {
        visible = true
        tv.stage.show(null, false)
        Music.listen(follow)
        mark()
        if (stale) refresh()
    }

    override fun hidden() {
        visible = false
        Music.forget(follow)
    }

    override fun refresh() {
        stale = !visible
        if (visible) load()
    }

    private fun paint() {
        kind.text = if (playlist) "Playlist" else "Album"
        name.text = item.name
        val owner = item.json.text("AlbumArtist").ifEmpty { item.artists }
        val linked = !playlist && firstArtist() != null
        by.text = owner
        by.visibility = if (owner.isEmpty() || linked) View.GONE else View.VISIBLE
        artist.set(R.drawable.i_person, owner, tr("Zum Interpreten $owner", "Go to artist $owner"))
        artist.visibility = if (linked && owner.isNotEmpty()) View.VISIBLE else View.GONE
        val total = tracks.sumOf { it.ticks }.takeIf { it > 0 } ?: item.ticks
        facts.text = listOfNotNull(
            item.year?.toString(),
            if (tracks.isEmpty()) null else if (tracks.size == 1) tr("1 Titel", "1 track") else tr("${tracks.size} Titel", "${tracks.size} tracks"),
            if (total > 0) duration(total) else null,
        ).joinToString("  ·  ")
        liked.set(if (item.favorite) R.drawable.i_check else R.drawable.i_heart, if (item.favorite) tr("Favorit", "Favorite") else tr("Zu Favoriten", "Add to favorites"))
        cover.set(item)
    }

    private fun firstArtist(): JSONObject? = item.json.list("AlbumArtists").firstOrNull() ?: tracks.firstOrNull()?.json?.list("AlbumArtists")?.firstOrNull()

    private fun load() {
        val mine = ++run
        val id = item.id
        background({
            val full = helpers.submit<Item> { Api.item(id) }
            val songs = if (playlist) Api.items("Playlists/$id/Items", "Limit" to 500)
            else Api.items("Items", "ParentId" to id, "IncludeItemTypes" to "Audio", "Recursive" to true, "SortBy" to "ParentIndexNumber,IndexNumber,SortName")
            runCatching { full.get() }.getOrNull() to songs
        }) { answer ->
            if (mine != run) return@background
            val (found, songs) = answer.getOrNull() ?: return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding."))
            found?.let { item = it }
            tracks = songs
            paint()
            build()
            tv.claim(this)
        }
    }

    private fun build() {
        rows.clear()
        val parts = ArrayList<Any>()
        parts.add(head)
        val owner = item.json.text("AlbumArtist")
        val discs = tracks.map { it.json.optInt("ParentIndexNumber", 1) }.distinct()
        var disc = -1
        tracks.forEachIndexed { index, song ->
            val here = song.json.optInt("ParentIndexNumber", 1)
            if (!playlist && discs.size > 1 && here != disc) {
                disc = here
                parts.add(label(tv, 13f, look.soft, true).apply { text = tr("CD $here", "Disc $here"); setPadding(12.dp, 14.dp, 0, 6.dp) })
            }
            val row = TrackRow(tv)
            row.layoutParams = ViewGroup.LayoutParams(MATCH, 48.dp)
            val place = if (playlist || !song.json.has("IndexNumber")) "${index + 1}" else "${song.json.optInt("IndexNumber")}"
            row.bind(song, place, playlist || song.artists != owner, false)
            row.setOnClickListener { tv.listen(tracks, index) }
            row.setOnLongClickListener { tv.songMenu(song, listOf(song)) { tv.listen(tracks, index) }; true }
            // Etwas Luft zum Rand, wie die Karten.
            parts.add(FrameLayout(tv).apply { setPadding(8.dp, 0, 40.dp, 0); addView(row) })
            rows.add(row to index)
        }
        list.fill(parts)
        mark()
    }

    /** Die Note dort, wo gerade gespielt wird. */
    private fun mark() {
        val now = Music.now?.id
        val owner = item.json.text("AlbumArtist")
        rows.forEach { (row, index) ->
            val song = tracks[index]
            val place = if (playlist || !song.json.has("IndexNumber")) "${index + 1}" else "${song.json.optInt("IndexNumber")}"
            row.bind(song, place, playlist || song.artists != owner, song.id == now)
        }
    }

    private fun start(at: Int, shuffle: Boolean) {
        if (tracks.isEmpty()) return tv.toast(tr("Hier ist noch nichts zum Abspielen.", "Nothing to play yet."))
        tv.listen(tracks, at, shuffle)
    }

    private fun add() {
        if (tracks.isEmpty()) return
        val was = Music.active
        Music.addEnd(tracks)
        tv.toast(if (was) tr("Zur Warteschlange hinzugefügt.", "Added to the queue.") else tr("Läuft jetzt.", "Now playing."))
    }

    private fun toArtist() {
        val one = firstArtist() ?: return
        tv.open(PersonPage(tv, Item(JSONObject().put("Id", one.text("Id")).put("Name", one.text("Name")).put("Type", "MusicArtist"))))
    }
}

/** Zeitleiste von „Jetzt läuft“. Ausgewählt spulen links und rechts um zehn Sekunden. */
@SuppressLint("ViewConstructor")
/** [jump]: um so viele Millisekunden vor oder zurück. [dark]: auf dunklem Grund, auch im hellen Design. */
class SeekBar(context: Context, dark: Boolean = false, private val jump: (Long) -> Unit = { Music.seek(Music.position + it) }) : View(context) {
    private val look = Look.now
    private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fade(if (dark) Color.WHITE else look.text, 0.22f) }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (dark) glow else look.accentShown }
    private val knob = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    var share = 0f
        set(value) {
            if (field == value) return
            field = value
            invalidate()
        }

    init {
        isFocusable = true
        contentDescription = tr("Zeitleiste", "Timeline")
    }

    override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
        if (code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT) {
            jump(if (code == KeyEvent.KEYCODE_DPAD_LEFT) -10_000 else 10_000)
            return true
        }
        return super.onKeyDown(code, event)
    }

    override fun onFocusChanged(gained: Boolean, direction: Int, previously: android.graphics.Rect?) {
        super.onFocusChanged(gained, direction, previously)
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val middle = height / 2f
        val thick = if (isFocused) 6f.dp else 4f.dp
        val left = 8f.dp
        val right = width - 8f.dp
        canvas.drawRoundRect(left, middle - thick / 2, right, middle + thick / 2, thick, thick, track)
        val at = left + (right - left) * share.coerceIn(0f, 1f)
        canvas.drawRoundRect(left, middle - thick / 2, at, middle + thick / 2, thick, thick, fill)
        if (isFocused) canvas.drawCircle(at, middle, 8f.dp, knob)
    }
}

/** „Jetzt läuft“: Cover, Zeitleiste, Steuerung, daneben Warteschlange oder Liedtext. */
class NowPlayingPage(tv: TvActivity) : Page(tv) {
    override val tab = "music-now"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val cover = Cover(tv, 230.dp, 16f.dp)
    private val logo = StationArt(tv, 230.dp, 230.dp)
    private val scene = ImageView(tv).apply { scaleType = ImageView.ScaleType.CENTER_CROP; alpha = 0.9f }
    private val wave = Wave(tv, dark = !look.light)
    private val dot = View(tv)
    private val tag = label(tv, 12f, look.text, true)
    private val title = label(tv, 26f, look.text, true, 2)
    private val by = label(tv, 16f, look.text, true)
    private val album = label(tv, 13f, look.soft)
    private val bar = SeekBar(tv)
    private val since = label(tv, 12f, look.soft)
    private val left = label(tv, 12f, look.soft)
    private val back = Round(tv, R.drawable.i_previous, tr("Zurück", "Previous"), quiet = look.text) { Music.previous() }
    private val toggle = Round(tv, R.drawable.i_pause, tr("Pause", "Pause"), main = true) { Music.toggle() }
    private val forward = Round(tv, R.drawable.i_next, tr("Weiter", "Next"), quiet = look.text) { Music.next() }
    private val mix = Round(tv, R.drawable.i_shuffle, tr("Zufall", "Shuffle"), quiet = look.text) { Music.toggleShuffle() }
    private val again = Round(tv, R.drawable.i_repeat, tr("Wiederholen", "Repeat"), quiet = look.text) { Music.cycleRepeat() }
    private val liked: Round = Round(tv, R.drawable.i_heart, "", quiet = look.text) { like() }
    private val showQueue = Pill(tv, R.drawable.i_queue, tr("Warteschlange", "Queue")) { choose(false) }
    private val showWords = Pill(tv, R.drawable.i_subtitle, tr("Liedtext", "Lyrics")) { choose(true) }
    private val queue = VerticalGridView(tv)
    private val words = ScrollView(tv)
    private val lines = column(tv)
    private val empty = label(tv, 15f, look.soft, lines = 3)
    private val rows = Rows()
    private val right = column(tv)
    private var lyrics = emptyList<Pair<Long, String>>()
    private var lyricsFor = ""
    private var lit = -1
    private var reading = false
    private var kind = 0
    private var known = emptyList<String>()
    private var current = -1
    private val follow: () -> Unit = { paint() }
    private val tick = object : Runnable {
        override fun run() {
            move()
            main.postDelayed(this, 300)
        }
    }

    init {
        val side = column(tv)
        side.clipChildren = false
        frame.put(scene)
        val picture = FrameLayout(tv)
        picture.put(cover, 230.dp, 230.dp)
        picture.put(logo, 230.dp, 230.dp)
        logo.outlineProvider = object : android.view.ViewOutlineProvider() {
            override fun getOutline(view: View, outline: android.graphics.Outline) = outline.setRoundRect(0, 0, view.width, view.height, 16f.dp)
        }
        logo.clipToOutline = true
        side.put(picture, 230.dp, 230.dp)
        val kind = row(tv)
        kind.put(dot, 9.dp, 9.dp)
        kind.put(tag, start = 8.dp)
        side.put(kind, top = 14.dp)
        side.put(title, MATCH, top = 6.dp)
        side.put(by, MATCH, top = 5.dp)
        side.put(album, MATCH, top = 3.dp)
        side.put(wave, 300.dp, 34.dp, top = 12.dp)
        side.put(bar, MATCH, 24.dp, top = 12.dp)
        val times = row(tv)
        times.put(since)
        times.addView(View(tv), LinearLayout.LayoutParams(0, 1, 1f))
        times.put(left)
        side.put(times, MATCH, top = 2.dp).setPadding(8.dp, 0, 8.dp, 0)
        val controls = row(tv)
        controls.clipChildren = false
        listOf(mix, back, toggle, forward, again, liked).forEach { controls.put(it, it.size, it.size, start = if (it === mix) 0 else 8.dp) }
        controls.fence()
        // Rechts aus der Steuerung geht es in die Liste daneben.
        queue.id = View.generateViewId()
        words.id = View.generateViewId()
        again.nextFocusRightId = queue.id
        liked.nextFocusRightId = words.id
        side.put(controls, WRAP, WRAP, top = 12.dp)
        frame.put(side, 316.dp, WRAP, left = 30.dp, top = 34.dp)

        right.clipChildren = false
        val tabs = row(tv)
        tabs.clipChildren = false
        tabs.put(showQueue, WRAP, 38.dp)
        tabs.put(showWords, WRAP, 38.dp)
        tabs.fence()
        right.put(tabs)
        val place = FrameLayout(tv)
        queue.adapter = rows
        queue.setItemSpacing(2.dp)
        queue.clipToPadding = false
        queue.setPadding(0, 6.dp, 0, 40.dp)
        place.put(queue)
        lines.setPadding(4.dp, 10.dp, 4.dp, 220.dp)
        words.addView(lines)
        words.isFocusable = true
        words.isVerticalScrollBarEnabled = false
        // Ausgewählt lässt sich der Text mit hoch und runter lesen.
        words.background = android.graphics.drawable.StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), box(fade(look.text, 0.07f), 10f.dp))
            addState(intArrayOf(), box(0, 10f.dp))
        }
        place.put(words)
        place.put(empty, MATCH, WRAP, top = 14.dp)
        right.put(place, MATCH, MATCH, top = 12.dp)
        right.background = box(if (look.light) 0x99FFFFFF.toInt() else 0x8C0C0F25.toInt(), 22f.dp, fade(look.text, 0.12f))
        right.setPadding(18.dp, 16.dp, 18.dp, 0)
        frame.put(right, MATCH, MATCH, left = 380.dp, top = 40.dp, right = 34.dp, bottom = 26.dp)
        choose(false)
        paint()
    }

    override fun focus() = toggle.requestFocus()

    /** Von rechts nach links geht es zur Steuerung, nicht gleich ins Menü. */
    override fun key(event: KeyEvent): Boolean {
        if (event.keyCode != KeyEvent.KEYCODE_DPAD_LEFT || !right.hasFocus()) return false
        if (showWords.isFocused && !Music.live && !Music.talk) return false
        if (showWords.isFocused || showQueue.isFocused || queue.hasFocus() || words.isFocused) {
            toggle.requestFocus()
            return true
        }
        return false
    }

    override fun shown() {
        tv.stage.show(Music.now, false)
        Music.listen(follow)
        paint()
        main.post(tick)
    }

    override fun hidden() {
        Music.forget(follow)
        main.removeCallbacks(tick)
    }

    private fun choose(lyricsWanted: Boolean) {
        reading = lyricsWanted
        again.nextFocusRightId = if (reading) words.id else queue.id
        showQueue.mark(!reading, false)
        showWords.mark(reading, false)
        queue.visibility = if (reading) View.GONE else View.VISIBLE
        words.visibility = if (reading) View.VISIBLE else View.GONE
        if (reading) loadLyrics() else empty.visibility = if (Music.active) View.GONE else View.VISIBLE
        if (!Music.active) empty.text = tr("Gerade läuft keine Musik.", "No music is playing.")
    }

    private fun paint() {
        val song = Music.now
        title.text = song?.name ?: tr("Keine Musik", "No music")
        val live = Music.live
        // Beim Radio steht groß der laufende Titel, darunter der Interpret und der Sender.
        val (artist, piece) = Radio.parts(if (live) Music.song else "")
        if (live && piece.isNotEmpty()) title.text = piece
        by.text = if (!live) song?.artists.orEmpty() else if (piece.isNotEmpty()) artist else song?.json?.text("tags").orEmpty()
        by.visibility = if (by.text.isEmpty()) View.GONE else View.VISIBLE
        album.text = if (live) listOf(if (piece.isNotEmpty()) song?.name.orEmpty() else tr("Radio", "Radio"), song?.json?.text("countryCode").orEmpty().let { if (it.length == 2) Radio.countryName(it) else song?.json?.text("country").orEmpty() }).filter { it.isNotEmpty() }.joinToString(" · ") else song?.json?.text("Album").orEmpty()
        cover.visibility = if (live) View.GONE else View.VISIBLE
        logo.visibility = if (live) View.VISIBLE else View.GONE
        wave.visibility = logo.visibility
        wave.on = live && Music.playing
        if (live) logo.set(song) else cover.set(song)
        // Hinter dem Radio die Stadt, hinter eigener Musik wie bisher ihr Bild. Im hellen Design wäre die Schrift darauf nicht zu lesen.
        val city = live && !look.light
        if (city && scene.drawable == null) scene.setImageBitmap(Scene.of(false))
        scene.visibility = if (city) View.VISIBLE else View.GONE
        val talk = Music.talk
        if (talk) album.text = song?.let(Podcasts::date).orEmpty()
        tag.text = if (!Music.active) "" else if (!Music.playing) tr("PAUSIERT", "PAUSED") else if (live) "LIVE" else tr("JETZT LÄUFT", "NOW PLAYING")
        dot.background = box(if (Music.playing) (if (live) NowBox.RED else look.accentShown) else fade(look.text, 0.4f), 9f.dp)
        dot.visibility = if (Music.active) View.VISIBLE else View.GONE
        tv.stage.show(if (live) null else song, false)
        // Beim Radio gibt es keine Zeit, kein Vor und Zurück und keine Warteschlange, dafür Liedtext und Lieblingssender.
        val fixed = if (live) View.GONE else View.VISIBLE
        listOf(bar, since, left, back, forward, mix, again, showQueue).forEach { it.visibility = fixed }
        // Podcasts: springen statt blättern, rechts die Beschreibung der Folge.
        if (talk) listOf(mix, again, showQueue).forEach { it.visibility = View.GONE }
        back.set(if (talk) R.drawable.i_replay10 else R.drawable.i_previous, if (talk) tr("10 Sekunden zurück", "Back 10 seconds") else tr("Zurück", "Previous"))
        forward.set(if (talk) R.drawable.i_forward30 else R.drawable.i_next, if (talk) tr("30 Sekunden vor", "Forward 30 seconds") else tr("Weiter", "Next"))
        if (talk) forward.nextFocusRightId = this.words.id else forward.nextFocusRightId = View.NO_ID
        val words = Config.flag("radioLyrics")
        showWords.visibility = if (live && !words) View.GONE else View.VISIBLE
        liked.visibility = if (live) View.VISIBLE else View.GONE
        if (live) {
            val known = Radio.favorites.containsKey(song?.json?.text("id"))
            liked.set(R.drawable.i_heart, if (known) tr("Lieblingssender", "Favorite station") else tr("Merken", "Add to favorites"))
            liked.mark(known)
        }
        val now = if (live) 1 else if (talk) 2 else 0
        if (now != kind) {
            kind = now
            lyricsFor = ""
            showWords.set(R.drawable.i_subtitle, if (talk) tr("Beschreibung", "Description") else tr("Liedtext", "Lyrics"))
            choose(live && words || talk)
            if (live) queue.visibility = View.GONE
        }
        toggle.set(if (Music.playing) R.drawable.i_pause else R.drawable.i_play, if (Music.playing) tr("Pause", "Pause") else tr("Abspielen", "Play"))
        mix.mark(Music.shuffled)
        again.set(if (Music.repeat == Player.REPEAT_MODE_ONE) R.drawable.i_repeat_one else R.drawable.i_repeat, tr("Wiederholen", "Repeat"))
        again.mark(Music.repeat != Player.REPEAT_MODE_OFF)
        // Die Liste nur neu aufbauen, wenn sich die Titel geändert haben, sonst nur die Note umsetzen.
        val ids = Music.queue.map { it.id }
        if (ids != known) {
            known = ids
            current = Music.at
            rows.notifyDataSetChanged()
        } else if (current != Music.at) {
            val was = current
            current = Music.at
            if (was >= 0) rows.notifyItemChanged(was)
            if (current >= 0) rows.notifyItemChanged(current)
        }
        if (!queue.hasFocus() && current >= 0) queue.selectedPosition = current
        if (reading) loadLyrics()
        else empty.visibility = if (Music.active) View.GONE else View.VISIBLE
        if (!Music.active) empty.text = tr("Gerade läuft keine Musik.", "No music is playing.")
        move()
    }

    /** Zeitleiste und Liedtext mitlaufen lassen. */
    private fun move() {
        val length = Music.length
        val at = Music.position
        bar.share = if (length > 0) at.toFloat() / length else 0f
        since.text = clock(at)
        left.text = if (length > 0) clock(length) else ""
        if (reading && lyrics.isNotEmpty() && lyrics[0].first >= 0) {
            val line = lyrics.indexOfLast { it.first <= at }
            if (line != lit) {
                lit = line
                for (index in 0 until lines.childCount) (lines.getChildAt(index) as TextView).setTextColor(if (index == line) look.text else fade(look.text, 0.42f))
                lines.getChildAt(line.coerceAtLeast(0))?.let { shown -> if (!words.isFocused) words.smoothScrollTo(0, (shown.top - words.height / 3).coerceAtLeast(0)) }
            }
        }
    }

    private fun loadLyrics() {
        val song = Music.now
        if (song == null) {
            lines.removeAllViews()
            lyricsFor = ""
            return
        }
        if (Music.live) return loadRadioLyrics()
        if (song.id == lyricsFor) return
        if (Music.talk) {
            lyricsFor = song.id
            lyrics = emptyList()
            lines.removeAllViews()
            val text = song.json.getJSONObject("episode").text("text")
            text.lines().filter { it.isNotBlank() }.forEach { line -> lines.put(label(tv, 16f, look.text, lines = 60).apply { this.text = line.trim(); setLineSpacing(3f.dp, 1f) }, MATCH, top = 8.dp) }
            empty.text = tr("Zu dieser Folge gibt es keine Beschreibung.", "There is no description for this episode.")
            empty.visibility = if (text.isBlank()) View.VISIBLE else View.GONE
            words.isFocusable = text.isNotBlank()
            words.scrollTo(0, 0)
            return
        }
        lyricsFor = song.id
        lines.removeAllViews()
        lit = -1
        words.isFocusable = true
        empty.visibility = View.GONE
        Music.lyrics(song) { found ->
            if (lyricsFor != song.id) return@lyrics
            lyrics = found
            lines.removeAllViews()
            val timed = found.isNotEmpty() && found[0].first >= 0
            found.forEach { (_, text) ->
                lines.put(label(tv, if (timed) 22f else 17f, if (timed) fade(look.text, 0.42f) else look.text, timed, 4).apply { this.text = text.ifEmpty { " " } }, MATCH, top = if (timed) 12.dp else 4.dp)
            }
            empty.text = tr("Für dieses Lied gibt es keinen Liedtext.", "There are no lyrics for this song.")
            empty.visibility = if (found.isEmpty() && reading) View.VISIBLE else View.GONE
            words.scrollTo(0, 0)
            move()
        }
    }

    /** Liedtext zum Titel, den der Sender nennt. Wo das Lied gerade ist, sagt er nicht, darum läuft der Text nicht mit. */
    private fun loadRadioLyrics() {
        val song = Music.song
        val key = "radio|${Music.now?.id}|$song"
        if (key == lyricsFor) return
        lyricsFor = key
        lyrics = emptyList()
        lit = -1
        lines.removeAllViews()
        // Wer gerade liest, landet beim Wechsel des Liedes auf „Liedtext“ statt irgendwo.
        if (words.isFocused) showWords.requestFocus()
        words.isFocusable = false
        empty.visibility = View.VISIBLE
        if (song.isEmpty()) {
            empty.text = tr("Dieser Sender nennt gerade keinen Titel. Sobald er einen schickt, erscheint hier der Liedtext.", "This station is not naming a song right now. As soon as it does, the lyrics show up here.")
            return
        }
        empty.text = tr("Suche Liedtext …", "Looking for lyrics …")
        Radio.lyrics(song) { text ->
            if (lyricsFor != key) return@lyrics
            if (text.isNullOrEmpty()) {
                empty.text = if (text == null) tr("Das Verzeichnis für Liedtexte antwortet gerade nicht.", "The lyrics directory is not responding right now.") else tr("Für dieses Lied gibt es keinen Liedtext.", "There are no lyrics for this song.")
                return@lyrics
            }
            empty.visibility = View.GONE
            text.lines().forEach { line -> lines.put(label(tv, 18f, look.text, lines = 4).apply { this.text = line.ifEmpty { " " } }, MATCH, top = 4.dp) }
            words.isFocusable = true
            words.scrollTo(0, 0)
        }
    }

    /** Den laufenden Sender merken oder vergessen. */
    private fun like() {
        val station = Music.now?.takeIf { it.type == Music.RADIO } ?: return
        Radio.favorite(tv, station, !Radio.favorites.containsKey(station.json.text("id"))) { paint() }
    }

    private inner class Rows : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        override fun getItemCount() = Music.queue.size

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val row = TrackRow(parent.context)
            row.layoutParams = RecyclerView.LayoutParams(MATCH, 52.dp)
            val holder = object : RecyclerView.ViewHolder(row) {}
            row.setOnClickListener { holder.bindingAdapterPosition.takeIf { it >= 0 }?.let(Music::jump) }
            row.setOnLongClickListener {
                val at = holder.bindingAdapterPosition
                Music.queue.getOrNull(at)?.let { song -> tv.queueMenu(song, at) }
                true
            }
            return holder
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            (holder.itemView as TrackRow).bind(Music.queue[position], "${position + 1}", true, position == Music.at)
        }
    }
}

/** Bereich „Musik“ ohne Musikbibliothek am Server: sagen, woran es liegt und wie man sie anlegt. */
class MusicEmptyPage(tv: TvActivity, tabs: Tabs? = null) : Page(tv) {
    override val tab = "music"
    private val look = Look.now
    private val admin = tv.me.optBoolean("admin")
    private val create = Pill(tv, R.drawable.i_add, tr("Musikbibliothek anlegen", "Add a music library"), primary = true) { tv.web("#/dashboard/libraries") }
    override val view: View = FrameLayout(tv).apply {
        val words = column(tv)
        words.clipChildren = false
        words.put(ImageView(tv).apply { setImageResource(R.drawable.i_music); imageTintList = android.content.res.ColorStateList.valueOf(look.accentShown) }, 56.dp, 56.dp)
        words.put(label(tv, 30f, look.text, true).apply { text = tr("Musik", "Music") }, top = 18.dp)
        words.put(label(tv, 17f, look.soft, lines = 4).apply {
            text = tr("Auf diesem Server gibt es noch keine Musik.", "There is no music on this server yet.") + "\n" + if (admin) {
                tr("Lege in Jellyfin eine Bibliothek vom Typ „Musik“ an, dann erscheinen hier deine Alben, Interpreten und Playlists.", "Add a library of the type “Music” in Jellyfin, and your albums, artists and playlists will show up here.")
            } else {
                tr("Sobald ein Administrator eine Musikbibliothek anlegt, erscheinen hier Alben, Interpreten und Playlists.", "As soon as an administrator adds a music library, albums, artists and playlists will show up here.")
            }
        }, 560.dp, top = 10.dp)
        if (admin) words.put(create, WRAP, 40.dp, top = 26.dp)
        put(words, WRAP, WRAP, left = 60.dp, top = if (tabs == null) 120.dp else 130.dp)
        if (tabs != null) {
            val bar = row(tv)
            bar.clipChildren = false
            bar.addView(label(tv, 24f, look.text, true).apply { text = tr("Musik", "Music") }, LinearLayout.LayoutParams(WRAP, WRAP))
            tabs.into(bar)
            put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        }
    }

    override fun shown() = tv.stage.show(null, false)

    override fun focus() = if (admin) create.requestFocus() else false
}
