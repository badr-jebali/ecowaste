package com.wasteplatform.citizen.ui.navigation

import androidx.compose.runtime.mutableStateListOf

/** All destinations of the app (manual navigation — no navigation-compose dependency). */
sealed class Screen {
    data object Splash : Screen()
    data object Login : Screen()
    data object Register : Screen()
    data object Home : Screen()
    data object Map : Screen()
    data object Reports : Screen()
    data object Campaigns : Screen()
    data object Profile : Screen()
    data object CreateReport : Screen()
    data class ReportDetail(val id: Int) : Screen()
    data object Schedules : Screen()
    data object Categories : Screen()
    data class CampaignDetail(val id: Int) : Screen()
    data object Contributions : Screen()
    data object Notifications : Screen()
}

/** A back-stack entry with a unique id, used as ViewModel key so every visit gets fresh state. */
data class NavEntry(val id: Long, val screen: Screen)

class AppNavigator {
    private var nextId = 1L
    val backStack = mutableStateListOf<NavEntry>()

    val current: NavEntry? get() = backStack.lastOrNull()
    val canGoBack: Boolean get() = backStack.size > 1

    fun start(screen: Screen) {
        backStack.clear()
        backStack.add(NavEntry(nextId++, screen))
    }

    fun push(screen: Screen) {
        backStack.add(NavEntry(nextId++, screen))
    }

    fun pop(): Boolean {
        if (backStack.size > 1) {
            backStack.removeAt(backStack.lastIndex)
            return true
        }
        return false
    }

    /** Replaces the whole stack (used for tab switches, logout, login success). */
    fun resetTo(screen: Screen) = start(screen)

    /** Switches the root tab, keeping the stack single-level. */
    fun switchTab(screen: Screen) = start(screen)

    companion object {
        val MAIN_TABS: Set<Screen> = setOf(Screen.Home, Screen.Map, Screen.Reports, Screen.Campaigns, Screen.Profile)
    }
}
