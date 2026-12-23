import React from 'react';
import { ArrowLeft, Bot, Crown, Flame, RotateCcw, Trophy, Vote } from 'lucide-react';
import type { GameMode, HudSnapshot } from '../types/game';

interface ScoreboardModalProps {
  hud: HudSnapshot;
  isSolo: boolean;
  isHost: boolean;
  selfId: string;
  modeVotes: { skycrash: number; skyball: number };
  localVote: GameMode | null;
  onVoteMode: (mode: GameMode) => void;
  onPlayAgain: (modeOverride?: GameMode) => void;
  onBackToLobby: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  hud,
  isSolo,
  isHost,
  selfId,
  modeVotes,
  localVote,
  onVoteMode,
  onPlayAgain,
  onBackToLobby,
}) => {
  const canRestart = isSolo || isHost;
  const isSkyball = hud.gameMode === 'skyball';

  const winningVoteMode: GameMode =
    modeVotes.skyball > modeVotes.skycrash
      ? 'skyball'
      : modeVotes.skycrash > modeVotes.skyball
        ? 'skycrash'
        : hud.gameMode;

  return (
    <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-[#090616]/55 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#111622]/92 p-4 shadow-[0_24px_72px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-7 [@media(max-height:500px)]:p-3">
        {/* Winner Spotlight */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/20 shadow-[0_0_28px_rgba(255,208,0,0.35)]">
            <Trophy className="h-7 w-7 text-amber-300" />
          </div>
          <div className="mt-3 text-xs font-bold tracking-[0.25em] text-amber-300 uppercase">
            {isSkyball
              ? hud.skyballOvertime
                ? 'Overtime Golden Goal Victory'
                : 'SKYBALL Final Whistle'
              : 'Last Craft Standing'}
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

          {isSkyball && (
            <div className="mt-2.5 inline-flex items-center gap-4 rounded-2xl border border-white/12 bg-white/6 px-5 py-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-wider text-cyan-300 uppercase">Cyan</span>
                <span className="font-display text-2xl font-black text-white">
                  {hud.skyballScoreCyan}
                </span>
              </div>
              <span className="text-sm font-bold text-white/35">–</span>
              <div className="flex items-center gap-2">
                <span className="font-display text-2xl font-black text-white">
                  {hud.skyballScoreOrange}
                </span>
                <span className="text-xs font-bold tracking-wider text-orange-300 uppercase">
                  Orange
                </span>
              </div>
            </div>
          )}
        </div>

        {/* End-of-Match MVP Awards Strip */}
        {hud.mvpHighlights.length > 0 && (
          <div
            className={`mt-4 grid gap-2 ${
              hud.mvpHighlights.length === 1
                ? 'grid-cols-1'
                : hud.mvpHighlights.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-3'
            }`}
          >
            {hud.mvpHighlights.map((award) => (
              <div
                key={award.label}
                className="flex flex-col items-center rounded-2xl border border-white/12 bg-white/6 px-2.5 py-2 text-center"
              >
                <span className="text-[9px] font-extrabold tracking-widest text-amber-300/90 uppercase">
                  {award.label}
                </span>
                <span
                  className="mt-0.5 max-w-full truncate text-xs font-bold"
                  style={{ color: award.playerColor }}
                >
                  {award.playerName}
                </span>
                <span className="font-mono text-[11px] font-extrabold text-white/85">
                  {award.statText}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Rankings Table */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/12 bg-white/5">
          <div className="grid grid-cols-[44px_1fr_56px_62px_54px] border-b border-white/10 bg-white/5 px-4 py-2 text-[11px] font-bold tracking-wider text-white/55 uppercase">
            <span>{isSkyball ? 'Team' : 'Rank'}</span>
            <span>Pilot</span>
            <span className="text-right">{isSkyball ? 'Goals' : 'KOs'}</span>
            <span className="text-right">{isSkyball ? 'Saves' : 'Time'}</span>
            <span className="text-right">Wins</span>
          </div>

          <div className="max-h-44 divide-y divide-white/8 overflow-y-auto sm:max-h-52">
            {hud.scoreboard.map((row) => {
              const isSelf = row.id === selfId;
              const isFirst = row.placement === 1;
              const mins = Math.floor(row.survivalSec / 60);
              const secs = row.survivalSec % 60;
              return (
                <div
                  key={row.id}
                  className={`grid grid-cols-[44px_1fr_56px_62px_54px] items-center px-4 py-2.5 text-sm ${
                    isFirst ? 'bg-amber-400/10' : isSelf ? 'bg-cyan-400/10' : ''
                  }`}
                >
                  <div className="font-display font-bold text-white/85">
                    {isSkyball ? (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          row.team === 'orange'
                            ? 'bg-orange-500/25 text-orange-200'
                            : 'bg-cyan-500/25 text-cyan-200'
                        }`}
                      >
                        {row.team === 'orange' ? 'ORG' : 'CYN'}
                      </span>
                    ) : isFirst ? (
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
                  <div className="text-right font-mono text-xs font-bold text-emerald-200">
                    {isSkyball ? row.saves : `${mins}:${String(secs).padStart(2, '0')}`}
                  </div>
                  <div className="text-right font-mono font-bold text-amber-200">{row.totalWins}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Between-Round Mode Vote (Multiplayer) or Quick Mode Switch (Solo) */}
        <div className="mt-4 rounded-2xl border border-white/12 bg-white/5 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-white/70 uppercase">
            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <Vote className="h-3.5 w-3.5" />
              {isSolo ? 'Next Match Mode' : 'Vote Next Game'}
            </span>
            {!isSolo && (
              <span className="text-[10px] font-medium text-white/50">
                Leading: {winningVoteMode === 'skyball' ? 'SKYBALL' : 'SKYCRASH'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => (isSolo ? onPlayAgain('skycrash') : onVoteMode('skycrash'))}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
                localVote === 'skycrash'
                  ? 'border-amber-300/75 bg-amber-400/22 text-amber-100'
                  : 'border-white/12 bg-white/6 text-white/80 hover:border-white/30'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                SKYCRASH
              </span>
              {!isSolo && (
                <span className="rounded-full bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">
                  {modeVotes.skycrash}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (isSolo ? onPlayAgain('skyball') : onVoteMode('skyball'))}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
                localVote === 'skyball'
                  ? 'border-cyan-300/75 bg-cyan-400/22 text-cyan-100'
                  : 'border-white/12 bg-white/6 text-white/80 hover:border-white/30'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-cyan-300" />
                SKYBALL
              </span>
              {!isSolo && (
                <span className="rounded-full bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">
                  {modeVotes.skyball}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 flex flex-col gap-2.5 sm:mt-5 sm:flex-row [@media(max-height:500px)]:flex-row">
          {canRestart ? (
            <button
              type="button"
              onClick={() => onPlayAgain()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(0,245,255,0.35)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4 stroke-[2.5]" />
              {isSolo
                ? `Play Again (${isSkyball ? 'SKYBALL' : 'SKYCRASH'})`
                : `Start ${winningVoteMode === 'skyball' ? 'SKYBALL' : 'SKYCRASH'}`}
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
