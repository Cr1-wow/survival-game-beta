'use strict';
const fs = require('fs');
const path = require('path');

const adapter = require('../db/adapter');
const inventory = require('./inventory');

const cfgPath = path.join(__dirname, '..', '..', 'data', 'death-config.json');
let _cfg = null;
function loadConfig() {
  if (_cfg) return _cfg;
  try { _cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); } catch (e) { _cfg = {}; }
  return _cfg;
}
function cfg() { return loadConfig(); }

const CONTAINER_SIZE = () => (cfg().containerSize || 24);
const LIFETIME_MS = () => (cfg().containerLifetimeMs || 300000);
const RESPAWN_HEALTH = () => (cfg().respawnHealth || 100);

// In-memory mutex per container to prevent concurrent pickup races
const _locks = new Map();
function lockContainer(id) {
  if (_locks.has(id)) return false;
  _locks.set(id, true);
  return true;
}
function unlockContainer(id) { _locks.delete(id); }

async function handleDeath(worldId, playerId, room, player) {
  if (!player) return null;
  if (player.deathHandled) return null;
  player.deathHandled = true;
  player.dead = true;
  player.health = 0;
  if (player.dx != null) player.dx = 0;
  if (player.dy != null) player.dy = 0;

  const inv = inventory.getPlayerInventory(worldId, playerId);
  const keep = new Set(cfg().keepOnDeath || []);

  // Collect items to drop
  const slots = new Array(CONTAINER_SIZE()).fill(null);
  let idx = 0;

  if (inv) {
    // bag
    if (cfg().dropBag !== false) {
      const bagSlots = inv.bag.getSlots();
      for (let i = 0; i < bagSlots.length; i++) {
        const s = bagSlots[i];
        if (!s) continue;
        if (keep.has(s.itemId)) continue;
        if (idx >= CONTAINER_SIZE()) break;
        slots[idx++] = { itemId: s.itemId, qty: s.qty, durability: (s.durability != null ? s.durability : null) };
      }
    }
    // equipment
    if (cfg().dropEquipped) {
      const eqSlots = inv.equipment.slots();
      const eqJson = inv.equipment.toJSON();
      for (const name of eqSlots) {
        const itemId = eqJson[name];
        if (!itemId) continue;
        if (keep.has(itemId)) continue;
        if (idx >= CONTAINER_SIZE()) break;
        slots[idx++] = { itemId: itemId, qty: 1 };
      }
    }
  }

  // Create container row
  let containerId = null;
  try {
    containerId = await (require('./worlds').createWorldContainerRow)(worldId, 'loot', player.x, player.y, player.z, null);
    await (require('./worlds').saveContainerItems)(containerId, CONTAINER_SIZE(), slots);
    const expiresAt = new Date(Date.now() + LIFETIME_MS());
    await adapter.query('UPDATE containers SET expires_at = $1, created_at = now() WHERE id = $2', [expiresAt, containerId]);
  } catch (e) {
    console.error('[DEATH] container create failed:', e.message);
  }

  // Clear inventory (only dropped items)
  if (inv) {
    try {
      if (cfg().dropBag !== false) {
        const bagSlots = inv.bag.getSlots();
        for (let i = 0; i < bagSlots.length; i++) {
          const s = bagSlots[i];
          if (!s) continue;
          if (keep.has(s.itemId)) continue;
          inv.bag.remove(s.itemId, s.qty);
        }
      }
      if (cfg().dropEquipped) {
        for (const name of inv.equipment.slots()) {
          const eqJson = inv.equipment.toJSON();
          if (eqJson[name] && !keep.has(eqJson[name])) {
            inv.equipment.unequip(name);
          }
        }
      }
    } catch (e) {
      console.error('[DEATH] inventory clear failed:', e.message);
    }
  }

  // Persist inventory (bag + equipment)
  if (inv) {
    try {
      const slots = inv.bag.getSlots().map((s) => (s ? { itemId: s.itemId, qty: s.qty, durability: (s.durability != null ? s.durability : null) } : null));
      await (require('./worlds').savePlayerBag)(worldId, playerId, slots);
      const eqSlots = inventory.equipmentToContainerSlots(inv);
      await (require('./worlds').saveEquipmentItems)(worldId, playerId, eqSlots);
    } catch (e) {
      console.error('[DEATH] persist inventory failed:', e.message);
    }
  }

  // Persist player state (dead)
  try {
    await (require('./worlds').savePlayerState)(worldId, playerId, { x: player.x, y: player.y, z: player.z, health: 0 });
  } catch (e) {
    console.error('[DEATH] savePlayerState failed:', e.message);
  }

  return { containerId: containerId, expiresAt: (containerId ? new Date(Date.now() + LIFETIME_MS()) : null) };
}

async function respawnPlayer(worldId, playerId, room, player) {
  if (!player) return { ok: false, reason: 'no-player' };
  if (!player.dead) return { ok: false, reason: 'not-dead' };
  if (player.respawnPending) return { ok: false, reason: 'already-respawning' };
  player.respawnPending = true;
  try {
    const terrain = require('./terrain');
    const WORLD_SIZE = 4096;
    const seed = (room && room.seed) || 0;
    const radius = cfg().respawnRadius || 40;
    let sx = WORLD_SIZE / 2 + (Math.random() - 0.5) * radius;
    let sy = WORLD_SIZE / 2 + (Math.random() - 0.5) * radius;
    let sz = terrain.terrainHeight(sx, sy, seed);
    // ensure not in water? allow
    player.x = sx; player.y = sy; player.z = sz;
    player.dx = 0; player.dy = 0;
    player.health = RESPAWN_HEALTH();
    player.dead = false;
    player.deathHandled = false;
    player.respawnPending = false;
    try {
      await (require('./worlds').savePlayerState)(worldId, playerId, { x: player.x, y: player.y, z: player.z, health: player.health });
    } catch (e) { console.error('[RESPAWN] save failed:', e.message); }
    return { ok: true, x: player.x, y: player.y, z: player.z, health: player.health };
  } catch (e) {
    player.respawnPending = false;
    return { ok: false, reason: e.message };
  }
}

async function loadLootContainers(worldId) {
  const w = require('./worlds');
  // load all containers with c_type='loot' for this world that are not expired
  const res = await adapter.query(
    "SELECT id, x, y, z, expires_at, created_at FROM containers WHERE world_id = $1 AND c_type = 'loot'",
    [worldId]
  );
  const out = [];
  for (const r of res.rows) {
    const expired = r.expires_at && new Date(r.expires_at).getTime() <= Date.now();
    if (expired) {
      // delete
      await adapter.query('DELETE FROM containers WHERE id = $1', [r.id]);
      continue;
    }
    const items = await w.loadContainerItems(r.id);
    out.push({ id: r.id, x: Number(r.x), y: Number(r.y), z: Number(r.z), expiresAt: r.expires_at, items: items });
  }
  return out;
}

async function cleanupExpiredContainers(worldId) {
  const res = await adapter.query(
    "SELECT id FROM containers WHERE world_id = $1 AND c_type = 'loot' AND expires_at IS NOT NULL AND expires_at <= now()",
    [worldId]
  );
  const removed = [];
  for (const r of res.rows) {
    await adapter.query('DELETE FROM containers WHERE id = $1', [r.id]);
    removed.push(r.id);
  }
  return removed;
}

async function getContainerInfo(containerId) {
  const res = await adapter.query('SELECT id, world_id, c_type, x, y, z, expires_at FROM containers WHERE id = $1', [containerId]);
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return { id: r.id, worldId: r.world_id, cType: r.c_type, x: Number(r.x), y: Number(r.y), z: Number(r.z), expiresAt: r.expires_at };
}

function isExpired(info) {
  if (!info || !info.expiresAt) return false;
  return new Date(info.expiresAt).getTime() <= Date.now();
}

module.exports = {
  loadConfig,
  handleDeath,
  respawnPlayer,
  loadLootContainers,
  cleanupExpiredContainers,
  getContainerInfo,
  isExpired,
  lockContainer,
  unlockContainer,
  CONTAINER_SIZE,
  LIFETIME_MS,
};