package expo.modules.moxiewidgets

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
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
import androidx.glance.layout.fillMaxHeight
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
import kotlinx.coroutines.flow.update

// Night-sky palette shared with the app: bright flat accents carry dark "ink" text.
private val CARD = Color(0xFF141A45)
private val TEXT = Color(0xFFEEF1FF)
private val MUTED = Color(0xFF9AA3D6)
private val PRIMARY = Color(0xFF4EE6C8)
private val FATIGUE = Color(0xFFFF8A4C)
private val CELL = Color(0xFF252B63)
private val INK = Color(0xFF0A0D2E)

private val KIND = ActionParameters.Key<String>("kind")
private val VALUE = ActionParameters.Key<Int>("value")

/** Redraws every Moxie widget, re-reading the store. Call after changing anything they show. */
internal suspend fun refreshAllWidgets(context: Context) {
  WidgetStore.revision.update { it + 1 }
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
  // Reading the revision makes this recompose, and so re-read the store, whenever it changes.
  WidgetStore.revision.collectAsState().value
  val configured = WidgetStore.config(context) != null
  val (mood, fatigue) = WidgetStore.selection(context)
  val latest = WidgetStore.latest(context)
  val status = WidgetStore.status(context)

  Column(
    modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(10.dp),
    verticalAlignment = Alignment.CenterVertically,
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
        Text("Save", style = TextStyle(color = ColorProvider(INK), fontWeight = FontWeight.Bold, fontSize = 14.sp))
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
          Text("$n", style = TextStyle(color = ColorProvider(if (on) INK else TEXT), fontWeight = FontWeight.Bold, fontSize = 15.sp))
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
    refreshAllWidgets(context)
  }
}

class SaveCallback : ActionCallback {
  // Must return quickly: Android kills a broadcast that takes about 10s. The upload runs in WorkManager.
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val (mood, fatigue) = WidgetStore.selection(context)
    if (mood == null || fatigue == null) {
      WidgetStore.setStatus(context, "Pick both scores first")
      refreshAllWidgets(context)
      return
    }
    val now = System.currentTimeMillis()
    WidgetStore.enqueue(context, WidgetStore.checkIn(UUID.randomUUID().toString(), mood, fatigue, now))
    WidgetStore.setLatest(context, WidgetStore.Latest(mood, fatigue, now))
    WidgetStore.clearSelection(context)
    if (WidgetStore.config(context) != null) {
      WidgetStore.setStatus(context, "Saved$SYNCING")
      FlushWorker.schedule(context)
    }
    refreshAllWidgets(context)
  }
}

class CheckInWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = CheckInWidget()
}

/**
 * The activities the widget can log: the four built-in types, whose ids are fixed by the backend
 * migration (see backend/app/measurements.py). Custom activities are only logged in the app so
 * that their names, which may be personal, never appear on the home screen.
 */
private data class WidgetActivity(
  val typeId: String,
  val label: String,
  val kind: Kind,
  val units: List<String>,
  val start: Double,
  val step: Double,
  val max: Double,
  val color: Color,
) {
  enum class Kind { DISTANCE, INTENSITY, DURATION }
}

private val ACTIVITIES = listOf(
  WidgetActivity("150aa2a6-aae5-587d-aafc-7f01504d68b9", "Running", WidgetActivity.Kind.DISTANCE, listOf("km", "mi"), 5.0, 0.5, 100.0, Color(0xFF5B8CFF)),
  WidgetActivity("283aef01-ffe3-52f7-bfef-23dd41efde3b", "Weights", WidgetActivity.Kind.INTENSITY, listOf("scale"), 3.0, 1.0, 5.0, Color(0xFFB46BFF)),
  WidgetActivity("7eb5d8b3-67b0-5fd4-a51d-91e9a7e968d9", "Reading", WidgetActivity.Kind.DURATION, listOf("min"), 30.0, 15.0, 600.0, Color(0xFFFFC94D)),
  WidgetActivity("a88b2c81-727b-5a72-ab5c-bf8109906a42", "Gaming", WidgetActivity.Kind.DURATION, listOf("min"), 60.0, 15.0, 600.0, Color(0xFFFF5CA8)),
)

private fun formatValue(activity: WidgetActivity, value: Double, unit: String): String = when (activity.kind) {
  WidgetActivity.Kind.INTENSITY -> "${value.toInt()}/5"
  WidgetActivity.Kind.DURATION -> {
    val minutes = value.toInt()
    when {
      minutes < 60 -> "$minutes min"
      minutes % 60 == 0 -> "${minutes / 60} h"
      else -> "${minutes / 60} h ${minutes % 60} min"
    }
  }
  WidgetActivity.Kind.DISTANCE ->
    (if (value % 1.0 == 0.0) value.toInt().toString() else String.format(Locale.US, "%.1f", value)) + " $unit"
}

/** Resolves the stored draft against the activity list, filling in defaults. */
private fun currentDraft(context: Context): Triple<WidgetActivity, Double, String> {
  val draft = WidgetStore.activityDraft(context)
  val activity = ACTIVITIES.getOrElse(draft.index) { ACTIVITIES[0] }
  val unit = draft.unit?.takeIf { it in activity.units } ?: activity.units[0]
  return Triple(activity, draft.value ?: activity.start, unit)
}

private val OP = ActionParameters.Key<String>("op")
private val ARG = ActionParameters.Key<Int>("arg")

class ActivityWidget : GlanceAppWidget() {
  override val sizeMode = SizeMode.Exact

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    provideContent { ActivityContent(context) }
  }
}

@Composable
private fun ActivityContent(context: Context) {
  WidgetStore.revision.collectAsState().value
  val configured = WidgetStore.config(context) != null
  val status = WidgetStore.activityStatus(context)

  Column(modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(8.dp)) {
    if (!configured) {
      Column(
        modifier = GlanceModifier.fillMaxSize().clickable(actionStartActivity(appIntent(context))),
        verticalAlignment = Alignment.CenterVertically,
        horizontalAlignment = Alignment.CenterHorizontally,
      ) {
        Text("Moxie activity", style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 14.sp))
        Text(
          status ?: "Open Moxie > Settings and enable widgets",
          style = TextStyle(color = ColorProvider(MUTED), fontSize = 12.sp),
        )
      }
      return@Column
    }

    val (activity, value, unit) = currentDraft(context)

    // Activity picker: the widget equivalent of a dropdown, since launchers do not allow spinners.
    Row(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
      ACTIVITIES.forEachIndexed { index, item ->
        val on = item == activity
        Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight().padding(2.dp)) {
          Box(
            modifier = GlanceModifier.fillMaxSize().background(ColorProvider(if (on) item.color else CELL)).cornerRadius(10.dp)
              .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "pick", ARG to index))),
            contentAlignment = Alignment.Center,
          ) {
            Text(item.label, style = TextStyle(color = ColorProvider(if (on) INK else TEXT), fontWeight = FontWeight.Bold, fontSize = 12.sp), maxLines = 1)
          }
        }
      }
    }

    // Value entry: 1–5 for intensity, otherwise a stepper (plus a km/mi switch for distance).
    Row(modifier = GlanceModifier.fillMaxWidth().defaultWeight(), verticalAlignment = Alignment.CenterVertically) {
      if (activity.kind == WidgetActivity.Kind.INTENSITY) {
        for (n in 1..5) {
          val on = value.toInt() == n
          Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight().padding(2.dp)) {
            Box(
              modifier = GlanceModifier.fillMaxSize().background(ColorProvider(if (on) activity.color else CELL)).cornerRadius(8.dp)
                .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "set", ARG to n))),
              contentAlignment = Alignment.Center,
            ) {
              Text("$n", style = TextStyle(color = ColorProvider(if (on) INK else TEXT), fontWeight = FontWeight.Bold, fontSize = 15.sp))
            }
          }
        }
      } else {
        StepButton("−", -1)
        Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight(), contentAlignment = Alignment.Center) {
          Text(formatValue(activity, value, unit), style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 16.sp), maxLines = 1)
        }
        StepButton("+", 1)
        if (activity.units.size > 1) {
          Box(modifier = GlanceModifier.width(52.dp).fillMaxHeight().padding(2.dp)) {
            Box(
              modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CELL)).cornerRadius(8.dp)
                .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "unit", ARG to 0))),
              contentAlignment = Alignment.Center,
            ) {
              Text(activity.units.joinToString("/"), style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Medium, fontSize = 12.sp), maxLines = 1)
            }
          }
        }
      }
    }

    Row(modifier = GlanceModifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
      Text(
        status ?: "Pick an activity, set the amount, Save",
        modifier = GlanceModifier.defaultWeight().clickable(actionStartActivity(appIntent(context))),
        style = TextStyle(color = ColorProvider(if (status?.startsWith("Saved") == true) PRIMARY else MUTED), fontSize = 11.sp, fontWeight = FontWeight.Medium),
        maxLines = 2,
      )
      Box(
        modifier = GlanceModifier.height(34.dp).width(72.dp).background(ColorProvider(PRIMARY)).cornerRadius(10.dp)
          .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "save", ARG to 0))),
        contentAlignment = Alignment.Center,
      ) {
        Text("Save", style = TextStyle(color = ColorProvider(INK), fontWeight = FontWeight.Bold, fontSize = 14.sp))
      }
    }
  }
}

@Composable
private fun StepButton(label: String, direction: Int) {
  Box(modifier = GlanceModifier.width(44.dp).fillMaxHeight().padding(2.dp)) {
    Box(
      modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CELL)).cornerRadius(8.dp)
        .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "step", ARG to direction))),
      contentAlignment = Alignment.Center,
    ) {
      Text(label, style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 18.sp))
    }
  }
}

class ActivityCallback : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val op = parameters[OP] ?: return
    val arg = parameters[ARG] ?: 0
    val draft = WidgetStore.activityDraft(context)
    val (activity, value, unit) = currentDraft(context)
    when (op) {
      "pick" -> {
        if (arg !in ACTIVITIES.indices) return
        // Switching activity starts from that activity's usual amount.
        if (arg != draft.index) WidgetStore.setActivityDraft(context, WidgetStore.ActivityDraft(arg, null, null))
        WidgetStore.setActivityStatus(context, null)
      }
      "set" -> if (arg in 1..5) WidgetStore.setActivityDraft(context, draft.copy(value = arg.toDouble()))
      "step" -> {
        val next = (value + arg * activity.step).coerceIn(activity.step, activity.max)
        WidgetStore.setActivityDraft(context, draft.copy(value = next, unit = unit))
      }
      "unit" -> {
        val next = activity.units[(activity.units.indexOf(unit) + 1) % activity.units.size]
        WidgetStore.setActivityDraft(context, draft.copy(value = value, unit = next))
      }
      "save" -> {
        val now = System.currentTimeMillis()
        WidgetStore.enqueue(context, WidgetStore.activityLog(UUID.randomUUID().toString(), activity.typeId, value, unit, now))
        val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(now))
        WidgetStore.setActivityStatus(context, "Saved ${activity.label} ${formatValue(activity, value, unit)} at $time$SYNCING")
        FlushWorker.schedule(context)
      }
    }
    refreshAllWidgets(context)
  }
}

class ActivityWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = ActivityWidget()
}
