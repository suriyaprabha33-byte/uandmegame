import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Crown, Shield, Globe2 } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { GAME_CONFIG } from '../shared/gameConstants.js';

export default function TeamManagementScreen() {
  const { session, roomState, emitAction, showToast } = useGame();
  const mySlot = session?.slot;
  const me = mySlot ? roomState?.players?.[mySlot] : null;
  const oppSlot = mySlot === 'player1' ? 'player2' : 'player1';
  const opponent = roomState?.players?.[oppSlot];

  const [battingOrder, setBattingOrder] = useState([]);
  const [bowlingOrder, setBowlingOrder] = useState([]);
  const [captainId, setCaptainId] = useState('');
  const [viceCaptainId, setViceCaptainId] = useState('');
  const [wicketkeeperId, setWicketkeeperId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!me?.lineup) return;
    setBattingOrder(me.lineup.battingOrder || []);
    setBowlingOrder(me.lineup.bowlingOrder || []);
    setCaptainId(me.lineup.captainId || '');
    setViceCaptainId(me.lineup.viceCaptainId || '');
    setWicketkeeperId(me.lineup.wicketkeeperId || '');
  }, [me?.playerId]);

  if (!me?.squad) return null;

  const squadMap = new Map(me.squad.map((p) => [p.id, p]));
  const overseasCount = me.squad.filter((p) => p.isOverseas).length;

  const moveBatter = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= battingOrder.length) return;
    const copy = [...battingOrder];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setBattingOrder(copy);
  };

  const toggleBowler = (id) => {
    setBowlingOrder((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    const res = await emitAction('team:submit-lineup', {
      battingOrder,
      bowlingOrder,
      captainId,
      viceCaptainId,
      wicketkeeperId,
    });
    setSubmitting(false);
    if (!res?.ok) {
      showToast(res?.error || 'Lineup validation failed', 'error');
    } else {
      showToast('Playing XI locked in!', 'success');
    }
  };

  return (
    <div className="relative z-10 min-h-screen px-4 py-5 max-w-7xl mx-auto space-y-4">
      <div className="glass-panel gold-border-glow rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-arena-gold">
            Squad Strategy & Validation
          </div>
          <h2 className="font-display text-3xl font-extrabold uppercase text-white">
            {me.teamName} — Playing XI
          </h2>
          <div className="flex flex-wrap gap-3 text-xs text-slate-300 mt-1">
            <span>Players: <strong>{me.squad.length}/11</strong></span>
            <span>• Overseas: <strong className="text-sky-300">{overseasCount}/{GAME_CONFIG.MAX_OVERSEAS_IN_XI}</strong></span>
            <span>• Remaining Purse: <strong className="text-emerald-400">₹{me.budget.toFixed(1)} Cr</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right text-xs">
            <div className="text-slate-400">Opponent Status</div>
            <div className={opponent?.teamConfirmed ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
              {opponent?.teamName}: {opponent?.teamConfirmed ? 'Confirmed ✓' : 'Selecting XI...'}
            </div>
          </div>
          <button
            onClick={handleConfirm}
            disabled={submitting || me.teamConfirmed}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#f6d878] via-[#d4af37] to-[#b8891b] text-[#070b14] font-display text-lg font-extrabold uppercase tracking-wider shadow-gold disabled:opacity-50"
          >
            {me.teamConfirmed ? 'Confirmed ✓' : 'Lock Playing XI'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Batting Order */}
        <div className="lg:col-span-7 glass-panel rounded-3xl p-5">
          <h3 className="font-display text-xl font-bold uppercase text-white mb-3">
            Batting Order (1–11)
          </h3>
          <div className="space-y-2">
            {battingOrder.map((id, idx) => {
              const p = squadMap.get(id);
              if (!p) return null;
              return (
                <div
                  key={id}
                  className="p-2.5 rounded-xl bg-slate-900/85 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-800 text-arena-goldLight font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-white truncate">{p.name}</span>
                        {p.isOverseas && <Globe2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                        {captainId === id && (
                          <span className="px-1.5 py-0.2 rounded bg-arena-gold text-[#070b14] text-[10px] font-extrabold">C</span>
                        )}
                        {viceCaptainId === id && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-400 text-[#070b14] text-[10px] font-extrabold">VC</span>
                        )}
                        {wicketkeeperId === id && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-400 text-[#070b14] text-[10px] font-extrabold">WK</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.role} • BAT {p.batting} • BWL {p.bowling} • OVR {p.overall}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => moveBatter(idx, -1)}
                      disabled={idx === 0 || me.teamConfirmed}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveBatter(idx, 1)}
                      disabled={idx === battingOrder.length - 1 || me.teamConfirmed}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Leadership + Bowling Order */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-3xl p-5 space-y-3.5">
            <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-arena-gold" /> Leadership & Keeper
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Captain (C)</label>
              <select
                value={captainId}
                disabled={me.teamConfirmed}
                onChange={(e) => setCaptainId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                {me.squad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role} • OVR {p.overall})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Vice-Captain (VC)</label>
              <select
                value={viceCaptainId}
                disabled={me.teamConfirmed}
                onChange={(e) => setViceCaptainId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                {me.squad
                  .filter((p) => p.id !== captainId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.role} • OVR {p.overall})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Wicketkeeper (WK)</label>
              <select
                value={wicketkeeperId}
                disabled={me.teamConfirmed}
                onChange={(e) => setWicketkeeperId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                {me.squad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role} • FLD {p.fielding})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-sky-400" /> Bowling Unit ({bowlingOrder.length})
              </h3>
              <span className="text-[11px] text-slate-400">Min {GAME_CONFIG.MIN_BOWLERS_IN_ORDER} bowlers</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {me.squad.map((p) => {
                const selected = bowlingOrder.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={me.teamConfirmed}
                    onClick={() => toggleBowler(p.id)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                      selected
                        ? 'bg-sky-500/15 border-sky-400/60 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{p.name}</div>
                      <div className="text-[10px] opacity-80">
                        {p.bowlingStyle} • BWL {p.bowling}
                      </div>
                    </div>
                    {selected && <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
