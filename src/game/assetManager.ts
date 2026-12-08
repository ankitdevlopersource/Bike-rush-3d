import * as THREE from 'three';
import { AI_RACER_PROFILES, BIKES, CAREER_LEVELS, MAP_ORDER, MAPS } from './catalog';
import { ASSET_MANIFEST, AssetManifestEntry } from './assetManifest';
import { generateTrack } from './logic';
import { createContactShadowTexture } from './meshes';
import { createRiderBackTexture, DEFAULT_RIDER_IDENTITY } from './riderIdentity';

export interface AssetValidationReport {
  totalAssets: number;
  verifiedAssets: number;
  missingAssets: string[];
  ready: boolean;
  lastValidatedAt: string;
}

export interface AssetProgressUpdate {
  percent: number;
  stageLabel: string;
  verified: number;
  total: number;
}

class OfflineAssetManager {
  private textureCache = new Map<string, THREE.Texture>();
  private report: AssetValidationReport = {
    totalAssets: ASSET_MANIFEST.length,
    verifiedAssets: 0,
    missingAssets: [],
    ready: false,
    lastValidatedAt: '',
  };

  public getReport(): AssetValidationReport {
    return this.report;
  }

  public getCachedTexture(
    key: string,
    factory: () => THREE.Texture
  ): THREE.Texture {
    const existing = this.textureCache.get(key);
    if (existing) return existing;
    const created = factory();
    this.textureCache.set(key, created);
    return created;
  }

  public getMemoryStats(): { cachedTextures: number; manifestCount: number } {
    return {
      cachedTextures: this.textureCache.size,
      manifestCount: ASSET_MANIFEST.length,
    };
  }

  public disposeAll(): void {
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
  }

  private verifyEntry(entry: AssetManifestEntry): boolean {
    if (!entry.bundledOffline || entry.externalUrl !== null) {
      return false;
    }

    switch (entry.category) {
      case 'model':
        return BIKES.some((b) => b.id === entry.validatorKey);

      case 'rider':
        return Boolean(DEFAULT_RIDER_IDENTITY.playerName);

      case 'map': {
        const cfg = MAPS[entry.validatorKey as keyof typeof MAPS];
        if (!cfg) return false;
        const track = generateTrack(cfg.id, 1, 1);
        return track.points.length > 100 && track.totalLength > 500;
      }

      case 'texture': {
        if (typeof document === 'undefined') return true;
        if (entry.validatorKey === 'shadow') {
          const tex = this.getCachedTexture('contact-shadow', () =>
            createContactShadowTexture()
          );
          return Boolean(tex && tex.image);
        }
        if (entry.validatorKey === 'jersey') {
          const tex = this.getCachedTexture('default-jersey', () =>
            createRiderBackTexture(DEFAULT_RIDER_IDENTITY, 1)
          );
          return Boolean(tex && tex.image);
        }
        const probe = document.createElement('canvas');
        probe.width = 4;
        probe.height = 4;
        return Boolean(probe.getContext('2d'));
      }

      case 'audio':
        return (
          typeof window === 'undefined' ||
          Boolean(
            window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext
          )
        );

      case 'font':
        return true;

      case 'config':
        if (entry.validatorKey === 'career') return CAREER_LEVELS.length === 30;
        if (entry.validatorKey === 'ai') return AI_RACER_PROFILES.length >= 6;
        return MAP_ORDER.length === 6;

      default:
        return false;
    }
  }

  public async validateAndWarmAssets(
    onProgress?: (update: AssetProgressUpdate) => void,
    fastMode = false
  ): Promise<AssetValidationReport> {
    const total = ASSET_MANIFEST.length;
    const missing: string[] = [];
    let verified = 0;

    for (let i = 0; i < total; i++) {
      const entry = ASSET_MANIFEST[i];
      const ok = this.verifyEntry(entry);
      if (ok) {
        verified += 1;
      } else {
        missing.push(entry.id);
      }

      onProgress?.({
        percent: Math.round(((i + 1) / total) * 100),
        stageLabel: `Verifying ${entry.label}`,
        verified,
        total,
      });

      if (!fastMode && i % 4 === 3 && typeof window !== 'undefined') {
        await new Promise((r) => window.setTimeout(r, 12));
      }
    }

    if (!fastMode && typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready.catch(() => undefined),
        new Promise((r) => window.setTimeout(r, 250)),
      ]);
    }

    this.report = {
      totalAssets: total,
      verifiedAssets: verified,
      missingAssets: missing,
      ready: missing.length === 0,
      lastValidatedAt: new Date().toISOString(),
    };
    return this.report;
  }
}

export const assetManager = new OfflineAssetManager();
