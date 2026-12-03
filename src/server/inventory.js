'use strict';

/**
 * Server-side inventory module.
 *
 * Wraps "miaoda-game-inventory-core" (MIT, zero deps) for use in our
 * CommonJS server. The library is ESM-only, so it is loaded via dynamic
 * import() during init().
 *
 * Server is the single source of truth: every mutation goes through this
 * module, and the client never touches inventory state directly.
 *
 * Persistence is delegated to the caller (server.js / worlds.js) which
 * converts to/from the DB schema (inventory_items, containers, container_items).
 */

let _lib = null;

// ---------- Library bootstrap ----------

async function init() {
  if (_lib) return _lib;
  _lib = await import('miaoda-game-inventory-core');
  return _lib;
}

function lib() {
  if (!_lib) throw new Error('inventory module not initialized; call init() first');
  return _lib;
}

function isReady() {
  return !!_lib;
}

// ---------- Re-exports of library classes ----------

function ItemCatalog() {
  return new (lib().ItemCatalog)();
}

function Container(cfg) {
  return new (lib().Container)(cfg);
}

function Equipment(catalog, slotNames) {
  return new (lib().Equipment)(catalog, slotNames);
}

function Wallet(initial) {
  return new (lib().Wallet)(initial);
}

function transfer(from, to, itemId, qty) {
  return lib().transfer(from, to, itemId, qty);
}

function trade(opts) {
  return lib().trade(opts);
}

// ---------- Catalog builder ----------

/**
 * Build an ItemCatalog from item_defs DB rows.
 * Maps DB columns to library ItemDef fields.
 *
 * Expected row shape:
 *   { item_type, category, stack_max, damage, armor, durability_max,
 *     harvest_power, weight, load_capacity, is_stackable }
 *
 * Equip slots and modifiers are NOT stored in item_defs; they are provided
 * via an optional equipMap: { item_type: { equipSlot, modifiers } }.
 */
function buildCatalogFromDefs(defs, equipMap) {
  const catalog = new (lib().ItemCatalog)();
  const em = equipMap || {};
  for (const d of defs) {
    const def = {
      id: d.item_type,
      name: d.item_type,
      kind: d.category,
      maxStack: d.is_stackable ? (d.stack_max || 1) : 1,
      toolKind: d.tool_kind || null,
      toolLevel: d.tool_level || 0,
      data: {
        damage: d.damage || 0,
        armor: d.armor || 0,
        durabilityMax: d.durability_max || 0,
        harvestPower: d.harvest_power || 0,
        weight: d.weight || 1,
        loadCapacity: d.load_capacity || null,
      },
    };
    const eq = em[d.item_type];
    if (eq) {
      if (eq.equipSlot) def.equipSlot = eq.equipSlot;
      if (eq.modifiers) def.modifiers = eq.modifiers;
    }
    catalog.define(def);
  }
  return catalog;
}

/**
 * Build a catalog from a plain array of ItemDef objects (for tests / seed).
 */
function buildCatalogFromDefsArray(defs) {
  const catalog = new (lib().ItemCatalog)();
  for (const d of defs) {
    catalog.define(d);
  }
  return catalog;
}

// ---------- Per-player inventory registry ----------

const _inventories = new Map(); // key: "worldId:playerId" -> inventory state

function invKey(worldId, playerId) {
  return `${worldId}:${playerId}`;
}

/**
 * Create or retrieve a player's inventory state.
 *
 * @param {number} worldId
 * @param {number} playerId
 * @param {ItemCatalog} catalog
 * @param {object} opts - { bagSize, equipSlots }
 * @returns {object} { worldId, playerId, catalog, bag, equipment, wallet }
 */
function createPlayerInventory(worldId, playerId, catalog, opts) {
  const k = invKey(worldId, playerId);
  if (_inventories.has(k)) return _inventories.get(k);

  const o = opts || {};
  const bagSize = o.bagSize || 40;
  const equipSlots = o.equipSlots || ['weapon', 'armor', 'helmet', 'boots'];

  const inv = {
    worldId: worldId,
    playerId: playerId,
    catalog: catalog,
    bag: new (lib().Container)({ size: bagSize, catalog: catalog }),
    equipment: new (lib().Equipment)(catalog, equipSlots),
    wallet: new (lib().Wallet)(o.initialCoins || 0),
  };

  _inventories.set(k, inv);
  return inv;
}

function getPlayerInventory(worldId, playerId) {
  return _inventories.get(invKey(worldId, playerId)) || null;
}

function removePlayerInventory(worldId, playerId) {
  _inventories.delete(invKey(worldId, playerId));
}

function getAllPlayerInventories() {
  return [..._inventories.values()];
}

function clearAllInventories() {
  _inventories.clear();
}

// ---------- Container factory for world objects ----------

/**
 * Create a container for a world object (chest, storage box, loot bag).
 *
 * @param {number} size - slot count
 * @param {ItemCatalog} catalog
 * @param {function|null} accept - optional accept filter
 * @returns {Container}
 */
function createWorldContainer(size, catalog, accept) {
  const cfg = { size: size, catalog: catalog };
  if (accept) cfg.accept = accept;
  return new (lib().Container)(cfg);
}

// ---------- Serialization helpers ----------

/**
 * Serialize a player's full inventory state to a plain object.
 * Suitable for DB storage or network transmission.
 */
function serializePlayerInventory(inv) {
  if (!inv) return null;
  return {
    worldId: inv.worldId,
    playerId: inv.playerId,
    bag: inv.bag.toJSON(),
    equipment: inv.equipment.toJSON(),
    wallet: inv.wallet.toJSON(),
  };
}

/**
 * Restore a player's inventory from a serialized snapshot.
 * Validates against the current catalog before replacing state.
 */
function deserializePlayerInventory(inv, data) {
  if (!inv || !data) return false;
  try {
    if (data.bag) inv.bag.loadJSON(data.bag);
    if (data.equipment) inv.equipment.loadJSON(data.equipment);
    if (data.wallet !== undefined) inv.wallet.loadJSON(data.wallet);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Convert a Container's slots to the DB inventory_items format.
 * Returns array of { slot, item_type, qty }.
 */
function containerToDbSlots(container) {
  const slots = container.getSlots();
  const result = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s) {
      result.push({ slot: i, item_type: s.itemId, qty: s.qty });
    }
  }
  return result;
}

/**
 * Restore a Container from DB slot rows.
 * @param {Container} container
 * @param {Array} rows - [{ slot, item_type, qty }]
 */
function containerFromDbSlots(container, rows) {
  const slots = new Array(container.size).fill(null);
  for (const r of rows) {
    if (r.slot >= 0 && r.slot < container.size) {
      const slot = { itemId: r.item_type, qty: r.qty };
      if (r.durability != null) slot.durability = r.durability;
      slots[r.slot] = slot;
    }
  }
  container.loadJSON(slots);
  const restored = container.getSlots();
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] && slots[i].durability != null && restored[i]) {
      restored[i].durability = slots[i].durability;
    }
  }
}

// ---------- Equipment <-> container slot conversion ----------

function equipmentToContainerSlots(inv) {
  const slotNames = inv.equipment.slots();
  const slots = new Array(slotNames.length).fill(null);
  const json = inv.equipment.toJSON();
  slotNames.forEach((name, i) => {
    if (json[name]) slots[i] = { itemId: json[name], qty: 1 };
  });
  return slots;
}

function containerSlotsToEquipment(inv, rows) {
  const slotNames = inv.equipment.slots();
  const data = {};
  for (const r of rows) {
    if (r.slot >= 0 && r.slot < slotNames.length && r.item_type) {
      data[slotNames[r.slot]] = r.item_type;
    }
  }
  inv.equipment.loadJSON(data);
}

// ---------- Safe operation wrappers ----------

/**
 * Add an item to a player's bag with validation.
 * Returns { ok, remainder } or { ok: false, reason }.
 */
function safeAdd(inv, itemId, qty) {
  if (!inv) return { ok: false, reason: 'no-inventory' };
  try {
    inv.catalog.get(itemId); // validate item exists
  } catch (e) {
    return { ok: false, reason: 'unknown-item' };
  }
  const remainder = inv.bag.add(itemId, qty);
  return { ok: true, remainder: remainder };
}

/**
 * Remove an item from a player's bag.
 * Returns { ok, removed }.
 */
function safeRemove(inv, itemId, qty) {
  if (!inv) return { ok: false, reason: 'no-inventory' };
  const removed = inv.bag.remove(itemId, qty);
  return { ok: removed > 0, removed: removed };
}

/**
 * Move an item between two containers.
 * Returns { ok, transferred }.
 */
function safeTransfer(fromContainer, toContainer, itemId, qty) {
  if (!fromContainer || !toContainer) return { ok: false, reason: 'no-container' };
  const transferred = transfer(fromContainer, toContainer, itemId, qty);
  return { ok: transferred > 0, transferred: transferred };
}

module.exports = {
  // bootstrap
  init,
  isReady,
  // library access
  lib,
  // classes (factories)
  ItemCatalog,
  Container,
  Equipment,
  Wallet,
  // functions
  transfer,
  trade,
  // catalog builders
  buildCatalogFromDefs,
  buildCatalogFromDefsArray,
  // player registry
  createPlayerInventory,
  getPlayerInventory,
  removePlayerInventory,
  getAllPlayerInventories,
  clearAllInventories,
  // world containers
  createWorldContainer,
  // serialization
  serializePlayerInventory,
  deserializePlayerInventory,
  containerToDbSlots,
  containerFromDbSlots,
  // equipment <-> container conversion
  equipmentToContainerSlots,
  containerSlotsToEquipment,
  // safe operations
  safeAdd,
  safeRemove,
  safeTransfer,
};
