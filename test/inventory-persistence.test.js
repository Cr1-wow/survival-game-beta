'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const adapter = require('../src/db/adapter');
const { runMigrations } = require('../src/db/migrate');
const worlds = require('../src/server/worlds');
const inventory = require('../src/server/inventory');

async function setupDb() {
  process.env.DB_DRIVER = 'pglite';
  await adapter.init();
  await runMigrations();
  await inventory.init();
}

describe('Inventory persistence (module level)', () => {
  before(async () => { await setupDb(); });

  after(async () => { await adapter.end(); });

  it('creates and saves a player inventory', async () => {
    const worldId = await worlds.createWorld('INVW1', 1);
    const playerId = await worlds.ensurePlayer('Alice');
    await worlds.savePlayerState(worldId, playerId, { x: 10, y: 20, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, { wooden_axe: { equipSlot: 'weapon' }, stone_pickaxe: { equipSlot: 'weapon' } });
    const inv = inventory.createPlayerInventory(worldId, playerId, catalog, { bagSize: 10, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });

    inventory.safeAdd(inv, 'wood', 5);
    inventory.safeAdd(inv, 'stone', 3);
    inv.wallet.loadJSON(42);

    // Save
    await worlds.savePlayerBag(worldId, playerId, inv.bag.getSlots());
    await worlds.saveEquipmentItems(worldId, playerId, inventory.equipmentToContainerSlots(inv));
    await worlds.savePlayerCoins(worldId, playerId, inv.wallet.toJSON());

    // Reload
    const bagRows = await worlds.loadPlayerBag(worldId, playerId);
    const eqData = await worlds.loadEquipmentItems(worldId, playerId);
    const coins = await worlds.loadPlayerCoins(worldId, playerId);

    assert.equal(coins, 42);
    const freshInv = inventory.createPlayerInventory(worldId + 999, playerId, catalog, { bagSize: 10, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });
    // use a different registry key to avoid cache; instead manually load
    const bag2 = inventory.Container({ size: 10, catalog });
    inventory.containerFromDbSlots(bag2, bagRows);
    assert.equal(bag2.getSlots()[0].itemId, 'wood');
    assert.equal(bag2.getSlots()[0].qty, 5);
  });

  it('isolates two players in same world', async () => {
    const worldId = await worlds.createWorld('INVW2', 2);
    const p1 = await worlds.ensurePlayer('P1');
    const p2 = await worlds.ensurePlayer('P2');
    await worlds.savePlayerState(worldId, p1, { x: 0, y: 0, z: 0, health: 100 });
    await worlds.savePlayerState(worldId, p2, { x: 0, y: 0, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const inv1 = inventory.createPlayerInventory(worldId, p1, catalog, { bagSize: 5 });
    const inv2 = inventory.createPlayerInventory(worldId, p2, catalog, { bagSize: 5 });
    inventory.safeAdd(inv1, 'wood', 10);
    inventory.safeAdd(inv2, 'stone', 7);

    await worlds.savePlayerBag(worldId, p1, inv1.bag.getSlots());
    await worlds.savePlayerBag(worldId, p2, inv2.bag.getSlots());

    const r1 = await worlds.loadPlayerBag(worldId, p1);
    const r2 = await worlds.loadPlayerBag(worldId, p2);
    assert.equal(r1.length, 1);
    assert.equal(r1[0].item_type, 'wood');
    assert.equal(r1[0].qty, 10);
    assert.equal(r2.length, 1);
    assert.equal(r2[0].item_type, 'stone');
    assert.equal(r2[0].qty, 7);
  });

  it('isolates two worlds with same player and coords', async () => {
    const w1 = await worlds.createWorld('ISOW1', 5);
    const w2 = await worlds.createWorld('ISOW2', 5);
    const pid = await worlds.ensurePlayer('SharedPlayer');
    await worlds.savePlayerState(w1, pid, { x: 5, y: 5, z: 0, health: 100 });
    await worlds.savePlayerState(w2, pid, { x: 5, y: 5, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const inv1 = inventory.createPlayerInventory(w1, pid, catalog, { bagSize: 5 });
    const inv2 = inventory.createPlayerInventory(w2, pid, catalog, { bagSize: 5 });
    inventory.safeAdd(inv1, 'wood', 4);
    inventory.safeAdd(inv2, 'stone', 9);

    await worlds.savePlayerBag(w1, pid, inv1.bag.getSlots());
    await worlds.savePlayerBag(w2, pid, inv2.bag.getSlots());

    const r1 = await worlds.loadPlayerBag(w1, pid);
    const r2 = await worlds.loadPlayerBag(w2, pid);
    assert.equal(r1[0].item_type, 'wood');
    assert.equal(r2[0].item_type, 'stone');
  });

  it('equipment persists and restores', async () => {
    const worldId = await worlds.createWorld('EQW', 3);
    const playerId = await worlds.ensurePlayer('EqPlayer');
    await worlds.savePlayerState(worldId, playerId, { x: 0, y: 0, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, { wooden_axe: { equipSlot: 'weapon' } });
    const inv = inventory.createPlayerInventory(worldId, playerId, catalog, { bagSize: 5, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });
    inventory.safeAdd(inv, 'wooden_axe', 1);
    inv.bag.takeFromSlot(0, 1);
    inv.equipment.equip('wooden_axe');

    const slots = inventory.equipmentToContainerSlots(inv);
    await worlds.saveEquipmentItems(worldId, playerId, slots);

    const loaded = await worlds.loadEquipmentItems(worldId, playerId);
    const inv2 = inventory.createPlayerInventory(worldId + 1, playerId, catalog, { bagSize: 5, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });
    inventory.containerSlotsToEquipment(inv2, loaded.items);
    assert.equal(inv2.equipment.itemInSlot('weapon'), 'wooden_axe');
  });

  it('wallet persists and restores', async () => {
    const worldId = await worlds.createWorld('WALLETW', 4);
    const playerId = await worlds.ensurePlayer('WalletPlayer');
    await worlds.savePlayerState(worldId, playerId, { x: 0, y: 0, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const inv = inventory.createPlayerInventory(worldId, playerId, catalog, { bagSize: 5 });
    inv.wallet.loadJSON(1234);
    await worlds.savePlayerCoins(worldId, playerId, inv.wallet.toJSON());

    const coins = await worlds.loadPlayerCoins(worldId, playerId);
    assert.equal(coins, 1234);
  });

  it('split and merge stacks', async () => {
    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const inv = inventory.createPlayerInventory(777, 777, catalog, { bagSize: 5 });
    inventory.safeAdd(inv, 'wood', 10);
    // split 4 into slot1
    const taken = inv.bag.takeFromSlot(0, 4);
    assert.equal(taken.qty, 4);
    const overflow = inv.bag.placeInSlot(1, taken);
    assert.equal(overflow, null);
    assert.equal(inv.bag.getSlots()[0].qty, 6);
    assert.equal(inv.bag.getSlots()[1].qty, 4);
    // merge slot1 back into slot0
    inv.bag.moveSlot(1, 0);
    // slot1 empty, slot0 has 10
    assert.equal(inv.bag.getSlots()[1], null);
    assert.equal(inv.bag.getSlots()[0].qty, 10);
  });

  it('safeAdd rejects unknown item', async () => {
    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const inv = inventory.createPlayerInventory(888, 888, catalog, { bagSize: 5 });
    const r = inventory.safeAdd(inv, 'nonexistent', 1);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'unknown-item');
  });

  it('container round-trip via worlds helpers', async () => {
    const worldId = await worlds.createWorld('CONTW', 6);
    const playerId = await worlds.ensurePlayer('ContPlayer');
    await worlds.savePlayerState(worldId, playerId, { x: 0, y: 0, z: 0, health: 100 });

    const cid = await worlds.createWorldContainerRow(worldId, 'chest', 10, 20, 0, playerId);
    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, {});
    const c = inventory.createWorldContainer(24, catalog);
    c.add('wood', 3);
    c.add('stone', 2);
    await worlds.saveContainerItems(cid, 24, c.getSlots());

    const rows = await worlds.loadContainerItems(cid);
    const c2 = inventory.createWorldContainer(24, catalog);
    inventory.containerFromDbSlots(c2, rows);
    assert.equal(c2.getSlots()[0].itemId, 'wood');
    assert.equal(c2.getSlots()[0].qty, 3);
  });
});
