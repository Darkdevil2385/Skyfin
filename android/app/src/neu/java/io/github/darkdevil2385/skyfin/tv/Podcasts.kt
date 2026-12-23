package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONArray
import org.json.JSONObject
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Locale

/** Podcasts vom Plugin (Verzeichnis von Apple); gespielt wird direkt vom Anbieter. Die Stelle merkt sich der Server. */
object Podcasts {
    /** In der Kinderansicht sagt die App dem Server dazu, dass nur Kinderpodcasts gefragt sind. */
    val child get() = "kids" to (if (Kids.active) 1 else null)

    /** Was in dieser Sitzung gehört wurde: Stelle in Sekunden, -1 für „gehört“. Gilt vor dem, was eine ältere Liste sagt. */
    private val heard = HashMap<String, Long>()

    var speed: Float
        get() = Api.app.getSharedPreferences("podcasts", Context.MODE_PRIVATE).getFloat("speed", 1f)
        set(value) = Api.app.getSharedPreferences("podcasts", Context.MODE_PRIVATE).edit().putFloat("speed", value).apply()
    val speeds = listOf(0.8f, 1f, 1.25f, 1.5f, 1.75f, 2f)
    fun name(speed: Float) = (if (speed % 1f == 0f) "${speed.toInt()}" else "$speed").let { if (Texts.language == "de") it.replace('.', ',') else it } + "×"

    /** Eine Folge als Eintrag für Liste und Musikplayer. [entry]: {show, episode, position, done}. */
    fun item(entry: JSONObject): Item {
        val show = entry.optJSONObject("show") ?: JSONObject()
        val episode = entry.optJSONObject("episode") ?: JSONObject()
        return Item(
            JSONObject().put("Id", "podcast-" + episode.text("id")).put("Name", episode.text("title")).put("Type", Music.PODCAST)
                .put("RunTimeTicks", episode.optLong("length") * 10_000_000).put("Artists", JSONArray().put(show.text("name")))
                .put("show", show).put("episode", episode).put("skyfinPicture", episode.text("image").ifEmpty { show.text("image") })
                .put("position", entry.optLong("position")).put("done", entry.optBoolean("done"))
        )
    }

    fun position(item: Item): Long = heard[item.id]?.coerceAtLeast(0) ?: item.json.optLong("position")
    fun done(item: Item): Boolean = heard[item.id]?.let { it < 0 } ?: item.json.optBoolean("done")
    fun forget() = heard.clear()

    /** Merkt die Stelle und gibt zurück, was der Server dazu erfahren soll. */
    fun note(item: Item, seconds: Long, length: Long, done: Boolean): JSONObject {
        heard[item.id] = if (done) -1 else seconds
        val episode = item.json.getJSONObject("episode")
        if (length > 0) episode.put("length", length)
        return JSONObject().put("show", item.json.getJSONObject("show")).put("episode", episode).put("position", if (done) 0 else seconds).put("done", done)
    }

    fun date(item: Item): String = runCatching {
        DateFormat.getDateInstance(DateFormat.MEDIUM, Texts.locale).format(SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(item.json.getJSONObject("episode").text("date").take(10))!!)
    }.getOrDefault("")

    fun span(seconds: Long) = if (seconds <= 0) "" else duration(maxOf(60, seconds) * 10_000_000)

    fun play(tv: TvActivity, item: Item) = tv.listenPodcast(item)
}

/** Eine Folge in der Liste: Bild, Titel, wann und wie lang, und wie weit man ist. */
@SuppressLint("ViewConstructor")
class EpisodeRow(context: Context) : LinearLayout(context) {
    private val look = Look.now
    private val cover = Cover(context, 48.dp, 8f.dp, R.drawable.i_podcast)
    private val mark = ImageView(context).apply { isDuplicateParentStateEnabled = true }
    private val name = label(context, 15f, look.text, true).apply { isDuplicateParentStateEnabled = true }
    private val facts = label(context, 12f, look.soft).apply { isDuplicateParentStateEnabled = true }
    private val line = Progress(context)

    init {
        gravity = Gravity.CENTER_VERTICAL
        isFocusable = true
        isClickable = true
        isLongClickable = true
        background = buttonBack(0, 10f.dp)
        setPadding(8.dp, 0, 16.dp, 0)
        put(cover, 48.dp, 48.dp)
        val words = column(context)
        words.isDuplicateParentStateEnabled = true
        words.put(name, MATCH)
        words.put(facts, MATCH, top = 3.dp)
        words.put(line, 200.dp, 3.dp, top = 5.dp)
        addView(words, LayoutParams(0, WRAP, 1f).apply { marginStart = 14.dp })
        put(mark, 20.dp, 20.dp, start = 14.dp)
        facts.setTextColor(buttonText(look.soft))
    }

    fun bind(item: Item, named: Boolean) {
        cover.set(item)
        name.text = item.name
        update(item, named)
    }

    fun update(item: Item, named: Boolean) {
        val current = Music.now?.id == item.id
        val done = Podcasts.done(item)
        val length = item.json.getJSONObject("episode").optLong("length")
        val at = Podcasts.position(item)
        name.setTextColor(buttonText(if (current) look.accentShown else if (done) look.soft else look.text))
        facts.text = listOf(
            if (named) item.artists else "", Podcasts.date(item),
            if (done) tr("Gehört", "Played") else if (at > 0 && length > 0) Podcasts.span(length - at).let { tr("noch $it", "$it left") } else Podcasts.span(length),
        ).filter { it.isNotEmpty() }.joinToString(" · ")
        line.visibility = if (at > 0 && length > 0) View.VISIBLE else View.GONE
        line.share = if (length > 0) at.toFloat() / length else 0f
        mark.setImageResource(if (current) R.drawable.i_sound else R.drawable.i_check)
        mark.visibility = if (current || done) View.VISIBLE else View.INVISIBLE
        mark.imageTintList = buttonText(if (current) look.accentShown else look.soft)
        contentDescription = "${item.name}, ${facts.text}"
    }
}

/** Dünner Strich: wie weit man ist. */
class Progress(context: Context) : FrameLayout(context) {
    private val fill = View(context)
    var share = 0f
        set(value) {
            field = value.coerceIn(0f, 1f)
            requestLayout()
        }

    init {
        background = box(fade(Look.now.text, 0.2f), 3f.dp)
        fill.background = box(Look.now.accentShown, 3f.dp)
        put(fill)
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = fill.layout(0, 0, ((r - l) * share).toInt(), b - t)
}

/** Reiter „Podcasts“ im Bereich „Musik“: weiterhören, abonnieren, stöbern, suchen. */
class PodcastPage(tv: TvActivity, title: String, tabs: Tabs) : Page(tv) {
    override val tab = "music"
    private val look = Look.now
    private val frame = FrameLayout(tv)
    override val view: View = frame
    private val bar = row(tv)
    private val body = FrameLayout(tv)
    private val high = tv.resources.displayMetrics.heightPixels - 84.dp
    private val cover = Cover(tv, NowBox.HEIGHT.dp - 36.dp, 14f.dp, R.drawable.i_podcast)
    private val time = FrameLayout(tv)
    private val seek = SeekBar(tv, dark = true).apply { id = View.generateViewId() }
    private val since = label(tv, 11f, Color.WHITE)
    private val length = label(tv, 11f, Color.WHITE)
    private val hero = NowBox(tv, true, cover, time, 14f.dp)
    private val sheet: Sheet = Sheet(tv, SHIFT) { focused ->
        when {
            hero.hasFocus() -> false
            grid.hasFocus() -> grid.line(focused, grid.columns) > 0 || searching
            list.hasFocus() -> inside != null || list.line(focused, 1) > 0
            head.hasFocus() || keyboard.hasFocus() -> true
            else -> if (inside != null || searching) null else false
        }
    }
    private val back = Round(tv, R.drawable.i_replay10, tr("10 Sekunden zurück", "Back 10 seconds")) { Music.previous() }
    private val toggle: Round = Round(tv, R.drawable.i_play, tr("Abspielen", "Play"), main = true) { if (Music.talk) Music.toggle() else episode?.let { Podcasts.play(tv, it) } }
    private val ahead = Round(tv, R.drawable.i_forward30, tr("30 Sekunden vor", "Forward 30 seconds")) { Music.next() }
    private val pace: Pill = Pill(tv, R.drawable.i_clock, Podcasts.name(Podcasts.speed), hint = tr("Tempo", "Speed")) {
        tv.choose(tr("Tempo", "Speed"), Podcasts.speeds.map(Podcasts::name), Podcasts.speeds.indexOf(Podcasts.speed)) { Music.pace(Podcasts.speeds[it]); paint() }
    }
    private val source = Pill(tv, R.drawable.i_podcast, tr("Zum Podcast", "Go to podcast")) { episode?.let { open(it.json.getJSONObject("show")) } }

    private val strip = HorizontalScrollView(tv)
    private val chips = row(tv)
    private val pills = ArrayList<Pill>()
    private val width = (tv.resources.displayMetrics.widthPixels - 100.dp - 5 * 14.dp) / 6
    private val grid = Grid(tv, 6) { pills[at] }
    private val list = Grid(tv, 1) { if (inside != null) headFollow else pills[at] }
    private val shows = Shows()
    private val episodes = Episodes()
    private val head = row(tv)
    private val headCover = Cover(tv, 84.dp, 10f.dp, R.drawable.i_podcast)
    private val headName = label(tv, 20f, look.text, true)
    private val headBy = label(tv, 13f, look.soft)
    private val headText = label(tv, 12f, look.soft, lines = 2)
    private val headFollow: Pill = Pill(tv, R.drawable.i_add, tr("Abonnieren", "Subscribe")) { follow() }
    private val keyboard = Keyboard(tv) { later() }
    private val hint = label(tv, 16f, look.soft, lines = 4)
    private val spinner = ProgressBar(tv)

    private var at = 0
    private var run = 0
    private var from = 0
    private var fresh = true

    /** Der geöffnete Podcast und ob er abonniert ist. */
    private var inside: JSONObject? = null
    private var subscribed = false
    private val searching get() = inside == null && parts[at].first == "search"

    /** Gerade läuft diese Folge, sonst die zuletzt gehörte zum Weiterhören. */
    private val episode: Item? get() = Music.now?.takeIf { Music.talk } ?: recent
    private var recent: Item? = null
    private val ask = Runnable { search() }
    private val follow: () -> Unit = { paint() }
    private val beat = object : Runnable {
        override fun run() {
            move()
            main.postDelayed(this, 500)
        }
    }

    private val parts: List<Triple<String, String, Int>> = listOf(
        Triple("resume", tr("Weiterhören", "Continue listening"), R.drawable.i_clock), Triple("mine", tr("Meine Podcasts", "My podcasts"), R.drawable.i_heart),
        Triple("new", tr("Neue Folgen", "New episodes"), R.drawable.i_new), Triple("top", tr("Beliebt", "Popular"), R.drawable.i_star), Triple("search", tr("Suchen", "Search"), R.drawable.i_search),
    ) + if (Kids.active) emptyList() else listOf(
        tr("Nachrichten", "News") to "1489", "Comedy" to "1303", "True Crime" to "1488", tr("Gesellschaft", "Society") to "1324", tr("Wissenschaft", "Science") to "1533",
        tr("Geschichte", "History") to "1487", tr("Hörspiele", "Audio dramas") to "1483", tr("Sport", "Sports") to "1545", tr("Wirtschaft", "Business") to "1321",
        tr("Technik", "Technology") to "1318", tr("Gesundheit", "Health") to "1512", tr("Film und Fernsehen", "Film and TV") to "1309", tr("Kinder", "Kids") to "1305",
    ).map { Triple(it.second, it.first, 0) }

    init {
        bar.clipChildren = false
        bar.addView(label(tv, 24f, look.text, true).apply { text = title }, LinearLayout.LayoutParams(WRAP, WRAP))
        tabs.into(bar)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        frame.put(body, MATCH, high, top = 84.dp)
        body.put(sheet, MATCH, high + SHIFT)

        time.put(seek, MATCH, 20.dp)
        time.put(since, WRAP, WRAP, left = 8.dp, top = 21.dp)
        time.put(length, WRAP, WRAP, Gravity.TOP or Gravity.END, top = 21.dp, right = 8.dp)
        listOf(back, toggle, ahead).forEachIndexed { at, one -> hero.controls.put(one, one.size, one.size, start = if (at == 0) 0 else 8.dp) }
        hero.controls.put(pace.white(), WRAP, 38.dp, start = 16.dp)
        hero.controls.put(source.white(), WRAP, 38.dp, start = 8.dp)
        hero.controls.fence()

        chips.clipChildren = false
        chips.setPadding(8.dp, 4.dp, 40.dp, 4.dp)
        parts.forEachIndexed { index, (_, name, icon) ->
            val pill = Pill(tv, icon, name) { choose(index) }
            pills.add(pill)
            chips.addView(pill, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
        }
        chips.fence()
        strip.isHorizontalScrollBarEnabled = false
        strip.clipChildren = false
        strip.addView(chips)
        (pills + listOf(pace, source, headFollow, bar.getChildAt(bar.childCount - 1))).forEach { if (it.id == View.NO_ID) it.id = View.generateViewId() }

        grid.adapter = shows
        list.adapter = episodes
        list.verticalSpacing = 2.dp
        list.cut()
        head.clipChildren = false
        head.put(headCover, 84.dp, 84.dp)
        val about = column(tv)
        about.put(headName, MATCH)
        about.put(headBy, MATCH, top = 3.dp)
        about.put(headText, MATCH, top = 5.dp)
        head.addView(about, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 14.dp; marginEnd = 16.dp })
        head.addView(headFollow)
        headFollow.nextFocusLeftId = headFollow.id
        headFollow.nextFocusRightId = headFollow.id
        keyboard.hint = tr("Podcasts suchen", "Search podcasts")

        sheet.put(hero, MATCH, NowBox.HEIGHT.dp, left = 8.dp, right = 34.dp)
        sheet.put(strip, MATCH, 44.dp, top = SHIFT)
        sheet.put(grid, MATCH, high - 44.dp, top = SHIFT + 44.dp)
        sheet.put(list, MATCH, high - 44.dp, top = SHIFT + 44.dp, right = 30.dp)
        sheet.put(head, MATCH, 88.dp, left = 8.dp, top = SHIFT + 46.dp, right = 34.dp)
        sheet.put(keyboard, WRAP, WRAP, left = 8.dp, top = SHIFT + 52.dp)
        sheet.put(hint, 560.dp, WRAP)
        sheet.put(spinner, 36.dp, 36.dp)
        listOf(head, list, keyboard, hint, spinner).forEach { it.visibility = View.GONE }

        // Hoch und runter der Reihe nach: Reiter, Zeitleiste, Knöpfe, Auswahl.
        val tab = bar.getChildAt(bar.childCount - 1)
        tab.nextFocusRightId = tab.id
        for (i in 0 until bar.childCount) bar.getChildAt(i).nextFocusDownId = toggle.id
        seek.nextFocusUpId = tab.id
        seek.nextFocusDownId = toggle.id
        for (i in 0 until chips.childCount) chips.getChildAt(i).nextFocusUpId = toggle.id
        aim()
        paint()
        background({ Api.get("Skyfin/podcasts/mine") }) { answer ->
            val mine = answer.getOrNull()
            val resume = mine?.list("resume").orEmpty()
            recent = resume.firstOrNull()?.let(Podcasts::item)
            paint()
            choose(if (resume.isNotEmpty()) 0 else if (mine?.list("shows").orEmpty().isNotEmpty()) 1 else 3)
        }
    }

    private fun aim() {
        headFollow.nextFocusUpId = pills[at].id
        for (i in 0 until hero.controls.childCount) hero.controls.getChildAt(i).apply {
            nextFocusUpId = if (time.visibility == View.VISIBLE) seek.id else bar.getChildAt(bar.childCount - 1).id
            nextFocusDownId = pills[at].id
        }
    }

    override fun focus(): Boolean {
        if (fresh) return false
        if (searching && shows.items.isEmpty()) return keyboard.focus()
        val place = if (list.visibility == View.VISIBLE) list else grid
        return (place.adapter!!.itemCount > 0 && place.requestFocus()) || pills[at].requestFocus()
    }

    override fun shown() {
        tv.stage.show(null, false)
        Music.listen(follow)
        paint()
        main.removeCallbacks(beat)
        main.post(beat)
    }

    override fun hidden() {
        Music.forget(follow)
        main.removeCallbacks(beat)
        main.removeCallbacks(ask)
    }

    override fun key(event: KeyEvent) = searching && keyboard.key(event)

    override fun back(): Boolean {
        if (inside != null) {
            inside = null
            // Bei den Listen könnte sich etwas geändert haben; Kacheln stehen noch so da wie vorher.
            if (parts[at].first in setOf("resume", "new", "mine") || shows.items.isEmpty()) {
                pills[at].requestFocus()
                choose(at)
                return true
            }
            run++
            arrange()
            grid.selectedPosition = from
            return grid.requestFocus() || pills[at].requestFocus()
        }
        return searching && grid.hasFocus() && keyboard.focus()
    }

    /** Eine Folge wurde gestartet: den Player zeigen. */
    fun playing() {
        if (list.hasFocus()) toggle.requestFocus()
        paint()
    }

    private fun paint() {
        val one = episode
        val on = Music.talk && Music.playing
        val known = one != null
        cover.set(one)
        val (light, tag) = if (on) NowBox.RED to tr("LÄUFT", "PLAYING") else if (Music.talk) NowBox.GRAY to tr("PAUSIERT", "PAUSED") else NowBox.GRAY to if (known) tr("WEITERHÖREN", "CONTINUE LISTENING") else tr("BEREIT", "READY")
        hero.words(tag, light, one?.name ?: "Podcasts", one?.artists ?: tr("Wähle unten einen Podcast.", "Pick a podcast below."), one?.let(Podcasts::date).orEmpty())
        toggle.set(if (on) R.drawable.i_pause else R.drawable.i_play, if (on) tr("Pause", "Pause") else tr("Abspielen", "Play"))
        // Ohne etwas zum Weiterhören gibt es nichts zu steuern.
        val visible = if (Music.talk) View.VISIBLE else View.GONE
        if (!Music.talk && (back.isFocused || ahead.isFocused || seek.isFocused)) toggle.requestFocus()
        listOf(back, ahead).forEach { it.visibility = visible }
        time.visibility = if (known) View.VISIBLE else View.INVISIBLE
        seek.isFocusable = Music.talk
        toggle.visibility = if (known) View.VISIBLE else View.GONE
        source.visibility = toggle.visibility
        pace.visibility = toggle.visibility
        pace.set(R.drawable.i_clock, Podcasts.name(Podcasts.speed), tr("Tempo", "Speed"))
        for (i in 0 until bar.childCount) bar.getChildAt(i).nextFocusDownId = if (known) toggle.id else pills[at].id
        for (i in 0 until chips.childCount) chips.getChildAt(i).nextFocusUpId = if (known) toggle.id else bar.getChildAt(bar.childCount - 1).id
        aim()
        move()
        for (i in 0 until list.childCount) (list.getChildAt(i) as? EpisodeRow)?.let { row -> episodes.items.getOrNull(list.getChildAdapterPosition(row))?.let { row.update(it, inside == null) } }
    }

    private fun move() {
        val one = episode ?: return
        val whole = if (Music.talk) Music.length else one.ticks / 10_000
        val now = if (Music.talk) Music.position else Podcasts.position(one) * 1000
        seek.share = if (whole > 0) now.toFloat() / whole else 0f
        since.text = clock(now)
        length.text = if (whole > 0) clock(whole) else ""
    }

    private fun arrange() {
        val open = inside != null
        val rows = open || parts[at].first in setOf("resume", "new")
        head.visibility = if (open) View.VISIBLE else View.GONE
        list.visibility = if (rows) View.VISIBLE else View.GONE
        grid.visibility = if (rows) View.GONE else View.VISIBLE
        keyboard.visibility = if (searching) View.VISIBLE else View.GONE
        hint.visibility = View.GONE
        spinner.visibility = View.GONE
        (list.layoutParams as FrameLayout.LayoutParams).apply {
            topMargin = SHIFT + if (open) 138.dp else 44.dp
            height = high - if (open) 138.dp else 44.dp
        }
        (grid.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 304.dp else 0
        grid.columns = if (searching) 4 else 6
        listOf(hint, spinner).forEach { (it.layoutParams as FrameLayout.LayoutParams).apply { leftMargin = if (searching) 320.dp else 16.dp; topMargin = SHIFT + if (open) 150.dp else 60.dp } }
        body.requestLayout()
    }

    private fun choose(index: Int) {
        at = index
        inside = null
        run++
        pills.forEachIndexed { i, pill -> pill.mark(i == index, false) }
        aim()
        if (searching && pills[index].isFocused) keyboard.post { if (searching) keyboard.focus() }
        shows.items = emptyList()
        episodes.items = emptyList()
        arrange()
        when (val key = parts[index].first) {
            "resume" -> load(tr("Hier stehen Folgen, die du angefangen hast.", "Episodes you have started appear here.")) { episodes(Api.get("Skyfin/podcasts/mine").list("resume")) }
            "mine" -> load(tr("Noch nichts abonniert. Öffne einen Podcast und wähle „Abonnieren“.", "Nothing subscribed yet. Open a podcast and choose “Subscribe”.")) { shows(Api.get("Skyfin/podcasts/mine").list("shows")) }
            "new" -> load(tr("Hier stehen die neuesten Folgen deiner abonnierten Podcasts.", "The newest episodes of your subscribed podcasts appear here.")) { episodes(Api.array("Skyfin/podcasts/new").objects()) }
            "search" -> if (keyboard.text.trim().length < 2) say(tr("Tippe den Namen eines Podcasts.", "Type the name of a podcast.")) else search()
            else -> load(tr("Keine Podcasts gefunden.", "No podcasts found.")) { shows(Api.array("Skyfin/podcasts/shows", "genre" to key.takeIf { it != "top" }, Podcasts.child).objects()) }
        }
    }

    private fun later() {
        main.removeCallbacks(ask)
        main.postDelayed(ask, 450)
    }

    private fun search() {
        if (!searching) return
        val text = keyboard.text.trim()
        run++
        if (text.length < 2) {
            shows.items = emptyList()
            return say(tr("Tippe den Namen eines Podcasts.", "Type the name of a podcast."))
        }
        load(tr("Keine Podcasts gefunden.", "No podcasts found.")) { shows(Api.array("Skyfin/podcasts/shows", "q" to text, Podcasts.child).objects()) }
    }

    private fun shows(all: List<JSONObject>): () -> Boolean = { shows.items = all; grid.selectedPosition = 0; all.isNotEmpty() }
    private fun episodes(all: List<JSONObject>): () -> Boolean = all.map(Podcasts::item).let { items -> { episodes.items = items; list.selectedPosition = 0; items.isNotEmpty() } }

    private fun say(text: String) {
        spinner.visibility = View.GONE
        hint.text = text
        hint.visibility = View.VISIBLE
    }

    /** [task] holt im Hintergrund und gibt zurück, was danach zu zeigen ist; leer: [empty]. */
    private fun load(empty: String, task: () -> () -> Boolean) {
        val mine = ++run
        hint.visibility = View.GONE
        spinner.visibility = View.VISIBLE
        background(task) { answer ->
            if (mine != run) return@background
            // Beim Öffnen des Bereichs steht die Auswahl gleich auf dem ersten Eintrag.
            if (fresh) grid.post { tv.claim(this) }
            fresh = false
            spinner.visibility = View.GONE
            val show = answer.getOrNull() ?: return@background say(
                if (inside == null) tr("Das Podcast-Verzeichnis antwortet gerade nicht.", "The podcast directory is not responding right now.")
                else if ((answer.exceptionOrNull() as? Refused)?.status == 403) tr("Dieser Podcast ist nichts für die Kinderansicht.", "This podcast is not available in the kids view.")
                else tr("Dieser Podcast antwortet gerade nicht.", "This podcast is not responding right now.")
            )
            if (!show()) say(empty)
        }
    }

    /** Einen Podcast mit all seinen Folgen zeigen. */
    private fun open(show: JSONObject) {
        from = grid.selectedPosition.coerceAtLeast(0)
        inside = show
        headCover.set(show.text("image"))
        headName.text = show.text("name")
        headBy.text = show.text("author")
        headText.text = ""
        subscribed = false
        headFollow.visibility = View.INVISIBLE
        episodes.items = emptyList()
        arrange()
        sheet.lift(true)
        pills[at].requestFocus()
        load(tr("Keine Folgen gefunden.", "No episodes found.")) {
            val answer = Api.get("Skyfin/podcasts/shows/${show.text("id")}", Podcasts.child)
            val fill = episodes(answer.list("episodes"));
            {
                headText.text = answer.text("text").replace(Regex("\\s+"), " ")
                subscribed = answer.optBoolean("subscribed")
                headFollow.visibility = View.VISIBLE
                paintFollow()
                fill().also { if (it && !hero.hasFocus()) list.post { list.requestFocus() } }
            }
        }
    }

    private fun paintFollow() {
        headFollow.set(if (subscribed) R.drawable.i_check else R.drawable.i_add, if (subscribed) tr("Abonniert", "Subscribed") else tr("Abonnieren", "Subscribe"))
        headFollow.mark(subscribed)
    }

    private fun follow() {
        val show = inside ?: return
        val on = !subscribed
        background({ if (on) Api.post("Skyfin/podcasts/mine", show) else Api.delete("Skyfin/podcasts/mine/${show.text("id")}") }) { answer ->
            if (answer.isFailure) return@background tv.toast(tr("Das hat nicht geklappt.", "That did not work."))
            if (inside !== show) return@background
            subscribed = on
            paintFollow()
        }
    }

    private fun menuFor(item: Item) {
        val done = Podcasts.done(item)
        val list = ArrayList<Pair<String, () -> Unit>>()
        list.add(tr("Abspielen", "Play") to { Podcasts.play(tv, item) })
        list.add((if (done) tr("Als ungehört markieren", "Mark as unplayed") else tr("Als gehört markieren", "Mark as played")) to {
            val note = Podcasts.note(item, 0, 0, !done)
            background({ Api.request("POST", "${Api.server}/Skyfin/podcasts/progress", note) }) { if (it.isFailure) tv.toast(tr("Das hat nicht geklappt.", "That did not work.")) }
            paint()
        })
        if (inside == null) list.add(tr("Zum Podcast", "Go to podcast") to { open(item.json.getJSONObject("show")) })
        tv.choose(item.name, list.map { it.first }, -1) { list[it].second() }
    }

    private inner class Shows : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        var items: List<JSONObject> = emptyList()
            @SuppressLint("NotifyDataSetChanged")
            set(next) {
                field = next
                notifyDataSetChanged()
            }

        override fun getItemCount() = items.size

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val card = CoverCard(parent.context, width, 12f.dp)
            card.layoutParams = RecyclerView.LayoutParams(width, WRAP)
            val holder = object : RecyclerView.ViewHolder(card) {}
            card.setOnClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let(::open) }
            return holder
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) = items[position].let { (holder.itemView as CoverCard).bind(it.text("image"), it.text("name"), it.text("author")) }
    }

    private inner class Episodes : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        var items: List<Item> = emptyList()
            @SuppressLint("NotifyDataSetChanged")
            set(next) {
                field = next
                notifyDataSetChanged()
            }

        override fun getItemCount() = items.size

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val row = EpisodeRow(parent.context)
            row.layoutParams = RecyclerView.LayoutParams(MATCH, 64.dp)
            val holder = object : RecyclerView.ViewHolder(row) {}
            row.setOnClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let { Podcasts.play(tv, it) } }
            row.setOnLongClickListener { items.getOrNull(holder.bindingAdapterPosition)?.let(::menuFor) != null }
            return holder
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) = (holder.itemView as EpisodeRow).bind(items[position], inside == null)
    }

    private companion object {
        /** Um so viel rückt die Liste hoch, wenn man in ihr nach unten geht. */
        val SHIFT get() = NowBox.HEIGHT.dp + 6.dp
    }
}

/** Quadratisches Bild mit zwei Zeilen darunter. */
@SuppressLint("ViewConstructor")
class CoverCard(context: Context, width: Int, corner: Float) : LinearLayout(context) {
    private val cover = Cover(context, width - 16.dp, corner, R.drawable.i_podcast)
    private val name = label(context, 13f, Look.now.text, true).apply { isDuplicateParentStateEnabled = true }
    private val sub = label(context, 11f, Look.now.soft).apply { isDuplicateParentStateEnabled = true }

    init {
        orientation = VERTICAL
        isFocusable = true
        isClickable = true
        background = buttonBack(0, 14f.dp)
        setPadding(8.dp, 8.dp, 8.dp, 8.dp)
        put(cover, width - 16.dp, width - 16.dp)
        put(name, MATCH, top = 7.dp)
        put(sub, MATCH, top = 2.dp)
        name.setTextColor(buttonText(Look.now.text))
        sub.setTextColor(buttonText(Look.now.soft))
    }

    fun bind(image: String, title: String, line: String) {
        cover.set(image)
        name.text = title
        sub.text = line
        contentDescription = "$title, $line"
    }
}
