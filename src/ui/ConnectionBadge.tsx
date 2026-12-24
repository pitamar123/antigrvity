import React from 'react';
import type { ConnectionQuality } from '../types/game';

interface ConnectionBadgeProps {
  pingMs: number | null;
  quality: ConnectionQuality;
  reconnecting?: boolean;
  isHost?: boolean;
  compact?: boolean;
}

export const ConnectionBadge: React.FC<ConnectionBadgeProps> = ({
  pingMs,
  quality,
  reconnecting = false,
  isHost = false,
  compact = false,
}) => {
  const activeBars =
    quality === 'excellent'
      ? 3
      : quality === 'good'
        ? 3
        : quality === 'fair'
          ? 2
          : quality === 'poor'
            ? 1
            : 0;

  const barColor =
    quality === 'excellent' || quality === 'good'
      ? 'bg-[#00F0FF]'
      : quality === 'fair'
        ? 'bg-[#FCEE0A]'
        : 'bg-[#FF0055]';

  const textColor =
    quality === 'excellent' || quality === 'good'
      ? 'text-[#00F0FF]'
      : quality === 'fair'
        ? 'text-[#FCEE0A]'
        : 'text-[#FF0055]';

  const label = reconnecting
    ? 'RECONN…'
    : pingMs !== null
      ? `${pingMs}ms`
      : isHost
        ? 'HOST'
        : 'LIVE';

  return (
    <div
      title={`Connection: ${quality}${pingMs !== null ? ` (${pingMs} ms)` : ''}`}
      className={`cyber-cut-sm inline-flex items-center gap-1.5 border bg-[#07070D]/88 backdrop-blur-md ${
        reconnecting
          ? 'animate-pulse border-[#FCEE0A]/80 shadow-[0_0_12px_rgba(252,238,10,0.3)]'
          : quality === 'poor'
            ? 'border-[#FF0055]/70'
            : 'border-[#00F0FF]/45'
      } ${compact ? 'h-11 px-2.5 sm:h-9' : 'h-11 px-3'}`}
    >
      {/* 3-Bar Signal Strength Meter */}
      <div className="flex items-end gap-[2px]">
        <span
          className={`h-1.5 w-1 ${activeBars >= 1 ? barColor : 'bg-white/15'}`}
        />
        <span
          className={`h-2.5 w-1 ${activeBars >= 2 ? barColor : 'bg-white/15'}`}
        />
        <span
          className={`h-3.5 w-1 ${activeBars >= 3 ? barColor : 'bg-white/15'}`}
        />
      </div>
      <span className={`font-mono text-[11px] font-bold tracking-wider ${textColor}`}>{label}</span>
    </div>
  );
};
