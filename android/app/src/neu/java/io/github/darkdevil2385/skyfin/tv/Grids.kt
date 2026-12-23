package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.leanback.widget.VerticalGridView
import org.json.JSONObject

/** Reiter über einer Bibliothek: Titel, Sammlungen, Genres, Studios. */
class Tabs(private val tv: TvActivity, private val library: JSONObject, private val now: String, private val menu: String? = null) {
    private val names = when (library.text("CollectionType")) {
        "movies" -> listOf("library" to tr("Bibliothek", "Library"), "collections" to tr("Sammlungen", "Collections"), "genres" to "Genres")
        "tvshows" -> listOf("library" to tr("Bibliothek", "Library"), "genres" to "Genres", "studios" to "Studios")
        "music" -> (if (menu == "music" && !Config.flag("musicMine", true)) emptyList() else if (library.text("Id").isEmpty()) listOf("mine" to tr("Meine Musik", "My music")) else listOf("library" to tr("Alben", "Albums"), "artists" to tr("Interpreten", "Artists"), "playlists" to "Playlists", "genres" to "Genres")) +
            // Im Bereich „Musik“ kommen Radio, Podcasts und Spotify dazu.
            (if (menu == "music" && Config.flag("radio")) listOf("radio" to "Radio") else emptyList()) +
            (if (menu == "music" && Config.flag("podcasts")) listOf("podcasts" to "Podcasts") else emptyList()) +
            (if (menu == "music" && Spotify.available) listOf("spotify" to "Spotify") else emptyList())
        else -> emptyList()
    }

    fun into(bar: LinearLayout) = names.forEachIndexed { at, (key, name) ->
        bar.put(Pill(tv, 0, name, key == now) { if (key != now) tv.top(page(tv, library, key, menu)) }, WRAP, 36.dp, start = if (at == 0) 22.dp else 8.dp)
    }

    companion object {
        /** Was der Administrator im Bereich „Musik“ eingeschaltet hat („musicParts“ in skyfin.js). */
        val music get() = listOfNotNull(
            "mine".takeIf { Config.flag("musicMine", true) }, "radio".takeIf { Config.flag("radio") },
            "podcasts".takeIf { Config.flag("podcasts") }, "spotify".takeIf { Spotify.available },
        )

        /** [menu]: Menüeintrag, zu dem die Seite gehört, wenn es nicht die Bibliothek selbst ist (Bereich „Musik“). */
        fun page(tv: TvActivity, library: JSONObject, tab: String = "library", menu: String? = null): Page {
            val id = library.text("Id")
            val name = library.text("Name")
            val type = library.text("CollectionType")
            val tabs = Tabs(tv, library, tab, menu)
            @Suppress("NAME_SHADOWING") val menu = menu ?: key(id)
            val from = "ParentId" to id
            return when {
                type == "livetv" -> LivePage(tv, name, menu)
                tab == "radio" -> RadioPage(tv, name, tabs)
                tab == "podcasts" -> PodcastPage(tv, name, tabs)
                tab == "spotify" -> SpotifyPage(tv, name, tabs)
                tab == "mine" -> MusicEmptyPage(tv, tabs)
                tab == "collections" -> LibraryPage(tv, name, menu, "IncludeItemTypes" to "BoxSet", tabs = tabs, memory = "sammlungen")
                tab == "playlists" -> LibraryPage(tv, name, menu, "IncludeItemTypes" to "Playlist", "MediaTypes" to "Audio", tabs = tabs, kind = Kind.SQUARE, memory = "$menu-playlists")
                tab == "artists" -> LibraryPage(tv, name, menu, from, tabs = tabs, kind = Kind.SQUARE, path = "Artists/AlbumArtists", memory = "$menu-interpreten")
                tab == "genres" || tab == "studios" -> FacetPage(tv, name, menu, tabs, if (tab == "genres") "Genres" else "Studios", id, mapOf("movies" to "Movie", "tvshows" to "Series", "music" to "MusicAlbum")[type])
                type == "music" -> LibraryPage(tv, name, menu, from, "IncludeItemTypes" to "MusicAlbum", tabs = tabs, kind = Kind.SQUARE)
                type == "playlists" -> LibraryPage(tv, name, menu, from, "IncludeItemTypes" to "Playlist", kind = Kind.SQUARE)
                type == "movies" || type == "tvshows" || type == "boxsets" -> LibraryPage(tv, name, menu, from, "IncludeItemTypes" to (mapOf("movies" to "Movie", "tvshows" to "Series")[type] ?: "BoxSet"), tabs = tabs)
                type == "musicvideos" -> LibraryPage(tv, name, menu, from, "IncludeItemTypes" to "MusicVideo", kind = Kind.WIDE)
                // Fotos, eigene Videos und gemischte Ordner: so, wie sie abgelegt sind.
                else -> LibraryPage(tv, name, menu, from, "Recursive" to false, kind = if (type == "homevideos" || type == "photos") Kind.WIDE else Kind.POSTER)
            }
        }
    }
}

/**
 * Nach Name, aber Teile einer Filmreihe stehen zusammen und in der Reihenfolge ihres Erscheinens („orderBySeries“ in skyfin.js).
 * Die Reihe steht dort im Alphabet, wo die meisten ihrer Teile stehen.
 */
fun together(items: List<Item>, down: Boolean): List<Item> {
    fun sort(item: Item) = item.json.text("SortName").ifEmpty { item.name }.lowercase()
    fun released(item: Item) = item.json.text("PremiereDate").ifEmpty { "${item.year ?: 9999}" }
    fun word(name: String) = name.split(Regex("[\\s:,-]+"))[0]
    val parent = HashMap<String, String>()
    fun find(key: String): String {
        var root = key
        while (true) {
            val next = parent.getOrPut(root) { root }
            if (next == root) break
            root = next
        }
        parent[key] = root
        return root
    }
    val remakes = Config.flag("groupRemakes", true)
    items.forEach { item ->
        val set = Movies.number(item.json, "TmdbCollection")
        listOfNotNull("c:$set".takeIf { set.isNotEmpty() }, "n:${item.name.trim().lowercase()}".takeIf { remakes }).forEach { parent[find(it)] = find("i:${item.id}") }
    }
    val blocks = items.groupBy { find("i:${it.id}") }.values.map { all ->
        if (all.size < 2) return@map sort(all[0]) to all
        val names = all.map(::sort)
        val top = names.groupingBy(::word).eachCount().entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })[0].key
        names.filter { word(it) == top }.min() to all.sortedWith(compareBy(::released, ::sort))
    }.sortedBy { it.first }
    return (if (down) blocks.reversed() else blocks).flatMap { it.second }
}

/** Genres oder Studios einer Bibliothek als Raster. */
class FacetPage(tv: TvActivity, title: String, override val tab: String, tabs: Tabs, kind: String, parent: String, types: String?) : Page(tv) {
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val bar = row(tv)
    private val grid = Grid(tv, 4) { bar.getChildAt(1) }
    private var full = false

    init {
        bar.clipChildren = false
        bar.addView(label(tv, 24f, Look.now.text, true).apply { text = title }, LinearLayout.LayoutParams(WRAP, WRAP))
        tabs.into(bar)
        val w = ((tv.resources.displayMetrics.widthPixels - 100.dp) - 3 * 14.dp) / 4
        val cards = CardAdapter(Kind.GENRE, w, w * 9 / 16, tv)
        grid.adapter = cards
        frame.put(grid, top = 84.dp)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        background({ Facets.load(kind, parent, types) }) { answer ->
            val items = answer.getOrNull() ?: return@background tv.toast(tr("Der Server antwortet nicht.", "The server is not responding."))
            cards.items = items
            cards.notifyDataSetChanged()
            full = items.isNotEmpty()
            tv.claim(this)
            work.execute { runCatching { Facets.dress(items) { item -> main.post { cards.notifyItemChanged(items.indexOf(item), Unit) } } } }
        }
    }

    override fun focus() = full && grid.requestFocus()
    override fun shown() = tv.stage.show(null, false)
}

/** Raster mit fester Spaltenzahl. Aus der obersten Zeile geht es hinauf zu [above]. */
@SuppressLint("ViewConstructor")
class Grid(context: Context, columns: Int, private val above: () -> View?) : VerticalGridView(context) {
    /** Spaltenzahl; die Suche nach Sendern hat neben der Tastatur weniger. */
    var columns = columns
        set(value) {
            field = value
            setNumColumns(value)
        }

    init {
        setNumColumns(columns)
        settle(6.dp)
        setPadding(8.dp, 8.dp, 8.dp, 60.dp)
        horizontalSpacing = 14.dp
        verticalSpacing = 14.dp
    }

    override fun focusSearch(focused: View?, direction: Int): View? =
        if (direction == View.FOCUS_UP && selectedPosition < columns) above() ?: super.focusSearch(focused, direction) else super.focusSearch(focused, direction)
}
