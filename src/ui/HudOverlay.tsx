import React from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  Flame,
  Gauge,
  Globe,
  HeartPulse,
  Loader2,
  LogOut,
  Magnet,
  Navigation,
  Shield,
  ShieldPlus,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { POWERUP_META, TEAM_COLORS } from '../game/constants';
import { getDamageColor } from '../game/craft';
import type { ConnectionQuality, HudSnapshot, PowerUpType, QualityTier } from '../types/game';
import { ConnectionBadge } from './ConnectionBadge';

interface HudOverlayProps {
  hud: HudSnapshot;
  modeLabel: string;
  isMultiplayer: boolean;
  isHost: boolean;
  pingMs: number | null;
  connectionQuality: ConnectionQuality;
  reconnecting: boolean;
  hostMigratedNotice: string | null;
  muted: boolean;
  touch: boolean;
  quality: QualityTier;
  showFps: boolean;
  onToggleMute: () => void;
  onToggleBallCam: () => void;
  onCycleQuality: () => void;
  onToggleFps: () => void;
  onSpectatorPrev: () => void;
  onSpectatorNext: () => void;
  onSpectatorOverview: () => void;
  onExitMatch: () => void;
}

function PowerUpIcon({ type, className }: { type: PowerUpType; className?: string }) {
  if (type === 'shockwave') return <Waves className={className} />;
  if (type === 'super_boost') return <Flame className={className} />;
  if (type === 'heavy_armor') return <ShieldPlus className={className} />;
  if (type === 'anchor') return <Magnet className={className} />;
  if (type === 'repair') return <HeartPulse className={className} />;
  return <Shield className={className} />;
}

const QUALITY_SHORT: Record<QualityTier, string> = {
  low: 'LOW',
  medium: 'MED',
  high: 'HIGH',
};

function formatClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  modeLabel,
  isMultiplayer,
  isHost,
  pingMs,
  connectionQuality,
  reconnecting,
  hostMigratedNotice,
  muted,
  touch,
  quality,
  showFps,
  onToggleMute,
  onToggleBallCam,
  onCycleQuality,
  onToggleFps,
  onSpectatorPrev,
  onSpectatorNext,
  onSpectatorOverview,
  onExitMatch,
}) => {
  const isSkyball = hud.gameMode === 'skyball';
  const heldMeta = hud.heldPowerUp ? POWERUP_META[hud.heldPowerUp] : null;
  const dmgColor = getDamageColor(hud.damage);
  const stabilityColor =
    hud.stability >= 65 ? '#34d399' : hud.stability >= 35 ? '#fbbf24' : '#fb7185';
  const dangerDamage = !isSkyball && hud.damage >= 100;
  const fpsColor =
    hud.fps >= 50 ? 'text-emerald-300' : hud.fps >= 30 ? 'text-amber-300' : 'text-rose-300';
  const hasAnyActiveBuff =
    hud.superBoostRemaining > 0 ||
    hud.shieldRemaining > 0 ||
    hud.heavyArmorRemaining > 0 ||
    hud.anchorRemaining > 0;

  // Off-screen directional ball arrow screen-edge position
  const indicatorAngleDeg = (hud.ballIndicator.angleRad * 180) / Math.PI + 90;
  const indicatorLeftPct = 50 + Math.cos(hud.ballIndicator.angleRad) * 41;
  const indicatorTopPct = 50 + Math.sin(hud.ballIndicator.angleRad) * 37;

  return (
    <div className="safe-pad pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Alive Count / Ball-Cam Toggle / Map + Phase Badge / Mobile Damage % / Optional FPS */}
        <div className="flex flex-wrap items-center gap-2">
          {!isSkyball ? (
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#111622]/76 px-3 py-2 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
              <Users className="h-4 w-4 text-cyan-300" />
              <div className="font-display text-sm font-bold text-white">
                {hud.aliveCount}
                <span className="text-white/45"> / {hud.totalCount}</span>
              </div>
              <span className="hidden text-[11px] font-semibold tracking-wider text-white/60 uppercase sm:inline">
                Alive
              </span>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-center gap-1.5">
              <div className="flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-[#111622]/78 px-3 py-2 backdrop-blur-md">
                <Trophy className="h-4 w-4 text-cyan-300" />
                <span className="font-display text-xs font-extrabold tracking-wider text-white uppercase">
                  SKYBALL
                </span>
              </div>
              {hud.localAlive && (
                <button
                  type="button"
                  onClick={onToggleBallCam}
                  title="Toggle Ball-Cam (C or Tab)"
                  className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-extrabold tracking-wider uppercase backdrop-blur-md transition active:scale-95 ${
                    hud.ballCamEnabled
                      ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-100 shadow-[0_0_14px_rgba(0,229,255,0.28)]'
                      : 'border-white/15 bg-[#111622]/78 text-white/65 hover:border-white/35'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>{hud.ballCamEnabled ? 'BALL CAM' : 'CAR CAM'}</span>
                  {!touch && <span className="font-mono text-[10px] opacity-70">[C]</span>}
                </button>
              )}
            </div>
          )}

          {/* Mobile Stability + Damage Pill (SKYCRASH only) */}
          {!isSkyball && touch && hud.localAlive && (
            <div
              className={`flex items-baseline gap-1.5 rounded-xl border bg-[#111622]/82 px-3 py-1.5 backdrop-blur-md ${
                dangerDamage
                  ? 'animate-pulse border-rose-400/70 shadow-[0_0_16px_rgba(255,51,85,0.45)]'
                  : 'border-white/15'
              }`}
            >
              <span className="font-display text-base font-black leading-none" style={{ color: stabilityColor }}>
                {hud.stability}%
              </span>
              <span className="text-[9px] font-bold tracking-wider text-white/50 uppercase">HULL</span>
              <span className="text-white/25">·</span>
              <span className="font-display text-base font-black leading-none" style={{ color: dmgColor }}>
                {hud.damage}%
              </span>
              <span className="text-[9px] font-bold tracking-wider text-white/50 uppercase">KB</span>
            </div>
          )}

          {/* Map & Phase Indicator */}
          <div
            className={`hidden items-center gap-2 rounded-xl border border-white/12 bg-[#111622]/70 px-3 py-2 text-xs backdrop-blur-md ${
              isSkyball ? '2xl:flex' : 'sm:flex'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: hud.mapBadgeColor,
                boxShadow: `0 0 8px ${hud.mapBadgeColor}`,
              }}
            />
            <span className="font-bold tracking-wide text-white">{hud.mapName}</span>
            {!isSkyball && (
              <>
                <span className="text-white/30">·</span>
                <span
                  className={`font-semibold tracking-wider uppercase ${
                    hud.shrinkPhaseLabel === 'Sudden Death!' ? 'text-rose-300' : 'text-amber-200/90'
                  }`}
                >
                  {hud.shrinkPhaseLabel}
                </span>
                <span className="hidden text-white/30 lg:inline">·</span>
                <span className="hidden text-[11px] font-medium text-white/55 lg:inline">{modeLabel}</span>
              </>
            )}
          </div>

          {/* Active Tactical Arena Event Badge (SKYCRASH) */}
          {!isSkyball && hud.activeArenaEventLabel && (
            <div
              className="flex items-center gap-1.5 rounded-xl border bg-[#111622]/82 px-3 py-2 text-[11px] font-extrabold tracking-wider uppercase backdrop-blur-md"
              style={{
                borderColor: `${hud.activeArenaEventColor ?? '#22d3ee'}88`,
                color: hud.activeArenaEventColor ?? '#22d3ee',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{hud.activeArenaEventLabel}</span>
            </div>
          )}

          {/* Optional Live FPS Counter */}
          {showFps && (
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111622]/78 px-2.5 py-2 font-mono text-xs font-bold backdrop-blur-md">
              <Activity className={`h-3.5 w-3.5 ${fpsColor}`} />
              <span className={fpsColor}>{hud.fps} FPS</span>
            </div>
          )}
        </div>

        {/* Top-Right: Live Ping / Quality / FPS / Audio / Exit Controls + Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {isMultiplayer && (
              <ConnectionBadge
                pingMs={pingMs}
                quality={connectionQuality}
                reconnecting={reconnecting}
                isHost={isHost}
                compact
              />
            )}
            <button
              type="button"
              onClick={onCycleQuality}
              title={`Graphics Quality: ${QUALITY_SHORT[quality]} (click to cycle)`}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-[#111622]/75 px-2.5 text-[11px] font-bold tracking-wider text-white/85 backdrop-blur-md transition hover:border-cyan-400/50 active:scale-95 sm:h-9"
            >
              <Gauge className="h-3.5 w-3.5 text-amber-300" />
              <span>{QUALITY_SHORT[quality]}</span>
            </button>
            <button
              type="button"
              onClick={onToggleFps}
              title={showFps ? 'Hide FPS Counter' : 'Show FPS Counter'}
              className={`flex h-11 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold tracking-wider backdrop-blur-md transition active:scale-95 sm:h-9 ${
                showFps
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-[#111622]/75 text-white/70 hover:border-white/30'
              }`}
            >
              <span>FPS</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute (M)' : 'Mute (M)'}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#111622]/75 text-white/85 backdrop-blur-md transition hover:border-cyan-400/50 active:scale-95 sm:h-9 sm:w-9"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-cyan-300" />}
            </button>
            <button
              type="button"
              onClick={onExitMatch}
              title="Exit to Lobby"
              className="flex h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-[#111622]/75 px-3 text-xs font-semibold text-white/80 backdrop-blur-md transition hover:border-rose-400/50 hover:text-rose-200 active:scale-95 sm:h-9"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>

          {/* Kill / Elimination Feed (SKYCRASH) */}
          {!isSkyball && (
            <div className="mt-6 flex flex-col items-end gap-1 sm:mt-0 sm:gap-1.5">
              {hud.killFeed.map((evt) => (
                <div
                  key={evt.id}
                  className="animate-slide-in flex max-w-[58vw] items-center gap-1.5 rounded-lg border border-white/10 bg-[#111622]/75 px-2.5 py-1 text-[11px] backdrop-blur-md sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  {evt.killerName ? (
                    <>
                      <span className="font-bold" style={{ color: evt.killerColor ?? '#fff' }}>
                        {evt.killerName}
                      </span>
                      <span className="text-white/55">blasted</span>
                      <span className="font-bold" style={{ color: evt.victimColor }}>
                        {evt.victimName}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-bold" style={{ color: evt.victimColor }}>
                        {evt.victimName}
                      </span>
                      <span className="text-white/55">dropped into the abyss</span>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top-Center Broadcast Scoreboard (SKYBALL) */}
      {isSkyball && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 sm:top-4">
          <div className="flex items-center overflow-hidden rounded-2xl border border-white/18 bg-[#0c111e]/86 shadow-[0_12px_36px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            <div className="flex items-center gap-2 border-r border-white/10 bg-cyan-500/20 px-3.5 py-1.5 sm:px-5 sm:py-2">
              <span className="hidden text-[11px] font-extrabold tracking-widest text-cyan-200 uppercase sm:inline">
                CYAN
              </span>
              <span className="font-display text-xl font-black text-cyan-200 sm:text-2xl">
                {hud.skyballScoreCyan}
              </span>
            </div>

            <div className="px-3.5 py-1.5 text-center sm:px-5 sm:py-2">
              {hud.skyballOvertime ? (
                <div className="animate-pulse font-display text-xs font-black tracking-widest text-amber-300 uppercase sm:text-sm">
                  OVERTIME
                </div>
              ) : (
                <div
                  className={`font-display text-base font-black tracking-wider sm:text-lg ${
                    hud.skyballTimeRemaining <= 15 ? 'animate-pulse text-rose-300' : 'text-white'
                  }`}
                >
                  {formatClock(hud.skyballTimeRemaining)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-l border-white/10 bg-orange-500/20 px-3.5 py-1.5 sm:px-5 sm:py-2">
              <span className="font-display text-xl font-black text-orange-200 sm:text-2xl">
                {hud.skyballScoreOrange}
              </span>
              <span className="hidden text-[11px] font-extrabold tracking-widest text-orange-200 uppercase sm:inline">
                ORANGE
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Off-Screen Directional Ball Arrow (SKYBALL) */}
      {isSkyball && hud.ballIndicator.visible && hud.phase === 'playing' && hud.localAlive && (
        <div
          className="pointer-events-none fixed z-25 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${indicatorLeftPct}%`,
            top: `${indicatorTopPct}%`,
          }}
        >
          <div className="flex flex-col items-center gap-0.5 rounded-full border border-cyan-300/75 bg-[#0c1424]/85 px-2.5 py-1.5 shadow-[0_0_20px_rgba(0,229,255,0.45)] backdrop-blur-md">
            <Navigation
              className="h-5 w-5 fill-cyan-300 text-cyan-200"
              style={{ transform: `rotate(${indicatorAngleDeg}deg)` }}
            />
            <span className="font-mono text-[10px] font-black text-white">
              {hud.ballIndicator.distance}m
            </span>
          </div>
        </div>
      )}

      {/* Reconnecting / Host Migration Notices */}
      {(reconnecting || hostMigratedNotice) && (
        <div className="fixed top-[4.6rem] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-16">
          {reconnecting && (
            <div className="flex items-center gap-2 rounded-full border border-amber-400/70 bg-[#1a1207]/90 px-4 py-1.5 text-xs font-bold tracking-wider text-amber-200 shadow-lg backdrop-blur-md">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
              Reconnecting to room…
            </div>
          )}
          {hostMigratedNotice && (
            <div className="rounded-full border border-cyan-400/60 bg-[#0d1828]/88 px-4 py-1 text-xs font-bold text-cyan-100 shadow-lg backdrop-blur-md">
              {hostMigratedNotice}
            </div>
          )}
        </div>
      )}

      {/* Top-Center Shrink Warning Banner (SKYCRASH) */}
      {!isSkyball && hud.shrinkWarningText && hud.phase === 'playing' && (
        <div className="fixed top-[4.25rem] left-1/2 -translate-x-1/2 sm:top-6">
          <div className="flex animate-pulse items-center gap-2 rounded-full border border-amber-400/80 bg-[#1a0b0f]/88 px-3.5 py-1 text-[11px] font-extrabold whitespace-nowrap tracking-widest text-amber-200 uppercase shadow-[0_6px_24px_rgba(0,0,0,0.65)] backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 sm:h-4 sm:w-4" />
            {hud.shrinkWarningText}
          </div>
        </div>
      )}

      {/* Live Arcade Action Callout Pop-Up (MEGA SAVE!, RING OUT!, POWER STRIKE!, CLUTCH SAVE!) */}
      {hud.actionCallout && !hud.goalBanner && hud.phase === 'playing' && (
        <div
          key={hud.actionCallout.id}
          className="animate-countdown-pop fixed top-[5.8rem] left-1/2 z-30 -translate-x-1/2 sm:top-[5.2rem]"
        >
          <div
            className="flex flex-col items-center rounded-2xl border bg-[#0d1220]/86 px-5 py-2 text-center shadow-[0_12px_36px_rgba(0,0,0,0.6)] backdrop-blur-xl"
            style={{
              borderColor: `${hud.actionCallout.color}99`,
              boxShadow: `0 0 28px ${hud.actionCallout.color}40`,
            }}
          >
            <div
              className="font-display text-lg font-black tracking-widest uppercase sm:text-2xl"
              style={{
                color: hud.actionCallout.color,
                textShadow: `0 0 20px ${hud.actionCallout.color}aa`,
              }}
            >
              {hud.actionCallout.title}
            </div>
            {hud.actionCallout.subtitle && (
              <div className="text-[11px] font-semibold text-white/80">
                {hud.actionCallout.subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Center Dramatic GOAL! Celebration Banner (SKYBALL) */}
      {isSkyball && hud.goalBanner && (
        <div className="fixed inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="animate-countdown-pop flex flex-col items-center rounded-3xl border bg-[#0d1220]/86 px-8 py-5 text-center shadow-[0_20px_60px_rgba(0,0,0,0.7)] backdrop-blur-xl"
            style={{
              borderColor: `${hud.goalBanner.scorerColor}99`,
              boxShadow: `0 0 48px ${hud.goalBanner.scorerColor}55`,
            }}
          >
            {hud.goalBanner.callout && (
              <div className="mb-1 rounded-full border border-amber-300/70 bg-amber-400/20 px-3 py-0.5 text-[11px] font-black tracking-[0.22em] text-amber-200 uppercase">
                {hud.goalBanner.callout}
              </div>
            )}
            <div
              className="font-display text-5xl font-black tracking-widest sm:text-7xl"
              style={{
                color: hud.goalBanner.scorerColor,
                textShadow: `0 0 36px ${hud.goalBanner.scorerColor}cc`,
              }}
            >
              GOAL!
            </div>
            <div className="mt-1 text-sm font-extrabold tracking-[0.22em] text-white uppercase sm:text-base">
              {TEAM_COLORS[hud.goalBanner.scoringTeam].name} Scores
            </div>
            <div className="mt-1 text-xs font-semibold text-white/75">
              Scored by <span className="text-white">{hud.goalBanner.scorerName}</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom HUD */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Controls Hint */}
        <div
          className={`hidden rounded-xl border border-white/10 bg-[#111622]/62 px-3 py-2 text-[11px] text-white/65 backdrop-blur-md ${
            touch ? '' : 'md:block'
          }`}
        >
          <span className="font-mono text-white">WASD</span> Steer &nbsp;·&nbsp;{' '}
          <span className="font-mono text-cyan-200">SPACE</span>{' '}
          {isSkyball ? 'Boost (2× Flip)' : 'Boost / Edge Save'} &nbsp;·&nbsp;{' '}
          {isSkyball ? (
            <>
              <span className="font-mono text-amber-200">C</span> Ball-Cam &nbsp;·&nbsp;{' '}
              <span className="font-mono text-amber-200">Q/SHIFT</span> Flip/Orb
            </>
          ) : (
            <>
              <span className="font-mono text-amber-200">SHIFT / E</span> Power-Up
            </>
          )}
        </div>

        {/* Bottom-Center: Active Controls HUD or Spectator Banner */}
        <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-2 md:mx-0">
          {hud.localAlive ? (
            <>
              {/* Active Timed Buff Pills */}
              {hasAnyActiveBuff && (
                <div
                  className={
                    touch
                      ? 'fixed top-[6.5rem] left-1/2 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2'
                      : 'flex flex-wrap items-center justify-center gap-2'
                  }
                >
                  {hud.superBoostRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/25 px-3 py-1 text-xs font-bold text-amber-100 shadow-[0_0_16px_rgba(255,208,0,0.4)] backdrop-blur-md">
                      <Flame className="h-3.5 w-3.5 text-amber-300" />
                      TURBO {hud.superBoostRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.shieldRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-400/25 px-3 py-1 text-xs font-bold text-emerald-100 shadow-[0_0_16px_rgba(0,255,166,0.4)] backdrop-blur-md">
                      <Shield className="h-3.5 w-3.5 text-emerald-300" />
                      SHIELD {hud.shieldRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.heavyArmorRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-slate-300/60 bg-slate-300/20 px-3 py-1 text-xs font-bold text-slate-100 shadow-[0_0_16px_rgba(203,213,225,0.35)] backdrop-blur-md">
                      <ShieldPlus className="h-3.5 w-3.5 text-slate-200" />
                      ARMOR {hud.heavyArmorRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.anchorRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-fuchsia-300/60 bg-fuchsia-500/25 px-3 py-1 text-xs font-bold text-fuchsia-100 shadow-[0_0_16px_rgba(192,108,255,0.45)] backdrop-blur-md">
                      <Magnet className="h-3.5 w-3.5 text-fuchsia-300" />
                      ANCHOR {hud.anchorRemaining.toFixed(1)}s
                    </div>
                  )}
                </div>
              )}

              <div
                className={`w-full items-center gap-3 rounded-2xl border border-white/15 bg-[#111622]/78 p-3 shadow-[0_12px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl ${
                  touch ? 'hidden' : 'flex'
                }`}
              >
                {/* Left Badge: Hull Stability + Smash KB % (SKYCRASH) OR Team Badge (SKYBALL) */}
                {isSkyball ? (
                  <div
                    className={`flex h-12 min-w-[88px] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 ${
                      hud.localTeam === 'orange'
                        ? 'border-orange-400/60 bg-orange-500/20'
                        : 'border-cyan-400/60 bg-cyan-500/20'
                    }`}
                  >
                    <div
                      className={`font-display text-sm leading-none font-black tracking-wider uppercase ${
                        hud.localTeam === 'orange' ? 'text-orange-200' : 'text-cyan-200'
                      }`}
                    >
                      {hud.localTeam === 'orange' ? 'ORANGE' : 'CYAN'}
                    </div>
                    <div className="mt-1 text-[9px] font-bold tracking-widest text-white/60 uppercase">
                      Your Team
                    </div>
                  </div>
                ) : (
                  <div
                    className={`flex h-12 min-w-[116px] shrink-0 flex-col justify-center rounded-xl border px-2.5 ${
                      dangerDamage
                        ? 'animate-pulse border-rose-400/70 bg-rose-500/20 shadow-[0_0_18px_rgba(255,51,85,0.4)]'
                        : 'border-white/12 bg-white/5'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-bold tracking-wider text-white/60 uppercase">
                        STABILITY
                      </span>
                      <span
                        className="font-display text-sm leading-none font-black"
                        style={{ color: dmgColor }}
                      >
                        {hud.damage}% KB
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${hud.stability}%`,
                          backgroundColor: stabilityColor,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Boost Stamina Bar */}
                <div className="flex-1">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                    <span className="inline-flex items-center gap-1 text-cyan-200">
                      <Zap className="h-3.5 w-3.5 text-cyan-300" />
                      Boost
                    </span>
                    <div className="flex items-center gap-2">
                      {!isSkyball ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${
                            hud.recoveryReady
                              ? 'bg-cyan-400/20 text-cyan-200'
                              : 'bg-white/8 text-white/45'
                          }`}
                        >
                          {hud.recoveryReady
                            ? 'EDGE SAVE READY'
                            : hud.recoveryCooldownRemaining > 0
                              ? `SAVE ${hud.recoveryCooldownRemaining.toFixed(1)}s`
                              : 'LOW FUEL'}
                        </span>
                      ) : (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${
                            hud.flipReady
                              ? 'bg-amber-400/22 text-amber-200'
                              : 'bg-white/8 text-white/45'
                          }`}
                        >
                          {hud.flipReady
                            ? 'FLIP READY [Q]'
                            : hud.flipCooldownRemaining > 0
                              ? `FLIP ${hud.flipCooldownRemaining.toFixed(1)}s`
                              : 'NEED 22%'}
                        </span>
                      )}
                      <span className="font-mono text-white/75">{Math.round(hud.stamina)}%</span>
                    </div>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-75 ${
                        hud.superBoostRemaining > 0
                          ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-orange-400 shadow-[0_0_12px_#ffd000]'
                          : hud.boosting
                            ? 'bg-gradient-to-r from-cyan-300 to-sky-400 shadow-[0_0_12px_#00f5ff]'
                            : 'bg-gradient-to-r from-cyan-500 to-indigo-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                    />
                  </div>
                </div>

                {/* Power-Up Slot */}
                <div
                  className="flex h-12 w-36 shrink-0 items-center gap-2.5 rounded-xl border px-3 transition"
                  style={{
                    borderColor: heldMeta ? `${heldMeta.color}99` : 'rgba(255,255,255,0.12)',
                    backgroundColor: heldMeta ? `${heldMeta.color}22` : 'rgba(255,255,255,0.04)',
                    boxShadow: heldMeta ? `0 0 18px ${heldMeta.color}40` : 'none',
                  }}
                >
                  {hud.heldPowerUp && heldMeta ? (
                    <>
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: `${heldMeta.color}30`, color: heldMeta.color }}
                      >
                        <PowerUpIcon type={hud.heldPowerUp} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-white">
                          {heldMeta.shortLabel}
                        </div>
                        <div className="font-mono text-[10px] font-semibold text-white/75">
                          [SHIFT / E]
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="w-full text-center text-[11px] font-medium text-white/40">
                      {isSkyball ? 'SHIFT = Flip' : 'No Power-Up'}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Enhanced Spectator Banner (Eliminated OR Late Joiner!) */
            <div
              className={`pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl border bg-[#111622]/85 px-4 py-3 backdrop-blur-xl ${
                hud.isLateJoiner ? 'border-cyan-400/40' : 'border-rose-400/35'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Eye className="h-4 w-4 shrink-0 text-cyan-300" />
                <div>
                  <div
                    className={`text-[11px] font-extrabold tracking-wider uppercase ${
                      hud.isLateJoiner ? 'text-cyan-200' : 'text-rose-300'
                    }`}
                  >
                    {hud.isLateJoiner
                      ? 'Match In Progress — Spectating (Joining Next Round)'
                      : `Eliminated — Spectating (${hud.aliveCount} left)`}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/80">
                    {hud.spectatingName ? (
                      <>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: hud.spectatingColor ?? '#38bdf8',
                            boxShadow: `0 0 8px ${hud.spectatingColor ?? '#38bdf8'}`,
                          }}
                        />
                        <span className="font-bold text-white">{hud.spectatingName}</span>
                        {!isSkyball && (
                          <>
                            <span className="rounded bg-emerald-500/18 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                              HULL {hud.spectatingStability}%
                            </span>
                            <span
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold"
                              style={{ color: getDamageColor(hud.spectatingDamage) }}
                            >
                              {hud.spectatingDamage}% KB
                            </span>
                            <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                              {hud.spectatingKnockouts} KO
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="font-semibold text-cyan-100">Overhead Stadium Overview</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSpectatorPrev}
                  title="Previous Pilot"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/18 text-cyan-100 transition hover:bg-cyan-500/30 active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onSpectatorOverview}
                  title="Overhead View"
                  className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition active:scale-95 ${
                    hud.spectatingName === null
                      ? 'border-amber-300/60 bg-amber-400/25 text-amber-100'
                      : 'border-white/15 bg-white/8 text-white/75 hover:bg-white/15'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Overview</span>
                </button>
                <button
                  type="button"
                  onClick={onSpectatorNext}
                  title="Next Pilot (Tab)"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/18 text-cyan-100 transition hover:bg-cyan-500/30 active:scale-95"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Spacer for balanced desktop layout */}
        <div className="hidden w-44 md:block" />
      </div>
    </div>
  );
};
