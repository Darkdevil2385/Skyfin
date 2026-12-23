package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONArray
import org.json.JSONObject

/** Titel, Album oder Playlist von Spotify, in einer Form für alle. */
class SpotifyEntry(val kind: String, val id: String, val uri: String, val name: String, val by: String, val image: String, val ms: Long) {
    /** Für die Zeilen, die auch Alben von Jellyfin zeigen. */
    val row = Item(JSONObject().put("Id", uri).put("Name", name).put("Artists", JSONArray().put(by)).put("RunTimeTicks", ms * 10_000))
}

/**
 * Spotify über das Plugin: Der Fernseher bekommt weder Schlüssel noch Zugang, sondern fragt immer den eigenen Server.
 * Gespielt wird auf einem Spotify-Gerät, Skyfin steuert es nur.
 */
object Spotify {
    private const val APP = "com.spotify.tv.android"

    /** Von Hand gewähltes Gerät; leer: dieser Fernseher, wenn er kann. */
    var device = ""
    var deviceName = ""

    /** Das Konto hat zugestimmt, dass Skyfin selbst abspielt. */
    @Volatile
    var here = false

    /** Der Hinweis darauf kam in dieser Sitzung schon. */
    var told = false

    fun pick(id: String, name: String) {
        device = id
        deviceName = name
    }

    /** Spotify erlaubt keine Angebote für Kinder. */
    val available get() = Config.flag("spotify") && !Kids.active

    fun get(path: String, vararg query: Pair<String, Any?>) = Api.get("Skyfin/spotify/api/$path", *query)

    fun send(method: String, path: String, body: JSONObject? = null, vararg query: Pair<String, Any?>) {
        Api.request(method, Api.url("Skyfin/spotify/api/$path", *query), body ?: JSONObject())
    }

    fun entry(raw: JSONObject?, kind: String? = null): SpotifyEntry? {
        if (raw == null || raw.text("uri").isEmpty()) return null
        val images = raw.list("images").ifEmpty { raw.optJSONObject("album")?.list("images").orEmpty() }
        val image = images.firstOrNull { it.optInt("width") in 1..320 } ?: images.firstOrNull()
        val by = raw.list("artists").joinToString(", ") { it.text("name") }.ifEmpty { raw.optJSONObject("owner")?.text("display_name").orEmpty() }
        return SpotifyEntry(kind ?: raw.text("type"), raw.text("id"), raw.text("uri"), raw.text("name"), by, image?.text("url").orEmpty(), raw.optLong("duration_ms"))
    }

    fun reason(error: Throwable?) = (error as? Refused)?.answer?.text("reason").orEmpty()

    fun problem(error: Throwable?) = when (reason(error)) {
        "device" -> tr("Kein Spotify-Gerät bereit. Öffne Spotify zum Beispiel auf dem Handy.", "No Spotify device ready. Open Spotify on your phone, for example.")
        "here" -> tr("Spotify startet in Skyfin noch. Versuche es gleich noch einmal.", "Spotify is still starting in Skyfin. Try again in a moment.")
        "premium" -> tr("Dafür braucht dieses Konto Spotify Premium.", "This account needs Spotify Premium for that.")
        "limit" -> tr("Spotify nimmt gerade keine weiteren Anfragen an. Bitte warte etwas.", "Spotify is not accepting more requests right now. Please wait a bit.")
        "key" -> tr("Spotify lehnt den hinterlegten Schlüssel ab. Bitte sag dem Administrator Bescheid.", "Spotify rejects the stored key. Please tell the administrator.")
        "forbidden", "missing" -> tr("Das gibt Spotify nicht heraus.", "Spotify does not share this.")
        else -> tr("Spotify antwortet gerade nicht.", "Spotify is not responding right now.")
    }

    /** Das gewählte Gerät, sonst dieser Fernseher, sonst das aktive oder irgendeins, das bereit ist. Im Hintergrund aufrufen. */
    fun target(): String {
        if (device.isNotEmpty()) return device
        if (here && !SpotifyPlayer.unable) {
            SpotifyPlayer.await().let { if (it.isNotEmpty()) return it }
            // Nicht still auf ein anderes Gerät ausweichen: Der Receiver schaltete sonst vom Fernseher weg.
            if (!SpotifyPlayer.unable) throw Refused(503, JSONObject().put("reason", "here"))
        }
        val all = get("me/player/devices").list("devices")
        val one = all.firstOrNull { it.optBoolean("is_active") } ?: all.firstOrNull { !it.optBoolean("is_restricted") }
        return one?.text("id") ?: throw Refused(404, JSONObject().put("reason", "device"))
    }

    fun play(body: JSONObject) {
        val target = target()
        try {
            send("PUT", "me/player/play", body, "device_id" to target)
        } catch (error: Refused) {
            // Ein eben erst angemeldetes Gerät kennt Spotify manchmal noch nicht überall.
            if (target != SpotifyPlayer.id || reason(error) !in setOf("device", "missing")) throw error
            Thread.sleep(1500)
            send("PUT", "me/player/play", body, "device_id" to target)
        }
    }

    /** Startet die Spotify-App auf diesem Fernseher, wenn es sie gibt. */
    fun launcher(context: Context) = context.packageManager.let { it.getLeanbackLaunchIntentForPackage(APP) ?: it.getLaunchIntentForPackage(APP) }
}

/** Cover mit Text darunter. Auf die Bilder von Spotify darf nichts geschrieben werden, darum nicht die übliche Karte. */
@SuppressLint("ViewConstructor")
private class SpotifyCard(context: Context, width: Int) : LinearLayout(context) {
    private val cover = Cover(context, width - 16.dp, 4f.dp)
    private val name = label(context, 13f, Look.now.text, true).apply { isDuplicateParentStateEnabled = true }
    private val sub = label(context, 11f, Look.now.soft).apply { isDuplicateParentStateEnabled = true }

    init {
        orientation = VERTICAL
        isFocusable = true
        isClickable = true
        background = buttonBack(0, 8f.dp)
        setPadding(8.dp, 8.dp, 8.dp, 8.dp)
        put(cover, width - 16.dp, width - 16.dp)
        put(name, MATCH, top = 7.dp)
        put(sub, MATCH, top = 2.dp)
        name.setTextColor(buttonText(Look.now.text))
        sub.setTextColor(buttonText(Look.now.soft))
    }

    fun bind(entry: SpotifyEntry) {
        cover.set(entry.image)
        name.text = entry.name
        val kind = mapOf("track" to tr("Lied", "Song"), "album" to "Album", "playlist" to "Playlist")[entry.kind]
        sub.text = listOfNotNull(kind, entry.by.ifEmpty { null }).joinToString(" · ")
        contentDescription = "${entry.name}, ${sub.text}"
    }
}

/** Reiter „Spotify“ im Bereich „Musik“: Konto verbinden, stöbern, ein Gerät steuern. */
class SpotifyPage(tv: TvActivity, title: String, tabs: Tabs) : Page(tv) {
    override val tab = "music"
    private val look = Look.now
    private val frame = FrameLayout(tv).apply { clipChildren = false }
    override val view: View = frame
    private val bar = row(tv)
    private val body = FrameLayout(tv)
    private val high = tv.resources.displayMetrics.heightPixels - 84.dp
    private val names = listOf("playlists" to "Playlists", "albums" to tr("Alben", "Albums"), "songs" to tr("Lieblingssongs", "Liked songs"), "recent" to tr("Zuletzt gehört", "Recently played"), "search" to tr("Suchen", "Search"))
    private val icons = listOf(R.drawable.i_queue, R.drawable.i_music, R.drawable.i_heart, R.drawable.i_clock, R.drawable.i_search)

    private val cover = Cover(tv, NowBox.HEIGHT.dp - 36.dp, 4f.dp)
    private val time = FrameLayout(tv)
    private val seek = SeekBar(tv, dark = true) { jump(it) }.apply { id = View.generateViewId() }
    private val since = label(tv, 11f, Color.WHITE)
    private val length = label(tv, 11f, Color.WHITE)
    private val hero = NowBox(tv, true, cover, time, 4f.dp)
    private val sheet: Sheet = Sheet(tv, SHIFT.dp) { focused ->
        when {
            hero.hasFocus() -> false
            grid.hasFocus() -> grid.line(focused, grid.columns) > 0 || searching
            list.hasFocus() -> inside != null || list.line(focused, 1) > 0
            head.hasFocus() || keyboard.hasFocus() -> true
            else -> if (inside != null || searching) null else false
        }
    }
    private val mix = Round(tv, R.drawable.i_shuffle, tr("Zufall", "Shuffle")) { command("PUT", "shuffle", "state" to !mixed) }
    private val again = Round(tv, R.drawable.i_repeat, tr("Wiederholen", "Repeat")) { command("PUT", "repeat", "state" to when (loop) { "off" -> "context"; "context" -> "track"; else -> "off" }) }
    private var mixed = false
    private var loop = "off"

    /** Stelle im Lied beim letzten Nachsehen; dazwischen zählt der Fernseher selbst weiter. */
    private var spot = 0L
    private var spotAt = 0L
    private var whole = 0L
    private var asked = 0L
    private val previous = Round(tv, R.drawable.i_previous, tr("Zurück", "Previous")) { command("POST", "previous") }
    private val toggle: Round = Round(tv, R.drawable.i_play, tr("Abspielen", "Play"), main = true) { if (playing) command("PUT", "pause") else play(JSONObject()) }
    private val next = Round(tv, R.drawable.i_next, tr("Weiter", "Next")) { command("POST", "next") }
    private val where: Pill = Pill(tv, R.drawable.i_sound, tr("Gerät wählen", "Pick a device")) { chooseDevice() }
    private val who: Pill = Pill(tv, R.drawable.i_account, "Spotify", hint = tr("Spotify-Konto", "Spotify account")) { chooseAccount() }
    private val chips = row(tv)
    private val pills = ArrayList<Pill>()

    private val width = (tv.resources.displayMetrics.widthPixels - 100.dp - 5 * 14.dp) / 6
    private val grid = Grid(tv, 6) { above() }
    private val list = Grid(tv, 1) { above() }
    private val cards = Cards(false)
    private val tracks = Cards(true)
    private val head = row(tv)
    private val headCover = Cover(tv, 72.dp, 4f.dp)
    private val headName = label(tv, 20f, look.text, true)
    private val headBy = label(tv, 13f, look.soft)
    private val headPlay = Pill(tv, R.drawable.i_play, tr("Abspielen", "Play"), primary = true) { inside?.let { play(JSONObject().put("context_uri", it.uri)) } }
    private val keyboard = Keyboard(tv) { later() }
    private val hint = label(tv, 16f, look.soft, lines = 4)
    private val spinner = ProgressBar(tv)

    private var connected = false
    private var at = 0
    private var run = 0
    private var inside: SpotifyEntry? = null

    /** Die Karte, von der aus ein Album geöffnet wurde; dorthin geht es zurück. */
    private var from = 0
    private var playing = false
    private var seen = false
    private var more: (() -> Unit)? = null

    /** Die nächste Seite, die gerade geladen wird, und die der Übersicht hinter einem geöffneten Album. */
    private var loading: (() -> Unit)? = null
    private var outer: (() -> Unit)? = null
    private val ask = Runnable { load() }
    private val tick = object : Runnable {
        override fun run() {
            follow()
            main.postDelayed(this, 8000)
        }
    }
    private val beat = object : Runnable {
        override fun run() {
            move()
            main.postDelayed(this, 1000)
        }
    }

    init {
        bar.clipChildren = false
        bar.addView(label(tv, 24f, look.text, true).apply { text = title }, LinearLayout.LayoutParams(WRAP, WRAP))
        tabs.into(bar)
        frame.put(bar, MATCH, 44.dp, left = 8.dp, top = 32.dp)
        frame.clipChildren = true
        frame.put(body, MATCH, high, top = 84.dp)
        build()
        status()
    }

    /* ---------------------------------------------------------------- Aufbau */

    private fun build() {
        time.put(seek, MATCH, 20.dp)
        time.put(since, WRAP, WRAP, left = 8.dp, top = 21.dp)
        time.put(length, WRAP, WRAP, Gravity.TOP or Gravity.END, top = 21.dp, right = 8.dp)
        listOf(mix, previous, toggle, next, again).forEachIndexed { at, one -> hero.controls.put(one, one.size, one.size, start = if (at == 0) 0 else 8.dp) }
        hero.controls.put(where.white(), WRAP, 38.dp, start = 16.dp)
        hero.controls.fence()

        chips.clipChildren = false
        names.forEachIndexed { index, (_, name) ->
            val pill = Pill(tv, icons[index], name) { choose(index) }
            pills.add(pill)
            chips.addView(pill, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
        }
        chips.addView(who, LinearLayout.LayoutParams(WRAP, 36.dp))
        chips.fence()
        (pills + listOf(where, who, bar.getChildAt(bar.childCount - 1))).forEach { it.id = View.generateViewId() }

        grid.adapter = cards
        list.adapter = tracks
        list.verticalSpacing = 2.dp
        list.cut()
        head.clipChildren = false
        head.put(headCover, 72.dp, 72.dp)
        val about = column(tv)
        about.put(headName, MATCH)
        about.put(headBy, MATCH, top = 3.dp)
        head.addView(about, LinearLayout.LayoutParams(0, WRAP, 1f).apply { marginStart = 14.dp; marginEnd = 16.dp })
        head.addView(headPlay)
        keyboard.hint = tr("Bei Spotify suchen", "Search Spotify")
    }

    /** Der Player dieses Fernsehers meldet etwas: gleich nachsehen, nicht erst beim nächsten Mal. */
    private val told: () -> Unit = {
        main.removeCallbacks(look2)
        main.postDelayed(look2, 700)
    }
    private val look2 = Runnable { if (seen) follow() }

    private val able get() = !SpotifyPlayer.unable

    override fun shown() {
        tv.stage.show(null, false)
        seen = true
        SpotifyPlayer.listen(told)
        if (connected && state.optBoolean("player")) SpotifyPlayer.start(tv)
        main.removeCallbacks(tick)
        main.removeCallbacks(beat)
        main.post(beat)
        if (connected) main.post(tick) else if (code != null) wait(run)
    }

    override fun hidden() {
        seen = false
        SpotifyPlayer.forget(told)
        main.removeCallbacks(look2)
        main.removeCallbacks(tick)
        main.removeCallbacks(beat)
        main.removeCallbacks(send)
        seeking = false
        main.removeCallbacks(ask)
    }

    override fun focus(): Boolean {
        if (!connected) return bar.getChildAt(bar.childCount - 1).requestFocus()
        if (searching && !grid.hasFocus() && cards.entries.isEmpty()) return keyboard.focus()
        val place = if (list.visibility == View.VISIBLE) list else grid
        return (place.adapter!!.itemCount > 0 && place.requestFocus()) || pills[at].requestFocus()
    }

    private val searching get() = connected && at == 4 && inside == null

    override fun key(event: KeyEvent) = searching && keyboard.key(event)

    override fun back(): Boolean {
        if (adding) {
            bar.getChildAt(bar.childCount - 1).requestFocus()
            status()
            return true
        }
        if (inside != null) {
            // Zurück zur Übersicht, ohne sie neu zu laden.
            run++
            inside = null
            arrange()
            hint.visibility = if (cards.entries.isEmpty()) View.VISIBLE else View.GONE
            spinner.visibility = View.GONE
            if (songs) return reload()
            grid.selectedPosition = from
            // Beim Öffnen fehlten noch Seiten: jetzt nachholen.
            more = null
            outer?.let { grid.post { if (inside == null) it() } }
            outer = null
            return grid.requestFocus() || pills[at].requestFocus()
        }
        return searching && grid.hasFocus() && keyboard.focus()
    }

    private fun reload(): Boolean {
        choose(at)
        return pills[at].requestFocus()
    }

    /** Hoch und runter der Reihe nach: Reiter, Player, Auswahl. Sonst entschiede, was zufällig darunter steht. */
    /** Abstand der Geräteauswahl zu den Knöpfen; ohne Knöpfe steht sie bündig unter der Schrift. */
    private fun beside(gap: Int) {
        (where.layoutParams as LinearLayout.LayoutParams).marginStart = gap
        where.requestLayout()
    }

    private fun aim() {
        val control = if (toggle.visibility == View.VISIBLE) toggle else where
        val chosen = pills[at]
        for (i in 0 until bar.childCount) bar.getChildAt(i).nextFocusDownId = if (connected) control.id else View.NO_ID
        val tab = bar.getChildAt(bar.childCount - 1)
        tab.nextFocusRightId = tab.id
        seek.nextFocusUpId = tab.id
        seek.nextFocusDownId = toggle.id
        listOf(mix, previous, toggle, next, again, where).forEach { it.nextFocusDownId = chosen.id; it.nextFocusUpId = if (time.visibility == View.VISIBLE) seek.id else tab.id }
        for (i in 0 until chips.childCount) chips.getChildAt(i).nextFocusUpId = control.id
    }

    private fun above(): View = if (inside != null) headPlay else pills[at]

    private val songs get() = at == 2 || at == 3

    /** Was gerade zu sehen ist: Karten, Liederliste, Kopf eines Albums oder die Tastatur. */
    private fun arrange() {
        val open = inside != null
        head.visibility = if (open) View.VISIBLE else View.GONE
        list.visibility = if (open || songs) View.VISIBLE else View.GONE
        grid.visibility = if (open || songs) View.GONE else View.VISIBLE
        keyboard.visibility = if (searching) View.VISIBLE else View.GONE
        (list.layoutParams as FrameLayout.LayoutParams).apply {
            topMargin = SHIFT.dp + if (open) 132.dp else 44.dp
            height = high - if (open) 132.dp else 44.dp
        }
        (grid.layoutParams as FrameLayout.LayoutParams).leftMargin = if (searching) 304.dp else 0
        grid.columns = if (searching) 4 else 6
        val side = if (searching) 320.dp else 16.dp
        val top = SHIFT.dp + if (open) 144.dp else 60.dp
        listOf(hint, spinner).forEach { (it.layoutParams as FrameLayout.LayoutParams).apply { leftMargin = side; topMargin = top } }
        body.requestLayout()
    }

    /* ---------------------------------------------------------------- Konto */

    private var code: ImageView? = null

    /** Letzter Stand vom Server: Konten, Zugänge und eine Zahl, die sich mit jeder Anmeldung ändert. */
    private var state = JSONObject()
    private val keys get() = state.list("keys")
    private var key = ""
    private var adding = false

    private fun status() {
        val mine = ++run
        background({ Api.get("Skyfin/spotify/status") }) { answer ->
            if (mine != run) return@background
            val found = answer.getOrNull()
            state = found ?: JSONObject()
            when {
                found?.optBoolean("connected") == true -> browse()
                found?.optBoolean("available") == true -> welcome()
                else -> {
                    body.removeAllViews()
                    body.put(label(tv, 16f, look.soft, lines = 3).apply { text = if (found == null) Spotify.problem(null) else tr("Spotify ist für dieses Konto nicht verfügbar.", "Spotify is not available for this account.") }, 560.dp, WRAP, left = 16.dp, top = 16.dp)
                }
            }
        }
    }

    /** Verbinden mit dem Handy: Der Code führt direkt zur Anmeldung bei Spotify. */
    private fun welcome(more: Boolean = false, again: Boolean = false) {
        connected = false
        adding = more
        // Neu verbinden: über den Zugang dieses Kontos, bei einem anderen ist es nicht freigeschaltet.
        // Sonst den ersten vorschlagen, über den noch kein Konto verbunden ist.
        val accounts = state.list("accounts")
        val used = accounts.map { it.text("key") }
        key = if (again) accounts.firstOrNull { it.text("id") == state.text("account") }?.text("key").orEmpty() else keys.firstOrNull { it.text("id") !in used }?.text("id").orEmpty()
        if (keys.none { it.text("id") == key }) key = keys.firstOrNull()?.text("id").orEmpty()
        aim()
        main.removeCallbacks(tick)
        body.removeAllViews()
        val picture = ImageView(tv).apply { background = box(Color.WHITE, 12f.dp); setPadding(10.dp, 10.dp, 10.dp, 10.dp) }
        code = picture
        body.put(picture, 230.dp, 230.dp, left = 40.dp, top = 50.dp)
        val words = column(tv)
        words.put(label(tv, 26f, look.text, true).apply { text = if (again) tr("Konto neu verbinden", "Reconnect your account") else if (more) tr("Weiteres Konto verbinden", "Connect another account") else tr("Verbinde dein Spotify-Konto", "Connect your Spotify account") })
        listOf(
            tr("1.  Scanne den Code mit der Kamera deines Handys.", "1.  Scan the code with your phone’s camera."),
            tr("2.  Melde dich bei Spotify an und stimme zu.", "2.  Sign in to Spotify and agree."),
            tr("3.  Hier geht es von selbst weiter.", "3.  This page then continues by itself."),
        ).forEach { line -> words.put(label(tv, 15f, look.text, lines = 2).apply { text = line }, top = 14.dp) }
        words.put(label(tv, 13f, look.soft, lines = 4).apply { text = if (again) tr("Einmal nötig, damit Skyfin selbst abspielen darf.", "Needed once so that Skyfin may play music itself.") else tr("Du brauchst Spotify Premium. Skyfin speichert nur die Verbindung, nicht dein Passwort.", "You need Spotify Premium. Skyfin only stores the connection, not your password.") }, 460.dp, top = 22.dp)
        val buttons = row(tv)
        if (keys.size > 1) {
            val names = keys.mapIndexed { index, one -> one.text("name").ifEmpty { null }?.let { tr("Zugang: ", "Access: ") + it } ?: tr("Zugang ${index + 1}", "Access ${index + 1}") }
            fun now() = keys.indexOfFirst { it.text("id") == key }
            val below = label(tv, 14f, look.text, true).apply { gravity = Gravity.CENTER; text = names[now()] }
            body.put(below, 230.dp, WRAP, left = 40.dp, top = 290.dp)
            lateinit var pill: Pill
            pill = Pill(tv, R.drawable.i_apps, names[now()]) {
                tv.choose(tr("Über welchen Zugang?", "Which access?"), names, now()) { place ->
                    key = keys[place].text("id")
                    pill.set(R.drawable.i_apps, names[place])
                    below.text = names[place]
                    // Den alten Code gleich wegnehmen, damit ihn niemand mehr scannt.
                    code?.setImageDrawable(null)
                    fresh()
                }
            }
            buttons.addView(pill, LinearLayout.LayoutParams(WRAP, 36.dp).apply { marginEnd = 8.dp })
        }
        if (more) buttons.addView(Pill(tv, R.drawable.i_close, tr("Abbrechen", "Cancel")) { back() }, LinearLayout.LayoutParams(WRAP, 36.dp))
        buttons.clipChildren = false
        words.clipChildren = false
        words.put(buttons, WRAP, 40.dp, top = 18.dp)
        body.put(words, 480.dp, WRAP, left = 314.dp, top = 56.dp)
        fresh()
    }

    private var until = 0L

    private fun fresh() {
        val mine = ++run
        background({ JSONObject(Api.request("POST", Api.url("Skyfin/spotify/login", "key" to key.ifEmpty { null }), JSONObject())) }) { answer ->
            if (mine != run) return@background
            val login = answer.getOrNull() ?: return@background tv.toast(Spotify.problem(answer.exceptionOrNull()))
            until = System.currentTimeMillis() + login.optLong("seconds", 600) * 1000 - 20_000
            code?.showCode(login.text("url"))
            wait(mine)
        }
    }

    private fun wait(mine: Int) {
        main.postDelayed({
            if (mine != run || !seen || connected) return@postDelayed
            // Der Code gilt nur ein paar Minuten; danach kommt von selbst ein neuer.
            if (System.currentTimeMillis() > until) return@postDelayed fresh()
            background({ Api.get("Skyfin/spotify/status") }) { answer ->
                if (mine != run) return@background
                val found = answer.getOrNull()
                if (found?.optBoolean("connected") == true && found.optLong("stamp") != state.optLong("stamp")) {
                    state = found
                    Spotify.pick("", "")
                    SpotifyPlayer.stop()
                    bar.getChildAt(bar.childCount - 1).requestFocus()
                    browse()
                } else wait(mine)
            }
        }, 2500)
    }

    /** Konto wechseln, ein weiteres verbinden oder das aktuelle trennen. */
    private fun chooseAccount() {
        val accounts = state.list("accounts")
        val names = accounts.map { it.text("name").ifEmpty { "Spotify" } }
        val now = accounts.indexOfFirst { it.text("id") == state.text("account") }
        val more = listOf(tr("Konto hinzufügen", "Add account"), tr("Dieses Konto trennen", "Disconnect this account"))
        tv.choose(tr("Spotify-Konto", "Spotify account"), names + more, now) { place ->
            when (place) {
                now -> Unit
                names.size -> {
                    bar.getChildAt(bar.childCount - 1).requestFocus()
                    inside = null
                    welcome(true)
                }
                names.size + 1 -> disconnect(names.getOrElse(now) { "Spotify" })
                else -> change("use", accounts[place].text("id"))
            }
        }
    }

    private fun disconnect(name: String) = tv.confirm(tr("Spotify-Konto „$name“ trennen? Skyfin löscht dann die gespeicherte Verbindung.", "Disconnect the Spotify account “$name”? Skyfin then deletes the stored connection."), tr("Trennen", "Disconnect")) {
        change("logout", state.text("account"))
    }

    private fun change(path: String, account: String) = background({ Api.request("POST", Api.url("Skyfin/spotify/$path", "account" to account.ifEmpty { null }), JSONObject()) }) { answer ->
        if (answer.isFailure) return@background tv.toast(Spotify.problem(answer.exceptionOrNull()))
        Spotify.pick("", "")
        SpotifyPlayer.stop()
        bar.getChildAt(bar.childCount - 1).requestFocus()
        status()
    }

    private fun lost(error: Throwable?): Boolean {
        if (Spotify.reason(error) != "reconnect") return false
        bar.getChildAt(bar.childCount - 1).requestFocus()
        inside = null
        // Vielleicht ist noch ein anderes Konto verbunden.
        status()
        return true
    }

    /* ---------------------------------------------------------------- Stöbern */

    private fun browse() {
        connected = true
        adding = false
        code = null
        Spotify.here = state.optBoolean("player")
        if (seen && Spotify.here) SpotifyPlayer.start(tv)
        if (!Spotify.here && able && !Spotify.told) {
            Spotify.told = true
            tv.toast(tr("Neu: Skyfin spielt Spotify selbst. Wähle beim Gerät „Dieser Fernseher“.", "New: Skyfin plays Spotify itself. Pick “This TV” as the device."))
        }
        who.set(R.drawable.i_account, state.text("name").ifEmpty { "Spotify" }.let { if (it.length > 18) it.take(17) + "…" else it })
        body.removeAllViews()
        body.put(sheet, MATCH, high + SHIFT.dp)
        if (sheet.childCount == 0) {
            sheet.put(hero, MATCH, NowBox.HEIGHT.dp, left = 8.dp, right = 34.dp)
            sheet.put(chips, MATCH, 40.dp, left = 8.dp, top = SHIFT.dp)
            sheet.put(grid, MATCH, high - 44.dp, top = SHIFT.dp + 44.dp)
            sheet.put(list, MATCH, high - 44.dp, top = SHIFT.dp + 44.dp, right = 30.dp)
            sheet.put(head, MATCH, 76.dp, left = 8.dp, top = SHIFT.dp + 48.dp, right = 34.dp)
            sheet.put(keyboard, WRAP, WRAP, left = 8.dp, top = SHIFT.dp + 52.dp)
            sheet.put(hint, 560.dp, WRAP)
            sheet.put(spinner, 36.dp, 36.dp)
        }
        sheet.lift(false)
        idle()
        choose(0)
        tv.claim(this)
        if (seen) {
            main.removeCallbacks(tick)
            main.post(tick)
        }
    }

    private fun choose(index: Int) {
        at = index
        inside = null
        pills.forEachIndexed { i, pill -> pill.mark(i == index, false) }
        aim()
        arrange()
        load()
        if (searching && pills[index].isFocused) keyboard.post { if (searching) keyboard.focus() }
    }

    private fun later() {
        main.removeCallbacks(ask)
        main.postDelayed(ask, 700)
    }

    private fun load() {
        val text = keyboard.text.trim()
        if (at == 4 && text.length < 2) {
            run++
            return show(cards, emptyList(), tr("Tippe ein Lied, einen Interpreten oder ein Album.", "Type a song, an artist or an album."))
        }
        val into = if (songs) tracks else cards
        into.set(emptyList())
        fetch(into, 0) { offset -> read(offset, text) }
    }

    private fun read(offset: Int, text: String): Pair<List<SpotifyEntry>, Boolean> {
        val page = arrayOf<Pair<String, Any?>>("limit" to PAGE, "offset" to offset)
        return when (at) {
            0 -> Spotify.get("me/playlists", *page).let { all -> all.list("items").mapNotNull { Spotify.entry(it, "playlist") } to all.text("next").isNotEmpty() }
            1 -> Spotify.get("me/albums", *page).let { all -> all.list("items").mapNotNull { Spotify.entry(it.optJSONObject("album"), "album") } to all.text("next").isNotEmpty() }
            2 -> Spotify.get("me/tracks", *page).let { all -> all.list("items").mapNotNull { Spotify.entry(it.optJSONObject("track"), "track") } to all.text("next").isNotEmpty() }
            3 -> Spotify.get("me/player/recently-played", "limit" to PAGE).list("items").mapNotNull { Spotify.entry(it.optJSONObject("track"), "track") }.distinctBy { it.uri } to false
            else -> Spotify.get("search", "q" to text, "type" to "track,album,playlist", "limit" to 10).let { all -> listOf("tracks", "albums", "playlists").flatMap { all.optJSONObject(it)?.list("items").orEmpty() }.mapNotNull { Spotify.entry(it) } to false }
        }
    }

    /** Eine Seite holen und anhängen; gibt es weitere, folgen sie, sobald man unten ankommt. */
    private fun fetch(into: Cards, offset: Int, read: (Int) -> Pair<List<SpotifyEntry>, Boolean>) {
        val mine = if (offset == 0) ++run else run
        val step = if (inside != null) 50 else PAGE
        more = null
        loading = if (offset > 0) ({ fetch(into, offset, read) }) else null
        hint.visibility = View.GONE
        if (offset == 0) spinner.visibility = View.VISIBLE
        background({ read(offset) }) { answer ->
            if (mine != run) return@background
            loading = null
            spinner.visibility = View.GONE
            val (found, rest) = answer.getOrNull() ?: return@background answer.exceptionOrNull().let { error ->
                if (!lost(error) && offset == 0) show(into, emptyList(), Spotify.problem(error))
            }
            if (rest) more = { fetch(into, offset + step, read) }
            if (offset == 0) show(into, found, if (at == 4) tr("Nichts gefunden.", "Nothing found.") else tr("Hier ist noch nichts.", "Nothing here yet.")) else into.add(found)
        }
    }

    private fun show(into: Cards, found: List<SpotifyEntry>, empty: String) {
        spinner.visibility = View.GONE
        into.set(found)
        (if (into === tracks) list else grid).selectedPosition = 0
        hint.text = empty
        hint.visibility = if (found.isEmpty()) View.VISIBLE else View.GONE
    }

    private fun open(entry: SpotifyEntry, place: Int) {
        if (entry.kind == "track") return play(JSONObject().put("uris", JSONArray().put(entry.uri)))
        from = place
        outer = more ?: loading
        inside = entry
        headCover.set(entry.image)
        headName.text = entry.name
        headBy.text = entry.by
        tracks.set(emptyList())
        arrange()
        headPlay.requestFocus()
        fetch(tracks, 0) { offset ->
            val all = Spotify.get(if (entry.kind == "album") "albums/${entry.id}/tracks" else "playlists/${entry.id}/items", "limit" to 50, "offset" to offset)
            all.list("items").mapNotNull { Spotify.entry(if (entry.kind == "album") it else it.optJSONObject("item") ?: it.optJSONObject("track"), "track") } to all.text("next").isNotEmpty()
        }
    }

    private fun playTrack(place: Int) {
        val entry = tracks.entries.getOrNull(place) ?: return
        val album = inside
        play(
            if (album != null) JSONObject().put("context_uri", album.uri).put("offset", JSONObject().put("uri", entry.uri))
            else JSONObject().put("uris", JSONArray(tracks.entries.drop(place).take(50).map { it.uri }))
        )
    }

    /* ---------------------------------------------------------------- Steuern */

    private fun play(body: JSONObject) = tv.inTime {
        if (Spotify.here && Spotify.device.isEmpty()) SpotifyPlayer.start(tv)
        act { Spotify.play(body) }
    }

    private fun command(method: String, path: String, vararg query: Pair<String, Any?>) = act { Spotify.send(method, "me/player/$path", null, *query) }

    private val now: Long get() = (spot + if (playing) android.os.SystemClock.elapsedRealtime() - spotAt else 0).coerceIn(0, whole.coerceAtLeast(0))

    private fun move() {
        if (whole <= 0) return
        val at = now
        seek.share = at.toFloat() / whole
        since.text = clock(at)
        // Das Lied ist zu Ende: gleich nachsehen, was jetzt läuft.
        if (playing && at >= whole && android.os.SystemClock.elapsedRealtime() - asked > 3000) {
            asked = android.os.SystemClock.elapsedRealtime()
            main.removeCallbacks(look2)
            main.postDelayed(look2, 800)
        }
    }

    /** Beim Spulen sammeln und erst schicken, wenn die Taste losgelassen ist. */
    private var seeking = false
    private val send: Runnable = Runnable {
        seeking = false
        command("PUT", "seek", "position_ms" to now)
    }

    private fun jump(by: Long) {
        spot = (now + by).coerceIn(0, (whole - 1000).coerceAtLeast(0))
        spotAt = android.os.SystemClock.elapsedRealtime()
        move()
        seeking = true
        main.removeCallbacks(send)
        main.postDelayed(send, 500)
    }

    private fun act(task: () -> Unit) = background(task) { answer ->
        if (answer.isFailure) {
            if (Spotify.reason(answer.exceptionOrNull()) == "device") Spotify.pick("", "")
            if (!lost(answer.exceptionOrNull())) tv.toast(Spotify.problem(answer.exceptionOrNull()))
            return@background
        }
        // Nicht zwei Lieder zugleich.
        Music.pause()
        main.postDelayed({ if (seen) follow() }, 900)
    }

    private fun idle() {
        playing = false
        whole = 0
        hero.words("Spotify", NowBox.GREEN, tr("Gerade läuft nichts", "Nothing is playing"), tr("Wähle unten etwas zum Abspielen.", "Pick something to play below."), "")
        cover.set("")
        // Wer gerade auf einem dieser Knöpfe steht, soll nicht ins Leere fallen.
        if (hero.hasFocus()) where.requestFocus()
        listOf(mix, previous, toggle, next, again, time).forEach { it.visibility = View.GONE }
        beside(0)
        aim()
    }

    private fun follow() {
        if (!connected) return
        background({ Spotify.get("me/player") }) { answer ->
            if (!connected) return@background
            val state = answer.getOrNull() ?: return@background Unit.also { lost(answer.exceptionOrNull()) }
            val device = state.optJSONObject("device")
            tellPlace(device, state.optBoolean("is_playing"))
            val raw = state.optJSONObject("item")
            val song = Spotify.entry(raw, "track") ?: return@background idle()
            playing = state.optBoolean("is_playing")
            // Wer gerade spult, dem springt die Zeitleiste nicht zurück.
            if (!seeking) {
                spot = state.optLong("progress_ms")
                spotAt = android.os.SystemClock.elapsedRealtime()
            }
            whole = song.ms
            length.text = clock(whole)
            val album = raw?.optJSONObject("album")
            hero.words("Spotify", NowBox.GREEN, song.name, song.by, listOf(album?.text("name").orEmpty(), album?.text("release_date").orEmpty().take(4)).filter { it.isNotEmpty() }.joinToString(" · "))
            cover.set(album?.list("images")?.firstOrNull()?.text("url") ?: song.image)
            mixed = state.optBoolean("shuffle_state")
            loop = state.text("repeat_state").ifEmpty { "off" }
            mix.mark(mixed)
            again.set(if (loop == "track") R.drawable.i_repeat_one else R.drawable.i_repeat, tr("Wiederholen", "Repeat"))
            again.mark(loop != "off")
            listOf(mix, previous, toggle, next, again, time).forEach { it.visibility = View.VISIBLE }
            beside(16.dp)
            move()
            aim()
            toggle.set(if (playing) R.drawable.i_pause else R.drawable.i_play, if (playing) tr("Pause", "Pause") else tr("Abspielen", "Play"))
        }
    }

    private var place = ""
    private val here get() = tr("Dieser Fernseher", "This TV")

    /** Wo es gerade spielt, sonst, wo es spielen würde. */
    private fun tellPlace(device: JSONObject?, on: Boolean) {
        val name = when {
            on && device != null -> if (device.text("id") == SpotifyPlayer.id) here else device.text("name")
            Spotify.device.isNotEmpty() -> Spotify.deviceName
            able && state.optBoolean("player") -> here
            else -> device?.text("name").orEmpty()
        }
        place = name
        where.set(R.drawable.i_sound, name.ifEmpty { tr("Gerät wählen", "Pick a device") })
    }

    private fun chooseDevice() = background({ Spotify.get("me/player/devices").list("devices") }) { answer ->
        if (lost(answer.exceptionOrNull())) return@background
        val all = answer.getOrNull() ?: return@background tv.toast(Spotify.problem(answer.exceptionOrNull()))
        val app = Spotify.launcher(tv)
        val devices = all.filter { it.text("id").isNotEmpty() && it.text("id") != SpotifyPlayer.id }
        val own = if (able) 1 else 0
        val choices = List(own) { here } + devices.map { it.text("name") } + listOfNotNull(app?.let { tr("Spotify auf diesem Fernseher öffnen", "Open Spotify on this TV") })
        if (choices.isEmpty()) return@background tv.toast(Spotify.problem(Refused(404, JSONObject().put("reason", "device"))))
        tv.choose(tr("Wo soll Spotify spielen?", "Where should Spotify play?"), choices, choices.indexOf(place)) { picked ->
            if (picked < own) return@choose playHere()
            val one = devices.getOrNull(picked - own)
            if (one == null) {
                runCatching { tv.startActivity(app) }
                return@choose
            }
            Spotify.pick(one.text("id"), one.text("name"))
            move(one.text("name"))
        }
    }

    private fun playHere() {
        if (!state.optBoolean("player")) {
            // Vor 1.0.4.23 verbunden: Spotify muss dem Abspielen in Skyfin erst zustimmen.
            bar.getChildAt(bar.childCount - 1).requestFocus()
            inside = null
            return welcome(more = true, again = true)
        }
        Spotify.pick("", "")
        SpotifyPlayer.start(tv)
        move(here)
    }

    /** Läuft schon etwas, zieht es um; sonst gilt die Wahl fürs nächste Abspielen. */
    private fun move(name: String) {
        place = name
        where.set(R.drawable.i_sound, name)
        if (toggle.visibility != View.VISIBLE) return
        val on = playing
        act { Spotify.send("PUT", "me/player", JSONObject().put("device_ids", JSONArray().put(Spotify.target())).put("play", on)) }
    }

    private inner class Cards(private val rows: Boolean) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        val entries = ArrayList<SpotifyEntry>()

        fun set(found: List<SpotifyEntry>) {
            entries.clear()
            entries.addAll(found)
            @SuppressLint("NotifyDataSetChanged")
            notifyDataSetChanged()
        }

        fun add(found: List<SpotifyEntry>) {
            val start = entries.size
            entries.addAll(found)
            notifyItemRangeInserted(start, found.size)
        }

        override fun getItemCount() = entries.size

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val card = if (rows) TrackRow(parent.context) else SpotifyCard(parent.context, width)
            card.layoutParams = if (rows) RecyclerView.LayoutParams(MATCH, 50.dp) else RecyclerView.LayoutParams(width, WRAP)
            val holder = object : RecyclerView.ViewHolder(card) {}
            card.setOnClickListener {
                val place = holder.bindingAdapterPosition
                val entry = entries.getOrNull(place) ?: return@setOnClickListener
                if (rows) playTrack(place) else open(entry, place)
            }
            return holder
        }

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            val entry = entries[position]
            when (val card = holder.itemView) {
                is TrackRow -> card.bind(entry.row, "${position + 1}", true, false)
                is SpotifyCard -> card.bind(entry)
            }
            // Kurz vor dem Ende schon die nächste Seite holen.
            if (position >= entries.size - 8) more?.let { next -> more = null; holder.itemView.post { next() } }
        }
    }

    private companion object {
        const val PAGE = 20

        /** Um so viel rückt die Liste hoch, wenn man in ihr nach unten geht. */
        const val SHIFT = NowBox.HEIGHT + 6
    }
}
