package com.wasteplatform.citizen.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.google.gson.Gson
import com.wasteplatform.citizen.data.remote.User

/**
 * Secure session persistence (JWT + cached user JSON) backed by EncryptedSharedPreferences.
 * Falls back to private SharedPreferences only if the Android Keystore is unavailable, so the
 * app does not crash on broken keystores/emulators.
 */
class SessionStore(context: Context) {
    private val appContext = context.applicationContext
    private val gson = Gson()

    private val prefs: SharedPreferences = try {
        createEncrypted(appContext)
    } catch (_: Exception) {
        appContext.getSharedPreferences("eco_session_fallback", Context.MODE_PRIVATE)
    }

    @Volatile
    private var cachedToken: String? = prefs.getString(KEY_TOKEN, null)

    @Volatile
    private var cachedUser: User? = readUser()

    val token: String? get() = cachedToken
    val user: User? get() = cachedUser
    val hasToken: Boolean get() = !cachedToken.isNullOrBlank()

    @Synchronized
    fun saveSession(token: String, user: User) {
        cachedToken = token
        cachedUser = user
        prefs.edit()
            .putString(KEY_TOKEN, token)
            .putString(KEY_USER, gson.toJson(user))
            .apply()
    }

    @Synchronized
    fun updateUser(user: User) {
        cachedUser = user
        prefs.edit().putString(KEY_USER, gson.toJson(user)).apply()
    }

    @Synchronized
    fun clear() {
        cachedToken = null
        cachedUser = null
        prefs.edit().remove(KEY_TOKEN).remove(KEY_USER).apply()
    }

    private fun readUser(): User? = try {
        prefs.getString(KEY_USER, null)?.let { gson.fromJson(it, User::class.java) }
    } catch (_: Exception) {
        null
    }

    private companion object {
        const val KEY_TOKEN = "jwt_token"
        const val KEY_USER = "user_json"
        const val PREFS_NAME = "eco_citizen_secure_prefs"

        fun createEncrypted(context: Context): SharedPreferences {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            return EncryptedSharedPreferences.create(
                context,
                PREFS_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        }
    }
}
