import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Maximize,
  Play,
  Plus,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { MAX_PLAYERS, NEON_COLORS } from '../game/constants';
import { buildInviteLink, normalizeRoomCode } from '../net/room';
import type { RoomStatusSnapshot } from '../types/net';

interface LobbyScreenProps {
  nickname: string;
  color: string;
  joinCodeInput: string;
  invitedFromUrl: boolean;
  roomStatus: RoomStatusSnapshot;
  muted: boolean;
  touch: boolean;
  onNicknameChange: (name: string) => void;
  onColorChange: (hex: string) => void;
  onJoinCodeInputChange: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartMultiplayerMatch: () => void;
  onStartSoloMode: () => void;
  onToggleMute: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  nickname,
  color,
  joinCodeInput,
  invitedFromUrl,
  roomStatus,
  muted,
  touch,
  onNicknameChange,
  onColorChange,
  onJoinCodeInputChange,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartMultiplayerMatch,
  onStartSoloMode,
  onToggleMute,
}) => {
  const [copied, setCopied] = useState(false);
  const canFullscreen =
    touch && typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen);

  const handleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen();
      // Best effort: landscape gives the best view for gameplay (not supported everywhere)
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

  return (
    <div className="safe-pad pointer-events-auto fixed inset-0 z-20 flex flex-col gap-3 overflow-y-auto overscroll-contain md:p-8" style={{ touchAction: 'pan-y' }}>
      {/* Top Brand Header */}
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="pointer-events-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#120b28]/65 px-3 py-1 text-[10px] font-medium tracking-wider text-amber-300 uppercase backdrop-blur-md sm:text-xs [@media(max-height:500px)]:hidden">
            <Sparkles className="h-3.5 w-3.5" />
            Serverless 3D P2P Arena
          </div>
          <h1 className="font-display mt-2 bg-gradient-to-r from-cyan-300 via-white to-amber-300 bg-clip-text text-3xl font-black tracking-wider text-transparent drop-shadow-[0_4px_24px_rgba(0,245,255,0.35)] sm:text-5xl [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:text-2xl">
            SKYCRASH
          </h1>
          <p className="mt-1 text-xs text-white/75 sm:text-sm [@media(max-height:500px)]:hidden">
            Boost, bump &amp; blast rivals off the crumbling sky arena.
          </p>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {canFullscreen && (
            <button
              type="button"
              onClick={handleFullscreen}
              title="Toggle fullscreen"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#120b28]/70 text-white/90 backdrop-blur-md transition hover:border-cyan-400/50 active:scale-95"
            >
              <Maximize className="h-5 w-5 text-cyan-300" />
            </button>
          )}
          <button
            onClick={onToggleMute}
            title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#120b28]/70 text-white/90 backdrop-blur-md transition hover:border-cyan-400/50 hover:bg-[#1c133b]/85 active:scale-95"
          >
            {muted ? <VolumeX className="h-5 w-5 text-rose-400" /> : <Volume2 className="h-5 w-5 text-cyan-300" />}
          </button>
        </div>
      </div>

      {/* Main Floating Control Deck (left-aligned on desktop so center 3D craft shines) */}
      <div className="my-auto flex shrink-0 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/15 bg-[#120b28]/78 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-6">
          {/* Pilot Identity */}
          <div className="space-y-4">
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
                  Hover-Craft Neon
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
                      className={`group relative flex h-9 items-center justify-center rounded-xl border transition ${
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

          <div className="my-5 h-px bg-white/10" />

          {/* Error Banner */}
          {roomStatus.error && (
            <div className="mb-4 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {roomStatus.error}
            </div>
          )}

          {/* Not Connected: Create / Join / Solo */}
          {!roomStatus.connected ? (
            <div className="space-y-3.5">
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
                    Invite link detected — click Join to enter room {joinCodeInput}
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

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 text-[11px] font-semibold tracking-widest text-white/45 uppercase">
                  or play instantly
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                type="button"
                onClick={onStartSoloMode}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-500/25 to-orange-500/25 px-4 py-3 text-sm font-bold text-white transition hover:border-fuchsia-300/60 hover:from-fuchsia-500/35 hover:to-orange-500/35 active:scale-[0.98]"
              >
                <Bot className="h-4 w-4 text-fuchsia-300" />
                Solo Practice / Bot Mode (6 Crafts)
              </button>
            </div>
          ) : (
            /* Connected Room Lobby */
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-3">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-cyan-200/80 uppercase">
                    Room Code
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
                    {copied ? 'Copied!' : 'Copy Invite Link'}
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

                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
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
                        {p.isHost && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-200 uppercase">
                            <Crown className="h-3 w-3" />
                            Host
                          </span>
                        )}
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
                    Start Match
                  </button>
                  {roomStatus.players.length < 2 && (
                    <p className="text-center text-[11px] text-white/55">
                      Share the invite link so friends can join — or start now to test the arena.
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-center text-xs font-medium text-white/75">
                  Waiting for the <span className="font-bold text-amber-300">Host</span> to start the match…
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right-side compact How-to-Play floating card (desktop) */}
        <div className="pointer-events-auto hidden max-w-xs rounded-2xl border border-white/12 bg-[#120b28]/60 p-4 text-xs text-white/80 backdrop-blur-md lg:block">
          <div className="font-display mb-2.5 text-xs font-bold tracking-wider text-amber-300 uppercase">
            Flight Controls
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Steer &amp; Thrust</span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">WASD / Arrows</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Ram Boost</span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-cyan-200">SPACE</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white/65">Trigger Power-Up</span>
              <span className="rounded bg-white/12 px-2 py-0.5 font-mono text-[11px] text-amber-200">SHIFT / E</span>
            </div>
          </div>
          <div className="mt-3.5 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/65">
            Outer hex tiles flash <span className="font-semibold text-amber-300">amber/red</span> and collapse into the clouds. Grab glowing orbs for{' '}
            <span className="text-cyan-300">Shockwave</span>,{' '}
            <span className="text-amber-300">Super Boost</span>, or{' '}
            <span className="text-emerald-300">Shield</span>!
          </div>
        </div>
      </div>

      {/* Footer note */}
      {touch ? (
        <div className="shrink-0 pb-1 text-center text-[11px] leading-relaxed text-white/60">
          <span className="font-semibold text-cyan-200">Left thumb:</span> steer &amp; thrust ·{' '}
          <span className="font-semibold text-cyan-200">BOOST:</span> hold ·{' '}
          <span className="font-semibold text-amber-200">POWER:</span> tap. Landscape works best.
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between text-[11px] text-white/45">
          <span>Zero-server WebRTC P2P via Trystero</span>
          <span className="hidden sm:inline">Press M anytime to mute audio</span>
        </div>
      )}
    </div>
  );
};
