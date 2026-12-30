package com.jobmama.app.bg

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.jobmama.app.MainActivity
import com.jobmama.app.R
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.concurrent.TimeUnit

object JobMamaNotificationHelper {
    const val PREFS_NAME = "jobmama_bg_prefs_v1"
    const val CHANNEL_CIRCULARS = "jobmama-alerts-v2"
    const val CHANNEL_DAILY = "jobmama-daily-digest-v1"
    const val API_BASE = "https://chakri-sathi-api.chakri-sathi-web.workers.dev"
    private const val BRAND_COLOR = 0xFF155EEF.toInt()

    private const val WORK_SYNC_NAME = "jobmama_periodic_circular_sync"
    private const val WORK_OFFLINE_DAILY_NAME = "jobmama_periodic_daily_digest"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val mainChannel = NotificationChannel(
            CHANNEL_CIRCULARS,
            "JobMama নিয়োগ বিজ্ঞপ্তি ও প্রশ্ন PDF",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "আপনার যোগ্যতার নতুন চাকরির সার্কুলার ও সাম্প্রতিক পরীক্ষার প্রশ্ন PDF অ্যালার্ট"
            enableLights(true)
            lightColor = Color.parseColor("#155EEF")
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 220, 140, 220)
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }

        val dailyChannel = NotificationChannel(
            CHANNEL_DAILY,
            "JobMama দৈনিক প্রস্তুতি ও ডেডলাইন রিমাইন্ডার",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "প্রতিদিনের নতুন সার্কুলার সংকলন, আবেদনের শেষ তারিখ ও Live MCQ রিমাইন্ডার"
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }

        nm.createNotificationChannel(mainChannel)
        nm.createNotificationChannel(dailyChannel)
    }

    fun hasPostPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
    }

    private fun buildDeepLinkPendingIntent(
        context: Context,
        requestCode: Int,
        targetType: String,
        targetValue: String
    ): PendingIntent {
        val uri = Uri.parse("jobmama://notify")
            .buildUpon()
            .appendQueryParameter("type", targetType)
            .appendQueryParameter("target", targetValue)
            .build()

        val intent = Intent(Intent.ACTION_VIEW, uri, context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or
            (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
        return PendingIntent.getActivity(context, requestCode, intent, piFlags)
    }

    /**
     * Posts a clean, editorial, branded Android notification card with BigTextStyle,
     * monochrome status-bar icon, full-color emblem, category subText, and action button.
     */
    fun showStyledNotification(
        context: Context,
        notifId: Int,
        categoryBadge: String,
        cleanTitle: String,
        cleanBody: String,
        actionLabel: String,
        targetType: String,
        targetValue: String,
        highPriority: Boolean = true,
        recordInInbox: Boolean = true
    ) {
        ensureChannels(context)
        if (!hasPostPermission(context)) return

        val safeTitle = cleanTitle
            .replace(Regex("^[\\p{So}\\p{Cn}\\s]+"), "")
            .trim()
            .ifEmpty { "নতুন নিয়োগ ও প্রস্তুতি আপডেট" }
        val safeBody = cleanBody.trim()

        if (recordInInbox) {
            appendInboxRecord(context, safeTitle, safeBody, categoryBadge, targetType, targetValue)
        }

        val contentIntent = buildDeepLinkPendingIntent(context, notifId, targetType, targetValue)
        val actionIntent = buildDeepLinkPendingIntent(context, notifId + 10000, targetType, targetValue)
        val largeBitmap = try {
            BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
        } catch (_: Throwable) {
            null
        }

        val channelId = if (highPriority) CHANNEL_CIRCULARS else CHANNEL_DAILY
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_jobmama)
            .setColor(BRAND_COLOR)
            .setSubText(categoryBadge)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(safeTitle)
                    .bigText(safeBody)
                    .setSummaryText(categoryBadge)
            )
            .setContentIntent(contentIntent)
            .setAutoCancel(true)
            .setShowWhen(true)
            .setWhen(System.currentTimeMillis())
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(
                if (highPriority) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
            )
            .addAction(0, actionLabel, actionIntent)

        if (largeBitmap != null) {
            builder.setLargeIcon(largeBitmap)
        }

        try {
            NotificationManagerCompat.from(context).notify(notifId, builder.build())
        } catch (_: SecurityException) {
            // Permission revoked externally
        }
    }

    private fun appendInboxRecord(
        context: Context,
        title: String,
        body: String,
        badge: String,
        targetType: String,
        targetValue: String
    ) {
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString("bg_inbox_history", "[]") ?: "[]"
            val arr = JSONArray(raw)
            val next = JSONArray()
            val item = JSONObject().apply {
                put("id", "bg_${System.currentTimeMillis()}_${targetValue.hashCode()}")
                put("title", title)
                put("body", body)
                put("badge", badge)
                put("targetType", targetType)
                put("targetValue", targetValue)
                put("createdAt", System.currentTimeMillis() / 1000)
            }
            next.put(item)
            val limit = minOf(arr.length(), 49)
            for (i in 0 until limit) {
                next.put(arr.getJSONObject(i))
            }
            prefs.edit().putString("bg_inbox_history", next.toString()).apply()
        } catch (_: Throwable) {
            // Ignore malformed JSON
        }
    }

    fun consumeInboxHistoryJson(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString("bg_inbox_history", "[]") ?: "[]"
        prefs.edit().putString("bg_inbox_history", "[]").apply()
        return raw
    }

    /**
     * Schedules ONLY periodic online circular source polling via WorkManager (survives app kill & reboot).
     * Explicitly cancels all legacy daily digest workers and repeating alarms so the user is NEVER
     * spammed throughout the day — notifications fire ONLY when a genuinely NEW circular is detected!
     */
    fun scheduleAllBackgroundTasks(context: Context) {
        ensureChannels(context)
        cancelLegacyDailyAlarms(context)
        try {
            val wm = WorkManager.getInstance(context)

            // Cancel legacy offline daily digest worker from older APK versions
            wm.cancelUniqueWork(WORK_OFFLINE_DAILY_NAME)

            val netConstraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val syncWork = PeriodicWorkRequestBuilder<JobMamaSyncWorker>(2, TimeUnit.HOURS)
                .setConstraints(netConstraints)
                .setInitialDelay(15, TimeUnit.MINUTES)
                .build()

            wm.enqueueUniquePeriodicWork(
                WORK_SYNC_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                syncWork
            )
        } catch (_: Throwable) {
            // WorkManager safeguard
        }
    }

    fun triggerImmediateBackgroundSync(context: Context) {
        try {
            val netConstraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val once = OneTimeWorkRequestBuilder<JobMamaSyncWorker>()
                .setConstraints(netConstraints)
                .build()
            WorkManager.getInstance(context).enqueue(once)
        } catch (_: Throwable) {
            // Ignore
        }
    }

    fun cancelLegacyDailyAlarms(context: Context) {
        try {
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val flags = PendingIntent.FLAG_NO_CREATE or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
            for (reqCode in listOf(9101, 9102, 9103)) {
                val intent = Intent(context, JobMamaDailyAlarmReceiver::class.java).apply {
                    putExtra("slotCode", reqCode)
                }
                val existing = PendingIntent.getBroadcast(context, reqCode, intent, flags)
                if (existing != null) {
                    am.cancel(existing)
                    existing.cancel()
                }
            }
        } catch (_: Throwable) {
            // AlarmManager safeguard
        }
    }

    /**
     * Legacy no-op kept only for binary compatibility with older broadcasts.
     * Notifications now fire strictly when a brand-new circular is detected from the live source.
     */
    fun deliverScheduledDailyDigest(context: Context, @Suppress("UNUSED_PARAMETER") slotCode: Int) {
        cancelLegacyDailyAlarms(context)
    }
}
