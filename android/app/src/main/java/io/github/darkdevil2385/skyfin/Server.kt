package io.github.darkdevil2385.skyfin

import android.content.Context
import org.json.JSONObject
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URI
import java.net.URL
import java.util.concurrent.ExecutorService
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Adresse des Servers und die wenigen Abfragen, die die App selbst stellt. */
object Server {
    /** Meldungen an den Server müssen auch dann noch hinausgehen, wenn der Player schon zu ist. */
    val work: ExecutorService = Executors.newSingleThreadExecutor()

    private fun store(context: Context) = context.getSharedPreferences("skyfin", Context.MODE_PRIVATE)

    fun address(context: Context): String? = store(context).getString("server", null)

    fun remember(context: Context, address: String?) = store(context).edit().putString("server", address).apply()

    /** Was jemand eintippt, kann alles sein: mit oder ohne http, mit oder ohne Port, auch der Link aus dem Browser. */
    fun guesses(input: String): List<String> {
        val text = input.trim().substringBefore('#').substringBefore('?').removeSuffix("/index.html").trimEnd('/').removeSuffix("/web")
        if (text.isEmpty()) return emptyList()
        if (text.startsWith("http://", true) || text.startsWith("https://", true)) return listOf(text)
        val port = runCatching { URI("http://$text").port }.getOrDefault(-1)
        return if (port > 0) listOf("http://$text", "https://$text") else listOf("https://$text", "http://$text:8096", "http://$text")
    }

    /** Ein Server, der wirklich als Jellyfin geantwortet hat. */
    class Found(val id: String, val name: String, val address: String)

    /** Fragt eine Adresse, ob dort Jellyfin läuft. Weiterleitungen werden übernommen. */
    private fun probe(address: String): Found? = runCatching {
        val connection = URL("$address/System/Info/Public").openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 4000
            connection.readTimeout = 6000
            if (connection.responseCode != 200) return@runCatching null
            val info = JSONObject(connection.inputStream.bufferedReader().readText())
            val name = info.optString("ServerName")
            if (name.isEmpty() || info.optString("Version").isEmpty()) null
            else Found(info.optString("Id", address), name, connection.url.toString().substringBefore("/System/Info/Public"))
        } finally {
            connection.disconnect()
        }
    }.getOrNull()

    /** Die erste Adresse, unter der wirklich Jellyfin antwortet. */
    fun find(input: String): String? = guesses(input).firstNotNullOfOrNull { probe(it) }?.address

    /**
     * Sucht im Heimnetz, auf zwei Wegen gleichzeitig: mit Jellyfins eigener Suche (Rundruf und jedes Gerät einzeln, denn manche
     * WLANs verschlucken Rundrufe) und, falls der Server darauf nicht antwortet (Docker), am üblichen Port 8096.
     * Gemeldet wird nur, wer nachweislich Jellyfin ist, jeder Server einmal. Kehrt zurück, wenn die Suche fertig ist.
     */
    fun discover(found: (Found) -> Unit) {
        val (hosts, broadcasts) = neighbours()
        val seen = HashSet<String>()
        val asked = HashSet<String>()
        val pool = Executors.newFixedThreadPool(96)
        fun check(vararg addresses: String) {
            val mine = addresses.filter { synchronized(asked) { asked.add(it) } }
            val server = mine.firstNotNullOfOrNull { probe(it) } ?: mine.firstNotNullOfOrNull { probe(it) } ?: return
            if (synchronized(seen) { seen.add(server.id) }) found(server)
        }
        try {
            // Zwei Durchgänge: erst kurz, dann geduldiger, denn im WLAN schläft das andere Gerät beim ersten Mal oft noch.
            val quiet = ConcurrentHashMap.newKeySet<String>().apply { addAll(hosts) }
            for (patience in intArrayOf(700, 2000)) hosts.forEach { host ->
                pool.execute {
                    if (host !in quiet) return@execute
                    if (runCatching { Socket().use { it.connect(InetSocketAddress(host, 8096), patience) } }.isSuccess) {
                        quiet.remove(host)
                        check("http://$host:8096")
                    }
                }
            }
            runCatching {
                DatagramSocket().use { socket ->
                    socket.broadcast = true
                    socket.soTimeout = 400
                    val question = "Who is JellyfinServer?".toByteArray()
                    fun ask(host: String) = runCatching { socket.send(DatagramPacket(question, question.size, InetAddress.getByName(host), 7359)) }
                    val end = System.currentTimeMillis() + 4000
                    var round = 0
                    while (System.currentTimeMillis() < end) {
                        if (round % 3 == 0) broadcasts.forEach { ask(it) }
                        if (round == 1) hosts.forEach { ask(it) }
                        round++
                        val packet = DatagramPacket(ByteArray(4096), 4096)
                        try {
                            socket.receive(packet)
                        } catch (_: SocketTimeoutException) {
                            continue
                        }
                        val answer = runCatching { JSONObject(String(packet.data, 0, packet.length)) }.getOrNull() ?: continue
                        val told = answer.optString("Address").trimEnd('/')
                        val port = runCatching { URI(told) }.getOrNull()?.takeIf { it.scheme == "http" && it.port > 0 }?.port ?: 8096
                        // Erst der direkte Weg: Die gemeldete Adresse kann eine sein, die nur der Server selbst kennt.
                        val direct = "http://${packet.address.hostAddress}:$port"
                        pool.execute { if (told.startsWith("http")) check(direct, told) else check(direct) }
                    }
                }
            }
        } finally {
            pool.shutdown()
            pool.awaitTermination(12, TimeUnit.SECONDS)
            pool.shutdownNow()
        }
    }

    /** Die anderen Adressen im eigenen Netz (höchstens das eigene /24) und die Adressen für Rundrufe. */
    private fun neighbours(): Pair<List<String>, List<String>> {
        val hosts = LinkedHashSet<String>()
        val broadcasts = linkedSetOf("255.255.255.255")
        runCatching {
            for (network in NetworkInterface.getNetworkInterfaces()) {
                if (!network.isUp || network.isLoopback || network.isPointToPoint) continue
                for (entry in network.interfaceAddresses) {
                    val own = entry.address as? Inet4Address ?: continue
                    if (!own.isSiteLocalAddress) continue
                    entry.broadcast?.hostAddress?.let { broadcasts.add(it) }
                    val base = own.hostAddress!!.substringBeforeLast('.')
                    (1..254).map { "$base.$it" }.filterTo(hosts) { it != own.hostAddress }
                }
            }
        }
        return hosts.toList() to broadcasts.toList()
    }

    @Throws(IOException::class)
    fun call(method: String, url: String, auth: String, body: JSONObject? = null): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 10000
            connection.readTimeout = 30000
            connection.setRequestProperty("Authorization", auth)
            connection.setRequestProperty("Accept", "application/json")
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            if (connection.responseCode !in 200..299) throw IOException("$method ${URL(url).path}: ${connection.responseCode}")
            return connection.inputStream.bufferedReader().readText()
        } finally {
            connection.disconnect()
        }
    }
}
