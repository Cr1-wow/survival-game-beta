'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const combat = require('../src/server/combat');

function makePlayer(id, x, y, health) {
  return { id: id, x: x, y: y, health: health != null ? health : 100, dead: false, lastAttackAt: 0 };
}
function makeInv(weaponId, damage) {
  return {
    equipment: { itemInSlot: (slot) => (slot === 'weapon' ? weaponId : null) },
    catalog: { get: (id) => ({ data: { damage: damage != null ? damage : 5, armor: 0 } }) },
  };
}
function makeRoom(players) {
  const m = new Map();
  for (const p of players) m.set(p.id, p);
  return { players: m };
}

test('getWeapon uses configured stats', () => {
  const w = combat.getWeapon(makeInv('wooden_axe', 5));
  assert.equal(w.type, 'melee');
  assert.equal(w.damage, 5);
  assert.ok(w.range > 0);
});

test('canAttack blocks dead and cooldown', () => {
  const p = makePlayer(1, 0, 0, 100);
  p.dead = true;
  assert.equal(combat.canAttack(p, 1000, { cooldownMs: 400 }).ok, false);
  const p2 = makePlayer(2, 0, 0, 100);
  p2.lastAttackAt = 900;
  assert.equal(combat.canAttack(p2, 1000, { cooldownMs: 400 }).ok, false);
  const p3 = makePlayer(3, 0, 0, 100);
  assert.equal(combat.canAttack(p3, 1000, { cooldownMs: 400 }).ok, true);
});

test('performAttack succeeds and reduces health', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 100);
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.ok, true);
  assert.equal(res.targetId, 2);
  assert.equal(res.damage, 5);
  assert.equal(b.health, 95);
});

test('performAttack blocks out of range', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 1000, 0, 100);
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'out-of-range');
  assert.equal(b.health, 100);
});

test('performAttack blocks cooldown', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 100);
  a.lastAttackAt = 900;
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'cooldown');
});

test('performAttack blocks dead attacker', () => {
  const a = makePlayer(1, 0, 0, 0);
  a.dead = true;
  const b = makePlayer(2, 10, 0, 100);
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'dead');
});

test('performAttack blocks self', () => {
  const a = makePlayer(1, 0, 0, 100);
  const room = makeRoom([a]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 1, now: 1000 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'self');
});

test('performAttack kills target at zero health', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 3);
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.ok, true);
  assert.equal(b.health, 0);
  assert.equal(b.dead, true);
  assert.equal(res.dead, true);
});

test('performAttack blocks aim out of sector', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 100);
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), msg: { targetId: 2, aimX: -1, aimY: 0 }, now: 1000 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'out-of-sector');
});

test('armor reduces damage', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 100);
  b.armor = 3;
  const room = makeRoom([a, b]);
  const res = combat.performAttack({ room, attacker: a, attackerInv: makeInv('wooden_axe', 5), targetId: 2, now: 1000 });
  assert.equal(res.damage, 2);
  assert.equal(b.health, 98);
});

test('attack alias works', () => {
  const a = makePlayer(1, 0, 0, 100);
  const b = makePlayer(2, 10, 0, 100);
  const room = makeRoom([a, b]);
  const res = combat.attack(a, b, { room: room, attackerInv: makeInv('wooden_axe', 5), now: 2000 });
  assert.equal(res.ok, true);
});

test('dealDamage applies damage', () => {
  const p = makePlayer(1, 0, 0, 100);
  const r = combat.dealDamage(p, 10);
  assert.equal(r.health, 90);
  assert.equal(p.health, 90);
});