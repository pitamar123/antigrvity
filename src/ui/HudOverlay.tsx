import React from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Gauge,
  Globe,
  HeartPulse,
  Loader2,
  LogOut,
  Magnet,
  Navigation,
  Settings,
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
import {
  getNeonSwatchBackground,
  getUiTextColor,
  isRgbChroma,
  POWERUP_META,
  TEAM_COLORS,
} from '../game/constants';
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
  onOpenSettings: () => void;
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
  onOpenSettings,
  onSpectatorPrev,
  onSpectatorNext,
  onSpectatorOverview,
  onExitMatch,
}) => {
  const isSkyball = hud.gameMode === 'skyball';
  const isSkyking = hud.gameMode === 'skyking';
  const heldMeta = hud.heldPowerUp ? POWERUP_META[hud.heldPowerUp] : null;
  const dmgColor = getDamageColor(hud.damage);
  const stabilityColor =
    hud.stability >= 65 ? '#39FF14' : hud.stability >= 35 ? '#FCEE0A' : '#FF0055';
  const dangerDamage = !isSkyball && hud.damage >= 100;
  const fpsColor =
    hud.fps >= 50 ? 'text-[#39FF14]' : hud.fps >= 30 ? 'text-[#FCEE0A]' : 'text-[#FF0055]';
  const hasAnyActiveBuff =
    hud.superBoostRemaining > 0 ||
    hud.shieldRemaining > 0 ||
    hud.heavyArmorRemaining > 0 ||
    hud.anchorRemaining > 0;

  // Off-screen directional arrow screen-edge position (clamped safely inside HUD chrome)
  const indicatorAngleDeg = (hud.ballIndicator.angleRad * 180) / Math.PI + 90;
  const indicatorLeftPct = Math.max(
    10,
    Math.min(90, 50 + Math.cos(hud.ballIndicator.angleRad) * 40)
  );
  const indicatorTopPct = Math.max(
    22,
    Math.min(78, 50 + Math.sin(hud.ballIndicator.angleRad) * 34)
  );

  return (
    <div className="safe-pad pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Alive Count / SKYKING Score / Ball-Cam Toggle / Map + Phase Badge / Mobile Damage % / Optional FPS */}
        <div className="flex flex-wrap items-center gap-2">
          {isSkyking ? (
            <div className="cyber-cut-sm flex items-center gap-2 border border-[#FF0055]/65 bg-[#07070D]/88 px-3 py-2 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
              <Crown className="h-4 w-4 text-[#FCEE0A]" />
              <div className="font-display text-sm font-black text-[#FCEE0A]">
                {hud.skykingLocalPoints}
                <span className="text-white/45"> / {hud.skykingTargetPoints}</span>
              </div>
              <span className="hidden text-[10px] font-black tracking-widest text-[#FF0055] uppercase sm:inline">
                PTS
              </span>
            </div>
          ) : !isSkyball ? (
            <div className="cyber-cut-sm flex items-center gap-2 border border-[#FCEE0A]/55 bg-[#07070D]/88 px-3 py-2 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
              <Users className="h-4 w-4 text-[#00F0FF]" />
              <div className="font-display text-sm font-black text-[#FCEE0A]">
                {hud.aliveCount}
                <span className="text-white/45"> / {hud.totalCount}</span>
              </div>
              <span className="hidden text-[10px] font-black tracking-widest text-[#00F0FF]/80 uppercase sm:inline">
                Alive
              </span>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-center gap-1.5">
              <div className="cyber-cut-sm flex items-center gap-2 border border-[#00F0FF]/55 bg-[#07070D]/88 px-3 py-2 backdrop-blur-md">
                <Trophy className="h-4 w-4 text-[#FCEE0A]" />
                <span className="font-display text-xs font-black tracking-wider text-[#00F0FF] uppercase">
                  SKYBALL
                </span>
              </div>
              {hud.localAlive && (
                <button
                  type="button"
                  onClick={onToggleBallCam}
                  title="Toggle Ball-Cam (C or Tab)"
                  className={`cyber-cut-sm flex h-9 items-center gap-1.5 border px-2.5 text-[11px] font-black tracking-wider uppercase backdrop-blur-md transition active:scale-95 ${
                    hud.ballCamEnabled
                      ? 'border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.32)]'
                      : 'border-white/20 bg-[#07070D]/85 text-white/65 hover:border-[#FCEE0A]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>{hud.ballCamEnabled ? 'BALL CAM' : 'CAR CAM'}</span>
                  {!touch && <span className="font-mono text-[10px] text-[#FCEE0A]">[C]</span>}
                </button>
              )}
            </div>
          )}

          {/* Mobile Stability + Damage Pill (SKYCRASH / SKYKING) */}
          {!isSkyball && touch && hud.localAlive && (
            <div
              className={`cyber-cut-sm flex items-baseline gap-1.5 border bg-[#07070D]/90 px-3 py-1.5 backdrop-blur-md ${
                dangerDamage
                  ? 'animate-pulse border-[#FF0055] shadow-[0_0_18px_rgba(255,0,85,0.55)]'
                  : 'border-[#00F0FF]/40'
              }`}
            >
              <span className="font-display text-base font-black leading-none" style={{ color: stabilityColor }}>
                {hud.stability}%
              </span>
              <span className="text-[9px] font-black tracking-wider text-white/55 uppercase">HULL</span>
              <span className="text-[#00F0FF]/40">//</span>
              <span className="font-display text-base font-black leading-none" style={{ color: dmgColor }}>
                {hud.damage}%
              </span>
              <span className="text-[9px] font-black tracking-wider text-white/55 uppercase">KB</span>
            </div>
          )}

          {/* Map & Phase Indicator */}
          <div
            className={`cyber-cut-sm hidden items-center gap-2 border border-[#00F0FF]/35 bg-[#07070D]/85 px-3 py-2 text-xs backdrop-blur-md ${
              isSkyball || isSkyking ? '2xl:flex' : 'sm:flex'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: hud.mapBadgeColor,
                boxShadow: `0 0 10px ${hud.mapBadgeColor}`,
              }}
            />
            <span className="font-black tracking-wide text-white uppercase">{hud.mapName}</span>
            {!isSkyball && !isSkyking && (
              <>
                <span className="text-[#00F0FF]/45">//</span>
                <span
                  className={`font-black tracking-wider uppercase ${
                    hud.shrinkPhaseLabel === 'Sudden Death!' ? 'text-[#FF0055]' : 'text-[#FCEE0A]'
                  }`}
                >
                  {hud.shrinkPhaseLabel}
                </span>
                <span className="hidden text-[#00F0FF]/45 lg:inline">//</span>
                <span className="hidden text-[11px] font-bold text-white/55 lg:inline">{modeLabel}</span>
              </>
            )}
          </div>

          {/* Active Tactical Arena Event Badge (SKYCRASH) */}
          {!isSkyball && !isSkyking && hud.activeArenaEventLabel && (
            <div
              className="cyber-cut-sm flex items-center gap-1.5 border bg-[#07070D]/90 px-3 py-2 text-[11px] font-black tracking-wider uppercase backdrop-blur-md"
              style={{
                borderColor: `${hud.activeArenaEventColor ?? '#00F0FF'}bb`,
                color: hud.activeArenaEventColor ?? '#00F0FF',
                boxShadow: `0 0 18px ${hud.activeArenaEventColor ?? '#00F0FF'}35`,
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{hud.activeArenaEventLabel}</span>
            </div>
          )}

          {/* Optional Live FPS Counter */}
          {showFps && (
            <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#39FF14]/45 bg-[#07070D]/88 px-2.5 py-2 font-mono text-xs font-black backdrop-blur-md">
              <Activity className={`h-3.5 w-3.5 ${fpsColor}`} />
              <span className={fpsColor}>{hud.fps} FPS</span>
            </div>
          )}
        </div>

        {/* Top-Right: Live Ping / Quality / FPS / Settings / Audio / Exit Controls + Kill Feed */}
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
              className="cyber-cut-sm flex h-11 items-center gap-1.5 border border-[#00F0FF]/35 bg-[#07070D]/86 px-2.5 text-[11px] font-black tracking-wider text-white backdrop-blur-md transition hover:border-[#FCEE0A] active:scale-95 sm:h-9"
            >
              <Gauge className="h-3.5 w-3.5 text-[#FCEE0A]" />
              <span>{QUALITY_SHORT[quality]}</span>
            </button>
            <button
              type="button"
              onClick={onToggleFps}
              title={showFps ? 'Hide FPS Counter' : 'Show FPS Counter'}
              className={`cyber-cut-sm hidden h-11 items-center gap-1 border px-2.5 text-[11px] font-black tracking-wider backdrop-blur-md transition active:scale-95 sm:flex sm:h-9 ${
                showFps
                  ? 'border-[#39FF14]/70 bg-[#39FF14]/15 text-[#39FF14]'
                  : 'border-[#00F0FF]/35 bg-[#07070D]/86 text-white/70 hover:border-[#00F0FF]'
              }`}
            >
              <span>FPS</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Visuals, Bloom & Graphics Settings (ESC)"
              className="cyber-cut-sm flex h-11 w-11 items-center justify-center border border-[#FCEE0A]/55 bg-[#FCEE0A]/14 text-[#FCEE0A] backdrop-blur-md transition hover:bg-[#FCEE0A]/26 active:scale-95 sm:h-9 sm:w-9"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute (M)' : 'Mute (M)'}
              className="cyber-cut-sm flex h-11 w-11 items-center justify-center border border-[#00F0FF]/35 bg-[#07070D]/86 text-white/85 backdrop-blur-md transition hover:border-[#FCEE0A] active:scale-95 sm:h-9 sm:w-9"
            >
              {muted ? <VolumeX className="h-4 w-4 text-[#FF0055]" /> : <Volume2 className="h-4 w-4 text-[#00F0FF]" />}
            </button>
            <button
              type="button"
              onClick={onExitMatch}
              title="Exit to Lobby"
              className="cyber-cut-sm flex h-11 items-center gap-1.5 border border-[#FF0055]/45 bg-[#07070D]/86 px-3 text-xs font-black tracking-wider text-[#FF0055] uppercase backdrop-blur-md transition hover:bg-[#FF0055]/20 active:scale-95 sm:h-9"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>

          {/* Kill / Elimination Feed (SKYCRASH & SKYKING) */}
          {!isSkyball && (
            <div className="mt-12 flex flex-col items-end gap-1 lg:mt-0 sm:gap-1.5">
              {hud.killFeed.map((evt) => (
                <div
                  key={evt.id}
                  className="cyber-cut-sm animate-slide-in flex max-w-[58vw] items-center gap-1.5 border border-[#FF0055]/45 bg-[#07070D]/88 px-2.5 py-1 text-[11px] backdrop-blur-md sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  {evt.killerName ? (
                    <>
                      <span className="font-black" style={{ color: getUiTextColor(evt.killerColor) }}>
                        {evt.killerName}
                      </span>
                      <span className="text-[10px] font-black tracking-wider text-[#FF0055] uppercase">
                        FLATLINED
                      </span>
                      <span className="font-black" style={{ color: getUiTextColor(evt.victimColor) }}>
                        {evt.victimName}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-black" style={{ color: getUiTextColor(evt.victimColor) }}>
                        {evt.victimName}
                      </span>
                      <span className="text-[10px] font-bold tracking-wider text-white/60 uppercase">
                        dropped into the void
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Unified Non-Overlapping Top-Center Stack (Scoreboards, Zone Pill, Notices, Shrink Warning, Mobile Buffs & Callouts) */}
      <div className="pointer-events-none fixed top-[4.25rem] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 flex-col items-center gap-1.5 lg:top-4">
        {/* SKYBALL Broadcast Scoreboard */}
        {isSkyball && (
          <div className="cyber-cut relative flex items-center overflow-hidden border border-[#00F0FF]/55 bg-[#07070D]/92 shadow-[0_0_32px_rgba(0,240,255,0.22),0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-xl">
            <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[2.5px]" />
            <div className="flex items-center gap-2 border-r border-[#00F0FF]/25 bg-[#00F0FF]/16 px-3.5 py-1.5 sm:px-5 sm:py-2">
              <span className="hidden text-[11px] font-black tracking-widest text-[#00F0FF] uppercase sm:inline">
                CYAN
              </span>
              <span className="font-display text-xl font-black text-[#00F0FF] sm:text-2xl">
                {hud.skyballScoreCyan}
              </span>
            </div>

            <div className="px-3.5 py-1.5 text-center sm:px-5 sm:py-2">
              {hud.skyballOvertime ? (
                <div className="animate-pulse font-display text-xs font-black tracking-widest text-[#FCEE0A] uppercase sm:text-sm">
                  OVERTIME
                </div>
              ) : (
                <div
                  className={`font-display text-base font-black tracking-wider sm:text-lg ${
                    hud.skyballTimeRemaining <= 15 ? 'animate-pulse text-[#FF0055]' : 'text-[#FCEE0A]'
                  }`}
                >
                  {formatClock(hud.skyballTimeRemaining)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-l border-[#FF6B00]/25 bg-[#FF6B00]/16 px-3.5 py-1.5 sm:px-5 sm:py-2">
              <span className="font-display text-xl font-black text-[#FF6B00] sm:text-2xl">
                {hud.skyballScoreOrange}
              </span>
              <span className="hidden text-[11px] font-black tracking-widest text-[#FF6B00] uppercase sm:inline">
                ORANGE
              </span>
            </div>
          </div>
        )}

        {/* SKYKING Broadcast Leaderboard & Zone Status */}
        {isSkyking && (
          <>
            <div className="cyber-cut relative flex items-center gap-2.5 overflow-hidden border border-[#FF0055]/60 bg-[#07070D]/92 px-3 py-1.5 shadow-[0_0_32px_rgba(255,0,85,0.22),0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:gap-3 sm:px-4">
              <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[2.5px]" />
              <div
                className={`font-display text-sm font-black tracking-wider sm:text-base ${
                  hud.skykingTimeRemaining <= 15 ? 'animate-pulse text-[#FF0055]' : 'text-[#FCEE0A]'
                }`}
              >
                {formatClock(hud.skykingTimeRemaining)}
              </div>
              <span className="text-[#00F0FF]/40">//</span>
              <div className="flex items-center gap-2">
                {hud.skykingLeaders.map((entry, idx) => (
                  <div key={entry.id} className="flex items-center gap-1 text-[11px] font-black">
                    {idx === 0 && <Crown className="h-3 w-3 text-[#FCEE0A]" />}
                    <span
                      className="max-w-[58px] truncate sm:max-w-[82px]"
                      style={{ color: getUiTextColor(entry.color) }}
                    >
                      {entry.nickname}
                    </span>
                    <span className="font-mono text-[#FCEE0A]">{entry.points}</span>
                  </div>
                ))}
              </div>
              <span className="hidden text-[#00F0FF]/40 sm:inline">//</span>
              <span
                className={`hidden font-mono text-[10px] font-black tracking-wider uppercase sm:inline ${
                  hud.skykingZoneShiftIn <= 5 ? 'animate-pulse text-[#FCEE0A]' : 'text-[#00F0FF]'
                }`}
              >
                SHIFT {hud.skykingZoneShiftIn}s
              </span>
            </div>

            {hud.phase === 'playing' && hud.localAlive && (
              <div
                className={`cyber-cut-sm border px-3 py-0.5 text-[10px] font-black tracking-[0.2em] uppercase backdrop-blur-md ${
                  hud.skykingZoneContested && hud.skykingInZone
                    ? 'animate-pulse border-[#FF0055] bg-[#FF0055]/24 text-[#FF0055]'
                    : hud.skykingInZone
                      ? 'border-[#39FF14] bg-[#39FF14]/20 text-[#39FF14] shadow-[0_0_16px_rgba(57,255,20,0.3)]'
                      : 'border-[#00F0FF]/45 bg-[#07070D]/85 text-[#00F0FF]'
                }`}
              >
                {hud.skykingZoneContested && hud.skykingInZone
                  ? 'ZONE CONTESTED // +7 PTS/S'
                  : hud.skykingInZone
                    ? 'HOLDING ZONE // +15 PTS/S'
                    : 'ENTER NEON ZONE TO SCORE'}
              </div>
            )}
          </>
        )}

        {/* Reconnecting / Host Migration Notices */}
        {reconnecting && (
          <div className="cyber-cut-sm flex items-center gap-2 border border-[#FCEE0A] bg-[#07070D]/92 px-4 py-1.5 text-xs font-black tracking-wider text-[#FCEE0A] uppercase shadow-lg backdrop-blur-md">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FCEE0A]" />
            Reconnecting to room…
          </div>
        )}
        {hostMigratedNotice && (
          <div className="cyber-cut-sm border border-[#00F0FF]/70 bg-[#07070D]/92 px-4 py-1 text-xs font-black text-[#00F0FF] shadow-lg backdrop-blur-md">
            {hostMigratedNotice}
          </div>
        )}

        {/* SKYCRASH Shrink Warning Banner */}
        {!isSkyball && !isSkyking && hud.shrinkWarningText && hud.phase === 'playing' && (
          <div className="cyber-cut-sm flex animate-pulse items-center gap-2 border border-[#FF0055] bg-[#07070D]/92 px-3.5 py-1 text-[11px] font-black whitespace-nowrap tracking-widest text-[#FCEE0A] uppercase shadow-[0_0_26px_rgba(255,0,85,0.45)] backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-[#FF0055] sm:h-4 sm:w-4" />
            {hud.shrinkWarningText}
          </div>
        )}

        {/* Mobile Active Timed Buff Pills (stacked cleanly below scoreboards with zero overlap!) */}
        {touch && hud.localAlive && hasAnyActiveBuff && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {hud.superBoostRemaining > 0 && (
              <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#FCEE0A] bg-[#FCEE0A]/20 px-2.5 py-0.5 text-[11px] font-black text-[#FCEE0A] shadow-[0_0_16px_rgba(252,238,10,0.45)] backdrop-blur-md">
                <Flame className="h-3 w-3" />
                TURBO {hud.superBoostRemaining.toFixed(1)}s
              </div>
            )}
            {hud.shieldRemaining > 0 && (
              <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#00FF9F] bg-[#00FF9F]/18 px-2.5 py-0.5 text-[11px] font-black text-[#00FF9F] shadow-[0_0_16px_rgba(0,255,159,0.4)] backdrop-blur-md">
                <Shield className="h-3 w-3" />
                SHIELD {hud.shieldRemaining.toFixed(1)}s
              </div>
            )}
            {hud.heavyArmorRemaining > 0 && (
              <div className="cyber-cut-sm flex items-center gap-1.5 border border-slate-300/80 bg-slate-300/18 px-2.5 py-0.5 text-[11px] font-black text-slate-100 shadow-[0_0_16px_rgba(203,213,225,0.35)] backdrop-blur-md">
                <ShieldPlus className="h-3 w-3" />
                ARMOR {hud.heavyArmorRemaining.toFixed(1)}s
              </div>
            )}
            {hud.anchorRemaining > 0 && (
              <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#9D00FF] bg-[#9D00FF]/25 px-2.5 py-0.5 text-[11px] font-black text-[#e9d5ff] shadow-[0_0_16px_rgba(157,0,255,0.5)] backdrop-blur-md">
                <Magnet className="h-3 w-3 text-[#c084fc]" />
                ANCHOR {hud.anchorRemaining.toFixed(1)}s
              </div>
            )}
          </div>
        )}

        {/* Live Arcade Action Callout Pop-Up (MEGA SAVE!, RING OUT!, POWER STRIKE!, CLUTCH SAVE!, ZONE CAPTURED!) */}
        {hud.actionCallout && !hud.goalBanner && hud.phase === 'playing' && (
          <div
            key={hud.actionCallout.id}
            className="animate-countdown-pop mt-0.5"
          >
            <div
              className="cyber-cut flex flex-col items-center border bg-[#07070D]/92 px-5 py-2 text-center shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              style={{
                borderColor: `${hud.actionCallout.color}cc`,
                boxShadow: `0 0 32px ${hud.actionCallout.color}55`,
              }}
            >
              <div
                className="font-display cyber-glitch-subtle text-lg font-black tracking-widest uppercase sm:text-2xl"
                style={{
                  color: hud.actionCallout.color,
                  textShadow: `0 0 22px ${hud.actionCallout.color}cc`,
                }}
              >
                {hud.actionCallout.title}
              </div>
              {hud.actionCallout.subtitle && (
                <div className="text-[11px] font-bold text-white/85">
                  {hud.actionCallout.subtitle}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Off-Screen Directional Indicator Arrow (SKYBALL Ball OR SKYKING Neon Zone) */}
      {(isSkyball || isSkyking) &&
        hud.ballIndicator.visible &&
        hud.phase === 'playing' &&
        hud.localAlive && (
          <div
            className="pointer-events-none fixed z-25 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${indicatorLeftPct}%`,
              top: `${indicatorTopPct}%`,
            }}
          >
            <div
              className={`cyber-cut-sm flex flex-col items-center gap-0.5 border bg-[#07070D]/90 px-2.5 py-1.5 backdrop-blur-md ${
                isSkyking
                  ? 'border-[#FF0055] shadow-[0_0_22px_rgba(255,0,85,0.5)]'
                  : 'border-[#FCEE0A] shadow-[0_0_22px_rgba(252,238,10,0.45)]'
              }`}
            >
              <Navigation
                className={`h-5 w-5 ${
                  isSkyking
                    ? 'fill-[#FF0055] text-[#FF0055]'
                    : 'fill-[#FCEE0A] text-[#FCEE0A]'
                }`}
                style={{ transform: `rotate(${indicatorAngleDeg}deg)` }}
              />
              <span className="font-mono text-[10px] font-black text-[#00F0FF]">
                {isSkyking ? `ZONE ${hud.ballIndicator.distance}m` : `${hud.ballIndicator.distance}m`}
              </span>
            </div>
          </div>
        )}

      {/* Center Dramatic GOAL! Celebration Banner (SKYBALL) */}
      {isSkyball && hud.goalBanner && (
        <div className="fixed inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="cyber-cut-lg animate-countdown-pop relative flex flex-col items-center border bg-[#07070D]/92 px-8 py-5 text-center shadow-[0_20px_60px_rgba(0,0,0,0.8)] backdrop-blur-xl"
            style={{
              borderColor: `${hud.goalBanner.scorerColor}cc`,
              boxShadow: `0 0 54px ${hud.goalBanner.scorerColor}66`,
            }}
          >
            <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[3px]" />
            {hud.goalBanner.callout && (
              <div className="cyber-cut-sm mb-1 border border-[#FCEE0A]/80 bg-[#FCEE0A]/18 px-3 py-0.5 text-[11px] font-black tracking-[0.22em] text-[#FCEE0A] uppercase">
                {hud.goalBanner.callout}
              </div>
            )}
            <div
              className="font-display cyber-glitch-title text-5xl font-black tracking-widest sm:text-7xl"
              style={{
                color: hud.goalBanner.scorerColor,
                textShadow: `0 0 40px ${hud.goalBanner.scorerColor}dd`,
              }}
            >
              GOAL!
            </div>
            <div className="mt-1 text-sm font-black tracking-[0.24em] text-[#FCEE0A] uppercase sm:text-base">
              {TEAM_COLORS[hud.goalBanner.scoringTeam].name} Scores
            </div>
            <div className="mt-1 text-xs font-bold text-white/80">
              SCORED BY <span className="text-[#00F0FF]">{hud.goalBanner.scorerName}</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom HUD */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Controls Hint */}
        <div
          className={`cyber-cut-sm hidden border border-[#00F0FF]/28 bg-[#07070D]/80 px-3 py-2 text-[11px] text-white/70 backdrop-blur-md ${
            touch ? '' : 'md:block'
          }`}
        >
          <span className="font-mono font-bold text-white">WASD</span> Steer &nbsp;//&nbsp;{' '}
          <span className="font-mono font-bold text-[#00F0FF]">SPACE</span>{' '}
          {isSkyball ? 'Boost (2× Flip)' : 'Boost / Edge Save'} &nbsp;//&nbsp;{' '}
          {isSkyball ? (
            <>
              <span className="font-mono font-bold text-[#FCEE0A]">C</span> Ball-Cam &nbsp;//&nbsp;{' '}
              <span className="font-mono font-bold text-[#FF0055]">Q/SHIFT</span> Flip/Orb
            </>
          ) : (
            <>
              <span className="font-mono font-bold text-[#FF0055]">SHIFT / E</span> Power-Up
            </>
          )}
        </div>

        {/* Bottom-Center: Active Controls HUD or Spectator Banner */}
        <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-2 md:mx-0">
          {hud.localAlive ? (
            <>
              {/* Desktop Active Timed Buff Pills */}
              {!touch && hasAnyActiveBuff && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hud.superBoostRemaining > 0 && (
                    <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#FCEE0A] bg-[#FCEE0A]/20 px-3 py-1 text-xs font-black text-[#FCEE0A] shadow-[0_0_16px_rgba(252,238,10,0.45)] backdrop-blur-md">
                      <Flame className="h-3.5 w-3.5" />
                      TURBO {hud.superBoostRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.shieldRemaining > 0 && (
                    <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#00FF9F] bg-[#00FF9F]/18 px-3 py-1 text-xs font-black text-[#00FF9F] shadow-[0_0_16px_rgba(0,255,159,0.4)] backdrop-blur-md">
                      <Shield className="h-3.5 w-3.5" />
                      SHIELD {hud.shieldRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.heavyArmorRemaining > 0 && (
                    <div className="cyber-cut-sm flex items-center gap-1.5 border border-slate-300/80 bg-slate-300/18 px-3 py-1 text-xs font-black text-slate-100 shadow-[0_0_16px_rgba(203,213,225,0.35)] backdrop-blur-md">
                      <ShieldPlus className="h-3.5 w-3.5" />
                      ARMOR {hud.heavyArmorRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.anchorRemaining > 0 && (
                    <div className="cyber-cut-sm flex items-center gap-1.5 border border-[#9D00FF] bg-[#9D00FF]/25 px-3 py-1 text-xs font-black text-[#e9d5ff] shadow-[0_0_16px_rgba(157,0,255,0.5)] backdrop-blur-md">
                      <Magnet className="h-3.5 w-3.5 text-[#c084fc]" />
                      ANCHOR {hud.anchorRemaining.toFixed(1)}s
                    </div>
                  )}
                </div>
              )}

              <div
                className={`cyber-cut relative w-full items-center gap-3 border border-[#00F0FF]/45 bg-[#07070D]/90 p-3 shadow-[0_0_28px_rgba(0,240,255,0.16),0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-xl ${
                  touch ? 'hidden' : 'flex'
                }`}
              >
                <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[2px]" />

                {/* Left Badge: Hull Stability + Smash KB % (SKYCRASH) OR Team Badge (SKYBALL) */}
                {isSkyball ? (
                  <div
                    className={`cyber-cut-sm flex h-12 min-w-[88px] shrink-0 flex-col items-center justify-center border px-2.5 ${
                      hud.localTeam === 'orange'
                        ? 'border-[#FF6B00] bg-[#FF6B00]/18'
                        : 'border-[#00F0FF] bg-[#00F0FF]/18'
                    }`}
                  >
                    <div
                      className={`font-display text-sm leading-none font-black tracking-wider uppercase ${
                        hud.localTeam === 'orange' ? 'text-[#FF6B00]' : 'text-[#00F0FF]'
                      }`}
                    >
                      {hud.localTeam === 'orange' ? 'ORANGE' : 'CYAN'}
                    </div>
                    <div className="mt-1 text-[9px] font-black tracking-widest text-white/60 uppercase">
                      SQUAD
                    </div>
                  </div>
                ) : (
                  <div
                    className={`cyber-cut-sm flex h-12 min-w-[120px] shrink-0 flex-col justify-center border px-2.5 ${
                      dangerDamage
                        ? 'animate-pulse border-[#FF0055] bg-[#FF0055]/20 shadow-[0_0_20px_rgba(255,0,85,0.48)]'
                        : 'border-[#00F0FF]/35 bg-[#0D0E1A]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[9px] font-black tracking-wider text-white/65 uppercase">
                        STABILITY
                      </span>
                      <span
                        className="font-display text-sm leading-none font-black"
                        style={{ color: dmgColor }}
                      >
                        {hud.damage}% KB
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden bg-white/10">
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${hud.stability}%`,
                          backgroundColor: stabilityColor,
                          boxShadow: `0 0 10px ${stabilityColor}`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Boost Stamina Bar */}
                <div className="flex-1">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-black tracking-wider uppercase">
                    <span className="inline-flex items-center gap-1 text-[#00F0FF]">
                      <Zap className="h-3.5 w-3.5 text-[#FCEE0A]" />
                      BOOST
                    </span>
                    <div className="flex items-center gap-2">
                      {!isSkyball ? (
                        <span
                          className={`px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
                            hud.recoveryReady
                              ? 'border border-[#00F0FF]/45 bg-[#00F0FF]/16 text-[#00F0FF]'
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
                          className={`px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
                            hud.flipReady
                              ? 'border border-[#FCEE0A]/60 bg-[#FCEE0A]/16 text-[#FCEE0A]'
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
                      <span className="font-mono font-black text-[#FCEE0A]">{Math.round(hud.stamina)}%</span>
                    </div>
                  </div>
                  <div className="h-3 w-full overflow-hidden border border-[#00F0FF]/30 bg-[#0D0E1A] p-0.5">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.superBoostRemaining > 0
                          ? 'animate-rgb-bar shadow-[0_0_14px_#FCEE0A]'
                          : hud.boosting
                            ? 'bg-gradient-to-r from-[#00F0FF] via-[#9D00FF] to-[#FF0055] shadow-[0_0_14px_#00F0FF]'
                            : 'bg-gradient-to-r from-[#00F0FF] to-[#FCEE0A]'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                    />
                  </div>
                </div>

                {/* Power-Up Slot */}
                <div
                  className="cyber-cut-sm flex h-12 w-36 shrink-0 items-center gap-2.5 border px-3 transition"
                  style={{
                    borderColor: heldMeta ? `${heldMeta.color}cc` : 'rgba(0,240,255,0.25)',
                    backgroundColor: heldMeta ? `${heldMeta.color}22` : '#0D0E1A',
                    boxShadow: heldMeta ? `0 0 20px ${heldMeta.color}48` : 'none',
                  }}
                >
                  {hud.heldPowerUp && heldMeta ? (
                    <>
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center border"
                        style={{
                          borderColor: `${heldMeta.color}70`,
                          backgroundColor: `${heldMeta.color}25`,
                          color: heldMeta.color,
                        }}
                      >
                        <PowerUpIcon type={hud.heldPowerUp} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-white uppercase">
                          {heldMeta.shortLabel}
                        </div>
                        <div className="font-mono text-[10px] font-bold text-[#FCEE0A]">
                          [SHIFT / E]
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="w-full text-center text-[10px] font-black tracking-wider text-white/40 uppercase">
                      {isSkyball ? 'SHIFT = FLIP' : 'NO RELIC'}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : isSkyking && !hud.isLateJoiner ? (
            /* Fast 2.5s Cyber-Respawn Banner (SKYKING only — SKYCRASH remains strict no-respawn!) */
            <div className="cyber-cut flex w-full items-center justify-center gap-3 border border-[#00F0FF]/70 bg-[#07070D]/92 px-5 py-3.5 shadow-[0_0_28px_rgba(0,240,255,0.28)] backdrop-blur-xl">
              <Loader2 className="h-5 w-5 animate-spin text-[#00F0FF]" />
              <div className="text-center">
                <div className="font-display text-sm font-black tracking-[0.2em] text-[#FCEE0A] uppercase">
                  CYBER-REDEPLOY IN {Math.max(0.1, hud.skykingRespawnIn).toFixed(1)}s
                </div>
                <div className="text-[11px] font-bold text-[#00F0FF]/80">
                  Spawning with 1.8s Aegis Protection — get back to the Neon Zone!
                </div>
              </div>
            </div>
          ) : (
            /* Enhanced Cyberpunk Spectator Banner (Eliminated OR Late Joiner!) */
            <div
              className={`cyber-cut pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2.5 border bg-[#07070D]/92 px-4 py-3 backdrop-blur-xl ${
                hud.isLateJoiner ? 'border-[#00F0FF]/65' : 'border-[#FF0055]/65'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Eye className="h-4 w-4 shrink-0 text-[#00F0FF]" />
                <div>
                  <div
                    className={`text-[11px] font-black tracking-widest uppercase ${
                      hud.isLateJoiner ? 'text-[#00F0FF]' : 'text-[#FF0055]'
                    }`}
                  >
                    {hud.isLateJoiner
                      ? 'MATCH LIVE // SPECTATING (NEXT ROUND)'
                      : `FLATLINED // SPECTATING (${hud.aliveCount} LEFT)`}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/85">
                    {hud.spectatingName ? (
                      <>
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isRgbChroma(hud.spectatingColor) ? 'animate-rgb-chroma' : ''
                          }`}
                          style={
                            isRgbChroma(hud.spectatingColor)
                              ? undefined
                              : {
                                  background: getNeonSwatchBackground(hud.spectatingColor ?? '#00F0FF'),
                                  boxShadow: `0 0 8px ${hud.spectatingColor ?? '#00F0FF'}`,
                                }
                          }
                        />
                        <span className="font-black text-white">{hud.spectatingName}</span>
                        {!isSkyball && (
                          <>
                            <span className="border border-[#39FF14]/40 bg-[#39FF14]/14 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#39FF14]">
                              HULL {hud.spectatingStability}%
                            </span>
                            <span
                              className="bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-black"
                              style={{ color: getDamageColor(hud.spectatingDamage) }}
                            >
                              {hud.spectatingDamage}% KB
                            </span>
                            <span className="border border-[#FCEE0A]/40 bg-[#FCEE0A]/14 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FCEE0A]">
                              {hud.spectatingKnockouts} KO
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="font-bold text-[#00F0FF]">OVERHEAD ARENA CAM</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSpectatorPrev}
                  title="Previous Pilot"
                  className="cyber-cut-sm flex h-9 w-9 items-center justify-center border border-[#00F0FF]/55 bg-[#00F0FF]/16 text-[#00F0FF] transition hover:bg-[#00F0FF]/30 active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onSpectatorOverview}
                  title="Overhead View"
                  className={`cyber-cut-sm flex h-9 items-center gap-1 border px-2.5 text-xs font-black uppercase transition active:scale-95 ${
                    hud.spectatingName === null
                      ? 'border-[#FCEE0A] bg-[#FCEE0A]/20 text-[#FCEE0A]'
                      : 'border-white/20 bg-[#0D0E1A] text-white/75 hover:border-[#00F0FF]'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Overview</span>
                </button>
                <button
                  type="button"
                  onClick={onSpectatorNext}
                  title="Next Pilot (Tab)"
                  className="cyber-cut-sm flex h-9 w-9 items-center justify-center border border-[#00F0FF]/55 bg-[#00F0FF]/16 text-[#00F0FF] transition hover:bg-[#00F0FF]/30 active:scale-95"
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
