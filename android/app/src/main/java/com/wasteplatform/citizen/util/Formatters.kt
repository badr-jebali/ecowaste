package com.wasteplatform.citizen.util

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Display helpers for dates, statuses and short snippets. */
object Formatters {
    private val dateTimeFmt = DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.ENGLISH)
    private val dateFmt = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH)
    private val prettyDateFmt = DateTimeFormatter.ofPattern("EEE, d MMM yyyy", Locale.ENGLISH)

    fun formatTimestamp(iso: String?): String {
        if (iso.isNullOrBlank()) return "—"
        val raw = iso.trim()
        return try {
            val odt = OffsetDateTime.parse(raw)
            odt.atZoneSameInstant(ZoneId.systemDefault()).format(dateTimeFmt)
        } catch (_: Exception) {
            try {
                LocalDateTime.parse(raw).format(dateTimeFmt)
            } catch (_: Exception) {
                raw
            }
        }
    }

    /** Formats a calendar date string (YYYY-MM-DD) as "Sun, 28 Dec 2026". Falls back to the raw value. */
    fun formatCalendarDate(value: String?): String {
        if (value.isNullOrBlank()) return "—"
        val raw = value.trim()
        return try {
            LocalDate.parse(raw).format(prettyDateFmt)
        } catch (_: Exception) {
            raw
        }
    }

    fun formatDateShort(value: String?): String {
        if (value.isNullOrBlank()) return "—"
        val raw = value.trim()
        return try {
            LocalDate.parse(raw).format(dateFmt)
        } catch (_: Exception) {
            raw
        }
    }

    fun formatTimeRange(start: String?, end: String?): String {
        val s = start?.takeIf { it.isNotBlank() } ?: return "—"
        val e = end?.takeIf { it.isNotBlank() }
        return if (e == null) s else "$s – $e"
    }

    fun isDateWithinRange(startDate: String?, endDate: String?, today: LocalDate = LocalDate.now()): Boolean {
        val start = try {
            LocalDate.parse(startDate?.trim())
        } catch (_: Exception) {
            return false
        }
        val end = try {
            LocalDate.parse(endDate?.trim())
        } catch (_: Exception) {
            return false
        }
        return !today.isBefore(start) && !today.isAfter(end)
    }

    fun snippet(text: String?, maxLength: Int = 120): String {
        if (text.isNullOrBlank()) return ""
        val clean = text.trim().replace(Regex("\\s+"), " ")
        return if (clean.length <= maxLength) clean else clean.take(maxLength).trimEnd() + "…"
    }

    fun initials(firstName: String?, lastName: String?): String {
        val first = firstName?.trim()?.firstOrNull()?.uppercaseChar()
        val last = lastName?.trim()?.firstOrNull()?.uppercaseChar()
        val result = buildString {
            if (first != null) append(first)
            if (last != null) append(last)
        }
        return result.ifEmpty { "?" }
    }

    fun statusLabel(status: String?): String = when (status?.trim()?.uppercase()) {
        "PENDING" -> "Pending"
        "UNDER_REVIEW" -> "Under review"
        "VALIDATED" -> "Validated"
        "ASSIGNED" -> "Assigned"
        "IN_PROGRESS" -> "In progress"
        "RESOLVED" -> "Resolved"
        "REJECTED" -> "Rejected"
        "SCHEDULED" -> "Scheduled"
        "CANCELLED" -> "Cancelled"
        "PLANNED" -> "Planned"
        "COMPLETED" -> "Completed"
        "PUBLISHED" -> "Published"
        "DRAFT" -> "Draft"
        "DEACTIVATED" -> "Deactivated"
        else -> status?.replace('_', ' ')?.lowercase()?.replaceFirstChar { it.uppercase() }?.ifBlank { "Unknown" } ?: "Unknown"
    }

    fun pointTypeLabel(type: String?): String = when (type?.trim()?.uppercase()) {
        "RECYCLING_CENTER" -> "Recycling center"
        "COLLECTION_POINT" -> "Collection point"
        "DROP_OFF" -> "Drop-off point"
        "WASTE_BIN" -> "Waste bin"
        else -> type?.replace('_', ' ')?.lowercase()?.replaceFirstChar { it.uppercase() } ?: "Collection point"
    }

    fun notificationTypeLabel(type: String?): String = when (type?.trim()?.uppercase()) {
        "REPORT" -> "Report"
        "INTERVENTION" -> "Intervention"
        "SCHEDULE" -> "Schedule"
        "CAMPAIGN" -> "Campaign"
        "SYSTEM" -> "System"
        else -> "Notice"
    }

    fun distanceLabel(km: Double?): String = if (km == null) "" else String.format(Locale.ENGLISH, "%.1f km", km)

    fun coordinateLabel(lat: Double?, lng: Double?): String =
        if (lat == null || lng == null) "—" else String.format(Locale.ENGLISH, "%.5f, %.5f", lat, lng)
}
