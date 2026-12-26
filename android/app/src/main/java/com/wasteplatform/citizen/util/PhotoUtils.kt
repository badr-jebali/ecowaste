package com.wasteplatform.citizen.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import kotlin.math.roundToInt

/** Camera / gallery helpers: downscale and re-encode picked photos as JPEG (< 5 MB) before upload. */
object PhotoUtils {
    private const val MAX_DIMENSION = 1600
    private const val JPEG_QUALITY = 85
    const val MAX_FILE_BYTES = 5L * 1024 * 1024

    fun reportDir(context: Context): File = File(context.cacheDir, "report_images").apply { mkdirs() }

    fun cameraDir(context: Context): File = File(context.cacheDir, "camera").apply { mkdirs() }

    fun createCameraFile(context: Context): File =
        File(cameraDir(context), "cam_${System.currentTimeMillis()}.jpg")

    fun uriForFile(context: Context, file: File): Uri =
        FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)

    /**
     * Decodes [source], downscales so the longest side is <= [MAX_DIMENSION] and writes a JPEG.
     * Throws [IOException] with a user-friendly message when the image cannot be processed.
     */
    fun compressToJpeg(context: Context, source: Uri, prefix: String = "photo"): File {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(source)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, bounds)
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw IOException("Unsupported or unreadable image. Please choose a JPEG or PNG photo.")
        }

        var sampleSize = 1
        while (bounds.outWidth / sampleSize > MAX_DIMENSION * 2 || bounds.outHeight / sampleSize > MAX_DIMENSION * 2) {
            sampleSize *= 2
        }
        val decodeOptions = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val decoded = context.contentResolver.openInputStream(source)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, decodeOptions)
        } ?: throw IOException("Could not decode the selected image.")

        val scaled = scaleDown(decoded, MAX_DIMENSION)
        val output = File(reportDir(context), "${prefix}_${System.currentTimeMillis()}.jpg")

        var quality = JPEG_QUALITY
        var written = writeJpeg(scaled, output, quality)
        while (written && output.length() > MAX_FILE_BYTES && quality > 40) {
            quality -= 15
            written = writeJpeg(scaled, output, quality)
        }
        if (!written || !output.exists() || output.length() == 0L) {
            output.delete()
            throw IOException("Could not process the selected image.")
        }
        if (output.length() > MAX_FILE_BYTES) {
            output.delete()
            throw IOException("Image is too large (max 5 MB) even after compression.")
        }
        return output
    }

    private fun scaleDown(source: Bitmap, maxDimension: Int): Bitmap {
        val width = source.width
        val height = source.height
        val longest = maxOf(width, height)
        if (longest <= maxDimension) return source
        val ratio = maxDimension.toFloat() / longest.toFloat()
        val targetWidth = maxOf(1, (width * ratio).roundToInt())
        val targetHeight = maxOf(1, (height * ratio).roundToInt())
        return Bitmap.createScaledBitmap(source, targetWidth, targetHeight, true)
    }

    private fun writeJpeg(bitmap: Bitmap, file: File, quality: Int): Boolean {
        return try {
            FileOutputStream(file).use { out -> bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out) }
        } catch (_: Exception) {
            false
        }
    }
}
