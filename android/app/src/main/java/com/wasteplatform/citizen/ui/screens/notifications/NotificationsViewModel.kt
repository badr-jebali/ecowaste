package com.wasteplatform.citizen.ui.screens.notifications

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.NotificationItem
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class NotificationsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val notifications: List<NotificationItem> = emptyList(),
    val unreadCount: Int = 0,
    val error: String? = null,
    val actionInProgress: Boolean = false,
    val actionMessage: String? = null,
    val busyIds: Set<Int> = emptySet()
)

/** Screen 13 — own notifications: list, mark one read on tap, mark all read. */
class NotificationsViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(NotificationsUiState())
    val state: StateFlow<NotificationsUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true, actionMessage = null) }
            when (val result = container.notificationRepository.getNotifications()) {
                is Resource.Success -> _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        notifications = result.data.items,
                        unreadCount = result.data.unreadCount,
                        error = null
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun markRead(id: Int) {
        val target = _state.value.notifications.firstOrNull { it.id == id } ?: return
        if (target.isRead || id in _state.value.busyIds) return
        _state.update { it.copy(busyIds = it.busyIds + id, actionMessage = null) }
        viewModelScope.launch {
            when (val result = container.notificationRepository.markRead(id)) {
                is Resource.Success -> _state.update { current ->
                    current.copy(
                        notifications = current.notifications.map { item ->
                            if (item.id == id) item.copy(isRead = true) else item
                        },
                        unreadCount = (current.unreadCount - 1).coerceAtLeast(0),
                        busyIds = current.busyIds - id
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(busyIds = it.busyIds - id, actionMessage = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun markAllRead() {
        val current = _state.value
        if (current.actionInProgress || current.unreadCount == 0) return
        _state.update { it.copy(actionInProgress = true, actionMessage = null) }
        viewModelScope.launch {
            when (val result = container.notificationRepository.markAllRead()) {
                is Resource.Success -> _state.update { state ->
                    state.copy(
                        actionInProgress = false,
                        notifications = state.notifications.map { it.copy(isRead = true) },
                        unreadCount = 0
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(actionInProgress = false, actionMessage = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun clearActionMessage() {
        _state.update { it.copy(actionMessage = null) }
    }
}
