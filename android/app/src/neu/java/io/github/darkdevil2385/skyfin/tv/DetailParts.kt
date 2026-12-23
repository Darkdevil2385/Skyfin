package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.leanback.widget.HorizontalGridView
import io.github.darkdevil2385.skyfin.Languages
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/** Was in einer Filmdatei steckt, in den Worten der Weboberfläche. */
object Tech {
    private val subtitles = mapOf(
        "subrip" to "SRT", "srt" to "SRT", "ass" to "ASS", "ssa" to "SSA", "pgssub" to "PGS", "dvdsub" to "VobSub", "dvd_subtitle" to "VobSub",
        "mov_text" to "MOV-Text", "webvtt" to "WebVTT", "dvbsub" to "DVB",
    )

    fun streams(source: JSONObject?, type: String) = source?.list("MediaStreams").orEmpty().filter { it.text("Type") == type }

    fun spoken(stream: JSONObject) = stream.text("Language").let { if (it.isEmpty() || it == "und") tr("Unbekannt", "Unknown") else Languages.name(it, Texts.locale).replaceFirstChar(Char::uppercase) }

    fun size(video: JSONObject): String {
        val width = video.optInt("Width")
        return if (width >= 7000) "8K" else if (width >= 3800) "4K" else if (width >= 2500) "1440p" else if (width >= 1880) "1080p" else if (width >= 1200) "720p" else if (width > 0) "SD" else ""
    }

    fun range(video: JSONObject): String {
        val type = video.text("VideoRangeType").uppercase()
        return when {
            video.text("VideoDoViTitle").isNotEmpty() || "DOVI" in type -> "Dolby Vision"
            "HDR10PLUS" in type -> "HDR10+"
            "HDR10" in type -> "HDR10"
            "HLG" in type -> "HLG"
            video.text("VideoRange").uppercase() == "HDR" -> "HDR"
            else -> ""
        }
    }

    fun sound(stream: JSONObject): String {
        val codec = stream.text("Codec").lowercase()
        val profile = stream.text("Profile").lowercase()
        return when {
            "atmos" in profile -> "Dolby Atmos"
            "dts" in profile -> if ("x" in profile) "DTS:X" else if ("ma" in profile) "DTS-HD MA" else if ("hd" in profile) "DTS-HD" else "DTS"
            else -> mapOf("truehd" to "TrueHD", "ac3" to "Dolby Digital", "eac3" to "Dolby Digital Plus", "dca" to "DTS", "dts" to "DTS")[codec] ?: codec.uppercase()
        }
    }

    private fun channels(stream: JSONObject) = stream.optInt("Channels").let { if (it >= 8) "7.1" else if (it >= 6) "5.1" else if (it == 2) "2.0" else if (it == 1) "Mono" else "" }
    private fun rate(bits: Long) = if (bits <= 0) "" else String.format(Texts.locale, "%.1f Mbit/s", bits / 1e6)
    private fun frames(video: JSONObject) = video.optDouble("RealFrameRate").takeIf { it > 0 } ?: video.optDouble("AverageFrameRate").takeIf { it > 0 }
    private fun number(value: Double, digits: Int) = String.format(Texts.locale, "%.${digits}f", value).trimEnd('0').trimEnd(',', '.')

    /** „Deutsch (Dolby Digital Plus 5.1)“ für die Karten neben den Darstellern. */
    fun short(stream: JSONObject): String {
        val more = if (stream.text("Type") == "Audio") listOf(sound(stream), channels(stream)).filter(String::isNotEmpty).joinToString(" ")
        else listOf(if (stream.optBoolean("IsForced")) tr("Erzwungen", "Forced") else "", if (stream.optBoolean("IsHearingImpaired")) "SDH" else "", subtitles[stream.text("Codec").lowercase()].orEmpty()).filter(String::isNotEmpty).joinToString(", ")
        return if (more.isEmpty()) spoken(stream) else "${spoken(stream)} ($more)"
    }

    /** „Deutsch · Dolby Digital Plus · 6 Kanäle · Standard“ für die Informationen. */
    fun long(stream: JSONObject): String {
        val count = stream.optInt("Channels")
        val sound = stream.text("Type") == "Audio"
        return listOf(
            spoken(stream), if (sound) sound(stream) else subtitles[stream.text("Codec").lowercase()] ?: stream.text("Codec").uppercase(),
            if (!sound || count == 0) "" else if (count == 1) "Mono" else tr("$count Kanäle", "$count channels"),
            if (stream.optBoolean("IsDefault")) "Standard".let { tr(it, "Default") } else "", if (stream.optBoolean("IsForced")) tr("Erzwungen", "Forced") else "",
            if (stream.optBoolean("IsHearingImpaired")) tr("Hörgeschädigte", "Hearing impaired") else "", if (stream.optBoolean("IsExternal")) tr("Extern", "External") else "",
        ).filter(String::isNotEmpty).joinToString(" · ")
    }

    /** Der Knopf für die Tonspur: Sprache und Format. */
    fun name(stream: JSONObject) = listOf(spoken(stream), if (stream.text("Type") == "Audio") sound(stream) else subtitles[stream.text("Codec").lowercase()].orEmpty()).filter(String::isNotEmpty).joinToString(" · ")

    fun video(source: JSONObject): List<String> {
        val video = streams(source, "Video").firstOrNull() ?: return emptyList()
        return listOf(
            listOf(size(video), video.text("Codec").uppercase()).filter(String::isNotEmpty).joinToString(" "),
            if (video.optInt("Width") > 0) "${video.optInt("Width")} × ${video.optInt("Height")}" else "",
            frames(video)?.let { number(it, 3) + " fps" }.orEmpty(), range(video).ifEmpty { "SDR" }, rate(source.optLong("Bitrate")),
        ).filter(String::isNotEmpty)
    }

    fun marks(source: JSONObject): List<String> {
        val video = streams(source, "Video").firstOrNull()
        val bytes = source.optLong("Size")
        return listOf(
            video?.let(::size).orEmpty(), video?.text("Codec").orEmpty().uppercase(), video?.let(::range).orEmpty(),
            video?.takeIf { it.optInt("Width") > 0 }?.let { "${it.optInt("Width")}×${it.optInt("Height")}" }.orEmpty(),
            video?.let(::frames)?.let { number(it, 2) + " fps" }.orEmpty(), source.text("Container").uppercase(),
            if (bytes <= 0) "" else String.format(Texts.locale, "%.1f GB", bytes / 1073741824.0), rate(source.optLong("Bitrate")),
        ).filter(String::isNotEmpty)
    }
}

/** Grund und Rand der Karten auf den Titelseiten. */
fun cardBack(): android.graphics.drawable.GradientDrawable = Look.now.let { box(fade(androidx.core.graphics.ColorUtils.blendARGB(it.background, it.text, 0.03f), 0.72f), 10f.dp, fade(it.text, 0.1f)) }

/** Dieselbe Karte, wenn man sie anwählen kann. */
fun cardFrame(): android.graphics.drawable.Drawable = android.graphics.drawable.StateListDrawable().apply {
    val look = Look.now
    addState(intArrayOf(android.R.attr.state_focused), box(fade(look.text, 0.12f), 10f.dp, android.graphics.Color.WHITE, 2.dp))
    addState(intArrayOf(), cardBack())
}

private fun day(text: String) = if (text.length < 10) "" else Cinema.date(JSONObject().put("date", text.take(10)))

/** „Darsteller & Crew“ links, daneben die Karten Video, Audio und Untertitel. */
@SuppressLint("ViewConstructor")
class Split(context: Context, private val choice: Choice) : FrameLayout(context) {
    private val look = Look.now
    private val title = label(context, 16f, look.text, true)
    private val clip = FrameLayout(context)
    private val strip = HorizontalGridView(context)
    private val cards = row(context)
    private val size = 70.dp
    private val adapter = CardAdapter(Kind.PERSON, size, size, choice)
    private var print = ""

    init {
        put(title, WRAP, 20.dp, left = 8.dp)
        strip.settle(8.dp)
        strip.setPadding(8.dp, 8.dp, 24.dp, 4.dp)
        strip.horizontalSpacing = 11.dp
        strip.adapter = adapter
        clip.put(strip)
        put(clip, castWide, size + 48.dp, top = 24.dp)
        cards.gravity = Gravity.TOP
        put(cards, MATCH, WRAP, left = (castWide + 14.dp), top = 22.dp, right = 28.dp)
        setPadding(0, 12.dp, 0, 14.dp)
    }

    /** true, wenn es etwas zu zeigen gibt. */
    fun set(name: String, people: List<Item>, source: JSONObject?): Boolean {
        title.text = name
        adapter.items = people
        val has = people.isNotEmpty()
        title.visibility = if (has) View.VISIBLE else View.GONE
        clip.visibility = title.visibility
        val parts = if (source == null) emptyList() else listOf(
            Triple(R.drawable.i_video, "Video", Tech.video(source)),
            Triple(R.drawable.i_sound, "Audio", Tech.streams(source, "Audio").map(Tech::short)),
            Triple(R.drawable.i_subtitle, tr("Untertitel", "Subtitles"), Tech.streams(source, "Subtitle").map(Tech::short)),
        ).filter { it.third.isNotEmpty() }
        val next = parts.joinToString { it.second + it.third }
        if (next != print) {
            print = next
            cards.removeAllViews()
            parts.forEachIndexed { at, (icon, head, lines) -> cards.addView(card(icon, head, lines), LinearLayout.LayoutParams(0, 124.dp, 1f).apply { if (at > 0) marginStart = 10.dp }) }
        }
        (clip.layoutParams as LayoutParams).width = if (parts.isEmpty()) MATCH else castWide
        (cards.layoutParams as LayoutParams).apply { leftMargin = if (has) (castWide + 14.dp) else 8.dp }
        return has || parts.isNotEmpty()
    }

    private fun card(icon: Int, head: String, lines: List<String>): View = column(context).apply {
        background = cardBack()
        setPadding(13.dp, 11.dp, 10.dp, 8.dp)
        val top = put(row(context))
        top.put(ImageView(context).apply { setImageResource(icon); setColorFilter(look.accentShown) }, 15.dp, 15.dp)
        top.put(label(context, 12.5f, look.text, true).apply { text = head }, start = 8.dp)
        val most = if (lines.size > 5) 4 else 5
        put(label(context, 11.5f, look.soft, lines = 5).apply {
            text = (lines.take(most) + if (lines.size > most) listOf(tr("+ ${lines.size - most} weitere", "+ ${lines.size - most} more")) else emptyList()).joinToString("\n") { cut(it, this, 23) }
            setLineSpacing(3.5f.dp, 1f)
        }, MATCH, top = 8.dp, start = 23.dp)
    }

    private val castWide get() = if (tight) 250.dp else 344.dp

    /** Eine Zeile je Spur: Was nicht passt, endet mit „…“. */
    private fun cut(text: String, view: android.widget.TextView, used: Int): String {
        val room = (width.takeIf { it > 0 } ?: (resources.displayMetrics.widthPixels - 60.dp)) - (castWide + 14.dp) - 28.dp - 20.dp
        return android.text.TextUtils.ellipsize(text, view.paint, room / 3f - (used + 23).dp, android.text.TextUtils.TruncateAt.END).toString()
    }
}

/** Streaming-Dienste aus „Läuft auch bei …“, je nach Einstellung mit Namen oder nur als Logo. */
object Services {
    /** Unter diesem Namen liegen sie am Titel, wenn sie unter „Informationen“ stehen sollen. */
    const val KEY = "skyfinServices"

    val bare get() = Config.now.text("streamsLook") == "Logo"

    fun into(line: LinearLayout, list: List<JSONObject>, first: Int, source: Boolean = true) {
        val look = Look.now
        val context = line.context
        list.forEachIndexed { at, one ->
            val logo = Cinema.image(one.text("logo"), "w92")
            val name = if (one.optBoolean("free")) tr("${one.text("name")} (kostenlos)", "${one.text("name")} (free)") else one.text("name")
            val gap = if (at == 0) first else 8.dp
            if (bare && logo != null) {
                line.put(Cover(context, 26.dp, 6f.dp, R.drawable.i_tv).apply { set(logo); contentDescription = name }, 26.dp, 26.dp, start = gap)
                return@forEachIndexed
            }
            val chip = row(context)
            chip.background = box(fade(look.background, 0.45f), 7f.dp, fade(look.text, 0.22f))
            chip.setPadding(6.dp, 4.dp, 9.dp, 4.dp)
            if (logo != null) chip.put(Cover(context, 18.dp, 4f.dp, R.drawable.i_tv).apply { set(logo) }, 18.dp, 18.dp)
            chip.put(label(context, 12f, look.text, true).apply { text = name }, start = 6.dp)
            line.put(chip, start = gap)
        }
        if (source) line.put(label(context, 11f, fade(look.text, 0.5f)).apply { text = "JustWatch" }, start = 10.dp)
    }
}

/** „Informationen“: Eckdaten und die Dateien eines Titels als Karten, immer zwei nebeneinander. */
object Infos {
    private fun facts(item: Item): List<Pair<String, String>> {
        val json = item.json
        fun people(type: String, most: Int = 20) = json.list("People").filter { it.text("Type") == type }.take(most).joinToString(", ") { it.text("Name") }
        val series = item.type == "Series"
        return listOf(
            tr("Originaltitel", "Original title") to json.text("OriginalTitle").let { if (it == item.name) "" else it },
            (if (item.episode) tr("Ausgestrahlt", "Aired") else tr("Veröffentlicht", "Released")) to day(json.text("PremiereDate")),
            "Status" to (if (!series) "" else if (json.text("Status") == "Ended") tr("Beendet", "Ended") + json.text("EndDate").take(4).let { if (it.isEmpty()) "" else " ($it)" } else if (json.text("Status") == "Continuing") tr("Laufend", "Continuing") else ""),
            tr("Laufzeit", "Runtime") to duration(item.ticks),
            tr("Altersfreigabe", "Age rating") to item.rating,
            tr("Bewertung", "Rating") to item.stars?.let { decimal(it) + " / 10" }.orEmpty(),
            tr("Kritiker", "Critics") to json.optDouble("CriticRating").let { if (it.isNaN()) "" else "${Math.round(it)} %" },
            "Genres" to json.names("Genres").joinToString(", "),
            "Studios" to json.list("Studios").joinToString(", ") { it.text("Name") },
            tr("Regie", "Director") to people("Director"), tr("Drehbuch", "Writer") to people("Writer"), tr("Produktion", "Producer") to people("Producer", 6), tr("Musik", "Music") to people("Composer"),
            tr("Hinzugefügt", "Added") to day(json.text("DateCreated")),
        ).filter { it.second.isNotEmpty() }
    }

    private fun head(context: Context, icon: Int, text: String) = row(context).apply {
        put(ImageView(context).apply { setImageResource(icon); setColorFilter(Look.now.bright) }, 15.dp, 15.dp)
        put(label(context, 11.5f, Look.now.bright, true).apply { this.text = text.uppercase(); letterSpacing = 0.08f }, start = 8.dp)
    }

    private fun frame(context: Context) = column(context).apply {
        isFocusable = true
        background = cardFrame()
        setPadding(14.dp, 12.dp, 14.dp, 13.dp)
    }

    private fun details(context: Context, facts: List<Pair<String, String>>, columns: Int, services: List<JSONObject>) = frame(context).apply {
        val look = Look.now
        put(head(context, R.drawable.i_info, "Details"))
        facts.chunked(columns).forEach { some ->
            val line = put(row(context).apply { gravity = Gravity.TOP }, MATCH, top = 11.dp)
            repeat(columns) { at ->
                val cell = column(context)
                some.getOrNull(at)?.let { (name, value) ->
                    cell.put(label(context, 10f, look.soft).apply { text = name.uppercase(); letterSpacing = 0.04f })
                    cell.put(label(context, 12.5f, look.text, lines = 3).apply { text = value; setLineSpacing(2f.dp, 1f) }, top = 3.dp)
                }
                line.addView(cell, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginEnd = 12.dp })
            }
        }
        if (services.isNotEmpty()) {
            put(label(context, 10f, look.soft).apply { text = tr("Läuft auch bei", "Also streaming on").uppercase(); letterSpacing = 0.04f }, top = 11.dp)
            // Mit Namen passen neben den Dateiangaben nur drei nebeneinander.
            val lines = services.take(if (Services.bare) 9 else 6).chunked(if (Services.bare) 9 else 3)
            lines.forEachIndexed { at, some -> Services.into(put(row(context), MATCH, top = 5.dp), some, 0, at == lines.lastIndex) }
        }
    }

    private fun media(context: Context, source: JSONObject, name: String) = frame(context).apply {
        val look = Look.now
        put(head(context, R.drawable.i_movie, name))
        // So viele Merkmale je Zeile, wie hineinpassen.
        Tech.marks(source).chunked(4).forEachIndexed { at, some ->
            val line = put(row(context), top = if (at == 0) 11.dp else 6.dp)
            some.forEachIndexed { index, text ->
                line.put(label(context, 11f, look.text, true).apply {
                    this.text = text
                    background = box(if (at == 0 && index == 0) fade(look.accent, 0.4f) else fade(look.text, 0.09f), 11f.dp)
                    setPadding(9.dp, 4.dp, 9.dp, 4.dp)
                }, start = if (index == 0) 0 else 6.dp)
            }
        }
        listOf(Triple("Audio", R.drawable.i_sound, "Audio"), Triple("Subtitle", R.drawable.i_subtitle, tr("Untertitel", "Subtitles"))).forEach { (type, icon, title) ->
            val all = Tech.streams(source, type)
            if (all.isEmpty()) return@forEach
            val line = put(row(context), top = 12.dp)
            line.put(ImageView(context).apply { setImageResource(icon); setColorFilter(look.soft) }, 12.dp, 12.dp)
            line.put(label(context, 10.5f, look.soft).apply { text = "${title.uppercase()} (${all.size})" }, start = 6.dp)
            val shown = if (all.size > 7) all.take(6) else all
            put(label(context, 12f, look.text, lines = 9).apply {
                text = (shown.map(Tech::long) + if (shown.size < all.size) listOf(tr("+ ${all.size - shown.size} weitere", "+ ${all.size - shown.size} more")) else emptyList()).joinToString("\n")
                setLineSpacing(4f.dp, 1f)
            }, MATCH, top = 5.dp)
        }
    }

    /** Die Überschrift steht über der ersten Zeile, jede Zeile ist ein eigener Teil der Seite und so mit der Fernbedienung erreichbar. */
    fun build(context: Context, item: Item): List<View> {
        val facts = facts(item)
        val sources = item.json.list("MediaSources").take(3)
        val cards = ArrayList<View>()
        if (facts.isNotEmpty()) cards.add(details(context, facts, if (sources.isEmpty()) 5 else 4, item.json.list(Services.KEY)))
        sources.forEachIndexed { at, source -> cards.add(media(context, source, if (sources.size > 1) source.text("Name").ifEmpty { tr("Fassung ${at + 1}", "Version ${at + 1}") } else tr("Medien", "Media"))) }
        return cards.chunked(2).mapIndexed { at, pair ->
            column(context).apply {
                setPadding(8.dp, 0, 28.dp, 12.dp)
                if (at == 0) put(label(context, 16f, Look.now.text, true).apply { text = tr("Informationen", "Information") }, MATCH, 28.dp)
                val line = put(row(context), MATCH)
                line.gravity = Gravity.TOP
                pair.forEachIndexed { index, card -> line.addView(card, LinearLayout.LayoutParams(0, MATCH, if (at == 0 && index == 0 && pair.size == 2) 1.65f else 1f).apply { if (index > 0) marginStart = 10.dp }) }
            }
        }
    }
}
