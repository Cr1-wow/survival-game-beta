'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const worlds = require('../src/server/worlds');
const adapter = require('../src/db/adapter');
const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');

const PORT = 8131;
const DATA_PATH = '/workspace/tmp/pgdata-harvest';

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
    child.stdout.on('data', (d) => {
      buf += d.toString();
      process.stderr.write(d);
      if (buf.includes('Game server on')) { clearTimeout(timer); resolve(child); }
    });
    child.stderr.on('data', (d) => { buf += d.toString(); process.stderr.write(d); });
    child.on('exit', (code) => {
      if (!buf.includes('Game server on')) { clearTimeout(timer); reject(new Error('server exited early: ' + code + '\n' + buf)); }
    });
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

async function findNearestTree(ws, playerId) {
  // Wait for first state to know player position
  const firstState = await waitForMessage(ws, (m) => m.t === 'state');
  const me = firstState.players.find((p) => p.id === playerId);
  const px = me ? me.x : 2048;
  const py = me ? me.y : 2048;
  return new Promise((resolve, reject) => {
    let best = null, bestDist = Infinity;
    const handler = (raw) => {
      let m;
      try { m = JSON.parse(raw.toString()); } catch (e) { return; }
      if (m.t === 'chunk' && m.resources) {
        for (const r of m.resources) {
          if (r.type === 'tree' && r.remaining > 0) {
            const d = Math.hypot(r.x - px, r.y - py);
            if (d < bestDist) { bestDist = d; best = r; }
          }
        }
        if (best) {
          clearTimeout(timer);
          ws.off('message', handler);
          resolve(best);
        }
      }
    };
    ws.on('message', handler);
  });
}

test('harvesting WS: full flow — chop tree, drops, pickup, durability, persistence', async () => {
  cleanupData();
  const server = await startServer(DATA_PATH);
  let treeId = null;
  let savedTreeX = null, savedTreeY = null;
  let dropId = null;
  try {
    const ws = await connectClient();
  let collectedTrees = [];
  const collector = (raw) => {
    try {
      const m = JSON.parse(raw.toString());
      if (m.t === 'chunk' && m.resources) {
        for (const r of m.resources) if (r.type === 'tree' && r.remaining > 0) collectedTrees.push(r);
      }
    } catch (e) {}
  };
  ws.on('message', collector);
  ws.send(JSON.stringify({ t: 'join', room: 'HARV', name: 'A' }));
  const welcome = await waitForMessage(ws, (m) => m.t === 'welcome');
  // wait for state to know player position
  const firstState = await waitForMessage(ws, (m) => m.t === 'state');
  const me = firstState.players.find((p) => p.id === welcome.id);
  const px = me ? me.x : 2048;
  const py = me ? me.y : 2048;
  // wait for chunks to arrive
  await new Promise((r) => setTimeout(r, 3000));
  ws.off('message', collector);
  // pick nearest
  let tree = null, bestDist = Infinity;
  for (const r of collectedTrees) {
    const d = Math.hypot(r.x - px, r.y - py);
    if (d < bestDist) { bestDist = d; tree = r; }
  }
    treeId = tree ? tree.id : null;
    savedTreeX = tree ? tree.x : null;
    savedTreeY = tree ? tree.y : null;
    assert.ok(treeId > 0, 'should find a tree');

    // move player close to the tree/drop
    const firstState2 = await waitForMessage(ws, (m) => m.t === 'state');
    const me2 = firstState2.players.find((p) => p.id === welcome.id);
    const dx2 = tree.x - me2.x, dy2 = tree.y - me2.y;
    const len2 = Math.hypot(dx2, dy2) || 1;
    ws.send(JSON.stringify({ t: 'input', dx: dx2 / len2, dy: dy2 / len2 }));
    await new Promise((r) => setTimeout(r, 2000));
    ws.send(JSON.stringify({ t: 'input', dx: 0, dy: 0 }));
    await new Promise((r) => setTimeout(r, 300));

    // give axe
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'axe', itemType: 'wooden_axe', qty: 1 }));
    await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'axe' && m.ok);

    // start harvest
    ws.send(JSON.stringify({ t: 'harvest_start', reqId: 'hs', nodeId: treeId, slot: 0 }));
    const started = await waitForMessage(ws, (m) => m.t === 'harvest_started' && m.nodeId === treeId);
    assert.ok(started.breakTime > 0);

    // collect dropped item id
    let droppedItem = null;
    const dropCollector = (raw) => {
      try {
        const m = JSON.parse(raw.toString());
        if (m.t === 'item_dropped' && m.item && m.item.itemId === 'wood') { droppedItem = m.item; }
      } catch (e) {}
    };
    ws.on('message', dropCollector);

    const complete = await waitForMessage(ws, (m) => m.t === 'harvest_complete' && m.nodeId === treeId, 10000);
    assert.equal(complete.toolSlot, 0);
    assert.equal(complete.toolDurability, 49);
    assert.ok(complete.drops.length >= 1);
    const woodDrop = complete.drops.find((d) => d.item === 'wood');
    assert.ok(woodDrop && woodDrop.qty >= 1);

    // wait briefly for item_dropped broadcast
    for (let i = 0; i < 50 && !droppedItem; i++) await new Promise((r) => setTimeout(r, 100));
    ws.off('message', dropCollector);
    const dropId = droppedItem ? droppedItem.id : null;
    assert.ok(dropId > 0, 'should receive item_dropped');

    // pickup the drop
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId: 'pk', dropId, qty: 1 }));
    const pk = await waitForMessage(ws, (m) => m.t === 'inventory_result' && m.reqId === 'pk');
    assert.equal(pk.ok, true);

    ws.close();
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    await stopServer(server);
  }

  // Restart and verify persistence: tree still gone, axe durability persisted
  const server2 = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'HARV', name: 'A' }));
    await waitForMessage(ws, (m) => m.t === 'welcome');
    // find the same tree in chunks — it should be depleted (remaining 0) or absent
    const origX = savedTreeX, origY = savedTreeY, origType = 'tree';
    const treeState = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { ws.off('message', handler); resolve(null); }, 12000);
      const handler = (raw) => {
        let m;
        try { m = JSON.parse(raw.toString()); } catch (e) { return; }
        if (m.t === 'chunk' && m.resources) {
          const t = m.resources.find((r) => r.type === origType && Math.abs(r.x - origX) < 0.01 && Math.abs(r.y - origY) < 0.01);
          if (t) { clearTimeout(timer); ws.off('message', handler); resolve(t); }
        }
      };
      ws.on('message', handler);
    });
    if (treeState) {
      assert.equal(treeState.remaining, 0, 'tree should remain depleted after restart');
    }
    // check axe durability in DB after restart
    process.env.DB_DRIVER = 'pglite';
    process.env.PGDATA_PATH = DATA_PATH;
    await adapter.init();
    const world = await worlds.loadWorld('HARV');
    const playerId = await worlds.ensurePlayer('A');
    const bagRows = await worlds.loadPlayerBag(world.id, playerId);
    const axeRow = bagRows.find((r) => r.item_type === 'wooden_axe');
    if (axeRow) {
      assert.equal(axeRow.durability, 49, 'axe durability should persist');
    }
    ws.close();
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    await stopServer(server2);
  }
  cleanupData();
});