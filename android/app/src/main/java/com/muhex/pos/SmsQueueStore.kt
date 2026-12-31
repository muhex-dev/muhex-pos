package com.muhex.pos

import android.content.Context
import android.provider.Telephony
import org.json.JSONArray
import org.json.JSONObject

object SmsQueueStore {
    private const val PREFS_NAME = "muhex_sms_queue_prefs"
    private const val KEY_PENDING = "pending_bank_sms_v1"
    private const val MAX_QUEUE_SIZE = 200
    private val lock = Any()

    private val BANK_SENDER_OR_BODY = Regex(
        """\b(telebirr|127|cbe[\s-]*birr|commercial bank of ethiopia|\bcbe\b|awash|bank of abyssinia|\bboa\b|abyssinia|dashen|amole|coop(?:erative)?\s*bank|ebirr|coopay|wegagen|hibret|united bank|zemen|\bnib\b|abay|enat|m-?pesa)\b""",
        RegexOption.IGNORE_CASE
    )

    private val MONEY_VERB = Regex(
        """\b(credited|debited|received|transferred|deposited|deposit\s+of|withdrawn|etb|birr|br\.?\s*\d|ft[0-9a-z]{6,})\b""",
        RegexOption.IGNORE_CASE
    )

    private val PURE_OTP = Regex(
        """\b(otp|verification code|one-time\s*(?:password|code)|login code|security code|do not share)\b""",
        RegexOption.IGNORE_CASE
    )

    /**
     * Privacy filter: keeps ONLY bank/mobile-money transaction alerts.
     * Ignores personal chats and pure OTP/login verification messages.
     */
    fun isBankSms(sender: String, body: String): Boolean {
        val text = body.trim()
        if (text.length < 12) return false
        val hasMoney = MONEY_VERB.containsMatchIn(text)
        if (!hasMoney) return false
        // Skip OTP codes unless they also describe a real credit/debit/transfer
        val hasTxVerb = Regex(
            """\b(credited|debited|you have received|you have transferred|deposited|withdrawn|ft[0-9a-z]{6,})\b""",
            RegexOption.IGNORE_CASE
        ).containsMatchIn(text)
        if (PURE_OTP.containsMatchIn(text) && !hasTxVerb) return false
        return BANK_SENDER_OR_BODY.containsMatchIn("$sender $text") || hasTxVerb
    }

    fun enqueue(context: Context, sender: String, body: String, ts: Long) {
        if (!isBankSms(sender, body)) return
        synchronized(lock) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val arr = try {
                JSONArray(prefs.getString(KEY_PENDING, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }

            // Avoid duplicate adjacent/existing identical body inside queue
            val norm = body.trim().replace(Regex("\\s+"), " ")
            for (i in 0 until arr.length()) {
                val existing = arr.optJSONObject(i) ?: continue
                if (existing.optString("body") == norm) return
            }

            val item = JSONObject().apply {
                put("sender", sender.trim())
                put("body", norm)
                put("ts", ts)
            }
            arr.put(item)

            // Keep most recent MAX_QUEUE_SIZE entries if app stays closed for months
            val trimmed = if (arr.length() > MAX_QUEUE_SIZE) {
                JSONArray().apply {
                    for (i in (arr.length() - MAX_QUEUE_SIZE) until arr.length()) {
                        put(arr.get(i))
                    }
                }
            } else {
                arr
            }

            prefs.edit().putString(KEY_PENDING, trimmed.toString()).commit()
        }
    }

    fun peekAllJson(context: Context): String {
        synchronized(lock) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            return prefs.getString(KEY_PENDING, "[]") ?: "[]"
        }
    }

    fun clear(context: Context) {
        synchronized(lock) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit().remove(KEY_PENDING).commit()
        }
    }

    /**
     * Reads recent bank SMS directly from the Android SMS inbox (last `daysBack` days).
     * Requires READ_SMS permission. Never returns personal messages.
     */
    fun scanInboxJson(context: Context, daysBack: Int): String {
        val safeDays = daysBack.coerceIn(1, 90)
        val cutoffTs = System.currentTimeMillis() - (safeDays.toLong() * 86_400_000L)
        val results = JSONArray()
        val projection = arrayOf(
            Telephony.Sms.ADDRESS,
            Telephony.Sms.BODY,
            Telephony.Sms.DATE
        )
        val selection = "${Telephony.Sms.DATE} >= ?"
        val args = arrayOf(cutoffTs.toString())

        context.contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI,
            projection,
            selection,
            args,
            "${Telephony.Sms.DATE} DESC"
        )?.use { cursor ->
            val addrIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
            val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
            val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
            var count = 0
            while (cursor.moveToNext() && count < 300) {
                val sender = if (addrIdx >= 0) cursor.getString(addrIdx) ?: "" else ""
                val body = if (bodyIdx >= 0) cursor.getString(bodyIdx) ?: "" else ""
                val date = if (dateIdx >= 0) cursor.getLong(dateIdx) else System.currentTimeMillis()
                if (isBankSms(sender, body)) {
                    results.put(
                        JSONObject().apply {
                            put("sender", sender.trim())
                            put("body", body.trim().replace(Regex("\\s+"), " "))
                            put("ts", date)
                        }
                    )
                    count++
                }
            }
        }
        return results.toString()
    }
}
