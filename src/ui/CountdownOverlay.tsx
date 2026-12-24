import React from 'react';
import { Compass, Crown, Trophy } from 'lucide-react';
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
  const label =
    value > 0
      ? String(value)
      : gameMode === 'skyball'
        ? 'KICKOFF!'
        : gameMode === 'skyking'
          ? 'CAPTURE!'
          : 'CRASH!';

  const modeHeader =
    gameMode === 'skyball'
      ? 'SKYBALL // ROCKET SOCCER'
      : gameMode === 'skyking'
        ? 'SKYKING // NEON ZONE CONTROL'
        : 'SKYCRASH // ARENA KNOCKOUT';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center px-4">
      {/* Map Intro Banner (shown at match start, hidden on quick post-goal kickoffs) */}
      {!isKickoff && (
        <div
          className="cyber-cut relative mb-4 flex flex-col items-center border bg-[#07070D]/90 px-6 py-3.5 text-center backdrop-blur-xl sm:mb-6 sm:px-8 sm:py-4"
          style={{
            borderColor: `${mapBadgeColor}99`,
            boxShadow: `0 0 36px ${mapBadgeColor}38, 0 14px 42px rgba(0,0,0,0.72)`,
          }}
        >
          <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[3px]" />
          <div
            className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.28em] uppercase sm:text-[11px]"
            style={{ color: mapBadgeColor }}
          >
            {gameMode === 'skyball' ? (
              <Trophy className="h-3.5 w-3.5" />
            ) : gameMode === 'skyking' ? (
              <Crown className="h-3.5 w-3.5" />
            ) : (
              <Compass className="h-3.5 w-3.5" />
            )}
            {modeHeader} · {vehicleLabel}
          </div>
          <div className="font-display cyber-glitch-subtle mt-1 text-2xl font-black tracking-wider text-[#FCEE0A] uppercase sm:text-4xl">
            {mapName}
          </div>
          <div className="mt-0.5 text-xs font-semibold tracking-wide text-[#00F0FF]/85 sm:text-sm">
            {mapSubtitle}
          </div>
          {gameMode === 'skycrash' && arenaTierLabel && startingArenaRings && (
            <div className="cyber-cut-sm mt-2 inline-flex items-center gap-1.5 border border-[#FCEE0A]/45 bg-[#FCEE0A]/12 px-3 py-0.5 text-[10px] font-black tracking-widest text-[#FCEE0A] uppercase">
              <span>{arenaTierLabel}</span>
              <span className="text-[#00F0FF]/55">//</span>
              <span>{startingArenaRings} RINGS</span>
              {totalCount ? (
                <>
                  <span className="text-[#00F0FF]/55">//</span>
                  <span>{totalCount} PILOTS</span>
                </>
              ) : null}
            </div>
          )}
          {gameMode === 'skyking' && (
            <div className="cyber-cut-sm mt-2 inline-flex items-center gap-1.5 border border-[#FF0055]/60 bg-[#FF0055]/14 px-3 py-0.5 text-[10px] font-black tracking-widest text-[#FCEE0A] uppercase">
              <span>FIRST TO 100 PTS</span>
              <span className="text-[#00F0FF]/65">//</span>
              <span>FAST 2.5s RESPAWNS</span>
              <span className="text-[#00F0FF]/65">//</span>
              <span>+18 REGICIDE</span>
            </div>
          )}
        </div>
      )}

      {/* Big 3-2-1-GO Pop */}
      <div key={label} className="animate-countdown-pop flex flex-col items-center text-center">
        <div
          className={`font-display cyber-glitch-title font-black tracking-wider ${
            isGo
              ? 'bg-gradient-to-r from-[#FCEE0A] via-[#00F0FF] to-[#FF0055] bg-clip-text text-6xl text-transparent sm:text-8xl'
              : 'text-8xl text-[#FCEE0A] sm:text-9xl'
          }`}
          style={{
            textShadow: isGo
              ? '0 0 48px rgba(0,240,255,0.75)'
              : `0 0 42px ${mapBadgeColor}cc`,
          }}
        >
          {label}
        </div>
        {!isGo && (
          <div className="cyber-cut-sm mt-2 border border-[#00F0FF]/50 bg-[#07070D]/85 px-4 py-1 text-xs font-black tracking-[0.28em] text-[#00F0FF] uppercase backdrop-blur-md">
            {isKickoff ? 'KICKOFF // ENGAGE' : 'NEURAL LINK // READY'}
          </div>
        )}
      </div>
    </div>
  );
};
