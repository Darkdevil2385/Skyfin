package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import io.github.darkdevil2385.skyfin.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Uhrzeit und Datum in der Schreibweise aus den Einstellungen („DATE_FORMATS“ in skyfin.js). */
object Times {
    private val kind get() = Config.now.text("dateTimeFormat")

    /** Ein Werkzeug zum Wiederverwenden, für Seiten mit vielen Uhrzeiten. */
    fun format() = if (kind == "US") SimpleDateFormat("h:mm a", Locale.US) else SimpleDateFormat("HH:mm", Texts.locale)

    fun clock(time: Long): String = format().format(Date(time))

    fun day(time: Long): String = when (kind) {
        "US" -> SimpleDateFormat("EE, M/d", Locale.US)
        "UK" -> SimpleDateFormat("EE, dd/MM", Locale.UK)
        "ISO" -> SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
        else -> SimpleDateFormat(if (Texts.language == "de") "EE, dd.MM." else "EE, dd/MM", Texts.locale)
    }.format(Date(time))
}

/** Oben rechts auf allen Seiten: Datum, Uhrzeit und das Skyfin-Logo. */
@SuppressLint("ViewConstructor")
class Corner(context: Context) : LinearLayout(context) {
    private val dated = Config.flag("showDate", true)
    private val day = label(context, 14f, Look.now.soft)
    private val time = label(context, 14f, Look.now.text, true)
    private val tick = Runnable { tell() }

    /** Was gerade an Musik läuft; nur da, wenn welche läuft. */
    private val song = label(context, 13f, Look.now.soft).apply { maxWidth = 280.dp }
    private val follow: () -> Unit = { sing() }

    private fun sing() {
        if (SpotifyPlayer.playing) {
            song.visibility = VISIBLE
            song.text = "♪  ${SpotifyPlayer.song}"
            return
        }
        val now = Music.now
        song.visibility = if (now == null) GONE else VISIBLE
        if (now == null) return
        song.text = (if (Music.playing) "♪  " else "❚❚  ") + listOf(now.name, if (Music.live) Music.song else now.artists).filter { it.isNotEmpty() }.joinToString(" – ")
    }

    init {
        gravity = Gravity.CENTER_VERTICAL
        put(song).let { (it.layoutParams as LayoutParams).marginEnd = 18.dp }
        sing()
        if (dated) put(day)
        put(time, start = 8.dp)
        put(ImageView(context).apply { setImageBitmap(logo(context, 24.dp)) }, 24.dp, 24.dp, start = 9.dp)
        visibility = if (Config.flag("showClock", true)) VISIBLE else GONE
    }

    private fun tell() {
        removeCallbacks(tick)
        if (!isAttachedToWindow || visibility != VISIBLE) return
        val now = System.currentTimeMillis()
        Times.clock(now).let { if (time.text.toString() != it) time.text = it }
        if (dated) Times.day(now).let { if (day.text.toString() != it) day.text = it }
        // Bis zur nächsten vollen Minute, und etwas darüber.
        postDelayed(tick, 60_000 - now % 60_000 + 30)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        Music.listen(follow)
        SpotifyPlayer.listen(follow)
        sing()
        tell()
    }

    /** Im Ruhezustand steht der Zähler still, danach gleich die richtige Zeit zeigen. */
    override fun onWindowFocusChanged(has: Boolean) {
        super.onWindowFocusChanged(has)
        if (has) tell()
    }

    override fun onDetachedFromWindow() {
        Music.forget(follow)
        SpotifyPlayer.forget(follow)
        removeCallbacks(tick)
        super.onDetachedFromWindow()
    }

    companion object {
        private var known: Bitmap? = null

        /** In Schritten verkleinert, sonst bekäme es ausgefranste Kanten. */
        fun logo(context: Context, size: Int): Bitmap = known?.takeIf { it.width == size } ?: run {
            var now = BitmapFactory.decodeResource(context.resources, R.drawable.logo, BitmapFactory.Options().apply { inScaled = false })
            while (now.width > size * 2) now = Bitmap.createScaledBitmap(now, now.width / 2, now.height / 2, true)
            Bitmap.createScaledBitmap(now, size, size, true).also { known = it }
        }
    }
}

/**
 * Die Punkte unter dem Kopf der Startseite. Der gewählte ist breiter und füllt sich, bis der nächste Titel kommt.
 * Gezeichnet wird nur dieses kleine Feld und nur so oft, dass die Füllung sichtbar weiterrückt.
 */
@SuppressLint("ViewConstructor")
class Dots(context: Context, banner: Boolean) : View(context) {
    private val look = Look.now
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val area = RectF()
    private val small = if (banner) 10f.dp else 5f.dp
    private val wide = 24f.dp
    private val gap = 5f.dp
    private val high = 5f.dp
    private val quiet = fade(look.text, 0.3f)
    private val base = if (banner) fade(look.accent, 0.35f) else quiet
    private val full = if (banner) lighter(look.accent) else look.text
    private var at = 0
    private var from = 0L
    private var length = 0L
    private var still = false

    var count = 0
        set(next) {
            if (field == next) return
            field = next
            requestLayout()
        }

    fun mark(next: Int) {
        at = next
        invalidate()
    }

    /** Von leer bis voll in [time] Millisekunden. */
    fun run(time: Long) {
        from = SystemClock.uptimeMillis()
        length = time
        invalidate()
    }

    fun stop() {
        length = 0
        invalidate()
    }

    /** Solange in den Reihen geblättert wird, gehört die Rechenzeit den Reihen. */
    fun still(on: Boolean) {
        if (still == on) return
        still = on
        if (!on) invalidate()
    }

    private fun lighter(color: Int): Int {
        fun up(part: Int) = (part * 13 / 10).coerceAtMost(255)
        return Color.rgb(up(Color.red(color)), up(Color.green(color)), up(Color.blue(color)))
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) =
        setMeasuredDimension(if (count < 2) 0 else ((count - 1) * (small + gap) + wide).toInt() + 1, high.toInt() + 1)

    override fun onDraw(canvas: Canvas) {
        if (count < 2) return
        var x = 0f
        for (i in 0 until count) {
            val size = if (i == at) wide else small
            area.set(x, 0f, x + size, high)
            paint.color = if (i == at) base else quiet
            canvas.drawRoundRect(area, high / 2, high / 2, paint)
            if (i == at && length > 0) {
                val part = ((SystemClock.uptimeMillis() - from) / length.toFloat()).coerceIn(0f, 1f)
                // Beginnt als runder Punkt und wächst von da an.
                area.right = x + high + (size - high) * part
                paint.color = full
                canvas.drawRoundRect(area, high / 2, high / 2, paint)
                // Ein halber Bildpunkt je Schritt genügt.
                if (part < 1 && !still) postInvalidateDelayed((length / (size * 2)).toLong().coerceIn(40, 400))
            }
            x += size + gap
        }
    }
}
