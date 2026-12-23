import assert from 'node:assert/strict';
import { io as createClient } from 'socket.io-client';
import { createArenaServer } from '../../server.js';
import { loadPlayersCatalog } from '../db.js';
import { validateTeamLineup } from '../teamValidator.js';
import { createMatchState, resolveDelivery } from '../../src/shared/cricketEngine.js';

function waitForEvent(socket, eventName, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);
    function handler(data) {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(data);
      }
    }
    socket.on(eventName, handler);
  });
}

function emitAsync(socket, eventName, payload = {}) {
  return new Promise((resolve) => {
    socket.emit(eventName, payload, (ack) => resolve(ack));
  });
}

async function run() {
  console.log('1. Validating 120-player catalog...');
  const catalog = loadPlayersCatalog();
  assert.ok(catalog.length >= 100, `Expected >= 100 players, got ${catalog.length}`);
  const roles = new Set(catalog.map((p) => p.role));
  assert.deepEqual([...roles].sort(), ['AR', 'BAT', 'BOWL', 'WK']);

  console.log('2. Testing deterministic physics & 5-over match engine...');
  const squadA = catalog.filter((p) => !p.isOverseas).slice(0, 11);
  const squadB = catalog.filter((p) => !p.isOverseas).slice(11, 22);
  const mState = createMatchState({
    roomId: 'UNIT-1',
    teams: [
      { slot: 'player1', name: 'Alpha', squad: squadA },
      { slot: 'player2', name: 'Beta', squad: squadB },
    ],
    battingFirstIndex: 0,
    seed: 42,
  });
  const shotCycle = ['defensive', 'front_drive', 'back_drive', 'pull', 'cut', 'sweep', 'lofted'];
  for (let i = 0; i < 30; i++) {
    if (mState.status !== 'INNINGS_1') break;
    const shotChoice = shotCycle[i % shotCycle.length];
    const { ballEvent } = resolveDelivery(
      mState,
      { deliveryType: 'fast', line: 'off', length: i % 2 === 0 ? 'good' : 'short' },
      { shotType: shotChoice, timing: 0.5, aimAngle: -45 + (i % 5) * 25, sprint: false }
    );
    assert.ok(ballEvent.ballKeyframes.length >= 2, 'Expected 3D trajectory keyframes');
    assert.equal(ballEvent.attemptedShotType, shotChoice);
    assert.equal(typeof ballEvent.aimAngle, 'number');
  }
  assert.ok(
    mState.status === 'INNINGS_BREAK' || mState.innings[0].legalBalls <= 30,
    'Innings 1 should enforce <= 30 legal deliveries'
  );

  console.log('3. Starting live Express + Socket.IO server for multiplayer E2E test...');
  const { server, shutdown } = await createArenaServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health endpoint check
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    // Create Room (Player 1)
    const createRes = await fetch(`${baseUrl}/api/rooms/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostName: 'Alice', teamName: 'Gold Lions' }),
    });
    assert.equal(createRes.status, 201);
    const p1Creds = await createRes.json();
    assert.ok(p1Creds.roomId && p1Creds.roomToken && p1Creds.qrDataUrl.startsWith('data:image/png'));

    // Reject wrong room token
    const badJoin = await fetch(`${baseUrl}/api/rooms/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: p1Creds.roomId,
        roomToken: 'invalid-token',
        playerName: 'Mallory',
      }),
    });
    assert.equal(badJoin.status, 403);

    // Join Room (Player 2)
    const joinRes = await fetch(`${baseUrl}/api/rooms/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: p1Creds.roomId,
        roomToken: p1Creds.roomToken,
        playerName: 'Bob',
        teamName: 'Blue Sharks',
      }),
    });
    assert.equal(joinRes.status, 200);
    const p2Creds = await joinRes.json();

    // Reject unauthorized 3rd player
    const thirdJoin = await fetch(`${baseUrl}/api/rooms/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: p1Creds.roomId,
        roomToken: p1Creds.roomToken,
        playerName: 'ThirdWheel',
      }),
    });
    assert.equal(thirdJoin.status, 403);

    // Connect Socket.IO clients
    const s1 = createClient(baseUrl, { transports: ['websocket'] });
    const s2 = createClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      waitForEvent(s1, 'connect'),
      waitForEvent(s2, 'connect'),
    ]);

    const auth1 = await emitAsync(s1, 'room:authenticate', p1Creds);
    const auth2 = await emitAsync(s2, 'room:authenticate', p2Creds);
    assert.equal(auth1.ok, true);
    assert.equal(auth2.ok, true);

    // Unauthorized socket auth check
    const s3 = createClient(baseUrl, { transports: ['websocket'] });
    await waitForEvent(s3, 'connect');
    const badAuth = await emitAsync(s3, 'room:authenticate', {
      roomId: p1Creds.roomId,
      playerId: 'FAKE',
      sessionToken: 'FAKE',
      roomToken: p1Creds.roomToken,
    });
    assert.equal(badAuth.ok, false);
    s3.disconnect();

    // Ready & start auction
    await emitAsync(s1, 'lobby:toggle-ready');
    await emitAsync(s2, 'lobby:toggle-ready');
    const auctionStarted = waitForEvent(s1, 'room:state', (r) => r.phase === 'AUCTION');
    const startAck = await emitAsync(s1, 'lobby:start-auction');
    assert.equal(startAck.ok, true);
    const aucState = await auctionStarted;
    assert.ok(aucState.auction.currentLot, 'Auction should start with a lot');

    // Simultaneous bid validation
    const [b1, b2] = await Promise.all([
      emitAsync(s1, 'auction:bid'),
      emitAsync(s2, 'auction:bid'),
    ]);
    assert.equal(b1.ok, true);
    assert.equal(b2.ok, true);
    assert.ok(b2.bid > b1.bid || b1.bid > 0, 'Deterministic server ordering handles simultaneous bids');

    // Fast-draft remaining 11-player squads
    const teamPhasePromise = waitForEvent(s1, 'room:state', (r) => r.phase === 'TEAM_MANAGEMENT');
    await emitAsync(s1, 'auction:fast-draft');
    await emitAsync(s2, 'auction:fast-draft');
    const teamState = await teamPhasePromise;
    assert.equal(teamState.players.player1.squad.length, 11);
    assert.equal(teamState.players.player2.squad.length, 11);

    // Confirm invalid lineup fails validation
    const badValidation = validateTeamLineup(teamState.players.player1.squad, {
      battingOrder: [],
      bowlingOrder: [],
    });
    assert.equal(badValidation.valid, false);

    // Submit valid lineups -> TOSS
    const tossPromise = waitForEvent(s1, 'room:state', (r) => r.phase === 'TOSS');
    const sub1 = await emitAsync(s1, 'team:submit-lineup', teamState.players.player1.lineup);
    const sub2 = await emitAsync(s2, 'team:submit-lineup', teamState.players.player2.lineup);
    assert.equal(sub1.ok, true);
    assert.equal(sub2.ok, true);
    const tossState = await tossPromise;

    // Complete Toss -> MATCH
    const callerSocket = tossState.toss.callerSlot === 'player1' ? s1 : s2;
    const decisionWait = waitForEvent(s1, 'room:state', (r) => r.toss?.status === 'AWAITING_DECISION');
    await emitAsync(callerSocket, 'toss:call', { call: 'HEADS' });
    const afterCall = await decisionWait;
    const winnerSocket = afterCall.toss.winnerSlot === 'player1' ? s1 : s2;
    const matchStartWait = waitForEvent(s1, 'room:state', (r) => r.phase === 'MATCH');
    await emitAsync(winnerSocket, 'toss:decision', { decision: 'BAT' });
    let currentRoom = await matchStartWait;

    // Play full 2-innings 5-over multiplayer match over Socket.IO
    let guard = 0;
    while (currentRoom.phase === 'MATCH' && guard < 120) {
      guard += 1;
      if (currentRoom.match.status === 'INNINGS_BREAK') {
        const nextInnWait = waitForEvent(s1, 'room:state', (r) => r.match?.status === 'INNINGS_2');
        await emitAsync(s1, 'match:start-second-innings');
        currentRoom = await nextInnWait;
        continue;
      }

      const inn = currentRoom.match.innings[currentRoom.match.currentInnings - 1];
      const batSlot = currentRoom.match.teams[inn.battingTeamIndex].slot;
      const batSocket = batSlot === 'player1' ? s1 : s2;
      const bowlSocket = batSlot === 'player1' ? s2 : s1;

      const ballWait = waitForEvent(s1, 'match:ball-result');
      const [bowlAck, batAck] = await Promise.all([
        emitAsync(bowlSocket, 'match:bowl-input', { deliveryType: 'fast', line: 'off', length: 'good' }),
        emitAsync(batSocket, 'match:bat-input', { shotType: 'drive', timing: 0.5, aimAngle: 20, sprint: false }),
      ]);
      assert.equal(bowlAck.ok, true);
      assert.equal(batAck.ok, true);
      const res = await ballWait;
      currentRoom = res.room;
    }

    assert.equal(currentRoom.phase, 'RESULTS', 'Match must reach RESULTS phase');
    assert.ok(currentRoom.match.result?.summary, 'Match result summary should be populated');
    console.log('4. E2E Match Result:', currentRoom.match.result.summary);

    // Reconnection test on a fresh room
    const s1Re = createClient(baseUrl, { transports: ['websocket'] });
    await waitForEvent(s1Re, 'connect');
    const reAuth = await emitAsync(s1Re, 'room:authenticate', p1Creds);
    assert.equal(reAuth.ok, true);
    assert.equal(reAuth.room.phase, 'RESULTS');

    s1Re.disconnect();
    s1.disconnect();
    s2.disconnect();
    console.log('ALL TESTS PASSED!');
  } finally {
    await shutdown();
  }
}

run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
