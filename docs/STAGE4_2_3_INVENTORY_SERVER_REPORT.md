# Этап 4.2.3 — Серверная интеграция инвентаря и сохранение в БД

## 1. Изменённые файлы

### Новые
- `test/inventory-persistence.test.js` — 8 тестов (модульный уровень: сохранение/восстановление, 2 игрока, 2 мира, экипировка, кошелёк, split/merge, неизвестный предмет, контейнеры)
- `test/inventory-server.test.js` — 3 теста (WS: pickup/split/move/drop/dedup, restart-восстановление, изоляция 2 игроков)
- `STAGE4_2_3_INVENTORY_SERVER_REPORT.md`

### Изменённые
- `src/db/schema.sql` — seed item_defs (5 предметов), seed resource_types (6 типов), миграция `ALTER TABLE world_players ADD COLUMN coins`
- `src/server/worlds.js` — функции персистентности инвентаря: loadItemDefs, loadPlayerBag, savePlayerBag, loadPlayerCoins, savePlayerCoins, find/create/load/save equipment container, load/save container items, createWorldContainerRow, deletePlayerInventory
- `src/server/inventory.js` — equipmentToContainerSlots, containerSlotsToEquipment (конвертация между Equipment и слотами контейнера)
- `server.js` — require inventory, EQUIP_MAP, INV_REQ_CACHE, init() в main(), загрузка инвентаря при join, сохранение при leave/periodic/saveAll/shutdown, WebSocket-обработчики inventory_*, хелперы isDupReq/cacheReq/sendCached/persistInventory/broadcastInventory/handleEquipMove
- `AGENTS.md` — обновлён (Этап 4.2.3)

## 2. Реализованные функции

### WebSocket-обработчики
- `inventory_move` — перемещение/swap/split/merge внутри сумки и экипировка/снятие
- `inventory_split` — разделение стэка (takeFromSlot + placeInSlot)
- `inventory_drop` — выбрасывание (по слоту или по типу предмета)
- `inventory_pickup` — подбор предмета с земли (валидация через catalog)
- `container_open` — открытие контейнера (загрузка слотов)
- `container_transfer` — перемещение между сумкой и внешним контейнером

### Серверная авторитетность
- Каждая операция проверяет: принадлежность инвентаря игроку, существование предмета в каталоге, количество и вместимость
- Отрицательные количества исключены (валидация в библиотеке + серверная проверка)
- Защита от дублирования: reqId-кэш (TTL 60 с) возвращает кэшированный ответ без повторного выполнения
- Отправка подтверждённого сервером состояния (inventory_result + inventory_state broadcast)

### Персистентность
- Создание/загрузка при первом появлении игрока (join)
- Сохранение при отключении (leave), периодически (каждые 5 с), при shutdown (saveAll)
- Изоляция по world_id и player_id
- Атомарность: savePlayerBag/saveEquipmentItems используют транзакции (DELETE + INSERT)
- Восстановление после перезапуска сервера (проверено тестом)

### Предметы (item_defs)
- wood (ресурс, стэк 99)
- stone (ресурс, стэк 99)
- fiber (ресурс, стэк 99)
- wooden_axe (инструмент, стэк 1, урон 5, прочность 50, harvest_power 2)
- stone_pickaxe (инструмент, стэк 1, урон 8, прочность 100, harvest_power 4)

## 3. Миграции
- `ALTER TABLE world_players ADD COLUMN IF NOT EXISTS coins INT NOT NULL DEFAULT 0` — кошелёк
- Seed `item_defs` (ON CONFLICT DO NOTHING)
- Seed `resource_types` (ON CONFLICT DO NOTHING) — для FK resource_nodes

## 4. Результаты тестов
- `test/inventory.test.js`: 69 pass
- `test/inventory-persistence.test.js`: 8 pass
- `test/inventory-server.test.js`: 3 pass
- `test/db.test.js`: 9 pass
- `test/server.test.js`: 1 pass
- `test/terrain.test.js`: 18 pass
- `test/resource-persistence.test.js`: 9 pass
- `test/world-isolation.test.js`: 3 pass
- `test/world.test.js`: 5 pass
- **Итого: 125 тестов, 0 failures**

## 5. Оставшиеся ограничения
1. Нет UI инвентаря (запланировано в Этапе 4.2.4+)
2. Экипировка хранится в containers (c_type='equipment'), а не в world_players.equipped_weapon/armor
3. Внешние контейнеры (сундуки) не создаются автоматически в мире — только через API
4. durability предметов не сохраняется (таблица поддерживает, но код не использует)
5. ItemCatalog пересоздаётся при каждом join (нет глобального кэша)
6. broadcastInventory отправляет только владельцу (не другим игрокам) — для мультиплеерного инвентаря других игроков не требуется
7. container_transfer с внешним контейнером пересоздаёт Container из БД (не кэшируется в памяти)

## 6. Совместимость
- ✅ Серверная авторитетность
- ✅ PostgreSQL/PGlite (транзакции)
- ✅ Изоляция миров и игроков
- ✅ Сериализация и восстановление
- ✅ Zero deps (кроме miaoda-game-inventory-core)
- ✅ MIT лицензия

Статус: Этап 4.2.3 завершён. Ожидание утверждения перед переходом к Этапу 4.2.4.