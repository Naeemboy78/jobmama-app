package com.jobmama.app.bg

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Restores all background WorkManager jobs and daily AlarmManager slots automatically
 * whenever the phone boots up or the app APK is updated — without the user opening the app!
 */
class JobMamaBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (
            action == Intent.ACTION_BOOT_COMPLETED ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == "android.intent.action.QUICKBOOT_POWERON"
        ) {
            JobMamaNotificationHelper.scheduleAllBackgroundTasks(context.applicationContext)
            JobMamaNotificationHelper.triggerImmediateBackgroundSync(context.applicationContext)
        }
    }
}

/**
 * Legacy alarm receiver kept as a safe no-op that cancels its own old alarm slots.
 * Notifications are now triggered strictly when JobMamaSyncWorker detects a brand-new circular.
 */
class JobMamaDailyAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        JobMamaNotificationHelper.cancelLegacyDailyAlarms(context.applicationContext)
    }
}
