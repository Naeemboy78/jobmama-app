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
     * Schedules:
     * 1) Periodic online circular sync via WorkManager (every 3 hours, survives app kill & reboot)
     * 2) Periodic offline-capable daily reminder Worker (every 6 hours, ensures 2-3 helpful daily alerts even without opening app)
     * 3) Daily Morning (09:00), Afternoon (14:30), and Evening (20:30) inexact repeating alarms
     */
    fun scheduleAllBackgroundTasks(context: Context) {
        ensureChannels(context)
        try {
            val wm = WorkManager.getInstance(context)

            val netConstraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val syncWork = PeriodicWorkRequestBuilder<JobMamaSyncWorker>(3, TimeUnit.HOURS)
                .setConstraints(netConstraints)
                .setInitialDelay(20, TimeUnit.MINUTES)
                .build()

            wm.enqueueUniquePeriodicWork(
                WORK_SYNC_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                syncWork
            )

            val offlineDigestWork = PeriodicWorkRequestBuilder<JobMamaDailyDigestWorker>(6, TimeUnit.HOURS)
                .setInitialDelay(90, TimeUnit.MINUTES)
                .build()

            wm.enqueueUniquePeriodicWork(
                WORK_OFFLINE_DAILY_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                offlineDigestWork
            )
        } catch (_: Throwable) {
            // WorkManager safeguard
        }

        scheduleDailySlotAlarms(context)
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

    fun scheduleDailySlotAlarms(context: Context) {
        try {
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val slots = listOf(
                Triple(9101, 9, 0),    // 09:00 AM — Morning circulars & newspaper
                Triple(9102, 14, 30),  // 02:30 PM — Afternoon Live MCQ & Academy practice
                Triple(9103, 20, 30)   // 08:30 PM — Evening deadline & recent exam PDF check
            )
            for ((reqCode, hour, minute) in slots) {
                val intent = Intent(context, JobMamaDailyAlarmReceiver::class.java).apply {
                    putExtra("slotCode", reqCode)
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
                val pi = PendingIntent.getBroadcast(context, reqCode, intent, flags)

                val cal = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, hour)
                    set(Calendar.MINUTE, minute)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                    if (timeInMillis <= System.currentTimeMillis() + 30_000L) {
                        add(Calendar.DAY_OF_YEAR, 1)
                    }
                }
                am.setInexactRepeating(
                    AlarmManager.RTC_WAKEUP,
                    cal.timeInMillis,
                    AlarmManager.INTERVAL_DAY,
                    pi
                )
            }
        } catch (_: Throwable) {
            // AlarmManager safeguard
        }
    }

    fun deliverScheduledDailyDigest(context: Context, slotCode: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val cal = Calendar.getInstance()
        val hour = cal.get(Calendar.HOUR_OF_DAY)
        if (hour < 7 || hour >= 23) return

        val dayKey = "${cal.get(Calendar.YEAR)}-${cal.get(Calendar.DAY_OF_YEAR)}-$slotCode"
        if (prefs.getString("last_slot_fired_$slotCode", "") == dayKey) return
        prefs.edit().putString("last_slot_fired_$slotCode", dayKey).apply()

        val dayOfYear = cal.get(Calendar.DAY_OF_YEAR)
        when (slotCode) {
            9101 -> {
                val titles = listOf(
                    "আজকের নতুন চাকরির সার্কুলার ও দৈনিক পত্রিকা প্রস্তুত",
                    "সরকারি ও ব্যাংক নিয়োগের নতুন বিজ্ঞপ্তি যুক্ত হয়েছে",
                    "সকালের ক্যারিয়ার ব্রিফিং ও আজকের জাতীয় দৈনিক পত্রিকা"
                )
                val bodies = listOf(
                    "আপনার শিক্ষাগত যোগ্যতার নতুন নিয়োগ বিজ্ঞপ্তি এবং আজকের ই-পেপার অ্যাপের ভেতরেই এইচডি পিডিএফে পড়ুন।",
                    "নতুন প্রকাশিত মন্ত্রণালয়, অধিদপ্তর ও ব্যাংকের মূল পিডিএফ সার্কুলার যাচাই করে নিন।",
                    "আজকের নতুন চাকরির তালিকা ও সাম্প্রতিক সাধারণ জ্ঞানের শিরোনাম দেখে দিন শুরু করুন।"
                )
                val i = dayOfYear % titles.size
                showStyledNotification(
                    context = context,
                    notifId = 8101,
                    categoryBadge = "সকালের নিয়োগ ব্রিফিং",
                    cleanTitle = titles[i],
                    cleanBody = bodies[i],
                    actionLabel = "সার্কুলার দেখুন",
                    targetType = "tab",
                    targetValue = "jobs",
                    highPriority = false
                )
            }
            9102 -> {
                val examIds = listOf(
                    "bcs_46_prelim_pdf" to "৪৬তম বিসিএস প্রিলিমিনারি প্রশ্ন ও সমাধান PDF",
                    "primary_teacher_recent_pdf" to "প্রাথমিক সহকারী শিক্ষক নিয়োগ প্রশ্ন ও সমাধান PDF",
                    "ntrca_18_prelim_pdf" to "১৮তম এনটিআরসিএ শিক্ষক নিবন্ধন প্রশ্ন ও সমাধান PDF",
                    "combined_9_bank_pdf" to "সমন্বিত ৯ ব্যাংক অফিসার নিয়োগ প্রশ্ন ও সমাধান PDF",
                    "bb_ad_recent_pdf" to "বাংলাদেশ ব্যাংক AD নিয়োগ প্রশ্ন ও সমাধান PDF",
                    "ministry_railway_recent_pdf" to "মন্ত্রণালয় ও রেলওয়ে নিয়োগ প্রশ্ন ও সমাধান PDF"
                )
                if (dayOfYear % 2 == 0) {
                    val pick = examIds[(dayOfYear / 2) % examIds.size]
                    showStyledNotification(
                        context = context,
                        notifId = 8102,
                        categoryBadge = "সাম্প্রতিক পরীক্ষার প্রশ্ন PDF",
                        cleanTitle = pick.second,
                        cleanBody = "অনুষ্ঠিত পরীক্ষার প্রশ্নপত্র ও নির্ভুল ব্যাখ্যাসহ সমাধান অ্যাপের ভেতরে পিডিএফ আকারে পড়ে প্রস্তুতি যাচাই করুন।",
                        actionLabel = "প্রশ্ন PDF খুলুন",
                        targetType = "exam_pdf",
                        targetValue = pick.first,
                        highPriority = true
                    )
                } else {
                    showStyledNotification(
                        context = context,
                        notifId = 8102,
                        categoryBadge = "Live MCQ ও মেধাতালিকা",
                        cleanTitle = "আজকের টপিকভিত্তিক Live MCQ পরীক্ষায় অংশ নিন",
                        cleanBody = "১৫ মিনিটের একটি সংক্ষিপ্ত OMR মডেল টেস্ট দিয়ে আপনার বিষয়ের টপ স্কোরার মেধাতালিকায় নিজের অবস্থান দেখুন।",
                        actionLabel = "পরীক্ষা শুরু করুন",
                        targetType = "tab",
                        targetValue = "practice",
                        highPriority = false
                    )
                }
            }
            else -> {
                showStyledNotification(
                    context = context,
                    notifId = 8103,
                    categoryBadge = "ডেডলাইন ও একাডেমি রিমাইন্ডার",
                    cleanTitle = "আসন্ন আবেদনের শেষ সময় ও প্রস্তুতির রিমাইন্ডার",
                    cleanBody = "আগামী ৭ দিনে আবেদনের সময় শেষ হচ্ছে এমন গুরুত্বপূর্ণ সরকারি ও ব্যাংক সার্কুলারগুলো মিস না করতে একবার দেখে নিন।",
                    actionLabel = "ডেডলাইন দেখুন",
                    targetType = "tab",
                    targetValue = "deadlines",
                    highPriority = false
                )
            }
        }
    }
}
