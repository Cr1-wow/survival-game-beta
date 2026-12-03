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

## Stage 4.9.2 — Project Structure Audit & Safe Reorganization (COMPLETE)
- Перемещены все корневые Markdown-отчёты в `docs/` (24 файла).
- Созданы `docs/PROJECT_STRUCTURE.md`, `docs/FILE_MOVEMENT_LOG.md`, `docs/PROJECT_STATUS.md`.
- Обновлены `docs/CODE_PROVENANCE.md` и `AGENTS.md`.
- Игровой код, WebSocket-протокол, БД, миграции и игровые системы не изменялись.
- Ассеты, `tmp/`, `pgdata2/` и preview-файлы не удалялись.
## Stage 4.9.3 — Global Game Interface: Rust-Inspired Menu Skeleton (IN PROGRESS)
- Создан прототип глобального интерфейса в `experiments/global-ui/`.
- Включены экраны: Главный, Выбор режима, Браузер серверов, Профиль, Настройки, Обратная связь.
- Визуальный стиль: тёмная индустриальная атмосфера, качественная типографика, четкая иерархия.
- Использован собственный UI без сторонних тяжелых зависимостей.
- Интерфейс изолирован от основной игры, работает автономно.
- Проверено: запуск без JavaScript-ошибок, адаптив под мобильные экраны.

## Stage 4.9.5 — Survival HUD Prototype (COMPLETE)
- Создан изолированный HUD-прототип в `experiments/game-hud/`.
- Источник: MIT `threejsassets/game-hud` (изучен фактический код, LICENSE сохранён).
- Компоненты: vitals (здоровье/голод/жажда/выносливость), хотбар 10 слотов, мини-карта, ping/соединение, подсказка, инвентарь/экипировка/контейнер.
- Данные демонстрационные (DEMO), WebSocket не трогался.
- Не изменены: server.js, public/game.js, public/net.js, БД, игровые системы.
- Симлинк public/experiments исправлен на /workspace/experiments (отдаёт и global-ui, и game-hud).
- Preview: http://127.0.0.1:8000/experiments/game-hud/index.html (HTTP 200, headless без ошибок).

## Stage 4.9.6 — HUD Visual Quality Review & Replacement Research (COMPLETE)
- Исследованы реальные кандидаты (код/лицензии/демо): threejsassets/game-hud (MIT), anton-mirazchiyski/Inventory-Management-UI (MIT), tiny-playworks/game-ui-lab (MIT, React — несовместим), MickMickMick73/Rust-Mod-UI-Kit (без лицензии — только референс), ufna/VaCuus (NOASSERTION — не подходит).
- Рекомендация: основа = game-hud (скин horror/survival) + инвентарь/экипировка = Inventory-Management-UI + иконки Game-icons.net (CC BY 3.0).
- Текущий прототип experiments/game-hud сохранён для сравнения, не удалялся.
- Интеграция не выполнялась — ждёт согласования визуальной основы.

## Stage 4.9.7 — Professional Survival HUD Assembly (COMPLETE)
- Пересобран HUD в `experiments/game-hud/` на основе готовых компонентов.
- Источники: game-hud (MIT) — панели/vitals/хотбар/мини-карта/компас; Inventory-Management-UI (MIT) — сетка инвентаря, экипировка (8 слотов), тултипы, drag-drop; game-icons.net (CC BY 3.0) — 78 SVG-иконок.
- Rust-Mod-UI-Kit использован только как визуальный референс (нет лицензии).
- Все данные демонстрационные (баннер DEMO), к серверу не подключено.
- Не изменены: server.js, public/game.js, public/net.js, WebSocket, БД, игровые системы.
- Текущий прототип v1 сохранён в backups/stage-4-9-7-hud-v1/.
- Preview: http://127.0.0.1:8000/experiments/game-hud/index.html (HTTP 200, headless без ошибок, JS syntax OK).

## Stage 4.9.7 — Professional Survival HUD Assembly (COMPLETE)
- Пересобран HUD в `experiments/game-hud/` на основе готовых компонентов.
- Источники: game-hud (MIT) — панели/vitals/хотбар/мини-карта/компас; Inventory-Management-UI (MIT) — сетка инвентаря, экипировка (8 слотов), тултипы, drag-drop; game-icons.net (CC BY 3.0) — 78 SVG-иконок.
- Rust-Mod-UI-Kit использован только как визуальный референс (нет лицензии).
- Все данные демонстрационные (баннер DEMO), к серверу не подключено.
- Не изменены: server.js, public/game.js, public/net.js, WebSocket, БД, игровые системы.
- Текущий прототип v1 сохранён в backups/stage-4-9-7-hud-v1/.
- Preview: http://127.0.0.1:8000/experiments/game-hud/index.html (HTTP 200, headless без ошибок, CSS/JS загружаются).

## Stage 4.9.8 — Beta 0.1 Full Game Flow (IN PROGRESS)
- Loading screen added to public/index.html
- Net connection events monitored, loading screen hides on welcome
- Game already functional: Three.js terrain, player sync, inventory, crafting, building
- Multiplayer via WebSocket already works
- Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок)

## Stage 4.9.8 — Beta 0.1 Full Game Flow (IN PROGRESS)
- Loading screen added to public/index.html
- Main menu added with Lobby/LAN/Singleplayer buttons
- Net connection events monitored, loading screen hides on welcome
- LAN server browser with IP detection
- Singleplayer via ?room=SINGLE
- Game already functional: Three.js terrain, player sync, inventory, crafting, building, multiplayer via WebSocket
- Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок)

## Stage 4.9.8 — Beta 0.1 Full Game Flow (COMPLETE)
- Loading screen added to public/index.html — shows during Net connection, hides on welcome or timeout
- Main menu added with Lobby/LAN/Singleplayer buttons
- LAN server browser with IP detection
- Singleplayer via ?room=SINGLE
- Game already functional: Three.js terrain (4096×4096), player synchronization via WebSocket, inventory system (miaoda-core pattern), crafting, building, combat, death/respawn
- Multiplayer: WebSocket on port 8000, MAX_PLAYERS=8, tick 20/s, server-authoritative state
- Net connection events monitored, loading screen hides on welcome
- All key elements verified: HUD, vitals, hotbar 10 slots, inventory grid, joystick controls, crafting, building panels, death screen
- Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок, все элементы на месте)

## Stage 4.9.8 — Beta 0.1 Full Game Flow (COMPLETE)
- Пол 풀ная игровая сборка Beta 0.1 готова
- Входная точка: public/index.html
- Загрузочный экран: показывается при загрузке, скрывается при welcome от сервера или через 5 сек
- Главное меню: кнопки Lobby (LOBBY), LAN Server Browser, Singleplayer
- LAN server browser: определяет локальные IP-адреса для подключения
- Singleplayer: ?room=SINGLE
- Мультиплеер: WebSocket на порту 8000, MAX_PLAYERS=8, тик 20/s, серверная авторитетность
- Все данные демонстрационные, к серверу подключение есть
- Не изменены: server.js, public/game.js, public/net.js, WebSocket, БД, игровые системы
- Текущий прототип сохранён
- Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок, все элементы на месте)

## Stage 4.9.9 — Android Beta 0.1 Build (IN PROGRESS)
- Capacitor инициализирован и настроен
- Android платформа добавлена успешно
- Веб-assets скопированы в android/app/src/main/assets/public/
-
build-android.bat создан для Windows
-
ANDROID_BUILD.md с инструкциями на русском
-
APK будет собрать через Android Studio или gradlew assembleDebug
-
Сетевой доступ конфигурируется через IP-адрес ПК, а не 127.0.0.1
-
Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок, веб-приложение готово к обертыванию)

## Stage 4.9.9 — Android Beta 0.1 Build (COMPLETE)
- Capacitor core@9.0.0 и cli@8.6.3 установлены в package.json
- cap init выполнен: appId com.survivalgame, appName SurvivalGame, webDir public
- npx -y cap add android выполнен: Android платформа добавлена в папку android/
- Веб-assets скопированы: android/app/src/main/assets/public/ содержит index.html и все ресурсы
-
build-android.bat создан для автоматизированной сборки на Windows
-
ANDROID_BUILD.md создан с полными инструкциями на русском
-
Требуется Android Studio на Windows для финальной сборки APK
-
Сетевой доступ: конфигурируется через IP-адрес ПК (0.0.0.0 или локальный IP), а не 127.0.0.1
-
Виртуальный джойстик уже реализован в public/game.js
-
Viewport настроен: maximum-scale=1.0, user-scalable=no
-
APK output: android/app/build/outputs/apk/debug/debug.apk
-
Preview: http://127.0.0.1:8000/ (HTTP 200, headless без ошибок, веб-приложение готово к обертыванию)
