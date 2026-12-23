import * as THREE from 'three';
import { CRAFT_HOVER_HEIGHT } from './constants';

export function getDamageColor(damage: number): string {
  if (damage >= 120) return '#ff3355';
  if (damage >= 75) return '#ff7b29';
  if (damage >= 35) return '#ffd000';
  return '#ffffff';
}

export class HoverCraftRig {
  public readonly root = new THREE.Group();
  public readonly body = new THREE.Group();

  private neonMat: THREE.MeshStandardMaterial;
  private thrusterLeft: THREE.Mesh;
  private thrusterRight: THREE.Mesh;
  private thrusterMat: THREE.MeshBasicMaterial;
  private shieldMesh: THREE.Mesh;
  private superAuraMesh: THREE.Mesh;
  private underGlowLight: THREE.PointLight;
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

    const neonColor = new THREE.Color(colorHex);

    this.neonMat = new THREE.MeshStandardMaterial({
      color: neonColor,
      emissive: neonColor,
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.5,
    });

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1c1b30,
      roughness: 0.28,
      metalness: 0.78,
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8e2f7,
      roughness: 0.2,
      metalness: 0.88,
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x0b1124,
      emissive: neonColor,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.95,
    });

    // Outer neon bumper ring (oval/torus hover bumper)
    const bumperGeo = new THREE.TorusGeometry(1.06, 0.145, 12, 28);
    const bumper = new THREE.Mesh(bumperGeo, this.neonMat);
    bumper.rotation.x = Math.PI / 2;
    bumper.scale.set(0.95, 1.12, 0.9);
    bumper.castShadow = true;
    this.body.add(bumper);

    // Lower armored skirt
    const skirtGeo = new THREE.CylinderGeometry(0.95, 1.04, 0.26, 16);
    const skirt = new THREE.Mesh(skirtGeo, hullMat);
    skirt.scale.set(0.95, 1, 1.12);
    skirt.position.y = -0.05;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    this.body.add(skirt);

    // Forward aerodynamic nose wedge (craft faces -Z)
    const noseGeo = new THREE.ConeGeometry(0.68, 1.5, 4);
    const nose = new THREE.Mesh(noseGeo, hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.scale.set(1.15, 0.45, 1.05);
    nose.position.set(0, 0.14, -0.42);
    nose.castShadow = true;
    this.body.add(nose);

    // Sleek cockpit canopy
    const canopyGeo = new THREE.SphereGeometry(0.52, 16, 12);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.scale.set(0.95, 0.68, 1.45);
    canopy.position.set(0, 0.3, -0.05);
    canopy.castShadow = true;
    this.body.add(canopy);

    // Side winglet fins
    const finGeo = new THREE.BoxGeometry(0.18, 0.16, 0.95);
    const leftFin = new THREE.Mesh(finGeo, chromeMat);
    leftFin.position.set(-0.82, 0.16, 0.28);
    leftFin.rotation.z = 0.25;
    leftFin.rotation.y = -0.18;
    leftFin.castShadow = true;
    this.body.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, chromeMat);
    rightFin.position.set(0.82, 0.16, 0.28);
    rightFin.rotation.z = -0.25;
    rightFin.rotation.y = 0.18;
    rightFin.castShadow = true;
    this.body.add(rightFin);

    // Neon accent chevron strip on nose
    const stripeGeo = new THREE.BoxGeometry(0.22, 0.08, 0.82);
    const stripe = new THREE.Mesh(stripeGeo, this.neonMat);
    stripe.position.set(0, 0.28, -0.78);
    stripe.rotation.x = 0.18;
    this.body.add(stripe);

    // Twin rear engine pods
    const podGeo = new THREE.CylinderGeometry(0.19, 0.23, 0.5, 12);
    const leftPod = new THREE.Mesh(podGeo, chromeMat);
    leftPod.rotation.x = Math.PI / 2;
    leftPod.position.set(-0.42, 0.12, 0.92);
    this.body.add(leftPod);

    const rightPod = new THREE.Mesh(podGeo, chromeMat);
    rightPod.rotation.x = Math.PI / 2;
    rightPod.position.set(0.42, 0.12, 0.92);
    this.body.add(rightPod);

    // Dynamic boost flame cones
    this.thrusterMat = new THREE.MeshBasicMaterial({
      color: neonColor,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameGeo = new THREE.ConeGeometry(0.18, 1.0, 10);
    flameGeo.translate(0, -0.5, 0);

    this.thrusterLeft = new THREE.Mesh(flameGeo, this.thrusterMat);
    this.thrusterLeft.rotation.x = -Math.PI / 2;
    this.thrusterLeft.position.set(-0.42, 0.12, 1.15);
    this.body.add(this.thrusterLeft);

    this.thrusterRight = new THREE.Mesh(flameGeo, this.thrusterMat);
    this.thrusterRight.rotation.x = -Math.PI / 2;
    this.thrusterRight.position.set(0.42, 0.12, 1.15);
    this.body.add(this.thrusterRight);

    // Under-glow point light (subtle)
    this.underGlowLight = new THREE.PointLight(neonColor, 1.2, 5.5);
    this.underGlowLight.position.set(0, -0.25, 0);
    this.body.add(this.underGlowLight);

    // Shield energy dome (hidden until active)
    const shieldGeo = new THREE.IcosahedronGeometry(1.62, 2);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x00ffa6,
      transparent: true,
      opacity: 0.34,
      wireframe: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    const shieldWire = new THREE.Mesh(
      shieldGeo,
      new THREE.MeshBasicMaterial({
        color: 0x66ffd9,
        transparent: true,
        opacity: 0.52,
        wireframe: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.shieldMesh.add(shieldWire);
    this.shieldMesh.visible = false;
    this.body.add(this.shieldMesh);

    // Super Boost overdrive golden ring aura
    const auraGeo = new THREE.TorusGeometry(1.48, 0.08, 8, 28);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xffd000,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.superAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.superAuraMesh.rotation.x = Math.PI / 2;
    this.superAuraMesh.visible = false;
    this.body.add(this.superAuraMesh);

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
    this.nametagSprite.scale.set(3.6, 0.9, 1);
    this.nametagSprite.position.set(0, 2.1, 0);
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
      this.neonMat.color.copy(c);
      this.neonMat.emissive.copy(c);
      this.thrusterMat.color.copy(c);
      this.underGlowLight.color.copy(c);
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

  /** Per-craft point lights are very costly in fragment shaders; only enable on high-end quality. */
  public setUnderGlowEnabled(enabled: boolean): void {
    this.underGlowLight.visible = enabled;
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

    // Dark translucent pill
    ctx.fillStyle = 'rgba(13, 10, 28, 0.82)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 37);
    ctx.fill();

    // Neon border
    ctx.strokeStyle = this.colorHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    const cy = canvas.height / 2 + 2;
    if (this.showDamage) {
      const startX = (canvas.width - totalContentW) / 2;
      ctx.font = '700 40px Outfit, system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameText, startX, cy, 280);

      // Smash damage badge
      const badgeX = startX + nameW + 18;
      const dmgColor = getDamageColor(damage);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.beginPath();
      ctx.roundRect(badgeX, py + 11, dmgW, pillH - 22, 18);
      ctx.fill();

      ctx.font = '800 40px Outfit, system-ui, sans-serif';
      ctx.fillStyle = dmgColor;
      ctx.textAlign = 'center';
      ctx.fillText(dmgText, badgeX + dmgW / 2, cy);
    } else {
      ctx.font = '700 44px Outfit, system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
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
    this.root.visible = params.y > -26;

    // Hover bobbing when near ground
    const bob =
      params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35 && params.y <= CRAFT_HOVER_HEIGHT + 0.35
        ? Math.sin(params.elapsed * 4.4 + this.bobSeed) * 0.11
        : 0;
    this.body.position.y = bob;

    this.body.rotation.order = 'YXZ';
    this.body.rotation.y = params.yaw;
    this.body.rotation.x = params.pitch;
    this.body.rotation.z = params.roll;

    // Thruster flame scaling
    const flicker = 0.85 + Math.sin(params.elapsed * 46 + this.bobSeed) * 0.22;
    const flameLen = params.superBoost
      ? 2.45 * flicker
      : params.boosting
        ? 1.55 * flicker
        : 0.55 * flicker;
    const flameRadius = params.superBoost ? 1.5 : params.boosting ? 1.15 : 0.72;

    this.thrusterLeft.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterRight.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterMat.color.set(params.superBoost ? '#ffd000' : this.colorHex);
    this.neonMat.emissiveIntensity = params.superBoost ? 2.6 : params.boosting ? 2.0 : 1.45;
    this.underGlowLight.intensity = params.boosting || params.superBoost ? 2.4 : 1.1;

    // Shield bubble animation
    this.shieldMesh.visible = params.shield;
    if (params.shield) {
      this.shieldMesh.rotation.y = params.elapsed * 1.6;
      this.shieldMesh.rotation.x = params.elapsed * 0.8;
      const pulse = 1 + Math.sin(params.elapsed * 10) * 0.04;
      this.shieldMesh.scale.setScalar(pulse);
    }

    // Super boost overdrive ring
    this.superAuraMesh.visible = params.superBoost;
    if (params.superBoost) {
      this.superAuraMesh.rotation.z = params.elapsed * 7.5;
      const s = 1 + Math.sin(params.elapsed * 14) * 0.09;
      this.superAuraMesh.scale.setScalar(s);
    }
  }

  public dispose(): void {
    this.nametagTex.dispose();
    (this.nametagSprite.material as THREE.SpriteMaterial).dispose();
  }
}
