import React from 'react';
import { Compass, Trophy } from 'lucide-react';
import type { GameMode } from '../types/game';

interface CountdownOverlayProps {
  value: number; // 3, 2, 1, 0
  gameMode: GameMode;
  isKickoff: boolean;
  mapName: string;
  mapSubtitle: string;
  mapBadgeColor: string;
  vehicleLabel: string;
  arenaTierLabel?: string;
  startingArenaRings?: number;
  totalCount?: number;
}

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({
  value,
  gameMode,
  isKickoff,
  mapName,
  mapSubtitle,
  mapBadgeColor,
  vehicleLabel,
  arenaTierLabel,
  startingArenaRings,
  totalCount,
}) => {
  const isGo = value === 0;
  const label = value > 0 ? String(value) : gameMode === 'skyball' ? 'KICKOFF!' : 'CRASH!';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center px-4">
      {/* Map Intro Banner (shown at match start, hidden on quick post-goal kickoffs) */}
      {!isKickoff && (
        <div
          className="mb-4 flex flex-col items-center rounded-2xl border bg-[#0e1320]/82 px-5 py-3 text-center shadow-[0_14px_44px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:mb-6 sm:px-7 sm:py-3.5"
          style={{
            borderColor: `${mapBadgeColor}66`,
            boxShadow: `0 0 32px ${mapBadgeColor}30, 0 14px 40px rgba(0,0,0,0.55)`,
          }}
        >
          <div
            className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.26em] uppercase sm:text-[11px]"
            style={{ color: mapBadgeColor }}
          >
            {gameMode === 'skyball' ? (
              <Trophy className="h-3.5 w-3.5" />
            ) : (
              <Compass className="h-3.5 w-3.5" />
            )}
            {gameMode === 'skyball' ? 'SKYBALL ROCKET SOCCER' : 'SKYCRASH KNOCKOUT'} · {vehicleLabel}
          </div>
          <div className="font-display mt-1 text-2xl font-black tracking-wide text-white uppercase sm:text-4xl">
            {mapName}
          </div>
          <div className="mt-0.5 text-xs font-medium text-white/70 sm:text-sm">{mapSubtitle}</div>
          {gameMode === 'skycrash' && arenaTierLabel && startingArenaRings && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-0.5 text-[10px] font-extrabold tracking-widest text-amber-200 uppercase">
              <span>{arenaTierLabel}</span>
              <span className="text-white/35">·</span>
              <span>{startingArenaRings} Rings</span>
              {totalCount ? (
                <>
                  <span className="text-white/35">·</span>
                  <span>{totalCount} Pilots</span>
                </>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* Big 3-2-1-GO Pop */}
      <div key={label} className="animate-countdown-pop flex flex-col items-center text-center">
        <div
          className={`font-display font-black tracking-wider drop-shadow-[0_10px_40px_rgba(0,0,0,0.65)] ${
            isGo
              ? 'bg-gradient-to-r from-amber-300 via-white to-cyan-300 bg-clip-text text-6xl text-transparent sm:text-8xl'
              : 'text-8xl text-white sm:text-9xl'
          }`}
          style={{
            textShadow: isGo
              ? '0 0 42px rgba(0,245,255,0.65)'
              : `0 0 36px ${mapBadgeColor}bf`,
          }}
        >
          {label}
        </div>
        {!isGo && (
          <div className="mt-2 rounded-full border border-white/15 bg-[#120b28]/70 px-4 py-1 text-xs font-semibold tracking-[0.25em] text-cyan-200 uppercase backdrop-blur-md">
            {isKickoff ? 'Kickoff Reset' : 'Engines Ready'}
          </div>
        )}
      </div>
    </div>
  );
};
