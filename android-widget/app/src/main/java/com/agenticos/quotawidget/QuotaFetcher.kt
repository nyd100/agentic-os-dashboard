package com.agenticos.quotawidget

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToInt

data class QuotaData(
    val staleMinutes: Int,
    val activeSessions: Int,
    val liveProcesses: Int,
    val recommendedLabel: String,
    val recommendedId: String,
    val claude5h: Int,
    val claude7d: Int,
    val claudeReset5h: String,
    val claudeReset7d: String,
    val claudeCredits: String,
    val codex5h: Int,
    val codex7d: Int,
    val codexReset5h: String,
    val codexReset7d: String,
    val codexCredits: String,
    val googleGem5h: Int,
    val googleGem7d: Int,
    val google3p7d: Int,
    val googleWeeklyPeak: Int,
    val googleReset5h: String,
    val googleReset7d: String,
    val googleCredits: String,
    val cursorUsed: Int = 0,
    val cursorReset: String = "—",
    val cursorCredits: String = "—"
)

object QuotaFetcher {
    private const val PREFS_NAME = "agentic_os_prefs"
    private const val KEY_LAST_JSON = "last_quota_json"

    fun loadCached(context: android.content.Context): QuotaData? {
        return try {
            val raw = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
                .getString(KEY_LAST_JSON, null) ?: return null
            parseQuotaJson(raw)
        } catch (_: Exception) {
            null
        }
    }

    fun fetch(context: android.content.Context? = null): QuotaData {
        // Send the widget token in the Authorization header instead of the URL query string,
        // so it never lands in server/proxy access logs.
        val rawUrl = BuildConfig.WIDGET_API_URL
        val parsed = android.net.Uri.parse(rawUrl)
        val token = parsed.getQueryParameter("token")
        val cleanUrl = parsed.buildUpon().clearQuery().build().toString()
        val conn = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
            connectTimeout = 10_000
            readTimeout = 10_000
            requestMethod = "GET"
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw RuntimeException("HTTP $code")
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val parsedData = parseQuotaJson(body)
            if (context != null) {
                try {
                    context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
                        .edit().putString(KEY_LAST_JSON, body).apply()
                } catch (_: Exception) {
                }
            }
            return parsedData
        } finally {
            conn.disconnect()
        }
    }

    private fun parseQuotaJson(body: String): QuotaData {
        val json = JSONObject(body)
        val claude = json.optJSONObject("claude")
        val codex = json.optJSONObject("codex")
        val agy = json.optJSONObject("antigravity")
        val cursor = json.optJSONObject("cursor")
        val rec = json.optJSONObject("recommendedProvider")

        val gGem7d = agy?.optDouble("geminiWeeklyUsed", 0.0)?.roundToInt() ?: 0
        val g3p7d = agy?.optDouble("thirdPartyWeeklyUsed", 0.0)?.roundToInt() ?: 0
        // Primary Google weekly dial always reflects Google's Gemini models
        val gPrimary7d = gGem7d
        val gReset7d = agy?.optString("geminiWeeklyResetIn", "—") ?: "—"

        return QuotaData(
            staleMinutes = json.optInt("staleMinutes", 0),
            activeSessions = json.optInt("activeSessions", 0),
            liveProcesses = json.optInt("liveProcesses", 0),
            recommendedLabel = rec?.optString("label", "") ?: "",
            recommendedId = rec?.optString("id", "") ?: "",
            claude5h = claude?.optDouble("fiveHourUsed", 0.0)?.roundToInt() ?: 0,
            claude7d = claude?.optDouble("weeklyUsed", 0.0)?.roundToInt() ?: 0,
            claudeReset5h = formatShortHe(claude?.optString("fiveHourResetIn", "—") ?: "—"),
            claudeReset7d = formatShortHe(claude?.optString("weeklyResetIn", "—") ?: "—"),
            claudeCredits = claude?.optString("credits", "—") ?: "—",
            codex5h = codex?.optDouble("fiveHourUsed", 0.0)?.roundToInt() ?: 0,
            codex7d = codex?.optDouble("weeklyUsed", 0.0)?.roundToInt() ?: 0,
            codexReset5h = formatShortHe(codex?.optString("fiveHourResetIn", "—") ?: "—"),
            codexReset7d = formatShortHe(codex?.optString("weeklyResetIn", "—") ?: "—"),
            codexCredits = codex?.optString("credits", "—") ?: "—",
            googleGem5h = agy?.optDouble("gemini5hUsed", 0.0)?.roundToInt() ?: 0,
            googleGem7d = gGem7d,
            google3p7d = g3p7d,
            googleWeeklyPeak = gPrimary7d,
            googleReset5h = formatShortHe(agy?.optString("gemini5hResetIn", "—") ?: "—"),
            googleReset7d = formatShortHe(gReset7d),
            googleCredits = agy?.optString("credits", "—") ?: "—",
            cursorUsed = cursor?.optDouble("fiveHourUsed", 0.0)?.roundToInt() ?: 0,
            cursorReset = formatShortHe(cursor?.optString("fiveHourResetIn", "—") ?: "—"),
            cursorCredits = cursor?.optString("credits", "—") ?: "—"
        )
    }

    private fun formatShortHe(raw: String): String {
        val s = raw.trim()
        if (s.isEmpty() || s == "—" || s == "null") return "פנוי"
        return s
            .replace("d ", "י׳ ")
            .replace("h ", "ש׳ ")
            .replace(Regex("d$"), "י׳")
            .replace(Regex("h$"), "ש׳")
            .replace(Regex("m$"), "ד׳")
    }
}
