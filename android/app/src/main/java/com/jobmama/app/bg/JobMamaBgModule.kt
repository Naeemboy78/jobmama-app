package com.jobmama.app.bg

import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.concurrent.Executors

class JobMamaBgModule(private val reactCtx: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactCtx) {

    private val pdfExecutor = Executors.newSingleThreadExecutor()

    override fun getName(): String = "JobMamaBg"

    @ReactMethod
    fun syncUserContext(
        token: String?,
        district: String?,
        eduKeywords: String?,
        alertMode: String?,
        alertSector: String?
    ) {
        val prefs = reactCtx.getSharedPreferences(
            JobMamaNotificationHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val cleanSector = when (alertSector?.lowercase()) {
            "govt", "private", "both" -> alertSector.lowercase()
            else -> "both"
        }
        prefs.edit()
            .putString("auth_token", token ?: "")
            .putString("user_district", district ?: "")
            .putString("user_edu_keywords", eduKeywords ?: "")
            .putString("alert_mode", alertMode ?: "both")
            .putString("alert_sector", cleanSector)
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

    @ReactMethod
    fun downloadWatermarkedPdf(
        sourceUrl: String?,
        title: String?,
        authToken: String?,
        base64Data: String?,
        promise: Promise
    ) {
        pdfExecutor.execute {
            try {
                val res = JobMamaPdfExporter.exportCircularOrImagePdf(
                    context = reactCtx.applicationContext,
                    sourceUrl = sourceUrl,
                    title = title ?: "JobMama_Circular",
                    authToken = authToken,
                    base64Data = base64Data
                )
                val map = Arguments.createMap().apply {
                    putString("fileName", res.fileName)
                    putString("uri", res.uriString)
                    putString("displayPath", res.displayPath)
                    putInt("pageCount", res.pageCount)
                }
                promise.resolve(map)
            } catch (t: Throwable) {
                promise.reject("PDF_EXPORT_ERR", t.message ?: "পিডিএফ ডাউনলোড করা যায়নি।", t)
            }
        }
    }

    @ReactMethod
    fun downloadWatermarkedExamPdf(paperJson: String, promise: Promise) {
        pdfExecutor.execute {
            try {
                val res = JobMamaPdfExporter.exportExamPaperPdf(
                    context = reactCtx.applicationContext,
                    paperJson = paperJson
                )
                val map = Arguments.createMap().apply {
                    putString("fileName", res.fileName)
                    putString("uri", res.uriString)
                    putString("displayPath", res.displayPath)
                    putInt("pageCount", res.pageCount)
                }
                promise.resolve(map)
            } catch (t: Throwable) {
                promise.reject("EXAM_PDF_EXPORT_ERR", t.message ?: "প্রশ্নপত্র পিডিএফ তৈরি করা যায়নি।", t)
            }
        }
    }

    @ReactMethod
    fun openSavedPdf(uriString: String, promise: Promise) {
        try {
            val ok = JobMamaPdfExporter.openSavedPdf(reactCtx.applicationContext, uriString)
            promise.resolve(ok)
        } catch (_: Throwable) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun showInterstitialIfReady(promise: Promise) {
        try {
            val shown = JobMamaAdsManager.showInterstitialIfReady(reactCtx.currentActivity)
            promise.resolve(shown)
        } catch (_: Throwable) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun showRewardedAd(promise: Promise) {
        try {
            JobMamaAdsManager.showRewardedAd(reactCtx.currentActivity) { earned, amount, err ->
                val map = Arguments.createMap().apply {
                    putBoolean("earned", earned)
                    putInt("amount", amount)
                    if (!err.isNullOrBlank()) putString("error", err)
                }
                promise.resolve(map)
            }
        } catch (t: Throwable) {
            val map = Arguments.createMap().apply {
                putBoolean("earned", false)
                putInt("amount", 0)
                putString("error", t.message ?: "অ্যাড চালু করা যায়নি।")
            }
            promise.resolve(map)
        }
    }
}

class JobMamaBgPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(JobMamaBgModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return listOf(JobMamaBannerViewManager())
    }
}
