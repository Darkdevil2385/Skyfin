package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.ColorDrawable
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.view.FocusFinder
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.leanback.widget.VerticalGridView
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.Languages
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/** Ein Reiter: gewählt mit einem Strich darunter, angewählt weiß hinterlegt. */
@SuppressLint("ViewConstructor", "AppCompatCustomView")
class TabView(context: Context, name: String) : android.widget.TextView(context) {
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Look.now.accentShown; strokeWidth = 2.5f.dp; strokeCap = Paint.Cap.ROUND }
    private val look = Look.now
    var on = false
        set(next) {
            field = next
            setTextColor(buttonText(if (next) look.text else look.soft))
            invalidate()
        }

    init {
        text = name
        typeface = look.face(true)
        setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, 14f.dp)
        gravity = Gravity.CENTER
        includeFontPadding = false
        isClickable = true
        isFocusable = true
        setPadding(13.dp, 0, 13.dp, 0)
        background = buttonBack(0, 8f.dp)
        on = false
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (on && !isFocused) canvas.drawLine(14f.dp, height - 2f.dp, width - 14f.dp, height - 2f.dp, line)
    }
}

/** Standbild mit Abspielzeichen, Häkchen und Fortschritt; [text] dazu Titel, Beschreibung und Dauer. In einem Zug gezeichnet. */
@SuppressLint("ViewConstructor")
class EpisodeFace(context: Context, private val wide: Int, private val high: Int, private val inset: Int, private val text: Boolean) : View(context), Frame {
    @Volatile
    override var wanted: String? = null
    private val look = Look.now
    private val image = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val plain = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.6f.dp; color = Color.WHITE; strokeCap = Paint.Cap.ROUND }
    private val area = RectF(inset.toFloat(), inset.toFloat(), (inset + wide).toFloat(), (inset + high).toFloat())
    private val place = Matrix()
    private val arrow = context.getDrawable(R.drawable.i_play)!!.mutate().apply { setTint(Color.WHITE) }
    private val title = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = look.face(true); textSize = 13.5f.dp; color = look.text }
    private val small = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = look.face(false); textSize = 12f.dp; color = look.soft }
    private var item: Item? = null
    private var head = ""
    private var time = ""
    private var about: StaticLayout? = null
    private var ready = false
    private var known = ""

    fun bind(next: Item) {
        item = next
        contentDescription = "${next.number} ${next.name}"
        Images.into(this, next.wide(wide, high, true))
        known = ""
        if (width > 0) arrange()
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldW: Int, oldH: Int) {
        known = ""
        arrange()
    }

    private fun arrange() {
        val item = item ?: return
        if (!text || width == 0 || known == item.print) return
        known = item.print
        time = if (item.position > 0) duration(item.ticks - item.position).let { tr("noch $it", "$it left") } else duration(item.ticks)
        // Ist es eng, steht die Laufzeit vor der Beschreibung statt rechts.
        val first = if (tight && time.isNotEmpty()) "$time · " else ""
        if (tight) time = ""
        val room = (width - area.right - 14.dp - (if (tight) 4.dp else 24.dp) - small.measureText(time)).toInt().coerceAtLeast(40.dp)
        val at = if (item.json.isNull("IndexNumber")) "" else "${item.json.optInt("IndexNumber")}. "
        head = TextUtils.ellipsize(at + item.name, title, room.toFloat(), TextUtils.TruncateAt.END).toString()
        val words = first + item.json.text("Overview").replace(Regex("\\s+"), " ").take(400)
        about = if (words.isEmpty()) null else StaticLayout.Builder.obtain(words, 0, words.length, small, room).setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setLineSpacing(2.5f.dp, 1f).setIncludePad(false).setMaxLines(2).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(room).build()
    }

    override fun show(picture: Picture?) {
        ready = picture != null
        image.shader = picture?.bitmap?.let { bitmap ->
            val scale = maxOf(area.width() / bitmap.width, area.height() / bitmap.height)
            place.setScale(scale, scale)
            place.postTranslate(area.left + (area.width() - bitmap.width * scale) / 2, area.top + (area.height() - bitmap.height * scale) / 2)
            BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(place) }
        }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val item = item ?: return
        val round = minOf(look.radius, 10f.dp)
        plain.color = look.surface
        canvas.drawRoundRect(area, round, round, if (ready) image else plain)
        val ring = if (text) 14f.dp else 11f.dp
        plain.color = 0x80000000.toInt()
        canvas.drawCircle(area.centerX(), area.centerY(), ring, plain)
        val half = (ring * 0.62f).toInt()
        arrow.setBounds(area.centerX().toInt() - half, area.centerY().toInt() - half, area.centerX().toInt() + half, area.centerY().toInt() + half)
        arrow.draw(canvas)
        if (item.played && text) {
            val x = area.right - 15f.dp
            val y = area.bottom - 15f.dp
            plain.color = 0x99000000.toInt()
            canvas.drawCircle(x, y, 9f.dp, plain)
            canvas.drawCircle(x, y, 9f.dp, stroke)
            canvas.drawLine(x - 4f.dp, y + 0.5f.dp, x - 1f.dp, y + 3.5f.dp, stroke)
            canvas.drawLine(x - 1f.dp, y + 3.5f.dp, x + 4.5f.dp, y - 3f.dp, stroke)
        }
        if (item.percent > 0 && !item.played && text) {
            plain.color = look.bright
            canvas.drawRoundRect(area.left, area.bottom - 4f.dp, area.left + area.width() * (item.percent / 100).toFloat().coerceIn(0.03f, 1f), area.bottom, 2f.dp, 2f.dp, plain)
        }
        if (!text) return
        val left = area.right + 14.dp
        val lines = about
        val tall = 14f.dp + (lines?.let { it.height + 7.dp } ?: 0)
        val top = (height - tall) / 2
        canvas.drawText(head, left, top + 11.5f.dp, title)
        if (lines != null) {
            canvas.save()
            canvas.translate(left, top + 21f.dp)
            lines.draw(canvas)
            canvas.restore()
        }
        canvas.drawText(time, width - 12.dp - small.measureText(time), height / 2f + 4f.dp, small)
    }
}

/** Der untere Teil der Serienseite: Reiter, darunter Staffeln, Folgen, „Als Nächstes“ und „Serieninfo“ wie in der Weboberfläche. */
@SuppressLint("ViewConstructor")
class SeriesPanel(private val tv: TvActivity, private val choice: Choice) : LinearLayout(tv) {
    private val look = Look.now
    private val bar = row(tv)
    private val room = FrameLayout(tv)
    private val panels = HashMap<String, View>()
    private var tab = "folgen"
    private var keys = listOf<String>()
    private var series: Item? = null
    private var parts = listOf<Item>()
    private var next: Item? = null
    private var season = ""
    private var similar: List<Row>? = null

    init {
        orientation = VERTICAL
        clipChildren = false
        bar.clipChildren = false
        put(bar, MATCH, 32.dp, start = 8.dp)
        put(View(tv).apply { background = ColorDrawable(fade(look.text, 0.1f)) }, MATCH, 1, start = 8.dp).apply { (layoutParams as LayoutParams).marginEnd = 28.dp }
        room.clipChildren = false
        put(room, MATCH, MATCH, top = 12.dp)
    }

    /** Neuer Stand vom Server. Die gewählte Staffel und der Reiter bleiben. */
    fun fill(item: Item, seasons: List<Item>, follow: Item?) {
        series = item
        val changed = seasons.map { it.id } != parts.map { it.id }
        parts = seasons
        next = follow
        val wanted = listOfNotNull(
            "folgen" to tr("Episoden", "Episodes"), "staffeln" to tr("Staffeln (${parts.size})", "Seasons (${parts.size})"),
            if (cast(item).isEmpty()) null else "leute" to tr("Darsteller & Crew", "Cast & crew"), "details" to "Details", "wie" to tr("Ähnliches", "More like this"),
        )
        if (keys != wanted.map { it.first } || changed) {
            keys = wanted.map { it.first }
            val had = bar.hasFocus()
            bar.removeAllViews()
            wanted.forEachIndexed { at, (key, name) ->
                bar.put(TabView(tv, name), WRAP, 32.dp, start = if (at == 0) 0 else 4.dp).apply {
                    setOnFocusChangeListener { _, has -> if (has) turn(key) else post { if (!bar.hasFocus()) open(false) } }
                    setOnClickListener { turn(key); (room.getChildAt(0)?.let(::entry))?.requestFocus() }
                }
            }
            if (had) bar.getChildAt(maxOf(0, keys.indexOf(tab)))?.requestFocus()
            open(had)
        }
        // Nur die Folgen hängen am Gesehen-Stand, alles andere darf neu entstehen, wenn es gebraucht wird.
        if (changed) panels.clear() else panels.keys.retainAll { it == "folgen" || it == tab }
        if (season.isEmpty() || parts.none { it.id == season }) season = begin()?.id.orEmpty()
        show()
        episodes.fill()
    }

    fun similar(rows: List<Row>) {
        similar = rows
        (panels["wie"] as? RowList)?.fill(rows)
    }

    /** „Läuft auch bei …“ kommt nach; steht der Reiter schon offen, entsteht er neu. */
    fun refreshDetails() {
        panels.remove("details") ?: return
        if (tab == "details" && !room.hasFocus()) show()
    }

    private fun begin(): Item? = parts.firstOrNull { it.id == next?.json?.text("SeasonId") } ?: next?.json?.takeIf { it.has("ParentIndexNumber") }?.let { follow -> parts.firstOrNull { it.json.optInt("IndexNumber", -1) == follow.optInt("ParentIndexNumber") } }
        ?: parts.firstOrNull { !it.played && it.json.optInt("IndexNumber") > 0 } ?: parts.firstOrNull()

    /* ---------------------------------------------------------------- Reiter */

    /** Wer von oben oder unten kommt, landet immer auf dem gewählten Reiter. */
    private fun open(on: Boolean) {
        for (at in 0 until bar.childCount) (bar.getChildAt(at) as TabView).let {
            it.on = keys[at] == tab
            it.isFocusable = on || it.on
        }
    }

    private fun turn(key: String) {
        val changed = tab != key
        tab = key
        open(true)
        if (changed) show()
    }

    private fun show() {
        val panel = panels.getOrPut(tab) {
            when (tab) {
                "folgen" -> episodes
                "staffeln" -> seasons()
                "leute" -> people()
                "details" -> details()
                else -> RowList(tv, choice, 8.dp, 2.dp).apply { fill(similar.orEmpty()) }
            }
        }
        if (room.getChildAt(0) === panel) return
        room.removeAllViews()
        (panel.parent as? ViewGroup)?.removeView(panel)
        room.put(panel)
    }

    private fun entry(panel: View): View? = if (panel === episodes) episodes.entry() else when (panel) {
        is Grid, is RowList -> panel
        else -> panel.getFocusables(View.FOCUS_DOWN).firstOrNull() as? View
    }.takeIf { it?.hasFocusable() == true }

    override fun focusSearch(focused: View?, direction: Int): View? {
        if (focused == null) return super.focusSearch(null, direction)
        val at = bar.indexOfChild(focused)
        if (at >= 0) return when (direction) {
            FOCUS_LEFT -> if (at > 0) bar.getChildAt(at - 1) else super.focusSearch(focused, direction)
            FOCUS_RIGHT -> bar.getChildAt(minOf(at + 1, bar.childCount - 1))
            FOCUS_DOWN -> room.getChildAt(0)?.let(::entry) ?: focused
            else -> super.focusSearch(focused, direction)
        }
        val up = { open(true); bar.getChildAt(maxOf(0, keys.indexOf(tab))) }
        if (tab == "folgen") {
            val to = episodes.step(focused, direction)
            return if (to === episodes) up() else to ?: super.focusSearch(focused, direction)
        }
        val inside = FocusFinder.getInstance().findNextFocus(room, focused, direction)
        return when {
            inside != null && inside !== focused && direction != FOCUS_LEFT -> inside
            direction == FOCUS_UP -> up()
            direction == FOCUS_LEFT -> super.focusSearch(focused, direction)
            else -> focused
        }
    }

    /* ---------------------------------------------------------------- Staffeln, Darsteller, Details */

    private fun cast(item: Item) = people(item.json.list("People").filter { it.text("Type") != "GuestStar" })

    private fun seasons(): View {
        val own = object : Choice by choice {
            override fun open(item: Item, row: Row?) {
                season = item.id
                tab = "folgen"
                open(true)
                show()
                episodes.fill(true)
            }
        }
        val cards = parts.map { one ->
            val count = one.json.optInt("ChildCount")
            Item(JSONObject(one.json.toString()).put("skyfinLine", if (count > 0) episodes(count) else one.year?.toString().orEmpty()))
        }
        return Grid(tv, ((resources.displayMetrics.widthPixels - 100.dp) / (look.posterWidth + 14.dp)).coerceAtLeast(3)) { null }.apply {
            clipChildren = true
            adapter = CardAdapter(Kind.POSTER, look.posterWidth, look.posterHeight, own, Row("staffeln", "", cards, Kind.POSTER, titled = true)).apply { items = cards }
        }
    }

    private fun episodes(count: Int) = if (count == 1) tr("1 Folge", "1 episode") else tr("$count Folgen", "$count episodes")

    private fun people(): View = Grid(tv, ((resources.displayMetrics.widthPixels - 100.dp) / (84.dp + 26.dp)).coerceAtLeast(3)) { null }.apply {
        horizontalSpacing = 26.dp
        clipChildren = true
        adapter = CardAdapter(Kind.PERSON, 84.dp, 84.dp, choice).apply { items = cast(series!!) }
    }

    private fun details(): View = ScrollView(tv).apply {
        isFocusable = false
        isVerticalScrollBarEnabled = false
        addView(column(tv).apply { series?.let { Infos.build(tv, it).forEach(::addView) } })
    }

    /* ---------------------------------------------------------------- Folgen */

    private val episodes = Episodes()

    private inner class Episodes : FrameLayout(tv) {
        private val start = if (tight) 110.dp else 146.dp
        private val nav = column(tv)
        private val scroll = ScrollView(tv)
        private val title = label(tv, 16f, look.text, true)
        private val list = object : VerticalGridView(tv) {}
        private val side = column(tv)
        private val follow = FollowCard()
        private val info = column(tv)
        private val facts = label(tv, 12f, look.text, lines = 12).apply { setLineSpacing(5f.dp, 1f) }
        private val adapter = Lines()
        private val none = label(tv, 14f, look.soft).apply { text = tr("Keine Folgen vorhanden.", "No episodes available.") }
        private var loaded = ""
        private var run = 0

        init {
            clipChildren = false
            scroll.isFocusable = false
            scroll.isVerticalScrollBarEnabled = false
            scroll.addView(nav)
            put(scroll, if (tight) 92.dp else 124.dp, MATCH, left = 8.dp, bottom = 12.dp)
            put(title, WRAP, 22.dp, left = start)
            list.settle(0)
            list.clipToPadding = true
            list.clipChildren = true
            list.verticalSpacing = 8.dp
            list.setPadding(0, 0, 0, 12.dp)
            list.adapter = adapter
            put(list, left = start, top = 26.dp, right = if (tight) 204.dp else 232.dp)
            put(none, left = start, top = 40.dp, right = if (tight) 204.dp else 232.dp)
            none.visibility = GONE
            side.put(follow, MATCH, 102.dp).apply { (layoutParams as LinearLayout.LayoutParams).bottomMargin = 10.dp }
            info.background = cardBack()
            info.setPadding(13.dp, 12.dp, 10.dp, 12.dp)
            info.put(label(tv, 13.5f, look.text, true).apply { text = tr("Serieninfo", "Series info") })
            info.put(facts, MATCH, top = 9.dp)
            side.put(info, MATCH)
            put(side, if (tight) 168.dp else 192.dp, WRAP, Gravity.TOP or Gravity.END, right = 28.dp)
        }

        fun entry(): View? = if (adapter.itemCount > 0) list else nav.getChildAt(maxOf(0, parts.indexOfFirst { it.id == season }))

        /** null: wie üblich, [this]: hinauf zu den Reitern. */
        fun step(focused: View, direction: Int): View? {
            val at = nav.indexOfChild(focused)
            val inList = list.hasFocus()
            return when (direction) {
                FOCUS_UP -> if (at > 0) nav.getChildAt(at - 1) else this
                FOCUS_DOWN -> if (at >= 0) nav.getChildAt(minOf(at + 1, nav.childCount - 1)) else focused
                FOCUS_LEFT -> if (at >= 0) null else if (inList) nav.getChildAt(maxOf(0, parts.indexOfFirst { it.id == season })) else if (adapter.itemCount > 0) list else focused
                FOCUS_RIGHT -> if (at >= 0) (if (adapter.itemCount > 0) list else focused) else if (inList && follow.visibility == VISIBLE) follow else focused
                else -> null
            }
        }

        fun fill(take: Boolean = false) {
            follow.visibility = if (next == null) GONE else VISIBLE
            next?.let(follow::bind)
            if (nav.childCount != parts.size) {
                nav.removeAllViews()
                parts.forEach { part -> nav.put(SeasonButton(part) { season = part.id; fill() }, MATCH, 40.dp, top = if (nav.childCount == 0) 0 else 7.dp) }
            }
            parts.forEachIndexed { at, part -> (nav.getChildAt(at) as SeasonButton).mark(part.id == season) }
            if (take) nav.getChildAt(maxOf(0, parts.indexOfFirst { it.id == season }))?.requestFocus()
            val part = parts.firstOrNull { it.id == season } ?: return
            val id = series?.id ?: return
            val mine = ++run
            background({ Api.items("Shows/$id/Episodes", "SeasonId" to part.id, "isMissing" to false) }) { answer ->
                if (mine != run) return@background
                val all = answer.getOrNull() ?: return@background
                title.text = part.name
                val fresh = loaded != part.id
                val held = list.hasFocus()
                loaded = part.id
                adapter.take(all)
                none.visibility = if (all.isEmpty()) VISIBLE else GONE
                // Dort weitermachen, wo man in der Staffel steht.
                if (fresh) list.selectedPosition = all.indexOfFirst { it.id == next?.id }.let { if (it >= 0) it else all.indexOfFirst { one -> !one.played } }.coerceAtLeast(0)
                if (take && all.isNotEmpty()) list.requestFocus() else if (held && !list.hasFocus()) entry()?.requestFocus()
                about(all, samples[part.id])
                // Bild, Ton und Untertitel stehen nur in den vollen Angaben; eine Folge steht dabei für die Staffel.
                if (all.isNotEmpty() && part.id !in samples) background({ Api.item(all[0].id).json.list("MediaSources").first() }) { found ->
                    found.getOrNull()?.let { samples[part.id] = it; if (mine == run) about(all, it) }
                }
            }
        }

        private val samples = HashMap<String, JSONObject>()

        private fun about(all: List<Item>, sample: JSONObject?) {
            val json = series?.json ?: return
            fun spoken(type: String) = Tech.streams(sample, type).map { it.text("Language") }.filter { it.isNotEmpty() && it != "und" }.map { Languages.name(it, Texts.locale).replaceFirstChar(Char::uppercase) }.distinct()
                .let { if (it.size > 3) it.take(3).joinToString(", ") + " +${it.size - 3}" else it.joinToString(", ") }
            fun day(text: String) = if (text.length < 10) "" else Cinema.date(JSONObject().put("date", text.take(10)))
            facts.text = pairs(listOf(
                "Status" to when (json.text("Status")) { "Ended" -> tr("Beendet", "Ended"); "Continuing" -> tr("Laufend", "Continuing"); else -> "" },
                tr("Premiere", "Premiere") to day(json.text("PremiereDate")),
                tr("Letzte Folge", "Last episode") to day(json.text("EndDate").ifEmpty { all.maxOfOrNull { it.json.text("PremiereDate") }.orEmpty() }),
                tr("Sender", "Network") to json.list("Studios").take(2).joinToString(", ") { it.text("Name") },
                "Video" to Tech.streams(sample, "Video").firstOrNull()?.let { listOf(Tech.size(it), it.text("Codec").uppercase(), Tech.range(it)).filter(String::isNotEmpty).joinToString(" ") }.orEmpty(),
                "Audio" to spoken("Audio"), tr("Untertitel", "Subtitles") to spoken("Subtitle"),
            ), 68)
            info.visibility = if (facts.text.isEmpty()) GONE else VISIBLE
        }
    }

    private inner class SeasonButton(part: Item, run: () -> Unit) : LinearLayout(tv) {
        private val name = label(tv, 13f, look.text, true).apply { text = part.name; isDuplicateParentStateEnabled = true }
        private val sub = label(tv, 10.5f, look.soft).apply { isDuplicateParentStateEnabled = true }
        private val arrow = ImageView(tv).apply { setImageResource(R.drawable.i_right); isDuplicateParentStateEnabled = true }

        init {
            gravity = Gravity.CENTER_VERTICAL
            isFocusable = true
            isClickable = true
            setPadding(if (tight) 8.dp else 11.dp, 0, if (tight) 2.dp else 6.dp, 0)
            contentDescription = part.name
            val words = column(tv)
            words.isDuplicateParentStateEnabled = true
            words.put(name)
            val count = part.json.optInt("ChildCount")
            if (count > 0) words.put(sub.apply { text = episodes(count) }, top = 2.dp)
            addView(words, LayoutParams(0, WRAP, 1f))
            put(arrow, 13.dp, 13.dp)
            setOnClickListener { run() }
        }

        fun mark(on: Boolean) {
            background = if (on) primaryBack(8f.dp) else buttonBack(fade(look.text, 0.04f), 8f.dp, fade(look.text, 0.1f))
            val color = if (on) Color.WHITE else look.text
            name.setTextColor(buttonText(color))
            sub.setTextColor(buttonText(fade(color, 0.75f)))
            arrow.imageTintList = buttonText(color)
        }
    }

    /** „Als Nächstes“: ein Druck spielt die Folge ab. */
    private inner class FollowCard : LinearLayout(tv) {
        private val face = EpisodeFace(tv, 84.dp, 47.dp, 0, false)
        private val name = label(tv, 12f, look.text, lines = 2)
        private val left = label(tv, 11f, look.soft)
        private val bar = Bar()
        private var item: Item? = null

        init {
            orientation = VERTICAL
            isFocusable = true
            isClickable = true
            background = cardFrame()
            setPadding(13.dp, 11.dp, 10.dp, 8.dp)
            put(label(tv, 13.5f, look.text, true).apply { text = tr("Als Nächstes", "Next up") })
            val line = put(row(tv), MATCH, top = 8.dp)
            line.gravity = Gravity.TOP
            line.put(face, 84.dp, 47.dp)
            val words = column(tv)
            words.put(name, MATCH)
            words.put(bar, MATCH, 3.dp, top = 5.dp)
            words.put(left, top = 5.dp)
            line.addView(words, LayoutParams(0, WRAP, 1f).apply { marginStart = 9.dp })
            setOnClickListener { item?.let { tv.play(it) } }
            setOnLongClickListener { item?.let { tv.menu(it) } != null }
        }

        fun bind(next: Item) {
            item = next
            face.bind(next)
            name.text = listOf(next.number, next.name).filter(String::isNotEmpty).joinToString(" · ")
            bar.part = (next.percent / 100).toFloat()
            left.text = if (next.position > 0) duration(next.ticks - next.position).let { tr("noch $it", "$it left") } else duration(next.ticks)
            contentDescription = tr("Als Nächstes", "Next up") + " " + name.text
        }
    }

    private inner class Bar : View(tv) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        var part = 0f
            set(value) {
                field = value
                invalidate()
            }

        override fun onDraw(canvas: Canvas) {
            val round = height / 2f
            paint.color = fade(look.text, 0.18f)
            canvas.drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), round, round, paint)
            if (part <= 0) return
            paint.color = look.bright
            canvas.drawRoundRect(0f, 0f, width * part.coerceIn(0.04f, 1f), height.toFloat(), round, round, paint)
        }
    }

    /** Eine Folge in der Liste: Abspielen, als gesehen markieren, mehr. */
    private inner class LineView : LinearLayout(tv) {
        private val quiet = cardBack()
        private val strong = box(fade(look.text, 0.12f), 10f.dp, Color.WHITE, 2.dp)
        private val face = EpisodeFace(tv, if (tight) 96.dp else 124.dp, if (tight) 54.dp else 70.dp, if (tight) 15.dp else 7.dp, true)
        private val seen = Pill(tv, R.drawable.i_check, "") { item?.let { one -> tv.mark(one, false) { bind(one) } } }
        private val more = Pill(tv, R.drawable.i_more, "", hint = tr("Mehr", "More")) { item?.let { tv.menu(it) } }
        private var item: Item? = null

        init {
            gravity = Gravity.CENTER_VERTICAL
            face.isFocusable = true
            face.isClickable = true
            if (android.os.Build.VERSION.SDK_INT >= 26) face.defaultFocusHighlightEnabled = false
            addView(face, LayoutParams(0, MATCH, 1f))
            listOf(seen, more).forEach { it.layoutParams = LayoutParams(36.dp, 36.dp).apply { marginEnd = 7.dp }; it.setPadding(8.dp, 0, 8.dp, 0); addView(it) }
            more.background = buttonBack(0, 8f.dp)
            background = quiet
            layoutParams = RecyclerView.LayoutParams(MATCH, 84.dp)
            face.setOnFocusChangeListener { _, has -> background = if (has) strong else quiet }
            face.setOnClickListener { item?.let { tv.play(it) } }
            face.setOnLongClickListener { item?.let { tv.menu(it) } != null }
        }

        fun bind(next: Item) {
            item = next
            face.bind(next)
            seen.contentDescription = if (next.played) tr("Als ungesehen markieren", "Mark as unwatched") else tr("Als gesehen markieren", "Mark as watched")
            seen.mark(next.played, false)
        }
    }

    private inner class Lines : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        private var items = listOf<Item>()
        private var prints = listOf<String>()

        fun take(next: List<Item>) {
            val old = items
            val before = prints
            items = next
            prints = next.map { it.print }
            DiffUtil.calculateDiff(object : DiffUtil.Callback() {
                override fun getOldListSize() = old.size
                override fun getNewListSize() = next.size
                override fun areItemsTheSame(a: Int, b: Int) = old[a].id == next[b].id
                override fun areContentsTheSame(a: Int, b: Int) = before[a] == prints[b]
            }, false).dispatchUpdatesTo(this)
        }

        override fun getItemCount() = items.size
        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder = object : RecyclerView.ViewHolder(LineView()) {}
        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) = (holder.itemView as LineView).bind(items[position])
    }

    companion object {
        /** Mitwirkende als Karten. */
        fun people(list: List<JSONObject>): List<Item> = list.filter { it.text("Id").isNotEmpty() }.take(30).map { person ->
            val tag = person.text("PrimaryImageTag")
            val type = person.text("Type")
            val role = person.text("Role").ifEmpty { when (type) { "Director" -> tr("Regie", "Director"); "Writer" -> tr("Drehbuch", "Writer"); "Producer" -> tr("Produktion", "Producer"); "Composer" -> tr("Musik", "Music"); "Creator" -> tr("Idee", "Creator"); else -> "" } }
            Item(JSONObject(person.toString()).put("Type", "Person").put("Role", role).put("ImageTags", JSONObject().also { if (tag.isNotEmpty()) it.put("Primary", tag) }))
        }
    }
}
