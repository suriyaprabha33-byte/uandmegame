import React from 'react';
import { GameProvider, useGame } from './context/GameContext.jsx';
import StadiumBackdrop3D from './components/StadiumBackdrop3D.jsx';
import MainMenu from './components/MainMenu.jsx';
import CreateRoomScreen from './components/CreateRoomScreen.jsx';
import JoinRoomScreen from './components/JoinRoomScreen.jsx';
import LobbyScreen from './components/LobbyScreen.jsx';
import PlayerCollectionScreen from './components/PlayerCollectionScreen.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import AuctionRoomScreen from './components/AuctionRoomScreen.jsx';
import TeamManagementScreen from './components/TeamManagementScreen.jsx';
import TossScreen from './components/TossScreen.jsx';
import MatchArenaScreen from './components/MatchArenaScreen.jsx';
import MatchResultsScreen from './components/MatchResultsScreen.jsx';
import PracticeModeScreen from './components/PracticeModeScreen.jsx';

function ArenaRouter() {
  const { screen, showSettings, setShowSettings, toast } = useGame();

  const isFull3DMatch = screen === 'MATCH' || screen === 'PRACTICE';

  return (
    <div className="relative min-h-screen bg-[#070b14] text-slate-100 overflow-x-hidden">
      {!isFull3DMatch && <StadiumBackdrop3D />}

      {screen === 'MENU' && <MainMenu />}
      {screen === 'CREATE_ROOM' && <CreateRoomScreen />}
      {screen === 'JOIN_ROOM' && <JoinRoomScreen />}
      {screen === 'LOBBY' && <LobbyScreen />}
      {screen === 'AUCTION' && <AuctionRoomScreen />}
      {screen === 'TEAM_MANAGEMENT' && <TeamManagementScreen />}
      {screen === 'TOSS' && <TossScreen />}
      {screen === 'MATCH' && <MatchArenaScreen />}
      {screen === 'RESULTS' && <MatchResultsScreen />}
      {screen === 'COLLECTION' && <PlayerCollectionScreen />}
      {screen === 'PRACTICE' && <PracticeModeScreen />}

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-panel border text-xs font-semibold backdrop-blur-md ${
              toast.tone === 'error'
                ? 'bg-red-950/90 border-red-500/60 text-red-100'
                : toast.tone === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-100'
                  : 'bg-slate-900/95 border-arena-gold/50 text-slate-100'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <ArenaRouter />
    </GameProvider>
  );
}
