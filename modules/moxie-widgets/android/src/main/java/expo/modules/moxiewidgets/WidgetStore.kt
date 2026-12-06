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
 * the half-entered selection, the latest score and a queue of check-ins waiting to be uploaded.
 */
internal object WidgetStore {
  private const val PREFS = "moxie_widgets"

  data class Config(val apiUrl: String, val tokenId: String, val token: String)
  data class Latest(val mood: Int, val fatigue: Int, val atMillis: Long)
  data class Pending(val clientId: String, val mood: Int, val fatigue: Int, val atMillis: Long)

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
      .putString("api_url", apiUrl)
      .putString("token_id", tokenId)
      .putString("token", SecretBox.encrypt(token))
      .apply()
  }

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

  @Synchronized
  fun selection(context: Context): Pair<Int?, Int?> {
    val p = prefs(context)
    return Pair(p.getInt("sel_mood", 0).takeIf { it > 0 }, p.getInt("sel_fatigue", 0).takeIf { it > 0 })
  }

  @Synchronized
  fun select(context: Context, kind: String, value: Int) {
    prefs(context).edit().putInt(if (kind == "mood") "sel_mood" else "sel_fatigue", value).apply()
  }

  @Synchronized
  fun clearSelection(context: Context) {
    prefs(context).edit().remove("sel_mood").remove("sel_fatigue").apply()
  }

  @Synchronized
  fun latest(context: Context): Latest? {
    val p = prefs(context)
    val at = p.getLong("latest_at", 0)
    if (at == 0L) return null
    return Latest(p.getInt("latest_mood", 0), p.getInt("latest_fatigue", 0), at)
  }

  @Synchronized
  fun setLatest(context: Context, latest: Latest, onlyIfNewer: Boolean = false) {
    if (onlyIfNewer && (latest(context)?.atMillis ?: 0) >= latest.atMillis) return
    prefs(context).edit()
      .putInt("latest_mood", latest.mood)
      .putInt("latest_fatigue", latest.fatigue)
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
        Pending(o.getString("id"), o.getInt("mood"), o.getInt("fatigue"), o.getLong("at"))
      }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  private fun savePending(context: Context, items: List<Pending>) {
    val array = org.json.JSONArray()
    items.forEach {
      array.put(
        org.json.JSONObject().put("id", it.clientId).put("mood", it.mood).put("fatigue", it.fatigue).put("at", it.atMillis)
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
