import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';

import {
  initDatabase,
  loadPlayersCatalog,
  saveMatchSummary,
  getRecentMatches,
  closeDatabase,
  getDbMode,
} from './server/db.js';
import { RoomManager } from './server/roomManager.js';
import { AuctionEngine } from './server/auctionEngine.js';
import { validateTeamLineup } from './server/teamValidator.js';
import {
  createMatchState,
  resolveDelivery,
  selectNextBowler,
  startSecondInnings,
} from './src/shared/cricketEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');

export async function createArenaServer() {
  await initDatabase();
  const catalog = loadPlayersCatalog();
  const roomManager = new RoomManager();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // Allow Three.js WebGL shaders, blobs, and inline QR data URLs
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 25000,
    pingInterval: 10000,
  });

  function emitRoomState(room) {
    if (!room) return;
    for (const slot of ['player1', 'player2']) {
      const p = room.players[slot];
      if (p?.socketId) {
        io.to(p.socketId).emit('room:state', roomManager.sanitizeRoomForClient(room, slot));
      }
    }
  }

  const auctionEngine = new AuctionEngine(catalog, emitRoomState);

  // Health endpoint for Render
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'cricket-auction-arena',
      dbMode: getDbMode(),
      activeRooms: roomManager.rooms.size,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Player database & recent matches API
  app.get('/api/players', (_req, res) => {
    res.json({ count: catalog.length, players: catalog });
  });

  app.get('/api/matches', async (_req, res) => {
    const matches = await getRecentMatches(12);
    res.json({ matches });
  });

  // Create room endpoint
  app.post('/api/rooms/create', async (req, res) => {
    try {
      const { hostName, teamName } = req.body || {};
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const host = req.headers['x-forwarded-host'] || req.get('host');
      const baseUrl = host ? `${protocol}://${host}` : '';

      const created = roomManager.createRoom({ hostName, teamName, baseUrl });
      const qrDataUrl = await roomManager.generateRoomQr(created.joinUrl);

      res.status(201).json({
        roomId: created.room.roomId,
        roomToken: created.room.roomToken,
        playerId: created.playerId,
        sessionToken: created.sessionToken,
        slot: created.slot,
        joinUrl: created.joinUrl,
        qrDataUrl,
        room: roomManager.sanitizeRoomForClient(created.room, 'player1'),
      });
    } catch (err) {
      console.error('[API] Room create error:', err);
      res.status(500).json({ error: 'Unable to create room.' });
    }
  });

  // Join room endpoint (Player 2)
  app.post('/api/rooms/join', (req, res) => {
    const { roomId, roomToken, playerName, teamName } = req.body || {};
    if (!roomId || !roomToken) {
      return res.status(400).json({ error: 'Both Room Code and Room Token are required.' });
    }

    const joined = roomManager.joinAsPlayer2({
      roomId,
      roomToken: String(roomToken).trim(),
      playerName,
      teamName,
    });

    if (!joined.ok) {
      return res.status(403).json({ error: joined.error });
    }

    emitRoomState(joined.room);

    return res.status(200).json({
      roomId: joined.room.roomId,
      roomToken: joined.room.roomToken,
      playerId: joined.playerId,
      sessionToken: joined.sessionToken,
      slot: joined.slot,
      room: roomManager.sanitizeRoomForClient(joined.room, 'player2'),
    });
  });

  // Match delivery orchestration (server-authoritative)
  function clearDeliveryTimer(room) {
    if (room.pendingInputs?.timer) {
      clearTimeout(room.pendingInputs.timer);
      room.pendingInputs.timer = null;
    }
  }

  function executeDeliveryIfReady(room, forceResolve = false) {
    if (!room || room.phase !== 'MATCH' || !room.match) return;
    if (room.match.status !== 'INNINGS_1' && room.match.status !== 'INNINGS_2') return;

    const bowl = room.pendingInputs.bowl;
    const bat = room.pendingInputs.bat;
    if (!forceResolve && (!bowl || !bat)) {
      return;
    }

    clearDeliveryTimer(room);
    const finalBowl = bowl || { deliveryType: 'fast', line: 'off', length: 'good' };
    const finalBat = bat || { shotType: 'defensive', timing: 0.5, aimAngle: 15, sprint: false };
    room.pendingInputs.bowl = null;
    room.pendingInputs.bat = null;

    const { ballEvent } = resolveDelivery(room.match, finalBowl, finalBat);
    room.seq += 1;
    room.updatedAt = Date.now();

    if (room.match.status === 'COMPLETED') {
      room.phase = 'RESULTS';
      const inn1 = room.match.innings[0];
      const inn2 = room.match.innings[1];
      saveMatchSummary({
        matchId: `${room.roomId}-${room.match.seed}`,
        roomId: room.roomId,
        winnerName: room.match.result?.winnerName,
        summary: room.match.result?.summary,
        team1: {
          name: room.match.teams[0].name,
          runs: inn1.battingTeamIndex === 0 ? inn1.runs : inn2.runs,
          wickets: inn1.battingTeamIndex === 0 ? inn1.wickets : inn2.wickets,
        },
        team2: {
          name: room.match.teams[1].name,
          runs: inn1.battingTeamIndex === 1 ? inn1.runs : inn2.runs,
          wickets: inn1.battingTeamIndex === 1 ? inn1.wickets : inn2.wickets,
        },
      });
    }

    for (const slot of ['player1', 'player2']) {
      const p = room.players[slot];
      if (p?.socketId) {
        io.to(p.socketId).emit('match:ball-result', {
          seq: room.seq,
          ballEvent,
          room: roomManager.sanitizeRoomForClient(room, slot),
        });
      }
    }
  }

  function scheduleInputSafetyTimeout(room) {
    if (room.pendingInputs.timer) return;
    room.pendingInputs.timer = setTimeout(() => {
      executeDeliveryIfReady(room, true);
    }, 15000);
  }

  // Socket.IO connection & real-time events
  io.on('connection', (socket) => {
    socket.on('room:authenticate', (payload, ack) => {
      const { roomId, playerId, sessionToken, roomToken } = payload || {};
      const auth = roomManager.authenticateSocket({ roomId, playerId, sessionToken, roomToken });
      if (!auth.ok) {
        ack?.({ ok: false, error: auth.error });
        socket.emit('room:error', { message: auth.error });
        return;
      }

      const { room, player, slot } = auth;
      // Disconnect any previous stale socket for the same player session (reconnection)
      if (player.socketId && player.socketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(player.socketId);
        oldSocket?.leave(room.roomId);
      }

      player.socketId = socket.id;
      player.connected = true;
      room.updatedAt = Date.now();

      socket.data.roomId = room.roomId;
      socket.data.slot = slot;
      socket.data.playerId = player.playerId;
      socket.join(room.roomId);

      ack?.({
        ok: true,
        slot,
        room: roomManager.sanitizeRoomForClient(room, slot),
      });
      emitRoomState(room);
    });

    function getAuthedContext() {
      const room = roomManager.getRoom(socket.data.roomId);
      if (!room) return null;
      const slot = roomManager.getPlayerSlotBySocket(room, socket.id);
      if (!slot) return null;
      return { room, slot, player: room.players[slot] };
    }

    socket.on('lobby:update-profile', ({ name, teamName }, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      if (ctx.room.phase !== 'LOBBY') return ack?.({ ok: false, error: 'Match already started.' });

      if (name) ctx.player.name = String(name).trim().slice(0, 20) || ctx.player.name;
      if (teamName) ctx.player.teamName = String(teamName).trim().slice(0, 24) || ctx.player.teamName;
      ctx.room.seq += 1;
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('lobby:toggle-ready', (_payload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      if (ctx.room.phase !== 'LOBBY') return ack?.({ ok: false, error: 'Not in lobby.' });

      ctx.player.ready = !ctx.player.ready;
      ctx.room.seq += 1;
      ctx.room.updatedAt = Date.now();
      emitRoomState(ctx.room);
      ack?.({ ok: true, ready: ctx.player.ready });
    });

    socket.on('lobby:start-auction', (_payload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (slot !== 'player1') {
        return ack?.({ ok: false, error: 'Only the host (Player 1) can start the auction.' });
      }
      if (!room.players.player1?.connected || !room.players.player2?.connected) {
        return ack?.({ ok: false, error: 'Both players must be connected.' });
      }
      if (!room.players.player1.ready || !room.players.player2.ready) {
        return ack?.({ ok: false, error: 'Both players must mark Ready first.' });
      }

      auctionEngine.startAuction(room);
      ack?.({ ok: true });
    });

    socket.on('auction:bid', ({ amount } = {}, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const res = auctionEngine.placeBid(ctx.room, ctx.slot, amount);
      ack?.(res);
    });

    socket.on('auction:pass', (_payload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const res = auctionEngine.passLot(ctx.room, ctx.slot);
      ack?.(res);
    });

    socket.on('auction:fast-draft', (_payload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const res = auctionEngine.voteFastDraft(ctx.room, ctx.slot);
      ack?.(res);
    });

    socket.on('team:submit-lineup', (lineupPayload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, player } = ctx;
      if (room.phase !== 'TEAM_MANAGEMENT') {
        return ack?.({ ok: false, error: 'Not in Team Management phase.' });
      }

      const validation = validateTeamLineup(player.squad, lineupPayload);
      if (!validation.valid) {
        return ack?.({ ok: false, error: validation.error });
      }

      player.lineup = validation.lineup;
      player.teamConfirmed = true;
      room.seq += 1;
      room.updatedAt = Date.now();

      if (room.players.player1.teamConfirmed && room.players.player2.teamConfirmed) {
        const callerSlot = Math.random() < 0.5 ? 'player1' : 'player2';
        room.phase = 'TOSS';
        room.toss = {
          status: 'AWAITING_CALL', // AWAITING_CALL | AWAITING_DECISION | DONE
          callerSlot,
          callerName: room.players[callerSlot].name,
          call: null,
          coinResult: null,
          winnerSlot: null,
          winnerName: null,
          decision: null,
        };
      }

      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on('toss:call', ({ call }, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (room.phase !== 'TOSS' || !room.toss || room.toss.status !== 'AWAITING_CALL') {
        return ack?.({ ok: false, error: 'Toss call is not active.' });
      }
      if (slot !== room.toss.callerSlot) {
        return ack?.({ ok: false, error: 'Waiting for the designated caller.' });
      }
      if (call !== 'HEADS' && call !== 'TAILS') {
        return ack?.({ ok: false, error: 'Invalid toss call.' });
      }

      const coinResult = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
      const winnerSlot = coinResult === call ? slot : slot === 'player1' ? 'player2' : 'player1';
      room.toss.call = call;
      room.toss.coinResult = coinResult;
      room.toss.winnerSlot = winnerSlot;
      room.toss.winnerName = room.players[winnerSlot].name;
      room.toss.status = 'AWAITING_DECISION';
      room.seq += 1;
      emitRoomState(room);
      ack?.({ ok: true, coinResult, winnerSlot });
    });

    socket.on('toss:decision', ({ decision }, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (room.phase !== 'TOSS' || !room.toss || room.toss.status !== 'AWAITING_DECISION') {
        return ack?.({ ok: false, error: 'Toss decision is not active.' });
      }
      if (slot !== room.toss.winnerSlot) {
        return ack?.({ ok: false, error: 'Only the toss winner can choose.' });
      }
      if (decision !== 'BAT' && decision !== 'BOWL') {
        return ack?.({ ok: false, error: 'Choose BAT or BOWL.' });
      }

      room.toss.decision = decision;
      room.toss.status = 'DONE';
      const winnerIdx = room.toss.winnerSlot === 'player1' ? 0 : 1;
      const battingFirstIndex = decision === 'BAT' ? winnerIdx : winnerIdx === 0 ? 1 : 0;

      room.match = createMatchState({
        roomId: room.roomId,
        teams: [
          {
            slot: 'player1',
            name: room.players.player1.teamName,
            squad: room.players.player1.squad,
            lineup: room.players.player1.lineup,
          },
          {
            slot: 'player2',
            name: room.players.player2.teamName,
            squad: room.players.player2.squad,
            lineup: room.players.player2.lineup,
          },
        ],
        battingFirstIndex,
        seed: Date.now(),
      });
      room.phase = 'MATCH';
      room.seq += 1;
      room.updatedAt = Date.now();
      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on('match:bowl-input', (input, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (room.phase !== 'MATCH' || !room.match) {
        return ack?.({ ok: false, error: 'Match is not active.' });
      }
      const inn = room.match.innings[room.match.currentInnings - 1];
      const bowlingSlot = room.match.teams[inn.bowlingTeamIndex].slot;
      if (slot !== bowlingSlot) {
        return ack?.({ ok: false, error: 'You are batting this innings.' });
      }
      if (room.pendingInputs.bowl) {
        return ack?.({ ok: false, error: 'Delivery already locked in.' });
      }

      room.pendingInputs.bowl = {
        deliveryType: input?.deliveryType || 'fast',
        line: input?.line || 'off',
        length: input?.length || 'good',
      };
      io.to(room.roomId).emit('match:input-status', {
        bowlReady: true,
        batReady: Boolean(room.pendingInputs.bat),
      });
      scheduleInputSafetyTimeout(room);
      executeDeliveryIfReady(room, false);
      ack?.({ ok: true });
    });

    socket.on('match:bat-input', (input, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (room.phase !== 'MATCH' || !room.match) {
        return ack?.({ ok: false, error: 'Match is not active.' });
      }
      const inn = room.match.innings[room.match.currentInnings - 1];
      const battingSlot = room.match.teams[inn.battingTeamIndex].slot;
      if (slot !== battingSlot) {
        return ack?.({ ok: false, error: 'You are bowling this innings.' });
      }
      if (room.pendingInputs.bat) {
        return ack?.({ ok: false, error: 'Shot already locked in.' });
      }

      room.pendingInputs.bat = {
        shotType: input?.shotType || 'drive',
        timing: Number(input?.timing ?? 0.5),
        aimAngle: Number(input?.aimAngle ?? 15),
        sprint: Boolean(input?.sprint),
      };
      io.to(room.roomId).emit('match:input-status', {
        bowlReady: Boolean(room.pendingInputs.bowl),
        batReady: true,
      });
      scheduleInputSafetyTimeout(room);
      executeDeliveryIfReady(room, false);
      ack?.({ ok: true });
    });

    socket.on('match:select-bowler', ({ bowlerId }, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room, slot } = ctx;
      if (room.phase !== 'MATCH' || !room.match) {
        return ack?.({ ok: false, error: 'Match is not active.' });
      }
      const inn = room.match.innings[room.match.currentInnings - 1];
      const bowlingSlot = room.match.teams[inn.bowlingTeamIndex].slot;
      if (slot !== bowlingSlot) {
        return ack?.({ ok: false, error: 'Only the bowling captain can change bowler.' });
      }
      const selected = selectNextBowler(room.match, bowlerId);
      room.seq += 1;
      emitRoomState(room);
      ack?.({ ok: true, bowlerId: selected });
    });

    socket.on('match:start-second-innings', (_payload, ack) => {
      const ctx = getAuthedContext();
      if (!ctx) return ack?.({ ok: false, error: 'Not authenticated.' });
      const { room } = ctx;
      if (room.phase !== 'MATCH' || room.match?.status !== 'INNINGS_BREAK') {
        return ack?.({ ok: false, error: 'Not in innings break.' });
      }
      startSecondInnings(room.match);
      room.pendingInputs.bowl = null;
      room.pendingInputs.bat = null;
      room.seq += 1;
      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const room = roomManager.getRoom(socket.data.roomId);
      if (!room) return;
      const slot = roomManager.getPlayerSlotBySocket(room, socket.id);
      if (!slot || !room.players[slot]) return;
      room.players[slot].connected = false;
      room.players[slot].socketId = null;
      room.updatedAt = Date.now();
      room.seq += 1;
      emitRoomState(room);
    });
  });

  // Periodic stale room cleanup every 5 minutes
  const cleanupInterval = setInterval(() => {
    roomManager.cleanupStaleRooms();
  }, 5 * 60 * 1000);

  // Serve Vite production build if present
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR, { maxAge: '1d' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path === '/health') {
        return next();
      }
      return res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send('Cricket Auction Arena backend is running. Build frontend with npm run build.');
    });
  }

  async function shutdown() {
    clearInterval(cleanupInterval);
    for (const room of roomManager.rooms.values()) {
      if (room.auction?.timerHandle) clearInterval(room.auction.timerHandle);
      clearDeliveryTimer(room);
    }
    io.close();
    await closeDatabase();
    server.close();
  }

  return { app, server, io, roomManager, auctionEngine, shutdown };
}

// Start server when invoked directly (e.g. node server.js)
const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const PORT = Number(process.env.PORT || 3000);
  const HOST = '0.0.0.0';

  const { server, shutdown } = await createArenaServer();
  server.listen(PORT, HOST, () => {
    console.log(`[Server] Cricket Auction Arena listening on http://${HOST}:${PORT}`);
  });

  const handleSignal = async (sig) => {
    console.log(`[Server] Received ${sig}, shutting down gracefully...`);
    await shutdown();
    process.exit(0);
  };

  process.on('SIGTERM', () => handleSignal('SIGTERM'));
  process.on('SIGINT', () => handleSignal('SIGINT'));
}
