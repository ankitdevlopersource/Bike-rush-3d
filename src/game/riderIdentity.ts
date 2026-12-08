import * as THREE from 'three';
import { RiderFontStyle, RiderIdentity } from './types';

export const DEFAULT_RIDER_IDENTITY: RiderIdentity = {
  playerName: 'RIDER',
  racingNumber: 27,
  jerseyColor: '#dc2626',
  numberColor: '#ffffff',
  fontStyle: 'racing',
};

export const JERSEY_COLOR_OPTIONS: Array<{ label: string; hex: string }> = [
  { label: 'Crimson', hex: '#dc2626' },
  { label: 'Cobalt', hex: '#2563eb' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Amber', hex: '#d97706' },
  { label: 'Cyan', hex: '#0891b2' },
  { label: 'Obsidian', hex: '#1e293b' },
  { label: 'Alpine', hex: '#e2e8f0' },
  { label: 'Violet', hex: '#7c3aed' },
];

export const NUMBER_COLOR_OPTIONS: Array<{ label: string; hex: string }> = [
  { label: 'White', hex: '#ffffff' },
  { label: 'Gold', hex: '#facc15' },
  { label: 'Cyan', hex: '#38bdf8' },
  { label: 'Red', hex: '#ef4444' },
  { label: 'Lime', hex: '#4ade80' },
  { label: 'Black', hex: '#0f172a' },
];

export const FONT_STYLE_OPTIONS: Array<{
  id: RiderFontStyle;
  label: string;
  cssFont: string;
  italic: boolean;
}> = [
  { id: 'racing', label: 'Racing GP', cssFont: '"Chakra Petch", sans-serif', italic: true },
  { id: 'stencil', label: 'Bold Pro', cssFont: 'Impact, "Arial Black", sans-serif', italic: false },
  { id: 'modern', label: 'Modern', cssFont: '"Plus Jakarta Sans", sans-serif', italic: false },
  { id: 'classic', label: 'Mono Tech', cssFont: '"JetBrains Mono", monospace', italic: false },
];

const VALID_FONTS = new Set<RiderFontStyle>(['racing', 'stencil', 'modern', 'classic']);

export function sanitizeRiderName(raw: string, fallback = 'RIDER'): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 \-_.]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function clampRacingNumber(raw: number | string, fallback = 27): number {
  const parsed = typeof raw === 'number' ? raw : parseInt(String(raw || '').trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(999, Math.round(parsed)));
}

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

export function normalizeRiderIdentity(
  partial?: Partial<RiderIdentity> | null
): RiderIdentity {
  if (!partial) return { ...DEFAULT_RIDER_IDENTITY };
  const fontStyle: RiderFontStyle =
    partial.fontStyle && VALID_FONTS.has(partial.fontStyle)
      ? partial.fontStyle
      : DEFAULT_RIDER_IDENTITY.fontStyle;

  return {
    playerName: sanitizeRiderName(
      partial.playerName ?? DEFAULT_RIDER_IDENTITY.playerName,
      DEFAULT_RIDER_IDENTITY.playerName
    ),
    racingNumber: clampRacingNumber(
      partial.racingNumber ?? DEFAULT_RIDER_IDENTITY.racingNumber,
      DEFAULT_RIDER_IDENTITY.racingNumber
    ),
    jerseyColor: normalizeHexColor(
      partial.jerseyColor,
      DEFAULT_RIDER_IDENTITY.jerseyColor
    ),
    numberColor: normalizeHexColor(
      partial.numberColor,
      DEFAULT_RIDER_IDENTITY.numberColor
    ),
    fontStyle,
  };
}

export function getFontConfig(fontStyle: RiderFontStyle) {
  return (
    FONT_STYLE_OPTIONS.find((f) => f.id === fontStyle) ?? FONT_STYLE_OPTIONS[0]
  );
}

/**
 * Generates a crisp 512x512 CanvasTexture for the rider's back racing suit
 * showing the custom Player Name on the upper back and Racing Number directly below.
 */
export function createRiderBackTexture(
  identity: RiderIdentity,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const norm = normalizeRiderIdentity(identity);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // 1. Base racing suit color
  ctx.fillStyle = norm.jerseyColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle racing jacket side panels & shoulder accent seams for jersey structure
  ctx.fillStyle = 'rgba(7, 11, 20, 0.32)';
  ctx.fillRect(0, 0, 46, 512);
  ctx.fillRect(466, 0, 46, 512);

  // Aero back hump / spine shading gradient
  const spineGrad = ctx.createLinearGradient(0, 0, 512, 0);
  spineGrad.addColorStop(0, 'rgba(0, 0, 0, 0.25)');
  spineGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.08)');
  spineGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
  spineGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.08)');
  spineGrad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 512, 512);

  // High-contrast dark nameplate & number backing plate so text pops on any suit color
  ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
  ctx.beginPath();
  ctx.roundRect(36, 54, 440, 404, 28);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Horizontal accent divider below nameplate
  ctx.fillStyle = norm.numberColor;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(68, 184, 376, 6);
  ctx.globalAlpha = 1;

  const fontCfg = getFontConfig(norm.fontStyle);
  const italicPrefix = fontCfg.italic ? 'italic ' : '';

  // 2. Player Name (upper back)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let nameFontSize = 82;
  ctx.font = `${italicPrefix}900 ${nameFontSize}px ${fontCfg.cssFont}`;
  while (ctx.measureText(norm.playerName).width > 406 && nameFontSize > 30) {
    nameFontSize -= 2;
    ctx.font = `${italicPrefix}900 ${nameFontSize}px ${fontCfg.cssFont}`;
  }

  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#03060c';
  ctx.lineWidth = 12;
  ctx.strokeText(norm.playerName, 256, 122);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(norm.playerName, 256, 122);

  // 3. Large Bold Racing Number (directly below name)
  const numText = String(norm.racingNumber);
  const numFontSize = numText.length >= 3 ? 178 : numText.length === 2 ? 216 : 232;
  ctx.font = `${italicPrefix}900 ${numFontSize}px ${fontCfg.cssFont}`;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  // High-contrast outer stroke (white halo if number color is very dark, else dark outline)
  const isVeryDarkNumber = norm.numberColor.toLowerCase() === '#0f172a';
  ctx.strokeStyle = isVeryDarkNumber ? '#f8fafc' : '#03060c';
  ctx.lineWidth = 20;
  ctx.strokeText(numText, 256, 326);

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = norm.numberColor;
  ctx.fillText(numText, 256, 326);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a generic racing stripe back texture for AI opponents (no player name).
 */
export function createAiBackTexture(
  primaryColor: string,
  accentColor: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(0, 0, 32, 256);
  ctx.fillRect(224, 0, 32, 256);

  ctx.fillStyle = accentColor;
  ctx.fillRect(108, 24, 14, 208);
  ctx.fillRect(134, 24, 14, 208);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
