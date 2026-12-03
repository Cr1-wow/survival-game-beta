# Этап 4.2.2 — Подготовка и проверка интеграции инвентаря

## 1. Установка библиотеки

- **Пакет:** `miaoda-game-inventory-core@0.3.1` (exact version)
- **Лицензия:** MIT, zero dependencies
- **Установка:** `npm install --save-exact miaoda-game-inventory-core@0.3.1`
- **Статус:** Установлена успешно, 1 package added

## 2. Изученные исходники

Библиотека — pure TypeScript, скомпилированный в ES modules (ESM-only).
Изучены все 6 экспортируемых модулей:

### ItemCatalog
- `define(def)` / `defineAll(defs)` — регистрация предметов
- `has(id)` / `get(id)` — проверка и получение определения
- `maxStack(id)` — лимит стэка (>= 1, default 1)
- `equipSlotOf(id)` — слот экипировки или null
- `all()` — все определения
- Валидация: id не пустой, equipSlot не пустой, modifiers валидны

### Container (основной класс)
- `size`, `isEmpty`, `freeSlots`
- `getSlot(index)` / `getSlots()` — чтение
- `countOf(itemId)` / `has(itemId, qty)` — проверка
- `accepts(itemId)` / `spaceFor(itemId)` — фильтрация и расчёт места
- `add(itemId, qty)` — авто-стэкинг + overflow, возвращает не поместившееся
- `remove(itemId, qty)` — удаление из нескольких стэков, возвращает удалённое
- `takeSlot(index)` — забрать весь стэк из слота
- `takeFromSlot(index, qty)` — частичный сплит
- `placeInSlot(index, stack)` — поместить/мержить/overflow
- `moveSlot(from, to)` — перемещение/мерж/свап
- `clear()` — очистка
- `onChange(fn)` — подписка на изменения (slot/bulk)
- `toJSON()` / `loadJSON(slots)` — сериализация/восстановление

### Equipment
- `equip(itemId)` — экипировать, возвращает displaced (qty 1) или null
- `unequip(slot)` — снять, возвращает ItemStack или null
- `itemInSlot(slot)` / `canEquip(itemId)` — запросы
- `activeModifiers()` — union модификаторов со source тегами
- `onChange(fn)` — подписка
- `toJSON()` / `loadJSON(data)` — сериализация (Record<string, string>)
- `sourceFor(slot)` — статический метод для source key

### Wallet
- `balance`, `add(amount)`, `spend(amount)`, `canAfford(amount)`
- `onChange(fn)` — подписка
- `toJSON()` / `loadJSON(balance)` — сериализация (number)

### transfer (функция)
- `transfer(from, to, itemId, qty)` — capacity-aware перемещение
- Возвращает количество перемещённых единиц
- Автоматический refund при несовпадении capacity

### trade (функция)
- `trade({ buyerBag, buyerWallet, itemId, price, qty, stock, sellerWallet })`
- Атомарная покупка: no-stock / cant-afford / no-room
- stock=null для бесконечного магазина
- sellerWallet опционален (NPC vendor)

## 3. Серверный модуль src/server/inventory.js

Создан модуль-обёртка (CommonJS) поверх ESM-библиотеки.

### Bootstrap
- `init()` — async, динамический import библиотеки
- `isReady()` — проверка готовности
- `lib()` — доступ к namespace

### Фабрики
- `ItemCatalog()` — создание каталога
- `Container(cfg)` — создание контейнера
- `Equipment(catalog, slotNames)` — создание экипировки
- `Wallet(initial)` — создание кошелька

### Построители каталога
- `buildCatalogFromDefs(defs, equipMap)` — из DB rows item_defs
- `buildCatalogFromDefsArray(defs)` — из массива ItemDef (для тестов/seed)

### Реестр инвентарей игроков
- `createPlayerInventory(worldId, playerId, catalog, opts)` — создание/получение
- `getPlayerInventory(worldId, playerId)` — получение
- `removePlayerInventory(worldId, playerId)` — удаление
- `getAllPlayerInventories()` / `clearAllInventories()` — управление
- **Изоляция:** ключ `${worldId}:${playerId}` — независимые инвентари

### Мировые контейнеры
- `createWorldContainer(size, catalog, accept)` — сундуки, ящики, лут

### Сериализация
- `serializePlayerInventory(inv)` — полный snapshot { bag, equipment, wallet }
- `deserializePlayerInventory(inv, data)` — восстановление с валидацией
- `containerToDbSlots(container)` — → [{ slot, item_type, qty }]
- `containerFromDbSlots(container, rows)` — ← DB rows

### Безопасные операции
- `safeAdd(inv, itemId, qty)` — с валидацией существования предмета
- `safeRemove(inv, itemId, qty)` — с проверкой
- `safeTransfer(from, to, itemId, qty)` — обёртка transfer

## 4. Что интегрировано

| Компонент | Статус | Примечания |
|---|---|---|
| ItemCatalog | ✅ | Обёрнут, работает с DB rows |
| Container | ✅ | Все операции: add, remove, takeSlot, takeFromSlot, placeInSlot, moveSlot, clear |
| Equipment | ✅ | equip, unequip, activeModifiers, serialization |
| Wallet | ✅ | add, spend, canAfford, serialization |
| transfer | ✅ | capacity-aware, refund on mismatch |
| trade | ✅ | atomic, all-or-nothing, infinite shop |
| Serialization | ✅ | toJSON/loadJSON round-trip |
| DB helpers | ✅ | containerToDbSlots, containerFromDbSlots |
| Player registry | ✅ | per-world, per-player isolation |
| Safe operations | ✅ | validation wrappers |

## 5. Адаптеры, необходимые в будущем

1. **WS-обработчики** (Этап 4.2.3) — сообщения inventory_move, inventory_split, inventory_pickup, inventory_drop, container_open, container_transfer, trade
2. **DB-персистенция** (Этап 4.2.3) — upsert в inventory_items, containers, container_items с использованием containerToDbSlots
3. **Синхронизация клиент-сервер** (Этап 4.2.4) — отправка snapshot инвентаря клиенту при изменении
4. **UI** (Этап 4.2.4) — сетка слотов, drag-and-drop, хотбар, контейнеры
5. **ItemDefs seed data** — заполнение таблицы item_defs начальными данными
6. **Equip slot mapping** — связь item_defs.category → equipSlot (сейчас через equipMap)

## 6. Тесты

### Новые тесты: test/inventory.test.js (69 тестов)

| Группа | Тестов | Покрытие |
|---|---|---|
| ItemCatalog | 3 | define, has, get, maxStack, throws |
| Container basic | 10 | create, add, overflow, maxStack, remove, has, spaceFor, accept filter |
| Slot operations | 11 | getSlot, takeSlot, takeFromSlot, placeInSlot, moveSlot, clear |
| Serialization | 7 | toJSON, loadJSON, validation, round-trip, aliasing |
| Equipment | 9 | equip, unequip, modifiers, canEquip, serialization, validation |
| Wallet | 6 | balance, add, spend, canAfford, serialization |
| Transfer | 3 | basic, capacity limit, full destination |
| Trade | 5 | success, no funds, no stock, no room, infinite shop |
| Player registry | 5 | create, retrieve, isolation (players/worlds), remove |
| Serialization helpers | 4 | serialize/deserialize, DB slots round-trip |
| Safe operations | 3 | safeAdd, safeRemove, safeTransfer |
| Change listeners | 2 | onChange firing |

### Существующие тесты (45) — все проходят

| Файл | Тестов |
|---|---|
| test/server.test.js | 1 |
| test/world.test.js | 5 |
| test/db.test.js | 9 |
| test/terrain.test.js | 18 |
| test/resource-persistence.test.js | 9 |
| test/world-isolation.test.js | 3 |
| **Итого существующих** | **45** |

### Общий итог: 114 тестов, 0 failures

## 7. Обнаруженные ограничения

1. **ESM-only библиотека** — сервер CommonJS, требуется async init() и динамический import. Все потребители должны дождаться init().
2. **Equipment constructor** — порядок аргументов `(catalog, slotNames)`, не `(slotNames, catalog)`. Документация в README не указывает явно порядок.
3. **Нет серверного компонента** — библиотека клиентская, вся серверная логика (валидация, персистентность) реализуется нами.
4. **Нет сетевой синхронизации** — onChange listeners есть, но сетевая отправка не реализована.
5. **ItemDefs не имеют equipSlot/modifiers** — расширение через equipMap в buildCatalogFromDefs.
6. **Container size фиксирован** — нельзя изменить размер после создания. Для расширения инвентаря нужно создать новый контейнер.
7. **Equipment.loadJSON** — игнорирует неизвестные слоты (не выбрасывает ошибку). Это by design.
8. **Wallet.loadJSON** — не выбрасывает ошибку при невалидном вводе, а clamps к 0.

## 8. Совместимость с нашей архитектурой

- ✅ Серверная авторитетность: все операции через серверный модуль
- ✅ PostgreSQL/PGlite: containerToDbSlots/containerFromDbSlots для совместимости
- ✅ Изоляция миров: per-world/per-player ключи
- ✅ Сериализация: JSON-совместимые форматы (toJSON/loadJSON)
- ✅ Zero deps: не добавляет новых зависимостей (только сама библиотека)
- ✅ MIT лицензия: можно использовать и модифицировать

## 9. Следующие шаги (Этап 4.2.3)

1. Добавить WebSocket-обработчики для операций инвентаря
2. Реализовать DB-персистентность (upsert inventory_items, containers, container_items)
3. Добавить серверную валидацию (проверка слотов, количества, стэков)
4. Обеспечить защиту от дублирования предметов
5. Добавить тесты на серверную авторитетность и персистентность

## Статус

- ✅ Библиотека установлена и проверена
- ✅ Серверный модуль создан
- ✅ 69 новых тестов проходят
- ✅ 45 существующих тестов проходят
- ✅ Dev server работает без ошибок
- ⏸️ Ожидание перехода к Этапу 4.2.3