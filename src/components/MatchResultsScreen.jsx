import React, { useState } from 'react';
import { Trophy, FileSpreadsheet, Home, RotateCcw } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { formatOvers } from '../shared/cricketEngine.js';
import ScorecardModal from './ScorecardModal.jsx';

export default function MatchResultsScreen() {
  const { roomState, leaveRoom, setScreen } = useGame();
  const [scorecardOpen, setScorecardOpen] = useState(false);

  const match = roomState?.match;
  if (!match) return null;

  const inn1 = match.innings[0];
  const inn2 = match.innings[1];
  const team1 = match.teams[inn1.battingTeamIndex];
  const team2 = match.teams[inn2.battingTeamIndex];

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-2xl glass-panel gold-border-glow rounded-3xl p-6 sm:p-8 text-center">
        <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#f6d878] via-[#d4af37] to-[#8a6a12] flex items-center justify-center shadow-gold mb-4">
          <Trophy className="w-10 h-10 text-[#070b14]" />
        </div>

        <div className="text-xs font-bold uppercase tracking-[0.22em] text-arena-gold">
          Championship Result
        </div>
        <h2 className="font-display text-3xl sm:text-5xl font-extrabold uppercase gold-gradient-text mt-1">
          {match.result?.winnerName || 'Match Completed'}
        </h2>
        <p className="text-sm sm:text-base text-slate-200 mt-1">{match.result?.summary}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-6 text-left">
          <div className="p-4 rounded-2xl bg-slate-900/85 border border-slate-700">
            <div className="text-[11px] uppercase text-slate-400">1st Innings</div>
            <div className="font-display text-xl font-bold text-white">{team1.name}</div>
            <div className="font-display text-3xl font-extrabold text-arena-goldLight mt-1">
              {inn1.runs}/{inn1.wickets}
              <span className="text-sm text-slate-400 font-normal ml-2">
                ({formatOvers(inn1.legalBalls)} ov)
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/85 border border-slate-700">
            <div className="text-[11px] uppercase text-slate-400">2nd Innings</div>
            <div className="font-display text-xl font-bold text-white">{team2.name}</div>
            <div className="font-display text-3xl font-extrabold text-emerald-400 mt-1">
              {inn2.runs}/{inn2.wickets}
              <span className="text-sm text-slate-400 font-normal ml-2">
                ({formatOvers(inn2.legalBalls)} ov)
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => setScorecardOpen(true)}
            className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold uppercase text-white flex items-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-400" /> Full Scorecard
          </button>

          <button
            onClick={() => {
              leaveRoom();
              setScreen('CREATE_ROOM');
            }}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#f6d878] to-[#d4af37] text-[#070b14] font-display text-base font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-gold"
          >
            <RotateCcw className="w-4 h-4" /> Host New Match
          </button>

          <button
            onClick={leaveRoom}
            className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold uppercase text-slate-300 flex items-center gap-2"
          >
            <Home className="w-4 h-4" /> Main Menu
          </button>
        </div>
      </div>

      {scorecardOpen && (
        <ScorecardModal match={match} onClose={() => setScorecardOpen(false)} />
      )}
    </div>
  );
}
