# CODE_PROVENANCE.md — Происхождение кода проекта

> Документ фиксирует, какие системы проекта используют сторонние библиотеки, какие написаны самостоятельно, а какие интегрированы из готовых решений. Обновляется при каждом этапе.

---

## 1. Инфраструктура (сторонние библиотеки)

| Компонент | Библиотека | Версия | Лицензия | Файлы |
|---|---|---|---|---|
| 3D-рендерер | three | 0.180.0 | MIT | public/game.js (import * as THREE) |
| WebSocket-транспорт | ws | 8.23.1 | MIT | server.js (WebSocketServer) |
| PostgreSQL-клиент | pg | 8.23.1 | MIT | src/db/adapter.js |
| Встроенный PG | @electric-sql/pglite | 0.6.1 | Apache-2.0 | src/db/adapter.js |
| Core инвентаря | miaoda-game-inventory-core | 0.3.1 | MIT | src/server/inventory.js (dynamic import) |

Все 5 — npm-зависимости, объявлены в `package.json`. Игровых фреймворков (Phaser, Colyseus, Socket.IO) нет. Phaser упоминается в `server.js` MOUNTS, но пакет не установлен и не используется (мёртвый код шаблона).

---

## 2. Системы, написанные самостоятельно (100% наш код)

### 2.1. Открытый мир / террейн / чанки / LOD
- **Файлы:** `src/server/terrain.js`, `public/terrain.js` (identical), `src/server/chunks.js`
- **Происхождение:** собственная реализация Perlin noise + FBM, mulberry32 PRNG, 7 биомов, heightmap, slope, placeResources.
- **Готовый код:** только `three` для рендера мешей. Terrain-библиотек (THREE.Terrain и др.) не использованы.
- **Статус:** 100% собственный код.

### 2.2. Коллизии и физика
- **Файлы:** `src/server/collisions.js`
- **Происхождение:** собственная реализация `canMoveTo` (bounds, высота, вода, slope, AABB).
- **Готовый код:** нет физического движка (cannon/ammo/rapier/oimo не используются).
- **Статус:** 100% собственный код.

### 2.3. Ресурсы и добыча (harvesting)
- **Файлы:** `src/server/resources.js`, обработчики `harvest_start`/`harvest_stop` в `server.js`, `sendHarvestStart`/`sendHarvestStop` в `public/net.js`
- **Происхождение:** собственная реализация. Формулы `breakTime`, `canHarvest`, структура `TOOL_TIERS` адаптированы как **паттерны** из `bridge-mind/voxelcraft` (MIT, одиночный HTML-файл) — перенесены вручную и адаптированы под сервер-авторитетную модель (voxel-блоки → ресурс-ноды с HP, клиент-одиночка → сервер+клиент). Прямой интеграции библиотеки нет: код написан заново с учётом нашего стека.
- **Готовый код:** только `miaoda-game-inventory-core` (дропы попадают в инвентарь через safeAdd). Формулы добычи — справочник из bridge-mind/voxelcraft и PrismarineJS.
- **Реализовано:** HP-система, дропы, респавн 5 мин, прочность инструментов, уровни инструментов (harvest level), время добычи (break time), прогресс-бар, canHarvest, upsert в БД.
- **Статус:** 100% собственный код (паттерны адаптированы, не скопированы).

### 2.4. Мультиплеер / WebSocket / комнаты / тик
- **Файлы:** `server.js`
- **Происхождение:** собственная реализация HTTP static + WebSocketServer на одном порту, комнаты по коду, тик 20/с, broadcast state, валидация, ping/pong, saveAll/shutdown.
- **Готовый код:** только `ws` (транспорт). Socket.IO/Colyseus/uWebSockets не используются.
- **Статус:** 100% собственный код.

### 2.5. База данных / схема / миграции / персистентность
- **Файлы:** `src/db/adapter.js`, `src/db/pool.js`, `src/db/migrate.js`, `src/db/schema.sql`, `src/server/worlds.js`
- **Происхождение:** собственная схема (23+ таблиц), ручные SQL, миграции через schema.sql.
- **Готовый код:** только драйверы `pg`/`pglite`. ORM (Prisma/Knex/Sequelize/TypeORM/Drizzle) и миграционные библиотеки не используются.
- **Статус:** 100% собственный код.

### 2.6. Клиентская графика / сцена / механики / UI
- **Файлы:** `public/game.js`, `public/index.html`, `public/net.js`
- **Происхождение:** собственная сцена (освещение, туман, чанковый террейн-меш с vertex colors, инстансинг ресурсов, меш игроков, меш выброшенных предметов), виртуальный джойстик, HUD, инвентарь-UI, hotbar, drag-and-drop, raycast-подбор.
- **Готовый код:** только `three` (движок). GLTF-модели/ассеты не интегрированы (визуал процедурный: цилиндры/сферы/боксы/dodecahedron).
- **Статус:** 100% собственный код (движок — сторонний).

### 2.7. Инвентарь — серверная интеграция (WS/БД/UI/регистр)
- **Файлы:** `src/server/inventory.js` (обёртка), обработчики в `server.js`, персистентность в `src/server/worlds.js`, UI в `public/*`
- **Происхождение:** собственная интеграция (registry per world/player, сериализация, DB-конвертеры, safe-обёртки, WS-обработчики, dedup, UI).
- **Готовый код:** core-логика стэков/мерджа/сплита/трансфера/торговли — из `miaoda-game-inventory-core`.
- **Статус:** core ~60-70% готовая библиотека; интеграция/WS/БД/UI — 100% наш код.

---

## 3. Интегрированный готовый код

### 3.1. miaoda-game-inventory-core (npm, MIT, zero deps)
- **Версия:** 0.3.1 (exact)
- **Используемые классы/функции:** `ItemCatalog`, `Container`, `Equipment`, `Wallet`, `transfer`, `trade`.
- **Где используется:** `src/server/inventory.js` (dynamic import, фабрики, `buildCatalogFromDefs`), `test/inventory.test.js`.
- **Что адаптировано:** registry per `${worldId}:${playerId}`, сериализация (`serializePlayerInventory`/`deserializePlayerInventory`), DB-конвертеры (`containerToDbSlots`/`containerFromDbSlots`, `equipmentToContainerSlots`/`containerSlotsToEquipment`), safe-обёртки (`safeAdd`/`safeRemove`/`safeTransfer`).
- **Что написано нами:** WS-обработчики, персистентность, UI, seed item_defs, миграция coins.
- **Изучено, но не интегрировано:** NUVORA, tama28967/mycraft, DarTGTtfd/NUVORA, damian-pastorini/reldens-items — без лицензии (All Rights Reserved / нет LICENSE). Использованы только как справочник паттернов (drag-and-drop, durability, сундуки, сервер/клиент разделение). Код не копировался.

### 3.2. three.js (npm, MIT)
- **Версия:** 0.180.0
- **Использование:** рендерер, сцена, камера, геометрии, материалы, InstancedMesh, Raycaster.
- **Статус:** движок, не игровая логика.

### 3.3. ws / pg / pglite
- **Использование:** транспорт и БД-драйверы. Только инфраструктура.

---

## 4. Изучено, но НЕ интегрировано

| Решение | Лицензия | Почему не интегрировано |
|---|---|---|
| NUVORA (DarTGTtfd) | ❌ нет | All Rights Reserved — копировать нельзя |
| tama28967/mycraft | ❌ нет | нет LICENSE |
| damian-pastorini/reldens-items | ❌ нет | нет LICENSE |
| Cube-Crafter (IliasMouatacim) | ❌ нет | нет LICENSE, P2P (WebRTC) несовместим |
| mini-voxel-craft (Rayy-404) | ❌ нет | нет LICENSE |
| voxelcraft (luraselenehalo) | ❌ нет | нет LICENSE |
| 3dvirtuallife (nortonsolutions) | ❌ нет | Socket.IO/MongoDB несовместимы |
| THREE.Terrain (IceCreamYou) | MIT | не использован — террейн написан сами (Perlin+FBM) |
| noa-engine (fenomas) | MIT | слишком инвазивно — заменит чанки/физику/рендер |
| bridge-mind/voxelcraft | MIT | одиночный файл, voxel-блоки; паттерны (tool tiers, breakTime, durability, canHarvest) **адаптированы** в Этапе 4.3.2 вручную под сервер-авторитетную модель. Не прямая интеграция библиотеки — код написан заново. |
| PrismarineJS (prismarine-block/item) | MIT | Minecraft data-модели; только справочник hardness/drops |
| @jsprismarine/item-behaviors | MIT OR MPL-2.0 | формулы mining; только справочник (TS) |
| mineflayer | MIT | бот-клиент; только справочник dig-логики |
| forest-survivor-3d (shenzhepei) | MIT | Vue/Nuxt стек несовместим |
| hytopia | SEE LICENSE | лицензия неясна |
| 3dassets.dev | CC0 | ассеты изучены, но не интегрированы (визуал процедурный) |
| Kenney | CC0 | low-poly, не соответствует стилю |
| Poly Haven | CC0 | формат Blender, нужна конвертация |
| Phaser / KAPLAY | MIT | 2D-движки, несовместимы с 3D |

---

## 5. Готовые ассеты (не интегрированы)

- `public/asset-test/` — изолированный тест загрузки GLB-моделей (GLTFLoader vendored). Основная игра использует процедурную геометрию.
- 3dassets.dev, Kenney, Poly Haven, Quaternius — изучены (VISUAL_STYLE_REPORT_STAGE3_1/2/3), но не интегрированы.

---

## 6. Сводная картина

| Система | Готовый код | Доля готового | Статус |
|---|---|---|---|
| Террейн/чанки/LOD | three (рендер) | ~5% | собственный |
| Коллизии/физика | — | 0% | собственный |
| Инвентарь core | miaoda-game-inventory-core | ~60-70% core | интегрирован |
| Инвентарь WS/БД/UI | — | 0% (интеграция) | собственный |
| Добыча ресурсов | bridge-mind/voxelcraft (паттерны) | ~0% (адаптированы формулы) | собственный (4.3.2) |
| БД/сохранение | pg/pglite (драйверы) | ~10% | собственный |
| Мультиплеер | ws (транспорт) | ~10% | собственный |
| Графика/механики | three (движок) | ~20% | собственный |
| Ассеты/модели | — | 0% | процедурные |

**Общая оценка:** инфраструктура (рендер, транспорт, БД) — на готовых библиотеках. Игровые системы — преимущественно собственные. Единственная реальная интеграция готового игрового кода — `miaoda-game-inventory-core` (инвентарь). Поиск готовых решений проводился только для инвентаря (этап 4.2.1) и добычи (этап 4.3.1). Для террейна, коллизий, ресурсов, мультиплеер-логики, UI поиск не проводился — всё написано с нуля.

**Рекомендация:** перед этапами 4.3.2+ (инструменты, прочность, крафт, строительство, AI) проводить целевой research по готовым MIT-библиотекам, как в 4.2.1/4.3.1, и адаптировать паттерны (особенно из bridge-mind/voxelcraft, MIT), а не писать с нуля.

---

## 7. Этап 4.4.2 — Строительный движок (интегрированный готовый код)

### 7.1. rust-base-builder (GitHub, MIT)
- **Репозиторий:** https://github.com/dyevlakhov/rust-base-builder
- **Перенесённый файл:** `shared/building-engine.js` (единый UMD-модуль для сервера CJS и клиента). Источник: `engine/*.ts` (constants, math, catalog, pieces, world, support, collision, raycast, placement, commands, serialize).
- **Алгоритмы без изменений:** SpatialHash, polygonsOverlap (SAT), raycast (slab), evaluatePlacement, freeFoundation, solvePlacement (sockets/snapping), findSupports/stabilityOf/computeStability/findDependents, placeCommand/removeCommand/clearCommand, serialize/deserialize, PIECES/TIERS.
- **Адаптировано:** координаты server Z-up ↔ engine Y-up (serverToEngine/engineToServer); intersectGround принимает groundHeightFn; pieceCost пересчитан под наши ресурсы (wood); newPieceId строковый; удалён Next.js/React/R3F/UI.
- **Написано нами:** `src/server/buildings.js` (state, load/save, валидация, списание ресурсов, транзакция, broadcast), таблица `buildings`, клиент (ghost preview, build mode UI, рендер, place/remove), тесты `test/building-engine.test.js`, `test/building-server.test.js`.
- **Лицензия:** MIT (сохранена).

### 7.2. island-survival (GitHub, MIT)
- **Репозиторий:** https://github.com/alexandrosang21/island-survival
- **Использование:** референс механик размещения, snap points, ghost preview, repair/demolish, raid HP, versioned save. Прямой код не переносился (TS+Vite+Rapier). Паттерны адаптированы самостоятельно.

### 7.3. Координаты
- Сервер: (x, y) горизонталь, z высота (Z-up).
- Движок/клиент Three.js: (x, y, z) где y высота (Y-up).
- Конвертация: `serverToEngine`/`engineToServer` в `shared/building-engine.js`.

### 7.4. Структурная устойчивость
- Алгоритмы engine доступны (computeStability, findDependents, каскадное обрушение), но полноценное каскадное разрушение отложено на 4.4.3. Данные подготовлены.

## 8. Этап 4.4.3 — Tool Cupboard, права и обрушение

### 8.1. GitHub research
- **dyevlakhov/rust-base-builder** (MIT): повторно использован уже перенесённый `shared/building-engine.js`; `removeCommand` дополнен пересчётом стабильности и каскадным удалением зависимых конструкций.
- **alexandrosang21/island-survival** (MIT): референс паттернов размещения/демонтажа; прямой код не переносился.
- **thornfox/TCRadiusView** (MIT, C# Oxide plugin): только концептуальный референс визуализации радиуса TC; код не переносился.
- **YarinQuapi/Prod** (MIT, C#): референс получения владельцев строений и whitelist TC; код не переносился.
- Готового JS-модуля Tool Cupboard/Building Privilege не найдено; серверная логика реализована самостоятельно по проверенным алгоритмам.

### 8.2. Изменённые/созданные файлы
- `shared/building-engine.js` — тип `tool-cupboard`, каскадное `removeCommand`.
- `src/db/schema.sql` — таблицы `tool_cupboards`, `cupboard_auth`, колонка `owner_id` в `buildings`.
- `src/server/buildings.js` — TC, права, grant/revoke/transfer, загрузка/сохранение, проверки территорий, обрушение.
- `server.js` — интеграция загрузки/сохранения, playerId в place/remove, обработчики cupboards, broadcast.
- `public/net.js`, `public/game.js`, `public/index.html` — состояние cupboards, UI.
- `AGENTS.md` — примечания этапа.

### 8.3. Таблицы БД
- `buildings.owner_id` (TEXT).
- `tool_cupboards` (id, world_id, building_id, owner_id, radius, x, y, z).
- `cupboard_auth` (world_id, cupboard_id, player_id, perms, is_owner).

### 8.4. Права
- Биты: BUILD=1, UPGRADE=2, DEMOLISH=4, CUPBOARD_ADMIN=8. Владелец имеет все и флаг is_owner.

### 8.5. Ограничения
- Рейд/оружие не добавлялись.
- Каскадное обрушение использует упрощённую оценку стабильности engine.

## 9. Этап 4.5 — Крафт, рецепты и изготовление

### 9.1. GitHub research

| Репозиторий | Лицензия | Использование |
|---|---|---|
| **raikasdev/crafting-recipe-generator** (fork of willybarro/crafting-table-js) | MIT | Референс shaped/shapeless matching (Minecraft crafting table). Прямой код не переносился (браузерный UI, не сервер). Использован как справочник паттернов matching. |
| **alexandrosang21/island-survival** | MIT | Референс mechanics крафта/размещения. Прямой код не переносился (TS+Vite+Rapier). |
| **zimkk/mynecraft** | MIT | Референс browser voxel game с крафтом. Прямой код не переносился (TS). |
| **ItsAbdujabbor/voxelcraft** | ❌ нет LICENSE | Не использован (нет подтверждённой разрешающей лицензии). Только справочник. |

### 9.2. Реализация

- **Готовый код:** ни один готовый модуль крафта не интегрирован напрямую. Алгоритм проверки рецептов и атомарного списания написан самостоятельно с использованием API `miaoda-game-inventory-core` (`Container.countOf`, `has`, `spaceFor`, `add`, `remove`).
- **Написано нами:** `src/server/crafting.js` (registry, canCraft, craft с rollback), `data/recipes.json` (data-driven рецепты), WS-обработчик `craft` в `server.js`, клиентская панель `public/game.js`/`public/index.html`, `sendCraft` в `public/net.js`.
- **Шаблон recipes:** shaped/shapeless поддерживаются в модели данных (поле `ingredients` — shapeless counts). Shaped grid matching отложен до добавления UI сетки крафта (не расширяет объём этапа).

### 9.3. Изменённые/созданные файлы

- `shared/building-engine.js` — добавлен тип `workbench` (PIECES + pieceCost).
- `src/server/crafting.js` — новый модуль крафта.
- `data/recipes.json` — data-driven рецепты.
- `server.js` — require crafting, loadRecipes при старте, обработчик `craft`.
- `public/net.js` — `sendCraft`, `lastCraftResult`, обработка `craft_result`.
- `public/game.js` — панель крафта, список рецептов, подсветка недостающих материалов, проверка близости верстака.
- `public/index.html` — кнопка Craft, панель crafting, кнопка Workbench в build-types.

### 9.4. Тесты

- `test/crafting.test.js` — unit-тесты модуля крафта (успех, недостаток ингредиентов, заполненный инвентарь, неверный recipeId, подмена количества, дедуп, несколько единиц, workbench-дистанция).
- Интеграционные WS-сценарии: ограничены памятью песочницы (OOM), основная логика проверена через unit-тесты модуля.
## 10. Этап 4.6 — Боевая система и PvP

### 10.1. Исследованные проекты
- Seeders/GUTS (MIT) — server-authoritative multiplayer, ECS; использованы только идеи/архитектурные подходы, код не переносился.
- aasumitro/scrapyard (MIT) — authoritative Node server, Three.js; использованы только идеи.
- Potrock/blockyard (MIT) — TypeScript/Rust platform; код не переносился (Rust/WASM несовместим со стеком).

### 10.2. Фактически перенесённый код
- Нет прямого переноса кода. Вся боевая логика реализована как собственная интеграция.

### 10.3. Добавленные файлы
- src/server/combat.js — серверная боевая логика (оружие, броня, cooldown, дистанция, сектор, урон, смерть).
- data/combat-config.json — конфигурация оружия (тип, урон, дальность, cooldown).
- test/combat.test.js — unit-тесты модуля боя.
- test/combat-server.test.js — интеграционный WS-тест двух игроков.

### 10.4. Изменённые файлы
- server.js — require combat, обработчик attack/hit/shoot/melee/ranged, broadcast health/dead в state, player_damaged, spawn radius reduced.
- public/net.js — sendAttack, обработка player_damaged, health в state.players.
- public/game.js — индикатор здоровья, кнопка Attack.
- public/index.html — health bar, attack button.
- AGENTS.md — запись Stage 4.6.

## 11. Этап 4.7 — Смерть, выпадение лута и возрождение

### 11.1. Исследованные проекты
- JVrachnis/survival-game (Other) — Python/Canvas, только идеи.
- aasumitro/scrapyard (MIT) — только идеи.
- NUVORA (no license) — не переносили.
- connerum/tidefall-dead-current (no license) — не переносили.

### 11.2. Фактически перенесённый код
- Нет прямого переноса кода. Весь код реализован как собственная интеграция поверх существующего инвентаря, контейнеров и БД.

### 11.3. Добавленные файлы
- src/server/death.js — логика смерти, создания контейнеров с лутом, таймаутов, возрождения.
- data/death-config.json — конфигурация выпадения.
- test/death.test.js — unit-тесты модуля смерти.
- test/death-server.test.js — интеграционный WS-тест смерти/возрения/лута.

### 11.4. Изменённые файлы
- server.js — require death, обработчик death/respawn/loot_spawned, сохранение состояния смерти в БД.
- public/net.js — sendRespawn, обработка player_respawned, loot_containers, loot_spawned, loot_removed_many.
- public/game.js — death screen, health bar, updateDeathScreen, updateLootMeshes, клик по луту.
- public/index.html — death screen (кнопка возрождения).
- src/db/schema.sql — колонки created_at, expires_at в containers.
- data/combat-config.json (уже было), data/death-config.json (новый).
- CODE_PROVENANCE.md — раздел 11.
- AGENTS.md — запись Stage 4.7.
- AGENTS.md — запись Stage 4.8: Multiplayer Reliability and Server Authority (test count 150, verified reconnection, room isolation, message validation, authority checks)

## Stage 4.9.1 — Realistic Asset Integration Prep
- Downloaded real CC0/MIT assets into public/assets-preview/: Ara 3D Gen survivor character, KinemIQ CC0 animation pack, Poly Haven vegetation/rocks, 3dassets.dev modular building starter scene, scitizia low-poly nature.
- Added public/demo-realistic-assets.html using GLTFLoader, real PBR models, AnimationMixer, Idle/Walk/Run toggle, orbit camera.
- Verified demo by headless preview: no JS errors.
- Updated ASSET_CATALOG.md with sources, licenses, paths, stats, performance notes.
- No server, DB, WebSocket, or core game systems changed.

## Stage 4.9.2 — Project Structure Audit & Safe Reorganization
- Перемещены все корневые Markdown-отчёты в `docs/` без изменения содержимого.
- Созданы `docs/PROJECT_STRUCTURE.md`, `docs/FILE_MOVEMENT_LOG.md`, `docs/PROJECT_STATUS.md`.
- Обновлён `AGENTS.md` с записью Stage 4.9.2.
- Игровой код, WebSocket-протокол, БД, миграции, серверная авторитетность и игровые системы не изменялись.
- Ассеты и временные файлы не удалялись; `public/assets-preview/`, `tmp/`, `pgdata2/` оставлены на прежних местах.
## Stage 4.9.3 — Global Game Interface: Rust-Inspired Menu Skeleton (IN PROGRESS)
- Создан прототип глобального интерфейса в `experiments/global-ui/`.
- Исследованы GitHub-проекты: AdriaanBoshoff/Rust, CalvBot/Rust-Asset-Studio, Facepunch/Rust.World, Facepunch/Rust.ModLoader, threejsassets/game-hud.
- UI-компоненты созданы с нуля с ориентиром на стиль Rust: тёмная индустриальная атмосфера, качественная типографика, крупные действия, четкая иерархия.
- Использован собственный UI без сторонних тяжелых зависимостей (только Three.js, Node.js, WebSocket).
- Интерфейс изолирован в `experiments/global-ui/`, не интегрирован в основную игру.
- Проверено: запуск без JavaScript-ошибок (check_preview), адаптив под мобильные экраны (нет горизонтальной прокрутки), все модальные окна работают, навигация функциональна.
- Файлы: experiments/global-ui/{index.html, main-screen.html, main-screen.css, main-screen.js}.
- Функции реально работающие: открытие/закрытие модалок, навигация между экранами, выбор режима (singleplayer/multiplayer), загрузка тестовых серверов, переключение вкладок настроек.
- Функции-заглушки: подключение к реальному серверу (требует бэкенда), получение списка серверов из API, сохранение/загрузка профиля.
- Проблемы: отсутствие бэкенда для подключения серверов, данные профиля не сохраняются между сессиями, фоновые изображения не добавлены (предварительны placeholder).
- Запуск: открыть `http://127.0.0.1:8000/experiments/global-ui/index.html` после запуска `npm start`.
