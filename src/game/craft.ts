import * as THREE from 'three';
import type { CraftStyle } from '../types/game';
import { CRAFT_HOVER_HEIGHT, isRgbChroma, resolveNeonHex } from './constants';
import { getContactShadowTexture, getCraftHullTexture, getSoftGlowTexture } from './textures';

export function getDamageColor(damage: number): string {
  if (damage >= 120) return '#FF0055';
  if (damage >= 75) return '#FF6B00';
  if (damage >= 35) return '#FCEE0A';
  return '#00F0FF';
}

interface CommonCraftGeos {
  bumperRing: THREE.TorusGeometry;
  accentRail: THREE.TorusGeometry;
  rgbUnderglowRing: THREE.TorusGeometry;
  flameOuter: THREE.ConeGeometry;
  flameInner: THREE.ConeGeometry;
  shadowPlane: THREE.PlaneGeometry;
  glowPlane: THREE.PlaneGeometry;
  shieldDome: THREE.SphereGeometry;
  overdriveRingA: THREE.TorusGeometry;
  overdriveRingB: THREE.TorusGeometry;
  armorPlate: THREE.BoxGeometry;
  anchorRing: THREE.TorusGeometry;
  // Shared sculpted shapes
  chariotHull: THREE.ExtrudeGeometry;
  chariotArmor: THREE.ExtrudeGeometry;
  sponson: THREE.ExtrudeGeometry;
  winglet: THREE.ExtrudeGeometry;
  racerHull: THREE.ExtrudeGeometry;
  racerDeltaWing: THREE.ExtrudeGeometry;
  cyberFork: THREE.ExtrudeGeometry;
  cyberTailFin: THREE.ExtrudeGeometry;
  tankHull: THREE.CylinderGeometry;
  plowBlade: THREE.BoxGeometry;
  forgeRigHull: THREE.BoxGeometry;
  exhaustStack: THREE.CylinderGeometry;
  enginePod: THREE.CylinderGeometry;
  nozzleRing: THREE.TorusGeometry;
  canopySphere: THREE.SphereGeometry;
}

let commonGeos: CommonCraftGeos | null = null;

function getCommonGeos(): CommonCraftGeos {
  if (commonGeos) return commonGeos;

  // Chariot sculpted hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.38);
  hullShape.quadraticCurveTo(0.54, 0.72, 0.72, -0.15);
  hullShape.lineTo(0.62, -0.98);
  hullShape.lineTo(0.32, -1.16);
  hullShape.lineTo(-0.32, -1.16);
  hullShape.lineTo(-0.62, -0.98);
  hullShape.lineTo(-0.72, -0.15);
  hullShape.quadraticCurveTo(-0.54, 0.72, 0, 1.38);
  const chariotHull = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 1,
    curveSegments: 8,
  });
  chariotHull.rotateX(-Math.PI / 2);

  const armorShape = new THREE.Shape();
  armorShape.moveTo(0, 1.18);
  armorShape.quadraticCurveTo(0.42, 0.62, 0.56, -0.12);
  armorShape.lineTo(0.48, -0.82);
  armorShape.lineTo(-0.48, -0.82);
  armorShape.lineTo(-0.56, -0.12);
  armorShape.quadraticCurveTo(-0.42, 0.62, 0, 1.18);
  const chariotArmor = new THREE.ExtrudeGeometry(armorShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 1,
    curveSegments: 8,
  });
  chariotArmor.rotateX(-Math.PI / 2);

  const sponsonShape = new THREE.Shape();
  sponsonShape.moveTo(0, 0.78);
  sponsonShape.lineTo(0.28, 0.35);
  sponsonShape.lineTo(0.32, -0.78);
  sponsonShape.lineTo(-0.1, -0.9);
  sponsonShape.lineTo(-0.18, 0.5);
  sponsonShape.closePath();
  const sponson = new THREE.ExtrudeGeometry(sponsonShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  sponson.rotateX(-Math.PI / 2);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.55, -0.22);
  wingShape.lineTo(0.45, -0.45);
  wingShape.lineTo(0, -0.32);
  wingShape.closePath();
  const winglet = new THREE.ExtrudeGeometry(wingShape, { depth: 0.05, bevelEnabled: false });
  winglet.rotateX(-Math.PI / 2);

  // Sunset Hover-Racer elongated needle dart hull & swept delta wings
  const racerShape = new THREE.Shape();
  racerShape.moveTo(0, 1.62);
  racerShape.lineTo(0.38, 0.45);
  racerShape.lineTo(0.54, -0.82);
  racerShape.lineTo(0.25, -1.2);
  racerShape.lineTo(-0.25, -1.2);
  racerShape.lineTo(-0.54, -0.82);
  racerShape.lineTo(-0.38, 0.45);
  racerShape.closePath();
  const racerHull = new THREE.ExtrudeGeometry(racerShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 1,
  });
  racerHull.rotateX(-Math.PI / 2);

  const deltaShape = new THREE.Shape();
  deltaShape.moveTo(0.25, 0.35);
  deltaShape.lineTo(1.22, -0.78);
  deltaShape.lineTo(1.08, -1.04);
  deltaShape.lineTo(0.22, -0.82);
  deltaShape.closePath();
  const racerDeltaWing = new THREE.ExtrudeGeometry(deltaShape, { depth: 0.07, bevelEnabled: false });
  racerDeltaWing.rotateX(-Math.PI / 2);

  // Cyber Speeder twin extended front blades + vertical neon tail-fin
  const forkShape = new THREE.Shape();
  forkShape.moveTo(0.22, 1.56);
  forkShape.lineTo(0.54, 1.12);
  forkShape.lineTo(0.64, -1.06);
  forkShape.lineTo(0.24, -1.16);
  forkShape.lineTo(0.16, 0.55);
  forkShape.closePath();
  const cyberFork = new THREE.ExtrudeGeometry(forkShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  cyberFork.rotateX(-Math.PI / 2);

  const tailFinShape = new THREE.Shape();
  tailFinShape.moveTo(0, 0);
  tailFinShape.lineTo(0.92, 0);
  tailFinShape.lineTo(1.12, 0.56);
  tailFinShape.lineTo(0.66, 0.56);
  tailFinShape.closePath();
  const cyberTailFin = new THREE.ExtrudeGeometry(tailFinShape, { depth: 0.05, bevelEnabled: false });
  cyberTailFin.translate(0, 0, -0.025);
  cyberTailFin.rotateY(-Math.PI / 2);

  const flameOuter = new THREE.ConeGeometry(0.19, 1.05, 9);
  flameOuter.translate(0, -0.525, 0);
  const flameInner = new THREE.ConeGeometry(0.1, 0.72, 8);
  flameInner.translate(0, -0.36, 0);

  const shadowPlane = new THREE.PlaneGeometry(3.2, 3.6);
  shadowPlane.rotateX(-Math.PI / 2);
  const glowPlane = new THREE.PlaneGeometry(2.9, 3.15);
  glowPlane.rotateX(-Math.PI / 2);

  commonGeos = {
    bumperRing: new THREE.TorusGeometry(1.06, 0.115, 10, 24),
    accentRail: new THREE.TorusGeometry(1.08, 0.045, 6, 24),
    rgbUnderglowRing: new THREE.TorusGeometry(1.02, 0.052, 6, 28),
    flameOuter,
    flameInner,
    shadowPlane,
    glowPlane,
    shieldDome: new THREE.SphereGeometry(1.68, 22, 14),
    overdriveRingA: new THREE.TorusGeometry(1.52, 0.065, 6, 24),
    overdriveRingB: new THREE.TorusGeometry(1.36, 0.04, 6, 20),
    armorPlate: new THREE.BoxGeometry(0.62, 0.34, 0.12),
    anchorRing: new THREE.TorusGeometry(1.72, 0.055, 6, 28),
    chariotHull,
    chariotArmor,
    sponson,
    winglet,
    racerHull,
    racerDeltaWing,
    cyberFork,
    cyberTailFin,
    tankHull: new THREE.CylinderGeometry(1.02, 1.16, 0.44, 6),
    plowBlade: new THREE.BoxGeometry(0.95, 0.34, 0.16),
    forgeRigHull: new THREE.BoxGeometry(1.38, 0.42, 2.05),
    exhaustStack: new THREE.CylinderGeometry(0.11, 0.14, 0.65, 8),
    enginePod: new THREE.CylinderGeometry(0.18, 0.23, 0.66, 10),
    nozzleRing: new THREE.TorusGeometry(0.19, 0.035, 6, 12),
    canopySphere: new THREE.SphereGeometry(0.46, 14, 10),
  };
  return commonGeos;
}

export class HoverCraftRig {
  public readonly root = new THREE.Group();
  public readonly body = new THREE.Group();

  private liveryMat: THREE.MeshStandardMaterial;
  private accentEmissiveMat: THREE.MeshStandardMaterial;
  private goldOrAccentMat: THREE.MeshStandardMaterial;
  private goldOrAccentBaseEmissive: number;
  private canopyMat: THREE.MeshStandardMaterial;
  private canopyBaseEmissive: number;
  private crownMat: THREE.MeshStandardMaterial;
  private rgbUnderglowMat: THREE.MeshStandardMaterial;
  private rgbScratch = new THREE.Color();
  private thrusterOuterMat: THREE.ShaderMaterial;
  private thrusterInnerMat: THREE.ShaderMaterial;
  private thrusterFlamesOuter: THREE.Mesh[] = [];
  private thrusterFlamesInner: THREE.Mesh[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedLocalGeos: THREE.BufferGeometry[] = [];

  private shieldMesh: THREE.Mesh;
  private shieldMat: THREE.ShaderMaterial;
  private superAuraGroup: THREE.Group;
  private superAuraRingA: THREE.Mesh;
  private superAuraRingB: THREE.Mesh;
  private armorAuraGroup: THREE.Group;
  private anchorAuraMesh: THREE.Mesh;

  private contactShadow: THREE.Mesh;
  private contactShadowMat: THREE.MeshBasicMaterial;
  private repulsorGlow: THREE.Mesh;
  private repulsorGlowMat: THREE.MeshBasicMaterial;
  private rgbUnderglowRing: THREE.Mesh;
  private crownGroup: THREE.Group;

  private nametagSprite: THREE.Sprite;
  private nametagCanvas: HTMLCanvasElement;
  private nametagCtx: CanvasRenderingContext2D;
  private nametagTex: THREE.CanvasTexture;
  private bobSeed: number;

  public colorHex: string;
  public nickname: string;
  public readonly craftStyle: CraftStyle;
  private isHost: boolean;
  private showDamage: boolean;
  private lastDrawnDamage = -1;
  private emissiveMultiplier = 1.0;
  private underGlowEnabled = true;

  constructor(
    nickname: string,
    colorHex: string,
    isHost = false,
    showDamage = false,
    craftStyle: CraftStyle = 'sky_chariot'
  ) {
    this.nickname = nickname;
    this.colorHex = colorHex;
    this.isHost = isHost;
    this.showDamage = showDamage;
    this.craftStyle = craftStyle;
    this.bobSeed = Math.random() * Math.PI * 2;

    const geos = getCommonGeos();
    const initialHex = resolveNeonHex(colorHex, 0, this.bobSeed * 0.16);
    const teamColor = new THREE.Color(initialHex);

    this.liveryMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: teamColor,
        map: getCraftHullTexture(craftStyle),
        emissive: teamColor,
        emissiveIntensity: 0.24,
        roughness: craftStyle === 'ice_breaker' ? 0.28 : craftStyle === 'magma_drifter' ? 0.34 : 0.2,
        metalness: craftStyle === 'magma_drifter' ? 0.8 : 0.72,
      })
    );

    this.accentEmissiveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: teamColor,
        emissive: teamColor,
        emissiveIntensity: craftStyle === 'cyber_speeder' ? 2.45 : 1.95,
        roughness: 0.16,
        metalness: 0.4,
      })
    );

    this.rgbUnderglowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 2.35,
        roughness: 0.15,
        metalness: 0.3,
      })
    );

    const chassisMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color:
          craftStyle === 'cyber_speeder'
            ? 0x080912
            : craftStyle === 'ice_breaker'
              ? 0x182a3e
              : craftStyle === 'magma_drifter'
                ? 0x110c0e
                : 0x0d0e1a,
        roughness: 0.34,
        metalness: 0.84,
      })
    );

    const trimMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color:
          craftStyle === 'magma_drifter'
            ? 0x3b302e
            : craftStyle === 'ice_breaker'
              ? 0x3e6a8c
              : 0x2a3144,
        roughness: 0.24,
        metalness: 0.9,
      })
    );

    this.goldOrAccentBaseEmissive = craftStyle === 'cyber_speeder' ? 2.0 : 1.45;
    this.goldOrAccentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color:
          craftStyle === 'cyber_speeder'
            ? 0xff0055
            : craftStyle === 'ice_breaker'
              ? 0x00ffcc
              : craftStyle === 'magma_drifter'
                ? 0xff6b00
                : 0xfcee0a,
        emissive:
          craftStyle === 'cyber_speeder'
            ? 0xff0055
            : craftStyle === 'ice_breaker'
              ? 0x00ffcc
              : craftStyle === 'magma_drifter'
                ? 0xff5500
                : 0xfcee0a,
        emissiveIntensity: this.goldOrAccentBaseEmissive,
        roughness: 0.2,
        metalness: 0.78,
      })
    );
    const goldOrAccentMat = this.goldOrAccentMat;

    this.canopyBaseEmissive = craftStyle === 'cyber_speeder' ? 0.55 : 0.28;
    this.canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x050812,
        emissive: teamColor,
        emissiveIntensity: this.canopyBaseEmissive,
        roughness: 0.06,
        metalness: 0.92,
      })
    );
    const canopyMat = this.canopyMat;

    // Feathered plasma jet shaders shared across this craft's thrusters
    const makePlasmaMat = (col: THREE.Color, coreWeight: number) =>
      this.trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: {
            uColor: { value: col.clone() },
            uTime: { value: 0 },
            uCore: { value: coreWeight },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mvPos.xyz);
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uTime;
            uniform float uCore;
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float tipFade = smoothstep(0.0, 0.78, vUv.y);
              float nozzleHot = smoothstep(0.45, 1.0, vUv.y);
              float rim = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
              float pulse = 0.85 + 0.15 * sin(vUv.y * 18.0 - uTime * 34.0);
              vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), nozzleHot * (0.45 + 0.45 * uCore));
              float alpha = tipFade * rim * pulse * (0.72 + 0.32 * uCore);
              gl_FragColor = vec4(col, alpha);
            }
          `,
        })
      );

    this.thrusterOuterMat = makePlasmaMat(teamColor, 0.22);
    this.thrusterInnerMat = makePlasmaMat(new THREE.Color(0xf4fcff), 1.0);

    // Build map-specific 3D vehicle chassis!
    if (craftStyle === 'hover_racer') {
      this.buildHoverRacer(geos, chassisMat, trimMetalMat, goldOrAccentMat, canopyMat);
    } else if (craftStyle === 'cyber_speeder') {
      this.buildCyberSpeeder(geos, chassisMat, trimMetalMat, goldOrAccentMat, canopyMat);
    } else if (craftStyle === 'ice_breaker') {
      this.buildIceBreaker(geos, chassisMat, trimMetalMat, goldOrAccentMat, canopyMat);
    } else if (craftStyle === 'magma_drifter') {
      this.buildMagmaDrifter(geos, chassisMat, trimMetalMat, goldOrAccentMat, canopyMat);
    } else {
      this.buildSkyChariot(geos, chassisMat, trimMetalMat, goldOrAccentMat, canopyMat);
    }

    // Animated pulsing RGB neon underglow strip mounted beneath EVERY craft chassis!
    this.rgbUnderglowRing = new THREE.Mesh(geos.rgbUnderglowRing, this.rgbUnderglowMat);
    this.rgbUnderglowRing.rotation.x = Math.PI / 2;
    this.rgbUnderglowRing.scale.set(0.95, 1.12, 0.85);
    this.rgbUnderglowRing.position.y = -0.14;
    this.body.add(this.rgbUnderglowRing);

    // Grounded soft AO contact shadow + vivid RGB repulsor underglow light pool
    this.contactShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    this.contactShadow = new THREE.Mesh(geos.shadowPlane, this.contactShadowMat);
    this.contactShadow.position.y = -(CRAFT_HOVER_HEIGHT - 0.04);
    this.root.add(this.contactShadow);

    this.repulsorGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: getSoftGlowTexture(),
        color: teamColor,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.repulsorGlow = new THREE.Mesh(geos.glowPlane, this.repulsorGlowMat);
    this.repulsorGlow.scale.setScalar(1.22);
    this.repulsorGlow.position.y = -(CRAFT_HOVER_HEIGHT - 0.055);
    this.root.add(this.repulsorGlow);

    // --- Power-Up Visual Auras ---
    // 1. Aegis Shield Fresnel Energy Dome
    this.shieldMat = this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: {
          uTime: { value: 0 },
          uRimColor: { value: new THREE.Color(0x38f2b8) },
          uGoldAccent: { value: new THREE.Color(0xffd97a) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = position;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uRimColor;
          uniform vec3 uGoldAccent;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndotv, 2.5);
            float bands = 0.5 + 0.5 * sin(vLocalPos.y * 12.0 - uTime * 4.5);
            float ribs = 0.5 + 0.5 * sin(atan(vLocalPos.z, vLocalPos.x) * 12.0 + uTime * 1.8);
            float shimmer = (bands * 0.55 + ribs * 0.45) * fresnel;
            vec3 col = mix(uRimColor, uGoldAccent, pow(fresnel, 1.8) * 0.48 + shimmer * 0.25);
            float alpha = 0.05 + fresnel * 0.68 + shimmer * 0.22;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
          }
        `,
      })
    );
    this.shieldMesh = new THREE.Mesh(geos.shieldDome, this.shieldMat);
    this.shieldMesh.visible = false;
    this.body.add(this.shieldMesh);

    // 2. Turbo Overdrive Counter-Rotating Rings
    this.superAuraGroup = new THREE.Group();
    this.superAuraRingA = new THREE.Mesh(
      geos.overdriveRingA,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffc838,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    this.superAuraRingA.rotation.x = Math.PI / 2;
    this.superAuraRingB = new THREE.Mesh(
      geos.overdriveRingB,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfff0b0,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    this.superAuraRingB.rotation.x = Math.PI / 2 + 0.22;
    this.superAuraGroup.add(this.superAuraRingA, this.superAuraRingB);
    this.superAuraGroup.visible = false;
    this.body.add(this.superAuraGroup);

    // 3. Titan Heavy Armor Orbiting Shield Plates
    this.armorAuraGroup = new THREE.Group();
    const plateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd0d8e4,
        emissive: 0x64748b,
        emissiveIntensity: 0.45,
        roughness: 0.24,
        metalness: 0.92,
      })
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const plate = new THREE.Mesh(geos.armorPlate, plateMat);
      plate.position.set(Math.sin(a) * 1.48, 0.14, Math.cos(a) * 1.48);
      plate.rotation.y = a;
      this.armorAuraGroup.add(plate);
    }
    this.armorAuraGroup.visible = false;
    this.body.add(this.armorAuraGroup);

    // 4. Magnet Anchor Gravitational Vortex Ring
    this.anchorAuraMesh = new THREE.Mesh(
      geos.anchorRing,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xc06cff,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    this.anchorAuraMesh.rotation.x = Math.PI / 2;
    this.anchorAuraMesh.position.y = -0.05;
    this.anchorAuraMesh.visible = false;
    this.body.add(this.anchorAuraMesh);

    // 5. SKYKING Leader Golden Cyber Crown Halo
    this.crownGroup = new THREE.Group();
    this.crownMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcee0a,
        emissive: 0xfcee0a,
        emissiveIntensity: 2.3,
        roughness: 0.16,
        metalness: 0.85,
      })
    );
    const crownBandGeo = new THREE.TorusGeometry(0.56, 0.055, 6, 6);
    crownBandGeo.rotateX(Math.PI / 2);
    const crownSpikeGeo = new THREE.ConeGeometry(0.11, 0.34, 4);
    this.ownedLocalGeos.push(crownBandGeo, crownSpikeGeo);

    const crownBand = new THREE.Mesh(crownBandGeo, this.crownMat);
    this.crownGroup.add(crownBand);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(crownSpikeGeo, this.crownMat);
      spike.position.set(Math.cos(a) * 0.52, 0.2, Math.sin(a) * 0.52);
      this.crownGroup.add(spike);
    }
    this.crownGroup.position.set(0, 1.56, 0);
    this.crownGroup.visible = false;
    this.root.add(this.crownGroup);

    this.root.add(this.body);

    // Floating nametag sprite
    this.nametagCanvas = document.createElement('canvas');
    this.nametagCanvas.width = 512;
    this.nametagCanvas.height = 128;
    this.nametagCtx = this.nametagCanvas.getContext('2d')!;
    this.nametagTex = new THREE.CanvasTexture(this.nametagCanvas);

    const spriteMat = this.trackMat(
      new THREE.SpriteMaterial({
        map: this.nametagTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.nametagSprite = new THREE.Sprite(spriteMat);
    this.nametagSprite.scale.set(3.2, 0.8, 1);
    this.nametagSprite.position.set(0, 2.34, 0);
    this.root.add(this.nametagSprite);

    this.redrawNametag(0);
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private addEnginePod(
    geos: CommonCraftGeos,
    x: number,
    y: number,
    z: number,
    podMat: THREE.Material,
    nozzleMat: THREE.Material,
    scale = 1.0
  ): void {
    const pod = new THREE.Mesh(geos.enginePod, podMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(x, y, z);
    pod.scale.setScalar(scale);
    pod.castShadow = true;
    this.body.add(pod);

    const nozzle = new THREE.Mesh(geos.nozzleRing, nozzleMat);
    nozzle.position.set(x, y, z + 0.32 * scale);
    nozzle.scale.setScalar(scale);
    this.body.add(nozzle);

    const outer = new THREE.Mesh(geos.flameOuter, this.thrusterOuterMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(x, y, z + 0.32 * scale);
    this.body.add(outer);
    this.thrusterFlamesOuter.push(outer);

    const inner = new THREE.Mesh(geos.flameInner, this.thrusterInnerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(x, y, z + 0.33 * scale);
    this.body.add(inner);
    this.thrusterFlamesInner.push(inner);
  }

  // --- ARCHETYPE 1: SKY CHARIOT (Sky Colosseum) ---
  private buildSkyChariot(
    geos: CommonCraftGeos,
    chassisMat: THREE.Material,
    titaniumMat: THREE.Material,
    bronzeMat: THREE.Material,
    canopyMat: THREE.Material
  ): void {
    const bumper = new THREE.Mesh(geos.bumperRing, chassisMat);
    bumper.rotation.x = Math.PI / 2;
    bumper.scale.set(0.96, 1.12, 0.88);
    bumper.castShadow = true;
    this.body.add(bumper);

    const rail = new THREE.Mesh(geos.accentRail, this.accentEmissiveMat);
    rail.rotation.x = Math.PI / 2;
    rail.scale.set(0.97, 1.13, 0.88);
    rail.position.y = 0.03;
    this.body.add(rail);

    const fuselage = new THREE.Mesh(geos.chariotHull, chassisMat);
    fuselage.position.y = -0.06;
    fuselage.castShadow = true;
    this.body.add(fuselage);

    const armor = new THREE.Mesh(geos.chariotArmor, this.liveryMat);
    armor.position.y = 0.14;
    armor.castShadow = true;
    this.body.add(armor);

    const lSponson = new THREE.Mesh(geos.sponson, this.liveryMat);
    lSponson.position.set(-0.62, 0.02, 0.05);
    lSponson.scale.set(-1, 1, 1);
    const rSponson = new THREE.Mesh(geos.sponson, this.liveryMat);
    rSponson.position.set(0.62, 0.02, 0.05);
    this.body.add(lSponson, rSponson);

    const canopy = new THREE.Mesh(geos.canopySphere, canopyMat);
    canopy.scale.set(0.84, 0.62, 1.52);
    canopy.position.set(0, 0.36, -0.06);
    this.body.add(canopy);

    const lWing = new THREE.Mesh(geos.winglet, this.liveryMat);
    lWing.position.set(-0.56, 0.25, 0.62);
    lWing.scale.set(-1, 1, 1);
    lWing.rotation.z = -0.28;
    const rWing = new THREE.Mesh(geos.winglet, this.liveryMat);
    rWing.position.set(0.56, 0.25, 0.62);
    rWing.rotation.z = 0.28;
    this.body.add(lWing, rWing);

    this.addEnginePod(geos, -0.36, 0.18, 0.92, titaniumMat, bronzeMat, 1.0);
    this.addEnginePod(geos, 0.36, 0.18, 0.92, titaniumMat, bronzeMat, 1.0);
  }

  // --- ARCHETYPE 2: FUTURISTIC HOVER-RACER (Sunset Skycore) ---
  private buildHoverRacer(
    geos: CommonCraftGeos,
    chassisMat: THREE.Material,
    titaniumMat: THREE.Material,
    goldMat: THREE.Material,
    canopyMat: THREE.Material
  ): void {
    // Sleek elongated needle-dart fuselage + wide swept delta wings + forward canards
    const rail = new THREE.Mesh(geos.accentRail, this.accentEmissiveMat);
    rail.rotation.x = Math.PI / 2;
    rail.scale.set(0.92, 1.18, 0.8);
    rail.position.y = -0.04;
    this.body.add(rail);

    const fuselage = new THREE.Mesh(geos.racerHull, this.liveryMat);
    fuselage.position.y = 0.02;
    fuselage.castShadow = true;
    this.body.add(fuselage);

    const rWing = new THREE.Mesh(geos.racerDeltaWing, this.liveryMat);
    rWing.position.set(0, 0.1, 0.05);
    rWing.castShadow = true;
    const lWing = new THREE.Mesh(geos.racerDeltaWing, this.liveryMat);
    lWing.position.set(0, 0.1, 0.05);
    lWing.scale.x = -1;
    lWing.castShadow = true;
    this.body.add(rWing, lWing);

    // Forward aerodynamic canard winglets + upturned wingtips
    const canardGeo = new THREE.BoxGeometry(0.45, 0.05, 0.24);
    this.ownedLocalGeos.push(canardGeo);
    for (const side of [-1, 1]) {
      const canard = new THREE.Mesh(canardGeo, goldMat);
      canard.position.set(side * 0.44, 0.16, -0.82);
      canard.rotation.y = side * -0.32;
      this.body.add(canard);

      const tip = new THREE.Mesh(geos.cyberTailFin, this.accentEmissiveMat);
      tip.position.set(side * 1.14, 0.1, 0.46);
      tip.scale.set(0.6, 0.65, 0.7);
      tip.rotation.z = side * -0.25;
      this.body.add(tip);
    }

    // Teardrop racing cockpit canopy
    const canopy = new THREE.Mesh(geos.canopySphere, canopyMat);
    canopy.scale.set(0.66, 0.52, 1.72);
    canopy.position.set(0, 0.36, -0.14);
    this.body.add(canopy);

    // Sleek under-chassis plate
    const belly = new THREE.Mesh(geos.chariotHull, chassisMat);
    belly.scale.set(0.75, 0.6, 0.85);
    belly.position.y = -0.09;
    this.body.add(belly);

    this.addEnginePod(geos, -0.34, 0.16, 0.96, titaniumMat, goldMat, 1.05);
    this.addEnginePod(geos, 0.34, 0.16, 0.96, titaniumMat, goldMat, 1.05);
  }

  // --- ARCHETYPE 3: CYBERPUNK SPEEDER BIKE / LIGHT-CRAFT (Cyber Neon Grid) ---
  private buildCyberSpeeder(
    geos: CommonCraftGeos,
    chassisMat: THREE.Material,
    titaniumMat: THREE.Material,
    neonAltMat: THREE.Material,
    canopyMat: THREE.Material
  ): void {
    // Twin protruding front razor-fork blades with glowing neon energy bridge
    const rFork = new THREE.Mesh(geos.cyberFork, this.liveryMat);
    rFork.position.y = 0.0;
    rFork.castShadow = true;
    const lFork = new THREE.Mesh(geos.cyberFork, this.liveryMat);
    lFork.position.y = 0.0;
    lFork.scale.x = -1;
    lFork.castShadow = true;
    this.body.add(rFork, lFork);

    // Central dark stealth core + glowing neon light bridge between front forks
    const coreGeo = new THREE.BoxGeometry(0.46, 0.28, 1.85);
    const barGeo = new THREE.BoxGeometry(0.42, 0.09, 0.14);
    const sideStripGeo = new THREE.BoxGeometry(0.06, 0.08, 2.35);
    this.ownedLocalGeos.push(coreGeo, barGeo, sideStripGeo);

    const core = new THREE.Mesh(coreGeo, chassisMat);
    core.position.set(0, 0.16, 0.16);
    core.castShadow = true;
    this.body.add(core);

    for (const bz of [-1.18, -0.78]) {
      const bridge = new THREE.Mesh(barGeo, this.accentEmissiveMat);
      bridge.position.set(0, 0.14, bz);
      this.body.add(bridge);
    }

    // Glowing neon wireframe edge rails + twin tall vertical cyber tail-blades!
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(sideStripGeo, side < 0 ? this.accentEmissiveMat : neonAltMat);
      strip.position.set(side * 0.68, 0.16, -0.05);
      this.body.add(strip);

      const tailBlade = new THREE.Mesh(geos.cyberTailFin, this.accentEmissiveMat);
      tailBlade.position.set(side * 0.56, 0.22, 0.3);
      tailBlade.rotation.z = side * -0.18;
      this.body.add(tailBlade);
    }

    // Angular faceted cyber-visor canopy
    const visorGeo = new THREE.OctahedronGeometry(0.44, 0);
    this.ownedLocalGeos.push(visorGeo);
    const visor = new THREE.Mesh(visorGeo, canopyMat);
    visor.scale.set(0.8, 0.62, 1.85);
    visor.position.set(0, 0.4, 0.05);
    this.body.add(visor);

    this.addEnginePod(geos, -0.28, 0.2, 1.05, chassisMat, this.accentEmissiveMat, 0.95);
    this.addEnginePod(geos, 0.28, 0.2, 1.05, chassisMat, this.accentEmissiveMat, 0.95);
    // Unused param guard
    void titaniumMat;
  }

  // --- ARCHETYPE 4: ARMORED SNOW-HOVERTANK / ICE-BREAKER (Glacier Peaks) ---
  private buildIceBreaker(
    geos: CommonCraftGeos,
    chassisMat: THREE.Material,
    steelMat: THREE.Material,
    frostGlowMat: THREE.Material,
    canopyMat: THREE.Material
  ): void {
    // Wide heavy armored hexagonal hovertank chassis + frost bumper skirt
    const hull = new THREE.Mesh(geos.tankHull, this.liveryMat);
    hull.scale.set(1.06, 1.0, 1.15);
    hull.position.y = 0.08;
    hull.castShadow = true;
    this.body.add(hull);

    const skirt = new THREE.Mesh(geos.bumperRing, chassisMat);
    skirt.rotation.x = Math.PI / 2;
    skirt.scale.set(1.04, 1.16, 1.15);
    skirt.position.y = -0.06;
    this.body.add(skirt);

    // Twin angled heavy steel ice-plow bullbars up front!
    for (const side of [-1, 1]) {
      const plow = new THREE.Mesh(geos.plowBlade, steelMat);
      plow.position.set(side * 0.48, 0.08, -1.16);
      plow.rotation.y = side * -0.42;
      plow.castShadow = true;
      this.body.add(plow);
    }

    // Elevated armored turret cabin + glowing arctic visor slit
    const turretGeo = new THREE.BoxGeometry(0.95, 0.42, 1.12);
    const visorGeo = new THREE.BoxGeometry(0.76, 0.14, 0.18);
    this.ownedLocalGeos.push(turretGeo, visorGeo);

    const turret = new THREE.Mesh(turretGeo, chassisMat);
    turret.position.set(0, 0.46, -0.02);
    turret.castShadow = true;
    this.body.add(turret);

    const visor = new THREE.Mesh(visorGeo, canopyMat);
    visor.position.set(0, 0.48, -0.54);
    this.body.add(visor);

    const lightBar = new THREE.Mesh(visorGeo, frostGlowMat);
    lightBar.scale.set(0.85, 0.45, 0.6);
    lightBar.position.set(0, 0.7, -0.35);
    this.body.add(lightBar);

    // Quad heavy-duty arctic turbine nacelles
    this.addEnginePod(geos, -0.68, 0.16, 0.85, steelMat, this.accentEmissiveMat, 0.9);
    this.addEnginePod(geos, 0.68, 0.16, 0.85, steelMat, this.accentEmissiveMat, 0.9);
    this.addEnginePod(geos, -0.32, 0.24, 1.0, chassisMat, frostGlowMat, 0.82);
    this.addEnginePod(geos, 0.32, 0.24, 1.0, chassisMat, frostGlowMat, 0.82);
  }

  // --- ARCHETYPE 5: INDUSTRIAL MAGMA-DRIFTER / HEAVY METAL RIG (Volcanic Forge) ---
  private buildMagmaDrifter(
    geos: CommonCraftGeos,
    chassisMat: THREE.Material,
    ironMat: THREE.Material,
    emberMat: THREE.Material,
    canopyMat: THREE.Material
  ): void {
    // Chunky rugged industrial heavy-metal chassis
    const bodyBox = new THREE.Mesh(geos.forgeRigHull, this.liveryMat);
    bodyBox.position.set(0, 0.12, 0.0);
    bodyBox.castShadow = true;
    this.body.add(bodyBox);

    // Heavy bolted forged-iron ramming bull-cage across the nose
    const ramBarGeo = new THREE.BoxGeometry(1.75, 0.16, 0.22);
    const sideRailGeo = new THREE.BoxGeometry(0.18, 0.22, 1.95);
    const cabinGeo = new THREE.BoxGeometry(0.88, 0.44, 0.92);
    this.ownedLocalGeos.push(ramBarGeo, sideRailGeo, cabinGeo);

    const frontRam = new THREE.Mesh(ramBarGeo, ironMat);
    frontRam.position.set(0, 0.08, -1.16);
    frontRam.castShadow = true;
    this.body.add(frontRam);

    const ramEmber = new THREE.Mesh(ramBarGeo, emberMat);
    ramEmber.scale.set(0.84, 0.42, 0.6);
    ramEmber.position.set(0, 0.08, -1.24);
    this.body.add(ramEmber);

    // Twin armored side guards + angled glowing furnace exhaust stacks!
    for (const side of [-1, 1]) {
      const guard = new THREE.Mesh(sideRailGeo, chassisMat);
      guard.position.set(side * 0.82, 0.04, 0.02);
      this.body.add(guard);

      for (const sz of [-0.15, 0.35]) {
        const stack = new THREE.Mesh(geos.exhaustStack, ironMat);
        stack.position.set(side * 0.76, 0.38, sz);
        stack.rotation.z = side * -0.48;
        this.body.add(stack);

        const glowTip = new THREE.Mesh(geos.nozzleRing, emberMat);
        glowTip.position.set(side * 0.91, 0.65, sz);
        glowTip.rotation.x = Math.PI / 2;
        glowTip.scale.setScalar(0.55);
        this.body.add(glowTip);
      }
    }

    // Boxy industrial armored cockpit with smoked glass visor
    const cabin = new THREE.Mesh(cabinGeo, chassisMat);
    cabin.position.set(0, 0.46, -0.05);
    cabin.castShadow = true;
    this.body.add(cabin);

    const visor = new THREE.Mesh(geos.canopySphere, canopyMat);
    visor.scale.set(0.86, 0.44, 0.92);
    visor.position.set(0, 0.48, -0.25);
    this.body.add(visor);

    // Oversized twin industrial thruster bells
    this.addEnginePod(geos, -0.44, 0.16, 0.96, ironMat, emberMat, 1.2);
    this.addEnginePod(geos, 0.44, 0.16, 0.96, ironMat, emberMat, 1.2);
  }

  public getLiveColorHex(elapsedSec: number): string {
    return resolveNeonHex(this.colorHex, elapsedSec, this.bobSeed * 0.16);
  }

  public setAppearance(nickname: string, colorHex: string, isHost = false): void {
    const colorChanged = this.colorHex !== colorHex;
    const nameChanged = this.nickname !== nickname;
    const hostChanged = this.isHost !== isHost;

    this.nickname = nickname;
    this.colorHex = colorHex;
    this.isHost = isHost;

    if (colorChanged) {
      const c = this.rgbScratch.set(resolveNeonHex(colorHex, 0, this.bobSeed * 0.16));
      this.liveryMat.color.copy(c);
      this.liveryMat.emissive.copy(c);
      this.accentEmissiveMat.color.copy(c);
      this.accentEmissiveMat.emissive.copy(c);
      this.thrusterOuterMat.uniforms.uColor.value.copy(c);
      this.repulsorGlowMat.color.copy(c);
    }

    if (colorChanged || nameChanged || hostChanged) {
      this.redrawNametag(Math.max(0, this.lastDrawnDamage));
    }
  }

  public setDamage(damage: number): void {
    if (!this.showDamage) return;
    const rounded = Math.max(0, Math.round(damage));
    if (rounded === this.lastDrawnDamage) return;
    this.redrawNametag(rounded);
  }

  public setNametagVisible(visible: boolean): void {
    this.nametagSprite.visible = visible;
  }

  public setUnderGlowEnabled(enabled: boolean): void {
    this.underGlowEnabled = enabled;
    this.repulsorGlow.visible = enabled;
    this.rgbUnderglowRing.visible = enabled;
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
    this.liveryMat.emissiveIntensity = 0.24 * this.emissiveMultiplier;
    this.goldOrAccentMat.emissiveIntensity =
      this.goldOrAccentBaseEmissive * this.emissiveMultiplier;
    this.canopyMat.emissiveIntensity = this.canopyBaseEmissive * this.emissiveMultiplier;
    this.crownMat.emissiveIntensity = 2.3 * this.emissiveMultiplier;
  }

  public setCrownVisible(visible: boolean): void {
    this.crownGroup.visible = visible;
  }

  private redrawNametag(damage: number): void {
    this.lastDrawnDamage = damage;
    const canvas = this.nametagCanvas;
    const ctx = this.nametagCtx;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const nameText = this.isHost ? `★ ${this.nickname}` : this.nickname;
    const dmgText = this.showDamage ? `${damage}%` : '';

    ctx.font = '800 38px Orbitron, Outfit, system-ui, sans-serif';
    const nameW = Math.min(285, ctx.measureText(nameText).width);

    let dmgW = 0;
    if (this.showDamage) {
      ctx.font = '900 40px Orbitron, Outfit, system-ui, sans-serif';
      dmgW = ctx.measureText(dmgText).width + 26;
    }

    const totalContentW = nameW + (this.showDamage ? 18 + dmgW : 0);
    const pillW = Math.min(494, totalContentW + 58);
    const pillH = 74;
    const px = (canvas.width - pillW) / 2;
    const py = (canvas.height - pillH) / 2;
    const cut = 18;

    // Sharp Cyberpunk 2077 angled cut-corner polygon
    ctx.beginPath();
    ctx.moveTo(px + cut, py);
    ctx.lineTo(px + pillW, py);
    ctx.lineTo(px + pillW, py + pillH - cut);
    ctx.lineTo(px + pillW - cut, py + pillH);
    ctx.lineTo(px, py + pillH);
    ctx.lineTo(px, py + cut);
    ctx.closePath();

    ctx.fillStyle = 'rgba(7, 7, 13, 0.90)';
    ctx.fill();

    if (isRgbChroma(this.colorHex)) {
      const grad = ctx.createLinearGradient(px, py, px + pillW, py + pillH);
      grad.addColorStop(0, '#FF0055');
      grad.addColorStop(0.28, '#FCEE0A');
      grad.addColorStop(0.55, '#00F0FF');
      grad.addColorStop(0.82, '#9D00FF');
      grad.addColorStop(1, '#FF0055');
      ctx.strokeStyle = grad;
    } else {
      ctx.strokeStyle = this.colorHex;
    }
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const cy = canvas.height / 2 + 2;
    if (this.showDamage) {
      const startX = (canvas.width - totalContentW) / 2;
      ctx.font = '800 36px Orbitron, Outfit, system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameText, startX, cy, 285);

      const badgeX = startX + nameW + 18;
      const dmgColor = getDamageColor(damage);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(badgeX, py + 12, dmgW, pillH - 24);

      ctx.font = '900 36px Orbitron, Outfit, system-ui, sans-serif';
      ctx.fillStyle = dmgColor;
      ctx.textAlign = 'center';
      ctx.fillText(dmgText, badgeX + dmgW / 2, cy);
    } else {
      ctx.font = '800 40px Orbitron, Outfit, system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameText, canvas.width / 2, cy, 430);
    }

    this.nametagTex.needsUpdate = true;
  }

  public updateVisuals(params: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    roll: number;
    boosting: boolean;
    superBoost: boolean;
    shield: boolean;
    heavyArmor?: boolean;
    anchor?: boolean;
    alive: boolean;
    elapsed: number;
  }): void {
    this.root.position.set(params.x, params.y, params.z);
    this.root.visible = params.y > -28;

    const bob =
      params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35 && params.y <= CRAFT_HOVER_HEIGHT + 0.35
        ? Math.sin(params.elapsed * 4.4 + this.bobSeed) * 0.1
        : 0;
    this.body.position.y = bob;

    this.body.rotation.order = 'YXZ';
    this.body.rotation.y = params.yaw;
    this.body.rotation.x = params.pitch;
    this.body.rotation.z = params.roll;

    const flicker = 0.86 + Math.sin(params.elapsed * 48 + this.bobSeed) * 0.2;
    const flameLen = params.superBoost
      ? 2.45 * flicker
      : params.boosting
        ? 1.6 * flicker
        : 0.52 * flicker;
    const flameRadius = params.superBoost ? 1.48 : params.boosting ? 1.15 : 0.74;

    for (const outer of this.thrusterFlamesOuter) {
      outer.scale.set(flameRadius, flameLen, flameRadius);
    }
    for (const inner of this.thrusterFlamesInner) {
      inner.scale.set(flameRadius * 0.85, flameLen * 0.85, flameRadius * 0.85);
    }

    // Smooth zero-GC animated RGB cycle for every craft's underglow + full RGB Chroma livery!
    const rgbHue = ((params.elapsed * 0.24 + this.bobSeed * 0.16) % 1 + 1) % 1;
    const rgbPulse = 0.82 + 0.24 * Math.sin(params.elapsed * 5.2 + this.bobSeed);
    const isChroma = isRgbChroma(this.colorHex);

    this.rgbScratch.setHSL(rgbHue, 1.0, 0.54);
    this.rgbUnderglowMat.color.copy(this.rgbScratch);
    this.rgbUnderglowMat.emissive.copy(this.rgbScratch);
    this.rgbUnderglowMat.emissiveIntensity =
      (params.superBoost ? 3.0 : params.boosting ? 2.6 : 2.0) * rgbPulse * this.emissiveMultiplier;

    if (isChroma) {
      this.liveryMat.color.copy(this.rgbScratch);
      this.liveryMat.emissive.copy(this.rgbScratch);
      this.accentEmissiveMat.color.copy(this.rgbScratch);
      this.accentEmissiveMat.emissive.copy(this.rgbScratch);
      this.thrusterOuterMat.uniforms.uColor.value.copy(
        params.superBoost ? this.rgbScratch.setHex(0xfcee0a) : this.rgbScratch
      );
    } else {
      this.thrusterOuterMat.uniforms.uColor.value.set(
        params.superBoost ? '#FCEE0A' : this.colorHex
      );
    }

    this.thrusterOuterMat.uniforms.uTime.value = params.elapsed;
    this.thrusterInnerMat.uniforms.uTime.value = params.elapsed;
    this.accentEmissiveMat.emissiveIntensity =
      (params.superBoost ? 2.8 : params.boosting ? 2.25 : 1.75) *
      (0.9 + 0.12 * rgbPulse) *
      this.emissiveMultiplier;

    // Grounded contact shadow + pulsing RGB / neon repulsor underglow light pool
    const onSurface =
      params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35 && params.y < CRAFT_HOVER_HEIGHT + 2.6;
    this.contactShadow.visible = onSurface;
    if (onSurface) {
      const groundRelY = -params.y + 0.045;
      const airFade = Math.max(0.15, 1 - Math.max(0, params.y - CRAFT_HOVER_HEIGHT) * 0.32);
      this.contactShadow.position.y = groundRelY;
      this.contactShadow.rotation.y = params.yaw;
      this.contactShadow.scale.setScalar(0.92 + (1 - airFade) * 0.3);
      this.contactShadowMat.opacity = 0.82 * airFade;

      this.repulsorGlow.visible = this.underGlowEnabled;
      this.repulsorGlow.position.y = groundRelY + 0.015;
      this.repulsorGlowMat.opacity = this.underGlowEnabled
        ? (params.superBoost ? 0.72 : params.boosting ? 0.62 : 0.42) * airFade * rgbPulse
        : 0;
      if (params.anchor) {
        this.repulsorGlowMat.color.setHex(0x9d00ff);
      } else if (params.superBoost) {
        this.repulsorGlowMat.color.setHex(0xfcee0a);
      } else if (isChroma) {
        this.repulsorGlowMat.color.setHSL(rgbHue, 1.0, 0.55);
      } else {
        // Blend player's neon hue with subtle RGB underglow pulse so every craft glows vividly on dark asphalt!
        this.repulsorGlowMat.color.set(this.colorHex).lerp(this.rgbScratch.setHSL(rgbHue, 1.0, 0.54), 0.32);
      }
    } else {
      this.repulsorGlowMat.opacity = 0;
    }

    // Shield Fresnel Dome
    this.shieldMesh.visible = params.shield;
    if (params.shield) {
      this.shieldMat.uniforms.uTime.value = params.elapsed;
      this.shieldMesh.rotation.y = params.elapsed * 1.1;
      this.shieldMesh.scale.setScalar(1 + Math.sin(params.elapsed * 8) * 0.025);
    }

    // Overdrive Rings
    this.superAuraGroup.visible = params.superBoost;
    if (params.superBoost) {
      this.superAuraRingA.rotation.z = params.elapsed * 7.5;
      this.superAuraRingB.rotation.z = -params.elapsed * 5.2;
      this.superAuraRingB.rotation.y = params.elapsed * 2.4;
      this.superAuraGroup.scale.setScalar(1 + Math.sin(params.elapsed * 14) * 0.06);
    }

    // Titan Armor Orbiting Plates
    const hasArmor = Boolean(params.heavyArmor);
    this.armorAuraGroup.visible = hasArmor;
    if (hasArmor) {
      this.armorAuraGroup.rotation.y = -params.elapsed * 2.4;
    }

    // Gravity Anchor Spinning Vortex Ring
    const hasAnchor = Boolean(params.anchor);
    this.anchorAuraMesh.visible = hasAnchor;
    if (hasAnchor) {
      this.anchorAuraMesh.rotation.z = params.elapsed * 4.5;
      this.anchorAuraMesh.scale.setScalar(0.95 + Math.sin(params.elapsed * 9) * 0.08);
    }

    // SKYKING Leader Golden Cyber Crown Halo animation
    if (this.crownGroup.visible) {
      this.crownGroup.rotation.y = params.elapsed * 2.1;
      this.crownGroup.position.y = 1.56 + Math.sin(params.elapsed * 5.0 + this.bobSeed) * 0.1;
    }
  }

  public dispose(): void {
    this.nametagTex.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const g of this.ownedLocalGeos) g.dispose();
    this.ownedMats = [];
    this.ownedLocalGeos = [];
  }
}
