// Server-side chunk management.
// Loads, unloads, saves chunks. Tracks modified state.
const terrain = require('./terrain');

const CHUNK_SIZE = terrain.CHUNK_SIZE;
const WORLD_SIZE = terrain.WORLD_SIZE;
const MAX_CHUNKS_X = Math.ceil(WORLD_SIZE / CHUNK_SIZE); // 64
const MAX_CHUNKS_Y = Math.ceil(WORLD_SIZE / CHUNK_SIZE); // 64

// In-memory chunk cache
const chunkCache = new Map(); // key: "cx,cy" -> chunk data

function chunkKey(cx, cy) {
  return cx + ',' + cy;
}

function isValidChunk(cx, cy) {
  return cx >= 0 && cy >= 0 && cx < MAX_CHUNKS_X && cy < MAX_CHUNKS_Y;
}

function worldToChunk(x, y) {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cy: Math.floor(y / CHUNK_SIZE),
  };
}

function chunkToWorld(cx, cy) {
  return {
    x: cx * CHUNK_SIZE,
    y: cy * CHUNK_SIZE,
  };
}

// Load chunk from cache or generate
function loadChunk(cx, cy, seed, dbChunk = null) {
  if (!isValidChunk(cx, cy)) return null;
  const key = chunkKey(cx, cy);

  if (chunkCache.has(key)) {
    return chunkCache.get(key);
  }

  // Generate from seed
  const chunk = terrain.generateChunk(cx, cy, seed);

  // Apply DB modifications if any
  if (dbChunk) {
    if (dbChunk.modified) {
      chunk.modified = true;
      // Apply heightmap changes
      if (dbChunk.heightmap) {
        try {
          const hm = JSON.parse(dbChunk.heightmap);
          for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
              if (hm[ly] && hm[ly][lx] !== undefined) {
                chunk.heightmap[ly][lx] = hm[ly][lx];
              }
            }
          }
        } catch (e) {
          // Ignore parse errors, use generated
        }
      }
    }
  }

  // Place resources
  chunk.resources = terrain.placeResources(cx, cy, seed, chunk.heightmap, chunk.biomes);

  chunkCache.set(key, chunk);
  return chunk;
}

// Unload chunk (save if modified, then remove from cache)
function unloadChunk(cx, cy, saveCallback) {
  const key = chunkKey(cx, cy);
  const chunk = chunkCache.get(key);
  if (!chunk) return false;

  if (chunk.modified && saveCallback) {
    saveCallback(chunk);
  }

  chunkCache.delete(key);
  return true;
}

// Get height at world position (from cached chunk or generate)
function getHeight(x, y, seed) {
  const { cx, cy } = worldToChunk(x, y);
  if (!isValidChunk(cx, cy)) return 0;
  const chunk = loadChunk(cx, cy, seed);
  if (!chunk) return 0;
  const lx = Math.floor(x - cx * CHUNK_SIZE);
  const ly = Math.floor(y - cy * CHUNK_SIZE);
  if (lx < 0 || lx >= CHUNK_SIZE || ly < 0 || ly >= CHUNK_SIZE) {
    return terrain.terrainHeight(x, y, seed);
  }
  return chunk.heightmap[ly][lx];
}

// Check if chunk is loaded
function isChunkLoaded(cx, cy) {
  return chunkCache.has(chunkKey(cx, cy));
}

// Get all loaded chunk keys
function getLoadedChunks() {
  return [...chunkCache.keys()];
}

// Clear all chunks
function clearAll() {
  chunkCache.clear();
}

// Save chunk data for DB
function chunkToDb(chunk) {
  return {
    cx: chunk.cx,
    cy: chunk.cy,
    modified: chunk.modified,
    heightmap: chunk.modified ? JSON.stringify(chunk.heightmap) : null,
  };
}

module.exports = {
  CHUNK_SIZE,
  WORLD_SIZE,
  MAX_CHUNKS_X,
  MAX_CHUNKS_Y,
  chunkKey,
  isValidChunk,
  worldToChunk,
  chunkToWorld,
  loadChunk,
  unloadChunk,
  getHeight,
  isChunkLoaded,
  getLoadedChunks,
  clearAll,
  chunkToDb,
};
