import * as THREE from 'three';
import {
  createGoldenHourEnvMap,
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

const SUN_DIRECTION = new THREE.Vector3(0.72, 0.34, -0.60).normalize();
const BAYS = 32;
const R_PODIUM = 45.0; // Wide 20-unit open sunlit cloud chasm around the R=24.5 floating hex arena!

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
  private clouds: CloudLayerItem[] = [];
  private flames: BrazierFlame[] = [];
  private banners: BannerItem[] = [];
  private dustPoints: THREE.Points | null = null;
  private cloudSeaMat: THREE.ShaderMaterial | null = null;
  private sunLight: THREE.DirectionalLight;
  private envMap: THREE.Texture | null = null;
  private lowPower: boolean;

  constructor(scene: THREE.Scene, lowPower = false, renderer?: THREE.WebGLRenderer) {
    this.lowPower = lowPower;

    // Warm golden-apricot Mediterranean horizon haze
    scene.fog = new THREE.FogExp2(0xe2b788, 0.0021);
    scene.background = new THREE.Color(0xdca878);

    if (renderer) {
      this.envMap = createGoldenHourEnvMap(renderer);
      scene.environment = this.envMap;
      scene.environmentIntensity = 0.58;
    }

    this.createSkyDome();
    this.sunLight = this.createLighting(scene);
    this.createColosseum();
    this.createVolumetricSunbeams();
    this.createCloudSeaAndAbyss();
    this.createSunlitDustMotes();

    scene.add(this.group);
  }

  private createSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(280, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenithColor: { value: new THREE.Color(0x133b76) },
        midSkyColor: { value: new THREE.Color(0x5282b8) },
        horizonColor: { value: new THREE.Color(0xf6b570) },
        sunsetGlowColor: { value: new THREE.Color(0xff9248) },
        abyssMistColor: { value: new THREE.Color(0xc8a484) },
        abyssDeepColor: { value: new THREE.Color(0x475a78) },
        sunDir: { value: SUN_DIRECTION.clone() },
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

            // Lush golden-apricot Mediterranean sunset glow pouring through the Colosseum arches
            float horizonBand = exp(-h * 4.2);
            col = mix(col, sunsetGlowColor, horizonBand * (0.28 + 0.58 * pow(sunDot, 1.6)));

            // Backlit golden-rimmed high-altitude sunset clouds
            if (h > 0.02) {
              vec2 uv = dir.xz / (h + 0.18);
              float w1 = sin(uv.x * 1.9 + sin(uv.y * 1.3)) * cos(uv.y * 1.6 - uv.x * 0.65);
              float w2 = sin(uv.x * 4.2 - uv.y * 2.4 + 1.1) * 0.5;
              float c = (w1 + w2) * 0.5 + 0.5;
              float mask = smoothstep(0.50, 0.85, c) * smoothstep(0.02, 0.18, h) * smoothstep(0.84, 0.28, h);
              vec3 cloudSun = mix(vec3(0.95, 0.85, 0.76), vec3(1.0, 0.84, 0.56), 0.45 + 0.55 * pow(sunDot, 2.0));
              col = mix(col, cloudSun, mask * 0.62);
            }
          } else {
            float t1 = smoothstep(0.0, -0.18, h);
            float t2 = smoothstep(-0.14, -0.68, h);
            col = mix(horizonColor * 0.94, abyssMistColor, t1);
            col = mix(col, abyssDeepColor, t2);
          }

          // Radiant golden sun disc + warm Mie halo
          float sunDisc = smoothstep(0.9962, 0.9985, sunDot);
          float sunHalo = pow(sunDot, 18.0) * 0.68 + pow(sunDot, 4.5) * 0.28;
          col += vec3(1.0, 0.76, 0.42) * sunHalo;
          col = mix(col, vec3(1.85, 1.5, 1.05), sunDisc);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.group.add(new THREE.Mesh(skyGeo, skyMat));
  }

  private createLighting(scene: THREE.Scene): THREE.DirectionalLight {
    // Lower ambient hemisphere so sunlit golden half vs cool cobalt-shadow half pops dramatically!
    const hemi = new THREE.HemisphereLight(0x5288d4, 0x6b4528, 0.48);
    scene.add(hemi);

    // Bold low-angle golden-hour sunlight casting crisp arena shadows
    const dir = new THREE.DirectionalLight(0xffc272, 3.85);
    dir.position.copy(SUN_DIRECTION).multiplyScalar(74);
    dir.castShadow = true;
    const shadowRes = this.lowPower ? 512 : 1024;
    dir.shadow.mapSize.width = shadowRes;
    dir.shadow.mapSize.height = shadowRes;
    dir.shadow.camera.near = 20;
    dir.shadow.camera.far = 135;
    const d = 28;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    dir.shadow.normalBias = 0.03;
    scene.add(dir);

    // Subtle cool azure shadow-side bounce light
    const rim = new THREE.DirectionalLight(0x4c7ec4, 0.36);
    rim.position.set(-55, 22, 52);
    scene.add(rim);

    return dir;
  }

  private createColosseum(): void {
    const colosseum = new THREE.Group();
    // Lower the Colosseum slightly relative to y=0 so BOTH gameplay & lobby frame the open chasm + double arches!
    colosseum.position.y = -3.6;

    const travTex = getTravertineTexture();
    const seatingTex = getCaveaSeatingTexture();

    const podiumTex = travTex.clone();
    podiumTex.repeat.set(24, 1.4);
    podiumTex.needsUpdate = true;

    const travertineMain = new THREE.MeshStandardMaterial({
      color: 0xe6d3b3,
      map: travTex,
      roughness: 0.84,
      metalness: 0.04,
    });
    const travertineWarm = new THREE.MeshStandardMaterial({
      color: 0xd5bc94,
      map: travTex,
      roughness: 0.87,
      metalness: 0.04,
    });
    const travertineDark = new THREE.MeshStandardMaterial({
      color: 0x8a7760,
      map: travTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0xdac6a4,
      map: podiumTex,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const caveaMat = new THREE.MeshStandardMaterial({
      color: 0xe4d2b4,
      map: seatingTex,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const marbleCream = new THREE.MeshStandardMaterial({
      color: 0xe9dcc4,
      map: travTex,
      roughness: 0.64,
      metalness: 0.05,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8d6738,
      roughness: 0.28,
      metalness: 0.86,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xdca946,
      roughness: 0.26,
      metalness: 0.88,
      side: THREE.DoubleSide,
    });
    const darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x22262e,
      roughness: 0.44,
      metalness: 0.82,
    });
    const deepArchVoidMat = new THREE.MeshStandardMaterial({
      color: 0x15110f,
      roughness: 1.0,
      metalness: 0.0,
    });
    const crimsonVelvetMat = new THREE.MeshStandardMaterial({
      color: 0x911922,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const velariumSailMat = new THREE.MeshStandardMaterial({
      color: 0xecdec4,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    // 1. PODIUM RING WITH STEPPED CANTILEVERED CORBEL BELLY (smoothly tapers into billowing clouds — no flat cut-off!)
    const podiumProfile: THREE.Vector2[] = [
      new THREE.Vector2(R_PODIUM + 1.2, 2.35),
      new THREE.Vector2(R_PODIUM - 0.4, 2.35),
      new THREE.Vector2(R_PODIUM - 0.4, 1.85),
      new THREE.Vector2(R_PODIUM, 1.85),
      new THREE.Vector2(R_PODIUM, -3.2),
      // Classical stepped stone corbel underside tapering smoothly outward
      new THREE.Vector2(R_PODIUM + 1.3, -4.4),
      new THREE.Vector2(R_PODIUM + 3.2, -5.8),
      new THREE.Vector2(R_PODIUM + 5.8, -7.2),
      new THREE.Vector2(R_PODIUM + 9.2, -7.8),
      new THREE.Vector2(R_PODIUM + 13.0, -5.2),
      new THREE.Vector2(R_PODIUM + 13.8, 9.8),
    ];
    colosseum.add(new THREE.Mesh(new THREE.LatheGeometry(podiumProfile, 56), podiumMat));

    // 2. TRUE INWARD-FACING STEPPED 3D CAVEA SEATING BOWL (6 crisp sunlit tiers)
    const caveaProfile: THREE.Vector2[] = [];
    const tiers = 6;
    const rStart = R_PODIUM + 0.9;
    const yStart = 2.35;
    const stepR = 1.48;
    const stepY = 1.15;

    caveaProfile.push(new THREE.Vector2(rStart + tiers * stepR + 1.4, yStart + tiers * stepY));
    for (let i = tiers - 1; i >= 0; i--) {
      const r0 = rStart + i * stepR;
      const y0 = yStart + i * stepY;
      caveaProfile.push(new THREE.Vector2(r0 + stepR, y0 + stepY));
      caveaProfile.push(new THREE.Vector2(r0, y0 + stepY));
      caveaProfile.push(new THREE.Vector2(r0, y0));
    }
    colosseum.add(new THREE.Mesh(new THREE.LatheGeometry(caveaProfile, 56), caveaMat));

    // Molded stone podium cornice, crimson ceremonial frieze, and gilded trim band
    const podiumCornice = new THREE.Mesh(
      new THREE.TorusGeometry(R_PODIUM - 0.1, 0.34, 8, 56),
      marbleCream
    );
    podiumCornice.rotation.x = Math.PI / 2;
    podiumCornice.position.y = 2.15;
    colosseum.add(podiumCornice);

    const frieze = new THREE.Mesh(
      new THREE.CylinderGeometry(R_PODIUM - 0.05, R_PODIUM - 0.05, 0.48, 56, 1, true),
      crimsonVelvetMat
    );
    frieze.position.y = 1.38;
    colosseum.add(frieze);

    const goldBand = new THREE.Mesh(
      new THREE.TorusGeometry(R_PODIUM - 0.06, 0.08, 6, 56),
      goldMat
    );
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 1.1;
    colosseum.add(goldBand);

    // 3. SCULPTED FLUTED PIER CORBEL BRACKETS UNDER THE PODIUM (replaces abrupt hanging sticks!)
    const dummy = new THREE.Object3D();
    const pierCylGeo = new THREE.CylinderGeometry(0.92, 0.78, 5.4, 10);
    const corbelTaperGeo = new THREE.CylinderGeometry(1.15, 0.22, 4.4, 8);
    const pierCapGeo = new THREE.CylinderGeometry(1.22, 0.96, 0.55, 10);
    const pierInst = new THREE.InstancedMesh(pierCylGeo, travertineWarm, 16);
    const corbelInst = new THREE.InstancedMesh(corbelTaperGeo, travertineDark, 16);
    const pierCapInst = new THREE.InstancedMesh(pierCapGeo, marbleCream, 16);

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

      // Tapered classical stone corbel curving cleanly beneath each fluted pier
      dummy.position.set(Math.cos(a) * (rP + 0.8), -5.0, Math.sin(a) * (rP + 0.8));
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.rotateX(-0.34);
      dummy.updateMatrix();
      corbelInst.setMatrixAt(i, dummy.matrix);
    }
    colosseum.add(pierInst, pierCapInst, corbelInst);

    // 4. TRUE 3D VAULTED ARCHED GLADIATOR PORTALS ON PODIUM
    const portalFrameGeo = createRomanArchBayGeometry(4.3, 3.6, 1.0, 1.4, 1.55);
    const portalVoidGeo = createArchedDoorPlugGeometry(1.38, 1.54, 0.5);
    const portalFrameInst = new THREE.InstancedMesh(portalFrameGeo, travertineMain, 16);
    const portalVoidInst = new THREE.InstancedMesh(portalVoidGeo, deepArchVoidMat, 16);
    const gateBarGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.85, 5);
    const gateBarsInst = new THREE.InstancedMesh(gateBarGeo, darkIronMat, 16 * 5);

    let barIdx = 0;
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const rotY = -a + Math.PI / 2;
      const rFrame = R_PODIUM - 0.32;

      dummy.position.set(Math.cos(a) * rFrame, -2.5, Math.sin(a) * rFrame);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      portalFrameInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (rFrame + 0.32), -2.5, Math.sin(a) * (rFrame + 0.32));
      dummy.updateMatrix();
      portalVoidInst.setMatrixAt(i, dummy.matrix);

      const tx = -Math.sin(a);
      const tz = Math.cos(a);
      for (let b = -2; b <= 2; b++) {
        dummy.position.set(
          Math.cos(a) * (rFrame - 0.02) + tx * b * 0.46,
          -1.05,
          Math.sin(a) * (rFrame - 0.02) + tz * b * 0.46
        );
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        gateBarsInst.setMatrixAt(barIdx++, dummy.matrix);
      }
    }
    colosseum.add(portalFrameInst, portalVoidInst, gateBarsInst);

    // 5. RECESSED TRAVERTINE STAIR AISLES + ARCHED VOMITORIA PORTALS
    const stairSlope = Math.atan2(tiers * stepY, tiers * stepR);
    // Keep stair length strictly tucked inside the cavea tiers so nothing peeks behind podium torches
    const stairLen = Math.hypot(tiers * stepR, tiers * stepY) * 0.72;
    const stairInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.35, 0.36, stairLen),
      travertineWarm,
      16
    );
    const vomFrameGeo = createRomanArchBayGeometry(3.3, 2.7, 1.3, 1.02, 1.1);
    const vomVoidGeo = createArchedDoorPlugGeometry(1.0, 1.08, 0.6);
    const vomFrameInst = new THREE.InstancedMesh(vomFrameGeo, travertineMain, 16);
    const vomVoidInst = new THREE.InstancedMesh(vomVoidGeo, deepArchVoidMat, 16);

    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.25) / 16) * Math.PI * 2;
      const rotY = -a + Math.PI / 2;
      const rMid = rStart + (tiers * stepR) * 0.55;
      const yMid = yStart + (tiers * stepY) * 0.52 - 0.08;

      dummy.position.set(Math.cos(a) * rMid, yMid, Math.sin(a) * rMid);
      dummy.rotation.set(0, rotY, 0);
      dummy.rotateX(stairSlope);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stairInst.setMatrixAt(i, dummy.matrix);

      const va = ((i + 0.5) / 16) * Math.PI * 2;
      const vRotY = -va + Math.PI / 2;
      const rv = rStart + stepR * 3.1;
      const yv = yStart + stepY * 2.7;
      dummy.position.set(Math.cos(va) * rv, yv, Math.sin(va) * rv);
      dummy.rotation.set(0, vRotY, 0);
      dummy.updateMatrix();
      vomFrameInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(va) * (rv + 0.42), yv, Math.sin(va) * (rv + 0.42));
      dummy.updateMatrix();
      vomVoidInst.setMatrixAt(i, dummy.matrix);
    }
    colosseum.add(stairInst, vomFrameInst, vomVoidInst);

    // 6. TOWERING 2-STORY SUNLIT ROMAN ARCHED COLONNADE (perfectly positioned in BOTH Lobby & Gameplay horizons!)
    const R_ARCADE = rStart + tiers * stepR + 0.8; // ~54.7
    const yArcade1 = yStart + tiers * stepY; // ~9.25 -> world y = +5.65!
    const yArcade2 = yArcade1 + 7.9; // ~17.15 -> world y = +13.55!
    const bayChord = (2 * Math.PI * R_ARCADE) / BAYS + 0.42;

    const archBayGeo1 = createRomanArchBayGeometry(bayChord, 7.4, 2.8, bayChord * 0.32, 3.8);
    const archBayGeo2 = createRomanArchBayGeometry(bayChord, 7.0, 2.5, bayChord * 0.31, 3.5);

    const arcadeTier1 = new THREE.InstancedMesh(archBayGeo1, travertineMain, BAYS);
    const arcadeTier2 = new THREE.InstancedMesh(archBayGeo2, travertineWarm, BAYS);

    const colShaftInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.46, 0.54, 7.0, 10),
      marbleCream,
      BAYS * 2
    );
    const colCapInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.4, 0.54, 1.4),
      marbleCream,
      BAYS * 4
    );

    const atticBayIndices: number[] = [];
    for (let i = 0; i < BAYS; i++) {
      const a = (i / BAYS) * Math.PI * 2;
      const sunAlign = Math.cos(a) * SUN_DIRECTION.x + Math.sin(a) * SUN_DIRECTION.z;
      if (sunAlign < 0.48) {
        atticBayIndices.push(i);
      }
    }
    const atticInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(bayChord, 5.0, 2.1),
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
      const rCol = R_ARCADE - 1.45;

      dummy.position.set(Math.cos(ca) * rCol, yArcade1 + 3.6, Math.sin(ca) * rCol);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      colShaftInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(ca) * (rCol + 0.12), yArcade2 + 3.45, Math.sin(ca) * (rCol + 0.12));
      dummy.updateMatrix();
      colShaftInst.setMatrixAt(BAYS + i, dummy.matrix);

      for (const cy of [yArcade1 + 0.28, yArcade1 + 7.05, yArcade2 + 0.28, yArcade2 + 6.75]) {
        dummy.position.set(Math.cos(ca) * rCol, cy, Math.sin(ca) * rCol);
        dummy.rotation.set(0, -ca + Math.PI / 2, 0);
        dummy.updateMatrix();
        colCapInst.setMatrixAt(capIdx++, dummy.matrix);
      }
    }

    const yAttic = yArcade2 + 7.25;
    atticBayIndices.forEach((bayIndex, idx) => {
      const a = (bayIndex / BAYS) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (R_ARCADE + 0.25), yAttic + 2.5, Math.sin(a) * (R_ARCADE + 0.25));
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      atticInst.setMatrixAt(idx, dummy.matrix);
    });

    colosseum.add(arcadeTier1, arcadeTier2, colShaftInst, colCapInst, atticInst);

    // Molded horizontal stone entablature cornice rings crowning every story
    for (const [ry, rad, thick] of [
      [yArcade1, R_ARCADE - 0.35, 0.58],
      [yArcade2 - 0.25, R_ARCADE - 0.15, 0.62],
      [yAttic, R_ARCADE + 0.05, 0.66],
    ]) {
      const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(rad, thick, 8, 56), marbleCream);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = ry;
      colosseum.add(ringMesh);
    }

    // 7. SCULPTED TRAVERTINE IMPERIAL BOX (Pulvinar) — unobstructed hero focal point on North side (-Z)
    const imperialBox = new THREE.Group();
    const boxPlinth = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.4, 6.2), travertineMain);
    boxPlinth.position.set(0, 1.5, 0);
    imperialBox.add(boxPlinth);

    const boxLedge = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.55, 6.8), marbleCream);
    boxLedge.position.set(0, 3.85, 0);
    imperialBox.add(boxLedge);

    const boxDrapery = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.8, 0.22), crimsonVelvetMat);
    boxDrapery.position.set(0, 2.7, 3.15);
    imperialBox.add(boxDrapery);

    const boxGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.24, 0.28), goldMat);
    boxGoldTrim.position.set(0, 1.8, 3.18);
    imperialBox.add(boxGoldTrim);

    const boxShadowRoom = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5.4, 4.4), deepArchVoidMat);
    boxShadowRoom.position.set(0, 6.8, -0.4);
    imperialBox.add(boxShadowRoom);

    const boxColGeo = new THREE.CylinderGeometry(0.32, 0.38, 5.5, 10);
    const boxCapGeo = new THREE.BoxGeometry(0.95, 0.38, 0.95);
    for (const cx of [-4.8, -2.9, -1.0, 1.0, 2.9, 4.8]) {
      const col = new THREE.Mesh(boxColGeo, travertineMain);
      col.position.set(cx, 6.85, 2.45);
      imperialBox.add(col);
      const cap = new THREE.Mesh(boxCapGeo, goldMat);
      cap.position.set(cx, 9.55, 2.45);
      imperialBox.add(cap);
    }

    const boxArchitrave = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.72, 6.2), travertineWarm);
    boxArchitrave.position.set(0, 9.95, 0);
    imperialBox.add(boxArchitrave);

    const pedShape = new THREE.Shape();
    pedShape.moveTo(-6.5, 0);
    pedShape.lineTo(6.5, 0);
    pedShape.lineTo(0, 2.75);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 6.4, bevelEnabled: false });
    pedGeo.translate(0, 0, -3.2);
    const pediment = new THREE.Mesh(pedGeo, travertineMain);
    pediment.position.set(0, 10.3, 0);
    imperialBox.add(pediment);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldMat);
    finial.scale.set(0.85, 1.4, 0.85);
    finial.position.set(0, 13.55, 2.9);
    imperialBox.add(finial);

    imperialBox.position.set(0, 0, -(R_PODIUM + 2.2));
    colosseum.add(imperialBox);

    // 8. VELARIUM TIMBER MASTS, CANOPY SAILS & WAVING CRIMSON/GOLD ROMAN BANNERS
    const mastInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.22, 8.2, 6),
      bronzeMat,
      atticBayIndices.length
    );
    const sailGeo = new THREE.PlaneGeometry(bayChord * 0.92, 6.8);
    const sailInst = new THREE.InstancedMesh(sailGeo, velariumSailMat, atticBayIndices.length);

    const bannerShape = new THREE.Shape();
    bannerShape.moveTo(-0.98, 0);
    bannerShape.lineTo(0.98, 0);
    bannerShape.lineTo(0.84, -5.0);
    bannerShape.lineTo(0, -4.1);
    bannerShape.lineTo(-0.84, -5.0);
    bannerShape.closePath();
    const bannerGeo = new THREE.ShapeGeometry(bannerShape);

    atticBayIndices.forEach((bayIndex, idx) => {
      const a = (bayIndex / BAYS) * Math.PI * 2;
      const rotY = -a + Math.PI / 2;
      const rMast = R_ARCADE - 0.4;

      dummy.position.set(Math.cos(a) * rMast, yAttic + 6.5, Math.sin(a) * rMast);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mastInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * (rMast - 3.0), yAttic + 6.0, Math.sin(a) * (rMast - 3.0));
      dummy.rotation.set(0, rotY, 0);
      dummy.rotateX(Math.PI / 2 - 0.22);
      dummy.updateMatrix();
      sailInst.setMatrixAt(idx, dummy.matrix);

      if (idx % 2 === 0) {
        const bMat = idx % 4 === 0 ? crimsonVelvetMat : goldMat;
        const banner = new THREE.Mesh(bannerGeo, bMat);
        banner.position.set(Math.cos(a) * (R_ARCADE - 1.9), yArcade2 - 0.3, Math.sin(a) * (R_ARCADE - 1.9));
        banner.rotation.y = rotY;
        colosseum.add(banner);
        this.banners.push({
          mesh: banner,
          baseRotX: 0.06,
          baseRotZ: 0,
          phase: idx * 0.73,
        });
      }
    });
    colosseum.add(mastInst, sailInst);

    // 9. FLUTED TRAVERTINE TORCH COLUMNS & BRONZE CAULDRON BRAZIERS (flanking the Imperial Box cleanly!)
    const brazierIndices: number[] = [];
    for (let i = 0; i < 16; i++) {
      // Skip i=12 (dead center -Z directly in front of Imperial Box) so the royal pavilion shines unobstructed!
      if (i !== 12) brazierIndices.push(i);
    }

    const pedInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.68, 0.88, 2.2, 12),
      travertineMain,
      brazierIndices.length
    );
    const collarInst = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.92, 0.14, 6, 14),
      goldMat,
      brazierIndices.length
    );
    const bowlInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.36, 0.6, 1.02, 12),
      bronzeMat,
      brazierIndices.length
    );
    const emberInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.1, 0.98, 0.18, 10),
      new THREE.MeshBasicMaterial({ color: 0xff6a18 }),
      brazierIndices.length
    );

    const flameOuterGeo = new THREE.ConeGeometry(0.86, 2.85, 8);
    flameOuterGeo.translate(0, 1.42, 0);
    const flameInnerGeo = new THREE.ConeGeometry(0.44, 1.9, 7);
    flameInnerGeo.translate(0, 0.95, 0);

    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff6a14,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfff2ba,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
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
      colosseum.add(outer);

      const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
      inner.position.set(bx, 5.45, bz);
      colosseum.add(inner);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: fireGlowTex,
          color: 0xff9a38,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.set(bx, 6.5, bz);
      glow.scale.set(5.4, 5.8, 1);
      colosseum.add(glow);

      this.flames.push({ outer, inner, glow, phase: slot * 1.37 });
    });
    colosseum.add(pedInst, collarInst, bowlInst, emberInst);

    this.group.add(colosseum);
  }

  /**
   * Unmistakably visible diagonal Golden-Hour volumetric sunbeams streaming from the sunlit
   * upper Roman arches across the chasm and arena.
   */
  private createVolumetricSunbeams(): void {
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        beamColor: { value: new THREE.Color(0xffd282) },
      },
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
          float core = pow(s, 5.0) * 0.10;
          float vert = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          float alpha = (horiz * 0.15 + core) * vert;
          gl_FragColor = vec4(beamColor, alpha);
        }
      `,
    });

    // Diagonal volumetric golden sunbeams streaming through the sunlit upper arches across the arena bowl
    const beamGeo = new THREE.PlaneGeometry(14, 64);
    const shaftSpecs = [
      { x: 18, y: 11, z: -24, yaw: -0.28, tilt: 0.56 },
      { x: 6, y: 12, z: -28, yaw: -0.18, tilt: 0.58 },
      { x: -10, y: 11, z: -26, yaw: -0.08, tilt: 0.55 },
      { x: 26, y: 10, z: -8, yaw: -0.52, tilt: 0.58 },
      { x: 14, y: 10, z: 6, yaw: -0.45, tilt: 0.54 },
      { x: -20, y: 12, z: -18, yaw: 0.08, tilt: 0.56 },
    ];
    for (const sp of shaftSpecs) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sp.x, sp.y, sp.z);
      beam.rotation.set(0, sp.yaw, sp.tilt);
      this.group.add(beam);
    }
  }

  /**
   * Lush Golden-Hour sunlit cumulus cloud sea plane + billowing multi-layer cloud banks
   * cradling the underside of the floating Colosseum and filling the abyss below.
   */
  private createCloudSeaAndAbyss(): void {
    // 1. Continuous sunlit cumulus cloud deck stretching beneath the entire sky Colosseum
    const seaGeo = new THREE.CircleGeometry(240, 48);
    seaGeo.rotateX(-Math.PI / 2);
    this.cloudSeaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunCrest: { value: new THREE.Color(0xffe7c2) },
        uWarmMid: { value: new THREE.Color(0xdca987) },
        uCoolTrough: { value: new THREE.Color(0x6d86b0) },
        uDeepAbyss: { value: new THREE.Color(0x3a5278) },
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
        uniform vec3 uSunCrest;
        uniform vec3 uWarmMid;
        uniform vec3 uCoolTrough;
        uniform vec3 uDeepAbyss;
        varying vec2 vWorldXZ;

        float billow(vec2 q) {
          float a = sin(q.x * 1.45 + sin(q.y * 1.15)) * cos(q.y * 1.35 - q.x * 0.55);
          float b = sin(q.x * 3.1 - q.y * 2.4 + 1.7) * cos(q.y * 2.8 + q.x * 1.6);
          float c = sin(q.x * 6.2 + q.y * 5.1) * 0.45;
          return (a * 0.52 + b * 0.33 + c * 0.15) * 0.5 + 0.5;
        }

        void main() {
          vec2 p = vWorldXZ * 0.068 + vec2(uTime * 0.035, uTime * 0.015);
          float h = billow(p);
          // Directional finite-difference slope lighting so cumulus puffs catch golden sunset light on one side
          // and cast cool periwinkle shadows on the opposite flank!
          float hSun = billow(p + vec2(0.18, -0.15));
          float slopeLit = clamp((h - hSun) * 2.6 + 0.52, 0.0, 1.0);
          float puffTop = smoothstep(0.32, 0.78, h);

          vec3 col = mix(uDeepAbyss, uCoolTrough, smoothstep(0.15, 0.50, h));
          col = mix(col, uWarmMid, smoothstep(0.36, 0.72, h) * (0.45 + 0.55 * slopeLit));
          col = mix(col, uSunCrest, puffTop * smoothstep(0.38, 0.88, slopeLit));

          float dist = length(vWorldXZ);
          float edgeFade = smoothstep(235.0, 95.0, dist);
          float alpha = (0.72 + 0.26 * puffTop) * edgeFade;
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const seaMesh = new THREE.Mesh(seaGeo, this.cloudSeaMat);
    seaMesh.position.y = -17.5;
    this.group.add(seaMesh);

    // 2. Sculpted parallax cumulus puffs hugging the chasm rim (translucent so sculpted cloud sea shines through!)
    const cloudTex = getCloudSpriteTexture();
    const count = this.lowPower ? 14 : 20;
    const warmMat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: 0xffe4be,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const rimCloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: 0x9ab0cf,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    for (let i = 0; i < count; i++) {
      // Half the sprites hug the open chasm & Colosseum underside rim (R=26..52, y=-10..-15)
      // Half drift across the central abyss below the falling tiles (R=4..32, y=-16..-21)
      const isRimBank = i % 2 === 0;
      const sprite = new THREE.Sprite(isRimBank ? rimCloudMat : warmMat);
      const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.28;
      const dist = isRimBank ? 30 + (i % 4) * 7 : 6 + (i % 5) * 7;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = isRimBank ? -10.2 - (i % 3) * 1.8 : -16.5 - (i % 3) * 2.0;

      sprite.position.set(x, y, z);
      sprite.scale.set(32 + (i % 4) * 7, 13 + (i % 3) * 3.5, 1);
      this.group.add(sprite);

      this.clouds.push({
        sprite,
        speed: 0.35 + (i % 4) * 0.16,
        wrapLimit: 96,
      });
    }
  }

  private createSunlitDustMotes(): void {
    const count = this.lowPower ? 45 : 85;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 38;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 1.2 + Math.random() * 19;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe2a2,
      map: getSoftGlowTexture(),
      size: 0.44,
      transparent: true,
      opacity: 0.52,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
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
    this.sunLight.intensity = 3.85 + Math.sin(elapsed * 0.35) * 0.08;

    if (this.cloudSeaMat) {
      this.cloudSeaMat.uniforms.uTime.value = elapsed;
    }

    for (const f of this.flames) {
      const flick1 = 0.86 + Math.sin(elapsed * 14.5 + f.phase) * 0.16 + Math.cos(elapsed * 23 + f.phase) * 0.08;
      const flick2 = 0.9 + Math.cos(elapsed * 19.2 + f.phase * 1.4) * 0.14;
      f.outer.scale.set(0.95 + flick2 * 0.1, flick1, 0.95 + flick2 * 0.1);
      f.outer.rotation.y = elapsed * 2.2 + f.phase;
      f.inner.scale.set(1, flick2 * 1.05, 1);
      const gs = 5.0 + flick1 * 0.9;
      f.glow.scale.set(gs, gs * 1.08, 1);
    }

    for (const b of this.banners) {
      b.mesh.rotation.x = b.baseRotX + Math.sin(elapsed * 2.3 + b.phase) * 0.12;
      b.mesh.rotation.z = b.baseRotZ + Math.cos(elapsed * 1.7 + b.phase) * 0.06;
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
}
