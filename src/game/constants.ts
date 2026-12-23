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
] as const;

// Arena Geometry (axial hex grid)
export const ARENA_RINGS = 5; // radius 5 -> 91 hex tiles
export const HEX_RADIUS = 2.65; // outer radius of each hex tile
export const HEX_GAP = 0.14; // visual spacing between tiles
export const HEX_THICKNESS = 1.05;
export const ARENA_SURFACE_Y = 0;

// Timing
export const COUNTDOWN_SECONDS = 3;
export const SHRINK_INITIAL_DELAY_MS = 10500;
export const SHRINK_INTERVAL_MS = 9500;
export const TILE_WARNING_DURATION_MS = 3200;
export const POWERUP_SPAWN_INTERVAL_MS = 4600;
export const MAX_ACTIVE_POWERUPS = 5;
export const POWERUP_PICKUP_RADIUS = 2.45;

// Hover-Craft Physics
export const CRAFT_RADIUS = 1.18;
export const CRAFT_HOVER_HEIGHT = 0.78;
export const ACCEL_FORWARD = 34.0;
export const ACCEL_REVERSE = 20.0;
export const TURN_SPEED = 3.05;
export const MAX_SPEED_NORMAL = 16.5;
export const MAX_SPEED_BOOST = 27.5;
export const MAX_SPEED_SUPER_BOOST = 36.0;
export const BOOST_ACCEL_BONUS = 28.0;
export const LATERAL_GRIP = 4.6; // lower = more drift
export const LINEAR_DRAG = 1.45;
export const GRAVITY = 38.0;
export const FALL_ELIMINATION_Y = -12.5;
export const MAX_DAMAGE_PERCENT = 999;

// Stamina & Power-ups
export const STAMINA_DRAIN_PER_SEC = 44;
export const STAMINA_REGEN_PER_SEC = 26;
export const STAMINA_MIN_TO_BOOST = 8;
export const SUPER_BOOST_DURATION_MS = 5500;
export const SHIELD_DURATION_MS = 6000;
export const SHOCKWAVE_RADIUS = 15.5;
export const SHOCKWAVE_FORCE = 28.0;
export const SHOCKWAVE_DAMAGE = 22;
export const HIT_ATTRIBUTION_WINDOW_MS = 5000;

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
    color: '#00f5ff',
    description: 'Huge radial blast + 22% damage — launches high-% rivals off!',
  },
  super_boost: {
    label: 'Overdrive',
    shortLabel: 'OVERDRIVE',
    color: '#ffd000',
    description: '5.5s turbo ram, 2x knockback & 50% heavy armor',
  },
  shield: {
    label: 'Aegis Shield',
    shortLabel: 'SHIELD',
    color: '#00ffa6',
    description: '6s invulnerable dome — stops slides & bounces attackers!',
  },
};
