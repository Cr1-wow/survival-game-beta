'use strict';

/**
 * Server-side crafting module (Stage 4.5).
 *
 * Recipes are loaded from data/recipes.json (data-driven, not hardcoded in
 * handlers). Matching is count-based (shapeless) which fits our slot inventory.
 * Shaped grid matching is deferred (would need a crafting-grid UI).
 *
 * All mutations are applied atomically: ingredients are deducted only after
 * validating availability AND that the result fits in the bag; on failure the
 * bag is restored.
 */

const fs = require('fs');
const path = require('path');

const RECIPES_PATH = path.join(__dirname, '..', '..', 'data', 'recipes.json');

let _recipes = null; // id -> recipe
let _recipeList = [];

function loadRecipes() {
  _recipes = new Map();
  _recipeList = [];
  let raw = [];
  try {
    const text = fs.readFileSync(RECIPES_PATH, 'utf8');
    raw = JSON.parse(text);
  } catch (e) {
    console.error('[CRAFT] Failed to load recipes:', e.message);
    raw = [];
  }
  if (!Array.isArray(raw)) raw = [];
  for (const r of raw) {
    if (!r || !r.id || !r.resultType) continue;
    const recipe = {
      id: String(r.id),
      resultType: String(r.resultType),
      resultQty: Math.max(1, Number(r.resultQty) || 1),
      station: r.station === 'workbench' ? 'workbench' : 'hand',
      ingredients: Array.isArray(r.ingredients) ? r.ingredients.map((i) => ({
        itemType: String(i.itemType),
        qty: Math.max(1, Number(i.qty) || 1),
      })) : [],
    };
    _recipes.set(recipe.id, recipe);
    _recipeList.push(recipe);
  }
  return _recipeList;
}

function ensureLoaded() {
  if (!_recipes) loadRecipes();
}

function getRecipes(station) {
  ensureLoaded();
  if (!station) return [..._recipeList];
  return _recipeList.filter((r) => station === 'workbench' ? true : r.station === 'hand');
}

function getRecipe(id) {
  ensureLoaded();
  return _recipes.get(String(id)) || null;
}

function countInBag(inv, itemId) {
  if (!inv || !inv.bag) return 0;
  try { return inv.bag.countOf(itemId); } catch (e) { return 0; }
}

function canCraft(inv, recipeId, count, opts) {
  ensureLoaded();
  const o = opts || {};
  const recipe = getRecipe(recipeId);
  if (!recipe) return { ok: false, reason: 'unknown-recipe' };
  const n = Math.max(1, Math.floor(count || 1));
  const station = o.station === 'workbench' ? 'workbench' : 'hand';

  // Station availability: hand recipes available everywhere; workbench recipes only at workbench
  if (recipe.station === 'workbench' && station !== 'workbench') {
    return { ok: false, reason: 'workbench-required' };
  }
  if (recipe.station === 'workbench' && !o.nearWorkbench) {
    return { ok: false, reason: 'no-workbench-nearby' };
  }

  // Check ingredients
  const missing = [];
  for (const ing of recipe.ingredients) {
    const have = countInBag(inv, ing.itemType);
    const need = ing.qty * n;
    if (have < need) missing.push({ itemType: ing.itemType, have: have, need: need });
  }
  if (missing.length) return { ok: false, reason: 'missing-ingredients', missing: missing };

  // Check result fits (spaceFor)
  try {
    const space = inv.bag.spaceFor(recipe.resultType);
    if (space < recipe.resultQty * n) {
      return { ok: false, reason: 'inventory-full' };
    }
  } catch (e) {
    // fall through; attempt add will catch
  }

  return { ok: true };
}

function craft(inv, recipeId, count, opts) {
  ensureLoaded();
  const o = opts || {};
  const check = canCraft(inv, recipeId, count, o);
  if (!check.ok) return check;

  const recipe = getRecipe(recipeId);
  const n = Math.max(1, Math.floor(count || 1));
  const totalResult = recipe.resultQty * n;

  // Deduct ingredients
  const removed = [];
  for (const ing of recipe.ingredients) {
    const r = inv.bag.remove(ing.itemType, ing.qty * n);
    removed.push({ itemType: ing.itemType, qty: r });
  }

  // Add result
  const remainder = inv.bag.add(recipe.resultType, totalResult);
  const added = totalResult - (remainder || 0);
  if (added < totalResult) {
    // Rollback
    if (added > 0) inv.bag.remove(recipe.resultType, added);
    for (const r of removed) {
      if (r.qty > 0) inv.bag.add(r.itemType, r.qty);
    }
    return { ok: false, reason: 'inventory-full' };
  }

  return { ok: true, result: { itemType: recipe.resultType, qty: totalResult } };
}

module.exports = {
  loadRecipes,
  getRecipes,
  getRecipe,
  canCraft,
  craft,
  RECIPES_PATH,
};
