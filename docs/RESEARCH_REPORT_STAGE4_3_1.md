# Этап 4.3.1 — Поиск готовых систем добычи ресурсов

> Статус: **исследование завершено**, реализация не начата.
> Дата: 2026 (stage 4.3.1)
> Метод: поиск по GitHub API и npm registry, чтение исходников и LICENSE-файлов, проверка совместимости со стеком (Three.js r180, Node.js, ws, без бандлера, CommonJS/ESM).

---

## 1. Анализ существующей системы добычи в проекте

Текущая реализация (полностью наша, см. `CODE_PROVENANCE.md`):

- `src/server/resources.js` — `RESOURCE_HP` (дерево 5, куст 2, камень 3/8, руда железа 10/камня 6), `RESOURCE_DROPS` (min/max количества), `harvestResource(nodeId, toolPower, worldId)`: уменьшает `remaining` на `toolPower`, при 0 — дроп + респавн через 5 мин, upsert в БД.
- `server.js` — обработчик `harvest` (WS), рассылка `harvest_result`/`resource_update`.
- `public/net.js` — `sendHarvest(nodeId, toolPower)`, обработка `harvest_result`.
- `src/server/inventory.js` + `src/server/worlds.js` — инвентарь и персистентность.

**Что уже есть:** HP-система, дропы, респавн, синхронизация. **Чего нет:** прочность инструментов, уровни инструментов (harvest level), время добычи (break time), прогресс-бар добычи, анимация, крафт инструментов, взаимодействие с объектами (сундуки, двери), подбор предметов на земле (частично есть в 4.2.4).

---

## 2. Найденные решения

### 2.1. bridge-mind/voxelcraft — MIT, одиночный HTML, Minecraft-клон

- **URL:** https://github.com/bridge-mind/voxelcraft
- **Лицензия:** MIT (Copyright 2026 BridgeMind) — проверен файл LICENSE
- **Технологии:** Three.js r128, vanilla JS, один HTML-файл (288 KB), без сервера
- **Звёзды:** 16 | **Обновлён:** активен
- **Что реализовано (релевантное):**
  - `TOOL_TIERS` — уровни инструментов: `wooden/stone/iron/golden/diamond` с `level` (harvest level), `speed` (множитель добычи), `durability`, `material`.
  - `TOOL_DAMAGE` — урон оружия по типу.
  - `breakTime(block, held)` — время добычи по формуле Minecraft: `hardness * 1.5 / speed`, при неправильном инструменте `hardness * 5`, бесконечность для неломаемых блоков.
  - `canHarvest(block, held)` — проверка: если `requiresTool`, нужен инструмент с `tool.kind === block.tool && tool.level >= block.tier`.
  - `blockDrops(block, meta, held, rng)` — дропы блоков (с учётом silk touch / fortune).
  - Прогресс добычи: `breaking.progress += dt / time`, частицы при добыче, сброс при смене блока.
  - Подбор дропов на контакте (bobbing).
  - Инвентарь, крафт 2×2 и 3×3, печь, сундуки, двери, факелы, вёдра, мотыги, фермерство.
- **Совместимость с нашим стеком:** средняя. Код — vanilla JS (без бандлера), совместим с нашим подходом. Но: r128 (мы r180), одиночный файл (мы модульная архитектура), voxel-блоки (мы — ресурс-ноды с HP), нет сервера (мы сервер-авторитетные).
- **Что можно адаптировать:** формулы `breakTime`, `canHarvest`, структура `TOOL_TIERS`, `blockDrops` → наши `RESOURCE_HP`/`RESOURCE_DROPS`/инструменты. Прогресс-бар добычи и частицы — как паттерн.
- **Вердикт:** ✅ **Лучший кандидат на адаптацию паттернов.** MIT-лицензия позволяет копировать/адаптировать. Но это не библиотека — это игра; код нужно переносить вручную и адаптировать под сервер-авторитетную модель.

### 2.2. NUVORA — DarTGTtfd/NUVORA — ❌ без лицензии (All Rights Reserved)

- **URL:** https://github.com/DarTGTtfd/NUVORA
- **Лицензия:** ❌ Нет (license: null) — копировать код нельзя.
- **Что реализовано:** voxel survival, добыча, строительство, крафт 2×2/3×3, инструменты с прочностью, 36-слотовый инвентарь, сундуки, факелы, мобы.
- **Возможность интеграции:** ⚠️ Только изучение паттернов (drag-and-drop инвентаря, durability, крафт). Код копировать нельзя.
- **Уже изучен в RESEARCH_REPORT_STAGE3.md.**

### 2.3. PrismarineJS (prismarine-block, prismarine-item, prismarine-physics) — MIT

- **URL:** https://github.com/PrismarineJS (prismarine-block, prismarine-item)
- **Лицензия:** MIT
- **Что делает:** data-модели блоков/предметов Minecraft: hardness, harvestTool, drops, tool effectiveness.
- **Совместимость:** низкая — TypeScript, Minecraft-специфичные данные (block IDs, states). Не drop-in.
- **Что можно взять:** таблицы hardness/drops как **справочник** для настройки наших `RESOURCE_HP` и `RESOURCE_DROPS`. Не интегрировать как зависимость.
- **@jsprismarine/item-behaviors** — формулы mining speed/durability из Minecraft Java Edition (MIT OR MPL-2.0). TypeScript. Можно использовать как справочник формул.

### 2.4. noa-engine — fenomas/noa — MIT, voxel-движок

- **URL:** https://github.com/fenomas/noa
- **Лицензия:** MIT (Copyright 2015-2022 Andy Hall)
- **Что делает:** voxel-движок (чанки, мешинг, физика AABB, террейн, octree). **Не содержит игровой логики добычи.**
- **Совместимость:** низкая-средняя. Это полноценный движок; интеграция заменит наши чанки/физику/рендер. Слишком инвазивно.
- **Вердикт:** ❌ Не использовать. Наши чанки/террейн/коллизии уже работают и покрыты тестами. Замена не оправдана.

### 2.5. mineflayer — PrismarineJS/mineflayer — MIT

- **URL:** https://github.com/PrismarineJS/mineflayer
- **Лицензия:** MIT
- **Что делает:** бот-клиент Minecraft с `bot.dig(block)` (время добычи, tool effectiveness).
- **Совместимость:** низкая — это клиент бота, нужен Minecraft-сервер. Не применимо к нашей авторитетной архитектуре.
- **Вердикт:** ⚠️ Только справочник по формулам добычи. Не интегрировать.

### 2.6. hytopia — hytopiagg/sdk — лицензия неясна

- **URL:** https://github.com/hytopiagg/sdk
- **Лицензия:** "SEE LICENSE IN LICENSE.md" — не стандартная OSS. Не MIT/Apache/BSD.
- **Вердикт:** ❌ Не использовать (лицензия не соответствует приоритету).

### 2.7. @flexdevx/neocraft — MIT, full voxel game

- **URL:** npm `@flexdevx/neocraft@1.1.0`
- **Лицензия:** MIT
- **Что делает:** "Full Multiplayer 3D Voxel Game". Исходники не проверены (репозиторий не указан).
- **Вердикт:** ⚠️ Не проверено. Без доступа к исходникам и без проверки лицензии в репозитории — не рекомендуется. Приоритет низкий.

### 2.8. forest-survivor-3d — shenzhepei — MIT

- **URL:** https://github.com/shenzhepei/forest-survivor-3d
- **Лицензия:** MIT
- **Технологии:** Nuxt/Vue/Three.js
- **Вердикт:** ⚠️ Другой стек (Vue/Nuxt). Паттерны взаимодействия можно изучить, но интеграция потребует переписывания.

### 2.9. miaoda-game-inventory-core — уже интегрирован

- **URL:** npm `miaoda-game-inventory-core@0.3.1`
- **Лицензия:** MIT, zero deps
- **Роль:** core-логика инвентаря (стэки, мердж, сплит, трансфер, торговля, экипировка, кошелёк). **Уже интегрирован** в `src/server/inventory.js`.
- **Релевантность к добыче:** косвенная — дропы от добычи попадают в инвентарь через эту библиотеку (safeAdd). Новые зависимости не нужны.

---

## 3. npm-пакеты (специфичные)

| Пакет | Лицензия | Роль | Рекомендация |
|---|---|---|---|
| `three` 0.180.0 | MIT | рендер | уже используется |
| `ws` 8.23.1 | MIT | транспорт | уже используется |
| `pg` / `@electric-sql/pglite` | MIT / Apache-2.0 | БД | уже используется |
| `miaoda-game-inventory-core` 0.3.1 | MIT | инвентарь | уже используется |
| `noa-engine` 0.33.0 | MIT | voxel-движок | ❌ слишком инвазивно |
| `prismarine-block` 1.23.0 | MIT | data-модель блоков | ⚠️ только справочник hardness/drops |
| `prismarine-item` 1.18.0 | MIT | data-модель предметов | ⚠️ только справочник |
| `@jsprismarine/item-behaviors` 0.27.0 | MIT OR MPL-2.0 | формулы mining | ⚠️ справочник формул (TS) |
| `mineflayer` 4.39.0 | MIT | бот-клиент | ⚠️ справочник dig-логики |
| `phaser` 4.2.1 | MIT | 2D-движок | ❌ не подходит (2D, другой движок) |
| `kaplay` 3001.0.19 | MIT | 2D-движок | ❌ не подходит |

**Вывод: готовой npm-библиотеки для добычи ресурсов в 3D-игре на Three.js нет.**

---

## 4. Сравнение возможностей

| Возможность | bridge-mind/voxelcraft | NUVORA | PrismarineJS | noa-engine | Наша система |
|---|---|---|---|---|---|
| HP ресурса | hardness (секунды) | ✅ | данные | ❌ | RESOURCE_HP |
| Дропы | ✅ blockDrops | ✅ | данные | ❌ | RESOURCE_DROPS |
| Респавн | ❌ (нет) | ✅ | ❌ | ❌ | 5 мин |
| Уровни инструментов | ✅ TOOL_TIERS | ✅ | данные | ❌ | ❌ нет |
| Прочность инструментов | ✅ durability | ✅ | данные | ❌ | ❌ нет |
| Время добычи | ✅ breakTime | ✅ | формулы | ❌ | ❌ мгновенно |
| Прогресс-бар | ✅ | ✅ | ❌ | ❌ | ❌ нет |
| canHarvest (проверка) | ✅ | ✅ | данные | ❌ | ❌ нет |
| Частицы | ✅ | ✅ | ❌ | ❌ | ❌ нет |
| Сервер-авторитет | ❌ (клиент) | ❌ (клиент) | N/A | ❌ | ✅ |
| БД-персистентность | ❌ (нет) | ❌ (JSON) | N/A | ❌ | ✅ |

---

## 5. Рекомендация по интеграции

**Прямой интеграции готового кода не будет** — подходящей библиотеки нет. Рекомендуется **адаптация паттернов** из `bridge-mind/voxelcraft` (MIT):

1. **Инструменты (item_defs):** добавить поля `toolKind`, `toolLevel`, `toolSpeed`, `durability`, `maxDurability` для инструментов (wooden_axe, stone_pickaxe и будущих). Источник паттерна: `TOOL_TIERS` из voxelcraft.
2. **RESOURCE_HP → hardness:** перевести ресурсы на модель `hardness` (секунды добычи рукой) + `requiredTool` + `requiredTier`. Источник: voxelcraft `block.hardness/tool/tier/requiresTool`.
3. **breakTime на сервере:** реализовать `breakTime(resource, heldTool)` по формуле voxelcraft, но с сервер-авторитетной моделью (клиент отправляет `harvest_start`/`harvest_progress`, сервер валидирует время).
4. **Прочность инструментов:** уменьшать durability при добыче, списывать инструмент при 0. Хранить в `inventory_items.durability` (колонка уже есть в схеме!).
5. **canHarvest:** проверка на сервере — если ресурс требует инструмент, без подходящего инструмента добыча невозможна (или медленная).
6. **Прогресс-бар и частицы:** клиентская часть, по паттерну voxelcraft (progress 0..1, частицы при добыче).
7. **Дропы:** сохранить текущую модель `RESOURCE_DROPS` (min/max), но добавить учёт инструмента (fortune-аналог) — опционально.
8. **Взаимодействие с объектами (сундуки, двери):** потребует отдельного исследования (stage 4.3.4+). Готовых решений с MIT для Three.js нет; NUVORA имеет паттерны, но лицензия не позволяет копировать.

**Что НЕ использовать:**
- NUVORA, Cube-Crafter, mini-voxel-craft, voxelcraft(luraselenehalo) — нет лицензии.
- noa-engine — слишком инвазивно (заменит чанки/физику).
- phaser/kaplay — 2D-движки, несовместимы.

**Следующий шаг (требует разрешения):** реализовать сервер-авторитетную добычу с инструментами, прочностью, временем добычи и прогрессом по паттернам voxelcraft, с сохранением текущей архитектуры и тестов.

---

## 6. Источники (ссылки)

- https://github.com/bridge-mind/voxelcraft (MIT) — основной источник паттернов
- https://github.com/DarTGTtfd/NUVORA (no license) — только изучение
- https://github.com/PrismarineJS/prismarine-block (MIT) — справочник данных
- https://github.com/PrismarineJS/prismarine-item (MIT) — справочник данных
- https://github.com/JSPrismarine/JSPrismarine (MIT/MPL-2.0) — формулы
- https://github.com/PrismarineJS/mineflayer (MIT) — справочник dig
- https://github.com/fenomas/noa (MIT) — voxel-движок (не использовать)
- https://github.com/shenzhepei/forest-survivor-3d (MIT) — Vue/Nuxt (не совместим)
- https://www.npmjs.com/package/miaoda-game-inventory-core (MIT) — уже интегрирован
- https://www.npmjs.com/package/noa-engine (MIT) — voxel-движок (не использовать)
- https://www.npmjs.com/package/hytopia — лицензия неясна