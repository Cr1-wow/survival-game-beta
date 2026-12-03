// Network layer: same host and port as the page, never a hardcoded address.
// Exposes the server's state; the game only reads it and sends input.
// Server world is now 4096x4096 units (x, y); height is z. In 3D: x, z_height, y_depth.
const Net = (() => {
  const roomCode = (new URLSearchParams(location.search).get('room') || 'LOBBY').toUpperCase();
  const state = {
    roomCode,
    myId: null,
    status: 'Connecting...',
    players: new Map(), // id -> { x, y, z, tx, ty, tz, c }
    seed: 0,
    worldSize: 4096,
    chunks: new Map(), // "cx,cy" -> { heightmap, biomes }
    resources: new Map(), // nodeId -> { type, x, y, z, remaining }
    inventory: { bag: [], size: 0, equipment: {}, wallet: 0 },
    droppedItems: new Map(), // id -> { id, itemId, qty, x, y, z }
    lootContainers: new Map(), // id -> { id, x, y, z, expiresAt }
    container: null,
    harvesting: null, // { nodeId, startTime, breakTime, progress }
    selectedSlot: 0,
    buildings: new Map(), // id -> building
    cupboards: new Map(), // id -> cupboard
    selectedBuildType: null,
    lastBuildResult: null,
    lastCraftResult: null,
    lastInventoryResult: null,
  };
  let ws = null;
  let lastSent = '';
  let reqCounter = 0;

  function nextReqId() { return 'r' + (++reqCounter); }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    ws = new WebSocket(proto + location.host);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room: roomCode }));
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'welcome') {
        state.myId = m.id;
        state.status = '';
        state.seed = m.seed || 0;
        state.worldSize = m.worldSize || 4096;
      } else if (m.t === 'full') {
        state.status = 'Room is full';
      } else if (m.t === 'state') {
        const seen = new Set();
        for (const p of m.players) {
          seen.add(p.id);
          const cur = state.players.get(p.id);
          if (cur) { cur.tx = p.x; cur.ty = p.y; cur.tz = p.z; cur.c = p.c; cur.health = (p.h != null ? p.h : cur.health); cur.dead = !!p.dead; }
          else state.players.set(p.id, { x: p.x, y: p.y, z: p.z, tx: p.x, ty: p.y, tz: p.z, c: p.c, health: (p.h != null ? p.h : 100), dead: !!p.dead });
        }
        for (const id of [...state.players.keys()]) if (!seen.has(id)) state.players.delete(id);
        // dropped items
        const seenItems = new Set();
        if (Array.isArray(m.items)) {
          for (const it of m.items) {
            seenItems.add(it.id);
            state.droppedItems.set(it.id, it);
          }
        }
        for (const id of [...state.droppedItems.keys()]) {
          if (!seenItems.has(id)) state.droppedItems.delete(id);
        }
      } else if (m.t === 'chunk') {
        state.chunks.set(m.cx + ',' + m.cy, { heightmap: m.heightmap, biomes: m.biomes });
        if (m.resources) {
          for (const r of m.resources) {
            state.resources.set(r.id, { id: r.id, type: r.type, x: r.x, y: r.y, z: r.z, remaining: r.remaining });
          }
        }
      } else if (m.t === 'chunk_unload') {
        state.chunks.delete(m.cx + ',' + m.cy);
        for (const [id, r] of state.resources) {
          const rcx = Math.floor(r.x / 64);
          const rcy = Math.floor(r.y / 64);
          if (rcx === m.cx && rcy === m.cy) state.resources.delete(id);
        }
      } else if (m.t === 'resource_update') {
        const r = state.resources.get(m.nodeId);
        if (r) r.remaining = m.remaining;
      } else if (m.t === 'harvest_result') {
        if (m.destroyed) {
          const r = state.resources.get(m.nodeId);
          if (r) r.remaining = 0;
        }
      } else if (m.t === 'inventory_state') {
        state.inventory = m.snapshot || state.inventory;
      } else if (m.t === 'inventory_result') {
        state.lastInventoryResult = m;
      } else if (m.t === 'harvest_started') {
        state.harvesting = { nodeId: m.nodeId, startTime: m.startTime || Date.now(), breakTime: m.breakTime || 1, progress: 0 };
      } else if (m.t === 'harvest_progress') {
        if (state.harvesting && state.harvesting.nodeId === m.nodeId) state.harvesting.progress = m.progress || state.harvesting.progress;
      } else if (m.t === 'harvest_complete') {
        const r = state.resources.get(m.nodeId);
        if (r) r.remaining = 0;
        state.harvesting = null;
      } else if (m.t === 'harvest_cancelled') {
        state.harvesting = null;
      } else if (m.t === 'inventory_error') {
        state.lastInventoryResult = m;
      } else if (m.t === 'container_state') {
        state.container = m;
       } else if (m.t === 'buildings_state') {
         state.buildings.clear();
         if (Array.isArray(m.buildings)) for (const b of m.buildings) state.buildings.set(b.id, b);
       } else if (m.t === 'cupboards_state') {
         state.cupboards.clear();
         if (Array.isArray(m.cupboards)) for (const c of m.cupboards) state.cupboards.set(c.id, c);
       } else if (m.t === 'building_placed') {
         if (m.building) state.buildings.set(m.building.id, m.building);
       } else if (m.t === 'cupboard_placed') {
         if (m.cupboard) state.cupboards.set(m.cupboard.id, m.cupboard);
       } else if (m.t === 'building_removed') {
         state.buildings.delete(m.id);
       } else if (m.t === 'buildings_removed') {
         if (Array.isArray(m.ids)) for (const id of m.ids) state.buildings.delete(id);
       } else if (m.t === 'cupboard_removed') {
         if (m.cupboardId) state.cupboards.delete(m.cupboardId);
       } else if (m.t === 'cupboard_auth_changed') {
         const c = state.cupboards.get(m.cupboardId);
         if (c) c.auth = m.auth;
       } else if (m.t === 'cupboard_state') {
         if (m.cupboard) state.cupboards.set(m.cupboard.id, m.cupboard);
         state.lastCupboardState = m;
         } else if (m.t === 'player_damaged') {
           const p = state.players.get(m.targetId);
           if (p) { p.health = (m.health != null ? m.health : p.health); p.dead = !!m.dead; }
         } else if (m.t === 'player_respawned') {
           const p = state.players.get(m.playerId);
           if (p) { p.x = m.x; p.y = m.y; p.z = m.z; p.tx = m.x; p.ty = m.y; p.tz = m.z; p.health = (m.health != null ? m.health : 100); p.dead = false; }
           if (m.playerId === state.myId) { /* local handled */ }
         } else if (m.t === 'loot_containers') {
           state.lootContainers.clear();
           if (Array.isArray(m.containers)) for (const c of m.containers) state.lootContainers.set(c.id, c);
         } else if (m.t === 'loot_spawned') {
           if (m.containerId) state.lootContainers.set(m.containerId, { id: m.containerId, x: m.x, y: m.y, z: m.z, expiresAt: m.expiresAt });
         } else if (m.t === 'loot_removed' || m.t === 'loot_removed_many') {
           const ids = m.ids || (m.containerId ? [m.containerId] : []);
           for (const id of ids) state.lootContainers.delete(id);
           if (state.container && state.container.containerId && ids.indexOf(state.container.containerId) >= 0) state.container = null;
        } else if (m.t === 'craft_result') {
         state.lastCraftResult = m;
       } else if (m.t === 'respawn_result') {
         state.lastRespawnResult = m;
         if (m.ok && m.x != null) {
           const p = state.players.get(state.myId);
           if (p) { p.x = m.x; p.y = m.y; p.z = m.z; p.tx = m.x; p.ty = m.y; p.tz = m.z; p.health = (m.health != null ? m.health : 100); p.dead = false; }
         }
       } else if (m.t === 'build_result') {
        state.lastBuildResult = m;
      } else if (m.t === 'item_dropped') {
        if (m.item) state.droppedItems.set(m.item.id, m.item);
      } else if (m.t === 'item_removed') {
        state.droppedItems.delete(m.id);
      }
    };
    ws.onclose = () => {
      state.status = 'Reconnecting...';
      state.myId = null;
      state.players.clear();
      state.chunks.clear();
      state.resources.clear();
      state.droppedItems.clear();
      state.buildings.clear();
      state.cupboards.clear();
      lastSent = '';
      setTimeout(connect, 1500);
    };
    ws.onerror = () => ws.close();
  }
  connect();

  function sendInput(dx, dy) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return;
    const msg = JSON.stringify({ t: 'input', dx: +dx.toFixed(2), dy: +dy.toFixed(2) });
    if (msg !== lastSent) { ws.send(msg); lastSent = msg; }
  }

  function sendHarvest(nodeId, toolPower) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return;
    ws.send(JSON.stringify({ t: 'harvest', nodeId, toolPower: toolPower || 1 }));
  }
  function sendHarvestStart(nodeId, slot) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'harvest_start', reqId, nodeId, slot: (slot == null ? null : slot) }));
    return reqId;
  }
  function sendHarvestStop(nodeId) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return;
    ws.send(JSON.stringify({ t: 'harvest_stop', nodeId }));
  }

  function sendInventoryMove(from, fromSlot, to, toSlot) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'inventory_move', reqId, from, fromSlot, to, toSlot }));
    return reqId;
  }
  function sendInventorySplit(slot, qty, toSlot) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'inventory_split', reqId, slot, qty, toSlot }));
    return reqId;
  }
  function sendInventoryDrop(slot, qty) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'inventory_drop', reqId, slot, qty: qty || 1 }));
    return reqId;
  }
  function sendInventoryPickupDrop(dropId, qty) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId, dropId, qty: qty || 1 }));
    return reqId;
  }
  function sendInventoryPickup(itemType, qty) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'inventory_pickup', reqId, itemType, qty: qty || 1 }));
    return reqId;
  }
  function sendContainerOpen(containerId) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'container_open', reqId, containerId }));
    return reqId;
  }
  function sendContainerTransfer(from, to, itemType, qty, fromContainerId, toContainerId) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'container_transfer', reqId, from, to, itemType, qty: qty || 1, fromContainerId, toContainerId }));
    return reqId;
  }

  function sendBuildPlace(type, tier, x, y, z, yaw) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'build_place', reqId, type, tier: tier || 'wood', x, y, z, yaw: yaw || 0 }));
    return reqId;
  }
  function sendBuildRemove(id) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'build_remove', reqId, id }));
    return reqId;
  }

  function sendCraft(recipeId, count, station) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'craft', reqId, recipeId, count: count || 1, station: station || 'hand' }));
    return reqId;
  }

  function sendRespawn() {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'respawn', reqId }));
    return reqId;
  }

  function sendAttack(targetId, opts) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const o = opts || {};
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'attack', reqId, targetId: (targetId != null ? targetId : null), aimX: o.aimX, aimY: o.aimY, slot: o.slot }));
    return reqId;
  }

  function smooth(dt) {
    const k = 1 - Math.exp(-14 * dt);
    for (const p of state.players.values()) {
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.z += (p.tz - p.z) * k;
    }
  }

  function sendCupboardOpen(cupboardId, x, y) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'cupboard_open', reqId, cupboardId, x, y }));
    return reqId;
  }
  function sendCupboardGrant(cupboardId, targetPlayerId, perms) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'cupboard_grant', reqId, cupboardId, targetPlayerId, perms }));
    return reqId;
  }
  function sendCupboardRevoke(cupboardId, targetPlayerId) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'cupboard_revoke', reqId, cupboardId, targetPlayerId }));
    return reqId;
  }
  function sendCupboardTransfer(cupboardId, newOwnerId) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return null;
    const reqId = nextReqId();
    ws.send(JSON.stringify({ t: 'cupboard_transfer', reqId, cupboardId, newOwnerId }));
    return reqId;
  }

  return { state, sendInput, sendHarvest, sendHarvestStart, sendHarvestStop, smooth, sendInventoryMove, sendInventorySplit, sendInventoryDrop, sendInventoryPickupDrop, sendInventoryPickup, sendContainerOpen, sendContainerTransfer, sendBuildPlace, sendBuildRemove, sendCupboardOpen, sendCupboardGrant, sendCupboardRevoke, sendCupboardTransfer, sendCraft, sendRespawn, sendAttack, nextReqId };
})();
