import * as THREE from 'three';
import type { BallState, CraftKinematics, PowerUpOrb, TeamId } from '../types/game';
import {
  ACCEL_FORWARD,
  ACCEL_REVERSE,
  BOOST_ACCEL_BONUS,
  CRAFT_HOVER_HEIGHT,
  CRAFT_RADIUS,
  GRAVITY,
  LATERAL_GRIP,
  LINEAR_DRAG,
  MAX_SPEED_BOOST,
  MAX_SPEED_NORMAL,
  MAX_SPEED_SUPER_BOOST,
  SKYBALL_BALL_RADIUS,
  SKYBALL_CEILING_Y,
  SKYBALL_CORNER_CHAMFER,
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
import { isHeavyArmorActive, isShieldActive, isSuperBoostActive } from './physics';
import { getContactShadowTexture } from './textures';

const BALL_GRAVITY = 26.5;
const BALL_FLOOR_RESTITUTION = 0.76;
const BALL_WALL_RESTITUTION = 0.84;
const BALL_MAX_SPEED = 52.0;
const SQRT1_2 = Math.SQRT1_2;

// 45-degree chamfer corner cutoff constant: |x| + |z| <= HALF_W + HALF_L - CHAMFER
const CORNER_LIMIT = SKYBALL_HALF_W + SKYBALL_HALF_L - SKYBALL_CORNER_CHAMFER;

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

  // Brushed titanium-white hex soccer shell
  ctx.fillStyle = '#dce7f5';
  ctx.fillRect(0, 0, 512, 256);

  // Dark metallic geometric panels
  ctx.fillStyle = '#1b2436';
  const cols = 8;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) {
        ctx.beginPath();
        const cx = (c + 0.5) * cw;
        const cy = (r + 0.5) * ch;
        const rad = Math.min(cw, ch) * 0.36;
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Luminous energy seam stripes
  ctx.strokeStyle = '#6cf0ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Glowing 3D Energy Soccer Ball visual with spin, team-tinted halo ring,
 * altitude-aware ground shadow, and ground target indicator for easy aerial reads.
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
  private ringMat: THREE.MeshBasicMaterial;
  private beaconMat: THREE.MeshBasicMaterial;
  private shadowMat: THREE.MeshBasicMaterial;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    this.ballTex = createEnergyBallTexture();

    const sphereGeo = this.trackGeo(new THREE.SphereGeometry(SKYBALL_BALL_RADIUS, 28, 20));
    this.shellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.ballTex,
        emissive: new THREE.Color('#38e8ff'),
        emissiveIntensity: 0.42,
        roughness: 0.22,
        metalness: 0.55,
      })
    );
    this.ballMesh = new THREE.Mesh(sphereGeo, this.shellMat);
    this.ballMesh.castShadow = true;
    this.group.add(this.ballMesh);

    // Dual pulsing equatorial energy bands
    this.ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.82,
      })
    );
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(SKYBALL_BALL_RADIUS * 1.07, 0.085, 8, 36));
    this.glowRingA = new THREE.Mesh(ringGeo, this.ringMat);
    this.glowRingB = new THREE.Mesh(ringGeo, this.ringMat);
    this.glowRingB.rotation.x = Math.PI / 2;
    this.group.add(this.glowRingA, this.glowRingB);

    // Ground contact shadow (placed in scene space at y=0.04 so it stays under aerial balls)
    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(SKYBALL_BALL_RADIUS * 2.8, SKYBALL_BALL_RADIUS * 2.8));
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowMesh.position.y = 0.04;

    // Ground circle target beacon for reading high lobs effortlessly
    this.beaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beaconGeo = this.trackGeo(
      new THREE.RingGeometry(SKYBALL_BALL_RADIUS * 0.82, SKYBALL_BALL_RADIUS * 1.04, 28)
    );
    beaconGeo.rotateX(-Math.PI / 2);
    this.groundBeacon = new THREE.Mesh(beaconGeo, this.beaconMat);
    this.groundBeacon.position.y = 0.06;

    // Attach shadow & beacon to group but offset Y relative to ball Y in update()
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

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public update(ball: BallState, dt: number, elapsedSec: number): void {
    if (!this.group.visible) return;
    this.group.position.set(ball.x, ball.y, ball.z);

    // Visual rolling rotation driven by spin & linear travel
    this.ballMesh.rotation.x += ball.spinX * dt;
    this.ballMesh.rotation.z += ball.spinZ * dt;

    // Dynamic team-colored energy aura
    const tint =
      ball.lastTouchTeam === 'cyan'
        ? TEAM_COLORS.cyan.hex
        : ball.lastTouchTeam === 'orange'
          ? TEAM_COLORS.orange.hex
          : '#e2f4ff';
    this.ringMat.color.set(tint);
    this.beaconMat.color.set(tint);
    this.shellMat.emissive.set(tint);

    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    this.shellMat.emissiveIntensity = 0.35 + Math.min(0.95, speed / 34);

    this.glowRingA.rotation.y = elapsedSec * 2.1;
    this.glowRingA.rotation.x = Math.sin(elapsedSec * 1.5) * 0.4;
    this.glowRingB.rotation.z = -elapsedSec * 1.8;

    // Ground shadow & altitude target ring stay flush with y=0.05
    const heightAboveFloor = Math.max(0, ball.y - SKYBALL_BALL_RADIUS);
    this.shadowMesh.position.y = 0.04 - ball.y;
    this.groundBeacon.position.y = 0.06 - ball.y;

    const shadowScale = Math.max(0.42, 1.05 - heightAboveFloor * 0.04);
    this.shadowMesh.scale.setScalar(shadowScale);
    this.shadowMat.opacity = Math.max(0.18, 0.68 - heightAboveFloor * 0.035);

    const beaconScale = 1 + Math.min(0.65, heightAboveFloor * 0.055);
    this.groundBeacon.scale.setScalar(beaconScale);
    this.beaconMat.opacity = Math.min(0.8, 0.25 + heightAboveFloor * 0.06);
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

export interface BallStepResult {
  scoredBy: TeamId | null; // 'orange' if ball entered Cyan's -Z goal; 'cyan' if entered Orange's +Z goal
  bouncedHard: boolean;
}

/**
 * Steps arcade soccer ball physics with gravity, floor bounce, chamfered corners,
 * glowing wall reflections, goal pockets, and goal-line crossing detection.
 */
export function stepBallPhysics(ball: BallState, dt: number): BallStepResult {
  let bouncedHard = false;

  // Gravity & gentle air drag
  ball.vy -= BALL_GRAVITY * dt;
  const airDrag = Math.exp(-0.22 * dt);
  ball.vx *= airDrag;
  ball.vz *= airDrag;

  // Cap max ball speed for fair readability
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
    if (ball.vy < -3.2) {
      ball.vy = -ball.vy * BALL_FLOOR_RESTITUTION;
      if (ball.vy > 9) bouncedHard = true;
    } else {
      ball.vy = 0;
    }
    const floorDrag = Math.exp(-0.48 * dt);
    ball.vx *= floorDrag;
    ball.vz *= floorDrag;
  }

  // Ceiling bounce
  const maxY = SKYBALL_CEILING_Y - SKYBALL_BALL_RADIUS;
  if (ball.y > maxY) {
    ball.y = maxY;
    if (ball.vy > 0) ball.vy = -ball.vy * 0.72;
  }

  // Side walls (+/- X)
  const maxX = SKYBALL_HALF_W - SKYBALL_BALL_RADIUS;
  if (ball.x > maxX) {
    ball.x = maxX;
    if (ball.vx > 0) {
      if (ball.vx > 14) bouncedHard = true;
      ball.vx = -ball.vx * BALL_WALL_RESTITUTION;
    }
  } else if (ball.x < -maxX) {
    ball.x = -maxX;
    if (ball.vx < 0) {
      if (-ball.vx > 14) bouncedHard = true;
      ball.vx = -ball.vx * BALL_WALL_RESTITUTION;
    }
  }

  // 45-degree chamfered corner walls (|x| + |z| <= CORNER_LIMIT - R*sqrt(2))
  const cornerMax = CORNER_LIMIT - SKYBALL_BALL_RADIUS * Math.SQRT2;
  const manhattan = Math.abs(ball.x) + Math.abs(ball.z);
  if (manhattan > cornerMax) {
    const sx = ball.x >= 0 ? 1 : -1;
    const sz = ball.z >= 0 ? 1 : -1;
    const nx = -sx * SQRT1_2;
    const nz = -sz * SQRT1_2;
    const pen = (manhattan - cornerMax) * SQRT1_2;
    ball.x += nx * pen;
    ball.z += nz * pen;
    const vn = ball.vx * nx + ball.vz * nz;
    if (vn < 0) {
      if (-vn > 14) bouncedHard = true;
      ball.vx -= (1 + BALL_WALL_RESTITUTION) * vn * nx;
      ball.vz -= (1 + BALL_WALL_RESTITUTION) * vn * nz;
    }
  }

  // End walls (+/- Z) with open goal mouths
  const inGoalMouthX = Math.abs(ball.x) < SKYBALL_GOAL_HALF_W - SKYBALL_BALL_RADIUS * 0.45;
  const inGoalMouthY = ball.y < SKYBALL_GOAL_HEIGHT - SKYBALL_BALL_RADIUS * 0.35;
  const inGoalMouth = inGoalMouthX && inGoalMouthY;

  const maxZ = SKYBALL_HALF_L - SKYBALL_BALL_RADIUS;
  let scoredBy: TeamId | null = null;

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
    // Inside goal mouth — keep inside side goalposts & back net
    const goalSideMax = SKYBALL_GOAL_HALF_W - SKYBALL_BALL_RADIUS;
    if (Math.abs(ball.z) > SKYBALL_HALF_L - SKYBALL_BALL_RADIUS * 0.5) {
      if (ball.x > goalSideMax) {
        ball.x = goalSideMax;
        if (ball.vx > 0) ball.vx = -ball.vx * 0.7;
      } else if (ball.x < -goalSideMax) {
        ball.x = -goalSideMax;
        if (ball.vx < 0) ball.vx = -ball.vx * 0.7;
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

    // Goal-line crossing check!
    if (ball.z > SKYBALL_HALF_L + SKYBALL_BALL_RADIUS * 0.35) {
      scoredBy = 'cyan'; // Ball entered Orange's (+Z) goal -> Cyan scores!
    } else if (ball.z < -(SKYBALL_HALF_L + SKYBALL_BALL_RADIUS * 0.35)) {
      scoredBy = 'orange'; // Ball entered Cyan's (-Z) goal -> Orange scores!
    }
  }

  // Rolling spin derived from ground/air velocity
  ball.spinX = ball.vz / SKYBALL_BALL_RADIUS;
  ball.spinZ = -ball.vx / SKYBALL_BALL_RADIUS;

  return { scoredBy, bouncedHard };
}

export interface BallHitResult {
  hit: boolean;
  powerShot: boolean;
  ix: number;
  iy: number;
  iz: number;
  hitX: number;
  hitY: number;
  hitZ: number;
}

/**
 * Resolves hover-craft ramming the energy ball. Boosting triggers a blazing Power Shot!
 */
export function resolveCraftBallCollision(
  craft: CraftKinematics,
  craftTeam: TeamId,
  ball: BallState,
  nowMs: number,
  applyToBall = true
): BallHitResult {
  const dx = ball.x - craft.x;
  const dy = ball.y - (craft.y + 0.35);
  const dz = ball.z - craft.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  const minDist = CRAFT_RADIUS + SKYBALL_BALL_RADIUS;

  if (distSq >= minDist * minDist) {
    return { hit: false, powerShot: false, ix: 0, iy: 0, iz: 0, hitX: 0, hitY: 0, hitZ: 0 };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const nz = dz / dist;
  const horizLen = Math.hypot(nx, nz) || 1;
  const hnx = nx / horizLen;
  const hnz = nz / horizLen;

  const superBoost = isSuperBoostActive(craft, nowMs);
  const heavyArmor = isHeavyArmorActive(craft, nowMs);
  const craftSpeed = Math.hypot(craft.vx, craft.vz);
  const powerShot = craft.boosting || superBoost || craftSpeed > 20;

  // Blend craft's facing nose with impact normal so shots aim naturally where you steer!
  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const dirX = hnx * 0.65 + fx * 0.35;
  const dirZ = hnz * 0.65 + fz * 0.35;
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  const sx = dirX / dirLen;
  const sz = dirZ / dirLen;

  const mult = (superBoost ? 1.42 : craft.boosting ? 1.24 : 1.0) * (heavyArmor ? 1.15 : 1.0);
  const shotSpeed = Math.min(BALL_MAX_SPEED, (11.5 + craftSpeed * 1.12) * mult);
  const liftY = powerShot ? Math.min(13.5, 5.2 + craftSpeed * 0.28) : 2.6 + craftSpeed * 0.12;

  if (applyToBall) {
    const overlap = minDist - dist;
    ball.x += hnx * overlap * 0.95;
    ball.z += hnz * overlap * 0.95;
    ball.vx = sx * shotSpeed;
    ball.vz = sz * shotSpeed;
    ball.vy = Math.max(ball.vy * 0.4, liftY);
    ball.lastTouchId = craft.id;
    ball.lastTouchTeam = craftTeam;
  }

  // Slight tactile recoil on craft so hitting the ball feels weighty
  craft.vx -= hnx * 1.8;
  craft.vz -= hnz * 1.8;

  return {
    hit: true,
    powerShot,
    ix: sx * shotSpeed,
    iy: liftY,
    iz: sz * shotSpeed,
    hitX: (craft.x + ball.x) * 0.5,
    hitY: Math.max(0.9, (craft.y + ball.y) * 0.5),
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

  const falloff = 1 - (dist / radius) * 0.45;
  const force = 42 * falloff;
  ball.vx += (dx / dist) * force;
  ball.vz += (dz / dist) * force;
  ball.vy = Math.max(ball.vy, 13.0 * falloff);
  ball.lastTouchId = strikerId;
  ball.lastTouchTeam = strikerTeam;
  return true;
}

/**
 * Steps hover-craft kinematics inside the walled SKYBALL floating stadium.
 * Crafts stay airborne/grounded inside the barriers with snappy boost regen and never fall off.
 */
export function stepSkyballCraft(
  craft: CraftKinematics,
  input: InputState,
  dt: number,
  nowMs: number,
  allowControls: boolean
): void {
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

  const turnScale = inKnockback ? 0.65 : 1.05;
  craft.yaw += turnInput * TURN_SPEED * turnScale * dt;

  const fx = -Math.sin(craft.yaw);
  const fz = -Math.cos(craft.yaw);
  const rx = Math.cos(craft.yaw);
  const rz = -Math.sin(craft.yaw);

  const wantsBoost = allowControls && (input.boost || (superBoost && !input.backward));
  let boostingNow = false;
  if (superBoost && allowControls) {
    boostingNow = !input.backward;
  } else if (wantsBoost) {
    if (craft.boosting && craft.stamina > 0.5) boostingNow = true;
    else if (!craft.boosting && craft.stamina >= STAMINA_MIN_TO_BOOST) boostingNow = true;
  }

  craft.boosting = boostingNow;
  if (boostingNow && !superBoost) {
    craft.stamina = Math.max(0, craft.stamina - STAMINA_DRAIN_PER_SEC * 0.9 * dt);
  } else if (!superBoost) {
    // Faster boost regeneration in SKYBALL for exciting end-to-end rushes!
    craft.stamina = Math.min(100, craft.stamina + 36 * dt);
  }

  let thrust = 0;
  if (allowControls) {
    const controlMult = inKnockback ? 0.45 : 1.0;
    if (input.forward || boostingNow) {
      thrust = (ACCEL_FORWARD + (boostingNow ? BOOST_ACCEL_BONUS : 0) + (superBoost ? 20 : 0)) * controlMult;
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
    const dampedForward = vForward * Math.exp(-LINEAR_DRAG * dt);
    const grip = boostingNow ? LATERAL_GRIP * 0.84 : LATERAL_GRIP * 1.05;
    const dampedLateral = vLateral * Math.exp(-grip * dt);

    craft.vx = fx * dampedForward + rx * dampedLateral;
    craft.vz = fz * dampedForward + rz * dampedLateral;

    const maxSpeed = superBoost
      ? MAX_SPEED_SUPER_BOOST
      : boostingNow
        ? MAX_SPEED_BOOST + 1.5
        : MAX_SPEED_NORMAL + 1.5;
    const speed = Math.hypot(craft.vx, craft.vz);
    if (speed > maxSpeed) {
      const targetSpeed = maxSpeed + (speed - maxSpeed) * Math.exp(-4.0 * dt);
      const s = targetSpeed / speed;
      craft.vx *= s;
      craft.vz *= s;
    }
  }

  // Hover spring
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

  // Contain craft cleanly inside stadium perimeter & chamfered corners
  const maxX = SKYBALL_HALF_W - CRAFT_RADIUS;
  if (craft.x > maxX) {
    craft.x = maxX;
    if (craft.vx > 0) craft.vx = -craft.vx * 0.45;
  } else if (craft.x < -maxX) {
    craft.x = -maxX;
    if (craft.vx < 0) craft.vx = -craft.vx * 0.45;
  }

  const maxZ = SKYBALL_HALF_L - CRAFT_RADIUS;
  const inGoalX = Math.abs(craft.x) < SKYBALL_GOAL_HALF_W - CRAFT_RADIUS;
  const limitZ = inGoalX ? SKYBALL_HALF_L + SKYBALL_GOAL_DEPTH - CRAFT_RADIUS - 0.5 : maxZ;
  if (craft.z > limitZ) {
    craft.z = limitZ;
    if (craft.vz > 0) craft.vz = -craft.vz * 0.45;
  } else if (craft.z < -limitZ) {
    craft.z = -limitZ;
    if (craft.vz < 0) craft.vz = -craft.vz * 0.45;
  }

  const cornerMax = CORNER_LIMIT - CRAFT_RADIUS * Math.SQRT2;
  const manhattan = Math.abs(craft.x) + Math.abs(craft.z);
  if (manhattan > cornerMax) {
    const sx = craft.x >= 0 ? 1 : -1;
    const sz = craft.z >= 0 ? 1 : -1;
    const nx = -sx * SQRT1_2;
    const nz = -sz * SQRT1_2;
    const pen = (manhattan - cornerMax) * SQRT1_2;
    craft.x += nx * pen;
    craft.z += nz * pen;
    const vn = craft.vx * nx + craft.vz * nz;
    if (vn < 0) {
      craft.vx -= 1.45 * vn * nx;
      craft.vz -= 1.45 * vn * nz;
    }
  }

  const targetRoll = turnInput * (boostingNow ? 0.42 : 0.28);
  const targetPitch = boostingNow ? 0.14 : allowControls && input.backward ? -0.1 : 0;
  craft.roll += (targetRoll - craft.roll) * Math.min(1, 11 * dt);
  craft.pitch += (targetPitch - craft.pitch) * Math.min(1, 10 * dt);
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Smart soccer AI for SKYBALL Solo/Bot mode:
 * - Attacks by approaching BEHIND the ball relative to the enemy goal (avoids own-goals!)
 * - Dedicated goalie/defender shadows between the ball and own goal when defending
 * - Uses Boost for power shots & breakaways, and fires Shockwave near the ball!
 */
export class SkyballBotBrain {
  private isDefender: boolean;
  private flankBias: number;

  constructor(isDefender: boolean, seed = Math.random()) {
    this.isDefender = isDefender;
    this.flankBias = (seed - 0.5) * 6.5;
  }

  public computeInput(
    bot: CraftKinematics,
    team: TeamId,
    ball: BallState,
    orbs: PowerUpOrb[],
    nowMs: number
  ): InputState {
    // Cyan defends -Z and attacks +Z; Orange defends +Z and attacks -Z
    const enemyGoalZ = team === 'cyan' ? SKYBALL_HALF_L : -SKYBALL_HALF_L;
    const ownGoalZ = -enemyGoalZ;
    const attackDir = team === 'cyan' ? 1 : -1;

    // Predict ball slightly ahead
    const predBallX = Math.max(-SKYBALL_HALF_W + 2, Math.min(SKYBALL_HALF_W - 2, ball.x + ball.vx * 0.26));
    const predBallZ = Math.max(-SKYBALL_HALF_L + 2, Math.min(SKYBALL_HALF_L - 2, ball.z + ball.vz * 0.26));

    const distToBall = Math.hypot(predBallX - bot.x, predBallZ - bot.z);
    const ballInOwnHalf = team === 'cyan' ? predBallZ < 4 : predBallZ > -4;

    let targetX = predBallX;
    let targetZ = predBallZ;
    let wantBoost = false;
    let usePowerUp = false;

    if (this.isDefender && !ballInOwnHalf && distToBall > 14) {
      // Hold midfield / sweeper line ready to intercept counter-attacks
      targetX = predBallX * 0.45 + this.flankBias * 0.35;
      targetZ = ownGoalZ * 0.52;
    } else if (this.isDefender && ballInOwnHalf && distToBall > 9) {
      // Position cleanly between ball and own goal to clear it forward
      targetX = predBallX * 0.72;
      targetZ = predBallZ - attackDir * 5.2;
    } else {
      // Striker / Active challenger: get behind the ball relative to enemy goal!
      const toGoalX = 0 - predBallX;
      const toGoalZ = enemyGoalZ - predBallZ;
      const toGoalLen = Math.hypot(toGoalX, toGoalZ) || 1;
      const gx = toGoalX / toGoalLen;
      const gz = toGoalZ / toGoalLen;

      // Are we on the wrong side (between ball and enemy goal)? Swing around it!
      const wrongSide = (bot.z - predBallZ) * attackDir > 1.2;
      if (wrongSide) {
        const sideSign = bot.x >= predBallX ? 1 : -1;
        targetX = Math.max(-SKYBALL_HALF_W + 3, Math.min(SKYBALL_HALF_W - 3, predBallX + sideSign * 5.8));
        targetZ = predBallZ - attackDir * 5.5;
      } else if (distToBall > 6.5) {
        // Aim at a strike point right behind the ball along the goal vector
        targetX = predBallX - gx * 3.4;
        targetZ = predBallZ - gz * 3.4;
      } else {
        // Drive straight through the ball into the enemy net!
        targetX = predBallX + gx * 0.8;
        targetZ = predBallZ + gz * 0.8;
      }

      // Grab a nearby power-up if close and not urgently contesting the ball
      if (!bot.heldPowerUp && distToBall > 12 && orbs.length > 0) {
        for (const orb of orbs) {
          if (Math.hypot(orb.x - bot.x, orb.z - bot.z) < 9.5) {
            targetX = orb.x;
            targetZ = orb.z;
            break;
          }
        }
      }
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angleDiff = wrapAngle(desiredYaw - bot.yaw);

    const left = angleDiff > 0.12;
    const right = angleDiff < -0.12;
    const forward = Math.abs(angleDiff) < 1.95;
    const backward = !forward;

    // Power-shot boost when lined up on the ball or sprinting back
    const linedUp = Math.abs(angleDiff) < 0.32;
    const wrongSide = (bot.z - predBallZ) * attackDir > 1.5;
    if (linedUp && !wrongSide && distToBall < 14 && bot.stamina > 25) {
      wantBoost = true;
    } else if (linedUp && distToBall > 22 && bot.stamina > 55) {
      wantBoost = true;
    }

    // Tactical power-ups in SKYBALL
    if (bot.heldPowerUp) {
      if (bot.heldPowerUp === 'shockwave' && distToBall < 11.5 && !wrongSide) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'super_boost' && linedUp && distToBall < 20) {
        usePowerUp = true;
      } else if (
        (bot.heldPowerUp === 'shield' || bot.heldPowerUp === 'heavy_armor') &&
        distToBall < 9 &&
        !isShieldActive(bot, nowMs)
      ) {
        usePowerUp = true;
      } else if (bot.heldPowerUp === 'anchor' && ballInOwnHalf && distToBall < 10) {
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
    };
  }
}
