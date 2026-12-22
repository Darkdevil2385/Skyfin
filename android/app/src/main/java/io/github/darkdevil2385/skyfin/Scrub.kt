package io.github.darkdevil2385.skyfin

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.view.View
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Vorschaubild über der Zeitleiste, solange gespult wird. Jellyfin legt dafür Kachelbilder an („Trickplay“):
 * viele kleine Bilder in einem Raster, eines alle paar Sekunden. Gibt es keine, bleibt die Vorschau einfach weg.
 */
@SuppressLint("ViewConstructor")
class Scrub(context: Context, private val server: String, private val auth: String) : View(context) {
    private val unit = resources.displayMetrics.density
    private val main = Handler(Looper.getMainLooper())
    private val image = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2 * unit; color = Color.WHITE }
    private val shade = Paint().apply { color = 0xFF000000.toInt() }
    private val edge = Path()
    private val from = Rect()
    private val area = RectF()

    /**
     * Kachelbilder dieses Titels; ältere fallen heraus, wenn lange gespult wird. Eine Kachel mit 10 × 10 Bildern
     * zu 320 Pixeln ist groß: höchstens 24 MB, damit auch kleine Sticks Luft behalten.
     */
    private val tiles = object : LruCache<Int, Bitmap>(24 shl 20) {
        override fun sizeOf(key: Int, value: Bitmap) = value.byteCount
    }
    private val decode = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 }
    private val loading = HashSet<Int>()
    private var item = ""
    private var source = ""
    private var size = 0
    private var spec: JSONObject? = null
    private var shown = -1

    /** Gibt es Vorschaubilder für diesen Titel? */
    val ready get() = spec != null

    /** Neuer Titel: welche Kachelbilder es gibt. Bevorzugt die Größe um 320 Pixel. */
    fun set(json: JSONObject, itemId: String, sourceId: String) {
        clear()
        val all = json.optJSONObject("Trickplay") ?: return
        val sizes = all.optJSONObject(sourceId) ?: all.keys().asSequence().firstOrNull()?.let { all.optJSONObject(it) } ?: return
        val best = sizes.keys().asSequence().mapNotNull { it.toIntOrNull() }.minByOrNull { Math.abs(it - 320) } ?: return
        val one = sizes.optJSONObject(best.toString()) ?: return
        if (one.optInt("Interval") <= 0 || one.optInt("TileWidth") <= 0 || one.optInt("TileHeight") <= 0) return
        item = itemId
        source = sourceId
        size = best
        spec = one
    }

    fun clear() {
        spec = null
        item = ""
        tiles.evictAll()
        loading.clear()
        hide()
    }

    /** An der Stelle [position] (Millisekunden) über dem Punkt [x] der Zeitleiste zeigen; [top] ist ihre Oberkante. */
    fun show(position: Long, x: Float, top: Float) {
        val spec = spec ?: return
        val count = spec.optInt("ThumbnailCount").takeIf { it > 0 } ?: Int.MAX_VALUE
        val index = (position / spec.optInt("Interval")).toInt().coerceIn(0, count - 1)
        val wide = layoutParams?.width?.takeIf { it > 0 } ?: width
        val high = layoutParams?.height?.takeIf { it > 0 } ?: height
        val parent = (parent as? View)?.width ?: 0
        translationX = (x - wide / 2f).coerceIn(16 * unit, maxOf(16 * unit, parent - wide - 16 * unit))
        translationY = top - high - 14 * unit
        if (index != shown) {
            shown = index
            invalidate()
        }
        visibility = VISIBLE
    }

    fun hide() {
        visibility = GONE
        shown = -1
    }

    override fun onDraw(canvas: Canvas) {
        val spec = spec ?: return
        if (shown < 0) return
        val across = spec.optInt("TileWidth")
        val per = across * spec.optInt("TileHeight")
        val tile = shown / per
        val place = shown % per
        val round = 8 * unit
        area.set(0f, 0f, width.toFloat(), height.toFloat())
        edge.reset()
        edge.addRoundRect(area, round, round, Path.Direction.CW)
        canvas.save()
        canvas.clipPath(edge)
        canvas.drawRect(area, shade)
        val picture = tiles.get(tile)
        if (picture == null) fetch(tile) else {
            val w = spec.optInt("Width").takeIf { it > 0 } ?: (picture.width / across)
            val h = spec.optInt("Height").takeIf { it > 0 } ?: (picture.height / spec.optInt("TileHeight"))
            from.set(place % across * w, place / across * h, place % across * w + w, place / across * h + h)
            canvas.drawBitmap(picture, from, area, image)
        }
        canvas.restore()
        area.inset(1 * unit, 1 * unit)
        canvas.drawRoundRect(area, round, round, line)
    }

    private fun fetch(tile: Int) {
        if (!loading.add(tile)) return
        val wanted = item
        val url = "$server/Videos/$item/Trickplay/$size/$tile.jpg?mediaSourceId=$source"
        thread {
            val picture = runCatching {
                val connection = URL(url).openConnection() as HttpURLConnection
                try {
                    connection.connectTimeout = 10000
                    connection.readTimeout = 20000
                    connection.setRequestProperty("Authorization", auth)
                    if (connection.responseCode !in 200..299) null else connection.inputStream.use { BitmapFactory.decodeStream(it, null, decode) }
                } finally {
                    connection.disconnect()
                }
            }.getOrNull()
            main.post {
                if (wanted != item) return@post
                if (picture != null) tiles.put(tile, picture)
                // Ging es nicht, darf es später noch einmal versucht werden.
                loading.remove(tile)
                if (picture != null) invalidate()
            }
        }
    }
}
