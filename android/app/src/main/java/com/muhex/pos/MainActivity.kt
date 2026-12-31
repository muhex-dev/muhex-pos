package com.muhex.pos

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.lang.ref.WeakReference

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var lastBackPressMs: Long = 0L

    private val smsPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript("if (window.__onNativeSmsPermissionChanged) window.__onNativeSmsPermissionChanged();", null)
            }
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = fileChooserCallback
        fileChooserCallback = null
        if (cb == null) return@registerForActivityResult
        if (result.resultCode == RESULT_OK) {
            val data = result.data
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
            cb.onReceiveValue(uris)
        } else {
            cb.onReceiveValue(null)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activeRef = WeakReference(this)

        webView = WebView(this)
        setContentView(webView)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            textZoom = 100
        }
        // Clear HTTP cache only (never touches localStorage or IndexedDB user data)
        webView.clearCache(false)

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url.toString()
                if (url.startsWith(APP_ORIGIN)) return false
                // Open external links (e.g. tel:, mailto:, GitHub) in system handler
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    true
                } catch (_: Exception) {
                    true
                }
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                view.evaluateJavascript(
                    "if (window.drainPendingAndroidSms) window.drainPendingAndroidSms();",
                    null
                )
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = callback
                return try {
                    val intent = params.createIntent()
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){ return (window.muhexHandleBack ? window.muhexHandleBack() : false) ? '1' : '0'; })();"
                ) { res ->
                    val handled = res?.replace("\"", "") == "1"
                    if (!handled) {
                        val now = System.currentTimeMillis()
                        if (now - lastBackPressMs < 2000L) {
                            finish()
                        } else {
                            lastBackPressMs = now
                            Toast.makeText(this@MainActivity, "Press back again to exit", Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }
        })

        webView.loadUrl(START_URL)

        // Ask for SMS permissions once on first launch so auto-reading works immediately
        if (!hasSmsPermissions()) {
            requestSmsPermissions()
        }
    }

    override fun onResume() {
        super.onResume()
        activeRef = WeakReference(this)
        if (::webView.isInitialized) {
            webView.onResume()
            webView.evaluateJavascript(
                "if (window.drainPendingAndroidSms) window.drainPendingAndroidSms();",
                null
            )
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.onPause()
        }
        super.onPause()
    }

    override fun onDestroy() {
        if (activeRef?.get() === this) activeRef = null
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        super.onDestroy()
    }

    private fun hasSmsPermissions(): Boolean {
        val recv = ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
        val read = ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
        return recv && read
    }

    private fun requestSmsPermissions() {
        smsPermissionLauncher.launch(
            arrayOf(
                Manifest.permission.RECEIVE_SMS,
                Manifest.permission.READ_SMS
            )
        )
    }

    private fun saveTextToDownloads(fileName: String, content: String) {
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]+"), "_").ifBlank { "muhex-backup.json" }
        val mime = when {
            safeName.endsWith(".csv", ignoreCase = true) -> "text/csv"
            safeName.endsWith(".json", ignoreCase = true) -> "application/json"
            else -> "application/octet-stream"
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(content.toByteArray(Charsets.UTF_8))
                    }
                    runOnUiThread {
                        Toast.makeText(this, "Saved to Downloads: $safeName", Toast.LENGTH_SHORT).show()
                    }
                    return
                }
            }
            val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
            File(dir, safeName).writeText(content, Charsets.UTF_8)
            runOnUiThread {
                Toast.makeText(this, "Saved: $safeName", Toast.LENGTH_SHORT).show()
            }
        } catch (_: Exception) {
            runOnUiThread {
                Toast.makeText(this, "Could not save file", Toast.LENGTH_SHORT).show()
            }
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun getPlatform(): String = "android-apk"

        @JavascriptInterface
        fun hasSmsPermission(): Boolean = hasSmsPermissions()

        @JavascriptInterface
        fun requestSmsPermission() {
            runOnUiThread { requestSmsPermissions() }
        }

        @JavascriptInterface
        fun drainPendingSms(): String = SmsQueueStore.peekAllJson(applicationContext)

        @JavascriptInterface
        fun clearPendingSms() {
            SmsQueueStore.clear(applicationContext)
        }

        @JavascriptInterface
        fun scanBankInbox(daysBack: Int): String {
            if (!hasSmsPermissions()) return "[]"
            return try {
                SmsQueueStore.scanInboxJson(applicationContext, daysBack)
            } catch (_: Exception) {
                "[]"
            }
        }

        @JavascriptInterface
        fun saveFile(fileName: String, content: String) {
            saveTextToDownloads(fileName, content)
        }
    }

    companion object {
        private const val APP_ORIGIN = "https://appassets.androidplatform.net"
        private const val START_URL = "$APP_ORIGIN/assets/www/index.html"
        private var activeRef: WeakReference<MainActivity>? = null

        fun notifyIncomingSms() {
            val activity = activeRef?.get() ?: return
            activity.runOnUiThread {
                if (activity::webView.isInitialized) {
                    activity.webView.evaluateJavascript(
                        "if (window.__onNativeSmsReceived) window.__onNativeSmsReceived();",
                        null
                    )
                }
            }
        }
    }
}
