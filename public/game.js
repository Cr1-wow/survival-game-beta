import * as THREE from 'three';
import { terrainHeight, CHUNK_SIZE, WORLD_SIZE, SEA_LEVEL, biome } from './terrain.js';

const SCALE = 0.01;
const STICK_MAX = 60;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 12, 9);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(50, 80, 40);
sun.castShadow = true;
scene.add(sun, new THREE.AmbientLight(0x606080, 1.5));
scene.fog = new THREE.FogExp2(0x87ceeb, 0.003);

// ---- terrain chunk meshes with LOD ----
const chunkMeshes = new Map();
const chunkGeometryCache = new Map();
const chunkLOD = new Map();

const LOD_DISTANCES = [80, 160, 9999];
const LOD_SEGMENTS = [64, 32, 16];
const SKIRT_DEPTH = 2;

const biomeColors = {
  water: [0.1, 0.3, 0.6],
  beach: [0.8, 0.7, 0.5],
  plains: [0.3, 0.6, 0.2],
  forest: [0.1, 0.4, 0.15],
  desert: [0.8, 0.7, 0.4],
  rocky: [0.5, 0.5, 0.5],
  mountain: [0.6, 0.6, 0.65],
};

function getLODLevel(cx, cy, playerX, playerZ) {
  const chunkCenterX = (cx * CHUNK_SIZE - WORLD_SIZE / 2 + CHUNK_SIZE / 2) * SCALE;
  const chunkCenterZ = (cy * CHUNK_SIZE - WORLD_SIZE / 2 + CHUNK_SIZE / 2) * SCALE;
  const dist = Math.hypot(playerX - chunkCenterX, playerZ - chunkCenterZ);
  for (let i = 0; i < LOD_DISTANCES.length; i++) {
    if (dist < LOD_DISTANCES[i]) return i;
  }
  return LOD_SEGMENTS.length - 1;
}

function getChunkGeometry(cx, cy, lod) {
  const key = cx + ',' + cy + ':' + lod;
  if (chunkGeometryCache.has(key)) return chunkGeometryCache.get(key);

  const chunkData = Net.state.chunks.get(cx + ',' + cy);
  if (!chunkData) return null;

  const { heightmap, biomes } = chunkData;
  const size = CHUNK_SIZE;
  const segments = LOD_SEGMENTS[lod];
  const step = size / segments;

  const geometry = new THREE.PlaneGeometry(size * SCALE, size * SCALE, segments, segments);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  for (let iy = 0; iy <= segments; iy++) {
    for (let ix = 0; ix <= segments; ix++) {
      const idx = iy * (segments + 1) + ix;
      const hx = Math.min(size - 1, Math.floor(ix * step));
      const hy = Math.min(size - 1, Math.floor(iy * step));
      const h = heightmap[hy] ? heightmap[hy][hx] : 0;
      positions.setZ(idx, h * SCALE);
      const b = biomes[hy] ? biomes[hy][hx] : 'plains';
      const col = biomeColors[b] || [0.3, 0.6, 0.2];
      colors[idx * 3] = col[0];
      colors[idx * 3 + 1] = col[1];
      colors[idx * 3 + 2] = col[2];
    }
  }

  // Skirt: lower border vertices to fill gaps
  const edgeSet = new Set();
  for (let ix = 0; ix <= segments; ix++) {
    edgeSet.add(ix);
    edgeSet.add(segments * (segments + 1) + ix);
  }
  for (let iy = 0; iy <= segments; iy++) {
    edgeSet.add(iy * (segments + 1));
    edgeSet.add(iy * (segments + 1) + segments);
  }
  for (const idx of edgeSet) {
    const currentZ = positions.getZ(idx);
    positions.setZ(idx, currentZ - SKIRT_DEPTH * SCALE);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  chunkGeometryCache.set(key, geometry);
  return geometry;
}

function updateChunks(playerX, playerZ) {
  const loadedChunks = new Set(Net.state.chunks.keys());

  for (const [key, mesh] of chunkMeshes) {
    if (!loadedChunks.has(key)) {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      chunkMeshes.delete(key);
      chunkLOD.delete(key);
      for (const lod of [0, 1, 2]) {
        chunkGeometryCache.delete(key + ':' + lod);
      }
    }
  }

  for (const key of loadedChunks) {
    const [cx, cy] = key.split(',').map(Number);
    const lod = getLODLevel(cx, cy, playerX, playerZ);

    if (!chunkMeshes.has(key)) {
      const geometry = getChunkGeometry(cx, cy, lod);
      if (!geometry) continue;

      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        (cx * CHUNK_SIZE - WORLD_SIZE / 2) * SCALE,
        0,
        (cy * CHUNK_SIZE - WORLD_SIZE / 2) * SCALE
      );
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      chunkMeshes.set(key, mesh);
      chunkLOD.set(key, lod);
    } else {
      const currentLOD = chunkLOD.get(key);
      if (currentLOD !== lod) {
        const mesh = chunkMeshes.get(key);
        const newGeometry = getChunkGeometry(cx, cy, lod);
        if (newGeometry) {
          if (mesh.geometry) mesh.geometry.dispose();
          mesh.geometry = newGeometry;
          chunkLOD.set(key, lod);
        }
      }
    }
  }
}

// ---- InstancedMesh for resources ----
const resourceMeshes = new Map();
const resourceInstanceIds = new Map(); // type -> [nodeId,...]
const resourceGeometry = {
  tree: new THREE.CylinderGeometry(0.15, 0.1, 1.5, 6),
  bush: new THREE.SphereGeometry(0.3, 6, 4),
  rock_small: new THREE.DodecahedronGeometry(0.2, 0),
  rock_large: new THREE.DodecahedronGeometry(0.5, 0),
  ore_iron: new THREE.BoxGeometry(0.4, 0.3, 0.4),
  ore_stone: new THREE.BoxGeometry(0.3, 0.2, 0.3),
};
const resourceMaterial = {
  tree: new THREE.MeshStandardMaterial({ color: 0x2d5a1e, roughness: 0.9 }),
  bush: new THREE.MeshStandardMaterial({ color: 0x3a7a2a, roughness: 0.8 }),
  rock_small: new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.9 }),
  rock_large: new THREE.MeshStandardMaterial({ color: 0x606060, roughness: 0.95 }),
  ore_iron: new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.7, metalness: 0.3 }),
  ore_stone: new THREE.MeshStandardMaterial({ color: 0x909090, roughness: 0.9 }),
};

const dummy = new THREE.Object3D();

function updateResourceInstances() {
  const byType = new Map();
  for (const r of Net.state.resources.values()) {
    if (r.remaining <= 0) continue;
    if (!byType.has(r.type)) byType.set(r.type, []);
    byType.get(r.type).push(r);
  }

  for (const [type, resources] of byType) {
    const geo = resourceGeometry[type];
    const mat = resourceMaterial[type];
    if (!geo || !mat) continue;

    let mesh = resourceMeshes.get(type);
    if (!mesh || mesh.count !== resources.length) {
      if (mesh) {
        scene.remove(mesh);
        mesh.dispose();
      }
      mesh = new THREE.InstancedMesh(geo, mat, Math.max(resources.length, 1));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      resourceMeshes.set(type, mesh);
    }

    const ids = [];
    for (let i = 0; i < resources.length; i++) {
      const r = resources[i];
      ids.push(r.id);
      dummy.position.set(
        (r.x - WORLD_SIZE / 2) * SCALE,
        r.z * SCALE,
        (r.y - WORLD_SIZE / 2) * SCALE
      );
      // harvest pulse
      let s = 1;
      if (Net.state.harvesting && Net.state.harvesting.nodeId === r.id) {
        s = 1 + 0.08 * Math.sin(performance.now() / 120);
      }
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = resources.length;
    mesh.instanceMatrix.needsUpdate = true;
    resourceInstanceIds.set(type, ids);
  }

  for (const [type, mesh] of resourceMeshes) {
    if (!byType.has(type)) {
      scene.remove(mesh);
      mesh.dispose();
      resourceMeshes.delete(type);
      resourceInstanceIds.delete(type);
    }
  }
}

// ---- building meshes ----
const buildingMeshes = new Map();
const BUILD_COLORS = { 'foundation-square': 0x8b6f47, 'foundation-triangle': 0x8b6f47, 'floor-square': 0xa0826d, 'floor-triangle': 0xa0826d, 'wall': 0x7a5a3a, 'wall-door': 0x6b4a2a, 'wall-window': 0x6b4a2a, 'wall-frame': 0x7a5a3a, 'floor-frame': 0xa0826d, 'stairs': 0x8b6f47, 'roof': 0x5a3a1a, 'tool-cupboard': 0x996633, 'workbench': 0x7a5230 };

function buildingSize(b) {
  const eng = window.BuildingEngine;
  const def = eng.PIECES[b.type] || {};
  const cell = eng.CELL || 3;
  if (def.shape === 'triangle') return { w: cell, h: def.height || 0.3, d: cell };
  if (def.kind === 'wall') return { w: cell, h: def.height || 3, d: 0.24 };
  return { w: cell, h: def.height || 0.3, d: cell };
}

function syncBuildingMeshes() {
  const bs = Net.state.buildings;
  for (const [id, b] of bs) {
    if (buildingMeshes.has(id)) continue;
    const sz = buildingSize(b);
    const geo = new THREE.BoxGeometry(sz.w * SCALE, sz.h * SCALE, sz.d * SCALE);
    const mat = new THREE.MeshStandardMaterial({ color: BUILD_COLORS[b.type] || 0x8b6f47, transparent: false });
    const m = new THREE.Mesh(geo, mat);
    const x = (b.x - WORLD_SIZE / 2) * SCALE;
    const y = (b.z || 0) * SCALE + (sz.h * SCALE) / 2;
    const z = (b.y - WORLD_SIZE / 2) * SCALE;
    m.position.set(x, y, z);
    m.rotation.y = b.yaw || 0;
    scene.add(m);
    buildingMeshes.set(id, m);
  }
  for (const [id, m] of buildingMeshes) {
    if (!bs.has(id)) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
      buildingMeshes.delete(id);
    }
  }
}

// ---- ghost preview ----
let ghostMesh = null;
function updateGhostPreview() {
  const type = Net.state.selectedBuildType;
  if (!type) { if (ghostMesh) { scene.remove(ghostMesh); ghostMesh = null; } return; }
  const eng = window.BuildingEngine;
  if (!eng) return;
  // build engine world from current buildings
  const pieces = [];
  for (const b of Net.state.buildings.values()) {
    const e = eng.serverToEngine({ x: b.x, y: b.y, z: b.z });
    pieces.push({ id: b.id, type: b.type, tier: b.tier, x: e.x, y: e.y, z: e.z, yaw: b.yaw, hp: b.hp });
  }
  const ew = eng.createWorld(pieces);
  // ray from camera
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = new THREE.Vector3();
  camera.getWorldPosition(origin);
  // convert to engine coords
  const eo = { x: origin.x / SCALE + WORLD_SIZE / 2, y: origin.y / SCALE, z: origin.z / SCALE + WORLD_SIZE / 2 };
  const ray = { origin: [eo.x, eo.y, eo.z], direction: [dir.x, dir.y, dir.z] };
  const tool = { type, tier: 'wood', snap: true, rotation: 0 };
  const gh = (x, z) => terrainHeight(x, z, Net.state.seed);
  let placement = null;
  try { placement = eng.solvePlacement(ew, ray, tool, gh); } catch (e) { placement = null; }
  if (!placement || !placement.valid) {
    if (ghostMesh) { ghostMesh.visible = false; }
    return;
  }
  const spec = placement.spec;
  const sx = (spec.x - WORLD_SIZE / 2) * SCALE;
  const sy = spec.y * SCALE;
  const sz = (spec.z - WORLD_SIZE / 2) * SCALE;
  if (!ghostMesh) {
    const geo = new THREE.BoxGeometry(3 * SCALE, (eng.PIECES[type].height || 1) * SCALE, 3 * SCALE);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.45 });
    ghostMesh = new THREE.Mesh(geo, mat);
    scene.add(ghostMesh);
  }
  ghostMesh.visible = true;
  ghostMesh.position.set(sx, sy + ((eng.PIECES[type].height || 1) * SCALE) / 2, sz);
  ghostMesh.rotation.y = spec.yaw || 0;
  ghostMesh.material.color.setHex(placement.valid ? 0x00ff00 : 0xff0000);
}

const meshes = new Map();
const playerGeometry = new THREE.SphereGeometry(0.3, 16, 12);

function syncMeshes() {
  for (const [id, p] of Net.state.players) {
    let m = meshes.get(id);
    if (!m) {
      m = new THREE.Mesh(playerGeometry, new THREE.MeshStandardMaterial({ color: p.c }));
      meshes.set(id, m);
      scene.add(m);
    }
    const sx = (p.x - WORLD_SIZE / 2) * SCALE;
    const sy = (p.z || 0) * SCALE + 0.3;
    const sz = (p.y - WORLD_SIZE / 2) * SCALE;
    m.position.set(sx, sy, sz);
    m.scale.setScalar(id === Net.state.myId ? 1.25 : 1);
  }
  for (const [id, m] of meshes) {
    if (!Net.state.players.has(id)) {
      scene.remove(m);
      m.material.dispose();
      meshes.delete(id);
    }
  }
}

// ---- input: virtual joystick ----
const stickEl = document.getElementById('stick');
const knobEl = document.getElementById('knob');
let stick = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (stick) return;
  stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX;
  stick.y = e.clientY;
});
const end = (e) => { if (stick && e.pointerId === stick.id) stick = null; };
renderer.domElement.addEventListener('pointerup', end);
renderer.domElement.addEventListener('pointercancel', end);

function vector() {
  if (!stick) return { dx: 0, dy: 0 };
  let dx = stick.x - stick.x0;
  let dy = stick.y - stick.y0;
  const len = Math.hypot(dx, dy);
  if (len > STICK_MAX) { dx = (dx / len) * STICK_MAX; dy = (dy / len) * STICK_MAX; }
  return { dx: dx / STICK_MAX, dy: dy / STICK_MAX };
}

const hud = document.getElementById('hud');
let last = performance.now();
let frameCount = 0;
let lastFpsTime = performance.now();
let currentFps = 0;

function animate(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;

  frameCount++;
  if (now - lastFpsTime >= 1000) {
    currentFps = frameCount;
    frameCount = 0;
    lastFpsTime = now;
  }

  Net.smooth(dt);
  const v = vector();
  Net.sendInput(v.dx, v.dy);
  syncMeshes();
  syncBuildingMeshes();
  updateGhostPreview();
  updateDroppedMeshes();
  updateLootMeshes();
   updateInventoryUI();
   updateHarvestBar();
   updateDeathScreen();

  const me = Net.state.players.get(Net.state.myId);
   let playerX = 0, playerZ = 0;
   const hf2 = document.getElementById('health-fill');
   if (hf2 && me) hf2.style.width = Math.max(0, Math.min(100, me.health != null ? me.health : 100)) + '%';
  if (me) {
    playerX = (me.x - WORLD_SIZE / 2) * SCALE;
    playerZ = (me.y - WORLD_SIZE / 2) * SCALE;
  }

  updateChunks(playerX, playerZ);
  updateResourceInstances();

  if (me) {
    const tx = (me.x - WORLD_SIZE / 2) * SCALE;
    const ty = (me.z || 0) * SCALE + 8;
    const tz = (me.y - WORLD_SIZE / 2) * SCALE;
    camera.position.set(tx, ty, tz + 6);
    camera.lookAt(tx, (me.z || 0) * SCALE, tz);
  }

  const show = stick ? 'block' : 'none';
  stickEl.style.display = knobEl.style.display = show;
  if (stick) {
    stickEl.style.left = stick.x0 + 'px';
    stickEl.style.top = stick.y0 + 'px';
    knobEl.style.left = stick.x0 + v.dx * STICK_MAX + 'px';
    knobEl.style.top = stick.y0 + v.dy * STICK_MAX + 'px';
  }

  const drawCalls = renderer.info.render.calls;
  hud.textContent = Net.state.status || 'Room: ' + Net.state.roomCode +
    '  Players: ' + Net.state.players.size +
    '  Chunks: ' + Net.state.chunks.size +
    '  Resources: ' + Net.state.resources.size +
    '  FPS: ' + currentFps +
    '  DC: ' + drawCalls;

   renderer.render(scene, camera);
   requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// ---- build UI wiring ----
const buildToggle = document.getElementById('build-toggle');
const buildTypes = document.getElementById('build-types');
if (buildToggle) {
  buildToggle.addEventListener('click', () => {
    const on = buildTypes.style.display !== 'flex';
    buildTypes.style.display = on ? 'flex' : 'none';
    Net.state.selectedBuildType = on ? (Net.state.selectedBuildType || 'foundation-square') : null;
  });
}
if (buildTypes) {
  buildTypes.querySelectorAll('button[data-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Net.state.selectedBuildType = btn.dataset.type;
    });
  });
  const placeBtn = document.getElementById('build-place');
  if (placeBtn) placeBtn.addEventListener('click', () => {
    const type = Net.state.selectedBuildType;
    if (!type) return;
    const eng = window.BuildingEngine;
    const pieces = [];
    for (const b of Net.state.buildings.values()) {
      const e = eng.serverToEngine({ x: b.x, y: b.y, z: b.z });
      pieces.push({ id: b.id, type: b.type, tier: b.tier, x: e.x, y: e.y, z: e.z, yaw: b.yaw, hp: b.hp });
    }
    const ew = eng.createWorld(pieces);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const eo = { x: origin.x / SCALE + WORLD_SIZE / 2, y: origin.y / SCALE, z: origin.z / SCALE + WORLD_SIZE / 2 };
    const ray = { origin: [eo.x, eo.y, eo.z], direction: [dir.x, dir.y, dir.z] };
    const tool = { type, tier: 'wood', snap: true, rotation: 0 };
    const gh = (x, z) => terrainHeight(x, z, Net.state.seed);
    let placement = null;
    try { placement = eng.solvePlacement(ew, ray, tool, gh); } catch (e) { placement = null; }
    if (!placement || !placement.valid) return;
    const spec = placement.spec;
    const srv = eng.engineToServer({ x: spec.x, y: spec.y, z: spec.z });
    Net.sendBuildPlace(spec.type, spec.tier, srv.x, srv.y, srv.z, spec.yaw);
  });
  const removeBtn = document.getElementById('build-remove');
  if (removeBtn) removeBtn.addEventListener('click', () => {
    const eng = window.BuildingEngine;
    const pieces = [];
    for (const b of Net.state.buildings.values()) {
      const e = eng.serverToEngine({ x: b.x, y: b.y, z: b.z });
      pieces.push({ id: b.id, type: b.type, tier: b.tier, x: e.x, y: e.y, z: e.z, yaw: b.yaw, hp: b.hp });
    }
    const ew = eng.createWorld(pieces);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const eo = { x: origin.x / SCALE + WORLD_SIZE / 2, y: origin.y / SCALE, z: origin.z / SCALE + WORLD_SIZE / 2 };
    const ray = { origin: [eo.x, eo.y, eo.z], direction: [dir.x, dir.y, dir.z] };
    const hit = eng.raycast(ew, ray, 2000);
    if (hit && hit.piece) Net.sendBuildRemove(hit.piece.id);
  });
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Cupboard UI wiring ----
const cupboardPanel = document.getElementById('cupboard-panel');
function showCupboardPanel(state) {
  if (!cupboardPanel) return;
  cupboardPanel.style.display = 'block';
  const ownerEl = document.getElementById('cupboard-owner');
  const authEl = document.getElementById('cupboard-auth');
  const statusEl = document.getElementById('cupboard-status');
  if (ownerEl) ownerEl.textContent = 'Owner: ' + (state && state.cupboard ? state.cupboard.ownerId : '?');
  if (authEl && state && state.cupboard && Array.isArray(state.cupboard.auth)) {
    authEl.innerHTML = state.cupboard.auth.map((a) => '<div>' + a.playerId + ' perms=' + a.perms + (a.isOwner ? ' (owner)' : '') + '</div>').join('');
  } else if (authEl) authEl.innerHTML = '';
  if (statusEl) statusEl.textContent = state ? (state.allowed ? 'Access granted' : 'No access') : '';
}
const cupboardClose = document.getElementById('cupboard-close');
if (cupboardClose) cupboardClose.addEventListener('click', () => { if (cupboardPanel) cupboardPanel.style.display = 'none'; });
const cupboardGrant = document.getElementById('cupboard-grant');
if (cupboardGrant) cupboardGrant.addEventListener('click', () => {
  const target = document.getElementById('cupboard-target').value.trim();
  const perm = Number(document.getElementById('cupboard-perm').value || 1);
  const st = Net.state.lastCupboardState;
  const cid = st && st.cupboard ? st.cupboard.id : null;
  if (cid && target) Net.sendCupboardGrant(cid, target, perm);
});
const cupboardRevoke = document.getElementById('cupboard-revoke');
if (cupboardRevoke) cupboardRevoke.addEventListener('click', () => {
  const target = document.getElementById('cupboard-target').value.trim();
  const st = Net.state.lastCupboardState;
  const cid = st && st.cupboard ? st.cupboard.id : null;
  if (cid && target) Net.sendCupboardRevoke(cid, target);
});
const cupboardTransfer = document.getElementById('cupboard-transfer');
if (cupboardTransfer) cupboardTransfer.addEventListener('click', () => {
  const target = document.getElementById('cupboard-target').value.trim();
  const st = Net.state.lastCupboardState;
  const cid = st && st.cupboard ? st.cupboard.id : null;
  if (cid && target) Net.sendCupboardTransfer(cid, target);
});
// Open nearest cupboard with a key: press 'C' (desktop) not needed on mobile; add button in build panel instead
const openCupboardBtn = document.createElement('button');
openCupboardBtn.textContent = 'Open Cupboard';
openCupboardBtn.style.cssText = 'position:fixed;bottom:70px;left:120px;z-index:20;';
document.body.appendChild(openCupboardBtn);
openCupboardBtn.addEventListener('click', () => {
  // find nearest cupboard to camera
  const eng = window.BuildingEngine;
  const origin = new THREE.Vector3(); camera.getWorldPosition(origin);
  const eo = { x: origin.x / SCALE + WORLD_SIZE / 2, y: origin.y / SCALE, z: origin.z / SCALE + WORLD_SIZE / 2 };
  let best = null, bestD = 1e9;
  for (const c of Net.state.cupboards.values()) {
    const d = Math.hypot(c.x - eo.x, c.y - eo.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (best) Net.sendCupboardOpen(best.id);
});
// react to cupboard state
setInterval(() => {
  const st = Net.state.lastCupboardState;
  if (st && cupboardPanel && cupboardPanel.style.display === 'block') showCupboardPanel(st);
}, 300);

// ---- Crafting UI ----
const RECIPES = [
  { id: 'wooden_axe', station: 'hand', result: 'wooden_axe', ingredients: [{ item: 'wood', qty: 5 }, { item: 'stone', qty: 2 }] },
  { id: 'wooden_pickaxe', station: 'hand', result: 'wooden_pickaxe', ingredients: [{ item: 'wood', qty: 5 }, { item: 'stone', qty: 2 }] },
  { id: 'stone_axe', station: 'workbench', result: 'stone_axe', ingredients: [{ item: 'wood', qty: 3 }, { item: 'stone', qty: 8 }] },
  { id: 'stone_pickaxe', station: 'workbench', result: 'stone_pickaxe', ingredients: [{ item: 'wood', qty: 3 }, { item: 'stone', qty: 8 }] },
];
const craftPanel = document.getElementById('craft-panel');
const craftToggle = document.getElementById('craft-toggle');
const craftClose = document.getElementById('craft-close');
const craftList = document.getElementById('craft-list');
const craftStationEl = document.getElementById('craft-station');
function countItem(itemId) {
  const inv = Net.state.inventory;
  if (!inv || !Array.isArray(inv.bag)) return 0;
  return inv.bag.reduce((s, sl) => (sl && sl.itemId === itemId ? s + (sl.qty || 0) : s), 0);
}
function renderCraft() {
  if (!craftList) return;
  const inv = Net.state.inventory;
  const nearWB = isNearWorkbench();
  if (craftStationEl) craftStationEl.textContent = 'Station: ' + (nearWB ? 'workbench nearby' : 'hand');
  craftList.innerHTML = RECIPES.map((r) => {
    const stationOk = (r.station === 'hand') || nearWB;
    const ingHtml = r.ingredients.map((ing) => {
      const have = countItem(ing.item);
      const ok = have >= ing.qty;
      return `<span style="color:${ok ? '#5f5' : '#f55'}">${ing.item} ${have}/${ing.qty}</span>`;
    }).join(', ');
    const canCraft = stationOk && r.ingredients.every((ing) => countItem(ing.item) >= ing.qty);
    return `<div style="margin-bottom:8px;padding:6px;border:1px solid #444;border-radius:4px;">
      <div style="font-weight:bold;">${r.result} <span style="color:#aaa;font-weight:normal;">(${r.station})</span></div>
      <div style="font-size:11px;margin:2px 0;">${ingHtml}</div>
      <button data-recipe="${r.id}" data-station="${r.station}" ${canCraft ? '' : 'disabled'} style="padding:4px 8px;">Craft</button>
    </div>`;
  }).join('');
  craftList.querySelectorAll('button[data-recipe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.dataset.recipe;
      const st = btn.dataset.station === 'workbench' ? 'workbench' : 'hand';
      Net.sendCraft(rid, 1, st);
    });
  });
}
function isNearWorkbench() {
  // check if any workbench building within 90 units of camera
  const origin = new THREE.Vector3(); camera.getWorldPosition(origin);
  const eo = { x: origin.x / SCALE + WORLD_SIZE / 2, y: origin.y / SCALE, z: origin.z / SCALE + WORLD_SIZE / 2 };
  for (const b of Net.state.buildings.values()) {
    if (b.type === 'workbench') {
      if (Math.hypot(b.x - eo.x, b.y - eo.y) <= 90) return true;
    }
  }
  return false;
}
if (craftToggle) craftToggle.addEventListener('click', () => {
  if (craftPanel) { craftPanel.style.display = 'block'; renderCraft(); }
});
if (craftClose) craftClose.addEventListener('click', () => { if (craftPanel) craftPanel.style.display = 'none'; });
setInterval(() => { if (craftPanel && craftPanel.style.display === 'block') renderCraft(); }, 500);
// react to craft result
setInterval(() => {
  const r = Net.state.lastCraftResult;
  if (r && r._shown !== true) {
    r._shown = true;
    const status = document.getElementById('craft-status') || null;
    if (r.ok) {
      // no-op, inventory_state will refresh
    } else {
      console.log('Craft failed:', r.reason, r.missing);
    }
  }
}, 200);

// ---- Inventory UI ----
const ITEM_COLORS = { wood: 0x8b5a2b, stone: 0x808080, fiber: 0x9acd32, wooden_axe: 0xb87333, stone_pickaxe: 0xa9a9a9 };
const ITEM_ABBR = { wood: 'Wd', stone: 'St', fiber: 'Fb', wooden_axe: 'Ax', stone_pickaxe: 'Pk' };
function itemSvg(itemId) {
  const c = '#' + (ITEM_COLORS[itemId] || 0x666666).toString(16).padStart(6, '0');
  const a = ITEM_ABBR[itemId] || (itemId || '?').slice(0, 2);
  return `<svg width="32" height="32" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="4" fill="${c}" stroke="#222"/><text x="16" y="21" font-size="11" text-anchor="middle" fill="#fff" font-family="system-ui">${a}</text></svg>`;
}

const invToggle = document.getElementById('inv-toggle');
const invPanel = document.getElementById('inv-panel');
const invGrid = document.getElementById('inv-grid');
const invEquip = document.getElementById('inv-equip');
const invInfo = document.getElementById('inv-info');
const hotbarEl = document.getElementById('hotbar');
const dragGhost = document.getElementById('drag-ghost');
const pickupHint = document.getElementById('inv-pickup-hint');

let invOpen = false;
let selectedSlot = 0;
let selectedHotbar = 0;
let drag = null; // {sourceSlot, qty, split}
let longPressTimer = null;

function ensureSlots(container, count, cls) {
  while (container.children.length < count) {
    const d = document.createElement('div');
    d.className = cls;
    container.appendChild(d);
  }
  while (container.children.length > count) {
    container.removeChild(container.lastChild);
  }
}
ensureSlots(invGrid, 40, 'inv-slot');
ensureSlots(hotbarEl, 10, 'hot-slot');
ensureSlots(invEquip, 4, 'equip-slot');

invToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  invOpen = !invOpen;
  invPanel.classList.toggle('open', invOpen);
});

function slotDiv(container, index) {
  return container.children[index];
}

function renderSlot(div, slot, selected) {
  if (!slot) {
    div.innerHTML = '';
    div.classList.toggle('selected', !!selected);
    return;
  }
  div.innerHTML = itemSvg(slot.itemId) + (slot.qty > 1 ? `<span class="qty">${slot.qty}</span>` : '');
  div.classList.toggle('selected', !!selected);
}

function updateInventoryUI() {
  const inv = (Net.state && Net.state.inventory) || { bag: [], equipment: {} };
  const bag = Array.isArray(inv.bag) ? inv.bag : [];
  const size = Math.max(40, bag.length);
  if (invGrid.children.length !== size) ensureSlots(invGrid, size, 'inv-slot');
  for (let i = 0; i < size; i++) {
    renderSlot(invGrid.children[i], bag[i] || null, i === selectedSlot);
  }
  // equipment
  const eq = inv.equipment || {};
  const names = Object.keys(eq);
  // ensure 4
  for (let i = 0; i < invEquip.children.length; i++) {
    const key = ['weapon', 'armor', 'helmet', 'boots'][i];
    const itemId = (typeof eq === 'object' && eq[key]) ? eq[key] : null;
    const div = invEquip.children[i];
    div.innerHTML = itemId ? itemSvg(itemId) : key;
    div.dataset.slot = i;
    div.dataset.name = key;
  }
  // hotbar = first 10 bag slots
  for (let i = 0; i < 10; i++) {
    renderSlot(hotbarEl.children[i], bag[i] || null, i === selectedHotbar);
  }
  // info
  if (Net.state.lastInventoryResult && Net.state.lastInventoryResult.reason) {
    invInfo.textContent = Net.state.lastInventoryResult.reason;
  }
}

function updateHarvestBar() {
  const bar = document.getElementById('harvest-bar');
  const fill = document.getElementById('harvest-fill');
  const label = document.getElementById('harvest-label');
  if (!bar || !fill || !label) return;
  const h = Net.state.harvesting;
  if (!h) { bar.style.display = 'none'; fill.style.width = '0%'; label.textContent = ''; return; }
  const elapsed = Date.now() - (h.startTime || Date.now());
  const total = Math.max(1, (h.breakTime || 1) * 1000);
  const progress = Math.min(1, elapsed / total);
  bar.style.display = 'block';
  fill.style.width = (progress * 100).toFixed(1) + '%';
  label.textContent = 'Harvesting ' + Math.round(progress * 100) + '%';
}

// ---- drag and drop ----
function findSlotTarget(x, y) {
  const els = document.elementsFromPoint(x, y);
  for (const el of els) {
    if (el.classList && (el.classList.contains('inv-slot') || el.classList.contains('hot-slot'))) {
      // map to bag index
      let idx = Array.prototype.indexOf.call(el.parentNode.children, el);
      if (el.parentNode === hotbarEl) idx = idx; // same first 10
      return { el, index: idx, hotbar: el.parentNode === hotbarEl };
    }
  }
  return null;
}

function startDrag(slotIndex, qty, split) {
  drag = { sourceSlot: slotIndex, qty: qty, split: !!split };
  dragGhost.style.display = 'flex';
  const inv = Net.state.inventory || { bag: [] };
  const slot = (inv.bag || [])[slotIndex];
  dragGhost.innerHTML = slot ? itemSvg(slot.itemId) + (drag.qty > 1 ? `<span class="qty">${drag.qty}</span>` : '') : '';
}

function endDrag(x, y) {
  if (!drag) { clearDrag(); return; }
  const target = findSlotTarget(x, y);
  if (target && target.index !== drag.sourceSlot) {
    const toSlot = target.index;
    if (drag.split) {
      Net.sendInventorySplit(drag.sourceSlot, drag.qty, toSlot);
    } else {
      Net.sendInventoryMove('bag', drag.sourceSlot, 'bag', toSlot);
    }
  }
  clearDrag();
}

function clearDrag() {
  drag = null;
  dragGhost.style.display = 'none';
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
}

for (let i = 0; i < invGrid.children.length; i++) {
  const div = invGrid.children[i];
  div.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const inv = Net.state.inventory || { bag: [] };
    const slot = (inv.bag || [])[i];
    if (!slot) { selectedSlot = i; return; }
    selectedSlot = i;
    // long press to split
    longPressTimer = setTimeout(() => {
      if (!drag) return;
      const q = Math.floor((slot.qty || 1) / 2);
      if (q >= 1 && slot.qty > 1) {
        drag.split = true;
        drag.qty = q;
        dragGhost.innerHTML = itemSvg(slot.itemId) + (q > 1 ? `<span class="qty">${q}</span>` : '');
      }
    }, 450);
    startDrag(i, slot.qty || 1, false);
  });
  div.addEventListener('pointermove', (e) => {
    if (!drag) return;
    dragGhost.style.left = (e.clientX - 23) + 'px';
    dragGhost.style.top = (e.clientY - 23) + 'px';
  });
  div.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    if (drag) endDrag(e.clientX, e.clientY);
    else selectedSlot = i;
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  });
}
for (let i = 0; i < hotbarEl.children.length; i++) {
  const div = hotbarEl.children[i];
  div.addEventListener('click', (e) => {
    e.stopPropagation();
    selectedHotbar = i;
    selectedSlot = i;
    Net.state.selectedSlot = i;
  });
}

// ---- dropped items in 3D ----
 const droppedMeshes = new Map();
 const dropGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
function updateDroppedMeshes() {
  const seen = new Set();
  for (const [id, it] of Net.state.droppedItems) {
    seen.add(id);
    let m = droppedMeshes.get(id);
    if (!m) {
      const mat = new THREE.MeshStandardMaterial({ color: ITEM_COLORS[it.itemId] || 0xffffff, emissive: 0x222222 });
      m = new THREE.Mesh(dropGeo, mat);
      scene.add(m);
      droppedMeshes.set(id, m);
    }
    m.position.set(
      (it.x - WORLD_SIZE / 2) * SCALE,
      (it.z || 0) * SCALE + 0.3,
      (it.y - WORLD_SIZE / 2) * SCALE
    );
    // gentle spin
    m.rotation.y += 0.02;
  }
  for (const [id, m] of droppedMeshes) {
    if (!seen.has(id)) {
      scene.remove(m);
      if (m.material) m.material.dispose();
      droppedMeshes.delete(id);
    }
  }
}

// click/tap to pick up dropped item
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!pointerDownPos) return;
  const dx = e.clientX - pointerDownPos.x;
  const dy = e.clientY - pointerDownPos.y;
  pointerDownPos = null;
  if (Math.hypot(dx, dy) > 8) return; // was a drag/joystick
  // ignore if clicking UI
  if (e.target !== renderer.domElement) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const meshesArr = [...droppedMeshes.values()];
  const hits = raycaster.intersectObjects(meshesArr);
  if (hits.length > 0) {
    // find id
    for (const [id, m] of droppedMeshes) {
      if (m === hits[0].object) {
        Net.sendInventoryPickupDrop(id, 1);
        return;
      }
    }
  }
  // resource harvest click
  const resMeshList = [...resourceMeshes.values()];
  const resHits = raycaster.intersectObjects(resMeshList);
  if (resHits.length > 0) {
    const hitMesh = resHits[0].object;
    for (const [type, m] of resourceMeshes) {
      if (m === hitMesh) {
        const ids = resourceInstanceIds.get(type);
        const idx = resHits[0].instanceId;
        if (ids && idx != null && ids[idx] != null) {
          Net.sendHarvestStart(ids[idx], Net.state.selectedSlot);
        }
        break;
      }
    }
  }
  // loot container click -> open
  const lootMeshList = [...lootMeshes.values()];
  const lootHits = raycaster.intersectObjects(lootMeshList);
  if (lootHits.length > 0) {
    for (const [id, m] of lootMeshes) {
      if (m === lootHits[0].object) {
        Net.sendContainerOpen(id);
        break;
      }
    }
  }
});

// ---- drop button ----
const dropBtn = document.createElement('button');
dropBtn.textContent = 'Drop';
dropBtn.style.cssText = 'position:fixed;bottom:78px;right:10px;z-index:20;padding:8px 12px;background:rgba(20,20,30,0.85);color:#fff;border:1px solid #666;border-radius:6px;font:14px system-ui;';
document.body.appendChild(dropBtn);
dropBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  Net.sendInventoryDrop(selectedSlot, 1);
});
const pickupBtn = document.createElement('button');
pickupBtn.textContent = 'Pickup near';
pickupBtn.style.cssText = 'position:fixed;bottom:78px;left:10px;z-index:20;padding:8px 12px;background:rgba(20,20,30,0.85);color:#fff;border:1px solid #666;border-radius:6px;font:14px system-ui;';
document.body.appendChild(pickupBtn);
pickupBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  // find nearest dropped item within 6 units (world) to player
  const me = Net.state.players.get(Net.state.myId);
  if (!me) return;
  let best = null, bestDist = 6;
  for (const it of Net.state.droppedItems.values()) {
    const d = Math.hypot(me.x - it.x, me.y - it.y);
    if (d < bestDist) { bestDist = d; best = it; }
  }
  if (best) Net.sendInventoryPickupDrop(best.id, best.qty);
});

// ---- cancel harvest button ----
const cancelBtn = document.createElement('button');
cancelBtn.textContent = 'Cancel harvest';
cancelBtn.style.cssText = 'position:fixed;bottom:78px;right:90px;z-index:20;padding:8px 12px;background:rgba(20,20,30,0.85);color:#fff;border:1px solid #666;border-radius:6px;font:14px system-ui;';
document.body.appendChild(cancelBtn);
cancelBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (Net.state.harvesting) Net.sendHarvestStop(Net.state.harvesting.nodeId);
});

// clear drag on window blur
window.addEventListener('blur', clearDrag);

// ---- Combat UI ----
const attackBtn=document.getElementById("attack-btn");
if(attackBtn){attackBtn.addEventListener("pointerdown",(e)=>{e.preventDefault();const meId=Net.state.myId;const me=meId!=null?Net.state.players.get(meId):null;if(!me||me.dead)return;let bestId=null,bestDist=Infinity;for(const[id,p]of Net.state.players){if(id===meId||p.dead)continue;const d=Math.hypot(p.x-me.x,p.y-me.y);if(d<bestDist){bestDist=d;bestId=id;}}Net.sendAttack(bestId);});}

// ---- Death screen ----
const deathScreen=document.getElementById("death-screen");
const respawnBtn=document.getElementById("respawn-btn");
if(respawnBtn){respawnBtn.addEventListener("click",()=>{Net.sendRespawn();});}
function updateDeathScreen(){
  const me=Net.state.myId!=null?Net.state.players.get(Net.state.myId):null;
  const dead=!!(me&&me.dead);
  if(deathScreen) deathScreen.style.display=dead?"flex":"none";
}

// ---- loot containers in 3D ----
const lootMeshes=new Map();
const lootGeo=new THREE.BoxGeometry(0.6,0.6,0.6);
function updateLootMeshes(){
  const seen=new Set();
  for(const [id,c] of Net.state.lootContainers){
    seen.add(id);
    let m=lootMeshes.get(id);
    if(!m){const mat=new THREE.MeshStandardMaterial({color:0xaa8833,emissive:0x332200});m=new THREE.Mesh(lootGeo,mat);scene.add(m);lootMeshes.set(id,m);}
    m.position.set((c.x-WORLD_SIZE/2)*SCALE,(c.z||0)*SCALE+0.3,(c.y-WORLD_SIZE/2)*SCALE);
  }
  for(const [id,m] of lootMeshes){if(!seen.has(id)){scene.remove(m);if(m.material)m.material.dispose();lootMeshes.delete(id);}}
}
