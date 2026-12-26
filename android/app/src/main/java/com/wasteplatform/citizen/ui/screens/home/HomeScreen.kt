@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.CitizenStats
import com.wasteplatform.citizen.data.remote.Report
import com.wasteplatform.citizen.data.remote.User
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.ui.components.StatusBadge
import com.wasteplatform.citizen.ui.components.statusColors
import com.wasteplatform.citizen.util.Formatters
import com.wasteplatform.citizen.util.Formatters.statusLabel

private data class QuickAction(
    val label: String,
    val icon: ImageVector,
    val onClick: () -> Unit,
    val badgeCount: Int = 0
)

/** Screen 4 — Home dashboard: greeting, stats cards, quick actions and recent reports. */
@Composable
fun HomeScreen(
    user: User?,
    viewModel: HomeViewModel,
    onNewReport: () -> Unit,
    onOpenMap: () -> Unit,
    onOpenSchedules: () -> Unit,
    onOpenCategories: () -> Unit,
    onOpenCampaigns: () -> Unit,
    onOpenContributions: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenReports: () -> Unit,
    onOpenReport: (Int) -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val unread = state.stats?.notificationsUnread ?: 0

    LaunchedEffect(Unit) { viewModel.load() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Hello, ${user?.firstName?.takeIf { it.isNotBlank() } ?: "Citizen"}",
                            style = MaterialTheme.typography.titleLarge,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "EcoWaste Citizen",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh dashboard")
                    }
                    IconButton(onClick = onOpenNotifications) {
                        Box {
                            Icon(Icons.Default.Notifications, contentDescription = "Notifications")
                            if (unread > 0) {
                                Badge(
                                    containerColor = MaterialTheme.colorScheme.error,
                                    contentColor = MaterialTheme.colorScheme.onError,
                                    modifier = Modifier.align(Alignment.TopEnd)
                                ) {
                                    Text(if (unread > 99) "99+" else unread.toString())
                                }
                            }
                        }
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
            if (state.refreshing) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
                    .padding(top = 8.dp, bottom = 28.dp)
            ) {
                Text(
                    text = "Your environmental activity at a glance.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(14.dp))

                when {
                    state.loading && state.stats == null -> {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 28.dp)
                        ) {
                            androidx.compose.material3.CircularProgressIndicator()
                        }
                    }
                    state.stats == null && state.statsError != null -> {
                        ErrorState(message = state.statsError ?: "", onRetry = viewModel::load)
                    }
                    state.stats != null -> {
                        StatsGrid(state.stats ?: CitizenStats())
                        if (state.statsError != null) {
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = state.statsError ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                        }
                    }
                }

                Spacer(Modifier.height(22.dp))
                SectionTitle("Quick actions")
                Spacer(Modifier.height(10.dp))

                val actions = listOf(
                    QuickAction("New report", Icons.Default.Add, onNewReport),
                    QuickAction("Nearby points", Icons.Default.Place, onOpenMap),
                    QuickAction("Schedules", Icons.Default.Schedule, onOpenSchedules),
                    QuickAction("Sorting guide", Icons.AutoMirrored.Filled.MenuBook, onOpenCategories),
                    QuickAction("Campaigns", Icons.Default.Campaign, onOpenCampaigns),
                    QuickAction("Contributions", Icons.Default.BarChart, onOpenContributions),
                    QuickAction("Notifications", Icons.Default.Notifications, onOpenNotifications, badgeCount = unread)
                )
                actions.chunked(3).forEach { rowItems ->
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        rowItems.forEach { action ->
                            QuickActionTile(action = action, modifier = Modifier.weight(1f))
                        }
                        repeat(3 - rowItems.size) {
                            Spacer(Modifier.weight(1f))
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                }

                Spacer(Modifier.height(12.dp))
                SectionTitle(
                    text = "Recent reports",
                    trailing = {
                        TextButton(onClick = onOpenReports) { Text("View all") }
                    }
                )
                Spacer(Modifier.height(4.dp))

                when {
                    !state.reportsLoaded || (state.refreshing && state.recentReports.isEmpty()) -> {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 20.dp)
                        ) {
                            androidx.compose.material3.CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 3.dp)
                        }
                    }
                    state.reportsError != null && state.recentReports.isEmpty() -> {
                        ErrorState(message = state.reportsError ?: "", onRetry = viewModel::load)
                    }
                    state.recentReports.isEmpty() -> {
                        EmptyState(
                            icon = Icons.Default.Description,
                            title = "No reports yet",
                            message = "Spotted overflowing bins or illegal dumping? Let your municipality know.",
                            actionLabel = "New report",
                            onAction = onNewReport
                        )
                    }
                    else -> {
                        state.recentReports.forEach { report ->
                            RecentReportCard(report = report, onClick = { onOpenReport(report.id) })
                            Spacer(Modifier.height(10.dp))
                        }
                    }
                }

                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Figures reflect your declared reports and participation only — they are not measured quantities of recycled waste.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp)
                )
            }
        }
    }
}

@Composable
private fun StatsGrid(stats: CitizenStats) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatCard(
                icon = Icons.Default.Description,
                value = stats.reportsSubmitted,
                label = "Reports submitted",
                container = MaterialTheme.colorScheme.primaryContainer,
                content = MaterialTheme.colorScheme.onPrimaryContainer,
                modifier = Modifier.weight(1f)
            )
            StatCard(
                icon = Icons.Default.Schedule,
                value = stats.validatedReports,
                label = "Validated",
                container = MaterialTheme.colorScheme.secondaryContainer,
                content = MaterialTheme.colorScheme.onSecondaryContainer,
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatCard(
                icon = Icons.Default.Place,
                value = stats.reportsResolved,
                label = "Resolved",
                container = MaterialTheme.colorScheme.tertiaryContainer,
                content = MaterialTheme.colorScheme.onTertiaryContainer,
                modifier = Modifier.weight(1f)
            )
            StatCard(
                icon = Icons.Default.Campaign,
                value = stats.campaignsJoined,
                label = "Campaigns joined",
                container = MaterialTheme.colorScheme.surfaceVariant,
                content = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun StatCard(
    icon: ImageVector,
    value: Int,
    label: String,
    container: Color,
    content: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        color = container,
        contentColor = content,
        shape = RoundedCornerShape(18.dp),
        modifier = modifier
    ) {
        Column(Modifier.padding(14.dp)) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(22.dp))
            Spacer(Modifier.height(8.dp))
            Text(value.toString(), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(2.dp))
            Text(label, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun QuickActionTile(action: QuickAction, modifier: Modifier = Modifier) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(16.dp),
        tonalElevation = 1.dp,
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = action.onClick)
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier
                .fillMaxWidth()
                .height(96.dp)
                .padding(horizontal = 6.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primaryContainer)
                ) {
                    Icon(action.icon, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.size(22.dp))
                }
                if (action.badgeCount > 0) {
                    Badge(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError,
                        modifier = Modifier.align(Alignment.TopEnd)
                    ) {
                        Text(if (action.badgeCount > 99) "99+" else action.badgeCount.toString())
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Text(
                text = action.label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun RecentReportCard(report: Report, onClick: () -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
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
            RemoteImage(
                url = report.imageList.firstOrNull()?.url,
                contentDescription = "Report #${report.id} photo",
                modifier = Modifier
                    .size(62.dp)
                    .clip(RoundedCornerShape(12.dp))
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "#${report.id} · ${report.category?.name ?: "Uncategorized"}",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(6.dp))
                    StatusBadge(report.status)
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = Formatters.snippet(report.description, 80).ifBlank { "No description provided." },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = Formatters.formatTimestamp(report.createdAt),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
