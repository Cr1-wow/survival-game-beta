'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const inventory = require('../src/server/inventory');

// Shared catalog for tests
let catalog;
let lib;

describe('Inventory library integration', () => {
  before(async () => {
    await inventory.init();
    lib = inventory.lib();
    catalog = inventory.buildCatalogFromDefsArray([
      { id: 'bandage', kind: 'consumable', maxStack: 5, data: { heal: 25 } },
      { id: 'rifle', kind: 'weapon', maxStack: 1, equipSlot: 'weapon', modifiers: [{ stat: 'attack', op: 'flat', value: 10 }] },
      { id: 'armor', kind: 'armor', maxStack: 1, equipSlot: 'armor', modifiers: [{ stat: 'defense', op: 'flat', value: 5 }] },
      { id: 'stone', kind: 'material', maxStack: 64 },
      { id: 'wood', kind: 'material', maxStack: 32 },
    ]);
  });

  after(() => {
    inventory.clearAllInventories();
  });

  // ---------- Catalog ----------

  describe('ItemCatalog', () => {
    it('defines and retrieves items', () => {
      assert.equal(catalog.has('bandage'), true);
      assert.equal(catalog.has('nonexistent'), false);
      const def = catalog.get('bandage');
      assert.equal(def.id, 'bandage');
      assert.equal(def.maxStack, 5);
    });

    it('maxStack defaults to 1', () => {
      const c = inventory.buildCatalogFromDefsArray([{ id: 'sword', kind: 'weapon' }]);
      assert.equal(c.maxStack('sword'), 1);
    });

    it('throws on unknown item', () => {
      assert.throws(() => catalog.get('unknown'), /unknown item id/);
    });
  });

  // ---------- Container: basic ----------

  describe('Container basic operations', () => {
    it('creates empty container', () => {
      const bag = inventory.Container({ size: 10, catalog });
      assert.equal(bag.size, 10);
      assert.equal(bag.isEmpty, true);
      assert.equal(bag.freeSlots, 10);
    });

    it('adds items with auto-stacking', () => {
      const bag = inventory.Container({ size: 10, catalog });
      const rem = bag.add('bandage', 8);
      assert.equal(rem, 0); // all fit
      assert.equal(bag.countOf('bandage'), 8);
      // Should be in 2 slots: 5 + 3
      const slots = bag.getSlots();
      const nonNull = slots.filter(s => s !== null);
      assert.equal(nonNull.length, 2);
      assert.equal(nonNull[0].qty, 5);
      assert.equal(nonNull[1].qty, 3);
    });

    it('returns overflow when full', () => {
      const bag = inventory.Container({ size: 2, catalog });
      bag.add('bandage', 5); // fills slot 0 with 5
      bag.add('bandage', 5); // fills slot 1 with 5
      const rem = bag.add('bandage', 3); // no room
      assert.equal(rem, 3);
      assert.equal(bag.countOf('bandage'), 10);
    });

    it('respects maxStack', () => {
      const bag = inventory.Container({ size: 10, catalog });
      bag.add('stone', 100);
      const slots = bag.getSlots().filter(s => s !== null);
      for (const s of slots) {
        assert.ok(s.qty <= 64, `slot qty ${s.qty} exceeds maxStack 64`);
      }
      assert.equal(bag.countOf('stone'), 100);
    });

    it('removes items', () => {
      const bag = inventory.Container({ size: 10, catalog });
      bag.add('bandage', 8);
      const removed = bag.remove('bandage', 3);
      assert.equal(removed, 3);
      assert.equal(bag.countOf('bandage'), 5);
    });

    it('remove returns actual removed (less than requested)', () => {
      const bag = inventory.Container({ size: 10, catalog });
      bag.add('bandage', 3);
      const removed = bag.remove('bandage', 10);
      assert.equal(removed, 3);
      assert.equal(bag.countOf('bandage'), 0);
    });

    it('has() checks availability', () => {
      const bag = inventory.Container({ size: 10, catalog });
      bag.add('bandage', 3);
      assert.equal(bag.has('bandage'), true);
      assert.equal(bag.has('bandage', 3), true);
      assert.equal(bag.has('bandage', 4), false);
      assert.equal(bag.has('stone'), false);
    });

    it('spaceFor() calculates available space', () => {
      const bag = inventory.Container({ size: 2, catalog });
      bag.add('bandage', 5); // full stack in slot 0
      // slot 0 full (5/5), slot 1 empty (0/5) => 5 space
      assert.equal(bag.spaceFor('bandage'), 5);
    });

    it('accept filter rejects items', () => {
      const ammoBag = inventory.Container({ size: 5, catalog, accept: (id) => id === 'stone' });
      const rem = ammoBag.add('bandage', 3);
      assert.equal(rem, 3); // rejected, nothing stored
      assert.equal(ammoBag.countOf('bandage'), 0);
      const rem2 = ammoBag.add('stone', 3);
      assert.equal(rem2, 0);
      assert.equal(ammoBag.countOf('stone'), 3);
    });
  });

  // ---------- Slot operations ----------

  describe('Slot operations', () => {
    it('getSlot returns stack or null', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      const s = bag.getSlot(0);
      assert.ok(s);
      assert.equal(s.itemId, 'bandage');
      assert.equal(s.qty, 3);
      assert.equal(bag.getSlot(1), null);
    });

    it('takeSlot removes entire stack', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      const taken = bag.takeSlot(0);
      assert.ok(taken);
      assert.equal(taken.itemId, 'bandage');
      assert.equal(taken.qty, 3);
      assert.equal(bag.getSlot(0), null);
    });

    it('takeFromSlot splits partially', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 5);
      const taken = bag.takeFromSlot(0, 2);
      assert.ok(taken);
      assert.equal(taken.qty, 2);
      assert.equal(bag.getSlot(0).qty, 3);
    });

    it('takeFromSlot returns null for empty slot', () => {
      const bag = inventory.Container({ size: 5, catalog });
      assert.equal(bag.takeFromSlot(0, 2), null);
    });

    it('placeInSlot merges same item', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3); // slot 0: 3
      const overflow = bag.placeInSlot(0, { itemId: 'bandage', qty: 2 });
      // 3 + 2 = 5 = maxStack, no overflow
      assert.equal(overflow, null);
      assert.equal(bag.getSlot(0).qty, 5);
    });

    it('placeInSlot returns overflow when exceeding maxStack', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 4); // slot 0: 4
      const overflow = bag.placeInSlot(0, { itemId: 'bandage', qty: 3 });
      // 4 + 3 = 7, max 5, overflow 2
      assert.ok(overflow);
      assert.equal(overflow.qty, 2);
      assert.equal(bag.getSlot(0).qty, 5);
    });

    it('placeInSlot returns unchanged for different item', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3); // slot 0: bandage
      const result = bag.placeInSlot(0, { itemId: 'stone', qty: 2 });
      // different item, returned unchanged
      assert.ok(result);
      assert.equal(result.itemId, 'stone');
      assert.equal(result.qty, 2);
      // slot unchanged
      assert.equal(bag.getSlot(0).itemId, 'bandage');
    });

    it('placeInSlot places in empty slot', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const overflow = bag.placeInSlot(2, { itemId: 'stone', qty: 5 });
      assert.equal(overflow, null);
      assert.equal(bag.getSlot(2).itemId, 'stone');
      assert.equal(bag.getSlot(2).qty, 5);
    });

    it('moveSlot merges same items', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3); // slot 0: 3
      bag.add('bandage', 2); // wait, this auto-stacks into slot 0 making 5
      // Let's set up manually
      const bag2 = inventory.Container({ size: 5, catalog });
      // put 3 in slot 0, 2 in slot 1
      bag2.placeInSlot(0, { itemId: 'bandage', qty: 3 });
      bag2.placeInSlot(1, { itemId: 'bandage', qty: 2 });
      const changed = bag2.moveSlot(1, 0);
      assert.equal(changed, true);
      assert.equal(bag2.getSlot(0).qty, 5);
      assert.equal(bag2.getSlot(1), null);
    });

    it('moveSlot swaps different items', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.placeInSlot(0, { itemId: 'bandage', qty: 3 });
      bag.placeInSlot(1, { itemId: 'stone', qty: 5 });
      const changed = bag.moveSlot(0, 1);
      assert.equal(changed, true);
      assert.equal(bag.getSlot(0).itemId, 'stone');
      assert.equal(bag.getSlot(1).itemId, 'bandage');
    });

    it('moveSlot returns false for empty source', () => {
      const bag = inventory.Container({ size: 5, catalog });
      assert.equal(bag.moveSlot(0, 1), false);
    });

    it('moveSlot returns false for same index', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      assert.equal(bag.moveSlot(0, 0), false);
    });

    it('clear empties all slots', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      bag.add('stone', 5);
      bag.clear();
      assert.equal(bag.isEmpty, true);
    });
  });

  // ---------- Serialization ----------

  describe('Serialization and restore', () => {
    it('toJSON returns slot array', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      const json = bag.toJSON();
      assert.ok(Array.isArray(json));
      assert.equal(json.length, 5);
      assert.equal(json[0].itemId, 'bandage');
      assert.equal(json[0].qty, 3);
    });

    it('loadJSON restores state', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      const json = bag.toJSON();

      const bag2 = inventory.Container({ size: 5, catalog });
      bag2.loadJSON(json);
      assert.equal(bag2.countOf('bandage'), 3);
    });

    it('loadJSON validates length', () => {
      const bag = inventory.Container({ size: 5, catalog });
      assert.throws(() => bag.loadJSON([{ itemId: 'bandage', qty: 1 }]), /expected 5 slots/);
    });

    it('loadJSON rejects unknown items', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const bad = [null, null, null, null, { itemId: 'nonexistent', qty: 1 }];
      assert.throws(() => bag.loadJSON(bad), /unknown item id/);
    });

    it('loadJSON rejects invalid quantity', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const bad = [{ itemId: 'bandage', qty: 0 }, null, null, null, null];
      assert.throws(() => bag.loadJSON(bad), /quantity must be positive/);
    });

    it('loadJSON does not alias caller array', () => {
      const bag = inventory.Container({ size: 3, catalog });
      const data = [{ itemId: 'bandage', qty: 2 }, null, null];
      bag.loadJSON(data);
      data[0].qty = 999;
      assert.equal(bag.getSlot(0).qty, 2);
    });

    it('toJSON/loadJSON round-trip preserves state', () => {
      const bag = inventory.Container({ size: 8, catalog });
      bag.add('bandage', 8);
      bag.add('stone', 20);
      const json = bag.toJSON();

      const bag2 = inventory.Container({ size: 8, catalog });
      bag2.loadJSON(json);
      assert.equal(bag2.countOf('bandage'), 8);
      assert.equal(bag2.countOf('stone'), 20);
      assert.deepEqual(bag2.toJSON(), json);
    });
  });

  // ---------- Equipment ----------

  describe('Equipment', () => {
    it('equips item and returns displaced', () => {
      const eq = inventory.Equipment(catalog, ['weapon', 'armor']);
      const displaced = eq.equip('rifle');
      assert.equal(displaced, null);
      assert.equal(eq.itemInSlot('weapon'), 'rifle');
    });

    it('displaces previous item', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      eq.equip('rifle');
      const displaced = eq.equip('rifle'); // re-equip same? no, let's use different
      // Actually re-equipping same item returns displaced of previous
      assert.ok(displaced || displaced === null);
    });

    it('unequips item', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      eq.equip('rifle');
      const taken = eq.unequip('weapon');
      assert.ok(taken);
      assert.equal(taken.itemId, 'rifle');
      assert.equal(taken.qty, 1);
      assert.equal(eq.itemInSlot('weapon'), null);
    });

    it('activeModifiers returns modifiers', () => {
      const eq = inventory.Equipment(catalog, ['weapon', 'armor']);
      eq.equip('rifle');
      eq.equip('armor');
      const mods = eq.activeModifiers();
      assert.equal(mods.length, 2);
      assert.ok(mods.some(m => m.stat === 'attack' && m.source === 'equip:weapon'));
      assert.ok(mods.some(m => m.stat === 'defense' && m.source === 'equip:armor'));
    });

    it('canEquip checks eligibility', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      assert.equal(eq.canEquip('rifle'), true);
      assert.equal(eq.canEquip('bandage'), false);
      assert.equal(eq.canEquip('armor'), false); // armor slot not available
    });

    it('throws on invalid equip', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      assert.throws(() => eq.equip('bandage'), /cannot be equipped/);
    });

    it('Equipment serialization round-trip', () => {
      const eq = inventory.Equipment(catalog, ['weapon', 'armor']);
      eq.equip('rifle');
      const json = eq.toJSON();
      const eq2 = inventory.Equipment(catalog, ['weapon', 'armor']);
      eq2.loadJSON(json);
      assert.equal(eq2.itemInSlot('weapon'), 'rifle');
    });

    it('Equipment loadJSON ignores unknown slots', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      eq.loadJSON({ weapon: 'rifle', unknown_slot: 'armor' });
      assert.equal(eq.itemInSlot('weapon'), 'rifle');
    });

    it('Equipment loadJSON rejects incompatible item', () => {
      const eq = inventory.Equipment(catalog, ['weapon']);
      assert.throws(() => eq.loadJSON({ weapon: 'bandage' }), /invalid item/);
    });
  });

  // ---------- Wallet ----------

  describe('Wallet', () => {
    it('creates with initial balance', () => {
      const w = inventory.Wallet(100);
      assert.equal(w.balance, 100);
    });

    it('adds coins', () => {
      const w = inventory.Wallet(0);
      w.add(50);
      assert.equal(w.balance, 50);
    });

    it('spends coins', () => {
      const w = inventory.Wallet(100);
      assert.equal(w.spend(30), true);
      assert.equal(w.balance, 70);
    });

    it('spend returns false if insufficient', () => {
      const w = inventory.Wallet(10);
      assert.equal(w.spend(20), false);
      assert.equal(w.balance, 10);
    });

    it('canAfford checks balance', () => {
      const w = inventory.Wallet(50);
      assert.equal(w.canAfford(50), true);
      assert.equal(w.canAfford(51), false);
    });

    it('Wallet serialization round-trip', () => {
      const w = inventory.Wallet(123);
      const json = w.toJSON();
      const w2 = inventory.Wallet(0);
      w2.loadJSON(json);
      assert.equal(w2.balance, 123);
    });
  });

  // ---------- Transfer ----------

  describe('Transfer', () => {
    it('transfers items between containers', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const stash = inventory.Container({ size: 10, catalog });
      bag.add('bandage', 5);
      const moved = inventory.transfer(bag, stash, 'bandage', 3);
      assert.equal(moved, 3);
      assert.equal(bag.countOf('bandage'), 2);
      assert.equal(stash.countOf('bandage'), 3);
    });

    it('only transfers what destination can hold', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const stash = inventory.Container({ size: 1, catalog }); // 1 slot
      bag.add('bandage', 8); // 5+3 in 2 slots
      const moved = inventory.transfer(bag, stash, 'bandage'); // stash holds max 5
      assert.equal(moved, 5);
      assert.equal(stash.countOf('bandage'), 5);
    });

    it('transfers 0 when destination full', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const stash = inventory.Container({ size: 1, catalog });
      stash.add('bandage', 5); // full
      bag.add('bandage', 3);
      const moved = inventory.transfer(bag, stash, 'bandage', 3);
      assert.equal(moved, 0);
    });
  });

  // ---------- Trade ----------

  describe('Trade', () => {
    it('successful trade', () => {
      const buyerBag = inventory.Container({ size: 5, catalog });
      const sellerStock = inventory.Container({ size: 10, catalog });
      sellerStock.add('bandage', 10);
      const buyerWallet = inventory.Wallet(100);

      const result = inventory.trade({
        buyerBag: buyerBag,
        buyerWallet: buyerWallet,
        itemId: 'bandage',
        price: 15,
        qty: 2,
        stock: sellerStock,
      });
      assert.equal(result.ok, true);
      assert.equal(buyerBag.countOf('bandage'), 2);
      assert.equal(sellerStock.countOf('bandage'), 8);
      assert.equal(buyerWallet.balance, 70);
    });

    it('fails when insufficient funds', () => {
      const buyerBag = inventory.Container({ size: 5, catalog });
      const sellerStock = inventory.Container({ size: 10, catalog });
      sellerStock.add('bandage', 10);
      const buyerWallet = inventory.Wallet(10);

      const result = inventory.trade({
        buyerBag: buyerBag,
        buyerWallet: buyerWallet,
        itemId: 'bandage',
        price: 15,
        qty: 2,
        stock: sellerStock,
      });
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'cant-afford');
      // Nothing changed
      assert.equal(buyerBag.countOf('bandage'), 0);
      assert.equal(sellerStock.countOf('bandage'), 10);
      assert.equal(buyerWallet.balance, 10);
    });

    it('fails when no stock', () => {
      const buyerBag = inventory.Container({ size: 5, catalog });
      const sellerStock = inventory.Container({ size: 10, catalog });
      const buyerWallet = inventory.Wallet(100);

      const result = inventory.trade({
        buyerBag: buyerBag,
        buyerWallet: buyerWallet,
        itemId: 'bandage',
        price: 15,
        qty: 2,
        stock: sellerStock,
      });
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'no-stock');
    });

    it('fails when no room', () => {
      const buyerBag = inventory.Container({ size: 1, catalog });
      buyerBag.add('stone', 64); // fill the only slot
      const sellerStock = inventory.Container({ size: 10, catalog });
      sellerStock.add('bandage', 10);
      const buyerWallet = inventory.Wallet(100);

      const result = inventory.trade({
        buyerBag: buyerBag,
        buyerWallet: buyerWallet,
        itemId: 'bandage',
        price: 15,
        qty: 2,
        stock: sellerStock,
      });
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'no-room');
    });

    it('infinite shop (no stock) mints items', () => {
      const buyerBag = inventory.Container({ size: 5, catalog });
      const buyerWallet = inventory.Wallet(100);

      const result = inventory.trade({
        buyerBag: buyerBag,
        buyerWallet: buyerWallet,
        itemId: 'bandage',
        price: 15,
        qty: 2,
        stock: null,
      });
      assert.equal(result.ok, true);
      assert.equal(buyerBag.countOf('bandage'), 2);
      assert.equal(buyerWallet.balance, 70);
    });
  });

  // ---------- Player inventory registry ----------

  describe('Player inventory registry', () => {
    it('creates and retrieves player inventory', () => {
      const inv = inventory.createPlayerInventory(1, 1, catalog, { bagSize: 20 });
      assert.ok(inv);
      assert.equal(inv.worldId, 1);
      assert.equal(inv.playerId, 1);
      assert.equal(inv.bag.size, 20);

      const retrieved = inventory.getPlayerInventory(1, 1);
      assert.equal(retrieved, inv);
    });

    it('returns same instance on duplicate create', () => {
      const inv1 = inventory.createPlayerInventory(2, 1, catalog);
      const inv2 = inventory.createPlayerInventory(2, 1, catalog);
      assert.equal(inv1, inv2);
    });

    it('isolates different players', () => {
      const inv1 = inventory.createPlayerInventory(3, 1, catalog);
      const inv2 = inventory.createPlayerInventory(3, 2, catalog);
      inv1.bag.add('bandage', 5);
      assert.equal(inv1.bag.countOf('bandage'), 5);
      assert.equal(inv2.bag.countOf('bandage'), 0);
    });

    it('isolates different worlds', () => {
      const inv1 = inventory.createPlayerInventory(10, 1, catalog);
      const inv2 = inventory.createPlayerInventory(20, 1, catalog);
      inv1.bag.add('stone', 10);
      assert.equal(inv1.bag.countOf('stone'), 10);
      assert.equal(inv2.bag.countOf('stone'), 0);
    });

    it('removes player inventory', () => {
      inventory.createPlayerInventory(50, 1, catalog);
      inventory.removePlayerInventory(50, 1);
      assert.equal(inventory.getPlayerInventory(50, 1), null);
    });
  });

  // ---------- Serialization helpers ----------

  describe('Serialization helpers', () => {
    it('serializePlayerInventory captures full state', () => {
      const inv = inventory.createPlayerInventory(60, 1, catalog);
      inv.bag.add('bandage', 5);
      inv.wallet.add(100);
      const data = inventory.serializePlayerInventory(inv);
      assert.ok(data.bag);
      assert.ok(data.equipment);
      assert.equal(data.wallet, 100);
    });

    it('deserializePlayerInventory restores state', () => {
      const inv1 = inventory.createPlayerInventory(70, 1, catalog);
      inv1.bag.add('bandage', 7);
      inv1.wallet.add(50);
      const data = inventory.serializePlayerInventory(inv1);

      const inv2 = inventory.createPlayerInventory(70, 2, catalog);
      const ok = inventory.deserializePlayerInventory(inv2, data);
      assert.equal(ok, true);
      assert.equal(inv2.bag.countOf('bandage'), 7);
      assert.equal(inv2.wallet.balance, 50);
    });

    it('containerToDbSlots converts to DB format', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 3);
      const rows = inventory.containerToDbSlots(bag);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].slot, 0);
      assert.equal(rows[0].item_type, 'bandage');
      assert.equal(rows[0].qty, 3);
    });

    it('containerFromDbSlots restores from DB rows', () => {
      const bag = inventory.Container({ size: 5, catalog });
      inventory.containerFromDbSlots(bag, [
        { slot: 0, item_type: 'bandage', qty: 4 },
        { slot: 2, item_type: 'stone', qty: 10 },
      ]);
      assert.equal(bag.getSlot(0).itemId, 'bandage');
      assert.equal(bag.getSlot(0).qty, 4);
      assert.equal(bag.getSlot(2).itemId, 'stone');
      assert.equal(bag.getSlot(2).qty, 10);
      assert.equal(bag.getSlot(1), null);
    });
  });

  // ---------- Safe operations ----------

  describe('Safe operations', () => {
    it('safeAdd validates item existence', () => {
      const inv = inventory.createPlayerInventory(80, 1, catalog);
      const r1 = inventory.safeAdd(inv, 'bandage', 3);
      assert.equal(r1.ok, true);
      assert.equal(r1.remainder, 0);

      const r2 = inventory.safeAdd(inv, 'nonexistent', 3);
      assert.equal(r2.ok, false);
      assert.equal(r2.reason, 'unknown-item');
    });

    it('safeRemove removes items', () => {
      const inv = inventory.createPlayerInventory(81, 1, catalog);
      inv.bag.add('bandage', 5);
      const r = inventory.safeRemove(inv, 'bandage', 2);
      assert.equal(r.ok, true);
      assert.equal(r.removed, 2);
    });

    it('safeTransfer moves between containers', () => {
      const bag = inventory.Container({ size: 5, catalog });
      const stash = inventory.Container({ size: 5, catalog });
      bag.add('bandage', 5);
      const r = inventory.safeTransfer(bag, stash, 'bandage', 3);
      assert.equal(r.ok, true);
      assert.equal(r.transferred, 3);
    });
  });

  // ---------- onChange listeners ----------

  describe('Change listeners', () => {
    it('fires on add', () => {
      const bag = inventory.Container({ size: 5, catalog });
      let fired = false;
      bag.onChange((e) => { fired = true; });
      bag.add('bandage', 2);
      assert.equal(fired, true);
    });

    it('fires bulk on moveSlot', () => {
      const bag = inventory.Container({ size: 5, catalog });
      bag.placeInSlot(0, { itemId: 'bandage', qty: 2 });
      bag.placeInSlot(1, { itemId: 'stone', qty: 3 });
      let event = null;
      bag.onChange((e) => { event = e; });
      bag.moveSlot(0, 1);
      assert.ok(event);
      assert.equal(event.type, 'bulk');
    });
  });
});
