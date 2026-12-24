import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ARENA_RINGS, NEON_COLORS, SKYKING_TARGET_POINTS } from './game/constants';
import { SkycrashEngine } from './game/engine';
import { DEFAULT_LOBBY_MAP_ID, getMapDefinition } from './game/maps';
import { applyPresetToSettings, loadSettings, saveSettings } from './game/settings';
import { generateRoomCode, getRoomCodeFromUrl, RoomClient } from './net/room';
import type {
  GameMode,
  GameSettings,
  HudSnapshot,
  QualityTier,
  SkyballDurationMin,
} from './types/game';
import type { RoomStatusSnapshot } from './types/net';
import { CountdownOverlay } from './ui/CountdownOverlay';
import { HudOverlay } from './ui/HudOverlay';
import { LobbyScreen } from './ui/LobbyScreen';
import { ScoreboardModal } from './ui/ScoreboardModal';
import { SettingsModal } from './ui/SettingsModal';
import { TouchControls } from './ui/TouchControls';

const NICKNAME_STORAGE_KEY = 'skycrash_nickname_v1';
const COLOR_STORAGE_KEY = 'skycrash_color_v1';

const DEFAULT_MAP = getMapDefinition(DEFAULT_LOBBY_MAP_ID);

const INITIAL_HUD: HudSnapshot = {
  gameMode: 'skycrash',
  phase: 'lobby',
  countdownValue: 0,
  isKickoffCountdown: false,
  mapId: DEFAULT_MAP.id,
  mapName: DEFAULT_MAP.name,
  mapSubtitle: DEFAULT_MAP.subtitle,
  mapBadgeColor: DEFAULT_MAP.badgeColor,
  vehicleLabel: DEFAULT_MAP.vehicleLabel,
  stamina: 100,
  damage: 0,
  stability: 100,
  boosting: false,
  heldPowerUp: null,
  superBoostRemaining: 0,
  shieldRemaining: 0,
  heavyArmorRemaining: 0,
  anchorRemaining: 0,
  recoveryReady: true,
  recoveryCooldownRemaining: 0,
  flipReady: true,
  flipCooldownRemaining: 0,
  aliveCount: 0,
  totalCount: 0,
  localAlive: true,
  isLateJoiner: false,
  localTeam: null,
  spectatingName: null,
  spectatingColor: null,
  spectatingDamage: 0,
  spectatingStability: 100,
  spectatingKnockouts: 0,
  shrinkWarningText: null,
  shrinkPhaseLabel: 'Tactical Opening',
  activeArenaEventLabel: null,
  activeArenaEventColor: null,
  arenaTierLabel: 'Grand Arena',
  startingArenaRings: ARENA_RINGS,
  currentRingRadius: ARENA_RINGS,
  killFeed: [],
  elapsedSeconds: 0,
  skyballScoreCyan: 0,
  skyballScoreOrange: 0,
  skyballTimeRemaining: 300,
  skyballOvertime: false,
  ballCamEnabled: true,
  ballIndicator: { visible: false, angleRad: 0, distance: 0 },
  goalBanner: null,
  actionCallout: null,
  winningTeam: null,
  skykingTimeRemaining: 180,
  skykingZoneShiftIn: 20,
  skykingTargetPoints: SKYKING_TARGET_POINTS,
  skykingLocalPoints: 0,
  skykingInZone: false,
  skykingZoneContested: false,
  skykingRespawnIn: 0,
  skykingLeaders: [],
  fps: 60,
  winnerId: null,
  winnerName: null,
  winnerColor: null,
  scoreboard: [],
  mvpHighlights: [],
};

const INITIAL_ROOM_STATUS: RoomStatusSnapshot = {
  status: 'idle',
  connected: false,
  reconnecting: false,
  roomCode: null,
  selfId: null,
  hostId: null,
  isHost: false,
  isCreator: false,
  selectedMode: 'skycrash',
  skyballDurationMin: 5,
  players: [],
  modeVotes: { skycrash: 0, skyball: 0, skyking: 0 },
  localVote: null,
  relaysConnected: 0,
  relaysTotal: 14,
  pingMs: null,
  connectionQuality: 'offline',
  hostMigratedNotice: null,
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

function loadInitialMode(): GameMode {
  const params = new URLSearchParams(window.location.search);
  const m = params.get('mode');
  if (m === 'skyball') return 'skyball';
  if (m === 'skyking') return 'skyking';
  return 'skycrash';
}

const QUALITY_ORDER: QualityTier[] = ['low', 'medium', 'high'];

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkycrashEngine | null>(null);
  const roomRef = useRef<RoomClient | null>(null);

  const [nickname, setNickname] = useState<string>(loadInitialNickname);
  const [color, setColor] = useState<string>(loadInitialColor);
  const [selectedMode, setSelectedMode] = useState<GameMode>(loadInitialMode);
  const [skyballDurationMin, setSkyballDurationMin] = useState<SkyballDurationMin>(5);
  const [soloSkycrashCount, setSoloSkycrashCount] = useState<number>(8);
  const [urlInviteCode] = useState<string | null>(() => getRoomCodeFromUrl());
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() => getRoomCodeFromUrl() ?? '');
  const [roomStatus, setRoomStatus] = useState<RoomStatusSnapshot>(INITIAL_ROOM_STATUS);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isSolo, setIsSolo] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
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

  // Pause gameplay input & boost audio while Settings modal is open
  useEffect(() => {
    engineRef.current?.setInputPaused(settingsOpen);
  }, [settingsOpen]);

  // ESC key opens/closes Settings modal cleanly (always closes even if a slider has focus!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
          return;
        }
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        setSettingsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen]);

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
      onBallSync: (tuple) => {
        engineRef.current?.receiveBallSync(tuple);
      },
      onNetEvent: (evt, fromUserId) => {
        engineRef.current?.receiveNetEvent(evt, fromUserId);
      },
      onClockOffsetChange: (offsetMs) => {
        engineRef.current?.setClockOffset(offsetMs);
      },
    });
    roomRef.current = roomClient;

    const initialSettings = loadSettings();
    const engine = new SkycrashEngine(
      container,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onSendPose: (pose) => roomClient.sendPose(pose),
        onSendBallSync: (tuple) => roomClient.sendBallSync(tuple),
        onSendEvent: (evt) => roomClient.sendEvent(evt),
        onHostUpdateMatch: (next) => roomClient.publishMatchState(next),
        onMuteChanged: (isMuted) => {
          setSettings((prev) => {
            const next = { ...prev, muted: isMuted };
            saveSettings(next);
            return next;
          });
        },
        onSettingsChanged: (next) => {
          setSettings(next);
        },
      },
      initialSettings
    );
    engineRef.current = engine;
    setSettings(engine.getSettings());

    return () => {
      roomClient.dispose();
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

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleQualityChange = useCallback((tier: QualityTier) => {
    setSettings((prev) => {
      const next = applyPresetToSettings(prev, tier);
      next.adaptiveQuality = false;
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const handleCycleQuality = useCallback(() => {
    setSettings((prev) => {
      const nextTier = QUALITY_ORDER[(QUALITY_ORDER.indexOf(prev.qualityPreset) + 1) % QUALITY_ORDER.length];
      const next = applyPresetToSettings(prev, nextTier);
      next.adaptiveQuality = false;
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const handleToggleFps = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, showFps: !prev.showFps };
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const handleSelectMode = useCallback((mode: GameMode) => {
    setSelectedMode(mode);
    roomRef.current?.setGameMode(mode);
  }, []);

  const handleSelectSkyballDuration = useCallback((min: SkyballDurationMin) => {
    setSkyballDurationMin(min);
    roomRef.current?.setSkyballDuration(min);
  }, []);

  const handleSwapTeam = useCallback(() => {
    roomRef.current?.swapLocalTeam();
  }, []);

  const handleVoteMode = useCallback((mode: GameMode) => {
    roomRef.current?.voteNextMode(mode);
  }, []);

  const handleCreateRoom = useCallback(() => {
    engineRef.current?.audio.unlock();
    setIsSolo(false);
    const code = generateRoomCode();
    setJoinCodeInput(code);
    roomRef.current?.setSkyballDuration(skyballDurationMin);
    void roomRef.current?.join(code, nickname, color, true, selectedMode);
  }, [nickname, color, selectedMode, skyballDurationMin]);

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

  const handleStartSoloMode = useCallback(
    (mode: GameMode) => {
      if (roomStatus.status !== 'idle') {
        void roomRef.current?.leave(true);
      }
      setSelectedMode(mode);
      setIsSolo(true);
      // 3v3 (5 bots + player = 6 crafts) in SKYBALL; user-chosen 2..10 pilots in SKYCRASH & SKYKING
      const bots = mode === 'skyball' ? 5 : Math.max(1, soloSkycrashCount - 1);
      engineRef.current?.startSoloMatch(nickname, color, bots, mode, skyballDurationMin);
    },
    [nickname, color, roomStatus.status, skyballDurationMin, soloSkycrashCount]
  );

  const handlePlayAgain = useCallback(
    (modeOverride?: GameMode) => {
      if (isSolo) {
        const nextMode = modeOverride ?? hud.gameMode;
        setSelectedMode(nextMode);
        engineRef.current?.startSoloMatch(
          nickname,
          color,
          nextMode === 'skyball' ? 5 : Math.max(1, soloSkycrashCount - 1),
          nextMode,
          skyballDurationMin
        );
      } else if (roomStatus.isHost) {
        roomRef.current?.startMatch(modeOverride);
      }
    },
    [isSolo, hud.gameMode, nickname, color, roomStatus.isHost, skyballDurationMin, soloSkycrashCount]
  );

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
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveSettings(next);
      engine.applySettings(next);
      return next;
    });
  }, []);

  const handleToggleBallCam = useCallback(() => {
    engineRef.current?.toggleBallCam();
  }, []);

  const handleSpectatorPrev = useCallback(() => {
    engineRef.current?.cycleSpectatorTarget(-1);
  }, []);

  const handleSpectatorNext = useCallback(() => {
    engineRef.current?.cycleSpectatorTarget(1);
  }, []);

  const handleSpectatorOverview = useCallback(() => {
    engineRef.current?.cycleSpectatorTarget(0);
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

  const handleQuickFlip = useCallback(() => {
    engineRef.current?.triggerQuickFlip();
  }, []);

  const inLobby = hud.phase === 'lobby';
  const modeLabel = isSolo
    ? 'Solo Practice'
    : roomStatus.roomCode
      ? `Room ${roomStatus.roomCode}`
      : 'Arena';
  const showCountdown = hud.phase === 'countdown' || hud.isKickoffCountdown;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07070D]">
      {/* Fullscreen Three.js Canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />
      {/* Ultra-lightweight Cyberpunk hologram scanline sheen (toggleable in Settings) */}
      {settings.scanlines && (
        <div className="cyber-scanlines pointer-events-none fixed inset-0 z-10 opacity-45" />
      )}

      {/* Title / Lobby Overlay */}
      {inLobby && (
        <LobbyScreen
          nickname={nickname}
          color={color}
          selectedMode={selectedMode}
          skyballDurationMin={skyballDurationMin}
          soloSkycrashCount={soloSkycrashCount}
          joinCodeInput={joinCodeInput}
          invitedFromUrl={Boolean(urlInviteCode)}
          roomStatus={roomStatus}
          muted={settings.muted}
          touch={isTouch}
          quality={settings.qualityPreset}
          showFps={settings.showFps}
          fps={hud.fps}
          onNicknameChange={setNickname}
          onColorChange={setColor}
          onSelectMode={handleSelectMode}
          onSelectSkyballDuration={handleSelectSkyballDuration}
          onSelectSoloSkycrashCount={setSoloSkycrashCount}
          onSwapTeam={handleSwapTeam}
          onJoinCodeInputChange={setJoinCodeInput}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onRetryJoin={handleRetryJoin}
          onLeaveRoom={handleLeaveRoom}
          onStartMultiplayerMatch={handleStartMultiplayerMatch}
          onStartSoloMode={handleStartSoloMode}
          onToggleMute={handleToggleMute}
          onQualityChange={handleQualityChange}
          onToggleFps={handleToggleFps}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Countdown Overlay (Initial Map Banner OR Post-Goal SKYBALL Kickoff) */}
      {showCountdown && (
        <CountdownOverlay
          value={hud.countdownValue}
          gameMode={hud.gameMode}
          isKickoff={hud.isKickoffCountdown}
          mapName={hud.mapName}
          mapSubtitle={hud.mapSubtitle}
          mapBadgeColor={hud.mapBadgeColor}
          vehicleLabel={hud.vehicleLabel}
          arenaTierLabel={hud.arenaTierLabel}
          startingArenaRings={hud.startingArenaRings}
          totalCount={hud.totalCount}
        />
      )}

      {/* In-Match HUD */}
      {(hud.phase === 'countdown' || hud.phase === 'playing') && (
        <HudOverlay
          hud={hud}
          modeLabel={modeLabel}
          isMultiplayer={!isSolo && roomStatus.connected}
          isHost={roomStatus.isHost}
          pingMs={roomStatus.pingMs}
          connectionQuality={roomStatus.connectionQuality}
          reconnecting={roomStatus.reconnecting}
          hostMigratedNotice={roomStatus.hostMigratedNotice}
          muted={settings.muted}
          touch={isTouch}
          quality={settings.qualityPreset}
          showFps={settings.showFps}
          onToggleMute={handleToggleMute}
          onToggleBallCam={handleToggleBallCam}
          onCycleQuality={handleCycleQuality}
          onToggleFps={handleToggleFps}
          onOpenSettings={() => setSettingsOpen(true)}
          onSpectatorPrev={handleSpectatorPrev}
          onSpectatorNext={handleSpectatorNext}
          onSpectatorOverview={handleSpectatorOverview}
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
          onQuickFlip={handleQuickFlip}
        />
      )}

      {/* Post-Round Scoreboard + 3-Way Between-Round Mode Voting */}
      {hud.phase === 'gameover' && (
        <ScoreboardModal
          hud={hud}
          isSolo={isSolo}
          isHost={roomStatus.isHost}
          selfId={isSolo ? 'local' : roomStatus.selfId ?? 'local'}
          modeVotes={roomStatus.modeVotes}
          localVote={roomStatus.localVote}
          onVoteMode={handleVoteMode}
          onPlayAgain={handlePlayAgain}
          onBackToLobby={handleBackToLobby}
        />
      )}

      {/* Comprehensive Live Visual, Bloom, Graphics, Camera & Audio Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          fps={hud.fps}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
