import { BIKES, MAPS } from './catalog';
import { sanitizeRiderName, clampRacingNumber } from './riderIdentity';
import { GameMode, MapId } from './types';

export interface LeaderboardSubmitPayload {
  playerId: string;
  mapId: MapId;
  mode: GameMode;
  bikeId: string;
  playerName: string;
  racingNumber: number;
  finishTimeSec: number;
  laps: number;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  sanitized?: LeaderboardSubmitPayload;
}

const VALID_MODES: ReadonlySet<GameMode> = new Set([
  'career',
  'quick',
  'timetrial',
  'championship',
]);

/**
 * Pure server-authoritative physics bound checker so impossible/tampered
 * client leaderboard times (e.g. 0.5s lap) are rejected cleanly.
 */
export function validateLeaderboardSubmission(
  raw: unknown
): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid submission payload' };
  }
  const obj = raw as Record<string, unknown>;

  const playerId =
    typeof obj.playerId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(obj.playerId)
      ? obj.playerId
      : '';
  if (!playerId) {
    return { valid: false, error: 'Invalid player ID' };
  }

  const mapId = obj.mapId as MapId;
  const mapCfg = MAPS[mapId];
  if (!mapCfg) {
    return { valid: false, error: 'Unknown racing map' };
  }

  const mode = obj.mode as GameMode;
  if (!VALID_MODES.has(mode)) {
    return { valid: false, error: 'Mode is not eligible for ranked submission' };
  }

  const bikeId = typeof obj.bikeId === 'string' ? obj.bikeId : '';
  const bike = BIKES.find((b) => b.id === bikeId);
  if (!bike) {
    return { valid: false, error: 'Unknown motorcycle ID' };
  }

  const laps = Number(obj.laps);
  if (!Number.isInteger(laps) || laps < 1 || laps > 5) {
    return { valid: false, error: 'Invalid lap count' };
  }

  const finishTimeSec = Number(obj.finishTimeSec);
  if (!Number.isFinite(finishTimeSec) || finishTimeSec <= 0 || finishTimeSec > 3600) {
    return { valid: false, error: 'Finish time out of valid range' };
  }

  // Max theoretical speed even on fully upgraded hyperbike + continuous nitro (~465 km/h = 129 m/s).
  // Real tracks average lower due to corners; minimum physical bound prevents tampered scores.
  const maxPossibleMs = 128;
  const minPhysicalSec = (mapCfg.trackLength * laps) / maxPossibleMs;
  if (finishTimeSec < minPhysicalSec) {
    return {
      valid: false,
      error: `Time ${finishTimeSec.toFixed(2)}s violates track physics minimum (${minPhysicalSec.toFixed(1)}s)`,
    };
  }

  return {
    valid: true,
    sanitized: {
      playerId,
      mapId,
      mode,
      bikeId,
      playerName: sanitizeRiderName(String(obj.playerName ?? 'RIDER')),
      racingNumber: clampRacingNumber(
        typeof obj.racingNumber === 'number' || typeof obj.racingNumber === 'string'
          ? obj.racingNumber
          : 1
      ),
      finishTimeSec: Number(finishTimeSec.toFixed(2)),
      laps,
    },
  };
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
