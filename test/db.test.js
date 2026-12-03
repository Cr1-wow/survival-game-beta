'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const adapter = require('../src/db/adapter');
const { runMigrations } = require('../src/db/migrate');

describe('DB adapter (PGlite)', () => {
  before(async () => {
    process.env.DB_DRIVER = 'pglite';
    await adapter.init();
    await runMigrations();
  });

  after(async () => {
    await adapter.end();
  });

  it('adapter init returns instance', async () => {
    assert.ok(adapter.getInstance());
  });

  it('query returns rows', async () => {
    const r = await adapter.query('SELECT 1 AS ok');
    assert.equal(r.rows[0].ok, 1);
  });

  it('exec creates table', async () => {
    await adapter.exec('CREATE TABLE IF NOT EXISTS tmp_t (id INT);');
    const r = await adapter.query("SELECT count(*)::int AS c FROM information_schema.tables WHERE table_name='tmp_t'");
    assert.equal(r.rows[0].c, 1);
  });

  it('schema has at least 23 base tables', async () => {
    const r = await adapter.query("SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public'");
    assert.ok(r.rows[0].c >= 23, `expected >=23, got ${r.rows[0].c}`);
  });

  it('transaction commits', async () => {
    await adapter.exec('CREATE TABLE IF NOT EXISTS tx_t (id INT PRIMARY KEY);');
    await adapter.transaction(async (tx) => {
      await tx.query('INSERT INTO tx_t (id) VALUES ($1)', [1]);
    });
    const r = await adapter.query('SELECT count(*)::int AS c FROM tx_t');
    assert.equal(r.rows[0].c, 1);
  });

  it('transaction rolls back on error', async () => {
    await assert.rejects(async () => {
      await adapter.transaction(async (tx) => {
        await tx.query('INSERT INTO tx_t (id) VALUES ($1)', [2]);
        throw new Error('boom');
      });
    }, /boom/);
    const r = await adapter.query('SELECT count(*)::int AS c FROM tx_t');
    assert.equal(r.rows[0].c, 1);
  });

  it('connection reusable after rollback', async () => {
    await adapter.transaction(async (tx) => {
      await tx.query('INSERT INTO tx_t (id) VALUES ($1)', [3]);
    });
    const r = await adapter.query('SELECT count(*)::int AS c FROM tx_t');
    assert.equal(r.rows[0].c, 2);
  });

  it('all statements in transaction use same connection', async () => {
    await adapter.transaction(async (tx) => {
      await tx.query('INSERT INTO tx_t (id) VALUES ($1)', [10]);
      const r = await tx.query('SELECT count(*)::int AS c FROM tx_t');
      assert.ok(r.rows[0].c >= 1);
    });
    const r = await adapter.query('SELECT count(*)::int AS c FROM tx_t WHERE id=10');
    assert.equal(r.rows[0].c, 1);
  });
});

describe('Pool shim (backward compat)', () => {
  it('exports expected functions', () => {
    const pool = require('../src/db/pool');
    assert.equal(typeof pool.createPool, 'function');
    assert.equal(typeof pool.testConnection, 'function');
    assert.equal(typeof pool.closePool, 'function');
    assert.equal(typeof pool.getPool, 'function');
  });
});