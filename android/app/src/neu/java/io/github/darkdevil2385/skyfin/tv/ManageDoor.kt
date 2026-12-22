package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.recyclerview.widget.RecyclerView
import io.github.darkdevil2385.skyfin.R
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Profile anlegen, ändern und löschen, samt PIN, Altersgrenze und Bildschirmzeit. Das darf nur, wem der Server gehört. */
@SuppressLint("ViewConstructor")
class ManageDoor(tv: TvActivity, private var data: JSONObject) : Door(tv) {
    private val heading = words(tr("Profile verwalten", "Manage profiles"), 30f, strong = true)
    private val faces = row(tv).apply { clipChildren = false }
    private val problem = words("", 14f, 0xFFFF9A9A.toInt())
    private var sheet: View? = null
    private var pad: PinPad? = null

    init {
        inside.put(heading)
        inside.put(words(tr("Wähle ein Profil, um es zu ändern.", "Choose a profile to edit it."), 15f, SOFT), top = 8.dp)
        inside.put(faces, top = 30.dp)
        inside.put(problem, top = 14.dp)
        put(Pill(tv, R.drawable.i_check, tr("Fertig", "Done")) { leave() }, WRAP, 38.dp, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL, bottom = 34.dp)
        fill()
        // Wer eine PIN hat, gibt sie einmal ein: Sonst könnte jeder am Fernseher die Grenzen der Kinder ändern.
        val own = data.list("profiles").firstOrNull { it.optBoolean("owner") }
        if (own?.optBoolean("pin") == true && !tv.fresh) {
            inside.visibility = INVISIBLE
            val ask = PinPad(tv, own.text("name")) { pin -> check(own, pin) }
            ask.setBackgroundColor(0xFF15121C.toInt())
            pad = ask
            put(ask)
        }
    }

    private fun check(own: JSONObject, pin: String) = background({ Api.post("Skyfin/profiles/${own.text("id")}/switch", JSONObject().put("pin", pin)) }) { answer ->
        if (answer.isSuccess) {
            pad?.let(::removeView)
            pad = null
            inside.visibility = VISIBLE
            enter()
        } else pad?.wrong(why(answer.exceptionOrNull()))
    }

    override fun enter() {
        pad?.let { return Unit.also { _ -> it.focus() } }
        (faces.getChildAt(0) ?: this).requestFocus()
    }

    override fun back(): Boolean {
        if (pad == null && sheet != null) {
            close()
            return true
        }
        leave()
        return true
    }

    private fun leave() {
        tv.profilesChanged(data)
        if (!tv.closeDoor()) tv.askWho()
    }

    private fun fill() {
        faces.removeAllViews()
        val all = data.list("profiles").ifEmpty { listOf(JSONObject().put("id", Api.userId).put("name", tv.me.text("name")).put("image", tv.me.text("image")).put("owner", true)) }
        all.forEach { profile -> faces.put(Face(tv, profile) { edit(profile) }, start = 14.dp).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = 14.dp } }
        if (all.size < data.optInt("max", 8)) faces.put(Face(tv, JSONObject().put("name", tr("Neu", "New")), "+") { edit(null) }, start = 14.dp)
        faces.fence()
    }

    private fun close() {
        sheet?.let(::removeView)
        sheet = null
        inside.visibility = VISIBLE
        enter()
    }

    private fun why(problem: Throwable?): String {
        val refused = problem as? Refused
        return when (refused?.answer?.text("reason")) {
            "pin" -> tr("Die PIN stimmt nicht.", "Wrong PIN.")
            "locked" -> tr("Zu viele Versuche. Bitte in ${refused.answer.optInt("minutes")} Min. noch einmal.", "Too many attempts. Please try again in ${refused.answer.optInt("minutes")} min.")
            "name" -> tr("Diesen Namen gibt es schon.", "That name is already taken.")
            "full" -> tr("Mehr Profile gehen nicht.", "No more profiles possible.")
            "owner" -> tr("Das darf nur der Inhaber.", "Only the owner can do this.")
            else -> tr("Das hat nicht geklappt.", "That did not work.")
        }
    }

    private fun send(task: () -> JSONObject, after: () -> Unit = { close() }) {
        background(task) { answer ->
            val next = answer.getOrNull() ?: return@background tv.toast(why(answer.exceptionOrNull()))
            data = next
            tv.profilesChanged(next)
            fill()
            after()
        }
    }

    /** Ein Profil bearbeiten; null: ein neues. Gespeichert wird erst mit „Speichern“. */
    private fun edit(profile: JSONObject?) {
        val owner = profile?.optBoolean("owner") == true
        val screen = profile?.optJSONObject("screen")
        var name = profile?.text("name").orEmpty()
        var age: Int? = if (profile == null || profile.isNull("age")) null else profile.optInt("age")
        var avatar: String? = null
        var pin: String? = null
        var ownerPin: String? = null
        var minutes = screen?.optInt("minutes")?.takeIf { it > 0 }
        var from = if (screen == null || screen.isNull("from")) null else screen.optInt("from")
        var until = if (screen == null || screen.isNull("until")) null else screen.optInt("until")
        val ownerHasPin = data.list("profiles").any { it.optBoolean("owner") && it.optBoolean("pin") }

        val page = ScrollView(tv).apply { setBackgroundColor(0xFF15121C.toInt()); isVerticalScrollBarEnabled = false; isFocusable = false }
        val list = column(tv)
        list.setPadding(0, 40.dp, 0, 40.dp)
        page.addView(FrameLayout(tv).apply { put(list, 600.dp, WRAP, Gravity.TOP or Gravity.CENTER_HORIZONTAL) })
        sheet?.let(::removeView)
        sheet = page
        inside.visibility = INVISIBLE
        put(page)

        fun paint(at: Int) {
            list.removeAllViews()
            fun line(title: String, value: String, icon: Int = 0, run: (Int) -> Unit) {
                val here = list.childCount
                list.put(Line(tv, title, value, icon) { run(here) }, MATCH, 46.dp, top = 8.dp)
            }
            fun note(text: String) = list.put(label(tv, 13f, 0xFFFFCF87.toInt(), lines = 3).apply { this.text = text; setPadding(6.dp, 0, 0, 0) }, MATCH, top = 8.dp)
            list.put(label(tv, 26f, TEXT, true).apply { text = if (profile == null) tr("Neues Profil", "New profile") else name })
            line("Name", name.ifEmpty { tr("Eingeben …", "Enter …") }) { here -> tv.askText(tr("Name des Profils", "Profile name"), name) { name = it.trim().take(24); paint(here) } }
            line("Avatar", if (avatar != null) tr("Neu gewählt", "Newly chosen") else tr("Auswählen …", "Choose …")) { here -> avatars { avatar = it; paint(here) } }
            if (!owner) {
                val ages = listOf(null to tr("Keine Altersgrenze", "No age limit")) + listOf(0, 6, 12, 16).map { it to tr("bis FSK $it", "up to age $it") }
                line(tr("Altersgrenze", "Age limit"), ages.first { it.first == age }.second) { here -> tv.choose(tr("Altersgrenze", "Age limit"), ages.map { it.second }, ages.indexOfFirst { it.first == age }) { age = ages[it].first; paint(here) } }
            }
            val has = pin?.isNotEmpty() ?: (profile?.optBoolean("pin") == true)
            line("PIN", if (has) (if (pin != null) tr("Neu gesetzt", "Newly set") else tr("Gesetzt", "Set")) else tr("Keine", "None")) { here ->
                val options = listOfNotNull(tr("Neue PIN eingeben", "Enter new PIN"), if (has) tr("PIN entfernen", "Remove PIN") else null)
                tv.choose("PIN", options, -1) { at -> if (at == 0) newPin { pin = it; paint(here) } else { pin = if (profile == null) null else ""; paint(here) } }
            }
            if (!has && (owner || age == null)) note(tr("Ohne PIN kann jeder am Fernseher dieses Profil öffnen.", "Without a PIN, anyone at the TV can open this profile."))
            if (profile == null && !ownerHasPin) {
                line(tr("PIN für dein eigenes Profil, freiwillig", "PIN for your own profile, optional"), if (ownerPin == null) tr("Keine", "None") else tr("Neu gesetzt", "Newly set")) { here -> newPin { ownerPin = it; paint(here) } }
            }
            if (!owner) {
                fun spell(value: Int) = if (value % 60 == 0) tr("${value / 60} Std.", "${value / 60} h") else if (value > 60) tr("${value / 60} Std. ${value % 60} Min.", "${value / 60} h ${value % 60} min.") else tr("$value Min.", "$value min.")
                val times = listOf<Int?>(null) + listOf(30, 45, 60, 90, 120, 150, 180, 240)
                line(tr("Bildschirmzeit am Tag", "Screen time per day"), minutes?.let(::spell) ?: tr("Unbegrenzt", "Unlimited")) { here ->
                    tv.choose(tr("Bildschirmzeit am Tag", "Screen time per day"), times.map { it?.let(::spell) ?: tr("Unbegrenzt", "Unlimited") }, times.indexOf(minutes)) { minutes = times[it]; paint(here) }
                }
                fun hour(value: Int?) = value?.let { tr("$it Uhr", "%02d:00".format(it)) } ?: tr("Egal", "Any")
                val starts = listOf<Int?>(null) + (0..23)
                val ends = listOf<Int?>(null) + (1..24)
                line(tr("Darf schauen ab", "Allowed from"), hour(from)) { here -> tv.choose(tr("Darf schauen ab", "Allowed from"), starts.map(::hour), starts.indexOf(from)) { from = starts[it]; paint(here) } }
                line(tr("Darf schauen bis", "Allowed until"), hour(until)) { here -> tv.choose(tr("Darf schauen bis", "Allowed until"), ends.map(::hour), ends.indexOf(until)) { until = ends[it]; paint(here) } }
                if (screen != null && minutes != null) {
                    val used = screen.optInt("used")
                    val bonus = screen.optInt("bonus")
                    list.put(label(tv, 13f, SOFT).apply { text = tr("Heute geschaut: $used Min.", "Watched today: $used min.") + if (bonus > 0) tr("  ·  geschenkt: $bonus Min.", "  ·  extra: $bonus min.") else ""; setPadding(6.dp, 0, 0, 0) }, MATCH, top = 8.dp)
                }
                if (screen != null) line(tr("Heute 15 Minuten schenken", "Give 15 extra minutes today"), "", R.drawable.i_clock) { here ->
                    send({ Api.post("Skyfin/profiles/${profile.text("id")}/bonus", JSONObject().put("minutes", 15)) }) {
                        tv.toast(tr("15 Minuten geschenkt.", "15 minutes added."))
                        edit(data.list("profiles").first { it.text("id") == profile.text("id") })
                        ((sheet as ScrollView).getChildAt(0) as ViewGroup).getChildAt(0).let { (it as ViewGroup).getChildAt(minOf(here, it.childCount - 1)).requestFocus() }
                    }
                }
            }
            val foot = list.put(row(tv), MATCH, 46.dp, top = 22.dp)
            foot.clipChildren = false
            // Von der letzten Zeile hinunter zu „Speichern“, nicht zum Knopf, der zufällig darunter liegt.
            foot.addView(Pill(tv, R.drawable.i_check, tr("Speichern", "Save"), true) {
                if (name.isEmpty()) return@Pill tv.toast(tr("Das Profil braucht einen Namen.", "The profile needs a name."))
                if ((from == null) != (until == null) || from != null && from!! >= until!!) return@Pill tv.toast(tr("„Ab“ und „bis“ gehören zusammen, und „ab“ muss früher sein.", "“From” and “until” belong together, and “from” must be earlier."))
                val body = JSONObject().put("name", name).put("age", age ?: JSONObject.NULL).put("avatar", avatar ?: JSONObject.NULL).put("pin", pin ?: JSONObject.NULL).put("ownerPin", ownerPin ?: JSONObject.NULL)
                    .put("screenMinutes", minutes ?: JSONObject.NULL).put("screenFrom", from ?: JSONObject.NULL).put("screenUntil", until ?: JSONObject.NULL)
                send({ Api.post("Skyfin/profiles" + (profile?.let { "/" + it.text("id") } ?: ""), body) })
            })
            val save = foot.getChildAt(0)
            save.id = View.generateViewId()
            (list.getChildAt(list.childCount - 2) as? Line)?.nextFocusDownId = save.id
            foot.addView(Pill(tv, R.drawable.i_close, tr("Abbrechen", "Cancel")) { close() })
            if (profile != null && !owner) foot.addView(Pill(tv, R.drawable.i_delete, tr("Löschen", "Delete")) {
                tv.confirm(tr("Profil „$name“ mit seinem Verlauf löschen? Das lässt sich nicht rückgängig machen.", "Delete profile “$name” and its history? This cannot be undone."), tr("Löschen", "Delete")) { send({ Api.delete("Skyfin/profiles/${profile.text("id")}") }) }
            })
            (list.getChildAt(at) ?: foot).requestFocus()
        }
        paint(1)
    }

    /** Zweimal dieselben vier Ziffern. */
    private fun newPin(done: (String) -> Unit) {
        fun ask(title: String, next: (PinPad, String) -> Unit) {
            lateinit var pad: PinPad
            pad = PinPad(tv, "", title) { next(pad, it) }
            val dialog = android.app.Dialog(tv, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
            dialog.setContentView(pad)
            pad.tag = dialog
            dialog.show()
            pad.focus()
        }
        fun shut(pad: PinPad) = (pad.tag as android.app.Dialog).dismiss()
        ask(tr("Neue PIN", "New PIN")) { first, one ->
            shut(first)
            ask(tr("Noch einmal zur Sicherheit", "Once more to confirm")) { second, two -> if (one == two) { shut(second); done(one) } else second.wrong(tr("Das war eine andere PIN.", "That was a different PIN.")) }
        }
    }

    private fun avatars(done: (String) -> Unit) = AvatarDialog(tv, done).show()
}

/** Alle mitgelieferten Avatare in einem Raster. */
class AvatarDialog(private val tv: TvActivity, private val done: (String) -> Unit) : android.app.Dialog(tv, android.R.style.Theme_Black_NoTitleBar_Fullscreen) {
    private val grid = Grid(tv, 7) { null }
    private var all = emptyList<String>()

    init {
        val frame = FrameLayout(tv)
        frame.setBackgroundColor(Look.now.background)
        frame.put(label(tv, 24f, Look.now.text, true).apply { text = tr("Avatar auswählen", "Choose an avatar") }, WRAP, WRAP, left = 44.dp, top = 34.dp)
        grid.setPadding(20.dp, 12.dp, 20.dp, 40.dp)
        frame.put(grid, left = 30.dp, top = 74.dp, right = 30.dp)
        grid.adapter = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
            private val size = (tv.resources.displayMetrics.widthPixels - 100.dp - 6 * 14.dp) / 7
            override fun getItemCount() = all.size
            override fun onCreateViewHolder(parent: ViewGroup, type: Int) = object : RecyclerView.ViewHolder(CardView(tv, Kind.PERSON, size, size, false)) {}
            override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
                val id = all[position]
                val card = holder.itemView as CardView
                card.bind(Item(JSONObject().put("Id", id).put("Type", "Avatar").put("Name", "").put("skyfinPicture", address(id))))
                card.setOnClickListener { dismiss(); done(id) }
            }
        }
        setContentView(frame)
        background({ Api.array("Skyfin/avatars").let { list -> List(list.length()) { list.optString(it) } } }) { answer ->
            all = answer.getOrDefault(emptyList())
            grid.adapter!!.notifyDataSetChanged()
            grid.requestFocus()
        }
    }

    companion object {
        fun address(id: String) = Api.server + "/Skyfin/avatars/" + id.split('/').joinToString("/") { android.net.Uri.encode(it) } + ".webp"

        /** Als Profilbild des angemeldeten Kontos speichern, so wie Jellyfin selbst es tut. */
        fun save(id: String) {
            val picture = URL(address(id)).openConnection().getInputStream().use { it.readBytes() }
            val connection = URL("${Api.server}/UserImage?userId=${Api.userId}").openConnection() as HttpURLConnection
            connection.requestMethod = "POST"
            connection.connectTimeout = 8000
            connection.readTimeout = 20000
            connection.doOutput = true
            connection.setRequestProperty("Authorization", Api.auth)
            connection.setRequestProperty("Content-Type", "image/webp")
            connection.outputStream.use { it.write(Base64.encode(picture, Base64.NO_WRAP)) }
            val status = connection.responseCode
            connection.disconnect()
            if (status !in 200..299) throw Refused(status, JSONObject())
        }
    }
}
