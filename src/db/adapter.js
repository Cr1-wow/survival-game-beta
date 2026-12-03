'use strict';

// Unified DB adapter supporting two drivers:
//   DB_DRIVER=pg      -> real PostgreSQL via pg.Pool (production)
//   DB_DRIVER=pglite  -> PGlite in-process (dev/test, no shared memory needed)
// Default: pg if DATABASE_URL is set, otherwise pglite.

const { Pool } = require('pg');

let driver = process.env.DB_DRIVER;
if (!driver) {
  driver = process.env.DATABASE_URL ? 'pg' : 'pglite';
}

let instance = null; // pg.Pool or PGlite instance
let readyPromise = null;

let dbLock = Promise.resolve();

function withLock(fn) {
  if (driver !== 'pglite') return fn();
  const prev = dbLock;
  let resolveLock;
  dbLock = new Promise((r) => { resolveLock = r; });
  return prev.then(async () => {
    try {
      return await fn();
    } finally {
      resolveLock();
    }
  });
}

function normalizeResult(res) {
  if (!res) return { rows: [], rowCount: 0 };
  return {
    rows: res.rows || [],
    rowCount: (typeof res.rowCount === 'number') ? res.rowCount
      : (typeof res.affectedRows === 'number') ? res.affectedRows
      : (res.rows ? res.rows.length : 0),
  };
}

async function init() {
  if (instance) return instance;
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    if (driver === 'pglite') {
      const { PGlite } = require('@electric-sql/pglite');
      const path = process.env.PGDATA_PATH;
      instance = path ? new PGlite(path) : new PGlite();
      await instance.ready;
    } else {
      instance = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: Number(process.env.PG_POOL_MAX || 10),
      });
      const c = await instance.connect();
      await c.query('SELECT 1');
      c.release();
    }
    return instance;
  })();
  return readyPromise;
}

function makeHandle(conn) {
  return {
    async query(text, params) {
      const res = await conn.query(text, params);
      return normalizeResult(res);
    },
    async exec(sql) {
      // pg client supports multi-statement via query; PGlite needs exec
      if (typeof conn.exec === 'function' && driver === 'pglite') {
        await conn.exec(sql);
      } else {
        await conn.query(sql);
      }
    },
  };
}

async function query(text, params) {
  return withLock(async () => {
    await init();
    if (driver === 'pglite') {
      const res = await instance.query(text, params);
      return normalizeResult(res);
    }
    const res = await instance.query(text, params);
    return normalizeResult(res);
  });
}

async function exec(sql) {
  return withLock(async () => {
    await init();
    if (driver === 'pglite') {
      await instance.exec(sql);
    } else {
      const client = await instance.connect();
      try {
        await client.query(sql);
      } finally {
        client.release();
      }
    }
  });
}

// Full transaction on a SINGLE connection.
// callback receives a handle with .query()/.exec(); all statements
// in the callback run on the same connection (pg client or PGlite instance).
async function transaction(callback) {
  return withLock(async () => {
    await init();
    if (driver === 'pglite') {
      await instance.query('BEGIN');
      const handle = makeHandle(instance);
      try {
        const result = await callback(handle);
        await instance.query('COMMIT');
        return result;
      } catch (err) {
        try { await instance.query('ROLLBACK'); } catch (e) { /* ignore */ }
        throw err;
      }
    }
    const client = await instance.connect();
    const handle = makeHandle(client);
    try {
      await client.query('BEGIN');
      const result = await callback(handle);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (e) { /* ignore */ }
      throw err;
    } finally {
      client.release();
    }
  });
}

async function end() {
  if (!instance) return;
  if (driver === 'pglite') {
    await instance.close();
  } else {
    await instance.end();
  }
  instance = null;
  readyPromise = null;
}

function getDriver() { return driver; }
function getInstance() { return instance; }

module.exports = {
  init,
  query,
  exec,
  transaction,
  end,
  getDriver,
  getInstance,
  // backward-friendly alias
  getPool: () => instance,
};