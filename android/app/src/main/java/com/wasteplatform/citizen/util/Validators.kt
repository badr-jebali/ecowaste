package com.wasteplatform.citizen.util

/** Pure client-side form validation helpers (covered by unit tests). */
object Validators {
    private val EMAIL_REGEX = Regex("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")
    private val PHONE_REGEX = Regex("^\\+?[0-9\\s\\-().]{6,20}$")

    fun validateEmail(email: String): String? {
        val value = email.trim()
        return when {
            value.isEmpty() -> "Email is required"
            !EMAIL_REGEX.matches(value) -> "Enter a valid email address"
            else -> null
        }
    }

    fun validatePassword(password: String, minLength: Int = 8): String? = when {
        password.isEmpty() -> "Password is required"
        password.length < minLength -> "Password must be at least $minLength characters"
        else -> null
    }

    fun validateLoginPassword(password: String): String? = when {
        password.isEmpty() -> "Password is required"
        else -> null
    }

    fun validateName(label: String, value: String): String? {
        val trimmed = value.trim()
        return when {
            trimmed.isEmpty() -> "$label is required"
            trimmed.length < 2 -> "$label must be at least 2 characters"
            trimmed.length > 60 -> "$label must be at most 60 characters"
            else -> null
        }
    }

    /** Phone is optional; when provided it must look like a phone number. */
    fun validatePhone(phone: String): String? {
        val trimmed = phone.trim()
        if (trimmed.isEmpty()) return null
        return if (PHONE_REGEX.matches(trimmed)) null else "Enter a valid phone number (e.g. +216 20 000 000)"
    }

    fun validateDescription(description: String, maxLength: Int = 1000): String? =
        if (description.length > maxLength) "Description must be at most $maxLength characters" else null

    fun validateLatitude(raw: String): String? {
        val value = raw.trim().toDoubleOrNull() ?: return "Latitude must be a number"
        return if (value < -90.0 || value > 90.0) "Latitude must be between -90 and 90" else null
    }

    fun validateLongitude(raw: String): String? {
        val value = raw.trim().toDoubleOrNull() ?: return "Longitude must be a number"
        return if (value < -180.0 || value > 180.0) "Longitude must be between -180 and 180" else null
    }

    fun isValidCoordinate(latitude: Double, longitude: Double): Boolean =
        latitude in -90.0..90.0 && longitude in -180.0..180.0
}
