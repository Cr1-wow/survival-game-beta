// Server-side resource management.
// Placement, harvesting, respawn, persistence (PostgreSQL/PGlite).
// Resources are generated deterministically from seed + chunk position.
// State is isolated per world_id (in-memory and DB).
// Only MODIFIED resources (harvested/respawned) are persisted to DB.
//
// Harvesting mechanics are adapted from bridge-mind/voxelcraft (MIT):
//   - TOOL_TIERS-like levels/speed/durability are stored in item_defs.
//   - canHarvest(resourceType, toolDef)
//   - breakTime(resourceType, toolDef)
//   - drops are generated on destruction and enter the existing dropped-items flow.
const terrain = require('./terrain');
const chunks = require('./chunks');
const worlds = require('./worlds');

// Resource hardness (seconds-ish base value, adapted from voxelcraft hardness).
const RESOURCE_HARDNESS = {
  tree: 5,
  bush: 2,
  rock_small: 3,
  rock_large: 8,
  ore_iron: 10,
  ore_stone: 6,
};

// Back-compat alias used by older code/tests.
const RESOURCE_HP = RESOURCE_HARDNESS;

const RESOURCE_REQUIRED_TOOL = {
  tree: 'axe',
  bush: null,
  rock_small: 'pickaxe',
  rock_large: 'pickaxe',
  ore_iron: 'pickaxe',
  ore_stone: 'pickaxe',
};

const RESOURCE_REQUIRED_TIER = {
  tree: 1,
  bush: 0,
  rock_small: 2,
  rock_large: 2,
  ore_iron: 3,
  ore_stone: 2,
};

const RESOURCE_DROPS = {
  tree: [{ item: 'wood', min: 2, max: 5 }],
  bush: [{ item: 'fiber', min: 1, max: 3 }],
  rock_small: [{ item: 'stone', min: 1, max: 3 }],
  rock_large: [{ item: 'stone', min: 3, max: 8 }],
  ore_iron: [{ item: 'iron_ore', min: 2, max: 5 }],
  ore_stone: [{ item: 'stone', min: 2, max: 5 }],
};

const MAX_HARVEST_DISTANCE = 90;

// Global in-memory store: nodeId -> resource node.
// Each node carries its own worldId, so worlds never share state.
const resourceState = new Map();
let nextNodeId = 1;

// Active harvest sessions: nodeId -> session.
const activeHarvests = new Map();

function normalizeWorldId(worldId) {
  return worldId == null ? null : worldId;
}

function nodeKey(cx, cy, r) {
  return `${cx},${cy},${r.x},${r.y},${r.type}`;
}

function sameWorld(nodeWorldId, worldId) {
  if (worldId == null) return true;
  return nodeWorldId === worldId;
}

function resourceDef(type) {
  return {
    hardness: RESOURCE_HARDNESS[type] != null ? RESOURCE_HARDNESS[type] : 5,
    requiredTool: RESOURCE_REQUIRED_TOOL[type] != null ? RESOURCE_REQUIRED_TOOL[type] : null,
    requiredTier: RESOURCE_REQUIRED_TIER[type] || 0,
    drops: RESOURCE_DROPS[type] || [],
  };
}

function canHarvest(resourceType, toolDef) {
  const def = resourceDef(resourceType);
  if (!def.requiredTool) return true;
  if (!toolDef || !toolDef.toolKind) return false;
  if (toolDef.toolKind !== def.requiredTool) return false;
  return (toolDef.toolLevel || 0) >= def.requiredTier;
}

function toolSpeed(toolDef, resourceType) {
  const def = resourceDef(resourceType);
  if (!def.requiredTool) return 1;
  if (!toolDef || toolDef.toolKind !== def.requiredTool) return 1;
  const hp = (toolDef.data && toolDef.data.harvestPower) || toolDef.harvestPower || 1;
  return hp > 0 ? hp : 1;
}

function breakTime(resourceType, toolDef) {
  const hardness = resourceDef(resourceType).hardness;
  if (hardness < 0) return Infinity;
  if (hardness === 0) return 0.05;
  if (!canHarvest(resourceType, toolDef)) {
    // Non-suitable tool: heavily slowed down instead of instant failure.
    return hardness * 5;
  }
  const speed = toolSpeed(toolDef, resourceType);
  return hardness * 1.5 / Math.max(0.001, speed);
}

async function initResourcesForChunk(cx, cy, seed, worldId) {
  const wid = normalizeWorldId(worldId);

  const existingInMemory = [...resourceState.values()].filter(
    (r) => r.chunkCx === cx && r.chunkCy === cy && r.worldId === wid
  );
  if (existingInMemory.length > 0) {
    return existingInMemory;
  }

  const chunk = chunks.loadChunk(cx, cy, seed);
  if (!chunk) return [];
  const generated = terrain.placeResources(cx, cy, seed, chunk.heightmap, chunk.biomes);

  let dbOverrides = {};
  if (wid) {
    try {
      const dbRows = await worlds.loadResourcesInChunk(wid, cx, cy);
      for (const row of dbRows) {
        const key = `${cx},${cy},${row.x},${row.y},${row.r_type}`;
        dbOverrides[key] = row;
      }
    } catch (e) {
      console.error('[DB] loadResourcesInChunk failed:', e.message);
    }
  }

  const placed = [];
  for (const r of generated) {
    const key = nodeKey(cx, cy, r);
    const hp = resourceDef(r.type).hardness;
    const override = dbOverrides[key];

    const nodeId = nextNodeId++;
    const node = {
      id: nodeId,
      type: r.type,
      x: r.x,
      y: r.y,
      z: r.z,
      remaining: override ? override.remaining : hp,
      respawnAt: override && override.respawn_at ? new Date(override.respawn_at).getTime() : null,
      chunkCx: cx,
      chunkCy: cy,
      worldId: wid,
      dbKey: key,
    };
    resourceState.set(nodeId, node);
    placed.push(node);
  }
  return placed;
}

async function harvestResource(nodeId, toolPower = 1, worldId = null) {
  const node = resourceState.get(nodeId);
  if (!node || node.remaining <= 0) return null;
  const wid = normalizeWorldId(worldId != null ? worldId : node.worldId);
  if (worldId != null && node.worldId !== wid) return null;

  // Legacy one-shot path. Cancel any active session on this node first.
  cancelHarvest(nodeId, null, 'legacy-harvest');

  node.remaining = Math.max(0, node.remaining - toolPower);

  if (node.remaining <= 0) {
    const drops = (resourceDef(node.type).drops || []).map((drop) => ({
      item: drop.item,
      qty: drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1)),
    }));

    node.respawnAt = Date.now() + 300000;
    node.remaining = 0;

    if (wid) {
      try {
        await worlds.upsertResourceNode(wid, node.type, node.x, node.y, node.z, 0, node.respawnAt);
      } catch (e) {
        console.error('[DB] upsertResourceNode (harvest) failed:', e.message);
      }
    }

    return { destroyed: true, drops: drops };
  }

  if (wid) {
    try {
      await worlds.upsertResourceNode(wid, node.type, node.x, node.y, node.z, node.remaining, null);
    } catch (e) {
      console.error('[DB] upsertResourceNode (damage) failed:', e.message);
    }
  }

  return { destroyed: false, remaining: node.remaining };
}

function getResourceNode(nodeId) {
  return resourceState.get(nodeId) || null;
}

function startHarvest(opts) {
  const o = opts || {};
  const nodeId = o.nodeId;
  const node = resourceState.get(nodeId);
  if (!node || node.remaining <= 0) return { ok: false, reason: 'not-found' };

  const wid = normalizeWorldId(o.worldId != null ? o.worldId : node.worldId);
  if (o.worldId != null && node.worldId !== wid) return { ok: false, reason: 'wrong-world' };

  const distance = (o.distance != null) ? o.distance : 9999;
  if (distance > MAX_HARVEST_DISTANCE) return { ok: false, reason: 'too-far' };

  if (activeHarvests.has(nodeId)) return { ok: false, reason: 'busy' };

  const tool = o.tool || null;
  if (!canHarvest(node.type, tool)) {
    return { ok: false, reason: 'cannot-harvest' };
  }

  const bt = breakTime(node.type, tool);
  if (!Number.isFinite(bt) || bt <= 0) {
    return { ok: false, reason: 'invalid-break-time' };
  }

  const now = o.now != null ? o.now : Date.now();
  const session = {
    nodeId: nodeId,
    playerId: o.playerId,
    wsId: o.wsId != null ? o.wsId : o.playerId,
    roomCode: o.roomCode || null,
    worldId: node.worldId,
    slotIndex: (o.slotIndex != null) ? o.slotIndex : null,
    toolItemId: tool ? tool.itemId : null,
    toolDef: tool ? tool.def : null,
    toolDurability: tool ? tool.durability : null,
    startTime: now,
    breakTime: bt,
    endTime: now + Math.round(bt * 1000),
    completed: false,
  };
  activeHarvests.set(nodeId, session);
  return { ok: true, breakTime: bt, startTime: session.startTime, endTime: session.endTime };
}

function getHarvest(nodeId) {
  return activeHarvests.get(nodeId) || null;
}

function cancelHarvest(nodeId, playerId, reason) {
  const session = activeHarvests.get(nodeId);
  if (!session) return null;
  if (playerId != null && session.playerId !== playerId) return null;
  activeHarvests.delete(nodeId);
  return { nodeId: nodeId, reason: reason || 'cancelled' };
}

function cancelAllForPlayer(playerId) {
  for (const [id, session] of [...activeHarvests.entries()]) {
    if (session.playerId === playerId) {
      activeHarvests.delete(id);
    }
  }
}

function getActiveHarvests() {
  return [...activeHarvests.values()];
}

async function completeHarvest(session, ctx) {
  const context = ctx || {};
  const node = resourceState.get(session.nodeId);
  if (!node || node.remaining <= 0) {
    activeHarvests.delete(session.nodeId);
    return { ok: false, reason: 'depleted' };
  }
  if (session.completed) {
    return { ok: false, reason: 'already-completed' };
  }
  session.completed = true;
  activeHarvests.delete(session.nodeId);

  const def = resourceDef(node.type);
  const drops = def.drops.map((drop) => ({
    item: drop.item,
    qty: drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1)),
  }));

  node.remaining = 0;
  node.respawnAt = Date.now() + 300000;

  const wid = context.worldId != null ? context.worldId : node.worldId;
  if (wid) {
    try {
      await worlds.upsertResourceNode(wid, node.type, node.x, node.y, node.z, 0, node.respawnAt);
    } catch (e) {
      console.error('[DB] upsertResourceNode (harvest complete) failed:', e.message);
    }
  }

  // Reduce tool durability.
  let toolSlot = session.slotIndex;
  let toolDurability = null;
  const inv = context.inv || null;
  if (inv && toolSlot != null) {
    const slots = (inv.bag.slots) ? inv.bag.slots : (inv.bag.getSlots ? inv.bag.getSlots() : null);
    const slot = slots && slots[toolSlot];
    if (slot && slot.itemId === session.toolItemId) {
      const itemDef = inv.catalog.get(slot.itemId);
      const maxDur = (itemDef && itemDef.data && itemDef.data.durabilityMax) || 0;
      if (maxDur > 0) {
        if (slot.durability == null) slot.durability = maxDur;
        slot.durability = Math.max(0, slot.durability - 1);
        toolDurability = slot.durability;
        if (slot.durability <= 0) {
          slots[toolSlot] = null;
          toolDurability = 0;
        }
      }
    }
  }

  return {
    ok: true,
    destroyed: true,
    drops: drops,
    toolSlot: toolSlot,
    toolDurability: toolDurability,
  };
}

async function respawnResources(worldId = null) {
  const wid = normalizeWorldId(worldId);
  const now = Date.now();
  for (const [id, node] of resourceState) {
    if (!sameWorld(node.worldId, wid)) continue;
    if (node.remaining <= 0 && node.respawnAt && now >= node.respawnAt) {
      node.remaining = resourceDef(node.type).hardness;
      node.respawnAt = null;
      const targetWorldId = wid != null ? wid : node.worldId;
      if (targetWorldId) {
        try {
          await worlds.upsertResourceNode(targetWorldId, node.type, node.x, node.y, node.z, node.remaining, null);
        } catch (e) {
          console.error('[DB] upsertResourceNode (respawn) failed:', e.message);
        }
      }
    }
  }
}

function getResourcesInChunk(cx, cy, worldId = null) {
  const wid = normalizeWorldId(worldId);
  const result = [];
  for (const [id, node] of resourceState) {
    if (node.chunkCx === cx && node.chunkCy === cy && (wid == null || node.worldId === wid)) {
      result.push(node);
    }
  }
  return result;
}

function getAllResources(worldId = null) {
  const wid = normalizeWorldId(worldId);
  if (wid == null) return [...resourceState.values()];
  return [...resourceState.values()].filter((n) => n.worldId === wid);
}

function clearResources(worldId = null) {
  const wid = normalizeWorldId(worldId);
  if (wid == null) {
    resourceState.clear();
    nextNodeId = 1;
    activeHarvests.clear();
    return;
  }
  for (const [id, node] of [...resourceState.entries()]) {
    if (node.worldId === wid) {
      resourceState.delete(id);
    }
  }
  for (const [id, session] of [...activeHarvests.entries()]) {
    if (session.worldId === wid) {
      activeHarvests.delete(id);
    }
  }
}

async function saveAllResources(worldId = null) {
  const wid = normalizeWorldId(worldId);
  for (const [id, node] of resourceState) {
    if (wid != null && node.worldId !== wid) continue;
    const targetWorldId = wid != null ? wid : node.worldId;
    if (!targetWorldId) continue;
    if (node.remaining <= 0 || node.respawnAt) {
      try {
        await worlds.upsertResourceNode(targetWorldId, node.type, node.x, node.y, node.z, node.remaining, node.respawnAt);
      } catch (e) {
        // Ignore
      }
    }
  }
}

module.exports = {
  RESOURCE_HP,
  RESOURCE_HARDNESS,
  RESOURCE_REQUIRED_TOOL,
  RESOURCE_REQUIRED_TIER,
  RESOURCE_DROPS,
  MAX_HARVEST_DISTANCE,
  canHarvest,
  toolSpeed,
  breakTime,
  resourceDef,
  initResourcesForChunk,
  harvestResource,
  getResourceNode,
  startHarvest,
  getHarvest,
  cancelHarvest,
  cancelAllForPlayer,
  getActiveHarvests,
  completeHarvest,
  respawnResources,
  getResourcesInChunk,
  getAllResources,
  clearResources,
  saveAllResources,
  nodeKey,
  normalizeWorldId,
};
