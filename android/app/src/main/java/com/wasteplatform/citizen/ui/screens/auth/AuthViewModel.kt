package com.wasteplatform.citizen.ui.screens.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.wasteplatform.citizen.data.remote.User
import com.wasteplatform.citizen.data.repository.Resource
import com.wasteplatform.citizen.di.AppContainer
import com.wasteplatform.citizen.util.Validators
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val user: User? = null,
    val bootstrapping: Boolean = false,
    val submitting: Boolean = false,
    val error: String? = null,
    val fieldErrors: Map<String, String> = emptyMap(),
    val infoMessage: String? = null,
    val profileSaving: Boolean = false,
    val profileError: String? = null,
    val profileSuccess: String? = null
)

/**
 * Owns the authenticated session: splash bootstrap, login, register, profile update, logout and
 * global 401 (session expired) handling.
 */
class AuthViewModel(private val container: AppContainer) : ViewModel() {

    private val authRepository = container.authRepository
    private val sessionStore = container.sessionStore

    private val _state = MutableStateFlow(AuthUiState(user = sessionStore.user))
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    init {
        // Any authenticated request that answers HTTP 401 triggers this event (AuthInterceptor).
        viewModelScope.launch {
            container.sessionEvents.expired.collect { message ->
                authRepository.clearLocalSession()
                _state.update {
                    AuthUiState(
                        user = null,
                        infoMessage = message,
                        profileSuccess = null,
                        profileError = null
                    )
                }
            }
        }
    }

    /**
     * Splash step: validates the stored token with GET /auth/me.
     * Returns true when the user should land on Home.
     */
    suspend fun bootstrap(): Boolean {
        if (!sessionStore.hasToken) {
            _state.update { it.copy(user = null, bootstrapping = false) }
            return false
        }
        _state.update { it.copy(bootstrapping = true) }
        val result = authRepository.refreshMe()
        return when (result) {
            is Resource.Success -> {
                _state.update { it.copy(user = result.data, bootstrapping = false) }
                true
            }
            is Resource.Error -> {
                if (result.code == 401) {
                    // Token rejected: drop the session and ask the user to sign in again.
                    authRepository.clearLocalSession()
                    _state.update {
                        AuthUiState(user = null, infoMessage = "Your session has expired. Please sign in again.")
                    }
                    false
                } else {
                    // Backend unreachable / server error: keep the cached user so the UI can open
                    // and show friendly network errors on individual screens.
                    val cached = sessionStore.user
                    _state.update { it.copy(user = cached, bootstrapping = false) }
                    cached != null
                }
            }
            Resource.Loading -> {
                _state.update { it.copy(bootstrapping = false) }
                false
            }
        }
    }

    fun login(email: String, password: String) {
        if (_state.value.submitting) return
        val emailError = Validators.validateEmail(email)
        val passwordError = Validators.validateLoginPassword(password)
        if (emailError != null || passwordError != null) {
            _state.update {
                it.copy(
                    error = null,
                    fieldErrors = buildMap {
                        emailError?.let { msg -> put("email", msg) }
                        passwordError?.let { msg -> put("password", msg) }
                    }
                )
            }
            return
        }
        _state.update {
            it.copy(submitting = true, error = null, fieldErrors = emptyMap(), infoMessage = null)
        }
        viewModelScope.launch {
            when (val result = authRepository.login(email, password)) {
                is Resource.Success -> _state.update {
                    it.copy(submitting = false, user = result.data, error = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(submitting = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun register(
        firstName: String,
        lastName: String,
        email: String,
        phone: String,
        password: String,
        confirmPassword: String
    ) {
        if (_state.value.submitting) return
        val errors = buildMap {
            Validators.validateName("First name", firstName)?.let { put("firstName", it) }
            Validators.validateName("Last name", lastName)?.let { put("lastName", it) }
            Validators.validateEmail(email)?.let { put("email", it) }
            Validators.validatePhone(phone)?.let { put("phone", it) }
            when {
                password.isEmpty() -> put("password", "Password is required")
                else -> Validators.validatePassword(password)?.let { put("password", it) }
            }
            when {
                confirmPassword.isEmpty() -> put("confirmPassword", "Please confirm your password")
                confirmPassword != password -> put("confirmPassword", "Passwords do not match")
            }
        }
        if (errors.isNotEmpty()) {
            _state.update { it.copy(error = null, fieldErrors = errors) }
            return
        }
        _state.update {
            it.copy(submitting = true, error = null, fieldErrors = emptyMap(), infoMessage = null)
        }
        viewModelScope.launch {
            when (val result = authRepository.register(firstName, lastName, email, password, phone)) {
                is Resource.Success -> _state.update {
                    it.copy(submitting = false, user = result.data, error = null)
                }
                is Resource.Error -> _state.update {
                    it.copy(submitting = false, error = result.message)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun updateProfile(firstName: String, lastName: String, phone: String) {
        if (_state.value.profileSaving) return
        val errors = buildMap {
            Validators.validateName("First name", firstName)?.let { put("firstName", it) }
            Validators.validateName("Last name", lastName)?.let { put("lastName", it) }
            Validators.validatePhone(phone)?.let { put("phone", it) }
        }
        if (errors.isNotEmpty()) {
            _state.update {
                it.copy(profileError = errors.values.first(), profileSuccess = null, fieldErrors = it.fieldErrors + errors)
            }
            return
        }
        _state.update {
            it.copy(
                profileSaving = true,
                profileError = null,
                profileSuccess = null,
                fieldErrors = it.fieldErrors - "firstName" - "lastName" - "phone"
            )
        }
        viewModelScope.launch {
            val result = authRepository.updateProfile(
                firstName = firstName.trim(),
                lastName = lastName.trim(),
                phone = phone.trim()
            )
            when (result) {
                is Resource.Success -> _state.update {
                    it.copy(
                        profileSaving = false,
                        user = result.data,
                        profileError = null,
                        profileSuccess = "Profile updated successfully.",
                        fieldErrors = emptyMap()
                    )
                }
                is Resource.Error -> _state.update {
                    it.copy(profileSaving = false, profileError = result.message, profileSuccess = null)
                }
                Resource.Loading -> Unit
            }
        }
    }

    fun logout() {
        if (_state.value.submitting) return
        _state.update { it.copy(submitting = true, error = null, profileError = null, profileSuccess = null) }
        viewModelScope.launch {
            authRepository.logout()
            _state.value = AuthUiState(user = null)
        }
    }

    fun clearFormErrors() {
        _state.update { it.copy(error = null, fieldErrors = emptyMap()) }
    }

    fun dismissInfoMessage() {
        _state.update { it.copy(infoMessage = null) }
    }

    fun clearProfileFeedback() {
        _state.update { it.copy(profileError = null, profileSuccess = null) }
    }

    fun clearFieldError(key: String) {
        _state.update { if (it.fieldErrors.containsKey(key)) it.copy(fieldErrors = it.fieldErrors - key) else it }
    }
}
