package io.github.darkdevil2385.skyfin

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.widget.ImageButton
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
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.DefaultTimeBar
import androidx.media3.ui.PlayerView
import androidx.media3.ui.SubtitleView
import androidx.media3.ui.TimeBar
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

/** Spielt ab, was Skyfin übergibt, und meldet dem Server den Stand wie jede andere Jellyfin-App. */
@OptIn(UnstableApi::class)
class PlayerActivity : Activity() {
    companion object {
        const val REQUEST = "request"
        const val SERVER = "server"
        private const val TICKS = 10_000L
        private const val ASK = 60_000L
        private const val BEST = 200_000_000

        /** Gewählte Bildqualität (Bit je Sekunde); gilt, bis die App geschlossen wird. */
        private var limit = BEST
        private val QUALITIES = listOf(0 to BEST, 1080 to 20_000_000, 1080 to 12_000_000, 1080 to 8_000_000, 720 to 4_000_000, 480 to 1_500_000)
    }

    private val main = Handler(Looper.getMainLooper())
    private lateinit var view: PlayerView
    private lateinit var name: TextView
    private lateinit var player: ExoPlayer

    private var server = ""
    private var auth = ""
    private var userId = ""
    private var ids = listOf<String>()
    private var at = 0

    /** Wunschsprache des Kontos. Leer, wenn die Oberfläche die Tonspur schon ausgesucht hat. */
    private var language = ""

    private var source = JSONObject()
    private var playSession = ""
    private var method = "DirectPlay"
    private var wantedAudio: Int? = null
    private var wantedSubtitle: Int? = null
    private var tracksChosen = false
    private var converting = false
    private var running = false

    private lateinit var card: PlayerCard
    private var english = false

    /** Fernsehkanal: wird immer vom Server geliefert, hat kein Ende und nichts zu überspringen. */
    private var live = false

    /** Nächste Folge von selbst starten; aus, wenn das Konto es so eingestellt hat. */
    private var autoNext = true
    private var infos = mapOf<String, JSONObject>()
    private var segments = listOf<JSONObject>()

    /** Für diesen Titel schon weggedrückt. */
    private val done = HashSet<String>()

    /** Einschlaf-Timer: Zeitpunkt, zu dem angehalten wird; [sleepAtEnd]: stattdessen am Ende des Titels. */
    private var sleepAt = 0L
    private var sleepAtEnd = false
    private var sleepButton: ImageButton? = null

    /** Intro und Rückblick ohne Nachfrage überspringen. */
    private var skipAuto = false

    /** Nach so vielen Folgen ohne Tastendruck fragen, ob noch jemand schaut; 0: nie. */
    private var stillAsk = 0

    /** Folgen, die am Stück ohne Tastendruck gelaufen sind. */
    private var calm = 0

    private lateinit var scrub: Scrub
    private var timeBar: DefaultTimeBar? = null

    private fun say(german: String, english: String) = if (this.english) english else german

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        setContentView(R.layout.player)
        view = findViewById(R.id.player)
        name = findViewById(R.id.name)
        hideBars()

        val request = runCatching { JSONObject(intent.getStringExtra(REQUEST) ?: "") }.getOrNull() ?: return finish()
        server = intent.getStringExtra(SERVER) ?: return finish()
        auth = request.optString("auth")
        userId = request.optString("userId")
        ids = request.optJSONArray("ids")?.let { list -> List(list.length()) { list.getString(it) } }.orEmpty()
        language = request.optString("audioLanguage")
        if (ids.isEmpty()) return finish()
        english = request.optBoolean("english", resources.configuration.locales[0].language != "de")
        live = request.optBoolean("live")
        autoNext = request.optBoolean("autoNext", true)
        val accent = request.optInt("accent", getColor(R.color.accent))
        card = PlayerCard(this, accent)
        val gap = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 36f, resources.displayMetrics).toInt()
        addContentView(card, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.END).apply { setMargins(gap, gap, gap, gap) })

        val http = DefaultHttpDataSource.Factory().setDefaultRequestProperties(mapOf("Authorization" to auth))
        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(http))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .setSeekBackIncrementMs(10_000)
            .setSeekForwardIncrementMs(30_000)
            .build()
        player.addListener(Events())
        view.player = player
        view.setShowNextButton(false)
        view.setShowPreviousButton(false)
        view.controllerShowTimeoutMs = 4000
        view.controllerAutoShow = false
        timeBar = view.findViewById<DefaultTimeBar>(androidx.media3.ui.R.id.exo_progress)?.apply { setKeyTimeIncrement(15_000); setPlayedColor(accent) }
        skipAuto = request.optString("skipSegments") == "Auto"
        stillAsk = request.optInt("stillWatching")
        request.optJSONObject("subtitles")?.let(::style)
        scrub = Scrub(this, server, auth)
        val thumb = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 240f, resources.displayMetrics).toInt()
        addContentView(scrub, FrameLayout.LayoutParams(thumb, thumb * 9 / 16, Gravity.TOP or Gravity.START))
        scrub.visibility = View.GONE
        timeBar?.addListener(object : TimeBar.OnScrubListener {
            override fun onScrubStart(bar: TimeBar, position: Long) {
                main.removeCallbacks(unpeek)
                preview(position)
            }
            override fun onScrubMove(bar: TimeBar, position: Long) = preview(position)
            override fun onScrubStop(bar: TimeBar, position: Long, canceled: Boolean) = scrub.hide()
        })
        view.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener {
            name.visibility = it
            if (it != View.VISIBLE) scrub.hide()
        })
        button(R.drawable.i_quality, say("Bildqualität", "Quality")) { chooseQuality() }
        if (request.optBoolean("sleep")) sleepButton = button(R.drawable.i_moon, say("Einschlaf-Timer", "Sleep timer")) { chooseSleep() }
        if (ids.size > 1) {
            if (request.optBoolean("list")) button(R.drawable.i_list, if (request.optBoolean("episodes")) say("Nächste Folgen", "Next episodes") else say("Titelliste", "Queue")) { chooseTitle() }
            loadInfos()
        }
        main.postDelayed(watch, 1000)

        // Beim Fortsetzen ein Stück zurück, damit man wieder hineinfindet.
        val back = if (live) 0L else request.optLong("resumeBack") * 1000 * TICKS
        load(
            request.optLong("startTicks").let { if (it > back) it - back else it },
            request.optString("mediaSourceId").ifEmpty { null },
            if (request.isNull("audio")) null else request.optInt("audio"),
            if (request.isNull("subtitle")) null else request.optInt("subtitle"),
        )
    }

    /* ---------------------------------------------------------------- Laden */

    private fun load(startTicks: Long, mediaSourceId: String?, audio: Int?, subtitle: Int?) {
        val id = ids[at]
        val convert = converting
        thread {
            val answer = runCatching {
                // Bildschirmzeit: Der Server stoppt sonst über die Weboberfläche, und die schläft, solange dieser Player läuft.
                if (blocked()) return@runCatching null
                val body = JSONObject()
                    .put("UserId", userId)
                    .put("StartTimeTicks", startTicks)
                    .put("MaxStreamingBitrate", limit)
                    .put("EnableDirectPlay", !convert && !live)
                    .put("EnableDirectStream", !convert)
                    .put("EnableTranscoding", true)
                    .put("AllowVideoStreamCopy", !convert)
                    .put("AllowAudioStreamCopy", !convert)
                    .put("AutoOpenLiveStream", true)
                    .put("DeviceProfile", Device.profile(this).put("MaxStreamingBitrate", limit))
                mediaSourceId?.let { body.put("MediaSourceId", it) }
                audio?.let { body.put("AudioStreamIndex", it) }
                subtitle?.let { body.put("SubtitleStreamIndex", it) }
                fun ask() = JSONObject(Server.call("POST", "$server/Items/$id/PlaybackInfo?userId=$userId", auth, body))
                var info = ask()
                var sound = audio
                if (sound == null) preferred(info)?.let { (source, index, other) ->
                    sound = index
                    if (!other) return@let
                    body.put("MediaSourceId", source).put("AudioStreamIndex", index)
                    info = ask()
                }
                val item = runCatching { JSONObject(Server.call("GET", "$server/Items/$id?userId=$userId", auth)) }.getOrDefault(JSONObject())
                if (!live) loadSegments(id)
                Pair(Triple(info, title(item), sound), item)
            }
            main.post {
                if (isFinishing || isDestroyed) return@post
                if (answer.isFailure) return@post fail()
                val (found, item) = answer.getOrNull() ?: return@post over()
                val (info, title, sound) = found
                start(info, title, startTicks, sound, subtitle)
                if (!live) scrub.set(item, id, source.optString("Id"))
            }
        }
    }

    /** Tonspur in der Wunschsprache, sonst die übliche. true: Der Server nähme von sich aus eine andere und muss es wissen. */
    private fun preferred(info: JSONObject): Triple<String, Int, Boolean>? {
        if (language.isEmpty()) return null
        val file = info.optJSONArray("MediaSources")?.optJSONObject(0) ?: return null
        val all = file.optJSONArray("MediaStreams") ?: return null
        val sounds = List(all.length()) { all.getJSONObject(it) }.filter { it.optString("Type") == "Audio" }
        val usual = if (file.isNull("DefaultAudioStreamIndex")) sounds.firstOrNull()?.optInt("Index") else file.optInt("DefaultAudioStreamIndex")
        val match = sounds.filter { Languages.same(it.optString("Language"), language) }
        if (match.isEmpty() || match.any { it.optInt("Index") == usual }) return usual?.let { Triple("", it, false) }
        return Triple(file.optString("Id"), (match.firstOrNull { it.optBoolean("IsDefault") } ?: match[0]).optInt("Index"), true)
    }

    private fun title(item: JSONObject): String {
        val own = item.optString("Name")
        if (item.optString("Type") != "Episode") return own
        return "${item.optString("SeriesName")}  ·  S${item.optInt("ParentIndexNumber")} E${item.optInt("IndexNumber")}  ·  $own"
    }

    private fun start(info: JSONObject, title: String, startTicks: Long, audio: Int?, subtitle: Int?) {
        source = info.optJSONArray("MediaSources")?.optJSONObject(0) ?: return fail()
        playSession = info.optString("PlaySessionId")
        name.text = title
        wantedAudio = audio
        wantedSubtitle = subtitle ?: source.optInt("DefaultSubtitleStreamIndex", -1)
        tracksChosen = false
        val sound = streams("Video").isEmpty() && streams("Audio").isNotEmpty()
        // Musik: Bei schwarzem Bild bleiben Titel und Leiste stehen.
        view.controllerShowTimeoutMs = if (sound) 0 else 4000
        if (sound) view.showController()

        val convert = if (source.isNull("TranscodingUrl")) "" else source.optString("TranscodingUrl")
        val item = MediaItem.Builder()
        if (source.optBoolean("SupportsDirectPlay") && !converting && !live) {
            method = "DirectPlay"
            val uri = Uri.parse("$server/${if (sound) "Audio" else "Videos"}/${ids[at]}/stream").buildUpon()
                .appendQueryParameter("static", "true")
                .appendQueryParameter("mediaSourceId", source.optString("Id"))
                .appendQueryParameter("playSessionId", playSession)
            source.optString("ETag").takeIf { it.isNotEmpty() && it != "null" }?.let { uri.appendQueryParameter("tag", it) }
            item.setUri(uri.build())
        } else if (convert.isNotEmpty()) {
            method = "Transcode"
            item.setUri("$server/${convert.trimStart('/')}")
            if (source.optString("TranscodingSubProtocol", "hls") == "hls") item.setMimeType(MimeTypes.APPLICATION_M3U8)
        } else {
            return fail()
        }
        item.setSubtitleConfigurations(external())
        player.setMediaItem(item.build(), startTicks / TICKS)
        player.prepare()
        player.play()
    }

    private fun streams(type: String): List<JSONObject> {
        val all = source.optJSONArray("MediaStreams") ?: JSONArray()
        return List(all.length()) { all.getJSONObject(it) }.filter { it.optString("Type") == type }
    }

    /** Untertitel, die der Server als eigene Datei liefert. Die ID enthält die Spurnummer bei Jellyfin. */
    private fun external() = streams("Subtitle").filter { it.optString("DeliveryMethod") == "External" && !it.isNull("DeliveryUrl") }.map { stream ->
        val url = stream.optString("DeliveryUrl")
        MediaItem.SubtitleConfiguration.Builder(Uri.parse(if (stream.optBoolean("IsExternalUrl")) url else "$server/${url.trimStart('/')}"))
            .setId("skyfin-${stream.optInt("Index")}")
            .setMimeType(
                when (stream.optString("Codec").lowercase()) {
                    "ass", "ssa" -> MimeTypes.TEXT_SSA
                    "vtt", "webvtt" -> MimeTypes.TEXT_VTT
                    else -> MimeTypes.APPLICATION_SUBRIP
                }
            )
            .setLanguage(stream.optString("Language").ifEmpty { null })
            .setLabel(stream.optString("DisplayTitle").ifEmpty { null })
            .build()
    }

    /** Jellyfin zählt alle Spuren der Datei durch, der Player je Art für sich: nach der Reihenfolge zuordnen. */
    private fun chooseTracks(tracks: Tracks) {
        val parameters = player.trackSelectionParameters.buildUpon().clearOverrides()
        fun pick(group: Tracks.Group?) {
            if (group != null && group.isSupported) parameters.setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, 0))
        }
        fun inside(type: String, index: Int) = streams(type).filter { !it.optBoolean("IsExternal") }.indexOfFirst { it.optInt("Index") == index }

        wantedAudio?.takeIf { method == "DirectPlay" }?.let { wanted ->
            pick(tracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.getOrNull(inside("Audio", wanted)))
        }
        val wanted = wantedSubtitle ?: -1
        parameters.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, wanted < 0)
        if (wanted >= 0) {
            val (added, own) = tracks.groups.filter { it.type == C.TRACK_TYPE_TEXT }.partition { it.getTrackFormat(0).id.orEmpty().contains("skyfin-") }
            pick(added.firstOrNull { it.getTrackFormat(0).id.orEmpty().endsWith("skyfin-$wanted") } ?: own.getOrNull(inside("Subtitle", wanted)))
        }
        player.trackSelectionParameters = parameters.build()
    }

    private inner class Events : Player.Listener {
        override fun onTracksChanged(tracks: Tracks) {
            if (tracksChosen || tracks.isEmpty) return
            tracksChosen = true
            chooseTracks(tracks)
        }

        override fun onPlaybackStateChanged(state: Int) {
            if (state == Player.STATE_READY && !running) {
                running = true
                report("/Sessions/Playing")
                main.postDelayed(progress, 10_000)
            }
            if (state == Player.STATE_ENDED) {
                stopped()
                // Wer „Abspann ansehen“ gewählt oder das Weiterspielen abgeschaltet hat, ist danach fertig.
                if (at + 1 < ids.size && !sleepAtEnd && autoNext && "next" !in done) {
                    calm++
                    if (asking()) still() else next(at + 1)
                } else finish()
            }
        }

        override fun onIsPlayingChanged(playing: Boolean) {
            view.keepScreenOn = playing
            if (running) report("/Sessions/Playing/Progress")
        }

        override fun onPlayerError(error: PlaybackException) {
            // Spielt das Gerät die Datei doch nicht ab, rechnet der Server sie einmal um.
            val position = player.currentPosition
            stopped()
            if (converting || error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED) return fail()
            converting = true
            load(position * TICKS, source.optString("Id"), wantedAudio, wantedSubtitle)
        }
    }

    /* ---------------------------------------------------------------- Nächster Titel, Überspringen, Einschlafen */

    /** Nach der nächsten Folge wird gefragt, ob noch jemand schaut. */
    private fun asking(count: Int = calm) = stillAsk > 0 && count >= stillAsk

    /** Schläft jemand, soll nicht die halbe Staffel durchlaufen. Angehalten ist schon, das Bild darf ausgehen. */
    private fun still() {
        card.show("still", "", say("Schaust du noch?", "Are you still watching?"),
            say("Weiterschauen", "Keep watching") to { calm = 0; next(at + 1) },
            say("Aufhören", "Stop") to { finish() })
    }

    /** Größe, Farbe und Hintergrund der Untertitel, wie im Profil eingestellt. */
    private fun style(wish: JSONObject) {
        val sub = view.subtitleView ?: return
        val size = when (wish.optString("size")) { "S" -> 0.8f; "L" -> 1.25f; "XL" -> 1.5f; else -> 1f }
        val color = runCatching { Color.parseColor(wish.optString("color").ifEmpty { "#ffffff" }) }.getOrDefault(Color.WHITE)
        val back = wish.optString("back").ifEmpty { "Shadow" }
        val edge = when (back) { "Outline" -> CaptionStyleCompat.EDGE_TYPE_OUTLINE; "Box" -> CaptionStyleCompat.EDGE_TYPE_NONE; else -> CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW }
        sub.setStyle(CaptionStyleCompat(color, if (back == "Box") 0xBF000000.toInt() else Color.TRANSPARENT, Color.TRANSPARENT, edge, Color.BLACK, null))
        sub.setFractionalTextSize(SubtitleView.DEFAULT_TEXT_SIZE_FRACTION * size)
        // Sonst gewinnen Größe und Farben, die in der Untertiteldatei stehen.
        if (size != 1f) sub.setApplyEmbeddedFontSizes(false)
        if (color != Color.WHITE || back != "Shadow") sub.setApplyEmbeddedStyles(false)
    }

    private val unpeek = Runnable { scrub.hide() }

    /** Vorschaubild über der Stelle der Zeitleiste, zu der gerade gespult wird. */
    private fun preview(position: Long) {
        val bar = timeBar ?: return
        if (!scrub.ready || live) return
        val length = player.duration.takeIf { it > 0 } ?: return
        val spot = IntArray(2)
        val root = IntArray(2)
        bar.getLocationInWindow(spot)
        (scrub.parent as View).getLocationInWindow(root)
        val inner = bar.width - 2 * bar.paddingLeft.coerceAtLeast(0)
        val x = spot[0] - root[0] + bar.paddingLeft + inner * (position.coerceIn(0, length) / length.toFloat())
        scrub.show(position, x, (spot[1] - root[1]).toFloat())
    }

    private fun next(index: Int) {
        stopped()
        player.stop()
        card.hide()
        scrub.clear()
        done.clear()
        segments = emptyList()
        at = index
        converting = false
        load(0, null, null, null)
    }

    private fun loadInfos() = thread {
        val found = runCatching {
            ids.chunked(60).flatMap { part ->
                val list = JSONObject(Server.call("GET", "$server/Items?userId=$userId&ids=${part.joinToString(",")}", auth)).optJSONArray("Items") ?: JSONArray()
                List(list.length()) { list.getJSONObject(it) }
            }.associateBy { it.optString("Id").replace("-", "") }
        }.getOrDefault(emptyMap())
        main.post { infos = found }
    }

    private fun named(index: Int): String {
        val info = infos[ids[index].replace("-", "")] ?: return say("Titel ${index + 1}", "Title ${index + 1}")
        val own = info.optString("Name")
        return if (info.optString("Type") == "Episode") "S${info.optInt("ParentIndexNumber")} E${info.optInt("IndexNumber")}  ·  $own" else own
    }

    /** Vom Server erkannte Abschnitte: Intro, Rückblick, Abspann. Ältere Server und unbekannte Titel haben keine. */
    private fun loadSegments(id: String) = thread {
        val list = runCatching { JSONObject(Server.call("GET", "$server/MediaSegments/$id", auth)).optJSONArray("Items") }.getOrNull() ?: return@thread
        val found = List(list.length()) { list.getJSONObject(it) }
        main.post { if (ids.getOrNull(at) == id) segments = found }
    }

    private val watch = object : Runnable {
        override fun run() {
            main.postDelayed(this, 500)
            if (running) look()
        }
    }

    private fun look() {
        val now = player.currentPosition
        val length = player.duration.takeIf { it > 0 } ?: 0
        val sleep = if (sleepAt > 0) sleepAt - SystemClock.elapsedRealtime() else Long.MAX_VALUE
        if (sleep <= 0) return asleep()
        val wanted = when {
            sleep <= ASK -> "sleep"
            live || length == 0L -> ""
            else -> part(now, length)
        }
        val kind = wanted.substringBefore(' ')
        if (skipAuto && (kind == "Intro" || kind == "Recap") && wanted !in done) {
            done.add(wanted)
            card.hide()
            player.seekTo(wanted.substringAfter(' ').toLong())
            Toast.makeText(this, if (kind == "Intro") say("Intro übersprungen", "Intro skipped") else say("Rückblick übersprungen", "Recap skipped"), Toast.LENGTH_SHORT).show()
            return
        }
        if (wanted != card.kind) when (wanted) {
            "" -> card.hide()
            "sleep" -> card.show("sleep", "", say("Noch wach?", "Still awake?"), say("15 Minuten weiter", "15 more minutes") to { sleepAt = SystemClock.elapsedRealtime() + 15 * 60_000 }, say("Timer ausschalten", "Turn off timer") to { setSleep(0) })
            "next" -> card.show("next", "", named(at + 1), say("Jetzt abspielen", "Play now") to { next(at + 1) }, say("Abspann ansehen", "Watch credits") to { done.add("next"); card.hide() })
            else -> {
                val name = when (wanted.substringBefore(' ')) {
                    "Intro" -> say("Intro überspringen", "Skip intro")
                    "Recap" -> say("Rückblick überspringen", "Skip recap")
                    "Commercial" -> say("Werbung überspringen", "Skip ad")
                    "Preview" -> say("Vorschau überspringen", "Skip preview")
                    else -> say("Abspann überspringen", "Skip credits")
                }
                val end = wanted.substringAfter(' ').toLong()
                card.show(wanted, "", "", name to { done.add(wanted); card.hide(); player.seekTo(end) })
            }
        }
        if (wanted == "sleep") card.say(say("Pause in ${sleep / 1000 + 1} Sekunden", "Pausing in ${sleep / 1000 + 1} seconds"))
        if (wanted == "next") ((length - now) / 1000 + 1).let { left -> card.say(if (autoNext && !asking(calm + 1)) say("Nächste Folge in $left Sekunden", "Next episode in $left seconds") else say("Nächste Folge", "Next episode")) }
        // Solange die Leiste offen ist, gehören ihr Platz und Tasten.
        card.alpha = if (view.isControllerFullyVisible) 0f else 1f
    }

    private fun part(now: Long, length: Long): String {
        val here = segments.firstOrNull { now >= it.optLong("StartTicks") / TICKS && now < it.optLong("EndTicks") / TICKS - 1000 }
        val episode = infos[ids.getOrNull(at + 1)?.replace("-", "")]?.optString("Type") == "Episode"
        val credits = here?.optString("Type") == "Outro"
        if (episode && !sleepAtEnd && "next" !in done && length > 120_000 && (credits || length - now <= 30_000)) return "next"
        if (here == null || credits && "next" in done) return ""
        val key = here.optString("Type") + " " + minOf(here.optLong("EndTicks") / TICKS, length - 500)
        return if (key in done || here.optString("Type") == "Unknown") "" else key
    }

    private fun chooseTitle() {
        val all = (at until ids.size).toList()
        AlertDialog.Builder(this).setSingleChoiceItems(all.map(::named).toTypedArray(), 0) { dialog, chosen ->
            dialog.dismiss()
            if (chosen > 0) next(all[chosen])
        }.show()
    }

    /** Weniger Daten für langsame Verbindungen: Der Server rechnet das Video dann kleiner. Die Stelle bleibt. */
    private fun chooseQuality() {
        val names = QUALITIES.map { (height, rate) -> if (height == 0) say("Beste (unverändert, wenn möglich)", "Best (original if possible)") else "${height}p  ·  ${if (rate % 1_000_000 == 0) "${rate / 1_000_000}" else say("1,5", "1.5")} Mbit/s" }
        AlertDialog.Builder(this).setTitle(say("Bildqualität", "Quality")).setSingleChoiceItems(names.toTypedArray(), QUALITIES.indexOfFirst { it.second == limit }) { dialog, chosen ->
            dialog.dismiss()
            if (QUALITIES[chosen].second == limit) return@setSingleChoiceItems
            limit = QUALITIES[chosen].second
            val position = if (live) 0 else player.currentPosition
            val sound = heard() ?: wantedAudio
            stopped()
            player.stop()
            converting = false
            load(position * TICKS, source.optString("Id").ifEmpty { null }, sound, wantedSubtitle)
        }.show()
    }

    /** Die Tonspur, die gerade läuft, auch wenn sie erst im Player gewählt wurde. Umgewandeltes hat nur noch eine. */
    private fun heard(): Int? {
        if (method != "DirectPlay") return null
        val at = player.currentTracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.indexOfFirst { it.isSelected }
        return streams("Audio").filter { !it.optBoolean("IsExternal") }.getOrNull(at)?.optInt("Index")
    }

    private fun chooseSleep() {
        val times = listOf(15, 30, 45, 60, 90)
        val names = times.map { say("$it Minuten", "$it minutes") } + listOfNotNull(say("Am Ende dieses Titels", "At the end of this title"), if (sleepAt > 0 || sleepAtEnd) say("Timer ausschalten", "Turn off timer") else null)
        val left = if (sleepAt > 0) (sleepAt - SystemClock.elapsedRealtime()) / 60_000 + 1 else 0
        AlertDialog.Builder(this).setTitle(say("Einschlaf-Timer", "Sleep timer") + if (left > 0) say(" – noch $left Min.", " – $left min. left") else "").setItems(names.toTypedArray()) { _, chosen ->
            if (chosen < times.size) setSleep(times[chosen]) else setSleep(0, chosen == times.size)
        }.show()
    }

    private fun setSleep(minutes: Int, end: Boolean = false) {
        sleepAt = if (minutes > 0) SystemClock.elapsedRealtime() + minutes * 60_000L else 0
        sleepAtEnd = end
        sleepButton?.setColorFilter(if (minutes > 0 || end) 0xFFFFCF87.toInt() else 0xFFFFFFFF.toInt())
        Toast.makeText(this, when {
            end -> say("Nach diesem Titel ist Schluss.", "Playback stops after this title.")
            minutes > 0 -> say("Pause in $minutes Minuten.", "Pausing in $minutes minutes.")
            else -> say("Timer ausgeschaltet.", "Timer turned off.")
        }, Toast.LENGTH_SHORT).show()
    }

    private fun asleep() {
        sleepAt = 0
        sleepButton?.setColorFilter(0xFFFFFFFF.toInt())
        card.hide()
        player.pause()
        view.showController()
    }

    /** Eigener Knopf neben Untertiteln und Einstellungen. */
    private fun button(icon: Int, name: String, run: () -> Unit): ImageButton? {
        val bar = view.findViewById<LinearLayout>(androidx.media3.ui.R.id.exo_basic_controls) ?: return null
        val one = ImageButton(this, null, 0, androidx.media3.ui.R.style.ExoStyledControls_Button_Bottom)
        one.setImageResource(icon)
        one.contentDescription = name
        one.tooltipText = name
        one.setOnClickListener { run() }
        val size = resources.getDimensionPixelSize(androidx.media3.ui.R.dimen.exo_small_icon_width)
        bar.addView(one, 0, LinearLayout.LayoutParams(size, size))
        return one
    }

    /* ---------------------------------------------------------------- Meldungen an den Server */

    private val progress = object : Runnable {
        override fun run() {
            if (!running) return
            report("/Sessions/Playing/Progress")
            thread { if (blocked()) main.post { if (!isDestroyed) over() } }
            main.postDelayed(this, 10_000)
        }
    }

    /** Ist die Bildschirmzeit dieses Profils aufgebraucht? Antwortet niemand, gilt keine Grenze: Gesperrt wird dann trotzdem in der Oberfläche. */
    private fun blocked(): Boolean = runCatching { JSONObject(Server.call("GET", "$server/Skyfin/profiles/screen", auth)).optBoolean("blocked") }.getOrDefault(false)

    private fun report(path: String) {
        val body = JSONObject()
            .put("ItemId", ids[at])
            .put("MediaSourceId", source.optString("Id"))
            .put("PlaySessionId", playSession)
            .put("PositionTicks", player.currentPosition * TICKS)
            .put("IsPaused", !player.playWhenReady)
            .put("CanSeek", true)
            .put("PlayMethod", method)
        wantedAudio?.let { body.put("AudioStreamIndex", it) }
        wantedSubtitle?.let { body.put("SubtitleStreamIndex", it) }
        Server.work.execute { runCatching { Server.call("POST", server + path, auth, body) } }
    }

    private fun stopped() {
        main.removeCallbacks(progress)
        if (!running) return
        running = false
        report("/Sessions/Playing/Stopped")
    }

    private fun fail() = leave(R.string.play_failed)

    private fun over() = leave(R.string.screen_over)

    private fun leave(text: Int) {
        if (isFinishing) return
        Toast.makeText(this, text, Toast.LENGTH_LONG).show()
        finish()
    }

    /* ---------------------------------------------------------------- Bedienung */

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Wer eine Taste drückt, schaut noch.
        if (event.action == KeyEvent.ACTION_DOWN && (!::card.isInitialized || card.kind != "still")) calm = 0
        // Wer die Zeitleiste verlässt, braucht kein Vorschaubild mehr.
        if (event.keyCode == KeyEvent.KEYCODE_DPAD_UP || event.keyCode == KeyEvent.KEYCODE_DPAD_DOWN) if (::scrub.isInitialized) scrub.hide()
        if (::card.isInitialized && card.key(event, !view.isControllerFullyVisible)) return true
        // Links und rechts spulen sofort, ohne dass man sich erst zur Zeitleiste durchdrücken muss.
        val aside = event.keyCode == KeyEvent.KEYCODE_DPAD_LEFT || event.keyCode == KeyEvent.KEYCODE_DPAD_RIGHT
        if (aside && ::player.isInitialized && event.action == KeyEvent.ACTION_DOWN && !view.isControllerFullyVisible) {
            view.showController()
            view.findViewById<View>(androidx.media3.ui.R.id.exo_progress)?.requestFocus()
            if (event.keyCode == KeyEvent.KEYCODE_DPAD_LEFT) player.seekBack() else player.seekForward()
            // Erst nach dem Zeichnen steht die Zeitleiste an ihrem Platz.
            main.post { preview(player.currentPosition) }
            // Die Leiste fährt noch ein: danach noch einmal richtig darüber setzen.
            main.postDelayed({ if (scrub.visibility == View.VISIBLE) preview(player.currentPosition) }, 400)
            main.removeCallbacks(unpeek)
            main.postDelayed(unpeek, 1500)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::card.isInitialized && card.kind == "next" && !view.isControllerFullyVisible) {
            done.add("next")
            return card.hide()
        }
        if (view.isControllerFullyVisible && ::player.isInitialized && player.isPlaying) view.hideController() else finish()
    }

    @Suppress("DEPRECATION")
    private fun hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        }
    }

    override fun onStop() {
        super.onStop()
        // Home-Taste: Der Film soll nicht unsichtbar weiterlaufen.
        if (::player.isInitialized) stopped()
        if (!isFinishing) finish()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        if (::player.isInitialized) player.release()
        super.onDestroy()
    }
}
