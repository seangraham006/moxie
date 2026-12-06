package expo.modules.moxiewidgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val CARD = Color(0xFFFFFFFF)
private val TEXT = Color(0xFF0F172A)
private val MUTED = Color(0xFF475569)
private val PRIMARY = Color(0xFF0F766E)
private val FATIGUE = Color(0xFFC2410C)
private val CELL = Color(0xFFE2E8F0)

private val KIND = ActionParameters.Key<String>("kind")
private val VALUE = ActionParameters.Key<Int>("value")

internal suspend fun refreshAllWidgets(context: Context) {
  CheckInWidget().updateAll(context)
  ActivityWidget().updateAll(context)
}

private fun appIntent(context: Context): Intent =
  context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()

private fun latestText(latest: WidgetStore.Latest): String {
  val sameDay = SimpleDateFormat("yyyyMMdd", Locale.US).let { it.format(Date(latest.atMillis)) == it.format(Date()) }
  val time = SimpleDateFormat(if (sameDay) "HH:mm" else "d MMM HH:mm", Locale.getDefault()).format(Date(latest.atMillis))
  val stale = System.currentTimeMillis() - latest.atMillis > 24 * 60 * 60 * 1000
  return "Latest: mood ${latest.mood} · fatigue ${latest.fatigue} · $time" + if (stale) " (old)" else ""
}

class CheckInWidget : GlanceAppWidget() {
  override val sizeMode = SizeMode.Exact

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    provideContent { CheckInContent(context) }
  }
}

@Composable
private fun CheckInContent(context: Context) {
  val configured = WidgetStore.config(context) != null
  val (mood, fatigue) = WidgetStore.selection(context)
  val latest = WidgetStore.latest(context)
  val status = WidgetStore.status(context)

  Column(
    modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(10.dp)
  ) {
    if (!configured) {
      Column(
        modifier = GlanceModifier.fillMaxSize().clickable(actionStartActivity(appIntent(context))),
        verticalAlignment = Alignment.CenterVertically,
        horizontalAlignment = Alignment.CenterHorizontally,
      ) {
        Text("Moxie check-in", style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 14.sp))
        Text(
          status ?: "Open Moxie > Settings and enable widgets",
          style = TextStyle(color = ColorProvider(MUTED), fontSize = 12.sp),
        )
      }
      return@Column
    }

    ScoreRow("Mood", "mood", mood, PRIMARY)
    ScoreRow("Fatigue", "fatigue", fatigue, FATIGUE)
    Row(modifier = GlanceModifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
      Column(modifier = GlanceModifier.defaultWeight()) {
        Text(
          status ?: "Tap a score for each, then Save",
          style = TextStyle(color = ColorProvider(if (status?.startsWith("Saved") == true) PRIMARY else MUTED), fontSize = 11.sp, fontWeight = FontWeight.Medium),
          maxLines = 1,
        )
        if (latest != null) {
          Text(latestText(latest), style = TextStyle(color = ColorProvider(MUTED), fontSize = 11.sp), maxLines = 1)
        }
      }
      Box(
        modifier = GlanceModifier.height(34.dp).width(72.dp).background(ColorProvider(PRIMARY)).cornerRadius(10.dp)
          .clickable(actionRunCallback<SaveCallback>()),
        contentAlignment = Alignment.Center,
      ) {
        Text("Save", style = TextStyle(color = ColorProvider(Color.White), fontWeight = FontWeight.Bold, fontSize = 14.sp))
      }
    }
  }
}

@Composable
private fun ScoreRow(label: String, kind: String, selected: Int?, color: Color) {
  Row(modifier = GlanceModifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(label, modifier = GlanceModifier.width(54.dp), style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Medium, fontSize = 12.sp))
    for (n in 1..5) {
      val on = selected == n
      Box(modifier = GlanceModifier.defaultWeight().padding(horizontal = 2.dp)) {
        Box(
          modifier = GlanceModifier.fillMaxWidth().height(34.dp)
            .background(ColorProvider(if (on) color else CELL)).cornerRadius(8.dp)
            .clickable(actionRunCallback<SelectCallback>(actionParametersOf(KIND to kind, VALUE to n))),
          contentAlignment = Alignment.Center,
        ) {
          Text("$n", style = TextStyle(color = ColorProvider(if (on) Color.White else TEXT), fontWeight = FontWeight.Bold, fontSize = 15.sp))
        }
      }
    }
  }
}

class SelectCallback : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val kind = parameters[KIND] ?: return
    val value = parameters[VALUE] ?: return
    if (value !in 1..5) return
    WidgetStore.select(context, kind, value)
    WidgetStore.setStatus(context, null)
    CheckInWidget().updateAll(context)
  }
}

class SaveCallback : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val (mood, fatigue) = WidgetStore.selection(context)
    if (mood == null || fatigue == null) {
      WidgetStore.setStatus(context, "Pick both scores first")
      CheckInWidget().updateAll(context)
      return
    }
    val now = System.currentTimeMillis()
    WidgetStore.enqueue(context, WidgetStore.Pending(UUID.randomUUID().toString(), mood, fatigue, now))
    WidgetStore.setLatest(context, WidgetStore.Latest(mood, fatigue, now))
    WidgetStore.clearSelection(context)
    WidgetStore.setStatus(context, "Saving…")
    CheckInWidget().updateAll(context)

    val remaining = withContext(Dispatchers.IO) { Syncer.flush(context) }
    if (WidgetStore.config(context) != null) {
      WidgetStore.setStatus(context, if (remaining == 0) "Saved ✓" else "Saved · will sync")
    }
    if (remaining > 0 && WidgetStore.config(context) != null) FlushWorker.schedule(context)
    CheckInWidget().updateAll(context)
  }
}

class CheckInWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = CheckInWidget()
}

private data class Shortcut(val label: String, val activity: String, val color: Color)

private val SHORTCUTS = listOf(
  Shortcut("Running", "Running", Color(0xFF2563EB)),
  Shortcut("Weights", "Weights", Color(0xFF9333EA)),
  Shortcut("Reading", "Reading", Color(0xFFCA8A04)),
  Shortcut("Gaming", "Gaming", Color(0xFFDB2777)),
)

class ActivityWidget : GlanceAppWidget() {
  override val sizeMode = SizeMode.Exact

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    provideContent { ActivityContent(context) }
  }
}

@Composable
private fun ActivityContent(context: Context) {
  Column(modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(8.dp)) {
    Text("Log activity", modifier = GlanceModifier.padding(bottom = 4.dp, start = 2.dp), style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 13.sp))
    for (row in SHORTCUTS.chunked(2)) {
      Row(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
        for (shortcut in row) {
          val intent = Intent(Intent.ACTION_VIEW, Uri.parse("moxie:///?activity=${shortcut.activity}")).setPackage(context.packageName)
          Box(modifier = GlanceModifier.defaultWeight().fillMaxSize().padding(2.dp)) {
            Box(
              modifier = GlanceModifier.fillMaxSize().background(ColorProvider(shortcut.color)).cornerRadius(12.dp)
                .clickable(actionStartActivity(intent)),
              contentAlignment = Alignment.Center,
            ) {
              Text(shortcut.label, style = TextStyle(color = ColorProvider(Color.White), fontWeight = FontWeight.Bold, fontSize = 13.sp), maxLines = 1)
            }
          }
        }
      }
    }
  }
}

class ActivityWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = ActivityWidget()
}
