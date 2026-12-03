'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const adapter = require('../src/db/adapter');
const { runMigrations } = require('../src/db/migrate');
const worlds = require('../src/server/worlds');
const inventory = require('../src/server/inventory');
const death = require('../src/server/death');

async function setupDb() {
  process.env.DB_DRIVER = 'pglite';
  await adapter.init();
  await runMigrations();
  await inventory.init();
}

describe('Death & loot module', () => {
  before(async () => { await setupDb(); });
  after(async () => { await adapter.end(); });

  it('handleDeath marks player dead, clears inventory, creates loot container', async () => {
    const worldId = await worlds.createWorld('DEATHW1', 1);
    const killerId = await worlds.ensurePlayer('Killer');
    const victimId = await worlds.ensurePlayer('Victim');
    await worlds.savePlayerState(worldId, killerId, { x: 10, y: 10, z: 0, health: 100 });
    await worlds.savePlayerState(worldId, victimId, { x: 12, y: 12, z: 0, health: 100 });

    const defs = await worlds.loadItemDefs();
    const catalog = inventory.buildCatalogFromDefs(defs, { wooden_axe: { equipSlot: 'weapon' }, stone_pickaxe: { equipSlot: 'weapon' } });
    const inv = inventory.createPlayerInventory(worldId, victimId, catalog, { bagSize: 10, equipSlots: ['weapon', 'armor', 'helmet', 'boots'] });
    inventory.safeAdd(inv, 'wood', 5);
    inventory.safeAdd(inv, 'stone', 3);
    inv.equipment.equip('wooden_axe');
    await worlds.savePlayerBag(worldId, victimId, inv.bag.getSlots());
    await worlds.saveEquipmentItems(worldId, victimId, inventory.equipmentToContainerSlots(inv));

    // simulate victim player object in room
    const victim = { id: 'p1', x: 12, y: 12, z: 0, health: 0, dead: false, deathHandled: false };
    const room = { worldId, seed: 1, players: new Map() };
    const res = await death.handleDeath(worldId, victimId, room, victim);

    assert.equal(victim.dead, true);
    assert.equal(victim.deathHandled, true);
    assert.ok(res.containerId, 'loot container should be created');

    // inventory should be cleared of dropped items
    assert.equal(inv.bag.countOf('wood'), 0);
    assert.equal(inv.bag.countOf('stone'), 0);
    assert.equal(inv.equipment.itemInSlot('weapon'), null);

    // loot container should contain the dropped items
    const items = await worlds.loadContainerItems(res.containerId);
    const ids = items.map((i) => i.item_type);
    assert.ok(ids.includes('wood'));
    assert.ok(ids.includes('stone'));
    assert.ok(ids.includes('wooden_axe'));

    // container info
    const info = await death.getContainerInfo(res.containerId);
    assert.equal(info.worldId, worldId);
    assert.equal(info.cType, 'loot');
    assert.equal(death.isExpired(info), false);
  });

  it('respawnPlayer refuses when not dead, respawns when dead', async () => {
    const worldId = await worlds.createWorld('DEATHW2', 2);
    const playerId = await worlds.ensurePlayer('Bob');
    await worlds.savePlayerState(worldId, playerId, { x: 5, y: 5, z: 0, health: 0 });

    const room = { worldId, seed: 2, players: new Map() };

    const alive = { id: 'p1', x: 5, y: 5, z: 0, health: 100, dead: false };
    const refuse = await death.respawnPlayer(worldId, playerId, room, alive);
    assert.equal(refuse.ok, false);
    assert.equal(refuse.reason, 'not-dead');

    const dead = { id: 'p1', x: 5, y: 5, z: 0, health: 0, dead: true, deathHandled: true };
    const res = await death.respawnPlayer(worldId, playerId, room, dead);
    assert.equal(res.ok, true);
    assert.equal(dead.dead, false);
    assert.equal(dead.health, 100);
    assert.ok(res.x != null && res.y != null);
  });

  it('respawnPlayer blocks double respawn while pending', async () => {
    const worldId = await worlds.createWorld('DEATHW3', 3);
    const playerId = await worlds.ensurePlayer('Carol');
    const room = { worldId, seed: 3, players: new Map() };
    const dead = { id: 'p1', x: 5, y: 5, z: 0, health: 0, dead: true, deathHandled: true, respawnPending: true };
    const res = await death.respawnPlayer(worldId, playerId, room, dead);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'already-respawning');
  });

  it('lockContainer/unlockContainer mutual exclusion', () => {
    assert.equal(death.lockContainer('c1'), true);
    assert.equal(death.lockContainer('c1'), false); // second lock fails
    death.unlockContainer('c1');
    assert.equal(death.lockContainer('c1'), true);
    death.unlockContainer('c1');
  });
});
