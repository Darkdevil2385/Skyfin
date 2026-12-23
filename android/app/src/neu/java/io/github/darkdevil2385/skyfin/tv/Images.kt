package io.github.darkdevil2385.skyfin.tv

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import android.util.LruCache
import androidx.core.graphics.ColorUtils
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.LinkedBlockingDeque
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** Etwas, das ein Bild zeigt. Wird es inzwischen für ein anderes gebraucht, verfällt das alte. */
interface Frame {
    var wanted: String?
    fun show(picture: Picture?)
}

class Picture(val bitmap: Bitmap, val colors: IntArray? = null)

/** Zeichnet ein geladenes Bild einmal fertig; [name] unterscheidet die Fassungen im Speicher. */
interface Bake {
    val name: String
    fun draw(from: Bitmap): Picture
}

/** Bilder laden und behalten: erst im Arbeitsspeicher, dann auf dem Gerät, zuletzt beim Server. */
object Images {
    const val SET = "set:"

    /** „page:“ und die Seite einer Sendung: Der Server sagt, welches Titelbild dazu gehört. */
    const val PAGE = "page:"
    private const val DISK = 160L shl 20

    private val memory = object : LruCache<String, Picture>((Runtime.getRuntime().maxMemory() / 4).coerceIn(24L shl 20, 72L shl 20).toInt()) {
        override fun sizeOf(key: String, value: Picture) = value.bitmap.allocationByteCount
    }

    /** Zuletzt Verlangtes zuerst: Beim schnellen Blättern zählt, was jetzt zu sehen ist. */
    private val line = object : LinkedBlockingDeque<Runnable>() {
        override fun offer(task: Runnable) = offerFirst(task)
    }
    private val pool = ThreadPoolExecutor(4, 4, 20, TimeUnit.SECONDS, line) { Thread(it, "bilder").apply { priority = Thread.MIN_PRIORITY + 1 } }

    private val folder by lazy { File(Api.app.cacheDir, "bilder").apply { mkdirs() } }

    /** [shape] zeichnet das Bild einmal fertig (Ausschnitt, weiche Ränder), damit danach nichts mehr zu rechnen ist. */
    fun into(frame: Frame, url: String?, shape: Bake? = null, keep: Boolean = false) {
        val name = url?.plus(shape?.name.orEmpty())
        if (name != null && frame.wanted == name) return
        frame.wanted = name
        if (url == null || name == null) return frame.show(null)
        memory.get(name)?.let { return frame.show(it) }
        if (!keep) frame.show(null)
        pool.execute {
            if (frame.wanted != name) return@execute
            val picture = memory.get(name) ?: runCatching { load(url, shape) }.getOrNull()
            if (picture != null) memory.put(name, picture)
            main.post {
                if (frame.wanted != name) return@post
                if (picture == null) frame.wanted = null
                frame.show(picture)
            }
        }
    }

    /** Schon bereitlegen, was als Nächstes gebraucht wird. */
    fun prepare(url: String?, shape: Bake? = null) {
        val name = (url ?: return) + shape?.name.orEmpty()
        if (memory.get(name) == null) pool.execute { if (memory.get(name) == null) runCatching { load(url, shape) }.getOrNull()?.let { memory.put(name, it) } }
    }

    private fun place(url: String) = File(folder, MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) })

    /** Genre-Karten: mehrere Bilder zu einem zusammensetzen und das Ergebnis behalten. */
    private fun compose(url: String, target: File): Boolean {
        val parts = url.removePrefix(SET).split('|')
        val pictures = parts.drop(1).mapNotNull { one ->
            val file = place(one)
            if (file.exists() || fetch(one, file)) BitmapFactory.decodeFile(file.path) else null
        }
        if (pictures.isEmpty()) return false
        val part = File.createTempFile("neu", null, folder)
        @Suppress("DEPRECATION")
        part.outputStream().use { GenreSet.draw(parts[0], pictures).compress(Bitmap.CompressFormat.WEBP, 88, it) }
        return part.renameTo(target)
    }

    private fun cover(page: String, target: File): Boolean {
        val image = Api.get("Skyfin/mediathek/image", "page" to page).text("image")
        return image.isNotEmpty() && fetch(image, target)
    }

    private fun load(url: String, shape: Bake?): Picture? {
        val file = place(url)
        if (file.exists()) file.setLastModified(System.currentTimeMillis()) else if (!(if (url.startsWith(SET)) compose(url, file) else if (url.startsWith(PAGE)) cover(url.removePrefix(PAGE), file) else fetch(url, file))) return null
        val options = BitmapFactory.Options()
        // So liegt das Bild gleich dort, wo die Grafikkarte es liest.
        if (shape == null && Build.VERSION.SDK_INT >= 26) options.inPreferredConfig = Bitmap.Config.HARDWARE
        val bitmap = BitmapFactory.decodeFile(file.path, options)
        if (bitmap == null) file.delete()
        return bitmap?.let { if (shape == null) Picture(it) else shape.draw(it) }
    }

    private fun fetch(url: String, target: File): Boolean {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 8000
        connection.readTimeout = 20000
        connection.setRequestProperty("Accept", "image/webp,image/png,image/jpeg")
        if (connection.responseCode != 200) {
            connection.errorStream?.close()
            return false
        }
        val part = File.createTempFile("neu", null, folder)
        connection.inputStream.use { from -> part.outputStream().use { from.copyTo(it) } }
        return part.renameTo(target)
    }

    /** Alte Bilder wegräumen: Auf einem Stick ist Platz knapp. */
    fun tidy() = work.execute {
        var size = 0L
        folder.listFiles()?.sortedByDescending { it.lastModified() }?.forEach { file ->
            size += file.length()
            if (size > DISK) file.delete()
        }
    }

    fun shrink() = memory.trimToSize(memory.maxSize() / 3)
}

/**
 * Bringt ein Hintergrundbild auf seine Fläche und blendet die Ränder aus.
 * [side] und [bottom]: Deckkraft von links nach rechts und von oben nach unten, abwechselnd Stelle und Wert.
 */
class Shape(private val wide: Int, private val high: Int, private val top: Float, private val side: FloatArray, private val bottom: FloatArray, private val strength: Float = 1f, private val soft: Boolean = false, private val own: Look? = null) : Bake {
    /** [own]: noch nicht gespeicherte Werte, für die Vorschau in „Skyfin anpassen“. */
    private val look get() = own ?: Look.now
    private val width get() = if (look.fine && own == null) wide * 3 / 2 else wide
    private val height get() = if (look.fine && own == null) high * 3 / 2 else high
    private val blur get() = if (soft) look.blur else 0
    override val name get() = "#$width:$height:$strength:${side.size}:$blur:${look.dim}"

    /** Weichzeichnen im Kleinen und wieder groß ziehen: sieht gleich aus und kostet einen Bruchteil. */
    private fun blurred(from: Bitmap): Bitmap {
        if (blur == 0) return from
        val w = maxOf(24, 1280 / blur)
        val h = maxOf(14, w * from.height / from.width)
        var small = from
        while (small.width / 2 > w) small = Bitmap.createScaledBitmap(small, small.width / 2, small.height / 2, true)
        small = Bitmap.createScaledBitmap(small, w, h, true)
        var now = IntArray(w * h)
        small.getPixels(now, 0, w, 0, 0, w, h)
        repeat(2) {
            for ((dx, dy) in listOf(1 to 0, 0 to 1)) {
                val next = IntArray(now.size)
                for (y in 0 until h) for (x in 0 until w) {
                    val a = now[(y - dy).coerceAtLeast(0) * w + (x - dx).coerceAtLeast(0)]
                    val b = now[y * w + x]
                    val c = now[(y + dy).coerceAtMost(h - 1) * w + (x + dx).coerceAtMost(w - 1)]
                    fun mix(shift: Int) = (((a shr shift) and 255) + 2 * ((b shr shift) and 255) + ((c shr shift) and 255)) / 4 shl shift
                    next[y * w + x] = (0xFF shl 24) or mix(16) or mix(8) or mix(0)
                }
                now = next
            }
        }
        return Bitmap.createBitmap(now, w, h, Bitmap.Config.ARGB_8888)
    }

    private fun fade(canvas: Canvas, width: Int, height: Int, stops: FloatArray, across: Boolean) {
        val places = FloatArray(stops.size / 2) { stops[it * 2] }
        // Weniger Abdunklung heißt: mehr vom Bild. Wo es unten ganz ausläuft, bleibt es dabei, sonst gäbe es eine Kante.
        val dim = if (across || stops.last() > 0) look.dim else 1f
        val colors = IntArray(stops.size / 2) { ((1 - (1 - stops[it * 2 + 1]) * dim) * 255).toInt() shl 24 }
        val paint = Paint()
        paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
        paint.shader = LinearGradient(0f, 0f, if (across) width.toFloat() else 0f, if (across) 0f else height.toFloat(), colors, places, Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
    }

    override fun draw(from: Bitmap): Picture {
        val (width, height) = width to height
        val result = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(result)
        val scale = maxOf(width / from.width.toFloat(), height / from.height.toFloat())
        val w = from.width * scale
        val h = from.height * scale
        val x = (width - w) / 2
        val y = (height - h) * top
        canvas.drawBitmap(blurred(from), null, RectF(x, y, x + w, y + h), Paint(Paint.FILTER_BITMAP_FLAG).apply { alpha = ((1 - (1 - strength) * look.dim) * 255).toInt() })
        if (side.isNotEmpty()) fade(canvas, width, height, side, true)
        if (bottom.isNotEmpty()) fade(canvas, width, height, bottom, false)
        val colors = colors(from)
        val ready = if (Build.VERSION.SDK_INT >= 26) result.copy(Bitmap.Config.HARDWARE, false) ?: result else result
        return Picture(ready, colors)
    }

    /** Die drei Farben, in denen der Hintergrund leuchtet; dieselbe Rechnung wie im Plugin („Palette“ in skyfin.js). */
    private fun colors(from: Bitmap): IntArray {
        val w = 48
        val h = 27
        val small = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        Canvas(small).drawBitmap(from, null, Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
        val pixels = IntArray(w * h)
        small.getPixels(pixels, 0, w, 0, 0, w, h)
        val groups = Array(5) { ArrayList<Int>() } // kräftig, dunkel kräftig, hell kräftig, matt, dunkel matt
        val tones = IntArray(pixels.size)
        val hsl = FloatArray(3)
        for (at in pixels.indices) {
            ColorUtils.colorToHSL(pixels[at], hsl)
            tones[at] = (hsl[0] / 30).toInt()
            val light = hsl[2]
            if (light < 0.05f || light > 0.95f) continue
            if (hsl[1] >= 0.35f) groups[if (light < 0.3f) 1 else if (light > 0.7f) 2 else 0].add(at)
            else if (light < 0.3f) groups[4].add(at)
            else if (light <= 0.7f) groups[3].add(at)
        }
        fun pick(group: Int): Int? {
            val all = groups[group]
            if (all.size < w * h * 0.01) return null
            val most = all.groupBy { tones[it] }.values.maxByOrNull { it.size }!!
            fun mean(shift: Int) = most.sumOf { (pixels[it] shr shift) and 255 } / most.size
            return (mean(16) shl 16) or (mean(8) shl 8) or mean(0)
        }
        fun cool(color: Int): Boolean {
            val red = (color shr 16) and 255
            val blue = color and 255
            return blue > red && blue + ((color shr 8) and 255) > red * 1.5
        }
        val vibrant = pick(0)
        val muted = pick(3)
        val second = vibrant?.takeIf(::cool) ?: muted?.takeIf(::cool) ?: vibrant ?: muted
        fun tint(color: Int?, strength: Float) = if (color == null) 0 else color or ((strength * 255).toInt() shl 24)
        return intArrayOf(tint(pick(1) ?: pick(4), 0.4f), tint(second, 0.4f), tint(vibrant ?: pick(2), 0.35f))
    }
}
