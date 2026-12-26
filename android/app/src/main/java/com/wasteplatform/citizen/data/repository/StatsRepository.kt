package com.wasteplatform.citizen.data.repository

import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.CitizenStats

/** Citizen contribution statistics (declared reports & participation only). */
class StatsRepository(
    private val api: ApiService,
    private val executor: ApiExecutor
) {
    suspend fun getCitizenStats(): Resource<CitizenStats> =
        executor.execute { api.getCitizenStatistics() }
}
