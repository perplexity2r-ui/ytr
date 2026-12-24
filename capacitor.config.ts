import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Конфиг нативной оболочки (Android / iOS).
 * Сборка APK:  npx cap add android && npm run cap:android
 * Сборка iOS:  npx cap add ios && npm run cap:ios
 */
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
  server: {
    androidScheme: 'https',
    /**
     * Домены, которые открываются в самом WebView приложения, а не в системном браузере.
     * Capacitor сравнивает хост целиком (маска без `*` поддомены не покрывает),
     * поэтому домен и его поддомены перечислены отдельно.
     * Так работают страницы ani-heart.com, их плеер и вход в аккаунт.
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
