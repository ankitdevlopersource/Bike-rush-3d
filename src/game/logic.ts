import { BIKES, MAPS } from './catalog';
import {
  BikeInput,
  BikePhysicsState,
  BikeSpec,
  EffectiveBikeStats,
  GameMode,
  LevelConfig,
  MapId,
  TrackData,
  TrackPoint,
  UpgradeKey,
  UpgradeLevels,
} from './types';

export const MAX_UPGRADE_LEVEL = 5;

export const UPGRADE_BASE_COSTS: Record<UpgradeKey, number> = {
  engine: 220,
  speed: 250,
  brake: 180,
  handling: 200,
  nitro: 230,
};

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const base = UPGRADE_BASE_COSTS[key];
  return Math.round(base * Math.pow(1.65, currentLevel));
}

export function computeBikeStats(
  bike: BikeSpec,
  upgrades: UpgradeLevels
): EffectiveBikeStats {
  const engineLv = Math.min(MAX_UPGRADE_LEVEL, Math.max(0, upgrades.engine || 0));
  const speedLv = Math.min(MAX_UPGRADE_LEVEL, Math.max(0, upgrades.speed || 0));
  const brakeLv = Math.min(MAX_UPGRADE_LEVEL, Math.max(0, upgrades.brake || 0));
  const handlingLv = Math.min(MAX_UPGRADE_LEVEL, Math.max(0, upgrades.handling || 0));
  const nitroLv = Math.min(MAX_UPGRADE_LEVEL, Math.max(0, upgrades.nitro || 0));

  const topSpeedKmh = bike.baseTopSpeedKmh + speedLv * 11 + engineLv * 4;
  const topSpeedMs = topSpeedKmh / 3.6;
  const accelMs2 = 16 + (bike.baseAccel / 100) * 18 + engineLv * 2.4;
  const brakeDecelMs2 = 28 + (bike.baseBraking / 100) * 26 + brakeLv * 3.5;
  const handlingRad = 1.45 + (bike.baseHandling / 100) * 1.15 + handlingLv * 0.14;
  const nitroCapacity = bike.baseNitroCapacity + nitroLv * 18;
  const nitroBonusKmh = 48 + nitroLv * 7 + engineLv * 2;
  const nitroRechargePerSec = 7.5 + nitroLv * 1.4;

  return {
    topSpeedKmh,
    topSpeedMs,
    accelMs2,
    brakeDecelMs2,
    handlingRad,
    nitroCapacity,
    nitroBonusKmh,
    nitroRechargePerSec,
  };
}

export function getBikeSpecById(bikeId: string): BikeSpec {
  return BIKES.find((b) => b.id === bikeId) ?? BIKES[0];
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function catmullRom(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const t2 = t * t;
  const t3 = t2 * t;
  const interp = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3);
  return {
    x: interp(p0.x, p1.x, p2.x, p3.x),
    y: interp(p0.y, p1.y, p2.y, p3.y),
    z: interp(p0.z, p1.z, p2.z, p3.z),
  };
}

function getControlPointsForMap(mapId: MapId, sharpness: number): Vec3[] {
  const s = sharpness;
  // All tracks start at (0, 0, 0) heading toward -Z so starting grid is clean and straight.
  switch (mapId) {
    case 'city':
      return [
        { x: 0, y: 0, z: 40 },
        { x: 0, y: 0, z: -120 },
        { x: 15 * s, y: 2.5, z: -270 },
        { x: 130 * s, y: 4, z: -360 },
        { x: 260 * s, y: 1.5, z: -280 },
        { x: 280 * s, y: 0, z: -120 },
        { x: 190 * s, y: 3.5, z: 30 },
        { x: 210 * s, y: 2, z: 180 },
        { x: 95 * s, y: 0, z: 245 },
        { x: 0, y: 0, z: 170 },
      ];
    case 'mountain':
      return [
        { x: 0, y: 0, z: 35 },
        { x: 0, y: 1.5, z: -110 },
        { x: -75 * s, y: 10, z: -220 },
        { x: 40 * s, y: 18, z: -340 },
        { x: 190 * s, y: 22, z: -310 },
        { x: 255 * s, y: 14, z: -170 },
        { x: 140 * s, y: 8, z: -60 },
        { x: 220 * s, y: 11, z: 95 },
        { x: 115 * s, y: 4, z: 215 },
        { x: 0, y: 0, z: 165 },
      ];
    case 'desert':
      return [
        { x: 0, y: 0, z: 45 },
        { x: 0, y: 0.5, z: -140 },
        { x: 55 * s, y: 3, z: -310 },
        { x: 210 * s, y: 6, z: -380 },
        { x: 320 * s, y: 2, z: -240 },
        { x: 245 * s, y: 5, z: -90 },
        { x: 290 * s, y: 3, z: 90 },
        { x: 165 * s, y: 1, z: 230 },
        { x: 35 * s, y: 0, z: 210 },
        { x: 0, y: 0, z: 145 },
      ];
    case 'forest':
      return [
        { x: 0, y: 0, z: 35 },
        { x: 0, y: 0, z: -100 },
        { x: -65 * s, y: 3.5, z: -210 },
        { x: 35 * s, y: 6, z: -315 },
        { x: 165 * s, y: 3, z: -275 },
        { x: 120 * s, y: 1.5, z: -145 },
        { x: 225 * s, y: 4, z: -35 },
        { x: 175 * s, y: 2, z: 125 },
        { x: 75 * s, y: 0.5, z: 210 },
        { x: 0, y: 0, z: 140 },
      ];
    case 'snow':
      return [
        { x: 0, y: 0, z: 40 },
        { x: 0, y: 2, z: -120 },
        { x: 70 * s, y: 11, z: -250 },
        { x: 195 * s, y: 17, z: -320 },
        { x: 280 * s, y: 12, z: -195 },
        { x: 170 * s, y: 7, z: -75 },
        { x: 235 * s, y: 9, z: 70 },
        { x: 145 * s, y: 4, z: 205 },
        { x: 35 * s, y: 1, z: 215 },
        { x: 0, y: 0, z: 150 },
      ];
    case 'circuit':
      return [
        { x: 0, y: 0, z: 50 },
        { x: 0, y: 0, z: -155 },
        { x: 65 * s, y: 1, z: -325 },
        { x: 215 * s, y: 2.5, z: -340 },
        { x: 300 * s, y: 1.5, z: -200 },
        { x: 205 * s, y: 0, z: -85 },
        { x: 285 * s, y: 1, z: 65 },
        { x: 210 * s, y: 0, z: 220 },
        { x: 70 * s, y: 0, z: 240 },
        { x: 0, y: 0, z: 170 },
      ];
  }
}

export function generateTrack(
  mapId: MapId,
  curveSharpness = 1,
  roadWidthScale = 1
): TrackData {
  const mapCfg = MAPS[mapId];
  const ctrl = getControlPointsForMap(mapId, curveSharpness);
  const n = ctrl.length;
  const subSamples = 36;
  const rawPoints: Vec3[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < subSamples; j++) {
      rawPoints.push(catmullRom(p0, p1, p2, p3, j / subSamples));
    }
  }

  const totalSamples = rawPoints.length;
  const points: TrackPoint[] = [];
  let accumS = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < totalSamples; i++) {
    const prev = rawPoints[(i - 1 + totalSamples) % totalSamples];
    const curr = rawPoints[i];
    const next = rawPoints[(i + 1) % totalSamples];

    if (i > 0) {
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dz = curr.z - prev.z;
      accumS += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    const txRaw = next.x - prev.x;
    const tyRaw = next.y - prev.y;
    const tzRaw = next.z - prev.z;
    const tLen = Math.hypot(txRaw, tyRaw, tzRaw) || 1;
    const tx = txRaw / tLen;
    const ty = tyRaw / tLen;
    const tz = tzRaw / tLen;

    // Horizontal right vector (t x up = (-tz, tx) normalized on XZ)
    const hLen = Math.hypot(tx, tz) || 1;
    const rx = -tz / hLen;
    const rz = tx / hLen;

    // Estimate local curvature from angle change
    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;
    const crossY = (v1x * v2z - v1z * v2x) / (l1 * l2);

    const progressFrac = i / totalSamples;
    const isIcy =
      mapCfg.hasIcyPatches &&
      ((progressFrac > 0.24 && progressFrac < 0.34) ||
        (progressFrac > 0.62 && progressFrac < 0.72));

    points.push({
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      rx,
      rz,
      s: accumS,
      curvature: crossY,
      isIcy,
    });

    if (curr.x < minX) minX = curr.x;
    if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z;
    if (curr.z > maxZ) maxZ = curr.z;
  }

  const last = rawPoints[totalSamples - 1];
  const first = rawPoints[0];
  const closingSeg = Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
  const totalLength = accumS + closingSeg;

  const checkpoints = [
    totalLength * 0.25,
    totalLength * 0.5,
    totalLength * 0.75,
  ];

  const roadWidth = Math.max(9.5, mapCfg.roadWidth * roadWidthScale);

  return {
    mapId,
    points,
    totalLength,
    roadWidth,
    checkpoints,
    minX,
    maxX,
    minZ,
    maxZ,
  };
}

export function wrapTrackS(s: number, totalLength: number): number {
  const mod = s % totalLength;
  return mod < 0 ? mod + totalLength : mod;
}

export function sampleTrackAt(track: TrackData, rawS: number): TrackPoint {
  const s = wrapTrackS(rawS, track.totalLength);
  const pts = track.points;
  const n = pts.length;

  // Binary search on monotonically increasing s
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= s) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const a = pts[lo];
  const b = pts[(lo + 1) % n];
  const segEndS = lo === n - 1 ? track.totalLength : b.s;
  const span = Math.max(0.0001, segEndS - a.s);
  const t = Math.min(1, Math.max(0, (s - a.s) / span));

  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  const ntx = tx / tLen;
  const nty = ty / tLen;
  const ntz = tz / tLen;
  const hLen = Math.hypot(ntx, ntz) || 1;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    tx: ntx,
    ty: nty,
    tz: ntz,
    rx: -ntz / hLen,
    rz: ntx / hLen,
    s,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
    isIcy: t < 0.5 ? a.isIcy : b.isIcy,
  };
}

export function createInitialBikeState(
  track: TrackData,
  startS: number,
  lateralOffset: number,
  nitroCapacity: number
): BikePhysicsState {
  const pt = sampleTrackAt(track, startS);
  return {
    x: pt.x + pt.rx * lateralOffset,
    y: pt.y,
    z: pt.z + pt.rz * lateralOffset,
    trackS: wrapTrackS(startS, track.totalLength),
    lateralOffset,
    headingOffset: 0,
    speedMs: 0,
    leanAngle: 0,
    nitro: nitroCapacity,
    isUsingNitro: false,
    crashTimer: 0,
    offRoad: false,
    onIce: false,
    lap: 1,
    lastCheckpointIdx: -1,
    finished: false,
    finishTimeSec: 0,
    totalProgress: startS > track.totalLength * 0.5 ? startS - track.totalLength : startS,
    wheelAngle: 0,
    cameraTrauma: 0,
  };
}

export function stepBikePhysics(
  state: BikePhysicsState,
  input: BikeInput,
  stats: EffectiveBikeStats,
  track: TrackData,
  totalLaps: number,
  elapsedRaceSec: number,
  dt: number
): void {
  const safeDt = Math.min(0.05, Math.max(0.0001, dt));
  state.cameraTrauma = Math.max(0, state.cameraTrauma - safeDt * 1.8);

  if (state.finished) {
    state.speedMs = Math.max(0, state.speedMs - 18 * safeDt);
    state.isUsingNitro = false;
    state.leanAngle *= Math.exp(-6 * safeDt);
    return;
  }

  // Crash recovery state
  if (state.crashTimer > 0) {
    state.crashTimer = Math.max(0, state.crashTimer - safeDt);
    state.isUsingNitro = false;
    state.speedMs = Math.max(12, state.speedMs * Math.exp(-3.5 * safeDt));
    state.headingOffset *= Math.exp(-8 * safeDt);
    state.leanAngle *= Math.exp(-8 * safeDt);
    // Gently pull back inside road
    const maxSafeLat = track.roadWidth * 0.42;
    state.lateralOffset +=
      (Math.max(-maxSafeLat, Math.min(maxSafeLat, state.lateralOffset)) -
        state.lateralOffset) *
      (1 - Math.exp(-5 * safeDt));
  }

  const trackPt = sampleTrackAt(track, state.trackS);
  const halfRoad = track.roadWidth * 0.5;
  const barrierLimit = halfRoad + 1.65;
  const absLat = Math.abs(state.lateralOffset);

  state.offRoad = absLat > halfRoad - 0.35;
  state.onIce = !state.offRoad && trackPt.isIcy;

  // Nitro consumption & recharge
  const canNitro = input.nitro && state.nitro > 1 && state.crashTimer <= 0;
  state.isUsingNitro = canNitro;
  if (canNitro) {
    state.nitro = Math.max(0, state.nitro - 26 * safeDt);
  } else {
    state.nitro = Math.min(
      stats.nitroCapacity,
      state.nitro + stats.nitroRechargePerSec * safeDt
    );
  }

  // Longitudinal speed integration
  const nitroBonusMs = state.isUsingNitro ? stats.nitroBonusKmh / 3.6 : 0;
  const offRoadPenalty = state.offRoad ? 0.68 : 1.0;
  const effectiveMaxMs = (stats.topSpeedMs + nitroBonusMs) * offRoadPenalty;

  if (state.crashTimer <= 0) {
    if (input.throttle || state.isUsingNitro) {
      const accelBoost = state.isUsingNitro ? 1.75 : 1.0;
      // Curve in accel so launch feels punchy
      const speedRatio = Math.min(1, state.speedMs / Math.max(1, effectiveMaxMs));
      const torqueScale = 0.55 + 0.65 * (1 - speedRatio * 0.7);
      state.speedMs += stats.accelMs2 * accelBoost * torqueScale * safeDt;
    } else {
      // Natural aerodynamic drag + rolling resistance
      state.speedMs -= (4.5 + state.speedMs * 0.08) * safeDt;
    }

    if (input.brake) {
      state.speedMs -= stats.brakeDecelMs2 * safeDt;
    }
  }

  if (state.offRoad) {
    state.speedMs -= state.speedMs * 0.48 * safeDt;
  }

  state.speedMs = Math.max(0, Math.min(effectiveMaxMs, state.speedMs));

  // Steering & lean
  const speedNorm = Math.min(1, state.speedMs / 24);
  const iceGrip = state.onIce ? 0.58 : 1.0;
  const steerDir = Math.max(-1, Math.min(1, input.steer));

  if (state.crashTimer <= 0) {
    const turnRate =
      steerDir *
      stats.handlingRad *
      (0.35 + 0.65 * speedNorm) *
      iceGrip *
      (state.speedMs > 1 ? 1 : 0);
    state.headingOffset += turnRate * safeDt;
    // Gentle self-centering on track so highway bends feel natural
    const autoCenter = state.onIce ? 0.35 : 0.95;
    state.headingOffset *= Math.exp(-autoCenter * safeDt);
    state.headingOffset = Math.max(-0.85, Math.min(0.85, state.headingOffset));
  }

  const targetLean = -steerDir * (0.48 * speedNorm);
  state.leanAngle += (targetLean - state.leanAngle) * (1 - Math.exp(-10 * safeDt));

  // Advance along track spline & lateral offset
  const prevS = state.trackS;
  const forwardSpeed = state.speedMs * Math.cos(state.headingOffset);
  const lateralVel =
    state.speedMs * Math.sin(state.headingOffset) -
    trackPt.curvature * state.speedMs * 0.42;

  const deltaS = Math.max(0, forwardSpeed * safeDt);
  state.trackS = wrapTrackS(state.trackS + deltaS, track.totalLength);
  state.lateralOffset += lateralVel * safeDt;

  // Barrier collision check
  if (Math.abs(state.lateralOffset) > barrierLimit) {
    const sign = state.lateralOffset >= 0 ? 1 : -1;
    state.lateralOffset = sign * (barrierLimit - 0.25);
    const steepImpact = Math.abs(state.headingOffset) > 0.38 && state.speedMs > 32;
    state.headingOffset = -sign * 0.12;
    if (steepImpact && state.crashTimer <= 0) {
      state.crashTimer = 0.6;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.85);
      state.speedMs *= 0.55;
    } else {
      state.speedMs *= 0.92;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.25);
    }
  }

  // Update world coordinates from new trackS & lateralOffset
  const updatedPt = sampleTrackAt(track, state.trackS);
  state.x = updatedPt.x + updatedPt.rx * state.lateralOffset;
  state.y = updatedPt.y;
  state.z = updatedPt.z + updatedPt.rz * state.lateralOffset;
  state.wheelAngle += (state.speedMs * safeDt) / 0.34;

  // Checkpoints & Lap completion
  state.totalProgress += deltaS;
  const cpCount = track.checkpoints.length;
  for (let i = 0; i < cpCount; i++) {
    const cpS = track.checkpoints[i];
    if (prevS < cpS && state.trackS >= cpS && state.lastCheckpointIdx === i - 1) {
      state.lastCheckpointIdx = i;
    }
  }

  // Wrapped finish line (crossed from end of track back to start)
  if (prevS > track.totalLength * 0.75 && state.trackS < track.totalLength * 0.25) {
    if (state.lastCheckpointIdx >= cpCount - 1) {
      if (state.lap >= totalLaps) {
        state.finished = true;
        state.finishTimeSec = elapsedRaceSec;
      } else {
        state.lap += 1;
        state.lastCheckpointIdx = -1;
      }
    }
  }
}

export function sortStandings<
  T extends { id: string; totalProgress: number; finished: boolean; finishTimeSec: number },
>(racers: T[]): T[] {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) {
      return a.finishTimeSec - b.finishTimeSec;
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

export function calculateRaceRewards(params: {
  mode: GameMode;
  position: number;
  totalRacers: number;
  finishTimeSec: number;
  levelConfig?: LevelConfig;
  isFirstTimeClear: boolean;
}): { won: boolean; stars: number; coinsEarned: number } {
  const { mode, position, finishTimeSec, levelConfig, isFirstTimeClear } = params;

  if (mode === 'freeride') {
    return { won: true, stars: 3, coinsEarned: 75 };
  }

  if (mode === 'timetrial') {
    const targetSec = levelConfig?.timeLimitSec ?? 85;
    const won = finishTimeSec <= targetSec;
    const stars = !won
      ? 0
      : finishTimeSec <= targetSec * 0.78
      ? 3
      : finishTimeSec <= targetSec * 0.9
      ? 2
      : 1;
    const coinsEarned = won ? 220 + stars * 80 : 65;
    return { won, stars, coinsEarned };
  }

  if (mode === 'career' && levelConfig) {
    const won =
      position <= levelConfig.targetPosition &&
      finishTimeSec <= levelConfig.timeLimitSec;
    const stars = !won
      ? 0
      : position === 1 && finishTimeSec <= levelConfig.timeLimitSec * 0.85
      ? 3
      : position <= 2
      ? 2
      : 1;
    const firstClearBonus = won && isFirstTimeClear ? Math.round(levelConfig.rewardCoins * 0.5) : 0;
    const winBonus = position === 1 ? 120 : position === 2 ? 60 : 0;
    const coinsEarned = won
      ? levelConfig.rewardCoins + winBonus + firstClearBonus
      : Math.max(50, Math.round(levelConfig.rewardCoins * 0.25));
    return { won, stars, coinsEarned };
  }

  // Quick race / Championship
  const won = position <= 3;
  const stars = position === 1 ? 3 : position === 2 ? 2 : position === 3 ? 1 : 0;
  const baseCoins = position === 1 ? 350 : position === 2 ? 220 : position === 3 ? 140 : 75;
  return { won, stars, coinsEarned: baseCoins };
}
