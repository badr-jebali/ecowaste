@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.map

import android.Manifest
import android.graphics.Color as AndroidColor
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.CollectionPoint
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.util.Formatters
import com.wasteplatform.citizen.util.LocationHelper
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker

private const val USER_MARKER_COLOR = 0xFF1D4ED8.toInt()
private const val POINT_MARKER_COLOR = 0xFF0F8A5F.toInt()
private const val POINT_MARKER_SELECTED_COLOR = 0xFF065F46.toInt()

/** Screen 6 — OpenStreetMap (osmdroid) map of nearby collection points with radius selector. */
@Composable
fun MapScreen(viewModel: MapViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) viewModel.centerOnMe() else viewModel.onLocationPermissionDenied()
    }

    LaunchedEffect(Unit) {
        if (LocationHelper.hasPermission(context)) {
            viewModel.centerOnMe()
        }
    }

    val selectedPoint = state.points.firstOrNull { it.id == state.selectedPointId }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Nearby points", style = MaterialTheme.typography.titleLarge)
                        Text(
                            "OpenStreetMap · active collection points",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::refresh, enabled = !state.loading) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh nearby points")
                    }
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // ---------------- Map
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1.05f)
            ) {
                OsmMapView(
                    centerLat = state.centerLat,
                    centerLng = state.centerLng,
                    userLocation = if (state.userLat != null && state.userLng != null) {
                        state.userLat!! to state.userLng!!
                    } else null,
                    points = state.points,
                    selectedPointId = state.selectedPointId,
                    onMarkerClick = { point -> viewModel.selectPoint(point.id) },
                    modifier = Modifier.fillMaxSize()
                )

                // Radius selector
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(10.dp)
                ) {
                    listOf(5, 10, 25).forEach { radius ->
                        val selected = state.radiusKm == radius
                        Surface(
                            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
                            contentColor = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                            shape = RoundedCornerShape(50),
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .clickable(enabled = !state.loading) { viewModel.setRadius(radius) }
                        ) {
                            Text(
                                text = "$radius km",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                if (state.loading) {
                    LinearProgressIndicator(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.TopCenter)
                    )
                }

                if (state.points.isEmpty() && !state.loading && state.error == null) {
                    // still show the map; empty message is rendered in the list section below
                }

                // Selected point info card
                if (selectedPoint != null) {
                    SelectedPointCard(
                        point = selectedPoint,
                        onClose = { viewModel.selectPoint(null) },
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(10.dp)
                    )
                }
            }

            // ---------------- Location status + "Center on me"
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Column(Modifier.weight(1f)) {
                    when {
                        state.locationError != null -> Text(
                            text = state.locationError ?: "",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                        state.locationMessage != null -> Text(
                            text = state.locationMessage ?: "",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Medium
                        )
                        else -> Text(
                            text = "Showing points around central Tunis. Allow location to see results around you.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                OutlinedButton(
                    onClick = {
                        if (LocationHelper.hasPermission(context)) {
                            viewModel.centerOnMe()
                        } else {
                            permissionLauncher.launch(
                                arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                )
                            )
                        }
                    },
                    enabled = !state.locating,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    if (state.locating) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Default.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
                    }
                    Spacer(Modifier.width(6.dp))
                    Text("Center on me", maxLines = 1)
                }
            }

            SectionTitle(
                text = "Nearest points (${state.points.size})",
                modifier = Modifier.padding(horizontal = 16.dp)
            )
            Spacer(Modifier.height(6.dp))

            when {
                state.loading && state.points.isEmpty() -> LoadingState(message = "Finding collection points nearby…")
                state.error != null && state.points.isEmpty() -> ErrorState(message = state.error ?: "", onRetry = viewModel::refresh)
                state.points.isEmpty() -> EmptyState(
                    icon = Icons.Default.Place,
                    title = "No collection points in ${state.radiusKm} km",
                    message = "Try a larger radius, refresh, or move the map search around your location. Points are added by the municipality.",
                    actionLabel = if (state.radiusKm < 25) "Search within 25 km" else null,
                    onAction = if (state.radiusKm < 25) ({ viewModel.setRadius(25) }) else null
                )
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 2.dp, bottom = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    if (state.error != null) {
                        item(key = "map-error") {
                            Text(
                                text = state.error ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                        }
                    }
                    items(state.points, key = { it.id }) { point ->
                        PointRow(
                            point = point,
                            selected = point.id == state.selectedPointId,
                            onClick = { viewModel.selectPoint(point.id) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OsmMapView(
    centerLat: Double,
    centerLng: Double,
    userLocation: Pair<Double, Double>?,
    points: List<CollectionPoint>,
    selectedPointId: Int?,
    onMarkerClick: (CollectionPoint) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val currentOnMarkerClick by rememberUpdatedState(onMarkerClick)

    val mapView = remember {
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            minZoomLevel = 3.0
            maxZoomLevel = 19.0
            controller.setZoom(12.5)
            controller.setCenter(GeoPoint(centerLat, centerLng))
        }
    }

    // MapView requires explicit lifecycle forwarding when hosted in Compose.
    DisposableEffect(Unit) {
        mapView.onResume()
        onDispose {
            mapView.onPause()
            mapView.onDetach()
        }
    }

    // Rebuild markers when data/selection changes.
    DisposableEffect(points, userLocation, selectedPointId) {
        mapView.overlays.clear()

        userLocation?.let { (lat, lng) ->
            val icon = CircleMarkerDrawable(fillColor = USER_MARKER_COLOR, radiusPx = 20)
            icon.setBounds(0, 0, icon.intrinsicWidth, icon.intrinsicHeight)
            val marker = Marker(mapView).apply {
                position = GeoPoint(lat, lng)
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                title = "You are here"
                snippet = Formatters.coordinateLabel(lat, lng)
                setIcon(icon)
                setOnMarkerClickListener { _, _ -> false }
            }
            mapView.overlays.add(marker)
        }

        points.forEach { point ->
            val selected = point.id == selectedPointId
            val icon = CircleMarkerDrawable(
                fillColor = if (selected) POINT_MARKER_SELECTED_COLOR else POINT_MARKER_COLOR,
                radiusPx = if (selected) 24 else 18
            )
            icon.setBounds(0, 0, icon.intrinsicWidth, icon.intrinsicHeight)
            val marker = Marker(mapView).apply {
                position = GeoPoint(point.latitude, point.longitude)
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                title = point.name ?: "Collection point"
                snippet = buildString {
                    append(Formatters.pointTypeLabel(point.type))
                    point.distanceKm?.let { km ->
                        append(" • ")
                        append(Formatters.distanceLabel(km))
                    }
                }
                setIcon(icon)
                setOnMarkerClickListener { _, _ ->
                    currentOnMarkerClick(point)
                    false // also let osmdroid display the title/snippet bubble
                }
            }
            mapView.overlays.add(marker)
        }
        mapView.invalidate()
        onDispose { }
    }

    LaunchedEffect(centerLat, centerLng) {
        val target = GeoPoint(centerLat, centerLng)
        mapView.controller.setCenter(target)
        mapView.controller.animateTo(target, 14.5, 400L)
    }

    // Center on a point picked from the list or via its marker.
    LaunchedEffect(selectedPointId) {
        val point = points.firstOrNull { it.id == selectedPointId } ?: return@LaunchedEffect
        val target = GeoPoint(point.latitude, point.longitude)
        mapView.controller.animateTo(target, 15.5, 400L)
    }

    AndroidView(factory = { mapView }, modifier = modifier)
}

@Composable
private fun SelectedPointCard(point: CollectionPoint, onClose: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(18.dp),
        shadowElevation = 6.dp,
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(start = 14.dp, top = 12.dp, bottom = 12.dp, end = 4.dp)
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    text = point.name ?: "Collection point",
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = buildString {
                        append(Formatters.pointTypeLabel(point.type))
                        if (point.distanceKm != null) append(" • ${Formatters.distanceLabel(point.distanceKm)}")
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
                if (!point.address.isNullOrBlank()) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = point.address ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            IconButton(onClick = onClose) {
                Icon(Icons.Default.Close, contentDescription = "Close point details")
            }
        }
    }
}

@Composable
private fun PointRow(point: CollectionPoint, selected: Boolean, onClick: () -> Unit) {
    Surface(
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f) else MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(16.dp),
        tonalElevation = 1.dp,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(12.dp)
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.primaryContainer)
            ) {
                Icon(
                    Icons.Default.Place,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(22.dp)
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = point.name ?: "Collection point",
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = buildString {
                        append(Formatters.pointTypeLabel(point.type))
                        if (point.distanceKm != null) append(" • ${Formatters.distanceLabel(point.distanceKm)} from you")
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (!point.address.isNullOrBlank()) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = point.address ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
