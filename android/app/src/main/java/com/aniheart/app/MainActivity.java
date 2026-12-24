package com.aniheart.app;

import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Блокировка рекламных и трекинговых запросов, включая запросы iframe плеера
        AdBlocker.load(this);
        Bridge bridge = getBridge();
        if (bridge != null) {
            bridge.setWebViewClient(new AdBlockWebViewClient(bridge));
        }
    }

    /**
     * Сайт Ani-Heart открывается в этом же WebView (server.allowNavigation), поэтому
     * системная кнопка «назад» должна сначала пройти по истории WebView — так из сайта
     * или из плеера можно вернуться в приложение, а не закрыть его.
     */
    @Override
    public void onBackPressed() {
        Bridge bridge = getBridge();
        WebView webView = bridge == null ? null : bridge.getWebView();
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }
}
