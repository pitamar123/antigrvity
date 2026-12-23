import React from 'react';
import {
  AlertTriangle,
  Eye,
  Flame,
  LogOut,
  Shield,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { POWERUP_META } from '../game/constants';
import { getDamageColor } from '../game/craft';
import type { HudSnapshot, PowerUpType } from '../types/game';

interface HudOverlayProps {
  hud: HudSnapshot;
  modeLabel: string;
  muted: boolean;
  touch: boolean;
  onToggleMute: () => void;
  onCycleSpectator: () => void;
  onExitMatch: () => void;
}

function PowerUpIcon({ type, className }: { type: PowerUpType; className?: string }) {
  if (type === 'shockwave') return <Waves className={className} />;
  if (type === 'super_boost') return <Flame className={className} />;
  return <Shield className={className} />;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  modeLabel,
  muted,
  touch,
  onToggleMute,
  onCycleSpectator,
  onExitMatch,
}) => {
  const heldMeta = hud.heldPowerUp ? POWERUP_META[hud.heldPowerUp] : null;
  const dmgColor = getDamageColor(hud.damage);
  const dangerDamage = hud.damage >= 100;

  return (
    <div className="safe-pad pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Alive Count, Mobile Damage %, & Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#120b28]/72 px-3 py-2 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
            <Users className="h-4 w-4 text-cyan-300" />
            <div className="font-display text-sm font-bold text-white">
              {hud.aliveCount}
              <span className="text-white/45"> / {hud.totalCount}</span>
            </div>
            <span className="hidden text-[11px] font-semibold tracking-wider text-white/60 uppercase sm:inline">
              Alive
            </span>
          </div>

          {/* Mobile Smash Damage % Pill (always visible without crowding thumb controls) */}
          {touch && hud.localAlive && (
            <div
              className={`flex items-baseline gap-1 rounded-xl border bg-[#120b28]/80 px-3 py-1.5 backdrop-blur-md ${
                dangerDamage ? 'animate-pulse border-rose-400/70 shadow-[0_0_16px_rgba(255,51,85,0.45)]' : 'border-white/15'
              }`}
            >
              <span className="font-display text-lg font-black leading-none" style={{ color: dmgColor }}>
                {hud.damage}%
              </span>
              <span className="text-[9px] font-bold tracking-wider text-white/55 uppercase">KB</span>
            </div>
          )}

          <div className="hidden rounded-xl border border-white/12 bg-[#120b28]/65 px-3 py-2 text-xs font-semibold tracking-wider text-amber-200 uppercase backdrop-blur-md sm:block">
            {modeLabel}
          </div>
        </div>

        {/* Top-Right: Kill Feed + Audio / Exit Controls */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute (M)' : 'Mute (M)'}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#120b28]/72 text-white/85 backdrop-blur-md transition hover:border-cyan-400/50 active:scale-95 sm:h-9 sm:w-9"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-cyan-300" />}
            </button>
            <button
              type="button"
              onClick={onExitMatch}
              title="Exit to Lobby"
              className="flex h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-[#120b28]/72 px-3 text-xs font-semibold text-white/80 backdrop-blur-md transition hover:border-rose-400/50 hover:text-rose-200 active:scale-95 sm:h-9"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>

          {/* Kill / Elimination Feed */}
          <div className="mt-6 flex flex-col items-end gap-1 sm:mt-0 sm:gap-1.5">
            {hud.killFeed.map((evt) => (
              <div
                key={evt.id}
                className="animate-slide-in flex max-w-[58vw] items-center gap-1.5 rounded-lg border border-white/10 bg-[#120b28]/75 px-2.5 py-1 text-[11px] backdrop-blur-md sm:px-3 sm:py-1.5 sm:text-xs"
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
                    <span className="text-white/55">dropped into the clouds</span>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top-Center Shrink Warning Banner */}
      {hud.shrinkWarningText && hud.phase === 'playing' && (
        <div className="fixed top-[4.25rem] left-1/2 -translate-x-1/2 sm:top-6">
          <div className="flex animate-pulse items-center gap-2 rounded-full border border-amber-400/60 bg-gradient-to-r from-amber-500/30 via-rose-500/35 to-amber-500/30 px-3.5 py-1 text-[11px] font-extrabold whitespace-nowrap tracking-widest text-amber-100 uppercase shadow-[0_0_24px_rgba(255,107,53,0.45)] backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />
            {hud.shrinkWarningText}
          </div>
        </div>
      )}

      {/* Bottom HUD */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Controls Hint */}
        <div
          className={`hidden rounded-xl border border-white/10 bg-[#120b28]/60 px-3 py-2 text-[11px] text-white/65 backdrop-blur-md ${
            touch ? '' : 'md:block'
          }`}
        >
          <span className="font-mono text-white">WASD / Arrows</span> Steer &nbsp;·&nbsp;{' '}
          <span className="font-mono text-cyan-200">SPACE</span> Boost &nbsp;·&nbsp;{' '}
          <span className="font-mono text-amber-200">SHIFT / E</span> Power-Up
        </div>

        {/* Bottom-Center: Active Controls HUD or Spectator Banner */}
        <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-2.5 md:mx-0">
          {hud.localAlive ? (
            <>
              {/* Active Timed Buff Pills */}
              {(hud.superBoostRemaining > 0 || hud.shieldRemaining > 0) && (
                <div
                  className={
                    touch
                      ? 'fixed top-[6.5rem] left-1/2 flex -translate-x-1/2 items-center gap-2'
                      : 'flex items-center gap-2'
                  }
                >
                  {hud.superBoostRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/25 px-3 py-1 text-xs font-bold text-amber-100 shadow-[0_0_16px_rgba(255,208,0,0.4)] backdrop-blur-md">
                      <Flame className="h-3.5 w-3.5 text-amber-300" />
                      OVERDRIVE {hud.superBoostRemaining.toFixed(1)}s
                    </div>
                  )}
                  {hud.shieldRemaining > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-400/25 px-3 py-1 text-xs font-bold text-emerald-100 shadow-[0_0_16px_rgba(0,255,166,0.4)] backdrop-blur-md">
                      <Shield className="h-3.5 w-3.5 text-emerald-300" />
                      SHIELD {hud.shieldRemaining.toFixed(1)}s
                    </div>
                  )}
                </div>
              )}

              <div
                className={`w-full items-center gap-3 rounded-2xl border border-white/15 bg-[#120b28]/78 p-3 shadow-[0_12px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl ${
                  touch ? 'hidden' : 'flex'
                }`}
              >
                {/* Smash-Style Knockback Damage % Readout */}
                <div
                  className={`flex h-12 min-w-[82px] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 ${
                    dangerDamage
                      ? 'animate-pulse border-rose-400/70 bg-rose-500/20 shadow-[0_0_18px_rgba(255,51,85,0.4)]'
                      : 'border-white/12 bg-white/5'
                  }`}
                >
                  <div
                    className="font-display text-2xl leading-none font-black tracking-tight"
                    style={{ color: dmgColor }}
                  >
                    {hud.damage}%
                  </div>
                  <div className="mt-0.5 text-[9px] font-bold tracking-widest text-white/55 uppercase">
                    Knockback
                  </div>
                </div>

                {/* Boost Stamina Bar */}
                <div className="flex-1">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                    <span className="inline-flex items-center gap-1 text-cyan-200">
                      <Zap className="h-3.5 w-3.5 text-cyan-300" />
                      Boost
                    </span>
                    <span className="font-mono text-white/75">{Math.round(hud.stamina)}%</span>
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
                      No Power-Up
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Eliminated Spectator Banner */
            <div className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-[#120b28]/82 px-4 py-3 backdrop-blur-xl">
              <div className="flex items-center gap-2.5">
                <Eye className="h-4 w-4 text-cyan-300" />
                <div>
                  <div className="text-xs font-extrabold tracking-wider text-rose-300 uppercase">
                    Eliminated — Spectating
                  </div>
                  <div className="text-xs text-white/75">
                    Camera:{' '}
                    <span className="font-semibold text-white">
                      {hud.spectatingName ? `Following ${hud.spectatingName}` : 'Arena Overview'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCycleSpectator}
                className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-3 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-500/30 active:scale-95 sm:py-1.5"
              >
                {touch ? 'Switch Cam' : 'Switch Cam [Tab]'}
              </button>
            </div>
          )}
        </div>

        {/* Spacer for balanced desktop layout */}
        <div className="hidden w-44 md:block" />
      </div>
    </div>
  );
};
