package com.jobmama.app.bg

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Base64
import com.jobmama.app.R
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Exports any Job Circular PDF, Scanned Circular Image, Newspaper PDF, or Exam Question Paper
 * as a real multi-page PDF stamped with the official JobMama Logo & `jobmama.pages.dev` watermark,
 * saved directly into the device's `Downloads/JobMama/` folder.
 */
object JobMamaPdfExporter {

    data class ExportResult(
        val fileName: String,
        val uriString: String,
        val displayPath: String,
        val pageCount: Int
    )

    private fun loadLogoBitmap(context: Context): Bitmap? {
        return try {
            BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
        } catch (_: Throwable) {
            null
        }
    }

    private fun sanitizeFileName(rawTitle: String): String {
        val cleaned = rawTitle
            .replace(Regex("[\\\\/:*?\"<>|\\r\\n]+"), " ")
            .replace(Regex("\\s+"), "_")
            .trim('_')
            .take(48)
        val stamp = SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(Date())
        val base = if (cleaned.isNotBlank()) cleaned else "JobMama_Circular"
        return "${base}_JobMama_${stamp}.pdf"
    }

    private fun isPdfBytes(bytes: ByteArray): Boolean {
        if (bytes.size < 5) return false
        val limit = min(bytes.size - 4, 32)
        for (i in 0 until limit) {
            if (
                bytes[i] == 0x25.toByte() &&
                bytes[i + 1] == 0x50.toByte() &&
                bytes[i + 2] == 0x44.toByte() &&
                bytes[i + 3] == 0x46.toByte() &&
                bytes[i + 4] == 0x2D.toByte()
            ) return true
        }
        return false
    }

    private fun downloadBytes(urlStr: String, authToken: String?): ByteArray {
        var current = urlStr
        var redirects = 0
        while (redirects < 5) {
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = true
                connectTimeout = 20_000
                readTimeout = 30_000
                setRequestProperty("Accept", "application/pdf,image/*,*/*;q=0.8")
                setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
                )
                if (!authToken.isNullOrBlank()) {
                    setRequestProperty("Authorization", "Bearer $authToken")
                }
            }
            try {
                val code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location")
                    if (!loc.isNullOrBlank()) {
                        current = URL(URL(current), loc).toString()
                        redirects++
                        continue
                    }
                }
                if (code !in 200..299) {
                    throw IllegalStateException("HTTP $code")
                }
                val buf = ByteArrayOutputStream()
                conn.inputStream.use { input ->
                    val chunk = ByteArray(16384)
                    var read: Int
                    while (input.read(chunk).also { read = it } != -1) {
                        buf.write(chunk, 0, read)
                        if (buf.size() > 35 * 1024 * 1024) {
                            throw IllegalStateException("ফাইলটি ৩৫ মেগাবাইটের বেশি।")
                        }
                    }
                }
                return buf.toByteArray()
            } finally {
                conn.disconnect()
            }
        }
        throw IllegalStateException("অতিরিক্ত রিডাইরেক্ট হয়েছে।")
    }

    /**
     * Stamps a clean, professional watermark with the real JobMama logo + `jobmama.pages.dev`
     * diagonally across the page plus a crisp top-right badge & bottom verification ribbon.
     */
    private fun drawLogoAndWatermark(
        canvas: Canvas,
        pageW: Int,
        pageH: Int,
        logo: Bitmap?,
        pageIndex: Int,
        totalPages: Int
    ) {
        val wf = pageW.toFloat()
        val hf = pageH.toFloat()

        // 1. Subtle center ghost logo emblem (keeps underlying circular text 100% legible)
        if (logo != null) {
            val ghostSize = (min(wf, hf) * 0.24f).coerceIn(110f, 240f)
            val gx = (wf - ghostSize) / 2f
            val gy = (hf - ghostSize) / 2f
            val ghostPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
                alpha = 20
            }
            canvas.drawBitmap(
                logo,
                null,
                RectF(gx, gy, gx + ghostSize, gy + ghostSize),
                ghostPaint
            )
        }

        // 2. Repeating diagonal `jobmama.pages.dev` + `JOBMAMA OFFICIAL ARCHIVE` watermark
        canvas.save()
        val diag = sqrt((wf * wf + hf * hf).toDouble()).toFloat()
        val mainTextSize = max(18f, wf * 0.036f)
        val subTextSize = max(8.5f, mainTextSize * 0.42f)
        val stepX = max(220f, wf * 0.56f)
        val stepY = max(175f, hf * 0.27f)

        val mainPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(26, 21, 94, 239)
            textSize = mainTextSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(18, 15, 39, 71)
            textSize = subTextSize
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }

        canvas.translate(wf / 2f, hf / 2f)
        canvas.rotate(-30f)

        var y = -diag
        var row = 0
        while (y <= diag) {
            val shift = if (row % 2 == 0) 0f else stepX * 0.45f
            var x = -diag
            while (x <= diag) {
                val cx = x + shift
                canvas.drawText("jobmama.pages.dev", cx, y, mainPaint)
                canvas.drawText("JOBMAMA OFFICIAL ARCHIVE", cx, y + mainTextSize * 0.72f, subPaint)
                x += stepX
            }
            y += stepY
            row++
        }
        canvas.restore()

        // 3. Top-right professional brand seal pill with JobMama logo + URL
        val badgeH = max(22f, hf * 0.028f)
        val badgePad = max(10f, wf * 0.018f)
        val badgeFont = max(9.5f, badgeH * 0.46f)
        val badgeTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(21, 94, 239)
            textSize = badgeFont
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.LEFT
        }
        val badgeLabel = "JobMama • jobmama.pages.dev"
        val labelWidth = badgeTextPaint.measureText(badgeLabel)
        val iconSize = if (logo != null) badgeH * 0.72f else 0f
        val pillW = labelWidth + iconSize + (if (logo != null) 20f else 14f)
        val pillRight = wf - badgePad
        val pillLeft = pillRight - pillW
        val pillTop = badgePad * 0.7f
        val pillBottom = pillTop + badgeH

        val pillBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(228, 255, 255, 255)
            style = Paint.Style.FILL
        }
        val pillStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(90, 21, 94, 239)
            style = Paint.Style.STROKE
            strokeWidth = 1.2f
        }
        val pillRect = RectF(pillLeft, pillTop, pillRight, pillBottom)
        canvas.drawRoundRect(pillRect, badgeH / 2f, badgeH / 2f, pillBg)
        canvas.drawRoundRect(pillRect, badgeH / 2f, badgeH / 2f, pillStroke)

        var textStartX = pillLeft + 7f
        if (logo != null) {
            val iconTop = pillTop + (badgeH - iconSize) / 2f
            canvas.drawBitmap(
                logo,
                null,
                RectF(textStartX, iconTop, textStartX + iconSize, iconTop + iconSize),
                Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            )
            textStartX += iconSize + 5f
        }
        val textBaseline = pillTop + (badgeH + badgeFont * 0.72f) / 2f
        canvas.drawText(badgeLabel, textStartX, textBaseline, badgeTextPaint)

        // 4. Bottom-margin official verification ribbon with JobMama Logo + page number
        val barH = max(24f, hf * 0.03f)
        val barBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(232, 248, 250, 252)
        }
        val barLine = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(72, 21, 94, 239)
            strokeWidth = 1.2f
        }
        canvas.drawRect(0f, hf - barH, wf, hf, barBg)
        canvas.drawLine(0f, hf - barH, wf, hf - barH, barLine)

        val footFont = max(9.5f, barH * 0.44f)
        val footPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(21, 94, 239)
            textSize = footFont
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val footerText = if (totalPages > 1) {
            "JobMama Verified Document  •  jobmama.pages.dev  •  Page ${pageIndex + 1}/$totalPages"
        } else {
            "JobMama Verified Document  •  jobmama.pages.dev"
        }
        val footBaseline = hf - (barH - footFont * 0.72f) / 2f
        canvas.drawText(footerText, wf / 2f, footBaseline, footPaint)

        if (logo != null) {
            val fIcon = barH * 0.68f
            val fTop = hf - barH + (barH - fIcon) / 2f
            canvas.drawBitmap(
                logo,
                null,
                RectF(12f, fTop, 12f + fIcon, fTop + fIcon),
                Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            )
        }
    }

    private fun savePdfToDownloads(
        context: Context,
        fileName: String,
        writer: (OutputStream) -> Unit
    ): Pair<String, String> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/JobMama")
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("ডাউনলোড ফোল্ডারে ফাইল তৈরি করা যায়নি।")
            try {
                resolver.openOutputStream(uri)?.use { out ->
                    writer(out)
                } ?: throw IllegalStateException("আউটপুট স্ট্রিম খোলা যায়নি।")
                val doneValues = ContentValues().apply {
                    put(MediaStore.Downloads.IS_PENDING, 0)
                }
                resolver.update(uri, doneValues, null, null)
                return uri.toString() to "Downloads/JobMama/$fileName"
            } catch (t: Throwable) {
                resolver.delete(uri, null, null)
                throw t
            }
        } else {
            @Suppress("DEPRECATION")
            val dir = File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                "JobMama"
            )
            if (!dir.exists()) dir.mkdirs()
            val outFile = File(dir, fileName)
            FileOutputStream(outFile).use { out ->
                writer(out)
            }
            return Uri.fromFile(outFile).toString() to outFile.absolutePath
        }
    }

    /**
     * Downloads (or decodes from base64) a PDF or scanned circular image, stamps every page with
     * the JobMama website logo & `jobmama.pages.dev` watermark, and saves it as a PDF in Downloads/JobMama.
     */
    fun exportCircularOrImagePdf(
        context: Context,
        sourceUrl: String?,
        title: String,
        authToken: String?,
        base64Data: String?
    ): ExportResult {
        val rawBytes: ByteArray = when {
            !base64Data.isNullOrBlank() -> Base64.decode(base64Data, Base64.DEFAULT)
            !sourceUrl.isNullOrBlank() -> downloadBytes(sourceUrl, authToken)
            else -> throw IllegalArgumentException("কোনো পিডিএফ বা ইমেজ লিংক পাওয়া যায়নি।")
        }

        val logo = loadLogoBitmap(context)
        val fileName = sanitizeFileName(title)
        val pdfDoc = PdfDocument()
        var renderedPages = 0

        try {
            if (isPdfBytes(rawBytes)) {
                val tempIn = File(context.cacheDir, "jm_src_${System.currentTimeMillis()}.pdf")
                try {
                    FileOutputStream(tempIn).use { it.write(rawBytes) }
                    ParcelFileDescriptor.open(tempIn, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                        PdfRenderer(pfd).use { renderer ->
                            val count = min(renderer.pageCount, 60)
                            if (count <= 0) throw IllegalStateException("পিডিএফ ফাইলটিতে কোনো পাতা পাওয়া যায়নি।")

                            for (i in 0 until count) {
                                renderer.openPage(i).use { page ->
                                    // Render at crisp ~150 DPI (2.0x PDF points, capped to avoid OOM on huge sheets)
                                    val maxDim = 1650f
                                    val baseW = max(1, page.width)
                                    val baseH = max(1, page.height)
                                    val scale = min(2.0f, maxDim / max(baseW, baseH).toFloat()).coerceAtLeast(1.0f)
                                    val bmpW = max(1, (baseW * scale).toInt())
                                    val bmpH = max(1, (baseH * scale).toInt())

                                    val pageBmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                                    try {
                                        pageBmp.eraseColor(Color.WHITE)
                                        page.render(pageBmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                                        val outInfo = PdfDocument.PageInfo.Builder(baseW, baseH, i + 1).create()
                                        val outPage = pdfDoc.startPage(outInfo)
                                        val canvas = outPage.canvas
                                        canvas.drawColor(Color.WHITE)
                                        canvas.drawBitmap(
                                            pageBmp,
                                            null,
                                            Rect(0, 0, baseW, baseH),
                                            Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                                        )
                                        drawLogoAndWatermark(canvas, baseW, baseH, logo, i, count)
                                        pdfDoc.finishPage(outPage)
                                        renderedPages++
                                    } finally {
                                        pageBmp.recycle()
                                    }
                                }
                            }
                        }
                    }
                } finally {
                    tempIn.delete()
                }
            } else {
                // Scanned Circular Image (.jpg / .png / .webp) -> single crisp A4 PDF page with JobMama logo watermark
                val imgBmp = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
                    ?: throw IllegalStateException("এই লিংকটি সরাসরি PDF বা ইমেজ নয়। পেজটির ভেতরে মূল PDF লিংক থাকলে সেটি আগে খুলুন।")
                try {
                    val pageW = 595
                    val pageH = max(842, ((imgBmp.height.toFloat() / max(1, imgBmp.width)) * (pageW - 36)).toInt() + 72)
                        .coerceAtMost(1400)
                    val outInfo = PdfDocument.PageInfo.Builder(pageW, pageH, 1).create()
                    val outPage = pdfDoc.startPage(outInfo)
                    val canvas = outPage.canvas
                    canvas.drawColor(Color.WHITE)

                    val availW = (pageW - 36).toFloat()
                    val availH = (pageH - 76).toFloat()
                    val imgScale = min(availW / max(1, imgBmp.width), availH / max(1, imgBmp.height))
                    val drawW = imgBmp.width * imgScale
                    val drawH = imgBmp.height * imgScale
                    val left = (pageW - drawW) / 2f
                    val top = 36f
                    canvas.drawBitmap(
                        imgBmp,
                        null,
                        RectF(left, top, left + drawW, top + drawH),
                        Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                    )
                    drawLogoAndWatermark(canvas, pageW, pageH, logo, 0, 1)
                    pdfDoc.finishPage(outPage)
                    renderedPages = 1
                } finally {
                    imgBmp.recycle()
                }
            }

            val (uriStr, displayPath) = savePdfToDownloads(context, fileName) { out ->
                pdfDoc.writeTo(out)
            }
            return ExportResult(fileName, uriStr, displayPath, renderedPages)
        } finally {
            pdfDoc.close()
        }
    }

    /**
     * Generates a clean, multi-page A4 Exam Question Paper & Solution PDF stamped with the
     * JobMama official logo + `jobmama.pages.dev` watermark and saves it directly to Downloads/JobMama.
     */
    fun exportExamPaperPdf(context: Context, paperJson: String): ExportResult {
        val root = JSONObject(paperJson)
        val titleBn = root.optString("titleBn", "JobMama Exam Question Paper")
        val orgBn = root.optString("orgBn", "JobMama Official Archive")
        val examDateBn = root.optString("examDateBn", "")
        val totalMarksBn = root.optString("totalMarksBn", "")
        val durationBn = root.optString("durationBn", "")
        val questions = root.optJSONArray("questions")

        val logo = loadLogoBitmap(context)
        val fileName = sanitizeFileName(titleBn)
        val pdfDoc = PdfDocument()

        val pageW = 595
        val pageH = 842
        val marginX = 36
        val contentW = pageW - marginX * 2
        val bottomLimit = pageH - 46

        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 14.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val subPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(219, 234, 254)
            textSize = 10f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val qPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(15, 23, 42)
            textSize = 11.2f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val optPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(51, 65, 85)
            textSize = 10.2f
        }
        val ansPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(21, 128, 61)
            textSize = 10.2f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val expPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(71, 85, 105)
            textSize = 9.4f
        }
        val cardBg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(248, 250, 252)
        }
        val cardStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(226, 232, 240)
            style = Paint.Style.STROKE
            strokeWidth = 0.9f
        }

        fun makeLayout(text: String, paint: TextPaint, width: Int): StaticLayout {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                StaticLayout.Builder.obtain(text, 0, text.length, paint, max(40, width))
                    .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                    .setLineSpacing(2.2f, 1.0f)
                    .setIncludePad(false)
                    .build()
            } else {
                @Suppress("DEPRECATION")
                StaticLayout(text, paint, max(40, width), Layout.Alignment.ALIGN_NORMAL, 1.0f, 2.2f, false)
            }
        }

        val pages = mutableListOf<PdfDocument.Page>()
        var pageIndex = 0
        var currentPage: PdfDocument.Page? = null
        var canvas: Canvas? = null
        var cursorY = 40f

        fun finishCurrentPage() {
            val p = currentPage ?: return
            val c = canvas ?: return
            drawLogoAndWatermark(c, pageW, pageH, logo, pageIndex, max(pageIndex + 1, 1))
            pdfDoc.finishPage(p)
            pages.add(p)
            currentPage = null
            canvas = null
            pageIndex++
        }

        fun startNewPage(withHeroHeader: Boolean) {
            finishCurrentPage()
            val info = PdfDocument.PageInfo.Builder(pageW, pageH, pageIndex + 1).create()
            val p = pdfDoc.startPage(info)
            currentPage = p
            val c = p.canvas
            canvas = c
            c.drawColor(Color.WHITE)

            if (withHeroHeader) {
                val heroRect = RectF(marginX.toFloat(), 32f, (pageW - marginX).toFloat(), 118f)
                val heroPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(15, 39, 71) }
                c.drawRoundRect(heroRect, 12f, 12f, heroPaint)

                var textLeft = marginX + 14f
                if (logo != null) {
                    c.drawBitmap(
                        logo,
                        null,
                        RectF(textLeft, 46f, textLeft + 46f, 92f),
                        Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                    )
                    textLeft += 58f
                }
                val titleWidth = (pageW - marginX - 14 - textLeft).toInt()
                val tl = makeLayout(titleBn, titlePaint, titleWidth)
                c.save()
                c.translate(textLeft, 44f)
                tl.draw(c)
                c.restore()

                val metaLine = listOf(orgBn, examDateBn, totalMarksBn, durationBn)
                    .filter { it.isNotBlank() }
                    .joinToString("  •  ")
                val ml = makeLayout(metaLine, subPaint, titleWidth)
                c.save()
                c.translate(textLeft, 48f + tl.height)
                ml.draw(c)
                c.restore()

                cursorY = 132f
            } else {
                cursorY = 44f
            }
        }

        val optLabels = listOf("ক)", "খ)", "গ)", "ঘ)")
        try {
            startNewPage(withHeroHeader = true)
            val totalQ = questions?.length() ?: 0
            for (i in 0 until totalQ) {
                val item = questions?.optJSONObject(i) ?: continue
                val qText = "${i + 1}. ${item.optString("q", "")}"
                val opts = item.optJSONArray("options")
                val correctIdx = item.optInt("correctIndex", 0)
                val explanation = item.optString("explanation", "")

                val qLayout = makeLayout(qText, qPaint, contentW - 20)
                val optLayouts = mutableListOf<Pair<Boolean, StaticLayout>>()
                if (opts != null) {
                    for (oi in 0 until min(opts.length(), 4)) {
                        val isRight = oi == correctIdx
                        val prefix = optLabels.getOrElse(oi) { "${oi + 1})" }
                        val mark = if (isRight) "  ✓" else ""
                        val lay = makeLayout(
                            "$prefix ${opts.optString(oi, "")}$mark",
                            if (isRight) ansPaint else optPaint,
                            contentW - 28
                        )
                        optLayouts.add(isRight to lay)
                    }
                }
                val expLayout = if (explanation.isNotBlank()) {
                    makeLayout("ব্যাখ্যা: $explanation", expPaint, contentW - 24)
                } else null

                var blockH = 14f + qLayout.height + 6f
                for ((_, ol) in optLayouts) blockH += ol.height + 3.5f
                if (expLayout != null) blockH += expLayout.height + 8f
                blockH += 10f

                if (cursorY + blockH > bottomLimit) {
                    startNewPage(withHeroHeader = false)
                }

                val c = canvas!!
                val cardRect = RectF(marginX.toFloat(), cursorY, (pageW - marginX).toFloat(), cursorY + blockH)
                c.drawRoundRect(cardRect, 8f, 8f, cardBg)
                c.drawRoundRect(cardRect, 8f, 8f, cardStroke)

                var y = cursorY + 10f
                c.save()
                c.translate((marginX + 10).toFloat(), y)
                qLayout.draw(c)
                c.restore()
                y += qLayout.height + 6f

                for ((_, ol) in optLayouts) {
                    c.save()
                    c.translate((marginX + 16).toFloat(), y)
                    ol.draw(c)
                    c.restore()
                    y += ol.height + 3.5f
                }

                if (expLayout != null) {
                    y += 3f
                    c.save()
                    c.translate((marginX + 12).toFloat(), y)
                    expLayout.draw(c)
                    c.restore()
                }

                cursorY += blockH + 8f
            }

            finishCurrentPage()

            val (uriStr, displayPath) = savePdfToDownloads(context, fileName) { out ->
                pdfDoc.writeTo(out)
            }
            return ExportResult(fileName, uriStr, displayPath, max(1, pageIndex))
        } finally {
            pdfDoc.close()
        }
    }

    fun openSavedPdf(context: Context, uriString: String): Boolean {
        return try {
            val uri = Uri.parse(uriString)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/pdf")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }
}
