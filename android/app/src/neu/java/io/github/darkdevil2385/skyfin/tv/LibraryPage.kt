package io.github.darkdevil2385.skyfin.tv

import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.leanback.widget.VerticalGridView
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/**
 * Viele Titel als Raster. Geladen wird nur der Ausschnitt, den man gerade sieht, und der nächste dazu;
 * die Länge steht trotzdem von Anfang an fest, so kann man sofort ans Ende oder zu einem Buchstaben springen.
 */
class LibraryPage(
    tv: TvActivity, private val title: String, override val tab: String, private vararg val query: Pair<String, Any?>,
    tabs: Tabs? = null, private val kind: Kind = Kind.POSTER, private val path: String = "Items", private val memory: String = tab, start: String? = null,
) : Page(tv) {
    private companion object {
        const val PART = 60
        const val TOGETHER = "SkyfinSeries"
    }

    private val columns = columns(if (kind == Kind.WIDE) 4 else 7)

    private class Sort(val name: String, val by: String, val down: Boolean)

    private val types = query.firstOrNull { it.first == "IncludeItemTypes" }?.second?.toString().orEmpty()
    private val sorts = listOfNotNull(
        Sort("Name", "SortName", false),
        Sort(tr("Name (Filmreihen zusammen)", "Name (movie series together)"), TOGETHER, false).takeIf { types == "Movie" && path == "Items" },
        // Titel eines Albums oder Inhalt einer Wiedergabeliste: wie dort abgelegt
        Sort(tr("Reihenfolge", "Order"), "ParentIndexNumber,IndexNumber", false).takeIf { start == "ParentIndexNumber,IndexNumber" },
        Sort(tr("Hinzugefügt", "Date added"), "DateCreated", true),
        Sort(tr("Veröffentlicht", "Release date"), "PremiereDate", true),
        Sort(tr("Erscheinungsjahr", "Release year"), "ProductionYear", true),
        Sort(tr("Bewertung", "Rating"), "CommunityRating", true),
        Sort(tr("Kritiker", "Critics"), "CriticRating", true),
        Sort(tr("Laufzeit", "Runtime"), "Runtime", false),
        Sort(tr("Zuletzt gesehen", "Last watched"), "DatePlayed", true),
        Sort(tr("Altersfreigabe", "Age rating"), "OfficialRating", false),
        Sort(tr("Zufällig", "Random"), "Random", false),
    )
    private val filters = listOf(
        "" to tr("Alle", "All"), "IsUnplayed" to tr("Ungesehen", "Unwatched"), "IsPlayed" to tr("Gesehen", "Watched"), "IsFavorite" to tr("Favoriten", "Favorites"), "IsResumable" to tr("Begonnen", "In progress"),
    )
    private val saved = if (memory.isEmpty()) null else Shelf.read("raster-${Api.userId}-$memory")
    private var sort = sorts.firstOrNull { it.by == (start ?: saved?.text("sort")) } ?: sorts[0]
    private var down = if (start != null || saved == null) sort.down else saved.optBoolean("down")
    private var filter = (if (start != null) "" else saved?.text("filter").orEmpty()).let { known -> if (filters.any { it.first == known }) known else "" }
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val grid: VerticalGridView = object : VerticalGridView(tv) {
        /** Aus der obersten Zeile geht es hinauf zu Sortierung und A–Z. */
        override fun focusSearch(focused: View?, direction: Int): View? =
            if (direction == View.FOCUS_UP && selectedPosition < this@LibraryPage.columns) order else super.focusSearch(focused, direction)
    }
    private val cards = Cards()
    private val count = label(tv, 14f, Look.now.soft)
    private val empty = label(tv, 16f, Look.now.soft).apply { text = tr("Hier ist nichts zu finden.", "Nothing to see here."); visibility = View.GONE }
    private val order = Pill(tv, R.drawable.i_sort, sort.name) { chooseSort() }
    private val way = Pill(tv, R.drawable.i_up, "", hint = tr("Reihenfolge umkehren", "Reverse order")) { down = !down; restart(true) }
    private val some: Pill = Pill(tv, 0, "") { tv.choose(tr("Filter", "Filter"), filters.map { it.second }, filters.indexOfFirst { it.first == filter }) { filter = filters[it].first; grid.selectedPosition = 0; restart(true) } }
    private val letter = Pill(tv, 0, "A–Z") { chooseLetter() }
    private val mix = Pill(tv, R.drawable.i_shuffle, "", hint = tr("Zufällig abspielen", "Shuffle")) { playAll(true) }
    private val whole = Pill(tv, R.drawable.i_play, "", hint = tr("Alle abspielen", "Play all")) { playAll(false) }

    /** Schon geladene Ausschnitte. */
    private val parts = HashMap<Int, List<Item>>()
    private val asked = HashSet<Int>()

    /** Nur die Nummern aller Titel, wenn die Reihenfolge oder die Auswahl hier entsteht (Filmreihen, Kinderansicht). */
    @Volatile
    private var ids: List<String>? = null
    private var total = 0
    private var loaded = false
    private var run = 0
    private var stale = false
    private var visible = false

    /** Ein Titel dieser Liste gibt dem Hintergrund seine Farben. */
    private var mood: Item? = null
    private val paintMood = Runnable { if (visible) tv.stage.show(mood, false) }

    init {
        val bar = row(tv)
        val tools = row(tv)
        bar.clipChildren = false
        tools.clipChildren = false
        bar.addView(label(tv, 24f, Look.now.text, true).apply { text = title }, LinearLayout.LayoutParams(WRAP, WRAP))
        bar.put(count, start = 12.dp)
        tabs?.into(bar)
        val one = bar.childCount <= 2
        val line = if (one) bar else tools
        listOf(order, way, some, letter, mix, whole).forEachIndexed { at, pill ->
            (pill.parent as? ViewGroup)?.removeView(pill)
            line.put(pill, WRAP, 36.dp, start = if (at > 0) 8.dp else if (one) 24.dp else 0)
        }
        grid.setNumColumns(columns)
        grid.settle(6.dp)
        grid.setPadding(8.dp, 8.dp, 8.dp, 60.dp)
        grid.horizontalSpacing = 14.dp
        grid.verticalSpacing = 14.dp
        grid.setItemViewCacheSize(columns * 2)
        grid.recycledViewPool.setMaxRecycledViews(0, columns * 6)
        grid.adapter = cards
        val top = if (one) 84.dp else 126.dp
        frame.put(grid, top = top)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        if (!one) frame.put(tools, MATCH, 44.dp, left = 8.dp, top = 78.dp)
        frame.put(empty, WRAP, WRAP, left = 8.dp, top = top + 26.dp)
        restart(false)
    }

    override fun focus() = if (total > 0) grid.requestFocus() else loaded && order.requestFocus()

    override fun shown() {
        visible = true
        tv.stage.show(mood, false)
        if (stale) refresh()
    }

    override fun hidden() {
        visible = false
    }

    /** Von weiter unten führt „Zurück“ erst an den Anfang. */
    override fun back(): Boolean {
        if (!grid.hasFocus() || grid.selectedPosition < columns * 2) return false
        grid.selectedPosition = 0
        return true
    }

    /** Nach dem Abspielen oder Merken: den sichtbaren Teil neu holen, die Stelle bleibt. */
    override fun refresh() {
        stale = !visible
        if (stale) return
        val around = grid.selectedPosition.coerceAtLeast(0) / PART
        parts.keys.retainAll { it == around }
        asked.clear()
        if (filter.isNotEmpty()) ids = null
        ask(around)
    }

    private fun restart(keep: Boolean) {
        run++
        parts.clear()
        asked.clear()
        ids = null
        order.set(R.drawable.i_sort, sort.name)
        way.set(if (down) R.drawable.i_down else R.drawable.i_up, "", if (down) tr("Absteigend", "Descending") else tr("Aufsteigend", "Ascending"))
        some.set(if (filter.isEmpty()) 0 else R.drawable.i_check, filters.first { it.first == filter }.second)
        letter.visibility = if (sort.by == "SortName" && !down && !Kids.active) View.VISIBLE else View.GONE
        way.visibility = if (sort.by == "Random") View.GONE else View.VISIBLE
        if (keep && memory.isNotEmpty()) {
            val state = JSONObject().put("sort", sort.by).put("down", down).put("filter", filter)
            work.execute { Shelf.write("raster-${Api.userId}-$memory", state) }
        }
        ask(0)
    }

    private fun wanted(): Array<Pair<String, Any?>> = arrayOf("Recursive" to true, "Filters" to filter.ifEmpty { null }, *query)

    private fun sorted(): Array<Pair<String, Any?>> {
        val way = if (down) "Descending" else "Ascending"
        return if (sort.by == "SortName" || sort.by == TOGETHER) arrayOf("SortBy" to "SortName", "SortOrder" to if (sort.by == TOGETHER) "Ascending" else way)
        else arrayOf("SortBy" to "${sort.by},SortName", "SortOrder" to "$way,Ascending")
    }

    private fun ask(part: Int) {
        if (!asked.add(part)) return
        val mine = run
        // Zufällig und stückweise geladen kämen Titel doppelt vor: auch dann erst alle Nummern holen.
        val own = path == "Items" && (Kids.active || sort.by == TOGETHER || sort.by == "Random")
        val first = part == 0 && total == 0
        background({
            if (own) {
                val list = ids ?: run {
                    val slim = Kids.filter(Api.page(path, *wanted(), *sorted(), "Fields" to "ProviderIds,SortName", "EnableImages" to false, "EnableUserData" to false).list("Items").map(::Item))
                    (if (sort.by == TOGETHER) together(slim, down) else slim).map { it.id }.also { ids = it }
                }
                Api.byIds(list.drop(part * PART).take(PART)) to list.size
            } else {
                val answer = Api.page(path, *wanted(), *sorted(), "StartIndex" to part * PART, "Limit" to PART, "EnableTotalRecordCount" to true)
                Titles.apply(answer.list("Items").map(::Item)) to answer.optInt("TotalRecordCount")
            }
        }) { answer ->
            if (mine != run) return@background
            val (items, size) = answer.getOrElse {
                asked.remove(part)
                return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding."))
            }
            parts[part] = items
            loaded = true
            count.text = "$size"
            empty.visibility = if (size == 0) View.VISIBLE else View.GONE
            if (size != total) {
                total = size
                cards.notifyDataSetChanged()
            } else cards.notifyItemRangeChanged(part * PART, items.size, Unit)
            if (mood == null && Look.now.colorful) {
                mood = items.filter { it.backdrop(320, 180) != null }.randomOrNull()
                // Erst die Karten, dann die Farben.
                if (mood != null) view.postDelayed(paintMood, 700)
            }
            if (first || total == 0) {
                tv.claim(this)
                Clock.note("Bibliothek geladen")
            }
        }
    }

    private fun chooseSort() = tv.choose(tr("Sortieren", "Sort by"), sorts.map { it.name }, sorts.indexOf(sort)) { at ->
        sort = sorts[at]
        down = sort.down
        grid.selectedPosition = 0
        restart(true)
    }

    /** Springt an die Stelle: so viele Titel, wie vor dem Buchstaben kommen. */
    private fun chooseLetter() {
        val letters = listOf("#") + ('A'..'Z').map { "$it" }
        tv.choose(tr("Springe zu", "Jump to"), letters, -1) { at ->
            if (at == 0) {
                grid.selectedPosition = 0
                grid.requestFocus()
                return@choose
            }
            val mine = run
            background({ Api.page(path, *wanted(), "NameLessThan" to letters[at], "Limit" to 0, "EnableTotalRecordCount" to true).optInt("TotalRecordCount") }) { answer ->
                val place = answer.getOrNull() ?: return@background
                if (mine != run || total == 0) return@background
                grid.selectedPosition = place.coerceAtMost(total - 1)
                grid.requestFocus()
            }
        }
    }

    private fun playAll(random: Boolean) = tv.playList {
        val order = if (random) arrayOf<Pair<String, Any?>>("SortBy" to "Random") else sorted()
        val known = ids
        val found = if (random || known == null) Api.items(path, *wanted(), *order, "Limit" to Kids.more(200)) else Api.byIds(known.take(200))
        // Serien, Alben und Sammlungen selbst laufen nicht: ihre Folgen, Titel und Teile nehmen.
        if (found.none { it.type in setOf("Series", "MusicAlbum", "BoxSet", "MusicArtist", "Folder", "Playlist") }) found
        else Api.items(
            "Items", "ParentId" to (query.firstOrNull { it.first == "ParentId" }?.second), "Recursive" to true,
            "IncludeItemTypes" to if (kind == Kind.SQUARE) "Audio" else if (types.contains("Series")) "Episode" else "Movie,Episode,Video", "SortBy" to if (random) "Random" else "SortName", "Limit" to Kids.more(200),
        )
    }

    private inner class Cards : RecyclerView.Adapter<CardAdapter.Holder>() {
        private val w = ((tv.resources.displayMetrics.widthPixels - 60.dp - 40.dp) - (columns - 1) * 14.dp) / columns
        private val h = when (kind) {
            Kind.WIDE -> w * 9 / 16
            Kind.SQUARE -> w
            else -> w * 3 / 2
        }

        private fun item(at: Int): Item? {
            val part = at / PART
            return parts[part]?.getOrNull(at % PART) ?: null.also { if (part !in parts) ask(part) }
        }

        override fun getItemCount() = total

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): CardAdapter.Holder {
            val holder = CardAdapter.Holder(CardView(parent.context, kind, w, h, false))
            // Hier steht kein Titel über den Karten, also gehört er darauf.
            holder.card.titled = !Look.now.untitled
            holder.card.hearts = true
            fun at() = holder.bindingAdapterPosition.takeIf { it >= 0 }?.let(::item)
            holder.card.setOnClickListener { at()?.let { tv.open(it, null) } }
            holder.card.setOnLongClickListener { at()?.let { tv.menu(it) } != null }
            return holder
        }

        override fun onBindViewHolder(holder: CardAdapter.Holder, position: Int) {
            holder.card.bind(item(position))
            // Den nächsten Ausschnitt holen, bevor man dort ist.
            val ahead = position + columns * 3
            if (ahead < total && ahead / PART !in parts) ask(ahead / PART)
        }

        // Dieselbe Karte weiterverwenden, sonst verlöre sie beim Nachladen die Auswahl.
        override fun onBindViewHolder(holder: CardAdapter.Holder, position: Int, payloads: MutableList<Any>) = onBindViewHolder(holder, position)
    }
}
