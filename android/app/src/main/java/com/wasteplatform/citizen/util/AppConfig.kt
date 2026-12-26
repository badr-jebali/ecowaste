package com.wasteplatform.citizen.util

import com.wasteplatform.citizen.BuildConfig

/**
 * Runtime configuration derived from BuildConfig.
 *
 * API_BASE_URL points to the backend's /api/v1 root. Uploaded images are served from the backend
 * origin (without /api/v1) at protected /api/v1/files/<name> URLs, hence [apiOrigin].
 */
object AppConfig {
    const val TUNIS_LAT = 36.8065
    const val TUNIS_LNG = 10.1815

    val apiBaseUrl: String get() = BuildConfig.API_BASE_URL

    val apiOrigin: String by lazy {
        val base = BuildConfig.API_BASE_URL.trimEnd('/')
        val marker = "/api/v1"
        val idx = base.indexOf(marker)
        if (idx >= 0) base.substring(0, idx) else base
    }

    fun absoluteUrl(path: String?): String? {
        if (path.isNullOrBlank()) return null
        if (path.startsWith("http://") || path.startsWith("https://")) return path
        val normalized = if (path.startsWith("/")) path else "/$path"
        return apiOrigin + normalized
    }
}
