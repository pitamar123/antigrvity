import type { MatchPhase, PowerUpOrb, PowerUpType, ScoreRow } from './game';

export interface UserProfilePayload {
  nickname: string;
  color: string;
  joinedAt: number;
}

export interface TileScheduleEntry {
  key: string;
  warnAtOffsetMs: number; // ms since matchStart
  dropAtOffsetMs: number; // ms since matchStart
}

export interface SharedMatchState {
  phase: MatchPhase;
  roundId: number;
  hostId: string;
  countdownStartEpoch: number;
  matchStartEpoch: number;
  spawnOrder: string[]; // ordered player IDs for deterministic spawn ring
  tileDrops: Record<string, { warnAt: number; dropAt: number }>; // epoch ms
  powerUps: PowerUpOrb[];
  eliminatedIds: string[];
  killCounts: Record<string, number>;
  totalWins: Record<string, number>;
  winnerId: string | null;
  scoreboard: ScoreRow[];
  shrinkRingIndex: number; // current outermost intact ring (5 down to 0)
}

export interface PosePacket {
  t: number; // sender timestamp ms
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  boost: boolean;
  superBoost: boolean;
  shield: boolean;
  alive: boolean;
}

export type GameNetEvent =
  | {
      kind: 'impulse';
      targetId: string;
      fromId: string;
      ix: number;
      iz: number;
      intensity: number;
      source: 'ram' | 'shockwave';
    }
  | {
      kind: 'shockwave_fx';
      fromId: string;
      x: number;
      y: number;
      z: number;
    }
  | {
      kind: 'pickup_claim';
      orbId: string;
      type: PowerUpType;
      playerId: string;
    }
  | {
      kind: 'eliminated';
      victimId: string;
      killerId: string | null;
    };

export interface RoomStatusSnapshot {
  connected: boolean;
  roomCode: string | null;
  selfId: string | null;
  hostId: string | null;
  isHost: boolean;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    joinedAt: number;
    isHost: boolean;
  }>;
  error: string | null;
  matchState: SharedMatchState | null;
}
