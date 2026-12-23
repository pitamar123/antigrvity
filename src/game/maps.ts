import type { CraftStyle, MapId } from '../types/game';

export type TileTextureStyle =
  | 'solar_alloy'
  | 'cyber_circuit'
  | 'glacial_ice'
  | 'volcanic_obsidian'
  | 'roman_stone';

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  vehicleLabel: string;
  badgeColor: string;
  craftStyle: CraftStyle;
  tileTextureStyle: TileTextureStyle;
  // Sky & atmosphere
  zenithColor: number;
  midSkyColor: number;
  horizonColor: number;
  sunsetGlowColor: number;
  abyssMistColor: number;
  abyssDeepColor: number;
  fogColor: number;
  fogDensity: number;
  backgroundColor: number;
  sunDir: [number, number, number];
  // Lighting
  sunColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  // Cloud sea / abyss deck palette
  abyssCrestColor: number;
  abyssMidColor: number;
  abyssTroughColor: number;
  abyssDeepSeaColor: number;
  // Hex arena ring colors (index 0..7)
  ringTopColors: number[];
  ringRimColors: number[];
  tileSideColor: number;
  tileRoughness: number;
  tileMetalness: number;
  rimRoughness: number;
  rimMetalness: number;
  warnStartColor: number;
  warnEndColor: number;
}

export const MAP_DEFINITIONS: Record<MapId, MapDefinition> = {
  sunset_skycore: {
    id: 'sunset_skycore',
    name: 'Sunset Skycore',
    subtitle: 'Golden Cloud Orbital Spire',
    vehicleLabel: 'Hover-Racers',
    badgeColor: '#ff7d54',
    craftStyle: 'hover_racer',
    tileTextureStyle: 'solar_alloy',
    zenithColor: 0x241954,
    midSkyColor: 0x7c3a74,
    horizonColor: 0xff945e,
    sunsetGlowColor: 0xffc46b,
    abyssMistColor: 0x9b5472,
    abyssDeepColor: 0x27193f,
    fogColor: 0xd9846c,
    fogDensity: 0.0022,
    backgroundColor: 0x61325c,
    sunDir: [0.68, 0.28, -0.68],
    sunColor: 0xffcf94,
    sunIntensity: 3.35,
    hemiSkyColor: 0xffb18c,
    hemiGroundColor: 0x5c346e,
    hemiIntensity: 0.72,
    rimColor: 0xa774ff,
    rimIntensity: 0.65,
    envIntensity: 0.72,
    abyssCrestColor: 0xffd2a8,
    abyssMidColor: 0xd87c82,
    abyssTroughColor: 0x693e7a,
    abyssDeepSeaColor: 0x2f1d4a,
    ringTopColors: [0xfff2dc, 0xe8d5c2, 0xd8c2b5, 0x8d6e87, 0x745878, 0x5b4668, 0x48385a, 0x3b2d4d],
    ringRimColors: [0xffc857, 0xf2a359, 0xe8835c, 0xd96b76, 0xc26392, 0xa864b8, 0xc76d8e, 0xff7b54],
    tileSideColor: 0x624e6b,
    tileRoughness: 0.48,
    tileMetalness: 0.34,
    rimRoughness: 0.25,
    rimMetalness: 0.84,
    warnStartColor: 0xffb340,
    warnEndColor: 0xff2b55,
  },
  cyber_neon: {
    id: 'cyber_neon',
    name: 'Cyber Neon Grid',
    subtitle: 'Midnight Synthwave Megastructure',
    vehicleLabel: 'Cyber Speeders',
    badgeColor: '#00e5ff',
    craftStyle: 'cyber_speeder',
    tileTextureStyle: 'cyber_circuit',
    zenithColor: 0x050718,
    midSkyColor: 0x130e36,
    horizonColor: 0x4a125c,
    sunsetGlowColor: 0xff2b93,
    abyssMistColor: 0x1a1442,
    abyssDeepColor: 0x040614,
    fogColor: 0x170f36,
    fogDensity: 0.0025,
    backgroundColor: 0x09081c,
    sunDir: [0.0, 0.24, -0.97],
    sunColor: 0x72e6ff,
    sunIntensity: 2.5,
    hemiSkyColor: 0x38d8ff,
    hemiGroundColor: 0x6e1e8a,
    hemiIntensity: 0.85,
    rimColor: 0xff36a8,
    rimIntensity: 1.25,
    envIntensity: 0.8,
    abyssCrestColor: 0x2fd8ff,
    abyssMidColor: 0x341c6b,
    abyssTroughColor: 0x120d30,
    abyssDeepSeaColor: 0x050614,
    ringTopColors: [0x263452, 0x1b243d, 0x192036, 0x171b30, 0x141729, 0x121424, 0x111220, 0x131124],
    ringRimColors: [0x00f0ff, 0x18d6ff, 0x38a8ff, 0x6f7dff, 0x9b5cff, 0xc942f5, 0xe833c4, 0xff2b88],
    tileSideColor: 0x1e2238,
    tileRoughness: 0.34,
    tileMetalness: 0.68,
    rimRoughness: 0.2,
    rimMetalness: 0.75,
    warnStartColor: 0xff36b8,
    warnEndColor: 0xff1940,
  },
  glacier_peaks: {
    id: 'glacier_peaks',
    name: 'Glacier Peaks',
    subtitle: 'Arctic Aurora Frost Crevasse',
    vehicleLabel: 'Ice-Breakers',
    badgeColor: '#5ce1e6',
    craftStyle: 'ice_breaker',
    tileTextureStyle: 'glacial_ice',
    zenithColor: 0x0a1c38,
    midSkyColor: 0x1d4d73,
    horizonColor: 0x9ad8eb,
    sunsetGlowColor: 0x52f2c8,
    abyssMistColor: 0x6ea8c9,
    abyssDeepColor: 0x132b47,
    fogColor: 0x7cb9d4,
    fogDensity: 0.0023,
    backgroundColor: 0x265475,
    sunDir: [0.55, 0.42, -0.72],
    sunColor: 0xe6f8ff,
    sunIntensity: 3.1,
    hemiSkyColor: 0xa6ecff,
    hemiGroundColor: 0x2c5678,
    hemiIntensity: 0.85,
    rimColor: 0x45f2c4,
    rimIntensity: 0.75,
    envIntensity: 0.85,
    abyssCrestColor: 0xeaf9ff,
    abyssMidColor: 0x8cc9e0,
    abyssTroughColor: 0x3b6c94,
    abyssDeepSeaColor: 0x16314f,
    ringTopColors: [0xf0fbff, 0xdcf4fc, 0xc8eaf7, 0xaad8ec, 0x91c7e0, 0x7ab4d1, 0x66a0c2, 0x568db0],
    ringRimColors: [0x6ef7e4, 0x5ce3e8, 0x50c8e8, 0x4db0de, 0x539cd4, 0x6692cc, 0x79b8de, 0x9de6f5],
    tileSideColor: 0x6a9ab8,
    tileRoughness: 0.24,
    tileMetalness: 0.22,
    rimRoughness: 0.22,
    rimMetalness: 0.62,
    warnStartColor: 0x38e8ff,
    warnEndColor: 0xff3b5c,
  },
  volcanic_forge: {
    id: 'volcanic_forge',
    name: 'Volcanic Forge',
    subtitle: 'Obsidian Caldera & Magma Pit',
    vehicleLabel: 'Magma-Drifters',
    badgeColor: '#ff6a26',
    craftStyle: 'magma_drifter',
    tileTextureStyle: 'volcanic_obsidian',
    zenithColor: 0x170b0d,
    midSkyColor: 0x4a1914,
    horizonColor: 0xc94d1e,
    sunsetGlowColor: 0xff942e,
    abyssMistColor: 0x8f2e14,
    abyssDeepColor: 0x260906,
    fogColor: 0x592116,
    fogDensity: 0.0026,
    backgroundColor: 0x2b0e0b,
    sunDir: [0.45, 0.36, -0.82],
    sunColor: 0xffa452,
    sunIntensity: 3.15,
    hemiSkyColor: 0xff9152,
    hemiGroundColor: 0x75230b,
    hemiIntensity: 0.72,
    rimColor: 0xff5a1a,
    rimIntensity: 1.15,
    envIntensity: 0.65,
    abyssCrestColor: 0xffbe42,
    abyssMidColor: 0xe84b14,
    abyssTroughColor: 0x4a120a,
    abyssDeepSeaColor: 0x1c0705,
    ringTopColors: [0x4f433d, 0x3f3836, 0x383232, 0x312c2d, 0x2b2729, 0x262326, 0x221f22, 0x291f1d],
    ringRimColors: [0xffb838, 0xe89331, 0xd4782a, 0xc26325, 0xb55320, 0xc7521e, 0xe0581b, 0xff621a],
    tileSideColor: 0x2e2524,
    tileRoughness: 0.84,
    tileMetalness: 0.22,
    rimRoughness: 0.34,
    rimMetalness: 0.78,
    warnStartColor: 0xffa826,
    warnEndColor: 0xff2200,
  },
  sky_colosseum: {
    id: 'sky_colosseum',
    name: 'Sky Colosseum',
    subtitle: 'Golden-Hour Roman Sky Amphitheater',
    vehicleLabel: 'Aero-Chariots',
    badgeColor: '#e5a823',
    craftStyle: 'sky_chariot',
    tileTextureStyle: 'roman_stone',
    zenithColor: 0x133b76,
    midSkyColor: 0x5282b8,
    horizonColor: 0xf6b570,
    sunsetGlowColor: 0xff9248,
    abyssMistColor: 0xc8a484,
    abyssDeepColor: 0x475a78,
    fogColor: 0xe2b788,
    fogDensity: 0.002,
    backgroundColor: 0xdca878,
    sunDir: [0.72, 0.34, -0.6],
    sunColor: 0xffc272,
    sunIntensity: 3.75,
    hemiSkyColor: 0x5288d4,
    hemiGroundColor: 0x6b4528,
    hemiIntensity: 0.5,
    rimColor: 0x4c7ec4,
    rimIntensity: 0.36,
    envIntensity: 0.58,
    abyssCrestColor: 0xffe7c2,
    abyssMidColor: 0xdca987,
    abyssTroughColor: 0x6d86b0,
    abyssDeepSeaColor: 0x3a5278,
    ringTopColors: [0xffffff, 0xd9cbb3, 0xcfc0a6, 0xc4b49a, 0x626773, 0x585d69, 0x4d525e, 0x414652],
    ringRimColors: [0xe0b254, 0xcfa04c, 0xc39445, 0xb88940, 0xa37a3e, 0x997039, 0xb07539, 0xc47a3b],
    tileSideColor: 0xbcb1a2,
    tileRoughness: 0.86,
    tileMetalness: 0.05,
    rimRoughness: 0.28,
    rimMetalness: 0.85,
    warnStartColor: 0xffa438,
    warnEndColor: 0xff3b18,
  },
};

export const MAP_IDS: MapId[] = [
  'sunset_skycore',
  'cyber_neon',
  'glacier_peaks',
  'volcanic_forge',
  'sky_colosseum',
];

export const DEFAULT_LOBBY_MAP_ID: MapId = 'sky_colosseum';

export function isValidMapId(value: string | null | undefined): value is MapId {
  return Boolean(value && value in MAP_DEFINITIONS);
}

export function getMapDefinition(id: MapId | null | undefined): MapDefinition {
  if (id && id in MAP_DEFINITIONS) {
    return MAP_DEFINITIONS[id];
  }
  return MAP_DEFINITIONS[DEFAULT_LOBBY_MAP_ID];
}

export function getForcedMapFromUrl(): MapId | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('map');
  return isValidMapId(raw) ? raw : null;
}

/**
 * Selects a random map ID with guaranteed no back-to-back repeats.
 * Respects `?map=<id>` query override when present for targeted testing.
 */
export function pickRandomMapId(excludeId?: MapId | null): MapId {
  const forced = getForcedMapFromUrl();
  if (forced) return forced;

  const pool = excludeId ? MAP_IDS.filter((id) => id !== excludeId) : MAP_IDS;
  return pool[Math.floor(Math.random() * pool.length)];
}
