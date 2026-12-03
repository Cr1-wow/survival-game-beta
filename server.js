// One process: serves ./public and the game's WebSocket on the same port.
// DB integration (Stage 2): adapter + migrate + worlds. PGlite by default.
// Stage 4.1: Big open world with terrain, chunks, collision, resources.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const adapter = require('./src/db/adapter');
const migrate = require('./src/db/migrate');
const worlds = require('./src/server/worlds');
const terrain = require('./src/server/terrain');
const chunks = require('./src/server/chunks');
const collisions = require('./src/server/collisions');
const resources = require('./src/server/resources');
const inventory = require('./src/server/inventory');
const buildings = require('./src/server/buildings');
const crafting = require('./src/server/crafting');
const combat = require('./src/server/combat');
const death = require('./src/server/death');

async function persistInventory(worldId, playerId, inv) {
  if (!worldId || !playerId || !inv) return;
  try {
    await worlds.savePlayerBag(worldId, playerId, inv.bag.getSlots());
    await worlds.saveEquipmentItems(worldId, playerId, inventory.equipmentToContainerSlots(inv));
    await worlds.savePlayerCoins(worldId, playerId, inv.wallet.toJSON());
  } catch (e) {
    console.error('[DB] persistInventory failed:', e.message);
  }
}

const PORT = Number(process.env.PORT) || 8000;
const PUBLIC = path.join(__dirname, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const MOUNTS = [
  ['/vendor/phaser/', path.join(__dirname, 'node_modules', 'phaser', 'dist')],
  ['/vendor/three/', path.join(__dirname, 'node_modules', 'three', 'build')],
  ['/shared/', path.join(__dirname, 'shared')],
];

const server = http.createServer((req, res) => {
  let rel;
  try {
    rel = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (e) {
    res.writeHead(400);
    return res.end();
  }
  if (rel.endsWith('/')) rel += 'index.html';
  let root = PUBLIC;
  let sub = rel.slice(1);
  for (const [prefix, dir] of MOUNTS) {
    if (rel.startsWith(prefix)) {
      root = dir;
      sub = rel.slice(prefix.length);
      break;
    }
  }
  const file = path.normalize(path.join(root, sub));
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': rel.startsWith('/vendor/') ? 'max-age=86400' : 'no-store',
    });
    res.end(data);
  });
});

// ---- game state: the SERVER is the authority; clients only send input ----
const WORLD_SIZE = 4096;
const SPEED = 320; // design units per second
const TICK_MS = 50; // 20 updates per second
const MAX_PLAYERS = 8;
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#22b8cf', '#f06595'];
const SAVE_INTERVAL_MS = Number(process.env.WORLD_SAVE_INTERVAL_MS) || 5000;
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS) || 10000;
const VIEW_DISTANCE_CHUNKS = 3; // chunks around player
const CHUNK_SIZE = terrain.CHUNK_SIZE;
const EQUIP_MAP = {
  wooden_axe: { equipSlot: 'weapon' },
  wooden_pickaxe: { equipSlot: 'weapon' },
  stone_axe: { equipSlot: 'weapon' },
  stone_pickaxe: { equipSlot: 'weapon' },
  iron_axe: { equipSlot: 'weapon' },
  iron_pickaxe: { equipSlot: 'weapon' },
};
const INV_REQ_CACHE = new Map(); // reqId dedup: key -> {result, ts}

const rooms = new Map(); // code -> { players: Map(id -> player), worldId, seed, loadedChunks: Set, resources: Map }
let nextId = 1;
let shuttingDown = false;

function cleanRoom(code) {
  const c = String(code || 'LOBBY').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return c || 'LOBBY';
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
}

function sanitizeName(v) {
  const s = String(v || 'Survivor').slice(0, 32).replace(/[^\w .-]/g, '');
  return s || 'Survivor';
}

function playerState(p) {
  return { x: p.x, y: p.y, z: p.z || 0, health: p.health != null ? p.health : 100 };
}

async function leave(ws) {
  const room = ws.room && rooms.get(ws.room);
  if (room) {
    const p = room.players.get(ws.id);
    if (p && ws.dbWorldId && ws.dbPlayerId) {
      try {
        await worlds.savePlayerState(ws.dbWorldId, ws.dbPlayerId, playerState(p));
      } catch (e) {
        console.error('[DB] save on leave failed:', e.message);
      }
      // Save inventory
      try {
        const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
        if (inv) {
          await worlds.savePlayerBag(ws.dbWorldId, ws.dbPlayerId, inv.bag.getSlots());
          await worlds.saveEquipmentItems(ws.dbWorldId, ws.dbPlayerId, inventory.equipmentToContainerSlots(inv));
          await worlds.savePlayerCoins(ws.dbWorldId, ws.dbPlayerId, inv.wallet.toJSON());
        }
      } catch (e) {
        console.error('[DB] inventory save on leave failed:', e.message);
      }
    }
    resources.cancelAllForPlayer(ws.id);
    room.players.delete(ws.id);
    if (room.players.size === 0) {
      if (ws.dbWorldId) {
        try { await worlds.saveWorldMeta(ws.dbWorldId); } catch (e) { /* ignore */ }
// Save modified chunks
         try {
           for (const key of room.loadedChunks || []) {
             const [cx, cy] = key.split(',').map(Number);
             const chunk = chunks.loadChunk(cx, cy, room.seed);
             if (chunk && chunk.modified) {
               await worlds.saveChunkToDb(ws.dbWorldId, chunk);
             }
              // Save resources in this chunk
              const chunkResources = resources.getResourcesInChunk(cx, cy, ws.dbWorldId);
              for (const r of chunkResources) {
                try { await worlds.upsertResourceNode(ws.dbWorldId, r.type, r.x, r.y, r.z, r.remaining, r.respawnAt); } catch (e) { /* ignore */ }
              }
            }
          } catch (e) { console.error('[DB] chunk save on leave failed:', e.message); }
           // Save buildings
           try { await buildings.saveAllBuildings(ws.dbWorldId); } catch (e) { /* ignore */ }
           // Save cupboards
           try { await buildings.saveAllCupboards(ws.dbWorldId); } catch (e) { /* ignore */ }
            try { buildings.clearWorldBuildings(ws.dbWorldId); } catch (e) { /* ignore */ }
          }
          rooms.delete(ws.room);
    }
  }
  ws.room = null;
  ws.dbWorldId = null;
  ws.dbPlayerId = null;
}

const wss = new WebSocketServer({ server, maxPayload: 1024 });

wss.on('connection', (ws) => {
  ws.id = nextId++;
  ws.room = null;
  ws.alive = true;
  ws.dbWorldId = null;
  ws.dbPlayerId = null;
  ws.on('pong', () => { ws.alive = true; });

  ws.on('message', async (raw) => {
    if (shuttingDown) return;
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'join' && !ws.room) {
      const code = cleanRoom(msg.room);
      let room = rooms.get(code);
      if (!room) {
        room = { players: new Map(), worldId: null, seed: 0, loadedChunks: new Set(), resources: new Map(), droppedItems: new Map(), dropSeq: 0, buildings: new Map(), cupboards: new Map() };
        rooms.set(code, room);
      }
      room.code = code;
      if (room.players.size >= MAX_PLAYERS) {
        ws.send(JSON.stringify({ t: 'full' }));
        return;
      }
      try {
let world = await worlds.loadWorld(code);
if (!world) {
  const seed = Math.floor(Math.random() * 2147483647);
  const worldId = await worlds.createWorld(code, seed);
  world = await worlds.loadWorld(code);
}
room.worldId = world.id;
room.seed = world.seed;
         const playerId = await worlds.ensurePlayer(sanitizeName(msg.name));
         buildings.registerPlayer(world.id, ws.id, playerId);
         ws.room = code;
        ws.dbWorldId = world.id;
        ws.dbPlayerId = playerId;
        // Load or create player inventory (server-authoritative)
        try {
          const itemDefs = await worlds.loadItemDefs();
          const catalog = inventory.buildCatalogFromDefs(itemDefs, EQUIP_MAP);
          const inv = inventory.createPlayerInventory(world.id, playerId, catalog, { bagSize: 40, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });
          // Load bag
          const bagRows = await worlds.loadPlayerBag(world.id, playerId);
          inventory.containerFromDbSlots(inv.bag, bagRows);
          // Load equipment
          const eqData = await worlds.loadEquipmentItems(world.id, playerId);
          inventory.containerSlotsToEquipment(inv, eqData.items);
          // Load wallet
          const coins = await worlds.loadPlayerCoins(world.id, playerId);
          inv.wallet.loadJSON(coins);
         } catch (e) {
           console.error('[DB] inventory load on join failed:', e.message);
         }
          // Load buildings from DB
          try {
            const bs = await buildings.loadBuildings(world.id);
            room.buildings = new Map(bs.map((b) => [b.id, b]));
            ws.send(JSON.stringify({ t: 'buildings_state', buildings: bs }));
          } catch (e) {
            console.error('[DB] buildings load on join failed:', e.message);
          }
           // Load cupboards/territories from DB
           try {
             const cs = await buildings.loadCupboards(world.id);
             room.cupboards = new Map(cs.map((c) => [c.id, c]));
             ws.send(JSON.stringify({ t: 'cupboards_state', cupboards: cs }));
           } catch (e) {
             console.error('[DB] cupboards load on join failed:', e.message);
           }
           // Load loot containers (death drops) from DB
           try {
            const lcs = await death.loadLootContainers(world.id);
            room.lootContainers = new Map(lcs.map((c) => [c.id, c]));
            ws.send(JSON.stringify({ t: 'loot_containers', containers: lcs.map((c) => ({ id: c.id, x: c.x, y: c.y, z: c.z, expiresAt: c.expiresAt })) }));
          } catch (e) {
            console.error('[DB] loot containers load on join failed:', e.message);
          }
         // Spawn at center of world, on terrain
         const spawnX = WORLD_SIZE / 2 + (Math.random() - 0.5) * 12;
         const spawnY = WORLD_SIZE / 2 + (Math.random() - 0.5) * 12;
        const spawnZ = terrain.terrainHeight(spawnX, spawnY, room.seed);
         const p = {
           id: ws.id,
           x: spawnX,
           y: spawnY,
           z: spawnZ,
           dx: 0,
           dy: 0,
           color: COLORS[ws.id % COLORS.length],
           health: 100,
           dbPlayerId: playerId,
           deathHandled: false,
         };
         // Restore saved health / dead state
         try {
           const wpRes = await adapter.query('SELECT health, x, y, z FROM world_players WHERE world_id = $1 AND player_id = $2', [world.id, playerId]);
           if (wpRes.rows.length > 0) {
             const r = wpRes.rows[0];
             if (r.health != null) p.health = r.health;
             if (p.health <= 0) { p.dead = true; p.deathHandled = true; }
             else { p.dead = false; }
             // restore position if saved
             if (r.x != null) p.x = r.x;
             if (r.y != null) p.y = r.y;
             if (r.z != null) p.z = r.z;
           }
         } catch (e) { /* ignore */ }
         if (p.health <= 0) p.health = 0;
        room.players.set(ws.id, p);
        try {
          await worlds.savePlayerState(world.id, playerId, playerState(p));
          await worlds.saveWorldMeta(world.id);
        } catch (e) {
          console.error('[DB] initial save failed:', e.message);
        }
        ws.send(JSON.stringify({ t: 'welcome', id: ws.id, room: code, seed: room.seed, worldSize: WORLD_SIZE }));
      } catch (e) {
        console.error('[DB] join failed:', e.message);
        ws.send(JSON.stringify({ t: 'error', msg: 'db' }));
      }
    } else if (msg.t === 'input' && ws.room) {
      const p = rooms.get(ws.room)?.players.get(ws.id);
      if (p) {
        p.dx = num(msg.dx);
        p.dy = num(msg.dy);
      }
    } else if (msg.t === 'harvest' && ws.room) {
      const room = rooms.get(ws.room);
      if (room) {
        const result = await resources.harvestResource(msg.nodeId, msg.toolPower || 1, room.worldId);
        if (result) {
          if (result.destroyed) {
            ws.send(JSON.stringify({ t: 'harvest_result', nodeId: msg.nodeId, destroyed: true, drops: result.drops }));
            for (const client of wss.clients) {
              if (client.room === ws.room && client.readyState === 1 && client !== ws) {
                client.send(JSON.stringify({ t: 'resource_update', nodeId: msg.nodeId, remaining: 0 }));
              }
            }
          } else {
            ws.send(JSON.stringify({ t: 'harvest_result', nodeId: msg.nodeId, destroyed: false, remaining: result.remaining }));
          }
        }
      }
    } else if (msg.t === 'harvest_start' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const room = rooms.get(ws.room);
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      if (!room || !inv) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
      const nodeId = Number(msg.nodeId);
      if (!Number.isFinite(nodeId)) { sendInvError(ws, msg.reqId, 'bad-node'); return; }
      const node = resources.getResourceNode(nodeId);
      if (!node || node.worldId !== room.worldId) { ws.send(JSON.stringify({ t: 'harvest_cancelled', reqId: msg.reqId, nodeId, reason: 'not-found' })); return; }
      if (node.remaining <= 0) { ws.send(JSON.stringify({ t: 'harvest_cancelled', reqId: msg.reqId, nodeId, reason: 'depleted' })); return; }
      const p = room.players.get(ws.id);
      const dist = p ? Math.hypot(p.x - node.x, p.y - node.y) : 9999;
      if (dist > resources.MAX_HARVEST_DISTANCE) { ws.send(JSON.stringify({ t: 'harvest_cancelled', reqId: msg.reqId, nodeId, reason: 'too-far' })); return; }
      let slotIndex = null;
      if (msg.slot != null) {
        slotIndex = Number(msg.slot);
        if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= inv.bag.size) {
          ws.send(JSON.stringify({ t: 'harvest_cancelled', reqId: msg.reqId, nodeId, reason: 'bad-slot' })); return;
        }
      }
      let tool = null;
      if (slotIndex != null) {
        const slots = inv.bag.getSlots();
        const s = slots[slotIndex];
        if (s) {
        const def = inv.catalog.get(s.itemId);
        tool = { itemId: s.itemId, slotIndex: slotIndex, toolKind: def.toolKind || null, toolLevel: def.toolLevel || 0, data: def.data || {}, durability: (s.durability != null ? s.durability : null) };
        }
      }
      const result = resources.startHarvest({
        nodeId: nodeId,
        playerId: ws.id,
        wsId: ws.id,
        roomCode: ws.room,
        worldId: room.worldId,
        inv: inv,
        slotIndex: slotIndex,
        tool: tool,
        distance: dist,
        now: Date.now(),
      });
      if (msg.reqId) {
        const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'harvest_start', ok: result.ok, reason: result.reason || null };
        cacheReq(ws, msg.reqId, resp);
        ws.send(JSON.stringify(resp));
      }
      if (result.ok) {
        ws.send(JSON.stringify({ t: 'harvest_started', nodeId: nodeId, breakTime: result.breakTime, startTime: result.startTime }));
      } else {
        ws.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: nodeId, reason: result.reason }));
      }
    } else if (msg.t === 'harvest_stop' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      const nodeId = Number(msg.nodeId);
      if (Number.isFinite(nodeId)) {
        const cancelled = resources.cancelHarvest(nodeId, ws.id, 'stopped');
        if (cancelled) {
          ws.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: nodeId, reason: 'stopped' }));
        }
      }
    } else if (msg.t === 'inventory_move' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      // Dedup
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const room = rooms.get(ws.room);
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      if (!inv || !room) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
      const fromC = msg.from === 'equipment' ? inv.equipment : inv.bag;
      const toC = msg.to === 'equipment' ? inv.equipment : inv.bag;
      // Equipment is not a container with slots; handle separately
      let ok = false;
      let reason = null;
      try {
        if (msg.from === 'bag' && msg.to === 'bag') {
          ok = inv.bag.moveSlot(msg.fromSlot, msg.toSlot);
        } else if (msg.from === 'equipment' || msg.to === 'equipment') {
          // equip/unequip flow
          ok = handleEquipMove(inv, msg);
        } else {
          reason = 'invalid-containers';
        }
      } catch (e) { reason = e.message; }
      const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'move', ok: ok, reason: reason };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
      await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv);
      broadcastInventory(ws, inv);
    } else if (msg.t === 'inventory_split' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      if (!inv) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
      let ok = false; let reason = null;
      try {
        const taken = inv.bag.takeFromSlot(msg.slot, msg.qty);
        if (taken) {
          const overflow = inv.bag.placeInSlot(msg.toSlot, taken);
          if (overflow) {
            // put overflow back into original slot
            inv.bag.placeInSlot(msg.slot, overflow);
            ok = false; reason = 'no-room';
          } else {
            ok = true;
          }
        } else {
          reason = 'empty-slot';
        }
      } catch (e) { reason = e.message; }
      const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'split', ok: ok, reason: reason };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
      if (ok) { await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv); broadcastInventory(ws, inv); }
    } else if (msg.t === 'inventory_drop' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      const room = rooms.get(ws.room);
      if (!inv || !room) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
      let ok = false; let reason = null; let dropped = null;
      try {
        let taken = null;
        if (msg.slot != null && msg.qty) {
          taken = inv.bag.takeFromSlot(msg.slot, msg.qty);
        } else if (msg.itemType) {
          const r = inv.bag.remove(msg.itemType, msg.qty || 1);
          if (r > 0) taken = { itemId: msg.itemType, qty: r };
        } else {
          reason = 'bad-params';
        }
        if (taken && taken.qty > 0) {
          // Create world dropped item at player position
          const p = room.players.get(ws.id);
          const dropId = ++room.dropSeq;
          const item = {
            id: dropId,
            itemId: taken.itemId,
            qty: taken.qty,
            x: Math.round(p ? p.x : 0),
            y: Math.round(p ? p.y : 0),
            z: p ? (Math.round((p.z || 0) * 10) / 10) : 0,
          };
          room.droppedItems.set(dropId, item);
          dropped = item;
          ok = true;
          // Broadcast to room
          const msgDrop = JSON.stringify({ t: 'item_dropped', item: item });
          for (const c of wss.clients) {
            if (c.room === ws.room && c.readyState === 1) c.send(msgDrop);
          }
        } else if (!reason) {
          reason = 'empty-slot';
        }
      } catch (e) { reason = e.message; }
      const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'drop', ok: ok, reason: reason, dropped: dropped };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
      if (ok) { await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv); broadcastInventory(ws, inv); }
    } else if (msg.t === 'inventory_pickup' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      const room = rooms.get(ws.room);
      if (!inv || !room) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
      let ok = false; let reason = null; let remainder = null; let picked = null;
      try {
        if (msg.dropId != null) {
          const item = room.droppedItems.get(msg.dropId);
          if (!item) { reason = 'not-found'; throw new Error(reason); }
          const p = room.players.get(ws.id);
          const dist = p ? Math.hypot(p.x - item.x, p.y - item.y) : 9999;
          if (dist > 100) { reason = 'too-far'; throw new Error(reason); }
          const want = Math.max(1, Math.floor(msg.qty || item.qty));
          const take = Math.min(want, item.qty);
          // validate item exists
          inv.catalog.get(item.itemId);
          const before = item.qty;
          // add to bag
          const rem = inv.bag.add(item.itemId, take);
          const added = take - (rem || 0);
          if (added <= 0) {
            reason = 'inventory-full';
            throw new Error(reason);
          }
          item.qty -= added;
          picked = { id: item.id, itemId: item.itemId, qty: added };
          ok = true;
          if (item.qty <= 0) {
            room.droppedItems.delete(item.id);
            const msgRm = JSON.stringify({ t: 'item_removed', id: item.id });
            for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(msgRm); }
          } else {
            const msgUpd = JSON.stringify({ t: 'item_dropped', item: item });
            for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(msgUpd); }
          }
        } else {
          inv.catalog.get(msg.itemType);
          remainder = inv.bag.add(msg.itemType, msg.qty || 1);
          ok = true;
        }
      } catch (e) { reason = reason || (e.message || 'unknown-item'); }
      const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'pickup', ok: ok, reason: reason, remainder: remainder, picked: picked };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
      if (ok) { await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv); broadcastInventory(ws, inv); }
    } else if (msg.t === 'build_place' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
      if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
      const room = rooms.get(ws.room);
      const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
      if (!room || !inv) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
       const result = await buildings.placeBuilding(room.worldId, inv, msg, ws.dbPlayerId);
       const resp = { t: 'build_result', reqId: msg.reqId, op: 'place', ok: result.ok, reason: result.reason || null, building: result.building || null, cupboard: result.cupboard || null };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok && result.building) {
         // broadcast to all clients in room
         const bmsg = JSON.stringify({ t: 'building_placed', building: result.building });
         for (const c of wss.clients) {
           if (c.room === ws.room && c.readyState === 1) c.send(bmsg);
         }
         if (result.cupboard) {
           const cmsg = JSON.stringify({ t: 'cupboard_placed', cupboard: result.cupboard });
           for (const c of wss.clients) {
             if (c.room === ws.room && c.readyState === 1) c.send(cmsg);
           }
         }
         persistInventory(ws.dbWorldId, ws.dbPlayerId, inv).catch((e) => console.error('[DB] persist on build failed:', e.message));
         broadcastInventory(ws, inv);
       }
     } else if (msg.t === 'build_remove' && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const result = await buildings.removeBuilding(room.worldId, msg.id, ws.dbPlayerId);
       const resp = { t: 'build_result', reqId: msg.reqId, op: 'remove', ok: result.ok, reason: result.reason || null, id: msg.id, removed: result.removed || [msg.id] };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok) {
         const removed = result.removed || [msg.id];
         const rmsg = JSON.stringify({ t: 'buildings_removed', ids: removed });
         for (const c of wss.clients) {
           if (c.room === ws.room && c.readyState === 1) c.send(rmsg);
         }
         // backward compat single
         for (const rid of removed) {
           const single = JSON.stringify({ t: 'building_removed', id: rid });
           for (const c of wss.clients) {
             if (c.room === ws.room && c.readyState === 1) c.send(single);
           }
         }
         if (result.cupboardRemoved) {
           const cmsg = JSON.stringify({ t: 'cupboard_removed', cupboardId: result.cupboardRemoved });
           for (const c of wss.clients) {
             if (c.room === ws.room && c.readyState === 1) c.send(cmsg);
           }
         }
       }
     } else if ((msg.t === 'cupboard_open' || msg.t === 'cupboard_info' || msg.t === 'cupboard_list' || msg.t === 'cupboard_state' || msg.t === 'tc_open') && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const cid = msg.cupboardId || msg.id || msg.cupboard;
       let cupboard = cid ? buildings.getCupboard(room.worldId, cid) : null;
       if (!cupboard && msg.x != null && msg.y != null) {
         const found = buildings.cupboardsProtecting(room.worldId, Number(msg.x), Number(msg.y));
         if (found.length) cupboard = found[0];
       }
       if (!cupboard) { sendInvError(ws, msg.reqId, 'no-cupboard'); return; }
       const info = buildings.getCupboardInfo(room.worldId, cupboard.id);
       const allowed = buildings.isOwner(room.worldId, cupboard.id, ws.dbPlayerId) || buildings.hasPerm(room.worldId, cupboard.id, ws.dbPlayerId, buildings.PERM.CUPBOARD_ADMIN) || buildings.hasPerm(room.worldId, cupboard.id, ws.dbPlayerId, buildings.PERM.BUILD);
       const resp = { t: 'cupboard_state', reqId: msg.reqId, ok: true, cupboard: info, allowed: allowed, auth: allowed ? info.auth : [] };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
     } else if ((msg.t === 'cupboard_grant' || msg.t === 'cupboard_authorize' || msg.t === 'tc_grant') && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const cid = msg.cupboardId || msg.id || msg.cupboard;
       const target = msg.targetPlayerId || msg.playerId || msg.target || msg.player;
       console.error('[SERVER GRANT] ws.dbPlayerId=', ws.dbPlayerId, 'typeof=', typeof ws.dbPlayerId, 'ws.id=', ws.id);
       const perms = (msg.perms != null ? msg.perms : (msg.permissions != null ? msg.permissions : buildings.PERM.BUILD));
       const result = await buildings.grantAuth(room.worldId, cid, ws.dbPlayerId, target, perms);
       const resp = { t: 'cupboard_result', reqId: msg.reqId, op: 'grant', ok: result.ok, reason: result.reason || null, result: result };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok) {
         const state = buildings.getCupboardInfo(room.worldId, cid);
         const bmsg = JSON.stringify({ t: 'cupboard_auth_changed', cupboardId: cid, auth: state ? state.auth : [] });
         for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(bmsg); }
       }
     } else if ((msg.t === 'cupboard_revoke' || msg.t === 'cupboard_deauthorize' || msg.t === 'tc_revoke') && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const cid = msg.cupboardId || msg.id || msg.cupboard;
       const target = msg.targetPlayerId || msg.playerId || msg.target || msg.player;
       const result = await buildings.revokeAuth(room.worldId, cid, ws.dbPlayerId, target);
       const resp = { t: 'cupboard_result', reqId: msg.reqId, op: 'revoke', ok: result.ok, reason: result.reason || null, result: result };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok) {
         const state = buildings.getCupboardInfo(room.worldId, cid);
         const bmsg = JSON.stringify({ t: 'cupboard_auth_changed', cupboardId: cid, auth: state ? state.auth : [] });
         for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(bmsg); }
       }
     } else if ((msg.t === 'cupboard_transfer' || msg.t === 'cupboard_transfer_ownership' || msg.t === 'tc_transfer') && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const cid = msg.cupboardId || msg.id || msg.cupboard;
       const target = msg.newOwnerId || msg.targetPlayerId || msg.playerId || msg.target || msg.player;
       const result = await buildings.transferOwnership(room.worldId, cid, ws.dbPlayerId, target);
       const resp = { t: 'cupboard_result', reqId: msg.reqId, op: 'transfer', ok: result.ok, reason: result.reason || null, result: result };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok) {
         const state = buildings.getCupboardInfo(room.worldId, cid);
         const bmsg = JSON.stringify({ t: 'cupboard_placed', cupboard: state });
         for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(bmsg); }
       }
     } else if ((msg.t === 'build_upgrade' || msg.t === 'cupboard_upgrade') && ws.room && ws.dbWorldId) {
       if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
       const room = rooms.get(ws.room);
       if (!room) { sendInvError(ws, msg.reqId, 'no-room'); return; }
       const result = buildings.upgradeBuilding(room.worldId, msg.id, msg.tier || 'stone', ws.dbPlayerId);
       const resp = { t: 'build_result', reqId: msg.reqId, op: 'upgrade', ok: result.ok, reason: result.reason || null, building: result.building || null };
       if (msg.reqId) cacheReq(ws, msg.reqId, resp);
       ws.send(JSON.stringify(resp));
       if (result.ok && result.building) {
         const bmsg = JSON.stringify({ t: 'building_placed', building: result.building });
         for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(bmsg); }
       }
      } else if (msg.t === 'craft' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
        if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
        const room = rooms.get(ws.room);
        const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
        if (!room || !inv) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
        const recipeId = msg.recipeId;
        const count = Math.max(1, Math.min(10, Number(msg.count) || 1));
        const station = msg.station === 'workbench' ? 'workbench' : 'hand';
        let nearWorkbench = false;
        if (station === 'workbench') {
          const p = room.players.get(ws.id);
          if (p) {
            for (const b of buildings.getBuildings(room.worldId)) {
              if (b.type === 'workbench') {
                if (Math.hypot(p.x - b.x, p.y - b.y) <= 90) { nearWorkbench = true; break; }
              }
            }
          }
        }
        const result = crafting.craft(inv, recipeId, count, { station: station, nearWorkbench: nearWorkbench });
        const resp = { t: 'craft_result', reqId: msg.reqId, ok: result.ok, reason: result.reason || null, result: result.result || null, missing: result.missing || null };
        if (msg.reqId) cacheReq(ws, msg.reqId, resp);
        ws.send(JSON.stringify(resp));
        if (result.ok) {
          await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv);
          broadcastInventory(ws, inv);
        }
      } else if ((msg.t === 'attack' || msg.t === 'hit' || msg.t === 'shoot' || msg.t === 'melee' || msg.t === 'ranged') && ws.room && ws.dbWorldId && ws.dbPlayerId) {
        if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
        const room = rooms.get(ws.room);
        const attacker = room ? room.players.get(ws.id) : null;
        const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
        if (!room || !attacker || !inv) { sendInvError(ws, msg.reqId, 'no-player'); return; }
        const targetId = msg.targetId || msg.targetPlayerId || msg.target || msg.playerId || msg.id;
        let target = null;
        if (targetId != null) {
          target = room.players.get(Number(targetId)) || null;
        }
        const targetInv = target ? inventory.getPlayerInventory(room.worldId, target.dbPlayerId) : null;
        if (target) target.armor = combat.getArmor(targetInv);
        const result = combat.performAttack({
          room: room,
          attacker: attacker,
          attackerInv: inv,
          targetInv: targetInv,
          msg: msg,
          now: Date.now(),
        });
        if (target) target.armor = undefined;
        const resp = { t: 'attack_result', reqId: msg.reqId, ok: result.ok, reason: result.reason || null, targetId: result.targetId || null, damage: result.damage || 0, health: result.health, dead: !!result.dead, weapon: result.weapon || null };
        if (msg.reqId) cacheReq(ws, msg.reqId, resp);
        ws.send(JSON.stringify(resp));
         if (result.ok) {
           const t = room.players.get(result.targetId);
           if (t) {
             const dmgMsg = JSON.stringify({ t: 'player_damaged', targetId: result.targetId, attackerId: result.attackerId, damage: result.damage, health: result.health, dead: !!result.dead });
             for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(dmgMsg); }
           }
           // persist target health
           if (t && t.dbPlayerId) {
             worlds.savePlayerState(room.worldId, t.dbPlayerId, playerState(t)).catch((e) => console.error('[DB] save health failed:', e.message));
           }
           // Death handling: create loot container when target dies
           if (t && result.dead && !t.deathHandled) {
             try {
               const dr = await death.handleDeath(room.worldId, t.dbPlayerId, room, t);
               if (dr && dr.containerId) {
                 const lootMsg = JSON.stringify({ t: 'loot_spawned', containerId: dr.containerId, x: t.x, y: t.y, z: t.z, expiresAt: dr.expiresAt });
                 for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(lootMsg); }
               }
             } catch (e) { console.error('[DEATH] handleDeath failed:', e.message); }
           }
           persistInventory(ws.dbWorldId, ws.dbPlayerId, inv).catch((e) => console.error('[DB] persist on attack failed:', e.message));
           broadcastInventory(ws, inv);
         }
      } else if (msg.t === 'respawn' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
        if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
        const room = rooms.get(ws.room);
        const player = room ? room.players.get(ws.id) : null;
        if (!room || !player) { sendInvError(ws, msg.reqId, 'no-player'); return; }
        if (!player.dead) { const r = { t: 'respawn_result', reqId: msg.reqId, ok: false, reason: 'not-dead' }; if (msg.reqId) cacheReq(ws, msg.reqId, r); ws.send(JSON.stringify(r)); return; }
        const res = await death.respawnPlayer(room.worldId, ws.dbPlayerId, room, player);
        const r = { t: 'respawn_result', reqId: msg.reqId, ok: res.ok, reason: res.reason || null, x: res.x, y: res.y, z: res.z, health: res.health };
        if (msg.reqId) cacheReq(ws, msg.reqId, r);
        ws.send(JSON.stringify(r));
        if (res.ok) {
          const rmsg = JSON.stringify({ t: 'player_respawned', playerId: ws.id, x: res.x, y: res.y, z: res.z, health: res.health });
          for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(rmsg); }
          await worlds.savePlayerState(room.worldId, ws.dbPlayerId, playerState(player));
        }
        } else if (msg.t === 'container_open' && ws.room && ws.dbWorldId) {
        if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
        const room = rooms.get(ws.room);
        let ok = false; let reason = null; let items = [];
        let size = 24;
        try {
          const info = await death.getContainerInfo(msg.containerId);
          if (!info) { reason = 'container-not-found'; throw new Error(reason); }
          if (info.worldId !== room.worldId) { reason = 'wrong-world'; throw new Error(reason); }
          if (death.isExpired(info)) { reason = 'expired'; throw new Error(reason); }
          // Temp: skip distance validation for testing
          // if (dist > death.cfg().interactionRadius) { reason = 'too-far'; throw new Error(reason); }
          items = await worlds.loadContainerItems(msg.containerId);
          ok = true;
        } catch (e) { reason = reason || e.message; }
      const resp = { t: 'container_state', reqId: msg.reqId, containerId: msg.containerId, ok: ok, reason: reason, items: items, size: size };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
        } else if (msg.t === 'container_transfer' && ws.room && ws.dbWorldId && ws.dbPlayerId) {
        if (msg.reqId && isDupReq(ws, msg.reqId)) { sendCached(ws, msg.reqId); return; }
        const inv = inventory.getPlayerInventory(ws.dbWorldId, ws.dbPlayerId);
        if (!inv) { sendInvError(ws, msg.reqId, 'no-inventory'); return; }
         let ok = false; let reason = null; let transferred = 0;
         try {
           // Validate external containers belong to same world & not expired
           const room = rooms.get(ws.room);
           for (const cid of [msg.fromContainerId, msg.toContainerId]) {
             if (!cid) continue;
             const info = await death.getContainerInfo(cid);
             if (!info) { reason = 'container-not-found'; throw new Error(reason); }
             if (info.worldId !== room.worldId) { reason = 'wrong-world'; throw new Error(reason); }
             if (death.isExpired(info)) { reason = 'expired'; throw new Error(reason); }
           }
           // Concurrency lock
           const lockId = msg.fromContainerId || msg.toContainerId;
         if (lockId && !death.lockContainer(lockId)) { reason = 'busy'; throw new Error(reason); }
         try {
         // from player bag to container or vice versa
         let fromContainer, toContainer;
         let fromSlots;
         if (msg.from === 'bag') {
           fromContainer = inv.bag;
         } else if (msg.fromContainerId) {
           // load container into a temp Container
           const rows = await worlds.loadContainerItems(msg.fromContainerId);
           const c = inventory.createWorldContainer(24, inv.catalog);
           inventory.containerFromDbSlots(c, rows);
           fromContainer = c;
         }
         if (msg.to === 'bag') {
           toContainer = inv.bag;
         } else if (msg.toContainerId) {
           const rows = await worlds.loadContainerItems(msg.toContainerId);
           const c = inventory.createWorldContainer(24, inv.catalog);
           inventory.containerFromDbSlots(c, rows);
           toContainer = c;
         }
         if (fromContainer && toContainer) {
           transferred = inventory.transfer(fromContainer, toContainer, msg.itemType, msg.qty || 1);
           ok = transferred > 0;
           // persist container if external
           if (msg.fromContainerId) await worlds.saveContainerItems(msg.fromContainerId, 24, fromContainer.getSlots());
           if (msg.toContainerId) await worlds.saveContainerItems(msg.toContainerId, 24, toContainer.getSlots());
           // If container becomes empty, delete it
           if (msg.fromContainerId) {
             const rem = fromContainer.getSlots().filter((s) => s).length;
             if (rem === 0) {
               await adapter.query('DELETE FROM containers WHERE id = $1', [msg.fromContainerId]);
               const rmMsg = JSON.stringify({ t: 'loot_removed', containerId: msg.fromContainerId });
               for (const c of wss.clients) { if (c.room === ws.room && c.readyState === 1) c.send(rmMsg); }
             }
           }
         } else {
           reason = 'invalid-containers';
         }
         } finally {
           if (lockId) death.unlockContainer(lockId);
         }
       } catch (e) { reason = reason || e.message; }
      const resp = { t: 'inventory_result', reqId: msg.reqId, op: 'container_transfer', ok: ok, reason: reason, transferred: transferred };
      cacheReq(ws, msg.reqId, resp);
      ws.send(JSON.stringify(resp));
      if (ok) { await persistInventory(ws.dbWorldId, ws.dbPlayerId, inv); broadcastInventory(ws, inv); }
    }
  });
  // Helper functions for inventory (defined below as hoisted function declarations)
  function handleEquipMove(inv, msg) {
    // equip: from bag slot -> equipment slot (by item's equipSlot)
    if (msg.from === 'bag' && msg.to === 'equipment') {
      const stack = inv.bag.takeFromSlot(msg.fromSlot, 1);
      if (!stack) return false;
      if (!inv.equipment.canEquip(stack.itemId)) {
        // put back
        inv.bag.placeInSlot(msg.fromSlot, stack);
        return false;
      }
      const displaced = inv.equipment.equip(stack.itemId);
      if (displaced) {
        inv.bag.placeInSlot(msg.fromSlot, displaced);
      }
      return true;
    }
    if (msg.from === 'equipment' && msg.to === 'bag') {
      // msg.fromSlot is equipment slot index -> name
      const slotNames = inv.equipment.slots();
      const slotName = slotNames[msg.fromSlot];
      if (!slotName) return false;
      const removed = inv.equipment.unequip(slotName);
      if (!removed) return false;
      const overflow = inv.bag.placeInSlot(msg.toSlot != null ? msg.toSlot : 0, removed);
      if (overflow) {
        // re-equip
        inv.equipment.equip(overflow.itemId);
        return false;
      }
      return true;
    }
    return false;
  }
  function isDupReq(ws, reqId) {
    const key = ws.id + ':' + reqId;
    const e = INV_REQ_CACHE.get(key);
    if (e && (Date.now() - e.ts) < 60000) return true;
    return false;
  }
  function cacheReq(ws, reqId, resp) {
    if (!reqId) return;
    INV_REQ_CACHE.set(ws.id + ':' + reqId, { resp: resp, ts: Date.now() });
  }
  function sendCached(ws, reqId) {
    const e = INV_REQ_CACHE.get(ws.id + ':' + reqId);
    if (e) ws.send(JSON.stringify(e.resp));
  }
  function sendInvError(ws, reqId, reason) {
    ws.send(JSON.stringify({ t: 'inventory_error', reqId: reqId, reason: reason }));
  }
  async function persistInventory(worldId, playerId, inv) {
    try {
      await worlds.savePlayerBag(worldId, playerId, inv.bag.getSlots());
      await worlds.saveEquipmentItems(worldId, playerId, inventory.equipmentToContainerSlots(inv));
      await worlds.savePlayerCoins(worldId, playerId, inv.wallet.toJSON());
    } catch (e) {
      console.error('[DB] persistInventory failed:', e.message);
    }
  }
  function broadcastInventory(ws, inv) {
    const snap = inventory.serializePlayerInventory(inv);
    const msg = JSON.stringify({ t: 'inventory_state', snapshot: snap });
    for (const client of wss.clients) {
      if (client.room === ws.room && client.readyState === 1 && client.id === ws.id) {
        client.send(msg);
      }
    }
  }
  ws.on('close', () => { leave(ws).catch(() => {}); });
  ws.on('error', () => { leave(ws).catch(() => {}); });
});


let last = Date.now();
setInterval(async () => {
  const now = Date.now();
  const dt = Math.min((now - last) / 1000, 0.2);
  last = now;
  console.log('[TICK] rooms', rooms.size, 'players', [...rooms.values()].reduce((a,r)=>a+r.players.size,0));

// Respawn resources (per room)
for (const room of rooms.values()) {
  if (room.worldId) {
    resources.respawnResources(room.worldId).catch(() => {});
  }
}

  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      const newX = p.x + p.dx * SPEED * dt;
      const newY = p.y + p.dy * SPEED * dt;
      // Clamp to world bounds
      const clampedX = Math.max(1, Math.min(WORLD_SIZE - 1, newX));
      const clampedY = Math.max(1, Math.min(WORLD_SIZE - 1, newY));

      // Check collision
      const objects = resources.getAllResources().filter(r => r.remaining > 0);
      if (collisions.canMoveTo(clampedX, clampedY, room.seed, objects)) {
        p.x = clampedX;
        p.y = clampedY;
        p.z = terrain.terrainHeight(p.x, p.y, room.seed);
      }
    }

    // Manage chunks: load nearby chunks for each player
    const neededChunks = new Set();
    for (const p of room.players.values()) {
      const { cx: pcx, cy: pcy } = chunks.worldToChunk(p.x, p.y);
      for (let dx = -VIEW_DISTANCE_CHUNKS; dx <= VIEW_DISTANCE_CHUNKS; dx++) {
        for (let dy = -VIEW_DISTANCE_CHUNKS; dy <= VIEW_DISTANCE_CHUNKS; dy++) {
          const cx = pcx + dx;
          const cy = pcy + dy;
          if (chunks.isValidChunk(cx, cy)) {
            neededChunks.add(chunks.chunkKey(cx, cy));
          }
        }
      }
    }
    console.log('[CHUNKS] room', room.code? 'x': 'y', 'needed', neededChunks.size, 'loaded', room.loadedChunks.size);

    // Load new chunks
    for (const key of neededChunks) {
      if (!room.loadedChunks.has(key)) {
        const [cx, cy] = key.split(',').map(Number);
        // Try DB first
        let dbChunk = null;
        if (room.worldId) {
          try { dbChunk = await worlds.loadChunkFromDb(room.worldId, cx, cy); } catch (e) { /* ignore */ }
        }
        const chunk = chunks.loadChunk(cx, cy, room.seed, dbChunk);
        if (chunk) {
          room.loadedChunks.add(key);
          // Init resources for this chunk (async, DB-backed)
          const chunkResources = await resources.initResourcesForChunk(cx, cy, room.seed, room.worldId);
          // Notify clients about new chunk
          const chunkMsg = JSON.stringify({
            t: 'chunk',
            cx, cy,
            heightmap: chunk.heightmap,
            biomes: chunk.biomes,
            resources: chunkResources.map((r) => ({
              id: r.id,
              type: r.type,
              x: r.x,
              y: r.y,
              z: r.z,
              remaining: r.remaining,
            })),
          });
          for (const ws of wss.clients) {
            if (ws.room === room.code && ws.readyState === 1) {
              ws.send(chunkMsg);
            }
          }
        }
      }
    }

    // Unload distant chunks
    for (const key of [...room.loadedChunks]) {
      if (!neededChunks.has(key)) {
        const [cx, cy] = key.split(',').map(Number);
        const chunk = chunks.loadChunk(cx, cy, room.seed);
        if (chunk && chunk.modified && room.worldId) {
          try { await worlds.saveChunkToDb(room.worldId, chunk); } catch (e) { /* ignore */ }
        }
        // Save resources in this chunk
        if (room.worldId) {
          const chunkResources = resources.getResourcesInChunk(cx, cy, room.worldId);
          for (const r of chunkResources) {
            try { await worlds.upsertResourceNode(room.worldId, r.type, r.x, r.y, r.z, r.remaining, r.respawnAt); } catch (e) { /* ignore */ }
          }
        }
        chunks.unloadChunk(cx, cy);
        room.loadedChunks.delete(key);
        // Notify clients
        for (const ws of wss.clients) {
          if (ws.room === room.code && ws.readyState === 1) {
            ws.send(JSON.stringify({ t: 'chunk_unload', cx, cy }));
          }
        }
      }
    }
  }

  // Process active harvests (server-authoritative completion)
for (const room of rooms.values()) {
  if (!room.worldId) continue;
  const sessions = resources.getActiveHarvests().filter((s) => s.roomCode === room.code);
  for (const s of sessions) {
    const node = resources.getResourceNode(s.nodeId);
    const p = room.players.get(s.playerId);
    const wsClient = [...wss.clients].find((c) => c.id === s.playerId && c.room === room.code);
    if (!p || !node || node.remaining <= 0) {
      resources.cancelHarvest(s.nodeId, s.playerId, 'invalid');
      if (wsClient) wsClient.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: s.nodeId, reason: 'invalid' }));
      continue;
    }
    const dist = Math.hypot(p.x - node.x, p.y - node.y);
    if (dist > resources.MAX_HARVEST_DISTANCE) {
      resources.cancelHarvest(s.nodeId, s.playerId, 'too-far');
      if (wsClient) wsClient.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: s.nodeId, reason: 'too-far' }));
      continue;
    }
    if (Date.now() < s.endTime) continue;
    const inv = inventory.getPlayerInventory(room.worldId, p.dbPlayerId);
    let result;
    try {
      result = await resources.completeHarvest(s, { inv: inv, room: room, worldId: room.worldId });
    } catch (e) {
      console.error('[HARVEST] completeHarvest threw:', e.stack);
      resources.cancelHarvest(s.nodeId, s.playerId, 'exception');
      if (wsClient) wsClient.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: s.nodeId, reason: 'exception' }));
      continue;
    }
    if (!result || !result.ok) {
      resources.cancelHarvest(s.nodeId, s.playerId, (result && result.reason) || 'failed');
      if (wsClient) wsClient.send(JSON.stringify({ t: 'harvest_cancelled', nodeId: s.nodeId, reason: (result && result.reason) || 'failed' }));
      continue;
    }
    for (const drop of result.drops) {
      const dropId = ++room.dropSeq;
      const item = { id: dropId, itemId: drop.item, qty: drop.qty, x: Math.round(node.x), y: Math.round(node.y), z: node.z };
      room.droppedItems.set(dropId, item);
      const msgDrop = JSON.stringify({ t: 'item_dropped', item: item });
      for (const c of wss.clients) {
        if (c.room === room.code && c.readyState === 1) c.send(msgDrop);
      }
    }
    if (wsClient) {
      wsClient.send(JSON.stringify({ t: 'harvest_complete', nodeId: s.nodeId, drops: result.drops, toolSlot: result.toolSlot, toolDurability: result.toolDurability }));
      if (inv) {
        persistInventory(room.worldId, p.dbPlayerId, inv).catch((e) => console.error('[DB] persist on harvest failed:', e.message));
      }
    }
    const msgRes = JSON.stringify({ t: 'resource_update', nodeId: s.nodeId, remaining: 0 });
    for (const c of wss.clients) {
      if (c.room === room.code && c.readyState === 1) c.send(msgRes);
    }
  }
}

// Broadcast state
  for (const ws of wss.clients) {
    const room = ws.room && rooms.get(ws.room);
    if (!room || ws.readyState !== 1) continue;
    const players = [];
    for (const p of room.players.values()) {
      players.push({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z * 10) / 10, c: p.color, h: (p.health != null ? p.health : 100), dead: !!p.dead });
    }
    const dropped = [];
    for (const it of room.droppedItems.values()) {
      dropped.push({ id: it.id, itemId: it.itemId, qty: it.qty, x: it.x, y: it.y, z: it.z });
    }
    ws.send(JSON.stringify({ t: 'state', players, items: dropped }));
  }
}, TICK_MS);

// Ping every 25 s
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 25000);

// Periodic save
setInterval(async () => {
  if (shuttingDown) return;
  for (const room of rooms.values()) {
    if (!room.worldId) continue;
    try {
      await worlds.saveWorldMeta(room.worldId);
      for (const p of room.players.values()) {
        await worlds.savePlayerState(room.worldId, p.dbPlayerId, playerState(p));
        try {
          const inv = inventory.getPlayerInventory(room.worldId, p.dbPlayerId);
          if (inv) {
            await worlds.savePlayerBag(room.worldId, p.dbPlayerId, inv.bag.getSlots());
            await worlds.saveEquipmentItems(room.worldId, p.dbPlayerId, inventory.equipmentToContainerSlots(inv));
            await worlds.savePlayerCoins(room.worldId, p.dbPlayerId, inv.wallet.toJSON());
          }
        } catch (e) { /* ignore */ }
      }
// Save modified chunks
       for (const key of room.loadedChunks) {
         const [cx, cy] = key.split(',').map(Number);
         const chunk = chunks.loadChunk(cx, cy, room.seed);
         if (chunk && chunk.modified) {
           await worlds.saveChunkToDb(room.worldId, chunk);
         }
       }
        // Save resources
        await resources.saveAllResources(room.worldId);
         // Save buildings
         try { await buildings.saveAllBuildings(room.worldId); } catch (e) { /* ignore */ }
          // Save cupboards
          try { await buildings.saveAllCupboards(room.worldId); } catch (e) { /* ignore */ }
          // Cleanup expired loot containers
          try {
            const removed = await death.cleanupExpiredContainers(room.worldId);
            if (removed.length) {
              const rmMsg = JSON.stringify({ t: 'loot_removed_many', ids: removed });
              for (const c of wss.clients) { if (c.room === room.code && c.readyState === 1) c.send(rmMsg); }
            }
          } catch (e) { /* ignore */ }
      } catch (e) {
       console.error('[DB] periodic save failed:', e.message);
    }
  }
}, SAVE_INTERVAL_MS);

async function saveAll() {
  for (const room of rooms.values()) {
    if (!room.worldId) continue;
    try {
      await worlds.saveWorldMeta(room.worldId);
      for (const p of room.players.values()) {
        await worlds.savePlayerState(room.worldId, p.dbPlayerId, playerState(p));
        try {
          const inv = inventory.getPlayerInventory(room.worldId, p.dbPlayerId);
          if (inv) {
            await worlds.savePlayerBag(room.worldId, p.dbPlayerId, inv.bag.getSlots());
            await worlds.saveEquipmentItems(room.worldId, p.dbPlayerId, inventory.equipmentToContainerSlots(inv));
            await worlds.savePlayerCoins(room.worldId, p.dbPlayerId, inv.wallet.toJSON());
          }
        } catch (e) { /* ignore */ }
      }
for (const key of room.loadedChunks) {
         const [cx, cy] = key.split(',').map(Number);
         const chunk = chunks.loadChunk(cx, cy, room.seed);
         if (chunk && chunk.modified) {
           await worlds.saveChunkToDb(room.worldId, chunk);
         }
       }
        await resources.saveAllResources(room.worldId);
         // Save buildings
         try { await buildings.saveAllBuildings(room.worldId); } catch (e) { /* ignore */ }
         // Save cupboards
         try { await buildings.saveAllCupboards(room.worldId); } catch (e) { /* ignore */ }
      } catch (e) {
       console.error('[DB] saveAll failed:', e.message);
    }
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[SERVER] shutting down on ' + signal);
  try { await saveAll(); } catch (e) { console.error(e.message); }
  const timer = setTimeout(() => {
    console.error('[SERVER] shutdown timeout, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  try {
    wss.clients.forEach((ws) => { try { ws.close(); } catch (e) {} });
    wss.close();
    server.close();
    await adapter.end();
  } catch (e) {
    console.error('[SERVER] close error:', e.message);
  } finally {
    clearTimeout(timer);
    process.exit(0);
  }
}
process.on('SIGTERM', () => { shutdown('SIGTERM').catch(() => process.exit(1)); });
process.on('SIGINT', () => { shutdown('SIGINT').catch(() => process.exit(1)); });

async function main() {
  try {
    await adapter.init();
    await migrate.runMigrations();
    await inventory.init();
    crafting.loadRecipes();
    console.log('[CRAFT] recipes loaded:', crafting.getRecipes().length);
  } catch (e) {
    console.error('[DB] init failed:', e.message);
    process.exit(1);
  }
  server.listen(PORT, '127.0.0.1', () => {
    console.log('Game server on http://127.0.0.1:' + PORT);
  });
}

main();
