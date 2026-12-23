package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.annotation.OptIn
import androidx.core.graphics.ColorUtils
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.text.DateFormat
import java.util.Date

/** Sendungen der öffentlich-rechtlichen Sender (Verzeichnis MediathekViewWeb über das Plugin). */
object Mediathek {
    private val names = mapOf("ARTE.DE" to "ARTE", "ZDF-tivi" to "ZDFtivi", "3Sat" to "3sat", "PHOENIX" to "phoenix", "Funk.net" to "funk")
    private val colors = mapOf(
        "ARD" to 0x0a4a9c, "ZDF" to 0xe8641b, "ZDFneo" to 0x1b9e9b, "ZDFinfo" to 0xb3202c, "ZDF-tivi" to 0x3f9b1f, "ARTE.DE" to 0xe8451a, "3Sat" to 0xb01f2e, "KiKA" to 0x1c8fd6,
        "ONE" to 0x7a2f9a, "PHOENIX" to 0x3c5a78, "ORF" to 0xc2202f, "SRF" to 0xa81220, "tagesschau24" to 0x0b3f86, "Funk.net" to 0x3a3a3a,
    )

    fun channel(name: String) = names[name] ?: name

    fun color(name: String): Int = (colors[name] ?: run {
        var hue = 0
        name.forEach { hue = (hue * 31 + it.code) % 360 }
        ColorUtils.HSLToColor(floatArrayOf(hue.toFloat(), 0.55f, 0.36f))
    }) or (0xFF shl 24)

    fun date(item: JSONObject): String = item.optLong("date").let { if (it <= 0) "" else DateFormat.getDateInstance(DateFormat.MEDIUM, Texts.locale).format(Date(it * 1000)) }

    /** Die Karte, deren Video gerade offen ist; der Player trägt seine Stelle hier ein. */
    var open: JSONObject? = null
}

/** Karte einer Sendung: Farbe des Senders, darauf der Name der Sendung; darüber legt sich das Titelbild, wenn der Sender eines nennt. */
@SuppressLint("ViewConstructor")
class MediaCard(context: Context, wide: Int, high: Int) : LinearLayout(context) {
    private val frame = FrameLayout(context)
    private val art = Ground(context)
    private val channel = badge()
    private val topic = label(context, 17f, Color.WHITE, true, 2).apply { gravity = Gravity.CENTER; setShadowLayer(4f.dp, 0f, 1f.dp, 0x88000000.toInt()) }
    private val image = Still(context)
    private val length = badge()
    private val heart = ImageView(context).apply { setImageResource(R.drawable.i_heart); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); background = box(0x99000000.toInt(), 20f.dp); setPadding(4.dp, 4.dp, 4.dp, 4.dp) }
    private val line = Progress(context)
    private val name = label(context, 13f, Look.now.text, true)
    private val sub = label(context, 11f, Look.now.soft)

    private fun badge() = label(context, 10f, Color.WHITE, true).apply { background = box(0x99000000.toInt(), 5f.dp); setPadding(6.dp, 3.dp, 6.dp, 3.dp) }

    private inner class Still(context: Context) : ImageView(context), Frame {
        @Volatile
        override var wanted: String? = null

        init {
            scaleType = ScaleType.CENTER_CROP
        }

        override fun show(picture: Picture?) {
            setImageBitmap(picture?.bitmap)
            topic.visibility = if (picture == null) View.VISIBLE else View.INVISIBLE
        }
    }

    private class Ground(context: Context) : View(context) {
        private val paint = Paint()
        var color = 0
            set(value) {
                field = value
                build()
                invalidate()
            }
        private var base: Shader? = null
        private var light: Shader? = null

        private fun build() {
            if (width == 0) return
            base = android.graphics.LinearGradient(0f, 0f, width.toFloat(), height.toFloat(), color, ColorUtils.blendARGB(color, 0xFF07060D.toInt(), 0.58f), Shader.TileMode.CLAMP)
            light = RadialGradient(width.toFloat(), 0f, width * 0.7f, 0x3DFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP)
        }

        override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) = build()

        override fun onDraw(canvas: Canvas) = listOf(base, light).forEach { paint.shader = it; canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint) }
    }

    init {
        orientation = VERTICAL
        isFocusable = true
        isClickable = true
        isLongClickable = true
        clipChildren = false
        frame.isDuplicateParentStateEnabled = true
        frame.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, view.width, view.height, 12f.dp)
        }
        frame.clipToOutline = true
        frame.put(art)
        frame.put(image)
        frame.put(topic, MATCH, WRAP, Gravity.CENTER, left = 14.dp, right = 14.dp)
        frame.put(channel, WRAP, WRAP, left = 8.dp, top = 8.dp)
        frame.put(length, WRAP, WRAP, Gravity.BOTTOM or Gravity.END, right = 8.dp, bottom = 9.dp)
        frame.put(heart, 22.dp, 22.dp, Gravity.TOP or Gravity.END, top = 7.dp, right = 7.dp)
        frame.put(line, MATCH, 4.dp, Gravity.BOTTOM)
        frame.foreground = StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), box(0, 12f.dp, Color.WHITE, 3.dp))
            addState(intArrayOf(), GradientDrawable())
        }
        put(frame, wide, high)
        put(name, MATCH, top = 6.dp)
        put(sub, MATCH, top = 2.dp)
    }

    override fun onFocusChanged(gained: Boolean, direction: Int, previously: android.graphics.Rect?) {
        super.onFocusChanged(gained, direction, previously)
        frame.animate().scaleX(if (gained) 1.05f else 1f).scaleY(if (gained) 1.05f else 1f).setDuration(if (Look.now.calm) 0 else 130).start()
    }

    fun bind(entry: JSONObject) {
        val item = entry.getJSONObject("item")
        art.color = Mediathek.color(item.text("channel"))
        channel.text = Mediathek.channel(item.text("channel"))
        topic.text = item.text("topic").ifEmpty { item.text("title") }
        Images.into(image, item.text("page").takeIf { it.isNotEmpty() }?.let { Images.PAGE + it })
        val seconds = item.optLong("length")
        length.text = Podcasts.span(seconds)
        length.visibility = if (seconds > 0) VISIBLE else GONE
        name.text = item.text("title")
        sub.text = listOf(item.text("topic"), Mediathek.date(item)).filter { it.isNotEmpty() }.joinToString(" · ")
        heart.visibility = if (entry.optBoolean("saved")) VISIBLE else GONE
        val at = entry.optLong("position")
        line.visibility = if (at > 0 && seconds > 0) VISIBLE else GONE
        line.share = if (seconds > 0) at.toFloat() / seconds else 0f
        contentDescription = "${name.text}, ${channel.text}, ${sub.text}"
    }
}

/** Menüpunkt „Mediatheken“: Rubriken, Sender, Suche und Merkliste. */
class MediathekPage(tv: TvActivity) : Page(tv) {
    override val tab = "mediathek"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val chips = row(tv)
    private val strip = HorizontalScrollView(tv)
    private val pills = ArrayList<Pill>()
    private val grid = Grid(tv, 4) { pills[at] }
    private val keyboard = Keyboard(tv) { later() }
    private val hint = label(tv, 16f, look.soft, lines = 4)
    private val spinner = ProgressBar(tv)
    private val wide = (tv.resources.displayMetrics.widthPixels - 100.dp - 3 * 14.dp) / 4
    private val cards = Cards()
    private var channel = ""
    private var channels = emptyList<String>()
    private val station: Pill = Pill(tv, R.drawable.i_tv, tr("Alle Sender", "All channels"), hint = tr("TV-Sender", "TV channel")) { chooseChannel() }
    private var at = 0
    private var run = 0
    private var next = 0
    private var stale = false
    private var fresh = true
    private val ask = Runnable { search() }
    private val searching get() = parts[at].first == "search"

    private val parts = listOf(
        Triple("resume", tr("Weiterschauen", "Continue watching"), R.drawable.i_clock), Triple("saved", tr("Gemerkt", "Saved"), R.drawable.i_heart),
        Triple("new", tr("Neu", "New"), R.drawable.i_new), Triple("search", tr("Suchen", "Search"), R.drawable.i_search),
    ) + if (Kids.active) emptyList() else listOf(
        Triple("movies", tr("Filme", "Movies"), 0), Triple("crime", tr("Krimis", "Crime"), 0), Triple("docs", tr("Dokus", "Documentaries"), 0),
        Triple("news", tr("Nachrichten", "News"), 0), Triple("culture", tr("Kultur", "Culture"), 0), Triple("kids", tr("Kinder", "Kids"), 0),
    )

    init {
        frame.put(label(tv, 24f, look.text, true).apply { text = tr("Mediatheken", "Media libraries") }, WRAP, WRAP, left = 16.dp, top = 38.dp)
        chips.clipChildren = false
        chips.setPadding(8.dp, 4.dp, 40.dp, 4.dp)
        parts.forEachIndexed { index, (_, name, icon) ->
            val pill = Pill(tv, icon, name) { choose(index) }
            pills.add(pill)
            chips.addView(pill, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
            if (index == 3) chips.addView(station, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
        }
        chips.fence()
        strip.isHorizontalScrollBarEnabled = false
        strip.clipChildren = false
        strip.addView(chips)
        frame.put(strip, MATCH, 44.dp, top = 80.dp)
        grid.adapter = cards
        frame.put(grid, top = 126.dp)
        keyboard.hint = tr("Sendung suchen", "Search programmes")
        keyboard.visibility = View.GONE
        frame.put(keyboard, WRAP, WRAP, left = 8.dp, top = 136.dp)
        frame.put(hint, 560.dp, WRAP, top = 146.dp)
        frame.put(spinner, 36.dp, 36.dp, top = 146.dp)
        hint.visibility = View.GONE
        background({ Api.get("Skyfin/mediathek/mine", Podcasts.child) }) { answer ->
            choose(if (answer.getOrNull()?.list("resume").orEmpty().isNotEmpty()) 0 else 2)
        }
        work.execute { runCatching { Api.array("Skyfin/mediathek/channels", Podcasts.child).let { all -> List(all.length()) { all.optString(it) } } }.getOrNull()?.let { main.post { channels = it } } }
    }

    override fun focus(): Boolean {
        if (fresh) return false
        if (searching && cards.items.isEmpty()) return keyboard.focus()
        return (cards.itemCount > 0 && grid.requestFocus()) || pills[at].requestFocus()
    }

    override fun shown() {
        tv.stage.show(null, false)
        if (!stale) return
        stale = false
        // Aus dem Player zurück: die Karte zeigt die neue Stelle.
        Mediathek.open = null
        cards.notifyItemRangeChanged(0, cards.itemCount, Unit)
    }

    override fun hidden() = main.removeCallbacks(ask)

    override fun key(event: KeyEvent) = searching && keyboard.key(event)

    override fun back() = searching && grid.hasFocus() && keyboard.focus()

    private fun choose(index: Int) {
        at = index
        run++
        next = 0
        pills.forEachIndexed { i, pill -> pill.mark(i == index, false) }
        if (searching && pills[index].isFocused) keyboard.post { if (searching) keyboard.focus() }
        keyboard.visibility = if (searching) View.VISIBLE else View.GONE
        (grid.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 304.dp else 0
        grid.columns = if (searching) 2 else 4
        listOf(hint, spinner).forEach { (it.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 320.dp else 16.dp }
        frame.requestLayout()
        cards.set(emptyList())
        when (val key = parts[index].first) {
            "resume", "saved" -> load(if (key == "resume") tr("Hier stehen Sendungen, die du angefangen hast.", "Programmes you have started appear here.") else tr("Noch nichts gemerkt. Halte bei einer Sendung OK gedrückt oder drück die Menütaste, um sie zu merken.", "Nothing saved yet. Long-press OK or press the menu key on a programme to save it.")) {
                Api.get("Skyfin/mediathek/mine", Podcasts.child).list(key) to 0
            }
            "search" -> search()
            else -> fetch("kind" to key)
        }
    }

    private fun chooseChannel() {
        if (channels.isEmpty()) return tv.toast(tr("Das Verzeichnis der Mediatheken antwortet gerade nicht.", "The media library directory is not responding right now."))
        tv.choose(tr("TV-Sender", "TV channel"), listOf(tr("Alle Sender", "All channels")) + channels.map(Mediathek::channel), channels.indexOf(channel) + 1) { picked ->
            channel = if (picked == 0) "" else channels[picked - 1]
            station.set(R.drawable.i_tv, if (channel.isEmpty()) tr("Alle Sender", "All channels") else Mediathek.channel(channel), tr("TV-Sender", "TV channel"))
            // Die Merkliste gilt für alle Sender; wer einen wählt, will dessen Sendungen sehen.
            choose(if (at < 2) 2 else at)
        }
    }

    private fun later() {
        main.removeCallbacks(ask)
        main.postDelayed(ask, 450)
    }

    private fun search() {
        if (!searching) return
        val text = keyboard.text.trim()
        run++
        cards.set(emptyList())
        if (text.length < 2) return say(tr("Tippe den Namen einer Sendung.", "Type the name of a programme."))
        fetch("q" to text)
    }

    private fun fetch(what: Pair<String, String>, offset: Int = 0) {
        more = { fetch(what, next) }
        val from = channel
        load(tr("Keine Sendungen gefunden.", "No programmes found."), offset > 0) {
            val answer = Api.get("Skyfin/mediathek/items", what, "channel" to from.ifEmpty { null }, "offset" to offset, Podcasts.child)
            answer.list("items") to answer.optInt("next")
        }
    }

    private var more: (() -> Unit)? = null
    private var loading = false

    private fun say(text: String) {
        spinner.visibility = View.GONE
        hint.text = text
        hint.visibility = View.VISIBLE
    }

    private fun load(empty: String, further: Boolean = false, task: () -> Pair<List<JSONObject>, Int>) {
        val mine = ++run
        loading = true
        hint.visibility = View.GONE
        spinner.visibility = if (further) View.GONE else View.VISIBLE
        background(task) { answer ->
            if (mine != run) return@background
            loading = false
            // Beim Öffnen des Bereichs steht die Auswahl gleich auf dem ersten Eintrag.
            if (fresh) grid.post { tv.claim(this) }
            fresh = false
            spinner.visibility = View.GONE
            val (found, after) = answer.getOrNull() ?: run {
                if (!further) say(tr("Das Verzeichnis der Mediatheken antwortet gerade nicht.", "The media library directory is not responding right now."))
                return@background
            }
            next = after
            if (further) cards.add(found) else {
                cards.set(found)
                grid.selectedPosition = 0
            }
            if (cards.itemCount == 0) say(empty)
        }
    }

    private fun play(entry: JSONObject, again: Boolean = false) = tv.inTime {
        if (again) entry.put("position", 0)
        Mediathek.open = entry
        stale = true
        tv.startActivity(Intent(tv, MediathekActivity::class.java))
    }

    private fun menuFor(entry: JSONObject) {
        val item = entry.getJSONObject("item")
        val saved = entry.optBoolean("saved")
        val list = ArrayList<Pair<String, () -> Unit>>()
        val begun = entry.optLong("position") > 0
        list.add((if (begun) tr("Fortsetzen", "Resume") else tr("Abspielen", "Play")) to { play(entry) })
        if (begun) list.add(tr("Von Anfang an", "From the beginning") to { play(entry, true) })
        list.add((if (saved) tr("Nicht mehr merken", "Remove from saved") else tr("Merken", "Save")) to {
            background({ Api.request("POST", "${Api.server}/Skyfin/mediathek/${if (saved) "forget" else "mine"}", item) }) { answer ->
                if (answer.isFailure) return@background tv.toast(tr("Das hat nicht geklappt.", "That did not work."))
                entry.put("saved", !saved)
                tv.toast(if (saved) tr("Entfernt.", "Removed.") else tr("Gemerkt.", "Saved."))
                cards.notifyItemRangeChanged(0, cards.itemCount, Unit)
            }
        })
        if (item.text("text").isNotEmpty()) list.add(tr("Beschreibung", "Description") to { android.app.AlertDialog.Builder(tv).setTitle(item.text("title")).setMessage(item.text("text")).setPositiveButton(android.R.string.ok, null).show() })
        tv.choose(item.text("title"), list.map { it.first }, -1) { list[it].second() }
    }

    private inner class Cards : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        val items = ArrayList<JSONObject>()

        @SuppressLint("NotifyDataSetChanged")
        fun set(found: List<JSONObject>) {
            items.clear()
            items.addAll(found)
            notifyDataSetChanged()
        }

        fun add(found: List<JSONObject>) {
            // Kommt zwischendurch Neues dazu, verschiebt sich die Liste; Doppelte weglassen.
            val known = items.map { it.getJSONObject("item").text("id") }.toHashSet()
            val fresh = found.filter { it.getJSONObject("item").text("id") !in known }
            val start = items.size
            items.addAll(fresh)
            notifyItemRangeInserted(start, fresh.size)
        }

        override fun getItemCount() = items.size

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val card = MediaCard(parent.context, wide, wide * 9 / 16)
            card.layoutParams = RecyclerView.LayoutParams(wide, WRAP)
            val holder = object : RecyclerView.ViewHolder(card) {}
            card.setOnClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let { play(it) } }
            card.setOnLongClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let(::menuFor) != null }
            return holder
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            (holder.itemView as MediaCard).bind(items[position])
            if (position >= items.size - 8 && next > 0 && !loading) more?.let { holder.itemView.post { if (next > 0 && !loading) it() } }
        }
    }
}

/** Spielt eine Sendung direkt vom Sender. Links und rechts springen, OK hält an. */
@OptIn(UnstableApi::class)
class MediathekActivity : Activity() {
    private var player: ExoPlayer? = null
    private lateinit var entry: JSONObject
    private lateinit var item: JSONObject
    private lateinit var top: LinearLayout
    private lateinit var bottom: LinearLayout
    private lateinit var bar: SeekBar
    private lateinit var since: android.widget.TextView
    private lateinit var left: android.widget.TextView
    private lateinit var symbol: ImageView
    private lateinit var wait: ProgressBar
    private var small = false
    private var ended = false
    private var excerpt = false
    private val hide = Runnable { if (player?.isPlaying == true) controls(false) }
    private val beat = object : Runnable {
        override fun run() {
            move()
            main.postDelayed(this, 500)
        }
    }
    private val report = object : Runnable {
        override fun run() {
            tell()
            main.postDelayed(this, 10_000)
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        entry = Mediathek.open ?: return finish()
        item = entry.getJSONObject("item")
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val frame = FrameLayout(this)
        frame.setBackgroundColor(Color.BLACK)
        val view = PlayerView(this).apply { useController = false; isFocusable = false }
        frame.put(view)
        top = column(this)
        top.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xCC000000.toInt(), 0))
        top.setPadding(40.dp, 28.dp, 40.dp, 50.dp)
        top.put(label(this, 22f, Color.WHITE, true).apply { text = item.text("title") }, MATCH)
        top.put(label(this, 14f, 0xCCFFFFFF.toInt()).apply { text = listOf(Mediathek.channel(item.text("channel")), item.text("topic"), Mediathek.date(item)).filter { it.isNotEmpty() }.joinToString(" · ") }, MATCH, top = 5.dp)
        frame.put(top, MATCH, WRAP)
        bottom = row(this)
        bottom.background = GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, intArrayOf(0xCC000000.toInt(), 0))
        bottom.setPadding(40.dp, 50.dp, 40.dp, 28.dp)
        symbol = ImageView(this).apply { setImageResource(R.drawable.i_pause); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE) }
        bar = SeekBar(this, dark = true).apply { isFocusable = false }
        since = label(this, 14f, Color.WHITE, true)
        left = label(this, 14f, Color.WHITE, true)
        bottom.put(symbol, 26.dp, 26.dp)
        bottom.put(since, start = 14.dp)
        bottom.addView(bar, LinearLayout.LayoutParams(0, 24.dp, 1f).apply { marginStart = 8.dp; marginEnd = 8.dp })
        bottom.put(left)
        frame.put(bottom, MATCH, WRAP, Gravity.BOTTOM)
        wait = ProgressBar(this)
        frame.put(wait, 48.dp, 48.dp, Gravity.CENTER)
        setContentView(frame)

        val http = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true).setUserAgent("Skyfin")
        val made = ExoPlayer.Builder(this).setMediaSourceFactory(DefaultMediaSourceFactory(this).setDataSourceFactory(http))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true).build()
        player = made
        view.player = made
        made.addListener(Events())
        load(item.text("video"), entry.optLong("position") * 1000)
        main.post(beat)
        main.postDelayed(report, 10_000)
    }

    private fun load(address: String, start: Long) {
        val p = player ?: return
        p.setMediaItem(MediaItem.fromUri(address), start)
        p.prepare()
        p.playWhenReady = true
    }

    private inner class Events : Player.Listener {
        override fun onPlaybackStateChanged(state: Int) {
            wait.visibility = if (state == Player.STATE_BUFFERING) View.VISIBLE else View.GONE
            // Manche Einträge führen nur zu einem Ausschnitt; das ist dann keine gesehene Sendung.
            val whole = player?.duration ?: 0
            if (state == Player.STATE_READY && !excerpt && whole > 0 && item.optLong("length") >= 300 && whole < item.optLong("length") * 500) {
                excerpt = true
                android.widget.Toast.makeText(this@MediathekActivity, tr("Der Sender liefert hier nur einen kurzen Ausschnitt.", "The broadcaster only provides a short excerpt here."), android.widget.Toast.LENGTH_LONG).show()
            }
            if (state == Player.STATE_ENDED) {
                ended = true
                finish()
            }
        }

        override fun onIsPlayingChanged(playing: Boolean) {
            symbol.setImageResource(if (playing) R.drawable.i_pause else R.drawable.i_play)
            if (isFinishing) return
            tell()
            controls(true)
        }

        override fun onPlayerError(error: PlaybackException) {
            val p = player ?: return
            // Erst die kleinere Fassung versuchen, dann aufgeben.
            if (!small && item.text("small").isNotEmpty()) {
                small = true
                return load(item.text("small"), maxOf(p.currentPosition, 0))
            }
            android.widget.Toast.makeText(this@MediathekActivity, tr("Diese Sendung lässt sich nicht abspielen. Vielleicht ist sie abgelaufen, oder es gibt sie nur in einem anderen Land.", "This programme cannot be played. It may have expired or only be available in another country."), android.widget.Toast.LENGTH_LONG).show()
            finish()
        }
    }

    private fun move() {
        val p = player ?: return
        val whole = p.duration.takeIf { it > 0 } ?: (item.optLong("length") * 1000)
        bar.share = if (whole > 0) p.currentPosition.toFloat() / whole else 0f
        since.text = clock(p.currentPosition)
        left.text = if (whole > 0) clock(whole) else ""
    }

    private fun controls(on: Boolean) {
        main.removeCallbacks(hide)
        listOf(top, bottom).forEach { it.animate().alpha(if (on) 1f else 0f).setDuration(180).start() }
        if (on) main.postDelayed(hide, 3500)
    }

    /** Stelle merken; so zählt das Schauen auch zur Bildschirmzeit. Ist sie um, sagt der Server es hier. */
    private fun tell() {
        val p = player ?: return
        // Solange noch nichts geladen ist, gilt die alte Stelle.
        if (!excerpt && p.playbackState != Player.STATE_IDLE && p.duration > 0) entry.put("position", if (ended) 0 else p.currentPosition / 1000)
        val seconds = if (ended && !excerpt) maxOf(item.optLong("length"), p.duration / 1000) else entry.optLong("position")
        val body = JSONObject().put("item", item).put("position", seconds).put("playing", p.isPlaying && !isFinishing)
        reports.execute {
            val blocked = runCatching { Api.post("Skyfin/mediathek/progress", body).optBoolean("blocked") }.getOrDefault(false)
            // Die Sperre selbst zeigt die Seite dahinter.
            if (blocked) main.post { if (!isFinishing) finish() }
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val p = player ?: return super.dispatchKeyEvent(event)
        fun jump(by: Long) = p.seekTo((p.currentPosition + by).coerceIn(0, maxOf(p.duration - 1000, 0)))
        val run: () -> Unit = when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> { { if (event.repeatCount == 0) if (p.isPlaying) p.pause() else p.play() } }
            KeyEvent.KEYCODE_MEDIA_PLAY -> { { p.play() } }
            KeyEvent.KEYCODE_MEDIA_PAUSE -> { { p.pause() } }
            KeyEvent.KEYCODE_MEDIA_STOP -> { { finish() } }
            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> { { jump(-10_000) } }
            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_NEXT -> { { jump(if (event.repeatCount > 6) 60_000 else 30_000) } }
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_MENU -> { {} }
            else -> return super.dispatchKeyEvent(event)
        }
        if (event.action == KeyEvent.ACTION_DOWN) {
            if (p.duration > 0 || event.keyCode == KeyEvent.KEYCODE_MEDIA_STOP) run()
            move()
            controls(true)
        }
        return true
    }

    override fun onStop() {
        super.onStop()
        main.removeCallbacks(beat)
        main.removeCallbacks(report)
        main.removeCallbacks(hide)
        player?.pause()
        if (!isFinishing) finish()
        tell()
        player?.release()
        player = null
    }

    private companion object {
        /** Eine Reihe für alle Meldungen, damit keine die andere überholt. */
        val reports: java.util.concurrent.ExecutorService = java.util.concurrent.Executors.newSingleThreadExecutor { Thread(it, "mediathek").apply { priority = Thread.NORM_PRIORITY - 1 } }
    }
}
