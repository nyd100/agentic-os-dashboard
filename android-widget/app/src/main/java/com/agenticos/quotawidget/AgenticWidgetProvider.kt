package com.agenticos.quotawidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.util.concurrent.Executors

class AgenticWidgetProvider : AppWidgetProvider() {

    companion object {
        const val ACTION_REFRESH = "com.agenticos.quotawidget.ACTION_REFRESH"
        const val ACTION_TOGGLE_THEME = "com.agenticos.quotawidget.ACTION_TOGGLE_THEME"
        private const val PREFS_NAME = "agentic_os_prefs"
        private const val KEY_LIGHT_MODE = "widget_light_mode"

        private val executor = Executors.newSingleThreadExecutor()
        @Volatile
        private var lastData: QuotaData? = null

        fun isLightMode(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_LIGHT_MODE, false)
        }

        fun toggleLightMode(context: Context): Boolean {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val next = !prefs.getBoolean(KEY_LIGHT_MODE, false)
            prefs.edit().putBoolean(KEY_LIGHT_MODE, next).apply()
            return next
        }

        fun refreshAllWidgets(context: Context, onComplete: (() -> Unit)? = null) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, AgenticWidgetProvider::class.java))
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
                        views.setTextViewText(R.id.updated_text, context.getString(R.string.widget_error))
                        for (id in ids) mgr.updateAppWidget(id, views)
                    }
                } finally {
                    onComplete?.invoke()
                }
            }
        }

        fun applyDataToAllWidgets(context: Context, data: QuotaData) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, AgenticWidgetProvider::class.java))
            if (ids.isEmpty()) return

            val light = isLightMode(context)
            val dialText = if (light) "#0F172A" else "#FFFFFF"
            val claudePrimary = if (light) "#EA580C" else "#F97316"
            val claudeSecondary = if (light) "#F97316" else "#FB923C"
            val codexPrimary = if (light) "#2563EB" else "#3B82F6"
            val codexSecondary = if (light) "#3B82F6" else "#60A5FA"
            val googlePrimary = if (light) "#059669" else "#10B981"
            val googleSecondary = if (light) "#10B981" else "#34D399"
            val cursorPrimary = if (light) "#7C3AED" else "#8B5CF6"
            val cursorSecondary = if (light) "#8B5CF6" else "#A78BFA"

            for (id in ids) {
                val opts = mgr.getAppWidgetOptions(id)
                val minW = opts?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320) ?: 320
                val dialPx = when {
                    minW < 260 -> 160
                    minW >= 420 -> 260
                    else -> 200
                }
                val strokePx = when (dialPx) {
                    160 -> 16f
                    260 -> 24f
                    else -> 20f
                }

                val views = buildBaseViews(context, light)
                views.setTextViewText(
                    R.id.updated_text,
                    if (data.staleMinutes <= 1) context.getString(R.string.widget_now)
                    else context.getString(R.string.widget_mins_ago, data.staleMinutes)
                )
                if (data.attentionCount > 0) {
                    views.setViewVisibility(R.id.attention_badge, android.view.View.VISIBLE)
                    views.setTextViewText(
                        R.id.attention_badge,
                        context.getString(R.string.widget_attention_badge, data.attentionCount)
                    )
                } else {
                    views.setViewVisibility(R.id.attention_badge, android.view.View.GONE)
                }

                views.setImageViewBitmap(
                    R.id.dial_claude_5h,
                    DialRenderer.renderDial(data.claude5h, claudePrimary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_claude_5h, data.claudeReset5h)
                views.setImageViewBitmap(
                    R.id.dial_claude_7d,
                    DialRenderer.renderDial(data.claude7d, claudeSecondary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_claude_7d, data.claudeReset7d)

                views.setImageViewBitmap(
                    R.id.dial_codex_5h,
                    DialRenderer.renderDial(data.codex5h, codexPrimary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_codex_5h, data.codexReset5h)
                views.setImageViewBitmap(
                    R.id.dial_codex_7d,
                    DialRenderer.renderDial(data.codex7d, codexSecondary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_codex_7d, data.codexReset7d)

                views.setImageViewBitmap(
                    R.id.dial_google_5h,
                    DialRenderer.renderDial(data.googleGem5h, googlePrimary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_google_5h, data.googleReset5h)
                views.setImageViewBitmap(
                    R.id.dial_google_7d,
                    DialRenderer.renderDial(data.googleWeeklyPeak, googleSecondary, dialText, dialPx, strokePx, light)
                )
                views.setTextViewText(R.id.reset_google_7d, data.googleReset7d)

                if (data.hasCursor) {
                    views.setViewVisibility(R.id.row_cursor, android.view.View.VISIBLE)
                    views.setImageViewBitmap(
                        R.id.dial_cursor_5h,
                        DialRenderer.renderDial(data.cursorUsed, cursorPrimary, dialText, dialPx, strokePx, light)
                    )
                    views.setTextViewText(R.id.reset_cursor_5h, data.cursorReset)
                    views.setImageViewBitmap(
                        R.id.dial_cursor_7d,
                        DialRenderer.renderDial(data.cursorUsed, cursorSecondary, dialText, dialPx, strokePx, light)
                    )
                    views.setTextViewText(R.id.reset_cursor_7d, data.cursorReset)
                } else {
                    views.setViewVisibility(R.id.row_cursor, android.view.View.GONE)
                }

                mgr.updateAppWidget(id, views)
            }
        }

        private fun buildBaseViews(context: Context, light: Boolean = isLightMode(context)): RemoteViews {
            val layoutId = if (light) R.layout.widget_quotas_light else R.layout.widget_quotas
            val views = RemoteViews(context.packageName, layoutId)

            val refreshIntent = Intent(context, AgenticWidgetProvider::class.java).apply {
                action = ACTION_REFRESH
            }
            val refreshPending = PendingIntent.getBroadcast(
                context,
                100,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.btn_refresh, refreshPending)

            val themeIntent = Intent(context, AgenticWidgetProvider::class.java).apply {
                action = ACTION_TOGGLE_THEME
            }
            val themePending = PendingIntent.getBroadcast(
                context,
                102,
                themeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.btn_theme, themePending)

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                putExtra("open_dashboard", true)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = PendingIntent.getActivity(
                context,
                101,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openPending)
            views.setOnClickPendingIntent(R.id.widget_title, openPending)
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
            ACTION_REFRESH -> {
                val pending = goAsync()
                refreshAllWidgets(context) { pending.finish() }
            }
            ACTION_TOGGLE_THEME -> {
                toggleLightMode(context)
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
