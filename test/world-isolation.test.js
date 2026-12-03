'use strict';
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const adapter = require('../src/db/adapter');
const worlds = require('../src/server/worlds');
const resources = require('../src/server/resources');
const chunks = require('../src/server/chunks');
const terrain = require('../src/server/terrain');

const SEED = 77777;

async function setupDb() {
  await adapter.init();
  const { runMigrations } = require('../src/db/migrate');
  await runMigrations();
}

describe('World resource isolation', () => {
  it('two worlds with same seed keep independent resource state', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId1 = await worlds.createWorld('WISO1', SEED);
    const worldId2 = await worlds.createWorld('WISO2', SEED);

    await resources.initResourcesForChunk(0, 0, SEED, worldId1);
    await resources.initResourcesForChunk(0, 0, SEED, worldId2);

    const res1 = resources.getResourcesInChunk(0, 0, worldId1);
    const res2 = resources.getResourcesInChunk(0, 0, worldId2);
    assert.ok(res1.length > 0, 'world1 should have resources');
    assert.equal(res1.length, res2.length, 'same generated count');

    const target1 = res1[0];
    const target2 = res2.find((r) => r.x === target1.x && r.y === target1.y && r.type === target1.type);
    assert.ok(target2, 'world2 should have matching resource');

    await resources.harvestResource(target1.id, 999, worldId1);
    assert.equal(target1.remaining, 0, 'world1 resource should be harvested');

    // World2 resource must remain untouched.
    assert.ok(target2.remaining > 0, 'world2 resource must not be affected');

    resources.clearResources();
    chunks.clearAll();
  });

  it('both worlds restore independently after reload', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId1 = await worlds.createWorld('WISO3', SEED);
    const worldId2 = await worlds.createWorld('WISO4', SEED);

    await resources.initResourcesForChunk(0, 0, SEED, worldId1);
    await resources.initResourcesForChunk(0, 0, SEED, worldId2);

    const r1 = resources.getResourcesInChunk(0, 0, worldId1)[0];
    const r2 = resources.getResourcesInChunk(0, 0, worldId2).find((r) => r.x === r1.x && r.y === r1.y && r.type === r1.type);
    assert.ok(r2, 'matching resource in world2');

    await resources.harvestResource(r1.id, 999, worldId1);

    // Simulate server restart: clear in-memory only.
    resources.clearResources();
    chunks.clearAll();

    await resources.initResourcesForChunk(0, 0, SEED, worldId1);
    await resources.initResourcesForChunk(0, 0, SEED, worldId2);

    const restored1 = resources.getResourcesInChunk(0, 0, worldId1).find((r) => r.x === r1.x && r.y === r1.y && r.type === r1.type);
    const restored2 = resources.getResourcesInChunk(0, 0, worldId2).find((r) => r.x === r1.x && r.y === r1.y && r.type === r1.type);

    assert.ok(restored1, 'world1 resource should restore');
    assert.ok(restored2, 'world2 resource should restore');
    assert.equal(restored1.remaining, 0, 'world1 harvested state should persist');
    assert.ok(restored2.remaining > 0, 'world2 resource should remain unharvested');

    resources.clearResources();
    chunks.clearAll();
  });

  it('harvest in one world does not leak into another in-memory', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId1 = await worlds.createWorld('WISO5', SEED);
    const worldId2 = await worlds.createWorld('WISO6', SEED);

    await resources.initResourcesForChunk(1, 1, SEED, worldId1);
    await resources.initResourcesForChunk(1, 1, SEED, worldId2);

    const target1 = resources.getResourcesInChunk(1, 1, worldId1)[0];
    await resources.harvestResource(target1.id, 999, worldId1);

    // World2 resources should all be untouched.
    const world2Resources = resources.getResourcesInChunk(1, 1, worldId2);
    assert.ok(world2Resources.every((r) => r.remaining > 0), 'all world2 resources should remain');

    resources.clearResources();
    chunks.clearAll();
  });
});
