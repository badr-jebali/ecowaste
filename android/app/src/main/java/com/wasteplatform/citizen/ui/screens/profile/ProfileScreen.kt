@file:OptIn(ExperimentalMaterial3Api::class)

package com.wasteplatform.citizen.ui.screens.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.wasteplatform.citizen.ui.components.EcoCard
import com.wasteplatform.citizen.ui.components.InitialsAvatar
import com.wasteplatform.citizen.ui.components.LabelValueRow
import com.wasteplatform.citizen.ui.components.MessageBanner
import com.wasteplatform.citizen.ui.components.SectionTitle
import com.wasteplatform.citizen.ui.components.TagBadge
import com.wasteplatform.citizen.ui.components.statusColors
import com.wasteplatform.citizen.ui.screens.auth.AuthViewModel
import com.wasteplatform.citizen.util.AppConfig
import com.wasteplatform.citizen.util.Formatters

/** Screen 14 — user profile: editable name/phone, app info and logout confirmation. */
@Composable
fun ProfileScreen(
    authViewModel: AuthViewModel
) {
    val state by authViewModel.state.collectAsStateWithLifecycle()
    val user = state.user

    var firstName by rememberSaveable(user?.id) { mutableStateOf(user?.firstName ?: "") }
    var lastName by rememberSaveable(user?.id) { mutableStateOf(user?.lastName ?: "") }
    var phone by rememberSaveable(user?.id) { mutableStateOf(user?.phone ?: "") }
    var showLogoutDialog by rememberSaveable { mutableStateOf(false) }

    val errors = state.fieldErrors

    Scaffold(
        topBar = {
            TopAppBar(title = { Text("My profile") })
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(top = 10.dp, bottom = 32.dp)
        ) {
            // ---- Header
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxWidth()
            ) {
                InitialsAvatar(
                    firstName = user?.firstName,
                    lastName = user?.lastName,
                    size = 84.dp
                )
                Spacer(Modifier.height(12.dp))
                Text(
                    text = user?.fullName ?: "Citizen",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = user?.email ?: "—",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(8.dp))
                TagBadge(
                    text = when (user?.role?.uppercase()) {
                        "CITIZEN" -> "Citizen account"
                        "ADMIN" -> "Administrator"
                        "OPERATOR" -> "Field operator"
                        else -> user?.role?.lowercase()?.replaceFirstChar { it.uppercase() } ?: "Citizen account"
                    },
                    colors = statusColors("VALIDATED")
                )
            }

            Spacer(Modifier.height(22.dp))
            SectionTitle("Personal information")
            Spacer(Modifier.height(8.dp))

            if (state.profileError != null) {
                MessageBanner(
                    message = state.profileError ?: "",
                    isError = true,
                    onDismiss = authViewModel::clearProfileFeedback
                )
                Spacer(Modifier.height(10.dp))
            }
            if (state.profileSuccess != null) {
                MessageBanner(
                    message = state.profileSuccess ?: "",
                    isError = false,
                    onDismiss = authViewModel::clearProfileFeedback
                )
                Spacer(Modifier.height(10.dp))
            }

            OutlinedTextField(
                value = firstName,
                onValueChange = {
                    firstName = it
                    authViewModel.clearFieldError("firstName")
                    if (state.profileError != null || state.profileSuccess != null) authViewModel.clearProfileFeedback()
                },
                label = { Text("First name") },
                singleLine = true,
                isError = errors["firstName"] != null,
                supportingText = errors["firstName"]?.let { { Text(it) } },
                enabled = !state.profileSaving,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = lastName,
                onValueChange = {
                    lastName = it
                    authViewModel.clearFieldError("lastName")
                    if (state.profileError != null || state.profileSuccess != null) authViewModel.clearProfileFeedback()
                },
                label = { Text("Last name") },
                singleLine = true,
                isError = errors["lastName"] != null,
                supportingText = errors["lastName"]?.let { { Text(it) } },
                enabled = !state.profileSaving,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = phone,
                onValueChange = {
                    phone = it
                    authViewModel.clearFieldError("phone")
                    if (state.profileError != null || state.profileSuccess != null) authViewModel.clearProfileFeedback()
                },
                label = { Text("Phone (optional)") },
                placeholder = { Text("+216 20 000 000") },
                singleLine = true,
                isError = errors["phone"] != null,
                supportingText = errors["phone"]?.let { { Text(it) } },
                enabled = !state.profileSaving,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(14.dp))
            Button(
                onClick = { authViewModel.updateProfile(firstName, lastName, phone) },
                enabled = !state.profileSaving,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
            ) {
                if (state.profileSaving) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(20.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Saving…")
                } else {
                    Text("Save changes", fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(Modifier.height(22.dp))
            SectionTitle("Account")
            Spacer(Modifier.height(8.dp))
            EcoCard {
                LabelValueRow("Email", user?.email ?: "—")
                LabelValueRow("Phone", user?.phone?.takeIf { it.isNotBlank() } ?: "Not provided")
                LabelValueRow("Role", "Citizen")
                LabelValueRow("Citizen ID", "#${user?.id ?: 0}")
                LabelValueRow("Member since", Formatters.formatTimestamp(user?.createdAt))
            }

            Spacer(Modifier.height(22.dp))
            SectionTitle("About this app")
            Spacer(Modifier.height(8.dp))
            EcoCard {
                LabelValueRow("App", "EcoWaste Citizen 1.0.0")
                LabelValueRow("API base URL", AppConfig.apiBaseUrl)
                LabelValueRow("Maps", "OpenStreetMap via osmdroid (no Google services)")
                LabelValueRow("Privacy", "Session token stored in encrypted device storage")
            }

            Spacer(Modifier.height(24.dp))
            OutlinedButton(
                onClick = { showLogoutDialog = true },
                enabled = !state.submitting,
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
            ) {
                if (state.submitting) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Signing out…")
                } else {
                    Icon(Icons.Default.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Log out", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }

    if (showLogoutDialog) {
        AlertDialog(
            onDismissRequest = { showLogoutDialog = false },
            title = { Text("Log out?") },
            text = {
                Text("You will need to sign in again to submit reports, follow their progress and receive notifications.")
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showLogoutDialog = false
                        authViewModel.logout()
                    }
                ) {
                    Text("Log out", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showLogoutDialog = false }) { Text("Cancel") }
            }
        )
    }
}
