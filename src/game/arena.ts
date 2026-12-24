import * as THREE from 'three';
import type { TilePhase } from '../types/game';
import { ARENA_MAX_RINGS, ARENA_RINGS, HEX_GAP, HEX_RADIUS } from './constants';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, type MapDefinition } from './maps';
import {
  getCenterMedallionTexture,
  getMapTileSideTexture,
  getMapTileTexture,
  getMoltenCrackTexture,
  getTileEmissiveGridTexture,
} from './textures';

export interface HexTile {
  index: number;
  key: string;
  q: number;
  r: number;
  ring: number;
  x: number;
  z: number;
  phase: TilePhase;
  warnAt: number | null;
  dropAt: number | null;
  y: number;
  vy: number;
  rotX: number;
  rotZ: number;
  tiltX: number;
  tiltZ: number;
  baseTopColor: number;
  baseRimColor: number;
}

const SQRT3 = Math.sqrt(3);

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexRing(q: number, r: number): number {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r));
}

export function axialToWorld(q: number, r: number): { x: number; z: number } {
  const spacing = HEX_RADIUS;
  const x = spacing * SQRT3 * (q + r / 2);
  const z = spacing * 1.5 * r;
  return { x, z };
}

export function worldToAxialRound(x: number, z: number): { q: number; r: number } {
  const qf = ((SQRT3 / 3) * x - (1 / 3) * z) / HEX_RADIUS;
  const rf = ((2 / 3) * z) / HEX_RADIUS;
  const sf = -qf - rf;

  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }

  return { q, r };
}

/**
 * High-performance dynamically-sized hexagonal arena (up to 11 rings / 397 tiles)
 * rendered in just 4 InstancedMesh draw calls (top faces, thick monolith sides,
 * metallic bezels, and additive molten-fissure warning caps).
 */
export class HexArena {
  public readonly group = new THREE.Group();
  public readonly tiles = new Map<string, HexTile>();
  public readonly ringTiles = new Map<number, HexTile[]>();
  private tileList: HexTile[] = [];
  private activeRings = ARENA_RINGS;

  private topGeo: THREE.CylinderGeometry;
  private monolithGeo: THREE.CylinderGeometry;
  private rimGeo: THREE.CylinderGeometry;
  private crackGeo: THREE.CircleGeometry;
  private medallionGeo: THREE.CircleGeometry;

  private topMat: THREE.MeshStandardMaterial;
  private sideMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private crackMat: THREE.MeshBasicMaterial;
  private medallionMat: THREE.MeshStandardMaterial;

  private topInst: THREE.InstancedMesh;
  private monolithInst: THREE.InstancedMesh;
  private rimInst: THREE.InstancedMesh;
  private crackInst: THREE.InstancedMesh;
  private medallionMesh: THREE.Mesh;

  private currentMap: MapDefinition;
  private emissiveMultiplier = 1.0;

  // Reusable zero-GC scratch objects
  private dummy = new THREE.Object3D();
  private zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private colorScratch = new THREE.Color();
  private colorScratch2 = new THREE.Color();
  private warnStartCol = new THREE.Color(0xffa438);
  private warnEndCol = new THREE.Color(0xff3b18);

  constructor(scene: THREE.Scene, initialMap?: MapDefinition) {
    this.currentMap = initialMap ?? getMapDefinition(DEFAULT_LOBBY_MAP_ID);
    const innerR = HEX_RADIUS - HEX_GAP;

    // Pre-build tile metadata up to ARENA_MAX_RINGS (397 tiles) so resizing rings is zero-allocation!
    let idx = 0;
    for (let q = -ARENA_MAX_RINGS; q <= ARENA_MAX_RINGS; q++) {
      const r1 = Math.max(-ARENA_MAX_RINGS, -q - ARENA_MAX_RINGS);
      const r2 = Math.min(ARENA_MAX_RINGS, -q + ARENA_MAX_RINGS);
      for (let r = r1; r <= r2; r++) {
        const ring = hexRing(q, r);
        const { x, z } = axialToWorld(q, r);
        const key = hexKey(q, r);

        const tile: HexTile = {
          index: idx++,
          key,
          q,
          r,
          ring,
          x,
          z,
          phase: 'intact',
          warnAt: null,
          dropAt: null,
          y: 0,
          vy: 0,
          rotX: 0,
          rotZ: 0,
          tiltX: (Math.random() - 0.5) * 1.9,
          tiltZ: (Math.random() - 0.5) * 1.9,
          baseTopColor: 0xffffff,
          baseRimColor: 0xdba94e,
        };
        this.tiles.set(key, tile);
        this.tileList.push(tile);
        const list = this.ringTiles.get(ring) ?? [];
        list.push(tile);
        this.ringTiles.set(ring, list);
      }
    }

    const count = this.tileList.length;

    // Shared geometries (all 169 tiles drawn in 4 batched InstancedMesh calls!)
    this.topGeo = new THREE.CylinderGeometry(innerR * 0.9, innerR * 0.94, 0.24, 6);
    this.monolithGeo = new THREE.CylinderGeometry(innerR * 0.93, innerR * 0.83, 1.85, 6);
    this.rimGeo = new THREE.CylinderGeometry(innerR * 0.995, innerR * 0.955, 0.28, 6);
    this.crackGeo = new THREE.CircleGeometry(innerR * 0.91, 6);
    this.crackGeo.rotateX(-Math.PI / 2);
    this.crackGeo.rotateY(Math.PI / 6);

    this.medallionGeo = new THREE.CircleGeometry(innerR * 0.89, 6);
    this.medallionGeo.rotateX(-Math.PI / 2);
    this.medallionGeo.rotateY(Math.PI / 6);

    // Instance-tinted materials (base material color stays white so instanceColor controls exact shade)
    this.topMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getMapTileTexture(this.currentMap.tileTextureStyle),
      emissive: new THREE.Color(this.currentMap.tileEmissiveColor),
      emissiveMap: getTileEmissiveGridTexture(this.currentMap.tileTextureStyle),
      emissiveIntensity: this.currentMap.tileEmissiveIntensity,
      roughness: this.currentMap.tileRoughness,
      metalness: this.currentMap.tileMetalness,
    });
    this.sideMat = new THREE.MeshStandardMaterial({
      color: this.currentMap.tileSideColor,
      map: getMapTileSideTexture(this.currentMap.tileTextureStyle),
      roughness: 0.72,
      metalness: 0.32,
    });
    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(this.currentMap.rimEmissiveColor),
      emissiveIntensity: this.currentMap.rimEmissiveIntensity,
      roughness: this.currentMap.rimRoughness,
      metalness: this.currentMap.rimMetalness,
    });
    this.crackMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: getMoltenCrackTexture(),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.medallionMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getCenterMedallionTexture(),
      emissive: new THREE.Color(0xfcee0a),
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.44,
    });

    this.topInst = new THREE.InstancedMesh(this.topGeo, this.topMat, count);
    this.topInst.receiveShadow = true;
    this.topInst.frustumCulled = false;

    this.monolithInst = new THREE.InstancedMesh(this.monolithGeo, this.sideMat, count);
    this.monolithInst.receiveShadow = true;
    this.monolithInst.frustumCulled = false;

    this.rimInst = new THREE.InstancedMesh(this.rimGeo, this.rimMat, count);
    this.rimInst.receiveShadow = true;
    this.rimInst.frustumCulled = false;

    this.crackInst = new THREE.InstancedMesh(this.crackGeo, this.crackMat, count);
    this.crackInst.frustumCulled = false;

    this.medallionMesh = new THREE.Mesh(this.medallionGeo, this.medallionMat);
    this.medallionMesh.position.y = 0.025;
    this.medallionMesh.receiveShadow = true;

    this.group.add(this.monolithInst, this.rimInst, this.topInst, this.crackInst, this.medallionMesh);
    scene.add(this.group);

    this.applyMapTheme(this.currentMap);
  }

  /**
   * Instantly re-themes all instanced hex tiles to match the active map's textures,
   * emissive neon circuit grid, ring colors, surface PBR roughness/metalness, and warning fissure palette.
   */
  public applyMapTheme(mapDef: MapDefinition): void {
    this.currentMap = mapDef;

    this.topMat.map = getMapTileTexture(mapDef.tileTextureStyle);
    this.topMat.emissive.setHex(mapDef.tileEmissiveColor);
    this.topMat.emissiveMap = getTileEmissiveGridTexture(mapDef.tileTextureStyle);
    this.topMat.emissiveIntensity = mapDef.tileEmissiveIntensity * this.emissiveMultiplier;
    this.topMat.roughness = mapDef.tileRoughness;
    this.topMat.metalness = mapDef.tileMetalness;
    this.topMat.needsUpdate = true;

    this.sideMat.map = getMapTileSideTexture(mapDef.tileTextureStyle);
    this.sideMat.color.setHex(mapDef.tileSideColor);
    this.sideMat.needsUpdate = true;

    this.rimMat.roughness = mapDef.rimRoughness;
    this.rimMat.metalness = mapDef.rimMetalness;
    this.rimMat.emissive.setHex(mapDef.rimEmissiveColor);
    this.rimMat.emissiveIntensity = mapDef.rimEmissiveIntensity * this.emissiveMultiplier;
    this.rimMat.needsUpdate = true;

    this.warnStartCol.setHex(mapDef.warnStartColor);
    this.warnEndCol.setHex(mapDef.warnEndColor);

    this.medallionMesh.visible = mapDef.id === 'sky_colosseum';

    // Recompute per-tile base ring colors with subtle natural stone/metal variation
    for (const tile of this.tileList) {
      const topPalette = mapDef.ringTopColors;
      const rimPalette = mapDef.ringRimColors;
      const baseTop = topPalette[Math.min(tile.ring, topPalette.length - 1)];
      const baseRim = rimPalette[Math.min(tile.ring, rimPalette.length - 1)];
      const jitter = ((Math.abs(tile.q * 7 + tile.r * 13) % 3) - 1) * 0x040404;

      tile.baseTopColor = Math.max(0x080808, Math.min(0xffffff, baseTop + (tile.ring === 0 ? 0 : jitter)));
      tile.baseRimColor = baseRim;
    }

    this.reset();
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
    this.topMat.emissiveIntensity = this.currentMap.tileEmissiveIntensity * this.emissiveMultiplier;
    this.rimMat.emissiveIntensity = this.currentMap.rimEmissiveIntensity * this.emissiveMultiplier;
    this.medallionMat.emissiveIntensity = 0.22 * this.emissiveMultiplier;
  }

  public setUndersideVisible(receiveShadows: boolean): void {
    // Keep monolith sides visible on all quality tiers so floating hexes never look paper-thin;
    // toggle shadow reception cleanly when shadows are turned off.
    this.monolithInst.visible = true;
    this.topInst.receiveShadow = receiveShadows;
    this.rimInst.receiveShadow = receiveShadows;
    this.monolithInst.receiveShadow = receiveShadows;
    this.medallionMesh.receiveShadow = receiveShadows;
  }

  private writeTileMatrices(
    tile: HexTile,
    px: number,
    py: number,
    pz: number,
    rx: number,
    rz: number,
    showCrack: boolean
  ): void {
    const i = tile.index;

    this.dummy.rotation.set(rx, 0, rz);
    this.dummy.scale.set(1, 1, 1);

    this.dummy.position.set(px, py - 0.1, pz);
    this.dummy.updateMatrix();
    this.topInst.setMatrixAt(i, this.dummy.matrix);

    this.dummy.position.set(px, py - 0.18, pz);
    this.dummy.updateMatrix();
    this.rimInst.setMatrixAt(i, this.dummy.matrix);

    this.dummy.position.set(px, py - 1.05, pz);
    this.dummy.updateMatrix();
    this.monolithInst.setMatrixAt(i, this.dummy.matrix);

    if (showCrack) {
      this.dummy.position.set(px, py + 0.032, pz);
      this.dummy.updateMatrix();
      this.crackInst.setMatrixAt(i, this.dummy.matrix);
    } else {
      this.crackInst.setMatrixAt(i, this.zeroMatrix);
    }

    if (tile.ring === 0 && this.medallionMesh.visible) {
      this.medallionMesh.position.set(px, py + 0.028, pz);
      this.medallionMesh.rotation.set(rx, 0, rz);
    }
  }

  public getActiveRings(): number {
    return this.activeRings;
  }

  public reset(activeRings: number = this.activeRings): void {
    this.activeRings = Math.max(3, Math.min(ARENA_MAX_RINGS, Math.round(activeRings)));

    for (const tile of this.tileList) {
      tile.warnAt = null;
      tile.dropAt = null;
      tile.vy = 0;
      tile.rotX = 0;
      tile.rotZ = 0;

      if (tile.ring > this.activeRings) {
        tile.phase = 'gone';
        tile.y = -120;
        this.topInst.setMatrixAt(tile.index, this.zeroMatrix);
        this.rimInst.setMatrixAt(tile.index, this.zeroMatrix);
        this.monolithInst.setMatrixAt(tile.index, this.zeroMatrix);
        this.crackInst.setMatrixAt(tile.index, this.zeroMatrix);
      } else {
        tile.phase = 'intact';
        tile.y = 0;
        this.writeTileMatrices(tile, tile.x, 0, tile.z, 0, 0, false);

        this.colorScratch.setHex(tile.baseTopColor);
        this.topInst.setColorAt(tile.index, this.colorScratch);

        this.colorScratch.setHex(tile.baseRimColor);
        this.rimInst.setColorAt(tile.index, this.colorScratch);

        this.crackInst.setColorAt(tile.index, this.warnStartCol);
      }
    }

    this.medallionMesh.visible = this.currentMap.id === 'sky_colosseum';
    this.medallionMesh.position.set(0, 0.028, 0);
    this.medallionMesh.rotation.set(0, 0, 0);

    this.markAllDirty();
  }

  private markAllDirty(): void {
    this.topInst.instanceMatrix.needsUpdate = true;
    this.rimInst.instanceMatrix.needsUpdate = true;
    this.monolithInst.instanceMatrix.needsUpdate = true;
    this.crackInst.instanceMatrix.needsUpdate = true;
    if (this.topInst.instanceColor) this.topInst.instanceColor.needsUpdate = true;
    if (this.rimInst.instanceColor) this.rimInst.instanceColor.needsUpdate = true;
    if (this.crackInst.instanceColor) this.crackInst.instanceColor.needsUpdate = true;
  }

  public applyDropSchedule(schedule: Record<string, { warnAt: number; dropAt: number }>): void {
    for (const [key, timing] of Object.entries(schedule)) {
      const tile = this.tiles.get(key);
      if (!tile) continue;
      tile.warnAt = timing.warnAt;
      tile.dropAt = timing.dropAt;
    }
  }

  public update(dt: number, nowEpochMs: number, elapsedSec: number): void {
    // Subtle electric breathing pulse on the hex circuit grid (single uniform update = zero FPS overhead)
    this.topMat.emissiveIntensity =
      this.currentMap.tileEmissiveIntensity *
      this.emissiveMultiplier *
      (0.88 + 0.16 * Math.sin(elapsedSec * 2.2));

    let matrixDirty = false;
    let colorDirty = false;

    for (let idx = 0; idx < this.tileList.length; idx++) {
      const tile = this.tileList[idx];
      if (tile.phase === 'gone') continue;

      if (tile.dropAt !== null && nowEpochMs >= tile.dropAt) {
        tile.phase = 'falling';
      } else if (tile.warnAt !== null && tile.dropAt !== null && nowEpochMs >= tile.warnAt) {
        const span = Math.max(1, tile.dropAt - tile.warnAt);
        const progress = Math.min(1, Math.max(0, (nowEpochMs - tile.warnAt) / span));
        tile.phase = progress < 0.5 ? 'cracked' : 'shaking';
      }

      if (
        (tile.phase === 'cracked' || tile.phase === 'shaking') &&
        tile.warnAt !== null &&
        tile.dropAt !== null
      ) {
        const span = Math.max(1, tile.dropAt - tile.warnAt);
        const progress = Math.min(1, Math.max(0, (nowEpochMs - tile.warnAt) / span));

        if (tile.phase === 'cracked') {
          // Stage 2: Cracked / Warning — glowing hairline fissures & amber trim, steady floor (readable early!)
          const stageT = progress * 2.0; // 0..1 within cracked stage
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (4.5 + stageT * 3.5));

          this.colorScratch
            .setHex(tile.baseTopColor)
            .lerp(this.colorScratch2.setHex(0x2d2428), 0.18 + stageT * 0.22);
          this.topInst.setColorAt(tile.index, this.colorScratch);

          this.colorScratch
            .setHex(tile.baseRimColor)
            .lerp(this.warnStartCol, 0.55 + stageT * 0.45);
          this.rimInst.setColorAt(tile.index, this.colorScratch);

          this.colorScratch2.copy(this.warnStartCol).multiplyScalar(0.55 + pulse * 0.35);
          this.crackInst.setColorAt(tile.index, this.colorScratch2);

          this.writeTileMatrices(tile, tile.x, 0, tile.z, 0, 0, true);
        } else {
          // Stage 3: Shaking — intense crimson-hot cracks + escalating physical tremor right before falling!
          const stageT = (progress - 0.5) * 2.0; // 0..1 within shaking stage
          const flashRate = 10 + stageT * 18;
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * flashRate);

          this.colorScratch
            .setHex(tile.baseTopColor)
            .lerp(this.colorScratch2.setHex(0x1f1418), 0.42 + stageT * 0.32);
          this.topInst.setColorAt(tile.index, this.colorScratch);

          this.colorScratch.copy(this.warnStartCol).lerp(this.warnEndCol, 0.35 + stageT * 0.65);
          this.rimInst.setColorAt(tile.index, this.colorScratch);

          this.colorScratch2.copy(this.colorScratch).multiplyScalar(1.0 + pulse * 0.85);
          this.crackInst.setColorAt(tile.index, this.colorScratch2);

          const shake = (0.07 + stageT * 0.18) * (0.45 + pulse * 0.55);
          const tiltJitter = (0.02 + stageT * 0.055) * (Math.random() - 0.5);
          this.writeTileMatrices(
            tile,
            tile.x + (Math.random() - 0.5) * shake,
            (Math.random() - 0.5) * shake * 0.7 - stageT * 0.08,
            tile.z + (Math.random() - 0.5) * shake,
            tiltJitter,
            -tiltJitter,
            true
          );
        }

        matrixDirty = true;
        colorDirty = true;
      } else if (tile.phase === 'falling') {
        tile.vy -= 36 * dt;
        tile.y += tile.vy * dt;
        tile.rotX += tile.tiltX * dt;
        tile.rotZ += tile.tiltZ * dt;

        if (tile.y < -36) {
          tile.phase = 'gone';
          this.topInst.setMatrixAt(tile.index, this.zeroMatrix);
          this.rimInst.setMatrixAt(tile.index, this.zeroMatrix);
          this.monolithInst.setMatrixAt(tile.index, this.zeroMatrix);
          this.crackInst.setMatrixAt(tile.index, this.zeroMatrix);
          if (tile.ring === 0) this.medallionMesh.visible = false;
        } else {
          this.writeTileMatrices(tile, tile.x, tile.y, tile.z, tile.rotX, tile.rotZ, true);
        }
        matrixDirty = true;
      }
    }

    if (matrixDirty) {
      this.topInst.instanceMatrix.needsUpdate = true;
      this.rimInst.instanceMatrix.needsUpdate = true;
      this.monolithInst.instanceMatrix.needsUpdate = true;
      this.crackInst.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty) {
      if (this.topInst.instanceColor) this.topInst.instanceColor.needsUpdate = true;
      if (this.rimInst.instanceColor) this.rimInst.instanceColor.needsUpdate = true;
      if (this.crackInst.instanceColor) this.crackInst.instanceColor.needsUpdate = true;
    }
  }

  public isSupported(x: number, z: number): boolean {
    const { q, r } = worldToAxialRound(x, z);
    const tile = this.tiles.get(hexKey(q, r));
    if (
      tile &&
      (tile.phase === 'intact' || tile.phase === 'cracked' || tile.phase === 'shaking')
    ) {
      const dx = x - tile.x;
      const dz = z - tile.z;
      if (dx * dx + dz * dz <= (HEX_RADIUS * 1.06) ** 2) {
        return true;
      }
    }

    const neighbors = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, -1],
      [-1, 1],
    ];
    for (const [dq, dr] of neighbors) {
      const nTile = this.tiles.get(hexKey(q + dq, r + dr));
      if (
        !nTile ||
        (nTile.phase !== 'intact' && nTile.phase !== 'cracked' && nTile.phase !== 'shaking')
      ) {
        continue;
      }
      const dx = x - nTile.x;
      const dz = z - nTile.z;
      if (dx * dx + dz * dz <= (HEX_RADIUS * 0.96) ** 2) {
        return true;
      }
    }
    return false;
  }

  public getTileAt(x: number, z: number): HexTile | null {
    const { q, r } = worldToAxialRound(x, z);
    return this.tiles.get(hexKey(q, r)) ?? null;
  }

  public getIntactTiles(): HexTile[] {
    const out: HexTile[] = [];
    for (let i = 0; i < this.tileList.length; i++) {
      if (this.tileList[i].phase === 'intact') out.push(this.tileList[i]);
    }
    return out;
  }

  public getSafeRadiusEstimate(): number {
    let maxRing = 0;
    for (let i = 0; i < this.tileList.length; i++) {
      const t = this.tileList[i];
      if (t.phase === 'intact' && t.ring > maxRing) {
        maxRing = t.ring;
      }
    }
    return Math.max(HEX_RADIUS, (maxRing + 0.65) * HEX_RADIUS * 1.65);
  }

  public getSpawnPoints(count: number): Array<{ x: number; z: number; yaw: number }> {
    const safeCount = Math.max(1, count);
    // Proportionally place spawn ring safely inside the active perimeter (6-ring duel -> 11-ring grand battle)
    const spawnDist = Math.max(2.6, this.activeRings - 2.15) * HEX_RADIUS * 1.56;
    const points: Array<{ x: number; z: number; yaw: number }> = [];
    for (let i = 0; i < safeCount; i++) {
      const angle = (i / safeCount) * Math.PI * 2;
      const x = Math.cos(angle) * spawnDist;
      const z = Math.sin(angle) * spawnDist;
      const yaw = Math.atan2(x, z);
      points.push({ x, z, yaw });
    }
    return points;
  }

  public dispose(): void {
    this.topGeo.dispose();
    this.monolithGeo.dispose();
    this.rimGeo.dispose();
    this.crackGeo.dispose();
    this.medallionGeo.dispose();
    this.topMat.dispose();
    this.sideMat.dispose();
    this.rimMat.dispose();
    this.crackMat.dispose();
    this.medallionMat.dispose();
  }
}
