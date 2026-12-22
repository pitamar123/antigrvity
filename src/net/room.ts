import { joinRoom, type MessageAction, type Room, type SharedState, type Unsubscribe, type UserState } from 'trystero';
import { ARENA_RINGS, COUNTDOWN_SECONDS, MAX_PLAYERS, TRYSTERO_APP_ID } from '../game/constants';
import type {
  GameNetEvent,
  PosePacket,
  RoomStatusSnapshot,
  SharedMatchState,
  UserProfilePayload,
} from '../types/net';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function getRoomCodeFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room');
  if (!raw) return null;
  const clean = normalizeRoomCode(raw);
  return clean.length === 4 ? clean : null;
}

export function setRoomCodeInUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('room', code);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

export function buildInviteLink(code: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', code);
  return url.toString();
}

export interface RoomClientCallbacks {
  onStatusChange: (status: RoomStatusSnapshot) => void;
  onRemotePose: (userId: string, pose: PosePacket) => void;
  onNetEvent: (event: GameNetEvent, fromUserId: string) => void;
}

export class RoomClient {
  private callbacks: RoomClientCallbacks;
  private room: Room | null = null;
  private unsubs: Unsubscribe[] = [];

  private profileState: UserState<UserProfilePayload | null> | null = null;
  private matchState: SharedState<SharedMatchState | null> | null = null;
  private poseAction: MessageAction<PosePacket> | null = null;
  private eventAction: MessageAction<GameNetEvent> | null = null;

  private roomCode: string | null = null;
  private selfId: string | null = null;
  private localJoinedAt = Date.now();
  private localProfile: UserProfilePayload = {
    nickname: 'Pilot',
    color: '#00f5ff',
    joinedAt: Date.now(),
  };
  private currentMatch: SharedMatchState | null = null;
  private lastError: string | null = null;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
  }

  public async join(
    rawCode: string,
    nickname: string,
    color: string,
    isCreator = false
  ): Promise<void> {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      this.lastError = 'Enter a valid 4-character room code.';
      this.emitStatus();
      return;
    }

    await this.leave(false);

    this.roomCode = code;
    this.lastError = null;
    // Creator gets slight timestamp priority so they become initial Host cleanly
    this.localJoinedAt = isCreator ? Date.now() - 5000 : Date.now();
    this.localProfile = {
      nickname: nickname.trim() || 'Pilot',
      color,
      joinedAt: this.localJoinedAt,
    };

    setRoomCodeInUrl(code);

    const room = joinRoom(
      {
        appId: TRYSTERO_APP_ID,
        maxUsers: MAX_PLAYERS,
        identity: 'none',
      },
      code
    );
    this.room = room;

    const profileState = room.makeUserState<UserProfilePayload>('profile', null);
    const matchState = room.makeState<SharedMatchState>('match', null);
    const poseAction = room.makeAction<PosePacket>('pose');
    const eventAction = room.makeAction<GameNetEvent>('event');

    this.profileState = profileState;
    this.matchState = matchState;
    this.poseAction = poseAction;
    this.eventAction = eventAction;

    this.unsubs.push(
      room.onError((err) => {
        if (err.code === 'room-full' && Object.keys(room.getPeers()).length === 0) {
          this.lastError = `Room ${code} is full (max ${MAX_PLAYERS} players).`;
          this.emitStatus();
        } else if (err.code === 'relay-failed') {
          this.lastError = 'Unable to reach signaling relays. Check your internet connection.';
          this.emitStatus();
        }
      })
    );

    this.unsubs.push(
      room.onUserJoin(() => {
        this.lastError = null;
        this.emitStatus();
      })
    );

    this.unsubs.push(
      room.onUserLeave(() => {
        this.emitStatus();
      })
    );

    this.unsubs.push(
      profileState.onChange(
        () => {
          this.emitStatus();
        },
        { replay: true }
      )
    );

    this.unsubs.push(
      matchState.onChange(
        (value) => {
          this.currentMatch = value;
          this.emitStatus();
        },
        { replay: true }
      )
    );

    this.unsubs.push(
      poseAction.onMessage((pose, ctx) => {
        this.callbacks.onRemotePose(ctx.userId, pose);
      })
    );

    this.unsubs.push(
      eventAction.onMessage((evt, ctx) => {
        this.callbacks.onNetEvent(evt, ctx.userId);
      })
    );

    const self = await room.getSelf();
    if (this.room !== room) return; // left while awaiting
    this.selfId = self.userId;

    await profileState.set({ ...this.localProfile });
    this.emitStatus();
  }

  public updateLocalProfile(nickname: string, color: string): void {
    this.localProfile = {
      nickname: nickname.trim() || 'Pilot',
      color,
      joinedAt: this.localJoinedAt,
    };
    if (this.profileState) {
      void this.profileState.set({ ...this.localProfile });
    }
    this.emitStatus();
  }

  public startMatch(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.isHost || !this.matchState || !this.selfId) return;

    const prevRound = this.currentMatch?.roundId ?? 0;
    const prevWins = this.currentMatch?.totalWins ?? {};
    const now = Date.now();

    const nextMatch: SharedMatchState = {
      phase: 'countdown',
      roundId: prevRound + 1,
      hostId: this.selfId,
      countdownStartEpoch: now,
      matchStartEpoch: now + COUNTDOWN_SECONDS * 1000,
      spawnOrder: snap.players.map((p) => p.id),
      tileDrops: {},
      powerUps: [],
      eliminatedIds: [],
      killCounts: {},
      totalWins: { ...prevWins },
      winnerId: null,
      scoreboard: [],
      shrinkRingIndex: ARENA_RINGS,
    };

    this.currentMatch = nextMatch;
    void this.matchState.set(nextMatch);
    this.emitStatus();
  }

  public returnRoomToLobby(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.isHost || !this.matchState || !this.selfId) return;

    const prevRound = this.currentMatch?.roundId ?? 0;
    const prevWins = this.currentMatch?.totalWins ?? {};

    const nextMatch: SharedMatchState = {
      phase: 'lobby',
      roundId: prevRound,
      hostId: this.selfId,
      countdownStartEpoch: 0,
      matchStartEpoch: 0,
      spawnOrder: [],
      tileDrops: {},
      powerUps: [],
      eliminatedIds: [],
      killCounts: {},
      totalWins: { ...prevWins },
      winnerId: null,
      scoreboard: [],
      shrinkRingIndex: ARENA_RINGS,
    };

    this.currentMatch = nextMatch;
    void this.matchState.set(nextMatch);
    this.emitStatus();
  }

  public publishMatchState(next: SharedMatchState): void {
    if (!this.matchState) return;
    this.currentMatch = next;
    void this.matchState.set(next);
    this.emitStatus();
  }

  public sendPose(pose: PosePacket): void {
    if (!this.poseAction || !this.room) return;
    void this.poseAction.send(pose).catch(() => {
      // Transient WebRTC send errors on peer disconnect can be safely ignored
    });
  }

  public sendEvent(evt: GameNetEvent): void {
    if (!this.eventAction || !this.room) return;
    if (evt.kind === 'impulse') {
      const users = this.room.getUsers();
      if (!users[evt.targetId]) return;
      void this.eventAction.send(evt, { target: evt.targetId }).catch(() => {});
    } else {
      void this.eventAction.send(evt).catch(() => {});
    }
  }

  public async leave(clearUrl = true): Promise<void> {
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs = [];

    const oldRoom = this.room;
    this.room = null;
    this.profileState = null;
    this.matchState = null;
    this.poseAction = null;
    this.eventAction = null;
    this.roomCode = null;
    this.selfId = null;
    this.currentMatch = null;
    this.lastError = null;

    if (clearUrl) {
      setRoomCodeInUrl(null);
    }

    if (oldRoom) {
      try {
        await oldRoom.leave();
      } catch {
        // Ignore cleanup errors
      }
    }

    this.emitStatus();
  }

  public getSnapshot(): RoomStatusSnapshot {
    if (!this.room || !this.roomCode || !this.selfId) {
      return {
        connected: false,
        roomCode: this.roomCode,
        selfId: this.selfId,
        hostId: null,
        isHost: false,
        players: [],
        error: this.lastError,
        matchState: null,
      };
    }

    const activeUserIds = new Set<string>([this.selfId, ...Object.keys(this.room.getUsers())]);
    const allProfiles = this.profileState ? this.profileState.getAll() : {};

    const players: Array<{
      id: string;
      nickname: string;
      color: string;
      joinedAt: number;
      isHost: boolean;
    }> = [];

    for (const uid of activeUserIds) {
      const prof =
        uid === this.selfId
          ? this.localProfile
          : allProfiles[uid] ?? {
              nickname: `Pilot-${uid.slice(0, 4)}`,
              color: '#38bdf8',
              joinedAt: Date.now(),
            };
      players.push({
        id: uid,
        nickname: prof.nickname,
        color: prof.color,
        joinedAt: prof.joinedAt,
        isHost: false,
      });
    }

    // Deterministic host election: earliest joinedAt, tie-break by lexicographical userId
    players.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    const hostId = players[0]?.id ?? this.selfId;
    for (const p of players) {
      p.isHost = p.id === hostId;
    }

    return {
      connected: true,
      roomCode: this.roomCode,
      selfId: this.selfId,
      hostId,
      isHost: hostId === this.selfId,
      players,
      error: this.lastError,
      matchState: this.currentMatch,
    };
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange(this.getSnapshot());
  }
}
