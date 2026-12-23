import React from 'react';
import { ArrowLeft, Bot, Crown, RotateCcw, Trophy } from 'lucide-react';
import type { HudSnapshot } from '../types/game';

interface ScoreboardModalProps {
  hud: HudSnapshot;
  isSolo: boolean;
  isHost: boolean;
  selfId: string;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  hud,
  isSolo,
  isHost,
  selfId,
  onPlayAgain,
  onBackToLobby,
}) => {
  const canRestart = isSolo || isHost;

  return (
    <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-[#090616]/55 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#111622]/90 p-4 shadow-[0_24px_72px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-7 [@media(max-height:500px)]:p-3">
        {/* Winner Spotlight */}
        <div className="flex flex-col items-center text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/20 shadow-[0_0_28px_rgba(255,208,0,0.35)]"
          >
            <Trophy className="h-7 w-7 text-amber-300" />
          </div>
          <div className="mt-3 text-xs font-bold tracking-[0.25em] text-amber-300 uppercase">
            Last Craft Standing
          </div>
          <h2
            className="font-display mt-1 text-3xl font-black tracking-wide sm:text-4xl"
            style={{
              color: hud.winnerColor ?? '#ffffff',
              textShadow: `0 0 24px ${hud.winnerColor ?? '#00f5ff'}66`,
            }}
          >
            {hud.winnerName ?? 'Winner'} Wins!
          </h2>
        </div>

        {/* Rankings Table */}
        <div className="mt-5 overflow-hidden rounded-2xl border border-white/12 bg-white/5">
          <div className="grid grid-cols-[44px_1fr_72px_68px] border-b border-white/10 bg-white/5 px-4 py-2 text-[11px] font-bold tracking-wider text-white/55 uppercase">
            <span>Rank</span>
            <span>Pilot</span>
            <span className="text-right">KOs</span>
            <span className="text-right">Wins</span>
          </div>

          <div className="max-h-48 divide-y sm:max-h-60 divide-white/8 overflow-y-auto">
            {hud.scoreboard.map((row) => {
              const isSelf = row.id === selfId;
              const isFirst = row.placement === 1;
              return (
                <div
                  key={row.id}
                  className={`grid grid-cols-[44px_1fr_72px_68px] items-center px-4 py-2.5 text-sm ${
                    isFirst ? 'bg-amber-400/10' : isSelf ? 'bg-cyan-400/10' : ''
                  }`}
                >
                  <div className="font-display font-bold text-white/85">
                    {isFirst ? (
                      <Crown className="h-4 w-4 text-amber-300" />
                    ) : (
                      `#${row.placement}`
                    )}
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: row.color,
                        boxShadow: `0 0 10px ${row.color}`,
                      }}
                    />
                    <span className="truncate font-semibold text-white">{row.nickname}</span>
                    {isSelf && (
                      <span className="rounded bg-white/12 px-1.5 py-0.5 text-[10px] font-semibold text-white/75">
                        YOU
                      </span>
                    )}
                    {row.isBot && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-200">
                        <Bot className="h-2.5 w-2.5" />
                        BOT
                      </span>
                    )}
                  </div>
                  <div className="text-right font-mono font-bold text-cyan-200">{row.knockouts}</div>
                  <div className="text-right font-mono font-bold text-amber-200">{row.totalWins}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 flex flex-col gap-2.5 sm:mt-6 sm:flex-row [@media(max-height:500px)]:flex-row">
          {canRestart ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(0,245,255,0.35)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4 stroke-[2.5]" />
              Play Again
            </button>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-xs font-medium text-white/75">
              Waiting for Host to start next round…
            </div>
          )}

          <button
            type="button"
            onClick={onBackToLobby}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/8 px-5 py-3 text-sm font-bold text-white/90 transition hover:bg-white/15 active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            {isSolo || isHost ? 'Lobby' : 'Leave'}
          </button>
        </div>
      </div>
    </div>
  );
};
