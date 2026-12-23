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
      ? 'bg-emerald-400'
      : quality === 'fair'
        ? 'bg-amber-400'
        : 'bg-rose-400';

  const textColor =
    quality === 'excellent' || quality === 'good'
      ? 'text-emerald-200'
      : quality === 'fair'
        ? 'text-amber-200'
        : 'text-rose-200';

  const label = reconnecting
    ? 'Reconn…'
    : pingMs !== null
      ? `${pingMs} ms`
      : isHost
        ? 'Host'
        : 'Live';

  return (
    <div
      title={`Connection: ${quality}${pingMs !== null ? ` (${pingMs} ms)` : ''}`}
      className={`inline-flex items-center gap-1.5 rounded-xl border bg-[#111622]/78 backdrop-blur-md ${
        reconnecting
          ? 'animate-pulse border-amber-400/60'
          : quality === 'poor'
            ? 'border-rose-400/45'
            : 'border-white/15'
      } ${compact ? 'h-11 px-2.5 sm:h-9' : 'h-11 px-3'}`}
    >
      {/* 3-Bar Signal Strength Meter */}
      <div className="flex items-end gap-[2px]">
        <span
          className={`h-1.5 w-1 rounded-sm ${activeBars >= 1 ? barColor : 'bg-white/20'}`}
        />
        <span
          className={`h-2.5 w-1 rounded-sm ${activeBars >= 2 ? barColor : 'bg-white/20'}`}
        />
        <span
          className={`h-3.5 w-1 rounded-sm ${activeBars >= 3 ? barColor : 'bg-white/20'}`}
        />
      </div>
      <span className={`font-mono text-[11px] font-bold ${textColor}`}>{label}</span>
    </div>
  );
};
