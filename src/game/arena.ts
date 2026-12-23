import * as THREE from 'three';
import type { TilePhase } from '../types/game';
import { ARENA_RINGS, HEX_GAP, HEX_RADIUS, HEX_THICKNESS } from './constants';

export interface HexTile {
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
  tiltX: number;
  tiltZ: number;
  group: THREE.Group;
  rimMat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
}

const SQRT3 = Math.sqrt(3);

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexRing(q: number, r: number): number {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r));
}

export function axialToWorld(q: number, r: number): { x: number; z: number } {
  // Pointy-top hex layout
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

export class HexArena {
  public readonly group = new THREE.Group();
  public readonly tiles = new Map<string, HexTile>();
  public readonly ringTiles = new Map<number, HexTile[]>();

  private topGeo: THREE.CylinderGeometry;
  private rimGeo: THREE.CylinderGeometry;
  private underGeo: THREE.ConeGeometry;
  private underMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    const innerR = HEX_RADIUS - HEX_GAP;
    // Cylinder with 6 radial segments is pointy-top aligned when rotated by 0
    this.topGeo = new THREE.CylinderGeometry(innerR * 0.94, innerR * 0.97, HEX_THICKNESS * 0.55, 6);
    this.rimGeo = new THREE.CylinderGeometry(innerR, innerR * 0.98, HEX_THICKNESS * 0.44, 6);
    this.underGeo = new THREE.ConeGeometry(innerR * 0.88, HEX_THICKNESS * 1.45, 6);
    this.underMat = new THREE.MeshStandardMaterial({
      color: 0x241840,
      roughness: 0.7,
      metalness: 0.35,
      flatShading: true,
    });

    this.buildGrid();
    scene.add(this.group);
  }

  private getRingAccentColor(ring: number): number {
    // Subtle neon gradient from center cyan -> violet -> sunset coral on outer edge
    const palette = [0x00f5ff, 0x38bdf8, 0x818cf8, 0xc084fc, 0xf472b6, 0xff784f];
    return palette[Math.min(ring, palette.length - 1)];
  }

  private buildGrid(): void {
    for (let q = -ARENA_RINGS; q <= ARENA_RINGS; q++) {
      const r1 = Math.max(-ARENA_RINGS, -q - ARENA_RINGS);
      const r2 = Math.min(ARENA_RINGS, -q + ARENA_RINGS);
      for (let r = r1; r <= r2; r++) {
        const ring = hexRing(q, r);
        const { x, z } = axialToWorld(q, r);
        const key = hexKey(q, r);

        const accentHex = this.getRingAccentColor(ring);

        const topMat = new THREE.MeshStandardMaterial({
          color: ring === 0 ? 0x28234a : 0x1d1838,
          emissive: accentHex,
          emissiveIntensity: ring === 0 ? 0.16 : 0.06,
          roughness: 0.42,
          metalness: 0.48,
        });

        const rimMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.95,
          roughness: 0.25,
          metalness: 0.6,
        });

        const tileGroup = new THREE.Group();
        tileGroup.position.set(x, 0, z);

        const rimMesh = new THREE.Mesh(this.rimGeo, rimMat);
        rimMesh.position.y = -HEX_THICKNESS * 0.22;
        rimMesh.receiveShadow = true;
        tileGroup.add(rimMesh);

        const topMesh = new THREE.Mesh(this.topGeo, topMat);
        topMesh.position.y = -HEX_THICKNESS * 0.275 + 0.04;
        topMesh.receiveShadow = true;
        tileGroup.add(topMesh);

        const underMesh = new THREE.Mesh(this.underGeo, this.underMat);
        underMesh.name = 'underside';
        underMesh.rotation.x = Math.PI;
        underMesh.position.y = -HEX_THICKNESS * 1.12;
        tileGroup.add(underMesh);

        this.group.add(tileGroup);

        const tile: HexTile = {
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
          tiltX: (Math.random() - 0.5) * 2.2,
          tiltZ: (Math.random() - 0.5) * 2.2,
          group: tileGroup,
          rimMat,
          topMat,
        };

        this.tiles.set(key, tile);
        const list = this.ringTiles.get(ring) ?? [];
        list.push(tile);
        this.ringTiles.set(ring, list);
      }
    }
  }

  /** Hide the cone undersides (91 draw calls) on lower quality tiers; they are rarely visible from above. */
  public setUndersideVisible(visible: boolean): void {
    for (const tile of this.tiles.values()) {
      const under = tile.group.getObjectByName('underside');
      if (under) under.visible = visible;
    }
  }

  public reset(): void {
    for (const tile of this.tiles.values()) {
      tile.phase = 'intact';
      tile.warnAt = null;
      tile.dropAt = null;
      tile.y = 0;
      tile.vy = 0;
      tile.group.visible = true;
      tile.group.position.set(tile.x, 0, tile.z);
      tile.group.rotation.set(0, 0, 0);

      const accent = this.getRingAccentColor(tile.ring);
      tile.rimMat.color.setHex(accent);
      tile.rimMat.emissive.setHex(accent);
      tile.rimMat.emissiveIntensity = 0.95;

      tile.topMat.color.setHex(tile.ring === 0 ? 0x28234a : 0x1d1838);
      tile.topMat.emissive.setHex(accent);
      tile.topMat.emissiveIntensity = tile.ring === 0 ? 0.16 : 0.06;
    }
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
    for (const tile of this.tiles.values()) {
      if (tile.phase === 'gone') continue;

      if (tile.dropAt !== null && nowEpochMs >= tile.dropAt) {
        tile.phase = 'falling';
      } else if (tile.warnAt !== null && nowEpochMs >= tile.warnAt) {
        tile.phase = 'warning';
      }

      if (tile.phase === 'intact') {
        // Gentle center glow breathing
        if (tile.ring === 0) {
          tile.rimMat.emissiveIntensity = 1.05 + Math.sin(elapsedSec * 2.8) * 0.2;
        }
      } else if (tile.phase === 'warning' && tile.warnAt !== null && tile.dropAt !== null) {
        const span = Math.max(1, tile.dropAt - tile.warnAt);
        const progress = Math.min(1, Math.max(0, (nowEpochMs - tile.warnAt) / span));
        const flashRate = 7 + progress * 18;
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * flashRate);

        // Transition amber -> urgent crimson red
        const warnColor = new THREE.Color().lerpColors(
          new THREE.Color(0xffaa00),
          new THREE.Color(0xff1e38),
          progress
        );

        tile.rimMat.color.copy(warnColor);
        tile.rimMat.emissive.copy(warnColor);
        tile.rimMat.emissiveIntensity = 1.1 + pulse * 1.4;

        tile.topMat.emissive.copy(warnColor);
        tile.topMat.emissiveIntensity = 0.25 + pulse * 0.45;

        // Shake jitter right before falling
        const shake = (0.04 + progress * 0.14) * (0.4 + pulse * 0.6);
        tile.group.position.set(
          tile.x + (Math.random() - 0.5) * shake,
          (Math.random() - 0.5) * shake * 0.7,
          tile.z + (Math.random() - 0.5) * shake
        );
      } else if (tile.phase === 'falling') {
        tile.vy -= 36 * dt;
        tile.y += tile.vy * dt;
        tile.group.position.set(tile.x, tile.y, tile.z);
        tile.group.rotation.x += tile.tiltX * dt;
        tile.group.rotation.z += tile.tiltZ * dt;

        tile.rimMat.emissiveIntensity = Math.max(0.1, tile.rimMat.emissiveIntensity - dt * 1.5);
        if (tile.y < -30) {
          tile.phase = 'gone';
          tile.group.visible = false;
        }
      }
    }
  }

  /**
   * Checks whether a world (x, z) coordinate is supported by an intact or warning tile.
   * Uses a slight forgiveness margin so hover-crafts can skim edges cleanly.
   */
  public isSupported(x: number, z: number): boolean {
    const { q, r } = worldToAxialRound(x, z);
    const tile = this.tiles.get(hexKey(q, r));
    if (tile && (tile.phase === 'intact' || tile.phase === 'warning')) {
      const dx = x - tile.x;
      const dz = z - tile.z;
      if (dx * dx + dz * dz <= (HEX_RADIUS * 1.06) ** 2) {
        return true;
      }
    }

    // Check immediate neighbors for forgiving edge hover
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
      if (!nTile || (nTile.phase !== 'intact' && nTile.phase !== 'warning')) continue;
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
    for (const t of this.tiles.values()) {
      if (t.phase === 'intact') out.push(t);
    }
    return out;
  }

  public getSafeRadiusEstimate(): number {
    let maxRing = 0;
    for (const t of this.tiles.values()) {
      if (t.phase === 'intact' && t.ring > maxRing) {
        maxRing = t.ring;
      }
    }
    return Math.max(HEX_RADIUS, (maxRing + 0.65) * HEX_RADIUS * 1.65);
  }

  public getSpawnPoints(count: number): Array<{ x: number; z: number; yaw: number }> {
    const safeCount = Math.max(1, count);
    const spawnDist = Math.min(ARENA_RINGS - 1.35, 3.6) * HEX_RADIUS * 1.65;
    const points: Array<{ x: number; z: number; yaw: number }> = [];
    for (let i = 0; i < safeCount; i++) {
      const angle = (i / safeCount) * Math.PI * 2;
      const x = Math.cos(angle) * spawnDist;
      const z = Math.sin(angle) * spawnDist;
      // Face inward toward (0, 0) where craft forward is (-sin(yaw), -cos(yaw))
      const yaw = Math.atan2(x, z);
      points.push({ x, z, yaw });
    }
    return points;
  }
}
