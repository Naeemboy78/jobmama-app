package com.jobmama.app.bg

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import java.util.concurrent.atomic.AtomicBoolean

object JobMamaAdsManager {
    const val BANNER_UNIT_ID = "ca-app-pub-3629948899259992/9198336034"
    const val INTERSTITIAL_UNIT_ID = "ca-app-pub-3629948899259992/5599727170"

    // User-friendly cooldown: at most 1 interstitial every 3 minutes
    private const val INTERSTITIAL_COOLDOWN_MS = 180_000L

    private val initialized = AtomicBoolean(false)
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var interstitialAd: InterstitialAd? = null

    @Volatile
    private var loadingInterstitial = false

    @Volatile
    private var lastShownAtMs = 0L

    fun initialize(context: Context) {
        if (!initialized.compareAndSet(false, true)) return
        val appCtx = context.applicationContext
        mainHandler.post {
            try {
                MobileAds.initialize(appCtx) {
                    preloadInterstitial(appCtx)
                }
            } catch (_: Throwable) {
                initialized.set(false)
            }
        }
    }

    fun preloadInterstitial(context: Context) {
        val appCtx = context.applicationContext
        if (interstitialAd != null || loadingInterstitial) return
        loadingInterstitial = true
        mainHandler.post {
            try {
                val req = AdRequest.Builder().build()
                InterstitialAd.load(
                    appCtx,
                    INTERSTITIAL_UNIT_ID,
                    req,
                    object : InterstitialAdLoadCallback() {
                        override fun onAdLoaded(ad: InterstitialAd) {
                            loadingInterstitial = false
                            interstitialAd = ad
                        }

                        override fun onAdFailedToLoad(err: LoadAdError) {
                            loadingInterstitial = false
                            interstitialAd = null
                        }
                    }
                )
            } catch (_: Throwable) {
                loadingInterstitial = false
            }
        }
    }

    fun showInterstitialIfReady(activity: Activity?): Boolean {
        if (activity == null || activity.isFinishing || activity.isDestroyed) return false
        val now = System.currentTimeMillis()
        if (now - lastShownAtMs < INTERSTITIAL_COOLDOWN_MS) return false

        val ad = interstitialAd
        if (ad == null) {
            preloadInterstitial(activity.applicationContext)
            return false
        }

        interstitialAd = null
        lastShownAtMs = now
        val appCtx = activity.applicationContext
        mainHandler.post {
            try {
                ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                    override fun onAdDismissedFullScreenContent() {
                        preloadInterstitial(appCtx)
                    }

                    override fun onAdFailedToShowFullScreenContent(err: AdError) {
                        preloadInterstitial(appCtx)
                    }
                }
                ad.show(activity)
            } catch (_: Throwable) {
                preloadInterstitial(appCtx)
            }
        }
        return true
    }
}

/**
 * Custom FrameLayout that forces Android measure+layout passes whenever AdMob's AdView
 * finishes loading its WebView creative inside React Native's Yoga hierarchy.
 */
class AdMobBannerContainer(context: Context) : FrameLayout(context) {
    private val measureAndLayout = Runnable {
        measure(
            MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
        )
        layout(left, top, right, bottom)
    }

    override fun requestLayout() {
        super.requestLayout()
        post(measureAndLayout)
    }
}

/**
 * Native React Native ViewManager rendering a centered 320x50 Google AdMob Banner (`JobMama_Banner`).
 * Never crashes offline and handles ad load failures silently.
 */
class JobMamaBannerViewManager : SimpleViewManager<AdMobBannerContainer>() {
    override fun getName(): String = "JobMamaAdBanner"

    override fun createViewInstance(reactContext: ThemedReactContext): AdMobBannerContainer {
        JobMamaAdsManager.initialize(reactContext.applicationContext)
        val container = AdMobBannerContainer(reactContext)
        val adView = AdView(reactContext).apply {
            adUnitId = JobMamaAdsManager.BANNER_UNIT_ID
            setAdSize(AdSize.BANNER)
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
                Gravity.CENTER
            )
            adListener = object : AdListener() {
                override fun onAdLoaded() {
                    container.requestLayout()
                }

                override fun onAdFailedToLoad(err: LoadAdError) {
                    // Silent fail while account/app is under AdMob review or offline
                }
            }
        }
        container.addView(adView)
        try {
            adView.loadAd(AdRequest.Builder().build())
        } catch (_: Throwable) {
            // Safeguard
        }
        return container
    }

    override fun onDropViewInstance(view: AdMobBannerContainer) {
        try {
            for (i in 0 until view.childCount) {
                val child = view.getChildAt(i)
                if (child is AdView) {
                    child.destroy()
                }
            }
        } catch (_: Throwable) {
            // Ignore
        }
        super.onDropViewInstance(view)
    }
}
