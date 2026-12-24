import * as THREE from 'three';
import type { SkykingZoneState } from '../types/game';
import {
  HEX_RADIUS,
  SKYKING_ZONE_PREVIEW_MS,
  SKYKING_ZONE_RADIUS,
  resolveNeonHex,
} from './constants';

/**
 * Picks a well-spaced Neon Capture Zone center cleanly inside the intact hex platform,
 * ensuring each shift forces players to rotate across the arena.
 */
export function pickNextZoneCenter(
  arenaRings: number,
  prevX?: number,
  prevZ?: number
): { x: number; z: number } {
  const maxDist = Math.max(4, (arenaRings - 2.4) * HEX_RADIUS * 1.45);
  // First zone can spawn near center or slightly offset for immediate action
  if (prevX === undefined || prevZ === undefined) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.min(maxDist * 0.45, 7.5);
    return {
      x: Number((Math.cos(a) * r).toFixed(2)),
      z: Number((Math.sin(a) * r).toFixed(2)),
    };
  }

  let bestX = 0;
  let bestZ = 0;
  let bestDist = -1;
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = (0.35 + Math.random() * 0.62) * maxDist;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const d = Math.hypot(cx - prevX, cz - prevZ);
    if (d > bestDist) {
      bestDist = d;
      bestX = cx;
      bestZ = cz;
    }
    if (d >= Math.max(15, maxDist * 0.92)) {
      break;
    }
  }

  return {
    x: Number(bestX.toFixed(2)),
    z: Number(bestZ.toFixed(2)),
  };
}

function createZonePadTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Radial holographic energy fill
  const grad = ctx.createRadialGradient(half, half, 20, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(0.92, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  // Concentric radar rings + tactical crosshairs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 4;
  for (const r of [half * 0.36, half * 0.64, half * 0.88]) {
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(half + Math.cos(a) * (half * 0.24), half + Math.sin(a) * (half * 0.24));
    ctx.lineTo(half + Math.cos(a) * (half * 0.92), half + Math.sin(a) * (half * 0.92));
    ctx.stroke();
  }

  // Crown emblem in the center of the zone
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.moveTo(half - 44, half + 26);
  ctx.lineTo(half - 52, half - 22);
  ctx.lineTo(half - 20, half - 2);
  ctx.lineTo(half, half - 36);
  ctx.lineTo(half + 20, half - 2);
  ctx.lineTo(half + 52, half - 22);
  ctx.lineTo(half + 44, half + 26);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D Holographic Neon Capture Zone + Next-Zone Ghost Beacon for SKYKING mode.
 * Zero per-frame allocations; dynamically shifts color between Cyan (uncaptured),
 * Holder's Neon Color / Cyber Yellow (held), and pulsing Hot Magenta (contested).
 */
export class SkykingZoneVisual {
  public readonly group = new THREE.Group();

  private activeGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private pylonRingGroup = new THREE.Group();

  private ringMat: THREE.MeshStandardMaterial;
  private padMat: THREE.MeshBasicMaterial;
  private beamMat: THREE.ShaderMaterial;
  private previewRingMat: THREE.MeshBasicMaterial;
  private previewBeamMat: THREE.MeshBasicMaterial;

  private padTex: THREE.CanvasTexture;
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private targetColor = new THREE.Color(0x00f0ff);
  private currentColor = new THREE.Color(0x00f0ff);
  private emissiveMultiplier = 1.0;

  constructor(scene: THREE.Scene) {
    this.padTex = createZonePadTexture();

    // 1. Active Holographic Capture Zone
    const r = SKYKING_ZONE_RADIUS;

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(r, 0.24, 10, 48));
    ringGeo.rotateX(Math.PI / 2);
    this.ringMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 2.35,
        roughness: 0.16,
        metalness: 0.7,
      })
    );
    const mainRing = new THREE.Mesh(ringGeo, this.ringMat);
    mainRing.position.y = 0.22;
    this.activeGroup.add(mainRing);

    const padGeo = this.trackGeo(new THREE.CircleGeometry(r * 0.99, 40));
    padGeo.rotateX(-Math.PI / 2);
    this.padMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        map: this.padTex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const padMesh = new THREE.Mesh(padGeo, this.padMat);
    padMesh.position.y = 0.08;
    this.activeGroup.add(padMesh);

    // Tall vertical holographic sky-beam (fades upward with animated scanlines)
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(r * 0.96, r * 0.98, 22, 36, 1, true));
    beamGeo.translate(0, 11, 0);
    this.beamMat = this.trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0x00f0ff) },
          uTime: { value: 0 },
          uIntensity: { value: 1.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uTime;
          uniform float uIntensity;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float vFade = pow(1.0 - vUv.y, 2.25);
            float baseGlow = smoothstep(0.28, 0.0, vUv.y);
            float scan = 0.72 + 0.28 * sin(vUv.y * 42.0 - uTime * 6.5);
            float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.45);
            float alpha = (vFade * 0.34 + baseGlow * 0.28) * (0.45 + edge * 0.85) * scan * uIntensity;
            gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.72));
          }
        `,
      })
    );
    const beamMesh = new THREE.Mesh(beamGeo, this.beamMat);
    beamMesh.position.y = 0.05;
    this.activeGroup.add(beamMesh);

    // 6 Orbiting holographic perimeter chevrons around the zone rim
    const pylonGeo = this.trackGeo(new THREE.OctahedronGeometry(0.42, 0));
    pylonGeo.scale(0.65, 1.85, 0.65);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pylon = new THREE.Mesh(pylonGeo, this.ringMat);
      pylon.position.set(Math.cos(a) * r, 1.2, Math.sin(a) * r);
      this.pylonRingGroup.add(pylon);
    }
    this.activeGroup.add(this.pylonRingGroup);

    // 2. Next-Zone Preview Ghost Beacon (visible in final 4.5s before shift)
    const previewRingGeo = this.trackGeo(new THREE.RingGeometry(r * 0.92, r * 1.02, 36));
    previewRingGeo.rotateX(-Math.PI / 2);
    this.previewRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcee0a,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const previewRing = new THREE.Mesh(previewRingGeo, this.previewRingMat);
    previewRing.position.y = 0.11;
    this.previewGroup.add(previewRing);

    const previewBeamGeo = this.trackGeo(new THREE.CylinderGeometry(0.4, 0.9, 18, 12, 1, true));
    previewBeamGeo.translate(0, 9, 0);
    this.previewBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfcee0a,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const previewBeam = new THREE.Mesh(previewBeamGeo, this.previewBeamMat);
    this.previewGroup.add(previewBeam);
    this.previewGroup.visible = false;

    this.group.add(this.activeGroup, this.previewGroup);
    this.group.visible = false;
    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public setEmissiveMultiplier(mult: number): void {
    this.emissiveMultiplier = Math.max(0.35, Math.min(2.0, mult));
    this.beamMat.uniforms.uIntensity.value = Math.min(1.5, 0.65 + this.emissiveMultiplier * 0.35);
  }

  public update(
    elapsedSec: number,
    zone: SkykingZoneState | null,
    nowEpoch: number,
    holderColorHex?: string
  ): void {
    if (!this.group.visible || !zone) {
      this.activeGroup.visible = false;
      this.previewGroup.visible = false;
      return;
    }

    this.activeGroup.visible = true;
    this.activeGroup.position.set(zone.x, 0, zone.z);
    const radiusScale = zone.radius / SKYKING_ZONE_RADIUS;
    this.activeGroup.scale.set(radiusScale, 1, radiusScale);

    // Dynamic zone state coloring: Contested (Hot Magenta) > Held (Holder Neon / Cyber Yellow) > Uncaptured (Electric Cyan)
    if (zone.contested) {
      this.targetColor.setHex(0xff0055);
    } else if (zone.holderId && holderColorHex) {
      this.targetColor.set(resolveNeonHex(holderColorHex, elapsedSec, 0.1));
    } else if (zone.holderId) {
      this.targetColor.setHex(0xfcee0a);
    } else {
      this.targetColor.setHex(0x00f0ff);
    }
    this.currentColor.lerp(this.targetColor, 0.14);

    const pulseSpeed = zone.contested ? 11.5 : zone.holderId ? 5.2 : 3.2;
    const pulse = 0.85 + 0.22 * Math.sin(elapsedSec * pulseSpeed);

    this.ringMat.color.copy(this.currentColor);
    this.ringMat.emissive.copy(this.currentColor);
    this.ringMat.emissiveIntensity = (zone.contested ? 2.85 : 2.2) * pulse * this.emissiveMultiplier;
    this.padMat.color.copy(this.currentColor);
    this.padMat.opacity = (zone.contested ? 0.82 : 0.62) * pulse;
    this.beamMat.uniforms.uColor.value.copy(this.currentColor);
    this.beamMat.uniforms.uTime.value = elapsedSec;

    this.pylonRingGroup.rotation.y = elapsedSec * (zone.contested ? 2.4 : 1.05);
    this.pylonRingGroup.position.y = Math.sin(elapsedSec * 3.8) * 0.28;

    // Show next-zone ghost preview in the final 4.5 seconds before rotation!
    const msLeft = zone.rotatesAtEpoch - nowEpoch;
    if (msLeft <= SKYKING_ZONE_PREVIEW_MS && msLeft > 0) {
      this.previewGroup.visible = true;
      this.previewGroup.position.set(zone.nextX, 0, zone.nextZ);
      const blink = 0.4 + 0.6 * Math.abs(Math.sin(elapsedSec * 7.5));
      this.previewRingMat.opacity = 0.25 + blink * 0.55;
      this.previewBeamMat.opacity = 0.12 + blink * 0.24;
      const s = radiusScale * (0.94 + 0.08 * Math.sin(elapsedSec * 6));
      this.previewGroup.scale.set(s, 1, s);
    } else {
      this.previewGroup.visible = false;
    }
  }

  public dispose(): void {
    this.padTex.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.ownedGeos = [];
    this.ownedMats = [];
    this.group.clear();
  }
}
