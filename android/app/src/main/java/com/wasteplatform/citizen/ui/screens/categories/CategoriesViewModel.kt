package com.wasteplatform.citizen.ui.screens.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.Category
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CategoriesUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val categories: List<Category> = emptyList(),
    val error: String? = null,
    val query: String = "",
    val expandedId: Int? = null
) {
    val filteredCategories: List<Category>
        get() {
            val needle = query.trim()
            if (needle.isEmpty()) return categories
            return categories.filter { category ->
                category.name?.contains(needle, ignoreCase = true) == true ||
                    category.description?.contains(needle, ignoreCase = true) == true ||
                    category.sortingInstructions?.contains(needle, ignoreCase = true) == true
            }
        }
}

/** Screen 10 — sorting instructions: active categories with expandable sorting guidance + search. */
class CategoriesViewModel(private val container: AppContainer) : ViewModel() {

    private val _state = MutableStateFlow(CategoriesUiState())
    val state: StateFlow<CategoriesUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        if (_state.value.refreshing) return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true) }
            when (val result = container.catalogRepository.getCategories()) {
                is Resource.Success -> _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        categories = result.data,
                        error = null,
                        expandedId = it.expandedId?.takeIf { id -> result.data.any { category -> category.id == id } }
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(loading = false, refreshing = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun onQueryChange(query: String) {
        _state.update { it.copy(query = query) }
    }

    fun toggleExpanded(id: Int) {
        _state.update { it.copy(expandedId = if (it.expandedId == id) null else id) }
    }
}
