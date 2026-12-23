import React, { useState } from 'react';
import { X, FileSpreadsheet } from 'lucide-react';
import { formatOvers } from '../shared/cricketEngine.js';

export default function ScorecardModal({ match, onClose }) {
  const [tab, setTab] = useState(match?.currentInnings === 2 && match?.innings?.[1] ? 1 : 0);
  if (!match) return null;

  const inn = match.innings?.[tab];
  const batTeam = inn ? match.teams[inn.battingTeamIndex] : null;
  const bowlTeam = inn ? match.teams[inn.bowlingTeamIndex] : null;

  const battingRows = inn
    ? batTeam.lineup.battingOrder.map((id) => inn.battingStats[id]).filter(Boolean)
    : [];
  const bowlingRows = inn
    ? Object.values(inn.bowlingStats).filter((b) => b.legalBalls > 0 || b.wides > 0 || b.noBalls > 0)
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col glass-panel gold-border-glow rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-arena-gold" />
            <h3 className="font-display text-2xl font-bold uppercase text-white">
              Match Scorecard
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Innings Tabs */}
        <div className="px-5 pt-3 flex gap-2">
          {[0, 1].map((idx) => {
            const inning = match.innings?.[idx];
            if (!inning) return null;
            const team = match.teams[inning.battingTeamIndex];
            return (
              <button
                key={idx}
                onClick={() => setTab(idx)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase transition ${
                  tab === idx
                    ? 'bg-arena-gold text-[#070b14]'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {team.name}: {inning.runs}/{inning.wickets} ({formatOvers(inning.legalBalls)} ov)
              </button>
            );
          })}
        </div>

        {inn && (
          <div className="p-5 overflow-y-auto space-y-5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display text-lg font-bold uppercase text-arena-goldLight">
                  {batTeam.name} Batting
                </h4>
                <span className="text-slate-400">
                  Extras: {inn.extras.wides + inn.extras.noBalls} (WD {inn.extras.wides}, NB {inn.extras.noBalls})
                </span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left">
                  <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2 px-3">Batter</th>
                      <th className="py-2 px-3">Dismissal</th>
                      <th className="py-2 px-2 text-right">R</th>
                      <th className="py-2 px-2 text-right">B</th>
                      <th className="py-2 px-2 text-right">4s</th>
                      <th className="py-2 px-2 text-right">6s</th>
                      <th className="py-2 px-3 text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {battingRows.map((b) => {
                      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                      const isStriker = inn.strikerId === b.playerId && !b.out;
                      return (
                        <tr key={b.playerId} className="bg-slate-950/40">
                          <td className="py-2 px-3 font-semibold text-white">
                            {b.name} {isStriker ? '*' : ''}
                          </td>
                          <td className="py-2 px-3 text-slate-400">{b.dismissal}</td>
                          <td className="py-2 px-2 text-right font-bold text-white">{b.runs}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{b.balls}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{b.fours}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{b.sixes}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{sr}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="font-display text-lg font-bold uppercase text-sky-300 mb-2">
                {bowlTeam.name} Bowling
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left">
                  <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2 px-3">Bowler</th>
                      <th className="py-2 px-2 text-right">O</th>
                      <th className="py-2 px-2 text-right">R</th>
                      <th className="py-2 px-2 text-right">W</th>
                      <th className="py-2 px-3 text-right">ECON</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {bowlingRows.map((bw) => {
                      const oversFloat = bw.legalBalls / 6;
                      const econ = oversFloat > 0 ? (bw.runs / oversFloat).toFixed(2) : '0.00';
                      return (
                        <tr key={bw.playerId} className="bg-slate-950/40">
                          <td className="py-2 px-3 font-semibold text-white">{bw.name}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{formatOvers(bw.legalBalls)}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{bw.runs}</td>
                          <td className="py-2 px-2 text-right font-bold text-emerald-400">{bw.wickets}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{econ}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {inn.fallOfWickets.length > 0 && (
              <div>
                <h4 className="font-display text-sm font-bold uppercase text-slate-300 mb-1.5">
                  Fall of Wickets
                </h4>
                <div className="flex flex-wrap gap-2">
                  {inn.fallOfWickets.map((f) => (
                    <span
                      key={f.wicketNumber}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                    >
                      {f.wicketNumber}-{f.score} ({f.batterName}, {f.overs} ov)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
