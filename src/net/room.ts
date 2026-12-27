import {
  createUserIdentity,
  getRelaySockets,
  joinRoom,
  setRelayConnectivity,
  type MessageAction,
  type Room,
  type SharedState,
  type Unsubscribe,
  type UserIdentity,
  type UserState,
} from 'trystero';
import {
  ARENA_RINGS,
  computeSkycrashScaling,
  computeSkykingScaling,
  COUNTDOWN_SECONDS,
  MAX_PLAYERS,
  SKYBALL_MATCH_DURATION_MS,
  SKYKING_MATCH_DURATION_MS,
  SKYKING_ZONE_DURATION_MS,
  SKYKING_ZONE_RADIUS,
  TRYSTERO_APP_ID,
} from '../game/constants';
import { DEFAULT_LOBBY_MAP_ID, pickRandomMapId } from '../game/maps';
import { pickNextZoneCenter } from '../game/skyking';
import type { ConnectionQuality, GameMode, MapId, SkyballDurationMin, TeamId } from '../types/game';
import {
  packPose,
  unpackPose,
  type CompactBallTuple,
  type CompactPoseTuple,
  type GameNetEvent,
  type PosePacket,
  type RoomConnectionStatus,
  type RoomStatusSnapshot,
  type SharedMatchState,
  type UserProfilePayload,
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

export function computeConnectionQuality(
  pingMs: number | null,
  connected: boolean,
  reconnecting: boolean,
  relaysOpen: number
): ConnectionQuality {
  if (!connected) return 'offline';
  if (reconnecting || relaysOpen === 0) return 'poor';
  if (pingMs === null) return 'excellent';
  if (pingMs <= 75) return 'excellent';
  if (pingMs <= 145) return 'good';
  if (pingMs <= 240) return 'fair';
  return 'poor';
}

/**
 * Deterministic auto-balancer for up to 5v5 teams that respects players' Swap Team choices
 * while preventing lopsided teams when new players join.
 */
function assignBalancedTeams(
  candidates: Array<{ id: string; preferredTeam?: TeamId | null }>
): Record<string, TeamId> {
  const result: Record<string, TeamId> = {};
  let cyanCount = 0;
  let orangeCount = 0;
  const maxPerTeam = Math.max(1, Math.ceil(candidates.length / 2));

  // First honor explicit team choices while room exists on that team
  const unassigned: Array<{ id: string; preferredTeam?: TeamId | null }> = [];
  for (const c of candidates) {
    if (c.preferredTeam === 'cyan' && cyanCount < maxPerTeam) {
      result[c.id] = 'cyan';
      cyanCount++;
    } else if (c.preferredTeam === 'orange' && orangeCount < maxPerTeam) {
      result[c.id] = 'orange';
      orangeCount++;
    } else {
      unassigned.push(c);
    }
  }

  // Auto-balance everyone else evenly
  for (const c of unassigned) {
    if (cyanCount <= orangeCount) {
      result[c.id] = 'cyan';
      cyanCount++;
    } else {
      result[c.id] = 'orange';
      orangeCount++;
    }
  }

  return result;
}

export interface RoomClientCallbacks {
  onStatusChange: (status: RoomStatusSnapshot) => void;
  onRemotePose: (userId: string, pose: PosePacket) => void;
  onBallSync: (tuple: CompactBallTuple) => void;
  onNetEvent: (event: GameNetEvent, fromUserId: string) => void;
  onClockOffsetChange?: (offsetMs: number) => void;
}

export class RoomClient {
  private callbacks: RoomClientCallbacks;
  private room: Room | null = null;
  private profileState: UserState<UserProfilePayload | null> | null = null;
  private matchState: SharedState<SharedMatchState | null> | null = null;
  private poseAction: MessageAction<CompactPoseTuple | PosePacket> | null = null;
  private ballAction: MessageAction<CompactBallTuple> | null = null;
  private eventAction: MessageAction<GameNetEvent> | null = null;
  private unsubs: Unsubscribe[] = [];

  private status: RoomConnectionStatus = 'idle';
  private reconnecting = false;
  private roomCode: string | null = null;
  private selfId: string | null = null;
  private isCreator = false;
  private localJoinedAt = Date.now();
  private localProfile: UserProfilePayload = {
    nickname: 'Pilot',
    color: '#00f5ff',
    joinedAt: Date.now(),
    isCreator: false,
    preferredTeam: null,
    modeVote: null,
  };
  private selectedMode: GameMode = 'skycrash';
  private skyballDurationMin: SkyballDurationMin = 5;
  private currentMatch: SharedMatchState | null = null;
  private lastMapId: MapId | null = null;
  private lastError: string | null = null;

  // Stable per-tab identity (distinct across tabs, preserved across reconnects)
  private sessionIdentity: UserIdentity | null = null;
  // Live WebRTC packet/profile activity fallback so active senders are never dropped from roster
  private recentPeerActivityAt = new Map<string, number>();
  private roomJoinedAtPerf = 0;

  // Connection health, searching & auto-reconnect state
  private joinSeq = 0;
  private searchStartedAt = 0;
  private searchTimedOut = false;
  private hasAutoRetried = false;
  private peerFailures = 0;
  private zeroRelayTicks = 0;
  private statusPollTimer: number | null = null;

  // Seamless host migration state
  private lastKnownHostId: string | null = null;
  private hostMigratedNotice: string | null = null;
  private hostNoticeTimer: number | null = null;

  // Live ping & host gameplay clock synchronization
  private clockSyncTimer: number | null = null;
  private clockWarmupTimers: number[] = [];
  private clockPingSeq = 0;
  private clockSamples: Array<{ rtt: number; offset: number }> = [];
  private lastSyncedHostId: string | null = null;
  private localPingMs: number | null = null;
  private peerRttByUserId = new Map<string, { rtt: number; at: number }>();

  // Browser online/offline recovery listeners
  private onlineListenerBound = false;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
    this.bindNetworkListeners();
  }

  private bindNetworkListeners(): void {
    if (this.onlineListenerBound || typeof window === 'undefined') return;
    this.onlineListenerBound = true;
    window.addEventListener('offline', this.handleWindowOffline);
    window.addEventListener('online', this.handleWindowOnline);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleWindowOffline = (): void => {
    if (!this.roomCode || this.status === 'idle') return;
    this.reconnecting = true;
    this.emitStatus();
  };

  private handleWindowOnline = (): void => {
    if (!this.roomCode || this.status === 'idle') return;
    try {
      setRelayConnectivity('online');
    } catch {
      // Ignore if unavailable
    }
    const remoteCount = this.room ? Object.keys(this.room.getUsers()).length : 0;
    const inActiveMatch = Boolean(this.currentMatch && this.currentMatch.phase !== 'lobby');
    // Never tear down a live WebRTC match or connected peer mesh on a transient online event!
    if (remoteCount > 0 || inActiveMatch) {
      this.reconnecting = false;
      this.emitStatus();
      return;
    }
    this.reconnecting = true;
    this.emitStatus();
    void this.openRoomAttempt(
      this.roomCode,
      this.localProfile.nickname,
      this.localProfile.color,
      this.isCreator,
      true
    );
  };

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible' && this.roomCode && this.status === 'connected') {
      try {
        setRelayConnectivity('online');
      } catch {
        // Ignore
      }
      const { open } = this.getRelayCounts();
      if (open === 0) {
        this.reconnecting = true;
        this.emitStatus();
      }
    }
  };

  public async join(
    rawCode: string,
    nickname: string,
    color: string,
    isCreator = false,
    initialMode?: GameMode
  ): Promise<void> {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      this.lastError = 'Enter a valid 4-character room code.';
      this.emitStatus();
      return;
    }

    if (initialMode) {
      this.selectedMode = initialMode;
    }

    this.searchStartedAt = performance.now();
    this.searchTimedOut = false;
    this.hasAutoRetried = false;
    this.peerFailures = 0;
    this.reconnecting = false;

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
    this.reconnecting = true;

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
    const preservedTeam = this.localProfile.preferredTeam ?? null;
    const preservedVote = this.localProfile.modeVote ?? null;

    await this.teardownRoomOnly(isAutoRetry);
    if (seq !== this.joinSeq) return;

    this.roomCode = code;
    this.isCreator = isCreator;
    if (!isAutoRetry) {
      this.lastError = null;
      this.status = 'connecting';
    } else if (this.status !== 'connected') {
      this.status = 'searching';
    }
    this.localJoinedAt = Date.now();
    this.localProfile = {
      nickname: nickname.trim() || 'Pilot',
      color,
      joinedAt: this.localJoinedAt,
      isCreator,
      preferredTeam: preservedTeam,
      modeVote: preservedVote,
    };

    setRoomCodeInUrl(code);
    this.emitStatus();

    // 1. Calibrate wall clock so Nostr event timestamps stay within relays' 60s window
    await syncClock(2500);
    if (seq !== this.joinSeq) return;

    // 2. Build fast Google + Cloudflare STUN + port 80/443 TURN ICE configuration
    const ice = await buildIceConfig();
    if (seq !== this.joinSeq) return;

    try {
      setRelayConnectivity('online');
    } catch {
      // Ignore if unavailable
    }

    // 2.5. Create a stable per-tab identity once so reconnects keep the same userId while multiple tabs stay distinct
    if (!this.sessionIdentity) {
      try {
        this.sessionIdentity = await createUserIdentity();
      } catch {
        this.sessionIdentity = null;
      }
      if (seq !== this.joinSeq) return;
    }

    const room = joinRoom(
      {
        appId: TRYSTERO_APP_ID,
        maxUsers: MAX_PLAYERS,
        identity: this.sessionIdentity ?? 'none',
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
    const matchState = room.makeState<SharedMatchState>('match', null, { maxBytes: 65536 });
    const poseAction = room.makeAction<CompactPoseTuple | PosePacket>('pose');
    const ballAction = room.makeAction<CompactBallTuple>('ball');
    const eventAction = room.makeAction<GameNetEvent>('event');

    this.profileState = profileState;
    this.matchState = matchState;
    this.poseAction = poseAction;
    this.ballAction = ballAction;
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
      room.onUserJoin(
        (ctx) => {
          if (this.room !== room) return;
          if (ctx.userId && ctx.userId !== this.selfId) {
            this.recentPeerActivityAt.set(ctx.userId, performance.now());
          }
          this.markPeerActivity();
          this.checkHostMigration();
          if (ctx.userId) {
            this.maybeAdmitPeerDuringCountdown(ctx.userId);
          }
          this.emitStatus();
          this.ensureClockSyncSchedule();
        },
        { replay: true }
      )
    );

    this.unsubs.push(
      room.onUserLeave((ctx) => {
        if (this.room !== room) return;
        this.recentPeerActivityAt.delete(ctx.userId);
        this.peerRttByUserId.delete(ctx.userId);
        this.checkHostMigration();
        this.emitStatus();
        this.ensureClockSyncSchedule();
      })
    );

    this.unsubs.push(
      profileState.onChange(
        (_val, ctx) => {
          if (this.room !== room) return;
          if (!ctx.self && ctx.userId) {
            this.recentPeerActivityAt.set(ctx.userId, performance.now());
            this.markPeerActivity();
            this.maybeAdmitPeerDuringCountdown(ctx.userId);
          }
          this.checkHostMigration();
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
            this.selectedMode = value.gameMode ?? 'skycrash';
            if (value.skyballDurationMin === 5 || value.skyballDurationMin === 7) {
              this.skyballDurationMin = value.skyballDurationMin;
            }
            this.markPeerActivity();
          }
          this.emitStatus();
        },
        { replay: true }
      )
    );

    this.unsubs.push(
      poseAction.onMessage((rawPose, ctx) => {
        if (this.room !== room) return;
        if (ctx.userId && ctx.userId !== this.selfId) {
          const wasTracked = this.recentPeerActivityAt.has(ctx.userId);
          this.recentPeerActivityAt.set(ctx.userId, performance.now());
          if (!wasTracked) {
            this.markPeerActivity();
            this.emitStatus();
          }
        }
        this.callbacks.onRemotePose(ctx.userId, unpackPose(rawPose));
      })
    );

    this.unsubs.push(
      ballAction.onMessage((tuple) => {
        if (this.room !== room) return;
        this.callbacks.onBallSync(tuple);
      })
    );

    this.unsubs.push(
      eventAction.onMessage((evt, ctx) => {
        if (this.room !== room) return;
        if (ctx.userId && ctx.userId !== this.selfId) {
          this.recentPeerActivityAt.set(ctx.userId, performance.now());
        }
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
      this.reconnecting = false;
      this.searchTimedOut = false;
      this.lastError = null;
      // Publish initial lobby state with selected game mode if creator opened a fresh room
      if (this.isCreator && !this.currentMatch) {
        this.publishLobbyModeState(this.selectedMode);
      }
    } else {
      this.status = 'searching';
    }

    this.startStatusPolling();
    this.roomJoinedAtPerf = performance.now();
    this.checkHostMigration();
    this.emitStatus();
    this.ensureClockSyncSchedule();
  }

  /**
   * If a peer finishes handshaking during the 3-second pre-match countdown (right after Host tapped Launch),
   * admit them cleanly onto the starting grid so nobody gets stranded as a spectator on round start.
   * Never admits players once phase === 'playing' (preserves strict no-respawn SKYCRASH rules).
   */
  private maybeAdmitPeerDuringCountdown(userId: string): void {
    if (!this.currentMatch || this.currentMatch.phase !== 'countdown') return;
    if (!this.matchState || !this.selfId) return;
    if (this.currentMatch.spawnOrder.includes(userId)) return;
    const snap = this.getSnapshot();
    if (!snap.isHost) return;
    if (this.currentMatch.spawnOrder.length >= MAX_PLAYERS) return;

    const nextSpawnOrder = [...this.currentMatch.spawnOrder, userId];
    const nextTeams = { ...this.currentMatch.teams };
    const joinedPlayer = snap.players.find((p) => p.id === userId);
    if (!nextTeams[userId]) {
      let cyan = 0;
      let orange = 0;
      for (const t of Object.values(nextTeams)) {
        if (t === 'cyan') cyan++;
        else orange++;
      }
      nextTeams[userId] = joinedPlayer?.team ?? (cyan <= orange ? 'cyan' : 'orange');
    }
    const nextSkykingScores = this.currentMatch.skykingScores
      ? { ...this.currentMatch.skykingScores, [userId]: 0 }
      : undefined;

    const nextMatch: SharedMatchState = {
      ...this.currentMatch,
      spawnOrder: nextSpawnOrder,
      teams: nextTeams,
      skykingScores: nextSkykingScores,
    };
    this.currentMatch = nextMatch;
    void this.matchState.set(nextMatch).catch(() => {});
  }

  private markPeerActivity(): void {
    if (this.status === 'searching' || this.status === 'connecting' || this.reconnecting) {
      this.status = 'connected';
      this.reconnecting = false;
      this.searchTimedOut = false;
      this.lastError = null;
      if (this.roomJoinedAtPerf === 0) {
        this.roomJoinedAtPerf = performance.now();
      }
    }
  }

  /**
   * Seamless Host Migration: if the previous host leaves mid-lobby or mid-match,
   * the newly elected deterministic host immediately adopts authoritative match state
   * without kicking anyone or resetting the round.
   */
  private checkHostMigration(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.hostId || !this.selfId) return;

    if (this.lastKnownHostId && this.lastKnownHostId !== snap.hostId) {
      const newHostPlayer = snap.players.find((p) => p.id === snap.hostId);
      const notice =
        snap.hostId === this.selfId
          ? 'Host left — you are now Host!'
          : `Host migrated to ${newHostPlayer?.nickname ?? 'new pilot'}`;
      this.setHostMigrationNotice(notice);
    }
    this.lastKnownHostId = snap.hostId;

    // Wait 3s after initial join before a non-creator can claim hostId (prevents premature takeover
    // when Joiner 2 finishes handshaking with Joiner 1 a fraction of a second before Host!).
    const canAdoptHost =
      this.isCreator ||
      (this.roomJoinedAtPerf > 0 && performance.now() - this.roomJoinedAtPerf >= 3000);

    // If we just became host while a match state exists with an older hostId, adopt it immediately!
    if (
      canAdoptHost &&
      snap.isHost &&
      this.matchState &&
      this.currentMatch &&
      this.currentMatch.hostId !== this.selfId
    ) {
      const migrated: SharedMatchState = {
        ...this.currentMatch,
        hostId: this.selfId,
      };
      this.currentMatch = migrated;
      void this.matchState.set(migrated).catch(() => {});
    }
  }

  private setHostMigrationNotice(text: string): void {
    this.hostMigratedNotice = text;
    if (this.hostNoticeTimer !== null) {
      window.clearTimeout(this.hostNoticeTimer);
    }
    this.hostNoticeTimer = window.setTimeout(() => {
      this.hostMigratedNotice = null;
      this.hostNoticeTimer = null;
      this.emitStatus();
    }, 4500);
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
    this.zeroRelayTicks = 0;
    this.statusPollTimer = window.setInterval(() => {
      if (!this.room || !this.roomCode) return;

      const remoteCount = Object.keys(this.room.getUsers()).length;
      const { open } = this.getRelayCounts();
      const inActiveMatch = Boolean(this.currentMatch && this.currentMatch.phase !== 'lobby');

      if (this.status === 'searching' && remoteCount > 0) {
        this.markPeerActivity();
      }

      // Detect dropped relays while connected & auto-heal NON-DESTRUCTIVELY when peers/match are active!
      if (this.status === 'connected') {
        if (open === 0 && navigator.onLine !== false) {
          this.zeroRelayTicks++;
          if (this.zeroRelayTicks >= 3) {
            if (remoteCount === 0) {
              this.reconnecting = true;
            }
            try {
              setRelayConnectivity('online');
            } catch {
              // Ignore
            }
          }
          // Only rebuild the room if we are alone in the lobby with 0 relays for 12+ seconds
          // (never tear down an active WebRTC peer mesh or live match!).
          if (this.zeroRelayTicks >= 12 && remoteCount === 0 && !inActiveMatch) {
            this.zeroRelayTicks = 0;
            void this.openRoomAttempt(
              this.roomCode,
              this.localProfile.nickname,
              this.localProfile.color,
              this.isCreator,
              true
            );
            return;
          }
        } else if (open > 0) {
          this.zeroRelayTicks = 0;
          if (this.reconnecting) {
            this.reconnecting = false;
          }
        }
      }

      if (this.status === 'searching') {
        const elapsed = this.getSearchElapsedSec();

        if (elapsed >= AUTO_RETRY_SEC && !this.hasAutoRetried) {
          this.hasAutoRetried = true;
          this.reconnecting = true;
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
      this.localPingMs = null;
      this.callbacks.onClockOffsetChange?.(0);
      return;
    }

    if (this.lastSyncedHostId !== snap.hostId) {
      this.stopClockSync();
      this.lastSyncedHostId = snap.hostId;
      this.clockSamples = [];
      // Quick warmup pings, then live 3-second heartbeat for Ping HUD + tight clock sync
      this.clockWarmupTimers.push(window.setTimeout(() => this.sendClockPing(), 220));
      this.clockWarmupTimers.push(window.setTimeout(() => this.sendClockPing(), 1100));
      this.clockSyncTimer = window.setInterval(() => this.sendClockPing(), 3000);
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
      reportedRttMs: this.localPingMs ?? undefined,
    });
  }

  private handleClockPing(
    evt: Extract<GameNetEvent, { kind: 'clock_ping' }>,
    fromUserId: string
  ): void {
    if (!this.selfId) return;
    if (evt.targetId !== this.selfId) return;
    if (typeof evt.reportedRttMs === 'number' && Number.isFinite(evt.reportedRttMs)) {
      this.peerRttByUserId.set(fromUserId, { rtt: evt.reportedRttMs, at: performance.now() });
    }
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

    this.localPingMs = Math.max(1, Math.round(rtt));
    const offset = Math.round(evt.hostNowMs - (evt.clientSentMs + rtt / 2));
    this.clockSamples.push({ rtt, offset });
    if (this.clockSamples.length > 6) {
      this.clockSamples.shift();
    }

    let best = this.clockSamples[0];
    for (const s of this.clockSamples) {
      if (s.rtt < best.rtt) best = s;
    }
    this.callbacks.onClockOffsetChange?.(best.offset);
    this.emitStatus();
  }

  private getEffectivePingMs(isHost: boolean): number | null {
    if (!isHost) return this.localPingMs;
    const now = performance.now();
    const values: number[] = [];
    for (const [uid, entry] of this.peerRttByUserId.entries()) {
      if (now - entry.at > 12000) {
        this.peerRttByUserId.delete(uid);
      } else {
        values.push(entry.rtt);
      }
    }
    if (values.length === 0) return null;
    const sum = values.reduce((acc, v) => acc + v, 0);
    return Math.round(sum / values.length);
  }

  public updateLocalProfile(nickname: string, color: string): void {
    this.localProfile = {
      ...this.localProfile,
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

  public swapLocalTeam(): void {
    const snap = this.getSnapshot();
    const selfPlayer = snap.players.find((p) => p.id === this.selfId);
    const currentTeam: TeamId = selfPlayer?.team ?? this.localProfile.preferredTeam ?? 'cyan';
    const nextTeam: TeamId = currentTeam === 'cyan' ? 'orange' : 'cyan';
    this.localProfile = {
      ...this.localProfile,
      preferredTeam: nextTeam,
    };
    if (this.profileState) {
      void this.profileState.set({ ...this.localProfile });
    }
    this.emitStatus();
  }

  public voteNextMode(mode: GameMode): void {
    const roundId = this.currentMatch?.roundId ?? 0;
    this.localProfile = {
      ...this.localProfile,
      modeVote: { roundId, mode },
    };
    if (this.profileState) {
      void this.profileState.set({ ...this.localProfile });
    }
    this.emitStatus();
  }

  public setGameMode(mode: GameMode): void {
    this.selectedMode = mode;
    const snap = this.getSnapshot();
    if (snap.connected && snap.isHost && this.matchState && this.selfId) {
      if (!this.currentMatch || this.currentMatch.phase === 'lobby') {
        this.publishLobbyModeState(mode);
      }
    }
    this.emitStatus();
  }

  public setSkyballDuration(minutes: SkyballDurationMin): void {
    this.skyballDurationMin = minutes;
    const snap = this.getSnapshot();
    if (snap.connected && snap.isHost && this.matchState && this.selfId) {
      if (!this.currentMatch || this.currentMatch.phase === 'lobby') {
        this.publishLobbyModeState(this.selectedMode);
      }
    }
    this.emitStatus();
  }

  private publishLobbyModeState(mode: GameMode): void {
    if (!this.matchState || !this.selfId) return;
    const prevRound = this.currentMatch?.roundId ?? 0;
    const prevWins = this.currentMatch?.totalWins ?? {};
    const nextMatch: SharedMatchState = {
      gameMode: mode,
      phase: 'lobby',
      roundId: prevRound,
      mapId: this.currentMatch?.mapId ?? DEFAULT_LOBBY_MAP_ID,
      hostId: this.selfId,
      countdownStartEpoch: 0,
      matchStartEpoch: 0,
      spawnOrder: [],
      teams: {},
      tileDrops: {},
      powerUps: [],
      arenaEvent: null,
      eliminatedIds: [],
      killCounts: {},
      saveCounts: {},
      totalWins: { ...prevWins },
      winnerId: null,
      winningTeam: null,
      scoreboard: [],
      mvpHighlights: [],
      shrinkRingIndex: ARENA_RINGS,
      skyballDurationMin: this.skyballDurationMin,
      boostPadRespawns: {},
    };
    this.currentMatch = nextMatch;
    void this.matchState.set(nextMatch).catch(() => {});
  }

  public startMatch(modeOverride?: GameMode): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.isHost || !this.matchState || !this.selfId) return;

    // Pick mode: explicit override > unique winning between-round vote > currently selected mode
    let gameMode = modeOverride ?? snap.selectedMode;
    if (!modeOverride && this.currentMatch?.phase === 'gameover') {
      const voteEntries: Array<[GameMode, number]> = [
        ['skycrash', snap.modeVotes.skycrash],
        ['skyball', snap.modeVotes.skyball],
        ['skyking', snap.modeVotes.skyking],
      ];
      voteEntries.sort((a, b) => b[1] - a[1]);
      if (voteEntries[0][1] > 0 && voteEntries[0][1] > voteEntries[1][1]) {
        gameMode = voteEntries[0][0];
      }
    }
    this.selectedMode = gameMode;

    const prevRound = this.currentMatch?.roundId ?? 0;
    const prevWins = this.currentMatch?.totalWins ?? {};
    const now = Date.now();
    const mapId = pickRandomMapId(this.lastMapId);
    this.lastMapId = mapId;

    const teams: Record<string, TeamId> = {};
    for (const p of snap.players) {
      teams[p.id] = p.team;
    }

    const matchStartEpoch = now + COUNTDOWN_SECONDS * 1000;
    const durationMs =
      this.skyballDurationMin === 7 ? 7 * 60_000 : SKYBALL_MATCH_DURATION_MS;
    const skycrashScaling = computeSkycrashScaling(snap.players.length);
    const skykingScaling = computeSkykingScaling(snap.players.length);

    let skykingZone = null;
    const skykingScores: Record<string, number> = {};
    if (gameMode === 'skyking') {
      const first = pickNextZoneCenter(skykingScaling.arenaRings);
      const next = pickNextZoneCenter(skykingScaling.arenaRings, first.x, first.z);
      skykingZone = {
        x: first.x,
        z: first.z,
        radius: SKYKING_ZONE_RADIUS,
        startedAtEpoch: matchStartEpoch,
        rotatesAtEpoch: matchStartEpoch + SKYKING_ZONE_DURATION_MS,
        nextX: next.x,
        nextZ: next.z,
        holderId: null,
        contested: false,
      };
      for (const p of snap.players) {
        skykingScores[p.id] = 0;
      }
    }

    const nextMatch: SharedMatchState = {
      gameMode,
      phase: 'countdown',
      roundId: prevRound + 1,
      mapId,
      hostId: this.selfId,
      countdownStartEpoch: now,
      matchStartEpoch,
      spawnOrder: snap.players.map((p) => p.id),
      teams,
      tileDrops: {},
      powerUps: [],
      arenaEvent: null,
      skycrashScaling,
      eliminatedIds: [],
      killCounts: {},
      saveCounts: {},
      totalWins: { ...prevWins },
      winnerId: null,
      winningTeam: null,
      scoreboard: [],
      mvpHighlights: [],
      shrinkRingIndex: gameMode === 'skyking' ? skykingScaling.arenaRings : skycrashScaling.arenaRings,
      skyballDurationMin: this.skyballDurationMin,
      skyballScore: { cyan: 0, orange: 0 },
      skyballClockMsRemaining: durationMs,
      skyballClockAnchorEpoch: 0,
      skyballOvertime: false,
      skyballKickoffSeq: 0,
      skyballKickoffEndEpoch: 0,
      skyballGoalBanner: null,
      boostPadRespawns: {},
      skykingZone,
      skykingScores,
      skykingLeaderId: null,
      skykingClockMsRemaining: SKYKING_MATCH_DURATION_MS,
      skykingClockAnchorEpoch: 0,
      skykingRespawnAt: {},
    };

    this.currentMatch = nextMatch;
    void this.matchState.set(nextMatch).catch(() => {});
    this.emitStatus();
  }

  public returnRoomToLobby(): void {
    const snap = this.getSnapshot();
    if (!snap.connected || !snap.isHost || !this.matchState || !this.selfId) return;
    this.publishLobbyModeState(this.selectedMode);
    this.emitStatus();
  }

  public publishMatchState(next: SharedMatchState): void {
    if (!this.matchState) return;
    this.currentMatch = next;
    void this.matchState.set(next).catch(() => {});
    this.emitStatus();
  }

  public sendPose(pose: PosePacket): void {
    if (!this.poseAction || !this.room) return;
    void this.poseAction.send(packPose(pose)).catch(() => {
      // Transient WebRTC send errors on peer disconnect can be safely ignored
    });
  }

  public sendBallSync(tuple: CompactBallTuple): void {
    if (!this.ballAction || !this.room) return;
    void this.ballAction.send(tuple).catch(() => {});
  }

  public sendEvent(evt: GameNetEvent): void {
    if (!this.eventAction || !this.room) return;
    if (
      evt.kind === 'impulse' ||
      evt.kind === 'ball_kick' ||
      evt.kind === 'boost_pad_claim' ||
      evt.kind === 'clock_ping' ||
      evt.kind === 'clock_pong'
    ) {
      const users = this.room.getUsers();
      if (!users[evt.targetId] && !this.recentPeerActivityAt.has(evt.targetId)) return;
      void this.eventAction.send(evt, { target: evt.targetId }).catch(() => {});
    } else if (evt.kind === 'pickup_granted') {
      const users = this.room.getUsers();
      if (!users[evt.playerId] && !this.recentPeerActivityAt.has(evt.playerId)) return;
      void this.eventAction.send(evt, { target: evt.playerId }).catch(() => {});
    } else {
      void this.eventAction.send(evt).catch(() => {});
    }
  }

  private async teardownRoomOnly(preserveMatch = false): Promise<void> {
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
    this.ballAction = null;
    this.eventAction = null;
    this.selfId = null;
    if (!preserveMatch) {
      this.currentMatch = null;
      this.lastKnownHostId = null;
    }
    this.lastSyncedHostId = null;
    this.clockSamples = [];
    this.peerRttByUserId.clear();
    this.recentPeerActivityAt.clear();
    this.roomJoinedAtPerf = 0;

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
    await this.teardownRoomOnly(false);

    this.status = 'idle';
    this.reconnecting = false;
    this.roomCode = null;
    this.isCreator = false;
    this.lastError = null;
    this.searchStartedAt = 0;
    this.searchTimedOut = false;
    this.hasAutoRetried = false;
    this.peerFailures = 0;
    this.localPingMs = null;
    this.hostMigratedNotice = null;
    this.callbacks.onClockOffsetChange?.(0);

    if (clearUrl) {
      setRoomCodeInUrl(null);
    }

    this.emitStatus();
  }

  public dispose(): void {
    if (this.onlineListenerBound && typeof window !== 'undefined') {
      window.removeEventListener('offline', this.handleWindowOffline);
      window.removeEventListener('online', this.handleWindowOnline);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.onlineListenerBound = false;
    }
    if (this.hostNoticeTimer !== null) {
      window.clearTimeout(this.hostNoticeTimer);
      this.hostNoticeTimer = null;
    }
    void this.leave(false);
  }

  public getSnapshot(): RoomStatusSnapshot {
    const relays = this.getRelayCounts();
    const clockSkewCorrectedMs = wasClockPatched() ? getDetectedClockSkewMs() : 0;

    if (this.status === 'idle' || !this.roomCode) {
      return {
        status: 'idle',
        connected: false,
        reconnecting: false,
        roomCode: null,
        selfId: null,
        hostId: null,
        isHost: false,
        isCreator: false,
        selectedMode: this.selectedMode,
        skyballDurationMin: this.skyballDurationMin,
        players: [],
        modeVotes: { skycrash: 0, skyball: 0, skyking: 0 },
        localVote: null,
        relaysConnected: relays.open,
        relaysTotal: relays.total,
        pingMs: null,
        connectionQuality: 'offline',
        hostMigratedNotice: null,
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
        reconnecting: this.reconnecting,
        roomCode: this.roomCode,
        selfId: this.selfId,
        hostId: null,
        isHost: false,
        isCreator: this.isCreator,
        selectedMode: this.selectedMode,
        skyballDurationMin: this.skyballDurationMin,
        players: [],
        modeVotes: { skycrash: 0, skyball: 0, skyking: 0 },
        localVote: null,
        relaysConnected: relays.open,
        relaysTotal: relays.total,
        pingMs: null,
        connectionQuality: 'offline',
        hostMigratedNotice: this.hostMigratedNotice,
        searchElapsedSec: this.getSearchElapsedSec(),
        searchTimedOut: this.searchTimedOut,
        peerFailures: this.peerFailures,
        clockSkewCorrectedMs,
        error: this.lastError,
        matchState: null,
      };
    }

    // Cross-check getUsers(), getPeers(), AND live recent packet senders so active WebRTC peers
    // can never be missing from Host or Joiner rosters during handshake/snapshot races.
    const activeUserIds = new Set<string>([this.selfId, ...Object.keys(this.room.getUsers())]);
    for (const peerInfo of Object.values(this.room.getPeers())) {
      if (peerInfo.userId) {
        activeUserIds.add(peerInfo.userId);
      }
    }
    const nowPerf = performance.now();
    for (const [uid, lastAt] of this.recentPeerActivityAt.entries()) {
      if (nowPerf - lastAt <= 4500) {
        activeUserIds.add(uid);
      } else {
        this.recentPeerActivityAt.delete(uid);
      }
    }
    const allProfiles = this.profileState ? this.profileState.getAll() : {};

    const candidates: Array<{
      id: string;
      nickname: string;
      color: string;
      joinedAt: number;
      isCreator: boolean;
      preferredTeam?: TeamId | null;
      modeVote?: { roundId: number; mode: GameMode } | null;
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
              preferredTeam: null,
              modeVote: null,
            };
      candidates.push({
        id: uid,
        nickname: prof.nickname,
        color: prof.color,
        joinedAt: prof.joinedAt,
        isCreator: Boolean(prof.isCreator),
        preferredTeam: prof.preferredTeam ?? null,
        modeVote: prof.modeVote ?? null,
      });
    }

    // Deterministic host election:
    // 1. An active room creator ALWAYS holds Host (cannot be dethroned by a late-mesh race).
    // 2. Otherwise keep the incumbent matchState.hostId while still active.
    // 3. Otherwise lowest lexicographical active ID wins (instant seamless migration).
    const activeCreator = candidates
      .filter((c) => c.isCreator)
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    const incumbentHostId = this.currentMatch?.hostId;
    let hostId: string;
    if (activeCreator) {
      hostId = activeCreator.id;
    } else if (incumbentHostId && activeUserIds.has(incumbentHostId)) {
      hostId = incumbentHostId;
    } else {
      const sortedForHost = [...candidates].sort((a, b) => a.id.localeCompare(b.id));
      hostId = sortedForHost[0]?.id ?? this.selfId;
    }

    // Display order: host first, then join order
    candidates.sort((a, b) => {
      if (a.id === hostId) return -1;
      if (b.id === hostId) return 1;
      return a.joinedAt - b.joinedAt || a.id.localeCompare(b.id);
    });

    const balancedTeams = assignBalancedTeams(candidates);
    const activeRoundId = this.currentMatch?.roundId ?? 0;
    const modeVotes = { skycrash: 0, skyball: 0, skyking: 0 };
    let localVote: GameMode | null = null;

    for (const c of candidates) {
      if (c.modeVote && c.modeVote.roundId === activeRoundId) {
        if (c.modeVote.mode === 'skyball') modeVotes.skyball++;
        else if (c.modeVote.mode === 'skyking') modeVotes.skyking++;
        else modeVotes.skycrash++;
        if (c.id === this.selfId) {
          localVote = c.modeVote.mode;
        }
      }
    }

    const players = candidates.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      joinedAt: p.joinedAt,
      isHost: p.id === hostId,
      team:
        this.currentMatch &&
        this.currentMatch.phase !== 'lobby' &&
        this.currentMatch.teams?.[p.id]
          ? this.currentMatch.teams[p.id]
          : balancedTeams[p.id],
    }));

    const isHost = hostId === this.selfId;
    const pingMs = this.getEffectivePingMs(isHost);
    const connectionQuality = computeConnectionQuality(pingMs, true, this.reconnecting, relays.open);

    return {
      status: 'connected',
      connected: true,
      reconnecting: this.reconnecting,
      roomCode: this.roomCode,
      selfId: this.selfId,
      hostId,
      isHost,
      isCreator: this.isCreator,
      selectedMode: this.currentMatch?.gameMode ?? this.selectedMode,
      skyballDurationMin: this.currentMatch?.skyballDurationMin ?? this.skyballDurationMin,
      players,
      modeVotes,
      localVote,
      relaysConnected: relays.open,
      relaysTotal: relays.total,
      pingMs,
      connectionQuality,
      hostMigratedNotice: this.hostMigratedNotice,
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
