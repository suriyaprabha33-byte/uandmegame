import React, { useState } from 'react';
import { Camera, FileSpreadsheet, ArrowRightCircle } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { formatOvers } from '../shared/cricketEngine.js';
import CricketStadium3D from './CricketStadium3D.jsx';
import MatchControlsHud from './MatchControlsHud.jsx';
import ScorecardModal from './ScorecardModal.jsx';

export default function MatchArenaScreen() {
  const {
    session,
    roomState,
    settings,
    inputStatus,
    lastBallEvent,
    emitAction,
    showToast,
  } = useGame();

  const [cameraMode, setCameraMode] = useState('broadcast');
  const [scorecardOpen, setScorecardOpen] = useState(false);

  const match = roomState?.match;
  if (!match) return null;

  const inn = match.innings[match.currentInnings - 1];
  const batTeam = match.teams[inn.battingTeamIndex];
  const bowlTeam = match.teams[inn.bowlingTeamIndex];
  const mySlot = session?.slot;
  const amIBatting = batTeam.slot === mySlot;
  const roleMode = amIBatting ? 'BAT' : 'BOWL';

  const striker = inn.battingStats[inn.strikerId];
  const nonStriker = inn.battingStats[inn.nonStrikerId];
  const bowler = inn.bowlingStats[inn.currentBowlerId];

  const handleBatSubmit = async (payload) => {
    const res = await emitAction('match:bat-input', payload);
    if (!res?.ok) showToast(res?.error || 'Could not submit shot', 'error');
  };

  const handleBowlSubmit = async (payload) => {
    const res = await emitAction('match:bowl-input', payload);
    if (!res?.ok) showToast(res?.error || 'Could not submit delivery', 'error');
  };

  const handleSelectBowler = async (bowlerId) => {
    const res = await emitAction('match:select-bowler', { bowlerId });
    if (!res?.ok) showToast(res?.error || 'Cannot change bowler', 'error');
  };

  const handleStartSecondInnings = async () => {
    const res = await emitAction('match:start-second-innings');
    if (!res?.ok) showToast(res?.error || 'Error starting 2nd innings', 'error');
  };

  const cycleCamera = () => {
    setCameraMode((prev) =>
      prev === 'broadcast' ? 'batter' : prev === 'batter' ? 'aerial' : 'broadcast'
    );
  };

  const scoreboardText = `${batTeam.name.toUpperCase()}  ${inn.runs}/${inn.wickets}  (${formatOvers(inn.legalBalls)}/5.0)${
    match.target ? `  •  TARGET ${match.target}` : ''
  }`;

  const strikerPlayer = batTeam.lineup.squad.find((p) => p.id === inn.strikerId);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#060a14] select-none">
      {/* 3D Stadium Canvas */}
      <div className="absolute inset-0 z-0">
        <CricketStadium3D
          ballEvent={lastBallEvent}
          cameraMode={cameraMode}
          graphicsQuality={settings.graphicsQuality}
          battingJersey={batTeam.slot === 'player1' ? '#1254c4' : '#e11d48'}
          bowlingJersey={bowlTeam.slot === 'player1' ? '#1254c4' : '#e11d48'}
          scoreboardText={scoreboardText}
          strikerLeftHanded={strikerPlayer?.battingHand === 'Left'}
        />
      </div>

      {/* Top Broadcast HUD */}
      <div className="relative z-10 p-3 sm:p-4 flex flex-wrap items-start justify-between gap-3 pointer-events-none">
        <div className="glass-panel gold-border-glow rounded-2xl px-4 py-2.5 pointer-events-auto flex flex-wrap items-center gap-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-arena-gold">
              Innings {match.currentInnings} • {amIBatting ? 'YOU ARE BATTING' : 'YOU ARE BOWLING'}
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-xl sm:text-2xl font-extrabold text-white">
                {batTeam.name}
              </span>
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-arena-goldLight">
                {inn.runs}/{inn.wickets}
              </span>
              <span className="text-xs font-semibold text-slate-300">
                ({formatOvers(inn.legalBalls)} / 5.0 ov)
              </span>
            </div>
          </div>

          {match.target && (
            <div className="pl-3 border-l border-slate-700 text-xs">
              <div className="text-slate-400">Target: <strong className="text-white">{match.target}</strong></div>
              <div className="text-emerald-400 font-bold">
                Need {Math.max(0, match.target - inn.runs)} in {30 - inn.legalBalls} balls
              </div>
            </div>
          )}

          <div className="hidden md:flex items-center gap-3 pl-3 border-l border-slate-700 text-xs">
            <div>
              <div className="text-white font-semibold">
                {striker?.name}* <span className="text-arena-goldLight">{striker?.runs}({striker?.balls})</span>
              </div>
              <div className="text-slate-400">
                {nonStriker?.name} {nonStriker?.runs}({nonStriker?.balls})
              </div>
            </div>
            <div className="pl-3 border-l border-slate-800">
              <div className="text-sky-300 font-semibold">{bowler?.name}</div>
              <div className="text-slate-400">
                {bowler?.wickets}-{bowler?.runs} ({formatOvers(bowler?.legalBalls || 0)})
              </div>
            </div>
          </div>
        </div>

        {/* Camera & Scorecard Actions */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={cycleCamera}
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-100 hover:border-arena-gold/60 flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4 text-arena-gold" />
            <span className="capitalize">{cameraMode}</span>
          </button>
          <button
            onClick={() => setScorecardOpen(true)}
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-100 hover:border-arena-gold/60 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-400" />
            Scorecard
          </button>
        </div>
      </div>

      {/* Live Ball Commentary Ticker */}
      {lastBallEvent && (
        <div className="relative z-10 px-3 sm:px-4 pointer-events-none flex justify-center">
          <div className="glass-panel rounded-full px-4 py-1.5 text-xs text-center max-w-2xl border-arena-gold/30">
            <span className="font-bold text-arena-goldLight mr-2">
              {lastBallEvent.wicket
                ? 'WICKET!'
                : lastBallEvent.boundaryType === 6
                  ? 'SIX!'
                  : lastBallEvent.boundaryType === 4
                    ? 'FOUR!'
                    : `${lastBallEvent.runs + lastBallEvent.extraRuns} RUN${lastBallEvent.runs + lastBallEvent.extraRuns === 1 ? '' : 'S'}`}
            </span>
            <span className="text-slate-200">{lastBallEvent.commentary}</span>
          </div>
        </div>
      )}

      {/* Innings Break Overlay OR Bottom Match Controls */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 sm:p-4 max-w-5xl mx-auto">
        {match.status === 'INNINGS_BREAK' ? (
          <div className="glass-panel gold-border-glow rounded-3xl p-6 text-center space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-arena-gold">
              Mid-Innings Break
            </div>
            <h3 className="font-display text-3xl font-extrabold text-white">
              {batTeam.name} posted {inn.runs}/{inn.wickets} ({formatOvers(inn.legalBalls)} overs)
            </h3>
            <p className="text-sm text-slate-300">
              {bowlTeam.name} need <strong className="text-arena-goldLight">{inn.runs + 1} runs</strong> in 5.0 overs to win!
            </p>
            <button
              onClick={handleStartSecondInnings}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-[#f6d878] to-[#d4af37] text-[#070b14] font-display text-lg font-extrabold uppercase tracking-wider shadow-gold"
            >
              Start 2nd Innings <ArrowRightCircle className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <MatchControlsHud
            roleMode={roleMode}
            matchState={match}
            locked={amIBatting ? inputStatus.batReady : inputStatus.bowlReady}
            opponentLocked={amIBatting ? inputStatus.bowlReady : inputStatus.batReady}
            onSubmitBat={handleBatSubmit}
            onSubmitBowl={handleBowlSubmit}
            onSelectBowler={handleSelectBowler}
          />
        )}
      </div>

      {scorecardOpen && (
        <ScorecardModal match={match} onClose={() => setScorecardOpen(false)} />
      )}
    </div>
  );
}
