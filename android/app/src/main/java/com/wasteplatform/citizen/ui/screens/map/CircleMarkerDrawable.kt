package com.wasteplatform.citizen.ui.screens.map

import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable

/** Simple circular osmdroid marker with a white ring (no bitmap assets required). */
class CircleMarkerDrawable(
    fillColor: Int,
    ringColor: Int = android.graphics.Color.WHITE,
    private val radiusPx: Int = 20,
    private val ringWidthPx: Float = 4f
) : Drawable() {

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = fillColor
        style = Paint.Style.FILL
    }
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ringColor
        style = Paint.Style.STROKE
        strokeWidth = ringWidthPx
    }

    override fun draw(canvas: Canvas) {
        val cx = bounds.exactCenterX()
        val cy = bounds.exactCenterY()
        val radius = (minOf(bounds.width(), bounds.height()) / 2f - ringWidthPx / 2f).coerceAtLeast(1f)
        canvas.drawCircle(cx, cy, radius, fillPaint)
        canvas.drawCircle(cx, cy, radius, ringPaint)
    }

    override fun getIntrinsicWidth(): Int = radiusPx * 2 + ringWidthPx.toInt()

    override fun getIntrinsicHeight(): Int = radiusPx * 2 + ringWidthPx.toInt()

    override fun setAlpha(alpha: Int) {
        fillPaint.alpha = alpha
        ringPaint.alpha = alpha
        invalidateSelf()
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        fillPaint.colorFilter = colorFilter
        ringPaint.colorFilter = colorFilter
        invalidateSelf()
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
