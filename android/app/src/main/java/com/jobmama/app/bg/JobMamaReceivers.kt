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
 * Fires at Morning (09:00), Afternoon (14:30), and Evening (20:30) every day
 * even when the app has never been opened since installation or reboot.
 */
class JobMamaDailyAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val slotCode = intent?.getIntExtra("slotCode", 9101) ?: 9101
        val appCtx = context.applicationContext
        JobMamaNotificationHelper.deliverScheduledDailyDigest(appCtx, slotCode)
        JobMamaNotificationHelper.triggerImmediateBackgroundSync(appCtx)
    }
}
