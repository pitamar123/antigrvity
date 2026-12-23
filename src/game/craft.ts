import * as THREE from 'three';
import { CRAFT_HOVER_HEIGHT } from './constants';
import { getContactShadowTexture, getCraftPanelTexture, getSoftGlowTexture } from './textures';

export function getDamageColor(damage: number): string {
  if (damage >= 120) return '#ff3355';
  if (damage >= 75) return '#ff7b29';
  if (damage >= 35) return '#ffd000';
  return '#ffffff';
}

interface SharedCraftGeos {
  fuselage: THREE.ExtrudeGeometry;
  armorShell: THREE.ExtrudeGeometry;
  bumperRing: THREE.TorusGeometry;
  accentRail: THREE.TorusGeometry;
  bumperPad: THREE.BoxGeometry;
  sponson: THREE.ExtrudeGeometry;
  intakeVent: THREE.BoxGeometry;
  canopy: THREE.SphereGeometry;
  rollHoop: THREE.TorusGeometry;
  dorsalFin: THREE.ExtrudeGeometry;
  winglet: THREE.ExtrudeGeometry;
  enginePod: THREE.CylinderGeometry;
  nozzleRing: THREE.TorusGeometry;
  turbineCore: THREE.CylinderGeometry;
  flameOuter: THREE.ConeGeometry;
  flameInner: THREE.ConeGeometry;
  repulsorDisc: THREE.CylinderGeometry;
  shieldDome: THREE.SphereGeometry;
  overdriveRingA: THREE.TorusGeometry;
  overdriveRingB: THREE.TorusGeometry;
}

let sharedGeos: SharedCraftGeos | null = null;

function getSharedCraftGeos(): SharedCraftGeos {
  if (sharedGeos) return sharedGeos;

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.38);
  hullShape.quadraticCurveTo(0.54, 0.72, 0.72, -0.15);
  hullShape.lineTo(0.62, -0.98);
  hullShape.lineTo(0.32, -1.16);
  hullShape.lineTo(-0.32, -1.16);
  hullShape.lineTo(-0.62, -0.98);
  hullShape.lineTo(-0.72, -0.15);
  hullShape.quadraticCurveTo(-0.54, 0.72, 0, 1.38);

  const fuselage = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 1,
    curveSegments: 8,
  });
  fuselage.rotateX(-Math.PI / 2);

  const armorShape = new THREE.Shape();
  armorShape.moveTo(0, 1.18);
  armorShape.quadraticCurveTo(0.42, 0.62, 0.56, -0.12);
  armorShape.lineTo(0.48, -0.82);
  armorShape.lineTo(-0.48, -0.82);
  armorShape.lineTo(-0.56, -0.12);
  armorShape.quadraticCurveTo(-0.42, 0.62, 0, 1.18);

  const armorShell = new THREE.ExtrudeGeometry(armorShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 1,
    curveSegments: 8,
  });
  armorShell.rotateX(-Math.PI / 2);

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

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.85, 0);
  finShape.lineTo(0.7, 0.26);
  finShape.lineTo(0.18, 0.14);
  finShape.closePath();
  const dorsalFin = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.06,
    bevelEnabled: false,
  });
  dorsalFin.translate(0, 0, -0.03);
  dorsalFin.rotateY(-Math.PI / 2);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.55, -0.22);
  wingShape.lineTo(0.45, -0.45);
  wingShape.lineTo(0, -0.32);
  wingShape.closePath();
  const winglet = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.05,
    bevelEnabled: false,
  });
  winglet.rotateX(-Math.PI / 2);

  const flameOuter = new THREE.ConeGeometry(0.19, 1.05, 9);
  flameOuter.translate(0, -0.525, 0);
  const flameInner = new THREE.ConeGeometry(0.1, 0.72, 8);
  flameInner.translate(0, -0.36, 0);

  sharedGeos = {
    fuselage,
    armorShell,
    bumperRing: new THREE.TorusGeometry(1.06, 0.115, 10, 24),
    accentRail: new THREE.TorusGeometry(1.08, 0.045, 6, 24),
    bumperPad: new THREE.BoxGeometry(0.32, 0.16, 0.18),
    sponson,
    intakeVent: new THREE.BoxGeometry(0.24, 0.14, 0.12),
    canopy: new THREE.SphereGeometry(0.46, 14, 10),
    rollHoop: new THREE.TorusGeometry(0.36, 0.042, 6, 14, Math.PI),
    dorsalFin,
    winglet,
    enginePod: new THREE.CylinderGeometry(0.18, 0.23, 0.66, 10),
    nozzleRing: new THREE.TorusGeometry(0.19, 0.035, 6, 12),
    turbineCore: new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10),
    flameOuter,
    flameInner,
    repulsorDisc: new THREE.CylinderGeometry(0.22, 0.24, 0.05, 8),
    shieldDome: new THREE.SphereGeometry(1.68, 24, 16),
    overdriveRingA: new THREE.TorusGeometry(1.52, 0.065, 6, 24),
    overdriveRingB: new THREE.TorusGeometry(1.36, 0.04, 6, 20),
  };
  return sharedGeos;
}

export class HoverCraftRig {
  public readonly root = new THREE.Group();
  public readonly body = new THREE.Group();

  private liveryMat: THREE.MeshStandardMaterial;
  private accentEmissiveMat: THREE.MeshStandardMaterial;
  private thrusterOuterMat: THREE.ShaderMaterial;
  private thrusterInnerMat: THREE.ShaderMaterial;
  private thrusterLeftOuter: THREE.Mesh;
  private thrusterRightOuter: THREE.Mesh;
  private thrusterLeftInner: THREE.Mesh;
  private thrusterRightInner: THREE.Mesh;
  private shieldMesh: THREE.Mesh;
  private shieldMat: THREE.ShaderMaterial;
  private superAuraGroup: THREE.Group;
  private superAuraRingA: THREE.Mesh;
  private superAuraRingB: THREE.Mesh;
  private contactShadow: THREE.Mesh;
  private repulsorGlow: THREE.Mesh;
  private repulsorGlowMat: THREE.MeshBasicMaterial;
  private nametagSprite: THREE.Sprite;
  private nametagCanvas: HTMLCanvasElement;
  private nametagCtx: CanvasRenderingContext2D;
  private nametagTex: THREE.CanvasTexture;
  private bobSeed: number;

  public colorHex: string;
  public nickname: string;
  private isHost: boolean;
  private showDamage: boolean;
  private lastDrawnDamage = -1;

  constructor(nickname: string, colorHex: string, isHost = false, showDamage = false) {
    this.nickname = nickname;
    this.colorHex = colorHex;
    this.isHost = isHost;
    this.showDamage = showDamage;
    this.bobSeed = Math.random() * Math.PI * 2;

    const geos = getSharedCraftGeos();
    const teamColor = new THREE.Color(colorHex);

    // Sleek anodized metallic motorsport paint with aerospace panel seams & racing stripes
    this.liveryMat = new THREE.MeshStandardMaterial({
      color: teamColor,
      map: getCraftPanelTexture(),
      roughness: 0.2,
      metalness: 0.68,
    });

    this.accentEmissiveMat = new THREE.MeshStandardMaterial({
      color: teamColor,
      emissive: teamColor,
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.4,
    });

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x262b35,
      roughness: 0.4,
      metalness: 0.72,
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0xcbd3df,
      roughness: 0.24,
      metalness: 0.88,
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xc7974d,
      roughness: 0.3,
      metalness: 0.86,
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x0d1626,
      roughness: 0.06,
      metalness: 0.9,
    });

    const intakeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x10131a,
      roughness: 0.85,
      metalness: 0.25,
    });

    // 1. Armored Gunmetal Perimeter Bumper + Recessed Luminous Trim Rail + Impact Pads
    const bumper = new THREE.Mesh(geos.bumperRing, chassisMat);
    bumper.rotation.x = Math.PI / 2;
    bumper.scale.set(0.96, 1.12, 0.88);
    bumper.position.y = -0.02;
    bumper.castShadow = true;
    bumper.receiveShadow = true;
    this.body.add(bumper);

    const accentRail = new THREE.Mesh(geos.accentRail, this.accentEmissiveMat);
    accentRail.rotation.x = Math.PI / 2;
    accentRail.scale.set(0.97, 1.13, 0.88);
    accentRail.position.y = 0.02;
    this.body.add(accentRail);

    // 6 heavy bolted titanium bumper impact pads around the oval perimeter
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pad = new THREE.Mesh(geos.bumperPad, i === 0 ? bronzeMat : titaniumMat);
      pad.position.set(Math.sin(a) * 1.02, -0.01, -Math.cos(a) * 1.19);
      pad.rotation.y = -a;
      pad.castShadow = true;
      this.body.add(pad);
    }

    // 2. Sculpted Main Fuselage & Livery Upper Armor Cowling
    const fuselage = new THREE.Mesh(geos.fuselage, chassisMat);
    fuselage.position.y = -0.06;
    fuselage.castShadow = true;
    fuselage.receiveShadow = true;
    this.body.add(fuselage);

    const armorShell = new THREE.Mesh(geos.armorShell, this.liveryMat);
    armorShell.position.y = 0.14;
    armorShell.castShadow = true;
    armorShell.receiveShadow = true;
    this.body.add(armorShell);

    // 3. Twin Side Aerodynamic Sponsons + Front Intake Vents
    const leftSponson = new THREE.Mesh(geos.sponson, this.liveryMat);
    leftSponson.position.set(-0.62, 0.02, 0.05);
    leftSponson.scale.set(-1, 1, 1);
    leftSponson.castShadow = true;
    this.body.add(leftSponson);

    const rightSponson = new THREE.Mesh(geos.sponson, this.liveryMat);
    rightSponson.position.set(0.62, 0.02, 0.05);
    rightSponson.castShadow = true;
    this.body.add(rightSponson);

    for (const sx of [-0.7, 0.7]) {
      const vent = new THREE.Mesh(geos.intakeVent, intakeDarkMat);
      vent.position.set(sx, 0.13, -0.58);
      vent.rotation.y = sx < 0 ? 0.25 : -0.25;
      this.body.add(vent);
    }

    // 4. Glossy Glass Cockpit Canopy + Brushed Titanium Roll-Hoop + Dorsal Spine Fin
    const canopy = new THREE.Mesh(geos.canopy, canopyMat);
    canopy.scale.set(0.84, 0.62, 1.52);
    canopy.position.set(0, 0.36, -0.06);
    canopy.castShadow = true;
    this.body.add(canopy);

    const rollHoop = new THREE.Mesh(geos.rollHoop, titaniumMat);
    rollHoop.position.set(0, 0.34, 0.32);
    rollHoop.rotation.x = -0.22;
    this.body.add(rollHoop);

    // Brushed titanium canopy center bow strut & armored rim fairing
    const canopyBow = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.92), titaniumMat);
    canopyBow.position.set(0, 0.62, -0.18);
    canopyBow.rotation.x = 0.26;
    this.body.add(canopyBow);

    const canopyRim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.032, 6, 18), bronzeMat);
    canopyRim.rotation.x = Math.PI / 2;
    canopyRim.scale.set(0.88, 1.48, 1);
    canopyRim.position.set(0, 0.34, -0.06);
    this.body.add(canopyRim);

    const dorsalFin = new THREE.Mesh(geos.dorsalFin, bronzeMat);
    dorsalFin.position.set(0, 0.29, 0.26);
    this.body.add(dorsalFin);

    // 5. Swept Split Rear Stabilizer Winglets
    const leftWing = new THREE.Mesh(geos.winglet, this.liveryMat);
    leftWing.position.set(-0.56, 0.25, 0.62);
    leftWing.scale.set(-1, 1, 1);
    leftWing.rotation.z = -0.28;
    leftWing.castShadow = true;
    this.body.add(leftWing);

    const rightWing = new THREE.Mesh(geos.winglet, this.liveryMat);
    rightWing.position.set(0.56, 0.25, 0.62);
    rightWing.rotation.z = 0.28;
    rightWing.castShadow = true;
    this.body.add(rightWing);

    // 6. Twin Rear Turbo-Jet Nacelles, Machined Nozzles & Feathered Plasma Plume Shaders
    const makePlasmaMat = (col: THREE.Color, coreWeight: number) =>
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
            // vUv.y: 1.0 at engine nozzle, 0.0 at feather tail tip
            float tipFade = smoothstep(0.0, 0.78, vUv.y);
            float nozzleHot = smoothstep(0.45, 1.0, vUv.y);
            // Soft Fresnel edge fade eliminates hard cone silhouette completely!
            float rim = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
            float pulse = 0.85 + 0.15 * sin(vUv.y * 18.0 - uTime * 34.0);
            vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), nozzleHot * (0.45 + 0.45 * uCore));
            float alpha = tipFade * rim * pulse * (0.62 + 0.34 * uCore);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

    this.thrusterOuterMat = makePlasmaMat(teamColor, 0.2);
    this.thrusterInnerMat = makePlasmaMat(new THREE.Color(0xfff4d6), 1.0);

    const createEnginePod = (xPos: number) => {
      const pod = new THREE.Mesh(geos.enginePod, titaniumMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(xPos, 0.18, 0.92);
      pod.castShadow = true;
      this.body.add(pod);

      const nozzle = new THREE.Mesh(geos.nozzleRing, bronzeMat);
      nozzle.position.set(xPos, 0.18, 1.24);
      this.body.add(nozzle);

      const core = new THREE.Mesh(geos.turbineCore, this.accentEmissiveMat);
      core.rotation.x = Math.PI / 2;
      core.position.set(xPos, 0.18, 1.2);
      this.body.add(core);

      const outerFlame = new THREE.Mesh(geos.flameOuter, this.thrusterOuterMat);
      outerFlame.rotation.x = -Math.PI / 2;
      outerFlame.position.set(xPos, 0.18, 1.24);
      this.body.add(outerFlame);

      const innerFlame = new THREE.Mesh(geos.flameInner, this.thrusterInnerMat);
      innerFlame.rotation.x = -Math.PI / 2;
      innerFlame.position.set(xPos, 0.18, 1.25);
      this.body.add(innerFlame);

      return { outerFlame, innerFlame };
    };

    const leftEng = createEnginePod(-0.36);
    const rightEng = createEnginePod(0.36);
    this.thrusterLeftOuter = leftEng.outerFlame;
    this.thrusterLeftInner = leftEng.innerFlame;
    this.thrusterRightOuter = rightEng.outerFlame;
    this.thrusterRightInner = rightEng.innerFlame;

    // 7. Four Underside Hover Repulsor Emitters
    for (const [rx, rz] of [
      [-0.5, -0.45],
      [0.5, -0.45],
      [-0.48, 0.52],
      [0.48, 0.52],
    ]) {
      const disc = new THREE.Mesh(geos.repulsorDisc, this.accentEmissiveMat);
      disc.position.set(rx, -0.14, rz);
      this.body.add(disc);
    }

    // Sculpted bronze nose chevron crest for unmistakable racing silhouette
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.78), bronzeMat);
    crest.position.set(0, 0.31, -0.78);
    crest.rotation.x = 0.14;
    this.body.add(crest);

    // Grounded soft AO contact shadow + team repulsor light pool projected directly onto stone floor
    const shadowGeo = new THREE.PlaneGeometry(3.15, 3.55);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    this.contactShadow.position.y = -(CRAFT_HOVER_HEIGHT - 0.04);
    this.root.add(this.contactShadow);

    const glowGeo = new THREE.PlaneGeometry(2.85, 3.1);
    glowGeo.rotateX(-Math.PI / 2);
    this.repulsorGlowMat = new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      color: teamColor,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.repulsorGlow = new THREE.Mesh(glowGeo, this.repulsorGlowMat);
    this.repulsorGlow.position.y = -(CRAFT_HOVER_HEIGHT - 0.055);
    this.root.add(this.repulsorGlow);

    // 8. Bespoke Translucent Fresnel Aegis Energy Dome (soft glowing emerald-gold rim, clear center)
    this.shieldMat = new THREE.ShaderMaterial({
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
          // Subtle animated energy-band lattice shimmer
          float bands = 0.5 + 0.5 * sin(vLocalPos.y * 12.0 - uTime * 4.5);
          float ribs = 0.5 + 0.5 * sin(atan(vLocalPos.z, vLocalPos.x) * 12.0 + uTime * 1.8);
          float shimmer = (bands * 0.55 + ribs * 0.45) * fresnel;
          vec3 col = mix(uRimColor, uGoldAccent, pow(fresnel, 1.8) * 0.48 + shimmer * 0.25);
          float alpha = 0.05 + fresnel * 0.68 + shimmer * 0.22;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `,
    });
    this.shieldMesh = new THREE.Mesh(geos.shieldDome, this.shieldMat);
    this.shieldMesh.visible = false;
    this.body.add(this.shieldMesh);

    // 9. Overdrive Twin Counter-Rotating Golden Energy Rings
    this.superAuraGroup = new THREE.Group();
    const auraMatA = new THREE.MeshBasicMaterial({
      color: 0xffc838,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMatB = new THREE.MeshBasicMaterial({
      color: 0xfff0b0,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.superAuraRingA = new THREE.Mesh(geos.overdriveRingA, auraMatA);
    this.superAuraRingA.rotation.x = Math.PI / 2;
    this.superAuraRingB = new THREE.Mesh(geos.overdriveRingB, auraMatB);
    this.superAuraRingB.rotation.x = Math.PI / 2 + 0.22;
    this.superAuraGroup.add(this.superAuraRingA, this.superAuraRingB);
    this.superAuraGroup.visible = false;
    this.body.add(this.superAuraGroup);

    this.root.add(this.body);

    // Reusable floating nametag canvas + texture
    this.nametagCanvas = document.createElement('canvas');
    this.nametagCanvas.width = 512;
    this.nametagCanvas.height = 128;
    this.nametagCtx = this.nametagCanvas.getContext('2d')!;
    this.nametagTex = new THREE.CanvasTexture(this.nametagCanvas);

    const mat = new THREE.SpriteMaterial({
      map: this.nametagTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.nametagSprite = new THREE.Sprite(mat);
    this.nametagSprite.scale.set(3.2, 0.8, 1);
    this.nametagSprite.position.set(0, 2.34, 0);
    this.root.add(this.nametagSprite);

    this.redrawNametag(0);
  }

  public setAppearance(nickname: string, colorHex: string, isHost = false): void {
    const colorChanged = this.colorHex !== colorHex;
    const nameChanged = this.nickname !== nickname;
    const hostChanged = this.isHost !== isHost;

    this.nickname = nickname;
    this.colorHex = colorHex;
    this.isHost = isHost;

    if (colorChanged) {
      const c = new THREE.Color(colorHex);
      this.liveryMat.color.copy(c);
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

  /** Toggle ground repulsor glow pool on quality tiers (zero fragment light overhead). */
  public setUnderGlowEnabled(enabled: boolean): void {
    this.repulsorGlow.visible = enabled;
  }

  private redrawNametag(damage: number): void {
    this.lastDrawnDamage = damage;
    const canvas = this.nametagCanvas;
    const ctx = this.nametagCtx;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const nameText = this.isHost ? `★ ${this.nickname}` : this.nickname;
    const dmgText = this.showDamage ? `${damage}%` : '';

    ctx.font = '700 40px Outfit, system-ui, sans-serif';
    const nameW = Math.min(280, ctx.measureText(nameText).width);

    let dmgW = 0;
    if (this.showDamage) {
      ctx.font = '800 42px Outfit, system-ui, sans-serif';
      dmgW = ctx.measureText(dmgText).width + 26;
    }

    const totalContentW = nameW + (this.showDamage ? 18 + dmgW : 0);
    const pillW = Math.min(490, totalContentW + 56);
    const pillH = 74;
    const px = (canvas.width - pillW) / 2;
    const py = (canvas.height - pillH) / 2;

    // Warm obsidian-slate translucent pill
    ctx.fillStyle = 'rgba(16, 20, 30, 0.84)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 37);
    ctx.fill();

    // Livery color border
    ctx.strokeStyle = this.colorHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    const cy = canvas.height / 2 + 2;
    if (this.showDamage) {
      const startX = (canvas.width - totalContentW) / 2;
      ctx.font = '700 40px Outfit, system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameText, startX, cy, 280);

      // Smash damage badge
      const badgeX = startX + nameW + 18;
      const dmgColor = getDamageColor(damage);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.roundRect(badgeX, py + 11, dmgW, pillH - 22, 18);
      ctx.fill();

      ctx.font = '800 40px Outfit, system-ui, sans-serif';
      ctx.fillStyle = dmgColor;
      ctx.textAlign = 'center';
      ctx.fillText(dmgText, badgeX + dmgW / 2, cy);
    } else {
      ctx.font = '700 44px Outfit, system-ui, sans-serif';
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
    alive: boolean;
    elapsed: number;
  }): void {
    this.root.position.set(params.x, params.y, params.z);
    this.root.visible = params.y > -28;

    // Hover bobbing when near ground
    const bob =
      params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35 && params.y <= CRAFT_HOVER_HEIGHT + 0.35
        ? Math.sin(params.elapsed * 4.4 + this.bobSeed) * 0.1
        : 0;
    this.body.position.y = bob;

    this.body.rotation.order = 'YXZ';
    this.body.rotation.y = params.yaw;
    this.body.rotation.x = params.pitch;
    this.body.rotation.z = params.roll;

    // Dual-layer thruster flame scaling
    const flicker = 0.86 + Math.sin(params.elapsed * 48 + this.bobSeed) * 0.2;
    const flameLen = params.superBoost
      ? 2.35 * flicker
      : params.boosting
        ? 1.5 * flicker
        : 0.48 * flicker;
    const flameRadius = params.superBoost ? 1.45 : params.boosting ? 1.12 : 0.72;

    this.thrusterLeftOuter.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterRightOuter.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterLeftInner.scale.set(flameRadius * 0.85, flameLen * 0.85, flameRadius * 0.85);
    this.thrusterRightInner.scale.set(flameRadius * 0.85, flameLen * 0.85, flameRadius * 0.85);

    this.thrusterOuterMat.uniforms.uColor.value.set(params.superBoost ? '#ffb82e' : this.colorHex);
    this.thrusterOuterMat.uniforms.uTime.value = params.elapsed;
    this.thrusterInnerMat.uniforms.uTime.value = params.elapsed;
    this.accentEmissiveMat.emissiveIntensity = params.superBoost ? 2.2 : params.boosting ? 1.65 : 1.05;

    // Keep contact shadow & repulsor light pool planted flush on stone when grounded, fade out when airborne/falling
    const onSurface = params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35 && params.y < CRAFT_HOVER_HEIGHT + 2.6;
    this.contactShadow.visible = onSurface;
    if (onSurface) {
      const groundRelY = -params.y + 0.045;
      const airFade = Math.max(0.15, 1 - Math.max(0, params.y - CRAFT_HOVER_HEIGHT) * 0.32);
      this.contactShadow.position.y = groundRelY;
      this.contactShadow.rotation.y = params.yaw;
      this.contactShadow.scale.setScalar(0.92 + (1 - airFade) * 0.3);
      (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.78 * airFade;

      this.repulsorGlow.position.y = groundRelY + 0.015;
      this.repulsorGlowMat.opacity = (params.superBoost ? 0.52 : params.boosting ? 0.42 : 0.24) * airFade;
      this.repulsorGlowMat.color.set(params.superBoost ? '#ffc838' : this.colorHex);
    } else {
      this.repulsorGlowMat.opacity = 0;
    }

    // Fresnel shield energy dome animation
    this.shieldMesh.visible = params.shield;
    if (params.shield) {
      this.shieldMat.uniforms.uTime.value = params.elapsed;
      this.shieldMesh.rotation.y = params.elapsed * 1.1;
      const pulse = 1 + Math.sin(params.elapsed * 8) * 0.025;
      this.shieldMesh.scale.setScalar(pulse);
    }

    // Overdrive twin counter-rotating rings
    this.superAuraGroup.visible = params.superBoost;
    if (params.superBoost) {
      this.superAuraRingA.rotation.z = params.elapsed * 7.5;
      this.superAuraRingB.rotation.z = -params.elapsed * 5.2;
      this.superAuraRingB.rotation.y = params.elapsed * 2.4;
      const s = 1 + Math.sin(params.elapsed * 14) * 0.06;
      this.superAuraGroup.scale.setScalar(s);
    }
  }

  public dispose(): void {
    this.nametagTex.dispose();
    (this.nametagSprite.material as THREE.SpriteMaterial).dispose();
  }
}
