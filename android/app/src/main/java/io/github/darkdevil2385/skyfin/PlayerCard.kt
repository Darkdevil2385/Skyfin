package io.github.darkdevil2385.skyfin

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.KeyEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Kleine Karte unten rechts über dem Bild: „Intro überspringen“, „Nächste Folge“ und „Noch wach?“.
 * Sie nimmt nie den Fokus, sonst verlöre der Player seine Tasten. Stattdessen reicht er ihr die Tasten weiter.
 */
@SuppressLint("ViewConstructor")
class PlayerCard(context: Context, private val accent: Int) : LinearLayout(context) {
    private val unit = resources.displayMetrics.density
    private val small = text(13f, 0xFFC9BEDC.toInt())
    private val title = text(18f, Color.WHITE)
    private val buttons = LinearLayout(context)
    private var actions = emptyList<() -> Unit>()
    private var at = 0
    private var held = 0

    /** Was gerade gezeigt wird; leer: nichts. */
    var kind = ""
        private set

    init {
        orientation = VERTICAL
        val pad = (16 * unit).toInt()
        setPadding(pad, pad, pad, pad)
        addView(small)
        addView(title)
        addView(buttons)
        visibility = View.GONE
    }

    private fun text(size: Float, color: Int) = TextView(context).apply {
        textSize = size
        setTextColor(color)
        maxLines = 2
        ellipsize = TextUtils.TruncateAt.END
        maxWidth = (360 * unit).toInt()
    }

    fun show(kind: String, small: String, title: String, vararg buttons: Pair<String, () -> Unit>) {
        this.kind = kind
        this.small.visibility = if (small.isEmpty()) View.GONE else View.VISIBLE
        this.title.visibility = if (title.isEmpty()) View.GONE else View.VISIBLE
        this.small.text = small
        this.title.text = title
        // Ein einzelner Knopf braucht keinen Kasten um sich.
        background = if (title.isEmpty()) null else GradientDrawable().apply { setColor(0xEE1B1626.toInt()); cornerRadius = 12 * unit }
        actions = buttons.map { it.second }
        at = 0
        this.buttons.removeAllViews()
        buttons.forEachIndexed { index, (name, _) ->
            this.buttons.addView(text(15f, Color.WHITE).apply {
                text = name
                setPadding((16 * unit).toInt(), (9 * unit).toInt(), (16 * unit).toInt(), (9 * unit).toInt())
                setOnClickListener { press(index) }
            }, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                topMargin = if (title.isEmpty()) 0 else (12 * unit).toInt()
                marginEnd = (10 * unit).toInt()
            })
        }
        paint()
        visibility = View.VISIBLE
    }

    fun say(text: String) {
        if (small.text.toString() == text) return
        small.text = text
        small.visibility = View.VISIBLE
    }

    fun hide() {
        kind = ""
        visibility = View.GONE
    }

    private fun paint() = repeat(buttons.childCount) { index ->
        buttons.getChildAt(index).background = GradientDrawable().apply {
            cornerRadius = 8 * unit
            setColor(if (index == at) accent else 0xDD2C2638.toInt())
            if (index == at) setStroke((2 * unit).toInt(), Color.WHITE)
        }
    }

    private fun press(index: Int) = actions[index]()

    /** true: Die Taste galt der Karte. Links und rechts nur, wenn es etwas zu wählen gibt; sonst wird damit gespult. */
    fun key(event: KeyEvent, open: Boolean): Boolean {
        val code = event.keyCode
        // Auch das Loslassen gehört der Karte, selbst wenn sie dann schon weg ist: Sonst ginge die Bedienleiste auf.
        if (event.action == KeyEvent.ACTION_UP) return (code == held).also { if (it) held = 0 }
        if (!open || kind.isEmpty()) return code == held && event.repeatCount > 0
        val ok = code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER
        val aside = actions.size > 1 && (code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT)
        if (!ok && !aside) return false
        held = code
        if (event.repeatCount == 0) {
            if (ok) press(at)
            else {
                at = (at + if (code == KeyEvent.KEYCODE_DPAD_LEFT) -1 else 1).coerceIn(0, actions.size - 1)
                paint()
            }
        }
        return true
    }
}
