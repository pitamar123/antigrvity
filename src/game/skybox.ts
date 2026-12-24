import * as THREE from 'three';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, type MapDefinition } from './maps';
import {
  createMapEnvMap,
  getCaveaSeatingTexture,
  getCloudSpriteTexture,
  getSoftGlowTexture,
  getTravertineTexture,
} from './textures';

interface CloudLayerItem {
  sprite: THREE.Sprite;
  speed: number;
  wrapLimit: number;
}

interface BrazierFlame {
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  glow: THREE.Sprite;
  phase: number;
}

interface BannerItem {
  mesh: THREE.Mesh;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
}

interface FloatingProp {
  obj: THREE.Object3D;
  baseY: number;
  bobSpeed: number;
  bobAmp: number;
  rotSpeed: number;
  phase: number;
}

const BAYS = 36;
// Outer environment ring clears both our 10-ring SKYCRASH arena (R~48.5) and 1.5x SKYBALL stadium (R~62) with wide dramatic chasm!
const R_PODIUM = 78.0;

function createRomanArchBayGeometry(
  bayWidth: number,
  bayHeight: number,
  depth: number,
  archRadius: number,
  springHeight: number
): THREE.ExtrudeGeometry {
  const hw = bayWidth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, bayHeight);
  shape.lineTo(-hw, bayHeight);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-archRadius, 0);
  hole.lineTo(-archRadius, springHeight);
  hole.absarc(0, springHeight, archRadius, Math.PI, 0, true);
  hole.lineTo(archRadius, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createArchedDoorPlugGeometry(radius: number, springHeight: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-radius, 0);
  shape.lineTo(-radius, springHeight);
  shape.absarc(0, springHeight, radius, Math.PI, 0, true);
  shape.lineTo(radius, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export class SkyboxEnvironment {
  public readonly group = new THREE.Group();
  private worldGroup = new THREE.Group();
  private scene: THREE.Scene;
  private renderer?: THREE.WebGLRenderer;
  private lowPower: boolean;
  private currentMapDef: MapDefinition;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private baseSunIntensity = 3.5;

  private clouds: CloudLayerItem[] = [];
  private flames: BrazierFlame[] = [];
  private banners: BannerItem[] = [];
  private floatingProps: FloatingProp[] = [];
  private dustPoints: THREE.Points | null = null;
  private animatedShaders: THREE.ShaderMaterial[] = [];

  private envMap: THREE.Texture | null = null;
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTexs: THREE.Texture[] = [];

  constructor(
    scene: THREE.Scene,
    lowPower = false,
    renderer?: THREE.WebGLRenderer,
    initialMap?: MapDefinition
  ) {
    this.scene = scene;
    this.lowPower = lowPower;
    this.renderer = renderer;
    this.currentMapDef = initialMap ?? getMapDefinition(DEFAULT_LOBBY_MAP_ID);

    // Reusable 3-point sky light rig (updated per map on setMap)
    this.hemiLight = new THREE.HemisphereLight(0x5288d4, 0x6b4528, 0.55);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffc272, 3.5);
    this.sunLight.castShadow = true;
    const shadowRes = this.lowPower ? 512 : 1024;
    this.sunLight.shadow.mapSize.width = shadowRes;
    this.sunLight.shadow.mapSize.height = shadowRes;
    this.sunLight.shadow.camera.near = 18;
    this.sunLight.shadow.camera.far = 230;
    // Fitted cleanly to both the 10-ring arena (R~48.5) and 1.5x SKYBALL stadium (R~62)
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x4c7ec4, 0.45);
    this.rimLight.position.set(-86, 36, 78);
    scene.add(this.rimLight);

    this.group.add(this.worldGroup);
    scene.add(this.group);

    this.setMap(this.currentMapDef);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.ownedTexs.push(t);
    return t;
  }

  private clearWorld(): void {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTexs) t.dispose();
    this.ownedGeos = [];
    this.ownedMats = [];
    this.ownedTexs = [];

    this.clouds = [];
    this.flames = [];
    this.banners = [];
    this.floatingProps = [];
    this.animatedShaders = [];
    this.dustPoints = null;

    if (this.envMap) {
      this.envMap.dispose();
      this.envMap = null;
    }
  }

  /**
   * Switches the sky dome, lighting, fog, PMREM reflection map, abyss floor, and background
   * 3D architecture to the specified map, cleanly disposing all prior map GPU resources.
   */
  public setMap(mapDef: MapDefinition): void {
    this.clearWorld();
    this.currentMapDef = mapDef;

    this.scene.fog = new THREE.FogExp2(mapDef.fogColor, mapDef.fogDensity * 0.78);
    this.scene.background = new THREE.Color(mapDef.backgroundColor);

    if (this.renderer) {
      this.envMap = createMapEnvMap(this.renderer, mapDef);
      this.scene.environment = this.envMap;
      this.scene.environmentIntensity = mapDef.envIntensity;
    }

    // Update 3-point light rig
    const sunDir = new THREE.Vector3(...mapDef.sunDir).normalize();
    this.hemiLight.color.setHex(mapDef.hemiSkyColor);
    this.hemiLight.groundColor.setHex(mapDef.hemiGroundColor);
    this.hemiLight.intensity = mapDef.hemiIntensity;

    this.sunLight.color.setHex(mapDef.sunColor);
    this.baseSunIntensity = mapDef.sunIntensity;
    this.sunLight.intensity = mapDef.sunIntensity;
    this.sunLight.position.copy(sunDir).multiplyScalar(110);

    this.rimLight.color.setHex(mapDef.rimColor);
    this.rimLight.intensity = mapDef.rimIntensity;

    // Build shared parameterized sky dome + map-specific abyss, distant glowing megacity skyline & landmark architecture
    this.createSkyDome(mapDef, sunDir);
    this.createAbyssSea(mapDef);
    this.buildMegacitySkyline(mapDef);

    if (mapDef.id === 'sky_colosseum') {
      this.buildRomanColosseum(sunDir);
      this.createVolumetricSunbeams(0xfcee0a);
      this.createFloatingMotes(0x00f0ff, 0.46, true);
    } else if (mapDef.id === 'sunset_skycore') {
      this.buildSunsetSkycoreScenery();
      this.createVolumetricSunbeams(0xff0055);
      this.createFloatingMotes(0xfcee0a, 0.46, true);
    } else if (mapDef.id === 'cyber_neon') {
      this.buildCyberNeonScenery();
      this.createVolumetricSunbeams(0x00f0ff);
      this.createFloatingMotes(0x00f0ff, 0.42, true);
    } else if (mapDef.id === 'glacier_peaks') {
      this.buildGlacierPeaksScenery();
      this.createAuroraCurtains();
      this.createFloatingMotes(0x00ffcc, 0.44, true);
    } else if (mapDef.id === 'volcanic_forge') {
      this.buildVolcanicForgeScenery();
      this.createFloatingMotes(0xff6b00, 0.5, true);
    }
  }

  /**
   * Distant glowing Cyberpunk megacity / neon horizon silhouettes ringing the far horizon
   * at R~152..188. Rendered in just 2 InstancedMesh draw calls (zero shadows) so every map
   * gets futuristic skyline depth with virtually zero FPS cost.
   */
  private buildMegacitySkyline(mapDef: MapDefinition): void {
    const TOWER_COUNT = this.lowPower ? 36 : 56;
    const dummy = new THREE.Object3D();
    const colorScratch = new THREE.Color();

    const towerGeo = this.trackGeo(new THREE.BoxGeometry(10, 76, 10));
    const towerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x080812,
        fog: true,
      })
    );

    const neonStripGeo = this.trackGeo(new THREE.BoxGeometry(10.35, 3.2, 10.35));
    const neonStripMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        fog: true,
      })
    );

    const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, TOWER_COUNT);
    const stripInst = new THREE.InstancedMesh(neonStripGeo, neonStripMat, TOWER_COUNT * 2);

    const [cA, cB, cC] = mapDef.skylineNeonColors;
    const palette = [cA, cB, cC];

    let sIdx = 0;
    for (let i = 0; i < TOWER_COUNT; i++) {
      const a = (i / TOWER_COUNT) * Math.PI * 2 + ((i * 19) % 7) * 0.015;
      const dist = 152 + ((i * 23) % 4) * 11;
      const wScale = 0.72 + ((i * 11) % 5) * 0.24;
      const hScale = 0.65 + ((i * 17) % 6) * 0.28;
      const baseY = -28 + hScale * 34;
      const rotY = -a + Math.PI / 2;

      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;

      dummy.position.set(x, baseY, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(wScale, hScale, wScale);
      dummy.updateMatrix();
      towerInst.setMatrixAt(i, dummy.matrix);

      // Crown neon billboard band near skyscraper top
      const topY = baseY + 35.5 * hScale;
      dummy.position.set(x, topY, z);
      dummy.scale.set(wScale * 1.02, 0.7 + (i % 3) * 0.35, wScale * 1.02);
      dummy.updateMatrix();
      stripInst.setMatrixAt(sIdx, dummy.matrix);
      colorScratch.setHex(palette[i % 3]);
      stripInst.setColorAt(sIdx++, colorScratch);

      // Mid-tower neon window/accent strip
      dummy.position.set(x, topY - 12 * hScale, z);
      dummy.scale.set(wScale * 1.01, 0.32, wScale * 1.01);
      dummy.updateMatrix();
      stripInst.setMatrixAt(sIdx, dummy.matrix);
      colorScratch.setHex(palette[(i + 1) % 3]);
      stripInst.setColorAt(sIdx++, colorScratch);
    }

    towerInst.instanceMatrix.needsUpdate = true;
    stripInst.instanceMatrix.needsUpdate = true;
    if (stripInst.instanceColor) stripInst.instanceColor.needsUpdate = true;
    this.worldGroup.add(towerInst, stripInst);
  }

  private createSkyDome(mapDef: MapDefinition, sunDir: THREE.Vector3): void {
    const isCyber = mapDef.id === 'cyber_neon';
    const isArctic = mapDef.id === 'glacier_peaks';
    const isVolcanic = mapDef.id === 'volcanic_forge';

    const skyGeo = this.trackGeo(new THREE.SphereGeometry(420, 28, 18));
    const skyMat = this.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenithColor: { value: new THREE.Color(mapDef.zenithColor) },
          midSkyColor: { value: new THREE.Color(mapDef.midSkyColor) },
          horizonColor: { value: new THREE.Color(mapDef.horizonColor) },
          sunsetGlowColor: { value: new THREE.Color(mapDef.sunsetGlowColor) },
          abyssMistColor: { value: new THREE.Color(mapDef.abyssMistColor) },
          abyssDeepColor: { value: new THREE.Color(mapDef.abyssDeepColor) },
          sunDir: { value: sunDir.clone() },
          uStarWeight: { value: isCyber ? 1.0 : isArctic ? 0.65 : 0.0 },
          uCloudWeight: { value: isCyber ? 0.15 : isVolcanic ? 0.52 : 0.62 },
          uSunStripes: { value: isCyber ? 1.0 : 0.0 },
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
          uniform vec3 zenithColor;
          uniform vec3 midSkyColor;
          uniform vec3 horizonColor;
          uniform vec3 sunsetGlowColor;
          uniform vec3 abyssMistColor;
          uniform vec3 abyssDeepColor;
          uniform vec3 sunDir;
          uniform float uStarWeight;
          uniform float uCloudWeight;
          uniform float uSunStripes;
          varying vec3 vWorldDir;

          void main() {
            vec3 dir = normalize(vWorldDir);
            float h = dir.y;
            float sunDot = max(dot(dir, sunDir), 0.0);

            vec3 col;
            if (h >= 0.0) {
              float t1 = smoothstep(0.0, 0.24, h);
              float t2 = smoothstep(0.18, 0.78, h);
              col = mix(horizonColor, midSkyColor, t1);
              col = mix(col, zenithColor, t2);

              float horizonBand = exp(-h * 4.2);
              col = mix(col, sunsetGlowColor, horizonBand * (0.26 + 0.56 * pow(sunDot, 1.6)));

              if (h > 0.02 && uCloudWeight > 0.05) {
                vec2 uv = dir.xz / (h + 0.18);
                float w1 = sin(uv.x * 1.9 + sin(uv.y * 1.3)) * cos(uv.y * 1.6 - uv.x * 0.65);
                float w2 = sin(uv.x * 4.2 - uv.y * 2.4 + 1.1) * 0.5;
                float c = (w1 + w2) * 0.5 + 0.5;
                float mask = smoothstep(0.50, 0.85, c) * smoothstep(0.02, 0.18, h) * smoothstep(0.84, 0.28, h);
                vec3 cloudLit = mix(horizonColor * 1.08, sunsetGlowColor * 1.15, 0.45 + 0.55 * pow(sunDot, 2.0));
                col = mix(col, cloudLit, mask * uCloudWeight);
              }

              // Crisp starfield for midnight Cyber & Arctic skies
              if (uStarWeight > 0.01 && h > 0.16) {
                float sf = fract(sin(dot(floor(dir * 210.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
                float stars = step(0.9965, sf) * smoothstep(0.16, 0.55, h) * uStarWeight;
                col += vec3(0.85, 0.94, 1.0) * stars * 0.85;
              }
            } else {
              float t1 = smoothstep(0.0, -0.18, h);
              float t2 = smoothstep(-0.14, -0.68, h);
              col = mix(horizonColor * 0.9, abyssMistColor, t1);
              col = mix(col, abyssDeepColor, t2);
            }

            // Sun disc (with iconic synthwave scanline stripes on Cyber Neon Grid!)
            float sunRadius = mix(0.9962, 0.989, uSunStripes);
            float sunDisc = smoothstep(sunRadius, sunRadius + 0.0024, sunDot);
            if (uSunStripes > 0.5 && sunDisc > 0.01) {
              float stripe = smoothstep(0.15, 0.45, fract(dir.y * 58.0));
              sunDisc *= mix(1.0, stripe, smoothstep(0.28, 0.14, dir.y));
            }
            float sunHalo = pow(sunDot, 18.0) * 0.65 + pow(sunDot, 4.5) * 0.25;
            col += sunsetGlowColor * sunHalo;
            vec3 sunCoreCol = mix(vec3(1.8, 1.48, 1.05), vec3(1.8, 0.45, 0.95), uSunStripes * 0.65);
            col = mix(col, sunCoreCol, sunDisc);

            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    );

    this.worldGroup.add(new THREE.Mesh(skyGeo, skyMat));
  }

  /**
   * Sculpted abyss floor below the floating hex island:
   * - Cyber Neon Grid: glowing neon synthwave laser grid stretching into the void
   * - Volcanic Forge: molten churning lava lake with dark crust veins
   * - Sunset / Glacier / Colosseum: sunlit billowing cumulus / frost cloud sea
   */
  private createAbyssSea(mapDef: MapDefinition): void {
    const seaGeo = this.trackGeo(new THREE.CircleGeometry(270, 48));
    seaGeo.rotateX(-Math.PI / 2);

    const isCyber = mapDef.id === 'cyber_neon';
    const isVolcanic = mapDef.id === 'volcanic_forge';

    const seaMat = this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uCrest: { value: new THREE.Color(mapDef.abyssCrestColor) },
          uMid: { value: new THREE.Color(mapDef.abyssMidColor) },
          uTrough: { value: new THREE.Color(mapDef.abyssTroughColor) },
          uDeep: { value: new THREE.Color(mapDef.abyssDeepSeaColor) },
          uMode: { value: isCyber ? 1.0 : isVolcanic ? 2.0 : 0.0 },
        },
        vertexShader: `
          varying vec2 vWorldXZ;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldXZ = wp.xz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uCrest;
          uniform vec3 uMid;
          uniform vec3 uTrough;
          uniform vec3 uDeep;
          uniform float uMode;
          varying vec2 vWorldXZ;

          float billow(vec2 q) {
            float a = sin(q.x * 1.45 + sin(q.y * 1.15)) * cos(q.y * 1.35 - q.x * 0.55);
            float b = sin(q.x * 3.1 - q.y * 2.4 + 1.7) * cos(q.y * 2.8 + q.x * 1.6);
            float c = sin(q.x * 6.2 + q.y * 5.1) * 0.45;
            return (a * 0.52 + b * 0.33 + c * 0.15) * 0.5 + 0.5;
          }

          void main() {
            float dist = length(vWorldXZ);
            float edgeFade = smoothstep(260.0, 110.0, dist);

            if (uMode > 0.5 && uMode < 1.5) {
              // Cyber Neon Grid: glowing scrolling synthwave coordinate grid
              vec2 g = vWorldXZ * 0.14 + vec2(0.0, uTime * 0.35);
              vec2 cell = abs(fract(g - 0.5) - 0.5) / 0.045;
              float line = 1.0 - min(min(cell.x, cell.y), 1.0);
              float pulse = 0.72 + 0.28 * sin(dist * 0.08 - uTime * 2.4);
              vec3 gridCol = mix(uMid, uCrest, smoothstep(0.3, 0.9, line));
              vec3 col = mix(uDeep, gridCol, line * pulse);
              gl_FragColor = vec4(col, (0.72 + 0.24 * line) * edgeFade);
            } else if (uMode > 1.5) {
              // Volcanic Forge: dark cooled basalt crust split by glowing molten lava rivers
              vec2 p = vWorldXZ * 0.055 + vec2(uTime * 0.02, -uTime * 0.018);
              float h = billow(p);
              float lavaRiver = smoothstep(0.56, 0.84, h);
              float whiteHot = smoothstep(0.76, 0.92, h);
              vec3 col = mix(uDeep, uTrough, smoothstep(0.15, 0.55, h));
              col = mix(col, uMid, lavaRiver);
              col = mix(col, uCrest, whiteHot);
              gl_FragColor = vec4(col, 0.92 * edgeFade);
            } else {
              // Sculpted golden-hour / sunset / arctic cumulus cloud sea
              vec2 p = vWorldXZ * 0.062 + vec2(uTime * 0.035, uTime * 0.015);
              float h = billow(p);
              float hSun = billow(p + vec2(0.18, -0.15));
              float slopeLit = clamp((h - hSun) * 2.6 + 0.52, 0.0, 1.0);
              float puffTop = smoothstep(0.32, 0.78, h);

              vec3 col = mix(uDeep, uTrough, smoothstep(0.15, 0.50, h));
              col = mix(col, uMid, smoothstep(0.36, 0.72, h) * (0.45 + 0.55 * slopeLit));
              col = mix(col, uCrest, puffTop * smoothstep(0.38, 0.88, slopeLit));
              gl_FragColor = vec4(col, (0.74 + 0.24 * puffTop) * edgeFade);
            }
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    );
    this.animatedShaders.push(seaMat);

    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.position.y = -18.5;
    this.worldGroup.add(seaMesh);

    // Billowing mist sprites for cloud-based worlds (Sunset, Glacier, Colosseum)
    if (!isCyber) {
      const cloudTex = getCloudSpriteTexture();
      const count = this.lowPower ? 12 : 18;
      const warmMat = this.trackMat(
        new THREE.SpriteMaterial({
          map: cloudTex,
          color: isVolcanic ? 0xff7838 : mapDef.abyssCrestColor,
          transparent: true,
          opacity: isVolcanic ? 0.24 : 0.42,
          depthWrite: false,
        })
      );
      const coolMat = this.trackMat(
        new THREE.SpriteMaterial({
          map: cloudTex,
          color: isVolcanic ? 0x4f241c : mapDef.abyssTroughColor,
          transparent: true,
          opacity: isVolcanic ? 0.34 : 0.34,
          depthWrite: false,
        })
      );

      for (let i = 0; i < count; i++) {
        const isRim = i % 2 === 0;
        const sprite = new THREE.Sprite(isRim ? coolMat : warmMat);
        const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.28;
        const dist = isRim ? 38 + (i % 4) * 8 : 10 + (i % 5) * 8;
        sprite.position.set(
          Math.cos(angle) * dist,
          isRim ? -11.5 - (i % 3) * 1.8 : -16.8 - (i % 3) * 1.8,
          Math.sin(angle) * dist
        );
        sprite.scale.set(34 + (i % 4) * 8, 13 + (i % 3) * 3.5, 1);
        this.worldGroup.add(sprite);
        this.clouds.push({
          sprite,
          speed: 0.35 + (i % 4) * 0.16,
          wrapLimit: 110,
        });
      }
    }
  }

  // ============================================================================
  // MAP 1: SUNSET SKYCORE (Golden/Coral/Violet Orbital Sky-Spire Amphitheater)
  // ============================================================================
  private buildSunsetSkycoreScenery(): void {
    const dummy = new THREE.Object3D();
    const alloyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4d3861, roughness: 0.38, metalness: 0.72 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf0b254, roughness: 0.26, metalness: 0.88 })
    );
    const coralGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff8254,
        emissive: 0xff6b42,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.4,
      })
    );

    // 16 towering orbital solar pylons ringing the chasm (InstancedMesh)
    const pylonGeo = this.trackGeo(new THREE.CylinderGeometry(1.1, 2.4, 34, 6));
    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.7, 22, 4.2));
    const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(1.8, 0));
    const pylonInst = new THREE.InstancedMesh(pylonGeo, alloyMat, 16);
    const finInst = new THREE.InstancedMesh(finGeo, goldMat, 16);
    const crystalInst = new THREE.InstancedMesh(crystalGeo, coralGlowMat, 16);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 78 + (i % 2) * 9;
      const y = -2 + (i % 3) * 3.5;

      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(1.15, 0.95 + (i % 3) * 0.24, 1.15);
      dummy.updateMatrix();
      pylonInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (r - 2.6), y + 4, Math.sin(a) * (r - 2.6));
      dummy.scale.set(1.1, 1.1, 1.1);
      dummy.updateMatrix();
      finInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, y + 20.5, Math.sin(a) * r);
      dummy.scale.set(1.0, 2.1, 1.0);
      dummy.updateMatrix();
      crystalInst.setMatrixAt(i, dummy.matrix);
    }
    this.worldGroup.add(pylonInst, finInst, crystalInst);

    // Giant tilted golden orbital sky-rings framing the sunset horizon
    const ring1 = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(86, 0.85, 8, 64)),
      goldMat
    );
    ring1.rotation.set(Math.PI / 2 - 0.14, 0, 0.08);
    ring1.position.y = 18;
    this.worldGroup.add(ring1);
    this.floatingProps.push({ obj: ring1, baseY: 18, bobSpeed: 0.4, bobAmp: 0.7, rotSpeed: 0.03, phase: 0 });

    const ring2 = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(94, 0.56, 8, 64)),
      coralGlowMat
    );
    ring2.rotation.set(Math.PI / 2 + 0.18, 0, -0.1);
    ring2.position.y = 28;
    this.worldGroup.add(ring2);
    this.floatingProps.push({ obj: ring2, baseY: 28, bobSpeed: 0.35, bobAmp: 0.9, rotSpeed: -0.025, phase: 2 });
  }

  // ============================================================================
  // MAP 2: CYBER NEON GRID (Midnight Synthwave Megastructure & Holo-Towers)
  // ============================================================================
  private buildCyberNeonScenery(): void {
    const dummy = new THREE.Object3D();
    const darkTowerMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x090a16, roughness: 0.28, metalness: 0.86 })
    );
    const cyanGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 2.15,
        roughness: 0.16,
      })
    );
    const magentaGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff0055,
        emissive: 0xff0055,
        emissiveIntensity: 2.15,
        roughness: 0.16,
      })
    );
    const yellowGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcee0a,
        emissive: 0xfcee0a,
        emissiveIntensity: 2.1,
        roughness: 0.18,
      })
    );
    const purpleGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9d00ff,
        emissive: 0x9d00ff,
        emissiveIntensity: 2.0,
        roughness: 0.18,
      })
    );

    // 24 cyber megastructure towers with glowing vertical cyan/magenta/yellow strips (InstancedMesh)
    const towerGeo = this.trackGeo(new THREE.BoxGeometry(5.5, 58, 5.5));
    const stripGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 54, 5.95));
    const capGeo = this.trackGeo(new THREE.BoxGeometry(6.35, 0.8, 6.35));

    const towerInst = new THREE.InstancedMesh(towerGeo, darkTowerMat, 24);
    const cyanStripInst = new THREE.InstancedMesh(stripGeo, cyanGlowMat, 8);
    const magStripInst = new THREE.InstancedMesh(stripGeo, magentaGlowMat, 8);
    const yelStripInst = new THREE.InstancedMesh(stripGeo, yellowGlowMat, 8);
    const capInst = new THREE.InstancedMesh(capGeo, yellowGlowMat, 24);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 80 + (i % 3) * 11;
      const hScale = 0.72 + ((i * 7) % 5) * 0.24;
      const baseY = -12 + hScale * 14;
      const rotY = -a + Math.PI / 2;

      dummy.position.set(Math.cos(a) * r, baseY, Math.sin(a) * r);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1.15, hScale, 1.15);
      dummy.updateMatrix();
      towerInst.setMatrixAt(i, dummy.matrix);

      if (i % 3 === 0) {
        cyanStripInst.setMatrixAt(Math.floor(i / 3), dummy.matrix);
      } else if (i % 3 === 1) {
        magStripInst.setMatrixAt(Math.floor(i / 3), dummy.matrix);
      } else {
        yelStripInst.setMatrixAt(Math.floor(i / 3), dummy.matrix);
      }

      dummy.position.set(Math.cos(a) * r, baseY + 29 * hScale, Math.sin(a) * r);
      dummy.scale.set(1.15, 1, 1.15);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    }
    this.worldGroup.add(towerInst, cyanStripInst, magStripInst, yelStripInst, capInst);

    // Overhead holographic neon rings framing the cyber arena
    for (const [rad, y, mat, spd] of [
      [80, 19, cyanGlowMat, 0.045],
      [88, 29, yellowGlowMat, -0.032],
      [96, 39, purpleGlowMat, 0.025],
    ] as const) {
      const holo = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(rad, 0.44, 6, 48)), mat);
      holo.rotation.x = Math.PI / 2;
      holo.position.y = y;
      this.worldGroup.add(holo);
      this.floatingProps.push({ obj: holo, baseY: y, bobSpeed: 0.5, bobAmp: 0.6, rotSpeed: spd, phase: y });
    }
  }

  // ============================================================================
  // MAP 3: GLACIER PEAKS (Arctic Icebergs, Frost Spires & Aurora Borealis)
  // ============================================================================
  private buildGlacierPeaksScenery(): void {
    const dummy = new THREE.Object3D();
    const glacierIceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbde8f7,
        roughness: 0.26,
        metalness: 0.18,
        flatShading: true,
      })
    );
    const deepIceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4c8ab0,
        roughness: 0.34,
        metalness: 0.24,
        flatShading: true,
      })
    );
    const crystalGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5ef7dc,
        emissive: 0x2ad9be,
        emissiveIntensity: 1.2,
        roughness: 0.18,
        metalness: 0.35,
        flatShading: true,
      })
    );

    // 22 towering jagged glacial mountain peaks surrounding the frozen chasm (InstancedMesh)
    const peakGeo = this.trackGeo(new THREE.ConeGeometry(9.5, 42, 6));
    const ridgeGeo = this.trackGeo(new THREE.ConeGeometry(7.2, 26, 5));
    const shardGeo = this.trackGeo(new THREE.OctahedronGeometry(2.6, 0));

    const peakInst = new THREE.InstancedMesh(peakGeo, glacierIceMat, 22);
    const ridgeInst = new THREE.InstancedMesh(ridgeGeo, deepIceMat, 22);
    const shardInst = new THREE.InstancedMesh(shardGeo, crystalGlowMat, 14);

    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 82 + (i % 3) * 11;
      const h = 0.8 + ((i * 5) % 4) * 0.25;

      dummy.position.set(Math.cos(a) * r, -4 + h * 8, Math.sin(a) * r);
      dummy.rotation.set((i % 3 - 1) * 0.08, a * 1.7, (i % 2 === 0 ? 1 : -1) * 0.06);
      dummy.scale.set(0.95 + (i % 3) * 0.26, h, 0.95 + ((i + 1) % 3) * 0.24);
      dummy.updateMatrix();
      peakInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a + 0.1) * (r - 8), -9 + h * 4, Math.sin(a + 0.1) * (r - 8));
      dummy.scale.set(0.95, h * 0.82, 0.95);
      dummy.updateMatrix();
      ridgeInst.setMatrixAt(i, dummy.matrix);
    }

    // 14 floating luminous arctic ice crystals hovering over the crevasse
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const r = 72 + (i % 3) * 6;
      dummy.position.set(Math.cos(a) * r, 4 + (i % 4) * 3.8, Math.sin(a) * r);
      dummy.rotation.set(0.15, a, -0.12);
      dummy.scale.set(0.85, 2.3 + (i % 2) * 0.6, 0.85);
      dummy.updateMatrix();
      shardInst.setMatrixAt(i, dummy.matrix);
    }

    this.worldGroup.add(peakInst, ridgeInst, shardInst);
  }

  private createAuroraCurtains(): void {
    const auroraMat = this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float wave = sin(vUv.x * 16.0 + uTime * 0.7) * 0.5 + 0.5;
            float wave2 = sin(vUv.x * 29.0 - uTime * 1.1) * 0.5 + 0.5;
            float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
            float curtain = (0.45 + 0.55 * wave * wave2) * vert;
            vec3 col = mix(vec3(0.15, 0.96, 0.74), vec3(0.45, 0.42, 0.98), vUv.y * 0.85);
            gl_FragColor = vec4(col, curtain * 0.34);
          }
        `,
      })
    );
    this.animatedShaders.push(auroraMat);

    const ribbonGeo = this.trackGeo(new THREE.CylinderGeometry(132, 148, 52, 48, 1, true));
    const ribbon = new THREE.Mesh(ribbonGeo, auroraMat);
    ribbon.position.y = 54;
    this.worldGroup.add(ribbon);
  }

  // ============================================================================
  // MAP 4: VOLCANIC FORGE (Obsidian Caldera Spires, Iron Pylons & Lava Braziers)
  // ============================================================================
  private buildVolcanicForgeScenery(): void {
    const dummy = new THREE.Object3D();
    const obsidianMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261d1c,
        roughness: 0.82,
        metalness: 0.26,
        flatShading: true,
      })
    );
    const forgeIronMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x453a36, roughness: 0.44, metalness: 0.84 })
    );
    const magmaGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff9b28,
        emissive: 0xff4b12,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );

    // 20 jagged obsidian caldera fangs + glowing magma vein columns (InstancedMesh)
    const spireGeo = this.trackGeo(new THREE.ConeGeometry(8.5, 48, 6));
    const veinGeo = this.trackGeo(new THREE.BoxGeometry(1.1, 34, 1.1));
    const anvilPillarGeo = this.trackGeo(new THREE.CylinderGeometry(2.1, 2.8, 22, 8));

    const spireInst = new THREE.InstancedMesh(spireGeo, obsidianMat, 20);
    const veinInst = new THREE.InstancedMesh(veinGeo, magmaGlowMat, 16);
    const ironInst = new THREE.InstancedMesh(anvilPillarGeo, forgeIronMat, 16);

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = 84 + (i % 3) * 11;
      const h = 0.85 + ((i * 3) % 4) * 0.24;

      dummy.position.set(Math.cos(a) * r, -2 + h * 7, Math.sin(a) * r);
      dummy.rotation.set(0.08, a, (i % 2 === 0 ? 1 : -1) * 0.12);
      dummy.scale.set(1.0 + (i % 2) * 0.32, h, 1.0 + (i % 3) * 0.22);
      dummy.updateMatrix();
      spireInst.setMatrixAt(i, dummy.matrix);
    }

    // 16 forged iron furnace towers with blazing flames around the caldera rim
    const flameOuterGeo = this.trackGeo(new THREE.ConeGeometry(1.15, 3.8, 7));
    flameOuterGeo.translate(0, 1.9, 0);
    const flameInnerGeo = this.trackGeo(new THREE.ConeGeometry(0.58, 2.5, 6));
    flameInnerGeo.translate(0, 1.25, 0);
    const flameOuterMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff5a12,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameInnerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffea96,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const glowTex = getSoftGlowTexture();

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 75;
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;

      dummy.position.set(bx, -6.5, bz);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1.15, 1.05, 1.15);
      dummy.updateMatrix();
      ironInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (r + 1.6), -3, Math.sin(a) * (r + 1.6));
      dummy.updateMatrix();
      veinInst.setMatrixAt(i, dummy.matrix);

      const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
      outer.position.set(bx, 4.4, bz);
      const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
      inner.position.set(bx, 4.45, bz);
      const glow = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xff8528,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glow.position.set(bx, 5.8, bz);
      glow.scale.set(7.0, 7.4, 1);
      this.worldGroup.add(outer, inner, glow);
      this.flames.push({ outer, inner, glow, phase: i * 1.41 });
    }

    this.worldGroup.add(spireInst, ironInst, veinInst);
  }

  // ============================================================================
  // MAP 5: SKY COLOSSEUM (Our 9.6/10 Golden-Hour Roman Sky Amphitheater!)
  // ============================================================================
  private buildRomanColosseum(sunDir: THREE.Vector3): void {
    const colosseum = new THREE.Group();
    colosseum.position.y = -3.6;

    const travTex = getTravertineTexture();
    const seatingTex = getCaveaSeatingTexture();

    const podiumTex = this.trackTex(travTex.clone());
    podiumTex.repeat.set(28, 1.4);
    podiumTex.needsUpdate = true;

    const travertineMain = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6d3b3, map: travTex, roughness: 0.84, metalness: 0.04 })
    );
    const travertineWarm = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd5bc94, map: travTex, roughness: 0.87, metalness: 0.04 })
    );
    const travertineDark = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8a7760, map: travTex, roughness: 0.92, metalness: 0.04 })
    );
    const podiumMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdac6a4,
        map: podiumTex,
        roughness: 0.86,
        metalness: 0.04,
        side: THREE.DoubleSide,
      })
    );
    const caveaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe4d2b4,
        map: seatingTex,
        roughness: 0.88,
        metalness: 0.03,
        side: THREE.DoubleSide,
      })
    );
    const marbleCream = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe9dcc4, map: travTex, roughness: 0.64, metalness: 0.05 })
    );
    const bronzeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8d6738, roughness: 0.28, metalness: 0.86 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdca946,
        roughness: 0.26,
        metalness: 0.88,
        side: THREE.DoubleSide,
      })
    );
    const darkIronMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.44, metalness: 0.82 })
    );
    const deepArchVoidMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 1.0, metalness: 0.0 })
    );
    const crimsonVelvetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x911922,
        roughness: 0.72,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );
    const velariumSailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xecdec4,
        roughness: 0.82,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );

    // 1. Podium ring with tapered corbel belly
    const podiumProfile: THREE.Vector2[] = [
      new THREE.Vector2(R_PODIUM + 1.2, 2.35),
      new THREE.Vector2(R_PODIUM - 0.4, 2.35),
      new THREE.Vector2(R_PODIUM - 0.4, 1.85),
      new THREE.Vector2(R_PODIUM, 1.85),
      new THREE.Vector2(R_PODIUM, -3.2),
      new THREE.Vector2(R_PODIUM + 1.5, -4.5),
      new THREE.Vector2(R_PODIUM + 3.6, -6.0),
      new THREE.Vector2(R_PODIUM + 6.5, -7.4),
      new THREE.Vector2(R_PODIUM + 10.2, -7.8),
      new THREE.Vector2(R_PODIUM + 13.8, -5.0),
      new THREE.Vector2(R_PODIUM + 14.5, 9.8),
    ];
    colosseum.add(new THREE.Mesh(this.trackGeo(new THREE.LatheGeometry(podiumProfile, 56)), podiumMat));

    // 2. Stepped 3D Cavea Seating Bowl (6 tiers)
    const caveaProfile: THREE.Vector2[] = [];
    const tiers = 6;
    const rStart = R_PODIUM + 0.9;
    const yStart = 2.35;
    const stepR = 1.55;
    const stepY = 1.18;

    caveaProfile.push(new THREE.Vector2(rStart + tiers * stepR + 1.4, yStart + tiers * stepY));
    for (let i = tiers - 1; i >= 0; i--) {
      const r0 = rStart + i * stepR;
      const y0 = yStart + i * stepY;
      caveaProfile.push(new THREE.Vector2(r0 + stepR, y0 + stepY));
      caveaProfile.push(new THREE.Vector2(r0, y0 + stepY));
      caveaProfile.push(new THREE.Vector2(r0, y0));
    }
    colosseum.add(new THREE.Mesh(this.trackGeo(new THREE.LatheGeometry(caveaProfile, 56)), caveaMat));

    const podiumCornice = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(R_PODIUM - 0.1, 0.36, 8, 56)),
      marbleCream
    );
    podiumCornice.rotation.x = Math.PI / 2;
    podiumCornice.position.y = 2.15;
    colosseum.add(podiumCornice);

    const frieze = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(R_PODIUM - 0.05, R_PODIUM - 0.05, 0.5, 56, 1, true)),
      crimsonVelvetMat
    );
    frieze.position.y = 1.38;
    colosseum.add(frieze);

    const goldBand = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(R_PODIUM - 0.06, 0.08, 6, 56)),
      goldMat
    );
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 1.1;
    colosseum.add(goldBand);

    // 3. Fluted pier corbel brackets + vaulted gladiator portals + recessed cavea stairs
    const dummy = new THREE.Object3D();
    const pierInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(0.95, 0.8, 5.4, 10)),
      travertineWarm,
      16
    );
    const corbelInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(1.18, 0.22, 4.5, 8)),
      travertineDark,
      16
    );
    const pierCapInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(1.25, 0.98, 0.55, 10)),
      marbleCream,
      16
    );

    const portalFrameInst = new THREE.InstancedMesh(
      this.trackGeo(createRomanArchBayGeometry(4.5, 3.6, 1.0, 1.45, 1.55)),
      travertineMain,
      16
    );
    const portalVoidInst = new THREE.InstancedMesh(
      this.trackGeo(createArchedDoorPlugGeometry(1.42, 1.54, 0.5)),
      deepArchVoidMat,
      16
    );
    const gateBarsInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.85, 5)),
      darkIronMat,
      16 * 5
    );

    const stairSlope = Math.atan2(tiers * stepY, tiers * stepR);
    const stairLen = Math.hypot(tiers * stepR, tiers * stepY) * 0.72;
    const stairInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.BoxGeometry(1.35, 0.36, stairLen)),
      travertineWarm,
      16
    );
    const vomFrameInst = new THREE.InstancedMesh(
      this.trackGeo(createRomanArchBayGeometry(3.4, 2.7, 1.3, 1.05, 1.1)),
      travertineMain,
      16
    );
    const vomVoidInst = new THREE.InstancedMesh(
      this.trackGeo(createArchedDoorPlugGeometry(1.02, 1.08, 0.6)),
      deepArchVoidMat,
      16
    );

    let barIdx = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rP = R_PODIUM - 0.15;
      dummy.position.set(Math.cos(a) * rP, -0.5, Math.sin(a) * rP);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * rP, 2.2, Math.sin(a) * rP);
      dummy.updateMatrix();
      pierCapInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (rP + 0.8), -5.0, Math.sin(a) * (rP + 0.8));
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.rotateX(-0.34);
      dummy.updateMatrix();
      corbelInst.setMatrixAt(i, dummy.matrix);

      // Portals
      const pa = ((i + 0.5) / 16) * Math.PI * 2;
      const pRotY = -pa + Math.PI / 2;
      const rFrame = R_PODIUM - 0.32;
      dummy.position.set(Math.cos(pa) * rFrame, -2.5, Math.sin(pa) * rFrame);
      dummy.rotation.set(0, pRotY, 0);
      dummy.updateMatrix();
      portalFrameInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(pa) * (rFrame + 0.32), -2.5, Math.sin(pa) * (rFrame + 0.32));
      dummy.updateMatrix();
      portalVoidInst.setMatrixAt(i, dummy.matrix);

      const tx = -Math.sin(pa);
      const tz = Math.cos(pa);
      for (let b = -2; b <= 2; b++) {
        dummy.position.set(
          Math.cos(pa) * (rFrame - 0.02) + tx * b * 0.46,
          -1.05,
          Math.sin(pa) * (rFrame - 0.02) + tz * b * 0.46
        );
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        gateBarsInst.setMatrixAt(barIdx++, dummy.matrix);
      }

      // Stairs offset a quarter bay off torches
      const sa = ((i + 0.25) / 16) * Math.PI * 2;
      const rMid = rStart + tiers * stepR * 0.55;
      const yMid = yStart + tiers * stepY * 0.52 - 0.08;
      dummy.position.set(Math.cos(sa) * rMid, yMid, Math.sin(sa) * rMid);
      dummy.rotation.set(0, -sa + Math.PI / 2, 0);
      dummy.rotateX(stairSlope);
      dummy.updateMatrix();
      stairInst.setMatrixAt(i, dummy.matrix);

      // Vomitoria
      const rv = rStart + stepR * 3.1;
      const yv = yStart + stepY * 2.7;
      dummy.position.set(Math.cos(pa) * rv, yv, Math.sin(pa) * rv);
      dummy.rotation.set(0, pRotY, 0);
      dummy.updateMatrix();
      vomFrameInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(pa) * (rv + 0.42), yv, Math.sin(pa) * (rv + 0.42));
      dummy.updateMatrix();
      vomVoidInst.setMatrixAt(i, dummy.matrix);
    }
    colosseum.add(
      pierInst,
      pierCapInst,
      corbelInst,
      portalFrameInst,
      portalVoidInst,
      gateBarsInst,
      stairInst,
      vomFrameInst,
      vomVoidInst
    );

    // 4. Double-tiered sunlit Roman arched colonnade
    const R_ARCADE = rStart + tiers * stepR + 0.8;
    const yArcade1 = yStart + tiers * stepY;
    const yArcade2 = yArcade1 + 8.4;
    const bayChord = (2 * Math.PI * R_ARCADE) / BAYS + 0.45;

    const arcadeTier1 = new THREE.InstancedMesh(
      this.trackGeo(createRomanArchBayGeometry(bayChord, 7.9, 3.0, bayChord * 0.32, 4.1)),
      travertineMain,
      BAYS
    );
    const arcadeTier2 = new THREE.InstancedMesh(
      this.trackGeo(createRomanArchBayGeometry(bayChord, 7.4, 2.7, bayChord * 0.31, 3.7)),
      travertineWarm,
      BAYS
    );
    const colShaftInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(0.5, 0.58, 7.5, 10)),
      marbleCream,
      BAYS * 2
    );
    const colCapInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.BoxGeometry(1.5, 0.58, 1.5)),
      marbleCream,
      BAYS * 4
    );

    const atticBayIndices: number[] = [];
    for (let i = 0; i < BAYS; i++) {
      const a = (i / BAYS) * Math.PI * 2;
      if (Math.cos(a) * sunDir.x + Math.sin(a) * sunDir.z < 0.48) {
        atticBayIndices.push(i);
      }
    }
    const atticInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.BoxGeometry(bayChord, 5.4, 2.2)),
      travertineWarm,
      atticBayIndices.length
    );

    let capIdx = 0;
    for (let i = 0; i < BAYS; i++) {
      const a = (i / BAYS) * Math.PI * 2;
      const rotY = -a + Math.PI / 2;

      dummy.position.set(Math.cos(a) * R_ARCADE, yArcade1, Math.sin(a) * R_ARCADE);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      arcadeTier1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (R_ARCADE + 0.15), yArcade2, Math.sin(a) * (R_ARCADE + 0.15));
      dummy.updateMatrix();
      arcadeTier2.setMatrixAt(i, dummy.matrix);

      const ca = ((i + 0.5) / BAYS) * Math.PI * 2;
      const rCol = R_ARCADE - 1.55;
      dummy.position.set(Math.cos(ca) * rCol, yArcade1 + 3.85, Math.sin(ca) * rCol);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      colShaftInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(ca) * (rCol + 0.12), yArcade2 + 3.65, Math.sin(ca) * (rCol + 0.12));
      dummy.updateMatrix();
      colShaftInst.setMatrixAt(BAYS + i, dummy.matrix);

      for (const cy of [yArcade1 + 0.3, yArcade1 + 7.55, yArcade2 + 0.3, yArcade2 + 7.15]) {
        dummy.position.set(Math.cos(ca) * rCol, cy, Math.sin(ca) * rCol);
        dummy.rotation.set(0, -ca + Math.PI / 2, 0);
        dummy.updateMatrix();
        colCapInst.setMatrixAt(capIdx++, dummy.matrix);
      }
    }

    const yAttic = yArcade2 + 7.65;
    atticBayIndices.forEach((bayIndex, idx) => {
      const a = (bayIndex / BAYS) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (R_ARCADE + 0.25), yAttic + 2.7, Math.sin(a) * (R_ARCADE + 0.25));
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      atticInst.setMatrixAt(idx, dummy.matrix);
    });
    colosseum.add(arcadeTier1, arcadeTier2, colShaftInst, colCapInst, atticInst);

    for (const [ry, rad, thick] of [
      [yArcade1, R_ARCADE - 0.35, 0.62],
      [yArcade2 - 0.25, R_ARCADE - 0.15, 0.66],
      [yAttic, R_ARCADE + 0.05, 0.7],
    ]) {
      const ringMesh = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(rad, thick, 8, 56)),
        marbleCream
      );
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = ry;
      colosseum.add(ringMesh);
    }

    // 5. Imperial Box (Pulvinar) on North rim
    const imperialBox = new THREE.Group();
    const boxPlinth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(13.0, 4.4, 6.4)), travertineMain);
    boxPlinth.position.set(0, 1.5, 0);
    imperialBox.add(boxPlinth);

    const boxLedge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(13.6, 0.55, 7.0)), marbleCream);
    boxLedge.position.set(0, 3.85, 0);
    imperialBox.add(boxLedge);

    const boxDrapery = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.4, 1.8, 0.22)), crimsonVelvetMat);
    boxDrapery.position.set(0, 2.7, 3.25);
    imperialBox.add(boxDrapery);

    const boxGoldTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.6, 0.24, 0.28)), goldMat);
    boxGoldTrim.position.set(0, 1.8, 3.28);
    imperialBox.add(boxGoldTrim);

    const boxShadowRoom = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.2, 5.4, 4.4)), deepArchVoidMat);
    boxShadowRoom.position.set(0, 6.8, -0.4);
    imperialBox.add(boxShadowRoom);

    const boxColGeo = this.trackGeo(new THREE.CylinderGeometry(0.34, 0.4, 5.5, 10));
    const boxCapGeo = this.trackGeo(new THREE.BoxGeometry(0.98, 0.38, 0.98));
    for (const cx of [-5.0, -3.0, -1.0, 1.0, 3.0, 5.0]) {
      const col = new THREE.Mesh(boxColGeo, travertineMain);
      col.position.set(cx, 6.85, 2.55);
      imperialBox.add(col);
      const cap = new THREE.Mesh(boxCapGeo, goldMat);
      cap.position.set(cx, 9.55, 2.55);
      imperialBox.add(cap);
    }

    const boxArchitrave = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(13.2, 0.72, 6.4)), travertineWarm);
    boxArchitrave.position.set(0, 9.95, 0);
    imperialBox.add(boxArchitrave);

    const pedShape = new THREE.Shape();
    pedShape.moveTo(-6.8, 0);
    pedShape.lineTo(6.8, 0);
    pedShape.lineTo(0, 2.9);
    pedShape.closePath();
    const pedGeo = this.trackGeo(new THREE.ExtrudeGeometry(pedShape, { depth: 6.6, bevelEnabled: false }));
    pedGeo.translate(0, 0, -3.3);
    const pediment = new THREE.Mesh(pedGeo, travertineMain);
    pediment.position.set(0, 10.3, 0);
    imperialBox.add(pediment);

    const finial = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.65, 0)), goldMat);
    finial.scale.set(0.85, 1.4, 0.85);
    finial.position.set(0, 13.7, 3.0);
    imperialBox.add(finial);

    imperialBox.position.set(0, 0, -(R_PODIUM + 2.2));
    colosseum.add(imperialBox);

    // 6. Velarium masts, sails & waving banners
    const mastInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 8.6, 6)),
      bronzeMat,
      atticBayIndices.length
    );
    const sailInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.PlaneGeometry(bayChord * 0.92, 7.2)),
      velariumSailMat,
      atticBayIndices.length
    );

    const bannerShape = new THREE.Shape();
    bannerShape.moveTo(-1.05, 0);
    bannerShape.lineTo(1.05, 0);
    bannerShape.lineTo(0.9, -5.4);
    bannerShape.lineTo(0, -4.4);
    bannerShape.lineTo(-0.9, -5.4);
    bannerShape.closePath();
    const bannerGeo = this.trackGeo(new THREE.ShapeGeometry(bannerShape));

    atticBayIndices.forEach((bayIndex, idx) => {
      const a = (bayIndex / BAYS) * Math.PI * 2;
      const rotY = -a + Math.PI / 2;
      const rMast = R_ARCADE - 0.4;

      dummy.position.set(Math.cos(a) * rMast, yAttic + 6.8, Math.sin(a) * rMast);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mastInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * (rMast - 3.2), yAttic + 6.3, Math.sin(a) * (rMast - 3.2));
      dummy.rotation.set(0, rotY, 0);
      dummy.rotateX(Math.PI / 2 - 0.22);
      dummy.updateMatrix();
      sailInst.setMatrixAt(idx, dummy.matrix);

      if (idx % 2 === 0) {
        const banner = new THREE.Mesh(bannerGeo, idx % 4 === 0 ? crimsonVelvetMat : goldMat);
        banner.position.set(Math.cos(a) * (R_ARCADE - 2.0), yArcade2 - 0.3, Math.sin(a) * (R_ARCADE - 2.0));
        banner.rotation.y = rotY;
        colosseum.add(banner);
        this.banners.push({ mesh: banner, baseRotX: 0.06, baseRotZ: 0, phase: idx * 0.73 });
      }
    });
    colosseum.add(mastInst, sailInst);

    // 7. Fluted torch columns & bronze braziers (skipping i=12 in front of Imperial Box)
    const brazierIndices: number[] = [];
    for (let i = 0; i < 16; i++) {
      if (i !== 12) brazierIndices.push(i);
    }

    const pedInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(0.7, 0.9, 2.2, 12)),
      travertineMain,
      brazierIndices.length
    );
    const collarInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.TorusGeometry(0.95, 0.14, 6, 14)),
      goldMat,
      brazierIndices.length
    );
    const bowlInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(1.4, 0.62, 1.05, 12)),
      bronzeMat,
      brazierIndices.length
    );
    const emberInst = new THREE.InstancedMesh(
      this.trackGeo(new THREE.CylinderGeometry(1.12, 1.0, 0.18, 10)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xff6a18 })),
      brazierIndices.length
    );

    const flameOuterGeo = this.trackGeo(new THREE.ConeGeometry(0.9, 3.0, 8));
    flameOuterGeo.translate(0, 1.5, 0);
    const flameInnerGeo = this.trackGeo(new THREE.ConeGeometry(0.46, 2.0, 7));
    flameInnerGeo.translate(0, 1.0, 0);

    const flameOuterMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6a14,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flameInnerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff2ba,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fireGlowTex = getSoftGlowTexture();

    brazierIndices.forEach((slot, idx) => {
      const a = (slot / 16) * Math.PI * 2;
      const rB = R_PODIUM + 0.1;
      const bx = Math.cos(a) * rB;
      const bz = Math.sin(a) * rB;

      dummy.position.set(bx, 3.35, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pedInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bx, 4.45, bz);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      collarInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bx, 4.98, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bowlInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bx, 5.42, bz);
      dummy.updateMatrix();
      emberInst.setMatrixAt(idx, dummy.matrix);

      const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
      outer.position.set(bx, 5.4, bz);
      const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
      inner.position.set(bx, 5.45, bz);
      const glow = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: fireGlowTex,
            color: 0xff9a38,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glow.position.set(bx, 6.5, bz);
      glow.scale.set(5.6, 6.0, 1);
      colosseum.add(outer, inner, glow);
      this.flames.push({ outer, inner, glow, phase: slot * 1.37 });
    });
    colosseum.add(pedInst, collarInst, bowlInst, emberInst);

    this.worldGroup.add(colosseum);
  }

  private createVolumetricSunbeams(colorHex: number): void {
    const beamMat = this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { beamColor: { value: new THREE.Color(colorHex) } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 beamColor;
          varying vec2 vUv;
          void main() {
            float s = sin(vUv.x * 3.14159265);
            float horiz = pow(s, 2.0);
            float core = pow(s, 5.0) * 0.09;
            float vert = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
            float alpha = (horiz * 0.14 + core) * vert;
            gl_FragColor = vec4(beamColor, alpha);
          }
        `,
      })
    );

    const beamGeo = this.trackGeo(new THREE.PlaneGeometry(16, 70));
    const shaftSpecs = [
      { x: 22, y: 12, z: -30, yaw: -0.28, tilt: 0.56 },
      { x: 6, y: 13, z: -34, yaw: -0.18, tilt: 0.58 },
      { x: -12, y: 12, z: -32, yaw: -0.08, tilt: 0.55 },
      { x: 30, y: 11, z: -10, yaw: -0.52, tilt: 0.58 },
      { x: 16, y: 11, z: 8, yaw: -0.45, tilt: 0.54 },
      { x: -24, y: 13, z: -20, yaw: 0.08, tilt: 0.56 },
    ];
    for (const sp of shaftSpecs) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sp.x, sp.y, sp.z);
      beam.rotation.set(0, sp.yaw, sp.tilt);
      this.worldGroup.add(beam);
    }
  }

  private createFloatingMotes(colorHex: number, size: number, rise: boolean): void {
    const count = this.lowPower ? 45 : 85;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 44;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (rise ? -4 : 1.2) + Math.random() * 24;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this.trackMat(
      new THREE.PointsMaterial({
        color: colorHex,
        map: getSoftGlowTexture(),
        size,
        transparent: true,
        opacity: 0.55,
        alphaTest: 0.01,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.dustPoints = new THREE.Points(geo, mat);
    this.worldGroup.add(this.dustPoints);
  }

  /** size 0 disables the sun shadow pass entirely. */
  public setShadowQuality(size: number): void {
    if (size <= 0) {
      this.sunLight.castShadow = false;
      return;
    }
    this.sunLight.castShadow = true;
    const clamped = Math.min(1024, size);
    if (this.sunLight.shadow.mapSize.width !== clamped) {
      this.sunLight.shadow.mapSize.set(clamped, clamped);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public update(dt: number, elapsed: number): void {
    this.sunLight.intensity = this.baseSunIntensity + Math.sin(elapsed * 0.35) * 0.08;

    for (const sh of this.animatedShaders) {
      if (sh.uniforms.uTime) {
        sh.uniforms.uTime.value = elapsed;
      }
    }

    for (const f of this.flames) {
      const flick1 =
        0.86 + Math.sin(elapsed * 14.5 + f.phase) * 0.16 + Math.cos(elapsed * 23 + f.phase) * 0.08;
      const flick2 = 0.9 + Math.cos(elapsed * 19.2 + f.phase * 1.4) * 0.14;
      f.outer.scale.set(0.95 + flick2 * 0.1, flick1, 0.95 + flick2 * 0.1);
      f.outer.rotation.y = elapsed * 2.2 + f.phase;
      f.inner.scale.set(1, flick2 * 1.05, 1);
      const gs = 5.2 + flick1 * 0.9;
      f.glow.scale.set(gs, gs * 1.08, 1);
    }

    for (const b of this.banners) {
      b.mesh.rotation.x = b.baseRotX + Math.sin(elapsed * 2.3 + b.phase) * 0.12;
      b.mesh.rotation.z = b.baseRotZ + Math.cos(elapsed * 1.7 + b.phase) * 0.06;
    }

    for (const prop of this.floatingProps) {
      prop.obj.position.y = prop.baseY + Math.sin(elapsed * prop.bobSpeed + prop.phase) * prop.bobAmp;
      prop.obj.rotation.z += prop.rotSpeed * dt;
    }

    for (const cloud of this.clouds) {
      cloud.sprite.position.x += cloud.speed * dt;
      if (cloud.sprite.position.x > cloud.wrapLimit) {
        cloud.sprite.position.x = -cloud.wrapLimit;
      }
    }

    if (this.dustPoints) {
      this.dustPoints.rotation.y = elapsed * 0.015;
    }
  }

  public dispose(): void {
    this.clearWorld();
    this.scene.remove(this.group);
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.sunLight);
    this.scene.remove(this.rimLight);
    this.sunLight.shadow.map?.dispose();
  }
}
