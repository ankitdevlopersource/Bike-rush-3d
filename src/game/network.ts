import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { listSyncQueueTasks } from './offlineDb';
import { NetworkStatusSnapshot } from './types';

export function resolveApiBaseUrl(customServerUrl: string): string | null {
  const trimmed = (customServerUrl || '').trim().replace(/\/+$/, '');
  if (trimmed && /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const envUrl =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_ONLINE_SERVER_URL || '';
  if (envUrl.trim() && /^https?:\/\//i.test(envUrl.trim())) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (typeof window === 'undefined') return null;

  // Inside native Capacitor APK (`capacitor://` or `https://localhost` local asset host),
  // there is no local Express server unless an explicit online server URL is configured.
  if (Capacitor.isNativePlatform()) {
    return null;
  }

  if (
    window.location.protocol === 'http:' ||
    window.location.protocol === 'https:'
  ) {
    return '';
  }

  return null;
}

export async function probeServerHealth(
  customServerUrl: string,
  timeoutMs = 2200
): Promise<boolean> {
  const base = resolveApiBaseUrl(customServerUrl);
  if (base === null) return false;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function detectDeviceOnline(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    if (Capacitor.isNativePlatform()) {
      const status = await Network.getStatus();
      return Boolean(status.connected);
    }
  } catch {
    // Fallback to browser navigator.onLine
  }
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export async function evaluateNetworkStatus(params: {
  manualOffline: boolean;
  customServerUrl: string;
  isSyncing: boolean;
  lastSyncAt: string | null;
}): Promise<NetworkStatusSnapshot> {
  const { manualOffline, customServerUrl, isSyncing, lastSyncAt } = params;
  const tasks = await listSyncQueueTasks();
  const pendingSyncCount = tasks.length;

  const deviceOnline = await detectDeviceOnline();
  if (manualOffline) {
    return {
      deviceOnline,
      serverReachable: false,
      manualOffline: true,
      effectiveMode: 'offline',
      reason: 'Offline Mode Selected',
      pendingSyncCount,
      isSyncing,
      lastSyncAt,
    };
  }

  if (!deviceOnline) {
    return {
      deviceOnline: false,
      serverReachable: false,
      manualOffline: false,
      effectiveMode: 'offline',
      reason: 'No Internet Connection — Playing Offline',
      pendingSyncCount,
      isSyncing,
      lastSyncAt,
    };
  }

  const base = resolveApiBaseUrl(customServerUrl);
  if (base === null) {
    return {
      deviceOnline: true,
      serverReachable: false,
      manualOffline: false,
      effectiveMode: 'offline',
      reason: 'Standalone Offline APK (No Online Server Configured)',
      pendingSyncCount,
      isSyncing,
      lastSyncAt,
    };
  }

  const serverReachable = await probeServerHealth(customServerUrl);
  if (!serverReachable) {
    return {
      deviceOnline: true,
      serverReachable: false,
      manualOffline: false,
      effectiveMode: 'offline',
      reason: 'Race Server Unreachable — Offline Fallback Active',
      pendingSyncCount,
      isSyncing,
      lastSyncAt,
    };
  }

  return {
    deviceOnline: true,
    serverReachable: true,
    manualOffline: false,
    effectiveMode: 'online',
    reason: 'Connected to Race Server',
    pendingSyncCount,
    isSyncing,
    lastSyncAt,
  };
}
