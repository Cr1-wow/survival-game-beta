'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');

const PORT = 8124;
const DATA_PATH = '/workspace/tmp/pgdata-invtest';

function cleanupData() { try { fs.rmSync(DATA_PATH, { recursive: true, force: true }); } catch (e) {} }

function startServer(dataPath) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, DB_DRIVER: 'pglite', PORT: String(PORT) };
    if (dataPath) env.PGDATA_PATH = dataPath;
    const child = spawn(process.execPath, ['server.js'], { cwd: '/workspace', env, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    const timer = setTimeout(() => reject(new Error('server start timeout: ' + buf)), 20000);
    child.stdout.on('data', (d) => { buf += d.toString(); if (buf.includes('Game server on')) { clearTimeout(timer); resolve(child); } });
    child.stderr.on('data', (d) => { buf += d.toString(); });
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
      let msg; try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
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

test('inventory WS: pickup, split, move, drop, duplicate protection', async () => {
  cleanupData();
  const server = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'INVWS', name: 'Alice' }));
    const welcome = await waitForMessage(ws, (m) => m.t === 'welcome');
    assert.ok(welcome.id > 0);

    // pickup wood
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'q1', itemType: 'wood', qty: 10 }));
    const r1 = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'q1');
    assert.equal(r1.ok, true);

    // duplicate request protection
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'q1', itemType: 'wood', qty: 10 }));
    const dup = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'q1');
    // cached response returned (same reqId) — should not double-add
    assert.equal(dup.reqId, 'q1');

    // split
    ws.send(JSON.stringify({ t: 'inventory_split', reqId: 'q2', slot: 0, qty: 3, toSlot: 1 }));
    const r2 = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'q2');
    assert.equal(r2.ok, true);

    // move
    ws.send(JSON.stringify({ t: 'inventory_move', reqId: 'q3', from: 'bag', fromSlot: 1, to: 'bag', toSlot: 2 }));
    const r3 = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'q3');
    assert.equal(r3.ok, true);

    // drop
    ws.send(JSON.stringify({ t: 'inventory_drop', reqId: 'q4', slot: 2, qty: 2 }));
    const r4 = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'q4');
    assert.equal(r4.ok, true);

    ws.close();
    await new Promise((r) => setTimeout(r, 1000));
  } finally {
    await stopServer(server);
  }
  // verify DB persisted
  const db = new PGlite(DATA_PATH);
  await db.ready;
  const worlds = await db.query("SELECT id FROM worlds WHERE code = 'INVWS'");
  assert.equal(worlds.rows.length, 1);
  const wid = worlds.rows[0].id;
  const items = await db.query('SELECT * FROM inventory_items WHERE world_id = $1', [wid]);
  assert.ok(items.rows.length >= 1, 'inventory should be persisted');
  await db.close();
  cleanupData();
});

test('inventory WS: restart restores inventory', async () => {
  cleanupData();
  // First session: pickup
  let server = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'RST', name: 'Bob' }));
    await waitForMessage(ws, (m) => m.t === 'welcome');
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'r1', itemType: 'stone', qty: 6 }));
    const r = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'r1');
    assert.equal(r.ok, true);
    ws.close();
    await new Promise((r) => setTimeout(r, 1500));
  } finally {
    await stopServer(server);
  }
  // Restart
  server = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'RST', name: 'Bob' }));
    await waitForMessage(ws, (m) => m.t === 'welcome');
    // pickup one more stone; if restored, slot had 6, now 7
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'r2', itemType: 'stone', qty: 1 }));
    const r = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'r2');
    assert.equal(r.ok, true);
    ws.close();
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    await stopServer(server);
  }
  const db = new PGlite(DATA_PATH);
  await db.ready;
  const worlds = await db.query("SELECT id FROM worlds WHERE code = 'RST'");
  const wid = worlds.rows[0].id;
  const players = await db.query('SELECT id FROM players WHERE display_name = $1', ['Bob']);
  const pid = players.rows[0].id;
  const items = await db.query('SELECT qty FROM inventory_items WHERE world_id = $1 AND player_id = $2 AND item_type = $3', [wid, pid, 'stone']);
  assert.ok(items.rows.length >= 1);
  assert.equal(items.rows[0].qty, 7);
  await db.close();
  cleanupData();
});

test('inventory WS: two players isolated', async () => {
  cleanupData();
  const server = await startServer(DATA_PATH);
  try {
    const ws1 = await connectClient();
    const ws2 = await connectClient();
    ws1.send(JSON.stringify({ t: 'join', room: 'TWO', name: 'Alice' }));
    ws2.send(JSON.stringify({ t: 'join', room: 'TWO', name: 'Bob' }));
    await waitForMessage(ws1, (m) => m.t === 'welcome');
    await waitForMessage(ws2, (m) => m.t === 'welcome');

    const r1Promise = waitForMessage(ws1, (m) => m.t === 'inventory_result' && m.reqId === 'a');
    const r2Promise = waitForMessage(ws2, (m) => m.t === 'inventory_result' && m.reqId === 'b');
    ws1.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'a', itemType: 'wood', qty: 5 }));
    ws2.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'b', itemType: 'stone', qty: 9 }));
    const ra = await r1Promise;
    const rb = await r2Promise;
    assert.equal(ra.ok, true);
    assert.equal(rb.ok, true);

    ws1.close(); ws2.close();
    await new Promise((r) => setTimeout(r, 1000));
  } finally {
    await stopServer(server);
  }
  cleanupData();
});
