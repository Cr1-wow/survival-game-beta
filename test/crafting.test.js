'use strict';

const assert = require('node:assert/strict');
const { describe, it, before, after } = require('node:test');
const inventory = require('../src/server/inventory');
const crafting = require('../src/server/crafting');

let catalog;

before(async () => {
  await inventory.init();
  crafting.loadRecipes();
  catalog = inventory.buildCatalogFromDefsArray([
    { id: 'wood', kind: 'resource', maxStack: 99 },
    { id: 'stone', kind: 'resource', maxStack: 99 },
    { id: 'wooden_axe', kind: 'tool', maxStack: 1 },
    { id: 'wooden_pickaxe', kind: 'tool', maxStack: 1 },
    { id: 'stone_axe', kind: 'tool', maxStack: 1 },
    { id: 'stone_pickaxe', kind: 'tool', maxStack: 1 },
  ]);
});

after(() => {
  inventory.clearAllInventories();
});

describe('Crafting module', () => {
  it('loads recipes', () => {
    const recipes = crafting.getRecipes();
    assert.ok(Array.isArray(recipes));
    assert.ok(recipes.length >= 4);
    const r = crafting.getRecipe('wooden_axe');
    assert.ok(r);
    assert.equal(r.resultType, 'wooden_axe');
    assert.equal(r.station, 'hand');
  });

  it('returns undefined for unknown recipe', () => {
    assert.equal(crafting.getRecipe('nonexistent'), null);
  });

  it('crafts successfully when ingredients present', () => {
    const inv = inventory.createPlayerInventory(1, 1, catalog, { bagSize: 10 });
    inv.bag.add('wood', 5);
    inv.bag.add('stone', 2);
    const res = crafting.craft(inv, 'wooden_axe', 1, { station: 'hand', nearWorkbench: false });
    assert.equal(res.ok, true);
    assert.equal(res.result.itemType, 'wooden_axe');
    assert.equal(res.result.qty, 1);
    assert.equal(inv.bag.countOf('wood'), 0);
    assert.equal(inv.bag.countOf('stone'), 0);
    assert.equal(inv.bag.countOf('wooden_axe'), 1);
  });

  it('fails when ingredients missing', () => {
    const inv = inventory.createPlayerInventory(1, 2, catalog, { bagSize: 10 });
    inv.bag.add('wood', 2); // need 5
    inv.bag.add('stone', 2);
    const res = crafting.craft(inv, 'wooden_axe', 1, { station: 'hand', nearWorkbench: false });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'missing-ingredients');
    // ingredients untouched
    assert.equal(inv.bag.countOf('wood'), 2);
    assert.equal(inv.bag.countOf('stone'), 2);
    assert.equal(inv.bag.countOf('wooden_axe'), 0);
  });

  it('fails on unknown recipe id', () => {
    const inv = inventory.createPlayerInventory(1, 3, catalog, { bagSize: 10 });
    inv.bag.add('wood', 5);
    const res = crafting.craft(inv, 'fake_recipe', 1, { station: 'hand', nearWorkbench: false });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'unknown-recipe');
  });

  it('reports inventory-full when no space for result (canCraft, no mutation)', () => {
    const inv = inventory.createPlayerInventory(1, 4, catalog, { bagSize: 2 });
    inv.bag.add('wood', 5);
    inv.bag.add('stone', 2);
    const beforeWood = inv.bag.countOf('wood');
    const beforeStone = inv.bag.countOf('stone');
    const check = crafting.canCraft(inv, 'wooden_axe', 1, { station: 'hand', nearWorkbench: false });
    assert.equal(check.ok, false);
    assert.equal(check.reason, 'inventory-full');
    // no mutation
    assert.equal(inv.bag.countOf('wood'), beforeWood);
    assert.equal(inv.bag.countOf('stone'), beforeStone);
    assert.equal(inv.bag.countOf('wooden_axe'), 0);
  });

  it('crafts multiple units', () => {
    const inv = inventory.createPlayerInventory(1, 5, catalog, { bagSize: 10 });
    inv.bag.add('wood', 10);
    inv.bag.add('stone', 4);
    const res = crafting.craft(inv, 'wooden_axe', 2, { station: 'hand', nearWorkbench: false });
    assert.equal(res.ok, true);
    assert.equal(res.result.qty, 2);
    assert.equal(inv.bag.countOf('wooden_axe'), 2);
    assert.equal(inv.bag.countOf('wood'), 0);
    assert.equal(inv.bag.countOf('stone'), 0);
  });

  it('workbench recipe fails without nearby workbench', () => {
    const inv = inventory.createPlayerInventory(1, 6, catalog, { bagSize: 10 });
    inv.bag.add('wood', 3);
    inv.bag.add('stone', 8);
    const res = crafting.craft(inv, 'stone_axe', 1, { station: 'workbench', nearWorkbench: false });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'no-workbench-nearby');
    assert.equal(inv.bag.countOf('wood'), 3);
    assert.equal(inv.bag.countOf('stone'), 8);
  });

  it('workbench recipe succeeds with nearby workbench', () => {
    const inv = inventory.createPlayerInventory(1, 7, catalog, { bagSize: 10 });
    inv.bag.add('wood', 3);
    inv.bag.add('stone', 8);
    const res = crafting.craft(inv, 'stone_axe', 1, { station: 'workbench', nearWorkbench: true });
    assert.equal(res.ok, true);
    assert.equal(res.result.itemType, 'stone_axe');
    assert.equal(inv.bag.countOf('wood'), 0);
    assert.equal(inv.bag.countOf('stone'), 0);
    assert.equal(inv.bag.countOf('stone_axe'), 1);
  });

  it('workbench recipe fails when station is hand', () => {
    const inv = inventory.createPlayerInventory(1, 8, catalog, { bagSize: 10 });
    inv.bag.add('wood', 3);
    inv.bag.add('stone', 8);
    const res = crafting.craft(inv, 'stone_axe', 1, { station: 'hand', nearWorkbench: true });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'workbench-required');
  });

  it('canCraft reports missing ingredients without mutating', () => {
    const inv = inventory.createPlayerInventory(1, 9, catalog, { bagSize: 10 });
    inv.bag.add('wood', 1);
    const check = crafting.canCraft(inv, 'wooden_axe', 1, { station: 'hand', nearWorkbench: false });
    assert.equal(check.ok, false);
    assert.equal(check.reason, 'missing-ingredients');
    assert.ok(Array.isArray(check.missing));
    assert.equal(inv.bag.countOf('wood'), 1);
  });

  it('getRecipes filters by station', () => {
    const hand = crafting.getRecipes('hand');
    const all = crafting.getRecipes();
    assert.ok(hand.length <= all.length);
    assert.ok(hand.every((r) => r.station === 'hand'));
  });
});
