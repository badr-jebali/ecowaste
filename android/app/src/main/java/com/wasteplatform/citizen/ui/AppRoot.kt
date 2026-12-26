package com.wasteplatform.citizen.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.wasteplatform.citizen.EcoWasteApp
import com.wasteplatform.citizen.di.AppContainer
import com.wasteplatform.citizen.ui.navigation.AppNavigator
import com.wasteplatform.citizen.ui.navigation.Screen
import com.wasteplatform.citizen.ui.screens.auth.AuthViewModel
import com.wasteplatform.citizen.ui.screens.auth.LoginScreen
import com.wasteplatform.citizen.ui.screens.auth.RegisterScreen
import com.wasteplatform.citizen.ui.screens.campaigns.CampaignDetailScreen
import com.wasteplatform.citizen.ui.screens.campaigns.CampaignDetailViewModel
import com.wasteplatform.citizen.ui.screens.campaigns.CampaignsScreen
import com.wasteplatform.citizen.ui.screens.campaigns.CampaignsViewModel
import com.wasteplatform.citizen.ui.screens.categories.CategoriesScreen
import com.wasteplatform.citizen.ui.screens.categories.CategoriesViewModel
import com.wasteplatform.citizen.ui.screens.contributions.ContributionsScreen
import com.wasteplatform.citizen.ui.screens.contributions.ContributionsViewModel
import com.wasteplatform.citizen.ui.screens.home.HomeScreen
import com.wasteplatform.citizen.ui.screens.home.HomeViewModel
import com.wasteplatform.citizen.ui.screens.map.MapScreen
import com.wasteplatform.citizen.ui.screens.map.MapViewModel
import com.wasteplatform.citizen.ui.screens.notifications.NotificationsScreen
import com.wasteplatform.citizen.ui.screens.notifications.NotificationsViewModel
import com.wasteplatform.citizen.ui.screens.profile.ProfileScreen
import com.wasteplatform.citizen.ui.screens.reports.CreateReportScreen
import com.wasteplatform.citizen.ui.screens.reports.CreateReportViewModel
import com.wasteplatform.citizen.ui.screens.reports.MyReportsScreen
import com.wasteplatform.citizen.ui.screens.reports.MyReportsViewModel
import com.wasteplatform.citizen.ui.screens.reports.ReportDetailScreen
import com.wasteplatform.citizen.ui.screens.reports.ReportDetailViewModel
import com.wasteplatform.citizen.ui.screens.schedules.SchedulesScreen
import com.wasteplatform.citizen.ui.screens.schedules.SchedulesViewModel
import com.wasteplatform.citizen.ui.screens.splash.SplashScreen

/**
 * Builds a ViewModel through the manual [AppContainer] and scopes it to a navigation-entry key,
 * so every visit to a screen gets fresh state while configuration changes keep the ViewModel.
 */
@Composable
inline fun <reified VM : ViewModel> containerViewModel(
    key: String,
    crossinline create: (AppContainer) -> VM
): VM {
    val app = LocalContext.current.applicationContext as EcoWasteApp
    val container = app.container
    val factory = remember(key) {
        object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T = create(container) as T
        }
    }
    return viewModel(key = key, factory = factory)
}

private data class TabSpec(val screen: Screen, val label: String, val icon: ImageVector)

private val TABS = listOf(
    TabSpec(Screen.Home, "Home", Icons.Default.Home),
    TabSpec(Screen.Map, "Map", Icons.Default.Place),
    TabSpec(Screen.Reports, "Reports", Icons.Default.Description),
    TabSpec(Screen.Campaigns, "Campaigns", Icons.Default.Campaign),
    TabSpec(Screen.Profile, "Profile", Icons.Default.Person)
)

/** Root composable: owns the back stack, bottom navigation and auth-driven redirects. */
@Composable
fun AppRoot() {
    val authViewModel: AuthViewModel = containerViewModel(key = "auth") { AuthViewModel(it) }
    val authState by authViewModel.state.collectAsStateWithLifecycle()
    val navigator = remember { AppNavigator().apply { start(Screen.Splash) } }

    // Global back handling: pop nested screens, otherwise let the system close the app.
    BackHandler(enabled = navigator.canGoBack) { navigator.pop() }

    // Reacts to login / register / logout / 401 session expiry.
    LaunchedEffect(authState.user?.id) {
        val top = navigator.backStack.lastOrNull()?.screen ?: return@LaunchedEffect
        if (top is Screen.Splash) return@LaunchedEffect
        if (authState.user != null) {
            if (top is Screen.Login || top is Screen.Register) {
                navigator.resetTo(Screen.Home)
            }
        } else {
            if (top !is Screen.Login && top !is Screen.Register) {
                navigator.resetTo(Screen.Login)
            }
        }
    }

    val currentEntry = navigator.backStack.lastOrNull()
    val currentScreen = currentEntry?.screen
    val showBottomBar = currentScreen != null && currentScreen in AppNavigator.MAIN_TABS

    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (showBottomBar) {
                NavigationBar {
                    TABS.forEach { tab ->
                        NavigationBarItem(
                            selected = currentScreen == tab.screen,
                            onClick = {
                                if (currentScreen != tab.screen) {
                                    navigator.switchTab(tab.screen)
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) }
                        )
                    }
                }
            }
        }
    ) { outerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(outerPadding)
        ) {
            if (currentEntry == null) return@Box
            val entry = currentEntry
            val key = "vm_${entry.id}"

            when (val screen = entry.screen) {
                Screen.Splash -> SplashScreen(
                    authViewModel = authViewModel,
                    onFinished = { loggedIn ->
                        navigator.resetTo(if (loggedIn) Screen.Home else Screen.Login)
                    }
                )

                Screen.Login -> LoginScreen(
                    authViewModel = authViewModel,
                    onNavigateRegister = {
                        authViewModel.clearFormErrors()
                        navigator.push(Screen.Register)
                    }
                )

                Screen.Register -> RegisterScreen(
                    authViewModel = authViewModel,
                    onBackToLogin = {
                        authViewModel.clearFormErrors()
                        navigator.pop()
                    }
                )

                Screen.Home -> HomeScreen(
                    user = authState.user,
                    viewModel = containerViewModel(key) { HomeViewModel(it) },
                    onNewReport = { navigator.push(Screen.CreateReport) },
                    onOpenMap = { navigator.switchTab(Screen.Map) },
                    onOpenSchedules = { navigator.push(Screen.Schedules) },
                    onOpenCategories = { navigator.push(Screen.Categories) },
                    onOpenCampaigns = { navigator.switchTab(Screen.Campaigns) },
                    onOpenContributions = { navigator.push(Screen.Contributions) },
                    onOpenNotifications = { navigator.push(Screen.Notifications) },
                    onOpenReports = { navigator.switchTab(Screen.Reports) },
                    onOpenReport = { id -> navigator.push(Screen.ReportDetail(id)) }
                )

                Screen.Map -> MapScreen(
                    viewModel = containerViewModel(key) { MapViewModel(it) }
                )

                Screen.Reports -> MyReportsScreen(
                    viewModel = containerViewModel(key) { MyReportsViewModel(it) },
                    onNewReport = { navigator.push(Screen.CreateReport) },
                    onOpenReport = { id -> navigator.push(Screen.ReportDetail(id)) }
                )

                Screen.Campaigns -> CampaignsScreen(
                    viewModel = containerViewModel(key) { CampaignsViewModel(it) },
                    onOpenCampaign = { id -> navigator.push(Screen.CampaignDetail(id)) }
                )

                Screen.Profile -> ProfileScreen(authViewModel = authViewModel)

                Screen.CreateReport -> CreateReportScreen(
                    viewModel = containerViewModel(key) { CreateReportViewModel(it) },
                    onBack = { navigator.pop() },
                    onOpenReports = { navigator.switchTab(Screen.Reports) },
                    onOpenReport = { id ->
                        navigator.resetTo(Screen.Reports)
                        navigator.push(Screen.ReportDetail(id))
                    }
                )

                is Screen.ReportDetail -> ReportDetailScreen(
                    viewModel = containerViewModel(key) { ReportDetailViewModel(it, screen.id) },
                    onBack = { navigator.pop() }
                )

                Screen.Schedules -> SchedulesScreen(
                    viewModel = containerViewModel(key) { SchedulesViewModel(it) },
                    onBack = { navigator.pop() }
                )

                Screen.Categories -> CategoriesScreen(
                    viewModel = containerViewModel(key) { CategoriesViewModel(it) },
                    onBack = { navigator.pop() }
                )

                Screen.Contributions -> ContributionsScreen(
                    viewModel = containerViewModel(key) { ContributionsViewModel(it) },
                    onBack = { navigator.pop() }
                )

                Screen.Notifications -> NotificationsScreen(
                    viewModel = containerViewModel(key) { NotificationsViewModel(it) },
                    onBack = { navigator.pop() }
                )

                is Screen.CampaignDetail -> CampaignDetailScreen(
                    viewModel = containerViewModel(key) { CampaignDetailViewModel(it, screen.id) },
                    onBack = { navigator.pop() }
                )
            }
        }
    }
}
