package com.wasteplatform.citizen.data.repository

import com.wasteplatform.citizen.data.local.SessionStore
import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.LoginRequest
import com.wasteplatform.citizen.data.remote.RegisterRequest
import com.wasteplatform.citizen.data.remote.UpdateProfileRequest
import com.wasteplatform.citizen.data.remote.User
import kotlinx.coroutines.CancellationException

/** Authentication + own-profile operations. Persists the session on login/register/refresh. */
class AuthRepository(
    private val api: ApiService,
    private val sessionStore: SessionStore,
    private val executor: ApiExecutor
) {
    suspend fun login(email: String, password: String): Resource<User> =
        executor.execute { api.login(LoginRequest(email.trim(), password)) }
            .mapCatching { auth ->
                val user = auth.user ?: error("Login response did not include a user.")
                val token = auth.token ?: error("Login response did not include a token.")
                sessionStore.saveSession(token, user)
                user
            }

    suspend fun register(
        firstName: String,
        lastName: String,
        email: String,
        password: String,
        phone: String?
    ): Resource<User> =
        executor.execute {
            api.register(
                RegisterRequest(
                    firstName = firstName.trim(),
                    lastName = lastName.trim(),
                    email = email.trim(),
                    password = password,
                    phone = phone?.trim()?.takeIf { it.isNotEmpty() }
                )
            )
        }.mapCatching { auth ->
            val user = auth.user ?: error("Registration response did not include a user.")
            val token = auth.token ?: error("Registration response did not include a token.")
            sessionStore.saveSession(token, user)
            user
        }

    /** Re-validates the stored token via GET /auth/me and refreshes the cached user. */
    suspend fun refreshMe(): Resource<User> =
        executor.execute { api.me() }
            .mapCatching { wrapper ->
                val user = wrapper.user ?: error("Profile response did not include a user.")
                sessionStore.updateUser(user)
                user
            }

    suspend fun updateProfile(firstName: String?, lastName: String?, phone: String?): Resource<User> =
        executor.execute {
            api.updateMyProfile(UpdateProfileRequest(firstName = firstName, lastName = lastName, phone = phone))
        }.mapCatching { wrapper ->
            val user = wrapper.user ?: error("Profile response did not include a user.")
            sessionStore.updateUser(user)
            user
        }

    /** Best-effort server logout; the local session is always discarded. */
    suspend fun logout() {
        try {
            api.logout()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Stateless JWT: local discard is enough even if the backend is unreachable.
        } finally {
            sessionStore.clear()
        }
    }

    fun clearLocalSession() {
        sessionStore.clear()
    }
}
