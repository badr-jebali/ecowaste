package com.wasteplatform.citizen.data.repository

import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.Report
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

/** Waste report submission and queries (citizens only see their own reports). */
class ReportRepository(
    private val api: ApiService,
    private val executor: ApiExecutor
) {
    suspend fun createReport(
        categoryId: Int,
        description: String,
        latitude: Double,
        longitude: Double,
        images: List<File>
    ): Resource<Report> {
        val textType = "text/plain".toMediaType()
        val categoryPart = categoryId.toString().toRequestBody(textType)
        val descriptionPart = description.trim().takeIf { it.isNotEmpty() }?.toRequestBody(textType)
        val latPart = latitude.toString().toRequestBody(textType)
        val lngPart = longitude.toString().toRequestBody(textType)
        val imageParts = images.map { file ->
            val mime = if (file.name.endsWith(".png", ignoreCase = true)) "image/png" else "image/jpeg"
            MultipartBody.Part.createFormData("images", file.name, file.asRequestBody(mime.toMediaType()))
        }
        return executor.execute {
            api.createReport(categoryPart, descriptionPart, latPart, lngPart, imageParts)
        }.mapCatching { wrapper -> wrapper.report ?: error("Report was created but the response was empty.") }
    }

    suspend fun getReports(status: String? = null): Resource<List<Report>> =
        executor.execute { api.getReports(status = status?.takeIf { it.isNotBlank() }, limit = 50, page = 1) }
            .map { it.filter { report -> report.id != 0 } }

    suspend fun getReport(id: Int): Resource<Report> {
        return when (val res = executor.execute { api.getReport(id) }) {
            is Resource.Success -> res.data.report?.let { Resource.Success(it) }
                ?: Resource.Error("Report not found.")
            is Resource.Error -> res
            Resource.Loading -> Resource.Error("Unable to load report.")
        }
    }
}
