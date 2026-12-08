import { BIKES } from './catalog';
import {
  clearOfflineDbStores,
  readSaveFromIndexedDb,
  writeSaveToIndexedDb,
} from './offlineDb';
import { DEFAULT_RIDER_IDENTITY, normalizeRiderIdentity } from './riderIdentity';
import {
  LocalLeaderboardEntry,
  MapId,
  SaveData,
  UpgradeLevels,
} from './types';

export const STORAGE_KEY = 'bike_rush_3d_save_v1';
const CHECKSUM_KEY = 'bike_rush_3d_save_checksum_v2';
export const CURRENT_SAVE_VERSION = 2;
const MAX_LOCAL_LEADERBOARD_ENTRIES = 60;

export function generateOfflinePlayerId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-5);
  return `rider_${ts}${rand}`;
}

export function computeSaveChecksum(serialized: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createDefaultUpgrades(): Record<string, UpgradeLevels> {
  const result: Record<string, UpgradeLevels> = {};
  for (const bike of BIKES) {
    result[bike.id] = {
      engine: 0,
      speed: 0,
      brake: 0,
      handling: 0,
      nitro: 0,
    };
  }
  return result;
}

export function createDefaultSaveData(playerId?: string): SaveData {
  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    playerId: playerId || generateOfflinePlayerId(),
    coins: 500,
    unlockedBikes: ['street-racer'],
    selectedBikeId: 'street-racer',
    upgrades: createDefaultUpgrades(),
    completedLevels: {},
    highestUnlockedLevel: 1,
    bestTimesByMap: {},
    localLeaderboard: [],
    lastDailyRewardDate: null,
    dailyStreak: 0,
    riderIdentity: { ...DEFAULT_RIDER_IDENTITY },
    settings: {
      sfxEnabled: true,
      musicEnabled: true,
      graphicsQuality: 'auto',
      cameraMode: 'chase',
      offlinePreferred: false,
      batterySaver: false,
      onlineServerUrl: '',
    },
  };
}

/**
 * Safely migrates v1 or partial SaveData objects into v2 without dropping
 * coins, bikes, upgrades, career levels, best times, or Rider Identity.
 */
export function migrateSaveData(raw: unknown): SaveData {
  const defaults = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const parsed = raw as Partial<SaveData> & {
    settings?: Partial<SaveData['settings']>;
  };

  const validPlayerId =
    typeof parsed.playerId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(parsed.playerId)
      ? parsed.playerId
      : defaults.playerId;

  const unlockedBikes =
    Array.isArray(parsed.unlockedBikes) && parsed.unlockedBikes.length > 0
      ? parsed.unlockedBikes.filter((id) => BIKES.some((b) => b.id === id))
      : defaults.unlockedBikes;
  if (unlockedBikes.length === 0) unlockedBikes.push('street-racer');

  const selectedBikeId =
    typeof parsed.selectedBikeId === 'string' && unlockedBikes.includes(parsed.selectedBikeId)
      ? parsed.selectedBikeId
      : unlockedBikes[0];

  const mergedUpgrades = createDefaultUpgrades();
  if (parsed.upgrades && typeof parsed.upgrades === 'object') {
    for (const bike of BIKES) {
      const src = parsed.upgrades[bike.id];
      if (src && typeof src === 'object') {
        mergedUpgrades[bike.id] = {
          engine: Number.isFinite(src.engine) ? Math.max(0, Math.min(5, Math.round(src.engine))) : 0,
          speed: Number.isFinite(src.speed) ? Math.max(0, Math.min(5, Math.round(src.speed))) : 0,
          brake: Number.isFinite(src.brake) ? Math.max(0, Math.min(5, Math.round(src.brake))) : 0,
          handling: Number.isFinite(src.handling) ? Math.max(0, Math.min(5, Math.round(src.handling))) : 0,
          nitro: Number.isFinite(src.nitro) ? Math.max(0, Math.min(5, Math.round(src.nitro))) : 0,
        };
      }
    }
  }

  const coins =
    typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
      ? Math.round(parsed.coins)
      : defaults.coins;

  const highestUnlockedLevel =
    typeof parsed.highestUnlockedLevel === 'number' && Number.isFinite(parsed.highestUnlockedLevel)
      ? Math.max(1, Math.min(30, Math.round(parsed.highestUnlockedLevel)))
      : defaults.highestUnlockedLevel;

  const localLeaderboard: LocalLeaderboardEntry[] = Array.isArray(parsed.localLeaderboard)
    ? parsed.localLeaderboard
        .filter(
          (row) =>
            row &&
            typeof row.id === 'string' &&
            typeof row.finishTimeSec === 'number' &&
            Number.isFinite(row.finishTimeSec) &&
            row.finishTimeSec > 0
        )
        .slice(0, MAX_LOCAL_LEADERBOARD_ENTRIES)
    : [];

  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    playerId: validPlayerId,
    coins,
    unlockedBikes,
    selectedBikeId,
    upgrades: mergedUpgrades,
    completedLevels:
      parsed.completedLevels && typeof parsed.completedLevels === 'object'
        ? { ...parsed.completedLevels }
        : {},
    highestUnlockedLevel,
    bestTimesByMap:
      parsed.bestTimesByMap && typeof parsed.bestTimesByMap === 'object'
        ? { ...parsed.bestTimesByMap }
        : {},
    localLeaderboard,
    lastDailyRewardDate:
      typeof parsed.lastDailyRewardDate === 'string' ? parsed.lastDailyRewardDate : null,
    dailyStreak:
      typeof parsed.dailyStreak === 'number' && Number.isFinite(parsed.dailyStreak)
        ? Math.max(0, Math.round(parsed.dailyStreak))
        : 0,
    riderIdentity: normalizeRiderIdentity(parsed.riderIdentity),
    settings: {
      ...defaults.settings,
      ...(parsed.settings || {}),
      offlinePreferred: Boolean(parsed.settings?.offlinePreferred),
      batterySaver: Boolean(parsed.settings?.batterySaver),
      onlineServerUrl:
        typeof parsed.settings?.onlineServerUrl === 'string'
          ? parsed.settings.onlineServerUrl.trim()
          : '',
    },
  };
}

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined') return createDefaultSaveData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    const expectedChecksum = window.localStorage.getItem(CHECKSUM_KEY);
    if (expectedChecksum && computeSaveChecksum(raw) !== expectedChecksum) {
      // Corrupted checksum -> attempt safe JSON parse migration rather than silent wipe if valid JSON
      const parsedCorrupt = JSON.parse(raw);
      return migrateSaveData(parsedCorrupt);
    }
    const parsed = JSON.parse(raw);
    return migrateSaveData(parsed);
  } catch {
    return createDefaultSaveData();
  }
}

export async function hydrateSaveFromIndexedDb(current: SaveData): Promise<SaveData | null> {
  const idbRecord = await readSaveFromIndexedDb();
  if (!idbRecord) return null;
  const serialized = JSON.stringify(idbRecord.data);
  if (idbRecord.checksum && computeSaveChecksum(serialized) !== idbRecord.checksum) {
    return null;
  }
  const migrated = migrateSaveData(idbRecord.data);
  // Restore from IndexedDB if localStorage had empty progress while IndexedDB holds real progress
  const currentHasProgress =
    Object.keys(current.completedLevels).length > 0 ||
    current.localLeaderboard.length > 0 ||
    current.unlockedBikes.length > 1 ||
    current.coins !== 500;
  const idbHasProgress =
    Object.keys(migrated.completedLevels).length > 0 ||
    migrated.localLeaderboard.length > 0 ||
    migrated.unlockedBikes.length > 1 ||
    migrated.coins !== 500;

  if (!currentHasProgress && idbHasProgress) {
    persistSaveData(migrated);
    return migrated;
  }
  return null;
}

export function persistSaveData(data: SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = migrateSaveData(data);
    const serialized = JSON.stringify(normalized);
    const checksum = computeSaveChecksum(serialized);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    window.localStorage.setItem(CHECKSUM_KEY, checksum);
    void writeSaveToIndexedDb(normalized, checksum);
  } catch {
    // Ignore quota errors on restricted private browsers
  }
}

export async function clearAllSavedProgress(): Promise<SaveData> {
  const fresh = createDefaultSaveData();
  persistSaveData(fresh);
  await clearOfflineDbStores();
  return fresh;
}

export function recordLocalLeaderboardEntry(
  save: SaveData,
  entry: Omit<LocalLeaderboardEntry, 'id' | 'recordedAt'>
): SaveData {
  const fullEntry: LocalLeaderboardEntry = {
    ...entry,
    finishTimeSec: Number(entry.finishTimeSec.toFixed(2)),
    id: `loc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    recordedAt: new Date().toISOString(),
  };
  const nextList = [fullEntry, ...save.localLeaderboard]
    .sort((a, b) => a.finishTimeSec - b.finishTimeSec)
    .slice(0, MAX_LOCAL_LEADERBOARD_ENTRIES);
  return {
    ...save,
    localLeaderboard: nextList,
  };
}

export function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function canClaimDailyReward(save: SaveData): boolean {
  return save.lastDailyRewardDate !== getTodayKey();
}

export function getDailyRewardAmount(streak: number): number {
  return 250 + Math.min(6, streak) * 100;
}

export function updateBestTime(
  save: SaveData,
  mapId: MapId,
  timeSec: number
): { updated: SaveData; isNewBest: boolean } {
  const prev = save.bestTimesByMap[mapId];
  const isNewBest = prev === undefined || timeSec < prev;
  if (!isNewBest) return { updated: save, isNewBest: false };
  return {
    isNewBest: true,
    updated: {
      ...save,
      bestTimesByMap: {
        ...save.bestTimesByMap,
        [mapId]: Number(timeSec.toFixed(2)),
      },
    },
  };
}
