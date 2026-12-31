package com.muhex.pos

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        // Combine multipart SMS segments from the same broadcast into one full message
        val grouped = LinkedHashMap<String, StringBuilder>()
        var lastTs = System.currentTimeMillis()
        for (msg in messages) {
            val sender = msg.displayOriginatingAddress ?: msg.originatingAddress ?: ""
            val body = msg.messageBody ?: ""
            if (msg.timestampMillis > 0) lastTs = msg.timestampMillis
            grouped.getOrPut(sender) { StringBuilder() }.append(body)
        }

        var queuedAny = false
        for ((sender, sb) in grouped) {
            val fullBody = sb.toString()
            if (SmsQueueStore.isBankSms(sender, fullBody)) {
                SmsQueueStore.enqueue(context.applicationContext, sender, fullBody, lastTs)
                queuedAny = true
            }
        }

        if (queuedAny) {
            MainActivity.notifyIncomingSms()
        }
    }
}
