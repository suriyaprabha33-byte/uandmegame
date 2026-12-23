import React, { useEffect, useState } from 'react';
import {
  Trophy,
  PlusCircle,
  QrCode,
  Play,
  Users,
  Settings,
  Swords,
  Download,
  Wifi,
  WifiOff,
  Sparkles,
} from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';

export default function MainMenu() {
  const {
    setScreen,
    setShowSettings,
    isOnline,
    installPromptEvent,
    triggerPwaInstall,
    session,
    roomState,
  } = useGame();
  const [recentMatches, setRecentMatches] = useState([]);

  useEffect(() => {
    if (!isOnline) return;
    fetch('/api/matches')
      .then((r) => (r.ok ? r.json() : { matches: [] }))
      .then((d) => setRecentMatches(d.matches || []))
      .catch(() => {});
  }, [isOnline]);

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-between px-4 py-5 md:px-10 md:py-8 max-w-6xl mx-auto">
      {/* Top Status Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full glass-panel text-xs font-medium">
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300">Arena Servers Online</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-amber-300">Offline Mode (Practice Available)</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {installPromptEvent && (
            <button
              onClick={triggerPwaInstall}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-arena-gold/20 border border-arena-gold/60 text-arena-goldLight text-xs font-semibold hover:bg-arena-gold/30 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </button>
          )}
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel text-xs font-semibold text-slate-200 hover:border-arena-gold/60 transition"
          >
            <Settings className="w-3.5 h-3.5 text-arena-gold" />
            Settings
          </button>
        </div>
      </header>

      {/* Hero Logo & Action Grid */}
      <main className="my-auto py-8 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-arena-gold/15 border border-arena-gold/40 text-arena-goldLight text-xs uppercase tracking-[0.22em] font-semibold mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          1v1 Multiplayer • 5-Over 3D Championship
        </div>

        <div className="flex items-center justify-center gap-3 mb-2">
          <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-[#f6d878] via-[#d4af37] to-[#8a6a12] flex items-center justify-center shadow-gold">
            <Trophy className="w-7 h-7 md:w-8 md:h-8 text-[#070b14]" />
          </div>
        </div>

        <h1 className="font-display text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-wider uppercase gold-gradient-text drop-shadow-sm">
          CRICKET AUCTION ARENA
        </h1>
        <p className="mt-3 max-w-2xl text-sm sm:text-base text-slate-300 leading-relaxed">
          Two Players. Two Teams. <span className="text-arena-goldLight font-semibold">₹100 Crore Each.</span>{' '}
          Outbid your rival in the live auction hall, lock in your XI, and battle in a realistic 3D stadium.
        </p>

        {/* Resume active room banner if disconnected briefly */}
        {session?.roomId && roomState && (
          <button
            onClick={() => setScreen(roomState.phase || 'LOBBY')}
            className="mt-5 px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-sm font-semibold hover:bg-emerald-500/30 transition"
          >
            Rejoin Active Room ({session.roomId} • {roomState.phase})
          </button>
        )}

        {/* Primary CTA Buttons */}
        <div className="mt-8 w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <button
            onClick={() => setScreen('CREATE_ROOM')}
            disabled={!isOnline}
            className="sm:col-span-2 lg:col-span-1 group relative overflow-hidden rounded-2xl p-5 text-left bg-gradient-to-br from-[#d4af37] via-[#c79e25] to-[#8f6d13] text-[#070b14] shadow-gold hover:brightness-105 active:scale-[0.99] transition disabled:opacity-50"
          >
            <div className="flex items-center justify-between">
              <Play className="w-7 h-7 fill-current" />
              <span className="text-[11px] font-bold uppercase tracking-widest bg-[#070b14]/15 px-2.5 py-0.5 rounded-full">
                1v1 Live
              </span>
            </div>
            <div className="mt-4 font-display text-2xl font-extrabold uppercase tracking-wide">
              Play Now
            </div>
            <div className="text-xs font-medium opacity-85 mt-0.5">
              Host a match & invite via QR code
            </div>
          </button>

          <button
            onClick={() => setScreen('CREATE_ROOM')}
            disabled={!isOnline}
            className="rounded-2xl p-5 text-left glass-panel gold-border-glow hover:bg-slate-800/70 transition disabled:opacity-50"
          >
            <PlusCircle className="w-6 h-6 text-arena-gold" />
            <div className="mt-3 font-display text-xl font-bold tracking-wide text-white">
              Create Room
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Generate room ID, token & QR invite
            </div>
          </button>

          <button
            onClick={() => setScreen('JOIN_ROOM')}
            disabled={!isOnline}
            className="rounded-2xl p-5 text-left glass-panel gold-border-glow hover:bg-slate-800/70 transition disabled:opacity-50"
          >
            <QrCode className="w-6 h-6 text-sky-400" />
            <div className="mt-3 font-display text-xl font-bold tracking-wide text-white">
              Join Room
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Scan QR code or enter room code
            </div>
          </button>

          <button
            onClick={() => setScreen('PRACTICE')}
            className="rounded-2xl p-5 text-left glass-panel hover:border-emerald-400/50 transition"
          >
            <Swords className="w-6 h-6 text-emerald-400" />
            <div className="mt-3 font-display text-xl font-bold tracking-wide text-white">
              Practice Mode
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Solo 3D batting & bowling vs AI (Offline Ready)
            </div>
          </button>

          <button
            onClick={() => setScreen('COLLECTION')}
            className="rounded-2xl p-5 text-left glass-panel hover:border-arena-gold/50 transition"
          >
            <Users className="w-6 h-6 text-amber-300" />
            <div className="mt-3 font-display text-xl font-bold tracking-wide text-white">
              Player Collection
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Scout 120 fictional cricket stars
            </div>
          </button>

          <button
            onClick={() => setShowSettings(true)}
            className="rounded-2xl p-5 text-left glass-panel hover:border-slate-500 transition"
          >
            <Settings className="w-6 h-6 text-slate-300" />
            <div className="mt-3 font-display text-xl font-bold tracking-wide text-white">
              Settings & PWA
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Audio, 3D quality, profile & install guide
            </div>
          </button>
        </div>
      </main>

      {/* Bottom Highlights & Recent Results */}
      <footer className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-800/70 text-xs text-slate-400">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <span>₹100 Cr Auction Purse</span>
          <span className="text-slate-600">•</span>
          <span>11 Players / Squad</span>
          <span className="text-slate-600">•</span>
          <span>5 Overs / Innings</span>
          <span className="text-slate-600">•</span>
          <span>AI Fielding & Authoritative Server</span>
        </div>

        {recentMatches.length > 0 && (
          <div className="text-arena-goldLight/90 truncate max-w-md">
            Latest Result: {recentMatches[0].summary}
          </div>
        )}
      </footer>
    </div>
  );
}
