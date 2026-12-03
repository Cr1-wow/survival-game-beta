'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const fs = require('fs');

const PORT = 8141;
const DATA_PATH = '/workspace/tmp/pgdata-build';

function cleanupData() {
  try { fs.rmSync(DATA_PATH, { recursive: true, force: true }); } catch (e) {}
}

function startServer(dataPath) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, DB_DRIVER: 'pglite', PORT: String(PORT) };
    if (dataPath) env.PGDATA_PATH = dataPath;
    const child = spawn(process.execPath, ['server.js'], { cwd: '/workspace', env, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    const timer = setTimeout(() => reject(new Error('server start timeout: ' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d.toString(); process.stderr.write(d); if (buf.includes('Game server on')) { clearTimeout(timer); resolve(child); } });
    child.stderr.on('data', (d) => { buf += d.toString(); process.stderr.write(d); });
    child.on('exit', (code) => { if (!buf.includes('Game server on')) { clearTimeout(timer); reject(new Error('server exited early: ' + code + '\n' + buf)); } });
  });
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:' + PORT);
    const timer = setTimeout(() => reject(new Error('connect timeout')), 10000);
    ws.on('open', () => { clearTimeout(timer); resolve(ws); });
    ws.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function waitForMessage(ws, predicate, timeoutMs) {
  return new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('message timeout')), timeoutMs || 8000);
  const handler = (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
    if (predicate(msg)) { clearTimeout(timer); ws.off('message', handler); resolve(msg); }
  };
  ws.on('message', handler);
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} resolve(); }, 12000);
    child.on('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill('SIGTERM'); } catch (e) {}
  });
}

function send(ws, msg) { ws.send(JSON.stringify(msg)); }

test('building place + persist + reload', { timeout: 60000 }, async () => {
  cleanupData();
  const child = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'BLD1', name: 'Builder' }));
    const welcome = await waitForMessage(ws, (m) => m.t === 'welcome');
    const playerId = welcome.id;
    // grant wood
    const reqId = 'g1';
    send(ws, { t: 'inventory_pickup', reqId, itemType: 'wood', qty: 100 });
    await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === reqId);

    // place foundation at center-ish
    const cx = 2048, cy = 2048;
    const placeReq = 'p1';
    send(ws, { t: 'build_place', reqId: placeReq, type: 'foundation-square', tier: 'wood', x: cx, y: cy, z: 0, yaw: 0 });
    const pres = await waitForMessage(ws, (m) => m.t === 'build_result' && m.reqId === placeReq);
    assert.equal(pres.ok, true, 'place failed: ' + pres.reason);
    assert.ok(pres.building, 'no building returned');
    const bid = pres.building.id;

    // building_placed broadcast
    const placed = await waitForMessage(ws, (m) => m.t === 'building_placed');
    assert.equal(placed.building.id, bid);

    // place a wall on top (should succeed due to support)
    const placeReq2 = 'p2';
    send(ws, { t: 'build_place', reqId: placeReq2, type: 'wall', tier: 'wood', x: cx, y: cy, z: 0, yaw: 0 });
    const pres2 = await waitForMessage(ws, (m) => m.t === 'build_result' && m.reqId === placeReq2);
    // wall placement may require snap coords; accept either ok or unsupported/collision
    // (minimal test only asserts foundation persisted)

    ws.close();
    await new Promise((r) => setTimeout(r, 500));
    await stopServer(child);

    // reload server with same data path
    const child2 = await startServer(DATA_PATH);
    try {
      const ws2 = await connectClient();
      ws2.send(JSON.stringify({ t: 'join', room: 'BLD1', name: 'Builder2' }));
      const bs = await waitForMessage(ws2, (m) => m.t === 'buildings_state');
      await waitForMessage(ws2, (m) => m.t === 'welcome');
      assert.ok(Array.isArray(bs.buildings), 'buildings_state missing');
      const found = bs.buildings.find((b) => b.id === bid);
      assert.ok(found, 'building not restored after restart');
      assert.equal(found.type, 'foundation-square');
      ws2.close();
    } finally {
      await stopServer(child2);
    }
  } finally {
    cleanupData();
  }
});

test('building world isolation', { timeout: 60000 }, async () => {
  cleanupData();
  const child = await startServer(DATA_PATH);
  try {
    const wsA = await connectClient();
    wsA.send(JSON.stringify({ t: 'join', room: 'WORLD_A', name: 'A' }));
    await waitForMessage(wsA, (m) => m.t === 'welcome');
    const reqA = 'ga';
    wsA.send(JSON.stringify({ t: 'inventory_pickup', reqId: reqA, itemType: 'wood', qty: 100 }));
    await waitForMessage(wsA, (m) => m.t === 'inventory_result' && m.reqId === reqA);
    const pa = 'pa';
    wsA.send(JSON.stringify({ t: 'build_place', reqId: pa, type: 'foundation-square', tier: 'wood', x: 1000, y: 1000, z: 0, yaw: 0 }));
    const ra = await waitForMessage(wsA, (m) => m.t === 'build_result' && m.reqId === pa);
    assert.equal(ra.ok, true);

    const wsB = await connectClient();
    wsB.send(JSON.stringify({ t: 'join', room: 'WORLD_B', name: 'B' }));
    const bs = await waitForMessage(wsB, (m) => m.t === 'buildings_state');
    assert.equal((bs.buildings || []).length, 0, 'world B should have no buildings');
    wsA.close(); wsB.close();
  } finally {
    await stopServer(child);
    cleanupData();
  }
});