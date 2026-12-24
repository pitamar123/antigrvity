import * as THREE from 'three';
import type { MapId, TeamId } from '../types/game';
import {
  SKYBALL_BIG_PAD_RESPAWN_MS,
  SKYBALL_CORNER_RADIUS,
  SKYBALL_GOAL_DEPTH,
  SKYBALL_GOAL_HALF_W,
  SKYBALL_GOAL_HEIGHT,
  SKYBALL_HALF_L,
  SKYBALL_HALF_W,
  SKYBALL_SMALL_PAD_RESPAWN_MS,
  SKYBALL_WALL_HEIGHT,
  TEAM_COLORS,
} from './constants';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, type MapDefinition } from './maps';

export interface BoostPadDef {
  id: string;
  x: number;
  z: number;
  isBig: boolean;
  amount: number;
  respawnMs: number;
  radius: number;
}

// 14 Strategic Boost Pads across the 1.5x SKYBALL pitch:
// 6 Big 100% Boost Orbs (4 curved corners + 2 midfield sidelines) + 8 Small +28% lane pads
export const SKYBALL_BOOST_PADS: BoostPadDef[] = [
  // 4 Big Corner Boost Orbs
  { id: 'big-nw', x: -26.5, z: -43.5, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  { id: 'big-ne', x: 26.5, z: -43.5, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  { id: 'big-sw', x: -26.5, z: 43.5, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  { id: 'big-se', x: 26.5, z: 43.5, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  // 2 Big Midfield Sideline Boost Orbs
  { id: 'big-mid-w', x: -31.5, z: 0, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  { id: 'big-mid-e', x: 31.5, z: 0, isBig: true, amount: 100, respawnMs: SKYBALL_BIG_PAD_RESPAWN_MS, radius: 2.8 },
  // 8 Small Lane Boost Pads
  { id: 'sm-n-w', x: -15.5, z: -23.5, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-n-e', x: 15.5, z: -23.5, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-n-c', x: 0, z: -31.0, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-m-w', x: -14.5, z: 0, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-m-e', x: 14.5, z: 0, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-s-c', x: 0, z: 31.0, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-s-w', x: -15.5, z: 23.5, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
  { id: 'sm-s-e', x: 15.5, z: 23.5, isBig: false, amount: 28, respawnMs: SKYBALL_SMALL_PAD_RESPAWN_MS, radius: 2.2 },
];

const pitchTexCache = new Map<MapId, THREE.CanvasTexture>();

function createPitchTexture(mapDef: MapDefinition): THREE.CanvasTexture {
  const cached = pitchTexCache.get(mapDef.id);
  if (cached) return cached;

  const w = 1024;
  const h = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<
    MapId,
    { baseA: string; baseB: string; grid: string; line: string; accent: string }
  > = {
    sunset_skycore: {
      baseA: '#0b0816',
      baseB: '#120d22',
      grid: 'rgba(255, 0, 85, 0.22)',
      line: 'rgba(252, 238, 10, 0.92)',
      accent: 'rgba(255, 0, 85, 0.35)',
    },
    cyber_neon: {
      baseA: '#07070d',
      baseB: '#0d0e1a',
      grid: 'rgba(0, 240, 255, 0.22)',
      line: 'rgba(252, 238, 10, 0.95)',
      accent: 'rgba(157, 0, 255, 0.35)',
    },
    glacier_peaks: {
      baseA: '#07111e',
      baseB: '#0d1b2e',
      grid: 'rgba(0, 255, 204, 0.22)',
      line: 'rgba(0, 240, 255, 0.95)',
      accent: 'rgba(157, 0, 255, 0.32)',
    },
    volcanic_forge: {
      baseA: '#0c0608',
      baseB: '#150a0d',
      grid: 'rgba(255, 85, 0, 0.22)',
      line: 'rgba(252, 238, 10, 0.92)',
      accent: 'rgba(255, 0, 85, 0.32)',
    },
    sky_colosseum: {
      baseA: '#0a0b16',
      baseB: '#121324',
      grid: 'rgba(252, 238, 10, 0.18)',
      line: 'rgba(252, 238, 10, 0.94)',
      accent: 'rgba(0, 240, 255, 0.3)',
    },
  };

  const pal = palettes[mapDef.id];

  // Dark-asphalt cyber-turf alternating lanes
  const stripes = 14;
  const stripeH = h / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.baseA : pal.baseB;
    ctx.fillRect(0, i * stripeH, w, stripeH + 1);
  }

  // High-contrast team endzone neon washes (Top = -Z Cyan goal, Bottom = +Z Orange goal)
  const cyanGrad = ctx.createLinearGradient(0, 0, 0, h * 0.28);
  cyanGrad.addColorStop(0, 'rgba(0, 240, 255, 0.34)');
  cyanGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = cyanGrad;
  ctx.fillRect(0, 0, w, h * 0.28);

  const orangeGrad = ctx.createLinearGradient(0, h, 0, h * 0.72);
  orangeGrad.addColorStop(0, 'rgba(255, 107, 0, 0.34)');
  orangeGrad.addColorStop(1, 'rgba(255, 107, 0, 0)');
  ctx.fillStyle = orangeGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Crisp glowing circuit grid overlay
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 2.2;
  const cell = 64;
  for (let x = 0; x <= w; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Diagonal cyber-sector accent traces across midfield
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, h * 0.25);
  ctx.lineTo(w - 64, h * 0.75);
  ctx.moveTo(w - 64, h * 0.25);
  ctx.lineTo(64, h * 0.75);
  ctx.stroke();

  // Searing neon pitch markings (Cyberpunk Yellow / Cyan)
  ctx.shadowColor = pal.line;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 8;

  // Rounded touchline matching curved corners
  const pad = 28;
  const rCorner = 180;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, rCorner);
  ctx.stroke();

  // Midfield line
  ctx.beginPath();
  ctx.moveTo(pad, h / 2);
  ctx.lineTo(w - pad, h / 2);
  ctx.stroke();

  // Center circle & glowing kickoff node
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 165, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = pal.line;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 18, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (Electric Cyan top / Hyper Orange bottom)
  const boxW = 460;
  const boxH = 225;
  ctx.lineWidth = 7;
  ctx.shadowColor = '#00F0FF';
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.95)';
  ctx.strokeRect((w - boxW) / 2, pad, boxW, boxH);

  ctx.shadowColor = '#FF6B00';
  ctx.strokeStyle = 'rgba(255, 107, 0, 0.95)';
  ctx.strokeRect((w - boxW) / 2, h - pad - boxH, boxW, boxH);

  ctx.shadowBlur = 0;

  // Attacking lane chevrons
  ctx.fillStyle = 'rgba(0, 240, 255, 0.24)';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.34);
  ctx.lineTo(w / 2 + 58, h * 0.30);
  ctx.lineTo(w / 2 - 58, h * 0.30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 107, 0, 0.24)';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.66);
  ctx.lineTo(w / 2 + 58, h * 0.70);
  ctx.lineTo(w / 2 - 58, h * 0.70);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  pitchTexCache.set(mapDef.id, tex);
  return tex;
}

function createEnergyBarrierTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.62)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.16)');
  grad.addColorStop(0.84, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(255,255,255,0.44)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp glowing horizontal neon scanlines & vertical circuit ribs
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 2.5;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 2;
  for (let x = -256; x < 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 256, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

function createRoundedPitchShape(): THREE.Shape {
  const hw = SKYBALL_HALF_W;
  const hl = SKYBALL_HALF_L;
  const r = SKYBALL_CORNER_RADIUS;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hl);
  shape.lineTo(hw - r, -hl);
  shape.absarc(hw - r, -hl + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hl - r);
  shape.absarc(hw - r, hl - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-hw + r, hl);
  shape.absarc(-hw + r, hl - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hl + r);
  shape.absarc(-hw + r, -hl + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

interface BoostPadVisual {
  def: BoostPadDef;
  orbGroup: THREE.Object3D;
  ringMesh: THREE.Mesh;
}

/**
 * 1.5x Expanded Floating 3D Rocket Soccer Stadium for SKYBALL.
 * Features smoothly curved quarter-cylinder corners, banked lower wall ramps,
 * 14 respawning boost pads (6 big 100% orbs + 8 small lane pads),
 * instanced perimeter pylons, and map-themed materials for locked 60+ FPS.
 */
export class SkyballStadium {
  public readonly group = new THREE.Group();

  private pitchMat: THREE.MeshStandardMaterial;
  private deckMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.MeshBasicMaterial;
  private bankRampMat: THREE.MeshStandardMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private pylonMat: THREE.MeshStandardMaterial;
  private goalLineMats: THREE.MeshBasicMaterial[] = [];
  private goalFrameMats: THREE.MeshStandardMaterial[] = [];
  private goalFloorMats: THREE.MeshStandardMaterial[] = [];
  private powerUpRingMat: THREE.MeshStandardMaterial;
  private bigBoostOrbMat: THREE.MeshStandardMaterial;
  private smallBoostMat: THREE.MeshStandardMaterial;
  private padSocketMat: THREE.MeshStandardMaterial;

  private barrierTex: THREE.CanvasTexture;
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private powerUpRings: THREE.Mesh[] = [];
  private boostPadVisuals: BoostPadVisual[] = [];
  private emissiveMultiplier = 1.0;

  constructor(scene: THREE.Scene, initialMap?: MapDefinition) {
    const mapDef = initialMap ?? getMapDefinition(DEFAULT_LOBBY_MAP_ID);
    this.barrierTex = createEnergyBarrierTexture();

    const pitchTex = createPitchTexture(mapDef);
    this.pitchMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: pitchTex,
        emissiveIntensity: 0.34,
        roughness: 0.34,
        metalness: 0.42,
      })
    );

    this.deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0a0b16,
        roughness: 0.48,
        metalness: 0.72,
      })
    );

    this.wallMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(mapDef.badgeColor),
        map: this.barrierTex,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    this.bankRampMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d0e1a,
        emissive: new THREE.Color(mapDef.badgeColor),
        emissiveIntensity: 0.65,
        roughness: 0.28,
        metalness: 0.82,
      })
    );

    this.trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(mapDef.badgeColor),
        emissive: new THREE.Color(mapDef.badgeColor),
        emissiveIntensity: 1.95,
        roughness: 0.18,
        metalness: 0.8,
      })
    );

    this.pylonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d0e1a,
        roughness: 0.32,
        metalness: 0.88,
      })
    );

    this.powerUpRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 1.85,
        roughness: 0.18,
        metalness: 0.6,
      })
    );

    this.bigBoostOrbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcee0a,
        emissive: 0xfcee0a,
        emissiveIntensity: 2.35,
        roughness: 0.14,
        metalness: 0.4,
      })
    );

    this.smallBoostMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcee0a,
        emissive: 0xffaa00,
        emissiveIntensity: 1.9,
        roughness: 0.18,
        metalness: 0.5,
      })
    );

    this.padSocketMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0a0b16,
        roughness: 0.36,
        metalness: 0.86,
      })
    );

    this.buildPitchDeck();
    this.buildPerimeterWallsAndPylons();
    this.buildGoal('cyan', -SKYBALL_HALF_L);
    this.buildGoal('orange', SKYBALL_HALF_L);
    this.buildPowerUpPads();
    this.buildRespawningBoostPads();

    this.group.visible = false;
    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private buildPitchDeck(): void {
    const hw = SKYBALL_HALF_W;
    const hl = SKYBALL_HALF_L;
    const shape = createRoundedPitchShape();

    // Thick floating structural stadium hull
    const deckGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: 2.8, bevelEnabled: false, curveSegments: 8 })
    );
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, this.deckMat);
    deck.position.y = -0.06;
    deck.receiveShadow = true;
    this.group.add(deck);

    // Rounded pitch surface with normalized planar UVs matching our pitch canvas texture
    const pitchGeo = this.trackGeo(new THREE.ShapeGeometry(shape, 8));
    const pos = pitchGeo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const sx = pos.getX(i);
      const sy = pos.getY(i);
      uvs[i * 2] = (sx + hw) / (hw * 2);
      // Shape Y maps to world Z after rotateX(Math.PI / 2); top of canvas (v=1) = -Z Cyan end
      uvs[i * 2 + 1] = 1 - (sy + hl) / (hl * 2);
    }
    pitchGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    pitchGeo.rotateX(Math.PI / 2);

    const pitch = new THREE.Mesh(pitchGeo, this.pitchMat);
    pitch.position.y = 0.015;
    pitch.receiveShadow = true;
    this.group.add(pitch);
  }

  private buildPerimeterWallsAndPylons(): void {
    const hw = SKYBALL_HALF_W;
    const hl = SKYBALL_HALF_L;
    const r = SKYBALL_CORNER_RADIUS;
    const h = SKYBALL_WALL_HEIGHT;
    const gh = SKYBALL_GOAL_HEIGHT;
    const gw = SKYBALL_GOAL_HALF_W;

    const addWallSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      bottomY = 0,
      topY = h,
      withBankRamp = true
    ) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const segH = topY - bottomY;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const wallRotY = Math.atan2(-(z2 - z1), x2 - x1);

      const geo = this.trackGeo(new THREE.PlaneGeometry(len, segH));
      const mesh = new THREE.Mesh(geo, this.wallMat);
      mesh.position.set(mx, bottomY + segH * 0.5, mz);
      mesh.rotation.y = wallRotY;
      this.group.add(mesh);

      // Glowing top & bottom energy trim rails
      const railGeo = this.trackGeo(new THREE.BoxGeometry(len + 0.12, 0.28, 0.28));
      const topRail = new THREE.Mesh(railGeo, this.trimMat);
      topRail.position.set(mx, topY, mz);
      topRail.rotation.y = wallRotY;
      this.group.add(topRail);

      if (bottomY === 0) {
        const botRail = new THREE.Mesh(railGeo, this.trimMat);
        botRail.position.set(mx, 0.16, mz);
        botRail.rotation.y = wallRotY;
        this.group.add(botRail);

        // Banked lower wall ramp (inward-facing 45-degree bevel at floor seam!)
        if (withBankRamp) {
          // Compute inward unit normal pointing toward stadium center (0, 0)
          const dx = x2 - x1;
          const dz = z2 - z1;
          let inX = -dz / len;
          let inZ = dx / len;
          if (inX * -mx + inZ * -mz < 0) {
            inX = -inX;
            inZ = -inZ;
          }
          const rampGeo = this.trackGeo(new THREE.BoxGeometry(len + 0.16, 2.5, 0.45));
          const ramp = new THREE.Mesh(rampGeo, this.bankRampMat);
          ramp.position.set(mx + inX * 0.85, 0.88, mz + inZ * 0.85);
          // Align local +Z with inward normal, then tilt backward 45 deg into the wall
          const facingYaw = Math.atan2(inX, inZ);
          ramp.rotation.order = 'YXZ';
          ramp.rotation.y = facingYaw;
          ramp.rotation.x = -Math.PI / 4;
          this.group.add(ramp);
        }
      }
    };

    // Left & Right straight sidelines
    addWallSegment(-hw, -hl + r, -hw, hl - r);
    addWallSegment(hw, -hl + r, hw, hl - r);

    // 4 Smoothly Curved 6-Segment Quarter-Cylinder Corner Walls!
    const ARC_SEGS = 6;
    const cornerDefs: Array<{ cx: number; cz: number; a0: number; a1: number }> = [
      { cx: hw - r, cz: -hl + r, a0: -Math.PI / 2, a1: 0 }, // NE corner
      { cx: hw - r, cz: hl - r, a0: 0, a1: Math.PI / 2 }, // SE corner
      { cx: -hw + r, cz: hl - r, a0: Math.PI / 2, a1: Math.PI }, // SW corner
      { cx: -hw + r, cz: -hl + r, a0: Math.PI, a1: Math.PI * 1.5 }, // NW corner
    ];

    const pylonPositions: Array<[number, number]> = [
      [-hw, -hl + r],
      [-hw, -22],
      [-hw, 0],
      [-hw, 22],
      [-hw, hl - r],
      [hw, -hl + r],
      [hw, -22],
      [hw, 0],
      [hw, 22],
      [hw, hl - r],
      [-hw + r, -hl],
      [hw - r, -hl],
      [-hw + r, hl],
      [hw - r, hl],
      [-gw, -hl],
      [gw, -hl],
      [-gw, hl],
      [gw, hl],
    ];

    for (const c of cornerDefs) {
      for (let i = 0; i < ARC_SEGS; i++) {
        const t0 = c.a0 + ((c.a1 - c.a0) * i) / ARC_SEGS;
        const t1 = c.a0 + ((c.a1 - c.a0) * (i + 1)) / ARC_SEGS;
        const x1 = c.cx + Math.cos(t0) * r;
        const z1 = c.cz + Math.sin(t0) * r;
        const x2 = c.cx + Math.cos(t1) * r;
        const z2 = c.cz + Math.sin(t1) * r;
        addWallSegment(x1, z1, x2, z2);
        if (i === Math.floor(ARC_SEGS / 2)) {
          pylonPositions.push([x1, z1]);
        }
      }
    }

    // Cyan end wall (-Z) flanking goal + header above crossbar
    addWallSegment(-hw + r, -hl, -gw, -hl);
    addWallSegment(gw, -hl, hw - r, -hl);
    addWallSegment(-gw, -hl, gw, -hl, gh, h, false);

    // Orange end wall (+Z) flanking goal + header above crossbar
    addWallSegment(-hw + r, hl, -gw, hl);
    addWallSegment(gw, hl, hw - r, hl);
    addWallSegment(-gw, hl, gw, hl, gh, h, false);

    // Single-draw-call instanced structural perimeter pylons
    const pylonGeo = this.trackGeo(new THREE.BoxGeometry(0.8, h + 1.4, 0.8));
    const pylonInst = new THREE.InstancedMesh(pylonGeo, this.pylonMat, pylonPositions.length);
    const dummy = new THREE.Object3D();
    pylonPositions.forEach(([px, pz], idx) => {
      dummy.position.set(px, (h + 1.4) * 0.5 - 0.5, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pylonInst.setMatrixAt(idx, dummy.matrix);
    });
    pylonInst.instanceMatrix.needsUpdate = true;
    this.group.add(pylonInst);
  }

  private buildGoal(team: TeamId, zLine: number): void {
    const sign = zLine < 0 ? -1 : 1;
    const colorHex = TEAM_COLORS[team].hex;
    const gw = SKYBALL_GOAL_HALF_W;
    const gh = SKYBALL_GOAL_HEIGHT;
    const gd = SKYBALL_GOAL_DEPTH;

    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.65 * this.emissiveMultiplier,
        roughness: 0.22,
        metalness: 0.65,
      })
    );
    this.goalFrameMats.push(frameMat);

    const netMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        map: this.barrierTex,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: TEAM_COLORS[team].dark,
        emissive: colorHex,
        emissiveIntensity: 0.35 * this.emissiveMultiplier,
        roughness: 0.5,
        metalness: 0.4,
      })
    );
    this.goalFloorMats.push(floorMat);

    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.38, 0.44, gh, 10));
    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-gw, gh * 0.5, zLine);
    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(gw, gh * 0.5, zLine);
    this.group.add(leftPost, rightPost);

    const barGeo = this.trackGeo(new THREE.CylinderGeometry(0.38, 0.38, gw * 2 + 0.75, 10));
    barGeo.rotateZ(Math.PI / 2);
    const crossbar = new THREE.Mesh(barGeo, frameMat);
    crossbar.position.set(0, gh, zLine);
    this.group.add(crossbar);

    const goalFloorGeo = this.trackGeo(new THREE.BoxGeometry(gw * 2, 0.45, gd));
    const goalFloor = new THREE.Mesh(goalFloorGeo, floorMat);
    goalFloor.position.set(0, -0.2, zLine + sign * gd * 0.5);
    this.group.add(goalFloor);

    const backGeo = this.trackGeo(new THREE.PlaneGeometry(gw * 2, gh));
    const backWall = new THREE.Mesh(backGeo, netMat);
    backWall.position.set(0, gh * 0.5, zLine + sign * gd);
    this.group.add(backWall);

    const sideGeo = this.trackGeo(new THREE.PlaneGeometry(gd, gh));
    sideGeo.rotateY(Math.PI / 2);
    const leftNet = new THREE.Mesh(sideGeo, netMat);
    leftNet.position.set(-gw, gh * 0.5, zLine + sign * gd * 0.5);
    const rightNet = new THREE.Mesh(sideGeo, netMat);
    rightNet.position.set(gw, gh * 0.5, zLine + sign * gd * 0.5);
    this.group.add(leftNet, rightNet);

    const roofGeo = this.trackGeo(new THREE.PlaneGeometry(gw * 2, gd));
    roofGeo.rotateX(Math.PI / 2);
    const roofNet = new THREE.Mesh(roofGeo, netMat);
    roofNet.position.set(0, gh, zLine + sign * gd * 0.5);
    this.group.add(roofNet);

    const lineMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.goalLineMats.push(lineMat);
    const linePlane = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(gw * 2, gh)), lineMat);
    linePlane.position.set(0, gh * 0.5, zLine);
    this.group.add(linePlane);
  }

  private buildPowerUpPads(): void {
    const pads = this.getPowerUpPadPositions();
    const ringGeo = this.trackGeo(new THREE.RingGeometry(1.3, 1.75, 24));
    ringGeo.rotateX(-Math.PI / 2);

    for (const pad of pads) {
      const ring = new THREE.Mesh(ringGeo, this.powerUpRingMat);
      ring.position.set(pad.x, 0.05, pad.z);
      this.group.add(ring);
      this.powerUpRings.push(ring);
    }
  }

  private buildRespawningBoostPads(): void {
    const bigSocketGeo = this.trackGeo(new THREE.CylinderGeometry(1.7, 2.0, 0.2, 16));
    const smallSocketGeo = this.trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.14, 12));
    const bigOrbGeo = this.trackGeo(new THREE.OctahedronGeometry(1.15, 1));
    const bigHaloGeo = this.trackGeo(new THREE.TorusGeometry(1.5, 0.12, 8, 24));
    bigHaloGeo.rotateX(Math.PI / 2);
    const smallDiscGeo = this.trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 0.24, 8));

    for (const def of SKYBALL_BOOST_PADS) {
      const socket = new THREE.Mesh(def.isBig ? bigSocketGeo : smallSocketGeo, this.padSocketMat);
      socket.position.set(def.x, 0.08, def.z);
      this.group.add(socket);

      const ringGeo = this.trackGeo(
        new THREE.RingGeometry(def.isBig ? 1.75 : 1.15, def.isBig ? 2.15 : 1.45, 20)
      );
      ringGeo.rotateX(-Math.PI / 2);
      const ringMesh = new THREE.Mesh(ringGeo, def.isBig ? this.bigBoostOrbMat : this.smallBoostMat);
      ringMesh.position.set(def.x, 0.06, def.z);
      this.group.add(ringMesh);

      const orbGroup = new THREE.Group();
      orbGroup.position.set(def.x, def.isBig ? 1.45 : 0.3, def.z);

      if (def.isBig) {
        const orb = new THREE.Mesh(bigOrbGeo, this.bigBoostOrbMat);
        const halo = new THREE.Mesh(bigHaloGeo, this.bigBoostOrbMat);
        halo.position.y = -0.35;
        orbGroup.add(orb, halo);
      } else {
        const disc = new THREE.Mesh(smallDiscGeo, this.smallBoostMat);
        orbGroup.add(disc);
      }

      this.group.add(orbGroup);
      this.boostPadVisuals.push({ def, orbGroup, ringMesh });
    }
  }

  public getPowerUpPadPositions(): Array<{ key: string; x: number; z: number }> {
    return [
      { key: 'pad-nw', x: -20.5, z: -15.0 },
      { key: 'pad-ne', x: 20.5, z: -15.0 },
      { key: 'pad-sw', x: -20.5, z: 15.0 },
      { key: 'pad-se', x: 20.5, z: 15.0 },
      { key: 'pad-mid-w', x: -24.0, z: 0 },
      { key: 'pad-mid-e', x: 24.0, z: 0 },
      { key: 'pad-n-slot', x: 0, z: -21.5 },
      { key: 'pad-s-slot', x: 0, z: 21.5 },
    ];
  }

  /**
   * Symmetric kickoff formations scaled to the 1.5x pitch:
   * Striker, Wingers, Midfielders, and Dedicated Goalie/Sweeper.
   */
  public getKickoffSpawns(
    entries: Array<{ id: string; team: TeamId }>
  ): Map<string, { x: number; z: number; yaw: number }> {
    const result = new Map<string, { x: number; z: number; yaw: number }>();
    const cyanList = entries.filter((e) => e.team === 'cyan');
    const orangeList = entries.filter((e) => e.team === 'orange');

    const slots: Array<[number, number]> = [
      [0, 17.5], // Slot 0: Center Striker (closest to kickoff ball)
      [-14.5, 26.0], // Slot 1: Left Midfielder / Winger
      [0, 44.5], // Slot 2: Dedicated Goalie / Sweeper (back-center defending net!)
      [14.5, 26.0], // Slot 3: Right Midfielder / Winger
      [-9.0, 36.5], // Slot 4: Left Support Striker
      [9.0, 36.5], // Slot 5: Right Support Midfielder
    ];

    cyanList.forEach((p, idx) => {
      const [sx, dist] = slots[idx % slots.length];
      result.set(p.id, { x: sx, z: -dist, yaw: Math.PI });
    });

    orangeList.forEach((p, idx) => {
      const [sx, dist] = slots[idx % slots.length];
      result.set(p.id, { x: -sx, z: dist, yaw: 0 });
    });

    return result;
  }

  public applyMapTheme(mapDef: MapDefinition): void {
    const pitchTex = createPitchTexture(mapDef);
    this.pitchMat.map = pitchTex;
    this.pitchMat.emissiveMap = pitchTex;
    this.pitchMat.needsUpdate = true;
    this.deckMat.color.setHex(mapDef.tileSideColor);
    this.wallMat.color.set(mapDef.badgeColor);
    this.bankRampMat.emissive.set(mapDef.badgeColor);
    this.trimMat.color.set(mapDef.badgeColor);
    this.trimMat.emissive.set(mapDef.badgeColor);
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
    this.pitchMat.emissiveIntensity = 0.34 * this.emissiveMultiplier;
    this.bankRampMat.emissiveIntensity = 0.65 * this.emissiveMultiplier;
    this.trimMat.emissiveIntensity = 1.95 * this.emissiveMultiplier;
    this.powerUpRingMat.emissiveIntensity = 1.85 * this.emissiveMultiplier;
    this.bigBoostOrbMat.emissiveIntensity = 2.35 * this.emissiveMultiplier;
    this.smallBoostMat.emissiveIntensity = 1.9 * this.emissiveMultiplier;
    for (const mat of this.goalFrameMats) {
      mat.emissiveIntensity = 1.65 * this.emissiveMultiplier;
    }
    for (const mat of this.goalFloorMats) {
      mat.emissiveIntensity = 0.35 * this.emissiveMultiplier;
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public update(
    elapsedSec: number,
    boostPadRespawns?: Record<string, number>,
    nowEpoch = Date.now()
  ): void {
    if (!this.group.visible) return;
    this.barrierTex.offset.x = (elapsedSec * 0.11) % 1;
    this.trimMat.emissiveIntensity = (1.75 + Math.sin(elapsedSec * 3.8) * 0.35) * this.emissiveMultiplier;
    const pulse = 0.16 + Math.sin(elapsedSec * 3.4) * 0.06;
    for (const mat of this.goalLineMats) {
      mat.opacity = pulse;
    }
    const padScale = 0.96 + Math.sin(elapsedSec * 4.2) * 0.07;
    for (const r of this.powerUpRings) {
      r.scale.setScalar(padScale);
    }

    for (let i = 0; i < this.boostPadVisuals.length; i++) {
      const v = this.boostPadVisuals[i];
      const respawnAt = boostPadRespawns?.[v.def.id] ?? 0;
      const available = respawnAt <= nowEpoch;
      v.orbGroup.visible = available;
      v.ringMesh.visible = available;
      if (available) {
        if (v.def.isBig) {
          v.orbGroup.position.y = 1.45 + Math.sin(elapsedSec * 3.4 + i) * 0.24;
          v.orbGroup.rotation.y = elapsedSec * 1.9 + i;
        } else {
          v.orbGroup.scale.setScalar(0.95 + Math.sin(elapsedSec * 4.5 + i) * 0.1);
        }
      }
    }
  }

  public dispose(): void {
    this.barrierTex.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.ownedGeos = [];
    this.ownedMats = [];
    this.boostPadVisuals = [];
    this.group.clear();
  }
}
