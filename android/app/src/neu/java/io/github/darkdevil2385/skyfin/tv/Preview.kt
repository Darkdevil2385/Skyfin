package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.view.View
import androidx.core.graphics.ColorUtils
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/**
 * Die Startseite im Kleinen, gezeichnet mit Werten, die noch nicht gespeichert sind.
 * Gerechnet wird in den Maßen des ganzen Bildschirms (960 × 540) und am Ende verkleinert, so stimmen alle Verhältnisse.
 */
@SuppressLint("ViewConstructor")
class Preview(context: Context) : View(context) {
    private inner class Slot : Frame {
        @Volatile
        override var wanted: String? = null
        var picture: Picture? = null
        override fun show(picture: Picture?) {
            this.picture = picture
            invalidate()
        }
    }

    /** Was gerade eingestellt wird: "menu" klappt das Menü auf, "genres" zeigt die Reihe mit den Genre-Karten. */
    var aim = ""
        set(next) {
            if (field == next) return
            field = next
            if (next == "genres") load()
            invalidate()
        }

    private var config = JSONObject()
    private var look = Look.now
    private var scale = 1f
    private var entries = listOf<Pair<Int, String>>()
    /** Name der Reihe und ob sie breite Karten hat. */
    private var titles = listOf<Pair<String, Boolean>>()
    private var slide: Item? = null
    private var films = listOf<Item>()
    private var begun = listOf<Item>()
    private val back = Slot()
    private val posters = List(9) { Slot() }
    private val wides = List(6) { Slot() }
    private val genres = List(5) { Slot() }
    private var glow: Bitmap? = null
    private var lit: Any? = null
    private var base = 0

    private val plain = Paint(Paint.ANTI_ALIAS_FLAG)
    private val image = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = TextPaint(Paint.ANTI_ALIAS_FLAG)
    private val area = RectF()
    private val place = Matrix()
    private val edge = Path()
    private val symbols = HashMap<Int, Drawable>()
    private val unit get() = 1f.dp

    fun content(slide: Item?, films: List<Item>, begun: List<Item>) {
        this.slide = slide
        this.films = films
        this.begun = begun
        load()
    }

    fun wear(config: JSONObject, entries: List<Pair<Int, String>>, titles: List<Pair<String, Boolean>>) {
        this.config = config
        this.entries = entries
        this.titles = titles
        look = Look(config)
        scale = config.optInt("uiScalePercent", 100).coerceIn(80, 130) / 100f
        load()
        invalidate()
    }

    private fun load() {
        val shape = if (look.banner) Shape(640, 166 * (look.heroTop - 40) / 224, 0.25f, floatArrayOf(0f, 0f, 0.06f, 0.08f, 0.3f, 0.3f, 0.62f, 0.88f, 0.78f, 1f, 1f, 1f), floatArrayOf(0f, 1f, 0.62f, 1f, 1f, 0.45f), soft = true, own = look)
        else Shape(640, 288, 0.2f, floatArrayOf(0f, 0.1f, 0.35f, 0.32f, 0.7f, 0.92f, 1f, 1f), floatArrayOf(0f, 1f, 0.4f, 1f, 1f, 0f), 0.9f, true, own = look)
        Images.into(back, slide?.backdrop(1280, 720), shape, keep = true)
        posters.forEachIndexed { at, slot -> Images.into(slot, films.getOrNull(at)?.poster(200, 300), keep = true) }
        wides.forEachIndexed { at, slot -> Images.into(slot, begun.getOrNull(at)?.wide(320, 180, false), keep = true) }
        // Nur wenn sie zu sehen sind: Jede Genre-Karte besteht aus mehreren Bildern.
        if (aim == "genres") genres.forEachIndexed { at, slot -> Images.into(slot, genre(at), keep = true) }
    }

    private fun genre(at: Int): String? {
        val style = config.text("genreCards")
        if (films.isEmpty()) return null
        val mine = List(12) { films[(at * 2 + it) % films.size] }
        if (style.isEmpty() || style == "Single") return mine[0].backdrop(320, 180)
        val urls = mine.take(if (style.endsWith("Wall")) 12 else if (style == "CoverFlow") 7 else if (style == "PosterFlow") 5 else 4)
            .mapNotNull { if (style.startsWith("Poster")) it.poster(260, 390) else it.backdrop(480, 270) }.distinct()
        return if (urls.size > 1) "${Images.SET}$style|${urls.joinToString("|")}" else urls.firstOrNull()
    }

    /* ---------------------------------------------------------------- Werkzeuge */

    private fun symbol(canvas: Canvas, id: Int, x: Float, y: Float, size: Float, color: Int) {
        val one = symbols.getOrPut(id) { context.getDrawable(id)!!.mutate() }
        one.setTint(color)
        canvas.save()
        canvas.translate(x, y)
        canvas.scale(size / 48f, size / 48f)
        one.setBounds(0, 0, 48, 48)
        one.draw(canvas)
        canvas.restore()
    }

    private fun words(canvas: Canvas, words: String, x: Float, y: Float, size: Float, face: Typeface, color: Int, room: Float = 2000f): Float {
        text.typeface = face
        text.textSize = size
        text.color = color
        val cut = TextUtils.ellipsize(words, text, room, TextUtils.TruncateAt.END).toString()
        canvas.drawText(cut, x, y, text)
        return text.measureText(cut)
    }

    private fun round(canvas: Canvas, left: Float, top: Float, wide: Float, high: Float, radius: Float, color: Int) {
        area.set(left, top, left + wide, top + high)
        plain.shader = null
        plain.color = color
        canvas.drawRoundRect(area, radius, radius, plain)
    }

    /** Füllt die Fläche mit dem Bild, überstehende Ränder fallen weg. */
    private fun fill(canvas: Canvas, bitmap: Bitmap, left: Float, top: Float, wide: Float, high: Float, radius: Float) {
        val size = maxOf(wide / bitmap.width, high / bitmap.height)
        place.setScale(size, size)
        place.postTranslate(left + (wide - bitmap.width * size) / 2, top + (high - bitmap.height * size) / 2)
        image.shader = BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(place) }
        area.set(left, top, left + wide, top + high)
        canvas.drawRoundRect(area, radius, radius, image)
    }

    /* ---------------------------------------------------------------- Zeichnen */

    override fun onMeasure(widthSpec: Int, heightSpec: Int) = MeasureSpec.getSize(widthSpec).let { setMeasuredDimension(it, it * 9 / 16) }

    override fun onDraw(canvas: Canvas) {
        val corner = 10f.dp
        edge.reset()
        edge.addRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), corner, corner, Path.Direction.CW)
        canvas.save()
        canvas.clipPath(edge)
        val size = width / 960f * scale
        canvas.scale(size, size)
        val w = 960f / scale
        val h = 540f / scale
        canvas.drawColor(look.background)
        val colors = back.picture?.colors
        if (colors != null && look.colorful) {
            if (lit !== colors || base != look.background) glow = Stage.glow(colors, look.background)
            lit = colors
            base = look.background
            glow?.let { canvas.drawBitmap(it, null, RectF(0f, 0f, w, h), image.apply { shader = null }) }
        }
        val top = look.heroTop.toFloat()
        val rows = top + 10f
        val poster = look.posterHeight / unit
        val wide = look.wideHeight / unit
        canvas.save()
        if (aim == "genres") canvas.translate(0f, -(rows + above(poster, wide) - 22f))
        hero(canvas, w, h, top)
        rows(canvas, rows, w, poster, wide)
        canvas.restore()
        menu(canvas, h)
        corner(canvas, w)
        canvas.restore()
        line.strokeWidth = 1f.dp
        line.color = fade(Look.now.text, 0.25f)
        canvas.drawRoundRect(0.5f.dp, 0.5f.dp, width - 0.5f.dp, height - 0.5f.dp, corner, corner, line)
    }

    private fun hero(canvas: Canvas, w: Float, h: Float, top: Float) {
        val banner = look.banner
        val right = w - 28f
        val picture = back.picture?.bitmap?.takeIf { look.pictures }
        if (banner) {
            round(canvas, 68f, 36f, right - 68f, top - 40f, 16f, look.background)
            picture?.let { fill(canvas, it, 68f, 36f, right - 68f, top - 40f, 16f) }
            area.set(68f, 36f, right, top - 4f)
            line.strokeWidth = 1f
            line.color = fade(look.text, 0.12f)
            canvas.drawRoundRect(area, 16f, 16f, line)
        } else picture?.let { canvas.drawBitmap(it, null, RectF(0f, 0f, w, h * 0.8f), image.apply { shader = null }) }
        val x = if (banner) 96f else 68f
        var y = if (banner) top - 4f - 20f else top - 12f
        // Von unten nach oben: Knöpfe, Beschreibung, Angaben, Titel.
        y -= 38f
        val resume = tr("Abspielen", "Play")
        text.typeface = look.face(true)
        text.textSize = 14f
        val long = text.measureText(resume) + 60f
        area.set(x, y, x + long, y + 38f)
        plain.shader = LinearGradient(x, y, x + long, y + 38f, look.accent, ColorUtils.blendARGB(look.accent, Color.WHITE, 0.3f), Shader.TileMode.CLAMP)
        canvas.drawRoundRect(area, 8f, 8f, plain)
        symbol(canvas, R.drawable.i_play, x + 14f, y + 9f, 20f, Color.WHITE)
        words(canvas, resume, x + 42f, y + 24f, 14f, look.face(true), Color.WHITE)
        val info = tr("Mehr Infos", "More info")
        val second = x + long + 10f
        round(canvas, second, y, text.measureText(info) + 60f, 38f, 8f, fade(look.text, 0.1f))
        symbol(canvas, R.drawable.i_info, second + 14f, y + 9f, 20f, look.text)
        words(canvas, info, second + 42f, y + 24f, 14f, look.face(true), look.text)
        dots(canvas, (68f + right) / 2, (if (banner) top - 4f else top) - 14f)
        val item = slide
        val about = item?.json?.text("Overview").orEmpty().ifEmpty { tr("Hier steht die Beschreibung des Titels.", "The description of the title appears here.") }
        if (look.heroLines > 0) {
            text.typeface = look.face(false)
            text.textSize = 13.5f
            text.color = look.soft
            val words = StaticLayout.Builder.obtain(about, 0, about.length, text, 480).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(3f, 1f).setMaxLines(look.heroLines).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).build()
            y -= 13f + words.height
            canvas.save()
            canvas.translate(x, y)
            words.draw(canvas)
            canvas.restore()
        } else y -= 5f
        y -= 13f
        var next = x
        listOf(item?.year?.toString().orEmpty(), duration(item?.ticks ?: 0)).filter(String::isNotEmpty).forEach { next += words(canvas, "$it  ·  ", next, y, 13f, look.face(true), look.text) }
        item?.rating?.takeIf { it.isNotEmpty() }?.let { words(canvas, it, next, y, 12f, look.face(true), ageColor(it)) }
        y -= 22f
        words(canvas, item?.title ?: "Skyfin", x, y, 30f, look.heading, look.text, 480f)
        y -= 38f
        words(canvas, if (item?.type == "Series") tr("Serie", "Show") else tr("Film", "Movie"), x, y, 12f, look.face(true), look.bright)
    }

    private fun dots(canvas: Canvas, middle: Float, y: Float) {
        val small = if (look.banner) 10f else 5f
        val quiet = fade(look.text, 0.3f)
        var x = middle - (24f + 4 * (small + 5f)) / 2
        repeat(5) { at ->
            val size = if (at == 1) 24f else small
            round(canvas, x, y, size, 5f, 2.5f, if (at == 1 && look.banner) fade(look.accent, 0.35f) else quiet)
            if (at == 1) round(canvas, x, y, 15f, 5f, 2.5f, if (look.banner) look.accentShown else look.text)
            x += size + 5f
        }
    }

    /** Höhe der Reihen über den Genre-Karten. */
    private fun above(poster: Float, wide: Float) = (titles.take(2).map { it.second }.ifEmpty { listOf(false, true) }).sumOf { (48f + if (it) wide else poster).toDouble() }.toFloat()

    private fun rows(canvas: Canvas, from: Float, w: Float, poster: Float, wide: Float) {
        val gap = look.gap / unit
        val radius = look.radius / unit
        fun title(y: Float, name: String) = words(canvas, name, 68f, y + 15f, 16f, look.heading, look.text, w - 160f)
        fun shade(x: Float, y: Float, a: Float, b: Float) {
            area.set(x, y, x + a, y + b)
            plain.shader = LinearGradient(0f, y + b - 64f, 0f, y + b, intArrayOf(0, 0x80000000.toInt(), 0xE0000000.toInt()), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
            canvas.drawRoundRect(area, radius, radius, plain)
        }
        fun card(slot: Slot, x: Float, y: Float, a: Float, b: Float) = slot.picture?.let { fill(canvas, it.bitmap, x, y, a, b, radius) } ?: round(canvas, x, y, a, b, radius, look.surface)
        var y = from
        val shown = titles.take(2).ifEmpty { listOf(tr("Zuletzt hinzugefügt", "Recently added") to false, tr("Weiterschauen", "Continue watching") to true) }
        fun upright() {
            var x = 68f
            var at = 0
            while (x < w && at < posters.size) {
                val long = poster * 2 / 3
                card(posters[at], x, y, long, poster)
                if (look.titles) {
                    shade(x, y, long, poster)
                    films.getOrNull(at)?.let { film ->
                        words(canvas, film.title, x + 8f, y + poster - 24f, 12.5f, look.face(true), Color.WHITE, long - 16f)
                        words(canvas, film.year?.toString().orEmpty(), x + 8f, y + poster - 9f, 11f, look.face(false), 0xC8FFFFFF.toInt())
                    }
                }
                // Eine gewählte Karte und ein Abzeichen: So sieht man Auswahl und Akzent gleich mit.
                if (at == 0) {
                    area.set(x + 1.5f, y + 1.5f, x + long - 1.5f, y + poster - 1.5f)
                    line.strokeWidth = 3f
                    line.color = Color.WHITE
                    canvas.drawRoundRect(area, radius, radius, line)
                }
                if (at == 1) {
                    round(canvas, x + 6f, 6f + y, 32f, 16f, 4f, look.accent)
                    words(canvas, tr("NEU", "NEW"), x + 11f, y + 17.5f, 10f, look.face(true), Color.WHITE)
                }
                x += long + gap
                at++
            }
        }
        fun across() {
            var x = 68f
            var at = 0
            while (x < w && at < wides.size) {
                val long = wide * 16 / 9
                card(wides[at], x, y, long, wide)
                shade(x, y, long, wide)
                begun.getOrNull(at)?.let { words(canvas, it.title, x + 8f, y + wide - 18f, 12.5f, look.face(true), Color.WHITE, long - 16f) }
                round(canvas, x + 8f, y + wide - 10f, long - 16f, 3f, 1.5f, 0x55FFFFFF)
                round(canvas, x + 8f, y + wide - 10f, (long - 16f) * (0.65f - at * 0.12f).coerceAtLeast(0.1f), 3f, 1.5f, look.bright)
                x += long + gap
                at++
            }
        }
        shown.forEach { (name, flat) ->
            title(y, name)
            y += 30f
            if (flat) across() else upright()
            y += (if (flat) wide else poster) + 18f
        }
        if (aim != "genres") return
        title(y, "Genres")
        y += 30f
        val names = films.flatMap { it.json.names("Genres") }.distinct().ifEmpty { listOf(tr("Abenteuer", "Adventure"), "Drama", tr("Komödie", "Comedy"), "Thriller", "Animation") }
        repeat(genres.size * 2) { index ->
            val long = wide * 16 / 9
            val fits = maxOf(1, ((w - 68f) / (long + gap)).toInt())
            if (index >= fits * 2 || index >= genres.size) return@repeat
            val left = 68f + (index % fits) * (long + gap)
            val high = y + (index / fits) * (wide + gap)
            card(genres[index], left, high, long, wide)
            round(canvas, left, high, long, wide, radius, 0x59020514)
            val name = names[index % names.size]
            text.typeface = look.heading
            text.textSize = 19f
            words(canvas, name, left + (long - minOf(text.measureText(name), long - 24f)) / 2, high + wide / 2 + 7f, 19f, look.heading, Color.WHITE, long - 24f)
        }
    }

    private fun menu(canvas: Canvas, h: Float) {
        val open = aim == "menu"
        val wide = if (open) 236f else 60f
        plain.shader = if (open) null else LinearGradient(0f, 0f, 60f, 0f, fade(look.background, 0.75f), fade(look.background, 0f), Shader.TileMode.CLAMP)
        plain.color = if (open) look.background else Color.BLACK
        canvas.drawRect(0f, 0f, wide, h, plain)
        symbol(canvas, R.drawable.i_account, 19f, 31f, 23f, fade(look.text, 0.7f))
        if (open) words(canvas, tr("Profil", "Profile"), 58f, 48f, 15f, look.menu, look.text)
        val step = minOf(44f, (h - 88f) / maxOf(1, entries.size))
        entries.forEachIndexed { at, (icon, name) ->
            val y = 78f + at * step
            val home = icon == R.drawable.i_home
            symbol(canvas, icon, 19f, y + step / 2 - 12f, 23f, if (home) look.bright else fade(look.text, 0.7f))
            if (open) words(canvas, name, 58f, y + step / 2 + 5f, 15f, look.menu, if (home) look.bright else look.text, 168f)
        }
    }

    private fun corner(canvas: Canvas, w: Float) {
        val now = System.currentTimeMillis()
        val logo = Corner.logo(context, 24.dp)
        canvas.drawBitmap(logo, null, RectF(w - 52f, 7f, w - 28f, 31f), image.apply { shader = null })
        val time = Times.clock(now)
        text.typeface = look.face(true)
        text.textSize = 14f
        var x = w - 61f - text.measureText(time)
        words(canvas, time, x, 24f, 14f, look.face(true), look.text)
        if (!config.optBoolean("showDate", true)) return
        val day = Times.day(now)
        text.typeface = look.face(false)
        x -= 8f + text.measureText(day)
        words(canvas, day, x, 24f, 14f, look.face(false), look.soft)
    }
}
