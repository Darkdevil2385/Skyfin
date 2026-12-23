package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.graphics.drawable.StateListDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.core.graphics.ColorUtils
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** Eine Stadt im Abendrot (Radio) oder in Neonlicht (Spotify). Selbst gezeichnet, darum liegen keine fremden Fotos in der App. */
object Scene {
    private val done = HashMap<Boolean, Bitmap>()

    fun of(neon: Boolean): Bitmap = done.getOrPut(neon) { draw(neon) }

    private fun draw(neon: Boolean): Bitmap {
        val w = 960f
        val h = 320f
        val bitmap = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        var seed = if (neon) 77L else 21L
        fun next(): Float {
            seed = seed * 16807 % 2147483647
            return seed / 2147483647f
        }
        fun colors(vararg rgb: Long) = IntArray(rgb.size) { (rgb[it] or 0xFF000000).toInt() }
        val sky = if (neon) colors(0x0b0f2e, 0x3a1160, 0xb01266) else colors(0x2a1f5c, 0xb03a78, 0xff9a52)
        val layers = if (neon) colors(0x4a1770, 0x24104f, 0x0c0926) else colors(0xa2486f, 0x5b2a5c, 0x1f1536)
        val lamps = if (neon) colors(0x37e6ff, 0xff3fa4, 0x8f6bff) else colors(0xffd28a, 0xffb35c, 0xffe7bd)
        paint.shader = LinearGradient(0f, 0f, 0f, h, sky, floatArrayOf(0f, 0.5f, 0.86f), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, paint)
        val glow = if (neon) 0xFF4FB0 else 0xFFD890
        paint.shader = RadialGradient(745f, 200f, 200f, glow or (0xCC shl 24), glow, Shader.TileMode.CLAMP)
        canvas.drawCircle(745f, 200f, 200f, paint)
        paint.shader = null
        if (!neon) repeat(9) {
            paint.color = 0x38FFB3A0
            val x = 240 + next() * 720
            val y = 30 + next() * 120
            canvas.drawOval(x, y, x + 140 + next() * 260, y + 5 + next() * 11, paint)
        }
        val high = floatArrayOf(96f, 78f, 40f)
        val more = floatArrayOf(60f, 58f, 50f)
        layers.forEachIndexed { depth, color ->
            paint.color = color
            if (depth == 1) {
                canvas.drawPath(Path().apply { moveTo(671f, h); lineTo(677f, 132f); lineTo(683f, 132f); lineTo(689f, h); close() }, paint)
                canvas.drawCircle(680f, 126f, 15f, paint)
                canvas.drawRect(678.5f, 34f, 681.5f, 116f, paint)
                canvas.drawRect(672f, 106f, 688f, 111f, paint)
            }
            var x = -14f
            while (x < w) {
                val wide = 26 + next() * 46
                val top = h - high[depth] - next() * more[depth]
                paint.color = color
                canvas.drawRect(x, top, x + wide + 1, h, paint)
                if (depth > 0) {
                    var y = top + 7
                    while (y < h - 6) {
                        var c = x + 5
                        while (c < x + wide - 7) {
                            if (next() < 0.24f) {
                                paint.color = ColorUtils.setAlphaComponent(lamps[(next() * 3).toInt().coerceAtMost(2)], (90 + next() * 150).toInt())
                                canvas.drawRect(c, y, c + 3.5f, y + 5, paint)
                            }
                            c += 9
                        }
                        y += 11
                    }
                }
                x += wide + if (next() < 0.25f) 9 else 0
            }
        }
        // Zur Schrift hin dunkel, damit sie immer lesbar bleibt.
        paint.shader = LinearGradient(0f, 0f, w, 0f, intArrayOf(0xFF0C0F25.toInt(), 0xF80D1028.toInt(), 0xC610112C.toInt(), 0x1E10112C), floatArrayOf(0f, 0.24f, 0.48f, 0.82f), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, paint)
        paint.shader = LinearGradient(0f, h, 0f, h * 0.45f, 0xB8040618.toInt(), 0x00040618, Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, paint)
        return bitmap
    }
}

/** Akzentfarbe auf dem immer dunklen Player: im hellen Design aufgehellt, damit sie sich abhebt. */
val glow: Int get() = if (Look.now.light) ColorUtils.blendARGB(Look.now.accent, Color.WHITE, 0.5f) else Look.now.bright

private fun rounded(view: View, radius: Float) {
    view.outlineProvider = object : ViewOutlineProvider() {
        override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, view.width, view.height, radius)
    }
    view.clipToOutline = true
}

/** Runder Knopf im Player. [main]: der große zum Abspielen, in der Akzentfarbe. */
@SuppressLint("ViewConstructor")
class Round(context: Context, icon: Int, hint: String, private val main: Boolean = false, private val quiet: Int = Color.WHITE, run: () -> Unit) : ImageView(context) {
    val size = if (main) 50.dp else 42.dp

    init {
        isFocusable = true
        isClickable = true
        id = View.generateViewId()
        scaleType = ScaleType.CENTER_INSIDE
        val inset = if (main) 11.dp else 9.dp
        setPadding(inset, inset, inset, inset)
        background = if (main) primaryBack(50f.dp) else buttonBack(0, 50f.dp)
        imageTintList = buttonText(if (main) Color.WHITE else quiet)
        set(icon, hint)
        setOnClickListener { run() }
    }

    fun set(icon: Int, hint: String) {
        setImageResource(icon)
        contentDescription = hint
    }

    fun mark(on: Boolean) {
        imageTintList = buttonText(if (!on) quiet else if (quiet == Color.WHITE) glow else Look.now.bright)
        background = buttonBack(if (on) fade(Look.now.accent, 0.35f) else 0, 50f.dp)
    }
}

/** Welle beim Radio: bewegt sich, solange etwas läuft. Zeichnet nur sich selbst neu und nur ein paar Mal je Sekunde. */
class Wave(context: Context, dark: Boolean = true) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (dark) glow else Look.now.accentShown }
    private val bars = FloatArray(52) { 0.13f + abs(sin(it * 0.72f) * cos(it * 0.181f)) * 0.83f }
    private var beat = 0
    var on = false
        set(value) {
            if (field == value) return
            field = value
            removeCallbacks(step)
            if (value && !Look.now.calm) post(step)
            invalidate()
        }
    private val step = object : Runnable {
        override fun run() {
            if (!on || !isAttachedToWindow) return
            if (isShown) {
                beat++
                invalidate()
            }
            postDelayed(this, 80)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        removeCallbacks(step)
        if (on && !Look.now.calm) post(step)
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(step)
        super.onDetachedFromWindow()
    }

    override fun onDraw(canvas: Canvas) {
        val gap = width / bars.size.toFloat()
        val thick = gap * 0.5f
        bars.forEachIndexed { at, bar ->
            val now = if (!on) 0.45f else if (Look.now.calm) 0.8f else 0.64f + 0.36f * sin(beat * 0.55f + at * 1.9f)
            val half = maxOf(height * bar * now / 2, thick / 2)
            canvas.drawRoundRect(at * gap, height / 2f - half, at * gap + thick, height / 2f + half, thick, thick, paint)
        }
    }
}

/** Großes Feld für das, was läuft: Bild, Titel, Welle oder Zeitleiste, Knöpfe. Immer dunkel, auch im hellen Design. */
@SuppressLint("ViewConstructor")
class NowBox(context: Context, neon: Boolean, cover: View, private val middle: View, corner: Float) : FrameLayout(context) {
    private val dot = View(context)
    private val tag = label(context, 12f, Color.WHITE, true)
    private val title = label(context, 30f, Color.WHITE, true)
    private val sub = label(context, 16f, Color.WHITE, true)
    private val line = label(context, 13f, 0xC2FFFFFF.toInt())
    val controls = row(context)

    init {
        rounded(this, 22f.dp)
        background = ColorDrawable(0xFF0C0F25.toInt())
        put(ImageView(context).apply { scaleType = ImageView.ScaleType.CENTER_CROP; setImageBitmap(Scene.of(neon)) })
        foreground = box(0, 22f.dp, 0x33FFFFFF)
        val inner = HEIGHT.dp - 36.dp
        rounded(cover, corner)
        put(cover, inner, inner, left = 20.dp, top = 18.dp)
        val info = column(context)
        info.clipChildren = false
        val head = row(context)
        head.put(dot, 9.dp, 9.dp)
        head.put(tag, start = 8.dp)
        info.put(head)
        info.put(title, MATCH, top = 5.dp)
        info.put(sub, MATCH, top = 5.dp)
        info.put(line, MATCH, top = 4.dp)
        info.put(middle, 400.dp, WRAP, top = 8.dp)
        controls.clipChildren = false
        info.put(controls, WRAP, 50.dp, top = 6.dp)
        put(info, MATCH, WRAP, Gravity.CENTER_VERTICAL, left = inner + 46.dp, right = 24.dp)
    }

    fun words(kind: String, light: Int, name: String, by: String, more: String) {
        tag.text = kind
        dot.background = box(light, 9f.dp)
        title.text = name
        sub.text = by
        line.text = more
        line.visibility = if (more.isEmpty()) GONE else VISIBLE
    }

    companion object {
        const val HEIGHT = 222
        const val RED = 0xFFFF3254.toInt()
        const val GREEN = 0xFF1ED760.toInt()
        const val GRAY = 0x66FFFFFF
    }
}

/** Player-Feld und Liste übereinander. Wandert die Auswahl tiefer in die Liste, rückt sie an die Stelle des Feldes. */
@SuppressLint("ViewConstructor")
class Sheet(context: Context, private val by: Int, private val deep: (View) -> Boolean?) : FrameLayout(context) {
    private var up = false

    init {
        clipChildren = false
    }

    override fun requestChildFocus(child: View?, focused: View?) {
        super.requestChildFocus(child, focused)
        focused?.let(deep)?.let(::lift)
    }

    fun lift(on: Boolean) {
        if (up == on) return
        up = on
        animate().translationY(if (on) -by.toFloat() else 0f).setDuration(if (Look.now.calm) 0 else 220).start()
    }
}

/** Oben abschneiden, was aus einer Liste hinausgerollt ist: Darüber steht der Kopf eines Albums oder Podcasts. */
fun RecyclerView.cut() = addOnLayoutChangeListener { _, left, top, right, bottom, _, _, _, _ -> clipBounds = android.graphics.Rect(0, 0, right - left, bottom - top) }

/** In welcher Reihe eines Rasters eine Ansicht steht. */
fun RecyclerView.line(view: View, columns: Int): Int = (findContainingItemView(view)?.let(::getChildAdapterPosition) ?: 0).coerceAtLeast(0) / columns

/* ---------------------------------------------------------------- Senderkacheln */

/** Setzt ein Senderlogo einmal auf eine Fläche, deren Farbe zu ihm passt. */
class Tile(private val wide: Int, private val high: Int, private val station: String) : Bake {
    override val name = "#sender:$wide:$high"

    override fun draw(from: Bitmap): Picture {
        val small = Bitmap.createScaledBitmap(from, 24, 24, true)
        val dots = IntArray(576)
        small.getPixels(dots, 0, 24, 0, 0, 24, 24)
        val edge = dots.filterIndexed { at, _ -> at < 24 || at >= 552 || at % 24 == 0 || at % 24 == 23 }
        val solid = dots.filter { Color.alpha(it) > 128 }
        fun mean(all: List<Int>): Int = if (all.isEmpty()) Color.GRAY else Color.rgb(all.sumOf { Color.red(it) } / all.size, all.sumOf { Color.green(it) } / all.size, all.sumOf { Color.blue(it) } / all.size)
        val rim = mean(edge)
        val filled = edge.all { Color.alpha(it) > 200 }
        val even = filled && edge.count { one -> abs(Color.red(one) - Color.red(rim)) + abs(Color.green(one) - Color.green(rim)) + abs(Color.blue(one) - Color.blue(rim)) < 60 } > edge.size * 0.85
        val result = Bitmap.createBitmap(wide, high, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(result)
        val usual = StationArt.colors(station)
        when {
            // Einfarbiger Rand: Die Kachel nimmt ihn auf, das Logo geht nahtlos in sie über.
            even -> canvas.drawColor(rim)
            filled -> StationArt.ground(canvas, wide, high, tone(mean(solid), 0.42f), tone(mean(solid), 0.2f))
            // Durchsichtig: helle Logos auf Farbe, dunkle auf Weiß.
            ColorUtils.calculateLuminance(mean(solid)) > 0.45 -> StationArt.ground(canvas, wide, high, usual.first, usual.second)
            else -> StationArt.ground(canvas, wide, high, Color.WHITE, 0xFFD9DEEC.toInt())
        }
        if (!even) StationArt.shine(canvas, wide, high)
        val part = if (even) 0.92f else 0.74f
        val scale = minOf(wide * 0.84f / from.width, high * part / from.height, 2.6f)
        val w = from.width * scale
        val h = from.height * scale
        canvas.drawBitmap(from, null, RectF((wide - w) / 2, (high - h) / 2, (wide + w) / 2, (high + h) / 2), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        return Picture(result)
    }

    private fun tone(color: Int, light: Float): Int {
        val hsl = FloatArray(3)
        ColorUtils.colorToHSL(color, hsl)
        hsl[2] = light
        return ColorUtils.HSLToColor(hsl)
    }
}

/** Bild eines Senders; ohne Logo sein Name als Schriftzug auf Farbe. */
@SuppressLint("ViewConstructor")
class StationArt(context: Context, private val wide: Int, private val high: Int) : View(context), Frame {
    @Volatile
    override var wanted: String? = null
    private var picture: Bitmap? = null
    private var station = ""
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val letters = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textAlign = Paint.Align.CENTER; typeface = Typeface.create("sans-serif-black", Typeface.ITALIC); letterSpacing = -0.04f }

    fun set(item: Item?) {
        station = item?.name.orEmpty()
        Images.into(this, item?.json?.text("favicon")?.ifEmpty { null }, Tile(wide, high, station))
        invalidate()
    }

    override fun show(picture: Picture?) {
        this.picture = picture?.bitmap
        invalidate()
    }

    override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(wide, high)

    override fun onDraw(canvas: Canvas) {
        picture?.let { return canvas.drawBitmap(it, 0f, 0f, paint) }
        val (one, two) = colors(station)
        ground(canvas, wide, high, one, two)
        shine(canvas, wide, high)
        val words = station.split(Regex("\\s+[-–|(]|[|(]"))[0].trim().take(26).ifEmpty { "Radio" }.split(Regex("\\s+")).let { if (it.size > 3) listOf(it[0], it[1], it.drop(2).joinToString(" ")) else it }
        letters.textSize = 100f
        val widest = words.maxOf { letters.measureText(it) }
        letters.textSize = minOf(100f * wide * 0.8f / widest, wide * 0.24f, high * 0.72f / words.size)
        val step = letters.textSize * 0.98f
        words.forEachIndexed { at, word -> canvas.drawText(word, wide / 2f, high / 2f + step * (at - (words.size - 1) / 2f) + letters.textSize * 0.35f, letters) }
    }

    companion object {
        /** Aus dem Namen, damit ein Sender immer dieselben Farben hat. */
        fun colors(name: String): Pair<Int, Int> {
            var hue = 0
            name.forEach { hue = (hue * 31 + it.code) % 360 }
            return ColorUtils.HSLToColor(floatArrayOf(hue.toFloat(), 0.76f, 0.5f)) to ColorUtils.HSLToColor(floatArrayOf((hue + 28) % 360f, 0.8f, 0.26f))
        }

        fun ground(canvas: Canvas, w: Int, h: Int, from: Int, to: Int) = canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply { shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), from, to, Shader.TileMode.CLAMP) })

        /** Schräger Glanz über die Kachel. */
        fun shine(canvas: Canvas, w: Int, h: Int) {
            val low = Path().apply { moveTo(w.toFloat(), h * 0.28f); lineTo(w.toFloat(), h.toFloat()); lineTo(0f, h.toFloat()); lineTo(0f, h * 0.86f); close() }
            canvas.drawPath(low, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x14000000 })
            canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply { shader = LinearGradient(0f, 0f, w * 0.5f, h * 0.6f, 0x24FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP) })
        }
    }
}

/** Karte eines Senders: Kachel, Name und Art der Musik. Der laufende hat einen Rahmen in der Akzentfarbe. */
@SuppressLint("ViewConstructor")
class StationCard(context: Context, wide: Int, high: Int) : LinearLayout(context) {
    private val art = StationArt(context, wide, high)
    private val frame = FrameLayout(context)
    private val name = label(context, 13f, Look.now.text, true)
    private val sub = label(context, 11f, Look.now.soft)
    private val heart = badge(R.drawable.i_heart)
    private val beat = badge(R.drawable.i_sound)

    private fun badge(icon: Int) = ImageView(context).apply {
        setImageResource(icon)
        imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE)
        background = box(0x99000000.toInt(), 20f.dp)
        setPadding(4.dp, 4.dp, 4.dp, 4.dp)
    }

    init {
        orientation = VERTICAL
        isFocusable = true
        isClickable = true
        isLongClickable = true
        clipChildren = false
        // Vor dem Einhängen setzen, sonst erfährt der Rahmen nichts von der Auswahl.
        frame.isDuplicateParentStateEnabled = true
        rounded(art, 13f.dp)
        frame.put(art, wide, high)
        frame.put(heart, 22.dp, 22.dp, Gravity.TOP or Gravity.END, top = 6.dp, right = 6.dp)
        frame.put(beat, 22.dp, 22.dp, Gravity.BOTTOM or Gravity.END, bottom = 6.dp, right = 6.dp)
        put(frame, wide, high)
        put(name, MATCH, top = 6.dp)
        put(sub, MATCH, top = 2.dp)
        ring(false)
    }

    private fun ring(current: Boolean) {
        frame.foreground = StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), LayerDrawable(arrayOf(box(0, 13f.dp, Color.WHITE, 3.dp))))
            addState(intArrayOf(), if (current) box(0, 13f.dp, Look.now.bright, 3.dp) else GradientDrawable())
        }
    }

    override fun onFocusChanged(gained: Boolean, direction: Int, previously: android.graphics.Rect?) {
        super.onFocusChanged(gained, direction, previously)
        frame.animate().scaleX(if (gained) 1.06f else 1f).scaleY(if (gained) 1.06f else 1f).setDuration(if (Look.now.calm) 0 else 130).start()
    }

    fun bind(item: Item) {
        art.set(item)
        name.text = item.name
        sub.text = item.json.text("skyfinLine")
        contentDescription = "${item.name}, ${sub.text}"
        mark(item)
    }

    /** Herz und Rahmen nachziehen, ohne das Bild anzufassen. */
    fun mark(item: Item) {
        heart.visibility = if (Radio.favorites.containsKey(item.json.text("id"))) VISIBLE else GONE
        val current = Music.now?.id == item.id
        beat.visibility = if (current && Music.playing) VISIBLE else GONE
        ring(current)
    }
}

/** Die Kacheln im Reiter „Radio“. */
class StationAdapter(private val wide: Int, private val high: Int, private val choice: Choice) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
    var items: List<Item> = emptyList()
        @SuppressLint("NotifyDataSetChanged")
        set(next) {
            field = next
            notifyDataSetChanged()
        }

    override fun getItemCount() = items.size

    override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
        val card = StationCard(parent.context, wide, high)
        card.layoutParams = RecyclerView.LayoutParams(wide, WRAP)
        val holder = object : RecyclerView.ViewHolder(card) {}
        card.setOnClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let { choice.open(it, null) } }
        card.setOnLongClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let { choice.menu(it) } != null }
        return holder
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) = (holder.itemView as StationCard).bind(items[position])

    /** Alle sichtbaren Kacheln auffrischen; die Auswahl bleibt, wo sie ist. */
    fun repaint(grid: RecyclerView) {
        for (at in 0 until grid.childCount) (grid.getChildAt(at) as? StationCard)?.let { card -> items.getOrNull(grid.getChildAdapterPosition(card))?.let(card::mark) }
    }
}
