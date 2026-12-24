import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Конфиг нативного приложения (Android / iOS).
 *
 * Приложение — это сам сайт Ani-Heart: при запуске WebView открывает
 * https://ani-heart.com со всем их функционалом (плеер, вход в аккаунт, закладки,
 * комментарии). Нашей вёрстки в APK нет, webDir указывает на мини-страницу
 * на случай, если сайт не открылся.
 *
 * Сборка APK: npm run cap:sync → cd android && ./gradlew assembleDebug
 */
const config: CapacitorConfig = {
  appId: 'com.aniheart.app',
  appName: 'Ani-Heart',
  webDir: 'www',
  android: {
    allowMixedContent: false,
    backgroundColor: '#07060d',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#07060d',
  },
  server: {
    // Приложение открывается сразу с сайта, а не с локальной страницы.
    url: 'https://ani-heart.com',
    cleartext: false,
    /**
     * Домены, которые остаются внутри WebView, а не уходят в системный браузер:
     * сам сайт и плеер Kodik. Пустой список не нужен — без него переходы внутри
     * сайта всё равно остаются в приложении, а это подстраховка для плеера.
     */
    allowNavigation: [
      'ani-heart.com',
      '*.ani-heart.com',
      'kodik.info',
      '*.kodik.info',
      'kodikplayer.com',
      '*.kodikplayer.com',
      'kodik.biz',
      '*.kodik.biz',
    ],
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#07060d',
      androidScaleType: 'CENTER_CROP',
    },
  },
};

export default config;
