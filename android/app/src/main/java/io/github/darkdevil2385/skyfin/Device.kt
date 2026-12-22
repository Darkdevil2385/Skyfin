package io.github.darkdevil2385.skyfin

import android.content.Context
import android.media.MediaCodecList
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.AudioCapabilities
import org.json.JSONArray
import org.json.JSONObject

/** Beschreibt dem Server, was dieses Gerät selbst abspielen kann. Alles andere rechnet er um. */
@OptIn(UnstableApi::class)
object Device {
    private fun obj(vararg pairs: Pair<String, Any>) = JSONObject().apply { pairs.forEach { (key, value) -> put(key, value) } }

    private fun condition(property: String, test: String, value: String) =
        obj("Condition" to test, "Property" to property, "Value" to value, "IsRequired" to false)

    fun profile(context: Context): JSONObject {
        val codecs = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { !it.isEncoder }
        fun decodes(mime: String) = codecs.any { codec -> codec.supportedTypes.any { it.equals(mime, true) } }

        /** Größtes Bild, das ein Decoder für dieses Format schafft. */
        fun widest(mime: String) = codecs.mapNotNull { codec ->
            codec.supportedTypes.firstOrNull { it.equals(mime, true) }?.let { type ->
                runCatching { codec.getCapabilitiesForType(type).videoCapabilities?.supportedWidths?.upper }.getOrNull()
            }
        }.maxOrNull() ?: 0

        fun knows(mime: String, profile: Int) = codecs.any { codec ->
            codec.supportedTypes.any { it.equals(mime, true) } &&
                runCatching { codec.getCapabilitiesForType(mime).profileLevels.any { it.profile == profile } }.getOrDefault(false)
        }

        val video = listOf(
            "h264" to "video/avc", "hevc" to "video/hevc", "vp8" to "video/x-vnd.on2.vp8", "vp9" to "video/x-vnd.on2.vp9",
            "av1" to "video/av01", "mpeg2video" to "video/mpeg2", "mpeg4" to "video/mp4v-es",
        ).filter { decodes(it.second) }

        // Ton: entweder rechnet das Gerät ihn selbst um, oder der Verstärker am HDMI-Kabel nimmt ihn unverändert.
        val output = AudioCapabilities.getCapabilities(context, AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).build(), null)
        val audio = listOf(
            Triple("aac", "audio/mp4a-latm", null), Triple("mp3", "audio/mpeg", null), Triple("flac", "audio/flac", null),
            Triple("opus", "audio/opus", null), Triple("vorbis", "audio/vorbis", null),
            Triple("ac3", "audio/ac3", C.ENCODING_AC3), Triple("eac3", "audio/eac3", C.ENCODING_E_AC3),
            Triple("dts", "audio/vnd.dts", C.ENCODING_DTS), Triple("truehd", "audio/true-hd", C.ENCODING_DOLBY_TRUEHD),
        ).filter { (_, mime, encoding) -> decodes(mime) || (encoding != null && output.supportsEncoding(encoding)) }.map { it.first } + "pcm_s16le"

        val limits = JSONArray()
        video.forEach { (name, mime) ->
            val rules = JSONArray()
            widest(mime).takeIf { it > 0 }?.let { rules.put(condition("Width", "LessThanEqual", it.toString())) }
            if (name == "h264") rules.put(condition("VideoBitDepth", "LessThanEqual", "8"))
            if (name == "hevc") {
                // Main10 hat in Android die Nummer 2. Reines Dolby Vision ohne passenden Decoder wäre grün-violett.
                if (!knows(mime, 2)) rules.put(condition("VideoBitDepth", "LessThanEqual", "8"))
                if (!decodes("video/dolby-vision")) rules.put(condition("VideoRangeType", "NotEquals", "DOVI"))
            }
            if (rules.length() > 0) limits.put(obj("Type" to "Video", "Codec" to name, "Conditions" to rules))
        }

        val copy = video.map { it.first }.filter { it == "h264" || it == "hevc" }.ifEmpty { listOf("h264") }
        val sound = audio.filter { it in setOf("aac", "ac3", "eac3") }.ifEmpty { listOf("aac") }
        return obj(
            "Name" to "Skyfin Android",
            "MaxStreamingBitrate" to 200_000_000,
            "MaxStaticBitrate" to 200_000_000,
            "DirectPlayProfiles" to JSONArray().put(
                obj(
                    "Type" to "Video", "Container" to "mkv,mp4,m4v,mov,webm,ts,mpegts,m2ts",
                    "VideoCodec" to video.joinToString(",") { it.first }, "AudioCodec" to audio.joinToString(","),
                )
            ).put(obj("Type" to "Audio", "Container" to "mp3,flac,m4a,m4b,aac,ogg,oga,opus,wav,webma,mka")),
            "TranscodingProfiles" to JSONArray().put(
                obj("Type" to "Audio", "Context" to "Streaming", "Protocol" to "http", "Container" to "mp3", "AudioCodec" to "mp3")
            ).put(
                obj(
                    "Type" to "Video", "Context" to "Streaming", "Protocol" to "hls", "Container" to "mp4",
                    "VideoCodec" to copy.joinToString(","), "AudioCodec" to sound.joinToString(","),
                    "BreakOnNonKeyFrames" to true, "MinSegments" to 1,
                )
            ),
            "CodecProfiles" to limits,
            "ContainerProfiles" to JSONArray(),
            "SubtitleProfiles" to JSONArray().apply {
                listOf("srt", "subrip", "ass", "ssa", "vtt", "webvtt", "pgs", "pgssub", "dvbsub").forEach { put(obj("Format" to it, "Method" to "Embed")) }
                listOf("srt", "subrip", "ass", "ssa", "vtt", "webvtt").forEach { put(obj("Format" to it, "Method" to "External")) }
            },
        )
    }
}
