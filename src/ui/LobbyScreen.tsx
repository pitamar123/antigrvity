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
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { computeSkycrashScaling, MAX_PLAYERS, NEON_COLORS } from '../game/constants';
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
}) => {
  const [copied, setCopied] = useState(false);
  const canFullscreen =
    touch && typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen);

  const activeMode: GameMode = roomStatus.connected ? roomStatus.selectedMode : selectedMode;
  const activeDuration: SkyballDurationMin = roomStatus.connected
    ? roomStatus.skyballDurationMin
    : skyballDurationMin;
  const canPickMode = !roomStatus.connected || roomStatus.isHost;
  const previewScaling = computeSkycrashScaling(
    roomStatus.connected ? Math.max(2, roomStatus.players.length) : soloSkycrashCount
  );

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
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#111622]/65 px-3 py-1 text-[10px] font-medium tracking-wider text-amber-300 uppercase backdrop-blur-md sm:text-xs [@media(max-height:500px)]:hidden">
            <Sparkles className="h-3.5 w-3.5" />
            2 Full 3D Games · 5 Worlds · Serverless P2P
          </div>
          <div className="relative mt-1.5 inline-block [@media(max-height:500px)]:mt-0">
            <div className="pointer-events-none absolute -inset-x-4 -inset-y-2 rounded-2xl bg-[radial-gradient(ellipse_at_center,rgba(12,16,26,0.72)_0%,rgba(12,16,26,0)_74%)]" />
            <h1 className="font-display relative bg-gradient-to-r from-amber-200 via-amber-50 to-amber-300 bg-clip-text text-3xl font-black tracking-wider text-transparent [filter:drop-shadow(0_3px_10px_rgba(8,10,18,0.96))] sm:text-5xl [@media(max-height:500px)]:text-2xl">
              SKYCRASH
            </h1>
          </div>
          <p className="mt-1.5 inline-block rounded-lg border border-white/10 bg-[#111622]/70 px-2.5 py-1 text-xs font-medium text-amber-50/90 backdrop-blur-md sm:text-sm [@media(max-height:500px)]:hidden">
            Play Arena Knockout or <span className="font-bold text-cyan-300">SKYBALL Rocket Soccer</span> across 5 shifting sky worlds.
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
            className="flex items-center rounded-xl border border-white/15 bg-[#111622]/74 p-1 backdrop-blur-md"
          >
            {QUALITY_OPTIONS.map((opt) => {
              const active = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityChange(opt.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold tracking-wider uppercase transition ${
                    active
                      ? 'bg-amber-400/25 text-amber-200 shadow-sm'
                      : 'text-white/55 hover:text-white/85'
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
            className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold backdrop-blur-md transition active:scale-95 ${
              showFps
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                : 'border-white/15 bg-[#111622]/72 text-white/75 hover:border-white/30'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="font-mono">{showFps ? `${fps} FPS` : 'FPS'}</span>
          </button>

          {canFullscreen && (
            <button
              type="button"
              onClick={handleFullscreen}
              title="Toggle fullscreen"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#111622]/70 text-white/90 backdrop-blur-md transition hover:border-cyan-400/50 active:scale-95"
            >
              <Maximize className="h-5 w-5 text-cyan-300" />
            </button>
          )}
          <button
            onClick={onToggleMute}
            title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#111622]/70 text-white/90 backdrop-blur-md transition hover:border-cyan-400/50 hover:bg-[#1c2436]/85 active:scale-95"
          >
            {muted ? <VolumeX className="h-5 w-5 text-rose-400" /> : <Volume2 className="h-5 w-5 text-cyan-300" />}
          </button>
        </div>
      </div>

      {/* Main Floating Control Deck */}
      <div className="my-auto flex shrink-0 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/15 bg-[#111622]/80 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-6">
          {/* Game Mode Switcher (SKYCRASH vs SKYBALL) */}
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-white/65 uppercase">
                Game Mode
              </span>
              {roomStatus.connected && !roomStatus.isHost && (
                <span className="text-[10px] font-semibold text-amber-200/80">Selected by Host</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canPickMode}
                onClick={() => onSelectMode('skycrash')}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
                  activeMode === 'skycrash'
                    ? 'border-amber-300/75 bg-amber-400/18 shadow-[0_0_18px_rgba(255,196,46,0.22)]'
                    : 'border-white/12 bg-white/5 hover:border-white/30'
                } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                  <Flame className="h-3.5 w-3.5 text-amber-300" />
                  SKYCRASH
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-white/60">
                  Arena Knockout
                </div>
              </button>

              <button
                type="button"
                disabled={!canPickMode}
                onClick={() => onSelectMode('skyball')}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
                  activeMode === 'skyball'
                    ? 'border-cyan-300/75 bg-cyan-400/18 shadow-[0_0_18px_rgba(0,229,255,0.25)]'
                    : 'border-white/12 bg-white/5 hover:border-white/30'
                } ${!canPickMode ? 'cursor-default opacity-85' : ''}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                  <Trophy className="h-3.5 w-3.5 text-cyan-300" />
                  SKYBALL
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-white/60">
                  1.5× Rocket Soccer
                </div>
              </button>
            </div>

            {/* SKYCRASH Dynamic Scaling Preview (with Solo 2P/5P/8P/10P selector!) */}
            {activeMode === 'skycrash' && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/8 px-3 py-1.5">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold tracking-wider text-amber-200 uppercase">
                    {previewScaling.tierLabel} · {previewScaling.arenaRings} Rings
                  </div>
                  <div className="text-[10px] text-white/60">
                    {roomStatus.connected
                      ? `Auto-scaled for ${roomStatus.players.length} pilot${roomStatus.players.length === 1 ? '' : 's'}`
                      : `${previewScaling.tileCount} tiles · Auto-scales by pilots`}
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
                          className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold transition ${
                            active
                              ? 'border-amber-300/80 bg-amber-400/28 text-white'
                              : 'border-white/12 bg-white/6 text-white/60 hover:text-white'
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
              <div className="mt-2.5 flex items-center justify-between rounded-xl border border-cyan-400/25 bg-cyan-500/8 px-3 py-1.5">
                <span className="text-[11px] font-bold tracking-wider text-cyan-200/90 uppercase">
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
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                          selected
                            ? 'border-cyan-300/80 bg-cyan-400/28 text-white shadow-sm'
                            : 'border-white/12 bg-white/6 text-white/60 hover:text-white'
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
              <label className="mb-1.5 block text-xs font-semibold tracking-wider text-white/70 uppercase">
                Pilot Nickname
              </label>
              <input
                type="text"
                maxLength={16}
                value={nickname}
                onChange={(e) => onNicknameChange(e.target.value)}
                placeholder="Enter callsign..."
                className="w-full rounded-xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-sm font-medium text-white placeholder-white/40 outline-none transition focus:border-cyan-400/70 focus:bg-white/12"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-white/70 uppercase">
                  Hover-Craft Finish
                </span>
                <span className="text-xs font-medium text-white/60">
                  {NEON_COLORS.find((c) => c.hex.toLowerCase() === color.toLowerCase())?.name ?? 'Custom'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {NEON_COLORS.map((swatch) => {
                  const selected = swatch.hex.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onColorChange(swatch.hex)}
                      title={swatch.name}
                      className={`group relative flex h-8 items-center justify-center rounded-xl border transition ${
                        selected
                          ? 'scale-105 border-white shadow-[0_0_16px_rgba(255,255,255,0.45)]'
                          : 'border-white/15 hover:scale-105 hover:border-white/40'
                      }`}
                      style={{
                        backgroundColor: `${swatch.hex}28`,
                      }}
                    >
                      <span
                        className="h-4 w-4 rounded-full shadow-sm"
                        style={{
                          backgroundColor: swatch.hex,
                          boxShadow: `0 0 12px ${swatch.hex}`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="my-4 h-px bg-white/10" />

          {/* Reconnecting / Host Migrated / Error Banners */}
          {roomStatus.reconnecting && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
              Reconnecting to room relays…
            </div>
          )}
          {roomStatus.hostMigratedNotice && (
            <div className="mb-3 rounded-xl border border-cyan-400/40 bg-cyan-500/18 px-3.5 py-2 text-xs font-semibold text-cyan-100">
              {roomStatus.hostMigratedNotice}
            </div>
          )}
          {roomStatus.error && (
            <div className="mb-3 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3.5 py-2.5 text-xs leading-relaxed font-medium text-rose-100">
              {roomStatus.error}
            </div>
          )}

          {/* State 1: Idle -> Create / Join / Solo */}
          {roomStatus.status === 'idle' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onCreateRoom}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(0,245,255,0.35)] transition hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 stroke-[2.6]" />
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
                  <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-300">
                    <Zap className="h-3.5 w-3.5" />
                    Invite link detected — tap Join to enter room {joinCodeInput}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={4}
                    value={joinCodeInput}
                    onChange={(e) => onJoinCodeInputChange(normalizeRoomCode(e.target.value))}
                    placeholder="ROOM CODE (e.g. K9XP)"
                    className="font-display w-full rounded-xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-center text-sm font-bold tracking-[0.22em] text-white uppercase placeholder:font-sans placeholder:text-xs placeholder:tracking-normal placeholder:text-white/40 outline-none transition focus:border-amber-400/70 focus:bg-white/12"
                  />
                  <button
                    type="submit"
                    disabled={joinCodeInput.length !== 4}
                    className="shrink-0 rounded-xl border border-amber-300/40 bg-amber-400/20 px-5 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-400/30 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Join
                  </button>
                </div>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 text-[11px] font-semibold tracking-widest text-white/45 uppercase">
                  or play solo vs bots
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                type="button"
                onClick={() => onStartSoloMode(activeMode)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold text-white transition active:scale-[0.98] ${
                  activeMode === 'skyball'
                    ? 'border-cyan-400/45 bg-gradient-to-r from-cyan-500/28 to-orange-500/28 hover:border-cyan-300/70'
                    : 'border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-500/25 to-orange-500/25 hover:border-fuchsia-300/60'
                }`}
              >
                <Bot className="h-4 w-4 text-cyan-300" />
                {activeMode === 'skyball'
                  ? 'Solo SKYBALL — 3v3 Rocket Soccer'
                  : `Solo SKYCRASH — ${soloSkycrashCount} Pilots · ${previewScaling.tierLabel}`}
              </button>
            </div>
          )}

          {/* State 2: Connecting / Searching for Room */}
          {isSearching && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                    <div>
                      <div className="text-xs font-bold tracking-wider text-amber-200 uppercase">
                        {roomStatus.status === 'connecting'
                          ? 'Connecting to relays…'
                          : roomStatus.searchTimedOut
                            ? `Still searching for ${roomStatus.roomCode}`
                            : `Searching for room ${roomStatus.roomCode}…`}
                      </div>
                      <div className="mt-0.5 text-[11px] text-white/65">
                        {roomStatus.isCreator
                          ? 'Opening room and calibrating clock…'
                          : `Waiting for host response (${roomStatus.searchElapsedSec}s)`}
                      </div>
                    </div>
                  </div>
                  <span className="font-display rounded-lg bg-white/10 px-2.5 py-1 text-sm font-black tracking-[0.18em] text-white">
                    {roomStatus.roomCode}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                      relaysOk
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {relaysOk ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    Relays: {roomStatus.relaysConnected}/{roomStatus.relaysTotal}
                  </span>
                  {roomStatus.peerFailures > 0 && (
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-semibold text-rose-200">
                      NAT retries: {roomStatus.peerFailures}
                    </span>
                  )}
                  {roomStatus.clockSkewCorrectedMs !== 0 && (
                    <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 font-semibold text-cyan-200">
                      Clock auto-synced
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onRetryJoin}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-400/20 px-4 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/30 active:scale-[0.98]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Now
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-bold text-white/80 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.98]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* State 3: Connected Room Lobby */}
          {roomStatus.connected && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-cyan-200/80 uppercase">
                      Room Code
                    </span>
                    <span
                      title="Connected signaling relays"
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        relaysOk
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {relaysOk ? <Wifi className="h-2.5 w-2.5" /> : <WifiOff className="h-2.5 w-2.5" />}
                      {roomStatus.relaysConnected}/{roomStatus.relaysTotal}
                    </span>
                  </div>
                  <div className="font-display text-2xl font-black tracking-[0.2em] text-white">
                    {roomStatus.roomCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/40 bg-cyan-400/20 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/30 active:scale-95"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied!' : 'Copy Invite'}
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    title="Leave room"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white/75 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Team Balance Header + Swap Team button (when SKYBALL selected) */}
              {activeMode === 'skyball' && (
                <div className="flex items-center justify-between rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="text-cyan-300">Cyan ({cyanPlayers.length})</span>
                    <span className="text-white/30">vs</span>
                    <span className="text-orange-300">Orange ({orangePlayers.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={onSwapTeam}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white transition hover:border-cyan-300/50 hover:bg-white/16 active:scale-95"
                  >
                    <ArrowLeftRight className="h-3 w-3 text-cyan-300" />
                    Swap Team
                  </button>
                </div>
              )}

              {/* Connected Players Roster */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-white/70">
                  <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
                    <Users className="h-3.5 w-3.5 text-cyan-300" />
                    Connected Pilots
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/85">
                    {roomStatus.players.length} / {MAX_PLAYERS}
                  </span>
                </div>

                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {roomStatus.players.map((p) => {
                    const isSelf = p.id === roomStatus.selfId;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/6 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{
                              backgroundColor: p.color,
                              boxShadow: `0 0 10px ${p.color}`,
                            }}
                          />
                          <span className="truncate font-semibold text-white">{p.nickname}</span>
                          {isSelf && (
                            <span className="rounded bg-white/12 px-1.5 py-0.5 text-[10px] font-semibold text-white/70">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {activeMode === 'skyball' && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                p.team === 'orange'
                                  ? 'border-orange-400/45 bg-orange-500/20 text-orange-200'
                                  : 'border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
                              }`}
                            >
                              {p.team}
                            </span>
                          )}
                          {p.isHost && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-200 uppercase">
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
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(0,255,166,0.35)] transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <Play className="h-4 w-4 fill-slate-950" />
                    Start {activeMode === 'skyball' ? 'SKYBALL Match' : 'SKYCRASH Match'}
                  </button>
                  {roomStatus.players.length < 2 && (
                    <p className="text-center text-[11px] text-white/55">
                      Share the invite link or room code — auto host migration keeps rooms alive!
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-center text-xs font-medium text-white/75">
                  Waiting for the <span className="font-bold text-amber-300">Host</span> to start{' '}
                  <span className="font-bold text-white">
                    {activeMode === 'skyball' ? 'SKYBALL' : 'SKYCRASH'}
                  </span>
                  …
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right-side compact How-to-Play floating card (desktop) */}
        <div className="pointer-events-auto hidden max-w-xs rounded-2xl border border-white/12 bg-[#111622]/64 p-4 text-xs text-white/80 backdrop-blur-md lg:block">
          <div className="font-display mb-2.5 text-xs font-bold tracking-wider text-amber-300 uppercase">
            {activeMode === 'skyball' ? 'SKYBALL Rocket Soccer' : 'SKYCRASH Arena Rules'}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Steer &amp; Thrust</span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">WASD / Arrows</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">
                {activeMode === 'skyball' ? 'Boost (2× Quick Flip)' : 'Boost & Edge Save'}
              </span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-cyan-200">SPACE</span>
            </div>
            {activeMode === 'skyball' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-white/65">Ball-Cam / Quick Flip</span>
                <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-amber-200">C / Q</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Trigger Power-Up</span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-amber-200">SHIFT / E</span>
            </div>
          </div>
          <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/65">
            {activeMode === 'skyball' ? (
              <>
                <p>
                  <span className="font-semibold text-white">50% Bigger Stadium:</span> Smooth curved
                  walls, 14 respawning boost pads &amp; smart Goalie / Mid / Striker bots!
                </p>
                <p>
                  <span className="font-semibold text-amber-300">Quick Flip Power-Strike:</span> Double-tap{' '}
                  <span className="font-semibold text-cyan-300">SPACE</span> or press{' '}
                  <span className="font-semibold text-amber-200">Q</span> for booming aerial shots &amp; saves.
                </p>
                <p>
                  5m / 7m regulation, 2s slow-mo goal replays &amp;{' '}
                  <span className="font-semibold text-amber-300">Sudden-Death Overtime</span>.
                </p>
              </>
            ) : (
              <>
                <p>
                  <span className="font-semibold text-white">Massive 331-Tile Arena:</span> 4-stage
                  cracking floors, Hull Stability scaling &amp; strict last-craft-standing stakes.
                </p>
                <p>
                  <span className="font-semibold text-cyan-300">Clutch Edge Save:</span> Knocked off the rim?
                  Tap <span className="font-semibold text-cyan-300">SPACE</span> to fire emergency thrusters back!
                </p>
                <p>
                  Mid-round <span className="font-semibold text-amber-300">Jump Pads, Speed Rings &amp; Pillars</span>{' '}
                  plus <span className="font-semibold text-emerald-300">Repair Orbs</span> &amp; 5 combat relics!
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Footer note */}
      {touch ? (
        <div className="shrink-0 pb-1 text-center text-[11px] leading-relaxed text-white/60">
          <span className="font-semibold text-cyan-200">Left thumb:</span> steer &amp; thrust ·{' '}
          <span className="font-semibold text-cyan-200">BOOST:</span> hold ·{' '}
          <span className="font-semibold text-amber-200">POWER:</span> tap.
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between text-[11px] font-medium text-white/85">
          <span className="rounded-md bg-[#111622]/60 px-2.5 py-1 backdrop-blur-sm">
            Hardened WebRTC P2P · 14 relays · Auto host migration &amp; reconnect
          </span>
          <span className="hidden rounded-md bg-[#111622]/60 px-2.5 py-1 backdrop-blur-sm sm:inline">
            Press M anytime to mute audio
          </span>
        </div>
      )}
    </div>
  );
};
