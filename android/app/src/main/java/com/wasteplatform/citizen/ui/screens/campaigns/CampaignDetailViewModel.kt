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

data class CampaignDetailUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val campaign: Campaign? = null,
    val loadError: String? = null,
    val joining: Boolean = false,
    val joinError: String? = null,
    val joinMessage: String? = null
)

/** Screen 11 (detail) — campaign details and POST /campaigns/:id/join. */
class CampaignDetailViewModel(
    private val container: AppContainer,
    private val campaignId: Int
) : ViewModel() {

    private val _state = MutableStateFlow(CampaignDetailUiState())
    val state: StateFlow<CampaignDetailUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.catalogRepository.getCampaign(campaignId)) {
                is Resource.Success -> _state.update {
                    it.copy(loading = false, refreshing = false, campaign = result.data, loadError = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, loadError = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun join() {
        val campaign = _state.value.campaign ?: return
        if (_state.value.joining || campaign.joined) return
        viewModelScope.launch {
            _state.update { it.copy(joining = true, joinError = null, joinMessage = null) }
            when (val result = container.catalogRepository.joinCampaign(campaign.id)) {
                is Resource.Success -> _state.update { current ->
                    current.copy(
                        joining = false,
                        campaign = current.campaign?.copy(
                            joined = true,
                            participantsCount = result.data.participantsCount
                        ),
                        joinError = null,
                        joinMessage = if (result.data.alreadyJoined) {
                            "You are already participating in this campaign."
                        } else {
                            "You joined the campaign! Thank you for contributing to a cleaner city."
                        }
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(joining = false, joinError = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun clearJoinFeedback() {
        _state.update { it.copy(joinError = null, joinMessage = null) }
    }
}
