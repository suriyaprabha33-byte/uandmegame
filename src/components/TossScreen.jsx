import React from 'react';
import { Coins, Swords, Shield } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';

export default function TossScreen() {
  const { session, roomState, emitAction, showToast } = useGame();
  const toss = roomState?.toss;
  const mySlot = session?.slot;

  if (!toss) return null;

  const isCaller = toss.callerSlot === mySlot;
  const isWinner = toss.winnerSlot === mySlot;

  const callCoin = async (call) => {
    const res = await emitAction('toss:call', { call });
    if (!res?.ok) showToast(res?.error || 'Toss call failed', 'error');
  };

  const chooseDecision = async (decision) => {
    const res = await emitAction('toss:decision', { decision });
    if (!res?.ok) showToast(res?.error || 'Decision failed', 'error');
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-lg glass-panel gold-border-glow rounded-3xl p-7 text-center">
        <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#f6d878] via-[#d4af37] to-[#8a6a12] flex items-center justify-center shadow-gold mb-5">
          <Coins className="w-10 h-10 text-[#070b14]" />
        </div>

        <div className="text-xs font-bold uppercase tracking-[0.22em] text-arena-gold">
          Match Toss • 5-Over Championship
        </div>
        <h2 className="font-display text-3xl font-extrabold uppercase text-white mt-1">
          Captain&apos;s Call
        </h2>

        {toss.status === 'AWAITING_CALL' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-slate-300">
              {isCaller
                ? 'You have the coin call! Pick HEADS or TAILS.'
                : `Waiting for ${toss.callerName} to call Heads or Tails...`}
            </p>
            {isCaller && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => callCoin('HEADS')}
                  className="py-3.5 rounded-2xl bg-gradient-to-r from-[#f6d878] to-[#d4af37] text-[#070b14] font-display text-xl font-extrabold uppercase"
                >
                  Heads
                </button>
                <button
                  onClick={() => callCoin('TAILS')}
                  className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-arena-gold/50 text-arena-goldLight font-display text-xl font-extrabold uppercase"
                >
                  Tails
                </button>
              </div>
            )}
          </div>
        )}

        {toss.status === 'AWAITING_DECISION' && (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-xs text-slate-400">
                Coin landed <strong className="text-arena-goldLight">{toss.coinResult}</strong> (called {toss.call})
              </div>
              <div className="font-display text-2xl font-bold text-emerald-400 mt-1">
                {toss.winnerName} won the toss!
              </div>
            </div>

            {isWinner ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => chooseDecision('BAT')}
                  className="py-3.5 rounded-2xl bg-gradient-to-r from-[#f6d878] to-[#d4af37] text-[#070b14] font-display text-xl font-extrabold uppercase flex items-center justify-center gap-2"
                >
                  <Swords className="w-5 h-5" /> Bat First
                </button>
                <button
                  onClick={() => chooseDecision('BOWL')}
                  className="py-3.5 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400 text-sky-200 font-display text-xl font-extrabold uppercase flex items-center justify-center gap-2"
                >
                  <Shield className="w-5 h-5" /> Bowl First
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-300">
                Waiting for {toss.winnerName} to choose Bat or Bowl...
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
