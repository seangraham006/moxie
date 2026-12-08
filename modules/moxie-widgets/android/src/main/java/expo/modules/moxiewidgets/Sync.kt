package expo.modules.moxiewidgets

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.CoroutineWorker
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import org.json.JSONObject

internal sealed interface PostResult {
  data object Ok : PostResult
  data object Retry : PostResult
  data class Reject(val unauthorized: Boolean) : PostResult
}

/** Talks to the same authenticated FastAPI endpoints as the app, using the scoped widget token. */
internal object ApiClient {
  private fun isoUtc(millis: Long): String =
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
      .apply { timeZone = TimeZone.getTimeZone("UTC") }
      .format(Date(millis))

  /** The API accepts new entries up to 7 days old; the margin allows for the upload itself. */
  private const val MAX_AGE_MS = 7L * 24 * 3_600_000 - 10 * 60_000

  private fun tooOld(item: WidgetStore.Pending) = System.currentTimeMillis() - item.atMillis > MAX_AGE_MS

  fun post(config: WidgetStore.Config, item: WidgetStore.Pending, includeTime: Boolean = true): PostResult {
    val body = JSONObject(item.body.toString()).put("client_id", item.clientId)
    if (includeTime) body.put("recorded_at", isoUtc(item.atMillis))

    val connection = try {
      (URL(config.apiUrl.trimEnd('/') + item.path).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 10_000
        readTimeout = 10_000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("Authorization", "Bearer ${config.token}")
      }
    } catch (e: Exception) {
      return PostResult.Retry
    }
    return try {
      connection.outputStream.use { it.write(body.toString().toByteArray()) }
      when (val code = connection.responseCode) {
        200, 201 -> PostResult.Ok
        401 -> PostResult.Reject(unauthorized = true)
        // The device clock can run ahead of the server; retry once with the server's own time.
        // Not for an entry queued so long that the API refuses its date (it only accepts new
        // entries up to 7 days old): sent without a time it would be dated today instead.
        422 -> if (includeTime && !tooOld(item)) post(config, item, includeTime = false) else PostResult.Reject(false)
        408, 429 -> PostResult.Retry
        in 500..599 -> PostResult.Retry
        else -> PostResult.Reject(false)
      }
    } catch (e: Exception) {
      PostResult.Retry
    } finally {
      connection.disconnect()
    }
  }
}

internal object Syncer {
  /** Uploads queued entries in order, repeating until nothing more can be sent. Returns how many are still waiting. */
  @Synchronized
  fun flush(context: Context): Int {
    while (true) {
      val before = WidgetStore.pending(context)
      if (before.isEmpty()) return 0
      var progressed = false
      for (item in before) {
        val config = WidgetStore.config(context) ?: return WidgetStore.pending(context).size
        when (val result = ApiClient.post(config, item)) {
          PostResult.Ok -> {
            WidgetStore.remove(context, item.clientId)
            progressed = true
          }
          PostResult.Retry -> return WidgetStore.pending(context).size
          is PostResult.Reject -> {
            if (result.unauthorized) {
              WidgetStore.clearCredential(context)
              WidgetStore.setStatus(context, "Widget disconnected. Re-enable it in Moxie settings.")
              WidgetStore.setActivityStatus(context, "Widget disconnected. Re-enable it in Moxie settings.")
              return WidgetStore.pending(context).size
            }
            WidgetStore.remove(context, item.clientId) // will never be accepted; don't block the queue
            progressed = true
          }
        }
      }
      if (!progressed) return WidgetStore.pending(context).size
    }
  }
}

internal const val SYNCING = " · syncing…"
internal const val SYNCED = " ✓"

internal class FlushWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  override suspend fun doWork(): Result {
    val remaining = Syncer.flush(applicationContext)
    if (remaining == 0) {
      WidgetStore.status(applicationContext)?.takeIf { it.endsWith(SYNCING) }?.let {
        WidgetStore.setStatus(applicationContext, it.removeSuffix(SYNCING) + SYNCED)
      }
      WidgetStore.activityStatus(applicationContext)?.takeIf { it.endsWith(SYNCING) }?.let {
        WidgetStore.setActivityStatus(applicationContext, it.removeSuffix(SYNCING) + SYNCED)
      }
    }
    refreshAllWidgets(applicationContext)
    return if (remaining > 0 && WidgetStore.config(applicationContext) != null) Result.retry() else Result.success()
  }

  companion object {
    fun schedule(context: Context) {
      val request = OneTimeWorkRequestBuilder<FlushWorker>()
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .build()
      // APPEND_OR_REPLACE lets a check-in saved mid-upload queue another run instead of being dropped.
      WorkManager.getInstance(context.applicationContext)
        .enqueueUniqueWork("moxie-check-in-sync", ExistingWorkPolicy.APPEND_OR_REPLACE, request)
    }
  }
}
