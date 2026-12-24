import type {
  ActiveArenaEvent,
  CraftKinematics,
  PowerUpOrb,
  SkykingZoneState,
} from '../types/game';
import type { HexArena } from './arena';
import type { InputState } from './input';
import { isRecoveryReady, isShieldActive } from './physics';

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

const EMPTY_INPUT: InputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  boost: false,
  usePowerUp: false,
  quickFlip: false,
};

/**
 * Upgraded Tactical AI Brain for SKYCRASH (No-Respawn Knockout) & SKYKING (Neon Zone Control):
 * - Multi-horizon look-ahead safety (0.24s, 0.52s, 0.82s) with active edge braking
 * - True Clutch Edge-Save Recovery (turns toward nearest safe inner tile & fires emergency burst)
 * - Outward Ring-Out Vector Targeting (approaches from inside high-damage / rim-hugging rivals!)
 * - Mid-round Arena Event awareness (rides Speed Rings/Jump Pads, dodges Bumper Pillars, contests Mega Drops)
 * - Dedicated SKYKING Zone Control brain (captures zone, knocks rivals out, pre-rotates to Next Zone, hunts Crown Leader!)
 */
export class BotBrain {
  private aggroBias: number;
  private wanderAngle: number;
  private nextWanderShift = 0;

  constructor(seed = Math.random()) {
    this.aggroBias = 0.78 + (seed % 0.48);
    this.wanderAngle = seed * Math.PI * 2;
  }

  private findSafestAnchor(bot: CraftKinematics, arena: HexArena): { x: number; z: number } {
    const intact = arena.getIntactTiles();
    if (intact.length === 0) return { x: 0, z: 0 };
    let best = intact[0];
    let bestScore = Infinity;
    for (let i = 0; i < intact.length; i++) {
      const t = intact[i];
      const dCenter = Math.hypot(t.x, t.z);
      const dBot = Math.hypot(t.x - bot.x, t.z - bot.z);
      const score = dCenter * 1.3 + dBot * 0.52;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return { x: best.x, z: best.z };
  }

  private evaluateHazard(
    bot: CraftKinematics,
    arena: HexArena,
    fx: number,
    fz: number,
    nowMs: number
  ): {
    curUnsafe: boolean;
    curCracked: boolean;
    aheadUnsafe: boolean;
    farAheadUnsafe: boolean;
    inDanger: boolean;
    outwardVel: number;
    safeRadius: number;
    distFromCenter: number;
  } {
    const curTile = arena.getTileAt(bot.x, bot.z);
    const curSupported = arena.isSupported(bot.x, bot.z);
    const distFromCenter = Math.hypot(bot.x, bot.z);
    const safeRadius = arena.getSafeRadiusEstimate();

    const speed = Math.hypot(bot.vx, bot.vz);
    const dirX = speed > 2.5 ? bot.vx / speed : fx;
    const dirZ = speed > 2.5 ? bot.vz / speed : fz;

    const p1x = bot.x + bot.vx * 0.24 + dirX * 2.8;
    const p1z = bot.z + bot.vz * 0.24 + dirZ * 2.8;
    const p2x = bot.x + bot.vx * 0.52 + dirX * 4.2;
    const p2z = bot.z + bot.vz * 0.52 + dirZ * 4.2;
    const p3x = bot.x + bot.vx * 0.82 + fx * 3.0;
    const p3z = bot.z + bot.vz * 0.82 + fz * 3.0;

    const t1 = arena.getTileAt(p1x, p1z);
    const t2 = arena.getTileAt(p2x, p2z);
    const t3 = arena.getTileAt(p3x, p3z);

    const isBad = (t: ReturnType<HexArena['getTileAt']>) =>
      !t || t.phase === 'shaking' || t.phase === 'falling' || t.phase === 'gone';
    const isNotIntact = (t: ReturnType<HexArena['getTileAt']>) => !t || t.phase !== 'intact';

    const curUnsafe = !curSupported || isBad(curTile);
    const curCracked = curTile?.phase === 'cracked';
    const aheadUnsafe = isBad(t1) || isNotIntact(t2);
    const farAheadUnsafe = isNotIntact(t3);

    const radialLen = distFromCenter || 1;
    const outwardVel = (bot.vx * bot.x + bot.vz * bot.z) / radialLen;

    const inDanger =
      curUnsafe ||
      curCracked ||
      aheadUnsafe ||
      (farAheadUnsafe && outwardVel > 5.5) ||
      distFromCenter > safeRadius * 0.85 ||
      (nowMs < bot.knockbackUntil && distFromCenter > safeRadius * 0.58 && outwardVel > 6);

    return {
      curUnsafe,
      curCracked,
      aheadUnsafe,
      farAheadUnsafe,
      inDanger,
      outwardVel,
      safeRadius,
      distFromCenter,
    };
  }

  private evaluateIncomingThreat(
    bot: CraftKinematics,
    allCrafts: CraftKinematics[],
    nowMs: number
  ): {
    incomingRam: boolean;
    nearbyCount: number;
    edgeVictimNearby: boolean;
    closestEnemy: CraftKinematics | null;
    closestEnemyDist: number;
  } {
    let incomingRam = false;
    let nearbyCount = 0;
    let edgeVictimNearby = false;
    let closestEnemy: CraftKinematics | null = null;
    let closestEnemyDist = Infinity;

    for (let i = 0; i < allCrafts.length; i++) {
      const other = allCrafts[i];
      if (other.id === bot.id || !other.alive) continue;
      const dx = bot.x - other.x;
      const dz = bot.z - other.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist < closestEnemyDist) {
        closestEnemyDist = dist;
        closestEnemy = other;
      }
      if (dist < 14.5) {
        nearbyCount++;
        if (other.damage >= 55 && !isShieldActive(other, nowMs)) {
          edgeVictimNearby = true;
        }
      }
      if (dist < 11.5) {
        const approachSpeed = (other.vx * dx + other.vz * dz) / dist;
        if (approachSpeed > 11.5 && (other.boosting || nowMs < other.superBoostUntil)) {
          incomingRam = true;
        }
      }
    }

    return { incomingRam, nearbyCount, edgeVictimNearby, closestEnemy, closestEnemyDist };
  }

  private pickBestPowerUpOrb(
    bot: CraftKinematics,
    orbs: PowerUpOrb[],
    arena: HexArena,
    maxDist: number,
    preferZoneAnchor?: { x: number; z: number }
  ): PowerUpOrb | null {
    if (bot.heldPowerUp || orbs.length === 0) return null;
    let chosen: PowerUpOrb | null = null;
    let bestScore = maxDist;

    for (let i = 0; i < orbs.length; i++) {
      const orb = orbs[i];
      const orbTile = arena.getTileAt(orb.x, orb.z);
      if (!orbTile || orbTile.phase !== 'intact') continue;

      let d = Math.hypot(orb.x - bot.x, orb.z - bot.z);
      if (preferZoneAnchor) {
        const dZone = Math.hypot(orb.x - preferZoneAnchor.x, orb.z - preferZoneAnchor.z);
        d += dZone * 0.35;
      }

      if (orb.type === 'repair' && bot.damage >= 42) {
        d *= 0.56;
      } else if (orb.type === 'shockwave' || orb.type === 'super_boost') {
        d *= 0.78;
      } else if (orb.type === 'shield' || orb.type === 'heavy_armor' || orb.type === 'anchor') {
        d *= bot.damage >= 50 ? 0.72 : 0.88;
      }

      if (d < bestScore) {
        bestScore = d;
        chosen = orb;
      }
    }
    return chosen;
  }

  private applyPillarAvoidance(
    bot: CraftKinematics,
    targetX: number,
    targetZ: number,
    arena: HexArena,
    activeEvent?: ActiveArenaEvent | null
  ): { x: number; z: number } {
    if (!activeEvent) {
      return { x: targetX, z: targetZ };
    }
    let tx = targetX;
    let tz = targetZ;

    if (activeEvent.type === 'bumper_pillars') {
      for (let i = 0; i < activeEvent.spots.length; i++) {
        const sp = activeEvent.spots[i];
        const dx = bot.x - sp.x;
        const dz = bot.z - sp.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        if (dist < 6.2) {
          // Steer tangentially around bumper pillars instead of bouncing off them
          tx += (dx / dist) * 5.2;
          tz += (dz / dist) * 5.2;
        }
      }
    } else if (activeEvent.type === 'jump_pads') {
      // Avoid launching off jump pads when facing outward toward the void!
      const fx = -Math.sin(bot.yaw);
      const fz = -Math.cos(bot.yaw);
      for (let i = 0; i < activeEvent.spots.length; i++) {
        const sp = activeEvent.spots[i];
        const dBotToPad = Math.hypot(sp.x - bot.x, sp.z - bot.z);
        const padRad = Math.hypot(sp.x, sp.z) || 1;
        const headingOutward = (fx * sp.x + fz * sp.z) / padRad > 0.22;
        if (dBotToPad < 6.5 && headingOutward) {
          // Nudge steering inward toward center to skirt the launch pad safely
          tx += (-sp.x / padRad) * 6.0;
          tz += (-sp.z / padRad) * 6.0;
        }
      }
    }

    if (tx !== targetX || tz !== targetZ) {
      const tile = arena.getTileAt(tx, tz);
      if (!arena.isSupported(tx, tz) || !tile || tile.phase === 'shaking' || tile.phase === 'falling') {
        if (arena.isSupported(targetX, targetZ)) {
          return { x: targetX, z: targetZ };
        }
        return this.findSafestAnchor(bot, arena);
      }
    }
    return { x: tx, z: tz };
  }

  /**
   * SKYCRASH Knockout AI: multi-point hazard safety, clutch edge-save recovery,
   * outward ring-out vector strikes, arena event tactics, and reactive power-ups.
   */
  public computeInput(
    bot: CraftKinematics,
    allCrafts: CraftKinematics[],
    orbs: PowerUpOrb[],
    arena: HexArena,
    nowMs: number,
    activeEvent?: ActiveArenaEvent | null
  ): InputState {
    if (!bot.alive) return EMPTY_INPUT;

    const fx = -Math.sin(bot.yaw);
    const fz = -Math.cos(bot.yaw);
    const hazard = this.evaluateHazard(bot, arena, fx, fz, nowMs);
    const threat = this.evaluateIncomingThreat(bot, allCrafts, nowMs);

    let targetX = 0;
    let targetZ = 0;
    let wantBoost = false;
    let wantQuickFlip = false;
    let usePowerUp = false;
    let linedUpForAttack = false;
    let selectedEnemy: CraftKinematics | null = null;
    let selectedEnemyDist = Infinity;

    const airborneFalling = !arena.isSupported(bot.x, bot.z) && bot.y < -0.15;

    if (hazard.inDanger) {
      const safe = this.findSafestAnchor(bot, arena);
      targetX = safe.x;
      targetZ = safe.z;

      const toSafeX = targetX - bot.x;
      const toSafeZ = targetZ - bot.z;
      const len = Math.hypot(toSafeX, toSafeZ) || 1;
      const align = (toSafeX / len) * fx + (toSafeZ / len) * fz;

      if (airborneFalling && isRecoveryReady(bot, nowMs)) {
        // Physics automatically biases airborne recovery inward even if knocked off backwards!
        wantBoost = true;
        wantQuickFlip = true;
      } else if ((hazard.curUnsafe || nowMs < bot.knockbackUntil) && align > 0.2 && isRecoveryReady(bot, nowMs)) {
        wantBoost = true;
        wantQuickFlip = true;
      } else if (align > 0.48 && bot.stamina > 18) {
        wantBoost = true;
      }
    } else {
      // 1. Check nearby power-up orbs (especially Repair when low Stability, or Mega Drop!)
      const orbSearchRadius =
        activeEvent?.type === 'mega_drop' ? 28 : bot.damage >= 55 ? 26 : 20;
      const chosenOrb = this.pickBestPowerUpOrb(bot, orbs, arena, orbSearchRadius);

      // 2. Opportunistically ride Speed Rings if right on our way
      let speedRingSpot: { x: number; z: number } | null = null;
      if (
        !chosenOrb &&
        activeEvent?.type === 'speed_rings' &&
        nowMs > bot.speedRingUntil &&
        activeEvent.spots.length > 0
      ) {
        let bestD = 12;
        for (const sp of activeEvent.spots) {
          const d = Math.hypot(sp.x - bot.x, sp.z - bot.z);
          if (d < bestD && Math.hypot(sp.x, sp.z) < hazard.safeRadius * 0.78) {
            bestD = d;
            speedRingSpot = sp;
          }
        }
      }

      // 3. Pick highest-value knockout target (high damage % + near rim + close)
      let bestTargetScore = Infinity;
      for (let i = 0; i < allCrafts.length; i++) {
        const other = allCrafts[i];
        if (other.id === bot.id || !other.alive) continue;
        const dist = Math.hypot(other.x - bot.x, other.z - bot.z);
        const enemyDistFromCenter = Math.hypot(other.x, other.z);
        const rimFactor = Math.min(1, enemyDistFromCenter / Math.max(8, hazard.safeRadius));
        const shieldPenalty = isShieldActive(other, nowMs) ? 18 : 0;
        const dmgBonus = Math.min(14, other.damage * 0.11);
        const score = dist - rimFactor * 9.5 - dmgBonus + shieldPenalty;
        if (score < bestTargetScore) {
          bestTargetScore = score;
          selectedEnemy = other;
          selectedEnemyDist = dist;
        }
      }

      if (chosenOrb) {
        targetX = chosenOrb.x;
        targetZ = chosenOrb.z;
      } else if (speedRingSpot) {
        targetX = speedRingSpot.x;
        targetZ = speedRingSpot.z;
      } else if (selectedEnemy) {
        // Outward Ring-Out Vector Targeting!
        // Compute a strike vector pointing radially OUTWARD from arena center through the victim.
        const leadX = selectedEnemy.x + selectedEnemy.vx * 0.22;
        const leadZ = selectedEnemy.z + selectedEnemy.vz * 0.22;
        const eRad = Math.hypot(leadX, leadZ);

        if (eRad > 4.0 && selectedEnemyDist > 5.5 && selectedEnemyDist < 24) {
          const outX = leadX / eRad;
          const outZ = leadZ / eRad;
          // Check whether bot is already inward of the victim (good angle to knock them outward)
          const botToEnemyX = leadX - bot.x;
          const botToEnemyZ = leadZ - bot.z;
          const bLen = Math.hypot(botToEnemyX, botToEnemyZ) || 1;
          const outwardAlign = (botToEnemyX / bLen) * outX + (botToEnemyZ / bLen) * outZ;

          if (outwardAlign < 0.35 && eRad > hazard.safeRadius * 0.45) {
            // Swing slightly inward first so our ram blasts them STRAIGHT off the rim!
            targetX = leadX - outX * 4.8;
            targetZ = leadZ - outZ * 4.8;
          } else {
            targetX = leadX + outX * 0.8;
            targetZ = leadZ + outZ * 0.8;
            linedUpForAttack = true;
          }
        } else {
          targetX = leadX;
          targetZ = leadZ;
          linedUpForAttack = true;
        }
      } else {
        if (nowMs > this.nextWanderShift) {
          this.wanderAngle += (Math.random() - 0.5) * 2.2;
          this.nextWanderShift = nowMs + 1500;
        }
        targetX = Math.cos(this.wanderAngle) * Math.min(11, hazard.safeRadius * 0.42);
        targetZ = Math.sin(this.wanderAngle) * Math.min(11, hazard.safeRadius * 0.42);
      }

      const avoided = this.applyPillarAvoidance(bot, targetX, targetZ, arena, activeEvent);
      targetX = avoided.x;
      targetZ = avoided.z;
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angleDiff = wrapAngle(desiredYaw - bot.yaw);

    const left = angleDiff > 0.12;
    const right = angleDiff < -0.12;

    // Active edge braking: brake & reverse cleanly when facing away from safety instead of stalling!
    const hurtlingOffEdge = hazard.aheadUnsafe && hazard.outwardVel > 6.5 && Math.abs(angleDiff) > 1.35;
    const forward = !hurtlingOffEdge && Math.abs(angleDiff) < 1.85;
    const backward =
      hurtlingOffEdge ||
      (hazard.inDanger && Math.abs(angleDiff) > 1.7) ||
      (!forward && !hazard.inDanger);

    // Smart offensive boost only when lined up AND target tile ahead is safe!
    if (
      !hazard.inDanger &&
      !hazard.farAheadUnsafe &&
      linedUpForAttack &&
      selectedEnemy &&
      selectedEnemyDist < 17.5 * this.aggroBias &&
      Math.abs(angleDiff) < 0.3 &&
      bot.stamina > 30 &&
      !isShieldActive(selectedEnemy, nowMs)
    ) {
      wantBoost = true;
    }

    // Reactive tactical power-up activation for all 6 relics
    if (bot.heldPowerUp) {
      if (bot.heldPowerUp === 'repair' && (bot.damage >= 35 || bot.stamina < 32)) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'shockwave' &&
        (threat.nearbyCount >= 2 ||
          (threat.closestEnemy &&
            threat.closestEnemyDist < 14.5 &&
            (threat.edgeVictimNearby ||
              Math.hypot(threat.closestEnemy.x, threat.closestEnemy.z) > hazard.safeRadius * 0.62 ||
              hazard.inDanger)))
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'shield' &&
        (threat.incomingRam ||
          nowMs < bot.knockbackUntil ||
          (hazard.inDanger && hazard.outwardVel > 6))
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'super_boost' &&
        !hazard.inDanger &&
        selectedEnemy &&
        selectedEnemyDist < 22 &&
        Math.abs(angleDiff) < 0.45
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'heavy_armor' &&
        (threat.incomingRam ||
          (threat.closestEnemy && threat.closestEnemyDist < 11.5) ||
          bot.damage >= 45)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'anchor' &&
        (nowMs < bot.knockbackUntil ||
          (hazard.inDanger && hazard.outwardVel > 5) ||
          threat.nearbyCount >= 2 ||
          (threat.closestEnemy && threat.closestEnemyDist < 10.5))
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
      quickFlip: wantQuickFlip,
    };
  }

  /**
   * SKYKING (Neon Zone Control) AI:
   * - Sprints to capture & defend the active Neon Zone (never flees outer zones unless tiles are actually unsafe)
   * - Knocks contesting rivals straight out of the zone / off the platform
   * - Pre-rotates toward Next Zone preview in the final 3.5s (unless scoring solo or closing out a win!)
   * - Hunts the Crown Leader for +18 Regicide bonus points when vulnerable!
   */
  public computeSkykingInput(
    bot: CraftKinematics,
    allCrafts: CraftKinematics[],
    orbs: PowerUpOrb[],
    arena: HexArena,
    zone: SkykingZoneState | null,
    leaderId: string | null,
    nowMs: number,
    nowEpoch: number,
    botScore = 0
  ): InputState {
    if (!bot.alive) return EMPTY_INPUT;

    const fx = -Math.sin(bot.yaw);
    const fz = -Math.cos(bot.yaw);
    const hazard = this.evaluateHazard(bot, arena, fx, fz, nowMs);
    const threat = this.evaluateIncomingThreat(bot, allCrafts, nowMs);

    let targetX = zone?.x ?? 0;
    let targetZ = zone?.z ?? 0;
    let wantBoost = false;
    let wantQuickFlip = false;
    let usePowerUp = false;

    const distToZone = zone ? Math.hypot(bot.x - zone.x, bot.z - zone.z) : 0;
    const inZone = Boolean(zone && distToZone <= zone.radius - 0.5);
    const msUntilShift = zone ? zone.rotatesAtEpoch - nowEpoch : 99999;

    // Inside an outer-ring zone, only trigger danger escape if tiles are genuinely unsafe or past 95% edge!
    const effectiveDanger = inZone
      ? hazard.curUnsafe ||
        hazard.curCracked ||
        hazard.aheadUnsafe ||
        hazard.distFromCenter > hazard.safeRadius * 0.95 ||
        (nowMs < bot.knockbackUntil && hazard.distFromCenter > hazard.safeRadius * 0.72 && hazard.outwardVel > 6.5)
      : hazard.inDanger;

    const airborneFalling = !arena.isSupported(bot.x, bot.z) && bot.y < -0.15;

    if (effectiveDanger) {
      const safe = this.findSafestAnchor(bot, arena);
      targetX = safe.x;
      targetZ = safe.z;
      const toSafeX = targetX - bot.x;
      const toSafeZ = targetZ - bot.z;
      const len = Math.hypot(toSafeX, toSafeZ) || 1;
      const align = (toSafeX / len) * fx + (toSafeZ / len) * fz;
      if (airborneFalling && isRecoveryReady(bot, nowMs)) {
        wantBoost = true;
        wantQuickFlip = true;
      } else if ((hazard.curUnsafe || nowMs < bot.knockbackUntil) && align > 0.2 && isRecoveryReady(bot, nowMs)) {
        wantBoost = true;
        wantQuickFlip = true;
      } else if (align > 0.45 && bot.stamina > 18) {
        wantBoost = true;
      }
    } else if (zone) {
      // Pre-rotate to Next Zone in the final 3.5s unless we are actively scoring uncontested OR near 100 pts!
      const holdingUncontested = inZone && !zone.contested;
      const closingOutWin = inZone && botScore >= 80;
      const shouldPreRotate =
        msUntilShift > 0 &&
        msUntilShift <= 3500 &&
        !holdingUncontested &&
        !closingOutWin &&
        !(zone.holderId === bot.id && !zone.contested);

      // Look for an orb right along our path
      const chosenOrb = this.pickBestPowerUpOrb(
        bot,
        orbs,
        arena,
        inZone ? 11 : 17,
        shouldPreRotate ? { x: zone.nextX, z: zone.nextZ } : { x: zone.x, z: zone.z }
      );

      // Find any enemy currently inside or contesting the active zone
      let zoneRival: CraftKinematics | null = null;
      let zoneRivalDist = Infinity;
      let crownLeader: CraftKinematics | null = null;
      for (let i = 0; i < allCrafts.length; i++) {
        const other = allCrafts[i];
        if (other.id === bot.id || !other.alive) continue;
        if (other.id === leaderId) crownLeader = other;
        const dFromZone = Math.hypot(other.x - zone.x, other.z - zone.z);
        if (dFromZone <= zone.radius + 3.5) {
          const dBot = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (dBot < zoneRivalDist) {
            zoneRivalDist = dBot;
            zoneRival = other;
          }
        }
      }

      if (shouldPreRotate) {
        targetX = zone.nextX;
        targetZ = zone.nextZ;
      } else if (chosenOrb && (!inZone || bot.damage >= 55)) {
        targetX = chosenOrb.x;
        targetZ = chosenOrb.z;
      } else if (inZone && zoneRival && !isShieldActive(zoneRival, nowMs)) {
        // Inside zone with a challenger -> ram them OUTWARD away from zone center!
        const rdx = zoneRival.x - zone.x;
        const rdz = zoneRival.z - zone.z;
        const rLen = Math.hypot(rdx, rdz) || 1;
        targetX = zoneRival.x + zoneRival.vx * 0.18 + (rdx / rLen) * 0.6;
        targetZ = zoneRival.z + zoneRival.vz * 0.18 + (rdz / rLen) * 0.6;
      } else if (
        !inZone &&
        crownLeader &&
        crownLeader.damage >= 50 &&
        Math.hypot(crownLeader.x - bot.x, crownLeader.z - bot.z) < 15 &&
        !isShieldActive(crownLeader, nowMs)
      ) {
        // Opportunistic Regicide hunt on a damaged Crown Leader!
        targetX = crownLeader.x + crownLeader.vx * 0.2;
        targetZ = crownLeader.z + crownLeader.vz * 0.2;
      } else if (inZone) {
        // Orbit gently near zone center keeping momentum ready to counter attackers
        if (nowMs > this.nextWanderShift) {
          this.wanderAngle += 1.45;
          this.nextWanderShift = nowMs + 1100;
        }
        targetX = zone.x + Math.cos(this.wanderAngle) * (zone.radius * 0.36);
        targetZ = zone.z + Math.sin(this.wanderAngle) * (zone.radius * 0.36);
      } else {
        // Sprint directly into the Neon Capture Zone!
        targetX = zone.x;
        targetZ = zone.z;
      }
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angleDiff = wrapAngle(desiredYaw - bot.yaw);

    const left = angleDiff > 0.12;
    const right = angleDiff < -0.12;
    const hurtlingOffEdge = hazard.aheadUnsafe && hazard.outwardVel > 6.5 && Math.abs(angleDiff) > 1.35;
    const forward = !hurtlingOffEdge && Math.abs(angleDiff) < 1.85;
    const backward =
      hurtlingOffEdge ||
      (effectiveDanger && Math.abs(angleDiff) > 1.7) ||
      (!forward && !effectiveDanger);

    // Boost to sprint into zone, pre-rotate, or knock a rival out of the zone!
    if (!effectiveDanger && !hazard.farAheadUnsafe && Math.abs(angleDiff) < 0.32) {
      if (!inZone && distToZone > 11 && bot.stamina > 30) {
        wantBoost = true;
      } else if (inZone && threat.closestEnemy && threat.closestEnemyDist < 11 && bot.stamina > 35) {
        wantBoost = true;
      }
    }

    // Zone-smart power-up activation!
    if (bot.heldPowerUp) {
      if (bot.heldPowerUp === 'repair' && (bot.damage >= 35 || bot.stamina < 30)) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'shockwave' &&
        ((inZone && threat.nearbyCount >= 1) || threat.nearbyCount >= 2)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'anchor' &&
        ((inZone && (zone?.contested || threat.nearbyCount >= 1)) || nowMs < bot.knockbackUntil)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'shield' &&
        (threat.incomingRam || (inZone && zone?.contested) || nowMs < bot.knockbackUntil)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'heavy_armor' &&
        (inZone || threat.incomingRam || bot.damage >= 40)
      ) {
        usePowerUp = true;
      } else if (
        bot.heldPowerUp === 'super_boost' &&
        (!inZone && distToZone > 14 ? Math.abs(angleDiff) < 0.35 : threat.nearbyCount >= 1)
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
      quickFlip: wantQuickFlip,
    };
  }
}
