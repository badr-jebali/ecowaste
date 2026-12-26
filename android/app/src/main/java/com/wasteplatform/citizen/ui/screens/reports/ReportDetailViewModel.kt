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

data class ReportDetailUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val report: Report? = null,
    val error: String? = null
)

/** Screen 8 — loads GET /reports/:id including the latest intervention. */
class ReportDetailViewModel(
    private val container: AppContainer,
    private val reportId: Int
) : ViewModel() {

    private val _state = MutableStateFlow(ReportDetailUiState())
    val state: StateFlow<ReportDetailUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.reportRepository.getReport(reportId)) {
                is Resource.Success -> _state.update {
                    it.copy(loading = false, refreshing = false, report = result.data, error = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }
}
