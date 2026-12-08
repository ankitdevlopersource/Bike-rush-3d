export type MapId = 'city' | 'mountain' | 'desert' | 'forest' | 'snow' | 'circuit';

export type GameMode = 'career' | 'quick' | 'timetrial' | 'championship' | 'freeride';

export type CameraMode = 'chase' | 'far' | 'cockpit';

export type GraphicsQuality = 'auto' | 'high' | 'low';

export type UpgradeKey = 'engine' | 'speed' | 'brake' | 'handling' | 'nitro';

export type UpgradeLevels = Record<UpgradeKey, number>;

export type RiderFontStyle = 'racing' | 'stencil' | 'modern' | 'classic';

export interface RiderIdentity {
  playerName: string;
  racingNumber: number;
  jerseyColor: string;
  numberColor: string;
  fontStyle: RiderFontStyle;
}

export interface BikeSpec {
  id: string;
  name: string;
  tagline: string;
  price: number;
  primaryColor: string;
  accentColor: string;
  rimColor: string;
  /** Base stats (1-100 scale for UI, mapped to physics in computeBikeStats) */
  baseTopSpeedKmh: number;
  baseAccel: number;
  baseHandling: number;
  baseBraking: number;
  baseNitroCapacity: number;
  frameStyle: 'naked' | 'sport' | 'super' | 'gp' | 'hyper';
}

export interface EffectiveBikeStats {
  topSpeedKmh: number;
  topSpeedMs: number;
  accelMs2: number;
  brakeDecelMs2: number;
  handlingRad: number;
  nitroCapacity: number;
  nitroBonusKmh: number;
  nitroRechargePerSec: number;
}

export interface MapConfig {
  id: MapId;
  name: string;
  subtitle: string;
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  roadColor: string;
  curbColorA: string;
  curbColorB: string;
  sunColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  roadWidth: number;
  trackLength: number;
  hasTraffic: boolean;
  hasIcyPatches: boolean;
  hasDust: boolean;
  hasSnow: boolean;
  ambientBrightness: number;
}

export type DifficultyTier =
  | 'Beginner'
  | 'Easy'
  | 'Intermediate'
  | 'Advanced'
  | 'Professional'
  | 'Extreme';

export interface LevelConfig {
  level: number;
  tier: DifficultyTier;
  name: string;
  mapId: MapId;
  laps: number;
  aiCount: number;
  aiSpeedFactor: number;
  trafficCount: number;
  curveSharpness: number;
  roadWidthScale: number;
  timeLimitSec: number;
  rewardCoins: number;
  targetPosition: number;
}

export interface LocalLeaderboardEntry {
  id: string;
  mapId: MapId;
  mode: GameMode;
  bikeId: string;
  playerName: string;
  racingNumber: number;
  finishTimeSec: number;
  position: number;
  laps: number;
  recordedAt: string;
}

export interface OnlineLeaderboardEntry {
  id: string;
  playerId: string;
  mapId: MapId;
  mode: GameMode;
  bikeId: string;
  playerName: string;
  racingNumber: number;
  finishTimeSec: number;
  laps: number;
  weekKey: string;
  verifiedAt: string;
}

export type SyncTaskType = 'leaderboard_submit' | 'profile_sync';

export interface SyncQueueTask {
  id: string;
  type: SyncTaskType;
  createdAt: string;
  retries: number;
  payload: Record<string, unknown>;
}

export interface NetworkStatusSnapshot {
  deviceOnline: boolean;
  serverReachable: boolean;
  manualOffline: boolean;
  effectiveMode: 'online' | 'offline';
  reason: string;
  pendingSyncCount: number;
  isSyncing: boolean;
  lastSyncAt: string | null;
}

export interface SaveData {
  schemaVersion: number;
  playerId: string;
  coins: number;
  unlockedBikes: string[];
  selectedBikeId: string;
  upgrades: Record<string, UpgradeLevels>;
  completedLevels: Record<number, { stars: number; bestTimeSec: number }>;
  highestUnlockedLevel: number;
  bestTimesByMap: Partial<Record<MapId, number>>;
  localLeaderboard: LocalLeaderboardEntry[];
  lastDailyRewardDate: string | null;
  dailyStreak: number;
  riderIdentity: RiderIdentity;
  settings: {
    sfxEnabled: boolean;
    musicEnabled: boolean;
    graphicsQuality: GraphicsQuality;
    cameraMode: CameraMode;
    offlinePreferred: boolean;
    batterySaver: boolean;
    onlineServerUrl: string;
  };
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  s: number;
  curvature: number;
  isIcy: boolean;
}

export interface TrackData {
  mapId: MapId;
  points: TrackPoint[];
  totalLength: number;
  roadWidth: number;
  checkpoints: number[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BikePhysicsState {
  x: number;
  y: number;
  z: number;
  trackS: number;
  lateralOffset: number;
  headingOffset: number; // angle relative to track tangent
  speedMs: number;
  leanAngle: number;
  nitro: number; // 0..nitroCapacity
  isUsingNitro: boolean;
  crashTimer: number; // > 0 when recovering from crash
  offRoad: boolean;
  onIce: boolean;
  lap: number; // 1-based
  lastCheckpointIdx: number;
  finished: boolean;
  finishTimeSec: number;
  totalProgress: number;
  wheelAngle: number;
  cameraTrauma: number;
}

export interface BikeInput {
  steer: number; // -1 (left) to +1 (right)
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface RaceResultStanding {
  id: string;
  name: string;
  isPlayer: boolean;
  racingNumber?: number;
  position: number;
  finishTimeSec: number;
  points: number;
}

export interface RaceOutcome {
  mode: GameMode;
  mapId: MapId;
  levelNumber?: number;
  position: number;
  totalRacers: number;
  finishTimeSec: number;
  timeLimitSec?: number;
  won: boolean;
  stars: number;
  coinsEarned: number;
  isNewBest: boolean;
  standings: RaceResultStanding[];
  championshipRaceIndex?: number;
  championshipTotalRaces?: number;
  championshipStandings?: RaceResultStanding[];
}

export interface HudSnapshot {
  speedKmh: number;
  nitroRatio: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeSec: number;
  timeLimitSec: number | null;
  checkpointIndex: number;
  totalCheckpoints: number;
  countdownText: string | null;
  bannerText: string | null;
  offRoad: boolean;
  onIce: boolean;
  crashed: boolean;
  playerDot: { x: number; z: number };
  aiDots: Array<{ x: number; z: number; color: string }>;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type MenuScreen =
  | 'main'
  | 'career'
  | 'modes'
  | 'garage'
  | 'identity'
  | 'leaderboards'
  | 'settings';
