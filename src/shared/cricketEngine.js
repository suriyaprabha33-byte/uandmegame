import {
  GAME_CONFIG,
  SHOT_TYPES,
  DELIVERY_TYPES,
  BOWL_LINES,
  BOWL_LENGTHS,
} from './gameConstants.js';

const GRAVITY = 9.81;
const STUMPS_Z = GAME_CONFIG.PITCH_LENGTH_M / 2; // 10.06
const CREASE_Z = STUMPS_Z - 1.22; // 8.84
const BOUNDARY_R = GAME_CONFIG.BOUNDARY_RADIUS_M; // 64m

export const DEFAULT_FIELD_PLACEMENTS = [
  { id: 'slip', label: 'First Slip', x: 2.8, z: 12.6 },
  { id: 'point', label: 'Point', x: 24, z: 8.5 },
  { id: 'cover', label: 'Extra Cover', x: 27, z: -13 },
  { id: 'mid-off', label: 'Mid Off', x: 13, z: -26 },
  { id: 'mid-on', label: 'Mid On', x: -13, z: -26 },
  { id: 'mid-wicket', label: 'Mid Wicket', x: -28, z: -11 },
  { id: 'square-leg', label: 'Square Leg', x: -26, z: 9 },
  { id: 'fine-leg', label: 'Fine Leg', x: -24, z: 38 },
  { id: 'long-on', label: 'Long On', x: -22, z: -50 },
];

export function createDeterministicRng(seed) {
  let state = (seed >>> 0) || 123456789;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTeamLineup(squad, customOrder = null) {
  if (!squad || squad.length === 0) return null;
  const byId = new Map(squad.map((p) => [p.id, p]));

  let battingOrder = customOrder?.battingOrder?.filter((id) => byId.has(id)) || [];
  if (battingOrder.length !== squad.length) {
    const roleRank = { BAT: 0, WK: 1, AR: 2, BOWL: 3 };
    battingOrder = [...squad]
      .sort((a, b) => roleRank[a.role] - roleRank[b.role] || b.batting - a.batting)
      .map((p) => p.id);
  }

  let bowlingOrder = customOrder?.bowlingOrder?.filter((id) => byId.has(id)) || [];
  if (bowlingOrder.length < GAME_CONFIG.MIN_BOWLERS_IN_ORDER) {
    const sortedBowlers = [...squad]
      .sort((a, b) => b.bowling - a.bowling || b.stamina - a.stamina)
      .slice(0, 5)
      .map((p) => p.id);
    bowlingOrder = sortedBowlers;
  }

  const wkCandidate =
    (customOrder?.wicketkeeperId && byId.has(customOrder.wicketkeeperId) && customOrder.wicketkeeperId) ||
    squad.find((p) => p.role === 'WK')?.id ||
    battingOrder[0];

  const captainCandidate =
    (customOrder?.captainId && byId.has(customOrder.captainId) && customOrder.captainId) ||
    [...squad].sort((a, b) => b.overall - a.overall)[0].id;

  const viceCaptainCandidate =
    (customOrder?.viceCaptainId &&
      byId.has(customOrder.viceCaptainId) &&
      customOrder.viceCaptainId !== captainCandidate &&
      customOrder.viceCaptainId) ||
    squad.find((p) => p.id !== captainCandidate)?.id ||
    captainCandidate;

  return {
    squad,
    battingOrder,
    bowlingOrder,
    captainId: captainCandidate,
    viceCaptainId: viceCaptainCandidate,
    wicketkeeperId: wkCandidate,
  };
}

function createInningsState(battingTeamIndex, bowlingTeamIndex, teams) {
  const batTeam = teams[battingTeamIndex];
  const bowlTeam = teams[bowlingTeamIndex];
  const batMap = {};
  for (const id of batTeam.lineup.battingOrder) {
    const p = batTeam.lineup.squad.find((pl) => pl.id === id);
    batMap[id] = {
      playerId: id,
      name: p.name,
      role: p.role,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      dismissal: 'not out',
    };
  }
  const bowlMap = {};
  for (const p of bowlTeam.lineup.squad) {
    bowlMap[p.id] = {
      playerId: p.id,
      name: p.name,
      bowlingStyle: p.bowlingStyle,
      legalBalls: 0,
      runs: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
    };
  }

  const bowlerId = bowlTeam.lineup.bowlingOrder[0];
  return {
    battingTeamIndex,
    bowlingTeamIndex,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0 },
    strikerId: batTeam.lineup.battingOrder[0],
    nonStrikerId: batTeam.lineup.battingOrder[1],
    nextBatterIdx: 2,
    currentBowlerId: bowlerId,
    lastBowlerId: null,
    battingStats: batMap,
    bowlingStats: bowlMap,
    fallOfWickets: [],
    overBalls: [],
    ballHistory: [],
  };
}

export function createMatchState({ roomId, teams, battingFirstIndex = 0, seed = Date.now() }) {
  const normalizedTeams = teams.map((t, idx) => ({
    slot: t.slot || (idx === 0 ? 'player1' : 'player2'),
    name: t.name || (idx === 0 ? 'Royal Strikers' : 'Titan Chargers'),
    lineup: t.lineup || buildTeamLineup(t.squad),
  }));

  const bowlingFirstIndex = battingFirstIndex === 0 ? 1 : 0;
  return {
    roomId,
    seed,
    status: 'INNINGS_1', // INNINGS_1 | INNINGS_BREAK | INNINGS_2 | COMPLETED
    currentInnings: 1,
    target: null,
    teams: normalizedTeams,
    innings: [
      createInningsState(battingFirstIndex, bowlingFirstIndex, normalizedTeams),
      null,
    ],
    lastBallEvent: null,
    result: null,
    deliverySeq: 0,
  };
}

export function formatOvers(legalBalls) {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function getAvailableBowlers(matchState) {
  const inn = matchState.innings[matchState.currentInnings - 1];
  if (!inn) return [];
  const bowlTeam = matchState.teams[inn.bowlingTeamIndex];
  const order = bowlTeam.lineup.bowlingOrder;
  const maxBallsPerBowler = GAME_CONFIG.MAX_OVERS_PER_BOWLER * GAME_CONFIG.BALLS_PER_OVER;

  return order
    .map((id) => {
      const player = bowlTeam.lineup.squad.find((p) => p.id === id);
      const stats = inn.bowlingStats[id];
      const eligible =
        id !== inn.lastBowlerId && (stats?.legalBalls || 0) < maxBallsPerBowler;
      return { player, stats, eligible };
    })
    .filter((entry) => entry.player);
}

export function selectNextBowler(matchState, bowlerId = null) {
  const inn = matchState.innings[matchState.currentInnings - 1];
  if (!inn) return null;
  const candidates = getAvailableBowlers(matchState);
  if (bowlerId) {
    const picked = candidates.find((c) => c.player.id === bowlerId && c.eligible);
    if (picked) {
      inn.currentBowlerId = picked.player.id;
      return picked.player.id;
    }
  }
  const fallback =
    candidates.find((c) => c.eligible) ||
    candidates.find((c) => c.player.id !== inn.lastBowlerId) ||
    candidates[0];
  if (fallback) {
    inn.currentBowlerId = fallback.player.id;
    return fallback.player.id;
  }
  return inn.currentBowlerId;
}

export function startSecondInnings(matchState) {
  if (matchState.status !== 'INNINGS_BREAK') return matchState;
  const first = matchState.innings[0];
  const secondBat = first.bowlingTeamIndex;
  const secondBowl = first.battingTeamIndex;
  matchState.target = first.runs + 1;
  matchState.currentInnings = 2;
  matchState.status = 'INNINGS_2';
  matchState.innings[1] = createInningsState(secondBat, secondBowl, matchState.teams);
  return matchState;
}

function getFieldersForDelivery(bowlingTeam) {
  const used = new Set();
  return DEFAULT_FIELD_PLACEMENTS.map((slot, idx) => {
    const player =
      bowlingTeam.lineup.squad[idx % bowlingTeam.lineup.squad.length];
    used.add(player.id);
    return {
      slotId: slot.id,
      label: slot.label,
      playerId: player.id,
      name: player.name,
      fielding: player.fielding,
      stamina: player.stamina,
      x: slot.x,
      z: slot.z,
    };
  });
}

/**
 * Authoritative 3D physics + AI fielding simulation for one delivery.
 * Mutates a cloned or live matchState and returns { matchState, ballEvent }.
 */
export function resolveDelivery(matchState, bowlInput = {}, batInput = {}) {
  const innIndex = matchState.currentInnings - 1;
  const inn = matchState.innings[innIndex];
  if (!inn || matchState.status === 'COMPLETED' || matchState.status === 'INNINGS_BREAK') {
    return { matchState, ballEvent: null };
  }

  matchState.deliverySeq += 1;
  const rng = createDeterministicRng(
    (matchState.seed || 1) + matchState.deliverySeq * 7919 + inn.runs * 31
  );

  const batTeam = matchState.teams[inn.battingTeamIndex];
  const bowlTeam = matchState.teams[inn.bowlingTeamIndex];
  const striker = batTeam.lineup.squad.find((p) => p.id === inn.strikerId);
  const bowler = bowlTeam.lineup.squad.find((p) => p.id === inn.currentBowlerId) || bowlTeam.lineup.squad[0];
  const keeper =
    bowlTeam.lineup.squad.find((p) => p.id === bowlTeam.lineup.wicketkeeperId) ||
    bowlTeam.lineup.squad[0];

  const delivery =
    DELIVERY_TYPES.find((d) => d.id === bowlInput.deliveryType) || DELIVERY_TYPES[0];
  const line = BOWL_LINES.find((l) => l.id === bowlInput.line) || BOWL_LINES[1];
  const length = BOWL_LENGTHS.find((l) => l.id === bowlInput.length) || BOWL_LENGTHS[2];

  const normalizedShotId =
    batInput.shotType === 'drive'
      ? length.id === 'short'
        ? 'back_drive'
        : 'front_drive'
      : batInput.shotType;
  const shot = SHOT_TYPES.find((s) => s.id === normalizedShotId) || SHOT_TYPES[1];
  const timing = Math.max(0, Math.min(1, Number(batInput.timing ?? 0.5))); // 0.5 is ideal
  const aimAngleDeg = Math.max(-165, Math.min(165, Number(batInput.aimAngle ?? 20)));
  const sprint = Boolean(batInput.sprint);
  const isLeftHanded = striker?.battingHand === 'Left';

  // Skill modifiers
  const batSkill = (striker?.batting || 75) / 100;
  const bowlSkill = (bowler?.bowling || 75) / 100;
  const staminaFactor = Math.max(0.75, (bowler?.stamina || 80) / 100);

  // Release & bounce physics
  const speedMs = (delivery.speedKmh / 3.6) * (0.92 + bowlSkill * 0.14) * staminaFactor;
  const releasePos = { x: isLeftHanded ? -0.35 : 0.35, y: 2.08, z: -STUMPS_Z - 0.3 };

  // Mirror line for left-hander so "off" is always off-side
  const handedSign = isLeftHanded ? -1 : 1;
  const targetLineX = line.x * handedSign + (rng() - 0.5) * 0.12 * (1.2 - bowlSkill);
  const bounceZ = -STUMPS_Z + length.zRatio * (STUMPS_Z + CREASE_Z);
  const flightTimeToBounce = Math.max(0.18, (bounceZ - releasePos.z) / speedMs);

  const swingLateral =
    delivery.turn * (delivery.id === 'swing' ? 0.45 : 0.25) * (rng() > 0.5 ? 1 : -1);

  const bouncePos = {
    x: targetLineX,
    y: 0.036,
    z: bounceZ,
  };

  // Post-bounce velocity toward batter crease
  const postBounceZSpeed = speedMs * 0.88;
  const distBounceToCrease = Math.max(0.4, CREASE_Z - bounceZ);
  const timeBounceToCrease = distBounceToCrease / postBounceZSpeed;
  const spinBreakX =
    (delivery.id === 'spin' ? 0.38 : delivery.turn * 0.35) *
    (rng() > 0.45 ? 1 : -1) *
    bowlSkill;

  // Vertical bounce height at batter's crease
  const vyBeforeBounce =
    (bouncePos.y - releasePos.y + 0.5 * GRAVITY * flightTimeToBounce * flightTimeToBounce) /
    flightTimeToBounce;
  const vyImpact = vyBeforeBounce - GRAVITY * flightTimeToBounce;
  const vyAfterBounce = Math.abs(vyImpact) * delivery.bounce;

  const arriveX = bouncePos.x + spinBreakX + swingLateral * 0.4;
  const arriveY = Math.max(
    0.12,
    bouncePos.y + vyAfterBounce * timeBounceToCrease - 0.5 * GRAVITY * timeBounceToCrease * timeBounceToCrease
  );

  // Check Wide / No-Ball
  const isNoBall = delivery.id === 'bouncer' && arriveY > 1.38 && rng() < 0.22;
  const isWide = !isNoBall && Math.abs(arriveX) > 0.62;

  // Build initial pitch trajectory keyframes
  const ballKeyframes = [];
  const totalPitchTime = flightTimeToBounce + timeBounceToCrease;
  for (let i = 0; i <= 10; i++) {
    const t = (totalPitchTime * i) / 10;
    if (t <= flightTimeToBounce) {
      const f = t / flightTimeToBounce;
      const x = releasePos.x + (bouncePos.x - releasePos.x) * f + swingLateral * f * f * 0.5;
      const z = releasePos.z + (bouncePos.z - releasePos.z) * f;
      const y = releasePos.y + vyBeforeBounce * t - 0.5 * GRAVITY * t * t;
      ballKeyframes.push({ t: Number(t.toFixed(3)), x: Number(x.toFixed(3)), y: Number(Math.max(0.036, y).toFixed(3)), z: Number(z.toFixed(3)) });
    } else {
      const dt = t - flightTimeToBounce;
      const f = dt / timeBounceToCrease;
      const x = bouncePos.x + (arriveX - bouncePos.x) * f;
      const z = bouncePos.z + (CREASE_Z - bouncePos.z) * f;
      const y = bouncePos.y + vyAfterBounce * dt - 0.5 * GRAVITY * dt * dt;
      ballKeyframes.push({ t: Number(t.toFixed(3)), x: Number(x.toFixed(3)), y: Number(Math.max(0.036, y).toFixed(3)), z: Number(z.toFixed(3)) });
    }
  }

  // Bat collision calculation
  const timingError = Math.abs(timing - 0.5) * 2; // 0 = perfect, 1 = worst
  const skillAdjustedWindow = shot.timingWindow * (0.85 + batSkill * 0.35) * (1.08 - bowlSkill * 0.18);
  const canReach = !isWide && Math.abs(arriveX) <= 0.72 && arriveY <= 1.45;
  const hitSuccess = canReach && timingError <= skillAdjustedWindow + 0.18;

  let runs = 0;
  let extraRuns = 0;
  let extraType = null;
  let wicket = null; // { kind, text, fielderName }
  let isBoundary = false;
  let boundaryType = null; // 4 | 6
  let commentary = '';
  let shotPlayed = hitSuccess;
  let fielderAnimation = null;

  const fielders = getFieldersForDelivery(bowlTeam);

  if (isWide) {
    extraType = 'WD';
    extraRuns = 1;
    commentary = `${bowler.name} drifts down outside the tramline — signaled WIDE!`;
  } else if (!hitSuccess) {
    // Check if ball hits stumps at STUMPS_Z
    const dtToStumps = (STUMPS_Z - CREASE_Z) / postBounceZSpeed;
    const stumpX = arriveX + spinBreakX * 0.15;
    const stumpY = arriveY - 0.1 * dtToStumps;
    const hitsStumps = Math.abs(stumpX) <= 0.135 && stumpY >= 0.02 && stumpY <= 0.74;

    ballKeyframes.push({
      t: Number((totalPitchTime + dtToStumps).toFixed(3)),
      x: Number(stumpX.toFixed(3)),
      y: Number(Math.max(0.04, stumpY).toFixed(3)),
      z: hitsStumps ? STUMPS_Z : STUMPS_Z + 2.8,
    });

    if (hitsStumps && !isNoBall) {
      wicket = {
        kind: 'BOWLED',
        text: `b ${bowler.name}`,
        fielderName: bowler.name,
      };
      commentary = `TIMBER! ${bowler.name} castles ${striker.name} with a ${delivery.label.toLowerCase()}!`;
    } else if (isNoBall) {
      extraType = 'NB';
      extraRuns = 1;
      commentary = `No-ball called for height! Free hit energy in the stadium.`;
    } else {
      commentary = `${striker.name} plays and misses — ${keeper.name} collects cleanly behind the stumps.`;
    }
  } else {
    // Bat collided with ball! Simulate 3D post-hit trajectory
    const timingQuality = Math.max(0.2, 1 - timingError / (skillAdjustedWindow + 0.25));
    const batSpeed =
      (16 + shot.power * 21) *
      (0.84 + batSkill * 0.28) *
      (0.68 + timingQuality * 0.42) *
      (1.06 - bowlSkill * 0.1);

    // Direction: aimAngleDeg relative to straight down the ground (-Z).
    // +aimAngleDeg goes to +X (off side for right-hander), mirrored for left-hander
    const rad = ((aimAngleDeg * handedSign) * Math.PI) / 180;
    const elevRad = Math.min(
      0.92,
      Math.max(0.05, shot.loft * (0.7 + (1 - timingQuality) * 0.45) + (rng() - 0.5) * 0.08)
    );

    let vx = Math.sin(rad) * Math.cos(elevRad) * batSpeed;
    let vz = -Math.cos(rad) * Math.cos(elevRad) * batSpeed;
    let vy = Math.sin(elevRad) * batSpeed;

    let bx = arriveX;
    let by = Math.max(0.18, arriveY);
    let bz = CREASE_Z;
    let bounces = 0;
    let crossedBoundary = false;
    let caughtOut = false;
    let caughtFielder = null;
    let stoppedFielder = null;
    let stopTime = 0;

    const dt = 0.04;
    for (let step = 1; step <= 135; step++) {
      const simT = step * dt;
      vy -= GRAVITY * dt;
      bx += vx * dt;
      by += vy * dt;
      bz += vz * dt;

      if (by <= 0.036) {
        by = 0.036;
        if (Math.abs(vy) > 1.2) {
          vy = Math.abs(vy) * 0.46;
        } else {
          vy = 0;
        }
        vx *= 0.78;
        vz *= 0.78;
        bounces += 1;
      } else if (by <= 0.06) {
        // Grass rolling friction
        vx *= 0.965;
        vz *= 0.965;
      }

      if (step % 3 === 0) {
        ballKeyframes.push({
          t: Number((totalPitchTime + simT).toFixed(3)),
          x: Number(bx.toFixed(3)),
          y: Number(by.toFixed(3)),
          z: Number(bz.toFixed(3)),
        });
      }

      const distFromCenter = Math.hypot(bx, bz);

      // Check AI fielders for catch or ground stop
      if (!caughtOut && !stoppedFielder) {
        for (const f of fielders) {
          const fielderSpeed = 6.2 + (f.fielding / 100) * 2.6;
          const distToBall = Math.hypot(bx - f.x, bz - f.z);
          const maxReach = fielderSpeed * simT + 1.35;

          if (distToBall <= maxReach && distToBall <= 14 && simT >= 0.35) {
            // Catch opportunity if ball has not bounced yet and is within catching height
            if (bounces === 0 && by >= 0.15 && by <= 2.35 && distToBall <= fielderSpeed * simT + 1.1) {
              const catchProb = Math.min(0.95, 0.58 + (f.fielding / 100) * 0.34 - (batSpeed > 32 ? 0.12 : 0));
              if (rng() < catchProb) {
                caughtOut = true;
                caughtFielder = f;
                fielderAnimation = {
                  fielderId: f.playerId,
                  slotId: f.slotId,
                  from: { x: f.x, z: f.z },
                  to: { x: Number(bx.toFixed(2)), z: Number(bz.toFixed(2)) },
                  tIntercept: Number((totalPitchTime + simT).toFixed(2)),
                  action: 'CATCH',
                };
                break;
              }
            }

            // Ground intercept (ball bounced or rolling)
            if (bounces >= 1 && distToBall <= fielderSpeed * simT + 0.9 && simT >= 0.65) {
              stoppedFielder = f;
              stopTime = simT;
              fielderAnimation = {
                fielderId: f.playerId,
                slotId: f.slotId,
                from: { x: f.x, z: f.z },
                to: { x: Number(bx.toFixed(2)), z: Number(bz.toFixed(2)) },
                tIntercept: Number((totalPitchTime + simT).toFixed(2)),
                action: distFromCenter > 58 ? 'BOUNDARY_SAVE' : 'GROUND_STOP',
              };
              break;
            }
          }
        }
      }

      if (caughtOut || stoppedFielder) {
        ballKeyframes.push({
          t: Number((totalPitchTime + simT).toFixed(3)),
          x: Number(bx.toFixed(3)),
          y: Number(Math.max(0.04, by).toFixed(3)),
          z: Number(bz.toFixed(3)),
        });
        break;
      }

      if (distFromCenter >= BOUNDARY_R) {
        crossedBoundary = true;
        isBoundary = true;
        boundaryType = bounces === 0 ? 6 : 4;
        ballKeyframes.push({
          t: Number((totalPitchTime + simT).toFixed(3)),
          x: Number(bx.toFixed(3)),
          y: Number(by.toFixed(3)),
          z: Number(bz.toFixed(3)),
        });
        break;
      }

      if (bounces >= 1 && Math.hypot(vx, vz) < 0.7) {
        break;
      }
    }

    if (caughtOut && !isNoBall) {
      wicket = {
        kind: 'CAUGHT',
        text: `c ${caughtFielder.name} b ${bowler.name}`,
        fielderName: caughtFielder.name,
      };
      commentary = `IN THE AIR AND TAKEN! ${caughtFielder.name} grabs a sharp catch at ${caughtFielder.label} to dismiss ${striker.name}!`;
    } else if (crossedBoundary) {
      runs = boundaryType;
      if (isNoBall) {
        extraType = 'NB';
        extraRuns = 1;
      }
      commentary =
        boundaryType === 6
          ? `MAXIMUM! ${striker.name} launches a towering ${shot.label} over the rope for SIX!`
          : `CRACKING FOUR! ${striker.name} threads the gap with a crisp ${shot.label} to the boundary!`;
    } else {
      // Calculate runs between wickets + run-out threat
      const ballTravelDist = Math.hypot(bx, bz - CREASE_Z);
      const baseRuns = ballTravelDist > 42 ? 3 : ballTravelDist > 22 ? 2 : ballTravelDist > 8 ? 1 : 0;
      const desiredRuns = sprint ? Math.min(3, baseRuns + 1) : baseRuns;

      // Throw-back time from pickup point to stumps
      const pickupDistToStumps = Math.hypot(bx, bz - STUMPS_Z);
      const throwTime = stopTime + 0.45 + pickupDistToStumps / 28;
      const runnerTimePerRun = 2.65 - ((striker?.stamina || 80) / 100) * 0.35;
      const requiredRunTime = desiredRuns * runnerTimePerRun;

      if (desiredRuns > 0 && stoppedFielder && requiredRunTime > throwTime + 0.35 && !isNoBall) {
        // Run out! Credit completed runs before dismissal
        runs = Math.max(0, desiredRuns - 1);
        wicket = {
          kind: 'RUN_OUT',
          text: `run out (${stoppedFielder.name})`,
          fielderName: stoppedFielder.name,
        };
        commentary = `DIRECT THROW! ${stoppedFielder.name} fires it in from ${stoppedFielder.label} — ${striker.name} is RUN OUT pushing for an extra run!`;
      } else {
        runs = desiredRuns;
        if (isNoBall) {
          extraType = 'NB';
          extraRuns = 1;
        }
        commentary =
          runs === 0
            ? `Solid ${shot.label.toLowerCase()} by ${striker.name}, straight to ${stoppedFielder ? stoppedFielder.label : 'the infield'}.`
            : `${striker.name} times the ${shot.label.toLowerCase()} into the gap and sprints ${runs} run${runs > 1 ? 's' : ''}.`;
      }
    }
  }

  // Update authoritative innings scorecard
  const isLegal = extraType !== 'WD' && extraType !== 'NB';
  const totalBallRuns = runs + extraRuns;
  inn.runs += totalBallRuns;

  if (extraType === 'WD') inn.extras.wides += extraRuns;
  if (extraType === 'NB') inn.extras.noBalls += extraRuns;

  const strikerStats = inn.battingStats[striker.id];
  const bowlerStats = inn.bowlingStats[bowler.id];

  if (extraType !== 'WD') {
    strikerStats.balls += 1;
  }
  strikerStats.runs += runs;
  if (runs === 4) strikerStats.fours += 1;
  if (runs === 6) strikerStats.sixes += 1;

  bowlerStats.runs += totalBallRuns;
  if (extraType === 'WD') bowlerStats.wides += 1;
  if (extraType === 'NB') bowlerStats.noBalls += 1;

  if (isLegal) {
    inn.legalBalls += 1;
    bowlerStats.legalBalls += 1;
  }

  const label = wicket
    ? 'W'
    : extraType
      ? `${runs > 0 ? runs : ''}${extraType}`
      : String(runs);
  inn.overBalls.push(label);

  if (wicket) {
    inn.wickets += 1;
    if (wicket.kind !== 'RUN_OUT') {
      bowlerStats.wickets += 1;
    }
    strikerStats.out = true;
    strikerStats.dismissal = wicket.text;
    inn.fallOfWickets.push({
      wicketNumber: inn.wickets,
      score: inn.runs,
      overs: formatOvers(inn.legalBalls),
      batterName: striker.name,
      dismissal: wicket.text,
    });

    if (inn.wickets < GAME_CONFIG.MAX_WICKETS && inn.nextBatterIdx < batTeam.lineup.battingOrder.length) {
      inn.strikerId = batTeam.lineup.battingOrder[inn.nextBatterIdx];
      inn.nextBatterIdx += 1;
    }
  } else if (runs % 2 === 1) {
    // Rotate strike on odd runs
    const prev = inn.strikerId;
    inn.strikerId = inn.nonStrikerId;
    inn.nonStrikerId = prev;
  }

  // End of over check
  let overCompleted = false;
  if (isLegal && inn.legalBalls % 6 === 0) {
    overCompleted = true;
    inn.lastBowlerId = inn.currentBowlerId;
    inn.overBalls = [];
    // Rotate strike at end of over
    const prev = inn.strikerId;
    inn.strikerId = inn.nonStrikerId;
    inn.nonStrikerId = prev;
    if (inn.legalBalls < GAME_CONFIG.TOTAL_LEGAL_BALLS) {
      selectNextBowler(matchState);
    }
  }

  // Check innings / match completion
  const chasedTarget =
    matchState.currentInnings === 2 &&
    matchState.target !== null &&
    inn.runs >= matchState.target;
  const inningsEnded =
    chasedTarget ||
    inn.legalBalls >= GAME_CONFIG.TOTAL_LEGAL_BALLS ||
    inn.wickets >= GAME_CONFIG.MAX_WICKETS;

  if (inningsEnded) {
    if (matchState.currentInnings === 1) {
      matchState.status = 'INNINGS_BREAK';
    } else {
      matchState.status = 'COMPLETED';
      const inn1 = matchState.innings[0];
      const inn2 = matchState.innings[1];
      const team1 = matchState.teams[inn1.battingTeamIndex];
      const team2 = matchState.teams[inn2.battingTeamIndex];
      if (inn2.runs >= matchState.target) {
        const wktsLeft = GAME_CONFIG.MAX_WICKETS - inn2.wickets;
        matchState.result = {
          winnerSlot: team2.slot,
          winnerName: team2.name,
          margin: `${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`,
          summary: `${team2.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}!`,
        };
      } else if (inn1.runs > inn2.runs) {
        const diff = inn1.runs - inn2.runs;
        matchState.result = {
          winnerSlot: team1.slot,
          winnerName: team1.name,
          margin: `${diff} run${diff === 1 ? '' : 's'}`,
          summary: `${team1.name} won by ${diff} run${diff === 1 ? '' : 's'}!`,
        };
      } else {
        matchState.result = {
          winnerSlot: 'TIE',
          winnerName: 'Match Tied',
          margin: 'Level scores',
          summary: 'Match Tied after 5 thrilling overs each!',
        };
      }
    }
  }

  const ballEvent = {
    seq: matchState.deliverySeq,
    innings: matchState.currentInnings,
    overLabel: formatOvers(inn.legalBalls),
    bowlerName: bowler.name,
    strikerName: striker.name,
    deliveryType: delivery.id,
    deliveryLength: length.id,
    shotType: shotPlayed ? shot.id : null,
    attemptedShotType: shot.id,
    aimAngle: aimAngleDeg,
    isLeftHanded,
    runs,
    extraRuns,
    extraType,
    isBoundary,
    boundaryType,
    wicket,
    commentary,
    overCompleted,
    inningsEnded,
    ballKeyframes,
    fielderAnimation,
    timestamp: Date.now(),
  };

  inn.ballHistory.unshift({
    seq: ballEvent.seq,
    overLabel: ballEvent.overLabel,
    label,
    commentary,
  });
  inn.ballHistory = inn.ballHistory.slice(0, 36);
  matchState.lastBallEvent = ballEvent;

  return { matchState, ballEvent };
}
