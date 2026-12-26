package com.wasteplatform.citizen.di

import android.app.Application
import android.content.Context
import coil.ImageLoader
import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.wasteplatform.citizen.BuildConfig
import com.wasteplatform.citizen.data.local.SessionStore
import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.AuthInterceptor
import com.wasteplatform.citizen.data.remote.SessionEvents
import com.wasteplatform.citizen.data.repository.ApiExecutor
import com.wasteplatform.citizen.data.repository.AuthRepository
import com.wasteplatform.citizen.data.repository.CatalogRepository
import com.wasteplatform.citizen.data.repository.NotificationRepository
import com.wasteplatform.citizen.data.repository.ReportRepository
import com.wasteplatform.citizen.data.repository.StatsRepository
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Manual dependency-injection container (single instance held by [com.wasteplatform.citizen.EcoWasteApp]).
 */
class AppContainer(app: Application) {
    val appContext: Context = app.applicationContext
    val sessionStore = SessionStore(appContext)
    val sessionEvents = SessionEvents()
    val gson: Gson = GsonBuilder().create()

    private val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .addInterceptor(
            AuthInterceptor(
                tokenProvider = { sessionStore.token },
                sessionEvents = sessionEvents
            )
        )
        .addInterceptor(
            HttpLoggingInterceptor().apply {
                level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC
                else HttpLoggingInterceptor.Level.NONE
            }
        )
        .build()

    private val retrofit: Retrofit = Retrofit.Builder()
        .baseUrl(BuildConfig.API_BASE_URL)
        .client(okHttpClient)
        .addConverterFactory(GsonConverterFactory.create(gson))
        .build()

    val api: ApiService = retrofit.create(ApiService::class.java)
    private val executor = ApiExecutor(gson)

    val authRepository = AuthRepository(api, sessionStore, executor)
    val reportRepository = ReportRepository(api, executor)
    val catalogRepository = CatalogRepository(api, executor)
    val notificationRepository = NotificationRepository(api, executor)
    val statsRepository = StatsRepository(api, executor)

    /**
     * Coil loads protected /api/v1/files/... images through the same OkHttpClient, so the
     * AuthInterceptor attaches the Bearer token automatically.
     */
    val imageLoader: ImageLoader = ImageLoader.Builder(appContext)
        .okHttpClient { okHttpClient }
        .crossfade(true)
        .build()
}
