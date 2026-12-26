@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)

package com.wasteplatform.citizen.ui.screens.reports

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Intervention
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.data.remote.ReportImage
import com.wasteplatform.citizen.ui.components.EcoCard
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.ImagePlaceholder
import com.wasteplatform.citizen.ui.components.LabelValueRow
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.ui.components.StatusBadge
import com.wasteplatform.citizen.util.Formatters

/** Screen 8 — report details: gallery, metadata, admin note, intervention card and status timeline. */
@Composable
fun ReportDetailScreen(
    viewModel: ReportDetailViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val report = state.report

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Report #${report?.id ?: ""}") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh report")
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
            if (state.refreshing && report != null) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }
            when {
                state.loading && report == null -> LoadingState(
                    message = "Loading report…",
                    modifier = Modifier.fillMaxSize()
                )
                report == null -> ErrorState(
                    message = state.error ?: "Report not found.",
                    onRetry = viewModel::load,
                    modifier = Modifier.fillMaxSize()
                )
                else -> ReportDetailContent(report = report, refreshError = state.error)
            }
        }
    }
}

@Composable
private fun ReportDetailContent(report: Report, refreshError: String?) {
    val status = report.status.trim().uppercase()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(top = 6.dp, bottom = 32.dp)
    ) {
        if (refreshError != null) {
            Text(
                text = "Refresh failed: $refreshError",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error
            )
            Spacer(Modifier.height(8.dp))
        }

        ReportGallery(images = report.imageList)

        Spacer(Modifier.height(16.dp))

        EcoCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        text = "Report #${report.id}",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = "Submitted ${Formatters.formatTimestamp(report.createdAt)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                StatusBadge(report.status)
            }
            Spacer(Modifier.height(12.dp))
            LabelValueRow("Category", report.category?.name ?: "Uncategorized")
            LabelValueRow("Coordinates", Formatters.coordinateLabel(report.latitude, report.longitude))
            LabelValueRow("Last update", Formatters.formatTimestamp(report.updatedAt))
            if (report.assignedOperator != null) {
                LabelValueRow("Field operator", report.assignedOperator.fullName)
            }
            if (!report.description.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                Text("Description", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                Text(
                    text = report.description ?: "",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }

        if (status == "REJECTED") {
            Spacer(Modifier.height(12.dp))
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                contentColor = MaterialTheme.colorScheme.onErrorContainer,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(14.dp)) {
                    Text("Report rejected", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = report.adminNote?.takeIf { it.isNotBlank() }
                            ?: "The municipality rejected this report after review. It will not be processed further.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "You can submit a new report with clearer photos or a different location.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        } else if (!report.adminNote.isNullOrBlank()) {
            Spacer(Modifier.height(12.dp))
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer,
                contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(14.dp)) {
                    Text("Note from the municipality", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(text = report.adminNote ?: "", style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        val intervention = report.intervention
        if (intervention != null) {
            Spacer(Modifier.height(20.dp))
            SectionTitle("Field intervention")
            Spacer(Modifier.height(8.dp))
            InterventionCard(intervention)
        }

        Spacer(Modifier.height(20.dp))
        SectionTitle("Progress")
        Spacer(Modifier.height(10.dp))
        EcoCard {
            ProgressTimeline(report = report)
            if (status == "REJECTED") {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "This report was rejected during review and the process stops here.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    fontWeight = FontWeight.Medium
                )
            }
            if (intervention?.status?.trim()?.uppercase() == "COMPLETED" && status == "IN_PROGRESS") {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "The field intervention was completed on ${Formatters.formatDateShort(intervention.completionDate)} and is awaiting final validation by the municipality.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        Spacer(Modifier.height(12.dp))
        Text(
            text = "A report is marked Resolved only once the field intervention has been completed and the municipality has confirmed the resolution. Statuses mirror the declared report workflow and do not represent measured quantities of collected or recycled waste.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun ReportGallery(images: List<ReportImage>) {
    if (images.isEmpty()) {
        ImagePlaceholder(
            modifier = Modifier
                .fillMaxWidth()
                .height(200.dp)
                .clip(RoundedCornerShape(18.dp))
        )
        return
    }
    val pagerState = rememberPagerState(pageCount = { images.size })
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(240.dp)
            .clip(RoundedCornerShape(18.dp))
    ) {
        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
            RemoteImage(
                url = images[page].url,
                contentDescription = "Report photo ${page + 1} of ${images.size}",
                modifier = Modifier.fillMaxSize()
            )
        }
        if (images.size > 1) {
            Surface(
                color = Color.Black.copy(alpha = 0.6f),
                contentColor = Color.White,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(10.dp)
            ) {
                Text(
                    text = "${pagerState.currentPage + 1} / ${images.size}",
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }
    }
}

@Composable
private fun InterventionCard(intervention: Intervention) {
    EcoCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = "Intervention #${intervention.id}",
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f)
            )
            StatusBadge(intervention.status)
        }
        Spacer(Modifier.height(8.dp))
        LabelValueRow("Operator", intervention.operator?.fullName ?: intervention.operator?.email ?: "Not assigned")
        LabelValueRow("Planned date", Formatters.formatCalendarDate(intervention.plannedDate))
        LabelValueRow("Status", Formatters.statusLabel(intervention.status))
        if (!intervention.completionDate.isNullOrBlank()) {
            LabelValueRow("Completed on", Formatters.formatDateShort(intervention.completionDate))
        }
        if (!intervention.notes.isNullOrBlank()) {
            Spacer(Modifier.height(6.dp))
            Text("Operator notes", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(3.dp))
            Text(
                text = intervention.notes ?: "",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
        }
    }
}

@Composable
private fun ProgressTimeline(report: Report) {
    val steps = listOf(
        "Submitted",
        "Validated",
        "Assigned",
        "In progress",
        "Resolved"
    )
    val reached = when (report.status.trim().uppercase()) {
        "PENDING", "UNDER_REVIEW", "REJECTED" -> 1
        "VALIDATED" -> 2
        "ASSIGNED" -> 3
        "IN_PROGRESS" -> 4
        "RESOLVED" -> 5
        else -> 1
    }
    Column {
        steps.forEachIndexed { index, label ->
            val stepNumber = index + 1
            val isReached = stepNumber <= reached
            val isCurrent = stepNumber == reached
            Row(verticalAlignment = Alignment.Top) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(18.dp)
                            .clip(CircleShape)
                            .background(
                                if (isReached) MaterialTheme.colorScheme.primary
                                else MaterialTheme.colorScheme.surfaceVariant
                            )
                    ) {
                        if (isReached) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.onPrimary)
                            )
                        }
                    }
                    if (index < steps.lastIndex) {
                        Box(
                            modifier = Modifier
                                .width(2.dp)
                                .height(22.dp)
                                .background(
                                    if (stepNumber < reached) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.outlineVariant
                                )
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Text(
                    text = label,
                    style = if (isCurrent) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium,
                    fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Normal,
                    color = if (isReached) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 0.dp)
                )
            }
        }
    }
}
