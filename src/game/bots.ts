import type { CraftKinematics, PowerUpOrb } from '../types/game';
import type { HexArena } from './arena';
import type { InputState } from './input';
import { isShieldActive } from './physics';

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export class BotBrain {
  private aggroBias: number;
  private wanderAngle: number;
  private nextWanderShift = 0;

  constructor(seed = Math.random()) {
    this.aggroBias = 0.7 + (seed % 0.6);
    this.wanderAngle = seed * Math.PI * 2;
  }

  public computeInput(
    bot: CraftKinematics,
    allCrafts: CraftKinematics[],
    orbs: PowerUpOrb[],
    arena: HexArena,
    nowMs: number
  ): InputState {
    if (!bot.alive) {
      return {
        forward: false,
        backward: false,
        left: false,
        right: false,
        boost: false,
        usePowerUp: false,
        quickFlip: false,
      };
    }

    const fx = -Math.sin(bot.yaw);
    const fz = -Math.cos(bot.yaw);

    // Check current and look-ahead tile safety
    const curTile = arena.getTileAt(bot.x, bot.z);
    const lookX = bot.x + fx * 4.8 + bot.vx * 0.28;
    const lookZ = bot.z + fz * 4.8 + bot.vz * 0.28;
    const aheadTile = arena.getTileAt(lookX, lookZ);
    const distFromCenter = Math.hypot(bot.x, bot.z);
    const safeRadius = arena.getSafeRadiusEstimate();

    const curUnsafe = !curTile || curTile.phase === 'shaking' || curTile.phase === 'falling' || curTile.phase === 'gone';
    const curCracked = curTile?.phase === 'cracked';
    const aheadUnsafe = !aheadTile || aheadTile.phase !== 'intact';

    const inDanger =
      curUnsafe ||
      curCracked ||
      aheadUnsafe ||
      distFromCenter > safeRadius * 0.86;

    let targetX = 0;
    let targetZ = 0;
    let wantBoost = false;
    let usePowerUp = false;

    // Find closest living enemy
    let closestEnemy: CraftKinematics | null = null;
    let closestEnemyDist = Infinity;
    for (const other of allCrafts) {
      if (other.id === bot.id || !other.alive) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < closestEnemyDist) {
        closestEnemyDist = d;
        closestEnemy = other;
      }
    }

    if (inDanger) {
      // Steer toward center (or closest intact tile near center)
      targetX = 0;
      targetZ = 0;
      const intact = arena.getIntactTiles();
      if (intact.length > 0) {
        let best = intact[0];
        let bestScore = Infinity;
        for (const t of intact) {
          const dCenter = Math.hypot(t.x, t.z);
          const dBot = Math.hypot(t.x - bot.x, t.z - bot.z);
          const score = dCenter * 1.35 + dBot * 0.5;
          if (score < bestScore) {
            bestScore = score;
            best = t;
          }
        }
        targetX = best.x;
        targetZ = best.z;
      }
      // Boost or trigger Clutch Edge-Save Thruster Burst if facing roughly toward safety
      const toSafeX = targetX - bot.x;
      const toSafeZ = targetZ - bot.z;
      const len = Math.hypot(toSafeX, toSafeZ) || 1;
      const align = (toSafeX / len) * fx + (toSafeZ / len) * fz;
      const emergencyAirOrStun = curUnsafe || nowMs < bot.knockbackUntil;
      wantBoost =
        (align > 0.5 && bot.stamina > 20) ||
        (emergencyAirOrStun && align > 0.28 && bot.stamina >= 28);
    } else {
      // Check if an orb is close and bot has no held power-up (prioritize Repair if damaged!)
      let chosenOrb: PowerUpOrb | null = null;
      if (!bot.heldPowerUp && orbs.length > 0) {
        let bestScore = 22;
        for (const orb of orbs) {
          const orbTile = arena.getTileAt(orb.x, orb.z);
          if (!orbTile || orbTile.phase !== 'intact') continue;
          let d = Math.hypot(orb.x - bot.x, orb.z - bot.z);
          if (orb.type === 'repair' && bot.damage >= 45) {
            d *= 0.65; // actively hunt Repair Orbs when low Stability!
          }
          if (d < bestScore) {
            bestScore = d;
            chosenOrb = orb;
          }
        }
      }

      if (chosenOrb) {
        targetX = chosenOrb.x;
        targetZ = chosenOrb.z;
      } else if (closestEnemy) {
        // Lead target slightly
        targetX = closestEnemy.x + closestEnemy.vx * 0.24;
        targetZ = closestEnemy.z + closestEnemy.vz * 0.24;
      } else {
        if (nowMs > this.nextWanderShift) {
          this.wanderAngle += (Math.random() - 0.5) * 2.2;
          this.nextWanderShift = nowMs + 1600;
        }
        targetX = Math.cos(this.wanderAngle) * Math.min(12, safeRadius * 0.45);
        targetZ = Math.sin(this.wanderAngle) * Math.min(12, safeRadius * 0.45);
      }
    }

    // Desired yaw where forward is (-sin(yaw), -cos(yaw))
    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angleDiff = wrapAngle(desiredYaw - bot.yaw);

    const left = angleDiff > 0.14;
    const right = angleDiff < -0.14;
    const forward = Math.abs(angleDiff) < 1.85;
    const backward = !forward && !inDanger;

    // Offensive boost when lined up on an opponent
    if (
      !inDanger &&
      closestEnemy &&
      closestEnemyDist < 16.5 * this.aggroBias &&
      Math.abs(angleDiff) < 0.34 &&
      bot.stamina > 35 &&
      !isShieldActive(closestEnemy, nowMs)
    ) {
      wantBoost = true;
    }

    // Tactical power-up activation for all 6 relics
    if (bot.heldPowerUp) {
      if (bot.heldPowerUp === 'repair' && (bot.damage >= 35 || bot.stamina < 35)) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'shockwave' && closestEnemy && closestEnemyDist < 14.5) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'shield' &&
        (inDanger ||
          nowMs < bot.knockbackUntil ||
          (closestEnemy && closestEnemyDist < 8.0 && closestEnemy.boosting))
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'super_boost' &&
        !inDanger &&
        closestEnemy &&
        closestEnemyDist < 22
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'heavy_armor' &&
        ((closestEnemy && closestEnemyDist < 12.5) || bot.damage >= 40)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'anchor' &&
        (inDanger ||
          nowMs < bot.knockbackUntil ||
          (closestEnemy && closestEnemyDist < 11.5))
      ) {
        usePowerUp = true;
      }
    }

    return {
      forward,
      backward,
      left,
      right,
      boost: wantBoost,
      usePowerUp,
      quickFlip: false,
    };
  }
}
