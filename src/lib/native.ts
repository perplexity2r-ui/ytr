/**
 * Мост к нативной оболочке Capacitor.
 * В браузере (PWA) работает обычное открытие в новой вкладке.
 */

type CapacitorWindow = Window & {
  Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
};

export function isNativeApp(): boolean {
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/** Открыть внешнюю ссылку: системный in-app браузер в APK, новая вкладка в вебе. */
export async function openExternal(url: string): Promise<void> {
  if (isNativeApp()) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url, presentationStyle: 'fullscreen' });
      return;
    } catch {
      /* падаем в обычный переход */
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Настройка системного статус-бара в нативной сборке. */
export async function applyNativeTheme(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#07060d' });
  } catch {
    /* не критично */
  }
}
