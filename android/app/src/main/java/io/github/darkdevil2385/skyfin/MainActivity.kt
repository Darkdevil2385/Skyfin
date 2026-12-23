package io.github.darkdevil2385.skyfin

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.UiModeManager
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * Zeigt Skyfin so, wie es das Plugin ausliefert. Die App steuert bei, was der Browser nicht kann: Serveradresse,
 * Zurück-Taste, Bildschirmtastatur und den Player. Die Steuerung mit der Fernbedienung steht im Plugin („Remote“ in skyfin.js).
 */
class MainActivity : Activity() {
    companion object {
        /** Nur den Server suchen und dann zurückkehren. */
        const val SETUP = "setup"
        /** Diese Seite mit der Anmeldung der App zeigen, z. B. „#/search“. „Zurück“ führt von dort in die App. */
        const val ROUTE = "route"
        const val SERVER_ID = "serverId"
    }

    private val route by lazy { intent.getStringExtra(ROUTE) }
    private lateinit var frame: FrameLayout
    private var web: WebView? = null
    private var address = ""
    private var failed = false
    private var played = false

    private val tv by lazy {
        (getSystemService(UI_MODE_SERVICE) as UiModeManager).currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
            packageManager.hasSystemFeature("android.software.leanback") ||
            packageManager.hasSystemFeature("amazon.hardware.fire_tv")
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        frame = FrameLayout(this)
        setContentView(frame)
        if (!tv && Build.VERSION.SDK_INT >= 30) {
            // Am Handy nicht unter Statusleiste, Aussparung und Tastatur zeichnen.
            frame.setOnApplyWindowInsetsListener { view, insets ->
                val free = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(free.left, free.top, free.right, free.bottom)
                WindowInsets.CONSUMED
            }
        }
        val known = Server.address(this)
        if (known == null) showServer(null) else open(known)
    }

    /* ---------------------------------------------------------------- Serveradresse */

    /** Schritt 1 der Einrichtung: Die App sucht selbst, die Adresse eintippen muss nur, wessen Server nicht gefunden wird. */
    private fun showServer(problem: String?) {
        closeWeb()
        frame.removeAllViews()
        val page = layoutInflater.inflate(R.layout.server, frame, false)
        frame.addView(page)
        val input = page.findViewById<EditText>(R.id.address)
        val connect = page.findViewById<Button>(R.id.connect)
        val status = page.findViewById<TextView>(R.id.status)
        val found = page.findViewById<LinearLayout>(R.id.found)
        val busy = page.findViewById<View>(R.id.busy)
        val form = page.findViewById<View>(R.id.form)
        val manual = page.findViewById<Button>(R.id.manual)
        val search = page.findViewById<Button>(R.id.search)
        val known = Server.address(this)
        input.setText(known ?: "")

        fun tryAddress(text: String) {
            if (text.isBlank() || !connect.isEnabled) return
            connect.isEnabled = false
            (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(input.windowToken, 0)
            busy.visibility = View.VISIBLE
            status.setText(R.string.server_busy)
            thread {
                val good = Server.find(text)
                runOnUiThread {
                    if (page.parent == null) return@runOnUiThread
                    connect.isEnabled = true
                    busy.visibility = View.INVISIBLE
                    if (good == null) {
                        status.setText(R.string.server_wrong)
                        if (form.isShown) connect.requestFocus()
                    } else {
                        Server.remember(this, good)
                        open(good)
                    }
                }
            }
        }

        fun showForm() {
            manual.visibility = View.GONE
            form.visibility = View.VISIBLE
            input.requestFocus()
        }

        fun look() {
            search.visibility = View.GONE
            busy.visibility = View.VISIBLE
            status.setText(R.string.server_searching)
            thread {
                var any = 0
                Server.discover { server ->
                    runOnUiThread {
                        if (page.parent == null || server.address == known && problem != null) return@runOnUiThread
                        val button = choice("${server.name}  ·  ${server.address.substringAfter("://")}") { tryAddress(server.address) }
                        found.addView(button)
                        if (any++ == 0 && problem == null && !form.isShown) button.requestFocus()
                    }
                }
                runOnUiThread {
                    if (page.parent == null || !connect.isEnabled) return@runOnUiThread
                    busy.visibility = View.INVISIBLE
                    search.visibility = View.VISIBLE
                    status.setText(if (any > 0) R.string.server_found else R.string.server_none)
                    if (any == 0 && problem == null && !form.isShown) showForm()
                }
            }
        }

        connect.setOnClickListener { tryAddress(input.text.toString()) }
        input.setOnEditorActionListener { _, action, _ ->
            val go = action == EditorInfo.IME_ACTION_GO
            if (go) tryAddress(input.text.toString())
            go
        }
        manual.setOnClickListener { showForm() }
        search.setOnClickListener {
            found.removeAllViews()
            form.visibility = View.GONE
            manual.visibility = View.VISIBLE
            manual.requestFocus()
            look()
        }
        if (problem != null) {
            page.findViewById<TextView>(R.id.title).text = problem
            page.findViewById<View>(R.id.step).visibility = View.GONE
            found.addView(choice(getString(R.string.server_retry)) { known?.let { open(it) } })
            found.getChildAt(0).requestFocus()
        } else manual.requestFocus()
        look()
    }

    private fun choice(label: String, run: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 16f
        setTextColor(getColor(R.color.text))
        setBackgroundResource(R.drawable.button)
        stateListAnimator = null
        val height = (52 * resources.displayMetrics.density).toInt()
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height).apply { topMargin = height / 5 }
        setOnClickListener { run() }
    }

    /* ---------------------------------------------------------------- Oberfläche */

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(server: String) {
        if (intent.getBooleanExtra(SETUP, false)) {
            setResult(RESULT_OK)
            return finish()
        }
        closeWeb()
        frame.removeAllViews()
        address = server
        failed = false
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        val view = WebView(this)
        web = view
        view.setBackgroundColor(getColor(R.color.background))
        view.isFocusable = true
        view.isFocusableInTouchMode = true
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = true
            allowFileAccess = false
            allowContentAccess = false
            userAgentString = "$userAgentString SkyfinApp/${BuildConfig.VERSION_NAME}"
        }
        view.addJavascriptInterface(Bridge(), "SkyfinApp")
        // Jellyfin würde am Fernseher seine Handy- oder TV-Ansicht wählen; Skyfin baut auf der Desktop-Ansicht auf.
        if (tv && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(view, "if(window===top)try{localStorage.setItem('layout','desktop')}catch(e){}", setOf(origin(server)))
        }
        val account = if (route == null) null else Account.load(this)
        if (account != null && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            val script = Account.script(this, server, intent.getStringExtra(SERVER_ID).orEmpty(), account)
            WebViewCompat.addDocumentStartJavaScript(view, script, setOf(origin(server)))
        }
        view.webViewClient = Client()
        view.webChromeClient = WebChromeClient()
        frame.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        view.loadUrl("$server/web/${route.orEmpty()}")
        view.requestFocus()
    }

    private fun closeWeb() {
        web?.let {
            frame.removeView(it)
            it.destroy()
        }
        web = null
    }

    private fun origin(url: String): String = Regex("^https?://[^/]+", RegexOption.IGNORE_CASE).find(url)?.value ?: url

    private inner class Client : WebViewClient() {
        /** Die App zeigt nur den eigenen Server. Fremde Seiten öffnet am Handy der Browser, am Fernseher niemand. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame || origin(request.url.toString()).equals(origin(address), true)) return false
            if (!tv && request.url.scheme in setOf("http", "https")) runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame || failed) return
            failed = true
            view.post { if (web === view) showServer(getString(R.string.server_lost)) }
        }

        override fun onPageFinished(view: WebView, url: String) {
            view.postDelayed({
                if (web !== view || failed || "/Skyfin/rooms/" in view.url.orEmpty()) return@postDelayed
                view.evaluateJavascript("Boolean(window.__skyfin && window.__skyfin.remote)") { if (it != "true") toast(R.string.plugin_missing) }
            }, 6000)
        }

        /** Auf Geräten mit wenig Speicher beendet Android die Oberfläche; ohne das hier stürzt die App mit ab. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (web === view) open(address)
            return true
        }
    }

    /** Von der Seite aus aufrufbar. Bewusst klein: Auch eingebettete Trailer könnten diese Funktionen sehen. */
    private inner class Bridge {
        @JavascriptInterface
        fun tv(): Boolean = this@MainActivity.tv

        /** Wer in der App schon gewählt ist; die Webseite fragt dann nicht noch einmal „Wer schaut?“. */
        @JavascriptInterface
        fun profile(): String = if (route == null) "" else Account.load(this@MainActivity)?.userId.orEmpty()

        /** Damit am Handy steht, welches Gerät angemeldet wird. */
        @JavascriptInterface
        fun device(): String = Account.deviceName(this@MainActivity)

        @JavascriptInterface
        fun keyboard() {
            runOnUiThread { web?.let { (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(it, 0) } }
        }

        @JavascriptInterface
        fun play(request: String) {
            runOnUiThread {
                played = true
                startActivity(Intent(this@MainActivity, PlayerActivity::class.java).putExtra(PlayerActivity.REQUEST, request).putExtra(PlayerActivity.SERVER, address))
            }
        }
    }

    /* ---------------------------------------------------------------- Tasten und Lebenslauf */

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_MENU && web != null) {
            if (event.action == KeyEvent.ACTION_UP) web?.evaluateJavascript("window.__skyfin?.remote?.menu()", null)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val view = web ?: return finish()
        route?.let { start ->
            // Auf der Seite, mit der es losging, führt „Zurück“ in die App; offene Fenster schließen sich vorher.
            val back = "(()=>{const r=window.__skyfin&&window.__skyfin.remote;if(!r)return false;if(!r.dialog()&&location.hash.split('?')[0]===${JSONObject.quote(start.substringBefore('?'))})return false;return r.back()})()"
            return view.evaluateJavascript(back) { if (it != "true") leave(view) }
        }
        view.evaluateJavascript("window.__skyfin && window.__skyfin.remote ? window.__skyfin.remote.back() : false") { if (it != "true") askExit() }
    }

    /** Zurück in die eigene Oberfläche. Wer hier das Profil gewechselt hat, ist auch dort der andere. */
    private fun leave(view: WebView) {
        view.evaluateJavascript(Account.READ) { answer ->
            val (user, token) = answer.trim('"').split(' ').let { it.getOrElse(0) { "" } to it.getOrElse(1) { "" } }
            // Nichts zu finden heißt nicht abgemeldet: Vielleicht war nur der Server kurz weg.
            if (user.isNotEmpty() && token.isNotEmpty()) Account.save(this, Account(user.replace("-", ""), token))
            finish()
        }
    }

    private fun askExit() {
        if (isFinishing) return
        AlertDialog.Builder(this)
            .setTitle(R.string.exit_title)
            .setPositiveButton(R.string.exit) { _, _ -> finish() }
            .setNegativeButton(R.string.cancel, null)
            .setNeutralButton(R.string.server_change) { _, _ -> showServer(null) }
            .show()
            .getButton(AlertDialog.BUTTON_POSITIVE).requestFocus()
    }

    private fun toast(text: Int) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    override fun onPause() {
        super.onPause()
        web?.onPause()
    }

    override fun onResume() {
        super.onResume()
        web?.let {
            it.onResume()
            it.requestFocus()
            if (played) it.evaluateJavascript("window.__skyfin?.remote?.played()", null)
        }
        played = false
    }

    override fun onDestroy() {
        closeWeb()
        super.onDestroy()
    }
}
