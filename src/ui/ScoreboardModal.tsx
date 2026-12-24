import React from 'react';
import { ArrowLeft, Bot, Crown, Flame, RotateCcw, Trophy, Vote } from 'lucide-react';
import { getNeonSwatchBackground, getUiTextColor, isRgbChroma } from '../game/constants';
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
  const winnerUiColor = getUiTextColor(hud.winnerColor ?? '#FCEE0A');

  const winningVoteMode: GameMode =
    modeVotes.skyball > modeVotes.skycrash
      ? 'skyball'
      : modeVotes.skycrash > modeVotes.skyball
        ? 'skycrash'
        : hud.gameMode;

  return (
    <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-[#07070D]/72 backdrop-blur-md">
      <div className="cyber-cut-lg relative max-h-full w-full max-w-lg overflow-y-auto border border-[#00F0FF]/45 bg-[#07070D]/95 p-4 shadow-[0_0_52px_rgba(0,240,255,0.22),0_24px_72px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-7 [@media(max-height:500px)]:p-3">
        <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[3px]" />

        {/* Winner Spotlight */}
        <div className="flex flex-col items-center text-center">
          <div className="cyber-cut-sm flex h-14 w-14 items-center justify-center border border-[#FCEE0A]/75 bg-[#FCEE0A]/15 shadow-[0_0_28px_rgba(252,238,10,0.4)]">
            <Trophy className="h-7 w-7 text-[#FCEE0A]" />
          </div>
          <div className="mt-3 text-[11px] font-black tracking-[0.28em] text-[#00F0FF] uppercase">
            {isSkyball
              ? hud.skyballOvertime
                ? 'OVERTIME // GOLDEN GOAL VICTORY'
                : 'SKYBALL // FINAL WHISTLE'
              : 'SKYCRASH // LAST CRAFT STANDING'}
          </div>
          <h2
            className="font-display cyber-glitch-subtle mt-1 text-3xl font-black tracking-wide uppercase sm:text-4xl"
            style={{
              color: winnerUiColor,
              textShadow: `0 0 26px ${winnerUiColor}88`,
            }}
          >
            {hud.winnerName ?? 'Winner'} Wins!
          </h2>

          {isSkyball && (
            <div className="cyber-cut-sm mt-2.5 inline-flex items-center gap-4 border border-[#00F0FF]/35 bg-[#0D0E1A]/90 px-5 py-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider text-[#00F0FF] uppercase">Cyan</span>
                <span className="font-display text-2xl font-black text-white">
                  {hud.skyballScoreCyan}
                </span>
              </div>
              <span className="text-sm font-black text-[#FCEE0A]">//</span>
              <div className="flex items-center gap-2">
                <span className="font-display text-2xl font-black text-white">
                  {hud.skyballScoreOrange}
                </span>
                <span className="text-xs font-black tracking-wider text-[#FF6B00] uppercase">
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
                className="cyber-cut-sm flex flex-col items-center border border-[#FCEE0A]/30 bg-[#0D0E1A]/90 px-2.5 py-2 text-center"
              >
                <span className="text-[9px] font-black tracking-widest text-[#FCEE0A] uppercase">
                  {award.label}
                </span>
                <span
                  className="mt-0.5 max-w-full truncate text-xs font-bold"
                  style={{ color: getUiTextColor(award.playerColor) }}
                >
                  {award.playerName}
                </span>
                <span className="font-mono text-[11px] font-extrabold text-[#00F0FF]">
                  {award.statText}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Rankings Table */}
        <div className="cyber-cut mt-4 overflow-hidden border border-[#00F0FF]/25 bg-[#0D0E1A]/85">
          <div className="grid grid-cols-[44px_1fr_56px_62px_54px] border-b border-[#00F0FF]/20 bg-[#07070D]/90 px-4 py-2 text-[10px] font-black tracking-widest text-[#00F0FF]/80 uppercase">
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
              const chroma = isRgbChroma(row.color);
              return (
                <div
                  key={row.id}
                  className={`grid grid-cols-[44px_1fr_56px_62px_54px] items-center px-4 py-2.5 text-sm ${
                    isFirst ? 'bg-[#FCEE0A]/12' : isSelf ? 'bg-[#00F0FF]/10' : ''
                  }`}
                >
                  <div className="font-display font-bold text-white/90">
                    {isSkyball ? (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-black uppercase ${
                          row.team === 'orange'
                            ? 'bg-[#FF6B00]/25 text-[#FF6B00]'
                            : 'bg-[#00F0FF]/20 text-[#00F0FF]'
                        }`}
                      >
                        {row.team === 'orange' ? 'ORG' : 'CYN'}
                      </span>
                    ) : isFirst ? (
                      <Crown className="h-4 w-4 text-[#FCEE0A]" />
                    ) : (
                      `#${row.placement}`
                    )}
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className={`h-3 w-3 shrink-0 rounded-full ${chroma ? 'animate-rgb-chroma' : ''}`}
                      style={
                        chroma
                          ? undefined
                          : {
                              background: getNeonSwatchBackground(row.color),
                              boxShadow: `0 0 10px ${row.color}`,
                            }
                      }
                    />
                    <span className="truncate font-semibold text-white">{row.nickname}</span>
                    {isSelf && (
                      <span className="border border-[#00F0FF]/40 bg-[#00F0FF]/15 px-1.5 py-0.5 text-[9px] font-black text-[#00F0FF]">
                        YOU
                      </span>
                    )}
                    {row.isBot && (
                      <span className="inline-flex items-center gap-0.5 border border-[#9D00FF]/45 bg-[#9D00FF]/20 px-1.5 py-0.5 text-[9px] font-black text-[#d8b4fe]">
                        <Bot className="h-2.5 w-2.5" />
                        AI
                      </span>
                    )}
                  </div>
                  <div className="text-right font-mono font-bold text-[#00F0FF]">{row.knockouts}</div>
                  <div className="text-right font-mono text-xs font-bold text-[#39FF14]">
                    {isSkyball ? row.saves : `${mins}:${String(secs).padStart(2, '0')}`}
                  </div>
                  <div className="text-right font-mono font-bold text-[#FCEE0A]">{row.totalWins}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Between-Round Mode Vote (Multiplayer) or Quick Mode Switch (Solo) */}
        <div className="cyber-cut mt-4 border border-[#9D00FF]/35 bg-[#0D0E1A]/85 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-black tracking-widest text-white/75 uppercase">
            <span className="inline-flex items-center gap-1.5 text-[#FCEE0A]">
              <Vote className="h-3.5 w-3.5" />
              {isSolo ? 'NEXT PROTOCOL' : 'VOTE NEXT GAME'}
            </span>
            {!isSolo && (
              <span className="text-[10px] font-bold text-[#00F0FF]">
                LEADING: {winningVoteMode === 'skyball' ? 'SKYBALL' : 'SKYCRASH'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => (isSolo ? onPlayAgain('skycrash') : onVoteMode('skycrash'))}
              className={`cyber-cut-sm flex items-center justify-between border px-3 py-2 text-xs font-black tracking-wider uppercase transition active:scale-[0.98] ${
                localVote === 'skycrash'
                  ? 'border-[#FCEE0A] bg-[#FCEE0A]/20 text-[#FCEE0A] shadow-[0_0_16px_rgba(252,238,10,0.3)]'
                  : 'border-white/15 bg-[#07070D]/80 text-white/80 hover:border-[#FCEE0A]/55'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-[#FCEE0A]" />
                SKYCRASH
              </span>
              {!isSolo && (
                <span className="bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">
                  {modeVotes.skycrash}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (isSolo ? onPlayAgain('skyball') : onVoteMode('skyball'))}
              className={`cyber-cut-sm flex items-center justify-between border px-3 py-2 text-xs font-black tracking-wider uppercase transition active:scale-[0.98] ${
                localVote === 'skyball'
                  ? 'border-[#00F0FF] bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.3)]'
                  : 'border-white/15 bg-[#07070D]/80 text-white/80 hover:border-[#00F0FF]/55'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-[#00F0FF]" />
                SKYBALL
              </span>
              {!isSolo && (
                <span className="bg-white/12 px-2 py-0.5 font-mono text-[11px] text-white">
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
              className="cyber-cut-sm flex flex-1 items-center justify-center gap-2 bg-[#FCEE0A] px-4 py-3 text-sm font-black tracking-wider text-[#07070D] uppercase shadow-[0_0_26px_rgba(252,238,10,0.45)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4 stroke-[2.6]" />
              {isSolo
                ? `REDEPLOY (${isSkyball ? 'SKYBALL' : 'SKYCRASH'})`
                : `LAUNCH ${winningVoteMode === 'skyball' ? 'SKYBALL' : 'SKYCRASH'}`}
            </button>
          ) : (
            <div className="cyber-cut-sm flex flex-1 items-center justify-center border border-[#00F0FF]/25 bg-[#0D0E1A]/80 px-4 py-3 text-xs font-bold tracking-wider text-[#00F0FF]/80 uppercase">
              Awaiting Host Deployment…
            </div>
          )}

          <button
            type="button"
            onClick={onBackToLobby}
            className="cyber-cut-sm flex items-center justify-center gap-2 border border-[#FF0055]/50 bg-[#FF0055]/15 px-5 py-3 text-sm font-black tracking-wider text-[#FF0055] uppercase transition hover:bg-[#FF0055]/25 active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            {isSolo || isHost ? 'Lobby' : 'Leave'}
          </button>
        </div>
      </div>
    </div>
  );
};
