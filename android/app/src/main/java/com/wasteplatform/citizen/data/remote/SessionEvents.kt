package com.wasteplatform.citizen.data.remote

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * Global "session expired" signal emitted when an authenticated request receives HTTP 401
 * (e.g. expired/invalid JWT or deactivated account). The auth ViewModel listens and logs out.
 */
class SessionEvents {
    private val _expired = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val expired: SharedFlow<String> = _expired.asSharedFlow()

    fun notifyExpired(message: String = DEFAULT_MESSAGE) {
        _expired.tryEmit(message)
    }

    companion object {
        const val DEFAULT_MESSAGE = "Your session has expired. Please sign in again."
    }
}
