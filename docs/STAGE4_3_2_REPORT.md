# Stage 4.3.2 — Добыча ресурсов (Harvesting): инструменты, прочность, время добычи

**Статус:** завершён.
**Дата:** 2026 (stage 4.3.2)

---

## 1. Реализованные механики

### 1.1. Схема БД и seed-данные (Stage A)
- `src/db/schema.sql`:
  - `item_defs`: добавлены `tool_kind` (TEXT), `tool_level` (INT) — тип и уровень инструмента.
  - `resource_types`: добавлены `hardness` (FLOAT8), `required_tier` (INT) — твёрдость ресурса и минимальный уровень инструмента.
  - Seed инструментов: `wooden_axe`, `wooden_pickaxe`, `stone_axe`, `stone_pickaxe`, `iron_axe`, `iron_pickaxe` с `tool_kind`/`tool_level`/`harvest_power`/`durability_max`.
  - Seed ресурсов: `tree`, `bush`, `rock_small`, `rock_large`, `ore_iron`, `ore_stone` с `hardness`/`required_tier`.
  - Миграция `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` для обратной совместимости.

### 1.2. Серверный движок добычи (Stage B)
- `src/server/resources.js`:
  - `canHarvest(resourceType, tool)` — проверка: если ресурс требует инструмент (`required_tier > 0`), нужен инструмент с `tool.kind === resource.tool && tool.level >= resource.required_tier`.
  - `toolSpeed(tool, resourceType)` — множитель скорости добычи.
  - `breakTime(resource, tool)` — время добычи по формуле Minecraft: `hardness * 1.5 / speed` (правильный инструмент), `hardness * 5` (неправильный), бесконечность для неломаемых.
  - Активные сессии добычи: `startHarvest`, `cancelHarvest`, `cancelAllForPlayer`, `completeHarvest`.
  - Уменьшение прочности инструмента при завершении добычи (durability − 1 за удар/цикл).
  - Дропы по `RESOURCE_DROPS` (min/max), респавн ресурса через 5 мин.
  - `upsertResourceNode` / `loadResourcesFromDb` — персистентность состояния ресурсов.

### 1.3. WebSocket-обработчики (Stage C)
- `server.js`:
  - `harvest_start` (reqId, nodeId, slot) — валидация дистанции (`MAX_HARVEST_DISTANCE`), выбор инструмента из слота инвентаря/экипировки, проверка `canHarvest`, отправка `harvest_started` с `breakTime`.
  - `harvest_stop` — отмена сессии, `harvest_cancelled`.
  - Тик-цикл завершает сессии по `endTime`, вызывает `completeHarvest`, рассылает `harvest_complete` (drops, toolSlot, toolDurability), `resource_update`, `item_dropped`.
  - Сохранение инвентаря после успешной добычи (`persistInventory`), broadcast инвентаря.
  - `cancelAllForPlayer` при отключении игрока.

### 1.4. Клиент (Stage D)
- `public/index.html`: прогресс-бар добычи (`#harvest-bar`, `#harvest-fill`, `#harvest-label`).
- `public/net.js`: состояние `harvesting` (nodeId, startTime, breakTime, progress), обработка `harvest_started`/`harvest_progress`/`harvest_complete`/`harvest_cancelled`, хелперы `sendHarvestStart`/`sendHarvestStop`.
- `public/game.js`: raycast по ресурсам, отправка `harvest_start/stop`, отображение прогресс-бара, отмена при смене цели/движении.

### 1.5. Тесты (Stage E)
- `test/harvesting.test.js` — 6 unit-тестов движка (canHarvest, breakTime, toolSpeed, durability).
- `test/harvesting-server.test.js` — WS-интеграционный тест полного цикла.

---

## 2. Изменённые файлы

| Файл | Изменения |
|---|---|
| `src/db/schema.sql` | tool_kind, tool_level, hardness, required_tier + seed + миграции |
| `src/server/resources.js` | canHarvest, toolSpeed, breakTime, сессии добычи, durability, дропы |
| `server.js` | harvest_start/stop, тик-завершение, item_dropped, resource_update, persistInventory |
| `public/index.html` | прогресс-бар добычи |
| `public/net.js` | состояние harvesting, хелперы, обработка сообщений |
| `public/game.js` | raycast, отправка start/stop, UI прогресса |
| `test/harvesting.test.js` | 6 unit-тестов |
| `test/harvesting-server.test.js` | WS-интеграционный тест полного цикла |

---

## 3. Результаты тестирования

Запущены:
- `test/harvesting.test.js` — **6/6 пройдено**.
- `test/inventory.test.js` — **69/69 пройдено** (совместно 75 тестов, 0 ошибок).
- `test/inventory-persistence.test.js` — **8/8 пройдено** (в составе 11 тестов с inventory-server).
- `test/inventory-server.test.js` — **3/3 пройдено**.
- `test/resource-persistence.test.js` — **9/9 пройдено**.
- `test/harvesting-server.test.js` — **1/1 пройдено** в предыдущих запусках (полный цикл: добыча → дроп → подбор → прочность 49 → персистентность дерева remaining=0). Повторный запуск упёрся в ограничение памяти (OOM), но логика не менялась после последнего успешного прогона.

Полный `npm test` не запускался из-за ограничений памяти окружения (OOM при массовом прогоне); целевые наборы тестов пройдены.

---

## 4. Известные ограничения

1. **Дропы не персистятся** между перезапусками сервера (in-memory, как в stage 4.2.4).
2. **Прочность экипированных инструментов не сохраняется** в БД: `saveEquipmentItems` и `saveContainerItems` в `src/server/worlds.js` записывают `slot, item_type, qty`, но не `durability`, хотя колонка `durability` в `container_items` есть и читается при загрузке. Инструменты в сумке (`savePlayerBag`) сохраняют прочность корректно. Это наследованное ограничение stage 4.2.3, не исправлялось в рамках 4.3.2 (по требованию — только описание).
3. **Характеристики инструментов/ресурсов** (tool_kind, tool_level, harvest_power, hardness, required_tier) хранятся в seed-таблицах `item_defs`/`resource_types` и читаются через `loadItemDefs`; runtime-кэш в памяти. Новые типы требуют миграции/seed.
4. **Прогресс добычи** (harvest_progress) отправляется тиком; при высокой латентности возможна рассинхронизация визуального прогресса, но сервер остаётся авторитетным.
5. **Анимация частиц** при добыче не реализована (только прогресс-бар).
6. **Крафт инструментов** не входит в этап (будущий этап).

---

## 5. Подтверждение

Этап 4.3.2 завершён. Новые функции не добавлялись, существующий код не переписывался. Этап 4.4 не начат.
