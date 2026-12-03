'use strict';

const fs = require('fs');
const path = require('path');
const adapter = require('./adapter');

const RESOURCE_TYPE_SEEDS = [
  { r_type: 'tree', harvest_tool: null, respawn_seconds: 300 },
  { r_type: 'bush', harvest_tool: null, respawn_seconds: 180 },
  { r_type: 'rock_small', harvest_tool: null, respawn_seconds: 240 },
  { r_type: 'rock_large', harvest_tool: null, respawn_seconds: 300 },
  { r_type: 'ore_iron', harvest_tool: null, respawn_seconds: 600 },
  { r_type: 'ore_stone', harvest_tool: null, respawn_seconds: 300 },
];

async function runMigrations() {
  await adapter.init();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await adapter.exec(sql);
  // Seed resource types (idempotent)
  for (const rt of RESOURCE_TYPE_SEEDS) {
    await adapter.query(
      `INSERT INTO resource_types (r_type, harvest_tool, respawn_seconds)
       VALUES ($1, $2, $3)
       ON CONFLICT (r_type) DO NOTHING`,
      [rt.r_type, rt.harvest_tool, rt.respawn_seconds]
    );
  }
  console.log('[DB] Schema applied successfully');
}

module.exports = { runMigrations };