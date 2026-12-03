// One process: serves ./public and the game's WebSocket on the same port.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 8000;
const PUBLIC = path.join(__dirname, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const MOUNTS = [
  ['/vendor/phaser/', path.join(__dirname, 'node_modules', 'phaser', 'dist')],
  ['/vendor/three/', path.join(__dirname, 'node_modules', 'three', 'build')],
];

const server = http.createServer((req, res) => {
  let rel;
  try {
    rel = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (e) {
    res.writeHead(400);
    return res.end();
  }
  if (rel.endsWith('/')) rel += 'index.html';
  // Engine files come straight from node_modules (no bundler): /vendor/phaser/...,
  // /vendor/three/... ; everything else is ./public.
  let root = PUBLIC;
  let sub = rel.slice(1);
  for (const [prefix, dir] of MOUNTS) {
    if (rel.startsWith(prefix)) {
      root = dir;
      sub = rel.slice(prefix.length);
      break;
    }
  }
  const file = path.normalize(path.join(root, sub));
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': rel.startsWith('/vendor/') ? 'max-age=86400' : 'no-store',
    });
    res.end(data);
  });
});

// ---- game state: the SERVER is the authority; clients only send input ----
const WIDTH = 720;
const HEIGHT = 1280;
const SPEED = 320; // design units per second
const TICK_MS = 50; // 20 updates per second
const MAX_PLAYERS = 8;
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#22b8cf', '#f06595'];

const rooms = new Map(); // code -> { players: Map(id -> player) }
let nextId = 1;

function cleanRoom(code) {
  const c = String(code || 'LOBBY').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return c || 'LOBBY';
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
}

function leave(ws) {
  const room = rooms.get(ws.room);
  if (!room) return;
  room.players.delete(ws.id);
  if (room.players.size === 0) rooms.delete(ws.room);
  ws.room = null;
}

const wss = new WebSocketServer({ server, maxPayload: 1024 });

wss.on('connection', (ws) => {
  ws.id = nextId++;
  ws.room = null;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'join' && !ws.room) {
      const code = cleanRoom(msg.room);
      let room = rooms.get(code);
      if (!room) {
        room = { players: new Map() };
        rooms.set(code, room);
      }
      if (room.players.size >= MAX_PLAYERS) {
        ws.send(JSON.stringify({ t: 'full' }));
        return;
      }
      ws.room = code;
      room.players.set(ws.id, {
        id: ws.id,
        x: WIDTH / 2 + (Math.random() - 0.5) * 300,
        y: HEIGHT / 2 + (Math.random() - 0.5) * 300,
        dx: 0,
        dy: 0,
        color: COLORS[ws.id % COLORS.length],
      });
      ws.send(JSON.stringify({ t: 'welcome', id: ws.id, room: code }));
    } else if (msg.t === 'input' && ws.room) {
      const p = rooms.get(ws.room)?.players.get(ws.id);
      if (p) {
        p.dx = num(msg.dx);
        p.dy = num(msg.dy);
      }
    }
  });

  ws.on('close', () => leave(ws));
  ws.on('error', () => leave(ws));
});

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - last) / 1000, 0.2);
  last = now;
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      p.x = Math.max(30, Math.min(WIDTH - 30, p.x + p.dx * SPEED * dt));
      p.y = Math.max(30, Math.min(HEIGHT - 30, p.y + p.dy * SPEED * dt));
    }
  }
  for (const ws of wss.clients) {
    const room = ws.room && rooms.get(ws.room);
    if (!room || ws.readyState !== 1) continue;
    const players = [];
    for (const p of room.players.values()) {
      players.push({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), c: p.color });
    }
    ws.send(JSON.stringify({ t: 'state', players }));
  }
}, TICK_MS);

// Ping every 25 s: keeps the connection alive through Cloudflare and the
// public link (idle sockets get cut) and drops dead clients.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 25000);

server.listen(PORT, '127.0.0.1', () => {
  console.log('Game server on http://127.0.0.1:' + PORT);
});
