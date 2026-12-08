package expo.modules.moxiewidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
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
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.update

// Night-sky palette shared with the app: bright flat accents carry dark "ink" text.
private val CARD = Color(0xFF141A45)
private val TEXT = Color(0xFFEEF1FF)
private val MUTED = Color(0xFF9AA3D6)
private val PRIMARY = Color(0xFF4EE6C8)
private val CELL = Color(0xFF252B63)
private val INK = Color(0xFF0A0D2E)

private val VALUE = ActionParameters.Key<Int>("value")

/**
 * A save shows "Saving…" for this long before "Saved…", so every tap visibly changes the
 * widget, even one repeating the last entry (whose "Saved" text would otherwise be identical).
 */
private const val SAVING_MS = 600L

private val WIDGETS: List<Pair<Class<out GlanceAppWidgetReceiver>, () -> GlanceAppWidget>> = listOf(
  CheckInWidgetReceiver::class.java to { CheckInWidget() },
  ActivityWidgetReceiver::class.java to { ActivityWidget() },
)

/**
 * Redraws every Moxie widget, re-reading the store. Call after changing anything they show.
 *
 * Looks the widgets up by receiver (as the launcher knows them) and draws each with its own kind,
 * rather than Glance's updateAll(), which finds them by widget class name and so once drew the
 * check-in layout into the activity widget.
 */
internal suspend fun refreshAllWidgets(context: Context) {
  WidgetStore.revision.update { it + 1 }
  val launcher = AppWidgetManager.getInstance(context)
  val glance = GlanceAppWidgetManager(context)
  for ((receiver, widget) in WIDGETS) {
    for (id in launcher.getAppWidgetIds(ComponentName(context, receiver))) {
      runCatching { widget().update(context, glance.getGlanceIdBy(id)) }
    }
  }
}

private fun appIntent(context: Context): Intent =
  context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()

private fun clock(millis: Long): String {
  val sameDay = SimpleDateFormat("yyyyMMdd", Locale.US).let { it.format(Date(millis)) == it.format(Date()) }
  return SimpleDateFormat(if (sameDay) "HH:mm" else "d MMM", Locale.getDefault()).format(Date(millis))
}

@Composable
private fun NotEnabled(context: Context, title: String, status: String?) {
  Column(
    modifier = GlanceModifier.fillMaxSize().clickable(actionStartActivity(appIntent(context))),
    verticalAlignment = Alignment.CenterVertically,
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Text(title, style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 13.sp), maxLines = 1)
    Text(
      status ?: "Open Moxie > Settings and enable widgets",
      style = TextStyle(color = ColorProvider(MUTED), fontSize = 11.sp),
      maxLines = 2,
    )
  }
}

/**
 * The energy widget (class names kept from when it was the mood and energy "check-in" widget, so
 * widgets already on home screens carry on). One slim row: tap a score and it's saved. The
 * scores are never highlighted; the text on the left confirms each tap.
 */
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
  val latest = WidgetStore.latest(context)
  val status = WidgetStore.status(context)
  val (title, detail) = energyLines(status, latest)
  val busy = status?.startsWith("Sav") == true

  Row(
    modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(horizontal = 10.dp, vertical = 6.dp),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (!configured) {
      NotEnabled(context, "Moxie energy", status)
      return@Row
    }
    Column(
      modifier = GlanceModifier.width(76.dp).clickable(actionStartActivity(appIntent(context))),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(title, style = TextStyle(color = ColorProvider(if (busy) PRIMARY else TEXT), fontWeight = FontWeight.Bold, fontSize = 13.sp), maxLines = 1)
      Text(detail, style = TextStyle(color = ColorProvider(MUTED), fontSize = 11.sp), maxLines = 1)
    }
    for (n in 1..5) {
      Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight().padding(2.dp)) {
        Box(
          modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CELL)).cornerRadius(10.dp)
            .clickable(actionRunCallback<EnergyCallback>(actionParametersOf(VALUE to n))),
          contentAlignment = Alignment.Center,
        ) {
          Text("$n", style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 16.sp))
        }
      }
    }
  }
}

/** The two lines left of the scores: what just happened, or the last check-in's time. */
private fun energyLines(status: String?, latest: WidgetStore.Latest?): Pair<String, String> = when {
  status == null -> "Energy" to (latest?.let { "Last ${clock(it.atMillis)}" } ?: "Tap 1–5")
  status.endsWith(SYNCING) -> status.removeSuffix(SYNCING) to "Uploading…"
  status.endsWith(SYNCED) -> status.removeSuffix(SYNCED) to "✓ ${latest?.let { clock(it.atMillis) } ?: "uploaded"}"
  status.startsWith("Saving") -> status to "Just now"
  else -> "Energy" to status // e.g. "Widget disconnected…"
}

/**
 * Saves an energy check-in. Must return quickly (Android kills a slow broadcast); WorkManager
 * uploads it. The entry is queued first, so it is safe even if the confirmation is cut short.
 */
class EnergyCallback : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val energy = parameters[VALUE]?.takeIf { it in 1..5 } ?: return
    if (WidgetStore.config(context) == null) return
    val now = System.currentTimeMillis()
    WidgetStore.enqueue(context, WidgetStore.checkIn(UUID.randomUUID().toString(), energy, now))
    WidgetStore.setLatest(context, WidgetStore.Latest(energy, now))
    val saving = "Saving $energy…"
    WidgetStore.setStatus(context, saving)
    refreshAllWidgets(context)
    delay(SAVING_MS)
    // A quicker second tap has taken over the text; leave it to that one.
    if (WidgetStore.status(context) == saving) WidgetStore.setStatus(context, "Saved $energy$SYNCING")
    FlushWorker.schedule(context)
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

/**
 * Two cells wide, three tall: a scrolling list of activities, the amount, then three compact
 * buttons that save it with its effect on energy.
 */
@Composable
private fun ActivityContent(context: Context) {
  WidgetStore.revision.collectAsState().value
  val configured = WidgetStore.config(context) != null
  val status = WidgetStore.activityStatus(context)

  Column(modifier = GlanceModifier.fillMaxSize().background(ColorProvider(CARD)).cornerRadius(20.dp).padding(6.dp)) {
    if (!configured) {
      NotEnabled(context, "Moxie activity", status)
      return@Column
    }

    val (activity, value, unit) = currentDraft(context)

    // Activity picker: a scrolling list, since launchers don't allow dropdowns. Takes the space
    // left over, so a taller widget shows more rows.
    LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
      items(ACTIVITIES.size) { index ->
        val item = ACTIVITIES[index]
        val on = item == activity
        Box(modifier = GlanceModifier.fillMaxWidth().padding(vertical = 1.5.dp, horizontal = 2.dp)) {
          Box(
            modifier = GlanceModifier.fillMaxWidth().height(32.dp).background(ColorProvider(if (on) item.color else CELL)).cornerRadius(10.dp)
              .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "pick", ARG to index))),
            contentAlignment = Alignment.CenterStart,
          ) {
            Text(
              item.label,
              modifier = GlanceModifier.padding(horizontal = 10.dp),
              style = TextStyle(color = ColorProvider(if (on) INK else TEXT), fontWeight = FontWeight.Bold, fontSize = 13.sp),
              maxLines = 1,
            )
          }
        }
      }
    }

    // Amount: 1–5 for intensity, otherwise a stepper; tap the amount to switch km/mi.
    Row(modifier = GlanceModifier.fillMaxWidth().height(40.dp).padding(top = 3.dp), verticalAlignment = Alignment.CenterVertically) {
      if (activity.kind == WidgetActivity.Kind.INTENSITY) {
        for (n in 1..5) {
          val on = value.toInt() == n
          Box(modifier = GlanceModifier.defaultWeight().fillMaxHeight().padding(2.dp)) {
            Box(
              modifier = GlanceModifier.fillMaxSize().background(ColorProvider(if (on) activity.color else CELL)).cornerRadius(8.dp)
                .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "set", ARG to n))),
              contentAlignment = Alignment.Center,
            ) {
              Text("$n", style = TextStyle(color = ColorProvider(if (on) INK else TEXT), fontWeight = FontWeight.Bold, fontSize = 14.sp))
            }
          }
        }
      } else {
        StepButton("−", -1)
        val switchable = activity.units.size > 1
        val amount = GlanceModifier.defaultWeight().fillMaxHeight()
        Column(
          modifier = if (switchable) amount.clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "unit", ARG to 0))) else amount,
          verticalAlignment = Alignment.CenterVertically,
          horizontalAlignment = Alignment.CenterHorizontally,
        ) {
          Text(formatValue(activity, value, unit), style = TextStyle(color = ColorProvider(TEXT), fontWeight = FontWeight.Bold, fontSize = 15.sp), maxLines = 1)
          if (switchable) {
            Text(activity.units.joinToString(" ⇄ "), style = TextStyle(color = ColorProvider(MUTED), fontSize = 9.sp), maxLines = 1)
          }
        }
        StepButton("+", 1)
      }
    }

    Text(
      activityLine(status),
      modifier = GlanceModifier.fillMaxWidth().padding(top = 2.dp, start = 3.dp).clickable(actionStartActivity(appIntent(context))),
      style = TextStyle(
        color = ColorProvider(if (status?.startsWith("Sav") == true) PRIMARY else MUTED),
        fontSize = 10.sp,
        fontWeight = FontWeight.Medium,
      ),
      maxLines = 1,
    )
    // Saving needs the activity's effect on energy, so each of these saves with its answer.
    Row(modifier = GlanceModifier.fillMaxWidth().padding(top = 2.dp)) {
      for ((effect, label) in EFFECTS) {
        Box(modifier = GlanceModifier.defaultWeight().padding(horizontal = 1.5.dp)) {
          Box(
            modifier = GlanceModifier.fillMaxWidth().height(30.dp).background(ColorProvider(PRIMARY)).cornerRadius(9.dp)
              .clickable(actionRunCallback<ActivityCallback>(actionParametersOf(OP to "save", ARG to effect))),
            contentAlignment = Alignment.Center,
          ) {
            Text(label, style = TextStyle(color = ColorProvider(INK), fontWeight = FontWeight.Bold, fontSize = 11.sp), maxLines = 1)
          }
        }
      }
    }
  }
}

/** The line above the save buttons: a hint, or what was just saved and whether it's uploaded. */
private fun activityLine(status: String?): String = when {
  status == null -> "Energy after? Tap to save"
  status.endsWith(SYNCING) -> status.removeSuffix(SYNCING) + " · sending"
  status.endsWith(SYNCED) -> status.removeSuffix(SYNCED) + " ✓"
  else -> status
}

/** The activity's effect on energy (-1, 0, 1), with the save button's label. */
private val EFFECTS = listOf(-1 to "↓ Less", 0 to "Same", 1 to "↑ More")

@Composable
private fun StepButton(label: String, direction: Int) {
  Box(modifier = GlanceModifier.width(40.dp).fillMaxHeight().padding(2.dp)) {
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
        if (arg !in -1..1 || WidgetStore.config(context) == null) return
        val now = System.currentTimeMillis()
        WidgetStore.enqueue(context, WidgetStore.activityLog(UUID.randomUUID().toString(), activity.typeId, value, unit, arg, now))
        // As for energy: "Saving…" first, so a repeat save still visibly changes the text.
        val saving = "Saving ${activity.label}…"
        WidgetStore.setActivityStatus(context, saving)
        refreshAllWidgets(context)
        delay(SAVING_MS)
        val effect = when (arg) { 1 -> "↑"; -1 -> "↓"; else -> "=" }
        if (WidgetStore.activityStatus(context) == saving) {
          WidgetStore.setActivityStatus(context, "Saved ${formatValue(activity, value, unit)} $effect$SYNCING")
        }
        FlushWorker.schedule(context)
      }
    }
    refreshAllWidgets(context)
  }
}

class ActivityWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = ActivityWidget()
}
