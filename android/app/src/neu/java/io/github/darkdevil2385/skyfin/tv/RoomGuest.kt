package io.github.darkdevil2385.skyfin.tv

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.source.LoadEventInfo
import androidx.media3.exoplayer.source.MediaLoadData
import org.json.JSONObject
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign

/**
 * Gast in einem Raum: hält den Player auf der Stelle des Gastgebers. Dieselben Regeln wie „follow“ in room.js:
 * kleine Abweichungen unmerklich über das Tempo, große durch einen Sprung; fehlt der Vorrat, wartet er ein Stück voraus.
 */
@OptIn(UnstableApi::class)
class RoomGuest(
    private val player: ExoPlayer,
    private val line: RoomLine,
    private val tell: (String, Boolean) -> Unit,
    private val wish: (Boolean) -> Unit,
    broken: (PlaybackException) -> Unit,
) {
    /** Das sieht die Bedienleiste: Spulen gibt es nicht, und die Wiedergabetaste fragt nur beim Gastgeber an. */
    val remote: Player = object : ForwardingPlayer(player) {
        private val barred = intArrayOf(
            Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM, Player.COMMAND_SEEK_BACK, Player.COMMAND_SEEK_FORWARD, Player.COMMAND_SEEK_TO_DEFAULT_POSITION, Player.COMMAND_SEEK_TO_MEDIA_ITEM,
            Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM, Player.COMMAND_SET_SPEED_AND_PITCH,
        )

        override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands().buildUpon().removeAll(*barred).build()
        override fun isCommandAvailable(command: Int) = command !in barred && super.isCommandAvailable(command)
        override fun play() = setPlayWhenReady(true)
        override fun pause() = setPlayWhenReady(false)
        override fun setPlayWhenReady(play: Boolean) = wish(state?.optBoolean("playing") != true)
        override fun seekTo(position: Long) = Unit
        override fun seekTo(index: Int, position: Long) = Unit
        override fun seekToDefaultPosition() = Unit
        override fun seekBack() = Unit
        override fun seekForward() = Unit
    }

    private var state: JSONObject? = null
    private var resting = false

    /** Ladezeit und Länge der letzten Teilstücke in Sekunden. */
    private val recent = ArrayDeque<Pair<Double, Double>>()
    private val converted get() = state?.optBoolean("converted") == true
    private val length get() = if (player.duration == C.TIME_UNSET) Double.MAX_VALUE else player.duration / 1000.0
    private val here get() = player.currentPosition / 1000.0
    private val wake = Runnable { follow() }

    /** Die Stelle, an der gewartet wird, und wie weit sie voraus lag. */
    private var meeting: Double? = null
    private var lead = 0.0
    private var seeking = false

    /** Gerade erst losgelaufen. */
    private var fresh = false

    /** Die letzten Abweichungen; einzelne Ausreißer zählen nicht. */
    private var drifts = emptyList<Double>()
    private var chasing = false
    private var chasedAt = 0.0
    private var tolerance = 0.2
    private var slow = false
    private var dropped = 0
    private var jumps = 0
    private var tempos = 0
    private var stalls = 0

    init {
        player.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(now: Int) {
                if (now == Player.STATE_READY || now == Player.STATE_ENDED) seeking = false
                if (now == Player.STATE_BUFFERING && !seeking && player.playWhenReady) stalls++
                main.post { follow() }
            }

            override fun onPlayerError(error: PlaybackException) = broken(error)
        })
        player.addAnalyticsListener(object : AnalyticsListener {
            override fun onLoadCompleted(time: AnalyticsListener.EventTime, load: LoadEventInfo, data: MediaLoadData) {
                val long = (data.mediaEndTimeMs - data.mediaStartTimeMs) / 1000.0
                if (!converted || data.dataType != C.DATA_TYPE_MEDIA || data.mediaStartTimeMs == C.TIME_UNSET || long <= 0) return
                recent.addLast(load.loadDurationMs / 1000.0 to long)
                if (recent.size > 5) recent.removeFirst()
                // Kommt der Nachschub dauerhaft langsamer, als der Film läuft, hilft kein Vorrat.
                slow = recent.size >= 3 && recent.sumOf { it.first } >= recent.sumOf { it.second } * 1.1
            }

            override fun onDroppedVideoFrames(time: AnalyticsListener.EventTime, count: Int, span: Long) {
                dropped += count
            }
        })
    }

    private fun clock() = System.nanoTime() / 1e9

    private fun passed(now: JSONObject) = if (now.optBoolean("playing")) max(0.0, (line.now() - now.optDouble("reportedAt", 0.0)) / 1000) else 0.0

    private fun hostPosition() = state?.let { min(it.optDouble("position", 0.0) + passed(it), length) } ?: 0.0

    /** So viele Sekunden müssen geladen sein, bevor es losgeht: genug, bis das nächste Teilstück da ist. */
    private fun enough() = if (!converted) 3.0 else if (recent.isEmpty()) 8.0 else (recent.maxOf { it.first } * 1.6).coerceIn(3.0, 14.0)

    /** So lange dauert es voraussichtlich, den Vorrat an einer neuen Stelle zu laden. */
    private fun plan() = if (recent.isEmpty()) (if (converted) 14.0 else 4.0) else ((ceil(enough() / 6) + 1) * recent.map { it.first }.average() + 1).coerceIn(4.0, 40.0)

    /** Wie viele Sekunden ab dieser Stelle geladen sind. */
    private fun loadedFrom(position: Double): Double {
        val end = player.bufferedPosition / 1000.0
        return if (position < here - 0.1 || end <= position) 0.0 else if (end >= length - 1) Double.MAX_VALUE else end - position
    }

    /** Vor dem Laden einer Folge oder anderer Spuren. Liefert, wo es beginnt: Läuft der Film schon, gleich ein Stück voraus. */
    fun begin(now: JSONObject): Long {
        state = now
        drifts = emptyList()
        chasing = false
        fresh = false
        seeking = true
        slow = false
        recent.clear()
        lastReady = ""
        player.setPlaybackSpeed(1f)
        val position = now.optDouble("position", 0.0) + passed(now)
        lead = plan()
        meeting = if (now.optBoolean("playing")) position + lead else null
        return ((meeting ?: position) * 1000).toLong()
    }

    fun news(now: JSONObject) {
        state = now
        follow()
    }

    /** Alle halbe Sekunde. */
    fun beat() {
        follow()
        tellReady()
        tellStatus()
    }

    /** Home-Taste oder Standby: nur hier anhalten, die anderen schauen weiter. */
    fun rest(now: Boolean) {
        resting = now
        if (now) {
            main.removeCallbacks(wake)
            player.playWhenReady = false
        } else follow()
    }

    private fun jump(to: Double) {
        seeking = true
        jumps++
        player.seekTo((to * 1000).toLong())
    }

    /** Tempo nur bei Bedarf anfassen: Jede Änderung kann hörbar sein. */
    private fun tempo(rate: Float) {
        if (abs(player.playbackParameters.speed - rate) < 0.005f) return
        player.setPlaybackSpeed(rate)
        tempos++
    }

    private fun start() {
        fresh = true
        chasedAt = 0.0 // Neu angelaufen: Die Abweichung kommt vom Start, nicht von misslungenem Nachregeln.
        player.playWhenReady = true
    }

    private fun meetAhead(least: Double = 0.0) {
        lead = min(40.0, max(least, plan()))
        val place = min(hostPosition() + lead, length - 0.5)
        meeting = place
        player.playWhenReady = false
        player.setPlaybackSpeed(1f)
        jump(place)
    }

    private fun loading() = tell(tr("Wird geladen …", "Loading …"), true)
    private fun tooSlow() = tr("Der Nachschub kommt zu langsam", "The stream is too slow")

    private fun follow() {
        val now = state ?: return
        if (resting || player.playbackState == Player.STATE_IDLE || player.duration == C.TIME_UNSET) return
        val target = hostPosition()
        val drift = target - here
        main.removeCallbacks(wake)

        if (!now.optBoolean("playing") || target >= length) {
            meeting = null
            player.setPlaybackSpeed(1f)
            player.playWhenReady = false
            if (abs(drift) > 0.1 && player.playbackState == Player.STATE_READY) jump(target)
            return if (player.playbackState == Player.STATE_BUFFERING) loading() else tell(tr("Pausiert", "Paused"), true)
        }

        meeting?.let { place ->
            val left = place - target
            when {
                // Schneller geladen als gedacht: gleich einsteigen.
                loadedFrom(target) >= enough() -> {
                    meeting = null
                    jump(target)
                    start()
                }
                left > lead + 2 -> meetAhead() // der Gastgeber ist zurückgesprungen
                left > 0.02 -> if (left < 0.6) main.postDelayed(wake, (left * 1000).toLong())
                left > -2 && loadedFrom(place) >= enough() -> {
                    meeting = null
                    start()
                }
                else -> meetAhead(lead * 1.6)
            }
            if (meeting != null) tell(if (slow) tooSlow() else tr("Lädt vor, gleich geht es weiter …", "Loading ahead, about to continue …"), true)
            return
        }

        if (seeking && abs(drift) < 10) return
        drifts = if (fresh || !player.playWhenReady) emptyList() else drifts.takeLast(6) + drift
        if (abs(drift) > 2) {
            drifts = emptyList()
            chasing = false
            if (loadedFrom(target) < enough()) return meetAhead()
            jump(target)
            tempo(1f)
        } else if (fresh && player.isPlaying) {
            // Jeder Player läuft verschieden schnell an. Einmal gleich richtigstellen, danach stört kein Sprung mehr.
            fresh = false
            if (abs(drift) > 0.1 && loadedFrom(target) >= 1) jump(target)
        } else if (drifts.size >= 5) {
            val middle = drifts.sorted()[drifts.size / 2]
            if (!chasing && abs(middle) > tolerance && tolerance < 1.5 && chasedAt > 0 && clock() - chasedAt < 60) {
                // Kaum ausgeglichen, schon wieder daneben: Hier bringt das Nachregeln nichts, also in Ruhe lassen.
                tolerance = min(1.5, tolerance * 2)
            } else if (!chasing && abs(middle) > tolerance) {
                chasing = true
                tempo(if (middle > 0) (if (middle > 0.8) 1.1f else 1.05f) else if (middle < -0.8) 0.9f else 0.95f)
            } else if (chasing && middle * sign(player.playbackParameters.speed - 1.0) < 0.1) {
                // Etwas früher aufhören: Der mittlere Wert hinkt der Wirklichkeit gut eine Sekunde hinterher.
                chasing = false
                chasedAt = clock()
                tempo(1f)
            }
        }
        if (!player.playWhenReady) start()
        if (slow) tell(tooSlow(), true) else if (player.playbackState != Player.STATE_READY) loading() else tell(tr("Synchron", "In sync"), false)
    }

    private var lastReady = ""

    /** Melden, ob an der aktuellen Stelle genug geladen ist. Der Gastgeber wartet beim Start und nach einem Sprung darauf. */
    private fun tellReady() {
        val now = state ?: return
        if (player.duration == C.TIME_UNSET) return
        val ready = !resting && loadedFrom(hostPosition()) >= enough()
        val key = "${now.optInt("jump")}|$ready"
        if (key == lastReady) return
        lastReady = key
        line.post("ready", JSONObject().put("ready", ready).put("jump", now.optInt("jump"))) { status, _ -> if (status != 204) lastReady = "" }
    }

    private var told = ""
    private var toldAt = 0.0

    /** Dem Raum sagen, wie es läuft: sofort, wenn sich etwas ändert, sonst alle zehn Sekunden neue Messwerte. */
    private fun tellStatus() {
        val mood = if (slow) "slow" else if (meeting != null || resting || player.playbackState == Player.STATE_BUFFERING) "loading" else "sync"
        if (mood == told && clock() - toldAt < 10) return
        told = mood
        toldAt = clock()
        line.post("status", JSONObject().put("state", mood).put("details", measure()))
    }

    private fun measure(): String {
        fun number(value: Double, digits: Int) = String.format(Locale.ROOT, "%.${digits}f", value)
        return listOf(
            tr("Bild: ", "Picture: ") + "${player.videoSize.width} × ${player.videoSize.height}",
            tr("Ausgelassene Bilder: ", "Dropped frames: ") + dropped,
            tr("Vorrat: ", "Buffer: ") + "${min(player.totalBufferedDuration / 1000, 999)} s",
            tr("Längste Ladezeit: ", "Longest load: ") + number(recent.maxOfOrNull { it.first } ?: 0.0, 1) + " s",
            tr("Abstand zum Gastgeber: ", "Distance to host: ") + number(here - hostPosition(), 2) + " s",
            tr("Erlaubter Abstand: ", "Allowed distance: ") + number(tolerance, 1) + " s",
            tr("Laufzeit zum Server: ", "Round trip to server: ") + "${min(line.best, 99_999.0).toInt()} ms",
            tr("Tempoänderungen: ", "Speed changes: ") + tempos,
            tr("Sprünge: ", "Jumps: ") + jumps,
            tr("Stockungen: ", "Stalls: ") + stalls,
        ).joinToString("\n")
    }
}
