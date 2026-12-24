import * as THREE from 'three';
import type { BallState, CraftKinematics, PowerUpOrb, TeamId } from '../types/game';
import {
  ACCEL_FORWARD,
  ACCEL_REVERSE,
  BOOST_ACCEL_BONUS,
  CRAFT_HOVER_HEIGHT,
  CRAFT_RADIUS,
  FLIP_DASH_COOLDOWN_MS,
  FLIP_DASH_DURATION_MS,
  FLIP_DASH_IMPULSE,
  FLIP_DASH_STAMINA_COST,
  GRAVITY,
  LATERAL_GRIP,
  LINEAR_DRAG,
  MAX_SPEED_BOOST,
  MAX_SPEED_NORMAL,
  MAX_SPEED_SUPER_BOOST,
  SKYBALL_BALL_RADIUS,
  SKYBALL_CEILING_Y,
  SKYBALL_CORNER_RADIUS,
  SKYBALL_GOAL_DEPTH,
  SKYBALL_GOAL_HALF_W,
  SKYBALL_GOAL_HEIGHT,
  SKYBALL_HALF_L,
  SKYBALL_HALF_W,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_MIN_TO_BOOST,
  TEAM_COLORS,
  TURN_SPEED,
} from './constants';
import type { InputState } from './input';
import {
  isFlipDashActive,
  isFlipReady,
  isHeavyArmorActive,
  isShieldActive,
  isSuperBoostActive,
} from './physics';
import { SKYBALL_BOOST_PADS } from './stadium';
import { getContactShadowTexture } from './textures';

const BALL_GRAVITY = 25.5;
const BALL_FLOOR_RESTITUTION = 0.78;
const BALL_WALL_RESTITUTION = 0.86;
const BALL_MAX_SPEED = 62.0;

// Inner rectangle bounds before the 4 smooth quarter-circle corner arcs begin
const CORNER_INNER_X = SKYBALL_HALF_W - SKYBALL_CORNER_RADIUS;
const CORNER_INNER_Z = SKYBALL_HALF_L - SKYBALL_CORNER_RADIUS;

export function createInitialBall(): BallState {
  return {
    x: 0,
    y: SKYBALL_BALL_RADIUS + 0.05,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinZ: 0,
    lastTouchId: null,
    lastTouchTeam: null,
  };
}

function createEnergyBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark obsidian cyber-core shell with searing glowing neon hex seams
  ctx.fillStyle = '#0d101f';
  ctx.fillRect(0, 0, 512, 256);

  const cols = 8;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cw;
      const cy = (r + 0.5) * ch;
      const rad = Math.min(cw, ch) * 0.42;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = (r + c) % 2 === 0 ? '#181e36' : '#080912';
      ctx.fill();
      ctx.strokeStyle = (r + c) % 2 === 0 ? '#00F0FF' : '#FCEE0A';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  ctx.strokeStyle = '#FF0055';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Glowing 3D Cyberpunk RGB Energy Soccer Ball visual with spin, dual pulsing RGB/team
 * energy rings, altitude-aware ground shadow, and ground target beacon.
 */
export class SkyballVisual {
  public readonly group = new THREE.Group();
  private ballMesh: THREE.Mesh;
  private glowRingA: THREE.Mesh;
  private glowRingB: THREE.Mesh;
  private shadowMesh: THREE.Mesh;
  private groundBeacon: THREE.Mesh;

  private ballTex: THREE.CanvasTexture;
  private shellMat: THREE.MeshStandardMaterial;
  private ringMatA: THREE.MeshBasicMaterial;
  private ringMatB: THREE.MeshBasicMaterial;
  private beaconMat: THREE.MeshBasicMaterial;
  private shadowMat: THREE.MeshBasicMaterial;
  private rgbScratch = new THREE.Color();
  private rgbScratchB = new THREE.Color();
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private emissiveMultiplier = 1.0;

  constructor(scene: THREE.Scene) {
    this.ballTex = createEnergyBallTexture();

    const sphereGeo = this.trackGeo(new THREE.SphereGeometry(SKYBALL_BALL_RADIUS, 28, 20));
    this.shellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.ballTex,
        emissive: new THREE.Color('#00F0FF'),
        emissiveIntensity: 0.72,
        roughness: 0.16,
        metalness: 0.74,
      })
    );
    this.ballMesh = new THREE.Mesh(sphereGeo, this.shellMat);
    this.ballMesh.castShadow = true;
    this.group.add(this.ballMesh);

    this.ringMatA = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#00F0FF',
        transparent: true,
        opacity: 0.92,
      })
    );
    this.ringMatB = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FCEE0A',
        transparent: true,
        opacity: 0.88,
      })
    );
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(SKYBALL_BALL_RADIUS * 1.09, 0.11, 8, 36));
    this.glowRingA = new THREE.Mesh(ringGeo, this.ringMatA);
    this.glowRingB = new THREE.Mesh(ringGeo, this.ringMatB);
    this.glowRingB.rotation.x = Math.PI / 2;
    this.group.add(this.glowRingA, this.glowRingB);

    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    const shadowGeo = this.trackGeo(
      new THREE.PlaneGeometry(SKYBALL_BALL_RADIUS * 2.8, SKYBALL_BALL_RADIUS * 2.8)
    );
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowMesh.position.y = 0.04;

    this.beaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FCEE0A',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beaconGeo = this.trackGeo(
      new THREE.RingGeometry(SKYBALL_BALL_RADIUS * 0.8, SKYBALL_BALL_RADIUS * 1.1, 28)
    );
    beaconGeo.rotateX(-Math.PI / 2);
    this.groundBeacon = new THREE.Mesh(beaconGeo, this.beaconMat);
    this.groundBeacon.position.y = 0.06;

    this.group.add(this.shadowMesh, this.groundBeacon);
    this.group.visible = false;
    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public update(ball: BallState, dt: number, elapsedSec: number): void {
    if (!this.group.visible) return;
    this.group.position.set(ball.x, ball.y, ball.z);

    this.ballMesh.rotation.x += ball.spinX * dt;
    this.ballMesh.rotation.z += ball.spinZ * dt;

    // Animated pulsing RGB neon rings (neutral = full dual-phase RGB; team touch = high-voltage team neon + RGB secondary ring!)
    const hA = (elapsedSec * 0.35) % 1;
    const hB = (elapsedSec * 0.35 + 0.45) % 1;
    this.rgbScratch.setHSL(hA, 1.0, 0.56);
    this.rgbScratchB.setHSL(hB, 1.0, 0.56);

    if (ball.lastTouchTeam === 'cyan') {
      this.ringMatA.color.set(TEAM_COLORS.cyan.hex);
      this.ringMatB.color.copy(this.rgbScratch);
      this.beaconMat.color.set(TEAM_COLORS.cyan.hex);
      this.shellMat.emissive.set(TEAM_COLORS.cyan.hex);
    } else if (ball.lastTouchTeam === 'orange') {
      this.ringMatA.color.set(TEAM_COLORS.orange.hex);
      this.ringMatB.color.copy(this.rgbScratch);
      this.beaconMat.color.set(TEAM_COLORS.orange.hex);
      this.shellMat.emissive.set(TEAM_COLORS.orange.hex);
    } else {
      this.ringMatA.color.copy(this.rgbScratch);
      this.ringMatB.color.copy(this.rgbScratchB);
      this.beaconMat.color.copy(this.rgbScratch);
      this.shellMat.emissive.copy(this.rgbScratch);
    }

    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    const pulse = 0.86 + 0.18 * Math.sin(elapsedSec * 6.0);
    this.shellMat.emissiveIntensity =
      (0.55 + Math.min(1.25, speed / 28)) * pulse * this.emissiveMultiplier;

    this.glowRingA.rotation.y = elapsedSec * 2.6;
    this.glowRingA.rotation.x = Math.sin(elapsedSec * 1.8) * 0.48;
    this.glowRingB.rotation.z = -elapsedSec * 2.2;
    this.glowRingB.rotation.y = elapsedSec * 1.1;

    const heightAboveFloor = Math.max(0, ball.y - SKYBALL_BALL_RADIUS);
    this.shadowMesh.position.y = 0.04 - ball.y;
    this.groundBeacon.position.y = 0.06 - ball.y;

    const shadowScale = Math.max(0.4, 1.05 - heightAboveFloor * 0.035);
    this.shadowMesh.scale.setScalar(shadowScale);
    this.shadowMat.opacity = Math.max(0.18, 0.7 - heightAboveFloor * 0.03);

    const beaconScale = 1 + Math.min(0.75, heightAboveFloor * 0.05);
    this.groundBeacon.scale.setScalar(beaconScale);
    this.beaconMat.opacity = Math.min(0.92, 0.38 + heightAboveFloor * 0.055);
  }

  public dispose(): void {
    this.ballTex.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos = [];
    this.mats = [];
    this.group.clear();
  }
}

/**
 * Smooth quarter-circle corner collision so the ball and crafts curve effortlessly
 * around corners toward the goal instead of getting stuck in flat 90-degree corners.
 */
function resolveCircularCorner(
  obj: { x: number; y: number; z: number; vx: number; vy: number; vz: number },
  radius: number,
  restitution: number,
  allowBankLift: boolean
): boolean {
  const absX = Math.abs(obj.x);
  const absZ = Math.abs(obj.z);
  if (absX <= CORNER_INNER_X || absZ <= CORNER_INNER_Z) return false;

  const sx = obj.x >= 0 ? 1 : -1;
  const sz = obj.z >= 0 ? 1 : -1;
  const cx = sx * CORNER_INNER_X;
  const cz = sz * CORNER_INNER_Z;

  const dx = obj.x - cx;
  const dz = obj.z - cz;
  const dist = Math.hypot(dx, dz) || 0.0001;
  const maxR = SKYBALL_CORNER_RADIUS - radius;

  if (dist <= maxR) return false;

  // Inward radial unit normal pointing back toward corner arc center
  const nx = -dx / dist;
  const nz = -dz / dist;
  obj.x = cx + (dx / dist) * maxR;
  obj.z = cz + (dz / dist) * maxR;

  const vn = obj.vx * nx + obj.vz * nz;
  if (vn < 0) {
    // Reflect normal component while preserving 100% of tangential speed so the ball rolls smoothly along the curve!
    obj.vx -= (1 + restitution) * vn * nx;
    obj.vz -= (1 + restitution) * vn * nz;
    if (allowBankLift && obj.y < radius + 3.0 && -vn > 8) {
      obj.vy = Math.max(obj.vy, Math.min(7.5, -vn * 0.22));
    }
    return -vn > 14;
  }
  return false;
}

export interface BallStepResult {
  scoredBy: TeamId | null;
  bouncedHard: boolean;
  isTopCorner: boolean;
}

/**
 * Steps arcade soccer ball physics on the 1.5x stadium with smooth circular corners,
 * banked lower wall ramps, ceiling, goal pockets, and top-corner detection.
 */
export function stepBallPhysics(ball: BallState, dt: number): BallStepResult {
  let bouncedHard = false;

  ball.vy -= BALL_GRAVITY * dt;
  const airDrag = Math.exp(-0.18 * dt);
  ball.vx *= airDrag;
  ball.vz *= airDrag;

  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (speed > BALL_MAX_SPEED) {
    const s = BALL_MAX_SPEED / speed;
    ball.vx *= s;
    ball.vy *= s;
    ball.vz *= s;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Floor bounce & rolling traction
  const minY = SKYBALL_BALL_RADIUS;
  if (ball.y < minY) {
    ball.y = minY;
    if (ball.vy < -3.0) {
      ball.vy = -ball.vy * BALL_FLOOR_RESTITUTION;
      if (ball.vy > 10) bouncedHard = true;
    } else {
      ball.vy = 0;
    }
    const floorDrag = Math.exp(-0.4 * dt);
    ball.vx *= floorDrag;
    ball.vz *= floorDrag;
  }

  // Ceiling bounce
  const maxY = SKYBALL_CEILING_Y - SKYBALL_BALL_RADIUS;
  if (ball.y > maxY) {
    ball.y = maxY;
    if (ball.vy > 0) ball.vy = -ball.vy * 0.72;
  }

  // Smooth curved corners first
  if (resolveCircularCorner(ball, SKYBALL_BALL_RADIUS, BALL_WALL_RESTITUTION, true)) {
    bouncedHard = true;
  }

  // Side walls (+/- X) with subtle banked-ramp upward lift on fast low hits
  const maxX = SKYBALL_HALF_W - SKYBALL_BALL_RADIUS;
  if (ball.x > maxX) {
    ball.x = maxX;
    if (ball.vx > 0) {
      if (ball.vx > 14) bouncedHard = true;
      if (ball.y < SKYBALL_BALL_RADIUS + 2.8 && ball.vx > 10) {
        ball.vy = Math.max(ball.vy, Math.min(6.5, ball.vx * 0.2));
      }
      ball.vx = -ball.vx * BALL_WALL_RESTITUTION;
    }
  } else if (ball.x < -maxX) {
    ball.x = -maxX;
    if (ball.vx < 0) {
      if (-ball.vx > 14) bouncedHard = true;
      if (ball.y < SKYBALL_BALL_RADIUS + 2.8 && -ball.vx > 10) {
        ball.vy = Math.max(ball.vy, Math.min(6.5, -ball.vx * 0.2));
      }
      ball.vx = -ball.vx * BALL_WALL_RESTITUTION;
    }
  }

  // End walls (+/- Z) with open goal mouths
  const inGoalMouthX = Math.abs(ball.x) < SKYBALL_GOAL_HALF_W - SKYBALL_BALL_RADIUS * 0.4;
  const inGoalMouthY = ball.y < SKYBALL_GOAL_HEIGHT - SKYBALL_BALL_RADIUS * 0.3;
  const insideGoalPocket =
    Math.abs(ball.z) > SKYBALL_HALF_L - SKYBALL_BALL_RADIUS * 0.4 &&
    Math.abs(ball.x) < SKYBALL_GOAL_HALF_W;
  const inGoalMouth = (inGoalMouthX && inGoalMouthY) || insideGoalPocket;

  const maxZ = SKYBALL_HALF_L - SKYBALL_BALL_RADIUS;
  let scoredBy: TeamId | null = null;
  let isTopCorner = false;

  if (!inGoalMouth) {
    if (ball.z > maxZ) {
      ball.z = maxZ;
      if (ball.vz > 0) {
        if (ball.vz > 14) bouncedHard = true;
        ball.vz = -ball.vz * BALL_WALL_RESTITUTION;
      }
    } else if (ball.z < -maxZ) {
      ball.z = -maxZ;
      if (ball.vz < 0) {
        if (-ball.vz > 14) bouncedHard = true;
        ball.vz = -ball.vz * BALL_WALL_RESTITUTION;
      }
    }
  } else {
    const goalSideMax = SKYBALL_GOAL_HALF_W - SKYBALL_BALL_RADIUS;
    const goalRoofMax = SKYBALL_GOAL_HEIGHT - SKYBALL_BALL_RADIUS;
    if (Math.abs(ball.z) > SKYBALL_HALF_L - SKYBALL_BALL_RADIUS * 0.5) {
      if (ball.x > goalSideMax) {
        ball.x = goalSideMax;
        if (ball.vx > 0) ball.vx = -ball.vx * 0.7;
      } else if (ball.x < -goalSideMax) {
        ball.x = -goalSideMax;
        if (ball.vx < 0) ball.vx = -ball.vx * 0.7;
      }
      if (ball.y > goalRoofMax) {
        ball.y = goalRoofMax;
        if (ball.vy > 0) ball.vy = -ball.vy * 0.65;
      }
    }
    const backNetZ = SKYBALL_HALF_L + SKYBALL_GOAL_DEPTH - SKYBALL_BALL_RADIUS;
    if (ball.z > backNetZ) {
      ball.z = backNetZ;
      ball.vz = -Math.abs(ball.vz) * 0.35;
    } else if (ball.z < -backNetZ) {
      ball.z = -backNetZ;
      ball.vz = Math.abs(ball.vz) * 0.35;
    }

    if (ball.z > SKYBALL_HALF_L + SKYBALL_BALL_RADIUS * 0.35) {
      scoredBy = 'cyan';
    } else if (ball.z < -(SKYBALL_HALF_L + SKYBALL_BALL_RADIUS * 0.35)) {
      scoredBy = 'orange';
    }

    if (scoredBy) {
      // Top-corner banger detection: high in the net and near either post!
      isTopCorner =
        ball.y >= SKYBALL_GOAL_HEIGHT * 0.56 &&
        Math.abs(ball.x) >= SKYBALL_GOAL_HALF_W * 0.42;
    }
  }

  ball.spinX = ball.vz / SKYBALL_BALL_RADIUS;
  ball.spinZ = -ball.vx / SKYBALL_BALL_RADIUS;

  return { scoredBy, bouncedHard, isTopCorner };
}

export interface BallHitResult {
  hit: boolean;
  powerShot: boolean;
  isPowerStrike: boolean;
  ix: number;
  iy: number;
  iz: number;
  hitX: number;
  hitY: number;
  hitZ: number;
}

/**
 * Resolves hover-craft ramming the energy ball.
 * Quick-Flip Dash delivers a blazing POWER STRIKE rocket shot!
 */
export function resolveCraftBallCollision(
  craft: CraftKinematics,
  craftTeam: TeamId,
  ball: BallState,
  nowMs: number,
  applyToBall = true
): BallHitResult {
  const dx = ball.x - craft.x;
  const dy = ball.y - (craft.y + 0.4);
  const dz = ball.z - craft.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  const minDist = CRAFT_RADIUS + SKYBALL_BALL_RADIUS;

  if (distSq >= minDist * minDist) {
    return {
      hit: false,
      powerShot: false,
      isPowerStrike: false,
      ix: 0,
      iy: 0,
      iz: 0,
      hitX: 0,
      hitY: 0,
      hitZ: 0,
    };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const nz = dz / dist;
  const horizLen = Math.hypot(nx, nz) || 1;
  const hnx = nx / horizLen;
  const hnz = nz / horizLen;

  const superBoost = isSuperBoostActive(craft, nowMs);
  const heavyArmor = isHeavyArmorActive(craft, nowMs);
  const isFlip = isFlipDashActive(craft, nowMs);
  const craftSpeed = Math.hypot(craft.vx, craft.vz);
  const powerShot = isFlip || craft.boosting || superBoost || craftSpeed > 22;

  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const dirX = hnx * 0.62 + fx * 0.38;
  const dirZ = hnz * 0.62 + fz * 0.38;
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  const sx = dirX / dirLen;
  const sz = dirZ / dirLen;

  const mult =
    (isFlip ? 1.38 : 1.0) *
    (superBoost ? 1.36 : craft.boosting ? 1.22 : 1.0) *
    (heavyArmor ? 1.14 : 1.0);
  const shotSpeed = Math.min(BALL_MAX_SPEED, (13.0 + craftSpeed * 1.18) * mult);
  const liftY = isFlip
    ? Math.min(16.8, 7.6 + craftSpeed * 0.32)
    : powerShot
      ? Math.min(14.5, 5.5 + craftSpeed * 0.28)
      : 2.8 + craftSpeed * 0.12;

  if (applyToBall) {
    const overlap = minDist - dist;
    ball.x += hnx * overlap * 0.95;
    ball.z += hnz * overlap * 0.95;
    ball.vx = sx * shotSpeed;
    ball.vz = sz * shotSpeed;
    ball.vy = Math.max(ball.vy * 0.42, liftY);
    ball.lastTouchId = craft.id;
    ball.lastTouchTeam = craftTeam;
  }

  craft.vx -= hnx * 1.6;
  craft.vz -= hnz * 1.6;

  return {
    hit: true,
    powerShot,
    isPowerStrike: isFlip,
    ix: sx * shotSpeed,
    iy: liftY,
    iz: sz * shotSpeed,
    hitX: (craft.x + ball.x) * 0.5,
    hitY: Math.max(0.95, (craft.y + ball.y) * 0.5),
    hitZ: (craft.z + ball.z) * 0.5,
  };
}

/**
 * Applies a Shockwave power-up blast onto the soccer ball!
 */
export function applyShockwaveToBall(
  originX: number,
  originZ: number,
  strikerId: string,
  strikerTeam: TeamId,
  radius: number,
  ball: BallState
): boolean {
  const dx = ball.x - originX;
  const dz = ball.z - originZ;
  const dist = Math.hypot(dx, dz);
  if (dist > radius || dist < 0.001) return false;

  const falloff = 1 - (dist / radius) * 0.4;
  const force = 48 * falloff;
  ball.vx += (dx / dist) * force;
  ball.vz += (dz / dist) * force;
  ball.vy = Math.max(ball.vy, 14.5 * falloff);
  ball.lastTouchId = strikerId;
  ball.lastTouchTeam = strikerTeam;
  return true;
}

export interface StepSkyballCraftResult {
  flipTriggered: boolean;
}

/**
 * Steps hover-craft kinematics inside the 1.5x curved-corner SKYBALL stadium.
 * Supports Quick-Flip / Power-Strike Dash (double-tap Boost, Q/F, or Shift when no orb held).
 */
export function stepSkyballCraft(
  craft: CraftKinematics,
  input: InputState,
  dt: number,
  nowMs: number,
  allowControls: boolean
): StepSkyballCraftResult {
  const superBoost = isSuperBoostActive(craft, nowMs);
  const inKnockback = nowMs < craft.knockbackUntil;

  if (superBoost) {
    craft.stamina = 100;
  }

  let turnInput = 0;
  if (allowControls) {
    if (input.left) turnInput += 1;
    if (input.right) turnInput -= 1;
    if (input.steer !== undefined) turnInput += input.steer;
    turnInput = Math.max(-1, Math.min(1, turnInput));
  }

  const turnScale = inKnockback ? 0.65 : 1.08;
  craft.yaw += turnInput * TURN_SPEED * turnScale * dt;

  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const rx = Math.cos(craft.yaw);
  const rz = -Math.sin(craft.yaw);

  // Quick Flip / Power-Strike Dash!
  let flipTriggered = false;
  if (allowControls && input.quickFlip && isFlipReady(craft, nowMs)) {
    craft.flipDashUntil = nowMs + FLIP_DASH_DURATION_MS;
    craft.flipCooldownUntil = nowMs + FLIP_DASH_COOLDOWN_MS;
    craft.stamina = Math.max(0, craft.stamina - FLIP_DASH_STAMINA_COST);
    craft.vx += fx * FLIP_DASH_IMPULSE;
    craft.vz += fz * FLIP_DASH_IMPULSE;
    craft.vy = Math.max(craft.vy, 6.4);
    craft.knockbackUntil = 0;
    flipTriggered = true;
  }

  const flipping = isFlipDashActive(craft, nowMs);

  const wantsBoost = allowControls && (input.boost || (superBoost && !input.backward));
  let boostingNow = false;
  if (superBoost && allowControls) {
    boostingNow = !input.backward;
  } else if (wantsBoost) {
    if (craft.boosting && craft.stamina > 0.5) boostingNow = true;
    else if (!craft.boosting && craft.stamina >= STAMINA_MIN_TO_BOOST) boostingNow = true;
  }

  craft.boosting = boostingNow || flipping;
  if (boostingNow && !superBoost) {
    craft.stamina = Math.max(0, craft.stamina - STAMINA_DRAIN_PER_SEC * 0.85 * dt);
  } else if (!superBoost) {
    // Passive regen + boost pads keep flow electric on the 1.5x stadium
    craft.stamina = Math.min(100, craft.stamina + 26 * dt);
  }

  let thrust = 0;
  if (allowControls) {
    const controlMult = inKnockback ? 0.45 : 1.0;
    if (input.forward || boostingNow) {
      thrust =
        (ACCEL_FORWARD * 1.1 + (boostingNow ? BOOST_ACCEL_BONUS * 1.12 : 0) + (superBoost ? 22 : 0)) *
        controlMult;
    } else if (input.backward) {
      thrust = -ACCEL_REVERSE * controlMult;
    }
  }

  craft.vx += fx * thrust * dt;
  craft.vz += fz * thrust * dt;

  if (inKnockback) {
    const kbDrag = Math.exp(-2.1 * dt);
    craft.vx *= kbDrag;
    craft.vz *= kbDrag;
  } else {
    const vForward = craft.vx * fx + craft.vz * fz;
    const vLateral = craft.vx * rx + craft.vz * rz;
    const dampedForward = vForward * Math.exp(-LINEAR_DRAG * 0.92 * dt);
    const grip = boostingNow ? LATERAL_GRIP * 0.84 : LATERAL_GRIP * 1.05;
    const dampedLateral = vLateral * Math.exp(-grip * dt);

    craft.vx = fx * dampedForward + rx * dampedLateral;
    craft.vz = fz * dampedForward + rz * dampedLateral;

    // Higher top speed tailored for the 1.5x larger stadium
    const maxSpeed = flipping
      ? MAX_SPEED_SUPER_BOOST + 4.5
      : superBoost
        ? MAX_SPEED_SUPER_BOOST + 3.0
        : boostingNow
          ? MAX_SPEED_BOOST + 4.5
          : MAX_SPEED_NORMAL + 3.2;
    const speed = Math.hypot(craft.vx, craft.vz);
    if (speed > maxSpeed) {
      const targetSpeed = maxSpeed + (speed - maxSpeed) * Math.exp(-4.0 * dt);
      const s = targetSpeed / speed;
      craft.vx *= s;
      craft.vz *= s;
    }
  }

  // Hover spring & aerial hop arc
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

  craft.x += craft.vx * dt;
  craft.z += craft.vz * dt;

  // Contain craft cleanly inside smooth curved corners & perimeter walls
  resolveCircularCorner(craft, CRAFT_RADIUS, 0.45, false);

  const maxX = SKYBALL_HALF_W - CRAFT_RADIUS;
  if (craft.x > maxX) {
    craft.x = maxX;
    if (craft.vx > 0) craft.vx = -craft.vx * 0.45;
  } else if (craft.x < -maxX) {
    craft.x = -maxX;
    if (craft.vx < 0) craft.vx = -craft.vx * 0.45;
  }

  const maxZ = SKYBALL_HALF_L - CRAFT_RADIUS;
  const goalSideLimitX = SKYBALL_GOAL_HALF_W - CRAFT_RADIUS;
  const backLimitZ = SKYBALL_HALF_L + SKYBALL_GOAL_DEPTH - CRAFT_RADIUS - 0.5;
  const insideGoalPocket =
    Math.abs(craft.z) > SKYBALL_HALF_L - 0.15 && Math.abs(craft.x) < SKYBALL_GOAL_HALF_W;

  if (insideGoalPocket) {
    // Clamp smoothly against inner goal side nets & back wall — never teleport out to maxZ!
    if (craft.x > goalSideLimitX) {
      craft.x = goalSideLimitX;
      if (craft.vx > 0) craft.vx = -craft.vx * 0.45;
    } else if (craft.x < -goalSideLimitX) {
      craft.x = -goalSideLimitX;
      if (craft.vx < 0) craft.vx = -craft.vx * 0.45;
    }
    if (craft.z > backLimitZ) {
      craft.z = backLimitZ;
      if (craft.vz > 0) craft.vz = -craft.vz * 0.45;
    } else if (craft.z < -backLimitZ) {
      craft.z = -backLimitZ;
      if (craft.vz < 0) craft.vz = -craft.vz * 0.45;
    }
  } else {
    const inGoalX = Math.abs(craft.x) < goalSideLimitX;
    const limitZ = inGoalX ? backLimitZ : maxZ;
    if (craft.z > limitZ) {
      craft.z = limitZ;
      if (craft.vz > 0) craft.vz = -craft.vz * 0.45;
    } else if (craft.z < -limitZ) {
      craft.z = -limitZ;
      if (craft.vz < 0) craft.vz = -craft.vz * 0.45;
    }
  }

  // Dramatic 360-degree front-flip visual during Quick Flip Dash!
  if (flipping) {
    const progress = 1 - Math.max(0, (craft.flipDashUntil - nowMs) / FLIP_DASH_DURATION_MS);
    craft.pitch = -progress * Math.PI * 2;
    craft.roll += (turnInput * 0.48 - craft.roll) * Math.min(1, 12 * dt);
  } else {
    const targetRoll = turnInput * (boostingNow ? 0.42 : 0.28);
    const targetPitch = boostingNow ? 0.14 : allowControls && input.backward ? -0.1 : 0;
    craft.roll += (targetRoll - craft.roll) * Math.min(1, 11 * dt);
    craft.pitch += (targetPitch - craft.pitch) * Math.min(1, 10 * dt);
  }

  return { flipTriggered };
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export type SkyballBotRole = 'goalie' | 'midfielder' | 'striker';

/**
 * Upgraded Pro-Tactical Soccer AI for the 1.5x SKYBALL Stadium:
 * - Teammate anti-clumping (avoids double-committing; rotates into cross/rebound passing lanes)
 * - Open-corner shot targeting (reads enemy goalie X and aims away from them!)
 * - Predictive goal-line interception for Goalies with safe sideline clears & far-post recovery
 * - Strict own-goal prevention (loops inward off sidelines, never shockwaves toward own net)
 * - Wall & goal-post anti-wedge unstick maneuver + dynamic kickoff charge & Quick-Flip Power-Strikes!
 */
export class SkyballBotBrain {
  public readonly role: SkyballBotRole;
  private flankBias: number;
  private stuckTime = 0;
  private unstickUntil = 0;
  private lastTickMs = 0;

  constructor(role: SkyballBotRole, seed = Math.random()) {
    this.role = role;
    this.flankBias = (seed - 0.5) * 16.0;
  }

  public computeInput(
    bot: CraftKinematics,
    team: TeamId,
    ball: BallState,
    orbs: PowerUpOrb[],
    nowMs: number,
    boostPadRespawns: Record<string, number> = {},
    nowEpoch = Date.now(),
    allCrafts: CraftKinematics[] = [],
    teamById?: Record<string, TeamId>
  ): InputState {
    // Wall & goal-post anti-wedge detector
    const dtStep =
      this.lastTickMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - this.lastTickMs) / 1000)) : 0.016;
    this.lastTickMs = nowMs;

    const nearWall =
      Math.abs(bot.x) > SKYBALL_HALF_W - 4.2 || Math.abs(bot.z) > SKYBALL_HALF_L - 4.2;
    const botSpeed = Math.hypot(bot.vx, bot.vz);
    if (nearWall && botSpeed < 2.2) {
      this.stuckTime += dtStep;
      if (this.stuckTime > 0.55) {
        this.unstickUntil = nowMs + 460;
        this.stuckTime = 0;
      }
    } else {
      this.stuckTime = Math.max(0, this.stuckTime - dtStep * 2.2);
    }

    if (nowMs < this.unstickUntil) {
      const toCenterYaw = Math.atan2(bot.x, bot.z);
      const diff = wrapAngle(toCenterYaw - bot.yaw);
      return {
        forward: false,
        backward: true,
        left: diff > 0,
        right: diff < 0,
        boost: false,
        usePowerUp: false,
        quickFlip: false,
      };
    }

    // Cyan defends -Z and attacks +Z; Orange defends +Z and attacks -Z
    const enemyGoalZ = team === 'cyan' ? SKYBALL_HALF_L : -SKYBALL_HALF_L;
    const ownGoalZ = -enemyGoalZ;
    const attackDir = team === 'cyan' ? 1 : -1;

    // Adaptive look-ahead prediction based on distance to ball
    const rawDistToBall = Math.hypot(ball.x - bot.x, ball.z - bot.z);
    const predTime = Math.min(0.42, Math.max(0.12, rawDistToBall / 58));
    const predBallX = Math.max(
      -SKYBALL_HALF_W + 3,
      Math.min(SKYBALL_HALF_W - 3, ball.x + ball.vx * predTime)
    );
    const predBallZ = Math.max(
      -SKYBALL_HALF_L + 3,
      Math.min(SKYBALL_HALF_L - 3, ball.z + ball.vz * predTime)
    );

    const distToBall = Math.hypot(predBallX - bot.x, predBallZ - bot.z);
    const distBallToOwnGoal = Math.hypot(predBallX, predBallZ - ownGoalZ);
    const ballInOwnHalf = team === 'cyan' ? predBallZ < 4 : predBallZ > -4;
    const ballMovingToOwnGoal = ball.vz * -attackDir > 4.5;
    const isKickoffBall = Math.hypot(ball.x, ball.z) < 2.2 && Math.hypot(ball.vx, ball.vz) < 1.2;

    // Inspect teammates & enemy goalie position for smart spacing & open-corner aiming!
    let closerGoodTeammate = false;
    let closestTeammateToBall = true;
    let enemyGoalieX = 0;
    let closestEnemyGoalieDist = Infinity;

    if (allCrafts.length > 0 && teamById) {
      for (let i = 0; i < allCrafts.length; i++) {
        const other = allCrafts[i];
        if (other.id === bot.id || !other.alive) continue;
        const otherTeam = teamById[other.id];
        if (otherTeam === team) {
          const td = Math.hypot(predBallX - other.x, predBallZ - other.z);
          if (td < distToBall - 1.5) {
            closestTeammateToBall = false;
          }
          const mateGoodSide = (other.z - predBallZ) * attackDir <= 2.2;
          if (td < distToBall - 4.5 && mateGoodSide) {
            closerGoodTeammate = true;
          }
        } else if (otherTeam) {
          const dEnemyNet = Math.hypot(other.x, other.z - enemyGoalZ);
          if (dEnemyNet < closestEnemyGoalieDist && dEnemyNet < 24) {
            closestEnemyGoalieDist = dEnemyNet;
            enemyGoalieX = other.x;
          }
        }
      }
    }

    // Aim for the open corner away from the enemy goalie!
    const aimCornerX =
      closestEnemyGoalieDist < 24
        ? enemyGoalieX >= 0
          ? -SKYBALL_GOAL_HALF_W * 0.56
          : SKYBALL_GOAL_HALF_W * 0.56
        : Math.max(-SKYBALL_GOAL_HALF_W * 0.48, Math.min(SKYBALL_GOAL_HALF_W * 0.48, predBallX * 0.35));

    let targetX = predBallX;
    let targetZ = predBallZ;
    let wantBoost = false;
    let wantQuickFlip = false;
    let usePowerUp = false;

    const findNearbyBoostPad = (maxDist: number): { x: number; z: number } | null => {
      let best: { x: number; z: number } | null = null;
      let bestScore = maxDist;
      for (let i = 0; i < SKYBALL_BOOST_PADS.length; i++) {
        const pad = SKYBALL_BOOST_PADS[i];
        if ((boostPadRespawns[pad.id] ?? 0) > nowEpoch) continue;
        const d = Math.hypot(pad.x - bot.x, pad.z - bot.z);
        const weighted = pad.isBig ? d * 0.68 : d;
        if (weighted < bestScore) {
          bestScore = weighted;
          best = pad;
        }
      }
      return best;
    };

    const attackBallBehind = () => {
      const toGoalX = aimCornerX - predBallX;
      const toGoalZ = enemyGoalZ - predBallZ;
      const toGoalLen = Math.hypot(toGoalX, toGoalZ) || 1;
      const gx = toGoalX / toGoalLen;
      const gz = toGoalZ / toGoalLen;

      const wrongSide = (bot.z - predBallZ) * attackDir > 1.4;
      if (wrongSide) {
        // Loop wide around the ball — if ball is hugging a sideline, always loop INWARD so we never pin against the wall!
        const sideSign =
          Math.abs(predBallX) > SKYBALL_HALF_W - 10
            ? predBallX >= 0
              ? -1
              : 1
            : bot.x >= predBallX
              ? 1
              : -1;
        targetX = Math.max(-SKYBALL_HALF_W + 4.5, Math.min(SKYBALL_HALF_W - 4.5, predBallX + sideSign * 8.5));
        targetZ = predBallZ - attackDir * 8.5;
      } else if (distToBall > 8.0) {
        targetX = predBallX - gx * 4.8;
        targetZ = predBallZ - gz * 4.8;
      } else {
        targetX = predBallX + gx * 1.15;
        targetZ = predBallZ + gz * 1.15;
      }
    };

    if (isKickoffBall && closestTeammateToBall && this.role !== 'goalie') {
      // Dedicated Kickoff Charge straight through center!
      targetX = 0;
      targetZ = attackDir * 0.8;
    } else if (this.role === 'goalie') {
      // Compute projected X where ball will cross our goal crease if shot at us!
      let interceptX = predBallX * 0.58;
      if (ballMovingToOwnGoal && Math.abs(ball.vz) > 1.5) {
        const tToLine = Math.max(0, Math.min(1.6, (ownGoalZ + attackDir * 6.0 - ball.z) / ball.vz));
        interceptX = ball.x + ball.vx * tToLine;
      }
      interceptX = Math.max(-SKYBALL_GOAL_HALF_W * 0.86, Math.min(SKYBALL_GOAL_HALF_W * 0.86, interceptX));

      const urgentSave =
        distBallToOwnGoal < 28 ||
        (ballMovingToOwnGoal && distBallToOwnGoal < 36) ||
        (ballInOwnHalf && distToBall < 14);

      if (urgentSave) {
        const wrongSide = (bot.z - predBallZ) * attackDir > 1.2;
        if (wrongSide) {
          // Route to the far-post crease OUTSIDE the ball's X line so we never accidentally own-goal while retreating!
          const safePostX =
            predBallX >= 0 ? -SKYBALL_GOAL_HALF_W * 0.72 : SKYBALL_GOAL_HALF_W * 0.72;
          targetX = safePostX;
          targetZ = ownGoalZ + attackDir * 4.5;
        } else {
          // Boom clear angled safely toward the wing sideline (never across own net!)
          const clearWingX = predBallX >= 0 ? Math.min(26, predBallX + 10) : Math.max(-26, predBallX - 10);
          targetX = predBallX * 0.72 + clearWingX * 0.28;
          targetZ = predBallZ + attackDir * 1.5;
        }
      } else {
        // Hold ideal crease position tracking projected shot angle
        targetX = interceptX;
        targetZ = ownGoalZ + attackDir * 8.2;
      }
    } else if (this.role === 'midfielder') {
      if (!closerGoodTeammate && (distToBall < 20 || (ballInOwnHalf && distToBall < 28))) {
        attackBallBehind();
      } else {
        // Anti-clump support: hold opposite-wing passing/rebound lane or refill boost!
        const pad = bot.stamina < 55 ? findNearbyBoostPad(22) : null;
        if (pad) {
          targetX = pad.x;
          targetZ = pad.z;
        } else {
          const desiredZ = predBallZ - attackDir * 16.5;
          targetZ = Math.max(-SKYBALL_HALF_L * 0.68, Math.min(SKYBALL_HALF_L * 0.68, desiredZ));
          const supportSide = predBallX >= 0 ? -15 : 15;
          targetX = Math.max(
            -SKYBALL_HALF_W + 7,
            Math.min(SKYBALL_HALF_W - 7, supportSide + this.flankBias * 0.35)
          );
        }
      }
    } else {
      // Striker: attack aggressively, OR rotate into back-post finish lane if a teammate already owns the dribble!
      if (closerGoodTeammate && distToBall > 14) {
        const pad = bot.stamina < 45 ? findNearbyBoostPad(18) : null;
        if (pad) {
          targetX = pad.x;
          targetZ = pad.z;
        } else {
          // Back-post striker positioning ready for a cross / rebound tap-in!
          targetX = predBallX >= 0 ? -12.5 : 12.5;
          targetZ = Math.max(
            -SKYBALL_HALF_L + 12,
            Math.min(SKYBALL_HALF_L - 12, predBallZ + attackDir * 9.5)
          );
        }
      } else {
        const pad = bot.stamina < 32 && distToBall > 24 ? findNearbyBoostPad(16) : null;
        if (pad) {
          targetX = pad.x;
          targetZ = pad.z;
        } else {
          attackBallBehind();
          if (!bot.heldPowerUp && distToBall > 15 && orbs.length > 0) {
            for (const orb of orbs) {
              if (Math.hypot(orb.x - bot.x, orb.z - bot.z) < 12.5) {
                targetX = orb.x;
                targetZ = orb.z;
                break;
              }
            }
          }
        }
      }
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angleDiff = wrapAngle(desiredYaw - bot.yaw);

    const left = angleDiff > 0.1;
    const right = angleDiff < -0.1;
    const forward = Math.abs(angleDiff) < 1.92;
    const backward = !forward;

    const linedUp = Math.abs(angleDiff) < 0.28;
    const wrongSide = (bot.z - predBallZ) * attackDir > 1.4;
    if (isKickoffBall && closestTeammateToBall && linedUp && bot.stamina > 12) {
      wantBoost = true;
    } else if (linedUp && !wrongSide && distToBall < 20 && bot.stamina > 20) {
      wantBoost = true;
    } else if (linedUp && distToBall > 26 && bot.stamina > 48) {
      wantBoost = true;
    } else if (this.role === 'goalie' && ballMovingToOwnGoal && linedUp && bot.stamina > 18) {
      wantBoost = true;
    }

    // Precision Quick-Flip Power-Strike when lined up behind the ball!
    if (
      linedUp &&
      !wrongSide &&
      distToBall < 8.6 &&
      distToBall > 2.2 &&
      isFlipReady(bot, nowMs)
    ) {
      wantQuickFlip = true;
    }

    // Tactical power-ups in SKYBALL (never shockwave toward own goal!)
    if (bot.heldPowerUp) {
      if (bot.heldPowerUp === 'shockwave' && distToBall < 14.0 && !wrongSide) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'super_boost' && linedUp && !wrongSide && distToBall < 30) {
        usePowerUp = true;
      } else if (
        (bot.heldPowerUp === 'shield' || bot.heldPowerUp === 'heavy_armor') &&
        distToBall < 10.5 &&
        !isShieldActive(bot, nowMs)
      ) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'anchor' && ballInOwnHalf && distToBall < 12) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'repair' && bot.stamina < 45) {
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
