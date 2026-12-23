import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { playSfx } from '../utils/soundFx.js';

const GameContext = createContext(null);

const DEFAULT_SETTINGS = {
  soundEnabled: true,
  graphicsQuality: 'high', // high | medium
  cameraPreference: 'broadcast', // broadcast | action
  playerName: 'Skipper',
  teamName: 'Royal Strikers',
};

const SESSION_KEY = 'caa_room_session_v1';
const SETTINGS_KEY = 'caa_settings_v1';

export function GameProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [screen, setScreen] = useState('MENU');
  const [playersCatalog, setPlayersCatalog] = useState([]);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  // Room & multiplayer state
  const [session, setSession] = useState(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [roomState, setRoomState] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [inputStatus, setInputStatus] = useState({ bowlReady: false, batReady: false });
  const [lastBallEvent, setLastBallEvent] = useState(null);
  const [prefillJoin, setPrefillJoin] = useState({ roomId: '', roomToken: '' });
  const [toast, setToast] = useState(null);

  const socketRef = useRef(null);

  const showToast = (message, tone = 'info') => {
    setToast({ message, tone, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Online / Offline & PWA install prompt listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  // Load 120-player catalog (works offline via SW cached /players.json too)
  useEffect(() => {
    fetch('/players.json')
      .then((r) => (r.ok ? r.json() : fetch('/api/players').then((ar) => ar.json()).then((d) => d.players)))
      .then((data) => {
        if (Array.isArray(data)) setPlayersCatalog(data);
      })
      .catch(() => {});
  }, []);

  // Check QR deep link query params (?room=XXX&token=YYY)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room');
    const t = params.get('token');
    if (r) {
      setPrefillJoin({ roomId: r.toUpperCase(), roomToken: t || '' });
      setScreen('JOIN_ROOM');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Persist session credentials
  useEffect(() => {
    try {
      if (session) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [session]);

  // Manage Socket.IO lifecycle when session is active
  useEffect(() => {
    if (!session?.roomId || !session?.playerId || !session?.sessionToken) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      return;
    }

    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    const authenticate = () => {
      socket.emit('room:authenticate', session, (res) => {
        if (res?.ok && res.room) {
          setRoomState(res.room);
          syncScreenWithPhase(res.room.phase);
        } else if (res?.error) {
          showToast(res.error, 'error');
        }
      });
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      authenticate();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('room:state', (nextRoom) => {
      setRoomState(nextRoom);
      syncScreenWithPhase(nextRoom.phase);
    });

    socket.on('match:input-status', (status) => {
      setInputStatus(status);
    });

    socket.on('match:ball-result', (payload) => {
      setInputStatus({ bowlReady: false, batReady: false });
      if (payload?.ballEvent) {
        setLastBallEvent(payload.ballEvent);
        if (payload.ballEvent.wicket) playSfx('wicket', settings.soundEnabled);
        else if (payload.ballEvent.isBoundary) playSfx('boundary', settings.soundEnabled);
        else if (payload.ballEvent.shotType) playSfx('bat', settings.soundEnabled);
      }
      if (payload?.room) {
        setRoomState(payload.room);
        syncScreenWithPhase(payload.room.phase);
      }
    });

    socket.on('room:error', (err) => {
      showToast(err?.message || 'Connection error', 'error');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session?.roomId, session?.playerId, session?.sessionToken]);

  const syncScreenWithPhase = (phase) => {
    const phaseToScreen = {
      LOBBY: 'LOBBY',
      AUCTION: 'AUCTION',
      TEAM_MANAGEMENT: 'TEAM_MANAGEMENT',
      TOSS: 'TOSS',
      MATCH: 'MATCH',
      RESULTS: 'RESULTS',
    };
    if (phaseToScreen[phase]) {
      setScreen(phaseToScreen[phase]);
    }
  };

  const emitAction = (eventName, payload = {}) =>
    new Promise((resolve) => {
      if (!socketRef.current || !socketRef.current.connected) {
        resolve({ ok: false, error: 'Not connected to server.' });
        return;
      }
      socketRef.current.emit(eventName, payload, (ack) => {
        resolve(ack || { ok: true });
      });
    });

  const leaveRoom = () => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSession(null);
    setRoomState(null);
    setLastBallEvent(null);
    setInputStatus({ bowlReady: false, batReady: false });
    setScreen('MENU');
  };

  const triggerPwaInstall = async () => {
    if (!installPromptEvent) return false;
    installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === 'accepted') setInstallPromptEvent(null);
    return outcome === 'accepted';
  };

  const value = useMemo(
    () => ({
      screen,
      setScreen,
      settings,
      setSettings,
      showSettings,
      setShowSettings,
      playersCatalog,
      isOnline,
      installPromptEvent,
      triggerPwaInstall,
      session,
      setSession,
      roomState,
      setRoomState,
      socketConnected,
      inputStatus,
      lastBallEvent,
      setLastBallEvent,
      prefillJoin,
      setPrefillJoin,
      emitAction,
      leaveRoom,
      toast,
      showToast,
    }),
    [
      screen,
      settings,
      showSettings,
      playersCatalog,
      isOnline,
      installPromptEvent,
      session,
      roomState,
      socketConnected,
      inputStatus,
      lastBallEvent,
      prefillJoin,
      toast,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
