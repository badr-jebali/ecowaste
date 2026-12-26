@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.campaigns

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Campaign
import com.wasteplatform.citizen.ui.components.BadgeColors
import com.wasteplatform.citizen.ui.components.EcoCard
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.ui.components.TagBadge
import com.wasteplatform.citizen.ui.components.statusColors
import com.wasteplatform.citizen.util.Formatters
import java.time.LocalDate

/** Shared helper: human label + badge colours for a campaign's date window. */
fun campaignPhase(startDate: String?, endDate: String?): Pair<String, BadgeColors> {
    val today = LocalDate.now()
    val start = runCatching { LocalDate.parse(startDate?.trim()) }.getOrNull()
    val end = runCatching { LocalDate.parse(endDate?.trim()) }.getOrNull()
    return when {
        start == null || end == null -> "Dates to be announced" to statusColors("DRAFT")
        today.isBefore(start) -> "Upcoming" to statusColors("SCHEDULED")
        today.isAfter(end) -> "Ended" to statusColors("DRAFT")
        else -> "Active now" to statusColors("RESOLVED")
    }
}

/** Screen 11 (list) — published awareness campaigns. */
@Composable
fun CampaignsScreen(
    viewModel: CampaignsViewModel,
    onOpenCampaign: (Int) -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) { viewModel.load() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Awareness campaigns", style = MaterialTheme.typography.titleLarge)
                        Text(
                            "Clean-ups and prevention actions near you",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh campaigns")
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
            when {
                state.loading && state.campaigns.isEmpty() -> LoadingState(message = "Loading awareness campaigns…")
                state.error != null && state.campaigns.isEmpty() -> ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                state.campaigns.isEmpty() -> EmptyState(
                    icon = Icons.Default.Campaign,
                    title = "No campaigns right now",
                    message = "Awareness and clean-up campaigns published by your municipality will appear here. Check back soon!",
                    actionLabel = "Refresh",
                    onAction = viewModel::load
                )
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    if (state.error != null) {
                        item(key = "campaigns-error") {
                            ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                        }
                    }
                    items(state.campaigns, key = { it.id }) { campaign ->
                        CampaignCard(campaign = campaign, onClick = { onOpenCampaign(campaign.id) })
                    }
                }
            }
        }
    }
}

@Composable
private fun CampaignCard(campaign: Campaign, onClick: () -> Unit) {
    val (phaseLabel, phaseColors) = campaignPhase(campaign.startDate, campaign.endDate)
    EcoCard(onClick = onClick, contentPadding = 0.dp) {
        if (!campaign.imageUrl.isNullOrBlank()) {
            RemoteImage(
                url = campaign.imageUrl,
                contentDescription = "${campaign.title ?: "Campaign"} image",
                modifier = Modifier
                    .fillMaxWidth()
                    .height(158.dp)
            )
        }
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Text(
                    text = campaign.title ?: "Campaign #${campaign.id}",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
                if (campaign.joined) {
                    Spacer(Modifier.width(8.dp))
                    TagBadge(text = "Joined", colors = statusColors("RESOLVED"))
                }
            }
            Spacer(Modifier.height(6.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.CalendarMonth,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(Modifier.width(5.dp))
                Text(
                    text = "${Formatters.formatDateShort(campaign.startDate)} – ${Formatters.formatDateShort(campaign.endDate)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(Modifier.width(8.dp))
                TagBadge(text = phaseLabel, colors = phaseColors)
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = Formatters.snippet(campaign.description, 150).ifBlank { "Tap to learn more about this campaign." },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.Groups,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(5.dp))
                Text(
                    text = "${campaign.participantsCount} participant${if (campaign.participantsCount == 1) "" else "s"}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = "View details",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}
