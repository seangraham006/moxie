package expo.modules.moxiewidgets

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class MoxieWidgetsModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun refresh() {
    val appContext = context.applicationContext
    CoroutineScope(Dispatchers.Default).launch { refreshAllWidgets(appContext) }
  }

  override fun definition() = ModuleDefinition {
    Name("MoxieWidgets")

    Function("isConfigured") { WidgetStore.config(context) != null }

    Function("tokenId") { WidgetStore.config(context)?.tokenId }

    Function("configure") { apiUrl: String, tokenId: String, token: String ->
      WidgetStore.saveConfig(context, apiUrl, tokenId, token)
      WidgetStore.setStatus(context, null)
      refresh()
    }

    // Called on sign-out: forgets the credential and every locally held personal value.
    Function("clear") {
      WidgetStore.clearAll(context)
      refresh()
    }

    // Keeps the "latest" line in step with check-ins made inside the app.
    Function("setLatest") { mood: Int, fatigue: Int, atMillis: Double ->
      WidgetStore.setLatest(context, WidgetStore.Latest(mood, fatigue, atMillis.toLong()), onlyIfNewer = true)
      refresh()
    }

    // Uploads anything the widget queued while offline. Returns how many are still waiting.
    AsyncFunction("flush") {
      val remaining = Syncer.flush(context)
      refresh()
      remaining
    }
  }
}
