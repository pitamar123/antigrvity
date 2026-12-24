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
  tileEmissiveColor: number;
  tileEmissiveIntensity: number;
  rimEmissiveColor: number;
  rimEmissiveIntensity: number;
  skylineNeonColors: [number, number, number];
  warnStartColor: number;
  warnEndColor: number;
}

export const MAP_DEFINITIONS: Record<MapId, MapDefinition> = {
  sunset_skycore: {
    id: 'sunset_skycore',
    name: 'Sunset Skycore',
    subtitle: 'Night-City Dusk Orbital Megaspire',
    vehicleLabel: 'Hover-Racers',
    badgeColor: '#FCEE0A',
    craftStyle: 'hover_racer',
    tileTextureStyle: 'solar_alloy',
    zenithColor: 0x070614,
    midSkyColor: 0x260c3a,
    horizonColor: 0xff2266,
    sunsetGlowColor: 0xfcee0a,
    abyssMistColor: 0x521242,
    abyssDeepColor: 0x080512,
    fogColor: 0x260d2e,
    fogDensity: 0.0024,
    backgroundColor: 0x0b0718,
    sunDir: [0.68, 0.24, -0.68],
    sunColor: 0xffe478,
    sunIntensity: 3.1,
    hemiSkyColor: 0xff5a92,
    hemiGroundColor: 0x261038,
    hemiIntensity: 0.85,
    rimColor: 0x00f0ff,
    rimIntensity: 1.15,
    envIntensity: 0.78,
    abyssCrestColor: 0xfcee0a,
    abyssMidColor: 0xff0055,
    abyssTroughColor: 0x2a0f44,
    abyssDeepSeaColor: 0x090614,
    ringTopColors: [0x262038, 0x1e1930, 0x1a152a, 0x161224, 0x130f20, 0x110d1c, 0x0f0b18, 0x0d0916],
    ringRimColors: [0xfcee0a, 0xffaa00, 0xff5e2b, 0xff0055, 0xd800ff, 0x9d00ff, 0xff0055, 0xfcee0a],
    tileSideColor: 0x151124,
    tileRoughness: 0.36,
    tileMetalness: 0.68,
    rimRoughness: 0.18,
    rimMetalness: 0.86,
    tileEmissiveColor: 0xff6a28,
    tileEmissiveIntensity: 0.62,
    rimEmissiveColor: 0xff3b6e,
    rimEmissiveIntensity: 0.78,
    skylineNeonColors: [0xfcee0a, 0xff0055, 0x9d00ff],
    warnStartColor: 0xfcee0a,
    warnEndColor: 0xff0055,
  },
  cyber_neon: {
    id: 'cyber_neon',
    name: 'Cyber Neon Grid',
    subtitle: 'Night-City 2077 Core Megastructure',
    vehicleLabel: 'Cyber Speeders',
    badgeColor: '#00F0FF',
    craftStyle: 'cyber_speeder',
    tileTextureStyle: 'cyber_circuit',
    zenithColor: 0x04050c,
    midSkyColor: 0x0b0b1e,
    horizonColor: 0x2d0a48,
    sunsetGlowColor: 0xff0055,
    abyssMistColor: 0x120b2e,
    abyssDeepColor: 0x04040a,
    fogColor: 0x0d0a22,
    fogDensity: 0.0025,
    backgroundColor: 0x07070d,
    sunDir: [0.0, 0.22, -0.97],
    sunColor: 0x62f2ff,
    sunIntensity: 2.75,
    hemiSkyColor: 0x00f0ff,
    hemiGroundColor: 0x5c0a78,
    hemiIntensity: 0.92,
    rimColor: 0xff0055,
    rimIntensity: 1.45,
    envIntensity: 0.86,
    abyssCrestColor: 0x00f0ff,
    abyssMidColor: 0x9d00ff,
    abyssTroughColor: 0x110a28,
    abyssDeepSeaColor: 0x05050b,
    ringTopColors: [0x1c243a, 0x151a2e, 0x121628, 0x101324, 0x0e101f, 0x0c0e1b, 0x0a0c17, 0x0d0b1a],
    ringRimColors: [0xfcee0a, 0x00f0ff, 0x00d4ff, 0x5b6cff, 0x9d00ff, 0xd800ff, 0xff0088, 0xff0055],
    tileSideColor: 0x0f1120,
    tileRoughness: 0.28,
    tileMetalness: 0.78,
    rimRoughness: 0.16,
    rimMetalness: 0.85,
    tileEmissiveColor: 0x00f0ff,
    tileEmissiveIntensity: 0.78,
    rimEmissiveColor: 0x2b1e66,
    rimEmissiveIntensity: 0.95,
    skylineNeonColors: [0x00f0ff, 0xff0055, 0xfcee0a],
    warnStartColor: 0xfcee0a,
    warnEndColor: 0xff0055,
  },
  glacier_peaks: {
    id: 'glacier_peaks',
    name: 'Glacier Peaks',
    subtitle: 'Cryo-Cyber Aurora Frost Grid',
    vehicleLabel: 'Ice-Breakers',
    badgeColor: '#00FFCC',
    craftStyle: 'ice_breaker',
    tileTextureStyle: 'glacial_ice',
    zenithColor: 0x040914,
    midSkyColor: 0x0a1e38,
    horizonColor: 0x0e5478,
    sunsetGlowColor: 0x00ffcc,
    abyssMistColor: 0x0c3452,
    abyssDeepColor: 0x050b18,
    fogColor: 0x0b2238,
    fogDensity: 0.0024,
    backgroundColor: 0x07111e,
    sunDir: [0.55, 0.38, -0.74],
    sunColor: 0xd0f7ff,
    sunIntensity: 3.0,
    hemiSkyColor: 0x00f0ff,
    hemiGroundColor: 0x181448,
    hemiIntensity: 0.9,
    rimColor: 0x9d00ff,
    rimIntensity: 1.2,
    envIntensity: 0.86,
    abyssCrestColor: 0x00f0ff,
    abyssMidColor: 0x0f5680,
    abyssTroughColor: 0x0c1e38,
    abyssDeepSeaColor: 0x050b16,
    ringTopColors: [0x26445e, 0x1f3952, 0x193048, 0x15283e, 0x122236, 0x0f1d30, 0x0d1829, 0x0b1424],
    ringRimColors: [0x00ffcc, 0x00f0ff, 0x14d4ff, 0x38a6ff, 0x6c72ff, 0x9d00ff, 0x00f0ff, 0x00ffcc],
    tileSideColor: 0x112438,
    tileRoughness: 0.22,
    tileMetalness: 0.56,
    rimRoughness: 0.16,
    rimMetalness: 0.82,
    tileEmissiveColor: 0x00f0ff,
    tileEmissiveIntensity: 0.66,
    rimEmissiveColor: 0x0099cc,
    rimEmissiveIntensity: 0.82,
    skylineNeonColors: [0x00f0ff, 0x00ffcc, 0x9d00ff],
    warnStartColor: 0xfcee0a,
    warnEndColor: 0xff0055,
  },
  volcanic_forge: {
    id: 'volcanic_forge',
    name: 'Volcanic Forge',
    subtitle: 'Obsidian Magma Cyber-Foundry',
    vehicleLabel: 'Magma-Drifters',
    badgeColor: '#FF5500',
    craftStyle: 'magma_drifter',
    tileTextureStyle: 'volcanic_obsidian',
    zenithColor: 0x080408,
    midSkyColor: 0x24090c,
    horizonColor: 0x8f1a0e,
    sunsetGlowColor: 0xff6b00,
    abyssMistColor: 0x4f0e08,
    abyssDeepColor: 0x090304,
    fogColor: 0x240a0c,
    fogDensity: 0.0026,
    backgroundColor: 0x0c0406,
    sunDir: [0.45, 0.34, -0.82],
    sunColor: 0xff9a38,
    sunIntensity: 3.1,
    hemiSkyColor: 0xff6624,
    hemiGroundColor: 0x3b0812,
    hemiIntensity: 0.82,
    rimColor: 0xfcee0a,
    rimIntensity: 1.25,
    envIntensity: 0.72,
    abyssCrestColor: 0xfcee0a,
    abyssMidColor: 0xff3b00,
    abyssTroughColor: 0x260808,
    abyssDeepSeaColor: 0x0a0304,
    ringTopColors: [0x261d1e, 0x20181a, 0x1b1417, 0x171114, 0x140e12, 0x120c10, 0x100b0e, 0x150c0d],
    ringRimColors: [0xfcee0a, 0xffaa00, 0xff6b00, 0xff3300, 0xff0055, 0xff3300, 0xff6b00, 0xfcee0a],
    tileSideColor: 0x140d0e,
    tileRoughness: 0.56,
    tileMetalness: 0.48,
    rimRoughness: 0.22,
    rimMetalness: 0.86,
    tileEmissiveColor: 0xff4d00,
    tileEmissiveIntensity: 0.72,
    rimEmissiveColor: 0x882200,
    rimEmissiveIntensity: 0.88,
    skylineNeonColors: [0xff5500, 0xfcee0a, 0xff0055],
    warnStartColor: 0xfcee0a,
    warnEndColor: 0xff0044,
  },
  sky_colosseum: {
    id: 'sky_colosseum',
    name: 'Sky Colosseum',
    subtitle: 'Neo-Roman Cyber-Gold Amphitheater',
    vehicleLabel: 'Aero-Chariots',
    badgeColor: '#FCEE0A',
    craftStyle: 'sky_chariot',
    tileTextureStyle: 'roman_stone',
    zenithColor: 0x060a1c,
    midSkyColor: 0x131d42,
    horizonColor: 0x3c2158,
    sunsetGlowColor: 0xfcee0a,
    abyssMistColor: 0x241842,
    abyssDeepColor: 0x070712,
    fogColor: 0x171632,
    fogDensity: 0.0022,
    backgroundColor: 0x090a18,
    sunDir: [0.72, 0.34, -0.6],
    sunColor: 0xffdf7e,
    sunIntensity: 3.35,
    hemiSkyColor: 0x38c8ff,
    hemiGroundColor: 0x361c3d,
    hemiIntensity: 0.78,
    rimColor: 0x00f0ff,
    rimIntensity: 1.05,
    envIntensity: 0.76,
    abyssCrestColor: 0xfcee0a,
    abyssMidColor: 0x62248a,
    abyssTroughColor: 0x161938,
    abyssDeepSeaColor: 0x070814,
    ringTopColors: [0x2a2838, 0x222130, 0x1d1c2b, 0x191826, 0x161522, 0x13121e, 0x10101a, 0x0e0d17],
    ringRimColors: [0xfcee0a, 0xffcc00, 0x00f0ff, 0x00c8ff, 0xfcee0a, 0x9d00ff, 0xff0055, 0xfcee0a],
    tileSideColor: 0x181826,
    tileRoughness: 0.48,
    tileMetalness: 0.46,
    rimRoughness: 0.2,
    rimMetalness: 0.88,
    tileEmissiveColor: 0xfcee0a,
    tileEmissiveIntensity: 0.52,
    rimEmissiveColor: 0x544408,
    rimEmissiveIntensity: 0.75,
    skylineNeonColors: [0xfcee0a, 0x00f0ff, 0xff0055],
    warnStartColor: 0xfcee0a,
    warnEndColor: 0xff0055,
  },
};

export const MAP_IDS: MapId[] = [
  'cyber_neon',
  'sunset_skycore',
  'glacier_peaks',
  'volcanic_forge',
  'sky_colosseum',
];

export const DEFAULT_LOBBY_MAP_ID: MapId = 'cyber_neon';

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
