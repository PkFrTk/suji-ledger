package com.pkfrtk.suji;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * 素记 Android 壳：本地 WebView 加载打包进 assets 的网页应用。
 * 不依赖任何 AndroidX / 第三方库；导出与备份通过 NativeBridge 暴露给 JS。
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/www/index.html";

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 让 WebView 底色跟随主题，避免首帧白闪
        TypedValue tv = new TypedValue();
        getTheme().resolveAttribute(android.R.attr.colorBackground, tv, true);

        webView = new WebView(this);
        webView.setBackgroundColor(tv.data);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 只允许本地资源，拦截一切外部跳转
                return !HOST.equals(request.getUrl().getHost());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!HOST.equals(uri.getHost())) {
                    return super.shouldInterceptRequest(view, request);
                }
                String path = uri.getPath();
                if (path != null && path.startsWith("/")) {
                    path = path.substring(1);
                }
                if (path == null || path.isEmpty()) {
                    path = "www/index.html";
                }
                try {
                    InputStream input = getAssets().open(path);
                    String mime = mimeOf(path);
                    String encoding = isTextMime(mime) ? "utf-8" : null;
                    return new WebResourceResponse(mime, encoding, input);
                } catch (IOException e) {
                    return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream("404 Not Found".getBytes())
                    );
                }
            }
        });

        webView.addJavascriptInterface(new NativeBridge(this), "AndroidShell");
        setContentView(webView);
        webView.loadUrl(START_URL);
    }

    private static String mimeOf(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".webmanifest")) return "application/manifest+json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/")
                || mime.contains("javascript")
                || mime.contains("json")
                || mime.contains("manifest")
                || mime.contains("svg");
    }

    @Override
    public void onBackPressed() {
        // 先交给网页处理：关闭弹窗 / 返回上一页；网页返回 exit 时才退出应用
        String js = "(function(){"
                + "var d=document.querySelector('dialog[open]');"
                + "if(d){d.close();return 'handled';}"
                + "if(location.hash&&location.hash!=='#/'&&location.hash!==''){history.back();return 'handled';}"
                + "return 'exit';"
                + "})()";
        webView.evaluateJavascript(js, value -> {
            if (value != null && value.contains("exit")) {
                finish();
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidShell");
            webView.destroy();
        }
        super.onDestroy();
    }
}
