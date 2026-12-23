export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'gameover';

export type PowerUpType = 'shockwave' | 'super_boost' | 'shield';

export type TilePhase = 'intact' | 'warning' | 'falling' | 'gone';

export interface PlayerProfile {
  id: string;
  nickname: string;
  color: string;
  joinedAt: number;
  isBot?: boolean;
  isHost?: boolean;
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
  heldPowerUp: PowerUpType | null;
  alive: boolean;
  lastHitBy: string | null;
  lastHitAt: number;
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
  placement: number; // 1 = winner
  knockouts: number;
  totalWins: number;
  alive: boolean;
}

export interface HudSnapshot {
  phase: MatchPhase;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  stamina: number;
  damage: number; // local player's Smash damage %
  boosting: boolean;
  heldPowerUp: PowerUpType | null;
  superBoostRemaining: number; // seconds
  shieldRemaining: number; // seconds
  aliveCount: number;
  totalCount: number;
  localAlive: boolean;
  spectatingName: string | null;
  shrinkWarningText: string | null;
  currentRingRadius: number;
  killFeed: EliminationEvent[];
  elapsedSeconds: number;
  winnerId: string | null;
  winnerName: string | null;
  winnerColor: string | null;
  scoreboard: ScoreRow[];
}
