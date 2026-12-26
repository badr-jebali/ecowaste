package com.wasteplatform.citizen.ui.screens.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.CitizenStats
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HomeUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val stats: CitizenStats? = null,
    val statsError: String? = null,
    val recentReports: List<Report> = emptyList(),
    val reportsLoaded: Boolean = false,
    val reportsError: String? = null
)

/** Screen 4 — loads citizen statistics + the 3 most recent own reports in parallel. */
class HomeViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()

    // Loaded from HomeScreen's LaunchedEffect(Unit) so returning to Home always refreshes
    // the unread badge and recent reports.
    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            val statsDeferred = async { container.statsRepository.getCitizenStats() }
            val reportsDeferred = async { container.reportRepository.getReports() }
            val statsResult = statsDeferred.await()
            val reportsResult = reportsDeferred.await()
            _state.update { current ->
                current.copy(
                    loading = false,
                    refreshing = false,
                    stats = (statsResult as? Resource.Success)?.data ?: current.stats,
                    statsError = (statsResult as? Resource.Error)?.message,
                    recentReports = (reportsResult as? Resource.Success)?.data?.take(3) ?: current.recentReports,
                    reportsLoaded = true,
                    reportsError = (reportsResult as? Resource.Error)?.message
                )
            }
        }
    }
}
