'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const resources = require('../src/server/resources');

const woodenAxe = { itemId: 'wooden_axe', toolKind: 'axe', toolLevel: 1, data: { harvestPower: 2, durabilityMax: 50 }, durability: 50 };
const stonePickaxe = { itemId: 'stone_pickaxe', toolKind: 'pickaxe', toolLevel: 2, data: { harvestPower: 4, durabilityMax: 131 }, durability: 131 };
const ironPickaxe = { itemId: 'iron_pickaxe', toolKind: 'pickaxe', toolLevel: 3, data: { harvestPower: 6, durabilityMax: 250 }, durability: 250 };

test('harvesting: canHarvest rules', () => {
  assert.equal(resources.canHarvest('tree', woodenAxe), true);
  assert.equal(resources.canHarvest('tree', stonePickaxe), false);
  assert.equal(resources.canHarvest('rock_small', stonePickaxe), true);
  assert.equal(resources.canHarvest('ore_iron', stonePickaxe), false);
  assert.equal(resources.canHarvest('ore_iron', ironPickaxe), true);
  assert.equal(resources.canHarvest('bush', null), true);
});

test('harvesting: breakTime formula', () => {
  const t = resources.breakTime('tree', woodenAxe);
  assert.ok(Math.abs(t - 3.75) < 1e-9, 'tree with wooden axe should be 3.75s');
  const slow = resources.breakTime('tree', stonePickaxe);
  assert.equal(slow, 25, 'wrong tool should be slowed down');
  assert.equal(resources.breakTime('bush', null), 3, 'bush by hand: 2*1.5');
});

test('harvesting: startHarvest concurrency and completion', async () => {
  resources.clearResources();
  const placed = await resources.initResourcesForChunk(0, 5, 1, null);
  const tree = placed.find((r) => r.type === 'tree');
  assert.ok(tree, 'tree should be generated');

  const first = resources.startHarvest({
    nodeId: tree.id,
    playerId: 1,
    wsId: 1,
    roomCode: 'T',
    worldId: null,
    inv: null,
    slotIndex: null,
    tool: woodenAxe,
    distance: 1,
    now: Date.now(),
  });
  assert.equal(first.ok, true);

  const second = resources.startHarvest({
    nodeId: tree.id,
    playerId: 2,
    wsId: 2,
    roomCode: 'T',
    worldId: null,
    inv: null,
    slotIndex: null,
    tool: woodenAxe,
    distance: 1,
    now: Date.now(),
  });
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'busy');

  const session = resources.getHarvest(tree.id);
  assert.ok(session);
  const done = await resources.completeHarvest(session, { inv: null, worldId: null });
  assert.equal(done.ok, true);
  assert.equal(done.destroyed, true);
  assert.ok(Array.isArray(done.drops));
  assert.equal(resources.getHarvest(tree.id), null);
  assert.equal(tree.remaining, 0);
});

test('harvesting: wrong tool is rejected', async () => {
  resources.clearResources();
  const placed = await resources.initResourcesForChunk(0, 0, 12345, null);
  const rock = placed.find((r) => r.type === 'rock_small');
  assert.ok(rock);
  const res = resources.startHarvest({
    nodeId: rock.id,
    playerId: 1,
    wsId: 1,
    roomCode: 'T',
    worldId: null,
    inv: null,
    slotIndex: null,
    tool: woodenAxe,
    distance: 1,
    now: Date.now(),
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'cannot-harvest');
});

test('harvesting: tool durability decreases on completion', async () => {
  resources.clearResources();
  const placed = await resources.initResourcesForChunk(0, 5, 1, null);
  const tree = placed.find((r) => r.type === 'tree');
  assert.ok(tree);
  const slotIndex = 3;
  const slots = new Array(40).fill(null);
  slots[slotIndex] = { itemId: 'wooden_axe', qty: 1, durability: 50 };
  const inv = {
    catalog: { get: (id) => ({ data: { durabilityMax: 50 } }) },
    bag: { getSlots: () => slots, slots: slots },
  };
  const tool = { itemId: 'wooden_axe', slotIndex: slotIndex, toolKind: 'axe', toolLevel: 1, data: { durabilityMax: 50, harvestPower: 2 }, durability: 50 };
  const started = resources.startHarvest({
    nodeId: tree.id,
    playerId: 1,
    wsId: 1,
    roomCode: 'T',
    worldId: null,
    inv: inv,
    slotIndex: slotIndex,
    tool: tool,
    distance: 1,
    now: Date.now(),
  });
  assert.equal(started.ok, true);
  const session = resources.getHarvest(tree.id);
  const done = await resources.completeHarvest(session, { inv: inv, worldId: null });
  assert.equal(done.ok, true);
  assert.equal(slots[slotIndex].durability, 49);
});
test('harvesting: distance check', async () => {
  resources.clearResources();
  const placed = await resources.initResourcesForChunk(0, 0, 12345, null);
  const bush = placed.find((r) => r.type === 'bush');
  assert.ok(bush);
  const res = resources.startHarvest({
    nodeId: bush.id,
    playerId: 1,
    wsId: 1,
    roomCode: 'T',
    worldId: null,
    inv: null,
    slotIndex: null,
    tool: null,
    distance: 99,
    now: Date.now(),
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too-far');
});