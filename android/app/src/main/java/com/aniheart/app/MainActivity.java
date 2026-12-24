package com.aniheart.app;

import android.os.Bundle;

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
}
