import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';

export interface AndroidLifecycleCallbacks {
  onBackButton: () => boolean; // true if handled internally, false to exit app
  onPauseLifecycle: () => void;
  onResumeLifecycle: () => void;
  onNetworkChange: () => void;
}

export function triggerHaptic(style: 'light' | 'heavy' = 'light'): void {
  if (!Capacitor.isNativePlatform()) return;
  Haptics.impact({
    style: style === 'heavy' ? ImpactStyle.Heavy : ImpactStyle.Light,
  }).catch(() => {});
}

export async function initAndroidRuntime(
  callbacks: AndroidLifecycleCallbacks
): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  if (Capacitor.isNativePlatform()) {
    // Enforce landscape full-screen racing experience on Android devices
    ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {});
    StatusBar.hide().catch(() => {});

    try {
      const backHandle = await CapacitorApp.addListener('backButton', () => {
        const handled = callbacks.onBackButton();
        if (!handled) {
          CapacitorApp.exitApp().catch(() => {});
        }
      });
      cleanups.push(() => {
        backHandle.remove().catch(() => {});
      });
    } catch {
      // Ignore if listener unavailable
    }

    try {
      const stateHandle = await CapacitorApp.addListener(
        'appStateChange',
        ({ isActive }) => {
          if (isActive) {
            StatusBar.hide().catch(() => {});
            callbacks.onResumeLifecycle();
          } else {
            callbacks.onPauseLifecycle();
          }
        }
      );
      cleanups.push(() => {
        stateHandle.remove().catch(() => {});
      });
    } catch {
      // Ignore
    }

    try {
      const netHandle = await Network.addListener('networkStatusChange', () => {
        callbacks.onNetworkChange();
      });
      cleanups.push(() => {
        netHandle.remove().catch(() => {});
      });
    } catch {
      // Ignore
    }
  }

  const onVisibility = () => {
    if (document.hidden) {
      callbacks.onPauseLifecycle();
    } else {
      callbacks.onResumeLifecycle();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}
