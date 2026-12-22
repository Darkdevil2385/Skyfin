package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.PaintDrawable
import android.graphics.drawable.ShapeDrawable
import android.graphics.drawable.shapes.RectShape
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewOutlineProvider
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import io.github.darkdevil2385.skyfin.Account
import io.github.darkdevil2385.skyfin.BuildConfig
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject

/** Alles, was vor der Startseite kommt: Anmelden, „Wer schaut?“ und die Sperre der Bildschirmzeit. */
abstract class Door(val tv: TvActivity) : FrameLayout(tv) {
    protected val inside = column(tv).apply { gravity = Gravity.CENTER }

    init {
        background = object : ShapeDrawable(RectShape()) {
            override fun onBoundsChange(bounds: android.graphics.Rect) {
                super.onBoundsChange(bounds)
                paint.shader = RadialGradient(bounds.width() / 2f, 0f, bounds.width() * 0.62f, 0xFF2C1A52.toInt(), 0xFF15121C.toInt(), Shader.TileMode.CLAMP)
            }
        }
        isClickable = true
        clipChildren = false
        inside.clipChildren = false
        put(inside, MATCH, MATCH)
    }

    /** true: hier erledigt. Sonst fragt die App, ob sie sich beenden soll. */
    open fun back() = false
    open fun enter() {
        inside.requestFocus()
    }

    protected fun words(text: String, size: Float = 14f, color: Int = TEXT, strong: Boolean = false) = label(tv, size, color, strong, 6).apply {
        this.text = text
        gravity = Gravity.CENTER
    }

    protected companion object {
        const val TEXT = 0xFFE8DFF0.toInt()
        const val SOFT = 0xFFB9B0C6.toInt()
    }
}

/* ---------------------------------------------------------------- Anmelden */

/** Zeichnet [text] als QR-Code. */
fun ImageView.showCode(text: String) {
    val dots = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 1))
    val bitmap = Bitmap.createBitmap(dots.width, dots.height, Bitmap.Config.ARGB_8888)
    for (y in 0 until dots.height) for (x in 0 until dots.width) bitmap.setPixel(x, y, if (dots.get(x, y)) Color.BLACK else Color.WHITE)
    setImageDrawable(android.graphics.drawable.BitmapDrawable(resources, bitmap).apply { isFilterBitmap = false })
}

@SuppressLint("ViewConstructor")
class LoginDoor(tv: TvActivity) : Door(tv) {
    private val code = ImageView(tv)
    private val status = words("", 14f, SOFT)
    private val typed = words("", 13f, SOFT)
    private val side = column(tv)
    private val hand = Pill(tv, 0, tr("Mit Passwort anmelden", "Sign in with password")) { form() }
    private var run = 0
    private var typing = false

    init {
        inside.orientation = LinearLayout.HORIZONTAL
        show()
    }

    private fun show() {
        typing = false
        inside.removeAllViews()
        side.removeAllViews()
        code.background = box(Color.WHITE, 12f.dp)
        code.setPadding(10.dp, 10.dp, 10.dp, 10.dp)
        inside.put(code, 230.dp, 230.dp)
        side.put(words(tr("Mit dem Handy anmelden", "Sign in with your phone"), 26f, strong = true))
        listOf(
            tr("1.  Scanne den Code mit der Kamera deines Handys.", "1.  Scan the code with your phone’s camera."),
            tr("2.  Gib dort deinen Benutzernamen und dein Passwort ein.", "2.  Enter your user name and password there."),
            tr("3.  Der Fernseher meldet sich von selbst an.", "3.  The TV signs in by itself."),
        ).forEach { side.put(words(it, 15f), top = 14.dp) }
        side.put(status, top = 22.dp)
        side.put(typed, top = 8.dp)
        val foot = side.put(row(tv), top = 22.dp)
        foot.addView(hand)
        foot.addView(Pill(tv, 0, tr("Server ändern", "Change server")) { tv.setup() })
        inside.put(side, 480.dp, start = 44.dp)
        start()
    }

    override fun enter() {
        hand.requestFocus()
    }

    override fun onDetachedFromWindow() {
        run++
        super.onDetachedFromWindow()
    }

    private fun draw(text: String) = code.showCode(text)

    /** Code holen und nachfragen, ob sich jemand damit angemeldet hat. Läuft er ab, kommt von selbst ein neuer. */
    private fun start() {
        val mine = ++run
        status.text = tr("Einen Moment …", "One moment …")
        val device = JSONObject().put("app", "Skyfin").put("version", BuildConfig.VERSION_NAME).put("deviceId", Account.deviceId(tv))
            .put("device", Account.deviceName(tv)).put("title", Account.deviceName(tv))
        background({ Api.post("Skyfin/tv/open", device) }) { answer ->
            if (mine != run) return@background
            val link = answer.getOrNull()
            if (link == null) {
                status.text = tr("Die Anmeldung per Handy ist gerade nicht möglich.", "Signing in by phone is not available right now.")
                main.postDelayed({ if (mine == run) start() }, 5000)
                return@background
            }
            val text = link.text("code")
            draw("${Api.server}/Skyfin/tv#$text")
            typed.text = tr("Ohne Kamera: ", "Without a camera: ") + "${Api.server.substringAfter("://")}/Skyfin/tv  ·  ${text.take(4)}-${text.drop(4)}"
            poll(mine, link.text("secret"))
        }
    }

    private fun poll(mine: Int, secret: String) {
        background({ Api.post("Skyfin/tv/poll", JSONObject().put("secret", secret)) }) { answer ->
            if (mine != run) return@background
            val state = answer.getOrNull()
            when (state?.text("state")) {
                "done" -> return@background tv.signedIn(Account(key(state.text("userId")), state.text("token")))
                "gone" -> return@background start()
                "seen" -> status.text = tr("Dein Handy ist verbunden. Melde dich dort an.", "Your phone is connected. Sign in there.")
                else -> status.text = tr("Warte auf dein Handy …", "Waiting for your phone …")
            }
            main.postDelayed({ if (mine == run) poll(mine, secret) }, 2000)
        }
    }

    private fun form() {
        run++
        typing = true
        inside.removeAllViews()
        val box = column(tv)
        fun field(hint: String, kind: Int) = EditText(tv).apply {
            this.hint = hint
            inputType = kind
            setTextColor(TEXT)
            setHintTextColor(SOFT)
            textSize = 16f
            setSingleLine()
            background = box(0x18FFFFFF, 8f.dp, 0x40FFFFFF)
            setPadding(14.dp, 0, 14.dp, 0)
            setOnFocusChangeListener { _, has -> background = if (has) box(0x28FFFFFF, 8f.dp, Color.WHITE, 2.dp) else box(0x18FFFFFF, 8f.dp, 0x40FFFFFF) }
        }
        val name = field(tr("Benutzername", "User name"), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS)
        val secret = field(tr("Passwort", "Password"), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        val problem = words("", 14f, 0xFFFF9A9A.toInt())
        lateinit var go: Pill
        go = Pill(tv, 0, tr("Anmelden", "Sign in"), true) {
            go.isEnabled = false
            problem.text = ""
            background({ Api.post("Users/AuthenticateByName", JSONObject().put("Username", name.text.toString().trim()).put("Pw", secret.text.toString())) }) { answer ->
                go.isEnabled = true
                val done = answer.getOrNull()
                if (done != null) tv.signedIn(Account(key(done.optJSONObject("User")?.text("Id").orEmpty()), done.text("AccessToken")))
                else problem.text = if ((answer.exceptionOrNull() as? Refused)?.status == 401) tr("Name oder Passwort stimmen nicht.", "Wrong name or password.") else tr("Der Server antwortet nicht.", "The server is not responding.")
            }
        }
        secret.imeOptions = EditorInfo.IME_ACTION_DONE
        box.put(words(tr("Anmelden", "Sign in"), 26f, strong = true), MATCH)
        box.put(name, MATCH, 48.dp, top = 22.dp)
        box.put(secret, MATCH, 48.dp, top = 12.dp)
        box.put(problem, MATCH, top = 12.dp)
        val foot = box.put(row(tv), MATCH, top = 12.dp)
        foot.gravity = Gravity.CENTER
        foot.addView(go)
        foot.addView(Pill(tv, 0, tr("Zurück", "Back")) { back() })
        inside.put(box, 400.dp)
        name.requestFocus()
    }

    override fun back(): Boolean {
        if (!typing) return false
        show()
        enter()
        return true
    }
}

/* ---------------------------------------------------------------- Wer schaut? */

/** Rundes Profilbild mit Namen. */
@SuppressLint("ViewConstructor")
class Face(context: Context, profile: JSONObject, sign: String? = null, run: () -> Unit) : LinearLayout(context) {
    class Round(context: Context, private val letter: View) : ImageView(context), Frame {
        @Volatile
        override var wanted: String? = null

        init {
            scaleType = ScaleType.CENTER_CROP
        }

        override fun show(picture: Picture?) {
            setImageBitmap(picture?.bitmap)
            letter.visibility = if (picture == null) VISIBLE else GONE
        }
    }

    init {
        orientation = VERTICAL
        gravity = Gravity.CENTER_HORIZONTAL
        isFocusable = true
        isClickable = true
        clipChildren = false
        val name = profile.text("name")
        val letter = label(context, 46f, Color.WHITE, true).apply { text = sign ?: name.take(1).uppercase(); gravity = Gravity.CENTER }
        val picture = Round(context, letter)
        val disc = FrameLayout(context).apply {
            background = PaintDrawable(0xFF5A2BD8.toInt()).apply { setCornerRadius(200f.dp) }
            outlineProvider = ViewOutlineProvider.BACKGROUND
            clipToOutline = true
            put(letter)
            put(picture)
        }
        val ring = FrameLayout(context).apply { put(disc, 112.dp, 112.dp, Gravity.CENTER) }
        put(ring, 122.dp, 122.dp)
        val line = put(row(context), top = 8.dp)
        line.put(label(context, 17f, 0xFFCCC3D9.toInt()).apply { text = name })
        if (profile.optBoolean("pin")) line.put(ImageView(context).apply { setImageResource(R.drawable.i_lock); imageAlpha = 170 }, 15.dp, 15.dp, start = 5.dp)
        val age = listOf(
            if (profile.isNull("age")) "" else tr("bis ${profile.optInt("age")} Jahre", "up to age ${profile.optInt("age")}"),
            profile.optJSONObject("screen")?.let(::left).orEmpty(),
        ).filter(String::isNotEmpty).joinToString("  ·  ")
        put(label(context, 13f, 0xFF9C93AA.toInt()).apply { text = age }, top = 3.dp)
        val image = profile.text("image")
        if (image.isNotEmpty()) Images.into(picture, Api.url("Users/${profile.text("id")}/Images/Primary", "tag" to image, "fillWidth" to 224, "fillHeight" to 224, "quality" to 90))
        setOnClickListener { run() }
        setOnFocusChangeListener { _, has ->
            ring.background = if (has) PaintDrawable(Color.WHITE).apply { setCornerRadius(200f.dp) } else null
            animate().scaleX(if (has) 1.06f else 1f).scaleY(if (has) 1.06f else 1f).setDuration(110).start()
        }
    }
}

/** Was heute von der Bildschirmzeit übrig ist, für die Kachel in „Wer schaut?“. */
private fun left(screen: JSONObject): String {
    if (screen.optBoolean("blocked")) return tr("Fernsehpause", "TV break")
    if (!screen.isNull("left")) return (screen.optInt("left") / 60).let { tr("noch $it Min.", "$it min. left") }
    return if (screen.isNull("minutes")) tr("Zeitplan", "Schedule") else ""
}

@SuppressLint("ViewConstructor")
class WhoDoor(tv: TvActivity, private var data: JSONObject) : Door(tv) {
    private val faces = row(tv).apply { clipChildren = false }
    private val problem = words("", 14f, 0xFFFF9A9A.toInt())
    private val spinner = ProgressBar(tv).apply { visibility = INVISIBLE }
    private val manage = Pill(tv, R.drawable.i_edit, tr("Profile verwalten", "Manage profiles")) { tv.manage() }
    private var shown = ""
    private var asked: PinPad? = null
    private var busy = false

    init {
        inside.put(words(tr("Wer schaut?", "Who’s watching?"), 38f, strong = true))
        inside.put(faces, top = 34.dp)
        inside.put(problem, top = 16.dp)
        inside.put(spinner, 30.dp, 30.dp, top = 8.dp)
        val foot = row(tv)
        foot.clipChildren = false
        foot.addView(manage)
        foot.addView(Pill(tv, R.drawable.i_logout, tr("Abmelden", "Sign out")) { tv.askLogout() })
        put(foot, WRAP, 38.dp, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL, bottom = 34.dp)
        fill(data)
    }

    fun fill(next: JSONObject) {
        val print = next.list("profiles").joinToString { "${it.text("id")}${it.text("name")}${it.text("image")}${it.optBoolean("pin")}${it.opt("age")}" }
        data = next
        manage.visibility = if (next.optBoolean("manage")) VISIBLE else GONE
        if (print == shown || busy || asked != null) return
        shown = print
        val had = faces.focusedChild?.let { faces.indexOfChild(it) }
        faces.removeAllViews()
        next.list("profiles").forEach { profile -> faces.put(Face(tv, profile) { choose(profile) }, start = 16.dp).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = 16.dp } }
        faces.fence()
        if (had != null) faces.getChildAt(had.coerceAtMost(faces.childCount - 1))?.requestFocus()
    }

    override fun enter() {
        val at = data.list("profiles").indexOfFirst { it.text("id") == Api.userId }
        (faces.getChildAt(maxOf(at, 0)) ?: this).requestFocus()
    }

    private fun choose(profile: JSONObject) {
        if (busy) return
        val own = profile.text("id") == Api.userId
        if (own && (!profile.optBoolean("pin") || tv.fresh)) return tv.enter()
        if (profile.optBoolean("pin")) ask(profile) else change(profile, null)
    }

    private fun ask(profile: JSONObject) {
        problem.text = ""
        val pad = PinPad(tv, profile.text("name")) { change(profile, it) }
        asked = pad
        inside.visibility = GONE
        put(pad)
        pad.focus()
    }

    private fun change(profile: JSONObject, pin: String?) {
        busy = true
        spinner.visibility = VISIBLE
        background({ Api.post("Skyfin/profiles/${profile.text("id")}/switch", JSONObject().put("pin", pin ?: JSONObject.NULL)) }) { answer ->
            busy = false
            spinner.visibility = INVISIBLE
            val done = answer.getOrNull()
            if (done != null) {
                if (!done.optBoolean("same")) tv.use(Account(key(done.text("userId")), done.text("token")))
                return@background tv.enter()
            }
            val refused = answer.exceptionOrNull() as? Refused
            val text = when (refused?.answer?.text("reason")) {
                "pin" -> tr("Die PIN stimmt nicht.", "Wrong PIN.")
                "locked" -> tr("Zu viele Versuche. Bitte in ${refused.answer.optInt("minutes")} Min. noch einmal.", "Too many attempts. Please try again in ${refused.answer.optInt("minutes")} min.")
                else -> if (refused?.status == 401) return@background tv.lostLogin() else tr("Das hat nicht geklappt. Bitte noch einmal versuchen.", "That did not work. Please try again.")
            }
            asked?.wrong(text) ?: run { problem.text = text }
        }
    }

    override fun back(): Boolean {
        val pad = asked ?: return tv.closeDoor()
        asked = null
        removeView(pad)
        inside.visibility = VISIBLE
        enter()
        return true
    }
}

/** Vier Ziffern ([count] andere), mit den Pfeiltasten oder den Zifferntasten der Fernbedienung. */
@SuppressLint("ViewConstructor")
class PinPad(context: Context, name: String, title: String = tr("PIN für $name", "PIN for $name"), private val count: Int = 4, private val done: (String) -> Unit) : LinearLayout(context) {
    private val dots = row(context)
    private val problem = label(context, 14f, 0xFFFF9A9A.toInt())
    private val keys = GridLayout(context).apply { columnCount = 3 }
    private var typed = ""

    init {
        orientation = VERTICAL
        gravity = Gravity.CENTER
        put(label(context, 26f, Color.WHITE, true).apply { text = title })
        put(dots, top = 20.dp)
        put(problem, WRAP, 18.dp, top = 12.dp)
        put(keys, top = 10.dp)
        listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<").forEach { name ->
            val key = if (name.isEmpty()) View(context) else Pill(context, if (name == "<") R.drawable.i_erase else 0, if (name == "<") "" else name, hint = if (name == "<") tr("Löschen", "Delete") else name) { type(name) }
            keys.addView(key, GridLayout.LayoutParams().apply { width = 72.dp; height = 46.dp; setMargins(5.dp, 5.dp, 5.dp, 5.dp) })
        }
        paint()
    }

    fun focus() = keys.getChildAt(4).requestFocus()

    private fun paint() {
        dots.removeAllViews()
        repeat(count) { at -> dots.put(View(context), 16.dp, 16.dp, start = if (at == 0) 0 else 16.dp).background = box(if (at < typed.length) Color.WHITE else 0x22FFFFFF, 8f.dp, 0x88FFFFFF.toInt()) }
    }

    private fun type(key: String) {
        if (typed.length == count && key != "<") return
        typed = if (key == "<") typed.dropLast(1) else typed + key
        if (typed.length == 1) problem.text = ""
        paint()
        if (typed.length == count) done(typed)
    }

    fun wrong(text: String) {
        typed = ""
        problem.text = text
        paint()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val digit = event.keyCode - KeyEvent.KEYCODE_0
        if (digit in 0..9) {
            if (event.action == KeyEvent.ACTION_DOWN) type("$digit")
            return true
        }
        return super.dispatchKeyEvent(event)
    }
}

/* ---------------------------------------------------------------- Fernsehzeit vorbei */

@SuppressLint("ViewConstructor")
class LockDoor(tv: TvActivity, state: JSONObject) : Door(tv) {
    private val change = Pill(tv, R.drawable.i_person, tr("Profil wechseln", "Switch profile"), true) { tv.askWho() }

    init {
        inside.put(words(tr("Fernsehzeit vorbei", "Screen time is over"), 34f, strong = true))
        val from = state.optInt("from", -1)
        val text = if (state.text("reason") == "hours") {
            val clock = if (from >= 0) tr(" Ab %02d:%02d Uhr geht es weiter.", " Back at %02d:%02d.").format(from, 0) else ""
            tr("Um diese Zeit ist Pause.", "It’s time for a break.") + clock
        } else tr("Für heute ist Schluss. Morgen geht es weiter.", "That’s it for today. See you tomorrow.")
        inside.put(words(text, 17f, SOFT), top = 14.dp)
        val foot = inside.put(row(tv), top = 30.dp)
        foot.addView(change)
        foot.addView(Pill(tv, R.drawable.i_replay, tr("Erneut prüfen", "Check again")) { tv.checkScreen() })
    }

    override fun enter() {
        change.requestFocus()
    }
}
