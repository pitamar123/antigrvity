import type {
  ActiveArenaEvent,
  ConnectionQuality,
  GameMode,
  GoalBannerInfo,
  MapId,
  MatchPhase,
  MvpHighlight,
  PowerUpOrb,
  PowerUpType,
  ScoreRow,
  SkyballDurationMin,
  SkycrashMatchScaling,
  SkykingZoneState,
  TeamId,
} from './game';

export interface UserProfilePayload {
  nickname: string;
  color: string;
  joinedAt: number;
  isCreator?: boolean;
  preferredTeam?: TeamId | null;
  modeVote?: { roundId: number; mode: GameMode } | null;
}

export interface TileScheduleEntry {
  key: string;
  warnAtOffsetMs: number; // ms since matchStart
  dropAtOffsetMs: number; // ms since matchStart
}

export interface SharedMatchState {
  gameMode: GameMode;
  phase: MatchPhase;
  roundId: number;
  mapId: MapId;
  hostId: string;
  countdownStartEpoch: number;
  matchStartEpoch: number;
  spawnOrder: string[]; // ordered player IDs for deterministic spawn ring
  teams: Record<string, TeamId>; // assigned teams for SKYBALL
  tileDrops: Record<string, { warnAt: number; dropAt: number }>; // epoch ms
  arenaEvent?: ActiveArenaEvent | null; // SKYCRASH mid-round tactical arena event
  skycrashScaling?: SkycrashMatchScaling; // host-computed player-count scaling parameters
  powerUps: PowerUpOrb[];
  eliminatedIds: string[];
  killCounts: Record<string, number>; // KOs in SKYCRASH/SKYKING, Goals in SKYBALL
  saveCounts?: Record<string, number>; // Goal saves in SKYBALL
  totalWins: Record<string, number>;
  winnerId: string | null;
  winningTeam?: TeamId | null;
  scoreboard: ScoreRow[];
  mvpHighlights?: MvpHighlight[];
  shrinkRingIndex: number; // current outermost intact ring (starting rings down to 0)
  // SKYBALL authoritative match state
  skyballDurationMin?: SkyballDurationMin;
  skyballScore?: { cyan: number; orange: number };
  skyballClockMsRemaining?: number;
  skyballClockAnchorEpoch?: number;
  skyballOvertime?: boolean;
  skyballKickoffSeq?: number;
  skyballKickoffEndEpoch?: number;
  skyballGoalBanner?: GoalBannerInfo | null;
  boostPadRespawns?: Record<string, number>; // padId -> respawn epoch ms
  // SKYKING (Neon Zone Control) authoritative match state
  skykingZone?: SkykingZoneState | null;
  skykingScores?: Record<string, number>;
  skykingLeaderId?: string | null;
  skykingClockMsRemaining?: number;
  skykingClockAnchorEpoch?: number;
  skykingRespawnAt?: Record<string, number>; // playerId -> respawn epoch ms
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

/**
 * Compact quantized numeric tuple for low-bandwidth 20 Hz pose broadcasts:
 * [t, x*100, y*100, z*100, vx*10, vy*10, vz*10, yaw*1000, pitch*100, roll*100, flagsBitmask, damage]
 */
export type CompactPoseTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * Compact quantized numeric tuple for 20 Hz SKYBALL ball broadcasts:
 * [t, x*100, y*100, z*100, vx*10, vy*10, vz*10, spinX*10, spinZ*10, lastTeamCode (0=none,1=cyan,2=orange)]
 */
export type CompactBallTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export function packPose(p: PosePacket): CompactPoseTuple {
  const flags =
    (p.boost ? 1 : 0) |
    (p.superBoost ? 2 : 0) |
    (p.shield ? 4 : 0) |
    (p.heavyArmor ? 8 : 0) |
    (p.anchor ? 16 : 0) |
    (p.alive ? 32 : 0);
  return [
    Math.round(p.t),
    Math.round(p.x * 100),
    Math.round(p.y * 100),
    Math.round(p.z * 100),
    Math.round(p.vx * 10),
    Math.round(p.vy * 10),
    Math.round(p.vz * 10),
    Math.round(p.yaw * 1000),
    Math.round(p.pitch * 100),
    Math.round(p.roll * 100),
    flags,
    Math.round(p.damage),
  ];
}

export function unpackPose(raw: CompactPoseTuple | PosePacket): PosePacket {
  if (!Array.isArray(raw)) return raw;
  const flags = raw[10] | 0;
  return {
    t: raw[0],
    x: raw[1] / 100,
    y: raw[2] / 100,
    z: raw[3] / 100,
    vx: raw[4] / 10,
    vy: raw[5] / 10,
    vz: raw[6] / 10,
    yaw: raw[7] / 1000,
    pitch: raw[8] / 100,
    roll: raw[9] / 100,
    boost: Boolean(flags & 1),
    superBoost: Boolean(flags & 2),
    shield: Boolean(flags & 4),
    heavyArmor: Boolean(flags & 8),
    anchor: Boolean(flags & 16),
    alive: Boolean(flags & 32),
    damage: raw[11] ?? 0,
  };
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
      kind: 'ball_kick';
      targetId: string; // hostId
      strikerId: string;
      strikerTeam: TeamId;
      ix: number;
      iy: number;
      iz: number;
      powerShot: boolean;
      isPowerStrike?: boolean;
    }
  | {
      kind: 'goal_fx';
      scoringTeam: TeamId;
      x: number;
      y: number;
      z: number;
    }
  | {
      kind: 'boost_pad_claim';
      targetId: string; // hostId
      padId: string;
      playerId: string;
    }
  | {
      kind: 'zone_shift_fx';
      x: number;
      z: number;
    }
  | {
      kind: 'clock_ping';
      targetId: string;
      seq: number;
      clientSentMs: number;
      reportedRttMs?: number;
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
  reconnecting: boolean;
  roomCode: string | null;
  selfId: string | null;
  hostId: string | null;
  isHost: boolean;
  isCreator: boolean;
  selectedMode: GameMode;
  skyballDurationMin: SkyballDurationMin;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    joinedAt: number;
    isHost: boolean;
    team: TeamId;
  }>;
  modeVotes: { skycrash: number; skyball: number; skyking: number };
  localVote: GameMode | null;
  relaysConnected: number;
  relaysTotal: number;
  pingMs: number | null;
  connectionQuality: ConnectionQuality;
  hostMigratedNotice: string | null;
  searchElapsedSec: number;
  searchTimedOut: boolean;
  peerFailures: number;
  clockSkewCorrectedMs: number;
  error: string | null;
  matchState: SharedMatchState | null;
}
