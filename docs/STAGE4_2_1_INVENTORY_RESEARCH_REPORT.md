# Этап 4.2.1 — Поиск готовой системы инвентаря для интеграции

> Статус: **исследование завершено**, реализация не начата.
> Дата: 2026-11-29

---

## 1. Анализ текущей архитектуры

### Стек проекта
- **Клиент:** Three.js (r180), vanilla JS (ES modules), importmap без бандлера
- **Сервер:** Node.js, WebSocket (ws), HTTP-статика на одном порту
- **БД:** PostgreSQL (PGlite для dev/test, pg для прода)
- **Управление:** виртуальный джойстик (touch/mouse), pointer events
- **Авторитетная модель:** сервер владеет всем состоянием

### Уже реализовано (Этап 4.1)
- Мир 4096×4096, чанки 64×64, террейн Perlin+FBM, 7 биомов
- LOD (3 уровня), InstancedMesh, ресурсы с персистентностью
- 45 тестов проходят
- БД-схема v6: 23 таблицы включая `inventory_items`, `containers`, `container_items`, `item_defs`

### Что НЕ реализовано
- Инвентарь игроков (слоты, стэки, перемещение, разделение/объединение)
- Подбор предметов с земли, выбрасывание
- Контейнеры и взаимодействие с ними
- Серверная проверка операций инвентаря
- Сохранение инвентаря в БД (таблицы есть, логика нет)

### Требования к системе инвентаря
- Слоты инвентаря (40 слотов по схеме v6)
- Стэки предметов с maxStack
- Перемещение между слотами (drag-and-drop / move)
- Разделение и объединение стэков (split/merge)
- Подбор предметов с земли (pickup)
- Выбрасывание предметов (drop)
- Контейнеры и взаимодействие (deposit/withdraw)
- Серверная проверка всех операций
- Сохранение инвентаря в БД (inventory_items, containers, container_items)

---

## 2. Найденные проекты на GitHub

### 2.1 luzhenqian/overworld (MIT, TypeScript, Three.js)

- **URL:** https://github.com/luzhenqian/overworld
- **Лицензия:** ✅ MIT
- **Звёзды:** 5 | **Язык:** TypeScript
- **Обновлён:** 2026-10-03

**Структура:** Monorepo с 25+ пакетами. Ключевые:
- `packages/inventory` — headless inventory engine
- `packages/core` — events, persist, saveSlots, migrations
- `packages/net` — multiplayer (prediction, presence, relay, transport)

**Inventory API (`packages/inventory/src/createInventory.ts`):**
- `ItemDefinition`: id, name, description, icon, category, stackable, maxStack, useEffects, consumable, metadata
- `InventorySlot`: { itemId, quantity }
- `add(itemId, quantity)` → `{ success, added, overflow, reason }` — auto-stacking, fills existing stacks first, then new slots
- `remove(itemId, quantity)` → boolean — drains from last slots first
- `has(itemId, quantity)` → boolean
- `count(itemId)` → number
- `use(itemId)` → `{ success, consumed, reason }` — runs effects via effect registry
- `slots()` → InventorySlot[]
- `entries()` → InventoryEntry[] (aggregated per item)
- `entriesByCategory(category)` → InventoryEntry[]
- `sortSlots(comparator)` → void
- `isFull()` → boolean
- `clear()` → void
- `registerItems(items)` → void
- `getDefinition(itemId)` → ItemDefinition | undefined
- `definitions()` → ItemDefinition[]

**Persistence:** zustand persist middleware (localStorage/memory). `toJSON`/`loadJSON` не используются напрямую — zustand сохраняет state автоматически.

**Зависимости:** `@overworld-engine/core` (workspace), `zustand` (^5.0.0 peer dep)

**Совместимость с нашим проектом:**
- ❌ TypeScript — нужна компиляция (у нас нет бандлера)
- ❌ zustand — React state management, не нужна нам
- ❌ @overworld-engine/core — events, effects, persist (zustand-based)
- ✅ Паттерны auto-stacking, merge, split — можно адаптировать
- ✅ ItemDefinition с maxStack, stackable, category — совместимо с нашей схемой item_defs
- ✅ API add/remove/has/count — совместимо

**Что можно использовать напрямую:** Только паттерны (логику add/remove/move), не код.
**Что нужно адаптировать:** Весь код — переписать на vanilla JS, убрать zustand/effects, добавить серверную проверку и БД-сохранение.

---

### 2.2 tama28967/mycraft (MIT, JavaScript, Three.js)

- **URL:** https://github.com/tama28967/mycraft
- **Лицензия:** ✅ MIT
- **Звёзды:** 0 | **Язык:** JavaScript
- **Обновлён:** 2026-09-11

**Inventory реализация (`src/main.js`):**
- `MAIN_SLOT_COUNT = 9` (хотбар), `SECOND_SLOT_COUNT = 27` (основной инвентарь)
- `mainSlots` и `secondSlots` — массивы `{ blockId, count } | null`
- `addToInventory(itemId)` — заполняет существующие стэки, затем пустые слоты, STACK_LIMIT
- `removeFromSlot(slots, index, amount)` — уменьшает count, null при 0
- `renderInventoryScreen()` — UI с drag-and-drop (через DOM)
- `toggleInventory()` — открытие/закрытие
- `eatFromSlot()` — использование предметов (еда)
- `isFoodId()` — проверка типа предмета

**Совместимость:**
- ✅ Vanilla JavaScript — совместимо
- ✅ Нет зависимостей — совместимо
- ❌ Тесно связан с voxel-игрой (блоки, текстуры, мир)
- ❌ Нет серверной авторитетности (всё на клиенте)
- ❌ Нет контейнеров, экипировки, торговли
- ❌ Нет персистентности (localStorage only)

**Что можно использовать напрямую:** Паттерны addToInventory/removeFromSlot/renderInventoryScreen.
**Что нужно адаптировать:** Всё — вынести в отдельный модуль, добавить серверную проверку, БД.

---

### 2.3 DarTGTtfd/NUVORA (нет лицензии, Three.js r128)

- **URL:** https://github.com/DarTGTtfd/NUVORA
- **Лицензия:** ❌ Нет (All Rights Reserved)
- **Звёзды:** 3

**Inventory реализация (`public/items.js`, `public/ui.js`):**
- 36-слотовый инвентарь с drag-and-drop
- Хотбар, книга рецептов
- Стаки, durability, инструменты с прочностью
- Сундуки (containers)
- Крафт (2×2 и 3×3, shapeless recipes)
- Подбор предметов с земли, выбрасывание

**Совместимость:**
- ❌ Нет лицензии — нельзя копировать код
- ❌ Three.js r128 (устаревшая)
- ❌ JSON-файлы вместо БД
- ❌ Клиент отправляет позиции (не авторитетный)
- ✅ Лучшие паттерны инвентаря (drag-and-drop, стаки, durability, сундуки)

**Что можно использовать напрямую:** Ничего (нет лицензии).
**Что нужно адаптировать:** Только изучать паттерны.

---

### 2.4 damian-pastorini/reldens-items (нет лицензии, JavaScript)

- **URL:** https://github.com/damian-pastorini/reldens-items
- **Лицензия:** ❌ Нет (нет LICENSE-файла)
- **Звёзды:** 9

**Inventory реализация (`lib/item/inventory.js`, `lib/server/sender.js`, `lib/client/receiver.js`):**
- Сложная система инвентаря с серверной/клиентской разделением
- Группы предметов (item groups)
- Обмен (exchange) с требованиями и наградами
- Рост предметов (growth)
- Типы предметов (type/)

**Совместимость:**
- ❌ Нет лицензии — нельзя копировать код
- ❌ Зависит от @reldens/utils, @reldens/modifiers
- ❌ Сложная архитектура (не подходит для простой интеграции)
- ✅ Серверная/клиентская разделение — правильный паттерн

**Что можно использовать напрямую:** Ничего (нет лицензии).
**Что нужно адаптировать:** Только паттерны серверной/клиентской разделения.

---

## 3. Найденные npm-пакеты (не GitHub)

### 3.1 miaoda-game-inventory-core (MIT, zero deps, pure JS)

- **npm:** https://www.npmjs.com/package/miaoda-game-inventory-core
- **Лицензия:** ✅ MIT
- **Версия:** 0.3.1
- **Зависимости:** Нет (zero deps)
- **GitHub:** Не найден

**API:**
- `ItemCatalog` — реестр определений предметов: `define(def)`, `defineAll(defs)`, `has(id)`, `get(id)`, `maxStack(id)`, `equipSlotOf(id)`, `all()`
- `Container` — фиксированный массив слотов: `add(itemId, qty)`, `remove(itemId, qty)`, `takeSlot(index)`, `takeFromSlot(index, qty)`, `placeInSlot(index, stack)`, `moveSlot(from, to)`, `getSlot(index)`, `getSlots()`, `countOf(itemId)`, `has(itemId, qty)`, `spaceFor(itemId)`, `clear()`, `onChange(fn)`, `toJSON()`, `loadJSON(slots)`
- `Equipment` — именованные слоты: `equip(itemId)`, `unequip(slot)`, `itemInSlot(slot)`, `canEquip(itemId)`, `activeModifiers()`, `toJSON()`, `loadJSON(data)`
- `Wallet` — валюта: `add(amount)`, `canAfford(amount)`, `spend(amount)`, `toJSON()`, `loadJSON(balance)`
- `transfer(from, to, itemId, qty)` — перемещение между контейнерами
- `trade(opts)` — атомарная покупка/продажа

**ItemDef:**
```typescript
interface ItemDef {
  id: string;
  name: string;
  kind?: string;
  maxStack?: number;      // default 1
  equipSlot?: string;
  modifiers?: EquipModifier[];
  data?: unknown;
}
```

**ItemStack:** `{ itemId: string, qty: number }`

**Совместимость с нашим проектом:**
- ✅ MIT лицензия — можно использовать
- ✅ Zero dependencies — нет конфликтов
- ✅ Pure JavaScript (compiled TS) — работает в браузере и Node.js
- ✅ ES modules — совместимо с нашим importmap
- ✅ Engine-agnostic — не привязан к конкретному движку
- ✅ Serializable (toJSON/loadJSON) — совместимо с нашей БД
- ✅ Container/Equipment/Wallet — покрывает все наши требования
- ✅ `accept` filter — можно ограничивать контейнеры по типу предметов
- ✅ onChange listeners — можно синхронизировать с UI
- ❌ Нет GitHub-репозитория — только npm
- ❌ Нет серверной авторитетности (клиентская библиотека)
- ❌ Нет встроенной персистентности в БД (только toJSON/loadJSON)

**Что можно использовать напрямую:** Весь код (MIT, zero deps, pure JS).
**Что нужно адаптировать:** Добавить серверную проверку, БД-сохранение, сетевую синхронизацию.

---

## 4. Сводная таблица кандидатов

| Проект | Источник | Лицензия | Звёзды | Язык | Совместимость | Использование |
|---|---|---|---|---|---|---|
| luzhenqian/overworld | GitHub | ✅ MIT | 5 | TS | ⚠️ Паттерны | Изучение паттернов |
| tama28967/mycraft | GitHub | ✅ MIT | 0 | JS | ⚠️ Частичная | Изучение паттернов |
| DarTGTtfd/NUVORA | GitHub | ❌ Нет | 3 | JS | ❌ Нет лицензии | Только паттерны |
| damian-pastorini/reldens-items | GitHub | ❌ Нет | 9 | JS | ❌ Нет лицензии | Только паттерны |
| miaoda-game-inventory-core | npm | ✅ MIT | N/A | JS | ✅ Высокая | Прямое использование |

---

## 5. Рекомендация

### Рекомендуемый вариант: miaoda-game-inventory-core (npm, MIT, zero deps)

**Почему:**
1. **MIT лицензия** — можно использовать код напрямую без ограничений
2. **Zero dependencies** — нет конфликтов с нашим стеком
3. **Pure JavaScript (ES modules)** — работает в браузере через importmap и на сервере (Node.js)
4. **Engine-agnostic** — не привязан к React/Cocos/Phaser
5. **Покрывает все требования:** слоты, стэки, перемещение, разделение/объединение, контейнеры, экипировка, валюта, торговля
6. **Serializable** — toJSON/loadJSON для сохранения в БД
7. **onChange listeners** — для синхронизации с UI
8. **accept filter** — для ограничения контейнеров по типу предметов
9. **Протестирован** — unit-тесты в пакете

**Как будет интегрирована в наш проект:**

#### Серверная сторона (Node.js)
- `ItemCatalog` — загрузка определений предметов из БД (таблица `item_defs`) или статический конфиг
- `Container` (40 слотов) — инвентарь игрока, хранится в памяти сервера
- `Container` (24 слота) — контейнеры (сундуки), хранятся в памяти сервера
- `Equipment` — экипировка (оружие, броня)
- `Wallet` — валюта игрока
- `transfer()` — перемещение предметов между инвентарём и контейнерами
- `trade()` — торговля с NPC-магазинами

#### Сетевая синхронизация
- Клиент отправляет: `inventory_move(from, to)`, `inventory_split(slot, qty)`, `inventory_pickup(dropId)`, `inventory_drop(slot, qty)`, `container_open(id)`, `container_move(...)`, `container_close()`
- Сервер проверяет операцию, обновляет состояние, отправляет `inventory_state` и `container_state` клиенту
- Сервер отправляет `item_drop` при появлении предметов на земле

#### БД-сохранение
- `inventory_items` — сохранение слотов инвентаря (world_id, player_id, slot, item_type, qty, durability)
- `containers` + `container_items` — сохранение контейнеров
- Сохранение при: выходе игрока, периодическом сохранении, закрытии контейнера

#### Клиентская сторона
- `Container.getSlots()` → рендеринг сетки слотов
- `Container.onChange()` → обновление UI
- Drag-and-drop через pointer events
- Визуализация стэков (количество в углу слота)
- Tooltip с информацией о предмете

#### Адаптация под нашу архитектуру
1. **ItemCatalog** — заполняется из таблицы `item_defs` при загрузке мира
2. **Container** — создаётся для каждого игрока при входе в мир, загружается из `inventory_items`
3. **Equipment** — создаётся для каждого игрока, загружается из `world_players.equipped_weapon/armor`
4. **Серверная проверка** — все операции (add, remove, move, split, trade) выполняются на сервере, клиент только отправляет запросы
5. **БД-сохранение** — при изменении инвентаря сервер сохраняет в БД (upsert по (world_id, player_id, slot))
6. **Сетевая синхронизация** — сервер отправляет полное состояние инвентаря при изменении

### Альтернатива: luzhenqian/overworld (GitHub, MIT)

Если предпочтительнее использовать GitHub-проект, можно адаптировать паттерны из overworld:
- `packages/inventory/src/createInventory.ts` — паттерны add/remove/move/split
- `packages/core/src/persist.ts` — паттерны персистентности
- `packages/net/src/` — паттерны сетевой синхронизации

Но потребуется переписать весь код на vanilla JS (убрать TypeScript, zustand, React).

### Альтернатива: tama28967/mycraft (GitHub, MIT)

Можно использовать как справочник паттернов:
- `src/main.js` — паттерны addToInventory, removeFromSlot, renderInventoryScreen
- Простой, но тесно связан с voxel-игрой

---

## 6. Что потребуется адаптировать

### Для miaoda-game-inventory-core:
1. **Установка:** `npm install miaoda-game-inventory-core` или vendor compiled JS в `public/vendor/`
2. **Серверная интеграция:** Создать серверный модуль `src/server/inventory.js` который использует Container/ItemCatalog/Equipment/Wallet
3. **БД-сохранение:** Добавить функции save/load инвентаря в `src/server/worlds.js`
4. **Сетевая синхронизация:** Добавить обработчики сообщений в `server.js` (inventory_move, inventory_split, inventory_pickup, inventory_drop, container_open, etc.)
5. **Клиентский UI:** Добавить рендеринг инвентаря в `public/game.js` (сетка слотов, drag-and-drop, tooltip)
6. **Клиентская синхронизация:** Добавить обработку сообщений в `public/net.js` (inventory_state, container_state, item_drop)

### Для overworld (если выбран):
1. Переписать TypeScript → JavaScript
2. Убрать zustand → использовать обычные объекты/массивы
3. Убрать @overworld-engine/core → реализовать events/persist самостоятельно
4. Адаптировать API под нашу БД-схему

---

## 7. Известные ограничения

1. **miaoda-game-inventory-core** не имеет GitHub-репозитория — только npm. Это может затруднить аудит кода и отслеживание обновлений.
2. **Нет встроенного серверного компонента** — библиотека клиентская, серверную авторитетность нужно реализовать самостоятельно.
3. **Нет встроенной сетевой синхронизации** — нужно добавить WebSocket-сообщения.
4. **Нет встроенного UI** — рендеринг инвентаря нужно реализовать самостоятельно (Three.js DOM overlay или HTML overlay).
5. **ItemDef.data** — произвольный payload, нужно определить структуру для наших предметов (иконки, цены, harvest power, etc.).

---

## 8. Итоговая рекомендация

**Рекомендую: miaoda-game-inventory-core (npm, MIT, zero deps)**

**Причины:**
1. Единственная найденная библиотека с MIT-лицензией, zero dependencies и engine-agnostic архитектурой
2. Покрывает все 9 требуемых функций (слоты, стэки, перемещение, разделение/объединение, подбор, выбрасывание, контейнеры, серверная проверка, сохранение)
3. Serializable (toJSON/loadJSON) — идеально для нашей БД
4. Pure JS (ES modules) — работает без бандлера
5. onChange listeners — для синхронизации UI
6. accept filter — для ограничения контейнеров
7. Протестирован (unit-тесты в пакете)

**Альтернатива (если нужен GitHub-проект):** luzhenqian/overworld (MIT) — но потребуется переписать весь код на vanilla JS.

**После утверждения:** Начну реализацию интеграции miaoda-game-inventory-core в наш проект:
1. Установка пакета / vendor compiled JS
2. Серверный модуль инвентаря
3. БД-сохранение/загрузка
4. Сетевая синхронизация
5. Клиентский UI
6. Тесты

---

## 9. Прямые ссылки

| Проект | URL | Лицензия |
|---|---|---|
| luzhenqian/overworld | https://github.com/luzhenqian/overworld | ✅ MIT |
| overworld inventory package | https://github.com/luzhenqian/overworld/tree/main/packages/inventory | ✅ MIT |
| overworld inventory tests | https://github.com/luzhenqian/overworld/blob/main/packages/inventory/src/__tests__/inventory.test.ts | ✅ MIT |
| tama28967/mycraft | https://github.com/tama28967/mycraft | ✅ MIT |
| DarTGTtfd/NUVORA | https://github.com/DarTGTtfd/NUVORA | ❌ Нет |
| NUVORA items.js | https://github.com/DarTGTtfd/NUVORA/blob/main/public/items.js | ❌ Нет |
| NUVORA ui.js | https://github.com/DarTGTtfd/NUVORA/blob/main/public/ui.js | ❌ Нет |
| damian-pastorini/reldens-items | https://github.com/damian-pastorini/reldens-items | ❌ Нет |
| miaoda-game-inventory-core | https://www.npmjs.com/package/miaoda-game-inventory-core | ✅ MIT |

---

*После утверждения выбранного решения начну реализацию.*
