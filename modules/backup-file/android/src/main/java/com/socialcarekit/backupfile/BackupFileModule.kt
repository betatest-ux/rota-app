package com.socialcarekit.backupfile

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileNotFoundException
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.experimental.xor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val LASTING_ACCESS =
  Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

class BackupFileModule : Module() {
  private val resolver: ContentResolver
    get() = (appContext.reactContext ?: throw notSaved("The app is closing")).contentResolver

  private lateinit var savePicker: AppContextActivityResultLauncher<String, String?>

  override fun definition() = ModuleDefinition {
    Name("BackupFile")

    RegisterActivityContracts { savePicker = registerForActivityResult(SaveContract()) }

    AsyncFunction("createAsync") Coroutine
      { source: Uri, name: String ->
        val uri = savePicker.launch(name)?.let(Uri::parse)
        if (uri == null) {
          null
        } else {
          withContext(Dispatchers.IO) {
            explainingProblems {
              // Without this, the app could not write to it again after a restart.
              resolver.takePersistableUriPermission(uri, LASTING_ACCESS)
              save(source, uri)
            }
            mapOf("target" to uri.toString(), "name" to (nameOf(uri) ?: name))
          }
        }
      }

    AsyncFunction("writeAsync") Coroutine
      { target: String, source: Uri ->
        withContext(Dispatchers.IO) { explainingProblems { save(source, Uri.parse(target)) } }
        target
      }

    AsyncFunction("deriveKeyAsync") Coroutine
      { passphrase: String, salt: String, iterations: Int ->
        withContext(Dispatchers.Default) {
          deriveKey(passphrase.toByteArray(), salt.fromHex(), iterations).toHex()
        }
      }
  }

  private fun save(source: Uri, target: Uri) {
    val data = File(source.path ?: throw notSaved("Nothing to save")).readBytes()
    // "t" empties the file first. Otherwise the end of a longer, older backup would be left over.
    val output = resolver.openOutputStream(target, "wt") ?: throw noAccess("The file cannot be opened")
    output.use { it.write(data) }
    val saved = resolver.openInputStream(target)?.use { it.readBytes() }
    if (!data.contentEquals(saved)) throw notSaved("The file is different after saving")
  }

  private fun nameOf(uri: Uri): String? =
    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
}

/** Android's own "Save to" screen. */
private class SaveContract : AppContextActivityResultContract<String, String?> {
  override fun createIntent(context: Context, input: String): Intent =
    Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType("application/octet-stream")
      .putExtra(Intent.EXTRA_TITLE, input)
      .addFlags(LASTING_ACCESS or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): String? =
    if (resultCode == Activity.RESULT_OK) intent?.data?.toString() else null
}

private fun noAccess(detail: String?, cause: Throwable? = null) =
  CodedException("ERR_NO_ACCESS", detail, cause)

private fun notSaved(detail: String?, cause: Throwable? = null) =
  CodedException("ERR_NOT_SAVED", detail, cause)

private fun <T> explainingProblems(work: () -> T): T =
  try {
    work()
  } catch (error: CodedException) {
    throw error
  } catch (error: SecurityException) {
    throw noAccess(error.message, error)
  } catch (error: FileNotFoundException) {
    throw noAccess(error.message, error)
  } catch (error: Exception) {
    // File apps can fail in any way they like.
    throw notSaved(error.message, error)
  }

private fun String.fromHex() = chunked(2).map { it.toInt(16).toByte() }.toByteArray()

private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }

/** PBKDF2, written out because Android's own version with SHA-256 needs Android 8. One block is enough. */
private fun deriveKey(passphrase: ByteArray, salt: ByteArray, iterations: Int): ByteArray {
  val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(passphrase, "HmacSHA256")) }
  var round = mac.doFinal(salt + byteArrayOf(0, 0, 0, 1))
  val key = round.copyOf()
  repeat(iterations - 1) {
    round = mac.doFinal(round)
    for (i in key.indices) key[i] = key[i] xor round[i]
  }
  return key
}
