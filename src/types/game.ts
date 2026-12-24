export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'gameover';

export type GameMode = 'skycrash' | 'skyball' | 'skyking';

export type TeamId = 'cyan' | 'orange';

export type SkyballDurationMin = 5 | 7;

export type ShadowQuality = 'off' | 'low' | 'high';
export type ParticleDensity = 'low' | 'medium' | 'high';
export type ResolutionScale = 0.75 | 1 | 1.25 | 1.5;

export interface GameSettings {
  qualityPreset: QualityTier;
  adaptiveQuality: boolean;
  resolutionScale: ResolutionScale;
  shadowQuality: ShadowQuality;
  bloomEnabled: boolean;
  bloomStrength: number; // 0..1.5
  bloomThreshold: number; // 0.45..1.0
  bloomRadius: number; // 0.1..1.0
  emissiveIntensity: number; // 0.5..1.6 multiplier
  exposure: number; // 0.75..1.35
  rgbUnderglow: boolean;
  particleDensity: ParticleDensity;
  scanlines: boolean;
  fov: number; // 55..85
  cameraShake: number; // 0..1.5
  hitStop: boolean;
  showNametags: boolean;
  showFps: boolean;
  ballCamDefault: boolean;
  masterVolume: number; // 0..100
  muted: boolean;
}

export interface SkykingZoneState {
  x: number;
  z: number;
  radius: number;
  startedAtEpoch: number;
  rotatesAtEpoch: number;
  nextX: number;
  nextZ: number;
  holderId: string | null;
  contested: boolean;
}

export interface SkycrashMatchScaling {
  participantCount: number;
  tierLabel: string; // 'Duel Arena' | 'Skirmish Arena' | 'Grand Arena'
  arenaRings: number; // active hex rings (6..11)
  tileCount: number; // 1 + 3*r*(r+1)
  shrinkInitialDelayMs: number;
  shrinkIntervalMs: number;
  tileWarningDurationMs: number;
  knockbackMult: number; // multiplier on incoming knockback (higher = punchier duels, lower = tankier large lobbies)
  damageMult: number; // multiplier on incoming Smash % damage
  powerUpIntervalMs: number;
  maxActivePowerUps: number;
  arenaEventInitialDelayMs: number;
  arenaEventIntervalMs: number;
}

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export type PowerUpType =
  | 'shockwave'
  | 'super_boost'
  | 'shield'
  | 'heavy_armor'
  | 'anchor'
  | 'repair';

export type ArenaEventType = 'jump_pads' | 'speed_rings' | 'bumper_pillars' | 'mega_drop';

export interface ActiveArenaEvent {
  id: string;
  type: ArenaEventType;
  startedAtEpoch: number;
  expiresAtEpoch: number;
  spots: Array<{ x: number; z: number }>;
}

export type MapId =
  | 'sunset_skycore'
  | 'cyber_neon'
  | 'glacier_peaks'
  | 'volcanic_forge'
  | 'sky_colosseum';

export type CraftStyle =
  | 'hover_racer'
  | 'cyber_speeder'
  | 'ice_breaker'
  | 'magma_drifter'
  | 'sky_chariot';

export type TilePhase = 'intact' | 'cracked' | 'shaking' | 'falling' | 'gone';

export type QualityTier = 'low' | 'medium' | 'high';

export interface PlayerProfile {
  id: string;
  nickname: string;
  color: string;
  joinedAt: number;
  isBot?: boolean;
  isHost?: boolean;
  team?: TeamId;
}

export interface CraftKinematics {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  stamina: number; // 0..100
  damage: number; // Smash-style knockback % (0..999)
  knockbackUntil: number; // performance.now() ms until heavy knockback hitstun fades
  boosting: boolean;
  superBoostUntil: number; // performance.now() ms
  shieldUntil: number;
  heavyArmorUntil: number;
  anchorUntil: number;
  recoveryCooldownUntil: number;
  flipDashUntil: number; // active Quick Flip / Power-Strike window
  flipCooldownUntil: number;
  speedRingUntil: number; // temporary hyper speed from Speed Ring arena event
  heldPowerUp: PowerUpType | null;
  alive: boolean;
  lastHitBy: string | null;
  lastHitAt: number;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  lastTouchId: string | null;
  lastTouchTeam: TeamId | null;
}

export interface GoalBannerInfo {
  scoringTeam: TeamId;
  scorerName: string;
  scorerColor: string;
  isOwnGoal: boolean;
  callout?: string; // e.g. "TOP CORNER!", "POWER STRIKE!"
  expiresAtEpoch: number;
}

export interface ActionCallout {
  id: string;
  title: string;
  subtitle?: string;
  color: string;
  expiresAtEpoch: number;
}

export interface BallIndicatorState {
  visible: boolean;
  angleRad: number; // screen angle pointing toward off-screen ball or SKYKING zone
  distance: number;
}

export interface PowerUpOrb {
  id: string;
  type: PowerUpType;
  tileKey: string;
  x: number;
  z: number;
  spawnedAt: number;
}

export interface EliminationEvent {
  id: string;
  victimId: string;
  victimName: string;
  victimColor: string;
  killerId: string | null;
  killerName: string | null;
  killerColor: string | null;
  timestamp: number;
  placement: number;
}

export interface ScoreRow {
  id: string;
  nickname: string;
  color: string;
  isBot?: boolean;
  team?: TeamId;
  placement: number; // 1 = winner
  knockouts: number; // KOs in SKYCRASH/SKYKING, Goals in SKYBALL
  saves: number; // Goal saves in SKYBALL, Zone Points in SKYKING
  survivalSec: number; // Survival duration in SKYCRASH
  totalWins: number;
  alive: boolean;
}

export interface MvpHighlight {
  label: string;
  playerName: string;
  playerColor: string;
  statText: string;
}

export interface SkykingLeaderEntry {
  id: string;
  nickname: string;
  color: string;
  points: number;
}

export interface HudSnapshot {
  gameMode: GameMode;
  phase: MatchPhase;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  isKickoffCountdown: boolean;
  mapId: MapId;
  mapName: string;
  mapSubtitle: string;
  mapBadgeColor: string;
  vehicleLabel: string;
  stamina: number;
  damage: number; // Smash knockback %
  stability: number; // 0..100 hull stability meter (100 at 0% damage)
  boosting: boolean;
  heldPowerUp: PowerUpType | null;
  superBoostRemaining: number;
  shieldRemaining: number;
  heavyArmorRemaining: number;
  anchorRemaining: number;
  recoveryReady: boolean;
  recoveryCooldownRemaining: number;
  flipReady: boolean;
  flipCooldownRemaining: number;
  aliveCount: number;
  totalCount: number;
  localAlive: boolean;
  isLateJoiner: boolean;
  localTeam: TeamId | null;
  spectatingName: string | null;
  spectatingColor: string | null;
  spectatingDamage: number;
  spectatingStability: number;
  spectatingKnockouts: number;
  shrinkWarningText: string | null;
  shrinkPhaseLabel: string;
  activeArenaEventLabel: string | null;
  activeArenaEventColor: string | null;
  arenaTierLabel: string;
  startingArenaRings: number;
  currentRingRadius: number;
  killFeed: EliminationEvent[];
  elapsedSeconds: number;
  // SKYBALL state
  skyballScoreCyan: number;
  skyballScoreOrange: number;
  skyballTimeRemaining: number;
  skyballOvertime: boolean;
  ballCamEnabled: boolean;
  ballIndicator: BallIndicatorState;
  goalBanner: GoalBannerInfo | null;
  actionCallout: ActionCallout | null;
  winningTeam: TeamId | null;
  // SKYKING (Neon Zone Control) state
  skykingTimeRemaining: number;
  skykingZoneShiftIn: number;
  skykingTargetPoints: number;
  skykingLocalPoints: number;
  skykingInZone: boolean;
  skykingZoneContested: boolean;
  skykingRespawnIn: number;
  skykingLeaders: SkykingLeaderEntry[];
  // Perf & victory
  fps: number;
  winnerId: string | null;
  winnerName: string | null;
  winnerColor: string | null;
  scoreboard: ScoreRow[];
  mvpHighlights: MvpHighlight[];
}
