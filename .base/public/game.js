import * as THREE from 'three';

const WORLD_W = 720; // the server's world, in units
const WORLD_H = 1280;
const SCALE = 0.01; // 1 server unit = 0.01 scene units
const STICK_MAX = 60; // px

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x16213e);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 12, 9);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
// Cap the pixel ratio: mobile GPUs choke at a raw 3x/4x devicePixelRatio.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 8, 4);
scene.add(sun, new THREE.AmbientLight(0x606080, 2));

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(WORLD_W * SCALE, WORLD_H * SCALE),
  new THREE.MeshStandardMaterial({ color: 0x24305e }),
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- one mesh per player, created/removed to match the server's list ----
const meshes = new Map();
const geometry = new THREE.SphereGeometry(0.3, 24, 16);

function syncMeshes() {
  for (const [id, p] of Net.state.players) {
    let m = meshes.get(id);
    if (!m) {
      m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: p.c }));
      meshes.set(id, m);
      scene.add(m);
    }
    m.position.set((p.x - WORLD_W / 2) * SCALE, 0.3, (p.y - WORLD_H / 2) * SCALE);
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

// ---- input: a virtual joystick (touch or mouse) ----
const stickEl = document.getElementById('stick');
const knobEl = document.getElementById('knob');
let stick = null; // { id, x0, y0, x, y } in screen px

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
function animate(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  Net.smooth(dt);
  const v = vector();
  Net.sendInput(v.dx, v.dy);
  syncMeshes();

  const show = stick ? 'block' : 'none';
  stickEl.style.display = knobEl.style.display = show;
  if (stick) {
    stickEl.style.left = stick.x0 + 'px';
    stickEl.style.top = stick.y0 + 'px';
    knobEl.style.left = stick.x0 + v.dx * STICK_MAX + 'px';
    knobEl.style.top = stick.y0 + v.dy * STICK_MAX + 'px';
  }
  hud.textContent = Net.state.status || 'Room: ' + Net.state.roomCode + '  Players: ' + Net.state.players.size;

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
