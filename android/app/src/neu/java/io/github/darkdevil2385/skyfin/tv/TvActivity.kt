package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentCallbacks2
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Toast
import io.github.darkdevil2385.skyfin.Account
import io.github.darkdevil2385.skyfin.MainActivity
import io.github.darkdevil2385.skyfin.PlayerActivity
import io.github.darkdevil2385.skyfin.R
import io.github.darkdevil2385.skyfin.Server
import org.json.JSONArray
import org.json.JSONObject

/** Eine Seite neben dem Menü. Sie bleibt beim Öffnen der nächsten im Speicher, damit „Zurück“ sofort da ist. */
abstract class Page(val tv: TvActivity) {
    abstract val view: View

    /** Eintrag im Menü, zu dem die Seite gehört. */
    open val tab = ""
    var last: View? = null
    open fun shown() {}
    open fun hidden() {}
    open fun refresh() {}
    open fun back() = false
    open fun focus(): Boolean = view.requestFocus()

    /** Taste einer angeschlossenen Tastatur; true, wenn die Seite sie braucht. */
    open fun key(event: KeyEvent) = false
}

/** Ein möglicher Eintrag im Menü. [optional]: steht nur da, wenn man ihn in „Skyfin anpassen“ einschaltet. */
class Entry(val key: String, val icon: Int, val name: String, val optional: Boolean = false, val run: () -> Unit)

/** Die eigene Oberfläche für den Fernseher: Alles Sichtbare steckt in der App, vom Server kommen nur Daten und Bilder. */
class TvActivity : Activity(), Choice {
    private companion object {
        const val SETUP = 1
        const val WEB = 2
        val MEDIA_KEYS = setOf(
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_PLAY, KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_NEXT,
            KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_STOP,
        )
    }

    private lateinit var root: Root
    lateinit var stage: Stage
        private set
    private lateinit var holder: FrameLayout
    private lateinit var nav: Nav
    private var door: Door? = null
    private val pages = ArrayList<Page>()
    private val page get() = pages.lastOrNull()

    /** Gerade mit Passwort angemeldet: Dann muss der Inhaber seine eigene PIN nicht noch einmal wissen. */
    var fresh = false
        private set
    private var played = false
    private var profiles = JSONObject()
    var me = JSONObject()
        private set
    var views = emptyList<JSONObject>()
        private set
    private var started = 0

    /** Filmwünsche, für die Zahl im Menü. */
    var wishes: JSONObject? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        // Über das Symbol geöffnet, während darunter schon alles läuft (Film, Raum): dorthin zurück, statt neu anzufangen.
        if (!isTaskRoot && intent.action == Intent.ACTION_MAIN) return finish()
        theme.applyStyle(R.style.Grid, true)
        Music.trouble = { toast(it) }
        SpotifyPlayer.trouble = { toast(it) }
        Music.listen(musicWatch)
        window.setBackgroundDrawable(ColorDrawable(0xFF15121C.toInt()))
        Api.start(this)
        Images.tidy()
        build()
        begin()
    }

    private fun begin() {
        when {
            Api.server.isEmpty() -> setup()
            Api.account == null -> {
                show(LoginDoor(this))
                // Sprache und Farben gelten auch schon vor der Anmeldung.
                if (Config.now.length() == 0) background({ Api.get("Skyfin/config") }) { it.getOrNull()?.let { found -> Config.now = found; if (door is LoginDoor) show(LoginDoor(this)) } }
            }
            else -> {
                profiles = Shelf.read("profile") ?: JSONObject()
                Shelf.read("start-${Api.userId}")?.let { Config.now = it.optJSONObject("config") ?: JSONObject() }
                if (several()) askWho() else enter()
                loadProfiles()
            }
        }
    }

    private fun several() = profiles.list("profiles").size > 1

    private fun loadProfiles() {
        background({ Api.get("Skyfin/profiles") }) { answer ->
            answer.getOrNull()?.let {
                profiles = it
                work.execute { Shelf.write("profile", it) }
                (door as? WhoDoor)?.fill(it)
                nav.fill()
            }
            if ((answer.exceptionOrNull() as? Refused)?.status == 401) lostLogin()
        }
    }

    /* ---------------------------------------------------------------- Server, Anmeldung, Profile */

    fun setup() {
        Server.remember(this, null)
        startActivityForResult(Intent(this, MainActivity::class.java).putExtra(MainActivity.SETUP, true), SETUP)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        if (request == SETUP) {
            if (result != RESULT_OK) return finish()
            Api.start(this)
            closeAll()
            begin()
        }
        if (request == WEB) {
            // In der Webansicht kann das Profil gewechselt oder abgemeldet worden sein.
            val before = Api.account
            val now = Account.load(this)
            Api.account = now
            if (now?.userId != before?.userId) {
                closeAll()
                if (now == null) begin() else enter()
            } else {
                page?.refresh()
                // Wurde dort abgemeldet, lehnt der Server die alte Anmeldung jetzt ab.
                loadProfiles()
            }
        }
    }

    fun signedIn(account: Account) {
        fresh = true
        use(account)
        background({ Api.get("Skyfin/profiles") }) { answer ->
            profiles = answer.getOrNull() ?: JSONObject()
            work.execute { Shelf.write("profile", profiles) }
            if (several()) askWho() else enter()
        }
    }

    fun use(account: Account) {
        // Die Musik gehört dem bisherigen Profil.
        if (account.userId != Api.userId) {
            Music.stop()
            SpotifyPlayer.stop()
            Spotify.pick("", "")
            Podcasts.forget()
        }
        Account.save(this, account)
        Api.account = account
    }

    /** Der Server kennt diese Anmeldung nicht mehr, z. B. weil sie dort entfernt wurde. */
    fun lostLogin() {
        if (door is LoginDoor || Api.account == null) return
        Account.save(this, null)
        Api.account = null
        Music.stop()
        SpotifyPlayer.stop()
        closeAll()
        begin()
    }

    fun askLogout() {
        AlertDialog.Builder(this).setTitle(tr("Auf diesem Fernseher abmelden?", "Sign out on this TV?"))
            .setPositiveButton(tr("Abmelden", "Sign out")) { _, _ ->
                val header = Api.auth
                Server.work.execute { runCatching { Server.call("POST", "${Api.server}/Sessions/Logout", header) } }
                Shelf.clear()
                lostLogin()
            }
            .setNegativeButton(tr("Abbrechen", "Cancel"), null).show().getButton(AlertDialog.BUTTON_NEGATIVE).requestFocus()
    }

    fun askWho() {
        page?.hidden()
        val known = if (profiles.length() > 0) profiles else JSONObject()
        show(WhoDoor(this, known))
        loadProfiles()
        // Wer zuletzt geschaut hat, schaut meist wieder: seine Bilder schon bereitlegen.
        if (pages.isEmpty()) work.execute {
            Shelf.read("start-${Api.userId}")?.let { saved -> saved.list("rows").take(2).forEach { row -> Row.read(row).let { HomePage.prepare(it) } } }
        }
    }

    private fun show(next: Door) {
        door?.let { root.removeView(it) }
        door = next
        holder.visibility = View.GONE
        nav.visibility = View.GONE
        root.put(next)
        next.enter()
        Clock.note("Tür")
    }

    /** Schließt „Wer schaut?“, wenn dahinter schon eine Seite offen ist. */
    fun closeDoor(): Boolean {
        val open = door ?: return false
        if (pages.isEmpty()) return false
        root.removeView(open)
        door = null
        holder.visibility = View.VISIBLE
        nav.visibility = View.VISIBLE
        page?.let { it.shown(); (it.last?.takeIf { view -> view.isShown }?.requestFocus()) ?: it.focus() }
        return true
    }

    private fun closeAll() {
        live.stop()
        listOf(userNews, libraryNews).forEach(main::removeCallbacks)
        marks.clear()
        pages.forEach { it.hidden(); holder.removeView(it.view) }
        pages.clear()
        door?.let { root.removeView(it) }
        door = null
    }

    /**
     * Ein Profil ist gewählt. Gezeigt wird sofort, was beim letzten Mal zu sehen war; was sich geändert hat,
     * kommt nach, sobald der Server antwortet.
     */
    fun enter() {
        val run = ++started
        val user = Api.userId
        closeAll()
        me = JSONObject()
        wishes = null
        Kids.policyMax = null
        fresh = false
        val saved = Shelf.read("start-$user")
        if (saved != null) {
            Config.now = saved.optJSONObject("config") ?: JSONObject()
            me = saved.optJSONObject("me") ?: JSONObject()
            views = saved.list("views")
        }
        rebuild(saved)
        val before = Config.now.toString() + Kids.print
        checkScreen(true)
        loadProfiles()
        if (!paused) live.start()
        var fonts = false
        background({
            val config = helpers.submit<JSONObject> { Config.load() }
            val person = helpers.submit<JSONObject> { Api.get("Users/Me") }
            val libraries = Api.get("UserViews", "userId" to user).list("Items").map { view ->
                JSONObject().put("Id", view.text("Id")).put("Name", view.text("Name")).put("CollectionType", view.text("CollectionType"))
            }
            val settings = config.get()
            Config.now = settings
            Titles.learn()
            fonts = Fonts.fetch(settings)
            Triple(settings, person.get(), libraries)
        }) { answer ->
            if (run != started) return@background
            val home = pages.firstOrNull() as? HomePage ?: return@background
            val (config, person, libraries) = answer.getOrElse { problem ->
                if ((problem as? Refused)?.status == 401 || (problem.cause as? Refused)?.status == 401) lostLogin() else home.failed()
                return@background
            }
            Config.now = config
            views = libraries
            me = JSONObject().put("name", person.text("Name")).put("image", person.text("PrimaryImageTag")).put("audio", person.optJSONObject("Configuration")?.text("AudioLanguagePreference").orEmpty())
                .put("next", person.optJSONObject("Configuration")?.optBoolean("EnableNextEpisodeAutoPlay", true) ?: true).put("admin", person.optJSONObject("Policy")?.optBoolean("IsAdministrator") == true)
                .put("record", person.optJSONObject("Policy")?.let { it.optBoolean("EnableLiveTvManagement") || it.optBoolean("IsAdministrator") } == true)
                .put("age", person.optJSONObject("Policy")?.let { if (it.isNull("MaxParentalRating")) null else it.optInt("MaxParentalRating") } ?: JSONObject.NULL)
            Kids.policyMax = if (me.isNull("age")) null else me.optInt("age")
            if ((fonts || config.toString() + Kids.print != before) && pages.size == 1 && door == null) rebuild(saved) else nav.fill()
            (pages.firstOrNull() as? HomePage)?.load(views)
            checkWishes()
            // Für die Auswahl in „Skyfin anpassen“.
            work.execute { runCatching { Fonts.learn() } }
        }
    }

    private fun checkWishes() {
        if (!Config.flag("wishes") || Kids.active) return
        background({ Api.get("Skyfin/wishes") }) { answer ->
            val data = answer.getOrNull() ?: return@background
            wishes = data
            menuChanged()
            data.list("wishes").firstOrNull { it.optBoolean("news") && it.text("status") == "there" }?.let { toast(tr("Dein Wunsch „${it.text("title")}“ ist da.", "Your request “${it.text("title")}” is here.")) }
        }
    }

    /** „Skyfin anpassen“: speichern und die ganze Oberfläche mit den neuen Werten neu aufbauen. */
    fun restyle(draft: JSONObject) {
        Config.keep(draft) { toast(tr("Speichern fehlgeschlagen. Der Server antwortet nicht.", "Saving failed. The server is not responding.")) }
        work.execute { Titles.learn() }
        val saved = Shelf.read("start-${Api.userId}")
        rebuild(saved)
        (pages.firstOrNull() as? HomePage)?.load(views)
        toast(tr("Gespeichert.", "Saved."))
    }

    fun settings() {
        if (Config.ready != Api.userId) return toast(tr("Einen Moment, die Einstellungen laden noch.", "One moment, settings are still loading."))
        top(SettingsPage(this))
    }

    fun menuChanged() = nav.fill()

    private fun rebuild(saved: JSONObject?) {
        Kids.policyMax = if (me.isNull("age")) null else me.optInt("age")
        Look.wear(Config.now)
        pages.forEach { it.hidden(); holder.removeView(it.view) }
        pages.clear()
        root.removeAllViews()
        build()
        door = null
        nav.fill()
        open(HomePage(this, saved))
    }

    fun save(home: JSONObject) {
        val user = Api.userId
        home.put("config", Config.now).put("me", me).put("views", JSONArray(views))
        work.execute { Shelf.write("start-$user", home) }
    }

    /* ---------------------------------------------------------------- Bildschirmzeit */

    private val live = Live { type, data -> news(type, data) }
    private val marks = HashMap<String, JSONObject>()
    private val userNews = Runnable {
        home?.let { it.marks(marks); it.renew(setOf("ContinueWatching", "NextUp", "ContinueWatchingCombined", "MyList")) }
        marks.clear()
    }
    private val libraryNews = Runnable { home?.renew(setOf("RecentlyAdded", "RecentlyReleased", "ContinueWatching", "NextUp", "ContinueWatchingCombined")) }
    private val home get() = pages.firstOrNull() as? HomePage

    /** Meldung des Servers: Auf einem anderen Gerät wurde etwas geschaut, oder die Bibliothek hat sich geändert („Live“ in skyfin.js). */
    private fun news(type: String, data: JSONObject) {
        if (type == "UserDataChanged") {
            if (data.text("UserId").isNotEmpty() && key(data.text("UserId")) != key(Api.userId)) return
            data.list("UserDataList").forEach { marks[key(it.text("ItemId"))] = it }
            if (marks.isEmpty()) return
            main.removeCallbacks(userNews)
            main.postDelayed(userNews, 1200)
        } else if (type == "LibraryChanged" && data.names("ItemsAdded").size + data.names("ItemsRemoved").size > 0) {
            main.removeCallbacks(libraryNews)
            main.postDelayed(libraryNews, 6000)
        }
    }

    private val watch = Runnable { checkScreen() }

    fun checkScreen(first: Boolean = false) {
        main.removeCallbacks(watch)
        if (Api.account == null) return
        val run = started
        background({ Api.get("Skyfin/profiles/screen") }) { answer ->
            if (run != started || door is LoginDoor) return@background
            val state = answer.getOrNull()
            if (state?.optBoolean("blocked") == true) {
                Music.pause()
                SpotifyPlayer.pause()
                if (door == null) {
                    page?.hidden()
                    show(LockDoor(this, state))
                }
            } else if (state != null && door is LockDoor) closeDoor()
            if (first && state?.optBoolean("limited") == true && !state.optBoolean("blocked") && !state.isNull("left")) {
                toast(tr("Heute noch ${duration(state.optLong("left") * 10_000_000)} Fernsehzeit", "${duration(state.optLong("left") * 10_000_000)} of screen time left today"))
            }
            // Ohne Antwort weiter nachfragen; 404 heißt, dass es dort keine Profile gibt.
            if (state?.optBoolean("limited") != false && (answer.exceptionOrNull() as? Refused)?.status != 404) main.postDelayed(watch, 30_000)
        }
    }

    /* ---------------------------------------------------------------- Aufbau und Auswahl */

    private fun build() {
        if (!::root.isInitialized) {
            root = Root()
            setContentView(root)
        }
        stage = Stage(this)
        holder = FrameLayout(this)
        holder.isFocusable = false
        nav = Nav()
        root.put(stage)
        root.put(root.rest, 1, 1)
        root.put(holder, left = 60.dp)
        root.put(nav, 60.dp, MATCH)
        root.put(Corner(this), WRAP, WRAP, Gravity.TOP or Gravity.END, top = 7.dp, right = 28.dp)
    }

    /** Verteilt die Auswahl zwischen Menü und Seite. Innerhalb der Seite regeln das die Listen selbst. */
    @SuppressLint("ViewConstructor")
    private inner class Root : FrameLayout(this@TvActivity) {
        /** Hier wartet die Auswahl, solange eine Seite noch lädt. Sonst spränge sie ins Menü und klappte es auf. */
        val rest = View(context).apply { isFocusable = true }

        override fun focusSearch(focused: View?, direction: Int): View? {
            if (door != null || focused == null) return super.focusSearch(focused, direction)
            if (focused === rest) return if (direction == View.FOCUS_LEFT) nav.entry() else page?.last?.takeIf { it.isShown } ?: focused
            val here = nav.owns(focused)
            if (here && direction == View.FOCUS_RIGHT) return page?.last?.takeIf { it.isShown && it.isAttachedToWindow } ?: super.focusSearch(focused, direction)
            // Im offenen Menü liegen Knöpfe der Seite darunter, die sonst als nächstes Ziel gälten.
            if (here && (direction == View.FOCUS_UP || direction == View.FOCUS_DOWN)) return android.view.FocusFinder.getInstance().findNextFocus(nav, focused, direction) ?: focused
            val next = super.focusSearch(focused, direction)
            val there = next != null && nav.owns(next)
            if (here) return if (there) next else focused
            if (direction == View.FOCUS_LEFT && (next == null || next === focused || there || next === rest)) return nav.entry()
            // Das Menü liegt oft näher als der nächste Knopf der Seite. Hinauf und hinunter geht es nur innerhalb der Seite.
            if (there || next === rest) return android.view.FocusFinder.getInstance().findNextFocus(holder, focused, direction)?.takeIf { it !== rest } ?: focused
            return next ?: focused
        }

        override fun requestChildFocus(child: View?, focused: View?) {
            super.requestChildFocus(child, focused)
            if (child === holder) page?.last = focused
        }
    }

    fun open(next: Page) {
        root.rest.requestFocus()
        page?.let { it.hidden(); it.view.visibility = View.GONE }
        pages.add(next)
        holder.put(next.view)
        nav.mark()
        next.shown()
        claim(next)
        Clock.note("Seite " + next.javaClass.simpleName.take(1))
    }

    /** Eine Seite hat etwas zum Auswählen bekommen. Sie erhält die Auswahl nur, wenn gerade niemand sonst sie hat. */
    fun claim(from: Page) {
        val now = currentFocus
        if (from === page && door == null && (now == null || now === root.rest || now === root)) from.focus()
    }

    private fun close(): Boolean {
        if (pages.size < 2) return false
        root.rest.requestFocus()
        pages.removeAt(pages.lastIndex).let { it.hidden(); holder.removeView(it.view) }
        val now = page!!
        now.view.visibility = View.VISIBLE
        nav.mark()
        now.shown()
        Clock.note("Zurück")
        if (now.last?.let { it.isAttachedToWindow && it.requestFocus() } != true) now.focus()
        return true
    }

    private fun home() {
        while (pages.size > 1) close()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val door = door
        if (door != null) {
            if (!door.back()) askExit()
            return
        }
        if (nav.hasFocus()) {
            if (page?.last?.requestFocus() != true) page?.focus()
            return
        }
        if (page?.back() == true || close()) return
        askExit()
    }

    private fun askExit() {
        AlertDialog.Builder(this).setTitle(R.string.exit_title)
            .setPositiveButton(R.string.exit) { _, _ -> finish() }
            .setNegativeButton(tr("Abbrechen", "Cancel"), null).show().getButton(AlertDialog.BUTTON_POSITIVE).requestFocus()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) Clock.key = event.eventTime
        if (event.keyCode == KeyEvent.KEYCODE_MENU && door == null) {
            if (event.action == KeyEvent.ACTION_UP) currentFocus?.takeIf { it is CardView || it is TrackRow || it is StationCard || it is EpisodeRow || it is MediaCard }?.performLongClick() ?: nav.entry()?.requestFocus()
            return true
        }
        // Tasten für Musik auf der Fernbedienung, egal wo man gerade ist. Vorrang hat, was gerade zu hören ist.
        if (SpotifyPlayer.song.isNotEmpty() && !Music.playing && door == null && event.keyCode in MEDIA_KEYS) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) when (event.keyCode) {
                KeyEvent.KEYCODE_MEDIA_NEXT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> SpotifyPlayer.next()
                KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_MEDIA_REWIND -> SpotifyPlayer.previous()
                KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP -> SpotifyPlayer.pause()
                else -> SpotifyPlayer.toggle()
            }
            return true
        }
        if (Music.active && door == null && event.keyCode in MEDIA_KEYS) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) when (event.keyCode) {
                KeyEvent.KEYCODE_MEDIA_NEXT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> Music.next()
                KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_MEDIA_REWIND -> Music.previous()
                KeyEvent.KEYCODE_MEDIA_PAUSE -> Music.pause()
                KeyEvent.KEYCODE_MEDIA_STOP -> Music.stop()
                else -> Music.toggle()
            }
            return true
        }
        if (event.action == KeyEvent.ACTION_DOWN && door == null && !nav.hasFocus() && page?.key(event) == true) return true
        return super.dispatchKeyEvent(event)
    }

    /* ---------------------------------------------------------------- Kleine Fenster */

    fun choose(title: String, names: List<String>, now: Int, done: (Int) -> Unit) {
        val box = AlertDialog.Builder(this).setTitle(title)
        if (now < 0) box.setItems(names.toTypedArray()) { _, at -> done(at) }
        else box.setSingleChoiceItems(names.toTypedArray(), now) { dialog, at -> dialog.dismiss(); done(at) }
        box.show()
    }

    fun confirm(title: String, yes: String, done: () -> Unit) {
        AlertDialog.Builder(this).setTitle(title).setPositiveButton(yes) { _, _ -> done() }.setNegativeButton(tr("Abbrechen", "Cancel"), null).show().getButton(AlertDialog.BUTTON_NEGATIVE).requestFocus()
    }

    fun askText(title: String, now: String, done: (String) -> Unit) {
        val field = android.widget.EditText(this).apply { setText(now); setSingleLine(); setSelection(text.length); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_DONE }
        val frame = FrameLayout(this).apply { put(field, MATCH, WRAP, left = 22.dp, top = 8.dp, right = 22.dp) }
        val box = AlertDialog.Builder(this).setTitle(title).setView(frame).setPositiveButton(android.R.string.ok) { _, _ -> done(field.text.toString()) }.setNegativeButton(tr("Abbrechen", "Cancel"), null).create()
        field.setOnEditorActionListener { _, _, _ -> box.dismiss(); done(field.text.toString()); true }
        box.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        box.show()
        field.requestFocus()
    }

    /* ---------------------------------------------------------------- Menü */

    private inner class Nav : LinearLayout(this@TvActivity) {
        private val look = Look.now
        private val closed = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(fade(look.background, 0.75f), fade(look.background, 0f)))
        private val opened = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(look.background, look.background, look.background))
        private var wide = false

        init {
            orientation = VERTICAL
            background = closed
            setPadding(10.dp, 22.dp, 10.dp, 10.dp)
        }

        inner class Button(val key: String, icon: Int, text: String, image: String? = null, count: Int = 0, run: () -> Unit) : LinearLayout(context) {
            val words = label(context, 15f, bold = true).apply { typeface = look.menu; this.text = text; setTextColor(buttonText(look.text)); isDuplicateParentStateEnabled = true }
            private val picture = ImageView(context)

            init {
                gravity = Gravity.CENTER_VERTICAL
                isFocusable = true
                isClickable = true
                setPadding(9.dp, 0, 8.dp, 0)
                background = buttonBack(0, 10f.dp)
                if (image == null) {
                    picture.setImageResource(icon)
                    picture.isDuplicateParentStateEnabled = true
                } else {
                    val round = object : Frame {
                        @Volatile
                        override var wanted: String? = null
                        override fun show(picture: Picture?) {
                            if (picture != null) this@Button.picture.setImageBitmap(picture.bitmap)
                        }
                    }
                    picture.setImageResource(icon)
                    picture.background = box(look.surface, 12f.dp)
                    picture.outlineProvider = android.view.ViewOutlineProvider.BACKGROUND
                    picture.clipToOutline = true
                    Images.into(round, image)
                }
                put(picture, 23.dp, 23.dp)
                put(words, if (count > 0) WRAP else MATCH, start = 16.dp)
                if (count > 0) {
                    put(label(context, 11f, Color.WHITE, true).apply { this.text = "$count"; background = box(look.accent, 8f.dp); setPadding(6.dp, 2.dp, 6.dp, 2.dp) }, start = 8.dp)
                    // Im zugeklappten Menü bleibt der Punkt am Symbol.
                    foreground = null
                }
                words.visibility = if (wide) VISIBLE else INVISIBLE
                contentDescription = text
                setOnClickListener { run() }
                setOnFocusChangeListener { _, _ -> post { spread() } }
            }

            fun tone(on: Boolean) {
                if (wanted) picture.imageTintList = buttonText(if (on) look.bright else fade(look.text, 0.7f))
                words.setTextColor(buttonText(if (on) look.bright else look.text))
            }

            private val wanted = image == null
        }

        fun owns(view: View) = view.parent === this || view === this

        fun entry(): View? = entries().firstOrNull { it.key == page?.tab } ?: entries().firstOrNull()

        private fun entries() = (0 until childCount).mapNotNull { getChildAt(it) as? Button }

        private fun spread() {
            val want = hasFocus()
            if (want == wide) return
            wide = want
            background = if (wide) opened else closed
            layoutParams = (layoutParams as FrameLayout.LayoutParams).apply { width = if (wide) 236.dp else 60.dp }
            entries().forEach { it.words.visibility = if (wide) VISIBLE else INVISIBLE }
        }

        fun mark() = entries().forEach { it.tone(it.key == page?.tab) }

        fun fill() {
            if (hasFocus()) return
            removeAllViews()
            val own = profiles.list("profiles").firstOrNull { it.text("id") == Api.userId }
            val image = me.text("image").takeIf { it.isNotEmpty() }?.let { Api.url("Users/${Api.userId}/Images/Primary", "tag" to it, "fillWidth" to 96, "fillHeight" to 96, "quality" to 90) }
            val person = Button("profile", R.drawable.i_account, own?.text("name") ?: me.text("name").ifEmpty { tr("Profil", "Profile") }, image) { profileMenu() }
            put(person, MATCH, 42.dp).apply { (layoutParams as LayoutParams).bottomMargin = 12.dp }
            val shown = arranged().filter { it.second }.map { it.first }
            // Passen nicht alle Einträge untereinander, rücken sie zusammen.
            val room = (resources.displayMetrics.heightPixels - 88.dp) / maxOf(1, shown.size) - 2.dp
            val count = wishes?.let { it.optInt("open") + it.optInt("news") } ?: 0
            shown.forEach { put(Button(it.key, it.icon, it.name, count = if (it.key == "wishes") count else 0, run = it.run), MATCH, minOf(42.dp, room), top = 2.dp) }
            mark()
        }
    }

    /** Alles, was im Menü stehen kann, in der Standardreihenfolge („Nav.available“ in skyfin.js). */
    private fun available(): List<Entry> {
        val list = ArrayList<Entry>()
        list.add(Entry("search", R.drawable.i_search, tr("Suche", "Search")) { top(SearchPage(this)) })
        list.add(Entry("home", R.drawable.i_home, tr("Startseite", "Home")) { home(); page?.focus() })
        if (Music.active) list.add(Entry("music-now", R.drawable.i_sound, tr("Jetzt läuft", "Now playing")) { top(NowPlayingPage(this)) })
        // Gibt es im Bereich „Musik“ nur „Meine Musik“, ist er die Musikbibliothek selbst. Sonst steht sie als eigener Punkt im Menü.
        val parts = Tabs.music
        val hub = Config.flag("music") && parts.isNotEmpty()
        val inside = if (hub && parts == listOf("mine")) views.firstOrNull { it.text("CollectionType") == "music" } else null
        if (hub) list.add(Entry("music", if (inside != null) R.drawable.i_music else R.drawable.i_headphones, tr("Musik", "Music")) { music() })
        views.filter { it !== inside }.forEach { view ->
            val icon = mapOf("movies" to R.drawable.i_movie, "tvshows" to R.drawable.i_tv, "livetv" to R.drawable.i_live, "music" to R.drawable.i_music, "musicvideos" to R.drawable.i_music, "homevideos" to R.drawable.i_photo, "photos" to R.drawable.i_photo, "playlists" to R.drawable.i_list)[view.text("CollectionType")] ?: R.drawable.i_folder
            // Die Musikbibliothek hieße meist genauso wie der Bereich.
            val same = hub && view.text("CollectionType") == "music" && view.text("Name").trim().equals(tr("Musik", "Music"), true)
            list.add(Entry(key(view.text("Id")), icon, if (same) tr("Musikbibliothek", "Music library") else view.text("Name")) { top(Tabs.page(this, view)) })
        }
        if (Config.flag("mediathek")) list.add(Entry("mediathek", R.drawable.i_video, tr("Mediatheken", "Media libraries")) { top(MediathekPage(this)) })
        list.add(Entry("favorites", R.drawable.i_heart, tr("Favoriten", "Favorites")) { top(FavoritesPage(this)) })
        if (Config.flag("randomPicker", true)) list.add(Entry("random", R.drawable.i_dice, tr("Was schau ich heute?", "What to watch?")) { top(PickPage(this)) })
        if (Config.flag("yearReview", true)) list.add(Entry("year", R.drawable.i_year, tr("Dein Jahr", "Your year")) { top(YearPage(this)) })
        if (Config.flag("wishes") && !Kids.active) list.add(Entry("wishes", R.drawable.i_wish, tr("Filmwünsche", "Requests")) { top(WishPage(this)) })
        if (Config.flag("groupRooms")) list.add(Entry("rooms", R.drawable.i_rooms, tr("Räume", "Rooms")) { top(RoomsPage(this)) })
        if (several()) list.add(Entry("profiles", R.drawable.i_group, tr("Profil wechseln", "Switch profile"), true) { askWho() })
        list.add(Entry("personalize", R.drawable.i_palette, tr("Skyfin anpassen", "Customize Skyfin"), true) { settings() })
        list.add(Entry("settings", R.drawable.i_settings, tr("Einstellungen", "Settings"), true) { web("#/mypreferencesmenu") })
        if (me.optBoolean("admin")) list.add(Entry("dashboard", R.drawable.i_apps, tr("Übersicht", "Dashboard"), true) { web("#/dashboard") })
        if (me.optBoolean("admin")) list.add(Entry("metadata", R.drawable.i_edit, tr("Metadaten-Manager", "Metadata manager"), true) { web("#/metadata") })
        list.add(Entry("logout", R.drawable.i_logout, tr("Abmelden", "Sign out"), true) { askLogout() })
        return list
    }

    /** Bereich „Musik“ mit seinen Reitern. „Meine Musik“ ist die erste Musikbibliothek; ohne sie geht es beim nächsten Reiter los. */
    private fun music() {
        val parts = Tabs.music
        val library = views.firstOrNull { it.text("CollectionType") == "music" }.takeIf { "mine" in parts }
        val none = JSONObject().put("Id", "").put("Name", tr("Musik", "Music")).put("CollectionType", "music")
        top(if (library != null) Tabs.page(this, library, menu = "music") else Tabs.page(this, none, parts.firstOrNull { it != "mine" } ?: "mine", "music"))
    }

    /** Führt [run] nur aus, wenn noch Bildschirmzeit übrig ist. */
    fun inTime(run: () -> Unit) = background({ runCatching { Api.get("Skyfin/profiles/screen").optBoolean("blocked") }.getOrDefault(false) }) { answer ->
        if (answer.getOrDefault(false)) checkScreen() else run()
    }

    /** Ein Radiosender; die Bildschirmzeit gilt auch hier. */
    fun listenRadio(station: Item) = background({ runCatching { Api.get("Skyfin/profiles/screen").optBoolean("blocked") }.getOrDefault(false) }) { answer ->
        if (answer.getOrDefault(false)) return@background checkScreen()
        // Derselbe Sender läuft schon: nur den Player zeigen, nicht neu verbinden.
        if (!Music.playing || Music.now?.id != station.id) Music.radio(station)
        // Im Reiter „Radio“ steht der große Player schon oben.
        val here = page as? RadioPage
        if (here != null) here.playing() else if (page !is NowPlayingPage) open(NowPlayingPage(this))
    }

    /** Eine Podcast-Folge; läuft sie schon, nur den Player zeigen. */
    fun listenPodcast(episode: Item) = inTime {
        if (Music.now?.id != episode.id) Music.podcast(episode) else if (!Music.playing) Music.toggle()
        val here = page as? PodcastPage
        if (here != null) here.playing() else if (page !is NowPlayingPage) open(NowPlayingPage(this))
    }

    /** In der Reihenfolge des Nutzers. Was er noch nicht kennt, steht hinter seinem Nachbarn aus der Standardreihenfolge. */
    fun arranged(config: JSONObject = Config.now): List<Pair<Entry, Boolean>> {
        val all = available()
        val out = ArrayList<Pair<Entry, Boolean>>()
        config.optJSONArray("navItems").objects().forEach { row -> all.firstOrNull { it.key == row.text("key") && out.none { known -> known.first.key == it.key } }?.let { out.add(it to row.optBoolean("on", true)) } }
        all.forEachIndexed { at, entry ->
            if (out.any { it.first.key == entry.key }) return@forEachIndexed
            val before = if (at == 0) -1 else out.indexOfFirst { it.first.key == all[at - 1].key }
            out.add(before + 1, entry to !entry.optional)
        }
        return out
    }

    private fun profileMenu() {
        val list = ArrayList<Pair<String, () -> Unit>>()
        if (several()) list.add(tr("Profil wechseln", "Switch profile") to { askWho() })
        if (profiles.optBoolean("manage")) list.add((if (several()) tr("Profile verwalten", "Manage profiles") else tr("Profile anlegen", "Create profiles")) to { manage() })
        list.add(tr("Skyfin anpassen", "Customize Skyfin") to { settings() })
        list.add(tr("Avatar auswählen", "Choose an avatar") to { avatar() })
        list.add(tr("Jellyfin-Einstellungen", "Jellyfin settings") to { web("#/mypreferencesmenu") })
        if (me.optBoolean("admin")) list.add(tr("Server-Übersicht", "Server dashboard") to { web("#/dashboard") })
        list.add(tr("Weboberfläche öffnen", "Open the web interface") to { web("#/home") })
        list.add(tr("Abmelden", "Sign out") to { askLogout() })
        choose(me.text("name").ifEmpty { tr("Profil", "Profile") }, list.map { it.first }, -1) { list[it].second() }
    }

    fun manage() {
        page?.hidden()
        show(ManageDoor(this, profiles))
    }

    fun profilesChanged(next: JSONObject) {
        profiles = next
        work.execute { Shelf.write("profile", next) }
        nav.fill()
    }

    private fun avatar() = AvatarDialog(this) { id ->
        background({ AvatarDialog.save(id); Api.get("Users/Me").text("PrimaryImageTag") }) { answer ->
            answer.getOrNull()?.let { me.put("image", it); nav.fill(); loadProfiles() }
            toast(if (answer.isSuccess) tr("Dein Avatar ist gespeichert.", "Your avatar has been saved.") else if ((answer.exceptionOrNull() as? Refused)?.status == 403) tr("Dieses Konto darf sein Bild nicht ändern.", "This account may not change its picture.") else tr("Das hat nicht geklappt.", "That did not work."))
        }
    }.show()

    /** Aus dem Menü geöffnet: Die Seite liegt direkt über der Startseite. */
    fun top(next: Page) {
        home()
        open(next)
    }

    /** Jellyfins eigene Seiten (Konto, Server) zeigt die Webansicht. */
    fun web(route: String) {
        val server = Api.server
        background({ JSONObject(Server.call("GET", "$server/System/Info/Public", Api.auth)).text("Id") }) { answer ->
            val id = answer.getOrNull() ?: return@background toast(tr("Der Server antwortet nicht.", "The server is not responding."))
            startActivityForResult(Intent(this, MainActivity::class.java).putExtra(MainActivity.ROUTE, route).putExtra(MainActivity.SERVER_ID, id), WEB)
        }
    }

    fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    /* ---------------------------------------------------------------- Titel öffnen und abspielen */

    override fun open(item: Item, row: Row?) {
        if (row?.play == true && item.playable) return play(item)
        val inside = "ParentId" to item.id
        when (item.type) {
            "Person", "MusicArtist" -> open(PersonPage(this, item))
            "Genre" -> open(facet(item, "GenreIds"))
            "Studio" -> open(facet(item, "StudioIds"))
            "More" -> views.firstOrNull { key(it.text("Id")) == key(item.json.text("skyfinParent")) }.let { view ->
                val types = mapOf("movies" to "Movie", "tvshows" to "Series", "music" to "MusicAlbum")[view?.text("CollectionType")] ?: "Movie,Series"
                open(LibraryPage(this, item.json.text("skyfinTitle").ifEmpty { tr("Zuletzt hinzugefügt", "Recently added") }, view?.let { key(it.text("Id")) } ?: "", "ParentId" to view?.text("Id"), "IncludeItemTypes" to types, kind = if (types == "MusicAlbum") Kind.SQUARE else Kind.POSTER, memory = "", start = "DateCreated"))
            }
            "Movie", "Series", "Episode", "BoxSet", "Cinema", "Video", "MusicVideo" -> open(DetailPage(this, item))
            "Season" -> open(DetailPage(this, Item(JSONObject().put("Id", item.seriesId).put("Type", "Series").put("Name", item.json.text("SeriesName")))))
            "MusicAlbum" -> open(AlbumPage(this, item))
            "Playlist" -> if (item.json.text("MediaType") == "Video") open(LibraryPage(this, item.name, "", inside, "Recursive" to false, kind = Kind.SQUARE, memory = "", start = "ParentIndexNumber,IndexNumber")) else open(AlbumPage(this, item))
            "Audio" -> listen(item)
            Music.RADIO -> Radio.play(this, item)
            Music.PODCAST -> Podcasts.play(this, item)
            "Folder", "PhotoAlbum", "CollectionFolder", "UserView" -> open(LibraryPage(this, item.name, "", inside, "Recursive" to false, kind = Kind.WIDE, memory = "ordner"))
            "Photo" -> PhotoView(this, item).show()
            else -> if (item.playable) play(item) else web("#/details?id=${item.id}")
        }
    }

    private fun facet(item: Item, name: String): LibraryPage {
        val types = item.json.text("skyfinTypes").ifEmpty { "Movie,Series" }
        return LibraryPage(this, item.name, "", name to item.id, "ParentId" to item.json.text("skyfinParent").ifEmpty { null }, "IncludeItemTypes" to types, kind = if (types == "MusicAlbum") Kind.SQUARE else Kind.POSTER, memory = "")
    }

    override fun look(item: Item, row: Row?) {
        (page as? HomePage)?.look()
    }

    override fun turned(row: Row) {
        (page as? HomePage)?.turned(row)
    }

    override fun menu(item: Item) = menu(item, false)

    /** [here]: aus der Seite dieses Titels heraus; dorthin muss dann nichts mehr führen. */
    fun menu(item: Item, here: Boolean) {
        if (item.cinema != null) return open(DetailPage(this, item))
        if (item.facet || item.type in setOf("More", "Chapter", "TvChannel", "Program")) return
        val list = ArrayList<Pair<String, () -> Unit>>()
        if (item.position > 0) list.add(tr("Fortsetzen", "Resume") to { play(item) })
        if (item.playable || item.type == "Series") list.add((if (item.position > 0) tr("Von Anfang an", "From the beginning") else tr("Abspielen", "Play")) to { play(item, true) })
        if (!here && item.type in setOf("Movie", "Series", "Episode", "BoxSet", "Video", "MusicVideo")) list.add(tr("Details", "Details") to { open(DetailPage(this, item)) })
        if (hasTrailer(item)) list.add("Trailer" to { trailer(item) })
        if (item.episode && item.seriesId.isNotEmpty()) list.add(tr("Zur Serie", "Go to series") to { open(Item(JSONObject().put("Id", item.seriesId).put("Type", "Series").put("Name", item.title)), null) })
        list.add((if (item.favorite) tr("Nicht mehr merken", "Remove from my list") else tr("Merken", "Add to my list")) to { mark(item, true) })
        if (item.type !in setOf("Person", "MusicArtist", "Photo")) list.add((if (item.played) tr("Als ungesehen markieren", "Mark as unwatched") else tr("Als gesehen markieren", "Mark as watched")) to { mark(item, false) })
        AlertDialog.Builder(this).setTitle(listOf(item.title, item.number).filter(String::isNotEmpty).joinToString(" · "))
            .setItems(list.map { it.first }.toTypedArray()) { _, at -> list[at].second() }.show()
    }

    fun mark(item: Item, favorite: Boolean, done: () -> Unit = {}) {
        val on = !(if (favorite) item.favorite else item.played)
        background({ Api.mark(item, favorite, on) }) { answer ->
            if (answer.isFailure) toast(tr("Das hat nicht geklappt.", "That did not work.")) else {
                done()
                pages.forEach { it.refresh() }
            }
        }
    }

    /** [from]: Startstelle, z. B. ein Kapitel. Sonst geht es dort weiter, wo man aufgehört hat. */
    fun play(item: Item, again: Boolean = false, source: String? = null, audio: Int? = null, subtitle: Int? = null, from: Long? = null) {
        if (item.type == "Audio") listen(item) else video(item, again, source, audio, subtitle, from)
    }

    private fun video(item: Item, again: Boolean, source: String?, audio: Int?, subtitle: Int?, from: Long?) = launch {
        val user = "userId" to Api.userId
        // Serie: die nächste offene Folge. Sammlung: der erste ungesehene Teil.
        val first = when (item.type) {
            "Series" -> Kids.filter(Api.get("Shows/NextUp", user, "seriesId" to item.id, "limit" to 1).list("Items").map(::Item)).firstOrNull()
                ?: Kids.filter(Api.get("Shows/${item.id}/Episodes", user, "limit" to 1, "isMissing" to false).list("Items").map(::Item)).firstOrNull()
            "BoxSet" -> Api.items("Items", "ParentId" to item.id).let { all -> all.firstOrNull { !it.played } ?: all.firstOrNull() }
            else -> item
        } ?: error("leer")
        val ids = ArrayList<String>().apply { add(if (first.type == "Program") first.json.text("ChannelId") else first.id) }
        if (first.episode && first.seriesId.isNotEmpty()) runCatching {
            Api.get("Shows/${first.seriesId}/Episodes", user, "startItemId" to first.id, "limit" to 20, "isMissing" to false).list("Items")
                .filter { it.text("Id") != first.id && it.text("LocationType") != "Virtual" }.forEach { ids.add(it.text("Id")) }
        }
        if (first.type == "Audio" && first.json.text("AlbumId").isNotEmpty()) runCatching {
            val album = Api.items("Items", "ParentId" to first.json.text("AlbumId"), "IncludeItemTypes" to "Audio", "SortBy" to "ParentIndexNumber,IndexNumber,SortName").map { it.id }
            ids.addAll(album.drop(album.indexOf(first.id) + 1))
        }
        request(ids, from ?: if (again) 0 else first.position).put("mediaSourceId", source ?: "").put("audio", audio ?: JSONObject.NULL).put("subtitle", subtitle ?: JSONObject.NULL)
            .put("live", first.type == "TvChannel" || first.type == "Program").put("episodes", first.episode)
    }

    /** Mehrere Titel hintereinander, z. B. eine ganze Bibliothek zufällig. */
    fun playList(load: () -> List<Item>) = launch { request(load().filter { it.playable }.map { it.id }.ifEmpty { error("leer") }, 0) }

    private fun request(ids: List<String>, ticks: Long) = JSONObject().put("auth", Api.auth).put("userId", Api.userId).put("ids", JSONArray(ids)).put("startTicks", ticks)
        .put("mediaSourceId", "").put("audio", JSONObject.NULL).put("subtitle", JSONObject.NULL).put("audioLanguage", me.text("audio"))
        .put("autoNext", me.optBoolean("next", true)).put("list", Config.flag("playerNextEpisodes", true)).put("sleep", Config.flag("sleepTimer", true)).put("accent", Look.now.accent).put("english", Texts.language != "de")
        .put("subtitles", JSONObject().put("size", Config.playback.text("subSize")).put("color", Config.playback.text("subColor")).put("back", Config.playback.text("subBack")))
        .put("skipSegments", Config.playback.text("skipSegments")).put("resumeBack", Config.playback.optInt("resumeBack"))
        .put("stillWatching", Config.playback.optInt("stillWatching", 3))

    private fun launch(prepare: () -> JSONObject) {
        if (played) return
        played = true
        background(prepare) { answer ->
            val request = answer.getOrNull()
            if (request == null || isFinishing) {
                played = false
                return@background toast(tr("Die Wiedergabe hat nicht geklappt.", "Playback did not work."))
            }
            page?.hidden()
            startActivity(Intent(this, PlayerActivity::class.java).putExtra(PlayerActivity.REQUEST, request.toString()).putExtra(PlayerActivity.SERVER, Api.server))
        }
    }

    /* ---------------------------------------------------------------- Musik */

    /** Ein einzelnes Lied: mit dem Rest seines Albums, wie man es erwartet. */
    fun listen(song: Item) = background({
        val album = song.json.text("AlbumId")
        if (album.isEmpty()) listOf(song)
        else Api.items("Items", "ParentId" to album, "IncludeItemTypes" to "Audio", "Recursive" to true, "SortBy" to "ParentIndexNumber,IndexNumber,SortName").ifEmpty { listOf(song) }
    }) { answer ->
        val list = answer.getOrDefault(listOf(song))
        listen(list, list.indexOfFirst { it.id == song.id }.coerceAtLeast(0))
    }

    /** Bildschirmzeit gilt auch für Musik. Antwortet niemand, wird abgespielt; gesperrt wird dann in der Oberfläche. */
    fun listen(list: List<Item>, at: Int, shuffle: Boolean = false) = background({ runCatching { Api.get("Skyfin/profiles/screen").optBoolean("blocked") }.getOrDefault(false) }) { answer ->
        if (answer.getOrDefault(false)) return@background checkScreen()
        Music.play(list, at, shuffle)
    }

    fun songMenu(song: Item, songs: List<Item>, play: () -> Unit = { listen(song) }) {
        val list = ArrayList<Pair<String, () -> Unit>>()
        list.add(tr("Abspielen", "Play") to play)
        if (Music.active) {
            list.add(tr("Als Nächstes spielen", "Play next") to { Music.addNext(songs); toast(tr("Kommt als Nächstes.", "Playing next.")) })
            list.add(tr("Zur Warteschlange hinzufügen", "Add to queue") to { Music.addEnd(songs); toast(tr("Zur Warteschlange hinzugefügt.", "Added to the queue.")) })
        }
        artistOf(song)?.let { artist -> list.add(tr("Zum Interpreten", "Go to artist") to { open(PersonPage(this, artist)) }) }
        list.add((if (song.favorite) tr("Nicht mehr merken", "Remove from my list") else tr("Merken", "Add to my list")) to { mark(song, true) })
        AlertDialog.Builder(this).setTitle(song.name).setItems(list.map { it.first }.toTypedArray()) { _, at -> list[at].second() }.show()
    }

    fun queueMenu(song: Item, at: Int) {
        val list = ArrayList<Pair<String, () -> Unit>>()
        list.add(tr("Abspielen", "Play") to { Music.jump(at) })
        if (at != Music.at) list.add(tr("Aus der Warteschlange entfernen", "Remove from queue") to { Music.remove(at) })
        song.json.text("AlbumId").takeIf { it.isNotEmpty() }?.let { album -> list.add(tr("Zum Album", "Go to album") to { open(AlbumPage(this, Item(JSONObject().put("Id", album).put("Type", "MusicAlbum").put("Name", song.json.text("Album"))))) }) }
        artistOf(song)?.let { artist -> list.add(tr("Zum Interpreten", "Go to artist") to { open(PersonPage(this, artist)) }) }
        list.add(tr("Musik beenden", "Stop music") to { Music.stop() })
        AlertDialog.Builder(this).setTitle(song.name).setItems(list.map { it.first }.toTypedArray()) { _, choice -> list[choice].second() }.show()
    }

    private fun artistOf(song: Item): Item? {
        val one = song.json.list("ArtistItems").firstOrNull() ?: song.json.list("AlbumArtists").firstOrNull() ?: return null
        return Item(JSONObject().put("Id", one.text("Id")).put("Name", one.text("Name")).put("Type", "MusicArtist"))
    }

    /** Der Eintrag „Jetzt läuft“ kommt und geht mit der Musik. */
    private var musicShown = false
    private val musicWatch: () -> Unit = {
        if (Music.active != musicShown && ::nav.isInitialized) {
            musicShown = Music.active
            nav.fill()
            if (!musicShown && page is NowPlayingPage) close()
        }
    }

    /* ---------------------------------------------------------------- Trailer, gemeinsam schauen */

    fun hasTrailer(item: Item): Boolean {
        if (!Config.flag("trailersEnabled", true)) return false
        if (item.cinema != null) return Config.flag("tmdbTrailers")
        if (item.type != "Movie" && item.type != "Series") return false
        return item.json.optInt("LocalTrailerCount") > 0 || item.json.list("RemoteTrailers").isNotEmpty() || Config.flag("tmdbTrailers") && Movies.number(item.json, "Tmdb").isNotEmpty()
    }

    /** Der eigene Trailer aus der Bibliothek und die von YouTube (Schlüssel und Name). */
    private fun trailers(item: Item): Pair<Item?, Map<String, String>> {
        val cinema = item.cinema
        val full = if (cinema != null || item.json.has("LocalTrailerCount")) item else Api.item(item.id)
        val own = if (full.json.optInt("LocalTrailerCount") == 0) null else runCatching {
            val text = Api.request("GET", Api.url("Items/${full.id}/LocalTrailers", "userId" to Api.userId))
            (if (text.startsWith("[")) JSONArray(text).objects() else JSONObject(text).list("Items")).firstOrNull()?.let(::Item)
        }.getOrNull()
        val videos = LinkedHashMap<String, String>()
        val number = cinema?.text("id") ?: Movies.number(full.json, "Tmdb")
        if (own == null && number.isNotEmpty() && Config.flag("tmdbTrailers")) runCatching {
            val series = if (cinema != null) cinema.text("media") == "tv" else full.type == "Series"
            Api.array("Skyfin/trailers", "tmdbId" to number, "type" to if (series) "tv" else "movie", "lang" to Texts.language).objects().forEach { videos.putIfAbsent(it.text("key"), it.text("name")) }
        }
        full.json.list("RemoteTrailers").forEach { one ->
            Regex("(?:youtube(?:-nocookie)?\\.com/(?:watch\\?(?:.*&)?v=|embed/|shorts/)|youtu\\.be/)([\\w-]{6,})", RegexOption.IGNORE_CASE).find(one.text("Url"))?.let { videos.putIfAbsent(it.groupValues[1], one.text("Name")) }
        }
        return own to videos
    }

    fun trailer(item: Item) = background({ trailers(item) }) { answer ->
        val (own, videos) = answer.getOrNull() ?: return@background toast(tr("Der Server antwortet nicht.", "The server is not responding."))
        if (own != null) return@background play(own, true)
        if (videos.isEmpty()) return@background toast(tr("Zu diesem Titel gibt es keinen Trailer.", "There is no trailer for this title."))
        page?.hidden()
        startActivity(Intent(this, TrailerActivity::class.java).putExtra(TrailerActivity.SERVER, Api.server).putExtra(TrailerActivity.VIDEOS, JSONArray().also { all -> videos.forEach { (key, name) -> all.put(JSONObject().put("key", key).put("name", name)) } }.toString()))
    }

    /** Öffnet einen Raum des Plugins; Freunde kommen per Link oder QR-Code dazu. */
    fun room(item: Item) {
        toast(tr("Der Raum wird vorbereitet …", "Preparing the room …"))
        background({ Api.post("Skyfin/rooms?itemId=${item.id}") }) { answer ->
            if (isFinishing || paused) return@background
            val room = answer.getOrNull() ?: return@background toast(
                when ((answer.exceptionOrNull() as? Refused)?.status) {
                    404 -> tr("Für diesen Titel lässt sich kein Raum öffnen.", "A room cannot be opened for this title.")
                    502 -> tr("Der Server konnte das Video nicht vorbereiten.", "The server could not prepare the video.")
                    503 -> tr("Es sind schon zu viele Räume offen.", "Too many rooms are already open.")
                    else -> tr("Der Raum konnte nicht geöffnet werden.", "The room could not be opened.")
                }
            )
            startActivity(Intent(this, RoomActivity::class.java).putExtra(RoomActivity.ROOM, room.text("id")).putExtra(RoomActivity.KEY, room.text("hostKey")))
        }
    }

    /* ---------------------------------------------------------------- Lebenslauf */

    private var paused = false

    override fun onResume() {
        super.onResume()
        if (!paused) return
        paused = false
        if (door == null) page?.shown()
        if (Api.account != null && pages.isNotEmpty()) {
            checkScreen()
            live.start()
        }
        if (played) {
            played = false
            // Der Player meldet den Stand beim Schließen; die Seite soll ihn schon kennen.
            main.postDelayed({ pages.forEach { it.refresh() } }, 900)
        }
    }

    override fun onPause() {
        super.onPause()
        paused = true
        live.stop()
        main.removeCallbacks(watch)
        page?.hidden()
    }

    override fun onStop() {
        super.onStop()
        // Weg aus Skyfin oder ein Film beginnt: Die Musik soll nicht darüber weiterlaufen.
        Music.pause()
        // Spotify gibt dabei auch den Speicher frei; die Stelle im Lied merkt sich Spotify selbst.
        SpotifyPlayer.stop()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) Images.shrink()
    }

    override fun onDestroy() {
        started++
        Music.forget(musicWatch)
        if (isTaskRoot) Music.stop()
        if (isTaskRoot) SpotifyPlayer.stop()
        live.stop()
        super.onDestroy()
    }
}
