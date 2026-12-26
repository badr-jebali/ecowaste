package com.wasteplatform.citizen.data.repository

import kotlinx.coroutines.CancellationException

/** Simple UI state wrapper used by repositories and ViewModels. */
sealed interface Resource<out T> {
    data object Loading : Resource<Nothing>
    data class Success<T>(val data: T) : Resource<T>
    data class Error(val message: String, val code: Int? = null) : Resource<Nothing>
}

inline fun <T, R> Resource<T>.map(transform: (T) -> R): Resource<R> = when (this) {
    is Resource.Success -> Resource.Success(transform(data))
    is Resource.Error -> this
    Resource.Loading -> Resource.Loading
}

/** Like [map] but converts an exception thrown by [transform] into a [Resource.Error]. */
inline fun <T, R> Resource<T>.mapCatching(transform: (T) -> R): Resource<R> = when (this) {
    is Resource.Success -> try {
        Resource.Success(transform(data))
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Resource.Error(e.message?.takeIf { it.isNotBlank() } ?: "Unexpected error.")
    }
    is Resource.Error -> this
    Resource.Loading -> Resource.Loading
}

inline fun <T> Resource<T>.onSuccess(action: (T) -> Unit): Resource<T> {
    if (this is Resource.Success) action(data)
    return this
}

inline fun <T> Resource<T>.onError(action: (String) -> Unit): Resource<T> {
    if (this is Resource.Error) action(message)
    return this
}

fun <T> Resource<T>.dataOrNull(): T? = (this as? Resource.Success)?.data

fun Resource<*>.errorOrNull(): String? = (this as? Resource.Error)?.message
