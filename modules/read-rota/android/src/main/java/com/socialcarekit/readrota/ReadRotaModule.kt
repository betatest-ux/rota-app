package com.socialcarekit.readrota

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.media.ExifInterface
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.googlecode.tesseract.android.TessBaseAPI
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext

/** The longest side, in pixels. More than this only makes reading slower. */
private const val MOST = 4200
private const val PDF_LONGEST = 3000

class LineRecord : Record {
  @Field val quad: List<Double> = emptyList()
  @Field val light: Boolean = false
}

class ReadRotaModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CannotOpen("The app is closing", null)

  /** Only one at a time, as a big picture takes a lot of memory. */
  private var page: Page? = null
  private val current: Page
    get() = page ?: throw CannotOpen("No page is open", null)

  override fun definition() = ModuleDefinition {
    Name("ReadRota")

    AsyncFunction("openAsync") Coroutine
      { uri: Uri, number: Int, longest: Int ->
        withContext(Dispatchers.Default) {
          page = null
          val (opened, pages) =
            try {
              openPdf(uri, number) ?: (openPicture(uri) to 1)
            } catch (error: Exception) {
              throw if (error is CannotOpen) error else CannotOpen(error.message, error)
            } catch (error: OutOfMemoryError) {
              throw CannotOpen("The picture is too big for this phone", error)
            }
          page = opened
          val small = opened.small(longest)
          mapOf(
            "pages" to pages,
            "width" to opened.width,
            "height" to opened.height,
            "small" to
              mapOf("width" to small.width, "height" to small.height, "grey" to small.grey),
          )
        }
      }

    AsyncFunction("readAsync") Coroutine
      { lines: List<LineRecord> ->
        val from = current
        withContext(Dispatchers.Default) {
          val readers = min(4, max(1, Runtime.getRuntime().availableProcessors() - 1))
          val groups = lines.indices.groupBy { it % readers }
          val texts = arrayOfNulls<String>(lines.size)
          coroutineScope {
            groups.values
              .map { group ->
                async {
                  reading(TessBaseAPI.PageSegMode.PSM_SINGLE_LINE) { reader ->
                    for (i in group) {
                      val line = lines[i]
                      val cut = from.cut(Line(line.quad.toDoubleArray(), line.light)) ?: continue
                      reader.setImage(cut.grey, cut.width, cut.height, 1, cut.width)
                      texts[i] = reader.utF8Text?.trim()
                      reader.clear()
                    }
                  }
                }
              }
              .awaitAll()
          }
          texts.map { it ?: "" }
        }
      }

    AsyncFunction("wordsAsync") Coroutine
      { ->
        val from = current
        withContext(Dispatchers.Default) {
          reading(TessBaseAPI.PageSegMode.PSM_AUTO) { reader ->
            reader.setImage(from.grey, from.width, from.height, 1, from.width)
            reader.utF8Text
            val words = mutableListOf<Map<String, Any>>()
            val found = reader.resultIterator
            if (found != null) {
              val level = TessBaseAPI.PageIteratorLevel.RIL_WORD
              found.begin()
              do {
                val text = found.getUTF8Text(level)?.trim()
                if (text.isNullOrEmpty() || found.confidence(level) < 20) continue
                val box = found.getBoundingRect(level)
                words.add(
                  mapOf(
                    "text" to text,
                    "x0" to box.left,
                    "y0" to box.top,
                    "x1" to box.right,
                    "y1" to box.bottom,
                  )
                )
              } while (found.next(level))
              found.delete()
            }
            words
          }
        }
      }

    AsyncFunction("codeAsync") Coroutine
      { ->
        val from = current
        withContext(Dispatchers.Default) { findCode(from) ?: findCode(from.small(1200)) }
      }

    Function("close") { page = null }

    AsyncFunction("savePictureAsync") Coroutine
      { pdf: Uri, picture: Uri, width: Int ->
        withContext(Dispatchers.IO) {
          val from = File(pdf.path ?: throw CannotOpen("The file is not there", null))
          ParcelFileDescriptor.open(from, ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
            PdfRenderer(file).use { opened ->
              opened.openPage(0).use { sheet ->
                val height = max(1, sheet.height * width / max(1, sheet.width))
                val drawn = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                drawn.eraseColor(Color.WHITE)
                sheet.render(drawn, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                File(picture.path!!).outputStream().use {
                  drawn.compress(Bitmap.CompressFormat.PNG, 100, it)
                }
                drawn.recycle()
              }
            }
          }
        }
      }
  }

  /** Its data comes with the app, but Tesseract can only open a file. */
  private fun <T> reading(mode: Int, use: (TessBaseAPI) -> T): T {
    val folder = File(context.noBackupFilesDir, "reading")
    val data = File(folder, "tessdata/eng.traineddata")
    synchronized(ReadRotaModule::class) {
      if (!data.exists()) {
        data.parentFile?.mkdirs()
        val part = File(folder, "part")
        context.assets.open("tessdata/eng.traineddata").use { from ->
          part.outputStream().use { from.copyTo(it) }
        }
        part.renameTo(data)
      }
    }
    val reader = TessBaseAPI()
    try {
      if (!reader.init(folder.path, "eng")) throw CannotOpen("The text reader did not start", null)
      reader.pageSegMode = mode
      reader.setVariable("user_defined_dpi", "300")
      return use(reader)
    } finally {
      reader.recycle()
    }
  }

  private fun openPicture(uri: Uri): Page {
    val resolver = context.contentResolver
    fun open() = resolver.openInputStream(uri) ?: throw CannotOpen("The file is not there", null)
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, size) }
    if (size.outWidth <= 0) throw CannotOpen("Not a picture", null)
    val options = BitmapFactory.Options()
    options.inSampleSize = 1
    while (max(size.outWidth, size.outHeight) / options.inSampleSize > MOST) options.inSampleSize *= 2
    val picture =
      open().use { BitmapFactory.decodeStream(it, null, options) }
        ?: throw CannotOpen("Not a picture", null)
    val turn =
      open().use {
        when (
          ExifInterface(it)
            .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        ) {
          ExifInterface.ORIENTATION_ROTATE_90 -> 90f
          ExifInterface.ORIENTATION_ROTATE_180 -> 180f
          ExifInterface.ORIENTATION_ROTATE_270 -> 270f
          else -> 0f
        }
      }
    val upright =
      if (turn == 0f) picture
      else {
        val matrix = Matrix().apply { postRotate(turn) }
        Bitmap.createBitmap(picture, 0, 0, picture.width, picture.height, matrix, true).also {
          if (it !== picture) picture.recycle()
        }
      }
    return greyOf(upright)
  }

  /** Null if it is not a PDF. */
  private fun openPdf(uri: Uri, number: Int): Pair<Page, Int>? {
    val start = ByteArray(5)
    context.contentResolver.openInputStream(uri)?.use { it.read(start) }
    if (String(start, Charsets.US_ASCII) != "%PDF-") return null
    // PdfRenderer needs a real file, and one from Google Drive may not be.
    val copy = File(context.cacheDir, "reading.pdf")
    try {
      context.contentResolver.openInputStream(uri)!!.use { from ->
        copy.outputStream().use { from.copyTo(it) }
      }
      ParcelFileDescriptor.open(copy, ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
        PdfRenderer(file).use { pdf ->
          pdf.openPage(number.coerceIn(0, pdf.pageCount - 1)).use { sheet ->
            val scale = min(4f, PDF_LONGEST / max(1, max(sheet.width, sheet.height)).toFloat())
            val width = max(1, (sheet.width * scale).toInt())
            val height = max(1, (sheet.height * scale).toInt())
            val picture = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            picture.eraseColor(Color.WHITE)
            sheet.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
            return greyOf(picture) to pdf.pageCount
          }
        }
      }
    } finally {
      copy.delete()
    }
  }

  private fun greyOf(picture: Bitmap): Page {
    val (width, height) = picture.width to picture.height
    val grey = ByteArray(width * height)
    val row = IntArray(width)
    for (y in 0 until height) {
      picture.getPixels(row, 0, width, 0, y, width, 1)
      for (x in 0 until width) {
        val colour = row[x]
        val shade =
          (Color.red(colour) * 299 + Color.green(colour) * 587 + Color.blue(colour) * 114) / 1000
        // Anything see-through is on white paper.
        val solid = Color.alpha(colour)
        grey[y * width + x] = (shade * solid / 255 + 255 - solid).toByte()
      }
    }
    picture.recycle()
    return Page(width, height, grey)
  }

  private fun findCode(page: Page): String? {
    val source =
      PlanarYUVLuminanceSource(
        page.grey,
        page.width,
        page.height,
        0,
        0,
        page.width,
        page.height,
        false,
      )
    val hints = mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE))
    return try {
      QRCodeReader().decode(BinaryBitmap(HybridBinarizer(source)), hints).text
    } catch (error: ReaderException) {
      null
    }
  }
}

private class CannotOpen(reason: String?, cause: Throwable?) :
  CodedException("ERR_CANNOT_OPEN", reason, cause)
