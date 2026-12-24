package com.aniheart.app;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

import java.io.ByteArrayInputStream;

/**
 * Тот же клиент Capacitor, но рекламные запросы отдаются пустым ответом.
 * Работает и для запросов из встроенного iframe плеера — они идут через тот же WebView.
 */
public class AdBlockWebViewClient extends BridgeWebViewClient {

    private static final WebResourceResponse EMPTY_RESPONSE =
            new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));

    public AdBlockWebViewClient(Bridge bridge) {
        super(bridge);
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (url != null && !request.isForMainFrame() && AdBlocker.isBlocked(url.getHost())) {
            return EMPTY_RESPONSE;
        }
        return super.shouldInterceptRequest(view, request);
    }
}
