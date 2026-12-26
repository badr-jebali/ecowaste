package com.wasteplatform.citizen.ui.screens.reports

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.Category
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import com.wasteplatform.citizen.util.LocationHelper
import com.wasteplatform.citizen.util.PhotoUtils
import com.wasteplatform.citizen.util.Validators
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

data class PickedImage(
    val file: File,
    val sourceLabel: String
)

data class CreateReportUiState(
    val categories: List<Category> = emptyList(),
    val categoriesLoading: Boolean = true,
    val categoriesError: String? = null,
    val categoryId: Int? = null,
    val description: String = "",
    val latitude: String = "",
    val longitude: String = "",
    val images: List<PickedImage> = emptyList(),
    val processingImage: Boolean = false,
    val imageError: String? = null,
    val locating: Boolean = false,
    val locationMessage: String? = null,
    val locationError: String? = null,
    val submitting: Boolean = false,
    val submitError: String? = null,
    val submittedReport: Report? = null
) {
    val latitudeError: String? get() = if (latitude.isBlank()) null else Validators.validateLatitude(latitude)
    val longitudeError: String? get() = if (longitude.isBlank()) null else Validators.validateLongitude(longitude)
    val coordinatesValid: Boolean
        get() = latitude.isNotBlank() && longitude.isNotBlank() && latitudeError == null && longitudeError == null
    val formValid: Boolean
        get() = categoryId != null && images.isNotEmpty() && images.size <= MAX_IMAGES &&
            coordinatesValid && description.length <= MAX_DESCRIPTION && !processingImage

    companion object {
        const val MAX_IMAGES = 3
        const val MAX_DESCRIPTION = 1000
    }
}

/** Screen 5 — create a waste report (category, photos, description, GPS/manual location). */
class CreateReportViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(CreateReportUiState())
    val state: StateFlow<CreateReportUiState> = _state.asStateFlow()

    init {
        loadCategories()
    }

    fun loadCategories() {
        _state.update { it.copy(categoriesLoading = true, categoriesError = null) }
        viewModelScope.launch {
            when (val result = container.catalogRepository.getCategories()) {
                is Resource.Success -> _state.update { current ->
                    val stillValid = current.categoryId != null && result.data.any { it.id == current.categoryId }
                    current.copy(
                        categories = result.data,
                        categoriesLoading = false,
                        categoriesError = null,
                        categoryId = if (stillValid) current.categoryId else null
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(categoriesLoading = false, categoriesError = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun selectCategory(id: Int) {
        _state.update { it.copy(categoryId = id, submitError = null) }
    }

    fun updateDescription(value: String) {
        if (value.length <= CreateReportUiState.MAX_DESCRIPTION) {
            _state.update { it.copy(description = value, submitError = null) }
        }
    }

    fun updateLatitude(value: String) {
        if (value.length <= 20) {
            _state.update { it.copy(latitude = value, locationError = null, submitError = null) }
        }
    }

    fun updateLongitude(value: String) {
        if (value.length <= 20) {
            _state.update { it.copy(longitude = value, locationError = null, submitError = null) }
        }
    }

    /**
     * Compresses and attaches a picked/captured photo. Runs the JPEG downscale on Dispatchers.IO.
     */
    fun addImageFromUri(uri: Uri, sourceLabel: String, sourceFileToDelete: File? = null) {
        val current = _state.value
        if (current.images.size >= CreateReportUiState.MAX_IMAGES) {
            sourceFileToDelete?.delete()
            _state.update { it.copy(imageError = "You can attach up to ${CreateReportUiState.MAX_IMAGES} photos.") }
            return
        }
        if (current.processingImage) {
            sourceFileToDelete?.delete()
            return
        }
        _state.update { it.copy(processingImage = true, imageError = null, submitError = null) }
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    PhotoUtils.compressToJpeg(container.appContext, uri, prefix = sourceLabel.lowercase(Locale.US))
                }
                _state.update { state ->
                    if (state.images.size >= CreateReportUiState.MAX_IMAGES) {
                        file.delete()
                        state.copy(
                            processingImage = false,
                            imageError = "You can attach up to ${CreateReportUiState.MAX_IMAGES} photos."
                        )
                    } else {
                        state.copy(
                            processingImage = false,
                            images = state.images + PickedImage(file = file, sourceLabel = sourceLabel),
                            imageError = null
                        )
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        processingImage = false,
                        imageError = e.message?.takeIf { msg -> msg.isNotBlank() }
                            ?: "Could not process the selected image. Please try another JPEG or PNG photo."
                    )
                }
            } finally {
                sourceFileToDelete?.delete()
            }
        }
    }

    fun removeImage(file: File) {
        _state.update { it.copy(images = it.images.filterNot { picked -> picked.file == file }, imageError = null) }
        file.delete()
    }

    fun reportImageError(message: String) {
        _state.update { it.copy(imageError = message) }
    }

    fun clearImageError() {
        _state.update { it.copy(imageError = null) }
    }

    fun onLocationPermissionDenied() {
        _state.update {
            it.copy(
                locating = false,
                locationError = "Location permission denied. You can still enter the latitude and longitude manually."
            )
        }
    }

    /** Requests a GPS/network fix via LocationManager and fills the editable coordinate fields. */
    fun detectLocation() {
        if (_state.value.locating) return
        val context = container.appContext
        if (!LocationHelper.hasPermission(context)) {
            onLocationPermissionDenied()
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(locating = true, locationError = null, locationMessage = null, submitError = null) }
            val location = LocationHelper.getCurrentLocation(context)
            if (location != null) {
                val lat = String.format(Locale.US, "%.6f", location.latitude)
                val lng = String.format(Locale.US, "%.6f", location.longitude)
                val accuracy = if (location.hasAccuracy()) " (±${location.accuracy.toInt()} m)" else ""
                _state.update {
                    it.copy(
                        locating = false,
                        latitude = lat,
                        longitude = lng,
                        locationMessage = "Location captured$accuracy",
                        locationError = null
                    )
                }
            } else {
                _state.update {
                    it.copy(
                        locating = false,
                        locationError = "Could not get your location. Enable GPS or enter the coordinates manually."
                    )
                }
            }
        }
    }

    fun submit() {
        if (_state.value.submitting) return
        val current = _state.value
        val categoryId = current.categoryId
        val lat = current.latitude.trim().toDoubleOrNull()
        val lng = current.longitude.trim().toDoubleOrNull()
        val problem = when {
            categoryId == null -> "Please select a waste category."
            current.processingImage -> "Please wait until the photo has been processed."
            current.images.isEmpty() -> "Please attach at least one photo of the waste."
            current.images.size > CreateReportUiState.MAX_IMAGES ->
                "You can attach up to ${CreateReportUiState.MAX_IMAGES} photos."
            lat == null || lng == null || !Validators.isValidCoordinate(lat, lng) ->
                "Enter valid coordinates (latitude -90..90, longitude -180..180)."
            Validators.validateDescription(current.description) != null ->
                "Description must be at most ${CreateReportUiState.MAX_DESCRIPTION} characters."
            else -> null
        }
        if (problem != null) {
            _state.update { it.copy(submitError = problem) }
            return
        }
        _state.update { it.copy(submitting = true, submitError = null) }
        viewModelScope.launch {
            val result = container.reportRepository.createReport(
                categoryId = categoryId!!,
                description = current.description.trim(),
                latitude = lat!!,
                longitude = lng!!,
                images = current.images.map { it.file }
            )
            when (result) {
                is Resource.Success -> _state.update {
                    it.copy(submitting = false, submittedReport = result.data, submitError = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(submitting = false, submitError = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    /** Lets the citizen file another report after a successful submission. */
    fun startAnother() {
        _state.update {
            it.copy(
                categoryId = null,
                description = "",
                images = emptyList(),
                imageError = null,
                submitError = null,
                submittedReport = null,
                locationMessage = null,
                locationError = null
            )
        }
    }
}
