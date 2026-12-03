'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const adapter = require('../src/db/adapter');
const { runMigrations } = require('../src/db/migrate');
const worlds = require('../src/server/worlds');

describe('World persistence (PGlite)', () => {
  before(async () => {
    process.env.DB_DRIVER = 'pglite';
    await adapter.init();
    await runMigrations();
  });

  after(async () => {
    await adapter.end();
  });

  it('createWorld returns id', async () => {
    const id = await worlds.createWorld('W1', 7);
    assert.ok(id > 0);
  });

  it('ensurePlayer returns id', async () => {
    const id = await worlds.ensurePlayer('Alice');
    assert.ok(id > 0);
  });

  it('savePlayerState + loadWorld round-trip', async () => {
    const wid = await worlds.createWorld('W2', 9);
    const pid = await worlds.ensurePlayer('Bob');
    await worlds.savePlayerState(wid, pid, { x: 1.5, y: 2.5, z: 3.5, health: 88 });
    const loaded = await worlds.loadWorld('W2');
    assert.equal(loaded.players.length, 1);
    assert.equal(Number(loaded.players[0].x), 1.5);
    assert.equal(Number(loaded.players[0].health), 88);
  });

  it('saveWorldMeta updates last_active_at', async () => {
    const wid = await worlds.createWorld('W3', 1);
    await worlds.saveWorldMeta(wid);
    const r = await adapter.query('SELECT last_active_at FROM worlds WHERE id=$1', [wid]);
    assert.ok(r.rows[0].last_active_at);
  });

  it('loadWorld returns null for unknown code', async () => {
    const r = await worlds.loadWorld('NOPE');
    assert.equal(r, null);
  });
});