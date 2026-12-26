package com.wasteplatform.citizen.ui.screens.contributions

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.CitizenStats
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ContributionsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val stats: CitizenStats? = null,
    val error: String? = null
)

/** Screen 12 — own environmental contributions from GET /statistics/citizen. */
class ContributionsViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(ContributionsUiState())
    val state: StateFlow<ContributionsUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.statsRepository.getCitizenStats()) {
                is Resource.Success -> _state.update {
                    it.copy(loading = false, refreshing = false, stats = result.data, error = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }
}
