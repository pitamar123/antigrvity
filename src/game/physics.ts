import type { CraftKinematics } from '../types/game';
import type { HexArena } from './arena';
import type { InputState } from './input';
import {
  ACCEL_FORWARD,
  ACCEL_REVERSE,
  ANCHOR_PULL_ACCEL,
  ANCHOR_PULL_RADIUS,
  BOOST_ACCEL_BONUS,
  CRAFT_HOVER_HEIGHT,
  CRAFT_RADIUS,
  FALL_ELIMINATION_Y,
  FLIP_DASH_STAMINA_COST,
  GRAVITY,
  HIT_ATTRIBUTION_WINDOW_MS,
  LATERAL_GRIP,
  LINEAR_DRAG,
  MAX_DAMAGE_PERCENT,
  MAX_SPEED_BOOST,
  MAX_SPEED_NORMAL,
  MAX_SPEED_SUPER_BOOST,
  RECOVERY_DASH_COOLDOWN_MS,
  RECOVERY_DASH_IMPULSE,
  RECOVERY_DASH_LIFT_VY,
  RECOVERY_DASH_STAMINA_COST,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_MIN_TO_BOOST,
  STAMINA_REGEN_PER_SEC,
  TURN_SPEED,
} from './constants';

export interface StepCraftResult {
  eliminatedNow: boolean;
  isGrounded: boolean;
  recoveryTriggered: boolean;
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
    damage: 0,
    knockbackUntil: 0,
    boosting: false,
    superBoostUntil: 0,
    shieldUntil: 0,
    heavyArmorUntil: 0,
    anchorUntil: 0,
    recoveryCooldownUntil: 0,
    flipDashUntil: 0,
    flipCooldownUntil: 0,
    speedRingUntil: 0,
    heldPowerUp: null,
    alive: true,
    lastHitBy: null,
    lastHitAt: 0,
  };
}

/**
 * Hull Stability meter (100% -> 0%) derived from Smash-style damage %.
 * 0% dmg = 100% Stability (rock-solid); 150% dmg = 0% Stability (critical launch danger!).
 */
export function computeStability(damage: number): number {
  return Math.max(0, Math.min(100, Math.round(100 - (Math.max(0, damage) / 150) * 100)));
}

export function isSuperBoostActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.superBoostUntil > nowMs;
}

export function isShieldActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.shieldUntil > nowMs;
}

export function isHeavyArmorActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.heavyArmorUntil > nowMs;
}

export function isAnchorActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.anchorUntil > nowMs;
}

export function isRecoveryReady(craft: CraftKinematics, nowMs: number): boolean {
  return craft.recoveryCooldownUntil <= nowMs && craft.stamina >= RECOVERY_DASH_STAMINA_COST;
}

export function isFlipDashActive(craft: CraftKinematics, nowMs: number): boolean {
  return craft.flipDashUntil > nowMs;
}

export function isFlipReady(craft: CraftKinematics, nowMs: number): boolean {
  return craft.flipCooldownUntil <= nowMs && craft.stamina >= FLIP_DASH_STAMINA_COST;
}

/**
 * Anti-one-shot Smash-style knockback scaling curve for long, tactical SKYCRASH duels:
 * - 0%   (100% Stability) -> 0.34x (solid duels, zero cheap early one-shots!)
 * - 50%  (67% Stability)  -> 0.94x (real spacing pressure)
 * - 100% (33% Stability)  -> 1.54x (serious Ring Out threat near outer rings)
 * - 150% (0% Stability)   -> 2.14x (explosive cross-arena launches)
 */
export function getDamageKnockbackMultiplier(damage: number): number {
  return 0.34 + (Math.max(0, damage) / 100) * 1.2;
}

export interface AppliedHitResult {
  blocked: boolean;
  damageAdded: number;
  appliedForce: number;
}

/**
 * Applies a Smash-style damage & knockback hit to a craft.
 * Respects Aegis Shield (100% block), Magnet Anchor (80% KB resist),
 * Titan Armor (70% KB & dmg resist), and Turbo Overdrive (50% KB & dmg resist).
 */
export function applySmashHit(
  victim: CraftKinematics,
  dirX: number,
  dirZ: number,
  baseForce: number,
  rawDamage: number,
  attackerId: string | null,
  nowMs: number,
  bonusLiftVy = 0,
  matchKbMult = 1.0,
  matchDmgMult = 1.0
): AppliedHitResult {
  if (!victim.alive || isShieldActive(victim, nowMs)) {
    return { blocked: true, damageAdded: 0, appliedForce: 0 };
  }

  let kbScale = matchKbMult;
  let dmgScale = matchDmgMult;

  if (isAnchorActive(victim, nowMs)) {
    kbScale *= 0.2;
    dmgScale *= 0.75;
  }
  if (isHeavyArmorActive(victim, nowMs)) {
    kbScale *= 0.3;
    dmgScale *= 0.3;
  }
  if (isSuperBoostActive(victim, nowMs)) {
    kbScale *= 0.5;
    dmgScale *= 0.5;
  }

  const damageAdded = Math.max(0, Math.round(rawDamage * dmgScale));
  victim.damage = Math.min(MAX_DAMAGE_PERCENT, victim.damage + damageAdded);

  // Like Smash Bros, knockback scales off post-hit damage %
  const scaledForce = baseForce * getDamageKnockbackMultiplier(victim.damage) * kbScale;
  const len = Math.hypot(dirX, dirZ) || 1;
  const nx = dirX / len;
  const nz = dirZ / len;

  victim.vx += nx * scaledForce;
  victim.vz += nz * scaledForce;

  // Big hits visibly pop the craft into the air
  const autoLift = scaledForce >= 26 ? Math.min(8.5, (scaledForce - 22) * 0.22) : 0;
  const lift = Math.max(autoLift, bonusLiftVy * kbScale);
  if (lift > 0.2) {
    victim.vy = Math.max(victim.vy, lift);
  }

  // Hitstun window keeps knockback velocity from being instantly eaten by lateral grip
  const stunMs = Math.min(780, Math.max(160, scaledForce * 14.5));
  victim.knockbackUntil = Math.max(victim.knockbackUntil, nowMs + stunMs);

  if (attackerId && attackerId !== victim.id) {
    victim.lastHitBy = attackerId;
    victim.lastHitAt = nowMs;
  }

  return {
    blocked: false,
    damageAdded,
    appliedForce: scaledForce,
  };
}

/**
 * Applies magnetic gravity vortex pull from an anchored craft onto a nearby rival.
 */
export function applyAnchorPull(
  target: CraftKinematics,
  anchorOwner: CraftKinematics,
  dt: number,
  nowMs: number
): void {
  if (
    !target.alive ||
    !anchorOwner.alive ||
    target.id === anchorOwner.id ||
    !isAnchorActive(anchorOwner, nowMs) ||
    isShieldActive(target, nowMs)
  ) {
    return;
  }
  const dx = anchorOwner.x - target.x;
  const dz = anchorOwner.z - target.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.6 || dist > ANCHOR_PULL_RADIUS) return;

  const falloff = 1 - dist / ANCHOR_PULL_RADIUS;
  const resist = isAnchorActive(target, nowMs)
    ? 0.25
    : isHeavyArmorActive(target, nowMs)
      ? 0.55
      : 1.0;
  const pull = ANCHOR_PULL_ACCEL * (0.45 + falloff * 0.85) * resist * dt;
  target.vx += (dx / dist) * pull;
  target.vz += (dz / dist) * pull;
  target.lastHitBy = anchorOwner.id;
  target.lastHitAt = nowMs;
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
    return { eliminatedNow: false, isGrounded: false, recoveryTriggered: false };
  }

  const superBoost = isSuperBoostActive(craft, nowMs);
  const speedRingActive = craft.speedRingUntil > nowMs;
  let inKnockback = nowMs < craft.knockbackUntil;

  if (superBoost) {
    craft.stamina = 100;
  }

  const supported = arena.isSupported(craft.x, craft.z);
  const isGrounded = supported && craft.y >= CRAFT_HOVER_HEIGHT - 0.6;

  // Steering (reduced during heavy knockback hitstun for Smash-style DI recovery)
  let turnInput = 0;
  if (allowControls) {
    if (input.left) turnInput += 1;
    if (input.right) turnInput -= 1;
    if (input.steer !== undefined) turnInput += input.steer;
    turnInput = Math.max(-1, Math.min(1, turnInput));
  }

  const turnScale = !isGrounded ? 0.8 : inKnockback ? 0.65 : 1.0;
  craft.yaw += turnInput * TURN_SPEED * turnScale * dt;

  // Forward (-sin(yaw), -cos(yaw)) and Right (cos(yaw), -sin(yaw))
  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const rx = Math.cos(craft.yaw);
  const rz = -Math.sin(craft.yaw);

  // Clutch Edge-Save Emergency Thruster Burst:
  // Triggered when airborne past the rim (down to y > -6.5), OR during knockback near/heading off the edge
  // (or anytime during knockback via explicit Quick-Flip Q/F / mobile SAVE button).
  let recoveryTriggered = false;
  const projectedUnsafe =
    inKnockback &&
    (!arena.isSupported(craft.x + craft.vx * 0.35, craft.z + craft.vz * 0.35) ||
      Math.hypot(craft.x, craft.z) > arena.getSafeRadiusEstimate() * 0.75);
  const canRecover =
    (!isGrounded && craft.y > -6.5) ||
    projectedUnsafe ||
    (input.quickFlip && inKnockback);
  const wantsRecovery = allowControls && (input.boost || input.quickFlip);
  if (
    wantsRecovery &&
    canRecover &&
    craft.stamina >= RECOVERY_DASH_STAMINA_COST &&
    nowMs >= craft.recoveryCooldownUntil
  ) {
    craft.knockbackUntil = 0;
    inKnockback = false;
    // If falling off the rim, steer strongly back toward center even if knocked off backwards!
    const distFromCenter = Math.hypot(craft.x, craft.z) || 1;
    const toCenterX = -craft.x / distFromCenter;
    const toCenterZ = -craft.z / distFromCenter;
    const dotCenter = fx * toCenterX + fz * toCenterZ;
    const inwardWeight = dotCenter < 0.2 ? 0.72 : 0.35;
    const lungeX = !isGrounded ? fx * (1 - inwardWeight) + toCenterX * inwardWeight : fx;
    const lungeZ = !isGrounded ? fz * (1 - inwardWeight) + toCenterZ * inwardWeight : fz;
    const lLen = Math.hypot(lungeX, lungeZ) || 1;

    // Air-brake: cancel most outward velocity before applying emergency thruster impulse
    craft.vx = craft.vx * 0.18 + (lungeX / lLen) * RECOVERY_DASH_IMPULSE;
    craft.vz = craft.vz * 0.18 + (lungeZ / lLen) * RECOVERY_DASH_IMPULSE;
    if (!isGrounded) {
      craft.vy = Math.max(craft.vy * 0.2, RECOVERY_DASH_LIFT_VY);
    }
    craft.stamina = Math.max(0, craft.stamina - RECOVERY_DASH_STAMINA_COST);
    craft.recoveryCooldownUntil = nowMs + RECOVERY_DASH_COOLDOWN_MS;
    recoveryTriggered = true;
  }

  // Boost logic
  const wantsBoost = allowControls && (input.boost || (superBoost && !input.backward));
  let boostingNow = false;
  if (superBoost && allowControls) {
    boostingNow = !input.backward;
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
    const controlMult = inKnockback ? 0.38 : 1.0;
    if (input.forward || boostingNow) {
      thrust =
        (ACCEL_FORWARD +
          (boostingNow ? BOOST_ACCEL_BONUS : 0) +
          (superBoost ? 22 : 0) +
          (speedRingActive ? 16 : 0)) *
        controlMult;
    } else if (input.backward) {
      thrust = -ACCEL_REVERSE * controlMult;
    }
  }

  craft.vx += fx * thrust * dt;
  craft.vz += fz * thrust * dt;

  // Arcade drift & drag when grounded
  if (isGrounded) {
    if (inKnockback) {
      // During knockback hitstun, let momentum slide cleanly across the arena without snapping to grip
      const kbDrag = Math.exp(-1.55 * dt);
      craft.vx *= kbDrag;
      craft.vz *= kbDrag;
    } else {
      const vForward = craft.vx * fx + craft.vz * fz;
      const vLateral = craft.vx * rx + craft.vz * rz;

      const dampedForward = vForward * Math.exp(-LINEAR_DRAG * dt);
      // Slightly looser lateral grip while boosting for exciting power-slides
      const grip = boostingNow ? LATERAL_GRIP * 0.78 : LATERAL_GRIP;
      const dampedLateral = vLateral * Math.exp(-grip * dt);

      craft.vx = fx * dampedForward + rx * dampedLateral;
      craft.vz = fz * dampedForward + rz * dampedLateral;

      // Soft speed cap (only applies outside knockback hitstun)
      const baseMax = superBoost
        ? MAX_SPEED_SUPER_BOOST
        : boostingNow
          ? MAX_SPEED_BOOST
          : MAX_SPEED_NORMAL;
      const maxSpeed = baseMax + (speedRingActive ? 7.5 : 0);
      const speed = Math.hypot(craft.vx, craft.vz);
      if (speed > maxSpeed) {
        const excessDecay = Math.exp(-3.4 * dt);
        const targetSpeed = maxSpeed + (speed - maxSpeed) * excessDecay;
        const scale = targetSpeed / speed;
        craft.vx *= scale;
        craft.vz *= scale;
      }
    }

    // Vertical arc if popped into the air by a big hit, otherwise smooth hover spring
    if (craft.vy > 0.05 || craft.y > CRAFT_HOVER_HEIGHT + 0.08) {
      craft.vy -= GRAVITY * dt;
      craft.y += craft.vy * dt;
      if (craft.y <= CRAFT_HOVER_HEIGHT) {
        craft.y = CRAFT_HOVER_HEIGHT;
        craft.vy = 0;
      }
    } else {
      craft.vy = 0;
      craft.y += (CRAFT_HOVER_HEIGHT - craft.y) * Math.min(1, 14 * dt);
    }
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
    return { eliminatedNow: true, isGrounded: false, recoveryTriggered };
  }

  return { eliminatedNow: false, isGrounded, recoveryTriggered };
}

export interface VictimCollisionOutcome {
  occurred: boolean;
  midX: number;
  midY: number;
  midZ: number;
  intensity: number;
  blockedByShield: boolean;
  reflectedByAttackerShield: boolean;
  damageAdded: number;
  appliedForce: number;
}

interface ImpactSpec {
  dirX: number;
  dirZ: number;
  baseForce: number;
  rawDamage: number;
  reflectedByAttackerShield: boolean;
}

function computeImpactSpec(
  victim: CraftKinematics,
  attacker: CraftKinematics,
  nxAttackerToVictim: number,
  nzAttackerToVictim: number,
  nowMs: number
): ImpactSpec {
  // Positive approachSpeed means attacker and victim are closing into each other
  const relVx = attacker.vx - victim.vx;
  const relVz = attacker.vz - victim.vz;
  const approachSpeed = Math.max(0, relVx * nxAttackerToVictim + relVz * nzAttackerToVictim);
  const attackerSpeed = Math.hypot(attacker.vx, attacker.vz);

  // If attacker has Aegis Shield active, ramming into them triggers a violent Counter-Bounce!
  if (isShieldActive(attacker, nowMs)) {
    return {
      dirX: nxAttackerToVictim,
      dirZ: nzAttackerToVictim,
      baseForce: 24.0 + approachSpeed * 0.45,
      rawDamage: 15,
      reflectedByAttackerShield: true,
    };
  }

  const attackerSuper = isSuperBoostActive(attacker, nowMs);
  const attackerHeavy = isHeavyArmorActive(attacker, nowMs);
  const attackMult =
    (attackerSuper ? 2.15 : attacker.boosting ? 1.55 : 1.0) * (attackerHeavy ? 1.45 : 1.0);

  const baseForce = (6.0 + approachSpeed * 0.56 + attackerSpeed * 0.22) * attackMult;
  const rawDamage = Math.min(
    45,
    5 +
      approachSpeed * 0.42 +
      (attackerSuper ? 18 : attacker.boosting ? 8 : 0) +
      (attackerHeavy ? 7 : 0)
  );

  return {
    dirX: nxAttackerToVictim,
    dirZ: nzAttackerToVictim,
    baseForce,
    rawDamage,
    reflectedByAttackerShield: false,
  };
}

/**
 * Victim-centric collision resolution used in multiplayer so each client applies
 * physics & Smash damage % cleanly to its own craft with zero double-impulses.
 */
export function resolveCollisionOnVictim(
  victim: CraftKinematics,
  attacker: CraftKinematics,
  nowMs: number,
  matchKbMult = 1.0,
  matchDmgMult = 1.0
): VictimCollisionOutcome {
  if (!victim.alive || !attacker.alive || Math.abs(victim.y - attacker.y) > 2.4) {
    return {
      occurred: false,
      midX: 0,
      midY: 0,
      midZ: 0,
      intensity: 0,
      blockedByShield: false,
      reflectedByAttackerShield: false,
      damageAdded: 0,
      appliedForce: 0,
    };
  }

  const dx = victim.x - attacker.x;
  const dz = victim.z - attacker.z;
  const distSq = dx * dx + dz * dz;
  const minDist = CRAFT_RADIUS * 2;

  if (distSq >= minDist * minDist) {
    return {
      occurred: false,
      midX: 0,
      midY: 0,
      midZ: 0,
      intensity: 0,
      blockedByShield: false,
      reflectedByAttackerShield: false,
      damageAdded: 0,
      appliedForce: 0,
    };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;

  // Push local victim cleanly out of overlap
  victim.x += nx * overlap * 0.85;
  victim.z += nz * overlap * 0.85;

  const spec = computeImpactSpec(victim, attacker, nx, nz, nowMs);
  const applied = applySmashHit(
    victim,
    spec.dirX,
    spec.dirZ,
    spec.baseForce,
    spec.rawDamage,
    attacker.id,
    nowMs,
    0,
    matchKbMult,
    matchDmgMult
  );

  const intensity = Math.min(1.6, Math.max(0.4, applied.appliedForce / 22));

  return {
    occurred: true,
    midX: (victim.x + attacker.x) * 0.5,
    midY: (victim.y + attacker.y) * 0.5,
    midZ: (victim.z + attacker.z) * 0.5,
    intensity,
    blockedByShield: applied.blocked,
    reflectedByAttackerShield: spec.reflectedByAttackerShield,
    damageAdded: applied.damageAdded,
    appliedForce: applied.appliedForce,
  };
}

export interface SoloPairCollisionOutcome {
  occurred: boolean;
  midX: number;
  midY: number;
  midZ: number;
  intensity: number;
  shieldClang: boolean;
}

/**
 * Symmetrical pair collision for Solo Practice / Bot Mode using the exact same
 * Smash damage & knockback model as multiplayer.
 */
export function resolveSoloPairCollision(
  a: CraftKinematics,
  b: CraftKinematics,
  nowMs: number,
  matchKbMult = 1.0,
  matchDmgMult = 1.0
): SoloPairCollisionOutcome {
  if (!a.alive || !b.alive || Math.abs(a.y - b.y) > 2.4) {
    return { occurred: false, midX: 0, midY: 0, midZ: 0, intensity: 0, shieldClang: false };
  }

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  const minDist = CRAFT_RADIUS * 2;

  if (distSq >= minDist * minDist) {
    return { occurred: false, midX: 0, midY: 0, midZ: 0, intensity: 0, shieldClang: false };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist; // a -> b
  const nz = dz / dist;
  const overlap = minDist - dist;

  a.x -= nx * overlap * 0.52;
  a.z -= nz * overlap * 0.52;
  b.x += nx * overlap * 0.52;
  b.z += nz * overlap * 0.52;

  // Compute both specs from pre-impulse velocities for fair symmetry
  const specOnB = computeImpactSpec(b, a, nx, nz, nowMs);
  const specOnA = computeImpactSpec(a, b, -nx, -nz, nowMs);

  const hitB = applySmashHit(
    b,
    specOnB.dirX,
    specOnB.dirZ,
    specOnB.baseForce,
    specOnB.rawDamage,
    a.id,
    nowMs,
    0,
    matchKbMult,
    matchDmgMult
  );
  const hitA = applySmashHit(
    a,
    specOnA.dirX,
    specOnA.dirZ,
    specOnA.baseForce,
    specOnA.rawDamage,
    b.id,
    nowMs,
    0,
    matchKbMult,
    matchDmgMult
  );

  const maxForce = Math.max(hitA.appliedForce, hitB.appliedForce);
  const intensity = Math.min(1.6, Math.max(0.45, maxForce / 22));
  const shieldClang =
    hitA.blocked ||
    hitB.blocked ||
    specOnA.reflectedByAttackerShield ||
    specOnB.reflectedByAttackerShield;

  return {
    occurred: true,
    midX: (a.x + b.x) * 0.5,
    midY: (a.y + b.y) * 0.5,
    midZ: (a.z + b.z) * 0.5,
    intensity,
    shieldClang,
  };
}
