package com.wasteplatform.citizen.data.remote

import com.google.gson.annotations.SerializedName

/** Standard API envelope: { success, message, data, meta?, errors? }. */
data class ApiEnvelope<T>(
    @SerializedName("success") val success: Boolean = false,
    @SerializedName("message") val message: String? = null,
    @SerializedName("data") val data: T? = null,
    @SerializedName("meta") val meta: PageMeta? = null,
    @SerializedName("errors") val errors: List<ApiErrorItem>? = null
)

/** Non-generic variant used to parse error bodies. */
data class ErrorEnvelope(
    @SerializedName("success") val success: Boolean = false,
    @SerializedName("message") val message: String? = null,
    @SerializedName("errors") val errors: List<ApiErrorItem>? = null
)

data class ApiErrorItem(
    @SerializedName("field") val field: String? = null,
    @SerializedName("message") val message: String? = null
)

data class PageMeta(
    @SerializedName("page") val page: Int = 1,
    @SerializedName("limit") val limit: Int = 20,
    @SerializedName("total") val total: Int = 0,
    @SerializedName("totalPages") val totalPages: Int = 0,
    @SerializedName("unreadCount") val unreadCount: Int? = null
)

// ---------------------------------------------------------------- Auth & users

data class LoginRequest(
    @SerializedName("email") val email: String,
    @SerializedName("password") val password: String
)

data class RegisterRequest(
    @SerializedName("firstName") val firstName: String,
    @SerializedName("lastName") val lastName: String,
    @SerializedName("email") val email: String,
    @SerializedName("password") val password: String,
    @SerializedName("phone") val phone: String? = null
)

data class AuthData(
    @SerializedName("token") val token: String? = null,
    @SerializedName("user") val user: User? = null
)

data class User(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("firstName") val firstName: String? = null,
    @SerializedName("lastName") val lastName: String? = null,
    @SerializedName("email") val email: String? = null,
    @SerializedName("phone") val phone: String? = null,
    @SerializedName("role") val role: String? = null,
    @SerializedName("isActive") val isActive: Boolean = true,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
) {
    val fullName: String
        get() = listOfNotNull(
            firstName?.takeIf { it.isNotBlank() },
            lastName?.takeIf { it.isNotBlank() }
        ).joinToString(" ").ifBlank { email ?: "Citizen" }
}

data class UserWrapper(
    @SerializedName("user") val user: User? = null
)

data class UpdateProfileRequest(
    @SerializedName("firstName") val firstName: String? = null,
    @SerializedName("lastName") val lastName: String? = null,
    @SerializedName("phone") val phone: String? = null
)

/** Minimal user reference embedded in reports / interventions / campaigns. */
data class UserRef(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("firstName") val firstName: String? = null,
    @SerializedName("lastName") val lastName: String? = null,
    @SerializedName("email") val email: String? = null
) {
    val fullName: String
        get() = listOfNotNull(
            firstName?.takeIf { it.isNotBlank() },
            lastName?.takeIf { it.isNotBlank() }
        ).joinToString(" ").ifBlank { email ?: "User #$id" }

    val initials: String
        get() = listOfNotNull(firstName?.trim()?.firstOrNull(), lastName?.trim()?.firstOrNull())
            .joinToString("") { it.uppercaseChar().toString() }
            .ifBlank { "?" }
}

// ---------------------------------------------------------------- Categories

data class Category(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("name") val name: String? = null,
    @SerializedName("description") val description: String? = null,
    @SerializedName("sortingInstructions") val sortingInstructions: String? = null,
    @SerializedName("imageUrl") val imageUrl: String? = null,
    @SerializedName("isActive") val isActive: Boolean = true,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
)

data class CategoryRef(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("name") val name: String? = null
)

data class CategoryWrapper(
    @SerializedName("category") val category: Category? = null
)

// ---------------------------------------------------------------- Collection points

data class CollectionPoint(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("name") val name: String? = null,
    @SerializedName("description") val description: String? = null,
    @SerializedName("address") val address: String? = null,
    @SerializedName("latitude") val latitude: Double = 0.0,
    @SerializedName("longitude") val longitude: Double = 0.0,
    @SerializedName("type") val type: String? = null,
    @SerializedName("isActive") val isActive: Boolean = true,
    @SerializedName("distanceKm") val distanceKm: Double? = null,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
)

// ---------------------------------------------------------------- Schedules

data class Schedule(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("title") val title: String? = null,
    @SerializedName("area") val area: String? = null,
    @SerializedName("collectionDate") val collectionDate: String? = null,
    @SerializedName("startTime") val startTime: String? = null,
    @SerializedName("endTime") val endTime: String? = null,
    @SerializedName("wasteCategoryId") val wasteCategoryId: Int? = null,
    @SerializedName("wasteCategory") val wasteCategory: CategoryRef? = null,
    @SerializedName("notes") val notes: String? = null,
    @SerializedName("status") val status: String? = null,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
)

// ---------------------------------------------------------------- Reports & interventions

data class ReportImage(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("url") val url: String? = null,
    @SerializedName("mimeType") val mimeType: String? = null,
    @SerializedName("sizeBytes") val sizeBytes: Long? = null
)

data class Intervention(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("reportId") val reportId: Int? = null,
    @SerializedName("operatorId") val operatorId: Int? = null,
    @SerializedName("operator") val operator: UserRef? = null,
    @SerializedName("plannedDate") val plannedDate: String? = null,
    @SerializedName("status") val status: String? = null,
    @SerializedName("notes") val notes: String? = null,
    @SerializedName("completionDate") val completionDate: String? = null,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
)

data class Report(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("description") val description: String? = null,
    @SerializedName("latitude") val latitude: Double? = null,
    @SerializedName("longitude") val longitude: Double? = null,
    @SerializedName("status") val status: String = "PENDING",
    @SerializedName("adminNote") val adminNote: String? = null,
    @SerializedName("categoryId") val categoryId: Int? = null,
    @SerializedName("category") val category: CategoryRef? = null,
    @SerializedName("citizenId") val citizenId: Int? = null,
    @SerializedName("citizen") val citizen: UserRef? = null,
    @SerializedName("assignedOperatorId") val assignedOperatorId: Int? = null,
    @SerializedName("assignedOperator") val assignedOperator: UserRef? = null,
    @SerializedName("images") val images: List<ReportImage>? = null,
    @SerializedName("intervention") val intervention: Intervention? = null,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
) {
    val imageList: List<ReportImage> get() = images.orEmpty()
}

data class ReportWrapper(
    @SerializedName("report") val report: Report? = null
)

// ---------------------------------------------------------------- Campaigns

data class Campaign(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("title") val title: String? = null,
    @SerializedName("description") val description: String? = null,
    @SerializedName("startDate") val startDate: String? = null,
    @SerializedName("endDate") val endDate: String? = null,
    @SerializedName("imageUrl") val imageUrl: String? = null,
    @SerializedName("status") val status: String? = null,
    @SerializedName("participantsCount") val participantsCount: Int = 0,
    @SerializedName("joined") val joined: Boolean = false,
    @SerializedName("createdBy") val createdBy: UserRef? = null,
    @SerializedName("createdAt") val createdAt: String? = null,
    @SerializedName("updatedAt") val updatedAt: String? = null
)

data class CampaignWrapper(
    @SerializedName("campaign") val campaign: Campaign? = null
)

data class JoinCampaignData(
    @SerializedName("joined") val joined: Boolean = false,
    @SerializedName("alreadyJoined") val alreadyJoined: Boolean = false,
    @SerializedName("participantsCount") val participantsCount: Int = 0
)

// ---------------------------------------------------------------- Notifications

data class NotificationItem(
    @SerializedName("id") val id: Int = 0,
    @SerializedName("title") val title: String? = null,
    @SerializedName("message") val message: String? = null,
    @SerializedName("type") val type: String? = null,
    @SerializedName("isRead") val isRead: Boolean = false,
    @SerializedName("createdAt") val createdAt: String? = null
)

data class ReadAllData(
    @SerializedName("updated") val updated: Int = 0
)

// ---------------------------------------------------------------- Statistics

data class ContributionItem(
    @SerializedName("label") val label: String? = null,
    @SerializedName("value") val value: Int = 0
)

data class CitizenStats(
    @SerializedName("reportsSubmitted") val reportsSubmitted: Int = 0,
    @SerializedName("reportsResolved") val reportsResolved: Int = 0,
    @SerializedName("reportsPending") val reportsPending: Int = 0,
    @SerializedName("reportsInProgress") val reportsInProgress: Int = 0,
    @SerializedName("reportsRejected") val reportsRejected: Int = 0,
    @SerializedName("validatedReports") val validatedReports: Int = 0,
    @SerializedName("campaignsJoined") val campaignsJoined: Int = 0,
    @SerializedName("notificationsUnread") val notificationsUnread: Int = 0,
    @SerializedName("contributions") val contributions: List<ContributionItem>? = null
) {
    val contributionList: List<ContributionItem> get() = contributions.orEmpty()
}
