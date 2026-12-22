package io.github.darkdevil2385.skyfin.tv

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.text.TextPaint
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ProgressBar
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date

private const val HOUR = 3_600_000L
private const val HALF = HOUR / 2

/** Eine Sendung. */
class Show(val json: JSONObject) {
    val id = json.text("Id")
    val name = json.text("Name")
    val start = moment(json.text("StartDate"))
    val end = moment(json.text("EndDate"))
    val timer = json.text("TimerId")
    val series = json.text("SeriesTimerId")
}

/** Programmübersicht: Kanäle untereinander, die Zeit von links nach rechts. Geladen wird nur, was gerade zu sehen ist. */
class GuidePage(tv: TvActivity, override val tab: String) : Page(tv) {
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val name = label(tv, 20f, look.text, true)
    private val line = label(tv, 13.5f, look.bright, true)
    private val about = label(tv, 13f, look.soft, lines = 3).apply { setLineSpacing(2.5f.dp, 1f) }
    private val jump = Pill(tv, R.drawable.i_clock, tr("Zeit wählen", "Choose time")) { chooseTime() }
    private val spinner = ProgressBar(tv)
    private val grid = GuideView(tv, ::told, ::pressed)
    private val details = HashMap<String, JSONObject>()
    private var shownAt = 0L
    private val ask = Runnable { describe() }

    init {
        val words = column(tv)
        words.put(name, MATCH)
        words.put(line, MATCH, top = 6.dp)
        words.put(about, MATCH, top = 6.dp)
        frame.put(words, 620.dp, WRAP, left = 8.dp, top = 22.dp)
        frame.put(jump, WRAP, 36.dp, Gravity.TOP or Gravity.END, top = 44.dp, right = 28.dp)
        frame.put(grid, top = 136.dp, left = 8.dp)
        frame.put(spinner, 44.dp, 44.dp, Gravity.CENTER)
        background({ Api.items("LiveTv/Channels", "Limit" to 500, "SortBy" to "SortName") }) { answer ->
            spinner.visibility = View.GONE
            val all = answer.getOrElse { return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding.")) }
            if (all.isEmpty()) name.text = tr("Auf diesem Server ist kein Live-TV eingerichtet.", "Live TV is not set up on this server.") else grid.fill(all)
            tv.claim(this)
        }
    }

    override fun focus() = grid.isFocusable && grid.requestFocus()
    override fun shown() {
        tv.stage.show(null, false)
        if (shownAt > 0 && System.currentTimeMillis() - shownAt > 5 * 60_000) grid.now()
        shownAt = System.currentTimeMillis()
    }

    private fun clock(time: Long) = Times.clock(time)

    private fun told(channel: Item, show: Show?) {
        name.text = show?.name ?: channel.name
        line.text = if (show == null) tr("Keine Programmdaten", "No guide data") else listOf(
            Cinema.dayText(SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(Date(show.start))) + ", ${clock(show.start)} – ${clock(show.end)}", channel.name,
            if (show.timer.isNotEmpty() || show.series.isNotEmpty()) tr("wird aufgenommen", "will be recorded") else "",
        ).filter(String::isNotEmpty).joinToString("  ·  ")
        about.text = show?.let { details[it.id] }?.let(::summary).orEmpty()
        main.removeCallbacks(ask)
        if (show != null && show.id !in details) main.postDelayed(ask, 250)
    }

    private fun summary(json: JSONObject) = listOf(json.text("EpisodeTitle"), json.text("Overview")).filter(String::isNotEmpty).joinToString(" – ")

    private fun describe() {
        val show = grid.show ?: return
        background({ Api.get("LiveTv/Programs/${show.id}", "userId" to Api.userId) }) { answer ->
            answer.getOrNull()?.let { details[show.id] = it; if (grid.show?.id == show.id) about.text = summary(it) }
        }
    }

    override fun hidden() = main.removeCallbacks(ask)

    private fun chooseTime() {
        val evening = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 20); set(Calendar.MINUTE, 15); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
        val times = ArrayList<Pair<String, Long>>()
        times.add(tr("Jetzt", "Now") to 0L)
        repeat(7) {
            if (evening.timeInMillis > System.currentTimeMillis()) times.add(Cinema.dayText(SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(evening.time)) + ", 20:15" to evening.timeInMillis)
            evening.add(Calendar.DAY_OF_YEAR, 1)
        }
        tv.choose(tr("Zeit wählen", "Choose time"), times.map { it.first }, -1) {
            if (times[it].second == 0L) grid.now() else grid.go(times[it].second)
            grid.requestFocus()
        }
    }

    private fun pressed(channel: Item, show: Show?) {
        val now = System.currentTimeMillis()
        val list = ArrayList<Pair<String, () -> Unit>>()
        if (show == null || now in show.start until show.end) list.add(tr("${channel.name} einschalten", "Watch ${channel.name}") to { tv.play(channel) })
        if (show != null && show.end > now && tv.me.optBoolean("record")) {
            if (show.timer.isNotEmpty()) list.add(tr("Aufnahme abbrechen", "Cancel recording") to { change(show) { Api.delete("LiveTv/Timers/${show.timer}") } })
            else list.add(tr("Aufnehmen", "Record") to { change(show) { Api.post("LiveTv/Timers", usual(show)) } })
            if (show.series.isNotEmpty()) list.add(tr("Serienaufnahme beenden", "Cancel series recording") to { change(show) { Api.delete("LiveTv/SeriesTimers/${show.series}") } })
            else if (show.json.optBoolean("IsSeries")) list.add(tr("Ganze Serie aufnehmen", "Record the whole series") to { change(show) { Api.post("LiveTv/SeriesTimers", usual(show)) } })
        }
        if (list.isEmpty()) return tv.toast(tr("Beginnt um ${clock(show!!.start)} Uhr.", "Starts at ${clock(show.start)}."))
        if (list.size == 1 && show?.let { now in it.start until it.end } != false) return list[0].second()
        tv.choose(show?.name ?: channel.name, list.map { it.first }, -1) { list[it].second() }
    }

    private fun usual(show: Show) = Api.get("LiveTv/Timers/Defaults", "programId" to show.id)

    private fun change(show: Show, task: () -> Unit) = background(task) { answer ->
        tv.toast(if (answer.isSuccess) tr("Gespeichert.", "Saved.") else tr("Das hat nicht geklappt.", "That did not work."))
        grid.again(show)
    }
}

/**
 * Die Tabelle, in einem Zug gezeichnet und mit eigener Auswahl: Hunderte Sendungen als einzelne Felder wären für einen Stick zu viel.
 * Gewählt ist eine Zeile und eine Stelle in der Zeit; daraus ergibt sich die Sendung, auch wenn die Daten erst noch kommen.
 */
@SuppressLint("ViewConstructor")
class GuideView(context: Context, private val told: (Item, Show?) -> Unit, private val pressed: (Item, Show?) -> Unit) : View(context) {
    private class Cell(val start: Long, val end: Long, val show: Show?)

    private inner class Sign(url: String?) : Frame {
        @Volatile
        override var wanted: String? = null
        var picture: Picture? = null

        init {
            Images.into(this, url)
        }

        override fun show(picture: Picture?) {
            this.picture = picture
            invalidate()
        }
    }

    private val look = Look.now
    private val side = 168.dp
    private val high = 52.dp
    private val top = 26.dp
    private val span = 5 * HALF
    private var channels = emptyList<Item>()
    private val signs = HashMap<String, Sign>()
    private val shows = HashMap<String, List<Show>>()
    private val asked = HashSet<String>()
    private var base = 0L
    private var from = 0L
    private var at = 0
    private var time = 0L
    private var first = 0

    // Was gerade gezeichnet wird; gleitet dem Ziel nach.
    private var x = 0.0
    private var y = 0.0
    private var fromX = 0.0
    private var fromY = 0.0
    private val glide = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = if (look.calm) 0 else 150
        addUpdateListener {
            val part = it.animatedValue as Float
            x = fromX + (from - fromX) * part
            y = fromY + (first - fromY) * part
            invalidate()
        }
    }

    private val plain = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bold = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = look.face(true); textSize = 13.5f.dp }
    private val small = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = look.face(false); textSize = 11.5f.dp }
    private val image = Paint(Paint.FILTER_BITMAP_FLAG)
    private val area = RectF()
    private val hours = Times.format()

    init {
        isFocusable = false
        if (android.os.Build.VERSION.SDK_INT >= 26) defaultFocusHighlightEnabled = false
    }

    val show: Show? get() = if (channels.isEmpty()) null else cell(at, time).show

    fun fill(all: List<Item>) {
        channels = all
        isFocusable = true
        now()
    }

    fun now() {
        base = System.currentTimeMillis() / HALF * HALF
        go(System.currentTimeMillis())
    }

    fun go(to: Long) {
        time = maxOf(to, base)
        from = time / HALF * HALF
        moved()
    }

    /** Nach einer Änderung am Aufnahmeplan die Sendungen dieses Kanals neu holen. */
    fun again(show: Show) {
        asked.clear()
        load()
    }

    private fun cell(row: Int, time: Long): Cell {
        val all = shows[channels[row].id].orEmpty()
        all.firstOrNull { time >= it.start && time < it.end }?.let { return Cell(it.start, it.end, it) }
        val start = maxOf(time / HALF * HALF, all.lastOrNull { it.end <= time }?.end ?: 0)
        val end = minOf(time / HALF * HALF + HALF, all.firstOrNull { it.start > time }?.start ?: Long.MAX_VALUE)
        return Cell(start, end, null)
    }

    private val rows get() = maxOf(1, (height - top) / high)

    private fun moved() {
        if (channels.isEmpty()) return
        val now = cell(at, time)
        // Die gewählte Sendung soll ganz oder doch zu einem guten Teil zu sehen sein.
        if (now.start >= from + span - HALF) from = now.start / HALF * HALF - HALF
        if (time < from) from = maxOf(base, time / HALF * HALF)
        from = maxOf(from, base)
        if (at < first) first = at
        if (at > first + rows - 2) first = maxOf(0, minOf(at - rows + 2, channels.size - rows + 1))
        fromX = x
        fromY = y
        if (x == 0.0 || Math.abs(x - from) > 6 * HOUR) fromX = from.toDouble()
        glide.cancel()
        glide.start()
        tell()
        load()
    }

    private fun tell() {
        val channel = channels[at]
        val show = cell(at, time).show
        contentDescription = "${channel.name}: ${show?.name.orEmpty()}"
        told(channel, show)
    }

    /* ---------------------------------------------------------------- Laden */

    private fun load() {
        if (channels.isEmpty()) return
        val part = 16
        val block = 6 * HOUR
        val last = minOf(channels.size - 1, first + rows + 6)
        for (group in maxOf(0, first - 4) / part..last / part) for (slot in from / block..(from + span + HOUR) / block) {
            val name = "$group-$slot"
            if (!asked.add(name)) continue
            val some = channels.drop(group * part).take(part)
            some.forEach { if (it.id !in signs) signs[it.id] = Sign(it.wide(120, 68, false)) }
            background({
                Api.get(
                    "LiveTv/Programs", "userId" to Api.userId, "ChannelIds" to some.joinToString(",") { it.id }, "MinEndDate" to stamp(slot * block), "MaxStartDate" to stamp((slot + 1) * block),
                    "SortBy" to "StartDate", "EnableImages" to false, "EnableUserData" to false, "EnableTotalRecordCount" to false,
                ).list("Items").map(::Show)
            }) { answer ->
                val found = answer.getOrElse { asked.remove(name); return@background }.groupBy { key(it.json.text("ChannelId")) }
                some.forEach { channel ->
                    val fresh = found[key(channel.id)] ?: return@forEach
                    val ids = fresh.mapTo(HashSet()) { it.id }
                    shows[channel.id] = (shows[channel.id].orEmpty().filter { it.id !in ids } + fresh).filter { it.end > it.start }.sortedBy { it.start }
                }
                tell()
                invalidate()
            }
        }
    }

    /* ---------------------------------------------------------------- Tasten */

    override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
        if (channels.isEmpty()) return super.onKeyDown(code, event)
        val now = cell(at, time)
        when (code) {
            KeyEvent.KEYCODE_DPAD_RIGHT -> {
                if (now.end < base + 7 * 24 * HOUR) time = now.end
                moved()
            }
            KeyEvent.KEYCODE_DPAD_LEFT -> {
                val least = System.currentTimeMillis()
                if (now.start <= least) return super.onKeyDown(code, event)
                time = maxOf(cell(at, now.start - 1).start, least)
                moved()
            }
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_PAGE_UP, KeyEvent.KEYCODE_CHANNEL_UP -> {
                if (at == 0) return super.onKeyDown(code, event)
                row(if (code == KeyEvent.KEYCODE_DPAD_UP) -1 else -rows + 1)
            }
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_CHANNEL_DOWN -> row(if (code == KeyEvent.KEYCODE_DPAD_DOWN) 1 else rows - 1)
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> event.startTracking()
            else -> return super.onKeyDown(code, event)
        }
        return true
    }

    override fun onKeyUp(code: Int, event: KeyEvent): Boolean {
        if ((code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER) && event.isTracking && channels.isNotEmpty()) {
            pressed(channels[at], cell(at, time).show)
            return true
        }
        return super.onKeyUp(code, event)
    }

    private fun row(by: Int) {
        // Beim Wechsel der Zeile an derselben Stelle der Zeit bleiben.
        time = maxOf(time, from, minOf(System.currentTimeMillis(), from + span))
        at = (at + by).coerceIn(0, channels.size - 1)
        moved()
    }

    override fun onFocusChanged(gain: Boolean, direction: Int, rect: Rect?) {
        super.onFocusChanged(gain, direction, rect)
        invalidate()
    }

    /* ---------------------------------------------------------------- Zeichnen */

    private fun place(time: Long) = side + ((time - x) / span * (width - side)).toFloat()

    private fun cut(text: String, paint: TextPaint, room: Float) = if (room < 12.dp) "" else TextUtils.ellipsize(text, paint, room, TextUtils.TruncateAt.END).toString()

    override fun onDraw(canvas: Canvas) {
        if (channels.isEmpty() || width <= side) return
        small.color = look.soft
        var mark = (x.toLong() / HALF) * HALF
        while (mark < x + span) {
            if (mark >= x - 60_000) canvas.drawText(hours.format(Date(mark)), place(mark) + 4.dp, 14f.dp, small)
            mark += HALF
        }
        val now = System.currentTimeMillis()
        val gap = 2f.dp
        val chosen = cell(at, time)
        canvas.save()
        canvas.clipRect(0, top, width, height)
        for (row in maxOf(0, y.toInt())..minOf(channels.size - 1, y.toInt() + rows + 1)) {
            val channel = channels[row]
            val up = top + ((row - y) * high).toFloat()
            val low = up + high - 2 * gap
            canvas.save()
            canvas.clipRect(side.toFloat(), up, width.toFloat(), up + high)
            var here = x.toLong()
            while (here < x + span) {
                val cell = cell(row, here)
                val focused = isFocused && row == at && cell.start == chosen.start
                area.set(place(cell.start) + gap, up, place(cell.end) - gap, low)
                plain.color = when {
                    focused -> Color.WHITE
                    row == at && cell.start == chosen.start -> fade(look.accent, 0.6f)
                    cell.show == null -> fade(look.text, 0.03f)
                    now in cell.start until cell.end -> fade(look.text, 0.13f)
                    else -> fade(look.text, 0.07f)
                }
                canvas.drawRoundRect(area, 6f.dp, 6f.dp, plain)
                val show = cell.show
                if (show != null) {
                    val left = maxOf(area.left, side.toFloat()) + 9.dp
                    var room = area.right - left - 8.dp
                    if (show.timer.isNotEmpty() || show.series.isNotEmpty()) {
                        plain.color = 0xFFE5484D.toInt()
                        canvas.drawCircle(area.right - 12.dp, up + 13.dp, 4f.dp, plain)
                        room -= 14.dp
                    }
                    bold.color = if (focused) 0xFF15121C.toInt() else look.text
                    small.color = if (focused) 0xFF4A4458.toInt() else look.soft
                    canvas.drawText(cut(show.name, bold, room), left, up + 20.dp, bold)
                    canvas.drawText(cut("${hours.format(Date(show.start))} – ${hours.format(Date(show.end))}", small, room), left, up + 37.dp, small)
                }
                here = maxOf(cell.end, here + 60_000)
            }
            canvas.restore()
            area.set(0f, up, side - 2 * gap, low)
            plain.color = fade(look.text, if (row == at) 0.16f else 0.06f)
            canvas.drawRoundRect(area, 6f.dp, 6f.dp, plain)
            var left = 9f.dp
            signs[channel.id]?.picture?.bitmap?.let { logo ->
                val scale = minOf(44f.dp / logo.width, 30f.dp / logo.height)
                val (w, h) = logo.width * scale to logo.height * scale
                area.set(left + (44.dp - w) / 2, up + (high - 2 * gap - h) / 2, left + (44.dp + w) / 2, up + (high - 2 * gap + h) / 2)
                canvas.drawBitmap(logo, null, area, image)
                left += 52.dp
            }
            bold.color = look.text
            small.color = look.soft
            val number = channel.json.text("ChannelNumber").ifEmpty { channel.json.text("Number") }
            canvas.drawText(cut(channel.name, bold, side - left - 10.dp), left, up + if (number.isEmpty()) 28.dp else 20.dp, bold)
            canvas.drawText(number, left, up + 37.dp, small)
        }
        canvas.restore()
        val line = place(now)
        if (line > side && line < width) {
            plain.color = look.bright
            canvas.drawRect(line - 1.dp, top - 4f.dp, line + 1.dp, height.toFloat(), plain)
        }
    }
}
