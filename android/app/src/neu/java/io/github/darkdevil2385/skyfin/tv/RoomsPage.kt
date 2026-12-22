package io.github.darkdevil2385.skyfin.tv

import android.app.Dialog
import android.content.Intent
import android.graphics.drawable.ColorDrawable
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import org.json.JSONObject

/** Die offenen Räume des Servers. Wer hier angemeldet ist, braucht zum Beitreten nur noch die PIN. */
class RoomsPage(tv: TvActivity) : Page(tv) {
    override val tab = "rooms"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val list = column(tv)
    private val hint = label(tv, 16f, look.soft, lines = 4).apply { setLineSpacing(3f.dp, 1f); isFocusable = true }
    private val spinner = ProgressBar(tv)
    private var drawn: String? = null
    private var ask: Dialog? = null

    init {
        frame.put(label(tv, 24f, look.text, true).apply { text = tr("Räume", "Rooms") }, WRAP, WRAP, left = 8.dp, top = 40.dp)
        frame.put(label(tv, 14f, look.soft).apply { text = tr("Zum Beitreten brauchst du die PIN vom Gastgeber.", "You need the host’s PIN to join.") }, WRAP, WRAP, left = 8.dp, top = 76.dp)
        val scroll = ScrollView(tv)
        list.setPadding(4.dp, 8.dp, 28.dp, 40.dp)
        scroll.addView(list)
        scroll.isFocusable = false
        scroll.isVerticalScrollBarEnabled = false
        frame.put(scroll, 720.dp, MATCH, left = 4.dp, top = 104.dp)
        frame.put(hint, 560.dp, WRAP, left = 8.dp, top = 124.dp)
        frame.put(spinner, 36.dp, 36.dp, left = 8.dp, top = 120.dp)
        hint.visibility = View.GONE
    }

    private val again = object : Runnable {
        override fun run() {
            main.removeCallbacks(this)
            main.postDelayed(this, 5000)
            // Läuft gerade ein Film oder liegt die App im Hintergrund, muss niemand nachfragen.
            if (drawn == null || tv.hasWindowFocus()) load()
        }
    }

    override fun shown() {
        tv.stage.show(null, false)
        again.run()
    }

    override fun hidden() = main.removeCallbacks(again)

    override fun focus() = when {
        list.childCount > 0 -> (list.focusedChild ?: list.getChildAt(0)).requestFocus()
        hint.visibility == View.VISIBLE -> hint.requestFocus()
        else -> false
    }

    private fun load() = background({ Api.get("Skyfin/rooms").list("rooms") }) { answer ->
        spinner.visibility = View.GONE
        val rooms = answer.getOrElse { problem ->
            // Ein kurzer Aussetzer soll die Liste nicht leeren.
            if (list.childCount == 0) say(
                if ((problem as? Refused)?.status in listOf(404, 405)) tr("Die Raumliste braucht auf dem Server das Skyfin-Plugin ab Version 1.0.4.17.", "The room list needs the Skyfin plugin version 1.0.4.17 or later on the server.")
                else tr("Die Räume sind gerade nicht erreichbar.", "The rooms cannot be reached right now.")
            )
            return@background
        }.filter { Kids.allows(it.text("rating")) }
        val print = rooms.joinToString { room -> listOf("id", "title", "playing", "guests").joinToString("|") { room.text(it) } }
        if (print == drawn) return@background
        drawn = print
        show(rooms)
    }

    private fun say(text: String) {
        val had = list.hasFocus()
        list.removeAllViews()
        hint.text = text
        hint.visibility = View.VISIBLE
        if (had) hint.requestFocus() else tv.claim(this)
    }

    private fun show(rooms: List<JSONObject>) {
        if (rooms.isEmpty()) return say(tr("Gerade ist kein Raum offen. Über „Gemeinsam schauen“ auf einer Film- oder Folgenseite öffnest du einen.", "No room is open right now. Use “Watch together” on a movie or episode page to open one."))
        val at = list.focusedChild?.tag
        val had = list.hasFocus() || hint.hasFocus()
        list.removeAllViews()
        rooms.forEach { list.put(entry(it), MATCH, top = 8.dp) }
        if (had) ((at?.let { list.findViewWithTag<View>(it) }) ?: list.getChildAt(0)).requestFocus() else tv.claim(this)
        hint.visibility = View.GONE
    }

    private fun entry(room: JSONObject): View {
        val line = row(tv)
        line.tag = room.text("id")
        line.setPadding(10.dp, 8.dp, 18.dp, 8.dp)
        line.background = buttonFrame()
        line.isFocusable = true
        line.isClickable = true
        line.setOnClickListener { join(room) }
        val poster = Photo(tv).apply { background = box(look.surface, 5f.dp); scaleType = ImageView.ScaleType.CENTER_CROP; outlineProvider = ViewOutlineProvider.BACKGROUND; clipToOutline = true }
        line.addView(poster, LinearLayout.LayoutParams(56.dp, 84.dp))
        Images.into(poster, Api.url("Items/${room.text("poster")}/Images/Primary", "fillWidth" to 168, "fillHeight" to 252, "quality" to 90))
        val words = column(tv)
        words.put(label(tv, 17f, look.text, true).apply { text = room.text("title") }, MATCH)
        val guests = room.optInt("guests")
        val max = room.optInt("max", 4)
        words.put(label(tv, 13.5f, look.soft).apply {
            text = listOf(
                if (room.optBoolean("mine")) tr("Dein Raum", "Your room") else tr("Gastgeber: ", "Host: ") + room.text("host"),
                if (guests >= max) tr("Voll", "Full") else tr("$guests von $max Gästen", "$guests of $max guests"),
            ).joinToString("  ·  ")
        }, MATCH, top = 5.dp)
        line.addView(words, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 16.dp })
        val playing = room.optBoolean("playing")
        line.addView(chip(tv, if (playing) tr("Läuft gerade", "Playing now") else tr("Pausiert", "Paused"), if (playing) look.bright else look.soft))
        return line
    }

    private fun join(room: JSONObject) {
        val box = Dialog(tv, android.R.style.Theme_Translucent_NoTitleBar)
        var busy = false
        lateinit var pad: PinPad
        pad = PinPad(tv, "", tr("PIN vom Gastgeber", "PIN from the host"), 6) { pin ->
            if (busy) return@PinPad
            busy = true
            background({ RoomLine.knock(room.text("id"), pin) }) { answer ->
                busy = false
                if (!box.isShowing) return@background
                val (status, cookie) = answer.getOrDefault(0 to "")
                if (status == 204 && cookie.isNotEmpty()) {
                    box.dismiss()
                    tv.startActivity(Intent(tv, RoomActivity::class.java).putExtra(RoomActivity.ROOM, room.text("id")).putExtra(RoomActivity.COOKIE, cookie))
                } else pad.wrong(
                    when (status) {
                        403 -> tr("Die PIN stimmt nicht.", "Wrong PIN.")
                        404 -> tr("Diesen Raum gibt es nicht mehr.", "This room no longer exists.")
                        409 -> tr("Der Raum ist voll.", "The room is full.")
                        429 -> tr("Zu viele falsche Versuche. Bitte warte fünf Minuten.", "Too many wrong attempts. Please wait five minutes.")
                        else -> tr("Der Server antwortet nicht.", "The server is not responding.")
                    }
                )
            }
        }
        box.setContentView(pad)
        box.window?.let {
            it.setBackgroundDrawable(ColorDrawable(0xF0120E1A.toInt()))
            it.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT)
        }
        ask?.dismiss()
        ask = box
        box.show()
        pad.focus()
    }
}
