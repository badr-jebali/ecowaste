@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.reports

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.ui.components.EcoCard
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.ui.components.SelectChip
import com.wasteplatform.citizen.ui.components.StatusBadge
import com.wasteplatform.citizen.util.Formatters

/** Screen 7 — My reports list with filter chips, cards and a "New report" FAB. */
@Composable
fun MyReportsScreen(
    viewModel: MyReportsViewModel,
    onNewReport: () -> Unit,
    onOpenReport: (Int) -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val filtered = state.filteredReports

    LaunchedEffect(Unit) { viewModel.load() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("My reports", style = MaterialTheme.typography.titleLarge)
                        Text(
                            "${state.reports.size} total",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh reports")
                    }
                }
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onNewReport,
                icon = { Icon(Icons.Default.Add, contentDescription = null) },
                text = { Text("New report") }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                ReportFilter.entries.forEach { filter ->
                    SelectChip(
                        label = filter.label,
                        selected = state.filter == filter,
                        onClick = { viewModel.setFilter(filter) }
                    )
                }
            }
            if (state.refreshing) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            when {
                state.loading && state.reports.isEmpty() && !state.loaded -> {
                    LoadingState(message = "Loading your reports…")
                }
                state.error != null && state.reports.isEmpty() -> {
                    ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                }
                filtered.isEmpty() -> {
                    EmptyState(
                        icon = Icons.Default.Description,
                        title = if (state.reports.isEmpty()) "No reports yet" else "No ${state.filter.label.lowercase()} reports",
                        message = if (state.reports.isEmpty()) {
                            "Report overflowing bins, illegal dumping or other waste issues in your neighbourhood."
                        } else {
                            "Try another status filter to see your other reports."
                        },
                        actionLabel = if (state.reports.isEmpty()) "New report" else "Show all",
                        onAction = if (state.reports.isEmpty()) onNewReport else ({ viewModel.setFilter(ReportFilter.ALL) })
                    )
                }
                else -> {
                    LazyColumn(
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 96.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        if (state.error != null) {
                            item(key = "error-banner") {
                                ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                            }
                        }
                        items(filtered, key = { it.id }) { report ->
                            ReportCard(report = report, onClick = { onOpenReport(report.id) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReportCard(report: Report, onClick: () -> Unit) {
    EcoCard(onClick = onClick, contentPadding = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RemoteImage(
                url = report.imageList.firstOrNull()?.url,
                contentDescription = "Report #${report.id} photo",
                modifier = Modifier
                    .size(86.dp)
                    .clip(RoundedCornerShape(14.dp))
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "Report #${report.id}",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    StatusBadge(report.status)
                }
                Spacer(Modifier.height(3.dp))
                Text(
                    text = report.category?.name ?: "Uncategorized",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(3.dp))
                Text(
                    text = Formatters.snippet(report.description, 110).ifBlank { "No description provided." },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(5.dp))
                Text(
                    text = "${Formatters.formatTimestamp(report.createdAt)} · ${report.imageList.size} photo${if (report.imageList.size == 1) "" else "s"}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
