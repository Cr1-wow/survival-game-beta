// Server-side collision system.
// Terrain height check, slope check, AABB object collision.
const terrain = require('./terrain');
const chunks = require('./chunks');

const TERRAIN_COLLISION_RADIUS = 0.5; // player radius
const MAX_SLOPE = terrain.MAX_SLOPE;

// Check if position is valid (walkable, not in water, within bounds)
function canMoveTo(x, y, seed, objects = []) {
  // Bounds check
  if (x < 0 || x >= terrain.WORLD_SIZE || y < 0 || y >= terrain.WORLD_SIZE) {
    return false;
  }

  // Terrain height check
  const h = chunks.getHeight(x, y, seed);
  if (h < terrain.SEA_LEVEL) return false; // water

  // Slope check
  const s = terrain.slope(x, y, seed);
  if (s > MAX_SLOPE) return false;

  // Object collision (AABB)
  for (const obj of objects) {
    if (obj.x === undefined || obj.y === undefined) continue;
    const dx = x - obj.x;
    const dy = y - obj.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const radius = obj.radius || 1.0;
    if (dist < TERRAIN_COLLISION_RADIUS + radius) {
      return false;
    }
  }

  return true;
}

// Get terrain height at position
function getTerrainHeight(x, y, seed) {
  return chunks.getHeight(x, y, seed);
}

// Check if player can stand at position
function canStandAt(x, y, seed) {
  const h = chunks.getHeight(x, y, seed);
  if (h < terrain.SEA_LEVEL) return false;
  return terrain.isWalkable(x, y, seed);
}

module.exports = {
  canMoveTo,
  getTerrainHeight,
  canStandAt,
  TERRAIN_COLLISION_RADIUS,
  MAX_SLOPE,
};
