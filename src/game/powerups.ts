import * as THREE from 'three';
import type { PowerUpOrb, PowerUpType } from '../types/game';
import { POWERUP_META } from './constants';
import { getGroundSigilTexture } from './textures';

export interface PowerUpArtifactVisual {
  group: THREE.Group;
  spinA: THREE.Object3D;
  spinB: THREE.Object3D;
  sigil: THREE.Mesh;
  orb: PowerUpOrb;
  setEmissiveMultiplier: (mult: number) => void;
  dispose: () => void;
}

interface SharedArtifactAssets {
  bronzeMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  darkBronzeMat: THREE.MeshStandardMaterial;
  sigilGeo: THREE.PlaneGeometry;
  octaGeo: THREE.OctahedronGeometry;
  torusA: THREE.TorusGeometry;
  torusB: THREE.TorusGeometry;
  torusHex: THREE.TorusGeometry;
  boltGeo: THREE.ExtrudeGeometry;
  wingGeo: THREE.ExtrudeGeometry;
  shieldGeo: THREE.ExtrudeGeometry;
  armorCoreGeo: THREE.DodecahedronGeometry;
  anchorBarGeo: THREE.BoxGeometry;
  anchorArcGeo: THREE.TorusGeometry;
}

let sharedAssets: SharedArtifactAssets | null = null;

function getSharedArtifactAssets(): SharedArtifactAssets {
  if (sharedAssets) return sharedAssets;

  const sigilGeo = new THREE.PlaneGeometry(2.3, 2.3);
  sigilGeo.rotateX(-Math.PI / 2);

  const boltShape = new THREE.Shape();
  boltShape.moveTo(0.14, 0.82);
  boltShape.lineTo(-0.34, 0.08);
  boltShape.lineTo(0.02, 0.08);
  boltShape.lineTo(-0.18, -0.82);
  boltShape.lineTo(0.38, -0.05);
  boltShape.lineTo(0.02, -0.05);
  boltShape.closePath();
  const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 1,
  });
  boltGeo.translate(0, 0, -0.08);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.28, -0.15);
  wingShape.lineTo(0.95, 0.42);
  wingShape.lineTo(0.82, 0.1);
  wingShape.lineTo(0.98, 0.05);
  wingShape.lineTo(0.68, -0.25);
  wingShape.lineTo(0.28, -0.35);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: false });
  wingGeo.translate(0, 0, -0.04);

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.78);
  shieldShape.lineTo(0.58, 0.46);
  shieldShape.quadraticCurveTo(0.56, -0.24, 0, -0.8);
  shieldShape.quadraticCurveTo(-0.56, -0.24, -0.58, 0.46);
  shieldShape.closePath();
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  shieldGeo.translate(0, 0, -0.07);

  sharedAssets = {
    bronzeMat: new THREE.MeshStandardMaterial({ color: 0xc29244, roughness: 0.28, metalness: 0.88 }),
    goldMat: new THREE.MeshStandardMaterial({ color: 0xe8bc5a, roughness: 0.22, metalness: 0.9 }),
    steelMat: new THREE.MeshStandardMaterial({ color: 0xd0d8e6, roughness: 0.22, metalness: 0.92 }),
    darkBronzeMat: new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.44, metalness: 0.78 }),
    sigilGeo,
    octaGeo: new THREE.OctahedronGeometry(0.44, 0),
    torusA: new THREE.TorusGeometry(0.78, 0.065, 8, 22),
    torusB: new THREE.TorusGeometry(0.96, 0.055, 8, 22),
    torusHex: new THREE.TorusGeometry(0.98, 0.055, 6, 6),
    boltGeo,
    wingGeo,
    shieldGeo,
    armorCoreGeo: new THREE.DodecahedronGeometry(0.52, 0),
    anchorBarGeo: new THREE.BoxGeometry(0.18, 1.18, 0.18),
    anchorArcGeo: new THREE.TorusGeometry(0.52, 0.1, 8, 16, Math.PI),
  };
  return sharedAssets;
}

/**
 * Creates bespoke sculpted 3D relics for all 5 power-ups with shared static geometries
 * and clean per-instance material disposal.
 */
export function createPowerUpArtifact(
  orb: PowerUpOrb,
  emissiveMultiplier = 1.0
): PowerUpArtifactVisual {
  const assets = getSharedArtifactAssets();
  const meta = POWERUP_META[orb.type];
  const accent = new THREE.Color(meta.color);

  const root = new THREE.Group();
  root.position.set(orb.x, 1.38, orb.z);

  const clampedMult = Math.max(0.35, Math.min(2.0, emissiveMultiplier));
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.55 * clampedMult,
    roughness: 0.16,
    metalness: 0.32,
  });

  const sigilMat = new THREE.MeshBasicMaterial({
    map: getGroundSigilTexture(),
    color: accent,
    transparent: true,
    opacity: 0.74,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sigil = new THREE.Mesh(assets.sigilGeo, sigilMat);
  sigil.position.y = -1.32;
  root.add(sigil);

  const spinA = new THREE.Group();
  const spinB = new THREE.Group();
  root.add(spinA, spinB);

  const type: PowerUpType = orb.type;
  if (type === 'shockwave') {
    const core = new THREE.Mesh(assets.octaGeo, crystalMat);
    const ring1 = new THREE.Mesh(assets.torusA, assets.goldMat);
    const ring2 = new THREE.Mesh(assets.torusB, assets.bronzeMat);
    ring2.rotation.x = Math.PI / 2;
    spinA.add(core, ring1);
    spinB.add(ring2);
  } else if (type === 'super_boost') {
    const bolt = new THREE.Mesh(assets.boltGeo, crystalMat);
    const boltRim = new THREE.Mesh(assets.boltGeo, assets.goldMat);
    boltRim.scale.set(1.12, 1.06, 0.55);
    const rWing = new THREE.Mesh(assets.wingGeo, assets.goldMat);
    const lWing = new THREE.Mesh(assets.wingGeo, assets.goldMat);
    lWing.scale.x = -1;
    spinA.add(boltRim, bolt, rWing, lWing);

    const wreath = new THREE.Mesh(assets.torusB, assets.bronzeMat);
    wreath.rotation.x = Math.PI / 2.3;
    spinB.add(wreath);
  } else if (type === 'shield') {
    const frame = new THREE.Mesh(assets.shieldGeo, assets.goldMat);
    frame.scale.set(1.14, 1.1, 0.72);
    const plate = new THREE.Mesh(assets.shieldGeo, crystalMat);
    spinA.add(frame, plate);

    const runeRing = new THREE.Mesh(assets.torusHex, assets.bronzeMat);
    runeRing.rotation.x = Math.PI / 2;
    spinB.add(runeRing);
  } else if (type === 'heavy_armor') {
    // Faceted Steel-and-Gold Titan Juggernaut Core inside twin heavy hex rings
    const core = new THREE.Mesh(assets.armorCoreGeo, assets.steelMat);
    const innerGlow = new THREE.Mesh(assets.octaGeo, crystalMat);
    innerGlow.scale.setScalar(1.18);
    spinA.add(core, innerGlow);

    const hex1 = new THREE.Mesh(assets.torusHex, assets.goldMat);
    const hex2 = new THREE.Mesh(assets.torusHex, assets.steelMat);
    hex2.rotation.x = Math.PI / 2;
    spinB.add(hex1, hex2);
  } else if (type === 'repair') {
    // Glowing emerald Hull Repair Cross inside a spinning golden ring
    const barV = new THREE.Mesh(assets.anchorBarGeo, crystalMat);
    barV.scale.set(1.22, 0.94, 1.22);
    const barH = new THREE.Mesh(assets.anchorBarGeo, crystalMat);
    barH.rotation.z = Math.PI / 2;
    barH.scale.set(1.22, 0.94, 1.22);
    spinA.add(barV, barH);

    const halo = new THREE.Mesh(assets.torusA, assets.goldMat);
    halo.rotation.x = Math.PI / 3;
    spinB.add(halo);
  } else {
    // Magnet / Gravity Anchor: Sculpted glowing violet anchor + magnetic vortex halo
    const shaft = new THREE.Mesh(assets.anchorBarGeo, assets.goldMat);
    const cross = new THREE.Mesh(assets.anchorBarGeo, assets.goldMat);
    cross.rotation.z = Math.PI / 2;
    cross.scale.set(0.85, 0.58, 0.85);
    cross.position.y = 0.28;
    const fluke = new THREE.Mesh(assets.anchorArcGeo, crystalMat);
    fluke.rotation.z = Math.PI;
    fluke.position.y = -0.12;
    spinA.add(shaft, cross, fluke);

    const halo = new THREE.Mesh(assets.torusB, crystalMat);
    halo.rotation.x = Math.PI / 2;
    spinB.add(halo);
  }

  return {
    group: root,
    spinA,
    spinB,
    sigil,
    orb,
    setEmissiveMultiplier: (mult: number) => {
      crystalMat.emissiveIntensity = 1.55 * Math.max(0.35, Math.min(2.0, mult));
    },
    dispose: () => {
      crystalMat.dispose();
      sigilMat.dispose();
    },
  };
}

export function animatePowerUpArtifact(
  vis: PowerUpArtifactVisual,
  elapsed: number,
  cameraPos?: THREE.Vector3
): void {
  const bob = Math.sin(elapsed * 2.8 + vis.orb.x * 0.7) * 0.2;
  vis.group.position.y = 1.42 + bob;
  vis.sigil.position.y = -(1.38 + bob);
  vis.sigil.rotation.z = elapsed * 0.5;
  vis.spinA.rotation.y = elapsed * 1.9;
  vis.spinB.rotation.y = -elapsed * 1.5;
  vis.spinB.rotation.x = Math.sin(elapsed * 2.0 + vis.orb.z) * 0.32;

  if (cameraPos) {
    const distSq = vis.group.position.distanceToSquared(cameraPos);
    vis.group.visible = distSq > 14.0;
  }
}
