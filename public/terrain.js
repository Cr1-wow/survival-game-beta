// Terrain generation — shared algorithm (client-side ES module).
// Must produce identical results to src/server/terrain.js.

export const CHUNK_SIZE = 64;
export const WORLD_SIZE = 4096;
export const MAX_HEIGHT = 256;
export const SEA_LEVEL = 32;

export function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildPermutation(seed) {
  const rng = createRng(seed);
  const perm = [];
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  return perm;
}

const permCache = new Map();
export function getPerm(seed) {
  if (!permCache.has(seed)) permCache.set(seed, buildPermutation(seed));
  return permCache.get(seed);
}

const GRAD2 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

function gradDot(perm, xi, yi, x, y) {
  const idx = perm[(perm[xi & 255] + (yi & 255)) & 511] % 8;
  const g = GRAD2[idx];
  return g[0] * x + g[1] * y;
}

export function perlin2d(x, y, perm) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const u = fade(xf);
  const v = fade(yf);
  const x1 = lerp(gradDot(perm, X, Y, xf, yf), gradDot(perm, X + 1, Y, xf - 1, yf), u);
  const x2 = lerp(gradDot(perm, X, Y + 1, xf, yf - 1), gradDot(perm, X + 1, Y + 1, xf - 1, yf - 1), u);
  return lerp(x1, x2, v);
}

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + t * (b - a); }

export function fbm(x, y, perm, octaves, persistence, scale) {
  let total = 0;
  let amplitude = 1;
  let frequency = scale;
  let maxValue = 0;
  for (let i = 0; i < octaves; i++) {
    total += perlin2d(x * frequency, y * frequency, perm) * amplitude;
    maxValue += amplitude;
    amplitude *= persistence;
    frequency *= 2;
  }
  return total / maxValue;
}

export function terrainHeight(x, y, seed) {
  const perm = getPerm(seed);
  let h = fbm(x, y, perm, 6, 0.5, 0.003);
  const ridge = fbm(x + 1000, y + 1000, perm, 4, 0.4, 0.008);
  h = h * 0.7 + Math.abs(ridge) * 0.3;
  h = (h + 1) * 0.5;
  h = h * MAX_HEIGHT;
  if (h < SEA_LEVEL) h = SEA_LEVEL + (h - SEA_LEVEL) * 0.3;
  return Math.round(h * 10) / 10;
}

export function biome(x, y, height, seed) {
  const perm = getPerm(seed);
  const moisture = fbm(x, y, perm, 4, 0.5, 0.005);
  const m = (moisture + 1) * 0.5;
  if (height < SEA_LEVEL + 2) return 'water';
  if (height < SEA_LEVEL + 8) return 'beach';
  if (height > 180) return 'mountain';
  if (height > 140) return 'rocky';
  if (m > 0.6) return 'forest';
  if (m > 0.4) return 'plains';
  return 'desert';
}

export function slope(x, y, seed) {
  const delta = 1;
  const hL = terrainHeight(x - delta, y, seed);
  const hR = terrainHeight(x + delta, y, seed);
  const hD = terrainHeight(x, y - delta, seed);
  const hU = terrainHeight(x, y + delta, seed);
  const dx = (hR - hL) / (2 * delta);
  const dy = (hU - hD) / (2 * delta);
  const gradient = Math.sqrt(dx * dx + dy * dy);
  return Math.atan(gradient) * (180 / Math.PI);
}

export const MAX_SLOPE = 45;
export function isWalkable(x, y, seed) {
  const h = terrainHeight(x, y, seed);
  if (h < SEA_LEVEL) return false;
  return slope(x, y, seed) <= MAX_SLOPE;
}

export function generateChunk(cx, cy, seed) {
  const heightmap = [];
  const biomes = [];
  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    const row = [];
    const brow = [];
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = cx * CHUNK_SIZE + lx;
      const wy = cy * CHUNK_SIZE + ly;
      const h = terrainHeight(wx, wy, seed);
      row.push(h);
      brow.push(biome(wx, wy, h, seed));
    }
    heightmap.push(row);
    biomes.push(brow);
  }
  return { cx, cy, heightmap, biomes, modified: false };
}
