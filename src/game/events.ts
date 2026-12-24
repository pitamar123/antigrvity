import * as THREE from 'three';
import type { ActiveArenaEvent, ArenaEventType, CraftKinematics } from '../types/game';
import { CRAFT_HOVER_HEIGHT, CRAFT_RADIUS } from './constants';

export const ARENA_EVENT_META: Record<
  ArenaEventType,
  { label: string; subtitle: string; color: string }
> = {
  jump_pads: {
    label: 'JUMP PADS ONLINE',
    subtitle: 'Hit glowing green pads for huge sky launches!',
    color: '#22d3ee',
  },
  speed_rings: {
    label: 'HYPER SPEED RINGS',
    subtitle: 'Fly through golden gates for overdrive velocity!',
    color: '#fbbf24',
  },
  bumper_pillars: {
    label: 'RISING BUMPER PILLARS',
    subtitle: 'Use energy pillars for cover & pinball ricochets!',
    color: '#a855f7',
  },
  mega_drop: {
    label: 'MEGA CENTER DROP',
    subtitle: 'Triple power-up relic drop at the core!',
    color: '#4ade80',
  },
};

export interface ArenaEventInteraction {
  jumpTriggered: boolean;
  speedRingTriggered: boolean;
  pillarBounced: boolean;
  fxX: number;
  fxY: number;
  fxZ: number;
}

/**
 * Manages temporary mid-round SKYCRASH tactical arena events
 * (Jump Pads, Speed Rings, Rising Bumper Pillars, Mega Center Drop)
 * with clean Three.js resource lifecycle & zero per-frame allocations.
 */
export class ArenaEventManager {
  public readonly group = new THREE.Group();
  private activeEvent: ActiveArenaEvent | null = null;
  private currentEventId: string | null = null;

  private animatedObjects: THREE.Object3D[] = [];
  private risingPillars: THREE.Object3D[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private emissiveMats: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  private emissiveMultiplier = 1.0;

  // Per-craft per-spot cooldown map (`${craftId}:${spotIndex}` -> nextAllowedMs)
  private triggerCooldowns = new Map<string, number>();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
    for (const entry of this.emissiveMats) {
      entry.mat.emissiveIntensity = entry.base * this.emissiveMultiplier;
    }
  }

  public getActiveEvent(): ActiveArenaEvent | null {
    return this.activeEvent;
  }

  public setEvent(event: ActiveArenaEvent | null): void {
    const nextId = event ? event.id : null;
    if (nextId === this.currentEventId) {
      this.activeEvent = event;
      return;
    }

    this.clearVisuals();
    this.activeEvent = event;
    this.currentEventId = nextId;
    this.triggerCooldowns.clear();

    if (!event) return;

    if (event.type === 'jump_pads') {
      this.buildJumpPads(event.spots);
    } else if (event.type === 'speed_rings') {
      this.buildSpeedRings(event.spots);
    } else if (event.type === 'bumper_pillars') {
      this.buildBumperPillars(event.spots);
    } else if (event.type === 'mega_drop') {
      this.buildMegaDropBeacon();
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    if (m instanceof THREE.MeshStandardMaterial && m.emissiveIntensity > 0) {
      const base = m.emissiveIntensity;
      m.emissiveIntensity = base * this.emissiveMultiplier;
      this.emissiveMats.push({ mat: m, base });
    }
    return m;
  }

  private buildJumpPads(spots: Array<{ x: number; z: number }>): void {
    const baseGeo = this.trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.28, 6));
    const coreGeo = this.trackGeo(new THREE.CylinderGeometry(2.3, 2.3, 0.34, 6));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(2.4, 0.14, 8, 24));
    ringGeo.rotateX(Math.PI / 2);

    const baseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16263a,
        roughness: 0.35,
        metalness: 0.78,
      })
    );
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      })
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    for (const s of spots) {
      const padGroup = new THREE.Group();
      padGroup.position.set(s.x, 0.12, s.z);

      const base = new THREE.Mesh(baseGeo, baseMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      const ring1 = new THREE.Mesh(ringGeo, ringMat);
      ring1.position.y = 0.55;
      ring1.userData = { animType: 'jumpRing', phase: 0 };

      const ring2 = new THREE.Mesh(ringGeo, ringMat);
      ring2.position.y = 1.4;
      ring2.scale.setScalar(0.8);
      ring2.userData = { animType: 'jumpRing', phase: Math.PI };

      padGroup.add(base, core, ring1, ring2);
      this.group.add(padGroup);
      this.animatedObjects.push(ring1, ring2);
    }
  }

  private buildSpeedRings(spots: Array<{ x: number; z: number }>): void {
    const torusGeo = this.trackGeo(new THREE.TorusGeometry(3.3, 0.24, 10, 28));
    const innerGeo = this.trackGeo(new THREE.TorusGeometry(2.75, 0.1, 8, 24));
    const pedGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.35, 1.3));

    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.9,
        roughness: 0.2,
        metalness: 0.6,
      })
    );
    const glowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262938,
        roughness: 0.4,
        metalness: 0.8,
      })
    );

    for (const s of spots) {
      const gate = new THREE.Group();
      gate.position.set(s.x, 0.1, s.z);
      // Orient tangential to arena center so drivers naturally fly right through them
      const angleToCenter = Math.atan2(-s.x, -s.z);
      gate.rotation.y = angleToCenter + Math.PI / 2;

      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.y = 0.16;

      const outerRing = new THREE.Mesh(torusGeo, goldMat);
      outerRing.position.y = 3.2;

      const innerRing = new THREE.Mesh(innerGeo, glowMat);
      innerRing.position.y = 3.2;
      innerRing.userData = { animType: 'spinZ' };

      gate.add(ped, outerRing, innerRing);
      this.group.add(gate);
      this.animatedObjects.push(innerRing);
    }
  }

  private buildBumperPillars(spots: Array<{ x: number; z: number }>): void {
    const bodyGeo = this.trackGeo(new THREE.CylinderGeometry(2.15, 2.35, 4.8, 12));
    bodyGeo.translate(0, 2.4, 0);
    const bandGeo = this.trackGeo(new THREE.TorusGeometry(2.26, 0.18, 8, 24));
    bandGeo.rotateX(Math.PI / 2);
    const capGeo = this.trackGeo(new THREE.CylinderGeometry(1.5, 2.1, 0.45, 12));

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x241d38,
        roughness: 0.34,
        metalness: 0.82,
      })
    );
    const neonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 2.0,
        roughness: 0.18,
      })
    );

    for (const s of spots) {
      const pillar = new THREE.Group();
      pillar.position.set(s.x, 0, s.z);
      pillar.scale.set(1, 0.05, 1);

      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const bandLow = new THREE.Mesh(bandGeo, neonMat);
      bandLow.position.y = 1.25;
      const bandHigh = new THREE.Mesh(bandGeo, neonMat);
      bandHigh.position.y = 3.55;
      const cap = new THREE.Mesh(capGeo, neonMat);
      cap.position.y = 4.95;

      pillar.add(body, bandLow, bandHigh, cap);
      this.group.add(pillar);
      this.risingPillars.push(pillar);
    }
  }

  private buildMegaDropBeacon(): void {
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(1.2, 4.4, 38, 18, 1, true));
    beamGeo.translate(0, 19, 0);
    const sigilGeo = this.trackGeo(new THREE.TorusGeometry(5.6, 0.2, 8, 36));
    sigilGeo.rotateX(Math.PI / 2);

    const beamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const sigilMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x86efac,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.userData = { animType: 'megaBeam' };

    const sigil = new THREE.Mesh(sigilGeo, sigilMat);
    sigil.position.y = 0.25;
    sigil.userData = { animType: 'megaSigil' };

    this.group.add(beam, sigil);
    this.animatedObjects.push(beam, sigil);
  }

  public update(dt: number, elapsed: number, nowEpoch: number): void {
    if (!this.activeEvent) return;
    if (nowEpoch >= this.activeEvent.expiresAtEpoch) {
      this.setEvent(null);
      return;
    }

    const timeLeft = (this.activeEvent.expiresAtEpoch - nowEpoch) / 1000;
    const retracting = timeLeft < 1.0;

    for (const pillar of this.risingPillars) {
      const targetScaleY = retracting ? Math.max(0.05, timeLeft) : 1.0;
      pillar.scale.y += (targetScaleY - pillar.scale.y) * Math.min(1, 7.5 * dt);
    }

    for (const obj of this.animatedObjects) {
      const kind = obj.userData.animType as string | undefined;
      if (kind === 'jumpRing') {
        const phase = (obj.userData.phase as number) || 0;
        const cycle = ((elapsed * 1.45 + phase / (Math.PI * 2)) % 1 + 1) % 1;
        obj.position.y = 0.35 + cycle * 2.1;
        obj.scale.setScalar(1.05 - cycle * 0.3);
      } else if (kind === 'spinZ') {
        obj.rotation.z = elapsed * 2.8;
      } else if (kind === 'megaBeam') {
        obj.rotation.y = elapsed * 0.9;
        const pulse = 0.9 + Math.sin(elapsed * 4.5) * 0.14;
        obj.scale.set(pulse, 1, pulse);
      } else if (kind === 'megaSigil') {
        const pulse = 0.94 + Math.sin(elapsed * 5.2) * 0.12;
        obj.scale.setScalar(pulse);
      }
    }
  }

  public applyCraftInteraction(
    craft: CraftKinematics,
    nowMs: number,
    nowEpoch: number
  ): ArenaEventInteraction {
    const out: ArenaEventInteraction = {
      jumpTriggered: false,
      speedRingTriggered: false,
      pillarBounced: false,
      fxX: craft.x,
      fxY: craft.y,
      fxZ: craft.z,
    };

    if (!this.activeEvent || !craft.alive || nowEpoch >= this.activeEvent.expiresAtEpoch) {
      return out;
    }

    const { type, spots } = this.activeEvent;

    if (type === 'jump_pads') {
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = craft.x - s.x;
        const dz = craft.z - s.z;
        if (dx * dx + dz * dz <= 3.45 * 3.45 && craft.y <= CRAFT_HOVER_HEIGHT + 1.1) {
          const key = `${craft.id}:jp:${i}`;
          if ((this.triggerCooldowns.get(key) ?? 0) <= nowMs) {
            this.triggerCooldowns.set(key, nowMs + 1150);
            const fx = -Math.sin(craft.yaw);
            const fz = -Math.cos(craft.yaw);
            craft.vy = 18.5;
            craft.vx += fx * 9.5;
            craft.vz += fz * 9.5;
            craft.stamina = Math.min(100, craft.stamina + 25);
            out.jumpTriggered = true;
            out.fxX = s.x;
            out.fxY = 0.6;
            out.fxZ = s.z;
            return out;
          }
        }
      }
    } else if (type === 'speed_rings') {
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = craft.x - s.x;
        const dz = craft.z - s.z;
        if (dx * dx + dz * dz <= 3.7 * 3.7 && craft.y <= 6.2) {
          const key = `${craft.id}:sr:${i}`;
          if ((this.triggerCooldowns.get(key) ?? 0) <= nowMs) {
            this.triggerCooldowns.set(key, nowMs + 1400);
            const fx = -Math.sin(craft.yaw);
            const fz = -Math.cos(craft.yaw);
            craft.speedRingUntil = Math.max(craft.speedRingUntil, nowMs + 4200);
            craft.vx += fx * 12.0;
            craft.vz += fz * 12.0;
            craft.stamina = Math.min(100, craft.stamina + 40);
            out.speedRingTriggered = true;
            out.fxX = s.x;
            out.fxY = 2.0;
            out.fxZ = s.z;
            return out;
          }
        }
      }
    } else if (type === 'bumper_pillars') {
      const minDist = 2.28 + CRAFT_RADIUS;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        if (craft.y > 5.4) continue;
        const dx = craft.x - s.x;
        const dz = craft.z - s.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          craft.x += nx * (overlap + 0.04);
          craft.z += nz * (overlap + 0.04);

          const vn = craft.vx * nx + craft.vz * nz;
          if (vn < 0) {
            const bounce = Math.max(9.5, -vn * 1.15);
            craft.vx += nx * (-vn + bounce * 0.72);
            craft.vz += nz * (-vn + bounce * 0.72);
            out.pillarBounced = true;
            out.fxX = s.x + nx * 2.28;
            out.fxY = craft.y;
            out.fxZ = s.z + nz * 2.28;
          }
        }
      }
    }

    return out;
  }

  public clear(): void {
    this.setEvent(null);
  }

  private clearVisuals(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.animatedObjects = [];
    this.risingPillars = [];
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
    this.emissiveMats = [];
  }

  public dispose(): void {
    this.clear();
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}
