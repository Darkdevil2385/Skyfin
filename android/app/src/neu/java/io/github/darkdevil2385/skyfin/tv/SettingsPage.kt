package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.view.FocusFinder
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.core.graphics.ColorUtils
import io.github.darkdevil2385.skyfin.R
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** Eine Zeile mit Namen links und Wert rechts. */
@SuppressLint("ViewConstructor")
class Line(context: Context, name: String, value: String = "", icon: Int = 0, color: Int? = null, run: () -> Unit) : LinearLayout(context) {
    init {
        val look = Look.now
        gravity = Gravity.CENTER_VERTICAL
        isFocusable = true
        isClickable = true
        background = buttonBack(fade(look.text, 0.06f), 9f.dp)
        setPadding(16.dp, 0, 16.dp, 0)
        if (icon != 0) put(ImageView(context).apply { setImageResource(icon); imageTintList = buttonText(look.soft); isDuplicateParentStateEnabled = true }, 20.dp, 20.dp).apply { (layoutParams as LayoutParams).marginEnd = 12.dp }
        addView(label(context, 15f, bold = true).apply { text = name; setTextColor(buttonText(look.text)); isDuplicateParentStateEnabled = true }, LayoutParams(0, WRAP, 1f))
        if (color != null) put(View(context).apply { background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color); setStroke(1.dp, 0x80808080.toInt()) } }, 20.dp, 20.dp, start = 12.dp)
        if (value.isNotEmpty()) put(label(context, 14f).apply { text = value; setTextColor(buttonText(look.soft)); isDuplicateParentStateEnabled = true; maxWidth = 320.dp }, start = 12.dp)
        contentDescription = "$name $value"
        setOnClickListener { run() }
    }
}

/** Regler: links und rechts ändern den Wert. */
@SuppressLint("ViewConstructor")
private class Slider(context: Context, name: String, private val steps: IntProgression, now: Int, private val unit: String, private val changed: (Int) -> Unit) : LinearLayout(context) {
    private val look = Look.now
    private val number = label(context, 12.5f, look.text, true)
    private var value = now.coerceIn(steps.first, steps.last)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val track = object : View(context) {
        override fun onDraw(canvas: Canvas) {
            val middle = height / 2f
            val knob = 6f.dp
            val at = knob + (width - 2 * knob) * (value - steps.first) / (steps.last - steps.first).toFloat()
            paint.color = fade(look.text, 0.3f)
            canvas.drawRoundRect(0f, middle - 2f.dp, width.toFloat(), middle + 2f.dp, 2f.dp, 2f.dp, paint)
            paint.color = look.accentShown
            canvas.drawRoundRect(0f, middle - 2f.dp, at, middle + 2f.dp, 2f.dp, 2f.dp, paint)
            paint.color = if (this@Slider.isFocused) Color.WHITE else look.accentShown
            canvas.drawCircle(at, middle, knob, paint)
        }
    }

    init {
        orientation = VERTICAL
        isFocusable = true
        setPadding(10.dp, 7.dp, 10.dp, 4.dp)
        background = fieldBack(0)
        val head = put(row(context), MATCH)
        head.addView(label(context, 12f, look.soft, true).apply { text = name }, LayoutParams(0, WRAP, 1f))
        head.put(number)
        put(track, MATCH, 18.dp, top = 3.dp)
        contentDescription = name
        setOnFocusChangeListener { _, _ -> tell() }
        tell()
    }

    private fun tell() {
        number.text = if (isFocused) "‹  $value$unit  ›" else "$value$unit"
        track.invalidate()
    }

    override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
        val way = when (code) { KeyEvent.KEYCODE_DPAD_LEFT -> -1; KeyEvent.KEYCODE_DPAD_RIGHT -> 1; else -> return super.onKeyDown(code, event) }
        // Gedrückt gehalten geht es schneller voran.
        val next = (value + way * steps.step * (if (event.repeatCount > 8) 2 else 1)).coerceIn(steps.first, steps.last)
        if (next != value) {
            value = next
            tell()
            changed(value)
        }
        return true
    }
}

private fun fieldBack(quiet: Int, line: Int = 0): Drawable = StateListDrawable().apply {
    addState(intArrayOf(android.R.attr.state_focused), box(fade(Look.now.text, 0.12f), 8f.dp, Color.WHITE, 2.dp))
    addState(intArrayOf(), box(quiet, 8f.dp, line))
}

/**
 * „Skyfin anpassen“, aufgebaut wie in der Weboberfläche: links Sprache, Design, Startseite und Menü, daneben eine Vorschau,
 * die jede Änderung sofort zeigt, auch schon beim Durchgehen einer Auswahl. Erst „Speichern“ übernimmt sie, am Konto und damit auf allen Geräten.
 */
class SettingsPage(tv: TvActivity) : Page(tv) {
    override val tab = "personalize"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val panel = FrameLayout(tv)
    private val jumps = row(tv)
    private val body = column(tv)
    private val scroll = ScrollView(tv)
    private val preview = Preview(tv)
    private val state = label(tv, 12.5f, look.soft, lines = 2)
    private val save = Pill(tv, R.drawable.i_check, tr("Speichern", "Save"), true) { keep() }
    private val hold = View(tv)
    private var reset: View? = null
    private var over: FrameLayout? = null
    private var origin = ""
    private val draft = JSONObject(Config.saved.toString())
    private val before = draft.toString()
    private var current = Config.compose(draft)
    private val play = JSONObject(Config.playback.toString())
    private val playBefore = play.toString()
    private val changed get() = draft.toString() != before || play.toString() != playBefore
    private var leaving = false

    override fun focus() = body.findViewWithTag<View>("preset")?.requestFocus() == true || jumps.requestFocus()
    private var slide: Item? = null
    private var visible = false

    /** Dahinter leuchten die Farben der Startseite, wie im Web hinter dem Fenster. */
    override fun shown() {
        visible = true
        tv.stage.show(slide, false)
    }

    override fun hidden() {
        visible = false
    }

    override fun back(): Boolean {
        if (over != null) {
            close()
            wear()
            show()
            return true
        }
        if (!changed || leaving) return false
        AlertDialog.Builder(tv).setTitle(tr("Änderungen speichern?", "Save changes?"))
            .setPositiveButton(tr("Speichern", "Save")) { _, _ -> keep() }
            .setNegativeButton(tr("Verwerfen", "Discard")) { _, _ -> leave() }
            .show().getButton(AlertDialog.BUTTON_POSITIVE).requestFocus()
        return true
    }

    private fun leave() {
        leaving = true
        @Suppress("DEPRECATION")
        tv.onBackPressed()
    }

    private fun keep() {
        if (!changed) return leave()
        if (play.toString() != playBefore) Config.keepPlayback(play)
        if (draft.toString() != before) return tv.restyle(draft)
        tv.toast(tr("Gespeichert.", "Saved."))
        leave()
    }

    /** Solange eine Auswahl offen ist, bleibt die Auswahl darin. */
    override fun key(event: KeyEvent): Boolean {
        val way = when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> View.FOCUS_UP
            KeyEvent.KEYCODE_DPAD_DOWN -> View.FOCUS_DOWN
            KeyEvent.KEYCODE_DPAD_LEFT -> View.FOCUS_LEFT
            KeyEvent.KEYCODE_DPAD_RIGHT -> View.FOCUS_RIGHT
            else -> return false
        }
        val now = frame.findFocus() ?: return false
        val over = over
        if (over != null) {
            FocusFinder.getInstance().findNextFocus(over, now, way)?.requestFocus()
            return true
        }
        // Unter dem letzten Knopf geht es nicht weiter, sonst spränge die Auswahl hinüber in die Felder.
        if (now === reset && way == View.FOCUS_DOWN) return true
        val jump = jumps.indexOfChild(now)
        if (jump >= 0 && way == View.FOCUS_DOWN) return enter(jump)
        if (jump >= 0 && way == View.FOCUS_RIGHT && jump == jumps.childCount - 1) return save.requestFocus()
        return false
    }

    private fun enter(section: Int) = body.getChildAt(section)?.getFocusables(View.FOCUS_DOWN)?.firstOrNull()?.requestFocus() == true

    /* ---------------------------------------------------------------- Vorschau */

    private fun wear(config: JSONObject = current) {
        val titles = if (config.text("homeRowsMode") != "Custom") emptyList() else runCatching { JSONArray(config.text("homeRows")) }.getOrDefault(JSONArray()).objects().map { nameOf(it) to flat(it, config) }
        preview.wear(config, tv.arranged(config).filter { it.second }.map { it.first.icon to it.first.name }, titles)
        state.text = if (changed) tr("Noch nicht gespeichert. So sähe deine Startseite aus.", "Not saved yet. This is how your home screen would look.")
        else tr("So sieht deine Startseite aus. Änderungen siehst du hier sofort.", "This is how your home screen looks. Changes show up here right away.")
    }

    /** Nur ansehen, wie es mit diesem Wert wäre. */
    private fun glance(vararg changes: Pair<String, Any?>) {
        val some = JSONObject(draft.toString())
        into(some, *changes)
        wear(Config.compose(some))
    }

    private fun into(target: JSONObject, vararg changes: Pair<String, Any?>) {
        // Ohne Farbschema gilt ein Design in der Weboberfläche als leer.
        val design = target.optJSONObject("design") ?: JSONObject().put("themeColors", value("themeColors", "Purple"))
        changes.forEach { (key, value) -> design.put(key, value) }
        target.put("design", design)
    }

    /** Beispielbilder aus der eigenen Startseite; die liegen schon auf dem Gerät. */
    private fun fill() = background({
        val saved = Shelf.read("start-${Api.userId}") ?: JSONObject()
        val rows = saved.list("rows").map(Row::read)
        val all = (saved.list("slides").map(::Item) + rows.flatMap { it.items }).filter { it.cinema == null && it.airing == null }
        val films = (rows.filter { it.kind == Kind.POSTER }.flatMap { it.items }.filter { it.cinema == null && it.airing == null && it.poster(10, 10) != null } + all.filter { it.type == "Movie" }).distinctBy { it.id }.take(14)
        val begun = (rows.filter { it.kind == Kind.WIDE }.flatMap { it.items } + all).filter { it.backdrop(10, 10) != null }.distinctBy { it.id }.take(6)
        Triple(all.firstOrNull { it.backdrop(10, 10) != null }, films, begun)
    }) { answer -> answer.getOrNull()?.let { (slide, films, begun) ->
        this.slide = slide
        if (visible) tv.stage.show(slide, false)
        preview.content(slide, films, begun)
    } }

    /* ---------------------------------------------------------------- Bausteine */

    private fun value(key: String, usual: String) = current.text(key).ifEmpty { usual }

    private fun put(vararg changes: Pair<String, Any?>) {
        into(draft, *changes)
        done()
    }

    /** Geändert: Vorschau nachziehen und die Felder neu schreiben; die Auswahl bleibt auf [at]. */
    private fun done(at: String = origin) {
        current = Config.compose(draft)
        wear()
        paint(at)
    }

    private fun paint(at: String = "") {
        if (at.isNotEmpty()) {
            hold.isFocusable = true
            hold.requestFocus()
        }
        body.removeAllViews()
        language()
        design()
        home()
        menu()
        titles()
        playback()
        if (at.isNotEmpty()) {
            (body.findViewWithTag<View>(at)?.takeIf { it.isFocusable } ?: body.findViewWithTag<View>(at.substringBeforeLast('-') + "-name") ?: save).requestFocus()
            hold.isFocusable = false
        }
    }

    /** Ein Abschnitt als Kasten mit Überschrift. Schmale Felder stehen zu zweit nebeneinander. */
    private inner class Section(name: String) {
        private val box = column(tv)
        private var open: LinearLayout? = null

        init {
            box.setPadding(12.dp, 11.dp, 12.dp, 12.dp)
            box.background = box(fade(look.text, 0.035f), 11f.dp, fade(look.text, 0.1f))
            box.put(label(tv, 11f, look.bright, true).apply { text = name.uppercase(); letterSpacing = 0.12f })
            body.put(box, MATCH, top = if (body.childCount == 0) 0 else 10.dp)
        }

        fun cell(view: View) {
            val row = open
            if (row != null) {
                row.removeViewAt(1)
                row.addView(view, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 10.dp })
                open = null
            } else open = box.put(row(tv), MATCH, top = 9.dp).apply {
                gravity = Gravity.BOTTOM
                addView(view, LinearLayout.LayoutParams(0, WRAP, 1f))
                addView(View(tv), LinearLayout.LayoutParams(0, 1, 1f).apply { marginStart = 10.dp })
            }
        }

        fun wide(view: View, top: Int = 9) {
            open = null
            box.put(view, MATCH, top = top.dp)
        }

        fun note(text: String) = wide(label(tv, 12f, look.soft, lines = 4).apply { this.text = text; setLineSpacing(2.5f.dp, 1f) })
    }

    private fun aimed(view: View, key: String) {
        view.tag = key
        val known = view.onFocusChangeListener
        view.setOnFocusChangeListener { one, has ->
            known?.onFocusChange(one, has)
            if (has) {
                origin = key
                mark((0 until body.childCount).indexOfFirst { holds(body.getChildAt(it), one) })
                preview.aim = if (key == "fontMenu" || key.startsWith("nav-")) "menu" else if (key == "genreCards") "genres" else ""
            }
        }
    }

    private fun field(name: String, box: View): View = column(tv).apply {
        put(label(tv, 11.5f, look.soft, true).apply { text = name }, MATCH)
        put(box, MATCH, 34.dp, top = 4.dp)
    }

    /** Auswahlfeld mit Pfeil. Aufgeklappt zeigt die Vorschau jeden Wert, über den man geht. */
    private fun select(key: String, name: String, now: String, run: () -> Unit): View {
        val box = row(tv).apply {
            isFocusable = true
            isClickable = true
            background = buttonBack(fade(look.text, 0.07f), 8f.dp, fade(look.text, 0.16f))
            setPadding(11.dp, 0, 8.dp, 0)
            addView(label(tv, 13f, look.text).apply { text = now; setTextColor(buttonText(look.text)); isDuplicateParentStateEnabled = true }, LinearLayout.LayoutParams(0, WRAP, 1f))
            put(ImageView(tv).apply { setImageResource(R.drawable.i_expand); imageTintList = buttonText(look.soft); isDuplicateParentStateEnabled = true }, 16.dp, 16.dp)
            contentDescription = "$name: $now"
            setOnClickListener { run() }
        }
        aimed(box, key)
        return field(name, box)
    }

    private fun Section.choice(key: String, name: String, usual: String, options: List<Pair<String, String>>) {
        val now = value(key, usual)
        val at = options.indexOfFirst { it.first.equals(now, true) }
        cell(select(key, name, options.getOrNull(at)?.second ?: now) { pick(name, options.map { it.second }, at, { glance(key to options[it].first) }) { put(key to options[it].first) } })
    }

    /** Eine eigene Schrift liegt auf dem Server und muss erst auf das Gerät. */
    private fun Section.font(key: String, name: String, usual: String, options: List<Pair<String, String>>) {
        val now = value(key, usual)
        val at = options.indexOfFirst { it.first == now }
        cell(select(key, name, options.getOrNull(at)?.second ?: now.removePrefix("Font:")) {
            var wanted = -1
            pick(name, options.map { it.second }, maxOf(at, 0), { next ->
                wanted = next
                val setting = options[next].first
                glance(key to setting)
                if (setting.startsWith("Font:")) background({ Fonts.fetch(JSONObject().put(key, setting)) }) { if (it.getOrNull() == true && wanted == next && over != null) glance(key to setting) }
            }) { put(key to options[it].first) }
        })
    }

    private fun Section.range(key: String, name: String, usual: Int, steps: IntProgression, unit: String) {
        val slider = Slider(tv, name, steps, current.optInt(key, usual), unit) { next ->
            into(draft, key to next)
            current = Config.compose(draft)
            wear()
        }
        aimed(slider, key)
        wide(slider, 6)
    }

    private fun check(on: Boolean): View = FrameLayout(tv).apply {
        background = if (on) box(look.accentShown, 4f.dp) else box(0, 4f.dp, fade(look.text, 0.5f), 1.5f.dp.toInt())
        if (on) put(ImageView(tv).apply { setImageResource(R.drawable.i_check); setColorFilter(if (ColorUtils.calculateLuminance(look.accentShown) > 0.5) Color.BLACK else Color.WHITE) })
    }

    private fun Section.switch(key: String, name: String, usual: Boolean) {
        val now = current.optBoolean(key, usual)
        val line = row(tv).apply {
            isFocusable = true
            isClickable = true
            background = fieldBack(0)
            setPadding(8.dp, 0, 6.dp, 0)
            put(check(now), 17.dp, 17.dp)
            addView(label(tv, 12.5f, look.text, lines = 2).apply { text = name }, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 9.dp })
            contentDescription = name + ": " + if (now) tr("An", "On") else tr("Aus", "Off")
            setOnClickListener { put(key to !now) }
        }
        aimed(line, key)
        cell(FrameLayout(tv).apply { put(line, MATCH, 38.dp) })
    }

    /** Das Feld zeigt die Farbe selbst. */
    private fun Section.color(key: String, name: String, usual: String) {
        val now = value(key, usual)
        val tone = runCatching { Color.parseColor(now) }.getOrDefault(Color.BLACK)
        val box = FrameLayout(tv).apply {
            isFocusable = true
            isClickable = true
            background = swatch(tone)
            put(label(tv, 12f, if (ColorUtils.calculateLuminance(tone) > 0.4) 0xFF15121C.toInt() else Color.WHITE, true).apply { text = now.lowercase() }, WRAP, WRAP, Gravity.CENTER)
            contentDescription = "$name: $now"
            setOnClickListener { palette(key, name, tone) }
        }
        aimed(box, key)
        cell(field(name, box))
    }

    private fun swatch(color: Int): Drawable = StateListDrawable().apply {
        addState(intArrayOf(android.R.attr.state_focused), box(color, 7f.dp, if (ColorUtils.calculateLuminance(color) > 0.7) look.accentShown else Color.WHITE, 3.dp))
        addState(intArrayOf(), box(color, 7f.dp, fade(look.text, 0.25f)))
    }

    /* ---------------------------------------------------------------- Aufgeklappte Auswahl */

    private fun close() {
        val open = over ?: return
        over = null
        (body.findViewWithTag<View>(origin) ?: save).requestFocus()
        frame.removeView(open)
    }

    /** Liegt über den Feldern; die Vorschau daneben bleibt frei. */
    private fun sheet(title: String): LinearLayout {
        val back = FrameLayout(tv)
        back.background = box(ColorUtils.blendARGB(look.background, look.text, 0.05f), 14f.dp, fade(look.text, 0.2f))
        back.isClickable = true
        back.isFocusable = false
        back.put(label(tv, 17f, look.text, true).apply { text = title }, WRAP, WRAP, left = 18.dp, top = 16.dp)
        val inside = column(tv)
        inside.setPadding(12.dp, 4.dp, 12.dp, 14.dp)
        val scroll = ScrollView(tv)
        scroll.isFocusable = false
        scroll.isVerticalScrollBarEnabled = false
        scroll.addView(inside)
        back.put(scroll, top = 46.dp, bottom = 2.dp)
        frame.addView(back, FrameLayout.LayoutParams(panel.layoutParams as FrameLayout.LayoutParams))
        over = back
        return inside
    }

    private fun pick(title: String, names: List<String>, at: Int, show: (Int) -> Unit, take: (Int) -> Unit) {
        val inside = sheet(title)
        names.forEachIndexed { index, name ->
            inside.put(row(tv).apply {
                isFocusable = true
                isClickable = true
                background = buttonBack(0, 8f.dp)
                setPadding(10.dp, 0, 10.dp, 0)
                put(ImageView(tv).apply { setImageResource(R.drawable.i_check); imageTintList = buttonText(look.bright); isDuplicateParentStateEnabled = true; visibility = if (index == at) View.VISIBLE else View.INVISIBLE }, 17.dp, 17.dp)
                addView(label(tv, 14f, look.text, true).apply { text = name; setTextColor(buttonText(look.text)); isDuplicateParentStateEnabled = true }, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 10.dp })
                contentDescription = name
                setOnFocusChangeListener { _, has -> if (has && over != null) show(index) }
                setOnClickListener {
                    close()
                    take(index)
                }
            }, MATCH, 36.dp, top = 2.dp)
        }
        inside.getChildAt(maxOf(0, at))?.requestFocus()
    }

    /** Farbtafel: die Farben von Skyfin, Grautöne und jede Grundfarbe von ganz dunkel bis ganz hell. */
    private fun palette(key: String, name: String, now: Int) {
        val inside = sheet(name)
        val known = listOf(0x741bf8, 0x405f90, 0x2a44c4, 0x1fb6c9, 0x116771, 0x39912f, 0xffd400, 0xe39012, 0xc0000c, 0xe0569b)
        val grounds = listOf(0x15121c, 0x111318, 0x00001a, 0x0c1a24, 0x101510, 0x1c1715, 0x1a1110, 0x1c1422, 0xe8dff0, 0xdff1f5)
        val grays = listOf(0x000000, 0x0d0d0d, 0x1a1a1a, 0x333333, 0x595959, 0x808080, 0xa6a6a6, 0xcccccc, 0xe6e6e6, 0xffffff)
        val hues = listOf(0, 22, 45, 80, 130, 172, 198, 222, 268, 325)
        fun tones(light: Float, rich: Float) = hues.map { ColorUtils.HSLToColor(floatArrayOf(it.toFloat(), rich, light)) and 0xFFFFFF }
        val rows = listOf(known, grounds, grays, tones(0.07f, 0.5f), tones(0.14f, 0.5f), tones(0.28f, 0.7f), tones(0.42f, 0.8f), tones(0.56f, 0.85f), tones(0.72f, 0.8f), tones(0.9f, 0.6f))
        val value = inside.put(label(tv, 13f, look.soft, true), start = 6.dp)
        value.text = "#%06x".format(now and 0xFFFFFF)
        var nearest: View? = null
        var distance = Int.MAX_VALUE
        rows.forEachIndexed { line, colors ->
            val row = inside.put(row(tv), MATCH, top = if (line == 2 || line == 3) 12.dp else 5.dp)
            colors.forEachIndexed { at, rgb ->
                val hex = "#%06x".format(rgb)
                val one = View(tv).apply {
                    isFocusable = true
                    isClickable = true
                    background = swatch(rgb or (0xFF shl 24))
                    contentDescription = hex
                    setOnFocusChangeListener { _, has -> if (has && over != null) { value.text = hex; glance(key to hex) } }
                    setOnClickListener {
                        close()
                        put(key to hex)
                    }
                }
                row.addView(one, LinearLayout.LayoutParams(0, 30.dp, 1f).apply { if (at > 0) marginStart = 5.dp })
                val off = listOf(16, 8, 0).sumOf { Math.abs((rgb shr it and 255) - (now shr it and 255)) }
                if (off < distance) {
                    distance = off
                    nearest = one
                }
            }
        }
        inside.put(Pill(tv, R.drawable.i_edit, tr("Eigener Farbwert …", "Custom value …")) {
            tv.askText(tr("Farbwert wie #1fb6c9", "Color value like #1fb6c9"), value(key, "")) { text ->
                val hex = "#" + text.trim().removePrefix("#").lowercase()
                if (Regex("#[0-9a-f]{6}").matches(hex)) {
                    close()
                    put(key to hex)
                } else tv.toast(tr("Das ist kein Farbwert. Er hat sechs Stellen aus 0–9 und a–f.", "That is not a color value. It has six digits from 0–9 and a–f."))
            }
        }, WRAP, 36.dp, top = 14.dp)
        nearest?.requestFocus()
    }

    /* ---------------------------------------------------------------- Abschnitte */

    private val themes = listOf(
        "Purple" to tr("Lila", "Purple"), "Blue" to tr("Blau", "Blue"), "Green" to tr("Grün", "Green"), "Orange" to "Orange", "BoldBlue" to tr("Kräftiges Blau", "Bold blue"), "OledBlack" to tr("OLED-Schwarz", "OLED black"),
        "Red" to tr("Rot", "Red"), "Brown" to tr("Braun", "Brown"), "Light" to tr("Hell", "Light"), "Custom" to tr("Eigene Farben …", "Custom colors …"),
    )

    /** Dieselben Vorlagen wie „Design.PRESETS“ in skyfin.js. */
    private val presets = listOf(
        "Skyfin Standard" to "{}",
        tr("Kino (OLED-Schwarz)", "Cinema (OLED black)") to """{"themeColors":"OledBlack","cardRadius":4,"cardSizePercent":110,"cardGapPercent":80,"heroSize":"Large"}""",
        tr("Kompakt", "Compact") to """{"themeColors":"Blue","cardRadius":6,"cardSizePercent":80,"cardGapPercent":70,"heroSize":"Compact","cardTitles":"Always"}""",
        tr("Weich & rund", "Soft & round") to """{"themeColors":"Custom","customAccentColor":"#e0569b","customBackgroundColor":"#1c1422","customTextColor":"#f3e6f0","cardRadius":22,"cardSizePercent":105,"cardGapPercent":130,"backdropBlur":10,"fontFamily":"Rounded"}""",
        tr("Ozean", "Ocean") to """{"themeColors":"Custom","customAccentColor":"#1fb6c9","customBackgroundColor":"#0c1a24","customTextColor":"#dff1f5","cardRadius":12}""",
        tr("Hell", "Light") to """{"themeColors":"Light","cardRadius":10}""",
        tr("Hoher Kontrast", "High contrast") to """{"themeColors":"Custom","customAccentColor":"#ffd400","customBackgroundColor":"#000000","customTextColor":"#ffffff","cardRadius":2,"cardTitles":"Always","reduceMotion":true,"fontFamily":"System","uiScalePercent":110}""",
    )
    private val base = """{"themeColors":"Purple","customAccentColor":"#741bf8","customBackgroundColor":"#15121c","customTextColor":"#e8dff0","cardRadius":8,"cardSizePercent":100,"cardGapPercent":100,"heroSize":"Normal","backdropDimPercent":100,"backdropBlur":0,"fontFamily":"Default","fontHeading":"Inherit","fontMenu":"Inherit","cardTitles":"Auto","reduceMotion":false,"backdropZoom":true,"uiScalePercent":100,"homeLayout":"Classic"}"""

    private fun language() = Section(tr("Sprache", "Language")).run {
        val codes = Config.server.names("languages").ifEmpty { listOf("de", "en") }.filter { it == "de" || it == "en" }
        val options = listOf("" to tr("Automatisch (wie am Server eingestellt)", "Automatic (as set on the server)")) + codes.map { it to Locale(it).getDisplayLanguage(Locale(it)).replaceFirstChar(Char::uppercase) }
        val at = options.indexOfFirst { it.first == draft.text("language") }.coerceAtLeast(0)
        wide(select("language", tr("Sprache der Oberfläche", "Interface language"), options[at].second) {
            pick(tr("Sprache der Oberfläche", "Interface language"), options.map { it.second }, at, {}) { chosen ->
                if (options[chosen].first.isEmpty()) draft.remove("language") else draft.put("language", options[chosen].first)
                done()
            }
        })
    }

    private fun design() = Section("Design").run {
        fun preset(at: Int): Array<Pair<String, Any?>> {
            val next = JSONObject(base)
            JSONObject(presets[at].second).let { some -> some.keys().forEach { next.put(it, some.get(it)) } }
            return next.keys().asSequence().map { it to next.get(it) as Any? }.toList().toTypedArray()
        }
        cell(select("preset", tr("Vorlage", "Preset"), tr("Vorlage wählen …", "Choose a preset …")) { pick(tr("Vorlage", "Preset"), presets.map { it.first }, -1, { glance(*preset(it)) }) { put(*preset(it)) } })
        val schemes = listOf("" to tr("Vorgabe des Servers", "Server default")) + themes
        val own = draft.optJSONObject("design")
        val at = if (own == null) 0 else schemes.indexOfFirst { it.first == value("themeColors", "Purple") }
        cell(select("themeColors", tr("Farbschema", "Color scheme"), schemes.getOrNull(at)?.second.orEmpty()) {
            pick(tr("Farbschema", "Color scheme"), schemes.map { it.second }, at, { next ->
                if (next == 0) wear(Config.compose(JSONObject(draft.toString()).also { it.remove("design") })) else glance("themeColors" to schemes[next].first)
            }) { next ->
                if (next == 0) {
                    draft.remove("design")
                    done()
                } else put("themeColors" to schemes[next].first)
            }
        })
        if (value("themeColors", "Purple") == "Custom") {
            color("customAccentColor", tr("Akzentfarbe", "Accent color"), "#741bf8")
            color("customBackgroundColor", tr("Hintergrund", "Background"), "#15121c")
            color("customTextColor", tr("Schrift", "Text"), "#e8dff0")
        }
        val night = value("nightMode", "Off")
        choice("nightMode", tr("Zweites Farbschema", "Second color scheme"), "Off", listOf("Off" to tr("Aus", "Off"), "Time" to tr("Nach Uhrzeit", "By time of day"), "System" to tr("Wenn das Gerät auf Dunkel steht", "When the device is in dark mode")))
        if (night != "Off") choice("nightTheme", if (night == "Time") tr("Farbschema in dieser Zeit", "Color scheme during this time") else tr("Farbschema bei Dunkel", "Color scheme when dark"), "OledBlack", themes.dropLast(1))
        if (night == "Time") {
            val hours = (0..23).map { "%02d:00".format(Locale.ROOT, it) }.map { it to it }
            choice("nightFrom", tr("Von", "From"), "20:00", hours)
            choice("nightTo", tr("Bis", "Until"), "07:00", hours)
        }
        val fonts = listOf("Default" to "Standard", "Condensed" to tr("Schmal", "Condensed"), "Serif" to tr("Serifen", "Serif"), "Mono" to tr("Feste Breite", "Monospace")) + Fonts.families.map { "Font:$it" to it.substringAfterLast('/') }
        val same = listOf("Inherit" to tr("Wie der Text", "Same as text")) + fonts
        font("fontHeading", tr("Schrift für Überschriften", "Heading font"), "Inherit", same)
        font("fontFamily", tr("Schrift für Texte", "Text font"), "Default", fonts)
        font("fontMenu", tr("Schrift für das Menü", "Menu font"), "Inherit", same)
        range("uiScalePercent", tr("Größe der Oberfläche", "Interface size"), 100, 80..130 step 5, " %")
        range("cardRadius", tr("Ecken der Karten", "Card corners"), 8, 0..32, "")
        range("cardSizePercent", tr("Kartengröße", "Card size"), 100, 70..150 step 5, " %")
        range("cardGapPercent", tr("Abstand der Karten", "Card spacing"), 100, 50..200 step 10, " %")
        choice("homeLayout", tr("Startseiten-Layout", "Home layout"), "Classic", listOf("Classic" to tr("Klassisch", "Classic"), "Banner" to "Banner", "Compact" to tr("Kompakt (mehr Reihen auf einen Blick)", "Compact (more rows at a glance)"), "Cinema" to tr("Kino (Bild über den ganzen Bildschirm)", "Cinema (full-screen picture)")))
        choice("heroSize", tr("Höhe des Kopfbereichs", "Header height"), "Normal", listOf("Compact" to tr("Kompakt (ohne Beschreibung)", "Compact (no description)"), "Normal" to "Normal", "Large" to tr("Groß", "Large")))
        choice("cardTitles", tr("Titel auf den Karten", "Titles on cards"), "Auto", listOf("Auto" to tr("Automatisch", "Automatic"), "Always" to tr("Immer", "Always"), "Never" to tr("Nie", "Never")))
        choice("genreCards", tr("Genre-Karten", "Genre cards"), "Single", listOf("Single" to tr("Ein Bild", "One picture"), "Slices" to "Slices", "CoverFlow" to "Cover Flow", "PosterFlow" to "Poster Flow", "PosterSlices" to "Poster Slices", "PosterWall" to "Poster Wall", "CoverWall" to "Cover Wall"))
        range("backdropDimPercent", tr("Abdunklung des Hintergrunds", "Background dimming"), 100, 0..100 step 5, " %")
        range("backdropBlur", tr("Unschärfe des Hintergrunds", "Background blur"), 0, 0..30, "")
        choice("imageQuality", tr("Bildqualität", "Image quality"), "Standard", listOf("Standard" to "Standard", "High" to tr("Hoch", "High"), "Original" to "Original"))
        switch("backdropZoom", tr("Zoom-Effekt im Hintergrund", "Zoom effect in the background"), true)
        choice("kidsMode", tr("Kinderansicht", "Kids view"), "Auto", listOf("Auto" to tr("Automatisch (nach Jugendschutz)", "Automatic (by parental control)"), "On" to tr("An", "On"), "Off" to tr("Aus", "Off")))
        choice("kidsMaxAge", tr("Kinderansicht zeigt", "Kids view shows"), "6", listOf("0" to "FSK 0", "6" to tr("bis FSK 6", "up to age 6"), "12" to tr("bis FSK 12", "up to age 12")))
        switch("reduceMotion", tr("Animationen reduzieren", "Reduce animations"), false)
    }

    /* ---------------------------------------------------------------- Reihen der Startseite */

    /** Wie „ROW_TYPES“ in skyfin.js; true: gehört zu einer Bibliothek. */
    private val rowTypes = listOf(
        Triple("ContinueWatchingCombined", tr("Weiterschauen & Als Nächstes (kombiniert)", "Continue watching & next up (combined)"), false), Triple("ContinueWatching", tr("Weiterschauen", "Continue watching"), false),
        Triple("NextUp", tr("Als Nächstes", "Next up"), false), Triple("RecentlyAdded", tr("Zuletzt hinzugefügt", "Recently added"), true), Triple("RecentlyReleased", tr("Kürzlich veröffentlicht", "Recently released"), true),
        Triple("Suggestions", tr("Vorschläge (ungesehen, zufällig)", "Suggestions (unwatched, random)"), true), Triple("Genres", "Genres", true), Triple("Studios", "Studios", true),
        Triple("Favorite:Movie", tr("Favorisierte Filme", "Favorite movies"), false), Triple("Favorite:Series", tr("Favorisierte Serien", "Favorite shows"), false), Triple("Favorite:Episode", tr("Favorisierte Episoden", "Favorite episodes"), false),
        Triple("TvPrograms", tr("Live-TV: läuft gerade", "Live TV: on now"), false), Triple("TvChannels", tr("Live-TV: Kanäle", "Live TV: channels"), false), Triple("Recordings", tr("Aktive Aufnahmen", "Active recordings"), false),
        Triple("UpcomingCinema", tr("Demnächst im Kino (TMDb)", "Coming to cinemas (TMDb)"), false), Triple("UpcomingEpisodes", tr("Demnächst bei dir (kommende Folgen)", "Coming up for you (new episodes)"), false),
        Triple("MyList", tr("Meine Liste", "My list"), false), Triple("Filter", tr("Eigener Filter (Genre, Länge, Bewertung …)", "Custom filter (genre, length, rating …)"), true),
    )

    private fun typeOf(row: JSONObject) = row.text("type") + if (row.text("type") == "Favorite") ":" + row.text("kind").ifEmpty { "Movie" } else ""
    private fun spec(type: String) = JSONObject().put("type", type.substringBefore(':')).also { if (':' in type) it.put("kind", type.substringAfter(':')) }

    private fun standard() = JSONArray().put(spec("ContinueWatchingCombined")).also { all ->
        tv.views.filter { it.text("CollectionType") !in setOf("livetv", "playlists") }.forEach { all.put(spec("RecentlyAdded").put("parentId", it.text("Id"))) }
    }

    /** Breite Karten oder Poster, wie die Startseite es hält. */
    private fun flat(row: JSONObject, config: JSONObject) = when (row.optJSONObject("viewOptions")?.text("aspectRatio")) {
        "WIDE" -> true
        "TALL", "SQUARE" -> false
        else -> when (typeOf(row)) {
            "ContinueWatching", "NextUp", "ContinueWatchingCombined", "Favorite:Episode" -> config.text("homeLayout") == "Banner"
            "TvPrograms", "TvChannels", "Recordings", "Genres", "Studios" -> true
            else -> false
        }
    }

    private fun nameOf(row: JSONObject): String {
        val type = rowTypes.firstOrNull { it.first == typeOf(row) }
        val library = tv.views.firstOrNull { key(it.text("Id")) == key(row.text("parentId")) }?.text("Name")
        return row.text("title").ifEmpty { (type?.second ?: row.text("name").ifEmpty { row.text("type") }) + (library?.let { " · $it" } ?: "") }
    }

    /** Eine Zeile mit kleinen Knöpfen rechts; was an dieser Stelle nicht geht, ist blass und wird übersprungen. */
    private fun listed(key: String, name: View, run: () -> Unit, tools: List<Triple<Int, String, (() -> Unit)?>>): View = row(tv).apply {
        background = box(fade(look.text, 0.05f), 7f.dp)
        name.isFocusable = true
        name.isClickable = true
        name.background = fieldBack(0)
        name.setPadding(9.dp, 0, 8.dp, 0)
        name.setOnClickListener { run() }
        aimed(name, "$key-name")
        addView(name, LinearLayout.LayoutParams(0, 36.dp, 1f))
        tools.forEachIndexed { at, (icon, hint, act) ->
            val one = Pill(tv, icon, "", hint = hint) { act?.invoke() }
            one.layoutParams = LinearLayout.LayoutParams(32.dp, 30.dp).apply { marginStart = 5.dp; marginEnd = if (at == tools.size - 1) 4.dp else 0 }
            one.setPadding(6.dp, 0, 6.dp, 0)
            if (act == null) {
                one.isFocusable = false
                one.alpha = 0.3f
            }
            aimed(one, "$key-$at")
            addView(one)
        }
    }

    private fun home() = Section(tr("Startseite", "Home screen")).run {
        val rows = draft.optJSONObject("rows")
        val mode = rows?.text("mode").orEmpty()
        val modes = listOf(
            "" to tr("Vorgabe des Servers", "Server default"), "TvApp" to tr("Reihen der TV-App übernehmen", "Use the TV app’s rows"),
            "Default" to tr("Skyfin-Standard (Weiterschauen + Neues je Bibliothek)", "Skyfin standard (continue watching + new per library)"), "Custom" to tr("Eigene Reihen", "My own rows"),
        )
        wide(select("rows", tr("Reihen der Startseite", "Home screen rows"), modes.first { it.first == mode }.second) {
            pick(tr("Reihen der Startseite", "Home screen rows"), modes.map { it.second }, modes.indexOfFirst { it.first == mode }, {}) { at ->
                val next = modes[at].first
                if (next.isEmpty()) draft.remove("rows") else {
                    val list = rows?.optJSONArray("list") ?: JSONArray()
                    draft.put("rows", JSONObject().put("mode", next).put("list", if (next == "Custom" && list.length() == 0) standard() else list))
                }
                done()
            }
        })
        if (mode != "Custom") return@run note(tr("Mit „Eigene Reihen“ bestimmst du Inhalt, Reihenfolge, Titel und Kartenformat selbst.", "With “My own rows” you decide on content, order, titles and card format yourself."))
        val list = rows!!.list("list").toMutableList()
        fun save(at: String) {
            rows.put("list", JSONArray(list))
            done(at)
        }
        fun move(from: Int, to: Int, tool: Int) {
            list.add(to, list.removeAt(from))
            save("row-$to-$tool")
        }
        list.forEachIndexed { index, row ->
            val hasLibrary = rowTypes.firstOrNull { it.first == typeOf(row) }?.third == true
            val words = label(tv, 12.5f, look.text, true).apply { text = "${index + 1}.  ${nameOf(row)}"; gravity = Gravity.CENTER_VERTICAL }
            wide(listed("row-$index", words, { edit(row, hasLibrary, index) { save("row-$index-name") } }, listOf(
                Triple(R.drawable.i_up, tr("Nach oben", "Move up"), if (index == 0) null else { -> move(index, index - 1, 0) }),
                Triple(R.drawable.i_down, tr("Nach unten", "Move down"), if (index == list.size - 1) null else { -> move(index, index + 1, 1) }),
                Triple(R.drawable.i_delete, tr("Reihe entfernen", "Remove row"), { -> list.removeAt(index); save(if (list.isEmpty()) "row-add" else "row-${minOf(index, list.size - 1)}-2") }),
            )), if (index == 0) 9 else 5)
        }
        val add = Pill(tv, R.drawable.i_add, tr("Reihe hinzufügen", "Add row")) {
            pick(tr("Inhalt der Reihe", "Row content"), rowTypes.map { it.second }, -1, {}) { at ->
                val row = spec(rowTypes[at].first)
                fun ready() {
                    list.add(row)
                    save("row-add")
                }
                if (rowTypes[at].third) library(row, ::ready) else ready()
            }
        }
        val usual = Pill(tv, R.drawable.i_replay, tr("Standardreihen", "Default rows")) { rows.put("list", standard()); done("row-usual") }
        aimed(add, "row-add")
        aimed(usual, "row-usual")
        wide(row(tv).apply { addView(add); addView(usual) }, 10)
    }

    private fun library(row: JSONObject, done: () -> Unit) {
        val all = listOf("" to tr("Alle Bibliotheken", "All libraries")) + tv.views.map { it.text("Id") to it.text("Name") }
        tv.choose(tr("Bibliothek", "Library"), all.map { it.second }, all.indexOfFirst { key(it.first) == key(row.text("parentId")) }) { at ->
            if (all[at].first.isEmpty()) row.remove("parentId") else row.put("parentId", all[at].first)
            done()
        }
    }

    private fun edit(row: JSONObject, hasLibrary: Boolean, index: Int, done: () -> Unit) {
        val options = row.optJSONObject("viewOptions") ?: JSONObject()
        val formats = listOf("" to tr("Automatisch", "Automatic"), "TALL" to tr("Hochformat (Poster)", "Portrait (poster)"), "WIDE" to tr("Querformat", "Landscape"), "SQUARE" to tr("Quadratisch", "Square"))
        val format = formats.firstOrNull { it.first == options.text("aspectRatio") } ?: formats[0]
        val titles = options.optBoolean("showTitles")
        val actions = ArrayList<Pair<String, () -> Unit>>()
        if (hasLibrary) actions.add(tr("Bibliothek wählen", "Choose library") to { library(row) { done() } })
        if (row.text("type") == "Filter") actions.add(tr("Filter einstellen", "Set filter") to { filter(row) { done() } })
        actions.add(tr("Eigener Titel", "Custom title") to { tv.askText(tr("Eigener Titel (leer: automatisch)", "Custom title (empty: automatic)"), row.text("title")) { if (it.isBlank()) row.remove("title") else row.put("title", it.trim()); done() } })
        actions.add(tr("Kartenformat: ", "Card format: ") + format.second to {
            tv.choose(tr("Kartenformat", "Card format"), formats.map { it.second }, formats.indexOf(format)) { at ->
                // Dieselben Angaben wie „FORMATS“ in skyfin.js, damit auch die TV-App sie versteht.
                val next = formats[at].first
                listOf("aspectRatio", "imageType", "episodeAspectRatio", "episodeImageType", "heightDp").forEach(options::remove)
                if (next.isNotEmpty()) {
                    val image = if (next == "WIDE") "THUMB" else "PRIMARY"
                    options.put("aspectRatio", next).put("imageType", image).put("episodeAspectRatio", next).put("episodeImageType", image)
                    if (next != "TALL") options.put("heightDp", 128)
                }
                row.put("viewOptions", options)
                done()
            }
        })
        actions.add((if (titles) tr("Titel nicht mehr zeigen", "Hide titles") else tr("Titel auf den Karten zeigen", "Show titles on cards")) to { row.put("viewOptions", options.put("showTitles", !titles)); done() })
        tv.choose(tr("Reihe ${index + 1}", "Row ${index + 1}"), actions.map { it.first }, -1) { actions[it].second() }
    }

    private fun filter(row: JSONObject, done: () -> Unit) {
        val f = row.optJSONObject("filter") ?: JSONObject()
        fun set(key: String, value: Any?) {
            if (value == null || value == "" || value == 0) f.remove(key) else f.put(key, value)
            row.put("filter", f)
            filter(row, done)
        }
        fun pick(title: String, key: String, options: List<Pair<Any?, String>>) = tv.choose(title, options.map { it.second }, options.indexOfFirst { "${it.first ?: ""}" == f.text(key) }) { set(key, options[it].first) }
        val any = tr("egal", "any")
        val kinds = listOf(null to tr("Filme und Serien", "Movies and shows"), "Movie" to tr("Filme", "Movies"), "Series" to tr("Serien", "Shows"))
        val sorts = listOf("Random" to tr("Zufällig", "Random"), "Added" to tr("Zuletzt hinzugefügt", "Recently added"), "Rating" to tr("Beste Bewertung", "Best rated"), "Year" to tr("Neueste zuerst", "Newest first"), "Name" to "Name")
        val years = listOf<Pair<Any?, String>>(null to any) + (java.util.Calendar.getInstance().get(java.util.Calendar.YEAR) downTo 1930).map { it to "$it" }
        fun now(key: String) = f.text(key).ifEmpty { any }
        val lines = listOf<Pair<String, () -> Unit>>(
            tr("Was: ", "What: ") + kinds.first { (it.first ?: "") == f.text("kind") }.second to { pick(tr("Was", "What"), "kind", kinds) },
            tr("Genre: ", "Genre: ") + now("genre") to {
                background({ Facets.load("Genres", row.text("parentId").ifEmpty { null }, null).map { it.json.text("skyfinName").ifEmpty { it.name } } }) { answer -> pick("Genre", "genre", listOf<Pair<Any?, String>>(null to any) + answer.getOrDefault(emptyList()).map { it to it }) }
            },
            tr("Kürzer als: ", "Shorter than: ") + now("maxMinutes") to { pick(tr("Kürzer als (Min.)", "Shorter than (min.)"), "maxMinutes", listOf<Pair<Any?, String>>(null to any) + (30..240 step 10).map { it to "$it" }) },
            tr("Ab Bewertung: ", "Minimum rating: ") + now("minRating") to { pick(tr("Ab Bewertung", "Minimum rating"), "minRating", listOf<Pair<Any?, String>>(null to any) + (9 downTo 4).map { it to "$it" }) },
            tr("Jahr von: ", "Year from: ") + now("yearFrom") to { pick(tr("Jahr von", "Year from"), "yearFrom", years) },
            tr("Jahr bis: ", "Year to: ") + now("yearTo") to { pick(tr("Jahr bis", "Year to"), "yearTo", years) },
            tr("Reihenfolge: ", "Order: ") + (sorts.firstOrNull { it.first == f.text("sort") } ?: sorts[0]).second to { pick(tr("Reihenfolge", "Order"), "sort", sorts) },
            tr("Nur Ungesehenes: ", "Unwatched only: ") + (if (f.optBoolean("unplayed")) tr("ja", "yes") else tr("nein", "no")) to { set("unplayed", if (f.optBoolean("unplayed")) null else true) },
            tr("Fertig", "Done") to done,
        )
        tv.choose(tr("Eigener Filter", "Custom filter"), lines.map { it.first }, -1) { lines[it].second() }
    }

    /* ---------------------------------------------------------------- Menü */

    private fun menu() = Section(tr("Menü", "Menu")).run {
        val all = tv.arranged(current).toMutableList()
        fun save(at: String) {
            draft.put("nav", JSONArray().also { list -> all.forEach { list.put(JSONObject().put("key", it.first.key).put("on", it.second)) } })
            done(at)
        }
        fun move(from: Int, to: Int, tool: Int) {
            all.add(to, all.removeAt(from))
            save("nav-$to-$tool")
        }
        all.forEachIndexed { index, (entry, on) ->
            val name = row(tv).apply {
                put(check(on), 16.dp, 16.dp)
                put(ImageView(tv).apply { setImageResource(entry.icon); setColorFilter(look.text) }, 16.dp, 16.dp, start = 10.dp)
                put(label(tv, 13f, look.text, true).apply { text = entry.name }, start = 9.dp)
                contentDescription = entry.name + ": " + if (on) tr("Sichtbar", "Visible") else tr("Ausgeblendet", "Hidden")
            }
            if (!on) for (at in 1 until name.childCount) name.getChildAt(at).alpha = 0.5f
            wide(listed("nav-$index", name, { all[index] = entry to !on; save("nav-$index-name") }, listOf(
                Triple(R.drawable.i_up, tr("Nach oben", "Move up"), if (index == 0) null else { -> move(index, index - 1, 0) }),
                Triple(R.drawable.i_down, tr("Nach unten", "Move down"), if (index == all.size - 1) null else { -> move(index, index + 1, 1) }),
            )), if (index == 0) 9 else 5)
        }
        val usual = Pill(tv, R.drawable.i_replay, tr("Standardmenü", "Default menu")) { draft.remove("nav"); done("nav-usual") }
        aimed(usual, "nav-usual")
        wide(row(tv).apply { addView(usual) }, 10)
        note(tr("Dein Profil bleibt immer im Menü.", "Your profile always stays in the menu."))
    }

    /* ---------------------------------------------------------------- Filme und Serien */

    /** Liegt wie die Sprache neben dem Design; leer heißt: wie der Server es vorgibt. */
    private fun Section.own(key: String, name: String, options: List<Pair<String, String>>) {
        val all = listOf("" to tr("Vorgabe des Servers", "Server default")) + options
        val at = all.indexOfFirst { it.first == draft.text(key) }.coerceAtLeast(0)
        cell(select(key, name, all[at].second) {
            pick(name, all.map { it.second }, at, {}) { chosen ->
                if (chosen == 0) draft.remove(key) else draft.put(key, all[chosen].first)
                done(key)
            }
        })
    }

    private fun titles() = Section(tr("Filme & Serien", "Movies & shows")).run {
        if (!Config.server.optBoolean("streamingHint")) return@run note(tr("„Läuft auch bei“ ist auf diesem Server ausgeschaltet.", "“Also streaming on” is turned off on this server."))
        own("streamsPlace", tr("„Läuft auch bei“ zeigen", "Show “Also streaming on”"), listOf("Header" to tr("Im Kopfbereich", "In the header"), "Details" to tr("Unter „Informationen“", "Under “Information”"), "Off" to tr("Nicht anzeigen", "Don’t show")))
        if (current.text("streamsPlace") != "Off") own("streamsLook", tr("Streaming-Dienste als", "Streaming services as"), listOf("Full" to tr("Logo und Name", "Logo and name"), "Logo" to tr("Nur Logo", "Logo only")))
    }

    /* ---------------------------------------------------------------- Wiedergabe */

    /** Wie [choice], aber für die Wiedergabe: Die liegt nicht im Design und zeigt sich nicht in der Vorschau der Startseite. */
    private fun Section.played(key: String, name: String, usual: String, options: List<Pair<String, String>>) {
        val now = play.opt(key)?.toString()?.ifEmpty { null } ?: usual
        val at = options.indexOfFirst { it.first == now }
        cell(select("play-$key", name, options.getOrNull(at)?.second ?: now) {
            pick(name, options.map { it.second }, at, { show(key, options[it].first) }) { chosen ->
                val value = options[chosen].first
                if (value.toIntOrNull() != null && key != "subColor") play.put(key, value.toInt()) else play.put(key, value)
                done("play-$key")
            }
        })
    }

    private var sample: android.widget.TextView? = null

    /** Beispielzeile mit den Untertiteln, wie sie gerade eingestellt sind; [key] und [value]: nur zum Ansehen. */
    private fun show(key: String = "", value: String = "") {
        val line = sample ?: return
        fun pick(name: String, usual: String) = if (name == key) value else play.text(name).ifEmpty { usual }
        val size = when (pick("subSize", "M")) { "S" -> 0.8f; "L" -> 1.25f; "XL" -> 1.5f; else -> 1f }
        line.textSize = 15f * size
        line.setTextColor(runCatching { Color.parseColor(pick("subColor", "#ffffff")) }.getOrDefault(Color.WHITE))
        when (pick("subBack", "Shadow")) {
            "Box" -> { line.setShadowLayer(0f, 0f, 0f, 0); line.background = box(0xBF000000.toInt(), 3f.dp) }
            "Outline" -> { line.setShadowLayer(2.5f.dp, 0f, 0f, Color.BLACK); line.background = null }
            else -> { line.setShadowLayer(3f.dp, 1f.dp, 2f.dp, 0xE6000000.toInt()); line.background = null }
        }
    }

    private fun playback() = Section(tr("Wiedergabe", "Playback")).run {
        val stage = FrameLayout(tv)
        stage.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xFF3B5F7A.toInt(), 0xFF27323F.toInt(), 0xFF141A20.toInt())).apply { cornerRadius = 8f.dp }
        val line = label(tv, 15f, Color.WHITE, true).apply { text = tr("So sehen deine Untertitel aus.", "This is how your subtitles look."); setPadding(6.dp, 1.dp, 6.dp, 2.dp) }
        stage.put(line, WRAP, WRAP, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL, bottom = 10.dp)
        sample = line
        show()
        wide(stage.apply { minimumHeight = 74.dp })
        played("subSize", tr("Untertitel: Größe", "Subtitles: size"), "M", listOf("S" to tr("Klein", "Small"), "M" to "Normal", "L" to tr("Groß", "Large"), "XL" to tr("Sehr groß", "Very large")))
        played("subColor", tr("Untertitel: Farbe", "Subtitles: color"), "#ffffff", listOf("#ffffff" to tr("Weiß", "White"), "#ffe14d" to tr("Gelb", "Yellow"), "#d9d9d9" to tr("Hellgrau", "Light gray")))
        played("subBack", tr("Untertitel: Hintergrund", "Subtitles: background"), "Shadow", listOf("Shadow" to tr("Schatten", "Shadow"), "Outline" to tr("Umriss", "Outline"), "Box" to tr("Dunkler Kasten", "Dark box")))
        played("skipSegments", tr("Intro und Rückblick", "Intro and recap"), "Ask", listOf("Ask" to tr("Knopf zeigen", "Show button"), "Auto" to tr("Automatisch", "Automatically")))
        played("resumeBack", tr("Beim Fortsetzen zurückspringen", "Rewind when resuming"), "0", listOf("0" to tr("Nein", "No")) + listOf(5, 10, 15, 30).map { "$it" to tr("$it Sekunden", "$it seconds") })
        played("stillWatching", tr("„Schaust du noch?“ fragen", "Ask “Still watching?”"), "3", listOf("0" to tr("Nie", "Never")) + listOf(2, 3, 4, 5).map { "$it" to tr("Nach $it Folgen", "After $it episodes") })
        note(tr("„Schaust du noch?“ zählt Folgen, die ohne Tastendruck nacheinander laufen. Gilt für den Player dieser App, auf allen deinen Fernsehern.", "“Still watching?” counts episodes that play in a row without a key press. Applies to this app’s player, on all your TVs."))
    }

    // Ganz unten, weil die Abschnitte auf die Listen weiter oben zugreifen.
    init {
        panel.background = box(fade(look.background, 0.9f), 14f.dp, fade(look.text, 0.12f))
        panel.put(label(tv, 18f, look.text, true).apply { text = tr("Skyfin anpassen", "Customize Skyfin") }, WRAP, WRAP, left = 16.dp, top = 14.dp)
        panel.put(label(tv, 12f, look.soft).apply { text = tr("Gilt nur für dein Profil – auf allen Geräten.", "Applies to your profile only – on all devices.") }, WRAP, WRAP, left = 16.dp, top = 37.dp)
        panel.put(jumps, MATCH, 30.dp, left = 6.dp, top = 57.dp)
        panel.put(View(tv).apply { background = ColorDrawable(fade(look.text, 0.1f)) }, MATCH, 1, top = 89.dp)
        listOf(tr("Sprache", "Language"), "Design", tr("Startseite", "Home screen"), tr("Menü", "Menu"), tr("Titel", "Titles"), tr("Wiedergabe", "Playback")).forEachIndexed { at, name ->
            jumps.put(TabView(tv, name), WRAP, 30.dp).apply {
                // Sechs Reiter nebeneinander.
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, 13f.dp)
                setPadding(8.dp, 0, 8.dp, 0)
                isSingleLine = true
                setOnFocusChangeListener { _, has -> if (has) { mark(at); body.getChildAt(at)?.let { scroll.smoothScrollTo(0, it.top) } } }
                setOnClickListener { enter(at) }
            }
        }
        body.setPadding(12.dp, 10.dp, 12.dp, 14.dp)
        scroll.addView(body)
        scroll.isVerticalScrollBarEnabled = false
        scroll.isFocusable = false
        panel.put(scroll, top = 90.dp, bottom = 2.dp)
        // Rechts bleibt immer Platz für Vorschau und Knöpfe.
        val wide = minOf(412.dp, tv.resources.displayMetrics.widthPixels - 386.dp)
        frame.put(panel, wide, MATCH, left = 8.dp, top = 18.dp, bottom = 16.dp)
        val side = column(tv)
        side.clipChildren = false
        side.put(preview, MATCH)
        side.put(state, MATCH, top = 11.dp)
        val buttons = side.put(row(tv), MATCH, 46.dp, top = 8.dp)
        buttons.clipChildren = false
        buttons.addView(save)
        buttons.addView(Pill(tv, R.drawable.i_close, tr("Abbrechen", "Cancel")) { leave() })
        reset = side.put(Pill(tv, R.drawable.i_replay, tr("Alles auf Servervorgabe", "Reset to server defaults")) {
            listOf("design", "rows", "nav", "navStyle", "language", "streamsPlace", "streamsLook").forEach(draft::remove)
            play.keys().asSequence().toList().forEach(play::remove)
            current = Config.compose(draft)
            wear()
            paint()
        }, WRAP, 38.dp, top = 4.dp)
        frame.put(side, MATCH, WRAP, left = wide + 24.dp, top = 44.dp, right = 28.dp)
        frame.put(hold, 1, 1)
        wear()
        paint()
        fill()
    }

    private fun holds(section: View, view: View): Boolean {
        var now: Any? = view
        while (now is View) {
            if (now === section) return true
            now = now.parent
        }
        return false
    }

    /** Der Reiter des Abschnitts, in dem man gerade ist. */
    private fun mark(at: Int) {
        if (at < 0) return
        for (i in 0 until jumps.childCount) (jumps.getChildAt(i) as TabView).let { if (it.on != (i == at)) it.on = i == at }
    }
}
