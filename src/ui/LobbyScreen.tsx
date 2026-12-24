import React, { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Bot,
  Check,
  Copy,
  Crown,
  Flame,
  Loader2,
  LogOut,
  Maximize,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  computeSkycrashScaling,
  computeSkykingScaling,
  getNeonSwatchBackground,
  isRgbChroma,
  MAX_PLAYERS,
  NEON_COLORS,
} from '../game/constants';
import { buildInviteLink, normalizeRoomCode } from '../net/room';
import type { GameMode, QualityTier, SkyballDurationMin } from '../types/game';
import type { RoomStatusSnapshot } from '../types/net';
import { ConnectionBadge } from './ConnectionBadge';

interface LobbyScreenProps {
  nickname: string;
  color: string;
  selectedMode: GameMode;
  skyballDurationMin: SkyballDurationMin;
  soloSkycrashCount: number;
  joinCodeInput: string;
  invitedFromUrl: boolean;
  roomStatus: RoomStatusSnapshot;
  muted: boolean;
  touch: boolean;
  quality: QualityTier;
  showFps: boolean;
  fps: number;
  onNicknameChange: (name: string) => void;
  onColorChange: (hex: string) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectSkyballDuration: (min: SkyballDurationMin) => void;
  onSelectSoloSkycrashCount: (count: number) => void;
  onSwapTeam: () => void;
  onJoinCodeInputChange: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onRetryJoin: () => void;
  onLeaveRoom: () => void;
  onStartMultiplayerMatch: () => void;
  onStartSoloMode: (mode: GameMode) => void;
  onToggleMute: () => void;
  onQualityChange: (tier: QualityTier) => void;
  onToggleFps: () => void;
  onOpenSettings: () => void;
}

const QUALITY_OPTIONS: Array<{ id: QualityTier; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

const SOLO_PILOT_PRESETS = [2, 5, 8, 10] as const;

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  nickname,
  color,
  selectedMode,
  skyballDurationMin,
  soloSkycrashCount,
  joinCodeInput,
  invitedFromUrl,
  roomStatus,
  muted,
  touch,
  quality,
  showFps,
  fps,
  onNicknameChange,
  onColorChange,
  onSelectMode,
  onSelectSkyballDuration,
  onSelectSoloSkycrashCount,
  onSwapTeam,
  onJoinCodeInputChange,
  onCreateRoom,
  onJoinRoom,
  onRetryJoin,
  onLeaveRoom,
  onStartMultiplayerMatch,
  onStartSoloMode,
  onToggleMute,
  onQualityChange,
  onToggleFps,
  onOpenSettings,
}) => {
  const [copied, setCopied] = useState(false);
  const canFullscreen =
    touch && typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen);

  const activeMode: GameMode = roomStatus.connected ? roomStatus.selectedMode : selectedMode;
  const activeDuration: SkyballDurationMin = roomStatus.connected
    ? roomStatus.skyballDurationMin
    : skyballDurationMin;
  const canPickMode = !roomStatus.connected || roomStatus.isHost;
  const activePilotCount = roomStatus.connected
    ? Math.max(2, roomStatus.players.length)
    : soloSkycrashCount;
  const previewScaling = computeSkycrashScaling(activePilotCount);
  const previewSkyking = computeSkykingScaling(activePilotCount);

  const handleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen();
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      await orientation?.lock?.('landscape');
    } catch {
      /* fullscreen / orientation lock not available — ignore */
    }
  };

  const handleCopyInvite = async () => {
    if (!roomStatus.roomCode) return;
    const link = buildInviteLink(roomStatus.roomCode);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Copy invite link:', link);
    }
  };

  const isSearching = roomStatus.status === 'connecting' || roomStatus.status === 'searching';
  const relaysOk = roomStatus.relaysConnected > 0;
  const cyanPlayers = roomStatus.players.filter((p) => p.team === 'cyan');
  const orangePlayers = roomStatus.players.filter((p) => p.team === 'orange');

  return (
    <div
      className="safe-pad pointer-events-auto fixed inset-0 z-20 flex flex-col gap-3 overflow-y-auto overscroll-contain md:p-8"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Top Brand Header */}
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-col items-start">
          <div className="cyber-cut-sm inline-flex items-center gap-2 border border-[#FCEE0A]/60 bg-[#07070D]/85 px-3 py-1 text-[10px] font-black tracking-[0.2em] text-[#FCEE0A] uppercase backdrop-blur-md sm:text-xs [@media(max-height:500px)]:hidden">
            <Sparkles className="h-3.5 w-3.5 text-[#00F0FF]" />
            2077 EDITION // 3 GAMES · 5 NEON WORLDS · P2P
          </div>
          <div className="relative mt-1.5 inline-block [@media(max-height:500px)]:mt-0">
            <div className="pointer-events-none absolute -inset-x-4 -inset-y-2 bg-[radial-gradient(ellipse_at_center,rgba(7,7,13,0.86)_0%,rgba(7,7,13,0)_76%)]" />
            <h1 className="font-display cyber-glitch-title relative text-3xl font-black tracking-[0.14em] text-[#FCEE0A] uppercase sm:text-5xl [@media(max-height:500px)]:text-2xl">
              SKYCRASH
            </h1>
          </div>
          <p className="cyber-cut-sm mt-1.5 inline-block border border-[#00F0FF]/35 bg-[#07070D]/82 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur-md sm:text-sm [@media(max-height:500px)]:hidden">
            Knockout · <span className="font-black text-[#00F0FF]">SKYBALL Soccer</span> ·{' '}
            <span className="font-black text-[#FF0055]">SKYKING Zone Control</span>
          </p>
        </div>

        <div className="pointer-events-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
          {/* Live Ping & Signal Strength (when in a room) */}
          {roomStatus.connected && (
            <ConnectionBadge
              pingMs={roomStatus.pingMs}
              quality={roomStatus.connectionQuality}
              reconnecting={roomStatus.reconnecting}
              isHost={roomStatus.isHost}
            />
          )}

          {/* Graphics Quality Toggle (Low / Med / High) */}
          <div
            title="Graphics Quality"
            className="cyber-cut-sm flex items-center border border-[#00F0FF]/35 bg-[#07070D]/85 p-1 backdrop-blur-md"
          >
            {QUALITY_OPTIONS.map((opt) => {
              const active = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityChange(opt.id)}
                  className={`px-2.5 py-1.5 text-[11px] font-black tracking-wider uppercase transition ${
                    active
                      ? 'bg-[#FCEE0A] text-[#07070D] shadow-[0_0_12px_rgba(252,238,10,0.45)]'
                      : 'text-white/55 hover:text-[#00F0FF]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* FPS Counter Toggle */}
          <button
            type="button"
            onClick={onToggleFps}
            title={showFps ? 'Hide FPS Counter' : 'Show FPS Counter'}
            className={`cyber-cut-sm flex h-11 items-center gap-1.5 border px-3 text-xs font-black tracking-wider uppercase backdrop-blur-md transition active:scale-95 ${
              showFps
                ? 'border-[#39FF14]/75 bg-[#39FF14]/15 text-[#39FF14] shadow-[0_0_14px_rgba(57,255,20,0.28)]'
                : 'border-[#00F0FF]/35 bg-[#07070D]/85 text-white/75 hover:border-[#00F0FF]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="font-mono">{showFps ? `${fps} FPS` : 'FPS'}</span>
          </button>

          {/* Visuals, Bloom & Graphics Settings Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Visuals, Bloom, Graphics & Audio Settings (ESC)"
            className="cyber-cut-sm flex h-11 items-center gap-1.5 border border-[#FCEE0A]/60 bg-[#FCEE0A]/14 px-3 text-xs font-black tracking-wider text-[#FCEE0A] uppercase backdrop-blur-md transition hover:bg-[#FCEE0A]/25 active:scale-95"
          >
            <Settings className="h-4 w-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {canFullscreen && (
            <button
              type="button"
              onClick={handleFullscreen}
              title="Toggle fullscreen"
              className="cyber-cut-sm flex h-11 w-11 items-center justify-center border border-[#00F0FF]/35 bg-[#07070D]/85 text-white/90 backdrop-blur-md transition hover:border-[#FCEE0A] active:scale-95"
            >
              <Maximize className="h-5 w-5 text-[#00F0FF]" />
            </button>
          )}
          <button
            onClick={onToggleMute}
            title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            className="cyber-cut-sm pointer-events-auto flex h-11 w-11 items-center justify-center border border-[#00F0FF]/35 bg-[#07070D]/85 text-white/90 backdrop-blur-md transition hover:border-[#FCEE0A] active:scale-95"
          >
            {muted ? <VolumeX className="h-5 w-5 text-[#FF0055]" /> : <Volume2 className="h-5 w-5 text-[#00F0FF]" />}
          </button>
        </div>
      </div>

      {/* Main Floating Control Deck */}
      <div className="my-auto flex shrink-0 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="cyber-cut-lg pointer-events-auto relative w-full max-w-md border border-[#00F0FF]/40 bg-[#07070D]/88 p-4 shadow-[0_0_48px_rgba(0,240,255,0.16),0_24px_64px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-6">
          {/* Animated RGB top light strip */}
          <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[3px]" />

          {/* 3-Game Mode Switcher (SKYCRASH vs SKYBALL vs SKYKING) */}
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-black tracking-[0.2em] text-[#00F0FF] uppercase">
                // Combat Protocol
              </span>
              {roomStatus.connected && !roomStatus.isHost && (
                <span className="text-[10px] font-bold text-[#FCEE0A]">HOST LOCKED</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!canPickMode}
                onClick={() => onSelectMode('skycrash')}
                className={`cyber-cut-sm flex flex-col items-start border px-2.5 py-2 text-left transition ${
                  activeMode === 'skycrash'
                    ? 'border-[#FCEE0A] bg-[#FCEE0A]/16 shadow-[0_0_20px_rgba(252,238,10,0.28)]'
                    : 'border-white/12 bg-[#0D0E1A]/85 hover:border-[#FCEE0A]/50'
                } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
              >
                <div className="flex items-center gap-1 text-[11px] font-black tracking-wider text-[#FCEE0A] uppercase">
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  CRASH
                </div>
                <div className="mt-0.5 text-[9px] font-semibold text-white/65">
                  Knockout
                </div>
              </button>

              <button
                type="button"
                disabled={!canPickMode}
                onClick={() => onSelectMode('skyball')}
                className={`cyber-cut-sm flex flex-col items-start border px-2.5 py-2 text-left transition ${
                  activeMode === 'skyball'
                    ? 'border-[#00F0FF] bg-[#00F0FF]/16 shadow-[0_0_20px_rgba(0,240,255,0.28)]'
                    : 'border-white/12 bg-[#0D0E1A]/85 hover:border-[#00F0FF]/50'
                } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
              >
                <div className="flex items-center gap-1 text-[11px] font-black tracking-wider text-[#00F0FF] uppercase">
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  BALL
                </div>
                <div className="mt-0.5 text-[9px] font-semibold text-white/65">
                  3D Soccer
                </div>
              </button>

              <button
                type="button"
                disabled={!canPickMode}
                onClick={() => onSelectMode('skyking')}
                className={`cyber-cut-sm flex flex-col items-start border px-2.5 py-2 text-left transition ${
                  activeMode === 'skyking'
                    ? 'border-[#FF0055] bg-[#FF0055]/18 shadow-[0_0_20px_rgba(255,0,85,0.34)]'
                    : 'border-white/12 bg-[#0D0E1A]/85 hover:border-[#FF0055]/50'
                } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
              >
                <div className="flex items-center gap-1 text-[11px] font-black tracking-wider text-[#FF0055] uppercase">
                  <Crown className="h-3.5 w-3.5 shrink-0" />
                  KING
                </div>
                <div className="mt-0.5 text-[9px] font-semibold text-white/65">
                  Zone Hill
                </div>
              </button>
            </div>

            {/* SKYCRASH / SKYKING Dynamic Scaling Preview (with Solo 2P/5P/8P/10P selector!) */}
            {(activeMode === 'skycrash' || activeMode === 'skyking') && (
              <div
                className={`cyber-cut-sm mt-2.5 flex items-center justify-between gap-2 border px-3 py-1.5 ${
                  activeMode === 'skyking'
                    ? 'border-[#FF0055]/45 bg-[#FF0055]/10'
                    : 'border-[#FCEE0A]/35 bg-[#FCEE0A]/8'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-black tracking-wider uppercase ${
                      activeMode === 'skyking' ? 'text-[#FF0055]' : 'text-[#FCEE0A]'
                    }`}
                  >
                    {activeMode === 'skyking'
                      ? `Neon Zone · ${previewSkyking.arenaRings} Rings · 100 Pts`
                      : `${previewScaling.tierLabel} · ${previewScaling.arenaRings} Rings`}
                  </div>
                  <div className="text-[10px] font-medium text-white/65">
                    {activeMode === 'skyking'
                      ? `2.5s respawns · up to ${previewSkyking.maxActivePowerUps} powers`
                      : roomStatus.connected
                        ? `${roomStatus.players.length} pilot${roomStatus.players.length === 1 ? '' : 's'} · up to ${previewScaling.maxActivePowerUps} powers`
                        : `${previewScaling.tileCount} tiles · up to ${previewScaling.maxActivePowerUps} powers`}
                  </div>
                </div>
                {!roomStatus.connected && (
                  <div className="flex shrink-0 items-center gap-1">
                    {SOLO_PILOT_PRESETS.map((n) => {
                      const active = soloSkycrashCount === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => onSelectSoloSkycrashCount(n)}
                          className={`border px-2 py-1 text-[10px] font-black transition ${
                            active
                              ? activeMode === 'skyking'
                                ? 'border-[#FF0055] bg-[#FF0055] text-white'
                                : 'border-[#FCEE0A] bg-[#FCEE0A] text-[#07070D]'
                              : 'border-white/15 bg-[#0D0E1A] text-white/65 hover:border-[#00F0FF] hover:text-white'
                          }`}
                        >
                          {n}P
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SKYBALL Match Length Selector (5m / 7m) */}
            {activeMode === 'skyball' && (
              <div className="cyber-cut-sm mt-2.5 flex items-center justify-between border border-[#00F0FF]/35 bg-[#00F0FF]/8 px-3 py-1.5">
                <span className="text-[11px] font-black tracking-wider text-[#00F0FF] uppercase">
                  Match Length
                </span>
                <div className="flex items-center gap-1.5">
                  {([5, 7] as const).map((min) => {
                    const selected = activeDuration === min;
                    return (
                      <button
                        key={min}
                        type="button"
                        disabled={!canPickMode}
                        onClick={() => onSelectSkyballDuration(min)}
                        className={`border px-2.5 py-1 text-[11px] font-black transition ${
                          selected
                            ? 'border-[#00F0FF] bg-[#00F0FF] text-[#07070D]'
                            : 'border-white/15 bg-[#0D0E1A] text-white/65 hover:text-white'
                        } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
                      >
                        {min} min
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Pilot Identity */}
          <div className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-[11px] font-black tracking-[0.18em] text-white/70 uppercase">
                Pilot Callsign
              </label>
              <input
                type="text"
                maxLength={16}
                value={nickname}
                onChange={(e) => onNicknameChange(e.target.value)}
                placeholder="Enter callsign..."
                className="cyber-cut-sm w-full border border-[#00F0FF]/35 bg-[#0D0E1A] px-3.5 py-2.5 text-sm font-bold text-white placeholder-white/35 outline-none transition focus:border-[#FCEE0A] focus:shadow-[0_0_16px_rgba(252,238,10,0.22)]"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-black tracking-[0.18em] text-white/70 uppercase">
                  Neon Livery &amp; RGB
                </span>
                <span
                  className={`text-xs font-black tracking-wider uppercase ${
                    isRgbChroma(color) ? 'text-[#00F0FF]' : 'text-[#FCEE0A]'
                  }`}
                >
                  {NEON_COLORS.find((c) => c.hex.toLowerCase() === color.toLowerCase())?.name ?? 'Custom'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {NEON_COLORS.map((swatch) => {
                  const selected = swatch.hex.toLowerCase() === color.toLowerCase();
                  const chroma = isRgbChroma(swatch.hex);
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onColorChange(swatch.hex)}
                      title={swatch.name}
                      className={`cyber-cut-sm group relative flex h-9 items-center justify-center border transition ${
                        selected
                          ? 'scale-105 border-[#FCEE0A] shadow-[0_0_18px_rgba(252,238,10,0.55)]'
                          : 'border-white/15 hover:scale-105 hover:border-[#00F0FF]'
                      }`}
                      style={{
                        backgroundColor: chroma ? 'rgba(157,0,255,0.22)' : `${swatch.hex}20`,
                      }}
                    >
                      {chroma ? (
                        <span className="animate-rgb-chroma flex h-5 w-5 items-center justify-center rounded-full shadow-[0_0_14px_rgba(0,240,255,0.75)]">
                          <span className="text-[7px] font-black text-[#07070D]">RGB</span>
                        </span>
                      ) : (
                        <span
                          className="h-4 w-4 rounded-full"
                          style={{
                            backgroundColor: swatch.hex,
                            boxShadow: `0 0 12px ${swatch.hex}`,
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="my-4 h-px bg-gradient-to-r from-[#FF0055]/45 via-[#00F0FF]/45 to-[#FCEE0A]/45" />

          {/* Reconnecting / Host Migrated / Error Banners */}
          {roomStatus.reconnecting && (
            <div className="cyber-cut-sm mb-3 flex items-center gap-2 border border-[#FCEE0A]/65 bg-[#FCEE0A]/15 px-3.5 py-2 text-xs font-bold text-[#FCEE0A]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FCEE0A]" />
              RECONNECTING TO ROOM RELAYS…
            </div>
          )}
          {roomStatus.hostMigratedNotice && (
            <div className="cyber-cut-sm mb-3 border border-[#00F0FF]/55 bg-[#00F0FF]/15 px-3.5 py-2 text-xs font-bold text-[#00F0FF]">
              {roomStatus.hostMigratedNotice}
            </div>
          )}
          {roomStatus.error && (
            <div className="cyber-cut-sm mb-3 border border-[#FF0055]/65 bg-[#FF0055]/18 px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-[#ffd1df]">
              {roomStatus.error}
            </div>
          )}

          {/* State 1: Idle -> Create / Join / Solo */}
          {roomStatus.status === 'idle' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onCreateRoom}
                className="cyber-cut-sm flex w-full items-center justify-center gap-2 bg-[#FCEE0A] px-4 py-3 text-sm font-black tracking-wider text-[#07070D] uppercase shadow-[0_0_26px_rgba(252,238,10,0.45)] transition hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 stroke-[2.8]" />
                Create Multiplayer Room
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onJoinRoom(joinCodeInput);
                }}
                className="space-y-2"
              >
                {invitedFromUrl && joinCodeInput.length === 4 && (
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#00F0FF]">
                    <Zap className="h-3.5 w-3.5 text-[#FCEE0A]" />
                    INVITE DETECTED — TAP JOIN FOR ROOM {joinCodeInput}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={4}
                    value={joinCodeInput}
                    onChange={(e) => onJoinCodeInputChange(normalizeRoomCode(e.target.value))}
                    placeholder="ROOM CODE (e.g. K9XP)"
                    className="cyber-cut-sm font-display w-full border border-[#00F0FF]/35 bg-[#0D0E1A] px-3.5 py-2.5 text-center text-sm font-black tracking-[0.22em] text-[#00F0FF] uppercase placeholder:font-sans placeholder:text-xs placeholder:tracking-normal placeholder:text-white/35 outline-none transition focus:border-[#FCEE0A]"
                  />
                  <button
                    type="submit"
                    disabled={joinCodeInput.length !== 4}
                    className="cyber-cut-sm shrink-0 border border-[#00F0FF]/70 bg-[#00F0FF]/18 px-5 py-2.5 text-sm font-black tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    Join
                  </button>
                </div>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 text-[10px] font-black tracking-[0.24em] text-white/45 uppercase">
                  // SOLO VS NEURAL AI
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                type="button"
                onClick={() => onStartSoloMode(activeMode)}
                className={`cyber-cut-sm flex w-full items-center justify-center gap-2 border px-4 py-3 text-sm font-black tracking-wider uppercase transition active:scale-[0.98] ${
                  activeMode === 'skyball'
                    ? 'border-[#00F0FF]/70 bg-gradient-to-r from-[#00F0FF]/25 via-[#9D00FF]/25 to-[#FF6B00]/25 text-white shadow-[0_0_20px_rgba(0,240,255,0.22)] hover:border-[#00F0FF]'
                    : activeMode === 'skyking'
                      ? 'border-[#FF0055]/80 bg-gradient-to-r from-[#FF0055]/30 via-[#9D00FF]/28 to-[#00F0FF]/24 text-white shadow-[0_0_22px_rgba(255,0,85,0.3)] hover:border-[#FF0055]'
                      : 'border-[#FF0055]/75 bg-gradient-to-r from-[#FF0055]/25 via-[#9D00FF]/25 to-[#FCEE0A]/20 text-white shadow-[0_0_20px_rgba(255,0,85,0.24)] hover:border-[#FCEE0A]'
                }`}
              >
                <Bot className="h-4 w-4 text-[#00F0FF]" />
                {activeMode === 'skyball'
                  ? 'Solo SKYBALL — 3v3 Rocket Soccer'
                  : activeMode === 'skyking'
                    ? `Solo SKYKING — ${soloSkycrashCount} Pilots · Neon Zone Hill`
                    : `Solo SKYCRASH — ${soloSkycrashCount} Pilots · ${previewScaling.tierLabel}`}
              </button>
            </div>
          )}

          {/* State 2: Connecting / Searching for Room */}
          {isSearching && (
            <div className="space-y-4">
              <div className="cyber-cut-sm border border-[#FCEE0A]/45 bg-[#0D0E1A] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="h-5 w-5 animate-spin text-[#FCEE0A]" />
                    <div>
                      <div className="text-xs font-black tracking-wider text-[#FCEE0A] uppercase">
                        {roomStatus.status === 'connecting'
                          ? 'Connecting to relays…'
                          : roomStatus.searchTimedOut
                            ? `Still scanning for ${roomStatus.roomCode}`
                            : `Scanning for room ${roomStatus.roomCode}…`}
                      </div>
                      <div className="mt-0.5 text-[11px] text-white/65">
                        {roomStatus.isCreator
                          ? 'Opening room and calibrating clock…'
                          : `Waiting for host response (${roomStatus.searchElapsedSec}s)`}
                      </div>
                    </div>
                  </div>
                  <span className="font-display border border-[#00F0FF]/45 bg-[#00F0FF]/12 px-2.5 py-1 text-sm font-black tracking-[0.18em] text-[#00F0FF]">
                    {roomStatus.roomCode}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 font-bold ${
                      relaysOk
                        ? 'bg-[#39FF14]/15 text-[#39FF14]'
                        : 'bg-[#FCEE0A]/15 text-[#FCEE0A]'
                    }`}
                  >
                    {relaysOk ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    Relays: {roomStatus.relaysConnected}/{roomStatus.relaysTotal}
                  </span>
                  {roomStatus.peerFailures > 0 && (
                    <span className="bg-[#FF0055]/20 px-2 py-0.5 font-bold text-[#FF0055]">
                      NAT retries: {roomStatus.peerFailures}
                    </span>
                  )}
                  {roomStatus.clockSkewCorrectedMs !== 0 && (
                    <span className="bg-[#00F0FF]/18 px-2 py-0.5 font-bold text-[#00F0FF]">
                      Clock synced
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onRetryJoin}
                  className="cyber-cut-sm flex flex-1 items-center justify-center gap-2 border border-[#00F0FF]/60 bg-[#00F0FF]/18 px-4 py-2.5 text-xs font-black tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 active:scale-[0.98]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Now
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="cyber-cut-sm flex items-center justify-center gap-1.5 border border-[#FF0055]/45 bg-[#FF0055]/14 px-4 py-2.5 text-xs font-black tracking-wider text-[#FF0055] uppercase transition hover:bg-[#FF0055]/25 active:scale-[0.98]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* State 3: Connected Room Lobby */}
          {roomStatus.connected && (
            <div className="space-y-3.5">
              <div className="cyber-cut-sm flex items-center justify-between border border-[#00F0FF]/45 bg-[#0D0E1A] px-4 py-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black tracking-[0.2em] text-[#00F0FF] uppercase">
                      Room Code
                    </span>
                    <span
                      title="Connected signaling relays"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold ${
                        relaysOk
                          ? 'bg-[#39FF14]/15 text-[#39FF14]'
                          : 'bg-[#FCEE0A]/15 text-[#FCEE0A]'
                      }`}
                    >
                      {relaysOk ? <Wifi className="h-2.5 w-2.5" /> : <WifiOff className="h-2.5 w-2.5" />}
                      {roomStatus.relaysConnected}/{roomStatus.relaysTotal}
                    </span>
                  </div>
                  <div className="font-display text-2xl font-black tracking-[0.2em] text-[#FCEE0A]">
                    {roomStatus.roomCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="cyber-cut-sm inline-flex items-center gap-1.5 border border-[#00F0FF]/60 bg-[#00F0FF]/18 px-3 py-2 text-xs font-black tracking-wider text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/30 active:scale-95"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#39FF14]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied!' : 'Invite'}
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    title="Leave room"
                    className="cyber-cut-sm flex h-8 w-8 items-center justify-center border border-[#FF0055]/45 bg-[#FF0055]/14 text-[#FF0055] transition hover:bg-[#FF0055]/28"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Team Balance Header + Swap Team button (when SKYBALL selected) */}
              {activeMode === 'skyball' && (
                <div className="cyber-cut-sm flex items-center justify-between border border-white/12 bg-[#0D0E1A] px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 font-black">
                    <span className="text-[#00F0FF]">CYAN ({cyanPlayers.length})</span>
                    <span className="text-[#FCEE0A]">//</span>
                    <span className="text-[#FF6B00]">ORANGE ({orangePlayers.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={onSwapTeam}
                    className="cyber-cut-sm inline-flex items-center gap-1.5 border border-[#00F0FF]/45 bg-[#00F0FF]/15 px-2.5 py-1 text-[11px] font-black text-[#00F0FF] uppercase transition hover:bg-[#00F0FF]/28 active:scale-95"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Swap Team
                  </button>
                </div>
              )}

              {/* Connected Players Roster */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-black text-white/75">
                  <span className="inline-flex items-center gap-1.5 tracking-wider uppercase">
                    <Users className="h-3.5 w-3.5 text-[#00F0FF]" />
                    Connected Pilots
                  </span>
                  <span className="border border-[#FCEE0A]/40 bg-[#FCEE0A]/12 px-2 py-0.5 font-mono text-[11px] text-[#FCEE0A]">
                    {roomStatus.players.length} / {MAX_PLAYERS}
                  </span>
                </div>

                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {roomStatus.players.map((p) => {
                    const isSelf = p.id === roomStatus.selfId;
                    const chroma = isRgbChroma(p.color);
                    return (
                      <div
                        key={p.id}
                        className="cyber-cut-sm flex items-center justify-between border border-white/12 bg-[#0D0E1A]/90 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <span
                            className={`h-3 w-3 shrink-0 rounded-full ${chroma ? 'animate-rgb-chroma' : ''}`}
                            style={
                              chroma
                                ? undefined
                                : {
                                    background: getNeonSwatchBackground(p.color),
                                    boxShadow: `0 0 10px ${p.color}`,
                                  }
                            }
                          />
                          <span className="truncate font-bold text-white">{p.nickname}</span>
                          {isSelf && (
                            <span className="border border-[#00F0FF]/45 bg-[#00F0FF]/15 px-1.5 py-0.5 text-[9px] font-black text-[#00F0FF]">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {activeMode === 'skyball' && (
                            <span
                              className={`border px-2 py-0.5 text-[10px] font-black uppercase ${
                                p.team === 'orange'
                                  ? 'border-[#FF6B00]/55 bg-[#FF6B00]/20 text-[#FF6B00]'
                                  : 'border-[#00F0FF]/55 bg-[#00F0FF]/18 text-[#00F0FF]'
                              }`}
                            >
                              {p.team}
                            </span>
                          )}
                          {p.isHost && (
                            <span className="inline-flex items-center gap-1 border border-[#FCEE0A]/60 bg-[#FCEE0A]/16 px-2 py-0.5 text-[10px] font-black tracking-wider text-[#FCEE0A] uppercase">
                              <Crown className="h-3 w-3" />
                              Host
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Start Match or Waiting */}
              {roomStatus.isHost ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onStartMultiplayerMatch}
                    className="cyber-cut-sm flex w-full items-center justify-center gap-2 bg-[#FCEE0A] px-4 py-3 text-sm font-black tracking-wider text-[#07070D] uppercase shadow-[0_0_28px_rgba(252,238,10,0.48)] transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <Play className="h-4 w-4 fill-[#07070D]" />
                    Launch{' '}
                    {activeMode === 'skyball'
                      ? 'SKYBALL Match'
                      : activeMode === 'skyking'
                        ? 'SKYKING Match'
                        : 'SKYCRASH Match'}
                  </button>
                  {roomStatus.players.length < 2 && (
                    <p className="text-center text-[11px] text-white/55">
                      Share invite link or room code — auto host migration keeps rooms alive!
                    </p>
                  )}
                </div>
              ) : (
                <div className="cyber-cut-sm border border-[#00F0FF]/30 bg-[#0D0E1A] px-4 py-3 text-center text-xs font-bold tracking-wider text-white/75 uppercase">
                  Waiting for <span className="text-[#FCEE0A]">Host</span> to launch{' '}
                  <span className="text-[#00F0FF]">
                    {activeMode === 'skyball'
                      ? 'SKYBALL'
                      : activeMode === 'skyking'
                        ? 'SKYKING'
                        : 'SKYCRASH'}
                  </span>
                  …
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right-side compact How-to-Play floating tactical readout (desktop) */}
        <div className="cyber-cut pointer-events-auto relative hidden max-w-xs border border-[#FF0055]/40 bg-[#07070D]/82 p-4 text-xs text-white/80 backdrop-blur-md lg:block">
          <div className="font-display mb-2.5 text-xs font-black tracking-[0.16em] text-[#FCEE0A] uppercase">
            //{' '}
            {activeMode === 'skyball'
              ? 'SKYBALL OPS'
              : activeMode === 'skyking'
                ? 'SKYKING OPS'
                : 'SKYCRASH OPS'}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Steer &amp; Thrust</span>
              <span className="border border-white/15 bg-[#0D0E1A] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                WASD / ARROWS
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">
                {activeMode === 'skyball' ? 'Boost (2× Quick Flip)' : 'Boost & Edge Save'}
              </span>
              <span className="border border-[#00F0FF]/40 bg-[#00F0FF]/12 px-2 py-0.5 font-mono text-[11px] font-bold text-[#00F0FF]">
                SPACE
              </span>
            </div>
            {activeMode === 'skyball' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-white/65">Ball-Cam / Quick Flip</span>
                <span className="border border-[#FCEE0A]/40 bg-[#FCEE0A]/12 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FCEE0A]">
                  C / Q
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Trigger Power-Up</span>
              <span className="border border-[#FF0055]/45 bg-[#FF0055]/14 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FF0055]">
                SHIFT / E
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Visuals &amp; Bloom</span>
              <span className="border border-[#FCEE0A]/45 bg-[#FCEE0A]/12 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FCEE0A]">
                ESC
              </span>
            </div>
          </div>
          <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/70">
            {activeMode === 'skyball' ? (
              <>
                <p>
                  <span className="font-bold text-[#FCEE0A]">1.5× Neon Stadium:</span> Curved banked walls,
                  14 boost pads &amp; smart Goalie / Mid / Striker bots!
                </p>
                <p>
                  <span className="font-bold text-[#00F0FF]">Quick Flip Power-Strike:</span> Double-tap{' '}
                  <span className="font-bold text-[#FCEE0A]">SPACE</span> or press{' '}
                  <span className="font-bold text-[#FCEE0A]">Q</span> for booming aerial shots.
                </p>
                <p>
                  5m / 7m regulation, slow-mo goal replays &amp;{' '}
                  <span className="font-bold text-[#FF0055]">Sudden-Death Overtime</span>.
                </p>
              </>
            ) : activeMode === 'skyking' ? (
              <>
                <p>
                  <span className="font-bold text-[#FF0055]">Neon Zone Control:</span> Hold the glowing
                  capture ring (+15 pts/s solo, +7 contested) — first to{' '}
                  <span className="font-bold text-[#FCEE0A]">100 PTS</span> wins!
                </p>
                <p>
                  <span className="font-bold text-[#00F0FF]">20s Zone Shifts:</span> Watch for the yellow
                  ghost beacon 4.5s early to pre-rotate before rivals!
                </p>
                <p>
                  <span className="font-bold text-[#FCEE0A]">Crown Hunt &amp; Respawns:</span> Fast 2.5s
                  respawns with spawn shield — Ring Out the Crown Leader for{' '}
                  <span className="font-bold text-[#39FF14]">+18 REGICIDE</span>!
                </p>
              </>
            ) : (
              <>
                <p>
                  <span className="font-bold text-[#FCEE0A]">Dynamic Hex Arena:</span> Auto-scales from
                  6-ring Duels to 11-ring 10P Battles with strict no-respawn stakes.
                </p>
                <p>
                  <span className="font-bold text-[#00F0FF]">Clutch Edge Save:</span> Knocked off the rim?
                  Tap <span className="font-bold text-[#00F0FF]">SPACE</span> to fire emergency thrusters back!
                </p>
                <p>
                  Mid-round <span className="font-bold text-[#FF0055]">Jump Pads, Speed Rings &amp; Pillars</span>{' '}
                  plus <span className="font-bold text-[#39FF14]">Repair Orbs</span> &amp; 5 combat relics!
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Footer note */}
      {touch ? (
        <div className="shrink-0 pb-1 text-center text-[11px] leading-relaxed text-white/65">
          <span className="font-bold text-[#00F0FF]">Left thumb:</span> steer &amp; thrust ·{' '}
          <span className="font-bold text-[#FCEE0A]">BOOST:</span> hold ·{' '}
          <span className="font-bold text-[#FF0055]">POWER:</span> tap.
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between text-[11px] font-bold tracking-wider text-white/75 uppercase">
          <span className="cyber-cut-sm border border-[#00F0FF]/25 bg-[#07070D]/80 px-3 py-1 backdrop-blur-sm">
            WebRTC P2P // 14 Relays // Auto Host Migration
          </span>
          <span className="cyber-cut-sm hidden border border-[#FCEE0A]/25 bg-[#07070D]/80 px-3 py-1 backdrop-blur-sm sm:inline">
            Press <span className="font-mono text-[#FCEE0A]">M</span> to mute audio
          </span>
        </div>
      )}
    </div>
  );
};
