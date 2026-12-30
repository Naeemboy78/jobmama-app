package com.jobmama.app.bg

import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class JobMamaBgModule(private val reactCtx: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactCtx) {

    override fun getName(): String = "JobMamaBg"

    @ReactMethod
    fun syncUserContext(
        token: String?,
        district: String?,
        eduKeywords: String?,
        alertMode: String?
    ) {
        val prefs = reactCtx.getSharedPreferences(
            JobMamaNotificationHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        prefs.edit()
            .putString("auth_token", token ?: "")
            .putString("user_district", district ?: "")
            .putString("user_edu_keywords", eduKeywords ?: "")
            .putString("alert_mode", alertMode ?: "both")
            .apply()

        JobMamaNotificationHelper.scheduleAllBackgroundTasks(reactCtx.applicationContext)
    }

    @ReactMethod
    fun showStyledAlert(
        badge: String,
        title: String,
        body: String,
        actionLabel: String,
        targetType: String,
        targetValue: String,
        promise: Promise
    ) {
        try {
            val id = 6000 + ((title.hashCode() xor targetValue.hashCode()) and 0xFFF)
            JobMamaNotificationHelper.showStyledNotification(
                context = reactCtx.applicationContext,
                notifId = id,
                categoryBadge = badge.ifBlank { "নিয়োগ ও প্রস্তুতি আপডেট" },
                cleanTitle = title,
                cleanBody = body,
                actionLabel = actionLabel.ifBlank { "বিস্তারিত দেখুন" },
                targetType = targetType,
                targetValue = targetValue,
                highPriority = true,
                recordInInbox = false // JS already adds directly to React state
            )
            promise.resolve(true)
        } catch (t: Throwable) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun consumeBackgroundHistory(promise: Promise) {
        try {
            val json = JobMamaNotificationHelper.consumeInboxHistoryJson(reactCtx.applicationContext)
            promise.resolve(json)
        } catch (_: Throwable) {
            promise.resolve("[]")
        }
    }
}

class JobMamaBgPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(JobMamaBgModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return emptyList()
    }
}
