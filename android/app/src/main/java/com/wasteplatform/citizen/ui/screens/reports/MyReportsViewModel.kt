package com.wasteplatform.citizen.ui.screens.reports

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Client-side status filter groups for "My reports". */
enum class ReportFilter(val label: String, val statuses: Set<String>?) {
    ALL("All", null),
    PENDING("Pending", setOf("PENDING", "UNDER_REVIEW")),
    IN_PROGRESS("In progress", setOf("VALIDATED", "ASSIGNED", "IN_PROGRESS")),
    RESOLVED("Resolved", setOf("RESOLVED")),
    REJECTED("Rejected", setOf("REJECTED"));

    fun matches(status: String?): Boolean {
        val allowed = statuses ?: return true
        return status?.trim()?.uppercase() in allowed
    }
}

data class MyReportsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val reports: List<Report> = emptyList(),
    val error: String? = null,
    val filter: ReportFilter = ReportFilter.ALL,
    val loaded: Boolean = false
) {
    val filteredReports: List<Report> get() = reports.filter { filter.matches(it.status) }
}

/** Screen 7 — own reports with client-side status filter chips and refresh. */
class MyReportsViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(MyReportsUiState())
    val state: StateFlow<MyReportsUiState> = _state.asStateFlow()

    // Triggered by MyReportsScreen's LaunchedEffect(Unit) so returning from a detail or a new
    // report always refreshes the list.
    fun setFilter(filter: ReportFilter) {
        _state.update { it.copy(filter = filter) }
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.reportRepository.getReports()) {
                is Resource.Success -> _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        reports = result.data,
                        error = null,
                        loaded = true
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message, loaded = true)
                }
                Resource.Loading -> Unit
            }
        }
    }
}
