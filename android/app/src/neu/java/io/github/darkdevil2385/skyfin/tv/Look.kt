package io.github.darkdevil2385.skyfin.tv

import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Resources
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import org.json.JSONObject
import java.util.Calendar

private var density = Resources.getSystem().displayMetrics.density

/** „Größe der Oberfläche“. Am Fernseher nur in Grenzen, in denen noch alles auf den Bildschirm passt. */
fun zoom(percent: Int) {
    density = Resources.getSystem().displayMetrics.density * percent.coerceIn(80, 130) / 100f
}

/** So viele Spalten passen bei der gewählten Größe nebeneinander, wenn es üblicherweise [usual] sind. */
fun columns(usual: Int) = (usual * Resources.getSystem().displayMetrics.density / density + 0.3f).toInt().coerceAtLeast(3)

val Int.dp: Int get() = (this * density + 0.5f).toInt()
val Float.dp: Float get() = this * density

const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

fun fade(color: Int, strength: Float) = ColorUtils.setAlphaComponent(color, (strength * 255).toInt())

/** Farben und Maße aus den Skyfin-Einstellungen. */
class Look(config: JSONObject) {
    val background: Int
    val text: Int
    val soft: Int
    val light: Boolean
    val accent: Int

    /** Helle Spielart des Akzents, für Schrift und Symbole. */
    val bright: Int
    val surface: Int

    /** Der Akzent für Symbole und Striche: dort, wo er auf dem Grund untergeht, in der hellen Spielart. */
    val accentShown get() = if (ColorUtils.calculateContrast(accent, background) < 2.2) bright else accent

    val banner = config.text("homeLayout") == "Banner"
    /** In der Kinderansicht sind die Karten runder und größer. */
    private val kids = Kids.active
    val radius = config.optInt("cardRadius", 8).coerceIn(if (kids) 18 else 0, 32).toFloat().dp
    private val size = config.optInt("cardSizePercent", 100).coerceIn(70, 150) / 100f * (if (kids) 1.18f else 1f)
    val gap = (14 * config.optInt("cardGapPercent", 100).coerceIn(50, 200) / 100).dp
    val calm = config.optBoolean("reduceMotion")

    /** Normaler und kräftiger Schnitt: eine eigene Schrift vom Server oder eine, die jedes Android mitbringt. */
    private fun faces(setting: String): Pair<Typeface, Typeface> = Fonts.own(setting) ?: run {
        val family = mapOf("Serif" to "serif", "Mono" to "monospace", "Condensed" to "sans-serif-condensed")[setting]
        Typeface.create(family ?: "sans-serif", Typeface.NORMAL) to if (family == null) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.create(family, Typeface.BOLD)
    }
    private val words = faces(config.text("fontFamily"))
    private fun extra(setting: String) = (if (setting.isEmpty() || setting == "Inherit") words else faces(setting)).second
    val heading = extra(config.text("fontHeading"))
    val menu = extra(config.text("fontMenu"))
    fun face(bold: Boolean): Typeface = if (bold) words.second else words.first

    /** Größe der Titel-Logos und wie kräftig Bilder zur Schrift hin abgedunkelt werden. */
    val logo = config.optInt("logoScalePercent", 100).coerceIn(50, 150) / 100f
    val dim = config.optInt("backdropDimPercent", 100).coerceIn(0, 100) / 100f

    /** Höhe des Kopfbereichs; wie viele Zeilen Beschreibung hineinpassen, hängt daran. */
    private val hero = config.text("heroSize")
    private val small = hero == "Compact" || hero != "Large" && config.text("homeLayout") == "Compact"
    val heroTop = if (small) 216 else if (hero == "Large") 312 else 264
    val heroLines = if (small) 0 else if (banner()) (if (hero == "Large") 4 else 2) else if (hero == "Large") 5 else 3
    private fun banner() = banner

    val titles = when (config.text("cardTitles")) {
        "Always" -> true
        "Never" -> false
        else -> banner
    }
    val untitled = config.text("cardTitles") == "Never"
    val colorful = config.text("backdropStyle").let { it.isEmpty() || it == "DynamicColor" }
    val pictures = config.text("backdropStyle") != "None"

    /** Unschärfe des Bildes im Kopf der Startseite, langsamer Zoom und große Bilder in voller Auflösung */
    val blur = config.optInt("backdropBlur").coerceIn(0, 30)
    val zoom = config.optBoolean("backdropZoom", true) && !config.optBoolean("reduceMotion")
    val fine = config.text("imageQuality") in setOf("High", "Original")

    val posterHeight = (152 * size).toInt().dp
    val posterWidth = posterHeight * 2 / 3
    val wideHeight = (124 * size).toInt().dp
    val wideWidth = wideHeight * 16 / 9

    init {
        val theme = if (night(config)) config.text("nightTheme") else config.text("themeColors")
        fun solid(rgb: Int) = rgb or (0xFF shl 24)
        fun color(name: String, usual: Int) = runCatching { Color.parseColor("#" + config.text(name).removePrefix("#")) }.getOrDefault(solid(usual))
        val known = mapOf(
            "Purple" to listOf(0x15121c, 0xe8dff0, 0x741bf8, 0xa071f8), "Blue" to listOf(0x111318, 0xe3e2e9, 0x405f90, 0xbeceff),
            "Green" to listOf(0x101510, 0xdfe4dc, 0x39912f, 0x81d29c), "Orange" to listOf(0x1c1715, 0xeae2d4, 0xe39012, 0xfce574),
            "BoldBlue" to listOf(0x111318, 0xdae3fa, 0x2a44c4, 0xbec9ff), "OledBlack" to listOf(0x000000, 0xd0d0d0, 0x8a8a8a, 0xdedede),
            "Red" to listOf(0x1a1110, 0xf1dedc, 0xc0000c, 0xdfc38c), "Brown" to listOf(0x19120d, 0xf0dfd6, 0x8f5310, 0xc8ca94),
            "Light" to listOf(0xf4f2f8, 0x1d1a26, 0x6d28d9, 0x5b21b6),
        )
        if (theme == "Custom") {
            accent = color("customAccentColor", 0x741bf8)
            background = color("customBackgroundColor", 0x15121c)
            text = color("customTextColor", 0xe8dff0)
            bright = ColorUtils.blendARGB(accent, if (ColorUtils.calculateLuminance(background) < 0.5) Color.WHITE else Color.BLACK, 0.4f)
        } else {
            val colors = known[theme] ?: known.getValue("Purple")
            background = solid(colors[0])
            text = solid(colors[1])
            accent = solid(colors[2])
            bright = solid(colors[3])
        }
        soft = ColorUtils.blendARGB(text, background, 0.22f)
        light = ColorUtils.calculateLuminance(background) >= 0.5
        surface = ColorUtils.blendARGB(background, text, 0.1f)
    }

    private fun night(config: JSONObject): Boolean {
        if (config.text("nightMode") == "System") return Resources.getSystem().configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK == android.content.res.Configuration.UI_MODE_NIGHT_YES
        if (config.text("nightMode") != "Time") return false
        fun minutes(name: String) = config.text(name).split(':').mapNotNull { it.toIntOrNull() }.let { if (it.size == 2) it[0] * 60 + it[1] else -1 }
        val from = minutes("nightFrom")
        val to = minutes("nightTo")
        if (from < 0 || to < 0 || from == to) return false
        val now = Calendar.getInstance().let { it.get(Calendar.HOUR_OF_DAY) * 60 + it.get(Calendar.MINUTE) }
        return if (from < to) now in from until to else now >= from || now < to
    }

    companion object {
        var now = Look(JSONObject())

        fun wear(config: JSONObject) {
            zoom(config.optInt("uiScalePercent", 100))
            now = Look(config)
        }
    }
}

/* ---------------------------------------------------------------- Bausteine */

fun label(context: Context, size: Float, color: Int = Look.now.text, bold: Boolean = false, lines: Int = 1) = TextView(context).apply {
    setTextSize(TypedValue.COMPLEX_UNIT_PX, size.dp)
    setTextColor(color)
    // Groß und kräftig ist immer eine Überschrift.
    typeface = if (bold && size >= 16f) Look.now.heading else Look.now.face(bold)
    maxLines = lines
    ellipsize = TextUtils.TruncateAt.END
    includeFontPadding = false
}

fun box(color: Int, radius: Float, line: Int = 0, width: Int = 1.dp) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = radius
    if (line != 0) setStroke(width, line)
}

/** Gewählte Knöpfe sind hell ausgefüllt. So ist auch aus drei Metern klar, wo man steht. */
fun buttonBack(quiet: Int, radius: Float, line: Int = 0): Drawable = StateListDrawable().apply {
    addState(intArrayOf(android.R.attr.state_focused), box(Color.WHITE, radius))
    addState(intArrayOf(), box(quiet, radius, line))
}

/** Der wichtigste Knopf: ein Verlauf in der Akzentfarbe wie in der Weboberfläche. */
fun primaryBack(radius: Float): Drawable = StateListDrawable().apply {
    val accent = Look.now.accent
    addState(intArrayOf(android.R.attr.state_focused), box(Color.WHITE, radius))
    addState(intArrayOf(), GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(accent, ColorUtils.blendARGB(accent, Color.WHITE, 0.3f))).apply { cornerRadius = radius })
}

fun buttonText(quiet: Int) = ColorStateList(arrayOf(intArrayOf(android.R.attr.state_focused), intArrayOf()), intArrayOf(0xFF15121C.toInt(), quiet))

/** [drop]: ein Auswahlfeld mit Pfeil nach unten. */
class Pill(context: Context, icon: Int, text: String, primary: Boolean = false, hint: String = text, drop: Boolean = false, run: () -> Unit) : LinearLayout(context) {
    private val picture = ImageView(context)
    private val words = label(context, 14f, bold = true)

    init {
        gravity = Gravity.CENTER
        isFocusable = true
        isClickable = true
        val look = Look.now
        background = if (primary) primaryBack(8f.dp) else buttonBack(fade(look.text, 0.08f), 8f.dp, fade(look.text, 0.14f))
        val color = buttonText(if (primary) Color.WHITE else look.text)
        picture.imageTintList = color
        words.setTextColor(color)
        picture.isDuplicateParentStateEnabled = true
        words.isDuplicateParentStateEnabled = true
        addView(picture, LayoutParams(20.dp, 20.dp))
        addView(words, LayoutParams(WRAP, WRAP))
        if (drop) {
            words.maxWidth = 128.dp
            addView(ImageView(context).apply { setImageResource(io.github.darkdevil2385.skyfin.R.drawable.i_expand); imageTintList = color; isDuplicateParentStateEnabled = true }, LayoutParams(15.dp, 15.dp).apply { marginStart = 10.dp })
        }
        set(icon, text, hint)
        layoutParams = LayoutParams(WRAP, 38.dp).apply { marginEnd = 10.dp }
        setOnClickListener { run() }
    }

    /** Eingeschaltet (gemerkt, gesehen): in der Akzentfarbe hinterlegt. [framed]: sonst mit Rand wie die anderen Knöpfe. */
    fun mark(on: Boolean, framed: Boolean = true) {
        val look = Look.now
        background = when {
            on -> buttonBack(fade(look.accent, 0.32f), 8f.dp, fade(look.accentShown, 0.75f))
            framed -> buttonBack(fade(look.text, 0.08f), 8f.dp, fade(look.text, 0.14f))
            else -> buttonBack(0, 8f.dp)
        }
        picture.imageTintList = buttonText(if (on) look.bright else look.text)
    }

    /** Für den immer dunklen Player: weiße Schrift, auch im hellen Design. */
    fun white(): Pill {
        background = buttonBack(0x1FFFFFFF, 8f.dp, 0x33FFFFFF)
        picture.imageTintList = buttonText(Color.WHITE)
        words.setTextColor(buttonText(Color.WHITE))
        return this
    }

    fun set(icon: Int, text: String, hint: String = text) {
        if (icon != 0) picture.setImageResource(icon)
        picture.visibility = if (icon == 0) GONE else VISIBLE
        words.text = text
        words.visibility = if (text.isEmpty()) GONE else VISIBLE
        (words.layoutParams as LayoutParams).marginStart = if (icon == 0) 0 else 8.dp
        contentDescription = hint
        if (text.isEmpty()) setPadding(10.dp, 0, 10.dp, 0) else setPadding(if (icon == 0) 16.dp else 14.dp, 0, if (icon == 0) 16.dp else 18.dp, 0)
    }
}

fun chip(context: Context, text: String, color: Int = Look.now.text, line: Int = fade(Look.now.text, 0.22f)) = label(context, 12f, color, true).apply {
    this.text = text
    background = box(fade(Look.now.background, 0.45f), 5f.dp, line)
    setPadding(8.dp, 4.dp, 8.dp, 4.dp)
    layoutParams = LinearLayout.LayoutParams(WRAP, WRAP).apply { marginEnd = 7.dp }
}

/** Bei stark vergrößerter Oberfläche ist weniger Platz nebeneinander. */
val tight get() = android.content.res.Resources.getSystem().displayMetrics.widthPixels < 850.dp

fun column(context: Context) = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
fun row(context: Context) = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL }

/** Am Rand der Zeile ist Schluss. Sonst springt die Auswahl nach links oder rechts auf etwas, das weiter unten liegt. */
fun LinearLayout.fence() {
    if (childCount == 0) return
    getChildAt(0).let { if (it.id == View.NO_ID) it.id = View.generateViewId(); it.nextFocusLeftId = it.id }
    getChildAt(childCount - 1).let { if (it.id == View.NO_ID) it.id = View.generateViewId(); it.nextFocusRightId = it.id }
}

fun <T : View> LinearLayout.put(view: T, width: Int = WRAP, height: Int = WRAP, top: Int = 0, start: Int = 0): T {
    addView(view, LinearLayout.LayoutParams(width, height).apply { topMargin = top; marginStart = start })
    return view
}

fun <T : View> FrameLayout.put(view: T, width: Int = MATCH, height: Int = MATCH, gravity: Int = Gravity.TOP or Gravity.START, left: Int = 0, top: Int = 0, right: Int = 0, bottom: Int = 0): T {
    addView(view, FrameLayout.LayoutParams(width, height, gravity).apply { setMargins(left, top, right, bottom) })
    return view
}

/* ---------------------------------------------------------------- Zahlen und Zeiten */

fun duration(ticks: Long): String {
    val minutes = (ticks / 600_000_000).toInt()
    if (minutes <= 0) return ""
    val h = minutes / 60
    val m = minutes % 60
    return if (h > 0 && m == 0) tr("$h Std.", "${h}h") else if (h > 0) tr("$h Std. $m Min.", "${h}h ${m}m") else tr("$m Min.", "${m}m")
}

fun decimal(value: Double): String = String.format(Texts.locale, "%.1f", value)

fun ageColor(rating: String): Int = when (Kids.age(rating)) {
    null -> Look.now.text
    in 0..11 -> (if (Look.now.light) 0xFF15803D else 0xFF4ADE80).toInt()
    in 12..15 -> (if (Look.now.light) 0xFF92600A else 0xFFFACC15).toInt()
    in 16..17 -> (if (Look.now.light) 0xFFC2410C else 0xFFFB923C).toInt()
    else -> (if (Look.now.light) 0xFFB91C1C else 0xFFF87171).toInt()
}
