package com.agenticos.quotawidget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface

object DialRenderer {
    fun renderDial(
        percent: Int,
        accentColorHex: String,
        textColorHex: String = "#FFFFFF",
        sizePx: Int = 200,
        strokeWidthPx: Float = 20f,
        isLight: Boolean = false
    ): Bitmap {
        val clamped = percent.coerceIn(0, 100)
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val accentColor = Color.parseColor(accentColorHex)
        val center = sizePx / 2f
        val pad = strokeWidthPx * 0.85f + 4f
        val rect = RectF(pad, pad, sizePx - pad, sizePx - pad)

        // Subtle tinted inner disc for depth
        val innerFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = if (isLight) {
                Color.argb(235, 255, 255, 255)
            } else {
                Color.argb(18, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
            }
        }
        canvas.drawCircle(center, center, (rect.width() - strokeWidthPx) / 2f, innerFillPaint)

        // Crisp track ring
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeWidthPx
            color = Color.parseColor(if (isLight) "#200F172A" else "#2BFFFFFF")
        }
        canvas.drawOval(rect, trackPaint)

        // Active progress arc with soft glow halo (starts at top -90 deg)
        if (clamped > 0) {
            val sweep = ((clamped / 100f) * 360f).coerceAtLeast(10f)

            val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeWidthPx * 1.5f
                strokeCap = Paint.Cap.ROUND
                color = Color.argb(
                    if (isLight) 38 else 56,
                    Color.red(accentColor),
                    Color.green(accentColor),
                    Color.blue(accentColor)
                )
            }
            canvas.drawArc(rect, -90f, sweep, false, glowPaint)

            val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeWidthPx
                strokeCap = Paint.Cap.ROUND
                color = accentColor
            }
            canvas.drawArc(rect, -90f, sweep, false, arcPaint)
        }

        // Bold high-contrast percentage centered inside the dial
        val textScale = if (clamped >= 100) 0.24f else 0.285f
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(textColorHex)
            textSize = sizePx * textScale
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val fm = textPaint.fontMetrics
        val centerY = center - (fm.ascent + fm.descent) / 2f
        canvas.drawText("$clamped%", center, centerY, textPaint)

        return bitmap
    }
}
