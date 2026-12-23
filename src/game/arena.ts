import * as THREE from 'three';
import type { TilePhase } from '../types/game';
import { ARENA_RINGS, HEX_GAP, HEX_RADIUS } from './constants';
import {
  getArenaTileTexture,
  getCenterMedallionTexture,
  getMoltenCrackTexture,
  getTileSideTexture,
} from './textures';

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
  baseTopColor: number;
  baseRimColor: number;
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

  private monolithGeo: THREE.CylinderGeometry;
  private rimGeo: THREE.CylinderGeometry;
  private sideMat: THREE.MeshStandardMaterial;
  private underMat: THREE.MeshStandardMaterial;
  private moltenCrackTex: THREE.CanvasTexture;
  private warnColorScratch = new THREE.Color();
  private rimDarkScratch = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const innerR = HEX_RADIUS - HEX_GAP;

    // Single seamless thick stone monolith (top cap + carved masonry sides + stone base in 1 draw call!)
    this.monolithGeo = new THREE.CylinderGeometry(innerR * 0.94, innerR * 0.84, 1.95, 6);
    // Crisp burnished antique-gold upper collar bevel
    this.rimGeo = new THREE.CylinderGeometry(innerR * 0.995, innerR * 0.955, 0.28, 6);

    const sideTex = getTileSideTexture();
    this.sideMat = new THREE.MeshStandardMaterial({
      color: 0xbcb1a2,
      map: sideTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.underMat = new THREE.MeshStandardMaterial({
      color: 0x3b3632,
      roughness: 0.92,
      metalness: 0.06,
    });
    this.moltenCrackTex = getMoltenCrackTexture();

    this.buildGrid();
    scene.add(this.group);
  }

  private getRingColors(ring: number, q: number, r: number): { top: number; rim: number } {
    const jitter = ((Math.abs(q * 7 + r * 13) % 3) - 1) * 0x050504;
    if (ring === 0) {
      return { top: 0xffffff, rim: 0xe0b254 };
    }
    if (ring === 1) {
      return { top: 0xd9cbb3 + jitter, rim: 0xcfa04c };
    }
    if (ring === 2) {
      return { top: 0xc8b99f + jitter, rim: 0xbd8f42 };
    }
    if (ring === 3) {
      return { top: 0x626773 + jitter, rim: 0xa37a3e };
    }
    if (ring === 4) {
      return { top: 0x525763 + jitter, rim: 0x946b36 };
    }
    return { top: 0x414652 + jitter, rim: 0xc47a3b };
  }

  private buildGrid(): void {
    const stoneTex = getArenaTileTexture();
    const medallionTex = getCenterMedallionTexture();

    for (let q = -ARENA_RINGS; q <= ARENA_RINGS; q++) {
      const r1 = Math.max(-ARENA_RINGS, -q - ARENA_RINGS);
      const r2 = Math.min(ARENA_RINGS, -q + ARENA_RINGS);
      for (let r = r1; r <= r2; r++) {
        const ring = hexRing(q, r);
        const { x, z } = axialToWorld(q, r);
        const key = hexKey(q, r);

        const colors = this.getRingColors(ring, q, r);

        const topMat = new THREE.MeshStandardMaterial({
          color: colors.top,
          map: ring === 0 ? medallionTex : stoneTex,
          emissive: 0x000000,
          emissiveMap: ring === 0 ? null : this.moltenCrackTex,
          emissiveIntensity: 0,
          roughness: ring === 0 ? 0.56 : 0.86,
          metalness: ring === 0 ? 0.24 : 0.04,
        });

        const rimMat = new THREE.MeshStandardMaterial({
          color: colors.rim,
          emissive: ring === 0 ? 0x6b4b15 : 0x000000,
          emissiveIntensity: ring === 0 ? 0.25 : 0,
          roughness: 0.28,
          metalness: 0.85,
        });

        const tileGroup = new THREE.Group();
        tileGroup.position.set(x, 0, z);

        // Burnished gold bezel collar
        const rimMesh = new THREE.Mesh(this.rimGeo, rimMat);
        rimMesh.position.y = -0.18;
        rimMesh.receiveShadow = true;
        tileGroup.add(rimMesh);

        // Seamless thick stone monolith ([side, top, bottom])
        const monolithMesh = new THREE.Mesh(this.monolithGeo, [this.sideMat, topMat, this.underMat]);
        monolithMesh.position.y = -0.97;
        monolithMesh.receiveShadow = true;
        tileGroup.add(monolithMesh);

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
          tiltX: (Math.random() - 0.5) * 1.9,
          tiltZ: (Math.random() - 0.5) * 1.9,
          baseTopColor: colors.top,
          baseRimColor: colors.rim,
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

  /** Retained for quality-tier API compatibility (monoliths are already merged into 1 lightweight mesh). */
  public setUndersideVisible(_visible: boolean): void {
    // No-op: thick stone monoliths are already baked into a single lightweight multi-material mesh.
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

      tile.rimMat.color.setHex(tile.baseRimColor);
      tile.rimMat.emissive.setHex(tile.ring === 0 ? 0x6b4b15 : 0x000000);
      tile.rimMat.emissiveIntensity = tile.ring === 0 ? 0.25 : 0;

      tile.topMat.color.setHex(tile.baseTopColor);
      tile.topMat.emissive.setHex(0x000000);
      tile.topMat.emissiveIntensity = 0;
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
        if (tile.ring === 0) {
          tile.rimMat.emissiveIntensity = 0.22 + Math.sin(elapsedSec * 2.4) * 0.1;
        }
      } else if (tile.phase === 'warning' && tile.warnAt !== null && tile.dropAt !== null) {
        const span = Math.max(1, tile.dropAt - tile.warnAt);
        const progress = Math.min(1, Math.max(0, (nowEpochMs - tile.warnAt) / span));
        const flashRate = 7 + progress * 17;
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * flashRate);

        // Darken basalt slightly like scorched volcanic rock while incandescent white-gold fissures blaze!
        this.rimDarkScratch.setHex(tile.baseTopColor).lerp(new THREE.Color(0x28262a), 0.38 + progress * 0.25);
        tile.topMat.color.copy(this.rimDarkScratch);

        this.warnColorScratch.setHex(0xffa438).lerp(new THREE.Color(0xff4218), progress);
        tile.topMat.emissive.copy(this.warnColorScratch);
        tile.topMat.emissiveIntensity = 1.35 + pulse * 1.65;

        // Heated bronze bezel glows realistically at crevices rather than turning flat orange paint
        tile.rimMat.color.setHex(0x6e4226);
        tile.rimMat.emissive.copy(this.warnColorScratch);
        tile.rimMat.emissiveIntensity = 0.65 + pulse * 0.95;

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

        tile.rimMat.emissiveIntensity = Math.max(0.08, tile.rimMat.emissiveIntensity - dt * 1.4);
        tile.topMat.emissiveIntensity = Math.max(0.25, tile.topMat.emissiveIntensity - dt * 1.0);
        if (tile.y < -36) {
          tile.phase = 'gone';
          tile.group.visible = false;
        }
      }
    }
  }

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
      const yaw = Math.atan2(x, z);
      points.push({ x, z, yaw });
    }
    return points;
  }
}
