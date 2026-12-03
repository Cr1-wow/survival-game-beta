'use strict';

const engine = require('../../shared/building-engine');
const adapter = require('../db/adapter');

// In-memory state per world
const _buildings = new Map(); // worldId -> Map(id -> building)
const _cupboards = new Map(); // worldId -> Map(id -> cupboard)
const _auth = new Map(); // worldId -> Map(cupboardId -> Map(playerId -> {perms,isOwner}))
const _players = new Map(); // worldId -> Map(connId -> dbPlayerId)

function worldKey(wid) { return wid; }

function buildingsMap(wid) { if (!_buildings.has(wid)) _buildings.set(wid, new Map()); return _buildings.get(wid); }
function cupboardsMap(wid) { if (!_cupboards.has(wid)) _cupboards.set(wid, new Map()); return _cupboards.get(wid); }
function authMap(wid) { if (!_auth.has(wid)) _auth.set(wid, new Map()); return _auth.get(wid); }
function playersMap(wid) { if (!_players.has(wid)) _players.set(wid, new Map()); return _players.get(wid); }

function getWorldBuildings(worldId) { return buildingsMap(worldId); }

function clearWorldBuildings(worldId) {
  _buildings.delete(worldId);
  _cupboards.delete(worldId);
  _auth.delete(worldId);
  _players.delete(worldId);
}

// Cost lookup (wood)
function costFor(type, tier) {
  const c = engine.pieceCost(type, tier);
  return c || { wood: 5 };
}

// Permission bits
const PERM = {
  BUILD: 1,
  UPGRADE: 2,
  DEMOLISH: 4,
  CUPBOARD_ADMIN: 8,
};
const PERM_ALL = 15; // BUILD|UPGRADE|DEMOLISH|CUPBOARD_ADMIN
const TC_RADIUS = 16;

function resolvePlayerId(worldId, raw) {
  if (raw == null) return null;
  const m = playersMap(worldId);
  if (m.has(raw)) return m.get(raw);
  return raw;
}

function registerPlayer(worldId, connId, dbPlayerId) {
  if (connId == null) return;
  playersMap(worldId).set(connId, dbPlayerId);
}

function authForCupboard(worldId, cid) {
  const m = authMap(worldId);
  if (!m.has(cid)) m.set(cid, new Map());
  return m.get(cid);
}

function toDbRow(worldId, b) {
  return {
    id: b.id, world_id: worldId, b_type: b.type, tier: b.tier,
    x: b.x, y: b.y, z: b.z, yaw: b.yaw, hp: b.hp, max_hp: b.maxHp,
    owner_id: b.ownerId != null ? b.ownerId : null,
  };
}

async function loadBuildings(worldId) {
  const res = await adapter.query('SELECT * FROM buildings WHERE world_id = $1', [worldId]);
  const m = getWorldBuildings(worldId);
  m.clear();
  for (const r of res.rows) {
    const b = {
      id: r.id,
      type: r.b_type,
      tier: r.tier,
      x: Number(r.x),
      y: Number(r.y),
      z: Number(r.z),
      yaw: Number(r.yaw),
      hp: Number(r.hp),
      maxHp: Number(r.max_hp),
      ownerId: r.owner_id != null ? r.owner_id : null,
    };
    m.set(b.id, b);
  }
  return [...m.values()];
}

async function saveBuilding(worldId, b) {
  await adapter.query(
    `INSERT INTO buildings (id, world_id, b_type, tier, x, y, z, yaw, hp, max_hp, owner_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (world_id, id) DO UPDATE SET
       b_type=EXCLUDED.b_type, tier=EXCLUDED.tier, x=EXCLUDED.x, y=EXCLUDED.y, z=EXCLUDED.z,
       yaw=EXCLUDED.yaw, hp=EXCLUDED.hp, max_hp=EXCLUDED.max_hp, owner_id=EXCLUDED.owner_id`,
    [b.id, worldId, b.type, b.tier, b.x, b.y, b.z, b.yaw, b.hp, b.maxHp, b.ownerId != null ? b.ownerId : null]
  );
}

async function deleteBuilding(worldId, id) {
  await adapter.query('DELETE FROM buildings WHERE world_id = $1 AND id = $2', [worldId, id]);
}

async function saveAllBuildings(worldId) {
  const m = _buildings.get(worldId);
  if (!m) return;
  for (const b of m.values()) {
    try { await saveBuilding(worldId, b); } catch (e) { /* ignore */ }
  }
}

async function loadCupboards(worldId) {
  const res = await adapter.query('SELECT * FROM tool_cupboards WHERE world_id = $1', [worldId]);
  const cm = cupboardsMap(worldId);
  cm.clear();
  authMap(worldId).clear();
  for (const r of res.rows) {
    const c = {
      id: r.id,
      buildingId: r.building_id,
      ownerId: r.owner_id,
      radius: Number(r.radius),
      x: Number(r.x),
      y: Number(r.y),
      z: Number(r.z),
    };
    cm.set(c.id, c);
  }
  const ares = await adapter.query('SELECT * FROM cupboard_auth WHERE world_id = $1', [worldId]);
  for (const r of ares.rows) {
    const am = authForCupboard(worldId, r.cupboard_id);
    am.set(String(r.player_id), { perms: Number(r.perms), isOwner: !!r.is_owner });
  }
  return [...cm.values()];
}

async function saveCupboard(worldId, c) {
  await adapter.query(
    `INSERT INTO tool_cupboards (id, world_id, building_id, owner_id, radius, x, y, z)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (world_id, id) DO UPDATE SET
       building_id=EXCLUDED.building_id, owner_id=EXCLUDED.owner_id, radius=EXCLUDED.radius,
       x=EXCLUDED.x, y=EXCLUDED.y, z=EXCLUDED.z`,
    [c.id, worldId, c.buildingId, c.ownerId, c.radius, c.x, c.y, c.z]
  );
}

async function deleteCupboard(worldId, id) {
  await adapter.query('DELETE FROM tool_cupboards WHERE world_id = $1 AND id = $2', [worldId, id]);
}

async function saveAuth(worldId, cupboardId, playerId, perms, isOwner) {
  await adapter.query(
    `INSERT INTO cupboard_auth (world_id, cupboard_id, player_id, perms, is_owner)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (world_id, cupboard_id, player_id) DO UPDATE SET
       perms=EXCLUDED.perms, is_owner=EXCLUDED.is_owner`,
    [worldId, cupboardId, playerId, perms, !!isOwner]
  );
}

async function deleteAuth(worldId, cupboardId, playerId) {
  await adapter.query(
    'DELETE FROM cupboard_auth WHERE world_id = $1 AND cupboard_id = $2 AND player_id = $3',
    [worldId, cupboardId, playerId]
  );
}

async function saveAllCupboards(worldId) {
  const cm = _cupboards.get(worldId);
  if (!cm) return;
  for (const c of cm.values()) {
    try { await saveCupboard(worldId, c); } catch (e) { /* ignore */ }
    const am = _auth.get(worldId) && _auth.get(worldId).get(c.id);
    if (am) {
      for (const [pid, info] of am.entries()) {
        try { await saveAuth(worldId, c.id, pid, info.perms, info.isOwner); } catch (e) { /* ignore */ }
      }
    }
  }
}

// Geometry helpers (server coords x,y horizontal)
function dist2(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function cupboardsProtecting(worldId, x, y) {
  const out = [];
  const cm = _cupboards.get(worldId);
  if (!cm) return out;
  for (const c of cm.values()) {
    if (dist2({ x, y }, { x: c.x, y: c.y }) <= c.radius * c.radius) out.push(c);
  }
  return out;
}

function cupboardsOverlap(worldId, x, y) {
  const cm = _cupboards.get(worldId);
  if (!cm) return false;
  for (const c of cm.values()) {
    if (dist2({ x, y }, { x: c.x, y: c.y }) <= (2 * TC_RADIUS) * (2 * TC_RADIUS)) return true;
  }
  return false;
}

function hasPerm(worldId, cupboardId, playerId, perm) {
  const pid = (resolvePlayerId(worldId, playerId) + '');
  const am = authMap(worldId).get(cupboardId);
  if (!am) { console.error('[HAS PERM] authMap empty for cup', cupboardId); return false; }
  const info = am.get(pid);
  if (!info) { console.error('[HAS PERM] info not found pid=' + pid + ' amKeys=' + [...am.keys()].join(',')); return false; }
  if (info.isOwner) return true;
  const result = (info.perms & perm) === perm;
  console.error('[HAS PERM DEBUG] pid=' + pid + ' info=' + JSON.stringify(info) + ' perm=' + perm + ' result=' + result);
  return result;
}

function isOwner(worldId, cupboardId, playerId) {
  const pid = (resolvePlayerId(worldId, playerId) + '');
  const am = authMap(worldId).get(cupboardId);
  if (!am) return false;
  const info = am.get(pid);
  return !!(info && info.isOwner);
}

// Convert a server coords payload to engine piece spec
function payloadToSpec(msg, world) {
  const eng = engine.serverToEngine({ x: msg.x, y: msg.y, z: msg.z });
  return {
    type: msg.type,
    tier: msg.tier || 'wood',
    x: eng.x,
    y: eng.y,
    z: eng.z,
    yaw: Number(msg.yaw) || 0,
  };
}

function specToServer(spec, hp, maxHp, id, ownerId) {
  const srv = engine.engineToServer({ x: spec.x, y: spec.y, z: spec.z });
  return {
    id: id,
    type: spec.type,
    tier: spec.tier,
    x: srv.x,
    y: srv.y,
    z: srv.z,
    yaw: spec.yaw,
    hp: hp,
    maxHp: maxHp,
    ownerId: ownerId != null ? ownerId : null,
  };
}

// World object expected by engine
function toEngineWorld(worldId) {
  const w = engine.createWorld();
  const m = getWorldBuildings(worldId);
  for (const b of m.values()) {
    const eng = engine.serverToEngine({ x: b.x, y: b.y, z: b.z });
    const piece = {
      id: b.id,
      type: b.type,
      tier: b.tier,
      x: eng.x,
      y: eng.y,
      z: eng.z,
      yaw: b.yaw,
      hp: b.hp,
    };
    w.pieces.set(piece.id, piece);
    w.spatial.add(piece);
  }
  return w;
}

// Deduct cost from inventory bag; returns true if affordable
function deductCost(inv, type, tier) {
  const cost = costFor(type, tier);
  for (const [item, qty] of Object.entries(cost)) {
    if (qty > 0 && !inv.bag.has(item, qty)) return false;
  }
  for (const [item, qty] of Object.entries(cost)) {
    if (qty > 0) inv.bag.remove(item, qty);
  }
  return true;
}

function refundCost(inv, cost) {
  for (const [item, qty] of Object.entries(cost)) {
    if (qty > 0) inv.bag.add(item, qty);
  }
}

// Public API
function getBuildings(worldId) {
  return [...getWorldBuildings(worldId).values()];
}

function getBuilding(worldId, id) {
  return getWorldBuildings(worldId).get(id) || null;
}

function getCupboard(worldId, id) {
  const c = cupboardsMap(worldId).get(id) || null;
  if (c) console.error('[GETCUPBOARD] id=', id, 'ownerId=', c.ownerId, 'typeof=', typeof c.ownerId);
  return c;
}

function getCupboards(worldId) {
  return [...cupboardsMap(worldId).values()];
}

function cupboardForBuilding(worldId, buildingId) {
  const cm = _cupboards.get(worldId);
  if (!cm) return null;
  for (const c of cm.values()) {
    if (c.buildingId === buildingId) return c;
  }
  return null;
}

async function placeBuilding(worldId, inv, msg, playerId) {
  const type = msg.type;
  const tier = msg.tier || 'wood';
  if (!engine.isPieceType(type)) return { ok: false, reason: 'bad-type' };
  if (!engine.isTier(tier)) return { ok: false, reason: 'bad-tier' };

  const pt = { x: Number(msg.x), y: Number(msg.y) };

  // Permission check for protected territory
  const protecting = cupboardsProtecting(worldId, pt.x, pt.y);
  var pc = String(protecting.length);
  console.error('[PLACE PROTECT] cups=' + pc + ' pt=(' + pt.x + ',' + pt.y + ')');
  for (var i = 0; i < protecting.length; i++) {
    var c = protecting[i];
    var cpid = c.ownerId + ''; // convert to string
    var pid = (playerId + ''); // convert to string
    console.error('[PLACE NO PERM DEBUG] cup=' + c.id + ' cupOwner=' + cpid + ' player=' + pid + ' typeofPlayer=' + typeof playerId + ' hasPerm=' + hasPerm(worldId, c.id, playerId, PERM.BUILD));
    if (!hasPerm(worldId, c.id, playerId, PERM.BUILD)) {
      console.error('[PLACE NO PERM] cup=' + c.id + ' player=' + playerId + ' no BUILD perm');
      return { ok: false, reason: 'no-build-permission' };
    }
  }
  console.error('[PLACE HAS PERM] all protecting cups have BUILD perm');

  // Cupboard-specific checks
  var newCupboard = null;
  if (type === 'tool-cupboard') {
    if (cupboardsOverlap(worldId, pt.x, pt.y)) {
      console.error('[PLACE OVERLAP] territory-conflict at ' + pt.x + ',' + pt.y);
      return { ok: false, reason: 'territory-conflict' };
    }
  }
  console.error('[PLACE NO OVERLAP] no territory conflict');

  var spec = payloadToSpec({ type: type, tier: tier, x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw }, null);
  var ew = toEngineWorld(worldId);
  var placement = engine.evaluatePlacement(ew, { id: '__new__', type: spec.type, tier: spec.tier, x: spec.x, y: spec.y, z: spec.z, yaw: spec.yaw });
  console.error('[PLACE EVAL] valid=' + placement.valid + ' problem=' + (placement.problem || 'none'));
  if (!placement.valid) return { ok: false, reason: placement.problem || 'invalid' };

  if (!deductCost(inv, type, tier)) { console.error('[PLACE COST] insufficient'); return { ok: false, reason: 'insufficient-resources' }; }
  console.error('[PLACE COST] OK');

  var patch = engine.placeCommand(ew, { type: spec.type, tier: spec.tier, x: spec.x, y: spec.y, z: spec.z, yaw: spec.yaw });
  console.error('[PLACE CMD] result=' + (patch ? 'ok' : 'null') + ' added=' + (patch && patch.added ? String(patch.added.length) : '0'));
  if (!patch || !patch.added || !patch.added.length) {
    refundCost(inv, costFor(type, tier));
    return { ok: false, reason: 'place-failed' };
  }
  console.error('[PLACE DONE] success');
  const piece = patch.added[0];
  const maxHp = engine.pieceHealth(type, tier);
  const ownerId = resolvePlayerId(worldId, playerId);
  console.error('[PLACE DEBUG] playerId=', playerId, 'typeof=', typeof playerId, 'ownerId=', ownerId, 'typeof=', typeof ownerId);
  const building = specToServer({ type: piece.type, tier: piece.tier, x: piece.x, y: piece.y, z: piece.z, yaw: piece.yaw }, piece.hp != null ? piece.hp : maxHp, maxHp, piece.id, ownerId);
  building.hp = piece.hp != null ? piece.hp : maxHp;

  try {
    await adapter.transaction(async (h) => {
      await h.query(
        `INSERT INTO buildings (id, world_id, b_type, tier, x, y, z, yaw, hp, max_hp, owner_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [building.id, worldId, building.type, building.tier, building.x, building.y, building.z, building.yaw, building.hp, building.maxHp, building.ownerId]
      );
      if (type === 'tool-cupboard') {
        const cid = 'tc_' + building.id;
        newCupboard = { id: cid, buildingId: building.id, ownerId: building.ownerId, radius: TC_RADIUS, x: building.x, y: building.y, z: building.z };
        await h.query(
          `INSERT INTO tool_cupboards (id, world_id, building_id, owner_id, radius, x, y, z)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [newCupboard.id, worldId, newCupboard.buildingId, newCupboard.ownerId, newCupboard.radius, newCupboard.x, newCupboard.y, newCupboard.z]
        );
        await h.query(
          `INSERT INTO cupboard_auth (world_id, cupboard_id, player_id, perms, is_owner)
           VALUES ($1,$2,$3,$4,$5)`,
          [worldId, newCupboard.id, newCupboard.ownerId, PERM_ALL, true]
        );
      }
    });
  } catch (e) {
    console.error('[UNIT] place tx error:', e.message);
    refundCost(inv, costFor(type, tier));
    getWorldBuildings(worldId).delete(building.id);
    return { ok: false, reason: 'db-error' };
  }

  getWorldBuildings(worldId).set(building.id, building);
  if (newCupboard) {
    cupboardsMap(worldId).set(newCupboard.id, newCupboard);
    const am = authForCupboard(worldId, newCupboard.id);
    am.set(String(newCupboard.ownerId), { perms: PERM_ALL, isOwner: true });
  }
  const result = { ok: true, building };
  if (newCupboard) result.cupboard = newCupboard;
  return result;
}

async function removeBuilding(worldId, id, playerId) {
  const m = getWorldBuildings(worldId);
  const b = m.get(id);
  if (!b) return { ok: false, reason: 'not-found' };

  const cup = cupboardForBuilding(worldId, id);

  // Permission checks
  const protecting = cupboardsProtecting(worldId, b.x, b.y);
  if (cup) {
    // removing a cupboard requires owner/admin
    if (!isOwner(worldId, cup.id, playerId) && !hasPerm(worldId, cup.id, playerId, PERM.CUPBOARD_ADMIN)) {
      if (playerId != null) return { ok: false, reason: 'no-cupboard-admin' };
    }
  } else {
    if (protecting.length > 0) {
      let allowed = false;
      if (playerId == null) allowed = true;
      for (const c of protecting) {
        if (hasPerm(worldId, c.id, playerId, PERM.DEMOLISH) || hasPerm(worldId, c.id, playerId, PERM.CUPBOARD_ADMIN) || isOwner(worldId, c.id, playerId)) {
          allowed = true; break;
        }
      }
      if (!allowed) return { ok: false, reason: 'no-demolish-permission' };
    } else {
      // wilderness: owner or legacy (no playerId)
      if (playerId != null && b.ownerId != null && b.ownerId !== resolvePlayerId(worldId, playerId)) {
        return { ok: false, reason: 'not-owner' };
      }
    }
  }

  const ew = toEngineWorld(worldId);
  const patch = engine.removeCommand(ew, id);
  if (!patch) return { ok: false, reason: 'remove-failed' };
  const removedIds = (patch.removed && patch.removed.length) ? patch.removed : [id];

  try {
    await adapter.transaction(async (h) => {
      for (const rid of removedIds) {
        await h.query('DELETE FROM buildings WHERE world_id = $1 AND id = $2', [worldId, rid]);
      }
      if (cup) {
        await h.query('DELETE FROM tool_cupboards WHERE world_id = $1 AND id = $2', [worldId, cup.id]);
        await h.query('DELETE FROM cupboard_auth WHERE world_id = $1 AND cupboard_id = $2', [worldId, cup.id]);
      }
    });
  } catch (e) {
    return { ok: false, reason: 'db-error' };
  }

  for (const rid of removedIds) getWorldBuildings(worldId).delete(rid);
  if (cup) {
    cupboardsMap(worldId).delete(cup.id);
    authMap(worldId).delete(cup.id);
  }
  return { ok: true, id, removed: removedIds, cupboardRemoved: cup ? cup.id : null };
}

// Cupboard permission operations
async function grantAuth(worldId, cupboardId, requesterId, targetId, perms) {
  console.error('[GRANT RAW] requesterId=', requesterId, 'typeof=', typeof requesterId);
  const cup = getCupboard(worldId, cupboardId);
  if (!cup) return { ok: false, reason: 'no-cupboard' };
  // Normalize requesterId to string to match DB storage format
  const rid = resolvePlayerId(worldId, requesterId) + '';
  const tid = (resolvePlayerId(worldId, targetId) + '');
  if (rid == '' || tid == '') return { ok: false, reason: 'bad-player' };
  if (!isOwner(worldId, cupboardId, rid) && !hasPerm(worldId, cupboardId, rid, PERM.CUPBOARD_ADMIN)) {
    console.error('[GRANT DEBUG] rid=', rid, 'typeof', typeof rid, 'cupOwner=', cup.ownerId, 'typeofOwner=', typeof cup.ownerId, 'authKeys=', [...authMap(worldId).get(cupboardId).keys()].map(k=>k+'('+typeof k+')'));
    return { ok: false, reason: 'no-cupboard-admin' };
  }
  const p = (Number(perms) || 0) & PERM_ALL;
  const am = authForCupboard(worldId, cupboardId);
  const existing = am.get(tid) || { perms: 0, isOwner: false };
  const newPerms = existing.isOwner ? PERM_ALL : (existing.perms | p);
  am.set(tid, { perms: newPerms, isOwner: existing.isOwner });
  try { await saveAuth(worldId, cupboardId, tid, newPerms, existing.isOwner); } catch (e) { return { ok: false, reason: 'db-error' }; }
  return { ok: true, cupboardId, playerId: tid, perms: newPerms, isOwner: existing.isOwner };
}

async function revokeAuth(worldId, cupboardId, requesterId, targetId) {
  const cup = getCupboard(worldId, cupboardId);
  if (!cup) return { ok: false, reason: 'no-cupboard' };
  const rid = resolvePlayerId(worldId, requesterId);
  const tid = resolvePlayerId(worldId, targetId);
  if (rid == null || tid == null) return { ok: false, reason: 'bad-player' };
  if (!isOwner(worldId, cupboardId, rid) && !hasPerm(worldId, cupboardId, rid, PERM.CUPBOARD_ADMIN)) {
    return { ok: false, reason: 'no-cupboard-admin' };
  }
  const am = authForCupboard(worldId, cupboardId);
  const info = am.get(tid);
  if (!info) return { ok: false, reason: 'not-authorized' };
  if (info.isOwner) return { ok: false, reason: 'cannot-revoke-owner' };
  am.delete(tid);
  try { await deleteAuth(worldId, cupboardId, tid); } catch (e) { return { ok: false, reason: 'db-error' }; }
  return { ok: true, cupboardId, playerId: tid };
}

async function transferOwnership(worldId, cupboardId, requesterId, newOwnerId) {
  const cup = getCupboard(worldId, cupboardId);
  if (!cup) return { ok: false, reason: 'no-cupboard' };
  const rid = resolvePlayerId(worldId, requesterId);
  const nid = resolvePlayerId(worldId, newOwnerId);
  if (rid == null || nid == null) return { ok: false, reason: 'bad-player' };
  if (!isOwner(worldId, cupboardId, rid)) {
    return { ok: false, reason: 'not-owner' };
  }
  const am = authForCupboard(worldId, cupboardId);
  const oldInfo = am.get(rid) || { perms: PERM_ALL, isOwner: true };
  // old owner keeps perms but loses owner flag
  am.set(rid, { perms: oldInfo.perms, isOwner: false });
  am.set(nid, { perms: PERM_ALL, isOwner: true });
  cup.ownerId = nid;
  // update building owner
  const b = getBuilding(worldId, cup.buildingId);
  if (b) b.ownerId = nid;
  try {
    await adapter.transaction(async (h) => {
      await h.query('UPDATE tool_cupboards SET owner_id = $1 WHERE world_id = $2 AND id = $3', [nid, worldId, cupboardId]);
      if (b) await h.query('UPDATE buildings SET owner_id = $1 WHERE world_id = $2 AND id = $3', [nid, worldId, b.id]);
      await saveAuth(worldId, cupboardId, rid, oldInfo.perms, false);
      await saveAuth(worldId, cupboardId, nid, PERM_ALL, true);
    });
  } catch (e) {
    return { ok: false, reason: 'db-error' };
  }
  return { ok: true, cupboardId, newOwnerId: nid };
}

function listAuth(worldId, cupboardId) {
  const am = authMap(worldId).get(cupboardId);
  if (!am) return [];
  const out = [];
  for (const [pid, info] of am.entries()) {
    out.push({ playerId: pid, perms: info.perms, isOwner: info.isOwner });
  }
  return out;
}

function getCupboardInfo(worldId, cupboardId) {
  const c = getCupboard(worldId, cupboardId);
  if (!c) return null;
  return { ...c, auth: listAuth(worldId, cupboardId) };
}

function findCupboardIdAt(worldId, x, y) {
  const protecting = cupboardsProtecting(worldId, x, y);
  return protecting.length ? protecting[0].id : null;
}

function upgradeBuilding(worldId, id, tier, playerId) {
  const b = getBuilding(worldId, id);
  if (!b) return { ok: false, reason: 'not-found' };
  if (!engine.isTier(tier)) return { ok: false, reason: 'bad-tier' };
  const protecting = cupboardsProtecting(worldId, b.x, b.y);
  for (const c of protecting) {
    if (!hasPerm(worldId, c.id, playerId, PERM.UPGRADE) && !isOwner(worldId, c.id, playerId)) {
      if (playerId != null) return { ok: false, reason: 'no-upgrade-permission' };
    }
  }
  b.tier = tier;
  b.maxHp = engine.pieceHealth(b.type, tier);
  b.hp = Math.min(b.hp, b.maxHp);
  return { ok: true, building: b };
}

module.exports = {
  engine,
  // state
  worldKey,
  getWorldBuildings,
  clearWorldBuildings,
  registerPlayer,
  resolvePlayerId,
  // cupboards
  cupboardsMap,
  authMap,
  getCupboard,
  getCupboards,
  cupboardForBuilding,
  cupboardsProtecting,
  cupboardsOverlap,
  TC_RADIUS,
  PERM,
  PERM_ALL,
  hasPerm,
  isOwner,
  grantAuth,
  revokeAuth,
  transferOwnership,
  listAuth,
  getCupboardInfo,
  findCupboardIdAt,
  loadCupboards,
  saveCupboard,
  deleteCupboard,
  saveAuth,
  deleteAuth,
  saveAllCupboards,
  // buildings
  costFor,
  toDbRow,
  loadBuildings,
  saveBuilding,
  deleteBuilding,
  saveAllBuildings,
  payloadToSpec,
  specToServer,
  toEngineWorld,
  deductCost,
  refundCost,
  getBuildings,
  getBuilding,
  placeBuilding,
  removeBuilding,
  upgradeBuilding,
};
