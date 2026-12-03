// Network layer: same host and port as the page, never a hardcoded address.
// Exposes the server's state; the game only reads it and sends input.
// Server world is 720x1280 units (x, y); in 3D it is drawn as x and z.
const Net = (() => {
  const roomCode = (new URLSearchParams(location.search).get('room') || 'LOBBY').toUpperCase();
  const state = { roomCode, myId: null, status: 'Connecting...', players: new Map() }; // id -> { x, y, tx, ty, c }
  let ws = null;
  let lastSent = '';

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    ws = new WebSocket(proto + location.host);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room: roomCode }));
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'welcome') {
        state.myId = m.id;
        state.status = '';
      } else if (m.t === 'full') {
        state.status = 'Room is full';
      } else if (m.t === 'state') {
        const seen = new Set();
        for (const p of m.players) {
          seen.add(p.id);
          const cur = state.players.get(p.id);
          if (cur) { cur.tx = p.x; cur.ty = p.y; cur.c = p.c; }
          else state.players.set(p.id, { x: p.x, y: p.y, tx: p.x, ty: p.y, c: p.c });
        }
        for (const id of [...state.players.keys()]) if (!seen.has(id)) state.players.delete(id);
      }
    };
    ws.onclose = () => {
      state.status = 'Reconnecting...';
      state.myId = null;
      state.players.clear();
      lastSent = '';
      setTimeout(connect, 1500); // auto-reconnect
    };
    ws.onerror = () => ws.close();
  }
  connect();

  // Input only (direction -1..1), and only when it changed.
  function sendInput(dx, dy) {
    if (!ws || ws.readyState !== 1 || state.myId === null) return;
    const msg = JSON.stringify({ t: 'input', dx: +dx.toFixed(2), dy: +dy.toFixed(2) });
    if (msg !== lastSent) { ws.send(msg); lastSent = msg; }
  }

  // Smooth the drawn positions toward the server's (call every frame, dt in seconds).
  function smooth(dt) {
    const k = 1 - Math.exp(-14 * dt);
    for (const p of state.players.values()) {
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
    }
  }

  return { state, sendInput, smooth };
})();
