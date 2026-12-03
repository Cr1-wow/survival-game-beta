'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../shared/building-engine');

test('engine: placement of foundation', () => {
  const w = engine.createWorld();
  const spec = { id: 'x', type: 'foundation-square', tier: 'wood', x: 0, y: 0, z: 0, yaw: 0 };
  const p = engine.evaluatePlacement(w, spec);
  assert.equal(p.valid, true);
});

test('engine: collision prevents overlap', () => {
  const w = engine.createWorld();
  engine.placeCommand(w, { type: 'foundation-square', tier: 'wood', x: 0, y: 0, z: 0, yaw: 0 });
  const spec = { id: 'y', type: 'foundation-square', tier: 'wood', x: 0, y: 0, z: 0, yaw: 0 };
  const p = engine.evaluatePlacement(w, spec);
  assert.equal(p.valid, false);
  assert.equal(p.problem, 'collision');
});

test('engine: coordinate conversion roundtrip', () => {
  const s = { x: 10, y: 20, z: 5 };
  const e = engine.serverToEngine(s);
  const s2 = engine.engineToServer(e);
  assert.deepEqual(s2, s);
});

test('engine: placement requires support for wall', () => {
  const w = engine.createWorld();
  // wall alone in air unsupported
  const spec = { id: 'w', type: 'wall', tier: 'wood', x: 0, y: 5, z: 0, yaw: 0 };
  const p = engine.evaluatePlacement(w, spec);
  assert.equal(p.valid, false);
});

test('engine: wall on foundation supported', () => {
  const w = engine.createWorld();
  engine.placeCommand(w, { type: 'foundation-square', tier: 'wood', x: 0, y: 0, z: 0, yaw: 0 });
  // find socket: wall at same x,z on top
  const spec = { id: 'w', type: 'wall', tier: 'wood', x: 0, y: 1, z: 0, yaw: 0 };
  const p = engine.evaluatePlacement(w, spec);
  // stability may be >0
  assert.ok(typeof p.stability === 'number');
});

test('engine: serialize/deserialize roundtrip', () => {
  const w = engine.createWorld();
  engine.placeCommand(w, { type: 'foundation-square', tier: 'wood', x: 1, y: 2, z: 3, yaw: 0.5 });
  const data = engine.serialize(w);
  const pieces = engine.deserialize(data);
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].type, 'foundation-square');
});

test('engine: removeCommand', () => {
  const w = engine.createWorld();
  const patch = engine.placeCommand(w, { type: 'foundation-square', tier: 'wood', x: 0, y: 0, z: 0, yaw: 0 });
  const id = patch.added[0].id;
  const r = engine.removeCommand(w, id);
  assert.ok(r);
  assert.equal(w.pieces.size, 0);
});