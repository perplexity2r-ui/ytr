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
