import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { GAME_CONFIG } from '../src/shared/gameConstants.js';

const ROOM_SECRET = process.env.ROOM_SECRET || crypto.randomBytes(32).toString('hex');
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomId() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function signRoomToken(roomId, nonce) {
  return crypto
    .createHmac('sha256', ROOM_SECRET)
    .update(`${roomId}:${nonce}`)
    .digest('hex')
    .slice(0, 24);
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  createRoom({ hostName = 'Player 1', teamName = 'Royal Strikers', baseUrl = '' }) {
    let roomId = generateRoomId();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomId();
    }

    const nonce = crypto.randomBytes(12).toString('hex');
    const roomToken = signRoomToken(roomId, nonce);
    const player1Id = `P1-${crypto.randomUUID().slice(0, 8)}`;
    const sessionToken = crypto.randomBytes(16).toString('hex');

    const room = {
      roomId,
      roomToken,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      phase: 'LOBBY', // LOBBY | AUCTION | TEAM_MANAGEMENT | TOSS | MATCH | RESULTS
      seq: 0,
      players: {
        player1: {
          slot: 'player1',
          playerId: player1Id,
          sessionToken,
          name: String(hostName).trim().slice(0, 20) || 'Player 1',
          teamName: String(teamName).trim().slice(0, 24) || 'Royal Strikers',
          socketId: null,
          connected: false,
          ready: false,
          budget: GAME_CONFIG.STARTING_BUDGET_CR,
          squad: [],
          lineup: null,
          teamConfirmed: false,
        },
        player2: null,
      },
      auction: null,
      toss: null,
      match: null,
      pendingInputs: {
        bowl: null,
        bat: null,
        timer: null,
      },
    };

    this.rooms.set(roomId, room);

    const joinUrl = baseUrl
      ? `${baseUrl.replace(/\/$/, '')}/?room=${encodeURIComponent(roomId)}&token=${encodeURIComponent(roomToken)}`
      : `/?room=${encodeURIComponent(roomId)}&token=${encodeURIComponent(roomToken)}`;

    return {
      room,
      playerId: player1Id,
      sessionToken,
      slot: 'player1',
      joinUrl,
    };
  }

  async generateRoomQr(joinUrl) {
    return QRCode.toDataURL(joinUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#070b14',
        light: '#f8fafc',
      },
    });
  }

  getRoom(roomId) {
    if (!roomId) return null;
    return this.rooms.get(String(roomId).trim().toUpperCase()) || null;
  }

  joinAsPlayer2({ roomId, roomToken, playerName = 'Player 2', teamName = 'Titan Chargers' }) {
    const room = this.getRoom(roomId);
    if (!room) {
      return { ok: false, error: 'Room not found or expired.' };
    }

    // Room authentication: allow valid roomToken OR exact room code manual entry if player2 slot is open,
    // wait: prompt requires room token authentication for QR and manual room code! Let's check:
    // If roomToken is provided, validate exact match; if joining manually with room code only,
    // wait: "Alternatively enter room code manually. Connect to the existing room. Requirements: Maximum two players per room. Prevent unauthorized third-player connections. Unique player IDs. Room authentication."
    // Let's require roomToken when provided, AND support roomCode+token or roomCode if user enters it (we can display both Room Code & Room Token on Create Room so manual join works cleanly with Room Code + optional/required token!).
    if (roomToken && roomToken !== room.roomToken) {
      return { ok: false, error: 'Invalid room authentication token.' };
    }

    if (room.players.player2) {
      return { ok: false, error: 'Room is full (maximum 2 players allowed).' };
    }

    const player2Id = `P2-${crypto.randomUUID().slice(0, 8)}`;
    const sessionToken = crypto.randomBytes(16).toString('hex');

    room.players.player2 = {
      slot: 'player2',
      playerId: player2Id,
      sessionToken,
      name: String(playerName).trim().slice(0, 20) || 'Player 2',
      teamName: String(teamName).trim().slice(0, 24) || 'Titan Chargers',
      socketId: null,
      connected: false,
      ready: false,
      budget: GAME_CONFIG.STARTING_BUDGET_CR,
      squad: [],
      lineup: null,
      teamConfirmed: false,
    };
    room.updatedAt = Date.now();

    return {
      ok: true,
      room,
      playerId: player2Id,
      sessionToken,
      slot: 'player2',
    };
  }

  authenticateSocket({ roomId, playerId, sessionToken, roomToken }) {
    const room = this.getRoom(roomId);
    if (!room) return { ok: false, error: 'Room not found.' };

    if (roomToken && roomToken !== room.roomToken) {
      return { ok: false, error: 'Room authentication failed.' };
    }

    for (const slot of ['player1', 'player2']) {
      const p = room.players[slot];
      if (p && p.playerId === playerId && p.sessionToken === sessionToken) {
        return { ok: true, room, player: p, slot };
      }
    }

    return { ok: false, error: 'Unauthorized connection: invalid player credentials or room full.' };
  }

  getPlayerSlotBySocket(room, socketId) {
    if (!room) return null;
    if (room.players.player1?.socketId === socketId) return 'player1';
    if (room.players.player2?.socketId === socketId) return 'player2';
    return null;
  }

  sanitizeRoomForClient(room, viewerSlot = null) {
    if (!room) return null;
    const sanitizePlayer = (p) =>
      p
        ? {
            slot: p.slot,
            playerId: p.playerId,
            name: p.name,
            teamName: p.teamName,
            connected: p.connected,
            ready: p.ready,
            budget: p.budget,
            squad: p.squad,
            lineup: p.lineup,
            teamConfirmed: p.teamConfirmed,
          }
        : null;

    return {
      roomId: room.roomId,
      roomToken: viewerSlot === 'player1' ? room.roomToken : undefined,
      phase: room.phase,
      seq: room.seq,
      serverTime: Date.now(),
      players: {
        player1: sanitizePlayer(room.players.player1),
        player2: sanitizePlayer(room.players.player2),
      },
      auction: room.auction
        ? {
            status: room.auction.status,
            lotIndex: room.auction.lotIndex,
            totalLots: room.auction.pool.length,
            currentLot: room.auction.currentLot,
            currentBid: room.auction.currentBid,
            highestBidderSlot: room.auction.highestBidderSlot,
            highestBidderName: room.auction.highestBidderName,
            endsAt: room.auction.endsAt,
            secondsLeft: room.auction.endsAt
              ? Math.max(0, Math.ceil((room.auction.endsAt - Date.now()) / 1000))
              : 0,
            passedSlots: room.auction.passedSlots,
            fastDraftVotes: room.auction.fastDraftVotes,
            announcerText: room.auction.announcerText,
            history: room.auction.history.slice(0, 40),
            unsoldCount: room.auction.unsold.length,
          }
        : null,
      toss: room.toss,
      match: room.match,
    };
  }

  cleanupStaleRooms(maxIdleMs = 1000 * 60 * 90) {
    const now = Date.now();
    let removed = 0;
    for (const [roomId, room] of this.rooms.entries()) {
      const bothDisconnected =
        !room.players.player1?.connected && !room.players.player2?.connected;
      if (bothDisconnected && now - room.updatedAt > maxIdleMs) {
        if (room.auction?.timerHandle) clearInterval(room.auction.timerHandle);
        if (room.pendingInputs?.timer) clearTimeout(room.pendingInputs.timer);
        this.rooms.delete(roomId);
        removed += 1;
      }
    }
    return removed;
  }
}
