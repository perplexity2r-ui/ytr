package com.aniheart.app;

import android.content.Context;
import android.util.Log;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Блокировщик рекламы и трекеров на уровне WebView.
 *
 * Список хостов лежит в res/raw/adblock_hosts.txt (по одному на строку, # — комментарий),
 * его можно свободно дополнять: библиотека плеера подгружает рекламные скрипты и VAST
 * с отдельных доменов, и такие запросы мы отдаём пустым ответом.
 *
 * Ограничение: собственные оверлеи и прероллы плеера, которые приходят с его же домена,
 * этим способом не убираются — они часть стороннего iframe.
 */
public final class AdBlocker {

    private static final String TAG = "AniHeartAdBlock";
    private static final Set<String> BLOCKED = new HashSet<>();

    private static boolean enabled = true;
    private static boolean loaded = false;

    private AdBlocker() {}

    public static synchronized void load(Context context) {
        if (loaded) return;
        loaded = true;
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(context.getResources().openRawResource(R.raw.adblock_hosts)))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String host = line.trim().toLowerCase(Locale.ROOT);
                if (host.isEmpty() || host.startsWith("#")) continue;
                BLOCKED.add(host);
            }
            Log.i(TAG, "Загружено правил блокировки: " + BLOCKED.size());
        } catch (Exception error) {
            Log.w(TAG, "Не удалось прочитать список блокировки", error);
        }
    }

    /** Проверяет хост и все его родительские домены: ads.example.com -> example.com. */
    public static boolean isBlocked(String host) {
        if (!enabled || host == null || host.isEmpty()) return false;
        String current = host.toLowerCase(Locale.ROOT);
        while (true) {
            if (BLOCKED.contains(current)) return true;
            int dot = current.indexOf('.');
            if (dot < 0) return false;
            current = current.substring(dot + 1);
            if (current.indexOf('.') < 0) return BLOCKED.contains(current);
        }
    }

    public static void setEnabled(boolean value) {
        enabled = value;
    }

    public static boolean isEnabled() {
        return enabled;
    }
}
