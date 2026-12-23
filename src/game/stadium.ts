import * as THREE from 'three';
import type { MapId, TeamId } from '../types/game';
import {
  SKYBALL_CORNER_CHAMFER,
  SKYBALL_GOAL_DEPTH,
  SKYBALL_GOAL_HALF_W,
  SKYBALL_GOAL_HEIGHT,
  SKYBALL_HALF_L,
  SKYBALL_HALF_W,
  SKYBALL_WALL_HEIGHT,
  TEAM_COLORS,
} from './constants';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, type MapDefinition } from './maps';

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

  // Base pitch palette harmonized with each map's atmosphere while keeping crisp contrast for the ball
  const palettes: Record<
    MapId,
    { baseA: string; baseB: string; grid: string; line: string }
  > = {
    sunset_skycore: {
      baseA: '#2a223a',
      baseB: '#352a48',
      grid: 'rgba(255, 198, 130, 0.10)',
      line: 'rgba(255, 226, 175, 0.72)',
    },
    cyber_neon: {
      baseA: '#0b1024',
      baseB: '#121836',
      grid: 'rgba(0, 232, 255, 0.14)',
      line: 'rgba(92, 240, 255, 0.80)',
    },
    glacier_peaks: {
      baseA: '#274662',
      baseB: '#315678',
      grid: 'rgba(186, 238, 255, 0.14)',
      line: 'rgba(225, 248, 255, 0.85)',
    },
    volcanic_forge: {
      baseA: '#1d1618',
      baseB: '#281e20',
      grid: 'rgba(255, 118, 42, 0.13)',
      line: 'rgba(255, 184, 108, 0.78)',
    },
    sky_colosseum: {
      baseA: '#36312c',
      baseB: '#423c35',
      grid: 'rgba(232, 198, 134, 0.12)',
      line: 'rgba(248, 224, 168, 0.80)',
    },
  };

  const pal = palettes[mapDef.id];

  // Subtle striped stadium pitch bands
  const stripes = 12;
  const stripeH = h / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.baseA : pal.baseB;
    ctx.fillRect(0, i * stripeH, w, stripeH + 1);
  }

  // Team endzone ambient washes (Top = -Z Cyan goal, Bottom = +Z Orange goal)
  const cyanGrad = ctx.createLinearGradient(0, 0, 0, h * 0.28);
  cyanGrad.addColorStop(0, 'rgba(0, 229, 255, 0.24)');
  cyanGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = cyanGrad;
  ctx.fillRect(0, 0, w, h * 0.28);

  const orangeGrad = ctx.createLinearGradient(0, h, 0, h * 0.72);
  orangeGrad.addColorStop(0, 'rgba(255, 122, 26, 0.24)');
  orangeGrad.addColorStop(1, 'rgba(255, 122, 26, 0)');
  ctx.fillStyle = orangeGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Subtle hex / tech grid overlay
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 2;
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

  // Crisp glowing pitch markings
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 7;

  // Outer touchline inset
  const pad = 28;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Midfield line
  ctx.beginPath();
  ctx.moveTo(pad, h / 2);
  ctx.lineTo(w - pad, h / 2);
  ctx.stroke();

  // Center circle & kickoff spot
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 165, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = pal.line;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (Cyan top / Orange bottom)
  const boxW = 460;
  const boxH = 215;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
  ctx.strokeRect((w - boxW) / 2, pad, boxW, boxH);

  ctx.strokeStyle = 'rgba(255, 122, 26, 0.85)';
  ctx.strokeRect((w - boxW) / 2, h - pad - boxH, boxW, boxH);

  // Subtle floor arrow chevrons pointing toward each opponent goal
  ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.34);
  ctx.lineTo(w / 2 + 54, h * 0.30);
  ctx.lineTo(w / 2 - 54, h * 0.30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 122, 26, 0.16)';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.66);
  ctx.lineTo(w / 2 + 54, h * 0.70);
  ctx.lineTo(w / 2 - 54, h * 0.70);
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

  // Vertical gradient so walls are grounded near the pitch and airy toward the sky
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.42)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(255,255,255,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp holographic energy scanlines + diagonal lattice
  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (let x = -256; x < 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 256, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

/**
 * Floating 3D Hover-Craft Rocket Soccer stadium for SKYBALL.
 * Built with chamfered corners, translucent energy barrier walls, glowing Cyan/Orange goals,
 * instanced structural pylons, and map-themed pitch & trim materials for locked 60+ FPS.
 */
export class SkyballStadium {
  public readonly group = new THREE.Group();

  private pitchMat: THREE.MeshStandardMaterial;
  private deckMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.MeshBasicMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private pylonMat: THREE.MeshStandardMaterial;
  private goalLineMats: THREE.MeshBasicMaterial[] = [];
  private padRingMat: THREE.MeshStandardMaterial;

  private barrierTex: THREE.CanvasTexture;
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private padRings: THREE.Mesh[] = [];

  constructor(scene: THREE.Scene, initialMap?: MapDefinition) {
    const mapDef = initialMap ?? getMapDefinition(DEFAULT_LOBBY_MAP_ID);
    this.barrierTex = createEnergyBarrierTexture();

    this.pitchMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: createPitchTexture(mapDef),
        roughness: 0.42,
        metalness: 0.25,
      })
    );

    this.deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: mapDef.tileSideColor,
        roughness: 0.62,
        metalness: 0.45,
      })
    );

    this.wallMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(mapDef.badgeColor),
        map: this.barrierTex,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    this.trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(mapDef.badgeColor),
        emissive: new THREE.Color(mapDef.badgeColor),
        emissiveIntensity: 1.25,
        roughness: 0.25,
        metalness: 0.75,
      })
    );

    this.pylonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x242a38,
        roughness: 0.45,
        metalness: 0.78,
      })
    );

    this.padRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0xffb703,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.6,
      })
    );

    this.buildPitchDeck();
    this.buildPerimeterWallsAndPylons();
    this.buildGoal('cyan', -SKYBALL_HALF_L);
    this.buildGoal('orange', SKYBALL_HALF_L);
    this.buildBoostPads();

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
    const c = SKYBALL_CORNER_CHAMFER;

    // Octagonal chamfered pitch slab (matches our 45-degree corner physics walls!)
    const shape = new THREE.Shape();
    shape.moveTo(-hw + c, -hl);
    shape.lineTo(hw - c, -hl);
    shape.lineTo(hw, -hl + c);
    shape.lineTo(hw, hl - c);
    shape.lineTo(hw - c, hl);
    shape.lineTo(-hw + c, hl);
    shape.lineTo(-hw, hl - c);
    shape.lineTo(-hw, -hl + c);
    shape.closePath();

    // Thick structural underside floating hull
    const deckGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false })
    );
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, this.deckMat);
    deck.position.y = -0.06;
    deck.receiveShadow = true;
    this.group.add(deck);

    // Crisp UV-mapped top pitch surface
    const pitchGeo = this.trackGeo(new THREE.PlaneGeometry(hw * 2, hl * 2));
    pitchGeo.rotateX(-Math.PI / 2);
    const pitch = new THREE.Mesh(pitchGeo, this.pitchMat);
    pitch.position.y = 0.01;
    pitch.receiveShadow = true;
    this.group.add(pitch);
  }

  private buildPerimeterWallsAndPylons(): void {
    const hw = SKYBALL_HALF_W;
    const hl = SKYBALL_HALF_L;
    const c = SKYBALL_CORNER_CHAMFER;
    const h = SKYBALL_WALL_HEIGHT;
    const gh = SKYBALL_GOAL_HEIGHT;
    const gw = SKYBALL_GOAL_HALF_W;

    const addWallSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      bottomY = 0,
      topY = h
    ) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const segH = topY - bottomY;
      const geo = this.trackGeo(new THREE.PlaneGeometry(len, segH));
      const mesh = new THREE.Mesh(geo, this.wallMat);
      mesh.position.set((x1 + x2) * 0.5, bottomY + segH * 0.5, (z1 + z2) * 0.5);
      mesh.rotation.y = Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2;
      this.group.add(mesh);

      // Glowing top & bottom energy trim rails
      const railGeo = this.trackGeo(new THREE.BoxGeometry(len, 0.24, 0.24));
      const topRail = new THREE.Mesh(railGeo, this.trimMat);
      topRail.position.set((x1 + x2) * 0.5, topY, (z1 + z2) * 0.5);
      topRail.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      this.group.add(topRail);

      if (bottomY === 0) {
        const botRail = new THREE.Mesh(railGeo, this.trimMat);
        botRail.position.set((x1 + x2) * 0.5, 0.14, (z1 + z2) * 0.5);
        botRail.rotation.y = topRail.rotation.y;
        this.group.add(botRail);
      }
    };

    // Left & Right sidelines
    addWallSegment(-hw, -hl + c, -hw, hl - c);
    addWallSegment(hw, -hl + c, hw, hl - c);

    // 4 Chamfered 45-degree corner walls
    addWallSegment(-hw + c, -hl, -hw, -hl + c);
    addWallSegment(hw - c, -hl, hw, -hl + c);
    addWallSegment(-hw, hl - c, -hw + c, hl);
    addWallSegment(hw, hl - c, hw - c, hl);

    // Cyan end wall (-Z) flanking goal + header above crossbar
    addWallSegment(-hw + c, -hl, -gw, -hl);
    addWallSegment(gw, -hl, hw - c, -hl);
    addWallSegment(-gw, -hl, gw, -hl, gh, h);

    // Orange end wall (+Z) flanking goal + header above crossbar
    addWallSegment(-hw + c, hl, -gw, hl);
    addWallSegment(gw, hl, hw - c, hl);
    addWallSegment(-gw, hl, gw, hl, gh, h);

    // Instanced perimeter structural pylons (1 draw call for all 24 pylons!)
    const pylonPositions: Array<[number, number]> = [
      [-hw, -hl + c],
      [-hw, -16],
      [-hw, 0],
      [-hw, 16],
      [-hw, hl - c],
      [hw, -hl + c],
      [hw, -16],
      [hw, 0],
      [hw, 16],
      [hw, hl - c],
      [-hw + c, -hl],
      [hw - c, -hl],
      [-hw + c, hl],
      [hw - c, hl],
      [-gw, -hl],
      [gw, -hl],
      [-gw, hl],
      [gw, hl],
    ];

    const pylonGeo = this.trackGeo(new THREE.BoxGeometry(0.65, h + 1.2, 0.65));
    const pylonInst = new THREE.InstancedMesh(pylonGeo, this.pylonMat, pylonPositions.length);
    const dummy = new THREE.Object3D();
    pylonPositions.forEach(([px, pz], idx) => {
      dummy.position.set(px, (h + 1.2) * 0.5 - 0.5, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pylonInst.setMatrixAt(idx, dummy.matrix);
    });
    pylonInst.instanceMatrix.needsUpdate = true;
    this.group.add(pylonInst);
  }

  private buildGoal(team: TeamId, zLine: number): void {
    const sign = zLine < 0 ? -1 : 1; // direction extending outward behind goal line
    const colorHex = TEAM_COLORS[team].hex;
    const gw = SKYBALL_GOAL_HALF_W;
    const gh = SKYBALL_GOAL_HEIGHT;
    const gd = SKYBALL_GOAL_DEPTH;

    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.65,
        roughness: 0.22,
        metalness: 0.65,
      })
    );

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
        emissiveIntensity: 0.35,
        roughness: 0.5,
        metalness: 0.4,
      })
    );

    // Goalposts + Crossbar
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, gh, 10));
    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-gw, gh * 0.5, zLine);
    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(gw, gh * 0.5, zLine);
    this.group.add(leftPost, rightPost);

    const barGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.32, gw * 2 + 0.6, 10));
    barGeo.rotateZ(Math.PI / 2);
    const crossbar = new THREE.Mesh(barGeo, frameMat);
    crossbar.position.set(0, gh, zLine);
    this.group.add(crossbar);

    // Goal box floor
    const goalFloorGeo = this.trackGeo(new THREE.BoxGeometry(gw * 2, 0.4, gd));
    const goalFloor = new THREE.Mesh(goalFloorGeo, floorMat);
    goalFloor.position.set(0, -0.18, zLine + sign * gd * 0.5);
    this.group.add(goalFloor);

    // Back wall, side walls, and roof of the glowing net pocket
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

    // Holographic goal-line sensor strip
    const lineMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.goalLineMats.push(lineMat);
    const linePlane = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(gw * 2, gh)), lineMat);
    linePlane.position.set(0, gh * 0.5, zLine);
    this.group.add(linePlane);
  }

  private buildBoostPads(): void {
    const pads = this.getPowerUpPadPositions();
    const ringGeo = this.trackGeo(new THREE.RingGeometry(1.15, 1.55, 24));
    ringGeo.rotateX(-Math.PI / 2);

    for (const pad of pads) {
      const ring = new THREE.Mesh(ringGeo, this.padRingMat);
      ring.position.set(pad.x, 0.05, pad.z);
      this.group.add(ring);
      this.padRings.push(ring);
    }
  }

  public getPowerUpPadPositions(): Array<{ key: string; x: number; z: number }> {
    return [
      { key: 'pad-nw', x: -14.5, z: -15.5 },
      { key: 'pad-ne', x: 14.5, z: -15.5 },
      { key: 'pad-sw', x: -14.5, z: 15.5 },
      { key: 'pad-se', x: 14.5, z: 15.5 },
    ];
  }

  /**
   * Computes crisp symmetric kickoff formations for Cyan (-Z half, facing +Z) and Orange (+Z half, facing -Z).
   */
  public getKickoffSpawns(
    entries: Array<{ id: string; team: TeamId }>
  ): Map<string, { x: number; z: number; yaw: number }> {
    const result = new Map<string, { x: number; z: number; yaw: number }>();
    const cyanList = entries.filter((e) => e.team === 'cyan');
    const orangeList = entries.filter((e) => e.team === 'orange');

    // Formation offsets [x, distFromCenter] — striker, wingers, midfield, sweeper/keeper
    const slots: Array<[number, number]> = [
      [0, 12.5],
      [-9.5, 17.5],
      [9.5, 17.5],
      [-5.5, 24.5],
      [5.5, 24.5],
      [0, 28.5],
    ];

    cyanList.forEach((p, idx) => {
      const [sx, dist] = slots[idx % slots.length];
      // Cyan starts on -Z half and faces +Z (forward is -sin(yaw), -cos(yaw) -> yaw = PI faces +Z)
      result.set(p.id, { x: sx, z: -dist, yaw: Math.PI });
    });

    orangeList.forEach((p, idx) => {
      const [sx, dist] = slots[idx % slots.length];
      // Orange starts on +Z half and faces -Z (yaw = 0 faces -Z)
      result.set(p.id, { x: -sx, z: dist, yaw: 0 });
    });

    return result;
  }

  public applyMapTheme(mapDef: MapDefinition): void {
    this.pitchMat.map = createPitchTexture(mapDef);
    this.pitchMat.needsUpdate = true;
    this.deckMat.color.setHex(mapDef.tileSideColor);
    this.wallMat.color.set(mapDef.badgeColor);
    this.trimMat.color.set(mapDef.badgeColor);
    this.trimMat.emissive.set(mapDef.badgeColor);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public update(elapsedSec: number): void {
    if (!this.group.visible) return;
    this.barrierTex.offset.x = (elapsedSec * 0.08) % 1;
    const pulse = 0.16 + Math.sin(elapsedSec * 3.4) * 0.06;
    for (const mat of this.goalLineMats) {
      mat.opacity = pulse;
    }
    const padScale = 0.96 + Math.sin(elapsedSec * 4.2) * 0.07;
    for (const r of this.padRings) {
      r.scale.setScalar(padScale);
    }
  }

  public dispose(): void {
    this.barrierTex.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.ownedGeos = [];
    this.ownedMats = [];
    this.group.clear();
  }
}
