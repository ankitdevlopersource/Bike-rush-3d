import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Check,
  Coins,
  Flag,
  Gift,
  Globe,
  Lock,
  MapPin,
  Play,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  User,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { AssetValidationReport } from '../game/assetManager';
import { BIKES, CAREER_LEVELS, MAP_ORDER, MAPS } from '../game/catalog';
import { computeBikeStats, getUpgradeCost, MAX_UPGRADE_LEVEL } from '../game/logic';
import { canClaimDailyReward, getDailyRewardAmount } from '../game/storage';
import {
  CameraMode,
  DifficultyTier,
  GameMode,
  GraphicsQuality,
  LevelConfig,
  MapId,
  MenuScreen,
  NetworkStatusSnapshot,
  RaceOutcome,
  RiderIdentity,
  SaveData,
  UpgradeKey,
} from '../game/types';
import { GaragePreviewCanvas } from './GaragePreviewCanvas';
import { LeaderboardPanel } from './LeaderboardPanel';
import { RiderIdentityPanel } from './RiderIdentityPanel';
import { formatRaceTime } from './RacingHud';

interface TitleAndMenusProps {
  menuScreen: MenuScreen;
  save: SaveData;
  network: NetworkStatusSnapshot;
  assetReport: AssetValidationReport | null;
  selectedMap: MapId;
  selectedMode: GameMode;
  onNavigate: (screen: MenuScreen) => void;
  onStartQuickPlay: () => void;
  onStartCareerLevel: (level: LevelConfig) => void;
  onStartCustomRace: (mode: GameMode, mapId: MapId) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string) => void;
  onUpgradeBike: (bikeId: string, key: UpgradeKey) => void;
  onSaveRiderIdentity: (identity: RiderIdentity) => void;
  onClaimDailyReward: () => void;
  onUpdateSettings: (patch: Partial<SaveData['settings']>) => void;
  onResetProgress: () => void;
  onManualSync: () => Promise<void>;
  onBackupCloud: () => Promise<void>;
  onRestoreCloud: () => Promise<string | null>;
}

const TIERS: DifficultyTier[] = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Advanced',
  'Professional',
  'Extreme',
];

const UPGRADE_ITEMS: Array<{ key: UpgradeKey; label: string; desc: string }> = [
  { key: 'engine', label: 'Engine', desc: 'Acceleration & torque' },
  { key: 'speed', label: 'Top Speed', desc: 'Maximum velocity' },
  { key: 'brake', label: 'Braking', desc: 'Stopping power' },
  { key: 'handling', label: 'Handling', desc: 'Corner lean & grip' },
  { key: 'nitro', label: 'Nitro', desc: 'Tank capacity & recharge' },
];

export const TitleAndMenus: React.FC<TitleAndMenusProps> = ({
  menuScreen,
  save,
  network,
  assetReport,
  selectedMap,
  selectedMode,
  onNavigate,
  onStartQuickPlay,
  onStartCareerLevel,
  onStartCustomRace,
  onSelectBike,
  onBuyBike,
  onUpgradeBike,
  onSaveRiderIdentity,
  onClaimDailyReward,
  onUpdateSettings,
  onResetProgress,
  onManualSync,
  onBackupCloud,
  onRestoreCloud,
}) => {
  const [activeTier, setActiveTier] = useState<DifficultyTier>('Beginner');
  const [garageBikeId, setGarageBikeId] = useState<string>(save.selectedBikeId);
  const [customMode, setCustomMode] = useState<GameMode>(
    selectedMode === 'career' ? 'quick' : selectedMode
  );
  const [customMap, setCustomMap] = useState<MapId>(selectedMap);
  const [confirmReset, setConfirmReset] = useState(false);

  const dailyAvailable = canClaimDailyReward(save);
  const dailyAmount = getDailyRewardAmount(save.dailyStreak);

  // Main Title Screen over live 3D motorcycle & track showcase
  if (menuScreen === 'main') {
    const activeBike = BIKES.find((b) => b.id === save.selectedBikeId) ?? BIKES[0];
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-8">
        {/* Top Row: Coin balance + Player Profile Badge + Daily Reward + Settings */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/15 px-3.5 py-2" style={{ backgroundColor: 'rgba(11, 16, 27, 0.82)' }}>
              <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span className="font-mono-num text-sm font-bold text-amber-300">
                {save.coins.toLocaleString()} Coins
              </span>
            </div>

            {/* Player Profile Identity Summary */}
            <button
              type="button"
              data-testid="profile-identity-chip"
              onClick={() => onNavigate('identity')}
              className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-1.5 text-left transition-colors hover:bg-slate-800"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
            >
              <span
                className="flex h-6 min-w-[26px] items-center justify-center rounded px-1 font-mono-num text-xs font-extrabold"
                style={{
                  backgroundColor: save.riderIdentity.jerseyColor,
                  color: save.riderIdentity.numberColor,
                }}
              >
                #{save.riderIdentity.racingNumber}
              </span>
              <span className="font-display text-xs font-bold tracking-wide text-white">
                {save.riderIdentity.playerName}
              </span>
            </button>

            {/* Network / Offline Status Badge */}
            <button
              type="button"
              data-testid="network-status-chip"
              onClick={() => onNavigate('leaderboards')}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors hover:bg-slate-800 ${
                network.effectiveMode === 'online'
                  ? 'border-emerald-400/40 text-emerald-300'
                  : 'border-amber-400/40 text-amber-300'
              }`}
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              title={network.reason}
            >
              {network.effectiveMode === 'online' ? (
                <Globe className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>{network.effectiveMode === 'online' ? 'ONLINE' : 'OFFLINE'}</span>
              {network.pendingSyncCount > 0 && (
                <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 font-mono-num text-[10px] text-cyan-200">
                  {network.pendingSyncCount}
                </span>
              )}
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {dailyAvailable && (
              <button
                type="button"
                onClick={onClaimDailyReward}
                className="flex items-center gap-2 rounded-xl border border-amber-400/60 px-3.5 py-2 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/25"
                style={{ backgroundColor: 'rgba(120, 53, 15, 0.85)' }}
              >
                <Gift className="h-4 w-4 text-amber-300" />
                Claim +{dailyAmount} Daily
              </button>
            )}
            <button
              type="button"
              aria-label="Settings"
              onClick={() => onNavigate('settings')}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-slate-800"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.82)' }}
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Left Third Focal Lockup & Primary Actions */}
        <div className="pointer-events-auto max-w-md space-y-5">
          {/* Custom Inline SVG Emblem */}
          <div>
            <svg
              viewBox="0 0 380 86"
              className="w-64 sm:w-80 drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
              role="img"
              aria-label="Bike Rush 3D"
            >
              <polygon points="10,10 348,10 330,74 0,74" fill="rgba(11,16,27,0.88)" stroke="#f59e0b" strokeWidth="3" />
              <polygon points="292,16 340,16 324,68 276,68" fill="#ef4444" />
              <text
                x="28"
                y="54"
                fill="#f8fafc"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="36"
                letterSpacing="2"
              >
                BIKE RUSH
              </text>
              <text
                x="286"
                y="53"
                fill="#ffffff"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="30"
              >
                3D
              </text>
            </svg>
            <p className="mt-2 text-sm font-medium text-slate-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
              {save.riderIdentity.playerName} #{save.riderIdentity.racingNumber} · {activeBike.name} · {MAPS[selectedMap].name}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:max-w-sm">
            <button
              type="button"
              data-start="true"
              onClick={onStartQuickPlay}
              className="font-display flex items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-lg font-bold tracking-wide text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
            >
              <Play className="h-5 w-5 fill-slate-950" />
              RACE NOW
            </button>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <button
                type="button"
                onClick={() => onNavigate('career')}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 px-2 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              >
                <Trophy className="h-4 w-4 text-amber-400" />
                Career
              </button>
              <button
                type="button"
                onClick={() => onNavigate('modes')}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 px-2 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              >
                <MapPin className="h-4 w-4 text-cyan-400" />
                Tracks
              </button>
              <button
                type="button"
                onClick={() => {
                  setGarageBikeId(save.selectedBikeId);
                  onNavigate('garage');
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 px-2 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              >
                <Wrench className="h-4 w-4 text-emerald-400" />
                Garage
              </button>
              <button
                type="button"
                data-testid="btn-rider-identity"
                onClick={() => onNavigate('identity')}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 px-2 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              >
                <User className="h-4 w-4 text-rose-400" />
                Identity
              </button>
              <button
                type="button"
                data-testid="btn-leaderboards"
                onClick={() => onNavigate('leaderboards')}
                className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 px-2 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
              >
                <BarChart3 className="h-4 w-4 text-violet-400" />
                Rankings
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Safe Margin Control Hint */}
        <div className="text-xs font-medium text-slate-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          WASD / Arrows Steer & Throttle · Space Nitro · C Camera · P Pause · Touch Controls Ready
        </div>
      </div>
    );
  }

  // Shared Sub-Screen Overlay Frame
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col overflow-hidden p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(8, 12, 22, 0.94)' }}
    >
      {/* Top Header */}
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/10 pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('main')}
            className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white">
            {menuScreen === 'career' && 'Career Mode (30 Levels)'}
            {menuScreen === 'modes' && 'Game Modes & 6 Tracks'}
            {menuScreen === 'garage' && 'Motorcycle Garage'}
            {menuScreen === 'identity' && 'RIDER IDENTITY'}
            {menuScreen === 'leaderboards' && 'Leaderboards & Cloud Sync'}
            {menuScreen === 'settings' && 'Game Settings'}
          </h1>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5">
          <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span className="font-mono-num text-sm font-bold text-amber-300">
            {save.coins.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Career Screen (30 Levels across 6 Tiers) */}
      {menuScreen === 'career' && (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setActiveTier(tier)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  activeTier === tier
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {CAREER_LEVELS.filter((lv) => lv.tier === activeTier).map((lv) => {
              const unlocked = lv.level <= save.highestUnlockedLevel;
              const record = save.completedLevels[lv.level];
              return (
                <div
                  key={lv.level}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    unlocked
                      ? 'border-white/15 bg-slate-900/90'
                      : 'border-white/5 bg-slate-950/60 opacity-65'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-400">
                        Level {lv.level} · {MAPS[lv.mapId].name}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`h-4 w-4 ${
                              record && record.stars >= s
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <h2 className="font-display mt-1 text-lg font-bold text-white">
                      {lv.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {lv.laps} {lv.laps === 1 ? 'Lap' : 'Laps'} · Top {lv.targetPosition} ·{' '}
                      {lv.aiCount} Opponents · {lv.timeLimitSec}s Limit
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="font-mono-num text-xs font-bold text-amber-300">
                      +{lv.rewardCoins} Coins
                    </span>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onStartCareerLevel(lv)}
                      className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                        unlocked
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      {unlocked ? (
                        <>
                          <Play className="h-3.5 w-3.5 fill-slate-950" />
                          Race
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Locked
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modes & 6 Tracks Screen */}
      {menuScreen === 'modes' && (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Select Race Mode
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: 'quick', label: 'Quick Race', desc: 'Race 4 AI rivals' },
                  { id: 'timetrial', label: 'Time Trial', desc: 'Beat the clock' },
                  { id: 'championship', label: 'Championship', desc: '3-race points cup' },
                  { id: 'freeride', label: 'Free Ride', desc: 'Open track explore' },
                ] as Array<{ id: GameMode; label: string; desc: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCustomMode(m.id)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    customMode === m.id
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  <div className="font-display text-sm font-bold text-white">{m.label}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Select Racing Map
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MAP_ORDER.map((id) => {
                const map = MAPS[id];
                const best = save.bestTimesByMap[id];
                const isSelected = customMap === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCustomMap(id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/15'
                        : 'border-white/10 bg-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-bold text-white">
                          {map.name}
                        </span>
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: map.skyTopColor }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{map.subtitle}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>{map.hasTraffic ? 'Live Traffic' : map.hasIcyPatches ? 'Icy Sections' : 'Open Track'}</span>
                      <span className="font-mono-num text-cyan-300">
                        {best ? `Best ${formatRaceTime(best)}` : 'No record'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto flex justify-end pt-2">
            <button
              type="button"
              onClick={() => onStartCustomRace(customMode, customMap)}
              className="font-display flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-base font-bold text-slate-950 hover:bg-amber-400"
            >
              <Flag className="h-4 w-4" />
              Start {customMode === 'championship' ? 'Championship' : MAPS[customMap].name}
            </button>
          </div>
        </div>
      )}

      {/* Garage Screen (5 Bikes + 5 Upgrades + 3D Turntable) */}
      {menuScreen === 'garage' && (() => {
        const bike = BIKES.find((b) => b.id === garageBikeId) ?? BIKES[0];
        const unlocked = save.unlockedBikes.includes(bike.id);
        const equipped = save.selectedBikeId === bike.id;
        const upgrades = save.upgrades[bike.id] ?? {
          engine: 0,
          speed: 0,
          brake: 0,
          handling: 0,
          nitro: 0,
        };
        const stats = computeBikeStats(bike, upgrades);

        return (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto lg:grid-cols-12">
            {/* Left: 3D Preview + Bike List */}
            <div className="flex flex-col gap-3 lg:col-span-6">
              <div className="relative h-56 sm:h-64 overflow-hidden rounded-xl border border-white/10 bg-slate-900">
                <GaragePreviewCanvas bikeId={bike.id} riderIdentity={save.riderIdentity} />
                <div className="pointer-events-none absolute left-3 top-3">
                  <div className="font-display text-lg font-bold text-white">
                    {bike.name}
                  </div>
                  <div className="text-xs text-slate-400">{bike.tagline}</div>
                </div>
                <div
                  className="pointer-events-none absolute right-3 top-3 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-bold text-white"
                  style={{ backgroundColor: 'rgba(11, 16, 27, 0.85)' }}
                >
                  {save.riderIdentity.playerName} · #{save.riderIdentity.racingNumber}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {BIKES.map((b) => {
                  const isOwn = save.unlockedBikes.includes(b.id);
                  const isEq = save.selectedBikeId === b.id;
                  const isSel = garageBikeId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setGarageBikeId(b.id)}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        isSel
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-slate-900 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: b.primaryColor }}
                        />
                        {isEq ? (
                          <span className="text-[10px] font-bold text-emerald-400">
                            EQUIPPED
                          </span>
                        ) : !isOwn ? (
                          <span className="font-mono-num text-[10px] font-bold text-amber-300">
                            {b.price}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 truncate text-xs font-bold text-white">
                        {b.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-3">
                <div className="text-xs text-slate-300">
                  Top Speed:{' '}
                  <strong className="font-mono-num text-white">
                    {Math.round(stats.topSpeedKmh)} KM/H
                  </strong>{' '}
                  · Nitro:{' '}
                  <strong className="font-mono-num text-cyan-300">
                    {Math.round(stats.nitroCapacity)}
                  </strong>
                </div>
                {unlocked ? (
                  <button
                    type="button"
                    disabled={equipped}
                    onClick={() => onSelectBike(bike.id)}
                    className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
                      equipped
                        ? 'bg-emerald-600/30 text-emerald-300'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </>
                    ) : (
                      'Equip Bike'
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={save.coins < bike.price}
                    onClick={() => onBuyBike(bike.id)}
                    className={`rounded-lg px-4 py-2 text-xs font-bold ${
                      save.coins >= bike.price
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    Buy for {bike.price} Coins
                  </button>
                )}
              </div>
            </div>

            {/* Right: 5 Upgrade Categories */}
            <div className="flex flex-col gap-2.5 lg:col-span-6">
              {UPGRADE_ITEMS.map((item) => {
                const lv = upgrades[item.key] || 0;
                const maxed = lv >= MAX_UPGRADE_LEVEL;
                const cost = getUpgradeCost(item.key, lv);
                const canAfford = unlocked && !maxed && save.coins >= cost;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-white">
                          {item.label}
                        </span>
                        <span className="font-mono-num text-xs text-slate-400">
                          Lv {lv}/{MAX_UPGRADE_LEVEL}
                        </span>
                      </div>
                      <div className="mt-1.5 flex gap-1">
                        {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => (
                          <div
                            key={idx}
                            className={`h-2 flex-1 rounded-sm ${
                              idx < lv ? 'bg-cyan-400' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">{item.desc}</div>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onUpgradeBike(bike.id, item.key)}
                      className={`shrink-0 rounded-lg px-3.5 py-2 font-mono-num text-xs font-bold transition-colors ${
                        maxed
                          ? 'bg-emerald-600/20 text-emerald-300'
                          : canAfford
                          ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      {maxed ? 'MAX' : `${cost} C`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Rider Identity Customization Screen */}
      {menuScreen === 'identity' && (
        <RiderIdentityPanel
          bikeId={save.selectedBikeId}
          savedIdentity={save.riderIdentity}
          highestUnlockedLevel={save.highestUnlockedLevel}
          completedCount={Object.keys(save.completedLevels).length}
          onSaveIdentity={onSaveRiderIdentity}
        />
      )}

      {/* Leaderboards & Online/Offline Sync Screen */}
      {menuScreen === 'leaderboards' && (
        <LeaderboardPanel
          save={save}
          network={network}
          onManualSync={onManualSync}
          onBackupCloud={onBackupCloud}
          onRestoreCloud={onRestoreCloud}
          onToggleManualOffline={(offline) =>
            onUpdateSettings({ offlinePreferred: offline })
          }
        />
      )}

      {/* Settings Screen */}
      {menuScreen === 'settings' && (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 overflow-y-auto pr-1">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4">
            <div>
              <div className="font-semibold text-white">Sound Effects</div>
              <div className="text-xs text-slate-400">Engine, nitro, collisions, UI chimes</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ sfxEnabled: !save.settings.sfxEnabled })}
              className={`rounded-lg px-4 py-2 text-xs font-bold ${
                save.settings.sfxEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {save.settings.sfxEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4">
            <div>
              <div className="font-semibold text-white">Background Music</div>
              <div className="text-xs text-slate-400">Synthesized racing soundtrack</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ musicEnabled: !save.settings.musicEnabled })}
              className={`rounded-lg px-4 py-2 text-xs font-bold ${
                save.settings.musicEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {save.settings.musicEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
            <div className="mb-2 font-semibold text-white">Graphics Quality</div>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'high', 'low'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsQuality: q })}
                  className={`rounded-lg py-2 text-xs font-bold uppercase ${
                    save.settings.graphicsQuality === q
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
            <div className="mb-2 font-semibold text-white">Camera Distance</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'chase', label: 'Close Chase' },
                  { id: 'far', label: 'Wide Chase' },
                  { id: 'cockpit', label: 'Rider POV' },
                ] as Array<{ id: CameraMode; label: string }>
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdateSettings({ cameraMode: c.id })}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    save.settings.cameraMode === c.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4">
            <div>
              <div className="font-semibold text-white">Manual Offline Mode</div>
              <div className="text-xs text-slate-400">
                Force pure offline play even when internet is connected
              </div>
            </div>
            <button
              type="button"
              data-testid="btn-settings-offline"
              onClick={() =>
                onUpdateSettings({ offlinePreferred: !save.settings.offlinePreferred })
              }
              className={`rounded-lg px-4 py-2 text-xs font-bold ${
                save.settings.offlinePreferred
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {save.settings.offlinePreferred ? 'OFFLINE' : 'AUTO'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4">
            <div>
              <div className="font-semibold text-white">Battery Saver Mode</div>
              <div className="text-xs text-slate-400">
                Cap rendering at 30 FPS & native 1x resolution for longer mobile play
              </div>
            </div>
            <button
              type="button"
              data-testid="btn-settings-battery"
              onClick={() =>
                onUpdateSettings({ batterySaver: !save.settings.batterySaver })
              }
              className={`rounded-lg px-4 py-2 text-xs font-bold ${
                save.settings.batterySaver
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {save.settings.batterySaver ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
            <label
              htmlFor="online-server-url"
              className="block font-semibold text-white"
            >
              Optional Online Server URL
            </label>
            <div className="mt-0.5 text-xs text-slate-400">
              Leave blank on web or standalone offline APK; enter https:// server URL to sync rankings
            </div>
            <input
              id="online-server-url"
              type="url"
              value={save.settings.onlineServerUrl}
              onChange={(e) =>
                onUpdateSettings({ onlineServerUrl: e.target.value })
              }
              placeholder="https://your-race-server.example.com"
              className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {assetReport && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4">
              <div>
                <div className="font-semibold text-white">Bundled Offline Assets</div>
                <div className="text-xs text-slate-400">
                  Zero AI APIs · Save Schema v{save.schemaVersion} · ID {save.playerId}
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/20 px-3 py-1.5 font-mono-num text-xs font-bold text-emerald-300">
                {assetReport.verifiedAssets}/{assetReport.totalAssets} OK
              </span>
            </div>
          )}

          <div
            data-testid="publisher-info-card"
            className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-4"
          >
            <div>
              <div className="font-semibold text-white">Developer &amp; Publisher</div>
              <div className="text-xs text-slate-400">
                BIKE RUSH 3D · v2.0.0 · com.bikerush3d.game
              </div>
            </div>
            <span className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300">
              Ankit Yadav
            </span>
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-slate-900 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-rose-300">Reset Saved Progress</div>
                <div className="text-xs text-slate-400">
                  Clears coins, unlocked bikes, upgrades, and career records
                </div>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rounded-lg bg-rose-600/25 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-600/40"
                >
                  Reset
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      onResetProgress();
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onMainMenu: () => void;
  cameraMode: CameraMode;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onCycleCamera,
  onMainMenu,
  cameraMode,
}) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(7, 11, 20, 0.82)' }}
  >
    <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
      <h2 className="font-display text-center text-2xl font-bold text-white">
        RACE PAUSED
      </h2>
      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="font-display flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-base font-bold text-slate-950 hover:bg-amber-400"
        >
          <Play className="h-4 w-4 fill-slate-950" />
          Resume Race
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
        >
          <RotateCcw className="h-4 w-4" />
          Restart Track
        </button>
        <button
          type="button"
          onClick={onCycleCamera}
          className="rounded-xl border border-white/15 bg-slate-800 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
        >
          Camera: {cameraMode.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="rounded-xl border border-white/10 bg-slate-950 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-800"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

interface RaceResultsModalProps {
  outcome: RaceOutcome;
  riderIdentity: RiderIdentity;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  onNextChampionshipRace: () => void;
  onPlayAgain: () => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

export const RaceResultsModal: React.FC<RaceResultsModalProps> = ({
  outcome,
  riderIdentity,
  hasNextLevel,
  onNextLevel,
  onNextChampionshipRace,
  onPlayAgain,
  onOpenGarage,
  onMainMenu,
}) => {
  const isChampRunning =
    outcome.mode === 'championship' &&
    outcome.championshipRaceIndex !== undefined &&
    outcome.championshipTotalRaces !== undefined &&
    outcome.championshipRaceIndex + 1 < outcome.championshipTotalRaces;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 11, 20, 0.86)' }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {MAPS[outcome.mapId].name}
              {outcome.levelNumber ? ` · Level ${outcome.levelNumber}` : ''}
              {' · '}
              <span className="text-amber-300">
                {riderIdentity.playerName} #{riderIdentity.racingNumber}
              </span>
            </div>
            <h2
              data-testid="results-heading"
              className={`font-display text-2xl sm:text-3xl font-bold ${
                outcome.won ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {outcome.won ? 'RACE COMPLETE!' : 'TRY AGAIN'}
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`h-6 w-6 ${
                  outcome.stars >= s
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-slate-950 p-3 text-center">
            <div className="text-[11px] text-slate-400">Position</div>
            <div className="font-display font-mono-num text-xl font-bold text-white">
              #{outcome.position}/{outcome.totalRacers}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950 p-3 text-center">
            <div className="text-[11px] text-slate-400">Time</div>
            <div className="font-mono-num text-lg font-bold text-cyan-300">
              {formatRaceTime(outcome.finishTimeSec)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950 p-3 text-center">
            <div className="text-[11px] text-slate-400">Coins Earned</div>
            <div className="font-mono-num text-lg font-bold text-amber-300">
              +{outcome.coinsEarned}
            </div>
          </div>
        </div>

        {/* Standings */}
        <div className="mt-4 max-h-40 overflow-y-auto rounded-xl border border-white/10 bg-slate-950 p-2.5">
          {(outcome.championshipStandings ?? outcome.standings).map((row) => (
            <div
              key={row.id}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                row.isPlayer ? 'bg-amber-500/15 font-bold text-amber-300' : 'text-slate-300'
              }`}
            >
              <span>
                #{row.position} {row.name}
                {row.racingNumber !== undefined ? ` #${row.racingNumber}` : ''}
              </span>
              <span className="font-mono-num">
                {outcome.championshipStandings
                  ? `${row.points} PTS`
                  : formatRaceTime(row.finishTimeSec)}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onMainMenu}
            className="rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            Menu
          </button>
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-xs font-bold text-emerald-300 hover:bg-slate-700"
          >
            <Award className="h-4 w-4" />
            Garage
          </button>
          <button
            type="button"
            data-start={!isChampRunning && !hasNextLevel ? 'true' : undefined}
            onClick={onPlayAgain}
            className="rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
          >
            Race Again
          </button>
          {isChampRunning ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextChampionshipRace}
              className="font-display rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Next Cup Race
            </button>
          ) : hasNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="font-display rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Next Level
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
