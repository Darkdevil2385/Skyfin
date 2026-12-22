package io.github.darkdevil2385.skyfin.tv

import android.graphics.Typeface
import android.os.Build
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Eigene Schriften aus dem Schriften-Ordner des Plugins („Font:Paket/Familie“). Sie werden einmal vom eigenen Server geholt
 * und bleiben dann auf dem Gerät. Web-Formate (woff) kann Android nicht lesen; dann gilt die Schrift des Geräts.
 */
object Fonts {
    private class Face(val family: String, val url: String, val weight: String, val italic: Boolean)

    private val folder by lazy { File(Api.app.filesDir, "schriften").apply { mkdirs() } }
    private val rule = Regex("""font-family:"SF:([^"]+)";src:url\("([^"]+)"\) format\("(\w+)"\);font-weight:([\d ]+);font-style:(\w+)""")
    private val known = HashMap<String, Pair<Typeface, Typeface>?>()

    @Volatile
    private var faces: List<Face>? = null

    /** Die Familien, die es auf dem Server gibt und die hier lesbar sind. */
    val families get() = faces.orEmpty().map { it.family }.distinct()

    private fun place(family: String, kind: String) = File(folder, Integer.toHexString((Api.server + family).hashCode()) + "-" + kind)

    /** Normaler und kräftiger Schnitt, wenn die Schrift schon auf dem Gerät liegt. */
    @Synchronized
    fun own(setting: String): Pair<Typeface, Typeface>? {
        if (!setting.startsWith("Font:")) return null
        val family = setting.drop(5)
        val plain = place(family, "400").takeIf { it.exists() } ?: return null
        return known.getOrPut(Api.server + family) {
            runCatching {
                val strong = place(family, "700")
                val usual = Typeface.createFromFile(plain)
                usual to when {
                    strong.exists() -> Typeface.createFromFile(strong)
                    place(family, "var").exists() && Build.VERSION.SDK_INT >= 26 -> Typeface.Builder(plain).setFontVariationSettings("'wght' 650").build() ?: Typeface.create(usual, Typeface.BOLD)
                    else -> Typeface.create(usual, Typeface.BOLD)
                }
            }.getOrNull()
        }
    }

    /** Nicht auf dem Hauptfaden: liest, welche Schriften der Server hat. */
    fun learn() {
        val base = "${Api.server}/Skyfin/fonts/"
        faces = rule.findAll(Api.request("GET", base + "css")).map { it.groupValues }
            .filter { it[3] == "truetype" || it[3] == "opentype" }
            .map { Face(it[1], base + it[2], it[4], it[5] == "italic") }.toList()
    }

    /** Nicht auf dem Hauptfaden: holt, was für [config] noch fehlt. true, wenn etwas dazugekommen ist. */
    fun fetch(config: JSONObject): Boolean = listOf("fontFamily", "fontHeading", "fontMenu").map(config::text).filter { it.startsWith("Font:") }.distinct().count { setting ->
        val family = setting.drop(5)
        !place(family, "400").exists() && runCatching { get(family) }.getOrDefault(false)
    } > 0

    private fun get(family: String): Boolean {
        if (faces == null) learn()
        val mine = faces.orEmpty().filter { it.family == family }.let { all -> all.filter { !it.italic }.ifEmpty { all } }
        if (mine.isEmpty()) return false
        val flexible = mine.firstOrNull { ' ' in it.weight }
        fun near(weight: Int) = mine.minBy { Math.abs(it.weight.toInt() - weight) }
        val plain = flexible ?: near(400)
        val strong = if (flexible == null) near(650).takeIf { it !== plain && it.weight.toInt() >= 500 } else null
        // Der kräftige Schnitt zuerst: Liegt der normale da, gilt die Schrift als vollständig.
        if (strong != null && !load(strong.url, place(family, "700"))) return false
        if (flexible != null) place(family, "var").writeText("")
        return load(plain.url, place(family, "400")).also { if (it) synchronized(this) { known.remove(Api.server + family) } }
    }

    private fun load(url: String, target: File): Boolean {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 8000
        connection.readTimeout = 20000
        if (connection.responseCode != 200) return false.also { connection.errorStream?.close() }
        val part = File.createTempFile("neu", null, folder)
        connection.inputStream.use { from -> part.outputStream().use { from.copyTo(it) } }
        return part.renameTo(target)
    }
}
