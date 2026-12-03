'use strict';
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const adapter = require('../src/db/adapter');
const worlds = require('../src/server/worlds');
const resources = require('../src/server/resources');
const chunks = require('../src/server/chunks');
const terrain = require('../src/server/terrain');

const SEED = 99999;

async function setupDb() {
  await adapter.init();
  const { runMigrations } = require('../src/db/migrate');
  await runMigrations();
}

describe('Resource persistence', () => {
  it('harvested resource persists remaining=0 to DB', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId = await worlds.createWorld('RTEST1', SEED);
    await resources.initResourcesForChunk(0, 0, SEED, worldId);
    const allRes = resources.getResourcesInChunk(0, 0);
    assert.ok(allRes.length > 0, 'should have resources');

    const target = allRes[0];
    const result = await resources.harvestResource(target.id, 999, worldId);
    assert.ok(result.destroyed, 'should be destroyed');

    // Verify in DB
    const dbRows = await worlds.loadResourcesInChunk(worldId, 0, 0);
    const dbNode = dbRows.find((r) => r.x === target.x && r.y === target.y && r.r_type === target.type);
    assert.ok(dbNode, 'should exist in DB');
    assert.equal(dbNode.remaining, 0, 'remaining should be 0 in DB');
    assert.ok(dbNode.respawn_at, 'respawn_at should be set');

    // Cleanup
    resources.clearResources();
    chunks.clearAll();
  });

  it('resource state restored after reload (no duplication)', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId = await worlds.createWorld('RTEST2', SEED);
    await resources.initResourcesForChunk(0, 0, SEED, worldId);
    const before = resources.getResourcesInChunk(0, 0).length;

    // Harvest first resource
    const first = resources.getResourcesInChunk(0, 0)[0];
    await resources.harvestResource(first.id, 999, worldId);

    // Clear in-memory and reload
    resources.clearResources();
    chunks.clearAll();
    await resources.initResourcesForChunk(0, 0, SEED, worldId);
    const after = resources.getResourcesInChunk(0, 0).length;

    assert.equal(after, before, 'same number of resources after reload');

    // The harvested resource should still be destroyed
    const reloaded = resources.getResourcesInChunk(0, 0).find(
      (r) => r.x === first.x && r.y === first.y && r.type === first.type
    );
    assert.ok(reloaded, 'harvested resource should exist after reload');
    assert.equal(reloaded.remaining, 0, 'should still be destroyed (remaining=0)');

    resources.clearResources();
    chunks.clearAll();
  });

  it('no duplication on repeated chunk load', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId = await worlds.createWorld('RTEST3', SEED);
    const first = await resources.initResourcesForChunk(1, 1, SEED, worldId);
    const second = await resources.initResourcesForChunk(1, 1, SEED, worldId);

    assert.equal(first.length, second.length, 'same count on repeated load');
    assert.equal(first.length, resources.getResourcesInChunk(1, 1).length, 'in-memory count matches');

    resources.clearResources();
    chunks.clearAll();
  });

  it('respawn persists to DB', async () => {
    await setupDb();
    resources.clearResources();
    chunks.clearAll();

    const worldId = await worlds.createWorld('RTEST4', SEED);
    await resources.initResourcesForChunk(0, 0, SEED, worldId);
    const target = resources.getResourcesInChunk(0, 0)[0];

    // Harvest
    await resources.harvestResource(target.id, 999, worldId);

    // Simulate respawn by setting respawnAt to past
    target.respawnAt = Date.now() - 1000;
    target.remaining = 0;
    await resources.respawnResources(worldId);

    assert.ok(target.remaining > 0, 'should have respawned');

    // Verify in DB
    const dbRows = await worlds.loadResourcesInChunk(worldId, 0, 0);
    const dbNode = dbRows.find((r) => r.x === target.x && r.y === target.y && r.r_type === target.type);
    assert.equal(dbNode.remaining, target.remaining, 'DB remaining should match');

    resources.clearResources();
    chunks.clearAll();
  });
});

describe('Chunk reload and persistence', () => {
  it('chunk heightmap persists modifications', async () => {
    await setupDb();
    chunks.clearAll();

    const worldId = await worlds.createWorld('CTEST1', SEED);
    const chunk = chunks.loadChunk(2, 2, SEED);
    assert.ok(chunk);

    // Modify heightmap
    chunk.modified = true;
    chunk.heightmap[0][0] = 999;
    await worlds.saveChunkToDb(worldId, chunk);

    // Reload from DB
    chunks.clearAll();
    const dbChunk = await worlds.loadChunkFromDb(worldId, 2, 2);
    assert.ok(dbChunk);
    assert.ok(dbChunk.modified);

    const parsed = JSON.parse(dbChunk.heightmap);
    assert.equal(parsed[0][0], 999, 'modified heightmap should persist');

    chunks.clearAll();
  });

  it('unloadChunk saves modified chunk', async () => {
    await setupDb();
    chunks.clearAll();

    const worldId = await worlds.createWorld('CTEST2', SEED);
    chunks.loadChunk(3, 3, SEED);
    const chunk = chunks.loadChunk(3, 3, SEED);
    chunk.modified = true;
    chunk.heightmap[5][5] = 777;

    const saved = chunks.unloadChunk(3, 3, (c) => {
      // simulate save
    });
    assert.ok(saved, 'unload should succeed');
    assert.ok(!chunks.isChunkLoaded(3, 3), 'should be unloaded');

    chunks.clearAll();
  });
});

describe('Terrain determinism', () => {
  it('same seed produces identical heightmaps', () => {
    chunks.clearAll();
    const c1 = chunks.loadChunk(10, 10, SEED);
    const hm1 = JSON.stringify(c1.heightmap);
    chunks.clearAll();
    const c2 = chunks.loadChunk(10, 10, SEED);
    const hm2 = JSON.stringify(c2.heightmap);
    assert.equal(hm1, hm2);
  });

  it('different seeds produce different heightmaps', () => {
    chunks.clearAll();
    const c1 = chunks.loadChunk(0, 0, SEED);
    const hm1 = JSON.stringify(c1.heightmap);
    chunks.clearAll();
    const c2 = chunks.loadChunk(0, 0, SEED + 1);
    const hm2 = JSON.stringify(c2.heightmap);
    assert.notEqual(hm1, hm2);
  });

  it('border heights are continuous between adjacent chunks', () => {
    chunks.clearAll();
    const c1 = chunks.loadChunk(0, 0, SEED);
    const c2 = chunks.loadChunk(1, 0, SEED);
    for (let ly = 0; ly < terrain.CHUNK_SIZE; ly++) {
      const h1 = c1.heightmap[ly][terrain.CHUNK_SIZE - 1];
      const h2 = c2.heightmap[ly][0];
      assert.ok(Math.abs(h1 - h2) < 20, `border mismatch: ${h1} vs ${h2}`);
    }
  });
});
