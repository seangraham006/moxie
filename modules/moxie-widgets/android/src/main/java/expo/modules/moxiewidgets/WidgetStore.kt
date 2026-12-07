package expo.modules.moxiewidgets

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** AES-GCM with a non-exportable Android Keystore key, so stored secrets are useless if copied off the device. */
internal object SecretBox {
  private const val ALIAS = "moxie_widget_key"
  private const val PROVIDER = "AndroidKeyStore"

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER)
    generator.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build()
    )
    return generator.generateKey()
  }

  fun encrypt(plain: String): String {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
    val bytes = cipher.iv + cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  fun decrypt(encoded: String): String? = runCatching {
    val bytes = Base64.decode(encoded, Base64.NO_WRAP)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
    String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
  }.getOrNull()
}

/**
 * Everything the widgets need, kept apart from the React Native app state: the widget token,
 * the half-entered selections, the latest score and a queue of entries waiting to be uploaded.
 */
internal object WidgetStore {
  private const val PREFS = "moxie_widgets"

  /**
   * Bumped whenever the widgets should redraw. Glance only recomposes a running widget when
   * Compose state it reads changes, and these values live in SharedPreferences, which it can't
   * observe, so the widgets read this counter to know when to re-read them.
   */
  val revision = kotlinx.coroutines.flow.MutableStateFlow(0L)

  data class Config(val apiUrl: String, val tokenId: String, val token: String)
  data class Latest(val energy: Int, val atMillis: Long)
  /** A queued POST to the API; [body] excludes client_id and recorded_at, which are added when sending. */
  data class Pending(val clientId: String, val path: String, val body: org.json.JSONObject, val atMillis: Long)

  fun checkIn(clientId: String, energy: Int, atMillis: Long) =
    Pending(clientId, "/check-ins", org.json.JSONObject().put("energy", energy), atMillis)

  /** [energyEffect]: -1 the activity lowered energy, 0 no difference, 1 raised it. */
  fun activityLog(clientId: String, typeId: String, value: Double, unit: String, energyEffect: Int, atMillis: Long) =
    Pending(
      clientId,
      "/activity-logs",
      org.json.JSONObject().put("activity_type_id", typeId).put("value", value).put("unit", unit)
        .put("energy_effect", energyEffect),
      atMillis,
    )

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun config(context: Context): Config? {
    val p = prefs(context)
    val url = p.getString("api_url", null) ?: return null
    val id = p.getString("token_id", null) ?: return null
    val token = p.getString("token", null)?.let(SecretBox::decrypt) ?: return null
    return Config(url, id, token)
  }

  @Synchronized
  fun saveConfig(context: Context, apiUrl: String, tokenId: String, token: String) {
    prefs(context).edit()
      .putBoolean("wanted", true)
      .putString("api_url", apiUrl)
      .putString("token_id", tokenId)
      .putString("token", SecretBox.encrypt(token))
      .apply()
  }

  /**
   * Whether the user switched the widgets on (and hasn't switched them off or signed out). Unlike
   * the credential, this survives the server rejecting the key, so the app can quietly issue a
   * new one instead of the setting appearing to forget itself.
   */
  @Synchronized
  fun wanted(context: Context): Boolean = prefs(context).getBoolean("wanted", false)

  /** Removes the credential only (e.g. after the server rejected it) and keeps queued data. */
  @Synchronized
  fun clearCredential(context: Context) {
    prefs(context).edit().remove("api_url").remove("token_id").remove("token").apply()
  }

  /** Signing out removes everything personal, including unsent check-ins. */
  @Synchronized
  fun clearAll(context: Context) {
    prefs(context).edit().clear().apply()
  }

  /** The activity widget's current choice: which activity, the value being entered and the unit. */
  data class ActivityDraft(val index: Int, val value: Double?, val unit: String?)

  @Synchronized
  fun activityDraft(context: Context): ActivityDraft {
    val p = prefs(context)
    val value = if (p.contains("act_value")) p.getFloat("act_value", 0f).toDouble() else null
    return ActivityDraft(p.getInt("act_index", 0), value, p.getString("act_unit", null))
  }

  @Synchronized
  fun setActivityDraft(context: Context, draft: ActivityDraft) {
    prefs(context).edit().apply {
      putInt("act_index", draft.index)
      if (draft.value == null) remove("act_value") else putFloat("act_value", draft.value.toFloat())
      if (draft.unit == null) remove("act_unit") else putString("act_unit", draft.unit)
    }.apply()
  }

  @Synchronized
  fun activityStatus(context: Context): String? = prefs(context).getString("act_status", null)

  @Synchronized
  fun setActivityStatus(context: Context, status: String?) {
    prefs(context).edit().apply { if (status == null) remove("act_status") else putString("act_status", status) }.apply()
  }

  @Synchronized
  fun latest(context: Context): Latest? {
    val p = prefs(context)
    val at = p.getLong("latest_at", 0)
    if (at == 0L) return null
    // Builds before energy stored mental fatigue (5 = exhausted), the same scale reversed.
    val energy = if (p.contains("latest_energy")) p.getInt("latest_energy", 0) else 6 - p.getInt("latest_fatigue", 6)
    return Latest(energy, at)
  }

  @Synchronized
  fun setLatest(context: Context, latest: Latest, onlyIfNewer: Boolean = false) {
    if (onlyIfNewer && (latest(context)?.atMillis ?: 0) >= latest.atMillis) return
    prefs(context).edit()
      .putInt("latest_energy", latest.energy)
      // Left by builds that also asked for mood, or for mental fatigue.
      .remove("latest_mood").remove("latest_fatigue").remove("sel_mood").remove("sel_energy").remove("sel_fatigue")
      .putLong("latest_at", latest.atMillis)
      .apply()
  }

  @Synchronized
  fun status(context: Context): String? = prefs(context).getString("status", null)

  @Synchronized
  fun setStatus(context: Context, status: String?) {
    prefs(context).edit().apply { if (status == null) remove("status") else putString("status", status) }.apply()
  }

  @Synchronized
  fun pending(context: Context): List<Pending> {
    val raw = prefs(context).getString("pending", null) ?: return emptyList()
    return runCatching {
      val array = org.json.JSONArray(raw)
      (0 until array.length()).map {
        val o = array.getJSONObject(it)
        if (o.has("path")) {
          Pending(o.getString("id"), o.getString("path"), o.getJSONObject("body"), o.getLong("at"))
        } else {
          // Queue entries written before activity logging existed were always check-ins, and
          // recorded mental fatigue, the reverse of energy.
          checkIn(o.getString("id"), 6 - o.getInt("fatigue"), o.getLong("at"))
        }
      }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  private fun savePending(context: Context, items: List<Pending>) {
    val array = org.json.JSONArray()
    items.forEach {
      array.put(
        org.json.JSONObject().put("id", it.clientId).put("path", it.path).put("body", it.body).put("at", it.atMillis)
      )
    }
    prefs(context).edit().putString("pending", array.toString()).apply()
  }

  @Synchronized
  fun enqueue(context: Context, item: Pending) = savePending(context, pending(context) + item)

  @Synchronized
  fun remove(context: Context, clientId: String) =
    savePending(context, pending(context).filterNot { it.clientId == clientId })
}
