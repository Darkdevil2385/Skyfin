package io.github.darkdevil2385.skyfin

import android.content.Context
import android.os.Build
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Wer auf diesem Gerät angemeldet ist. Dieselbe Anmeldung gilt für die eigene Oberfläche und die eingebettete Webansicht. */
class Account(val userId: String, val token: String) {
    companion object {
        private fun store(context: Context) = context.getSharedPreferences("account", Context.MODE_PRIVATE)

        fun load(context: Context): Account? = store(context).let { saved ->
            val user = saved.getString("user", null)
            val token = saved.getString("token", null)
            if (user.isNullOrEmpty() || token.isNullOrEmpty()) null else Account(user, token)
        }

        fun save(context: Context, account: Account?) =
            store(context).edit().putString("user", account?.userId).putString("token", account?.token).apply()

        fun deviceId(context: Context): String = store(context).getString("device", null)
            ?: "skyfin-${UUID.randomUUID()}".also { store(context).edit().putString("device", it).apply() }

        fun deviceName(context: Context): String =
            runCatching { Settings.Global.getString(context.contentResolver, "device_name") }.getOrNull()?.takeIf { it.isNotBlank() } ?: Build.MODEL

        /** Die Kopfzeile verträgt nur einfache Zeichen. */
        fun header(context: Context, token: String?): String {
            val device = deviceName(context).filter { it in ' '..'~' && it != '"' }.ifBlank { "TV" }
            return "MediaBrowser Client=\"Skyfin\", Device=\"$device\", DeviceId=\"${deviceId(context)}\", Version=\"${BuildConfig.VERSION_NAME}\"" +
                if (token == null) "" else ", Token=\"$token\""
        }

        /** Trägt die Anmeldung dort ein, wo Jellyfins Webseite sie beim Start sucht. Läuft einmal je geöffneter Webansicht. */
        fun script(context: Context, server: String, serverId: String, account: Account): String {
            val entry = JSONObject().put("Id", serverId).put("Name", "Skyfin").put("ManualAddress", server).put("LastConnectionMode", 2)
                .put("UserId", account.userId).put("AccessToken", account.token).put("DateLastAccessed", System.currentTimeMillis())
            val data = JSONObject().put("Servers", JSONArray().put(entry))
            return "if(window===top)try{if(!sessionStorage.getItem('skyfin-app')){sessionStorage.setItem('skyfin-app','1');" +
                "localStorage.setItem('_deviceId2',${JSONObject.quote(deviceId(context))});" +
                "localStorage.setItem('jellyfin_credentials',${JSONObject.quote(data.toString())});" +
                "localStorage.setItem('enableAutoLogin','true');" +
                "sessionStorage.setItem('skyfin-profile',${JSONObject.quote(account.userId)})}}catch(e){}"
        }

        /** Das Gegenstück beim Verlassen: Dort kann inzwischen ein anderes Profil gewählt oder abgemeldet worden sein. */
        const val READ = "(()=>{try{const s=(JSON.parse(localStorage.getItem('jellyfin_credentials')||'{}').Servers||[])[0]||{};return (s.UserId||'')+' '+(s.AccessToken||'')}catch(e){return ''}})()"
    }
}
