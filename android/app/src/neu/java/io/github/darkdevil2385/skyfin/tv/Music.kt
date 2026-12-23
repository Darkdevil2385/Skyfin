package io.github.darkdevil2385.skyfin.tv

import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.MimeTypes
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.ResolvingDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import org.json.JSONObject

/**
 * Musik, die weiterläuft, während man durch die App blättert. Ein eigener Player neben dem für Filme:
 * Er gehört zur App, nicht zu einer Seite. Verlässt man Skyfin oder startet einen Film, hält er an.
 */
@OptIn(UnstableApi::class)
object Music {
    private const val TICKS = 10_000L

    /** Art eines Radiosenders in der Warteschlange; er kommt nicht von Jellyfin. */
    const val RADIO = "SkyfinRadio"

    /** Art einer Podcast-Folge; auch sie kommt nicht von Jellyfin, hat aber Anfang, Ende und eine gemerkte Stelle. */
    const val PODCAST = "SkyfinPodcast"

    /** Was der Fernseher selbst abspielt; alles andere rechnet der Server um. */
    private const val CONTAINERS = "opus,webm|opus,mp3,aac,m4a|aac,m4b|aac,flac,webma,webm|webma,wav,ogg"

    private var player: ExoPlayer? = null
    private var madeFor = ""

    /** Die Warteschlange in der Reihenfolge, in der sie läuft. */
    val queue = ArrayList<Item>()

    /** Reihenfolge vor dem Mischen, um sie wiederherzustellen. */
    private var order: List<Item>? = null
    var at = -1
        private set

    private val listeners = LinkedHashSet<() -> Unit>()

    /** Etwas ging schief; die App zeigt es an. */
    var trouble: ((String) -> Unit)? = null

    private var reported: Item? = null
    private var lastPosition = 0L

    val active get() = queue.isNotEmpty()
    val now: Item? get() = queue.getOrNull(at)
    val playing get() = player?.isPlaying == true
    val position get() = player?.currentPosition?.coerceAtLeast(0) ?: 0
    val length get() = player?.duration?.takeIf { it > 0 } ?: ((now?.ticks ?: 0) / TICKS)
    val shuffled get() = order != null

    /** Ein Radiosender läuft: kein Ende, kein Vor und Zurück. */
    val live get() = now?.type == RADIO

    /** Ein Podcast läuft: Vor und Zurück springen in der Folge. */
    val talk get() = now?.type == PODCAST

    /** Was der Sender gerade nennt, meist „Interpret - Titel“; leer, wenn er nichts mitschickt. */
    var song = ""
        private set

    /** Aus, alle wiederholen, diesen Titel wiederholen. */
    val repeat get() = player?.repeatMode ?: Player.REPEAT_MODE_OFF

    fun listen(listener: () -> Unit) = listeners.add(listener)
    fun forget(listener: () -> Unit) = listeners.remove(listener)
    private fun changed() = listeners.toList().forEach { it() }

    private fun player(): ExoPlayer {
        val auth = Api.auth
        player?.let { if (madeFor == auth) return it }
        player?.release()
        // Die Anmeldung geht nur an den eigenen Server, nie an einen Radiosender.
        val http = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true).setUserAgent("Skyfin")
        val signed = ResolvingDataSource.Factory(http) { spec ->
            if (spec.uri.toString().startsWith(Api.server)) spec.withAdditionalHeaders(mapOf("Authorization" to auth)) else spec
        }
        val made = ExoPlayer.Builder(Api.app)
            .setMediaSourceFactory(DefaultMediaSourceFactory(signed))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .build()
        made.addListener(Events)
        player = made
        madeFor = auth
        return made
    }

    private fun media(item: Item) = if (item.type == RADIO) {
        MediaItem.Builder().setMediaId(item.id).setUri(item.json.text("url")).apply { if (item.json.optBoolean("hls")) setMimeType(MimeTypes.APPLICATION_M3U8) }.build()
    } else if (item.type == PODCAST) {
        MediaItem.Builder().setMediaId(item.id).setUri(item.json.getJSONObject("episode").text("url")).build()
    } else MediaItem.Builder().setMediaId(item.id).setUri(
        Api.url(
            "Audio/${item.id}/universal", "UserId" to Api.userId, "MaxStreamingBitrate" to 140_000_000, "Container" to CONTAINERS,
            "TranscodingContainer" to "mp3", "TranscodingProtocol" to "http", "AudioCodec" to "mp3",
        )
    ).build()

    /** Spielt [list] ab [start]; [shuffle]: in zufälliger Reihenfolge. Nur Lieder, alles andere bleibt dem Film-Player. */
    fun play(list: List<Item>, start: Int = 0, shuffle: Boolean = false) {
        val songs = list.filter { it.type == "Audio" }
        if (songs.isEmpty()) return
        val first = list.getOrNull(start)?.takeIf { it.type == "Audio" } ?: songs[0]
        finish()
        queue.clear()
        if (shuffle) {
            order = songs
            queue.addAll(songs.shuffled())
            at = 0
        } else {
            order = null
            queue.addAll(songs)
            at = songs.indexOf(first).coerceAtLeast(0)
        }
        SpotifyPlayer.pause()
        val p = player()
        p.setPlaybackSpeed(1f)
        p.setMediaItems(queue.map(::media), at, 0)
        p.prepare()
        p.play()
        main.removeCallbacks(tick)
        main.postDelayed(tick, 10_000)
        changed()
    }

    /** Einen Radiosender spielen; er ersetzt, was gerade läuft. */
    fun radio(station: Item) {
        finish()
        queue.clear()
        queue.add(station)
        order = null
        at = 0
        song = ""
        SpotifyPlayer.pause()
        val p = player()
        p.repeatMode = Player.REPEAT_MODE_OFF
        p.setPlaybackSpeed(1f)
        p.setMediaItems(listOf(media(station)), 0, 0)
        p.prepare()
        p.play()
        main.removeCallbacks(tick)
        changed()
    }

    /** Eine Folge spielen, ab der gemerkten Stelle. */
    fun podcast(episode: Item) {
        finish()
        queue.clear()
        queue.add(episode)
        order = null
        at = 0
        song = ""
        SpotifyPlayer.pause()
        val start = Podcasts.position(episode) * 1000
        val p = player()
        p.repeatMode = Player.REPEAT_MODE_OFF
        p.setPlaybackSpeed(Podcasts.speed)
        p.setMediaItems(listOf(media(episode)), 0, start)
        p.prepare()
        p.play()
        main.removeCallbacks(tick)
        main.postDelayed(tick, 10_000)
        changed()
    }

    /** Tempo für Podcasts; Musik läuft immer normal. */
    fun pace(speed: Float) {
        Podcasts.speed = speed
        if (talk) player?.setPlaybackSpeed(speed)
    }

    fun toggle() {
        val p = player ?: return
        if (!p.isPlaying) SpotifyPlayer.pause()
        if (live && !p.isPlaying) {
            // Nach einer Pause geht es live weiter, nicht dort, wo man angehalten hat.
            p.seekToDefaultPosition()
            p.prepare()
            p.play()
            return
        }
        if (p.playbackState == Player.STATE_ENDED) {
            p.seekTo(0, 0)
            p.play()
        } else if (p.isPlaying) p.pause() else {
            if (p.playbackState == Player.STATE_IDLE) p.prepare()
            p.play()
        }
    }

    fun pause() {
        player?.takeIf { it.isPlaying }?.pause()
    }

    fun next() {
        val p = player ?: return
        if (talk) return seek(position + 30_000)
        if (p.hasNextMediaItem()) p.seekToNextMediaItem()
    }

    /** Wie bei jedem Player: Ist der Titel schon ein paar Sekunden gelaufen, geht es an seinen Anfang. */
    fun previous() {
        val p = player ?: return
        if (talk) return seek(position - 10_000)
        if (p.currentPosition > 3000 || !p.hasPreviousMediaItem()) p.seekTo(0) else p.seekToPreviousMediaItem()
    }

    fun seek(to: Long) {
        player?.seekTo(to.coerceIn(0, length.coerceAtLeast(0)))
    }

    fun jump(index: Int) {
        val p = player ?: return
        if (index !in queue.indices) return
        p.seekTo(index, 0)
        p.play()
    }

    fun cycleRepeat() {
        val p = player ?: return
        if (live || talk) return
        p.repeatMode = when (p.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
        changed()
    }

    /** Mischen: Der laufende Titel bleibt, alle anderen kommen danach durcheinander. Ausschalten stellt die alte Reihenfolge her. */
    fun toggleShuffle() {
        val current = now ?: return
        if (live || talk) return
        val before = order
        if (before == null) {
            order = queue.toList()
            arrange(listOf(current) + (queue - current).shuffled(), 0)
        } else {
            order = null
            arrange(before.filter { it in queue } + queue.filter { it !in before }, -1)
        }
        changed()
    }

    /** Neue Reihenfolge, ohne den laufenden Titel zu unterbrechen: Alles vor und hinter ihm wird ausgetauscht. */
    private fun arrange(next: List<Item>, place: Int) {
        val p = player ?: return
        val current = now ?: return
        val index = if (place >= 0) place else next.indexOf(current)
        if (at + 1 < queue.size) p.removeMediaItems(at + 1, queue.size)
        if (at > 0) p.removeMediaItems(0, at)
        queue.clear()
        queue.addAll(next)
        at = index
        p.addMediaItems(0, next.take(index).map(::media))
        p.addMediaItems(next.drop(index + 1).map(::media))
    }

    /** Gleich nach dem laufenden Titel. */
    fun addNext(items: List<Item>) = insert(items, at + 1)

    fun addEnd(items: List<Item>) = insert(items, queue.size)

    private fun insert(items: List<Item>, place: Int) {
        val songs = items.filter { it.type == "Audio" }
        if (songs.isEmpty()) return
        if (!active || live || talk) return play(songs)
        player?.addMediaItems(place, songs.map(::media))
        queue.addAll(place, songs)
        order = order?.plus(songs)
        if (place <= at) at += songs.size
        changed()
    }

    fun remove(index: Int) {
        if (index !in queue.indices) return
        if (queue.size == 1) return stop()
        val gone = queue.removeAt(index)
        order = order?.minus(gone)
        player?.removeMediaItem(index)
        if (index < at) at--
        at = player?.currentMediaItemIndex ?: at
        changed()
    }

    /** Alles aus: beim Abmelden und beim Wechsel des Profils. */
    fun stop() {
        if (!active && player == null) return
        finish()
        main.removeCallbacks(tick)
        player?.release()
        player = null
        queue.clear()
        order = null
        at = -1
        changed()
    }

    /* ---------------------------------------------------------------- Liedtexte */

    private val lyrics = HashMap<String, List<Pair<Long, String>>>()

    /** Zeilen mit Startzeit in Millisekunden; -1, wenn der Text keine Zeiten hat. Leer: Es gibt keinen. */
    fun lyrics(item: Item, done: (List<Pair<Long, String>>) -> Unit) {
        lyrics[item.id]?.let { return done(it) }
        background({
            val all = Api.get("Audio/${item.id}/Lyrics").list("Lyrics")
            val timed = all.isNotEmpty() && all.all { it.has("Start") }
            all.map { (if (timed) it.optLong("Start") / TICKS else -1L) to it.text("Text") }
        }) { answer ->
            val found = answer.getOrDefault(emptyList())
            lyrics[item.id] = found
            done(found)
        }
    }

    /* ---------------------------------------------------------------- Meldungen an den Server */

    /** Eine Reihe für alle Meldungen, damit „Start“ nie nach „Fortschritt“ ankommt. */
    private val reports = java.util.concurrent.Executors.newSingleThreadExecutor { Thread(it, "musikmeldungen").apply { priority = Thread.NORM_PRIORITY - 1 } }

    private val tick = object : Runnable {
        override fun run() {
            if (!active) return
            lastPosition = position
            if (playing) report("Sessions/Playing/Progress")
            main.postDelayed(this, 10_000)
        }
    }

    private fun report(path: String, item: Item? = reported, at: Long = position) {
        val one = item ?: return
        if (one.type == RADIO) return
        if (one.type == PODCAST) {
            // Den Anfang nicht melden: Er löschte die gemerkte Stelle, bevor es überhaupt losgeht.
            if (path == "Sessions/Playing" || player?.playbackState == Player.STATE_IDLE) return
            val whole = player?.duration?.takeIf { it > 0 } ?: return
            val note = Podcasts.note(one, at / 1000, whole / 1000, player?.playbackState == Player.STATE_ENDED)
            val text = note.toString()
            reports.execute { runCatching { Api.request("POST", "${Api.server}/Skyfin/podcasts/progress", JSONObject(text)) } }
            return
        }
        val body = JSONObject()
            .put("ItemId", one.id)
            .put("PositionTicks", at * TICKS)
            .put("IsPaused", player?.playWhenReady != true)
            .put("CanSeek", true)
            .put("PlayMethod", "DirectPlay")
        reports.execute { runCatching { Api.post(path, body) } }
    }

    /** Der laufende Titel ist vorbei oder wird verlassen. */
    private fun finish() {
        // Bei Podcasts zählt die genaue Stelle; der Player steht hier noch auf der alten Folge.
        reported?.let { report("Sessions/Playing/Stopped", it, if (it.type == PODCAST) position else lastPosition) }
        reported = null
    }

    private object Events : Player.Listener {
        override fun onMediaItemTransition(media: MediaItem?, reason: Int) {
            val p = player ?: return
            finish()
            at = p.currentMediaItemIndex
            now?.let {
                reported = it
                lastPosition = 0
                report("Sessions/Playing", it, 0)
            }
            changed()
        }

        override fun onIsPlayingChanged(playing: Boolean) {
            if (reported == null && playing) now?.let { reported = it; report("Sessions/Playing", it) }
            lastPosition = position
            if (reported != null) report("Sessions/Playing/Progress")
            changed()
        }

        override fun onMediaMetadataChanged(data: androidx.media3.common.MediaMetadata) {
            if (!live) return
            val title = data.title?.toString()?.trim().orEmpty()
            val by = data.artist?.toString()?.trim().orEmpty()
            // Den eigenen Namen nennt mancher Sender statt eines Titels.
            val text = (if (by.isEmpty() || title.isEmpty()) title else "$by - $title").takeUnless { it.equals(now?.name, true) }.orEmpty()
            if (text == song) return
            song = text
            changed()
        }

        override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
            lastPosition = old.positionMs
        }

        override fun onPlaybackStateChanged(state: Int) {
            if (state == Player.STATE_ENDED) {
                lastPosition = length
                finish()
            }
            changed()
        }

        override fun onPlayerError(error: PlaybackException) {
            trouble?.invoke(if (live) tr("Der Sender antwortet gerade nicht.", "The station is not responding right now.") else if (talk) tr("Diese Folge lässt sich gerade nicht abspielen.", "This episode cannot be played right now.") else tr("Dieses Lied lässt sich nicht abspielen.", "This song cannot be played."))
            val p = player ?: return
            // Das nächste versuchen, statt ganz aufzuhören.
            if (p.hasNextMediaItem()) {
                p.seekToNextMediaItem()
                p.prepare()
                p.play()
            }
            changed()
        }
    }
}
