import React, { useState } from 'react';
import { CheckCircle2, Clock, Copy, LogOut, Play, Shield, Users, Wifi, WifiOff } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';

export default function LobbyScreen() {
  const { session, roomState, socketConnected, emitAction, leaveRoom, showToast } = useGame();
  const [teamDraft, setTeamDraft] = useState('');
  const [copied, setCopied] = useState(false);

  const mySlot = session?.slot;
  const p1 = roomState?.players?.player1;
  const p2 = roomState?.players?.player2;
  const me = mySlot ? roomState?.players?.[mySlot] : null;
  const bothConnected = Boolean(p1?.connected && p2?.connected);
  const bothReady = Boolean(p1?.ready && p2?.ready);

  const handleToggleReady = async () => {
    const res = await emitAction('lobby:toggle-ready');
    if (!res?.ok) showToast(res?.error || 'Could not update ready status', 'error');
  };

  const handleStartAuction = async () => {
    const res = await emitAction('lobby:start-auction');
    if (!res?.ok) showToast(res?.error || 'Unable to start auction', 'error');
  };

  const handleUpdateTeamName = async (e) => {
    e.preventDefault();
    if (!teamDraft.trim()) return;
    const res = await emitAction('lobby:update-profile', { teamName: teamDraft.trim() });
    if (res?.ok) {
      setTeamDraft('');
      showToast('Franchise name updated!', 'success');
    }
  };

  const copyRoomShare = () => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomState?.roomId || session?.roomId)}&token=${encodeURIComponent(roomState?.roomToken || session?.roomToken || '')}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderSlotCard = (player, slotLabel, isMe) => (
    <div
      className={`rounded-2xl p-5 border ${
        player?.ready
          ? 'bg-emerald-950/30 border-emerald-500/50'
          : 'bg-slate-900/75 border-slate-700/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[11px] font-bold uppercase tracking-widest text-arena-gold">
          {slotLabel} {isMe ? '(You)' : ''}
        </span>
        {player ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              player.connected ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {player.connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {player.connected ? 'Connected' : 'Reconnecting...'}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="w-3.5 h-3.5 animate-pulse" /> Waiting to Join
          </span>
        )}
      </div>

      {player ? (
        <>
          <div className="font-display text-2xl font-bold text-white">{player.teamName}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            Manager: <span className="text-slate-200">{player.name}</span> • ID:{' '}
            <span className="font-mono text-[11px]">{player.playerId}</span>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="text-slate-400">Starting Purse: ₹100.0 Cr</span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                player.ready
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {player.ready ? 'Ready' : 'Not Ready'}
            </span>
          </div>
        </>
      ) : (
        <div className="py-6 text-center text-xs text-slate-400">
          Share your Room Code <span className="text-arena-gold font-bold">{roomState?.roomId}</span> or invite link with Player 2.
        </div>
      )}
    </div>
  );

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-4xl glass-panel gold-border-glow rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-arena-gold/20 border border-arena-gold/50 flex items-center justify-center">
              <Users className="w-6 h-6 text-arena-gold" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                Multiplayer Lobby
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span>
                  Room: <strong className="text-arena-goldLight tracking-wider">{roomState?.roomId || session?.roomId}</strong>
                </span>
                <span className={socketConnected ? 'text-emerald-400' : 'text-red-400'}>
                  • {socketConnected ? 'Socket Live' : 'Reconnecting'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mySlot === 'player1' && (
              <button
                onClick={copyRoomShare}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5 text-arena-gold" />
                {copied ? 'Link Copied' : 'Copy Invite'}
              </button>
            )}
            <button
              onClick={leaveRoom}
              className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-xs font-semibold text-red-200 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Leave
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
          {renderSlotCard(p1, 'Player 1 • Host', mySlot === 'player1')}
          {renderSlotCard(p2, 'Player 2 • Challenger', mySlot === 'player2')}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <form onSubmit={handleUpdateTeamName} className="flex gap-2 flex-1 max-w-sm">
            <input
              value={teamDraft}
              onChange={(e) => setTeamDraft(e.target.value)}
              placeholder={`Rename ${me?.teamName || 'Team'}...`}
              maxLength={24}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-arena-gold"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Rename
            </button>
          </form>

          <div className="flex items-center gap-3">
            <button
              onClick={handleToggleReady}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold uppercase tracking-wider transition ${
                me?.ready
                  ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                  : 'bg-slate-800 border border-slate-600 text-white hover:border-arena-gold'
              }`}
            >
              {me?.ready ? 'Ready ✓' : 'Mark Ready'}
            </button>

            {mySlot === 'player1' ? (
              <button
                onClick={handleStartAuction}
                disabled={!bothConnected || !bothReady}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#f6d878] via-[#d4af37] to-[#b8891b] text-[#070b14] font-display text-base font-extrabold uppercase tracking-wider shadow-gold disabled:opacity-40 flex items-center gap-2 transition"
              >
                <Play className="w-4 h-4 fill-current" /> Start Auction
              </button>
            ) : (
              <div className="text-xs text-slate-400 flex items-center gap-1.5 px-3">
                <Shield className="w-4 h-4 text-arena-gold" /> Host starts once both ready
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
