package io.github.darkdevil2385.skyfin.tv

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

/**
 * Jellyfin lässt die Tonspur eines umgewandelten Films knapp vor null beginnen. Browser nehmen das hin, ExoPlayer bricht das
 * Teilstück mit „Top bit not zero“ ab. Hier wird aus der negativen Startzeit eine Null; das sind höchstens ein paar Hundertstelsekunden.
 */
@OptIn(UnstableApi::class)
class EarlyStart(private val source: DataSource) : DataSource by source {
    private var head = ByteArray(0)
    private var at = 0

    override fun getResponseHeaders(): Map<String, List<String>> = source.responseHeaders

    override fun open(spec: DataSpec): Long {
        head = ByteArray(0)
        at = 0
        val length = source.open(spec)
        // Nur das erste Teilstück kann so weit vorn beginnen.
        if (spec.position == 0L && spec.uri.lastPathSegment == "0.mp4") head = first()
        return length
    }

    /** Liest bis zum Ende der ersten Beschreibung (moof); der Rest geht unverändert durch. */
    private fun first(): ByteArray {
        val all = ByteArrayOutputStream()
        repeat(8) {
            val begin = take(8)
            all.write(begin)
            if (begin.size < 8) return all.toByteArray()
            val size = ByteBuffer.wrap(begin).int
            val kind = String(begin, 4, 4, Charsets.ISO_8859_1)
            if (kind == "mdat" || size < 8 || size > 4_000_000) return all.toByteArray()
            val body = take(size - 8)
            if (kind == "moof") mend(body, 0, body.size)
            all.write(body)
            if (kind == "moof") return all.toByteArray()
        }
        return all.toByteArray()
    }

    private fun take(count: Int): ByteArray {
        val all = ByteArray(count)
        var got = 0
        while (got < count) {
            val now = source.read(all, got, count - got)
            if (now == C.RESULT_END_OF_INPUT) break
            got += now
        }
        return if (got == count) all else all.copyOf(got)
    }

    private fun mend(data: ByteArray, from: Int, to: Int) {
        val view = ByteBuffer.wrap(data)
        var place = from
        while (place + 8 <= to) {
            val size = view.getInt(place)
            if (size < 8 || place + size > to) return
            when (String(data, place + 4, 4, Charsets.ISO_8859_1)) {
                "traf" -> mend(data, place + 8, place + size)
                // Fassung 1 hat acht Byte für die Zeit.
                "tfdt" -> if (size >= 20 && data[place + 8].toInt() == 1 && view.getLong(place + 12) < 0) view.putLong(place + 12, 0)
            }
            place += size
        }
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (at >= head.size) return source.read(buffer, offset, length)
        val count = minOf(length, head.size - at)
        head.copyInto(buffer, offset, at, at + count)
        at += count
        return count
    }

    override fun getUri(): Uri? = source.uri

    class Factory(private val inner: DataSource.Factory) : DataSource.Factory {
        override fun createDataSource() = EarlyStart(inner.createDataSource())
    }
}
