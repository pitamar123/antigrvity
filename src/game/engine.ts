import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import type {
  ActionCallout,
  ActiveArenaEvent,
  ArenaEventType,
  BallIndicatorState,
  BallState,
  CraftKinematics,
  EliminationEvent,
  GameMode,
  GameSettings,
  GoalBannerInfo,
  HudSnapshot,
  MapId,
  MatchPhase,
  MvpHighlight,
  PlayerProfile,
  PowerUpOrb,
  PowerUpType,
  QualityTier,
  ScoreRow,
  SkyballDurationMin,
  SkycrashMatchScaling,
  SkykingLeaderEntry,
  SkykingZoneState,
  TeamId,
} from '../types/game';
import type { CompactBallTuple, GameNetEvent, PosePacket, SharedMatchState } from '../types/net';
import { BallInterpolator, packBallTuple, RemoteInterpolator } from '../net/interpolator';
import { HexArena } from './arena';
import { SoundEngine } from './audio';
import { BotBrain } from './bots';
import {
  ANCHOR_DURATION_MS,
  ARENA_EVENT_DURATION_MS,
  ARENA_RINGS,
  BOT_ROSTER,
  computeSkyballPowerUpScaling,
  computeSkycrashScaling,
  computeSkykingScaling,
  COUNTDOWN_SECONDS,
  CRAFT_HOVER_HEIGHT,
  HEAVY_ARMOR_DURATION_MS,
  HIT_ATTRIBUTION_WINDOW_MS,
  POSE_BROADCAST_INTERVAL_MS,
  POWERUP_META,
  POWERUP_PICKUP_RADIUS,
  REPAIR_DAMAGE_REDUCTION,
  sampleRgbChromaHex,
  SHIELD_DURATION_MS,
  SHOCKWAVE_DAMAGE,
  SHOCKWAVE_FORCE,
  SHOCKWAVE_RADIUS,
  SKYBALL_GOAL_CELEBRATION_MS,
  SKYBALL_HALF_L,
  SKYBALL_KICKOFF_SECONDS,
  SKYBALL_MATCH_DURATION_MS,
  SKYKING_CONTESTED_PTS_PER_SEC,
  SKYKING_KO_BONUS,
  SKYKING_MATCH_DURATION_MS,
  SKYKING_REGICIDE_BONUS,
  SKYKING_RESPAWN_MS,
  SKYKING_SOLO_PTS_PER_SEC,
  SKYKING_SPAWN_SHIELD_MS,
  SKYKING_TARGET_POINTS,
  SKYKING_ZONE_DURATION_MS,
  SKYKING_ZONE_RADIUS,
  SUPER_BOOST_DURATION_MS,
  TEAM_COLORS,
} from './constants';
import { HoverCraftRig } from './craft';
import { ARENA_EVENT_META, ArenaEventManager } from './events';
import { InputController } from './input';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition, pickRandomMapId } from './maps';
import { ParticleSystem } from './particles';
import {
  applyAnchorPull,
  applySmashHit,
  computeStability,
  createCraftKinematics,
  isAnchorActive,
  isFlipReady,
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
import { applyPresetToSettings, createDefaultSettings } from './settings';
import {
  applyShockwaveToBall,
  createInitialBall,
  resolveCraftBallCollision,
  SkyballBotBrain,
  type SkyballBotRole,
  SkyballVisual,
  stepBallPhysics,
  stepSkyballCraft,
} from './skyball';
import { SkyboxEnvironment } from './skybox';
import { pickNextZoneCenter, SkykingZoneVisual } from './skyking';
import { SKYBALL_BOOST_PADS, SkyballStadium } from './stadium';

export type { QualityTier };

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSendPose: (pose: PosePacket) => void;
  onSendBallSync: (tuple: CompactBallTuple) => void;
  onSendEvent: (evt: GameNetEvent) => void;
  onHostUpdateMatch: (next: SharedMatchState) => void;
  onMuteChanged: (muted: boolean) => void;
  onSettingsChanged?: (next: GameSettings) => void;
}

const FIXED_DT = 1 / 60;
const POWERUP_TYPES: PowerUpType[] = [
  'shockwave',
  'super_boost',
  'shield',
  'heavy_armor',
  'anchor',
  'repair',
];
const SKYBALL_POWERUP_TYPES: PowerUpType[] = [
  'shockwave',
  'super_boost',
  'shield',
  'heavy_armor',
];
const ARENA_EVENT_TYPES: ArenaEventType[] = [
  'jump_pads',
  'speed_rings',
  'bumper_pillars',
  'mega_drop',
];

export class SkycrashEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private outputPass: OutputPass;

  private skybox: SkyboxEnvironment;
  private arena: HexArena;
  private arenaEvents: ArenaEventManager;
  private stadium: SkyballStadium;
  private ballVisual: SkyballVisual;
  private skykingZoneVisual: SkykingZoneVisual;
  private particles: ParticleSystem;
  public readonly audio: SoundEngine;
  private input: InputController;
  private interpolator = new RemoteInterpolator();
  private ballInterpolator = new BallInterpolator();
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private accumulator = 0;
  private elapsedSec = 0;
  private lastHudEmit = 0;
  private lastPoseBroadcast = 0;
  private lastBallBroadcast = 0;
  private lastBallHitLocalAt = 0;
  private lastLocalRemoteHitAt = new Map<string, number>();
  private pendingOrbClaims = new Map<string, number>();
  private pendingBoostPadClaims = new Map<string, number>();
  private clockOffsetMs = 0;
  private lastNonZeroClockOffsetMs = 0;

  // Mode, Map & Match State
  private mode: 'lobby' | 'solo' | 'multiplayer' = 'lobby';
  private activeGameMode: GameMode = 'skycrash';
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
  private skyballBots = new Map<string, SkyballBotBrain>();
  private teamById = new Map<string, TeamId>();
  private orbVisuals = new Map<string, PowerUpArtifactVisual>();
  private activeOrbs: PowerUpOrb[] = [];
  private scratchCraftList: CraftKinematics[] = [];
  private scratchTeamRecord: Record<string, TeamId> = {};

  // SKYBALL state
  private ball: BallState = createInitialBall();
  private skyballScore: { cyan: number; orange: number } = { cyan: 0, orange: 0 };
  private skyballClockMsRemaining = SKYBALL_MATCH_DURATION_MS;
  private skyballClockAnchorEpoch = 0;
  private skyballOvertime = false;
  private skyballKickoffSeq = 0;
  private skyballKickoffEndEpoch = 0;
  private skyballGoalBanner: GoalBannerInfo | null = null;
  private skyballGoalCelebrateUntil = 0;
  private skyballPendingOvertimeWin: TeamId | null = null;
  private winningTeam: TeamId | null = null;
  private ballCamEnabled = true;
  private ballIndicator: BallIndicatorState = { visible: false, angleRad: 0, distance: 0 };
  private boostPadRespawns: Record<string, number> = {};
  private goalSlowMoUntilEpoch = 0;
  private lastGoalSpot = new THREE.Vector3();
  private lastPowerStrikeTouchId: string | null = null;
  private lastPowerStrikeTouchAt = 0;

  // SKYKING (Neon Zone Control) state
  private skykingZone: SkykingZoneState | null = null;
  private skykingScores = new Map<string, number>();
  private skykingLeaderId: string | null = null;
  private lastZoneHolderId: string | null = null;
  private lastCrownLeaderId: string | null = null;
  private skykingClockMsRemaining = SKYKING_MATCH_DURATION_MS;
  private skykingClockAnchorEpoch = 0;
  private skykingRespawnAt = new Map<string, number>();
  private skykingArenaRings = 8;
  private lastSkykingPublishAt = 0;

  // Match timing, dynamic player-count scaling, arena events, juice & scoring
  private skycrashScaling: SkycrashMatchScaling = computeSkycrashScaling(8);
  private currentRoundId = -1;
  private matchStartEpoch = 0;
  private lastCountdownBeep = -1;
  private nextShrinkAtEpoch = 0;
  private currentShrinkRing = ARENA_RINGS;
  private nextPowerUpAtEpoch = 0;
  private nextArenaEventAtEpoch = 0;
  private lastArenaEventType: ArenaEventType | null = null;
  private lastSeenArenaEventId: string | null = null;
  private shrinkWarningText: string | null = null;
  private actionCallout: ActionCallout | null = null;
  private hitStopUntilPerf = 0;
  private killFeed: EliminationEvent[] = [];
  private eliminatedOrder: string[] = [];
  private killCounts = new Map<string, number>();
  private saveCounts = new Map<string, number>();
  private survivalSecById = new Map<string, number>();
  private soloTotalWins = new Map<string, number>();
  private winnerId: string | null = null;
  private scoreboard: ScoreRow[] = [];
  private mvpHighlights: MvpHighlight[] = [];
  private sharedMatchState: SharedMatchState | null = null;
  private livePlayerIds = new Set<string>();
  private lastRemotePoseAt = new Map<string, number>();
  private peerMissingSince = new Map<string, number>();
  private localElimSent = false;

  // Camera & Live Visual/Audio Settings state
  private settings: GameSettings = createDefaultSettings();
  private camPos = new THREE.Vector3(0, 14, 24);
  private camLook = new THREE.Vector3(0, 0, 0);
  private desiredCamPos = new THREE.Vector3();
  private desiredCamLook = new THREE.Vector3();
  private scratchProj = new THREE.Vector3();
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

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialSettings?: GameSettings) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 580);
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
      0.46,
      0.5,
      0.8
    );
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    const lobbyMap = getMapDefinition(DEFAULT_LOBBY_MAP_ID);
    this.skybox = new SkyboxEnvironment(this.scene, this.lowPower, this.renderer, lobbyMap);
    this.arena = new HexArena(this.scene, lobbyMap);
    this.arenaEvents = new ArenaEventManager(this.scene);
    this.stadium = new SkyballStadium(this.scene, lobbyMap);
    this.ballVisual = new SkyballVisual(this.scene);
    this.skykingZoneVisual = new SkykingZoneVisual(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.audio = new SoundEngine();

    this.input = new InputController({
      onMuteToggle: () => {
        const muted = this.audio.toggleMute();
        this.settings = { ...this.settings, muted };
        this.callbacks.onMuteChanged(muted);
      },
      onBallCamToggle: () => {
        if (this.activeGameMode === 'skyball' && this.mode !== 'lobby') {
          this.toggleBallCam();
        }
      },
      onSpectateNext: () => {
        if (this.phase === 'playing') {
          const local = this.crafts.get(this.localPlayerId);
          if (this.activeGameMode === 'skyball' && local && local.alive) {
            // Tab toggles Ball-Cam while playing SKYBALL!
            this.toggleBallCam();
          } else {
            this.cycleSpectatorTarget(1);
          }
        }
      },
    });

    // Lobby preview craft hovering at center (scaled slightly for showcase detail)
    this.previewRig = new HoverCraftRig('Pilot', '#FCEE0A', false, false, lobbyMap.craftStyle);
    this.previewRig.root.position.set(0, CRAFT_HOVER_HEIGHT + 0.45, 0);
    this.previewRig.root.scale.setScalar(1.32);
    this.scene.add(this.previewRig.root);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    const startSettings = initialSettings ? { ...initialSettings } : createDefaultSettings();
    this.applySettings(startSettings);

    this.lastFrameTime = performance.now();
    this.fpsLastSample = this.lastFrameTime;
    this.loop();
  }

  public getQuality(): QualityTier {
    return this.quality;
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public setQuality(tier: QualityTier, userChosen = true): void {
    const next = applyPresetToSettings(this.settings, tier);
    if (userChosen) {
      next.adaptiveQuality = false;
    }
    this.applySettings(next);
  }

  public setInputPaused(paused: boolean): void {
    this.input.setPaused(paused);
    if (paused) {
      this.audio.setBoostActive(false);
    }
  }

  /**
   * Live-applies EVERY visual, bloom, graphics, camera, HUD, and audio setting across
   * the entire 3D engine with zero scene reload or frame hitch!
   */
  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.quality = next.qualityPreset;
    this.adaptiveQuality = next.adaptiveQuality;

    // 1. Resolution Scale & Pixel Ratio
    const dpr = window.devicePixelRatio || 1;
    const ratio = Math.min(dpr, next.resolutionScale);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);

    // 2. Tone Mapping Exposure & Selective Bloom
    this.renderer.toneMappingExposure = Math.max(0.7, Math.min(1.45, next.exposure));
    this.bloomPass.strength = Math.max(0, Math.min(1.6, next.bloomStrength));
    this.bloomPass.threshold = Math.max(0.4, Math.min(1.0, next.bloomThreshold));
    this.bloomPass.radius = Math.max(0.05, Math.min(1.0, next.bloomRadius));

    // 3. Shadows & Monolith Detail (truly toggle GPU shadow pass when off)
    const shadowSize =
      next.shadowQuality === 'high' ? 1024 : next.shadowQuality === 'low' ? 512 : 0;
    this.renderer.shadowMap.enabled = shadowSize > 0;
    if (shadowSize > 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.skybox.setShadowQuality(shadowSize);
    this.arena.setUndersideVisible(shadowSize > 0);

    // 4. Emissive Glow Multiplier, RGB Underglow, Particles & Nametags
    this.arena.setEmissiveMultiplier(next.emissiveIntensity);
    this.arenaEvents.setEmissiveMultiplier(next.emissiveIntensity);
    this.stadium.setEmissiveMultiplier(next.emissiveIntensity);
    this.ballVisual.setEmissiveMultiplier(next.emissiveIntensity);
    this.skykingZoneVisual.setEmissiveMultiplier(next.emissiveIntensity);
    for (const vis of this.orbVisuals.values()) {
      vis.setEmissiveMultiplier(next.emissiveIntensity);
    }
    this.particles.setDensity(next.particleDensity);

    this.previewRig.setEmissiveMultiplier(next.emissiveIntensity);
    this.previewRig.setUnderGlowEnabled(next.rgbUnderglow);
    this.previewRig.setNametagVisible(next.showNametags);
    for (const [id, rig] of this.rigs.entries()) {
      rig.setEmissiveMultiplier(next.emissiveIntensity);
      rig.setUnderGlowEnabled(next.rgbUnderglow);
      rig.setNametagVisible(next.showNametags && id !== this.localPlayerId);
    }

    // 5. Audio Volume & Mute
    this.audio.setVolume(next.masterVolume / 100);
    this.audio.setMuted(next.muted);

    this.perfFrames = 0;
    this.perfAccum = 0;
    this.perfWarmup = 120;
    this.handleResize();
  }

  public setClockOffset(offsetMs: number): void {
    if (offsetMs !== 0) {
      this.lastNonZeroClockOffsetMs = offsetMs;
    }
    this.clockOffsetMs = offsetMs;
  }

  private epochNow(): number {
    return this.mode === 'multiplayer' && !this.isHost
      ? Date.now() + this.clockOffsetMs
      : Date.now();
  }

  /** Switches the entire 3D world, skybox, lighting, fog, and both SKYCRASH/SKYBALL arenas cleanly. */
  private applyMap(mapId: MapId): void {
    const def = getMapDefinition(mapId);
    if (this.activeMapId === def.id) return;
    this.activeMapId = def.id;
    this.skybox.setMap(def);
    this.arena.applyMapTheme(def);
    this.stadium.applyMapTheme(def);
    this.arena.setEmissiveMultiplier(this.settings.emissiveIntensity);
    this.stadium.setEmissiveMultiplier(this.settings.emissiveIntensity);
    const shadowSize =
      this.settings.shadowQuality === 'high' ? 1024 : this.settings.shadowQuality === 'low' ? 512 : 0;
    this.skybox.setShadowQuality(shadowSize);
  }

  private applyArenaVisibility(): void {
    const showSkyball = this.mode !== 'lobby' && this.activeGameMode === 'skyball';
    const showSkyking = this.mode !== 'lobby' && this.activeGameMode === 'skyking';
    this.arena.group.visible = !showSkyball;
    this.stadium.setVisible(showSkyball);
    this.ballVisual.setVisible(showSkyball);
    this.skykingZoneVisual.setVisible(showSkyking);
  }

  /** Steps quality down when the average frame time stays too high. Keeps adaptiveQuality enabled & notifies UI. */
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
        const nextTier: QualityTier = this.quality === 'high' ? 'medium' : 'low';
        const next = {
          ...applyPresetToSettings(this.settings, nextTier),
          adaptiveQuality: true,
        };
        this.applySettings(next);
        this.callbacks.onSettingsChanged?.(next);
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

  /** Wider vertical FOV on portrait screens so the arena stays visible, honoring user FOV slider. */
  private getBaseFov(): number {
    const base = Math.max(55, Math.min(85, this.settings.fov));
    const aspect = this.camera.aspect;
    return aspect < 1 ? base + (1 - aspect) * 42 : base;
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

  public triggerQuickFlip(): void {
    this.input.triggerQuickFlip();
  }

  public toggleBallCam(): void {
    this.ballCamEnabled = !this.ballCamEnabled;
    this.emitHudNow();
  }

  private showActionCallout(title: string, color: string, subtitle?: string, durationMs = 1900): void {
    this.actionCallout = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title,
      subtitle,
      color,
      expiresAtEpoch: this.epochNow() + durationMs,
    };
  }

  public setLobbyPreview(nickname: string, color: string): void {
    this.previewRig.setAppearance(nickname || 'Pilot', color, false);
  }

  public returnToLobby(): void {
    this.mode = 'lobby';
    this.activeGameMode = 'skycrash';
    this.phase = 'lobby';
    this.currentRoundId = -1;
    this.sharedMatchState = null;
    this.skycrashScaling = computeSkycrashScaling(8);
    this.skykingZone = null;
    this.skykingScores.clear();
    this.skykingLeaderId = null;
    this.lastZoneHolderId = null;
    this.lastCrownLeaderId = null;
    this.lastSeenArenaEventId = null;
    this.skykingRespawnAt.clear();
    this.input.setEnabled(false);
    this.audio.setBoostActive(false);
    this.clearMatchActors();
    this.applyMap(DEFAULT_LOBBY_MAP_ID);
    this.arena.reset(ARENA_RINGS);
    this.arenaEvents.clear();
    this.applyArenaVisibility();
    this.previewRig.root.visible = true;
    this.emitHudNow();
  }

  public startSoloMatch(
    nickname: string,
    color: string,
    botCount = 7,
    gameMode: GameMode = 'skycrash',
    skyballDurationMin: SkyballDurationMin = 5
  ): void {
    this.audio.unlock();
    this.mode = 'solo';
    this.activeGameMode = gameMode;
    this.isHost = true;
    this.localPlayerId = 'local';
    this.previewRig.root.visible = false;
    this.clearMatchActors();

    // Dynamic player-count scaling for SKYCRASH & SKYKING (2P tight duel -> 10P epic grand arena!)
    const totalParticipants = 1 + Math.max(1, Math.min(9, botCount));
    this.skycrashScaling = computeSkycrashScaling(totalParticipants);
    const skykingScaling = computeSkykingScaling(totalParticipants);
    this.skykingArenaRings = skykingScaling.arenaRings;

    // Pick a fresh random map (no back-to-back repeats; honors ?map=<id> for testing)
    const nextMap = pickRandomMapId(this.lastMatchMapId);
    this.lastMatchMapId = nextMap;
    this.applyMap(nextMap);
    this.arena.reset(
      gameMode === 'skyking' ? skykingScaling.arenaRings : this.skycrashScaling.arenaRings
    );
    this.arenaEvents.clear();
    this.applyArenaVisibility();

    const players: PlayerProfile[] = [];
    const teams: Record<string, TeamId> = {};

    if (gameMode === 'skyball') {
      // Crisp 3v3 Hover-Craft Rocket Soccer in Solo Practice (local + 2 Cyan bots vs 3 Orange bots)
      const soloBots = Math.max(1, Math.min(9, botCount));
      players.push({
        id: 'local',
        nickname: nickname || 'You',
        color: TEAM_COLORS.cyan.hex,
        joinedAt: 0,
        isHost: true,
        team: 'cyan',
      });
      teams['local'] = 'cyan';

      const cyanCountTarget = Math.floor((soloBots + 1) / 2);
      let cyanAssigned = 1;
      for (let i = 0; i < soloBots; i++) {
        const b = BOT_ROSTER[i % BOT_ROSTER.length];
        const team: TeamId = cyanAssigned < cyanCountTarget ? 'cyan' : 'orange';
        if (team === 'cyan') cyanAssigned++;
        const id = `bot-${i + 1}`;
        players.push({
          id,
          nickname: b.nickname,
          color: TEAM_COLORS[team].hex,
          joinedAt: i + 1,
          isBot: true,
          team,
        });
        teams[id] = team;
      }
    } else {
      players.push({
        id: 'local',
        nickname: nickname || 'You',
        color,
        joinedAt: 0,
        isHost: true,
      });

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
    }

    this.setupRoundActors(players, players.map((p) => p.id), false, teams);

    const now = Date.now();
    this.phase = 'countdown';
    this.matchStartEpoch = now + COUNTDOWN_SECONDS * 1000;
    this.lastCountdownBeep = -1;
    this.currentShrinkRing =
      gameMode === 'skyking' ? skykingScaling.arenaRings : this.skycrashScaling.arenaRings;
    this.nextShrinkAtEpoch = this.matchStartEpoch + this.skycrashScaling.shrinkInitialDelayMs;
    this.nextPowerUpAtEpoch =
      this.matchStartEpoch +
      (gameMode === 'skyball'
        ? 3500
        : gameMode === 'skyking'
          ? 2400
          : Math.min(2800, this.skycrashScaling.powerUpIntervalMs * 0.6));
    this.nextArenaEventAtEpoch = this.matchStartEpoch + this.skycrashScaling.arenaEventInitialDelayMs;
    this.lastArenaEventType = null;
    this.lastSeenArenaEventId = null;
    this.shrinkWarningText = null;
    this.actionCallout = null;
    this.hitStopUntilPerf = 0;
    this.killFeed = [];
    this.eliminatedOrder = [];
    this.killCounts.clear();
    this.saveCounts.clear();
    this.survivalSecById.clear();
    this.winnerId = null;
    this.winningTeam = null;
    this.scoreboard = [];
    this.mvpHighlights = [];
    this.spectateTargetId = null;
    this.localElimSent = false;

    // Reset SKYBALL state
    this.ball = createInitialBall();
    this.ballInterpolator.clear();
    this.skyballScore = { cyan: 0, orange: 0 };
    this.skyballClockMsRemaining =
      skyballDurationMin === 7 ? 7 * 60_000 : SKYBALL_MATCH_DURATION_MS;
    this.skyballClockAnchorEpoch = 0;
    this.skyballOvertime = false;
    this.skyballKickoffSeq = 0;
    this.skyballKickoffEndEpoch = 0;
    this.skyballGoalBanner = null;
    this.skyballGoalCelebrateUntil = 0;
    this.goalSlowMoUntilEpoch = 0;
    this.skyballPendingOvertimeWin = null;
    this.boostPadRespawns = {};
    this.pendingBoostPadClaims.clear();
    this.ballCamEnabled = this.settings.ballCamDefault;

    // Reset SKYKING state
    this.skykingScores.clear();
    this.skykingRespawnAt.clear();
    this.skykingLeaderId = null;
    this.lastZoneHolderId = null;
    this.lastCrownLeaderId = null;
    this.skykingClockMsRemaining = SKYKING_MATCH_DURATION_MS;
    this.skykingClockAnchorEpoch = 0;
    if (gameMode === 'skyking') {
      for (const p of players) this.skykingScores.set(p.id, 0);
      const first = pickNextZoneCenter(skykingScaling.arenaRings);
      const next = pickNextZoneCenter(skykingScaling.arenaRings, first.x, first.z);
      this.skykingZone = {
        x: first.x,
        z: first.z,
        radius: SKYKING_ZONE_RADIUS,
        startedAtEpoch: this.matchStartEpoch,
        rotatesAtEpoch: this.matchStartEpoch + SKYKING_ZONE_DURATION_MS,
        nextX: next.x,
        nextZ: next.z,
        holderId: null,
        contested: false,
      };
    } else {
      this.skykingZone = null;
    }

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
    const wasHost = this.isHost;
    this.localPlayerId = selfId;
    this.isHost = isHost;
    this.sharedMatchState = matchState;
    this.livePlayerIds = new Set(players.map((p) => p.id));
    const syncNowPerf = performance.now();
    for (const [pid, lastAt] of this.lastRemotePoseAt.entries()) {
      if (syncNowPerf - lastAt <= 3500) {
        this.livePlayerIds.add(pid);
      }
    }

    if (!matchState || matchState.phase === 'lobby') {
      if (this.mode === 'multiplayer' && this.phase !== 'lobby') {
        this.returnToLobby();
      }
      return;
    }

    this.mode = 'multiplayer';
    this.activeGameMode = matchState.gameMode ?? 'skycrash';
    this.previewRig.root.visible = false;

    const nowEpoch = this.epochNow();
    let effectiveState = matchState;

    // Detect brand new round (or late joiner entering an active round!)
    if (effectiveState.roundId !== this.currentRoundId) {
      this.currentRoundId = effectiveState.roundId;
      this.clearMatchActors();
      // Adopt host-computed dynamic player-count scaling parameters!
      this.skycrashScaling =
        effectiveState.skycrashScaling ?? computeSkycrashScaling(effectiveState.spawnOrder.length);
      const skScaling = computeSkykingScaling(effectiveState.spawnOrder.length);
      this.skykingArenaRings =
        this.activeGameMode === 'skyking'
          ? (effectiveState.shrinkRingIndex || skScaling.arenaRings)
          : skScaling.arenaRings;
      this.applyMap(effectiveState.mapId ?? DEFAULT_LOBBY_MAP_ID);
      this.lastMatchMapId = this.activeMapId;
      this.arena.reset(
        this.activeGameMode === 'skyking' ? this.skykingArenaRings : this.skycrashScaling.arenaRings
      );
      this.arenaEvents.clear();
      this.applyArenaVisibility();
      this.interpolator.clear();
      this.ballInterpolator.clear();
      this.lastLocalRemoteHitAt.clear();
      this.pendingOrbClaims.clear();
      this.pendingBoostPadClaims.clear();

      this.setupRoundActors(players, effectiveState.spawnOrder, true, effectiveState.teams ?? {});
      this.matchStartEpoch = effectiveState.matchStartEpoch;
      this.lastCountdownBeep = -1;
      this.currentShrinkRing = effectiveState.shrinkRingIndex;
      this.nextShrinkAtEpoch = Math.max(
        nowEpoch + 3500,
        effectiveState.matchStartEpoch + this.skycrashScaling.shrinkInitialDelayMs
      );
      this.nextPowerUpAtEpoch = Math.max(
        nowEpoch + 2200,
        effectiveState.matchStartEpoch +
          (this.activeGameMode === 'skyball'
            ? 3500
            : this.activeGameMode === 'skyking'
              ? 2400
              : Math.min(2800, this.skycrashScaling.powerUpIntervalMs * 0.6))
      );
      this.nextArenaEventAtEpoch = Math.max(
        nowEpoch + 5000,
        effectiveState.matchStartEpoch + this.skycrashScaling.arenaEventInitialDelayMs
      );
      this.lastArenaEventType = null;
      this.lastSeenArenaEventId = null;
      this.shrinkWarningText = null;
      this.actionCallout = null;
      this.hitStopUntilPerf = 0;
      this.killFeed = [];
      this.eliminatedOrder = [...effectiveState.eliminatedIds];
      this.killCounts = new Map(Object.entries(effectiveState.killCounts));
      this.saveCounts = new Map(Object.entries(effectiveState.saveCounts ?? {}));
      this.survivalSecById.clear();
      this.winnerId = effectiveState.winnerId;
      this.winningTeam = effectiveState.winningTeam ?? null;
      this.scoreboard = effectiveState.scoreboard;
      this.mvpHighlights = effectiveState.mvpHighlights ?? [];
      this.spectateTargetId = null;
      this.localElimSent = false;

      // Sync SKYBALL state cleanly (including late joiners!)
      this.ball = createInitialBall();
      this.skyballScore = effectiveState.skyballScore
        ? { ...effectiveState.skyballScore }
        : { cyan: 0, orange: 0 };
      this.skyballClockMsRemaining =
        effectiveState.skyballClockMsRemaining ?? SKYBALL_MATCH_DURATION_MS;
      this.skyballClockAnchorEpoch = effectiveState.skyballClockAnchorEpoch ?? 0;
      this.skyballOvertime = Boolean(effectiveState.skyballOvertime);
      this.skyballKickoffSeq = effectiveState.skyballKickoffSeq ?? 0;
      this.skyballKickoffEndEpoch = effectiveState.skyballKickoffEndEpoch ?? 0;
      this.skyballGoalBanner = effectiveState.skyballGoalBanner ?? null;
      this.skyballGoalCelebrateUntil = 0;
      this.goalSlowMoUntilEpoch = 0;
      this.skyballPendingOvertimeWin = null;
      this.boostPadRespawns = { ...(effectiveState.boostPadRespawns ?? {}) };
      this.ballCamEnabled = this.settings.ballCamDefault;

      // Sync SKYKING state cleanly
      this.skykingZone = effectiveState.skykingZone ? { ...effectiveState.skykingZone } : null;
      this.skykingScores = new Map(Object.entries(effectiveState.skykingScores ?? {}));
      this.skykingLeaderId = effectiveState.skykingLeaderId ?? null;
      this.lastZoneHolderId = effectiveState.skykingZone?.holderId ?? null;
      this.lastCrownLeaderId = effectiveState.skykingLeaderId ?? null;
      this.skykingClockMsRemaining =
        effectiveState.skykingClockMsRemaining ?? SKYKING_MATCH_DURATION_MS;
      this.skykingClockAnchorEpoch = effectiveState.skykingClockAnchorEpoch ?? 0;
      this.skykingRespawnAt = new Map(Object.entries(effectiveState.skykingRespawnAt ?? {}));

      this.input.setEnabled(true);
      this.snapCameraBehindLocal();
    } else {
      // Seamless Host Migration mid-round: re-anchor all epoch timestamps to new host clock & recover active timers!
      if (!wasHost && isHost) {
        const skew = this.lastNonZeroClockOffsetMs;
        this.lastNonZeroClockOffsetMs = 0;
        this.clockOffsetMs = 0;
        const shiftTs = (ts: number) => (ts > 0 ? Math.round(ts - skew) : ts);

        const shiftedTileDrops: Record<string, { warnAt: number; dropAt: number }> = {};
        for (const [k, v] of Object.entries(effectiveState.tileDrops)) {
          shiftedTileDrops[k] = { warnAt: shiftTs(v.warnAt), dropAt: shiftTs(v.dropAt) };
        }
        const shiftedEvent = effectiveState.arenaEvent
          ? {
              ...effectiveState.arenaEvent,
              startedAtEpoch: shiftTs(effectiveState.arenaEvent.startedAtEpoch),
              expiresAtEpoch: shiftTs(effectiveState.arenaEvent.expiresAtEpoch),
            }
          : null;
        const shiftedBoostPads: Record<string, number> = {};
        if (effectiveState.boostPadRespawns) {
          for (const [k, v] of Object.entries(effectiveState.boostPadRespawns)) {
            shiftedBoostPads[k] = shiftTs(v);
          }
        }
        const shiftedGoalBanner = effectiveState.skyballGoalBanner
          ? {
              ...effectiveState.skyballGoalBanner,
              expiresAtEpoch: shiftTs(effectiveState.skyballGoalBanner.expiresAtEpoch),
            }
          : null;
        const shiftedZone = effectiveState.skykingZone
          ? {
              ...effectiveState.skykingZone,
              startedAtEpoch: shiftTs(effectiveState.skykingZone.startedAtEpoch),
              rotatesAtEpoch: shiftTs(effectiveState.skykingZone.rotatesAtEpoch),
            }
          : null;
        const shiftedRespawns: Record<string, number> = {};
        if (effectiveState.skykingRespawnAt) {
          for (const [k, v] of Object.entries(effectiveState.skykingRespawnAt)) {
            shiftedRespawns[k] = shiftTs(v);
          }
        }

        effectiveState = {
          ...effectiveState,
          hostId: selfId,
          countdownStartEpoch: shiftTs(effectiveState.countdownStartEpoch),
          matchStartEpoch: shiftTs(effectiveState.matchStartEpoch),
          tileDrops: shiftedTileDrops,
          arenaEvent: shiftedEvent,
          skyballClockAnchorEpoch:
            typeof effectiveState.skyballClockAnchorEpoch === 'number'
              ? shiftTs(effectiveState.skyballClockAnchorEpoch)
              : undefined,
          skyballKickoffEndEpoch:
            typeof effectiveState.skyballKickoffEndEpoch === 'number'
              ? shiftTs(effectiveState.skyballKickoffEndEpoch)
              : undefined,
          skyballGoalBanner: shiftedGoalBanner,
          boostPadRespawns: shiftedBoostPads,
          skykingZone: shiftedZone,
          skykingClockAnchorEpoch:
            typeof effectiveState.skykingClockAnchorEpoch === 'number'
              ? shiftTs(effectiveState.skykingClockAnchorEpoch)
              : undefined,
          skykingRespawnAt: shiftedRespawns,
        };

        // Resume any active SKYBALL goal celebration cleanly so migration during a goal never freezes kickoff!
        if (shiftedGoalBanner && shiftedGoalBanner.expiresAtEpoch > nowEpoch) {
          this.skyballGoalCelebrateUntil = shiftedGoalBanner.expiresAtEpoch;
          this.skyballPendingOvertimeWin = effectiveState.skyballOvertime
            ? shiftedGoalBanner.scoringTeam
            : null;
        } else if (shiftedGoalBanner && shiftedGoalBanner.expiresAtEpoch <= nowEpoch) {
          this.skyballGoalCelebrateUntil = nowEpoch;
          this.skyballPendingOvertimeWin = effectiveState.skyballOvertime
            ? shiftedGoalBanner.scoringTeam
            : null;
        }

        if (effectiveState.phase === 'playing') {
          this.nextShrinkAtEpoch = nowEpoch + Math.min(this.skycrashScaling.shrinkIntervalMs, 5000);
          this.nextPowerUpAtEpoch = nowEpoch + 2500;
          this.nextArenaEventAtEpoch = nowEpoch + 6500;
        }
        this.publishHostState(effectiveState);
      }

      // Update profiles (e.g., host badge migration) and dynamically spawn any spawnOrder actor
      // that arrived slightly after roundId changed (e.g., countdown join or slow profile sync).
      const profileById = new Map(players.map((p) => [p.id, p]));
      for (const id of effectiveState.spawnOrder) {
        if (!this.crafts.has(id)) {
          const fallbackProfile: PlayerProfile = profileById.get(id) ?? {
            id,
            nickname: `Pilot-${id.slice(0, 4)}`,
            color: '#00F0FF',
            joinedAt: Date.now(),
            team: effectiveState.teams?.[id],
          };
          this.spawnLateRoundActor(id, fallbackProfile, effectiveState);
        }
      }
      for (const p of players) {
        const team = effectiveState.teams?.[p.id] ?? p.team ?? this.teamById.get(p.id);
        const effColor = this.activeGameMode === 'skyball' && team ? TEAM_COLORS[team].hex : p.color;
        this.profiles.set(p.id, { ...p, color: effColor, team });
        const rig = this.rigs.get(p.id);
        if (rig) {
          rig.setAppearance(p.nickname, effColor, p.isHost);
        }
      }
    }

    // Graceful ghost-craft cleanup: keep peers visible while they are either in livePlayerIds OR
    // actively sending poses; only hide crafts after 3.5s of confirmed absence so brief WebRTC
    // blips or snapshot races never make remote players vanish on the Host.
    const nowPerf = performance.now();
    if (this.livePlayerIds.size > 0) {
      for (const [id, craft] of this.crafts.entries()) {
        if (id === this.localPlayerId) continue;
        const lastPose = this.lastRemotePoseAt.get(id) ?? 0;
        const recentlyHeard = lastPose > 0 && nowPerf - lastPose <= 3500;
        if (this.livePlayerIds.has(id) || recentlyHeard) {
          this.peerMissingSince.delete(id);
        } else {
          const missingSince = this.peerMissingSince.get(id);
          if (missingSince === undefined) {
            this.peerMissingSince.set(id, nowPerf);
          } else if (nowPerf - missingSince >= 3500) {
            craft.alive = false;
            craft.y = -100;
            craft.vx = 0;
            craft.vz = 0;
            this.skykingRespawnAt.delete(id);
            this.interpolator.remove(id);
          }
        }
      }
    }

    const prevPhase = this.phase;
    this.phase = effectiveState.phase;
    this.matchStartEpoch = effectiveState.matchStartEpoch;
    this.currentShrinkRing = effectiveState.shrinkRingIndex;
    this.eliminatedOrder = [...effectiveState.eliminatedIds];
    this.killCounts = new Map(Object.entries(effectiveState.killCounts));
    this.saveCounts = new Map(Object.entries(effectiveState.saveCounts ?? {}));
    this.winnerId = effectiveState.winnerId;
    this.winningTeam = effectiveState.winningTeam ?? null;
    this.scoreboard = effectiveState.scoreboard;
    if (effectiveState.mvpHighlights) {
      this.mvpHighlights = effectiveState.mvpHighlights;
    }

    // Sync mode-specific authoritative state
    if (this.activeGameMode === 'skyball') {
      if (effectiveState.skyballScore) {
        this.skyballScore = { ...effectiveState.skyballScore };
      }
      if (typeof effectiveState.skyballClockMsRemaining === 'number') {
        this.skyballClockMsRemaining = effectiveState.skyballClockMsRemaining;
      }
      if (typeof effectiveState.skyballClockAnchorEpoch === 'number') {
        this.skyballClockAnchorEpoch = effectiveState.skyballClockAnchorEpoch;
      }
      this.skyballOvertime = Boolean(effectiveState.skyballOvertime);
      this.skyballGoalBanner = effectiveState.skyballGoalBanner ?? null;
      if (effectiveState.boostPadRespawns) {
        this.boostPadRespawns = { ...effectiveState.boostPadRespawns };
      }

      const nextKickSeq = effectiveState.skyballKickoffSeq ?? 0;
      if (nextKickSeq > this.skyballKickoffSeq) {
        this.skyballKickoffSeq = nextKickSeq;
        this.skyballKickoffEndEpoch = effectiveState.skyballKickoffEndEpoch ?? 0;
        this.lastCountdownBeep = -1;
        this.resetSkyballPositionsForKickoff();
      } else if (typeof effectiveState.skyballKickoffEndEpoch === 'number') {
        this.skyballKickoffEndEpoch = effectiveState.skyballKickoffEndEpoch;
      }
    } else if (this.activeGameMode === 'skyking') {
      if (effectiveState.skykingZone) {
        this.skykingZone = { ...effectiveState.skykingZone };
      }
      if (effectiveState.skykingScores) {
        this.skykingScores = new Map(Object.entries(effectiveState.skykingScores));
      }
      this.skykingLeaderId = effectiveState.skykingLeaderId ?? null;
      if (typeof effectiveState.skykingClockMsRemaining === 'number') {
        this.skykingClockMsRemaining = effectiveState.skykingClockMsRemaining;
      }
      if (typeof effectiveState.skykingClockAnchorEpoch === 'number') {
        this.skykingClockAnchorEpoch = effectiveState.skykingClockAnchorEpoch;
      }
      if (effectiveState.skykingRespawnAt) {
        for (const [uid, ts] of Object.entries(effectiveState.skykingRespawnAt)) {
          if (uid !== this.localPlayerId) {
            this.skykingRespawnAt.set(uid, ts);
          }
        }
      }
      // Non-host Zone Capture & Crown Leader audio/HUD callouts
      if (!this.isHost && effectiveState.phase === 'playing') {
        const nextHolder = this.skykingZone?.holderId ?? null;
        if (nextHolder && nextHolder !== this.lastZoneHolderId) {
          if (nextHolder === this.localPlayerId) {
            this.audio.playZoneCapture();
            this.showActionCallout('ZONE CAPTURED!', '#00F0FF', 'Hold the Neon Zone to score!', 1550);
          }
        }
        this.lastZoneHolderId = nextHolder;

        const nextLeader = this.skykingLeaderId;
        if (
          nextLeader &&
          nextLeader !== this.lastCrownLeaderId &&
          (this.skykingScores.get(nextLeader) ?? 0) >= 8
        ) {
          const leaderName = this.profiles.get(nextLeader)?.nickname ?? 'Pilot';
          if (nextLeader === this.localPlayerId) {
            this.audio.playZoneCapture();
            this.showActionCallout('CROWN CLAIMED!', '#FCEE0A', 'Defend your #1 lead!', 1750);
          } else {
            this.showActionCallout('NEW CROWN LEADER!', '#FCEE0A', `${leaderName} took #1!`, 1650);
          }
        }
        this.lastCrownLeaderId = nextLeader;
      }
    } else {
      // Apply authoritative SKYCRASH tile drops & active arena event
      this.arena.applyDropSchedule(effectiveState.tileDrops);
      const nextEvt = effectiveState.arenaEvent ?? null;
      this.arenaEvents.setEvent(nextEvt);
      if (nextEvt && nextEvt.id !== this.lastSeenArenaEventId) {
        this.lastSeenArenaEventId = nextEvt.id;
        if (!this.isHost && effectiveState.phase === 'playing') {
          const meta = ARENA_EVENT_META[nextEvt.type];
          this.audio.playEventChime();
          this.showActionCallout(meta.label, meta.color, meta.subtitle, 2400);
        }
      } else if (!nextEvt) {
        this.lastSeenArenaEventId = null;
      }
    }

    // Sync power-up orbs
    this.syncOrbVisuals(effectiveState.powerUps);

    // Mark eliminated crafts as not alive (SKYCRASH only; SKYKING respawns!)
    if (this.activeGameMode === 'skycrash') {
      for (const elimId of effectiveState.eliminatedIds) {
        const craft = this.crafts.get(elimId);
        if (craft && craft.alive && elimId !== this.localPlayerId) {
          craft.alive = false;
        }
      }
    }

    if (prevPhase !== 'gameover' && this.phase === 'gameover') {
      this.audio.setBoostActive(false);
      this.audio.playVictory();
    }

    this.emitHudNow();
  }

  private isPeerDisconnectedGraceExpired(id: string, nowPerf: number): boolean {
    if (id === this.localPlayerId) return false;
    const lastPose = this.lastRemotePoseAt.get(id) ?? 0;
    if (lastPose > 0 && nowPerf - lastPose <= 3500) {
      this.peerMissingSince.delete(id);
      return false;
    }
    if (this.livePlayerIds.size === 0 || this.livePlayerIds.has(id)) {
      this.peerMissingSince.delete(id);
      return false;
    }
    const missingSince = this.peerMissingSince.get(id);
    if (missingSince === undefined) {
      this.peerMissingSince.set(id, nowPerf);
      return false;
    }
    return nowPerf - missingSince >= 3500;
  }

  public receiveRemotePose(playerId: string, pose: PosePacket): void {
    if (!playerId || playerId === this.localPlayerId) return;
    const nowPerf = performance.now();
    // Live WebRTC pose proves this peer is connected — self-heal presence & cancel any pending purge!
    this.lastRemotePoseAt.set(playerId, nowPerf);
    this.peerMissingSince.delete(playerId);
    this.livePlayerIds.add(playerId);

    // If this peer is in the active round's spawnOrder but somehow missed initial actor setup, spawn them now
    if (
      this.mode === 'multiplayer' &&
      this.sharedMatchState &&
      !this.crafts.has(playerId) &&
      this.sharedMatchState.spawnOrder.includes(playerId)
    ) {
      const existingProfile = this.profiles.get(playerId) ?? {
        id: playerId,
        nickname: `Pilot-${playerId.slice(0, 4)}`,
        color: '#00F0FF',
        joinedAt: Date.now(),
        team: this.sharedMatchState.teams?.[playerId],
      };
      this.spawnLateRoundActor(playerId, existingProfile, this.sharedMatchState);
    }

    this.interpolator.push(playerId, pose, nowPerf);
  }

  public receiveBallSync(tuple: CompactBallTuple): void {
    if (this.isHost || this.activeGameMode !== 'skyball') return;
    this.ballInterpolator.push(tuple, performance.now());
  }

  public receiveNetEvent(event: GameNetEvent, fromId: string): void {
    const nowPerf = performance.now();

    if (event.kind === 'impulse') {
      if (event.targetId === this.localPlayerId) {
        const local = this.crafts.get(this.localPlayerId);
        if (local && local.alive) {
          const mag = Math.hypot(event.ix, event.iz);
          if (mag > 0.01) {
            const kbM = this.activeGameMode === 'skycrash' ? this.skycrashScaling.knockbackMult : 1.0;
            const dmgM = this.activeGameMode === 'skycrash' ? this.skycrashScaling.damageMult : 1.0;
            const hit = applySmashHit(
              local,
              event.ix,
              event.iz,
              mag,
              event.damage ?? 10,
              event.fromId,
              nowPerf,
              0,
              kbM,
              dmgM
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

      // In SKYBALL, host also blasts the ball from remote Shockwaves
      if (this.activeGameMode === 'skyball' && this.isHost) {
        const team = this.teamById.get(event.fromId) ?? 'cyan';
        applyShockwaveToBall(event.x, event.z, event.fromId, team, radius, this.ball);
      }

      // Apply authoritative radial Shockwave hit to local craft if in range
      if (event.fromId !== this.localPlayerId) {
        const local = this.crafts.get(this.localPlayerId);
        if (local && local.alive) {
          this.applyShockwaveToCraft(local, event.fromId, event.x, event.z, radius, nowPerf);
        }
      }
    } else if (event.kind === 'ball_kick') {
      if (this.isHost && this.activeGameMode === 'skyball' && this.skyballGoalCelebrateUntil === 0) {
        const preX = this.ball.x;
        const preZ = this.ball.z;
        const preVz = this.ball.vz;
        this.ball.vx = event.ix;
        this.ball.vy = Math.max(this.ball.vy * 0.4, event.iy);
        this.ball.vz = event.iz;
        this.ball.lastTouchId = event.strikerId;
        this.ball.lastTouchTeam = event.strikerTeam;
        // Run unified impact pipeline so Mega Saves, Power Strike tracking & FX work identically for remote players!
        this.handleBallImpactEffects(
          event.strikerId,
          event.strikerTeam,
          {
            powerShot: event.powerShot,
            isPowerStrike: Boolean(event.isPowerStrike),
            hitX: this.ball.x,
            hitY: this.ball.y,
            hitZ: this.ball.z,
          },
          preX,
          preZ,
          preVz,
          nowPerf
        );
      }
    } else if (event.kind === 'goal_fx') {
      const hex = TEAM_COLORS[event.scoringTeam].hex;
      this.particles.emitGoalExplosion(event.x, event.y, event.z, hex);
      this.audio.playGoalHorn();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.95);
      this.lastGoalSpot.set(event.x, event.y, event.z);
      this.goalSlowMoUntilEpoch = this.epochNow() + 2000;
      // Blast local craft playfully away from the goal explosion on non-hosts too!
      const local = this.crafts.get(this.localPlayerId);
      if (local && !this.isHost) {
        const dx = local.x - event.x;
        const dz = local.z - event.z;
        const dist = Math.hypot(dx, dz) || 1;
        const push = Math.max(6, 30 - dist * 0.35);
        local.vx += (dx / dist) * push;
        local.vz += (dz / dist) * push;
        local.vy = Math.max(local.vy, 7);
      }
    } else if (event.kind === 'zone_shift_fx') {
      this.audio.playZoneShift();
      this.particles.emitZoneCaptureBurst(event.x, 0.25, event.z, '#00F0FF');
      this.showActionCallout('ZONE SHIFTED!', '#00F0FF', 'Sprint to the new Neon Zone!', 1850);
    } else if (event.kind === 'boost_pad_claim') {
      if (this.isHost && this.sharedMatchState && this.activeGameMode === 'skyball') {
        const pad = SKYBALL_BOOST_PADS.find((p) => p.id === event.padId);
        const nowEpoch = this.epochNow();
        if (pad && (this.boostPadRespawns[pad.id] ?? 0) <= nowEpoch) {
          const nextRespawns = { ...this.boostPadRespawns, [pad.id]: nowEpoch + pad.respawnMs };
          this.boostPadRespawns = nextRespawns;
          this.particles.emitPickupBurst(pad.x, pad.isBig ? 1.4 : 0.4, pad.z, '#fbbf24');
          this.publishHostState({ ...this.sharedMatchState, boostPadRespawns: nextRespawns });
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
      if (this.activeGameMode === 'skyking') {
        this.recordSkykingRingOutVisual(victimId, event.killerId);
        if (this.isHost && this.sharedMatchState) {
          this.hostRegisterSkykingRingOut(victimId, event.killerId, this.epochNow());
        }
      } else {
        this.recordEliminationVisual(victimId, event.killerId);
        if (this.isHost && this.sharedMatchState) {
          this.hostRegisterElimination(victimId, event.killerId);
        }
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
    strict = false,
    teamsMap: Record<string, TeamId> = {}
  ): void {
    const profileMap = new Map(players.map((p) => [p.id, p]));
    const orderedIds: string[] = [];
    const seen = new Set<string>();
    // Always honor EVERY ID in spawnOrder (even if its profileState hasn't arrived yet!)
    // so neither Host nor Joiners can ever silently omit another player's craft/rig.
    for (const id of spawnOrder) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      orderedIds.push(id);
      if (!profileMap.has(id)) {
        profileMap.set(id, {
          id,
          nickname: `Pilot-${id.slice(0, 4)}`,
          color: '#00F0FF',
          joinedAt: Date.now(),
          team: teamsMap[id],
        });
      }
    }
    if (!strict) {
      for (const p of players) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          orderedIds.push(p.id);
        }
      }
    }

    const isSkyball = this.activeGameMode === 'skyball';

    // Store teams and profiles for everyone (including late joiners)
    orderedIds.forEach((id, idx) => {
      const p = profileMap.get(id)!;
      const team: TeamId = teamsMap[id] ?? p.team ?? (idx % 2 === 0 ? 'cyan' : 'orange');
      if (isSkyball) {
        this.teamById.set(id, team);
      }
    });

    for (const p of players) {
      const team = teamsMap[p.id] ?? p.team ?? this.teamById.get(p.id);
      const effColor = isSkyball && team ? TEAM_COLORS[team].hex : p.color;
      this.profiles.set(p.id, { ...p, color: effColor, team });
    }

    const skyballSpawns = isSkyball
      ? this.stadium.getKickoffSpawns(
          orderedIds.map((id) => ({ id, team: this.teamById.get(id) ?? 'cyan' }))
        )
      : null;
    const hexSpawns = isSkyball ? null : this.arena.getSpawnPoints(orderedIds.length);
    const mapDef = getMapDefinition(this.activeMapId);

    let cyanSlotIdx = 0;
    let orangeSlotIdx = 0;
    // Matches SkyballStadium.getKickoffSpawns slot order:
    // Slot 0 = Center Striker, Slot 1 = Left Mid, Slot 2 = Dedicated Goalie [0, 44.5], Slot 3 = Right Mid, Slot 4 = Support Striker
    const slotRoleOrder: SkyballBotRole[] = ['striker', 'midfielder', 'goalie', 'midfielder', 'striker', 'midfielder'];

    orderedIds.forEach((id, idx) => {
      const rawProfile = profileMap.get(id)!;
      const team = this.teamById.get(id) ?? rawProfile.team;
      const displayColor = isSkyball && team ? TEAM_COLORS[team].hex : rawProfile.color;
      const profile: PlayerProfile = { ...rawProfile, color: displayColor, team };
      this.profiles.set(id, profile);

      const sp = isSkyball
        ? skyballSpawns?.get(id) ?? { x: 0, z: -14, yaw: Math.PI }
        : hexSpawns![idx % hexSpawns!.length];

      const craft = createCraftKinematics(id, sp.x, sp.z, sp.yaw);
      this.crafts.set(id, craft);

      const rig = new HoverCraftRig(
        profile.nickname,
        displayColor,
        Boolean(profile.isHost),
        !isSkyball, // Show Smash % badge in SKYCRASH/SKYKING, clean team nametag in SKYBALL
        mapDef.craftStyle
      );
      rig.setNametagVisible(this.settings.showNametags && id !== this.localPlayerId);
      rig.setEmissiveMultiplier(this.settings.emissiveIntensity);
      rig.setUnderGlowEnabled(this.settings.rgbUnderglow);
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
      this.rigs.set(id, rig);

      const teamSlotIdx = isSkyball ? (team === 'cyan' ? cyanSlotIdx++ : orangeSlotIdx++) : 0;
      if (profile.isBot) {
        if (isSkyball) {
          const role = slotRoleOrder[teamSlotIdx % slotRoleOrder.length];
          this.skyballBots.set(id, new SkyballBotBrain(role, (idx + 1) * 0.31));
        } else {
          this.bots.set(id, new BotBrain((idx + 1) * 0.37));
        }
      }
    });
  }

  /** Spawns a craft + rig for a spawnOrder participant added during countdown or recovered from a profile race. */
  private spawnLateRoundActor(
    id: string,
    rawProfile: PlayerProfile,
    state: SharedMatchState
  ): void {
    if (this.crafts.has(id)) return;
    const isSkyball = this.activeGameMode === 'skyball';
    const idx = Math.max(0, state.spawnOrder.indexOf(id));
    const team: TeamId | undefined = isSkyball
      ? state.teams?.[id] ?? rawProfile.team ?? (idx % 2 === 0 ? 'cyan' : 'orange')
      : rawProfile.team;
    if (isSkyball && team) {
      this.teamById.set(id, team);
    }
    const displayColor = isSkyball && team ? TEAM_COLORS[team].hex : rawProfile.color;
    const profile: PlayerProfile = { ...rawProfile, color: displayColor, team };
    this.profiles.set(id, profile);

    let sp: { x: number; z: number; yaw: number };
    if (isSkyball) {
      const entries = state.spawnOrder.map((pid, pIdx) => ({
        id: pid,
        team: state.teams?.[pid] ?? this.teamById.get(pid) ?? (pIdx % 2 === 0 ? 'cyan' : 'orange'),
      }));
      const spawns = this.stadium.getKickoffSpawns(entries);
      sp = spawns.get(id) ?? { x: 0, z: team === 'orange' ? 14 : -14, yaw: team === 'orange' ? 0 : Math.PI };
    } else {
      const spawns = this.arena.getSpawnPoints(Math.max(state.spawnOrder.length, this.crafts.size + 1));
      sp = spawns[idx % spawns.length] ?? { x: 0, z: 0, yaw: 0 };
    }

    const craft = createCraftKinematics(id, sp.x, sp.z, sp.yaw);
    if (this.activeGameMode === 'skycrash' && state.eliminatedIds.includes(id)) {
      craft.alive = false;
      craft.y = -100;
    }
    this.crafts.set(id, craft);

    const mapDef = getMapDefinition(this.activeMapId);
    const rig = new HoverCraftRig(
      profile.nickname,
      displayColor,
      Boolean(profile.isHost),
      !isSkyball,
      mapDef.craftStyle
    );
    rig.setNametagVisible(this.settings.showNametags && id !== this.localPlayerId);
    rig.setEmissiveMultiplier(this.settings.emissiveIntensity);
    rig.setUnderGlowEnabled(this.settings.rgbUnderglow);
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
      alive: craft.alive,
      elapsed: this.elapsedSec,
    });
    this.scene.add(rig.root);
    this.rigs.set(id, rig);

    if (id === this.localPlayerId) {
      this.snapCameraBehindLocal();
    }
  }

  private fillScratchCrafts(): CraftKinematics[] {
    this.scratchCraftList.length = 0;
    for (const c of this.crafts.values()) {
      this.scratchCraftList.push(c);
    }
    return this.scratchCraftList;
  }

  private fillScratchTeamRecord(): Record<string, TeamId> {
    for (const k in this.scratchTeamRecord) {
      delete this.scratchTeamRecord[k];
    }
    for (const [tid, t] of this.teamById.entries()) {
      this.scratchTeamRecord[tid] = t;
    }
    return this.scratchTeamRecord;
  }

  private resetSkyballPositionsForKickoff(): void {
    const entries = Array.from(this.crafts.keys()).map((id) => ({
      id,
      team: this.teamById.get(id) ?? 'cyan',
    }));
    const spawns = this.stadium.getKickoffSpawns(entries);
    for (const [id, craft] of this.crafts.entries()) {
      const sp = spawns.get(id);
      if (!sp) continue;
      craft.x = sp.x;
      craft.y = CRAFT_HOVER_HEIGHT;
      craft.z = sp.z;
      craft.vx = 0;
      craft.vy = 0;
      craft.vz = 0;
      craft.yaw = sp.yaw;
      craft.pitch = 0;
      craft.roll = 0;
      craft.stamina = 100;
      craft.knockbackUntil = 0;
      craft.flipDashUntil = 0;
      craft.boosting = false;
    }
    this.ball = createInitialBall();
    this.ballInterpolator.clear();
    this.interpolator.clear();
    this.snapCameraBehindLocal();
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
    this.skyballBots.clear();
    this.teamById.clear();
    this.lastRemotePoseAt.clear();
    this.peerMissingSince.clear();
    this.arenaEvents.clear();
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
      const vis = createPowerUpArtifact(orb, this.settings.emissiveIntensity);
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
    const inGoalSlowMo =
      this.activeGameMode === 'skyball' &&
      this.phase === 'playing' &&
      syncedEpoch < this.goalSlowMoUntilEpoch;
    const inHitStop = nowPerf < this.hitStopUntilPerf;

    while (this.accumulator >= FIXED_DT) {
      if (!inHitStop) {
        const simDt = inGoalSlowMo ? FIXED_DT * 0.28 : FIXED_DT;
        this.fixedUpdate(simDt, nowPerf, syncedEpoch);
      }
      this.accumulator -= FIXED_DT;
    }

    const renderDt = inGoalSlowMo ? rawDt * 0.35 : rawDt;
    this.renderUpdate(renderDt, nowPerf, syncedEpoch);
    if (!this.settings.bloomEnabled) {
      // Skip post-processing entirely (tone mapping is applied by the renderer directly)
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    const hudInterval = this.mode === 'lobby' ? 250 : this.quality === 'high' ? 65 : 100;
    if (nowPerf - this.lastHudEmit > hudInterval) {
      this.lastHudEmit = nowPerf;
      this.emitHudNow();
    }
  };

  private fixedUpdate(dt: number, nowPerf: number, nowEpoch: number): void {
    if (this.mode === 'lobby') {
      return;
    }

    if (this.activeGameMode === 'skyball') {
      this.fixedUpdateSkyball(dt, nowPerf, nowEpoch);
      return;
    }

    if (this.activeGameMode === 'skyking') {
      this.fixedUpdateSkyking(dt, nowPerf, nowEpoch);
      return;
    }

    // Countdown tick & audio (SKYCRASH)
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

      const wasOffEdge = !this.arena.isSupported(localCraft.x, localCraft.z) || localCraft.y < CRAFT_HOVER_HEIGHT - 0.5;
      const res = stepCraftKinematics(localCraft, localInput, this.arena, dt, nowPerf, allowControls);
      if (res.recoveryTriggered) {
        this.audio.playPowerUpPickup();
        this.particles.emitPickupBurst(localCraft.x, localCraft.y + 0.1, localCraft.z, '#38e8ff');
        this.particles.spawnShockwaveRing(localCraft.x, localCraft.y, localCraft.z, '#38e8ff', 4.2);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
        if (wasOffEdge) {
          this.showActionCallout('CLUTCH SAVE!', '#38e8ff', 'Emergency Thruster Recovery', 1650);
        }
      }

      if (allowControls && localCraft.alive) {
        const evtRes = this.arenaEvents.applyCraftInteraction(localCraft, nowPerf, nowEpoch);
        if (evtRes.jumpTriggered) {
          this.audio.playJumpPad();
          this.particles.spawnShockwaveRing(evtRes.fxX, evtRes.fxY, evtRes.fxZ, '#22d3ee', 5.2);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
          this.showActionCallout('SKY LAUNCH!', '#22d3ee', 'Jump Pad Boost', 1350);
        } else if (evtRes.speedRingTriggered) {
          this.audio.playPowerUpPickup();
          this.particles.emitPickupBurst(evtRes.fxX, evtRes.fxY, evtRes.fxZ, '#fbbf24');
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
          this.showActionCallout('HYPER SPEED!', '#fbbf24', 'Speed Ring Overdrive', 1400);
        } else if (evtRes.pillarBounced) {
          this.audio.playCollision(0.55);
          this.particles.emitCollisionSparks(evtRes.fxX, evtRes.fxY, evtRes.fxZ, '#c084fc', '#ffffff', 0.75);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
        }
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
      const allCrafts = this.fillScratchCrafts();
      const activeEvent = this.arenaEvents.getActiveEvent();
      for (const [id, brain] of this.bots.entries()) {
        const bot = this.crafts.get(id);
        if (!bot) continue;
        const botInput = brain.computeInput(
          bot,
          allCrafts,
          this.activeOrbs,
          this.arena,
          nowPerf,
          activeEvent
        );
        if (allowControls && botInput.usePowerUp && bot.alive && bot.heldPowerUp) {
          this.activatePowerUp(bot, nowPerf);
        }
        const res = stepCraftKinematics(bot, botInput, this.arena, dt, nowPerf, allowControls);
        if (res.recoveryTriggered) {
          this.particles.emitPickupBurst(bot.x, bot.y + 0.1, bot.z, '#38e8ff');
        }
        if (allowControls && bot.alive) {
          const evtRes = this.arenaEvents.applyCraftInteraction(bot, nowPerf, nowEpoch);
          if (evtRes.jumpTriggered) {
            this.particles.spawnShockwaveRing(evtRes.fxX, evtRes.fxY, evtRes.fxZ, '#22d3ee', 4.5);
          } else if (evtRes.pillarBounced) {
            this.particles.emitCollisionSparks(evtRes.fxX, evtRes.fxY, evtRes.fxZ, '#c084fc', '#ffffff', 0.6);
          }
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
            const col = resolveSoloPairCollision(
              a,
              b,
              nowPerf,
              this.skycrashScaling.knockbackMult,
              this.skycrashScaling.damageMult
            );
            if (col.occurred) {
              const colorA = col.shieldClang ? '#00ffa6' : (this.profiles.get(a.id)?.color ?? '#00f5ff');
              const colorB = this.profiles.get(b.id)?.color ?? '#ff6b35';
              this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity);
              if (a.id === this.localPlayerId || b.id === this.localPlayerId) {
                if (col.shieldClang) {
                  this.audio.playShieldActivate();
                } else {
                  this.audio.playCollision(col.intensity);
                  if (this.settings.hitStop && col.intensity > 1.12) {
                    this.hitStopUntilPerf = Math.max(this.hitStopUntilPerf, nowPerf + 40);
                  }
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

      // Solo arena shrink, tactical arena events & power-up spawner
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

          const col = resolveCollisionOnVictim(
            localCraft,
            other,
            nowPerf,
            this.skycrashScaling.knockbackMult,
            this.skycrashScaling.damageMult
          );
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
              if (this.settings.hitStop && col.intensity > 1.12) {
                this.hitStopUntilPerf = Math.max(this.hitStopUntilPerf, nowPerf + 40);
              }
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

      // Multiplayer Host director (shrinking tiles, arena events & power-up spawns)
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
    const kbM = this.activeGameMode === 'skycrash' ? this.skycrashScaling.knockbackMult : 1.0;
    const dmgM = this.activeGameMode === 'skycrash' ? this.skycrashScaling.damageMult : 1.0;
    const hit = applySmashHit(
      target,
      dx / dist,
      dz / dist,
      baseForce,
      rawDamage,
      fromId,
      nowPerf,
      5.5 * falloff,
      kbM,
      dmgM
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

    if (type === 'repair') {
      craft.damage = Math.max(0, craft.damage - REPAIR_DAMAGE_REDUCTION);
      craft.stamina = 100;
      craft.knockbackUntil = 0;
      this.particles.emitPickupBurst(craft.x, craft.y + 0.3, craft.z, '#4ade80');
      this.particles.spawnShockwaveRing(craft.x, craft.y, craft.z, '#4ade80', 5.2);
      if (craft.id === this.localPlayerId) {
        this.audio.playRepair();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.2);
        this.showActionCallout('HULL REPAIRED!', '#4ade80', 'Stability Restored & Full Boost', 1650);
      }
    } else if (type === 'super_boost') {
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

      if (this.activeGameMode === 'skyball' && (this.mode === 'solo' || this.isHost)) {
        const team = this.teamById.get(craft.id) ?? 'cyan';
        const hitBall = applyShockwaveToBall(
          craft.x,
          craft.z,
          craft.id,
          team,
          SHOCKWAVE_RADIUS,
          this.ball
        );
        if (hitBall && craft.id === this.localPlayerId) {
          this.audio.playBallKick(true);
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
        if (!this.survivalSecById.has(victimId)) {
          const survived = Math.max(0, Math.round((this.epochNow() - this.matchStartEpoch) / 1000));
          this.survivalSecById.set(victimId, survived);
        }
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

        if (killerId === this.localPlayerId) {
          this.showActionCallout('RING OUT!', '#f97316', `Knocked out ${victimProfile.nickname}!`, 1900);
        } else if (victimId === this.localPlayerId) {
          this.showActionCallout(
            'RING OUT!',
            '#ef4444',
            killerProfile ? `Eliminated by ${killerProfile.nickname}` : 'Fell into the sky chasm',
            2100
          );
        }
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
      this.mvpHighlights = this.buildMvpHighlights(this.scoreboard, 'skycrash');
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
      const mvps = this.buildMvpHighlights(board, 'skycrash');
      this.mvpHighlights = mvps;

      this.publishHostState({
        ...this.sharedMatchState,
        phase: 'gameover',
        eliminatedIds: nextElims,
        killCounts: nextKills,
        totalWins: nextWins,
        winnerId,
        scoreboard: board,
        mvpHighlights: mvps,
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
    const allProfiles = Array.from(this.profiles.values()).filter((p) => this.crafts.has(p.id));
    const total = allProfiles.length;
    const finalElapsed = Math.max(1, Math.round((this.epochNow() - this.matchStartEpoch) / 1000));

    const rows: ScoreRow[] = allProfiles.map((p) => {
      const elimIdx = eliminatedOrder.indexOf(p.id);
      const isWinnerOrAlive = p.id === winnerId || elimIdx === -1;
      const placement = isWinnerOrAlive ? 1 : total - elimIdx;
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        isBot: p.isBot,
        placement,
        knockouts: this.killCounts.get(p.id) ?? 0,
        saves: 0,
        survivalSec: isWinnerOrAlive ? finalElapsed : (this.survivalSecById.get(p.id) ?? 0),
        totalWins: winsMap.get(p.id) ?? 0,
        alive: isWinnerOrAlive,
      };
    });

    rows.sort((a, b) => a.placement - b.placement || b.knockouts - a.knockouts);
    return rows;
  }

  private buildMvpHighlights(rows: ScoreRow[], gameMode: GameMode): MvpHighlight[] {
    if (rows.length === 0) return [];
    const highlights: MvpHighlight[] = [];

    if (gameMode === 'skyking') {
      const zoneKing = [...rows].sort((a, b) => b.saves - a.saves || a.placement - b.placement)[0];
      if (zoneKing) {
        highlights.push({
          label: 'ZONE KING',
          playerName: zoneKing.nickname,
          playerColor: zoneKing.color,
          statText: `${Math.round(zoneKing.saves)} PTS`,
        });
      }
      const topKo = [...rows].sort((a, b) => b.knockouts - a.knockouts || a.placement - b.placement)[0];
      if (topKo && topKo.knockouts > 0) {
        highlights.push({
          label: 'APEX BRAWLER',
          playerName: topKo.nickname,
          playerColor: topKo.color,
          statText: `${topKo.knockouts} KO${topKo.knockouts === 1 ? '' : 's'}`,
        });
      }
      return highlights;
    }

    if (gameMode === 'skycrash') {
      const topKo = [...rows].sort((a, b) => b.knockouts - a.knockouts || a.placement - b.placement)[0];
      if (topKo && topKo.knockouts > 0) {
        highlights.push({
          label: 'MOST KNOCKOUTS',
          playerName: topKo.nickname,
          playerColor: topKo.color,
          statText: `${topKo.knockouts} KO${topKo.knockouts === 1 ? '' : 's'}`,
        });
      }
      const longest = [...rows].sort((a, b) => b.survivalSec - a.survivalSec || a.placement - b.placement)[0];
      if (longest) {
        const m = Math.floor(longest.survivalSec / 60);
        const s = longest.survivalSec % 60;
        highlights.push({
          label: 'LONGEST SURVIVAL',
          playerName: longest.nickname,
          playerColor: longest.color,
          statText: `${m}:${String(s).padStart(2, '0')}`,
        });
      }
    } else {
      const topScorer = [...rows].sort((a, b) => b.knockouts - a.knockouts || a.placement - b.placement)[0];
      if (topScorer && topScorer.knockouts > 0) {
        highlights.push({
          label: 'TOP SCORER',
          playerName: topScorer.nickname,
          playerColor: topScorer.color,
          statText: `${topScorer.knockouts} Goal${topScorer.knockouts === 1 ? '' : 's'}`,
        });
      }
      const topSaver = [...rows].sort((a, b) => b.saves - a.saves || a.placement - b.placement)[0];
      if (topSaver && topSaver.saves > 0) {
        highlights.push({
          label: 'WALL OF STEEL',
          playerName: topSaver.nickname,
          playerColor: topSaver.color,
          statText: `${topSaver.saves} Save${topSaver.saves === 1 ? '' : 's'}`,
        });
      }
      const mvp = [...rows].sort(
        (a, b) =>
          (b.knockouts * 2 + b.saves) - (a.knockouts * 2 + a.saves) || a.placement - b.placement
      )[0];
      if (mvp) {
        highlights.push({
          label: 'MATCH MVP',
          playerName: mvp.nickname,
          playerColor: mvp.color,
          statText: `${mvp.knockouts}G · ${mvp.saves}S`,
        });
      }
    }

    return highlights;
  }

  private generateArenaEvent(nowEpoch: number): { event: ActiveArenaEvent; bonusOrbs: PowerUpOrb[] } | null {
    const intact = this.arena.getIntactTiles();
    if (intact.length < 12) return null;

    const pool = ARENA_EVENT_TYPES.filter((t) => t !== this.lastArenaEventType);
    const type = pool[Math.floor(Math.random() * pool.length)] ?? 'jump_pads';
    this.lastArenaEventType = type;

    const spots: Array<{ x: number; z: number }> = [];
    const bonusOrbs: PowerUpOrb[] = [];

    if (type === 'mega_drop') {
      spots.push({ x: 0, z: 0 });
      const megaCount = Math.max(
        2,
        Math.min(6, Math.round(1 + this.skycrashScaling.participantCount * 0.5))
      );
      const centerTiles = intact
        .filter((t) => t.ring <= 3 && !this.activeOrbs.some((o) => o.tileKey === t.key))
        .sort(() => Math.random() - 0.5)
        .slice(0, megaCount);
      for (const tile of centerTiles) {
        const orbType = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
        bonusOrbs.push({
          id: `mega-${nowEpoch}-${tile.key}`,
          type: orbType,
          tileKey: tile.key,
          x: tile.x,
          z: tile.z,
          spawnedAt: nowEpoch,
        });
      }
    } else {
      // Pick 3..4 well-spaced intact tiles on mid-rings (adapts spacing cleanly for 6-ring duels vs 11-ring grand arenas)
      const spotTarget = this.skycrashScaling.arenaRings <= 7 ? 3 : 4;
      const minSpacing = this.skycrashScaling.arenaRings <= 7 ? 9.5 : 13.0;
      const maxRing = Math.max(2, this.currentShrinkRing - 2);
      const minRing = Math.max(2, Math.floor(maxRing * 0.45));
      const candidates = intact
        .filter((t) => t.ring >= minRing && t.ring <= maxRing)
        .sort(() => Math.random() - 0.5);
      for (const t of candidates) {
        if (spots.length >= spotTarget) break;
        const farEnough = spots.every((s) => Math.hypot(s.x - t.x, s.z - t.z) >= minSpacing);
        if (farEnough) {
          spots.push({ x: Number(t.x.toFixed(1)), z: Number(t.z.toFixed(1)) });
        }
      }
      if (spots.length === 0) return null;
    }

    return {
      event: {
        id: `evt-${nowEpoch}-${type}`,
        type,
        startedAtEpoch: nowEpoch,
        expiresAtEpoch: nowEpoch + ARENA_EVENT_DURATION_MS,
        spots,
      },
      bonusOrbs,
    };
  }

  private updateSoloDirector(nowEpoch: number): void {
    const sc = this.skycrashScaling;

    // Shrink outermost remaining ring (4-stage collapse scaled to participant count!)
    if (this.currentShrinkRing >= 1 && nowEpoch >= this.nextShrinkAtEpoch) {
      const ringToDrop = this.currentShrinkRing;
      this.currentShrinkRing -= 1;
      this.nextShrinkAtEpoch = nowEpoch + sc.shrinkIntervalMs;

      const ringList = this.arena.ringTiles.get(ringToDrop) ?? [];
      const schedule: Record<string, { warnAt: number; dropAt: number }> = {};
      ringList.forEach((tile, idx) => {
        const stagger = (idx % 6) * 180 + Math.random() * 260;
        const warnAt = nowEpoch + stagger;
        schedule[tile.key] = {
          warnAt,
          dropAt: warnAt + sc.tileWarningDurationMs,
        };
      });
      this.arena.applyDropSchedule(schedule);
      this.shrinkWarningText =
        ringToDrop === 1 ? 'FINAL RING — SUDDEN DEATH!' : `RING ${ringToDrop} CRACKING!`;
    }

    if (this.shrinkWarningText && nowEpoch > this.nextShrinkAtEpoch - sc.shrinkIntervalMs + 5200) {
      this.shrinkWarningText = null;
    }

    // Tactical mid-round Arena Events!
    if (nowEpoch >= this.nextArenaEventAtEpoch) {
      this.nextArenaEventAtEpoch = nowEpoch + sc.arenaEventIntervalMs;
      const gen = this.generateArenaEvent(nowEpoch);
      if (gen) {
        this.arenaEvents.setEvent(gen.event);
        const meta = ARENA_EVENT_META[gen.event.type];
        this.audio.playEventChime();
        this.showActionCallout(meta.label, meta.color, meta.subtitle, 2400);
        if (gen.bonusOrbs.length > 0) {
          this.syncOrbVisuals([...this.activeOrbs, ...gen.bonusOrbs]);
        }
      }
    }

    // Prune orphaned power-ups whose tile has dropped into the chasm (zero floating air relics!)
    const validSoloOrbs = this.activeOrbs.filter((orb) => {
      const t = this.arena.getTileAt(orb.x, orb.z);
      const stillSupported = Boolean(
        t && (t.phase === 'intact' || t.phase === 'cracked' || t.phase === 'shaking')
      );
      if (!stillSupported) {
        this.particles.emitPickupBurst(orb.x, 1.0, orb.z, POWERUP_META[orb.type].color);
      }
      return stillSupported;
    });
    if (validSoloOrbs.length !== this.activeOrbs.length) {
      this.syncOrbVisuals(validSoloOrbs);
    }

    // Spawn power-ups on intact tiles — scales rate, active cap & multi-orb bursts with player count!
    if (nowEpoch >= this.nextPowerUpAtEpoch && this.activeOrbs.length < sc.maxActivePowerUps) {
      this.nextPowerUpAtEpoch = nowEpoch + sc.powerUpIntervalMs;
      const lowRatio = this.activeOrbs.length < Math.ceil(sc.maxActivePowerUps * 0.55);
      const burstTarget =
        sc.participantCount >= 9 && lowRatio
          ? 3
          : sc.participantCount >= 5 && lowRatio
            ? 2
            : 1;
      const spawned = this.createRandomPowerUpOrbs(
        nowEpoch,
        Math.min(burstTarget, sc.maxActivePowerUps - this.activeOrbs.length),
        this.activeOrbs
      );
      if (spawned.length > 0) {
        this.syncOrbVisuals([...this.activeOrbs, ...spawned]);
      }
    }
  }

  private updateMultiplayerHostDirector(nowEpoch: number): void {
    if (!this.sharedMatchState) return;
    const sc = this.skycrashScaling;

    // Disconnected players are eliminated after a 3.5s grace window so brief blips never kill live peers
    const nowPerf = performance.now();
    if (this.livePlayerIds.size > 0) {
      for (const id of this.sharedMatchState.spawnOrder) {
        if (
          this.isPeerDisconnectedGraceExpired(id, nowPerf) &&
          !this.sharedMatchState.eliminatedIds.includes(id)
        ) {
          this.hostRegisterElimination(id, null);
          return;
        }
      }
    }
    let dirty = false;
    let nextState = this.sharedMatchState;

    // Schedule next ring collapse using host's dynamic scaling parameters
    if (this.currentShrinkRing >= 1 && nowEpoch >= this.nextShrinkAtEpoch) {
      const ringToDrop = this.currentShrinkRing;
      this.currentShrinkRing -= 1;
      this.nextShrinkAtEpoch = nowEpoch + sc.shrinkIntervalMs;

      const ringList = this.arena.ringTiles.get(ringToDrop) ?? [];
      const nextDrops = { ...nextState.tileDrops };
      ringList.forEach((tile, idx) => {
        const stagger = (idx % 6) * 180 + Math.random() * 260;
        const warnAt = nowEpoch + stagger;
        nextDrops[tile.key] = {
          warnAt,
          dropAt: warnAt + sc.tileWarningDurationMs,
        };
      });

      nextState = {
        ...nextState,
        tileDrops: nextDrops,
        shrinkRingIndex: this.currentShrinkRing,
      };
      this.shrinkWarningText =
        ringToDrop === 1 ? 'FINAL RING — SUDDEN DEATH!' : `RING ${ringToDrop} CRACKING!`;
      dirty = true;
    }

    if (this.shrinkWarningText && nowEpoch > this.nextShrinkAtEpoch - sc.shrinkIntervalMs + 5200) {
      this.shrinkWarningText = null;
    }

    // Clear expired arenaEvent or spawn a new synced tactical mid-round event
    if (nextState.arenaEvent && nowEpoch >= nextState.arenaEvent.expiresAtEpoch) {
      nextState = { ...nextState, arenaEvent: null };
      this.arenaEvents.setEvent(null);
      dirty = true;
    }
    if (nowEpoch >= this.nextArenaEventAtEpoch) {
      this.nextArenaEventAtEpoch = nowEpoch + sc.arenaEventIntervalMs;
      const gen = this.generateArenaEvent(nowEpoch);
      if (gen) {
        this.arenaEvents.setEvent(gen.event);
        const meta = ARENA_EVENT_META[gen.event.type];
        this.audio.playEventChime();
        this.showActionCallout(meta.label, meta.color, meta.subtitle, 2400);
        nextState = {
          ...nextState,
          arenaEvent: gen.event,
          powerUps:
            gen.bonusOrbs.length > 0
              ? [...nextState.powerUps, ...gen.bonusOrbs]
              : nextState.powerUps,
        };
        dirty = true;
      }
    }

    // Prune orphaned power-ups whose underlying tile has dropped
    const supportedMpOrbs = nextState.powerUps.filter((orb) => {
      const t = this.arena.getTileAt(orb.x, orb.z);
      return Boolean(t && (t.phase === 'intact' || t.phase === 'cracked' || t.phase === 'shaking'));
    });
    if (supportedMpOrbs.length !== nextState.powerUps.length) {
      nextState = { ...nextState, powerUps: supportedMpOrbs };
      dirty = true;
    }

    // Spawn power-ups — scales rate, active cap & multi-orb bursts with player count!
    if (nowEpoch >= this.nextPowerUpAtEpoch && nextState.powerUps.length < sc.maxActivePowerUps) {
      this.nextPowerUpAtEpoch = nowEpoch + sc.powerUpIntervalMs;
      const lowRatio = nextState.powerUps.length < Math.ceil(sc.maxActivePowerUps * 0.55);
      const burstTarget =
        sc.participantCount >= 9 && lowRatio
          ? 3
          : sc.participantCount >= 5 && lowRatio
            ? 2
            : 1;
      const spawned = this.createRandomPowerUpOrbs(
        nowEpoch,
        Math.min(burstTarget, sc.maxActivePowerUps - nextState.powerUps.length),
        nextState.powerUps
      );
      if (spawned.length > 0) {
        nextState = {
          ...nextState,
          powerUps: [...nextState.powerUps, ...spawned],
        };
        dirty = true;
      }
    }

    if (dirty) {
      this.publishHostState(nextState);
    }
  }

  private getShrinkPhaseLabel(): string {
    const startRings = this.skycrashScaling.arenaRings;
    if (this.currentShrinkRing >= startRings) return 'Tactical Opening';
    if (this.currentShrinkRing >= Math.ceil(startRings * 0.65)) return 'Outer Rings Cracking';
    if (this.currentShrinkRing >= 3) return 'Arena Shrinking';
    return 'Sudden Death!';
  }

  private createRandomPowerUpOrbs(
    nowEpoch: number,
    count: number,
    existingOrbs: PowerUpOrb[]
  ): PowerUpOrb[] {
    if (count <= 0) return [];
    const occupied = new Set(existingOrbs.map((o) => o.tileKey));
    const intact = this.arena
      .getIntactTiles()
      .filter((t) => !occupied.has(t.key))
      .sort(() => Math.random() - 0.5);
    const out: PowerUpOrb[] = [];
    for (let i = 0; i < Math.min(count, intact.length); i++) {
      const tile = intact[i];
      const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
      out.push({
        id: `orb-${nowEpoch}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        tileKey: tile.key,
        x: tile.x,
        z: tile.z,
        spawnedAt: nowEpoch,
      });
    }
    return out;
  }

  private publishHostState(next: SharedMatchState): void {
    this.sharedMatchState = next;
    this.callbacks.onHostUpdateMatch(next);
  }

  private getSkyballTimeRemainingMs(nowEpoch: number): number {
    if (this.skyballOvertime) return 0;
    if (this.skyballClockAnchorEpoch <= 0) {
      return Math.max(0, this.skyballClockMsRemaining);
    }
    return Math.max(0, this.skyballClockMsRemaining - (nowEpoch - this.skyballClockAnchorEpoch));
  }

  private fixedUpdateSkyball(dt: number, nowPerf: number, nowEpoch: number): void {
    // 1. Initial round 3-2-1 countdown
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
          this.skyballClockAnchorEpoch = nowEpoch;
        } else if (this.mode === 'multiplayer' && this.isHost && this.sharedMatchState) {
          this.phase = 'playing';
          this.skyballClockAnchorEpoch = nowEpoch;
          this.publishHostState({
            ...this.sharedMatchState,
            phase: 'playing',
            skyballClockMsRemaining: this.skyballClockMsRemaining,
            skyballClockAnchorEpoch: nowEpoch,
          });
        }
      }
    }

    // 2. Post-goal 3-2-1 kickoff freeze countdown
    const inKickoffFreeze =
      this.phase === 'playing' &&
      this.skyballKickoffEndEpoch > 0 &&
      nowEpoch < this.skyballKickoffEndEpoch;

    if (inKickoffFreeze) {
      const remMs = this.skyballKickoffEndEpoch - nowEpoch;
      const countNum = Math.ceil(remMs / 1000);
      if (countNum >= 1 && countNum <= 3 && countNum !== this.lastCountdownBeep) {
        this.lastCountdownBeep = countNum;
        this.audio.playCountdownBeep(false);
      }
    } else if (
      this.phase === 'playing' &&
      this.skyballKickoffEndEpoch > 0 &&
      nowEpoch >= this.skyballKickoffEndEpoch
    ) {
      this.skyballKickoffEndEpoch = 0;
      this.lastCountdownBeep = 0;
      this.audio.playCountdownBeep(true);
      if (this.mode === 'solo' || this.isHost) {
        this.skyballClockAnchorEpoch = this.skyballOvertime ? 0 : nowEpoch;
        if (this.mode === 'multiplayer' && this.isHost && this.sharedMatchState) {
          this.publishHostState({
            ...this.sharedMatchState,
            skyballClockMsRemaining: this.skyballClockMsRemaining,
            skyballClockAnchorEpoch: this.skyballClockAnchorEpoch,
            skyballKickoffEndEpoch: 0,
          });
        }
      }
    }

    const celebratingGoal = this.skyballGoalCelebrateUntil > nowEpoch;
    const allowControls = this.phase === 'playing' && !inKickoffFreeze;
    const localInput = this.input.sample();
    const localCraft = this.crafts.get(this.localPlayerId);

    // 3. Step local craft inside 1.5x curved-corner stadium
    if (localCraft) {
      if (allowControls && localInput.usePowerUp && localCraft.heldPowerUp) {
        this.activatePowerUp(localCraft, nowPerf);
      } else if (allowControls && localInput.usePowerUp && !localCraft.heldPowerUp) {
        // Shift/E with no orb triggers Quick Flip Power-Strike Dash!
        localInput.quickFlip = true;
      }

      const stepRes = stepSkyballCraft(localCraft, localInput, dt, nowPerf, allowControls);
      if (stepRes.flipTriggered) {
        this.audio.playPowerStrike();
        this.particles.spawnShockwaveRing(localCraft.x, localCraft.y, localCraft.z, '#fbbf24', 4.4);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      }
      this.audio.setBoostActive(
        allowControls && localCraft.boosting,
        isSuperBoostActive(localCraft, nowPerf)
      );
    }

    // 4. Solo mode: step upgraded pro-tactical soccer bots + boost pads + pairwise collisions + authoritative ball
    if (this.mode === 'solo') {
      const allCrafts = this.fillScratchCrafts();
      const teamRecord = this.fillScratchTeamRecord();
      for (const [id, brain] of this.skyballBots.entries()) {
        const bot = this.crafts.get(id);
        if (!bot) continue;
        const team = this.teamById.get(id) ?? 'orange';
        const botInput = brain.computeInput(
          bot,
          team,
          this.ball,
          this.activeOrbs,
          nowPerf,
          this.boostPadRespawns,
          nowEpoch,
          allCrafts,
          teamRecord
        );
        if (allowControls && botInput.usePowerUp && bot.heldPowerUp) {
          this.activatePowerUp(bot, nowPerf);
        }
        const bRes = stepSkyballCraft(bot, botInput, dt, nowPerf, allowControls);
        if (bRes.flipTriggered) {
          this.particles.spawnShockwaveRing(bot.x, bot.y, bot.z, '#fbbf24', 3.8);
        }
      }

      if (allowControls) {
        // 14 Respawning Boost Pads
        for (const craft of allCrafts) {
          this.checkSkyballBoostPads(craft, nowPerf, nowEpoch);
        }

        // Craft-to-craft bumps
        for (let i = 0; i < allCrafts.length; i++) {
          for (let j = i + 1; j < allCrafts.length; j++) {
            const a = allCrafts[i];
            const b = allCrafts[j];
            const col = resolveSoloPairCollision(a, b, nowPerf);
            if (col.occurred) {
              a.damage = Math.min(45, a.damage);
              b.damage = Math.min(45, b.damage);
              const colorA = this.profiles.get(a.id)?.color ?? '#00e5ff';
              const colorB = this.profiles.get(b.id)?.color ?? '#ff7a1a';
              this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity * 0.7);
              if (a.id === this.localPlayerId || b.id === this.localPlayerId) {
                this.audio.playCollision(col.intensity * 0.75);
                this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.35);
              }
            }
          }
        }

        // Craft-to-ball collisions + Mega Save & Power-Strike detection
        if (!celebratingGoal) {
          for (const craft of allCrafts) {
            const team = this.teamById.get(craft.id) ?? 'cyan';
            const preVz = this.ball.vz;
            const preZ = this.ball.z;
            const preX = this.ball.x;
            const hit = resolveCraftBallCollision(craft, team, this.ball, nowPerf, true);
            if (hit.hit) {
              this.handleBallImpactEffects(craft.id, team, hit, preX, preZ, preVz, nowPerf);
            }
          }
        }

        // Power-up pickups
        for (const craft of allCrafts) {
          if (!craft.heldPowerUp) {
            this.checkPowerUpPickup(craft, nowPerf);
          }
        }
      }

      if (this.phase === 'playing') {
        this.stepAuthoritativeSkyballDirector(dt, nowEpoch, celebratingGoal, inKickoffFreeze);
      }
    } else if (this.mode === 'multiplayer') {
      // Sample remote players from interpolator
      for (const [id, craft] of this.crafts.entries()) {
        if (id === this.localPlayerId) continue;
        if (this.isPeerDisconnectedGraceExpired(id, nowPerf)) continue;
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
          craft.alive = true;
          craft.damage = sampled.damage ?? 0;
        }
      }

      if (allowControls && localCraft) {
        // Local boost pad pickup
        this.checkSkyballBoostPads(localCraft, nowPerf, nowEpoch);

        for (const [otherId, other] of this.crafts.entries()) {
          if (otherId === this.localPlayerId || !other.alive) continue;
          const lastHit = this.lastLocalRemoteHitAt.get(otherId) ?? 0;
          if (nowPerf - lastHit <= 140) continue;
          const col = resolveCollisionOnVictim(localCraft, other, nowPerf);
          if (col.occurred) {
            localCraft.damage = Math.min(45, localCraft.damage);
            this.lastLocalRemoteHitAt.set(otherId, nowPerf);
            const colorA = this.profiles.get(this.localPlayerId)?.color ?? '#00e5ff';
            const colorB = this.profiles.get(otherId)?.color ?? '#ff7a1a';
            this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity * 0.7);
            this.audio.playCollision(col.intensity * 0.75);
            this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.35);
          }
        }

        if (!celebratingGoal && !inKickoffFreeze) {
          const myTeam = this.teamById.get(this.localPlayerId) ?? 'cyan';
          if (this.isHost) {
            for (const craft of this.crafts.values()) {
              if (!craft.alive) continue;
              const team = this.teamById.get(craft.id) ?? 'cyan';
              const preVz = this.ball.vz;
              const preZ = this.ball.z;
              const preX = this.ball.x;
              const hit = resolveCraftBallCollision(craft, team, this.ball, nowPerf, true);
              if (hit.hit) {
                this.handleBallImpactEffects(craft.id, team, hit, preX, preZ, preVz, nowPerf);
              }
            }
          } else if (nowPerf - this.lastBallHitLocalAt > 95) {
            const preVz = this.ball.vz;
            const preZ = this.ball.z;
            const preX = this.ball.x;
            const hit = resolveCraftBallCollision(localCraft, myTeam, this.ball, nowPerf, true);
            if (hit.hit) {
              this.lastBallHitLocalAt = nowPerf;
              this.handleBallImpactEffects(this.localPlayerId, myTeam, hit, preX, preZ, preVz, nowPerf);
              if (this.sharedMatchState?.hostId) {
                this.callbacks.onSendEvent({
                  kind: 'ball_kick',
                  targetId: this.sharedMatchState.hostId,
                  strikerId: this.localPlayerId,
                  strikerTeam: myTeam,
                  ix: Number(hit.ix.toFixed(2)),
                  iy: Number(hit.iy.toFixed(2)),
                  iz: Number(hit.iz.toFixed(2)),
                  powerShot: hit.powerShot,
                  isPowerStrike: hit.isPowerStrike,
                });
              }
            }
          }
        }

        if (!localCraft.heldPowerUp) {
          this.checkPowerUpPickup(localCraft, nowPerf);
        }
      }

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
          alive: true,
          damage: Math.round(localCraft.damage),
        });
      }

      if (this.isHost) {
        if (this.phase === 'playing') {
          this.stepAuthoritativeSkyballDirector(dt, nowEpoch, celebratingGoal, inKickoffFreeze);
        }
        if (nowPerf - this.lastBallBroadcast >= POSE_BROADCAST_INTERVAL_MS) {
          this.lastBallBroadcast = nowPerf;
          this.callbacks.onSendBallSync(packBallTuple(this.ball, nowEpoch));
        }
      } else {
        this.ballInterpolator.sample(this.ball, nowPerf);
      }
    }
  }

  private checkSkyballBoostPads(craft: CraftKinematics, nowPerf: number, nowEpoch: number): void {
    if (craft.stamina >= 99.5) return;
    for (const pad of SKYBALL_BOOST_PADS) {
      if ((this.boostPadRespawns[pad.id] ?? 0) > nowEpoch) continue;
      const dx = craft.x - pad.x;
      const dz = craft.z - pad.z;
      if (dx * dx + dz * dz <= pad.radius * pad.radius) {
        craft.stamina = Math.min(100, craft.stamina + pad.amount);
        this.particles.emitPickupBurst(pad.x, pad.isBig ? 1.3 : 0.4, pad.z, '#fbbf24');
        if (craft.id === this.localPlayerId) {
          this.audio.playPowerUpPickup();
        }
        if (this.mode === 'solo' || this.isHost) {
          const nextRespawns = { ...this.boostPadRespawns, [pad.id]: nowEpoch + pad.respawnMs };
          this.boostPadRespawns = nextRespawns;
          if (this.mode === 'multiplayer' && this.sharedMatchState) {
            this.publishHostState({ ...this.sharedMatchState, boostPadRespawns: nextRespawns });
          }
        } else if (this.sharedMatchState?.hostId) {
          const prevClaim = this.pendingBoostPadClaims.get(pad.id) ?? 0;
          if (nowPerf - prevClaim > 600) {
            this.pendingBoostPadClaims.set(pad.id, nowPerf);
            this.boostPadRespawns[pad.id] = nowEpoch + pad.respawnMs;
            this.callbacks.onSendEvent({
              kind: 'boost_pad_claim',
              targetId: this.sharedMatchState.hostId,
              padId: pad.id,
              playerId: craft.id,
            });
          }
        }
        return;
      }
    }
  }

  private handleBallImpactEffects(
    strikerId: string,
    team: TeamId,
    hit: {
      powerShot: boolean;
      isPowerStrike: boolean;
      hitX: number;
      hitY: number;
      hitZ: number;
    },
    preX: number,
    preZ: number,
    preVz: number,
    nowPerf: number
  ): void {
    const col = TEAM_COLORS[team].hex;
    this.particles.emitCollisionSparks(
      hit.hitX,
      hit.hitY,
      hit.hitZ,
      col,
      '#ffffff',
      hit.isPowerStrike ? 1.65 : hit.powerShot ? 1.35 : 0.7
    );
    if (hit.powerShot) {
      this.particles.spawnShockwaveRing(
        hit.hitX,
        Math.max(0.5, hit.hitY * 0.5),
        hit.hitZ,
        hit.isPowerStrike ? '#fbbf24' : col,
        hit.isPowerStrike ? 8.5 : 6.5
      );
    }

    if (hit.isPowerStrike) {
      this.lastPowerStrikeTouchId = strikerId;
      this.lastPowerStrikeTouchAt = nowPerf;
    }

    // Mega Save detection: ball was rocketing toward striker's own goal mouth and got cleared away!
    const threatenedCyanNet =
      team === 'cyan' &&
      preZ < -SKYBALL_HALF_L * 0.5 &&
      preVz < -13 &&
      Math.abs(preX) < 16.5 &&
      this.ball.vz > -2;
    const threatenedOrangeNet =
      team === 'orange' &&
      preZ > SKYBALL_HALF_L * 0.5 &&
      preVz > 13 &&
      Math.abs(preX) < 16.5 &&
      this.ball.vz < 2;

    if (threatenedCyanNet || threatenedOrangeNet) {
      this.saveCounts.set(strikerId, (this.saveCounts.get(strikerId) ?? 0) + 1);
      this.audio.playSaveChime();
      const saverName = this.profiles.get(strikerId)?.nickname ?? 'Keeper';
      this.showActionCallout('MEGA SAVE!', col, `${saverName} denied the shot!`, 1900);
    } else if (hit.isPowerStrike && strikerId === this.localPlayerId) {
      this.audio.playPowerStrike();
      if (this.settings.hitStop) {
        this.hitStopUntilPerf = Math.max(this.hitStopUntilPerf, nowPerf + 45);
      }
      this.showActionCallout('POWER STRIKE!', '#fbbf24', 'Supersonic Flip Shot!', 1400);
    } else if (strikerId === this.localPlayerId || hit.powerShot) {
      this.audio.playBallKick(hit.powerShot);
    }

    if (strikerId === this.localPlayerId) {
      this.shakeTrauma = Math.min(
        1,
        this.shakeTrauma + (hit.isPowerStrike ? 0.7 : hit.powerShot ? 0.5 : 0.2)
      );
    }
  }

  private stepAuthoritativeSkyballDirector(
    dt: number,
    nowEpoch: number,
    celebratingGoal: boolean,
    inKickoffFreeze: boolean
  ): void {
    // End celebration -> either finish overtime win or launch 3-2-1 kickoff reset!
    if (this.skyballGoalCelebrateUntil > 0 && nowEpoch >= this.skyballGoalCelebrateUntil) {
      this.skyballGoalCelebrateUntil = 0;
      this.goalSlowMoUntilEpoch = 0;
      this.skyballGoalBanner = null;

      if (this.skyballPendingOvertimeWin) {
        const winTeam = this.skyballPendingOvertimeWin;
        this.skyballPendingOvertimeWin = null;
        this.finishSkyballMatch(winTeam);
        return;
      }

      this.skyballKickoffSeq += 1;
      this.skyballKickoffEndEpoch = nowEpoch + SKYBALL_KICKOFF_SECONDS * 1000;
      this.lastCountdownBeep = -1;
      this.resetSkyballPositionsForKickoff();

      if (this.mode === 'multiplayer' && this.sharedMatchState) {
        this.publishHostState({
          ...this.sharedMatchState,
          skyballKickoffSeq: this.skyballKickoffSeq,
          skyballKickoffEndEpoch: this.skyballKickoffEndEpoch,
          skyballGoalBanner: null,
          skyballClockMsRemaining: this.skyballClockMsRemaining,
          skyballClockAnchorEpoch: 0,
        });
      }
      return;
    }

    // Step ball physics when not frozen at kickoff
    if (!inKickoffFreeze) {
      const ballRes = stepBallPhysics(this.ball, dt);
      if (ballRes.bouncedHard) {
        this.audio.playBallKick(false);
      }
      if (ballRes.scoredBy && !celebratingGoal) {
        this.handleSkyballGoal(ballRes.scoredBy, nowEpoch, ballRes.isTopCorner);
        return;
      }
    }

    // Spawn stadium power-ups on pads — scales cap, cadence & bursts by total player count!
    const sbPower = computeSkyballPowerUpScaling(this.crafts.size);
    if (
      !celebratingGoal &&
      nowEpoch >= this.nextPowerUpAtEpoch &&
      this.activeOrbs.length < sbPower.maxActivePowerUps
    ) {
      this.nextPowerUpAtEpoch = nowEpoch + sbPower.powerUpIntervalMs;
      const pads = this.stadium
        .getPowerUpPadPositions()
        .filter((pad) => !this.activeOrbs.some((o) => o.tileKey === pad.key))
        .sort(() => Math.random() - 0.5);
      const lowRatio = this.activeOrbs.length < Math.ceil(sbPower.maxActivePowerUps * 0.5);
      const spawnCount = Math.min(
        lowRatio ? sbPower.spawnBurst : 1,
        sbPower.maxActivePowerUps - this.activeOrbs.length,
        pads.length
      );
      if (spawnCount > 0) {
        const added: PowerUpOrb[] = [];
        for (let i = 0; i < spawnCount; i++) {
          const pad = pads[i];
          const type =
            SKYBALL_POWERUP_TYPES[Math.floor(Math.random() * SKYBALL_POWERUP_TYPES.length)];
          added.push({
            id: `sb-orb-${nowEpoch}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            type,
            tileKey: pad.key,
            x: pad.x,
            z: pad.z,
            spawnedAt: nowEpoch,
          });
        }
        const nextOrbs = [...this.activeOrbs, ...added];
        this.syncOrbVisuals(nextOrbs);
        if (this.mode === 'multiplayer' && this.sharedMatchState) {
          this.publishHostState({ ...this.sharedMatchState, powerUps: nextOrbs });
        }
      }
    }

    // Regulation timer expiry check (5m / 7m) -> Overtime on tie!
    if (!celebratingGoal && !inKickoffFreeze && !this.skyballOvertime) {
      const remMs = this.getSkyballTimeRemainingMs(nowEpoch);
      if (remMs <= 0) {
        if (this.skyballScore.cyan !== this.skyballScore.orange) {
          const winner: TeamId =
            this.skyballScore.cyan > this.skyballScore.orange ? 'cyan' : 'orange';
          this.finishSkyballMatch(winner);
        } else {
          this.skyballOvertime = true;
          this.skyballClockMsRemaining = 0;
          this.skyballClockAnchorEpoch = 0;
          this.skyballKickoffSeq += 1;
          this.skyballKickoffEndEpoch = nowEpoch + SKYBALL_KICKOFF_SECONDS * 1000;
          this.lastCountdownBeep = -1;
          this.resetSkyballPositionsForKickoff();
          this.audio.playGoalHorn();
          this.showActionCallout('OVERTIME!', '#fbbf24', 'Next Goal Wins!', 2600);

          if (this.mode === 'multiplayer' && this.sharedMatchState) {
            this.publishHostState({
              ...this.sharedMatchState,
              skyballOvertime: true,
              skyballClockMsRemaining: 0,
              skyballClockAnchorEpoch: 0,
              skyballKickoffSeq: this.skyballKickoffSeq,
              skyballKickoffEndEpoch: this.skyballKickoffEndEpoch,
            });
          }
        }
      }
    }
  }

  private handleSkyballGoal(scoringTeam: TeamId, nowEpoch: number, isTopCorner = false): void {
    // Pause regulation clock cleanly
    this.skyballClockMsRemaining = this.getSkyballTimeRemainingMs(nowEpoch);
    this.skyballClockAnchorEpoch = 0;

    this.skyballScore = {
      cyan: this.skyballScore.cyan + (scoringTeam === 'cyan' ? 1 : 0),
      orange: this.skyballScore.orange + (scoringTeam === 'orange' ? 1 : 0),
    };

    const touchId = this.ball.lastTouchId;
    const touchProfile = touchId ? this.profiles.get(touchId) : null;
    const touchTeam = touchId ? this.teamById.get(touchId) : null;
    const isOwnGoal = Boolean(touchProfile && touchTeam && touchTeam !== scoringTeam);

    if (touchId && !isOwnGoal) {
      this.killCounts.set(touchId, (this.killCounts.get(touchId) ?? 0) + 1);
    }

    const scorerName = isOwnGoal
      ? `${touchProfile?.nickname ?? 'Pilot'} (Own Goal)`
      : touchProfile?.nickname ?? TEAM_COLORS[scoringTeam].name;
    const scorerColor = TEAM_COLORS[scoringTeam].hex;

    const wasPowerStrike =
      !isOwnGoal &&
      touchId === this.lastPowerStrikeTouchId &&
      performance.now() - this.lastPowerStrikeTouchAt < 3500;
    const callout = isOwnGoal
      ? undefined
      : isTopCorner
        ? 'TOP CORNER!'
        : wasPowerStrike
          ? 'POWER STRIKE!'
          : undefined;

    const celebDuration = this.skyballOvertime ? 2300 : SKYBALL_GOAL_CELEBRATION_MS;
    this.skyballGoalCelebrateUntil = nowEpoch + celebDuration;
    this.goalSlowMoUntilEpoch = nowEpoch + 2000; // Dramatic 2-second slow-mo goal replay camera!
    this.lastGoalSpot.set(this.ball.x, Math.max(1.8, this.ball.y), this.ball.z);
    this.skyballPendingOvertimeWin = this.skyballOvertime ? scoringTeam : null;
    this.skyballGoalBanner = {
      scoringTeam,
      scorerName,
      scorerColor,
      isOwnGoal,
      callout,
      expiresAtEpoch: this.skyballGoalCelebrateUntil,
    };

    this.particles.emitGoalExplosion(this.ball.x, this.ball.y, this.ball.z, scorerColor);
    this.audio.playGoalHorn();
    this.shakeTrauma = 1.0;

    // Blast all crafts playfully away from the goal mouth
    for (const craft of this.crafts.values()) {
      const dx = craft.x - this.ball.x;
      const dz = craft.z - this.ball.z;
      const dist = Math.hypot(dx, dz) || 1;
      const push = Math.max(6, 30 - dist * 0.35);
      craft.vx += (dx / dist) * push;
      craft.vz += (dz / dist) * push;
      craft.vy = Math.max(craft.vy, 7);
    }

    if (this.mode === 'multiplayer' && this.sharedMatchState) {
      this.callbacks.onSendEvent({
        kind: 'goal_fx',
        scoringTeam,
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
      });
      const nextKills: Record<string, number> = {};
      for (const [k, v] of this.killCounts.entries()) nextKills[k] = v;
      const nextSaves: Record<string, number> = {};
      for (const [k, v] of this.saveCounts.entries()) nextSaves[k] = v;
      this.publishHostState({
        ...this.sharedMatchState,
        killCounts: nextKills,
        saveCounts: nextSaves,
        skyballScore: { ...this.skyballScore },
        skyballClockMsRemaining: this.skyballClockMsRemaining,
        skyballClockAnchorEpoch: 0,
        skyballGoalBanner: this.skyballGoalBanner,
      });
    }
    this.emitHudNow();
  }

  private finishSkyballMatch(winTeam: TeamId): void {
    this.winningTeam = winTeam;
    const allProfiles = Array.from(this.profiles.values()).filter((p) => this.crafts.has(p.id));
    const winsMap =
      this.mode === 'solo'
        ? this.soloTotalWins
        : new Map(Object.entries(this.sharedMatchState?.totalWins ?? {}));

    for (const p of allProfiles) {
      const team = this.teamById.get(p.id) ?? p.team;
      if (team === winTeam) {
        winsMap.set(p.id, (winsMap.get(p.id) ?? 0) + 1);
      }
    }

    const rows: ScoreRow[] = allProfiles.map((p) => {
      const team = this.teamById.get(p.id) ?? p.team ?? 'cyan';
      const won = team === winTeam;
      return {
        id: p.id,
        nickname: p.nickname,
        color: TEAM_COLORS[team].hex,
        isBot: p.isBot,
        team,
        placement: won ? 1 : 2,
        knockouts: this.killCounts.get(p.id) ?? 0,
        saves: this.saveCounts.get(p.id) ?? 0,
        survivalSec: 0,
        totalWins: winsMap.get(p.id) ?? 0,
        alive: won,
      };
    });
    rows.sort(
      (a, b) =>
        a.placement - b.placement ||
        b.knockouts - a.knockouts ||
        b.saves - a.saves
    );

    const mvp = rows[0];
    this.winnerId = mvp?.id ?? null;
    this.scoreboard = rows;
    this.mvpHighlights = this.buildMvpHighlights(rows, 'skyball');
    this.phase = 'gameover';
    this.audio.setBoostActive(false);
    this.audio.playVictory();

    if (this.mode === 'multiplayer' && this.sharedMatchState) {
      const nextWins: Record<string, number> = {};
      for (const [k, v] of winsMap.entries()) nextWins[k] = v;
      const nextSaves: Record<string, number> = {};
      for (const [k, v] of this.saveCounts.entries()) nextSaves[k] = v;
      this.publishHostState({
        ...this.sharedMatchState,
        phase: 'gameover',
        winnerId: this.winnerId,
        winningTeam: winTeam,
        saveCounts: nextSaves,
        totalWins: nextWins,
        scoreboard: rows,
        mvpHighlights: this.mvpHighlights,
        skyballScore: { ...this.skyballScore },
        skyballGoalBanner: null,
      });
    }
    this.emitHudNow();
  }

  // ==================== SKYKING (NEON ZONE CONTROL / KING OF THE HILL) ====================

  private getSkykingTimeRemainingMs(nowEpoch: number): number {
    if (this.skykingClockAnchorEpoch <= 0) {
      return Math.max(0, this.skykingClockMsRemaining);
    }
    return Math.max(0, this.skykingClockMsRemaining - (nowEpoch - this.skykingClockAnchorEpoch));
  }

  private respawnSkykingCraft(craft: CraftKinematics, nowPerf: number): void {
    const intact = this.arena.getIntactTiles();
    let sx = 0;
    let sz = 0;
    if (intact.length > 0) {
      // Pick a safe mid-ring tile comfortably inside the perimeter and not directly on top of the active zone
      const candidates = intact.filter((t) => {
        const safeRing = t.ring <= Math.max(2, this.skykingArenaRings - 2);
        const zDist = this.skykingZone ? Math.hypot(t.x - this.skykingZone.x, t.z - this.skykingZone.z) : 14;
        return safeRing && zDist >= 9;
      });
      const pool = candidates.length > 0 ? candidates : intact;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      sx = pick.x;
      sz = pick.z;
    }

    const faceX = this.skykingZone ? this.skykingZone.x : 0;
    const faceZ = this.skykingZone ? this.skykingZone.z : 0;
    craft.x = sx;
    craft.y = CRAFT_HOVER_HEIGHT + 1.8;
    craft.z = sz;
    craft.vx = 0;
    craft.vy = 0;
    craft.vz = 0;
    craft.yaw = Math.atan2(-(faceX - sx), -(faceZ - sz));
    craft.pitch = 0;
    craft.roll = 0;
    craft.stamina = 100;
    craft.damage = 0;
    craft.knockbackUntil = 0;
    craft.boosting = false;
    craft.superBoostUntil = 0;
    craft.heavyArmorUntil = 0;
    craft.anchorUntil = 0;
    craft.recoveryCooldownUntil = 0;
    craft.heldPowerUp = null;
    craft.alive = true;
    craft.lastHitBy = null;
    craft.lastHitAt = 0;
    craft.shieldUntil = nowPerf + SKYKING_SPAWN_SHIELD_MS; // 1.8s cyber-respawn shield!
    this.skykingRespawnAt.delete(craft.id);

    if (craft.id === this.localPlayerId) {
      this.localElimSent = false;
      this.audio.playRespawnChime();
      this.showActionCallout('REDEPLOYED!', '#00F0FF', '1.8s Spawn Shield Active', 1300);
      this.snapCameraBehindLocal();
    }
    const col = this.profiles.get(craft.id)?.color ?? '#00F0FF';
    this.particles.emitZoneCaptureBurst(sx, CRAFT_HOVER_HEIGHT, sz, col);
  }

  private handleSkykingLocalRingOut(
    localCraft: CraftKinematics,
    nowPerf: number,
    nowEpoch: number
  ): void {
    if (this.localElimSent) return;
    this.localElimSent = true;
    this.audio.setBoostActive(false);

    const killerId =
      localCraft.lastHitBy && nowPerf - localCraft.lastHitAt <= HIT_ATTRIBUTION_WINDOW_MS
        ? localCraft.lastHitBy
        : null;

    this.skykingRespawnAt.set(localCraft.id, nowEpoch + SKYKING_RESPAWN_MS);

    if (this.mode === 'solo') {
      this.hostRegisterSkykingRingOut(localCraft.id, killerId, nowEpoch);
      this.recordSkykingRingOutVisual(localCraft.id, killerId);
    } else {
      this.recordSkykingRingOutVisual(localCraft.id, killerId);
      if (this.isHost && this.sharedMatchState) {
        this.hostRegisterSkykingRingOut(localCraft.id, killerId, nowEpoch);
      } else {
        this.callbacks.onSendEvent({
          kind: 'eliminated',
          victimId: localCraft.id,
          killerId,
        });
      }
    }
  }

  private recordSkykingRingOutVisual(victimId: string, killerId: string | null): void {
    const victimProfile = this.profiles.get(victimId);
    const killerProfile = killerId ? this.profiles.get(killerId) : null;
    const victimCraft = this.crafts.get(victimId);
    const wasRegicide = Boolean(victimId === this.skykingLeaderId && killerId && killerId !== victimId);

    if (victimCraft) {
      this.particles.emitEliminationBurst(
        victimCraft.x,
        Math.max(-10, victimCraft.y),
        victimCraft.z,
        victimProfile?.color ?? '#FF0055'
      );
    }
    this.audio.playElimination();

    if (victimProfile) {
      this.killFeed = [
        {
          id: `sk-${victimId}-${Date.now()}`,
          victimId,
          victimName: victimProfile.nickname,
          victimColor: victimProfile.color,
          killerId,
          killerName: killerProfile?.nickname ?? null,
          killerColor: killerProfile?.color ?? null,
          timestamp: Date.now(),
          placement: 0,
        },
        ...this.killFeed,
      ].slice(0, 5);

      if (killerId === this.localPlayerId) {
        this.showActionCallout(
          wasRegicide ? 'REGICIDE! +18 PTS' : 'RING OUT! +12 PTS',
          wasRegicide ? '#FCEE0A' : '#FF6B00',
          `Knocked out ${victimProfile.nickname}!`,
          1900
        );
      } else if (victimId === this.localPlayerId) {
        this.showActionCallout(
          'RESPAWNING...',
          '#FF0055',
          killerProfile ? `Eliminated by ${killerProfile.nickname}` : 'Fell into the sky chasm',
          2100
        );
      }
    }
  }

  private hostRegisterSkykingRingOut(
    victimId: string,
    killerId: string | null,
    nowEpoch: number
  ): void {
    this.skykingRespawnAt.set(victimId, nowEpoch + SKYKING_RESPAWN_MS);
    if (killerId && killerId !== victimId) {
      this.killCounts.set(killerId, (this.killCounts.get(killerId) ?? 0) + 1);
      const bonus = victimId === this.skykingLeaderId ? SKYKING_REGICIDE_BONUS : SKYKING_KO_BONUS;
      const nextPts = Math.min(SKYKING_TARGET_POINTS, (this.skykingScores.get(killerId) ?? 0) + bonus);
      this.skykingScores.set(killerId, nextPts);

      if (nextPts >= SKYKING_TARGET_POINTS && this.phase === 'playing') {
        this.finishSkykingMatch();
        return;
      }
    }

    if (this.mode === 'multiplayer' && this.isHost && this.sharedMatchState) {
      this.publishSkykingSnapshot(nowEpoch);
    }
  }

  private fixedUpdateSkyking(dt: number, nowPerf: number, nowEpoch: number): void {
    // 1. Countdown 3-2-1 -> GO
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
          this.skykingClockAnchorEpoch = nowEpoch;
          if (this.skykingZone) {
            this.skykingZone.startedAtEpoch = nowEpoch;
            this.skykingZone.rotatesAtEpoch = nowEpoch + SKYKING_ZONE_DURATION_MS;
          }
        } else if (this.mode === 'multiplayer' && this.isHost && this.sharedMatchState) {
          this.phase = 'playing';
          this.skykingClockAnchorEpoch = nowEpoch;
          if (this.skykingZone) {
            this.skykingZone.startedAtEpoch = nowEpoch;
            this.skykingZone.rotatesAtEpoch = nowEpoch + SKYKING_ZONE_DURATION_MS;
          }
          this.publishSkykingSnapshot(nowEpoch, true);
        }
      }
    }

    const allowControls = this.phase === 'playing';
    const localInput = this.input.sample();
    const localCraft = this.crafts.get(this.localPlayerId);

    // 2. Step local craft & check 2.5s cyber-respawn
    if (localCraft) {
      if (!localCraft.alive && this.phase === 'playing') {
        const respawnAt = this.skykingRespawnAt.get(localCraft.id) ?? 0;
        if (respawnAt > 0 && nowEpoch >= respawnAt) {
          this.respawnSkykingCraft(localCraft, nowPerf);
        }
      }

      if (allowControls && localInput.usePowerUp && localCraft.alive && localCraft.heldPowerUp) {
        this.activatePowerUp(localCraft, nowPerf);
      }

      const wasOffEdge =
        !this.arena.isSupported(localCraft.x, localCraft.z) ||
        localCraft.y < CRAFT_HOVER_HEIGHT - 0.5;
      const res = stepCraftKinematics(localCraft, localInput, this.arena, dt, nowPerf, allowControls);
      if (res.recoveryTriggered) {
        this.audio.playPowerUpPickup();
        this.particles.emitPickupBurst(localCraft.x, localCraft.y + 0.1, localCraft.z, '#00F0FF');
        this.particles.spawnShockwaveRing(localCraft.x, localCraft.y, localCraft.z, '#00F0FF', 4.2);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
        if (wasOffEdge) {
          this.showActionCallout('CLUTCH SAVE!', '#00F0FF', 'Emergency Thruster Recovery', 1650);
        }
      }

      this.audio.setBoostActive(
        allowControls && localCraft.alive && localCraft.boosting,
        isSuperBoostActive(localCraft, nowPerf)
      );

      if (res.eliminatedNow) {
        this.handleSkykingLocalRingOut(localCraft, nowPerf, nowEpoch);
      }
    }

    // 3. Solo mode: smart zone-control bots, fast bot respawns, collisions & director
    if (this.mode === 'solo') {
      const allCrafts = this.fillScratchCrafts();
      for (const [id, brain] of this.bots.entries()) {
        const bot = this.crafts.get(id);
        if (!bot) continue;
        if (!bot.alive && this.phase === 'playing') {
          const respawnAt = this.skykingRespawnAt.get(id) ?? 0;
          if (respawnAt > 0 && nowEpoch >= respawnAt) {
            this.respawnSkykingCraft(bot, nowPerf);
          }
          continue;
        }
        const botInput = brain.computeSkykingInput(
          bot,
          allCrafts,
          this.activeOrbs,
          this.arena,
          this.skykingZone,
          this.skykingLeaderId,
          nowPerf,
          nowEpoch,
          this.skykingScores.get(id) ?? 0
        );
        if (allowControls && botInput.usePowerUp && bot.alive && bot.heldPowerUp) {
          this.activatePowerUp(bot, nowPerf);
        }
        const res = stepCraftKinematics(bot, botInput, this.arena, dt, nowPerf, allowControls);
        if (res.recoveryTriggered) {
          this.particles.emitPickupBurst(bot.x, bot.y + 0.1, bot.z, '#00F0FF');
        }
        if (res.eliminatedNow) {
          const killerId =
            bot.lastHitBy && nowPerf - bot.lastHitAt <= HIT_ATTRIBUTION_WINDOW_MS
              ? bot.lastHitBy
              : null;
          this.hostRegisterSkykingRingOut(bot.id, killerId, nowEpoch);
          this.recordSkykingRingOutVisual(bot.id, killerId);
        }
      }

      if (allowControls) {
        for (let i = 0; i < allCrafts.length; i++) {
          const a = allCrafts[i];
          if (a.alive && isAnchorActive(a, nowPerf)) {
            for (let j = 0; j < allCrafts.length; j++) {
              if (i !== j) applyAnchorPull(allCrafts[j], a, dt, nowPerf);
            }
          }
        }

        for (let i = 0; i < allCrafts.length; i++) {
          for (let j = i + 1; j < allCrafts.length; j++) {
            const a = allCrafts[i];
            const b = allCrafts[j];
            const col = resolveSoloPairCollision(a, b, nowPerf, 0.96, 0.95);
            if (col.occurred) {
              const colorA = col.shieldClang
                ? '#00FF9F'
                : (this.profiles.get(a.id)?.color ?? '#00F0FF');
              const colorB = this.profiles.get(b.id)?.color ?? '#FF6B00';
              this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity);
              if (a.id === this.localPlayerId || b.id === this.localPlayerId) {
                if (col.shieldClang) {
                  this.audio.playShieldActivate();
                } else {
                  this.audio.playCollision(col.intensity);
                  if (this.settings.hitStop && col.intensity > 1.12) {
                    this.hitStopUntilPerf = Math.max(this.hitStopUntilPerf, nowPerf + 40);
                  }
                }
                this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.65);
              }
            }
          }
        }

        for (const craft of allCrafts) {
          if (!craft.alive || craft.heldPowerUp) continue;
          this.checkPowerUpPickup(craft, nowPerf);
        }
      }

      if (this.phase === 'playing') {
        this.stepAuthoritativeSkykingDirector(dt, nowEpoch);
      }
    } else if (this.mode === 'multiplayer') {
      // Sample remote players
      for (const [id, craft] of this.crafts.entries()) {
        if (id === this.localPlayerId) continue;
        if (this.isPeerDisconnectedGraceExpired(id, nowPerf)) continue;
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
          craft.alive = sampled.alive;
          craft.damage = sampled.damage ?? craft.damage;
        }
      }

      if (allowControls && localCraft && localCraft.alive) {
        for (const [otherId, other] of this.crafts.entries()) {
          if (otherId === this.localPlayerId || !other.alive) continue;
          if (isAnchorActive(other, nowPerf)) {
            applyAnchorPull(localCraft, other, dt, nowPerf);
          }
          const lastHit = this.lastLocalRemoteHitAt.get(otherId) ?? 0;
          if (nowPerf - lastHit <= 120) continue;

          const col = resolveCollisionOnVictim(localCraft, other, nowPerf, 0.96, 0.95);
          if (col.occurred) {
            this.lastLocalRemoteHitAt.set(otherId, nowPerf);
            const shieldEvent = col.blockedByShield || col.reflectedByAttackerShield;
            const colorA = shieldEvent
              ? '#00FF9F'
              : (this.profiles.get(this.localPlayerId)?.color ?? '#00F0FF');
            const colorB = this.profiles.get(otherId)?.color ?? '#FF6B00';
            this.particles.emitCollisionSparks(col.midX, col.midY, col.midZ, colorA, colorB, col.intensity);
            if (shieldEvent) {
              this.audio.playShieldActivate();
            } else {
              this.audio.playCollision(col.intensity);
              if (this.settings.hitStop && col.intensity > 1.12) {
                this.hitStopUntilPerf = Math.max(this.hitStopUntilPerf, nowPerf + 40);
              }
            }
            if (!col.blockedByShield) {
              this.shakeTrauma = Math.min(1, this.shakeTrauma + col.intensity * 0.65);
            }
          }
        }

        if (!localCraft.heldPowerUp) {
          this.checkPowerUpPickup(localCraft, nowPerf);
        }
      }

      // Broadcast 20 Hz pose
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

      if (this.isHost && this.phase === 'playing' && this.sharedMatchState) {
        this.stepAuthoritativeSkykingDirector(dt, nowEpoch);
      }
    }
  }

  private stepAuthoritativeSkykingDirector(dt: number, nowEpoch: number): void {
    if (!this.skykingZone) return;
    let forcePublish = false;
    const nowPerf = performance.now();

    // 1. Check which living, on-deck pilots are inside the active Neon Capture Zone
    const insideIds: string[] = [];
    for (const craft of this.crafts.values()) {
      if (!craft.alive || craft.y < -1.0) continue;
      if (this.mode === 'multiplayer' && this.isPeerDisconnectedGraceExpired(craft.id, nowPerf)) {
        continue;
      }
      const d = Math.hypot(craft.x - this.skykingZone.x, craft.z - this.skykingZone.z);
      if (d <= this.skykingZone.radius) {
        insideIds.push(craft.id);
      }
    }

    if (insideIds.length === 1) {
      const holderId = insideIds[0];
      if (this.skykingZone.holderId !== holderId || this.skykingZone.contested) {
        forcePublish = true;
        if (holderId !== this.lastZoneHolderId && holderId === this.localPlayerId) {
          this.audio.playZoneCapture();
          this.showActionCallout('ZONE CAPTURED!', '#00F0FF', 'Hold the Neon Zone to score!', 1550);
        }
      }
      this.skykingZone.holderId = holderId;
      this.lastZoneHolderId = holderId;
      this.skykingZone.contested = false;
      const nextPts = Math.min(
        SKYKING_TARGET_POINTS,
        (this.skykingScores.get(holderId) ?? 0) + SKYKING_SOLO_PTS_PER_SEC * dt
      );
      this.skykingScores.set(holderId, nextPts);
    } else if (insideIds.length >= 2) {
      if (!this.skykingZone.contested) forcePublish = true;
      this.skykingZone.holderId = null;
      this.lastZoneHolderId = null;
      this.skykingZone.contested = true;
      for (const uid of insideIds) {
        const nextPts = Math.min(
          SKYKING_TARGET_POINTS,
          (this.skykingScores.get(uid) ?? 0) + SKYKING_CONTESTED_PTS_PER_SEC * dt
        );
        this.skykingScores.set(uid, nextPts);
      }
    } else {
      if (this.skykingZone.holderId !== null || this.skykingZone.contested) {
        forcePublish = true;
      }
      this.skykingZone.holderId = null;
      this.lastZoneHolderId = null;
      this.skykingZone.contested = false;
    }

    // 2. Recompute #1 Crown Leader
    let topId: string | null = null;
    let topScore = 0;
    for (const [uid, pts] of this.skykingScores.entries()) {
      if (pts > topScore) {
        topScore = pts;
        topId = uid;
      }
    }
    if (topId !== this.skykingLeaderId) {
      this.skykingLeaderId = topId;
      if (topId && topId !== this.lastCrownLeaderId && topScore >= 8) {
        const leaderName = this.profiles.get(topId)?.nickname ?? 'Pilot';
        if (topId === this.localPlayerId) {
          this.audio.playZoneCapture();
          this.showActionCallout('CROWN CLAIMED!', '#FCEE0A', 'Defend your #1 lead!', 1750);
        } else {
          this.showActionCallout('NEW CROWN LEADER!', '#FCEE0A', `${leaderName} took #1!`, 1650);
        }
      }
      this.lastCrownLeaderId = topId;
      forcePublish = true;
    }

    // 3. Check 100-Point Victory or 3:00 Timer Expiry
    if (topScore >= SKYKING_TARGET_POINTS || this.getSkykingTimeRemainingMs(nowEpoch) <= 0) {
      this.finishSkykingMatch();
      return;
    }

    // 4. Rotate Neon Capture Zone every 20s!
    if (nowEpoch >= this.skykingZone.rotatesAtEpoch) {
      const nx = this.skykingZone.nextX;
      const nz = this.skykingZone.nextZ;
      const after = pickNextZoneCenter(this.skykingArenaRings, nx, nz);
      this.skykingZone = {
        x: nx,
        z: nz,
        radius: SKYKING_ZONE_RADIUS,
        startedAtEpoch: nowEpoch,
        rotatesAtEpoch: nowEpoch + SKYKING_ZONE_DURATION_MS,
        nextX: after.x,
        nextZ: after.z,
        holderId: null,
        contested: false,
      };
      this.lastZoneHolderId = null;
      this.audio.playZoneShift();
      this.particles.emitZoneCaptureBurst(nx, 0.25, nz, '#00F0FF');
      this.showActionCallout('ZONE SHIFTED!', '#00F0FF', 'Sprint to the new Neon Zone!', 1850);
      if (this.mode === 'multiplayer') {
        this.callbacks.onSendEvent({ kind: 'zone_shift_fx', x: nx, z: nz });
      }
      forcePublish = true;
    }

    // 5. Player-Count Scaled Power-Up Spawner for SKYKING
    const skScaling = computeSkykingScaling(this.crafts.size);
    if (nowEpoch >= this.nextPowerUpAtEpoch && this.activeOrbs.length < skScaling.maxActivePowerUps) {
      this.nextPowerUpAtEpoch = nowEpoch + skScaling.powerUpIntervalMs;
      const lowRatio = this.activeOrbs.length < Math.ceil(skScaling.maxActivePowerUps * 0.55);
      const burstTarget = lowRatio ? skScaling.spawnBurst : 1;
      const spawned = this.createRandomPowerUpOrbs(
        nowEpoch,
        Math.min(burstTarget, skScaling.maxActivePowerUps - this.activeOrbs.length),
        this.activeOrbs
      );
      if (spawned.length > 0) {
        const nextOrbs = [...this.activeOrbs, ...spawned];
        this.syncOrbVisuals(nextOrbs);
        if (this.mode === 'multiplayer' && this.sharedMatchState) {
          this.sharedMatchState = { ...this.sharedMatchState, powerUps: nextOrbs };
        }
        forcePublish = true;
      }
    }

    // 6. Publish throttled host snapshot (every 250ms or immediately on state transition)
    if (
      this.mode === 'multiplayer' &&
      this.isHost &&
      this.sharedMatchState &&
      (forcePublish || nowEpoch - this.lastSkykingPublishAt >= 250)
    ) {
      this.publishSkykingSnapshot(nowEpoch);
    }
  }

  private publishSkykingSnapshot(nowEpoch: number, setPlayingPhase = false): void {
    if (!this.sharedMatchState) return;
    this.lastSkykingPublishAt = nowEpoch;
    const scoresObj: Record<string, number> = {};
    for (const [uid, pts] of this.skykingScores.entries()) {
      scoresObj[uid] = Number(pts.toFixed(1));
    }
    const killsObj: Record<string, number> = {};
    for (const [uid, k] of this.killCounts.entries()) {
      killsObj[uid] = k;
    }
    const respawnsObj: Record<string, number> = {};
    for (const [uid, ts] of this.skykingRespawnAt.entries()) {
      if (ts > nowEpoch) respawnsObj[uid] = ts;
    }

    this.publishHostState({
      ...this.sharedMatchState,
      phase: setPlayingPhase ? 'playing' : this.sharedMatchState.phase,
      killCounts: killsObj,
      powerUps: this.activeOrbs,
      skykingZone: this.skykingZone ? { ...this.skykingZone } : null,
      skykingScores: scoresObj,
      skykingLeaderId: this.skykingLeaderId,
      skykingClockMsRemaining: this.skykingClockMsRemaining,
      skykingClockAnchorEpoch: this.skykingClockAnchorEpoch,
      skykingRespawnAt: respawnsObj,
    });
  }

  private finishSkykingMatch(): void {
    const allProfiles = Array.from(this.profiles.values()).filter((p) => this.crafts.has(p.id));
    const winsMap =
      this.mode === 'solo'
        ? this.soloTotalWins
        : new Map(Object.entries(this.sharedMatchState?.totalWins ?? {}));

    const sorted = [...allProfiles].sort((a, b) => {
      const pa = this.skykingScores.get(a.id) ?? 0;
      const pb = this.skykingScores.get(b.id) ?? 0;
      if (Math.abs(pb - pa) > 0.01) return pb - pa;
      return (this.killCounts.get(b.id) ?? 0) - (this.killCounts.get(a.id) ?? 0);
    });

    const winnerId = sorted[0]?.id ?? null;
    if (winnerId) {
      winsMap.set(winnerId, (winsMap.get(winnerId) ?? 0) + 1);
    }

    const rows: ScoreRow[] = sorted.map((p, idx) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      isBot: p.isBot,
      placement: idx + 1,
      knockouts: this.killCounts.get(p.id) ?? 0,
      saves: Math.round(this.skykingScores.get(p.id) ?? 0), // Zone Points stored cleanly in saves slot for SKYKING
      survivalSec: 0,
      totalWins: winsMap.get(p.id) ?? 0,
      alive: idx === 0,
    }));

    this.winnerId = winnerId;
    this.scoreboard = rows;
    this.mvpHighlights = this.buildMvpHighlights(rows, 'skyking');
    this.phase = 'gameover';
    this.audio.setBoostActive(false);
    this.audio.playVictory();

    if (this.mode === 'multiplayer' && this.sharedMatchState) {
      const nextWins: Record<string, number> = {};
      for (const [k, v] of winsMap.entries()) nextWins[k] = v;
      const nextKills: Record<string, number> = {};
      for (const [k, v] of this.killCounts.entries()) nextKills[k] = v;
      const scoresObj: Record<string, number> = {};
      for (const [k, v] of this.skykingScores.entries()) scoresObj[k] = Math.round(v);
      this.publishHostState({
        ...this.sharedMatchState,
        phase: 'gameover',
        winnerId,
        killCounts: nextKills,
        totalWins: nextWins,
        scoreboard: rows,
        mvpHighlights: this.mvpHighlights,
        skykingScores: scoresObj,
        skykingLeaderId: winnerId,
        skykingZone: this.skykingZone ? { ...this.skykingZone } : null,
      });
    }
    this.emitHudNow();
  }

  private renderUpdate(dt: number, nowPerf: number, nowEpoch: number): void {
    this.skybox.update(dt, this.elapsedSec);
    if (this.activeGameMode === 'skyball' && this.mode !== 'lobby') {
      this.stadium.update(this.elapsedSec, this.boostPadRespawns, nowEpoch);
      this.ballVisual.update(this.ball, dt, this.elapsedSec);
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy, this.ball.vz);
      if (ballSpeed > 15 && Math.random() < 0.72) {
        const rgbTrail = sampleRgbChromaHex(this.elapsedSec, 0.25);
        const trailColor =
          this.ball.lastTouchTeam === 'cyan'
            ? TEAM_COLORS.cyan.hex
            : this.ball.lastTouchTeam === 'orange'
              ? TEAM_COLORS.orange.hex
              : sampleRgbChromaHex(this.elapsedSec, 0);
        this.particles.emitBallTrail(this.ball.x, this.ball.y, this.ball.z, trailColor, rgbTrail);
      }
    } else {
      this.arena.update(dt, nowEpoch, this.elapsedSec);
      this.arenaEvents.update(dt, this.elapsedSec, nowEpoch);
      if (this.activeGameMode === 'skyking' && this.mode !== 'lobby') {
        const holderColor = this.skykingZone?.holderId
          ? this.profiles.get(this.skykingZone.holderId)?.color
          : undefined;
        this.skykingZoneVisual.update(this.elapsedSec, this.skykingZone, nowEpoch, holderColor);
      }
    }
    this.particles.update(dt);

    // Animate bespoke power-up artifacts (with near-lens culling so foreground orbs never clip camera)
    for (const vis of this.orbVisuals.values()) {
      animatePowerUpArtifact(vis, this.elapsedSec, this.camera.position);
    }

    if (this.mode === 'lobby') {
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

    // Update craft 3D rigs, SKYKING Leader Cyber Crown & RGB thruster particle trails
    for (const [id, craft] of this.crafts.entries()) {
      const rig = this.rigs.get(id);
      if (!rig) continue;

      const superBoost = isSuperBoostActive(craft, nowPerf);
      const shield = isShieldActive(craft, nowPerf);
      const heavyArmor = isHeavyArmorActive(craft, nowPerf);
      const anchor = isAnchorActive(craft, nowPerf);
      rig.setDamage(craft.damage);
      rig.setCrownVisible(
        this.activeGameMode === 'skyking' &&
          this.skykingLeaderId === id &&
          craft.alive &&
          (this.skykingScores.get(id) ?? 0) > 0
      );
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
          rig.getLiveColorHex(this.elapsedSec),
          superBoost,
          sampleRgbChromaHex(this.elapsedSec, 0.35)
        );
      }
    }

    // Update gameplay, Ball-Cam, slow-mo celebration, or spectator camera
    this.updateMatchCamera(dt, nowPerf, nowEpoch);
  }

  private updateMatchCamera(dt: number, nowPerf: number, nowEpoch: number): void {
    const local = this.crafts.get(this.localPlayerId);
    const desiredPos = this.desiredCamPos;
    const desiredLook = this.desiredCamLook;
    const baseFov = this.getBaseFov();
    let targetFov = baseFov;

    const inGoalSlowMo =
      this.activeGameMode === 'skyball' &&
      this.phase === 'playing' &&
      nowEpoch < this.goalSlowMoUntilEpoch;

    if (this.phase === 'gameover') {
      const winner = this.winnerId ? this.crafts.get(this.winnerId) : null;
      const wx = winner ? winner.x : 0;
      const wy = winner ? Math.max(0.5, winner.y) : 1;
      const wz = winner ? winner.z : 0;
      const orbitAngle = this.elapsedSec * 0.45;
      desiredPos.set(wx + Math.cos(orbitAngle) * 18, wy + 9.5, wz + Math.sin(orbitAngle) * 18);
      desiredLook.set(wx, wy + 0.8, wz);
    } else if (inGoalSlowMo) {
      // Dramatic slow-mo zoomed goal celebration camera!
      const gx = this.lastGoalSpot.x;
      const gy = this.lastGoalSpot.y;
      const gz = this.lastGoalSpot.z;
      const dirToPitch = gz >= 0 ? -1 : 1;
      const sway = Math.sin(this.elapsedSec * 1.4) * 8.0;
      desiredPos.set(gx * 0.5 + sway, gy + 7.5, gz + dirToPitch * 22.0);
      desiredLook.set(gx, gy + 1.0, gz);
      targetFov = baseFov - 8;
    } else if (local && local.alive) {
      const bx = Math.sin(local.yaw);
      const bz = Math.cos(local.yaw);
      const superBoost = isSuperBoostActive(local, nowPerf);

      const distBack = superBoost ? 13.6 : local.boosting ? 12.6 : 11.8;
      const height = this.activeGameMode === 'skyball' ? 6.6 : 5.8;

      if (this.activeGameMode === 'skyball' && this.ballCamEnabled) {
        // True Rocket-League Ball-Cam: camera orbits smoothly behind craft aimed right at the ball!
        const toBallX = this.ball.x - local.x;
        const toBallZ = this.ball.z - local.z;
        const distHoriz = Math.hypot(toBallX, toBallZ);
        if (distHoriz > 1.8) {
          const nx = toBallX / distHoriz;
          const nz = toBallZ / distHoriz;
          desiredPos.set(
            local.x - nx * (distBack + 1.4),
            Math.max(2.6, local.y + height + Math.min(2.6, this.ball.y * 0.12)),
            local.z - nz * (distBack + 1.4)
          );
          desiredLook.set(
            this.ball.x * 0.76 + local.x * 0.24,
            Math.max(1.2, this.ball.y * 0.72 + (local.y + 1.4) * 0.28),
            this.ball.z * 0.76 + local.z * 0.24
          );
        } else {
          desiredPos.set(local.x + bx * distBack, Math.max(2.2, local.y) + height, local.z + bz * distBack);
          desiredLook.set(this.ball.x, Math.max(1.4, this.ball.y), this.ball.z);
        }
      } else {
        desiredPos.set(
          local.x + bx * distBack - local.vx * 0.06,
          Math.max(1.8, local.y) + height,
          local.z + bz * distBack - local.vz * 0.06
        );
        desiredLook.set(
          local.x - bx * 6.4 + local.vx * 0.09,
          Math.max(-1.5, local.y) + 2.55,
          local.z - bz * 6.4 + local.vz * 0.09
        );
      }

      targetFov = baseFov + (superBoost ? 15 : local.boosting ? 10 : 0);
    } else {
      // Overhead spectator / respawn camera
      const target = this.spectateTargetId ? this.crafts.get(this.spectateTargetId) : null;
      if (target && target.alive) {
        const bx = Math.sin(target.yaw);
        const bz = Math.cos(target.yaw);
        desiredPos.set(target.x + bx * 13.5, Math.max(2, target.y) + 8.6, target.z + bz * 13.5);
        desiredLook.set(target.x, Math.max(-1, target.y) + 1.0, target.z);
      } else {
        this.spectateTargetId = null;
        const orbitAngle = this.elapsedSec * 0.18;
        const orbitR =
          this.activeGameMode === 'skyball'
            ? 62
            : 26 +
              (this.activeGameMode === 'skyking'
                ? this.skykingArenaRings
                : this.skycrashScaling.arenaRings) *
                2.8;
        desiredPos.set(Math.cos(orbitAngle) * orbitR, 36, Math.sin(orbitAngle) * orbitR);
        desiredLook.set(
          this.activeGameMode === 'skyking' && this.skykingZone ? this.skykingZone.x * 0.4 : 0,
          this.activeGameMode === 'skyball' ? 1.5 : -0.5,
          this.activeGameMode === 'skyking' && this.skykingZone ? this.skykingZone.z * 0.4 : 0
        );
      }
      targetFov = baseFov - 2;
    }

    const posLerp = 1 - Math.exp(-8.5 * dt);
    const lookLerp = 1 - Math.exp(-12.0 * dt);
    this.camPos.lerp(desiredPos, posLerp);
    this.camLook.lerp(desiredLook, lookLerp);

    this.currentFov += (targetFov - this.currentFov) * Math.min(1, 7.5 * dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.camPos);
    if (this.shakeTrauma > 0.005) {
      const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.85 * this.settings.cameraShake;
      if (shakeAmt > 0.0005) {
        this.camera.position.x += (Math.random() - 0.5) * shakeAmt;
        this.camera.position.y += (Math.random() - 0.5) * shakeAmt;
        this.camera.position.z += (Math.random() - 0.5) * shakeAmt;
      }
      this.shakeTrauma = Math.max(0, this.shakeTrauma - 2.3 * dt);
    }

    this.camera.lookAt(this.camLook);

    // Compute Off-Screen Directional Indicator for SKYBALL (Ball) & SKYKING (Active Neon Zone)
    if (this.activeGameMode === 'skyball' && this.phase === 'playing' && local && local.alive) {
      this.camera.updateMatrixWorld();
      this.scratchProj.set(this.ball.x, this.ball.y, this.ball.z).project(this.camera);
      const behind = this.scratchProj.z > 1.0;
      const sx = behind ? -this.scratchProj.x : this.scratchProj.x;
      const sy = behind ? -this.scratchProj.y : this.scratchProj.y;
      const offScreen = behind || Math.abs(sx) > 0.86 || Math.abs(sy) > 0.84;
      const dist = Math.round(Math.hypot(this.ball.x - local.x, this.ball.z - local.z));
      this.ballIndicator = {
        visible: offScreen,
        angleRad: Math.atan2(-sy, sx),
        distance: dist,
      };
    } else if (
      this.activeGameMode === 'skyking' &&
      this.phase === 'playing' &&
      local &&
      local.alive &&
      this.skykingZone
    ) {
      const dist = Math.hypot(this.skykingZone.x - local.x, this.skykingZone.z - local.z);
      if (dist <= this.skykingZone.radius) {
        this.ballIndicator = { visible: false, angleRad: 0, distance: 0 };
      } else {
        this.camera.updateMatrixWorld();
        this.scratchProj.set(this.skykingZone.x, 2.2, this.skykingZone.z).project(this.camera);
        const behind = this.scratchProj.z > 1.0;
        const sx = behind ? -this.scratchProj.x : this.scratchProj.x;
        const sy = behind ? -this.scratchProj.y : this.scratchProj.y;
        const offScreen = behind || Math.abs(sx) > 0.84 || Math.abs(sy) > 0.82;
        this.ballIndicator = {
          visible: offScreen,
          angleRad: Math.atan2(-sy, sx),
          distance: Math.round(dist),
        };
      }
    } else {
      this.ballIndicator = { visible: false, angleRad: 0, distance: 0 };
    }
  }

  private emitHudNow(): void {
    const nowPerf = performance.now();
    const nowEpoch = this.epochNow();
    const local = this.crafts.get(this.localPlayerId);
    const allCrafts = Array.from(this.crafts.values());
    const aliveCount = allCrafts.filter((c) => c.alive).length;

    const inKickoff =
      this.activeGameMode === 'skyball' &&
      this.phase === 'playing' &&
      this.skyballKickoffEndEpoch > nowEpoch;

    const countdownMs = inKickoff
      ? this.skyballKickoffEndEpoch - nowEpoch
      : this.matchStartEpoch - nowEpoch;
    const countdownValue =
      this.phase === 'countdown' || inKickoff ? Math.max(0, Math.ceil(countdownMs / 1000)) : 0;

    const winnerProfile = this.winnerId ? this.profiles.get(this.winnerId) : null;
    const specProfile = this.spectateTargetId ? this.profiles.get(this.spectateTargetId) : null;
    const specCraft = this.spectateTargetId ? this.crafts.get(this.spectateTargetId) : null;
    const mapDef = getMapDefinition(this.activeMapId);
    const isLateJoiner =
      this.mode === 'multiplayer' &&
      this.phase !== 'lobby' &&
      !this.crafts.has(this.localPlayerId);

    const activeGoalBanner =
      this.skyballGoalBanner && this.skyballGoalBanner.expiresAtEpoch > nowEpoch
        ? this.skyballGoalBanner
        : null;

    const activeCallout =
      this.actionCallout && this.actionCallout.expiresAtEpoch > nowEpoch
        ? this.actionCallout
        : null;

    const activeEvt = this.arenaEvents.getActiveEvent();
    const activeEvtMeta =
      activeEvt && activeEvt.expiresAtEpoch > nowEpoch
        ? ARENA_EVENT_META[activeEvt.type]
        : null;

    const localDmg = local ? Math.round(local.damage) : 0;
    const specDmg = specCraft ? Math.round(specCraft.damage) : 0;

    // Build SKYKING top-3 live leaderboard (active participants only) & local zone telemetry
    const skykingLeaders: SkykingLeaderEntry[] =
      this.activeGameMode === 'skyking'
        ? Array.from(this.profiles.values())
            .filter((p) => this.crafts.has(p.id))
            .map((p) => ({
              id: p.id,
              nickname: p.nickname,
              color: p.color,
              points: Math.min(SKYKING_TARGET_POINTS, Math.floor(this.skykingScores.get(p.id) ?? 0)),
            }))
            .sort((a, b) => b.points - a.points)
            .slice(0, 3)
        : [];

    const skykingInZone = Boolean(
      this.activeGameMode === 'skyking' &&
        local &&
        local.alive &&
        local.y >= -1.0 &&
        this.skykingZone &&
        Math.hypot(local.x - this.skykingZone.x, local.z - this.skykingZone.z) <=
          this.skykingZone.radius
    );
    const localRespawnAt = this.skykingRespawnAt.get(this.localPlayerId) ?? 0;
    const skykingRespawnIn =
      this.activeGameMode === 'skyking' && local && !local.alive && localRespawnAt > nowEpoch
        ? Math.max(0, (localRespawnAt - nowEpoch) / 1000)
        : 0;

    const snapshot: HudSnapshot = {
      gameMode: this.activeGameMode,
      phase: this.phase,
      countdownValue,
      isKickoffCountdown: inKickoff,
      mapId: mapDef.id,
      mapName: mapDef.name,
      mapSubtitle: mapDef.subtitle,
      mapBadgeColor: mapDef.badgeColor,
      vehicleLabel: mapDef.vehicleLabel,
      stamina: local ? local.stamina : 0,
      damage: localDmg,
      stability: computeStability(localDmg),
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
      flipReady: local ? isFlipReady(local, nowPerf) : false,
      flipCooldownRemaining: local
        ? Math.max(0, (local.flipCooldownUntil - nowPerf) / 1000)
        : 0,
      aliveCount,
      totalCount: allCrafts.length,
      localAlive: local ? local.alive : false,
      isLateJoiner,
      localTeam: this.teamById.get(this.localPlayerId) ?? null,
      spectatingName: specProfile ? specProfile.nickname : null,
      spectatingColor: specProfile ? specProfile.color : null,
      spectatingDamage: specDmg,
      spectatingStability: computeStability(specDmg),
      spectatingKnockouts: this.spectateTargetId
        ? (this.killCounts.get(this.spectateTargetId) ?? 0)
        : 0,
      shrinkWarningText: this.shrinkWarningText,
      shrinkPhaseLabel: this.getShrinkPhaseLabel(),
      activeArenaEventLabel: activeEvtMeta ? activeEvtMeta.label : null,
      activeArenaEventColor: activeEvtMeta ? activeEvtMeta.color : null,
      arenaTierLabel: this.skycrashScaling.tierLabel,
      startingArenaRings:
        this.activeGameMode === 'skyking'
          ? this.skykingArenaRings
          : this.skycrashScaling.arenaRings,
      currentRingRadius: this.currentShrinkRing,
      killFeed: this.killFeed,
      elapsedSeconds:
        this.phase === 'playing' ? Math.max(0, Math.floor((nowEpoch - this.matchStartEpoch) / 1000)) : 0,
      skyballScoreCyan: this.skyballScore.cyan,
      skyballScoreOrange: this.skyballScore.orange,
      skyballTimeRemaining: Math.ceil(this.getSkyballTimeRemainingMs(nowEpoch) / 1000),
      skyballOvertime: this.skyballOvertime,
      ballCamEnabled: this.ballCamEnabled,
      ballIndicator: this.ballIndicator,
      goalBanner: activeGoalBanner,
      actionCallout: activeCallout,
      winningTeam: this.winningTeam,
      skykingTimeRemaining: Math.ceil(this.getSkykingTimeRemainingMs(nowEpoch) / 1000),
      skykingZoneShiftIn: this.skykingZone
        ? Math.max(0, Math.ceil((this.skykingZone.rotatesAtEpoch - nowEpoch) / 1000))
        : 0,
      skykingTargetPoints: SKYKING_TARGET_POINTS,
      skykingLocalPoints: Math.min(
        SKYKING_TARGET_POINTS,
        Math.floor(this.skykingScores.get(this.localPlayerId) ?? 0)
      ),
      skykingInZone,
      skykingZoneContested: Boolean(this.skykingZone?.contested),
      skykingRespawnIn,
      skykingLeaders,
      fps: this.currentFps,
      winnerId: this.winnerId,
      winnerName:
        this.activeGameMode === 'skyball' && this.winningTeam
          ? TEAM_COLORS[this.winningTeam].name
          : winnerProfile?.nickname ?? null,
      winnerColor:
        this.activeGameMode === 'skyball' && this.winningTeam
          ? TEAM_COLORS[this.winningTeam].hex
          : winnerProfile?.color ?? null,
      scoreboard: this.scoreboard,
      mvpHighlights: this.mvpHighlights,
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
    this.arenaEvents.dispose();
    this.stadium.dispose();
    this.ballVisual.dispose();
    this.skykingZoneVisual.dispose();
    this.skybox.dispose();
    this.particles.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
