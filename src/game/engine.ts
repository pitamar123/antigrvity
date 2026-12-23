import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import type {
  CraftKinematics,
  EliminationEvent,
  HudSnapshot,
  MapId,
  MatchPhase,
  PlayerProfile,
  PowerUpOrb,
  PowerUpType,
  QualityTier,
  ScoreRow,
} from '../types/game';
import type { GameNetEvent, PosePacket, SharedMatchState } from '../types/net';
import { RemoteInterpolator } from '../net/interpolator';
import { HexArena } from './arena';
import { SoundEngine } from './audio';
import { BotBrain } from './bots';
import {
  ANCHOR_DURATION_MS,
  ARENA_RINGS,
  BOT_ROSTER,
  COUNTDOWN_SECONDS,
  CRAFT_HOVER_HEIGHT,
  HEAVY_ARMOR_DURATION_MS,
  HIT_ATTRIBUTION_WINDOW_MS,
  MAX_ACTIVE_POWERUPS,
  POSE_BROADCAST_INTERVAL_MS,
  POWERUP_META,
  POWERUP_PICKUP_RADIUS,
  POWERUP_SPAWN_INTERVAL_MS,
  SHIELD_DURATION_MS,
  SHOCKWAVE_DAMAGE,
  SHOCKWAVE_FORCE,
  SHOCKWAVE_RADIUS,
  SHRINK_INITIAL_DELAY_MS,
  SHRINK_INTERVAL_MS,
  SUPER_BOOST_DURATION_MS,
  TILE_WARNING_DURATION_MS,
} from './constants';
import { HoverCraftRig } from './craft';
import { InputController } from './input';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, pickRandomMapId } from './maps';
import { ParticleSystem } from './particles';
import {
  applyAnchorPull,
  applySmashHit,
  createCraftKinematics,
  isAnchorActive,
  isHeavyArmorActive,
  isRecoveryReady,
  isShieldActive,
  isSuperBoostActive,
  resolveCollisionOnVictim,
  resolveSoloPairCollision,
  stepCraftKinematics,
} from './physics';
import {
  animatePowerUpArtifact,
  createPowerUpArtifact,
  type PowerUpArtifactVisual,
} from './powerups';
import { SkyboxEnvironment } from './skybox';

export type { QualityTier };

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSendPose: (pose: PosePacket) => void;
  onSendEvent: (evt: GameNetEvent) => void;
  onHostUpdateMatch: (next: SharedMatchState) => void;
  onMuteChanged: (muted: boolean) => void;
}

const FIXED_DT = 1 / 60;
const POWERUP_TYPES: PowerUpType[] = [
  'shockwave',
  'super_boost',
  'shield',
  'heavy_armor',
  'anchor',
];

export class SkycrashEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private skybox: SkyboxEnvironment;
  private arena: HexArena;
  private particles: ParticleSystem;
  public readonly audio: SoundEngine;
  private input: InputController;
  private interpolator = new RemoteInterpolator();
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private accumulator = 0;
  private elapsedSec = 0;
  private lastHudEmit = 0;
  private lastPoseBroadcast = 0;
  private lastLocalRemoteHitAt = new Map<string, number>();
  private pendingOrbClaims = new Map<string, number>();
  private clockOffsetMs = 0;

  // Mode, Map & Match State
  private mode: 'lobby' | 'solo' | 'multiplayer' = 'lobby';
  private phase: MatchPhase = 'lobby';
  private localPlayerId = 'local';
  private isHost = true;
  private activeMapId: MapId = DEFAULT_LOBBY_MAP_ID;
  private lastMatchMapId: MapId | null = null;

  // Lobby showcase craft
  private previewRig: HoverCraftRig;

  // Active match actors
  private profiles = new Map<string, PlayerProfile>();
  private crafts = new Map<string, CraftKinematics>();
  private rigs = new Map<string, HoverCraftRig>();
  private bots = new Map<string, BotBrain>();
  private orbVisuals = new Map<string, PowerUpArtifactVisual>();
  private activeOrbs: PowerUpOrb[] = [];

  // Match timing & scoring
  private currentRoundId = -1;
  private matchStartEpoch = 0;
  private lastCountdownBeep = -1;
  private nextShrinkAtEpoch = 0;
  private currentShrinkRing = ARENA_RINGS;
  private nextPowerUpAtEpoch = 0;
  private shrinkWarningText: string | null = null;
  private killFeed: EliminationEvent[] = [];
  private eliminatedOrder: string[] = [];
  private killCounts = new Map<string, number>();
  private soloTotalWins = new Map<string, number>();
  private winnerId: string | null = null;
  private scoreboard: ScoreRow[] = [];
  private sharedMatchState: SharedMatchState | null = null;
  private livePlayerIds = new Set<string>();
  private localElimSent = false;

  // Camera state (reusable scratch vectors for zero per-frame allocations)
  private camPos = new THREE.Vector3(0, 14, 24);
  private camLook = new THREE.Vector3(0, 0, 0);
  private desiredCamPos = new THREE.Vector3();
  private desiredCamLook = new THREE.Vector3();
  private shakeTrauma = 0;
  private currentFov = 60;
  private lowPower = false;
  private quality: QualityTier = 'high';
  private adaptiveQuality = true;
  private perfFrames = 0;
  private perfAccum = 0;
  private perfWarmup = 0;
  private currentFps = 60;
  private fpsFrames = 0;
  private fpsLastSample = performance.now();
  private spectateTargetId: string | null = null; // null = wide arena overview

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialQuality?: QualityTier) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 460);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.lowPower = window.matchMedia('(pointer: coarse)').matches;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    // Soft PCF is noticeably more expensive; use basic PCF on touch devices
    this.renderer.shadowMap.type = this.lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    container.appendChild(this.renderer.domElement);

    // Half-resolution selective bloom (only true emissives glow)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, w >> 1), Math.max(1, h >> 1)),
      0.32,
      0.46,
      0.86
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    const lobbyMap = getMapDefinition(DEFAULT_LOBBY_MAP_ID);
    this.skybox = new SkyboxEnvironment(this.scene, this.lowPower, this.renderer, lobbyMap);
    this.arena = new HexArena(this.scene, lobbyMap);
    this.particles = new ParticleSystem(this.scene);
    this.audio = new SoundEngine();

    this.input = new InputController({
      onMuteToggle: () => {
        const muted = this.audio.toggleMute();
        this.callbacks.onMuteChanged(muted);
      },
      onSpectateNext: () => {
        if (this.phase === 'playing') {
          this.cycleSpectatorTarget(1);
        }
      },
    });

    // Lobby preview craft hovering at center (scaled slightly for showcase detail)
    this.previewRig = new HoverCraftRig('Pilot', '#14b8d4', false, false, lobbyMap.craftStyle);
    this.previewRig.root.position.set(0, CRAFT_HOVER_HEIGHT + 0.45, 0);
    this.previewRig.root.scale.setScalar(1.32);
    this.scene.add(this.previewRig.root);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Pick starting quality tier (URL override > persisted user choice > device default)
    const forced = new URLSearchParams(window.location.search).get('quality');
    let startTier: QualityTier = 'high';
    if (forced === 'low' || forced === 'medium' || forced === 'high') {
      startTier = forced;
      this.adaptiveQuality = false;
    } else if (initialQuality) {
      startTier = initialQuality;
      this.adaptiveQuality = false;
    } else if (this.lowPower) {
      const cores = navigator.hardwareConcurrency || 8;
      startTier = cores <= 4 ? 'low' : 'medium';
    }
    this.applyQuality(startTier);

    this.lastFrameTime = performance.now();
    this.fpsLastSample = this.lastFrameTime;
    this.loop();
  }

  public getQuality(): QualityTier {
    return this.quality;
  }

  public setQuality(tier: QualityTier, userChosen = true): void {
    if (userChosen) {
      this.adaptiveQuality = false;
    }
    this.applyQuality(tier);
  }

  public setClockOffset(offsetMs: number): void {
    this.clockOffsetMs = offsetMs;
  }

  private epochNow(): number {
    return this.mode === 'multiplayer' && !this.isHost
      ? Date.now() + this.clockOffsetMs
      : Date.now();
  }

  /** Switches the entire 3D world, skybox, lighting, fog, and instanced tile theme cleanly. */
  private applyMap(mapId: MapId): void {
    const def = getMapDefinition(mapId);
    if (this.activeMapId === def.id) return;
    this.activeMapId = def.id;
    this.skybox.setMap(def);
    this.arena.applyMapTheme(def);
    // Keep shadow tier in sync after skybox light update
    this.skybox.setShadowQuality(
      this.quality === 'high' ? 1024 : this.quality === 'medium' ? 512 : 0
    );
  }

  /** Quality tiers: high = full effects (DPR capped 1.5), medium = cheaper pixels/shadows, low = direct render (no bloom/shadows). */
  private applyQuality(tier: QualityTier): void {
    this.quality = tier;
    const dpr = window.devicePixelRatio || 1;
    const cap = tier === 'high' ? 1.5 : tier === 'medium' ? 1.0 : this.lowPower ? 0.9 : 1.0;
    const ratio = Math.min(dpr, cap);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);

    this.skybox.setShadowQuality(tier === 'high' ? 1024 : tier === 'medium' ? 512 : 0);
    this.arena.setUndersideVisible(tier === 'high');

    const glow = tier !== 'low';
    this.previewRig.setUnderGlowEnabled(glow);
    for (const rig of this.rigs.values()) rig.setUnderGlowEnabled(glow);

    this.perfFrames = 0;
    this.perfAccum = 0;
    this.perfWarmup = 120;
    this.handleResize();
  }

  /** Steps quality down when the average frame time stays too high. Never steps back up (avoids flip-flopping). */
  private monitorPerformance(frameMs: number): void {
    if (!this.adaptiveQuality || this.quality === 'low') return;
    if (frameMs > 250) return; // tab switch / one-off hitch
    if (this.perfWarmup > 0) {
      this.perfWarmup--;
      return;
    }
    this.perfAccum += frameMs;
    this.perfFrames++;
    if (this.perfFrames >= 60) {
      const avg = this.perfAccum / this.perfFrames;
      this.perfFrames = 0;
      this.perfAccum = 0;
      if (avg > 26) {
        this.applyQuality(this.quality === 'high' ? 'medium' : 'low');
      }
    }
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }

  /** Wider vertical FOV on portrait screens so the arena stays visible. */
  private getBaseFov(): number {
    const aspect = this.camera.aspect;
    return aspect < 1 ? 60 + (1 - aspect) * 45 : 60;
  }

  public setTouchStick(x: number, y: number): void {
    this.input.setTouchStick(x, y);
  }

  public setTouchBoost(active: boolean): void {
    this.input.setTouchBoost(active);
  }

  public triggerTouchPowerUp(): void {
    this.input.triggerPowerUp();
  }

  public setLobbyPreview(nickname: string, color: string): void {
    this.previewRig.setAppearance(nickname || 'Pilot', color, false);
  }

  public returnToLobby(): void {
    this.mode = 'lobby';
    this.phase = 'lobby';
    this.currentRoundId = -1;
    this.sharedMatchState = null;
    this.input.setEnabled(false);
    this.audio.setBoostActive(false);
    this.clearMatchActors();
    this.applyMap(DEFAULT_LOBBY_MAP_ID);
    this.arena.reset();
    this.previewRig.root.visible = true;
    this.emitHudNow();
  }

  public startSoloMatch(nickname: string, color: string, botCount = 7): void {
    this.audio.unlock();
    this.mode = 'solo';
    this.isHost = true;
    this.localPlayerId = 'local';
    this.previewRig.root.visible = false;
    this.clearMatchActors();

    // Pick a fresh random map (no back-to-back repeats; honors ?map=<id> for testing)
    const nextMap = pickRandomMapId(this.lastMatchMapId);
    this.lastMatchMapId = nextMap;
    this.applyMap(nextMap);
    this.arena.reset();

    const players: PlayerProfile[] = [
      { id: 'local', nickname: nickname || 'You', color, joinedAt: 0, isHost: true },
    ];

    const availableBots = BOT_ROSTER.filter(
      (b) => b.color.toLowerCase() !== color.toLowerCase()
    );
    for (let i = 0; i < botCount; i++) {
      const b = availableBots[i % availableBots.length] ?? BOT_ROSTER[i % BOT_ROSTER.length];
      players.push({
        id: `bot-${i + 1}`,
        nickname: b.nickname,
        color: b.color,
        joinedAt: i + 1,
        isBot: true,
      });
    }

    this.setupRoundActors(players, players.map((p) => p.id));

    const now = Date.now();
    this.phase = 'countdown';
    this.matchStartEpoch = now + COUNTDOWN_SECONDS * 1000;
    this.lastCountdownBeep = -1;
    this.currentShrinkRing = ARENA_RINGS;
    this.nextShrinkAtEpoch = this.matchStartEpoch + SHRINK_INITIAL_DELAY_MS;
    this.nextPowerUpAtEpoch = this.matchStartEpoch + 2200;
    this.shrinkWarningText = null;
    this.killFeed = [];
    this.eliminatedOrder = [];
    this.killCounts.clear();
    this.winnerId = null;
    this.scoreboard = [];
    this.spectateTargetId = null;
    this.localElimSent = false;

    this.input.setEnabled(true);
    this.snapCameraBehindLocal();
    this.emitHudNow();
  }

  public syncMultiplayerState(
    players: PlayerProfile[],
    selfId: string,
    isHost: boolean,
    matchState: SharedMatchState | null
  ): void {
    this.localPlayerId = selfId;
    this.isHost = isHost;
    this.sharedMatchState = matchState;
    this.livePlayerIds = new Set(players.map((p) => p.id));

    if (!matchState || matchState.phase === 'lobby') {
      if (this.mode === 'multiplayer' && this.phase !== 'lobby') {
        this.returnToLobby();
      }
      return;
    }

    this.mode = 'multiplayer';
    this.previewRig.root.visible = false;

    // Detect brand new round
    if (matchState.roundId !== this.currentRoundId) {
      this.currentRoundId = matchState.roundId;
      this.clearMatchActors();
      // Sync host-selected map BEFORE building actors so every craft transforms to the map's vehicle model!
      this.applyMap(matchState.mapId ?? DEFAULT_LOBBY_MAP_ID);
      this.lastMatchMapId = this.activeMapId;
      this.arena.reset();
      this.interpolator.clear();
      this.lastLocalRemoteHitAt.clear();
      this.pendingOrbClaims.clear();

      this.setupRoundActors(players, matchState.spawnOrder, true);
      this.matchStartEpoch = matchState.matchStartEpoch;
      this.lastCountdownBeep = -1;
      this.currentShrinkRing = matchState.shrinkRingIndex;
      this.nextShrinkAtEpoch = matchState.matchStartEpoch + SHRINK_INITIAL_DELAY_MS;
      this.nextPowerUpAtEpoch = matchState.matchStartEpoch + 2200;
      this.shrinkWarningText = null;
      this.killFeed = [];
      this.eliminatedOrder = [...matchState.eliminatedIds];
      this.killCounts = new Map(Object.entries(matchState.killCounts));
      this.winnerId = matchState.winnerId;
      this.scoreboard = matchState.scoreboard;
      this.spectateTargetId = null;
      this.localElimSent = false;

      this.input.setEnabled(true);
      this.snapCameraBehindLocal();
    } else {
      // Update profiles (e.g., host badge migration)
      for (const p of players) {
        this.profiles.set(p.id, p);
        const rig = this.rigs.get(p.id);
        if (rig) {
          rig.setAppearance(p.nickname, p.color, p.isHost);
        }
      }
    }

    const prevPhase = this.phase;
    this.phase = matchState.phase;
    this.matchStartEpoch = matchState.matchStartEpoch;
    this.currentShrinkRing = matchState.shrinkRingIndex;
    this.eliminatedOrder = [...matchState.eliminatedIds];
    this.killCounts = new Map(Object.entries(matchState.killCounts));
    this.winnerId = matchState.winnerId;
    this.scoreboard = matchState.scoreboard;

    // Apply authoritative tile drops
    this.arena.applyDropSchedule(matchState.tileDrops);

    // Sync power-up orbs
    this.syncOrbVisuals(matchState.powerUps);

    // Mark eliminated crafts as not alive
    for (const elimId of matchState.eliminatedIds) {
      const craft = this.crafts.get(elimId);
      if (craft && craft.alive && elimId !== this.localPlayerId) {
        craft.alive = false;
      }
    }

    if (prevPhase !== 'gameover' && this.phase === 'gameover') {
      this.audio.setBoostActive(false);
      this.audio.playVictory();
    }

    this.emitHudNow();
  }

  public receiveRemotePose(playerId: string, pose: PosePacket): void {
    if (playerId === this.localPlayerId) return;
    this.interpolator.push(playerId, pose, performance.now());
  }

  public receiveNetEvent(event: GameNetEvent, fromId: string): void {
    const nowPerf = performance.now();

    if (event.kind === 'impulse') {
      if (event.targetId === this.localPlayerId) {
        const local = this.crafts.get(this.localPlayerId);
        if (local && local.alive) {
          const mag = Math.hypot(event.ix, event.iz);
          if (mag > 0.01) {
            const hit = applySmashHit(
              local,
              event.ix,
              event.iz,
              mag,
              event.damage ?? 10,
              event.fromId,
              nowPerf
            );
            const attackerColor = this.profiles.get(event.fromId)?.color ?? '#ffffff';
            const localColor = this.profiles.get(this.localPlayerId)?.color ?? '#00f5ff';
            if (hit.blocked) {
              this.audio.playShieldActivate();
              this.particles.emitCollisionSparks(local.x, local.y, local.z, '#00ffa6', attackerColor, 0.9);
            } else {
              this.shakeTrauma = Math.min(1, this.shakeTrauma + Math.min(0.9, event.intensity * 0.65));
              this.audio.playCollision(event.intensity);
              this.particles.emitCollisionSparks(local.x, local.y, local.z, localColor, attackerColor, event.intensity);
            }
          }
        }
      }
    } else if (event.kind === 'shockwave_fx') {
      const radius = event.radius || SHOCKWAVE_RADIUS;
      this.particles.spawnShockwaveRing(event.x, event.y, event.z, '#00f5ff', radius);
      this.particles.spawnShockwaveRing(event.x, event.y + 0.15, event.z, '#ffffff', radius * 0.65);
      this.audio.playShockwave();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);

      // Apply authoritative radial Shockwave hit to local craft if in range
      if (event.fromId !== this.localPlayerId) {
        const local = this.crafts.get(this.localPlayerId);
        if (local && local.alive) {
          this.applyShockwaveToCraft(local, event.fromId, event.x, event.z, radius, nowPerf);
        }
      }
    } else if (event.kind === 'pickup_claim') {
      // Host validates and grants the orb exclusively to the first claimant
      if (this.isHost && this.sharedMatchState) {
        const idx = this.sharedMatchState.powerUps.findIndex((o) => o.id === event.orbId);
        if (idx !== -1) {
          const orb = this.sharedMatchState.powerUps[idx];
          this.particles.emitPickupBurst(orb.x, 1.1, orb.z, POWERUP_META[orb.type].color);
          const nextOrbs = this.sharedMatchState.powerUps.filter((o) => o.id !== event.orbId);
          this.publishHostState({ ...this.sharedMatchState, powerUps: nextOrbs });
          this.callbacks.onSendEvent({
            kind: 'pickup_granted',
            orbId: orb.id,
            type: orb.type,
            playerId: event.playerId,
          });
        }
      }
    } else if (event.kind === 'pickup_granted') {
      this.pendingOrbClaims.delete(event.orbId);
      if (event.playerId === this.localPlayerId) {
        const local = this.crafts.get(this.localPlayerId);
        if (local && local.alive && !local.heldPowerUp) {
          local.heldPowerUp = event.type;
          this.audio.playPowerUpPickup();
          this.particles.emitPickupBurst(local.x, local.y + 0.4, local.z, POWERUP_META[event.type].color);
        }
      }
    } else if (event.kind === 'eliminated') {
      const victimId = event.victimId || fromId;
      this.recordEliminationVisual(victimId, event.killerId);
      if (this.isHost && this.sharedMatchState) {
        this.hostRegisterElimination(victimId, event.killerId);
      }
    }
  }

  public cycleSpectatorTarget(dir: 1 | -1 | 0 = 1): void {
    const living = Array.from(this.crafts.values())
      .filter((c) => c.alive)
      .map((c) => c.id);

    if (living.length === 0 || dir === 0) {
      this.spectateTargetId = null;
      this.emitHudNow();
      return;
    }

    if (this.spectateTargetId === null) {
      this.spectateTargetId = dir > 0 ? living[0] : living[living.length - 1];
    } else {
      const idx = living.indexOf(this.spectateTargetId);
      if (idx === -1) {
        this.spectateTargetId = living[0];
      } else {
        const nextIdx = idx + dir;
        if (nextIdx < 0 || nextIdx >= living.length) {
          this.spectateTargetId = null; // back to wide arena overview
        } else {
          this.spectateTargetId = living[nextIdx];
        }
      }
    }
    this.emitHudNow();
  }

  private setupRoundActors(
    players: PlayerProfile[],
    spawnOrder: string[],
    strict = false
  ): void {
    const profileMap = new Map(players.map((p) => [p.id, p]));
    const orderedIds = spawnOrder.filter((id) => profileMap.has(id));
    if (!strict) {
      for (const p of players) {
        if (!orderedIds.includes(p.id)) orderedIds.push(p.id);
      }
    }
    // Keep profiles for everyone (including late joiners) for scoreboard / kill feed lookups
    for (const p of players) {
      this.profiles.set(p.id, p);
    }

    const spawns = this.arena.getSpawnPoints(orderedIds.length);
    const mapDef = getMapDefinition(this.activeMapId);

    orderedIds.forEach((id, idx) => {
      const profile = profileMap.get(id)!;
      const sp = spawns[idx % spawns.length];
      this.profiles.set(id, profile);

      const craft = createCraftKinematics(id, sp.x, sp.z, sp.yaw);
      this.crafts.set(id, craft);

      const rig = new HoverCraftRig(
        profile.nickname,
        profile.color,
        Boolean(profile.isHost),
        true,
        mapDef.craftStyle
      );
      rig.setNametagVisible(id !== this.localPlayerId);
      rig.updateVisuals({
        x: craft.x,
        y: craft.y,
        z: craft.z,
        yaw: craft.yaw,
        pitch: 0,
        roll: 0,
        boosting: false,
        superBoost: false,
        shield: false,
        heavyArmor: false,
        anchor: false,
        alive: true,
        elapsed: 0,
      });
      this.scene.add(rig.root);
      rig.setUnderGlowEnabled(this.quality !== 'low');
      this.rigs.set(id, rig);

      if (profile.isBot) {
        this.bots.set(id, new BotBrain((idx + 1) * 0.37));
      }
    });
  }

  private clearMatchActors(): void {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.rigs.clear();
    this.crafts.clear();
    this.profiles.clear();
    this.bots.clear();
    this.syncOrbVisuals([]);
  }

  private syncOrbVisuals(orbs: PowerUpOrb[]): void {
    this.activeOrbs = orbs;
    const validIds = new Set(orbs.map((o) => o.id));

    // Remove & dispose collected/stale orbs
    for (const [id, vis] of this.orbVisuals.entries()) {
      if (!validIds.has(id)) {
        this.scene.remove(vis.group);
        vis.dispose();
        this.orbVisuals.delete(id);
      }
    }

    // Add newly spawned bespoke 3D power-up artifacts
    for (const orb of orbs) {
      if (this.orbVisuals.has(orb.id)) continue;
      const vis = createPowerUpArtifact(orb);
      this.scene.add(vis.group);
      this.orbVisuals.set(orb.id, vis);
    }
  }

  private snapCameraBehindLocal(): void {
    const local = this.crafts.get(this.localPlayerId);
    if (!local) return;
    const bx = Math.sin(local.yaw);
    const bz = Math.cos(local.yaw);
    this.camPos.set(local.x + bx * 11.5, local.y + 6.4, local.z + bz * 11.5);
    this.camLook.set(local.x - bx * 4, local.y + 0.5, local.z - bz * 4);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private loop = (): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const nowPerf = performance.now();
    const frameMs = nowPerf - this.lastFrameTime;
    const rawDt = Math.min(0.05, frameMs / 1000);
    this.lastFrameTime = nowPerf;
    this.monitorPerformance(frameMs);
    this.elapsedSec += rawDt;

    // Sample live FPS every ~400ms
    this.fpsFrames++;
    const fpsElapsed = nowPerf - this.fpsLastSample;
    if (fpsElapsed >= 400) {
      this.currentFps = Math.min(240, Math.max(1, Math.round((this.fpsFrames * 1000) / fpsElapsed)));
      this.fpsFrames = 0;
      this.fpsLastSample = nowPerf;
    }

    this.accumulator += rawDt;
    const syncedEpoch = this.epochNow();
    while (this.accumulator >= FIXED_DT) {
      this.fixedUpdate(FIXED_DT, nowPerf, syncedEpoch);
      this.accumulator -= FIXED_DT;
    }

    this.renderUpdate(rawDt, nowPerf, syncedEpoch);
    if (this.quality === 'low') {
      // Skip post-processing entirely (tone mapping is applied by the renderer directly)
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    if (nowPerf - this.lastHudEmit > (this.quality === 'high' ? 65 : 100)) {
      this.lastHudEmit = nowPerf;
      this.emitHudNow();
    }
  };

  private fixedUpdate(dt: number, nowPerf: number, nowEpoch: number): void {
    if (this.mode === 'lobby') {
      return;
    }

    // Countdown tick & audio
    if (this.phase === 'countdown') {
      const remainingMs = this.matchStartEpoch - nowEpoch;
      const countNum = Math.ceil(remainingMs / 1000);
      if (countNum >= 1 && countNum <= 3 && countNum !== this.lastCountdownBeep) {
        this.lastCountdownBeep = countNum;
        this.audio.playCountdownBeep(false);
      }
      if (remainingMs <= 0) {
        if (this.lastCountdownBeep !== 0) {
          this.lastCountdownBeep = 0;
          this.audio.playCountdownBeep(true);
        }
        if (this.mode === 'solo') {
          this.phase = 'playing';
        } else if (this.mode === 'multiplayer' && this.isHost && this.sharedMatchState) {
          this.phase = 'playing';
          this.publishHostState({ ...this.sharedMatchState, phase: 'playing' });
        }
      }
    }

    const allowControls = this.phase === 'playing';
    const localInput = this.input.sample();
    const localCraft = this.crafts.get(this.localPlayerId);

    // Step local craft
    if (localCraft) {
      if (allowControls && localInput.usePowerUp && localCraft.alive && localCraft.heldPowerUp) {
        this.activatePowerUp(localCraft, nowPerf);
      }

      const res = stepCraftKinematics(localCraft, localInput, this.arena, dt, nowPerf, allowControls);
      if (res.recoveryTriggered) {
        this.audio.playPowerUpPickup();
        this.particles.emitPickupBurst(localCraft.x, localCraft.y + 0.1, localCraft.z, '#38e8ff');
        this.particles.spawnShockwaveRing(localCraft.x, localCraft.y, localCraft.z, '#38e8ff', 3.6);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      }
      this.audio.setBoostActive(
        allowControls && localCraft.alive && localCraft.boosting,
        isSuperBoostActive(localCraft, nowPerf)
      );

      if (res.eliminatedNow) {
        this.handleLocalEliminated(localCraft, nowPerf);
      }
    }

    // Step bots in Solo mode
    if (this.mode === 'solo') {
      const allCrafts = Array.from(this.crafts.values());
      for (const [id, brain] of this.bots.entries()) {
        const bot = this.crafts.get(id);
        if (!bot) continue;
        const botInput = brain.computeInput(bot, allCrafts, this.activeOrbs, this.arena, nowPerf);
        if (allowControls && botInput.usePowerUp && bot.alive && bot.heldPowerUp) {
          this.activatePowerUp(bot, nowPerf);
        }
        const res = stepCraftKinematics(bot, botInput, this.arena, dt, nowPerf, allowControls);
        if (res.recoveryTriggered) {
          this.particles.emitPickupBurst(bot.x, bot.y + 0.1, bot.z, '#38e8ff');
        }
        if (res.eliminatedNow) {
          this.soloRegisterElimination(bot, nowPerf);
        }
      }

      // Magnet Anchor pull & pairwise collisions among all crafts in solo
      if (allowControls) {
        for (let i = 0; i < allCrafts.length; i++) {
          const a = allCrafts[i];
          if (a.alive && isAnchorActive(a, nowPerf)) {
            for (let j = 0; j < allCrafts.length; j++) {
              if (i !== j) {
                applyAnchorPull(allCrafts[j], a, dt, nowPerf);
              }
            }
          }
        }

        for (let i = 0; i < allCrafts.length; i++) {
          for (let j = i + 1; j < allCrafts.length; j++) {
            const a = allCrafts[i];
            const b = allCrafts[j];
            const col = resolveSoloPairCollision(a, b, nowPerf);
            if (col.occurred) {
              const colorA = col.shieldClang ? '#00ffa6' : (this.profiles.get(a.id)?.color ?? '#00f5ff');
              const colorB = this.profiles.get(b.id)?.color ?? '#ff6b35';
              this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity);
              if (a.id === this.localPlayerId || b.id === this.localPlayerId) {
                if (col.shieldClang) {
                  this.audio.playShieldActivate();
                } else {
                  this.audio.playCollision(col.intensity);
                }
                this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.65);
              }
            }
          }
        }
      }

      // Solo power-up pickup checks
      if (allowControls) {
        for (const craft of allCrafts) {
          if (!craft.alive || craft.heldPowerUp) continue;
          this.checkPowerUpPickup(craft, nowPerf);
        }
      }

      // Solo arena shrink & power-up spawner
      if (this.phase === 'playing') {
        this.updateSoloDirector(nowEpoch);
      }
    } else if (this.mode === 'multiplayer') {
      // Sample remote players from interpolator
      for (const [id, craft] of this.crafts.entries()) {
        if (id === this.localPlayerId) continue;
        const sampled = this.interpolator.sample(id, nowPerf);
        if (sampled) {
          craft.x = sampled.x;
          craft.y = sampled.y;
          craft.z = sampled.z;
          craft.vx = sampled.vx;
          craft.vy = sampled.vy;
          craft.vz = sampled.vz;
          craft.yaw = sampled.yaw;
          craft.pitch = sampled.pitch;
          craft.roll = sampled.roll;
          craft.boosting = sampled.boost;
          craft.superBoostUntil = sampled.superBoost ? nowPerf + 200 : 0;
          craft.shieldUntil = sampled.shield ? nowPerf + 200 : 0;
          craft.heavyArmorUntil = sampled.heavyArmor ? nowPerf + 200 : 0;
          craft.anchorUntil = sampled.anchor ? nowPerf + 200 : 0;
          craft.alive = sampled.alive && !this.eliminatedOrder.includes(id);
          craft.damage = sampled.damage ?? craft.damage;
        }
      }

      // Victim-centric multiplayer collisions & Magnet Anchor pull onto local craft
      if (allowControls && localCraft && localCraft.alive) {
        for (const [otherId, other] of this.crafts.entries()) {
          if (otherId === this.localPlayerId || !other.alive) continue;

          if (isAnchorActive(other, nowPerf)) {
            applyAnchorPull(localCraft, other, dt, nowPerf);
          }

          const lastHit = this.lastLocalRemoteHitAt.get(otherId) ?? 0;
          if (nowPerf - lastHit <= 120) continue;

          const col = resolveCollisionOnVictim(localCraft, other, nowPerf);
          if (col.occurred) {
            this.lastLocalRemoteHitAt.set(otherId, nowPerf);
            const shieldEvent = col.blockedByShield || col.reflectedByAttackerShield;
            const colorA = shieldEvent
              ? '#00ffa6'
              : (this.profiles.get(this.localPlayerId)?.color ?? '#00f5ff');
            const colorB = this.profiles.get(otherId)?.color ?? '#ff6b35';
            this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity);
            if (shieldEvent) {
              this.audio.playShieldActivate();
            } else {
              this.audio.playCollision(col.intensity);
            }
            if (!col.blockedByShield) {
              this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.65);
            }
          }
        }

        // Local power-up pickup check
        if (!localCraft.heldPowerUp) {
          this.checkPowerUpPickup(localCraft, nowPerf);
        }
      }

      // Broadcast local pose at 20 Hz
      if (localCraft && nowPerf - this.lastPoseBroadcast >= POSE_BROADCAST_INTERVAL_MS) {
        this.lastPoseBroadcast = nowPerf;
        this.callbacks.onSendPose({
          t: nowEpoch,
          x: Number(localCraft.x.toFixed(3)),
          y: Number(localCraft.y.toFixed(3)),
          z: Number(localCraft.z.toFixed(3)),
          vx: Number(localCraft.vx.toFixed(2)),
          vy: Number(localCraft.vy.toFixed(2)),
          vz: Number(localCraft.vz.toFixed(2)),
          yaw: Number(localCraft.yaw.toFixed(3)),
          pitch: Number(localCraft.pitch.toFixed(3)),
          roll: Number(localCraft.roll.toFixed(3)),
          boost: localCraft.boosting,
          superBoost: isSuperBoostActive(localCraft, nowPerf),
          shield: isShieldActive(localCraft, nowPerf),
          heavyArmor: isHeavyArmorActive(localCraft, nowPerf),
          anchor: isAnchorActive(localCraft, nowPerf),
          alive: localCraft.alive,
          damage: Math.round(localCraft.damage),
        });
      }

      // Multiplayer Host director (shrinking tiles & power-up spawns)
      if (this.isHost && this.phase === 'playing' && this.sharedMatchState) {
        this.updateMultiplayerHostDirector(nowEpoch);
      }
    }
  }

  private applyShockwaveToCraft(
    target: CraftKinematics,
    fromId: string,
    originX: number,
    originZ: number,
    radius: number,
    nowPerf: number
  ): void {
    const dx = target.x - originX;
    const dz = target.z - originZ;
    const dist = Math.hypot(dx, dz);
    if (dist > radius || dist < 0.001) return;

    const falloff = 1 - (dist / radius) * 0.45;
    const baseForce = SHOCKWAVE_FORCE * falloff;
    const rawDamage = Math.round(SHOCKWAVE_DAMAGE * (0.65 + 0.35 * falloff));
    const hit = applySmashHit(
      target,
      dx / dist,
      dz / dist,
      baseForce,
      rawDamage,
      fromId,
      nowPerf,
      5.5 * falloff
    );

    if (hit.blocked) {
      this.particles.emitCollisionSparks(target.x, target.y, target.z, '#00ffa6', '#00f5ff', 1.0);
      if (target.id === this.localPlayerId) {
        this.audio.playShieldActivate();
      }
    } else {
      const targetColor = this.profiles.get(target.id)?.color ?? '#ffffff';
      this.particles.emitCollisionSparks(target.x, target.y, target.z, '#00f5ff', targetColor, 1.35);
      if (target.id === this.localPlayerId) {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.85);
        this.audio.playCollision(1.3);
      }
    }
  }

  private activatePowerUp(craft: CraftKinematics, nowPerf: number): void {
    const type = craft.heldPowerUp;
    if (!type) return;
    craft.heldPowerUp = null;

    if (type === 'super_boost') {
      craft.stamina = 100;
      craft.superBoostUntil = nowPerf + SUPER_BOOST_DURATION_MS;
      craft.knockbackUntil = 0; // Break out of knockback hitstun immediately
      const fx = -Math.sin(craft.yaw);
      const fz = -Math.cos(craft.yaw);
      craft.vx += fx * 12;
      craft.vz += fz * 12;
      this.particles.emitPickupBurst(craft.x, craft.y + 0.3, craft.z, '#ffd000');
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#ffd000', 4.5);
      if (craft.id === this.localPlayerId) {
        this.audio.playPowerUpPickup();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
      }
    } else if (type === 'shield') {
      craft.shieldUntil = nowPerf + SHIELD_DURATION_MS;
      craft.knockbackUntil = 0;
      craft.vx *= 0.35;
      craft.vz *= 0.35;
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#00ffa6', 4.0);
      if (craft.id === this.localPlayerId) {
        this.audio.playShieldActivate();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      }
    } else if (type === 'heavy_armor') {
      craft.heavyArmorUntil = nowPerf + HEAVY_ARMOR_DURATION_MS;
      craft.knockbackUntil = 0;
      this.particles.emitPickupBurst(craft.x, craft.y + 0.3, craft.z, '#cbd5e1');
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#e2e8f0', 4.4);
      if (craft.id === this.localPlayerId) {
        this.audio.playShieldActivate();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
      }
    } else if (type === 'anchor') {
      craft.anchorUntil = nowPerf + ANCHOR_DURATION_MS;
      craft.knockbackUntil = 0;
      craft.vx *= 0.22;
      craft.vz *= 0.22;
      this.particles.emitPickupBurst(craft.x, craft.y + 0.3, craft.z, '#c06cff');
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#c06cff', 9.5);
      if (craft.id === this.localPlayerId) {
        this.audio.playShieldActivate();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
      }
    } else if (type === 'shockwave') {
      craft.knockbackUntil = 0;
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#00f5ff', SHOCKWAVE_RADIUS);
      this.particles.spawnShockwaveRing(craft.x, craft.y + 0.15, craft.z, '#ffffff', SHOCKWAVE_RADIUS * 0.65);
      this.particles.emitPickupBurst(craft.x, craft.y + 0.3, craft.z, '#00f5ff');

      if (craft.id === this.localPlayerId) {
        this.audio.playShockwave();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.72);
        if (this.mode === 'multiplayer') {
          this.callbacks.onSendEvent({
            kind: 'shockwave_fx',
            fromId: craft.id,
            x: craft.x,
            y: craft.y,
            z: craft.z,
            radius: SHOCKWAVE_RADIUS,
          });
        }
      }

      if (this.mode === 'solo') {
        for (const other of this.crafts.values()) {
          if (other.id === craft.id || !other.alive) continue;
          this.applyShockwaveToCraft(other, craft.id, craft.x, craft.z, SHOCKWAVE_RADIUS, nowPerf);
        }
      }
    }
  }

  private checkPowerUpPickup(craft: CraftKinematics, nowPerf: number): void {
    for (let i = 0; i < this.activeOrbs.length; i++) {
      const orb = this.activeOrbs[i];
      const d = Math.hypot(craft.x - orb.x, craft.z - orb.z);
      if (d < POWERUP_PICKUP_RADIUS) {
        if (this.mode === 'solo' || this.isHost) {
          craft.heldPowerUp = orb.type;
          this.particles.emitPickupBurst(orb.x, 1.1, orb.z, POWERUP_META[orb.type].color);
          if (craft.id === this.localPlayerId) {
            this.audio.playPowerUpPickup();
          }
          const remaining = this.activeOrbs.filter((o) => o.id !== orb.id);
          this.syncOrbVisuals(remaining);
          if (this.mode === 'multiplayer' && this.sharedMatchState) {
            this.publishHostState({
              ...this.sharedMatchState,
              powerUps: this.sharedMatchState.powerUps.filter((o) => o.id !== orb.id),
            });
          }
        } else {
          // Non-host sends authoritative claim to host (deduped for 600ms)
          const prevClaim = this.pendingOrbClaims.get(orb.id);
          if (prevClaim && nowPerf - prevClaim < 600) continue;
          this.pendingOrbClaims.set(orb.id, nowPerf);
          this.callbacks.onSendEvent({
            kind: 'pickup_claim',
            orbId: orb.id,
            type: orb.type,
            playerId: craft.id,
          });
        }
        return;
      }
    }
  }

  private handleLocalEliminated(localCraft: CraftKinematics, nowPerf: number): void {
    if (this.localElimSent) return;
    this.localElimSent = true;
    this.audio.setBoostActive(false);

    const killerId =
      localCraft.lastHitBy && nowPerf - localCraft.lastHitAt <= HIT_ATTRIBUTION_WINDOW_MS
        ? localCraft.lastHitBy
        : null;

    if (this.mode === 'solo') {
      this.soloRegisterElimination(localCraft, nowPerf);
    } else {
      this.recordEliminationVisual(localCraft.id, killerId);
      if (this.isHost && this.sharedMatchState) {
        this.hostRegisterElimination(localCraft.id, killerId);
      } else {
        this.callbacks.onSendEvent({
          kind: 'eliminated',
          victimId: localCraft.id,
          killerId,
        });
      }
    }
  }

  private recordEliminationVisual(victimId: string, killerId: string | null): void {
    const victimProfile = this.profiles.get(victimId);
    const killerProfile = killerId ? this.profiles.get(killerId) : null;
    const victimCraft = this.crafts.get(victimId);

    if (victimCraft) {
      this.particles.emitEliminationBurst(
        victimCraft.x,
        Math.max(-10, victimCraft.y),
        victimCraft.z,
        victimProfile?.color ?? '#ff784f'
      );
    }
    this.audio.playElimination();

    if (victimProfile) {
      const alreadyInFeed = this.killFeed.some((e) => e.victimId === victimId);
      if (!alreadyInFeed) {
        const remainingAlive = Array.from(this.crafts.values()).filter((c) => c.alive).length;
        this.killFeed = [
          {
            id: `${victimId}-${Date.now()}`,
            victimId,
            victimName: victimProfile.nickname,
            victimColor: victimProfile.color,
            killerId,
            killerName: killerProfile?.nickname ?? null,
            killerColor: killerProfile?.color ?? null,
            timestamp: Date.now(),
            placement: remainingAlive + 1,
          },
          ...this.killFeed,
        ].slice(0, 5);
      }
    }
  }

  private soloRegisterElimination(victim: CraftKinematics, nowPerf: number): void {
    if (this.eliminatedOrder.includes(victim.id)) return;
    const killerId =
      victim.lastHitBy && nowPerf - victim.lastHitAt <= HIT_ATTRIBUTION_WINDOW_MS
        ? victim.lastHitBy
        : null;

    this.eliminatedOrder.push(victim.id);
    if (killerId && killerId !== victim.id) {
      this.killCounts.set(killerId, (this.killCounts.get(killerId) ?? 0) + 1);
    }
    this.recordEliminationVisual(victim.id, killerId);

    // Check solo win condition
    const aliveCrafts = Array.from(this.crafts.values()).filter((c) => c.alive);
    if (aliveCrafts.length <= 1 && this.phase === 'playing') {
      const winner = aliveCrafts[0]?.id ?? victim.id;
      this.winnerId = winner;
      this.soloTotalWins.set(winner, (this.soloTotalWins.get(winner) ?? 0) + 1);
      this.scoreboard = this.buildScoreboard(winner, this.eliminatedOrder, this.soloTotalWins);
      this.phase = 'gameover';
      this.audio.setBoostActive(false);
      this.audio.playVictory();
      this.emitHudNow();
    }
  }

  private hostRegisterElimination(victimId: string, killerId: string | null): void {
    if (!this.sharedMatchState || this.sharedMatchState.phase !== 'playing') return;
    if (this.sharedMatchState.eliminatedIds.includes(victimId)) return;

    const nextElims = [...this.sharedMatchState.eliminatedIds, victimId];
    const nextKills = { ...this.sharedMatchState.killCounts };
    if (killerId && killerId !== victimId) {
      nextKills[killerId] = (nextKills[killerId] ?? 0) + 1;
    }

    const totalPlayers = this.sharedMatchState.spawnOrder.length;
    const remainingIds = this.sharedMatchState.spawnOrder.filter((id) => !nextElims.includes(id));

    const shouldEnd = totalPlayers > 1 ? remainingIds.length <= 1 : remainingIds.length === 0;
    if (shouldEnd) {
      const winnerId = remainingIds[0] ?? victimId;
      const nextWins = { ...this.sharedMatchState.totalWins };
      nextWins[winnerId] = (nextWins[winnerId] ?? 0) + 1;

      const winsMap = new Map(Object.entries(nextWins));
      this.killCounts = new Map(Object.entries(nextKills));
      const board = this.buildScoreboard(winnerId, nextElims, winsMap);

      this.publishHostState({
        ...this.sharedMatchState,
        phase: 'gameover',
        eliminatedIds: nextElims,
        killCounts: nextKills,
        totalWins: nextWins,
        winnerId,
        scoreboard: board,
      });
    } else {
      this.publishHostState({
        ...this.sharedMatchState,
        eliminatedIds: nextElims,
        killCounts: nextKills,
      });
    }
  }

  private buildScoreboard(
    winnerId: string | null,
    eliminatedOrder: string[],
    winsMap: Map<string, number>
  ): ScoreRow[] {
    const allProfiles = Array.from(this.profiles.values());
    const total = allProfiles.length;

    const rows: ScoreRow[] = allProfiles.map((p) => {
      const elimIdx = eliminatedOrder.indexOf(p.id);
      const placement = p.id === winnerId ? 1 : elimIdx === -1 ? 1 : total - elimIdx;
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        isBot: p.isBot,
        placement,
        knockouts: this.killCounts.get(p.id) ?? 0,
        totalWins: winsMap.get(p.id) ?? 0,
        alive: p.id === winnerId || elimIdx === -1,
      };
    });

    rows.sort((a, b) => a.placement - b.placement || b.knockouts - a.knockouts);
    return rows;
  }

  private updateSoloDirector(nowEpoch: number): void {
    // Shrink outermost remaining ring
    if (this.currentShrinkRing >= 1 && nowEpoch >= this.nextShrinkAtEpoch) {
      const ringToDrop = this.currentShrinkRing;
      this.currentShrinkRing -= 1;
      this.nextShrinkAtEpoch = nowEpoch + SHRINK_INTERVAL_MS;

      const ringList = this.arena.ringTiles.get(ringToDrop) ?? [];
      const schedule: Record<string, { warnAt: number; dropAt: number }> = {};
      ringList.forEach((tile, idx) => {
        const stagger = (idx % 6) * 140 + Math.random() * 220;
        const warnAt = nowEpoch + stagger;
        schedule[tile.key] = {
          warnAt,
          dropAt: warnAt + TILE_WARNING_DURATION_MS,
        };
      });
      this.arena.applyDropSchedule(schedule);
      this.shrinkWarningText =
        ringToDrop === 1 ? 'FINAL RING — SUDDEN DEATH!' : `RING ${ringToDrop} COLLAPSING!`;
    }

    // Clear shrink text after warning passes
    if (this.shrinkWarningText && nowEpoch > this.nextShrinkAtEpoch - SHRINK_INTERVAL_MS + 4400) {
      this.shrinkWarningText = null;
    }

    // Prune orphaned power-ups whose tile has dropped into the chasm (zero floating air relics!)
    const validSoloOrbs = this.activeOrbs.filter((orb) => {
      const t = this.arena.getTileAt(orb.x, orb.z);
      const stillSupported = Boolean(t && (t.phase === 'intact' || t.phase === 'warning'));
      if (!stillSupported) {
        this.particles.emitPickupBurst(orb.x, 1.0, orb.z, POWERUP_META[orb.type].color);
      }
      return stillSupported;
    });
    if (validSoloOrbs.length !== this.activeOrbs.length) {
      this.syncOrbVisuals(validSoloOrbs);
    }

    // Spawn power-ups on intact tiles
    if (nowEpoch >= this.nextPowerUpAtEpoch && this.activeOrbs.length < MAX_ACTIVE_POWERUPS) {
      this.nextPowerUpAtEpoch = nowEpoch + POWERUP_SPAWN_INTERVAL_MS;
      const orb = this.createRandomPowerUpOrb(nowEpoch);
      if (orb) {
        this.syncOrbVisuals([...this.activeOrbs, orb]);
      }
    }
  }

  private updateMultiplayerHostDirector(nowEpoch: number): void {
    if (!this.sharedMatchState) return;

    // Disconnected players are eliminated so the round can still end with a winner
    if (this.livePlayerIds.size > 0) {
      for (const id of this.sharedMatchState.spawnOrder) {
        if (!this.livePlayerIds.has(id) && !this.sharedMatchState.eliminatedIds.includes(id)) {
          this.hostRegisterElimination(id, null);
          return;
        }
      }
    }
    let dirty = false;
    let nextState = this.sharedMatchState;

    // Schedule next ring collapse
    if (this.currentShrinkRing >= 1 && nowEpoch >= this.nextShrinkAtEpoch) {
      const ringToDrop = this.currentShrinkRing;
      this.currentShrinkRing -= 1;
      this.nextShrinkAtEpoch = nowEpoch + SHRINK_INTERVAL_MS;

      const ringList = this.arena.ringTiles.get(ringToDrop) ?? [];
      const nextDrops = { ...nextState.tileDrops };
      ringList.forEach((tile, idx) => {
        const stagger = (idx % 6) * 140 + Math.random() * 220;
        const warnAt = nowEpoch + stagger;
        nextDrops[tile.key] = {
          warnAt,
          dropAt: warnAt + TILE_WARNING_DURATION_MS,
        };
      });

      nextState = {
        ...nextState,
        tileDrops: nextDrops,
        shrinkRingIndex: this.currentShrinkRing,
      };
      this.shrinkWarningText =
        ringToDrop === 1 ? 'FINAL RING — SUDDEN DEATH!' : `RING ${ringToDrop} COLLAPSING!`;
      dirty = true;
    }

    if (this.shrinkWarningText && nowEpoch > this.nextShrinkAtEpoch - SHRINK_INTERVAL_MS + 4400) {
      this.shrinkWarningText = null;
    }

    // Prune orphaned power-ups whose underlying tile has dropped
    const supportedMpOrbs = nextState.powerUps.filter((orb) => {
      const t = this.arena.getTileAt(orb.x, orb.z);
      return Boolean(t && (t.phase === 'intact' || t.phase === 'warning'));
    });
    if (supportedMpOrbs.length !== nextState.powerUps.length) {
      nextState = { ...nextState, powerUps: supportedMpOrbs };
      dirty = true;
    }

    // Spawn power-ups
    if (nowEpoch >= this.nextPowerUpAtEpoch && nextState.powerUps.length < MAX_ACTIVE_POWERUPS) {
      this.nextPowerUpAtEpoch = nowEpoch + POWERUP_SPAWN_INTERVAL_MS;
      const orb = this.createRandomPowerUpOrb(nowEpoch);
      if (orb) {
        nextState = {
          ...nextState,
          powerUps: [...nextState.powerUps, orb],
        };
        dirty = true;
      }
    }

    if (dirty) {
      this.publishHostState(nextState);
    }
  }

  private getShrinkPhaseLabel(): string {
    if (this.currentShrinkRing >= ARENA_RINGS) return 'Opening Skirmish';
    if (this.currentShrinkRing >= 5) return 'Outer Rings Falling';
    if (this.currentShrinkRing >= 2) return 'Arena Shrinking';
    return 'Sudden Death!';
  }

  private createRandomPowerUpOrb(nowEpoch: number): PowerUpOrb | null {
    const intact = this.arena.getIntactTiles().filter((t) => {
      return !this.activeOrbs.some((o) => o.tileKey === t.key);
    });
    if (intact.length === 0) return null;

    const tile = intact[Math.floor(Math.random() * intact.length)];
    const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    return {
      id: `orb-${nowEpoch}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      tileKey: tile.key,
      x: tile.x,
      z: tile.z,
      spawnedAt: nowEpoch,
    };
  }

  private publishHostState(next: SharedMatchState): void {
    this.sharedMatchState = next;
    this.callbacks.onHostUpdateMatch(next);
  }

  private renderUpdate(dt: number, nowPerf: number, nowEpoch: number): void {
    this.skybox.update(dt, this.elapsedSec);
    this.arena.update(dt, nowEpoch, this.elapsedSec);
    this.particles.update(dt);

    // Animate bespoke power-up artifacts (with near-lens culling so foreground orbs never clip camera)
    for (const vis of this.orbVisuals.values()) {
      animatePowerUpArtifact(vis, this.elapsedSec, this.camera.position);
    }

    if (this.mode === 'lobby') {
      // Showcase sculpted hover-craft at center framed heroically against the sunlit Colosseum
      this.previewRig.updateVisuals({
        x: 0,
        y: CRAFT_HOVER_HEIGHT + 0.55,
        z: 0,
        yaw: this.elapsedSec * 0.48,
        pitch: Math.sin(this.elapsedSec * 1.1) * 0.04,
        roll: Math.cos(this.elapsedSec * 1.0) * 0.07,
        boosting: true,
        superBoost: false,
        shield: false,
        heavyArmor: false,
        anchor: false,
        alive: true,
        elapsed: this.elapsedSec,
      });

      const angle = 0.64 + this.elapsedSec * 0.08;
      this.desiredCamPos.set(Math.cos(angle) * 23.5, 11.4, Math.sin(angle) * 23.5);
      this.desiredCamLook.set(0, 1.8, 0);
      this.camPos.lerp(this.desiredCamPos, Math.min(1, 3 * dt));
      this.camLook.lerp(this.desiredCamLook, Math.min(1, 3 * dt));
      this.currentFov += (this.getBaseFov() + 4 - this.currentFov) * Math.min(1, 4 * dt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    // Update craft 3D rigs & thruster particle trails
    for (const [id, craft] of this.crafts.entries()) {
      const rig = this.rigs.get(id);
      if (!rig) continue;

      const superBoost = isSuperBoostActive(craft, nowPerf);
      const shield = isShieldActive(craft, nowPerf);
      const heavyArmor = isHeavyArmorActive(craft, nowPerf);
      const anchor = isAnchorActive(craft, nowPerf);
      rig.setDamage(craft.damage);
      rig.updateVisuals({
        x: craft.x,
        y: craft.y,
        z: craft.z,
        yaw: craft.yaw,
        pitch: craft.pitch,
        roll: craft.roll,
        boosting: craft.boosting,
        superBoost,
        shield,
        heavyArmor,
        anchor,
        alive: craft.alive,
        elapsed: this.elapsedSec,
      });

      if (craft.alive && (craft.boosting || superBoost) && Math.random() < 0.72) {
        this.particles.emitBoostTrail(
          craft.x,
          craft.y,
          craft.z,
          craft.yaw,
          rig.colorHex,
          superBoost
        );
      }
    }

    // Update gameplay or spectator camera
    this.updateMatchCamera(dt, nowPerf);
  }

  private updateMatchCamera(dt: number, nowPerf: number): void {
    const local = this.crafts.get(this.localPlayerId);
    const desiredPos = this.desiredCamPos;
    const desiredLook = this.desiredCamLook;
    const baseFov = this.getBaseFov();
    let targetFov = baseFov;

    if (this.phase === 'gameover' && this.winnerId) {
      const winner = this.crafts.get(this.winnerId);
      const wx = winner ? winner.x : 0;
      const wy = winner ? Math.max(0.5, winner.y) : 1;
      const wz = winner ? winner.z : 0;
      const orbitAngle = this.elapsedSec * 0.45;
      desiredPos.set(wx + Math.cos(orbitAngle) * 14, wy + 7.5, wz + Math.sin(orbitAngle) * 14);
      desiredLook.set(wx, wy + 0.8, wz);
    } else if (local && local.alive) {
      // Smooth third-person follow behind local craft
      const bx = Math.sin(local.yaw);
      const bz = Math.cos(local.yaw);
      const superBoost = isSuperBoostActive(local, nowPerf);

      const distBack = superBoost ? 12.6 : local.boosting ? 11.8 : 11.0;
      const height = 5.4;

      desiredPos.set(
        local.x + bx * distBack - local.vx * 0.06,
        Math.max(1.8, local.y) + height,
        local.z + bz * distBack - local.vz * 0.06
      );
      desiredLook.set(
        local.x - bx * 6.2 + local.vx * 0.09,
        Math.max(-1.5, local.y) + 2.55,
        local.z - bz * 6.2 + local.vz * 0.09
      );

      targetFov = baseFov + (superBoost ? 15 : local.boosting ? 10 : 0);
    } else {
      // Overhead spectator camera (wide orbit or following a survivor)
      const target = this.spectateTargetId ? this.crafts.get(this.spectateTargetId) : null;
      if (target && target.alive) {
        const bx = Math.sin(target.yaw);
        const bz = Math.cos(target.yaw);
        desiredPos.set(target.x + bx * 12.5, Math.max(2, target.y) + 8.0, target.z + bz * 12.5);
        desiredLook.set(target.x, Math.max(-1, target.y) + 1.0, target.z);
      } else {
        this.spectateTargetId = null;
        const orbitAngle = this.elapsedSec * 0.2;
        desiredPos.set(Math.cos(orbitAngle) * 38, 28, Math.sin(orbitAngle) * 38);
        desiredLook.set(0, -0.5, 0);
      }
      targetFov = baseFov - 2;
    }

    const posLerp = 1 - Math.exp(-8.5 * dt);
    const lookLerp = 1 - Math.exp(-12.0 * dt);
    this.camPos.lerp(desiredPos, posLerp);
    this.camLook.lerp(desiredLook, lookLerp);

    // Smooth boost FOV kick
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, 7.5 * dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle decaying screen shake on heavy impacts
    this.camera.position.copy(this.camPos);
    if (this.shakeTrauma > 0.005) {
      const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.85;
      this.camera.position.x += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.z += (Math.random() - 0.5) * shakeAmt;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - 2.3 * dt);
    }

    this.camera.lookAt(this.camLook);
  }

  private emitHudNow(): void {
    const nowPerf = performance.now();
    const nowEpoch = this.epochNow();
    const local = this.crafts.get(this.localPlayerId);
    const allCrafts = Array.from(this.crafts.values());
    const aliveCount = allCrafts.filter((c) => c.alive).length;

    const countdownMs = this.matchStartEpoch - nowEpoch;
    const countdownValue =
      this.phase === 'countdown' ? Math.max(0, Math.ceil(countdownMs / 1000)) : 0;

    const winnerProfile = this.winnerId ? this.profiles.get(this.winnerId) : null;
    const specProfile = this.spectateTargetId ? this.profiles.get(this.spectateTargetId) : null;
    const specCraft = this.spectateTargetId ? this.crafts.get(this.spectateTargetId) : null;
    const mapDef = getMapDefinition(this.activeMapId);

    const snapshot: HudSnapshot = {
      phase: this.phase,
      countdownValue,
      mapId: mapDef.id,
      mapName: mapDef.name,
      mapSubtitle: mapDef.subtitle,
      mapBadgeColor: mapDef.badgeColor,
      vehicleLabel: mapDef.vehicleLabel,
      stamina: local ? local.stamina : 0,
      damage: local ? Math.round(local.damage) : 0,
      boosting: local ? local.boosting : false,
      heldPowerUp: local ? local.heldPowerUp : null,
      superBoostRemaining: local ? Math.max(0, (local.superBoostUntil - nowPerf) / 1000) : 0,
      shieldRemaining: local ? Math.max(0, (local.shieldUntil - nowPerf) / 1000) : 0,
      heavyArmorRemaining: local ? Math.max(0, (local.heavyArmorUntil - nowPerf) / 1000) : 0,
      anchorRemaining: local ? Math.max(0, (local.anchorUntil - nowPerf) / 1000) : 0,
      recoveryReady: local ? isRecoveryReady(local, nowPerf) : false,
      recoveryCooldownRemaining: local
        ? Math.max(0, (local.recoveryCooldownUntil - nowPerf) / 1000)
        : 0,
      aliveCount,
      totalCount: allCrafts.length,
      localAlive: local ? local.alive : false,
      spectatingName: specProfile ? specProfile.nickname : null,
      spectatingColor: specProfile ? specProfile.color : null,
      spectatingDamage: specCraft ? Math.round(specCraft.damage) : 0,
      shrinkWarningText: this.shrinkWarningText,
      shrinkPhaseLabel: this.getShrinkPhaseLabel(),
      currentRingRadius: this.currentShrinkRing,
      killFeed: this.killFeed,
      elapsedSeconds:
        this.phase === 'playing' ? Math.max(0, Math.floor((nowEpoch - this.matchStartEpoch) / 1000)) : 0,
      fps: this.currentFps,
      winnerId: this.winnerId,
      winnerName: winnerProfile?.nickname ?? null,
      winnerColor: winnerProfile?.color ?? null,
      scoreboard: this.scoreboard,
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.clearMatchActors();
    this.previewRig.dispose();
    this.arena.dispose();
    this.skybox.dispose();
    this.particles.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
