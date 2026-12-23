import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NEON_COLORS } from './game/constants';
import { SkycrashEngine } from './game/engine';
import { generateRoomCode, getRoomCodeFromUrl, RoomClient } from './net/room';
import type { HudSnapshot } from './types/game';
import type { RoomStatusSnapshot } from './types/net';
import { CountdownOverlay } from './ui/CountdownOverlay';
import { HudOverlay } from './ui/HudOverlay';
import { LobbyScreen } from './ui/LobbyScreen';
import { ScoreboardModal } from './ui/ScoreboardModal';
import { TouchControls } from './ui/TouchControls';

const NICKNAME_STORAGE_KEY = 'skycrash_nickname_v1';
const COLOR_STORAGE_KEY = 'skycrash_color_v1';

const INITIAL_HUD: HudSnapshot = {
  phase: 'lobby',
  countdownValue: 0,
  stamina: 100,
  damage: 0,
  boosting: false,
  heldPowerUp: null,
  superBoostRemaining: 0,
  shieldRemaining: 0,
  aliveCount: 0,
  totalCount: 0,
  localAlive: true,
  spectatingName: null,
  shrinkWarningText: null,
  currentRingRadius: 5,
  killFeed: [],
  elapsedSeconds: 0,
  winnerId: null,
  winnerName: null,
  winnerColor: null,
  scoreboard: [],
};

const INITIAL_ROOM_STATUS: RoomStatusSnapshot = {
  status: 'idle',
  connected: false,
  roomCode: null,
  selfId: null,
  hostId: null,
  isHost: false,
  isCreator: false,
  players: [],
  relaysConnected: 0,
  relaysTotal: 14,
  searchElapsedSec: 0,
  searchTimedOut: false,
  peerFailures: 0,
  clockSkewCorrectedMs: 0,
  error: null,
  matchState: null,
};

function loadInitialNickname(): string {
  const saved = localStorage.getItem(NICKNAME_STORAGE_KEY);
  if (saved && saved.trim()) return saved;
  return `Pilot-${Math.floor(10 + Math.random() * 89)}`;
}

function loadInitialColor(): string {
  const saved = localStorage.getItem(COLOR_STORAGE_KEY);
  if (saved) return saved;
  return NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)].hex;
}

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkycrashEngine | null>(null);
  const roomRef = useRef<RoomClient | null>(null);

  const [nickname, setNickname] = useState<string>(loadInitialNickname);
  const [color, setColor] = useState<string>(loadInitialColor);
  const [urlInviteCode] = useState<string | null>(() => getRoomCodeFromUrl());
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() => getRoomCodeFromUrl() ?? '');
  const [roomStatus, setRoomStatus] = useState<RoomStatusSnapshot>(INITIAL_ROOM_STATUS);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isSolo, setIsSolo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isTouch, setIsTouch] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        new URLSearchParams(window.location.search).get('touch') === '1')
  );

  // Detect touch devices + unlock audio on first gesture (required by iOS/Android)
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setIsTouch(true);
      else if (e.pointerType === 'mouse' && new URLSearchParams(window.location.search).get('touch') !== '1') {
        setIsTouch(false);
      }
      engineRef.current?.audio.unlock();
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // Initialize Three.js Engine + Trystero RoomClient once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const roomClient = new RoomClient({
      onStatusChange: (status) => {
        setRoomStatus(status);
        if (status.connected && status.selfId) {
          engineRef.current?.syncMultiplayerState(
            status.players,
            status.selfId,
            status.isHost,
            status.matchState
          );
        }
      },
      onRemotePose: (userId, pose) => {
        engineRef.current?.receiveRemotePose(userId, pose);
      },
      onNetEvent: (evt, fromUserId) => {
        engineRef.current?.receiveNetEvent(evt, fromUserId);
      },
      onClockOffsetChange: (offsetMs) => {
        engineRef.current?.setClockOffset(offsetMs);
      },
    });
    roomRef.current = roomClient;

    const engine = new SkycrashEngine(container, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onSendPose: (pose) => roomClient.sendPose(pose),
      onSendEvent: (evt) => roomClient.sendEvent(evt),
      onHostUpdateMatch: (next) => roomClient.publishMatchState(next),
      onMuteChanged: (isMuted) => setMuted(isMuted),
    });
    engineRef.current = engine;
    setMuted(engine.audio.isMuted());

    return () => {
      void roomClient.leave(false);
      engine.dispose();
      engineRef.current = null;
      roomRef.current = null;
    };
  }, []);

  // Sync local nickname & color into localStorage, 3D lobby preview, and P2P profile
  useEffect(() => {
    localStorage.setItem(NICKNAME_STORAGE_KEY, nickname);
    localStorage.setItem(COLOR_STORAGE_KEY, color);
    engineRef.current?.setLobbyPreview(nickname, color);
    if (roomStatus.status !== 'idle') {
      roomRef.current?.updateLocalProfile(nickname, color);
    }
  }, [nickname, color, roomStatus.status]);

  const handleCreateRoom = useCallback(() => {
    engineRef.current?.audio.unlock();
    setIsSolo(false);
    const code = generateRoomCode();
    setJoinCodeInput(code);
    void roomRef.current?.join(code, nickname, color, true);
  }, [nickname, color]);

  const handleJoinRoom = useCallback(
    (code: string) => {
      engineRef.current?.audio.unlock();
      setIsSolo(false);
      void roomRef.current?.join(code, nickname, color, false);
    },
    [nickname, color]
  );

  const handleRetryJoin = useCallback(() => {
    engineRef.current?.audio.unlock();
    void roomRef.current?.retry();
  }, []);

  const handleLeaveRoom = useCallback(() => {
    setIsSolo(false);
    void roomRef.current?.leave(true);
    engineRef.current?.returnToLobby();
  }, []);

  const handleStartMultiplayerMatch = useCallback(() => {
    engineRef.current?.audio.unlock();
    setIsSolo(false);
    roomRef.current?.startMatch();
  }, []);

  const handleStartSoloMode = useCallback(() => {
    if (roomStatus.status !== 'idle') {
      void roomRef.current?.leave(true);
    }
    setIsSolo(true);
    engineRef.current?.startSoloMatch(nickname, color, 5);
  }, [nickname, color, roomStatus.status]);

  const handlePlayAgain = useCallback(() => {
    if (isSolo) {
      engineRef.current?.startSoloMatch(nickname, color, 5);
    } else if (roomStatus.isHost) {
      roomRef.current?.startMatch();
    }
  }, [isSolo, nickname, color, roomStatus.isHost]);

  const handleBackToLobby = useCallback(() => {
    if (isSolo) {
      setIsSolo(false);
      engineRef.current?.returnToLobby();
    } else if (roomStatus.isHost) {
      roomRef.current?.returnRoomToLobby();
      engineRef.current?.returnToLobby();
    } else {
      void roomRef.current?.leave(true);
      engineRef.current?.returnToLobby();
    }
  }, [isSolo, roomStatus.isHost]);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    const nextMuted = engine.audio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleCycleSpectator = useCallback(() => {
    engineRef.current?.cycleSpectatorTarget();
  }, []);

  const handleTouchStick = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchStick(x, y);
  }, []);

  const handleTouchBoost = useCallback((active: boolean) => {
    engineRef.current?.setTouchBoost(active);
  }, []);

  const handleTouchPowerUp = useCallback(() => {
    engineRef.current?.triggerTouchPowerUp();
  }, []);

  const inLobby = hud.phase === 'lobby';
  const modeLabel = isSolo
    ? 'Solo Practice'
    : roomStatus.roomCode
      ? `Room ${roomStatus.roomCode}`
      : 'Arena';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#120d26]">
      {/* Fullscreen Three.js Canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Title / Lobby Overlay */}
      {inLobby && (
        <LobbyScreen
          nickname={nickname}
          color={color}
          joinCodeInput={joinCodeInput}
          invitedFromUrl={Boolean(urlInviteCode)}
          roomStatus={roomStatus}
          muted={muted}
          touch={isTouch}
          onNicknameChange={setNickname}
          onColorChange={setColor}
          onJoinCodeInputChange={setJoinCodeInput}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onRetryJoin={handleRetryJoin}
          onLeaveRoom={handleLeaveRoom}
          onStartMultiplayerMatch={handleStartMultiplayerMatch}
          onStartSoloMode={handleStartSoloMode}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Countdown Overlay */}
      {hud.phase === 'countdown' && <CountdownOverlay value={hud.countdownValue} />}

      {/* In-Match HUD */}
      {(hud.phase === 'countdown' || hud.phase === 'playing') && (
        <HudOverlay
          hud={hud}
          modeLabel={modeLabel}
          muted={muted}
          touch={isTouch}
          onToggleMute={handleToggleMute}
          onCycleSpectator={handleCycleSpectator}
          onExitMatch={handleBackToLobby}
        />
      )}

      {/* Mobile touch controls */}
      {isTouch && (hud.phase === 'countdown' || hud.phase === 'playing') && hud.localAlive && (
        <TouchControls
          hud={hud}
          onStick={handleTouchStick}
          onBoost={handleTouchBoost}
          onPowerUp={handleTouchPowerUp}
        />
      )}

      {/* Post-Round Scoreboard */}
      {hud.phase === 'gameover' && (
        <ScoreboardModal
          hud={hud}
          isSolo={isSolo}
          isHost={roomStatus.isHost}
          selfId={isSolo ? 'local' : roomStatus.selfId ?? 'local'}
          onPlayAgain={handlePlayAgain}
          onBackToLobby={handleBackToLobby}
        />
      )}
    </div>
  );
};

export default App;
