package io.github.darkdevil2385.skyfin.tv

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/**
 * Verbindung zu einem Gruppenraum des Plugins. Der Gastgeber weist sich einmal mit seinem Schlüssel aus, ein Gast mit der PIN ([knock]);
 * danach gilt das Cookie des Raums. [state] bekommt jeden neuen Stand, [gone] das Ende („ended“ oder „removed“); beides auf der Oberfläche.
 */
class RoomLine(id: String, private val state: (JSONObject) -> Unit, private val gone: (String) -> Unit) {
    companion object {
        /** Mit dem angemeldeten Konto beitreten: Status der Antwort und das Cookie des Raums. */
        fun knock(id: String, pin: String): Pair<Int, String> {
            val connection = URL("${Api.server}/Skyfin/rooms/$id/enter").openConnection() as HttpURLConnection
            connection.requestMethod = "POST"
            connection.connectTimeout = 8000
            connection.readTimeout = 20_000
            connection.doOutput = true
            connection.setRequestProperty("Authorization", Api.auth)
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(JSONObject().put("pin", pin).toString().toByteArray()) }
            return connection.responseCode to cookieOf(connection)
        }

        private fun cookieOf(connection: HttpURLConnection) =
            connection.headerFields.entries.firstOrNull { it.key.equals("Set-Cookie", true) }?.value?.firstOrNull()?.substringBefore(';').orEmpty()
    }

    @Volatile
    private var host = false
    private val base = "${Api.server}/Skyfin/rooms/$id"

    @Volatile
    var cookie = ""
        private set

    @Volatile
    private var open = true

    @Volatile
    private var events: HttpURLConnection? = null

    /** Meldungen müssen in der richtigen Reihenfolge ankommen, deshalb nacheinander. */
    private val line: ExecutorService = Executors.newSingleThreadExecutor()

    /** Holen darf dauern und soll keine Meldung aufhalten. */
    private val side: ExecutorService = Executors.newSingleThreadExecutor()

    /** Abweichung der eigenen Uhr von der des Servers in Millisekunden. */
    @Volatile
    private var offset = 0.0

    /** Kürzeste gemessene Laufzeit zum Server in Millisekunden. */
    @Volatile
    var best = Double.MAX_VALUE
        private set

    fun now() = (clock() + offset).toLong()
    private fun clock() = System.nanoTime() / 1e6

    fun address(name: String) = "$base/$name"

    private fun connect(method: String, name: String) = (URL(address(name)).openConnection() as HttpURLConnection).apply {
        requestMethod = method
        connectTimeout = 8000
        readTimeout = 60_000
        if (cookie.isNotEmpty()) setRequestProperty("Cookie", cookie)
    }

    /** Status und Inhalt der Antwort. */
    fun call(method: String, name: String, body: JSONObject? = null): Pair<Int, String> {
        val connection = connect(method, name)
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        val status = connection.responseCode
        if (name == "join") cookie = cookieOf(connection)
        val text = (if (status in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
        return status to text
    }

    /** Eintreten, der Gastgeber mit [key], ein Gast mit dem Cookie [pass]; dann Uhr abgleichen und zuhören. Meldet zurück, ob es geklappt hat. */
    fun enter(key: String, pass: String, done: (Boolean) -> Unit) = run(line) {
        host = pass.isEmpty()
        cookie = pass
        val fine = !host || runCatching { call("POST", "join", JSONObject().put("hostKey", key)).first == 204 && cookie.isNotEmpty() }.getOrDefault(false)
        if (fine) {
            sync()
            listen()
        }
        main.post { done(fine) }
    }

    fun post(name: String, body: JSONObject = JSONObject(), done: (Int, String) -> Unit = { _, _ -> }) = run(if (name == "state") line else side) {
        val (status, text) = runCatching { call("POST", name, body) }.getOrDefault(0 to "")
        main.post { if (open) done(status, text) }
    }

    fun get(name: String, done: (Int, String) -> Unit) = run(side) {
        val (status, text) = runCatching { call("GET", name) }.getOrDefault(0 to "")
        main.post { if (open) done(status, text) }
    }

    private fun run(on: ExecutorService, task: () -> Unit) {
        runCatching { on.execute(task) }
    }

    fun tune() = run(line) { sync() }

    /** Die Messung mit der kürzesten Laufzeit ist die genaueste; sie gilt, bis eine etwa gleich gute kommt. */
    private fun sync() {
        best += 5
        repeat(5) {
            val sent = clock()
            val answer = runCatching { call("GET", "time") }.getOrNull()?.takeIf { it.first == 200 } ?: return
            val trip = clock() - sent
            if (trip < best) {
                best = trip
                offset = JSONObject(answer.second).getDouble("now") - (sent + trip / 2)
            }
        }
    }

    private fun listen() = thread(name = "raum", isDaemon = true) {
        while (open) {
            val end = runCatching { read() }.getOrNull()
            if (!open) return@thread
            if (end != null) {
                main.post { if (open) gone(end) }
                return@thread
            }
            runCatching { Thread.sleep(2000) }
        }
    }

    /** Warum es den Raum hier nicht mehr gibt. Bricht nur die Leitung ab (null), wird neu verbunden. */
    private fun read(): String? {
        val connection = connect("GET", "events")
        events = connection
        try {
            connection.setRequestProperty("Accept", "text/event-stream")
            // Gepackt käme eine Meldung womöglich erst an, wenn der Packer genug beisammen hat.
            connection.setRequestProperty("Accept-Encoding", "identity")
            if (connection.responseCode == 404) return "ended"
            if (connection.responseCode != 200) throw IOException("${connection.responseCode}")
            var kind = ""
            connection.inputStream.bufferedReader().use { reader ->
                while (open) {
                    val text = reader.readLine() ?: return null
                    when {
                        text.startsWith("event:") -> kind = text.substring(6).trim()
                        text.startsWith("data:") && (kind == "ended" || kind == "removed") -> return kind
                        text.startsWith("data:") -> JSONObject(text.substring(5)).let { news -> main.post { if (open) state(news) } }
                        text.isEmpty() -> kind = ""
                    }
                }
            }
            return null
        } finally {
            connection.disconnect()
        }
    }

    /** Geht der Gastgeber, endet der Raum für alle; ein Gast legt nur auf. */
    fun close() {
        if (!open) return
        open = false
        runCatching { line.execute { if (host) runCatching { call("POST", "end", JSONObject()) }; events?.disconnect() } }
        line.shutdown()
        side.shutdownNow()
    }
}

/** Untertitel im WebVTT-Format: Anfang und Ende in Millisekunden, dazu der Text. */
class Cues(text: String) {
    private class Cue(val from: Long, val to: Long, val text: String)

    private val all: List<Cue>

    init {
        val time = Regex("((?:\\d+:)?\\d+:\\d+[.,]\\d+)\\s+-->\\s+((?:\\d+:)?\\d+:\\d+[.,]\\d+)")
        all = text.replace("\r\n", "\n").split(Regex("\n{2,}")).mapNotNull { block ->
            val lines = block.lines()
            val at = lines.indexOfFirst { "-->" in it }
            val (from, to) = (if (at < 0) null else time.find(lines[at]))?.destructured ?: return@mapNotNull null
            Cue(millis(from), millis(to), lines.drop(at + 1).joinToString("\n").trim())
        }.filter { it.text.isNotEmpty() }.sortedBy { it.from }
    }

    private fun millis(text: String): Long {
        val parts = text.replace(',', '.').split(':')
        return (parts.dropLast(1).fold(0L) { sum, part -> sum * 60 + part.toLong() } * 60_000) + (parts.last().toDouble() * 1000).toLong()
    }

    fun at(position: Long): String = all.filter { position >= it.from && position < it.to }.joinToString("\n") { it.text }
}
