package io.github.darkdevil2385.skyfin.tv

import org.json.JSONObject
import java.io.DataInputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.security.SecureRandom
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlin.concurrent.thread

/**
 * Offene Leitung zu Jellyfin (WebSocket). Darüber meldet der Server sofort, wenn anderswo etwas geschaut wurde oder Neues da ist.
 * Steht nur, solange die App zu sehen ist. Klappt sie nicht, fehlt nichts: Beim nächsten Laden kommt der neue Stand ohnehin.
 */
class Live(private val news: (String, JSONObject) -> Unit) {
    @Volatile
    private var run = 0

    @Volatile
    private var socket: Socket? = null

    fun start() {
        stop()
        val mine = ++run
        val server = Api.server
        val auth = Api.auth
        thread(name = "meldungen", isDaemon = true) {
            var pause = 5_000L
            while (mine == run) {
                val since = System.currentTimeMillis()
                runCatching { listen(mine, server, auth) }
                if (mine != run) return@thread
                pause = if (System.currentTimeMillis() - since > 60_000) 5_000L else minOf(pause * 2, 300_000L)
                runCatching { Thread.sleep(pause) }
            }
        }
    }

    fun stop() {
        run++
        val old = socket ?: return
        socket = null
        // Schließen kann auf das Netz warten.
        work.execute { runCatching { old.close() } }
    }

    private fun connect(address: URI): Socket {
        val safe = address.scheme == "https"
        val port = if (address.port > 0) address.port else if (safe) 443 else 80
        val plain = Socket()
        plain.connect(InetSocketAddress(address.host, port), 8000)
        if (!safe) return plain
        val secure = (SSLSocketFactory.getDefault() as SSLSocketFactory).createSocket(plain, address.host, port, true) as SSLSocket
        secure.startHandshake()
        check(HttpsURLConnection.getDefaultHostnameVerifier().verify(address.host, secure.session)) { "falsches Zertifikat" }
        return secure
    }

    private fun listen(mine: Int, server: String, auth: String) {
        val address = URI(server)
        connect(address).use { line ->
            socket = line
            if (mine != run) return
            line.soTimeout = 90_000
            val out = line.getOutputStream()
            val into = DataInputStream(line.getInputStream().buffered())
            val key = android.util.Base64.encodeToString(ByteArray(16).also(random::nextBytes), android.util.Base64.NO_WRAP)
            val host = address.host + if (address.port > 0) ":${address.port}" else ""
            out.write("GET ${address.rawPath.orEmpty()}/socket HTTP/1.1\r\nHost: $host\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: $key\r\nSec-WebSocket-Version: 13\r\nAuthorization: $auth\r\n\r\n".toByteArray())
            out.flush()
            val head = StringBuilder()
            while (!head.endsWith("\r\n\r\n")) {
                head.append(into.readUnsignedByte().toChar())
                check(head.length < 16_000)
            }
            check(head.startsWith("HTTP/1.1 101")) { head.lineSequence().first() }
            var beat = System.currentTimeMillis()
            val text = java.io.ByteArrayOutputStream()
            line.soTimeout = 20_000
            while (mine == run) {
                val first = try {
                    into.readUnsignedByte()
                } catch (_: java.net.SocketTimeoutException) {
                    -1
                }
                if (System.currentTimeMillis() - beat > 25_000 || first < 0) {
                    send(out, 1, """{"MessageType":"KeepAlive"}""".toByteArray())
                    beat = System.currentTimeMillis()
                }
                if (first < 0) continue
                line.soTimeout = 60_000
                val kind = first and 15
                val length = when (val short = into.readUnsignedByte() and 127) {
                    126 -> into.readUnsignedShort().toLong()
                    127 -> into.readLong()
                    else -> short.toLong()
                }
                check(length in 0..8_000_000)
                val part = ByteArray(length.toInt()).also(into::readFully)
                line.soTimeout = 20_000
                when (kind) {
                    8 -> return
                    9 -> send(out, 10, part)
                    0, 1 -> {
                        text.write(part)
                        if (first and 128 == 0) continue
                        val message = runCatching { JSONObject(text.toString("UTF-8")) }.getOrNull()
                        text.reset()
                        val type = message?.text("MessageType") ?: continue
                        if (type == "ForceKeepAlive") send(out, 1, """{"MessageType":"KeepAlive"}""".toByteArray())
                        else message.optJSONObject("Data")?.let { data -> main.post { if (mine == run) news(type, data) } }
                    }
                }
            }
        }
    }

    /** Was eine App schickt, muss laut Standard maskiert sein. */
    private fun send(out: OutputStream, kind: Int, data: ByteArray) {
        check(data.size < 126)
        val mask = ByteArray(4).also(random::nextBytes)
        val frame = ByteArray(6 + data.size)
        frame[0] = (128 or kind).toByte()
        frame[1] = (128 or data.size).toByte()
        mask.copyInto(frame, 2)
        data.forEachIndexed { at, byte -> frame[6 + at] = (byte.toInt() xor mask[at % 4].toInt()).toByte() }
        out.write(frame)
        out.flush()
    }

    private companion object {
        val random = SecureRandom()
    }
}
