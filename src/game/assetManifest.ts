import { AI_RACER_PROFILES, BIKES, CAREER_LEVELS, MAP_ORDER, MAPS } from './catalog';

export type AssetCategory =
  | 'model'
  | 'rider'
  | 'map'
  | 'texture'
  | 'audio'
  | 'font'
  | 'config';

export interface AssetManifestEntry {
  id: string;
  category: AssetCategory;
  label: string;
  bundledOffline: true;
  externalUrl: null;
  validatorKey: string;
}

export const BUNDLED_FONT_FAMILIES = [
  'Chakra Petch',
  'JetBrains Mono',
  'Plus Jakarta Sans',
] as const;

export const ASSET_MANIFEST: AssetManifestEntry[] = [
  // 5 Procedural 3D Motorcycle Rigs
  ...BIKES.map((bike) => ({
    id: `model:bike:${bike.id}`,
    category: 'model' as const,
    label: `${bike.name} 3D Rig`,
    bundledOffline: true as const,
    externalUrl: null,
    validatorKey: bike.id,
  })),

  // Rider Suit & Curved Name/Number Jersey Surface
  {
    id: 'rider:suit-curved-jersey',
    category: 'rider',
    label: 'Rider Suit & Curved Back Nameplate Rig',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'rider-rig',
  },

  // 6 Complete 3D Racing Maps
  ...MAP_ORDER.map((mapId) => ({
    id: `map:${mapId}`,
    category: 'map' as const,
    label: `${MAPS[mapId].name} Spline & Scenery`,
    bundledOffline: true as const,
    externalUrl: null,
    validatorKey: mapId,
  })),

  // Procedural Textures & PBR Materials
  {
    id: 'texture:asphalt-road',
    category: 'texture',
    label: 'Procedural Asphalt Albedo & Bump Maps',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'asphalt',
  },
  {
    id: 'texture:track-curbs',
    category: 'texture',
    label: 'Track Curb & Apex Texture Strips',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'curb',
  },
  {
    id: 'texture:contact-shadow',
    category: 'texture',
    label: 'Soft Radial Contact Shadow Disc',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'shadow',
  },
  {
    id: 'texture:rider-jersey-canvas',
    category: 'texture',
    label: 'Dynamic Rider Back Name & Number Canvas Texture',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'jersey',
  },

  // Offline Web Audio Synthesizer Banks
  {
    id: 'audio:synth-engine',
    category: 'audio',
    label: 'HTML5 Web Audio Engine, Nitro, Crash & Music Synth',
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'webaudio',
  },

  // Locally Bundled Fontsource WOFF2 Fonts (Zero CDN)
  ...BUNDLED_FONT_FAMILIES.map((family) => ({
    id: `font:${family.toLowerCase().replace(/\s+/g, '-')}`,
    category: 'font' as const,
    label: `${family} Bundled Local Font`,
    bundledOffline: true as const,
    externalUrl: null,
    validatorKey: family,
  })),

  // Local Game Configuration & AI Profiles
  {
    id: 'config:career-30',
    category: 'config',
    label: `Career Catalog (${CAREER_LEVELS.length} Levels)`,
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'career',
  },
  {
    id: 'config:ai-opponents',
    category: 'config',
    label: `Local AI Opponent Profiles (${AI_RACER_PROFILES.length} Racers)`,
    bundledOffline: true,
    externalUrl: null,
    validatorKey: 'ai',
  },
];
