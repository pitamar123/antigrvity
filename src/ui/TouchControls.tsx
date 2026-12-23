import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, HeartPulse, Magnet, Shield, ShieldPlus, Waves, Zap } from 'lucide-react';
import { POWERUP_META } from '../game/constants';
import type { HudSnapshot, PowerUpType } from '../types/game';

interface TouchControlsProps {
  hud: HudSnapshot;
  onStick: (x: number, y: number) => void;
  onBoost: (active: boolean) => void;
  onPowerUp: () => void;
  onQuickFlip: () => void;
}

const STICK_RADIUS = 56; // px the knob can travel from the base center

function PowerUpIcon({ type, className }: { type: PowerUpType; className?: string }) {
  if (type === 'shockwave') return <Waves className={className} />;
  if (type === 'super_boost') return <Flame className={className} />;
  if (type === 'heavy_armor') return <ShieldPlus className={className} />;
  if (type === 'anchor') return <Magnet className={className} />;
  if (type === 'repair') return <HeartPulse className={className} />;
  return <Shield className={className} />;
}

/**
 * On-screen controls for phones/tablets:
 *  - Dynamic virtual joystick (left side): push up = accelerate, left/right = steer, down = brake/reverse
 *  - Hold-to-boost button with stamina ring (right side; double-tap to Quick Flip!)
 *  - Power-Up / Quick-Flip button showing the currently held pickup
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onStick,
  onBoost,
  onPowerUp,
  onQuickFlip,
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const stickPointerRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const [stick, setStick] = useState<{ active: boolean; baseX: number; baseY: number; dx: number; dy: number }>({
    active: false,
    baseX: 0,
    baseY: 0,
    dx: 0,
    dy: 0,
  });
  const [boostHeld, setBoostHeld] = useState(false);

  const releaseAll = useCallback(() => {
    stickPointerRef.current = null;
    setStick((s) => ({ ...s, active: false, dx: 0, dy: 0 }));
    setBoostHeld(false);
    onStick(0, 0);
    onBoost(false);
  }, [onStick, onBoost]);

  // Make sure nothing stays "stuck" when the controls unmount or the page loses focus
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      onStick(0, 0);
      onBoost(false);
    };
  }, [releaseAll, onStick, onBoost]);

  const updateStick = (clientX: number, clientY: number) => {
    const ox = originRef.current.x;
    const oy = originRef.current.y;
    let dx = clientX - ox;
    let dy = clientY - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setStick((s) => ({ ...s, dx, dy }));
    onStick(dx / STICK_RADIUS, dy / STICK_RADIUS);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerRef.current !== null) return;
    e.preventDefault();
    stickPointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const margin = STICK_RADIUS + 12;
    const bx = Math.min(Math.max(e.clientX, rect.left + margin), rect.right - margin);
    const by = Math.min(Math.max(e.clientY, rect.top + margin), rect.bottom - margin);
    originRef.current = { x: bx, y: by };
    setStick({ active: true, baseX: bx - rect.left, baseY: by - rect.top, dx: 0, dy: 0 });
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerRef.current !== e.pointerId) return;
    stickPointerRef.current = null;
    setStick((s) => ({ ...s, active: false, dx: 0, dy: 0 }));
    onStick(0, 0);
  };

  const heldMeta = hud.heldPowerUp ? POWERUP_META[hud.heldPowerUp] : null;
  const isSkyball = hud.gameMode === 'skyball';
  const canFlipTap = isSkyball && !heldMeta && hud.flipReady;
  const stamina = Math.max(0, Math.min(100, hud.stamina));
  const superBoost = hud.superBoostRemaining > 0;
  const noContextMenu = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 select-none"
      style={{ touchAction: 'none' }}
      onContextMenu={noContextMenu}
    >
      {/* Joystick zone: lower-left ~55% of the screen */}
      <div
        ref={zoneRef}
        className="pointer-events-auto absolute bottom-0 left-0 h-[62%] w-[56%]"
        style={{ touchAction: 'none' }}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        onLostPointerCapture={handleStickUp}
      >
        {!stick.active && (
          <div
            className="absolute flex items-center justify-center rounded-full border-2 border-dashed border-white/25 bg-white/5 text-[10px] font-bold tracking-widest text-white/40 uppercase"
            style={{
              width: STICK_RADIUS * 2 + 24,
              height: STICK_RADIUS * 2 + 24,
              left: 'max(1.25rem, env(safe-area-inset-left))',
              bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            }}
          >
            Steer
          </div>
        )}
        {stick.active && (
          <>
            <div
              className="absolute rounded-full border-2 border-cyan-300/45 bg-cyan-300/10"
              style={{
                width: STICK_RADIUS * 2 + 24,
                height: STICK_RADIUS * 2 + 24,
                left: stick.baseX - STICK_RADIUS - 12,
                top: stick.baseY - STICK_RADIUS - 12,
              }}
            />
            <div
              className="absolute rounded-full border border-white/70 bg-gradient-to-b from-cyan-200/90 to-cyan-400/70 shadow-[0_0_22px_rgba(0,245,255,0.55)]"
              style={{
                width: 56,
                height: 56,
                left: stick.baseX + stick.dx - 28,
                top: stick.baseY + stick.dy - 28,
              }}
            />
          </>
        )}
      </div>

      {/* Right-side action buttons */}
      <div
        className="pointer-events-none absolute flex items-end gap-4"
        style={{
          right: 'max(1rem, env(safe-area-inset-right))',
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Power-Up / Quick-Flip button */}
        <button
          type="button"
          aria-label={heldMeta ? 'Use power-up' : 'Quick flip'}
          disabled={!heldMeta && !canFlipTap}
          onPointerDown={(e) => {
            e.preventDefault();
            if (heldMeta) onPowerUp();
            else if (canFlipTap) onQuickFlip();
          }}
          onContextMenu={noContextMenu}
          className="pointer-events-auto mb-16 flex h-[76px] w-[76px] flex-col items-center justify-center gap-0.5 rounded-full border-2 text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-md transition active:scale-90"
          style={{
            touchAction: 'none',
            borderColor: heldMeta
              ? heldMeta.color
              : canFlipTap
                ? '#fbbf24'
                : 'rgba(255,255,255,0.18)',
            backgroundColor: heldMeta
              ? `${heldMeta.color}33`
              : canFlipTap
                ? 'rgba(251,191,36,0.22)'
                : 'rgba(18,11,40,0.45)',
            color: heldMeta ? heldMeta.color : canFlipTap ? '#fde68a' : 'rgba(255,255,255,0.35)',
            boxShadow: heldMeta
              ? `0 0 24px ${heldMeta.color}66`
              : canFlipTap
                ? '0 0 20px rgba(251,191,36,0.45)'
                : 'none',
          }}
        >
          {hud.heldPowerUp && heldMeta ? (
            <>
              <PowerUpIcon type={hud.heldPowerUp} className="h-6 w-6" />
              <span className="text-white">{heldMeta.shortLabel}</span>
            </>
          ) : isSkyball ? (
            <span className="px-1 text-center leading-tight font-black">
              {hud.flipReady ? 'FLIP!' : 'FLIP'}
            </span>
          ) : (
            <span className="px-1 text-center leading-tight">No power</span>
          )}
        </button>

        {/* Boost button with stamina ring */}
        <button
          type="button"
          aria-label="Boost"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setBoostHeld(true);
            onBoost(true);
          }}
          onPointerUp={() => {
            setBoostHeld(false);
            onBoost(false);
          }}
          onPointerCancel={() => {
            setBoostHeld(false);
            onBoost(false);
          }}
          onLostPointerCapture={() => {
            setBoostHeld(false);
            onBoost(false);
          }}
          onContextMenu={noContextMenu}
          className="pointer-events-auto relative flex h-[104px] w-[104px] items-center justify-center rounded-full transition active:scale-95"
          style={{
            touchAction: 'none',
            background: `conic-gradient(${superBoost ? '#ffd000' : '#00f5ff'} ${stamina * 3.6}deg, rgba(255,255,255,0.12) 0deg)`,
            boxShadow: boostHeld || hud.boosting ? '0 0 32px rgba(0,245,255,0.65)' : '0 0 16px rgba(0,245,255,0.25)',
          }}
        >
          <span
            className={`flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full border border-white/25 backdrop-blur-md ${
              boostHeld ? 'bg-cyan-400/45' : 'bg-[#111622]/80'
            }`}
          >
            <Zap className="h-7 w-7 text-cyan-200" />
            <span className="text-[11px] font-extrabold tracking-widest text-white uppercase">Boost</span>
          </span>
        </button>
      </div>
    </div>
  );
};
