import * as THREE from 'three';

interface FloatingIsland {
  group: THREE.Group;
  baseY: number;
  bobSpeed: number;
  bobAmp: number;
  phase: number;
  rotSpeed: number;
}

interface CloudPuff {
  mesh: THREE.Mesh;
  speed: number;
  wrapLimit: number;
}

export class SkyboxEnvironment {
  public readonly group = new THREE.Group();
  private islands: FloatingIsland[] = [];
  private clouds: CloudPuff[] = [];
  private sunLight: THREE.DirectionalLight;

  private lowPower: boolean;

  constructor(scene: THREE.Scene, lowPower = false) {
    this.lowPower = lowPower;
    // Atmospheric warm sunset fog
    scene.fog = new THREE.FogExp2(0x3a2048, 0.0052);
    scene.background = new THREE.Color(0x1f1135);

    this.createSkyDome();
    this.sunLight = this.createLighting(scene);
    this.createCloudLayer();
    this.createFloatingIslands();

    scene.add(this.group);
  }

  private createSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(240, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x130a2e) },
        midColor: { value: new THREE.Color(0x6b2663) },
        horizonColor: { value: new THREE.Color(0xff784f) },
        bottomColor: { value: new THREE.Color(0x2a143d) },
        sunDir: { value: new THREE.Vector3(0.55, 0.24, -0.8).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;

          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.26, h);
            float t2 = smoothstep(0.22, 0.78, h);
            col = mix(horizonColor, midColor, t1);
            col = mix(col, topColor, t2);
          } else {
            float t = smoothstep(0.0, -0.45, h);
            col = mix(horizonColor * 0.85, bottomColor, t);
          }

          // Stylized radiant sunset sun + halo
          float sunDot = max(dot(dir, sunDir), 0.0);
          float sunDisc = smoothstep(0.9945, 0.9975, sunDot);
          float sunHalo = pow(sunDot, 16.0) * 0.55 + pow(sunDot, 4.0) * 0.22;
          col += vec3(1.0, 0.72, 0.36) * sunHalo;
          col = mix(col, vec3(1.4, 1.15, 0.8), sunDisc);

          // Subtle twilight stars near zenith
          float starField = fract(sin(dot(floor(dir * 190.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float stars = step(0.9965, starField) * smoothstep(0.32, 0.72, h) * 0.65;
          col += vec3(0.9, 0.95, 1.0) * stars;

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    const dome = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(dome);
  }

  private createLighting(scene: THREE.Scene): THREE.DirectionalLight {
    // Cool twilight sky + warm sunset cloud bounce
    const hemi = new THREE.HemisphereLight(0xffb59e, 0x3b2466, 1.15);
    scene.add(hemi);

    // Warm golden directional sunset light with crisp shadows
    const dir = new THREE.DirectionalLight(0xffcba4, 2.2);
    dir.position.set(36, 44, -42);
    dir.castShadow = true;
    const shadowRes = this.lowPower ? 1024 : 2048;
    dir.shadow.mapSize.width = shadowRes;
    dir.shadow.mapSize.height = shadowRes;
    dir.shadow.camera.near = 10;
    dir.shadow.camera.far = 140;
    const d = 34;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    dir.shadow.normalBias = 0.03;
    scene.add(dir);

    // Subtle magenta/violet rim light from opposite side
    const rim = new THREE.DirectionalLight(0x8866ff, 0.75);
    rim.position.set(-32, 16, 36);
    scene.add(rim);

    return dir;
  }

  private createCloudLayer(): void {
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const warmCloudMat = new THREE.MeshStandardMaterial({
      color: 0xffb3a1,
      emissive: 0x451a3e,
      emissiveIntensity: 0.35,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    });
    const lavenderCloudMat = new THREE.MeshStandardMaterial({
      color: 0xd992b8,
      emissive: 0x2c133b,
      emissiveIntensity: 0.3,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });

    for (let i = 0; i < 42; i++) {
      const mat = i % 2 === 0 ? warmCloudMat : lavenderCloudMat;
      const mesh = new THREE.Mesh(puffGeo, mat);

      const angle = (i / 42) * Math.PI * 2 + (i % 5) * 0.23;
      const dist = 12 + (i % 7) * 16 + Math.random() * 14;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = -18 - Math.random() * 14;

      const sx = 8 + Math.random() * 14;
      const sy = 2.6 + Math.random() * 3.4;
      const sz = 6 + Math.random() * 11;

      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.rotation.y = Math.random() * Math.PI;
      this.group.add(mesh);

      this.clouds.push({
        mesh,
        speed: 0.55 + Math.random() * 0.9,
        wrapLimit: 135,
      });
    }
  }

  private createFloatingIslands(): void {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c59,
      roughness: 0.82,
      metalness: 0.15,
      flatShading: true,
    });
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x5c3e7d,
      emissive: 0x251342,
      emissiveIntensity: 0.25,
      roughness: 0.72,
      flatShading: true,
    });
    const crystalColors = [0x00f5ff, 0xff6b35, 0xff2e97, 0xffd000, 0x00ffa6];

    const islandSpecs = [
      { angle: 0.35, dist: 58, y: 4, scale: 1.45 },
      { angle: 1.25, dist: 72, y: -4, scale: 1.8 },
      { angle: 2.15, dist: 54, y: 9, scale: 1.1 },
      { angle: 3.1, dist: 68, y: -1, scale: 1.65 },
      { angle: 4.05, dist: 62, y: 7, scale: 1.25 },
      { angle: 5.0, dist: 76, y: -6, scale: 2.0 },
      { angle: 5.75, dist: 52, y: 2, scale: 1.15 },
    ];

    islandSpecs.forEach((spec, idx) => {
      const island = new THREE.Group();

      // Tapered rocky spire underside
      const rockGeo = new THREE.ConeGeometry(4.8, 9.5, 6);
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.rotation.x = Math.PI;
      rock.position.y = -4.8;
      island.add(rock);

      // Stylized flat top cap
      const capGeo = new THREE.CylinderGeometry(5.1, 4.7, 1.3, 6);
      const cap = new THREE.Mesh(capGeo, grassMat);
      cap.position.y = 0.5;
      island.add(cap);

      // Glowing crystal shard cluster
      const crystalColor = crystalColors[idx % crystalColors.length];
      const crystalMat = new THREE.MeshStandardMaterial({
        color: crystalColor,
        emissive: crystalColor,
        emissiveIntensity: 1.45,
        roughness: 0.2,
        metalness: 0.4,
      });

      const crystalGeo = new THREE.OctahedronGeometry(1.15, 0);
      const c1 = new THREE.Mesh(crystalGeo, crystalMat);
      c1.scale.set(0.65, 2.2, 0.65);
      c1.position.set(0.8, 2.2, -0.4);
      c1.rotation.z = -0.18;
      island.add(c1);

      const c2 = new THREE.Mesh(crystalGeo, crystalMat);
      c2.scale.set(0.45, 1.45, 0.45);
      c2.position.set(-0.7, 1.7, 0.6);
      c2.rotation.z = 0.25;
      island.add(c2);

      // Glowing underside core crystal
      const core = new THREE.Mesh(crystalGeo, crystalMat);
      core.scale.set(0.55, 1.1, 0.55);
      core.position.set(0, -10.1, 0);
      island.add(core);

      island.position.set(
        Math.cos(spec.angle) * spec.dist,
        spec.y,
        Math.sin(spec.angle) * spec.dist
      );
      island.scale.setScalar(spec.scale);
      island.rotation.y = spec.angle;

      this.group.add(island);
      this.islands.push({
        group: island,
        baseY: spec.y,
        bobSpeed: 0.45 + (idx % 3) * 0.16,
        bobAmp: 0.9 + (idx % 2) * 0.5,
        phase: idx * 1.1,
        rotSpeed: (idx % 2 === 0 ? 1 : -1) * 0.035,
      });
    });
  }

  /** size 0 disables the sun shadow pass entirely. */
  public setShadowQuality(size: number): void {
    if (size <= 0) {
      this.sunLight.castShadow = false;
      return;
    }
    this.sunLight.castShadow = true;
    if (this.sunLight.shadow.mapSize.width !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public update(dt: number, elapsed: number): void {
    // Subtle sun light warmth pulse
    this.sunLight.intensity = 2.15 + Math.sin(elapsed * 0.4) * 0.08;

    for (const island of this.islands) {
      island.group.position.y =
        island.baseY + Math.sin(elapsed * island.bobSpeed + island.phase) * island.bobAmp;
      island.group.rotation.y += island.rotSpeed * dt;
    }

    for (const cloud of this.clouds) {
      cloud.mesh.position.x += cloud.speed * dt;
      if (cloud.mesh.position.x > cloud.wrapLimit) {
        cloud.mesh.position.x = -cloud.wrapLimit;
      }
    }
  }
}
