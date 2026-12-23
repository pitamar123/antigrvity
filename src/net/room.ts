import {
  getRelaySockets,
  joinRoom,
  setRelayConnectivity,
  type MessageAction,
  type Room,
  type SharedState,
  type Unsubscribe,
  type UserState,
} from 'trystero';
import { ARENA_RINGS, COUNTDOWN_SECONDS, MAX_PLAYERS, TRYSTERO_APP_ID } from '../game/constants';
import { DEFAULT_LOBBY_MAP_ID, pickRandomMapId } from '../game/maps';
import type { MapId } from '../types/game';
import type {
  GameNetEvent,
  PosePacket,
  RoomConnectionStatus,
  RoomStatusSnapshot,
  SharedMatchState,
  UserProfilePayload,
} from '../types/net';
import { getDetectedClockSkewMs, syncClock, wasClockPatched } from './clock';
import { buildIceConfig } from './ice';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RELAY_REDUNDANCY = 14;
const AUTO_RETRY_SEC = 9;
const SEARCH_TIMEOUT_SEC = 16;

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
  onClockOffsetChange?: (offsetMs: number) => void;
}

export class RoomClient {
  private callbacks: RoomClientCallbacks;
  private room: Room | null = null;
  private profileState: UserState<UserProfilePayload | null> | null = null;
  private matchState: SharedState<SharedMatchState | null> | null = null;
  private poseAction: MessageAction<PosePacket> | null = null;
  private eventAction: MessageAction<GameNetEvent> | null = null;
  private unsubs: Unsubscribe[] = [];

  private status: RoomConnectionStatus = 'idle';
  private roomCode: string | null = null;
  private selfId: string | null = null;
  private isCreator = false;
  private localJoinedAt = Date.now();
  private localProfile: UserProfilePayload = {
    nickname: 'Pilot',
    color: '#00f5ff',
    joinedAt: Date.now(),
    isCreator: false,
  };
  private currentMatch: SharedMatchState | null = null;
  private lastMapId: MapId | null = null;
  private lastError: string | null = null;

  // Connection health & searching state
  private joinSeq = 0;
  private searchStartedAt = 0;
  private searchTimedOut = false;
  private hasAutoRetried = false;
  private peerFailures = 0;
  private statusPollTimer: number | null = null;

  // Host gameplay clock synchronization
  private clockSyncTimer: number | null = null;
  private clockWarmupTimers: number[] = [];
  private clockPingSeq = 0;
  private clockSamples: Array<{ rtt: number; offset: number }> = [];
  private lastSyncedHostId: string | null = null;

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

    this.searchStartedAt = performance.now();
    this.searchTimedOut = false;
    this.hasAutoRetried = false;
    this.peerFailures = 0;

    await this.openRoomAttempt(code, nickname, color, isCreator, false);
  }

  public async retry(): Promise<void> {
    if (!this.roomCode) return;
    const code = this.roomCode;
    const nick = this.localProfile.nickname;
    const color = this.localProfile.color;
    const creator = this.isCreator;

    this.searchStartedAt = performance.now();
    this.searchTimedOut = false;
    this.hasAutoRetried = false;
    this.peerFailures = 0;
    this.lastError = null;

    await this.openRoomAttempt(code, nick, color, creator, false);
  }

  private async openRoomAttempt(
    code: string,
    nickname: string,
    color: string,
    isCreator: boolean,
    isAutoRetry: boolean
  ): Promise<void> {
    const seq = ++this.joinSeq;

    await this.teardownRoomOnly();
    if (seq !== this.joinSeq) return;

    this.roomCode = code;
    this.isCreator = isCreator;
    if (!isAutoRetry) {
      this.lastError = null;
      this.status = 'connecting';
    } else {
      this.status = 'searching';
    }
    this.localJoinedAt = Date.now();
    this.localProfile = {
      nickname: nickname.trim() || 'Pilot',
      color,
      joinedAt: this.localJoinedAt,
      isCreator,
    };

    setRoomCodeInUrl(code);
    this.emitStatus();

    // 1. Calibrate wall clock so Nostr event timestamps stay within relays' 60s window
    await syncClock(2500);
    if (seq !== this.joinSeq) return;

    // 2. Build STUN + port 80/443 TURN ICE configuration
    const ice = await buildIceConfig();
    if (seq !== this.joinSeq) return;

    // Ensure Trystero relay sockets are online (recovers after mobile sleep/tab switches)
    try {
      setRelayConnectivity('online');
    } catch {
      // Ignore if unavailable
    }

    const room = joinRoom(
      {
        appId: TRYSTERO_APP_ID,
        maxUsers: MAX_PLAYERS,
        identity: 'none',
        relayConfig: {
          redundancy: RELAY_REDUNDANCY,
          warnOnRelayFailure: false,
        },
        rtcConfig: ice.rtcConfig,
        turnConfig: ice.turnConfig,
        trickleIce: true,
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
        if (this.room !== room) return;
        if (err.code === 'room-full' && Object.keys(room.getUsers()).length === 0) {
          this.lastError = `Room ${code} is full (max ${MAX_PLAYERS} players).`;
          this.emitStatus();
        } else if (err.code === 'peer-connect-failed' || err.code === 'handshake-failed') {
          this.peerFailures++;
          if (this.status === 'searching' && this.peerFailures >= 2) {
            this.lastError =
              'Found the room, but a strict firewall/NAT blocked the P2P link. Tap Retry or try Wi-Fi / mobile data.';
          }
          this.emitStatus();
        } else if (err.code === 'relay-failed') {
          const { open } = this.getRelayCounts();
          if (open === 0 && this.getSearchElapsedSec() >= 4) {
            this.lastError =
              'Signaling relays are blocked on this network. Try switching Wi-Fi/cellular or disabling VPN.';
            this.emitStatus();
          }
        }
      })
    );

    this.unsubs.push(
      room.onUserJoin(() => {
        if (this.room !== room) return;
        this.markPeerActivity();
        this.emitStatus();
        this.ensureClockSyncSchedule();
      })
    );

    this.unsubs.push(
      room.onUserLeave(() => {
        if (this.room !== room) return;
        this.emitStatus();
        this.ensureClockSyncSchedule();
      })
    );

    this.unsubs.push(
      profileState.onChange(
        (_val, ctx) => {
          if (this.room !== room) return;
          if (!ctx.self) {
            this.markPeerActivity();
          }
          this.emitStatus();
          this.ensureClockSyncSchedule();
        },
        { replay: true }
      )
    );

    this.unsubs.push(
      matchState.onChange(
        (value) => {
          if (this.room !== room) return;
          this.currentMatch = value;
          if (value) {
            this.markPeerActivity();
          }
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
        if (evt.kind === 'clock_ping') {
          this.handleClockPing(evt, ctx.userId);
          return;
        }
        if (evt.kind === 'clock_pong') {
          this.handleClockPong(evt);
          return;
        }
        this.callbacks.onNetEvent(evt, ctx.userId);
      })
    );

    const self = await room.getSelf();
    if (this.room !== room || seq !== this.joinSeq) return;
    this.selfId = self.userId;

    await profileState.set({ ...this.localProfile });
    if (this.room !== room || seq !== this.joinSeq) return;

    const remoteCount = Object.keys(room.getUsers()).length;
    if (this.isCreator || remoteCount > 0) {
      this.status = 'connected';
      this.searchTimedOut = false;
      this.lastError = null;
    } else {
      this.status = 'searching';
    }

    this.startStatusPolling();
    this.emitStatus();
    this.ensureClockSyncSchedule();
  }

  private markPeerActivity(): void {
    if (this.status === 'searching' || this.status === 'connecting') {
      this.status = 'connected';
      this.searchTimedOut = false;
      this.lastError = null;
    }
  }

  private getRelayCounts(): { open: number; total: number } {
    const sockets = getRelaySockets();
    const values = Object.values(sockets);
    let open = 0;
    for (const ws of values) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        open++;
      }
    }
    return { open, total: Math.max(values.length, RELAY_REDUNDANCY) };
  }

  private getSearchElapsedSec(): number {
    if (!this.searchStartedAt) return 0;
    return Math.max(0, Math.floor((performance.now() - this.searchStartedAt) / 1000));
  }

  private startStatusPolling(): void {
    this.stopStatusPolling();
    this.statusPollTimer = window.setInterval(() => {
      if (!this.room || !this.roomCode) return;

      const remoteCount = Object.keys(this.room.getUsers()).length;
      if (this.status === 'searching' && remoteCount > 0) {
        this.markPeerActivity();
      }

      if (this.status === 'searching') {
        const elapsed = this.getSearchElapsedSec();

        // One automatic reconnect burst at 9s to handle stale sockets or host app-switching
        if (elapsed >= AUTO_RETRY_SEC && !this.hasAutoRetried) {
          this.hasAutoRetried = true;
          void this.openRoomAttempt(
            this.roomCode,
            this.localProfile.nickname,
            this.localProfile.color,
            false,
            true
          );
          return;
        }

        if (elapsed >= SEARCH_TIMEOUT_SEC && !this.searchTimedOut) {
          this.searchTimedOut = true;
          const { open } = this.getRelayCounts();
          if (open === 0) {
            this.lastError =
              'Could not reach any signaling relays (0 connected). Your Wi-Fi, school network, or VPN may block WebSockets — try mobile data or another network.';
          } else if (this.peerFailures > 0) {
            this.lastError =
              'Found the host, but your network NAT/firewall blocked the peer connection. Tap Retry or try switching between Wi-Fi and cellular.';
          } else {
            this.lastError = `No host found in room ${this.roomCode}. Check the 4-letter code, make sure the host still has the page open, or tap Retry.`;
          }
        }
      }

      this.emitStatus();
    }, 1000);
  }

  private stopStatusPolling(): void {
    if (this.statusPollTimer !== null) {
      window.clearInterval(this.statusPollTimer);
      this.statusPollTimer = null;
    }
  }

  private ensureClockSyncSchedule(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.hostId || !snap.selfId) {
      this.stopClockSync();
      return;
    }

    if (snap.isHost) {
      this.stopClockSync();
      this.lastSyncedHostId = snap.hostId;
      this.clockSamples = [];
      this.callbacks.onClockOffsetChange?.(0);
      return;
    }

    if (this.lastSyncedHostId !== snap.hostId) {
      this.stopClockSync();
      this.lastSyncedHostId = snap.hostId;
      this.clockSamples = [];
      // Quick warmup pings, then steady refresh every 18s
      this.clockWarmupTimers.push(window.setTimeout(() => this.sendClockPing(), 250));
      this.clockWarmupTimers.push(window.setTimeout(() => this.sendClockPing(), 1300));
      this.clockSyncTimer = window.setInterval(() => this.sendClockPing(), 18000);
    }
  }

  private stopClockSync(): void {
    if (this.clockSyncTimer !== null) {
      window.clearInterval(this.clockSyncTimer);
      this.clockSyncTimer = null;
    }
    for (const id of this.clockWarmupTimers) {
      window.clearTimeout(id);
    }
    this.clockWarmupTimers = [];
  }

  private sendClockPing(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || snap.isHost || !snap.hostId) return;
    this.sendEvent({
      kind: 'clock_ping',
      targetId: snap.hostId,
      seq: ++this.clockPingSeq,
      clientSentMs: Date.now(),
    });
  }

  private handleClockPing(
    evt: Extract<GameNetEvent, { kind: 'clock_ping' }>,
    fromUserId: string
  ): void {
    if (!this.selfId) return;
    if (evt.targetId !== this.selfId) return;
    this.sendEvent({
      kind: 'clock_pong',
      targetId: fromUserId,
      seq: evt.seq,
      clientSentMs: evt.clientSentMs,
      hostNowMs: Date.now(),
    });
  }

  private handleClockPong(evt: Extract<GameNetEvent, { kind: 'clock_pong' }>): void {
    if (!this.selfId || evt.targetId !== this.selfId) return;
    const recvMs = Date.now();
    const rtt = recvMs - evt.clientSentMs;
    if (rtt < 0 || rtt > 3000) return;

    const offset = Math.round(evt.hostNowMs - (evt.clientSentMs + rtt / 2));
    this.clockSamples.push({ rtt, offset });
    if (this.clockSamples.length > 6) {
      this.clockSamples.shift();
    }

    // Lowest-RTT sample has the least asymmetric queueing jitter
    let best = this.clockSamples[0];
    for (const s of this.clockSamples) {
      if (s.rtt < best.rtt) best = s;
    }
    this.callbacks.onClockOffsetChange?.(best.offset);
  }

  public updateLocalProfile(nickname: string, color: string): void {
    this.localProfile = {
      nickname: nickname.trim() || 'Pilot',
      color,
      joinedAt: this.localJoinedAt,
      isCreator: this.isCreator,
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
    const mapId = pickRandomMapId(this.lastMapId);
    this.lastMapId = mapId;

    const nextMatch: SharedMatchState = {
      phase: 'countdown',
      roundId: prevRound + 1,
      mapId,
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
      mapId: this.currentMatch?.mapId ?? DEFAULT_LOBBY_MAP_ID,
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
    if (
      evt.kind === 'impulse' ||
      evt.kind === 'clock_ping' ||
      evt.kind === 'clock_pong'
    ) {
      const users = this.room.getUsers();
      if (!users[evt.targetId]) return;
      void this.eventAction.send(evt, { target: evt.targetId }).catch(() => {});
    } else if (evt.kind === 'pickup_granted') {
      const users = this.room.getUsers();
      if (!users[evt.playerId]) return;
      void this.eventAction.send(evt, { target: evt.playerId }).catch(() => {});
    } else {
      void this.eventAction.send(evt).catch(() => {});
    }
  }

  private async teardownRoomOnly(): Promise<void> {
    this.stopStatusPolling();
    this.stopClockSync();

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
    this.selfId = null;
    this.currentMatch = null;
    this.lastSyncedHostId = null;
    this.clockSamples = [];

    if (oldRoom) {
      try {
        await oldRoom.leave();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async leave(clearUrl = true): Promise<void> {
    this.joinSeq++;
    await this.teardownRoomOnly();

    this.status = 'idle';
    this.roomCode = null;
    this.isCreator = false;
    this.lastError = null;
    this.searchStartedAt = 0;
    this.searchTimedOut = false;
    this.hasAutoRetried = false;
    this.peerFailures = 0;
    this.callbacks.onClockOffsetChange?.(0);

    if (clearUrl) {
      setRoomCodeInUrl(null);
    }

    this.emitStatus();
  }

  public getSnapshot(): RoomStatusSnapshot {
    const relays = this.getRelayCounts();
    const clockSkewCorrectedMs = wasClockPatched() ? getDetectedClockSkewMs() : 0;

    if (this.status === 'idle' || !this.roomCode) {
      return {
        status: 'idle',
        connected: false,
        roomCode: null,
        selfId: null,
        hostId: null,
        isHost: false,
        isCreator: false,
        players: [],
        relaysConnected: relays.open,
        relaysTotal: relays.total,
        searchElapsedSec: 0,
        searchTimedOut: false,
        peerFailures: 0,
        clockSkewCorrectedMs,
        error: this.lastError,
        matchState: null,
      };
    }

    if (this.status !== 'connected' || !this.room || !this.selfId) {
      return {
        status: this.status,
        connected: false,
        roomCode: this.roomCode,
        selfId: this.selfId,
        hostId: null,
        isHost: false,
        isCreator: this.isCreator,
        players: [],
        relaysConnected: relays.open,
        relaysTotal: relays.total,
        searchElapsedSec: this.getSearchElapsedSec(),
        searchTimedOut: this.searchTimedOut,
        peerFailures: this.peerFailures,
        clockSkewCorrectedMs,
        error: this.lastError,
        matchState: null,
      };
    }

    const activeUserIds = new Set<string>([this.selfId, ...Object.keys(this.room.getUsers())]);
    const allProfiles = this.profileState ? this.profileState.getAll() : {};

    const candidates: Array<{
      id: string;
      nickname: string;
      color: string;
      joinedAt: number;
      isCreator: boolean;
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
              isCreator: false,
            };
      candidates.push({
        id: uid,
        nickname: prof.nickname,
        color: prof.color,
        joinedAt: prof.joinedAt,
        isCreator: Boolean(prof.isCreator),
        isHost: false,
      });
    }

    // Clock-skew-proof host election: creator wins; if creator left, lowest lexicographical ID wins.
    const sortedForHost = [...candidates].sort((a, b) => {
      if (a.isCreator !== b.isCreator) return a.isCreator ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    const hostId = sortedForHost[0]?.id ?? this.selfId;

    // Display order: host first, then join order
    candidates.sort((a, b) => {
      if (a.id === hostId) return -1;
      if (b.id === hostId) return 1;
      return a.joinedAt - b.joinedAt || a.id.localeCompare(b.id);
    });

    const players = candidates.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      joinedAt: p.joinedAt,
      isHost: p.id === hostId,
    }));

    return {
      status: 'connected',
      connected: true,
      roomCode: this.roomCode,
      selfId: this.selfId,
      hostId,
      isHost: hostId === this.selfId,
      isCreator: this.isCreator,
      players,
      relaysConnected: relays.open,
      relaysTotal: relays.total,
      searchElapsedSec: 0,
      searchTimedOut: false,
      peerFailures: this.peerFailures,
      clockSkewCorrectedMs,
      error: this.lastError,
      matchState: this.currentMatch,
    };
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange(this.getSnapshot());
  }
}
