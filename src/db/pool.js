'use strict';

// Backward-compatible shim over src/db/adapter.
// New code should require './adapter' directly.
const adapter = require('./adapter');

async function createPool(databaseUrl) {
  if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
  await adapter.init();
  return adapter.getInstance();
}

async function testConnection() {
  await adapter.init();
  const r = await adapter.query('SELECT 1 AS ok');
  return r.rows[0].ok === 1;
}

async function closePool() {
  await adapter.end();
}

function getPool() {
  return adapter.getInstance();
}

module.exports = { createPool, testConnection, closePool, getPool, adapter };