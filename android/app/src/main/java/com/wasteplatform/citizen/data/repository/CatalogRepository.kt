package com.wasteplatform.citizen.data.repository

import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.Campaign
import com.wasteplatform.citizen.data.remote.Category
import com.wasteplatform.citizen.data.remote.CollectionPoint
import com.wasteplatform.citizen.data.remote.JoinCampaignData
import com.wasteplatform.citizen.data.remote.Schedule

/** Read-only citizen catalog: categories, collection points, schedules, campaigns (+ join). */
class CatalogRepository(
    private val api: ApiService,
    private val executor: ApiExecutor
) {
    suspend fun getCategories(search: String? = null): Resource<List<Category>> =
        executor.execute {
            api.getCategories(search = search?.trim()?.takeIf { it.isNotEmpty() }, page = 1, limit = 100)
        }.map { list -> list.filter { it.isActive } }

    suspend fun getCollectionPoints(
        nearLat: Double?,
        nearLng: Double?,
        radiusKm: Double,
        search: String? = null
    ): Resource<List<CollectionPoint>> =
        executor.execute {
            api.getCollectionPoints(
                nearLat = nearLat,
                nearLng = nearLng,
                radiusKm = if (nearLat != null && nearLng != null) radiusKm else null,
                search = search?.trim()?.takeIf { it.isNotEmpty() },
                page = 1,
                limit = 50
            )
        }.map { list -> list.filter { it.isActive } }

    suspend fun getSchedules(upcoming: Boolean? = null, status: String? = null): Resource<List<Schedule>> =
        executor.execute {
            api.getSchedules(
                upcoming = upcoming,
                status = status?.takeIf { it.isNotBlank() },
                page = 1,
                limit = 50
            )
        }

    suspend fun getCampaigns(): Resource<List<Campaign>> =
        executor.execute { api.getCampaigns(page = 1, limit = 50) }

    suspend fun getCampaign(id: Int): Resource<Campaign> {
        return when (val res = executor.execute { api.getCampaign(id) }) {
            is Resource.Success -> res.data.campaign?.let { Resource.Success(it) }
                ?: Resource.Error("Campaign not found.")
            is Resource.Error -> res
            Resource.Loading -> Resource.Error("Unable to load campaign.")
        }
    }

    suspend fun joinCampaign(id: Int): Resource<JoinCampaignData> =
        executor.execute { api.joinCampaign(id) }
}
