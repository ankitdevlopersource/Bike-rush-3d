import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  Gauge,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MultiTouchController, TouchControlKey } from '../game/touchControls';
import {
  BikeInput,
  CameraMode,
  GameMode,
  HudSnapshot,
  TrackData,
} from '../game/types';

interface RacingHudProps {
  hud: HudSnapshot;
  track: TrackData;
  coins: number;
  mode: GameMode;
  sfxEnabled: boolean;
  cameraMode: CameraMode;
  effectiveMode: 'online' | 'offline';
  touchInputRef: React.MutableRefObject<BikeInput>;
  onPause: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
}

export function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
    hundredths
  ).padStart(2, '0')}`;
}

export const RacingHud: React.FC<RacingHudProps> = ({
  hud,
  track,
  coins,
  mode,
  sfxEnabled,
  cameraMode,
  effectiveMode,
  touchInputRef,
  onPause,
  onRestart,
  onCycleCamera,
  onToggleMute,
}) => {
  const controllerRef = useRef<MultiTouchController>(new MultiTouchController());
  const [pressed, setPressed] = useState<Record<TouchControlKey, boolean>>({
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitro: false,
  });

  const syncInput = () => {
    const ctrl = controllerRef.current;
    const nextInput = ctrl.getInput();
    touchInputRef.current.steer = nextInput.steer;
    touchInputRef.current.throttle = nextInput.throttle;
    touchInputRef.current.brake = nextInput.brake;
    touchInputRef.current.nitro = nextInput.nitro;
    setPressed({
      left: ctrl.isPressed('left'),
      right: ctrl.isPressed('right'),
      accelerate: ctrl.isPressed('accelerate'),
      brake: ctrl.isPressed('brake'),
      nitro: ctrl.isPressed('nitro'),
    });
  };

  // Global cleanup so controls never stick if pointer leaves window or tab blurs
  useEffect(() => {
    const clearAll = () => {
      controllerRef.current.releaseAll();
      syncInput();
    };
    const onGlobalPointerUp = (e: PointerEvent) => {
      controllerRef.current.releasePointerEverywhere(e.pointerId);
      syncInput();
    };
    window.addEventListener('blur', clearAll);
    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('pointercancel', onGlobalPointerUp);
    return () => {
      clearAll();
      window.removeEventListener('blur', clearAll);
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('pointercancel', onGlobalPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bindTouchControl = (control: TouchControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events without active hardware pointer may ignore capture
      }
      controllerRef.current.press(control, e.pointerId);
      syncInput();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      controllerRef.current.release(control, e.pointerId);
      syncInput();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      controllerRef.current.release(control, e.pointerId);
      syncInput();
    },
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
      let captured = false;
      try {
        captured = Boolean(e.currentTarget.hasPointerCapture?.(e.pointerId));
      } catch {
        captured = false;
      }
      if (!captured) {
        controllerRef.current.release(control, e.pointerId);
        syncInput();
      }
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      controllerRef.current.release(control, e.pointerId);
      syncInput();
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
    },
  });

  const miniMapPath = useMemo(() => {
    const spanX = Math.max(1, track.maxX - track.minX);
    const spanZ = Math.max(1, track.maxZ - track.minZ);
    const pts = track.points;
    const step = Math.max(1, Math.floor(pts.length / 72));
    const coords: string[] = [];
    for (let i = 0; i < pts.length; i += step) {
      const nx = 10 + ((pts[i].x - track.minX) / spanX) * 80;
      const nz = 10 + ((pts[i].z - track.minZ) / spanZ) * 80;
      coords.push(`${nx.toFixed(1)},${nz.toFixed(1)}`);
    }
    return coords.join(' ');
  }, [track]);

  const speedArcPct = Math.min(1, hud.speedKmh / 360);
  const dashLength = 157;
  const dashOffset = dashLength * (1 - speedArcPct);

  const speedometerBlock = (
    <div
      className="flex flex-col items-center rounded-2xl border border-white/15 px-3.5 py-1.5 sm:px-4 sm:py-2"
      style={{ backgroundColor: 'rgba(11, 16, 27, 0.84)' }}
    >
      <div className="relative flex items-center justify-center">
        <svg viewBox="0 0 120 72" className="h-12 w-24 sm:h-14 sm:w-28" aria-hidden="true">
          <path
            d="M 12 62 A 48 48 0 0 1 108 62"
            fill="none"
            stroke="rgba(148, 163, 184, 0.22)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M 12 62 A 48 48 0 0 1 108 62"
            fill="none"
            stroke={hud.speedKmh > 260 ? '#ef4444' : '#22c55e'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={dashLength}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute bottom-0 text-center">
          <div
            data-testid="hud-speed"
            className="font-display font-mono-num text-xl sm:text-3xl font-bold leading-none text-white"
          >
            {Math.round(hud.speedKmh)}
          </div>
          <div className="text-[10px] font-bold tracking-widest text-slate-400">
            KM/H
          </div>
        </div>
      </div>

      {/* Nitro Meter */}
      <div className="mt-1 flex w-28 sm:w-32 items-center gap-1.5">
        <Flame className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
          <div
            data-testid="hud-nitro"
            className="h-full rounded-full bg-cyan-400 transition-[width] duration-75"
            style={{ width: `${Math.round(hud.nitroRatio * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Bar: Position/Lap/Timer left — Mini-map & Action Icons right */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left Telemetry Cluster */}
        <div
          className="flex flex-wrap items-center gap-2.5 sm:gap-3 rounded-xl border border-white/15 px-3 py-1.5 sm:px-3.5 sm:py-2"
          style={{ backgroundColor: 'rgba(11, 16, 27, 0.8)' }}
        >
          {mode !== 'freeride' && mode !== 'timetrial' && (
            <div className="pr-2 border-r border-white/15">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                POS
              </div>
              <div
                data-testid="hud-position"
                className="font-display font-mono-num text-lg sm:text-2xl font-bold leading-none text-amber-400"
              >
                {hud.position}
                <span className="text-xs text-slate-400">/{hud.totalRacers}</span>
              </div>
            </div>
          )}

          {mode !== 'freeride' && (
            <div className="pr-2 border-r border-white/15">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                LAP
              </div>
              <div
                data-testid="hud-lap"
                className="font-display font-mono-num text-lg sm:text-2xl font-bold leading-none text-white"
              >
                {hud.lap}
                <span className="text-xs text-slate-400">/{hud.totalLaps}</span>
              </div>
            </div>
          )}

          <div className="pr-2 border-r border-white/15">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {hud.timeLimitSec ? 'TIME / LIMIT' : 'TIME'}
            </div>
            <div
              data-testid="hud-timer"
              className="font-mono-num text-sm sm:text-lg font-bold leading-none text-white"
            >
              {formatRaceTime(hud.raceTimeSec)}
              {hud.timeLimitSec ? (
                <span className="ml-1 text-xs text-slate-400">
                  / {Math.round(hud.timeLimitSec)}s
                </span>
              ) : null}
            </div>
          </div>

          <div className="hidden sm:block pr-2 border-r border-white/15">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              CP
            </div>
            <div className="font-mono-num text-base font-bold leading-none text-cyan-300">
              {hud.checkpointIndex}/{hud.totalCheckpoints}
            </div>
          </div>

          <div className="flex items-center gap-1 pr-2 border-r border-white/15">
            <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
              {Math.round(coins)}
            </span>
          </div>

          <div
            data-testid="hud-network-pill"
            className={`font-mono-num text-[10px] font-extrabold uppercase tracking-wider ${
              effectiveMode === 'online' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {effectiveMode === 'online' ? 'ONLINE' : 'OFFLINE'}
          </div>
        </div>

        {/* Top-Right Mini-Map & Utility Buttons */}
        <div className="flex items-start gap-2">
          <div
            className="hidden sm:block rounded-xl border border-white/15 p-1.5"
            style={{ backgroundColor: 'rgba(11, 16, 27, 0.8)' }}
          >
            <svg viewBox="0 0 100 100" className="h-20 w-20" aria-label="Track mini-map">
              <polygon
                points={miniMapPath}
                fill="none"
                stroke="rgba(148, 163, 184, 0.55)"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              {hud.aiDots.map((dot, idx) => (
                <circle
                  key={idx}
                  cx={10 + dot.x * 80}
                  cy={10 + dot.z * 80}
                  r="3.2"
                  fill={dot.color}
                />
              ))}
              <circle
                cx={10 + hud.playerDot.x * 80}
                cy={10 + hud.playerDot.z * 80}
                r="4.5"
                fill="#22c55e"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Camera mode (${cameraMode})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-slate-800 active:scale-95"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.85)' }}
            >
              <Camera className="h-5 w-5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={sfxEnabled ? 'Mute sound' : 'Unmute sound'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-slate-800 active:scale-95"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.85)' }}
            >
              {sfxEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-rose-400" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart race"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-slate-800 active:scale-95"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.85)' }}
            >
              <RotateCcw className="h-5 w-5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause race"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-slate-800 active:scale-95"
              style={{ backgroundColor: 'rgba(11, 16, 27, 0.85)' }}
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Center Status / Countdown Banner */}
      <div className="flex flex-col items-center justify-center gap-2">
        {hud.countdownText && (
          <div
            data-testid="hud-countdown"
            className="font-display hud-text-stroke text-6xl sm:text-7xl font-bold italic tracking-wider text-amber-400"
          >
            {hud.countdownText}
          </div>
        )}
        {!hud.countdownText && hud.bannerText && (
          <div className="font-display hud-text-stroke text-2xl sm:text-3xl font-bold tracking-widest text-cyan-300">
            {hud.bannerText}
          </div>
        )}
        {hud.offRoad && (
          <div
            className="rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300"
            style={{ backgroundColor: 'rgba(120, 53, 15, 0.85)' }}
          >
            Off Track — Return to Road
          </div>
        )}
        {hud.onIce && (
          <div
            className="rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider text-cyan-200"
            style={{ backgroundColor: 'rgba(14, 116, 144, 0.85)' }}
          >
            Ice Section — Low Grip
          </div>
        )}
      </div>

      {/* Bottom Controls Container: Portrait stacks Speedometer above Controls; Landscape/Desktop places Speedometer in center */}
      <div className="flex flex-col items-center gap-2 sm:block">
        {/* Speedometer visible above controls on narrow portrait phones */}
        <div className="sm:hidden">{speedometerBlock}</div>

        <div className="flex w-full items-end justify-between gap-2 sm:gap-3">
          {/* Left Touch Steering Pads */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Steer Left"
              data-testid="btn-steer-left"
              {...bindTouchControl('left')}
              className={`touch-control flex h-16 w-12 sm:h-20 sm:w-20 flex-col items-center justify-center rounded-2xl border-2 text-white transition-transform ${
                pressed.left
                  ? 'scale-95 border-cyan-300 bg-cyan-500/40'
                  : 'border-white/25 bg-slate-950/80'
              }`}
            >
              <ChevronLeft className="h-7 w-7 sm:h-9 sm:w-9" />
              <span className="text-[10px] font-bold tracking-wider text-slate-300">
                LEFT
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Steer Right"
              data-testid="btn-steer-right"
              {...bindTouchControl('right')}
              className={`touch-control flex h-16 w-12 sm:h-20 sm:w-20 flex-col items-center justify-center rounded-2xl border-2 text-white transition-transform ${
                pressed.right
                  ? 'scale-95 border-cyan-300 bg-cyan-500/40'
                  : 'border-white/25 bg-slate-950/80'
              }`}
            >
              <ChevronRight className="h-7 w-7 sm:h-9 sm:w-9" />
              <span className="text-[10px] font-bold tracking-wider text-slate-300">
                RIGHT
              </span>
            </button>
          </div>

          {/* Center Speedometer & Nitro Gauge on Landscape / Desktop */}
          <div className="hidden sm:block">{speedometerBlock}</div>

          {/* Right Touch Pedals: BRAKE, NITRO, ACCELERATE */}
          <div className="pointer-events-auto flex items-end gap-1 sm:gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Brake"
              data-testid="btn-brake"
              {...bindTouchControl('brake')}
              className={`touch-control flex h-15 w-12 sm:h-18 sm:w-18 flex-col items-center justify-center rounded-2xl border-2 text-[10px] sm:text-xs font-bold transition-transform ${
                pressed.brake
                  ? 'scale-95 border-rose-300 bg-rose-600/60 text-white'
                  : 'border-rose-500/55 bg-rose-950/80 text-rose-100'
              }`}
            >
              BRAKE
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Nitro Boost"
              data-testid="btn-nitro"
              {...bindTouchControl('nitro')}
              className={`touch-control flex h-16 w-12 sm:h-19 sm:w-20 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 text-[10px] sm:text-xs font-bold transition-transform ${
                pressed.nitro
                  ? 'scale-95 border-cyan-200 bg-cyan-500/60 text-white'
                  : 'border-cyan-400/65 bg-cyan-950/85 text-cyan-100'
              }`}
            >
              <Flame className="h-4 w-4 sm:h-5 sm:w-5 text-cyan-300" />
              NITRO
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Accelerate"
              data-testid="btn-accelerate"
              {...bindTouchControl('accelerate')}
              className={`touch-control flex h-16 min-w-[92px] px-2.5 sm:h-20 sm:min-w-[126px] sm:px-4 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 text-[11px] sm:text-sm font-extrabold tracking-wide shadow-lg transition-transform ${
                pressed.accelerate
                  ? 'scale-95 border-emerald-200 bg-emerald-500 text-slate-950'
                  : 'border-emerald-300 bg-emerald-600/90 text-white'
              }`}
            >
              <Gauge className="h-5 w-5 sm:h-6 sm:w-6" />
              ACCELERATE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
