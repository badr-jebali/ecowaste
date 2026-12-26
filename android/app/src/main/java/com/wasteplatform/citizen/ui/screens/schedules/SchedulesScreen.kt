@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.schedules

import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Schedule
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.SelectChip
import com.wasteplatform.citizen.ui.components.StatusBadge
import com.wasteplatform.citizen.ui.components.TagBadge
import com.wasteplatform.citizen.ui.components.statusColors
import com.wasteplatform.citizen.util.Formatters

/** Screen 9 — collection schedules (upcoming / all / cancelled). */
@Composable
fun SchedulesScreen(
    viewModel: SchedulesViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val isCancelledTab = state.tab == ScheduleTab.CANCELLED

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Collection schedules") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh schedules")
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
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                ScheduleTab.entries.forEach { tab ->
                    SelectChip(
                        label = tab.label,
                        selected = state.tab == tab,
                        onClick = { viewModel.selectTab(tab) }
                    )
                }
            }
            if (state.refreshing) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            when {
                state.loading && state.schedules.isEmpty() -> LoadingState(message = "Loading collection schedules…")
                state.error != null && state.schedules.isEmpty() -> ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                state.schedules.isEmpty() -> EmptyState(
                    icon = Icons.Default.Schedule,
                    title = when (state.tab) {
                        ScheduleTab.UPCOMING -> "No upcoming collections"
                        ScheduleTab.CANCELLED -> "No cancelled collections"
                        ScheduleTab.ALL -> "No schedules published"
                    },
                    message = when (state.tab) {
                        ScheduleTab.UPCOMING -> "There are no scheduled collections from today onwards. Check the All tab for past schedules."
                        ScheduleTab.CANCELLED -> "Good news — no collections have been cancelled."
                        ScheduleTab.ALL -> "Your municipality has not published any collection schedule yet."
                    },
                    actionLabel = if (state.tab != ScheduleTab.ALL) "View all schedules" else "Refresh",
                    onAction = {
                        if (state.tab != ScheduleTab.ALL) viewModel.selectTab(ScheduleTab.ALL) else viewModel.load()
                    }
                )
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    if (state.error != null) {
                        item(key = "schedules-error") {
                            ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                        }
                    }
                    items(state.schedules, key = { it.id }) { schedule ->
                        ScheduleCard(schedule = schedule, highlightCancelled = isCancelledTab || schedule.status.equals("CANCELLED", ignoreCase = true))
                    }
                }
            }
        }
    }
}

@Composable
private fun ScheduleCard(schedule: Schedule, highlightCancelled: Boolean) {
    val cancelled = schedule.status.equals("CANCELLED", ignoreCase = true)
    val badge = statusColors(schedule.status)
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (cancelled && highlightCancelled) badge.background.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Text(
                    text = schedule.title ?: "Collection",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    textDecoration = if (cancelled) TextDecoration.LineThrough else TextDecoration.None,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                StatusBadge(schedule.status)
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.CalendarMonth,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = Formatters.formatCalendarDate(schedule.collectionDate),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.AccessTime,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = Formatters.formatTimeRange(schedule.startTime, schedule.endTime),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.Place,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = schedule.area ?: "Area not specified",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }

            if (!schedule.wasteCategory?.name.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                TagBadge(
                    text = schedule.wasteCategory?.name ?: "",
                    colors = statusColors("SCHEDULED")
                )
            }

            if (!schedule.notes.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = schedule.notes ?: "",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            if (cancelled) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "This collection has been cancelled by the municipality. Do not leave bins outside on this date.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    fontWeight = FontWeight.Medium
                )
            }
        }
    }
}
