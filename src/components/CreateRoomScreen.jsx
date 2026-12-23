import React, { useState } from 'react';
import { ArrowLeft, Copy, Check, QrCode, Loader2, ShieldCheck, Wifi } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';

export default function CreateRoomScreen() {
  const { settings, setSession, setRoomState, setScreen, showToast } = useGame();
  const [hostName, setHostName] = useState(settings.playerName || 'Player 1');
  const [teamName, setTeamName] = useState(settings.teamName || 'Royal Strikers');
  const [creating, setCreating] = useState(false);
  const [createdInfo, setCreatedInfo] = useState(null);
  const [copied, setCopied] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostName, teamName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create room.');

      setCreatedInfo(data);
      setRoomState(data.room);
      setSession({
        roomId: data.roomId,
        roomToken: data.roomToken,
        playerId: data.playerId,
        sessionToken: data.sessionToken,
        slot: 'player1',
      });
      showToast(`Room ${data.roomId} created! Share QR or code with Player 2.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const copyText = (label, value) => {
    navigator.clipboard?.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-2xl glass-panel gold-border-glow rounded-3xl p-6 sm:p-8">
        <button
          onClick={() => setScreen('MENU')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-arena-gold transition mb-5"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Main Menu
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-arena-gold/20 border border-arena-gold/50 flex items-center justify-center">
            <QrCode className="w-6 h-6 text-arena-gold" />
          </div>
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
              Create Match Room
            </h2>
            <p className="text-xs text-slate-400">
              Generate a secure 2-player room with QR code authentication
            </p>
          </div>
        </div>

        {!createdInfo ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                  Your Name (Player 1)
                </label>
                <input
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  maxLength={20}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 focus:border-arena-gold outline-none text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                  Franchise Name
                </label>
                <input
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  maxLength={24}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 focus:border-arena-gold outline-none text-sm text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#f6d878] via-[#d4af37] to-[#b8891b] text-[#070b14] font-display text-lg font-extrabold uppercase tracking-wider shadow-gold hover:brightness-105 transition flex items-center justify-center gap-2"
            >
              {creating ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Generate Room & QR Code'}
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="flex flex-col items-center bg-slate-900/80 border border-slate-700/80 rounded-2xl p-5">
              <img
                src={createdInfo.qrDataUrl}
                alt="Room Invite QR Code"
                className="w-52 h-52 rounded-xl bg-white p-2"
              />
              <span className="mt-3 text-[11px] text-slate-400 text-center">
                Player 2 can scan this QR using Join Room or any phone camera
              </span>
            </div>

            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Room Code</div>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-display text-2xl font-bold tracking-[0.22em] text-arena-goldLight">
                    {createdInfo.roomId}
                  </span>
                  <button
                    onClick={() => copyText('code', createdInfo.roomId)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    {copied === 'code' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Security Token
                </div>
                <div className="flex items-center justify-between mt-1 gap-2">
                  <span className="font-mono text-xs text-slate-200 truncate">
                    {createdInfo.roomToken}
                  </span>
                  <button
                    onClick={() => copyText('token', createdInfo.roomToken)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0"
                  >
                    {copied === 'token' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                onClick={() => copyText('url', createdInfo.joinUrl)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 flex items-center justify-center gap-2 transition"
              >
                {copied === 'url' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copied === 'url' ? 'Invite Link Copied!' : 'Copy Secure Invite Link'}
              </button>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2 text-xs text-emerald-400">
                  <Wifi className="w-4 h-4 animate-pulse" /> Waiting in Lobby...
                </div>
                <button
                  onClick={() => setScreen('LOBBY')}
                  className="px-4 py-2 rounded-xl bg-arena-gold text-[#070b14] text-xs font-bold uppercase tracking-wider hover:brightness-105 transition"
                >
                  Enter Lobby
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
