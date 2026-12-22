package io.github.darkdevil2385.skyfin

import java.util.Locale

/** Sprachen stehen in Filmdateien mal als „ger“, mal als „deu“ oder „de“. */
object Languages {
    private val old = mapOf(
        "ger" to "deu", "fre" to "fra", "dut" to "nld", "cze" to "ces", "gre" to "ell", "chi" to "zho", "per" to "fas", "rum" to "ron",
        "slo" to "slk", "alb" to "sqi", "arm" to "hye", "baq" to "eus", "bur" to "mya", "geo" to "kat", "ice" to "isl", "mac" to "mkd",
        "mao" to "mri", "may" to "msa", "tib" to "bod", "wel" to "cym",
    )

    private fun code(text: String): String {
        val short = text.trim().lowercase().substringBefore('-')
        return if (short.length == 2) runCatching { Locale(short).isO3Language }.getOrDefault(short) else old[short] ?: short
    }

    fun same(one: String, two: String) = one.isNotBlank() && code(one) == code(two)

    fun name(text: String, locale: Locale): String {
        val code = code(text)
        return Locale(code).getDisplayLanguage(locale).takeIf { it.isNotBlank() && it != code } ?: text
    }
}
