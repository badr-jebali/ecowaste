package com.wasteplatform.citizen.data.remote

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

/** Retrofit description of the Waste Platform API v1 contract (docs/API.md). */
interface ApiService {

    // ---- Health
    @GET("health")
    suspend fun health(): ApiEnvelope<Map<String, Any>>

    // ---- Auth
    @POST("auth/register")
    suspend fun register(@Body body: RegisterRequest): ApiEnvelope<AuthData>

    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): ApiEnvelope<AuthData>

    @GET("auth/me")
    suspend fun me(): ApiEnvelope<UserWrapper>

    @POST("auth/logout")
    suspend fun logout(): ApiEnvelope<Map<String, Any>>

    // ---- Users (own profile)
    @GET("users/me")
    suspend fun getMyProfile(): ApiEnvelope<UserWrapper>

    @PATCH("users/me")
    suspend fun updateMyProfile(@Body body: UpdateProfileRequest): ApiEnvelope<UserWrapper>

    // ---- Categories
    @GET("categories")
    suspend fun getCategories(
        @Query("search") search: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 100
    ): ApiEnvelope<List<Category>>

    @GET("categories/{id}")
    suspend fun getCategory(@Path("id") id: Int): ApiEnvelope<CategoryWrapper>

    // ---- Collection points
    @GET("collection-points")
    suspend fun getCollectionPoints(
        @Query("nearLat") nearLat: Double? = null,
        @Query("nearLng") nearLng: Double? = null,
        @Query("radiusKm") radiusKm: Double? = null,
        @Query("search") search: String? = null,
        @Query("type") type: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): ApiEnvelope<List<CollectionPoint>>

    // ---- Collection schedules
    @GET("schedules")
    suspend fun getSchedules(
        @Query("upcoming") upcoming: Boolean? = null,
        @Query("status") status: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): ApiEnvelope<List<Schedule>>

    // ---- Waste reports
    @Multipart
    @POST("reports")
    suspend fun createReport(
        @Part("categoryId") categoryId: RequestBody,
        @Part("description") description: RequestBody?,
        @Part("latitude") latitude: RequestBody,
        @Part("longitude") longitude: RequestBody,
        @Part images: List<MultipartBody.Part>
    ): ApiEnvelope<ReportWrapper>

    @GET("reports")
    suspend fun getReports(
        @Query("status") status: String? = null,
        @Query("categoryId") categoryId: Int? = null,
        @Query("search") search: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): ApiEnvelope<List<Report>>

    @GET("reports/{id}")
    suspend fun getReport(@Path("id") id: Int): ApiEnvelope<ReportWrapper>

    // ---- Awareness campaigns
    @GET("campaigns")
    suspend fun getCampaigns(
        @Query("search") search: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): ApiEnvelope<List<Campaign>>

    @GET("campaigns/{id}")
    suspend fun getCampaign(@Path("id") id: Int): ApiEnvelope<CampaignWrapper>

    @POST("campaigns/{id}/join")
    suspend fun joinCampaign(@Path("id") id: Int): ApiEnvelope<JoinCampaignData>

    // ---- Notifications
    @GET("notifications")
    suspend fun getNotifications(
        @Query("unread") unread: Boolean? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): ApiEnvelope<List<NotificationItem>>

    @PATCH("notifications/{id}/read")
    suspend fun markNotificationRead(@Path("id") id: Int): ApiEnvelope<Map<String, Any>>

    @POST("notifications/read-all")
    suspend fun markAllNotificationsRead(): ApiEnvelope<ReadAllData>

    // ---- Statistics
    @GET("statistics/citizen")
    suspend fun getCitizenStatistics(): ApiEnvelope<CitizenStats>
}
