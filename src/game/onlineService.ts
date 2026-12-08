import { resolveApiBaseUrl } from './network';
import {
  enqueueSyncTask,
  listSyncQueueTasks,
  removeSyncTask,
} from './offlineDb';
import { LeaderboardSubmitPayload } from './leaderboardValidation';
import { MapId, OnlineLeaderboardEntry, SaveData, SyncQueueTask } from './types';

async function postJson<T>(
  url: string,
  body: unknown,
  timeoutMs = 3500
): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitRaceResultOfflineAware(params: {
  payload: LeaderboardSubmitPayload;
  onlineReady: boolean;
  customServerUrl: string;
}): Promise<{ syncedNow: boolean; queued: boolean }> {
  const { payload, onlineReady, customServerUrl } = params;
  const base = resolveApiBaseUrl(customServerUrl);

  if (onlineReady && base !== null) {
    const res = await postJson<{ ok?: boolean }>(
      `${base}/api/leaderboard/submit`,
      payload
    );
    if (res?.ok) {
      return { syncedNow: true, queued: false };
    }
  }

  const task: SyncQueueTask = {
    id: `lb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'leaderboard_submit',
    createdAt: new Date().toISOString(),
    retries: 0,
    payload: payload as unknown as Record<string, unknown>,
  };
  await enqueueSyncTask(task);
  return { syncedNow: false, queued: true };
}

export async function syncCloudProfileOfflineAware(params: {
  save: SaveData;
  onlineReady: boolean;
  customServerUrl: string;
}): Promise<{ syncedNow: boolean; queued: boolean }> {
  const { save, onlineReady, customServerUrl } = params;
  const base = resolveApiBaseUrl(customServerUrl);

  if (onlineReady && base !== null) {
    const res = await postJson<{ ok?: boolean }>(
      `${base}/api/profile/sync`,
      { save }
    );
    if (res?.ok) {
      return { syncedNow: true, queued: false };
    }
  }

  const task: SyncQueueTask = {
    id: `profile_${save.playerId}`,
    type: 'profile_sync',
    createdAt: new Date().toISOString(),
    retries: 0,
    payload: { save },
  };
  await enqueueSyncTask(task);
  return { syncedNow: false, queued: true };
}

export async function flushOfflineSyncQueue(params: {
  onlineReady: boolean;
  customServerUrl: string;
}): Promise<{ flushed: number; remaining: number; failed: boolean }> {
  const { onlineReady, customServerUrl } = params;
  const base = resolveApiBaseUrl(customServerUrl);
  const tasks = await listSyncQueueTasks();
  if (!onlineReady || base === null || tasks.length === 0) {
    return { flushed: 0, remaining: tasks.length, failed: false };
  }

  let flushed = 0;
  let failed = false;

  for (const task of tasks) {
    const endpoint =
      task.type === 'leaderboard_submit'
        ? `${base}/api/leaderboard/submit`
        : `${base}/api/profile/sync`;
    const res = await postJson<{ ok?: boolean }>(endpoint, task.payload);
    if (res?.ok) {
      await removeSyncTask(task.id);
      flushed += 1;
    } else {
      failed = true;
      break;
    }
  }

  const remainingList = await listSyncQueueTasks();
  return { flushed, remaining: remainingList.length, failed };
}

export async function fetchOnlineLeaderboard(params: {
  mapId: MapId | 'all';
  scope: 'all' | 'weekly';
  customServerUrl: string;
}): Promise<{
  ok: boolean;
  entries: OnlineLeaderboardEntry[];
  weekKey?: string;
  error?: string;
}> {
  const base = resolveApiBaseUrl(params.customServerUrl);
  if (base === null) {
    return {
      ok: false,
      entries: [],
      error: 'Offline Mode — Connect to an online race server to view global rankings.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const url = `${base}/api/leaderboard?mapId=${encodeURIComponent(
      params.mapId
    )}&scope=${encodeURIComponent(params.scope)}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) {
      return {
        ok: false,
        entries: [],
        error: 'Race server unavailable — showing offline status.',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      entries?: OnlineLeaderboardEntry[];
      weekKey?: string;
    };
    return {
      ok: Boolean(data.ok),
      entries: Array.isArray(data.entries) ? data.entries : [],
      weekKey: data.weekKey,
    };
  } catch {
    return {
      ok: false,
      entries: [],
      error: 'No internet connection — automatic Offline Mode active.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function pullCloudProfile(params: {
  playerId: string;
  customServerUrl: string;
}): Promise<{ ok: boolean; save?: SaveData; updatedAt?: string; error?: string }> {
  const base = resolveApiBaseUrl(params.customServerUrl);
  if (base === null) {
    return { ok: false, error: 'Offline Mode active' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `${base}/api/profile/${encodeURIComponent(params.playerId)}`,
      { cache: 'no-store', signal: controller.signal }
    );
    if (!res.ok) {
      return {
        ok: false,
        error: res.status === 404 ? 'No cloud backup found for this rider ID yet' : 'Server unreachable',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      save?: SaveData;
      updatedAt?: string;
    };
    return { ok: Boolean(data.ok), save: data.save, updatedAt: data.updatedAt };
  } catch {
    return { ok: false, error: 'Connection lost during cloud restore' };
  } finally {
    window.clearTimeout(timer);
  }
}
