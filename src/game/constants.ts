import type { PowerUpType } from '../types/game';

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

// Expanded Arena Geometry (axial hex grid: radius 7 -> 169 hex tiles for longer strategic matches!)
export const ARENA_RINGS = 7;
export const HEX_RADIUS = 2.65; // outer radius of each hex tile
export const HEX_GAP = 0.14; // visual spacing between tiles
export const HEX_THICKNESS = 1.05;
export const ARENA_SURFACE_Y = 0;

// Phased Match Timing (Calm Opening -> Outer Shrink -> Center Squeeze -> Sudden Death)
export const COUNTDOWN_SECONDS = 3;
export const SHRINK_INITIAL_DELAY_MS = 18000;
export const SHRINK_INTERVAL_MS = 13000;
export const TILE_WARNING_DURATION_MS = 4200;
export const POWERUP_SPAWN_INTERVAL_MS = 4200;
export const MAX_ACTIVE_POWERUPS = 6;
export const POWERUP_PICKUP_RADIUS = 2.5;

// Hover-Craft Physics
export const CRAFT_RADIUS = 1.18;
export const CRAFT_HOVER_HEIGHT = 0.78;
export const ACCEL_FORWARD = 35.0;
export const ACCEL_REVERSE = 21.0;
export const TURN_SPEED = 3.1;
export const MAX_SPEED_NORMAL = 17.0;
export const MAX_SPEED_BOOST = 28.0;
export const MAX_SPEED_SUPER_BOOST = 37.0;
export const BOOST_ACCEL_BONUS = 28.5;
export const LATERAL_GRIP = 4.7; // lower = more drift
export const LINEAR_DRAG = 1.45;
export const GRAVITY = 38.0;
export const FALL_ELIMINATION_Y = -14.0;
export const MAX_DAMAGE_PERCENT = 999;

// Stamina, Edge-Recovery Dash & Power-ups
export const STAMINA_DRAIN_PER_SEC = 42;
export const STAMINA_REGEN_PER_SEC = 28;
export const STAMINA_MIN_TO_BOOST = 8;
export const RECOVERY_DASH_COOLDOWN_MS = 3500;
export const RECOVERY_DASH_STAMINA_COST = 36;
export const RECOVERY_DASH_IMPULSE = 17.5;
export const RECOVERY_DASH_LIFT_VY = 7.8;

export const SUPER_BOOST_DURATION_MS = 5500;
export const SHIELD_DURATION_MS = 6000;
export const HEAVY_ARMOR_DURATION_MS = 8000;
export const ANCHOR_DURATION_MS = 6500;
export const ANCHOR_PULL_RADIUS = 13.5;
export const ANCHOR_PULL_ACCEL = 15.5;
export const SHOCKWAVE_RADIUS = 16.5;
export const SHOCKWAVE_FORCE = 28.5;
export const SHOCKWAVE_DAMAGE = 22;
export const HIT_ATTRIBUTION_WINDOW_MS = 5500;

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
    description: 'Massive radial blast + 22% dmg — launches high-% rivals off!',
  },
  super_boost: {
    label: 'Turbo Overdrive',
    shortLabel: 'TURBO',
    color: '#ffc42e',
    description: '5.5s hyper-speed ram, 2.15× knockback & 50% ramming armor',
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
    description: '8s juggernaut plating — 70% knockback resistance & +45% ram force',
  },
  anchor: {
    label: 'Magnet Anchor',
    shortLabel: 'ANCHOR',
    color: '#c06cff',
    description: '6.5s gravity anchor — resists knockback & pulls nearby rivals in!',
  },
};

// SKYBALL (3D Hover-Craft Rocket Soccer) Constants
export const SKYBALL_HALF_W = 24.0; // X half-width (total width 48)
export const SKYBALL_HALF_L = 36.0; // Z half-length (total length 72)
export const SKYBALL_CORNER_CHAMFER = 6.5; // angled 45-deg corners funnel crosses toward goal
export const SKYBALL_WALL_HEIGHT = 12.5;
export const SKYBALL_CEILING_Y = 20.0;
export const SKYBALL_GOAL_HALF_W = 7.8;
export const SKYBALL_GOAL_HEIGHT = 8.4;
export const SKYBALL_GOAL_DEPTH = 5.6;
export const SKYBALL_BALL_RADIUS = 2.05;
export const SKYBALL_MATCH_DURATION_MS = 180_000; // 3:00 regulation
export const SKYBALL_GOAL_CELEBRATION_MS = 2800;
export const SKYBALL_KICKOFF_SECONDS = 3;
export const SKYBALL_MAX_POWERUPS = 4;
export const SKYBALL_POWERUP_INTERVAL_MS = 6500;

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
