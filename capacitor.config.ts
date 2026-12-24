import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Конфиг нативной оболочки (Android / iOS).
 * Сборка APK:  npx cap add android && npm run cap:android
 * Сборка iOS:  npx cap add ios && npm run cap:ios
 */

/** Переменные окружения читаем безопасно: файл исполняет CLI Capacitor в Node. */
const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * По умолчанию APK — обёртка над самим сайтом: приложение стартует сразу с
 * https://ani-heart.com в своём WebView (не в браузере), со всем их функционалом:
 * плеер, вход в аккаунт, закладки сайта.
 *
 * ANIHEART_CLIENT=1 при сборке возвращает наш клиент (каталог, расписание, закладки),
 * а сайт открывается по кнопке «Открыть на Ani-Heart» внутри того же WebView.
 */
const CLIENT_MODE = env.ANIHEART_CLIENT === '1';
const SITE = 'https://ani-heart.com';

/** Домены, которые остаются внутри WebView, а не уходят в системный браузер. */
const ALLOWED_HOSTS = [
  'ani-heart.com',
  '*.ani-heart.com',
  'kodik.info',
  '*.kodik.info',
  'kodikplayer.com',
  '*.kodikplayer.com',
  'kodik.biz',
  '*.kodik.biz',
];

const config: CapacitorConfig = {
  appId: 'com.aniheart.app',
  appName: 'Ani-Heart',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#07060d',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#07060d',
  },
  server: CLIENT_MODE
    ? {
        androidScheme: 'https',
        /**
         * Домены, которые открываются в самом WebView приложения, а не в системном браузере.
         * Capacitor сравнивает хост целиком (маска без `*` поддомены не покрывает),
         * поэтому домен и его поддомены перечислены отдельно.
         */
        allowNavigation: ALLOWED_HOSTS,
      }
    : {
        // Обёртка: приложение открывается сразу с сайта Ani-Heart.
        url: SITE,
        cleartext: false,
        allowNavigation: ALLOWED_HOSTS,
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
