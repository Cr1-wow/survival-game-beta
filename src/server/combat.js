'use strict';
const fs = require('fs');
const path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'combat-config.json'), 'utf8'));
const MAX_HEALTH = (cfg.MAX_HEALTH != null ? cfg.MAX_HEALTH : 100);
function getWeapon(inv) {
  let itemId = null;
  try { if (inv && inv.equipment) itemId = inv.equipment.itemInSlot('weapon'); } catch (e) {}
  const c = (cfg.weapons && itemId && cfg.weapons[itemId]) || cfg.unarmed || { type: 'melee', damage: 1, range: 70, cooldownMs: 400 };
  let baseDamage = c.damage;
  try { if (inv && inv.catalog && itemId) { const def = inv.catalog.get(itemId); if (def && def.data && def.data.damage != null) baseDamage = def.data.damage; } } catch (e) {}
  return { itemId: itemId, type: c.type || 'melee', damage: (c.damage != null ? c.damage : baseDamage), range: (c.range != null ? c.range : 70), cooldownMs: (c.cooldownMs != null ? c.cooldownMs : 400) };
}
function getArmor(inv) {
  let itemId = null;
  try { if (inv && inv.equipment) itemId = inv.equipment.itemInSlot('armor'); } catch (e) {}
  let armor = 0;
  try { if (inv && inv.catalog && itemId) { const def = inv.catalog.get(itemId); if (def && def.data && def.data.armor != null) armor = def.data.armor; } } catch (e) {}
  return armor;
}
function canAttack(attacker, now, weapon) {
  if (!attacker) return { ok: false, reason: 'no-attacker' };
  if (attacker.dead) return { ok: false, reason: 'dead' };
  if (attacker.health <= 0) return { ok: false, reason: 'dead' };
  const w = weapon || { cooldownMs: 400 };
  const last = attacker.lastAttackAt || 0;
  if (now - last < (w.cooldownMs || 400)) return { ok: false, reason: 'cooldown', remainingMs: (w.cooldownMs || 400) - (now - last) };
  return { ok: true };
}
function findTarget(room, attacker, msg) {
  const m = msg || {};
  const targetId = m.targetId || m.targetPlayerId || m.target || m.playerId || m.id;
  if (targetId != null) {
    const t = room.players.get(Number(targetId));
    if (!t) return { ok: false, reason: 'target-not-found' };
    return { ok: true, target: t, targetId: t.id };
  }
  // auto: nearest player within an aim cone if aim is provided
  let best = null; let bestDist = Infinity;
  const aimX = (m.aimX != null ? m.aimX : m.aim && m.aim.x);
  const aimY = (m.aimY != null ? m.aimY : m.aim && m.aim.y);
  for (const t of room.players.values()) {
    if (t.id === attacker.id) continue;
    if (t.dead || t.health <= 0) continue;
    const dx = t.x - attacker.x;
    const dy = t.y - attacker.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0 && dist < bestDist) {
      if (aimX != null && aimY != null) {
        const aimLen = Math.hypot(aimX, aimY);
        if (aimLen > 0) {
          const cos = (dx * aimX + dy * aimY) / (dist * aimLen);
          if (cos < Math.cos(Math.PI / 4)) continue; // 45 deg cone
        }
      }
      best = t; bestDist = dist;
    }
  }
  if (!best) return { ok: false, reason: 'no-target' };
  return { ok: true, target: best, targetId: best.id };
}
function applyDamage(target, amount) {
  const dmg = Math.max(0, Math.floor(amount || 0));
  target.health = Math.max(0, (target.health != null ? target.health : MAX_HEALTH) - dmg);
  const died = target.health <= 0;
  if (died) target.dead = true;
  return { health: target.health, died: died, damage: dmg };
}
function performAttack(opts) {
  const room = opts.room;
  const attacker = opts.attacker;
  const attackerInv = opts.attackerInv || opts.inv || opts.inventory || null;
  const msg = opts.msg || opts.message || {};
  if (opts.targetId != null && msg.targetId == null && msg.targetPlayerId == null && msg.target == null) msg.targetId = opts.targetId;
  const now = (opts.now != null ? opts.now : Date.now());
  if (!room || !attacker) return { ok: false, reason: 'bad-args' };
  if (attacker.dead || attacker.health <= 0) return { ok: false, reason: 'dead' };
  const weapon = getWeapon(attackerInv);
  const ca = canAttack(attacker, now, weapon);
  if (!ca.ok) return { ok: false, reason: ca.reason, remainingMs: ca.remainingMs };
  const ft = findTarget(room, attacker, msg);
  if (!ft.ok) return { ok: false, reason: ft.reason };
  const target = ft.target;
  if (target.id === attacker.id) return { ok: false, reason: 'self' };
  if (target.dead || target.health <= 0) return { ok: false, reason: 'target-dead' };
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const dist = Math.hypot(dx, dy);
  if (dist > weapon.range) return { ok: false, reason: 'out-of-range', distance: dist, range: weapon.range };
  // optional aim sector enforcement
  const aimX = (msg.aimX != null ? msg.aimX : (msg.aim && msg.aim.x));
  const aimY = (msg.aimY != null ? msg.aimY : (msg.aim && msg.aim.y));
  if (aimX != null && aimY != null) {
    const aimLen = Math.hypot(aimX, aimY);
    if (aimLen > 0) {
      const cos = (dx * aimX + dy * aimY) / (dist * aimLen);
      if (cos < Math.cos(Math.PI / 4)) return { ok: false, reason: 'out-of-sector' };
    }
  }
  const armor = (target.armor != null ? target.armor : getArmor(opts.targetInv || null));
  const damage = Math.max(1, weapon.damage - (armor || 0));
  attacker.lastAttackAt = now;
  const res = applyDamage(target, damage);
  return { ok: true, targetId: target.id, attackerId: attacker.id, damage: res.damage, health: res.health, dead: res.died, weapon: weapon.itemId };
}
function attack(attacker, target, opts) { // convenience
  const o = opts || {};
  const room = o.room || { players: new Map() };
  if (target && !room.players.has(target.id)) room.players.set(target.id, target);
  if (attacker && !room.players.has(attacker.id)) room.players.set(attacker.id, attacker);
  return performAttack({ room: room, attacker: attacker, attackerInv: o.attackerInv || o.inv, targetId: (target && target.id), msg: o.msg || {}, now: o.now });
}
function dealDamage(target, amount) { if (!target) return { ok: false, reason: 'no-target' }; return applyDamage(target, amount); }
module.exports = { MAX_HEALTH, getWeapon, getArmor, canAttack, findTarget, applyDamage, performAttack, attack, dealDamage };

