package com.agenticos.quotawidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.util.concurrent.Executors

class AgenticBarsWidgetProvider : AppWidgetProvider() {

    companion object {
        const val ACTION_BARS_REFRESH = "com.agenticos.quotawidget.ACTION_BARS_REFRESH"
        const val ACTION_BARS_TOGGLE_THEME = "com.agenticos.quotawidget.ACTION_BARS_TOGGLE_THEME"
        private const val PREFS_NAME = "agentic_os_prefs"
        private const val KEY_BARS_DARK_MODE = "bars_widget_dark_mode"

        private val executor = Executors.newSingleThreadExecutor()
        @Volatile
        private var lastData: QuotaData? = null

        fun isDarkMode(context: Context): Boolean {
            // Default to Light Mode to match the crisp light card design, with 1-tap Dark Mode toggle
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_BARS_DARK_MODE, false)
        }

        fun toggleDarkMode(context: Context): Boolean {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val next = !prefs.getBoolean(KEY_BARS_DARK_MODE, false)
            prefs.edit().putBoolean(KEY_BARS_DARK_MODE, next).apply()
            return next
        }

        fun refreshAllWidgets(context: Context, onComplete: (() -> Unit)? = null) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, AgenticBarsWidgetProvider::class.java))
            if (ids.isEmpty()) {
                onComplete?.invoke()
                return
            }

            executor.execute {
                try {
                    val data = QuotaFetcher.fetch(context)
                    lastData = data
                    applyDataToAllWidgets(context, data)
                } catch (_: Exception) {
                    val fallback = lastData ?: QuotaFetcher.loadCached(context)
                    if (fallback != null) {
                        applyDataToAllWidgets(context, fallback)
                    } else {
                        val views = buildBaseViews(context)
                        views.setTextViewText(R.id.bars_updated, context.getString(R.string.widget_error))
                        for (id in ids) mgr.updateAppWidget(id, views)
                    }
                } finally {
                    onComplete?.invoke()
                }
            }
        }

        fun applyDataToAllWidgets(context: Context, data: QuotaData) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, AgenticBarsWidgetProvider::class.java))
            if (ids.isEmpty()) return

            val dark = isDarkMode(context)
            val views = buildBaseViews(context, dark)
            views.setTextViewText(
                R.id.bars_updated,
                if (data.staleMinutes <= 1) context.getString(R.string.widget_now)
                else context.getString(R.string.widget_mins_ago, data.staleMinutes)
            )
            if (data.attentionCount > 0) {
                views.setViewVisibility(R.id.bars_attention_badge, android.view.View.VISIBLE)
                views.setTextViewText(
                    R.id.bars_attention_badge,
                    context.getString(R.string.widget_attention_badge, data.attentionCount)
                )
            } else {
                views.setViewVisibility(R.id.bars_attention_badge, android.view.View.GONE)
            }

            fun resetLabel(raw: String): String {
                val s = raw.trim()
                return if (s.isEmpty() || s == "פנוי" || s == "Free" || s == "—") {
                    context.getString(R.string.widget_free_now)
                } else {
                    context.getString(R.string.widget_reset_prefix, s)
                }
            }

            // Claude Code
            views.setTextViewText(R.id.bars_claude_5h_pct, "${data.claude5h}%")
            views.setProgressBar(R.id.bars_claude_5h_prog, 100, data.claude5h.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_claude_5h_reset, resetLabel(data.claudeReset5h))

            views.setTextViewText(R.id.bars_claude_7d_pct, "${data.claude7d}%")
            views.setProgressBar(R.id.bars_claude_7d_prog, 100, data.claude7d.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_claude_7d_reset, resetLabel(data.claudeReset7d))

            // GPT Codex
            views.setTextViewText(R.id.bars_codex_5h_pct, "${data.codex5h}%")
            views.setProgressBar(R.id.bars_codex_5h_prog, 100, data.codex5h.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_codex_5h_reset, resetLabel(data.codexReset5h))

            views.setTextViewText(R.id.bars_codex_7d_pct, "${data.codex7d}%")
            views.setProgressBar(R.id.bars_codex_7d_prog, 100, data.codex7d.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_codex_7d_reset, resetLabel(data.codexReset7d))

            // Google Antigravity (Gemini Models primary)
            views.setTextViewText(R.id.bars_google_5h_pct, "${data.googleGem5h}%")
            views.setProgressBar(R.id.bars_google_5h_prog, 100, data.googleGem5h.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_google_5h_reset, resetLabel(data.googleReset5h))

            views.setTextViewText(R.id.bars_google_7d_pct, "${data.googleWeeklyPeak}%")
            views.setProgressBar(R.id.bars_google_7d_prog, 100, data.googleWeeklyPeak.coerceIn(0, 100), false)
            views.setTextViewText(R.id.bars_google_7d_reset, resetLabel(data.googleReset7d))

            if (data.hasCursor) {
                views.setViewVisibility(R.id.bars_row_cursor, android.view.View.VISIBLE)
                views.setTextViewText(R.id.bars_cursor_5h_pct, "${data.cursorUsed}%")
                views.setProgressBar(R.id.bars_cursor_5h_prog, 100, data.cursorUsed.coerceIn(0, 100), false)
                views.setTextViewText(R.id.bars_cursor_5h_reset, resetLabel(data.cursorReset))
                views.setTextViewText(R.id.bars_cursor_7d_pct, "${data.cursorUsed}%")
                views.setProgressBar(R.id.bars_cursor_7d_prog, 100, data.cursorUsed.coerceIn(0, 100), false)
                views.setTextViewText(R.id.bars_cursor_7d_reset, resetLabel(data.cursorReset))
            } else {
                views.setViewVisibility(R.id.bars_row_cursor, android.view.View.GONE)
            }

            for (id in ids) {
                mgr.updateAppWidget(id, views)
            }
        }

        private fun buildBaseViews(context: Context, dark: Boolean = isDarkMode(context)): RemoteViews {
            val layoutId = if (dark) R.layout.widget_bars_dark else R.layout.widget_bars_light
            val views = RemoteViews(context.packageName, layoutId)

            val refreshIntent = Intent(context, AgenticBarsWidgetProvider::class.java).apply {
                action = ACTION_BARS_REFRESH
            }
            val refreshPending = PendingIntent.getBroadcast(
                context,
                200,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.bars_btn_refresh, refreshPending)

            val themeIntent = Intent(context, AgenticBarsWidgetProvider::class.java).apply {
                action = ACTION_BARS_TOGGLE_THEME
            }
            val themePending = PendingIntent.getBroadcast(
                context,
                202,
                themeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.bars_btn_theme, themePending)

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                putExtra("open_dashboard", true)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = PendingIntent.getActivity(
                context,
                201,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.bars_root, openPending)
            views.setOnClickPendingIntent(R.id.bars_title, openPending)
            return views
        }
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        QuotaSyncWorker.schedule(context)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        QuotaSyncWorker.schedule(context)
        refreshAllWidgets(context)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: android.os.Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        val cached = lastData ?: QuotaFetcher.loadCached(context)
        if (cached != null) {
            lastData = cached
            applyDataToAllWidgets(context, cached)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_BARS_REFRESH -> {
                val pending = goAsync()
                refreshAllWidgets(context) { pending.finish() }
            }
            ACTION_BARS_TOGGLE_THEME -> {
                toggleDarkMode(context)
                val cached = lastData ?: QuotaFetcher.loadCached(context)
                if (cached != null) {
                    lastData = cached
                    applyDataToAllWidgets(context, cached)
                } else {
                    val pending = goAsync()
                    refreshAllWidgets(context) { pending.finish() }
                }
            }
        }
    }
}
