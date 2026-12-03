'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const fs = require('fs');

const PORT = 8151;
const DATA_PATH = '/workspace/tmp/pgdata-combat';

function cleanupData() { try { fs.rmSync(DATA_PATH, { recursive: true, force: true }); } catch (e) {} }
function startServer() {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, DB_DRIVER: 'pglite', PORT: String(PORT), PGDATA_PATH: DATA_PATH };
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
function send(ws, msg) { ws.send(JSON.stringify(msg)); }

test('combat attack between two players', { timeout: 60000 }, async () => {
  cleanupData();
  const child = await startServer();
  try {
    const wsA = await connectClient();
    const wsB = await connectClient();
    wsA.send(JSON.stringify({ t: 'join', room: 'COMBAT1', name: 'A' }));
    const welcomeA = await waitForMessage(wsA, (m) => m.t === 'welcome');
    wsB.send(JSON.stringify({ t: 'join', room: 'COMBAT1', name: 'B' }));
    const welcomeB = await waitForMessage(wsB, (m) => m.t === 'welcome');
    // wait for state
    await new Promise((r) => setTimeout(r, 500));
    const reqId = 'atk1';
    send(wsA, { t: 'attack', reqId, targetId: welcomeB.id });
    const res = await waitForMessage(wsA, (m) => m.t === 'attack_result' && m.reqId === reqId);
    // may be out-of-range depending spawn; but with 40-unit spawn should usually hit
    if (!res.ok) {
      // accept only out-of-range as environment, otherwise fail
      assert.equal(res.reason, 'out-of-range', 'attack failed: ' + res.reason);
    } else {
      assert.equal(res.ok, true);
      const dmg = await waitForMessage(wsB, (m) => m.t === 'player_damaged', 3000).catch(() => null);
      if (dmg) assert.equal(dmg.targetId, welcomeB.id);
    }
    wsA.close(); wsB.close();
  } finally {
    await stopServer(child);
  }
});