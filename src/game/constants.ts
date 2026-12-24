import type { PowerUpType, SkycrashMatchScaling } from '../types/game';

export const MAX_PLAYERS = 10;
export const TRYSTERO_APP_ID = 'pitamar123-skycrash-arena-v1';

export const RGB_CHROMA_TOKEN = 'rgb-chroma';

export function isRgbChroma(color: string | null | undefined): boolean {
  return Boolean(color && color.toLowerCase() === RGB_CHROMA_TOKEN);
}

/**
 * Samples a vibrant, high-contrast Cyberpunk RGB rainbow hex string for a given time.
 */
export function sampleRgbChromaHex(elapsedSec: number, phaseOffset = 0): string {
  const h = ((elapsedSec * 0.24 + phaseOffset) % 1 + 1) % 1;
  const s = 1.0;
  const l = 0.54;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const r = Math.round(hue2rgb(h + 1 / 3) * 255);
  const g = Math.round(hue2rgb(h) * 255);
  const b = Math.round(hue2rgb(h - 1 / 3) * 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Returns a valid hex color for canvas / Three.js / text usage (resolving rgb-chroma smoothly).
 */
export function resolveNeonHex(color: string | null | undefined, elapsedSec = 0, phaseOffset = 0): string {
  if (!color) return '#00F0FF';
  if (isRgbChroma(color)) return sampleRgbChromaHex(elapsedSec, phaseOffset);
  return color;
}

/**
 * CSS background string for color swatches & roster badges (animated rainbow gradient for rgb-chroma).
 */
export function getNeonSwatchBackground(color: string): string {
  if (isRgbChroma(color)) {
    return 'conic-gradient(from 0deg, #FF0055, #FCEE0A, #39FF14, #00F0FF, #9D00FF, #FF0055)';
  }
  return color;
}

/**
 * Crisp readable text color for UI badges/kill-feed (maps rgb-chroma to electric cyan).
 */
export function getUiTextColor(color: string | null | undefined): string {
  if (!color) return '#00F0FF';
  if (isRgbChroma(color)) return '#FCEE0A';
  return color;
}

export const NEON_COLORS = [
  { name: 'RGB Chroma', hex: RGB_CHROMA_TOKEN },
  { name: 'Cyber Yellow', hex: '#FCEE0A' },
  { name: 'Electric Cyan', hex: '#00F0FF' },
  { name: 'Hot Magenta', hex: '#FF0055' },
  { name: 'Acid Purple', hex: '#9D00FF' },
  { name: 'Plasma Lime', hex: '#39FF14' },
  { name: 'Hyper Orange', hex: '#FF6B00' },
  { name: 'Neon Pink', hex: '#FF2EF5' },
  { name: 'Cobalt Pulse', hex: '#2B6CFF' },
  { name: 'Cyber Chrome', hex: '#E6F7FF' },
] as const;

export const BOT_ROSTER = [
  { nickname: 'Valkyrie', color: '#FF0055' },
  { nickname: 'Stratos', color: '#FCEE0A' },
  { nickname: 'Zephyr', color: '#00F0FF' },
  { nickname: 'Helios', color: '#FF6B00' },
  { nickname: 'Nebula', color: '#9D00FF' },
  { nickname: 'Orion', color: RGB_CHROMA_TOKEN },
  { nickname: 'Aether', color: '#FF2EF5' },
  { nickname: 'Kestrel', color: '#39FF14' },
  { nickname: 'Titan', color: '#2B6CFF' },
] as const;

// Dynamic SKYCRASH Hex Arena (pre-instanced up to 11 rings = 397 tiles; lobby default = 10 rings)
export const ARENA_MAX_RINGS = 11;
export const ARENA_RINGS = 10;
export const HEX_RADIUS = 2.65;
export const HEX_GAP = 0.14;
export const HEX_THICKNESS = 1.05;
export const ARENA_SURFACE_Y = 0;

// Baseline SKYCRASH Pacing (dynamically scaled by computeSkycrashScaling per participant count)
export const COUNTDOWN_SECONDS = 3;
export const SHRINK_INITIAL_DELAY_MS = 26_000;
export const SHRINK_INTERVAL_MS = 18_500;
export const TILE_WARNING_DURATION_MS = 7_500;
export const ARENA_EVENT_INITIAL_DELAY_MS = 16_000;
export const ARENA_EVENT_INTERVAL_MS = 25_000;
export const ARENA_EVENT_DURATION_MS = 14_000;
export const POWERUP_SPAWN_INTERVAL_MS = 4500;
export const MAX_ACTIVE_POWERUPS = 7;
export const POWERUP_PICKUP_RADIUS = 2.6;

/**
 * Dynamically scales SKYCRASH arena size, tile-cracking/collapse pacing,
 * Stability knockback resistance, and power-up / arena-event cadence
 * based on starting participant count (2..10 players or players + bots).
 */
export function computeSkycrashScaling(rawCount: number): SkycrashMatchScaling {
  const count = Math.max(1, Math.min(MAX_PLAYERS, Math.round(rawCount)));
  // Normalized 0..1 ramp from 2 players (tight fast duel) to 10 players (epic grand battle)
  const t = Math.max(0, Math.min(1, (count - 2) / 8));

  let arenaRings: number;
  let tierLabel: string;
  if (count <= 2) {
    arenaRings = 6; // 127 tiles — razor-tight duel arena
    tierLabel = 'Duel Arena';
  } else if (count === 3) {
    arenaRings = 7; // 169 tiles — 3-way duel
    tierLabel = 'Duel Arena';
  } else if (count <= 5) {
    arenaRings = 8; // 217 tiles — medium skirmish
    tierLabel = 'Skirmish Arena';
  } else if (count <= 7) {
    arenaRings = 9; // 271 tiles — large clash
    tierLabel = count === 6 ? 'Skirmish Arena' : 'Grand Arena';
  } else if (count <= 9) {
    arenaRings = 10; // 331 tiles — sprawling battle
    tierLabel = 'Grand Arena';
  } else {
    arenaRings = ARENA_MAX_RINGS; // 11 rings = 397 tiles — massive 10-pilot colosseum!
    tierLabel = 'Grand Arena';
  }

  const tileCount = 1 + 3 * arenaRings * (arenaRings + 1);
  const lerp = (a: number, b: number) => a + (b - a) * t;

  return {
    participantCount: count,
    tierLabel,
    arenaRings,
    tileCount,
    shrinkInitialDelayMs: Math.round(lerp(12_000, 35_000)),
    shrinkIntervalMs: Math.round(lerp(10_500, 22_500)),
    tileWarningDurationMs: Math.round(lerp(5_200, 8_800)),
    knockbackMult: Number(lerp(1.08, 0.78).toFixed(3)),
    damageMult: Number(lerp(1.12, 0.76).toFixed(3)),
    powerUpIntervalMs: Math.round(lerp(5_600, 1_850)),
    maxActivePowerUps: Math.round(lerp(3, 14)),
    arenaEventInitialDelayMs: Math.round(lerp(11_000, 18_500)),
    arenaEventIntervalMs: Math.round(lerp(19_000, 28_000)),
  };
}

/**
 * Scales SKYBALL power-up spawn cadence, active pad cap, and burst count
 * based on total participant count (2..10 players or players + bots).
 */
export function computeSkyballPowerUpScaling(rawCount: number): {
  maxActivePowerUps: number;
  powerUpIntervalMs: number;
  spawnBurst: number;
} {
  const count = Math.max(1, Math.min(MAX_PLAYERS, Math.round(rawCount)));
  const t = Math.max(0, Math.min(1, (count - 2) / 8));
  return {
    maxActivePowerUps: Math.round(2 + t * 6), // 2 (1v1) -> 5 (3v3) -> 8 (5v5)
    powerUpIntervalMs: Math.round(8_200 - t * 5_000), // 8.2s (1v1) -> 3.2s (5v5)
    spawnBurst: count >= 7 ? 2 : 1,
  };
}

// Hover-Craft Physics
export const CRAFT_RADIUS = 1.18;
export const CRAFT_HOVER_HEIGHT = 0.78;
export const ACCEL_FORWARD = 35.5;
export const ACCEL_REVERSE = 21.5;
export const TURN_SPEED = 3.15;
export const MAX_SPEED_NORMAL = 17.5;
export const MAX_SPEED_BOOST = 28.5;
export const MAX_SPEED_SUPER_BOOST = 38.0;
export const BOOST_ACCEL_BONUS = 29.0;
export const LATERAL_GRIP = 4.7;
export const LINEAR_DRAG = 1.45;
export const GRAVITY = 38.0;
export const FALL_ELIMINATION_Y = -15.5;
export const MAX_DAMAGE_PERCENT = 999;

// Stamina, Emergency Edge-Save Thruster & Quick Flip Power-Strike Dash
export const STAMINA_DRAIN_PER_SEC = 40;
export const STAMINA_REGEN_PER_SEC = 29;
export const STAMINA_MIN_TO_BOOST = 8;
export const RECOVERY_DASH_COOLDOWN_MS = 3800;
export const RECOVERY_DASH_STAMINA_COST = 28;
export const RECOVERY_DASH_IMPULSE = 21.5;
export const RECOVERY_DASH_LIFT_VY = 9.8;
export const FLIP_DASH_COOLDOWN_MS = 2100;
export const FLIP_DASH_STAMINA_COST = 22;
export const FLIP_DASH_DURATION_MS = 380;
export const FLIP_DASH_IMPULSE = 23.0;

export const SUPER_BOOST_DURATION_MS = 5500;
export const SHIELD_DURATION_MS = 6000;
export const HEAVY_ARMOR_DURATION_MS = 8500;
export const ANCHOR_DURATION_MS = 7000;
export const ANCHOR_PULL_RADIUS = 14.0;
export const ANCHOR_PULL_ACCEL = 15.5;
export const REPAIR_DAMAGE_REDUCTION = 45; // restores ~30% Hull Stability!
export const SHOCKWAVE_RADIUS = 17.5;
export const SHOCKWAVE_FORCE = 28.0;
export const SHOCKWAVE_DAMAGE = 20;
export const HIT_ATTRIBUTION_WINDOW_MS = 6500;

// Networking
export const POSE_BROADCAST_INTERVAL_MS = 50; // 20 Hz
export const INTERP_DELAY_MS = 75;

export const POWERUP_META: Record<
  PowerUpType,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  shockwave: {
    label: 'Shockwave',
    shortLabel: 'SHOCK',
    color: '#00F0FF',
    description: 'Massive radial blast — launches rivals & rockets the SKYBALL!',
  },
  super_boost: {
    label: 'Turbo Overdrive',
    shortLabel: 'TURBO',
    color: '#FCEE0A',
    description: '5.5s hyper-speed ram, 2.1× knockback & 50% ramming armor',
  },
  shield: {
    label: 'Aegis Shield',
    shortLabel: 'SHIELD',
    color: '#00FF9F',
    description: '6s invulnerable dome — stops slides & bounces attackers!',
  },
  heavy_armor: {
    label: 'Titan Armor',
    shortLabel: 'ARMOR',
    color: '#CBD5E1',
    description: '8.5s juggernaut plating — 70% knockback resistance & +45% ram force',
  },
  anchor: {
    label: 'Heavy Anchor',
    shortLabel: 'ANCHOR',
    color: '#9D00FF',
    description: '7s gravity anchor — 80% knockback resist & pulls nearby rivals in!',
  },
  repair: {
    label: 'Repair Orb',
    shortLabel: 'REPAIR',
    color: '#39FF14',
    description: 'Restores Hull Stability (-45% damage) & refills Boost to 100%!',
  },
};

// SKYBALL (1.5x Larger 3D Rocket Soccer Stadium!)
export const SKYBALL_HALF_W = 36.0; // X half-width (total width 72 — +50%!)
export const SKYBALL_HALF_L = 54.0; // Z half-length (total length 108 — +50%!)
export const SKYBALL_CORNER_RADIUS = 13.5; // Smoothly curved quarter-cylinder corner walls!
export const SKYBALL_WALL_HEIGHT = 18.0;
export const SKYBALL_CEILING_Y = 29.0;
export const SKYBALL_GOAL_HALF_W = 11.4; // +46% wider goal mouth
export const SKYBALL_GOAL_HEIGHT = 11.6;
export const SKYBALL_GOAL_DEPTH = 8.4;
export const SKYBALL_BALL_RADIUS = 2.65;
export const SKYBALL_MATCH_DURATION_MS = 300_000; // Default 5:00 regulation (5m / 7m option!)
export const SKYBALL_GOAL_CELEBRATION_MS = 2800; // Includes 2.0s dramatic slow-mo celebration!
export const SKYBALL_KICKOFF_SECONDS = 3;
export const SKYBALL_MAX_POWERUPS = 4;
export const SKYBALL_POWERUP_INTERVAL_MS = 7500;
export const SKYBALL_BIG_PAD_RESPAWN_MS = 9000;
export const SKYBALL_SMALL_PAD_RESPAWN_MS = 4500;

export const TEAM_COLORS = {
  cyan: {
    name: 'Team Cyan',
    short: 'CYAN',
    hex: '#00F0FF',
    dark: '#06202B',
  },
  orange: {
    name: 'Team Orange',
    short: 'ORANGE',
    hex: '#FF6B00',
    dark: '#381305',
  },
} as const;

// SKYKING (Neon Zone Control / King of the Hill)
export const SKYKING_TARGET_POINTS = 100;
export const SKYKING_MATCH_DURATION_MS = 180_000; // 3:00 intense zone battle
export const SKYKING_ZONE_DURATION_MS = 20_000; // Zone shifts every 20 seconds
export const SKYKING_ZONE_PREVIEW_MS = 4_500; // Next zone ghost beacon appears 4.5s early
export const SKYKING_ZONE_RADIUS = 10.5;
export const SKYKING_RESPAWN_MS = 2_500; // Fast 2.5s cyber-respawn!
export const SKYKING_SPAWN_SHIELD_MS = 1_800; // Brief invulnerability on respawn
export const SKYKING_KO_BONUS = 12; // Ring-out bonus points
export const SKYKING_REGICIDE_BONUS = 18; // Ring-out bonus for eliminating the #1 Crown Leader!
export const SKYKING_SOLO_PTS_PER_SEC = 15; // Solo hold rate inside Neon Zone
export const SKYKING_CONTESTED_PTS_PER_SEC = 7; // Contested trickle for each pilot inside zone

export function computeSkykingScaling(rawCount: number): {
  arenaRings: number;
  powerUpIntervalMs: number;
  maxActivePowerUps: number;
  spawnBurst: number;
} {
  const count = Math.max(1, Math.min(MAX_PLAYERS, Math.round(rawCount)));
  const t = Math.max(0, Math.min(1, (count - 2) / 8));
  const arenaRings = count <= 3 ? 7 : count <= 6 ? 8 : count <= 8 ? 9 : 10;
  return {
    arenaRings,
    powerUpIntervalMs: Math.round(5_200 - t * 3_200), // 5.2s (2p) -> 2.0s (10p)
    maxActivePowerUps: Math.round(3 + t * 9), // 3 -> 12 orbs
    spawnBurst: count >= 7 ? 2 : 1,
  };
}

