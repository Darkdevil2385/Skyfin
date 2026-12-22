package io.github.darkdevil2385.skyfin.tv

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/**
 * Langsames Heranzoomen eines Bildes, 10 % in zehn Sekunden. Nur jedes zweite Bild wird gezeichnet:
 * Der Unterschied ist nicht zu sehen, und der Stick behält Luft für alles andere.
 */
private class Drift(private val draw: () -> Unit) {
    private var even = false
    private val moving = ValueAnimator.ofFloat(1f, 1.1f).apply {
        duration = 10_000
        interpolator = android.view.animation.LinearInterpolator()
        addUpdateListener { even = !even; if (even) draw() }
    }
    val size get() = if (moving.isStarted || moving.animatedFraction > 0) moving.animatedValue as Float else 1f

    fun start() {
        stop()
        if (Look.now.zoom) moving.start()
    }

    /** Anhalten, ohne dass das Bild zurückspringt. */
    fun hold() = moving.pause()
    fun go() = moving.resume()
    fun stop() = moving.cancel()
}

/** Der Hintergrund hinter allen Seiten: Grundfarbe, die Farben des gezeigten Titels und, wo gewünscht, sein Bild. */
class Stage(context: Context) : View(context), Frame {
    private val pace = if (Look.now.calm) 0L else 320L
    @Volatile
    override var wanted: String? = null
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val whole = Rect()
    private val upper = Rect()
    private var now: Picture? = null
    private var glow: Bitmap? = null
    private var old: Picture? = null
    private var oldGlow: Bitmap? = null
    private var mix = 1f
    private var strength = 1f
    private val dimming = ValueAnimator().apply { duration = 220; addUpdateListener { strength = it.animatedValue as Float; invalidate() } }
    private var pictured = false
    private val fading = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = pace
        addUpdateListener { mix = it.animatedValue as Float; invalidate() }
    }

    private var moves = false
    private val drift = Drift { invalidate() }
    private val late = Runnable { if (now != null) change(null, null, true) }

    /** [home]: hinter dem Kopf der Startseite; dort gelten Unschärfe und Zoom aus den Einstellungen. */
    fun show(item: Item?, picture: Boolean, home: Boolean = false) {
        val look = Look.now
        pictured = picture && look.pictures
        moves = home
        removeCallbacks(late)
        if (item == null || !look.pictures && !look.colorful) return Images.into(this, null)
        // Lädt das neue Bild länger, verschwindet das alte: Es gehört zu einem anderen Titel.
        postDelayed(late, 450)
        // Zählen nur die Farben, genügt ein winziges Bild.
        if (!pictured) return Images.into(this, item.backdrop(320, 180), TINT, keep = true)
        Images.into(this, item.backdrop(1280, 720), if (home) HOME else SHAPE, keep = true)
    }

    fun hold(on: Boolean) = if (on) drift.hold() else drift.go()

    /** Stehen Reihen über dem Bild, tritt es zurück. */
    fun dim(on: Boolean) = strong(if (on) 0.3f else 1f)

    private fun strong(goal: Float) {
        dimming.cancel()
        if (strength == goal) return
        dimming.setFloatValues(strength, goal)
        dimming.start()
    }

    /** Der Kopf der Startseite hat das Bild schon geladen, hier zählen nur seine Farben. */
    fun tint(colors: IntArray?) {
        wanted = null
        pictured = false
        removeCallbacks(late)
        change(null, colors)
    }

    override fun show(picture: Picture?) {
        removeCallbacks(late)
        change(picture.takeIf { pictured }, picture?.colors)
        if (moves && now != null) drift.start()
    }

    private fun change(picture: Picture?, colors: IntArray?, keep: Boolean = false) {
        drift.stop()
        old = now
        oldGlow = glow
        now = picture
        glow = if (keep) glow else if (colors == null || !Look.now.colorful) null else glow(colors)
        fading.cancel()
        fading.start()
    }

    override fun onSizeChanged(w: Int, h: Int, oldW: Int, oldH: Int) {
        whole.set(0, 0, w, h)
        upper.set(0, 0, w, h * 8 / 10)
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(Look.now.background)
        fun layer(bitmap: Bitmap?, place: Rect, strength: Float) {
            if (bitmap == null || strength <= 0) return
            paint.alpha = (strength * 255).toInt()
            canvas.drawBitmap(bitmap, null, place, paint)
        }
        if (mix < 1) {
            layer(oldGlow, whole, 1f)
            layer(old?.bitmap, upper, (1 - mix) * strength)
        }
        layer(glow, whole, mix)
        val size = drift.size
        near.set(width - (width * size).toInt(), 0, width, (upper.bottom * size).toInt())
        layer(now?.bitmap, near, mix * strength)
    }

    private val near = Rect()

    companion object {
        /** Vier weiche Lichtkegel, klein gezeichnet und groß gezogen: sieht gleich aus und kostet fast nichts. */
        fun glow(colors: IntArray, base: Int = Look.now.background): Bitmap {
            val w = 160
            val h = 90
            val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(base)
            val light = Paint(Paint.DITHER_FLAG)
            fun cone(x: Float, y: Float, color: Int) {
                light.shader = RadialGradient(x, y, w * 0.8f, color, color and 0xFFFFFF, Shader.TileMode.CLAMP)
                canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), light)
            }
            cone(0f, 0f, colors[1])
            cone(w.toFloat(), h.toFloat(), colors[0])
            cone(0f, h.toFloat(), base)
            cone(w.toFloat(), 0f, colors[2])
            return bitmap
        }

        private fun shape(soft: Boolean) = Shape(1280, 576, 0.2f, floatArrayOf(0f, 0.1f, 0.35f, 0.32f, 0.7f, 0.92f, 1f, 1f), floatArrayOf(0f, 1f, 0.4f, 1f, 1f, 0f), 0.9f, soft)
        val SHAPE = shape(false)
        val HOME = shape(true)
        private val TINT = Shape(96, 54, 0f, floatArrayOf(), floatArrayOf())
    }
}

/** Bildfeld für Logos: meldet, ob es eines gibt, damit sonst der Name erscheint. */
@SuppressLint("ViewConstructor")
class Logo(context: Context, private val instead: TextView) : ImageView(context), Frame {
    @Volatile
    override var wanted: String? = null
    private var pending = false

    init {
        scaleType = ScaleType.FIT_START
    }

    fun set(item: Item) {
        instead.text = item.title
        val url = if (Config.now.optBoolean("showLogos", true)) item.logo(560, 180) else null
        pending = url != null
        instead.visibility = if (url == null) VISIBLE else GONE
        Images.into(this, url)
        pending = false
    }

    override fun show(picture: Picture?) {
        setImageBitmap(picture?.bitmap)
        visibility = if (picture == null) GONE else VISIBLE
        instead.visibility = if (picture == null && !pending) VISIBLE else GONE
    }
}

/** Wertungen von IMDb und Rotten Tomatoes. Das Plugin merkt sie sich, hier kommen nur die Zahlen an. */
object Ratings {
    private val known = ConcurrentHashMap<String, JSONObject>()

    fun of(item: Item) = known[item.id]

    fun load(item: Item, done: (JSONObject) -> Unit) {
        val imdb = item.json.optJSONObject("ProviderIds")?.text("Imdb").orEmpty()
        if (!Config.flag("externalRatings") || item.type !in setOf("Movie", "Series") || !Regex("tt\\d{3,10}").matches(imdb)) return
        background({ Api.get("Skyfin/ratings", "imdb" to imdb) }) { answer ->
            answer.getOrNull()?.takeIf { !it.has("error") }?.let { known[item.id] = it; done(it) }
        }
    }
}

/** Jahr, Dauer, Freigabe, Wertungen und Genres in einer Zeile. */
class Facts(context: Context) : LinearLayout(context) {
    private var shown = ""

    init {
        gravity = Gravity.CENTER_VERTICAL
    }

    fun set(item: Item, chips: Boolean) {
        shown = item.id
        fill(item, chips, Ratings.of(item))
        if (Ratings.of(item) == null) postDelayed({
            if (shown == item.id && isShown) Ratings.load(item) { if (shown == item.id) fill(item, chips, it) }
        }, 600)
    }

    private fun fill(item: Item, chips: Boolean, ratings: JSONObject?) {
        removeAllViews()
        val look = Look.now
        fun add(text: String, icon: Int = 0, color: Int = look.text, line: Int = fade(look.text, 0.22f), boxed: Boolean = false) {
            if (text.isEmpty()) return
            // Als Zeile durch Punkte getrennt, nur die Freigabe hat einen Rahmen.
            val first = childCount == 0
            if (!chips && !first) put(label(context, 13f, look.text).apply { this.text = "·" }, start = 6.dp)
            val view = if (chips) chip(context, text, color, line) else label(context, if (boxed) 12f else 13f, color, true).apply {
                this.text = text
                if (boxed) {
                    background = box(0, 4f.dp, line)
                    setPadding(5.dp, 1.dp, 5.dp, 2.dp)
                }
                layoutParams = LayoutParams(WRAP, WRAP).apply { marginStart = if (first) 0 else 6.dp }
            }
            if (icon != 0) {
                val picture = context.getDrawable(icon)!!.mutate()
                if (icon == R.drawable.i_star) picture.setTint(0xFFFFC700.toInt())
                picture.setBounds(0, 0, 14.dp, 14.dp)
                view.setCompoundDrawables(picture, null, null, null)
                view.compoundDrawablePadding = 4.dp
            }
            addView(view)
        }
        val cinema = item.cinema
        if (cinema != null) {
            add(Cinema.date(cinema))
            add(cinema.text("provider"))
            cinema.text("fsk").takeIf { it.isNotEmpty() }?.let { add("FSK $it", color = ageColor(it), line = fade(ageColor(it), 0.6f), boxed = true) }
            cinema.optDouble("rating", 0.0).takeIf { it > 0 }?.let { add(decimal(it), R.drawable.i_star) }
            return
        }
        val json = item.json
        fun scores() {
            if (Config.flag("showCommunityRating", true)) item.stars?.let { add(decimal(it), R.drawable.i_star) }
            val imdb = ratings?.optDouble("imdb", 0.0) ?: 0.0
            if (!imdb.isNaN() && imdb > 0) add("IMDb ${decimal(imdb)}")
            // Der Wert aus der Bibliothek, sonst der vom Wertungsdienst.
            val critics = json.optDouble("CriticRating").takeIf { !it.isNaN() && Config.flag("showCriticRating", true) }?.let { Math.round(it).toInt() }
                ?: ratings?.takeIf { it.has("tomatoes") && !it.isNull("tomatoes") }?.optInt("tomatoes")
            critics?.let { add("$it %", if (it >= 60) R.drawable.i_fresh else R.drawable.i_rotten) }
        }
        if (chips) scores()
        val year = item.year?.toString().orEmpty()
        if (item.type == "Series") {
            val end = json.text("EndDate").take(4)
            add(if (json.text("Status") == "Continuing" && year.isNotEmpty()) tr("$year – heute", "$year – today") else if (end.isNotEmpty() && end != year) "$year – $end" else year)
        } else {
            val aired = json.text("PremiereDate")
            add(if (chips && item.episode && aired.length >= 10) Cinema.date(JSONObject().put("date", aired.take(10))) else year)
            add(duration(item.ticks))
            if (!chips && item.position > 0) duration(item.ticks - item.position).let { if (it.isNotEmpty()) add(tr("noch $it", "$it left")) }
        }
        if (item.rating.isNotEmpty() && Config.flag("showOfficialRating", true)) add(item.rating, color = ageColor(item.rating), line = fade(ageColor(item.rating), 0.6f), boxed = true)
        if (chips && Config.flag("showTechBadges", true)) quality(item).forEach { add(it) }
        if (chips && item.type == "Series") json.optInt("ChildCount").let { if (it > 0) add(if (it == 1) tr("1 Staffel", "1 season") else tr("$it Staffeln", "$it seasons")) }
        if (chips && item.type == "Series") add(json.names("Genres").take(3).joinToString(", "))
        if (!chips) {
            scores()
            if (item.ticks > 0 && item.playable && item.airing == null) add(Times.clock(System.currentTimeMillis() + (item.ticks - item.position).coerceAtLeast(0) / 10_000).let { tr("Endet um $it", "Ends at $it") })
        }
    }

    private fun quality(item: Item): List<String> {
        val streams = item.json.list("MediaSources").firstOrNull()?.list("MediaStreams") ?: return emptyList()
        val video = streams.firstOrNull { it.text("Type") == "Video" }
        val sound = streams.filter { it.text("Type") == "Audio" }.let { all -> all.firstOrNull { it.optBoolean("IsDefault") } ?: all.firstOrNull() }
        val width = video?.optInt("Width") ?: 0
        val size = if (width >= 3800) "4K" else if (width >= 2500) "1440p" else if (width >= 1880) "1080p" else if (width >= 1200) "720p" else if (width > 0) "SD" else ""
        val range = video?.text("VideoRangeType").orEmpty().let { if (it.startsWith("DOVI")) "Dolby Vision" else if (it == "SDR" || it == "Unknown") "" else it }
        val channels = sound?.optInt("Channels") ?: 0
        return listOf(
            listOf(size, video?.text("Codec").orEmpty().uppercase()).filter(String::isNotEmpty).joinToString(" "), range,
            if (channels > 2) "${channels - 1}.1" else if (channels == 2) "2.0" else "",
        ).filter(String::isNotEmpty)
    }
}

/** Der große Kopf der Startseite. Zeigt abwechselnd Vorschläge, unabhängig davon, welche Karte gerade gewählt ist. */
@SuppressLint("ViewConstructor")
class Hero(tv: TvActivity, private val stage: Stage, private val play: (Item) -> Unit, private val open: (Item) -> Unit) : FrameLayout(tv), Frame {
    @Volatile
    override var wanted: String? = null
    private val look = Look.now
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val plain = Paint(Paint.ANTI_ALIAS_FLAG)
    private val area = RectF()
    private val place = Matrix()
    private var old: Shader? = null
    private var colors: IntArray? = null
    private var mix = 1f
    private val fading = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = if (look.calm) 0L else 320L
        addUpdateListener { mix = it.animatedValue as Float; invalidate() }
    }
    private val eyebrow = label(context, 12f, look.bright, true)
    private val heading = label(context, 30f, look.text, true, if (look.banner) 1 else 2)
    private val logo = Logo(context, heading)
    private val sub = label(context, 15f, look.text, true)
    private val facts = Facts(context)
    private val overview = label(context, 13.5f, look.soft, lines = 3).apply { setLineSpacing(3f.dp, 1f) }
    private val start = Pill(context, R.drawable.i_play, "", true) { item?.let { if (it.cinema != null || it.type == "BoxSet") open(it) else play(it) } }
    private val more = Pill(context, R.drawable.i_info, tr("Mehr Infos", "More info")) { item?.let(open) }
    private val before = Pill(context, R.drawable.i_left, "", hint = tr("Vorheriger Titel", "Previous title")) { turn(-1) }
    private val after = Pill(context, R.drawable.i_right, "", hint = tr("Nächster Titel", "Next title")) { turn(1) }
    private val arrows = row(context)
    private val dots = Dots(context, look.banner)
    private val drift = Drift { invalidate() }
    private val late = Runnable { swap(null) }
    var item: Item? = null
        private set
    private var slides = listOf<Item>()
    var next = listOf<Item>()
    private var at = 0

    /** Bis wann der Kopf stillsteht, weil gerade in den Reihen geblättert wird. */
    private var calm = 0L
    private val timer = Runnable { due() }
    private val wake = Runnable { back() }

    init {
        setWillNotDraw(false)
        clipChildren = false
        plain.color = look.background
        val text = column(context)
        text.gravity = Gravity.BOTTOM
        text.put(eyebrow)
        val large = if (look.banner) minOf(look.logo, 1.1f) else look.logo
        text.put(logo, (280 * large).toInt().dp, ((if (look.banner) 48 else 64) * large).toInt().dp, top = 8.dp)
        text.put(heading, 480.dp, top = 6.dp)
        text.put(sub, 480.dp, top = 8.dp)
        text.put(facts, MATCH, top = 9.dp)
        text.put(overview, 480.dp, top = 8.dp)
        val buttons = text.put(row(context), MATCH, top = 13.dp)
        buttons.clipChildren = false
        buttons.addView(start)
        buttons.addView(more)
        val side = if (look.banner) 28.dp else 0
        // Breiter als der Text darin: Die Infozeile braucht den Platz.
        put(text, 640.dp, MATCH, left = side, top = if (look.banner) 12.dp else 28.dp, bottom = if (look.banner) 20.dp else 12.dp)
        put(dots, WRAP, WRAP, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL, bottom = 9.dp)
        arrows.clipChildren = false
        arrows.addView(before)
        arrows.addView(after)
        (after.layoutParams as LinearLayout.LayoutParams).marginEnd = 0
        after.id = View.generateViewId()
        after.nextFocusRightId = after.id
        arrows.visibility = GONE
        put(arrows, WRAP, WRAP, Gravity.BOTTOM or Gravity.END, right = if (look.banner) 24.dp else 4.dp, bottom = if (look.banner) 20.dp else 12.dp)
        visibility = INVISIBLE
    }

    val focusedHere get() = start.isFocused || more.isFocused || before.isFocused || after.isFocused

    fun prepare(item: Item) {
        if (look.pictures) Images.prepare(item.backdrop(1280, 720), if (look.banner) shape else Stage.HOME)
    }

    fun focus() = isShown && start.requestFocus()

    fun slides(all: List<Item>) {
        slides = all
        at = 0
        if (all.size < 2 && arrows.hasFocus()) start.requestFocus()
        arrows.visibility = if (all.size > 1) VISIBLE else GONE
        dots.count = all.size
        if (all.isNotEmpty()) slide()
    }

    private fun slide() {
        show(slides[at])
        dots.mark(at)
        if (slides.size > 1) {
            prepare(slides[(at + 1) % slides.size])
            prepare(slides[(at + slides.size - 1) % slides.size])
        }
        rest(false)
    }

    private fun step(by: Int) {
        if (slides.isEmpty()) return
        at += by
        if (at >= slides.size && next.isNotEmpty()) {
            val fresh = next
            next = emptyList()
            return slides(fresh)
        }
        at = (at + slides.size) % slides.size
        slide()
    }

    /** Mit den Pfeilen geblättert: Der gewählte Titel bleibt etwas länger stehen. */
    private fun turn(by: Int) {
        step(by)
        rest(true)
    }

    private fun due() {
        val wait = calm - SystemClock.uptimeMillis()
        if (wait > 0) postDelayed(timer, wait + 50) else step(1)
    }

    /** Nach einer Weile kommt der nächste Titel. */
    fun rest(touched: Boolean) {
        removeCallbacks(timer)
        if (slides.size < 2 || !hasWindowFocus() || !isShown) return dots.stop()
        val time = Config.number("sliderIntervalSeconds", 8).coerceIn(5, 120) * 1000L
        val wait = if (touched) maxOf(20_000L, time) else time
        postDelayed(timer, wait)
        dots.run(wait)
    }

    /** Solange in den Reihen geblättert wird, bewegt sich hier nichts. */
    fun still() {
        calm = SystemClock.uptimeMillis() + 900
        dots.still(true)
        drift.hold()
        stage.hold(true)
        removeCallbacks(wake)
        postDelayed(wake, 700)
    }

    /** Die Startseite ist nicht mehr zu sehen. */
    fun leave() {
        removeCallbacks(timer)
        removeCallbacks(wake)
        dots.stop()
        drift.hold()
        stage.hold(true)
    }

    fun back() {
        dots.still(false)
        drift.go()
        stage.hold(false)
    }

    /** Direkt nach dem Start ist das Fenster noch nicht aktiv; liegt ein anderes davor, ruht der Kopf. */
    override fun onWindowFocusChanged(has: Boolean) {
        super.onWindowFocusChanged(has)
        if (item == null || !isShown) return
        if (has) rest(false) else {
            removeCallbacks(timer)
            dots.stop()
        }
    }

    /** Ohne Vorschläge bleibt ein fester Titel stehen. */
    fun look(next: Item) = show(next)

    private fun show(next: Item) {
        visibility = VISIBLE
        val same = item?.id == next.id
        item = next
        eyebrow.text = when {
            next.airing != null -> Upcoming.sentence(next.airing!!)
            next.cinema != null -> tr("Demnächst", "Coming soon")
            next.position > 0 -> tr("Weiterschauen", "Continue watching")
            next.type == "Movie" -> tr("Film", "Movie")
            next.type == "Series" -> tr("Serie", "Series")
            next.type == "Episode" -> tr("Folge", "Episode")
            next.type == "BoxSet" -> tr("Sammlung", "Collection")
            else -> ""
        }
        logo.set(next)
        sub.text = if (next.episode) listOf(next.number, next.name).filter(String::isNotEmpty).joinToString(" · ") else ""
        sub.visibility = if (next.episode) VISIBLE else GONE
        facts.set(next, false)
        overview.text = next.json.text("Overview")
        val lines = look.heroLines - if (next.episode) 1 else 0
        overview.maxLines = maxOf(1, lines)
        overview.visibility = if (lines > 0) VISIBLE else GONE
        start.set(if (next.cinema != null || next.type == "BoxSet") R.drawable.i_info else R.drawable.i_play, if (next.cinema != null || next.type == "BoxSet") tr("Ansehen", "View") else if (next.position > 0) tr("Fortsetzen", "Resume") else tr("Abspielen", "Play"))
        more.visibility = if (next.cinema != null || next.type == "BoxSet") GONE else VISIBLE
        if (same) {
            drift.go()
            stage.hold(false)
            return
        }
        removeCallbacks(late)
        if (look.banner) {
            // Lädt das neue Bild länger, verschwindet das alte: Es gehört zu einem anderen Titel.
            postDelayed(late, 450)
            Images.into(this, if (look.pictures) next.backdrop(1280, 720) else null, shape, keep = true)
        } else if (isShown) stage.show(next, true, true)
    }

    /* Das Bild liegt in der Karte selbst, mit runden Ecken und nach links auslaufend. */

    override fun show(picture: Picture?) {
        removeCallbacks(late)
        swap(picture)
        colors = picture?.colors
        // Das Bild kann ankommen, wenn schon eine andere Seite davor liegt.
        if (isShown) stage.tint(colors)
    }

    private fun swap(picture: Picture?) {
        if (picture == null && paint.shader == null) return
        old = paint.shader
        drift.stop()
        bitmap = picture?.bitmap
        paint.shader = bitmap?.let { BitmapShader(it, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
        fit()
        if (picture != null) drift.start()
        fading.cancel()
        fading.start()
    }

    private var bitmap: Bitmap? = null

    /** Das Bild füllt die Karte und wächst dabei langsam, von der rechten Kante aus. */
    private fun fit() {
        val bitmap = bitmap ?: return
        val size = drift.size
        place.setScale(width * size / bitmap.width, height * size / bitmap.height)
        place.postTranslate(width * (1 - size), height * (1 - size) / 2)
        paint.shader?.setLocalMatrix(place)
    }

    /** Zurück auf der Startseite: Der Hintergrund bekommt wieder die Farben des Kopfes. */
    fun again() = stage.tint(colors)

    override fun onDraw(canvas: Canvas) {
        if (!look.banner) return
        fit()
        area.set(0f, 0f, width.toFloat(), height.toFloat())
        val round = 16f.dp
        canvas.drawRoundRect(area, round, round, plain)
        val now = paint.shader
        if (mix < 1 && old != null) {
            paint.shader = old
            paint.alpha = ((1 - mix) * 255).toInt()
            canvas.drawRoundRect(area, round, round, paint)
            paint.shader = now
        }
        if (now != null) {
            paint.alpha = (mix * 255).toInt()
            canvas.drawRoundRect(area, round, round, paint)
        }
        LINE.color = fade(look.text, 0.12f)
        canvas.drawRoundRect(area, round, round, LINE)
    }

    /** Das Bild bekommt die Maße der Karte, sonst wäre es bei hohem oder flachem Kopf verzerrt. */
    private val shape = Shape(1160, 301 * (look.heroTop - 40) / 224, 0.25f, floatArrayOf(0f, 0f, 0.06f, 0.08f, 0.3f, 0.3f, 0.62f, 0.88f, 0.78f, 1f, 1f, 1f), floatArrayOf(0f, 1f, 0.62f, 1f, 1f, 0.45f), soft = true)

    private companion object {
        val LINE = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f.dp }
    }
}

/** Zwei Spalten „Regie  Anna Berg“ in einem Textfeld. */
fun pairs(list: List<Pair<String, String>>, column: Int = 84): CharSequence {
    val text = SpannableStringBuilder()
    list.filter { it.second.isNotEmpty() }.forEach { (name, value) ->
        if (text.isNotEmpty()) text.append('\n')
        val from = text.length
        text.append(name).append("\t")
        text.setSpan(ForegroundColorSpan(Look.now.soft), from, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        text.append(value)
    }
    text.setSpan(android.text.style.TabStopSpan.Standard(column.dp), 0, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    text.setSpan(android.text.style.LeadingMarginSpan.Standard(0, column.dp), 0, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    return text
}
