package com.wasteplatform.citizen.data.repository

import com.google.gson.Gson
import com.wasteplatform.citizen.data.remote.ApiEnvelope
import com.wasteplatform.citizen.data.remote.ErrorEnvelope
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import java.io.IOException

/**
 * Executes an API call and converts the envelope / HTTP / IO failures into a [Resource].
 * Error bodies follow `{ success:false, message, errors:[{field,message}] }`.
 */
class ApiExecutor(private val gson: Gson = Gson()) {

    suspend fun <T> execute(block: suspend () -> ApiEnvelope<T>): Resource<T> {
        return try {
            val envelope = block()
            val data = envelope.data
            if (envelope.success && data != null) {
                Resource.Success(data)
            } else {
                Resource.Error(envelopeMessage(envelope) ?: "Request failed. Please try again.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            Resource.Error(parseHttpError(e), e.code())
        } catch (_: IOException) {
            Resource.Error(NETWORK_ERROR)
        } catch (e: Exception) {
            Resource.Error(e.message?.takeIf { it.isNotBlank() } ?: "Something went wrong. Please try again.")
        }
    }

    fun parseHttpError(e: HttpException): String {
        val code = e.code()
        val raw = try {
            e.response()?.errorBody()?.string()
        } catch (_: Exception) {
            null
        }
        if (!raw.isNullOrBlank()) {
            val parsed = try {
                gson.fromJson(raw, ErrorEnvelope::class.java)
            } catch (_: Exception) {
                null
            }
            if (parsed != null) {
                val detail = parsed.errors.orEmpty()
                    .mapNotNull { item ->
                        val message = item.message?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                        val field = item.field?.takeIf { it.isNotBlank() }
                        if (field != null) "$field: $message" else message
                    }
                    .distinct()
                    .joinToString("; ")
                val parts = listOfNotNull(
                    parsed.message?.takeIf { it.isNotBlank() },
                    detail.takeIf { it.isNotBlank() && it != parsed.message }
                )
                if (parts.isNotEmpty()) return parts.joinToString(" — ")
            }
        }
        return when (code) {
            401 -> "Invalid email or password."
            403 -> "You are not allowed to perform this action."
            404 -> "The requested item was not found."
            409 -> "This already exists or conflicts with existing data."
            413 -> "Image too large (max 5 MB)."
            422 -> "Some fields are invalid. Please check your input."
            429 -> "Too many requests. Please wait a moment and try again."
            in 500..599 -> "Server error. Please try again later."
            else -> "Request failed (HTTP $code)."
        }
    }

    private fun envelopeMessage(envelope: ApiEnvelope<*>): String? {
        val detail = envelope.errors.orEmpty()
            .mapNotNull { it.message?.takeIf { m -> m.isNotBlank() } }
            .distinct()
            .joinToString("; ")
        val parts = listOfNotNull(
            envelope.message?.takeIf { it.isNotBlank() },
            detail.takeIf { it.isNotBlank() && it != envelope.message }
        )
        return parts.joinToString(" — ").takeIf { it.isNotBlank() }
    }

    companion object {
        const val NETWORK_ERROR = "Network error. Check that the backend is reachable and try again."
    }
}
