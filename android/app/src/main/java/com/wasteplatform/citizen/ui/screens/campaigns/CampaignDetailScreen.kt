@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.campaigns

import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Campaign
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.MessageBanner
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.ui.components.TagBadge
import com.wasteplatform.citizen.ui.components.statusColors
import com.wasteplatform.citizen.util.Formatters

/** Screen 11 (detail) — full campaign description and join action. */
@Composable
fun CampaignDetailScreen(
    viewModel: CampaignDetailViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val campaign = state.campaign

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Campaign details") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh campaign")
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
            if (state.refreshing && campaign != null) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }
            when {
                state.loading && campaign == null -> LoadingState(
                    message = "Loading campaign…",
                    modifier = Modifier.fillMaxSize()
                )
                campaign == null -> ErrorState(
                    message = state.loadError ?: "Campaign not found.",
                    onRetry = viewModel::load,
                    modifier = Modifier.fillMaxSize()
                )
                else -> CampaignDetailContent(
                    campaign = campaign,
                    joining = state.joining,
                    joinError = state.joinError,
                    joinMessage = state.joinMessage,
                    refreshError = state.loadError,
                    onJoin = viewModel::join,
                    onDismissFeedback = viewModel::clearJoinFeedback
                )
            }
        }
    }
}

@Composable
private fun CampaignDetailContent(
    campaign: Campaign,
    joining: Boolean,
    joinError: String?,
    joinMessage: String?,
    refreshError: String?,
    onJoin: () -> Unit,
    onDismissFeedback: () -> Unit
) {
    val activeToday = Formatters.isDateWithinRange(campaign.startDate, campaign.endDate)
    val (phaseLabel, phaseColors) = campaignPhase(campaign.startDate, campaign.endDate)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(top = 6.dp, bottom = 32.dp)
    ) {
        if (refreshError != null && !joinError.isNullOrBlank() && refreshError != joinError) {
            Text(
                text = refreshError,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error
            )
            Spacer(Modifier.height(8.dp))
        }

        if (!campaign.imageUrl.isNullOrBlank()) {
            RemoteImage(
                url = campaign.imageUrl,
                contentDescription = "${campaign.title ?: "Campaign"} image",
                modifier = Modifier
                    .fillMaxWidth()
                    .height(220.dp)
                    .clip(RoundedCornerShape(18.dp))
            )
            Spacer(Modifier.height(16.dp))
        }

        Row(verticalAlignment = Alignment.Top) {
            Text(
                text = campaign.title ?: "Campaign #${campaign.id}",
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier.weight(1f)
            )
            if (campaign.joined) {
                Spacer(Modifier.width(8.dp))
                TagBadge(text = "Joined", colors = statusColors("RESOLVED"))
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            TagBadge(text = phaseLabel, colors = phaseColors)
            Spacer(Modifier.width(8.dp))
            Text(
                text = "${Formatters.formatDateShort(campaign.startDate)} – ${Formatters.formatDateShort(campaign.endDate)}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        Spacer(Modifier.height(14.dp))
        Surface(
            color = MaterialTheme.colorScheme.surface,
            shape = RoundedCornerShape(16.dp),
            tonalElevation = 1.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(14.dp)
            ) {
                Icon(
                    Icons.Default.Groups,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(22.dp)
                )
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        text = "${campaign.participantsCount} participant${if (campaign.participantsCount == 1) "" else "s"}",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = if (campaign.joined) "You are part of this campaign." else "Join to count yourself in.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Icon(
                    Icons.Default.CalendarMonth,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        Spacer(Modifier.height(20.dp))
        SectionTitle("About this campaign")
        Spacer(Modifier.height(8.dp))
        Text(
            text = campaign.description?.takeIf { it.isNotBlank() } ?: "No description provided for this campaign.",
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurface
        )

        Spacer(Modifier.height(22.dp))

        if (joinError != null) {
            MessageBanner(message = joinError, isError = true, onDismiss = onDismissFeedback)
            Spacer(Modifier.height(10.dp))
        }
        if (joinMessage != null) {
            MessageBanner(message = joinMessage, isError = false, onDismiss = onDismissFeedback)
            Spacer(Modifier.height(10.dp))
        }

        when {
            campaign.joined -> {
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(14.dp)
                    ) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(22.dp))
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("You're participating", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text(
                                "The organisers will share practical details before the activity. Watch your notifications.",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
            else -> {
                Button(
                    onClick = onJoin,
                    enabled = activeToday && !joining,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                ) {
                    if (joining) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(Modifier.width(10.dp))
                        Text("Joining…")
                    } else {
                        Text(
                            text = if (activeToday) "Join campaign" else "Campaign is not active today",
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
                if (!activeToday) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Joining is open only from ${Formatters.formatDateShort(campaign.startDate)} to ${Formatters.formatDateShort(campaign.endDate)}. Come back during the campaign period to take part.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        Spacer(Modifier.height(18.dp))
        Text(
            text = "Joining registers your participation in an awareness or clean-up activity. Participant counts reflect declared registrations and are not measured environmental results.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}
