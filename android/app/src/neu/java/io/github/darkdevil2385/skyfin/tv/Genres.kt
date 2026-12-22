package io.github.darkdevil2385.skyfin.tv

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import org.json.JSONObject
import java.util.Calendar
import kotlin.math.cos
import kotlin.math.sin

/** Karten für Genres und Studios. Welche Bilder darauf sind, bleibt einen Tag lang gleich, damit sie aus dem Speicher kommen. */
object Facets {
    private val styles = mapOf(
        "Slices" to Triple("Backdrop", 640, 4), "CoverFlow" to Triple("Backdrop", 480, 7), "PosterFlow" to Triple("Primary", 260, 5),
        "PosterSlices" to Triple("Primary", 360, 3), "PosterWall" to Triple("Primary", 180, 12), "CoverWall" to Triple("Backdrop", 320, 12),
    )

    /** [kind] ist „Genres“ oder „Studios“. */
    fun load(kind: String, parent: String?, types: String?, limit: Int? = null): List<Item> {
        val one = kind.dropLast(1)
        val found = Api.get(kind, "userId" to Api.userId, "ParentId" to parent, "IncludeItemTypes" to types, "SortBy" to "SortName", "Limit" to limit, "EnableTotalRecordCount" to false).list("Items")
        val all = Kids.facets(found, kind, parent, types)
        val known = shelf()
        return Titles.apply(all.map { json ->
            Item(JSONObject().put("skyfinPicture", known.text(json.text("Id") + parent.orEmpty())).put("Id", json.text("Id")).put("Name", json.text("Name")).put("Type", one).put("skyfinParent", parent.orEmpty()).put("skyfinTypes", types.orEmpty())
                .put("ImageTags", json.optJSONObject("ImageTags") ?: JSONObject()))
        })
    }

    private fun shelf(): JSONObject {
        val style = Config.now.text("genreCards")
        val day = Calendar.getInstance().let { it.get(Calendar.YEAR) * 1000 + it.get(Calendar.DAY_OF_YEAR) }
        return Shelf.read("genres-${Api.userId}")?.takeIf { it.optInt("day") == day && it.text("style") == style && it.text("kids") == Kids.print }
            ?: JSONObject().put("day", day).put("style", style).put("kids", Kids.print)
    }

    /** Bilder aussuchen. Dauert je Karte eine Abfrage, deshalb erst, wenn die Karten schon stehen. */
    fun dress(items: List<Item>, done: (Item) -> Unit) {
        val style = Config.now.text("genreCards")
        val shelf = shelf()
        var changed = false
        items.filter { it.json.text("skyfinPicture").isEmpty() && !(it.type == "Studio" && it.tags.has("Thumb")) }.chunked(4).forEach { some ->
            Api.all(some.map { item ->
                {
                    val key = item.id + item.json.text("skyfinParent")
                    val known = synchronized(shelf) { shelf.text(key) }
                    val picture = known.ifEmpty { choose(item, style).also { if (it.isNotEmpty()) synchronized(shelf) { shelf.put(key, it); changed = true } } }
                    if (picture.isNotEmpty()) {
                        item.json.put("skyfinPicture", picture)
                        done(item)
                    }
                }
            })
        }
        if (changed) Shelf.write("genres-${Api.userId}", shelf)
    }

    private fun choose(item: Item, style: String): String {
        val (type, width, count) = (if (item.type == "Genre") styles[style] else null) ?: Triple("Backdrop", 640, 1)
        val urls = Kids.filter(Api.get(
            "Items", "userId" to Api.userId, (if (item.type == "Genre") "GenreIds" else "StudioIds") to item.id, "ParentId" to item.json.text("skyfinParent").ifEmpty { null },
            "Recursive" to true, "IncludeItemTypes" to item.json.text("skyfinTypes").ifEmpty { "Movie,Series" }, "ImageTypes" to type, "SortBy" to "Random",
            "Limit" to if (Kids.active) 60 else count, "EnableImageTypes" to type, "ImageTypeLimit" to 1, "EnableTotalRecordCount" to false,
        ).list("Items").map(::Item)).take(count).mapNotNull { one ->
            val tag = if (type == "Backdrop") one.json.names("BackdropImageTags").firstOrNull() else one.tags.text("Primary").ifEmpty { null }
            tag?.let { Api.url("Items/${one.id}/Images/${if (type == "Backdrop") "Backdrop/0" else "Primary"}", "tag" to it, "fillWidth" to width, "quality" to 85, "format" to "Webp") }
        }
        return if (urls.size > 1 && item.type == "Genre" && style in styles) "${Images.SET}$style|${urls.joinToString("|")}" else urls.firstOrNull().orEmpty()
    }
}

/** Zeichnet die Genre-Karten wie „GenreCards“ in skyfin.js, dort auf einer Fläche von 960 × 540. */
object GenreSet {
    private const val W = 960f
    private const val H = 540f
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)

    private fun crop(picture: Bitmap, w: Float, h: Float): Rect {
        val scale = maxOf(w / picture.width, h / picture.height)
        val (wide, high) = w / scale to h / scale
        val (x, y) = (picture.width - wide) / 2 to (picture.height - high) * 0.3f
        return Rect(x.toInt(), y.toInt(), (x + wide).toInt(), (y + high).toInt())
    }

    private fun put(canvas: Canvas, picture: Bitmap, x: Float, y: Float, w: Float, h: Float, light: Float = 1f) {
        val paint = Paint(paint)
        if (light < 1) paint.colorFilter = ColorMatrixColorFilter(floatArrayOf(light, 0f, 0f, 0f, 0f, 0f, light, 0f, 0f, 0f, 0f, 0f, light, 0f, 0f, 0f, 0f, 0f, 1f, 0f))
        canvas.drawBitmap(picture, crop(picture, w, h), RectF(x, y, x + w, y + h), paint)
    }

    private fun shape(vararg points: Float) = Path().apply {
        moveTo(points[0], points[1])
        for (at in 2 until points.size step 2) lineTo(points[at], points[at + 1])
        close()
    }

    fun draw(style: String, pictures: List<Bitmap>): Bitmap {
        val result = Bitmap.createBitmap(480, 270, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(result)
        canvas.scale(result.width / W, result.height / H)
        canvas.drawColor(0xFF090D1B.toInt())
        when (style) {
            "Slices", "PosterSlices" -> slices(canvas, pictures, if (style == "Slices") 122f else 84f)
            "CoverFlow", "PosterFlow" -> flow(canvas, pictures)
            else -> if (style == "PosterWall") wall(canvas, pictures, 169f, 249f) else wall(canvas, pictures, 300f, 169f)
        }
        return result
    }

    private fun slices(canvas: Canvas, pictures: List<Bitmap>, slant: Float) {
        val n = pictures.size
        val line = 3.5f
        pictures.forEachIndexed { i, picture ->
            val x = i * W / n
            val end = (i + 1) * W / n
            val topLeft = if (i == 0) 0f else x + slant / 2 + line
            val bottomLeft = if (i == 0) 0f else x - slant / 2 + line
            val topRight = if (i == n - 1) W else end + slant / 2 - line
            val bottomRight = if (i == n - 1) W else end - slant / 2 - line
            canvas.save()
            canvas.clipPath(shape(topLeft, 0f, topRight, 0f, bottomRight, H, bottomLeft, H))
            put(canvas, picture, bottomLeft, 0f, topRight - bottomLeft, H)
            canvas.restore()
        }
    }

    private fun flow(canvas: Canvas, pictures: List<Bitmap>) {
        val n = if (pictures.size > 5) 7 else if (pictures.size > 3) 5 else 3
        val step = mapOf(3 to 250f, 5 to 172f, 7 to 122f).getValue(n)
        val mid = (n - 1) / 2
        // Unscharf heißt hier: winzig gerechnet und wieder groß gezogen.
        put(canvas, Bitmap.createScaledBitmap(pictures[0], 32, 18, true), -W * 0.06f, -H * 0.06f, W * 1.12f, H * 1.12f, 0.28f)
        val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFBEC3D7.toInt() }
        for (k in mid downTo 0) for (side in if (k > 0) listOf(-1, 1) else listOf(0)) {
            val w = 284f
            val skew = if (k > 0) 16f else 0f
            val h = w * 1.52f * (1 - 0.12f * k) + 2 * skew
            val x = W / 2 + side * k * step - w / 2
            val y = H / 2 - h / 2
            fun path(gap: Float): Path {
                val (left, right) = if (side < 0) 2 * skew to 0f else 0f to (if (k > 0) 2 * skew else 0f)
                return shape(x + gap, y + left + gap, x + w - gap, y + right + gap, x + w - gap, y + h - right - gap, x + gap, y + h - left - gap)
            }
            if (k == 0) canvas.drawRect(x - 14, y - 14, x + w + 14, y + h + 14, Paint().apply { color = 0x66030410 })
            canvas.drawPath(path(0f), edge)
            canvas.save()
            canvas.clipPath(path(2f))
            put(canvas, pictures[(mid + side * k) % pictures.size], x, y, w, h, 1 - 0.14f * k)
            canvas.restore()
        }
    }

    private fun wall(canvas: Canvas, pictures: List<Bitmap>, w: Float, h: Float) {
        val angle = -0.196
        val (sin, cos) = sin(angle) to cos(angle)
        canvas.save()
        canvas.rotate(-11.2f, W / 2, H / 2)
        for (row in -3..3) for (column in -5..5) {
            val x = column * (w + 5) - w / 2 + if (row % 2 != 0) w * 0.27f else 0f
            val y = row * (h + 5) - h / 2
            val corners = listOf(x to y, x + w to y, x to y + h, x + w to y + h).map { (a, b) -> a * cos - b * sin to a * sin + b * cos }
            if (corners.maxOf { it.first } <= -W / 2 || corners.minOf { it.first } >= W / 2 || corners.maxOf { it.second } <= -H / 2 || corners.minOf { it.second } >= H / 2) continue
            put(canvas, pictures[(column + row * 5 + 100 * pictures.size) % pictures.size], W / 2 + x, H / 2 + y, w, h)
        }
        canvas.restore()
    }
}
