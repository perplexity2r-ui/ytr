package com.aniheart.app;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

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

        // Системная кнопка «назад» сначала листает историю WebView: приложение стартует
        // с сайта Ani-Heart (server.url), поэтому так можно вернуться из плеера и карточек,
        // а не выйти сразу из приложения.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                Bridge current = getBridge();
                WebView webView = current == null ? null : current.getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                // Истории больше нет — отдаём «назад» системе (выход из приложения).
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
