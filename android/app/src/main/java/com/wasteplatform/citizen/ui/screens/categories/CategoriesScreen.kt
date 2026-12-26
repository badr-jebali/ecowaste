@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.categories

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
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.data.remote.Category
import com.wasteplatform.citizen.ui.components.EcoCard
import com.wasteplatform.citizen.ui.components.EmptyState
import com.wasteplatform.citizen.ui.components.ErrorState
import com.wasteplatform.citizen.ui.components.LoadingState
import com.wasteplatform.citizen.ui.components.RemoteImage
import com.wasteplatform.citizen.util.Formatters

/** Screen 10 — sorting instructions per waste category (accordion) with search. */
@Composable
fun CategoriesScreen(
    viewModel: CategoriesViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val categories = state.filteredCategories

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Sorting guide") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = viewModel::load, enabled = !state.refreshing) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh categories")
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
            OutlinedTextField(
                value = state.query,
                onValueChange = viewModel::onQueryChange,
                placeholder = { Text("Search categories or instructions…") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                trailingIcon = {
                    if (state.query.isNotEmpty()) {
                        IconButton(onClick = { viewModel.onQueryChange("") }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear search")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            )
            if (state.refreshing) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            when {
                state.loading && state.categories.isEmpty() -> LoadingState(message = "Loading sorting guide…")
                state.error != null && state.categories.isEmpty() -> ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                categories.isEmpty() -> EmptyState(
                    icon = Icons.Default.MenuBook,
                    title = if (state.query.isBlank()) "No sorting guide yet" else "No matching category",
                    message = if (state.query.isBlank()) {
                        "The municipality has not published any active waste category yet."
                    } else {
                        "No category matches \"${state.query.trim()}\". Try a different word such as plastic, glass or organic."
                    },
                    actionLabel = if (state.query.isNotBlank()) "Clear search" else "Refresh",
                    onAction = if (state.query.isNotBlank()) ({ viewModel.onQueryChange("") }) else viewModel::load
                )
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    if (state.error != null) {
                        item(key = "categories-error") {
                            ErrorState(message = state.error ?: "", onRetry = viewModel::load)
                        }
                    }
                    items(categories, key = { it.id }) { category ->
                        CategoryAccordion(
                            category = category,
                            expanded = state.expandedId == category.id,
                            onToggle = { viewModel.toggleExpanded(category.id) }
                        )
                    }
                    item(key = "guide-footer") {
                        Text(
                            text = "Sorting instructions are provided by your municipality. When in doubt, rinse containers and keep materials separated as described above.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 10.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CategoryAccordion(category: Category, expanded: Boolean, onToggle: () -> Unit) {
    EcoCard(onClick = onToggle) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (!category.imageUrl.isNullOrBlank()) {
                RemoteImage(
                    url = category.imageUrl,
                    contentDescription = "${category.name ?: "Waste category"} sorting illustration",
                    modifier = Modifier
                        .size(58.dp)
                        .clip(RoundedCornerShape(14.dp))
                )
                Spacer(Modifier.width(12.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(
                    text = category.name ?: "Category #${category.id}",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (!category.description.isNullOrBlank()) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = Formatters.snippet(category.description, if (expanded) 220 else 90),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = if (expanded) 6 else 2,
                        overflow = TextOverflow.Ellipsis
                    )
                } else if (!expanded) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = "Tap to view sorting instructions",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Spacer(Modifier.width(6.dp))
            Icon(
                imageVector = if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                contentDescription = if (expanded) "Collapse ${category.name}" else "Expand ${category.name}",
                tint = MaterialTheme.colorScheme.primary
            )
        }

        if (expanded) {
            Spacer(Modifier.height(14.dp))
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(12.dp)) {
                    Text(
                        text = "How to sort ${category.name ?: "this waste"}",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = category.sortingInstructions?.takeIf { it.isNotBlank() }
                            ?: "No specific sorting instructions have been provided for this category yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
            }
            if (!category.description.isNullOrBlank() && (category.description?.length ?: 0) > 220) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "About this category",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(3.dp))
                Text(
                    text = category.description ?: "",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
