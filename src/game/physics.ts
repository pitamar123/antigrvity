import type { CraftKinematics } from '../types/game';
import type { HexArena } from './arena';
import type { InputState } from './input';
import {
  ACCEL_FORWARD,
  ACCEL_REVERSE,
  BOOST_ACCEL_BONUS,
  CRAFT_HOVER_HEIGHT,
  CRAFT_RADIUS,
  FALL_ELIMINATION_Y,
  GRAVITY,
  HIT_ATTRIBUTION_WINDOW_MS,
  LATERAL_GRIP,
  LINEAR_DRAG,
  MAX_SPEED_BOOST,
  MAX_SPEED_NORMAL,
  MAX_SPEED_SUPER_BOOST,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_MIN_TO_BOOST,
  STAMINA_REGEN_PER_SEC,
  TURN_SPEED,
} from './constants';

export interface StepCraftResult {
  eliminatedNow: boolean;
  isGrounded: boolean;
}

export function createCraftKinematics(
  id: string,
  x: number,
  z: number,
  yaw: number
): CraftKinematics {
  return {
    id,
    x,
    y: CRAFT_HOVER_HEIGHT,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    roll: 0,
    stamina: 100,
    boosting: false,
    superBoostUntil: 0,
    shieldUntil: 0,
    heldPowerUp: null,
    alive: true,
    lastHitBy: null,
    lastHitAt: 0,
  };
}

export function isSuperBoostActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.superBoostUntil > nowMs;
}

export function isShieldActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.shieldUntil > nowMs;
}

export function stepCraftKinematics(
  craft: CraftKinematics,
  input: InputState,
  arena: HexArena,
  dt: number,
  nowMs: number,
  allowControls: boolean
): StepCraftResult {
  if (!craft.alive) {
    // Continue falling briefly for dramatic visual exit
    if (craft.y > -28) {
      craft.vy -= GRAVITY * dt;
      craft.x += craft.vx * dt;
      craft.y += craft.vy * dt;
      craft.z += craft.vz * dt;
      craft.pitch = Math.max(-1.2, craft.pitch - 2.4 * dt);
    }
    return { eliminatedNow: false, isGrounded: false };
  }

  const superBoost = isSuperBoostActive(craft, nowMs);
  if (superBoost) {
    craft.stamina = 100;
  }

  const supported = arena.isSupported(craft.x, craft.z);
  const isGrounded = supported && craft.y >= CRAFT_HOVER_HEIGHT - 0.6;

  // Steering
  let turnInput = 0;
  if (allowControls) {
    if (input.left) turnInput += 1;
    if (input.right) turnInput -= 1;
    if (input.steer !== undefined) turnInput += input.steer;
    turnInput = Math.max(-1, Math.min(1, turnInput));
  }

  const turnScale = isGrounded ? 1.0 : 0.35;
  craft.yaw += turnInput * TURN_SPEED * turnScale * dt;

  // Forward (-sin(yaw), -cos(yaw)) and Right (cos(yaw), -sin(yaw))
  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const rx = Math.cos(craft.yaw);
  const rz = -Math.sin(craft.yaw);

  // Boost logic
  const wantsBoost = allowControls && (input.boost || (superBoost && input.forward));
  let boostingNow = false;
  if (superBoost && allowControls) {
    boostingNow = input.boost || input.forward;
  } else if (wantsBoost) {
    if (craft.boosting && craft.stamina > 0.5) {
      boostingNow = true;
    } else if (!craft.boosting && craft.stamina >= STAMINA_MIN_TO_BOOST) {
      boostingNow = true;
    }
  }

  craft.boosting = boostingNow;
  if (boostingNow && !superBoost) {
    craft.stamina = Math.max(0, craft.stamina - STAMINA_DRAIN_PER_SEC * dt);
  } else if (!superBoost) {
    craft.stamina = Math.min(100, craft.stamina + STAMINA_REGEN_PER_SEC * dt);
  }

  // Thrust
  let thrust = 0;
  if (allowControls && isGrounded) {
    if (input.forward || boostingNow) {
      thrust = ACCEL_FORWARD + (boostingNow ? BOOST_ACCEL_BONUS : 0) + (superBoost ? 14 : 0);
    } else if (input.backward) {
      thrust = -ACCEL_REVERSE;
    }
  }

  craft.vx += fx * thrust * dt;
  craft.vz += fz * thrust * dt;

  // Arcade drift & drag when grounded
  if (isGrounded) {
    const vForward = craft.vx * fx + craft.vz * fz;
    const vLateral = craft.vx * rx + craft.vz * rz;

    const dampedForward = vForward * Math.exp(-LINEAR_DRAG * dt);
    // Slightly looser lateral grip while boosting for exciting power-slides
    const grip = boostingNow ? LATERAL_GRIP * 0.78 : LATERAL_GRIP;
    const dampedLateral = vLateral * Math.exp(-grip * dt);

    craft.vx = fx * dampedForward + rx * dampedLateral;
    craft.vz = fz * dampedForward + rz * dampedLateral;

    // Soft speed cap (allows knockback impulses above cap to decay naturally)
    const maxSpeed = superBoost
      ? MAX_SPEED_SUPER_BOOST
      : boostingNow
        ? MAX_SPEED_BOOST
        : MAX_SPEED_NORMAL;
    const speed = Math.hypot(craft.vx, craft.vz);
    if (speed > maxSpeed) {
      const excessDecay = Math.exp(-3.4 * dt);
      const targetSpeed = maxSpeed + (speed - maxSpeed) * excessDecay;
      const scale = targetSpeed / speed;
      craft.vx *= scale;
      craft.vz *= scale;
    }

    // Hover spring to target hover height
    craft.vy = 0;
    craft.y += (CRAFT_HOVER_HEIGHT - craft.y) * Math.min(1, 14 * dt);
  } else {
    // Airborne / falling off the platform
    craft.vy -= GRAVITY * dt;
    craft.y += craft.vy * dt;
    craft.vx *= Math.exp(-0.35 * dt);
    craft.vz *= Math.exp(-0.35 * dt);
  }

  craft.x += craft.vx * dt;
  craft.z += craft.vz * dt;

  // Visual banking & pitch
  const targetRoll = turnInput * (boostingNow ? 0.42 : 0.28);
  const targetPitch = !isGrounded
    ? -0.45
    : boostingNow
      ? 0.14
      : allowControls && input.backward
        ? -0.1
        : 0;
  craft.roll += (targetRoll - craft.roll) * Math.min(1, 11 * dt);
  craft.pitch += (targetPitch - craft.pitch) * Math.min(1, 10 * dt);

  // Clear expired hit attribution
  if (craft.lastHitBy && nowMs - craft.lastHitAt > HIT_ATTRIBUTION_WINDOW_MS) {
    craft.lastHitBy = null;
  }

  // Elimination check
  if (craft.y < FALL_ELIMINATION_Y) {
    craft.alive = false;
    craft.boosting = false;
    return { eliminatedNow: true, isGrounded: false };
  }

  return { eliminatedNow: false, isGrounded };
}

export interface CollisionOutcome {
  occurred: boolean;
  midX: number;
  midY: number;
  midZ: number;
  intensity: number;
  impulseOnA: { ix: number; iz: number };
  impulseOnB: { ix: number; iz: number };
}

export function resolveCraftCollision(
  a: CraftKinematics,
  b: CraftKinematics,
  nowMs: number,
  applyToA = true,
  applyToB = true
): CollisionOutcome {
  if (!a.alive || !b.alive || Math.abs(a.y - b.y) > 2.0) {
    return {
      occurred: false,
      midX: 0,
      midY: 0,
      midZ: 0,
      intensity: 0,
      impulseOnA: { ix: 0, iz: 0 },
      impulseOnB: { ix: 0, iz: 0 },
    };
  }

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  const minDist = CRAFT_RADIUS * 2;

  if (distSq >= minDist * minDist) {
    return {
      occurred: false,
      midX: 0,
      midY: 0,
      midZ: 0,
      intensity: 0,
      impulseOnA: { ix: 0, iz: 0 },
      impulseOnB: { ix: 0, iz: 0 },
    };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;

  // Separate overlap
  if (applyToA && applyToB) {
    a.x -= nx * overlap * 0.52;
    a.z -= nz * overlap * 0.52;
    b.x += nx * overlap * 0.52;
    b.z += nz * overlap * 0.52;
  } else if (applyToA) {
    a.x -= nx * overlap * 0.85;
    a.z -= nz * overlap * 0.85;
  } else if (applyToB) {
    b.x += nx * overlap * 0.85;
    b.z += nz * overlap * 0.85;
  }

  // Relative velocity along normal (positive means approaching)
  const relVx = a.vx - b.vx;
  const relVz = a.vz - b.vz;
  const approachSpeed = Math.max(0, relVx * nx + relVz * nz);

  const speedA = Math.hypot(a.vx, a.vz);
  const speedB = Math.hypot(b.vx, b.vz);

  const multA = isSuperBoostActive(a, nowMs) ? 2.75 : a.boosting ? 2.1 : 1.0;
  const multB = isSuperBoostActive(b, nowMs) ? 2.75 : b.boosting ? 2.1 : 1.0;

  const shieldA = isShieldActive(a, nowMs);
  const shieldB = isShieldActive(b, nowMs);

  // Directional knockback: boosting attacker sends victim flying!
  let forceOnB = (7.2 + approachSpeed * 0.92 + speedA * 0.36) * multA;
  let forceOnA = (7.2 + approachSpeed * 0.92 + speedB * 0.36) * multB;

  if (shieldB) {
    forceOnB = 0;
    forceOnA = Math.max(forceOnA, 11.5);
  }
  if (shieldA) {
    forceOnA = 0;
    forceOnB = Math.max(forceOnB, 11.5);
  }

  const impulseOnB = { ix: nx * forceOnB, iz: nz * forceOnB };
  const impulseOnA = { ix: -nx * forceOnA, iz: -nz * forceOnA };

  if (applyToA && forceOnA > 0) {
    a.vx += impulseOnA.ix;
    a.vz += impulseOnA.iz;
    a.lastHitBy = b.id;
    a.lastHitAt = nowMs;
  }
  if (applyToB && forceOnB > 0) {
    b.vx += impulseOnB.ix;
    b.vz += impulseOnB.iz;
    b.lastHitBy = a.id;
    b.lastHitAt = nowMs;
  }

  const intensity = Math.min(1.5, (approachSpeed + Math.max(forceOnA, forceOnB) * 0.45) / 22);

  return {
    occurred: true,
    midX: (a.x + b.x) * 0.5,
    midY: (a.y + b.y) * 0.5,
    midZ: (a.z + b.z) * 0.5,
    intensity,
    impulseOnA,
    impulseOnB,
  };
}
