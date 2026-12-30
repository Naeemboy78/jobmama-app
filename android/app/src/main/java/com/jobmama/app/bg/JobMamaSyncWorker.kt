package com.jobmama.app.bg

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar

/**
 * Runs periodically in background via Android WorkManager even when the app is completely closed
 * or never opened for days. Pulls live job circulars & user notifications directly from the API.
 */
class JobMamaSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(
            JobMamaNotificationHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        )

        val cal = Calendar.getInstance()
        val hour = cal.get(Calendar.HOUR_OF_DAY)
        if (hour < 7 || hour >= 23) {
            return Result.success()
        }

        val token = prefs.getString("auth_token", "") ?: ""
        val district = (prefs.getString("user_district", "") ?: "").trim().lowercase()
        val eduKeywords = (prefs.getString("user_edu_keywords", "") ?: "").trim().lowercase()

        // 1. Check server-side personalized new-circular notifications if logged in
        if (token.isNotBlank()) {
            try {
                val notifJson = httpGet("${JobMamaNotificationHelper.API_BASE}/me/notifications", token)
                if (notifJson != null) {
                    val root = JSONObject(notifJson)
                    val arr = root.optJSONArray("notifications") ?: root.optJSONArray("items")
                    if (arr != null && arr.length() > 0) {
                        val seenRaw = prefs.getString("seen_server_notifs", null)
                        val isFirstServerSeed = seenRaw.isNullOrBlank()
                        val seenServer = loadSeenSet(seenRaw)
                        var fired = 0
                        for (i in 0 until arr.length()) {
                            val n = arr.optJSONObject(i) ?: continue
                            val nid = n.optString("id", "")
                            if (nid.isBlank() || seenServer.contains(nid)) continue
                            seenServer.add(nid)
                            // Never blast historical backlog on first seed
                            if (isFirstServerSeed) continue
                            if (!n.isNull("read_at") && n.optLong("read_at", 0L) > 0L) continue
                            val jobUrl = n.optString("job_url", n.optString("source_url", ""))
                            // Only fire for genuine circular/job alerts
                            if (jobUrl.isBlank()) continue
                            if (fired < 2) {
                                val title = n.optString("title", "নতুন নিয়োগ বিজ্ঞপ্তি")
                                val body = n.optString("body", "বিস্তারিত দেখতে ট্যাপ করুন।")
                                JobMamaNotificationHelper.showStyledNotification(
                                    context = applicationContext,
                                    notifId = 7200 + (nid.hashCode() and 0x7FF),
                                    categoryBadge = "নতুন নিয়োগ বিজ্ঞপ্তি",
                                    cleanTitle = title,
                                    cleanBody = body,
                                    actionLabel = "সার্কুলার দেখুন",
                                    targetType = "job",
                                    targetValue = jobUrl,
                                    highPriority = true
                                )
                                fired++
                            }
                        }
                        prefs.edit().putString("seen_server_notifs", serializeSet(seenServer, 500)).apply()
                        if (fired > 0) return Result.success()
                    }
                }
            } catch (_: Throwable) {
                // Proceed to public /jobs check
            }
        }

        // 2. Poll public /jobs source endpoint — notify STRICTLY when a brand-new circular is detected!
        try {
            val jobsRaw = httpGet("${JobMamaNotificationHelper.API_BASE}/jobs", token.ifBlank { null })
                ?: return Result.success()

            val arr: JSONArray = if (jobsRaw.trimStart().startsWith("[")) {
                JSONArray(jobsRaw)
            } else {
                val obj = JSONObject(jobsRaw)
                obj.optJSONArray("items") ?: obj.optJSONArray("jobs") ?: JSONArray()
            }

            if (arr.length() == 0) return Result.success()

            val seenUrls = loadSeenSet(prefs.getString("seen_bg_job_urls", "[]"))
            val isFirstSeed = seenUrls.isEmpty()

            // First seed: silently record ALL existing circulars without firing any notification
            if (isFirstSeed) {
                for (i in 0 until arr.length()) {
                    val j = arr.optJSONObject(i) ?: continue
                    val u = j.optString("source_url", j.optString("id", "")).trim()
                    if (u.isNotBlank()) seenUrls.add(u)
                }
                prefs.edit().putString("seen_bg_job_urls", serializeSet(seenUrls, 2500)).apply()
                return Result.success()
            }

            val newlyDetected = mutableListOf<Pair<Int, JSONObject>>()
            for (i in 0 until arr.length()) {
                val j = arr.optJSONObject(i) ?: continue
                val url = j.optString("source_url", j.optString("id", "")).trim()
                if (url.isBlank() || seenUrls.contains(url)) continue

                // Mark EVERY scanned URL as seen so nothing can ever re-trigger!
                seenUrls.add(url)

                val title = j.optString("title", "")
                val org = j.optString("organization", j.optString("org", ""))
                val loc = j.optString("location", j.optString("district", ""))
                val req = j.optString("requirements_json", "")
                val blob = "$title $org $loc $req".lowercase()

                var score = 1
                if (j.optString("verification_status", "") == "VERIFIED" || j.optBoolean("verified", false)) {
                    score += 2
                }
                if (district.isNotBlank() && (blob.contains(district) || blob.contains("সারা বাংলাদেশ"))) {
                    score += 3
                }
                if (eduKeywords.isNotBlank()) {
                    for (kw in eduKeywords.split(",")) {
                        val cleanKw = kw.trim()
                        if (cleanKw.length >= 2 && blob.contains(cleanKw)) {
                            score += 4
                            break
                        }
                    }
                }
                newlyDetected.add(score to j)
            }

            // Always persist full seen set (up to 2500 URLs)
            prefs.edit().putString("seen_bg_job_urls", serializeSet(seenUrls, 2500)).apply()

            // If NO new circular was detected from source, stay 100% silent!
            if (newlyDetected.isEmpty()) return Result.success()

            // Sort newly detected circulars by relevance and notify cleanly (max 1 concise card per batch)
            newlyDetected.sortByDescending { it.first }
            val (bestScore, bestMatchObj) = newlyDetected.first()
            val extraCount = newlyDetected.size - 1

            val title = bestMatchObj.optString("title", "নতুন নিয়োগ বিজ্ঞপ্তি")
            val org = bestMatchObj.optString("organization", bestMatchObj.optString("org", "নিয়োগকারী সংস্থা"))
            val deadline = bestMatchObj.optString("deadline", "")
            val url = bestMatchObj.optString("source_url", bestMatchObj.optString("id", ""))
            val vacancies = bestMatchObj.optString("vacancies", "")

            val metaParts = mutableListOf<String>()
            if (org.isNotBlank()) metaParts.add("প্রতিষ্ঠান: $org")
            if (vacancies.isNotBlank() && vacancies != "null") metaParts.add("পদসংখ্যা: $vacancies")
            if (deadline.isNotBlank() && deadline != "null") metaParts.add("শেষ তারিখ: $deadline")
            if (extraCount > 0) metaParts.add("আরও $extraCount টি নতুন সার্কুলার")
            val bodyText = if (metaParts.isNotEmpty()) {
                metaParts.joinToString("  •  ") + "। মূল সার্কুলার দেখতে ট্যাপ করুন।"
            } else {
                "সোর্স থেকে নতুন নিয়োগ বিজ্ঞপ্তি প্রকাশিত হয়েছে। বিস্তারিত দেখতে ট্যাপ করুন।"
            }

            val badge = if (bestScore >= 5) "নতুন যোগ্যতার সার্কুলার" else "নতুন সার্কুলার প্রকাশিত"
            JobMamaNotificationHelper.showStyledNotification(
                context = applicationContext,
                notifId = 7500 + (url.hashCode() and 0x7FF),
                categoryBadge = badge,
                cleanTitle = title,
                cleanBody = bodyText,
                actionLabel = "সার্কুলার খুলুন",
                targetType = "job",
                targetValue = url,
                highPriority = true
            )
        } catch (_: Throwable) {
            return Result.retry()
        }

        return Result.success()
    }

    private fun httpGet(urlStr: String, bearer: String?): String? {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 12000
            readTimeout = 15000
            setRequestProperty("Accept", "application/json")
            if (!bearer.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearer")
            }
        }
        return try {
            if (conn.responseCode in 200..299) {
                BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
            } else null
        } finally {
            conn.disconnect()
        }
    }

    private fun loadSeenSet(rawJson: String?): LinkedHashSet<String> {
        val out = LinkedHashSet<String>()
        if (rawJson.isNullOrBlank()) return out
        try {
            val arr = JSONArray(rawJson)
            for (i in 0 until arr.length()) {
                val s = arr.optString(i, "")
                if (s.isNotBlank()) out.add(s)
            }
        } catch (_: Throwable) {}
        return out
    }

    private fun serializeSet(set: LinkedHashSet<String>, maxItems: Int): String {
        val list = set.toList()
        val slice = if (list.size > maxItems) list.subList(list.size - maxItems, list.size) else list
        val arr = JSONArray()
        for (s in slice) arr.put(s)
        return arr.toString()
    }
}

/**
 * Legacy worker class kept only as a silent no-op so any already-queued jobs from older APK
 * versions finish cleanly without sending routine daily digest spam.
 */
class JobMamaDailyDigestWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {
    override fun doWork(): Result {
        JobMamaNotificationHelper.cancelLegacyDailyAlarms(applicationContext)
        return Result.success()
    }
}
