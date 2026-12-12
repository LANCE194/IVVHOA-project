package com.ivvhoa.attendtrack;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * IVVHOA AttendTrack for Android: the member/officer website
 * (BuildConfig.WEBSITE_URL) in a full-screen app. All data stays on the
 * website, which shares one database with the officers' desktop app through
 * Turso, so the phone, the website and the desktop always show the same data.
 *
 * Native extras the website can't do on its own inside an app:
 *  - camera for QR scanning and face check-in
 *  - choosing files to upload
 *  - saving exported reports / QR passes to Downloads   (window.IVVHOAAndroid.saveFile)
 *  - printing / "Save as PDF"                           (window.IVVHOAAndroid.printPage / printHtml)
 * Links to other sites (e.g. Facebook Messenger) open in their own app/browser.
 */
public class MainActivity extends AppCompatActivity {
    private static final int REQ_CAMERA = 10;
    private static final int REQ_FILES = 11;
    private static final int REQ_STORAGE = 12;
    private static final String OFFLINE_PAGE = "file:///android_asset/offline.html";
    private static final int MAX_TEXT_ZOOM = 115;

    private WebView web;
    private WebView printView; // kept alive while Android prepares a print job
    private String websiteHost;
    private PermissionRequest pendingCameraRequest;
    private ValueCallback<Uri[]> fileCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        websiteHost = Uri.parse(BuildConfig.WEBSITE_URL).getHost();

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1F1A11"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#1F1A11"));
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Keep the page clear of the status bar, navigation bar and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportMultipleWindows(false);
        // Android enlarges all web text by the phone's font-size setting, which
        // pushed buttons and tables past the screen edge on phones set to big
        // text. Allow a little extra size (up to 115%), not more; the app's own
        // Settings > Display has larger text that the layout is built for.
        s.setTextZoom(Math.max(85, Math.min(s.getTextZoom(), MAX_TEXT_ZOOM)));
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(true); // honour the page's width=device-width viewport
        s.setUserAgentString(s.getUserAgentString() + " IVVHOAApp/" + BuildConfig.VERSION_NAME + " (Android)");

        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "IVVHOAAndroid");
        web.setWebViewClient(new AppWebViewClient());
        web.setWebChromeClient(new AppChromeClient());
        web.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> openExternal(Uri.parse(url)));

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web.canGoBack() && !OFFLINE_PAGE.equals(web.getUrl())) {
                    web.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else loadHome();
    }

    private void loadHome() {
        web.loadUrl(BuildConfig.WEBSITE_URL + "/");
    }

    private boolean isOurSite(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && websiteHost != null && websiteHost.equalsIgnoreCase(uri.getHost());
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            toast("No app can open this link.");
        }
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    // ── Navigation ────────────────────────────────────────────────────────────
    private class AppWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if ("ivvhoa".equals(scheme)) { // "Try again" on the offline screen
                loadHome();
                return true;
            }
            if (isOurSite(uri) || "blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) {
                return false;
            }
            openExternal(uri); // other websites, Messenger, phone numbers, email…
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) view.loadUrl(OFFLINE_PAGE);
        }
    }

    // ── Camera and file uploads ───────────────────────────────────────────────
    private class AppChromeClient extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                boolean wantsCamera = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
                }
                if (!wantsCamera || !isOurSite(request.getOrigin())) {
                    request.deny();
                    return;
                }
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    if (pendingCameraRequest != null) pendingCameraRequest.deny();
                    pendingCameraRequest = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent intent = params.createIntent();
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            try {
                startActivityForResult(Intent.createChooser(intent, "Choose a file"), REQ_FILES);
                return true;
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                toast("No file picker is available on this phone.");
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILES || fileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                result = new Uri[n];
                for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == REQ_CAMERA && pendingCameraRequest != null) {
            if (granted) pendingCameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else {
                pendingCameraRequest.deny();
                toast("Camera permission is needed to scan QR codes and check faces.");
            }
            pendingCameraRequest = null;
        } else if (requestCode == REQ_STORAGE && granted) {
            toast("Storage allowed. Tap download again to save the file.");
        }
    }

    // ── Saving and printing (called from the website's JavaScript) ────────────
    private class Bridge {
        @JavascriptInterface
        public String appVersion() {
            return BuildConfig.VERSION_NAME;
        }

        /** Saves a file to Downloads/IVVHOA and opens it. Returns "ok" or an error text. */
        @JavascriptInterface
        public String saveFile(String name, String mime, String base64) {
            try {
                String fileName = cleanName(name);
                String type = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    v.put(MediaStore.Downloads.MIME_TYPE, type);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/IVVHOA");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return "Could not create the file.";
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return "Could not write the file.";
                        out.write(bytes);
                    }
                    toast("Saved to Downloads/IVVHOA: " + fileName);
                    runOnUiThread(() -> openSaved(uri, type));
                } else {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                        runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE));
                        return "Storage permission needed.";
                    }
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "IVVHOA");
                    if (!dir.exists() && !dir.mkdirs()) return "Could not create the Downloads folder.";
                    File f = new File(dir, fileName);
                    try (FileOutputStream out = new FileOutputStream(f)) {
                        out.write(bytes);
                    }
                    MediaScannerConnection.scanFile(MainActivity.this, new String[]{f.getAbsolutePath()}, new String[]{type}, null);
                    toast("Saved to Downloads/IVVHOA: " + fileName);
                }
                return "ok";
            } catch (Exception e) {
                toast("Could not save the file.");
                return "Could not save the file: " + e.getMessage();
            }
        }

        /** Prints what is on screen (Android's print screen also offers "Save as PDF"). */
        @JavascriptInterface
        public void printPage(String title) {
            runOnUiThread(() -> print(web, title));
        }

        /** Prints a separate HTML document (e.g. member sign-in slips). */
        @JavascriptInterface
        public void printHtml(String html, String title) {
            runOnUiThread(() -> {
                printView = new WebView(MainActivity.this);
                printView.getSettings().setJavaScriptEnabled(false);
                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        print(view, title);
                    }
                });
                printView.loadDataWithBaseURL(BuildConfig.WEBSITE_URL + "/", html, "text/html", "utf-8", null);
            });
        }
    }

    private void print(WebView view, String title) {
        String jobName = (title == null || title.trim().isEmpty()) ? "IVVHOA" : title.trim();
        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
        if (pm == null) {
            toast("Printing is not available on this phone.");
            return;
        }
        pm.print(jobName, view.createPrintDocumentAdapter(jobName), new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    private void openSaved(Uri uri, String type) {
        Intent open = new Intent(Intent.ACTION_VIEW);
        open.setDataAndType(uri, type);
        open.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(open);
        } catch (ActivityNotFoundException ignored) {
            // No viewer installed: the toast already says where the file is.
        }
    }

    private static String cleanName(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || n.startsWith(".")) n = "IVVHOA-download" + n;
        return n.length() > 120 ? n.substring(n.length() - 120) : n;
    }
}
