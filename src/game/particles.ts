import * as THREE from 'three';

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

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
}

const MAX_PARTICLES = 420;

export class ParticleSystem {
  private instanced: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private rings: ShockwaveRing[] = [];
  private wavePlaneGeo: THREE.PlaneGeometry;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Sleek faceted diamond ember geometry (crisp sunlit sparks, never flat squares)
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    geo.scale(0.8, 1.35, 0.8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.instanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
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
      this.instanced.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }

    scene.add(this.instanced);

    this.wavePlaneGeo = new THREE.PlaneGeometry(2, 2);
    this.wavePlaneGeo.rotateX(-Math.PI / 2);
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
    p.color.set(colorHex);
  }

  public emitBoostTrail(
    x: number,
    y: number,
    z: number,
    yaw: number,
    colorHex: string,
    superBoost: boolean
  ): void {
    const bx = Math.sin(yaw);
    const bz = Math.cos(yaw);
    const px = Math.cos(yaw);
    const pz = -Math.sin(yaw);

    const count = superBoost ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? -0.36 : 0.36) + (Math.random() - 0.5) * 0.16;
      this.spawnOne(
        x + bx * 1.2 + px * side,
        y + 0.12 + (Math.random() - 0.5) * 0.12,
        z + bz * 1.2 + pz * side,
        bx * (5 + Math.random() * 4) + (Math.random() - 0.5) * 1.8,
        0.4 + Math.random() * 1.0,
        bz * (5 + Math.random() * 4) + (Math.random() - 0.5) * 1.8,
        superBoost ? '#ffc83d' : colorHex,
        superBoost ? 1.4 : 0.95,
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
    const count = Math.min(28, Math.floor(14 + intensity * 12));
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
        i % 3 === 0 ? '#ffdca0' : i % 2 === 0 ? colorA : colorB,
        0.72 + Math.random() * 0.55,
        0.32 + Math.random() * 0.24
      );
    }
  }

  public emitPickupBurst(x: number, y: number, z: number, colorHex: string): void {
    for (let i = 0; i < 18; i++) {
      const theta = (i / 18) * Math.PI * 2;
      const speed = 3.5 + Math.random() * 4.5;
      this.spawnOne(
        x,
        y + 0.4,
        z,
        Math.cos(theta) * speed,
        3.2 + Math.random() * 4.5,
        Math.sin(theta) * speed,
        i % 2 === 0 ? colorHex : '#fff4d6',
        0.95,
        0.42 + Math.random() * 0.18
      );
    }
  }

  public emitEliminationBurst(x: number, y: number, z: number, colorHex: string): void {
    for (let i = 0; i < 32; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 10;
      this.spawnOne(
        x,
        y,
        z,
        Math.cos(theta) * speed,
        6 + Math.random() * 12,
        Math.sin(theta) * speed,
        i % 2 === 0 ? colorHex : '#ffb35c',
        1.4 + Math.random() * 1.0,
        0.65 + Math.random() * 0.35
      );
    }
  }

  /**
   * Custom translucent radial-fade shockwave shader with crisp luminous wavefront edge
   * and crystal-clear interior so rival crafts and nameplates never wash out.
   */
  public spawnShockwaveRing(
    x: number,
    y: number,
    z: number,
    colorHex = '#38d8f5',
    maxScale = 15
  ): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: 0.9 },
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
          // Razor-sharp bright outer wavefront + soft energy trail behind it, crystal-clear center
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
    mesh.position.set(x, y + 0.18, z);
    mesh.scale.setScalar(1.0);
    this.scene.add(mesh);

    this.rings.push({
      mesh,
      mat,
      age: 0,
      maxAge: 0.56,
      maxScale,
    });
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

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.age += dt;
      if (ring.age >= ring.maxAge) {
        this.scene.remove(ring.mesh);
        ring.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = ring.age / ring.maxAge;
      const eased = 1 - (1 - t) * (1 - t);
      ring.mesh.scale.setScalar(1.0 + eased * ring.maxScale);
      ring.mat.uniforms.uOpacity.value = (1 - t) * (1 - t * 0.35);
    }
  }
}
