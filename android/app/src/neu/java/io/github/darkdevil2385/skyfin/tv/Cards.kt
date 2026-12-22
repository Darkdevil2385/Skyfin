package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.leanback.widget.BaseGridView
import androidx.leanback.widget.HorizontalGridView
import androidx.leanback.widget.VerticalGridView
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale

enum class Kind { POSTER, WIDE, EPISODE, PERSON, GENRE, SQUARE }

private val bold = Typeface.create("sans-serif-medium", Typeface.NORMAL)

/**
 * Eine Karte, in einem Zug gezeichnet. Kein Baum aus Text- und Bildfeldern: Davon liegen Dutzende auf dem Bildschirm,
 * und beim Blättern zählt auf einem schwachen Stick jede einzelne.
 */
@SuppressLint("ViewConstructor")
class CardView(context: Context, private val kind: Kind, private val w: Int, private val h: Int, private val ranked: Boolean) : View(context), Frame {
    @Volatile
    override var wanted: String? = null
    private val look = Look.now
    private val before = if (ranked) w * 6 / 10 else 0
    private val area = RectF(before.toFloat(), 0f, before + w.toFloat(), h.toFloat())
    private val radius = if (kind == Kind.PERSON) w / 2f else look.radius
    private val image = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val place = Matrix()
    private var ready = false
    private var item: Item? = null
    private var head = ""
    private var line = ""
    private var right = ""
    private var badge = ""

    /** Die Reihe verlangt Titel unter den Karten, auch wenn sie sonst aus sind. */
    var titled = false

    /** Gemerktes bekommt ein Herz, wie in den Listen der Weboberfläche. */
    var hearts = false
    private val person by lazy { context.getDrawable(io.github.darkdevil2385.skyfin.R.drawable.i_person)!!.mutate().apply { setTint(look.soft) } }
    private val heart by lazy { context.getDrawable(io.github.darkdevil2385.skyfin.R.drawable.i_heart)!!.mutate().apply { setTint(0xFFEF4444.toInt()) } }

    init {
        isFocusable = true
        isClickable = true
        isLongClickable = true
        defaultFocusHighlightEnabled(false)
        title.typeface = look.face(true)
        title.textSize = 12.5f.dp
        small.typeface = look.face(false)
        small.textSize = 11f.dp
        genre.textSize = 19f.dp
        tiny.textSize = 10f.dp
    }

    private fun defaultFocusHighlightEnabled(on: Boolean) {
        if (android.os.Build.VERSION.SDK_INT >= 26) defaultFocusHighlightEnabled = on
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) = setMeasuredDimension(before + w, h + if (kind == Kind.PERSON) 36.dp else 0)

    fun bind(next: Item?) {
        item = next
        contentDescription = next?.let { listOf(it.title, it.number).filter(String::isNotEmpty).joinToString(" ") }.orEmpty()
        val room = w - 16f.dp
        head = ""
        line = ""
        right = ""
        badge = ""
        if (next != null) {
            when (kind) {
                Kind.PERSON -> {
                    head = cut(next.name, title, w.toFloat() + 8.dp)
                    line = cut(next.json.text("Role"), small, w.toFloat() + 8.dp)
                }
                Kind.WIDE -> {
                    val left = if (next.position > 0) duration(next.ticks - next.position) else ""
                    right = if (left.isEmpty()) "" else tr("noch $left", "$left left")
                    head = cut(next.title, title, room)
                    line = cut(listOf(next.number, if (next.episode) next.name else next.year?.toString().orEmpty()).filter(String::isNotEmpty).joinToString(" · "), small, room - small.measureText(right) - 8.dp)
                }
                Kind.EPISODE -> {
                    val at = if (next.json.isNull("IndexNumber")) "" else "${next.json.optInt("IndexNumber")}. "
                    head = cut(at + next.name, title, room)
                    line = duration(next.ticks)
                }
                Kind.GENRE -> head = cut(next.name, genre, w - 24f.dp)
                Kind.SQUARE -> {
                    head = cut(next.name, title, room)
                    line = cut(next.json.text("AlbumArtist").ifEmpty { next.json.names("Artists").joinToString(", ") }, small, room)
                }
                Kind.POSTER -> {
                    val cinema = next.cinema
                    val airing = next.airing
                    if (look.titles || titled || cinema != null || airing != null) head = cut(next.title, title, room)
                    if (airing != null) line = cut(listOf(Cinema.dayText(airing.text("date")), Upcoming.number(airing)).filter(String::isNotEmpty).joinToString(" · "), small, room)
                    else if (cinema != null) line = cut(listOf(cinema.text("provider"), cinema.text("label")).filter(String::isNotEmpty).joinToString(" · ").ifEmpty { Cinema.date(cinema) }, small, room)
                    else if (look.titles || titled) line = cut(if (next.episode) next.number else next.year?.toString().orEmpty(), small, room)
                }
            }
            if (next.json.has("skyfinLine")) line = cut(next.json.text("skyfinLine"), small, room)
            val open = next.user.optInt("UnplayedItemCount")
            badge = when {
                next.json.has("skyfinBadge") -> next.json.text("skyfinBadge")
                next.cinema != null -> Cinema.badge(next.cinema!!)
                kind == Kind.PERSON || kind == Kind.GENRE -> ""
                isNew(next) -> tr("NEU", "NEW")
                next.type == "Series" && open > 0 -> if (open > 99) "99+" else "$open"
                else -> ""
            }
        }
        Images.into(
            this,
            when {
                next == null -> null
                kind == Kind.WIDE || kind == Kind.EPISODE || kind == Kind.GENRE -> next.wide(w, h, kind == Kind.EPISODE)
                else -> next.poster(w, h)
            },
        )
        invalidate()
    }

    private fun isNew(item: Item): Boolean {
        if (!Config.flag("newEpisodeBadge", true) || item.played || item.position > 0 || item.type !in setOf("Movie", "Episode")) return false
        val since = runCatching { stamp.parse(item.json.text("DateCreated").take(19))!!.time }.getOrNull() ?: return false
        return System.currentTimeMillis() - since < Config.number("newBadgeDays", 14) * 86_400_000L
    }

    override fun show(picture: Picture?) {
        ready = picture != null
        image.shader = picture?.bitmap?.let { bitmap ->
            // Senderlogos ganz zeigen, alles andere füllt die Karte.
            val whole = item?.type == "TvChannel"
            val scale = if (whole) minOf(area.width() * 0.6f / bitmap.width, area.height() * 0.5f / bitmap.height) else maxOf(area.width() / bitmap.width, area.height() / bitmap.height)
            if (whole) return@let logoOf(bitmap, scale)
            place.setScale(scale, scale)
            place.postTranslate(area.left + (area.width() - bitmap.width * scale) / 2, (area.height() - bitmap.height * scale) / 2)
            BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(place) }
        }
        invalidate()
    }

    private fun logoOf(bitmap: android.graphics.Bitmap, scale: Float): Shader {
        val card = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888)
        val canvas = Canvas(card)
        canvas.drawColor(look.surface)
        val (wide, high) = bitmap.width * scale to bitmap.height * scale
        val from = if (android.os.Build.VERSION.SDK_INT >= 26 && bitmap.config == android.graphics.Bitmap.Config.HARDWARE) bitmap.copy(android.graphics.Bitmap.Config.ARGB_8888, false) else bitmap
        canvas.drawBitmap(from, null, RectF((w - wide) / 2, h * 0.42f - high / 2, (w + wide) / 2, h * 0.42f + high / 2), Paint(Paint.FILTER_BITMAP_FLAG))
        place.setTranslate(area.left, area.top)
        return BitmapShader(card, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(place) }
    }

    override fun onFocusChanged(gain: Boolean, direction: Int, from: Rect?) {
        super.onFocusChanged(gain, direction, from)
        val size = if (gain) 1.07f else 1f
        if (gain) Clock.note("Auswahl")
        animate().scaleX(size).scaleY(size).setDuration(if (look.calm) 0 else 110).start()
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val item = item
        if (ranked) drawRank(canvas, item?.json?.optInt("skyfinRank") ?: 0)
        if (ready) {
            canvas.drawRoundRect(area, radius, radius, image)
        } else {
            plain.color = look.surface
            canvas.drawRoundRect(area, radius, radius, plain)
            if (item != null && item.type == "More") {
                title.color = look.text
                canvas.drawText(item.name, area.centerX() - title.measureText(item.name) / 2, h / 2f, title)
            } else if (item != null && head.isEmpty() && kind != Kind.PERSON) {
                title.color = look.soft
                canvas.drawText(cut(item.title, title, w - 16f.dp), area.left + 8.dp, h / 2f, title)
            } else if (item != null && kind == Kind.PERSON) {
                val half = (h * 0.24f).toInt()
                person.setBounds(area.centerX().toInt() - half, h / 2 - half, area.centerX().toInt() + half, h / 2 + half)
                person.draw(canvas)
            }
        }
        if (item == null) return
        if (kind == Kind.GENRE) {
            plain.color = 0x59020514
            if (ready) canvas.drawRoundRect(area, radius, radius, plain)
            genre.color = if (ready) Color.WHITE else look.text
            if (ready) genre.setShadowLayer(8f.dp, 0f, 1f.dp, 0xE6000000.toInt()) else genre.clearShadowLayer()
            canvas.drawText(head, area.centerX() - genre.measureText(head) / 2, h / 2f + 7f.dp, genre)
        }
        val inside = kind != Kind.PERSON && kind != Kind.GENRE
        val left = area.left + 8.dp
        if (inside && (head.isNotEmpty() || line.isNotEmpty())) {
            shadow.shader = shadowOf(h)
            canvas.drawRoundRect(area, radius, radius, shadow)
            val bar = if (item.percent > 0) 7f.dp else 0f
            var y = h - 9f.dp - bar
            small.color = 0xC8FFFFFF.toInt()
            if (line.isNotEmpty() || right.isNotEmpty()) {
                canvas.drawText(line, left, y, small)
                if (right.isNotEmpty()) canvas.drawText(right, area.right - 8.dp - small.measureText(right), y, small)
                y -= 15f.dp
            }
            title.color = Color.WHITE
            canvas.drawText(head, left, y, title)
        }
        if (inside && item.percent > 0 && !item.played) {
            val y = h - 7f.dp
            plain.color = 0x55FFFFFF
            canvas.drawRoundRect(left, y - 3f.dp, area.right - 8.dp, y, 2f.dp, 2f.dp, plain)
            plain.color = look.bright
            canvas.drawRoundRect(left, y - 3f.dp, left + (w - 16f.dp) * (item.percent / 100).toFloat().coerceIn(0.02f, 1f), y, 2f.dp, 2f.dp, plain)
        }
        if (hearts && item.favorite) {
            val x = (area.left + 7.dp + if (badge.isEmpty()) 0f else tiny.measureText(badge) + 14.dp).toInt()
            heart.setBounds(x, 6.dp, x + 15.dp, 21.dp)
            heart.draw(canvas)
        }
        if (badge.isNotEmpty()) {
            tiny.color = Color.WHITE
            val wide = tiny.measureText(badge) + 10.dp
            plain.color = look.accent
            val x = area.left + 6.dp
            canvas.drawRoundRect(x, 6f.dp, x + wide, 22f.dp, 4f.dp, 4f.dp, plain)
            canvas.drawText(badge, x + 5.dp, 17.5f.dp, tiny)
        }
        if (inside && item.played) {
            val x = area.right - 15.dp
            plain.color = look.accent
            canvas.drawCircle(x, 15f.dp, 9f.dp, plain)
            canvas.drawLine(x - 4f.dp, 15.5f.dp, x - 1f.dp, 18.5f.dp, tick)
            canvas.drawLine(x - 1f.dp, 18.5f.dp, x + 4.5f.dp, 12f.dp, tick)
        }
        if (kind == Kind.PERSON) {
            title.color = look.text
            small.color = look.soft
            canvas.drawText(head, area.centerX() - title.measureText(head) / 2, h + 16f.dp, title)
            canvas.drawText(line, area.centerX() - small.measureText(line) / 2, h + 31f.dp, small)
        }
        if (isFocused) {
            val half = ring.strokeWidth / 2
            canvas.drawRoundRect(area.left + half, half, area.right - half, h - half, radius - half, radius - half, ring)
        }
    }

    private fun drawRank(canvas: Canvas, rank: Int) {
        val text = "$rank"
        number.textSize = h * 0.62f
        number.letterSpacing = -0.08f
        val x = area.left - number.measureText(text) + 8.dp
        // Erst der Rand, dann die Fläche: So verschwinden die Linien, mit denen sich die Ziffern selbst kreuzen.
        number.style = Paint.Style.STROKE
        number.strokeWidth = 4f.dp
        number.color = look.bright
        canvas.drawText(text, x, h - 8f.dp, number)
        number.style = Paint.Style.FILL
        number.color = look.background
        canvas.drawText(text, x, h - 8f.dp, number)
    }

    /** Alle Karten teilen sich die Farben und Schriften, gezeichnet wird ohnehin nacheinander. */
    private companion object {
        val plain = Paint(Paint.ANTI_ALIAS_FLAG)
        val shadow = Paint(Paint.ANTI_ALIAS_FLAG)
        val number = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.create("sans-serif-black", Typeface.NORMAL) }
        val title = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = bold }
        val small = TextPaint(Paint.ANTI_ALIAS_FLAG)
        val genre = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.create("sans-serif", Typeface.BOLD) }
        val tiny = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = bold }
        val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 3f.dp; color = Color.WHITE }
        val tick = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f.dp; color = Color.WHITE; strokeCap = Paint.Cap.ROUND }
        val stamp = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
        private val shadows = HashMap<Int, Shader>()

        fun shadowOf(height: Int): Shader = shadows.getOrPut(height * 1000 + 64.dp) {
            LinearGradient(0f, height - 64f.dp, 0f, height.toFloat(), intArrayOf(0, 0x80000000.toInt(), 0xE0000000.toInt()), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        }

        fun cut(text: String, paint: TextPaint, room: Float): String = if (text.isEmpty()) "" else TextUtils.ellipsize(text, paint, room, TextUtils.TruncateAt.END).toString()
    }
}

/** Was beim Drücken, langen Drücken und Auswählen einer Karte geschieht. */
interface Choice {
    fun open(item: Item, row: Row?)
    fun menu(item: Item)
    fun look(item: Item, row: Row?) {}

    /** In einer Reihe mit Umschalter ist die andere Seite gewählt. */
    fun turned(row: Row) {}
}

class CardAdapter(private val kind: Kind, private val w: Int, private val h: Int, private val choice: Choice, private val row: Row? = null) : RecyclerView.Adapter<CardAdapter.Holder>() {
    class Holder(val card: CardView) : RecyclerView.ViewHolder(card)

    var items: List<Item> = emptyList()
        set(next) {
            val old = field
            field = next
            val prints = old.map { it.print }
            DiffUtil.calculateDiff(object : DiffUtil.Callback() {
                override fun getOldListSize() = old.size
                override fun getNewListSize() = next.size
                override fun areItemsTheSame(a: Int, b: Int) = old[a].id == next[b].id
                override fun areContentsTheSame(a: Int, b: Int) = prints[a] == next[b].print
            }, false).dispatchUpdatesTo(this)
        }

    override fun getItemCount() = items.size
    override fun getItemViewType(position: Int) = kind.ordinal * 2 + if (row?.ranked == true) 1 else 0

    override fun onCreateViewHolder(parent: ViewGroup, type: Int): Holder {
        val holder = Holder(CardView(parent.context, kind, w, h, row?.ranked == true))
        fun item() = items.getOrNull(holder.bindingAdapterPosition)
        holder.card.setOnClickListener { item()?.let { choice.open(it, row) } }
        holder.card.setOnLongClickListener { item()?.let { choice.menu(it) } != null }
        holder.card.titled = row?.titled == true
        holder.card.setOnFocusChangeListener { _, has -> if (has) item()?.let { choice.look(it, row) } }
        return holder
    }

    override fun onBindViewHolder(holder: Holder, position: Int) {
        holder.card.titled = row?.titled == true
        holder.card.bind(items[position])
    }
}

/** Eine Seite einer Reihe mit Umschalter, z. B. „Im Kino“. [nothing] steht da, wenn es dort nichts gibt. */
class Side(val name: String, val nothing: String, val items: List<Item>)

/** Eine Reihe mit Überschrift; mit [sides] lässt sich ihr Inhalt neben der Überschrift umschalten. */
class Row(val key: String, var title: String, items: List<Item>, val kind: Kind, val play: Boolean = false, val ranked: Boolean = false, val titled: Boolean = false, sides: List<Side> = emptyList()) {
    var selected = 0
    var items = items
        private set
    var sides = sides
        private set
    var side = 0
        private set
    val empty get() = items.isEmpty() && sides.all { it.items.isEmpty() }

    fun turn(to: Int) {
        side = to
        items = sides[to].items
    }

    /** Die gewünschte Seite, oder eine andere, wenn es dort nichts gibt. */
    fun settle(wish: Int): Row {
        if (sides.isNotEmpty()) turn(if (sides.getOrNull(wish)?.items?.isNotEmpty() == true) wish else sides.indexOfFirst { it.items.isNotEmpty() }.coerceAtLeast(0))
        return this
    }

    fun take(next: Row) {
        title = next.title
        items = next.items
        sides = next.sides
        settle(side)
    }

    /** Ohne das, was dieses Profil nicht sehen darf. */
    fun allowed() = apply { if (sides.isEmpty()) items = Kids.known(items) }

    fun save(): JSONObject = JSONObject().put("key", key).put("title", title).put("kind", kind.name).put("play", play).put("ranked", ranked).put("titled", titled).put("side", side)
        .put("items", JSONArray().also { all -> if (sides.isEmpty()) items.forEach { all.put(it.json) } })
        .put("sides", JSONArray().also { all -> sides.forEach { one -> all.put(JSONObject().put("name", one.name).put("nothing", one.nothing).put("items", JSONArray().also { list -> one.items.forEach { list.put(it.json) } })) } })

    companion object {
        fun read(data: JSONObject) = Row(data.text("key"), data.text("title"), data.list("items").map(::Item), Kind.valueOf(data.text("kind")), data.optBoolean("play"), data.optBoolean("ranked"), data.optBoolean("titled"),
            data.list("sides").map { Side(it.text("name"), it.text("nothing"), it.list("items").map(::Item)) }).settle(data.optInt("side"))
    }
}

fun BaseGridView.settle(edge: Int) {
    windowAlignment = BaseGridView.WINDOW_ALIGN_LOW_EDGE
    windowAlignmentOffset = edge
    windowAlignmentOffsetPercent = 0f
    itemAlignmentOffsetPercent = 0f
    clipChildren = false
    clipToPadding = false
    itemAnimator = null
    setHasFixedSize(true)
}

/**
 * Senkrechte Seite aus Reihen. Darüber dürfen feste Blöcke stehen (Kopf einer Filmseite, Auswahl der Staffel).
 */
@SuppressLint("ViewConstructor")
class RowList(context: Context, private val choice: Choice, private val edge: Int, top: Int, lead: Int = top) : VerticalGridView(context) {
    private val pool = RecycledViewPool().apply { Kind.entries.forEach { setMaxRecycledViews(it.ordinal * 2, 16) } }
    private val parts = ArrayList<Any>() // Row oder View
    private val rows = Rows()

    init {
        settle(lead)
        addItemDecoration(object : ItemDecoration() {
            private val shade = Paint().apply { color = fade(Look.now.background, 0.5f) }

            override fun onDraw(canvas: Canvas, parent: RecyclerView, state: State) {
                if (!shaded) return
                val from = (0 until childCount).map(::getChildAt).firstOrNull { getChildAdapterPosition(it) > 0 } ?: return
                canvas.drawRect(0f, if (getChildAdapterPosition(from) == 1) from.top.toFloat() else 0f, width.toFloat(), height.toFloat(), shade)
            }
        })
        setPadding(0, top, 0, 40.dp)
        setItemViewCacheSize(3)
        adapter = rows
    }

    /** Alles unter dem ersten Teil liegt auf einer dunkleren Fläche, wie auf den Titelseiten der Weboberfläche. */
    var shaded = false

    val all: List<Row> get() = parts.filterIsInstance<Row>()

    /** Ersetzt den Inhalt. Reihen, die es schon gibt, bekommen nur ihre neuen Titel; die Auswahl bleibt, wo sie ist. */
    fun fill(next: List<Any>) {
        val old = parts.toList()
        fun same(a: Any, b: Any) = a === b || a is Row && b is Row && a.key == b.key && a.kind == b.kind
        val merged = next.map { part -> old.firstOrNull { same(it, part) }?.also { if (it is Row && part is Row && it !== part) { it.take(part) } } ?: part }
        parts.clear()
        parts.addAll(merged)
        DiffUtil.calculateDiff(object : DiffUtil.Callback() {
            override fun getOldListSize() = old.size
            override fun getNewListSize() = merged.size
            override fun areItemsTheSame(a: Int, b: Int) = old[a] === merged[b]
            override fun areContentsTheSame(a: Int, b: Int) = true
        }, false).dispatchUpdatesTo(rows)
        for (at in 0 until childCount) (getChildAt(at) as? RowView)?.update()
    }

    /** Eine Karte hat nachträglich ihr Bild bekommen. */
    fun touch(item: Item) {
        for (at in 0 until childCount) (getChildAt(at) as? RowView)?.let { view ->
            val place = view.row?.items?.indexOf(item) ?: -1
            if (place >= 0) view.strip.adapter?.notifyItemChanged(place, Unit)
        }
    }

    /** Nach einem Wechsel des Inhalts (andere Staffel) an die gemerkte Stelle springen. */
    fun jump(key: String) {
        for (at in 0 until childCount) (getChildAt(at) as? RowView)?.let { if (it.row?.key == key) it.strip.selectedPosition = it.row!!.selected }
    }

    private inner class RowView(context: Context, val kind: Kind, ranked: Boolean, private val sided: Boolean) : LinearLayout(context) {
        private val look = Look.now
        private val w = when (kind) {
            Kind.POSTER -> look.posterWidth
            Kind.PERSON -> 84.dp
            Kind.SQUARE -> look.wideHeight
            else -> look.wideWidth
        }
        private val h = when (kind) {
            Kind.POSTER -> look.posterHeight
            Kind.PERSON -> 84.dp
            else -> look.wideHeight
        }
        private val title = label(context, 16f, look.text, true)
        private val tabs = row(context)
        private val nothing = label(context, 13f, look.soft)
        val strip = HorizontalGridView(context)
        var row: Row? = null

        init {
            orientation = VERTICAL
            clipChildren = false
            clipToPadding = false
            if (!sided) put(title, MATCH, 20.dp, start = edge) else {
                val head = put(row(context), MATCH, 28.dp, start = edge)
                head.clipChildren = false
                tabs.clipChildren = false
                head.put(title)
                head.put(tabs, start = 18.dp)
                head.put(nothing, start = 16.dp)
            }
            strip.settle(edge)
            strip.setPadding(edge, 10.dp, 40.dp, 10.dp)
            strip.horizontalSpacing = if (ranked) 4.dp else look.gap
            strip.setRecycledViewPool(pool)
            strip.setItemViewCacheSize(4)
            put(strip, MATCH, h + 20.dp + if (kind == Kind.PERSON) 36.dp else 0)
            layoutParams = RecyclerView.LayoutParams(MATCH, WRAP).apply { bottomMargin = 8.dp }
        }

        fun bind(next: Row) {
            if (row !== next) {
                row?.selected = strip.selectedPosition.coerceAtLeast(0)
                row = next
                strip.adapter = CardAdapter(kind, w, h, choice, next)
            }
            update()
            if (next.selected in 1 until next.items.size) strip.selectedPosition = next.selected
        }

        fun update() {
            val row = row ?: return
            title.text = row.title
            (strip.adapter as CardAdapter).items = row.items
            if (sided) sides(row)
        }

        /* Der Umschalter neben der Überschrift. Von den Karten führt „hinauf“ zu ihm; wer von oben oder unten kommt, landet wie überall bei den Karten. */

        private fun sides(row: Row) {
            if (List(tabs.childCount) { (tabs.getChildAt(it) as android.widget.TextView).text.toString() } != row.sides.map { it.name }) {
                tabs.removeAllViews()
                row.sides.forEachIndexed { at, side ->
                    tabs.put(label(context, 13f, bold = true), WRAP, 26.dp, start = if (at == 0) 0 else 6.dp).apply {
                        text = side.name
                        gravity = android.view.Gravity.CENTER
                        setPadding(13.dp, 0, 13.dp, 0)
                        isClickable = true
                        setOnClickListener { strip.requestFocus() }
                        setOnFocusChangeListener { _, has -> if (has) turn(at) else post { if (!tabs.hasFocus()) open(false) } }
                    }
                }
                open(tabs.hasFocus())
            }
            nothing.text = if (row.items.isEmpty()) row.sides[row.side].nothing else ""
            for (at in 0 until tabs.childCount) (tabs.getChildAt(at) as android.widget.TextView).let { tab ->
                val on = at == row.side
                tab.background = buttonBack(if (on) look.accent else fade(look.text, 0.08f), 13f.dp)
                tab.setTextColor(buttonText(if (on) Color.WHITE else look.soft))
            }
        }

        private fun open(on: Boolean) {
            for (at in 0 until tabs.childCount) tabs.getChildAt(at).isFocusable = on
        }

        private fun turn(to: Int) {
            val row = row ?: return
            if (row.side == to) return
            row.turn(to)
            row.selected = 0
            update()
            strip.scrollToPosition(0)
            strip.selectedPosition = 0
            choice.turned(row)
        }

        override fun focusSearch(focused: View?, direction: Int): View? {
            val row = row
            if (!sided || row == null || focused == null) return super.focusSearch(focused, direction)
            val at = tabs.indexOfChild(focused)
            if (at < 0) {
                if (direction != FOCUS_UP) return super.focusSearch(focused, direction)
                open(true)
                return tabs.getChildAt(row.side)
            }
            return when (direction) {
                FOCUS_DOWN -> if (row.items.isEmpty()) super.focusSearch(focused, direction) else strip
                FOCUS_RIGHT -> tabs.getChildAt(minOf(at + 1, tabs.childCount - 1))
                FOCUS_LEFT -> if (at > 0) tabs.getChildAt(at - 1) else super.focusSearch(focused, direction)
                else -> super.focusSearch(focused, direction)
            }
        }

        fun leave() {
            row?.selected = strip.selectedPosition.coerceAtLeast(0)
        }
    }

    private inner class Rows : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        override fun getItemCount() = parts.size

        override fun getItemViewType(position: Int) = when (val part = parts[position]) {
            is Row -> part.kind.ordinal * 2 + (if (part.ranked) 1 else 0) + if (part.sides.isEmpty()) 0 else 40
            else -> 100 + System.identityHashCode(part) % 1_000_000
        }

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            if (type < 100) return object : RecyclerView.ViewHolder(RowView(parent.context, Kind.entries[type % 40 / 2], type % 2 == 1, type >= 40)) {}
            val frame = FrameLayout(parent.context)
            frame.clipChildren = false
            frame.layoutParams = RecyclerView.LayoutParams(MATCH, WRAP)
            return object : RecyclerView.ViewHolder(frame) {}
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            when (val part = parts[position]) {
                is Row -> (holder.itemView as RowView).bind(part)
                is View -> (holder.itemView as FrameLayout).let { frame ->
                    if (part.parent === frame) return
                    (part.parent as? ViewGroup)?.removeView(part)
                    frame.removeAllViews()
                    frame.addView(part)
                }
            }
        }

        override fun onViewDetachedFromWindow(holder: RecyclerView.ViewHolder) {
            (holder.itemView as? RowView)?.leave()
        }
    }
}
