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
}

let bronzeMat: THREE.MeshStandardMaterial | null = null;
let goldMat: THREE.MeshStandardMaterial | null = null;
let darkBronzeMat: THREE.MeshStandardMaterial | null = null;
let sigilGeo: THREE.PlaneGeometry | null = null;

function getSharedArtifactAssets() {
  if (!bronzeMat) {
    bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xc29244,
      roughness: 0.28,
      metalness: 0.88,
    });
  }
  if (!goldMat) {
    goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8bc5a,
      roughness: 0.22,
      metalness: 0.9,
    });
  }
  if (!darkBronzeMat) {
    darkBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x3b332b,
      roughness: 0.44,
      metalness: 0.78,
    });
  }
  if (!sigilGeo) {
    sigilGeo = new THREE.PlaneGeometry(2.3, 2.3);
    sigilGeo.rotateX(-Math.PI / 2);
  }
  return { bronzeMat, goldMat, darkBronzeMat, sigilGeo };
}

/**
 * Creates sculpted Greco-Roman sky-relic artifacts hovering over an etched rune ground sigil.
 */
export function createPowerUpArtifact(orb: PowerUpOrb): PowerUpArtifactVisual {
  const { bronzeMat: bronze, goldMat: gold, darkBronzeMat: darkBronze, sigilGeo: sGeo } =
    getSharedArtifactAssets();
  const meta = POWERUP_META[orb.type];
  const accent = new THREE.Color(meta.color);

  const root = new THREE.Group();
  root.position.set(orb.x, 1.38, orb.z);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.3,
  });

  // Subtle etched ground rune sigil resting just above the hex stone
  const sigilMat = new THREE.MeshBasicMaterial({
    map: getGroundSigilTexture(),
    color: accent,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sigil = new THREE.Mesh(sGeo, sigilMat);
  sigil.position.y = -1.32;
  root.add(sigil);

  const spinA = new THREE.Group();
  const spinB = new THREE.Group();
  root.add(spinA, spinB);

  const type: PowerUpType = orb.type;
  if (type === 'shockwave') {
    // Greco-Roman Armillary Astrolabe with glowing sapphire-cyan core crystal
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
    spinA.add(core);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 8, 24), gold);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.055, 8, 24), bronze);
    ring2.rotation.x = Math.PI / 2;
    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.045, 6, 20), darkBronze);
    ring3.rotation.y = Math.PI / 3;
    spinA.add(ring1, ring3);
    spinB.add(ring2);

    const pinGeo = new THREE.ConeGeometry(0.1, 0.28, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const pin = new THREE.Mesh(pinGeo, gold);
      pin.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05);
      pin.rotation.z = -Math.PI / 2;
      pin.rotation.y = -a;
      spinB.add(pin);
    }
  } else if (type === 'super_boost') {
    // Sculpted Golden Winged Thunderbolt Relic inside a brushed bronze turbine wreath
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

    const bolt = new THREE.Mesh(boltGeo, crystalMat);
    const boltRim = new THREE.Mesh(boltGeo, gold);
    boltRim.scale.set(1.12, 1.06, 0.55);
    spinA.add(boltRim, bolt);

    // Sculpted pair of swept bronze laurel-wings flanking the thunderbolt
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

    const rightWing = new THREE.Mesh(wingGeo, gold);
    const leftWing = new THREE.Mesh(wingGeo, gold);
    leftWing.scale.x = -1;
    spinA.add(rightWing, leftWing);

    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 6, 24), bronze);
    wreath.rotation.x = Math.PI / 2.3;
    spinB.add(wreath);
  } else {
    // Sculpted Bronze-and-Emerald Aegis Buckler with raised central boss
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

    const bronzeFrame = new THREE.Mesh(shieldGeo, gold);
    bronzeFrame.scale.set(1.14, 1.1, 0.72);
    const emeraldPlate = new THREE.Mesh(shieldGeo, crystalMat);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), gold);
    boss.scale.set(1, 1, 0.6);
    boss.position.z = 0.11;
    const bossBack = boss.clone();
    bossBack.position.z = -0.11;
    spinA.add(bronzeFrame, emeraldPlate, boss, bossBack);

    const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 6, 6), bronze);
    runeRing.rotation.x = Math.PI / 2;
    spinB.add(runeRing);
  }

  return { group: root, spinA, spinB, sigil, orb };
}

export function animatePowerUpArtifact(
  vis: PowerUpArtifactVisual,
  elapsed: number,
  cameraPos?: THREE.Vector3
): void {
  const bob = Math.sin(elapsed * 2.8 + vis.orb.x * 0.7) * 0.2;
  vis.group.position.y = 1.42 + bob;
  vis.sigil.position.y = -(1.38 + bob); // keep sigil planted cleanly on stone floor
  vis.sigil.rotation.z = elapsed * 0.5;
  vis.spinA.rotation.y = elapsed * 1.9;
  vis.spinB.rotation.y = -elapsed * 1.5;
  vis.spinB.rotation.x = Math.sin(elapsed * 2.0 + vis.orb.z) * 0.32;

  // Hide/cull artifact if the camera passes right next to it so it never clips into the foreground lens
  if (cameraPos) {
    const distSq = vis.group.position.distanceToSquared(cameraPos);
    vis.group.visible = distSq > 14.0;
  }
}
