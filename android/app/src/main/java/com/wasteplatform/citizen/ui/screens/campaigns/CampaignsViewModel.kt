package com.wasteplatform.citizen.ui.screens.campaigns

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.Campaign
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CampaignsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val campaigns: List<Campaign> = emptyList(),
    val error: String? = null
)

/** Screen 11 (list) — published awareness campaigns. */
class CampaignsViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(CampaignsUiState())
    val state: StateFlow<CampaignsUiState> = _state.asStateFlow()

    // Triggered by CampaignsScreen's LaunchedEffect(Unit) so returning from a campaign detail
    // refreshes the joined flags and participant counts.
    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.catalogRepository.getCampaigns()) {
                is Resource.Success -> _state.update {
                    it.copy(loading = false, refreshing = false, campaigns = result.data, error = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }
}
