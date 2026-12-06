package app.muxaro.studio;

import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    private WebResourceResponse tryResolveStaticRouteAsset(WebResourceRequest request) {
        if (this.bridge == null || request == null || request.getUrl() == null) return null;
        String method = request.getMethod();
        if (method != null && !"GET".equalsIgnoreCase(method)) return null;

        Uri uri = request.getUrl();
        String localUrlStr = this.bridge.getLocalUrl();
        if (localUrlStr == null) return null;
        Uri localUri = Uri.parse(localUrlStr);
        if (localUri == null
                || localUri.getScheme() == null
                || localUri.getHost() == null
                || !localUri.getScheme().equalsIgnoreCase(uri.getScheme())
                || !localUri.getHost().equalsIgnoreCase(uri.getHost())) {
            return null;
        }

        String rawPath = uri.getPath();
        if (rawPath == null || "/".equals(rawPath)) return null;
        if (rawPath.startsWith("/_next/")
                || rawPath.startsWith("/_capacitor_")
                || rawPath.startsWith("/api/")
                || rawPath.startsWith("/ffmpeg/")
                || rawPath.startsWith("/pdfium/")) {
            return null;
        }

        String lastSeg = uri.getLastPathSegment();
        if (lastSeg != null && lastSeg.contains(".")) return null;

        String cleanPath = rawPath.replaceAll("^/+", "").replaceAll("/+$", "");
        if (cleanPath.isEmpty() || cleanPath.contains("..")) return null;

        String[] candidates = new String[] {
            "public/" + cleanPath + "/index.html",
            "public/" + cleanPath + ".html"
        };
        for (String assetPath : candidates) {
            try {
                InputStream stream = getAssets().open(assetPath);
                InputStream injected = this.bridge.getLocalServer().getJavaScriptInjectedStream(stream);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                return new WebResourceResponse("text/html", "utf-8", 200, "OK", headers, injected);
            } catch (IOException ignored) {
            }
        }
        return null;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MuxaroAiPlugin.class);
        registerPlugin(MuxaroMediaPlugin.class);
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse routeResp = tryResolveStaticRouteAsset(request);
                    if (routeResp != null) {
                        return routeResp;
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            });
            WebView webView = this.bridge.getWebView();
            boolean isNightMode =
                (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                    == Configuration.UI_MODE_NIGHT_YES;
            webView.setBackgroundColor(Color.parseColor(isNightMode ? "#07080B" : "#F6F1E7"));
            webView.setVisibility(View.VISIBLE);
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

            // On Android 15 (API 35+), CapacitorWebView's default listener omits IME insets.
            // Combine systemBars | displayCutout | ime so the soft keyboard resizes the WebView cleanly.
            if (Build.VERSION.SDK_INT >= 35) {
                ViewCompat.setOnApplyWindowInsetsListener(webView, (v, windowInsets) -> {
                    Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                    ViewGroup.LayoutParams rawLp = v.getLayoutParams();
                    if (rawLp instanceof ViewGroup.MarginLayoutParams) {
                        ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) rawLp;
                        lp.leftMargin = bars.left;
                        lp.topMargin = bars.top;
                        lp.rightMargin = bars.right;
                        lp.bottomMargin = Math.max(bars.bottom, ime.bottom);
                        v.setLayoutParams(lp);
                    }
                    return WindowInsetsCompat.CONSUMED;
                });
                ViewCompat.requestApplyInsets(webView);
            }
        }
    }
}
