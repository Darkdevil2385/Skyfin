package io.github.darkdevil2385.skyfin.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONArray

/** Trailer von YouTube im ganzen Bild. Ein gesperrter wird übersprungen, weitere stehen hinter der Taste nach oben. */
class TrailerActivity : Activity() {
    companion object {
        const val VIDEOS = "videos"
        const val SERVER = "server"
    }

    private lateinit var web: WebView
    private var videos = emptyList<Pair<String, String>>()
    private var at = 0

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        videos = runCatching { JSONArray(intent.getStringExtra(VIDEOS)).objects() }.getOrDefault(emptyList()).map { it.text("key") to it.text("name") }.filter { Regex("[\\w-]{6,20}").matches(it.first) }
        if (videos.isEmpty()) return finish()
        val frame = FrameLayout(this)
        frame.setBackgroundColor(Color.BLACK)
        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.isForMainFrame
        }
        web.addJavascriptInterface(Answer(), "Trailer")
        web.isFocusable = false
        frame.put(web)
        if (videos.size > 1) {
            val hint = label(this, 13f, 0xCCFFFFFF.toInt(), true).apply { text = tr("▲  Weitere Trailer (${videos.size})", "▲  More trailers (${videos.size})"); setShadowLayer(6f.dp, 0f, 0f, Color.BLACK) }
            frame.put(hint, WRAP, WRAP, Gravity.TOP or Gravity.END, top = 20.dp, right = 28.dp)
            hint.animate().alpha(0f).setStartDelay(6000).setDuration(600).start()
        }
        setContentView(frame)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        show()
    }

    /** Nur eine Meldung aus der Seite: zu Ende oder nicht abspielbar. */
    private inner class Answer {
        @JavascriptInterface
        fun tell(what: String) = runOnUiThread {
            if (isFinishing) return@runOnUiThread
            if (what == "end") finish()
            if (what == "error") {
                if (at + 1 < videos.size) {
                    at++
                    show()
                } else {
                    Toast.makeText(this@TrailerActivity, tr("Dieser Trailer lässt sich hier nicht abspielen.", "This trailer cannot be played here."), Toast.LENGTH_LONG).show()
                    finish()
                }
            }
        }
    }

    private fun show() {
        val server = Regex("^https?://[^/]+").find(intent.getStringExtra(SERVER).orEmpty())?.value ?: "http://localhost"
        val address = "https://www.youtube-nocookie.com/embed/${videos[at].first}?autoplay=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1&origin=$server"
        web.loadDataWithBaseURL(
            "$server/",
            """<!doctype html><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;background:#000;overflow:hidden;display:block}</style>
            <iframe id="f" src="$address" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe>
            <script>const f=document.getElementById('f');let time=0,on=false,begun=false;
            const post=m=>f.contentWindow.postMessage(JSON.stringify(m),'*'),run=(func,args)=>post({event:'command',func,args:args||[]});
            f.onload=()=>post({event:'listening',id:1,channel:'widget'});
            onmessage=e=>{if(e.source!==f.contentWindow)return;let d=e.data;try{d=JSON.parse(d)}catch(x){return}
            if(d.event==='onError')Trailer.tell('error');
            const s=d.event==='onStateChange'?d.info:d.info&&d.info.playerState;if(d.info&&d.info.currentTime!=null)time=d.info.currentTime;
            if(s===1||s===3)begun=true;if(s===1)on=true;else if(s===2)on=false;else if(s===0&&time>1)Trailer.tell('end')};
            // Gesperrte und gelöschte Videos melden nicht immer einen Fehler, sie laufen nur nie an.
            setTimeout(()=>begun||Trailer.tell('error'),12000);
            function toggle(){run(on?'pauseVideo':'playVideo')}function skip(n){time=Math.max(0,time+n);run('seekTo',[time,true])}</script>""",
            "text/html", "utf-8", null,
        )
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val run = when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "toggle()"
            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND -> "skip(-10)"
            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> "skip(10)"
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_MENU -> ""
            else -> return super.dispatchKeyEvent(event)
        }
        if (event.action == KeyEvent.ACTION_DOWN && run.isNotEmpty()) web.evaluateJavascript(run, null)
        if (event.action == KeyEvent.ACTION_UP && run.isEmpty() && videos.size > 1) {
            AlertDialog.Builder(this).setTitle("Trailer").setSingleChoiceItems(videos.map { it.second.ifEmpty { "Trailer" } }.toTypedArray(), at) { dialog, chosen ->
                dialog.dismiss()
                at = chosen
                show()
            }.show()
        }
        return true
    }

    override fun onStop() {
        super.onStop()
        if (!isFinishing) finish()
    }

    override fun onDestroy() {
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }
}
