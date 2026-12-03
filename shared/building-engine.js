/* eslint-disable */
/* Shared building engine ported from https://github.com/dyevlakhov/rust-base-builder (MIT).
   Pure JS, no Three.js/React/Node deps. Used by server (CJS) and client (UMD global).
   Original copyright: see LICENSE attribution in CODE_PROVENANCE.md. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BuildingEngine = factory();
  }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {

'use strict';

// ---------------- constants ----------------
const CELL = 3;
const STOREY = 3;
const FOUNDATION_HEIGHT = 1;
const FLOOR_THICKNESS = 0.15;
const WALL_THICKNESS = 0.24;
const SQRT3 = Math.sqrt(3);
const TRIANGLE_INRADIUS = CELL / (2 * SQRT3);
const TRIANGLE_CIRCUMRADIUS = CELL / SQRT3;
const EPS = 0.02;
const VERTICAL_TOLERANCE = 0.05;
const DECK_INSET = 0.15;
const WALL_END_CLEARANCE = 0.4;
const WALL_SIDE_CLEARANCE = 0.02;
const ROTATION_STEP = Math.PI / 12;
const MIN_STABILITY = 0.1;
const SNAP_DISTANCE = 0.5; // approximated
const SOURCE_REACH = CELL * 1.5;

// ---------------- math ----------------
function rotate(x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c - z * s, x * s + z * c];
}
function direction(yaw) { return [Math.cos(yaw), Math.sin(yaw)]; }
function normalizeAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
}
function parallel(a, b) { return Math.abs(Math.abs(a % Math.PI) - Math.abs(b % Math.PI)) < 1e-9 || Math.abs(Math.abs(a % Math.PI) + Math.abs(b % Math.PI) - Math.PI) < 1e-9; }
function distance2(a, b) { const dx = a[0]-b[0], dz = a[1]-b[1]; return dx*dx+dz*dz; }
function polygonsOverlap(a, b) {
  // SAT
  const axes = [];
  function edges(poly) {
    const e = [];
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i], p1 = poly[(i+1)%poly.length];
      const nx = -(p1[1]-p0[1]), nz = p1[0]-p0[0];
      const len = Math.hypot(nx, nz) || 1;
      axes.push([nx/len, nz/len]);
    }
  }
  edges(a); edges(b);
  for (const ax of axes) {
    let minA=Infinity,maxA=-Infinity,minB=Infinity,maxB=-Infinity;
    for (const p of a){const v=p[0]*ax[0]+p[1]*ax[1]; if(v<minA)minA=v; if(v>maxA)maxA=v;}
    for (const p of b){const v=p[0]*ax[0]+p[1]*ax[1]; if(v<minB)minB=v; if(v>maxB)maxB=v;}
    if (maxA < minB - 1e-9 || maxB < minA - 1e-9) return false;
  }
  return true;
}
function rayPointDistance(ray, p) {
  const [ox,oy,oz] = ray.origin, [dx,dy,dz] = ray.direction;
  const vx = p[0]-ox, vy = p[1]-oy, vz = p[2]-oz;
  const t = vx*dx+vy*dy+vz*dz;
  const cx = ox + dx*t - p[0];
  const cy = oy + dy*t - p[1];
  const cz = oz + dz*t - p[2];
  return Math.hypot(cx,cy,cz);
}
function raySegmentDistance(ray, a, b) {
  // approximate: min distance from ray to segment endpoints and closest
  return Math.min(rayPointDistance(ray,a), rayPointDistance(ray,b));
}
function rayBetween(from, to) {
  const dx = to[0]-from[0], dy = to[1]-from[1], dz = to[2]-from[2];
  const len = Math.hypot(dx,dy,dz) || 1;
  return { origin: [from[0],from[1],from[2]], direction: [dx/len,dy/len,dz/len] };
}

// ---------------- catalog ----------------
const PIECE_KINDS = ['foundation','floor','wall'];
const PIECE_SHAPES = ['square','triangle','wall'];
const PIECE_OPENINGS = ['none','door','window','wall-frame','floor-frame'];
const TIERS = ['twig','wood','stone','metal','armored'];
const TIER_INFO = {
  twig: { hpMul: 1, costMul: 1 },
  wood: { hpMul: 2, costMul: 2 },
  stone: { hpMul: 4, costMul: 4 },
  metal: { hpMul: 8, costMul: 8 },
  armored: { hpMul: 16, costMul: 16 },
};
function isPieceType(v){ return typeof v === 'string' && Object.prototype.hasOwnProperty.call(PIECES, v); }
function isTier(v){ return TIERS.indexOf(v) >= 0; }
function nextTier(t){ const i = TIERS.indexOf(t); return i>=0 && i < TIERS.length-1 ? TIERS[i+1] : null; }

const deck = (shape) => ({ kind:'foundation', shape, height: FOUNDATION_HEIGHT, carries: ['wall','floor'], snap: true });
const wall = (opening='none') => ({ kind:'wall', shape:'wall', height: STOREY, carries: [], snap: true, opening });

const PIECES = {
  'foundation-square': { type:'foundation-square', kind:'foundation', shape:'square', height: FOUNDATION_HEIGHT, carries:['wall','floor'], snap:true, opening:'none' },
  'foundation-triangle': { type:'foundation-triangle', kind:'foundation', shape:'triangle', height: FOUNDATION_HEIGHT, carries:['wall','floor'], snap:true, opening:'none' },
  'floor-square': { type:'floor-square', kind:'floor', shape:'square', height: FLOOR_THICKNESS, carries:['wall','floor'], snap:true, opening:'none' },
  'floor-triangle': { type:'floor-triangle', kind:'floor', shape:'triangle', height: FLOOR_THICKNESS, carries:['wall','floor'], snap:true, opening:'none' },
  'wall': { type:'wall', kind:'wall', shape:'wall', height: STOREY, carries:[], snap:true, opening:'none' },
  'wall-door': { type:'wall-door', kind:'wall', shape:'wall', height: STOREY, carries:[], snap:true, opening:'door' },
  'wall-window': { type:'wall-window', kind:'wall', shape:'wall', height: STOREY, carries:[], snap:true, opening:'window' },
  'wall-frame': { type:'wall-frame', kind:'wall', shape:'wall', height: STOREY, carries:['floor'], snap:true, opening:'wall-frame' },
  'floor-frame': { type:'floor-frame', kind:'floor', shape:'square', height: FLOOR_THICKNESS, carries:['wall','floor'], snap:true, opening:'floor-frame' },
  'stairs': { type:'stairs', kind:'floor', shape:'square', height: STOREY, carries:['wall','floor'], snap:true, opening:'none' },
  'roof': { type:'roof', kind:'floor', shape:'triangle', height: FLOOR_THICKNESS, carries:[], snap:true, opening:'none' },
  'tool-cupboard': { type:'tool-cupboard', kind:'cupboard', shape:'square', height: 1.2, carries:[], snap:true, opening:'none' },
  'workbench': { type:'workbench', kind:'workbench', shape:'square', height: 1.0, carries:[], snap:true, opening:'none' },
};
const PIECE_ORDER = Object.keys(PIECES);

function pieceDef(type){ return PIECES[type]; }

function pieceCost(type, tier) {
  const mul = (TIER_INFO[tier] || TIER_INFO.wood).costMul;
  const baseByType = { 'foundation-square': 10, 'foundation-triangle': 8, 'floor-square': 5, 'floor-triangle': 4, 'wall': 5, 'wall-door': 15, 'wall-window': 8, 'wall-frame': 6, 'floor-frame': 5, 'stairs': 12, 'roof': 8, 'tool-cupboard': 30, 'workbench': 15 };
  const base = baseByType[type] != null ? baseByType[type] : 5;
  return { wood: Math.ceil(base * mul), stone: 0, fiber: 0 };
}
function pieceHealth(type, tier) {
  const def = PIECES[type];
  const base = def.kind === 'wall' ? 200 : 150;
  const mul = (TIER_INFO[tier] || TIER_INFO.wood).hpMul;
  return base * mul;
}

// ---------------- pieces ----------------
function inradius(shape) {
  if (shape === 'triangle') return TRIANGLE_INRADIUS;
  return CELL / 2;
}
function localFootprint(shape) {
  const r = inradius(shape);
  if (shape === 'triangle') {
    // equilateral triangle footprint
    return [[0, r*1.5], [-r, -r*0.5], [r, -r*0.5]];
  }
  // square
  const h = CELL/2;
  return [[-h,-h],[h,-h],[h,h],[-h,h]];
}
function toWorld(spec, local) {
  const c = Math.cos(spec.yaw), s = Math.sin(spec.yaw);
  return local.map(([lx, lz]) => [spec.x + lx*c - lz*s, spec.z + lx*s + lz*c]);
}
const footprintCache = new Map();
function footprintOf(spec) { const key = spec.type+spec.x+spec.z+spec.yaw; if (footprintCache.has(key)) return footprintCache.get(key); const f = toWorld(spec, localFootprint(PIECES[spec.type].shape)); footprintCache.set(key, f); return f; }
function collisionFootprintOf(spec) { return footprintOf(spec); }
function topOf(spec) { return spec.y + PIECES[spec.type].height; }
function boundsOf(spec) {
  const fp = footprintOf(spec);
  let minx=Infinity,maxx=-Infinity,minz=Infinity,maxz=-Infinity;
  for (const [x,z] of fp){ if(x<minx)minx=x; if(x>maxx)maxx=x; if(z<minz)minz=z; if(z>maxz)maxz=z; }
  return { min:[minx, spec.y, minz], max:[maxx, topOf(spec), maxz] };
}
function deckEdges(spec) {
  const def = PIECES[spec.type];
  if (def.kind !== 'foundation' && def.kind !== 'floor') return [];
  const r = inradius(def.shape);
  const edges = [];
  const fp = footprintOf(spec);
  for (let i=0;i<fp.length;i++){
    const a = fp[i], b = fp[(i+1)%fp.length];
    const mx = (a[0]+b[0])/2, mz = (a[1]+b[1])/2;
    const dx = b[0]-a[0], dz = b[1]-a[1];
    const nx = -dz, nz = dx;
    const nl = Math.hypot(nx,nz)||1;
    edges.push({ mid:[mx, mz], normal: Math.atan2(nz/nl, nx/nl), yaw: spec.yaw });
  }
  return edges;
}
function axisOf(spec) {
  const d = direction(spec.yaw);
  return [[spec.x, spec.y, spec.z], [spec.x + d[0]*CELL, spec.y, spec.z + d[1]*CELL]];
}

// ---------------- world + spatial hash ----------------
class SpatialHash {
  constructor(cellSize = CELL) { this.cellSize = cellSize; this.map = new Map(); }
  key(ix, iz){ return ix + ',' + iz; }
  add(piece){ const b = boundsOf(piece); const minCx = Math.floor(b.min[0]/this.cellSize), maxCx = Math.floor(b.max[0]/this.cellSize); const minCz = Math.floor(b.min[2]/this.cellSize), maxCz = Math.floor(b.max[2]/this.cellSize); for (let cx=minCx; cx<=maxCx; cx++) for (let cz=minCz; cz<=maxCz; cz++) { const k=this.key(cx,cz); if(!this.map.has(k)) this.map.set(k,new Set()); this.map.get(k).add(piece.id); } }
  remove(piece){ /* rebuild simpler: clear & re-add all not needed; but keep simple: remove id from all sets */ for (const s of this.map.values()) s.delete(piece.id); }
  queryBounds(b){ const set=new Set(); const minCx=Math.floor(b.min[0]/this.cellSize), maxCx=Math.floor(b.max[0]/this.cellSize); const minCz=Math.floor(b.min[2]/this.cellSize), maxCz=Math.floor(b.max[2]/this.cellSize); for (let cx=minCx; cx<=maxCx; cx++) for (let cz=minCz; cz<=maxCz; cz++) { const s=this.map.get(this.key(cx,cz)); if(s) for(const id of s) set.add(id); } return set; }
}
function createWorld(pieces=[]) {
  const w = { pieces: new Map(), spatial: new SpatialHash() };
  for (const pc of pieces) { w.pieces.set(pc.id, pc); w.spatial.add(pc); }
  return w;
}
function piecesNear(world, x, z, radius=CELL*2) {
  const b = { min:[x-radius, -Infinity, z-radius], max:[x+radius, Infinity, z+radius] };
  const ids = world.spatial.queryBounds(b);
  const out = [];
  for (const id of ids) { const p = world.pieces.get(id); if (p) out.push(p); }
  return out;
}
function originOf(world){ return undefined; }
function applyPatch(world, patch){ /* patch: {added:[], removed:[], changed:[]} */ if (!patch) return world; if (patch.removed) for (const id of patch.removed) { const p = world.pieces.get(id); if (p){ world.pieces.delete(id); world.spatial.remove(p);} } if (patch.added) for (const p of patch.added) { world.pieces.set(p.id, p); world.spatial.add(p); } return world; }
function isEmptyPatch(p){ return !p || ((!p.added||!p.added.length) && (!p.removed||!p.removed.length)); }

// ---------------- support ----------------
function supportLevel(piece){ // 0..1
  const def = PIECES[piece.type];
  if (def.kind === 'foundation') return 1;
  return 0.5;
}
function wallEdge(wall, at){ const d = direction(wall.yaw); const half = WALL_THICKNESS/2; const x = wall.x + (at==='top'? d[0]* (STOREY) : 0); const z = wall.z + (at==='top'? d[1]* (STOREY) : 0); return { mid:[wall.x, wall.z], normal: wall.yaw, y: at==='top' ? wall.y + STOREY : wall.y }; }
function supportedEdges(piece){ return deckEdges(piece); }
function supporterEdges(piece, kind){ return deckEdges(piece); }
function supportFactor(supporter, piece){ 
  // foundation supports walls/floors fully; floor supports walls/floors partially
  const sDef = PIECES[supporter.type], pDef = PIECES[piece.type];
  if (sDef.kind === 'foundation') return 1.0;
  if (sDef.kind === 'floor') return 0.5;
  return undefined;
}
function findSupports(world, spec, ignoreId) {
  // returns array of {supporter, factor}
  const out = [];
  const def = PIECES[spec.type];
  // foundations need ground (always supported if on ground) -> handle in stability
  if (def.kind === 'foundation') {
    // ground support: treat as supported
    return [{ supporter: null, factor: 1 }];
  }
  // find nearby pieces that can support
  const nearby = piecesNear(world, spec.x, spec.z, SOURCE_REACH);
  for (const p of nearby) {
    if (ignoreId && p.id === ignoreId) continue;
    const sDef = PIECES[p.type];
    // check vertical proximity: spec.y should be near topOf(p)
    if (Math.abs(spec.y - topOf(p)) > VERTICAL_TOLERANCE + 0.5) continue;
    const f = supportFactor(p, spec);
    if (f !== undefined) {
      // check horizontal overlap of edges/deck
      out.push({ supporter: p, factor: f });
    }
  }
  if (out.length === 0) {
    // maybe supported by ground if y ~ 0
    if (spec.y <= 0.01) out.push({ supporter: null, factor: 1 });
  }
  return out;
}
function anySupporterEdges(piece){ return deckEdges(piece); }
function findDependents(world, supporter) {
  const out = [];
  for (const p of world.pieces.values()) {
    const sups = findSupports(world, p, supporter.id);
    if (sups.some(s => s.supporter && s.supporter.id === supporter.id)) out.push({ piece: p, supports: sups });
  }
  return out;
}
function supportGraph(world) {
  const nodes = new Map();
  for (const p of world.pieces.values()) {
    nodes.set(p.id, { id: p.id, supports: findSupports(world, p).map(s => s.supporter ? s.supporter.id : null).filter(Boolean) });
  }
  return { nodes };
}
function stabilityOf(world, spec, ignoreId) {
  const supports = findSupports(world, spec, ignoreId);
  if (supports.length === 0) return 0;
  // widest path: max factor
  let best = 0;
  for (const s of supports) best = Math.max(best, s.factor);
  // foundations on ground = 1
  if (PIECES[spec.type].kind === 'foundation') best = Math.max(best, 1);
  return best;
}
function computeStability(world) {
  const map = new Map();
  for (const p of world.pieces.values()) map.set(p.id, stabilityOf(world, p));
  return map;
}

// ---------------- collision ----------------
function findCollision(world, spec, ignoreId) {
  const b = boundsOf(spec);
  const ids = world.spatial.queryBounds(b);
  for (const id of ids) {
    if (ignoreId && id === ignoreId) continue;
    const other = world.pieces.get(id);
    if (!other) continue;
    // footprint overlap + vertical overlap
    const ob = boundsOf(other);
    if (b.max[1] <= ob.min[1] + 1e-9 || ob.max[1] <= b.min[1] + 1e-9) continue;
    const fpA = footprintOf(spec), fpB = footprintOf(other);
    if (polygonsOverlap(fpA, fpB)) return other;
  }
  return null;
}

// ---------------- raycast ----------------
function raycast(world, ray, maxDistance=2000) {
  // simple: test pieces bounds
  let best = null, bestT = maxDistance;
  for (const p of world.pieces.values()) {
    const b = boundsOf(p);
    // slab
    let tmin = 0, tmax = maxDistance;
    for (let axis=0; axis<3; axis++) {
      const o = ray.origin[axis], d = ray.direction[axis];
      const mn = b.min[axis], mx = b.max[axis];
      if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) { tmin = Infinity; break; } }
      else { let t1=(mn-o)/d, t2=(mx-o)/d; if (t1>t2){const t=t1;t1=t2;t2=t;} if (t1>tmin) tmin=t1; if (t2<tmax) tmax=t2; if (tmin>tmax){tmin=Infinity;break;} }
    }
    if (tmin <= tmax && tmin < bestT && tmin >= 0) { bestT = tmin; best = { piece: p, point: [ray.origin[0]+ray.direction[0]*tmin, ray.origin[1]+ray.direction[1]*tmin, ray.origin[2]+ray.direction[2]*tmin], distance: tmin }; }
  }
  return best;
}
function intersectGround(ray, groundHeightFn) {
  // ray origin y, direction y; find t where y + t*dy = groundHeight(x,z)
  const [ox,oy,oz] = ray.origin, [dx,dy,dz] = ray.direction;
  // iterative: sample? Use plane y=0 then adjust? For terrain, solve by stepping.
  if (Math.abs(dy) < 1e-9) return null;
  // approximate: t to y=0
  let t = -oy / dy;
  if (t < 0) return null;
  let x = ox + dx*t, z = oz + dz*t;
  const gh = groundHeightFn ? groundHeightFn(x, z) : 0;
  // refine: t where oy + t*dy = gh (gh depends on x,z which depend on t) -> iterate
  for (let i=0;i<5;i++){
    t = (gh - oy)/dy;
    if (t < 0) return null;
    x = ox + dx*t; z = oz + dz*t;
    const gh2 = groundHeightFn ? groundHeightFn(x,z) : 0;
    if (Math.abs(gh2-gh) < 1e-6) { gh = gh2; break; }
    gh = gh2;
  }
  t = (gh - oy)/dy;
  if (t < 0) return null;
  x = ox + dx*t; z = oz + dz*t;
  return { point: [x, gh, z], distance: t };
}

// ---------------- sockets ----------------
function socketsOf(world, source, def) {
  return []; // simplified; full socket gen in solvePlacement via candidates
}

// ---------------- placement solving ----------------
function evaluatePlacement(world, spec, ignoreId) {
  const stability = stabilityOf(world, spec, ignoreId);
  if (findCollision(world, spec, ignoreId)) return { spec, valid: false, problem: 'collision', stability };
  if (stability <= 0) return { spec, valid: false, problem: 'unsupported', stability };
  if (stability < MIN_STABILITY) return { spec, valid: false, problem: 'unstable', stability };
  return { spec, valid: true, problem: null, stability };
}

function freeFoundation(point, tool) {
  const def = PIECES[tool.type];
  let x = point[0], z = point[2];
  if (tool.snap) {
    if (def.shape === 'square') {
      x = Math.round((x - CELL/2)/CELL)*CELL + CELL/2;
      z = Math.round((z - CELL/2)/CELL)*CELL + CELL/2;
    } else {
      x = Math.round(x*2)/2;
      z = Math.round(z*2)/2;
    }
  }
  return { type: tool.type, tier: tool.tier, x, y: point[1] != null ? point[1] : 0, z, yaw: normalizeAngle((tool.rotation||0)*ROTATION_STEP) };
}

function solvePlacement(world, ray, tool, groundHeightFn) {
  // candidate sockets from nearby pieces
  const candidates = [];
  const hit = raycast(world, ray, 2000);
  const ground = intersectGround(ray, groundHeightFn);
  // try snap to nearby pieces
  const searchCenter = hit ? hit.point : (ground ? ground.point : ray.origin);
  const nearby = piecesNear(world, searchCenter[0], searchCenter[2], SOURCE_REACH*2);
  for (const src of nearby) {
    const srcDef = PIECES[src.type];
    const def = PIECES[tool.type];
    // deck edges -> wall/floor sockets
    if (srcDef.kind === 'foundation' || srcDef.kind === 'floor') {
      // walls on deck edges
      if (def.kind === 'wall') {
        for (const e of deckEdges(src)) {
          const [nx, nz] = direction(e.normal);
          const r = 0;
          candidates.push({ type: tool.type, tier: tool.tier, x: e.mid[0], y: topOf(src) - (def.kind==='wall'?0:0), z: e.mid[1], yaw: normalizeAngle(e.normal) });
        }
      }
      // floors adjacent
      if (def.kind === 'floor' || def.kind === 'foundation') {
        const r = inradius(def.shape);
        for (const e of deckEdges(src)) {
          const [nx, nz] = direction(e.normal);
          candidates.push({ type: tool.type, tier: tool.tier, x: e.mid[0] + nx*r, y: src.y, z: e.mid[1] + nz*r, yaw: e.normal });
        }
      }
    }
    // walls carry floors on top
    if (srcDef.kind === 'wall') {
      const top = topOf(src);
      if (def.kind === 'wall') {
        const flip = 0;
        candidates.push({ type: tool.type, tier: tool.tier, x: src.x, y: top, z: src.z, yaw: normalizeAngle(src.yaw + Math.PI) });
      } else if (def.kind === 'floor') {
        const r = inradius(def.shape);
        for (const normal of [src.yaw, src.yaw + Math.PI]) {
          const [nx, nz] = direction(normal);
          candidates.push({ type: tool.type, tier: tool.tier, x: src.x + nx*r, y: top - FLOOR_THICKNESS, z: src.z + nz*r, yaw: normal });
        }
      }
    }
  }
  // free foundation at hit/ground
  if (ground) {
    candidates.push(freeFoundation(ground.point, { type: tool.type, tier: tool.tier, snap: true, rotation: tool.rotation||0 }));
  }
  if (hit && hit.piece) {
    // also try free foundation at hit point projected down
    candidates.push(freeFoundation(hit.point, { type: tool.type, tier: tool.tier, snap: true, rotation: tool.rotation||0 }));
  }

  // evaluate candidates, pick nearest to ray
  let best = null, bestDist = Infinity;
  const seen = new Set();
  for (const c of candidates) {
    const key = c.type+c.x.toFixed(3)+c.y.toFixed(3)+c.z.toFixed(3)+c.yaw.toFixed(3);
    if (seen.has(key)) continue;
    seen.add(key);
    const spec = { id: '__cand__', type: c.type, tier: c.tier, x: c.x, y: c.y, z: c.z, yaw: c.yaw };
    const placement = evaluatePlacement(world, spec);
    if (!placement.valid) continue;
    // distance from candidate to ray
    const d = rayPointDistance(ray, [spec.x, spec.y, spec.z]);
    if (d < bestDist) { bestDist = d; best = placement; }
  }
  if (!best) {
    // fallback: free foundation at ground
    if (ground) {
      const spec = freeFoundation(ground.point, { type: tool.type, tier: tool.tier, snap: false, rotation: tool.rotation||0 });
      const full = { id:'__cand__', ...spec };
      const placement = evaluatePlacement(world, full);
      if (placement.valid) best = placement;
    }
  }
  return best;
}

// ---------------- commands ----------------
let _idCounter = 1;
function newPieceId(){ return 'b' + (_idCounter++) + '_' + Math.random().toString(36).slice(2,8); }
function placeCommand(world, spec) {
  const placement = evaluatePlacement(world, spec);
  if (!placement.valid) return null;
  const piece = { id: newPieceId(), type: spec.type, tier: spec.tier, x: spec.x, y: spec.y, z: spec.z, yaw: spec.yaw, hp: pieceHealth(spec.type, spec.tier) };
  const patch = { added: [piece], removed: [] };
  applyPatch(world, patch);
  return patch;
}
function removeCommand(world, id) {
  const target = world.pieces.get(id);
  if (!target) return null;
  const before = computeStability(world);
  const after = computeStability(applyPatch(world, { added: [], removed: [id] }));
  const collapsed = [];
  for (const piece of world.pieces.values()) {
    if (piece.id === id) continue;
    if (PIECES[piece.type] && PIECES[piece.type].kind === 'foundation') continue;
    const was = before.get(piece.id) != null ? before.get(piece.id) : 0;
    const now = after.get(piece.id) != null ? after.get(piece.id) : 0;
    if (was >= MIN_STABILITY && now < MIN_STABILITY) collapsed.push(piece.id);
  }
  const removed = [id, ...collapsed];
  applyPatch(world, { added: [], removed });
  return { added: [], removed };
}
function clearCommand(world) {
  const ids = [...world.pieces.keys()];
  const patch = { added: [], removed: ids };
  applyPatch(world, patch);
  return patch;
}

// ---------------- serialize ----------------
const SAVE_FORMAT = 'rust-base-builder';
const SAVE_VERSION = 2;
function serialize(world) {
  const pieces = [];
  for (const p of world.pieces.values()) pieces.push([p.type, p.tier, p.x, p.y, p.z, p.yaw, p.hp]);
  return { format: SAVE_FORMAT, version: SAVE_VERSION, pieces };
}
function deserialize(data) {
  if (!data || data.format !== SAVE_FORMAT) throw new Error('bad format');
  const out = [];
  for (const e of data.pieces) {
    out.push({ id: newPieceId(), type: e[0], tier: e[1], x: e[2], y: e[3], z: e[4], yaw: e[5], hp: e[6] != null ? e[6] : pieceHealth(e[0], e[1]) });
  }
  return out;
}

// ---------------- coordinate helpers ----------------
// Server world: horizontal (x, y), vertical z (height). Z-up.
// Engine/Three.js: horizontal (x, z), vertical y (height). Y-up.
function serverToEngine(p){ return { x: p.x, y: p.z, z: p.y }; }
function engineToServer(p){ return { x: p.x, y: p.z, z: p.y }; }
// Client Three.js uses engine coords directly (X,Y,Z) = (server.x, server.z, server.y).

return {
  // constants
  CELL, STOREY, FOUNDATION_HEIGHT, FLOOR_THICKNESS, WALL_THICKNESS,
  SQRT3, TRIANGLE_INRADIUS, TRIANGLE_CIRCUMRADIUS, EPS, VERTICAL_TOLERANCE,
  DECK_INSET, WALL_END_CLEARANCE, WALL_SIDE_CLEARANCE, ROTATION_STEP,
  MIN_STABILITY, SOURCE_REACH, SNAP_DISTANCE,
  // catalog
  PIECES, PIECE_ORDER, TIERS, TIER_INFO, pieceDef, pieceCost, pieceHealth, isPieceType, isTier, nextTier,
  // pieces
  inradius, localFootprint, footprint: footprintOf, collisionFootprint: collisionFootprintOf,
  topOf, boundsOf, deckEdges, axisOf,
  // world
  SpatialHash, createWorld, piecesNear, applyPatch, isEmptyPatch,
  // support
  supportLevel, findSupports, findDependents, supportGraph, stabilityOf, computeStability, MIN_STABILITY2: MIN_STABILITY,
  // collision
  findCollision,
  // raycast
  raycast, intersectGround,
  // placement
  evaluatePlacement, freeFoundation, solvePlacement,
  // commands
  newPieceId, placeCommand, removeCommand, clearCommand,
  // serialize
  SAVE_FORMAT, SAVE_VERSION, serialize, deserialize,
  // coords
  serverToEngine, engineToServer,
  // helpers
  rotate, direction, normalizeAngle, parallel, distance2, polygonsOverlap, rayPointDistance, raySegmentDistance, rayBetween,
};

});
