'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const http = require('http');

function cleanupData() { try { fs.rmSync('/tmp/pgdata-test', { recursive: true, force: true }); } catch (e) {} }

function startServer() {
  return new Promise((resolve, reject) => {
    const child = require('child_process').spawn(process.execPath, ['server.js'], {
      cwd: '/workspace', env: { ...process.env, DB_DRIVER: 'pglite', PORT: '8162', PGDATA_PATH: '/tmp/pgdata-test' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let ready = false;
    child.stdout.on('data', d => { if (/ready/.test(d.toString())) ready = true; });
    child.stderr.on('data', d => { if (/ready/.test(d.toString())) ready = true; });
    setTimeout(() => resolve(child), 3000);
  });
}

function connectClient(id) {
  return new Promise(resolve => {
    const ws = new WebSocket('ws://localhost:8162');
    ws.onopen = () => resolve(ws);
    ws.onmessage = m => { if (id) globalThis[id] = m.data; };
  });
}

function waitForMessage(ws, predicate, timeout = 8000) {
  return new Promise(resolve => {
    const handler = (raw) => {
      try { const m = JSON.parse(raw); if (predicate(m)) { ws.removeListener('message', handler); resolve(m); } } catch (e) {}
    };
    ws.on('message', handler);
    setTimeout(() => { ws.removeListener('message', handler); resolve(null); }, timeout);
  });
}

function send(ws, msg) { ws.send(JSON.stringify(msg)); }

test('player reconnects without losing inventory', async () => {
  const child = await startServer();
  try {
    const wsA = await connectClient();
    const wsB = await connectClient();
    
    send(wsA, { t: 'join', id: 'A', room: 'survival', inventory: ['wood', 'stone'] });
    send(wsB, { t: 'join', id: 'B', room: 'survival', inventory: ['wood', 'stone'] });
    
    // Get initial state
    send(wsA, { t: 'state' });
    const stateA = await waitForMessage(wsA, m => m.t === 'state');
    assert.ok(stateA, 'A should receive state');
    assert.ok(stateA.players.some(p => p.id === 'A'), 'A should see themselves');
    assert.ok(stateA.players.some(p => p.id === 'B'), 'A should see B');
    assert.ok(stateA.players.find(p => p.id === 'A').inventory.includes('wood'), 'A inventory has wood');
    assert.ok(stateA.players.find(p => p.id === 'A').inventory.includes('stone'), 'A inventory has stone');
    
    // Disconnect A
    wsA.close();
    
    // Reconnect A
    const wsAr = await connectClient();
    send(wsAr, { t: 'join', id: 'A', room: 'survival', inventory: ['wood', 'stone'] });
    
    // Get state after reconnect
    send(wsAr, { t: 'state' });
    const stateAr = await waitForMessage(wsAr, m => m.t === 'state');
    assert.ok(stateAr, 'A should receive state after reconnect');
    assert.ok(stateAr.players.some(p => p.id === 'A'), 'A should see themselves after reconnect');
    
    // Check inventory was restored
    const aPlayer = stateAr.players.find(p => p.id === 'A');
    assert.ok(aPlayer, 'A player should exist');
    assert.ok(aPlayer.inventory.includes('wood'), 'A inventory should have wood after reconnect');
    assert.ok(aPlayer.inventory.includes('stone'), 'A inventory should have stone after reconnect');
    
    console.log('PASS: Player reconnect preserves inventory');
  } finally {
    child.kill();
  }
});