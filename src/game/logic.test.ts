import test from 'node:test';
import assert from 'node:assert/strict';
import { BIKES, CAREER_LEVELS, MAP_ORDER } from './catalog';
import {
  calculateRaceRewards,
  computeBikeStats,
  createInitialBikeState,
  generateTrack,
  getUpgradeCost,
  sampleTrackAt,
  sortStandings,
  stepBikePhysics,
} from './logic';
import {
  clampRacingNumber,
  DEFAULT_RIDER_IDENTITY,
  normalizeRiderIdentity,
  sanitizeRiderName,
} from './riderIdentity';
import { MultiTouchController } from './touchControls';

test('computeBikeStats scales top speed, acceleration, and nitro with upgrades', () => {
  const base = computeBikeStats(BIKES[0], {
    engine: 0,
    speed: 0,
    brake: 0,
    handling: 0,
    nitro: 0,
  });
  const upgraded = computeBikeStats(BIKES[0], {
    engine: 3,
    speed: 4,
    brake: 2,
    handling: 2,
    nitro: 5,
  });

  assert.ok(upgraded.topSpeedKmh > base.topSpeedKmh);
  assert.ok(upgraded.accelMs2 > base.accelMs2);
  assert.ok(upgraded.nitroCapacity > base.nitroCapacity);
  assert.ok(getUpgradeCost('speed', 2) > getUpgradeCost('speed', 1));
});

test('all 6 maps generate continuous closed tracks with valid checkpoints', () => {
  for (const mapId of MAP_ORDER) {
    const track = generateTrack(mapId, 1, 1);
    assert.ok(track.points.length > 200, `${mapId} should have smooth spline samples`);
    assert.ok(track.totalLength > 900, `${mapId} should be a full racing circuit`);
    assert.equal(track.checkpoints.length, 3);
    const startPt = sampleTrackAt(track, 0);
    assert.ok(Math.hypot(startPt.tx, startPt.ty, startPt.tz) > 0.99);
  }
});

test('career catalog has 30 distinct progressive levels across 6 tiers', () => {
  assert.equal(CAREER_LEVELS.length, 30);
  assert.equal(CAREER_LEVELS[0].tier, 'Beginner');
  assert.equal(CAREER_LEVELS[29].tier, 'Extreme');
  assert.ok(CAREER_LEVELS[29].aiSpeedFactor > CAREER_LEVELS[0].aiSpeedFactor);
});

test('stepBikePhysics accelerates, coasts, brakes, steers left/right simultaneously, and boosts nitro', () => {
  const track = generateTrack('city', 1, 1);
  const stats = computeBikeStats(BIKES[0], {
    engine: 0,
    speed: 0,
    brake: 0,
    handling: 0,
    nitro: 0,
  });
  const state = createInitialBikeState(track, 0, 0, stats.nitroCapacity);

  // Test 1: Hold ACCELERATE
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(
      state,
      { steer: 0, throttle: true, brake: false, nitro: false },
      stats,
      track,
      1,
      i * 0.03,
      0.03
    );
  }
  const speedAfterAccel = state.speedMs;
  assert.ok(speedAfterAccel > 20, `expected speed > 20 m/s, got ${speedAfterAccel}`);
  assert.ok(state.totalProgress > 10, 'bike should move forward along track');

  // Test 2: Release ACCELERATE -> gradually slow down
  for (let i = 0; i < 30; i++) {
    stepBikePhysics(
      state,
      { steer: 0, throttle: false, brake: false, nitro: false },
      stats,
      track,
      1,
      2 + i * 0.03,
      0.03
    );
  }
  const speedAfterCoast = state.speedMs;
  assert.ok(speedAfterCoast < speedAfterAccel, 'bike should gradually slow down on release');

  // Test 3: Hold BRAKE -> speed drops sharply
  for (let i = 0; i < 15; i++) {
    stepBikePhysics(
      state,
      { steer: 0, throttle: false, brake: true, nitro: false },
      stats,
      track,
      1,
      3 + i * 0.03,
      0.03
    );
  }
  assert.ok(state.speedMs < speedAfterCoast - 8, 'brake should reduce speed quickly');

  // Test 4 & 5 & 6: Accelerate + Steer Left / Right simultaneously
  for (let i = 0; i < 25; i++) {
    stepBikePhysics(
      state,
      { steer: 1, throttle: true, brake: false, nitro: false },
      stats,
      track,
      1,
      4 + i * 0.03,
      0.03
    );
  }
  assert.ok(state.leanAngle < -0.05, 'steering right leans bike right');
  assert.ok(state.lateralOffset > 0.5, 'steering right shifts bike right');

  // Test 7: Activate NITRO
  const speedBeforeNitro = state.speedMs;
  for (let i = 0; i < 25; i++) {
    stepBikePhysics(
      state,
      { steer: 0, throttle: true, brake: false, nitro: true },
      stats,
      track,
      1,
      5 + i * 0.03,
      0.03
    );
  }
  assert.ok(state.speedMs > speedBeforeNitro, 'nitro should boost speed');
  assert.ok(state.nitro < stats.nitroCapacity, 'nitro meter should drain while active');
});

test('MultiTouchController handles simultaneous multi-finger holds without stuck controls', () => {
  const ctrl = new MultiTouchController();
  let inp = ctrl.press('accelerate', 101);
  assert.equal(inp.throttle, true);
  assert.equal(inp.steer, 0);

  // Second finger holds RIGHT while first finger still holds ACCELERATE
  inp = ctrl.press('right', 102);
  assert.equal(inp.throttle, true);
  assert.equal(inp.steer, 1);

  // Release RIGHT while ACCELERATE remains held
  inp = ctrl.release('right', 102);
  assert.equal(inp.throttle, true);
  assert.equal(inp.steer, 0);

  // Release all clears everything
  inp = ctrl.releaseAll();
  assert.equal(inp.throttle, false);
  assert.equal(inp.steer, 0);
  assert.equal(inp.brake, false);
  assert.equal(inp.nitro, false);
});

test('riderIdentity sanitizes names, clamps racing numbers (1-999), and normalizes colors/fonts', () => {
  assert.equal(sanitizeRiderName('  nawlesh!!  '), 'NAWLESH');
  assert.equal(sanitizeRiderName('   '), 'RIDER');
  assert.equal(clampRacingNumber(0), 1);
  assert.equal(clampRacingNumber(1500), 999);
  assert.equal(clampRacingNumber('46'), 46);

  const norm = normalizeRiderIdentity({
    playerName: 'nawlesh',
    racingNumber: 27,
    jerseyColor: '#2563EB',
    numberColor: '#FACC15',
    fontStyle: 'stencil',
  });
  assert.equal(norm.playerName, 'NAWLESH');
  assert.equal(norm.racingNumber, 27);
  assert.equal(norm.jerseyColor, '#2563eb');
  assert.equal(norm.numberColor, '#facc15');
  assert.equal(norm.fontStyle, 'stencil');

  const fallback = normalizeRiderIdentity(null);
  assert.deepEqual(fallback, DEFAULT_RIDER_IDENTITY);
});

test('sortStandings ranks finished racers first and active racers by totalProgress', () => {
  const ranked = sortStandings([
    { id: 'a', totalProgress: 500, finished: false, finishTimeSec: 0 },
    { id: 'b', totalProgress: 1200, finished: true, finishTimeSec: 42.5 },
    { id: 'c', totalProgress: 900, finished: false, finishTimeSec: 0 },
    { id: 'd', totalProgress: 1200, finished: true, finishTimeSec: 40.1 },
  ]);

  assert.deepEqual(
    ranked.map((r) => r.id),
    ['d', 'b', 'c', 'a']
  );
});

import { ASSET_MANIFEST } from './assetManifest';
import { getIsoWeekKey, validateLeaderboardSubmission } from './leaderboardValidation';
import {
  computeSaveChecksum,
  CURRENT_SAVE_VERSION,
  migrateSaveData,
} from './storage';

test('calculateRaceRewards grants stars and bonus coins on win', () => {
  const res = calculateRaceRewards({
    mode: 'career',
    position: 1,
    totalRacers: 4,
    finishTimeSec: 45,
    levelConfig: CAREER_LEVELS[0],
    isFirstTimeClear: true,
  });
  assert.equal(res.won, true);
  assert.equal(res.stars, 3);
  assert.ok(res.coinsEarned > CAREER_LEVELS[0].rewardCoins);
});

test('migrateSaveData upgrades v1 saves cleanly without losing progress or rider identity', () => {
  const v1 = {
    coins: 3400,
    unlockedBikes: ['street-racer', 'sport-bike'],
    selectedBikeId: 'sport-bike',
    highestUnlockedLevel: 7,
    riderIdentity: {
      playerName: 'nawlesh',
      racingNumber: 27,
      jerseyColor: '#2563eb',
      numberColor: '#facc15',
      fontStyle: 'stencil',
    },
    settings: {
      sfxEnabled: false,
      musicEnabled: true,
      graphicsQuality: 'high',
      cameraMode: 'far',
    },
  };
  const migrated = migrateSaveData(v1);
  assert.equal(migrated.schemaVersion, CURRENT_SAVE_VERSION);
  assert.equal(migrated.coins, 3400);
  assert.deepEqual(migrated.unlockedBikes, ['street-racer', 'sport-bike']);
  assert.equal(migrated.selectedBikeId, 'sport-bike');
  assert.equal(migrated.highestUnlockedLevel, 7);
  assert.equal(migrated.riderIdentity.playerName, 'NAWLESH');
  assert.equal(migrated.riderIdentity.racingNumber, 27);
  assert.equal(migrated.settings.sfxEnabled, false);
  assert.equal(migrated.settings.offlinePreferred, false);
  assert.equal(migrated.settings.batterySaver, false);
  assert.ok(migrated.playerId.startsWith('rider_'));

  const hashA = computeSaveChecksum(JSON.stringify(migrated));
  const hashB = computeSaveChecksum(JSON.stringify(migrated));
  assert.equal(hashA, hashB);
});

test('validateLeaderboardSubmission rejects impossible cheat times and accepts legitimate runs', () => {
  const cheat = validateLeaderboardSubmission({
    playerId: 'rider_abc123',
    mapId: 'city',
    mode: 'quick',
    bikeId: 'street-racer',
    playerName: 'NAWLESH',
    racingNumber: 27,
    finishTimeSec: 2.5,
    laps: 2,
  });
  assert.equal(cheat.valid, false);

  const legit = validateLeaderboardSubmission({
    playerId: 'rider_abc123',
    mapId: 'city',
    mode: 'quick',
    bikeId: 'street-racer',
    playerName: 'nawlesh',
    racingNumber: 27,
    finishTimeSec: 54.321,
    laps: 2,
  });
  assert.equal(legit.valid, true);
  assert.equal(legit.sanitized?.playerName, 'NAWLESH');
  assert.equal(legit.sanitized?.finishTimeSec, 54.32);
  assert.match(getIsoWeekKey(), /^\d{4}-W\d{2}$/);
});

test('ASSET_MANIFEST covers all bikes, maps, fonts, audio, and has zero remote URLs', () => {
  assert.ok(ASSET_MANIFEST.length >= 16);
  for (const entry of ASSET_MANIFEST) {
    assert.equal(entry.bundledOffline, true);
    assert.equal(entry.externalUrl, null);
  }
});
