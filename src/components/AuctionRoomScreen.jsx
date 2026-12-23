import React, { useEffect, useRef, useState } from 'react';
import { Gavel, Timer, FastForward, SkipForward, Globe2, Mic, CheckCircle2 } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { GAME_CONFIG, ROLE_LABELS } from '../shared/gameConstants.js';
import { playSfx } from '../utils/soundFx.js';

export default function AuctionRoomScreen() {
  const { session, roomState, emitAction, showToast, settings } = useGame();
  const [secondsLeft, setSecondsLeft] = useState(15);
  const [busy, setBusy] = useState(false);
  const prevBidRef = useRef(0);
  const prevHistoryLenRef = useRef(0);

  const auction = roomState?.auction;
  const mySlot = session?.slot;
  const me = mySlot ? roomState?.players?.[mySlot] : null;
  const oppSlot = mySlot === 'player1' ? 'player2' : 'player1';
  const opponent = roomState?.players?.[oppSlot];

  // Smooth countdown synced to authoritative endsAt timestamp
  useEffect(() => {
    if (!auction?.endsAt) return;
    const tick = () => {
      const diff = Math.max(0, (auction.endsAt - Date.now()) / 1000);
      setSecondsLeft(Math.ceil(diff));
    };
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, [auction?.endsAt, auction?.lotIndex]);

  // Audio feedback on new bids & sold hammer
  useEffect(() => {
    if (!auction) return;
    if (auction.highestBidderSlot && auction.currentBid !== prevBidRef.current) {
      playSfx('bid', settings.soundEnabled);
    }
    prevBidRef.current = auction.currentBid;
    if ((auction.history?.length || 0) > prevHistoryLenRef.current) {
      const latest = auction.history[0];
      if (latest?.status === 'SOLD') playSfx('sold', settings.soundEnabled);
    }
    prevHistoryLenRef.current = auction.history?.length || 0;
  }, [auction?.currentBid, auction?.highestBidderSlot, auction?.history?.length, settings.soundEnabled]);

  if (!auction || !auction.currentLot) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center p-4 text-slate-300">
        Preparing Auction Hall...
      </div>
    );
  }

  const lot = auction.currentLot;
  const isHighestBidder = auction.highestBidderSlot === mySlot;
  const nextMinBid =
    auction.highestBidderSlot === null
      ? lot.basePrice
      : Number((auction.currentBid + GAME_CONFIG.MIN_BID_INCREMENT_CR).toFixed(1));
  const mySquadFull = (me?.squad?.length || 0) >= GAME_CONFIG.SQUAD_SIZE;
  const alreadyPassed = auction.passedSlots?.includes(mySlot);
  const myFastDraftVoted = auction.fastDraftVotes?.includes(mySlot);

  const handleBid = async (amount = nextMinBid) => {
    setBusy(true);
    const res = await emitAction('auction:bid', { amount });
    setBusy(false);
    if (!res?.ok) showToast(res?.error || 'Bid rejected', 'error');
  };

  const handlePass = async () => {
    setBusy(true);
    const res = await emitAction('auction:pass');
    setBusy(false);
    if (!res?.ok) showToast(res?.error || 'Cannot pass', 'error');
  };

  const handleFastDraft = async () => {
    const res = await emitAction('auction:fast-draft');
    if (!res?.ok) showToast(res?.error || 'Fast-draft error', 'error');
  };

  const timerPct = Math.min(100, (secondsLeft / GAME_CONFIG.AUCTION_TIMER_SECONDS) * 100);

  return (
    <div className="relative z-10 min-h-screen px-3 py-4 md:px-6 md:py-5 max-w-7xl mx-auto flex flex-col gap-4">
      {/* Top Franchise Purses Header */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
        {[
          { data: me, label: 'YOUR FRANCHISE', highlight: true },
          {
            center: true,
          },
          { data: opponent, label: 'OPPONENT', highlight: false },
        ].map((item, idx) =>
          item.center ? (
            <div
              key="center-banner"
              className="glass-panel gold-border-glow rounded-2xl px-4 py-3 flex flex-col justify-center items-center text-center"
            >
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-arena-gold">
                <Gavel className="w-3.5 h-3.5" /> Lot #{auction.lotIndex + 1} / {auction.totalLots}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-200">
                <Mic className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="line-clamp-2">{auction.announcerText}</span>
              </div>
            </div>
          ) : (
            <div
              key={idx}
              className={`glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3 ${
                item.highlight ? 'border-arena-gold/50' : 'border-slate-700/70'
              }`}
            >
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {item.label}
                </div>
                <div className="font-display text-xl font-bold text-white truncate max-w-[170px]">
                  {item.data?.teamName}
                </div>
                <div className="text-[11px] text-slate-400">
                  Squad: <strong className="text-slate-100">{item.data?.squad?.length || 0}/11</strong> • OS:{' '}
                  <strong className="text-sky-300">
                    {item.data?.squad?.filter((p) => p.isOverseas).length || 0}/4
                  </strong>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase text-slate-400">Purse Left</div>
                <div className="font-display text-2xl font-extrabold text-emerald-400">
                  ₹{Number(item.data?.budget || 0).toFixed(1)} Cr
                </div>
              </div>
            </div>
          )
        )}
      </div>

      {/* Main Auction Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
        {/* Left/Center Player Spotlight + Bidding Controls */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="glass-panel gold-border-glow rounded-3xl p-5 sm:p-6">
            {/* Timer Bar */}
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Timer className={`w-4 h-4 ${secondsLeft <= 5 ? 'text-red-400 animate-pulse' : 'text-arena-gold'}`} />
                Hammer Countdown
              </div>
              <span
                className={`font-display text-2xl font-extrabold ${
                  secondsLeft <= 5 ? 'text-red-400' : 'text-arena-goldLight'
                }`}
              >
                {secondsLeft}s
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden mb-5">
              <div
                className={`h-full transition-all duration-150 ${
                  secondsLeft <= 5 ? 'bg-red-500' : 'bg-gradient-to-r from-[#d4af37] to-[#f6d878]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>

            {/* Player Spotlight */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-arena-gold text-[#070b14]">
                    {lot.tier}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-200 border border-slate-700">
                    {ROLE_LABELS[lot.role]}
                  </span>
                  {lot.isOverseas && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/20 text-sky-300 border border-sky-400/40 inline-flex items-center gap-1">
                      <Globe2 className="w-3 h-3" /> Overseas
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white tracking-wide">
                    {lot.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    {lot.country} • Age {lot.age} • {lot.battingHand}-Hand Bat • {lot.bowlingStyle}
                  </p>
                  <p className="text-xs text-arena-goldLight mt-1 font-medium">{lot.specialty}</p>
                </div>

                {/* Attribute Bars */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {[
                    ['Batting', lot.batting, 'bg-emerald-400'],
                    ['Bowling', lot.bowling, 'bg-sky-400'],
                    ['Fielding', lot.fielding, 'bg-amber-400'],
                    ['Stamina', lot.stamina, 'bg-purple-400'],
                  ].map(([label, val, barColor]) => (
                    <div key={label} className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">{label}</span>
                        <span className="font-bold text-white">{val}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full ${barColor}`} style={{ width: `${val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Current Bid Box */}
              <div className="md:col-span-5 rounded-2xl bg-slate-900/90 border border-arena-gold/40 p-5 text-center flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-widest text-slate-400">
                    Overall Rating
                  </div>
                  <div className="font-display text-5xl font-extrabold gold-gradient-text leading-tight">
                    {lot.overall}
                  </div>
                </div>

                <div className="py-3 border-y border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {auction.highestBidderSlot ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="font-display text-4xl font-extrabold text-white mt-0.5">
                    ₹{auction.currentBid.toFixed(1)} Cr
                  </div>
                  <div className="mt-1 text-xs font-semibold">
                    {auction.highestBidderSlot ? (
                      <span className={isHighestBidder ? 'text-emerald-400' : 'text-amber-300'}>
                        Held by {auction.highestBidderName} {isHighestBidder ? '(YOU)' : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">No bids placed yet</span>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-slate-400">
                  Min Increment: <strong className="text-slate-200">₹0.5 Cr</strong>
                </div>
              </div>
            </div>

            {/* Bidding Paddle Buttons */}
            <div className="mt-6 pt-5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <button
                  onClick={() => handleBid(nextMinBid)}
                  disabled={busy || isHighestBidder || mySquadFull}
                  className="flex-1 min-w-[190px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#f6d878] via-[#d4af37] to-[#b8891b] text-[#070b14] font-display text-xl font-extrabold uppercase tracking-wider shadow-gold hover:brightness-105 active:scale-[0.99] transition disabled:opacity-40"
                >
                  {isHighestBidder
                    ? 'Leading Bid ✓'
                    : mySquadFull
                      ? 'Squad Full (11/11)'
                      : `Bid ₹${nextMinBid.toFixed(1)} Cr`}
                </button>

                <button
                  onClick={() => handleBid(Number((nextMinBid + 1).toFixed(1)))}
                  disabled={busy || isHighestBidder || mySquadFull}
                  className="py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold uppercase text-arena-goldLight disabled:opacity-40"
                >
                  +₹1.0 Cr
                </button>

                <button
                  onClick={handlePass}
                  disabled={busy || isHighestBidder || alreadyPassed}
                  className="py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold uppercase text-slate-300 flex items-center gap-1.5 disabled:opacity-40"
                >
                  <SkipForward className="w-4 h-4" />
                  {alreadyPassed ? 'Passed' : 'Pass'}
                </button>
              </div>

              <button
                onClick={handleFastDraft}
                className={`py-2.5 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                  myFastDraftVoted
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-sky-400/60'
                }`}
                title="If both players click this, remaining empty squad slots auto-draft immediately"
              >
                <FastForward className="w-3.5 h-3.5" />
                {myFastDraftVoted ? 'Fast-Draft Voted (1/2)' : 'Fast-Draft Rest'}
              </button>
            </div>
          </div>

          {/* Your Acquired Squad Strip */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Your Squad ({me?.squad?.length || 0}/11)
              </h3>
              <span className="text-xs text-slate-400">
                WK: {me?.squad?.filter((p) => p.role === 'WK').length || 0} • BOWL/AR:{' '}
                {me?.squad?.filter((p) => p.role === 'BOWL' || p.role === 'AR').length || 0}
              </span>
            </div>
            {me?.squad?.length ? (
              <div className="flex flex-wrap gap-2">
                {me.squad.map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 text-xs flex items-center gap-2"
                  >
                    <span className="font-bold text-arena-gold">{p.role}</span>
                    <span className="text-white font-medium">{p.name}</span>
                    <span className="text-emerald-400 font-semibold">₹{p.soldPrice.toFixed(1)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No players signed yet — place a bid above!</p>
            )}
          </div>
        </div>

        {/* Right Auction History Log */}
        <div className="lg:col-span-4 glass-panel rounded-3xl p-5 flex flex-col max-h-[560px]">
          <h3 className="font-display text-xl font-bold uppercase text-white pb-3 border-b border-slate-800">
            Auction Ledger
          </h3>
          <div className="mt-3 space-y-2 overflow-y-auto pr-1 flex-1">
            {auction.history?.length ? (
              auction.history.map((item, idx) => (
                <div
                  key={`${item.playerId}-${idx}`}
                  className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/90 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{item.playerName}</div>
                    <div className="text-[11px] text-slate-400">
                      {item.role} • OVR {item.overall}
                    </div>
                  </div>
                  {item.status === 'SOLD' ? (
                    <div className="text-right shrink-0">
                      <div className="font-bold text-emerald-400 flex items-center justify-end gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ₹{item.price.toFixed(1)} Cr
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[110px]">
                        {item.buyerTeam}
                      </div>
                    </div>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold">
                      UNSOLD
                    </span>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">
                Sold and unsold lots will appear here in real time.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
