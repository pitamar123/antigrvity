import type { PowerUpType, SkycrashMatchScaling } from '../types/game';

export const MAX_PLAYERS = 10;
export const TRYSTERO_APP_ID = 'pitamar123-skycrash-arena-v1';

export const NEON_COLORS = [
  { name: 'Aegean Cyan', hex: '#14b8d4' },
  { name: 'Corsa Red', hex: '#d9323e' },
  { name: 'Imperial Gold', hex: '#e5a823' },
  { name: 'Emerald GT', hex: '#18b87a' },
  { name: 'Cobalt Blue', hex: '#2f74e8' },
  { name: 'Sunset Copper', hex: '#e3642b' },
  { name: 'Royal Amethyst', hex: '#884be6' },
  { name: 'Crimson Rose', hex: '#d43382' },
  { name: 'Racing Lime', hex: '#76c418' },
  { name: 'Pearl Silver', hex: '#cfd8e3' },
] as const;

export const BOT_ROSTER = [
  { nickname: 'Valkyrie', color: '#d9323e' },
  { nickname: 'Stratos', color: '#e5a823' },
  { nickname: 'Zephyr', color: '#18b87a' },
  { nickname: 'Helios', color: '#e3642b' },
  { nickname: 'Nebula', color: '#884be6' },
  { nickname: 'Orion', color: '#2f74e8' },
  { nickname: 'Aether', color: '#d43382' },
  { nickname: 'Kestrel', color: '#76c418' },
  { nickname: 'Titan', color: '#cfd8e3' },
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
    powerUpIntervalMs: Math.round(lerp(6_200, 3_100)),
    maxActivePowerUps: Math.round(lerp(4, 9)),
    arenaEventInitialDelayMs: Math.round(lerp(11_000, 18_500)),
    arenaEventIntervalMs: Math.round(lerp(19_000, 28_000)),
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
    color: '#1ad4f5',
    description: 'Massive radial blast — launches rivals & rockets the SKYBALL!',
  },
  super_boost: {
    label: 'Turbo Overdrive',
    shortLabel: 'TURBO',
    color: '#ffc42e',
    description: '5.5s hyper-speed ram, 2.1× knockback & 50% ramming armor',
  },
  shield: {
    label: 'Aegis Shield',
    shortLabel: 'SHIELD',
    color: '#18e09e',
    description: '6s invulnerable dome — stops slides & bounces attackers!',
  },
  heavy_armor: {
    label: 'Titan Armor',
    shortLabel: 'ARMOR',
    color: '#94a3b8',
    description: '8.5s juggernaut plating — 70% knockback resistance & +45% ram force',
  },
  anchor: {
    label: 'Heavy Anchor',
    shortLabel: 'ANCHOR',
    color: '#c06cff',
    description: '7s gravity anchor — 80% knockback resist & pulls nearby rivals in!',
  },
  repair: {
    label: 'Repair Orb',
    shortLabel: 'REPAIR',
    color: '#4ade80',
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
    hex: '#00e5ff',
    dark: '#0c3b4d',
  },
  orange: {
    name: 'Team Orange',
    short: 'ORANGE',
    hex: '#ff7a1a',
    dark: '#4d220a',
  },
} as const;
