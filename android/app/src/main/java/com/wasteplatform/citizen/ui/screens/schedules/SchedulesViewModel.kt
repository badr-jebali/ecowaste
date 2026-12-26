package com.wasteplatform.citizen.ui.screens.schedules

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.Schedule
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class ScheduleTab(val label: String, val upcoming: Boolean?, val status: String?) {
    UPCOMING("Upcoming", true, null),
    ALL("All", null, null),
    CANCELLED("Cancelled", null, "CANCELLED")
}

data class SchedulesUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val schedules: List<Schedule> = emptyList(),
    val error: String? = null,
    val tab: ScheduleTab = ScheduleTab.UPCOMING
)

/** Screen 9 — collection schedules: upcoming by default, all, or cancelled. */
class SchedulesViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(SchedulesUiState())
    val state: StateFlow<SchedulesUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun selectTab(tab: ScheduleTab) {
        if (_state.value.tab == tab) return
        _state.update { it.copy(tab = tab, schedules = emptyList(), error = null, loading = true) }
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        val tab = _state.value.tab
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true, loading = it.schedules.isEmpty()) }
            when (val result = container.catalogRepository.getSchedules(upcoming = tab.upcoming, status = tab.status)) {
                is Resource.Success -> {
                    if (_state.value.tab == tab) {
                        _state.update {
                            it.copy(loading = false, refreshing = false, schedules = result.data, error = null)
                        }
                    }
                }
                is Resource.Error -> {
                    if (_state.value.tab == tab) {
                        _state.update {
                            it.copy(loading = false, refreshing = false, error = result.message)
                        }
                    }
                }
                Resource.Loading -> Unit
            }
        }
    }
}
