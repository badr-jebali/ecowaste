package com.wasteplatform.citizen.data.remote

import okhttp3.Interceptor
import okhttp3.Response

/**
 * Adds `Authorization: Bearer <token>` to every request when a token is stored (used by both
 * Retrofit API calls and Coil image downloads, which share the same OkHttpClient).
 *
 * When a non-auth endpoint answers 401 while a token was attached, a session-expired event is
 * emitted so the UI returns to Login. Login/register 401/403 responses are left to the form.
 */
class AuthInterceptor(
    private val tokenProvider: () -> String?,
    private val sessionEvents: SessionEvents
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val token = tokenProvider()
        val path = original.url.encodedPath
        val isAuthEndpoint = path.endsWith("/auth/login") || path.endsWith("/auth/register")

        val request = if (!token.isNullOrBlank()) {
            original.newBuilder().header("Authorization", "Bearer $token").build()
        } else {
            original
        }

        val response = chain.proceed(request)
        if (response.code == 401 && !isAuthEndpoint && !token.isNullOrBlank()) {
            sessionEvents.notifyExpired()
        }
        return response
    }
}
