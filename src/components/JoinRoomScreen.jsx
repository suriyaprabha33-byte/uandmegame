import React, { useEffect, useState } from 'react';
import { ArrowLeft, Camera, KeyRound, Loader2, LogIn } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import QrScannerModal from './QrScannerModal.jsx';

export default function JoinRoomScreen() {
  const { settings, prefillJoin, setSession, setRoomState, setScreen, showToast } = useGame();
  const [roomId, setRoomId] = useState(prefillJoin.roomId || '');
  const [roomToken, setRoomToken] = useState(prefillJoin.roomToken || '');
  const [playerName, setPlayerName] = useState(
    settings.playerName && settings.playerName !== 'Skipper' ? settings.playerName : 'Challenger'
  );
  const [teamName, setTeamName] = useState('Titan Chargers');
  const [joining, setJoining] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (prefillJoin.roomId) setRoomId(prefillJoin.roomId);
    if (prefillJoin.roomToken) setRoomToken(prefillJoin.roomToken);
  }, [prefillJoin]);

  const parseScannedPayload = (rawText) => {
    setScannerOpen(false);
    try {
      const url = new URL(rawText);
      const r = url.searchParams.get('room');
      const t = url.searchParams.get('token');
      if (r) setRoomId(r.toUpperCase());
      if (t) setRoomToken(t);
      showToast('QR Code scanned! Verify your team name and join.', 'success');
    } catch {
      // Fallback if QR or pasted string is ROOM:TOKEN
      const parts = String(rawText).trim().split(/[:\s]+/);
      if (parts[0]) setRoomId(parts[0].toUpperCase());
      if (parts[1]) setRoomToken(parts[1]);
    }
  };

  const handleInvitePaste = (val) => {
    if (val.includes('room=') && val.includes('token=')) {
      parseScannedPayload(val);
      return;
    }
    setRoomId(val.toUpperCase());
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: roomId.trim().toUpperCase(),
          roomToken: roomToken.trim(),
          playerName,
          teamName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not join room.');

      setRoomState(data.room);
      setSession({
        roomId: data.roomId,
        roomToken: data.roomToken,
        playerId: data.playerId,
        sessionToken: data.sessionToken,
        slot: 'player2',
      });
      showToast(`Joined Room ${data.roomId}!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-xl glass-panel gold-border-glow rounded-3xl p-6 sm:p-8">
        <button
          onClick={() => setScreen('MENU')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-arena-gold transition mb-5"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Main Menu
        </button>

        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-center">
              <KeyRound className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                Join Match Room
              </h2>
              <p className="text-xs text-slate-400">
                Scan QR code or enter Room Code & Security Token
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 text-xs font-semibold hover:bg-sky-500/30 transition flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4" /> Scan QR
          </button>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                Room Code (or Paste Invite Link)
              </label>
              <input
                value={roomId}
                onChange={(e) => handleInvitePaste(e.target.value)}
                placeholder="e.g. K7P9M2"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 focus:border-arena-gold outline-none text-sm font-display tracking-widest text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                Security Token
              </label>
              <input
                value={roomToken}
                onChange={(e) => setRoomToken(e.target.value)}
                placeholder="Paste token from host"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 focus:border-arena-gold outline-none text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                Your Name (Player 2)
              </label>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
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
            disabled={joining}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#38bdf8] to-[#0284c7] text-slate-950 font-display text-lg font-extrabold uppercase tracking-wider hover:brightness-110 transition flex items-center justify-center gap-2"
          >
            {joining ? <Loader2 className="w-5 h-5 animate-spin" /> : <><LogIn className="w-5 h-5" /> Connect to Room</>}
          </button>
        </form>
      </div>

      {scannerOpen && (
        <QrScannerModal onDetected={parseScannedPayload} onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
}
