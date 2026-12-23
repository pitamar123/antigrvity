import * as THREE from 'three';
import { CRAFT_HOVER_HEIGHT } from './constants';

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
  private bobSeed: number;

  public colorHex: string;
  public nickname: string;

  constructor(nickname: string, colorHex: string, isHost = false) {
    this.nickname = nickname;
    this.colorHex = colorHex;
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
    const shieldGeo = new THREE.IcosahedronGeometry(1.58, 2);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x00ffa6,
      transparent: true,
      opacity: 0.28,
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
        opacity: 0.45,
        wireframe: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.shieldMesh.add(shieldWire);
    this.shieldMesh.visible = false;
    this.body.add(this.shieldMesh);

    // Super Boost overdrive golden ring aura
    const auraGeo = new THREE.TorusGeometry(1.42, 0.06, 8, 28);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xffd000,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.superAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.superAuraMesh.rotation.x = Math.PI / 2;
    this.superAuraMesh.visible = false;
    this.body.add(this.superAuraMesh);

    this.root.add(this.body);

    // Floating nametag sprite
    this.nametagSprite = this.createNametagSprite(nickname, colorHex, isHost);
    this.nametagSprite.position.set(0, 2.05, 0);
    this.root.add(this.nametagSprite);
  }

  public setAppearance(nickname: string, colorHex: string, isHost = false): void {
    const colorChanged = this.colorHex !== colorHex;
    const nameChanged = this.nickname !== nickname;

    this.nickname = nickname;
    this.colorHex = colorHex;

    if (colorChanged) {
      const c = new THREE.Color(colorHex);
      this.neonMat.color.copy(c);
      this.neonMat.emissive.copy(c);
      this.thrusterMat.color.copy(c);
      this.underGlowLight.color.copy(c);
    }

    if (colorChanged || nameChanged) {
      this.root.remove(this.nametagSprite);
      (this.nametagSprite.material as THREE.SpriteMaterial).map?.dispose();
      (this.nametagSprite.material as THREE.SpriteMaterial).dispose();
      this.nametagSprite = this.createNametagSprite(nickname, colorHex, isHost);
      this.nametagSprite.position.set(0, 2.05, 0);
      this.root.add(this.nametagSprite);
    }
  }

  public setNametagVisible(visible: boolean): void {
    this.nametagSprite.visible = visible;
  }

  /** Per-craft point lights are very costly in fragment shaders; only enable on high-end quality. */
  public setUnderGlowEnabled(enabled: boolean): void {
    this.underGlowLight.visible = enabled;
  }

  private createNametagSprite(nickname: string, colorHex: string, isHost: boolean): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const displayText = isHost ? `★ ${nickname}` : nickname;
    ctx.font = '700 44px Outfit, system-ui, sans-serif';
    const textWidth = Math.min(440, ctx.measureText(displayText).width);
    const pillW = textWidth + 64;
    const pillH = 74;
    const px = (canvas.width - pillW) / 2;
    const py = (canvas.height - pillH) / 2;

    // Dark translucent pill
    ctx.fillStyle = 'rgba(13, 10, 28, 0.78)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 37);
    ctx.fill();

    // Neon border
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Text
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayText, canvas.width / 2, canvas.height / 2 + 2, 430);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.4, 0.85, 1);
    return sprite;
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
      params.alive && params.y >= CRAFT_HOVER_HEIGHT - 0.35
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
      ? 2.25 * flicker
      : params.boosting
        ? 1.55 * flicker
        : 0.55 * flicker;
    const flameRadius = params.superBoost ? 1.4 : params.boosting ? 1.15 : 0.72;

    this.thrusterLeft.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterRight.scale.set(flameRadius, flameLen, flameRadius);
    this.thrusterMat.color.set(params.superBoost ? '#ffd000' : this.colorHex);
    this.neonMat.emissiveIntensity = params.superBoost ? 2.4 : params.boosting ? 2.0 : 1.45;
    this.underGlowLight.intensity = params.boosting || params.superBoost ? 2.3 : 1.1;

    // Shield bubble animation
    this.shieldMesh.visible = params.shield;
    if (params.shield) {
      this.shieldMesh.rotation.y = params.elapsed * 1.4;
      this.shieldMesh.rotation.x = params.elapsed * 0.7;
      const pulse = 1 + Math.sin(params.elapsed * 9) * 0.035;
      this.shieldMesh.scale.setScalar(pulse);
    }

    // Super boost overdrive ring
    this.superAuraMesh.visible = params.superBoost;
    if (params.superBoost) {
      this.superAuraMesh.rotation.z = params.elapsed * 6.5;
      const s = 1 + Math.sin(params.elapsed * 14) * 0.08;
      this.superAuraMesh.scale.setScalar(s);
    }
  }

  public dispose(): void {
    (this.nametagSprite.material as THREE.SpriteMaterial).map?.dispose();
    (this.nametagSprite.material as THREE.SpriteMaterial).dispose();
  }
}
