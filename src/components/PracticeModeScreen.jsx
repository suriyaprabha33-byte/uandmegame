import React, { useMemo, useState } from 'react';
import { ArrowLeft, Camera, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import {
  createMatchState,
  formatOvers,
  resolveDelivery,
  selectNextBowler,
  startSecondInnings,
} from '../shared/cricketEngine.js';
import {
  BOWL_LENGTHS,
  BOWL_LINES,
  DELIVERY_TYPES,
  SHOT_TYPES,
} from '../shared/gameConstants.js';
import { playSfx } from '../utils/soundFx.js';
import CricketStadium3D from './CricketStadium3D.jsx';
import MatchControlsHud from './MatchControlsHud.jsx';
import ScorecardModal from './ScorecardModal.jsx';

export default function PracticeModeScreen() {
  const { playersCatalog, settings, setScreen } = useGame();
  const [cameraMode, setCameraMode] = useState('broadcast');
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [lastBall, setLastBall] = useState(null);

  const buildInitialMatch = () => {
    const pool = playersCatalog.length >= 22 ? playersCatalog : [];
    const squadA = pool.filter((_, idx) => idx % 2 === 0).slice(0, 11);
    const squadB = pool.filter((_, idx) => idx % 2 === 1).slice(0, 11);
    if (squadA.length < 11 || squadB.length < 11) return null;
    return createMatchState({
      roomId: 'PRACTICE',
      teams: [
        { slot: 'player1', name: settings.teamName || 'Your XI', squad: squadA },
        { slot: 'player2', name: 'Arena AI XI', squad: squadB },
      ],
      battingFirstIndex: 0,
      seed: Date.now(),
    });
  };

  const [match, setMatch] = useState(() => buildInitialMatch());

  const currentMatch = useMemo(() => {
    if (match) return match;
    return buildInitialMatch();
  }, [match, playersCatalog]);

  if (!currentMatch) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center p-4 text-slate-300">
        Loading Practice Squads...
      </div>
    );
  }

  const inn = currentMatch.innings[currentMatch.currentInnings - 1];
  const batTeam = currentMatch.teams[inn.battingTeamIndex];
  const isUserBatting = batTeam.slot === 'player1';
  const roleMode = isUserBatting ? 'BAT' : 'BOWL';
  const striker = inn.battingStats[inn.strikerId];
  const bowler = inn.bowlingStats[inn.currentBowlerId];

  const handlePlayDelivery = (userInput, mode) => {
    const cloned = structuredClone(currentMatch);

    // AI picks smart delivery or shot for the opposing side
    const aiBowl = {
      deliveryType: DELIVERY_TYPES[Math.floor(Math.random() * DELIVERY_TYPES.length)].id,
      line: BOWL_LINES[Math.floor(Math.random() * BOWL_LINES.length)].id,
      length: BOWL_LENGTHS[Math.floor(Math.random() * BOWL_LENGTHS.length)].id,
    };
    const aiBat = {
      shotType: SHOT_TYPES[Math.floor(Math.random() * SHOT_TYPES.length)].id,
      timing: 0.34 + Math.random() * 0.32,
      aimAngle: -90 + Math.random() * 180,
      sprint: Math.random() > 0.75,
    };

    const { matchState: nextState, ballEvent } = resolveDelivery(
      cloned,
      mode === 'BOWL' ? userInput : aiBowl,
      mode === 'BAT' ? userInput : aiBat
    );

    setMatch(nextState);
    setLastBall(ballEvent);

    if (ballEvent?.wicket) playSfx('wicket', settings.soundEnabled);
    else if (ballEvent?.isBoundary) playSfx('boundary', settings.soundEnabled);
    else if (ballEvent?.shotType) playSfx('bat', settings.soundEnabled);
  };

  const handleSelectBowler = (bowlerId) => {
    const cloned = structuredClone(currentMatch);
    selectNextBowler(cloned, bowlerId);
    setMatch(cloned);
  };

  const handleNextInnings = () => {
    const cloned = structuredClone(currentMatch);
    startSecondInnings(cloned);
    setMatch(cloned);
  };

  const handleRestart = () => {
    setLastBall(null);
    setMatch(buildInitialMatch());
  };

  const scoreboardText = `${batTeam.name.toUpperCase()}  ${inn.runs}/${inn.wickets}  (${formatOvers(inn.legalBalls)}/5.0)`;

  const strikerPlayer = batTeam.lineup.squad.find((p) => p.id === inn.strikerId);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#060a14] select-none">
      <div className="absolute inset-0 z-0">
        <CricketStadium3D
          ballEvent={lastBall}
          cameraMode={cameraMode}
          graphicsQuality={settings.graphicsQuality}
          battingJersey="#1254c4"
          scoreboardText={scoreboardText}
          strikerLeftHanded={strikerPlayer?.battingHand === 'Left'}
        />
      </div>

      {/* Top HUD */}
      <div className="relative z-10 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setScreen('MENU')}
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-200 hover:border-arena-gold/60 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Menu
          </button>

          <div className="glass-panel gold-border-glow rounded-2xl px-4 py-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Practice Mode (Offline Ready) • {isUserBatting ? 'Batting' : 'Bowling'}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-lg sm:text-xl font-bold text-white">{batTeam.name}</span>
              <span className="font-display text-2xl font-extrabold text-arena-goldLight">
                {inn.runs}/{inn.wickets}
              </span>
              <span className="text-xs text-slate-300">({formatOvers(inn.legalBalls)}/5.0)</span>
              {currentMatch.target && (
                <span className="text-xs text-emerald-300 ml-1">Target {currentMatch.target}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() =>
              setCameraMode((m) => (m === 'broadcast' ? 'batter' : m === 'batter' ? 'aerial' : 'broadcast'))
            }
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-100 flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4 text-arena-gold" />
            <span className="capitalize">{cameraMode}</span>
          </button>
          <button
            onClick={() => setScorecardOpen(true)}
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-100 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-400" /> Scorecard
          </button>
          <button
            onClick={handleRestart}
            className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold text-slate-100 flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-emerald-400" /> Reset
          </button>
        </div>
      </div>

      {/* Ball Commentary */}
      {lastBall && (
        <div className="relative z-10 px-3 flex justify-center pointer-events-none">
          <div className="glass-panel rounded-full px-4 py-1.5 text-xs text-center max-w-2xl">
            <strong className="text-arena-goldLight mr-2">
              {striker?.name} vs {bowler?.name}:
            </strong>
            <span className="text-slate-200">{lastBall.commentary}</span>
          </div>
        </div>
      )}

      {/* Bottom Controls / Innings / Result */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 sm:p-4 max-w-5xl mx-auto">
        {currentMatch.status === 'INNINGS_BREAK' ? (
          <div className="glass-panel gold-border-glow rounded-3xl p-5 text-center space-y-3">
            <h3 className="font-display text-2xl font-extrabold text-white">
              End of 1st Innings: {inn.runs}/{inn.wickets}
            </h3>
            <p className="text-xs text-slate-300">
              Time to bowl! Defend {inn.runs + 1} runs in 5 overs against Arena AI XI.
            </p>
            <button
              onClick={handleNextInnings}
              className="px-6 py-2.5 rounded-xl bg-arena-gold text-[#070b14] font-display text-lg font-extrabold uppercase"
            >
              Start Bowling (2nd Innings)
            </button>
          </div>
        ) : currentMatch.status === 'COMPLETED' ? (
          <div className="glass-panel gold-border-glow rounded-3xl p-5 text-center space-y-3">
            <h3 className="font-display text-3xl font-extrabold gold-gradient-text uppercase">
              {currentMatch.result?.summary}
            </h3>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setScorecardOpen(true)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold uppercase text-white"
              >
                View Scorecard
              </button>
              <button
                onClick={handleRestart}
                className="px-5 py-2 rounded-xl bg-arena-gold text-[#070b14] text-xs font-bold uppercase"
              >
                Play Again
              </button>
            </div>
          </div>
        ) : (
          <MatchControlsHud
            roleMode={roleMode}
            matchState={currentMatch}
            locked={false}
            opponentLocked={false}
            onSubmitBat={(input) => handlePlayDelivery(input, 'BAT')}
            onSubmitBowl={(input) => handlePlayDelivery(input, 'BOWL')}
            onSelectBowler={handleSelectBowler}
          />
        )}
      </div>

      {scorecardOpen && (
        <ScorecardModal match={currentMatch} onClose={() => setScorecardOpen(false)} />
      )}
    </div>
  );
}
