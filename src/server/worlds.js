const adapter = require('../db/adapter');
const chunks = require('./chunks');

async function loadWorld(code) {
  const res = await adapter.query('SELECT * FROM worlds WHERE code = $1', [code]);
  if (res.rows.length === 0) return null;
  const world = res.rows[0];
  const players = await adapter.query('SELECT * FROM world_players WHERE world_id = $1', [world.id]);
  world.players = players.rows;
  return world;
}

async function createWorld(code, seed = 0) {
  const res = await adapter.query(
    'INSERT INTO worlds (code, seed) VALUES ($1, $2) RETURNING *',
    [code, seed]
  );
  return res.rows[0].id;
}

async function saveWorldMeta(worldId) {
  await adapter.query(
    'UPDATE worlds SET last_active_at = now() WHERE id = $1',
    [worldId]
  );
}

async function savePlayerState(worldId, playerId, state) {
  await adapter.query(
    `INSERT INTO world_players (world_id, player_id, x, y, z, health, last_seen)
     VALUES ($1, $2, $3, $4, $5, $6, now())
     ON CONFLICT (world_id, player_id)
     DO UPDATE SET x = $3, y = $4, z = $5, health = $6, last_seen = now()`,
    [worldId, playerId, state.x, state.y, state.z || 0, state.health || 100]
  );
}

async function ensurePlayer(displayName) {
  const res = await adapter.query(
    'SELECT * FROM players WHERE display_name = $1',
    [displayName]
  );
  if (res.rows.length > 0) return res.rows[0].id;
  const ins = await adapter.query(
    'INSERT INTO players (display_name) VALUES ($1) RETURNING *',
    [displayName]
  );
  return ins.rows[0].id;
}

// Chunk management
async function loadChunkFromDb(worldId, cx, cy) {
  const res = await adapter.query(
    'SELECT * FROM world_chunks WHERE world_id = $1 AND cx = $2 AND cy = $3',
    [worldId, cx, cy]
  );
  if (res.rows.length === 0) return null;
  return res.rows[0];
}

async function saveChunkToDb(worldId, chunk) {
  const dbData = chunks.chunkToDb(chunk);
  await adapter.query(
    `INSERT INTO world_chunks (world_id, cx, cy, modified, heightmap, last_saved)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (world_id, cx, cy)
     DO UPDATE SET modified = $4, heightmap = $5, last_saved = now()`,
    [worldId, dbData.cx, dbData.cy, dbData.modified, dbData.heightmap]
  );
}

// Resource node management
async function loadResourcesInChunk(worldId, cx, cy) {
  const minX = cx * 64;
  const maxX = (cx + 1) * 64;
  const minY = cy * 64;
  const maxY = (cy + 1) * 64;
  const res = await adapter.query(
    'SELECT * FROM resource_nodes WHERE world_id = $1 AND x >= $2 AND x < $3 AND y >= $4 AND y < $5',
    [worldId, minX, maxX, minY, maxY]
  );
  return res.rows;
}

async function insertResourceNode(worldId, type, x, y, z, remaining) {
  const res = await adapter.query(
    `INSERT INTO resource_nodes (world_id, r_type, x, y, z, remaining)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (world_id, r_type, x, y)
     DO UPDATE SET remaining = $6, z = $5, respawn_at = NULL
     RETURNING *`,
    [worldId, type, x, y, z, remaining]
  );
  return res.rows[0];
}

async function updateResourceNode(nodeId, remaining, respawnAt) {
  // nodeId can be a DB id (number) or we update by (worldId, type, x, y)
  // For simplicity, update by id if it's a valid DB id
  if (typeof nodeId === 'number' && nodeId > 0) {
    await adapter.query(
      'UPDATE resource_nodes SET remaining = $1, respawn_at = $2 WHERE id = $3',
      [remaining, respawnAt ? new Date(respawnAt) : null, nodeId]
    );
  }
}

async function upsertResourceNode(worldId, type, x, y, z, remaining, respawnAt) {
  await adapter.query(
    `INSERT INTO resource_nodes (world_id, r_type, x, y, z, remaining, respawn_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (world_id, r_type, x, y)
     DO UPDATE SET remaining = $6, respawn_at = $7, z = $5`,
    [worldId, type, x, y, z, remaining, respawnAt ? new Date(respawnAt) : null]
  );
}

async function loadResourcesFromDb(worldId) {
  const res = await adapter.query(
    'SELECT * FROM resource_nodes WHERE world_id = $1',
    [worldId]
  );
  return res.rows;
}

async function saveResourceToDb(worldId, resource) {
  await updateResourceNode(resource.id, resource.remaining, resource.respawnAt);
}

async function loadItemDefs() {
  const res = await adapter.query('SELECT * FROM item_defs ORDER BY item_type');
  return res.rows;
}

async function loadPlayerBag(worldId, playerId) {
  const res = await adapter.query(
    'SELECT slot, item_type, qty, durability FROM inventory_items WHERE world_id = $1 AND player_id = $2 ORDER BY slot',
    [worldId, playerId]
  );
  return res.rows.map((r) => ({ slot: r.slot, item_type: r.item_type, qty: r.qty, durability: r.durability }));
}

async function savePlayerBag(worldId, playerId, slots) {
  await adapter.transaction(async (tx) => {
    await tx.query('DELETE FROM inventory_items WHERE world_id = $1 AND player_id = $2', [worldId, playerId]);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s && s.itemId) {
        await tx.query(
          'INSERT INTO inventory_items (world_id, player_id, slot, item_type, qty, durability) VALUES ($1, $2, $3, $4, $5, $6)',
          [worldId, playerId, i, s.itemId, s.qty, (s.durability != null ? s.durability : null)]
        );
      }
    }
  });
}

async function loadPlayerCoins(worldId, playerId) {
  const res = await adapter.query('SELECT coins FROM world_players WHERE world_id = $1 AND player_id = $2', [worldId, playerId]);
  if (res.rows.length === 0) return 0;
  return res.rows[0].coins || 0;
}

async function savePlayerCoins(worldId, playerId, coins) {
  await adapter.query('UPDATE world_players SET coins = $1 WHERE world_id = $2 AND player_id = $3', [coins, worldId, playerId]);
}

async function findEquipmentContainer(worldId, playerId) {
  const res = await adapter.query(
    "SELECT id FROM containers WHERE world_id = $1 AND owner_player_id = $2 AND c_type = 'equipment'",
    [worldId, playerId]
  );
  if (res.rows.length === 0) return null;
  return res.rows[0].id;
}

async function createEquipmentContainer(worldId, playerId) {
  const res = await adapter.query(
    "INSERT INTO containers (world_id, owner_player_id, c_type, x, y, z) VALUES ($1, $2, 'equipment', 0, 0, 0) RETURNING id",
    [worldId, playerId]
  );
  return res.rows[0].id;
}

async function loadEquipmentItems(worldId, playerId) {
  const cid = await findEquipmentContainer(worldId, playerId);
  if (cid === null) return { containerId: null, items: [] };
  const res = await adapter.query(
    'SELECT slot, item_type, qty, durability FROM container_items WHERE container_id = $1 ORDER BY slot',
    [cid]
  );
  return { containerId: cid, items: res.rows.map((r) => ({ slot: r.slot, item_type: r.item_type, qty: r.qty, durability: r.durability })) };
}

async function saveEquipmentItems(worldId, playerId, slots) {
  let cid = await findEquipmentContainer(worldId, playerId);
  if (cid === null) cid = await createEquipmentContainer(worldId, playerId);
  await adapter.transaction(async (tx) => {
    await tx.query('DELETE FROM container_items WHERE container_id = $1', [cid]);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s && s.itemId) {
        await tx.query(
          'INSERT INTO container_items (container_id, slot, item_type, qty) VALUES ($1, $2, $3, $4)',
          [cid, i, s.itemId, s.qty]
        );
      }
    }
  });
  return cid;
}

async function loadContainerItems(containerId) {
  const res = await adapter.query(
    'SELECT slot, item_type, qty, durability FROM container_items WHERE container_id = $1 ORDER BY slot',
    [containerId]
  );
  return res.rows.map((r) => ({ slot: r.slot, item_type: r.item_type, qty: r.qty, durability: r.durability }));
}

async function saveContainerItems(containerId, size, slots) {
  await adapter.transaction(async (tx) => {
    await tx.query('DELETE FROM container_items WHERE container_id = $1', [containerId]);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s && s.itemId) {
        await tx.query(
          'INSERT INTO container_items (container_id, slot, item_type, qty) VALUES ($1, $2, $3, $4)',
          [containerId, i, s.itemId, s.qty]
        );
      }
    }
  });
}

async function createWorldContainerRow(worldId, cType, x, y, z, ownerPlayerId) {
  const res = await adapter.query(
    "INSERT INTO containers (world_id, owner_player_id, c_type, x, y, z) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [worldId, ownerPlayerId || null, cType, x || 0, y || 0, z || 0]
  );
  return res.rows[0].id;
}

async function deletePlayerInventory(worldId, playerId) {
  const res = await adapter.query('SELECT id FROM containers WHERE world_id = $1 AND owner_player_id = $2', [worldId, playerId]);
  for (const r of res.rows) {
    await adapter.query('DELETE FROM container_items WHERE container_id = $1', [r.id]);
  }
  await adapter.query('DELETE FROM containers WHERE world_id = $1 AND owner_player_id = $2', [worldId, playerId]);
  await adapter.query('DELETE FROM inventory_items WHERE world_id = $1 AND player_id = $2', [worldId, playerId]);
}

module.exports = {
  loadWorld,
  createWorld,
  saveWorldMeta,
  savePlayerState,
  ensurePlayer,
  loadChunkFromDb,
  saveChunkToDb,
  loadResourcesInChunk,
  insertResourceNode,
  updateResourceNode,
  upsertResourceNode,
  loadResourcesFromDb,
  saveResourceToDb,
  loadItemDefs,
  loadPlayerBag,
  savePlayerBag,
  loadPlayerCoins,
  savePlayerCoins,
  findEquipmentContainer,
  createEquipmentContainer,
  loadEquipmentItems,
  saveEquipmentItems,
  loadContainerItems,
  saveContainerItems,
  createWorldContainerRow,
  deletePlayerInventory,
};