export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'gameover';

export type GameMode = 'skycrash' | 'skyball';

export type TeamId = 'cyan' | 'orange';

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export type PowerUpType = 'shockwave' | 'super_boost' | 'shield' | 'heavy_armor' | 'anchor';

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

export type TilePhase = 'intact' | 'warning' | 'falling' | 'gone';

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
  expiresAtEpoch: number;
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
  knockouts: number; // KOs in SKYCRASH, or Goals in SKYBALL
  totalWins: number;
  alive: boolean;
}

export interface HudSnapshot {
  gameMode: GameMode;
  phase: MatchPhase;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  isKickoffCountdown: boolean; // true during SKYBALL post-goal kickoff countdown
  mapId: MapId;
  mapName: string;
  mapSubtitle: string;
  mapBadgeColor: string;
  vehicleLabel: string;
  stamina: number;
  damage: number; // local player's Smash damage %
  boosting: boolean;
  heldPowerUp: PowerUpType | null;
  superBoostRemaining: number; // seconds
  shieldRemaining: number; // seconds
  heavyArmorRemaining: number; // seconds
  anchorRemaining: number; // seconds
  recoveryReady: boolean;
  recoveryCooldownRemaining: number; // seconds
  aliveCount: number;
  totalCount: number;
  localAlive: boolean;
  isLateJoiner: boolean;
  localTeam: TeamId | null;
  spectatingName: string | null;
  spectatingColor: string | null;
  spectatingDamage: number;
  shrinkWarningText: string | null;
  shrinkPhaseLabel: string;
  currentRingRadius: number;
  killFeed: EliminationEvent[];
  elapsedSeconds: number;
  // SKYBALL state
  skyballScoreCyan: number;
  skyballScoreOrange: number;
  skyballTimeRemaining: number; // seconds (0..180)
  skyballOvertime: boolean;
  goalBanner: GoalBannerInfo | null;
  winningTeam: TeamId | null;
  // Perf & victory
  fps: number;
  winnerId: string | null;
  winnerName: string | null;
  winnerColor: string | null;
  scoreboard: ScoreRow[];
}
