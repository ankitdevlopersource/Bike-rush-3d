import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { initAndroidRuntime, triggerHaptic } from './game/androidRuntime';
import {
  assetManager,
  AssetProgressUpdate,
  AssetValidationReport,
} from './game/assetManager';
import { soundEngine } from './game/audio';
import { BIKES, CAREER_LEVELS } from './game/catalog';
import {
  generateTrack,
  getUpgradeCost,
  MAX_UPGRADE_LEVEL,
} from './game/logic';
import { evaluateNetworkStatus } from './game/network';
import {
  flushOfflineSyncQueue,
  pullCloudProfile,
  submitRaceResultOfflineAware,
  syncCloudProfileOfflineAware,
} from './game/onlineService';
import { normalizeRiderIdentity } from './game/riderIdentity';
import {
  canClaimDailyReward,
  clearAllSavedProgress,
  getDailyRewardAmount,
  getTodayKey,
  hydrateSaveFromIndexedDb,
  loadSaveData,
  migrateSaveData,
  persistSaveData,
  recordLocalLeaderboardEntry,
  updateBestTime,
} from './game/storage';
import {
  BikeInput,
  CameraMode,
  GameMode,
  GamePhase,
  HudSnapshot,
  LevelConfig,
  MapId,
  MenuScreen,
  NetworkStatusSnapshot,
  RaceOutcome,
  RiderIdentity,
  SaveData,
  UpgradeKey,
} from './game/types';
import { AssetBootScreen } from './components/AssetBootScreen';
import { ActiveRaceConfig, GameCanvas } from './components/GameCanvas';
import {
  PauseModal,
  RaceResultsModal,
  TitleAndMenus,
} from './components/Menus';
import { RacingHud } from './components/RacingHud';

const CHAMPIONSHIP_MAPS: MapId[] = ['city', 'mountain', 'circuit'];

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  nitroRatio: 1,
  position: 1,
  totalRacers: 5,
  lap: 1,
  totalLaps: 2,
  raceTimeSec: 0,
  timeLimitSec: null,
  checkpointIndex: 0,
  totalCheckpoints: 3,
  countdownText: '3',
  bannerText: null,
  offRoad: false,
  onIce: false,
  crashed: false,
  playerDot: { x: 0.5, z: 0.5 },
  aiDots: [],
};

const INITIAL_NETWORK: NetworkStatusSnapshot = {
  deviceOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  serverReachable: false,
  manualOffline: false,
  effectiveMode: 'offline',
  reason: 'Checking network status...',
  pendingSyncCount: 0,
  isSyncing: false,
  lastSyncAt: null,
};

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [assetsReady, setAssetsReady] = useState<boolean>(isAutostart);
  const [assetProgress, setAssetProgress] = useState<AssetProgressUpdate>({
    percent: isAutostart ? 100 : 5,
    stageLabel: 'Initializing local resources...',
    verified: 0,
    total: 1,
  });
  const [assetReport, setAssetReport] = useState<AssetValidationReport | null>(
    null
  );
  const [network, setNetwork] = useState<NetworkStatusSnapshot>(INITIAL_NETWORK);

  const [phase, setPhase] = useState<GamePhase>(isAutostart ? 'playing' : 'title');
  const [menuScreen, setMenuScreen] = useState<MenuScreen>('main');
  const [selectedMap, setSelectedMap] = useState<MapId>('city');
  const [selectedMode, setSelectedMode] = useState<GameMode>('quick');
  const [runId, setRunId] = useState<number>(1);
  const [activeLevel, setActiveLevel] = useState<LevelConfig | undefined>(undefined);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [outcome, setOutcome] = useState<RaceOutcome | null>(null);
  const [champRaceIdx, setChampRaceIdx] = useState<number>(0);
  const [champPoints, setChampPoints] = useState<Record<string, number>>({});

  const touchInputRef = useRef<BikeInput>({
    steer: 0,
    throttle: false,
    brake: false,
    nitro: false,
  });
  const saveRef = useRef(save);
  saveRef.current = save;
  const networkRef = useRef(network);
  networkRef.current = network;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const menuScreenRef = useRef(menuScreen);
  menuScreenRef.current = menuScreen;

  // 1. Validate local bundled asset manifest & hydrate IndexedDB backup on boot
  useEffect(() => {
    let active = true;
    const boot = async () => {
      const report = await assetManager.validateAndWarmAssets(
        (update) => {
          if (active) setAssetProgress(update);
        },
        isAutostart
      );
      if (!active) return;
      setAssetReport(report);
      if (report.ready || isAutostart) {
        setAssetsReady(true);
      }
      const restored = await hydrateSaveFromIndexedDb(saveRef.current);
      if (active && restored) {
        setSave(restored);
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [isAutostart]);

  // 2. Sync audio settings & persist versioned save to LocalStorage + IndexedDB
  useEffect(() => {
    persistSaveData(save);
    soundEngine.setSettings(save.settings.sfxEnabled, save.settings.musicEnabled);
  }, [save]);

  // 3. Sync game state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // 4. Automatic network detection & offline sync queue flush
  const refreshNetworkAndSync = useCallback(async () => {
    const curSave = saveRef.current;
    const status = await evaluateNetworkStatus({
      manualOffline: curSave.settings.offlinePreferred,
      customServerUrl: curSave.settings.onlineServerUrl,
      isSyncing: false,
      lastSyncAt: networkRef.current.lastSyncAt,
    });
    setNetwork(status);

    if (status.effectiveMode === 'online' && status.pendingSyncCount > 0) {
      setNetwork((prev) => ({ ...prev, isSyncing: true }));
      const flushRes = await flushOfflineSyncQueue({
        onlineReady: true,
        customServerUrl: curSave.settings.onlineServerUrl,
      });
      const updatedStatus = await evaluateNetworkStatus({
        manualOffline: saveRef.current.settings.offlinePreferred,
        customServerUrl: saveRef.current.settings.onlineServerUrl,
        isSyncing: false,
        lastSyncAt:
          flushRes.flushed > 0
            ? new Date().toISOString()
            : networkRef.current.lastSyncAt,
      });
      setNetwork(updatedStatus);
    }
  }, []);

  useEffect(() => {
    void refreshNetworkAndSync();
  }, [
    save.settings.offlinePreferred,
    save.settings.onlineServerUrl,
    refreshNetworkAndSync,
  ]);

  useEffect(() => {
    const onOnline = () => void refreshNetworkAndSync();
    const onOffline = () => void refreshNetworkAndSync();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const interval = window.setInterval(() => {
      void refreshNetworkAndSync();
    }, 15000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, [refreshNetworkAndSync]);

  // 5. Android Capacitor lifecycle: landscape, fullscreen, back button, pause/audio
  useEffect(() => {
    let cleanupFn: (() => void) | undefined;
    void initAndroidRuntime({
      onBackButton: () => {
        if (phaseRef.current === 'playing') {
          setPhase('paused');
          return true;
        }
        if (phaseRef.current === 'paused') {
          setPhase('playing');
          return true;
        }
        if (phaseRef.current === 'gameover') {
          setMenuScreen('main');
          setPhase('title');
          return true;
        }
        if (phaseRef.current === 'title' && menuScreenRef.current !== 'main') {
          setMenuScreen('main');
          return true;
        }
        return false;
      },
      onPauseLifecycle: () => {
        soundEngine.muteContinuous();
        soundEngine.setRaceActive(false);
        if (phaseRef.current === 'playing') {
          touchInputRef.current = {
            steer: 0,
            throttle: false,
            brake: false,
            nitro: false,
          };
          setPhase('paused');
        }
      },
      onResumeLifecycle: () => {
        soundEngine.setSettings(
          saveRef.current.settings.sfxEnabled,
          saveRef.current.settings.musicEnabled
        );
      },
      onNetworkChange: () => {
        void refreshNetworkAndSync();
      },
    }).then((fn) => {
      cleanupFn = fn;
    });
    return () => {
      cleanupFn?.();
    };
  }, [refreshNetworkAndSync]);

  const activeUpgrades = useMemo(
    () =>
      save.upgrades[save.selectedBikeId] ?? {
        engine: 0,
        speed: 0,
        brake: 0,
        handling: 0,
        nitro: 0,
      },
    [save.upgrades, save.selectedBikeId]
  );

  const raceConfig: ActiveRaceConfig = useMemo(
    () => ({
      runId,
      mode: selectedMode,
      mapId: selectedMap,
      bikeId: save.selectedBikeId,
      upgrades: activeUpgrades,
      riderIdentity: save.riderIdentity,
      levelConfig: activeLevel,
      skipCountdown: isAutostart && runId === 1,
      championshipRaceIndex:
        selectedMode === 'championship' ? champRaceIdx : undefined,
      championshipTotalRaces:
        selectedMode === 'championship' ? CHAMPIONSHIP_MAPS.length : undefined,
    }),
    [
      runId,
      selectedMode,
      selectedMap,
      save.selectedBikeId,
      save.riderIdentity,
      activeUpgrades,
      activeLevel,
      isAutostart,
      champRaceIdx,
    ]
  );

  const activeTrack = useMemo(
    () =>
      generateTrack(
        selectedMap,
        activeLevel?.curveSharpness ?? 1,
        activeLevel?.roadWidthScale ?? 1
      ),
    [selectedMap, activeLevel]
  );

  const launchRace = useCallback(
    (mode: GameMode, mapId: MapId, levelCfg?: LevelConfig, champIdx = 0) => {
      soundEngine.unlock();
      soundEngine.playClick();
      triggerHaptic('light');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      touchInputRef.current = {
        steer: 0,
        throttle: false,
        brake: false,
        nitro: false,
      };
      setSelectedMode(mode);
      setSelectedMap(mapId);
      setActiveLevel(levelCfg);
      setChampRaceIdx(champIdx);
      setOutcome(null);
      setRunId((id) => id + 1);
      setPhase('playing');
    },
    []
  );

  const handleStartQuickPlay = useCallback(() => {
    launchRace('quick', selectedMap, undefined, 0);
  }, [launchRace, selectedMap]);

  // Bind Enter / Space on main title screen to start race
  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if (!assetsReady) return;
      if (phase === 'title' && menuScreen === 'main') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartQuickPlay();
        }
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [assetsReady, phase, menuScreen, handleStartQuickPlay]);

  const handleStartCareerLevel = useCallback(
    (level: LevelConfig) => {
      launchRace('career', level.mapId, level, 0);
    },
    [launchRace]
  );

  const handleStartCustomRace = useCallback(
    (mode: GameMode, mapId: MapId) => {
      if (mode === 'championship') {
        setChampPoints({});
        launchRace('championship', CHAMPIONSHIP_MAPS[0], undefined, 0);
      } else {
        launchRace(mode, mapId, undefined, 0);
      }
    },
    [launchRace]
  );

  const handleRestartRace = useCallback(() => {
    soundEngine.playClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    touchInputRef.current = {
      steer: 0,
      throttle: false,
      brake: false,
      nitro: false,
    };
    setOutcome(null);
    setHud((prev) => ({ ...prev, speedKmh: 0, raceTimeSec: 0, lap: 1 }));
    setRunId((id) => id + 1);
    setPhase('playing');
  }, []);

  const handleTogglePause = useCallback(() => {
    touchInputRef.current = {
      steer: 0,
      throttle: false,
      brake: false,
      nitro: false,
    };
    setPhase((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const handleCycleCamera = useCallback(() => {
    const order: CameraMode[] = ['chase', 'far', 'cockpit'];
    setSave((prev) => {
      const idx = order.indexOf(prev.settings.cameraMode);
      const next = order[(idx + 1) % order.length];
      return {
        ...prev,
        settings: { ...prev.settings, cameraMode: next },
      };
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        sfxEnabled: !prev.settings.sfxEnabled,
      },
    }));
  }, []);

  const handleRaceFinish = useCallback(
    (rawOutcome: RaceOutcome) => {
      triggerHaptic('heavy');
      const curSave = saveRef.current;
      const curNet = networkRef.current;

      setSave((prev) => {
        let next = { ...prev };
        let finalOutcome = { ...rawOutcome };

        if (rawOutcome.mode === 'career' && rawOutcome.levelNumber) {
          const lv = rawOutcome.levelNumber;
          const prevRecord = prev.completedLevels[lv];
          const isFirstClear = !prevRecord && rawOutcome.won;
          if (isFirstClear) {
            const lvCfg = CAREER_LEVELS[lv - 1];
            finalOutcome.coinsEarned += Math.round(lvCfg.rewardCoins * 0.5);
          }
          if (rawOutcome.won) {
            next.completedLevels = {
              ...prev.completedLevels,
              [lv]: {
                stars: Math.max(prevRecord?.stars ?? 0, rawOutcome.stars),
                bestTimeSec: prevRecord
                  ? Math.min(prevRecord.bestTimeSec, rawOutcome.finishTimeSec)
                  : Number(rawOutcome.finishTimeSec.toFixed(2)),
              },
            };
            next.highestUnlockedLevel = Math.min(
              30,
              Math.max(prev.highestUnlockedLevel, lv + 1)
            );
          }
        }

        if (rawOutcome.mode !== 'freeride') {
          const { updated, isNewBest } = updateBestTime(
            next,
            rawOutcome.mapId,
            rawOutcome.finishTimeSec
          );
          next = updated;
          finalOutcome.isNewBest = isNewBest;

          next = recordLocalLeaderboardEntry(next, {
            mapId: rawOutcome.mapId,
            mode: rawOutcome.mode,
            bikeId: prev.selectedBikeId,
            playerName: prev.riderIdentity.playerName,
            racingNumber: prev.riderIdentity.racingNumber,
            finishTimeSec: rawOutcome.finishTimeSec,
            position: rawOutcome.position,
            laps: rawOutcome.levelNumber
              ? CAREER_LEVELS[rawOutcome.levelNumber - 1]?.laps ?? 2
              : rawOutcome.mode === 'timetrial'
              ? 1
              : 2,
          });
        }

        next.coins += finalOutcome.coinsEarned;

        if (rawOutcome.mode === 'championship') {
          const updatedPts = { ...champPoints };
          for (const row of rawOutcome.standings) {
            updatedPts[row.id] = (updatedPts[row.id] ?? 0) + row.points;
          }
          setChampPoints(updatedPts);
          const champTable = rawOutcome.standings
            .map((row) => ({
              ...row,
              points: updatedPts[row.id] ?? row.points,
            }))
            .sort((a, b) => b.points - a.points)
            .map((row, idx) => ({ ...row, position: idx + 1 }));
          finalOutcome.championshipStandings = champTable;
        }

        setOutcome(finalOutcome);
        return next;
      });

      // Submit online or queue offline for automatic sync later
      if (rawOutcome.mode !== 'freeride') {
        const laps = rawOutcome.levelNumber
          ? CAREER_LEVELS[rawOutcome.levelNumber - 1]?.laps ?? 2
          : rawOutcome.mode === 'timetrial'
          ? 1
          : 2;
        void submitRaceResultOfflineAware({
          payload: {
            playerId: curSave.playerId,
            mapId: rawOutcome.mapId,
            mode: rawOutcome.mode,
            bikeId: curSave.selectedBikeId,
            playerName: curSave.riderIdentity.playerName,
            racingNumber: curSave.riderIdentity.racingNumber,
            finishTimeSec: rawOutcome.finishTimeSec,
            laps,
          },
          onlineReady: curNet.effectiveMode === 'online',
          customServerUrl: curSave.settings.onlineServerUrl,
        }).then(() => {
          void refreshNetworkAndSync();
        });
      }

      setPhase('gameover');
    },
    [champPoints, refreshNetworkAndSync]
  );

  const handleSelectBike = (bikeId: string) => {
    soundEngine.playClick();
    setSave((prev) => ({ ...prev, selectedBikeId: bikeId }));
  };

  const handleBuyBike = (bikeId: string) => {
    const bike = BIKES.find((b) => b.id === bikeId);
    if (!bike) return;
    soundEngine.playClick();
    setSave((prev) => {
      if (prev.coins < bike.price || prev.unlockedBikes.includes(bikeId)) return prev;
      return {
        ...prev,
        coins: prev.coins - bike.price,
        unlockedBikes: [...prev.unlockedBikes, bikeId],
        selectedBikeId: bikeId,
      };
    });
  };

  const handleUpgradeBike = (bikeId: string, key: UpgradeKey) => {
    soundEngine.playClick();
    setSave((prev) => {
      const curUp = prev.upgrades[bikeId] ?? {
        engine: 0,
        speed: 0,
        brake: 0,
        handling: 0,
        nitro: 0,
      };
      const lv = curUp[key] || 0;
      if (lv >= MAX_UPGRADE_LEVEL) return prev;
      const cost = getUpgradeCost(key, lv);
      if (prev.coins < cost) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [bikeId]: {
            ...curUp,
            [key]: lv + 1,
          },
        },
      };
    });
  };

  const handleSaveRiderIdentity = (identity: RiderIdentity) => {
    soundEngine.playVictory();
    setSave((prev) => ({
      ...prev,
      riderIdentity: normalizeRiderIdentity(identity),
    }));
  };

  const handleClaimDailyReward = () => {
    soundEngine.playVictory();
    setSave((prev) => {
      if (!canClaimDailyReward(prev)) return prev;
      const amount = getDailyRewardAmount(prev.dailyStreak);
      return {
        ...prev,
        coins: prev.coins + amount,
        dailyStreak: prev.dailyStreak + 1,
        lastDailyRewardDate: getTodayKey(),
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<SaveData['settings']>) => {
    soundEngine.playClick();
    setSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleResetProgress = () => {
    soundEngine.playClick();
    void clearAllSavedProgress().then((fresh) => {
      setSave(fresh);
      setMenuScreen('main');
      void refreshNetworkAndSync();
    });
  };

  const handleManualSync = async () => {
    await refreshNetworkAndSync();
  };

  const handleBackupCloud = async () => {
    await syncCloudProfileOfflineAware({
      save: saveRef.current,
      onlineReady: networkRef.current.effectiveMode === 'online',
      customServerUrl: saveRef.current.settings.onlineServerUrl,
    });
    await refreshNetworkAndSync();
  };

  const handleRestoreCloud = async (): Promise<string | null> => {
    const res = await pullCloudProfile({
      playerId: saveRef.current.playerId,
      customServerUrl: saveRef.current.settings.onlineServerUrl,
    });
    if (!res.ok || !res.save) {
      await refreshNetworkAndSync();
      return res.error || 'Unable to restore cloud backup.';
    }
    const migrated = migrateSaveData(res.save);
    setSave(migrated);
    return `Restored profile from ${new Date(res.updatedAt || Date.now()).toLocaleDateString()}.`;
  };

  const hasNextCareerLevel =
    outcome?.mode === 'career' &&
    outcome.won &&
    outcome.levelNumber !== undefined &&
    outcome.levelNumber < CAREER_LEVELS.length;

  return (
    <main className="relative h-full w-full overflow-hidden bg-slate-950">
      <GameCanvas
        phase={phase}
        backgroundPause={phase === 'title' && menuScreen !== 'main'}
        raceConfig={raceConfig}
        cameraMode={save.settings.cameraMode}
        graphicsQuality={save.settings.graphicsQuality}
        batterySaver={save.settings.batterySaver}
        touchInputRef={touchInputRef}
        onHudUpdate={setHud}
        onRaceFinish={handleRaceFinish}
        onTogglePause={handleTogglePause}
        onRestartRace={handleRestartRace}
        onCycleCamera={handleCycleCamera}
        onToggleMute={handleToggleMute}
      />

      {!assetsReady && (
        <AssetBootScreen
          progress={assetProgress}
          report={assetReport}
          onContinueAnyway={() => setAssetsReady(true)}
        />
      )}

      {assetsReady && phase === 'title' && (
        <TitleAndMenus
          menuScreen={menuScreen}
          save={save}
          network={network}
          assetReport={assetReport}
          selectedMap={selectedMap}
          selectedMode={selectedMode}
          onNavigate={(screen) => {
            soundEngine.playClick();
            setMenuScreen(screen);
          }}
          onStartQuickPlay={handleStartQuickPlay}
          onStartCareerLevel={handleStartCareerLevel}
          onStartCustomRace={handleStartCustomRace}
          onSelectBike={handleSelectBike}
          onBuyBike={handleBuyBike}
          onUpgradeBike={handleUpgradeBike}
          onSaveRiderIdentity={handleSaveRiderIdentity}
          onClaimDailyReward={handleClaimDailyReward}
          onUpdateSettings={handleUpdateSettings}
          onResetProgress={handleResetProgress}
          onManualSync={handleManualSync}
          onBackupCloud={handleBackupCloud}
          onRestoreCloud={handleRestoreCloud}
        />
      )}

      {assetsReady && phase === 'playing' && (
        <RacingHud
          hud={hud}
          track={activeTrack}
          coins={save.coins}
          mode={selectedMode}
          sfxEnabled={save.settings.sfxEnabled}
          cameraMode={save.settings.cameraMode}
          effectiveMode={network.effectiveMode}
          touchInputRef={touchInputRef}
          onPause={handleTogglePause}
          onRestart={handleRestartRace}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
        />
      )}

      {assetsReady && phase === 'paused' && (
        <PauseModal
          cameraMode={save.settings.cameraMode}
          onResume={() => {
            soundEngine.playClick();
            setPhase('playing');
          }}
          onRestart={handleRestartRace}
          onCycleCamera={handleCycleCamera}
          onMainMenu={() => {
            soundEngine.playClick();
            setMenuScreen('main');
            setPhase('title');
          }}
        />
      )}

      {assetsReady && phase === 'gameover' && outcome && (
        <RaceResultsModal
          outcome={outcome}
          riderIdentity={save.riderIdentity}
          hasNextLevel={Boolean(hasNextCareerLevel)}
          onNextLevel={() => {
            if (outcome.levelNumber && outcome.levelNumber < CAREER_LEVELS.length) {
              handleStartCareerLevel(CAREER_LEVELS[outcome.levelNumber]);
            }
          }}
          onNextChampionshipRace={() => {
            const nextIdx = champRaceIdx + 1;
            if (nextIdx < CHAMPIONSHIP_MAPS.length) {
              launchRace('championship', CHAMPIONSHIP_MAPS[nextIdx], undefined, nextIdx);
            }
          }}
          onPlayAgain={handleRestartRace}
          onOpenGarage={() => {
            soundEngine.playClick();
            setMenuScreen('garage');
            setPhase('title');
          }}
          onMainMenu={() => {
            soundEngine.playClick();
            setMenuScreen('main');
            setPhase('title');
          }}
        />
      )}
    </main>
  );
}
