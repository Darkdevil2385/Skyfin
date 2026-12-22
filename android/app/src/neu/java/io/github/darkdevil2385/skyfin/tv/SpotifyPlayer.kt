package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Build
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject

/**
 * Macht den Fernseher selbst zum Spotify-Gerät, mit Spotifys eigenem Web Playback SDK in einer unsichtbaren Webansicht.
 * Sie lebt nur, solange Skyfin im Vordergrund ist, und bekommt vom Server jeweils einen kurzlebigen Zugang.
 */
object SpotifyPlayer {
    private var web: WebView? = null

    /** Gerätekennung bei Spotify; leer, solange der Player nicht bereit ist. */
    @Volatile
    var id = ""
        private set

    /** Dieses Gerät kann es nicht, z. B. weil der Kopierschutz fehlt. Dann nicht immer wieder versuchen. */
    @Volatile
    var unable = false
        private set

    var playing = false
        private set
    var song = ""
        private set
    val running get() = web != null

    /** Etwas ging schief; die App zeigt es an. */
    var trouble: ((String) -> Unit)? = null
    private val listeners = LinkedHashSet<() -> Unit>()

    fun listen(listener: () -> Unit) = listeners.add(listener)
    fun forget(listener: () -> Unit) = listeners.remove(listener)
    private fun changed() = listeners.toList().forEach { it() }

    @SuppressLint("SetJavaScriptEnabled")
    fun start(activity: Activity) {
        if (web != null || unable) return
        val view = runCatching { WebView(activity) }.getOrNull() ?: return Unit.also { unable = true }
        web = view
        view.isFocusable = false
        view.settings.javaScriptEnabled = true
        view.settings.domStorageEnabled = true
        view.settings.mediaPlaybackRequiresUserGesture = false
        view.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                // Nur den Kopierschutz, den Spotify zum Abspielen braucht; nie Kamera oder Mikrofon.
                val wanted = request.resources.filter { it == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID }
                if (wanted.isEmpty()) request.deny() else request.grant(wanted.toTypedArray())
            }
        }
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.isForMainFrame

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // Dem System fehlte Speicher: Nur die Musik endet, nicht die ganze App.
                if (view === web) stop()
                return true
            }
        }
        view.addJavascriptInterface(Bridge(view), "Skyfin")
        activity.findViewById<ViewGroup>(android.R.id.content).addView(view, 0, FrameLayout.LayoutParams(1, 1))
        val name = JSONObject.quote("Skyfin (${Build.MODEL})")
        view.loadDataWithBaseURL(
            "https://appassets.androidplatform.net/",
            """<!doctype html><meta charset="utf-8"><script>
            let player, wait;
            const tell = (what, data) => Skyfin.tell(what, JSON.stringify(data || {}));
            function give(token) { const done = wait; wait = null; if (done && token) done(token); }
            window.onSpotifyWebPlaybackSDKReady = () => {
              player = new Spotify.Player({ name: $name, volume: 1, getOAuthToken: (done) => { wait = done; Skyfin.token(); } });
              player.addListener('ready', (e) => tell('ready', { id: e.device_id }));
              player.addListener('not_ready', () => tell('away'));
              player.addListener('player_state_changed', (s) => {
                const t = s && s.track_window && s.track_window.current_track;
                tell('state', { on: !!s && !s.paused, name: t ? t.name : '', by: t ? t.artists.map((a) => a.name).join(', ') : '' });
              });
              ['initialization_error', 'authentication_error', 'account_error', 'playback_error', 'autoplay_failed'].forEach((name) => player.addListener(name, (e) => tell(name, { message: e && e.message || '' })));
              player.connect();
            };
            </script><script src="https://sdk.scdn.co/spotify-player.js" onerror="tell('offline')"></script>""",
            "text/html", "utf-8", null,
        )
    }

    /** Meldungen aus der Webansicht. [from]: eine schon geschlossene hat nichts mehr zu sagen. */
    private class Bridge(private val from: WebView) {
        @JavascriptInterface
        fun token() {
            main.post {
                if (from !== web) return@post
                background({ Api.get("Skyfin/spotify/token").text("token") }) { answer ->
                    if (from === web) from.evaluateJavascript("give(${JSONObject.quote(answer.getOrDefault(""))})", null)
                }
            }
        }

        @JavascriptInterface
        fun tell(what: String, data: String) {
            main.post { if (from === web) heard(what, runCatching { JSONObject(data) }.getOrDefault(JSONObject())) }
        }
    }

    private fun heard(what: String, data: JSONObject) {
        when (what) {
            "ready" -> id = data.text("id")
            "away" -> id = ""
            "state" -> {
                val began = data.optBoolean("on") && !playing
                playing = data.optBoolean("on")
                song = listOf(data.text("name"), data.text("by")).filter { it.isNotEmpty() }.joinToString(" – ")
                // Nicht zwei Lieder zugleich, auch wenn das Handy die Musik hierher geschickt hat.
                if (began) Music.pause()
            }
            else -> {
                android.util.Log.w("Skyfin", "Spotify: $what ${data.text("message")}")
                when (what) {
                    "initialization_error" -> {
                        unable = true
                        stop()
                        trouble?.invoke(tr("Dieses Gerät kann Spotify nicht selbst abspielen. Wähle ein anderes Spotify-Gerät.", "This device cannot play Spotify itself. Pick another Spotify device."))
                    }
                    "account_error" -> trouble?.invoke(tr("Dafür braucht dieses Konto Spotify Premium.", "This account needs Spotify Premium for that."))
                    "playback_error" -> trouble?.invoke(tr("Dieses Lied lässt sich hier nicht abspielen.", "This song cannot be played here."))
                    "offline", "authentication_error" -> stop()
                }
            }
        }
        changed()
    }

    /** Wartet kurz, bis der Player bereit ist. Im Hintergrund aufrufen. */
    fun await(): String {
        repeat(40) {
            if (id.isNotEmpty() || !running) return id
            Thread.sleep(200)
        }
        return id
    }

    private fun run(command: String) {
        web?.evaluateJavascript("player && player.$command()", null)
    }

    fun pause() {
        if (playing) run("pause")
    }

    fun toggle() = run("togglePlay")
    fun next() = run("nextTrack")
    fun previous() = run("previousTrack")

    fun stop() {
        val view = web ?: return
        web = null
        id = ""
        playing = false
        song = ""
        view.evaluateJavascript("player && player.disconnect()", null)
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
        changed()
    }
}
