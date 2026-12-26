package com.wasteplatform.citizen.ui.screens.map

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.CollectionPoint
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import com.wasteplatform.citizen.util.AppConfig
import com.wasteplatform.citizen.util.LocationHelper
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class MapUiState(
    val loading: Boolean = true,
    val points: List<CollectionPoint> = emptyList(),
    val error: String? = null,
    val radiusKm: Int = 10,
    val centerLat: Double = AppConfig.TUNIS_LAT,
    val centerLng: Double = AppConfig.TUNIS_LNG,
    val userLat: Double? = null,
    val userLng: Double? = null,
    val usingFallbackCenter: Boolean = true,
    val locating: Boolean = false,
    val locationMessage: String? = null,
    val locationError: String? = null,
    val selectedPointId: Int? = null
)

/**
 * Screen 6 — nearby active collection points via
 * GET /collection-points?nearLat=..&nearLng=..&radiusKm=..&limit=50.
 * Falls back to central Tunis (36.8065, 10.1815) when location is unavailable.
 */
class MapViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(MapUiState())
    val state: StateFlow<MapUiState> = _state.asStateFlow()

    private var loadJob: Job? = null

    init {
        loadNearby(_state.value.centerLat, _state.value.centerLng, _state.value.radiusKm)
    }

    fun loadNearby(lat: Double, lng: Double, radiusKm: Int) {
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            when (val result = container.catalogRepository.getCollectionPoints(
                nearLat = lat,
                nearLng = lng,
                radiusKm = radiusKm.toDouble()
            )) {
                is Resource.Success -> _state.update { current ->
                    current.copy(
                        loading = false,
                        points = result.data,
                        error = null,
                        selectedPointId = current.selectedPointId?.takeIf { id -> result.data.any { it.id == id } }
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun refresh() {
        val current = _state.value
        loadNearby(current.centerLat, current.centerLng, current.radiusKm)
    }

    fun setRadius(radiusKm: Int) {
        val current = _state.value
        if (current.radiusKm == radiusKm) return
        _state.update { it.copy(radiusKm = radiusKm) }
        loadNearby(current.centerLat, current.centerLng, radiusKm)
    }

    fun selectPoint(id: Int?) {
        _state.update { it.copy(selectedPointId = id) }
    }

    fun onLocationPermissionDenied() {
        _state.update {
            it.copy(
                locating = false,
                locationError = "Location permission denied. Showing collection points around central Tunis."
            )
        }
    }

    /** Requests a fresh location fix; on success recenters the map and reloads nearby points. */
    fun centerOnMe() {
        if (_state.value.locating) return
        val context = container.appContext
        if (!LocationHelper.hasPermission(context)) {
            onLocationPermissionDenied()
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(locating = true, locationError = null, locationMessage = null) }
            val location = LocationHelper.getCurrentLocation(context)
            if (location != null) {
                _state.update {
                    it.copy(
                        locating = false,
                        centerLat = location.latitude,
                        centerLng = location.longitude,
                        userLat = location.latitude,
                        userLng = location.longitude,
                        usingFallbackCenter = false,
                        locationMessage = "Centered on your location",
                        locationError = null,
                        selectedPointId = null
                    )
                }
                loadNearby(location.latitude, location.longitude, _state.value.radiusKm)
            } else {
                _state.update {
                    it.copy(
                        locating = false,
                        locationError = "Could not get your location. Showing collection points around central Tunis instead."
                    )
                }
            }
        }
    }
}
