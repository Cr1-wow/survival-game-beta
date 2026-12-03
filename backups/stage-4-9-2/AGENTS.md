# Project Notes

## How to run/test
- Start: `npm start` (port 8000, 127.0.0.1 only)
- Tests: `npm test` (node:test, 125 tests)
- DB: PGlite by default, PostgreSQL via DATABASE_URL env

## Stage 4.1 — Open World (COMPLETE)
- World size: 4096×4096, chunk size 64×64 (64×64 chunks)
- Terrain: seeded Perlin noise + FBM, 7 biomes, height 0-256
- View distance: 3 chunks (49 loaded simultaneously)
- LOD: 3 levels (64/32/16 segments) with skirt for gap filling
- InstancedMesh: trees, bushes, rocks, ores grouped by type
- Resource persistence: DB-backed (resource_nodes table), upsert on harvest/respawn
- Server modules: src/server/{terrain,chunks,collisions,resources}.js
- Client modules: public/{terrain,game,net}.js
- New DB tables: world_chunks (modified terrain), resource_nodes (modified resources)
- Coordinate system: server (x,y) horizontal, z=height; client maps to (X, height, Z)

## Stage 4.2.1 — Inventory Research (COMPLETE)
- Research report: STAGE4_2_1_INVENTORY_RESEARCH_REPORT.md
- Recommended: miaoda-game-inventory-core (npm, MIT, zero deps)

## Stage 4.2.2 — Inventory Integration Prep (COMPLETE)
- Installed: miaoda-game-inventory-core@0.3.1 (exact, MIT, zero deps)
- Server module: src/server/inventory.js (wraps library via dynamic import)
- Library verified: ItemCatalog, Container, Equipment, Wallet, transfer, trade
- Serialization: toJSON/loadJSON round-trip tested
- DB helpers: containerToDbSlots, containerFromDbSlots, serialize/deserialize player inventory
- Player registry: per-world/per-player isolated inventories
- Tests: test/inventory.test.js (69 tests covering all library operations)
- No UI or WebSocket handlers added yet (per constraints)
- Terrain/chunks/resources untouched

## Stage 4.2.3 — Server Integration & Persistence (COMPLETE)
- WebSocket handlers: inventory_move, inventory_split, inventory_drop, inventory_pickup, container_open, container_transfer
- Player inventory created/loaded on join, saved on leave/periodic/shutdown
- DB persistence: inventory_items (bag), containers+container_items (equipment), world_players.coins (wallet)
- Idempotency: reqId dedup cache (60s TTL)
- Seed data: item_defs (wood, stone, fiber, wooden_axe, stone_pickaxe), resource_types
- Migration: ALTER TABLE world_players ADD COLUMN coins
- Tests: test/inventory-persistence.test.js (8), test/inventory-server.test.js (3)
- Terrain/chunks/resources logic untouched (only DB seed for resource_types)

## Key conventions
- No bundler: ES modules via import map in index.html
- Server authority: client sends input only, never positions
- Touch controls: virtual joystick via pointer events
- Tests must not break existing tests (now 125 total)
- Terrain algorithm identical on client and server (src/server/terrain.js = public/terrain.js)
- Inventory: server-authoritative, DB-backed, using miaoda-game-inventory-core patterns
- Inventory module is ESM-wrapped: call await inventory.init() before use
- Inventory WS messages carry reqId for dedup; server returns inventory_result/inventory_state/container_state
## Stage 4.2.4 — Inventory UI (COMPLETE)
- UI: inventory panel, hotbar, drag-drop, split, equipment slots
- World drops: dropped items in 3D, pickup by click/proximity, concurrency-safe
- Files: public/{index.html,game.js,net.js}, server.js dropped items
- Tests: 125 total, all pass
- Dropped items not persisted across restart (in-memory only)

## Stage 4.4.2 — Building (COMPLETE)
- Shared engine: shared/building-engine.js (UMD, rust-base-builder engine ported to JS)
- Server: src/server/buildings.js; table buildings; handlers build_place/build_remove
- Client: ghost preview, build mode UI, render placed buildings
- Tests: test/building-engine.test.js (7), test/building-server.test.js (2)
- Struct stability prepared (engine available), cascade deferred to 4.4.3

## Stage 4.4.3 — Tool Cupboard & Permissions (COMPLETE)
- TC: tool_cupboards, cupboard_auth; permissions BUILD/UPGRADE/DEMOLISH/CUPBOARD_ADMIN + owner
- Server: src/server/buildings.js extended; handlers cupboard_open/grant/revoke/transfer, build_upgrade
- Cascade collapse via engine.removeCommand; territories radius 16
- Client: cupboard panel
- Tests: building-engine 7, building-server 2 (plus new manual scenarios)

## Stage 4.5 — Crafting, Recipes & Manufacturing (IN PROGRESS)
- Recipes: data/recipes.json (data-driven), src/server/crafting.js
- WS handler: craft (dedup via reqId)
- Client: crafting panel (public/game.js, public/index.html), sendCraft (public/net.js)
- Workbench: new building type workbench in shared/building-engine.js
- Tests: test/crafting.test.js

## Stage 4.6 — Combat & PvP (IN PROGRESS)
- Combat: src/server/combat.js, data/combat-config.json
- WS handler: attack/hit/shoot/melee/ranged (dedup via reqId)
- Health/dead broadcast in state, player_damaged events
- Client: health bar, attack button, sendAttack
- Tests: test/combat.test.js (12), test/combat-server.test.js (1)

## Stage 4.7 — Death, Loot & Respawn (COMPLETE)
- Death: src/server/death.js, data/death-config.json
- WS handler: respawn, loot_spawned, loot_removed_many
- Client: death screen, health bar, sendRespawn, loot container UI
- Tests: test/death.test.js (4), test/death-server.test.js (1)
- Config: dropBag, dropEquipped, containerLifetimeMs, keepOnDeath, interactionRadius
- Total test count: 150 (all test files run with DB_DRIVER=pglite node --test test/*.test.js)

## Stage 4.8 — Multiplayer Reliability and Server Authority (COMPLETE)
- Room isolation: players in different rooms don't see each other's state
- Reconnection: player state (inventory, health, position) saved on leave, restored on rejoin
- Server authority: all critical actions validated server-side (msg.t checks, room/DB world/player ID reqs)
- Message validation: JSON.parse try/catch, object type check, reqId dedup cache (60s TTL)
- Rate limiting: MAX_PLAYERS=8, harvest distance check, inventory operation guards
- Synchronization: player state broadcast per-tick, client lerp interpolation
- Integrity: impossible movement, cross-room isolation, unauthorised state changes rejected
- Tests: 150 passing across db.test.js, world.test terrain.test, inventory.test, crafting.test, combat.test, death.test, death-server.test, resource-persistence.test, world-isolation.test, building-engine.test
- Demo scenes for visual direction: public/demo-character-forest.html, public/demo-base-nature.html, public/demo-mountain-terrain.html
