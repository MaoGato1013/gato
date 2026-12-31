package com.shiguang.studio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Gato · 手机离线版
 * 本地页面运行在 http://app.local（由 shouldInterceptRequest 从 assets/www 提供），
 * 数据存在本机 IndexedDB；连上电脑时由页面里的 offline.js 通过 HTTP 与电脑端同步。
 */
public class MainActivity extends Activity {
    private static final String APP_HOST = "app.local";
    private static final String START_URL = "http://app.local/index.html";
    private static final int REQUEST_FILE = 1001;
    private static final int REQUEST_VOICE = 1002;
    private static final int REQUEST_MEDIA = 1003;
    private static final int REQUEST_PCM = 1006;
    private AudioRecord pcmRecord;
    private Thread pcmThread;
    private volatile boolean pcmRunning = false;
    private boolean pendingPcmStart = false;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private SpeechRecognizer speechRecognizer;
    private boolean pendingVoiceStart = false;
    private OutputStream backupStream;
    private Uri backupUri;
    private File backupFile;
    private String backupLocation;
    /** 热更新界面资源目录（filesDir/webhot/current）；有则优先于 APK 内置 assets。 */
    private volatile File hotCurrentDir;
    private static final String HOT_ROOT = "webhot";
    private AlertDialog downloadDialog;
    private ProgressBar downloadBar;
    private TextView downloadText;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hotCurrentDir = new File(new File(getFilesDir(), HOT_ROOT), "current");

        Window window = getWindow();
        window.setStatusBarColor(0xFFF3EEE5);
        window.setNavigationBarColor(0xFFFBF8F2);
        int flags = window.getDecorView().getSystemUiVisibility()
                | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.getDecorView().setSystemUiVisibility(flags);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF3EEE5);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " GatoApp/2.8.0");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equals(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.isEmpty() || "/".equals(path)) {
                        path = "/index.html";
                    }
                    if (path.contains("..")) {
                        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                    }
                    InputStream is = null;
                    // 热更新目录优先，缺失的文件回退到 APK 内置 assets
                    File current = hotCurrentDir;
                    if (current != null) {
                        try {
                            File hotFile = new File(current, path.startsWith("/") ? path.substring(1) : path);
                            String rootPath = current.getCanonicalPath() + File.separator;
                            if (hotFile.getCanonicalPath().startsWith(rootPath) && hotFile.isFile()) {
                                is = new FileInputStream(hotFile);
                            }
                        } catch (Exception ignored) {
                            // 读不到热更新文件就回退 assets
                        }
                    }
                    if (is == null) {
                        try {
                            is = getAssets().open("www" + path);
                        } catch (IOException e) {
                            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                        }
                    }
                    String mime = guessMime(path);
                    String enc = (mime.startsWith("text/") || mime.startsWith("application/javascript") || mime.startsWith("application/json"))
                            ? "utf-8" : null;
                    WebResourceResponse resp = new WebResourceResponse(mime, enc, is);
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-cache");
                    resp.setResponseHeaders(headers);
                    return resp;
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) {
                    return false;
                }
                String host = uri.getHost();
                String scheme = uri.getScheme();
                if (APP_HOST.equals(host)) {
                    return false;
                }
                if ("http".equals(scheme) || "https".equals(scheme) || "tel".equals(scheme) || "mailto".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // 没有可处理的应用时忽略
                    }
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] accept = params.getAcceptTypes();
                boolean documentMode = false;
                if (accept != null) {
                    for (String a : accept) {
                        if (a == null) continue;
                        String low = a.toLowerCase();
                        if (low.contains("zip") || low.contains("json") || low.contains("rar") || low.contains("7z") || low.contains("archive")) {
                            documentMode = true;
                            break;
                        }
                    }
                }
                if (documentMode) {
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "application/zip", "application/x-zip-compressed", "application/json", "application/octet-stream",
                            "application/x-rar-compressed", "application/vnd.rar", "application/x-7z-compressed"
                    });
                } else {
                    intent.setType("image/*");
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"
                    });
                }
                try {
                    startActivityForResult(Intent.createChooser(intent, documentMode ? "选择 Gato 备份文件" : "选择动作参考图"), REQUEST_FILE);
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "没有找到可用的文件选择器", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        webView.addJavascriptInterface(new BackupBridge(), "GatoNative");
        webView.loadUrl(START_URL);
    }

    /**
     * 本地备份导出桥接：JS 端按块传 base64，原生端流式写入下载目录，避免整包卡在内存里。
     */
    private final class BackupBridge {
        @JavascriptInterface
        public String beginBackup(String name) {
            cancelBackup();
            String safe = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (safe.isEmpty()) safe = "GatoBackup.zip";
            if (!safe.toLowerCase().endsWith(".zip")) safe = safe + ".zip";
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/zip");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/GatoBackup");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return "ERR:无法在下载目录创建备份文件";
                    backupUri = uri;
                    backupStream = getContentResolver().openOutputStream(uri);
                    if (backupStream == null) {
                        getContentResolver().delete(uri, null, null);
                        backupUri = null;
                        return "ERR:无法写入下载目录";
                    }
                    backupLocation = "下载/GatoBackup/" + safe;
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "GatoBackup");
                    if (!dir.exists() && !dir.mkdirs()) return "ERR:无法创建备份目录";
                    File f = new File(dir, safe);
                    backupFile = f;
                    backupStream = new FileOutputStream(f);
                    backupLocation = f.getAbsolutePath();
                }
                return "OK";
            } catch (Exception e) {
                cancelBackup();
                return "ERR:" + (e.getMessage() == null ? "无法创建备份文件" : e.getMessage());
            }
        }

        @JavascriptInterface
        public String writeBackupChunk(String base64) {
            if (backupStream == null) return "ERR:备份尚未开始";
            try {
                byte[] bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
                backupStream.write(bytes);
                return "OK:" + bytes.length;
            } catch (Exception e) {
                return "ERR:" + (e.getMessage() == null ? "写入备份失败" : e.getMessage());
            }
        }

        @JavascriptInterface
        public String endBackup() {
            if (backupStream == null) return "ERR:备份尚未开始";
            try {
                backupStream.flush();
                backupStream.close();
                backupStream = null;
                if (backupUri != null) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(backupUri, values, null, null);
                    backupUri = null;
                }
                String location = backupLocation == null ? "" : backupLocation;
                backupFile = null;
                backupLocation = null;
                return "OK:" + location;
            } catch (Exception e) {
                cancelBackup();
                return "ERR:" + (e.getMessage() == null ? "保存备份失败" : e.getMessage());
            }
        }

        @JavascriptInterface
        public void cancelBackup() {
            try {
                if (backupStream != null) backupStream.close();
            } catch (Exception ignored) {
                // 忽略关闭失败
            }
            backupStream = null;
            if (backupUri != null) {
                try {
                    getContentResolver().delete(backupUri, null, null);
                } catch (Exception ignored) {
                    // 忽略清理失败
                }
                backupUri = null;
            }
            if (backupFile != null) {
                try {
                    //noinspection ResultOfMethodCallIgnored
                    backupFile.delete();
                } catch (Exception ignored) {
                    // 忽略清理失败
                }
                backupFile = null;
            }
            backupLocation = null;
        }

        /* ------------------------- 应用内更新 ------------------------- */

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo info = MainActivity.this.getPackageManager().getPackageInfo(MainActivity.this.getPackageName(), 0);
                long code = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
                JSONObject res = new JSONObject();
                res.put("versionName", info.versionName == null ? "" : info.versionName);
                res.put("versionCode", code);
                return res.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String downloadAndInstallApk(String url, String sha256) {
            try {
                if (Build.VERSION.SDK_INT >= 26 && !MainActivity.this.getPackageManager().canRequestPackageInstalls()) {
                    try {
                        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + MainActivity.this.getPackageName()));
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception ignored) {
                        // 设置页打不开时仍返回授权提示，用户可手动去系统设置
                    }
                    JSONObject res = new JSONObject();
                    res.put("ok", false);
                    res.put("needPermission", true);
                    return res.toString();
                }
                showDownloadDialog("正在下载新版 App", "正在连接下载地址…");
                File dir = new File(MainActivity.this.getFilesDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("无法创建更新目录");
                File tmp = new File(dir, "gato-update.tmp");
                File apk = new File(dir, "gato-update.apk");
                deleteRecursive(tmp);
                deleteRecursive(apk);
                downloadVerified(url, tmp, 200L * 1024 * 1024, sha256, new DownloadProgress() {
                    @Override
                    public void onProgress(long done, long total) {
                        updateDownloadDialog("正在下载新版 App", done, total);
                    }
                });
                if (!tmp.renameTo(apk)) {
                    deleteRecursive(tmp);
                    throw new Exception("无法保存安装包");
                }
                updateDownloadMessage("正在下载新版 App", "下载完成，正在打开系统安装器…");
                Uri apkUri = Uri.parse("content://" + UpdateProvider.AUTHORITY + "/update.apk");
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                intent.setClipData(ClipData.newRawUri("apk", apkUri));
                startActivity(intent);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                return res.toString();
            } catch (Exception e) {
                try {
                    JSONObject res = new JSONObject();
                    res.put("ok", false);
                    res.put("error", e.getMessage() == null ? "下载更新失败" : e.getMessage());
                    return res.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"下载更新失败\"}";
                }
            } finally {
                dismissDownloadDialog();
            }
        }

        @JavascriptInterface
        public String applyWebUpdate(String url, String sha256, int versionCode) {
            File root = new File(MainActivity.this.getFilesDir(), HOT_ROOT);
            File zipFile = new File(root, "update.zip");
            File staging = new File(root, "staging");
            try {
                if (versionCode <= 0) throw new Exception("更新版本号不正确");
                showDownloadDialog("正在下载界面更新", "正在连接下载地址…");
                if (!root.exists() && !root.mkdirs()) throw new Exception("无法创建更新目录");
                deleteRecursive(staging);
                deleteRecursive(zipFile);
                downloadVerified(url, zipFile, 60L * 1024 * 1024, sha256, new DownloadProgress() {
                    @Override
                    public void onProgress(long done, long total) {
                        updateDownloadDialog("正在下载界面更新", done, total);
                    }
                });
                updateDownloadMessage("正在下载界面更新", "下载完成，正在校验并应用新界面…");
                if (!staging.mkdirs()) throw new Exception("无法创建临时目录");
                int entries = 0;
                long total = 0;
                byte[] buf = new byte[16384];
                try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
                    ZipEntry ze;
                    while ((ze = zis.getNextEntry()) != null) {
                        String name = ze.getName().replace('\\', '/');
                        if (ze.isDirectory() || name.endsWith("/")) continue;
                        if (name.isEmpty() || name.startsWith("/") || name.contains("../") || name.equals("..") || name.contains(":")) {
                            throw new Exception("更新包内容不安全");
                        }
                        entries++;
                        if (entries > 2000) throw new Exception("更新包文件过多");
                        File outFile = new File(staging, name);
                        String stagingPath = staging.getCanonicalPath() + File.separator;
                        if (!outFile.getCanonicalPath().startsWith(stagingPath)) throw new Exception("更新包路径不安全");
                        File parent = outFile.getParentFile();
                        if (parent != null && !parent.exists() && !parent.mkdirs()) throw new Exception("无法创建目录");
                        try (FileOutputStream out = new FileOutputStream(outFile)) {
                            int n;
                            while ((n = zis.read(buf)) > 0) {
                                total += n;
                                if (total > 100L * 1024 * 1024) throw new Exception("更新包解压过大");
                                out.write(buf, 0, n);
                            }
                        }
                    }
                }
                for (String req : new String[]{"index.html", "app.js", "offline.js", "styles.css", "vendor/fflate.js", "build-info.json"}) {
                    if (!new File(staging, req).isFile()) throw new Exception("更新包缺少必要文件：" + req);
                }
                JSONObject bi = new JSONObject(readText(new File(staging, "build-info.json")));
                if (bi.optInt("webVersionCode", -1) != versionCode) throw new Exception("更新包版本与清单不一致");
                File current = new File(root, "current");
                File prev = new File(root, "prev");
                deleteRecursive(prev);
                if (current.exists() && !current.renameTo(prev)) throw new Exception("无法切换到新版本");
                if (!staging.renameTo(current)) {
                    if (prev.exists()) prev.renameTo(current);
                    throw new Exception("无法启用新界面");
                }
                deleteRecursive(zipFile);
                hotCurrentDir = current;
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("versionCode", versionCode);
                res.put("webVersion", bi.optString("version", ""));
                return res.toString();
            } catch (Exception e) {
                try {
                    deleteRecursive(staging);
                    deleteRecursive(zipFile);
                } catch (Exception ignored) {
                    // 忽略清理失败
                }
                try {
                    JSONObject res = new JSONObject();
                    res.put("ok", false);
                    res.put("error", e.getMessage() == null ? "应用热更新失败" : e.getMessage());
                    return res.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"应用热更新失败\"}";
                }
            } finally {
                dismissDownloadDialog();
            }
        }

        /** 把 Canvas 生成的 PNG 保存到系统相册（Android 10+ 用 MediaStore，旧版写入应用图片目录并扫描）。 */
        @JavascriptInterface
        public String saveImageToGallery(String base64, String name) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String safe = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (safe.isEmpty()) safe = "Gato-" + System.currentTimeMillis() + ".png";
                if (!safe.toLowerCase().endsWith(".png")) safe = safe + ".png";
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safe);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Gato");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return "{\"ok\":false,\"error\":\"无法在相册创建图片\"}";
                    OutputStream out = null;
                    try {
                        out = getContentResolver().openOutputStream(uri);
                        if (out == null) throw new IOException("无法写入图片");
                        out.write(bytes);
                        out.flush();
                    } finally {
                        if (out != null) {
                            try { out.close(); } catch (IOException ignored) { /* ignore */ }
                        }
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContentResolver().update(uri, done, null, null);
                    JSONObject res = new JSONObject();
                    res.put("ok", true);
                    res.put("saved", "Pictures/Gato/" + safe);
                    return res.toString();
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Gato");
                    if (!dir.exists() && !dir.mkdirs()) return "{\"ok\":false,\"error\":\"无法创建图片目录\"}";
                    File outFile = new File(dir, safe);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        fos.close();
                    }
                    MediaScannerConnection.scanFile(MainActivity.this, new String[]{outFile.getAbsolutePath()}, new String[]{"image/png"}, null);
                    JSONObject res = new JSONObject();
                    res.put("ok", true);
                    res.put("saved", outFile.getAbsolutePath());
                    return res.toString();
                }
            } catch (Exception e) {
                try {
                    JSONObject res = new JSONObject();
                    res.put("ok", false);
                    res.put("error", e.getMessage() == null ? "保存到相册失败" : e.getMessage());
                    return res.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"保存到相册失败\"}";
                }
            }
        }

        /** 语音排单：用系统 SpeechRecognizer 识别中文，结果回调到页面的 __gatoVoiceResult / __gatoVoiceError。 */
        @JavascriptInterface
        public String startVoiceInput() {
            if (!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                return "{\"ok\":false,\"error\":\"此设备没有可用的系统语音识别服务，可以直接输入文字或粘贴约拍文案\"}";
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        pendingVoiceStart = true;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_VOICE);
                    } else {
                        beginVoiceRecognition();
                    }
                }
            });
            return "{\"ok\":true}";
        }

        @JavascriptInterface
        public void stopVoiceInput() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingVoiceStart = false;
                    if (speechRecognizer != null) {
                        try {
                            speechRecognizer.stopListening();
                        } catch (Exception ignored) {
                            // ignore
                        }
                    }
                }
            });
        }

        /** 原生读取更新清单（绕过 WebView CORS；跟随 GitHub Releases 的跳转，限 2MB）。 */
        @JavascriptInterface
        public String fetchText(String url) {
            HttpURLConnection conn = null;
            try {
                URL u = new URL(url);
                String proto = u.getProtocol();
                if (!"https".equalsIgnoreCase(proto) && !"http".equalsIgnoreCase(proto)) {
                    throw new IOException("不支持的更新地址");
                }
                conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(15000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("Accept", "application/json,text/plain,*/*");
                conn.setRequestProperty("User-Agent", "GatoApp/2.8.0");
                int code = conn.getResponseCode();
                InputStream in = code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream();
                if (in == null) throw new IOException("HTTP " + code);
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > 2 * 1024 * 1024) throw new IOException("更新清单过大");
                    bos.write(buf, 0, n);
                }
                in.close();
                if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
                return bos.toString("UTF-8");
            } catch (Exception e) {
                String msg = e.getMessage();
                throw new RuntimeException(msg == null || msg.isEmpty() ? "网络请求失败" : msg);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        /** 离线语音：开始采集 16k 单声道 PCM16，通过 __gatoPcmChunk(base64) 推给页面里的 Vosk 模型。 */
        @JavascriptInterface
        public String startPcmCapture() {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        pendingPcmStart = true;
                        try {
                            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_PCM);
                        } catch (Exception e) {
                            pendingPcmStart = false;
                            sendPcmError("无法申请麦克风权限");
                        }
                    }
                });
                return "{\"ok\":true,\"pending\":true}";
            }
            startPcmCaptureInternal();
            return "{\"ok\":true}";
        }

        @JavascriptInterface
        public void stopPcmCapture() {
            stopPcmCaptureInternal();
        }

        /** 打开已安装的抖音 / 小红书做搜索：优先 App 内搜索深链，其次打开 App 并复制搜索词，最后回退浏览器。 */
        @JavascriptInterface
        public String openSearchApp(String platform, String query) {
            String q = query == null ? "" : query.trim();
            String p = platform == null ? "" : platform.toLowerCase();
            boolean isXhs = p.contains("xhs") || p.contains("red") || p.contains("红");
            String label = isXhs ? "小红书" : "抖音";
            String enc = Uri.encode(q);
            String primaryPkg = isXhs ? "com.xingin.xhs" : "com.ss.android.ugc.aweme";
            String[] searchUris;
            if (isXhs) {
                searchUris = new String[]{
                        "xhsdiscover://search/result?keyword=" + enc,
                        "xhsdiscover://search?keyword=" + enc,
                        "xhsdiscover://home/search_result?keyword=" + enc
                };
            } else {
                searchUris = new String[]{
                        "snssdk1128://search?keyword=" + enc,
                        "snssdk1128://search/result?keyword=" + enc
                };
            }
            if (!q.isEmpty()) {
                for (String u : searchUris) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                        intent.setPackage(primaryPkg);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        // 直接用系统启动；不依赖 resolveActivity，避免包可见性 / 不同系统版本差异
                        startActivity(intent);
                        return searchAppResult(true, "search", "已在" + label + "中搜索：" + q);
                    } catch (Exception ignored) {
                        // 尝试下一个深链
                    }
                }
            }
            String[] packages = isXhs ? new String[]{"com.xingin.xhs"} : new String[]{"com.ss.android.ugc.aweme", "com.ss.android.ugc.aweme.lite"};
            for (String pkg : packages) {
                try {
                    Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(launch);
                        try {
                            ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                            if (cm != null && !q.isEmpty()) cm.setPrimaryClip(ClipData.newPlainText("Gato 搜索词", q));
                        } catch (Exception ignored) {
                            // 复制失败不影响打开 App
                        }
                        return searchAppResult(true, "app", "已打开" + label + "，搜索词已复制，直接在搜索框粘贴即可");
                    }
                } catch (Exception ignored) {
                    // 尝试下一个包名
                }
            }
            try {
                String url = isXhs ? "https://www.xiaohongshu.com/search_result?keyword=" + enc : "https://www.douyin.com/search/" + enc;
                Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(web);
                return searchAppResult(true, "web", "没有检测到" + label + " App，已用浏览器打开搜索");
            } catch (Exception e) {
                return searchAppResult(false, "", "无法打开" + label + "：没有找到已安装的 App 或浏览器");
            }
        }

        /** 开启桌面悬浮条（需要「显示在其他应用上层」权限）。 */
        @JavascriptInterface
        public String startOverlay() {
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(MainActivity.this)) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()));
                            startActivity(intent);
                        } catch (Exception ignored) {
                            // ignore
                        }
                    }
                });
                return "{\"ok\":false,\"error\":\"请先允许 Gato「显示在其他应用上层」，返回后再点一次开启悬浮窗\"}";
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent svc = new Intent(MainActivity.this, OverlayService.class);
                        if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc);
                        else startService(svc);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "开启悬浮窗失败：" + (e.getMessage() == null ? "未知错误" : e.getMessage()), Toast.LENGTH_SHORT).show();
                    }
                }
            });
            return "{\"ok\":true}";
        }

        @JavascriptInterface
        public String stopOverlay() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        stopService(new Intent(MainActivity.this, OverlayService.class));
                    } catch (Exception ignored) {
                        // ignore
                    }
                }
            });
            return "{\"ok\":true}";
        }

        /** 读取最近名称含 Screenshot / 截屏 的图片（Base64），用于截屏收集。 */
        @JavascriptInterface
        public String getRecentScreenshots(int limit) {
            if (!hasMediaPermission()) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            requestPermissions(new String[]{mediaPermissionName()}, REQUEST_MEDIA);
                        } catch (Exception ignored) {
                            // ignore
                        }
                    }
                });
                return "{\"ok\":false,\"needPermission\":true,\"error\":\"需要相册权限来读取最近截图；请允许后系统会自动继续读取\"}";
            }
            try {
                int max = Math.max(1, Math.min(12, limit));
                List<JSONObject> items = new ArrayList<>();
                String[] projection;
                if (Build.VERSION.SDK_INT >= 29) {
                    projection = new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.MIME_TYPE, MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media.RELATIVE_PATH};
                } else {
                    projection = new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.MIME_TYPE, MediaStore.Images.Media.DATE_ADDED};
                }
                Cursor cursor = getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, projection, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC");
                if (cursor != null) {
                    try {
                        int idCol = cursor.getColumnIndex(MediaStore.Images.Media._ID);
                        int nameCol = cursor.getColumnIndex(MediaStore.Images.Media.DISPLAY_NAME);
                        int mimeCol = cursor.getColumnIndex(MediaStore.Images.Media.MIME_TYPE);
                        int rows = 0;
                        while (cursor.moveToNext() && items.size() < max && rows < 300) {
                            rows++;
                            String name = nameCol >= 0 ? cursor.getString(nameCol) : "";
                            String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "image/jpeg";
                            String path = "";
                            if (Build.VERSION.SDK_INT >= 29) {
                                int pathCol = cursor.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH);
                                if (pathCol >= 0) path = cursor.getString(pathCol);
                            }
                            String lower = name == null ? "" : name.toLowerCase();
                            String lowerPath = path == null ? "" : path.toLowerCase();
                            boolean isShot = lower.contains("screenshot") || lower.contains("截屏") || lowerPath.contains("screenshot");
                            if (!isShot) continue;
                            long id = cursor.getLong(idCol);
                            Uri uri = android.content.ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                            try (InputStream in = getContentResolver().openInputStream(uri); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                                if (in == null) continue;
                                byte[] buf = new byte[8192];
                                int n;
                                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                                byte[] data = out.toByteArray();
                                if (data.length > 12 * 1024 * 1024) continue;
                                JSONObject item = new JSONObject();
                                item.put("name", name == null || name.isEmpty() ? "screenshot.jpg" : name);
                                item.put("mime", mime == null || mime.isEmpty() ? "image/jpeg" : mime);
                                item.put("dataBase64", Base64.encodeToString(data, Base64.NO_WRAP));
                                items.add(item);
                            } catch (Exception ignored) {
                                // 跳过无法读取的图片
                            }
                        }
                    } finally {
                        cursor.close();
                    }
                }
                JSONArray arr = new JSONArray();
                for (JSONObject it : items) arr.put(it);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("items", arr);
                return res.toString();
            } catch (Exception e) {
                try {
                    JSONObject res = new JSONObject();
                    res.put("ok", false);
                    res.put("error", "读取截图失败：" + (e.getMessage() == null ? "未知错误" : e.getMessage()));
                    return res.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false,\"error\":\"读取截图失败\"}";
                }
            }
        }
    }

    private synchronized void startPcmCaptureInternal() {
        if (pcmRunning) return;
        try {
            int min = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) min = 3200 * 2;
            int bufSize = Math.max(min, 3200 * 2);
            final AudioRecord rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) {
                try {
                    rec.release();
                } catch (Exception ignored) {
                    // ignore
                }
                sendPcmError("录音初始化失败，请检查麦克风是否被占用");
                return;
            }
            pcmRecord = rec;
            pcmRunning = true;
            rec.startRecording();
            pcmThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    byte[] buf = new byte[3200 * 2];
                    while (pcmRunning && pcmRecord == rec) {
                        int n;
                        try {
                            n = rec.read(buf, 0, buf.length);
                        } catch (Exception e) {
                            break;
                        }
                        if (n > 0) {
                            final String b64 = Base64.encodeToString(Arrays.copyOf(buf, n), Base64.NO_WRAP);
                            runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    if (webView != null) {
                                        webView.evaluateJavascript("window.__gatoPcmChunk && window.__gatoPcmChunk('" + b64 + "')", null);
                                    }
                                }
                            });
                        } else if (n < 0) {
                            break;
                        }
                    }
                }
            });
            pcmThread.start();
        } catch (Exception e) {
            sendPcmError("无法启动录音：" + (e.getMessage() == null ? "未知错误" : e.getMessage()));
        }
    }

    private synchronized void stopPcmCaptureInternal() {
        pcmRunning = false;
        final AudioRecord rec = pcmRecord;
        pcmRecord = null;
        if (rec != null) {
            try {
                rec.stop();
            } catch (Exception ignored) {
                // ignore
            }
            try {
                rec.release();
            } catch (Exception ignored) {
                // ignore
            }
        }
    }

    private void sendPcmError(String msg) {
        if (webView == null) return;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript("window.__gatoPcmError && window.__gatoPcmError(" + JSONObject.quote(msg == null ? "录音失败" : msg) + ")", null);
                }
            }
        });
    }

    private String searchAppResult(boolean ok, String via, String message) {
        try {
            JSONObject res = new JSONObject();
            res.put("ok", ok);
            res.put("via", via == null ? "" : via);
            res.put("message", message == null ? "" : message);
            if (!ok) res.put("error", message == null ? "打开失败" : message);
            return res.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"打开失败\"}";
        }
    }

    private String mediaPermissionName() {
        return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean hasMediaPermission() {
        return checkSelfPermission(mediaPermissionName()) == PackageManager.PERMISSION_GRANTED;
    }

    private void sendMediaPermission(boolean granted) {
        if (webView == null) return;
        String js = "window.__gatoMediaPermission && window.__gatoMediaPermission(" + (granted ? "true" : "false") + ")";
        webView.evaluateJavascript(js, null);
    }

    private void beginVoiceRecognition() {
        try {
            if (speechRecognizer == null) speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
            speechRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {
                }

                @Override
                public void onBeginningOfSpeech() {
                }

                @Override
                public void onRmsChanged(float rmsdB) {
                }

                @Override
                public void onBufferReceived(byte[] buffer) {
                }

                @Override
                public void onEndOfSpeech() {
                }

                @Override
                public void onError(int error) {
                    sendVoiceError(voiceErrorMessage(error));
                }

                @Override
                public void onResults(Bundle results) {
                    sendVoiceResult(extractVoiceText(results), true);
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    sendVoiceResult(extractVoiceText(partialResults), false);
                }

                @Override
                public void onEvent(int eventType, Bundle params) {
                }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN");
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "zh-CN");
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            speechRecognizer.startListening(intent);
        } catch (Exception e) {
            sendVoiceError("语音识别启动失败：" + (e.getMessage() == null ? "未知错误" : e.getMessage()));
        }
    }

    private String extractVoiceText(Bundle bundle) {
        if (bundle == null) return "";
        ArrayList<String> list = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (list == null || list.isEmpty()) return "";
        return list.get(0) == null ? "" : list.get(0);
    }

    private void sendVoiceResult(String text, boolean isFinal) {
        if (webView == null) return;
        String js = "window.__gatoVoiceResult && window.__gatoVoiceResult(" + JSONObject.quote(text == null ? "" : text) + "," + (isFinal ? "true" : "false") + ")";
        webView.evaluateJavascript(js, null);
    }

    private void sendVoiceError(String msg) {
        if (webView == null) return;
        String js = "window.__gatoVoiceError && window.__gatoVoiceError(" + JSONObject.quote(msg == null ? "语音识别失败" : msg) + ")";
        webView.evaluateJavascript(js, null);
    }

    private String voiceErrorMessage(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "录音出错了，请检查麦克风后重试";
            case SpeechRecognizer.ERROR_CLIENT:
                return "语音识别客户端异常，请重试";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "需要麦克风权限才能语音排单；可以在系统设置里允许 Gato 使用麦克风，或直接输入文字";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "系统语音服务网络不可用；可以输入文字，或检查系统语音服务的离线语言包";
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "没有听清，再说一遍试试；也可以直接输入文字";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "系统语音识别正忙，请稍后再试";
            case SpeechRecognizer.ERROR_SERVER:
                return "系统语音识别服务异常，请稍后再试或直接输入文字";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "没有听到声音，再点麦克风说一次";
            default:
                return "语音识别失败（错误 " + error + "），可以直接输入文字";
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_VOICE) {
            boolean pending = pendingVoiceStart;
            pendingVoiceStart = false;
            if (pending) {
                if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                    beginVoiceRecognition();
                } else {
                    sendVoiceError("需要麦克风权限才能语音排单；可以在系统设置里允许 Gato 使用麦克风，或直接输入文字");
                }
            }
        } else if (requestCode == REQUEST_MEDIA) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            sendMediaPermission(granted);
        } else if (requestCode == REQUEST_PCM) {
            boolean pending = pendingPcmStart;
            pendingPcmStart = false;
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (pending) {
                if (granted) startPcmCaptureInternal();
                else sendPcmError("需要麦克风权限才能使用离线语音；可直接输入文字");
            }
        }
    }

    private interface DownloadProgress {
        void onProgress(long done, long total);
    }

    private String fmtBytes(long bytes) {
        if (bytes < 0) bytes = 0;
        if (bytes >= 1024L * 1024L) return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
        if (bytes >= 1024L) return String.format(Locale.US, "%.0f KB", bytes / 1024.0);
        return bytes + " B";
    }

    private void showDownloadDialog(final String title, final String initial) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    LinearLayout box = new LinearLayout(MainActivity.this);
                    box.setOrientation(LinearLayout.VERTICAL);
                    int pad = (int) (20 * getResources().getDisplayMetrics().density);
                    box.setPadding(pad, pad / 2, pad, 0);
                    downloadText = new TextView(MainActivity.this);
                    downloadText.setText(initial);
                    downloadText.setTextSize(14);
                    box.addView(downloadText);
                    downloadBar = new ProgressBar(MainActivity.this, null, android.R.attr.progressBarStyleHorizontal);
                    downloadBar.setMax(100);
                    downloadBar.setProgress(0);
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    lp.topMargin = pad / 2;
                    box.addView(downloadBar, lp);
                    downloadDialog = new AlertDialog.Builder(MainActivity.this)
                            .setTitle(title)
                            .setView(box)
                            .setCancelable(false)
                            .create();
                    downloadDialog.show();
                } catch (Exception ignored) {
                    // 无法显示进度框时仍继续下载
                }
            }
        });
    }

    private void updateDownloadDialog(final String title, final long done, final long total) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (downloadDialog == null) return;
                try {
                    if (title != null) downloadDialog.setTitle(title);
                    if (total > 0) {
                        long shown = Math.min(done, total);
                        int pct = (int) (shown * 100 / total);
                        if (downloadBar != null) {
                            downloadBar.setIndeterminate(false);
                            downloadBar.setProgress(pct);
                        }
                        if (downloadText != null) {
                            downloadText.setText("已下载 " + fmtBytes(shown) + " / " + fmtBytes(total) + "（" + pct + "%）");
                        }
                    } else {
                        if (downloadBar != null) downloadBar.setIndeterminate(true);
                        if (downloadText != null) downloadText.setText("已下载 " + fmtBytes(done) + "…");
                    }
                } catch (Exception ignored) {
                    // 忽略刷新失败
                }
            }
        });
    }

    private void updateDownloadMessage(final String title, final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (downloadDialog == null) return;
                try {
                    if (title != null) downloadDialog.setTitle(title);
                    if (downloadText != null) downloadText.setText(message);
                    if (downloadBar != null) {
                        downloadBar.setIndeterminate(false);
                        downloadBar.setProgress(100);
                    }
                } catch (Exception ignored) {
                    // 忽略刷新失败
                }
            }
        });
    }

    private void dismissDownloadDialog() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (downloadDialog != null) {
                    try {
                        downloadDialog.dismiss();
                    } catch (Exception ignored) {
                        // 忽略关闭失败
                    }
                    downloadDialog = null;
                    downloadBar = null;
                    downloadText = null;
                }
            }
        });
    }

    private File downloadVerified(String url, File dest, long maxBytes, String expectedSha256, DownloadProgress progress) throws Exception {
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) throw new Exception("更新地址不正确");
        String expected = expectedSha256 == null ? "" : expectedSha256.trim().toLowerCase();
        if (expected.isEmpty()) throw new Exception("缺少更新文件校验值");
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(30000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "*/*");
            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) throw new Exception("下载失败（HTTP " + code + "）");
            long len = conn.getContentLengthLong();
            if (len > maxBytes) throw new Exception("更新文件过大");
            if (progress != null) progress.onProgress(0, len);
            File parent = dest.getParentFile();
            if (parent != null && !parent.exists() && !parent.mkdirs()) throw new Exception("无法创建更新目录");
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long total = 0;
            long lastNotify = 0;
            byte[] buf = new byte[16384];
            try (InputStream in = new BufferedInputStream(conn.getInputStream()); FileOutputStream out = new FileOutputStream(dest)) {
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > maxBytes) throw new Exception("更新文件过大");
                    md.update(buf, 0, n);
                    out.write(buf, 0, n);
                    long now = System.currentTimeMillis();
                    if (progress != null && (now - lastNotify >= 120 || total == len)) {
                        lastNotify = now;
                        progress.onProgress(total, len);
                    }
                }
            }
            if (progress != null) progress.onProgress(total, len);
            if (!hex(md.digest()).equalsIgnoreCase(expected)) throw new Exception("更新文件校验失败");
            return dest;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String hex(byte[] data) {
        StringBuilder sb = new StringBuilder();
        for (byte b : data) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    private static String readText(File file) throws Exception {
        byte[] data = new byte[(int) file.length()];
        int off = 0;
        try (FileInputStream in = new FileInputStream(file)) {
            int n;
            while (off < data.length && (n = in.read(data, off, data.length - off)) > 0) off += n;
        }
        return new String(data, StandardCharsets.UTF_8);
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    private static String guessMime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("(window.SG_HANDLE_BACK && window.SG_HANDLE_BACK()) ? 1 : 0", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (value == null || !value.contains("1")) {
                    finish();
                }
            }
        });
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        stopPcmCaptureInternal();
        if (speechRecognizer != null) {
            try {
                speechRecognizer.destroy();
            } catch (Exception ignored) {
                // ignore
            }
            speechRecognizer = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
