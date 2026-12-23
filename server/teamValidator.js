import { GAME_CONFIG } from '../src/shared/gameConstants.js';
import { buildTeamLineup } from '../src/shared/cricketEngine.js';

export function validateTeamLineup(ownedSquad, submittedLineup) {
  if (!Array.isArray(ownedSquad) || ownedSquad.length !== GAME_CONFIG.SQUAD_SIZE) {
    return { valid: false, error: `Squad must contain exactly ${GAME_CONFIG.SQUAD_SIZE} players.` };
  }

  const overseasCount = ownedSquad.filter((p) => p.isOverseas).length;
  if (overseasCount > GAME_CONFIG.MAX_OVERSEAS_IN_XI) {
    return {
      valid: false,
      error: `Overseas limit exceeded (${overseasCount}/${GAME_CONFIG.MAX_OVERSEAS_IN_XI}).`,
    };
  }

  const ownedMap = new Map(ownedSquad.map((p) => [p.id, p]));
  const { battingOrder, bowlingOrder, captainId, viceCaptainId, wicketkeeperId } =
    submittedLineup || {};

  if (!Array.isArray(battingOrder) || battingOrder.length !== GAME_CONFIG.SQUAD_SIZE) {
    return { valid: false, error: 'Batting order must contain all 11 players.' };
  }
  const uniqueBat = new Set(battingOrder);
  if (uniqueBat.size !== GAME_CONFIG.SQUAD_SIZE || battingOrder.some((id) => !ownedMap.has(id))) {
    return { valid: false, error: 'Batting order contains duplicate or unowned players.' };
  }

  if (!Array.isArray(bowlingOrder) || bowlingOrder.length < GAME_CONFIG.MIN_BOWLERS_IN_ORDER) {
    return {
      valid: false,
      error: `Select at least ${GAME_CONFIG.MIN_BOWLERS_IN_ORDER} bowlers in the bowling order (5 overs, max 2 overs per bowler).`,
    };
  }
  const uniqueBowl = new Set(bowlingOrder);
  if (uniqueBowl.size !== bowlingOrder.length || bowlingOrder.some((id) => !ownedMap.has(id))) {
    return { valid: false, error: 'Bowling order contains duplicate or unowned players.' };
  }

  if (!ownedMap.has(captainId)) {
    return { valid: false, error: 'Captain must belong to your squad.' };
  }
  if (!ownedMap.has(viceCaptainId) || viceCaptainId === captainId) {
    return { valid: false, error: 'Vice-Captain must be a different player in your squad.' };
  }
  if (!ownedMap.has(wicketkeeperId)) {
    return { valid: false, error: 'Wicketkeeper must belong to your squad.' };
  }

  const hasWkRole = ownedSquad.some((p) => p.role === 'WK');
  if (hasWkRole && ownedMap.get(wicketkeeperId)?.role !== 'WK') {
    return {
      valid: false,
      error: 'You have a specialist Wicketkeeper in your squad — assign them as Wicketkeeper.',
    };
  }

  return {
    valid: true,
    lineup: {
      squad: ownedSquad,
      battingOrder,
      bowlingOrder,
      captainId,
      viceCaptainId,
      wicketkeeperId,
    },
  };
}

export function createDefaultTeamState(squad) {
  return buildTeamLineup(squad);
}
