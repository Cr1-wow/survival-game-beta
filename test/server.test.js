'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');

const PORT = 8123;
const DATA_PATH = '/workspace/tmp/pgdata-itest';

function cleanupData() {
  try { fs.rmSync(DATA_PATH, { recursive: true, force: true }); } catch (e) {}
}

function startServer(dataPath) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, DB_DRIVER: 'pglite', PORT: String(PORT) };
    if (dataPath) env.PGDATA_PATH = dataPath;
    const child = spawn(process.execPath, ['server.js'], {
      cwd: '/workspace',
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    const timer = setTimeout(() => reject(new Error('server start timeout: ' + buf)), 15000);
    child.stdout.on('data', (d) => {
      buf += d.toString();
      if (buf.includes('Game server on')) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on('data', (d) => { buf += d.toString(); });
    child.on('exit', (code) => {
      if (!buf.includes('Game server on')) {
        clearTimeout(timer);
        reject(new Error('server exited early: ' + code + '\n' + buf));
      }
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
    const timer = setTimeout(() => reject(new Error('message timeout')), timeoutMs || 5000);
    const handler = (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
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

async function verifyDb(dataPath) {
  const db = new PGlite(dataPath);
  await db.ready;
  const worlds = await db.query("SELECT id, code FROM worlds WHERE code = 'ITEST'");
  assert.equal(worlds.rows.length, 1, 'world row should exist');
  const players = await db.query('SELECT COUNT(*)::int AS c FROM world_players WHERE world_id = $1', [worlds.rows[0].id]);
  assert.ok(players.rows[0].c >= 1, 'player state should be persisted');
  await db.close();
}

test('server integration: start, join, state, disconnect, persist, shutdown', async () => {
  cleanupData();
  const server = await startServer(DATA_PATH);
  try {
    const ws = await connectClient();
    ws.send(JSON.stringify({ t: 'join', room: 'ITEST', name: 'Tester' }));
    const welcome = await waitForMessage(ws, (m) => m.t === 'welcome');
    assert.equal(welcome.room, 'ITEST');
    assert.ok(welcome.id > 0);

    ws.send(JSON.stringify({ t: 'input', dx: 1, dy: 0 }));
    const state = await waitForMessage(ws, (m) => m.t === 'state');
    assert.ok(Array.isArray(state.players));
    assert.ok(state.players.length >= 1);

    ws.close();
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    await stopServer(server);
  }
  await verifyDb(DATA_PATH);
  cleanupData();
});