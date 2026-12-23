import React, { useEffect, useState } from 'react';
import {
  SHOT_TYPES,
  DELIVERY_TYPES,
  BOWL_LINES,
  BOWL_LENGTHS,
} from '../shared/gameConstants.js';
import { getAvailableBowlers, formatOvers } from '../shared/cricketEngine.js';
import { Zap, Compass, Target } from 'lucide-react';

export default function MatchControlsHud({
  roleMode, // 'BAT' | 'BOWL'
  matchState,
  locked,
  opponentLocked,
  onSubmitBat,
  onSubmitBowl,
  onSelectBowler,
}) {
  // Batting controls state
  const [shotType, setShotType] = useState('front_drive');
  const [aimAngle, setAimAngle] = useState(20);
  const [sprint, setSprint] = useState(false);
  const [timingPos, setTimingPos] = useState(0.5);

  // Bowling controls state
  const [deliveryType, setDeliveryType] = useState('fast');
  const [line, setLine] = useState('off');
  const [length, setLength] = useState('good');

  // Smooth oscillating timing needle for realistic batting skill
  useEffect(() => {
    if (roleMode !== 'BAT' || locked) return;
    let rafId;
    const start = performance.now();
    const animate = (now) => {
      const t = (now - start) / 1000;
      const needle = 0.5 + 0.48 * Math.sin(t * 3.1);
      setTimingPos(needle);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [roleMode, locked]);

  const inn = matchState?.innings?.[matchState.currentInnings - 1];
  const availableBowlers = matchState ? getAvailableBowlers(matchState) : [];
  const canChangeBowler = inn && inn.legalBalls % 6 === 0;

  if (roleMode === 'BAT') {
    return (
      <div className="glass-panel gold-border-glow rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-arena-goldLight">
            Batting Controls {opponentLocked ? '• Bowler Ready!' : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={locked}
              onClick={() => setSprint((s) => !s)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition ${
                sprint
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <Zap className="w-3 h-3" /> Sprint {sprint ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* 7 Shot Types */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {SHOT_TYPES.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={locked}
              onClick={() => setShotType(s.id)}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                shotType === s.id
                  ? 'bg-arena-gold text-[#070b14] border-arena-goldLight shadow-gold'
                  : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-slate-500'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Direction + Timing Meter */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5 bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
              <span className="flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-sky-400" /> Shot Angle
              </span>
              <span className="font-bold text-white">
                {aimAngle === 0 ? 'Straight' : aimAngle > 0 ? `${aimAngle}° Off` : `${Math.abs(aimAngle)}° Leg`}
              </span>
            </div>
            <input
              type="range"
              min={-135}
              max={135}
              step={5}
              disabled={locked}
              value={aimAngle}
              onChange={(e) => setAimAngle(Number(e.target.value))}
              className="w-full accent-[#d4af37]"
            />
          </div>

          <div className="sm:col-span-4 bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
            <div className="flex justify-between text-[11px] text-slate-300 mb-1.5">
              <span>Sweet-Spot Timing</span>
              <span className="text-emerald-400 font-semibold">Center = Perfect</span>
            </div>
            <div className="relative h-3 rounded-full bg-slate-800 overflow-hidden">
              <div className="absolute inset-y-0 left-[38%] right-[38%] bg-emerald-500/45" />
              <div
                className="absolute top-0 bottom-0 w-2 bg-arena-goldLight rounded-full shadow"
                style={{ left: `calc(${timingPos * 100}% - 4px)` }}
              />
            </div>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              disabled={locked}
              onClick={() =>
                onSubmitBat({
                  shotType,
                  timing: Number(timingPos.toFixed(3)),
                  aimAngle,
                  sprint,
                })
              }
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#f6d878] via-[#d4af37] to-[#b8891b] text-[#070b14] font-display text-lg font-extrabold uppercase tracking-wider shadow-gold hover:brightness-105 disabled:opacity-45"
            >
              {locked ? 'Shot Locked ✓' : 'Play Shot'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // BOWLING CONTROLS
  return (
    <div className="glass-panel gold-border-glow rounded-2xl p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
          <Target className="w-4 h-4" /> Bowling Controls {opponentLocked ? '• Batter Ready!' : ''}
        </div>
        {canChangeBowler && (
          <select
            value={inn.currentBowlerId}
            disabled={locked}
            onChange={(e) => onSelectBowler?.(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-400/50 text-xs text-white"
          >
            {availableBowlers.map(({ player, stats, eligible }) => (
              <option key={player.id} value={player.id} disabled={!eligible}>
                {player.name} ({formatOvers(stats.legalBalls)} ov • BWL {player.bowling})
                {!eligible ? ' [Maxed/Last]' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 7 Delivery Types */}
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
        {DELIVERY_TYPES.map((d) => (
          <button
            key={d.id}
            type="button"
            disabled={locked}
            onClick={() => setDeliveryType(d.id)}
            className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition ${
              deliveryType === d.id
                ? 'bg-sky-400 text-slate-950 border-sky-200'
                : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        <div className="sm:col-span-5 flex items-center gap-1 bg-slate-900/80 rounded-xl p-1.5 border border-slate-800">
          {BOWL_LINES.map((l) => (
            <button
              key={l.id}
              type="button"
              disabled={locked}
              onClick={() => setLine(l.id)}
              className={`flex-1 py-1.5 px-1 rounded-lg text-[10px] font-bold transition ${
                line === l.id ? 'bg-arena-gold text-[#070b14]' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="sm:col-span-4 flex items-center gap-1 bg-slate-900/80 rounded-xl p-1.5 border border-slate-800">
          {BOWL_LENGTHS.map((ln) => (
            <button
              key={ln.id}
              type="button"
              disabled={locked}
              onClick={() => setLength(ln.id)}
              className={`flex-1 py-1.5 px-1 rounded-lg text-[10px] font-bold transition ${
                length === ln.id ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {ln.label}
            </button>
          ))}
        </div>

        <div className="sm:col-span-3">
          <button
            type="button"
            disabled={locked}
            onClick={() => onSubmitBowl({ deliveryType, line, length })}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#38bdf8] to-[#0284c7] text-slate-950 font-display text-lg font-extrabold uppercase tracking-wider hover:brightness-110 disabled:opacity-45"
          >
            {locked ? 'Ball Locked ✓' : 'Bowl Delivery'}
          </button>
        </div>
      </div>
    </div>
  );
}
