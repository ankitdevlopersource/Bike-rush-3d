import React, { useEffect, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, Save, User } from 'lucide-react';
import {
  clampRacingNumber,
  DEFAULT_RIDER_IDENTITY,
  FONT_STYLE_OPTIONS,
  JERSEY_COLOR_OPTIONS,
  normalizeRiderIdentity,
  NUMBER_COLOR_OPTIONS,
  sanitizeRiderName,
} from '../game/riderIdentity';
import { RiderFontStyle, RiderIdentity } from '../game/types';
import { RiderPreviewCanvas } from './RiderPreviewCanvas';

interface RiderIdentityPanelProps {
  bikeId: string;
  savedIdentity: RiderIdentity;
  highestUnlockedLevel: number;
  completedCount: number;
  onSaveIdentity: (identity: RiderIdentity) => void;
}

export const RiderIdentityPanel: React.FC<RiderIdentityPanelProps> = ({
  bikeId,
  savedIdentity,
  highestUnlockedLevel,
  completedCount,
  onSaveIdentity,
}) => {
  const [nameInput, setNameInput] = useState<string>(savedIdentity.playerName);
  const [numberInput, setNumberInput] = useState<string>(
    String(savedIdentity.racingNumber)
  );
  const [jerseyColor, setJerseyColor] = useState<string>(savedIdentity.jerseyColor);
  const [numberColor, setNumberColor] = useState<string>(savedIdentity.numberColor);
  const [fontStyle, setFontStyle] = useState<RiderFontStyle>(savedIdentity.fontStyle);
  const [savedNotice, setSavedNotice] = useState<'saved' | 'reset' | null>(null);

  useEffect(() => {
    setNameInput(savedIdentity.playerName);
    setNumberInput(String(savedIdentity.racingNumber));
    setJerseyColor(savedIdentity.jerseyColor);
    setNumberColor(savedIdentity.numberColor);
    setFontStyle(savedIdentity.fontStyle);
  }, [savedIdentity]);

  const draftIdentity: RiderIdentity = normalizeRiderIdentity({
    playerName: nameInput.trim() ? nameInput : DEFAULT_RIDER_IDENTITY.playerName,
    racingNumber: clampRacingNumber(numberInput, savedIdentity.racingNumber),
    jerseyColor,
    numberColor,
    fontStyle,
  });

  const handleSave = () => {
    const clean = normalizeRiderIdentity({
      playerName: sanitizeRiderName(nameInput, DEFAULT_RIDER_IDENTITY.playerName),
      racingNumber: clampRacingNumber(numberInput, DEFAULT_RIDER_IDENTITY.racingNumber),
      jerseyColor,
      numberColor,
      fontStyle,
    });
    setNameInput(clean.playerName);
    setNumberInput(String(clean.racingNumber));
    onSaveIdentity(clean);
    setSavedNotice('saved');
    window.setTimeout(() => setSavedNotice(null), 1800);
  };

  const handleReset = () => {
    const def = { ...DEFAULT_RIDER_IDENTITY };
    setNameInput(def.playerName);
    setNumberInput(String(def.racingNumber));
    setJerseyColor(def.jerseyColor);
    setNumberColor(def.numberColor);
    setFontStyle(def.fontStyle);
    onSaveIdentity(def);
    setSavedNotice('reset');
    window.setTimeout(() => setSavedNotice(null), 1800);
  };

  const adjustNumber = (delta: number) => {
    const cur = clampRacingNumber(numberInput, 27);
    const next = Math.max(1, Math.min(999, cur + delta));
    setNumberInput(String(next));
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto pr-1 lg:grid-cols-12">
      {/* Left Column: Live 3D Rider Preview & Player Profile Summary */}
      <div className="flex flex-col gap-3 lg:col-span-6">
        <div className="relative h-64 sm:h-72 lg:min-h-[340px] lg:flex-1 overflow-hidden rounded-xl border border-white/15 bg-slate-900">
          <RiderPreviewCanvas bikeId={bikeId} riderIdentity={draftIdentity} />

          {/* Rider Profile Overlay Strip */}
          <div
            className="pointer-events-none absolute left-3 top-3 flex items-center gap-2.5 rounded-lg border border-white/15 px-3 py-1.5"
            style={{ backgroundColor: 'rgba(11, 16, 27, 0.86)' }}
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/25 font-mono-num text-xs font-extrabold"
              style={{
                backgroundColor: draftIdentity.jerseyColor,
                color: draftIdentity.numberColor,
              }}
            >
              {draftIdentity.racingNumber}
            </span>
            <div>
              <div
                data-testid="identity-preview-badge"
                className="font-display text-sm font-bold leading-tight text-white"
              >
                {draftIdentity.playerName} · #{draftIdentity.racingNumber}
              </div>
              <div className="text-[11px] text-slate-400">
                Career Lv {highestUnlockedLevel} · {completedCount} Clears
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Customization Form Controls */}
      <div className="flex flex-col gap-3.5 lg:col-span-6">
        {/* Player Name & Racing Number */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-slate-900 p-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label
              htmlFor="rider-name-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              <User className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Player Name
            </label>
            <input
              id="rider-name-input"
              data-testid="input-rider-name"
              type="text"
              maxLength={14}
              value={nameInput}
              placeholder="ENTER NAME"
              onChange={(e) => setNameInput(e.target.value.toUpperCase())}
              className="min-h-[44px] w-full rounded-lg border border-white/20 bg-slate-950 px-3.5 py-2 font-display text-base font-bold uppercase tracking-wider text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="racing-number-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Racing Number (1–999)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Decrease racing number"
                onClick={() => adjustNumber(-1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-white hover:bg-slate-700 active:scale-95"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="racing-number-input"
                data-testid="input-racing-number"
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                value={numberInput}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                  setNumberInput(val);
                }}
                onBlur={() =>
                  setNumberInput(String(clampRacingNumber(numberInput, 27)))
                }
                className="min-h-[44px] w-full min-w-0 rounded-lg border border-white/20 bg-slate-950 px-2 py-2 text-center font-mono-num text-base font-bold text-amber-300 focus:border-amber-400 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                aria-label="Increase racing number"
                onClick={() => adjustNumber(1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-white hover:bg-slate-700 active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Jersey Color Swatches */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Jersey Color
            </span>
            <span className="text-xs text-slate-400">
              {JERSEY_COLOR_OPTIONS.find((c) => c.hex === jerseyColor)?.label ?? jerseyColor}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {JERSEY_COLOR_OPTIONS.map((opt) => {
              const selected = jerseyColor.toLowerCase() === opt.hex.toLowerCase();
              const isLight = opt.hex === '#e2e8f0';
              return (
                <button
                  key={opt.hex}
                  type="button"
                  data-testid={`jersey-color-${opt.label.toLowerCase()}`}
                  aria-label={`Jersey color ${opt.label}`}
                  aria-pressed={selected}
                  onClick={() => setJerseyColor(opt.hex)}
                  className={`flex h-11 items-center justify-center rounded-lg border-2 transition-transform active:scale-95 ${
                    selected
                      ? 'scale-105 border-amber-400 ring-2 ring-amber-400/40'
                      : 'border-white/20 hover:border-white/45'
                  }`}
                  style={{ backgroundColor: opt.hex }}
                >
                  {selected && (
                    <Check
                      className={`h-4 w-4 ${isLight ? 'text-slate-950' : 'text-white'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Number Color Swatches */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Number Color
            </span>
            <span className="text-xs text-slate-400">
              {NUMBER_COLOR_OPTIONS.find((c) => c.hex === numberColor)?.label ?? numberColor}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {NUMBER_COLOR_OPTIONS.map((opt) => {
              const selected = numberColor.toLowerCase() === opt.hex.toLowerCase();
              const isDark = opt.hex === '#0f172a';
              return (
                <button
                  key={opt.hex}
                  type="button"
                  data-testid={`number-color-${opt.label.toLowerCase()}`}
                  aria-label={`Number color ${opt.label}`}
                  aria-pressed={selected}
                  onClick={() => setNumberColor(opt.hex)}
                  className={`flex h-11 items-center justify-center gap-1.5 rounded-lg border-2 text-xs font-bold transition-transform active:scale-95 ${
                    selected
                      ? 'scale-105 border-amber-400 ring-2 ring-amber-400/40'
                      : 'border-white/20 hover:border-white/45'
                  }`}
                  style={{
                    backgroundColor: opt.hex,
                    color: isDark ? '#f8fafc' : '#0f172a',
                  }}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Text Style Selection */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-4">
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            Text Style
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FONT_STYLE_OPTIONS.map((f) => {
              const selected = fontStyle === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`font-style-${f.id}`}
                  aria-pressed={selected}
                  onClick={() => setFontStyle(f.id)}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/15 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                  style={{
                    fontFamily: f.cssFont,
                    fontStyle: f.italic ? 'italic' : 'normal',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons: SAVE & RESET */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="min-h-[20px] text-xs font-semibold">
            {savedNotice === 'saved' && (
              <span data-testid="identity-saved-msg" className="text-emerald-400">
                Rider identity saved!
              </span>
            )}
            {savedNotice === 'reset' && (
              <span data-testid="identity-reset-msg" className="text-amber-300">
                Reset to default rider identity.
              </span>
            )}
          </div>

          <div className="flex w-full items-center gap-2.5 sm:w-auto">
            <button
              type="button"
              data-testid="btn-reset-identity"
              onClick={handleReset}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700 active:scale-95 sm:flex-initial"
            >
              <RotateCcw className="h-4 w-4" />
              RESET
            </button>
            <button
              type="button"
              data-testid="btn-save-identity"
              onClick={handleSave}
              className="font-display flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold tracking-wide text-slate-950 hover:bg-amber-400 active:scale-95 sm:flex-initial"
            >
              <Save className="h-4 w-4" />
              SAVE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
