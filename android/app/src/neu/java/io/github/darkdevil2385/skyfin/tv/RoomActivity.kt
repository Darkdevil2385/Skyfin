package io.github.darkdevil2385.skyfin.tv

import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.text.Html
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.ui.DefaultTimeBar
import androidx.media3.ui.PlayerView
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import io.github.darkdevil2385.skyfin.PlayerCard
import io.github.darkdevil2385.skyfin.R
import io.github.darkdevil2385.skyfin.Server
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI

/**
 * Gemeinsam schauen. Als Gastgeber steuert der Fernseher, und die Player der Gäste ziehen nach; als Gast zieht er selbst nach ([RoomGuest]).
 * Dieselben Regeln wie auf der Raumseite des Plugins (room.js), damit sich für die Gäste nichts ändert.
 */
@OptIn(UnstableApi::class)
class RoomActivity : Activity() {
    companion object {
        const val ROOM = "room"
        const val KEY = "key"
        const val COOKIE = "cookie"
        private const val MAX_WAIT = 20_000L
        private val REACTIONS = listOf("❤️", "😂", "😮", "🔥", "🍿", "👏", "👍", "😢", "😱", "🎉")
    }

    private val look = Look.now
    private lateinit var line: RoomLine
    private lateinit var view: PlayerView
    private lateinit var player: ExoPlayer
    private lateinit var card: PlayerCard
    private lateinit var name: TextView
    private lateinit var status: TextView
    private lateinit var cues: TextView
    private lateinit var bubbles: LinearLayout
    private lateinit var sky: FrameLayout
    private var nextButton: ImageButton? = null
    private var tracksButton: ImageButton? = null
    private var id = ""

    /** null: Dieser Fernseher ist der Gastgeber. */
    private var guest: RoomGuest? = null
    private var state: JSONObject? = null

    /** Was zuletzt von hier aus befohlen wurde. Ändert sich die Wiedergabe anders, war es die Fernbedienung. */
    private var ordered = false

    private fun store() = getSharedPreferences("skyfin-tv", 0)

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        id = intent.getStringExtra(ROOM).orEmpty()
        // Nach einem Neustart des Geräts fehlt die Anmeldung; den Raum gibt es dann auch nicht mehr.
        if (id.isEmpty() || Api.server.isEmpty() || saved != null) return finish()
        setContentView(R.layout.player)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        line = RoomLine(id, ::news) { over(if (it == "removed") tr("Der Gastgeber hat dich aus dem Raum entfernt.", "The host removed you from the room.") else tr("Der Raum wurde beendet.", "The room was closed.")) }
        val pass = intent.getStringExtra(COOKIE).orEmpty()
        build(pass.isEmpty())
        line.enter(intent.getStringExtra(KEY).orEmpty(), pass) { fine ->
            if (isFinishing) return@enter
            if (!fine) return@enter over(tr("Der Raum konnte nicht geöffnet werden.", "The room could not be opened."))
            main.postDelayed(second, 500)
            main.postDelayed(minute, 60_000)
        }
    }

    /* ---------------------------------------------------------------- Aufbau */

    private fun build(host: Boolean) {
        view = findViewById(R.id.player)
        name = findViewById(R.id.name)
        // Das Cookie des Raums gehört erst nach dem Beitreten dazu, deshalb baut [load] die Quelle.
        player = ExoPlayer.Builder(this)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .setSeekBackIncrementMs(10_000)
            .setSeekForwardIncrementMs(10_000)
            .build()
        if (host) {
            player.addListener(Events())
            view.player = player
        } else guest = RoomGuest(player, line, ::tell, ::ask, ::broken).also {
            view.player = it.remote
            view.setShowRewindButton(false)
            view.setShowFastForwardButton(false)
        }
        view.setShowNextButton(false)
        view.setShowPreviousButton(false)
        view.setShowSubtitleButton(false)
        view.controllerAutoShow = false
        view.controllerShowTimeoutMs = 5000
        // Andere Geschwindigkeiten gäben keinen Gleichlauf.
        view.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?.let { (it.parent as? LinearLayout)?.removeView(it) }
        view.findViewById<DefaultTimeBar>(androidx.media3.ui.R.id.exo_progress)?.apply { setKeyTimeIncrement(15_000); setPlayedColor(look.accent) }
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener {
            name.visibility = it
            paint()
        })

        val root = name.parent as FrameLayout
        status = label(this, 14f, Color.WHITE, true).apply { background = box(0xB3000000.toInt(), 8f.dp); setPadding(12.dp, 7.dp, 12.dp, 7.dp); visibility = View.GONE }
        cues = label(this, 22f, Color.WHITE, true, 6).apply { gravity = Gravity.CENTER; setShadowLayer(8f, 0f, 2f, Color.BLACK); setLineSpacing(3f.dp, 1f) }
        bubbles = column(this)
        sky = FrameLayout(this)
        root.put(cues, MATCH, WRAP, Gravity.BOTTOM, left = 90.dp, right = 90.dp, bottom = 40.dp)
        root.put(sky, MATCH, MATCH)
        root.put(bubbles, 420.dp, WRAP, Gravity.TOP or Gravity.START, left = 32.dp, top = 84.dp)
        root.put(status, WRAP, WRAP, Gravity.TOP or Gravity.END, top = 28.dp, right = 32.dp)
        card = PlayerCard(this, look.accent)
        root.put(card, WRAP, WRAP, Gravity.BOTTOM or Gravity.END, right = 36.dp, bottom = 36.dp)

        button(R.drawable.i_group, tr("Im Raum", "In the room")) { people() }
        button(R.drawable.i_chat, tr("Filmchat", "Movie chat")) { chat() }
        tracksButton = button(R.drawable.i_subtitle, tr("Ton und Untertitel", "Audio and subtitles")) { tracks() }
        if (host) {
            nextButton = button(R.drawable.i_next, tr("Nächste Folge", "Next episode")) { playNext() }
            button(R.drawable.i_add, tr("Einladen", "Invite")) { invite() }
        }
        tracksButton?.visibility = View.GONE
        nextButton?.visibility = View.GONE
        tell(tr("Wird geladen …", "Loading …"))
    }

    private fun button(icon: Int, text: String, run: () -> Unit): ImageButton? {
        val bar = view.findViewById<LinearLayout>(androidx.media3.ui.R.id.exo_basic_controls) ?: return null
        val one = ImageButton(this, null, 0, androidx.media3.ui.R.style.ExoStyledControls_Button_Bottom)
        one.setImageResource(icon)
        one.contentDescription = text
        one.tooltipText(text)
        one.setOnClickListener { run() }
        val size = resources.getDimensionPixelSize(androidx.media3.ui.R.dimen.exo_small_icon_width)
        bar.addView(one, LinearLayout.LayoutParams(size, size))
        return one
    }

    private fun ImageButton.tooltipText(text: String) {
        if (android.os.Build.VERSION.SDK_INT >= 26) tooltipText = text
    }

    /* ---------------------------------------------------------------- Anzeige oben rechts */

    private var loud = false

    /** [always]: auch ohne offene Leiste zeigen, weil gerade nichts läuft oder etwas hakt. */
    private fun tell(text: String, always: Boolean = true) {
        loud = always
        if (status.text.toString() != text) status.text = text
        paint()
    }

    private fun paint() {
        status.visibility = if (status.text.isNotEmpty() && (loud || view.isControllerFullyVisible)) View.VISIBLE else View.GONE
    }

    private fun members() = state?.list("members").orEmpty()
    private fun guests() = members().filter { !it.optBoolean("host") }
    private fun missing() = guests().filter { !it.optBoolean("ready") }.map { it.text("name") }

    private fun mood(member: JSONObject) = when (member.text("state")) {
        "sync" -> tr("Im Gleichtakt", "In sync")
        "loading" -> tr("Lädt …", "Loading …")
        "slow" -> tr("Kommt nicht nach", "Can’t keep up")
        "click" -> tr("Muss noch auf „Mitschauen“ tippen", "Still needs to tap “Watch along”")
        else -> ""
    }

    /* ---------------------------------------------------------------- Neuer Stand vom Server */

    private fun news(now: JSONObject) {
        if (isFinishing) return
        val before = state
        state = now
        val changed = before == null || before.optInt("episode") != now.optInt("episode")
        name.text = now.text("title")
        nextButton?.visibility = if (now.text("next").isEmpty()) View.GONE else View.VISIBLE
        tracksButton?.visibility = if (kinds("text").isNotEmpty() || guest == null && (kinds("audio").size > 1 || kinds("image").isNotEmpty())) View.VISIBLE else View.GONE
        greet(before)
        readChat()
        if (changed) {
            load()
            if (before == null || before.text("title") != now.text("title")) loadText()
        }
        followWish(now.optJSONObject("wish"))
        refresh?.invoke()
        guest?.let { return it.news(now) }
        if (before == null) {
            report(true)
            invite()
        } else if (changed) {
            // Neue Folge oder andere Tonspur: warten, bis alle geladen haben, und dann von selbst starten.
            stopCountdown()
            if (stayPaused && now.optDouble("position") > 0) {
                waiting = null
                report(true)
            } else waitForGuests()
            stayPaused = false
        } else checkGuests()
    }

    private fun greet(before: JSONObject?) {
        if (before == null) return
        val old = before.list("members").map { it.optInt("id") }.toSet()
        val now = members().map { it.optInt("id") }.toSet()
        guests().filter { it.optInt("id") !in old }.forEach { bubble(tr("${it.text("name")} ist da", "${it.text("name")} joined")) }
        before.list("members").filter { !it.optBoolean("host") && it.optInt("id") !in now }.forEach { bubble(tr("${it.text("name")} ist gegangen", "${it.text("name")} left")) }
    }

    private fun load() {
        val now = state ?: return
        failures = 0
        val http = DefaultHttpDataSource.Factory().setDefaultRequestProperties(mapOf("Cookie" to line.cookie)).setConnectTimeoutMs(10_000)
            // Das erste Teilstück nach einem Sprung dauert, weil Jellyfin die Umwandlung dort neu startet.
            .setReadTimeoutMs(90_000)
        val sources = DefaultMediaSourceFactory(EarlyStart.Factory(http)).setLoadErrorHandlingPolicy(DefaultLoadErrorHandlingPolicy(10))
        val item = MediaItem.Builder()
        if (now.optBoolean("converted")) item.setUri(line.address("hls/main.m3u8") + "?folge=${now.optInt("episode")}").setMimeType(MimeTypes.APPLICATION_M3U8)
        else item.setUri(Uri.parse(line.address("video") + "?folge=${now.optInt("episode")}"))
        order(false)
        val start = guest?.begin(now) ?: (now.optDouble("position", 0.0) * 1000).toLong()
        player.trackSelectionParameters = player.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        player.setMediaSource(sources.createMediaSource(item.build()), start)
        player.prepare()
    }

    /* ---------------------------------------------------------------- Gastgeber */

    private fun order(play: Boolean) {
        ordered = play
        player.playWhenReady = play
    }

    private var lastReport = ""
    private var failures = 0

    /** Den tatsächlichen Stand melden. Wer puffert, gilt als angehalten. */
    private fun report(force: Boolean = false, done: (JSONObject?) -> Unit = {}) {
        val now = state ?: return
        val playing = player.isPlaying
        if (waiting == null) when {
            playing -> tell(if (guests().isEmpty()) tr("Läuft", "Playing") else tr("Synchron", "In sync"), false)
            player.playbackState == Player.STATE_ENDED -> tell(tr("Zu Ende", "Finished"))
            player.playbackState == Player.STATE_READY && !player.playWhenReady -> tell(tr("Pausiert", "Paused"))
            else -> tell(tr("Wird geladen …", "Loading …"))
        }
        val position = player.currentPosition / 1000.0
        val key = "$playing|${if (playing) "" else position}"
        if (!force && key == lastReport) return
        lastReport = key
        line.post("state", JSONObject().put("episode", now.optInt("episode")).put("playing", playing).put("position", position).put("at", line.now())) { status, text ->
            if (status != 200) lastReport = ""
            done(runCatching { JSONObject(text) }.getOrNull())
        }
    }

    /** Wartet gerade auf die Gäste: ab welchem Sprung ihre Meldungen zählen und seit wann hier alles bereit ist. */
    private class Waiting(var jump: Int = Int.MAX_VALUE, var since: Long = 0)

    private var waiting: Waiting? = null
    private var stayPaused = false

    /** Anhalten, bis alle Gäste geladen haben, dann läuft es für alle zugleich an. */
    private fun waitForGuests() {
        val own = Waiting()
        waiting = own
        order(false)
        tell(tr("Wird geladen …", "Loading …"))
        report(true) { answer ->
            if (waiting !== own) return@report
            own.jump = answer?.optInt("jump") ?: 0
            checkGuests()
        }
    }

    private fun checkGuests() {
        val own = waiting ?: return
        val now = state ?: return
        if (player.playbackState != Player.STATE_READY) return
        val time = SystemClock.elapsedRealtime()
        if (own.since == 0L) own.since = time
        if (now.optInt("jump") < own.jump) return
        val names = missing()
        if (names.isEmpty() || time - own.since > MAX_WAIT) return goOn()
        val text = tr("Wartet auf ${names.joinToString(", ")} …", "Waiting for ${names.joinToString(", ")} …")
        tell(text)
        if (card.kind != "wait") card.show("wait", "", text, tr("Ohne Warten starten", "Start without waiting") to { goOn() })
    }

    private fun goOn() {
        waiting = null
        stopCountdown()
        if (card.kind == "wait") card.hide()
        order(true)
        report(true)
    }

    private fun stopWaiting() {
        waiting = null
        if (card.kind == "wait") card.hide()
    }

    /** Die Fernbedienung hat Wiedergabe oder Pause gedrückt. */
    private fun pressed(play: Boolean) {
        ordered = play
        if (play) {
            stopCountdown()
            if (waiting != null) goOn() else if (missing().isNotEmpty()) waitForGuests()
        } else stopWaiting()
        report()
    }

    private inner class Events : Player.Listener {
        override fun onPlayWhenReadyChanged(play: Boolean, reason: Int) {
            // Erst nach den übrigen Meldungen des Players handeln.
            main.post { if (!isFinishing && play != ordered && player.playWhenReady == play) pressed(play) }
        }

        override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
            if (reason != Player.DISCONTINUITY_REASON_SEEK) return
            main.post {
                if (isFinishing) return@post
                stopCountdown()
                if (guests().isNotEmpty() && (waiting != null || player.playWhenReady)) waitForGuests() else report()
            }
        }

        override fun onIsPlayingChanged(playing: Boolean) = report()

        override fun onPlaybackStateChanged(now: Int) {
            if (now == Player.STATE_READY) failures = 0
            if (now == Player.STATE_ENDED) offerNext()
            report()
            checkGuests()
        }

        override fun onPlayerError(error: PlaybackException) = broken(error)
    }

    private fun broken(error: PlaybackException) {
        android.util.Log.w("Skyfin", "Raum: ${error.errorCodeName}")
        if (++failures > 5) return over(tr("Das Video lässt sich in diesem Raum nicht abspielen.", "The video cannot be played in this room."))
        main.postDelayed({ if (!isFinishing) player.prepare() }, 3000)
    }

    /** Gast: Die Wiedergabetaste ist nur ein Wunsch, ausführen tut ihn der Gastgeber. */
    private fun ask(play: Boolean) {
        if (state?.optBoolean("guestPause") != true) return toast(tr("In diesem Raum steuert nur der Gastgeber.", "Only the host controls this room."))
        line.post("wish", JSONObject().put("playing", play))
    }

    private var ticks = 0
    private val second = object : Runnable {
        override fun run() {
            main.postDelayed(this, 250)
            cues()
            ticks++
            guest?.let {
                if (player.playbackState == Player.STATE_READY) failures = 0
                if (ticks % 2 == 0) it.beat()
                return
            }
            if (ticks % 2 == 0) checkGuests()
            if (ticks % 20 == 0 && player.isPlaying) report(true)
            // Solange die Leiste offen ist, gehören ihr Platz und Tasten.
            card.alpha = if (view.isControllerFullyVisible) 0f else 1f
            count()
        }
    }

    /** Uhr nachstellen und die Bildschirmzeit des Profils beachten, denn die Weboberfläche schläft hier. */
    private val minute = object : Runnable {
        override fun run() {
            main.postDelayed(this, 60_000)
            line.tune()
            background({ Api.get("Skyfin/profiles/screen").optBoolean("blocked") }) { if (it.getOrDefault(false) && !isFinishing) over(getString(R.string.screen_over)) }
        }
    }

    /** Wünsche der Gäste führt dieser Player aus, damit es nur einen maßgeblichen Stand gibt. */
    private var lastWish = -1

    private fun followWish(wish: JSONObject?) {
        val number = wish?.optInt("number") ?: return
        val first = lastWish < 0
        if (number == lastWish) return
        lastWish = number
        if (first) return
        val play = wish.optBoolean("playing")
        val host = guest == null
        if (host && play && !player.playWhenReady && waiting == null) {
            if (missing().isEmpty()) goOn() else waitForGuests()
        }
        if (host && !play) {
            stopWaiting()
            order(false)
            report()
        }
        val who = wish.text("name")
        bubble(if (play) tr("$who hat weitergeschaut", "$who resumed") else tr("$who hat angehalten", "$who paused"))
    }

    /* Nächste Folge: nach dem Ende von selbst, mit Bedenkzeit. */
    private var leaveAt = 0L

    private fun stopCountdown() {
        leaveAt = 0
        if (card.kind == "next") card.hide()
    }

    private fun offerNext() {
        val title = state?.text("next").orEmpty()
        if (title.isEmpty() || leaveAt > 0) return
        leaveAt = SystemClock.elapsedRealtime() + 10_000
        card.show("next", "", title, tr("Jetzt abspielen", "Play now") to { playNext() }, tr("Nicht weiterschauen", "Stop here") to { stopCountdown() })
    }

    private fun count() {
        if (leaveAt == 0L) return
        val left = (leaveAt - SystemClock.elapsedRealtime()) / 1000
        if (left < 0) playNext() else card.say(tr("Nächste Folge in ${left + 1} Sekunden", "Next episode in ${left + 1} seconds"))
    }

    private fun playNext() {
        val now = state ?: return
        if (now.text("next").isEmpty()) return
        stopCountdown()
        stopWaiting()
        order(false)
        tell(tr("Nächste Folge wird vorbereitet …", "Preparing the next episode …"))
        line.post("next", JSONObject().put("episode", now.optInt("episode"))) { status, _ ->
            if (status != 204) tell(tr("Die nächste Folge ließ sich nicht öffnen.", "The next episode could not be opened."))
        }
    }

    /* ---------------------------------------------------------------- Tonspur und Untertitel */

    private fun kinds(kind: String) = state?.list("tracks").orEmpty().filter { it.text("kind") == kind }
    private var texts: Cues? = null
    private var textRun = 0

    /** Gewählte Untertitel gelten auch in der nächsten Folge und im nächsten Raum. */
    private fun currentText(): JSONObject? {
        val wanted = runCatching { JSONObject(store().getString("raum-untertitel", "")!!) }.getOrNull() ?: return null
        val all = kinds("text")
        return all.firstOrNull { it.text("label") == wanted.text("label") && it.text("language") == wanted.text("language") }
            ?: all.firstOrNull { it.text("language").isNotEmpty() && it.text("language") == wanted.text("language") }
    }

    private fun loadText() {
        val run = ++textRun
        texts = null
        cues()
        val wanted = currentText() ?: return
        fun ask() {
            line.get("subtitles/${wanted.optInt("index")}.vtt") { status, text ->
                if (run != textRun) return@get
                if (status == 202) return@get ask()
                val found = if (status == 200) runCatching { Cues(text) }.getOrNull() else null
                if (found == null) toast(tr("Diese Untertitel ließen sich nicht laden.", "These subtitles could not be loaded.")) else texts = found
            }
        }
        ask()
    }

    private var shownCue = ""

    private fun cues() {
        val text = texts?.at(player.currentPosition).orEmpty()
        (cues.layoutParams as FrameLayout.LayoutParams).let { place ->
            val bottom = if (view.isControllerFullyVisible) 120.dp else 40.dp
            if (place.bottomMargin != bottom) {
                place.bottomMargin = bottom
                cues.layoutParams = place
            }
        }
        if (text == shownCue) return
        shownCue = text
        @Suppress("DEPRECATION")
        cues.text = if (text.isEmpty()) "" else Html.fromHtml(text.replace("\n", "<br>"))
    }

    private fun tracks() {
        val now = state ?: return
        val (audio, text, image) = listOf(kinds("audio"), kinds("text"), kinds("image"))
        val off = tr("Aus", "Off")
        val menu = ArrayList<Pair<String, () -> Unit>>()
        if (guest == null && audio.size > 1) menu.add(tr("Tonspur (für alle)", "Audio (for everyone)") to {
            pick(tr("Tonspur (für alle)", "Audio (for everyone)"), audio.map { it.text("label") }, audio.indexOfFirst { it.optInt("index") == now.optInt("audio", -1) }) { change(audio[it].optInt("index"), burned()) }
        })
        if (text.isNotEmpty()) menu.add(tr("Untertitel (nur für dich)", "Subtitles (only for you)") to {
            val mine = currentText()
            pick(tr("Untertitel (nur für dich)", "Subtitles (only for you)"), listOf(off) + text.map { it.text("label") }, text.indexOfFirst { it.optInt("index") == mine?.optInt("index") } + 1) { at ->
                val track = text.getOrNull(at - 1)
                store().edit().putString("raum-untertitel", track?.let { JSONObject().put("label", it.text("label")).put("language", it.text("language")).toString() }).apply()
                if (track != null) toast(tr("Untertitel werden geladen. Bei großen Dateien kann das beim ersten Mal einige Minuten dauern.", "Loading subtitles. For large files this can take a few minutes the first time."))
                loadText()
            }
        })
        if (guest == null && image.isNotEmpty()) menu.add(tr("Untertitel fest im Bild (für alle)", "Subtitles burned in (for everyone)") to {
            pick(tr("Untertitel fest im Bild (für alle)", "Subtitles burned in (for everyone)"), listOf(off) + image.map { it.text("label") }, image.indexOfFirst { it.optInt("index") == burned() } + 1) { at ->
                change(if (now.isNull("audio")) null else now.optInt("audio"), image.getOrNull(at - 1)?.optInt("index"))
            }
        })
        if (menu.size == 1) menu[0].second()
        else AlertDialog.Builder(this).setTitle(tr("Ton und Untertitel", "Audio and subtitles")).setItems(menu.map { it.first }.toTypedArray()) { _, at -> menu[at].second() }.show()
    }

    private fun burned() = state?.let { if (it.isNull("burned")) null else it.optInt("burned") }

    private fun pick(title: String, names: List<String>, at: Int, done: (Int) -> Unit) {
        AlertDialog.Builder(this).setTitle(title).setSingleChoiceItems(names.toTypedArray(), at) { dialog, chosen ->
            dialog.dismiss()
            if (chosen != at) done(chosen)
        }.show()
    }

    /** Alle teilen sich eine Umwandlung, deshalb gilt das für den ganzen Raum. */
    private fun change(audio: Int?, burned: Int?) {
        val now = state ?: return
        stayPaused = !player.playWhenReady && waiting == null
        tell(tr("Wird für alle umgestellt …", "Switching for everyone …"))
        line.post("tracks", JSONObject().put("episode", now.optInt("episode")).put("audio", audio ?: JSONObject.NULL).put("burned", burned ?: JSONObject.NULL)) { status, _ ->
            if (status == 204) return@post
            stayPaused = false
            toast(tr("Das hat nicht geklappt. Bitte versuche es noch einmal.", "That didn’t work. Please try again."))
            report(true)
        }
    }

    /* ---------------------------------------------------------------- Chat */

    private class Message(val name: String, val text: String)

    private val messages = ArrayList<Message>()
    private var read = 0
    private var fetching = false

    private fun readChat() {
        if (fetching || (state?.optInt("chat") ?: 0) <= read) return
        fetching = true
        line.get("chat?after=$read") { status, text ->
            fetching = false
            val all = if (status == 200) runCatching { JSONArray(text).objects() }.getOrDefault(emptyList()) else emptyList()
            all.forEach { one ->
                read = maxOf(read, one.optInt("number"))
                val who = if (one.optBoolean("host")) (if (guest == null) tr("Du", "You") else tr("Gastgeber", "Host")) else one.text("name")
                val said = one.text("text")
                if (said in REACTIONS) return@forEach react(who, said)
                messages.add(Message(who, said))
                if (messages.size > 100) messages.removeAt(0)
                if (guest != null || !one.optBoolean("host")) bubble(said, who)
            }
            if (all.isNotEmpty()) {
                refresh?.invoke()
                readChat()
            }
        }
    }

    /** Nachrichten und Hinweise stehen kurz links oben im Bild. */
    private fun bubble(text: String, who: String = "") {
        while (bubbles.childCount > 3) bubbles.removeViewAt(0)
        val one = label(this, 15f, Color.WHITE, lines = 3)
        one.text = if (who.isEmpty()) text else android.text.SpannableString("$who:  $text").apply { setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 0, who.length + 1, 0) }
        one.background = box(0xCC1B1626.toInt(), 10f.dp)
        one.setPadding(13.dp, 9.dp, 13.dp, 9.dp)
        bubbles.put(one, top = 8.dp)
        one.animate().alpha(0f).setStartDelay(7000).setDuration(500).withEndAction { bubbles.removeView(one) }.start()
    }

    /** Ein einzelnes Symbol steigt im Bild auf, statt den Chat zu füllen. */
    private fun react(who: String, emoji: String) {
        if (sky.childCount > 12 || sky.width == 0) return
        val one = column(this).apply { gravity = Gravity.CENTER_HORIZONTAL }
        one.put(TextView(this).apply { text = emoji; textSize = 34f; setTextColor(Color.WHITE) })
        one.put(label(this, 12f, Color.WHITE, true).apply { text = who; setShadowLayer(6f, 0f, 1f, Color.BLACK) })
        sky.put(one, WRAP, WRAP, Gravity.BOTTOM or Gravity.START, left = (sky.width * (0.55 + Math.random() * 0.33)).toInt(), bottom = 110.dp)
        one.animate().translationY(-sky.height * 0.5f).alpha(0f).setDuration(3200).withEndAction { sky.removeView(one) }.start()
    }

    private fun say(text: String) {
        if (text.isBlank()) return
        line.post("chat", JSONObject().put("text", text.trim().take(300))) { status, _ ->
            if (status == 429) toast(tr("Etwas langsamer, bitte.", "A little slower, please."))
            else if (status != 204) toast(tr("Das hat nicht geklappt. Bitte versuche es noch einmal.", "That didn’t work. Please try again."))
        }
    }

    /* ---------------------------------------------------------------- Fenster: Einladung, Chat, Gäste */

    /** Bringt das offene Fenster auf den neuesten Stand. */
    private var refresh: (() -> Unit)? = null
    private var open: Dialog? = null

    private fun window(content: View, width: Int, height: Int, place: Int, dim: Boolean, now: () -> Unit) {
        open?.dismiss()
        val box = Dialog(this, android.R.style.Theme_Translucent_NoTitleBar)
        box.setContentView(content)
        box.window?.let {
            it.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            it.setLayout(width, height)
            it.setGravity(place)
            if (dim) {
                it.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
                it.setDimAmount(0.6f)
            }
        }
        refresh = now
        open = box
        box.setOnDismissListener {
            if (open !== box) return@setOnDismissListener
            open = null
            refresh = null
        }
        view.hideController()
        now()
        box.show()
    }

    private fun ask(title: String, now: String, kind: Int, done: (String) -> Unit) {
        val field = android.widget.EditText(this).apply { setText(now); setSingleLine(); inputType = kind; setSelection(text.length); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_DONE }
        val frame = FrameLayout(this).apply { put(field, MATCH, WRAP, left = 22.dp, top = 8.dp, right = 22.dp) }
        val box = AlertDialog.Builder(this).setTitle(title).setView(frame).setPositiveButton(android.R.string.ok) { _, _ -> done(field.text.toString()) }.setNegativeButton(tr("Abbrechen", "Cancel"), null).create()
        field.setOnEditorActionListener { _, _, _ -> box.dismiss(); done(field.text.toString()); true }
        box.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        box.show()
        field.requestFocus()
    }

    /** Unter welcher Adresse Freunde den Server erreichen. Im Heimnetz kennt die App meist nur die innere. */
    private fun outside() = store().getString("raum-adresse-${key(Api.server)}", null) ?: Api.server

    private fun homeOnly(address: String): Boolean {
        val host = runCatching { URI(address).host }.getOrNull().orEmpty()
        return Regex("^(10\\.|127\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|169\\.254\\.).*").matches(host) || '.' !in host || host.endsWith(".local") || host.endsWith(".fritz.box")
    }

    private fun invite() {
        val code = ImageView(this)
        val pin = label(this, 34f, Color.WHITE, true)
        val link = label(this, 13f, look.soft, lines = 3)
        val hint = label(this, 14f, look.text, lines = 4).apply { setLineSpacing(3f.dp, 1f) }
        val here = label(this, 14f, look.bright, true, 3)
        val frame = row(this)
        frame.background = box(look.surface, 18f.dp, fade(look.text, 0.14f))
        frame.setPadding(30.dp, 28.dp, 34.dp, 28.dp)
        code.background = box(Color.WHITE, 12f.dp)
        code.setPadding(8.dp, 8.dp, 8.dp, 8.dp)
        frame.put(code, 220.dp, 220.dp)
        val side = frame.put(column(this), 440.dp, start = 32.dp)
        side.put(label(this, 24f, look.text, true).apply { text = tr("Gemeinsam schauen", "Watch together") })
        side.put(hint, MATCH, top = 8.dp)
        side.put(label(this, 13f, look.soft).apply { text = "PIN" }, top = 14.dp)
        side.put(pin, top = 2.dp)
        side.put(link, MATCH, top = 8.dp)
        side.put(here, MATCH, top = 12.dp)
        val foot = side.put(row(this), top = 16.dp)
        val go = Pill(this, R.drawable.i_play, tr("Zum Film", "To the movie"), true) { open?.dismiss(); view.showController() }
        foot.addView(go)
        foot.addView(Pill(this, R.drawable.i_edit, tr("Adresse ändern", "Change address")) { address() })
        var drawn = ""
        window(frame, WRAP, WRAP, Gravity.CENTER, true) {
            val server = outside()
            val full = "$server/Skyfin/rooms/$id"
            if (full != drawn) {
                drawn = full
                draw(code, full)
                link.text = full.substringAfter("://")
                hint.text = if (homeOnly(server)) tr("Mit dem Handy scannen und die PIN eingeben. Diese Adresse klappt nur in deinem WLAN. Für Freunde außerhalb trage unter „Adresse ändern“ die Internet-Adresse deines Servers ein.", "Scan with a phone and enter the PIN. This address only works on your Wi-Fi. For friends elsewhere, enter your server’s internet address under “Change address”.")
                else tr("Mit dem Handy scannen und danach die PIN eingeben.", "Scan with a phone, then enter the PIN.")
            }
            pin.text = state?.text("pin").orEmpty().chunked(3).joinToString(" ")
            here.text = if (guests().isEmpty()) tr("Noch niemand da", "Nobody here yet") else tr("Dabei: ", "Here: ") + guests().joinToString(", ") { it.text("name") }
        }
        go.requestFocus()
    }

    private fun address() = ask(tr("Internet-Adresse deines Servers", "Your server’s internet address"), if (homeOnly(outside())) "https://" else outside(), android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI) { typed ->
        val place = "raum-adresse-${key(Api.server)}"
        if (typed.isBlank() || typed.trim() == "https://") {
            store().edit().remove(place).apply()
            refresh?.invoke()
            return@ask
        }
        fun keep(address: String) {
            store().edit().putString(place, address.trimEnd('/')).apply()
            refresh?.invoke()
        }
        toast(tr("Adresse wird geprüft …", "Checking the address …"))
        background({ Server.find(typed) }) { answer ->
            if (isFinishing) return@background
            val found = answer.getOrNull()
            if (found != null) {
                keep(found)
                return@background toast(tr("Gespeichert.", "Saved."))
            }
            // Manche Router lassen die eigene Internet-Adresse von innen nicht zu.
            val guess = Server.guesses(typed).firstOrNull() ?: return@background
            AlertDialog.Builder(this).setTitle(tr("Unter dieser Adresse antwortet von hier aus kein Jellyfin. Trotzdem verwenden?", "No Jellyfin server answers at this address from here. Use it anyway?"))
                .setPositiveButton(tr("Verwenden", "Use it")) { _, _ -> keep(guess) }.setNegativeButton(tr("Abbrechen", "Cancel"), null).show()
        }
    }

    private fun draw(code: ImageView, text: String) {
        val dots = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 1))
        val bitmap = Bitmap.createBitmap(dots.width, dots.height, Bitmap.Config.ARGB_8888)
        for (y in 0 until dots.height) for (x in 0 until dots.width) bitmap.setPixel(x, y, if (dots.get(x, y)) Color.BLACK else Color.WHITE)
        code.setImageDrawable(BitmapDrawable(resources, bitmap).apply { isFilterBitmap = false })
    }

    private fun chat() {
        val frame = column(this)
        frame.background = ColorDrawable(0xF21B1626.toInt())
        frame.setPadding(24.dp, 26.dp, 24.dp, 24.dp)
        frame.put(label(this, 20f, look.text, true).apply { text = tr("Filmchat", "Movie chat") })
        val here = frame.put(label(this, 13f, look.soft, lines = 2), MATCH, top = 5.dp)
        val list = column(this).apply { gravity = Gravity.BOTTOM }
        frame.addView(list, LinearLayout.LayoutParams(MATCH, 0, 1f).apply { topMargin = 12.dp })
        REACTIONS.chunked(5).forEach { part ->
            val bar = frame.put(row(this), MATCH, top = 8.dp)
            part.forEach { emoji -> bar.addView(Pill(this, 0, emoji) { say(emoji) }.apply { setPadding(0, 0, 0, 0) }, LinearLayout.LayoutParams(0, 38.dp, 1f).apply { marginEnd = 6.dp }) }
        }
        val write = frame.put(Pill(this, R.drawable.i_edit, tr("Nachricht schreiben", "Write a message"), true) { ask(tr("Nachricht", "Message"), "", android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, ::say) }, MATCH, 40.dp, top = 12.dp)
        window(frame, 340.dp, MATCH, Gravity.END, false) {
            here.text = if (guests().isEmpty()) tr("Noch niemand da", "Nobody here yet") else guests().joinToString(", ") { it.text("name") }
            list.removeAllViews()
            if (messages.isEmpty()) list.put(label(this, 14f, look.soft).apply { text = tr("Noch keine Nachrichten", "No messages yet") })
            messages.takeLast(9).forEach { one ->
                list.put(label(this, 12f, look.bright, true).apply { text = one.name }, top = 9.dp)
                list.put(label(this, 14.5f, look.text, lines = 4).apply { text = one.text }, MATCH, top = 2.dp)
            }
        }
        write.requestFocus()
    }

    private fun people() {
        val now = state ?: return
        if (guest != null) {
            val all = members().map { if (it.optBoolean("host")) tr("Gastgeber", "Host") else listOf(it.text("name"), mood(it)).filter(String::isNotEmpty).joinToString("  ·  ") }
            AlertDialog.Builder(this).setTitle(tr("Im Raum", "In the room")).setMessage(all.joinToString("\n"))
                .setPositiveButton(tr("Schließen", "Close"), null).setNegativeButton(tr("Raum verlassen", "Leave the room")) { _, _ -> finish() }
                .show().getButton(AlertDialog.BUTTON_POSITIVE).requestFocus()
            return
        }
        val menu = ArrayList<Pair<String, () -> Unit>>()
        guests().forEach { one ->
            val who = one.text("name")
            menu.add(listOf(who, mood(one)).filter(String::isNotEmpty).joinToString("  ·  ") to { guest(one.optInt("id"), who, one.text("details")) })
        }
        menu.add(tr("Freunde einladen", "Invite friends") to { invite() })
        val allowed = now.optBoolean("guestPause")
        menu.add(tr("Gäste dürfen anhalten: ", "Guests may pause: ") + (if (allowed) tr("Ja", "Yes") else tr("Nein", "No")) to { line.post("settings", JSONObject().put("guestPause", !allowed)) { status, _ -> if (status == 204) toast(if (allowed) tr("Nur noch du kannst anhalten.", "Only you can pause now.") else tr("Gäste können jetzt anhalten.", "Guests can pause now.")) } })
        menu.add(tr("Raum beenden", "Close the room") to { leave() })
        AlertDialog.Builder(this).setTitle(if (guests().isEmpty()) tr("Im Raum: noch niemand", "In the room: nobody yet") else tr("Im Raum", "In the room")).setItems(menu.map { it.first }.toTypedArray()) { _, at -> menu[at].second() }.show()
    }

    private fun guest(number: Int, who: String, details: String) {
        AlertDialog.Builder(this).setTitle(who).setMessage(details.ifEmpty { tr("Noch keine Messwerte", "No readings yet") })
            .setPositiveButton(tr("Schließen", "Close"), null)
            .setNegativeButton(tr("Entfernen", "Remove")) { _, _ ->
                AlertDialog.Builder(this).setTitle(tr("$who wirklich aus dem Raum entfernen?", "Really remove $who from the room?")).setPositiveButton(tr("Entfernen", "Remove")) { _, _ ->
                    line.post("kick", JSONObject().put("id", number)) { status, _ ->
                        toast(if (status == 200) tr("$who ist draußen. Die PIN hat sich geändert.", "$who has been removed. The PIN has changed.") else tr("Das hat nicht geklappt. Bitte versuche es noch einmal.", "That didn’t work. Please try again."))
                    }
                }.setNegativeButton(tr("Abbrechen", "Cancel"), null).show().getButton(AlertDialog.BUTTON_NEGATIVE).requestFocus()
            }.show().getButton(AlertDialog.BUTTON_POSITIVE).requestFocus()
    }

    private fun leave() {
        if (guest != null || guests().isEmpty()) return finish()
        AlertDialog.Builder(this).setTitle(tr("Den Raum für alle beenden?", "Close the room for everyone?"))
            .setPositiveButton(tr("Raum beenden", "Close the room")) { _, _ -> finish() }.setNegativeButton(tr("Weiterschauen", "Keep watching"), null)
            .show().getButton(AlertDialog.BUTTON_NEGATIVE).requestFocus()
    }

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    private fun over(text: String) {
        if (isFinishing) return
        toast(text)
        finish()
    }

    /* ---------------------------------------------------------------- Bedienung */

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (!::player.isInitialized) return super.dispatchKeyEvent(event)
        if (card.key(event, !view.isControllerFullyVisible)) return true
        // Links und rechts spulen sofort, wie im normalen Player.
        val aside = event.keyCode == KeyEvent.KEYCODE_DPAD_LEFT || event.keyCode == KeyEvent.KEYCODE_DPAD_RIGHT
        if (aside && event.action == KeyEvent.ACTION_DOWN && !view.isControllerFullyVisible) {
            view.showController()
            if (guest != null) return true // spulen kann nur der Gastgeber
            view.findViewById<View>(androidx.media3.ui.R.id.exo_progress)?.requestFocus()
            if (event.keyCode == KeyEvent.KEYCODE_DPAD_LEFT) player.seekBack() else player.seekForward()
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!::player.isInitialized) return finish()
        if (card.kind == "next" && !view.isControllerFullyVisible) return stopCountdown()
        if (view.isControllerFullyVisible && player.isPlaying) view.hideController() else leave()
    }

    /** Home-Taste oder Standby: für alle anhalten. Der Raum bleibt offen, bis man zurückkommt oder die App beendet. */
    override fun onStop() {
        super.onStop()
        if (!::player.isInitialized || isFinishing) return
        guest?.let { return it.rest(true) }
        stopCountdown()
        stopWaiting()
        order(false)
        report(true)
    }

    override fun onStart() {
        super.onStart()
        guest?.rest(false)
    }

    override fun onDestroy() {
        main.removeCallbacks(second)
        main.removeCallbacks(minute)
        open?.dismiss()
        if (::line.isInitialized) line.close()
        if (::player.isInitialized) player.release()
        super.onDestroy()
    }
}
