import type { MapId, MatchPhase, PowerUpOrb, PowerUpType, ScoreRow } from './game';

export interface UserProfilePayload {
  nickname: string;
  color: string;
  joinedAt: number;
  isCreator?: boolean;
}

export interface TileScheduleEntry {
  key: string;
  warnAtOffsetMs: number; // ms since matchStart
  dropAtOffsetMs: number; // ms since matchStart
}

export interface SharedMatchState {
  phase: MatchPhase;
  roundId: number;
  mapId: MapId;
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
  shrinkRingIndex: number; // current outermost intact ring (7 down to 0)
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
  heavyArmor: boolean;
  anchor: boolean;
  alive: boolean;
  damage: number;
}

export type GameNetEvent =
  | {
      kind: 'impulse';
      targetId: string;
      fromId: string;
      ix: number;
      iz: number;
      intensity: number;
      damage?: number;
      source: 'ram' | 'shockwave';
    }
  | {
      kind: 'shockwave_fx';
      fromId: string;
      x: number;
      y: number;
      z: number;
      radius: number;
    }
  | {
      kind: 'pickup_claim';
      orbId: string;
      type: PowerUpType;
      playerId: string;
    }
  | {
      kind: 'pickup_granted';
      orbId: string;
      type: PowerUpType;
      playerId: string;
    }
  | {
      kind: 'eliminated';
      victimId: string;
      killerId: string | null;
    }
  | {
      kind: 'clock_ping';
      targetId: string;
      seq: number;
      clientSentMs: number;
    }
  | {
      kind: 'clock_pong';
      targetId: string;
      seq: number;
      clientSentMs: number;
      hostNowMs: number;
    };

export type RoomConnectionStatus = 'idle' | 'connecting' | 'searching' | 'connected';

export interface RoomStatusSnapshot {
  status: RoomConnectionStatus;
  connected: boolean;
  roomCode: string | null;
  selfId: string | null;
  hostId: string | null;
  isHost: boolean;
  isCreator: boolean;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    joinedAt: number;
    isHost: boolean;
  }>;
  relaysConnected: number;
  relaysTotal: number;
  searchElapsedSec: number;
  searchTimedOut: boolean;
  peerFailures: number;
  clockSkewCorrectedMs: number;
  error: string | null;
  matchState: SharedMatchState | null;
}
