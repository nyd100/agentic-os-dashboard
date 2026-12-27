package com.agenticos.quotawidget

import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.trusted.TrustedWebActivityIntentBuilder

class MainActivity : AppCompatActivity() {

    private var twaConnection: CustomTabsServiceConnection? = null
    private var launched = false
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep background widget sync active and refresh both widget styles
        try {
            QuotaSyncWorker.schedule(this)
            AgenticWidgetProvider.refreshAllWidgets(this)
            AgenticBarsWidgetProvider.refreshAllWidgets(this)
        } catch (_: Exception) {
            // Never block launching the dashboard
        }

        launchFullscreenDashboard()
    }

    private fun launchFullscreenDashboard() {
        val uri = Uri.parse(BuildConfig.DASHBOARD_URL)
        val preferredBrowsers = listOf(
            "com.android.chrome",
            "com.chrome.beta",
            "com.chrome.dev",
            "com.sec.android.app.sbrowser",
            "com.brave.browser",
            "com.microsoft.emmx",
            "org.mozilla.firefox"
        )
        val provider = try {
            CustomTabsClient.getPackageName(this, preferredBrowsers, true)
                ?: CustomTabsClient.getPackageName(this, null)
        } catch (_: Exception) {
            null
        }

        if (provider.isNullOrBlank()) {
            fallbackOpen(uri, null)
            return
        }

        // Safety timeout: if CustomTabsService fails to bind within 1200ms, fall back cleanly
        val timeoutRunnable = Runnable {
            if (!launched && !isFinishing) {
                launched = true
                fallbackOpen(uri, provider)
            }
        }
        mainHandler.postDelayed(timeoutRunnable, 1200L)

        val conn = object : CustomTabsServiceConnection() {
            override fun onCustomTabsServiceConnected(name: ComponentName, client: CustomTabsClient) {
                if (launched || isFinishing) return
                launched = true
                mainHandler.removeCallbacks(timeoutRunnable)
                try {
                    client.warmup(0L)
                    val session = client.newSession(CustomTabsCallback())
                    if (session != null) {
                        val colorParams = CustomTabColorSchemeParams.Builder()
                            .setToolbarColor(Color.parseColor("#06070B"))
                            .setNavigationBarColor(Color.parseColor("#06070B"))
                            .build()
                        val twaIntent = TrustedWebActivityIntentBuilder(uri)
                            .setDefaultColorSchemeParams(colorParams)
                            .build(session)
                        twaIntent.intent.setPackage(provider)
                        twaIntent.launchTrustedWebActivity(this@MainActivity)
                        // Brief delay before finishing so Chrome receives the bound TWA session cleanly
                        mainHandler.postDelayed({ if (!isFinishing) finish() }, 200L)
                        return
                    }
                } catch (_: Exception) {
                    // Fall through to standard Custom Tab
                }
                fallbackOpen(uri, provider)
            }

            override fun onServiceDisconnected(name: ComponentName) {
                twaConnection = null
            }
        }

        twaConnection = conn
        val bound = try {
            CustomTabsClient.bindCustomTabsService(this, provider, conn)
        } catch (_: Exception) {
            false
        }
        if (!bound) {
            mainHandler.removeCallbacks(timeoutRunnable)
            if (!launched) {
                launched = true
                fallbackOpen(uri, provider)
            }
        }
    }

    private fun fallbackOpen(uri: Uri, provider: String?) {
        try {
            val params = CustomTabColorSchemeParams.Builder()
                .setToolbarColor(Color.parseColor("#06070B"))
                .setNavigationBarColor(Color.parseColor("#06070B"))
                .build()
            val tabs = CustomTabsIntent.Builder()
                .setDefaultColorSchemeParams(params)
                .setShowTitle(false)
                .setUrlBarHidingEnabled(true)
                .build()
            if (!provider.isNullOrBlank()) {
                tabs.intent.setPackage(provider)
            }
            tabs.launchUrl(this, uri)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
            } catch (_: Exception) {
            }
        }
        if (!isFinishing) finish()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        twaConnection?.let {
            try {
                unbindService(it)
            } catch (_: Exception) {
            }
        }
        twaConnection = null
        super.onDestroy()
    }
}
