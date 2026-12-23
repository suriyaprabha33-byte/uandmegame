import { GAME_CONFIG } from '../src/shared/gameConstants.js';
import { createDefaultTeamState } from './teamValidator.js';

function shufflePoolByTier(catalog) {
  const tiers = ['Marquee', 'Gold', 'Silver', 'Emerging'];
  const result = [];
  for (const tier of tiers) {
    const group = catalog.filter((p) => p.tier === tier);
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    result.push(...group);
  }
  return result;
}

export class AuctionEngine {
  constructor(catalog, emitRoomState) {
    this.catalog = catalog;
    this.emitRoomState = emitRoomState;
  }

  startAuction(room) {
    const pool = shufflePoolByTier(this.catalog);
    room.phase = 'AUCTION';
    room.players.player1.budget = GAME_CONFIG.STARTING_BUDGET_CR;
    room.players.player1.squad = [];
    room.players.player2.budget = GAME_CONFIG.STARTING_BUDGET_CR;
    room.players.player2.squad = [];

    room.auction = {
      status: 'ACTIVE', // ACTIVE | COMPLETED
      pool,
      unsold: [],
      lotIndex: -1,
      currentLot: null,
      currentBid: 0,
      highestBidderSlot: null,
      highestBidderName: null,
      endsAt: null,
      passedSlots: [],
      fastDraftVotes: [],
      announcerText: 'Welcome to the Cricket Auction Arena! Paddle up — ₹100 Crore each!',
      history: [],
      timerHandle: null,
      bidSeq: 0,
    };

    this.advanceToNextLot(room);
    this.startTicker(room);
  }

  startTicker(room) {
    if (room.auction?.timerHandle) {
      clearInterval(room.auction.timerHandle);
    }
    room.auction.timerHandle = setInterval(() => {
      if (!room.auction || room.auction.status !== 'ACTIVE') {
        clearInterval(room.auction?.timerHandle);
        return;
      }
      if (Date.now() >= room.auction.endsAt) {
        this.settleCurrentLot(room);
      }
    }, 250);
  }

  advanceToNextLot(room) {
    const auc = room.auction;
    if (!auc) return;

    const p1Done = room.players.player1.squad.length >= GAME_CONFIG.SQUAD_SIZE;
    const p2Done = room.players.player2.squad.length >= GAME_CONFIG.SQUAD_SIZE;
    if (p1Done && p2Done) {
      this.finishAuction(room);
      return;
    }

    auc.lotIndex += 1;
    if (auc.lotIndex >= auc.pool.length) {
      if (auc.unsold.length > 0) {
        // Re-introduce unsold players at base ₹0.5 Cr
        auc.pool = auc.unsold.map((p) => ({ ...p, basePrice: GAME_CONFIG.MIN_BID_INCREMENT_CR }));
        auc.unsold = [];
        auc.lotIndex = 0;
        auc.announcerText = 'Accelerated Round! Unsold players return at ₹0.5 Cr base price.';
      } else {
        this.finishAuction(room);
        return;
      }
    }

    const player = auc.pool[auc.lotIndex];
    auc.currentLot = player;
    auc.currentBid = player.basePrice;
    auc.highestBidderSlot = null;
    auc.highestBidderName = null;
    auc.passedSlots = [];
    auc.endsAt = Date.now() + GAME_CONFIG.AUCTION_TIMER_SECONDS * 1000;
    auc.announcerText = `On the block: ${player.name} (${player.country} • ${player.role} • OVR ${player.overall}). Opening bid ₹${player.basePrice.toFixed(1)} Cr!`;
    room.seq += 1;
    room.updatedAt = Date.now();
    this.emitRoomState(room);
  }

  canTeamAcquirePlayer(teamPlayer, targetPlayer, bidAmount) {
    if (!teamPlayer || !targetPlayer) return { ok: false, reason: 'Invalid player.' };
    if (teamPlayer.squad.length >= GAME_CONFIG.SQUAD_SIZE) {
      return { ok: false, reason: 'Your 11-player squad is already full.' };
    }
    if (teamPlayer.squad.some((p) => p.id === targetPlayer.id)) {
      return { ok: false, reason: 'Player already owned.' };
    }

    if (targetPlayer.isOverseas) {
      const overseasCount = teamPlayer.squad.filter((p) => p.isOverseas).length;
      if (overseasCount >= GAME_CONFIG.MAX_OVERSEAS_IN_XI) {
        return {
          ok: false,
          reason: `Overseas limit reached (${GAME_CONFIG.MAX_OVERSEAS_IN_XI} max).`,
        };
      }
    }

    // Ensure team keeps ₹0.5 Cr reserve for every remaining empty slot after this one
    const slotsAfterThis = GAME_CONFIG.SQUAD_SIZE - teamPlayer.squad.length - 1;
    const minReserve = slotsAfterThis * GAME_CONFIG.MIN_BID_INCREMENT_CR;
    if (teamPlayer.budget - bidAmount < minReserve - 1e-6) {
      return {
        ok: false,
        reason: `Insufficient budget (must retain ₹${minReserve.toFixed(1)} Cr for ${slotsAfterThis} remaining slot${slotsAfterThis === 1 ? '' : 's'}).`,
      };
    }

    // Ensure team can still finish with at least 1 WK if they have 10 players and 0 WK
    const wkCount = teamPlayer.squad.filter((p) => p.role === 'WK').length;
    if (
      teamPlayer.squad.length === GAME_CONFIG.SQUAD_SIZE - 1 &&
      wkCount === 0 &&
      targetPlayer.role !== 'WK'
    ) {
      return {
        ok: false,
        reason: 'Final slot must be a Wicketkeeper (WK) to complete a valid XI.',
      };
    }

    return { ok: true };
  }

  placeBid(room, slot, requestedAmount = null) {
    if (!room || room.phase !== 'AUCTION' || !room.auction || room.auction.status !== 'ACTIVE') {
      return { ok: false, error: 'Auction is not active.' };
    }
    const auc = room.auction;
    const bidder = room.players[slot];
    if (!bidder || !auc.currentLot) {
      return { ok: false, error: 'No active lot.' };
    }
    if (auc.highestBidderSlot === slot) {
      return { ok: false, error: 'You already hold the highest bid.' };
    }

    // Server-determined next bid amount
    const minRequired =
      auc.highestBidderSlot === null
        ? auc.currentLot.basePrice
        : Number((auc.currentBid + GAME_CONFIG.MIN_BID_INCREMENT_CR).toFixed(1));

    let nextBid = minRequired;
    if (requestedAmount !== null && requestedAmount !== undefined) {
      const parsed = Math.round(Number(requestedAmount) * 2) / 2;
      if (Number.isFinite(parsed) && parsed >= minRequired) {
        nextBid = parsed;
      }
    }

    const check = this.canTeamAcquirePlayer(bidder, auc.currentLot, nextBid);
    if (!check.ok) {
      return { ok: false, error: check.reason };
    }

    auc.bidSeq += 1;
    auc.currentBid = nextBid;
    auc.highestBidderSlot = slot;
    auc.highestBidderName = bidder.teamName;
    auc.passedSlots = auc.passedSlots.filter((s) => s !== slot);
    auc.endsAt = Date.now() + GAME_CONFIG.AUCTION_TIMER_SECONDS * 1000;
    auc.announcerText = `${bidder.teamName} bids ₹${nextBid.toFixed(1)} Cr for ${auc.currentLot.name}! Going once...`;
    room.seq += 1;
    room.updatedAt = Date.now();
    this.emitRoomState(room);

    // If the other player's squad is already full, settle immediately? No, give a brief 3s hammer window or let them pass.
    const otherSlot = slot === 'player1' ? 'player2' : 'player1';
    if (room.players[otherSlot].squad.length >= GAME_CONFIG.SQUAD_SIZE) {
      auc.endsAt = Math.min(auc.endsAt, Date.now() + 2000);
    }

    return { ok: true, bid: nextBid };
  }

  passLot(room, slot) {
    if (!room || room.phase !== 'AUCTION' || !room.auction || room.auction.status !== 'ACTIVE') {
      return { ok: false, error: 'Auction is not active.' };
    }
    const auc = room.auction;
    if (auc.highestBidderSlot === slot) {
      return { ok: false, error: 'Highest bidder cannot pass.' };
    }
    if (!auc.passedSlots.includes(slot)) {
      auc.passedSlots.push(slot);
    }

    const otherSlot = slot === 'player1' ? 'player2' : 'player1';
    const otherFull = room.players[otherSlot].squad.length >= GAME_CONFIG.SQUAD_SIZE;
    const bothPassed = auc.passedSlots.length >= 2;
    const opponentPassedAfterBid = auc.highestBidderSlot !== null && auc.passedSlots.includes(otherSlot === auc.highestBidderSlot ? slot : otherSlot);

    if (bothPassed || opponentPassedAfterBid || (auc.highestBidderSlot && otherFull)) {
      this.settleCurrentLot(room);
    } else {
      auc.announcerText = `${room.players[slot].teamName} passes on ${auc.currentLot.name}.`;
      room.seq += 1;
      this.emitRoomState(room);
    }
    return { ok: true };
  }

  voteFastDraft(room, slot) {
    if (!room || room.phase !== 'AUCTION' || !room.auction || room.auction.status !== 'ACTIVE') {
      return { ok: false, error: 'Auction is not active.' };
    }
    const auc = room.auction;
    if (!auc.fastDraftVotes.includes(slot)) {
      auc.fastDraftVotes.push(slot);
    }
    if (auc.fastDraftVotes.length >= 2) {
      this.autoCompleteRemainingSquads(room);
    } else {
      auc.announcerText = `${room.players[slot].teamName} voted to Fast-Draft remaining slots (waiting for opponent).`;
      room.seq += 1;
      this.emitRoomState(room);
    }
    return { ok: true };
  }

  autoCompleteRemainingSquads(room) {
    const auc = room.auction;
    const remainingPool = [
      ...(auc.currentLot ? [auc.currentLot] : []),
      ...auc.pool.slice(auc.lotIndex + 1),
      ...auc.unsold,
    ];
    let turn = 0;
    for (const candidate of remainingPool) {
      const p1Done = room.players.player1.squad.length >= GAME_CONFIG.SQUAD_SIZE;
      const p2Done = room.players.player2.squad.length >= GAME_CONFIG.SQUAD_SIZE;
      if (p1Done && p2Done) break;

      const slots = turn % 2 === 0 ? ['player1', 'player2'] : ['player2', 'player1'];
      for (const s of slots) {
        const team = room.players[s];
        const price = Math.min(candidate.basePrice, team.budget);
        const check = this.canTeamAcquirePlayer(team, candidate, price);
        if (check.ok) {
          team.budget = Number((team.budget - price).toFixed(1));
          team.squad.push({ ...candidate, soldPrice: price });
          auc.history.unshift({
            playerId: candidate.id,
            playerName: candidate.name,
            role: candidate.role,
            overall: candidate.overall,
            status: 'SOLD',
            price,
            buyerSlot: s,
            buyerTeam: team.teamName,
            timestamp: Date.now(),
          });
          break;
        }
      }
      turn += 1;
    }
    this.finishAuction(room);
  }

  settleCurrentLot(room) {
    const auc = room.auction;
    if (!auc || !auc.currentLot || auc.status !== 'ACTIVE') return;

    const player = auc.currentLot;
    if (auc.highestBidderSlot) {
      const buyer = room.players[auc.highestBidderSlot];
      const check = this.canTeamAcquirePlayer(buyer, player, auc.currentBid);
      if (check.ok) {
        buyer.budget = Number((buyer.budget - auc.currentBid).toFixed(1));
        buyer.squad.push({ ...player, soldPrice: auc.currentBid });
        auc.history.unshift({
          playerId: player.id,
          playerName: player.name,
          role: player.role,
          overall: player.overall,
          status: 'SOLD',
          price: auc.currentBid,
          buyerSlot: buyer.slot,
          buyerTeam: buyer.teamName,
          timestamp: Date.now(),
        });
        auc.announcerText = `SOLD! ${player.name} goes to ${buyer.teamName} for ₹${auc.currentBid.toFixed(1)} Cr!`;
      } else {
        auc.unsold.push(player);
        auc.history.unshift({
          playerId: player.id,
          playerName: player.name,
          role: player.role,
          overall: player.overall,
          status: 'UNSOLD',
          price: 0,
          buyerSlot: null,
          buyerTeam: null,
          timestamp: Date.now(),
        });
      }
    } else {
      auc.unsold.push(player);
      auc.history.unshift({
        playerId: player.id,
        playerName: player.name,
        role: player.role,
        overall: player.overall,
        status: 'UNSOLD',
        price: 0,
        buyerSlot: null,
        buyerTeam: null,
        timestamp: Date.now(),
      });
      auc.announcerText = `UNSOLD — ${player.name} receives no bids.`;
    }

    this.advanceToNextLot(room);
  }

  finishAuction(room) {
    const auc = room.auction;
    if (!auc) return;
    if (auc.timerHandle) {
      clearInterval(auc.timerHandle);
      auc.timerHandle = null;
    }
    auc.status = 'COMPLETED';
    auc.currentLot = null;
    auc.announcerText = 'Auction Complete! Both franchises have assembled 11-player squads.';

    room.players.player1.lineup = createDefaultTeamState(room.players.player1.squad);
    room.players.player2.lineup = createDefaultTeamState(room.players.player2.squad);
    room.players.player1.teamConfirmed = false;
    room.players.player2.teamConfirmed = false;
    room.phase = 'TEAM_MANAGEMENT';
    room.seq += 1;
    room.updatedAt = Date.now();
    this.emitRoomState(room);
  }
}
