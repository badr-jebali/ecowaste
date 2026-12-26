@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.wasteplatform.citizen.ui.screens.reports

import android.Manifest
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.ui.components.MessageBanner
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.ui.components.SelectChip
import com.wasteplatform.citizen.ui.components.StatusBadge
import com.wasteplatform.citizen.util.LocationHelper
import com.wasteplatform.citizen.util.PhotoUtils
import java.io.File

/** Screen 5 — new waste report: category, 1–3 photos, description and location. */
@Composable
fun CreateReportScreen(
    viewModel: CreateReportViewModel,
    onBack: () -> Unit,
    onOpenReports: () -> Unit,
    onOpenReport: (Int) -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current

    var cameraUri by remember { mutableStateOf<Uri?>(null) }
    var cameraFile by remember { mutableStateOf<File?>(null) }

    val takePictureLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        val uri = cameraUri
        val file = cameraFile
        if (success && uri != null) {
            viewModel.addImageFromUri(uri, "Camera", file)
        } else {
            file?.delete()
        }
        cameraUri = null
        cameraFile = null
    }

    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            viewModel.addImageFromUri(uri, "Gallery")
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) viewModel.detectLocation() else viewModel.onLocationPermissionDenied()
    }

    val openCamera: () -> Unit = {
        try {
            val file = PhotoUtils.createCameraFile(context)
            val uri = PhotoUtils.uriForFile(context, file)
            cameraFile = file
            cameraUri = uri
            takePictureLauncher.launch(uri)
        } catch (_: Exception) {
            viewModel.reportImageError("Could not open the camera app on this device.")
        }
    }

    val openGallery: () -> Unit = {
        try {
            galleryLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        } catch (_: Exception) {
            viewModel.reportImageError("Could not open the gallery on this device.")
        }
    }

    val requestLocation: () -> Unit = {
        if (LocationHelper.hasPermission(context)) {
            viewModel.detectLocation()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("New waste report") },
                navigationIcon = {
                    IconButton(onClick = onBack, enabled = !state.submitting) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { innerPadding ->
        val submitted = state.submittedReport
        if (submitted != null) {
            SubmittedView(
                report = submitted,
                onOpenReports = onOpenReports,
                onOpenReport = { onOpenReport(submitted.id) },
                onReportAnother = viewModel::startAnother,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            )
        } else {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
                    .padding(top = 6.dp, bottom = 32.dp)
            ) {
                Text(
                    "Help your municipality locate and treat waste. Fields marked with * are required.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(16.dp))

                // ---- 1. Category
                SectionTitle("1. Waste category *")
                Spacer(Modifier.height(8.dp))
                when {
                    state.categoriesLoading -> Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(10.dp))
                        Text("Loading categories…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    state.categoriesError != null -> Column {
                        Text(
                            text = state.categoriesError ?: "",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.error
                        )
                        TextButton(onClick = viewModel::loadCategories) { Text("Retry loading categories") }
                    }
                    state.categories.isEmpty() -> Text(
                        "No active waste categories are available right now.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    else -> {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            state.categories.forEach { category ->
                                SelectChip(
                                    label = category.name ?: "Category #${category.id}",
                                    selected = state.categoryId == category.id,
                                    onClick = { viewModel.selectCategory(category.id) }
                                )
                            }
                        }
                        val selected = state.categories.firstOrNull { it.id == state.categoryId }
                        if (selected?.description != null) {
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = selected.description ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                Spacer(Modifier.height(22.dp))

                // ---- 2. Photos
                SectionTitle("2. Photos * (1–3)")
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = openCamera,
                        enabled = !state.processingImage && state.images.size < CreateReportUiState.MAX_IMAGES && !state.submitting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.PhotoCamera, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Take photo", maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    OutlinedButton(
                        onClick = openGallery,
                        enabled = !state.processingImage && state.images.size < CreateReportUiState.MAX_IMAGES && !state.submitting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Gallery", maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = if (state.images.isEmpty()) {
                        "Add at least one clear photo of the waste (JPEG or PNG, automatically compressed below 5 MB)."
                    } else {
                        "${state.images.size} of ${CreateReportUiState.MAX_IMAGES} photos attached"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (state.processingImage) {
                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Compressing photo…", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }

                if (state.images.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.horizontalScroll(rememberScrollState())
                    ) {
                        state.images.forEach { image ->
                            Box(modifier = Modifier.size(96.dp)) {
                                AsyncImage(
                                    model = image.file,
                                    contentDescription = "${image.sourceLabel} photo",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .clip(RoundedCornerShape(14.dp))
                                )
                                Surface(
                                    color = Color.Black.copy(alpha = 0.65f),
                                    contentColor = Color.White,
                                    shape = CircleShape,
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(4.dp)
                                        .size(26.dp)
                                        .clip(CircleShape)
                                        .clickable(enabled = !state.submitting) { viewModel.removeImage(image.file) }
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.Close, contentDescription = "Remove photo", modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }

                if (state.imageError != null) {
                    Spacer(Modifier.height(10.dp))
                    MessageBanner(message = state.imageError ?: "", isError = true, onDismiss = viewModel::clearImageError)
                }

                Spacer(Modifier.height(22.dp))

                // ---- 3. Description
                SectionTitle("3. Description (optional)")
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = state.description,
                    onValueChange = viewModel::updateDescription,
                    placeholder = { Text("e.g. Overflowing plastic bins next to the school gate, bad smell…") },
                    minLines = 4,
                    maxLines = 8,
                    supportingText = { Text("${state.description.length}/${CreateReportUiState.MAX_DESCRIPTION}") },
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(Modifier.height(18.dp))

                // ---- 4. Location
                SectionTitle("4. Location *")
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = requestLocation,
                    enabled = !state.locating && !state.submitting,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    if (state.locating) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Locating…")
                    } else {
                        Icon(Icons.Default.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Get my location")
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Uses your device GPS. You can also type the latitude and longitude manually.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (state.locationMessage != null) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = state.locationMessage ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                if (state.locationError != null) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = state.locationError ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }

                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = state.latitude,
                        onValueChange = viewModel::updateLatitude,
                        label = { Text("Latitude") },
                        placeholder = { Text("36.8065") },
                        singleLine = true,
                        enabled = !state.submitting,
                        isError = state.latitudeError != null,
                        supportingText = {
                            Text(state.latitudeError ?: "-90 to 90")
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = state.longitude,
                        onValueChange = viewModel::updateLongitude,
                        label = { Text("Longitude") },
                        placeholder = { Text("10.1815") },
                        singleLine = true,
                        enabled = !state.submitting,
                        isError = state.longitudeError != null,
                        supportingText = {
                            Text(state.longitudeError ?: "-180 to 180")
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                }
                if (!state.coordinatesValid) {
                    Text(
                        text = "Coordinates are required so the field team can find the waste.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Spacer(Modifier.height(18.dp))

                if (state.submitError != null) {
                    MessageBanner(message = state.submitError ?: "", isError = true)
                    Spacer(Modifier.height(12.dp))
                }

                Button(
                    onClick = viewModel::submit,
                    enabled = state.formValid && !state.submitting,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                ) {
                    if (state.submitting) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(Modifier.width(10.dp))
                        Text("Submitting report…")
                    } else {
                        Text("Submit report", fontWeight = FontWeight.SemiBold)
                    }
                }
                if (!state.formValid && !state.submitting) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "To enable submission: choose a category, attach at least one photo and provide valid coordinates.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

@Composable
private fun SubmittedView(
    report: Report,
    onOpenReports: () -> Unit,
    onOpenReport: () -> Unit,
    onReportAnother: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 28.dp)
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(96.dp)
                .clip(CircleShape)
                .then(Modifier)
        ) {
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer,
                shape = CircleShape,
                modifier = Modifier.size(96.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Default.CheckCircle,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(56.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(22.dp))
        Text(
            text = "Report submitted!",
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onBackground,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Your report #${report.id} has been received and is pending review.",
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(12.dp))
        StatusBadge(report.status)

        Spacer(Modifier.height(20.dp))
        Surface(
            color = MaterialTheme.colorScheme.surfaceVariant,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(Modifier.padding(14.dp)) {
                Text("What happens next?", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                Spacer(Modifier.height(4.dp))
                Text(
                    "The municipality reviews your report and photos. Once validated, a field operator is assigned and you can follow each step in the report details screen.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Spacer(Modifier.height(24.dp))
        Button(
            onClick = onOpenReports,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
        ) {
            Text("View my reports", fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.height(10.dp))
        OutlinedButton(
            onClick = onOpenReport,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
        ) {
            Text("Open report #${report.id}")
        }
        Spacer(Modifier.height(4.dp))
        TextButton(onClick = onReportAnother) {
            Text("Report another issue")
        }
    }
}
