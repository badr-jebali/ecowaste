package com.wasteplatform.citizen.data.repository

import com.wasteplatform.citizen.data.remote.ApiService
import com.wasteplatform.citizen.data.remote.NotificationItem
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import java.io.IOException

data class NotificationsPage(
    val items: List<NotificationItem>,
    val unreadCount: Int
)

/** Own notifications: list with unread count, mark one read, mark all read. */
class NotificationRepository(
    private val api: ApiService,
    private val executor: ApiExecutor
) {
    suspend fun getNotifications(): Resource<NotificationsPage> {
        return try {
            val envelope = api.getNotifications(unread = null, page = 1, limit = 50)
            val items = envelope.data
            if (envelope.success && items != null) {
                val unread = envelope.meta?.unreadCount ?: items.count { !it.isRead }
                Resource.Success(NotificationsPage(items = items, unreadCount = unread))
            } else {
                Resource.Error(envelope.message ?: "Unable to load notifications.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            Resource.Error(executor.parseHttpError(e))
        } catch (_: IOException) {
            Resource.Error(ApiExecutor.NETWORK_ERROR)
        } catch (e: Exception) {
            Resource.Error(e.message ?: "Unable to load notifications.")
        }
    }

    suspend fun markRead(id: Int): Resource<Unit> =
        executor.execute { api.markNotificationRead(id) }.map { }

    suspend fun markAllRead(): Resource<Int> =
        executor.execute { api.markAllNotificationsRead() }.map { it.updated }
}
