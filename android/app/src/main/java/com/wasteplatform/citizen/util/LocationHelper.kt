package com.wasteplatform.citizen.util

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.util.Consumer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.Executors
import kotlin.coroutines.resume

/**
 * Platform LocationManager helper (no Google Play Services).
 * Requests a single fresh fix with a timeout and falls back to the best last-known location.
 */
object LocationHelper {

    fun hasPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    @SuppressLint("MissingPermission")
    fun lastKnownLocation(context: Context): Location? {
        if (!hasPermission(context)) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        return bestLastKnown(manager)
    }

    @SuppressLint("MissingPermission")
    private fun bestLastKnown(manager: LocationManager): Location? {
        var best: Location? = null
        val providers = try {
            manager.getProviders(true)
        } catch (_: Exception) {
            emptyList()
        }
        for (provider in providers) {
            val location = try {
                manager.getLastKnownLocation(provider)
            } catch (_: SecurityException) {
                null
            } catch (_: Exception) {
                null
            }
            if (location != null && (best == null || location.time > best.time)) {
                best = location
            }
        }
        return best
    }

    private fun pickProvider(manager: LocationManager): String? {
        val enabled = try {
            manager.getProviders(true)
        } catch (_: Exception) {
            emptyList()
        }
        return when {
            LocationManager.GPS_PROVIDER in enabled -> LocationManager.GPS_PROVIDER
            LocationManager.NETWORK_PROVIDER in enabled -> LocationManager.NETWORK_PROVIDER
            else -> enabled.firstOrNull { it != LocationManager.PASSIVE_PROVIDER }
        }
    }

    /**
     * Returns a fresh location if one arrives within [timeoutMs], otherwise the best last-known
     * location, otherwise null (GPS disabled / no fix).
     */
    @SuppressLint("MissingPermission")
    suspend fun getCurrentLocation(context: Context, timeoutMs: Long = 12_000L): Location? {
        if (!hasPermission(context)) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val fallback = bestLastKnown(manager)
        if (fallback != null && System.currentTimeMillis() - fallback.time < 30_000L) return fallback

        val provider = pickProvider(manager) ?: return fallback

        val fresh = withContext(Dispatchers.IO) {
            withTimeoutOrNull(timeoutMs) {
                suspendCancellableCoroutine<Location?> { continuation ->
                    val executor = Executors.newSingleThreadExecutor()
                    val cancellationSignal = CancellationSignal()
                    continuation.invokeOnCancellation {
                        cancellationSignal.cancel()
                        executor.shutdown()
                    }
                    val consumer = Consumer<Location> { location ->
                        executor.shutdown()
                        if (continuation.isActive) continuation.resume(location)
                    }
                    try {
                        LocationManagerCompat.getCurrentLocation(
                            manager,
                            provider,
                            cancellationSignal,
                            executor,
                            consumer
                        )
                    } catch (_: SecurityException) {
                        executor.shutdown()
                        if (continuation.isActive) continuation.resume(fallback)
                    } catch (_: Exception) {
                        executor.shutdown()
                        if (continuation.isActive) continuation.resume(fallback)
                    }
                }
            }
        }
        return fresh ?: fallback
    }
}
