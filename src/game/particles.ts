import * as THREE from 'three';
import type { ParticleDensity } from '../types/game';
import { resolveNeonHex } from './constants';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
}

interface PooledRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
}

const MAX_PARTICLES = 480;
const MAX_POOLED_RINGS = 14;

/**
 * Fully object-pooled VFX system (zero runtime geometry/material allocations or GC spikes).
 */
export class ParticleSystem {
  private instanced: THREE.InstancedMesh;
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.Material;
  private particles: Particle[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();

  private ringPool: PooledRing[] = [];
  private ringCursor = 0;
  private wavePlaneGeo: THREE.PlaneGeometry;
  private scene: THREE.Scene;
  private densityScale = 1.0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.particleGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.particleGeo.scale(0.8, 1.35, 0.8);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.instanced = new THREE.InstancedMesh(this.particleGeo, this.particleMat, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      this.instanced.setMatrixAt(i, zeroMatrix);
      this.instanced.setColorAt(i, white);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }

    scene.add(this.instanced);

    // Pre-allocate all Shockwave / Pulse shader rings once in a fixed zero-GC pool
    this.wavePlaneGeo = new THREE.PlaneGeometry(2, 2);
    this.wavePlaneGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < MAX_POOLED_RINGS; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color('#38d8f5') },
          uOpacity: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float r = length(vUv);
            if (r > 1.0 || r < 0.62) discard;
            float outerEdge = smoothstep(1.0, 0.94, r);
            float innerFade = smoothstep(0.62, 0.95, r);
            float crispRim = pow(innerFade, 3.2) * outerEdge;
            float angleWave = 0.85 + 0.15 * sin(atan(vUv.y, vUv.x) * 18.0);
            float alpha = crispRim * angleWave * uOpacity * 0.78;
            vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), pow(innerFade, 5.0) * 0.65);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(this.wavePlaneGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.ringPool.push({
        active: false,
        mesh,
        mat,
        age: 0,
        maxAge: 0.56,
        maxScale: 15,
      });
    }
  }

  private spawnOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: string | number,
    size: number,
    maxAge: number
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.maxAge = maxAge;
    p.size = size;
    if (typeof colorHex === 'string') {
      p.color.set(resolveNeonHex(colorHex, performance.now() * 0.001, Math.random() * 0.25));
    } else {
      p.color.set(colorHex);
    }
  }

  public setDensity(density: ParticleDensity): void {
    this.densityScale = density === 'low' ? 0.45 : density === 'medium' ? 0.75 : 1.0;
  }

  private scaledCount(base: number, min = 1): number {
    return Math.max(min, Math.round(base * this.densityScale));
  }

  public emitBoostTrail(
    x: number,
    y: number,
    z: number,
    yaw: number,
    colorHex: string,
    superBoost: boolean,
    rgbAccentHex?: string
  ): void {
    if (this.densityScale < 0.6 && Math.random() > 0.6) return;
    const bx = Math.sin(yaw);
    const bz = Math.cos(yaw);
    const px = Math.cos(yaw);
    const pz = -Math.sin(yaw);

    const count = this.scaledCount(superBoost ? 3 : 2, 1);
    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? -0.36 : 0.36) + (Math.random() - 0.5) * 0.16;
      const trailCol = superBoost
        ? i === 0
          ? '#FCEE0A'
          : rgbAccentHex ?? '#00F0FF'
        : i === 1 && rgbAccentHex
          ? rgbAccentHex
          : colorHex;
      this.spawnOne(
        x + bx * 1.2 + px * side,
        y + 0.12 + (Math.random() - 0.5) * 0.12,
        z + bz * 1.2 + pz * side,
        bx * (5 + Math.random() * 4) + (Math.random() - 0.5) * 1.8,
        0.4 + Math.random() * 1.0,
        bz * (5 + Math.random() * 4) + (Math.random() - 0.5) * 1.8,
        trailCol,
        superBoost ? 1.45 : 1.0,
        0.26 + Math.random() * 0.14
      );
    }
  }

  public emitCollisionSparks(
    x: number,
    y: number,
    z: number,
    colorA: string,
    colorB: string,
    intensity = 1
  ): void {
    const count = this.scaledCount(Math.min(24, Math.floor(12 + intensity * 10)), 5);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = (6 + Math.random() * 13) * Math.max(0.7, intensity);
      this.spawnOne(
        x,
        y + 0.25,
        z,
        Math.cos(theta) * speed,
        2.5 + Math.random() * 7.5,
        Math.sin(theta) * speed,
        i % 3 === 0 ? '#FCEE0A' : i % 2 === 0 ? colorA : colorB,
        0.72 + Math.random() * 0.55,
        0.32 + Math.random() * 0.24
      );
    }
  }

  public emitPickupBurst(x: number, y: number, z: number, colorHex: string): void {
    const count = this.scaledCount(16, 6);
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const speed = 3.5 + Math.random() * 4.5;
      this.spawnOne(
        x,
        y + 0.4,
        z,
        Math.cos(theta) * speed,
        3.2 + Math.random() * 4.5,
        Math.sin(theta) * speed,
        i % 2 === 0 ? colorHex : '#FCEE0A',
        0.92,
        0.42 + Math.random() * 0.18
      );
    }
  }

  public emitEliminationBurst(x: number, y: number, z: number, colorHex: string): void {
    const count = this.scaledCount(30, 12);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 10;
      this.spawnOne(
        x,
        y,
        z,
        Math.cos(theta) * speed,
        6 + Math.random() * 12,
        Math.sin(theta) * speed,
        i % 2 === 0 ? colorHex : '#FF0055',
        1.35 + Math.random() * 0.95,
        0.65 + Math.random() * 0.35
      );
    }
  }

  public emitZoneCaptureBurst(x: number, y: number, z: number, colorHex: string): void {
    this.spawnShockwaveRing(x, y + 0.25, z, colorHex, 14);
    const count = this.scaledCount(24, 10);
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const speed = 5 + Math.random() * 7;
      this.spawnOne(
        x + Math.cos(theta) * 1.4,
        y + 0.4,
        z + Math.sin(theta) * 1.4,
        Math.cos(theta) * speed,
        4.5 + Math.random() * 8.5,
        Math.sin(theta) * speed,
        i % 3 === 0 ? '#FCEE0A' : colorHex,
        1.15 + Math.random() * 0.5,
        0.55 + Math.random() * 0.25
      );
    }
  }

  public emitBallTrail(x: number, y: number, z: number, colorHex: string, rgbAccentHex?: string): void {
    if (this.densityScale < 0.6 && Math.random() > 0.6) return;
    const count = this.scaledCount(2, 1);
    for (let i = 0; i < count; i++) {
      this.spawnOne(
        x + (Math.random() - 0.5) * 1.1,
        y + (Math.random() - 0.5) * 1.1,
        z + (Math.random() - 0.5) * 1.1,
        (Math.random() - 0.5) * 2.5,
        0.6 + Math.random() * 1.8,
        (Math.random() - 0.5) * 2.5,
        i === 0 ? colorHex : rgbAccentHex ?? '#FCEE0A',
        1.1 + Math.random() * 0.48,
        0.28 + Math.random() * 0.16
      );
    }
  }

  public emitGoalExplosion(x: number, y: number, z: number, teamHex: string): void {
    this.spawnShockwaveRing(x, Math.max(0.5, y), z, teamHex, 24);
    this.spawnShockwaveRing(x, Math.max(0.8, y + 0.5), z, '#ffffff', 16);
    this.spawnShockwaveRing(x, Math.max(1.2, y + 1.0), z, '#ffd000', 11);

    // Massive celebratory burst blasting back toward midfield
    const inwardZ = z > 0 ? -1 : 1;
    const count = this.scaledCount(68, 28);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spread = 6 + Math.random() * 20;
      this.spawnOne(
        x + (Math.random() - 0.5) * 3.5,
        Math.max(1.0, y) + (Math.random() - 0.5) * 2.5,
        z,
        Math.cos(theta) * spread,
        5 + Math.random() * 16,
        Math.sin(theta) * spread * 0.65 + inwardZ * (8 + Math.random() * 16),
        i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? teamHex : '#ffd000',
        1.5 + Math.random() * 1.25,
        0.85 + Math.random() * 0.55
      );
    }
  }

  public spawnShockwaveRing(
    x: number,
    y: number,
    z: number,
    colorHex = '#38d8f5',
    maxScale = 16
  ): void {
    const slot = this.ringPool[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_POOLED_RINGS;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.56;
    slot.maxScale = maxScale;
    slot.mat.uniforms.uColor.value.set(colorHex);
    slot.mat.uniforms.uOpacity.value = 0.92;
    slot.mesh.position.set(x, y + 0.18, z);
    slot.mesh.scale.setScalar(1.0);
    slot.mesh.visible = true;
  }

  public update(dt: number): void {
    let dirty = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const life = 1 - p.age / p.maxAge;
      const s = p.size * life;

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 6, p.age * 4, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();

      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, p.color);
    }

    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
      if (this.instanced.instanceColor) {
        this.instanced.instanceColor.needsUpdate = true;
      }
    }

    for (let i = 0; i < MAX_POOLED_RINGS; i++) {
      const ring = this.ringPool[i];
      if (!ring.active) continue;

      ring.age += dt;
      if (ring.age >= ring.maxAge) {
        ring.active = false;
        ring.mesh.visible = false;
        continue;
      }
      const t = ring.age / ring.maxAge;
      const eased = 1 - (1 - t) * (1 - t);
      ring.mesh.scale.setScalar(1.0 + eased * ring.maxScale);
      ring.mat.uniforms.uOpacity.value = (1 - t) * (1 - t * 0.35);
    }
  }

  public dispose(): void {
    this.scene.remove(this.instanced);
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.wavePlaneGeo.dispose();
    for (const slot of this.ringPool) {
      this.scene.remove(slot.mesh);
      slot.mat.dispose();
    }
    this.ringPool = [];
  }
}
